import assert from 'node:assert/strict'
import {advanceRaceFuel,burnRaceFuel,createRaceFuel} from '../race-fuel.js'

const car={cyl:6,mass:1300,hp:320,rpm:8000}
const driver=(allowOverrun=true)=>({car,fuel:createRaceFuel(car,true,{capacity:40},allowOverrun),
  setup:{gears:[.3,.5,.68,.78,1]},speed:21,rev:.45,gear:3,shift:0})
const sim=driver()
const step=(throttle=0,output=-400,reverse=false)=>burnRaceFuel(sim,1/120,throttle,output,reverse)
assert.equal(step(),-400)
assert.equal(sim.fuel.overrun,true)
assert.equal(sim.fuel.used,0)
sim.rev=1500/car.rpm
step(.014)
assert.equal(sim.fuel.overrun,true)
step(.03)
assert.equal(sim.fuel.overrun,false)
assert.ok(sim.fuel.used>0)
step()
assert.equal(sim.fuel.overrun,false)
sim.rev=.45
step()
assert.equal(sim.fuel.overrun,true)
sim.rev=1150/car.rpm
step()
assert.equal(sim.fuel.overrun,false)

for(const patch of [{shift:.05},{gear:0},{speed:2.9},{gridHeld:true},{reverseCoast:true},
  {setup:{gears:[1],variator:{}}},{energy:{engineShare:1}}]){
  const state={...driver(),...patch}
  burnRaceFuel(state,1/120,0,-400)
  assert.equal(state.fuel.overrun,false)
  assert.ok(state.fuel.lastRate>0)
}
const opponent=driver(false)
burnRaceFuel(opponent,1/120,0,-400)
assert.ok(opponent.fuel.lastRate>0)
burnRaceFuel(sim,1/120,0,-400,true)
assert.ok(sim.fuel.lastRate>0)
advanceRaceFuel(sim.fuel,car,1/120,0,.4)
assert.ok(sim.fuel.lastRate>0)
