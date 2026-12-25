import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Quaternion,Scene,Vector3} from 'three'
import {driveConfidence,drivePose} from '../ray-drive-confidence.js'

function traffic(){
  const scene=new Scene(),root=new Group(),rival=new Group(),body=new Group(),pivot=new Group(),axle=new Group()
  scene.add(root,rival);rival.add(body,pivot);pivot.add(axle)
  rival.position.set(2,0,0)
  const nearby=[{model:{root:rival,body,wheels:[{pivot,axle}]}}]
  const rotation=new Quaternion(),pose=drivePose(root,rotation,nearby,1)
  return {scene,root,rival,axle,pose,rotation,weight:time=>driveConfidence(pose,root,rotation,scene,time)}
}

test('An older applied result expires according to its own sampling clock',()=>{
  const {weight}=traffic()
  assert.equal(weight(.99),0)
  assert.equal(weight(1.14),1)
  assert.ok(weight(1.22)>weight(1.28)&&weight(1.28)>0)
  assert.equal(weight(1.33),0)
})

test('Confidence follows relative pose and rejects detached wheels and large rotations',()=>{
  const {root,rival,axle,rotation,weight}=traffic()
  root.position.z=-10;rival.position.z=-10
  assert.equal(weight(1.10),1)
  rival.position.x+=.75
  assert.ok(weight(1.10)>0&&weight(1.10)<1)
  rival.position.x+=1
  assert.equal(weight(1.10),0)
  rival.position.x=2
  rotation.setFromAxisAngle(new Vector3(0,1,0),.85)
  assert.equal(weight(1.10),0)
  rotation.identity()
  axle.removeFromParent()
  assert.equal(weight(1.10),0)
})
