import assert from 'node:assert/strict'
import {cars} from '../catalog.js'
import {createRaceFuel} from '../race-fuel.js'
for(const [name,capacity] of [['Jesko Absolut',72],['458 Italia',86],['MX-5',45],['Golf GTI',50]]){
  const car=cars.find(row=>row.name===name)
  assert.ok(car)
  const fuel=createRaceFuel(car,true,{initial:.4},true)
  assert.equal(fuel.capacity,capacity)
  assert.ok(Math.abs(fuel.litres-.4*capacity)<1e-12)
  assert.equal(createRaceFuel(car,true,{capacity:32},true).capacity,32)
  assert.equal(createRaceFuel(car,true).capacity,Math.max(35,car.mass*.035))
  assert.equal(createRaceFuel(car,false,{},true),null)
}
const unknown={brand:'Apex',name:'UNKNOWN',mass:1000,cyl:6}
assert.equal(createRaceFuel(unknown,true,{},true).capacity,35)
assert.equal(createRaceFuel({...unknown,cyl:0},true,{},true),null)
