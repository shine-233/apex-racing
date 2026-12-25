import assert from 'node:assert/strict'
import {cautionPace,cautionTarget,displayedTrackSignal,panelSignal,wingUnderCaution} from '../race-caution.js'
import {Drive} from '../drive.js'
import {cars,route,tracks} from '../catalog.js'

const lamps=[{position:10,caution:true,clear:8,blockedUntil:6},
  {position:220,caution:false,clear:8},{position:500,caution:true,clear:8},
  {position:720,caution:false,clear:8},{position:850,caution:false,clear:-1}]
const flag=(distance,time=4,remaining=Infinity)=>panelSignal(lamps,1000,time,distance,40,remaining)
assert.equal(flag(970),'doubleYellow')
assert.equal(flag(970,4,30),'')
assert.equal(flag(1000,4,10),'doubleYellow')
assert.equal(flag(1080),'doubleYellow')
assert.equal(flag(1080,6),'yellow')
assert.equal(flag(1080,8),'')
assert.equal(flag(225),'green')
assert.equal(flag(310),'')
assert.equal(flag(445),'yellow')
assert.equal(flag(600),'yellow')
assert.equal(flag(800),'')
const distantLamp=[{position:900,caution:false,clear:20,lenses:false},{position:0,caution:true,clear:1.9,blockedUntil:0}]
assert.equal(panelSignal(distantLamp,1000,0,960,20,Infinity),'')
assert.equal(panelSignal([{...distantLamp[0]},{...distantLamp[1],clear:2.1}],1000,0,960,20,Infinity),'yellow')
assert.equal(panelSignal([{...distantLamp[0]},{...distantLamp[1],clear:2.1,blockedUntil:1.95}],1000,0,960,20,Infinity),'yellow')
assert.equal(panelSignal([{...distantLamp[0]},{...distantLamp[1],clear:2.1,blockedUntil:2.05}],1000,0,960,20,Infinity),'doubleYellow')
assert.equal(panelSignal([{...distantLamp[0]},{...distantLamp[1],clear:2.1,blockedUntil:1}],1000,0,960,20,Infinity),'yellow')
assert.equal(panelSignal([{...lamps[0],slow:'slow80'}],1000,4,0,40,Infinity),'')
assert.equal(panelSignal([{...lamps[0],slow:'slow80'}],1000,4,15,40,Infinity),'slow80')
const overlappingFlags=[{position:900,slow:'nextSlow',caution:true,clear:12},
  {position:0,caution:true,clear:9,blockedUntil:7}]
const overlap=(time,remaining=Infinity)=>panelSignal(overlappingFlags,1000,time,960,40,remaining)
assert.equal(overlap(4),'doubleYellow','an approaching blocked sector takes priority over slow-zone advance notice')
assert.equal(overlap(6),'nextSlow','an incident that will be yellow on arrival keeps the slow-zone advance notice')
assert.equal(overlap(4,35),'nextSlow','a blocked sector beyond the finish does not hide the advance notice')
assert.equal(panelSignal([{...overlappingFlags[0],slow:'slow80'},overlappingFlags[1]],1000,4,960,40,Infinity),'slow80')

assert.equal(cautionPace('yellow',50,30,1/120),40)
assert.equal(cautionTarget(undefined,50),50)
assert.equal(cautionTarget('yellow',50),40)
assert.ok(Math.abs(cautionPace('doubleYellow',50,20,1/120)-28)<1e-10)
assert.equal(cautionPace('fullCourse',50,30,1/120),32)
assert.equal(cautionPace('yellow',24,60,1/120),24)
assert.ok(cautionPace('doubleYellow',70,65,1/120)<cautionPace('yellow',70,65,1/120))
assert.equal(wingUnderCaution({}),false)
const ovalYellow={trackSignal:'yellow',progress:105,speed:38,clock:2,cautionAt:(progress,speed,clock)=>progress===105&&speed===38&&clock===2?'fullCourse':''}
assert.equal(displayedTrackSignal(ovalYellow),'fullCourse')
assert.equal(ovalYellow.trackSignal,'yellow')
assert.equal(displayedTrackSignal({...ovalYellow,clock:3}),'yellow')
assert.equal(displayedTrackSignal({...ovalYellow,finished:true}),'')
assert.equal(displayedTrackSignal({...ovalYellow,trackSignal:'green'}),'green')
assert.equal(displayedTrackSignal(ovalYellow,''),'')
assert.equal(wingUnderCaution({cautionAt:()=> 'yellow'}),true)
assert.equal(wingUnderCaution({slowZoneDistance:(distance,includeAdvance)=>includeAdvance?0:35}),true)

const path=route(tracks.find(track=>track.id==='IT')),car=cars[15]
for(const wet of [false,true]){
  const sim=new Drive(path,car,{race:true,raceLaps:4,rivalsCount:1,wet})
  const rival=sim.rivals[0]
  const clock=23,distance=130,speed=35,trackLength=path.track.length
  Object.assign(sim,{clock,progress:trackLength+100,side:0,speed:49,yaw:sim.road.yaw})
  Object.assign(rival,{distance,side:0,speed,plan:0,lappingSlot:1,lappingSide:1})
  let queries=0
  sim.cautionAt=(station,requestSpeed,requestClock)=>{
    if(station===distance&&requestSpeed===speed&&requestClock===clock)queries++
    return 'doubleYellow'
  }
  sim.updateOpponents(1/120)
  assert.equal(queries,1)
  assert.equal(rival.lappingSlot,-1)
  assert.equal(rival.lappingSide,0)
  assert.ok(Math.abs(rival.side)<.1)
  sim.cautionAt=null
  sim.updateOpponents(1/120)
  assert.equal(rival.lappingSlot,1)
}

// Exercise the real scene callback with a single impact, an unaffected
// sector and a later expired alert. Quality .8 keeps the fixture compact.
const {Scene,Texture}=await import('three')
const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(x,y,width,height)=>blank(width,height)},{get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {trackside}=await import('../trackside.js')
const settings={race:true,raceLaps:4,rivalsCount:1,quality:.8,wet:false,damage:false,assist:true}
const scene=new Scene(),sim=new Drive(path,car,settings)
trackside(scene,path,settings,Array.from({length:3},()=>new Texture()))
const road=path.get(Math.floor(324/path.step))
Object.assign(sim,{progress:324,speed:54,side:0,yaw:road.yaw,x:road.x,y:road.y,z:road.z,road,clock:4,impact:0,started:true})
Object.assign(sim.rivals[0],{distance:path.track.length+294,speed:54})
scene.userData.update(sim)
assert.equal(sim.trackSignal,'blue')
sim.clock=4.05;sim.impact=.65
scene.userData.update(sim)
assert.equal(sim.trackSignal,'yellow')
assert.equal(sim.cautionAt(324,54,sim.clock),'yellow')
assert.equal(sim.cautionAt(1700,54,sim.clock),'')
assert.equal(sim.cautionAt(path.track.length*4+324,54,sim.clock),'')
assert.equal(sim.cautionAt(324,54,sim.clock+15),'')
scene.userData.resetTrackSignal(sim)
assert.equal(sim.cautionAt,null)
scene.userData.update(sim)
assert.equal(sim.trackSignal,'')
sim.clock+=.125
scene.userData.update(sim)
assert.equal(sim.cautionAt,null)
assert.equal(sim.trackSignal,'blue','fresh flags can resume after reset')
scene.userData.dispose?.()

// At Le Mans a stopped car activates a slow zone. An impact during that
// zone still reaches driver assists and opponents while the display shows SLOW 80.
const sarthePath=route(tracks.find(track=>track.id==='FR'))
const sartheSettings={...settings,rivalsCount:0}
const sartheScene=new Scene(),sartheSim=new Drive(sarthePath,car,sartheSettings)
trackside(sartheScene,sarthePath,sartheSettings,Array.from({length:3},()=>new Texture()))
const station=12,sartheRoad=sarthePath.get(Math.floor(station/sarthePath.step))
Object.assign(sartheSim,{progress:station,speed:32,side:0,yaw:sartheRoad.yaw,x:sartheRoad.x,
  y:sartheRoad.y,z:sartheRoad.z,road:sartheRoad,clock:4,impact:0,started:true})
try{
  sartheScene.userData.update(sartheSim)
  Object.assign(sartheSim,{clock:4.25,speed:0})
  sartheScene.userData.update(sartheSim)
  sartheSim.clock=5.5
  sartheScene.userData.update(sartheSim)
  assert.equal(sartheSim.trackSignal,'slow80')
  assert.equal(sartheSim.slowZoneDistance(station),0)
  assert.equal(sartheSim.cautionAt(station,32,sartheSim.clock),'','an explicit slow zone is not an ordinary incident flag')
  Object.assign(sartheSim,{clock:5.625,speed:32,impact:.65})
  sartheScene.userData.update(sartheSim)
  assert.equal(sartheSim.trackSignal,'slow80')
  assert.equal(sartheSim.slowZoneDistance(station),0)
  assert.equal(sartheSim.cautionAt(station,32,sartheSim.clock),'yellow')
  Object.assign(sartheSim,{clock:13,impact:0})
  sartheScene.userData.update(sartheSim)
  assert.equal(sartheSim.slowZoneDistance,null)
  assert.equal(sartheSim.trackSignal,'yellow')
  assert.equal(sartheSim.cautionAt(station,32,sartheSim.clock),'yellow')
  sartheSim.clock=16
  sartheScene.userData.update(sartheSim)
  assert.equal(sartheSim.cautionAt,null)
}finally{
  sartheScene.userData.dispose?.()
}
console.log('Marshal sectors, slow zones, finish line, flag expiry and opponent response passed')
