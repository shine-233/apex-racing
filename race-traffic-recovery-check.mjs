import assert from 'node:assert/strict'
import {cars,route,tracks} from './catalog.js'
import {Drive} from './drive.js'
import {cityPreviewEnd,lanePreviewStation,laneScale,lateralOverhang,longitudinalReach,recoveryLaneGap,slowApproachDistance,speedInLane,trafficLength,withinRoad} from './race-traffic-geometry.js'

// Queue admission follows the neighbour's sampled road width at a taper.
assert.equal(withinRoad(3.9,4),true)
assert.equal(withinRoad(-3.9,4),true)
assert.equal(withinRoad(4,4),false)
assert.equal(withinRoad(4.1,4),false)
assert.equal(withinRoad(4.1,8),true)
assert.equal(withinRoad(NaN,8),false)
assert.equal(withinRoad(2,0),false)
assert.equal(speedInLane({speed:40,scale:1.25},1),32)
assert.equal(speedInLane({speed:-40,scale:1.25},1),-32)
assert.equal(speedInLane({speed:NaN,scale:1.25},1),0)
assert.equal(speedInLane({},1),0)
assert.equal(speedInLane({speed:40,scale:0},1),40)
assert.equal(speedInLane({speed:40,scale:1.25},NaN),40/1.25)
assert.equal(laneScale(1/30,3),.9)
assert.equal(laneScale(NaN,3),1)
assert.equal(laneScale(1/30,NaN),1)
assert.equal(laneScale(Infinity,3),1)
assert.equal(lanePreviewStation({step:10,get(){throw new Error('invalid station sampled')}},NaN,3,15),1.5)
assert.equal(lanePreviewStation({step:10,get(){throw new Error('invalid station sampled')}},Infinity,3,NaN),0)
assert.equal(lateralOverhang({length:4,width:2},Math.sin(.3),Math.cos(.3))>0,true)
assert.equal(longitudinalReach({length:4,width:2},Math.sin(.3),Math.cos(.3))>2,true)
assert.equal(lateralOverhang({length:NaN,width:2},NaN,NaN),0)
assert.equal(longitudinalReach({length:NaN,width:2},NaN,NaN),0)
assert.equal(trafficLength({length:NaN},{extraLength:NaN},{extraLength:Infinity}),0)
const previewPath={step:10,get(){return {curve:0}}}
// Starting at marker 0, 15 metres reaches the next 10 m marker only.
assert.equal(cityPreviewEnd(previewPath,NaN,NaN,15,{}),1)
assert.equal(cityPreviewEnd(previewPath,NaN,NaN,20,{}),2)
assert.equal(slowApproachDistance({step:10,track:{length:100},get(){throw new Error('invalid progress sampled')}},NaN,3,15,100),Infinity)
assert.equal(slowApproachDistance({step:10,track:{length:100},get(){throw new Error('invalid finish sampled')}},5,3,15,NaN),Infinity)
const recoveryPath={step:10,get(){return {curve:0}}}
assert.equal(recoveryLaneGap(recoveryPath,NaN,20,3),20)

// Recovery relocates the player while rivals keep their race positions. Any
// lapping side committed before that discontinuity must be selected again.
const path=route(tracks.find(track=>track.id==='IT'))
const sim=new Drive(path,cars[15],{race:true,raceLaps:4,rivalsCount:2})
const [first,second]=sim.rivals
Object.assign(first,{lappingSlot:1,lappingSide:-1,hold:12,plan:8,target:2})
Object.assign(second,{lappingSlot:2,lappingSide:1,hold:10,plan:7,target:-2})
const firstSide=first.side,secondSide=second.side
sim.reset()
for(const [rival,side] of [[first,firstSide],[second,secondSide]]){
  assert.equal(rival.lappingSlot,-1)
  assert.equal(rival.lappingSide,0)
  assert.equal(rival.hold,0)
  assert.equal(rival.plan,0)
  assert.equal(rival.target,side)
  assert.equal(rival.side,side)
}
