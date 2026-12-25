import assert from 'node:assert/strict'
import {slowZoneExit} from '../slow-zone-approach.js'
import {trackSignalMessages} from '../track-signal-announcement.js'
import {cautionLabel} from '../dashboard.js'

const zones=[{start:0,stop:150},{start:150,stop:310},{start:850,stop:1000}]
const distance=Object.assign(()=>0,{zones})
const sim={path:{track:{length:1000}},speed:20,progress:900,settings:{race:true},lap:1,raceLaps:2,slowZoneDistance:distance,trackSignal:'slow80'}
const limit=driver=>trackSignalMessages(driver,'slow80')
assert.equal(slowZoneExit(sim),410)
assert.equal(cautionLabel(sim,''),'LIMIT 80 · FOR 410 m')
assert.match(limit(sim).label,/剩余 410 m/)
assert.equal(limit(sim).announcement,limit({...sim,progress:1000}).announcement)
assert.equal(slowZoneExit({...sim,progress:1150}),160)
assert.equal(slowZoneExit({...sim,progress:1310}),null)
assert.equal(slowZoneExit({...sim,progress:-10}),320)
assert.equal(slowZoneExit({...sim,path:null}),null)
assert.equal(slowZoneExit({...sim,slowZoneDistance:null}),null)
assert.equal(limit({...sim,slowZoneDistance:null}).label,'')
assert.match(limit({...sim,progress:1308.4}).label,/剩余 2 m/)
assert.doesNotMatch(limit({...sim,speed:25}).label,/剩余/)
assert.doesNotMatch(trackSignalMessages(sim,'slow80',true).label,/剩余/)
const last={...sim,progress:1900,lap:2}
assert.equal(slowZoneExit(last),'finish')
assert.match(limit(last).label,/限速至终点/)
assert.equal(cautionLabel(last,''),'LIMIT 80 · TO FINISH')
zones.splice(2,0,{start:310,stop:850})
assert.equal(slowZoneExit(sim),'lap')
assert.match(limit(sim).label,/全圈限速/)
assert.equal(cautionLabel(sim,''),'LIMIT 80 · FULL LAP')
assert.equal(slowZoneExit(last),'finish')
zones.splice(0,1)
assert.equal(slowZoneExit(sim),100)
assert.equal(slowZoneExit(last),'finish')
assert.equal(limit({...sim,finished:true}).label,'')
