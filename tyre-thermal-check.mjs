import assert from 'node:assert/strict'
import {cars} from './catalog.js'
import {powerStorage} from './energy.js'
import {bodyMotion,chassis,cornerDamage,footprint,heat,powertrain,rollingResistance,steerWheels,suspension,tyreCondition,tyreWork,wetGrip} from './tyres.js'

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
const svLoadRatio=2560/(7160*0.45359237)
const coldSpecs=[
  [34,210,200],[36,230,230],[37,260,260],[38,230,275],[39,29*psi,29*psi],
  [44,32*psi,33*psi],[46,28*psi,28*psi],[48,270,260],[49,276,276],
  [52,240,240],[53,38*psi,41*psi],[54,44*psi*svLoadRatio,50*psi*svLoadRatio],[55,240,230],
  [56,39*psi,39*psi],[57,39*psi,32*psi],[58,33*psi,32*psi],[59,230,210]
]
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

let axleSamples=0
const axleTargets=[
  [34,0.42,[210,200],[235,295]],
  [37,0.512,[260,260],[255,275]],
  [38,0.417,[230,275],[215,255]],
  [44,0.527,[32*psi,33*psi],[275,285]],
  [46,0.531,[28*psi,28*psi],[275,305]],
  [48,0.482,[270,260],[265,305]],
  [49,0.481,[276,276],[265,295]],
  [51,0.492,[230,220],[275,275]],
  [52,0.561,[240,240],[285,315]],
  [53,0.548,[38*psi,41*psi],[285,315]],
  [54,0.532,[44*psi*svLoadRatio,50*psi*svLoadRatio],[285,305]],
  [55,0.612,[240,230],[265,265]],
  [56,0.607,[39*psi,39*psi],[235,235]],
  [57,0.621,[39*psi,32*psi],[215,215]],
  [59,0.606,[230,210],[225,225]]
]
for(const [index,frontShare,pressures,widths] of axleTargets){
  const car=cars[index]
  for(const wet of [false,true])for(const venue of ['A01','MX']){
    const {wheels,roadTemperature,optimum,atmosphereKPa}=chassis(car,wet,venue)
    near(wheels.reduce((total,wheel)=>total+wheel.staticLoad,0),car.mass*9.81)
    const hotTemp=roadTemperature+(optimum-roadTemperature)*0.56+1
    for(const original of wheels){
      const axle=original.front?0:1
      const target=pressures[axle],width=widths[axle]/1000
      const hotTarget=index===51
      const cold=hotTarget?target-(target+atmosphereKPa)*(hotTemp-roadTemperature)/(hotTemp+273.15):target
      const staticLoad=car.mass*9.81*(original.front?frontShare:1-frontShare)/2
      const hot=hotTarget?target:cold+(cold+atmosphereKPa)*(hotTemp-roadTemperature)/(roadTemperature+273.15)
      near(original.tyreWidth,width)
      if(index===34)near(original.radius,20*0.0127+width*0.35,0.0005)
      if(index===44)near(original.radius,original.front?19*0.0127+width*0.35:20*0.0127+width*0.30)
      if(index===46)near(original.radius,19*0.0127+width*(original.front?0.35:0.30))
      if(index===56)near(original.radius,19*0.0127+width*0.35)
      if(index===57||index===59)near(original.radius,18*0.0127+width*0.40)
      if(car.type==='E'){
        const aspect=original.front||index===51?0.35:0.30
        near(original.radius,21*0.0127+width*aspect)
      }
      near(original.staticLoad,staticLoad)
      near(original.hotPressureKPa,hot)
      for(const gasTemp of [roadTemperature,original.gasTemp,hotTemp]){
        const inflated=cold+(cold+atmosphereKPa)*(gasTemp-roadTemperature)/(roadTemperature+273.15)
        for(const loadRatio of [0.4,1,1.5]){
          const wheel={...original,gasTemp,load:loadRatio*staticLoad}
          footprint(wheel)
          near(wheel.pressureKPa,inflated)
          const contactArea=wheel.contactArea,loadedRadius=wheel.loadedRadius
          const support=hotTarget?target:cold+(cold+101.325)*(hotTemp-roadTemperature)/(roadTemperature+273.15)
          const area=wheel.load/(1000*(inflated+support*(0.09+0.074*loadRatio)))
          near(contactArea,area)
          near(wheel.contactLength,area/(0.84*width))
          wheel.leakRate=0.03
          wheel.lostCharge=0.6*inflated/(gasTemp+273.15)
          footprint(wheel)
          near(wheel.pressureKPa,0.4*inflated)
          assert(wheel.contactArea>contactArea&&wheel.loadedRadius<loadedRadius)
          assert(wheel.contactLength<=wheel.radius*0.66+1e-10)
          axleSamples++
        }
      }
    }
  }
}
console.log(`${axleSamples} axle loads, footprint sizes and puncture responses passed for ${axleTargets.length} models.`)

for(const wet of [false,true])for(const venue of ['A01','MX']){
  const setup=chassis(cars[46],wet,venue)
  const {wheels,roadTemperature,atmosphereKPa}=setup
  const sim={car:cars[46],setup,settings:settingsFor(wet),path:{track},wheels,lat:0}
  for(const wheel of wheels){
    near(wheel.staticCamber*180/Math.PI,wheel.front?-2.5:-1.5)
    near(wheel.camber,wheel.staticCamber)
    tyreWork(sim,wheel,1/120,28,16000,1200,0)
    assert(wheel.shoulderBias>0&&wheel.innerWear>wheel.outerWear)
    let previousArea=Infinity
    for(const pressure of [28,35,38,40]){
      wheel.gasTemp=(roadTemperature+273.15)*(pressure*psi+atmosphereKPa)/(28*psi+atmosphereKPa)-273.15
      footprint(wheel)
      near(wheel.pressureKPa/psi,pressure)
      assert(wheel.contactArea<previousArea)
      previousArea=wheel.contactArea
    }
  }
  near(wheels[0].shoulderBias,wheels[1].shoulderBias)
  near(wheels[2].shoulderBias,wheels[3].shoulderBias)
  assert(wheels[0].shoulderBias>wheels[2].shoulderBias)
}

let toeSamples=0
for(const car of cars)for(const wet of [false,true]){
  const setup=chassis(car,wet,track.id),{wheels}=setup
  const totalToe=car.id===46?Math.PI/1800:0
  for(const wheel of wheels){
    near(wheel.staticToe,-wheel.side*totalToe/2)
    near(wheel.steer,wheel.staticToe)
    near(wheel.toeDamage,0)
  }
  if(!totalToe)continue
  const driver={wheels,car,setup,speed:20,steer:0}
  for(const steer of [0,-0.18,0.18])for(const corner of [-1,0,1,2,3]){
    driver.steer=steer
    const damage={front:0,rear:0,left:0,right:0,corners:[0,0,0,0]}
    if(corner>=0)damage.corners[corner]=0.42
    for(const wheel of wheels)cornerDamage(wheel,damage)
    const curvature=steerWheels(driver)
    bodyMotion(driver,car,setup)
    for(const wheel of wheels){
      const turn=wheel.front?Math.atan(Math.tan(steer)/(1-wheel.offset*curvature)):0
      const delta=wheel.corner===corner?wheel.side*0.008*(0.42-0.08)/0.92*(wheel.front?1:-0.24):0
      near(wheel.toeDamage,delta)
      near(wheel.staticToe,-wheel.side*totalToe/2)
      near(wheel.steer,turn-wheel.side*totalToe/2+delta)
      if(!steer&&!delta)near(wheel.camber,wheel.staticCamber)
      toeSamples++
    }
  }
}
console.log(`${toeSamples} Blackwing static toe, Ackermann and damage combinations passed.`)

let backingRpmSamples=0
for(const index of [23,35,36,39,44,55]){
  const car=cars[index],setup=chassis(car,false,track.id)
  for(const flat of [-1,0,1,2,3]){
    const wheels=setup.wheels.map(wheel=>({...wheel}))
    let scale=1
    if(flat>=0){
      const wheel=wheels[flat]
      wheel.leakRate=0.03
      wheel.lostCharge=0.62*(wheel.charge-wheel.atmosphereKPa/(wheel.gasTemp+273.15))
      footprint(wheel)
      const share=(wheel.front?setup.drivenFront:1-setup.drivenFront)/2
      scale=1/(1+share*(wheel.radius/wheel.rollingRadius-1))
    }
    const idle=car.id===23?1200/car.rpm:0.114
    for(const frequency of [60,120,240]){
      const energy=powerStorage(car,track.id)
      const sim={car,setup,wheels,energy,speed:-7,gear:1,rev:0.32,shift:0,manualHold:0,handTravel:0,boost:0,turbine:0,settings:{damage:false}}
      const redline=index===36?7100*Math.PI*0.351/(30*3.700*3.383):14
      near(setup.reverseRedline??14,redline)
      const target=energy?.road?.electricReverse?idle:7/(redline*scale)
      for(let frame=0;frame<frequency;frame++)assert(powertrain(sim,1/frequency,0.2,true)<0)
      near(sim.rev,target)
      sim.reverseCoast=true
      for(let frame=0;frame<frequency;frame++)assert(powertrain(sim,1/frequency,0,false)>=0)
      near(sim.rev,target)
      sim.speed=0
      for(let frame=0;frame<frequency;frame++)powertrain(sim,1/frequency,0,false)
      near(sim.rev,idle)
      sim.reverseCoast=false
      sim.speed=-7
      for(let frame=0;frame<frequency;frame++)powertrain(sim,1/frequency,0,false)
      near(sim.rev,Math.max(idle,7*3.6/(setup.gears[0]*car.limit*(energy?1:scale))))
      backingRpmSamples++
    }
  }
}
console.log(`${backingRpmSamples} non-CVT reverse and reverse-coast rpm samples passed.`)

let suvSamples=0
for(const [index,rim,frontAspect,rearAspect] of [[52,21,45,40],[53,22,40,35],[54,23,40,35]]){
  const car=cars[index]
  for(const wet of [false,true])for(const venue of ['AZ','MX']){
    const setup=chassis(car,wet,venue)
    const sim={car,setup,settings:settingsFor(wet),path:{track}}
    for(const original of setup.wheels){
      const aspect=original.front?frontAspect:rearAspect
      near(original.radius,rim*0.0127+original.tyreWidth*aspect/100)
      for(const speedKmh of [0,80,159,160,161,car.limit]){
        const speed=speedKmh/3.6
        let previousArea=0
        for(const ratio of [0.35,1,1.65]){
          const wheel={...original,load:ratio*original.staticLoad,rollingSpeed:speed,brakeHeat:0}
          footprint(wheel)
          near(wheel.pressureKPa,original.startPressureKPa)
          assert(wheel.contactArea>previousArea)
          previousArea=wheel.contactArea
          const drag=rollingResistance(sim,wheel)*wheel.load*speed
          tyreWork(sim,wheel,1/120,speed,0,drag)
          heat(sim,1/120,wheel)
          near(wheel.charge,original.charge)
          near(wheel.pressureKPa+wheel.atmosphereKPa,original.charge*(wheel.gasTemp+273.15))
          suvSamples++
        }
      }
    }
  }
}
for(const mass of [2560,2900,7160*0.45359237]){
  const {wheels,roadTemperature}=chassis({...cars[54],mass},false,'A01')
  for(const wheel of wheels){
    wheel.gasTemp=roadTemperature
    footprint(wheel)
    near(wheel.pressureKPa/psi,(wheel.front?44:50)*mass/(7160*0.45359237))
  }
}
console.log(`${suvSamples} SUV wheel fitment, speed and vertical load combinations plus 3 Sport SV mass estimates passed.`)

let trackPressureSamples=0
for(const wet of [false,true])for(const venue of ['AZ','A01','GB','ZA','MX']){
  const {wheels,optimum,roadTemperature,atmosphereKPa}=chassis(cars[51],wet,venue)
  const hotTemp=roadTemperature+(optimum-roadTemperature)*0.56+1
  for(const original of wheels){
    const target=original.front?230:220
    for(const fraction of [0.4,1,1.5]){
      const wheel={...original,load:original.staticLoad*fraction,gasTemp:hotTemp}
      footprint(wheel)
      near(wheel.pressureKPa,target)
      const area=wheel.contactArea
      wheel.gasTemp=roadTemperature
      footprint(wheel)
      assert(wheel.pressureKPa<original.startPressureKPa&&original.startPressureKPa<target)
      assert(wheel.contactArea>area)
      wheel.gasTemp=hotTemp+25
      footprint(wheel)
      near(wheel.pressureKPa,target+(target+atmosphereKPa)*25/(hotTemp+273.15))
      assert(wheel.contactArea<area)
      trackPressureSamples++
    }
  }
}
console.log(`${trackPressureSamples} IONIQ 5 N cold, track-hot and overheated tyre responses passed.`)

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

const roadCars=[33,34,35,36,37,39,44,45,46,49,51,55,56,57,58,59]
const tyreWidths={33:[275,335],35:[265,345],36:[255,285],39:[205,205],46:[275,305],51:[275,275],56:[235,235],57:[215,215],58:[185,185],59:[225,225]}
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
