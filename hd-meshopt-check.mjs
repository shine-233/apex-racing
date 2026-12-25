// Check delivered compressed vehicles against their authored meshes. A
// Meshopt triangle may start from any corner, but winding must not change.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {inspectGlb} from './hd-contract.cjs'
import {keyFor} from './hd-publish.cjs'

async function model(file,key){
  const bytes=await readFile(file),info={}
  const count=inspectGlb(bytes,key,info)
  const end=20+bytes.readUInt32LE(12)
  return {bytes,info,count,json:JSON.parse(bytes.subarray(20,end)),bin:bytes.subarray(end+8)}
}
function compare(before,after,file){
  assert.equal(after.info.source,createHash('sha256').update(before.bytes).digest('hex'),file+' stale source')
  assert.equal(after.count,before.count,file+' triangles')
  assert.equal(after.info.wheelTrim,before.info.wheelTrim,file+' steering')
  assert.deepEqual(after.json.nodes,before.json.nodes,file+' hierarchy')
  for(const [i,a] of before.json.accessors.entries()){
    const label=file+' accessor '+i
    const b=after.json.accessors[i]
    const view=before.json.bufferViews[a.bufferView]
    const src=after.json.bufferViews[b.bufferView].extensions.EXT_meshopt_compression
    assert.equal(a.componentType,b.componentType,label)
    assert.equal(a.type,b.type,label)
    assert.equal(a.count,b.count,label)
    assert.equal(src.count,a.count,label)
    const size=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4})[a.type]*({5121:1,5123:2,5125:4,5126:4})[a.componentType]
    assert.equal(view.byteStride??size,size,label)
    assert.equal(src.byteStride,size,label)
    const start=(view.byteOffset||0)+(a.byteOffset||0),from=src.byteOffset||0
    const expected=before.bin.subarray(start,start+a.count*size),actual=Buffer.alloc(a.count*size)
    MeshoptDecoder.decodeGltfBuffer(actual,src.count,size,
      after.bin.subarray(from,from+src.byteLength),src.mode,src.filter)
    if(src.mode!=='TRIANGLES'){
      assert.ok(expected.equals(actual),label+' bytes')
      continue
    }
    const index=size===2?Uint16Array:Uint32Array
    const left=new index(expected.buffer,expected.byteOffset,a.count)
    const right=new index(actual.buffer,actual.byteOffset,a.count)
    for(let j=0;j<a.count;j+=3){
      let ok=false
      for(let r=0;r<3;r++)if(left[j]===right[j+r] && left[j+1]===right[j+(r+1)%3] && left[j+2]===right[j+(r+2)%3]){ok=true;break}
      if(!ok)assert.fail(label+' winding at triangle '+j/3)
    }
  }
  return before.json.accessors.length
}

const folder=process.argv[2]||'hd'
let variants=0,attributes=0,original=0,preferred=0,geometry=0
await MeshoptDecoder.ready
for(const file of await readdir(join(folder,'variants'))){
  if(!file.endsWith('.glb'))continue
  const key=keyFor(file)
  if(!/^(cockpit|body):/.test(key))continue
  const before=await model(join(folder,file),key),packed=await model(join(folder,'variants',file),key)
  attributes+=compare(before,packed,file);variants++
  original+=before.bytes.length;preferred+=packed.bytes.length
  if(packed.info.codecs.includes('ktx2')){
    const plain=await model(join(folder,'variants','geometry',file),key)
    assert.deepEqual(plain.info.codecs,['meshopt'])
    geometry+=plain.bytes.length
    attributes+=compare(before,plain,'geometry/'+file);variants++
  }
}
assert.ok(variants,'Expected at least one compressed vehicle')
console.log({variants,attributes,original,preferred,geometry})
