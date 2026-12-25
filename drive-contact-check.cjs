const assert=require('node:assert/strict')
const checkFreeWheel=require('./wheel-spin-reference.cjs')
const {buildSync}=require('esbuild')
const bundle=buildSync({
  stdin:{contents:`export {cars,tracks,route} from './catalog.js';export {Drive} from './drive.js';export {storedBrakeHeat} from './brakes.js';export {normalGravity,roadProfile,wheelRoad,rollingResistance,powertrain} from './tyres.js';export {runningSurface} from './surface.js'`,resolveDir:__dirname},
  bundle:true,platform:'node',format:'cjs',write:false
})
const runtime={exports:{}}
new Function('module','exports','require',bundle.outputFiles[0].text)(runtime,runtime.exports,require)
const {cars,Drive,tracks,route,runningSurface,normalGravity}=runtime.exports
const {roadProfile,wheelRoad,rollingResistance}=runtime.exports

function straight(grade=0){
  const count=120,step=3,track={length:count*step,width:7}
  const point=index=>({x:0,y:index*step*grade,z:-index*step,rx:1,rz:0,yaw:0,grade,bank:0,curve:0})
  const points=Array.from({length:count},(_,index)=>point(index))
  return {points,step,track,count,get:index=>points[index]??point(index)}
}

const runway=straight()
const energy=sim=>sim.car.mass*(sim.speed**2+sim.lat**2)/2+sim.setup.inertia*sim.yawRate**2/2
const near=(first,second)=>assert(Math.abs(first-second)<1e-7,`${first} differs from ${second}`)

const classic=process.argv.some(option=>['--classic-cruise','--classic-engines','--classic-exit'].includes(option))
const hyper=process.argv.some(option=>['--hyper-cruise','--hyper-engines','--hyper-exit'].includes(option))
const sports=process.argv.some(option=>['--sports-cruise','--sports-engines'].includes(option))
const historic=process.argv.some(option=>['--historic-cruise','--historic-engines','--historic-exit'].includes(option))
const road=process.argv.some(option=>['--road-cruise','--road-engines'].includes(option))
const rally=process.argv.some(option=>['--rally-cruise','--rally-engines'].includes(option))
const volt=process.argv.some(option=>['--volt-cruise','--volt-engines','--volt-exit'].includes(option))
const roadRaceName=volt?'VOLT R':rally?'Rally':road?'Road':historic?'Historic':sports?'Sports':hyper?'Hypercar':classic?'Classic':'GT3'
const roadRaceIds=volt?[0]:rally?[41,42,43]:road?[37,44,45,46,52,53,54,55,56,57]:historic?[3,5,11]:sports?[27,31,33,34,36,38,39,60,61]:hyper?[25,26,30]:null
const roadRaceFleet=roadRaceIds?roadRaceIds.map(index=>cars[index]):cars.filter(model=>model.type===(classic?'C':'G'))
if(process.argv.includes('--ev-axles')){
  let trials=0,limited=0,lifted=0,peakError=0,peakUse=0,gained=0,peakGain=0
  const conditions=[['low',0.01],['empty',0],['reserve',null],['normal',0.9],['hot',0.9],['front',0.9],['rear',0.9]]
  for(const car of cars.filter(model=>!model.cyl))for(const wet of [false,true])for(const side of [-1,1]){
    for(const frequency of [60,120,240])for(const speed of [8,28,45,62,73])for(const [condition,soc] of conditions){
      const path=straight()
      for(const point of path.points)point.curve=side*2.8/(speed*speed)
      path.rubber=(index,across)=>across*side>0?0.28:1
      const sim=new Drive(path,car,{race:true,wet}),rival=sim.rivals[0],{energy,wheels}=rival
      sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
      sim.limits.fill(150)
      Object.assign(rival,{distance:90,speed,side:0,target:0,plan:10,pace:1.2})
      energy.soc=soc??20/energy.capacity
      if(condition==='hot')energy.temperature=67
      const unloaded=condition==='front'||condition==='rear'?wheels[Number(side>0)+(condition==='front'?0:2)]:null
      if(unloaded)unloaded.bump=0.27
      const initial=energy.soc*energy.capacity
      sim.updateOpponents(1/frequency)
      if(unloaded){
        near(unloaded.load,0);near(unloaded.shaftForce,0);near(unloaded.shaftPower,0)
        lifted++
      }
      if(condition==='hot')near(energy.derate,0.23)
      if(condition==='empty')near(rival.tractionForce,0)
      for(const first of [0,2]){
        const left=wheels[first],right=wheels[first+1]
        const independent=energy.motors===4||first===2&&energy.motors===3
        const share=first?1-energy.frontShare:energy.frontShare
        near(left.motorBudget+right.motorBudget,energy.motorBudget*share)
        if(independent)near(left.motorBudget,right.motorBudget)
        for(const wheel of [left,right]){
          assert(wheel.shaftPower<=wheel.motorBudget+1e-7&&wheel.shaftPower>=0)
          assert(wheel.shaftForce<=wheel.capacity*sim.setup.longitudinalGrip+1e-7)
          if(independent)assert(wheel.shaftForce<=energy.peak*share*0.956/(2*energy.baseSpeed)+1e-7)
          peakUse=Math.max(peakUse,wheel.shaftPower/(wheel.motorBudget||1))
          const baseline=wheel.motorBudget/(Math.max(rival.travelSpeed,speed)*1.091)
          if(baseline&&wheel.shaftForce>baseline*1.01){
            gained++
            peakGain=Math.max(peakGain,wheel.shaftForce/baseline-1)
          }
          if(independent&&wheel.shaftPower>wheel.motorBudget*0.9&&wheel.motorBudget)limited++
        }
      }
      const mechanical=wheels.reduce((sum,wheel)=>sum+wheel.shaftPower,0)
      near(mechanical,energy.driveKW*905)
      near(wheels.reduce((sum,wheel)=>sum+wheel.shaftForce,0),rival.tractionForce)
      peakError=Math.max(peakError,Math.abs(initial-energy.soc*energy.capacity-mechanical/0.905/frequency))
      trials++
    }
  }
  assert(peakError<1e-6&&limited>0&&lifted>0&&gained>0&&peakGain<=0.091+1e-7)
  console.log(`${trials} EV axle trials, ${lifted} unloaded wheels, ${limited} loaded independent motor samples, peak usage ${(peakUse*100).toFixed(3)}%, peak energy error ${peakError.toExponential(3)} J, ${gained} improved wheel samples, peak gain ${(peakGain*100).toFixed(3)}%`)
  process.exit()
}
if(process.argv.includes('--spyder-coupling')){
  let trials=0,disconnected=0,peakError=0
  for(const wet of [false,true])for(const frequency of [60,120,240])for(const braking of [false,true]){
    const car=cars[29],sim=new Drive(runway,car,{race:true,wet}),rival=sim.rivals[0],{energy,wheels}=rival
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    sim.limits.fill(braking?0:150)
    for(let index=0;index<=160;index++){
      const speed=(braking?269-index/10:253+index/10)/3.6
      Object.assign(rival,{distance:90,side:0,target:0,plan:5,speed,gear:6,shift:0,pace:1})
      energy.soc=0.75
      const frontPower=95000*Math.max(0,Math.min(1,(265-speed*3.6)/8))
      sim.updateOpponents(1/frequency)
      near(energy.frontBudget,frontPower*0.947)
      const front=wheels.slice(0,2),rear=wheels.slice(2)
      const power=wheel=>braking?wheel.recoveryForce*wheel.signedSpeed:wheel.shaftPower
      const frontOutput=power(front[0])+power(front[1])
      const rearOutput=(power(rear[0])+power(rear[1]))*(braking?1:energy.share)
      assert(frontOutput>=0&&frontOutput<=frontPower*(braking?1:0.947)+1e-7)
      assert(rearOutput>0&&rearOutput<=115000*(braking?1:0.947)+1e-7)
      if(!frontPower){near(frontOutput,0);near(energy.motorTorque[0],0);disconnected++}
      else assert(frontOutput>0)
      const mechanical=braking?energy.regenKW*1000/0.88:energy.driveKW*947*0.93
      peakError=Math.max(peakError,Math.abs(frontOutput+rearOutput-mechanical))
      trials++
    }
  }
  assert(peakError<1e-6&&disconnected>0)
  console.log(`${trials} 918 Spyder drive and regen trials, ${disconnected} rear-only samples, peak power error ${peakError.toExponential(3)} W`)
  process.exit()
}
if(process.argv.includes('--motor-contact')){
  let trials=0,frames=0,lifts=0,restored=0,maxError=0
  for(const id of [6,8,9,10,24,29,32,35,47,48,49,50,51])for(const wet of [false,true]){
    const car=cars[id]
    for(const frequency of [60,120,240])for(const front of [false,true]){
      const sim=new Drive(runway,car,{race:true,wet}),rival=sim.rivals[0],{energy,wheels}=rival
      sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
      sim.limits.fill(150)
      const speed=energy.frontMotor?62:32
      const gear=sim.setup.gears.findIndex(ratio=>speed*3.6<car.limit*ratio*0.973)+1
      Object.assign(rival,{distance:90,speed,side:0,target:0,plan:10,gear,pace:0.98})
      for(const wheel of wheels)if(wheel.front===front)wheel.bump=0.27
      let unloaded=0
      for(let frame=0;frame<frequency/2;frame++){
        const initial=energy.soc
        sim.updateOpponents(1/frequency)
        const supported=wheels.filter(wheel=>wheel.front!==front)
        const raised=wheels.filter(wheel=>wheel.front===front)
        const coupled=rival.driveSplit>0&&rival.driveSplit<1
        if(!raised.some(wheel=>wheel.load)&&coupled){
          assert(raised.every(wheel=>wheel.shaftForce===0&&wheel.shaftPower===0))
          assert(supported.some(wheel=>wheel.shaftForce>0),`${car.name} ${front} ${frame}`)
          unloaded++
        }
        for(const wheel of wheels){
          const share=energy.type==='EV'||wheel.front?1:energy.frontMotor?0:energy.share
          assert(wheel.shaftPower*share<=wheel.motorBudget+1e-7)
        }
        const error=Math.abs((initial-energy.soc)*energy.capacity-(energy.driveKW-energy.regenKW)*1000/frequency)
        maxError=Math.max(maxError,error)
        frames++
      }
      assert(unloaded>1,`${car.name} ${front} ${unloaded}`)
      lifts+=unloaded
      if(wheels.every(wheel=>wheel.shaftForce>0))restored++
      trials++
    }
  }
  assert(maxError<1e-6&&restored===trials)
  console.log(`${trials} single-axle lift trials, ${frames} frames, ${lifts} airborne samples, ${restored} restored dual-axle drive, peak error ${maxError.toExponential(3)} J`)
  process.exit()
}
if(process.argv.includes('--hybrid-axles')){
  let trials=0,limited=0,peakError=0
  for(const id of [24,35])for(const wet of [false,true])for(const side of [-1,1]){
    const path=straight()
    path.rubber=(index,across)=>across*side>0?0.19:1
    for(const frequency of [60,120,240])for(const speed of [6,19,39,65])for(const soc of [0,0.001,0.84])for(const lift of [-1,0,2]){
      const sim=new Drive(path,cars[id],{race:true,wet}),rival=sim.rivals[0],{energy,wheels}=rival
      sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
      sim.limits.fill(150)
      Object.assign(rival,{distance:80,speed,side:0,target:0,plan:10,pace:1.25})
      energy.soc=soc
      if(lift>=0)wheels[lift+Number(side>0)].bump=0.27
      sim.updateOpponents(1/frequency)
      const front=energy.motorBudget*energy.road.front/energy.peak
      near(wheels[0].motorBudget,front/2);near(wheels[1].motorBudget,front/2)
      near(wheels[2].motorBudget+wheels[3].motorBudget,energy.motorBudget-front)
      let mechanical=0
      for(const wheel of wheels){
        const motor=wheel.shaftPower*(wheel.front?1:energy.share)
        assert(motor>=0&&motor<=wheel.motorBudget+1e-7)
        if(wheel.front&&wheel.motorBudget&&motor>wheel.motorBudget*0.9)limited++
        if(!wheel.load)near(wheel.shaftForce,0)
        mechanical+=motor
      }
      assert(rival.tractionForce>0)
      near(mechanical,energy.driveKW*947*0.93)
      near(wheels.reduce((sum,wheel)=>sum+wheel.shaftForce,0),rival.tractionForce)
      peakError=Math.max(peakError,Math.abs((soc-energy.soc)*energy.capacity-energy.driveKW*1000/frequency))
      trials++
    }
  }
  assert(peakError<1e-6&&limited>0)
  console.log(`${trials} AMG ONE and Revuelto split-grip trials, ${limited} loaded front motor samples, peak energy error ${peakError.toExponential(3)} J`)
  process.exit()
}
if(process.argv.includes('--amg-gears')){
  const car=cars[24],limits=[485000,620000,635000,655000,675000,700000,782000]
  let trials=0,peakError=0,limited=0,depleted=0
  for(const frequency of [60,120,240])for(const wet of [false,true])for(const [index,limit] of limits.entries()){
    for(const rpm of [7200,9000,10000])for(const [soc,temperature] of [[0.95,39],[0.01,39],[0,39],[0.95,81]]){
      const sim=new Drive(runway,car,{race:true,wet}),rival=sim.rivals[0],dt=1/frequency
      sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
      sim.limits.fill(150)
      const rev=rpm/car.rpm,speed=rev*sim.setup.gears[index]*car.limit/3.6
      Object.assign(rival,{distance:90,side:0,target:0,plan:90,pace:1})
      for(const driver of [sim,rival]){
        Object.assign(driver,{gear:index+1,speed,rev,manualHold:2,boost:1})
        Object.assign(driver.energy,{soc,temperature})
      }
      sim.tick(dt,{throttle:1})
      for(const driver of [sim,rival]){
        const {energy,wheels}=driver
        assert.equal(driver.gear,index+1)
        const engine=(wheels[2].shaftForce+wheels[3].shaftForce)*(1-energy.share)*speed/sim.setup.efficiency
        const electric=energy.driveKW*930
        assert(engine>0&&engine<=422000.001)
        assert(engine+electric<=limit+0.001,`${index+1} gear: ${engine+electric} W > ${limit} W`)
        if(!soc){near(electric,0);near(energy.frontSplit,0);depleted++}
        else assert(electric>0&&electric<=360000*energy.derate*Math.min(1,soc/0.07)+0.001)
        if(Math.abs(engine+electric-limit)<0.001)limited++
        peakError=Math.max(peakError,Math.abs((soc-energy.soc)*energy.capacity-energy.driveKW*1000*dt))
        trials++
      }
      near(sim.energy.motorBudget,rival.energy.motorBudget)
    }
  }
  assert(peakError<1e-6&&limited>0&&depleted===trials/4)
  console.log(`${trials} AMG driver and rival samples, ${limited} power-limited and ${depleted} engine-only, peak energy error ${peakError.toExponential(3)} J`)
  process.exit()
}
if(process.argv.includes('--hybrid-drive')){
  let vehicles=0,frames=0,shifts=0,peakError=0,peakPowerError=0,boosted=0,recovered=0
  for(const car of cars){
    if(new Drive(runway,car,{}).energy?.type!=='ERS')continue
    vehicles++
    for(const wet of [false,true])for(const frequency of [60,120,240]){
      const sim=new Drive(runway,car,{race:true,wet}),rival=sim.rivals[0],dt=1/frequency
      sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
      Object.assign(rival,{distance:90,side:0,target:0,plan:90,pace:0.93})
      const {energy}=rival
      for(const [seconds,limit] of [[18,150],[18,0],[10,150]]){
        sim.limits.fill(limit)
        if(seconds===10)for(const driver of [rival,sim])Object.assign(driver.damage,{total:0.52,rear:0.61})
        for(let frame=0;frame<seconds*frequency;frame++){
          const previous=rival.gear
          rival.distance=90;sim.speed=rival.speed
          for(const field of ['soc','temperature','lapUsed','lapRecovered'])sim.energy[field]=energy[field]
          if(sim.setup.axleDiff)for(const wheel of sim.wheels){
            const other=rival.wheels[wheel.corner]
            for(const field of ['load','hubSpeed','rimSpeed','overspeed'])wheel[field]=other[field]
          }
          sim.updateOpponents(dt)
          sim.clock+=dt
          const output=runtime.exports.powertrain(sim,dt,rival.throttle,false)
          near(sim.rev,rival.rev);near(sim.gear,rival.gear);near(sim.shift,rival.shift);near(sim.boost,rival.boost)
          near(rival.engineForce,Math.max(0,output)*rival.pace);near(rival.engineDrag,Math.max(0,-output))
          for(const field of ['motorBudget','derate','share','frontSplit'])near(sim.energy[field],energy[field])
          assert(rival.tractionForce<=rival.engineForce+1e-7)
          if(previous!==rival.gear){assert(rival.shift>0);shifts++}
          if(rival.shift&&!energy.road)near(energy.driveKW,0)
          let mechanical=0,regen=0
          for(const wheel of rival.wheels){
            const share=energy.road?.shared?energy.share:wheel.front?Number(!!energy.road||energy.frontMotor):energy.frontMotor?0:energy.share
            mechanical+=wheel.shaftPower*share
            regen+=wheel.recoveryForce*wheel.signedSpeed
          }
          assert(mechanical<=energy.motorBudget+1e-7,car.name)
          peakPowerError=Math.max(peakPowerError,Math.abs(mechanical-energy.driveKW*947*0.93),Math.abs(regen*0.88-energy.regenKW*1000))
          peakError=Math.max(peakError,Math.abs((sim.energy.soc-energy.soc)*energy.capacity-(energy.driveKW-energy.regenKW)*1000*dt))
          assert(energy.lapUsed<=energy.lapUseLimit+1e-7&&energy.lapRecovered<=energy.lapRegenLimit+1e-7)
          if(energy.driveKW>0)boosted++
          if(energy.regenKW>0)recovered++
          frames++
        }
        if(!limit)near(rival.speed,0)
        else assert(rival.speed>24,car.name)
      }
    }
  }
  assert(vehicles===14&&shifts>0&&boosted>0&&recovered>0&&peakPowerError<1e-6&&peakError<1e-6)
  console.log(`${vehicles} hybrids, ${frames} powertrain frames, ${shifts} shifts, ${boosted} assist and ${recovered} recovery samples, peak errors ${peakPowerError.toExponential(3)} W and ${peakError.toExponential(3)} J`)
  process.exit()
}
if(process.argv.includes('--ev-drive')){
  let frames=0,upshifts=0,downshifts=0,peakError=0
  for(const car of cars.filter(model=>!model.cyl))for(const wet of [false,true])for(const frequency of [60,120,240]){
    const sim=new Drive(runway,car,{race:true,wet}),rival=sim.rivals[0],dt=1/frequency
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    Object.assign(rival,{distance:90,side:0,target:0,plan:90,pace:0.93})
    for(const [seconds,limit] of [[16,150],[16,0],[10,150]]){
      sim.limits.fill(limit)
      if(seconds===10)for(const driver of [rival,sim])Object.assign(driver.damage,{total:0.52,rear:0.61})
      for(let frame=0;frame<seconds*frequency;frame++){
        const before=rival.gear
        rival.distance=90;sim.speed=rival.speed
        sim.energy.soc=rival.energy.soc;sim.energy.temperature=rival.energy.temperature
        sim.updateOpponents(dt)
        sim.clock+=dt
        const output=runtime.exports.powertrain(sim,dt,rival.throttle,false)
        near(sim.rev,rival.rev);near(sim.gear,rival.gear);near(sim.shift,rival.shift)
        for(const field of ['cooldown','launch','attack','motorBudget','derate','frontShare'])near(sim.energy[field],rival.energy[field])
        if(before!==rival.gear){
          assert(car.id===48&&rival.shift>0)
          if(before===1)upshifts++
          else downshifts++
        }
        assert(rival.tractionForce<=output*rival.pace+1e-7)
        const mechanical=rival.wheels.reduce((sum,wheel)=>sum+wheel.shaftPower,0)
        peakError=Math.max(peakError,Math.abs(mechanical-rival.energy.driveKW*905))
        frames++
      }
      if(!limit)near(rival.speed,0)
      else assert(rival.speed>30,car.name)
    }
  }
  assert.equal(upshifts,12);assert.equal(downshifts,6);assert(peakError<1e-6)
  console.log(`${frames} EV powertrain frames, ${upshifts} Taycan upshifts, ${downshifts} downshifts, peak power error ${peakError.toExponential(3)} W`)
  process.exit()
}
if(process.argv.includes('--cvt')){
  let frames=0,peakError=0
  for(const id of [58,59])for(const wet of [false,true])for(const frequency of [60,120,240]){
    const car=cars[id],sim=new Drive(runway,car,{race:true,wet}),rival=sim.rivals[0]
    const dt=1/frequency,{low,high}=sim.setup.variator
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    Object.assign(rival,{distance:90,side:0,target:0,plan:90})
    for(const [seconds,limit] of [[36,120],[8,34],[6,0],[12,120]]){
      sim.limits.fill(limit)
      if(seconds===12)for(const driver of [rival,sim])Object.assign(driver.damage,{total:0.67,front:0.58})
      for(let frame=0;frame<seconds*frequency;frame++){
        rival.distance=90
        sim.speed=rival.speed
        sim.updateOpponents(dt)
        sim.clock+=dt
        const output=runtime.exports.powertrain(sim,dt,rival.throttle,false)
        assert(rival.gear===1&&rival.shift===0&&rival.cvtRatio>=high&&rival.cvtRatio<=low)
        near(sim.cvtRatio,rival.cvtRatio)
        near(sim.rev,rival.rev)
        near(Math.max(0,-output),rival.engineDrag)
        peakError=Math.max(peakError,Math.abs(rival.engineForce-rival.pace*Math.max(0,output)))
        frames++
      }
      if(seconds===36)assert(rival.speed*3.6>car.limit*0.8)
      if(seconds===8)assert(Math.abs(rival.speed-34*rival.pace)<2)
      if(seconds===6)near(rival.speed,0)
      if(seconds===12)assert(rival.speed>16)
    }
    rival.speed=56
    sim.updateOpponents(dt)
    near(rival.tractionForce,0)
    assert(rival.speed<56)
  }
  assert(peakError<1e-7)
  console.log(`Fit and Corolla ${frames} CVT frames passed wet and dry launch, cruise, stop, damaged restart and limiter, peak output error ${peakError.toExponential(3)} N`)
  process.exit()
}
if(process.argv.includes('--carbon-braking')){
  const {storedBrakeHeat}=runtime.exports
  let runs=0,frames=0,peakRateError=0,peakHeatError=0,peakChargeError=0
  for(const id of [1,2,4,6,7,8,9])for(const wet of [false,true])for(const frequency of [60,120,240]){
    const car=cars[id],dt=1/frequency
    const run=(state,charge)=>{
      const sim=new Drive(runway,car,{race:true,wet}),rival=sim.rivals[0]
      const {energy,wheels}=rival,{brakes}=sim.setup
      sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
      sim.limits.fill(8)
      Object.assign(rival,{distance:90,speed:160/3.6,side:0,target:0,plan:8})
      energy.soc=charge==='full'?1:0.5
      if(charge==='limited')energy.lapRecovered=energy.lapRegenLimit-40000
      const initial=energy.soc*energy.capacity,allowance=energy.lapRecovered
      const net=[0,0,0,0]
      for(const wheel of wheels){
        if(state==='cold'||state==='split'&&wheel.side<0)wheel.brakeTemp=80
        else if(state==='hot'||state==='split')wheel.brakeTemp=brakes.fade+brakes.range
      }
      const temperatures=wheels.map(wheel=>wheel.brakeTemp)
      let recovered=0,firstForce=0,frontWork=0,rearWork=0,friction=0
      for(let frame=0;frame<frequency*6;frame++){
        sim.updateOpponents(dt)
        assert(rival.braking&&energy.driveKW===0)
        if(!frame)firstForce=rival.brakeForce
        let total=0
        for(const wheel of wheels){
          const index=wheel.corner,regen=wheel.recoveryForce*wheel.signedSpeed
          if(wheel.front!==energy.frontMotor)near(regen,0)
          const service=wheel.brakeHeat+regen
          const demand=service+wheel.brakeSlipPower+wheel.engineBrakePower
          total+=demand
          peakRateError=Math.max(peakRateError,Math.abs(demand+wheel.forceLong*rival.travelSpeed))
          if(wheel.front)frontWork+=service*dt
          else rearWork+=service*dt
          net[index]+=wheel.brakeHeat*dt*0.75-wheel.brakeHeatLoss
          peakHeatError=Math.max(peakHeatError,Math.abs(net[index]-storedBrakeHeat(brakes,wheel,temperatures[index])))
          recovered+=regen*dt
          friction+=wheel.brakeHeat*dt
        }
        peakRateError=Math.max(peakRateError,Math.abs(total-rival.brakeForce*rival.travelSpeed))
        peakChargeError=Math.max(peakChargeError,Math.abs(energy.soc*energy.capacity-initial-0.88*recovered),
          Math.abs(energy.lapRecovered-allowance-0.88*recovered))
        frames++
        if(rival.speed<=80/3.6)break
      }
      runs++
      assert(rival.speed<=80/3.6&&frontWork>0&&rearWork>0)
      if(charge==='full')near(recovered,0)
      else if(charge==='limited')near(recovered*0.88,40000)
      else assert(recovered*0.88>40000)
      return {firstForce,friction,distance:rival.distance-90,share:frontWork/(frontWork+rearWork)}
    }
    const trials={}
    for(const state of ['cold','ready','hot','split']){
      const partial=run(state,'partial'),full=run(state,'full')
      near(partial.firstForce,full.firstForce)
      assert(partial.friction<full.friction)
      if([1,2,4].includes(id)){
        const limited=run(state,'limited')
        near(limited.firstForce,full.firstForce)
        assert(limited.friction>partial.friction&&limited.friction<full.friction)
      }
      trials[state]=partial
    }
    assert(trials.ready.distance<trials.cold.distance&&trials.cold.distance<trials.hot.distance)
    if(!wet&&frequency===120)console.log(car.name+' opponent, ready front service work '+(100*trials.ready.share).toFixed(2)+'%')
  }
  assert(peakRateError<1e-6&&peakHeatError<0.001&&peakChargeError<0.001)
  console.log(runs+' rival stops, '+frames+' frames, peak errors '+peakRateError.toExponential(3)+' W, '+peakHeatError.toExponential(3)+' J heat and '+peakChargeError.toExponential(3)+' J charge')
  process.exit()
}
if(process.argv.includes('--engine-braking')){
  let vehicles=0,trials=0,peakError=0,coasting=0,blended=0,hard=0
  for(const car of cars){
    if(!new Drive(runway,car,{}).setup.rivalEngine)continue
    vehicles++
    for(const frequency of [60,120,240])for(const wet of [false,true]){
      const sim=new Drive(runway,car,{race:true,wet}),rival=sim.rivals[0]
      sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
      const speed=18,dt=1/frequency
      const {variator,gears}=sim.setup
      const gear=variator?1:2
      const rev=variator?0.65:speed*3.6/(car.limit*gears[gear-1])
      for(let index=-20;index<=40;index++){
        Object.assign(rival,{speed,side:0,target:0,plan:5,distance:90,gear,rev,shift:0})
        if(variator)rival.cvtRatio=rev*car.rpm*Math.PI*variator.radius/(speed*variator.finalDrive*30)
        sim.limits.fill((speed-index*0.04)/rival.pace)
        sim.updateOpponents(dt)
        let drag=0,heat=0
        for(const wheel of rival.wheels){
          const recovered=rival.energy?wheel.recoveryForce*wheel.signedSpeed:0
          const work=wheel.engineBrakePower+wheel.brakeHeat+wheel.brakeSlipPower+recovered
          const demand=Math.max(0,-wheel.forceLong)*rival.travelSpeed
          peakError=Math.max(peakError,Math.abs(work-demand))
          assert(wheel.engineBrake>=0&&wheel.engineBrakePower>=0&&wheel.brakeHeat>=0)
          if(wheel.front&&car.drive==='RWD')near(wheel.engineBrake,0)
          drag+=wheel.engineBrake
          heat+=wheel.brakeHeat+recovered
        }
        near(drag,rival.engineBraking)
        assert(drag<=rival.engineDrag+1e-7&&drag<=rival.brakeForce+1e-7)
        if(drag>1&&rival.brakeForce-drag<1e-7){
          near(heat,0)
          assert(!rival.braking)
          coasting++
        }else if(drag>1){
          assert(heat>0)
          if(rival.braking)hard++
          else blended++
        }
        trials++
      }
    }
  }
  assert(vehicles===cars.filter(car=>car.cyl).length&&coasting>0&&blended>0&&hard>0&&peakError<1e-7)
  console.log(`${vehicles} cars, ${trials} speed changes, ${coasting} coast, ${blended} blended and ${hard} hard braking samples, peak energy rate error ${peakError.toExponential(3)} W`)
  process.exit()
}
if(process.argv.some(option=>/^--(gt|classic|hyper|sports|historic|road|rally|volt)-cruise$/.test(option))){
  let peakChange=0,peakThrottle=0,trials=0
  for(const car of roadRaceFleet)for(const speed of [10,20,30,40,50,60,70]){
    if((sports||road||rally)&&speed*3.6>car.limit*0.8)continue
    for(const frequency of [60,120,240]){
      const sim=new Drive(runway,car,{race:true}),rival=sim.rivals[0],dt=1/frequency
      sim.rivals.length=1
      sim.traffic=[rival,sim.player]
      sim.clock=1
      sim.limits.fill(speed/rival.pace)
      Object.assign(rival,{speed,side:0,target:0,plan:60})
      for(let frame=0;frame<frequency*7;frame++){
        rival.distance=80
        const {throttle,tractionForce}=rival
        sim.clock+=dt
        sim.updateOpponents(dt)
        if(frame<frequency*4)continue
        assert(rival.throttle>0&&rival.throttle<1&&!rival.braking)
        assert(Math.abs(rival.speed-speed)<1)
        peakChange=Math.max(peakChange,Math.abs(rival.tractionForce-tractionForce))
        peakThrottle=Math.max(peakThrottle,Math.abs(rival.throttle-throttle))
      }
      trials++
    }
  }
  console.log(`${roadRaceName} ${trials} cruise trials, peak frame change ${peakChange.toFixed(3)} N and ${(peakThrottle*100).toFixed(4)}% throttle`)
  assert(peakChange<1&&peakThrottle<0.001)
  process.exit()
}

if(process.argv.some(option=>/^--(gt|classic|hyper|sports|historic|road|rally|volt)-engines$/.test(option))){
  let frames=0,shifts=0,peakError=0,downshifts=0,damagedFrames=0,expectedDownshifts=0
  const accelerationTime=hyper||sports||road||volt?55:classic||historic?30:23,damagedTime=roadRaceName==='GT3'?6:16
  for(const car of roadRaceFleet)for(const wet of [false,true]){
    for(const frequency of [60,120,240]){
      const sim=new Drive(runway,car,{race:true,wet})
      const dt=1/frequency,rival=sim.rivals[0]
      sim.rivals.length=1
      sim.traffic=[rival,sim.player]
      sim.clock=1
      sim.limits.fill(hyper||sports||road?220:140)
      const accelerationLimit=car.mass*car.grip*(wet?0.73:1)*6.1*rival.pace
      Object.assign(rival,{distance:90,side:0,target:0,plan:60})
      assert.equal(rival.gear,1)
      let peakSpeed=0
      for(let frame=0;frame<frequency*accelerationTime;frame++){
        rival.distance=90
        sim.speed=rival.speed
        peakSpeed=Math.max(peakSpeed,rival.speed*3.6)
        const force=runtime.exports.powertrain(sim,dt,1,false)*rival.pace
        sim.updateOpponents(dt)
        sim.clock+=dt
        near(rival.rev,sim.rev)
        near(rival.gear,sim.gear)
        near(rival.boost,sim.boost)
        near(rival.turbine,sim.turbine)
        near(rival.engineForce,force)
        assert(rival.tractionForce>=0&&rival.tractionForce<=force+1e-7,car.name)
        if(rival.shift>0){
          const expected=hyper||sports||road||volt?Math.min(force,accelerationLimit):force
          peakError=Math.max(peakError,Math.abs(rival.tractionForce-expected))
          shifts++
        }
        frames++
      }
      const topGear=sim.setup.gears.length
      if(road){
        const thresholds=sim.setup.gears.slice(0,-1).map(ratio=>ratio*car.limit*0.984)
        const expectedAt=speed=>1+thresholds.filter(threshold=>speed>threshold).length
        assert.equal(rival.gear,expectedAt(peakSpeed),car.name)
        const fullSpeed=new Drive(runway,car,{race:true,wet}).rivals[0]
        fullSpeed.speed=car.limit/3.6
        for(let frame=0;frame<frequency*2;frame++)runtime.exports.powertrain(fullSpeed,dt,1,false)
        assert.equal(fullSpeed.gear,expectedAt(car.limit),car.name)
      }else if((sports||car.id===3&&wet)&&rival.gear<topGear){
        assert(rival.gear>=topGear-1,car.name)
        assert(rival.speed*3.6<=sim.setup.gears[rival.gear-1]*car.limit*0.984,car.name)
      }else assert.equal(rival.gear,topGear,car.name)
      expectedDownshifts+=rival.gear-1
      assert(rival.speed*3.6>(hyper||sports||rally||volt?car.limit*0.89:road?car.limit*0.88:classic?265:historic?car.limit*0.75:230),car.name)
      sim.limits.fill(0)
      for(let frame=0;frame<frequency*15&&rival.speed>(road?1:10);frame++){
        rival.distance=90
        sim.speed=rival.speed
        const gear=rival.gear
        sim.updateOpponents(dt)
        sim.shiftDemand=rival.shiftDemand
        const engineDrag=-runtime.exports.powertrain(sim,dt,0,false)
        sim.clock+=dt
        near(rival.gear,sim.gear)
        near(rival.rev,sim.rev)
        near(rival.boost,sim.boost)
        near(rival.turbine,sim.turbine)
        near(rival.engineForce,0)
        near(rival.engineDrag,engineDrag)
        near(rival.engineBraking,engineDrag)
        for(const wheel of rival.wheels){
          const share=wheel.front?rival.driveSplit:1-rival.driveSplit
          const capacity=wheel.front?rival.frontCapacity:rival.rearCapacity
          const shaftSpeed=rival.travelSpeed*(1+wheel.slipRatio)
          near(wheel.engineBrakePower,engineDrag*share*wheel.capacity/capacity*shaftSpeed)
          near(wheel.brakeHeat+wheel.engineBrakePower+wheel.brakeSlipPower,-wheel.forceLong*rival.travelSpeed)
        }
        near(rival.tractionForce,0)
        assert(rival.brakeForce>0)
        if(gear>rival.gear)downshifts++
      }
      assert.equal(rival.gear,1)
      sim.limits.fill(140)
      for(const target of [sim,rival])Object.assign(target.damage,{front:0.6,rear:0.3,total:0.72})
      for(let frame=0;frame<frequency*damagedTime;frame++){
        rival.distance=90
        sim.speed=rival.speed
        const force=runtime.exports.powertrain(sim,dt,1,false)*rival.pace
        sim.updateOpponents(dt)
        sim.clock+=dt
        near(rival.engineForce,force)
        assert(rival.tractionForce>0&&rival.tractionForce<=force+1e-7,car.name)
        if(Math.abs(rival.tractionForce-force)<1e-7)damagedFrames++
      }
      assert(rival.gear>=3,car.name)
    }
  }
  assert(shifts>0&&peakError<1e-7&&downshifts===expectedDownshifts&&damagedFrames>0)
  console.log(`${roadRaceName} ${frames} rival frames, ${shifts} shift frames, peak shift force error ${peakError.toExponential(3)} N, ${downshifts} downshifts, ${damagedFrames} damage limited frames`)
  process.exit()
}

if(process.argv.some(option=>/^--(gt|classic|hyper|rally|historic|volt)-exit$/.test(option))){
  const rearDrive=!process.argv.includes('--rally-exit')
  const fleet=rearDrive?roadRaceFleet:cars.filter(model=>model.type==='R')
  let frames=0,forceError=0,energyError=0,peakUsage=0
  for(const car of fleet)for(const wet of [false,true])for(const front of [false,true]){
    for(const frequency of [60,120,240]){
      const sim=new Drive(runway,car,{race:true,wet})
      const rival=sim.rivals[0]
      sim.rivals.length=1
      sim.traffic=[rival,sim.player]
      sim.clock=1
      sim.limits.fill(100)
      Object.assign(rival,{distance:60,speed:10,side:0,target:0,plan:5})
      for(const wheel of rival.wheels)if(wheel.front===front)wheel.bump=0.27
      sim.updateOpponents(1/frequency)
      const {nominal,center}=sim.setup.rallyDiff??{nominal:0,center:0}
      near(rival.driveSplit,nominal+(front?-center:center))
      for(const wheel of rival.wheels){
        if(wheel.front===front){
          near(wheel.load,0)
          near(wheel.forceLong,0)
          near(wheel.tyreHeat,0)
          if(rival.energy)near(wheel.shaftPower,0)
        }else if(rearDrive&&wheel.front){
          assert(wheel.load>0)
          near(wheel.forceLong,0)
        }else assert(wheel.load>0&&wheel.forceLong>0)
      }
      if(rearDrive&&!front)near(rival.tractionForce,0)
      else assert(rival.tractionForce>0)
      near(rival.tractionForce,rival.wheels.reduce((sum,wheel)=>sum+wheel.forceLong,0))
      for(let frame=0;frame<frequency/2;frame++)sim.updateOpponents(1/frequency)
      assert(rival.wheels.every(wheel=>wheel.load>0&&(rearDrive&&wheel.front?wheel.forceLong===0:wheel.forceLong>0)))
    }
  }
  for(const car of fleet)for(const wet of [false,true])for(const sign of [-1,1]){
    for(const frequency of [60,120,240])for(const traction of [0,0.25,0.5,0.75]){
      const path=straight()
      for(const point of path.points)point.curve=1/100
      path.rubber=(index,across)=>across*sign>0?traction:1
      const sim=new Drive(path,car,{race:true,wet})
      const rival=sim.rivals[0]
      sim.rivals.length=1
      sim.traffic=[rival,sim.player]
      sim.clock=1
      sim.limits.fill(110)
      Object.assign(rival,{distance:80,speed:10,side:0,target:0,plan:6,pace:1.25})
      for(let frame=0;frame<frequency*4;frame++){
        const start=rival.energy?.soc
        if(frame===frequency*2)sim.limits.fill(0)
        sim.updateOpponents(1/frequency)
        sim.clock+=1/frequency
        const drive=rival.wheels.reduce((sum,wheel)=>sum+wheel.forceLong,0)
        forceError=Math.max(forceError,Math.abs(drive-rival.tractionForce+rival.brakeForce))
        for(const wheel of rival.wheels){
          if(!wheel.capacity){
            assert(wheel.forceLong===0&&wheel.forceLat===0)
            continue
          }
          const longitudinal=wheel.forceLong/(wheel.capacity*sim.setup.longitudinalGrip)
          const lateral=wheel.forceLat/(wheel.capacity*sim.setup.lateralGrip)
          peakUsage=Math.max(peakUsage,longitudinal**2+lateral**2)
        }
        if(rival.energy){
          const {soc,capacity,regenKW,driveKW}=rival.energy
          const change=(soc-start)*capacity
          energyError=Math.max(energyError,Math.abs(change-(regenKW-driveKW)*1000/frequency))
        }
        frames++
      }
    }
  }
  assert(frames>0&&forceError<1e-7&&energyError<1e-7&&peakUsage<=1+1e-7)
  console.log(`${rearDrive?roadRaceName:'Rally'} single-axle lifts and ${frames} split-grip exit frames, peak force error ${forceError.toExponential(3)} N, peak battery error ${energyError.toExponential(3)} J, peak squared friction usage ${peakUsage.toFixed(6)}`)
  process.exit()
}

function contactPoint(car,damage,wall){
  const contact=damage.contact
  assert(contact&&contact.speed>0&&Number.isFinite(contact.speed))
  assert.equal(contact.wall,wall)
  near(Math.max(Math.abs(contact.forward)/car.length,Math.abs(contact.right)/car.width),0.5)
  assert(Number.isInteger(contact.serial)&&contact.serial>0)
  assert(!Object.keys(damage).includes('contact'))
  return contact
}

function crash(car,side,heading,along,across,spin=0,settings={}){
  const sim=new Drive(runway,car,settings)
  sim.x=side*(runway.track.width+5.49)
  sim.yaw=side*heading
  sim.yawRate=side*spin
  sim.speed=along*Math.cos(heading)+across*Math.sin(heading)
  sim.lat=side*(across*Math.cos(heading)-along*Math.sin(heading))
  const {speed,lat,yawRate}=sim
  const initial=energy(sim)
  sim.locate()
  if(sim.damage.contact){
    const contact=sim.damage.contact
    near(contact.slideForward,yawRate*contact.right-speed)
    near(contact.slideRight,-yawRate*contact.forward-lat)
    near(contact.normalForward,Math.sin(heading))
    near(contact.normalRight,side*Math.cos(heading))
  }
  assert(energy(sim)<=initial+1e-6,`${car.name} gained energy on contact`)
  assert(Math.abs(sim.x)<runway.track.width+5.48)
  return sim
}

function sideswipe(car,side,wet){
  const sim=new Drive(runway,car,{race:true,wet})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.traffic=[rival,sim.player]
  rival.paintColor=0xea3242;sim.player.paintColor=0x3075eb
  Object.assign(rival,{distance:0,side:side*(car.width-0.04),speed:14,plan:2,target:side*car.width})
  Object.assign(sim,{clock:1,speed:30,lat:side*6})
  sim.updateOpponents(1/120)
  assert(sim.speed<30&&rival.speed>14)
  assert(sim.lat*side<6&&rival.sideSpeed*side>0)
  assert(sim.yawRate*side>0)
  assert(sim.damage[side>0?'right':'left']>0)
  assert(rival.damage[side>0?'left':'right']>0)
  const hit=contactPoint(car,sim.damage,false),other=contactPoint(car,rival.damage,false)
  assert.equal(hit.paintColor,rival.paintColor)
  assert.equal(other.paintColor,sim.player.paintColor)
  const rate=120*rival.heading
  near(hit.slideForward,rival.nextSpeed-30-rate*(other.forward*Math.sin(rival.heading)+other.right*Math.cos(rival.heading)))
  near(hit.slideRight,rival.nextSpeed*Math.tan(rival.heading)-side*6+rate*(other.forward*Math.cos(rival.heading)-other.right*Math.sin(rival.heading)))
  near(hit.slideForward,-other.slideForward*Math.cos(rival.heading)+other.slideRight*Math.sin(rival.heading))
  near(hit.slideRight,-other.slideForward*Math.sin(rival.heading)-other.slideRight*Math.cos(rival.heading))
  near(hit.speed,other.speed)
  near(hit.right,side*car.width/2)
  near(other.right,-side*car.width/2)
  near(sim.speed+rival.speed,30+rival.nextSpeed)
  return sim
}

function wallSqueeze(car,side,inset){
  const path=straight()
  path.points[0][side<0?'wallInsetLeft':'wallInsetRight']=inset
  const sim=new Drive(path,car,{race:true})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.traffic=[rival,sim.player]
  const boundary=side*(path.track.width+5.48-car.width/2-inset)
  const start=boundary-side*(car.width-0.12)
  Object.assign(sim,{x:start,side:start})
  Object.assign(rival,{distance:0,side:boundary,speed:0})
  sim.updateOpponents(1/120)
  near(rival.side,boundary)
  near(sim.x,sim.side)
  near(sim.side,sim.player.side)
  assert((rival.side-sim.side)*side>=car.width)
  assert(sim.damage.total===0&&rival.damage.total===0)
}

function spinningContact(car,direction){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1
  sim.traffic=[rival,sim.player]
  Object.assign(sim,{clock:2,speed:17,lat:-16*direction,yawRate:22*direction})
  Object.assign(rival,{distance:car.length-0.1,speed:16,side:-(car.width-0.2)*direction})
  const total=()=>energy(sim)+car.mass*(rival.speed**2+rival.sideSpeed**2)/2
  const initial=total()
  sim.updateOpponents(0)
  assert(sim.impact>0,`${car.name} expected spinning impact`)
  const hit=contactPoint(car,sim.damage,false)
  near(hit.slideForward,-1+22*direction*hit.right)
  near(hit.slideRight,16*direction-22*direction*hit.forward)
  assert(total()<=initial+1e-6,`${car.name} gained energy in spinning impact`)
}

function variedContacts(car){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1
  sim.traffic=[rival,sim.player]
  sim.clock=1
  let seed=43217+car.id,impacts=0
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const total=()=>energy(sim)+car.mass*(rival.speed**2+rival.sideSpeed**2)/2
  for(let trial=0;trial<256;trial++){
    sim.settings.wet=trial%2===0
    // Each random rival is placed around the runway origin. Both cars now
    // move out of contact, so restore the player's position for each trial.
    Object.assign(sim,{progress:0,side:0,totalIndex:0,index:0,x:0,y:0,z:0,road:runway.points[0]})
    Object.assign(sim,{yaw:(2*random()-1)*Math.PI,yawRate:40*random()-20,speed:random()*car.limit/3.6,lat:32*random()-16,impact:0})
    Object.assign(rival,{distance:(random()-0.5)*car.length,side:(random()-0.5)*car.width*1.9,speed:random()*car.limit/3.6,sideSpeed:14*random()-7})
    const initial=total()
    sim.updateOpponents(0)
    if(sim.impact>0){
      impacts++
      const first=contactPoint(car,sim.damage,false),next=contactPoint(car,rival.damage,false)
      const heading=sim.player.heading-rival.heading
      near(first.slideForward,-next.slideForward*Math.cos(heading)-next.slideRight*Math.sin(heading))
      near(first.slideRight,next.slideForward*Math.sin(heading)-next.slideRight*Math.cos(heading))
      near(first.speed,next.speed)
      assert.equal(first.serial,impacts)
    }
    assert(total()<=initial+1e-6,`${car.name} trial ${trial} gained energy`)
    assert(Number.isFinite(sim.yawRate+rival.distance+sim.speed+sim.lat+rival.side))
  }
  assert(impacts>60,`${car.name} had too few impacts in randomized trials`)
  return impacts
}

for(const wet of [false,true])for(const sign of [-1,1])for(const heading of [-0.32,0.32]){
  const runs=[]
  for(const frequency of [60,120,240]){
    const sim=crash(cars[33],sign,heading,18,27,0,{wet})
    const corner=(heading>0?0:2)+(sign>0?1:0)
    const wheel=sim.wheels[corner],other=sim.wheels[corner^1]
    sim.reset()
    const tick=()=>sim.tick(1/frequency,{brake:0.12})
    for(let frame=0;frame<frequency*25;frame++)tick()
    assert(wheel.leakRate>0&&wheel.pressureLoss>0.2&&wheel.pressureLoss<=0.84)
    assert(wheel.pressureKPa<wheel.hotPressureKPa*0.8&&wheel.contactArea>other.contactArea)
    assert(sim.wheels.every(tyre=>tyre===wheel||tyre.pressureLoss===0))
    runs.push(wheel.pressureKPa)
    const retained=wheel.lostCharge
    sim.reset()
    near(wheel.lostCharge,retained)
    near(wheel.pressureKPa,runs.at(-1))
    sim.settings.damage=false
    tick()
    near(wheel.lostCharge,retained)
    near(wheel.pressureLoss,0)
    near(wheel.pressureKPa,other.pressureKPa)
    sim.settings.damage=true
    tick()
    assert(wheel.lostCharge>retained&&wheel.pressureLoss>0.2)
    const restart=new Drive(runway,sim.car,sim.settings)
    assert(restart.wheels.every(tyre=>tyre.pressureKPa===tyre.startPressureKPa&&!tyre.lostCharge&&!tyre.leakRate))
  }
  assert(Math.max(...runs)-Math.min(...runs)<0.01)
}
console.log('Single-corner slow punctures, pressure warning, damage disable and new session passed at 60, 120 and 240 Hz')

let impacts=0
for(const car of cars){
  for(const wet of [false,true])for(const heading of [-1.14,-0.02,0,0.23,Math.PI/2,2.1]){
    const right=crash(car,1,heading,33,11,-1.2,{wet})
    const left=crash(car,-1,heading,33,11,-1.2,{wet})
    near(right.speed,left.speed)
    near(right.lat,-left.lat)
    near(right.yawRate,-left.yawRate)
    near(right.damage.left,left.damage.right)
    near(right.damage.right,left.damage.left)
    near(right.damage.front,left.damage.front)
    near(right.damage.rear,left.damage.rear)
    for(let index=0;index<4;index++)near(right.damage.corners[index],left.damage.corners[index^1])
  }
  const normal=crash(car,1,Math.PI/2,0,19)
  near(normal.yawRate,0)
  assert(normal.speed<0&&normal.damage.front>0.5)
  const nose=contactPoint(car,normal.damage,true)
  near(nose.forward,car.length/2);near(nose.right,0);near(nose.speed,19)
  near(normal.damage.corners[0],normal.damage.corners[1])
  assert(normal.damage.corners[0]>0&&normal.damage.corners[2]===0&&normal.damage.corners[3]===0)
  for(const heading of [-0.32,0.32]){
    const hit=crash(car,1,heading,18,19)
    const corner=heading>0?1:3
    assert(hit.damage.corners[corner]>0.4)
    assert(hit.damage.corners.every((value,index)=>index===corner||value<1e-7))
    hit.reset(true)
    hit.tick(1/120,{brake:0.01})
    const wheel=hit.wheels[corner]
    assert(wheel.suspensionDamage>0&&wheel.camber<wheel.staticCamber)
    assert(wheel.rimDamage>hit.wheels[corner^2].rimDamage&&Math.abs(wheel.toeDamage)>0)
    hit.settings.damage=false
    hit.tick(1/120,{})
    assert(hit.wheels.every(tyre=>tyre.suspensionDamage===0&&tyre.rimDamage===0&&tyre.toeDamage===0))
  }
  const separating=crash(car,1,0,20,-4)
  assert.equal(separating.impact,0)
  assert.equal(separating.damage.contact,undefined)
  near(separating.speed,20)
  near(separating.lat,-4)
  const spin=crash(car,1,0.25,0,0,3,{damage:false})
  assert(spin.impact>0&&spin.yawRate<3&&spin.damage.total===0)
  assert.equal(spin.damage.corners,undefined)
  contactPoint(car,spin.damage,true)
  const dry=crash(car,1,0,40,7),wet=crash(car,1,0,40,7,0,{wet:true})
  const flank=contactPoint(car,dry.damage,true)
  near(flank.right,car.width/2);near(flank.forward,0);near(flank.speed,7)
  assert(dry.speed<wet.speed&&wet.speed<40)
  const right=sideswipe(car,1,false),left=sideswipe(car,-1,false)
  near(right.speed,left.speed)
  near(right.lat,-left.lat)
  near(right.yawRate,-left.yawRate)
  assert(sideswipe(car,1,true).speed>right.speed)
  wallSqueeze(car,1,0)
  wallSqueeze(car,-1,0.85)
  spinningContact(car,1)
  spinningContact(car,-1)
  impacts+=variedContacts(car)
}

for(const side of [1,-1]){
  const path=straight(),car=cars[33]
  path.points[1][side<0?'wallInsetLeft':'wallInsetRight']=0.85
  const baseRoom=path.track.width+5.48-car.width/2
  for(const direction of [1,-1])for(const station of [0.3,path.step/2]){
    const sim=new Drive(path,car,{})
    sim.x=side*direction*(baseRoom-0.15)
    sim.z=-station
    sim.speed=24
    if(station===path.step/2)sim.lat=side*direction*8
    sim.locate()
    const inset=0.85*Math.min(1,(station+car.length/2)/path.step)
    near(Math.abs(sim.side),baseRoom-(direction>0?inset+0.04:0.15))
    assert.equal(sim.impact>0,direction>0)
    if(direction>0)assert(sim.speed<24&&sim.lat*side<0)
    const race=new Drive(path,car,{race:true})
    const rival=race.rivals[0]
    race.rivals.length=1
    race.traffic=[rival,race.player]
    Object.assign(race,{clock:1,progress:90})
    Object.assign(rival,{distance:station,side:side*direction*(baseRoom-0.15),speed:24})
    race.updateOpponents(0)
    near(Math.abs(rival.side),baseRoom-(direction>0?inset:0.15))
    if(direction>0&&station===0.3){
      assert(rival.speed<24&&rival.sideSpeed*side<0&&rival.damage.total>0)
      const length=Math.hypot(0.85,path.step)
      for(const hit of [sim.damage.contact,rival.damage.contact]){
        near(hit.normalForward,0.85/length)
        near(hit.normalRight,side*path.step/length)
        near(hit.speed,-hit.slideForward*hit.normalForward-hit.slideRight*hit.normalRight)
      }
    }
  }
}

for(const car of cars)for(const sign of [-1,1]){
  const path=straight(),inset=3.754
  for(const point of path.points)point[sign>0?'wallInsetRight':'wallInsetLeft']=inset
  const sim=new Drive(path,car,{race:true})
  const radius=Math.hypot(car.length,car.width)/2
  const margin=path.track.width+5.48-inset-radius
  sim.z=-9
  sim.yaw=sign*Math.atan2(car.length,car.width)
  sim.x=sign*(margin-0.03);sim.speed=12
  sim.locate()
  near(sim.x,sign*(margin-0.03));near(sim.impact,0)
  sim.x=sign*(margin+0.03)
  assert(Math.abs(sim.x)<path.track.width)
  sim.locate()
  near(sim.x,sign*(margin-0.04));assert(sim.impact>0)
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  Object.assign(rival,{distance:60,side:sign*(margin+0.03),speed:12,sideSpeed:sign*12*car.length/car.width})
  sim.updateOpponents(0)
  near(rival.side,sign*margin)
  assert(rival.damage.contact?.wall)
  near(rival.damage.contact.slideForward,-12*Math.hypot(1,car.length/car.width))
  near(rival.damage.contact.slideRight,0)
  near(rival.damage.contact.normalForward,car.length/(2*radius))
  near(rival.damage.contact.normalRight,sign*car.width/(2*radius))
}
console.log(`${cars.length} cars passed angled player and rival impacts on narrow walls before centerline leaves road`)

const montreal=route(tracks.find(track=>track.id==='CA'))
for(const [turn,sign] of [[4,1],[8,-1],[14,1]]){
  const index=Math.round((montreal.track.landmarks[turn-1].exit+3)/montreal.step)
  const point=montreal.get(index)
  const inset=point[sign<0?'wallInsetLeft':'wallInsetRight']
  near(inset,3.754)
  for(const car of cars){
    const sim=new Drive(montreal,car,{})
    const heading=sign*Math.atan2(car.length,car.width)
    const reach=Math.hypot(car.length,car.width)/2
    const margin=point.width+5.48-inset-reach
    const side=sign*(margin+0.1)
    Object.assign(sim,{index,totalIndex:index,x:point.x+point.rx*side,z:point.z+point.rz*side,yaw:point.yaw+heading,speed:13})
    sim.locate()
    assert(sim.impact>0&&sim.damage.contact?.wall,`${car.name} missed Montréal T${turn} wall`)
    assert(Math.abs(sim.side)<point.width&&Math.abs(sim.side-sign*(margin-0.04))<0.04)
  }
}
console.log(`${cars.length} cars passed Montréal T4, T8 and T14 exit wall clearance`)

for(const [turn,sign,extension] of [[1,1,8.4],[9,-1,4.8],[14,-1,4.8]]){
  const turnInfo=montreal.track.landmarks[turn-1]
  const index=Math.round((turnInfo.distance+turnInfo.exit)/(2*montreal.step))
  const point=montreal.get(index)
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  near(point[field],-extension)
  for(const car of cars){
    const sim=new Drive(montreal,car,{race:true})
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    const oldWall=point.width+5.48-car.width/2
    const wall=oldWall+extension
    const place=distance=>{
      const side=distance*sign
      Object.assign(sim,{index,totalIndex:index,x:point.x+point.rx*side,z:point.z+point.rz*side,yaw:point.yaw,speed:12,lat:sign*7})
      sim.locate()
    }
    place(oldWall+1)
    near(sim.impact,0)
    assert(Math.abs(sim.side)>oldWall)
    place(wall+0.2)
    assert(sim.impact>0&&sim.damage.contact?.wall,`${car.name} missed expanded Montréal T${turn} wall`)
    assert(Math.abs(sim.side-sign*(wall-0.04))<0.15)
    sim.progress+=60
    Object.assign(rival,{distance:index*montreal.step,side:sign*(oldWall+1),speed:0,sideSpeed:0})
    sim.updateOpponents(0)
    near(rival.side,sign*(oldWall+1))
    assert(rival.wheels.every(wheel=>wheel.looseShare===0))
    rival.side=sign*(wall+0.2)
    sim.updateOpponents(0)
    assert(Math.abs(rival.side-sign*wall)<0.15)
  }
}
console.log(`${cars.length} cars passed expanded Montréal T1, T9 and T14 paved escape areas and distant barriers`)

for(const [turn,sign,extension] of [[1,1,8.4],[9,-1,4.8],[14,-1,4.8]]){
  const bend=montreal.track.landmarks[turn-1]
  const distance=(bend.distance+bend.exit)/2
  const point=montreal.get(Math.round(distance/montreal.step))
  const vehicles=process.argv.includes('--recoveries')?cars:[cars[33]]
  for(const car of vehicles)for(const wet of [false,true])for(const frequency of [60,120,240]){
    const sim=new Drive(montreal,car,{race:true,wet})
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    Object.assign(rival,{distance,speed:12,side:sign*(point.width+extension+2.5),target:0,plan:9})
    for(let frame=0;frame<frequency*8;frame++){
      sim.clock+=1/frequency
      sim.updateOpponents(1/frequency)
      assert(!rival.damage.contact,`${car.name} Montréal T${turn} ${frequency} Hz impact during recovery`)
      if(Math.abs(rival.side)<rival.road.width)break
    }
    assert(Math.abs(rival.side)<rival.road.width,`${car.name} Montréal T${turn} ${frequency} Hz delayed recovery`)
  }
}
console.log('Montréal T1, T9 and T14 tapering barrier recovery passed in dry and wet conditions at 60, 120 and 240 Hz')

const narrowing=straight()
narrowing.track.city=true
for(const [index,point] of narrowing.points.entries()){
  const blend=Math.min(1,Math.max(0,(index*narrowing.step-60)/39))
  point.width=7-3.2*blend
  point.wallInsetLeft=point.wallInsetRight=5.22*blend
}
for(const car of cars)for(const sign of [-1,1])for(const wet of [false,true]){
  const sim=new Drive(narrowing,car,{race:true,wet})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  const side=sign*(7-car.width/2-0.42)
  Object.assign(rival,{distance:30,speed:38,side,target:side,plan:12})
  for(let frame=0;frame<480&&rival.distance<114;frame++){
    sim.clock+=1/120
    sim.updateOpponents(1/120)
    assert(!rival.damage.contact,`${car.name} hit a narrowing street wall at ${rival.distance}`)
    if(frame===0)assert(Math.abs(rival.sideSpeed)>0&&rival.room<Math.abs(side))
  }
  assert(rival.distance>=114&&Math.abs(rival.side)<3.8-car.width/2)
}
console.log(`${cars.length*4} wet and dry street approaches passed early merging at both narrowing walls`)

const baku=route(tracks.find(track=>track.id==='AZ'))
const castle=baku.track.landmarks.slice(7,12)
const castleStart=castle[0].entry,castleEnd=castle.at(-1).exit
for(const car of cars){
  const sim=new Drive(baku,car,{race:true})
  const rival=sim.rivals[0]
  for(const turn of castle)for(const sign of [-1,1]){
    const index=Math.round(turn.distance/baku.step),point=baku.get(index)
    near(point.wallInsetLeft,5.2);near(point.wallInsetRight,5.2)
    const yaw=sign*Math.atan2(car.length,car.width)
    const room=point.width+0.28-Math.hypot(car.length,car.width)/2
    const side=(room+0.18)*sign
    Object.assign(sim,{index,totalIndex:index,x:point.x+point.rx*side,z:point.z+point.rz*side,yaw:point.yaw+yaw,speed:13})
    const previous=sim.damage.contact?.serial
    sim.locate()
    assert(sim.damage.contact?.wall&&sim.damage.contact.serial!==previous,`${car.name} missed Baku ${turn.name} wall`)
    assert(Math.abs(sim.side)<point.width&&Math.abs(sim.side-sign*(room-0.04))<0.18)
    Object.assign(rival,{distance:index*baku.step,side:0,speed:0,sideSpeed:0})
    sim.reset()
    assert(Math.abs(sim.side)+car.width/2<sim.road.width)
    assert(Math.abs(sim.side)>car.width||Math.abs(rival.distance-sim.progress)>car.length)
  }
}
console.log(`${cars.length*10} Baku castle wall impacts and restarts passed at turns 8 to 12`)

const castleVehicles=process.argv.includes('--recoveries')?cars:[cars[0],cars[33]]
for(const car of castleVehicles)for(const wet of [false,true])for(const sign of [-1,1]){
  const sim=new Drive(baku,car,{race:true,wet})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  const distance=castleStart-65,base=Math.floor(distance/baku.step)
  Object.assign(rival,{distance,speed:sim.limits[base]*0.85,side:sign*(baku.get(base).width+1.8)})
  for(let frame=0;frame<3600&&rival.distance<castleEnd+12;frame++){
    sim.clock+=1/120
    sim.updateOpponents(1/120)
    assert(!rival.damage.contact,`${car.name} Baku castle wall strike at ${rival.distance}m`)
  }
  assert(rival.distance>=castleEnd+12,`${car.name} stalled near Baku castle`)
}
console.log(`${castleVehicles.length*4} Baku castle wet and dry recovery runs cleared turns 8 to 12`)

function parallelWallMargin(path,index,sign,car){
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const point=path.get(index),edge=sample=>path.get(sample).width+5.48-path.get(sample)[field]
  let margin=edge(index)-car.width/2
  for(const direction of [-1,1]){
    let start=edge(index),length=0
    for(let offset=1;offset<=3&&length<car.length/2;offset++){
      const neighbour=index+direction*offset,other=path.get(neighbour)
      const east=other.x+sign*other.rx*edge(neighbour)-point.x,south=other.z+sign*other.rz*edge(neighbour)-point.z
      const reach=direction*(east*point.rz-south*point.rx)
      assert.ok(reach>length)
      const end=sign*(east*point.rx+south*point.rz)
      const ratio=Math.min(1,(car.length/2-length)/(reach-length))
      margin=Math.min(margin,start+ratio*(end-start)-car.width/2)
      start=end;length=reach
    }
    assert.ok(length>=car.length/2)
  }
  return margin
}

const glen=route(tracks.find(track=>track.id==='US5'))
const glenRails=[[363,-1,47.1],[744,-1,2.5],[948,-1,14.5],[1212,1,4.8],[1827,-1,2.5],[1990,-1,13.5],[1953,1,39.2],[2004,1,34.1],[2184,1,2.6],[2268,-1,45.6],[2560,-1,1.9],[2790,1,7.1],
  [3282,-1,39.3],[3324,1,2.8],[3996,-1,62.3],[4332,1,46.8],[4620,-1,1.9],[4770,1,52.9],[4956,1,2.8],[4968,-1,1.9],[5025,-1,14.8]]
for(const [distance,sign,clearance] of glenRails){
  const field=sign<0?'wallInsetLeft':'wallInsetRight',rail=sign<0?'railInsetLeft':'railInsetRight'
  const index=Math.round(distance/glen.step),point=glen.get(index)
  near(point[field],point[rail])
  assert(Math.abs(5.52-point[field]-clearance)<0.03,`US5 ${distance} ${5.52-point[field]}`)
  for(const car of cars){
    const sim=new Drive(glen,car,{race:true})
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    const edge=sample=>glen.get(sample).width+5.48-glen.get(sample)[field]
    const tightest=Math.min(edge(index-1),edge(index+1),edge(index))
    let margin=edge(index)+(tightest-edge(index))*Math.min(1,car.length/(2*glen.step))-car.width/2
    if(point.projectWall===sign)margin=parallelWallMargin(glen,index,sign,car)
    Object.assign(rival,{distance:index*glen.step,speed:0,side:sign*(margin-0.15),sideSpeed:0})
    sim.updateOpponents(0)
    near(rival.side,sign*(margin-0.15))
    rival.side=sign*(margin+0.15)
    sim.updateOpponents(0)
    assert(rival.side*sign<=margin+1e-6&&rival.side*sign>margin-0.15,`US5 ${distance} ${car.name} barrier margin`)
    const heading=sign*Math.atan2(car.length,car.width)
    const side=sign*(point.width+5.48-point[field]-Math.hypot(car.length,car.width)/2+0.25)
    Object.assign(sim,{index,totalIndex:index,x:point.x+point.rx*side,z:point.z+point.rz*side,yaw:point.yaw+heading,speed:14})
    sim.locate()
    assert(sim.impact>0&&sim.damage.contact?.wall,`${car.name} missed US5 rail at ${distance}`)
  }
}
console.log(`${cars.length*glenRails.length} Watkins Glen rail clearance and angled wall contacts passed`)

const laguna=route(tracks.find(track=>track.id==='US9'))
const nord=route(tracks.find(track=>track.id==='DE2'))
for(const [circuit,turn,sign] of [[laguna,2,1],[laguna,3,-1],[laguna,8,1],[laguna,'8A',-1],[laguna,11,1],[nord,'Aremberg',-1]]){
  const bend=circuit.track.landmarks.find(mark=>mark.turn===turn||mark.name===turn)
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  let index=Math.round(bend.distance/circuit.step)
  if(circuit===laguna){
    const apex=index
    for(let sample=apex-8;sample<=apex+8;sample++)if(circuit.get(sample)[field]<circuit.get(index)[field])index=sample
    assert(circuit.get(index)[field]<-3)
  }
  const point=circuit.get(index),extra=-(point[field]??0)
  const station=index*circuit.step
  for(const car of cars)for(const wet of [false,true]){
    const sim=new Drive(circuit,car,{wet,race:true})
    const wheel=sim.wheels[0],local=wheelRoad(circuit,point,station,wheel)
    const verge=turn==='8A'?Math.round(2565/circuit.step):index
    const grassRoad=wheelRoad(circuit,circuit.get(verge),verge*circuit.step,wheel)
    roadProfile(wheel,circuit,grassRoad,2.5,verge*circuit.step,18,-sign*10,0.15)
    assert.equal(wheel.gravelShare,0)
    const grass=rollingResistance(sim,wheel)
    if(turn===8){
      roadProfile(wheel,circuit,local,2.5,station,18,10,0.15)
      assert.equal(wheel.gravelShare,0)
      assert.equal(wheel.paintShare,1)
      assert.equal(wheel.road,'paint')
    }
    const boundary=sign>0?point.apronEdge??1.63:1.63
    const middle=station+circuit.step*.5,transition=wheelRoad(circuit,point,middle,wheel)
    roadProfile(wheel,circuit,transition,sign>0?transition.apronEdge??1.63:1.63,middle,18,sign*10,0.15)
    near(wheel.gravelShare,0.5)
    wheelRoad(circuit,point,station,wheel)
    const rise=roadProfile(wheel,circuit,local,boundary+.87,station,18,sign*10,0.15)
    assert.equal(wheel.gravelShare,1)
    assert.equal(wheel.road,'gravel')
    assert(rise<0&&rise>=-0.033)
    near(rollingResistance(sim,wheel)-grass,wet?0.094:0.081)
    sim.reset(true)
    assert.equal(wheel.gravelShare,0)
    if(!extra)continue
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    const side=sign*(point.width+boundary+4.37)
    Object.assign(rival,{distance:station,speed:0,side,sideSpeed:0})
    sim.updateOpponents(0)
    near(rival.side,side)
    assert(rival.wheels.every(tyre=>tyre.gravelShare===1))
    rival.side=sign*(point.width+5.48+extra)
    sim.updateOpponents(0)
    const tightest=parallelWallMargin(circuit,index,sign,car)
    assert(Math.abs(rival.side-sign*tightest)<1e-7,`${car.name} T${turn} gravel edge correction ${rival.side} expected ${sign*tightest}`)
    if(!process.argv.includes('--recoveries')&&car!==cars[33])continue
    const returnTime=10+Math.max(0,boundary-1.63)/1.5
    Object.assign(rival,{speed:8,side,sideSpeed:0,target:0,plan:returnTime+2})
    for(let frame=0;frame<120*returnTime;frame++){
      sim.clock+=1/120
      sim.updateOpponents(1/120)
      assert(!rival.damage.contact,`${car.name} T${turn} hit gravel wall at ${rival.distance}m`)
      if(Math.abs(rival.side)+car.width/2<rival.road.width)break
    }
    assert(Math.abs(rival.side)+car.width/2<rival.road.width,`${car.name} T${turn} failed to exit gravel at ${rival.distance}m`)
  }
}
console.log(`${cars.length*12} wet and dry gravel checks passed at Laguna Seca T2, T3, T8, T8A, T11 and Aremberg`)

for(const car of cars)for(const sign of [-1,1])for(const approach of [-1,1]){
  const path=straight(),field=sign>0?'wallInsetRight':'wallInsetLeft'
  for(const [index,point] of path.points.entries())point[field]=Math.min(3.754,Math.max(0,3+0.16*approach*(index*path.step-30)))
  const outer=path.track.width+5.48-3-0.16*car.length/2-car.width/2
  for(const playerOutside of [true,false]){
    const sim=new Drive(path,car,{race:true})
    sim.rivals.length=1
    const rival=sim.rivals[0]
    sim.traffic=[rival,sim.player]
    const playerSide=sign*(outer-(playerOutside?0:car.width-0.11))
    Object.assign(sim,{clock:1,x:playerSide,z:-30,index:10,totalIndex:10})
    sim.locate()
    Object.assign(rival,{distance:30,side:sign*(outer-(playerOutside?car.width-0.11:0)),speed:0,plan:2})
    sim.updateOpponents(0)
    near(sign*(playerOutside?sim.side:rival.side),outer)
    assert(Math.abs(sim.side-rival.side)>=car.width)
    assert(!sim.impact&&!sim.damage.total&&!rival.damage.total)
  }
}
console.log(`${cars.length*8} mirrored side-by-side squeezes on tapering walls passed player and rival clearance`)

for(const car of cars)for(const sign of [-1,1]){
  const path=straight()
  path.points[9].width=path.points[11].width=4.5
  const sim=new Drive(path,car,{race:true})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.totalIndex=10
  Object.assign(rival,{distance:8,speed:30,side:sign*(car.width+2),sideSpeed:-sign*4,heading:-sign*Math.atan2(4,30)})
  sim.reset()
  near(sim.progress,30)
  assert(sim.side*sign<0&&Math.abs(sim.side)+car.width/2<4.5)
  for(let frame=0;frame<=96;frame++){
    const time=frame/120
    const gap=rival.distance+rival.speed*time-sim.progress
    const across=rival.side+rival.sideSpeed*time-sim.side
    assert(Math.abs(gap)>car.length||Math.abs(across)>car.width)
  }
  rival.distance=30;rival.speed=0;rival.side=0;rival.sideSpeed=0;rival.heading=sign*Math.PI/2
  sim.reset()
  assert(sim.progress<30||Math.abs(sim.side)>(car.width+car.length)/2)
}
console.log(`${cars.length} cars passed restart clearance against crossing and sideways opponents on narrowing roads`)

for(const wet of [false,true])for(const slow of [false,true])for(const sign of [-1,1])for(const frequency of [60,120,240]){
  const sim=new Drive(runway,cars[33],{wet,race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  if(slow)sim.slowZoneDistance=()=>0
  const outside=sign*(runway.track.width+1.5)
  Object.assign(rival,{distance:55,speed:13,side:outside,target:0,plan:9})
  Object.assign(sim,{progress:27,side:sign*5.6,speed:38})
  let passed=false,rejoined=false
  for(let frame=0;frame<frequency*3;frame++){
    sim.clock+=1/frequency;sim.progress+=sim.speed/frequency
    sim.updateOpponents(1/frequency)
    assert(!sim.impact&&!rival.damage.contact)
    if(sim.progress-rival.distance<=sim.car.length){
      near(rival.side,outside)
      assert(rival.speed<=13)
    }else passed=true
    if(Math.abs(rival.side)<runway.track.width){
      assert(passed);rejoined=true
    }
  }
  assert(rejoined)
}
console.log('Dry and wet runoff rejoining after faster traffic passed on both sides, including neutralized sectors')

const bend=straight()
bend.get=index=>bend.points[index]??{...bend.points[0],z:index*bend.step}
for(const [index,point] of bend.points.entries()){
  point.z=-point.z
  point.yaw=index?Math.PI-0.15:-Math.PI+0.15
  point.rx=Math.cos(point.yaw)
  point.rz=Math.sin(point.yaw)
  point.width=index?8:6
  point.bank=index?0.06:0
  point.grade=index?0.07:0.01
}
const crossing=new Drive(bend,cars[33],{})
crossing.z=1.5
crossing.locate()
near(crossing.road.rx,-1)
near(crossing.road.rz,0)
near(crossing.road.grade,0.04)
near(crossing.road.bank,0.03)
near(crossing.road.width,7)

function taperedRoad(car,sign,oval){
  const path=straight()
  path.track.oval=oval
  for(const [index,point] of path.points.entries()){
    point.width=7+(30-index*path.step)*0.18
    point.curve=sign*0.003
    point.bank=(index*path.step-30)*0.006
  }
  const sim=new Drive(path,car,{race:true,wet:true})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.traffic=[rival,sim.player]
  const side=sign*(7-sim.setup.trackFront/2)
  Object.assign(sim,{x:side,z:-30,totalIndex:10,index:10,speed:10,clock:1})
  sim.locate()
  Object.assign(rival,{distance:30,speed:10,side,target:side,plan:8})
  sim.tick(1/120,{brake:0.1})
  for(const driver of [sim,rival]){
    const front=driver.wheels[sign>0?1:0],rear=driver.wheels[sign>0?3:2]
    near(front.surface.width,7-front.arm*0.18)
    near(rear.surface.width,7-rear.arm*0.18)
    near(front.surface.bank,front.arm*0.006)
    near(rear.surface.bank,rear.arm*0.006)
    assert.equal(front.road,oval?'paint':'curb')
    if(oval){
      near(front.curb,0)
      near(front.curbShare,0)
      near(front.bump,0)
    }
    assert.equal(rear.road,'asphalt')
  }
  const front=sim.wheels[sign>0?1:0],peak=front.curbPeak
  assert(oval?peak===0:peak>0&&peak<=1)
  sim.x=0
  sim.locate()
  sim.tick(1/120,{})
  near(front.curb,0)
  near(front.curbPeak,peak)
  sim.reset()
  near(front.curbPeak,0)
}
for(const car of cars)for(const side of [-1,1])for(const oval of [false,true])taperedRoad(car,side,oval)
console.log(`${cars.length} cars passed independent front and rear road width, bank, curb and flat oval apron sampling`)

for(const side of [-1,1])for(const wet of [false,true])for(const frequency of [60,120,240]){
  const path=straight()
  path.track.oval=true
  const angle=side*31*Math.PI/180
  for(const point of path.points){point.bank=Math.tan(angle);point.curve=side/340}
  const sim=new Drive(path,cars[33],{race:true,stability:true,wet})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.traffic=[rival,sim.player]
  Object.assign(rival,{distance:130,side:0,target:0,plan:100})
  sim.tick(1/frequency,{brake:1})
  for(let frame=0;frame<frequency;frame++)sim.tick(1/frequency,{})
  near(sim.side,0)
  near(sim.speed,0)
  near(sim.normalGravity,9.81*Math.cos(angle))
  const [left,right]=sim.wheels
  assert((right.load-left.load)*side>0)
  const neutral=Math.sqrt(340*9.81*Math.abs(Math.tan(angle)))
  rival.speed=neutral
  sim.updateOpponents(0)
  near(rival.lateral,0)
  sim.speed=neutral
  sim.tick(1/frequency,{steer:0.12})
  near(sim.normalGravity,9.81/Math.cos(angle))
  near(sim.launchTime,0)
}
const daytona=route(tracks.find(track=>track.id==='US7'))
for(const wet of [false,true]){
  const manual=new Drive(daytona,cars[33],{stability:false,wet})
  manual.tick(1/120,{throttle:1})
  near(manual.launchTime,0)
  near(manual.steer,0)
  const automatic=new Drive(daytona,cars[33],{stability:true,wet})
  for(let frame=0;frame<360;frame++)automatic.tick(1/120,{throttle:1})
  assert(automatic.progress>10&&Math.abs(automatic.side)<daytona.track.width)
  console.log(`Daytona ${wet?'wet':'dry'} 3 s launch offset ${automatic.side.toFixed(3)} m`)
}
console.log('31 degree mirrored banking, wet and dry stationary load, neutral corner speed and steering override passed')

for(const circuit of [daytona,route(tracks.find(track=>track.id==='US6'))]){
  const sim=new Drive(circuit,cars[33],{stability:true})
  let peak=0,rawPeak=0,prior=0,priorRaw=0
  for(let station=-1;station<circuit.count;station++){
    const index=(station+circuit.count)%circuit.count
    const point=circuit.get(index),speed=sim.limits[index]
    const load=normalGravity(circuit,point,station,speed)/9.81
    const raw=normalGravity(circuit,point,station,speed,1,point.curve)/9.81
    if(station>=0){
      peak=Math.max(peak,Math.abs(load-prior))
      rawPeak=Math.max(rawPeak,Math.abs(raw-priorRaw))
    }
    if(station===-1)near(load,normalGravity(circuit,point,index,speed)/9.81)
    prior=load;priorRaw=raw
  }
  assert(peak<0.1&&peak<rawPeak*0.8,`${circuit.track.id} excessive banking step ${peak} g`)
  console.log(`${circuit.track.id} oval normal load step ${rawPeak.toFixed(3)} to ${peak.toFixed(3)} g`)
}

function approach(grade,assist=true,brake=0){
  const sim=new Drive(straight(grade),cars[33],{assist})
  sim.limits.fill(30/0.905)
  sim.speed=30
  sim.tick(1/120,{throttle:1,brake})
  return sim
}
for(const car of cars)for(const wet of [false,true]){
  const limit=grade=>{
    const path=straight(grade)
    path.points[4].curve=0.052
    const sim=new Drive(path,car,{wet})
    return sim.limits[path.count-8]
  }
  const rise=limit(0.1),flat=limit(0),fall=limit(-0.1)
  assert(rise>flat&&flat>fall)
  near(rise**2-fall**2,4*30*9.81*0.1)
}
console.log(`${cars.length*2} dry and wet brake profiles passed uphill and downhill energy across the lap boundary`)

for(const car of cars)for(const wet of [false,true])for(const fraction of [0,0.15,0.45]){
  const sim=new Drive(runway,car,{wet,race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  const brakes=sim.setup.brakes
  Object.assign(rival,{distance:120,speed:22,side:0,plan:5})
  for(const wheel of rival.wheels){
    wheel.brakeTemp=wheel.corner===0?brakes.fade+brakes.range:brakes.warmup?.initial??80
    wheel.load=car.mass*9.81*(wheel.corner===0?fraction:(1-fraction)/3)
  }
  sim.updateOpponents(1/120)
  const fullFade=1-(1-brakes.loss)*(1+(brakes.pressureReserve??0))
  near(rival.brakeEfficiency,1-fullFade*fraction)
}
console.log(`${cars.length*6} brake fade tests passed on an unloaded, lightly loaded and heavily loaded front corner`)

for(const car of cars)for(const wet of [false,true])for(const side of [-1,1]){
  function fadedStop(hotSide){
    const path=straight()
    path.rubber=(index,across)=>across*side>0?0.25:1
    const sim=new Drive(path,car,{race:true,wet})
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    sim.limits.fill(0)
    Object.assign(rival,{distance:110,speed:18,side:0,target:0,plan:3})
    const hot=rival.wheels[Number(hotSide>0)]
    hot.brakeTemp=sim.setup.brakes.fade+sim.setup.brakes.range
    sim.updateOpponents(1/120)
    const {brakes}=sim.setup
    const fullFade=1-(1-brakes.loss)*(1+(brakes.pressureReserve??0))
    near(rival.brakeEfficiency,1-fullFade*sim.setup.frontShare*(hotSide===side?0.2:0.8))
    return rival.brakeForce
  }
  assert(fadedStop(side)>fadedStop(-side))
}
console.log(`${cars.length*4} single hot brake tests accounted for split grip in total braking force`)

for(const car of cars)for(const side of [-1,1])for(const wet of [false,true]){
  function edge(fraction){
    const path=straight(),sim=new Drive(path,car,{race:true,wet})
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    Object.assign(rival,{distance:90,speed:36,side:side*(path.track.width+1.63),plan:5})
    for(const wheel of rival.wheels)wheel.load=wheel.staticLoad*2*(wheel.side===side?fraction:1-fraction)
    sim.updateOpponents(1/120)
    return rival
  }
  const inner=edge(0),mixed=edge(0.3),outer=edge(1)
  near(inner.loose,0);near(outer.loose,1)
  assert(inner.capacity>outer.capacity&&inner.rolling<outer.rolling,car.name)
  for(const key of ['capacity','rolling','hydro','loose'])near(mixed[key],inner[key]*0.7+outer[key]*0.3)
}
console.log(`${cars.length*4} dry and wet split surface tests passed with unloaded and partly supported shoulders`)

const descent=approach(-0.1)
assert(descent.assistBrake>0&&descent.throttle===0)
assert.equal(approach(0.1).assistBrake,0)
assert.equal(approach(-0.1,false).brake,0)
assert.equal(approach(-0.1,true,0.9).brake,0.9)
descent.reset()
assert.equal(descent.assistBrake,0)

for(const car of cars)for(const frequency of [60,120,240]){
  function demand(hydro,wear,enabled=true,unloaded=false){
    const sim=new Drive(straight(),car,{assist:true,wet:true,wear:enabled})
    sim.limits.fill(30/0.905)
    sim.speed=29.4
    for(const wheel of sim.wheels){
      wheel.temperature=sim.setup.optimum
      if(unloaded&&wheel.corner!==0)continue
      if(unloaded){wheel.load=0;wheel.capacity=0}
      Object.assign(wheel,{hydro,wear,innerWear:wear,outerWear:wear})
    }
    sim.tick(1/frequency,{throttle:1})
    return sim.assistBrake
  }
  near(demand(0,0),0)
  assert(demand(0.22,0)>0&&demand(0,1)>0)
  near(demand(0,1,false),0)
  near(demand(0.22,1,true,true),0)
}
console.log(`${cars.length*3} wet assist tests reacted to hydroplaning and loaded tread wear`)

function approachSpeed(car,wet,frequency){
  const sim=new Drive(straight(-0.06),car,{assist:true,wet})
  sim.speed=45
  sim.started=true
  sim.limits=sim.limits.map((value,index)=>Math.sqrt(20**2+2*Math.max(0,180-index*sim.path.step)*4.55)/0.905)
  let switches=0,entry=0
  for(let tick=0;tick<10*frequency;tick++){
    const last=sim.brake
    sim.tick(1/frequency,{throttle:1})
    if(!last!==!sim.brake)switches++
    assert((sim.brake-last)*frequency<8.001&&(last-sim.brake)*frequency<12.001)
    assert(!(sim.throttle&&sim.assistBrake))
    if(!entry&&sim.progress>=180)entry=sim.speed
  }
  assert(Math.abs(entry-20)<1.5,`${car.name} entered at ${entry} m/s`)
  assert(switches<10,`${car.name} toggled braking ${switches} times at ${frequency} Hz`)
  return {entry,switches}
}

let maximumSwitches=0,maximumDifference=0
for(const id of [1,33,48,54,59])for(const wet of [false,true]){
  const runs=[60,120,240].map(frequency=>approachSpeed(cars[id],wet,frequency))
  const entries=runs.map(run=>run.entry)
  maximumDifference=Math.max(maximumDifference,Math.max(...entries)-Math.min(...entries))
  maximumSwitches=Math.max(maximumSwitches,...runs.map(run=>run.switches))
}
assert(maximumDifference<0.15)
console.log(`Downhill brake assistance across 60, 120, 240 Hz: at most ${maximumSwitches} switches, ${maximumDifference.toFixed(3)} m/s entry speed spread`)

for(const wet of [false,true])for(const frequency of [60,120,240]){
  const path=straight(),rate=1/frequency
  const sim=new Drive(path,cars[33],{assist:true,stability:true,wet,race:true})
  const [rival]=sim.rivals
  sim.rivals.length=1
  sim.traffic=[rival,sim.player]
  sim.clock=1
  sim.speed=36
  sim.limits.fill(75)
  sim.slowZoneDistance=station=>station<210?210-station:station<295?0:Infinity
  Object.assign(rival,{speed:36,distance:35,side:3,target:3,plan:100})
  let playerEntry=false,rivalEntry=false
  for(let frame=0;frame<frequency*12;frame++){
    sim.tick(rate,{throttle:1})
    if(!sim.slowZoneDistance(sim.progress)){
      playerEntry=true
      assert(sim.speed*3.6<=80,`Player ${sim.speed*3.6} km/h in slow zone`)
    }
    if(!sim.slowZoneDistance(rival.distance)){
      rivalEntry=true
      assert(rival.speed*3.6<=80,`AI ${rival.speed*3.6} km/h in slow zone`)
    }
    if(sim.progress>308)break
  }
  assert(playerEntry&&rivalEntry&&sim.speed>80/3.6&&rival.speed>80/3.6)
}
console.log('Slow zone approach braking, 80 km/h compliance and release passed at 60, 120 and 240 Hz')

const sarthe=route(tracks.find(track=>track.id==='FR'))
for(const wet of [false,true])for(const frequency of [60,120,240])for(const stopped of [false,true]){
  const sim=new Drive(sarthe,cars[11],{wet,race:true})
  const [rival]=sim.rivals
  sim.rivals.length=1
  sim.traffic=[rival,sim.player]
  const start=sarthe.track.landmarks[7].exit+100
  const end=sarthe.track.landmarks[9].exit+140
  sim.slowZoneDistance=station=>station<start?start-station:station<end?0:Infinity
  Object.assign(sim,{clock:10,progress:start+192,side:stopped?0:1.9,speed:stopped?0:12})
  Object.assign(rival,{speed:21,distance:start+150,side:stopped?0:-1.9,plan:0})
  for(let frame=0;frame<frequency*8;frame++){
    sim.clock+=1/frequency
    sim.progress+=sim.speed/frequency
    sim.updateOpponents(1/frequency)
    assert.equal(sim.slowZoneDistance(rival.distance),0)
    assert(rival.speed<=80/3.6)
    assert.equal(rival.damage.total,0)
    if(!stopped)assert(sim.progress-rival.distance>sim.car.length)
  }
  if(stopped)assert(rival.distance>sim.progress+sim.car.length)
  else assert(Math.abs(rival.speed-sim.speed)<0.1)
}
console.log('Le Mans Hunaudières slow zone, no passing moving traffic and clearing stopped vehicles passed')

for(const wet of [false,true])for(const frequency of [60,120,240]){
  const sim=new Drive(sarthe,cars[11],{wet,race:true})
  const [rival]=sim.rivals
  sim.rivals.length=1
  sim.traffic=[rival,sim.player]
  const start=sarthe.track.landmarks[7].exit+100
  const warning=sarthe.track.landmarks[6].entry
  sim.slowZoneDistance=(station,preview)=>Math.max(0,(preview?warning:start)-station)
  Object.assign(sim,{clock:10,progress:warning+38,side:1.9,speed:15})
  Object.assign(rival,{speed:26,distance:warning+2,side:-1.9,plan:0})
  for(let frame=0;frame<frequency*6;frame++){
    sim.clock+=1/frequency
    sim.progress+=sim.speed/frequency
    sim.updateOpponents(1/frequency)
    assert(sim.progress-rival.distance>sim.car.length)
    assert.equal(rival.damage.total,0)
    if(frame===0)assert(rival.speed>80/3.6)
  }
  // Compare station speeds as the inside lane is shorter on this bend.
  assert(rival.distance<start&&Math.abs(rival.speed/rival.scale-sim.player.speed/sim.player.scale)<0.1)
}
console.log('Le Mans NEXT SLOW prohibits passing before the speed restriction')

function laneTarget(wet){
  const path=straight()
  const sim=new Drive(path,cars[33],{race:true,wet})
  const rival=sim.rivals[0]
  sim.rivals.length=1
  sim.traffic=[rival,sim.player]
  sim.clock=2
  Object.assign(rival,{distance:90,speed:25,side:0})
  path.rubber=(index,side,rain)=>Math.abs(Math.abs(side)-sim.setup.trackFront/2)<0.2?(rain?0.932:1.029):1
  sim.updateOpponents(1/120)
  return Math.abs(rival.target)
}
assert.equal(laneTarget(false),0)
assert(laneTarget(true)>0.5)
function laneMerge(wet,sign,curve=0,sideLoad=0){
  const path=straight()
  for(const point of path.points)point.curve=curve
  const sim=new Drive(path,cars[33],{race:true,wet})
  sim.rivals.length=2
  const [driver,merging]=sim.rivals
  sim.traffic=[driver,merging,sim.player];sim.clock=2
  sim.player.distance=-1000
  Object.assign(driver,{distance:90,speed:30,side:0,target:0,plan:0,lane:0})
  Object.assign(merging,{distance:102,speed:20,side:0,sideSpeed:0,target:sign*3,plan:99,lateral:sideLoad,capacity:10})
  sim.updateOpponents(1/120)
  return driver.target
}
for(const wet of [false,true])for(const sign of [-1,1]){
  const target=laneMerge(wet,sign)
  assert(sign*target<-.5,`${wet?'wet':'dry'} merge target ${sign} ${target}`)
  const loaded=laneMerge(wet,sign,0.001,7)
  assert(sign*loaded<-.5,`${wet?'wet':'dry'} loaded merge target ${sign} ${loaded}`)
}
console.log(`${cars.length} vehicles passed wall contacts, sideswipes and ${impacts} randomized impacts. Road interpolation, wet line choice and downhill assistance passed on car 33.`)

function finishLine(track){
  const path=route(track)
  const race=new Drive(path,cars[33],{race:true})
  for(const rival of race.rivals){
    assert.equal(rival.wheels.length,4)
    assert(rival.wheels.every(wheel=>wheel.load===wheel.staticLoad&&wheel.spin===0&&wheel.steer===0))
    checkPose(path,rival)
  }
  const sim=new Drive(path,cars[33],{assist:true,stability:true})
  const start=path.get(0),before=path.get(-1)
  sim.index=sim.totalIndex=path.count-1
  sim.x=start.x+0.04*(before.x-start.x)
  sim.z=start.z+0.04*(before.z-start.z)
  sim.yaw=start.yaw
  sim.speed=35
  sim.locate()
  let crossings=0
  sim.onLap=()=>crossings++
  const station=sim.progress,heading=sim.road.yaw,height=sim.y
  near(station,track.length-0.04*path.step)
  sim.tick(1/120,{throttle:0.1})
  assert.equal(sim.lap,2,`${track.id} did not register lap`)
  assert.equal(crossings,1)
  assert(sim.progress>track.length&&sim.progress-station<0.5)
  near(sim.last,(track.length-station)/(sim.progress-station)/120)
  near(sim.last+sim.time,sim.clock)
  assert(Math.abs(sim.y-height)<0.1)
  assert(Math.cos(sim.road.yaw-heading)>0.999)
  for(let frame=0;frame<10;frame++)sim.tick(1/120,{throttle:0.1})
  assert.equal(crossings,1)
  assert(sim.valid&&sim.impact===0)
  sim.speed=-12
  for(let frame=0;frame<50&&sim.progress>track.length-0.3;frame++)sim.tick(1/120,{})
  assert(sim.progress<track.length,`${track.id} reverse crossing failed`)
  assert.equal(crossings,1)
  sim.speed=12
  for(let frame=0;frame<20;frame++)sim.tick(1/120,{})
  assert(sim.progress>track.length,`${track.id} forward return failed`)
  assert.equal(crossings,1)
  sim.reset()
  assert(!sim.valid)
  sim.speed=12
  for(let frame=0;frame<20;frame++)sim.tick(1/120,{})
  assert.equal(crossings,1)
  assert.equal(sim.lap,2)
  assert(!sim.valid)
}
function checkPose(path,rival){
  const station=rival.distance/path.step,index=Math.floor(station),fraction=station-index
  const first=path.get(index),last=path.get(index+1)
  for(const field of ['x','y','z','bank','grade','curve'])near(rival.road[field],first[field]+fraction*(last[field]-first[field]))
  near(rival.road.rx,Math.cos(rival.road.yaw))
  near(rival.road.rz,Math.sin(rival.road.yaw))
}
for(const track of tracks)finishLine(track)
console.log(`${tracks.length} circuits passed start and finish line continuity`)

function sameFrameFinish(frequency){
  const path=route(tracks.find(track=>track.id==='IT'))
  const sim=new Drive(path,cars[33],{race:true})
  const line=3*path.track.length,speed=35,dt=1/frequency
  const start=path.get(0),before=path.get(-1),ratio=0.5*speed*dt/path.step
  Object.assign(sim,{lap:3,clock:300,time:90,speed,yaw:start.yaw,totalIndex:3*path.count-1,index:path.count-1})
  sim.x=start.x+(before.x-start.x)*ratio
  sim.z=start.z+(before.z-start.z)*ratio
  sim.locate()
  const station=sim.progress
  const [early,late]=sim.rivals
  sim.rivals.length=2
  sim.traffic=[early,late,sim.player]
  Object.assign(early,{distance:line-speed*dt*0.25,side:-3,speed})
  Object.assign(late,{distance:line-speed*dt*0.75,side:3,speed})
  assert.equal(sim.racePosition,2)
  sim.tick(dt,{throttle:0.15})
  assert(sim.finished&&early.finished&&late.finished)
  for(const rival of sim.rivals){
    checkPose(path,rival)
    assert(rival.wheels.every(wheel=>wheel.spin<0&&Math.abs(wheel.spin)<3&&wheel.load>0))
  }
  assert(early.finishTime<sim.clock&&sim.clock<late.finishTime)
  assert.equal(sim.racePosition,2)
  near(sim.clock,300+dt*(line-station)/(sim.progress-station))
  near(sim.clock-210,sim.last)
  const frozen=sim.clock
  sim.tick(dt,{throttle:1})
  near(sim.clock,frozen)
}
for(const frequency of [60,120,240])sameFrameFinish(frequency)
console.log('Same-frame finish ordering and timer freeze passed at 60, 120 and 240 Hz')

function turningRival(car,sign){
  const path=straight(),curve=sign/50,dt=1/120
  for(const point of path.points)point.curve=curve
  const sim=new Drive(path,car,{race:true})
  sim.rivals.length=2
  sim.traffic=[...sim.rivals,sim.player]
  const [inside,outside]=sim.rivals
  sim.clock=1
  Object.assign(inside,{distance:90,speed:13,side:sign*2,target:sign*2,plan:4,pace:0.9})
  Object.assign(outside,{distance:90,speed:13,side:-sign*2,target:-sign*2,plan:4,pace:0.9})
  sim.updateOpponents(dt)
  assert(inside.distance>outside.distance)
  for(const rival of sim.rivals){
    const travelled=(rival.distance-90)*(1-curve*rival.side)
    near(travelled,rival.speed*dt)
    const inner=sign>0?1:0,outer=1-inner
    const wheels=rival.wheels
    const innerTurn=wheels[inner].steer-wheels[inner].staticToe
    const outerTurn=wheels[outer].steer-wheels[outer].staticToe
    assert(innerTurn*sign>outerTurn*sign&&outerTurn*sign>0)
    for(const axle of [0,2]){
      const insideWheel=wheels[inner+axle],outsideWheel=wheels[outer+axle]
      assert(insideWheel.load<outsideWheel.load&&insideWheel.load>0)
      assert(outsideWheel.hubSpeed>insideWheel.hubSpeed&&insideWheel.hubSpeed>0)
      if(sim.setup.axleDiff&&(axle||sim.setup.axleDiff.front)){
        assert(insideWheel.slipRatio>outsideWheel.slipRatio)
        assert(outsideWheel.spin/(1+outsideWheel.slipRatio)<insideWheel.spin/(1+insideWheel.slipRatio))
      }else assert(outsideWheel.spin<insideWheel.spin&&insideWheel.spin<0)
    }
    for(const wheel of wheels){
      near(wheel.rimSpeed,wheel.hubSpeed*(1+wheel.slipRatio))
      near(-wheel.spin*wheel.radius,wheel.rimSpeed*dt)
    }
    near((wheels[2].hubSpeed+wheels[3].hubSpeed)*dt/2,travelled)
    near(wheels.reduce((sum,wheel)=>sum+wheel.load,0),car.mass*rival.normal)
  }
}
for(const car of cars)for(const sign of [-1,1])turningRival(car,sign)
console.log(`${cars.length} cars passed inside and outside corner distance, Ackermann steering, wheel rotation and weight transfer`)

for(const car of cars)for(const frequency of [60,120,240])for(const speed of [8,Math.min(56,car.limit*0.96/3.6)]){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(110)
  Object.assign(rival,{distance:55,speed,side:0,target:0,plan:3})
  sim.updateOpponents(1/frequency)
  assert(rival.tractionForce>0)
  near(rival.wheels.reduce((sum,wheel)=>sum+wheel.forceLong,0),rival.tractionForce)
  for(const wheel of rival.wheels){
    if(rival.energy)near(wheel.forceLong,wheel.shaftForce)
    else if(car.drive==='RWD'?wheel.front:car.drive==='FWD'&&!wheel.front)near(wheel.forceLong,0)
    if(wheel.forceLong>0)assert(wheel.slipRatio>0&&wheel.rimSpeed>wheel.hubSpeed)
    else {near(wheel.slipRatio,0);near(wheel.rimSpeed,wheel.hubSpeed)}
  }
}
console.log(`${cars.length*6} driven and free-rolling axle tests passed at 8 and up to 56 m/s`)

for(const car of cars)for(const frequency of [60,120,240])for(const wet of [false,true]){
  const sim=new Drive(runway,car,{race:true,wet})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(110)
  Object.assign(rival,{distance:65,speed:6,side:0,target:0,plan:3,pace:1.4})
  sim.updateOpponents(1/frequency)
  for(const first of [0,2]){
    const left=rival.wheels[first],right=rival.wheels[first+1]
    const grip=first?rival.rearGrip:rival.frontGrip
    const limit=(left.load+right.load)*car.grip*grip*sim.setup.longitudinalGrip
    const force=left.forceLong+right.forceLong
    assert(force<=limit+1e-6,`${car.name} ${first} exceeded driven axle limit by ${force-limit} N`)
    if(car.drive==='FWD'&&!first){
      assert(left.load+right.load<car.mass*sim.setup.frontShare*rival.normal)
      near(force,Math.min(limit,rival.engineForce??Infinity))
      if(sim.setup.rivalEngine){
        Object.assign(rival,{speed:6,boost:1,rev:0.528})
        sim.updateOpponents(1/frequency)
        const saturated=(left.load+right.load)*car.grip*rival.frontGrip*sim.setup.longitudinalGrip
        if(!sim.setup.variator)assert(rival.engineForce>saturated)
        near(left.forceLong+right.forceLong,Math.min(saturated,rival.engineForce))
      }
    }
  }
}
console.log(`${cars.length*6} dry and wet launches respected driven axle load transfer at 60, 120 and 240 Hz`)

for(const car of cars)for(const wet of [false,true])for(const lowSide of [-1,1]){
  const path=straight()
  path.rubber=(index,across)=>across*lowSide>0?0.36:1
  const sim=new Drive(path,car,{race:true,wet})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(110)
  Object.assign(rival,{distance:80,speed:6,side:0,target:0,plan:3,pace:1.4})
  sim.updateOpponents(1/120)
  assert(rival.tractionForce>0)
  near(rival.wheels.reduce((sum,wheel)=>sum+wheel.forceLong,0),rival.tractionForce)
  for(const first of [0,2]){
    const low=rival.wheels[first+Number(lowSide>0)],high=rival.wheels[first+Number(lowSide<0)]
    if(!high.forceLong){near(low.forceLong,0);continue}
    assert(low.forceLong<high.forceLong)
    const {energy}=rival
    const independent=energy?.type==='EV'&&(energy.motors===4||first===2&&energy.motors===3)
    const limit=independent?energy.peak*(first?1-energy.frontShare:energy.frontShare)*0.956/(2*energy.baseSpeed):Infinity
    assert(high.forceLong<=limit+1e-7)
    if(sim.setup.axleDiff){
      const {front,rear,preload}=sim.setup.axleDiff
      const share=0.5+(first?rear:front)*0.5*preload*(low.capacity-high.capacity)/(low.capacity+high.capacity)
      const demand=high.forceLong/(1-share)
      near(low.forceLong,Math.min(demand*share,low.capacity*sim.setup.longitudinalGrip))
      if(high.forceLong>=high.capacity*sim.setup.longitudinalGrip-1e-6){
        near(low.slipRatio,0.091)
        near(high.slipRatio,0.091)
      }else assert(low.slipRatio>high.slipRatio)
      assert(high.forceLong<=high.capacity*sim.setup.longitudinalGrip+1e-6)
    }else if(high.forceLong>=limit-1e-7){
      near(high.forceLong,limit)
      assert(low.slipRatio>=high.slipRatio-1e-7)
    }else{
      near(low.forceLong/low.capacity,high.forceLong/high.capacity)
      near(low.slipRatio,high.slipRatio)
    }
    assert(low.forceLong<=low.capacity*sim.setup.longitudinalGrip+1e-6)
  }
}
console.log(`${cars.length*4} left and right low-grip launches distributed torque within contact patch limits`)

for(const car of cars)for(const wet of [false,true])for(const lowSide of [-1,1]){
  const path=straight()
  path.rubber=(index,across)=>across*lowSide>0?0.29:1
  const sim=new Drive(path,car,{race:true,wet})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(0)
  Object.assign(rival,{distance:80,speed:24,side:0,target:0,plan:3})
  sim.updateOpponents(1/120)
  assert(rival.braking)
  near(rival.wheels.reduce((sum,wheel)=>sum-wheel.forceLong,0),rival.brakeForce)
  for(const first of [0,2]){
    const low=rival.wheels[first+Number(lowSide>0)],high=rival.wheels[first+Number(lowSide<0)]
    assert(low.forceLong>high.forceLong&&low.forceLong<0)
    near(low.forceLong/low.capacity,high.forceLong/high.capacity)
    for(const wheel of [low,high]){
      const recovered=rival.energy?wheel.recoveryForce*wheel.signedSpeed:0
      near(wheel.brakeHeat+wheel.brakeSlipPower+wheel.engineBrakePower+recovered,-wheel.forceLong*rival.travelSpeed)
    }
  }
}
console.log(`${cars.length*4} split-grip stops balanced friction, slip and recovered energy per wheel`)

for(const car of cars)for(const wet of [false,true])for(const sign of [-1,1])for(const brake of [false,true]){
  const path=straight()
  for(const point of path.points)point.curve=sign/115
  path.rubber=(index,across)=>across*sign>0?0.56:1
  const sim=new Drive(path,car,{race:true,wet})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(brake?0:100)
  Object.assign(rival,{distance:80,speed:17,side:0,target:0,plan:3})
  sim.updateOpponents(1/120)
  assert.equal(rival.braking,brake)
  let force=0,reserve=0
  for(const wheel of rival.wheels){
    const longitudinal=wheel.forceLong/(wheel.capacity*sim.setup.longitudinalGrip)
    const lateral=wheel.forceLat/(wheel.capacity*sim.setup.lateralGrip)
    assert(longitudinal**2+lateral**2<=1+1e-7,`${car.name} outside friction ellipse`)
    assert(wheel.forceLat*sign>=0)
    force+=wheel.forceLat;reserve+=wheel.lateralCapacity
  }
  near(force*sign,Math.min(reserve,car.mass*rival.lateral*sign))
}
console.log(`${cars.length*8} split-grip corner exits and trail braking runs respected per-wheel friction ellipses`)

function toeScrub(car,corner,wet,damage){
  const sim=new Drive(runway,car,{race:true,wet,damage})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(100)
  Object.assign(rival,{distance:60,speed:38,side:0,target:0,plan:5})
  rival.damage.corners=[0,0,0,0];rival.damage.corners[corner]=0.42
  sim.updateOpponents(1/120)
  const affected=rival.wheels[corner],other=rival.wheels[corner^1]
  const baseline=car.id===46?Math.PI/3600:0
  for(const wheel of rival.wheels){
    near(wheel.staticToe,-wheel.side*baseline)
    near(wheel.steer,wheel.staticToe+wheel.toeDamage)
  }
  if(baseline)assert(other.scrubDrag>0)
  else near(other.scrubDrag,0)
  near(affected.pressureLoss,0)
  if(damage){
    assert(affected.scrubDrag>other.scrubDrag&&affected.tyreHeat>other.tyreHeat)
    assert(affected.wear>other.wear)
  }else near(affected.scrubDrag,other.scrubDrag)
  return rival
}
for(const car of cars)for(const corner of [0,1,2,3])for(const wet of [false,true]){
  const active=toeScrub(car,corner,wet,true),clear=toeScrub(car,corner,wet,false)
  assert(active.rolling>clear.rolling&&active.speed<clear.speed)
}
console.log(`${cars.length*8} wet and dry isolated corner toe changes increased drag, wear and heat on the affected rival wheel`)

function aerodynamicDamage(car,speed,damage){
  const sim=new Drive(runway,car,{race:true,damage})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.traffic=[rival,sim.player]
  sim.clock=1;sim.started=true;sim.speed=speed
  Object.assign(rival,{distance:110,speed,side:0,target:0,plan:4,braking:true})
  for(const driver of [sim,rival]){
    near(driver.airDamageDrag,0)
    Object.assign(driver.damage,{front:0.7,rear:0.3,total:0.5})
  }
  sim.tick(1/120,{drs:false,brake:0.1})
  const expected=damage?0.612*sim.setup.dragArea*speed*speed*0.237:0
  near(sim.airDamageDrag,expected*(1-(sim.setup.active?.[0]??0)*sim.trim))
  near(rival.airDamageDrag,expected*(1-(sim.setup.active?.[0]??0)*rival.trim))
  near(sim.frontAero,rival.frontAero)
  near(sim.downforce,rival.downforce)
  const predictedRolling=rival.rolling*rival.normal*car.mass*Math.tanh(speed*2.1)
  const actualRolling=rival.wheels.reduce((sum,wheel)=>sum+wheel.rollingForce+wheel.scrubForce,0)
  const predictedForce=rival.acceleration*car.mass+actualRolling-predictedRolling
  const front=sim.setup.frontShare*car.mass*9.81+rival.frontAero-predictedForce*sim.setup.cg/car.base
  near(rival.wheels[0].load+rival.wheels[1].load,front)
  near(rival.wheels.reduce((sum,wheel)=>sum+wheel.load,0),car.mass*9.81+rival.downforce)
  sim.reset()
  near(sim.airDamageDrag,0)
  near(sim.frontAero,0);near(sim.downforce,0)
}
for(const car of cars)for(const speed of [0,20,40])for(const damage of [false,true])aerodynamicDamage(car,speed,damage)
console.log(`${cars.length} cars passed player and rival axle downforce, damage drag, reset and disabled damage`)

for(const frequency of [60,120,240])for(const wet of [false,true]){
  const sim=new Drive(runway,cars[33],{race:true,wet})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  Object.assign(rival,{distance:80,speed:52,side:0,target:0,plan:5})
  const run=target=>{
    sim.limits.fill(target)
    for(let frame=0;frame<frequency/3;frame++)sim.updateOpponents(1/frequency)
  }
  run(95)
  near(rival.trim,wet?0:1);near(rival.airbrake,0)
  run(0)
  near(rival.trim,0);near(rival.airbrake,1)
  rival.speed=15
  run(0)
  near(rival.trim,0);near(rival.airbrake,0)
}
console.log('GT3 RS rival active wing, wet lockout, airbrake deployment and low-speed retraction passed at 60, 120 and 240 Hz')

const activeRoadCars=[23,24,25,27,28,29,32,47]
for(const id of activeRoadCars)for(const frequency of [60,120,240]){
  const sim=new Drive(runway,cars[id],{race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  Object.assign(rival,{distance:80,speed:id===25?90:57,side:0,target:0,plan:5})
  sim.limits.fill(id===25?140:90)
  for(let frame=0;frame<frequency/2;frame++)sim.updateOpponents(1/frequency)
  near(rival.trim,1);near(rival.airbrake,0)
  sim.limits.fill(0)
  for(let frame=0;frame<frequency/6;frame++)sim.updateOpponents(1/frequency)
  near(rival.trim,0);near(rival.airbrake,id===25?1:0)
}
console.log(`${activeRoadCars.length} speed-dependent active aero rivals passed acceleration and braking at 60, 120 and 240 Hz`)

function brakingRival(car,temperature,gradeChange=0,wear=0,enabled=true,wet=false,full=false){
  const path=straight()
  for(const [index,point] of path.points.entries())point.grade=(index*path.step-90)*gradeChange
  const sim=new Drive(path,car,{race:true,wear:enabled,wet})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.traffic=[rival,sim.player]
  sim.clock=1
  sim.limits.fill(8)
  Object.assign(rival,{distance:90,speed:38,side:0,target:0,plan:4})
  if(full)rival.energy.soc=1
  for(const wheel of rival.wheels)Object.assign(wheel,{brakeTemp:temperature[wheel.corner]??temperature,wear})
  sim.updateOpponents(1/120)
  assert(rival.braking&&rival.wheels.every(wheel=>wheel.brakeHeat>=0))
  const losses=rival.wheels.reduce((sum,wheel)=>sum+wheel.brakeHeat+wheel.brakeSlipPower+wheel.engineBrakePower,0)
  const mechanical=rival.energy?rival.wheels.reduce((sum,wheel)=>sum+wheel.recoveryForce*wheel.signedSpeed,0):0
  near(losses+mechanical,(38+rival.speed)*0.5*rival.brakeForce)
  near(rival.wheels.reduce((sum,wheel)=>sum+wheel.forceLong,0),-rival.brakeForce)
  for(const wheel of rival.wheels){
    const recovered=rival.energy?wheel.recoveryForce*wheel.signedSpeed:0
    assert(wheel.brakeSlipPower>0)
    near(wheel.brakeSlipPower,wheel.forceLong*rival.travelSpeed*wheel.slipRatio)
    near(wheel.brakeHeat+wheel.brakeSlipPower+wheel.engineBrakePower+recovered,-wheel.forceLong*rival.travelSpeed)
  }
  if(rival.energy){
    near(rival.energy.regenKW*1000,mechanical*(rival.energy.type==='ERS'?0.88:0.81))
    assert(full?mechanical===0:mechanical>0)
    if(rival.energy.type==='ERS'&&!rival.energy.road){
      for(const wheel of rival.wheels)if(wheel.front!==rival.energy.frontMotor)near(wheel.recoveryForce,0)
    }
    if(!full)assert(sim.energy.soc<rival.energy.soc)
  }
  return rival
}
for(const car of cars){
  const ready=[1,2,4].includes(car.id)?400:[6,7,8,9].includes(car.id)?300:80
  const hotTemperature=ready===400?1180:1080
  const fresh=brakingRival(car,ready),hot=brakingRival(car,hotTemperature)
  if(ready>80){
    const cold=brakingRival(car,80)
    assert(cold.speed>fresh.speed&&cold.speed<hot.speed)
    assert(cold.brakeEfficiency<fresh.brakeEfficiency&&cold.brakeEfficiency>hot.brakeEfficiency)
  }
  for(let corner=0;corner<4;corner++){
    const temperatures=Array(4).fill(ready)
    temperatures[corner]=hotTemperature
    const faded=brakingRival(car,temperatures)
    const wheel=faded.wheels[corner],opposite=faded.wheels[corner^1]
    assert(faded.speed>fresh.speed&&faded.speed<hot.speed)
    near(wheel.forceLong/wheel.load,opposite.forceLong/opposite.load*wheel.brakeEfficiency)
    assert(wheel.forceLong/wheel.load>opposite.forceLong/opposite.load)
  }
  if(fresh.energy){
    const full=brakingRival(car,ready,0,0,true,false,true)
    near(full.speed,fresh.speed)
    assert(full.wheels.some((wheel,index)=>wheel.brakeTemp>fresh.wheels[index].brakeTemp))
    assert(full.wheels.some((wheel,index)=>wheel.brakeDust>fresh.wheels[index].brakeDust))
  }
  const crest=brakingRival(car,ready,-0.002),dip=brakingRival(car,ready,0.002)
  assert(hot.speed>fresh.speed&&fresh.wheels.some(wheel=>wheel.brakeTemp>ready))
  near(dip.normal-crest.normal,0.004*38**2)
  assert(fresh.wheels.every(wheel=>wheel.wear>0&&wheel.tyreHeat>0&&Number.isFinite(wheel.temperature)))
  const worn=brakingRival(car,ready,0,1),disabled=brakingRival(car,ready,0,1,false)
  assert(worn.speed>fresh.speed)
  near(disabled.speed,fresh.speed)
  assert(disabled.wheels.every(wheel=>wheel.wear===1))
  const wet=brakingRival(car,ready,0,0,true,true),bald=brakingRival(car,ready,0,1,true,true)
  assert(bald.speed>wet.speed&&wet.speed>fresh.speed)
}

console.log(`${cars.length*4} single-corner brake fade tests balanced friction and regenerative power`)

function rivalWater(wet,speed){
  const path=straight(),sim=new Drive(path,cars[33],{race:true,wet})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.traffic=[rival,sim.player]
  sim.clock=1
  let peak=0
  for(let distance=30;distance<330;distance++){
    Object.assign(rival,{distance,speed,side:0,target:0,plan:4})
    // Water lift is transient (dynamics-contact.js advanceWaterLift): a
    // zero-length poll holds it, so let each contact patch travel a tick.
    sim.updateOpponents(1/120)
    peak=Math.max(peak,rival.hydro)
    assert(rival.wheels.every(wheel=>wet?wheel.water>0:wheel.water===0))
  }
  return peak
}
let electricRivals=0
for(const car of cars){
  const sim=new Drive(runway,car,{race:true})
  if(!sim.energy)continue
  const rival=sim.rivals[0],energy=rival.energy
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  const initial=energy.soc
  const launchSpeed=energy.frontMotor?65:28
  const launch=driver=>{
    const opponent=driver.rivals[0]
    driver.rivals.length=1;driver.traffic=[opponent,driver.player];driver.clock=1
    const gear=driver.setup.gears.findIndex(ratio=>launchSpeed*3.6<car.limit*ratio*0.973)+1
    Object.assign(opponent,{distance:50,speed:launchSpeed,side:0,target:0,plan:5,gear})
    driver.limits.fill(90)
    driver.updateOpponents(1/120)
  }
  launch(sim)
  assert(energy.driveKW>0&&energy.soc<initial)
  near(sim.energy.soc,initial)
  const depleted=new Drive(runway,car,{race:true}),empty=depleted.rivals[0]
  empty.energy.soc=0
  launch(depleted)
  near(empty.energy.driveKW,0)
  assert(empty.acceleration<=rival.acceleration+1e-6,car.name)
  if(energy.type==='EV')assert(empty.acceleration<0)
  else assert(empty.acceleration>0)
  energy.soc=initial
  sim.limits.fill(0)
  rival.speed=0.9
  sim.updateOpponents(1/120)
  near(energy.regenKW,0)
  if(Number.isFinite(energy.lapRegenLimit)){
    energy.lapUsed=energy.lapUseLimit
    sim.limits.fill(90)
    rival.speed=40
    sim.updateOpponents(1/120)
    assert(rival.acceleration>0)
    near(energy.driveKW,0)
    sim.limits.fill(0)
    energy.lapRecovered=energy.lapRegenLimit
    rival.speed=26
    sim.updateOpponents(1/120)
    near(energy.regenKW,0)
    sim.progress=120
    rival.distance=runway.track.length-0.03
    sim.updateOpponents(1/120)
    near(energy.lapRecovered,0)
    near(energy.lapUsed,0)
    sim.updateOpponents(1/120)
    assert(energy.regenKW>0&&energy.lapRecovered>0)
  }
  electricRivals++
}
console.log(`${electricRivals} electrified rivals passed independent energy use, full and low-speed recovery cutoff and ERS lap limits`)

for(const car of cars.slice(6,11))for(const frequency of [60,120,240]){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0],energy=rival.energy
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(110)
  const [threshold,split]=sim.setup.prototypeAxle??[120,0]
  for(const step of [-1,0,6,12])for(const charge of [0.78,0]){
    const speed=(threshold+step)/3.6
    Object.assign(rival,{distance:50,speed,side:0,target:0,plan:5})
    energy.soc=charge
    sim.updateOpponents(1/frequency)
    const target=step<=0||!charge?0:step===6?split/2:split
    const requested=rival.engineForce*speed/rival.pace
    near(energy.frontSplit,Math.min(target,energy.motorBudget/requested))
    const front=rival.wheels[0].shaftPower+rival.wheels[1].shaftPower
    const rear=rival.wheels[2].shaftPower+rival.wheels[3].shaftPower
    near(energy.driveKW*1000*0.947*0.93,energy.frontMotor?front:rear*energy.share)
    if(!charge||energy.frontMotor&&step<=0)near(energy.driveKW,0)
    else assert(energy.driveKW>0)
  }
}
console.log('Prototype rivals passed front motor coupling, combustion fallback and motor draw at 60, 120 and 240 Hz')

let hybridChecks=0
for(const car of cars)for(const frequency of [60,120,240])for(const reserve of [8,2e6]){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0],energy=rival.energy
  if(energy?.type!=='ERS')continue
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(110)
  Object.assign(rival,{distance:90,speed:Math.min(62,car.limit*0.81/3.6),side:0,target:0,plan:4})
  if(Number.isFinite(energy.lapUseLimit))energy.lapUsed=energy.lapUseLimit-reserve
  else energy.soc=Math.min(1,reserve/energy.capacity)
  const initial=energy.soc*energy.capacity,used=energy.lapUsed
  sim.updateOpponents(1/frequency)
  let motor=0,slip=0
  for(const wheel of rival.wheels){
    const split=energy.road?.shared?energy.share:wheel.front?Number(!!energy.road||energy.frontMotor):energy.frontMotor?0:energy.share
    motor+=wheel.shaftPower*split
    slip+=wheel.shaftForce*wheel.slipRatio*rival.travelSpeed*split
  }
  assert(slip>0&&motor>slip&&motor<=energy.motorBudget+1e-6,car.name)
  near(energy.driveKW*1000,motor/(0.947*0.93))
  near(initial-energy.soc*energy.capacity,energy.driveKW*1000/frequency)
  near(energy.lapUsed-used,energy.driveKW*1000/frequency)
  hybridChecks++
}
console.log(`${hybridChecks} hybrid rivals balanced slip, motor power, battery and lap budgets`)

for(const car of cars.filter(car=>!car.cyl))for(const frequency of [60,120,240]){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0],energy=rival.energy
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(0)
  Object.assign(rival,{distance:50,speed:28,side:12,sideSpeed:6,target:0,plan:5})
  sim.updateOpponents(1/frequency)
  const freeSpeed=28+rival.acceleration/frequency
  assert(rival.speed<freeSpeed&&rival.brakeForce>0&&rival.damage.contact.wall)
  assert(Math.abs(rival.yawRate)<1)
  const friction=rival.wheels.reduce((sum,wheel)=>sum+wheel.brakeHeat+wheel.brakeSlipPower,0)
  near(friction+energy.regenKW*1000/0.81,rival.brakeForce*(28+freeSpeed)/2)
}
console.log('EV rivals kept wall impact losses separate from friction and regenerative braking')

for(const car of cars.filter(car=>!car.cyl))for(const frequency of [60,120,240])for(const speed of [0,29,61]){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0],energy=rival.energy
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(110)
  for(const joules of [10,1e6]){
    Object.assign(rival,{distance:50,speed,side:0,target:0,plan:5})
    energy.soc=joules/energy.capacity
    sim.updateOpponents(1/frequency)
    const work=rival.tractionForce*(rival.speed+speed)/(2*frequency)
    const demand=energy.driveKW*1000/frequency
    const slip=rival.wheels.reduce((total,wheel)=>total+wheel.shaftForce*wheel.slipRatio*rival.travelSpeed,0)/frequency
    assert(slip>0&&demand>work/0.905)
    near(demand,(work+slip)/0.905)
    assert(demand*0.905*frequency<=energy.motorBudget+1e-6)
    near(energy.soc*energy.capacity,joules-demand)
    assert(energy.soc>=0&&energy.soc<=1)
  }
}
console.log('EV rivals passed standing launch and high-speed mechanical and slip energy balance with 10 J and 1 MJ remaining')
assert.equal(rivalWater(false,56),0)
assert.equal(rivalWater(true,12),0)
const hydro=rivalWater(true,56)
assert(hydro>0.05)
console.log(`${cars.length} cars passed rival brake fade and terrain loads, peak 4-wheel lift loss ${(100*hydro).toFixed(1)}% at 56 m/s`)

function curbRival(car,sign,frequency){
  const path=straight()
  for(const point of path.points)point.curve=sign*0.003
  const sim=new Drive(path,car,{race:true})
  sim.rivals.length=1
  const rival=sim.rivals[0]
  sim.traffic=[rival,sim.player]
  sim.clock=1
  const side=sign*(path.track.width-0.24)
  const wheel=sign>0?1:0
  Object.assign(rival,{distance:60,speed:18,side,target:side,plan:8})
  let peak=0,roll=0
  for(let frame=0;frame<frequency/3;frame++){
    sim.updateOpponents(1/frequency)
    peak=Math.max(peak,rival.wheels[wheel].bump)
    roll=Math.max(roll,rival.roll*sign)
    near(rival.wheels[1-wheel].bump,0)
    for(const tyre of rival.wheels)assert(tyre.load>=0&&Math.abs(tyre.compression)<=sim.setup.travel)
  }
  assert(peak>0.024&&roll>0.001&&roll<0.19,`${car.name} ${frequency} Hz curb travel ${peak}, roll ${roll}`)
  Object.assign(rival,{side:0,sideSpeed:0,speed:0,target:0})
  for(const point of path.points)point.curve=0
  sim.limits.fill(0)
  for(let frame=0;frame<frequency*2;frame++)sim.updateOpponents(1/frequency)
  assert(Math.abs(rival.roll)+Math.abs(rival.pitch)+Math.abs(rival.heave)<0.0001,car.name+' unsettled body')
  return {peak,roll}
}
for(const car of cars)for(const frequency of [60,120,240]){
  const left=curbRival(car,-1,frequency),right=curbRival(car,1,frequency)
  near(left.peak,right.peak);near(left.roll,right.roll)
}
console.log(`${cars.length} cars passed rival curb strike, roll symmetry and settling at 60, 120 and 240 Hz`)

let unloaded=0
for(const car of cars)for(const frequency of [60,120,240])for(const side of [-1,1]){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(0)
  Object.assign(rival,{distance:70,speed:31,side:0,target:0,plan:5})
  const lifted=rival.wheels[side<0?2:3]
  lifted.bump=0.14
  sim.updateOpponents(1/frequency)
  const demand=rival.brakeForce*rival.travelSpeed
  assert(demand>0)
  // Brake demand is split between axles by brake bias (brakes.js
  // brakeAxleDemand, brake-axle-check.mjs) and by capacity within an axle.
  const power=wheel=>wheel.brakeHeat+wheel.brakeSlipPower+wheel.engineBrakePower+(rival.energy?wheel.recoveryForce*wheel.signedSpeed:0)
  const axle=front=>rival.wheels.filter(wheel=>wheel.front===front)
  const axlePower=front=>axle(front).reduce((sum,wheel)=>sum+power(wheel),0)
  const axleCapacity=front=>axle(front).reduce((sum,wheel)=>sum+wheel.capacity,0)
  near(axlePower(true)+axlePower(false),demand)
  for(const wheel of rival.wheels){
    near(power(wheel),axlePower(wheel.front)*wheel.capacity/axleCapacity(wheel.front))
    if(!wheel.load){
      near(wheel.brakeSlipPower,0)
      near(wheel.rollingForce,0);near(wheel.scrubForce,0)
      near(wheel.tyreHeat,0);near(wheel.brakeDust,0)
      unloaded++
    }
  }
}
assert(unloaded>0)
console.log(`${unloaded} unloaded rival wheel samples carried no friction heat, dust or regenerative power`)

for(const car of cars)for(const frequency of [60,120,240])for(const brake of [false,true]){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(brake?0:100)
  Object.assign(rival,{distance:60,speed:19,side:0,target:0,plan:5})
  for(const wheel of rival.wheels){wheel.bump=0.27;wheel.rotationRate=24/wheel.rollingRadius}
  sim.updateOpponents(1/frequency)
  assert(rival.wheels.every(wheel=>wheel.load===0),car.name)
  for(const wheel of rival.wheels){
    const free=24*Math.exp(-0.12/frequency)
    if(brake)assert(wheel.rimSpeed<free&&wheel.brakeHeat>0)
    else near(wheel.rimSpeed,free)
    const torqueForce=(rival.brakeDemand??0)*wheel.staticLoad*wheel.brakeEfficiency/(9.81*car.mass)
    checkFreeWheel(wheel,24/wheel.rollingRadius,1/frequency,torqueForce)
    near(wheel.tyreHeat,0)
  }
  near(rival.brakeForce,0);near(rival.tractionForce,0)
  if(rival.energy){near(rival.energy.driveKW,0);near(rival.energy.regenKW,0)}
  assert(rival.speed<19&&rival.speed>18.9)
  const freeAcceleration=rival.acceleration
  for(let step=0;step<frequency/2;step++){
    const previous=rival.wheels[0].rimSpeed
    sim.updateOpponents(1/frequency)
    if(rival.wheels.every(wheel=>wheel.load===0)){
      near(rival.brakeForce,0);near(rival.tractionForce,0)
      assert(Math.abs(freeAcceleration-rival.acceleration)<0.03,car.name)
      assert.equal(rival.braking,brake)
      if(brake&&previous>0)assert(rival.wheels[0].brakeHeat>0)
      else near(rival.wheels[0].brakeHeat,0)
    }
  }
  assert(rival.wheels.every(wheel=>wheel.load>0),car.name)
  assert(brake?rival.brakeForce>0:rival.tractionForce>0,car.name)
}
console.log(`${cars.length*6} airborne rivals recovered tractive and braking force after landing`)

for(const car of cars)for(const frequency of [60,120,240])for(const speed of [0.25,16]){
  const sim=new Drive(runway,car,{race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(0)
  Object.assign(rival,{distance:70,speed,side:0,target:0,plan:5})
  rival.wheels[0].bump=0.18
  sim.updateOpponents(1/frequency)
  for(const wheel of rival.wheels){
    near(wheel.rollingForce,0.0134*wheel.load*Math.tanh(speed*2.1))
    if(car.id!==46)near(wheel.scrubForce,0)
    // Residual camber thrust can do work even on a straight with a lifted wheel.
    const lateralSlip=Math.abs(wheel.forceLat*Math.tan(wheel.slipAngle))
    near(wheel.tyreHeat,(wheel.brakeSlipPower+(wheel.scrubForce+lateralSlip)*rival.travelSpeed)*0.383+wheel.rollingForce*rival.travelSpeed*0.407)
  }
}
console.log(`${cars.length*6} low-speed and unloaded rolling losses matched tyre heat at each wheel`)

function gridLaps(){
  let peakStep=0,completed=0,peakRoll=0,peakPitch=0
  for(const [index,track] of tracks.entries()){
    const path=route(track)
    path.rubber=runningSurface(path).rubber
    for(const wet of [false,true]){
      const car=cars[(index*11+(wet?30:0))%cars.length]
      const sim=new Drive(path,car,{wet,race:true,stability:true})
      const previous=sim.rivals.map(()=>[0,0])
      for(let frame=0;frame<120*track.length/12;frame++){
        sim.clock+=1/120
        sim.updateOpponents(1/120)
        for(const [grid,rival] of sim.rivals.entries()){
          assert(Number.isFinite(rival.distance+rival.heading+rival.roll+rival.pitch+rival.heave),`${track.id} ${car.name} unstable body`)
          const baseDemand=Math.abs(rival.lateral-rival.laneAccel)
          assert(Math.abs(rival.lateral)<=Math.max(baseDemand,rival.capacity*0.88)+1e-6,`${track.id} ${car.name} changed lanes beyond grip reserve`)
          peakRoll=Math.max(peakRoll,Math.abs(rival.roll))
          peakPitch=Math.max(peakPitch,Math.abs(rival.pitch))
          for(let wheel=0;wheel<2;wheel++){
            const steer=rival.wheels[wheel].steer
            const change=Math.abs(steer-previous[grid][wheel])
            assert(change<0.04,`${track.id} ${car.name} at ${rival.distance} m, wheel ${wheel} steering jumped ${change} radians`)
            peakStep=Math.max(peakStep,change)
            previous[grid][wheel]=steer
          }
        }
        if(sim.rivals.every(rival=>rival.distance>=track.length))break
      }
      assert(sim.rivals.every(rival=>rival.distance>=track.length),`${track.id} ${car.name} stalled in ${wet?'wet':'dry'} conditions`)
      completed+=sim.rivals.length
    }
  }
  const degrees=value=>(value*180/Math.PI).toFixed(2)
  console.log(`${completed} dry and wet rival laps completed at 120 Hz, peak front wheel step ${degrees(peakStep)} degrees, peak roll ${degrees(peakRoll)}, pitch ${degrees(peakPitch)}`)
}
if(process.argv.includes('--grid-laps'))gridLaps()

function damagedStop(car,wet,flank,damage){
  const sim=new Drive(runway,car,{wet,stability:true,damage})
  sim.speed=100/3.6
  if(flank)sim.damage[flank]=sim.damage.total=0.7
  for(let frame=0;frame<1080&&sim.speed>0;frame++)sim.tick(1/120,{brake:1})
  assert.equal(sim.speed,0,`${car.name} ${flank} damage failed to stop`)
  assert(sim.valid&&!sim.impact&&sim.progress>0,`${car.name} ${flank} damage left the road`)
  return sim
}
let peakDrift=0
for(const car of cars)for(const wet of [false,true]){
  const left=damagedStop(car,wet,'left',true),right=damagedStop(car,wet,'right',true)
  const disabled=damagedStop(car,wet,'left',false),pristine=damagedStop(car,wet,null,true)
  near(left.progress,right.progress)
  near(left.x,-right.x);near(left.yaw,-right.yaw)
  near(disabled.x,pristine.x);near(disabled.progress,pristine.progress)
  assert(Math.abs(left.x)>0.001,`${car.name} unilateral damage did not affect tracking`)
  peakDrift=Math.max(peakDrift,Math.abs(left.x))
}
console.log(`${cars.length} cars stopped from 100 km/h with mirrored flank damage in dry and wet conditions, peak drift ${peakDrift.toFixed(2)} m`)

let punctureDrift=0
for(const car of cars)for(const wet of [false,true])for(const corner of [0,1,2,3]){
  const sim=new Drive(runway,car,{wet,stability:true})
  const wheel=sim.wheels[corner]
  sim.damage.corners=[0,0,0,0]
  sim.damage.corners[corner]=1
  wheel.lostCharge=0.8*wheel.pressureKPa/(wheel.gasTemp+273.15)
  sim.speed=100/3.6
  for(let frame=0;frame<1200&&sim.speed>0;frame++)sim.tick(1/120,{brake:1})
  assert.equal(sim.speed,0)
  assert(wheel.pressureLoss>0.75&&wheel.pressureLoss<=0.84)
  assert(sim.valid&&!sim.damage.contact&&Math.abs(sim.x)<4,`${car.name} corner ${corner} lost control under braking`)
  punctureDrift=Math.max(punctureDrift,Math.abs(sim.x))
}
console.log(`${cars.length*8} stops from 100 km/h with 80% single-tyre pressure loss, peak drift ${punctureDrift.toFixed(2)} m`)

function wallSweep(){
  let cases=0,largest=0
  for(const car of cars){
    const sim=new Drive(runway,car,{stability:true})
    for(const normal of [2,8,16,32])for(const tangential of [0,12,35,72]){
      let previous=0,baseline=0
      for(let degree=-180;degree<=180;degree++){
        const heading=degree*Math.PI/180
        const speed=normal*Math.sin(heading)+tangential*Math.cos(heading)
        const lat=normal*Math.cos(heading)-tangential*Math.sin(heading)
        sim.damage={front:0,left:0,right:0,rear:0,total:0}
        Object.assign(sim,{x:runway.track.width+5.49,yaw:heading,yawRate:0,speed,lat})
        const initial=energy(sim)
        sim.locate()
        assert(energy(sim)<=initial+1e-6,`${car.name} ${degree} degree wall impact gained kinetic energy`)
        if(degree===-180)baseline=sim.damage.total
        near(sim.damage.total,baseline)
        largest=Math.max(largest,Math.abs(sim.damage.front-previous))
        previous=sim.damage.front
        cases++
      }
    }
  }
  assert(largest<0.025)
  console.log(`${cases} wall impacts passed angular sweep, largest 1-degree change in nose damage ${(100*largest).toFixed(2)} percentage points`)
}
if(process.argv.includes('--wall-sweep'))wallSweep()
