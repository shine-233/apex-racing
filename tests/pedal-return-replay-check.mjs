import assert from 'node:assert/strict'
import {replayReport} from '../pad-report-replay.mjs'
const point=mean=>({low:mean-.0005,high:mean+.0005,mean})
const pedal={status:'ready',rest:0,full:1,dead:0,expo:1}
const brake={...pedal,rest:.95,full:.55}
const record={source:'primary',field:'brake',target:.5,press:point(.754),release:point(.746),difference:-2,private:'unused'}
const report={format:'apex6-pad-diagnostics',version:1,bindings:{brake:'b0',throttle:'b1'},inputs:{brake,throttle:pedal},
  trace:{offsetMs:[-100,-80,-60,-40,-20,0],raw:{brake:Array(6).fill(.95),throttle:Array(6).fill(0)},output:{brake:Array(6).fill(0),throttle:Array(6).fill(0)}},pedalReturn:record}
const values={brake:Array(6).fill(0),throttle:Array(6).fill(0)}
const pedals={bindings:{brake:'b0',throttle:'b1'},inputs:{brake:pedal,throttle:pedal},raw:values,output:values}
for(const source of [report,{...report,pedals}]){
  const out=await replayReport(source,{advice:true})
  assert.equal(out.pedalReturn.source,'primary')
  assert.ok(Math.abs(out.pedalReturn.difference-.02)<1e-8)
  assert.equal(out.pedalReturn.private,undefined)
  assert.match(out.advice.join(' '),/主设备刹车.*2.00%/)
}
for(const pedalReturn of [null,undefined,{...record,source:'paired'},{...record,field:'steer'},{...record,press:null}]){
  const out=await replayReport({...report,pedals,pedalReturn})
  assert.equal(out.pedalReturn,undefined)
}