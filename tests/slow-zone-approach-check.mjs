import assert from 'node:assert/strict'
import {slowEntry,slowBrakeDistance} from '../slow-zone-approach.js'
import {trackSignalMessages} from '../track-signal-announcement.js'

const path={track:{length:1000},step:5,get:()=>({curve:.025})}
const zone=metres=>(_progress,advance)=>advance?0:metres
const sim={path,progress:100,clock:0,speed:40,side:0,settings:{race:true},raceLaps:2,slowZoneDistance:zone(150)}
const preview=driver=>trackSignalMessages(driver,'nextSlow')
const urgent=/立即制动/
const dry=slowBrakeDistance(sim)
assert.ok(dry>120&&dry<123)
assert.doesNotMatch(preview(sim).label,urgent)
assert.match(preview({...sim,settings:{wet:true}}).label,urgent)
assert.equal(slowBrakeDistance({...sim,speed:80/3.6}),0)
assert.doesNotMatch(preview({...sim,slowZoneDistance:zone(2),speed:80/3.6}).announcement,urgent)
assert.ok(Math.abs(slowEntry({...sim,side:4})-135)<1e-8)
assert.ok(Math.abs(slowEntry({...sim,side:-4})-165)<1e-8)
assert.match(preview({...sim,side:4}).label,urgent)
assert.doesNotMatch(preview({...sim,side:-4}).label,urgent)
assert.equal(slowEntry({...sim,path:null}),150)
assert.equal(slowEntry({...sim,slowZoneDistance:zone(-1)}),null)
assert.equal(slowEntry({...sim,slowZoneDistance:zone(NaN)}),null)
assert.equal(preview({...sim,progress:1850}).label,'')
assert.equal(preview({...sim,progress:1860}).label,'')
assert.match(preview({...sim,progress:1849}).label,/150 m/)
assert.match(preview({...sim,progress:1860,settings:{race:false}}).label,/150 m/)
assert.equal(preview({...sim,finished:true}).label,'')
assert.equal(preview({...sim,slowZoneDistance:null}).announcement,'')
const close={...sim,slowZoneDistance:zone(38.2)}
const notice=preview(close)
assert.match(notice.label,/39 m/)
assert.match(notice.announcement,urgent)
assert.equal(preview({...close,slowZoneDistance:zone(8)}).announcement,notice.announcement)
const reverse=trackSignalMessages(close,'nextSlow',true)
assert.match(reverse.announcement,/逆向行驶/)
assert.doesNotMatch(reverse.label,/立即制动|[0-9]+ m/)
assert.match(trackSignalMessages(close,'doubleYellow').announcement,/双黄旗.*立即制动/)
assert.match(trackSignalMessages({...close,cautionAt:()=>'fullCourse'},'yellow').label,/全场黄旗.*39 m/)
assert.match(trackSignalMessages({...close,slowZoneDistance:zone(0)},'yellow').announcement,/黄旗.*超速/)
assert.doesNotMatch(trackSignalMessages({...close,slowZoneDistance:zone(0),speed:80/3.6},'yellow').announcement,/超速/)
assert.doesNotMatch(trackSignalMessages({...close,progress:1990},'yellow').label,/慢行区/)
assert.equal(trackSignalMessages(close,'green').label,'绿旗　赛道恢复畅通')
const wheel=Object.freeze({load:3200,capacity:4000,brakeEfficiency:1,hydro:0,temperature:90,wear:0,dirt:0,looseShare:0,pressureLoss:0})
const driver={...sim,wheels:[wheel],setup:{optimum:90},settings:{wear:false}}
assert.equal(slowBrakeDistance(driver),dry)
assert.match(preview({...driver,wheels:[{...wheel,hydro:.4}]}).label,urgent)
assert.match(preview({...driver,wheels:[{...wheel,brakeEfficiency:.7}]}).label,urgent)
const near={...sim,slowZoneDistance:zone(132)}
assert.match(preview(near).announcement,urgent)
near.slowZoneDistance=zone(131);near.speed=39;near.progress++;near.clock++
assert.match(preview(near).announcement,urgent)
assert.doesNotMatch(preview({...near}).announcement,urgent)
near.resetSerial=1
assert.doesNotMatch(preview(near).announcement,urgent)
