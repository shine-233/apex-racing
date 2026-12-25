import assert from 'node:assert/strict'
import {steeringPlotMarkers} from '../steer-linearity-preview.js'
import {steeringSensor} from '../steering.js'
for(const steer of ['a0','i0']){
  const p={steer,center:.15,steerLow:-.62,steerHigh:.68,wheelTravel:540,steerPoints:[null,-.17,null,.21,.32,null]}
  const raw=value=>steeringSensor(p,steer==='i0'?-value:value)
  const sample=value=>({low:raw(value)-.0001,mean:raw(value),high:raw(value)+.0001})
  for(const target of [-.75,-.5,-.25,.25,.5,.75]){
    const pair={target,left:sample(target-.012),right:sample(target+.012)}
    const paths=steeringPlotMarkers(p,target,pair)
    assert.equal(paths.guide,'M125 '+(58-50*target)+'H'+(target<0?13:237))
    assert.equal(paths.marks.split('M').length,4)
    assert.ok(paths.left.endsWith('l-6 -3.6v7.2Z'))
    assert.ok(paths.right.endsWith('l6 -3.6v7.2Z'))
    assert.ok(parseFloat(paths.left.slice(1))<parseFloat(paths.right.slice(1)))
    assert.equal(steeringPlotMarkers(p,-target,pair).left,'')
    assert.equal(steeringPlotMarkers(p,target,{target,left:pair.left}).right,'')
    assert.equal(steeringPlotMarkers({...p,steer:'-'},target,pair).marks,'')
  }
}