import assert from 'node:assert/strict'
import {advanceEnergyTemperature} from './energy-thermal-step.js'

const near=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<=tolerance,
  actual+' differs from '+expected)
for(const frequency of [60,120,240]){
  const dt=1/frequency
  let value=39
  for(let i=0;i<frequency;i++)value=advanceEnergyTemperature(value,4200,285+32*3.9,620,33700,dt,.17)
  let reference=39
  for(let i=0;i<frequency*240;i++){
    const step=1/(frequency*240),conductance=.17*(285+32*3.9+620*Math.min(1,Math.max(0,(reference-40)/5)))
    const interval=conductance*step/33700,response=-Math.expm1(-interval)
    reference+=(26+4200/conductance-reference)*response
  }
  near(value,reference,1e-8)
}
near(advanceEnergyTemperature(39,0,285,620,33700,0),39)
near(advanceEnergyTemperature(39,0,285,620,33700,-1),39)
assert(Number.isFinite(advanceEnergyTemperature(NaN,4200,285,620,33700,1,.17)))
console.log('fixed-step energy thermal helper passed')
