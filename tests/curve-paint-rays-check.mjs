import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BufferGeometry,Float32BufferAttribute,Matrix4} from 'three'
import {indexCurvePaint,traceCurvePaint} from '../curve-paint-rays.js'
import {driveRoadPatch} from '../ray-drive-road.js'
import {driveHierarchy} from '../ray-drive-bvh.js'

const project=(x,y,z)=>[x,y,z]
function ribbon(rows){
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(rows.flatMap(([x,y,z])=>[x,y,z,x+.15,y,z]),3))
  return geometry
}

test('Trimmed boundary samples the correct tessellation and lap seam and releases each side independently',()=>{
  const path={},old=ribbon([[0,0,0],[0,0,-1]]),edge=ribbon([[2,0,0],[2.2,.02,-.5],[2,.04,-1],[2,0,0]])
  indexCurvePaint(path,1,old,[1]);indexCurvePaint(path,-1,old,[1]);indexCurvePaint(path,1,edge,[2,1]);old.dispose()
  const output=[]
  assert.equal(traceCurvePaint(path,-1,0,project,output),false)
  assert.equal(traceCurvePaint(path,1,0,project,output),true)
  assert.equal(output.length,36)
  assert.ok(Math.abs(output[6]-2.2)<1e-6&&Math.abs(output[7]-.02)<1e-6)
  output.length=0
  assert.equal(traceCurvePaint(path,1,1,project,output),true)
  assert.equal(output.length,18)
  assert.deepEqual(output.slice(-3),[2,0,0])
  assert.equal(traceCurvePaint(path,1,2,project,output),false)
  edge.dispose();assert.equal(traceCurvePaint(path,1,0,project,output),false)
})

test('Registered road markings replace the straight proxy and restore it after disposal',()=>{
  for(const id of ['IT','US9']){
    const path={step:3,count:1200,track:{id,width:5,length:3600},get:i=>({x:0,y:0,z:-3*i,rx:1,rz:0,yaw:0,width:5,bank:0,curve:0})}
    const edge=ribbon([[4.4,.02,-900],[4.4,.02,-903]])
    const divisions=new Uint8Array(1200);divisions[300]=1
    indexCurvePaint(path,1,edge,divisions)
    function cast(lap){
      const parts=driveRoadPatch({path,progress:900+lap*3600,settings:{quality:2}},new Matrix4().makeTranslation(0,0,900))
      const tree=driveHierarchy(parts)
      return x=>{const hit={};assert.ok(tree.trace(x,1,-1,0,-1,0,2,hit));return hit.t}
    }
    for(const lap of [-1,0,1]){
      const distance=cast(lap)
      assert.ok(Math.abs(distance(4.5)-.98)<1e-5)
      assert.ok(Math.abs(distance(4.9)-1)<1e-5)
      assert.ok(Math.abs(distance(-4.9)-.988)<1e-5)
    }
    edge.dispose();assert.ok(Math.abs(cast(0)(4.9)-.988)<1e-5)
  }
})
