import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Matrix4} from 'three'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {indexSuzukaCrossing,traceSuzukaCrossing} from '../ray-drive-crossing.js'

function plane(height,x=0){
  const mesh=new BufferGeometry()
  mesh.setAttribute('position',new Float32BufferAttribute([x-5,height,-3,x+5,height,-3,x-5,height,3,x+5,height,3],3))
  mesh.setIndex([0,1,2,1,3,2]);return mesh
}
function fixture(){
  const path={track:{id:'JP',length:5808},step:3},road=plane(-2,1000),banks=plane(-1,1012)
  const verges=[plane(7,1000),plane(-2,1000)].map((mesh,i)=>({kind:'apron',points:mesh.attributes.position.array,faces:mesh.index.array,indices:[i?870:1563]}))
  const release=indexSuzukaCrossing(path,road,banks,verges)
  return {path,release,banks}
}
function sample(path,station,wet=true,origin=1000){
  const parts=[],transfer=[],frame=new Matrix4().makeTranslation(-origin,0,0)
  traceSuzukaCrossing(path,station,wet,true,frame,parts,transfer,{turf:[0x738856,0x384321]})
  const copy=structuredClone(parts,{transfer})
  return {tree:driveHierarchy(copy),parts:copy}
}

test('Suzuka crossing traces the other road and the bank once each, independent of lap',()=>{
  const {path,banks}=fixture()
  for(const lap of [-1,0,1])for(const [s,sign,y] of [[2610,1,7],[4691,-1,2]]){
    const {tree,parts}=sample(path,s+lap*5808),hit={}
    assert.equal(tree.count,4)
    assert.ok(tree.trace(0,0,0,0,sign,0,10,hit));assert.equal(hit.t,y)
    assert.deepEqual(parts[hit.material].tint,[.057,.064,.068])
    assert.ok(tree.trace(12,0,0,0,-1,0,5,hit));assert.equal(hit.t,1)
    assert.equal(tree.trace(0,0,0,0,-sign,0,10,hit),false)
  }
  assert.equal(banks.index.array.length,6)
})
test('Away from either approach no crossing geometry is sent',()=>{
  const {path,release}=fixture()
  assert.equal(sample(path,500).tree.count,0)
  assert.equal(sample(path,2610,false,500).tree.count,0)
  release();assert.equal(sample(path,4691).tree.count,0)
})
