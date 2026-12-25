import assert from 'node:assert/strict'
import {calibratedInput,recordSteeringTravel,steeringTravelStatus} from './controls.js'

function sweep(center=0){
  const travel={start:0,center,low:center,high:center}
  let time=0
  function sample(value,elapsed=20){
    time+=elapsed
    assert.equal(recordSteeringTravel(travel,value,time),true)
  }
  function hold(value){for(let i=0;i<4;i++)sample(value,70)}
  return {travel,sample,hold}
}

// A stable pause followed by a brief full turn must not become full lock.
{
  const {travel,sample,hold}=sweep(0.2)
  hold(-0.6)
  hold(0.45)
  sample(0.8)
  sample(0.79)
  hold(0.2)
  assert.equal(travel.ready,false)
  assert.match(steeringTravelStatus(travel),/右 0\.450（行程不足）.*向右打满/)
  assert.match(steeringTravelStatus(travel,true),/左 0\.450（行程不足）.*向左打满/)
  hold(0.8)
  assert.equal(travel.ready,false)
  assert.match(steeringTravelStatus(travel,true),/请回正/)
  hold(0.2)
  assert.equal(travel.ready,true)
  assert.equal(travel.low,-0.6)
  assert.match(steeringTravelStatus(travel,true),/左 0\.800.*右 -0\.600.*核对后保存/)
  const profile={steer:'i2',dead:0,expo:1,center:travel.center,steerLow:travel.low,steerHigh:travel.high}
  assert.equal(calibratedInput(profile,'steer',0.2),0)
  assert.equal(calibratedInput(profile,'steer',0.8),-1)
  assert.equal(calibratedInput(profile,'steer',-0.6),1)
  assert.ok(Math.abs(calibratedInput(profile,'steer',0.45)+0.25/0.6)<1e-9)
}

// A longer sweep can invalidate both previously stable sides. Retry each
// independently, including the 85% boundary measured from an offset centre.
{
  const {travel,sample,hold}=sweep(-0.2)
  hold(-0.45)
  hold(0.1)
  hold(-0.2)
  assert.equal(travel.ready,true)
  sample(-0.8);sample(-0.8)
  sample(0.6);sample(0.6)
  hold(-0.2)
  assert.equal(travel.ready,false)
  assert.match(steeringTravelStatus(travel),/向两边打满/)
  hold(0.48)
  hold(-0.2)
  assert.equal(travel.ready,false)
  assert.match(steeringTravelStatus(travel),/向左打满/)
  hold(-0.709)
  hold(-0.2)
  assert.equal(travel.ready,false)
  hold(-0.71)
  hold(-0.2)
  assert.equal(travel.ready,true)
}

// Isolated spikes, duplicate polls, reversed clocks and samples on opposite
// sides of the centre or of a gap cannot establish the peak.
for(const elapsed of [0,-1,251]){
  const {travel,sample,hold}=sweep()
  hold(0.18);hold(-0.16)
  sample(1);sample(1,elapsed);sample(-1)
  hold(0)
  assert.equal(travel.ready,true)
  assert.doesNotMatch(steeringTravelStatus(travel),/行程不足/)
}

console.log('Steering travel peak guard, per-side retry and reversed-axis output passed')
