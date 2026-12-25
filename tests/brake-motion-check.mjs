import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cars} from '../catalog.js'
import {chassis,heat,wheelRotation} from '../tyres.js'
import {brakeCooling} from '../brakes.js'
import {landingTurn} from '../wheel-free-spin.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const dt=1/120
function sample(){
  const car=cars[37],setup=chassis(car,true,'GB')
  const sim={car,setup,settings:{wet:true},speed:24,lat:0,yawRate:0}
  const wheel={...setup.wheels[0],brakeTemp:84,caliperTemp:30,rotorFilm:.85,brakeHeat:12000,
    rollingSpeed:24,rimSpeed:0,tyreHeat:0,water:0,spin:0}
  return {wheel,sim}
}
for(const direction of [-1,1]){
  test('partial free-wheel rotation still wipes the wet disc '+direction,()=>{
    const {sim,wheel}=sample()
    wheel.load=0;wheel.rotationRate=direction*4
    wheelRotation(wheel,dt,24,0,14000)
    wheel.brakeHeat=wheel.rotorLoss
    assert.equal(wheel.rimSpeed,0)
    assert.ok(wheel.rotorMeanSpeed>0)
    close(wheel.rotorMeanSpeed,Math.abs(wheel.spin)*wheel.rollingRadius/dt)
    const stopped={...wheel},reference={...wheel,rimSpeed:direction*wheel.rotorMeanSpeed}
    brakeCooling(sim,dt,stopped)
    brakeCooling(sim,dt,reference)
    heat(sim,dt,wheel)
    assert.ok(wheel.rotorFilm<stopped.rotorFilm)
    close(wheel.rotorFilm,reference.rotorFilm)
    close(wheel.brakeHeatLoss,reference.brakeHeatLoss)
    assert.equal(wheel.rotorMeanSpeed,null)
    wheel.load=wheel.staticLoad
    wheelRotation(wheel,dt,24,24,0)
    assert.equal(wheel.rotorMeanSpeed,null)
  })
  test('zero net angle still sweeps the pad at touchdown '+direction,()=>{
    const {sim,wheel}=sample(),motion={}
    close(landingTurn(dt,-direction*3,direction*3,6000,0,20,true,motion),0)
    close(motion.travel/dt,1.5)
    const stopped={...wheel},reference={...wheel,rimSpeed:1.5}
    brakeCooling(sim,dt,stopped)
    brakeCooling(sim,dt,reference)
    wheel.rimSpeed=direction*3
    wheel.rotorMeanSpeed=motion.travel/dt
    heat(sim,dt,wheel)
    assert.ok(wheel.rotorFilm<stopped.rotorFilm)
    close(wheel.rotorFilm,reference.rotorFilm)
    close(wheel.brakeHeatLoss,reference.brakeHeatLoss)
    assert.equal(wheel.rotorMeanSpeed,null)
  })
}
