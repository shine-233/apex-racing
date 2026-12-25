import assert from 'node:assert/strict'
import {cars} from './catalog.js'
import {Drive} from './drive.js'
import {powerStorage} from './energy.js'
import {bodyMotion,chassis,contactPatch,cornerDamage,footprint,heat,powertrain,rollingResistance,steerWheels,suspension,tyreCondition,tyreWork,wetGrip,wheelRotation} from './tyres.js'

const near=(actual,expected,tolerance=1e-10)=>assert(Math.abs(actual-expected)<=tolerance,`${actual} vs ${expected}`)
const settingsFor=wet=>({wet,wear:true})
const track={id:'GB',length:5891,width:7.5}
const road={grade:0,bank:0}
const psi=6.894757293

for(const [index,front,rear] of [[1,26.5,23],[2,26.5,23.5],[4,25,21]]){
  const {wheels}=chassis(cars[index],false,track.id)
  for(const wheel of wheels)near(wheel.startPressureKPa/psi,wheel.front?front:rear)
}
for(const index of [24,33,60,61]){
  const {wheels}=chassis(cars[index],false,track.id)
  for(const wheel of wheels)near(wheel.hotPressureKPa,250)
}

let altitudeSamples=0
const svLoadRatio=2560/(7160*0.45359237)
const coldSpecs=[
  [34,210,200],[36,230,230],[37,260,260],[38,230,280],[39,29*psi,29*psi],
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
  [24,0.447,[250,250],[285,335]],
  [33,0.398,[250,250],[275,335]],
  [34,0.42,[210,200],[235,295]],
  [37,0.512,[260,260],[255,275]],
  [38,0.417,[230,280],[215,255]],
  [39,0.52,[29*psi,29*psi],[205,205]],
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
  [58,0.617,[33*psi,32*psi],[185,185]],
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
      const hotTarget=index===24||index===33||index===51
      const cold=hotTarget?target-(target+atmosphereKPa)*(hotTemp-roadTemperature)/(hotTemp+273.15):target
      const staticLoad=car.mass*9.81*(original.front?frontShare:1-frontShare)/2
      const hot=hotTarget?target:cold+(cold+atmosphereKPa)*(hotTemp-roadTemperature)/(roadTemperature+273.15)
      near(original.tyreWidth,width)
      if(index===24||index===33){
        const rim=(index===24?19:20)+axle
        near(original.radius,rim*0.0127+width*(original.front?0.35:0.30))
        assert(cold>=200&&cold<=240)
        const camber=original.staticCamber*180/Math.PI
        assert(camber>=-3-1e-10&&camber<=-1.5+1e-10)
      }
      if(index===34)near(original.radius,20*0.0127+width*0.35,0.0005)
      if(index===39){
        near(car.mass,2368*0.45359237,0.5)
        near(original.radius,17*0.0127+width*0.45,0.0005)
      }
      if(index===44)near(original.radius,original.front?19*0.0127+width*0.35:20*0.0127+width*0.30)
      if(index===46)near(original.radius,19*0.0127+width*(original.front?0.35:0.30))
      if(index===56)near(original.radius,19*0.0127+width*0.35)
      if(index===57||index===59)near(original.radius,18*0.0127+width*0.40)
      if(index===58)near(original.radius,16*0.0127+width*0.55)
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

const straightPoints=Array.from({length:120},(_,station)=>({x:0,y:0,z:-station*3,rx:1,rz:0,yaw:0,bank:0,grade:0,curve:0}))
const straight={track:{width:7,length:360},step:3,count:120,points:straightPoints,get:station=>straightPoints[(station%120+120)%120]}
let spyderSamples=0
for(const wet of [false,true])for(const frequency of [60,120,240]){
  const car=cars[29],driver=new Drive(straight,car,{wet,damage:false})
  const hubHeight=0.43*(20*0.0127+0.265*0.35)+0.57*(21*0.0127+0.325*0.30)
  near(driver.setup.frontShare,0.43)
  near(driver.setup.cg,hubHeight)
  for(const wheel of driver.wheels)near(wheel.staticLoad,1674*9.81*(wheel.front?0.43:0.57)/2)
  for(const longitudinal of [-8,0,8])for(const lateral of [-7,0,7]){
    driver.longTransfer=longitudinal
    driver.sideTransfer=lateral
    contactPatch(driver,1/frequency,straightPoints[0],0,0)
    const [frontLeft,frontRight,rearLeft,rearRight]=driver.wheels.map(wheel=>wheel.cornerLoad)
    const change=1674*longitudinal*hubHeight/2.73
    near(frontLeft+frontRight,1674*9.81*0.43-change,1e-8)
    near(rearLeft+rearRight,1674*9.81*0.57+change,1e-8)
    const rollMoment=((frontLeft-frontRight)*1.664+(rearLeft-rearRight)*1.612)/2
    near(rollMoment,1674*lateral*hubHeight,1e-8)
    spyderSamples++
  }
}
console.log(`${spyderSamples} 918 Spyder axle loads and longitudinal and lateral moments passed.`)

let resetPressureSamples=0
for(const index of [35,36,46,58])for(const wet of [false,true])for(const corner of [0,1,2,3]){
  const driver=new Drive(straight,cars[index],{wet,damage:true})
  const wheel=driver.wheels[corner]
  const healthy={...wheel}
  driver.damage.corners=[0,0,0,0]
  driver.damage.corners[corner]=1
  driver.reset(true)
  near(wheel.leakRate,0.045)
  near(wheel.pressureLoss,0)
  const retained=0.64*wheel.pressureKPa/(wheel.gasTemp+273.15)
  wheel.lostCharge=retained
  for(const enabled of [true,false,true]){
    driver.settings.damage=enabled
    wheel.load=0
    footprint(wheel)
    wheel.rimStrike=1
    wheel.rimStrikePeak=1
    driver.reset(true)
    near(wheel.leakRate,enabled?0.045:0)
    near(wheel.lostCharge,retained)
    near(wheel.pressureLoss,enabled?0.64:0)
    near(wheel.pressureKPa,healthy.pressureKPa*(enabled?0.36:1))
    near(wheel.load,wheel.staticLoad)
    near(wheel.rimStrike,0)
    near(wheel.rimStrikePeak,0)
    near(wheel.steer,healthy.staticToe+(enabled?wheel.side*0.008*(wheel.front?1:-0.24):0))
    if(enabled){
      assert(wheel.contactArea>healthy.contactArea)
      assert(wheel.rollingRadius<healthy.rollingRadius)
    }else{
      near(wheel.contactArea,healthy.contactArea)
      near(wheel.rollingRadius,healthy.rollingRadius)
    }
    for(const other of driver.wheels)if(other.corner!==corner){
      near(other.leakRate,0)
      near(other.lostCharge,0)
      near(other.steer,other.staticToe)
    }
    resetPressureSamples++
  }
}
console.log(`${resetPressureSamples} immediate pressure, rim and steering resets before the next frame passed.`)

let leakSamples=0
for(const index of [1,36,58])for(const wet of [false,true]){
  const car=cars[index],setup=chassis(car,wet,wet?'MX':'A01'),ambient=setup.roadTemperature
  const sim={car,setup,settings:settingsFor(wet)}
  for(const damage of [0.43,0.43+1e-13,0.715,1])for(const frequency of [60,120,240]){
    for(const [speed,load,flex] of [[0,1,1],[42,0,1],[21,0.5,1.1],[42,1,1.4],[63,1.5,1.4]]){
      const wheel={...setup.wheels[0],temperature:ambient,innerTemp:ambient,outerTemp:ambient,gasTemp:ambient,
        brakeTemp:ambient,rollingSpeed:speed,rimSpeed:speed,tyreHeat:0,brakeHeat:0}
      wheel.load*=load
      cornerDamage(wheel,{front:0,rear:0,left:0,right:0,corners:[damage,0,0,0]})
      footprint(wheel)
      const pressure=wheel.pressureKPa
      const level=(damage-0.43)/0.57,rate=level*(0.009+0.036*level)
      for(let frame=0;frame<frequency;frame++)heat(sim,1/frequency,wheel)
      const loss=-0.84*Math.expm1(-rate*flex)
      near(wheel.pressureLoss,loss,Math.max(1e-30,loss*1e-11))
      near(wheel.pressureKPa,pressure*(1-loss))
      near(wheel.temperature,ambient)
      near(wheel.gasTemp,ambient)
      leakSamples++
    }
  }
}
console.log(`${leakSamples} isothermal leaks at the damage threshold and under varying wheel loads passed.`)

let cancellationSamples=0
for(const wet of [false,true])for(const frequency of [60,120,240])for(const corner of [0,1]){
  const driver=new Drive(straight,cars[46],{race:true,wet,damage:true})
  const rival=driver.rivals[0]
  driver.rivals.length=1
  driver.traffic=[rival,driver.player]
  driver.clock=1
  driver.limits.fill(100)
  const original=driver.wheels[corner].staticToe
  const damage=0.08+0.92*Math.abs(original)/0.008
  for(const enabled of [true,false]){
    driver.settings.damage=enabled
    Object.assign(rival,{distance:60,speed:38,side:0,target:0,plan:5})
    rival.damage.corners=[0,0,0,0]
    rival.damage.corners[corner]=damage
    driver.updateOpponents(1/frequency)
    const wheel=rival.wheels[corner],other=rival.wheels[corner^1]
    const player=driver.wheels[corner]
    driver.damage.corners=[...rival.damage.corners]
    cornerDamage(player,enabled?driver.damage:null)
    steerWheels(driver)
    near(player.staticToe,original)
    near(wheel.staticToe,original)
    near(wheel.toeDamage,enabled?-original:0)
    near(player.steer,enabled?0:original)
    near(wheel.steer,player.steer)
    near(other.steer,-original)
    cornerDamage(player,enabled?null:driver.damage)
    driver.steer=0.12
    steerWheels(driver)
    driver.reset(true)
    near(player.steer,enabled?0:original)
    near(player.staticToe,original)
    near(player.toeDamage,enabled?-original:0)
    assert(other.scrubDrag>0)
    if(enabled){
      near(wheel.scrubDrag,0)
      near(wheel.scrubForce,0)
      assert(wheel.tyreHeat<other.tyreHeat)
    }else near(wheel.scrubDrag,other.scrubDrag)
    cancellationSamples++
  }
}
console.log(`${cancellationSamples} Blackwing player/rival toe cancellation and restoration cases passed.`)

let toeFeedbackSamples=0
for(const wet of [false,true])for(const frequency of [60,120,240])for(const speed of [-7,-2,2,7,28]){
  const run=(corner,enabled)=>{
    const driver=new Drive(straight,cars[46],{wet,damage:enabled,stability:false})
    driver.speed=speed
    driver.damage.corners=[0,0,0,0]
    if(corner>=0)driver.damage.corners[corner]=0.42
    contactPatch(driver,1/frequency,straightPoints[0],0,0)
    return driver
  }
  const healthy=run(-1,true),disabled=run(0,false),left=run(0,true),right=run(1,true)
  for(const channel of ['steeringTorque','steeringPull','lateral','yawRate']){
    near(healthy[channel],0)
    near(disabled[channel],0)
    near(left[channel],-right[channel])
  }
  near(left.accel,right.accel)
  near(disabled.accel,healthy.accel)
  assert(Math.abs(left.steeringTorque)>1e-5)
  for(const offset of [0,2]){
    const first=healthy.wheels[offset],second=healthy.wheels[offset+1]
    near(first.steer,-second.steer)
    near(first.tyreHeat,second.tyreHeat)
    near(first.forceLat,-second.forceLat)
    near(first.hubSpeed,speed*Math.cos(first.staticToe))
  }
  toeFeedbackSamples++
}
console.log(`${toeFeedbackSamples} Blackwing straight-line and mirrored toe feedback cases passed.`)

const reverseGearing={
  29:[9150,0.354,3.09,3.55],33:[9000,0.353,4.30,3.42],
  36:[7100,0.351,3.700,3.383],37:[7000,0.328,3.154,3.712],38:[8450,0.318,4.235,3.186],
  39:[7500,0.300,2.866,4.696],41:[7900,0.318,28/22*31/8,32/16],42:[8500,0.323,34/7,38/11],
  44:[7200,0.331,3.15,3.48],45:[6800,0.354,3.20,3.32],46:[6600,0.324,3.73,3.11],
  52:[6800,0.382,3.20,3.32],53:[6800,0.38,2.95,3.32],54:[7200,0.389,3.73,3.99],
  55:[7000,0.313,3.842,3.757],56:[6700,0.316,4.166,2.900],57:[6500,0.308,1,13.44],
  60:[9000,0.350,4.19,3.42],61:[9000,0.350,4.19,3.42]
}
const punctures=[[],[0],[1],[2],[3],[0,1],[2,3],[0,2],[1,3],[0,3],[1,2]]
function puncturedWheels(setup,corners){
  const wheels=setup.wheels.map(wheel=>({...wheel}))
  for(const [position,corner] of corners.entries()){
    const wheel=wheels[corner]
    wheel.leakRate=0.03
    const loss=position===0?0.62:0.35
    wheel.lostCharge=loss*wheel.pressureKPa/(wheel.gasTemp+273.15)
    footprint(wheel)
    near(wheel.pressureLoss,loss)
  }
  return wheels
}

function averageHandover(remaining,span){
  const level=phase=>{
    const ramp=Math.min(1,4*Math.max(0,Math.min(phase,1-phase)))
    return ramp*ramp*(3-2*ramp)
  }
  const start=remaining-span
  let total=0
  for(const [begin,end] of [[0,0.25],[0.25,0.75],[0.75,1]]){
    const left=Math.max(start,begin)
    const right=Math.min(remaining,end)
    if(right>left)total+=(right-left)*(level(left)+4*level((left+right)/2)+level(right))/6
  }
  return total/span
}

let handoverSamples=0
for(const index of [27,33,36,56,57,60,61])for(const wet of [false,true]){
  const car=cars[index],setup=chassis(car,wet,track.id)
  const minimum=1-(1-setup.shiftTorque)*4/3
  const stages=[1,0.875,0.75,0.5,0.25,0.125,0]
  for(const corners of punctures){
    const wheels=puncturedWheels(setup,corners)
    const rotation=wheels.reduce((sum,wheel)=>sum+wheel.radius/wheel.rollingRadius*(wheel.front?setup.drivenFront:1-setup.drivenFront)/2,0)
    const speed=0.72*setup.gears[1]*car.limit/(3.6*rotation)
    for(const frequency of [60,120,240])for(const remaining of stages){
      const step=1/frequency
      const expected=1-(1-minimum)*averageHandover(remaining,step/setup.shiftTime)
      const sim={car,setup,wheels,gear:2,manualHold:1,shift:remaining*setup.shiftTime+step,rev:0.72,speed,boost:0.7,turbine:0.7,settings:{damage:false}}
      const full=powertrain({...sim,setup:{...setup,shiftTorque:1}},step,1,false)
      const delivered=powertrain(sim,step,1,false)
      assert(full>0)
      near(delivered/full,expected)
      near(sim.rev,0.72)
      handoverSamples++
    }
  }
}
console.log(`${handoverSamples} clutch handover torque factors with asymmetric tyre pressure passed.`)

let kickdownSamples=0
for(const wet of [false,true])for(const frequency of [60,120,240]){
  const car=cars[26],setup=chassis(car,wet,track.id)
  for(const corners of punctures)for(const spinning of [2,3]){
    const wheels=puncturedWheels(setup,corners)
    const rotation=wheels.map(wheel=>wheel.radius/wheel.rollingRadius)
    for(const offset of [-0.001,0.001]){
      const threshold=(0.95+offset)*setup.gears[1]*car.limit/3.6
      const speed=(2*threshold-9*rotation[spinning])/(rotation[2]+rotation[3])
      for(const wheel of wheels){
        wheel.hubSpeed=speed
        wheel.overspeed=wheel.corner===spinning?9:0
        wheel.rimSpeed=speed+wheel.overspeed
      }
      const sim={car,setup,wheels,gear:9,manualHold:0,shift:0,rev:0.4,speed,boost:1,settings:{damage:false}}
      powertrain(sim,1/frequency,1,false)
      assert.equal(sim.gear,offset>0?3:2)
      const target=threshold*3.6/(car.limit*setup.gears[sim.gear-1])
      near(sim.rev,0.4+(target-0.4)*(1-Math.exp(-28/frequency)))
      kickdownSamples++
    }
  }
}
console.log(`${kickdownSamples} Jesko kickdown thresholds with wheelspin and pressure loss passed.`)

let paddleGuardSamples=0
for(const index of [0,15,26,30])for(const wet of [false,true])for(const frequency of [60,120,240]){
  const car=cars[index],setup=chassis(car,wet,track.id)
  for(const corners of punctures)for(const spinning of [2,3]){
    const wheels=puncturedWheels(setup,corners)
    const rotation=wheels.map(wheel=>wheel.radius/wheel.rollingRadius)
    const first=setup.gears[0]*car.limit/3.6
    for(const target of [0.987,0.989]){
      const speed=0.82*first*2/(rotation[2]+rotation[3])
      for(const wheel of wheels){
        wheel.hubSpeed=speed
        wheel.overspeed=wheel.corner===spinning?(target-0.82)*first*2/rotation[spinning]:0
        wheel.rimSpeed=speed+wheel.overspeed
      }
      for(const manual of [true,false]){
        const sim={car,setup,wheels,gear:2,manualHold:0,shift:0,rev:0.56,speed,boost:1,settings:{damage:false}}
        powertrain(sim,1/frequency,0.45,false,manual?-1:0)
        const accepted=target<0.988
        assert.equal(sim.gear,accepted?1:2)
        near(sim.shift,accepted?setup.shiftTime:0)
        near(sim.manualHold,accepted&&manual?2.5:0)
        paddleGuardSamples++
      }
    }
  }
}
console.log(`${paddleGuardSamples} paddle and automatic downshifts respected driven-axle speed at the rev limit.`)

let chironShifts=0
for(const wet of [false,true])for(const frequency of [60,120,240]){
  const car=cars[27],setup=chassis(car,wet,track.id)
  near(setup.gears[5]*car.limit,415)
  for(const corners of punctures){
    const wheels=puncturedWheels(setup,corners)
    const rotation=wheels.reduce((sum,wheel)=>sum+wheel.radius/wheel.rollingRadius*(wheel.front?setup.drivenFront:1-setup.drivenFront)/2,0)
    for(const velocity of [402.99,403.01]){
      const sim={car,setup,wheels,gear:6,manualHold:0,shift:0,rev:velocity/415,speed:velocity/(3.6*rotation),boost:1,settings:{damage:false}}
      powertrain(sim,1/frequency,1,false)
      assert.equal(sim.gear,velocity>403?7:6)
      near(sim.shift,velocity>403?setup.shiftTime:0)
      if(sim.gear===6)near(sim.rev,velocity/415)
      chironShifts++
    }
  }
}
console.log(`${chironShifts} Chiron Super Sport shifts near the sixth-gear threshold passed.`)

let backingRpmSamples=0
for(const index of [23,35,0,...Object.keys(reverseGearing).map(Number)]){
  const car=cars[index],setup=chassis(car,false,track.id)
  const gearing=reverseGearing[index]
  const [rpm,radius,finalDrive,reverseRatio]=gearing??[]
  const redline=gearing?rpm*Math.PI*radius/(30*finalDrive*reverseRatio):14
  near(setup.reverseRedline,redline)
  if(index===0)delete setup.reverseRedline
  for(const corners of punctures){
    const wheels=puncturedWheels(setup,corners)
    const rotation=wheels.map(wheel=>wheel.radius/wheel.rollingRadius)
    const scale=[23,29,35].includes(index)?1:2/((rotation[0]+rotation[1])*setup.drivenFront+(rotation[2]+rotation[3])*(1-setup.drivenFront))
    const idle=car.id===23?1200/car.rpm:0.114
    for(const frequency of [60,120,240])for(const speed of [0.8,7,10]){
      const energy=powerStorage(car,track.id)
      const sim={car,setup,wheels,energy,speed:-speed,gear:1,rev:0.32,shift:0,manualHold:0,handTravel:0,boost:0,turbine:0,settings:{damage:false}}
      const throttle=0.2
      const target=energy?.road?.electricReverse?idle:Math.max(idle,speed/(redline*scale))
      const engaged=energy?.road?.electricReverse?idle:Math.max(target,idle+throttle*(setup.torque?0.414:0.319))
      for(let frame=0;frame<frequency;frame++)assert(powertrain(sim,1/frequency,throttle,true)<0)
      near(sim.rev,engaged)
      sim.reverseCoast=true
      for(let frame=0;frame<frequency;frame++)assert(powertrain(sim,1/frequency,0,false)>=0)
      near(sim.rev,target)
      sim.speed=0
      for(let frame=0;frame<frequency;frame++)powertrain(sim,1/frequency,0,false)
      near(sim.rev,idle)
      sim.reverseCoast=false
      sim.speed=-speed
      for(let frame=0;frame<frequency;frame++)powertrain(sim,1/frequency,0,false)
      near(sim.rev,Math.max(idle,speed*3.6/(setup.gears[0]*car.limit*scale)))
      backingRpmSamples++
    }
  }
}
console.log(`${backingRpmSamples} non-CVT reverse and reverse-coast rpm samples passed.`)

const cvtSpecs=[
  [58,2.53,2.71,4.62,0.294,6600],
  [59,2.48,2.60,4.76,0.308,6100]
]
let loadTransferSamples=0,reverseForceSamples=0
for(const [index,low,reverse,finalDrive,radius,peak] of cvtSpecs)for(const wet of [false,true]){
  const car=cars[index],setup=chassis(car,wet,wet?'MX':'A01')
  const directSpeed=car.rpm*Math.PI*radius/(30*finalDrive)
  near(setup.reverseRedline,directSpeed/reverse)
  for(const frequency of [60,120,240])for(const corners of punctures){
    const wheels=puncturedWheels(setup,corners)
    const sim={car,setup,wheels,gear:1,rev:0.114,shift:0,manualHold:0,handTravel:0,settings:{damage:false}}
    for(const transfer of [0,0.6,1,-1,-0.6,0]){
      let rotation=0
      for(const wheel of wheels){
        const ratio=1+wheel.side*transfer
        wheel.load=wheel.staticLoad*ratio
        footprint(wheel)
        const fault=corners.indexOf(wheel.corner)
        const loss=fault===0?0.62:fault===1?0.35:0
        const fraction=1-0.075*loss**2*Math.min(ratio,1.2)
        near(wheel.rollingRadius,wheel.radius*fraction)
        if(wheel.front)rotation+=0.5/fraction
        if(!ratio)near(wheel.contactArea,0)
      }
      const step=1/frequency
      sim.speed=-9
      sim.reverseCoast=false
      for(let frame=0;frame<frequency;frame++)assert(powertrain(sim,step,0.3,true)<0)
      near(sim.rev,9*reverse*rotation/directSpeed)
      near(sim.cvtRatio,low)
      const efficiency=index===58?0.853:0.857
      const wheelForce=reverse*finalDrive*rotation*efficiency*setup.densityRatio/radius
      const anchors=index===58?[[1800,115],[2800,137],[3750,148]]:[[1900,139],[2800,160],[3900,170.8]]
      for(const [rpm,torque] of anchors){
        const speed=rpm*Math.PI*radius/(30*finalDrive*reverse*rotation)
        const sample={...sim,speed:-speed,rev:rpm/car.rpm}
        const force=0.3*Math.min(car.mass*4.2,torque*wheelForce)*Math.min(1,(12-speed)/2)
        near(powertrain(sample,step,0.3,true),-force,1e-8)
        sample.damage={total:0.2,front:0.4,rear:0.1}
        sample.settings={damage:true}
        near(powertrain(sample,step,0.3,true),-force*(1-0.2*0.12-0.4*0.22-0.1*0.08),1e-8)
        sample.settings={damage:false}
        near(powertrain(sample,step,0.3,true),-force,1e-8)
        reverseForceSamples++
      }
      for(const speed of [12,13])near(powertrain({...sim,speed:-speed},step,1,true),0)
      sim.reverseCoast=true
      for(let frame=0;frame<frequency;frame++)assert(powertrain(sim,step,0,false)>=0)
      near(sim.rev,9*reverse*rotation/directSpeed)
      near(sim.cvtRatio,low)
      sim.speed=0
      for(let frame=0;frame<frequency;frame++)powertrain(sim,step,0,false)
      near(sim.rev,0.114)
      sim.reverseCoast=false
      sim.speed=30
      for(let frame=0;frame<5*frequency;frame++)powertrain(sim,step,1,false)
      near(sim.cvtRatio,peak/car.rpm*directSpeed/(30*rotation),1e-8)
      near(sim.rev,peak/car.rpm,1e-8)
      loadTransferSamples++
    }
  }
}
console.log(`${loadTransferSamples} CVT load shifts, wheel lifts and reverse-to-drive transitions passed.`)
console.log(`${reverseForceSamples} CVT reverse force limits, damage losses and restoration cases passed.`)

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

const sectionSpecs=[
  [24,19,20],[29,20,21],[35,20,21],[36,20,20],[38,17,17],[45,22,22],
  [46,19,19],[52,21,21],[54,23,23],[55,19,19],[58,16,16],[59,18,18]
]
let clearanceSamples=0
for(const [index,front,rear] of sectionSpecs)for(const wet of [false,true]){
  const setup=chassis(cars[index],wet,track.id)
  for(const original of setup.wheels){
    const rim=(original.front?front:rear)*0.0127
    near(original.rimRadius,rim)
    near(original.sectionHeight,original.radius-rim)
    for(const load of [0,0.5,1,1.6]){
      let previous=Infinity
      for(const loss of [0,0.25,0.6,0.84]){
        const wheel={...original,load:load*original.staticLoad,leakRate:0.03}
        wheel.lostCharge=loss*wheel.pressureKPa/(wheel.gasTemp+273.15)
        footprint(wheel)
        near(wheel.loadedSectionHeight,wheel.loadedRadius-rim)
        assert(wheel.rimClearance<=previous&&wheel.rimClearance>=0.003)
        const strike=rise=>{
          const sample={...wheel}
          suspension(sample,setup,1/240,rise,sample.load)
          return sample.rimStrike
        }
        near(strike(wheel.rimClearance),0)
        near(strike(wheel.rimClearance+wheel.sectionHeight*0.15),loss/2)
        near(strike(wheel.rimClearance+wheel.sectionHeight*0.4),loss)
        previous=wheel.rimClearance
        clearanceSamples++
      }
    }
  }
}
for(const index of [1,6,15,41]){
  const setup=chassis(cars[index],false,track.id)
  for(const wheel of setup.wheels){
    assert.equal(wheel.rimRadius,null)
    wheel.leakRate=0.03
    wheel.lostCharge=0.65*wheel.pressureKPa/(wheel.gasTemp+273.15)
    footprint(wheel)
    near(wheel.rimClearance,Math.max(0.003,0.112*wheel.radius-(wheel.radius-wheel.loadedRadius)))
  }
}
console.log(`${clearanceSamples} loaded sidewall heights and rim strikes plus racing fallback clearances passed.`)

let strikeSteps=0,distinctPeaks=0
for(const index of [1,24,35,36,46,52,58])for(const wet of [false,true]){
  const setup=chassis(cars[index],wet,track.id)
  for(const original of setup.wheels)for(const loss of [0.25,0.6,0.84])for(const frequency of [60,120]){
    const wheel={...original,leakRate:0.03}
    wheel.lostCharge=loss*wheel.pressureKPa/(wheel.gasTemp+273.15)
    footprint(wheel)
    const reference={...wheel}
    const steps=240/frequency
    const rise=wheel.rimClearance+0.011
    for(const [height,load] of [[rise,1.6],[rise,1],[0,0.5],[0,0],[rise,1.4]]){
      const force=wheel.staticLoad*load
      let sum=0,peak=0
      wheel.rimStrikePeak=0
      for(let step=0;step<steps;step++){
        suspension(reference,setup,1/240,height,force)
        sum+=reference.rimStrike
        peak=Math.max(peak,reference.rimStrike)
      }
      suspension(wheel,setup,1/frequency,height,force)
      near(wheel.rimStrike,sum/steps)
      near(wheel.rimStrikePeak,peak)
      if(peak>sum/steps+0.01)distinctPeaks++
      for(const field of ['bump','bumpVelocity','compression','velocity','load','contactArea','loadedRadius','rimClearance'])near(wheel[field],reference[field])
      strikeSteps++
    }
  }
}
assert(distinctPeaks>0)
console.log(`${strikeSteps} rim impact averages and peak loads matched individual 240 Hz suspension steps.`)

let profileSamples=0
for(const index of [45,46,52,54,56])for(const wet of [false,true]){
  const setup=chassis(cars[index],wet,track.id)
  for(const original of setup.wheels)for(const load of [0.5,1,1.5]){
    const samples=[-1,0,1].map(change=>{
      const rimRadius=original.rimRadius+change*0.0127
      const wheel={...original,rimRadius,sectionHeight:original.radius-rimRadius,load:load*original.staticLoad,leakRate:0.03}
      wheel.lostCharge=0.4*wheel.pressureKPa/(wheel.gasTemp+273.15)
      footprint(wheel)
      return wheel
    })
    const [tall,stock,short]=samples
    const rise=stock.rimClearance+stock.sectionHeight*0.15
    for(const wheel of samples){
      near(wheel.loadedRadius,stock.loadedRadius)
      near(wheel.contactArea,stock.contactArea)
    }
    assert(tall.rimClearance>stock.rimClearance&&stock.rimClearance>short.rimClearance)
    for(const wheel of samples)suspension(wheel,setup,1/240,rise,wheel.load)
    assert(tall.rimStrike<stock.rimStrike&&stock.rimStrike<short.rimStrike)
    near(stock.rimStrike,0.2)
    profileSamples++
  }
}
console.log(`${profileSamples} matched-load plus and minus one-inch rim comparisons passed.`)

let airborneSamples=0
for(const index of [33,35,36,46,58,59])for(const wet of [false,true]){
  const setup=chassis(cars[index],wet,track.id)
  for(const original of setup.wheels)for(const frequency of [60,120,240])for(const direction of [-1,1]){
    const step=1/frequency,speed=direction*22
    const inertia=(original.staticLoad/9.81*0.046+6)*original.radius**2
    for(const loss of [0,0.4,0.84]){
      const wheel={...original,leakRate:0.03}
      wheel.lostCharge=loss*wheel.pressureKPa/(wheel.gasTemp+273.15)
      footprint(wheel)
      const loaded=wheel.rollingRadius
      wheelRotation(wheel,step,speed,speed)
      near(wheel.rotationRate,speed/loaded)
      wheel.load=0
      footprint(wheel)
      near(wheel.rollingRadius,wheel.radius)
      near(wheel.contactArea,0)
      const free=speed/loaded*Math.exp(-0.12*step)
      for(const fraction of [0,0.35,1.1]){
        const sample={...wheel}
        const brake=fraction*Math.abs(free)*inertia/(sample.radius*step)
        wheelRotation(sample,step,speed,0,brake)
        // Independent integrating-factor solution and Simpson quadrature
        // for work done up to stopping. Air drag heats neither disc nor pad.
        const w0=Math.abs(speed/loaded),alpha=brake*sample.radius/inertia
        const stop=alpha?Math.log1p(.12*w0/alpha)/.12:Infinity
        const duration=Math.min(step,stop)
        const omega=t=>Math.max(0,Math.exp(-.12*t)*(w0-alpha*Math.expm1(.12*t)/.12))
        const final=step>=stop?0:Math.sign(speed)*omega(step)
        let integral=0
        for(let i=0;i<=16;i++)integral+=(i===0||i===16?1:i%2?4:2)*omega(duration*i/16)
        const displacement=duration*integral/48
        near(sample.rotationRate,final)
        near(sample.rimSpeed,final*wheel.radius)
        near(sample.rotorLoss*step,brake*sample.radius*displacement,1e-8)
        near(sample.spin,wheel.spin-Math.sign(speed)*displacement,1e-8)
        sample.load=sample.staticLoad
        footprint(sample)
        near(sample.rollingRadius,loaded)
        wheelRotation(sample,step,speed,speed)
        near(sample.rotationRate,speed/loaded)
        near(sample.landingSerial,1)
        near(sample.rotorLoss,0)
        airborneSamples++
      }
    }
  }
}
console.log(`${airborneSamples} wheel lift, braking energy and recontact cases at varying pressures passed.`)

let transientLoadSamples=0
for(const index of [1,26,35,36,46,58])for(const wet of [false,true]){
  const setup=chassis(cars[index],wet,track.id)
  for(const original of setup.wheels)for(const frequency of [60,120,240])for(const loss of [0,0.4,0.84]){
    const wheel={...original,leakRate:loss?0.03:0}
    wheel.lostCharge=loss*wheel.pressureKPa/(wheel.gasTemp+273.15)
    footprint(wheel)
    const trial=load=>{
      suspension(wheel,setup,1/frequency,0,wheel.staticLoad*load)
      const reference={...wheel}
      footprint(reference)
      for(const field of ['contactArea','contactLength','rollingRadius','loadedRadius','rimClearance'])near(wheel[field],reference[field])
      near(wheel.pressureLoss,loss)
      const deflection=Math.min(original.radius*0.075,original.runFlatHeight?original.runFlatHeight*0.22:Infinity)
      const radius=original.radius-deflection*loss**2*Math.min(1.2,load)
      near(wheel.rollingRadius,radius)
      if(load){
        const start=wheel.spin
        wheelRotation(wheel,1/frequency,24,24)
        near((start-wheel.spin)*radius*frequency,24)
      }
      transientLoadSamples++
    }
    for(const load of [0.5,1,1.6]){
      trial(0)
      near(wheel.contactArea,0)
      near(wheel.rollingRadius,wheel.radius)
      trial(load)
      assert(wheel.contactArea>0)
      if(loss)assert(wheel.rollingRadius<wheel.radius)
    }
    if(loss)for(const load of [0.4,1.2,2,0.7,1])trial(load)
  }
}
console.log(`${transientLoadSamples} wheel lift, touchdown and puncture footprints matched the current suspension load.`)

const roadCars=cars.filter(car=>'HSDEUB'.includes(car.type))
const tyreWidths={
  23:[265,325],24:[285,335],25:[245,315],26:[265,325],27:[285,355],28:[265,345],29:[265,325],
  30:[255,355],31:[235,315],32:[275,315],33:[275,335],34:[235,295],35:[265,345],36:[255,285],
  37:[255,275],38:[215,255],39:[205,205],44:[275,285],45:[285,285],46:[275,305],47:[265,305],
  48:[265,305],49:[265,295],50:[320,320],51:[275,275],52:[285,315],53:[285,315],54:[285,305],
  55:[265,265],56:[235,235],57:[215,215],58:[185,185],59:[225,225],60:[255,315],61:[255,315]
}
const trackPath={track:{...track,city:false}}
let pressureDragSamples=0,coldGripSamples=0
for(const car of roadCars)for(const wet of [false,true]){
  const index=car.id,setup=chassis(car,wet,track.id),{optimum,roadTemperature,wheels}=setup
  const sim={car,settings:settingsFor(wet),setup,path:trackPath}
  for(const original of wheels){
    const axle=original.front?0:1
    near(original.tyreWidth*1000,tyreWidths[index][axle])
    near(original.radius,car.wheels[axle][2])
    near(2*Math.abs(original.offset),car.wheels[axle][0])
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

let conductionSamples=0
for(const index of [24,29,36,46,58,59])for(const wet of [false,true]){
  const car=cars[index],setup=chassis(car,wet,wet?'MX':'A01')
  const sim={car,settings:settingsFor(wet),setup,path:trackPath}
  for(const original of setup.wheels)for(const frequency of [60,120,240])for(const loss of [0,0.6]){
    const step=1/frequency
    const run=brakeTemp=>{
      const wheel={...original,rollingSpeed:32,rimSpeed:32,water:wet?0.55:0,brakeTemp,brakeHeat:90000,leakRate:loss?0.03:0}
      wheel.lostCharge=loss*wheel.pressureKPa/(wheel.gasTemp+273.15)
      footprint(wheel)
      const drag=rollingResistance(sim,wheel)*wheel.load*wheel.rollingSpeed
      tyreWork(sim,wheel,step,wheel.rollingSpeed,0,drag)
      heat(sim,step,wheel)
      near(wheel.temperature,(wheel.innerTemp+wheel.outerTemp)/2)
      near(wheel.pressureKPa,(wheel.charge-wheel.lostCharge)*(wheel.gasTemp+273.15)-wheel.atmosphereKPa)
      return wheel
    }
    const cool=run(70),hot=run(470)
    // Infer disc input before the tread sheds part of it to air and water
    // during the step. Simpson quadrature integrates the remaining fraction.
    const interval=(15+32*(0.53*setup.densityRatio+(wet?0.51:0)))*step/10400
    const retained=(1+4*Math.exp(-interval/2)+Math.exp(-interval))/6
    near((hot.temperature-cool.temperature)*10400/(step*retained),400*1.04,1e-6)
    near(hot.wear,cool.wear)
    assert(hot.gasTemp>cool.gasTemp&&hot.pressureKPa>cool.pressureKPa)
    assert(hot.contactArea<cool.contactArea)
    conductionSamples++
  }
}
console.log(`${conductionSamples} brake heat transfer, tyre pressure and footprint responses passed.`)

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
