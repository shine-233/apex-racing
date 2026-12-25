import assert from 'node:assert/strict'
import {drsAllowed} from '../aero.js'

function fixtures(race=true){
  const zone={start:100,end:240,sensor:100,drivers:new Map()}
  const sim={settings:{race},path:{track:{id:'IT',length:1000}},drsZones:[zone],player:{},clock:0}
  const front={},rear={}
  function sample(driver,time,progress){sim.clock=time;return drsAllowed(sim,driver,progress)}
  return {sample,zone,front,rear}
}

{
  const {sample,front,rear}=fixtures()
  assert.equal(sample(front,0,1099),false)
  assert.equal(sample(front,.02,1101),false)
  assert.equal(sample(rear,.4,1099),false)
  assert.equal(sample(rear,.42,1101),true,'the following car crosses within one second')
  assert.equal(sample(rear,.44,1099),false)
  assert.equal(sample(rear,.46,1101),false,'backing across the line consumes the crossing')
}
{
  const {sample,front,rear}=fixtures()
  sample(front,0,1099)
  sample(front,.02,1101)
  sample(rear,.4,1050)
  assert.equal(sample(rear,.42,1110),false,'a position jump cannot earn eligibility')
  assert.equal(sample(rear,.44,1111),false)
}
{
  const {sample,front,rear}=fixtures()
  sample(front,0,1099)
  sample(front,.02,1101)
  sample(rear,.4,2099)
  assert.equal(sample(rear,.42,2101),true,'cars on different laps can still follow within one second')
}
{
  const {sample,front,rear}=fixtures()
  sample(front,0,1099)
  sample(front,.02,1101)
  front.finished=true
  sample(rear,.4,1099)
  assert.equal(sample(rear,.42,1101),false,'a finished car cannot supply eligibility')
}
{
  const {sample,front}=fixtures(false)
  assert.equal(sample(front,0,99),false)
  assert.equal(sample(front,0,100),true,'time trial availability follows the activation area alone')
  assert.equal(sample(front,0,240),false)
}

{
  const {sample,front,rear,zone}=fixtures()
  sample(front,0,1099)
  sample(front,.02,1101)
  sample(rear,.4,1099)
  assert.equal(sample(rear,.42,1101),true)
  assert.equal(sample(rear,.44,1100.97),true,'minor projection jitter is tolerated')
  assert.equal(sample(rear,.46,1100.94),false,'several small reverse steps invalidate eligibility')
  assert.equal(zone.drivers.get(rear).pass,-Infinity)
  assert.equal(sample(rear,.48,1101.2),false,'moving forward does not restore the consumed crossing')
}
