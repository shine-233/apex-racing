import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { NURBSCurve } from 'three/addons/curves/NURBSCurve.js'
import {exportSolid} from './vehicle-export.ts'
import {cutForExport} from './vehicle-cut-export.ts'
import {createSurfaceStudy, finishes, readings, type Finish} from './vehicle-surface-study.ts'

interface VehicleInfo {
  id: string | number
  name: string
  brand?: string
  length?: number
  width?: number
  height?: number
  base?: number
}

interface InspectorOptions {
  open: (title: string, html: string) => void
  current: () => {root: T.Object3D, car: VehicleInfo} | null
}

type Axis = 'x' | 'y' | 'z'
type View = 'side' | 'front' | 'top' | 'iso'
type Wheel = 'fl' | 'fr' | 'rl' | 'rr'
type Part = 'all' | 'body' | 'wheels' | Wheel
type SourceMaterial = T.MeshPhysicalMaterial

const labels: Record<View, string> = {side: '侧视', front: '正视', top: '俯视', iso: '等轴测'}
const partNames: Record<Part, string> = {all: '整车', body: '仅车身', wheels: '全部轮组', fl: '左前轮', fr: '右前轮', rl: '左后轮', rr: '右后轮'}
const axes: Record<Axis, string> = {x: '车宽 X', y: '车高 Y', z: '车长 Z'}
const direction: Record<View, T.Vector3> = {
  side: new T.Vector3(-1, 0, 0), front: new T.Vector3(0, 0, -1),
  top: new T.Vector3(0, 1, 0), iso: new T.Vector3(-1, 1, -1).normalize(),
}
const millimeters = (value: number) => Math.round(value * 1000)
const safeName = (value: string) => value.replace(/[^a-zA-Z0-9_㐀-鿿.-]+/g, '_').slice(0, 90) || 'vehicle'

// Build a clean, stationary model in local vehicle coordinates. No hooks, animation
// references or live renderer resources belong in a downloadable model.
function snapshotVehicle(source: T.Object3D, car: VehicleInfo) {
  const model = new T.Group()
  model.name = safeName([car.brand, car.name].filter(Boolean).join('_'))
  const geometryCache = new Map<T.BufferGeometry, Map<string, T.BufferGeometry>>()
  const textureCache = new Map<T.Texture, T.CanvasTexture | null>()
  const matCache = new Map<T.Material, T.MeshStandardMaterial>()
  const materials = new Set<T.MeshStandardMaterial>()
  const wheelParts = new Map<T.Mesh, Wheel>()
  const wheelCenters = new Map<Wheel, T.Vector3>()
  const dispose = () => {
    geometryCache.forEach(ranges => ranges.forEach(g => g.dispose()))
    materials.forEach(m => m.dispose())
    textureCache.forEach(texture => {
      if (!texture) return
      texture.dispose()
      texture.image.width = texture.image.height = 1
    })
    textureCache.clear()
    geometryCache.clear()
    matCache.clear()
    materials.clear()
    wheelParts.clear()
    wheelCenters.clear()
    model.clear()
  }

  function meshGeometry(src: T.BufferGeometry, start: number, end: number) {
    const range = start + '-' + end
    let ranges = geometryCache.get(src)
    if (!ranges) geometryCache.set(src, ranges = new Map())
    const cached = ranges.get(range)
    if (cached) return cached
    const geometry = new T.BufferGeometry()
    ranges.set(range, geometry)
    // Exporters read full buffers. Compact partial draw ranges to omit hidden
    // faces from dimensions, section lines and the downloadable meshes.
    const count = src.getAttribute('position').count
    const partial = start !== 0 || end !== (src.index?.count ?? count)
    let sourceVertices: number[] | null = null
    if (partial) {
      sourceVertices = []
      if (src.index) {
        const table = new Map<number, number>()
        const indices: number[] = []
        for (let j = start; j < end; j++) {
          const original = src.index.getX(j)
          let index = table.get(original)
          if (index === undefined) {
            index = sourceVertices.length
            table.set(original, index)
            sourceVertices.push(original)
          }
          indices.push(index)
        }
        geometry.setIndex(indices)
      } else for (let j = start; j < end; j++) sourceVertices.push(j)
    } else if (src.index) geometry.setIndex(src.index.clone())
    for (const key of ['position', 'normal', 'uv', 'uv1', 'uv2', 'uv3', 'color', 'tangent']) {
      const attr = src.getAttribute(key)
      if (!attr || (attr as T.InstancedBufferAttribute).isInstancedBufferAttribute) continue
      if (!sourceVertices && attr.array instanceof Float32Array && !(attr as T.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
        geometry.setAttribute(key, attr.clone())
        continue
      }
      const output = new T.BufferAttribute(new Float32Array((sourceVertices?.length ?? count) * attr.itemSize), attr.itemSize)
      for (let i = 0; i < output.count; i++) {
        const j = sourceVertices ? sourceVertices[i] : i
        output.setX(i, attr.getX(j))
        if (attr.itemSize > 1) output.setY(i, attr.getY(j))
        if (attr.itemSize > 2) output.setZ(i, attr.getZ(j))
        if (attr.itemSize > 3) output.setW(i, attr.getW(j))
      }
      geometry.setAttribute(key, output)
    }
    if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    return geometry
  }

  function copyImageMap(input: T.Texture | null | undefined) {
    if (!input || input.isRenderTargetTexture || input.mapping !== T.UVMapping || input.channel > 3) return null
    if (textureCache.has(input)) return textureCache.get(input) ?? null
    textureCache.set(input, null)
    const image = input.image
    if (!image?.width || !image?.height || (input as T.CompressedTexture).isCompressedTexture) return null
    try {
      const scale = Math.min(1, 2048 / Math.max(image.width, image.height))
      const copy = document.createElement('canvas')
      copy.width = Math.max(1, Math.round(image.width * scale))
      copy.height = Math.max(1, Math.round(image.height * scale))
      const ctx = copy.getContext('2d')
      if (!ctx) return null
      if (image.data) {
        if (input.type !== T.UnsignedByteType || input.format !== T.RGBAFormat ||
          image.data.length !== image.width * image.height * 4 || image.width * image.height > 16777216) return null
        const raw = new ImageData(new Uint8ClampedArray(image.data), image.width, image.height)
        if (scale === 1) ctx.putImageData(raw, 0, 0)
        else {
          const staging = document.createElement('canvas')
          staging.width = image.width
          staging.height = image.height
          const temp = staging.getContext('2d')
          if (!temp) return null
          temp.putImageData(raw, 0, 0)
          ctx.drawImage(staging, 0, 0, copy.width, copy.height)
          staging.width = staging.height = 1
        }
      } else ctx.drawImage(image, 0, 0, copy.width, copy.height)
      // Only embed origin-clean images that the GLB encoder can read.
      ctx.getImageData(0, 0, 1, 1)
      const texture = new T.CanvasTexture(copy)
      texture.channel = input.channel
      texture.colorSpace = input.colorSpace
      texture.flipY = input.flipY
      texture.wrapS = input.wrapS
      texture.wrapT = input.wrapT
      texture.offset.copy(input.offset)
      texture.repeat.copy(input.repeat)
      texture.center.copy(input.center)
      texture.rotation = input.rotation
      texture.anisotropy = Math.min(input.anisotropy, 4)
      textureCache.set(input, texture)
      return texture
    } catch { return null }
  }

  function standardMaterial(src: SourceMaterial) {
    const cached = matCache.get(src)
    if (cached) return cached
    const common: T.MeshStandardMaterialParameters = {
      color: src.color?.isColor ? src.color : 0x9ba6b5,
      map: copyImageMap(src.map), emissiveMap: copyImageMap(src.emissiveMap),
      normalMap: copyImageMap(src.normalMap),
      roughnessMap: copyImageMap(src.roughnessMap), metalnessMap: copyImageMap(src.metalnessMap),
      aoMap: copyImageMap(src.aoMap), aoMapIntensity: src.aoMapIntensity ?? 1,
      emissive: src.emissive?.isColor ? src.emissive : 0,
      emissiveIntensity: src.emissiveIntensity ?? 1,
      metalness: src.metalness ?? 0.12, roughness: src.roughness ?? 0.48,
      opacity: src.opacity ?? 1, transparent: !!src.transparent,
      vertexColors: !!src.vertexColors, side: src.side ?? T.FrontSide,
      alphaTest: src.alphaTest ?? 0, depthWrite: src.depthWrite !== false,
      flatShading: !!src.flatShading, visible: src.visible !== false,
      polygonOffset: !!src.polygonOffset, polygonOffsetUnits: src.polygonOffsetUnits ?? 0,
      polygonOffsetFactor: src.polygonOffsetFactor ?? 0,
    }
    const m = src.isMeshPhysicalMaterial
      ? new T.MeshPhysicalMaterial({...common, clearcoat: src.clearcoat, clearcoatRoughness: src.clearcoatRoughness,
        clearcoatMap: copyImageMap(src.clearcoatMap), clearcoatRoughnessMap: copyImageMap(src.clearcoatRoughnessMap),
        clearcoatNormalMap: copyImageMap(src.clearcoatNormalMap), clearcoatNormalScale: src.clearcoatNormalScale,
        sheen: src.sheen, sheenColor: src.sheenColor, sheenRoughness: src.sheenRoughness,
        transmission: src.transmission, transmissionMap: copyImageMap(src.transmissionMap), ior: src.ior,
        thickness: src.thickness, thicknessMap: copyImageMap(src.thicknessMap), dispersion: src.dispersion,
        attenuationColor: src.attenuationColor, attenuationDistance: src.attenuationDistance,
        anisotropy: src.anisotropy, anisotropyRotation: src.anisotropyRotation,
        specularColor: src.specularColor, specularIntensity: src.specularIntensity,
        iridescence: src.iridescence, iridescenceIOR: src.iridescenceIOR,
        iridescenceThicknessRange: [...src.iridescenceThicknessRange] as [number, number]})
      : new T.MeshStandardMaterial(common)
    if (m.normalMap && src.normalScale) m.normalScale.copy(src.normalScale)
    m.name = safeName(src.name || 'finish_' + (materials.size + 1))
    matCache.set(src, m)
    materials.add(m)
    return m
  }

  try {
    source.updateWorldMatrix(true, true)
    const inverse = source.matrixWorld.clone().invert()
    const hubs = new Map<T.Object3D, Wheel>()
    for (const child of source.children) {
      if (typeof child.userData?.getContactShadow !== 'function') continue
      const center = new T.Vector3().setFromMatrixPosition(child.matrixWorld).applyMatrix4(inverse)
      const id: Wheel = center.z < 0 ? (center.x < 0 ? 'fl' : 'fr') : (center.x < 0 ? 'rl' : 'rr')
      hubs.set(child, id)
      wheelCenters.set(id, center)
    }
    const matrix = new T.Matrix4(), local = new T.Matrix4(), instance = new T.Matrix4()
    const tint = new T.Color()
    source.traverseVisible(node => {
      const src = node as T.InstancedMesh
      if (!src.isMesh || src.name === 'wheel-contact' || !src.geometry?.getAttribute('position')?.count) return
      const input = (Array.isArray(src.material) ? src.material : [src.material]) as SourceMaterial[]
      if (!input.length || input.every(m => !m || !m.visible || (m.transparent && m.opacity <= 0))) return
      const {geometry: sourceGeometry} = src
      const available = sourceGeometry.index?.count ?? sourceGeometry.getAttribute('position').count
      const draw = sourceGeometry.drawRange
      const groups = Array.isArray(src.material) ? sourceGeometry.groups : [{start: 0, count: available, materialIndex: 0}]
      const parts: {geometry: T.BufferGeometry, finish: T.MeshStandardMaterial}[] = []
      for (const group of groups) {
        const srcFinish = input[group.materialIndex ?? 0]
        if (!srcFinish || !srcFinish.visible || (srcFinish.transparent && srcFinish.opacity <= 0)) continue
        const start = Math.max(0, group.start, draw.start)
        const count = Math.min(available, group.start + group.count, draw.start + draw.count) - start
        if (count < 3) continue
        const geometry = meshGeometry(sourceGeometry, start, start + count - count % 3)
        parts.push({geometry, finish: standardMaterial(srcFinish)})
      }
      if (!parts.length) return
      let ancestor = node
      while (ancestor.parent && ancestor.parent !== source) ancestor = ancestor.parent
      const wheel = hubs.get(ancestor)
      local.multiplyMatrices(inverse, src.matrixWorld)
      const count = src.isInstancedMesh ? src.count : 1
      for (let i = 0; i < count; i++) {
        matrix.copy(local)
        if (src.isInstancedMesh) {
          src.getMatrixAt(i, instance)
          matrix.multiply(instance)
          if (src.instanceColor) src.getColorAt(i, tint)
        }
        for (const part of parts) {
          let finish = part.finish
          if (src.isInstancedMesh && src.instanceColor) {
            finish = finish.clone()
            finish.color.multiply(tint)
            finish.name += '_' + i
            materials.add(finish)
          }
          const mesh = new T.Mesh(part.geometry, finish)
          mesh.name = safeName(src.name || src.parent?.name || 'part') + '_' + (model.children.length + 1)
          mesh.matrixAutoUpdate = false
          mesh.matrix.copy(matrix)
          model.add(mesh)
          if (wheel) wheelParts.set(mesh, wheel)
        }
      }
    })
    model.updateMatrixWorld(true)
    const bounds = new T.Box3().setFromObject(model, true)
    const size = bounds.getSize(new T.Vector3())
    const center = bounds.getCenter(new T.Vector3())
    if (bounds.isEmpty() || !Number.isFinite(size.length()) || size.length() <= 0) throw new Error('empty vehicle')
    return {model, bounds, center, size, materials, wheelParts, wheelCenters, dispose}
  } catch (error) {
    dispose()
    throw error
  }
}

type Snapshot = ReturnType<typeof snapshotVehicle>

// View-only mesh wrappers keep the export root intact even when users change
// the isolated component while a GLB file is being encoded.
function partView(snapshot: Snapshot, part: Part): Snapshot {
  if (part === 'all') return snapshot
  const model = new T.Group()
  model.name = snapshot.model.name + '_' + part
  for (const original of snapshot.model.children as T.Mesh[]) {
    const wheel = snapshot.wheelParts.get(original)
    if (part === 'body' ? !!wheel : part === 'wheels' ? !wheel : wheel !== part) continue
    const mesh = new T.Mesh(original.geometry, original.material)
    mesh.name = original.name
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(original.matrix)
    model.add(mesh)
  }
  if (!model.children.length) return snapshot
  model.updateMatrixWorld(true)
  const bounds = new T.Box3().setFromObject(model, true)
  const center = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3())
  if (bounds.isEmpty() || !Number.isFinite(size.length()) || size.length() <= 0) return snapshot
  return {...snapshot, model, bounds, center, size}
}

function hubDimensions(snapshot: Snapshot) {
  const hubs = snapshot.wheelCenters
  const fl = hubs.get('fl'), fr = hubs.get('fr'), rl = hubs.get('rl'), rr = hubs.get('rr')
  if (!fl || !fr || !rl || !rr || !snapshot.wheelParts.size) return ''
  const axle = millimeters(Math.abs((rl.z + rr.z - fl.z - fr.z) / 2))
  return '轴距 ' + axle + '  ·  前轮距 ' + millimeters(Math.abs(fr.x - fl.x)) + '  ·  后轮距 ' + millimeters(Math.abs(rr.x - rl.x)) + ' mm'
}

async function exportObj(snapshot: Pick<Snapshot, 'model'>, signal: AbortSignal, progress: (percent: number) => void) {
  // OBJExporter bakes world positions, but negative-scale instances require a
  // winding reversal once their transform is baked. Keep GLB data unchanged.
  const plain = new T.MeshBasicMaterial()
  const flipped = new Map<T.BufferGeometry, T.BufferGeometry>()
  const encoder = new TextEncoder(), exporter = new OBJExporter()
  const chunks: BlobPart[] = ['# Vehicle geometry in meters\n']
  let vertexOffset = 0, normalOffset = 0, uvOffset = 0, completed = 0
  let lastPause = performance.now()
  try {
    for (const part of snapshot.model.children as T.Mesh[]) {
      if (signal.aborted) throw new DOMException('Closed', 'AbortError')
      const source = part.geometry
      let geometry = source
      if (part.matrixWorld.determinant() < 0) {
        let reversed = flipped.get(source)
        if (!reversed) {
          reversed = new T.BufferGeometry()
          flipped.set(source, reversed)
          for (const name of ['position','normal','uv']) {
            const attr = source.getAttribute(name)
            if (attr) reversed.setAttribute(name, attr)
          }
          const count = source.index?.count ?? source.getAttribute('position').count
          const winding = new Uint32Array(count)
          for (let i = 0; i + 2 < count; i += 3) {
            winding[i] = source.index?.getX(i) ?? i
            winding[i + 1] = source.index?.getX(i + 2) ?? i + 2
            winding[i + 2] = source.index?.getX(i + 1) ?? i + 1
          }
          reversed.setIndex(new T.BufferAttribute(winding, 1))
        }
        geometry = reversed
      }
      const mesh = new T.Mesh(geometry, plain)
      mesh.name = part.name
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(part.matrixWorld)
      mesh.matrixWorld.copy(part.matrixWorld)
      // OBJExporter starts indexing at 1 per parse. Offset only face records,
      // keeping v, vt and vn offsets separate because UVs can be absent.
      const sourceObj = exporter.parse(mesh)
      const faceStart = sourceObj.indexOf('\nf ') + 1
      if (!faceStart || vertexOffset === 0) chunks.push(encoder.encode(sourceObj))
      else {
        chunks.push(encoder.encode(sourceObj.slice(0, faceStart)))
        const faces = sourceObj.slice(faceStart).replace(/(\d+)\/(\d*)\/(\d+)/g, (_ref, vi, uvi, ni) => {
          return (Number(vi) + vertexOffset) + '/' + (uvi ? Number(uvi) + uvOffset : '') + '/' + (Number(ni) + normalOffset)
        })
        chunks.push(encoder.encode(faces))
      }
      vertexOffset += geometry.getAttribute('position').count
      normalOffset += geometry.getAttribute('normal')?.count ?? 0
      uvOffset += geometry.getAttribute('uv')?.count ?? 0
      completed++
      if (performance.now() - lastPause > 36) {
        progress(Math.round(100 * completed / snapshot.model.children.length))
        await new Promise<void>(resolve => window.setTimeout(resolve, 0))
        lastPause = performance.now()
      }
    }
    if (signal.aborted) throw new DOMException('Closed', 'AbortError')
    return new Blob(chunks, {type: 'text/plain;charset=utf-8'})
  } finally {
    chunks.length = 0
    flipped.forEach(g => g.dispose())
    plain.dispose()
  }
}

const inspectorHtml = `
<section id="vehicleStudy" aria-label="车辆视图与剖切工具">
<style>
#dialog:has(#vehicleStudy){width:min(1190px,96vw);max-height:94dvh}
#dialog:has(#vehicleStudy) #contents{padding:0 clamp(10px,2vw,24px) 20px}
#vehicleStudy{color:var(--ink,#111b2b);font:500 14px/1.48 system-ui,sans-serif;letter-spacing:normal}
#vehicleStudy *{box-sizing:border-box}
#vehicleStudy [hidden]{display:none!important}
#vehicleStudy .vs-head,#vehicleStudy .vs-row,#vehicleStudy .vs-block{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
#vehicleStudy .vs-head{justify-content:space-between;padding:12px 0;gap:4px 18px}
#vehicleStudy .vs-name{font-size:17px;font-weight:800;overflow-wrap:anywhere}
#vehicleStudy .vs-dims{color:var(--muted,#526175);font-variant-numeric:tabular-nums;font-size:13px}
#vehicleStudy .vs-part{display:inline-flex;align-items:center;gap:7px}
#vehicleStudy .vs-part select,#vehicleStudy .vs-section{border:1px solid var(--line,#c8cfd9);border-radius:6px;background:#fff;color:#16304b;font:inherit;min-height:40px;padding:5px 9px;min-width:105px;cursor:pointer}
#vehicleStudy .vs-sizes{white-space:normal;text-align:right}
#vehicleStudy .vs-track{font-size:12px;font-variant-numeric:tabular-nums;color:#516784}
#vehicleStudy .vs-row{margin-top:10px;gap:9px 18px}
#vehicleStudy .vs-block{gap:5px}
#vehicleStudy .vs-label{font-size:13px;font-weight:700;margin-right:4px}
#vehicleStudy button,#vehicleStudy a{border:1px solid var(--line,#c8cfd9);border-radius:6px;background:#fff;color:#16304b;line-height:1.25;min-height:40px;font:inherit;font-weight:650;white-space:nowrap;padding:7px 13px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;box-shadow:none;transform:none;letter-spacing:normal}
#vehicleStudy button:hover:not(:disabled),#vehicleStudy a:hover{background:#eaf0ff;border-color:#7896e9}
#vehicleStudy button[aria-pressed=true],#vehicleStudy button[aria-pressed=true]:hover{background:var(--accent,#214cfa);color:white;border-color:transparent}
#vehicleStudy button:disabled{opacity:.45;cursor:default}
#vehicleStudy :focus-visible{outline:3px solid #fe7326;outline-offset:2px}
#vehicleStudy .vs-sheet{background:#f3f6fa;border:1px solid #c8d2de;border-radius:7px;overflow:hidden;position:relative}
#vehicleStudy canvas{display:block;width:100%;height:auto;max-height:53dvh;object-fit:contain;touch-action:pan-y;cursor:zoom-in;outline-offset:-3px}
#vehicleStudy .vs-unavailable{padding:32px 20px;text-align:center}
#vehicleStudy .vs-range{display:flex;align-items:center;gap:9px;flex:1 1 285px}
#vehicleStudy .vs-measure{padding:9px 12px;border-radius:6px;background:#edf3fc;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:13px;color:#19365a;font-variant-numeric:tabular-nums;margin-top:9px}
#vehicleStudy .vs-result{flex:1 1 250px}
#vehicleStudy .vs-zoom{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:9px;font-size:13px}
#vehicleStudy .vs-zoom input[type=range]{flex:1 1 96px;max-width:225px}
#vehicleStudy .vs-zoom .vs-factor{min-width:54px;text-align:center;font-variant-numeric:tabular-nums;font-weight:700}
#vehicleStudy .vs-zoom .vs-guide{font-size:12px;color:var(--muted,#526175)}
#vehicleStudy input[type=range]{min-width:65px;flex:1;accent-color:var(--accent,#214cfa);height:34px;margin:0;cursor:pointer}
#vehicleStudy output{font-size:13px;min-width:46px;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
#vehicleStudy .vs-step{display:flex;align-items:center;gap:5px;white-space:nowrap;font-size:13px}
#vehicleStudy .vs-step input{background:#fff;color:#183558;min-height:40px;width:82px;border:1px solid var(--line,#c8cfd9);border-radius:6px;text-align:center;padding:4px;font:600 14px/1.4 system-ui;font-variant-numeric:tabular-nums}
#vehicleStudy .vs-step button{min-width:40px;padding:6px 9px;font-size:18px}
#vehicleStudy .vs-end{margin-left:auto}
#vehicleStudy .vs-foot{border-top:1px solid var(--line,#c8cfd9);margin-top:12px;padding-top:12px}
#vehicleStudy .vs-note,#vehicleStudy .vs-status{font-size:12px;color:var(--muted,#526175);margin:7px 0 0;line-height:1.5}
#vehicleStudy .vs-status:empty{display:none}
#vehicleStudy .vs-status{color:#1546bf;font-weight:650;overflow-wrap:anywhere}
#vehicleStudy .vs-retry{max-width:100%;overflow:hidden;text-overflow:ellipsis}
@media(max-width:670px){#vehicleStudy button,#vehicleStudy a{font-size:13px;min-height:42px;padding:8px 10px}#vehicleStudy .vs-end{margin-left:0}#vehicleStudy .vs-row{gap:8px}#vehicleStudy .vs-label{font-size:12px}#vehicleStudy .vs-dims{font-size:12px}#vehicleStudy .vs-range{flex-basis:100%}#vehicleStudy .vs-head{padding-top:6px}#vehicleStudy canvas{max-height:56dvh}}
</style>
<div class="vs-head"><strong class="vs-name"></strong>
 <label class="vs-part" hidden><span>部件</span><select aria-label="独立查看车辆部件"></select></label>
 <label class="vs-part vs-finish"><span>曲面</span><select aria-label="曲面检视方式"></select></label>
 <div class="vs-sizes"><div class="vs-dims"></div><div class="vs-track"></div></div>
</div>
<div class="vs-sheet">
 <canvas width="1920" height="1100" tabindex="0" aria-label="当前车辆正交投影。选定单图后，按加减键缩放、方向键平移、Home 恢复全图。"></canvas>
 <div hidden class="vs-unavailable" role="status"></div>
</div>
<p class="vs-note vs-software" hidden>软件绘图模式使用简化光照和基础色。拖动剖切位置后松开即可刷新图纸。</p>
<div class="vs-controls">
 <div class="vs-row vs-bands" hidden>
  <label class="vs-block">条纹方向 <input type="range" min="0" max="180" value="25" step="1" aria-label="条纹方向"><span></span></label>
  <label class="vs-block">密度 <input type="range" min="2" max="32" value="9" step="1" aria-label="条纹密度"><span></span></label>
 </div>
 <p class="vs-note vs-reading" hidden></p>
 <div class="vs-row">
  <div role="group" class="vs-block" aria-label="视角">
   <button type="button" data-vs-view="all" aria-pressed="true">四图</button>
   <button type="button" data-vs-view="side" aria-pressed="false">侧视</button>
   <button type="button" data-vs-view="front" aria-pressed="false">正视</button>
   <button type="button" data-vs-view="top" aria-pressed="false">俯视</button>
   <button type="button" data-vs-view="iso" aria-pressed="false">等轴测</button>
  </div>
  <div role="group" class="vs-block" aria-label="等轴测方向">
   <button type="button" data-vs-act="spin" aria-label="等轴测旋转九十度" title="等轴测绕车旋转 90°">转向 90°</button>
   <button type="button" data-vs-act="under" aria-pressed="false" title="从车底向上观察等轴测图">看底部</button>
  </div>
  <div class="vs-block vs-end">
   <button type="button" data-vs-act="measure" aria-pressed="false">两点测量</button>
   <button type="button" data-vs-act="wire" aria-pressed="false">线框</button>
   <button type="button" data-vs-act="grid" aria-pressed="true">网格</button>
   <button type="button" data-vs-act="reset">复位</button>
  </div>
 </div>
 <div class="vs-zoom" hidden>
  <span class="vs-label">局部放大</span>
  <button type="button" data-vs-act="zoomOut" aria-label="缩小视图">−</button>
  <input type="range" min="1" max="8" value="1" step="0.05" aria-label="视图放大倍数">
  <button type="button" data-vs-act="zoomIn" aria-label="放大视图">+</button>
  <span class="vs-factor">100%</span><button type="button" data-vs-act="zoomReset">适合画面</button>
  <span class="vs-guide">滚轮缩放，放大后拖动平移。双击恢复全图。</span>
 </div>
 <div class="vs-measure" hidden><span role="status" class="vs-result"></span><button type="button" data-vs-act="clearMeasure">清除测点</button></div>
 <div class="vs-row">
  <div role="group" class="vs-block" aria-label="剖切平面">
   <span class="vs-label">剖切</span>
   <button type="button" data-vs-axis="off" aria-pressed="true">关</button>
   <button type="button" data-vs-axis="x" aria-pressed="false">车宽 X</button>
   <button type="button" data-vs-axis="y" aria-pressed="false">车高 Y</button>
   <button type="button" data-vs-axis="z" aria-pressed="false">车长 Z</button>
  </div>
  <select hidden class="vs-section" aria-label="按实际轮心选择剖切位置"></select>
  <label class="vs-range"><input type="range" min="0" max="1000" step="1" value="500" aria-label="剖切位置" disabled><output>未剖切</output></label>
  <div class="vs-step" hidden>
   <button type="button" data-vs-act="minus" aria-label="剖切位置减一毫米">−</button>
   <input type="number" min="0" step="1" inputmode="numeric" aria-label="剖切距起点的毫米数"><span>mm</span>
   <button type="button" data-vs-act="plus" aria-label="剖切位置加一毫米">+</button>
   <button type="button" data-vs-act="middle" aria-label="剖切位置回到正中" style="font-size:13px">居中</button>
  </div>
  <button type="button" data-vs-act="flip" aria-pressed="false" disabled>反向</button>
 </div>
 <p class="vs-note vs-hint"></p>
 <label class="vs-block vs-crop" hidden><input type="checkbox">三维文件只保存剖切后保留的一侧（切口不封面）</label>
</div>
<div class="vs-foot vs-row">
 <span class="vs-label">下载</span>
 <button type="button" data-vs-format="png">图纸 PNG</button>
 <button type="button" data-vs-format="svg" disabled>剖线 SVG</button>
 <button type="button" data-vs-format="nurbs" disabled>NURBS 剖线</button>
 <button type="button" data-vs-format="glb">整车 GLB</button>
 <button type="button" data-vs-format="obj">整车 OBJ</button>
 <button type="button" data-vs-format="stl">整车 STL</button>
 <button type="button" data-vs-format="usdz">整车 USDZ</button>
 <a class="vs-retry vs-end" hidden>再次下载</a>
</div>
<p class="vs-status" role="status" aria-live="polite"></p>
<p class="vs-note">图纸保留所选部件、视角、剖切和测点。NURBS 剖线以 JSON 保存实际交线的一次样条，坐标单位为米。GLB、USDZ、OBJ 的单位为米。GLB 和 USDZ 包含标准材质及可读取的贴图。OBJ 和 STL 仅含几何。STL 按毫米导出，Z 轴向上，打印前需自行处理开口和重叠面。三维模型均为静态网格，不含地面阴影、动画和自定义着色效果。</p>
</section>`


interface StudyState {
  view: View | 'all'
  axis: Axis | 'off'
  fraction: number
  flip: boolean
  wire: boolean
  finish: Finish
  angle: number
  bands: number
  grid: boolean
  measure: boolean
  picks: T.Vector3[]
  spin: number
  under: boolean
  zoom: number
  panX: number
  panY: number
}

const initialState = (): StudyState => ({view: 'all', axis: 'off', fraction: .5, flip: false, wire: false, finish:'original', angle:25, bands:9, grid: true, measure: false, picks: [], spin: 0, under: false, zoom: 1, panX: 0, panY: 0})
const WIDTH = 2240, HEIGHT = 1320
const accent = '#214cfa', cutInk = '#e24818'

function cutSpec(snapshot: Snapshot, state: StudyState) {
  const axis = state.axis
  if (axis === 'off') return null
  const position = snapshot.bounds.min[axis] + snapshot.size[axis] * state.fraction
  const sign = (state.flip ? -1 : 1) * (axis === 'y' ? -1 : 1)
  const normal = new T.Vector3()
  normal[axis] = sign
  return {axis, position, plane: new T.Plane(normal, -sign * position), sign}
}
type Cut = NonNullable<ReturnType<typeof cutSpec>>

// Compute triangle-plane intersections from the same snapshot as the preview.
function sectionSegments(snapshot: Snapshot, cut: Cut) {
  const result: number[] = []
  const onPlaneEdges = new Set<string>()
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  const first = new T.Vector3(), second = new T.Vector3()
  const localPlane = new T.Plane(), inverse = new T.Matrix4()
  for (const part of snapshot.model.children as T.Mesh[]) {
    const geometry = part.geometry
    if (Math.abs(part.matrixWorld.determinant()) < 1e-12) continue
    localPlane.copy(cut.plane).applyMatrix4(inverse.copy(part.matrixWorld).invert())
    if (geometry.boundingBox && !geometry.boundingBox.intersectsPlane(localPlane)) continue
    const pos = geometry.getAttribute('position'), index = geometry.index
    const start = geometry.drawRange.start
    const end = Math.min(index ? index.count : pos.count, start + geometry.drawRange.count)
    for (let i = start; i + 2 < end; i += 3) {
      a.fromBufferAttribute(pos, index ? index.getX(i) : i)
      b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1)
      c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2)
      const da = localPlane.distanceToPoint(a), db = localPlane.distanceToPoint(b), dc = localPlane.distanceToPoint(c)
      // An edge exactly on the cut belongs to the outline for either plane
      // orientation. Avoid duplicating it between adjacent faces and avoid
      // emitting tessellation diagonals from coplanar triangles.
      if (da === 0 && db === 0 && dc === 0) continue
      const edge = da === 0 && (db === 0 || dc === 0) || db === 0 && dc === 0
      if (edge) {
        first.copy(da === 0 ? a : b)
        second.copy(dc === 0 ? c : b)
      } else if ((da >= 0) === (db >= 0) && (db >= 0) === (dc >= 0)) continue
      else if ((da >= 0) === (db >= 0)) {
        first.lerpVectors(c, a, dc / (dc - da))
        second.lerpVectors(c, b, dc / (dc - db))
      } else if ((da >= 0) === (dc >= 0)) {
        first.lerpVectors(b, a, db / (db - da))
        second.lerpVectors(b, c, db / (db - dc))
      } else {
        first.lerpVectors(a, b, da / (da - db))
        second.lerpVectors(a, c, da / (da - dc))
      }
      if (first.distanceToSquared(second) < 1e-16) continue
      first.applyMatrix4(part.matrixWorld)
      second.applyMatrix4(part.matrixWorld)
      if (edge) {
        const p = first.toArray().map(Math.fround).join(','), q = second.toArray().map(Math.fround).join(',')
        const key = p < q ? p + '/' + q : q + '/' + p
        if (onPlaneEdges.has(key)) continue
        onPlaneEdges.add(key)
      }
      result.push(first.x, first.y, first.z, second.x, second.y, second.z)
    }
  }
  return new Float32Array(result)
}

function sectionSvg(snapshot: Snapshot, cut: Cut, data: Float32Array) {
  const view: View = cut.axis === 'x' ? 'side' : cut.axis === 'y' ? 'top' : 'front'
  const {right, up} = viewBasis(view)
  const width = projectedSpan(snapshot.size, right) * 1000
  const height = projectedSpan(snapshot.size, up) * 1000
  const v = new T.Vector3()
  const xy = (i: number) => {
    v.fromArray(data, i).sub(snapshot.center)
    return (width / 2 + v.dot(right) * 1000).toFixed(2) + ' ' + (height / 2 - v.dot(up) * 1000).toFixed(2)
  }
  const paths: string[] = []
  for (let i = 0; i < data.length; i += 6) paths.push('M' + xy(i) + 'L' + xy(i + 3))
  const w = Math.ceil(width + 2), h = Math.ceil(height + 2)
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + 'mm" height="' + h + 'mm" viewBox="-1 -1 ' + w + ' ' + h + '">' +
    '<title>' + snapshot.model.name + ' · ' + labels[view] + ' · ' + axes[cut.axis] + ' · ' + millimeters(cut.position - snapshot.bounds.min[cut.axis]) + ' mm</title>' +
    '<path fill="none" stroke="#173052" stroke-width="1.2" stroke-linecap="round" d="' + paths.join('') + '"/></svg>'
}

// Only join edges at exactly equal mesh intersections with degree two. Keep
// branch points, sharp corners and disjoint slices intact. Unit weights and
// degree one retain the original triangle intersection at every knot.
function sectionNurbs(snapshot: Snapshot, cut: Cut, data: Float32Array) {
  type Vertex = {point: T.Vector4, edges: number[]}
  const vertices = new Map<string, Vertex>()
  const edges: [Vertex, Vertex][] = []
  function vertex(i: number) {
    const x = data[i], y = data[i + 1], z = data[i + 2]
    const key = x + ',' + y + ',' + z
    let result = vertices.get(key)
    if (!result) {
      result = {point: new T.Vector4(x, y, z, 1), edges: []}
      vertices.set(key, result)
    }
    return result
  }
  for (let i = 0; i < data.length; i += 6) {
    const a = vertex(i), b = vertex(i + 3)
    if (a === b) continue
    a.edges.push(edges.length)
    b.edges.push(edges.length)
    edges.push([a, b])
  }
  const used = new Uint8Array(edges.length), curves = []
  function follow(start: Vertex, edge: number) {
    if (used[edge]) return
    const controls = [start.point], knots = [0, 0]
    let current = start, length = 0
    while (!used[edge]) {
      used[edge] = 1
      const [a, b] = edges[edge]
      const next = a === current ? b : a
      const p = current.point, q = next.point
      length += Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
      controls.push(q)
      knots.push(length)
      if (next === start || next.edges.length !== 2) break
      edge = next.edges[0] === edge ? next.edges[1] : next.edges[0]
      current = next
    }
    knots.push(length)
    const curve = new NURBSCurve(1, knots.map(d => d / length), controls, 0, knots.length - 1)
    curves.push({...curve.toJSON(), type: 'NURBSCurve', length, closed: controls.at(-1) === start.point})
  }
  // Start with open chains. The only unvisited edges then belong to cycles.
  for (const point of vertices.values()) if (point.edges.length !== 2) for (const edge of point.edges) follow(point, edge)
  edges.forEach(([start], index) => follow(start, index))
  return JSON.stringify({
    format: 'three-nurbs-section',
    version: 1,
    units: 'meters',
    vehicle: snapshot.model.name,
    axis: cut.axis,
    position: cut.position,
    normal: cut.plane.normal.toArray(),
    curves,
  }, null, 2)
}

function viewBasis(view: View, spin = 0, under = false) {
  const dir = direction[view].clone()
  if (view === 'iso') {
    dir.applyAxisAngle(new T.Vector3(0, 1, 0), spin * Math.PI / 2)
    if (under) dir.y *= -1
  }
  const right = new T.Vector3().crossVectors(view === 'top' ? new T.Vector3(0, 0, -1) : new T.Vector3(0, 1, 0), dir).normalize()
  const up = new T.Vector3().crossVectors(dir, right).normalize()
  return {dir, right, up}
}

function projectedSpan(size: T.Vector3, unit: T.Vector3) {
  return size.x * Math.abs(unit.x) + size.y * Math.abs(unit.y) + size.z * Math.abs(unit.z)
}

function studyLayout(snapshot: Snapshot, state: StudyState) {
  const {view} = state
  const blocks: [View, number, number, number, number][] = view === 'all' ? [
    ['side', 0, 0, 1420, 600], ['front', 1420, 0, 820, 600],
    ['top', 0, 600, 1420, 720], ['iso', 1420, 600, 820, 720],
  ] : [[view, 0, 0, WIDTH, HEIGHT]]
  const cells = blocks.map(([kind, x, y, w, h]) => {
    const {dir, right, up} = viewBasis(kind, state.spin, state.under)
    const spanX = projectedSpan(snapshot.size, right), spanY = projectedSpan(snapshot.size, up)
    const scale = Math.min((w - 160) / spanX, (h - 155) / spanY)
    return {kind, dir, right, up, x, y, w, h, cx: x + w / 2, cy: y + h / 2, scale, spanX, spanY, zoom: 1}
  })
  const scale = Math.min(...cells.filter(c => c.kind !== 'iso').map(c => c.scale))
  for (const cell of cells) if (cell.kind !== 'iso') cell.scale = scale
  if (view !== 'all') {
    const cell = cells[0]
    cell.zoom = state.zoom
    cell.scale *= state.zoom
    cell.cx += state.panX
    cell.cy += state.panY
  }
  return cells
}
type Cell = ReturnType<typeof studyLayout>[number]
const gridUnit = (cell: Cell) => cell.zoom <= 1 ? .1 : cell.scale >= 10000 ? .01 : cell.scale >= 4800 ? .02 : cell.scale >= 2200 ? .05 : .1

function limitPan(snapshot: Snapshot, state: StudyState) {
  const cell = studyLayout(snapshot, state)[0]
  const limitX = Math.max(0, (cell.spanX * cell.scale - (cell.w - 160)) / 2)
  const limitY = Math.max(0, (cell.spanY * cell.scale - (cell.h - 155)) / 2)
  state.panX = T.MathUtils.clamp(state.panX, -limitX, limitX)
  state.panY = T.MathUtils.clamp(state.panY, -limitY, limitY)
}

function stroke(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

// Compose a common metric drawing grid and scaled annotations.
function drawGrid(ctx: CanvasRenderingContext2D, cell: Cell) {
  const {x, y, w, h, cx, cy, scale} = cell
  const spacing = scale * gridUnit(cell)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.lineWidth = 1
  for (let i = Math.floor((x - cx) / spacing); i <= Math.ceil((x + w - cx) / spacing); i++) {
    ctx.strokeStyle = i % 5 === 0 ? '#d6dfe9' : '#e6ecf3'
    stroke(ctx, cx + i * spacing, y, cx + i * spacing, y + h)
  }
  for (let i = Math.floor((y - cy) / spacing); i <= Math.ceil((y + h - cy) / spacing); i++) {
    ctx.strokeStyle = i % 5 === 0 ? '#d6dfe9' : '#e6ecf3'
    stroke(ctx, x, cy + i * spacing, x + w, cy + i * spacing)
  }
  ctx.restore()
}

function annotate(ctx: CanvasRenderingContext2D, cell: Cell, snapshot: Snapshot, cut: Cut | null, many: boolean) {
  const {kind, x, y, w, h, cx, cy, scale, right, up, spanX, spanY} = cell
  const font = many ? 31 : 39, pad = 26
  ctx.save()
  if (cell.zoom > 1) {
    ctx.fillStyle = 'rgba(246,249,252,.94)'
    ctx.fillRect(x, y, w, 75)
    ctx.fillRect(x, y + h - 72, w, 72)
  }
  ctx.strokeStyle = '#c0cede'
  ctx.lineWidth = 3
  ctx.strokeRect(x, y, w, h)
  ctx.font = '700 ' + font + 'px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#142d4b'
  ctx.fillText(labels[kind] + (cell.zoom > 1 ? '  ·  局部 ' + Math.round(cell.zoom * 100) + '%' : ''), x + pad, y + 37)
  ctx.font = '600 ' + (font - 4) + 'px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillStyle = '#536881'
  const label = kind === 'iso'
    ? (cell.dir.x < 0 ? '左' : '右') + (cell.dir.z < 0 ? '前' : '后') + (cell.dir.y < 0 ? ' · 仰视' : ' · 俯看')
    : millimeters(spanX) + ' × ' + millimeters(spanY) + ' mm'
  ctx.fillText(label, x + w - pad, y + 37)
  if (kind !== 'iso') {
    ctx.save()
    if (cell.zoom > 1) {
      ctx.beginPath()
      ctx.rect(x, y + 75, w, h - 147)
      ctx.clip()
    }
    ctx.strokeStyle = '#8091a7'
    ctx.lineWidth = 2
    const l = cx - spanX * scale / 2, r = cx + spanX * scale / 2
    const t = cy - spanY * scale / 2, b = cy + spanY * scale / 2
    for (const xx of [l, r]) {
      for (const yy of [t, b]) {
        stroke(ctx, xx, yy, xx + (xx === l ? 21 : -21), yy)
        stroke(ctx, xx, yy, xx, yy + (yy === t ? 21 : -21))
      }
    }
    if (cut && Math.abs(cell.dir[cut.axis]) < 1e-6) {
      const offset = (cut.position - snapshot.center[cut.axis]) * scale
      const cutX = cx + right[cut.axis] * offset, cutY = cy - up[cut.axis] * offset
      ctx.save()
      ctx.setLineDash([15, 9])
      ctx.strokeStyle = cutInk
      ctx.lineWidth = 3
      if (Math.abs(right[cut.axis]) > .5) stroke(ctx, cutX, t - 13, cutX, b + 13)
      else stroke(ctx, l - 13, cutY, r + 13, cutY)
      ctx.restore()
    }
    ctx.restore()
  }
  const unit = [.5,.2,.1,.05,.02,.01,.005,.002,.001].find(value => scale * value < w * .29) ?? .001
  const left = x + pad, end = left + scale * unit, baseline = y + h - 35
  ctx.strokeStyle = accent
  ctx.lineWidth = 4
  stroke(ctx, left, baseline, end, baseline)
  for (const xx of [left, end]) stroke(ctx, xx, baseline - 9, xx, baseline + 9)
  ctx.fillStyle = accent
  ctx.textAlign = 'left'
  ctx.fillText(millimeters(unit) + ' mm', end + 14, baseline)
  if (cut) {
    ctx.textAlign = 'right'
    ctx.fillStyle = cutInk
    ctx.fillText(cut.axis.toUpperCase() + ' · ' + millimeters(cut.position - snapshot.bounds.min[cut.axis]) + ' mm', x + w - pad, baseline)
  }
  ctx.restore()
}

// All projections are orthographic. Constructing the picking ray in the vehicle
// frame keeps points selected in different viewports in the same metric space.
function pickSurface(snapshot: Snapshot, cell: Cell, x: number, y: number, state: StudyState) {
  const rayStart = snapshot.center.clone()
    .addScaledVector(cell.right, (x - cell.cx) / cell.scale)
    .addScaledVector(cell.up, (cell.cy - y) / cell.scale)
    .addScaledVector(cell.dir, snapshot.size.length() * 2 + 1)
  const ray = new T.Raycaster(rayStart, cell.dir.clone().negate())
  const cut = cutSpec(snapshot, state)
  const hits = ray.intersectObjects(snapshot.model.children, false)
  for (const hit of hits) {
    if (cut && cut.plane.distanceToPoint(hit.point) < -1e-6) continue
    const material = (hit.object as T.Mesh).material
    const m = Array.isArray(material) ? material[hit.face?.materialIndex ?? 0] : material
    if (m?.visible && !(m.transparent && m.opacity <= 0)) return hit.point.clone()
  }
  return null
}

function measurementText(points: T.Vector3[]) {
  const [a, b] = points
  if (!a) return '在任一视图点选车身表面，放置 A 点。'
  if (!b) return '已选定 A 点。点选另一个表面放置 B 点，也可以先切换视角。'
  const delta = b.clone().sub(a)
  return '直线距离 ' + millimeters(delta.length()) + ' mm   ·   ΔX ' + millimeters(delta.x) + '   ·   ΔY ' + millimeters(delta.y) + '   ·   ΔZ ' + millimeters(delta.z) + ' mm。再点一次开始新测量。'
}

function drawMeasurements(ctx: CanvasRenderingContext2D, snapshot: Snapshot, cell: Cell, points: T.Vector3[]) {
  if (!points.length) return
  const [a, b] = points.map(point => {
    const local = point.clone().sub(snapshot.center)
    return new T.Vector2(cell.cx + local.dot(cell.right) * cell.scale, cell.cy - local.dot(cell.up) * cell.scale)
  })
  ctx.save()
  ctx.beginPath()
  if (cell.zoom > 1) ctx.rect(cell.x, cell.y + 75, cell.w, cell.h - 147)
  else ctx.rect(cell.x, cell.y, cell.w, cell.h)
  ctx.clip()
  ctx.font = '700 29px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (b) {
    ctx.lineWidth = 9
    ctx.strokeStyle = 'white'
    stroke(ctx, a.x, a.y, b.x, b.y)
    ctx.lineWidth = 5
    ctx.strokeStyle = accent
    stroke(ctx, a.x, a.y, b.x, b.y)
    const text = 'AB  ' + millimeters(points[0].distanceTo(points[1])) + ' mm'
    const halfWidth = Math.ceil(ctx.measureText(text).width / 2) + 14
    const clamp = T.MathUtils.clamp
    const mx = clamp((a.x + b.x) / 2, cell.x + halfWidth + 8, cell.x + cell.w - halfWidth - 8)
    const my = clamp((a.y + b.y) / 2 + ((a.y + b.y) / 2 > cell.cy ? -67 : 67), cell.y + 80, cell.y + cell.h - 80)
    ctx.fillStyle = '#173b78'
    ctx.fillRect(mx - halfWidth, my - 23, 2 * halfWidth, 46)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(text, mx, my)
  }
  for (const [i, p] of [a, b].entries()) {
    if (!p) continue
    ctx.beginPath()
    ctx.arc(p.x, p.y, 10, 0, 2 * Math.PI)
    ctx.fillStyle = accent
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = '#fff'
    ctx.stroke()
    const text = i ? 'B' : 'A'
    const dx = (i === 1 && b && b.x < a.x) || (i === 0 && (!b || a.x <= b.x)) ? -28 : 28
    ctx.lineWidth = 6
    ctx.strokeText(text, p.x + dx, p.y - 16)
    ctx.fillStyle = '#142d4b'
    ctx.fillText(text, p.x + dx, p.y - 16)
  }
  ctx.restore()
}

// A device can support the garage backend yet have no free WebGL 2 context.
// For that case, rasterize untextured triangles into a small CPU depth buffer.
function makeSoftwarePreview(snapshot: Snapshot, canvas: HTMLCanvasElement) {
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d', {alpha: false})
  const layer = document.createElement('canvas')
  const width = layer.width = WIDTH / 2, height = layer.height = HEIGHT / 2
  const painter = layer.getContext('2d')
  if (!ctx || !painter) throw new Error('2D canvas unavailable')
  const image = painter.createImageData(width, height)
  const pixels = image.data, depth = new Float32Array(width * height)
  const point = new T.Vector3(), base = new T.Color(), light = new T.Vector3(-.4, .8, -.55).normalize()
  const localPositions = new Map<T.Mesh, Float32Array>()
  let projected = new Float32Array(0)
  let key = '', points = new Float32Array(0)
  function updateContour(cut: Cut | null) {
    const token = cut ? cut.axis + cut.position : ''
    if (token !== key) {
      points = cut ? sectionSegments(snapshot, cut) : new Float32Array(0)
      key = token
    }
    return points
  }
  function setModel(next: Snapshot) {
    if (next === snapshot) return
    snapshot = next
    localPositions.clear()
    key = 'new'
  }
  function drawCell(cell: Cell, cut: Cut | null, wire: boolean) {
    const {right, up, dir} = cell
    const cx = cell.cx * .5, cy = cell.cy * .5, s = cell.scale * .5
    const x0 = cell.x / 2, x1 = (cell.x + cell.w) / 2 - 1
    const y0 = cell.y / 2, y1 = (cell.y + cell.h) / 2 - 1
    for (const part of snapshot.model.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]) {
      const {geometry, material} = part
      const attr = geometry.getAttribute('position'), index = geometry.index
      let xyz = localPositions.get(part)
      if (!xyz) {
        xyz = new Float32Array(attr.count * 3)
        for (let j = 0; j < attr.count; j++) {
          point.fromBufferAttribute(attr, j).applyMatrix4(part.matrixWorld).sub(snapshot.center).toArray(xyz, j * 3)
        }
        localPositions.set(part, xyz)
      }
      if (projected.length < attr.count * 4) projected = new Float32Array(attr.count * 4)
      const p = projected
      for (let j = 0; j < attr.count; j++) {
        point.fromArray(xyz, j * 3)
        const k = j * 4
        p[k] = cx + point.dot(right) * s
        p[k + 1] = cy - point.dot(up) * s
        p[k + 2] = point.dot(dir)
        p[k + 3] = cut ? (point[cut.axis] + snapshot.center[cut.axis] - cut.position) * cut.sign : 1
      }
      const color = material.vertexColors ? geometry.getAttribute('color') : undefined
      const count = index?.count ?? attr.count
      const reversed = part.matrixWorld.determinant() < 0
      for (let j = 0; j + 2 < count; j += 3) {
        const a = (index ? index.getX(j) : j) * 4
        const b = (index ? index.getX(j + 1) : j + 1) * 4
        const c = (index ? index.getX(j + 2) : j + 2) * 4
        const da = p[a + 3], db = p[b + 3], dc = p[c + 3]
        if (Math.max(da, db, dc) < 0) continue
        const ax = p[a], ay = p[a + 1], bx = p[b], by = p[b + 1], tx = p[c], ty = p[c + 1]
        const cross = (bx - ax) * (ty - ay) - (by - ay) * (tx - ax)
        if (Math.abs(cross) < .001) continue
        const front = (cross < 0) !== reversed
        if ((material.side === T.FrontSide && !front) || (material.side === T.BackSide && front)) continue
        const left = Math.max(x0, Math.ceil(Math.min(ax, bx, tx) - .5)), rightEdge = Math.min(x1, Math.floor(Math.max(ax, bx, tx) - .5))
        const top = Math.max(y0, Math.ceil(Math.min(ay, by, ty) - .5)), bottom = Math.min(y1, Math.floor(Math.max(ay, by, ty) - .5))
        if (left > rightEdge || top > bottom) continue
        const i = a / 4 * 3, k = b / 4 * 3, m = c / 4 * 3
        const ux = xyz[k] - xyz[i], uy = xyz[k + 1] - xyz[i + 1], uz = xyz[k + 2] - xyz[i + 2]
        const vx = xyz[m] - xyz[i], vy = xyz[m + 1] - xyz[i + 1], vz = xyz[m + 2] - xyz[i + 2]
        point.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize()
        if (point.dot(dir) < 0) point.negate()
        const intensity = .53 + .51 * Math.max(0, point.dot(light)) + .17 * Math.max(0, point.y)
        base.copy(material.color)
        if (color) {
          base.r *= color.getX(a / 4)
          base.g *= color.getY(a / 4)
          base.b *= color.getZ(a / 4)
        }
        base.multiplyScalar(intensity).add(material.emissive).convertLinearToSRGB()
        const az = p[a + 2], bz = p[b + 2], cz = p[c + 2]
        const inverse = 1 / cross
        const alpha = material.transparent ? Math.max(.28, material.opacity) * 255 : 255
        for (let y = top; y <= bottom; y++) {
          const dy = y + .5 - ay
          for (let x = left; x <= rightEdge; x++) {
            const dx = x + .5 - ax
            const wb = (dx * (ty - ay) - dy * (tx - ax)) * inverse
            const wc = ((bx - ax) * dy - (by - ay) * dx) * inverse
            const wa = 1 - wb - wc
            if (wa < 0 || wb < 0 || wc < 0 || (wire && Math.min(wa, wb, wc) > .045)) continue
            if (cut && wa * da + wb * db + wc * dc < 0) continue
            const z = wa * az + wb * bz + wc * cz
            const offset = y * width + x
            if (depth[offset] >= z) continue
            depth[offset] = z
            const pixel = offset * 4
            pixels[pixel] = wire ? 25 : base.r * 255
            pixels[pixel + 1] = wire ? 54 : base.g * 255
            pixels[pixel + 2] = wire ? 94 : base.b * 255
            pixels[pixel + 3] = wire ? 255 : alpha
          }
        }
      }
    }
  }
  const draw = (state: StudyState, dragging: boolean) => {
    // Defer full CPU rerasterization during continuous range input.
    if (dragging) return
    const cells = studyLayout(snapshot, state)
    const cut = cutSpec(snapshot, state)
    updateContour(cut)
    ctx.fillStyle = '#f6f9fc'
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
    depth.fill(-Infinity)
    pixels.fill(0)
    for (const cell of cells) {
      if (state.grid) drawGrid(ctx, cell)
      drawCell(cell, cut, state.wire)
    }
    painter.putImageData(image, 0, 0)
    ctx.drawImage(layer, 0, 0, WIDTH, HEIGHT)
    for (const cell of cells) {
      if (cut && cell.dir[cut.axis] * cut.sign < -.01) {
        ctx.beginPath()
        for (let i = 0; i < points.length; i += 3) {
          point.fromArray(points, i).sub(snapshot.center)
          const x = cell.cx + point.dot(cell.right) * cell.scale, y = cell.cy - point.dot(cell.up) * cell.scale
          if (i % 6 === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.lineWidth = 2
        ctx.strokeStyle = cutInk
        ctx.stroke()
      }
      annotate(ctx, cell, snapshot, cut, cells.length > 1)
      if (state.measure) drawMeasurements(ctx, snapshot, cell, state.picks)
    }
  }
  const dispose = () => {
    localPositions.clear()
    points = projected = new Float32Array(0)
    layer.width = layer.height = 1
  }
  return {draw, dispose, updateContour, setModel}
}

// Isolated renderer for the technical sheet. The live garage can use either backend.
function makePreview(snapshot: Snapshot, canvas: HTMLCanvasElement, onLost: () => void) {
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d', {alpha: false})
  if (!ctx) throw new Error('2D canvas unavailable')
  const renderer = new T.WebGLRenderer({alpha: true, antialias: true, powerPreference: 'low-power'})
  const scene = new T.Scene(), overlay = new T.Scene()
  const camera = new T.OrthographicCamera()
  const wire = new T.MeshBasicMaterial({color: 0x163963, wireframe: true, side: T.DoubleSide})
  const surfaces = createSurfaceStudy()
  const rim = new T.LineBasicMaterial({color: 0xf64a16, toneMapped: false})
  let contour: T.LineSegments | undefined
  let cutKey = ''
  let points = new Float32Array(0)
  let env: T.WebGLRenderTarget | undefined
  const dispose = () => {
    renderer.domElement.removeEventListener('webglcontextlost', onLost)
    scene.environment = null
    scene.clear()
    overlay.clear()
    env?.dispose()
    contour?.geometry.dispose()
    rim.dispose()
    wire.dispose()
    surfaces.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.width = renderer.domElement.height = 1
  }
  try {
    renderer.setSize(WIDTH, HEIGHT, false)
    renderer.domElement.addEventListener('webglcontextlost', onLost)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.setClearColor(0x000000, 0)
    scene.add(snapshot.model, new T.HemisphereLight(0xf4faff, 0xa7b2c3, 1.12))
    const key = new T.DirectionalLight(0xfff6e9, 2.05)
    key.position.set(-3, 5, -4)
    const fill = new T.DirectionalLight(0xd3e6ff, 1.3)
    fill.position.set(4, 2, 3)
    scene.add(key, fill)
    if (renderer.extensions.has('EXT_color_buffer_float')) {
      const room = new RoomEnvironment()
      const pmrem = new T.PMREMGenerator(renderer)
      try {
        env = pmrem.fromScene(room, .04)
        scene.environment = env.texture
        scene.environmentIntensity = .67
      } catch { /* Direct lighting remains available on limited devices. */ }
      finally { room.dispose(); pmrem.dispose() }
    }
    renderer.autoClear = false
    camera.near = .01
    camera.far = snapshot.size.length() * 5 + 2
  } catch (error) {
    dispose()
    throw error
  }
  const updateContour = (cut: Cut | null) => {
    const next = cut ? cut.axis + cut.position : ''
    if (cutKey !== next) {
      if (contour) {
        overlay.remove(contour)
        contour.geometry.dispose()
        contour = undefined
      }
      points = cut ? sectionSegments(snapshot, cut) : new Float32Array(0)
      if (points.length) {
        const geometry = new T.BufferGeometry()
        geometry.setAttribute('position', new T.BufferAttribute(points, 3))
        contour = new T.LineSegments(geometry, rim)
        overlay.add(contour)
      }
      cutKey = next
    }
    return points
  }
  const draw = (state: StudyState, dragging: boolean) => {
    const cells = studyLayout(snapshot, state)
    const cut = cutSpec(snapshot, state)
    if (!dragging) updateContour(cut)
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    ctx.fillStyle = '#f6f9fc'
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
    for (const cell of cells) {
      if (state.grid) drawGrid(ctx, cell)
      const {x, y, w, h, scale, up, dir} = cell
      camera.left = (x - cell.cx) / scale
      camera.right = (x + w - cell.cx) / scale
      camera.bottom = (cell.cy - y - h) / scale
      camera.top = (cell.cy - y) / scale
      camera.up.copy(up)
      camera.position.copy(snapshot.center).addScaledVector(dir, snapshot.size.length() * 2 + 1)
      scene.overrideMaterial = state.wire ? wire : surfaces.material(state.finish, state.angle, state.bands,
        snapshot.size.length() * 2 + 1, projectedSpan(snapshot.size, dir))
      camera.lookAt(snapshot.center)
      camera.updateProjectionMatrix()
      renderer.setViewport(x, HEIGHT - y - h, w, h)
      renderer.setScissor(x, HEIGHT - y - h, w, h)
      renderer.clippingPlanes = cut ? [cut.plane] : []
      renderer.render(scene, camera)
      if (cut && !dragging && contour) {
        renderer.clippingPlanes = []
        contour.position.copy(cut.plane.normal).multiplyScalar(-.001)
        renderer.render(overlay, camera)
      }
    }
    renderer.setScissorTest(false)
    ctx.drawImage(renderer.domElement, 0, 0)
    for (const cell of cells) {
      annotate(ctx, cell, snapshot, cut, cells.length > 1)
      if (state.measure) drawMeasurements(ctx, snapshot, cell, state.picks)
    }
  }
  const setModel = (next: Snapshot) => {
    if (next === snapshot) return
    scene.remove(snapshot.model)
    snapshot = next
    scene.add(snapshot.model)
    camera.far = snapshot.size.length() * 5 + 2
    cutKey = 'changed'
  }
  return {draw, dispose, updateContour, setModel}
}

// The exported sheet should remain identifiable outside the garage dialog.
async function exportStudyPng(canvas: HTMLCanvasElement, snapshot: Snapshot, car: VehicleInfo,
  part: Part, state: StudyState, tracks: string, software: boolean) {
  const page = document.createElement('canvas')
  page.width = WIDTH
  page.height = HEIGHT + 246
  const ctx = page.getContext('2d', {alpha: false})
  if (!ctx) throw new Error('PNG drawing context unavailable')
  try {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, page.width, page.height)
    ctx.drawImage(canvas, 0, 0)
    ctx.fillStyle = '#142d4b'
    ctx.fillRect(0, HEIGHT, WIDTH, 7)
    ctx.textBaseline = 'middle'
    ctx.font = '750 48px system-ui, sans-serif'
    ctx.fillText([car.brand, car.name].filter(Boolean).join(' '), 35, HEIGHT + 63, WIDTH - 650)
    ctx.textAlign = 'right'
    ctx.font = '700 37px system-ui, sans-serif'
    ctx.fillStyle = accent
    ctx.fillText(partNames[part] + '   /   ' + (state.view === 'all' ? '三视图与等轴测' : labels[state.view]), WIDTH - 35, HEIGHT + 63)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#203d59'
    ctx.font = '600 33px system-ui, sans-serif'
    const {size} = snapshot
    const dimensions = '外形长 × 宽 × 高    ' + [size.z, size.x, size.y].map(millimeters).join(' × ') + ' mm'
    ctx.fillText(dimensions, 35, HEIGHT + 128, WIDTH / 2 - 55)
    ctx.textAlign = 'right'
    ctx.fillText(tracks, WIDTH - 35, HEIGHT + 128, WIDTH / 2 - 55)
    const cut = cutSpec(snapshot, state)
    const details: string[] = []
    if (cut) {
      const reference = {x: 'X 负向外缘', y: '最低点', z: '最前端'}[cut.axis]
      details.push('距' + reference + ' ' + millimeters(cut.position - snapshot.bounds.min[cut.axis]) + ' mm，保留 ' + (cut.sign > 0 ? '+' : '−') + cut.axis.toUpperCase() + ' 侧')
    }
    if (state.measure && state.picks.length === 2) {
      const [a, b] = state.picks
      const delta = b.clone().sub(a)
      details.push('AB ' + millimeters(delta.length()) + ' mm   ΔXYZ (' + delta.toArray().map(millimeters).join(', ') + ') mm')
    }
    if (state.grid) details.push('小格 ' + millimeters(gridUnit(studyLayout(snapshot, state)[0])) + ' mm')
    if (state.wire) details.push('线框')
    else if (state.finish !== 'original') details.push(finishes[state.finish] + (state.finish === 'zebra' ? ' ' + state.angle + '° × ' + state.bands : ''))
    if (software) details.push('软件绘图')
    details.push('尺寸取自游戏模型')
    ctx.textAlign = 'left'
    ctx.fillStyle = '#526782'
    ctx.font = '500 30px system-ui, sans-serif'
    ctx.fillText(details.join('    /    '), 35, HEIGHT + 195, WIDTH - 70)
    return await new Promise<Blob>((resolve, reject) => page.toBlob(data => data ? resolve(data) : reject(new Error('PNG')), 'image/png'))
  } finally {
    page.width = page.height = 1
  }
}

// Bind per-dialog listeners and own every URL until the dialog closes.
function mountInspector(whole: Snapshot, car: VehicleInfo) {
  let snapshot = whole
  const panel = document.querySelector<HTMLElement>('#vehicleStudy')!
  const dialog = panel.closest('dialog')!
  const find = <E extends HTMLElement = HTMLElement>(selector: string) => panel.querySelector<E>(selector)!
  const canvas = find<HTMLCanvasElement>('canvas')
  const parts = find<HTMLSelectElement>('.vs-part select')
  const finish = find<HTMLSelectElement>('.vs-finish select')
  for (const [key, label] of Object.entries(finishes)) finish.add(new Option(label, key))
  const [angle, bands] = Array.from(panel.querySelectorAll<HTMLInputElement>('.vs-bands input'))
  const presets = find<HTMLSelectElement>('.vs-section')
  const crop = find<HTMLInputElement>('.vs-crop input')
  const slider = find<HTMLInputElement>('.vs-range input[type=range]')
  const magnifier = find<HTMLInputElement>('.vs-zoom input')
  const distance = find<HTMLInputElement>('input[type=number]')
  const output = find<HTMLOutputElement>('output')
  const status = find('.vs-status')
  const retry = find<HTMLAnchorElement>('.vs-retry')
  const acts = (action: string) => find<HTMLButtonElement>('[data-vs-act="' + action + '"]')
  const controls = Array.from(panel.querySelectorAll<HTMLButtonElement>('button'))
  const exports = controls.filter(button => button.dataset.vsFormat)
  const signalOwner = new AbortController()
  const {signal} = signalOwner
  const state = initialState()
  let preview: ReturnType<typeof makePreview> | undefined
  let frame = 0, dragTimer = 0, dragging = false, busy = false, closed = false, ready = false, software = false
  const urls = new Map<string, string>()
  const observer = new MutationObserver(() => { if (!panel.isConnected) close() })
  function close() {
    if (closed) return
    closed = true
    observer.disconnect()
    signalOwner.abort()
    cancelAnimationFrame(frame)
    clearTimeout(dragTimer)
    for (const url of urls.values()) URL.revokeObjectURL(url)
    urls.clear()
    retry.removeAttribute('href')
    preview?.dispose()
    preview = undefined
    canvas.width = canvas.height = 1
    // Exporters may still be walking the geometry when the native dialog closes.
    if (!busy) whole.dispose()
  }
  dialog.addEventListener('close', close, {signal, once: true})
  window.addEventListener('pagehide', close, {signal, once: true})
  observer.observe(dialog, {childList: true, subtree: true})
  find('.vs-name').textContent = [car.brand, car.name].filter(Boolean).join(' ')
  const tracks = hubDimensions(whole)
  const cuts = new Map<string, {axis: Axis, position: number, label: string}>()
  if (tracks) {
    for (const [id, text] of Object.entries(partNames)) parts.add(new Option(text, id))
    find('.vs-part').hidden = false
    const hubs = whole.wheelCenters
    const pair = (first: Wheel, second: Wheel, axis: Axis) => (hubs.get(first)![axis] + hubs.get(second)![axis]) / 2
    cuts.set('front', {axis: 'z', position: pair('fl','fr','z'), label: '前轴中心'})
    cuts.set('rear', {axis: 'z', position: pair('rl','rr','z'), label: '后轴中心'})
    cuts.set('center', {axis: 'x', position: (pair('fl','fr','x') + pair('rl','rr','x')) / 2, label: '纵向中面'})
    cuts.set('fl', {axis: 'x', position: hubs.get('fl')!.x, label: '左前轮纵面'})
    cuts.set('fr', {axis: 'x', position: hubs.get('fr')!.x, label: '右前轮纵面'})
    cuts.set('rl', {axis: 'x', position: hubs.get('rl')!.x, label: '左后轮纵面'})
    cuts.set('rr', {axis: 'x', position: hubs.get('rr')!.x, label: '右后轮纵面'})
    cuts.set('front-height', {axis: 'y', position: pair('fl','fr','y'), label: '前轮心高度'})
    cuts.set('rear-height', {axis: 'y', position: pair('rl','rr','y'), label: '后轮心高度'})
  }
  function selectPart(id: Part) {
    resetZoom()
    snapshot = partView(whole, id)
    if (snapshot === whole) id = 'all'
    parts.value = id
    for (const button of exports) {
      const format = button.dataset.vsFormat
      if (format && ['glb','obj','stl','usdz'].includes(format)) button.textContent = partNames[id] + ' ' + format.toUpperCase()
    }
    preview?.setModel(snapshot)
    presets.replaceChildren(new Option('参考截面', ''))
    for (const [key, cut] of cuts) {
      if (cut.position <= snapshot.bounds.min[cut.axis] || cut.position >= snapshot.bounds.max[cut.axis]) continue
      if (whole.wheelCenters.has(id as Wheel) && (whole.wheelCenters.has(key as Wheel) ? id !== key : key.startsWith(id.startsWith('f') ? 'rear' : 'front'))) continue
      presets.add(new Option(cut.label, key))
    }
    presets.hidden = presets.options.length < 2
    const size = snapshot.size
    const wheel = whole.wheelCenters.has(id as Wheel)
    find('.vs-dims').textContent = '长 ' + millimeters(size.z) + '  ·  宽 ' + millimeters(size.x) + '  ·  高 ' + millimeters(size.y) + ' mm'
    find('.vs-track').textContent = wheel
      ? '轮组外径约 ' + millimeters(Math.max(size.y, size.z)) + ' mm（含外部饰件）'
      : tracks
    state.picks.length = 0
    state.fraction = .5
    state.flip = false
  }
  selectPart('all')
  finish.addEventListener('change', () => {
    state.finish = finish.value as Finish
    state.wire = false
    finishDrag()
  }, {signal})
  for (const slider of [angle,bands]) slider.addEventListener('input', () => {
    state.angle = angle.valueAsNumber
    state.bands = bands.valueAsNumber
    schedule()
  }, {signal})
  parts.addEventListener('change', () => {
    selectPart(parts.value as Part)
    finishDrag()
  }, {signal})
  presets.addEventListener('change', () => {
    const choice = cuts.get(presets.value)
    if (!choice) return
    state.axis = choice.axis
    state.fraction = (choice.position - snapshot.bounds.min[choice.axis]) / snapshot.size[choice.axis]
    // Orient the isometric camera toward the exposed face of this section.
    state.flip = false
    state.under = false
    state.spin = 0
    if (choice.axis === 'x' && choice.position > snapshot.center.x) {
      state.spin = 3
      state.flip = true
    } else if (choice.axis === 'z' && choice.position > snapshot.center.z) {
      state.spin = 1
      state.flip = true
    }
    if (state.view !== 'all') state.view = 'iso'
    resetZoom()
    finishDrag()
  }, {signal})
  function sync() {
    find('.vs-finish').hidden = software || canvas.hidden
    finish.value = state.finish
    find('.vs-bands').hidden = state.finish !== 'zebra' || state.wire
    angle.value = String(state.angle)
    bands.value = String(state.bands)
    angle.nextElementSibling!.textContent = angle.value + '°'
    bands.nextElementSibling!.textContent = bands.value
    find('.vs-reading').hidden = state.finish === 'original' || state.wire
    find('.vs-reading').textContent = readings[state.finish]
    const cut = cutSpec(snapshot, state)
    const preset = cuts.get(presets.value)
    find('.vs-crop').hidden = !cut
    if (!cut) crop.checked = false
    if (!cut || !preset || preset.axis !== cut.axis || Math.abs(cut.position - preset.position) > 1e-6) presets.value = ''
    if (cut && state.picks.some(p => cut.plane.distanceToPoint(p) < -1e-6)) state.picks.length = 0
    find('.vs-measure').hidden = !state.measure
    find('.vs-result').textContent = measurementText(state.picks)
    find('.vs-zoom').hidden = state.view === 'all' || canvas.hidden
    magnifier.value = String(state.zoom)
    find('.vs-factor').textContent = Math.round(100 * state.zoom) + '%'
    magnifier.setAttribute('aria-valuetext', Math.round(100 * state.zoom) + '%')
    acts('zoomIn').disabled = state.zoom >= 8
    acts('zoomOut').disabled = acts('zoomReset').disabled = state.zoom <= 1
    acts('clearMeasure').disabled = !state.picks.length
    const mm = cut ? millimeters(cut.position - snapshot.bounds.min[cut.axis]) : 0
    slider.disabled = !cut
    const extent = cut ? millimeters(snapshot.size[cut.axis]) : 1000
    slider.max = String(extent)
    slider.value = String(cut ? mm : 500)
    output.value = cut ? Math.round(state.fraction * 100) + '%' : '未剖切'
    slider.setAttribute('aria-valuetext', cut ? mm + ' 毫米，' + output.value : output.value)
    find('.vs-step').hidden = !cut
    distance.max = String(extent)
    if (document.activeElement !== distance) distance.value = String(mm)
    acts('minus').disabled = mm <= 0
    acts('plus').disabled = mm >= extent
    for (const button of controls) {
      const {vsView, vsAxis} = button.dataset
      if (vsView) button.setAttribute('aria-pressed', String(vsView === state.view))
      if (vsAxis) button.setAttribute('aria-pressed', String(vsAxis === state.axis))
    }
    for (const key of ['measure', 'wire', 'grid', 'flip', 'under'] as const) acts(key).setAttribute('aria-pressed', String(state[key]))
    acts('flip').disabled = !cut
    for (const button of exports) {
      const format = button.dataset.vsFormat
      button.disabled = busy || (format === 'png' && !ready) || ((format === 'svg' || format === 'nurbs') && !cut)
    }
    const reference: Record<Axis, string> = {x: 'X 负向外缘', y: '最低点', z: '车头最前端'}
    find('.vs-hint').textContent = cut
      ? '从' + reference[cut.axis] + '起算，保留 ' + (cut.sign === 1 ? '+' : '−') + cut.axis.toUpperCase() + ' 侧。橙色实线是网格交线，虚线标出切面。SVG 仅含实际交线。'
      : '正视、侧视、俯视共用比例尺，等轴测单独缩放。' + (state.measure ? '测量取最靠近视点的车身表面。' : state.zoom > 1 ? '选“四图”返回总览。' : '点击图面放大，再点返回。') + (state.grid ? '每小格 ' + millimeters(gridUnit(studyLayout(snapshot, state)[0])) + ' mm。' : '')
    canvas.style.cursor = state.measure ? 'crosshair' : state.zoom > 1 ? 'grab' : state.view === 'all' ? 'zoom-in' : 'zoom-out'
    canvas.style.touchAction = state.zoom > 1 ? 'none' : 'pan-y'
  }
  function unavailable() {
    if (closed) return
    ready = false
    preview?.dispose()
    preview = undefined
    if (!software) {
      software = true
      state.finish = 'original'
      try {
        preview = makeSoftwarePreview(snapshot, canvas)
        find('.vs-software').hidden = false
        finishDrag()
        return
      } catch { /* Static formats are available without a canvas. */ }
    }
    find('.vs-software').hidden = true
    canvas.hidden = true
    state.measure = false
    const message = find('.vs-unavailable')
    message.hidden = false
    message.textContent = '当前设备无法绘制图纸。仍可下载 SVG、NURBS 剖线和三维模型。'
    for (const button of controls) {
      if (button.dataset.vsView || ['wire','grid','measure','spin','under'].includes(button.dataset.vsAct ?? '')) button.disabled = true
    }
    sync()
  }
  function schedule() {
    sync()
    if (closed || frame || !preview) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (closed || !preview) return
      try {
        preview.draw(state, dragging)
        if (!ready) { ready = true; sync() }
      } catch { unavailable() }
    })
  }
  function finishDrag() {
    clearTimeout(dragTimer)
    dragging = false
    schedule()
  }
  function resetZoom() {
    state.zoom = 1
    state.panX = state.panY = 0
  }
  function zoomTo(next: number, x = WIDTH / 2, y = HEIGHT / 2) {
    if (state.view === 'all') return
    const zoom = T.MathUtils.clamp(Math.round(next * 20) / 20, 1, 8)
    const ratio = zoom / state.zoom
    state.panX = state.panX * ratio + (x - WIDTH / 2) * (1 - ratio)
    state.panY = state.panY * ratio + (y - HEIGHT / 2) * (1 - ratio)
    state.zoom = zoom
    limitPan(snapshot, state)
    finishDrag()
  }
  magnifier.addEventListener('input', () => zoomTo(magnifier.valueAsNumber), {signal})
  function canvasPoint(event: MouseEvent) {
    const bounds = canvas.getBoundingClientRect()
    const scale = Math.min(bounds.width / WIDTH, bounds.height / HEIGHT)
    const x = (event.clientX - bounds.left - bounds.width / 2) / scale + WIDTH / 2
    const y = (event.clientY - bounds.top - bounds.height / 2) / scale + HEIGHT / 2
    return {x, y, scale}
  }
  canvas.addEventListener('wheel', event => {
    if (state.view === 'all' || event.ctrlKey || event.metaKey || !event.deltaY) return
    const {x, y} = canvasPoint(event)
    if (x < 0 || x > WIDTH || y < 0 || y > HEIGHT || (state.zoom <= 1 && event.deltaY > 0)) return
    event.preventDefault()
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 360 : 1)
    zoomTo(state.zoom * Math.exp(-T.MathUtils.clamp(delta, -200, 200) * .002), x, y)
  }, {signal, passive: false})
  canvas.addEventListener('keydown', event => {
    if (state.view === 'all' || event.ctrlKey || event.metaKey || event.altKey) return
    const moves: Record<string, [number, number]> = {ArrowLeft: [1,0], ArrowRight: [-1,0], ArrowUp: [0,1], ArrowDown: [0,-1]}
    if (event.key === '+' || event.key === '=') zoomTo(state.zoom * 1.25)
    else if (event.key === '-') zoomTo(state.zoom / 1.25)
    else if (event.key === 'Home') zoomTo(1)
    else if (state.zoom > 1 && moves[event.key]) {
      const [dx, dy] = moves[event.key]
      state.panX += dx * (event.shiftKey ? 200 : 65)
      state.panY += dy * (event.shiftKey ? 200 : 65)
      limitPan(snapshot, state)
      finishDrag()
    } else return
    event.preventDefault()
    event.stopPropagation()
  }, {signal})
  let pan: {id: number, x: number, y: number, px: number, py: number, scale: number, moved: boolean} | undefined
  let ignoreClickUntil = 0
  canvas.addEventListener('pointerdown', event => {
    if (state.zoom <= 1 || !event.isPrimary || event.button !== 0) return
    const {scale} = canvasPoint(event)
    ignoreClickUntil = 0
    pan = {id: event.pointerId, x: event.clientX, y: event.clientY, px: state.panX, py: state.panY, scale, moved: false}
    canvas.setPointerCapture(event.pointerId)
  }, {signal})
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pan?.id || !pan) return
    const dx = event.clientX - pan.x, dy = event.clientY - pan.y
    if (!pan.moved && dx * dx + dy * dy < 16) return
    pan.moved = true
    state.panX = pan.px + dx / pan.scale
    state.panY = pan.py + dy / pan.scale
    limitPan(snapshot, state)
    schedule()
    canvas.style.cursor = 'grabbing'
  }, {signal})
  function endPan(event: PointerEvent) {
    if (!pan || event.pointerId !== pan.id) return
    if (pan.moved) ignoreClickUntil = performance.now() + 250
    pan = undefined
    finishDrag()
  }
  canvas.addEventListener('pointerup', endPan, {signal})
  canvas.addEventListener('pointercancel', endPan, {signal})
  canvas.addEventListener('lostpointercapture', endPan, {signal})
  canvas.addEventListener('dblclick', () => { if (!state.measure && state.zoom > 1) zoomTo(1) }, {signal})
  function setMillimeters(mm: number) {
    if (state.axis === 'off' || !Number.isFinite(mm)) return
    const length = snapshot.size[state.axis] * 1000
    state.fraction = mm >= Math.round(length) ? 1 : T.MathUtils.clamp(Math.round(mm) / length, 0, 1)
  }
  function commitDistance() {
    setMillimeters(distance.valueAsNumber)
    if (state.axis !== 'off') distance.value = String(millimeters(snapshot.size[state.axis] * state.fraction))
    finishDrag()
  }
  distance.addEventListener('change', commitDistance, {signal})
  distance.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); commitDistance(); distance.select() }
  }, {signal})
  slider.addEventListener('input', () => {
    setMillimeters(slider.valueAsNumber)
    dragging = true
    clearTimeout(dragTimer)
    dragTimer = window.setTimeout(finishDrag, 110)
    schedule()
  }, {signal})
  slider.addEventListener('change', finishDrag, {signal})
  canvas.addEventListener('click', event => {
    if (performance.now() < ignoreClickUntil || (state.zoom > 1 && !state.measure)) return
    const {x, y} = canvasPoint(event)
    if (state.zoom > 1 && (y < 75 || y > HEIGHT - 72)) return
    const cell = studyLayout(snapshot, state).find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h)
    if (!cell) return
    if (state.measure) {
      const point = pickSurface(snapshot, cell, x, y, state)
      if (!point) {
        find('.vs-result').textContent = '没有选中可见表面，请在车身上重新选点。'
        return
      }
      if (state.picks.length === 2) state.picks.length = 0
      state.picks.push(point)
    } else state.view = state.view === 'all' ? cell.kind : 'all'
    finishDrag()
  }, {signal})

  async function download(format: string) {
    if (busy || closed) return
    busy = true
    sync()
    status.textContent = '正在生成 ' + format.toUpperCase() + '…'
    retry.hidden = true
    let clipped: Awaited<ReturnType<typeof cutForExport>> | undefined
    try {
      let blob: Blob
      const selection = snapshot
      let base = snapshot.model.name
      const cut = cutSpec(snapshot, state)
      const suffix = cut ? '_' + cut.axis + '_' + millimeters(cut.position - snapshot.bounds.min[cut.axis]) + 'mm' : ''
      if (cut && crop.checked && ['glb','obj','stl','usdz'].includes(format)) {
        base += suffix + (cut.sign > 0 ? '_positive' : '_negative')
        clipped = await cutForExport(selection.model, cut.plane, signal, n => { status.textContent = '正在裁切网格 · ' + n + '%' })
        signal.throwIfAborted()
        if (!clipped.model.children.length) {
          status.textContent = '剖切后未保留任何三角面，请移动切面或反向。'
          return
        }
      }
      const model = clipped?.model ?? selection.model
      if (format === 'png') {
        if (!preview) throw new Error('preview unavailable')
        preview.draw(state, false)
        base += '_' + state.view + suffix + (state.flip && cut ? '_flip' : '') + (state.wire ? '_wire' : '')
        if (!state.wire && state.finish !== 'original') base += '_' + state.finish
        if (state.view === 'iso' || state.view === 'all') base += '_r' + state.spin * 90 + (state.under ? '_under' : '')
        blob = await exportStudyPng(canvas, snapshot, car, (parts.value || 'all') as Part, state, tracks, software)
      } else if (format === 'svg' || format === 'nurbs') {
        if (!cut) return
        const segments = preview ? preview.updateContour(cut) : sectionSegments(snapshot, cut)
        if (!segments.length) {
          status.textContent = '当前位置没有截到网格，请移动剖切位置。'
          return
        }
        base += '_slice' + suffix
        blob = format === 'nurbs'
          ? new Blob([sectionNurbs(snapshot, cut, segments)], {type: 'application/json;charset=utf-8'})
          : new Blob([sectionSvg(snapshot, cut, segments)], {type: 'image/svg+xml;charset=utf-8'})
      } else if (format === 'glb') {
        const exporter = new GLTFExporter()
        const file = await exporter.parseAsync(model, {binary: true, onlyVisible: true, trs: false})
        if (!(file instanceof ArrayBuffer)) throw new Error('GLB output was not binary')
        blob = new Blob([file], {type: 'model/gltf-binary'})
      } else if (format === 'obj') {
        blob = await exportObj({model}, signal, percent => { status.textContent = '正在生成 OBJ · ' + percent + '%' })
      } else if (format === 'stl' || format === 'usdz') {
        if (format === 'stl') base += '_mm'
        blob = await exportSolid(model, format, signal)
      } else return
      if (closed) return
      const previous = urls.get(format)
      if (previous) URL.revokeObjectURL(previous)
      const url = URL.createObjectURL(blob)
      urls.set(format, url)
      retry.href = url
      retry.download = base + '.' + (format === 'nurbs' ? 'nurbs.json' : format)
      retry.textContent = '再次下载 ' + format.toUpperCase()
      retry.hidden = false
      retry.click()
      status.textContent = retry.download + ' 已生成，' + (blob.size < 1048576 ? Math.ceil(blob.size / 1024) + ' KB' : (blob.size / 1048576).toFixed(1) + ' MB') + '。若浏览器拦截，请点“再次下载”。'
    } catch {
      if (!closed) status.textContent = format.toUpperCase() + ' 生成失败，请重试或选择其他格式。'
    } finally {
      clipped?.dispose()
      busy = false
      if (closed) whole.dispose()
      else sync()
    }
  }
  for (const button of controls) button.addEventListener('click', () => {
    const {vsView, vsAxis, vsAct, vsFormat} = button.dataset
    if (vsFormat) { void download(vsFormat); return }
    if (vsView && state.view !== vsView) { state.view = vsView as StudyState['view']; resetZoom() }
    if (vsAct === 'zoomIn') zoomTo(state.zoom * 1.4)
    if (vsAct === 'zoomOut') zoomTo(state.zoom / 1.4)
    if (vsAct === 'zoomReset') zoomTo(1)
    if (vsAxis) state.axis = vsAxis as StudyState['axis']
    if (vsAct === 'reset') { Object.assign(state, initialState()); selectPart('all') }
    if (vsAct === 'clearMeasure') state.picks.length = 0
    if (vsAct === 'middle') state.fraction = .5
    if (vsAct === 'minus' || vsAct === 'plus') setMillimeters(slider.valueAsNumber + (vsAct === 'plus' ? 1 : -1))
    if (vsAct === 'spin' || vsAct === 'under') {
      resetZoom()
      if (state.view !== 'all' && state.view !== 'iso') state.view = 'iso'
      if (vsAct === 'spin') state.spin = (state.spin + 1) % 4
      else state.under = !state.under
    }
    if (vsAct === 'measure') {
      state.measure = !state.measure
      state.picks.length = 0
    }
    if (vsAct === 'flip' || vsAct === 'wire' || vsAct === 'grid') state[vsAct] = !state[vsAct]
    finishDrag()
  }, {signal})
  try { preview = makePreview(snapshot, canvas, unavailable); schedule() }
  catch { unavailable() }
}

export function bindVehicleInspector({open, current}: InspectorOptions) {
  const nav = document.querySelector<HTMLElement>('#viewer nav')
  if (!nav || nav.querySelector('#vehicleInspector')) return
  const button = document.createElement('button')
  button.id = 'vehicleInspector'
  button.type = 'button'
  button.textContent = '三视图 / 剖切'
  button.setAttribute('aria-haspopup', 'dialog')
  const anchor = nav.querySelector('[data-angle="top"]') || nav.querySelector('[data-angle]')
  if (anchor) anchor.after(button)
  else nav.append(button)
  button.addEventListener('click', () => {
    const target = current()
    if (!target) return
    const {root, car} = target
    open('三视图与剖切', inspectorHtml)
    let snapshot: Snapshot | undefined
    try {
      snapshot = snapshotVehicle(root, car)
      mountInspector(snapshot, car)
    } catch {
      snapshot?.dispose()
      const panel = document.getElementById('vehicleStudy')
      if (panel) panel.textContent = '暂时无法读取车辆网格。请关闭后重新选择车辆。'
    }
  })
}
