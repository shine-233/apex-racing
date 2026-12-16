const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const bundle=buildSync({
  stdin:{contents:`export {cars} from './catalog.js';export {transmission,boostFactor,rollingGearScale,gearRecovery} from './transmission.js';export {chassis,footprint,powertrain} from './tyres.js';export {powerStorage} from './energy.js';export {Drive} from './drive.js'`,resolveDir:__dirname},
  bundle:true,platform:'node',format:'cjs',write:false
})
const runtime={exports:{}}
new Function('module','exports','require',bundle.outputFiles[0].text)(runtime,runtime.exports,require)
const {cars,transmission,boostFactor,rollingGearScale,gearRecovery,chassis,footprint,powertrain,powerStorage,Drive}=runtime.exports

function near(actual,expected,tolerance=1e-9){
  assert(Math.abs(actual-expected)<tolerance,`${actual} vs ${expected}`)
}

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
  assert(initial.rev>=knee)
  const target=retention+(1-retention)*Math.sqrt(opening)
  const time=target>initial.turbine?lag*setup.compressionWork*0.96:0.45
  const slope=(elapsed,pressure)=>{
    const turbine=target+(initial.turbine-target)*Math.exp(-elapsed/time)
    const difference=inlet*turbine-pressure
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
  return pressure
}

let pressureTrials=0,torqueTrials=0,hybridTrials=0
for(const track of ['A01','MX','AZ']){
  const setup=chassis(mp4,false,track)
  for(const [boost,turbine,throttle,shift] of [[0.8,0.05,1,0],[0.1,1,0.5,0],[0.6,1,0.5,0],[0.01,0.96,1,0.1],[0.3,0.3,0.9,0],[0.4,0.6,0,0]]){
    const initial={setup,rev:0.85,boost,turbine,shift}
    const expected=reference(initial,throttle,0.5)
    for(const frequency of [2,60,120,240]){
      const sim={...initial}
      for(let frame=0;frame<frequency/2;frame++)boostFactor(sim,1/frequency,throttle)
      near(sim.boost,expected,1e-8)
      pressureTrials++
    }
  }
}

for(const car of cars){
  const sea=chassis(car,false,'A01')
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
console.log(`${pressureTrials} pressure responses, ${torqueTrials} full-load drivetrain and ${hybridTrials} hybrid budget cases passed for ${cars.length} cars`)
