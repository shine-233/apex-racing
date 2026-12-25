import assert from 'node:assert/strict'
import {cautionLabel} from './dashboard.js'
import {displayedTrackSignal} from './race-caution.js'
import {measuredSlowSector} from './slow-zone-feed.js'
import {slowZoneExit,slowSectorExpired,slowBrakeDistance} from './slow-zone-approach.js'
import {sampleSlowZoneCue,takeSlowZoneCue,slowZoneCue} from './slow-zone-haptic.js'
import {trackSignalMessages} from './track-signal-announcement.js'

const first={start:0,stop:120,until:10},second={start:120,stop:400,until:12}
const feed=Object.assign((pos,advance)=>advance?0:Math.max(0,-pos),{zones:[first,second]})
const sim={path:{track:{length:1000}},started:true,settings:{race:true},raceLaps:2,lap:1,
  speed:30,progress:20,slowZoneDistance:feed,clock:9.99}
const state={}
assert.equal(slowZoneExit(sim),380)
sampleSlowZoneCue(sim,state,0)
assert.equal(state.slowNotice,'慢行区超速')
sim.clock=10
assert.equal(slowSectorExpired(sim),true)
assert.equal(measuredSlowSector(sim),false)
assert.equal(cautionLabel({...sim,trackSignal:'slow80'},''),'')
assert.equal(displayedTrackSignal(sim,'slow80'),'')
assert.equal(slowZoneExit(sim),null)
assert.equal(trackSignalMessages(sim,'slow80').announcement,'')
assert.doesNotMatch(trackSignalMessages(sim,'doubleYellow').label,/慢行/)
assert.match(trackSignalMessages(sim,'doubleYellow').label,/双黄旗/)
sampleSlowZoneCue(sim,state,10)
assert.equal(takeSlowZoneCue(state,20,1),null)
assert.equal(state.slowNotice,'')
sim.progress=-10
assert.equal(cautionLabel({...sim,trackSignal:'nextSlow'},''),'')
assert.equal(displayedTrackSignal(sim,'nextSlow'),'')
assert.equal(trackSignalMessages(sim,'nextSlow').label,'')
assert.equal(slowZoneCue(sim),'')
sim.progress=120
assert.equal(measuredSlowSector(sim),true)
assert.equal(cautionLabel({...sim,trackSignal:'slow80'},''),'OVER 80 · FOR 280 m')
assert.equal(slowSectorExpired(sim),false)
sampleSlowZoneCue(sim,state,30)
assert.equal(takeSlowZoneCue(state,31,1).source,'慢行区超速')
first.until=Infinity;second.until=10;sim.progress=20
assert.equal(slowZoneExit(sim),100)
delete first.until
assert.equal(slowSectorExpired(sim),false)
for(const speed of [NaN,Infinity,-Infinity]){
  assert.equal(slowZoneCue({...sim,speed}),'')
  assert.equal(slowBrakeDistance({...sim,speed}),0)
}
feed.zones.length=0
assert.equal(trackSignalMessages(sim,'slow80').label,'')
assert.equal(slowZoneCue(sim),'')
