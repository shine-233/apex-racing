import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cars} from '../catalog.js'
import {Drive} from '../drive.js'
import {powertrain} from '../tyres.js'
import {advanceRaceFuel,burnRaceFuel,createRaceFuel,fuelPowerScale,refuelRaceFuel} from '../race-fuel.js'

const car={cyl:6,hp:400,mass:1500}

test('Fuel tracking is opt-in and does not alter electric-only cars',()=>{
  assert.equal(createRaceFuel(car,false),null)
  assert.equal(createRaceFuel({...car,cyl:0},true),null)
  assert.equal(fuelPowerScale(null),1)
})

test('Fuel use follows engine load and remains fixed-step consistent',()=>{
  const coarse=createRaceFuel(car,true,{capacity:60})
  assert.equal(advanceRaceFuel(coarse,car,2,0,0.8).used,0.00036)
  const sixty=createRaceFuel(car,true,{capacity:60})
  const oneTwenty=createRaceFuel(car,true,{capacity:60})
  const twoForty=createRaceFuel(car,true,{capacity:60})
  for(let step=0;step<60;step++)advanceRaceFuel(sixty,car,1/60,0.72,0.84)
  for(let step=0;step<120;step++)advanceRaceFuel(oneTwenty,car,1/120,0.72,0.84)
  for(let step=0;step<240;step++)advanceRaceFuel(twoForty,car,1/240,0.72,0.84)
  assert.ok(Math.abs(sixty.used-oneTwenty.used)<1e-12)
  assert.ok(Math.abs(oneTwenty.used-twoForty.used)<1e-12)
  assert.ok(oneTwenty.used>coarse.used)
  assert.equal(fuelPowerScale(oneTwenty),1)
})

test('The tank tapers power at reserve, empties cleanly and supports refuelling',()=>{
  const fuel=createRaceFuel(car,true,{capacity:1,initial:0.0005})
  assert.ok(fuelPowerScale(fuel)>0&&fuelPowerScale(fuel)<1)
  const burnt=advanceRaceFuel(fuel,car,20,1,1)
  assert.equal(burnt.starved,true)
  assert.equal(fuel.litres,0)
  assert.equal(fuelPowerScale(fuel),0)
  assert.equal(refuelRaceFuel(fuel,4),1)
  assert.equal(fuel.stalled,false)
  assert.equal(fuelPowerScale(fuel),1)
  assert.equal(refuelRaceFuel(fuel,1),0)
})

test('Combustion output stops for the part of the step after fuel runs out',()=>{
  const fuel=()=>createRaceFuel(car,true,{capacity:1,initial:0.0005})
  const coarse=advanceRaceFuel(fuel(),car,1,1,1)
  const expected=(coarse.powerScaleBefore+0.18)*0.5*(coarse.used/coarse.requestedRate)
  assert.equal(coarse.starved,true)
  assert.ok(expected>0&&expected<0.1)
  assert.ok(Math.abs(coarse.powerScale-expected)<1e-12)
  for(const steps of [60,120,240]){
    const tank=fuel(),dt=1/steps
    let delivered=0
    for(let step=0;step<steps;step++)delivered+=advanceRaceFuel(tank,car,dt,1,1).powerScale*dt
    assert.ok(Math.abs(delivered-coarse.powerScale)<1e-12)
  }
  const engineShare=0.6,sim={fuel:fuel(),car,energy:{engineShare},rev:1}
  const engine=advanceRaceFuel(fuel(),car,1,1,1,engineShare)
  const output=burnRaceFuel(sim,1,1,100)
  assert.ok(output>40&&output<45)
  assert.ok(Math.abs(output-(40+engine.powerScale*60))<1e-12)
  assert.equal(burnRaceFuel(sim,1,1,100),40)
})

test('Fuel starvation limits only the combustion part of hybrid and reverse output',()=>{
  const empty=createRaceFuel(car,true,{capacity:1,initial:0})
  assert.equal(empty.stalled,true)
  assert.equal(burnRaceFuel({fuel:empty,car,energy:null,rev:0.9},1/120,1,80),0)
  const hybrid={fuel:empty,car,energy:{share:0.5,engineShare:0.6},rev:0.9}
  assert.equal(burnRaceFuel(hybrid,1/120,1,100),40)
  hybrid.energy.engineShare=0
  assert.equal(burnRaceFuel(hybrid,1/120,1,100),100)
  hybrid.energy.engineShare=1
  assert.equal(burnRaceFuel(hybrid,1/120,1,-30,true),-0)
  assert.equal(refuelRaceFuel(empty,0.5),0.5)
})

test('The last positive fuel stays usable across step boundaries',()=>{
  const dt=1/120
  const settings={capacity:1}
  const rate=advanceRaceFuel(createRaceFuel(car,true,settings),car,dt,1,1).requestedRate
  const fine=createRaceFuel(car,true,{...settings,initial:rate*dt+5e-10})
  const coarse=createRaceFuel(car,true,{...settings,initial:fine.litres})
  const first=advanceRaceFuel(fine,car,dt,1,1)
  assert.ok(fine.litres>0&&fine.litres<1e-9)
  assert.equal(first.starved,false)
  assert.ok(first.powerScaleAfter>0)
  const second=advanceRaceFuel(fine,car,dt,1,1)
  const whole=advanceRaceFuel(coarse,car,2*dt,1,1)
  assert.equal(second.starved,true)
  assert.ok(second.powerScale>0)
  assert.ok(Math.abs((first.powerScale+second.powerScale)/2-whole.powerScale)<1e-12)
  assert.equal(refuelRaceFuel(fine,5e-10),5e-10)
  const refilled=advanceRaceFuel(fine,car,dt,1,1)
  assert.ok(refilled.powerScale>0)
  assert.equal(refilled.starved,true)
})

test('Drive keeps configured starting fuel through grid setup and reset',()=>{
  const count=64,step=3
  const points=Array.from({length:count},(_,index)=>({x:0,y:0,z:-index*step,rx:1,rz:0,yaw:0,curve:0,bank:0,grade:0,width:120}))
  const path={count,step,points,track:{id:'IT',length:count*step,width:120},get(index){return points[(index%count+count)%count]}}
  const car=cars.find(candidate=>candidate.cyl>0)
  const sim=new Drive(path,car,{race:true,rivalsCount:1,fuelSimulation:true,fuelOptions:{capacity:50,initial:0.25}})
  assert.equal(sim.fuel.litres,12.5)
  assert.equal(sim.rivals[0].fuel.litres,12.5)
  assert.notEqual(sim.fuel,sim.rivals[0].fuel)
  sim.fuel.litres=4
  sim.fuel.used=8.5
  sim.reset(true)
  assert.equal(sim.fuel.litres,4)
  assert.equal(sim.fuel.used,8.5)
  sim.holdGrid(1/60,{throttle:0,steer:0})
  assert.ok(sim.fuel.used>8.5)
  const starved=new Drive(path,car,{fuelSimulation:true,fuelOptions:{capacity:50,initial:0}})
  Object.assign(starved,{speed:10,rev:0.8,gear:3})
  assert.equal(starved.fuel.litres,0)
  assert.equal(starved.fuel.stalled,true)
  assert.equal(powertrain(starved,1/60,1,false),0)
  const heldRev=starved.rev
  starved.holdGrid(1/60,{throttle:1})
  assert.ok(starved.rev<heldRev+0.02)
  assert.equal(starved.fuel.used,0)
  const electric=cars.find(candidate=>candidate.cyl===0)
  const ev=new Drive(path,electric,{fuelSimulation:true})
  assert.equal(ev.fuel,null)
})
