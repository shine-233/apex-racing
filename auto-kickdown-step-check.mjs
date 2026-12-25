import assert from 'node:assert/strict'
import {cars} from './catalog.js'
import {kickdownGear,transmission} from './transmission.js'

for(const id of [37,44,45,52,53,54]){
  const car=cars[id],setup=transmission(car)
  const gear=6,requested=2
  const fraction=setup.gears[requested-1]*0.75
  for(const scale of [1,0.94]){
    const speed=car.limit*scale*fraction/3.6
    const wheels=Array.from({length:4},(_,i)=>({front:i<2,capacity:3000,load:3000,staticLoad:3000,hubSpeed:speed,slipRatio:0}))
    const sim={car,setup,gear,speed,wheels}
    for(const target of [2,3,4,5,6]){
      const rimSpeed=setup.gears[target-1]*0.95*car.limit*scale/3.6
      for(const wheel of wheels)Object.assign(wheel,{rimSpeed,overspeed:rimSpeed-speed})
      assert.equal(kickdownGear(sim,requested,fraction,scale),target)
      assert.equal(sim.gear,gear)
    }
    for(const wheel of wheels)wheel.load=0
    assert.equal(kickdownGear(sim,requested,fraction,scale),requested)
    for(const wheel of wheels)Object.assign(wheel,{load:3000,handLocked:true})
    assert.equal(kickdownGear(sim,requested,fraction,scale),requested)
  }
}
