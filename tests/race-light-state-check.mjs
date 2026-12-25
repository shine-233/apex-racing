import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,Scene} from 'three'
import {headlightFlux} from '../race-light-state.js'
import {installRaceLights} from '../race-lights.js'
import {headLens} from '../reflection-hulls.js'

const track={id:'TEST',length:3000,width:5}
const car={type:'G',mass:1200,grip:1,width:1.8,length:4.2,height:1.3}
const driver={car}
assert.equal(headlightFlux(track,{},driver,0),0)
assert.equal(headlightFlux(track,{wet:true},driver,0),116)
assert.equal(headlightFlux(track,{night:true},driver,0),285)
assert.equal(headlightFlux(track,{},{car,headlightIntensity:.5},0),39)
assert.equal(headlightFlux(track,{wet:true,night:true},{car,headlights:0},0),0)
assert.equal(headlightFlux(track,{night:true},{car:{type:'F'}},0),0)
assert.equal(headlightFlux({...track,id:'MC'},{},driver,1695),206)

const scene=new Scene(),geometry=new BoxGeometry(.2,.14,.08)
function model(z){
  const root=new Group(),body=new Group(),material=new MeshBasicMaterial({color:0x88969e})
  material.userData.raceHeadLens=true
  const lens=new Mesh(geometry,material)
  lens.position.set(-.55,.52,-2);lens.updateMatrix()
  root.add(body);body.add(lens);root.position.z=z
  assert.equal(headLens(body),lens)
  return {root,body,wheels:[],setHeadlightLevel(level){this.headlightLevel=level}}
}
const player=model(0),rival=model(-5),settings={quality:1,race:true,wet:true}
const follower={car,distance:5}
const sim={car,clock:0,progress:0,rivals:[follower]}
installRaceLights(scene,{settings,path:{track,step:1,get:index=>({x:0,y:0,z:-index})},vehicles:[player,rival]})
const beam=scene.getObjectByName('race-dipped-0'),rivalBeam=scene.getObjectByName('race-rival-dipped-0')
scene.userData.update(sim)
const wet=beam.intensity
assert.ok(wet>0&&rivalBeam.intensity>0)
assert.equal(player.headlightLevel,1)
player.root.visible=false;rival.root.visible=false;sim.clock=.2
scene.userData.update(sim)
assert.equal(beam.intensity,wet)
assert.equal(rivalBeam.intensity,0)
sim.headlights=0;sim.clock=.3
scene.userData.update(sim)
assert.equal(player.headlightLevel,0)
assert.equal(beam.intensity,0)
scene.userData.dispose()
geometry.dispose()
for(const rig of [player,rival])headLens(rig.body).material.dispose()
