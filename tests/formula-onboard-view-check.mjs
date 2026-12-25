import assert from 'node:assert/strict'
import * as T from 'three'
import {hasOnboardCamera,formulaCameraMount,onboardView} from '../formula-onboard-view.js'
import {cameraLens} from '../formula-camera.js'

for(const id of [1,2,4])assert.ok(hasOnboardCamera({id,type:'F'}))
for(const car of [null,{id:3,type:'F'},{id:5,type:'F'},{id:1,type:'GT'},{id:33,type:'G'}])assert.ok(!hasOnboardCamera(car))
const root=new T.Group(),body=new T.Group(),camera=new T.PerspectiveCamera(64,16/9,.06,2600)
const metal=new T.MeshStandardMaterial()
cameraLens(body,{glass:metal,titanium:metal,black:metal},1)
root.add(body)
root.position.set(100,20,-210)
body.position.set(0,-.07,0)
const {across,height,depth}=formulaCameraMount
const lens=body.getObjectByName('broadcast-camera-lens')
for(const yaw of [-Math.PI,-.2,0,2.12])for(const steady of [false,true]){
  root.rotation.set(.21,yaw,.11,'YXZ')
  body.rotation.set(-.071,0,.092)
  root.updateMatrixWorld(true)
  onboardView(camera,root,body,steady)
  const mount=new T.Vector3(across,height,depth).applyMatrix4(body.matrixWorld)
  assert.ok(camera.position.distanceTo(mount)<1e-8)
  const expected=new T.Vector3(0,-Math.sin(.095),-Math.cos(.095)).transformDirection((steady?root:body).matrixWorld)
  assert.ok(camera.getWorldDirection(new T.Vector3()).distanceTo(expected)<1e-8)
  const position=lens.geometry.attributes.position
  const rim=new T.Vector3().fromBufferAttribute(position,position.count-1).applyMatrix4(lens.matrixWorld)
  assert.ok(rim.distanceTo(camera.position)<1e-6)
}
