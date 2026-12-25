import assert from 'node:assert/strict'
import {slowBrakeDistance} from '../slow-zone-approach.js'
import {trackSignalMessages} from '../track-signal-announcement.js'
import {slowZoneCue} from '../slow-zone-haptic.js'

let reads=0
const wheel=()=>Object.freeze({load:3500,capacity:2900,get brakeEfficiency(){reads++;return .9},hydro:.05,temperature:85,dirt:0,looseShare:0,pressureLoss:0})
const sim={speed:40,clock:2,progress:110,resetSerial:1,setup:{optimum:90},settings:{wear:false,wet:false},wheels:Array.from({length:4},wheel),started:true,slowZoneDistance:(_progress,advance)=>advance?0:110}
const base=slowBrakeDistance(sim)
assert.ok(base>130)
assert.equal(reads,4)
assert.equal(slowZoneCue(sim),'慢行区制动提示')
assert.match(trackSignalMessages(sim,'nextSlow').label,/立即制动/)
assert.equal(reads,4)
sim.settings.wet=true
assert.ok(slowBrakeDistance(sim)>base)
assert.equal(reads,8)
sim.settings.wet=false
assert.equal(slowBrakeDistance(sim),base)
sim.resetSerial++
assert.equal(slowBrakeDistance(sim),base)
sim.clock-=1
assert.equal(slowBrakeDistance(sim),base)
sim.wheels=sim.wheels.slice()
assert.equal(slowBrakeDistance(sim),base)
sim.setup={optimum:135}
assert.ok(slowBrakeDistance(sim)>base)
sim.speed=65
assert.ok(slowBrakeDistance(sim)>base*2)
assert.equal(reads,32)
sim.speed=80/3.6
assert.equal(slowBrakeDistance(sim),0)
assert.equal(reads,32)

sim.speed=40;sim.setup.optimum=90
const dry=slowBrakeDistance(sim)
sim.setup.optimum=135
assert.ok(slowBrakeDistance(sim)>dry)
sim.setup.optimum=90
const original=sim.wheels[0]
sim.wheels[0]=Object.freeze({...original,hydro:.55})
assert.ok(slowBrakeDistance(sim)>dry)
sim.wheels=sim.wheels.map(item=>({...item,hydro:.05}))
assert.equal(slowBrakeDistance(sim),dry)
sim.wheels[1].hydro=.8
const flooded=slowBrakeDistance(sim)
assert.ok(flooded>dry)
sim.wheels[1].brakeEfficiency=.25
assert.ok(slowBrakeDistance(sim)>flooded)
sim.wheels[1].hydro=.05;sim.wheels[1].brakeEfficiency=.9
assert.equal(slowBrakeDistance(sim),dry)
