import assert from 'node:assert/strict'
import {steeringPointHistory} from '../steer-linearity-preview.js'

for(const steer of ['a0','i0']){
  const p={center:.1,steerLow:-.7,steerHigh:.6,steer}
  const history=steeringPointHistory()
  const left=[null,-.33,null,null,null,null],both=[null,-.33,null,null,.29,null]
  assert.equal(history.available(p),false)
  assert.equal(history.apply(p,left),true)
  assert.equal(history.apply(p,left),false)
  assert.equal(history.apply(p,[null,.2,null,null,null,null]),false)
  assert.equal(history.undo(p),true)
  assert.equal('steerPoints' in p,false)
  assert.equal(history.undo(p),false)
  history.apply(p,left);history.apply(p,both)
  assert.equal(history.undo({...p}),false)
  assert.equal(history.undo(p),true);assert.deepEqual(p.steerPoints,left)
  assert.equal(history.undo(p),false)
  history.apply(p,both);history.apply(p,left)
  assert.equal(history.undo(p),true);assert.deepEqual(p.steerPoints,both)
  history.apply(p,null)
  assert.equal('steerPoints' in p,false)
  assert.equal(history.undo(p),true);assert.deepEqual(p.steerPoints,both)
  history.apply(p,Array(6).fill(null));history.reset()
  assert.equal(history.undo(p),false)
  for(const [field,value] of Object.entries({center:.15,steerLow:-.9,steerHigh:.7,steer:'a2'})){
    const q={...p}
    history.apply(q,both);q[field]=value
    assert.equal(history.undo(q),false)
    assert.deepEqual(q.steerPoints,both)
  }
  history.apply(p,both);p.steerPoints[1]=null
  assert.equal(history.undo(p),false,'in-place recapture invalidates saved marks')
  p.steerPoints[1]=-.33;p.steerPoints=p.steerPoints.slice()
  assert.equal(history.undo(p),false,'reloaded arrays belong to a new transaction')
}