import assert from 'node:assert/strict'
import {isFinalRaceLap,showFinalLapNotice} from '../race-final-lap.js'

const sim={settings:{race:true,raceLaps:8},raceLaps:3,lap:2,time:0,started:true,finished:false}
assert.equal(isFinalRaceLap(sim),false)
sim.lap=3
assert.equal(isFinalRaceLap(sim),true)
assert.equal(showFinalLapNotice(sim),true)
sim.time=4
assert.equal(isFinalRaceLap(sim),true)
assert.equal(showFinalLapNotice(sim),false)
sim.finished=true
sim.time=0
assert.equal(isFinalRaceLap(sim),false)
assert.equal(showFinalLapNotice(sim),false)
Object.assign(sim,{finished:false,raceLaps:1,lap:1,started:false})
assert.equal(showFinalLapNotice(sim),false)
sim.started=true
assert.equal(showFinalLapNotice(sim),true)
sim.settings.race=false
assert.equal(isFinalRaceLap(sim),false)
