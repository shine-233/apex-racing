import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,Scene} from 'three'
import {installRaceLights} from './race-lights.js'
import {formulaRainLampActive,formulaRainLampPhase,wetTyreFlash} from './race-rain-lamp.js'

const formulaProbe={car:{type:'F'},wheels:[{wetTyre:false},{wetTyre:true}]}
assert.equal(formulaRainLampPhase(formulaProbe,{clock:0}),0)
assert.equal(formulaRainLampActive(formulaProbe,{clock:0}),true)
assert.equal(formulaRainLampPhase(formulaProbe,{clock:.179}),.179)
assert.equal(formulaRainLampActive(formulaProbe,{clock:.18}),false)
assert.equal(formulaRainLampActive(formulaProbe,{clock:.5}),true)
assert.equal(formulaRainLampActive(formulaProbe,{clock:-.31}),false)
assert.equal(formulaRainLampActive(formulaProbe,{clock:NaN}),false)
for(const clock of [null,undefined,Infinity,-Infinity])assert.equal(wetTyreFlash(formulaProbe.wheels,clock),false)
for(const start of [-1,-.5,0,.5,1,3600,86400]){
  for(const [offset,on] of [[0,true],[.179999,true],[.18,false],[.499999,false]]){
    const clock=start+offset
    assert.equal(wetTyreFlash(formulaProbe.wheels,clock),on)
    assert.equal(formulaRainLampActive(formulaProbe,{clock}),on)
  }
}
assert.equal(wetTyreFlash(undefined,0),false)
assert.equal(formulaRainLampActive({car:{type:'F'},wheels:[{wetTyre:false}]},{clock:0}),false)
assert.equal(formulaRainLampActive({car:{type:'G'},wheels:[{wetTyre:true}]},{clock:0}),false)

const scene=new Scene(),path={track:{id:'TEST',length:3000,width:5},step:1}
const settings={quality:1,race:true,wet:true,detailScale:1}
const car={type:'G',mass:1200,grip:1,width:1.8,length:4.2,height:1.3}
const formula={...car,type:'F'}
const geometry=new BoxGeometry(.2,.14,.08)
function rig(z){
  const root=new Group(),body=new Group(),tail=new MeshBasicMaterial({color:0xb40916})
  const lens=new Mesh(geometry,tail)
  root.position.z=z
  lens.position.set(0,.55,2)
  lens.updateMatrix()
  body.userData.stopLens=tail
  body.add(lens);root.add(body)
  return {root,body,wheels:[],setRearPositionLights(level){this.positionLevel=level}}
}
const player=rig(0),rival=rig(-5)
const opponent={car,distance:5,braking:false}
const sim={car,clock:0,progress:0,brake:0,rivals:[opponent]}
installRaceLights(scene,{settings,path,vehicles:[player,rival]})
const playerLight=scene.getObjectByName('race-stop-glow-0')
const rivalLight=scene.getObjectByName('race-rival-stop-glow-0')
const spotCount=scene.children.filter(node=>node.isSpotLight).length
function update(clock){sim.clock=clock;scene.userData.update(sim)}

update(0)
assert.equal(player.positionLevel,0)
assert.equal(playerLight.intensity,0)
assert.equal(rivalLight.intensity,0)
sim.lowLight=true
update(.2)
assert.equal(player.positionLevel,1)
assert.equal(rival.positionLevel,1)
const coastingPlayer=playerLight.intensity,coastingRival=rivalLight.intensity
assert.ok(coastingPlayer>0&&coastingRival>0)
sim.brake=1;opponent.braking=true;opponent.brakeForce=car.mass*8
update(.3)
assert.ok(playerLight.intensity>coastingPlayer*4)
assert.ok(rivalLight.intensity>coastingRival*4)
sim.brake=0;opponent.braking=false
update(.4)
assert.equal(playerLight.intensity,coastingPlayer)
assert.equal(rivalLight.intensity,coastingRival)
rival.root.visible=false
update(.41)
assert.equal(rivalLight.intensity,0)
sim.car=formula;sim.wheels=[{wetTyre:true}]
update(.5)
assert.equal(player.positionLevel,0)
assert.ok(playerLight.intensity>0)
update(.75)
assert.equal(playerLight.intensity,0)
rival.root.visible=true
opponent.car=formula
opponent.wheels=[null,null,null,{wetTyre:true}]
sim.wheels=[{wetTyre:false},{wetTyre:true}]
sim.brake=1;opponent.braking=true
update(1)
assert.ok(playerLight.intensity>0&&rivalLight.intensity>0)
update(1.18)
assert.equal(playerLight.intensity,0)
assert.equal(rivalLight.intensity,0)
opponent.wheels[3].wetTyre=false
update(1.5)
assert.ok(playerLight.intensity>0)
assert.equal(rivalLight.intensity,0)
assert.equal(scene.children.filter(node=>node.isSpotLight).length,spotCount)
scene.userData.dispose()
assert.equal(scene.children.length,0)
geometry.dispose()
for(const model of [player,rival])model.body.userData.stopLens.dispose()
