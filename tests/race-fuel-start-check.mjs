import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cars} from '../catalog.js'
import {Drive} from '../drive.js'
import {startingFuelOptions,startingPercent,startingFuelLabel,startingFuelChoices} from '../race-fuel-start.js'

const car={brand:'Mazda',name:'MX-5',cyl:4,mass:1000}
const preset={race:true,fuelSimulation:true,startFuelPercent:25}
test('A missing or invalid grid selection starts full',()=>{
  for(const value of [null,false,undefined,0,1,3,99,101,'',{},[25],NaN,Infinity,'25%'])assert.equal(startingPercent(value),100)
  for(const value of [5,25,' 25 ',90,100])assert.equal(startingPercent(value),Number(value))
})
test('Starting quantities are calculated from the current simulated tank',()=>{
  const choice=(car,setup)=>startingFuelChoices(car,setup).find(item=>item.percent===25).label
  assert.equal(choice(car,preset),'25% · 11.25 L')
  assert.equal(choice({...car,brand:'Ferrari',name:'458 Italia'},preset),'25% · 21.5 L')
  assert.equal(choice(car,{...preset,fuelOptions:{capacity:40}}),'25% · 10.0 L')
  assert.equal(startingFuelLabel(car,preset),'燃油消耗开 · 发车油量 25%')
  assert.equal(startingFuelLabel(car,{...preset,race:false}),'燃油消耗开')
})
test('Only the player in a fuel-enabled race uses the garage setting',()=>{
  assert.equal(startingFuelOptions(car,preset).initial,.25)
  assert.equal(startingFuelOptions(car,{...preset,race:false}),undefined)
  assert.equal(startingFuelOptions(car,{...preset,fuelSimulation:false}),undefined)
  assert.equal(startingFuelOptions({...car,cyl:0},preset),undefined)
  const fuelOptions=Object.freeze({initial:0,capacity:45})
  assert.equal(startingFuelOptions(car,{...preset,fuelOptions}),fuelOptions)
  const capacity=Object.freeze({capacity:42})
  assert.deepEqual(startingFuelOptions(car,{...preset,fuelOptions:capacity}),{capacity:42,initial:.25})
})
test('A new race applies a changed percentage. A reset preserves the remaining fuel',()=>{
  const count=64,step=3
  const points=Array.from({length:count},(_,i)=>({x:0,y:0,z:-i*step,rx:1,rz:0,yaw:0,curve:0,bank:0,grade:0,width:120}))
  const path={count,step,points,track:{id:'IT',length:count*step,width:120},get(i){return points[(i%count+count)%count]}}
  const selected=cars.find(item=>item.cyl>0)
  const settings={...preset,rivalsCount:1}
  const sim=new Drive(path,selected,settings)
  assert.equal(sim.fuel.litres,sim.fuel.capacity*.25)
  assert.equal(sim.rivals[0].fuel.litres,sim.rivals[0].fuel.capacity)
  settings.startFuelPercent=50
  sim.fuel.litres=2
  sim.reset()
  assert.equal(sim.fuel.litres,2)
  const next=new Drive(path,selected,settings)
  assert.equal(next.fuel.litres,next.fuel.capacity*.5)
  const trial=new Drive(path,selected,{...settings,race:false})
  assert.equal(trial.fuel.litres,trial.fuel.capacity)
})
