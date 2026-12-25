import assert from 'node:assert/strict'
import {sceneLens} from '../race-optics-lens.js'

const lens=sceneLens()
const sim={clock:999.99,resetSerial:1,speed:75,lat:0,wiperWet:.25,glassRainClock:999.99,glassRainField:{mean:.7}}
const water=lens.updateWater(sim,0)
assert.deepEqual(water.toArray(),[.7,0,0,1])
sim.clock+=.02;sim.lat=15
assert.equal(lens.updateWater(sim,0),water)
assert.equal(water.x,.25,'ignore rain samples from a previous simulation frame')
assert.ok(Math.abs(water.y-.0132)<1e-10)
assert.ok(Math.abs(water.z-.00195)<1e-10,'turning late in a run only displaces water by one frame')
const held=water.clone()
sim.lat=-15
assert.deepEqual(lens.updateWater(sim,0),held,'paused simulation leaves the lens still')
for(const change of [()=>sim.resetSerial++,()=>sim.clock-=.5,()=>sim.clock+=3,()=>{}]){
  sim.clock+=.05
  assert.ok(lens.updateWater(sim,0).y>0)
  const before=sim.clock,reset=sim.resetSerial
  change()
  const cam=before===sim.clock&&reset===sim.resetSerial?1:0
  assert.equal(lens.updateWater(sim,cam).y,0)
  assert.equal(water.z,0)
}
assert.deepEqual(lens.updateFocus({focus:'75',defocus:50},sim).toArray(),[75,.5,1,0])
const pause={clock:0,resetSerial:0,lat:10,speed:75,wiperWet:.3,glassRainField:{mean:NaN},glassRainClock:0}
assert.deepEqual(lens.updateWater(pause,2).toArray(),[.3,0,0,1])
pause.speed=0;pause.lat=-20;pause.wiperWet=NaN
assert.deepEqual(lens.updateWater(pause,2).toArray(),[.3,0,0,1])
pause.clock=.1;pause.lat=NaN;pause.speed=Infinity
const resumed=lens.updateWater(pause,2)
assert.equal(resumed.x,0);assert.equal(resumed.w,0)
assert.ok(Math.abs(resumed.z-.0065)<1e-9)
assert.ok(Math.abs(resumed.y-.04)<1e-9)
pause.resetSerial++
assert.deepEqual(lens.updateWater(pause,2).toArray(),[0,0,0,0])
console.log('race optics external rain and focus passed')
