import assert from 'node:assert/strict'
import {Group,MeshStandardMaterial} from 'three'
import {hingedWing} from '../coachkit.js'

const parent=new Group(),material=new MeshStandardMaterial()
const noGeometry=()=>{}
const kit={line:noGeometry,oval:noGeometry,grate:material,carbon:material}
const config={parent,silver:material,low:false}
const moving=hingedWing(config,kit,[0,1,0],0.4,[.4,.7,.2],[.3,1,.25],trim=>Math.min(1,Math.max(0,trim)))
moving(()=>{})
parent.userData.mountWing(-10,1)
const {hinge}=parent.userData.activeWing
const rods=parent.userData.wingRods
let positionWrites=0
for(const rod of rods){
  const copy=rod.shaft.position.copy.bind(rod.shaft.position)
  rod.shaft.position.copy=position=>{positionWrites++;return copy(position)}
}
parent.userData.activeWing.update(0,0,0)
assert.equal(positionWrites,2)
assert.equal(hinge.rotation.x,0)
parent.userData.activeWing.update(0,0,0)
assert.equal(positionWrites,2)
parent.userData.activeWing.update(.5,0,0)
assert.equal(positionWrites,4)
assert.equal(hinge.rotation.x,.2)
parent.userData.activeWing.update(2,0,0)
assert.equal(positionWrites,6)
assert.equal(hinge.rotation.x,.4)
parent.userData.activeWing.update(1,0,0)
assert.equal(positionWrites,6)
assert.equal(hinge.rotation.x,.4)
console.log('Active wing linkage updates once per effective angle, including initial setup.')
