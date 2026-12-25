import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BufferGeometry,Float32BufferAttribute,Matrix4} from 'three'
import {runoffIndex,traceRunoff} from '../ray-drive-runoff.js'
import {driveRoadPatch} from '../ray-drive-road.js'
import {driveHierarchy} from '../ray-drive-bvh.js'

function strip(){
  const mesh=new BufferGeometry()
  mesh.setAttribute('position',new Float32BufferAttribute([6,0,0,7,0,0,6,0,-3,7,.2,-3,6,.1,-6,7,.3,-6],3))
  mesh.setIndex([0,1,2,1,3,2,2,3,4,3,5,4])
  return mesh
}
function sample(path,base,half,wet=false){
  const batches=new Map(),apron=[]
  function batch(c){if(!batches.has(c))batches.set(c,[]);return batches.get(c)}
  const present=traceRunoff(path,base,half,wet,(x,y,z)=>[x,y,z],batch,apron)
  return {present,apron,batches}
}

test('Filtered strips copy only their own sparse stations and read final vertex heights',()=>{
  const path={count:20},index=runoffIndex(path),mesh=strip(),stations=Uint32Array.of(2,17,19)
  index.add('apron',mesh,stations);index.publish()
  stations.fill(0)
  mesh.attributes.position.setY(5,.457)
  assert.equal(sample(path,9,3).apron.length,0)
  assert.equal(sample(path,2,1).apron.length,18)
  for(const lap of [-2,0,1]){
    const output=sample(path,17+lap*20,1)
    assert.equal(output.apron.length,18)
    assert.ok(Math.abs(output.apron[13]-.457)<1e-6)
    assert.deepEqual(output.apron.slice(3,6),output.apron.slice(9,12))
  }
})

test('The seam includes both ends exactly once and keeps wet material groups distinct',()=>{
  const path={count:20},index=runoffIndex(path),mesh=strip()
  index.add('turf',mesh,Uint32Array.of(0,19));index.add('gravel',mesh,Uint32Array.of(1,18))
  const old=index.publish()
  for(const wet of [true,false]){
    const {batches}=sample(path,0,2,wet)
    assert.equal(batches.get(wet?0x3c512c:0x526e3b).length,36)
    assert.equal(batches.get(wet?0x756b5e:0xb7a387).length,36)
    assert.equal(batches.size,2)
  }
  const next=runoffIndex(path);next.add('apron',mesh,null)
  const release=next.publish();old()
  assert.equal(sample(path,1,1).apron.length,36)
  release();assert.equal(sample(path,1,1).present,false)
})

test('Registered geometry replaces inferred shoulders while preserving paint and surface slots',()=>{
  const path={count:1200,step:3,track:{width:5,length:3600,id:'GB'},
    get:i=>({x:0,y:0,z:-3*i,rx:1,rz:0,width:5,curve:0,yaw:0,bank:0})}
  const index=runoffIndex(path),mesh=strip().translate(0,0,-600)
  index.add('apron',mesh,Uint32Array.of(200,201));index.publish()
  const transfer=[],parts=driveRoadPatch({path,progress:600,settings:{quality:2}},new Matrix4().makeTranslation(0,0,600),transfer)
  const tree=driveHierarchy(structuredClone(parts,{transfer}))
  const hit={}
  assert.ok(tree.trace(6.75,1,-2.25,0,-1,0,2,hit));assert.equal(hit.material,1)
  assert.ok(Math.abs(hit.t-.9)<1e-5)
  assert.equal(tree.trace(7.5,1,-2.25,0,-1,0,2,hit),false)
  assert.ok(tree.trace(0,1,-1,0,-1,0,2,hit));assert.equal(hit.material,0)
  assert.ok(tree.trace(4.9,1,-1,0,-1,0,2,hit));assert.ok(Math.abs(hit.t-.988)<1e-5)
  assert.equal(mesh.attributes.position.array.length,18)
})
