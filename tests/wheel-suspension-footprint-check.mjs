import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cars} from '../catalog.js'
import {chassis,footprint,pneumaticTrail,suspension} from '../tyres.js'

const dt=1/120
const fields=['contactArea','contactLength','rollingRadius','loadedRadius','rimClearance','pressureKPa','pressureLoss']
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,actual+' vs '+expected)
function expectCurrentPatch(wheel){
  const expected={...wheel}
  footprint(expected)
  for(const field of fields)near(wheel[field],expected[field])
}

for(const wet of [false,true]){
  test('supported player tyre follows current wheel load in '+(wet?'wet':'dry')+' setup',()=>{
    for(const index of [1,33,36]){
      const setup=chassis(cars[index],wet,'GB')
      for(const wheel of setup.wheels){
        const length=wheel.contactLength,radius=wheel.loadedRadius,pressure=wheel.pressureKPa
        suspension(wheel,setup,dt,0,wheel.staticLoad*1.5,true)
        assert.ok(wheel.contactLength>length&&wheel.loadedRadius<radius)
        near(wheel.pressureKPa,pressure)
        expectCurrentPatch(wheel)
        near(pneumaticTrail(wheel,0,0,24,dt),wheel.contactLength/6)

        suspension(wheel,setup,dt,0,wheel.staticLoad*.45,true)
        assert.ok(wheel.contactLength<length&&wheel.loadedRadius>radius&&wheel.load>0)
        expectCurrentPatch(wheel)
      }
    }
  })
}

test('contact loss clears the patch and touchdown restores it immediately',()=>{
  const setup=chassis(cars[33],false,'GB')
  const [wheel]=setup.wheels
  for(const refresh of [false,true]){
    suspension(wheel,setup,dt,0,0,refresh)
    assert.equal(wheel.load,0)
    assert.equal(wheel.contactLength,0)
    near(wheel.loadedRadius,wheel.radius)
    near(pneumaticTrail(wheel,0,0,24,dt),0)
    suspension(wheel,setup,dt,0,wheel.staticLoad,refresh)
    assert.ok(wheel.load>0&&wheel.contactLength>0)
    expectCurrentPatch(wheel)
  }
})

test('the existing opponent call retains its healthy-tyre update cadence',()=>{
  const setup=chassis(cars[33],false,'GB')
  const [defaultWheel,playerWheel]=setup.wheels
  const priorLength=defaultWheel.contactLength
  const newLoad=defaultWheel.staticLoad*1.5
  suspension(defaultWheel,setup,dt,0,newLoad)
  suspension(playerWheel,setup,dt,0,newLoad,true)
  near(defaultWheel.load,playerWheel.load)
  near(defaultWheel.compression,playerWheel.compression)
  assert.equal(defaultWheel.contactLength,priorLength)
  assert.ok(playerWheel.contactLength>priorLength)
})

test('punctured tyres retain the same substep rim strike and patch update',()=>{
  const setup=chassis(cars[36],false,'GB')
  const [legacy,updated]=setup.wheels
  for(const wheel of [legacy,updated]){
    wheel.leakRate=.08
    wheel.lostCharge=.6*wheel.pressureKPa/(wheel.gasTemp+273.15)
    footprint(wheel)
  }
  const rise=legacy.rimClearance+legacy.sectionHeight*.25
  suspension(legacy,setup,dt,rise,legacy.staticLoad)
  suspension(updated,setup,dt,rise,updated.staticLoad,true)
  assert.ok(legacy.rimStrike>0&&legacy.pressureLoss>0)
  for(const field of [...fields,'rimStrike','rimStrikePeak','load','compression'])near(legacy[field],updated[field])
  expectCurrentPatch(updated)
})
