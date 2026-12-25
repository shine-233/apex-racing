import {Box3, BufferGeometry, Float32BufferAttribute, LoadingManager, Matrix4, type Object3D, type Mesh, type Group, type Material, type Texture} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {assetLimit, glbName, inspectGlb, manifestLimit} from './hd-contract.cjs'
import {hdDownloadBuffer, hdTransfers} from './hd-download.js'
import {hdSourceCache, startHdLoads, waitForHdFrame} from './hd-pipeline.js'
import {hdDecoderCache} from './hd-decoder-cache.js'
import {match992Trim} from './pdk-trim.js'
import {fitF142Column} from './f142-column.js'
import {canDecode, decodePacked, parseEmbedded, type HdDocument, type HdInput, type HdRenderer, type Codec} from './hd-codecs.ts'
import {landmarkAnchor} from './landmark-anchor.ts'
import {monzaAnchor} from './hd-monza-anchor.ts'
import {attachLandscape, setLandscapeDetail} from './landscape.ts'

export interface HdSelection {
  carId: number
  body: Object3D
  trackId?: string
  scene?: Object3D
  cabin?: Object3D | null
  // Cockpit geometry is fetched only while the driver view is active. Omitted
  // keeps the historical eager behavior for garage and integration callers.
  inside?: boolean
  // The front bumper and cockpit both hide the player's exterior rig.
  bodyVisible?: boolean
  path?: unknown
  renderer?: HdRenderer
  sim?: {damage?: {total?:number}, x?:number, y?:number, z?:number}
}
export interface HdProgress {
  state: 'offline' | 'idle' | 'loading' | 'ready' | 'partial' | 'unavailable'
  revision?:number
  loaded:number
  total:number
  failed:number
  bytes:number
  totalBytes:number
  deferred:number
  codecs:string[]
  fallbacks:number
  catalogAction:'refresh' | 'retry' | null
}
type Asset = {file:string, bytes:number, sha256:string, codecs?:Codec[],variant?:Asset,geometry?:Asset,radius?:number,center?:[number,number,number]}
type Assets = Map<string, Asset>
type Kind = 'body' | 'cockpit' | 'landmark' | 'landscape'
type Slot = {
  kind:Kind, key:string, asset:Asset, target:Object3D, controller:AbortController,
  bytes:number, path?:unknown, loading?:boolean, failed?:boolean, pending?:Group, mounted?:Mount,
  renderer?:HdRenderer, device?:GPUDevice, decoded?:string[], alternatives?:Asset[], fallback?:boolean,
  reload?:boolean, wheelTrim?:string, panels?:{meshes:Mesh[],moving:Set<Mesh>}
}
type CameraPoint = {x:number,y:number,z:number}
type Mount = {remove:()=>void, visible:(show:boolean)=>void, scenery?:(eye:CameraPoint)=>void}
type Source = HdInput & {codecs:Codec[],wheelTrim?:string,textureCount?:number}

const decoder = new TextDecoder()
const identity=new Matrix4()
const invalidEntry:Asset = {file:'', bytes:0, sha256:''}
function validFile(asset:Asset) {
  return asset && typeof asset.file==='string' && glbName.test(asset.file) &&
    Number.isSafeInteger(asset.bytes) && asset.bytes>=32 && asset.bytes<=assetLimit &&
    typeof asset.sha256==='string' && /^[a-f0-9]{64}$/.test(asset.sha256)
}
function catalog(data:ArrayBuffer):Assets {
  const json = JSON.parse(decoder.decode(data))
  if (json?.version !== 1 || !json.assets || typeof json.assets !== 'object' || Array.isArray(json.assets)) throw Error('HD manifest version')
  const map:Assets = new Map()
  for (const [name, asset] of Object.entries<Asset>(json.assets)) {
    if (!/^(body|cockpit|landmark|landscape):[0-9A-Z]{1,8}$/.test(name)) continue
    // A damaged track entry should not suppress the selected car or vice versa.
    if (!validFile(asset)) {map.set(name,invalidEntry);continue}
    const {variant,geometry}=asset
    if (variant && (!validFile(variant) || variant.bytes>=asset.bytes || variant.file===asset.file ||
        !Array.isArray(variant.codecs) || !variant.codecs.length ||
        !variant.codecs.every(codec=>['meshopt','draco','ktx2'].includes(codec)) ||
        (variant.codecs.includes('ktx2') && !name.startsWith('cockpit:')))) delete asset.variant
    if (geometry && (!name.startsWith('cockpit:') || !validFile(geometry) || geometry.bytes>=asset.bytes ||
        !Array.isArray(geometry.codecs) || geometry.codecs.length!==1 || geometry.codecs[0]!=='meshopt' ||
        geometry.file===asset.variant?.file || geometry.file===asset.file)) delete asset.geometry
    map.set(name, asset)
  }
  return map
}

// Bound even chunked or compressed responses, including hosts that serve an
// HTML fallback for every URL. A broken optional file must never stall a race.
async function download(url:URL, controller:AbortController, reload:boolean, bytes?:number, progress?:(n:number)=>void, background=false) {
  const timer = setTimeout(()=>controller.abort(), bytes ? 60000 : 9000)
  const limit = bytes ?? manifestLimit
  try {
    const response = await fetch(url, {signal:controller.signal, mode:'same-origin', redirect:'error', priority:background?'low':'auto',
      credentials:'same-origin', cache:reload ? 'reload' : bytes ? 'default' : 'no-cache'})
    // This loader always requests the entire resource. A partial response
    // can otherwise keep an asset slot occupied until the transport timeout.
    if (controller.signal.aborted || !response.ok || response.status===206 || !response.body) {
      controller.abort()
      throw Error('HD response ' + response.status)
    }
    const reader = response.body.getReader()
    // Abort a pending read directly as well as the underlying fetch. A slow
    // stream may otherwise retain the old selection after a camera change.
    const cancel=()=>{void reader.cancel().catch(()=>{})}
    controller.signal.addEventListener('abort',cancel,{once:true})
    let last = 0
    try {
      const data = hdDownloadBuffer(limit,bytes!==undefined,response.headers)
      for (;;) {
        const {value, done} = await reader.read()
        if (controller.signal.aborted) throw Error('Cancelled HD load')
        if (done) break
        const length=data.append(value,true)
        if (progress && length - last >= 524288) progress(last = length)
      }
      return data.finish()
    } catch (error) {
      controller.abort()
      throw error
    } finally {
      controller.signal.removeEventListener('abort',cancel)
      reader.releaseLock()
    }
  } finally {clearTimeout(timer)}
}

async function fetchSource(directory:URL,asset:Asset,controller:AbortController,reload:boolean,progress:(n:number)=>void,background:boolean) {
  const data=await download(new URL(asset.file,directory),controller,reload,asset.bytes,progress,background)
  if (controller.signal.aborted) throw Error('Cancelled HD load')
  progress(data.byteLength)
  // HTTPS and localhost have SubtleCrypto. LAN HTTP can still play using the
  // same-origin, size-bounded, self-contained geometry contract.
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data)
    const hex = Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('')
    if (hex !== asset.sha256) throw Error('HD checksum mismatch')
  }
  if (controller.signal.aborted) throw Error('Cancelled HD load')
  return data
}

function inspectSource(data:ArrayBuffer, slot:Slot, driving:boolean):Source {
  const info:{codecs:Codec[],wheelTrim?:string,textureCount?:number}={codecs:[]}
  let input:HdInput|undefined
  inspectGlb(new Uint8Array(data),slot.key,info,(json:HdDocument,bin:number)=>{
    input={data,json,bin,driving}
  })
  if (!input) throw Error('Missing HD document')
  if (info.codecs.join()!==(slot.asset.codecs||[]).join()) throw Error('Unexpected HD compression')
  return {...input,codecs:info.codecs,wheelTrim:info.wheelTrim,textureCount:info.textureCount}
}

async function decode(source:Source, slot:Slot, directory:URL, libraries:ReturnType<typeof hdDecoderCache>):Promise<Group> {
  const {codecs,wheelTrim,textureCount}=source
  slot.wheelTrim=wheelTrim
  const manager = new LoadingManager()
  manager.setURLModifier(()=>{ throw Error('No external HD dependencies') })
  const loader = new GLTFLoader(manager)
  let model:Group
  if (codecs.length) {
    const result=await decodePacked(loader,source,codecs,directory,slot.renderer,slot.controller.signal,release,libraries,textureCount)
    model=result.model
    slot.decoded=result.names
  } else model=(await parseEmbedded(loader,source,slot.controller.signal)).scene
  let meshes = 0
  model.traverse(node=>{if ((node as Mesh).isMesh) meshes++})
  if (!meshes) {release(model); throw Error('Empty HD model')}
  return model
}

function release(model:Object3D) {
  const resources = new Set<BufferGeometry|Material|Texture>()
  model.traverse(node=>{
    const mesh = node as Mesh
    if (!mesh.isMesh) return
    resources.add(mesh.geometry)
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (resources.has(material)) continue
      resources.add(material)
      for (const value of Object.values(material)) if ((value as Texture)?.isTexture) resources.add(value as Texture)
    }
  })
  for (const resource of resources) {
    // A device can be lost partway through a renderer disposal callback.
    // Finish disposing the rest of the private GLB resources regardless.
    try {resource.dispose()} catch (error) {console.warn('HD resource disposal failed',error)}
  }
}

function fitRear(geometry:BufferGeometry, body:Object3D) {
  // Match the last overhang correction in gt3.js. Its rear axle and wheel
  // arch are fixed. Only the geometry behind the arch changes length.
  const fit = body.userData.gt3RearFit
  if (!fit) return
  const {fixedEnd,rearScale}=fit
  if (rearScale===1 || (geometry.boundingBox && geometry.boundingBox.max.z<=fixedEnd)) return
  const {position,normal}=geometry.attributes
  for (let i=0;i<position.count;i++) {
    const z=position.getZ(i)
    if (z<=fixedEnd) continue
    position.setZ(i,fixedEnd+(z-fixedEnd)*rearScale)
    const x=normal.getX(i), y=normal.getY(i), nz=normal.getZ(i)/rearScale
    const length=Math.hypot(x,y,nz)||1
    normal.setXYZ(i,x/length,y/length,nz/length)
  }
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
}

// All copies from this GLB share one mount lifetime. Keep immutable indices,
// UVs and colors shared. Damage needs private position/normal data, and
// applyMatrix4 can also write tangents. The contract excludes morph targets.
function copyPanel(source:BufferGeometry) {
  const geometry=new BufferGeometry()
  geometry.name=source.name
  geometry.userData={...source.userData}
  geometry.setIndex(source.index)
  for (const [name,attr] of Object.entries(source.attributes)) geometry.setAttribute(name,attr)
  for(const {start,count,materialIndex} of source.groups) geometry.addGroup(start,count,materialIndex)
  geometry.setDrawRange(source.drawRange.start,source.drawRange.count)
  geometry.boundingSphere=source.boundingSphere?.clone() ?? null
  geometry.boundingBox=source.boundingBox?.clone() ?? null
  return geometry
}

// Keep the original low-detail venue in place. The extra model is effectively
// invisible once exponential fog leaves less than one part in 4096 of its
// intensity. A scene without this kind of fog keeps the full viewing range.
function fogRange(target:Object3D) {
  const fog=(target as Object3D & {fog?:{isFogExp2?:boolean,density:number}}).fog
  return fog?.isFogExp2 && fog.density>0 ? Math.max(600,2.89/fog.density) : Infinity
}

function landmarkView(model:Group,target:Object3D) {
  // Long grandstands and twin towers can extend several hundred metres from
  // their origin. Measure the nearest edge after all anchor transforms.
  const bounds=new Box3().setFromObject(model)
  const casters:Mesh[]=[]
  model.traverse(node=>{
    const mesh=node as Mesh
    if (!mesh.isMesh) return
    mesh.receiveShadow=true
    const materials=Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    mesh.castShadow=materials.some(m=>!m.transparent || m.alphaTest>0)
    if (mesh.castShadow) casters.push(mesh)
  })
  let enabled=true,visible=true,shadows=true
  const range=fogRange(target)
  return {
    visible(show:boolean){
      enabled=show
      model.visible=enabled && visible
    },
    scenery(eye:CameraPoint){
      if (!enabled || bounds.isEmpty()) return
      const dx=Math.max(bounds.min.x-eye.x,eye.x-bounds.max.x,0)
      const dz=Math.max(bounds.min.z-eye.z,eye.z-bounds.max.z,0)
      const distance=dx*dx+dz*dz
      const limit=range+(visible?100:0)
      visible=distance<=limit*limit
      model.visible=visible
      // The track sun's depth span is 320 m. Allow for the diagonal of its
      // 120 m footprint and a margin before a shadow caster can enter it.
      const reach=shadows?500:430
      const cast=distance<=reach*reach
      if(cast!==shadows){
        shadows=cast
        for(const mesh of casters) mesh.castShadow=cast
      }
    }
  }
}

// Work on the private GLB only. A selection can be cancelled or damaged
// during any yield. Attaching the prepared panels remains a single operation.
async function preparePanels(slot:Slot,model:Group,driving:boolean) {
  const {key,target}=slot
  let start=performance.now()
  // crumple.js maps direct children in body coordinates. Bake the export
  // transforms once so the GT3 rear follows the local impact surface.
  const meshes:Mesh[] = []
  model.updateMatrixWorld(true)
  model.traverse(node=>{if ((node as Mesh).isMesh) meshes.push(node as Mesh)})
  if (!meshes.length) throw Error('Empty HD body')
  // Damage simulation writes geometry in place. Don't share buffers even
  // when the GLB exporter has deduplicated two repeated trim pieces.
  // The active GT3 aero trim was exported in pivot coordinates. Keep
  // it out of the body-space impact map and on the original DRS linkage.
  const moving=new Set<Mesh>()
  if(key==='body:33'){
    const pivot=model.getObjectByName('RS992Flap')
    pivot?.traverse(part=>{if((part as Mesh).isMesh)moving.add(part as Mesh)})
    for(const mesh of meshes)if(mesh.name.startsWith('RS992Flap_'))moving.add(mesh)
    if(moving.size&&!target.userData.flap)throw Error('Missing active wing pivot')
  }
  const seen=new Set<BufferGeometry>()
  const channels=new Set<ArrayBufferLike>()
  const tangents=new Set<ArrayBufferLike>()
  const movingFinishes=new Map<Material,Material>()
  for (const mesh of meshes) {
    if (seen.has(mesh.geometry)) mesh.geometry=copyPanel(mesh.geometry)
    seen.add(mesh.geometry)
  }
  for (const mesh of meshes) {
    if (driving && performance.now()-start>=3) {
      await waitForHdFrame(slot.controller.signal,40)
      if (slot.controller.signal.aborted) throw Error('Cancelled HD panel preparation')
      start=performance.now()
    }
    const {geometry, material} = mesh
    if (Array.isArray(material) || !geometry.attributes.normal) throw Error('Invalid HD panel')
    if(moving.has(mesh)){
      let finish=movingFinishes.get(material)
      if(!finish){
        finish=material.clone()
        delete finish.userData.panelFollower
        movingFinishes.set(material,finish)
      }
      mesh.material=finish
    }else material.userData.panelFollower = true
    // crumple.js reads XYZ triples from Float32Array directly. Two GLB
    // primitives can share an accessor despite having distinct geometries.
    const tangent=geometry.getAttribute('tangent')
    if (tangent) {
      // One exporter may share accessor data between distinct primitives.
      if (tangents.has(tangent.array.buffer)) geometry.setAttribute('tangent',tangent.clone())
      tangents.add(tangent.array.buffer)
    }
    for (const channel of ['position','normal']) {
      const attr=geometry.getAttribute(channel)
      if (!(attr.array instanceof Float32Array) || 'isInterleavedBufferAttribute' in attr ||
          attr.normalized || attr.itemSize!==3) {
        const copy=new Float32BufferAttribute(attr.count*3,3)
        for (let i=0;i<attr.count;i++) copy.setXYZ(i,attr.getX(i),attr.getY(i),attr.getZ(i))
        geometry.setAttribute(channel,copy)
      } else if (channels.has(attr.array.buffer)) {
        geometry.setAttribute(channel,new Float32BufferAttribute(attr.array,3))
      }
      channels.add(geometry.getAttribute(channel).array.buffer)
    }
  }
  // Finish baking before reparenting anything. Reparenting a mesh can
  // invalidate the world transform of a nested mesh in the same export.
  for (const mesh of meshes) {
    if (driving && performance.now()-start>=3) {
      await waitForHdFrame(slot.controller.signal,40)
      if (slot.controller.signal.aborted) throw Error('Cancelled HD panel transform')
      start=performance.now()
    }
    const {geometry}=mesh
    if(!mesh.matrixWorld.equals(identity)) geometry.applyMatrix4(mesh.matrixWorld)
    if (key==='body:33'&&!moving.has(mesh)) fitRear(geometry,target)
  }
  return {meshes,moving}
}

function install(slot:Slot, model:Group, selection:HdSelection):Mount {
  const {kind, target, key} = slot
  const pieces:Object3D[] = []
  let restore:(()=>void)|undefined
  let landmark:ReturnType<typeof landmarkView>|undefined
  let show992Trim:((show:boolean)=>void)|undefined
  function add(parent:Object3D, part:Object3D) {
    part.userData.apexHD = key
    pieces.push(part)
    parent.add(part)
    part.updateMatrixWorld(true)
    // Authored nodes are rigid. The animated wheel and flap live outside
    // these GLBs and still propagate their world transforms down normally.
    if (kind==='cockpit' || kind==='landmark') part.traverse(child=>{
      child.matrixAutoUpdate=false
      if (kind==='landmark') child.matrixWorldAutoUpdate=false
    })
  }
  function detach() {
    try {restore?.()} finally {
      for (const part of pieces) {
        part.removeFromParent()
        if (part !== model) model.add(part)
      }
    }
  }
  try {
    if (kind === 'body') {
      const {meshes,moving}=slot.panels!
      slot.panels=undefined
      for (const mesh of meshes) {
        mesh.position.set(0,0,0)
        mesh.quaternion.identity()
        mesh.scale.setScalar(1)
        mesh.updateMatrix()
        mesh.matrixAutoUpdate = false
        mesh.receiveShadow = mesh.castShadow = true
        add(moving.has(mesh)?target.userData.flap:target, mesh)
      }
    } else if (kind === 'cockpit') {
      const wheel = target.getObjectByName('steering-wheel')
      // Use the exact anchor validated in this GLB. The live wheel owns the
      // pose, scale and rotation. Fixed controls stay on the cabin root.
      const trim = slot.wheelTrim && model.getObjectByName(slot.wheelTrim)
      if (!trim || !wheel) throw Error('Missing HD steering anchor')
      trim.position.set(0,0,0)
      trim.quaternion.identity()
      trim.scale.setScalar(1)
      trim.updateMatrix()
      if (selection.carId===34 && slot.wheelTrim==='F142WheelTrim') fitF142Column(model)
      if (slot.wheelTrim==='RS992WheelTrim') {
        const show=match992Trim(target,model,trim,selection.carId)
        show992Trim=show
        restore=()=>show(false)
      }
      add(wheel, trim)
      add(target, model)
    } else if (kind === 'landmark') {
      const id = selection.trackId!
      const anchor = (id === 'IT' ? monzaAnchor : landmarkAnchor)(id, selection.path)
      if (!anchor) throw Error('Unknown HD landmark')
      model.position.set(...anchor.position)
      model.rotation.y = anchor.rotationY
      add(target, model)
      landmark=landmarkView(model,target)
    } else {
      add(target, model)
      restore = attachLandscape(target, model)
    }
  } catch (e) {detach(); throw e}
  let attached=true
  return {
    scenery:landmark?.scenery,
    visible(show:boolean) {
      // The skyline replaces the original rings. Reduce its index density
      // without hiding the horizon or changing the shape of the landscape.
      if (kind === 'landscape') setLandscapeDetail(model,show)
      else if (landmark) landmark.visible(show)
      else for (const part of pieces) part.visible = show
      show992Trim?.(show)
    },
    remove() {
      if (!attached) return
      attached=false
      try {
        detach()
        // Only GLB-owned meshes remain under this root. Native render objects
        // must go before their source materials, especially after device loss.
        if (slot.renderer?.isWebGPURenderer) {
          try {slot.renderer.releaseScene?.(model)}
          catch (error) {console.warn('HD renderer bindings already unavailable',error)}
        }
      } finally { release(model) }
    }
  }
}

/** Single owner per game. No network request, worker or storage access on file:. */
export function createHdPack(notify:(progress:HdProgress)=>void = ()=>{}) {
  const online = /^https?:$/.test(globalThis.location?.protocol)
  const directory = online ? new URL('./hd/', location.href) : null
  let assets:Assets|undefined, request:AbortController|undefined, unavailable=false
  let selected:HdSelection|undefined, full=true, device:GPUDevice|undefined, missing=0
  let revision=0
  let eye:CameraPoint|undefined
  let approach:{x:number,z:number,rangeSquared:number}|undefined
  const slots = new Map<Kind, Slot>()
  const sources=hdSourceCache(12*1024*1024)
  const transfer=hdTransfers((asset:Asset,controller:AbortController,reload:boolean,progress:(n:number)=>void,background:boolean)=>
    fetchSource(directory!,asset,controller,reload,progress,background))
  const libraries=hdDecoderCache(directory)
  let progressTimer:ReturnType<typeof setTimeout>|undefined
  function status():HdProgress {
    let loaded=0, failed=0, bytes=0, totalBytes=0, deferred=0
    const codecs=new Set<string>()
    let fallbacks=0
    for (const slot of slots.values()) {
      bytes+=slot.bytes
      totalBytes+=slot.asset.bytes
      if (slot.mounted) {
        loaded++
        for (const label of slot.decoded||[]) codecs.add(label)
        if (slot.fallback) fallbacks++
      }
      if (slot.pending) deferred++
      if (slot.failed) failed++
    }
    const total=slots.size
    const state = !directory ? 'offline' : unavailable ? 'unavailable' : request || loaded+failed+deferred<total ? 'loading'
      : failed||deferred ? 'partial' : total ? 'ready' : 'idle'
    const catalogAction = !directory || !selected || request ? null : unavailable || failed ? 'retry' : missing ? 'refresh' : null
    return {state, revision, loaded, total, failed, bytes, totalBytes, deferred,codecs:[...codecs],fallbacks,catalogAction}
  }
  function update() {
    if (progressTimer!==undefined) {
      clearTimeout(progressTimer)
      progressTimer=undefined
    }
    notify(status())
  }
  function pump() {startHdLoads(slots,assetLimit,load,!!selected?.sim)}
  function owns(slot:Slot) {return slots.get(slot.kind)===slot}
  function remove(slot:Slot, switching=false, retiring?:AbortController[]) {
    slots.delete(slot.kind)
    // showCar detaches the old rig and synchronously builds its replacement.
    // Let that rig join an identical transfer before dropping its last reader.
    if (retiring && slot.loading) retiring.push(slot.controller)
    else if (switching && slot.loading) queueMicrotask(()=>slot.controller.abort())
    else slot.controller.abort()
    if (slot.pending) release(slot.pending)
    if (slot.mounted) {
      slot.mounted.remove()
      revision++
    }
  }
  function fallback(slot:Slot) {
    if (!owns(slot)) return
    // A mismatched wheel anchor on an alias says nothing about the original
    // model. A failed alias must not evict that model's verified bytes.
    if (sources.get(slot.asset)?.key===slot.key) sources.delete(slot.asset)
    const next=slot.alternatives?.shift()
    if (!next) {slot.failed=true;return}
    slot.controller.abort()
    slot.controller=new AbortController()
    slot.asset=next
    slot.fallback=true
    slot.bytes=0
    slot.decoded=undefined
    slot.wheelTrim=undefined
  }
  function apply(slot:Slot) {
    if (!slot.pending || !selected) return
    // Once an impact is recorded the damage controller owns its mesh table.
    // Don't append intact trim to the deformed panel. Returning to the garage
    // restores the mesh table without needing to fetch the same GLB again.
    if (slot.kind==='body' && (selected.sim?.damage?.total ?? 0)>0) return
    const model=slot.pending
    slot.pending=undefined
    try {
      slot.mounted=install(slot,model,selected)
      slot.mounted.visible(full)
      if (eye) slot.mounted.scenery?.(eye)
      revision++
    } catch {
      // A failed initial LOD swap can occur after a successful attach. Undo
      // the binding before releasing its geometry to preserve the base scene.
      if (slot.mounted) {
        slot.mounted.remove()
        slot.mounted=undefined
      } else release(model)
      fallback(slot)
    }
  }
  async function load(slot:Slot) {
    try {
      const {asset, controller}=slot
      const background=slot.kind==='landmark' || slot.kind==='landscape'
      const cached=slot.reload ? undefined : sources.get(asset)
      let data:ArrayBuffer
      if (!cached) {
        data=await transfer(asset,controller.signal,!!slot.reload,(bytes:number)=>{
          if (!owns(slot)) return
          slot.bytes=bytes
          // A local server can deliver many progress chunks in a single
          // frame. Keep status() exact but coalesce the HUD + redraw work.
          progressTimer??=setTimeout(update,80)
        },background)
        if (!owns(slot)) return
      } else {
        data=cached.data
        slot.bytes=asset.bytes
      }
      if (background && selected?.sim) await waitForHdFrame(controller.signal)
      else if (cached && (selected?.sim || asset.bytes>=524288)) await waitForHdFrame(controller.signal,40)
      if (!owns(slot)) return
      // Parse exactly once per mount. A shared file still has to pass the
      // selected vehicle's wheel and material contract. Never cache parsed
      // JSON, decoder instances or mutable Three objects across selections.
      const source=inspectSource(data,slot,!!selected?.sim)
      const entry=assets?.get(slot.key)
      // Unsupported worker formats often select a smaller geometry-only
      // file on mobile. Cache this choice too, except device-specific
      // fallbacks which are re-evaluated when the GPU device changes.
      if (!cached && !slot.fallback && ((entry?.variant ?? entry)===asset || !slot.device)) {
        sources.set(asset,{data,key:slot.key})
      }
      if (background && selected?.sim && data.byteLength>=524288) await waitForHdFrame(controller.signal)
      if (!owns(slot)) return
      const model=await decode(source,slot,directory!,libraries)
      if (!owns(slot)) {release(model); return}
      if (slot.kind==='body') {
        try {slot.panels=await preparePanels(slot,model,!!selected?.sim)}
        catch (error) {release(model);throw error}
        if (!owns(slot)) {release(model);return}
      }
      slot.pending=model
      apply(slot)
    } catch {
      if (!owns(slot)) return
      fallback(slot)
    } finally {
      slot.loading=false
      if (owns(slot)) pump()
    }
    update()
  }
  function refresh(reload=false) {
    missing=0
    approach=undefined
    if (!assets || !selected) return
    const retiring:AbortController[]=[]
    const {carId,body,cabin,inside,trackId,scene,path,renderer}=selected
    function want(kind:Kind,id:number|string|undefined,target?:Object3D|null,route?:unknown) {
      const key=kind+':'+id
      const slot=slots.get(kind)
      if (slot) {
        // Never replace an intact mounted body during a retry. The damage
        // controller may already hold references to its vertex buffers.
        if (slot.key===key && slot.target===target && slot.path===route &&
            (kind!=='cockpit' || (slot.renderer===renderer && slot.device===device)) && !(reload && slot.failed)) {
          slot.renderer=renderer
          apply(slot)
          return
        }
        // A direct sync can replace the target in the same tick even when
        // showCar() has not issued a soft clear. Keep identical network work
        // joinable until refresh has admitted the replacement slot.
        remove(slot,false,retiring)
      }
      const asset=assets!.get(key)
      if (!target || id===undefined) return
      if (!asset) {missing++;return}
      const next:Slot={key,kind,asset,target,path:route,renderer,reload,bytes:0,controller:new AbortController()}
      if (kind==='cockpit') next.device=device
      // Unsupported codecs are skipped before fetching. A damaged KTX2 or
      // unavailable worker can still use the smaller Meshopt-only fallback.
      const candidates=[asset.variant,asset.geometry].filter((item):item is Asset=>
        !!item?.codecs && canDecode(item.codecs,renderer))
      if (candidates.length) {
        next.asset=candidates[0]
        next.alternatives=[...candidates.slice(1),asset]
      }
      slots.set(kind,next)
      if (asset===invalidEntry) next.failed=true
    }
    // Keep the showroom's mesh or in-flight panel across camera cuts. Never
    // initiate a cold race download until the exterior can actually draw.
    const panel=slots.get('body')
    const retainedBody=panel && panel.key==='body:'+carId && panel.target===body &&
      (panel.mounted || panel.pending || panel.loading || panel.failed)
    const exterior=selected.bodyVisible ?? !(cabin && inside===true)
    want('body',carId,!selected.sim || retainedBody || (full && exterior) ? body : null)
    const current=slots.get('cockpit')
    // Keep an already resident cockpit warm during brief adaptive downgrades.
    // A new camera or device never starts a hidden texture transcode.
    const resident=current?.mounted && current.target===cabin && current.key==='cockpit:'+carId &&
      current.renderer===renderer && current.device===device
    want('cockpit',carId,inside!==false && (full || resident) ? cabin : null)
    // Keep the procedural landmark during an adaptive downgrade. Already
    // mounted detail is cheap to hide, but dormant downloads and workers are
    // cancelled until the high-detail hysteresis threshold is reached again.
    const landmark=slots.get('landmark')
    const sameLandmark=landmark && landmark.key==='landmark:'+trackId &&
      landmark.target===scene && landmark.path===path
    let needLandmark=!!(path && scene && (full || sameLandmark && landmark.mounted))
    const {radius,center}=assets.get('landmark:'+trackId)??{}
    // A local centre supports long stands offset from the placement origin.
    // Start at least three seconds ahead of the fog edge at 100 m/s. Once a
    // transfer begins finish it, so a replay cut cannot thrash the network.
    // Old catalogues and unknown camera positions retain eager selection.
    if (needLandmark && !sameLandmark && trackId && scene && typeof radius==='number' &&
        Number.isFinite(radius) && radius>0 && (center===undefined ||
          (Array.isArray(center) && center.length===3 && center.every(Number.isFinite)))) {
      const px=eye?.x ?? selected.sim?.x, pz=eye?.z ?? selected.sim?.z
      if (px!==undefined && pz!==undefined) {
        try {
          const anchor=(trackId==='IT' ? monzaAnchor : landmarkAnchor)(trackId,path)
          if (anchor) {
            const [ax,,az]=anchor.position
            const c=Math.cos(anchor.rotationY),s=Math.sin(anchor.rotationY)
            const [cx,,cz]=center??[0,0,0]
            const x=ax+c*cx+s*cz, z=az-s*cx+c*cz
            // Include a margin for the axis-aligned culling box of a rotated
            // venue. A lateral camera cut also re-evaluates this threshold.
            const rangeSquared=(fogRange(scene)+Math.SQRT2*radius+300)**2
            if ((x-px)**2+(z-pz)**2>rangeSquared) {
              needLandmark=false
              approach={x,z,rangeSquared}
            }
          }
        } catch { /* An unavailable anchor falls through to the normal per-model error path. */ }
      }
    }
    want('landmark',trackId,needLandmark ? scene : null,path)
    // Some wet and low-detail scenes intentionally have no distant terrain.
    // No mesh will consume the GLB in those scenes, so don't download it.
    // Monaco's translucent rainy ridge is RGBA. Preserve that material and
    // skip the opaque RGB relief, just as in scenes without any ridges.
    const hasRings=scene?.children.some(node=>node.name==='terrain-ridgeline' && (node as Mesh).isMesh &&
      (node as Mesh).geometry.getAttribute('color')?.itemSize===3)
    want('landscape',trackId,hasRings ? scene : null)
    try {pump()} finally {
      // A replacement has now joined if it needs the same file. Any unused
      // network operation is aborted synchronously before sync() returns.
      for (const controller of retiring) controller.abort()
    }
  }
  async function readManifest(reload=false) {
    const controller=request=new AbortController()
    try {
      const data=await download(new URL('manifest.json',directory!),controller,reload)
      if (request!==controller) return
      assets=catalog(data)
      // The cache key includes URL, digest and length. Unchanged primary
      // assets stay reusable across a refresh. Explicit retries bypass it.
      // A successful retry clears the previous transport failure. Keep this
      // explicit because a known-good catalog may have been absent on the
      // first request, leaving the pack in the unavailable state.
      unavailable=false
    } catch {
      if (request!==controller) return
      unavailable=!assets
      // If only the new catalog failed, a retry can still use the previous
      // known-good catalog for an asset that was temporarily unavailable.
    }
    request=undefined
    refresh(reload)
    update()
  }
  function sync(next:HdSelection) {
    if (!directory) return
    if (selected && selected.carId===next.carId && selected.body===next.body &&
      selected.cabin===next.cabin && selected.trackId===next.trackId &&
      selected.scene===next.scene && selected.path===next.path && selected.sim===next.sim &&
      selected.renderer===next.renderer && selected.inside===next.inside && selected.bodyVisible===next.bodyVisible &&
      device===next.renderer?.backend?.device) {
      const body=slots.get('body')
      if (body?.pending && !(next.sim?.damage?.total ?? 0)) {apply(body); pump(); update()}
      return
    }
    if (selected?.scene!==next.scene || selected?.path!==next.path) eye=undefined
    selected={...next}
    device=next.renderer?.backend?.device
    if (!assets && !request && !unavailable) void readManifest()
    refresh()
    update()
  }
  function clear(switching=false) {
    selected=undefined
    eye=undefined
    approach=undefined
    device=undefined
    unavailable=false
    missing=0
    for (const slot of slots.values()) remove(slot,switching)
    if (!switching) {
      request?.abort()
      request=undefined
      sources.clear()
      libraries.clear()
    }
    update()
  }
  function cockpit(inside:boolean, renderer=selected?.renderer, bodyVisible=!inside) {
    if (!selected || (!selected.cabin && !selected.sim) || (selected.inside===inside && selected.bodyVisible===bodyVisible &&
        selected.renderer===renderer && device===renderer?.backend?.device)) return
    sync({...selected,inside,bodyVisible,renderer})
  }
  function scenery(position:CameraPoint) {
    if (!selected?.scene) return
    eye=position
    if (approach && (position.x-approach.x)**2+(position.z-approach.z)**2<=approach.rangeSquared) {
      refresh()
      update()
    }
    slots.get('landmark')?.mounted?.scenery?.(position)
  }
  function retry() {
    if (!status().catalogAction) return
    unavailable=false
    // Refetch an updated catalog when models are republished, and bypass
    // immutable HTTP cache entries that previously failed their checksum.
    void readManifest(true)
    update()
  }
  function detail(scale:number) {
    const next=full ? scale>=.58 : scale>=.7
    if (next===full) return
    full=next
    if ((selected?.sim && !slots.get('body')?.mounted) ||
        (selected?.cabin && selected.inside!==false && !slots.get('cockpit')?.mounted) ||
        (selected?.scene && selected.path && !slots.get('landmark')?.mounted)) {
      const body=slots.get('body')
      const previous=slots.get('cockpit')
      const landmark=slots.get('landmark')
      const previousMissing=missing
      refresh()
      if (body!==slots.get('body') || previous!==slots.get('cockpit') || landmark!==slots.get('landmark') || previousMissing!==missing) update()
    }
    for (const slot of slots.values()) {
      if (!slot.mounted) continue
      try { slot.mounted.visible(full) }
      catch {
        slot.mounted.remove()
        slot.mounted=undefined
        revision++
        fallback(slot)
        pump()
        update()
      }
    }
  }
  // Leave initialization of the caller's UI and scene bindings synchronous.
  queueMicrotask(update)
  return {sync,clear,retry,detail,cockpit,scenery,status}
}
