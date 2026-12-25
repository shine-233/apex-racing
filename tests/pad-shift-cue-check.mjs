import assert from 'node:assert/strict'
import {drivingPulse} from '../controls.js'
import {powertrainDefaults,powertrainDemo,powertrainGain,powertrainPulse} from '../pad-powertrain.js'
import {upshiftLight} from '../dashboard.js'

const demo=()=>({...powertrainDemo('升挡提示'),resetSerial:1})
const enabled=()=>({...powertrainDefaults,shiftCueGain:.8})
const sim=demo()
assert.equal(powertrainGain('升挡提示'),'shiftCueGain')
assert.equal(powertrainGain('换挡'),'shiftGain')
assert.equal(powertrainDefaults.shiftCueGain,0)
assert.equal(upshiftLight(sim),true)
assert.equal(powertrainPulse(sim,{...powertrainDefaults},0,1,true),null)
const pulse=powertrainPulse(sim,enabled(),0,1,true)
assert.equal(pulse.source,'升挡提示')
assert.ok(pulse.strong>0&&pulse.weak>0)
assert.equal(pulse.brakePulse,undefined)
assert.equal(pulse.throttlePulse,undefined)

const state=enabled()
const drive=time=>drivingPulse(sim,state,time,1)
assert.equal(drive(0)?.shiftCue,true)
assert.equal(drive(150),null)
assert.equal(drive(600),null) // A rendering interruption alone cannot rearm the cue.
sim.rev=.91
assert.equal(drive(610),null)
sim.rev=.96
assert.equal(drive(620)?.shiftCue,true)
sim.rev=.90
assert.equal(drive(670),null)
sim.rev=.96
assert.equal(drive(790),null)
assert.equal(drive(990),null)
assert.equal(drive(1040)?.shiftCue,true)
sim.gear=2
assert.equal(drive(1200),null)
assert.equal(drive(1400),null)
assert.equal(drive(1460)?.cueGear,2)

for(const overrides of [
  {brake:.5},{handTravel:.5},{throttle:0},{speed:-3},{reverseCoast:true},{reversing:true},
  {shift:.02},{gridHeld:true},{started:false},{finished:true},{gear:4},{rev:.92},
  {wheels:[{load:0}]},{wheels:[{load:3000,airborne:true}]},
  {setup:{gears:[1]}},{setup:{gears:[3,2,1,.45],gearbox:'cvt'}},
  {setup:{gears:[3,2,1,.45],variator:true}}
]){
  const result=drivingPulse({...demo(),...overrides},enabled(),0,1)
  assert.ok(!result?.shiftCue,JSON.stringify(overrides))
}
const blocked=enabled()
const braking=demo()
braking.wheels[0].abs=true
assert.equal(drivingPulse(braking,blocked,0,1)?.source,'ABS')
assert.equal(blocked.shiftCueArmed,true)
const waiting=enabled()
const pending=drivingPulse(demo(),waiting,0,1)
waiting.pendingPulse=pending
waiting.pending=true
drivingPulse({...demo(),brake:.5},waiting,10,1)
assert.equal(pending.cueUntil,0)
