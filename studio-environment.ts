import * as T from 'three'
import {PMREMGenerator as NativePMREMGenerator, MeshBasicNodeMaterial} from 'three/webgpu'
import * as tsl from 'three/src/nodes/TSL.js'
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js'
import {EXRLoader} from 'three/addons/loaders/EXRLoader.js'
import {bindStudioLighting, sourceProbe} from './studio-lighting.ts'
import {bindStudioCamera} from './studio-camera.ts'
import {bindStudioMaterials} from './studio-materials.ts'
import {createFaceCache, compactCube, readStudioImage} from './studio-image-source.ts'

type Studio = T.Scene & {environmentNode?: any, backgroundNode?: any}
type StudioOptions = {
  studio: Studio
  renderer: () => any
  available: () => boolean
  invalidate: () => void
  vehicle?: () => {root: T.Object3D, car: any}
}
type Source = {texture: T.Texture, dispose: () => void}
type Face = {image: HTMLCanvasElement | HTMLImageElement | T.DataTexture, originalSize: number, dispose: () => void}

const axes = ['+X', '−X', '+Y', '−Y', '+Z', '−Z']
const faceNames = [
  ['px','posx','positivex','right','rt','右'], ['nx','negx','negativex','left','lf','左'],
  ['py','posy','positivey','top','up','上'], ['ny','negy','negativey','bottom','down','dn','下'],
  ['pz','posz','positivez','front','ft','前'], ['nz','negz','negativez','back','bk','后']
]
const accept = '.hdr,.rgbe,.exr,.jpg,.jpeg,.png,.webp,.avif,.bmp'
const maxPixels = 8192 * 4096

class ImportError extends Error {}

function faceIndex(file: File) {
  const name = file.name.toLowerCase().replace(/\.[^.]*$/, '')
  const signed = name.match(/(?:^|[ _\.])([+-])([xyz])$/)
  if (signed) return 'xyz'.indexOf(signed[2]) * 2 + Number(signed[1] === '-')
  const parts = name.split(/[ _.-]+/)
  return faceNames.findIndex(names => names.some(token => parts.includes(token) ||
    token.length >= 3 && name.endsWith(token)))
}

function sortFaces(files: File[]) {
  const order = files.map(faceIndex)
  const known = !order.includes(-1) && new Set(order).size === 6
  return {known, files: known ? axes.map((_, i) => files[order.indexOf(i)]) : files}
}

function dimensions(width: number, height: number, cube: boolean) {
  if (!(width > 0 && height > 0)) throw new ImportError('图像尺寸无效。')
  if (width * height > maxPixels || Math.max(width, height) > 16384)
    throw new ImportError('图像过大，请选择不超过 3,355 万像素的图片。')
  if (cube && width !== height) throw new ImportError('立方体的每一面都需要正方形图片。')
}

// Validate the actual data window before the loaders allocate their output buffers.
function hdrDimensions(buffer: ArrayBuffer, exr: boolean, cube: boolean) {
  const bytes = new Uint8Array(buffer)
  const decoder = new TextDecoder('ascii')
  if (exr) {
    const view = new DataView(buffer)
    if (bytes.length < 8 || view.getUint32(0, true) !== 20000630) throw new ImportError('无法识别 EXR 文件头。')
    let pos = 8
    const token = () => {
      const end = bytes.indexOf(0, pos)
      if (end < 0 || end - pos > 255) throw new ImportError('EXR 属性无效。')
      const name = decoder.decode(bytes.subarray(pos, end))
      pos = end + 1
      return name
    }
    while (pos < bytes.length && bytes[pos]) {
      const key = token(), type = token(), size = view.getUint32(pos, true)
      pos += 4
      if (key === 'dataWindow' && type === 'box2i' && size === 16) {
        const read = (offset: number) => view.getInt32(pos + offset, true)
        dimensions(read(8) - read(0) + 1, read(12) - read(4) + 1, cube)
        return
      }
      pos += size
    }
  } else {
    const size = decoder.decode(bytes.subarray(0, 65536)).match(/-Y\s+(\d+)\s+\+X\s+(\d+)/)
    if (size) return dimensions(+size[2], +size[1], cube)
  }
  throw new ImportError('无法读取 HDR 或 EXR 图像尺寸。')
}

function readBinary(file: File, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    const cancel = () => reader.abort()
    signal.addEventListener('abort', cancel, {once: true})
    reader.onloadend = () => {
      signal.removeEventListener('abort', cancel)
      if (signal.aborted) reject(signal.reason)
      else if (reader.result instanceof ArrayBuffer) resolve(reader.result)
      else reject(new ImportError('文件读取失败，请重新选择环境图。'))
    }
    reader.readAsArrayBuffer(file)
  })
}

async function decodeFace(file: File, cube: boolean, limit: number, signal: AbortSignal): Promise<Face> {
  if (!file.size) throw new ImportError('文件为空，请重新选择图片。')
  const exr = /\.exr$/i.test(file.name)
  if (exr || /\.(hdr|rgbe)$/i.test(file.name)) {
    if (file.size > 512 * 1024 * 1024) throw new ImportError('请选择小于 512 MB 的环境图。')
    const data = await readBinary(file, signal)
    signal.throwIfAborted()
    hdrDimensions(data, exr, cube)
    const loader = exr ? new EXRLoader() : new RGBELoader()
    const parsed = loader.setDataType(T.HalfFloatType).parse(data)
    const {width, height} = parsed
    dimensions(width, height, cube)
    if (parsed.data.length !== width * height * 4)
      throw new ImportError('请使用包含 RGB 颜色通道的环境图。')

    // EXRLoader writes bottom-up rows, RGBELoader top-down. Cubes need top-down
    // faces on both backends. Panorama textures use bottom-up pixel storage.
    const flip = cube === exr
    const step = Math.ceil(Math.max(width, height) / limit)
    const w = Math.ceil(width / step), h = Math.ceil(height / step)
    const raw = parsed.data as Uint16Array
    const pixels = step === 1 && !flip ? raw : new Uint16Array(w * h * 4)
    for (let y = 0; y < h; ++y) {
      const sy = flip ? height - 1 - y * step : y * step
      for (let x = 0; x < w; ++x) {
        const from = (sy * width + x * step) * 4, to = (y * w + x) * 4
        for (let c = 0; c < 3; ++c) {
          const v = raw[from + c]
          // Keep NaNs, negative radiance and infinities out of the convolution.
          pixels[to + c] = v < 0x7c00 ? v : 0
        }
        pixels[to + 3] = 0x3c00
      }
    }
    const image = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType)
    image.colorSpace = T.LinearSRGBColorSpace
    return {image, originalSize: width, dispose: () => image.dispose()}
  }
  if (!/\.(jpe?g|png|webp|avif|bmp)$/i.test(file.name))
    throw new ImportError('支持 HDR、EXR、JPEG、PNG、WebP、AVIF 和 BMP。')
  const decoded = await readStudioImage(file, signal)
  const bitmap = decoded.image
  try {
    signal.throwIfAborted()
    const {width, height} = bitmap
    dimensions(width, height, cube)
    const scale = Math.min(1, limit / Math.max(width, height))
    const image = document.createElement('canvas')
    image.width = Math.max(1, Math.round(width * scale))
    image.height = Math.max(1, Math.round(height * scale))
    const context = image.getContext('2d', {alpha: false})
    if (!context) throw new ImportError('无法创建图像缓冲区。')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, image.width, image.height)
    return {image, originalSize: width, dispose: () => {image.width = image.height = 1}}
  } finally {
    decoded.close()
  }
}

async function loadSource(files: File[], maxTexture: number, signal: AbortSignal, progress: (text: string) => void,
  cache: ReturnType<typeof createFaceCache>): Promise<Source> {
  const cube = files.length === 6
  const limit = Math.min(maxTexture, cube ? 1024 : 4096)
  if (cube && !cache.get(files[0],limit)) {
    const loaded = await compactCube(files, limit, signal, progress)
    if (loaded) {
      const map = loaded.texture
      map.minFilter = map.magFilter = T.LinearFilter
      map.generateMipmaps = false
      for (let i = 0; i < files.length; i++) {
        const image = map.images[i] as HTMLImageElement
        cache.put(files[i],limit,image,image.naturalWidth)
      }
      return loaded
    }
  }
  const faces: Face[] = []
  let texture: T.Texture | undefined
  function dispose() {
    if (texture !== faces[0]?.image) texture?.dispose()
    for (const face of faces) face.dispose()
  }
  try {
    for (const file of files) {
      signal.throwIfAborted()
      if (cube) {
        progress('正在读取立方体 ' + (faces.length + 1) + ' / 6　' + axes[faces.length])
        await new Promise(requestAnimationFrame)
        signal.throwIfAborted()
      }
      const saved = cube ? cache.get(file,limit) : undefined
      const face = saved ? {...saved, dispose() {}} : await decodeFace(file, cube, limit, signal)
      faces.push(face)
      if (cube && !saved && !signal.aborted && face.image instanceof HTMLCanvasElement && cache.put(file,limit,face.image,face.originalSize)) {
        face.dispose = () => {}
      }
      if (face.originalSize !== faces[0].originalSize)
        throw new ImportError('立方体六张图片的尺寸必须相同。')
      if ((face.image instanceof T.DataTexture) !== (faces[0].image instanceof T.DataTexture))
        throw new ImportError('立方体请全部使用普通图片，或全部使用 HDR / EXR。')
    }
    const image = faces[0].image
    if (cube) {
      texture = new T.CubeTexture(faces.map(face => face.image))
      texture.type = image instanceof T.DataTexture ? T.HalfFloatType : T.UnsignedByteType
    } else {
      texture = image instanceof T.DataTexture ? image : new T.CanvasTexture(image)
      texture.mapping = T.EquirectangularReflectionMapping
      texture.wrapS = T.RepeatWrapping
    }
    texture.colorSpace = image instanceof T.DataTexture ? T.LinearSRGBColorSpace : T.SRGBColorSpace
    texture.minFilter = texture.magFilter = T.LinearFilter
    texture.generateMipmaps = false
    texture.needsUpdate = true
    return {texture, dispose}
  } catch (error) {
    dispose()
    throw error
  }
}

// Keep a single cube-UV texture for reflection, diffuse light and background.
// r170 sizes both temporary render targets from the full input resolution.
function filterSource(renderer: any, source: T.Texture) {
  const native = renderer.isWebGPURenderer
  const generator: any = native ? new NativePMREMGenerator(renderer) : new T.PMREMGenerator(renderer)
  const setSize = generator._setSize, allocate = generator._allocateTargets
  const maxFace = Math.min(512, renderer.capabilities.maxTextureSize / 4)
  const cube = source.mapping === T.CubeReflectionMapping
  const bytes = !native && !renderer.extensions.has('EXT_color_buffer_float')
  const previous = renderer.getRenderTarget(), autoClear = renderer.autoClear
  const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel()
  const xrEnabled = renderer.xr?.enabled
  let target: T.RenderTarget | undefined
  generator._setSize = function(size: number) {
    setSize.call(this, Math.max(64, Math.min(size, maxFace)))
  }
  generator._allocateTargets = function() {
    const result = target = allocate.call(this)
    result.depthBuffer = this._pingPongRenderTarget.depthBuffer = false
    if (bytes) result.texture.type = this._pingPongRenderTarget.texture.type = T.UnsignedByteType
    return result
  }
  // A panorama is sampled with explicit spherical UVs. Avoid WebGPU's automatic
  // allocation and generation of a complete environment mip chain for the input.
  if (native && !cube) source.mapping = T.UVMapping
  try {
    return (cube ? generator.fromCubemap(source) : generator.fromEquirectangular(source)) as T.RenderTarget
  } catch (error) {
    renderer.autoClear = autoClear
    if (renderer.xr) renderer.xr.enabled = xrEnabled
    renderer.setRenderTarget(previous, face, mip)
    target?.dispose()
    throw error
  } finally {
    generator.dispose()
  }
}

// Orthographic cameras see only the small unit box/sphere Three uses for the
// normal background. Fill those views with a far-depth quad facing the same sky.
function orthoSky(native: boolean, map: T.Texture) {
  const frame = new T.Matrix4(), orientation = new T.Matrix4()
  const intensity = {value: 1}, blur = {value: 0}
  let material: any
  if (native) {
    const ray = tsl.uniform(frame).mul(tsl.vec4(tsl.positionLocal.xy, -1, 0)).xyz.normalize()
    material = new MeshBasicNodeMaterial()
    material.vertexNode = tsl.vec4(tsl.positionLocal.xy, 1, 1)
    material.fragmentNode = tsl.vec4(tsl.pmremTexture(map, ray, tsl.backgroundBlurriness).mul(tsl.backgroundIntensity), 1)
  } else {
    material = new T.ShaderMaterial({
      defines: {
        ENVMAP_TYPE_CUBE_UV: 1,
        CUBEUV_TEXEL_WIDTH: 1 / map.image.width,
        CUBEUV_TEXEL_HEIGHT: 1 / map.image.height,
        CUBEUV_MAX_MIP: (Math.log2(map.image.height) - 2).toFixed(1)
      },
      uniforms: {sky: {value: map}, frame: {value: frame}, intensity, blur},
      vertexShader: 'varying vec2 point; void main(){point = position.xy; gl_Position = vec4(point, 1., 1.);}',
      fragmentShader: [
        'uniform sampler2D sky;', 'uniform mat4 frame;', 'uniform float intensity, blur;',
        'varying vec2 point;', '#include <common>', '#include <cube_uv_reflection_fragment>',
        'void main(){', 'vec3 ray = normalize((frame * vec4(point, -1., 0.)).xyz);',
        'gl_FragColor = vec4(textureCubeUV(sky, ray, blur).rgb * intensity, 1.);',
        '#include <tonemapping_fragment>', '#include <colorspace_fragment>', '}'
      ].join('\n')
    })
  }
  material.depthWrite = false
  material.fog = false
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  mesh.name = 'Studio orthographic sky'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = -1000
  return {
    mesh,
    align(camera: T.OrthographicCamera, rotation: T.Matrix4, scene: T.Scene) {
      const aspect = Math.abs((camera.right - camera.left) / (camera.top - camera.bottom))
      frame.makeScale(.25 * aspect, .25, 1).premultiply(orientation.extractRotation(camera.matrixWorld)).premultiply(rotation)
      intensity.value = scene.backgroundIntensity
      blur.value = scene.backgroundBlurriness
    },
    dispose() {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      material.dispose()
    }
  }
}

type Adjustments = {ev: number, yaw: number, blur: number, backdrop: boolean, ambient: number, wall: T.Color | null}

function filteredMap(texture: T.Texture | null) {
  return texture?.mapping === T.CubeUVReflectionMapping || !!(texture as any)?.isPMREMTexture
}

function mountEnvironment(options: StudioOptions, target: T.RenderTarget | null, builtin: boolean) {
  const {studio, invalidate} = options, renderer = options.renderer()
  const native = !!renderer.isWebGPURenderer
  const original = {
    environment: studio.environment, background: studio.background,
    environmentNode: studio.environmentNode, backgroundNode: studio.backgroundNode,
    environmentIntensity: studio.environmentIntensity, backgroundIntensity: studio.backgroundIntensity,
    backgroundBlurriness: studio.backgroundBlurriness, onBeforeRender: studio.onBeforeRender
  }
  const envRotation = studio.environmentRotation.clone(), bgRotation = studio.backgroundRotation.clone()
  const map = target?.texture ?? original.environment
  // The built-in fixture keeps the showroom PMREM made during renderer setup.
  // Native PMREM textures advertise isPMREMTexture while WebGL uses CubeUV.
  if (!map || !filteredMap(map)) throw new ImportError('当前车库环境暂不可用。')
  const rotation = new T.Matrix4(), ortho = orthoSky(native, map)
  let showSky = true
  let wallColor: T.Color | null = null
  let backgroundNode: any
  if (native) {
    // Three r170's native PMREM does not apply Scene.environmentRotation.
    // Rotate all three lookups (diffuse, specular and clear coat) in world space.
    const turn = tsl.uniform(rotation)
    studio.environmentNode = tsl.Fn((builder: any) => {
      const ray = turn.mul(tsl.vec4(builder.context.getUV(), 0)).xyz
      return tsl.pmremTexture(map, ray, builder.context.getTextureLevel())
    }, 'vec3')()
    const direction = turn.mul(tsl.vec4(tsl.positionWorldDirection, 0)).xyz
    backgroundNode = tsl.pmremTexture(map, direction, tsl.backgroundBlurriness)
  }
  function background(visible: boolean) {
    studio.background = visible ? map : wallColor ?? original.background
    if (native) studio.backgroundNode = visible ? backgroundNode : original.backgroundNode
  }
  studio.environment = map
  studio.add(ortho.mesh)
  studio.onBeforeRender = function(renderer, scene, camera, renderTarget) {
    original.onBeforeRender?.call(this, renderer, scene, camera, renderTarget)
    const projection = camera as T.OrthographicCamera
    ortho.mesh.visible = showSky && !!projection.isOrthographicCamera
    if (ortho.mesh.visible) ortho.align(projection, rotation, studio)
    background(showSky && !ortho.mesh.visible)
  }
  return {
    base: original.environment,
    adjust({ev, yaw, blur, backdrop, ambient, wall}: Adjustments) {
      const radians = T.MathUtils.degToRad(yaw)
      rotation.makeRotationY(-radians)
      studio.environmentRotation.set(0, radians, 0)
      studio.backgroundRotation.set(0, radians, 0)
      studio.backgroundBlurriness = blur
      studio.backgroundIntensity = 2 ** ev
      studio.environmentIntensity = (builtin ? original.environmentIntensity : 1) * 2 ** ev * ambient
      wallColor = wall
      showSky = backdrop
      background(showSky)
      invalidate()
    },
    dispose() {
      Object.assign(studio, original)
      studio.environmentRotation.copy(envRotation)
      studio.backgroundRotation.copy(bgRotation)
      ortho.dispose()
      // The native background sphere lives outside the scene hierarchy, and
      // otherwise keeps the old texture node and its bindings after a reset.
      if (native && !original.background && !original.backgroundNode) {
        const sphere = renderer._background?.delete(studio)?.backgroundMesh
        sphere?.geometry.dispose()
        sphere?.material.dispose()
      }
      target?.dispose()
      invalidate()
    }
  }
}

const panelHtml = `
<style>
#viewer.studio-backdrop>div:first-child{background:#fffffff2;padding:10px 14px;border-radius:6px;box-shadow:0 2px 14px #0810261c}
#viewer #studioEnvironment[aria-expanded=true]{background:#214cfa;color:#fff}
#studioEnvironment[data-loaded]::after{content:"";display:inline-block;width:6px;height:6px;margin:0 0 2px 5px;background:#198563;border-radius:50%}
#studioEnvironment[data-loaded]:is(:hover,[aria-expanded=true])::after{background:#87ffcc}
#viewer #studioLightPanel{position:absolute;z-index:3;right:0;bottom:70px;width:min(320px,100%);box-sizing:border-box;max-height:calc(100% - 138px);overflow:auto;overscroll-behavior:contain;pointer-events:auto;touch-action:pan-y;scrollbar-width:thin;padding:15px;background:#fffffff7;color:#101b2e;box-shadow:0 8px 34px #09132933;border-radius:9px;font:13px/1.45 'Microsoft YaHei UI',sans-serif;text-align:left}
#studioLightPanel[hidden],#studioLightPanel [hidden]{display:none!important}
#studioLightPanel .se-head,#studioLightPanel .se-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
#studioLightPanel .se-head b{font-size:16px}
#viewer #studioLightPanel .se-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:3px;padding:3px;background:#e6ecf6;border-radius:6px;margin:10px 0}
#viewer #studioLightPanel .se-tabs button{padding:6px 4px;background:transparent;color:#42516b}
#viewer #studioLightPanel .se-tabs button[aria-pressed=true],#viewer #studioLightPanel .se-presets button[aria-pressed=true]{background:#214cfa;color:white}
#studioLightPanel .se-presets{display:grid;grid-template-columns:1fr 1fr;gap:5px}
#viewer #studioLightPanel .se-presets button{display:flex;gap:6px;align-items:center;justify-content:center}
#studioLightPanel .se-presets button:before{content:"";width:11px;height:11px;border-radius:50%;background:var(--swatch);border:1px solid #a7b9d2}
#studioLightPanel .se-subtitle{margin:6px 0;font-size:12px;font-weight:bold;color:#345790}
#studioLightPanel .se-select-row{display:grid;grid-template-columns:4em minmax(0,1fr);gap:8px;align-items:center;margin:8px 0}
#studioLightPanel .se-select-row select{height:32px}
#studioLightPanel .se-note{font-size:12px;color:#485b77;margin:7px 0}
#studioLightPanel .se-kicker{font:700 11px Grid,sans-serif;color:#526584;letter-spacing:.09em;margin-left:8px}
#viewer #studioLightPanel button{padding:8px 10px;border:0;font:600 12px/1.5 'Microsoft YaHei UI',sans-serif;background:#e9effb;color:#153463;pointer-events:auto;min-width:0;cursor:pointer}
#viewer #studioLightPanel .se-head button{font:20px/1 Grid,sans-serif;padding:4px 8px;background:transparent;color:#46556a}
#viewer #studioLightPanel button:enabled:hover,#viewer #studioLightPanel button:focus-visible{background:#214cfa;color:white}
#viewer #studioLightPanel button:disabled{opacity:.55;cursor:default}
#viewer #studioLightPanel .se-reset{color:#214cfa;background:transparent;padding:6px 2px}
#studioLightPanel .se-uploads{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:12px 0 6px}
#viewer #studioLightPanel .se-uploads button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:9px 5px;font-size:13px}
#studioLightPanel button small{display:block;font:500 11px/1.4 'Microsoft YaHei UI',sans-serif}
#studioLightPanel .se-hint{color:#51617b;font-size:11px;text-align:center;margin:0 0 8px}
#studioLightPanel[data-dropping]{outline:3px solid #214cfa;outline-offset:-3px}
#studioLightPanel .se-name{font-size:13px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#153463}
#studioLightPanel .se-status{font-size:12px;color:#254781;overflow-wrap:anywhere}
#studioLightPanel .se-status[data-error]{color:#ae3418}
#studioLightPanel .se-status:not(:empty){margin-top:6px}
#studioLightPanel fieldset{padding:10px 0 2px;min-width:0;margin:10px 0 0;border:0;border-top:1px solid #dbe3ed}
#studioLightPanel fieldset:disabled{opacity:.54}
#studioLightPanel .se-slider{display:grid;grid-template-columns:3em minmax(40px,1fr) 4.4em;align-items:center;gap:7px;min-height:34px}
#studioSurfaceTools .se-slider{grid-template-columns:4em minmax(40px,1fr) 3.8em}
#studioLightPanel output{text-align:right;font-variant-numeric:tabular-nums;font-size:12px;color:#254781}
#studioLightPanel input{accent-color:#214cfa;pointer-events:auto}
#studioLightPanel input[type=range]{width:100%;margin:0;height:26px;touch-action:pan-y;cursor:ew-resize}
#studioLightPanel .se-check{display:flex;align-items:center;gap:6px;min-height:30px;cursor:pointer}
#studioLightPanel .se-check input{margin:0}
#studioLightPanel details{font-size:12px;margin-top:8px}
#studioLightPanel summary{cursor:pointer;color:#214cfa;padding:3px 0}
#studioLightPanel .se-faces{display:grid;gap:5px;margin:5px 0 8px}
#studioLightPanel .se-faces label{display:grid;grid-template-columns:2em minmax(0,1fr);align-items:center;font:700 13px Grid,sans-serif}
#studioLightPanel select{width:100%;padding:5px 4px;border-radius:4px;border:1px solid #c6d2e0;background:white;color:inherit;font-size:12px}
#viewer:has(#aeroModes:not([hidden])) #studioLightPanel{bottom:134px;max-height:calc(100% - 202px)}
@media(max-height:510px),(max-width:540px){
  #viewer #studioLightPanel,#viewer:has(#aeroModes:not([hidden])) #studioLightPanel{bottom:55px;max-height:calc(100% - 58px);padding:12px;width:min(294px,100%)}
  #viewer.studio-backdrop>div:first-child{padding:7px 9px}
  #studioLightPanel .se-uploads{margin:7px 0 4px}
  #studioLightPanel .se-slider{min-height:30px}
}
</style>
<div class="se-head"><div><b>车辆影棚</b><span class="se-kicker">STUDIO</span></div><button type="button" data-close aria-label="收起影棚设置">×</button></div>
<div class="se-tabs" role="group" aria-label="影棚工具">
  <button type="button" aria-pressed="true" aria-controls="studioEnvironmentMaps">环境图</button>
  <button type="button" aria-pressed="false" aria-controls="studioFixtures">灯光</button>
  <button type="button" aria-pressed="false" aria-controls="studioSurfaceTools">材质</button>
  <button type="button" aria-pressed="false" aria-controls="studioCameraTools">拍摄</button>
</div>
<section id="studioEnvironmentMaps">
<div class="se-uploads">
  <button type="button" data-panorama>本地全景图<small>HDR · EXR · 普通图片</small></button>
  <button type="button" data-cubemap>六面立方体<small>6 张等大正方形图</small></button>
</div>
<input type="file" id="studioPanorama" hidden aria-label="选择全景图">
<input type="file" id="studioCubemap" hidden multiple aria-label="选择立方体六张图片">
<div class="se-hint">可拖入 2∶1 全景图或六面图，文件仅在本机读取</div>
<div class="se-row"><b class="se-name">默认车库</b><button type="button" data-builtin>内置灯棚</button></div>
<div class="se-status" role="status" aria-live="polite"></div>
<button type="button" class="se-reset" data-cancel hidden>取消导入</button>
<details hidden><summary>立方体方向</summary><div class="se-faces"></div><button type="button" data-order disabled>应用方向</button></details>
<fieldset disabled>
  <label class="se-slider">亮度<input id="studioBrightness" type="range" min="-5" max="5" step="0.1" value="0" aria-label="环境亮度"><output>0.0 EV</output></label>
  <label class="se-slider">旋转<input id="studioRotation" type="range" min="-180" max="180" step="1" value="0" aria-label="环境旋转"><output>0°</output></label>
  <label class="se-slider">虚化<input id="studioBlur" type="range" min="0" max="80" step="1" value="6" aria-label="背景虚化"><output>6%</output></label>
  <div class="se-row"><label class="se-check"><input id="studioBackdrop" type="checkbox" checked>显示背景</label><button class="se-reset" type="button" data-defaults>重置参数</button></div>
</fieldset>
<button id="studioRestore" style="width:100%" type="button" disabled>恢复默认车库</button>
</section>
<section id="studioFixtures" hidden></section>
<section id="studioSurfaceTools" hidden></section>
<section id="studioCameraTools" hidden></section>`

export function bindStudioEnvironment(options: StudioOptions) {
  const {available, renderer} = options
  const viewer = document.getElementById('viewer')!
  const nav = viewer.querySelector('nav')!
  const toggle = document.createElement('button'), panel = document.createElement('aside')
  toggle.id = 'studioEnvironment'
  toggle.type = 'button'
  toggle.textContent = '影棚'
  toggle.title = '环境图、灯光、车身材质与摄影'
  toggle.setAttribute('aria-expanded', 'false')
  panel.id = 'studioLightPanel'
  panel.setAttribute('aria-label', '车辆影棚')
  toggle.setAttribute('aria-controls', panel.id)
  panel.hidden = true
  panel.innerHTML = panelHtml
  nav.insertBefore(toggle, nav.querySelector('[data-angle="top"]'))
  viewer.append(panel)

  const find = <E extends HTMLElement = HTMLElement>(selector: string) => panel.querySelector<E>(selector)!
  const button = (selector: string) => find<HTMLButtonElement>(selector)
  const input = (selector: string) => find<HTMLInputElement>(selector)
  const panorama = input('#studioPanorama'), cube = input('#studioCubemap')
  panorama.accept = cube.accept = accept
  const exposure = input('#studioBrightness'), rotation = input('#studioRotation')
  const blur = input('#studioBlur'), backdrop = input('#studioBackdrop')
  const name = find('.se-name'), status = find('.se-status')
  const cancel = button('[data-cancel]')
  const controls = find<HTMLFieldSetElement>('fieldset')
  const restore = button('#studioRestore'), details = find<HTMLDetailsElement>('details')
  const faceFields = find('.se-faces'), orderButton = button('[data-order]')
  const listeners = new AbortController()
  let active: ReturnType<typeof mountEnvironment> | null = null
  let loading: AbortController | null = null
  const faceCache = createFaceCache()
  const originalIntensity = options.studio.environmentIntensity, originalWall = options.studio.background
  let probe: T.SphericalHarmonics3 | null = null
  const lighting = bindStudioLighting(find('#studioFixtures'), options, adjust)
  const materials = bindStudioMaterials(find('#studioSurfaceTools'), options)
  const camera = bindStudioCamera(find('#studioCameraTools'), {
    ...options,
    surfaceVisible: materials.visible,
    inspectSurface(source) {
      expand(true)
      tab(button('[aria-controls="studioSurfaceTools"]'))
      materials.locate(source)
    }
  }, () => expand(false))
  const tabs = Array.from(panel.querySelectorAll<HTMLButtonElement>('.se-tabs button'))
  function tab(selected: HTMLButtonElement) {
    if (selected.getAttribute('aria-controls') === 'studioSurfaceTools') materials.open()
    for (const item of tabs) {
      item.setAttribute('aria-pressed', String(item === selected))
      find('#' + item.getAttribute('aria-controls')).hidden = item !== selected
    }
    panel.scrollTop = 0
  }
  for (const item of tabs) item.onclick = () => tab(item)

  function expand(open: boolean) {
    panel.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
    if (open) button('.se-tabs button[aria-pressed=true]').focus({preventScroll: true})
    else if (panel.contains(document.activeElement)) toggle.focus({preventScroll: true})
  }
  function message(text: string, error = false) {
    status.textContent = text
    status.toggleAttribute('data-error', error)
  }
  function adjust() {
    camera.invalidateDetails()
    const ev = exposure.valueAsNumber, yaw = rotation.valueAsNumber, softness = blur.valueAsNumber
    exposure.nextElementSibling!.textContent = (ev > 0 ? '+' : '') + ev.toFixed(1) + ' EV'
    rotation.nextElementSibling!.textContent = yaw + '°'
    blur.nextElementSibling!.textContent = softness + '%'
    blur.disabled = !backdrop.checked
    viewer.classList.toggle('studio-backdrop', !!active && backdrop.checked || lighting.enabled)
    lighting.bindSource(probe, yaw, ev)
    if (active) active.adjust({ev, yaw, blur: softness / 100, backdrop: backdrop.checked, ambient: lighting.scale, wall: lighting.backdrop})
    else {
      options.studio.background = lighting.backdrop ?? originalWall
      options.studio.environmentIntensity = originalIntensity * lighting.scale
      options.invalidate()
    }
    toggle.toggleAttribute('data-loaded', !!active || lighting.enabled)
    restore.disabled = !active && !lighting.enabled && !loading
  }
  function defaults() {
    for (const range of [exposure, rotation, blur]) range.value = range.defaultValue
    backdrop.checked = true
    adjust()
  }
  function faceOrder(files: File[], manual = false) {
    faceFields.replaceChildren()
    details.hidden = files.length !== 6
    details.open = manual
    orderButton.disabled = true
    orderButton.onclick = null
    if (details.hidden) return
    const order = files.map((_, i) => i)
    const fields = axes.map((axis, index) => {
      const label = document.createElement('label'), select = document.createElement('select')
      label.textContent = axis
      files.forEach((file, i) => select.add(new Option(file.name, String(i))))
      select.selectedIndex = index
      select.onchange = () => {
        // Swap assignments so the same face can never be submitted twice.
        const index2 = order.indexOf(select.selectedIndex)
        ;[order[index], order[index2]] = [order[index2], order[index]]
        fields[index2].selectedIndex = order[index2]
        orderButton.disabled = order.every((value, i) => value === i)
      }
      label.append(select)
      faceFields.append(label)
      return select
    })
    orderButton.onclick = () => { void load(order.map(i => files[i]), true) }
  }
  function stopImport() {
    loading?.abort()
    loading = null
    cancel.hidden = true
    panel.removeAttribute('aria-busy')
    restore.disabled = !active && !lighting.enabled
  }
  cancel.onclick = () => {
    stopImport()
    message('已取消导入，保留原有环境。')
    button('[data-panorama]').focus({preventScroll:true})
  }
  function clear() {
    stopImport()
    faceCache.clear()
    active?.dispose()
    active = null
    probe = null
    lighting.reset()
    toggle.removeAttribute('data-loaded')
    panel.removeAttribute('data-dropping')
    name.textContent = '默认车库'
    name.removeAttribute('title')
    message('')
    controls.disabled = restore.disabled = true
    panorama.value = cube.value = ''
    faceOrder([])
    defaults()
  }
  function reset() {
    expand(false)
    tab(tabs[0])
    materials.reset()
    camera.reset()
    clear()
  }
  async function load(selection: File[], reordered = false, builtin = false) {
    if (!available()) return
    loading?.abort()
    if (!reordered) faceCache.clear()
    const request = loading = new AbortController()
    const {signal} = request
    const gpu = renderer()
    let next: T.RenderTarget | undefined
    let source: Source | undefined
    let indirect: T.SphericalHarmonics3 | null = null
    try {
      if (!builtin && selection.length !== 1 && selection.length !== 6)
        throw new ImportError('请选择 1 张全景图或 6 张立方体面图。')
      panel.setAttribute('aria-busy', 'true')
      cancel.hidden = builtin
      restore.disabled = false
      const {files, known} = selection.length === 6 && !reordered ? sortFaces(selection) : {files: selection, known: true}
      if (builtin) {
        const base = active ? active.base : options.studio.environment
        if (!base) throw new ImportError('当前车库环境暂不可用。')
        if (!filteredMap(base)) {
          // A restored context may still own the original panorama. Filter a
          // disposable view of it without mutating or releasing the shared map.
          if (base.mapping !== T.EquirectangularReflectionMapping)
            throw new ImportError('当前车库环境暂不可用。')
          const texture = base.clone()
          texture.generateMipmaps = false
          texture.minFilter = T.LinearFilter
          texture.wrapS = T.RepeatWrapping
          source = {texture, dispose: () => texture.dispose()}
          indirect = sourceProbe(texture)
          next = filterSource(gpu, texture)
        }
      } else {
        message('正在读取本地环境图…')
        await new Promise(requestAnimationFrame)
        signal.throwIfAborted()
        source = await loadSource(files, gpu.capabilities.maxTextureSize, signal, message, faceCache)
        signal.throwIfAborted()
        if (renderer() !== gpu || !available()) return
        message('正在生成车身反射…')
        await new Promise(requestAnimationFrame)
        signal.throwIfAborted()
        if (renderer() !== gpu || !available()) return
        indirect = sourceProbe(source.texture)
        next = filterSource(gpu, source.texture)
      }
      active?.dispose()
      active = null
      options.studio.background = originalWall
      options.studio.environmentIntensity = originalIntensity
      active = mountEnvironment(options, next ?? null, builtin)
      probe = indirect
      next = undefined // Ownership moved to the mounted environment.
      toggle.setAttribute('data-loaded', '')
      controls.disabled = false
      name.textContent = builtin ? '内置灯棚' : files.length === 6 ? '六面立方体' : files[0].name
      name.title = name.textContent
      faceOrder(files, !known)
      message(known ? '' : '已按选择顺序载入，可在下方交换方向。')
      if (reordered) adjust()
      else defaults()
    } catch (error) {
      if (!signal.aborted) {
        message(error instanceof ImportError ? error.message : '图像读取失败，请选择完整的全景图或六面图。', true)
      }
    } finally {
      source?.dispose()
      next?.dispose()
      if (loading === request) {
        stopImport()
        if (!available()) message('')
      }
    }
  }

  toggle.onclick = () => { if (available()) expand(panel.hidden) }
  button('[data-close]').onclick = () => expand(false)
  button('[data-defaults]').onclick = defaults
  button('[data-builtin]').onclick = () => { void load([], false, true) }
  button('[data-panorama]').onclick = () => panorama.click()
  button('[data-cubemap]').onclick = () => cube.click()
  restore.onclick = clear
  for (const picker of [panorama, cube]) picker.onchange = () => {
    const files = Array.from(picker.files ?? [])
    picker.value = ''
    if (!files.length) return
    if (picker === cube && files.length !== 6) {
      message('立方体需要一次选择 6 张正方形图片。', true)
      return
    }
    void load(files)
  }
  controls.oninput = adjust
  panel.ondragover = event => {
    event.preventDefault()
    panel.setAttribute('data-dropping', '')
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  }
  panel.ondragleave = event => {
    if (!panel.contains(event.relatedTarget as Node | null)) panel.removeAttribute('data-dropping')
  }
  panel.ondrop = event => {
    event.preventDefault()
    panel.removeAttribute('data-dropping')
    tab(tabs[0])
    void load(Array.from(event.dataTransfer?.files ?? []))
  }
  window.addEventListener('keydown', event => {
    if (event.code !== 'Escape' || event.isComposing || panel.hidden || !available()) return
    event.preventDefault()
    event.stopPropagation()
    expand(false)
  }, {capture: true, signal: listeners.signal})
  window.addEventListener('pagehide', reset, {signal: listeners.signal})
  return {
    reset,
    cameraFor: camera.cameraFor,
    render(frame: T.Camera) {
      if (!available() || !materials.enabled) return camera.render(frame)
      try { return materials.render(() => camera.render(frame)) }
      catch {
        materials.reset()
        materials.open()
        message('当前设备无法显示此材质，已恢复原始着色。', true)
        tab(tabs[0])
        return camera.render(frame)
      }
    },
    dispose() {
      listeners.abort()
      reset()
      camera.dispose()
      panel.remove()
      toggle.remove()
    }
  }
}
