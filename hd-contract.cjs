// The exporter, browser and both offline launchers agree on an embedded GLB.
// The only optional images are embedded KTX2 material maps.
// Includes separate material and geometry alternatives for high-detail cabins.
// Keep the standalone Node and Windows PowerShell launchers in sync.
const manifestLimit = 256 * 1024
const assetLimit = 40 * 1024 * 1024
const glbName = /^[\w-]{1,64}(?:\.[a-f0-9]{16})?\.glb$/
const jsonDecoder = new TextDecoder('utf-8', {fatal:true})

// The rotating trim lives under a model-specific empty in Blender. Using the
// same lookup for authoring and attachment prevents fitting one car's controls
// to another. New families can use their own unique <family>WheelTrim node.
const wheelFamilies = {2:'SF24', 6:'F499P', 7:'P963', 28:'F150', 33:'RS992', 34:'F142', 60:'RS992', 61:'RS992'}
for (const id of [1,4,8,9,10,15,16,17,18,19,20,21,22]) wheelFamilies[id]='Race'+id
function wheelTrimFor(key, nodes) {
  const id = /^cockpit:(\d+)$/.exec(key)?.[1]
  const family = wheelFamilies[id]
  if (!family) throw Error('Unknown steering family for '+key)
  const anchors = (nodes || []).filter(node => /^[a-zA-Z0-9_-]{1,48}WheelTrim$/.test(node.name))
  if (anchors.length !== 1 || anchors[0].name !== family+'WheelTrim') {
    throw Error('Expected a unique '+family+'WheelTrim for '+key)
  }
  return anchors[0].name
}

function inspectGlb(bytes, key, info={}, onDocument) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u32 = offset => view.getUint32(offset, true)
  const size = bytes.byteLength
  if (size < 32 || size > assetLimit || u32(0) !== 0x46546c67 || u32(4) !== 2 ||
      u32(8) !== size || u32(16) !== 0x4e4f534a) throw Error('Expected GLB 2.0 up to 40 MiB')
  const end = 20 + u32(12)
  if (end % 4 || size % 4 || end+8 > size || u32(end+4) !== 0x004e4942 ||
      u32(end) !== size-end-8) throw Error('Missing GLB binary chunk')
  const json = JSON.parse(jsonDecoder.decode(bytes.subarray(20, end)))
  const buffer = json.buffers?.[0]
  const meshopt='EXT_meshopt_compression', draco='KHR_draco_mesh_compression', basis='KHR_texture_basisu'
  const required=json.extensionsRequired||[]
  const compressed=required.includes(meshopt)
  const second=json.buffers?.[1]
  if (compressed && (!second?.extensions?.[meshopt]?.fallback || second.uri!==undefined ||
      !Number.isSafeInteger(second.byteLength) || second.byteLength<1 || second.byteLength>assetLimit)) throw Error('Invalid Meshopt fallback buffer')
  if (json.asset?.version !== '2.0' || json.buffers?.length !== (compressed?2:1) || !buffer || buffer.uri !== undefined ||
      !Number.isSafeInteger(buffer.byteLength) || buffer.byteLength < 1 ||
      u32(end) < buffer.byteLength || u32(end)-buffer.byteLength > 3 ||
      json.animations?.length || json.skins?.length || json.cameras?.length ||
      json.scenes?.length !== 1 || !json.scenes[0].nodes?.length) throw Error('Expected a self-contained static scene')
  const codecs=new Set()
  function embedded(view) {
    const offset=view?.byteOffset??0
    if (view?.buffer!==0 || !Number.isSafeInteger(offset) || offset<0 || !Number.isSafeInteger(view.byteLength) ||
        view.byteLength<=0 || offset+view.byteLength>buffer.byteLength) throw Error('Invalid embedded GLB buffer')
    return end+8+offset
  }
  let decodedSize=0
  for (const view of json.bufferViews||[]) {
    const packed=view.extensions?.[meshopt]
    if (!packed) {embedded(view);continue}
    embedded(packed)
    const offset=view.byteOffset??0
    if (!compressed || view.buffer!==1 || !Number.isSafeInteger(packed.count) || packed.count<=0 ||
        !Number.isSafeInteger(offset) || offset<0 || offset+view.byteLength>second.byteLength ||
        !Number.isInteger(packed.byteStride) || packed.byteStride<1 || packed.byteStride>256 ||
        packed.count*packed.byteStride!==view.byteLength || !['ATTRIBUTES','TRIANGLES','INDICES'].includes(packed.mode)) {
      throw Error('Invalid Meshopt data')
    }
    decodedSize+=view.byteLength
    if (decodedSize>assetLimit) throw Error('Oversized decoded model')
    codecs.add('meshopt')
  }
  if (json.images?.length || json.textures?.length) {
    if (!required.includes(basis) || !json.images?.length || !json.textures?.length) throw Error('Expected embedded Basis textures')
    for (const image of json.images) {
      const data=json.bufferViews[image.bufferView],offset=embedded(data)
      if (image.uri!==undefined || image.mimeType!=='image/ktx2' || data.byteLength<80 ||
          u32(offset)!==0x58544bab || u32(offset+4)!==0xbb303220 || u32(offset+8)!==0x0a1a0a0d ||
          u32(offset+12)!==0 || !u32(offset+20) || !u32(offset+24) || u32(offset+20)>4096 || u32(offset+24)>4096 ||
          u32(offset+28)!==0 || u32(offset+32)!==0 || u32(offset+36)!==1) throw Error('Invalid Basis KTX2 texture')
    }
    const images=new Set()
    for (const texture of json.textures) {
      const source=texture.extensions?.[basis]?.source
      if (!Number.isInteger(source) || !json.images[source]) throw Error('Missing Basis image')
      images.add(source)
    }
    if (images.size!==json.images.length || images.size!==json.textures.length) throw Error('Expected one texture per HD image')
    // Every authored data map must be referenced by a material. When a
    // worker fails, GLTFLoader may resolve a missing channel as null.
    const references=new Set()
    for (const material of json.materials||[]) {
      const ref=material.pbrMetallicRoughness?.metallicRoughnessTexture
      if (!ref) continue
      if (!Number.isInteger(ref.index) || !json.textures[ref.index]) throw Error('Missing HD roughness map')
      references.add(ref.index)
    }
    if (references.size!==json.textures.length) throw Error('Unused HD texture')
    info.textureCount=references.size
    codecs.add('ktx2')
  }
  let triangles = 0
  for (const mesh of json.meshes || []) {
    for (const p of mesh.primitives) {
      const packed=p.extensions?.[draco]
      if (packed) {
        if (!required.includes(draco) || packed.attributes?.POSITION==null) throw Error('Invalid Draco data')
        embedded(json.bufferViews[packed.bufferView])
        codecs.add('draco')
      }
      const vertex = json.accessors[p.attributes.POSITION]
      const count = json.accessors[p.indices ?? p.attributes.POSITION]?.count
      if ((p.mode ?? 4) !== 4 || !Number.isSafeInteger(count) || count <= 0 || count % 3 ||
          !vertex?.count || vertex.type !== 'VEC3' || p.targets?.length) throw Error('Expected triangle geometry')
      if (!key.startsWith('landscape:')) {
        const normal = json.accessors[p.attributes.NORMAL]
        if (normal?.count !== vertex.count || normal.type !== 'VEC3') throw Error('Missing vertex normals')
      }
      // Materials are shared by fixed trim and moving controls. Every
      // primitive using a finish needs its own matching UV accessor.
      const map=json.materials?.[p.material]?.pbrMetallicRoughness?.metallicRoughnessTexture
      if (map) {
        const uv=json.accessors[p.attributes.TEXCOORD_0]
        if (!codecs.has('ktx2') || (map.texCoord??0)!==0 || uv?.count!==vertex.count || uv.type!=='VEC2' ||
            uv.componentType!==5126) throw Error('Missing HD texture coordinates')
      }
      triangles += count / 3
    }
  }
  if (!triangles) throw Error('No meshes')
  if (compressed !== codecs.has('meshopt') || required.includes(draco)!==codecs.has('draco') ||
      required.includes(basis)!==codecs.has('ktx2')) throw Error('Missing required HD codec data')
  if (key.startsWith('cockpit:')) info.wheelTrim=wheelTrimFor(key,json.nodes)
  info.codecs=[...codecs].sort()
  info.source=json.asset.extras?.apexSource
  // Let the runtime parse this already validated scene without decoding its
  // JSON a second time or retaining an additional complete binary payload.
  onDocument?.(json,end+8)
  return triangles
}

module.exports = {inspectGlb, glbName, assetLimit, manifestLimit, wheelTrimFor}
