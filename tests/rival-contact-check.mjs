import assert from 'node:assert/strict'
import {Group,Scene} from 'three'
import {installRaceLights} from '../race-lights.js'

const scene=new Scene(),path={track:{id:'TEST',length:100,width:5},step:1}
const player={root:new Group()},other={root:new Group(),wheels:[],deckOffsets:new Float32Array(4)}
other.root.position.set(4,0,-2)
const pivot=new Group()
pivot.position.set(.8,.33,-1.2)
other.wheels.push({index:0,pivot})
const state={load:3200,staticLoad:3200,contactLength:.18,treadWidth:.29,airborne:false,steer:.09}
const sim={clock:0,progress:0,rivals:[{distance:2,heading:.22,wheels:[state]}]}
const calls=[]
function surface(x,z){return .018*x+.07*z+.014*Math.max(0,x-4.8)+.009}
function roadHeight(index,x,z,fallback,gradient){
  calls.push(index)
  gradient?.set(x>4.8?.032:.018,.07)
  return surface(x,z)
}
const settings={quality:2,race:true,detailScale:1}
const atmosphere={settings,path,vehicles:[player,other],roadHeight}
installRaceLights(scene,atmosphere)
const patch=scene.getObjectByName('race-rival-tyre-contact'),geometry=patch.geometry,material=patch.material
scene.userData.update(sim)
assert.equal(patch.visible,true)
assert.equal(geometry.drawRange.count,72)
assert.equal(calls.length,17)
// Cars face -z with +x to the right and yaw = road yaw + heading (main.ts
// alignVehicle), so the wheel sits 1.2 cos .22 - .8 sin .22 = 0.996 m ahead
// of the rival's 2 m station: inside road segment 2.
assert.ok(calls.every(index=>index===2))
const position=geometry.attributes.position
for(let index=0;index<17;index++){
  const east=position.getX(index),south=position.getZ(index),height=position.getY(index)
  assert.ok(Math.abs(height-surface(east,south)-.006)<1e-6)
}
other.root.position.x=21;calls.length=0;sim.clock=.02
scene.userData.update(sim)
assert.equal(calls.length,1)
state.airborne=true;sim.clock=.04
scene.userData.update(sim)
assert.equal(geometry.drawRange.count,0)
assert.equal(patch.visible,false)
let geometryReleased=false,materialReleased=false
geometry.addEventListener('dispose',()=>{geometryReleased=true})
material.addEventListener('dispose',()=>{materialReleased=true})
scene.userData.dispose()
assert.equal(patch.parent,null)
assert.ok(geometryReleased&&materialReleased)
