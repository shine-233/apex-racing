import assert from 'node:assert/strict'
import {pedalPointProposal,pedalFraction} from '../pad-linearity.js'

for(const [rest,full] of [[0,1],[1,0],[.4,.5],[.6,.5]]){
  const range={rest,full}
  const raw=t=>rest+(full-rest)*t
  const held=(t,span)=>({mean:raw(t),value:raw(t),low:raw(t)-Math.abs(full-rest)*span,high:raw(t)+Math.abs(full-rest)*span})
  const nominal=pedalPointProposal(range,1,held(.5,.0125))
  assert.ok(Math.abs(nominal.spread-.025)<1e-8,'accept the exact limit')
  const noisy=pedalPointProposal(range,1,held(.1,.006))
  assert.match(noisy.error,/波动/)
  const valid=pedalPointProposal(range,1,held(.1,.002))
  assert.ok(valid.proposed)
  assert.ok(Math.abs(pedalFraction(raw(.1),valid.proposed)-.5)<1e-8)
  assert.equal(range.points,undefined)
  assert.match(pedalPointProposal(valid.proposed,1,held(.1,.002)).error,/相同/)
  assert.match(pedalPointProposal(valid.proposed,0,held(.12,.002)).error,/顺序/)
  assert.match(pedalPointProposal(range,1,{...held(.1,.002),value:raw(.093)}).error,/波动/)
  for(const wrong of [{mean:null},{low:NaN},{high:Infinity},{low:.8,high:.6}]){
    assert.match(pedalPointProposal(range,1,{...held(.35,.003),...wrong}).error,/稳定/)
  }
  for(const position of [-1,.1,3,NaN])assert.equal(pedalPointProposal(range,position,held(.5,0)).proposed,undefined)
}