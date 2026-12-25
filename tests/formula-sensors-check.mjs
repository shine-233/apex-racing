import assert from 'node:assert/strict'
import * as T from 'three'
import {formulaSensors} from '../formula-sensors.js'

const body=new T.Group()
const black=new T.MeshStandardMaterial(),carbon=new T.MeshStandardMaterial(),titanium=new T.MeshStandardMaterial()
const shell=(_arc,t)=>[0,.45+t*.3,-2+2*t]
formulaSensors(body,{black,carbon,titanium},shell)
body.updateMatrixWorld(true)
const direction=new T.Vector3(0,.01,.045).normalize()
function probe(x){
  const origin=new T.Vector3(x,.714,-1.088).addScaledVector(direction,-.03)
  return new T.Raycaster(origin,direction).intersectObjects(body.children)[0]
}
const cavity=probe(.0001),lip=probe(.0026)
assert.equal(cavity.object.name,'pitot-cavity')
assert.equal(lip.object.name,'pitot-tube')
assert.ok(cavity.distance-lip.distance>.0039&&cavity.distance-lip.distance<.0043)
for(const [name,z] of [['pitot',-1.066],['antenna',-1.346]]){
  const base=body.getObjectByName(name+'-mount')
  assert.ok(Math.abs(base.position.y+.006-shell(.25,(z+2)/2)[1])<.00001)
  assert.equal(base.position.z,z)
  assert.equal(base.material,carbon)
}
for(const part of body.children){
  assert.ok(part.geometry.attributes.position.array.every(Number.isFinite))
  assert.ok(part.geometry.attributes.normal.array.every(Number.isFinite))
}
