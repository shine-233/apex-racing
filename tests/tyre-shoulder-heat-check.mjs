import assert from 'node:assert/strict'
import {test} from 'node:test'
import {advanceShoulderSpread} from '../tyre-shoulder-heat.js'
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
test('equal and opposite thermal gradients preserve mean temperature',()=>{
  for(const rate of [.034,.046,.093,0])for(const input of [-.44,0,.44]){
    const reference=rate>0?8*Math.exp(-rate*12)+input*(1-Math.exp(-rate*12))/rate:8+input*12
    for(const hz of [60,120,240]){
      let spread=8
      for(let step=0;step<hz*12;step++)spread=advanceShoulderSpread(spread,input,rate,1/hz,70)
      near(spread,reference);near((88+spread+88-spread)/2,88)
    }
  }
})
test('high-energy transients remain bounded near ambient and at the tread temperature cap',()=>{
  for(const sign of [-1,1]){
    assert.equal(advanceShoulderSpread(0,sign*340,.035,1,4),sign*4)
    assert.equal(advanceShoulderSpread(4*sign,sign*120,.035,0,4),sign*4)
    near(advanceShoulderSpread(5*sign,0,.1,1,0),0)
    near(advanceShoulderSpread(3*sign,0,.13,30,10),3*sign*Math.exp(-3.9))
  }
})
