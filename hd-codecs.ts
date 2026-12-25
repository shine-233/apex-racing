import {
  LoadingManager, RGBA_ASTC_4x4_Format, RGBA_BPTC_Format, RGBA_S3TC_DXT1_Format,
  RGBA_S3TC_DXT5_Format, RGB_ETC2_Format, RGBA_ETC2_EAC_Format, RGBAFormat,
  type Mesh, type Texture, type Group, type Material, type Object3D
} from 'three'
import type {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {consumed} from './gpu-features.ts'
import type {hdDecoderCache} from './hd-decoder-cache.js'
import {waitForHdFrame} from './hd-pipeline.js'

export type Codec = 'meshopt' | 'draco' | 'ktx2'
type BufferView={byteOffset?:number,byteLength:number}
type MeshoptView=BufferView & {count:number,byteStride:number,mode:string,filter?:string}
export type HdDocument={bufferViews:(BufferView & {extensions?:{EXT_meshopt_compression?:MeshoptView}})[]}
export type HdInput={data:ArrayBuffer,json:HdDocument,bin:number,driving:boolean}
type Meshopt=typeof import('three/addons/libs/meshopt_decoder.module.js').MeshoptDecoder

// inspectGlb has already decoded the JSON and validated all embedded ranges.
// Passing GLTFLoader a complete GLB would parse it again, clone the entire BIN,
// then clone each requested view. Serve views through its dependency cache so
// shared accessors and compressed primitives are still resolved exactly once.
export function parseEmbedded(loader:GLTFLoader,input:HdInput,signal:AbortSignal,meshopt?:Meshopt){
  const {data,json,bin,driving}=input
  let sliceStart=performance.now()
  let previous:Promise<unknown>=Promise.resolve()
  async function read(index:number) {
    if(signal.aborted) throw Error('Cancelled HD buffer view')
    // Three's bundled MeshoptDecoder uses synchronous WASM on the main
    // thread even when invoked through decodeGltfBufferAsync. Yield between
    // views once the current batch has spent its share of a driving frame.
    if(driving && performance.now()-sliceStart>=3){
      await waitForHdFrame(signal,40)
      if(signal.aborted) throw Error('Cancelled HD buffer view')
      sliceStart=performance.now()
    }
    const view=json.bufferViews[index]
    const packed=view.extensions?.EXT_meshopt_compression
    if(packed){
      if(!meshopt) throw Error('Missing HD Meshopt decoder')
      const bytes=new Uint8Array(data,bin+(packed.byteOffset??0),packed.byteLength)
      const result=await meshopt.decodeGltfBufferAsync(packed.count,packed.byteStride,bytes,packed.mode,packed.filter)
      return result.buffer
    }
    // Draco transfers ownership to a worker. Body damage can also mutate a
    // view in place. Never let either of them detach the cached source GLB.
    const start=bin+(view.byteOffset??0)
    return data.slice(start,start+view.byteLength)
  }
  loader.register(()=>({
    // Replace the r170 Meshopt plugin so it does not request a second BIN.
    // Uncompressed views enter the same queue and use the same cancellation.
    name:'EXT_meshopt_compression',
    loadBufferView(index:number){
      if(!driving) return read(index)
      const result=previous.then(()=>read(index))
      previous=result
      return result
    }
  }))
  // r170 accepts a parsed object as well as text and binary GLB input.
  return loader.parseAsync(json,'')
}

export type HdRenderer = {
  isWebGPURenderer?:boolean
  isWebGLRenderer?:boolean
  backend?:{device?:GPUDevice}
  extensions?:{has:(name:string)=>boolean,get?:(name:string)=>unknown}
  hasFeature?:(name:string)=>boolean
  releaseScene?:(root:Object3D)=>void
}
export function canDecode(codecs:Codec[], renderer?:HdRenderer) {
  if (!codecs.length || typeof WebAssembly!=='object') return false
  if (codecs.includes('ktx2') && !(renderer?.isWebGPURenderer || renderer?.isWebGLRenderer)) return false
  if (codecs.includes('ktx2') && renderer?.isWebGPURenderer) {
    const enabled=renderer.backend?.device?.features
    // Three r170's WebGPU compressed upload path cannot accept RGBA32 in a
    // CompressedTexture. Use the plain authored material on such adapters.
    if (!enabled || !(['texture-compression-bc','texture-compression-etc2','texture-compression-astc'] as GPUFeatureName[])
      .some(name=>enabled.has(name))) return false
  }
  if (codecs.some(name=>name!=='meshopt') && typeof Worker==='undefined') return false
  return true
}

const targets = new Map<number,[string,string]>([
  [RGBA_ASTC_4x4_Format,['ASTC 4×4','texture-compression-astc']],
  [RGBA_BPTC_Format,['BC7','texture-compression-bc']],
  [RGBA_S3TC_DXT1_Format,['BC1','texture-compression-bc']],
  [RGBA_S3TC_DXT5_Format,['BC3','texture-compression-bc']],
  [RGB_ETC2_Format,['ETC2','texture-compression-etc2']],
  [RGBA_ETC2_EAC_Format,['ETC2 EAC','texture-compression-etc2']],
  [RGBAFormat,['RGBA8','']]
])

// r170 can turn failed texture downloads into a null material channel. Require
// a real transcoded PBR map before accepting a textured variant. Map reuse on
// several primitives must only create one record per device and format.
function trackTextures(scene:Group, renderer:HdRenderer, expected:number) {
  const formats=new Set<string>()
  const textures=new Set<Texture>()
  const device=renderer.isWebGPURenderer ? renderer.backend?.device : undefined
  const recorded=new Set<string>()
  scene.traverse(node=>{
    const mesh=node as Mesh
    if (!mesh.isMesh) return
    let binding:Map<Texture,[string,string]>|undefined
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const texture=(material as Material & {roughnessMap?:Texture}).roughnessMap
      if (!texture || !texture.mipmaps?.length) continue
      textures.add(texture)
      const target=targets.get(texture.format)
      if (!target) throw Error('Unsupported HD texture transcode')
      const [name,feature]=target
      // Validate the transcoder's actual output. A texture selected for a
      // previous adapter must never reach a new device's upload path.
      if (renderer.isWebGPURenderer && (!device || !feature || texture.format===RGBA_BPTC_Format ||
          !device.features.has(feature as GPUFeatureName))) throw Error('Unsupported WebGPU HD texture')
      formats.add('KTX2 → '+name)
      if (device) (binding??=new Map()).set(texture,target)
    }
    if (!device || !binding) return
    const pending=binding
    // One hook per mesh, including multi-material geometry. Never record a
    // decoded map until a draw actually binds it in the active PBR pass.
    const after=mesh.onAfterRender
    mesh.onAfterRender=function(...args) {
      after.apply(this,args)
      const [active,,,,bound]=args
      if (active!==renderer || renderer.backend?.device!==device) return
      const texture=(bound as Material & {roughnessMap?:Texture})?.roughnessMap
      const target=texture && pending.get(texture)
      if (!target || !texture) return
      pending.delete(texture)
      if (!pending.size) mesh.onAfterRender=after
      const [name,feature]=target
      if (!recorded.has(name)) {
        recorded.add(name)
        consumed(device,feature,'高清座舱材质 · '+name)
      }
    }
  })
  if (!formats.size || textures.size!==expected) throw Error('Missing transcoded HD texture')
  return [...formats]
}

// Three's FileLoader cannot cancel in-flight library downloads in r170. Reuse
// the immutable source blobs, but give each worker its own revocable URLs.
async function libraries(names:string[],directory:URL,signal:AbortSignal,register:(url:string)=>void,
  cache:ReturnType<typeof hdDecoderCache>, used:Map<string,Blob>) {
  const urls=new Map<string,string>()
  await Promise.all(names.map(async name=>{
    const url=new URL(name,directory)
    const blob=await cache.get(name,signal)
    if (signal.aborted) throw Error('HD decoding cancelled')
    used.set(name,blob)
    const local=URL.createObjectURL(blob)
    urls.set(url.href,local)
    register(local)
  }))
  const manager=new LoadingManager()
  manager.setURLModifier(url=>{
    const local=urls.get(url)
    if (local) return local
    if (url.startsWith('blob:')) {register(url);return url}
    throw Error('Unexpected HD dependency')
  })
  return manager
}

export async function decodePacked(loader:GLTFLoader,input:HdInput,codecs:Codec[],directory:URL,
  renderer:HdRenderer|undefined,signal:AbortSignal,release:(group:Group)=>void,
  cache:ReturnType<typeof hdDecoderCache>, textureCount=1) {
  type Disposable={dispose:()=>unknown}
  const workers=new Set<Disposable>()
  const blobs=new Set<string>()
  const used=new Map<string,Blob>()
  const controller=new AbortController()
  const addBlob=(url:string)=>{
    if (controller.signal.aborted) URL.revokeObjectURL(url)
    else blobs.add(url)
  }
  const abort=()=>controller.abort()
  const timer=setTimeout(abort,20000)
  const cancel=new Promise<never>((_,reject)=>{
    controller.signal.addEventListener('abort',()=>reject(Error('HD decoder stopped')),{once:true})
  })
  signal.addEventListener('abort',abort,{once:true})
  if (signal.aborted) abort()
  const names:string[]=[]
  function active() {
    if (controller.signal.aborted) throw Error('HD decoding cancelled')
  }
  // Both r170 loaders create their own worker source URL *after* asynchronous
  // library reads. Disposing earlier misses that URL. KTX2Loader also counts
  // active instances, so each initialized decoder must be disposed just once.
  function dispose(decoder:Disposable) {
    try {decoder.dispose()} catch (error) {console.warn('HD decoder disposal failed',error)}
  }
  async function initialize(decoder:Disposable,ready:Promise<unknown>) {
    try {await ready}
    finally {
      if (controller.signal.aborted) dispose(decoder)
      else workers.add(decoder)
    }
    active()
  }
  // DRACOLoader.preload() in r170 returns itself, unlike KTX2Loader.init().
  // Isolate this version-specific property and fail over to the authored
  // geometry if a later Three version no longer exposes a readiness promise.
  function preloadDraco(decoder:Disposable & {preload:()=>unknown}) {
    try {
      decoder.preload()
      if (!('decoderPending' in decoder) || !(decoder.decoderPending instanceof Promise)) {
        throw Error('Unsupported Draco loader lifecycle')
      }
      return initialize(decoder,decoder.decoderPending)
    } catch (error) {
      dispose(decoder)
      throw error
    }
  }
  async function prepare() {
    active()
    let meshopt:Meshopt|undefined
    if (codecs.includes('meshopt')) {
      const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js')
      active()
      if (!MeshoptDecoder.supported) throw Error('Meshopt decoder not supported')
      await MeshoptDecoder.ready
      active()
      meshopt=MeshoptDecoder
      names.push('Meshopt')
    }
    if (codecs.includes('draco')) {
      const {DRACOLoader}=await import('three/addons/loaders/DRACOLoader.js')
      active()
      const manager=await libraries(['draco_wasm_wrapper.js','draco_decoder.wasm'],directory,controller.signal,addBlob,cache,used)
      active()
      // Buffer views resolve asynchronously. Late callbacks for discarded
      // tracks must not recreate a worker after disposal has revoked its URL.
      class VenueDecoder extends DRACOLoader {
        decodeGeometry(...args:Parameters<InstanceType<typeof DRACOLoader>['decodeGeometry']>) {
          if (controller.signal.aborted) return Promise.reject(Error('Cancelled HD geometry'))
          return super.decodeGeometry(...args)
        }
      }
      const decoder=new VenueDecoder(manager).setDecoderPath(directory.href).setWorkerLimit(1)
      await preloadDraco(decoder)
      loader.setDRACOLoader(decoder)
      names.push('Draco')
    }
    if (codecs.includes('ktx2')) {
      if (!renderer) throw Error('Cannot transcode before renderer initialization')
      const {KTX2Loader}=await import('three/addons/loaders/KTX2Loader.js')
      active()
      const manager=await libraries(['basis_transcoder.js','basis_transcoder.wasm'],directory,controller.signal,addBlob,cache,used)
      active()
      // The embedded Blob read may resolve after camera changes. Prevent a
      // late parse from restarting a pool we have already terminated.
      class CockpitTextureLoader extends KTX2Loader {
        parse(...args:Parameters<InstanceType<typeof KTX2Loader>['parse']>) {
          if (controller.signal.aborted) return args[2]?.(Error('Cancelled HD texture'))
          return super.parse(...args)
        }
      }
      const decoder=new CockpitTextureLoader(manager).setTranscoderPath(directory.href).setWorkerLimit(1)
      // A WebGPU adapter may advertise features the actual requested device
      // has not enabled. r170 exposes BC1/3 via S3TC, but its WebGPU getFormat
      // has no RGBA_BPTC_Format case, so BC7 is reserved for WebGL.
      const device=renderer.isWebGPURenderer ? renderer.backend?.device : undefined
      const supported=new Set(['texture-compression-bc','texture-compression-etc2','texture-compression-astc'])
      if (renderer.isWebGPURenderer && !device) throw Error('Missing GPU device for HD cockpit')
      const capabilities=device ? {
        isWebGPURenderer:true,
        hasFeature:(name:string)=>supported.has(name) && device.features.has(name as GPUFeatureName)
      } : {
        extensions:{
          has:(name:string)=>!/(?:etc1|pvrtc)$/.test(name) && !!renderer.extensions?.has(name),
          get:(name:string)=>renderer.extensions?.get?.(name)
        }
      }
      decoder.detectSupport(capabilities as unknown as Parameters<typeof decoder.detectSupport>[0])
      await initialize(decoder,decoder.init())
      loader.setKTX2Loader(decoder)
    }
    active()
    const gltf=await parseEmbedded(loader,input,controller.signal,meshopt)
    try {
      active()
      if (codecs.includes('ktx2')) names.push(...trackTextures(gltf.scene,renderer!,textureCount))
      return {model:gltf.scene,names}
    } catch (error) {release(gltf.scene);throw error}
  }
  try { return await Promise.race([prepare(),cancel]) }
  catch (error) {
    // A valid prefix can still hide broken worker code. Never keep a failed
    // library for the next attempt or evict a different, newer copy of it.
    if (!signal.aborted) for (const [name,blob] of used) cache.invalidate(name,blob)
    throw error
  }
  finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',abort)
    abort()
    for (const worker of workers) dispose(worker)
    workers.clear()
    for (const blob of blobs) URL.revokeObjectURL(blob)
    blobs.clear()
  }
}
