import assert from 'node:assert/strict'
import {cars} from './catalog.js'
import {chassis,footprint,heat,rollingResistance,suspension,tyreCondition,tyreWork,wetGrip} from './tyres.js'

const near=(actual,expected,tolerance=1e-10)=>assert(Math.abs(actual-expected)<=tolerance,`${actual} vs ${expected}`)
const settingsFor=wet=>({wet,wear:true})
const track={id:'GB',length:5891,width:7.5}
const road={grade:0,bank:0}
const psi=6.894757293

for(const [index,front,rear] of [[1,26.5,23],[2,26.5,23.5],[4,25,21]]){
  const {wheels}=chassis(cars[index],false,track.id)
  for(const wheel of wheels)near(wheel.startPressureKPa/psi,wheel.front?front:rear)
}
for(const index of [33,60,61]){
  const {wheels}=chassis(cars[index],false,track.id)
  for(const wheel of wheels)near(wheel.hotPressureKPa,250)
}

let altitudeSamples=0
const coldSpecs=[[36,230,230],[39,29*psi,29*psi],[58,33*psi,32*psi]]
for(const [index,front,rear] of coldSpecs)for(const wet of [false,true]){
  const setups=['AZ','A01','GB','ZA','MX'].map(venue=>chassis(cars[index],wet,venue))
  near(setups[1].atmosphereKPa,101.325)
  for(const original of setups[1].wheels){
    const cold=original.front?front:rear
    for(const load of [0,0.4,1,2])for(const loss of [0,0.2,0.65,0.84]){
      let reference,previousHot=Infinity
      for(const setup of setups){
        const {roadTemperature,atmosphereKPa}=setup
        const wheel={...setup.wheels[original.corner],load:load*original.staticLoad,leakRate:loss?0.03:0}
        assert(wheel.pressureKPa>cold&&wheel.pressureKPa<wheel.hotPressureKPa)
        wheel.gasTemp=roadTemperature
        wheel.lostCharge=loss*cold/(roadTemperature+273.15)
        footprint(wheel)
        near(wheel.pressureKPa,cold*(1-loss))
        near(wheel.pressureLoss,loss)
        const sim={car:cars[index],setup,settings:settingsFor(wet),path:{track},wheels:setup.wheels,lat:0}
        tyreWork(sim,wheel,1,28,16000,1200,0.5*wheel.load*wheel.side)
        wetGrip(sim,wheel,road,0,wheel.offset,0,68,0)
        if(wet&&load&&loss===0)assert(wheel.hydro>0)
        reference??={...wheel}
        for(const field of ['contactArea','contactLength','loadedRadius','shoulderBias','innerWear','outerWear','hydro']){
          near(wheel[field],reference[field])
        }
        wheel.gasTemp+=35
        footprint(wheel)
        const hot=(cold*(1-loss)+atmosphereKPa)*(wheel.gasTemp+273.15)/(roadTemperature+273.15)-atmosphereKPa
        near(wheel.pressureKPa,hot)
        assert(wheel.pressureKPa<previousHot&&wheel.pressureKPa>reference.pressureKPa)
        previousHot=wheel.pressureKPa
        altitudeSamples++
      }
    }
  }
}
console.log(`${altitudeSamples} cross-altitude cold footprints, shoulder loads and heated tyre pressures passed.`)

let radiusSamples=0
for(const [index,frontHeight,rearHeight] of [[35,92.75,103.5],[36,102,99.75]])for(const wet of [false,true]){
  const setup=chassis(cars[index],wet,track.id)
  for(const original of setup.wheels){
    near(original.runFlatHeight*1000,original.front?frontHeight:rearHeight)
    const sample=(load,loss,gasTemp=setup.roadTemperature,reinforced=true)=>{
      const wheel={...original,gasTemp,load:load*original.staticLoad,leakRate:0.03}
      if(!reinforced)wheel.runFlatHeight=0
      wheel.lostCharge=loss*(wheel.charge-wheel.atmosphereKPa/(gasTemp+273.15))
      footprint(wheel)
      near(wheel.pressureLoss,loss)
      if(index===36&&gasTemp===setup.roadTemperature)near(wheel.pressureKPa,230*(1-loss))
      near(wheel.loadedRadius**2+(wheel.contactLength/2)**2,wheel.rollingRadius**2)
      assert(wheel.loadedRadius>0&&wheel.loadedRadius<=wheel.rollingRadius&&wheel.rollingRadius<=wheel.radius)
      radiusSamples++
      return wheel
    }
    for(const loss of [0,0.2,0.4,0.65,0.8,0.84]){
      const free=sample(0,loss),light=sample(0.4,loss),supported=sample(1,loss),heavy=sample(2,loss)
      near(free.loadedRadius,free.radius)
      assert(light.loadedRadius>supported.loadedRadius&&supported.loadedRadius>heavy.loadedRadius)
      const warm=sample(1,loss,setup.optimum)
      assert(warm.loadedRadius>=supported.loadedRadius-1e-12)
      if(loss){
        const standard=sample(1,loss,setup.roadTemperature,false)
        assert(supported.rollingRadius>standard.rollingRadius&&supported.loadedRadius>standard.loadedRadius)
        assert(supported.contactLength<=standard.contactLength+1e-12)
      }else near(supported.rollingRadius,supported.radius)
    }
    const unloaded=sample(0,0.8),loaded=sample(1,0.8)
    for(const wheel of [unloaded,loaded])suspension(wheel,setup,1/240,0.025,wheel.staticLoad)
    assert(loaded.rimStrike>unloaded.rimStrike)
  }
}
console.log(`${radiusSamples} pressure, sidewall support and loaded-radius samples passed.`)

const roadCars=[33,35,36,37,39,44,45,46,49,51,55,56,57,58,59]
const tyreWidths={33:[275,335],35:[265,345],36:[255,285],39:[205,205],51:[275,275],58:[185,185]}
const trackPath={track:{...track,city:false}}
let pressureDragSamples=0,coldGripSamples=0
for(const index of roadCars)for(const wet of [false,true]){
  const setup=chassis(cars[index],wet,track.id),{optimum,roadTemperature,wheels}=setup
  const sim={settings:settingsFor(wet),setup,path:trackPath}
  for(const original of wheels){
    if(tyreWidths[index])near(original.tyreWidth*1000,tyreWidths[index][original.front?0:1])
    const sample=loss=>{
      const wheel={...original,rollingSpeed:28,brakeHeat:0,leakRate:0.03}
      wheel.lostCharge=loss*wheel.pressureKPa/(wheel.gasTemp+273.15)
      footprint(wheel)
      near(wheel.pressureLoss,loss)
      const resistance=rollingResistance(sim,wheel)
      const extra=(index===35||index===36?0.052:0.065)*loss**2
      near(resistance,0.0134+extra)
      tyreWork(sim,wheel,1/120,28,0,resistance*wheel.load*28)
      near(wheel.tyreHeat,resistance*wheel.load*28*0.407)
      heat(sim,1/120,wheel)
      pressureDragSamples++
      return wheel
    }
    const inflated=sample(0),soft=sample(0.4),low=sample(0.8)
    assert(low.temperature>soft.temperature&&soft.temperature>inflated.temperature)
    near((low.wear-inflated.wear)/(soft.wear-inflated.wear),4)
    const coldGrip=tyreCondition({...original,temperature:roadTemperature},optimum,sim.settings)
    const hotGrip=tyreCondition({...original,temperature:optimum},optimum,sim.settings)
    assert(coldGrip<hotGrip)
    coldGripSamples++
  }
}

function checkShoulders(sim,original){
  const {optimum,roadTemperature}=sim.setup
  const sample=(spread,gasTemp,lateral=0)=>{
    const wheel={...original,camber:0,gasTemp,temperature:optimum,innerTemp:optimum+spread,outerTemp:optimum-spread}
    footprint(wheel)
    tyreWork(sim,wheel,1,32,16000,1200,lateral*wheel.side*wheel.load)
    near((wheel.innerWear+wheel.outerWear)*0.5,wheel.wear)
    return wheel
  }
  const uniform=sample(0,roadTemperature),inside=sample(24,roadTemperature),outside=sample(-24,roadTemperature)
  near(uniform.innerWear,uniform.outerWear)
  near(inside.innerWear,outside.outerWear)
  near(inside.outerWear,outside.innerWear)
  near(inside.outerWear,uniform.outerWear)
  assert(inside.innerWear>uniform.innerWear)
  const cold=sample(0,roadTemperature,0.5),hot=sample(0,optimum+12,0.5)
  assert(cold.pressureKPa<hot.pressureKPa&&cold.contactLength>hot.contactLength)
  assert(cold.innerWear>hot.innerWear&&cold.outerWear<hot.outerWear)
  near(cold.wear,hot.wear)
  inside.innerWear=1
  inside.wear=(1+inside.outerWear)*0.5
  tyreWork(sim,inside,1,32,16000,1200,0)
  near(inside.innerWear,1)
  near(inside.outerWear,2*uniform.outerWear)
  near(inside.wear,(1+inside.outerWear)*0.5)
}

const targets=new Set()
for(const car of cars)for(const wet of [false,true]){
  const setup=chassis(car,wet,track.id),{optimum,wheels}=setup
  targets.add(optimum)
  const settings=settingsFor(wet),sim={settings,setup,car,wheels,path:{track},lat:0}
  for(const wheel of wheels){
    checkShoulders(sim,wheel)
    const grip=(offset,spread=0)=>{
      const temperature=optimum+offset
      Object.assign(wheel,{temperature,innerTemp:temperature+spread,outerTemp:temperature-spread})
      return tyreCondition(wheel,optimum,settings)
    }
    near(grip(0),1)
    near(grip(-18),grip(18))
    near(grip(40),0.863624)
    near(grip(158-optimum),0.69)
    let previous=1
    for(let offset=1;offset<=158-optimum;offset++){
      const current=grip(offset)
      assert(current<=previous&&current>=0.69)
      previous=current
    }
    wheel.shoulderBias=0.6
    assert(grip(18,12)<grip(18,-12))
    wheel.shoulderBias=0
    const roadFactor=wetGrip(sim,wheel,road,0,wheel.offset,0,90,0)
    if(wet)assert(wheel.hydro>0&&roadFactor<0.732)
    else near(roadFactor,1)
    const fresh=grip(40)*roadFactor
    wheel.wear=wheel.innerWear=wheel.outerWear=0.7
    const worn=grip(40)*wetGrip(sim,wheel,road,0,wheel.offset,0,90,0)
    assert(worn<fresh)
    settings.wear=false
    near(grip(40)*wetGrip(sim,wheel,road,0,wheel.offset,0,90,0),fresh)
    settings.wear=true
  }
}
assert.deepEqual([...targets].sort(),[57,64,73,78,83])

function cycle(index,wet,frequency,water){
  const setup=chassis(cars[index],wet,track.id),{optimum,wheels}=setup
  const wheel=wheels[0],settings=settingsFor(wet),sim={settings,setup,path:{track}}
  const dt=1/frequency,grip=()=>tyreCondition(wheel,optimum,settings)
  const initialPressure=wheel.pressureKPa
  Object.assign(wheel,{rollingSpeed:32,brakeHeat:0,water,camber:0})
  for(let frame=0;frame<frequency*20;frame++){
    tyreWork(sim,wheel,dt,32,76000,0)
    heat(sim,dt,wheel)
  }
  const peak=wheel.temperature,hot=grip(),wear=wheel.wear
  const pressureAtPeak=wheel.pressureKPa
  assert(pressureAtPeak>initialPressure)
  assert(peak>optimum+30&&peak<158&&wear>0)
  wheel.tyreHeat=0
  let elapsed=0,previous=hot
  while(wheel.temperature>optimum&&elapsed<360){
    heat(sim,dt,wheel)
    elapsed+=dt
    const current=grip()
    assert(current>=previous-1e-8)
    previous=current
  }
  assert(wheel.temperature<=optimum&&grip()>hot&&grip()<1)
  near(wheel.wear,wear)
  const recoveredPressure=wheel.pressureKPa
  wheel.rollingSpeed=0
  for(let second=0;second<450;second++)heat(sim,1,wheel)
  assert(wheel.pressureKPa<recoveredPressure&&wheel.temperature<optimum)
  near(wheel.wear,wear)
  return {elapsed,peak}
}

let largestSpread=0
for(const index of [1,33,60,39]){
  const dry=cycle(index,false,240,0),wet=cycle(index,true,240,0.7),unsprayed=cycle(index,true,240,0)
  assert(wet.elapsed<unsprayed.elapsed&&wet.peak<unsprayed.peak)
  for(const frequency of [60,120])for(const [rain,reference] of [[false,dry],[true,wet]]){
    const result=cycle(index,rain,frequency,rain?0.7:0)
    near(result.peak,reference.peak,0.01)
    near(result.elapsed,reference.elapsed,0.04)
    largestSpread=Math.max(largestSpread,Math.abs(result.elapsed-reference.elapsed))
  }
}
console.log(`${cars.length*8} wheel curves, ${targets.size} thermal targets, dry and wet cooling passed. Maximum time spread ${largestSpread.toFixed(4)} s.`)
console.log(`${pressureDragSamples} road tyre pressure and puncture-resistance samples plus ${coldGripSamples} cold and optimal temperature-grip samples passed.`)
