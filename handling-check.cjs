const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const bundle=buildSync({
  stdin:{contents:`export {cars,tracks} from './catalog.js';export {Drive} from './drive.js';export {accountPower} from './energy.js';export {drsActivations,drsAllowed,straightLineTrim} from './aero.js';export {bodyMotion,contactPatch,roadProfile,groundGrip,rollingResistance,tyreCondition,tyreWork,heat,kerbZones,flatDrop,wetGrip,recordWaterTrail,powertrain} from './tyres.js'`,resolveDir:__dirname},
  bundle:true,platform:'node',format:'cjs',write:false
})
const runtime={exports:{}}
new Function('module','exports','require',bundle.outputFiles[0].text)(runtime,runtime.exports,require)
const {cars,tracks,Drive,bodyMotion,contactPatch,roadProfile,groundGrip,rollingResistance,tyreCondition,tyreWork,heat,kerbZones,flatDrop,wetGrip,powertrain}=runtime.exports
const {drsActivations,drsAllowed,straightLineTrim,accountPower,recordWaterTrail}=runtime.exports

const count=400,step=3,track={length:count*step,width:240}
const point=index=>({x:0,y:0,z:-index*step,yaw:0,rx:1,rz:0,bank:0,grade:0,curve:0})
const points=Array.from({length:count},(_,index)=>point(index))
const path={get:index=>points[index]??point(index),points,track,step,count}

for(const id of [36,44,45,46,52,53,54])assert.equal(new Drive(path,cars[id],{}).setup.brakes.material,'ceramic')

for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive(path,car,{wet})
  for(const wheel of sim.wheels){
    const capacity=sim.setup.brakes.capacity*(wheel.front?1.09:0.88)
    const ambient=sim.setup.roadTemperature
    const initial=540
    const expected=(initial-ambient)*16+6.8e-9*((initial+273.15)**4-(ambient+273.15)**4)
    Object.assign(wheel,{brakeTemp:initial,temperature:ambient})
    heat(sim,1/120,wheel)
    const removed=(initial-wheel.brakeTemp)*capacity
    const gained=(wheel.temperature-ambient)*10400
    assert(gained>0&&Math.abs((removed-gained)*120-expected)<1e-6)
    const parked=wheel.brakeTemp
    const cool=damage=>{
      Object.assign(wheel,{brakeTemp:initial,temperature:ambient,rollingSpeed:38,suspensionDamage:damage})
      heat(sim,1/120,wheel)
      return wheel.brakeTemp
    }
    const intact=cool(0),damaged=cool(1)
    assert(intact<damaged&&damaged<parked)
  }
}
console.log(`${cars.length} cars passed wet and dry brake-to-tyre conduction balance, forced cooling and damaged airflow`)

for(const car of cars)for(const frequency of [60,120,240]){
  function cooling(water,support){
    const sim=new Drive(path,car,{wet:true}),wheel=sim.wheels[0]
    Object.assign(wheel,{rollingSpeed:40,water,load:support*wheel.staticLoad,brakeTemp:530,temperature:88})
    heat(sim,1/frequency,wheel)
    return wheel
  }
  const dry=cooling(0,1),damp=cooling(0.12,1),puddle=cooling(1,1),lifted=cooling(1,0)
  for(const field of ['brakeTemp','temperature']){
    assert(dry[field]>damp[field]&&damp[field]>puddle[field])
    assert.equal(dry[field],lifted[field])
  }
}
console.log(`${cars.length*3} water-film cooling checks passed brake rotors, tyres and unloaded wheels`)

function dustCycle(car,frequency){
  const sim=new Drive(path,car,{wet:true})
  const wheel=sim.wheels[0]
  assert.equal(wheel.brakeDust,0)
  Object.assign(wheel,{rollingSpeed:28,brakeHeat:280000,water:0})
  for(let frame=0;frame<frequency*4;frame++)heat(sim,1/frequency,wheel)
  const dry=wheel.brakeDust
  assert(dry>0&&dry<1&&sim.wheels[1].brakeDust===0)
  sim.reset()
  wheel.water=1.2
  for(let frame=0;frame<frequency;frame++)heat(sim,1/frequency,wheel)
  assert.equal(wheel.brakeDust,dry)
  wheel.rollingSpeed=29
  wheel.load=0
  for(let frame=0;frame<frequency;frame++)heat(sim,1/frequency,wheel)
  assert.equal(wheel.brakeDust,dry)
  wheel.load=wheel.staticLoad/2
  for(let frame=0;frame<frequency*10;frame++)heat(sim,1/frequency,wheel)
  assert(Math.abs(wheel.brakeDust-dry*Math.exp(-0.25))<1e-10)
  wheel.load=wheel.staticLoad
  for(let frame=0;frame<frequency*15;frame++)heat(sim,1/frequency,wheel)
  assert(Math.abs(wheel.brakeDust-dry/Math.E)<1e-10)
  wheel.brakeHeat=280000
  for(let frame=0;frame<frequency*4;frame++)heat(sim,1/frequency,wheel)
  assert(wheel.brakeDust>dry/Math.E&&wheel.brakeDust<1)
  return wheel.brakeDust
}
for(const car of cars){
  const reference=dustCycle(car,120)
  for(const frequency of [60,240])assert(Math.abs(dustCycle(car,frequency)-reference)<1e-10)
}
console.log(`${cars.length} vehicles passed per-wheel brake dust accumulation, reset, stationary hold and load-dependent wet rinse`)

function repeatedBraking(car,frequency,wet){
  const sim=new Drive(path,car,{wet})
  const wheel=sim.wheels[0]
  let peak=0
  for(let event=0;event<6;event++){
    wheel.rollingSpeed=33
    wheel.brakeHeat=wheel.staticLoad*42
    for(let frame=0;frame<frequency*3;frame++)heat(sim,1/frequency,wheel)
    assert(wheel.brakeTemp>peak&&wheel.brakeTemp<1190)
    peak=wheel.brakeTemp
    wheel.brakeHeat=0
    wheel.rollingSpeed=22
    for(let frame=0;frame<frequency*7;frame++)heat(sim,1/frequency,wheel)
    assert(wheel.brakeTemp<peak)
  }
  const before=wheel.brakeTemp
  wheel.rollingSpeed=0
  for(let frame=0;frame<frequency*40;frame++)heat(sim,1/frequency,wheel)
  assert(wheel.brakeTemp<before&&wheel.brakeTemp>wheel.temperature)
  return [peak,wheel.brakeTemp,wheel.temperature,wheel.gasTemp,wheel.pressureKPa]
}
let thermalDifference=0
for(const id of [1,12,16,33,39,56])for(const wet of [false,true]){
  const fine=repeatedBraking(cars[id],240,wet)
  for(const frequency of [60,120]){
    const values=repeatedBraking(cars[id],frequency,wet)
    for(const [index,value] of values.entries()){
      const difference=Math.abs(fine[index]-value)
      assert(difference<(index===4?0.01:0.15))
      if(index!==4)thermalDifference=Math.max(thermalDifference,difference)
    }
  }
}
console.log(`Six braking cycles and parked cooling at 60, 120 and 240 Hz passed, peak temperature spread ${thermalDifference.toFixed(3)} °C`)

for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive(path,car,{wet}),wheel=sim.wheels[0],optimum=sim.setup.optimum
  Object.assign(wheel,{wear:0.42,innerWear:0.42,outerWear:0.42,shoulderBias:0.61,temperature:optimum+2.5,innerTemp:optimum+14,outerTemp:optimum-9})
  const hotInside=tyreCondition(wheel,optimum,sim.settings)
  Object.assign(wheel,{innerTemp:optimum-9,outerTemp:optimum+14})
  const hotOutside=tyreCondition(wheel,optimum,sim.settings)
  Object.assign(wheel,{temperature:optimum,innerTemp:optimum,outerTemp:optimum})
  const uniform=tyreCondition(wheel,optimum,sim.settings)
  assert(uniform>hotOutside&&hotOutside>hotInside,`${car.name} ${wet} ${hotOutside} ${uniform} ${hotInside}`)
  assert.equal(tyreCondition(wheel,optimum,{...sim.settings,wear:false}),1)
}
console.log(`${cars.length*2} inner and outer tread temperatures independently affected wet and dry grip`)

const grandPrix='AU CN JP BH SA US2 IT2 MC ES CA AT GB BE HU NL IT AZ SG US MX BR US3 QA AE'.split(' ')
const frontPsi=[25.5,26.5,24.5,23,25.5,24.5,24.5,20,26,23.5,22.5,26.5,26.5,22,25,25.5,27,22,24,23.5,25,28,28,23.5]
const rearPsi=[22,23,23.5,21,21.5,21.5,22.5,19,22,20.5,20,23.5,24.5,20,22.5,23.5,26,20,22,21,23,26,23.5,21.5]
for(const id of [1,2,4,33])for(const wet of [false,true]){
  const baseline=new Drive(path,cars[id],{wet})
  for(const [round,venue] of grandPrix.entries()){
    assert(tracks.some(entry=>entry.id===venue))
    const sim=new Drive({...path,track:{...track,id:venue}},cars[id],{wet,race:true})
    for(const wheel of sim.wheels){
      const reference=wet||id===33?baseline.wheels[wheel.corner].startPressureKPa:(wheel.front?frontPsi:rearPsi)[round]*6.894757293
      assert(Math.abs(wheel.startPressureKPa-reference)<1e-8,`${venue} start pressure for ${cars[id].name}`)
      for(const rival of sim.rivals)assert.equal(rival.wheels[wheel.corner].startPressureKPa,wheel.startPressureKPa)
    }
  }
}
console.log(`${grandPrix.length} 2025 slick starting pressure references, wet and non-Formula overrides passed`)

for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive({...path,track:{...track,id:'IT'}},car,{wet,race:true})
  for(const wheel of sim.wheels){
    const {pressureKPa,hotPressureKPa,contactArea,gasTemp,temperature}=wheel
    assert(pressureKPa>135&&pressureKPa<hotPressureKPa&&hotPressureKPa<320)
    assert(contactArea>0&&wheel.contactLength<=wheel.radius*0.66+1e-10)
    assert.equal(sim.rivals[0].wheels[wheel.corner].pressureKPa,pressureKPa)
    if(!wet&&[1,2,4].includes(car.id))assert(Math.abs(pressureKPa/6.894757293-(wheel.front?25.5:23.5))<1e-8)
    if([33,60,61].includes(car.id))assert(Math.abs(hotPressureKPa-250)<1e-8)
    wheel.temperature=temperature+40
    heat(sim,0.1,wheel)
    assert(wheel.gasTemp>gasTemp&&wheel.gasTemp<gasTemp+1&&wheel.pressureKPa>pressureKPa)
    assert(wheel.contactArea<contactArea)
    assert(Math.abs((wheel.pressureKPa+101.325)/(pressureKPa+101.325)-(wheel.gasTemp+273.15)/(gasTemp+273.15))<1e-10)
    wheel.load=wheel.staticLoad*2
    heat(sim,0,wheel)
    assert(wheel.contactArea>contactArea&&wheel.contactArea<contactArea*2)
    wheel.load=0
    heat(sim,0,wheel)
    assert.equal(wheel.contactArea,0)
    assert.equal(wheel.contactLength,0)
  }
  const pressures=sim.wheels.map(wheel=>wheel.pressureKPa)
  sim.reset(true)
  for(const wheel of sim.wheels){
    assert.equal(wheel.pressureKPa,pressures[wheel.corner])
    assert(wheel.contactArea>0)
  }
}
console.log(`${cars.length} cars passed wet and dry pressure, gas temperature, footprint and recovery`)

for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive(path,car,{wet,race:true})
  const rival=sim.rivals[0]
  sim.damage.corners=[1,0.43,0.2,0]
  rival.damage.corners=[0,0.2,0.43,1]
  const [wheel,control]=sim.wheels
  sim.clock=1
  sim.tick(1/120,{brake:0.1})
  for(const driver of [sim,rival])for(const tyre of driver.wheels){
    assert.equal(tyre.leakRate>0,driver.damage.corners[tyre.corner]===1)
  }
  const initial=wheel.pressureKPa
  for(let frame=0;frame<120;frame++){
    heat(sim,0.5,wheel)
    heat(sim,0.5,control)
  }
  assert(wheel.pressureKPa<initial*0.4&&wheel.pressureKPa>0)
  assert(rollingResistance(sim,wheel)>rollingResistance(sim,control))
  assert(tyreCondition(wheel,sim.setup.optimum,sim.settings)<tyreCondition(control,sim.setup.optimum,sim.settings))
  assert(wheel.contactArea>control.contactArea)
  assert(wheel.rollingRadius<wheel.radius&&wheel.rollingRadius>wheel.radius*0.93)
  assert.equal(control.rollingRadius,control.radius)
  if(wet){
    const grip=tyre=>wetGrip(sim,tyre,point(0),0,0,0,38)
    assert(grip(wheel)<grip(control))
  }
  const previous=wheel.spin,radius=wheel.rollingRadius
  sim.speed=24
  contactPatch(sim,1/120,point(0),0,0)
  assert(Math.abs((previous-wheel.spin)*radius*120-wheel.rimSpeed)<1e-8)
  assert(previous-wheel.spin>wheel.rimSpeed/(120*wheel.radius))
}
console.log(`${cars.length} cars passed pressure-dependent grip, rolling drag and local impact thresholds`)

for(const car of cars)for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{})
  function sample(steer,corner,brake=0,speed=25,damage=true){
    sim.reset(true)
    assert.equal(sim.steeringTorque,0);assert.equal(sim.steeringPull,0)
    sim.speed=speed;sim.steer=steer;sim.settings.damage=damage
    sim.damage.corners=[0,0,0,0]
    if(corner!==null){
      const wheel=sim.wheels[corner]
      sim.damage.corners[corner]=1
      wheel.lostCharge=0.8*(wheel.charge-101.325/(wheel.gasTemp+273.15))
    }
    contactPatch(sim,1/frequency,points[0],0,brake)
    assert(Number.isFinite(sim.steeringTorque)&&Math.abs(sim.steeringPull)<=1)
    return [sim.steeringTorque,sim.steeringPull]
  }
  const neutral=signals=>assert(signals.every(value=>Math.abs(value)<1e-8))
  neutral(sample(0,null))
  neutral(sample(0,null,1))
  const left=sample(-0.08,null),right=sample(0.08,null)
  assert(left[0]>0&&right[0]<0)
  assert(Math.abs(left[0]+right[0])<0.001)
  for(const brake of [0,0.15]){
    const leftLeak=sample(0,0,brake),rightLeak=sample(0,1,brake)
    assert(leftLeak[1]<-0.3&&rightLeak[1]>0.3)
    assert(Math.abs(leftLeak[1]+rightLeak[1])<0.001)
  }
  const leftRear=sample(0,2),rightRear=sample(0,3)
  assert(leftRear[1]<0&&rightRear[1]>0)
  assert(Math.abs(leftRear[1]+rightRear[1])<0.001&&rightRear[1]<0.1)
  neutral(sample(0,0,0,25,false));neutral(sample(0,1,0,0.2))
}
console.log(`${cars.length} cars passed steering return, asymmetric pressure feedback and braking at 60, 120 and 240 Hz`)

for(const car of cars)for(const frequency of [60,120,240])for(const wet of [false,true]){
  const sim=new Drive(path,car,{wet})
  Object.assign(sim,{speed:22,steer:0.064})
  const fronts=sim.wheels.slice(0,2)
  for(const wheel of fronts)wheel.bump=0.32
  contactPatch(sim,1/frequency,points[0],0,0.7)
  assert.equal(sim.steeringTorque,0)
  assert.equal(sim.steeringPull,0)
  for(const wheel of fronts){
    assert.equal(wheel.load,0)
    assert(Math.abs(wheel.forceLong)+Math.abs(wheel.forceLat)===0)
    assert(wheel.tyreHeat===0&&wheel.brakeHeat===0&&wheel.brakeDust===0)
  }
  for(let frame=0;frame<frequency/4;frame++)contactPatch(sim,1/frequency,points[0],0,0.7)
  assert(fronts.every(wheel=>wheel.load>0&&wheel.brakeHeat+wheel.recoveryForce*wheel.signedSpeed>0),`${car.name} failed front wheel recontact`)
  assert(Math.abs(sim.steeringTorque)>1e-4)
}
console.log(`${cars.length*6} airborne front axle checks passed steering, braking and heat loss then recovery`)

for(const car of cars)for(const frequency of [60,120,240])for(const sign of [-1,1]){
  const sim=new Drive(path,car,{})
  sim.speed=sign*22
  contactPatch(sim,1/frequency,points[0],0,0)
  const wheel=sim.wheels[0],start=wheel.spin,rate=wheel.rotationRate
  wheel.bump=0.32
  sim.speed=sign*15
  contactPatch(sim,1/frequency,points[0],0,0)
  assert(!wheel.load&&rate*sign>0&&Math.abs(wheel.rimSpeed)>20)
  assert(Math.abs(wheel.rotationRate-rate*Math.exp(-0.12/frequency))<1e-8)
  assert(Math.abs(wheel.spin-start+wheel.rotationRate/frequency)<1e-8)
  sim.reset()
  assert(!wheel.rotationRate&&!wheel.spin)
}
console.log(`${cars.length*6} airborne wheels retained forward and reverse angular velocity until reset`)

for(const car of cars)for(const frequency of [60,120,240])for(const sign of [-1,1]){
  const sim=new Drive(path,car,{})
  sim.speed=sign*22
  contactPatch(sim,1/frequency,points[0],0,0)
  const wheel=sim.wheels[2]
  const free=wheel.rimSpeed*Math.exp(-0.12/frequency)
  wheel.bump=0.32
  contactPatch(sim,1/frequency,points[0],0,0,1)
  const energy=0.5*(wheel.staticLoad/9.81*0.046+6)*(free**2-wheel.rimSpeed**2)
  assert(!wheel.load&&!wheel.tyreHeat&&!wheel.forceLong&&!wheel.recoveryForce)
  assert(energy>0&&Math.abs(wheel.brakeHeat/frequency-energy)<1e-8)
  assert(wheel.rimSpeed*sign>=0)
}
console.log(`${cars.length*6} airborne handbrake tests converted wheel rotational energy into brake heat`)

for(const car of cars)for(const frequency of [60,120,240])for(const corner of [0,1])for(const gap of [-8,8]){
  const sim=new Drive(path,car,{})
  sim.speed=22
  const wheel=sim.wheels[corner]
  wheel.airborne=true
  wheel.rotationRate=(sim.speed+gap)/wheel.radius
  const mass=wheel.staticLoad/9.81*0.046+6
  let dissipated=0,impulse=0
  for(let step=0;step<frequency/3;step++){
    contactPatch(sim,1/frequency,points[0],0,0)
    if(!step)assert(sim.steeringPull*wheel.side*gap<0)
    const longitudinal=wheel.forceLong+wheel.load*0.0134
    assert(Math.abs(longitudinal)<=wheel.capacity*sim.setup.longitudinalGrip+1e-6)
    impulse+=longitudinal/frequency
    dissipated+=wheel.landingHeat/frequency
    if(!wheel.landingSlip)break
  }
  assert(!wheel.landingSlip&&Math.abs(wheel.rimSpeed-wheel.hubSpeed)<1e-8)
  assert(Math.abs(dissipated-0.5*mass*gap**2)<1e-6)
  assert(Math.abs(impulse-mass*gap)<1e-6)
}
console.log(`${cars.length*12} wheel touchdown tests balanced slip energy, contact impulse and steering feedback`)

for(const car of cars)for(const frequency of [60,120,240])for(const wet of [false,true]){
  const sim=new Drive(path,car,{stability:true,wet})
  Object.assign(sim,{speed:25,steer:0.19,throttle:1})
  for(const wheel of sim.wheels)Object.assign(wheel,{bump:0.35,slipRatio:0.25,slipAngle:0.2,overspeed:10})
  contactPatch(sim,1/frequency,points[0],50000,1)
  assert(!sim.abs&&!sim.tc&&!sim.slip)
  for(const wheel of sim.wheels){
    assert(wheel.airborne&&!wheel.abs&&!wheel.tc&&!wheel.slip)
    assert(!wheel.absRelease&&!wheel.tcRelease&&!wheel.slipRatio&&!wheel.slipAngle&&!wheel.overspeed)
  }
}
console.log(`${cars.length*6} airborne cars suppressed false ABS, traction and tyre slip signals`)

function turnIn(car,wet,temperature,pressure,frequency){
  const sim=new Drive(path,car,{wet})
  sim.speed=12;sim.steer=0.085
  for(const wheel of sim.wheels){
    wheel.temperature=sim.setup.optimum+temperature
    wheel.pressureKPa=wheel.hotPressureKPa*pressure
  }
  contactPatch(sim,1/frequency,points[0],0,0)
  const wheel=sim.wheels[0]
  const fraction=wheel.slipAngle/(-wheel.steer)
  assert(fraction>0&&fraction<1)
  return -wheel.hubSpeed/frequency/Math.log1p(-fraction)
}
for(const car of cars)for(const wet of [false,true]){
  const nominal=turnIn(car,wet,0,1,120)
  for(const frequency of [60,120,240]){
    assert(Math.abs(turnIn(car,wet,0,1,frequency)-nominal)<1e-8)
    assert(turnIn(car,wet,-24,1,frequency)>nominal)
    assert(turnIn(car,wet,35,1,frequency)>nominal)
    assert(turnIn(car,wet,0,0.4,frequency)>nominal*1.4)
  }
}
console.log(`${cars.length} wet and dry tyre relaxation responses passed for cold, optimal, overheated and underinflated tyres`)

for(const car of cars){
  const sim=new Drive(path,car,{race:true,wet:true})
  const rival=sim.rivals[0]
  for(const corner of [2,3]){
    const lead=sim.wheels[corner-2]
    const film=(speed,lateral=0,driver=null)=>{
      sim.lat=lateral
      const wheel=(driver??sim).wheels[corner]
      wetGrip(sim,wheel,point(0),0,0,0,speed,0,driver)
      return wheel.water
    }
    const standing=film(0),moving=film(42)
    assert(moving<standing&&moving>=0.86*standing)
    assert.equal(film(-42),standing)
    assert.equal(film(42,12),standing)
    assert.equal(film(42,-12),standing)
    lead.hydro=0.55
    assert(film(42)>moving&&film(42)<standing)
    lead.load=0
    assert.equal(film(42),standing)
    assert.equal(film(42,0,rival),moving)
  }
}
console.log(`${cars.length} cars passed rear tyre water clearing, front lift, reversing and sideways travel`)

for(const speed of [0,42,66])for(const across of [-5,0,5]){
  const sim=new Drive(path,cars[33],{wet:true})
  const tyre=sim.wheels[0],preview={front:true,treadWidth:tyre.treadWidth}
  const grip=wetGrip(sim,tyre,point(0),0,across,0,speed)
  assert.equal(wetGrip(sim,preview,point(0),0,across,0,speed),grip)
  assert.equal(preview.water,tyre.water)
  assert.equal(preview.hydro,tyre.hydro)
  assert(Number.isFinite(grip+preview.water+preview.hydro))
}
console.log('Wet preview water film and lift match a new, fully inflated front tyre')

for(const car of cars)for(const frequency of [60,120,240])for(const corner of [2,3]){
  const sim=new Drive(path,car,{wet:true,race:true})
  const lead=sim.wheels[corner-2],rear=sim.wheels[corner]
  const film=offset=>{
    wetGrip(sim,rear,point(0),0,offset,track.length+4,42,0)
    return rear.water/(0.41+0.24*(offset/track.width)**2)
  }
  lead.water=0.8
  lead.load=0
  const baseline=film(0)
  for(let frame=0;frame<=frequency*3;frame++){
    const station=track.length+4+42*(frame/frequency-3)+car.base
    lead.load=station>track.length+5.5?0:lead.staticLoad
    recordWaterTrail(lead,station,station>track.length+5.5?1:0,42,frame/frequency)
  }
  sim.clock=3
  const covered=film(0)
  const fraction=Math.min(1,lead.treadWidth/rear.treadWidth)
  assert(Math.abs(covered/baseline-(1-0.14*fraction*Math.exp(-car.base/(42*0.76))))<1e-9)
  assert.equal(lead.waterTrail.count,128)
  assert(!sim.rivals[0].wheels[corner-2].waterTrail)
  sim.clock+=0.3
  const delayed=film(0)
  assert(delayed>covered&&delayed<baseline)
  recordWaterTrail(lead,track.length+3,0,42,sim.clock)
  assert.equal(film(0),baseline)
  sim.reset(true)
  assert(!lead.waterTrail)
}
console.log(`${cars.length*6} front wheel water trails passed delayed axle transit, wet line change, lap crossing and reset`)

for(const car of cars)for(const frequency of [60,120,240])for(const pair of [[0,-1],[-1,0],[1,0]]){
  const sim=new Drive(path,car,{wet:true,race:true})
  const leader=sim.rivals[pair[0]]??sim,follower=sim.rivals[pair[1]]??sim
  const lead=leader.wheels[1],tyre=follower.wheels[0],copy=sim.rivals[2].wheels[0]
  const film=(offset=0,speed=42,station=track.length-4)=>{
    wetGrip(sim,tyre,point(0),0,offset,station,speed,0,follower===sim?null:follower)
    return tyre.water
  }
  const baseline=film(),far=film(0,42,track.length-36),adjacent=film(1),partial=film(tyre.treadWidth/2)
  const record=(wheel,load)=>{
    Object.assign(wheel,{water:1,load:wheel.staticLoad*load,hydro:0.1})
    for(let frame=0;frame<=frequency*3;frame++){
      const station=10+42*(frame/frequency-3)
      recordWaterTrail(wheel,station,station>0?2:0,42,frame/frequency)
    }
  }
  sim.clock=3
  record(lead,0)
  assert.equal(film(),baseline)
  record(lead,0.8)
  const wetLine=film()
  assert(Math.abs(wetLine/baseline-(1-0.14*0.8*0.9*Math.exp(-14/(42*0.76))))<1e-9)
  assert.equal(film(0,42,track.length-36),far)
  assert.equal(film(0,-42),baseline)
  assert.equal(film(0,0),baseline)
  assert.equal(film(1),adjacent)
  assert(Math.abs(film(tyre.treadWidth/2)/partial-(1+wetLine/baseline)/2)<1e-9)
  record(copy,0.6)
  assert.equal(film(),wetLine)
  sim.clock+=0.3
  assert(film()>wetLine&&film()<baseline)
  recordWaterTrail(lead,12,0,0,sim.clock)
  recordWaterTrail(copy,12,0,-1,sim.clock)
  assert.equal(film(),baseline)
}
console.log(`${cars.length*9} wet race following tests passed player and AI water trails, crossing laps, overlap, decay, stopping and reversing`)

let maxSag=0,maxTransfer=0,maxRateSpread=0
for(const car of cars)for(const corner of [0,1,2,3]){
  const loads=[]
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{})
    const wheel=sim.wheels[corner]
    sim.damage.corners=[0,0,0,0];sim.damage.corners[corner]=1
    wheel.lostCharge=0.8*wheel.pressureKPa/(wheel.gasTemp+273.15)
    for(let frame=0;frame<frequency;frame++){
      contactPatch(sim,1/frequency,points[0],0,0)
      const total=sim.wheels.reduce((sum,tyre)=>sum+tyre.load,0)
      const rollMoment=sim.wheels.reduce((sum,tyre)=>sum+tyre.crossLoad*tyre.offset,0)
      const pitchMoment=sim.wheels.reduce((sum,tyre)=>sum+tyre.crossLoad*tyre.arm,0)
      assert(Math.abs(total-car.mass*9.81)<1e-6&&Math.abs(rollMoment)+Math.abs(pitchMoment)<1e-6)
    }
    assert(wheel.load<wheel.staticLoad&&wheel.compression<0)
    assert(sim.wheels[corner^3].crossLoad<0&&sim.wheels[corner^1].crossLoad>0&&sim.wheels[corner^2].crossLoad>0)
    assert(sim.heave<0&&sim.roll*wheel.side<0&&sim.pitch*wheel.arm<0)
    loads.push(wheel.load/wheel.staticLoad)
    maxSag=Math.max(maxSag,-sim.heave);maxTransfer=Math.max(maxTransfer,-wheel.crossLoad/wheel.staticLoad)
    sim.settings.damage=false
    contactPatch(sim,1/frequency,points[0],0,0)
    assert(sim.wheels.every(tyre=>tyre.crossLoad===0&&tyre.rollingRadius===tyre.radius))
  }
  maxRateSpread=Math.max(maxRateSpread,Math.max(...loads)-Math.min(...loads))
}
assert(maxRateSpread<0.001&&maxTransfer<=0.241)
console.log(`${cars.length*4} single puncture positions, center sag up to ${(maxSag*1000).toFixed(2)} mm, diagonal load up to ${(maxTransfer*100).toFixed(2)}%, 60–240 Hz load spread ${(maxRateSpread*100).toFixed(4)}%`)

let barLimits=0,maxLoadError=0
for(const car of cars)for(const frequency of [60,120,240])for(const corner of [0,1,2,3]){
  const sim=new Drive(path,car,{})
  const wheel=sim.wheels[corner]
  sim.damage.corners=[0,0,0,0];sim.damage.corners[corner]=1
  wheel.lostCharge=0.8*wheel.pressureKPa/(wheel.gasTemp+273.15)
  for(let frame=0;frame<frequency;frame++){
    const turn=frame<frequency/2?1:-1
    sim.sideTransfer=turn*34
    sim.longTransfer=wheel.front?13:-13
    sim.speed=42;sim.yawRate=turn*0.48
    contactPatch(sim,1/frequency,points[0],0,0)
    const total=sim.wheels.reduce((sum,tyre)=>sum+tyre.load,0)
    const expected=car.mass*sim.normalGravity+sim.downforce
    maxLoadError=Math.max(maxLoadError,Math.abs(total-expected))
    for(const tyre of sim.wheels){
      assert(tyre.load>=0&&Number.isFinite(tyre.load))
      assert.equal(tyre.barLoad,-sim.wheels[tyre.corner^1].barLoad)
      if(Math.abs(tyre.barLoad-tyre.barForce*0.18)>1e-6)barLimits++
    }
  }
}
assert(maxLoadError<1e-6&&barLimits>0)
console.log(`${cars.length*12} punctured direction reversals passed axle load balance, ${barLimits} limited wheel samples, peak load error ${maxLoadError.toExponential(2)} N`)

for(const stability of [true,false]){
  const sim=new Drive(path,cars[33],{stability})
  contactPatch(sim,1/120,point(0),50000,0)
  for(const wheel of sim.wheels){
    assert.equal(wheel.tc,stability&&!wheel.front)
    const expected=wheel.tc?1-wheel.forceLong/25000:0
    assert(Math.abs(wheel.tcRelease-expected)<1e-9)
  }
  sim.reset(true)
  assert(sim.wheels.every(wheel=>wheel.tcRelease===0))
}

for(const frequency of [120,240]){
  const sim=new Drive(path,cars[60],{stability:true})
  const firstLimit=sim.setup.gears[0]*sim.car.limit/3.6
  const up={direction:1},down={direction:-1}
  const shift=paddle=>sim.tick(1/frequency,{paddle})
  Object.assign(sim,{speed:firstLimit*0.62,started:true})
  shift(up)
  assert.equal(sim.gear,2)
  assert.equal(sim.manualHold,2.5)
  assert.equal(sim.shift,sim.setup.shiftTime)
  for(let frame=0;frame<frequency/3;frame++)shift(up)
  assert.equal(sim.gear,2)
  assert.equal(sim.shift,0)
  shift(down)
  assert.equal(sim.gear,1)
  const early={direction:1}
  for(let frame=0;frame<frequency/3;frame++)shift(early)
  assert.equal(sim.gear,1)
  shift({direction:1})
  assert.equal(sim.gear,2)
  sim.speed=firstLimit*1.03
  for(let frame=0;frame<frequency/5;frame++)shift()
  shift({direction:-1})
  assert.equal(sim.gear,2)
  sim.speed=firstLimit*0.62
  for(let frame=0;frame<frequency*2.5;frame++)shift()
  assert.equal(sim.manualHold,0)
  assert.equal(sim.gear,1)
  shift({direction:1})
  assert.equal(sim.gear,2)
  sim.reset(true)
  assert.equal(sim.manualHold,0)
  assert.equal(sim.gear,1)
  for(const speed of [1,-2]){
    sim.speed=speed
    shift({direction:1})
    assert.equal(sim.gear,1)
  }
}
for(const id of [47,58,59]){
  const sim=new Drive(path,cars[id],{stability:true})
  Object.assign(sim,{speed:20,started:true})
  sim.tick(1/120,{paddle:{direction:1}})
  assert.equal(sim.gear,1)
  assert.equal(sim.manualHold,0)
}
console.log('Paddle edge handling, shift interruption, speed protection and automatic recovery passed')

for(const id of [37,44,45,52,53,54,56,57])for(const frequency of [60,120,240]){
  const sim=new Drive(path,cars[id],{stability:true})
  sim.speed=100/3.6
  const apply=throttle=>powertrain(sim,1/frequency,throttle,false)
  for(let frame=0;frame<2*frequency;frame++)apply(0.18)
  const cruise=sim.gear
  assert(cruise>=5&&sim.rev<0.42)
  for(let frame=0;frame<frequency;frame++){
    apply(0.18+0.02*Math.sin(frame*12/frequency))
    assert.equal(sim.gear,cruise)
  }
  apply(1)
  assert(sim.gear<cruise)
  const kickdown=sim.gear
  for(let frame=0;frame<frequency;frame++)apply(1)
  assert(sim.gear<=cruise-2&&sim.rev<0.986&&sim.rev>0.52)
  if(sim.setup.gearbox==='auto8')assert.equal(sim.gear,kickdown)
  else assert.equal(kickdown,cruise-1)
}
console.log('Light throttle cruise stability and full throttle kickdown passed at 60, 120 and 240 Hz')

let zones=0,crossings=0
for(const track of tracks){
  const sim=new Drive({...path,track},cars[1],{})
  assert.equal(sim.drsZones.length,drsActivations[track.id]?.length??0)
  if(!sim.drsZones.length)assert(!drsAllowed(sim,sim,0))
  for(const {start,end,sensor} of sim.drsZones){
    zones++
    assert(sensor>=0&&sensor<track.length)
    const approach=(start-sensor+track.length)%track.length
    assert(approach>0&&approach<track.length/2,`${track.id}: ${sensor} to ${start}`)
    const length=(end-start+track.length)%track.length
    assert(length>100&&length<1600)
    for(const lap of [-1,0,1,2]){
      const offset=lap*track.length
      assert(!drsAllowed(sim,sim,start+offset-0.01))
      assert(drsAllowed(sim,sim,start+offset+0.01))
      assert(drsAllowed(sim,sim,end+offset-0.01))
      assert(!drsAllowed(sim,sim,end+offset+0.01))
    }
    if(start>end){
      crossings++
      assert(drsAllowed(sim,sim,track.length-0.01)&&drsAllowed(sim,sim,track.length+0.01))
    }
  }
}
console.log(`${zones} DRS zones including ${crossings} across finish line`)

for(const frequency of [60,120,240])for(const gap of [0.9999,1,1.0001]){
  const circuit=tracks.find(track=>track.id==='AU')
  const sim=new Drive({...path,track:circuit},cars[1],{race:true})
  const [lead]=sim.rivals
  const [first,second]=sim.drsZones
  assert.equal(first.sensor,second.sensor)
  const station=circuit.length+first.sensor
  for(let frame=0;frame<=frequency+2;frame++){
    const time=(frame-0.5)/frequency
    sim.clock=80+time
    drsAllowed(sim,lead,station+time*60)
    drsAllowed(sim,sim,station+(time-gap)*60)
  }
  for(const zone of [first,second]){
    sim.clock+=15
    assert.equal(drsAllowed(sim,sim,circuit.length+zone.start+1),gap<1)
    assert.equal(drsAllowed(sim,lead,circuit.length+zone.start+1),false)
  }
}

const monza=tracks.find(track=>track.id==='IT')
for(const frequency of [60,120,240]){
  const sim=new Drive({...path,track:monza},cars[1],{race:true})
  const [lead]=sim.rivals
  const {start,sensor}=sim.drsZones[0]
  const line=monza.length+sensor
  for(let frame=0;frame<=frequency;frame++){
    const time=frame/frequency
    sim.clock=100+time
    drsAllowed(sim,lead,line+1-Math.abs(time-0.25)*8)
    drsAllowed(sim,sim,line+32*(time-0.65))
  }
  sim.clock+=8
  assert(!drsAllowed(sim,sim,monza.length+start+1))
  assert(!drsAllowed(sim,lead,monza.length+start+1))
}
{
  const sim=new Drive({...path,track:monza},cars[1],{race:true})
  const [lead]=sim.rivals
  const {start,sensor}=sim.drsZones[0]
  const point=monza.length+sensor,activation=monza.length+start
  for(const [time,offset] of [[50,-0.5],[50.01,0.5]]){
    sim.clock=time
    drsAllowed(sim,sim,point+offset-0.2)
    drsAllowed(sim,lead,point+offset+0.2)
  }
  sim.clock+=5
  assert(!drsAllowed(sim,lead,activation+1))
  assert(drsAllowed(sim,sim,activation+1))
  assert(!drsAllowed(sim,sim,point-1))
  assert(!drsAllowed(sim,sim,activation+1))
}
for(const id of [1,2,4])for(const frequency of [60,120,240]){
  const sim=new Drive({...path,track:monza},cars[id],{race:true})
  const [lead]=sim.rivals
  const {start,end,sensor}=sim.drsZones[1]
  assert.equal(start,12)
  Object.assign(sim,{progress:start+1,speed:64,throttle:1,clock:30})
  const hold=brake=>{
    for(let frame=0;frame<frequency/3;frame++)straightLineTrim(sim,1/frequency,brake)
  }
  assert.equal(drsAllowed(sim,lead,sim.progress),false)
  sim.clock+=0.5
  hold(0)
  assert(!sim.drsReady&&sim.trim===0)
  sim.clock+=90
  sim.progress=sensor+1
  assert.equal(drsAllowed(sim,lead,sim.progress),false)
  sim.clock+=0.95
  assert(!drsAllowed(sim,sim,sim.progress))
  sim.clock+=10
  sim.progress=monza.length+start+1
  sim.drsRequest=false
  hold(0)
  assert(sim.drsReady&&sim.trim===0)
  sim.drsRequest=true
  hold(0)
  assert(sim.trim===1)
  sim.progress+=100
  sim.clock+=8
  hold(0)
  assert(sim.trim===1)
  hold(0.05)
  assert(!sim.drsReady&&sim.trim===0)
  sim.settings.wet=true
  hold(0)
  assert(!sim.drsReady&&sim.trim===0)
  sim.settings.wet=false
  sim.progress+=end
  hold(0)
  assert(!sim.drsReady&&sim.trim===0)
  sim.clock+=80
  sim.progress=monza.length+sensor+1
  assert.equal(drsAllowed(sim,lead,sim.progress),false)
  sim.clock+=1.05
  hold(0)
  sim.progress=monza.length*2+start+1
  hold(0)
  assert(!sim.drsReady&&sim.trim===0)
}
console.log('DRS shared sensors, sub-frame timing, reversal, weather, braking and requests passed')

for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  const [left,right,rearLeft,rearRight]=sim.wheels
  assert(sim.wheels.every(wheel=>wheel.camber===wheel.staticCamber&&wheel.camber<0))
  assert.equal(left.camber,right.camber)
  assert.equal(rearLeft.camber,rearRight.camber)
  for(const side of [-1,1]){
    sim.steer=side*0.21
    contactPatch(sim,1/120,point(0),0,0,false)
    assert((left.camber-left.staticCamber)*side<0&&(right.camber-right.staticCamber)*side>0)
    assert.equal(rearLeft.camber,rearLeft.staticCamber)
    assert.equal(rearRight.camber,rearRight.staticCamber)
  }
  for(const wheel of sim.wheels){wheel.steer=0;wheel.compression=0.015}
  bodyMotion(sim,car,sim.setup)
  assert(sim.wheels.every(wheel=>wheel.camber<wheel.staticCamber))
  right.bump=rearRight.bump=0.035
  bodyMotion(sim,car,sim.setup)
  assert(sim.roll>0&&left.camber>right.camber&&rearLeft.camber>rearRight.camber)
  sim.reset(true)
  assert(sim.wheels.every(wheel=>wheel.camber===wheel.staticCamber))
}
console.log(`${cars.length} chassis passed static alignment, caster, bump camber, roll and reset`)

function shoulderTest(car,wet,frequency){
  const sim=new Drive(path,car,{wet})
  const [left,right]=sim.wheels
  const stepTime=1/frequency
  for(const wheel of sim.wheels){
    assert.equal(wheel.wetTyre,wet)
    wheel.rollingSpeed=28
    for(let frame=0;frame<3*frequency;frame++){
      tyreWork(sim,wheel,stepTime,28,17000,1200,wheel.front?wheel.load:0)
      heat(sim,stepTime,wheel)
    }
    assert(Math.abs((wheel.innerTemp+wheel.outerTemp)/2-wheel.temperature)<1e-10)
    assert(Math.abs((wheel.innerWear+wheel.outerWear)/2-wheel.wear)<1e-10)
    const direction=wheel===left?-1:1
    assert(direction*(wheel.innerTemp-wheel.outerTemp)>0)
    assert(direction*(wheel.innerWear-wheel.outerWear)>0)
  }
  const initial=right.innerTemp-right.outerTemp
  const stored=[right.innerWear,right.outerWear]
  sim.reset(true)
  assert.equal(right.innerTemp-right.outerTemp,initial)
  sim.settings.wear=false
  for(let frame=0;frame<frequency;frame++){
    tyreWork(sim,right,stepTime,28,0,0)
    heat(sim,stepTime,right)
  }
  assert(right.innerTemp-right.outerTemp<initial)
  assert.deepEqual([right.innerWear,right.outerWear],stored)
  sim.settings.wear=true
  tyreWork(sim,left,stepTime,28,1e13,0)
  heat(sim,stepTime,left)
  assert(left.innerWear===1&&left.outerWear===1&&left.innerTemp===158&&left.outerTemp===158)
  return initial
}

for(const car of cars)for(const wet of [false,true]){
  const standard=shoulderTest(car,wet,120),fine=shoulderTest(car,wet,240)
  assert(Math.abs(standard-fine)<0.001)
}
console.log(`${cars.length} chassis passed wet and dry tyre shoulder heating, wear balance, diffusion and saturation`)

for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive(path,car,{wet})
  for(const wheel of sim.wheels){
    wheel.camber=0
    wheel.wear=0.5;wheel.innerWear=0.9;wheel.outerWear=0.1
    const grip=load=>{
      tyreWork(sim,wheel,0,25,0,0,load*wheel.load*wheel.side)
      return tyreCondition(wheel,sim.setup.optimum,sim.settings)
    }
    const inside=grip(1),middle=grip(0),outside=grip(-1)
    assert(inside<middle&&middle<outside)
    const hydro=load=>{
      grip(load)
      wetGrip(sim,wheel,point(0),0,0,0,44)
      return wheel.hydro
    }
    const wetInside=hydro(1),wetOutside=hydro(-1)
    if(wet)assert(wetInside>wetOutside)
    else assert.equal(wetInside+wetOutside,0)
    wheel.innerWear=0.1;wheel.outerWear=0.9
    assert.equal(grip(1),outside)
    assert.equal(grip(-1),inside)
    assert.equal(hydro(1),wetOutside)
    assert.equal(hydro(-1),wetInside)
    sim.settings.wear=false
    assert.equal(grip(1),grip(-1))
    assert.equal(hydro(1),hydro(-1))
    sim.settings.wear=true
    wheel.innerWear=0.5;wheel.outerWear=0.5
    assert.equal(grip(1),grip(-1))
    assert(grip(0)>middle)
  }
}
console.log(`${cars.length*8} dry and wet tyre shoulders passed load-dependent grip, aquaplaning and wear disable`)

function lockedPatch(car,frequency,wet){
  const sim=new Drive(path,car,{wet,stability:true})
  const wheel=sim.wheels[2]
  sim.speed=26
  for(let frame=0;frame<frequency/2;frame++)contactPatch(sim,1/frequency,point(0),0,0,true)
  const damage=wheel.flatSpot
  assert(damage>0&&damage<=1&&wheel.rimSpeed===0)
  assert.equal(sim.wheels[0].flatSpot,0)
  sim.speed=16
  let strikes=0,previous=false
  for(let frame=0;frame<frequency;frame++){
    contactPatch(sim,1/frequency,point(0),0,0,false)
    const contact=wheel.flatDepth<-0.0015*damage
    if(contact&&!previous)strikes++
    previous=contact
    assert(wheel.flatDepth<=0&&wheel.flatDepth>=-0.0036)
  }
  assert(Math.abs(strikes-16/(Math.PI*2*wheel.radius))<1.1)
  sim.reset(true)
  assert.equal(wheel.flatSpot,damage)
  sim.settings.wear=false
  sim.speed=18
  for(let frame=0;frame<frequency;frame++){
    contactPatch(sim,1/frequency,point(0),0,0,frame>frequency/2)
    assert.equal(wheel.flatDepth,0)
    assert.equal(wheel.flatSpot,damage)
  }
  return damage
}
for(const car of cars){
  const dry=lockedPatch(car,120,false),fine=lockedPatch(car,240,false)
  assert(Math.abs(dry-fine)<0.003)
  assert(lockedPatch(car,120,true)<dry)
}
console.log(`${cars.length} cars passed lockup spot growth, wheel-frequency pulses, wet grip and disabled wear`)
for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive(path,car,{wet,stability:true})
  let previous=0
  for(const travel of [0,0.12,0.28,0.42,1]){
    sim.reset(true)
    sim.speed=22
    contactPatch(sim,1/120,point(0),0,0,travel)
    assert(sim.wheels.slice(0,2).every(wheel=>wheel.brakeHeat===0&&wheel.rimSpeed>0))
    for(const wheel of sim.wheels.slice(2)){
      if(!travel)assert.equal(wheel.brakeHeat,0)
      else if(travel<1)assert(wheel.brakeHeat>0&&wheel.rimSpeed>0&&wheel.flatSpot===0)
      else assert(wheel.brakeHeat===0&&wheel.rimSpeed===0&&wheel.flatSpot>0)
    }
    assert(!sim.energy||sim.energy.regenKW===0)
    assert(sim.accel<previous,`${car.name} non-progressive handbrake at ${travel}`)
    previous=sim.accel
  }
}
for(const frequency of [120,240]){
  const analog=new Drive(path,cars[40],{stability:true}),button=new Drive(path,cars[40],{stability:true})
  for(const sim of [analog,button]){
    Object.assign(sim,{speed:25,started:true})
    for(let frame=0;frame<frequency/3;frame++)sim.tick(1/frequency,sim===analog?{handTravel:1}:{hand:true})
    assert.equal(sim.handTravel,1)
    assert.equal(sim.wheels[2].rimSpeed,0)
  }
  assert.equal(analog.speed,button.speed)
  analog.reset(true)
  assert.equal(analog.handTravel,0)
  for(let frame=0;frame<frequency;frame++)analog.tick(1/frequency,{handTravel:0.36,brake:1})
  assert.equal(analog.speed,0)
  assert.equal(analog.reverseTime,0)
  analog.tick(1/frequency,{handTravel:NaN})
  assert.equal(analog.handTravel,0)
}
console.log(`${cars.length} cars passed progressive rear handbrake, lockup, friction heat and regen isolation`)
for(const rpm of [-900,400,1200,2370,3830])for(const frequency of [60,120,240]){
  const wheel={rimSpeed:rpm*Math.PI/30*0.35,radius:0.35,spin:5.25,flatAngle:0.246,flatSpot:0.9}
  let mean=0
  for(let frame=0;frame<frequency*6;frame++){
    mean+=flatDrop(wheel,1/frequency)/(frequency*6)
    wheel.spin-=wheel.rimSpeed/wheel.radius/frequency
  }
  assert(Math.abs(mean+0.0036*wheel.flatSpot*231/1024)<1e-10)
}

const roadTests=[
  [33,133,251,1.16],
  [37,152,304,1.02],
  [39,176,362,0.90],
  [44,150,297,1.03],
  [46,154,321,1.02],
  [48,141,274,1.08],
  [51,153,304,0.96],
  [52,149,null,1.02],
  [53,151,301,1.05],
  [55,153,308,1.02],
  [56,150,304,0.98],
  [57,167,346,0.89],
  [60,133,262,1.11],
  [61,133,262,1.11]
]

function brakingDistance(car,mph,frequency=120){
  const sim=new Drive(path,car,{stability:true})
  sim.speed=mph*0.44704
  while(sim.speed>0&&sim.clock<12)sim.tick(1/frequency,{brake:1})
  assert(sim.valid&&sim.speed===0)
  return sim.progress/0.3048
}

function holdsRadius(car,speed,frequency){
  const radius=45.72
  const sim=new Drive(path,car,{stability:true})
  sim.speed=speed
  sim.yawRate=speed/radius
  sim.steer=Math.atan(car.base/radius)
  sim.started=true
  let steering=sim.steer,force=0
  for(let frame=0;frame<frequency*6;frame++){
    const error=speed/radius-sim.yawRate
    steering=Math.max(0,Math.min(0.32,steering+error*1.25/frequency))
    sim.steer=Math.max(0,Math.min(0.32,steering+error*0.14))
    contactPatch(sim,1/frequency,point(0),force,0,false)
    const turn=sim.yawRate/frequency
    const forward=sim.speed+sim.accel/frequency,right=sim.lat+sim.lateral/frequency
    sim.lat=right*Math.cos(turn)-forward*Math.sin(turn)
    sim.speed=forward*Math.cos(turn)+right*Math.sin(turn)
    const delta=speed-Math.hypot(sim.speed,sim.lat)
    force=Math.min(car.hp*639/speed,Math.max(0,force+car.mass*(delta*5-sim.accel-sim.lateral*sim.lat/speed)*0.15))
    if(frame>frequency*5&&(Math.abs(error)>0.008||Math.abs(delta)>0.1||Math.abs(sim.lat)>speed*0.16))return false
  }
  return true
}

function skidpad(car,frequency=120){
  let lower=0.5,upper=1.6
  for(let attempt=0;attempt<10;attempt++){
    const trial=(lower+upper)/2
    if(holdsRadius(car,Math.sqrt(trial*45.72*9.81),frequency))lower=trial
    else upper=trial
  }
  return lower
}

const launches=[
  [37,3.8,8.8,12.1],
  [39,5.5,15.7,14.3],
  [44,3.5,7.6,11.6],
  [45,2.9,7.6,11.3],
  [46,3.6,7.7,11.6],
  [52,3.2,7.6,11.4],
  [55,4.9,12.1,13.5],
  [56,5.7,13.5,14.2],
  [57,5.8,14.7,14.4]
]

function launch(car,frequency=120){
  const sim=new Drive(path,car,{stability:true})
  let rollout,sixty,hundred,quarter
  while(sim.clock<22&&(!hundred||!quarter)){
    const distance=sim.progress,speed=sim.speed
    sim.tick(1/frequency,{throttle:1})
    const timing=(start,end,target)=>sim.clock-(end-target)/(end-start)/frequency
    if(sim.progress>=0.3048)rollout??=timing(distance,sim.progress,0.3048)
    if(sim.speed>=60*0.44704)sixty??=timing(speed,sim.speed,60*0.44704)-rollout
    if(sim.speed>=100*0.44704)hundred??=timing(speed,sim.speed,100*0.44704)-rollout
    if(sim.progress>=402.336)quarter??=timing(distance,sim.progress,402.336)-rollout
  }
  assert(sim.valid&&Number.isFinite(sixty+hundred+quarter))
  return [sixty,hundred,quarter]
}

for(const [id,low,high,road] of roadTests){
  const car=cars[id]
  const first=brakingDistance(car,70),second=brakingDistance(car,100),lateral=skidpad(car)
  console.log(`${car.name} | 70 mph ${first.toFixed(1)} / ${low} ft | 100 mph ${second.toFixed(1)} / ${high??'unreported'} ft | lateral proxy ${lateral.toFixed(2)} / ${road} g`)
  assert(Math.abs(first/low-1)<0.04&&(high===null||Math.abs(second/high-1)<0.04),`${car.name} braking distance outside calibration band`)
  assert(Math.abs(lateral/road-1)<0.05,`${car.name} lateral grip outside calibration band`)
  assert(Math.abs(first/brakingDistance(car,70,240)-1)<0.005)
  assert(Math.abs(second/brakingDistance(car,100,240)-1)<0.005)
  assert(Math.abs(lateral-skidpad(car,240))<0.015)
}
if(process.argv.includes('--brakes'))process.exit()

function standingLaunch(car,frequency,targets){
  const sim=new Drive(path,car,{stability:true})
  const results=[]
  while(sim.clock<25&&results.length<targets.length){
    const previous=sim.speed
    sim.tick(1/frequency,{throttle:1})
    const target=targets[results.length]/3.6
    if(sim.speed>=target)results.push(sim.clock-(sim.speed-target)/(sim.speed-previous)/frequency)
  }
  assert(sim.valid&&results.length===targets.length)
  return results
}

const speeds=[100,160,200],sportChrono=[3.3,7.7,12.1]
const civic=new Drive(path,cars[55],{stability:true})
assert.equal(civic.setup.gearbox,'civicFL5')
for(const [id,ratios,finalDrive,radius] of [
  [36,[4.06,2.30,1.59,1.25,1,0.80],3.70,0.351],
  [37,[5.25,3.36,2.17,1.72,1.32,1,0.82,0.64],3.15,0.328],
  [39,[5.09,2.99,2.04,1.59,1.29,1],2.87,0.300],
  [44,[5,3.20,2.14,1.72,1.31,1,0.82,0.64],3.15,0.331],
  [46,[2.29,1.61,1.21,1,0.82,0.54],3.73,0.324],
  [55,[3.625,2.115,1.529,1.125,0.911,0.734],3.842,0.313]
]){
  const model=new Drive(path,cars[id],{stability:true})
  assert.equal(model.setup.gears.length,ratios.length)
  for(const [index,ratio] of ratios.entries()){
    const revolutions=model.setup.gears[index]*model.car.limit/3.6/(2*Math.PI*radius)
    assert(Math.abs(revolutions*ratio*finalDrive*60-model.car.rpm)<1e-6)
  }
}
assert.equal(Math.max(...civic.setup.torque.map(([,torque])=>torque)),420)
assert(Math.abs(Math.max(...civic.setup.torque.map(([rpm,torque])=>rpm*torque*Math.PI/30000))-243)<0.1)
const cayenne=standingLaunch(cars[53],120,speeds),fineLaunch=standingLaunch(cars[53],240,speeds)
for(const [index,speed] of speeds.entries()){
  console.log(`Cayenne Turbo GT 0-${speed} km/h ${cayenne[index].toFixed(2)} / ${sportChrono[index]} s`)
  assert(Math.abs(cayenne[index]/sportChrono[index]-1)<0.04)
  assert(Math.abs(cayenne[index]-fineLaunch[index])<0.05)
}

const touring=new Drive(path,cars[60],{stability:true})
const winged=new Drive(path,cars[61],{stability:true})
assert.equal(winged.setup.gears,touring.setup.gears)
assert.equal(winged.setup.torque,touring.setup.torque)
assert.equal(winged.setup.brakes,touring.setup.brakes)
assert(winged.car.down>touring.car.down&&winged.setup.aeroFront<touring.setup.aeroFront)
assert.equal(touring.setup.gearbox,'touringPDK')
assert.equal(touring.setup.gears.length,7)
assert.equal(Math.max(...touring.setup.torque.map(([,torque])=>torque)),470)
const peakPower=Math.max(...touring.setup.torque.map(([rpm,torque])=>rpm*torque*Math.PI/30000))
assert(Math.abs(peakPower-375)<0.1)
for(const variant of [touring,winged]){
  variant.speed=200/3.6
  for(let frame=0;frame<240;frame++){
    variant.tick(1/120,frame<120?{throttle:1,drs:true}:{brake:1})
    if(frame===0){
      const downforce=variant.downforce/9.81
      if(variant===winged)assert(Math.abs(downforce-409/3)<0.2)
      console.log(`${variant.car.name} at 200 km/h ${downforce.toFixed(1)} kgf`)
    }
    assert(!variant.drsReady&&variant.trim===0&&variant.airbrake===0)
  }
  const normal=standingLaunch(variant.car,120,speeds),fine=standingLaunch(variant.car,240,speeds)
  for(const [index,speed] of speeds.entries()){
    console.log(`${variant.car.name} 0-${speed} km/h ${normal[index].toFixed(2)} s`)
    assert(Math.abs(normal[index]-fine[index])<0.05)
  }
  assert(Math.abs(normal[0]-3.4)<0.15)
}

function hybridCycle(car,frequency){
  const sim=new Drive(path,car,{stability:true})
  const {energy,wheels}=sim
  assert.equal(energy.frontMotor,[6,8,9,10].includes(car.id))
  assert.equal(energy.prototype,car.type==='P')
  assert.equal(energy.lapUseLimit,Infinity)
  assert.equal(energy.lapRegenLimit,Infinity)
  const initial=energy.soc*energy.capacity
  sim.speed=65
  for(let frame=0;frame<frequency*4;frame++){
    const braking=frame>=frequency*2
    sim.tick(1/frequency,braking?{brake:1}:{throttle:1})
    assert(energy.soc>=0&&energy.soc<=1)
    assert(Math.abs(initial-energy.lapUsed+energy.lapRecovered-energy.soc*energy.capacity)<0.001)
    assert(energy.driveKW<=energy.peak/930+1e-6&&energy.regenKW<=energy.recovery/1000+1e-6)
    assert(braking?energy.driveKW===0:energy.regenKW===0)
    let regeneration=0
    for(const wheel of wheels){
      if(!energy.road?.front&&wheel.front!==energy.frontMotor)assert.equal(wheel.recoveryForce,0)
      regeneration+=wheel.recoveryForce*wheel.signedSpeed
    }
    assert(Math.abs(regeneration*0.88-energy.regenKW*1000)<1e-5)
  }
  assert(energy.lapUsed>10000&&energy.lapRecovered>10000)
  const charge=energy.soc
  sim.reset()
  assert(energy.soc===charge&&energy.motorTorque.every(value=>value===0)&&energy.driveKW===0&&energy.regenKW===0)
  sim.speed=65;energy.soc=0
  sim.tick(1/frequency,{throttle:1})
  assert(energy.driveKW===0&&energy.frontSplit===0&&energy.motorTorque[0]===0)
  energy.soc=1
  sim.tick(1/frequency,{brake:1})
  assert(energy.regenKW===0)
  return energy
}
for(const car of [...cars.slice(6,11),cars[23],cars[24],cars[28],cars[29],cars[35]]){
  const normal=hybridCycle(car,120),fine=hybridCycle(car,240)
  assert(Math.abs(normal.lapUsed/fine.lapUsed-1)<0.06)
  assert(Math.abs(normal.lapRecovered/fine.lapRecovered-1)<0.06)
  const axle=normal.road?.front?'dual axle':normal.frontMotor?'front':'rear'
  console.log(`${car.name} ${axle} hybrid, ${(normal.lapUsed/1000).toFixed(1)} kJ deployed, ${(normal.lapRecovered/1000).toFixed(1)} kJ recovered`)
  if(!normal.road?.front)continue
  const hybrid=new Drive(path,car,{stability:true})
  hybrid.speed=40
  hybrid.tick(1/120,{throttle:1})
  assert(hybrid.energy.motorTorque.every(value=>value>0))
  hybrid.tick(1/120,{brake:1})
  assert(hybrid.energy.motorTorque.every(value=>value<0))
  if(car.id===29){
    hybrid.speed=80
    hybrid.tick(1/120,{throttle:1})
    assert.equal(hybrid.energy.frontSplit,0)
    assert.equal(hybrid.energy.motorTorque[0],0)
    hybrid.tick(1/120,{brake:1})
    assert.equal(hybrid.energy.motorTorque[0],0)
  }
}

function contamination(wet,city,frequency,slip){
  const route={...path,track:{...track,city}}
  const sim=new Drive(route,cars[60],{wet,wear:false})
  const wheel=sim.wheels[0]
  const grip=()=>tyreCondition(wheel,sim.setup.optimum,sim.settings)
  const clean=grip()
  wheel.looseShare=1
  for(let frame=0;frame<frequency;frame++)tyreWork(sim,wheel,1/frequency,10,0,0)
  const initial=wheel.dirt
  assert(city?initial===0:initial>0.75&&initial<1)
  sim.reset()
  assert.equal(wheel.dirt,initial)
  assert(city?grip()===clean:grip()<clean)
  wheel.slip=slip
  for(let frame=0;frame<frequency;frame++)tyreWork(sim,wheel,1/frequency,35,0,0)
  return wheel.dirt
}

for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{wet})
  const [gravel,grass]=sim.wheels
  for(const wheel of [gravel,grass]){
    wheel.looseShare=1
    wheel.gravelShare=Number(wheel===gravel)
    for(let frame=0;frame<frequency;frame++)tyreWork(sim,wheel,1/frequency,10,1500,0)
  }
  assert(gravel.wear>grass.wear&&gravel.dirt>0&&gravel.dirt<grass.dirt)
  assert(Math.abs(gravel.dirt-(1-Math.exp(-4.6/(wet?3.9:6.1))))<1e-9)
  const dirty=gravel.dirt
  sim.reset()
  const grip=()=>tyreCondition(gravel,sim.setup.optimum,sim.settings)
  const first=grip()
  assert(first>tyreCondition(grass,sim.setup.optimum,sim.settings))
  for(let frame=0;frame<frequency;frame++)tyreWork(sim,gravel,1/frequency,25,0,0)
  assert(grip()>first&&gravel.dirt<dirty)
}
console.log(`${cars.length*6} gravel abrasion, pickup and asphalt grip recovery checks passed`)

for(const car of cars)for(const wet of [false,true])for(const lost of [0,0.65]){
  const sim=new Drive(path,car,{wet,wear:false})
  const wheel=sim.wheels[0]
  wheel.pressureLoss=lost
  const dryPower=rollingResistance(sim,wheel)*wheel.load*28
  for(const [loose,gravel,hydro] of [[1,0,0],[1,1,0],[0,0,0.35],[0.5,0.5,0.17]]){
    Object.assign(wheel,{looseShare:loose,gravelShare:gravel,hydro})
    const power=rollingResistance(sim,wheel)*wheel.load*28
    assert(power>dryPower)
    tyreWork(sim,wheel,1/120,28,2500,power)
    assert(Math.abs(wheel.tyreHeat-(2500*0.383+dryPower*0.407))<1e-8)
  }
}
console.log(`${cars.length*16} soil, gravel and water displacement losses excluded from tyre heat`)

function hybridLimits(car,wet,stability){
  const sim=new Drive(path,car,{wet,stability})
  const {energy,wheels}=sim,{road}=energy
  let peak=0
  for(let frame=0;frame<120*28;frame++){
    if(frame===120*19)energy.soc=0.04
    if(frame===120*21)energy.temperature=76
    const speed=sim.speed*3.6
    sim.tick(1/120,{throttle:1})
    const frontPower=road.front*(road.disconnect?Math.max(0,Math.min(1,(road.disconnect-speed)/8)):1)
    const front=wheels[0].shaftPower+wheels[1].shaftPower
    const rear=(wheels[2].shaftPower+wheels[3].shaftPower)*energy.share
    assert(front<=frontPower*energy.motorAvailability*0.947+1e-6)
    assert(rear<=road.rear*energy.motorAvailability*0.947+1e-6)
    assert(Math.abs(front+rear-energy.driveKW*1000*0.947*0.93)<1e-5)
    peak=Math.max(peak,(front+rear)/(frontPower+road.rear)/0.947)
  }
  return peak
}
for(const id of [23,24,28,29,35]){
  const car=cars[id]
  const peak=Math.max(hybridLimits(car,false,true),hybridLimits(car,true,false))
  console.log(`${car.name} motor limit ${(peak*100).toFixed(2)}% across assisted dry and unassisted wet acceleration`)
}

let regenPairs=0
for(const car of cars){
  const sim=new Drive(path,car,{})
  const {energy,wheels}=sim
  if(!energy)continue
  for(const front of [true,false]){
    const ev=energy.type==='EV'
    const active=ev||(energy.road?front?energy.road.front>0:true:front===energy.frontMotor)
    if(!active)continue
    const independent=front?[24,32,35,50].includes(car.id):[32,47,49,50].includes(car.id)
    const [left,right]=front?wheels:wheels.slice(2)
    for(const frequency of [60,120,240])for(const speed of [16,0,-16]){
      sim.reset()
      sim.speed=23
      Object.assign(left,{signedSpeed:speed,brakeHeat:speed?2400:0,recoverable:speed?2400:0,rollingRadius:left.radius*0.95})
      Object.assign(right,{signedSpeed:26,brakeHeat:9300,recoverable:9300})
      const initial=left.brakeHeat+right.brakeHeat
      accountPower(sim,1/frequency)
      const mechanical=left.recoveryForce*speed+right.recoveryForce*26
      const friction=left.brakeHeat+right.brakeHeat
      assert(Math.abs(mechanical+friction-initial)<1e-7)
      assert(Math.abs(mechanical*(ev?0.81:0.88)-energy.regenKW*1000)<1e-7)
      if(independent)assert(right.recoveryForce>0)
      else if(speed>0){
        assert(left.recoveryForce>0)
        assert(Math.abs(left.recoveryForce*left.rollingRadius-right.recoveryForce*right.rollingRadius)<1e-7)
      }else assert.equal(mechanical,0)
      regenPairs++
    }
  }
}
console.log(`${regenPairs} coupled and independent motor brake tests passed unequal grip, lock and reversed rotation`)

function racingMotorLimits(car,frequency,wet){
  const sim=new Drive(path,car,{wet,stability:!wet})
  const {energy,wheels}=sim
  if(!energy||energy.road)return 0
  const electric=energy.type==='EV'
  let checked=0
  for(const speed of electric?[-4,18,44,68]:[20,48,65])for(const depleted of [false,true]){
    sim.reset()
    sim.speed=speed
    sim.reverseTime=speed<0?1:0
    energy.soc=depleted?10/energy.capacity:0.8
    if(!electric)energy.lapUsed=depleted&&Number.isFinite(energy.lapUseLimit)?energy.lapUseLimit-10:0
    for(let frame=0;frame<frequency;frame++){
      const charge=energy.capacity*energy.soc
      sim.tick(1/frequency,speed<0?{brake:1}:{throttle:1})
      let mechanical=0
      for(const wheel of wheels){
        const share=electric?1:wheel.front!==energy.frontMotor?0:wheel.front?1:energy.share
        const output=wheel.shaftPower*share
        mechanical+=output
        assert(output<=(electric?wheel.motorBudget:energy.motorBudget/2)+1e-6,`${car.name} excess motor output ${output}`)
      }
      assert(Math.abs(mechanical-energy.driveKW*1000*(electric?0.905:0.947*0.93))<1e-5,`${car.name} unaccounted shaft power`)
      assert(Math.abs(charge+(energy.regenKW-energy.driveKW)*1000/frequency-energy.capacity*energy.soc)<1e-6)
      checked+=Number(mechanical>0)
    }
  }
  assert(checked>0,car.name)
  return checked
}
let motorFrames=0
for(const car of cars)for(const frequency of [60,120,240])for(const wet of [false,true])motorFrames+=racingMotorLimits(car,frequency,wet)
console.log(`${motorFrames} powered EV and racing ERS frames passed wet and dry shaft energy at 60, 120 and 240 Hz`)

function wheelspin(stability,frequency){
  const sim=new Drive(path,cars[26],{stability})
  const wheel=sim.wheels[2]
  for(let frame=0;frame<frequency/4;frame++)sim.tick(1/frequency,{throttle:1})
  const slip=wheel.rimSpeed-wheel.hubSpeed
  assert(sim.wheels[0].overspeed===0&&wheel.tyreHeat>0)
  const heat=wheel.tyreHeat
  sim.reset()
  assert(!wheel.rimSpeed&&!wheel.overspeed&&!wheel.hubSpeed)
  return {slip,heat}
}
const assistedSpin=wheelspin(true,120),spin=wheelspin(false,120),fineSpin=wheelspin(false,240)
assert(spin.slip>5&&assistedSpin.slip<1&&spin.heat>assistedSpin.heat)
assert(Math.abs(spin.slip-fineSpin.slip)<0.5)
for(const wet of [false,true]){
  const residual=contamination(wet,false,120,0)
  assert.equal(contamination(wet,true,120,0),0)
  assert(contamination(wet,false,120,0.5)<residual)
  assert(Math.abs(residual-contamination(wet,false,240,0))<1e-10)
}

let maximumRise=0,maximumLoss=0
for(const car of cars)for(const wet of [false,true]){
  const route={...path,track:{...track,id:'FR2'}}
  const sim=new Drive(route,car,{wet})
  for(const wheel of sim.wheels){
    let resistance=0,grip=0,wear=0
    for(const edge of [1.56,2.5,3.94,4.7]){
      assert.equal(roadProfile(wheel,route,point(0),edge,15,35),0)
      assert.equal(wheel.looseShare,0)
      assert.equal(wheel.runoffShare,edge===1.56?0.5:1)
      assert.equal(wheel.redZoneShare,edge<3.94?0:edge===3.94?0.5:1)
      const rolling=rollingResistance(sim,wheel),traction=groundGrip(sim,wheel)
      const prior=wheel.wear
      tyreWork(sim,wheel,1/120,35,1200,0)
      assert(rolling>resistance&&traction>grip&&wheel.wear-prior>wear)
      assert.equal(wheel.dirt,0)
      resistance=rolling;grip=traction;wear=wheel.wear-prior
    }
  }
}
console.log(`${cars.length} vehicles passed dry and wet Paul Ricard blue and red runoff transitions`)
for(const car of cars)for(const wet of [false,true]){
  const route={...path,track:{...track,id:'DE2'}}
  const sim=new Drive(route,car,{wet})
  for(const wheel of sim.wheels){
    const local={...point(0),paverSide:wheel.side}
    const profile=(edge,distance=0)=>roadProfile(wheel,route,local,edge,0,35,wheel.side,distance)
    profile(1.56)
    assert.equal(wheel.paverShare,0.5)
    assert.equal(wheel.paintShare,0.5)
    const partial=groundGrip(sim,wheel)
    assert.equal(profile(2),0.0036)
    assert.equal(wheel.road,'paver')
    assert.equal(wheel.looseShare,0)
    const grip=groundGrip(sim,wheel)
    assert(partial>grip)
    assert(Math.abs(grip-(wet?0.58:0.746))<1e-9)
    assert(Math.abs(rollingResistance(sim,wheel)-0.052)<1e-9)
    tyreWork(sim,wheel,1/120,35,1200,0)
    assert.equal(wheel.dirt,0)
    assert(Math.abs(profile(2,4.12/16))<1e-10)
    roadProfile(wheel,route,local,2,0,35,-wheel.side)
    assert.equal(wheel.paverShare,0)
    assert.equal(wheel.looseShare,1)
    profile(2)
  }
  sim.reset(true)
  assert(sim.wheels.every(wheel=>wheel.paverShare===0))
}
console.log(`${cars.length} vehicles passed dry and wet Nordschleife paver contact, rolling drag and joint averaging`)
for(const [id,zones] of Object.entries(kerbZones)){
  const route={...path,track:tracks.find(track=>track.id===id)}
  for(const zone of zones){
    const bend=route.track.landmarks[zone.turn-1]
    for(const speed of [0,19,70])for(const frequency of [60,120,240]){
      const distance=speed/frequency
      for(const contactLength of [0.11,0.21]){
        const wheel={side:zone.side,treadWidth:0.28,contactLength}
        const footprint=Math.max(contactLength,distance)
        const first=bend.distance+zone.start,last=zone.end===undefined?bend.exit+zone.exit:bend.distance+zone.end
        for(const [boundary,sign] of [[first,1],[last,-1]])for(const portion of [0.1,0.5,0.9]){
          const position=boundary+sign*(portion-0.5)*footprint
          roadProfile(wheel,route,point(0),4.95,position,speed,zone.side,distance)
          let expected=1-portion
          for(const adjacent of zones){
            if(adjacent===zone||adjacent.side!==zone.side)continue
            const next=route.track.landmarks[adjacent.turn-1]
            const from=next.distance+adjacent.start,to=adjacent.end===undefined?next.exit+adjacent.exit:next.distance+adjacent.end
            expected-=Math.max(0,Math.min(to,position+footprint/2)-Math.max(from,position-footprint/2))/footprint
          }
          assert(Math.abs(wheel.looseShare-expected)<1e-8,`${id} T${zone.turn} runoff share at ${position}`)
          assert(wheel.curbShare+wheel.looseShare+wheel.paintShare<=1+1e-8)
        }
      }
    }
    for(const [start,end,inner,outer,height] of zone.bumps){
      const edge=(inner+outer)/2,station=bend.distance+(start+end)/2
      const wheel={side:zone.side,treadWidth:0.28}
      for(const lap of [-1,0,1]){
        const position=station+route.track.length*lap
        const result=roadProfile(wheel,route,point(0),edge,position,42)
        assert(Math.abs(result-height)<1e-8,`${id} T${zone.turn} expected ${height}, got ${result}`)
        assert.equal(wheel.road,'curb')
        assert.equal(wheel.looseShare,0)
        assert(Math.abs(roadProfile(wheel,route,point(0),inner,position,42)-height/2)<1e-8)
        roadProfile(wheel,route,point(0),4.95,position,42)
        assert.equal(wheel.road,'asphalt')
        roadProfile(wheel,route,point(0),4.95,position,42,-zone.side)
        assert.equal(wheel.looseShare,1)
      }
      if(end-start<1)for(const frequency of [60,120,240]){
        const step=70/frequency
        let area=0
        for(let index=-2;index<=2;index++){
          const rise=roadProfile(wheel,route,point(0),edge,station+(index+0.43)*step,70,zone.side,step)
          area+=rise*step
        }
        assert(Math.abs(area-(end-start)*height)<1e-8,`${id} T${zone.turn} ${frequency} Hz, area ${area}, expected ${(end-start)*height}`)
      }
    }
  }
}
console.log('Raised kerbs in Monza, Barcelona, Sochi and Istanbul passed partial tread, lap wrapping and 70 m/s sweeps')
for(const car of cars)for(const frequency of [60,120,240]){
  const bend={...point(0),curve:0.003,width:7}
  const local={...path,track:{...track,width:7},get:()=>bend}
  const sim=new Drive(local,car,{})
  const wheel=sim.wheels[1]
  const mount=()=>{
    sim.reset(true)
    sim.speed=21;sim.side=7+0.73-wheel.offset
    contactPatch(sim,1/frequency,bend,0,0)
  }
  mount()
  assert(wheel.curbShare>0.99&&wheel.rimStrike===0)
  sim.damage.corners=[0,1,0,0]
  wheel.lostCharge=0.8*wheel.pressureKPa/(wheel.gasTemp+273.15)
  mount()
  assert(wheel.rimStrike>0&&wheel.rimStrike<=0.84&&sim.steeringPull>0.3)
  const firstStrike=wheel.rimStrike
  for(let frame=0;frame<frequency;frame++)contactPatch(sim,1/frequency,bend,0,0)
  assert(wheel.rimStrike===0&&wheel.load>0&&wheel.rimStrikePeak>=firstStrike)
  sim.settings.damage=false
  mount()
  assert(wheel.rimStrike===0&&wheel.rimStrikePeak===0&&wheel.pressureLoss===0)
}
console.log(`${cars.length} cars passed transient deflated wheel impacts on raised kerbs at 60, 120 and 240 Hz`)
{
  const monaco=tracks.find(track=>track.id==='MC'),route={...path,track:monaco}
  const sim=new Drive(route,cars[60],{wet:true}),wheel=sim.wheels[0]
  const bend=monaco.landmarks[3],inside=bend.direction==='R'?1:-1
  for(const lap of [-1,0,1]){
    const position=bend.distance+monaco.length*lap
    assert.equal(roadProfile(wheel,route,{curve:0.01},0.66,position,31,inside),0)
    assert.equal(wheel.road,'paint')
    assert(roadProfile(wheel,route,{curve:0.01},0.66,position,31,-inside)>0.02)
    const station=1695+monaco.length*lap
    const grip=wetGrip(sim,wheel,point(0),0,0,station,55)
    const film=wheel.water
    const uncovered={...sim,path:{...route,track:{...monaco,id:'open'}}}
    const open=wetGrip(uncovered,wheel,point(0),0,0,station,55)
    assert(grip>open&&Math.abs(film-0.1*wheel.water)<1e-9)
  }
}
for(const car of cars){
  const lock=car.type==='F'?0.513:car.type==='R'?0.621:0.57
  const direct=new Drive(path,car,{stability:true}),normal=new Drive(path,car,{stability:true})
  for(const sim of [normal,direct]){
    sim.speed=44;sim.started=true
    for(let frame=0;frame<120;frame++){
      const last=sim.steer
      sim.tick(1/120,{wheelSteer:sim===direct,steer:0.25})
      assert(Math.abs(sim.steer-last)<2.66/120)
    }
  }
  assert(Math.abs(direct.steer-0.25*lock)<0.0001&&normal.steer<direct.steer)
}
console.log(`${cars.length} cars passed wheel lock override and steering rate limit`)
for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive(path,car,{wet})
  const bend={curve:0.006}
  for(const wheel of sim.wheels.filter(wheel=>wheel.side>0)){
    let height=0,grip=1
    for(let edge=-250;edge<=1900;edge++){
      const next=roadProfile(wheel,path,bend,edge/1000,2,31)
      const traction=groundGrip(sim,wheel)
      if(!edge)assert.equal(wheel.curbShare,0.5)
      if(edge===1630){
        assert.equal(wheel.looseShare,0.5)
        assert(Math.abs(rollingResistance(sim,wheel)-0.0782)<1e-10)
      }
      assert(Math.abs(wheel.looseShare+wheel.curbShare+wheel.paintShare-Math.min(1,Math.max(0,edge/1000/wheel.treadWidth+0.5)))<1e-10)
      assert(traction>0&&traction<=1)
      maximumRise=Math.max(maximumRise,Math.abs(next-height))
      maximumLoss=Math.max(maximumLoss,Math.abs(grip-traction))
      height=next;grip=traction
    }
  }
}
assert(maximumRise<0.0004&&maximumLoss<0.003)
console.log(`Per mm of lateral travel, maximum step ${(maximumRise*1000).toFixed(3)} mm, grip change ${(maximumLoss*100).toFixed(3)} percent`)

for(const [id,...targets] of launches){
  const car=cars[id],normal=launch(car),fine=launch(car,240)
  const labels=['60 mph','100 mph','quarter mile']
  const source=id===45?'estimate':'test'
  console.log(car.name,source,normal.map((result,index)=>`${labels[index]} ${result.toFixed(2)} / ${targets[index]} s`).join(' | '))
  for(const [index,target] of targets.entries()){
    assert(Math.abs(normal[index]/target-1)<0.055,`${car.name} ${labels[index]} acceleration outside calibration band`)
    assert(Math.abs(normal[index]-fine[index])<0.05)
  }
}

for(const id of [1,2,4]){
  const sim=new Drive(path,cars[id],{wet:true})
  for(const wheel of sim.wheels){
    assert.equal(wheel.treadWidth,wheel.front?0.305:0.405)
    assert.equal(wheel.tyreWidth,sim.car.wheels[wheel.front?0:1][1])
  }
}

function damagedBraking(car,wet,stability,frequency){
  const sim=new Drive(path,car,{wet,stability,damage:true})
  sim.speed=100/3.6
  sim.damage.left=sim.damage.total=0.7
  let peakYaw=0
  while((sim.speed!==0||sim.lat!==0)&&sim.clock<12){
    sim.tick(1/frequency,{brake:1})
    assert.equal(sim.throttle,0,`${car.name} reverse selected while sliding`)
    peakYaw=Math.max(peakYaw,Math.abs(sim.yawRate))
  }
  assert(sim.valid&&sim.speed===0&&sim.lat===0)
  return {drift:Math.abs(sim.x),peakYaw}
}

let worstDrift=0,largestChange=0
for(const car of cars)for(const wet of [false,true]){
  const {drift,peakYaw}=damagedBraking(car,wet,true,120)
  const unassisted=damagedBraking(car,wet,false,120)
  const difference=Math.abs(drift-damagedBraking(car,wet,true,240).drift)
  assert(peakYaw<unassisted.peakYaw*0.5,`${car.name} yaw rate ${peakYaw} rad/s with stability, ${unassisted.peakYaw} rad/s without`)
  assert(drift<1.5,`${car.name} drift ${drift} m with stability`)
  assert(difference<0.1,`${car.name} drift varies by ${difference} m between updates`)
  worstDrift=Math.max(worstDrift,drift)
  largestChange=Math.max(largestChange,difference)
}
console.log(`Assisted stops with flank damage, peak drift ${worstDrift.toFixed(3)} m, 120/240 Hz difference ${largestChange.toFixed(3)} m`)

function brakingInTurn(car,wet,steer,frequency){
  const sim=new Drive(path,car,{wet,stability:true})
  sim.speed=32;sim.started=true
  let distance=0,peakSlip=0
  for(let frame=0;frame<frequency*10&&(sim.speed||sim.lat);frame++){
    const brake=frame>=frequency/2?1:0
    const speed=Math.hypot(sim.speed,sim.lat)
    sim.tick(1/frequency,{steer,brake})
    if(!brake)continue
    assert.equal(sim.throttle,0)
    distance+=(speed+Math.hypot(sim.speed,sim.lat))/(2*frequency)
    if(sim.speed>5)peakSlip=Math.max(peakSlip,Math.abs(Math.atan2(sim.lat,sim.speed)))
  }
  assert(sim.valid&&sim.speed===0&&sim.lat===0&&sim.yaw*steer>0,`${car.name} ${wet?'wet':'dry'} at ${frequency} Hz, steer ${steer}, yaw ${sim.yaw}`)
  return {distance,peakSlip,yaw:sim.yaw}
}

let maxSlip=0,maxDistanceError=0,maxYawError=0,stops=0
for(const car of cars)for(const wet of [false,true])for(const steer of [0.16,0.34,0.5,0.75,1]){
  const normal=brakingInTurn(car,wet,steer,120)
  const fine=brakingInTurn(car,wet,steer,240)
  const mirror=brakingInTurn(car,wet,-steer,120)
  assert(Math.abs(normal.yaw+mirror.yaw)<1e-6&&Math.abs(normal.distance-mirror.distance)<1e-6)
  maxSlip=Math.max(maxSlip,normal.peakSlip)
  maxDistanceError=Math.max(maxDistanceError,Math.abs(normal.distance-fine.distance))
  maxYawError=Math.max(maxYawError,Math.abs(normal.yaw-fine.yaw))
  stops++
}
console.log(`${stops} mirrored cornering stops from 32 m/s, peak sideslip ${(maxSlip*180/Math.PI).toFixed(2)} degrees, maximum 120/240 Hz differences ${maxDistanceError.toFixed(3)} m and ${(maxYawError*180/Math.PI).toFixed(3)} degrees`)
assert(maxSlip<0.23&&maxDistanceError<0.15&&maxYawError<0.02)

function steeringStep(car,wet,speed,frequency,direction=1){
  const sim=new Drive(path,car,{wet,stability:true})
  Object.assign(sim,{speed,started:true})
  let peak=0,corner=0
  for(let frame=0;frame<frequency*3;frame++){
    sim.tick(1/frequency,{steer:frame<frequency/3?direction:0,throttle:0,brake:0})
    peak=Math.max(peak,Math.abs(sim.yawRate))
    corner=Math.max(corner,Math.abs(sim.lateral)/9.81)
  }
  assert(sim.valid&&peak>0&&sim.yaw*direction>0&&corner>0)
  assert(Math.abs(sim.yawRate)<0.1&&Math.abs(sim.lat)<1,`${car.name} unstable at ${speed} m/s`)
  return {peak,corner,yaw:sim.yaw}
}

function axleTest(drive,wet,thrust,steer){
  const car={...cars[0],id:cars.length,drive,wheels:[[1.6,0.285,0.35],[1.6,0.285,0.35]]}
  const sim=new Drive(path,car,{wet,stability:true})
  const weight=car.mass*9.81
  sim.speed=20;sim.steer=steer
  for(let frame=0;frame<30;frame++){
    sim.yawRate=0
    sim.sideTransfer=0;sim.longTransfer=0
    contactPatch(sim,1/120,point(0),weight*thrust,0,false)
  }
  const [left,right,backLeft,backRight]=sim.wheels
  const sideForce=wheel=>wheel.forceLat*Math.cos(wheel.steer)-wheel.forceLong*Math.sin(wheel.steer)
  const front=(sideForce(left)+sideForce(right))/weight
  const rear=(sideForce(backLeft)+sideForce(backRight))/weight
  return {front,rear,force:sim.accel/9.81,rate:sim.yawRate*120}
}

for(const wet of [false,true]){
  const [front,rear,both]=['FWD','RWD','AWD'].map(drive=>axleTest(drive,wet,0.39,0.09))
  const full=['FWD','RWD','AWD'].map(drive=>axleTest(drive,wet,0.86,0.12))
  const straight=['FWD','RWD','AWD'].map(drive=>axleTest(drive,wet,0.86,0))
  console.log(`${wet?'Wet':'Dry'} drive response [FWD, RWD, AWD]`)
  console.table([front,rear,both])
  assert(front.front<both.front&&both.front<rear.front)
  assert(Math.abs(full[0].front-full[2].front)<0.002&&full[1].front>full[2].front)
  assert(Math.abs(straight[0].force-straight[1].force)<0.01)
  assert(straight[2].force>straight[1].force+0.15)
}

for(const speed of [16,28,42,56,72]){
  let tested=0,largest=0,lowest=Infinity,highest=0
  for(const car of cars){
    if(car.limit/3.6<speed)continue
    for(const wet of [false,true]){
      const normal=steeringStep(car,wet,speed,120)
      const fine=steeringStep(car,wet,speed,240)
      const left=steeringStep(car,wet,speed,120,-1)
      const difference=Math.abs(normal.yaw-fine.yaw)
      assert(difference<0.015,`${car.name} step response varies by ${difference} rad`)
      assert(Math.abs(normal.yaw+left.yaw)<1e-6,`${car.name} steering asymmetry`)
      largest=Math.max(largest,difference)
      lowest=Math.min(lowest,normal.corner)
      highest=Math.max(highest,normal.corner)
      tested++
    }
  }
  console.log(`${speed} m/s, ${tested} wet and dry trials, peak lateral response ${lowest.toFixed(2)} to ${highest.toFixed(2)} g, largest 120/240 Hz heading difference ${(largest*180/Math.PI).toFixed(3)} degrees`)
}
