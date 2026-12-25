import assert from 'node:assert/strict'
import {wheelTreadReview} from '../wheel-telemetry.js'

function review(wheel,settings={wear:true},sim={settings}){
  const urgent=[],readings=[]
  wheelTreadReview(sim,settings,wheel,urgent,readings)
  return {urgent,readings}
}

assert.deepEqual(review({wear:.7499,flatSpot:.025}),{urgent:[],readings:[]})
assert.deepEqual(review({wear:.75,flatSpot:.026}),{
  urgent:[],readings:['胎面磨耗偏高 75.0%','轮胎平斑 3%（仪表平斑指数）']
})
assert.deepEqual(review({wear:.99999}),{urgent:[],readings:['胎面磨耗偏高 99.9%']})
assert.deepEqual(review({wear:1,flatSpot:.37}),{
  urgent:['胎面磨耗达到模拟上限 100%'],readings:['轮胎平斑 37%（仪表平斑指数）']
})
assert.deepEqual(review({wear:1,flatSpot:.37},{wear:false}),{urgent:[],readings:[]})
assert.deepEqual(review({wear:1,flatSpot:.37},{wear:true},{settings:{wear:false}}),{urgent:[],readings:[]})
assert.deepEqual(review({wear:NaN,flatSpot:Infinity}),{urgent:[],readings:[]})
