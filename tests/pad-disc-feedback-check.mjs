import assert from 'node:assert/strict'
import {drivingPulse} from '../controls.js'
import {brakeSystem,brakeCapacity} from '../brakes.js'
import {cars} from '../catalog.js'
import {powertrainDemo} from '../pad-powertrain.js'
import {drivingNotice} from '../pad-feedback-hud.js'
import {discCueGains,drivingVehicle,driveSignalLines,rememberDriveSignals,copyDriveSignals} from '../pad-feedback.js'

const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,a+' vs '+b)
const brakes=brakeSystem(cars[1])
const signals={}
const command=(sim,state,pulse)=>({type:'dual-rumble',duration:pulse.duration,strongMagnitude:pulse.strong,
  weakMagnitude:pulse.weak,vehicle:drivingVehicle(sim,state,pulse)})
function model(brakeTemp,rotorFilm){
  const wheel={front:true,side:-1,brakeTemp,rotorFilm,staticLoad:3000,load:3000,capacity:3100}
  wheel.brakeEfficiency=brakeCapacity(brakes,wheel)
  return {speed:26,started:true,brake:.65,wheels:[wheel],setup:{brakes}}
}
for(const [source,temp,film] of [['制动盘水膜',brakes.warmup.minimum,.8],['制动盘低温',30,0],['制动热衰减',brakes.fade+brakes.range,0]]){
  const key=discCueGains[source],field=key.slice(0,-4)
  const sim=model(temp,film),normal=drivingPulse(sim,{},0,1)
  assert.equal(normal?.source,source)
  assert.ok(normal.brakePulse>0)
  assert.ok(drivingNotice(source,normal.discLoss).detail.includes(source))
  near(normal.discLoss,1-sim.wheels[0].brakeEfficiency)
  assert.equal(drivingPulse(sim,{[key]:0},0,1),null)
  const state={[key]:.5},half=drivingPulse(sim,state,0,1)
  assert.equal(half.source,source)
  for(const channel of ['strong','weak','brakePulse'])near(half[channel],normal[channel]/2)
  const event=command(sim,state,half)
  rememberDriveSignals(signals,event)
  assert.equal(signals[field].vehicle[key],.5)
  near(signals[field].vehicle.discLoss,normal.discLoss)
  const lines=driveSignalLines(copyDriveSignals(signals))
  assert.ok(lines.some(line=>line.includes(source)&&line.includes('制动效率损失')&&line.includes('50%')))
  sim.wheels[0].abs=true
  assert.equal(drivingPulse(sim,{},0,1)?.source,'ABS')
}
const mixed=model(30,1)
assert.equal(drivingNotice('制动热衰减',.152).label,'热衰 −15%')
assert.equal(drivingNotice('升挡提示').label,'建议升挡')
for(const loss of [-1,0,1.1,NaN,Infinity])assert.equal(drivingNotice('制动盘水膜',loss),null)
assert.equal(drivingPulse(mixed,{},0,1)?.source,'制动盘水膜')
assert.equal(drivingPulse(mixed,{discWetGain:0},0,1)?.source,'制动盘低温')
assert.equal(drivingPulse(mixed,{discWetGain:0,discColdGain:0},0,1),null)
const sample=powertrainDemo('升挡提示'),state={shiftCueGain:.5}
const cue=drivingPulse(sample,state,0,1)
rememberDriveSignals(signals,command(sample,state,cue))
assert.ok(!signals.engine)
assert.equal(signals.shiftCue.vehicle.gear,sample.gear)
assert.ok(driveSignalLines(copyDriveSignals(signals)).some(line=>line.includes('升挡提示')&&line.includes('当前 3 挡')))
