import assert from 'node:assert/strict'
import {pedalReturnSession} from '../pedal-return.js'
import {pedalFraction,pedalSensor} from '../pad-linearity.js'

for(const [rest,full] of [[0,1],[.9,.1],[.4,.5],[.5,.4]])for(const target of [.25,.5,.75]){
  const range=Object.freeze({rest,full,points:Object.freeze([.16,.34,.67].map(t=>rest+t*(full-rest)))})
  const session=pedalReturnSession(pedalFraction)
  const sample=(t,spread=.002)=>{
    const a=pedalSensor(t-spread,range),b=pedalSensor(t+spread,range),value=pedalSensor(t,range)
    return {value,mean:value,low:Math.min(a,b),high:Math.max(a,b)}
  }
  let time=0
  function step(t,delta=100,record=false,reading=sample(t)){
    time+=delta
    return session.update('brake',range,target,reading,time,record)
  }
  const hold=(t,count=6)=>{for(let i=0;i<count;i++)step(t)}
  step(target-.21);hold(target-.01,4)
  assert.equal(step(target-.01,100,true).saved,undefined)
  assert.equal(step(target-.01,100,true).saved,true)
  assert.match(session.summary(),/已记录踩下/)
  assert.equal(step(target-.01,100,true).saved,undefined)
  step(target+.2);hold(target+.01)
  assert.equal(step(target+.01,100,true).saved,true)
  assert.match(session.summary(),/2.00%.*未重叠/)
  const saved=session.summary()
  step(target+.2);hold(target);step(target,251,true)
  assert.equal(session.summary(),saved)
  step(target-.2);step(target-.02);step(target-.055);hold(target)
  assert.equal(step(target,100,true).saved,undefined,'reversal invalidates approach')
  step(target+.2);hold(target-.01)
  assert.equal(step(target-.01,100,true,sample(target-.01,.018)).saved,undefined)
  assert.equal(session.summary(),saved)
  step(target-.01,100,true);assert.match(session.summary(),/0.00%.*范围重叠/)
  session.update('brake',{...range},target,sample(target),time+50,true)
  assert.equal(session.summary(),'')
  step(target+.18);hold(target);step(target,100,true)
  session.update('hand',range,target,sample(target),time+50,true)
  assert.equal(session.summary(),'')
  step(target-.2);hold(target);session.disarm()
  assert.equal(step(target,100,true).saved,undefined)
}