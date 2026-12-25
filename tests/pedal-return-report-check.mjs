import assert from 'node:assert/strict'
import {pedalReturnSummary,pedalSensor} from '../pad-linearity.js'
import {describePedalReturn} from '../pedal-return.js'
for(const field of ['throttle','brake','hand'])for(const [rest,full] of [[.9,.1],[.3,.4],[.2,.8]]){
  const range={rest,full,points:[.17,.47,.73].map(u=>rest+(full-rest)*u)}
  const profile={[field+'Range']:range}
  for(const target of [.25,.5,.75]){
    const mark=v=>{const mean=pedalSensor(v,range);return {low:mean-.0001,mean,high:mean+.0001}}
    const captured={field,target,press:mark(target-.011),release:mark(target+.009)}
    const summary=pedalReturnSummary(profile,captured)
    assert.equal(summary.overlap,false)
    assert.ok(Math.abs(summary.difference-.02)<1e-9)
    assert.match(describePedalReturn(summary),/2.00%/)
    const serialized=JSON.parse(JSON.stringify(summary))
    serialized.overlap=true;serialized.difference=8;serialized.press.position=.99
    assert.deepEqual(pedalReturnSummary(profile,serialized),summary)
    for(const press of [null,{},mark(target+.11),{low:.5,mean:.1,high:.53},{low:.44,mean:.45,high:.5}])assert.equal(pedalReturnSummary(profile,{...captured,press}),null)
    assert.equal(pedalReturnSummary({},captured),null)
    assert.equal(pedalReturnSummary(profile,{...captured,field:'steer'}),null)
    assert.equal(pedalReturnSummary(profile,{...captured,target:.4}),null)
  }
}