import assert from 'node:assert/strict'
import {cars,route,tracks} from '../catalog.js'
import {Drive} from '../drive.js'
import {lappingTraffic,lappingSide} from '../lapping-line.js'
import {blueFlagPair,blueFlagSuppressed,playerBlueFlagGap} from '../lapping-flags.js'

const car=cars[15]
const length=5793,finish=length*4
const driver={distance:100,speed:35,room:5,side:0,lane:-1,scale:1,heading:0,lappingSlot:-1,lappingSide:0}
const fast={...driver,speed:47,distance:length+70}
const flags={progress:length+45,speed:45,raceLaps:4,rivals:[driver,fast]}
assert.equal(blueFlagPair(flags,0,1,length),0)
assert.equal(blueFlagPair(flags,-1,1,length),undefined)
assert.equal(blueFlagPair({...flags,progress:100},-1,1,length),-1)
assert.equal(blueFlagPair({...flags,progress:100,speed:48},-1,1,length),undefined)
assert.equal(blueFlagPair({...flags,progress:100,speed:47.1},-1,1,length),-1)
assert.equal(blueFlagPair({...flags,progress:length+70,speed:30},-1,0,length),undefined)
assert.equal(blueFlagPair({...flags,progress:length+70,speed:47},-1,0,length),0)
assert.equal(blueFlagPair({...flags,progress:length+70,speed:47,yaw:Math.PI/2,road:{yaw:0}},-1,0,length),undefined)
const underBlue={...flags,progress:100,speed:42,rivals:[fast,{...fast,distance:length+85,speed:38}]}
assert.equal(playerBlueFlagGap(underBlue,0,length),30)
assert.equal(playerBlueFlagGap(underBlue,1,length),Infinity,'an unrelated slower rival cannot inherit another car’s blue flag')
assert.equal(playerBlueFlagGap({...underBlue,cautionAt:station=>station===fast.distance?'yellow':''},0,length),Infinity)
assert.equal(playerBlueFlagGap({...underBlue,slowZoneDistance:station=>station===100?0:Infinity},0,length),Infinity)
assert.equal(blueFlagPair({...flags,rivals:[driver,{...fast,finished:true}]},0,1,length),undefined)
assert.equal(blueFlagPair({...flags,rivals:[driver,{...fast,speed:30}]},0,1,length),undefined)
// A local caution suppresses a lapped pass only while one of the two cars is
// inside the affected sector. An empty flag keeps blue flag calculation active.
assert.equal(blueFlagSuppressed({...flags},0,1),false)
assert.equal(blueFlagSuppressed({...flags,cautionAt:()=>''},0,1),false)
assert.equal(blueFlagSuppressed({...flags,cautionAt:progress=>progress<200?'yellow':''},0,1),true)
assert.equal(blueFlagSuppressed({...flags,cautionAt:progress=>progress>length?'doubleYellow':''},0,1),true)
assert.equal(blueFlagSuppressed({...flags,cautionAt:()=> 'fullCourse'},0,1),true)
assert.equal(blueFlagSuppressed({...flags,slowZoneDistance:progress=>progress<200?0:100},0,1),true)
assert.equal(blueFlagSuppressed({...flags,slowZoneDistance:()=>Infinity},0,1),false)
assert.equal(blueFlagSuppressed({...flags,cautionAt:()=> 'yellow',rivals:[driver,{...fast,finished:true}]},0,1),true)
const select=(other,gap=-30)=>lappingTraffic(driver,[driver,other],[0,gap],car,length,finish)
assert.equal(select(fast),1)
assert.equal(select({...fast,distance:70}),-1)
assert.equal(select({...fast,distance:2*length+70}),1)
assert.equal(lappingTraffic({...driver,distance:length-30},[{...fast,distance:finish-60}],[-30],car,length,finish),0)
assert.equal(lappingTraffic({...driver,distance:length+10},[{...fast,distance:finish-20}],[-30],car,length,finish),-1)
assert.equal(select({...fast,speed:34}),-1)
assert.equal(select({...fast,finished:true}),-1)
assert.equal(select({...fast,side:7}),-1)
assert.equal(select({...fast,heading:1}),-1)
for(const turns of [-4,-1,1,3]){
  assert.equal(select({...fast,heading:turns*2*Math.PI+.08}),1,'wrapped road heading is still forward')
  assert.equal(select({...fast,heading:turns*2*Math.PI-.42}),-1,'large sideslip still blocks yielding')
}
// At a 30 m radius, two metres on opposite sides changes station speed
// enough for a slower car on the inside to gain on a faster outside car.
const bend={yaw:0,curve:1/30}
const inside={...fast,road:bend,side:2,speed:38,distance:length+53}
const outside={...flags,road:bend,side:-2,yaw:0,speed:40,progress:100,rivals:[inside]}
assert.equal(blueFlagPair(outside,-1,0,length),-1)
assert.equal(playerBlueFlagGap(outside,0,length),47,'blue map and marshal use the same curved time window')
assert.equal(blueFlagPair({...outside,side:2,speed:38,rivals:[{...inside,side:-2,speed:40,distance:length+72}]},-1,0,length),undefined)
assert.equal(blueFlagPair({...outside,progress:length+53,side:2,speed:38,rivals:[{...driver,road:bend,side:-2,speed:40}]},-1,0,length),0)
assert.equal(lappingTraffic({...driver,speed:40,scale:16/15},[{...inside,scale:14/15}],[-47],car,length,finish),0)
assert.equal(lappingTraffic({...driver,speed:40,scale:16/15},[{...inside,scale:14/15,distance:length+49}],[-51],car,length,finish),-1)
assert.equal(select({...fast,distance:length+105},5),-1)
assert.equal(select({...fast,distance:length},-100),-1)
assert.equal(lappingTraffic(driver,[driver,fast,{...fast,distance:length+82}],[0,-30,-18],car,length,finish),2)
assert.equal(lappingTraffic(driver,[driver,fast,{...fast,distance:length+82}],[0,-30,-18],car,length,finish,slot=>slot!==2),1)
assert.equal(lappingSide(driver,fast,car,-30,0,false),-1)
assert.equal(lappingSide({...driver,room:1},fast,car,-30,0,false),0)
assert.equal(lappingSide({...driver,side:2},fast,car,-30,0,false),1)
assert.equal(lappingSide({...driver,side:2,room:3},{...fast,side:1},car,-30,0,false),0)
for(const wet of [false,true]){
  const leftPass={...fast,side:-.1,sideSpeed:-1.9}
  assert.equal(lappingSide(driver,leftPass,car,-30,0,wet),1,'leave the emerging left passing lane free')
  assert.equal(lappingSide({...driver,lane:1},{...fast,side:.1,sideSpeed:1.9},car,-30,0,wet),-1)
  assert.equal(lappingSide({...driver,sideSpeed:-1.9},leftPass,car,-30,0,wet),-1,'ignore shared sideways motion')
  assert.equal(lappingSide(driver,{...fast,sideSpeed:-.18},car,-30,0,wet),-1,'ignore small steering corrections')
  assert.equal(lappingSide({...driver,lappingSide:-1},leftPass,car,-30,0,wet),-1,'never reverse a committed yield')
  assert.equal(lappingSide(driver,leftPass,car,-car.length-.3,0,wet),1,'respect the current separation once the noses are close')
}
driver.lappingSlot=1
driver.lappingSide=-1
assert.equal(select({...fast,distance:length+102},2),1)
assert.equal(select({...fast,distance:length+112},12),-1)
assert.equal(lappingSide(driver,fast,car,-15,-.2,false),-1)
assert.equal(lappingSide(driver,{...fast,side:-car.width*.6},car,-15,-.2,false),-1)

const path=route(tracks.find(track=>track.id==='IT'))
function setupLapping(wet){
  const sim=new Drive(path,car,{race:true,raceLaps:4,rivalsCount:1,wet})
  const rival=sim.rivals[0]
  Object.assign(sim,{clock:23,progress:path.track.length+100,side:0,speed:49,yaw:sim.road.yaw})
  Object.assign(rival,{distance:130,side:0,speed:35,plan:0})
  return {sim,rival}
}
for(const wet of [false,true]){
  const wrapped=setupLapping(wet)
  wrapped.sim.yaw-=2*Math.PI
  wrapped.sim.updateOpponents(1/120)
  assert.equal(wrapped.rival.lappingSlot,1,'opponent recognises the player after one full turn')
  for(const limits of [
    {cautionAt:progress=>progress>=path.track.length?'yellow':''},
    {slowZoneDistance:(progress,advance)=>advance&&progress>=path.track.length?0:Infinity}
  ]){
    const {sim,rival}=setupLapping(wet)
    Object.assign(sim,limits)
    sim.updateOpponents(1/120)
    assert.equal(rival.lappingSlot,-1,'a rival does not initiate a lapped pass into a caution or slow zone')
  }
  const {sim,rival}=setupLapping(wet)
  sim.updateOpponents(1/120)
  assert.equal(rival.lappingSlot,1)
  assert.ok(Math.abs(rival.target)>car.width)
  assert.ok(Math.abs(rival.target)<=rival.room)
  assert.ok(Math.abs(rival.sideSpeed)<.2)
  sim.cautionAt=progress=>progress>=path.track.length?'doubleYellow':''
  rival.plan=sim.clock+1
  sim.updateOpponents(1/120)
  assert.equal(rival.lappingSlot,-1,'a rival cancels an active yield when the other car enters a caution zone')
  sim.cautionAt=null
  rival.plan=0
  sim.updateOpponents(1/120)
  assert.equal(rival.lappingSlot,1)
  sim.slowZoneDistance=()=>0
  sim.updateOpponents(1/120)
  assert.equal(rival.lappingSlot,-1)
  assert.equal(rival.lappingSide,0)
  sim.slowZoneDistance=null
  sim.progress=100
  sim.updateOpponents(1/120)
  assert.equal(rival.lappingSlot,-1)
}
console.log('Lapping traffic, same-lap battles, finish proximity and neutralisation checks passed')

// On the last lap a board just before the line can announce a zone beyond it.
{
  const sim={raceLaps:4,settings:{race:true},path:{track:{length}},progress:finish-80,rivals:[{distance:finish-90,speed:40}]}
  for(const gap of [-1,0,1]){
    sim.slowZoneDistance=(progress,advance)=>advance?0:finish-progress+gap
    assert.equal(blueFlagSuppressed(sim,-1,0),gap<0)
  }
  sim.slowZoneDistance=()=>0
  assert.equal(blueFlagSuppressed(sim,-1,0),true,'an occupied zone remains active')
  sim.slowZoneDistance=(progress,advance)=>advance?0:100
  assert.equal(blueFlagSuppressed(sim,-1,0),false)
  sim.rivals[0].distance-=length
  assert.equal(blueFlagSuppressed(sim,-1,0),true,'the lapped car still has a lap to go')
  sim.rivals[0].distance+=length
  sim.settings.race=false
  assert.equal(blueFlagSuppressed(sim,-1,0),true,'open practice has no finish boundary')
}

// Retain the passing side until both projected corners have cleared the
// yielding car. A parallel car should release the same gap immediately.
{
  const base={...driver,lappingSlot:0,lappingSide:1,extraLength:0}
  const other={...fast,extraLength:0}
  const separation=car.length+2.12
  assert.equal(lappingTraffic(base,[other],[separation],car,length,finish),-1)
  assert.equal(lappingTraffic({...base,extraLength:.09},[{...other,extraLength:.08}],[separation],car,length,finish),0)
  const turnIn={...base,lappingSide:0,extraLength:.1,side:0,lane:-1,sideSpeed:0}
  const opening={...other,extraLength:.1,side:-.1,sideSpeed:0}
  assert.equal(lappingSide(turnIn,opening,car,-car.length-1.1,0,false),1)
  assert.equal(lappingSide({...turnIn,extraLength:0},{...opening,extraLength:0},car,-car.length-1.1,0,false),-1)
}
