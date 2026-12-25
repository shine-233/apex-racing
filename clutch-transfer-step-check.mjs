import assert from 'node:assert/strict'
import {cars} from './catalog.js'
import {clutchTorqueFactor,transmission} from './transmission.js'

function near(value,expected){
  assert(Math.abs(value-expected)<1e-10, String(value)+' vs '+expected)
}

for(const car of cars){
  const setup=transmission(car)
  if(!setup.shiftTime)continue
  for(const dt of [1/60,1/120,1/240,setup.shiftTime*2.25]){
    let lost=0
    for(let shift=setup.shiftTime;shift>0;shift-=dt){
      const factor=clutchTorqueFactor({setup,shift},dt)
      assert(factor>=0&&factor<=1)
      lost+=(1-factor)*dt
    }
    near(lost,(1-setup.shiftTorque)*setup.shiftTime)
  }
  const shift=setup.shiftTime*0.4
  const loss=1-clutchTorqueFactor({setup,shift},shift)
  near(clutchTorqueFactor({setup,shift},shift*4),1-loss/4)
  const instant=clutchTorqueFactor({setup,shift})
  for(const dt of [NaN,Infinity,-1,Number.MIN_VALUE])near(clutchTorqueFactor({setup,shift},dt),instant)
  for(const bad of [NaN,Infinity,-Infinity,undefined]){
    near(clutchTorqueFactor({setup,shift:bad},0.01),1)
    near(clutchTorqueFactor({setup:{...setup,shiftTorque:bad},shift},0.01),1)
  }
}

const source=cars[27],original=transmission(source).gears
const changed={...source,rpm:source.rpm*1.08,limit:source.limit*0.92}
const updated=transmission(changed).gears
assert.equal(transmission(changed).gears,updated)
near(updated[0],original[0]*1.08/0.92)
assert.equal(transmission(source).gears,original)
assert.equal(transmission(changed).gears,updated)
