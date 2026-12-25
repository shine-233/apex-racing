import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,InstancedMesh,MeshBasicMaterial,Matrix4,Color} from 'three'
import {registerBridgeMesh,traceBridgeMesh} from '../ray-drive-bridge.js'
import {driveHierarchy} from '../ray-drive-bvh.js'
function fixture(){
  const path={track:{id:'JP',length:5808}}
  const mesh=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),5)
  const samples=[[0,7,0,.138,1.3,56],[3,7,0,.138,1.3,56],[0,8,0,24,.56,62],[1.5,6,0,.577,.172,1.741],[0,5,55,8,8,3]]
  for(const [i,[x,y,z,w,h,d]] of samples.entries()){
    mesh.setMatrixAt(i,new Matrix4().makeScale(w,h,d).setPosition(x+500,y,z-300))
    mesh.setColorAt(i,new Color(0x486354))
  }
  registerBridgeMesh(path,mesh)
  function sample(station,detailed){
    const parts=[],transfer=[]
    traceBridgeMesh(path,station,detailed,new Matrix4().makeTranslation(-500,0,300),parts,transfer)
    const tree=driveHierarchy(structuredClone(parts,{transfer}))
    return (x,z=0)=>{const hit={};return tree.trace(x,0,z,0,1,0,12,hit)?hit.t:Infinity}
  }
  return {sample,mesh}
}
test('Suzuka girders leave separate openings, with luminaires limited by detail',()=>{
  const {sample,mesh}=fixture()
  for(const s of [2610,4691,8418])for(const detail of [true,false]){
    const cast=sample(s,detail)
    assert.ok(Math.abs(cast(0)-6.35)<1e-4)
    assert.ok(Math.abs(cast(3)-6.35)<1e-4)
    assert.equal(cast(.7),Infinity)
    assert.equal(Number.isFinite(cast(1.5)),detail)
    assert.equal(cast(0,55),Infinity)
  }
  assert.equal(sample(300,true)(0),Infinity)
  mesh.geometry.dispose();assert.equal(sample(2610,true)(0),Infinity)
})
