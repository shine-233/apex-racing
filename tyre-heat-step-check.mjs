import assert from 'node:assert/strict'
import {advanceTyreTemperature,advanceTyreGasTemperature} from './tyre-heat-step.js'
import {heat,chassis} from './tyres.js'
import {cars} from './catalog.js'

function near(actual,expected,tolerance=1e-10){
  assert.ok(Math.abs(actual-expected)<=tolerance,actual+' differs from '+expected)
}
for(const frequency of [60,120,240]){
  const dt=1/frequency
  let temperature=73
  for(let i=0;i<frequency;i++)temperature=advanceTyreTemperature(temperature,31,10400,1040,dt)
  near(temperature,41+32*Math.exp(-.1))
  for(const tau of [27,39])for(const [begin,end] of [[20,300],[500,31],[31,31],[600,600]]){
    const tread=t=>70+30*t,disc=t=>begin+(end-begin)*t
    let gas=31
    for(let i=0;i<frequency;i++)gas=advanceTyreGasTemperature(gas,31,tread(i*dt),tread((i+1)*dt),disc(i*dt),disc((i+1)*dt),dt,tau)
    near(gas,advanceTyreGasTemperature(31,31,70,100,begin,end,1,tau))
    let expected=31*Math.exp(-1/tau)
    for(let i=0;i<20000;i++){
      const t=(i+.5)/20000,target=31+.56*(tread(t)-31)+.018*Math.max(0,disc(t)-tread(t))
      expected+=target*Math.exp((t-1)/tau)/(tau*20000)
    }
    near(gas,expected,1e-6)
  }
}
near(advanceTyreTemperature(31,31,10400,0,.25),31.25)
near(advanceTyreTemperature(157,31,1e6,20,1),158)
near(advanceTyreTemperature(32,31,-1e6,20,1),31)
for(const wet of [false,true])for(const car of [cars[1],cars[37],cars[58]]){
  const setup=chassis(car,wet,'MX'),sim={setup,settings:{wet},car,speed:32}
  for(const wheel of setup.wheels){
    Object.assign(wheel,{rollingSpeed:32,rimSpeed:32,water:.55,tyreHeat:6500,brakeHeat:0,rotorMeanSpeed:23})
    const snapshot={...wheel}
    for(const dt of [0,-1,NaN,Infinity]){
      heat(sim,dt,wheel)
      assert.deepEqual(wheel,snapshot)
    }
    const k=15+32*(.53*setup.densityRatio+(wet?.51:0)),ambient=setup.roadTemperature
    const conduction=1.04*(wheel.brakeTemp-wheel.temperature)
    heat(sim,1/120,wheel)
    near(wheel.temperature,advanceTyreTemperature(snapshot.temperature,ambient,6500,k,1/120,conduction))
    near(wheel.temperature,.5*(wheel.innerTemp+wheel.outerTemp))
    near(wheel.pressureKPa,wheel.charge*(wheel.gasTemp+273.15)-wheel.atmosphereKPa)
    assert.equal(wheel.rotorMeanSpeed,null)
  }
}
