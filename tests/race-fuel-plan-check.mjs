import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rememberFuelLap,fuelPlan,planText} from '../race-fuel-plan.js'
import {observeRaceFuel} from '../race-fuel-range.js'

test('Use up to three recent completed laps. Recompute when race length changes',()=>{
  const settings={race:true,raceLaps:2,fuelSimulation:true,wet:false}
  const car={id:301,cyl:4},track={id:'test-301',length:1600}
  const sim={settings,car,path:{track},fuel:{litres:45}}
  assert.equal(fuelPlan(car,track,settings,45),undefined)
  for(const used of [6,2,4,3])rememberFuelLap(sim,used)
  const plan=fuelPlan(car,track,settings,45)
  assert.equal(plan.perLap,3)
  assert.equal(plan.samples,3)
  assert.equal(plan.demand,6)
  assert.equal(plan.percent,15)
  assert.match(planText(plan,5),/预计缺 1.00 L/)
  assert.match(planText(plan,6.1),/预留/)
  assert.doesNotMatch(planText(plan,7),/预计缺|不足/)
  assert.equal(fuelPlan(car,track,{...settings,raceLaps:10},45).percent,75)
  assert.equal(fuelPlan(car,track,{...settings,raceLaps:15},45).percent,null)
  assert.equal(fuelPlan(car,track,{...settings,raceLaps:1},64).percent,10)
  assert.equal(fuelPlan(car,track,{...settings,wet:true},45),undefined)
  assert.equal(fuelPlan(car,track,{...settings,raceWind:'gust'},45),undefined)
  assert.equal(fuelPlan(car,track,{...settings,raceWind:'calm'},45).samples,3)
  sim.lastValid=false;rememberFuelLap(sim,12)
  assert.equal(fuelPlan(car,track,settings,45).perLap,3)
  assert.equal(fuelPlan(car,track,{...settings,race:false},45),undefined)
  assert.equal(fuelPlan(car,{...track,recordId:'short'},settings,45),undefined)
  assert.equal(fuelPlan(car,{...track,length:1601},settings,45),undefined)
  assert.equal(fuelPlan({...car,id:302},track,settings,45),undefined)
})

test('A crossed timing line contributes once. Empty-tank laps do not enter the plan',()=>{
  const settings={race:true,raceLaps:2,fuelSimulation:true,wet:false}
  const car={id:303,cyl:4},track={id:'test-303',length:1600}
  const sim={settings,car,path:{track},started:true,clock:0,progress:0,fuel:{enabled:true,litres:4,used:0,capacity:45}}
  observeRaceFuel(sim)
  sim.clock=32;sim.progress=1600;sim.fuel.used=3;sim.fuel.litres=1
  observeRaceFuel(sim);observeRaceFuel(sim)
  sim.clock=72;sim.progress=3200;sim.fuel.used=4;sim.fuel.litres=0;sim.fuel.stalled=true
  observeRaceFuel(sim)
  const plan=fuelPlan(car,track,settings,45)
  assert.equal(plan.samples,1)
  assert.equal(plan.perLap,3)
})
