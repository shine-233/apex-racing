import assert from 'node:assert/strict'
import {advanceDryingCycle,dryingCycleOverlap} from './brake-drying-step.js'

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,actual+' != '+expected)
near(dryingCycleOverlap(13.6,1,14,.6),.4)
near(dryingCycleOverlap(0,14,14,.6),.6)
near(dryingCycleOverlap(13.8,29,14,.6),1.4)
near(dryingCycleOverlap(13.8,13.9,14,.6),.5)
near(dryingCycleOverlap(13.8,27.9,14,.6),1.1)
near(dryingCycleOverlap(.5,.7,1,1),.7)
for(const [period,duration] of [[14,.6],[12,.5]]){
  const start=period-.1,dt=period*2-.15
  const split=dryingCycleOverlap(start,.1,period,duration)+dryingCycleOverlap(0,dt-.1,period,duration)
  near(dryingCycleOverlap(start,dt,period,duration),split)
}
near(dryingCycleOverlap(-.2,.4,14,.6),.2)
near(dryingCycleOverlap(2,0,14,.6),0)
near(advanceDryingCycle(13.8,29,14),0.8)
near(advanceDryingCycle(13.8,-1,14),0)
assert.equal(advanceDryingCycle(13.8,0,14),0)
console.log('fixed-step brake drying cycle helpers passed')
