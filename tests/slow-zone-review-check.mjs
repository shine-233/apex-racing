import assert from 'node:assert/strict'
import {recordSlowZoneStep,slowZoneReviewData,slowZoneReview} from '../slow-zone-review.js'

function race(zones){
  return {started:true,settings:{race:true},resetSerial:1,path:{track:{length:1000}},
    lap:1,raceLaps:2,clock:0,slowZoneDistance:Object.assign(()=>Infinity,{zones})}
}
function advance(sim,start,end,v0,v1,dt=1,elapsed=dt){
  const clock=sim.clock
  sim.clock+=elapsed;sim.progress=end;sim.speed=v1/3.6
  recordSlowZoneStep(sim,start,dt,v0/3.6,clock)
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,[a,b].join(' vs '))
const sim=race([{start:100,stop:110},{start:110,stop:115}])
assert.equal(slowZoneReview(sim),null)
advance(sim,95,115,60,100)
const before=slowZoneReviewData(sim)
assert.equal(before.total.entries,1)
close(before.total.seconds,.75)
close(before.total.over,.5)
close(before.total.peak,100)
close(before.total.peakAt,115)
recordSlowZoneStep(sim,95,1,60/3.6,0)
advance(sim,115,115,80,80)
advance(sim,115,108,81,80)
assert.deepEqual(slowZoneReviewData(sim),before)
sim.resetSerial++
advance(sim,108,108,80,80)
const restored=slowZoneReviewData(sim)
assert.equal(restored.total.entries,2)
close(restored.total.seconds,1.75)
close(restored.total.over,.5)
before.total.seconds=-7;restored.rows[0].over=16
close(slowZoneReviewData(sim).rows[0].over,.5)
close(slowZoneReviewData(sim).total.seconds,1.75)
sim.clock=0
assert.equal(slowZoneReviewData(sim),null)

const seam=race([{start:0,stop:20,until:Infinity},{start:990,stop:1000}])
advance(seam,990,1010,100,60)
const data=slowZoneReviewData(seam)
assert.equal(data.total.entries,1)
close(data.total.seconds,1)
close(data.rows[0].seconds,.5)
close(data.rows[1].seconds,.5)
close(data.rows[0].over,.5)
close(data.rows[1].over,0)
close(data.rows[0].peakAt,990)
close(data.rows[1].peakAt,0)
seam.lap=2;seam.finished=true
advance(seam,1990,2010,70,90,1,.5)
close(slowZoneReviewData(seam).total.seconds,1.5)
close(slowZoneReviewData(seam).rows[1].peak,80)
assert.equal(slowZoneReviewData(seam).rows.length,2)

const expiry=race([{start:0,stop:40,until:.75}])
advance(expiry,-10,10,90,110)
close(slowZoneReviewData(expiry).total.seconds,.25)
close(slowZoneReviewData(expiry).total.peak,105)
close(slowZoneReviewData(expiry).total.peakAt,5)
advance(expiry,10,30,110,110)
close(slowZoneReviewData(expiry).total.seconds,.25)
expiry.slowZoneDistance=null
advance(expiry,30,45,120,120)
close(slowZoneReviewData(expiry).total.seconds,.25)
expiry.settings.race=false
assert.equal(slowZoneReview(expiry),null)
const disabled=race([{start:0,stop:1000}])
disabled.started=false;advance(disabled,0,20,90,90)
disabled.started=true;advance(disabled,20,30,90,NaN)
advance(disabled,30,1030,90,90)
assert.equal(slowZoneReviewData(disabled),null)

const stopped=race([{start:10,stop:40}])
stopped.lat=12
advance(stopped,20,20,0,0)
close(slowZoneReviewData(stopped).total.peakAt,20)
close(slowZoneReviewData(stopped).total.peak,0)
advance(stopped,20,30,0,84)
close(slowZoneReviewData(stopped).total.peakAt,30)
advance(stopped,30,40,84,84)
close(slowZoneReviewData(stopped).total.peakAt,30)
assert.equal(slowZoneReviewData(stopped).total.entries,1)
