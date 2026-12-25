import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cars} from './catalog.js'
import {Drive} from './drive.js'
import {powertrain} from './tyres.js'
import {advanceGridFuel,advanceRaceFuel,burnRaceFuel,createRaceFuel,refuelRaceFuel} from './race-fuel.js'

const car={cyl:6,hp:500,rpm:8000,mass:1500}
const state=(initial=1,energy=null)=>({car,energy,rev:.5,speed:20,shift:0,gear:2,
  setup:{torque:[[0,0]],efficiency:.8,gears:[.25,.5,1]},fuel:createRaceFuel(car,true,{capacity:10,initial},true)})
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' != '+expected)
const dt=1/120

test('Clutch-open grid uses less fuel than a loaded engine and still idles',()=>{
  const grid=state(),loaded=state()
  grid.gridThrottle=1
  advanceGridFuel(grid,dt)
  advanceRaceFuel(loaded.fuel,car,dt,1,.5)
  assert.ok(grid.fuel.lastRate<loaded.fuel.lastRate)
  const revving=grid.fuel.lastRate
  grid.gridThrottle=0
  advanceGridFuel(grid,dt)
  assert.ok(grid.fuel.lastRate>0&&grid.fuel.lastRate<revving)
})

test('Fuel follows torque cut and gear ratio with equal revs and pedal',()=>{
  const sim=state()
  const demand=(force,redline,reverse=false)=>{
    const result=burnRaceFuel(sim,dt,1,reverse?-force:force,reverse,force,redline)
    assert.equal(result,reverse?-force:force)
    return sim.fuel.lastRate
  }
  const normal=demand(4000,40)
  const kw=4000*40*.5/(1000*.8)
  close(normal,.00018+kw/((.205+.135*(kw/(car.hp*.7355)))*3600*8.9))
  close(demand(2000,80),normal)
  close(demand(4000,40,true),normal)
  sim.shift=.08
  const reduced=demand(500,40)
  assert.ok(reduced<normal&&reduced>demand(0,40))
  close(demand(0,40),.00018)
  const legacy=state()
  legacy.fuel=createRaceFuel(car,true)
  burnRaceFuel(legacy,dt,1,0,false,0,40)
  assert.ok(legacy.fuel.lastRate>.00018)
})

test('Independent front and rear motors retain their own forces at reserve and empty',()=>{
  for(const player of [true,false])for(const initial of player?[1,.006,0]:[.006,0]){
    const energy={road:{},frontSplit:.25,share:.2,engineShare:1}
    const sim=state(initial,energy)
    sim.fuel.playerModel=player
    // 1000 N front motor, 600 N rear motor, 2400 N engine. Net output
    // includes a separate 50 N resistance term that never burns petrol.
    const output=burnRaceFuel(sim,dt,1,3950,false,4000,40)
    const gross=output+50
    close(energy.frontSplit*gross,1000)
    close((1-energy.frontSplit)*gross*energy.share,600)
    close(gross*energy.engineShare,energy.engineLoad)
    close(energy.engineLoad+1600,gross)
    if(initial===1){
      assert.equal(output,3950)
      const combustion=state()
      burnRaceFuel(combustion,dt,1,2400,false,2400,40)
      close(sim.fuel.lastRate,combustion.fuel.lastRate)
    }else if(initial===0){
      close(output,1550);close(energy.engineShare,0);close(energy.share,1)
    }else assert.ok(output>1550&&output<3950)
  }
})

test('Front electric prototypes and shared motors retain axle allocation when out of fuel',()=>{
  for(const energy of [{frontMotor:true,frontSplit:.25,share:.25},{road:{shared:true},frontSplit:.5,share:.25},{frontMotor:false,frontSplit:0,share:.25}]){
    const sim=state(0,energy)
    close(burnRaceFuel(sim,dt,1,4000,false,4000,40),1000)
    close(energy.frontSplit,energy.frontMotor?1:energy.road?.shared ? .5 : 0)
    close(energy.share,1);close(energy.engineLoad,0)
  }
  const sim=state(0)
  close(burnRaceFuel(sim,dt,1,4050,false,4000,40),50)
  close(burnRaceFuel(sim,dt,.02,-100,false,100,40),-200)
  refuelRaceFuel(sim.fuel,1)
  close(burnRaceFuel(sim,dt,1,4000,false,4000,40),4000)
})

function straight(){
  const count=64,step=3
  const points=Array.from({length:count},(_,i)=>({x:0,y:0,z:-i*step,rx:1,rz:0,yaw:0,curve:0,bank:0,grade:0,width:120}))
  return {count,step,points,track:{id:'IT',length:count*step,width:120},get(i){return points[(i%count+count)%count]}}
}

test('Empty-tank rivals preserve the same front and rear electric forces as the player even at maximum coolant derating',()=>{
  const path=straight()
  for(const id of [6,7,8,9,10,29])for(const temperature of [87,133])for(const frequency of [60,120,240]){
    const car=cars.find(row=>row.id===id)
    const sim=new Drive(path,car,{race:true,fuelSimulation:true,engineThermalSimulation:true,fuelOptions:{capacity:1,initial:0}})
    const speed=59,gear=sim.setup.gears.findIndex(k=>k*car.limit/3.6>speed*1.09)+1||sim.setup.gears.length
    const demand=driver=>{
      Object.assign(driver,{speed,gear,rev:.89,shift:0,engineThermal:{temperature,powerScale:1,fan:0}})
      const force=powertrain(driver,1/frequency,1,false)
      const {energy}=driver
      assert.ok(force>0)
      close(energy.engineLoad,0);close(energy.engineShare,0)
      if(energy.frontMotor)close(energy.frontSplit,1)
      else close(energy.share,1)
      return [force*energy.frontSplit,force*(1-energy.frontSplit)]
    }
    const player=demand(sim),rival=demand(sim.rivals[0])
    close(player[0],rival[0]);close(player[1],rival[1])
  }
})

test('Player powertrain meters the actual shift and electric assistance',()=>{
  const path=straight()
  const driver=(id,initial=1)=>Object.assign(new Drive(path,cars.find(row=>row.id===id),{fuelSimulation:true,fuelOptions:{initial}}),{gear:3,speed:30,manualHold:1,rev:.65})
  const engaged=driver(34),shifting=driver(34)
  shifting.shift=shifting.setup.shiftTime*.5
  const full=powertrain(engaged,dt,1,false),cut=powertrain(shifting,dt,1,false)
  assert.ok(full>cut&&shifting.fuel.lastRate<engaged.fuel.lastRate)
  const hybrid=driver(29,0)
  const electric=powertrain(hybrid,dt,1,false)
  assert.ok(electric>0&&hybrid.energy.frontSplit>0&&hybrid.energy.frontSplit<1)
  close(hybrid.energy.share,1)
  close(hybrid.energy.engineShare,0)
  close(hybrid.fuel.used,0)
})
