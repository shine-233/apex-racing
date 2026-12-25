import assert from 'node:assert/strict'
import {steeringPointProposal,steeringPlotPoint,steeringPlotPath} from '../steer-linearity-preview.js'
for(const reversed of [false,true]){
  const p={steer:reversed?'i0':'a0',center:.2,steerLow:-.6,steerHigh:.6}
  const stable={low:.3,high:.3}
  const next=steeringPointProposal(p,4,.3,.3,stable)
  assert.equal(p.steerPoints,undefined)
  assert.deepEqual(next.knots,[null,null,null,null,.3,null])
  assert.equal(steeringPlotPath(p),'M13.00 108.00L125.00 58.00L237.00 8.00')
  const path=steeringPlotPath(next.proposed)
  assert.equal(path,reversed?'M13.00 108.00L97.00 83.00L125.00 58.00L237.00 8.00':'M13.00 108.00L125.00 58.00L153.00 33.00L237.00 8.00')
  assert.deepEqual(steeringPlotPoint(p,reversed?1:-1),[13,108])
  assert.deepEqual(steeringPlotPoint(p,reversed?-1:1),[237,8])
  assert.match(steeringPointProposal(p,1,.3,.3,stable).error,/当前方向/)
  assert.match(steeringPointProposal(p,4,.3,null,stable).error,/半秒/)
  assert.match(steeringPointProposal(p,4,.3,.3,{low:.29,high:.3}).error,/波动/)
  assert.match(steeringPointProposal(next.proposed,3,.32,.32,{low:.32,high:.32}).error,/间距/)
  const left=steeringPointProposal(next.proposed,1,-.4,-.4,{low:-.4,high:-.4})
  assert.deepEqual(next.proposed.steerPoints,[null,null,null,null,.3,null])
  assert.match(steeringPlotPath(left.proposed),reversed?/209.00 33.00/:/41.00 83.00/)
}
