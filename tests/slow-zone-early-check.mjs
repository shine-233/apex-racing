import assert from 'node:assert/strict'
import {earlySlowEntry} from '../slow-zone-approach.js'
import {sampleSlowZoneCue,slowZoneCue,takeSlowZoneCue} from '../slow-zone-haptic.js'
import {trackSignalMessages} from '../track-signal-announcement.js'

const length=13626,zone={start:1800,stop:3050,until:20}
const slowZoneDistance=Object.assign((progress,advance)=>{
  const metres=(zone.start-progress%length+length)%length
  return advance?Math.max(0,metres-300):metres
},{zones:[zone]})
const sim={started:true,path:{track:{length}},clock:10,speed:80,progress:1200,slowZoneDistance,settings:{race:true},raceLaps:2}
const urgent=/立即制动/
assert.equal(earlySlowEntry(sim),600)
assert.match(trackSignalMessages(sim,'').label,/600 m.*立即制动/)
assert.equal(slowZoneCue(sim),'慢行区制动提示')
assert.match(trackSignalMessages(sim,'doubleYellow').label,/双黄旗.*立即制动/)
assert.equal(trackSignalMessages(sim,'',true).announcement,'逆向行驶　请安全掉头')
assert.doesNotMatch(trackSignalMessages({...sim,speed:50},'').label,urgent)
assert.match(trackSignalMessages({...sim,speed:72,settings:{wet:true}},'').label,urgent)
for(const signal of ['green','blue','chequered']){
  assert.doesNotMatch(trackSignalMessages(sim,signal).label,urgent)
  assert.equal(slowZoneCue({...sim,trackSignal:signal}),'')
}
const state={}
sampleSlowZoneCue(sim,state,0)
assert.equal(takeSlowZoneCue(state,16,.8).source,'慢行区制动提示')
sampleSlowZoneCue({...sim,progress:1600},state,600)
assert.equal(takeSlowZoneCue(state,620,.8),null)
zone.until=17.5
assert.equal(earlySlowEntry(sim),null)
assert.equal(slowZoneCue(sim),'')
assert.equal(trackSignalMessages(sim,'').label,'')
zone.until=25;zone.start=50
assert.equal(earlySlowEntry({...sim,progress:length-400}),450)
assert.equal(earlySlowEntry({...sim,progress:2*length-400}),null)
assert.equal(earlySlowEntry({...sim,progress:length-1500}),null)
for(const override of [{finished:true},{started:false},{reversing:true},{gridHeld:true},{wrongWay:{active:true}},{slowZoneDistance:null},{speed:80/3.6}])assert.equal(earlySlowEntry({...sim,progress:length-400,...override}),null)
