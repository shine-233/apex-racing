const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const bundle=buildSync({
  stdin:{contents:`export {cars} from './catalog.js';export {transmission,boostFactor,rollingGearScale,gearRecovery,frontDrive,clutchTorqueFactor} from './transmission.js';export {chassis,footprint,powertrain} from './tyres.js';export {powerStorage,accountPower} from './energy.js';export {Drive} from './drive.js'`,resolveDir:__dirname},
  bundle:true,platform:'node',format:'cjs',write:false
})
const runtime={exports:{}}
new Function('module','exports','require',bundle.outputFiles[0].text)(runtime,runtime.exports,require)
const {cars,transmission,boostFactor,rollingGearScale,gearRecovery,frontDrive,clutchTorqueFactor,chassis,footprint,powertrain,powerStorage,accountPower,Drive}=runtime.exports

function near(actual,expected,tolerance=1e-9){
  assert(Math.abs(actual-expected)<tolerance,`${actual} vs ${expected}`)
}

const dualClutchModels=[27,33,36,56,57,60,61]
let clutchCases=0
for(const car of cars){
  const setup=chassis(car,false,'A01')
  const shaped=dualClutchModels.includes(car.id)
  for(const throttle of [0,0.1,0.5,1]){
    const sample=phase=>clutchTorqueFactor({car,setup,throttle,shift:(1-phase)*setup.shiftTime})
    near(sample(1),1)
    near(sample(1.1),1)
    if(!setup.shiftTime)continue
    if(!shaped){
      for(const phase of [0,0.25,0.5,0.75,0.99])near(sample(phase),setup.shiftTorque)
      continue
    }
    near(sample(0),1)
    near(sample(0.25),sample(0.5))
    near(sample(0.75),sample(0.5))
    near(sample(0.125),(1+sample(0.5))/2)
    let previous=1,average=0
    for(let index=1;index<=400;index++){
      const phase=index/400,factor=sample(phase)
      assert(factor>=0&&factor<=1)
      near(factor,sample(1-phase))
      if(phase<=0.5)assert(factor<=previous+1e-12)
      else assert(factor>=previous-1e-12)
      average+=(previous+factor)/800
      previous=factor
    }
    near(average,setup.shiftTorque)
    for(const frequency of [5,15,30,59.94,60,120,144,240]){
      const dt=1/frequency
      let deficit=0
      for(let shift=setup.shiftTime;shift>0;shift-=dt){
        const factor=clutchTorqueFactor({setup,shift,throttle},dt)
        assert(factor>=0&&factor<=1)
        deficit+=dt*(1-factor)
      }
      near(1-deficit/setup.shiftTime,setup.shiftTorque)
      clutchCases++
    }
    const steps=[0.015,0.066,0.017,0.31]
    let remaining=setup.shiftTime,loss=0
    for(const dt of steps){
      const factor=clutchTorqueFactor({setup,shift:remaining},dt)
      const samples=8192
      let expected=0
      for(let index=0;index<samples;index++)expected+=sample(1-(remaining-dt*(index+0.5)/samples)/setup.shiftTime)/samples
      near(factor,expected,1e-7)
      loss+=(1-factor)*dt
      remaining-=dt
    }
    near(loss/setup.shiftTime,1-setup.shiftTorque)
  }
}
console.log(`${clutchCases} dual-clutch torque transfer curves and shift averages passed`)

const mp4=cars[3]
const standard=transmission(mp4)
const low={setup:standard,rev:0.2,boost:0.65,turbine:0,shift:0}
boostFactor(low,0.045,1)
near(low.boost,0.65/Math.E)
const partial={setup:standard,rev:0.9,boost:0.6,turbine:1,shift:0}
boostFactor(partial,0.01,0.5)
assert(partial.boost>0.6)

function reference(initial,throttle,seconds){
  const {setup,shift}=initial
  const [lag,,knee,retention]=setup.turbo
  const opening=throttle*(shift?0.08:1)
  const inlet=Math.min(1,opening*2)
  const fraction=Math.max(0,Math.min(1,(initial.rev-0.28)/(knee-0.28)))
  const flow=3*fraction**2-2*fraction**3
  const target=flow*(retention+(1-retention)*Math.sqrt(opening))
  const time=target>initial.turbine?lag*setup.compressionWork*(1.7-0.74*flow):0.45
  const turbineAt=elapsed=>target+(initial.turbine-target)*Math.exp(-elapsed/time)
  const slope=(elapsed,pressure)=>{
    const difference=inlet*turbineAt(elapsed)-pressure
    return difference/(difference>0?0.072:0.045)
  }
  const count=12000,dt=seconds/count
  let pressure=initial.boost
  for(let frame=0;frame<count;frame++){
    const elapsed=frame*dt
    const start=slope(elapsed,pressure)
    const middle=slope(elapsed+dt/2,pressure+dt*start/2)
    const end=slope(elapsed+dt,pressure+dt*(2*middle-start))
    pressure+=dt*(start+4*middle+end)/6
  }
  return {boost:pressure,turbine:turbineAt(seconds)}
}

let pressureTrials=0,torqueTrials=0,hybridTrials=0
for(const track of ['A01','MX','AZ']){
  const setup=chassis(mp4,false,track)
  for(const [boost,turbine,throttle,shift] of [[0.8,0.05,1,0],[0.1,1,0.5,0],[0.6,1,0.5,0],[0.01,0.96,1,0.5],[0.3,0.3,0.9,0],[0.4,0.6,0,0]]){
    const initial={setup,rev:0.85,boost,turbine,shift}
    const expected=reference(initial,throttle,0.5)
    for(const frequency of [2,60,120,240]){
      const sim={...initial}
      for(let frame=0;frame<frequency/2;frame++)boostFactor(sim,1/frequency,throttle)
      near(sim.boost,expected.boost,1e-8)
      near(sim.turbine,expected.turbine)
      pressureTrials++
    }
  }
  for(const rev of [0.2,0.28,0.35,0.49,0.66,0.67,0.9])for(const throttle of [0.2,0.5,1]){
    const initial={setup,rev,boost:0.15,turbine:0.28,shift:setup.shiftTime}
    const cut=reference(initial,throttle,initial.shift)
    const resumed=reference({...initial,...cut,shift:0},throttle,0.5-initial.shift)
    for(const frequency of [2,60,120,240]){
      const sim={...initial}
      for(let frame=0;frame<frequency/2;frame++){
        sim.shift=Math.max(0,initial.shift-frame/frequency)
        boostFactor(sim,1/frequency,throttle)
      }
      near(sim.boost,resumed.boost,1e-8)
      near(sim.turbine,resumed.turbine)
      pressureTrials++
    }
  }
}

let boostShifts=0
for(const track of ['A01','MX','AZ'])for(const car of cars){
  const setup=chassis(car,false,track)
  if(!setup.turbo)continue
  const initial={setup,rev:0.88,boost:0.86,turbine:0.95,shift:setup.shiftTime}
  const referenceStep={...initial}
  boostFactor(referenceStep,setup.shiftTime,1)
  referenceStep.shift=0
  const expected=boostFactor(referenceStep,0.5-setup.shiftTime,1)
  for(const frequency of [2,60,120,240]){
    const sim={...initial}
    let output
    for(let frame=0;frame<frequency/2;frame++){
      sim.shift=Math.max(0,setup.shiftTime-frame/frequency)
      output=boostFactor(sim,1/frequency,1)
    }
    near(output,expected)
    near(sim.boost,referenceStep.boost)
    near(sim.turbine,referenceStep.turbine)
    boostShifts++
  }
}
console.log(`${boostShifts} partial-frame boost cut and recovery cases passed`)

for(const car of cars){
  const sea=chassis(car,false,'A01')
  assert(sea.gears.length>0,car.name)
  for(const [index,gear] of sea.gears.entries()){
    assert(Number.isFinite(gear)&&gear>(sea.gears[index-1]??0),`${car.name} gear ${index+1}`)
  }
  assert(Number.isFinite(sea.reverseRedline)&&sea.reverseRedline>0,car.name)
  assert.equal(sea.compressionWork,1)
  assert.equal(transmission(car,{densityRatio:1}).compressionWork,1)
  const warm=transmission(car,{densityRatio:1,temperatureRatio:1.05})
  if(sea.turbo){
    const ratio=1/(1-sea.turbo[1])
    near(warm.compressionWork,1.05*((ratio/1.05)**(2/7)-1)/(ratio**(2/7)-1))
    assert(warm.compressionWork<1)
  }else assert.equal(warm.compressionWork,1)
  for(const track of ['MX','AZ']){
    const local=chassis(car,false,track)
    const demand=(setup,soc,gear,rev)=>{
      const speed=car.limit*setup.gears[gear-1]*rev/3.6
      const energy=powerStorage(car,track)
      if(energy)energy.soc=soc
      const sim={car,setup,wheels:setup.wheels,energy,speed,gear,rev,boost:1,turbine:1,shift:0,manualHold:1,settings:{damage:false}}
      const force=powertrain(sim,1/120,1,false)
      assert(Number.isFinite(force)&&force>0,car.name)
      return {force,speed,energy}
    }
    for(const [index,ratio] of sea.gears.entries())for(const rev of [0.72,0.9]){
      if(ratio*rev>0.98)continue
      const gear=index+1,soc=car.cyl?0:0.9
      const base=demand(sea,soc,gear,rev)
      const actual=demand(local,soc,gear,rev)
      near(actual.force/base.force,car.cyl&&!sea.turbo?local.densityRatio:1)
      torqueTrials++
      if(actual.energy?.type!=='ERS')continue
      const charged=demand(local,0.9,gear,rev)
      const assistance=(charged.force-actual.force)*charged.speed
      assert(assistance>=-1e-6&&assistance<=charged.energy.motorBudget+1e-6,car.name)
      const road=charged.energy.road
      if(road){
        const limit=road.gearLimits?.[index]??road.combined??Infinity
        assert(actual.force*actual.speed/local.efficiency+assistance/0.947<=limit+1e-6,car.name)
      }
      hybridTrials++
    }
  }
}
const count=400,step=3,track={length:count*step,width:240}
const point=index=>({x:0,y:0,z:-index*step,yaw:0,rx:1,rz:0,bank:0,grade:0,curve:0})
const points=Array.from({length:count},(_,index)=>point(index))
const path={get:index=>points[index]??point(index),points,track,step,count}
let clutchForceCases=0
for(const id of dualClutchModels){
  const car=cars[id],player=new Drive(path,car,{race:true})
  for(const driver of [player,player.rivals[0]]){
    const {setup}=driver
    const full={...setup,shiftTorque:1}
    for(const [index,ratio] of setup.gears.entries())for(const frequency of [60,120,240]){
      const dt=1/frequency,gear=index+1,rev=0.58
      const speed=car.limit*ratio*rev/3.6
      for(const throttle of [0,0.12,0.48,1])for(const remaining of [1,0.875,0.5,0.125]){
        const shift=remaining*setup.shiftTime
        const sim={...driver,car,gear,rev,speed,throttle,shift:shift+dt,manualHold:1,boost:0.65,turbine:0.7}
        const coasting=powertrain({...sim},dt,0,false)
        const uncut=powertrain({...sim,setup:full},dt,throttle,false)
        const actual=powertrain(sim,dt,throttle,false)
        const drag=-coasting*(1-throttle)**2
        const factor=clutchTorqueFactor({setup,shift},dt)
        near(actual+drag,(uncut+drag)*factor,1e-7)
        if(!throttle)near(actual,coasting)
        else if(factor<1)assert(actual<uncut,car.name)
        clutchForceCases++
      }
    }
  }
}
console.log(`${clutchForceCases} player and rival clutch force cases isolated engine braking from torque transfer`)
let clutchPaddleCases=0
for(const id of dualClutchModels){
  const car=cars[id],player=new Drive(path,car,{race:true})
  for(const driver of [player,player.rivals[0]])for(const frequency of [60,120,240]){
    const {setup}=driver,dt=1/frequency
    for(const direction of [-1,1])for(const throttle of [0,0.35,1]){
      const speed=car.limit*setup.gears[1]*0.85/3.6
      const gear=direction===1?2:3
      const rev=speed*3.6/(car.limit*setup.gears[gear-1])
      Object.assign(driver,{speed,rev,gear,throttle,boost:0.73,turbine:0.9,shift:0,manualHold:0})
      let deficit=0,elapsed=0
      for(let frame=0;frame<=Math.ceil(setup.shiftTime*frequency);frame++){
        const paddle=frame===0?direction:driver.shift>dt?-direction:0
        powertrain(driver,dt,throttle,false,paddle)
        assert.equal(driver.gear,gear+direction)
        near(driver.shift,Math.max(0,setup.shiftTime-elapsed))
        deficit+=dt*(1-clutchTorqueFactor(driver,dt))
        elapsed+=dt
      }
      near(1-deficit/setup.shiftTime,setup.shiftTorque)
      near(clutchTorqueFactor(driver),1)
      clutchPaddleCases++
    }
  }
}
console.log(`${clutchPaddleCases} live dual-clutch shifts blocked conflicting paddles and restored torque`)
let chironShifts=0
const chiron=new Drive(path,cars[27],{race:true})
for(const [index,kph] of [100,160,210,280,340,415].entries())near(chiron.setup.gears[index]*440,kph)
near(chiron.setup.upshiftAt[6]*415,403)
assert(chiron.setup.gears[6]>1)
const reducedLimit=transmission({...chiron.car,limit:380})
for(const [index,ratio] of chiron.setup.gears.entries())near(reducedLimit.gears[index]*380,ratio*440)
for(const driver of [chiron,chiron.rivals[0]])for(const frequency of [60,120,240]){
  const {setup,car}=driver
  for(const scale of [1,0.97]){
    for(const wheel of driver.wheels)wheel.rollingRadius=wheel.radius*scale
    for(const kph of [402.99,403.01]){
      const speed=kph*scale/3.6
      Object.assign(driver,{speed,gear:6,rev:kph/415,shift:0,manualHold:0,boost:1,turbine:1})
      const force=powertrain(driver,1/frequency,1,false)
      assert(force>0)
      assert.equal(driver.gear,kph<403?6:7)
      near(driver.shift,kph<403?0:setup.shiftTime)
      near(kph*car.rpm/(setup.gears[5]*car.limit),kph*7100/415)
      chironShifts++
    }
    for(const kph of [402,405,411]){
      Object.assign(driver,{speed:kph*scale/3.6,gear:7,rev:0.85,shift:0,manualHold:0,boost:1,turbine:1})
      powertrain(driver,1/frequency,0.7,false,-1)
      assert.equal(driver.gear,kph<410?6:7)
      chironShifts++
    }
    for(const kph of [440,443]){
      const speed=kph/3.6
      Object.assign(driver,{speed,gear:7,rev:kph/(setup.gears[6]*car.limit*scale),shift:0,manualHold:1,boost:1,turbine:1})
      const force=powertrain(driver,1/frequency,1,false)
      assert(driver.rev<1)
      if(kph===440)assert(force>0)
      else near(force,0)
      chironShifts++
    }
  }
}
console.log(`${chironShifts} Chiron Super Sport 403 km/h upshift and overrev protection cases passed`)
let paddleBoostCases=0
for(const id of [3,36,41,56])for(const frequency of [60,120,240]){
  const car=cars[id],player=new Drive(path,car,{race:true})
  for(const driver of [player,player.rivals[0]]){
    const {setup}=driver
    Object.assign(driver,{speed:0.95*setup.gears[0]*car.limit/3.6,gear:1,rev:0.95,boost:0.86,turbine:0.95,shift:0})
    const baseline={setup,rev:driver.rev,boost:driver.boost,turbine:driver.turbine,shift:setup.shiftTime}
    boostFactor(baseline,setup.shiftTime,1)
    baseline.shift=0
    boostFactor(baseline,0.5-setup.shiftTime,1)
    for(let frame=0;frame<frequency/2;frame++){
      powertrain(driver,1/frequency,1,false,frame===0?1:0)
      assert.equal(driver.gear,2)
      assert(driver.rev>=setup.turbo[2])
    }
    near(driver.boost,baseline.boost)
    near(driver.turbine,baseline.turbine)
    paddleBoostCases++
  }
}
console.log(`${paddleBoostCases} player and rival paddle-shift boost timing cases passed`)
near(transmission(cars[20]).reverseRedline,14)
const reverseModels=[
  [29,3.91,3.55,3.09,0.354,30.92189788],
  [33,3.75,3.42,4.30,0.353,22.62305603],
  [36,4.056,3.383,3.700,0.351,20.84924637],
  [37,5.250,3.712,3.154,0.328,20.53670880],
  [38,3.066,3.186,4.235,0.318,20.85514726],
  [39,5.087,4.696,2.866,0.300,17.50680369],
  [41,38/13,32/16,28/22*31/8,0.318,26.67139776],
  [42,28/8,38/11,34/7,0.323,17.13476993],
  [44,5.00,3.48,3.15,0.331,22.76665941],
  [45,4.71,3.32,3.20,0.354,23.72754090],
  [46,2.29,3.11,3.73,0.324,19.30404596],
  [52,4.71,3.32,3.20,0.382,25.60429555],
  [53,4.71,3.32,2.95,0.380,27.62873670],
  [54,5.50,3.99,3.73,0.389,19.70738442],
  [55,3.625,3.757,3.842,0.313,15.89543582],
  [56,3.400,2.900,4.166,0.316,18.35157064],
  [57,14.96,13.44,1,0.308,15.59888019],
  [60,3.75,3.42,4.19,0.350,23.01966731],
  [61,3.75,3.42,4.19,0.350,23.01966731]
]
const forwardOnly=[0,3,5,27,31,34,43]
const gt3PDK=transmission(cars[61])
assert.equal(transmission(cars[60]).gears,gt3PDK.gears)
const gt3RS=transmission(cars[33])
const topRpmPerMph=9000*1.609344/(gt3RS.gears[6]*cars[33].limit)
near(topRpmPerMph,43.4,0.43)
for(const [index,ratio] of [3.75,2.38,1.72,1.34,1.11,0.96,0.84].entries()){
  const speed=gt3PDK.gears[index]*318/3.6
  near(speed*ratio*4.19*30/(Math.PI*0.350),9000)
  const rsSpeed=gt3RS.gears[index]*296/3.6
  near(rsSpeed*ratio*4.30*30/(Math.PI*0.353),9000)
}
const urus=transmission(cars[52])
for(const [index,ratio] of [4.71,3.14,2.11,1.67,1.28,1,0.84,0.67].entries()){
  const speed=urus.gears[index]*305/3.6
  near(speed*ratio*3.20*30/(Math.PI*0.382),6800)
}
const mechanicalModels=[...forwardOnly,...reverseModels.map(([id])=>id)]
const publishedGearsets=[
  [29,[3.91,2.29,1.58,1.19,0.97,0.83,0.67],3.09,0.354],
  [34,[3.077,2.185,1.626,1.286,1.028,0.839,0.693],5.143,0.345],
  [43,[3.18,2.46,1.875,1.473,1.238,1.043],3.75,0.303]
]
for(const [id,forward,finalDrive,radius] of publishedGearsets){
  const car=cars[id],setup=transmission(car)
  assert.equal(setup.gears.length,forward.length)
  for(const [index,ratio] of forward.entries()){
    const speed=car.limit*setup.gears[index]/3.6
    near(speed*60*ratio*finalDrive/(2*Math.PI*radius),car.rpm)
  }
}
let cruiseCases=0
for(const [id,reference] of [[25,28.8],[29,49.1],[34,43.5],[35,29.6]]){
  const car=cars[id],setup=transmission(car)
  const player=new Drive(path,car,{stability:true,race:true})
  const measured=[]
  for(const [index,ratio] of setup.gears.entries()){
    const kph=Math.min(100,0.85*car.limit*ratio)
    const expected=car.rpm*kph/(car.limit*ratio)
    for(const driver of [player,player.rivals[0]])for(const frequency of [60,120,240]){
      Object.assign(driver,{speed:kph/3.6,gear:index+1,rev:0.4,manualHold:1,shift:0})
      for(let frame=0;frame<frequency/2;frame++)powertrain(driver,1/frequency,0,false)
      assert.equal(driver.gear,index+1)
      near(driver.rev*car.rpm,expected,0.0001)
      cruiseCases++
    }
    measured.push((player.rev*car.rpm*1.609344/kph).toFixed(2))
  }
  console.log(`${car.name} gear 1-${measured.length} rpm/mph ${measured.join(' / ')}, EPA N/V comparison only ${reference.toFixed(1)}`)
}
console.log(`${cruiseCases} player and rival selected-gear cruise samples passed`)
for(const id of mechanicalModels){
  const car=cars[id],standardSetup=transmission(car)
  const adjusted=transmission({...car,rpm:car.rpm*0.95,limit:car.limit*0.90})
  assert.equal(adjusted.gears.length,standardSetup.gears.length)
  for(const [index,gear] of standardSetup.gears.entries())near(adjusted.gears[index],gear*0.95/0.90)
  near(adjusted.reverseRedline,forwardOnly.includes(id)?14:standardSetup.reverseRedline*0.95)
  assert.deepEqual(transmission(car).gears,standardSetup.gears)
}
assert.equal(transmission(cars[60]).gears,gt3PDK.gears)
console.log(`${mechanicalModels.length} mechanical gearsets tracked altered engine redline and vehicle speed limit`)
for(const [id,first,reverse,finalDrive,radius,redline] of reverseModels)for(const frequency of [60,120,240]){
  const car=cars[id],driver=new Drive(path,car,{stability:false})
  near(driver.setup.reverseRedline,redline,1e-8)
  near(driver.setup.reverseRedline/(driver.setup.gears[0]*car.limit/3.6),first/reverse)
  for(const speed of [2,6,10,11,12]){
    driver.speed=-speed
    const expectedRpm=60*speed*reverse*finalDrive/(2*Math.PI*radius)
    let force
    for(let frame=0;frame<frequency;frame++)force=powertrain(driver,1/frequency,0.25,true)
    near(driver.rev*car.rpm,Math.max((0.114+0.25*0.414)*car.rpm,expectedRpm),1e-6)
    near(force,-car.mass*4.2*0.25*Math.min(1,(12-speed)/2))
    driver.reverseCoast=true
    for(let frame=0;frame<frequency;frame++)powertrain(driver,1/frequency,0,false)
    near(driver.rev*car.rpm,Math.max(0.114*car.rpm,expectedRpm),1e-6)
    driver.reverseCoast=false
  }
  driver.speed=-10
  for(const wheel of driver.wheels){
    wheel.rollingRadius=wheel.radius*0.94
    const weight=driver.energy?0:(wheel.front?driver.setup.drivenFront:1-driver.setup.drivenFront)/2
    const rpm=60*10*reverse*finalDrive/(2*Math.PI*radius)*(1-weight+weight/0.94)
    for(let frame=0;frame<frequency;frame++)powertrain(driver,1/frequency,0.25,true)
    near(driver.rev*car.rpm,rpm,1e-6)
    wheel.rollingRadius=wheel.radius
  }
}
console.log(`${reverseModels.length} road and rally cars passed reverse gearing, coasting and speed cap checks`)
function reverseToDrive(driver,frequency,reverse,finalDrive,radius){
  const {car}=driver
  const dt=1/frequency
  driver.totalIndex=180
  driver.reset(true)
  for(let frame=0;frame<frequency*5&&driver.speed> -7;frame++)driver.tick(dt,{brake:1})
  assert(driver.reversing&&driver.speed<=-7,car.name)
  for(let frame=0;frame<frequency*3&&driver.speed<0;frame++){
    const prior=driver.rev,braking=frame>=frequency/4
    const target=Math.max(0.114,-driver.speed*reverse*finalDrive*30/(Math.PI*radius*car.rpm))
    driver.tick(dt,braking?{throttle:1}:{})
    assert(driver.reverseCoast&&!driver.reversing&&driver.throttle===0,car.name)
    near(driver.rev,target+(prior-target)*Math.exp(-42*dt))
    near(driver.brake,braking?1:0)
    if(driver.setup.variator)near(driver.cvtRatio,driver.setup.variator.low)
  }
  near(driver.speed,0)
  driver.tick(dt,{throttle:1})
  assert(!driver.reverseCoast&&driver.speed>0&&driver.throttle===1,car.name)
}
let shiftToDriveCases=0
for(const [id,,reverse,finalDrive,radius] of reverseModels)for(const wet of [false,true])for(const frequency of [60,120,240]){
  reverseToDrive(new Drive(path,cars[id],{stability:true,wet}),frequency,reverse,finalDrive,radius)
  shiftToDriveCases++
}
console.log(`${shiftToDriveCases} mechanical reverse-to-drive rpm transitions passed`)
let meshCases=0
for(const [id,teeth,reverseTeeth,finalDrive,radius] of [
  [41,[38,34,30,28,25,25],32,28/22*31/8,0.318],
  [42,[28,25,29,29,26,24],38,34/7,0.323]
]){
  const car=cars[id],setup=transmission(car)
  assert.equal(setup.gearTeeth.length,setup.gears.length)
  for(const speed of [0,2,7,12]){
    const outputRate=speed*finalDrive/(2*Math.PI*radius)
    near(speed*car.rpm*setup.reverseTeeth/(60*setup.reverseRedline),outputRate*reverseTeeth)
    for(const [index,ratio] of setup.gears.entries()){
      const inputRate=speed*3.6*car.rpm/(60*car.limit*ratio)
      near(inputRate*setup.gearTeeth[index],outputRate*teeth[index])
    }
    meshCases+=teeth.length+1
  }
}
console.log(`${meshCases} FIA gear tooth mesh rates matched at both shafts`)
let rollingTrials=0,cvtTrials=0,combustionCars=0
for(const car of cars){
  const driver=new Drive(path,car,{race:true})
  if(!driver.energy)combustionCars++
  for(const entry of [driver,driver.rivals[0]]){
    const {gears,variator,drivenFront}=entry.setup
    near(rollingGearScale(entry),1)
    for(const wheel of entry.wheels){
      wheel.leakRate=0.1
      wheel.lostCharge=wheel.charge
      footprint(wheel)
      assert(wheel.rollingRadius<wheel.radius)
      const share=entry.energy?0:(wheel.front?drivenFront:1-drivenFront)/2
      const scale=1/(1-share+share*wheel.radius/wheel.rollingRadius)
      near(rollingGearScale(entry),scale)
      if(!entry.energy&&!variator){
        Object.assign(entry,{speed:0.74*car.limit*gears[0]/3.6,gear:1,rev:0.74,manualHold:1,shift:0})
        powertrain(entry,1/120,1,false)
        near(entry.rev,0.74+(0.74/scale-0.74)*(1-Math.exp(-42/120)))
      }
      if(variator){
        const {low,radius,finalDrive,peak}=variator
        for(const frequency of [60,120,240]){
          Object.assign(entry,{speed:30,cvtRatio:low,rev:0.3})
          for(let frame=0;frame<frequency*5;frame++)powertrain(entry,1/frequency,1,false)
          near(entry.cvtRatio,peak*Math.PI*radius*scale/(30*entry.speed*finalDrive),1e-8)
          near(entry.rev,peak/car.rpm,1e-8)
          entry.speed=-10
          for(let frame=0;frame<frequency;frame++)powertrain(entry,1/frequency,0.5,true)
          near(entry.rev,10*30*finalDrive*variator.reverse/(Math.PI*radius*scale*car.rpm))
          near(entry.cvtRatio,low)
          const reverseRev=entry.rev
          entry.reverseCoast=true
          for(let frame=0;frame<frequency;frame++){
            const coast=powertrain(entry,1/frequency,0,false)
            assert(coast>=0)
            near(entry.rev,reverseRev)
            near(entry.cvtRatio,low)
          }
          entry.speed=0
          for(let frame=0;frame<frequency;frame++)powertrain(entry,1/frequency,0,false)
          near(entry.rev,0.114)
          entry.speed=10
          powertrain(entry,1/frequency,0,false)
          assert(entry.cvtRatio<low)
          entry.reverseCoast=false
          const directSpeed=car.rpm*Math.PI*radius*scale/(30*finalDrive)
          for(const backing of [true,false]){
            const reduction=backing?variator.reverse:low
            entry.reverseCoast=backing
            for(const fraction of [0.113,0.115]){
              Object.assign(entry,{speed:-directSpeed*fraction/reduction,cvtRatio:low,rev:0.114})
              for(let frame=0;frame<frequency;frame++)powertrain(entry,1/frequency,0,false)
              near(entry.rev,Math.max(fraction,0.114))
              near(entry.cvtRatio,low)
            }
          }
          Object.assign(entry,{speed:directSpeed/low*1.02,cvtRatio:low,rev:0.99})
          powertrain(entry,1/frequency,1,false)
          near(entry.cvtRatio,low*0.99/1.02)
          near(entry.rev,0.99)
          cvtTrials++
        }
      }
      wheel.leakRate=wheel.lostCharge=0
      footprint(wheel)
      near(rollingGearScale(entry),1)
      rollingTrials++
    }
  }
}
console.log(`${rollingTrials} single tyre pressure losses and repairs, ${combustionCars} combustion cars, ${cvtTrials} CVT cruise/reverse cases passed`)
let reverseRuns=0
for(const id of [58,59])for(const wet of [false,true])for(const frequency of [60,120,240]){
  const driver=new Drive(path,cars[id],{wet,stability:true})
  const {radius,finalDrive,reverse}=driver.setup.variator
  near(driver.setup.reverseRedline,2*Math.PI*radius*driver.car.rpm/(60*finalDrive*reverse))
  reverseToDrive(driver,frequency,reverse,finalDrive,radius)
  reverseRuns++
}
console.log(`${reverseRuns} CVT reverse, coast, brake and forward launches passed`)
let axleTrials=0
for(const id of [15,26,41]){
  const car=cars[id],driver=new Drive(path,car,{race:true})
  for(const entry of [driver,driver.rivals[0]]){
    const {gears,drivenFront}=entry.setup
    const redline=gears[1]*car.limit/3.6
    const speed=redline*0.6
    for(const damaged of [0,1,2,3])for(const spinning of [0,1,2,3])for(const frequency of [60,120,240]){
      for(const [index,wheel] of entry.wheels.entries()){
        const slip=index===spinning?5:0
        Object.assign(wheel,{hubSpeed:speed,rimSpeed:speed+slip,overspeed:slip,rollingRadius:wheel.radius*(index===damaged?0.94:1)})
      }
      Object.assign(entry,{gear:2,speed,manualHold:1,shift:0,rev:0.6})
      const front=frontDrive(entry),rear=1-front
      const frontScale=damaged<2?(1+1/0.94)/2:1
      const rearScale=damaged>=2?(1+1/0.94)/2:1
      const share=entry.wheels[spinning].front?front:rear
      const wheelScale=damaged===spinning?1/0.94:1
      const spin=5*share*wheelScale/(2*(front*frontScale+rear*rearScale))
      const target=(speed+spin)*(drivenFront*frontScale+(1-drivenFront)*rearScale)/redline
      powertrain(entry,1/frequency,0.5,false)
      near(entry.rev,0.6+(target-0.6)*(1-Math.exp(-42/frequency)))
      axleTrials++
    }
  }
}
console.log(`${axleTrials} differential cases with asymmetric pressure loss and wheelspin passed`)
let isolatedSpinCases=0
for(const id of [15,26,41]){
  const car=cars[id],player=new Drive(path,car,{race:true})
  for(const entry of [player,player.rivals[0]]){
    const redline=entry.setup.gears[1]*car.limit/3.6
    const speed=redline*0.6
    for(const wheel of entry.wheels){
      if(wheel.front&&!entry.setup.drivenFront)continue
      const {load,capacity}=wheel
      Object.assign(wheel,{hubSpeed:speed,rimSpeed:speed+5,overspeed:5})
      for(const isolated of [{capacity:0},{load:0},{handLocked:true}]){
        Object.assign(wheel,isolated)
        Object.assign(entry,{gear:2,speed,manualHold:1,shift:0,rev:0.6})
        powertrain(entry,1/120,0.5,false)
        near(entry.rev,0.6)
        Object.assign(wheel,{capacity,load,handLocked:false})
        powertrain(entry,1/120,0.5,false)
        assert(entry.rev>0.6)
        isolatedSpinCases++
      }
      Object.assign(wheel,{rimSpeed:speed,overspeed:0})
    }
  }
}
console.log(`${isolatedSpinCases} stale wheelspin isolation and restored contact cases passed`)
let couplingTrials=0
for(const id of [41,42,43]){
  const car=cars[id],entry=new Drive(path,car,{stability:false})
  const {gears,rallyDiff:{release,nominal}}=entry.setup
  const redline=gears[1]*car.limit/3.6
  const speed=0.6*redline
  for(const damaged of [0,2])for(const spinning of [0,2])for(const frequency of [60,120,240]){
    for(const [index,wheel] of entry.wheels.entries()){
      const slip=spinning===index?4:0
      Object.assign(wheel,{hubSpeed:speed,rimSpeed:speed+slip,overspeed:slip,rollingRadius:wheel.radius*(index===damaged?0.94:1)})
    }
    const frontScale=damaged===0?(1+1/0.94)/2:1
    const rearScale=damaged===2?(1+1/0.94)/2:1
    for(const [handTravel,coupling] of [[0,1],[release,1],[(release+0.8)/2,0.5],[0.8,0],[1,0],[0,1]]){
      Object.assign(entry,{gear:2,speed,manualHold:1,shift:0,rev:0.6,handTravel})
      const base=(nominal*frontScale+(1-nominal)*coupling*rearScale)/(nominal+(1-nominal)*coupling)
      near(rollingGearScale(entry),1/base)
      const front=frontDrive(entry),rear=(1-front)*coupling
      const spin=4*(spinning===0?front:rear)/(2*(damaged===spinning?0.94:1)*(front*frontScale+rear*rearScale))
      powertrain(entry,1/frequency,0.5,false)
      const target=(speed+spin)*base/redline
      near(entry.rev,0.6+(target-0.6)*(1-Math.exp(-42/frequency)))
      if(!coupling&&damaged===2&&spinning===2)near(entry.rev,0.6)
      couplingTrials++
    }
  }
}
console.log(`${couplingTrials} rally rear axle release and reconnection cases passed`)
let activeSplitCases=0
for(const id of [41,42,43,45,52]){
  const car=cars[id],entry=new Drive(path,car,{stability:false})
  const {rallyDiff,drivenFront}=entry.setup
  const minShare=rallyDiff?drivenFront-rallyDiff.center:id===45?0.15:0.13
  const maxShare=rallyDiff?drivenFront+rallyDiff.center:0.70
  for(const damaged of [-1,0,2]){
    for(const wheel of entry.wheels){
      Object.assign(wheel,{load:wheel.staticLoad,capacity:wheel.staticLoad,rollingRadius:wheel.radius*(wheel.corner===damaged?0.94:1),hubSpeed:30,rimSpeed:30,overspeed:0,slipRatio:0,handLocked:false})
    }
    const scale=rollingGearScale(entry)
    for(const [frontSlip,rearSlip] of [[0,0],[0,0.3],[0.3,0],[0,0.6]]){
      for(const wheel of entry.wheels)wheel.slipRatio=wheel.front?frontSlip:rearSlip
      const split=frontDrive(entry)
      assert(split>=minShare&&split<=maxShare)
      if(frontSlip===rearSlip)near(split,drivenFront)
      else if(rearSlip>frontSlip)assert(split>drivenFront)
      else assert(split<drivenFront)
      near(rollingGearScale(entry),scale)
      activeSplitCases++
    }
  }
}
console.log(`${activeSplitCases} active center torque-bias cases retained geometry-based base ratio`)
let roadSplitCases=0
for(const id of [45,52]){
  const player=new Drive(path,cars[id],{race:true})
  for(const driver of [player,player.rivals[0]])for(const direction of [-1,1]){
    driver.speed=direction*15
    for(const wheel of driver.wheels){
      const original=wheel.load
      wheel.slipRatio=direction*0.6
      near(frontDrive(driver),wheel.front?(id===45?0.15:0.13):0.70)
      wheel.load=0
      near(frontDrive(driver),0.40)
      wheel.load=original
      const capacity=wheel.capacity
      wheel.capacity=0
      near(frontDrive(driver),0.40)
      wheel.capacity=capacity
      wheel.handLocked=true
      near(frontDrive(driver),0.40)
      wheel.handLocked=false
      near(frontDrive(driver),wheel.front?(id===45?0.15:0.13):0.70)
      wheel.slipRatio=0
      roadSplitCases++
    }
  }
}
console.log(`${roadSplitCases} unloaded and handbrake-locked wheel slip transitions passed`)
let attesaCases=0
for(const direction of [-1,1])for(const speed of [0,5,10]){
  const entry=new Drive(path,cars[36],{stability:false})
  entry.speed=direction*speed
  entry.reverseTime=direction<0?1:0
  for(const wheel of entry.wheels.slice(2)){
    const nominal=frontDrive(entry)
    wheel.slipRatio=-direction*0.4
    near(frontDrive(entry),nominal)
    wheel.slipRatio=direction*0.4
    const driven=frontDrive(entry)
    assert(driven>nominal&&driven<=0.50)
    wheel.handLocked=true
    near(frontDrive(entry),nominal)
    wheel.handLocked=false
    const capacity=wheel.capacity
    wheel.capacity=0
    near(frontDrive(entry),nominal)
    wheel.capacity=capacity
    if(direction<0&&speed){
      entry.reverseTime=0
      entry.reverseCoast=true
      near(frontDrive(entry),driven)
      entry.reverseTime=1
      entry.reverseCoast=false
    }
    wheel.slipRatio=0
    attesaCases++
  }
}
console.log(`${attesaCases} GT-R traction and braking slip direction cases passed`)
let supportCases=0
for(const [id,minimum,maximum] of [[36,0.055,0.50],[45,0.15,0.70],[52,0.13,0.70]]){
  const player=new Drive(path,cars[id],{race:true})
  for(const driver of [player,player.rivals[0]])for(const direction of [-1,1]){
    driver.speed=direction*15
    const healthy=frontDrive(driver)
    const gearScale=rollingGearScale(driver)
    for(const weakFront of [false,true])for(const grip of [0.45,1.3]){
      const limit=weakFront?minimum:maximum
      for(const [fraction,weight] of [[1,0],[0.5,0],[1/3,0],[1/6,0.5],[0,1],[1/6,0.5],[1,0]]){
        for(const wheel of driver.wheels){
          const share=wheel.front===weakFront?fraction:1
          wheel.load=wheel.staticLoad*share
          wheel.capacity=grip*wheel.load
          wheel.slipRatio=share?0:direction*0.9
        }
        near(frontDrive(driver),healthy+(limit-healthy)*weight)
        near(rollingGearScale(driver),gearScale)
        supportCases++
      }
    }
    for(const wheel of driver.wheels)wheel.capacity=0
    near(frontDrive(driver),healthy)
    for(const wheel of driver.wheels)wheel.capacity=wheel.staticLoad
  }
}
console.log(`${supportCases} axle load transfer and grip recovery cases passed`)
for(const [id,ratios,transfer,axle,radius] of [
  [41,[2.923,2.125,1.667,1.333,1.087,0.893],1.273,3.875,0.318],
  [42,[3.500,2.273,1.706,1.318,1.040,0.889],1,4.857,0.323]
]){
  const car=cars[id],{gears}=transmission(car)
  assert.equal(gears.length,ratios.length)
  const redlines=gears.map(fraction=>fraction*car.limit)
  for(const [index,speed] of redlines.entries()){
    const rpm=speed*ratios[index]*transfer*axle/(2*Math.PI*radius*0.06)
    near(rpm,car.rpm,car.rpm*0.00052)
    if(index)assert(speed>redlines[index-1])
  }
  assert(redlines[4]<car.limit&&redlines[5]>car.limit)
  const times=[]
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{race:true,stability:true}),dt=1/frequency
    for(const entry of [sim,sim.rivals[0]]){
      for(const [index,speed] of redlines.slice(0,-1).entries()){
        Object.assign(entry,{speed:speed*0.983/3.6,rev:0.983,gear:index+1,shift:0,manualHold:0})
        powertrain(entry,dt,1,false)
        assert.equal(entry.gear,index+1)
        entry.speed=speed*0.985/3.6
        powertrain(entry,dt,1,false)
        assert.equal(entry.gear,index+2)
        near(entry.shift,entry.setup.shiftTime)
        entry.shift=0
        entry.speed=speed*0.995/3.6
        powertrain(entry,dt,1,false,-1)
        assert.equal(entry.gear,index+2)
        entry.speed=speed*0.96/3.6
        powertrain(entry,dt,1,false,-1)
        assert.equal(entry.gear,index+1)
      }
    }
    const launch=new Drive(path,car,{stability:true})
    while(launch.clock<10&&launch.speed<100/3.6){
      const previous=launch.speed
      launch.tick(dt,{throttle:1})
      if(launch.speed>=100/3.6)times.push(launch.clock-dt*(launch.speed-100/3.6)/(launch.speed-previous))
    }
    assert.equal(launch.gear,3)
  }
  assert.equal(times.length,3)
  assert(Math.max(...times)-Math.min(...times)<0.06)
  console.log(`${car.name} redline km/h ${redlines.map(speed=>speed.toFixed(2)).join(' / ')}, 0-100 km/h at 60/120/240 Hz ${times.map(time=>time.toFixed(3)).join(' / ')} s`)
}
for(const [id,ratios,finalDrive,radius,fullLoadGear] of [
  [53,[4.71,3.14,2.11,1.67,1.29,1,0.84,0.67],2.95,0.38,6],
  [54,[5.50,3.52,2.20,1.72,1.32,1,0.82,0.64],3.73,0.389,7],
  [56,[3.400,2.750,1.766,0.924,0.704,0.754,0.634],[4.166,3.125,3.125,4.166,4.166,3.125,3.125],0.316,5],
  [57,[14.96,8.78,5.46,3.79,2.97,2.35,1.90],1,0.308,5]
]){
  const car=cars[id],{gears}=transmission(car)
  assert.equal(gears.length,ratios.length)
  if(id===56)near(car.wheels[0][2],19*0.0254/2+0.235*0.35)
  for(const [index,ratio] of ratios.entries()){
    const redline=gears[index]*car.limit/3.6
    const reduction=Array.isArray(finalDrive)?finalDrive[index]:finalDrive
    near(redline*ratio*reduction*60/(2*Math.PI*radius),car.rpm,1e-7)
    if(index>0)assert(gears[index]>gears[index-1])
  }
  const samples=[]
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{race:true,stability:true}),dt=1/frequency
    for(const driver of [sim,sim.rivals[0]]){
      driver.speed=100/3.6
      for(let frame=0;frame<2*frequency;frame++)powertrain(driver,dt,0.18,false)
      const cruise=driver.gear
      assert(cruise>=5&&driver.rev<0.42,car.name)
      for(let frame=0;frame<frequency;frame++){
        powertrain(driver,dt,1,false)
        assert(driver.rev<0.99&&driver.boost>=0&&driver.boost<=1)
      }
      assert.equal(driver.gear,3,car.name)
      assert(driver.boost>0.95)
      driver.manualHold=1
      driver.speed=gears[1]*car.limit/3.6
      powertrain(driver,dt,1,false,-1)
      assert.equal(driver.gear,3)
      driver.speed*=0.93
      powertrain(driver,dt,1,false,-1)
      assert.equal(driver.gear,2)
      driver.manualHold=0
      driver.speed=car.limit/3.6
      for(let frame=0;frame<2*frequency;frame++)powertrain(driver,dt,1,false)
      assert.equal(driver.gear,fullLoadGear)
      for(let frame=0;frame<frequency;frame++)powertrain(driver,dt,0.2,false)
      assert.equal(driver.gear,gears.length)
    }
    const launch=new Drive(path,car,{stability:true}),times=[]
    let rollout=0
    const rolloutTest=id===56||id===57
    const targets=rolloutTest?[60*0.44704,100*0.44704]:[100/3.6,160/3.6,200/3.6]
    while(launch.clock<25&&times.length<targets.length){
      const before=launch.speed,position=launch.progress
      launch.tick(dt,{throttle:1})
      if(rolloutTest&&!rollout&&launch.progress>=0.3048)rollout=launch.clock-dt*(launch.progress-0.3048)/(launch.progress-position)
      const target=targets[times.length]
      if(launch.speed>=target)times.push(launch.clock-dt*(launch.speed-target)/(launch.speed-before)-rollout)
    }
    console.log(`${car.name} ${frequency} Hz ${rolloutTest?'60/100 mph with rollout':'100/160/200 km/h'} ${times.map(time=>time.toFixed(3)).join(' / ')} s`)
    assert.equal(times.length,targets.length)
    if(id===56){
      near(times[0],5.7,5.7*0.055)
      near(times[1],13.5,13.5*0.055)
    }
    samples.push(times)
  }
  for(const times of samples)for(const [index,time] of times.entries())near(time,samples[2][index],0.05)
  const driver=new Drive(path,car,{race:true})
  for(const entry of [driver,driver.rivals[0]]){
    near(rollingGearScale(entry),1)
    for(const wheel of entry.wheels){
      const frontShare=car.drive==='FWD'?1:id===53?0.35:0.44
      const weight=(wheel.front?frontShare:1-frontShare)*0.5
      wheel.rollingRadius=wheel.radius*0.94
      const expected=1/(weight/0.94+1-weight)
      near(rollingGearScale(entry),expected)
      if(car.drive==='FWD'&&wheel.front)near(expected,0.97,0.001)
      wheel.rollingRadius=wheel.radius
    }
    entry.speed=car.limit*gears[0]*0.95/3.6
    powertrain(entry,1/120,1,false)
    assert.equal(entry.gear,1)
    for(const wheel of entry.wheels)wheel.rollingRadius=wheel.radius*0.94
    near(rollingGearScale(entry),0.94)
    powertrain(entry,1/120,1,false)
    assert.equal(entry.gear,2)
    Object.assign(entry,{speed:car.limit*0.97/3.6,gear:gears.length,manualHold:1,shift:0})
    assert(powertrain(entry,1/120,1,false)>0)
  }
}
for(const id of [1,6,24,29,40,48]){
  const driver=new Drive(path,cars[id],{race:true})
  for(const entry of [driver,driver.rivals[0]]){
    entry.energy.regenKW=40
    for(const wheel of entry.wheels)Object.assign(wheel,{signedSpeed:20,recoveryForce:wheel.front?750:250})
    const expected=[6,40,48].includes(id)?0:Math.sqrt(10000/(cars[id].hp*735.5))
    near(gearRecovery(entry),expected)
    for(const wheel of entry.wheels)if(!wheel.front)wheel.recoveryForce=0
    near(gearRecovery(entry),0)
    entry.energy.regenKW=0
    for(const wheel of entry.wheels)wheel.recoveryForce=500
    near(gearRecovery(entry),0)
  }
}
let recoveryTrials=0
for(const id of [1,6,24,29,40,48])for(const frequency of [60,120,240]){
  const car=cars[id],driver=new Drive(path,car,{race:true})
  for(const entry of [driver,driver.rivals[0]])for(const speed of [20,-10,257/3.6,265/3.6])for(const rearDirection of [-1,0,1]){
    entry.speed=speed
    entry.energy.soc=0.7
    for(const [corner,wheel] of entry.wheels.entries()){
      const signedSpeed=corner===3?speed*rearDirection:speed
      Object.assign(wheel,{shaftPower:0,shaftForce:0,signedSpeed,recoverable:30000,brakeHeat:30000})
    }
    accountPower(entry,1/frequency)
    const [frontLeft,frontRight,rearLeft,rearRight]=entry.wheels
    const rear=60000-rearLeft.brakeHeat-rearRight.brakeHeat
    const front=60000-frontLeft.brakeHeat-frontRight.brakeHeat
    if(id===29&&speed>=265/3.6)near(front,0)
    if(rearDirection!==1)near(rear,0)
    const throughBox=id===1||id===24||id===29
    const expected=throughBox?Math.sqrt(0.88*rear/(car.hp*735.5)):0
    near(gearRecovery(entry),expected)
    near(entry.energy.regenKW*1000,(rear+front)*(id===48?0.81:0.88),1e-6)
    recoveryTrials++
  }
}
console.log(`${recoveryTrials} recovery sound loads matched brake energy and axle connection`)
console.log(`${pressureTrials} pressure responses, ${torqueTrials} full-load drivetrain and ${hybridTrials} hybrid budget cases passed for ${cars.length} cars`)
