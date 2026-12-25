import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {Box3,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {landmarkBounds} from '../hd-landmark-bounds.cjs'
import {keyFor,sourceFiles} from '../hd-publish.cjs'

// Nested rotation, translated/scaled matrix, two uses of a shared mesh,
// a disconnected object, an unused vertex and a sliced, interleaved buffer.
const bytes=Buffer.alloc(160).subarray(7),binary=28
const doc={
  buffers:[{byteLength:72}],
  bufferViews:[{buffer:0,byteLength:64,byteStride:16},{buffer:0,byteOffset:64,byteLength:8}],
  accessors:[{type:'VEC3',bufferView:0,byteOffset:4,componentType:5126,count:4},
    {type:'SCALAR',bufferView:1,byteOffset:2,componentType:5123,count:3}],
  meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],
  scenes:[{nodes:[0]}],
  nodes:[{translation:[50,3,20],rotation:[0,.6,0,.8],children:[1,2]},
    {mesh:0,matrix:[2,0,0,0, 0,1,0,0, 0,0,1,0, 5,1,0,1]},
    {mesh:0,translation:[-5,2,0],scale:[2,1,1]},
    {mesh:0,translation:[4000,0,0]}]
}
for(const [i,p] of [[-1,0,0],[1,0,0],[0,10,0],[3000,0,0]].entries()){
  p.forEach((v,c)=>bytes.writeFloatLE(v,binary+4+i*16+c*4))
}
for(let i=0;i<3;i++)bytes.writeUInt16LE(i,binary+66+i*2)
const nested=landmarkBounds(bytes,doc,binary)
assert.deepEqual(nested.center,[50,9.5,20])
assert(nested.radius>=7 && nested.radius<=7.002)
doc.nodes[1].children=[0]
assert.throws(()=>landmarkBounds(bytes,doc,binary),/node hierarchy/)
delete doc.nodes[1].children
bytes.writeUInt16LE(4,binary+66)
assert.throws(()=>landmarkBounds(bytes,doc,binary),/index/)

// The publisher has no Three dependency. Independently replay source assets
// through the game's actual glTF loader when this checkout includes them.
const dir=fileURLToPath(new URL('../hd/',import.meta.url)),loader=new GLTFLoader()
let total=0
for(const file of existsSync(dir)?sourceFiles(dir):[]){
  if(!keyFor(file).startsWith('landmark:'))continue
  const source=readFileSync(dir+file),bounds=landmarkBounds(source)
  const {scene}=await loader.parseAsync(source.buffer.slice(source.byteOffset,source.byteOffset+source.length),'')
  const box=new Box3(),v=new Vector3()
  scene.updateMatrixWorld(true)
  let farthest=0
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {index,attributes}=mesh.geometry
    for(let i=0;i<(index??attributes.position).count;i++){
      v.fromBufferAttribute(attributes.position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
      box.expandByPoint(v)
      farthest=Math.max(farthest,Math.hypot(v.x-bounds.center[0],v.z-bounds.center[2]))
    }
  })
  const expected=box.getCenter(v).toArray()
  assert(expected.every((c,i)=>Math.abs(c-bounds.center[i])<=.0005001),file+' center')
  assert(farthest<=bounds.radius && bounds.radius-farthest<.00201,file+' radius')
  total++
}
console.log('HD landmark bounds, nested transforms and',total,'source GLBs')
