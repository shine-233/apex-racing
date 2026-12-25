import assert from 'node:assert/strict'
import {steeringReturnSample,steeringReturnSummary,steeringSensor} from '../steering.js'
for(const steer of ['a0','i0']){
  const p={steer,center:.15,steerLow:-.62,steerHigh:.68,wheelTravel:540,steerPoints:[null,-.17,null,.21,.32,null]}
  const sign=steer[0]==='i'?-1:1
  const raw=s=>steeringSensor(p,sign*s)
  const point=(position,spread=0)=>{
    const a=raw(position-.5*spread),b=raw(position+.5*spread)
    return {low:Math.min(a,b),mean:raw(position),high:Math.max(a,b)}
  }
  for(const target of [-.75,-.5,-.25,0,.25,.5,.75]){
    const left=point(target-.011,.006),right=point(target+.01,.008)
    const report=steeringReturnSummary(p,{target,left,right})
    assert.deepEqual(report.left,steeringReturnSample(p,target,left))
    assert.deepEqual(report.right,steeringReturnSample(p,target,right))
    assert.ok(Math.abs(report.difference-.021)<1e-8)
    assert.ok(Math.abs(report.degrees-5.67)<1e-8)
    assert.equal(report.overlap,false)
    assert.equal(steeringReturnSummary(p,report).difference,report.difference)
    assert.equal(steeringReturnSample(p,target,point(target+.097,.016)),null)
    assert.equal(steeringReturnSample(p,target,point(target,.038)),null)
    assert.equal(steeringReturnSummary(p,{target,left,right:point(target+.11)}),null)
  }
  const unchanged=point(.25)
  assert.equal(steeringReturnSample({...p,steer:'-'},.25,unchanged),null)
  assert.equal(steeringReturnSample(p,.1,unchanged),null)
  assert.equal(steeringReturnSample(p,.25,{...unchanged,mean:NaN}),null)
}