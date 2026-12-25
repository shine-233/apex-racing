import assert from 'node:assert/strict'
import {test} from 'node:test'
import {advanceEngineCooling} from './engine-thermal.js'
import {hybridDemand,powerStorage} from './energy.js'
import {prototypeFrontDrive} from './transmission.js'
import {cars} from './catalog.js'
import {Drive} from './drive.js'

const state=(speed=0,enabled=true,cyl=6)=>({speed,car:{cyl},setup:{roadTemperature:31,densityRatio:1},settings:{engineThermalSimulation:enabled}})
const advance=(sim,seconds,load,dt=0.1)=>{
  for(let step=0;step<Math.round(seconds/dt);step++)advanceEngineCooling(sim,dt,load)
  return sim.engineThermal
}
const createDrive=(settings={})=>{
  const count=64,step=3,width=120
  const points=Array.from({length:count},(_,index)=>({x:0,y:0,z:-index*step,rx:1,rz:0,yaw:0,curve:0,bank:0,grade:0,width}))
  const path={count,step,points,track:{id:'IT',length:count*step,width},get(index){return points[(index%count+count)%count]}}
  return new Drive(path,cars.find(car=>car.cyl>0),{engineThermalSimulation:true,...settings})
}

test('disabled configurations and battery electric cars create no coolant state',()=>{
  for(const sim of [state(0,false),state(0,true,0)]){
    assert.equal(advanceEngineCooling(sim,1,1),1)
    assert.equal(sim.engineThermal,undefined)
  }
})

test('slow high load heats the coolant and a faster cooldown restores power',()=>{
  const slow=state(0),fast=state(32)
  const hot=advance(slow,280,1),cool=advance(fast,280,1)
  assert.ok(hot.temperature>108)
  assert.ok(hot.powerScale<1)
  assert.equal(hot.fan,1)
  assert.equal(cool.powerScale,1)
  slow.speed=32
  assert.equal(advance(slow,60,0).powerScale,1)
})

test('fuel exhaustion removes combustion heat and fixed timestep drift stays small',()=>{
  const coarse=state(),fine=state()
  const warm=advance(coarse,100,1)
  assert.ok(Math.abs(warm.temperature-advance(fine,100,1,0.02).temperature)<0.1)
  const peak=warm.temperature
  coarse.fuel={stalled:true}
  assert.ok(advance(coarse,30,1).temperature<peak)
})

test('The armed grid updates coolant at low neutral load without starting the race clock',()=>{
  const revving=createDrive({race:true}),idling=createDrive({race:true})
  revving.holdGrid(1/120,{throttle:1},false)
  assert.equal(revving.engineThermal,undefined)
  for(let update=0;update<360;update++){
    revving.holdGrid(1/120,{throttle:1},true)
    idling.holdGrid(1/120,{throttle:0},true)
  }
  assert.ok(revving.engineThermal.temperature>idling.engineThermal.temperature)
  assert.ok(revving.engineThermal.temperature<88)
  assert.equal(revving.engineThermal.powerScale,1)
  for(const sim of [revving,idling]){
    assert.equal(sim.clock,0)
    assert.equal(sim.time,0)
    assert.equal(sim.started,false)
    assert.equal(sim.speed,0)
  }
})

test('recovering the car retains coolant state and a new session starts with fresh coolant',()=>{
  const sim=createDrive()
  sim.started=true
  const heated=advance(sim,280,1)
  assert.ok(heated.powerScale<1)
  const hot={...heated}
  sim.reset()
  assert.equal(sim.valid,false)
  assert.deepEqual(sim.engineThermal,hot)

  const restarted=new Drive(sim.path,sim.car,sim.settings)
  assert.equal(restarted.engineThermal,undefined)
  advanceEngineCooling(restarted,0,0)
  assert.deepEqual(restarted.engineThermal,{temperature:Math.max(87,sim.setup.roadTemperature??25),powerScale:1,fan:0})
  assert.deepEqual(sim.engineThermal,hot)
})

test('prototype hybrid keeps the same motor assistance with engine thermal derating',()=>{
  const hybrid=()=>({car:{},gear:2,shift:0,speed:40,setup:{efficiency:0.9},energy:{
    prototype:true,frontMotor:true,enginePeak:420000,raceLimit:500000,peak:180000,
    temperature:40,capacity:10000000,soc:0.8,lapUseLimit:4000000,lapUsed:0
  }})
  const normal=hybrid(),limited=hybrid()
  const full=hybridDemand(normal,1/120,1,4000,0.4,1)
  const reduced=hybridDemand(limited,1/120,1,4000,0.4,1,false,1,0.5)
  assert.ok(Math.abs(full-reduced-2000)<1e-8)
  assert.ok(Math.abs(full*normal.energy.frontSplit-reduced*limited.energy.frontSplit)<1e-8)
})

test('race-limited prototypes keep the motor contribution when coolant limits engine torque',()=>{
  for(const id of [6,7,8,9])for(const soc of [0,0.035,0.78])for(const speed of [40,67]){
    const car=cars.find(row=>row.id===id)
    const energy=powerStorage(car,'IT')
    energy.soc=soc
    const sim={car,energy,speed,shift:0,gear:4,setup:{efficiency:0.897}}
    const front=energy.frontMotor?prototypeFrontDrive(speed,id):0
    const demand=scale=>hybridDemand(sim,1/120,1,5000,front,1,false,1,scale)
    const full=demand(1),motor=full*energy.share
    assert.equal(full,5000)
    assert.equal(motor>0,soc>0&&(!energy.frontMotor||front>0))
    for(const scale of [0.8,0.38]){
      const hot=demand(scale)
      assert.ok(energy.share>=0&&energy.share<=1)
      assert.ok(Math.abs(hot*energy.share-motor)<1e-8)
      assert.ok(Math.abs(hot*(1-energy.share)-(full-motor)*scale)<1e-8)
      assert.equal(energy.frontSplit,energy.frontMotor?energy.share:0)
    }
  }
})
