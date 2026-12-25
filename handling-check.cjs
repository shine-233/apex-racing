const assert=require('node:assert/strict')
const checkFreeWheel=require('./wheel-spin-reference.cjs')
const {buildSync}=require('esbuild')
const bundle=buildSync({
  stdin:{contents:`export {cars,tracks} from './catalog.js';export {Drive,pedalDemand} from './drive.js';export {brakeCapacity} from './brakes.js';export {accountPower} from './energy.js';export {steeringLock,rearSteerRatio,frontTangent} from './steering.js';export {frontDrive} from './transmission.js';export {drsActivations,drsAllowed,straightLineTrim} from './aero.js';export {steerWheels,bodyMotion,footprint,contactPatch,roadProfile,groundGrip,rollingResistance,tyreCondition,tyreWork,heat,kerbZones,flatDrop,wetGrip,previewHydro,recordWaterTrail,powertrain,suspension,antiRoll} from './tyres.js'`,resolveDir:__dirname},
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
const venueElevations={
  MX:2238,ZA:1532,BR:779,AT:679,ES2:676,US3:632,DE:619,DE2:618,US5:481,BE:417,
  AU:3,BH:10,CN:3,ES:121,MC:11,CA:8,FR2:426,GB:152,DE3:102,HU:236,IT:187,SG:5,RU:2,JP:37,US:157,AE:5,IT2:40,PT:102,
  IT3:260,MY:36,TR:133,NL:6,FR3:218,PT2:130,BR2:4,SA:3,US2:2,QA:12,AZ:-22,US4:225,US6:225,AR:12,US7:8,US8:223,US9:231,FR:54
}
const localPressure=id=>101.325*(1-0.0065*(venueElevations[id]??0)/288.15)**5.25588

if(process.argv.includes('--altitude')){
  const baseline={...path,track:{...track,id:'A01'}}
  let samples=0,drives=0,hybrids=0,transients=0,cooling=0,pressures=0,batteries=0
  const naturallyAspirated=[0,5,11,12,13,14,15,16,19,21,22,23,28,29,31,33,34,35,38,39,58,59,60,61]
  assert.deepEqual(tracks.filter(venue=>venueElevations[venue.id]===undefined).map(venue=>venue.id),['A01','A02','A03'])
  for(const [id,elevation] of Object.entries(venueElevations)){
    assert(tracks.some(venue=>venue.id===id))
    const mountain={...path,track:{...track,id}}
    const density=(1-0.0065*elevation/288.15)**4.25588
    const ambientKPa=localPressure(id)
    for(const car of cars){
      const base=new Drive(baseline,car,{race:true}),altitude=new Drive(mountain,car,{race:true})
      const aspiration=!car.cyl?'electric':naturallyAspirated.includes(car.id)?'natural':car.id===46?'supercharged':'turbo'
      assert.equal(altitude.setup.aspiration,aspiration,car.name)
      for(const wet of [false,true]){
        const sim=wet?new Drive(mountain,car,{race:true,wet}):altitude
        for(const driver of [sim,sim.rivals[0]])for(const original of driver.wheels){
          const wheel={...original,rollingSpeed:0,brakeHeat:0,tyreHeat:0}
          const {gasTemp,pressureKPa,atmosphereKPa}=wheel
          assert(Math.abs(atmosphereKPa-ambientKPa)<1e-6)
          assert(Math.abs(pressureKPa-wheel.startPressureKPa)<1e-8)
          if([39,58].includes(car.id)){
            const reference={39:[29,29],58:[33,32]}[car.id][wheel.front?0:1]
            assert(Math.abs(wheel.charge*(driver.setup.roadTemperature+273.15)-atmosphereKPa-reference*6.894757293)<1e-8)
          }
          if([33,60,61].includes(car.id))assert(Math.abs(wheel.hotPressureKPa-250)<1e-8)
          if(id==='MX'&&!wet&&[1,2,4].includes(car.id)){
            const startPsi={1:[23.5,20.5],2:[23,21],4:[23.5,21]}[car.id]
            assert(Math.abs(pressureKPa-startPsi[wheel.front?0:1]*6.894757293)<1e-8)
          }
          wheel.gasTemp+=20
          heat(driver,0,wheel)
          const expected=(pressureKPa+atmosphereKPa)*(wheel.gasTemp+273.15)/(gasTemp+273.15)-atmosphereKPa
          assert(Math.abs(wheel.pressureKPa-expected)<1e-8)
          wheel.leakRate=0.045
          heat(driver,1,wheel)
          assert(Math.abs(wheel.pressureLoss-0.84*(1-Math.exp(-0.045)))<1e-9)
          assert(Math.abs(wheel.pressureKPa+atmosphereKPa-(wheel.charge-wheel.lostCharge)*(wheel.gasTemp+273.15))<1e-8)
          pressures++
        }
      }
      for(const [sea,high] of [[base,altitude],[base.rivals[0],altitude.rivals[0]]]){
        const demand=(driver,gear,rev,soc,temperature,boost=1,frequency=120)=>{
          const speed=car.limit*driver.setup.gears[gear-1]*rev/3.6
          Object.assign(driver,{speed,gear,rev,shift:0,boost,turbine:boost,manualHold:1,cvtRatio:driver.setup.variator?.low})
          if(driver.energy)Object.assign(driver.energy,{soc,temperature,attack:0,launch:0,cooldown:0})
          return powertrain(driver,1/frequency,1,false)
        }
        for(const [index,ratio] of sea.setup.gears.entries())for(const rev of [0.55,0.84,0.96]){
          if(ratio*rev>=0.99)continue
          const gear=index+1,soc=car.cyl?0:0.8
          const baselineForce=demand(sea,gear,rev,soc,35),highForce=demand(high,gear,rev,soc,35)
          const offBoost=1-(sea.setup.turbo?.[1]??0)
          const expected=!car.cyl?1:!sea.setup.turbo?density:(high.boost+(1-high.boost)*offBoost*density)/(sea.boost+(1-sea.boost)*offBoost)
          assert(baselineForce>0,car.name)
          assert(Math.abs(highForce-baselineForce*expected)<1e-6,`${id} ${car.name} ${gear} ${rev}`)
          drives++
          if(sea.energy?.type!=='ERS')continue
          for(const [charge,temperature] of [[0.02,35],[0.95,35],[0.95,79]]){
            const seaOutput=demand(sea,gear,rev,charge,temperature)
            const output=demand(high,gear,rev,charge,temperature)
            const {energy}=high
            const peak=energy.road?.enginePeak??energy.enginePeak
            if(peak)assert(highForce*high.speed<=peak*expected*high.setup.efficiency+1e-6)
            assert(output>=highForce-1e-6)
            assert((output-highForce)*high.speed<=energy.motorBudget+1e-6)
            if(energy.road){
              const motor=(output-highForce)*high.speed/0.947
              const limit=energy.road.gearLimits?.[index]??energy.road.combined??Infinity
              assert(motor+highForce*high.speed/high.setup.efficiency<=limit+1e-6)
              assert((output-highForce-seaOutput+baselineForce)*Math.sign(elevation)>=-1e-6)
              if(!energy.road.combined)assert(Math.abs(output-highForce-seaOutput+baselineForce)<1e-6)
            }else assert(Math.abs(output-seaOutput)<1e-6)
            hybrids++
          }
        }
        if(aspiration==='turbo')for(const frequency of [60,120,240]){
          const steady=demand(sea,1,0.84,0,35)
          let seaForce=demand(sea,1,0.84,0,35,0,frequency)
          let highForce=demand(high,1,0.84,0,35,0,frequency)
          for(let frame=1;frame<frequency/4;frame++){
            seaForce=powertrain(sea,1/frequency,1,false)
            highForce=powertrain(high,1/frequency,1,false)
          }
          assert(high.boost>0&&(sea.boost-high.boost)*elevation>0&&(seaForce-highForce)*elevation>0,car.name)
          if(!high.energy){
            const share=high.setup.turbo[1]
            assert(Math.abs(highForce/steady-(high.boost+density*(1-share)*(1-high.boost)))<1e-8)
          }
          transients++
        }
        if(high.energy)for(const temperature of [35,42,65]){
          const battery=(driver,speed)=>{
            const energy={...driver.energy,temperature,soc:0.5,motorTorque:driver.energy.motorTorque.slice()}
            const wheels=driver.wheels.map(wheel=>({...wheel,shaftForce:0,shaftPower:0,brakeHeat:0,recoverable:0,signedSpeed:speed}))
            accountPower({car,energy,wheels,setup:driver.setup,gear:1,speed},1)
            assert.equal(energy.soc,0.5)
            assert.equal(energy.regenKW,0)
            assert.equal(energy.driveKW,0)
            return energy.temperature
          }
          const stationary=battery(sea,0),airflow=stationary-battery(sea,45)
          assert.equal(stationary,battery(high,0))
          assert(airflow>0&&Math.abs(stationary-battery(high,45)-airflow*density)<1e-10)
          batteries++
        }
        for(const index of [0,2]){
          const cool=(driver,rollingSpeed)=>{
            const wheel={...driver.wheels[index],rollingSpeed,rimSpeed:0,brakeTemp:420,brakeHeat:0,tyreHeat:0}
            heat({setup:driver.setup,settings:driver.settings,speed:rollingSpeed},1/120,wheel)
            return wheel
          }
          const still=cool(sea,0),moving=cool(sea,45),highStill=cool(high,0),highMoving=cool(high,45)
          assert.equal(still.temperature,highStill.temperature)
          assert.equal(still.brakeTemp,highStill.brakeTemp)
          const tyreLoss=still.temperature-moving.temperature
          const brakeLoss=thermalChange(sea.setup.brakes,moving.brakeTemp,still.brakeTemp)
          const mountainLoss=thermalChange(high.setup.brakes,highMoving.brakeTemp,highStill.brakeTemp)
          assert(tyreLoss>0&&Math.abs(still.temperature-highMoving.temperature-tyreLoss*density)<1e-9)
          const duct=testDuctScale(car.id,id)
          assert(brakeLoss>0&&Math.abs(mountainLoss-brakeLoss*density*duct)<1e-9)
          cooling++
        }
      }
    }
  }
  for(const id of Object.keys(venueElevations))for(const car of cars)for(const wet of [false,true])for(const speed of [0,25,50,75]){
    const sample=route=>{
      const sim=new Drive(route,car,{race:true,wet,damage:true}),driver=sim.rivals[0]
      sim.rivals.length=1;sim.traffic=[driver,sim.player];sim.clock=1
      sim.speed=speed
      Object.assign(driver,{distance:120,speed,side:0,target:0,plan:2})
      sim.damage.front=driver.damage.front=0.5
      sim.damage.rear=driver.damage.rear=0.4
      contactPatch(sim,1/120,points[0],0,0)
      sim.updateOpponents(1/120)
      for(const entry of [sim,driver]){
        const total=entry.wheels.reduce((sum,wheel)=>sum+wheel.load,0)
        assert(Math.abs(total-car.mass*9.81-entry.downforce)<1e-6)
      }
      return [sim,driver]
    }
    const sea=sample(baseline),high=sample({...path,track:{...track,id}})
    assert.equal(sea[0].setup.densityRatio,1)
    const ratio=high[0].setup.densityRatio
    assert(Math.abs(ratio-localPressure(id)/101.325/(1-0.0065*venueElevations[id]/288.15))<1e-10)
    for(const index of [0,1]){
      for(const field of ['frontAero','downforce','airDamageDrag']){
        if(speed>0)assert(sea[index][field]>0)
        assert(Math.abs(high[index][field]-sea[index][field]*ratio)<1e-6)
      }
      samples++
    }
  }
  console.log(`${Object.keys(venueElevations).length} venues: ${drives} drivetrain, ${hybrids} hybrid, ${transients} turbo spool, ${cooling} brake and tyre cooling, ${batteries} battery cooling, ${pressures} thermal and leaking tyre pressures, ${samples} dry and wet aero and vertical load checks passed`)
  process.exit()
}

if(process.argv.includes('--pressure-wear')){
  let trials=0
  for(const car of cars)for(const wet of [false,true]){
    const sim=new Drive(path,car,{wet,race:true})
    for(const driver of [sim,sim.rivals[0]])for(const wheel of driver.wheels){
      const measure=(loss,frequency,load=1,speed=25)=>{
        Object.assign(wheel,{pressureLoss:loss,load:wheel.staticLoad*load,wear:0,innerWear:0,outerWear:0})
        const drag=rollingResistance(sim,wheel)*speed*wheel.load
        for(let frame=0;frame<frequency;frame++)tyreWork(sim,wheel,1/frequency,speed,0,drag,0)
        assert(Math.abs(wheel.innerWear+wheel.outerWear-2*wheel.wear)<1e-12)
        return wheel.wear
      }
      const normal=measure(0,60),mild=measure(0.4,60),severe=measure(0.8,60)
      assert(normal>0&&mild>normal&&severe>mild)
      assert(Math.abs((severe-normal)/(mild-normal)-4)<1e-8)
      for(const frequency of [60,120,240]){
        assert(Math.abs(measure(0.8,frequency)-severe)<1e-10)
        assert(Math.abs(measure(0.8,frequency,0.5)*2-severe)<1e-10)
        assert.equal(measure(0.8,frequency,0),0)
        assert.equal(measure(0.8,frequency,1,0),0)
        sim.settings.wear=false
        assert.equal(measure(0.8,frequency),0)
        sim.settings.wear=true
        trials++
      }
    }
    sim.damage.corners=[1,0,0,0]
    const front=sim.wheels[0]
    front.lostCharge=0.8*front.pressureKPa/(front.gasTemp+273.15)
    sim.speed=25
    contactPatch(sim,1/120,points[0],0,0)
    assert(front.pressureLoss>0.79)
    sim.settings.damage=false
    contactPatch(sim,1/120,points[0],0,0)
    assert.equal(front.pressureLoss,0)
    sim.settings.damage=true
    contactPatch(sim,1/120,points[0],0,0)
    assert(front.pressureLoss>0.79)
  }
  console.log(`${trials} low-pressure wear checks passed for player and rival wheels`)
  process.exit()
}

if(process.argv.includes('--revuelto-reverse')||process.argv.includes('--valkyrie-reverse')){
  const front=process.argv.includes('--revuelto-reverse'),car=cars[front?35:23]
  const idle=front?0.114:1200/car.rpm
  let trials=0,frames=0,peakError=0
  for(const frequency of [60,120,240])for(const wet of [false,true])for(const stability of [false,true]){
    const results=[]
    for(const [soc,temperature] of [[0.65,38],[0.004,38],[0.65,82],[0,38]]){
      const sim=new Drive(path,car,{wet,stability}),{energy,wheels}=sim
      const driven=wheels.filter(wheel=>wheel.front===front)
      Object.assign(energy,{soc,temperature})
      for(let frame=0;frame<frequency*2;frame++){
        const previous=energy.soc
        sim.tick(1/frequency,{brake:1})
        if(!sim.reversing)continue
        assert.equal(energy.frontSplit,Number(front));assert.equal(energy.share,Number(!front))
        if(front)assert.equal(energy.motorTorque[2],0)
        else assert.equal(energy.frontBudget,0)
        assert.equal(energy.regenKW,0)
        assert(Math.abs(sim.rev-idle)<1e-8)
        assert(wheels.every(wheel=>wheel.front===front||!wheel.shaftPower&&!wheel.shaftForce))
        const mechanical=driven[0].shaftPower+driven[1].shaftPower
        assert(Math.abs(mechanical-energy.driveKW*947*0.93)<1e-6)
        for(const wheel of driven)assert(wheel.shaftPower<=energy.motorBudget*0.5+1e-7&&wheel.shaftForce<=0)
        peakError=Math.max(peakError,Math.abs((previous-energy.soc)*energy.capacity-energy.driveKW*1000/frequency))
        frames++
      }
      if(soc)assert(sim.speed<0&&energy.soc<soc)
      else assert(sim.speed===0&&energy.driveKW===0)
      results.push(-sim.speed)
      sim.reset();energy.soc=0.6;energy.temperature=38
      for(let frame=0;frame<frequency;frame++)sim.tick(1/frequency,{throttle:1})
      assert(sim.speed>0&&energy.frontSplit<1&&energy.share>0&&energy.share<1)
      assert.equal(energy.frontSplit>0,front)
      trials++
    }
    assert(results[0]>results[1]&&results[1]>results[2]&&results[2]>results[3])
  }
  assert(peakError<1e-6)
  console.log(`${trials} ${car.name} electric reverse trials, ${frames} frames, ${front?'front':'rear'}-only, derating and forward return passed, peak energy error ${peakError.toExponential(3)} J`)
  process.exit()
}

if(process.argv.includes('--laferrari-regen')){
  const car=cars[28],sim=new Drive(path,car,{stability:true})
  const {energy,wheels,setup}=sim
  let trials=0,peak=0,error=0
  for(const frequency of [60,120,240])for(const gear of [1,2,3,4,5,6,7])for(const speed of [-20,-3,0,1,3,8,20,40,75]){
    for(const braking of ['front','rear','both','locked','opposed','light'])for(const [soc,derate] of [[0.65,1],[0.65,0.3],[0.985,1],[1,1]]){
      sim.reset();sim.gear=gear;sim.speed=speed
      Object.assign(energy,{soc,derate,lapRecovered:0})
      const magnitude=Math.abs(speed),topSpeed=setup.gears[gear-1]*car.limit/3.6
      const torquePower=189*magnitude*car.rpm*Math.PI/30/topSpeed
      const available=braking==='front'||braking==='locked'||braking==='opposed'?0:braking==='light'?9000:360000
      const taper=Math.min(1,(1-soc)/0.05)*derate*Math.max(0,Math.min(1,(magnitude-1.1)/4.2))
      const expected=Math.min(Math.min(available,torquePower,120000)*0.88,105000*taper,(1-soc)*energy.capacity*frequency)
      for(const wheel of wheels){
        const demand=braking===(wheel.front?'rear':'front')?0:braking==='light'&&wheel.corner===2?4500:180000
        Object.assign(wheel,{signedSpeed:speed,recoverable:demand,brakeHeat:demand})
      }
      if(braking==='locked')wheels[3].signedSpeed=0
      if(braking==='opposed')wheels[3].signedSpeed=-speed
      const demand=wheels.map(wheel=>wheel.brakeHeat)
      accountPower(sim,1/frequency)
      assert(Math.abs(expected-energy.regenKW*1000)<1e-6,`${gear} ${speed} ${braking} ${soc} ${derate} ${expected} vs ${energy.regenKW*1000}`)
      for(const wheel of wheels){
        const recovered=wheel.front?0:expected/0.88/2
        if(wheel.front)assert(wheel.recoveryForce===0)
        assert(Math.abs(wheel.recoveryForce*wheel.signedSpeed-recovered)<1e-6)
        assert(Math.abs(demand[wheel.corner]-wheel.brakeHeat-recovered)<1e-6)
      }
      assert(Math.abs(energy.lapRecovered-expected/frequency)<1e-6)
      error=Math.max(error,Math.abs((energy.soc-soc)*energy.capacity-expected/frequency))
      peak=Math.max(peak,energy.regenKW)
      trials++
    }
  }
  assert(Math.abs(peak-105)<1e-6&&error<1e-6)
  console.log(`${trials} LaFerrari rear HY-KERS recovery trials, ${peak.toFixed(1)} kW peak, seven gears and disc heat passed, peak energy error ${error.toExponential(3)} J`)
  process.exit()
}

if(process.argv.includes('--spyder-regen')){
  const car=cars[29],sim=new Drive(path,car,{stability:true})
  const ratios=[3.91,2.29,1.58,1.19,0.97,0.83,0.67]
  const limit=car.mass*9.81*0.5
  let trials=0,limited=0,peak=0
  for(const frequency of [60,120,240])for(const gear of [1,2,3,4,5,6,7])for(const speed of [-8,8,13,20,26,60,261/3.6,265/3.6,81]){
    for(const braking of ['front','rear','both'])for(const soc of [0.65,0.985,1]){
      sim.reset();sim.gear=gear;sim.speed=speed
      const {energy,wheels}=sim
      energy.soc=soc
      const magnitude=Math.abs(speed)
      const coupling=Math.min(1,Math.max(0,(265-magnitude*3.6)/8))
      const front=braking==='rear'?0:coupling*Math.min(95000/magnitude,210*16000*Math.PI/30*3.6/265)
      const rear=braking==='front'?0:Math.min(115000/magnitude,375*ratios[gear-1]*3.09/0.354)
      for(const wheel of wheels){
        const demand=braking===(wheel.front?'rear':'front')?0:180000
        Object.assign(wheel,{signedSpeed:speed,recoverable:demand,brakeHeat:demand})
      }
      const demand=wheels.reduce((sum,wheel)=>sum+wheel.brakeHeat,0)
      accountPower(sim,1/frequency)
      const expected=Math.min(front+rear,limit,160000*Math.min(1,(1-soc)/0.05)/0.88/magnitude)
      const force=wheels.reduce((sum,wheel)=>sum+Math.abs(wheel.recoveryForce),0)
      const heat=wheels.reduce((sum,wheel)=>sum+wheel.brakeHeat,0)
      assert(Math.abs(expected-force)<1e-6,`${gear} ${speed} ${braking} ${soc} ${expected} vs ${force}`)
      assert(Math.abs(force*magnitude+heat-demand)<1e-6)
      assert(Math.abs(force*magnitude*0.88-energy.regenKW*1000)<1e-6)
      assert(Math.abs((energy.soc-soc)*energy.capacity-energy.regenKW*1000/frequency)<1e-6)
      if(magnitude*3.6>=265)assert(wheels.slice(0,2).every(wheel=>wheel.recoveryForce===0))
      if(Math.abs(force-limit)<1e-6)limited++
      peak=Math.max(peak,energy.regenKW)
      trials++
    }
  }
  assert(limited>0&&Math.abs(peak-160)<1e-6)
  console.log(`${trials} Spyder recovery trials, ${limited} at 0.5 g, ${peak.toFixed(1)} kW peak, seven gear ratios and front disconnect passed`)
  process.exit()
}

if(process.argv.includes('--spyder-steer')||process.argv.includes('--urus')){
  const urus=process.argv.includes('--urus')
  const car=cars[urus?52:29],sim=new Drive(path,car,{stability:true})
  assert(Math.abs(sim.setup.trackFront-(urus?1.69418:1.664))<1e-9)
  assert(Math.abs(sim.setup.trackRear-(urus?1.70942:1.612))<1e-9)
  if(urus){
    const {gears,brakes,torque}=sim.setup
    assert.deepEqual(brakes.discs,[440,370]);assert.deepEqual(brakes.thickness,[40,30])
    assert.deepEqual(torque.filter(([,value])=>value===850),[[2250,850],[4500,850]])
    assert.equal(gears.length,8)
    for(const [index,ratio] of [4.71,3.14,2.11,1.67,1.28,1,0.84,0.67].entries()){
      const speed=gears[index]*car.limit/3.6
      assert(Math.abs(speed*ratio*3.20*30/(Math.PI*0.382)-6800)<1e-8)
    }
    const race=new Drive(path,car,{race:true})
    for(const driver of [race,race.rivals[0]])for(const direction of [-1,1]){
      for(const [front,rear,expected] of [[0,0,0.4],[0.4,0,0.13],[0,0.4,0.7],[0.12,0.12,0.4],[0.07,0.17,0.55]]){
        for(const wheel of driver.wheels)wheel.slipRatio=direction*(wheel.front?front:rear)
        assert(Math.abs(runtime.exports.frontDrive(driver)-expected)<1e-10)
      }
    }
  }
  let trials=0,maxRear=0,maxError=0
  for(const direction of [-1,1])for(const kph of [0,25,50,55,60,65,70,75,80,130,265]){
    sim.speed=kph/3.6
    for(let step=1;step<=100;step++){
      sim.steer=direction*step/180
      const curvature=runtime.exports.steerWheels(sim)
      const ratio=runtime.exports.rearSteerRatio(car,sim.speed)
      const recovered=Math.atan(runtime.exports.frontTangent(car,curvature,ratio))
      maxError=Math.max(maxError,Math.abs(sim.steer-recovered))
      const base=Math.tan(sim.steer)/curvature
      if(step===1&&kph<=(urus?30:50))assert(Math.abs(base-(urus?3.003/1.1:2.48))<1e-9)
      if(step===1&&kph>=80)assert(Math.abs(base-(urus?3.003/0.954:3.23))<1e-9)
      for(const wheel of sim.wheels.slice(2)){
        if(kph<=50)assert(wheel.steer*direction<0)
        if(kph>=80)assert(wheel.steer*direction>0)
        maxRear=Math.max(maxRear,Math.abs(wheel.steer)*180/Math.PI)
      }
      trials++
    }
  }
  assert(Math.abs(maxRear-3)<1e-9&&maxError<1e-12)
  for(const direction of [-1,1]){
    const turn=new Drive(path,car,{stability:true})
    turn.started=true
    for(let frame=0;frame<360;frame++)turn.tick(1/120,{wheelSteer:true,steer:direction})
    const radius=1/Math.abs(runtime.exports.steerWheels(turn))
    const outside=Math.hypot(radius+sim.setup.trackFront/2,radius*Math.tan(turn.steer))
    assert(Math.abs((2*outside+car.wheels[0][1])/0.3048-(urus?38.7:41.7))<1e-5)
  }
  let rivals=0,limited=0
  const race=new Drive(path,car,{race:true}),rival=race.rivals[0]
  race.rivals.length=1;race.traffic=[rival,race.player];race.clock=1
  race.limits.fill(150)
  for(const frequency of [60,120,240])for(const direction of [-1,1])for(const kph of [5,45,55,65,75,85,130,265]){
    for(let step=1;step<=40;step++){
      const angle=direction*step*runtime.exports.steeringLock(car)/40
      Object.assign(rival,{distance:210,speed:kph/3.6,side:0,target:0,plan:10,pace:1,steer:angle})
      race.updateOpponents(1/frequency)
      sim.steer=rival.steer;sim.speed=rival.speed
      runtime.exports.steerWheels(sim)
      for(const wheel of rival.wheels){
        assert(Math.abs(wheel.steer-sim.wheels[wheel.corner].steer)<1e-9)
        if(!wheel.front){
          assert(Math.abs(wheel.steer)<=Math.PI/60+1e-9)
          if(Math.abs(Math.abs(wheel.steer)-Math.PI/60)<1e-9)limited++
        }
      }
      rivals++
    }
  }
  assert(limited>0)
  console.log(`${rivals} ${car.name} rival and player steering comparisons, ${limited} inside rear wheels at 3° lock`)
  console.log(`${trials} ${car.name} steering samples, ${maxRear.toFixed(3)}° rear lock, ${urus?38.7:41.7} ft turning diameter, inverse error ${maxError.toExponential(3)} rad`)
  process.exit()
}

const classicHardware={12:[[300,300],[25,24]],13:[[298,291],[26,24]],14:[[295,280],[24,22]]}
const compactHardware={39:[[280,280],[22,9.5]],55:[[350,305],[32,11]],56:[[340,310],[30,23]],57:[[335,280],[30,10]],
  58:[[262,201],[21,55]],59:[[275,259],[22,9]]}
if(process.argv.includes('--compact-brakes')){
  for(const frequency of [60,120,240]){
    const results={}
    for(const [id,[diameters,thickness]] of Object.entries(compactHardware)){
      const car=cars[id],sim=new Drive(path,car,{race:true,wet:true}),{brakes}=sim.setup
      assert.equal(brakes.material,'compact')
      assert.deepEqual(brakes.discs,diameters);assert.deepEqual(brakes.thickness,thickness)
      const drum=car.id===58
      assert.equal(!!brakes.drumRear,drum)
      const readings=[]
      for(const driver of [sim,sim.rivals[0]]){
        const wheel=driver.wheels[2]
        Object.assign(wheel,{rollingSpeed:30,water:1,brakeTemp:55,brakeHeat:0})
        for(let frame=0;frame<frequency*2;frame++)heat(driver,1/frequency,wheel)
        const film=wheel.rotorFilm
        assert(film>0)
        wheel.water=0
        for(let frame=0;frame<frequency;frame++)heat(driver,1/frequency,wheel)
        const retained=wheel.rotorFilm/film
        Object.assign(wheel,{brakeHeat:120000,brakeTemp:80})
        for(let frame=0;frame<frequency*10;frame++)heat(driver,1/frequency,wheel)
        const peak=wheel.brakeTemp
        assert(peak>200&&peak<1190)
        assert(drum?wheel.brakeDust===0:wheel.brakeDust>0)
        wheel.brakeHeat=0
        for(let frame=0;frame<frequency*10;frame++)heat(driver,1/frequency,wheel)
        assert(wheel.brakeTemp<peak)
        readings.push([film,retained,peak,wheel.brakeTemp])
      }
      assert.deepEqual(readings[0],readings[1])
      const [, ,peak,cooled]=readings[0]
      const ambient=sim.setup.roadTemperature
      results[id]=[...readings[0],(cooled-ambient)/(peak-ambient)]
      console.log(`${car.name} ${frequency} Hz rear film, retained fraction, peak and cooled C ${readings[0].map(value=>value.toFixed(3)).join(' ')}`)
    }
    assert(results[58][0]<results[59][0]*0.25&&results[58][1]>results[59][1])
    assert(results[59][2]>results[58][2]&&results[58][2]>results[39][2]&&results[39][2]>results[57][2])
    assert(results[57][2]>results[55][2]&&results[55][2]>results[56][2])
    assert(results[58][4]>results[59][4])
  }
  process.exit()
}
const hyperHardware={23:[[420,385],[35,29]],24:[[398,380],[38,34]],25:[[391,391],[35,29]],26:[[410,395],[38,32]],27:[[420,400],[44,33]],
  28:[[398,380],[36,34]],29:[[410,390],[36,32]],30:[[380,380],[34,34]],35:[[410,390],[38,32]]}
const historicHardware={3:[[275,265],[25,24]],5:[[265,255],[24,23]],11:[[355,345],[36,32]]}
const racingHardware={1:[[328,280],[32,32]],2:[[328,280],[32,32]],4:[[278,266],[32,28]],
  6:[[380,380],[38,38]],7:[[380,380],[38,38]],8:[[380,380],[38,38]],9:[[380,380],[38,38]],10:[[380,355],[32,32]]}
const ironRoad=[0,31,37,38,49,51]
const roadHardware={0:[[410,390],[35,29]],31:[[332,305],[35,29]],32:[[390,390],[35,29]],33:[[410,390],[35,29]],34:[[398,360],[36,32]],
  36:[[410,390],[35,29]],37:[[348,345],[36,24]],38:[[298,303],[28,23]],44:[[400,380],[38,28]],45:[[440,370],[40,30]],
  46:[[400,370],[35,29]],47:[[430,410],[35,29]],48:[[420,410],[40,32]],49:[[380,365],[32,28]],50:[[408,408],[40,36]],
  51:[[400,360],[34,20]],52:[[440,370],[40,30]],53:[[441,410],[40,32]],54:[[440,390],[35,29]],60:[[408,380],[34,30]],61:[[408,380],[34,30]]}
const blackwingCapacity=front=>(front?7500:5800)*38.59/40.0962
function testRotorCapacity(brakes,front){
  if(brakes.measuredCapacity)return blackwingCapacity(front)
  return brakes.capacity*(front?1.09*brakes.frontVolume:0.88*brakes.rearVolume)
}
const emissivities={carbon:0.82,ceramic:0.78,ironRace:0.76,vintage:0.72,iron:0.74,compact:0.70}
function radiatedPower(brakes,front,temperature,ambient){
  const radius=brakes.discs[front?0:1]/2000
  const area=brakes.drumRear&&!front?Math.PI*(0.1085**2-0.02805**2+2*0.1085*0.055):2*Math.PI*(radius**2-(0.47*radius)**2)
  return 5.670374419e-8*emissivities[brakes.material]*area*((temperature+273.15)**4-(ambient+273.15)**4)
}
function thermalChange(brakes,first,last){
  const carbon=brakes.material==='carbon',ceramic=brakes.material==='ceramic'
  const knots=ceramic?[0,24.85,26.85,126.85,226.85,326.85,426.85,526.85,626.85,726.85,826.85,926.85,1026.85,1126.85,1226.85]:
    carbon?[-23.15,25,26.85,76.85,126.85,176.85,226.85,326.85,426.85,526.85,626.85,726.85,826.85,926.85,1026.85,1126.85,1226.85]:
    [0,426.85,526.85,626.85,726.85,768.85,826.85,926.85,1026.85,1126.85,1226.85]
  const capacities=ceramic?[26.74,26.74,26.93,34.11,38.59,41.72,44.02,45.77,47.16,48.32,49.29,50.12,50.83,51.45,52.01]:
    carbon?[6.816,8.517,8.581,10.241,11.817,13.289,14.623,16.844,18.537,19.827,20.824,21.610,22.244,22.766,23.204,23.578,23.904]:
    [34.6,34.6,37.85,43,54.35,83.68,46.4,40.77,38.68,38.5,39.26]
  let heat=0
  for(let index=1;index<knots.length;index++){
    const left=knots[index-1],right=knots[index]
    const start=Math.max(left,Math.min(first,last))
    const end=Math.min(right,Math.max(first,last))
    if(start>=end)continue
    const weight=((start+end)/2-left)/(right-left)
    heat+=(end-start)*((1-weight)*capacities[index-1]+weight*capacities[index])
  }
  return Math.sign(last-first)*heat/(carbon?14.623:ceramic?38.59:34.6)
}
if(process.argv.includes('--brake-recovery')){
  const {brakeCapacity}=runtime.exports
  let histories=0,worst=0
  for(const id of [1,12,15,37,38,39,46,49,58,59])for(const corner of [0,2]){
    let reference
    for(const frequency of [60,120,240]){
      const sim=new Drive(path,cars[id],{race:true}),dt=1/frequency
      const {brakes}=sim.setup
      const sample=(driver,duration,speed=42)=>{
        const wheel={...driver.wheels[corner],rollingSpeed:speed,rimSpeed:speed,tyreHeat:0,brakeHeat:0,temperature:65}
        const hot=brakes.fade+brakes.range+5
        for(let frame=0;frame<frequency*duration;frame++){
          wheel.brakeTemp=hot
          heat(driver,dt,wheel)
        }
        wheel.brakeTemp=brakes.fade-5
        wheel.brakeExcess=0
        const cold=brakeCapacity(brakes,wheel)
        const retained=wheel.retainedFade??0
        heat(driver,0,wheel)
        assert.equal(wheel.retainedFade??0,retained)
        for(let frame=0;frame<frequency*5;frame++)heat(driver,dt,wheel)
        const recovery=brakeCapacity(brakes,wheel)
        return [cold,recovery,retained,wheel.retainedFade??0]
      }
      const brief=sample(sim,1),long=sample(sim,15)
      assert.deepEqual(long,sample(sim.rivals[0],15))
      if(['carbon','ceramic'].includes(brakes.material))assert.deepEqual(long,[1,1,0,0])
      else{
        const parked=sample(sim,15,0),fast=sample(sim,15,70)
        assert.equal(parked[2],long[2])
        assert.equal(fast[2],long[2])
        assert(parked[3]>long[3]&&long[3]>fast[3])
        assert(parked[1]<long[1]&&long[1]<fast[1])
        assert(long[0]<brief[0]&&brief[0]<1&&long[1]>long[0]&&long[1]<1)
        assert(long[2]>brief[2]&&long[3]<long[2])
        const left=sim.wheels[corner],right=sim.wheels[corner+1]
        left.retainedFade=long[2]
        sim.reset()
        assert.equal(left.retainedFade,long[2])
        assert.equal(brakeCapacity(brakes,right),1)
        assert.equal(brakeCapacity(brakes,left),long[0])
        assert.equal(brakeCapacity(brakes,new Drive(path,cars[id],{}).wheels[corner]),1)
      }
      const readings=[...brief,...long]
      reference??=readings
      for(const [index,value] of readings.entries())worst=Math.max(worst,Math.abs(value-reference[index]))
      histories++
    }
  }
  assert(worst<0.0001)
  console.log(`${histories} hot brake recovery profiles passed, largest fade difference ${worst.toExponential(2)}`)
  for(const id of [37,38,39,58,59]){
    let reference
    for(const frequency of [60,120,240]){
      const sim=new Drive(path,cars[id],{race:true}),dt=1/frequency
      const {brakes}=sim.setup
      const bench=driver=>{
        const wheel=driver.wheels[0],capacity=testRotorCapacity(brakes,true)
        Object.assign(wheel,{rollingSpeed:35,rimSpeed:35,tyreHeat:0,brakeTemp:80})
        let net=0,peak=0,minimum=1
        const advance=power=>{
          wheel.brakeHeat=power
          heat(driver,dt,wheel)
          net+=power*0.75*dt-wheel.brakeHeatLoss
          const stored=capacity*thermalChange(brakes,80,wheel.brakeTemp)
          assert(Math.abs(net-stored)<0.001)
          peak=Math.max(peak,wheel.brakeTemp)
          const efficiency=brakeCapacity(brakes,wheel)
          minimum=Math.min(minimum,efficiency)
          return efficiency
        }
        const power=capacity*55
        for(let pulse=0;pulse<8;pulse++){
          for(let step=0;step<frequency*3;step++)advance(power)
          if(pulse<7)for(let step=0;step<frequency*2;step++)advance(0)
        }
        assert(peak>brakes.fade&&minimum<1)
        let crossing
        for(let step=0;step<frequency*150;step++){
          const efficiency=advance(0)
          if(wheel.brakeTemp<=brakes.fade)crossing??=efficiency
        }
        assert(crossing>minimum&&crossing<1)
        assert(brakeCapacity(brakes,wheel)>0.999)
        return [peak,minimum,crossing]
      }
      const readings=bench(sim)
      assert.deepEqual(readings,bench(sim.rivals[0]))
      reference??=readings
      for(const [index,value] of readings.entries())assert(Math.abs(value-reference[index])<(index===0?0.15:0.001))
      if(frequency===120)console.log(`${sim.car.name} 8 pulses: ${readings[0].toFixed(1)} °C peak, ${(readings[1]*100).toFixed(1)}% minimum, ${(readings[2]*100).toFixed(1)}% at cooling threshold`)
    }
  }
  for(const id of [37,38,39,58,59]){
    const car=cars[id],start=Math.min(120,car.limit*0.8)/3.6,end=start/2,duration=(start-end)/3
    let reference
    for(const frequency of [60,120,240]){
      const sim=new Drive(path,car,{race:true}),dt=1/frequency
      const {brakes}=sim.setup
      const wheel=sim.wheels[0],share=0.35
      Object.assign(wheel,{temperature:50,brakeTemp:50,tyreHeat:0})
      let input=0,peak=0
      for(let snub=0;snub<15;snub++){
        const frames=snub===14?Math.ceil(frequency*duration):45*frequency
        for(let frame=0;frame<frames;frame++){
          const time=frame/frequency,interval=snub===14?Math.min(dt,duration-time):dt
          const before=Math.max(end,start-3*time),after=Math.max(end,start-3*(time+interval))
          wheel.rollingSpeed=wheel.rimSpeed=time<duration?(before+after)/2:start
          wheel.brakeHeat=car.mass*share*(before**2-after**2)/(2*interval)
          input+=wheel.brakeHeat*interval
          heat(sim,interval,wheel)
          peak=Math.max(peak,wheel.brakeTemp)
        }
      }
      assert(Math.abs(input-15*car.mass*share*(start**2-end**2)/2)<0.001)
      const hot=brakeCapacity(brakes,wheel)
      wheel.brakeHeat=0
      for(let frame=0;frame<frequency*90;frame++)heat(sim,dt,wheel)
      assert(wheel.brakeTemp<peak&&brakeCapacity(brakes,wheel)>=hot)
      reference??=peak
      assert(Math.abs(peak-reference)<0.1)
      if(frequency===120)console.log(`${car.name} 15 snubs at 45 s intervals: ${peak.toFixed(1)} °C peak, ${wheel.brakeTemp.toFixed(1)} °C after 90 s`)
    }
  }
  process.exit()
}
if(process.argv.includes('--supra-fade')){
  const {brakeCapacity}=runtime.exports
  const near=(first,second)=>assert(Math.abs(first-second)<1e-7,`${first} versus ${second}`)
  let curves=0,stops=0,limited=0
  for(const car of cars){
    const {brakes}=new Drive(path,car,{}).setup
    for(const rotorFilm of [0,0.5,1]){
      let previous=1
      for(let step=-10;step<=110;step++){
        const brakeTemp=brakes.fade+step*brakes.range/100
        const capacity=brakeCapacity(brakes,{brakeTemp,rotorFilm})
        const phase=Math.max(0,Math.min(1,step/100)),cold=1-0.16*rotorFilm
        const base=1-brakes.loss*(3*phase**2-2*phase**3)
        const multiplier=car.id===37?Math.min(1.18,1+0.65*(1/base-1)):
          car.id===49?Math.min(1.15,1+0.55*(1/base-1)):1
        near(capacity,cold*base*multiplier)
        assert(capacity<=previous+1e-12&&capacity<=cold+1e-12&&capacity>=cold*base-1e-12)
        previous=capacity
        curves++
      }
    }
  }
  for(const frequency of [60,120,240])for(const wet of [false,true])for(const pedal of [0,0.2,1])for(const grip of [0.2,1]){
    const course={...path,rubber:()=>grip},dt=1/frequency
    const run=(hot,enabled)=>{
      const sim=new Drive(course,cars[37],{wet,race:true}),rival=sim.rivals[0]
      sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=2
      sim.limits.fill(pedal===0?150:0)
      if(!enabled)sim.setup.brakes={...sim.setup.brakes,pressureReserve:0}
      Object.assign(rival,{distance:90,side:0,target:0,plan:20,pace:1})
      for(const driver of [sim,rival]){
        driver.speed=25
        for(const wheel of driver.wheels)Object.assign(wheel,{rotorFilm:wet?0.5:0,brakeTemp:hot?800:80})
      }
      contactPatch(sim,dt,point(0),0,pedal)
      sim.updateOpponents(dt)
      const efficiency=(hot?0.562*(enabled?1.18:1):1)*(wet?0.92:1)
      near(rival.brakeEfficiency,efficiency)
      for(const wheel of sim.wheels){
        near(wheel.brakeEfficiency,efficiency)
        const rolling=wheel.load*rollingResistance(sim,wheel)*Math.tanh(wheel.hubSpeed*2.1)
        const braking=-wheel.forceLong-rolling
        const limit=wheel.capacity*sim.setup.longitudinalGrip*Math.max(1,sim.setup.brakingGrip)
        assert(braking<=limit+1e-6&&braking>=-1e-6)
        near(wheel.brakeHeat,braking*Math.min(wheel.rollingSpeed,Math.abs(wheel.rimSpeed)))
        if(wheel.abs)limited++
      }
      for(const wheel of rival.wheels){
        if(!pedal)near(wheel.brakeHeat,0)
        else{
          const braking=-wheel.forceLong
          assert(braking<=wheel.capacity*sim.setup.longitudinalGrip+1e-7)
          near(wheel.brakeHeat+wheel.brakeSlipPower+wheel.engineBrakePower,braking*rival.travelSpeed)
        }
      }
      return [-sim.accel,rival.brakeForce]
    }
    const cold=run(false,true),regular=run(true,false),boosted=run(true,true)
    for(const [index,force] of boosted.entries()){
      if(!pedal)near(force,regular[index])
      if(grip===1&&pedal===0.2)assert(force>regular[index]&&force<cold[index])
      assert(force>=regular[index]-1e-7&&force<=cold[index]+1e-7)
      stops++
    }
  }
  assert(limited>0)
  console.log(`${curves} temperature and film samples, ${stops} player and rival comparisons, ${limited} ABS-limited wheels passed`)
  process.exit()
}
if(process.argv.includes('--supra-drying')||process.argv.includes('--plaid-brakes')){
  const near=(value,target,limit=1e-7)=>assert(Math.abs(value-target)<limit,`${value} versus ${target}`)
  const total=(driver,field)=>driver.wheels.reduce((sum,wheel)=>sum+wheel[field],0)
  function makeTrial(id=37,course=path){
    const sim=new Drive(course,cars[id],{wet:true,race:true})
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.limits.fill(150)
    Object.assign(sim,{clock:15,glassRainClock:15,wiperPhase:0.6,started:true})
    Object.assign(rival,{distance:90,side:0,target:0,plan:20,pace:1.2})
    for(const driver of [sim,rival]){
      driver.speed=25;driver.discDryTime=13.6
      for(const wheel of driver.wheels)Object.assign(wheel,{rotorFilm:0.5,brakeTemp:40,temperature:40,water:0.4})
    }
    return sim
  }
  if(process.argv.includes('--plaid-brakes')){
    const {brakeCapacity}=runtime.exports
    const plaidSystem=new Drive(path,cars[49],{wet:true}).setup.brakes
    for(const brakeTemp of [40,80,140,150,220,650,900])for(const rotorFilm of [0,0.25,0.5,1]){
      const phase=Math.max(0,Math.min(1,(brakeTemp-plaidSystem.fade)/plaidSystem.range))
      const thermal=1-plaidSystem.loss*(3*phase**2-2*phase**3)
      const wetLoss=0.16*rotorFilm
      const wetFade=0.2*Math.max(0,Math.min(1,(145-brakeTemp)/90))
      const expected=thermal*(1-wetLoss)+Math.min(0.15*thermal*(1-wetLoss),0.55*(1-thermal)*(1-wetLoss)+wetFade*wetLoss)
      near(brakeCapacity(plaidSystem,{brakeTemp,rotorFilm}),expected)
    }
    let coolingBaseline
    for(const frequency of [60,120,240]){
      const dt=1/frequency
      const plaid=()=>{
        const sim=makeTrial(49)
        sim.wiperPhase=0
        for(const vehicle of [sim,sim.rivals[0]]){
          vehicle.discDryTime=11.8
          Object.assign(vehicle.energy,{soc:0.5,temperature:32})
        }
        return sim
      }
      for(const brakeTemp of [40,100,145]){
        const split=(wetSide,compensate)=>{
          const driver=plaid(),opponent=driver.rivals[0]
          if(!compensate)driver.setup.brakes={...driver.setup.brakes,wetRecovery:0}
          driver.limits.fill(5)
          for(const vehicle of [driver,opponent])for(const wheel of vehicle.wheels){
            wheel.brakeTemp=brakeTemp
            wheel.rotorFilm=wheel.front&&wheel.side===wetSide?0.8:0
          }
          contactPatch(driver,dt,point(0),0,0.25)
          driver.updateOpponents(dt)
          const [left,right]=opponent.wheels
          assert(driver.energy.regenKW>0&&opponent.energy.regenKW>0)
          return [driver.steeringPull,driver.yawRate,left.forceLong-right.forceLong]
        }
        const left=split(-1,true),right=split(1,true),unassisted=split(-1,false)
        for(const [index,value] of left.entries()){
          assert(value*right[index]<0)
          near(value,-right[index])
          if(brakeTemp<145)assert(Math.abs(value)<Math.abs(unassisted[index]))
          else near(value,unassisted[index])
        }
      }
      for(const wet of [true,false]){
        const active=plaid(),off=plaid()
        off.discDryTime=off.rivals[0].discDryTime=0
        for(const sim of [active,off]){
          sim.settings.wet=wet
          if(!wet)sim.setup.roadTemperature=5
          contactPatch(sim,dt,point(0),0,0)
          sim.updateOpponents(dt)
        }
        near((off.accel-active.accel)*1.034,0.05*0.936)
        const rival=active.rivals[0]
        near((off.rivals[0].speed-rival.speed)/dt,0.05*0.936)
        for(const [driver,reference] of [[active,off],[rival,off.rivals[0]]]){
          near(driver.dryingForce,driver.car.mass*0.05)
          assert(total(driver,'rotorFilm')<total(reference,'rotorFilm'))
          assert(total(driver,'brakeHeat')>0)
          near(driver.energy.regenKW,0)
          near(total(driver,'recoverable'),0)
          near(total(driver,'recoveryForce'),0)
          near(driver.energy.soc,0.5-dt*driver.energy.driveKW*1000/driver.energy.capacity)
        }
        near(total(rival,'brakeHeat')+total(rival,'brakeSlipPower'),rival.brakeForce*rival.travelSpeed)
        for(const wheel of active.wheels){
          const resistance=off.wheels[wheel.corner].forceLong-wheel.forceLong
          near(wheel.brakeHeat,resistance*wheel.rimSpeed)
        }
      }
      for(const mode of ['warm','slow','dryRotor','hand','pedal','lift','finished']){
        const driver=plaid()
        if(mode==='warm')driver.settings.wet=false
        if(mode==='slow')driver.speed=7.9
        if(mode==='dryRotor')for(const wheel of driver.wheels)wheel.rotorFilm=0
        if(mode==='lift')driver.energy.coast=1600
        if(mode==='finished')driver.finished=true
        contactPatch(driver,dt,point(0),0,mode==='pedal'?0.2:0,mode==='hand'?0.2:0)
        near(driver.dryingForce,0)
        if(mode==='pedal'||mode==='lift')assert(driver.energy.regenKW>0)
      }
      const timing=plaid()
      timing.discDryTime=0
      let impulse=0
      for(let frame=0;frame<frequency*24;frame++){
        contactPatch(timing,dt,point(0),0,0)
        impulse+=dt*timing.dryingForce
        if(frame<frequency*11.5-1)near(timing.dryingForce,0)
        near(timing.energy.regenKW,0)
      }
      near(impulse,timing.car.mass*0.05)
      const transition=plaid(),rival=transition.rivals[0]
      const sequence=[[0.6,0,150],[0,0,5],[0,0.6,5],[0.6,0,150]]
      const change=[0,0]
      for(const [section,[throttle,pedal,limit]] of sequence.entries()){
        transition.limits.fill(limit)
        for(let frame=0;frame<frequency/10;frame++){
          transition.clock+=dt
          const force=powertrain(transition,dt,throttle,false)
          contactPatch(transition,dt,point(0),force,pedal)
          transition.updateOpponents(dt)
          for(const [index,driver] of [transition,rival].entries()){
            const {energy,wheels}=driver
            const regen=wheels.reduce((sum,wheel)=>sum+wheel.recoveryForce*wheel.signedSpeed,0)
            near(energy.regenKW*1000,regen*0.81)
            if(section===0){
              assert(driver.dryingForce>0&&total(driver,'brakeHeat')>0)
              near(regen,0)
            }else{
              near(driver.dryingForce,0)
              if(throttle===0)assert(regen>0)
              else assert(energy.driveKW>0)
            }
            if(index===1)near(total(driver,'brakeHeat')+total(driver,'brakeSlipPower')+regen,driver.brakeForce*driver.travelSpeed)
            change[index]+=dt*(regen*0.81-total(driver,'shaftPower')/0.905)
            near((energy.soc-0.5)*energy.capacity,change[index],1e-5)
          }
        }
      }
      const coolingRun=(speed,rimSpeed,density=1)=>{
        const sim=new Drive(path,cars[49],{wet:false}),wheel=sim.wheels[0]
        sim.setup.densityRatio=density
        Object.assign(wheel,{temperature:31,innerTemp:31,outerTemp:31,brakeTemp:620,rollingSpeed:speed,
          rimSpeed,rollingRadius:wheel.radius,rotorFilm:0,water:0,brakeHeat:0,tyreHeat:0,suspensionDamage:0,
          load:wheel.staticLoad})
        for(let frame=0;frame<frequency*12;frame++)heat(sim,dt,wheel)
        return wheel.brakeTemp
      }
      const road=[0,10,20,40,60].map(speed=>coolingRun(speed,0))
      const rotor=[0,20,40,60].map(rimSpeed=>coolingRun(18,rimSpeed))
      for(const values of [road,rotor])for(let index=1;index<values.length;index++)assert(values[index]<values[index-1])
      const altitude=coolingRun(40,40,0.62),sea=coolingRun(40,40)
      assert(altitude>sea)
      const profile=[...road,...rotor,altitude,sea]
      coolingBaseline??=profile
      for(const [index,value] of profile.entries())near(value,coolingBaseline[index],0.02)
      console.log(`${frequency} Hz Model S wet and cold wiping passed; two pulses ${impulse.toFixed(3)} N s, no phantom regeneration`)
    }
    process.exit()
  }
  for(const frequency of [60,120,240]){
    const dt=1/frequency
    const wet=makeTrial(),coast=makeTrial()
    coast.wiperPhase=0;coast.rivals[0].discDryTime=0
    for(const driver of [wet,coast]){
      contactPatch(driver,dt,point(0),0,0)
      driver.updateOpponents(dt)
    }
    const drag=(coast.accel-wet.accel)*wet.car.mass*1.034
    assert(drag>0&&drag<wet.dryingForce)
    let work=0
    for(const [index,wheel] of wet.wheels.entries()){
      const resistance=coast.wheels[index].forceLong-wheel.forceLong
      near(wheel.brakeHeat,resistance*wheel.rimSpeed)
      work+=wheel.brakeHeat+resistance*(wet.speed-wheel.rimSpeed)
    }
    near(work,drag*wet.speed)
    const rival=wet.rivals[0],reference=coast.rivals[0]
    const slowing=(reference.speed-rival.speed)*wet.car.mass/dt
    near(slowing,rival.brakeForce)
    const rivalPower=slowing*rival.travelSpeed
    near(total(rival,'brakeHeat')+total(rival,'brakeSlipPower'),rivalPower)
    near(total(rival,'forceLong'),rival.tractionForce-rival.brakeForce)
    assert(!rival.braking&&!wet.brake&&!rival.engineBraking)
    for(const [active,idle] of [[wet,coast],[rival,reference]]){
      near(active.dryingForce,wet.car.mass*0.065)
      assert(total(active,'rotorFilm')<total(idle,'rotorFilm'))
      assert(total(active,'brakeTemp')>total(idle,'brakeTemp'))
      assert(total(active,'brakeHeat')>0&&total(idle,'brakeHeat')===0)
    }
    const applied=makeTrial(),normal=makeTrial()
    normal.discDryTime=normal.rivals[0].discDryTime=0
    for(const driver of [applied,normal]){
      contactPatch(driver,dt,point(0),0,0.42)
      driver.limits.fill(10);driver.updateOpponents(dt)
      for(const vehicle of [driver,driver.rivals[0]]){
        assert.equal(vehicle.dryingForce,0)
        assert.equal(vehicle.discDryTime,0)
        assert(total(vehicle,'brakeHeat')>0)
      }
    }
    near(applied.accel,normal.accel)
    near(applied.rivals[0].speed,normal.rivals[0].speed)
    for(const driver of [wet,coast]){
      driver.settings.wet=false
      contactPatch(driver,dt,point(0),0,0);driver.updateOpponents(dt)
      for(const vehicle of [driver,driver.rivals[0]]){
        assert.equal(vehicle.dryingForce,0)
        assert.equal(vehicle.discDryTime,0)
      }
    }
    const interval=makeTrial()
    interval.discDryTime=0
    let impulse=0
    for(let frame=0;frame<frequency*28;frame++){
      interval.clock+=dt;interval.glassRainClock=interval.clock
      interval.wiperPhase=(frame%frequency)<frequency*0.75?0.5:0
      if(interval.wiperPhase===0)interval.wiperReturnAt=interval.clock
      contactPatch(interval,dt,point(0),0,0)
      impulse+=dt*interval.dryingForce
      if(frame<frequency*13.4-1)assert.equal(interval.dryingForce,0)
    }
    near(impulse,interval.car.mass*0.065*1.2)
    interval.reset()
    assert.equal(interval.discDryTime,0);assert.equal(interval.dryingForce,0)
    for(const mode of ['slow','reverse','parked','hand','dryRotor','differentCar','expiredWipe','finished']){
      const driver=makeTrial(mode==='differentCar'?36:37)
      if(mode==='slow')driver.speed=9
      if(mode==='reverse')driver.speed=-20
      if(mode==='parked')driver.wiperPhase=0
      if(mode==='expiredWipe')Object.assign(driver,{wiperPhase:0,wiperReturnAt:driver.clock-1.33})
      if(mode==='finished')driver.finished=true
      if(mode==='dryRotor')for(const wheel of driver.wheels)wheel.rotorFilm=0
      contactPatch(driver,dt,point(0),0,0,mode==='hand'?0.3:0)
      assert.equal(driver.dryingForce,0)
    }
    for(const start of [13.4-dt/2,14-dt/2]){
      const driver=makeTrial()
      Object.assign(driver,{discDryTime:start,wiperPhase:0,wiperReturnAt:driver.clock-1.31})
      contactPatch(driver,dt,point(0),0,0)
      near(driver.dryingForce,driver.car.mass*0.065/2)
    }
    for(const glassRainClock of [null,undefined,-1,1]){
      const stale=makeTrial()
      Object.assign(stale,{clock:0.1,glassRainClock,wiperPhase:0})
      contactPatch(stale,dt,point(0),0,0)
      near(stale.dryingForce,stale.car.mass*0.065)
    }
    console.log(`${frequency} Hz Supra drying passed; player ${work.toFixed(2)} W, rival ${rivalPower.toFixed(2)} W, two-pulse demand ${impulse.toFixed(3)} N s`)
  }
  const straight={...path,count:1800,track:{width:12,length:5400},points:Array.from({length:1800},(_,index)=>point(index))}
  const refreshRates=[15,23.976,24,25,30,50,59.94,60,75,90,120,144]
  for(const refresh of refreshRates){
    const driver=makeTrial(37,straight)
    driver.rivals.length=0;driver.traffic=[driver.player]
    driver.discDryTime=0
    const frames=[]
    const started=driver.clock
    let renderCount=0
    for(let frame=0;frame<30*120;frame++){
      while(renderCount/refresh<=driver.clock-started){
        const time=renderCount++/refresh
        driver.glassRainClock=started+time
        const phase=time%2
        driver.wiperPhase=phase<1?(phase*120+1)/121:0
        if(phase>=1)driver.wiperReturnAt=started+time-phase+1
      }
      driver.tick(1/120,{throttle:0.8,brake:0,steer:0})
      if(driver.dryingForce>0)frames.push(frame)
    }
    assert(Math.abs(renderCount-30*refresh)<=2)
    assert.deepEqual(frames,Array.from({length:144},(_,index)=>index<72?1608+index:3216+index))
  }
  console.log(`Supra player drying frames matched across ${refreshRates.length} wiper update rates from 15 to 144 Hz`)
  const session=makeTrial(37,straight),opponent=session.rivals[0]
  Object.assign(opponent,{discDryTime:0,plan:60,pace:1})
  for(const wheel of opponent.wheels)Object.assign(wheel,{rotorFilm:0,brakeTemp:80})
  let activeFrames=0,intervals=0,wasDrying=false,rotorWork=0
  for(let frame=0;frame<35*120;frame++){
    session.clock+=1/120
    session.updateOpponents(1/120)
    const applying=opponent.dryingForce>1e-6
    if(applying){
      activeFrames++
      if(!wasDrying)intervals++
      const friction=total(opponent,'brakeHeat')
      near(friction+total(opponent,'brakeSlipPower'),opponent.brakeForce*opponent.travelSpeed)
      rotorWork+=friction/120
    }
    wasDrying=applying
  }
  assert.equal(intervals,2)
  assert.equal(activeFrames,144)
  assert(rotorWork>0)
  console.log(`Supra wet straight: ${activeFrames} rival drying frames, ${rotorWork.toFixed(2)} J friction work`)
  process.exit()
}
if(process.argv.includes('--brake-wake')){
  let samples=0
  const near=(value,target,limit=1e-8)=>assert(Math.abs(value-target)<limit,`${value} versus ${target}`)
  for(const car of cars)for(const wet of [false,true]){
    const sim=new Drive(path,car,{wet,race:true}),rival=sim.rivals[0]
    assert.equal(rival.setup,sim.setup)
    assert.equal(rival.settings,sim.settings)
    for(const driver of [sim,rival])for(const front of [false,true]){
      const run=(speed,rimSpeed,draft)=>{
        const wheel={...driver.wheels[front?0:2],rollingSpeed:speed,rimSpeed,water:0,brakeHeat:0,tyreHeat:0,
          temperature:40,brakeTemp:wet?40:620,rotorFilm:wet?0.9:0}
        driver.draft=draft
        heat(driver,1/120,wheel)
        return wheel
      }
      for(const [speed,rimSpeed] of [[0,0],[0,52],[52,0],[52,52],[52,-52]]){
        const clean=run(speed,rimSpeed,0),partial=run(speed,rimSpeed,0.5),full=run(speed,rimSpeed,1)
        const equivalent=run(speed*Math.sqrt(0.72),rimSpeed,0)
        near(full.brakeTemp,equivalent.brakeTemp)
        near(full.rotorFilm,equivalent.rotorFilm)
        if(!speed){
          near(full.brakeTemp,clean.brakeTemp)
          near(full.rotorFilm,clean.rotorFilm)
        }else{
          assert(full.brakeTemp>partial.brakeTemp&&partial.brakeTemp>clean.brakeTemp)
          if(wet)assert(full.rotorFilm>partial.rotorFilm&&partial.rotorFilm>clean.rotorFilm)
        }
        samples++
      }
    }
  }
  console.log(`${samples} wake tests passed stationary, rotating, locked and reverse wheels in dry and wet weather`)
  let driftTrials=0
  for(const id of [1,37,46,58])for(const wet of [false,true])for(const draft of [0,0.8]){
    const sim=new Drive(path,cars[id],{wet,race:true}),rival=sim.rivals[0]
    const trial=(driver,source,speed,water=0)=>{
      const wheel={...source,temperature:40,brakeTemp:wet?40:620,rollingSpeed:speed,rimSpeed:0,
        tyreHeat:0,brakeHeat:0,rotorFilm:wet?0.8:0,brakeDust:0.6,water}
      heat(driver,1/120,wheel)
      return wheel
    }
    for(const [speed,lat,yawRate] of [[32,0,0],[-16,0,0],[0,25,0],[0,0,1.2],[42,-13,-0.8],[-12,7,0.95]]){
      const heading=0.32,cosine=Math.cos(heading),sine=Math.sin(heading)
      Object.assign(sim,{speed,lat,yawRate,draft})
      Object.assign(rival,{speed:speed*cosine-lat*sine,sideSpeed:lat*cosine+speed*sine,heading,yawRate,draft})
      for(const wheel of sim.wheels){
        const hubSpeed=Math.sqrt((speed-yawRate*wheel.offset)**2+(lat+yawRate*wheel.arm)**2)
        const straight={setup:sim.setup,settings:sim.settings,draft}
        const reference=trial(straight,wheel,hubSpeed)
        for(const driver of [sim,rival]){
          const steer=wheel.front?0.41:0
          const rolling=(speed-yawRate*wheel.offset)*Math.cos(steer)+(lat+yawRate*wheel.arm)*Math.sin(steer)
          const moving=trial(driver,{...wheel,steer},Math.abs(rolling))
          near(reference.brakeTemp,moving.brakeTemp)
          near(reference.rotorFilm,moving.rotorFilm)
          if(wet){
            const puddle=trial(driver,{...wheel,steer},Math.abs(rolling),0.6)
            const expected=trial(straight,wheel,hubSpeed,0.6)
            near(puddle.brakeDust,0.6*Math.exp(-hubSpeed/(120*1160)))
            near(puddle.rotorFilm,expected.rotorFilm)
            near(puddle.brakeTemp,expected.brakeTemp)
            assert(puddle.rotorFilm>moving.rotorFilm)
            const lifted=trial(driver,{...wheel,load:0,steer},Math.abs(rolling),0.6)
            near(lifted.brakeDust,moving.brakeDust)
            near(lifted.rotorFilm,moving.rotorFilm)
          }
          driftTrials++
        }
      }
    }
  }
  console.log(`${driftTrials} sliding and yawing brake airflow trials matched local wheel velocity`)
  for(const id of [1,37,49,58])for(const frequency of [60,120,240])for(const gap of [-12,12]){
    const sim=new Drive(path,cars[id],{race:true}),rival=sim.rivals[0],dt=1/frequency
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.limits.fill(120)
    Object.assign(sim,{progress:100,speed:62,clock:2,side:0})
    Object.assign(rival,{distance:100+gap,speed:62,side:0,heading:0,plan:10,target:0})
    const initial=620
    for(const driver of [sim,rival])for(const wheel of driver.wheels)Object.assign(wheel,{temperature:40,brakeTemp:initial})
    sim.updateOpponents(dt)
    contactPatch(sim,dt,point(0),0,0)
    assert(gap>0?sim.draft>0&&rival.draft===0:rival.draft>0&&sim.draft===0)
    for(const driver of [sim,rival])for(const wheel of driver.wheels){
      const reference={...wheel,temperature:40,brakeTemp:initial}
      heat(driver,dt,reference)
      near(reference.brakeTemp,wheel.brakeTemp)
    }
  }
  console.log('Player and rival changed leader at 12 m spacing, each retained its own wake at 60/120/240 Hz')
  const {brakeCapacity}=runtime.exports
  for(const id of [1,37,49,58]){
    let reference
    for(const frequency of [60,120,240]){
      const trial=draft=>{
        const sim=new Drive(path,cars[id],{}),wheel=sim.wheels[0]
        const {brakes}=sim.setup
        sim.draft=draft
        Object.assign(wheel,{brakeTemp:brakes.fade+brakes.range*0.8,temperature:65,rollingSpeed:60,rimSpeed:60,tyreHeat:0,brakeHeat:0})
        for(let frame=0;frame<frequency*2;frame++)heat(sim,1/frequency,wheel)
        const early=[wheel.brakeTemp,brakeCapacity(brakes,wheel)]
        let recovered=0
        if(id===1){
          const rotor={...wheel}
          while(rotor.brakeTemp>brakes.fade&&recovered<frequency*30){
            heat(sim,1/frequency,rotor)
            recovered++
          }
          assert.equal(brakeCapacity(brakes,rotor),1)
        }
        for(let frame=0;frame<frequency*4;frame++)heat(sim,1/frequency,wheel)
        const later=[wheel.brakeTemp,brakeCapacity(brakes,wheel)]
        for(let frame=0;frame<frequency*2;frame++)heat(sim,1/frequency,wheel)
        return [...early,...later,wheel.brakeTemp,brakeCapacity(brakes,wheel),recovered/frequency]
      }
      const clean=trial(0),wake=trial(0.8)
      assert(wake[0]>clean[0]&&wake[1]<clean[1],`${cars[id].name} ${frequency} Hz clean ${clean.join('/')} wake ${wake.join('/')}`)
      assert(wake[2]>clean[2]&&wake[3]<=clean[3])
      assert(wake[4]>clean[4]&&wake[5]<=clean[5])
      if(id===1){
        assert(wake[3]<=1&&wake[3]>wake[1])
        assert(wake[6]>clean[6]&&clean[6]>0)
        assert(wake[5]>wake[3]&&wake[5]<=1)
      }
      const profile=[clean,wake]
      reference??=profile
      for(const [run,readings] of profile.entries()){
        for(const [index,value] of readings.entries()){
          const limit=index===6?1/60+1e-8:index%2===0?0.1:0.0005
          near(value,reference[run][index],limit)
        }
      }
      if(frequency===120)console.log(`${cars[id].name} at 60 m/s in 80% wake for 2 and 6 s: ${(wake[0]-clean[0]).toFixed(2)}/${(wake[2]-clean[2]).toFixed(2)} °C hotter, ${((clean[1]-wake[1])*100).toFixed(2)}/${((clean[3]-wake[3])*100).toFixed(2)} points less brake capacity`)
    }
  }
  process.exit()
}
function evaporationHeat(temperature,boilingPoint=99.9743){
  const liquid=[209.342,230.256,251.180,272.116,293.065,314.030,335.012,356.015,377.039,398.089,419.166,440.274]
  const vapour=[2591.29,2600.09,2608.83,2617.50,2626.10,2634.60,2643.02,2651.33,2659.53,2667.61,2675.57,2683.39]
  const water=Math.max(50,Math.min(temperature,boilingPoint)),index=Math.floor(water/5)-10
  const weight=(water-50-index*5)/5
  const enthalpy=table=>table[index]*(1-weight)+table[index+1]*weight
  return (enthalpy(vapour)-enthalpy(liquid))*1000
}
if(process.argv.includes('--brake-altitude')){
  const saturation=temperature=>{
    const fraction=1-temperature/647.096
    const logPressure=-7.85951783*fraction+1.84408259*fraction**1.5-11.7866497*fraction**3+22.6807411*fraction**3.5-15.9618719*fraction**4+1.80122502*fraction**7.5
    return 22064*Math.exp(647.096/temperature*logPressure)
  }
  let samples=0,largestDeviation=0,largestEnergyError=0,refills=0,refillError=0
  const referenceBoiling=373.1243
  for(const {id} of tracks)for(const car of [cars[1],cars[37],cars[49],cars[58]]){
    const circuit={...path,track:{...track,id}},sim=new Drive(circuit,car,{wet:true,race:true})
    const {brakes,atmosphereKPa}=sim.setup
    const elevation=venueElevations[id]??0
    const pressure=101.325*(1-elevation*0.0065/288.15)**5.25588
    assert(Math.abs(pressure-atmosphereKPa)<1e-8)
    for(const driver of [sim,sim.rivals[0]])for(const source of [driver.wheels[0],driver.wheels[2]]){
      const drum=!source.front&&brakes.drumRear
      const area=drum?brakes.liningArea:source.front?brakes.frontArea:brakes.rearArea
      const capacity=testRotorCapacity(brakes,source.front)
      const reference={...source,temperature:35,brakeTemp:100,rollingSpeed:0,rimSpeed:0,brakeHeat:0,tyreHeat:0,rotorFilm:1,water:0}
      heat(driver,1/120,reference)
      const localBoiling=referenceBoiling-273.15+40-100*(-120*Math.log(reference.rotorFilm)-0.08)/3.1
      for(const frequency of [60,120,240])for(const temperature of [45,59,62,69,72,78,82,86,90,93,97,100,155,170]){
        const dry={...source,temperature:35,brakeTemp:temperature,rollingSpeed:0,rimSpeed:0,brakeHeat:0,tyreHeat:0,rotorFilm:0,water:0}
        const wet={...dry,rotorFilm:1}
        heat(driver,1/frequency,dry)
        heat(driver,1/frequency,wet)
        const rate=-frequency*Math.log(wet.rotorFilm)-0.08
        if(temperature===45)assert(Math.abs(rate)<1e-10)
        if(temperature===59&&elevation>500)assert(rate>0)
        if(temperature===59&&elevation<=100)assert(Math.abs(rate)<1e-10)
        if(temperature===100){
          const boiling=temperature+40-100*rate/3.1
          if(elevation===0)assert(Math.abs(boiling-100)<1e-8)
          if(elevation<0)assert(boiling>100)
          const deviation=Math.abs(saturation(boiling-100+referenceBoiling)-pressure)
          largestDeviation=Math.max(largestDeviation,deviation)
          assert(deviation<0.01,`${id}: ${deviation} kPa`)
        }
        if(temperature===170)assert(Math.abs(rate-3.1)<1e-10)
        const expected=(1-wet.rotorFilm)*rate/(rate+0.08)*area*0.008*evaporationHeat(temperature,localBoiling)
        largestEnergyError=Math.max(largestEnergyError,Math.abs(thermalChange(brakes,wet.brakeTemp,dry.brakeTemp)*capacity-expected))
        if(temperature>=90&&temperature<=100){
          const initial=0.5
          const moving={...source,temperature,brakeTemp:temperature,rollingSpeed:30,rimSpeed:0,brakeHeat:0,tyreHeat:0,
            rotorFilm:initial,water:0.55,load:source.staticLoad}
          heat(driver,1/frequency,moving)
          const intake=(drum?0.058:0.58)*(145-temperature)/90
          const expulsion=0.08+30*(drum?0.005:0.008)
          const seconds=(initial-moving.rotorFilm+intake/frequency)/(intake+rate+expulsion)
          const liquid=area*0.008*(moving.rotorFilm-initial+(rate+expulsion)*seconds)
          const sensible=liquid*4180*(Math.min(temperature,localBoiling)-sim.setup.roadTemperature)
          const latent=rate*seconds*area*0.008*evaporationHeat(temperature,localBoiling)
          const scale=source.front?brakes.frontScale:brakes.rearScale
          const airflow=sim.setup.densityRatio*45*(30/45)**0.8*(drum?0.62:1)
          const cooling=scale*(16+1.18*airflow*brakes.cooling*testVentilation(car.id,true,source.front,id))*(temperature-sim.setup.roadTemperature)
          const radiation=radiatedPower(brakes,source.front,temperature,sim.setup.roadTemperature)
          const removed=capacity*thermalChange(brakes,moving.brakeTemp,temperature)
          refillError=Math.max(refillError,Math.abs(removed-sensible-latent-(cooling+radiation)/frequency))
          assert(sensible>0&&latent>0)
          refills++
        }
        samples++
      }
    }
  }
  assert(largestEnergyError<1e-8)
  assert(refills===tracks.length*4*2*2*3*4&&refillError<1e-8)
  console.log(`${refills} altitude-sensitive refill heat balances, peak energy residual ${refillError.toExponential(2)} J`)
  console.log(`${samples} pressure-sensitive evaporation trials; peak difference from IAPWS ${largestDeviation.toExponential(3)} kPa, peak latent energy residual ${largestEnergyError.toExponential(2)} J`)
  process.exit()
}
function testDuctScale(id,venue){
  if(![1,2,4].includes(id))return 1
  if(['MX','SG','AE','CA'].includes(venue))return 1.25
  return ['BR','GB','JP'].includes(venue)?0.75:1
}
function testVentilation(id,wet,front,venue){
  const pair=[1,2,4].includes(id)?[0.18,0.054]:id===7?[0.14,0.042]:[6,8,9].includes(id)?[0.042,0.14]:null
  return pair?pair[front?0:1]*(wet?0.32:1)*testDuctScale(id,venue):1
}
function expectedRotorPump(id,brakes,front){
  const axle=front?0:1,diameter=brakes.discs[axle]
  if(!front&&id===58)return diameter/2000*0.15
  if(!front&&[39,55,57,59].includes(id))return diameter/2000*0.24
  const specification=[1,2].includes(id)?[1050,900,3]:id===4?[1470,900,2.5]:[6,7,8,9].includes(id)?[432,432,5.6]:null
  const base=diameter/2000*0.55
  if(!specification)return base
  const ports=specification[axle]*Math.PI*(specification[2]/2)**2
  const surface=Math.PI*diameter*brakes.thickness[axle]
  const reference=1050*Math.PI*1.5**2/(Math.PI*328*32)
  return base*ports/surface/reference
}
if(process.argv.includes('--carbon-ducts')){
  let cases=0,temperatureDrift=0
  for(const id of [1,2,4,6,7,8,9])for(const wet of [false,true]){
    const car=cars[id]
    for(const venue of ['CA','AE','MX','SG','GB','JP','BR','IT']){
      const circuit={...path,track:{...track,id:venue}}
      const sim=new Drive(circuit,car,{race:true,wet}),{brakes}=sim.setup
      const scale=testDuctScale(id,venue)
      for(const corner of [0,2]){
        const front=corner===0,duct=front?brakes.frontDuct:brakes.rearDuct
        assert(Math.abs(duct-testVentilation(id,false,front,venue))<1e-10)
        const standard={...sim.setup,brakes:{...brakes,frontDuct:brakes.frontDuct/scale,rearDuct:brakes.rearDuct/scale}}
        let baseline
        for(const frequency of [60,120,240]){
          const cycle=(driver,setup)=>{
            const wheel={...driver.wheels[corner],rollingSpeed:60,rimSpeed:60,brakeTemp:700,temperature:60,tyreHeat:0,brakeHeat:0,water:wet?0.55:0}
            const air={setup,settings:driver.settings,speed:60}
            let loss=0
            for(let frame=0;frame<frequency*10;frame++){
              heat(air,1/frequency,wheel)
              loss+=wheel.brakeHeatLoss
            }
            const stored=testRotorCapacity(brakes,front)*thermalChange(brakes,wheel.brakeTemp,700)
            assert(Math.abs(loss-stored)<0.001)
            return wheel.brakeTemp
          }
          const configured=cycle(sim,sim.setup),control=cycle(sim,standard)
          assert.equal(configured,cycle(sim.rivals[0],sim.setup))
          assert.equal(Math.sign(control-configured),Math.sign(scale-1))
          baseline??=configured
          temperatureDrift=Math.max(temperatureDrift,Math.abs(configured-baseline))
          cases++
          if(id===1&&front&&!wet&&frequency===120)console.log(venue+' RB19 front after 10 s, venue '+configured.toFixed(2)+' C, standard '+control.toFixed(2)+' C')
        }
      }
    }
  }
  assert(temperatureDrift<0.1)
  console.log(cases+' venue duct trials, maximum temperature drift '+temperatureDrift.toFixed(3)+' C')
  process.exit()
}
if(process.argv.includes('--brake-conduction')){
  let trials=0,largestError=0
  for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{wet,race:true})
    const {brakes,roadTemperature:ambient}=sim.setup
    for(const driver of [sim,sim.rivals[0]])for(const source of [driver.wheels[0],driver.wheels[2]]){
      const capacity=testRotorCapacity(brakes,source.front),scale=source.front?brakes.frontScale:brakes.rearScale
      for(const [disc,tyre] of [[ambient,ambient],[ambient,125],[ambient+0.001,ambient],[105,135],[450,55],[1190,ambient]]){
        const wheel={...source,temperature:tyre,innerTemp:tyre,outerTemp:tyre,brakeTemp:disc,
          rollingSpeed:0,rimSpeed:0,brakeHeat:0,tyreHeat:0,water:0,rotorFilm:0}
        let transfer=0,discLoss=0,tyreLoss=0
        for(let frame=0;frame<frequency;frame++){
          transfer+=(wheel.brakeTemp-wheel.temperature)*1.04/frequency
          discLoss+=(scale*16*(wheel.brakeTemp-ambient)+radiatedPower(brakes,wheel.front,wheel.brakeTemp,ambient))/frequency
          tyreLoss+=15*(wheel.temperature-ambient)/frequency
          heat(driver,1/frequency,wheel)
          assert(wheel.brakeTemp>=ambient&&wheel.temperature>=ambient)
        }
        const discChange=capacity*thermalChange(brakes,disc,wheel.brakeTemp)
        const tyreChange=10400*(wheel.temperature-tyre)
        largestError=Math.max(largestError,Math.abs(discChange+discLoss+transfer),Math.abs(tyreChange+tyreLoss-transfer))
        if(disc===ambient&&tyre>ambient)assert(transfer<0&&discChange>0)
        if(tyre===ambient&&disc>ambient)assert(transfer>0&&tyreChange>0)
        trials++
      }
    }
  }
  assert(largestError<0.001)
  console.log(trials+' stationary two-way brake and tyre heat trials, largest energy imbalance '+largestError.toExponential(3)+' J')
  process.exit()
}
if(process.argv.includes('--brake-thermal')){
  let samples=0,maxResidual=0
  for(const car of cars)for(const wet of [false,true]){
    const sim=new Drive(path,car,{wet,race:true})
    for(const driver of [sim,sim.rivals[0]])for(const wheel of [driver.wheels[0],driver.wheels[2]]){
      const {brakes,roadTemperature:ambient,densityRatio}=driver.setup
      const capacity=testRotorCapacity(brakes,wheel.front)
      const scale=wheel.front?brakes.frontScale:brakes.rearScale
      const drum=car.id===58&&!wheel.front
      const duct=drum?0.62:1
      const pump=expectedRotorPump(car.id,brakes,wheel.front)
      assert(Math.abs(pump-(wheel.front?brakes.frontPump:brakes.rearPump))<1e-12)
      for(const initial of [ambient,426.84,540,726.88,768.83,768.88,826.87,1050,1188])for(const [speed,rimSpeed] of [[0,0],[0,45],[15,15],[45,0],[45,45],[45,-45],[90,90]])for(const input of [0,240000]){
        const spray=wet?1:0
        Object.assign(wheel,{temperature:ambient,brakeTemp:initial,rollingSpeed:speed,rimSpeed,brakeHeat:input,tyreHeat:0,
          load:wheel.staticLoad,water:0.55*spray,suspensionDamage:0,rotorFilm:0})
        const spinRate=rimSpeed/wheel.rollingRadius
        heat(driver,1/120,wheel)
        const rotorHeat=thermalChange(brakes,initial,wheel.brakeTemp)
        const heatChange=capacity*rotorHeat+10400*(wheel.temperature-ambient)
        const airflow=Math.sqrt(speed**2+(spinRate*pump)**2)
        const forced=brakes.cooling*45*(airflow/45)**0.8*densityRatio*duct*testVentilation(car.id,wet,wheel.front)*(1+0.18*spray)
        const cooling=scale*(initial-ambient)*(16+forced)+radiatedPower(brakes,wheel.front,initial,ambient)
        const residual=Math.abs(0.75*input-120*heatChange-cooling)
        assert(residual<1e-6,`${car.name} ${initial} °C ${speed} m/s ${input} W: ${residual} W`)
        maxResidual=Math.max(maxResidual,residual)
        samples++
      }
    }
  }
  console.log(`${samples} player and opponent brake heat balances passed, largest residual ${maxResidual.toExponential(2)} W`)
  let ramps=0,maxEnergyError=0
  for(const id of [0,1,3,6,11,23,31,38,39,45,48,58,60])for(const frequency of [60,120,240]){
    const sim=new Drive(path,cars[id],{wet:false}),wheel=sim.wheels[0],{brakes,roadTemperature:ambient}=sim.setup
    const thermalCapacity=testRotorCapacity(brakes,true)
    const dt=1/frequency
    Object.assign(wheel,{temperature:ambient,brakeTemp:ambient,rollingSpeed:0,rimSpeed:0,
      brakeHeat:300000,tyreHeat:0,rotorFilm:0,load:wheel.staticLoad})
    let totalDiscEnergy=0,peak=0
    for(let frame=0;frame<frequency*240;frame++){
      const previous=wheel.brakeTemp
      if(previous>=950)wheel.brakeHeat=0
      const natural=brakes.frontScale*16*(previous-ambient)
      const conduction=(previous-wheel.temperature)*1.04
      totalDiscEnergy+=dt*(0.75*wheel.brakeHeat-natural-conduction-radiatedPower(brakes,true,previous,ambient))
      heat(sim,dt,wheel)
      peak=Math.max(peak,wheel.brakeTemp)
      const stored=thermalCapacity*thermalChange(brakes,ambient,wheel.brakeTemp)
      maxEnergyError=Math.max(maxEnergyError,Math.abs(stored-totalDiscEnergy))
      if(!wheel.brakeHeat&&wheel.brakeTemp<690)break
    }
    assert(peak>=950&&wheel.brakeTemp<690&&wheel.temperature>ambient)
    ramps++
  }
  assert(maxEnergyError<0.02&&ramps===39)
  console.log(`${ramps} iron, carbon and ceramic heating and cooling ramps, largest residual ${maxEnergyError.toExponential(2)} J`)
  let overloads=0,largestExcessError=0
  for(const car of [cars[1],cars[37],cars[46],cars[58]])for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{race:true}),dt=1/frequency
    const {brakes,roadTemperature}=sim.setup
    for(const driver of [sim,sim.rivals[0]])for(const wheel of [driver.wheels[0],driver.wheels[2]]){
      const initial=1189,capacity=testRotorCapacity(brakes,wheel.front)
      Object.assign(wheel,{temperature:50,brakeTemp:initial,rollingSpeed:0,rimSpeed:0,tyreHeat:0,brakeHeat:0})
      let net=0,excess=0
      for(let frame=0;frame<frequency*8;frame++){
        wheel.brakeHeat=frame<frequency/4?300000:0
        const natural=16*(wheel.front?brakes.frontScale:brakes.rearScale)*(wheel.brakeTemp-roadTemperature)
        const conduction=1.04*(wheel.brakeTemp-wheel.temperature)
        net+=dt*(0.75*wheel.brakeHeat-natural-conduction-radiatedPower(brakes,wheel.front,wheel.brakeTemp,roadTemperature))
        heat(driver,dt,wheel)
        assert(wheel.brakeTemp<=1190)
        const stored=thermalChange(brakes,initial,wheel.brakeTemp)*capacity+(wheel.brakeExcess??0)
        largestExcessError=Math.max(largestExcessError,Math.abs(stored-net))
        if(wheel.brakeExcess){
          assert.equal(wheel.brakeTemp,1190)
          assert(wheel.brakeHeat?wheel.brakeExcess>excess:wheel.brakeExcess<excess)
          excess=wheel.brakeExcess
        }else if(excess&&wheel.brakeTemp<initial)break
      }
      assert(excess>0&&wheel.brakeExcess===0&&wheel.brakeTemp<initial)
      overloads++
    }
  }
  assert(largestExcessError<0.001)
  console.log(`${overloads} brake temperature limit crossings retained excess energy, largest residual ${largestExcessError.toExponential(2)} J`)
  let films=0,coldSpray=0
  for(const car of cars){
    const sim=new Drive(path,car,{wet:true})
    const {brakes}=sim.setup
    for(const wheel of [sim.wheels[0],sim.wheels[2]]){
      const capacity=testRotorCapacity(brakes,wheel.front)
      const diameter=brakes.discs[wheel.front?0:1]/1000
      const drum=brakes.drumRear&&!wheel.front
      const surface=drum?Math.PI*diameter*0.055:Math.PI*(diameter**2-(diameter*0.47)**2)/2
      for(const temperature of [55,200])for(const frequency of [60,120,240])for(const braking of [false,true]){
        const dry={...wheel,temperature:55,brakeTemp:temperature,rollingSpeed:30,rimSpeed:30,rotorFilm:0,water:0,
          brakeHeat:braking?wheel.staticLoad*12:0,tyreHeat:0}
        const wet={...dry,rotorFilm:1}
        heat(sim,1/frequency,dry)
        heat(sim,1/frequency,wet)
        const vapor=temperature>60?3.1:0
        const loss=vapor+0.08+(drum?0.005:0.019)*30+(braking?14:0)
        const latent=surface*0.008*evaporationHeat(temperature)*(1-Math.exp(-loss/frequency))*vapor/loss
        assert(Math.abs(thermalChange(brakes,wet.brakeTemp,dry.brakeTemp)*capacity-latent)<1e-8)
        assert(Math.abs(wet.rotorFilm-Math.exp(-loss/frequency))<1e-12)
        films++
      }
      const drumRate=drum?0.058:0.58
      const pickup=drumRate*0.5
      const vapor=3.1*0.40,loss=pickup+vapor+0.08+(drum?0.005:0.019)*30
      const equilibrium=pickup/loss
      const trial={...wheel,temperature:55,brakeTemp:100,rollingSpeed:30,rimSpeed:30,load:wheel.staticLoad,water:0.55,tyreHeat:0,brakeHeat:0}
      const saturated={...trial,rotorFilm:equilibrium},empty={...trial,rotorFilm:0}
      heat(sim,1/120,saturated)
      heat(sim,1/120,empty)
      const liquidHeat=4180*(99.9743-sim.setup.roadTemperature)
      const difference=surface*0.008*(evaporationHeat(100)*vapor-liquidHeat*pickup)*equilibrium*(1-Math.exp(-loss/120))/loss
      assert(Math.abs(thermalChange(brakes,saturated.brakeTemp,empty.brakeTemp)*capacity-difference)<1e-8)
      assert(Math.abs(saturated.rotorFilm-equilibrium)<1e-12)
      films++
      for(const frequency of [60,120,240])for(const rotorFilm of [0,0.5,1]){
        const cold={...trial,brakeTemp:55,rotorFilm}
        const ambient=sim.setup.roadTemperature
        const forced=brakes.cooling*45*(Math.hypot(30,30*(wheel.front?brakes.frontPump:brakes.rearPump)/wheel.rollingRadius)/45)**0.8
        const air=(55-ambient)*(wheel.front?brakes.frontScale:brakes.rearScale)*(16+forced*sim.setup.densityRatio*(drum?0.62:1)*testVentilation(car.id,true,wheel.front)*1.18)
        const rate=0.08+(drum?0.005:0.019)*30
        heat(sim,1/frequency,cold)
        const removed=(rotorFilm-cold.rotorFilm+drumRate/frequency)*rate/(drumRate+rate)
        const received=cold.rotorFilm-rotorFilm+removed
        const sensible=received*surface*0.008*4180*(55-ambient)
        const measured=thermalChange(brakes,cold.brakeTemp,55)*capacity-(air+radiatedPower(brakes,wheel.front,55,ambient))/frequency
        assert(sensible>0&&Math.abs(sensible-measured)<1e-8,`${car.name} ${frequency} Hz water heating ${sensible} J versus ${measured} J`)
        coldSpray++
      }
    }
  }
  console.log(`${films} wet brake heat checks separated evaporation, pickup and mechanical removal`)
  console.log(`${coldSpray} partially wetted brake checks matched incoming water sensible heat`)
  const {brakeCapacity}=runtime.exports
  let recoveries=0
  for(const id of [31,38,39,58])for(const frequency of [60,120,240]){
    const sim=new Drive(path,cars[id],{wet:true})
    const {brakes}=sim.setup
    for(const wheel of [sim.wheels[0],sim.wheels[2]]){
      const coast={...wheel,brakeTemp:55,rollingSpeed:20,rimSpeed:0,brakeHeat:0,tyreHeat:0,rotorFilm:1,water:0}
      const locked={...coast,brakeHeat:wheel.staticLoad*12}
      const forward={...locked,rimSpeed:1},reverse={...locked,rimSpeed:-1},rolling={...locked,rimSpeed:20}
      for(const trial of [coast,locked,forward,reverse,rolling])heat(sim,1/frequency,trial)
      assert.equal(locked.rotorFilm,coast.rotorFilm)
      assert.equal(forward.rotorFilm,reverse.rotorFilm)
      assert(rolling.rotorFilm<forward.rotorFilm&&forward.rotorFilm<locked.rotorFilm)
      const run=(duration,from,to,braking,water=0)=>{
        const frames=Math.round(frequency*duration),dt=duration/frames
        for(let frame=0;frame<frames;frame++){
          const speed=from+(to-from)*(frame+0.5)/frames
          wheel.rollingSpeed=wheel.rimSpeed=speed
          wheel.water=water
          wheel.brakeHeat=braking?wheel.staticLoad*3.048*speed/9.81:0
          heat(sim,dt,wheel)
        }
      }
      Object.assign(wheel,{brakeTemp:40,temperature:40,tyreHeat:0,load:wheel.staticLoad})
      run(120,2.2352,2.2352,false,1)
      assert(wheel.rotorFilm>0)
      const initial=brakeCapacity(brakes,wheel)
      let previous=initial
      for(let stop=0;stop<5;stop++){
        run(4,stop?0:2.2352,13.4112,false)
        run(4.4,13.4112,0,true)
        const capacity=brakeCapacity(brakes,wheel)
        assert(capacity>=previous)
        previous=capacity
      }
      assert(previous>initial&&previous>0.999)
      recoveries++
    }
  }
  console.log(`${recoveries} wet brake recovery cycles passed locked, forward and reverse rotor comparisons`)
  process.exit()
}
if(process.argv.includes('--carbon-stops')){
  let trials=0,worst=0,worstShare=0
  for(const id of [1,2,4,6,7,8,9])for(const wet of [false,true]){
    const car=cars[id],target=80/3.6
    let reference
    for(const frequency of [60,120,240]){
      const run=condition=>{
        const sim=new Drive(path,car,{wet,stability:true,assist:false})
        const {brakes}=sim.setup,dt=1/frequency
        const start=condition==='cold'?80:condition==='hot'?brakes.fade+brakes.range:brakes.warmup.initial
        const net=[0,0,0,0]
        let frontWork=0,rearWork=0,recovered=0
        sim.speed=160/3.6
        sim.started=true
        for(const wheel of sim.wheels)wheel.brakeTemp=start
        for(let frame=0;frame<frequency*12;frame++){
          const before=sim.speed,distance=sim.progress
          sim.tick(dt,{brake:0.32})
          const fraction=sim.speed<=target?(before-target)/(before-sim.speed):1
          let regenerated=0
          for(const wheel of sim.wheels){
            const recovery=wheel.recoveryForce*wheel.signedSpeed
            assert(recovery>=0&&wheel.brakeHeat>=0)
            if(wheel.front!==sim.energy.frontMotor)assert.equal(recovery,0)
            regenerated+=recovery
            const work=(wheel.brakeHeat+recovery)*dt*fraction
            if(wheel.front)frontWork+=work
            else rearWork+=work
            net[wheel.corner]+=0.75*wheel.brakeHeat*dt-wheel.brakeHeatLoss
            const stored=testRotorCapacity(brakes,wheel.front)*thermalChange(brakes,start,wheel.brakeTemp)+(wheel.brakeExcess??0)
            assert(Math.abs(stored-net[wheel.corner])<0.001)
          }
          assert(Math.abs(sim.energy.regenKW*1000-0.88*regenerated)<1e-6)
          recovered+=regenerated*dt*fraction
          if(sim.speed<=target){
            assert(sim.valid&&frontWork>0&&rearWork>0&&recovered>0)
            const share=frontWork/(frontWork+rearWork)
            return {distance:distance+(sim.progress-distance)*fraction,share,recovered}
          }
        }
        assert.fail(car.name+' did not reach 80 km/h')
      }
      const stops=['cold','ready','hot'].map(run)
      const distances=stops.map(stop=>stop.distance)
      const [cold,ready,hot]=distances
      assert(cold>ready&&hot>ready,car.name+' '+distances.join('/'))
      reference??=stops
      for(const [index,stop] of stops.entries()){
        worst=Math.max(worst,Math.abs(stop.distance/reference[index].distance-1))
        worstShare=Math.max(worstShare,Math.abs(stop.share-reference[index].share))
      }
      if(frequency===120)console.log(car.name+(wet?' wet ':' dry ')+distances.map(value=>value.toFixed(2)).join(' / ')+' m cold, ready, hot. Ready front work '+(stops[1].share*100).toFixed(2)+'%, mechanical regen '+(stops[1].recovered/1000).toFixed(1)+' kJ')
      trials+=distances.length
    }
  }
  assert(worst<0.005&&worstShare<0.0005)
  console.log(trials+' stops from 160 to 80 km/h, maximum distance spread '+(worst*100).toFixed(3)+'%, front share spread '+(worstShare*100).toFixed(3)+' percentage points')
  process.exit()
}
if(process.argv.includes('--carbon-pulses')){
  const {brakeCapacity}=runtime.exports
  let trials=0,peakError=0,drift=0,hot=0
  for(const id of [1,2,4,6,7,8,9])for(const wet of [false,true]){
    const car=cars[id],high=300/3.6,low=100/3.6,pulses=6
    const demand=0.5*car.mass*(high**2-low**2)*pulses
    let reference
    for(const frequency of [60,120,240]){
      const dt=1/frequency
      const run=charge=>{
        const sim=new Drive(path,car,{wet}),{energy,wheels}=sim,{brakes}=sim.setup
        const net=[0,0,0,0],peak=[0,0],initial=brakes.warmup.initial
        energy.soc=charge
        let mechanical=0,friction=0,minimum=1
        for(let pulse=0;pulse<pulses;pulse++)for(let frame=0;frame<frequency*13;frame++){
          const braking=frame<frequency*3
          const phase=braking?(frame+0.5)*dt/3:(frame+0.5-3*frequency)*dt/10
          sim.speed=braking?high-(high-low)*phase:low+(high-low)*phase
          const power=braking?car.mass*sim.speed*(high-low)/3:0
          for(const wheel of wheels){
            const request=power*(wheel.front?0.28:0.22)
            Object.assign(wheel,{rollingSpeed:sim.speed,rimSpeed:sim.speed,signedSpeed:sim.speed,shaftForce:0,shaftPower:0,
              brakeHeat:request,recoverable:request,tyreHeat:0,water:wet?0.55:0})
          }
          accountPower(sim,dt)
          for(const wheel of wheels){
            const recovery=wheel.recoveryForce*sim.speed,axle=wheel.front?0:1
            assert(Math.abs(wheel.brakeHeat+recovery-power*(wheel.front?0.28:0.22))<1e-6)
            mechanical+=recovery*dt
            friction+=wheel.brakeHeat*dt
            heat(sim,dt,wheel)
            net[wheel.corner]+=0.75*wheel.brakeHeat*dt-wheel.brakeHeatLoss
            peak[axle]=Math.max(peak[axle],wheel.brakeTemp)
            minimum=Math.min(minimum,brakeCapacity(brakes,wheel))
          }
        }
        for(const wheel of wheels){
          const stored=testRotorCapacity(brakes,wheel.front)*thermalChange(brakes,initial,wheel.brakeTemp)+(wheel.brakeExcess??0)
          peakError=Math.max(peakError,Math.abs(stored-net[wheel.corner]))
        }
        peakError=Math.max(peakError,Math.abs(friction+mechanical-demand),Math.abs(0.88*mechanical-energy.lapRecovered),
          Math.abs(0.88*mechanical-(energy.soc-charge)*energy.capacity))
        if(charge===1)assert(mechanical===0)
        else assert(mechanical>0)
        if(peak.some(value=>value>brakes.fade))hot++
        trials++
        return {peak,friction,mechanical,minimum,motor:energy.frontMotor?0:1}
      }
      const partial=run(0.25),limited=run(0.98),full=run(1)
      const {motor}=partial
      assert(partial.friction<limited.friction&&limited.friction<full.friction)
      assert(partial.peak[motor]<limited.peak[motor]&&limited.peak[motor]<full.peak[motor])
      assert.equal(partial.peak[1-motor],full.peak[1-motor])
      const samples=[partial,limited,full].flatMap(result=>result.peak)
      reference??=samples
      for(const [index,temperature] of samples.entries())drift=Math.max(drift,Math.abs(temperature-reference[index]))
      if(frequency===120)console.log(car.name+(wet?' wet ':' dry ')+[partial,limited,full].map(result=>result.peak[motor].toFixed(1)).join('/')+' C on recovery axle at 25/98/100% SOC, '+(partial.mechanical/1e6).toFixed(3)+' MJ extra friction at full charge, full-charge minimum capacity '+(full.minimum*100).toFixed(1)+'%')
    }
  }
  assert(peakError<0.001&&drift<0.5)
  console.log(trials+' repeated brake cycles, '+hot+' reached thermal fade, peak drift '+drift.toFixed(3)+' C, energy error '+peakError.toExponential(3)+' J')
  process.exit()
}
if(process.argv.includes('--carbon-balance')){
  const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-7,actual+' vs '+expected)
  let trials=0,mirrors=0
  for(const id of [1,2,4,6,7,8,9])for(const wet of [false,true])for(const frequency of [60,120,240]){
    const car=cars[id],dt=1/frequency
    const measure=(condition,transfer,soc)=>{
      const sim=new Drive(path,car,{wet,stability:false,assist:false})
      const {brakes}=sim.setup
      sim.energy.soc=soc
      sim.speed=160/3.6
      sim.longTransfer=transfer
      for(const wheel of sim.wheels){
        const selected=condition==='left'?wheel.corner===0:condition==='right'?wheel.corner===1:
          condition.startsWith('front')?wheel.front:condition.startsWith('rear')&&!wheel.front
        if(selected)wheel.brakeTemp=condition.endsWith('Hot')?brakes.fade+brakes.range:80
      }
      contactPatch(sim,dt,point(0),0,0.24)
      assert(!sim.abs)
      let frontForce=0,totalForce=0,regenerated=0,friction=0,frontLoad=0,totalLoad=0
      for(const wheel of sim.wheels){
        const recovery=wheel.recoveryForce*wheel.signedSpeed
        const force=(wheel.brakeHeat+recovery)/wheel.signedSpeed
        const drag=wheel.load*rollingResistance(sim,wheel)*Math.tanh(wheel.rollingSpeed*2.1)
        near(force,-wheel.forceLong*Math.cos(wheel.steer)-wheel.forceLat*Math.sin(wheel.steer)-drag)
        if(wheel.front){frontForce+=force;frontLoad+=wheel.load}
        totalLoad+=wheel.load
        totalForce+=force
        regenerated+=recovery
        friction+=wheel.brakeHeat
      }
      near(regenerated*0.88,sim.energy.regenKW*1000)
      if(soc===1)near(regenerated,0)
      else assert(regenerated>0)
      trials++
      return {share:frontForce/totalForce,load:frontLoad/totalLoad,totalForce,regenerated,friction,yaw:sim.yawRate,pull:sim.steeringPull}
    }
    let previous=0
    for(const transfer of [0,-8,-15]){
      const ready=measure('ready',transfer,0.5)
      near(ready.share,Math.max(0.362,Math.min(0.782,ready.load+0.015)))
      assert(ready.share>previous)
      previous=ready.share
      for(const condition of ['ready','frontCold','rearCold','frontHot','rearHot']){
        const partial=condition==='ready'?ready:measure(condition,transfer,0.5)
        const full=measure(condition,transfer,1)
        near(partial.share,full.share)
        near(partial.totalForce,full.totalForce)
        near(partial.friction+partial.regenerated,full.friction)
        if(condition.startsWith('front'))assert(partial.share<ready.share)
        if(condition.startsWith('rear'))assert(partial.share>ready.share)
      }
      const left=measure('left',transfer,0.5),right=measure('right',transfer,0.5)
      assert(left.yaw>0&&left.pull>0)
      near(left.yaw,-right.yaw)
      near(left.pull,-right.pull)
      near(left.totalForce,right.totalForce)
      mirrors++
    }
  }
  console.log(trials+' carbon brake load, axle temperature and charge tests, '+mirrors+' mirrored steering and yaw pairs passed')
  process.exit()
}
if(process.argv.includes('--carbon-yaw')){
  let pairs=0,maxHeatError=0,maxChargeError=0,peakDrift=0
  for(const id of [1,2,4,6,7,8,9])for(const wet of [false,true])for(const frequency of [60,120,240]){
    const car=cars[id],dt=1/frequency
    const run=(corner,hot,stability)=>{
      const sim=new Drive(path,car,{wet,stability,assist:false})
      const {brakes}=sim.setup,{energy,wheels}=sim
      const input={brake:0.46,wheelSteer:true}
      sim.started=true
      sim.speed=160/3.6
      const limit=Number.isFinite(energy.lapRegenLimit)
      if(limit)energy.lapRecovered=energy.lapRegenLimit-40000
      const initialCharge=energy.soc*energy.capacity,initialRecovery=energy.lapRecovered
      wheels[corner].brakeTemp=hot?brakes.fade+brakes.range:80
      const temperatures=wheels.map(wheel=>wheel.brakeTemp),net=[0,0,0,0]
      let recovered=0,peakYaw=0,peakPull=0,friction=0
      for(let frame=0;frame<frequency*6;frame++){
        sim.tick(dt,input)
        assert(sim.valid&&energy.driveKW===0)
        peakYaw=Math.max(peakYaw,Math.abs(sim.yawRate))
        peakPull=Math.max(peakPull,Math.abs(sim.steeringPull))
        for(const wheel of wheels){
          const index=wheel.corner
          recovered+=wheel.recoveryForce*wheel.signedSpeed*dt
          friction+=wheel.brakeHeat*dt
          net[index]+=0.75*wheel.brakeHeat*dt-wheel.brakeHeatLoss
          const stored=testRotorCapacity(brakes,wheel.front)*thermalChange(brakes,temperatures[index],wheel.brakeTemp)+(wheel.brakeExcess??0)
          maxHeatError=Math.max(maxHeatError,Math.abs(net[index]-stored))
        }
        maxChargeError=Math.max(maxChargeError,Math.abs(energy.soc*energy.capacity-initialCharge-recovered*0.88),
          Math.abs(energy.lapRecovered-initialRecovery-recovered*0.88))
        if(sim.speed<=80/3.6)break
      }
      assert(sim.speed<=80/3.6&&friction>0&&recovered>0&&peakYaw>0)
      if(limit)assert(energy.lapRecovered===energy.lapRegenLimit&&energy.regenKW===0)
      return {side:sim.side,peakYaw,peakPull,friction,recovered}
    }
    for(const axle of [0,2])for(const hot of [false,true]){
      const mirror=stability=>{
        const left=run(axle,hot,stability),right=run(axle+1,hot,stability)
        const drift=Math.abs(left.side+right.side)
        peakDrift=Math.max(peakDrift,drift)
        assert(left.side>0&&right.side<0,JSON.stringify({id,wet,frequency,axle,hot,stability,left,right}))
        if(!wet){
          assert(drift<1e-7)
          for(const key of ['peakYaw','peakPull','friction','recovered'])assert(Math.abs(left[key]-right[key])<1e-6)
        }
        pairs++
        return left
      }
      const free=mirror(false),controlled=mirror(true)
      assert(controlled.peakYaw<free.peakYaw&&controlled.side<free.side,JSON.stringify({id,wet,frequency,axle,hot,free,controlled}))
      if(frequency===120&&!wet&&[1,6].includes(id)&&axle===0)console.log(car.name+(hot?' hot':' cold')+' front left, offset '+free.side.toFixed(3)+' / '+controlled.side.toFixed(3)+' m with stability off / on')
    }
  }
  assert(maxHeatError<0.001&&maxChargeError<0.001)
  console.log(pairs+' opposed temperature pairs, maximum drift '+peakDrift.toFixed(5)+' m, heat residual '+maxHeatError.toExponential(3)+' J, charge residual '+maxChargeError.toExponential(3)+' J')
  process.exit()
}
if(process.argv.includes('--brake-warmup')){
  const {brakeCapacity}=runtime.exports
  let samples=0,cycles=0,overheated=0
  for(const car of cars)for(const wet of [false,true]){
    const sim=new Drive(path,car,{race:true,wet}),{brakes}=sim.setup
    const formula=[1,2,4].includes(car.id),prototype=[6,7,8,9].includes(car.id)
    const minimum=formula?350:prototype?250:0
    const initial=minimum?minimum+50:80
    for(const driver of [sim,sim.rivals[0]])for(const wheel of driver.wheels){
      assert.equal(wheel.brakeTemp,initial)
      assert.equal(brakeCapacity(brakes,wheel),1)
    }
    if(!minimum){
      assert.equal(brakeCapacity(brakes,{brakeTemp:20}),1)
      continue
    }
    assert.equal(brakes.warmup.minimum,minimum)
    const maximum=formula?1000:850
    const saturated=formula?1190:1096
    assert.equal(brakes.fade,maximum)
    assert.equal(brakes.fade+brakes.range,saturated)
    for(const rotorFilm of [0,0.5,1]){
      let previous=0
      for(let temperature=0;temperature<=minimum+50;temperature++){
        const capacity=brakeCapacity(brakes,{brakeTemp:temperature,rotorFilm})
        const phase=Math.min(1,temperature/minimum)
        const expected=1-(formula?0.18:0.12)*(1-3*phase**2+2*phase**3)
        assert(Math.abs(capacity-expected*(1-rotorFilm*0.16))<1e-10)
        assert(capacity>=previous-1e-12)
        previous=capacity
        samples++
      }
      for(let temperature=minimum+51;temperature<=1190;temperature++){
        const capacity=brakeCapacity(brakes,{brakeTemp:temperature,rotorFilm})
        const phase=Math.max(0,Math.min(1,(temperature-maximum)/(saturated-maximum)))
        const expected=1-0.294*phase**2*(3-2*phase)
        assert(Math.abs(capacity-expected*(1-rotorFilm*0.16))<1e-10)
        assert(capacity<=previous+1e-12)
        previous=capacity
        overheated++
      }
    }
    for(const corner of [0,2]){
      let reference
      for(const frequency of [60,120,240]){
        const cycle=driver=>{
          const wheel={...driver.wheels[corner],rollingSpeed:45,rimSpeed:45,tyreHeat:0,brakeHeat:0}
          for(let step=0;step<frequency*60;step++)heat(driver,1/frequency,wheel)
          const cold=brakeCapacity(brakes,wheel),cooled=wheel.brakeTemp
          assert(cold<1&&cooled<minimum)
          wheel.brakeHeat=testRotorCapacity(brakes,wheel.front)*140
          for(let step=0;step<frequency*4;step++)heat(driver,1/frequency,wheel)
          assert(wheel.brakeTemp>=minimum&&wheel.brakeTemp<brakes.fade)
          assert.equal(brakeCapacity(brakes,wheel),1)
          return [cooled,cold,wheel.brakeTemp]
        }
        const readings=cycle(sim)
        assert.deepEqual(readings,cycle(sim.rivals[0]))
        reference??=readings
        for(const [index,value] of readings.entries())assert(Math.abs(value-reference[index])<(index===1?0.001:0.2))
        cycles++
      }
    }
    sim.wheels[0].brakeTemp=80
    sim.reset()
    assert.equal(sim.wheels[0].brakeTemp,80)
    const stop=temperature=>{
      const trial=new Drive(path,car,{wet,stability:false})
      trial.speed=30
      for(const wheel of trial.wheels)wheel.brakeTemp=temperature
      contactPatch(trial,1/120,point(0),0,0.15)
      return -trial.accel
    }
    const ready=stop(initial)
    assert(ready>stop(80)&&ready>stop(saturated))
    assert.equal(ready,stop(maximum))
  }
  console.log(`${samples} carbon warm-up and ${overheated} operating and high-temperature samples, ${cycles} player and rival cooling and reheating cycles passed`)
  process.exit()
}
if(process.argv.includes('--racing-carbon')){
  const readings={}
  const enthalpy=[[350,487],[400,1039],[450,1667],[500,2365],[600,3943],[700,5716],[800,7637],[900,9672],
    [1000,11795],[1100,13989],[1200,16240],[1300,18539],[1400,20879]]
  let peakError=0
  const reference=new Drive(path,cars[1],{wet:true})
  const {brakes,roadTemperature}=reference.setup
  const capacity=brakes.capacity*brakes.frontVolume*1.09
  const start=25
  const loss=16*brakes.frontScale*(start-roadTemperature)+radiatedPower(brakes,true,start,roadTemperature)
  for(const [kelvin,joulesPerMole] of enthalpy){
    const wheel={...reference.wheels[0],temperature:start,brakeTemp:start,rollingSpeed:0,rimSpeed:0,water:0,brakeHeat:0,tyreHeat:0}
    wheel.brakeHeat=(joulesPerMole*capacity/14.623+loss)/0.75
    heat(reference,1,wheel)
    const deviation=Math.abs(wheel.brakeTemp+273.15-kelvin)
    assert(deviation<2,`Carbon enthalpy ${joulesPerMole} J/mol reached ${wheel.brakeTemp+273.15} K versus ${kelvin} K`)
    peakError=Math.max(peakError,deviation)
  }
  console.log(`${enthalpy.length} JANAF checks from 298.15 K, peak difference ${peakError.toFixed(3)} K`)
  for(const [id,[diameters,thickness]] of Object.entries(racingHardware)){
    const car=cars[id],samples=[]
    for(const frequency of [60,120,240]){
      const sim=new Drive(path,car,{race:true}),{brakes}=sim.setup
      assert.equal(brakes.material,'carbon')
      assert.deepEqual(brakes.discs,diameters);assert.deepEqual(brakes.thickness,thickness)
      const result=[]
      for(const driver of [sim,sim.rivals[0]])for(const wheel of [driver.wheels[0],driver.wheels[2]]){
        Object.assign(wheel,{brakeTemp:80,rollingSpeed:55,tyreHeat:0,brakeHeat:240000})
        for(let frame=0;frame<frequency*4;frame++)heat(driver,1/frequency,wheel)
        const peak=wheel.brakeTemp
        assert(peak>150&&peak<620)
        wheel.brakeHeat=0
        for(let frame=0;frame<frequency*8;frame++)heat(driver,1/frequency,wheel)
        assert(wheel.brakeTemp<peak&&wheel.brakeTemp>80)
        result.push(peak,wheel.brakeTemp)
      }
      assert.deepEqual(result.slice(0,4),result.slice(4))
      samples.push(result.slice(0,4))
    }
    for(const [index,value] of samples[0].entries())assert(Math.abs(value-samples[2][index])<0.15)
    readings[id]=samples[1]
    console.log(`${car.name} peak and cooled temperatures C for both axles ${samples[1].map(value=>value.toFixed(2)).join(' ')}`)
  }
  assert.deepEqual(readings[1],readings[2])
  for(const id of [8,9])assert.deepEqual(readings[id],readings[6])
  for(const index of [0,1])assert(readings[7][index]<readings[6][index]&&readings[7][index+2]>readings[6][index+2])
  for(const index of [0,2])assert(readings[4][index]>readings[1][index]&&readings[1][index]>readings[10][index]&&readings[10][index]>readings[6][index])
  process.exit()
}
if(process.argv.includes('--road-brakes')){
  const {brakeCapacity}=runtime.exports
  const enthalpy=[[400,3130],[500,6780],[600,10810],[700,15100],[800,19590],[900,24240],
    [1000,29020],[1100,33900],[1200,38870],[1300,43920],[1400,49030]]
  const reference=new Drive(path,cars[48],{wet:true})
  const {brakes,roadTemperature}=reference.setup
  const capacity=brakes.capacity*brakes.frontVolume*1.09
  const loss=16*brakes.frontScale*(25-roadTemperature)+radiatedPower(brakes,true,25,roadTemperature)
  let peakError=0
  for(const [kelvin,joulesPerMole] of enthalpy){
    const wheel={...reference.wheels[0],temperature:25,brakeTemp:25,rollingSpeed:0,rimSpeed:0,water:0,tyreHeat:0}
    wheel.brakeHeat=(joulesPerMole*capacity/38.59+loss)/0.75
    heat(reference,1,wheel)
    const deviation=Math.abs(wheel.brakeTemp+273.15-kelvin)
    assert(deviation<2,`Silicon carbide ${joulesPerMole} J/mol reached ${wheel.brakeTemp+273.15} K versus ${kelvin} K`)
    peakError=Math.max(peakError,deviation)
  }
  console.log(`${enthalpy.length} silicon carbide enthalpy checks, peak difference ${peakError.toFixed(3)} K`)
  const results={}
  for(const [id,[diameter,thickness]] of Object.entries(roadHardware)){
    const car=cars[id],readings=[]
    for(const frequency of [60,120,240]){
      const sim=new Drive(path,car,{race:true}),brakes=sim.setup.brakes
      assert.deepEqual(brakes.discs,diameter)
      assert.deepEqual(brakes.thickness,thickness)
      assert.equal(brakes.material,car.id>=60?'ironRace':ironRoad.includes(car.id)?'iron':'ceramic')
      const result=[]
      for(const driver of [sim,sim.rivals[0]])for(const wheel of [driver.wheels[0],driver.wheels[2]]){
        Object.assign(wheel,{temperature:50,innerTemp:50,outerTemp:50,rollingSpeed:45,tyreHeat:0,brakeHeat:ironRoad.includes(car.id)?240000:300000})
        const ambient=driver.setup.roadTemperature,initial=wheel.brakeTemp
        const area=wheel.front?brakes.frontScale:brakes.rearScale
        const capacity=testRotorCapacity(brakes,wheel.front)
        if(car.id===46)assert(Math.abs(capacity-brakes.measuredCapacity[wheel.front?0:1])<1e-8)
        let accumulated=0
        for(let frame=0;frame<18*frequency;frame++){
          const temperature=wheel.brakeTemp
          const convection=area*(16+45*brakes.cooling)*(temperature-ambient)
          const conduction=1.04*(temperature-wheel.temperature)
          const radiation=radiatedPower(brakes,wheel.front,temperature,ambient)
          accumulated+=(0.75*wheel.brakeHeat-convection-conduction-radiation)/frequency
          heat(driver,1/frequency,wheel)
        }
        const peak=wheel.brakeTemp,minimum=brakeCapacity(brakes,wheel)
        const stored=capacity*thermalChange(brakes,initial,peak)
        assert(Math.abs(stored-accumulated)<0.001,`${car.name} ${frequency} Hz residual ${stored-accumulated} J`)
        const largeCeramic=brakes.material==='ceramic'&&wheel.front&&diameter[0]>=440&&thickness[0]>=40
        if(largeCeramic)assert(peak>490&&peak<500)
        else assert(peak>500)
        assert(peak<1190&&minimum>=1-brakes.loss)
        wheel.brakeHeat=0
        for(let frame=0;frame<18*frequency;frame++)heat(driver,1/frequency,wheel)
        assert(wheel.brakeTemp<peak&&brakeCapacity(brakes,wheel)>=minimum)
        result.push(peak,minimum,wheel.brakeTemp)
      }
      assert.deepEqual(result.slice(0,6),result.slice(6))
      readings.push(result.slice(0,6))
    }
    for(const [index,value] of readings[0].entries())assert(Math.abs(value-readings[2][index])<(index%3===1?0.001:0.15))
    results[id]=readings[1]
    console.log(`${car.name} peak C, brake capacity and cooled C for front and rear: ${results[id].map(value=>value.toFixed(3)).join(' ')}`)
  }
  for(const [first,second] of [[33,36],[45,52],[60,61]])assert.deepEqual(results[first],results[second])
  assert(results[45][0]<results[48][0]&&results[45][3]>results[48][3])
  assert(results[32][0]>results[33][0]&&results[32][3]===results[33][3])
  assert(results[54][0]<results[33][0]&&results[54][3]===results[33][3])
  assert(results[38][0]>results[31][0]&&results[31][0]>results[37][0]&&results[37][0]>results[49][0])
  assert(results[44][0]>results[46][0]&&results[44][3]>results[46][3])
  assert(results[53][0]<results[48][0]&&results[53][3]===results[48][3])
  assert(results[48][4]>results[45][4]&&results[45][4]<1)
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,cars[48],{race:true})
    for(const driver of [sim,sim.rivals[0]])for(const soc of [0.5,0.99,1]){
      const {energy,wheels}=driver
      assert.equal(energy.capacity,97*3.6e6)
      assert.equal(energy.grossCapacity,105*3.6e6)
      Object.assign(energy,{temperature:32,soc})
      driver.speed=60
      for(const wheel of wheels)Object.assign(wheel,{signedSpeed:60,shaftForce:0,shaftPower:0,recoverable:350000,brakeHeat:350000})
      accountPower(driver,1/frequency)
      const power=400000*Math.min(1,(1-soc)/0.05)
      const mechanical=wheels.reduce((total,wheel)=>total+350000-wheel.brakeHeat,0)
      assert(Math.abs(mechanical*0.81-power)<1e-6)
      assert(Math.abs((energy.soc-soc)*97*3.6e6-power/frequency)<1e-6)
    }
  }
  console.log('Taycan 97 kWh usable / 105 kWh gross, 400 kW recuperation and friction heat passed')
  process.exit()
}
if(process.argv.includes('--taycan-shift')){
  let samples=0
  for(const frequency of [60,120,240])for(const speed of [14,21,25,28,35,45])for(const throttle of [0.5,1]){
    const sim=new Drive(path,cars[48],{race:true})
    for(const driver of [sim,sim.rivals[0]]){
      const {energy}=driver
      const measure=(gear,shift)=>{
        Object.assign(driver,{gear,speed,shift,manualHold:1,rev:0.7})
        Object.assign(energy,{soc:0.5,temperature:35,attack:0,cooldown:1,launch:0})
        const force=powertrain(driver,1/frequency,throttle,false)
        const front=force*energy.frontShare,rear=force-front
        const frontBudget=energy.motorBudget*energy.frontShare
        const rearBudget=energy.motorBudget-frontBudget
        if(driver===sim){
          contactPatch(driver,1/frequency,points[0],force,0)
          const requested=force-Math.min(force,energy.coast)
          assert(Math.abs(energy.traction[0]+energy.traction[1]-requested*energy.frontShare)<1e-7)
          assert(Math.abs(energy.traction[2]+energy.traction[3]-requested*(1-energy.frontShare))<1e-7)
        }
        return {front,rear,frontBudget,rearBudget}
      }
      const gears=speed<26?[1,2]:[2]
      const reference=measure(gears[0],0)
      for(const gear of gears)for(const shift of [0,0.06]){
        const actual=measure(gear,shift)
        const ratio=gear===gears[0]?1:Math.max(speed,energy.baseSpeed)/Math.max(speed,1.39*energy.baseSpeed)
        const reduction=ratio*(shift?sim.setup.shiftTorque:1)
        assert(Math.abs(actual.front-reference.front)<1e-7)
        assert(Math.abs(actual.frontBudget-reference.frontBudget)<1e-7)
        assert(Math.abs(actual.rear-reference.rear*reduction)<1e-7)
        assert(Math.abs(actual.rearBudget-reference.rearBudget*reduction)<1e-7)
        samples++
      }
    }
  }
  console.log(`${samples} Taycan front single-speed and rear two-speed drive samples passed`)
  process.exit()
}
if(process.argv.some(option=>/^--(gt|classic|hyper|historic)-brakes$/.test(option))){
  const classic=process.argv.includes('--classic-brakes')
  const hyper=process.argv.includes('--hyper-brakes')
  const historic=process.argv.includes('--historic-brakes')
  const frontTemps=[],rearTemps=[]
  for(const car of cars.filter(model=>historic?historicHardware[model.id]:hyper?hyperHardware[model.id]:model.type===(classic?'C':'G'))){
    const readings=[]
    for(const frequency of [60,120,240]){
      const sim=new Drive(path,car,{wet:false}),dt=1/frequency
      const {discs,thickness}=sim.setup.brakes
      assert.equal(sim.setup.brakes.material,classic||car.id===5?'vintage':historic?'carbon':hyper?'ceramic':'ironRace')
      const hardware=classicHardware[car.id]??hyperHardware[car.id]??historicHardware[car.id]
      assert.deepEqual(discs,hardware?.[0]??[car.id===19?380:390,[370,360,370,332,355,355,360,370][car.id-15]])
      assert.deepEqual(thickness,hardware?.[1]??(car.id===15?[35.7,32.1]:[36,32]))
      const trial=[]
      for(const wheel of [sim.wheels[0],sim.wheels[2]]){
        Object.assign(wheel,{brakeHeat:240000,rollingSpeed:55,tyreHeat:0})
        for(let frame=0;frame<frequency*4;frame++)heat(sim,dt,wheel)
        assert(wheel.brakeTemp>150&&wheel.brakeTemp<(car.id===3?620:350))
        trial.push(wheel.brakeTemp)
        wheel.brakeHeat=0
        for(let frame=0;frame<frequency*8;frame++)heat(sim,dt,wheel)
        assert(wheel.brakeTemp<trial.at(-1)&&wheel.brakeTemp>80)
        trial.push(wheel.brakeTemp)
      }
      readings.push(trial)
    }
    for(const [index,value] of readings[0].entries())assert(Math.abs(value-readings[2][index])<(car.id===3?0.3:0.1))
    frontTemps.push(readings[1][0]);rearTemps.push(readings[1][2])
    console.log(`${car.name} | 4 s at 240 kW per disc and 8 s cooling | front and rear ${readings[1].map(value=>value.toFixed(2)).join(' ')} C`)
  }
  if(historic){
    assert(frontTemps[0]>frontTemps[2]&&frontTemps[0]>frontTemps[1])
    assert(rearTemps[0]>rearTemps[2]&&rearTemps[0]>rearTemps[1])
  }else if(hyper){
    const ids=Object.keys(hyperHardware).map(Number)
    const front=id=>frontTemps[ids.indexOf(id)],rear=id=>rearTemps[ids.indexOf(id)]
    assert.equal(front(35),front(26));assert.equal(rear(35),rear(29))
    assert(front(30)>front(25)&&front(25)>front(28)&&front(28)>front(24)&&front(24)>front(29)&&front(29)>front(26)&&front(26)>front(27))
    assert.equal(rear(24),rear(28))
    assert.equal(rear(24),rear(30))
    assert(rear(25)>rear(29)&&rear(29)>rear(30)&&rear(30)>rear(26)&&rear(26)>rear(27))
  }else if(classic){
    assert(frontTemps[2]>frontTemps[0]&&frontTemps[0]>frontTemps[1])
    assert(rearTemps[2]>rearTemps[1]&&rearTemps[1]>rearTemps[0])
  }else{
    assert(frontTemps[4]>frontTemps[0]&&frontTemps[0]>frontTemps[1])
    assert(rearTemps[3]>rearTemps[4]&&rearTemps[4]>rearTemps[1]&&rearTemps[1]>rearTemps[2]&&rearTemps[2]>rearTemps[0])
  }
  process.exit()
}

const mx5=cars[39],mclaren=cars[31]
assert.equal(mx5.name,'MX-5')
assert.equal(mclaren.name,'F1')
assert.equal(mx5.mass,Math.round(2368*0.45359237))
assert.equal(mclaren.mass,1138)
for(const wet of [false,true]){
  const sim=new Drive(path,mx5,{race:true,wet})
  for(const driver of [sim,...sim.rivals])for(const wheel of driver.wheels){
    const cold=wheel.charge*(sim.setup.roadTemperature+273.15)-101.325
    assert(Math.abs(cold/6.894757293-29)<1e-8)
    assert(cold<wheel.startPressureKPa&&wheel.startPressureKPa<wheel.hotPressureKPa)
  }
}
for(const [car,ratios,finalDrive,radius,torqueRpm,torque,powerRpm,power] of [
  [mx5,[5.087,2.991,2.035,1.594,1.286,1],2.866,0.300,4000,151*1.355818,7000,181*0.7457],
  [mclaren,[3.23,2.19,1.71,1.39,1.16,0.93],2.37,0.350,5600,649.4,7400,618*0.7457],
  [cars[44],[5,3.20,2.14,1.72,1.31,1,0.82,0.64],3.15,0.331,2750,650,6250,503*0.7457],
  [cars[45],[4.71,3.14,2.11,1.67,1.28,1,0.84,0.67],3.2,0.354,2300,850,6000,463],
  [cars[46],[2.29,1.61,1.21,1,0.82,0.54],3.73,0.324,3600,659*1.355818,6500,668*0.7457]
]){
  const sim=new Drive(path,car,{})
  const {gears}=sim.setup
  assert.equal(gears.length,ratios.length)
  for(const [index,ratio] of ratios.entries()){
    const rpm=gears[index]*car.limit/3.6*ratio*finalDrive*60/(2*Math.PI*radius)
    assert(Math.abs(rpm-car.rpm)<1e-6)
  }
  const curve=sim.setup.torque
  const strongest=curve.reduce((best,sample)=>sample[1]>best[1]?sample:best)
  const peak=curve.reduce((best,sample)=>sample[0]*sample[1]>best[0]*best[1]?sample:best)
  assert.equal(strongest[0],torqueRpm)
  assert(Math.abs(strongest[1]-torque)<0.3)
  assert.equal(peak[0],powerRpm)
  assert(Math.abs(peak[0]*peak[1]*Math.PI/30000-power)<0.3)
}
const supra=cars[37]
assert.equal(supra.name,'GR Supra')
assert.equal(supra.mass,Math.round(3400*0.45359237))
for(const [car,diameter] of [[mx5,30.8],[supra,34.1],[cars[44],40],[cars[45],40],[cars[46],42.6]])for(const direction of [-1,1]){
  const sim=new Drive(path,car,{})
  for(let frame=0;frame<240;frame++)sim.tick(1/120,{steer:direction,wheelSteer:true})
  const outer=sim.wheels[Number(direction<0)]
  const rear=sim.wheels[2+Number(direction<0)]
  const frontTurn=outer.steer-outer.staticToe,rearTurn=rear.steer-rear.staticToe
  const effectiveBase=car.base/(1-Math.tan(rearTurn)/Math.tan(frontTurn))
  const radius=effectiveBase/Math.sin(direction*frontTurn)+outer.tyreWidth/2
  assert(Math.abs(radius*2/0.3048-diameter)<1e-6)
  if(car===mx5)assert.equal(sim.setup.frontShare,0.52)
  else if(car===supra){
    assert(Math.abs(Math.abs(sim.steer)*sim.setup.steeringRatio/Math.PI-2.1)<1e-6)
    const {torque}=sim.setup
    assert.deepEqual(torque.filter(([,value])=>value===499),[[1800,499],[5000,499]])
    for(const [rpm,value] of torque)if(rpm>=5800&&rpm<=6500)assert(Math.abs(rpm*value*Math.PI/30000-382*0.7457)<0.15)
  }else if(car===cars[45]){
    const innerRear=sim.wheels[2+Number(direction>0)]
    for(const [speed,angle] of [[0,-5],[-10,-5],[160,2]]){
      sim.speed=speed/3.6
      runtime.exports.steerWheels(sim)
      assert(Math.abs(direction*innerRear.steer*180/Math.PI-angle)<0.001)
    }
    for(const [front,rearSlip,expected] of [[0,0,0.4],[0.5,0,0.15],[0,0.5,0.70],[0.1,0.1,0.4]]){
      for(const wheel of sim.wheels)wheel.slipRatio=direction*(wheel.front?front:rearSlip)
      assert.equal(runtime.exports.frontDrive(sim),expected)
    }
  }
}
console.log('Road car gear ratios, engine peaks, 5 turning circles, RS 6 torque split and four-wheel steering passed')
if(process.argv.includes('--mx5-f1'))process.exit()

const gt3rs=cars[33],italia=cars[34]
assert.equal(gt3rs.name,'911 GT3 RS')
assert.equal(italia.name,'458 Italia')
for(const [car,torque,power] of [[gt3rs,465,386],[italia,540,419.2]]){
  const {setup}=new Drive(path,car,{})
  assert.equal(Math.max(...setup.torque.map(([,value])=>value)),torque)
  assert(Math.abs(Math.max(...setup.torque.map(([rpm,value])=>rpm*value*Math.PI/30000))-power)<0.15)
  if(car===italia){
    assert.equal(setup.frontShare,0.42)
    assert.equal(setup.torque.find(([rpm])=>rpm===6000)[1],torque)
    assert(setup.torque.find(([rpm])=>rpm===3250)[1]>0.8*torque)
  }
}
for(const speed of [100,200,300]){
  const sim=new Drive(path,italia,{race:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.speed=speed/3.6
  Object.assign(rival,{distance:120,speed:sim.speed,side:0,sideSpeed:0,target:0,plan:2})
  contactPatch(sim,1/120,points[0],0,0)
  sim.updateOpponents(1/120)
  for(const driver of [sim,rival]){
    assert(Math.abs(driver.downforce/9.81-140*(speed/200)**2)<1e-8)
    assert(Math.abs(driver.frontAero/driver.downforce-0.41)<1e-9)
  }
}
for(const direction of [-1,1])for(const frequency of [60,120,240]){
  const sim=new Drive(path,gt3rs,{race:true})
  for(let frame=0;frame<2*frequency;frame++)sim.tick(1/frequency,{steer:direction,wheelSteer:true})
  const outer=sim.wheels[Number(direction<0)]
  const geometry=(driver,ratio)=>{
    const tangent=Math.tan(driver.steer)
    const curvature=tangent*(1-ratio)/gt3rs.base
    for(const wheel of driver.wheels){
      const angle=Math.tan(wheel.steer)*(1-wheel.offset*curvature)
      assert(Math.abs(angle-tangent*(wheel.front?1:ratio))<1e-9)
    }
  }
  geometry(sim,-0.052)
  assert(Math.abs(2*gt3rs.base/1.052/Math.abs(Math.sin(outer.steer))-10.5)<1e-6)
  for(const [speed,ratio] of [[-5,-0.052],[5,-0.052],[55/3.6,-0.013],[30,0.026]]){
    sim.speed=speed;sim.steer=direction*0.14
    contactPatch(sim,1/frequency,points[0],0,0)
    geometry(sim,ratio)
    if(speed<0)continue
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    Object.assign(rival,{distance:120,speed,side:0,sideSpeed:0,target:direction,plan:2})
    sim.updateOpponents(1/frequency)
    assert(rival.steer*direction>0)
    const blend=Math.max(-1,Math.min(1,(rival.speed*3.6-55)/25))
    geometry(rival,-0.013+0.0195*blend*(3-blend**2))
  }
}
console.log('GT3 RS and 458 Italia engine curves, 458 front/rear downforce and GT3 RS four-wheel steering geometry passed')
if(process.argv.includes('--gt3-italia'))process.exit()

const nsxr=cars.find(car=>car.name==='NSX-R')
assert.equal(nsxr.id,38)
const nismo=cars[36]
assert.equal(nismo.name,'GT-R Nismo')
const nismoDrive=new Drive(path,nismo,{})
assert.deepEqual(nismoDrive.setup.torque.filter(([,torque])=>torque===652),[[3600,652],[5600,652]])
assert(Math.abs(nismoDrive.setup.torque.find(([rpm])=>rpm===6800)[1]*6800*Math.PI/30000-441)<0.1)
for(const [car,reference] of [[nsxr,5.8],[nismo,5.7]])for(const frequency of [60,120,240])for(const direction of [-1,1])for(const wheelSteer of [false,true]){
  const sim=new Drive(path,car,{})
  for(let frame=0;frame<2*frequency;frame++)sim.tick(1/frequency,{steer:direction,wheelSteer})
  const outside=sim.wheels[Number(direction<0)],inside=sim.wheels[Number(direction>0)]
  const radius=car.base/Math.sin(direction*outside.steer)
  const axis=wheel=>wheel.offset+car.base/Math.tan(wheel.steer)
  assert(Math.abs(radius-reference)<1e-5)
  assert(Math.abs(axis(outside)-axis(inside))<1e-8)
  assert(Math.abs(inside.steer)>Math.abs(outside.steer))
}
console.log('NSX-R and GT-R NISMO: 24 steering lock trials matched 5.8 m and 5.7 m outer front radii and a common Ackermann centre')
if(process.argv.includes('--nsxr-steering'))process.exit()
const nsxrRatios=[3.066,1.956,1.428,1.125,0.914,0.717]
for(const [index,ratio] of nsxrRatios.entries()){
  const sim=new Drive(path,nsxr,{})
  const reduction=ratio*4.235,radius=nsxr.wheels[1][2]
  let peakTorque=0,peakPower=0,torqueRpm=0,powerRpm=0
  for(let rpm=4500;rpm<=8000;rpm+=10){
    const speed=rpm*Math.PI/30*radius/reduction
    if(speed*3.6>nsxr.limit*0.99)break
    Object.assign(sim,{gear:index+1,speed,rev:rpm/nsxr.rpm,manualHold:1})
    const force=powertrain(sim,1/120,1,false)
    assert(Math.abs(sim.rev*nsxr.rpm-rpm)<1e-6)
    const torque=force*radius/(reduction*sim.setup.efficiency)
    const power=force*speed/(1000*sim.setup.efficiency)
    if(torque>peakTorque){peakTorque=torque;torqueRpm=rpm}
    if(power>peakPower){peakPower=power;powerRpm=rpm}
  }
  assert(torqueRpm===5300&&Math.abs(peakTorque-304)<1e-6)
  if(index<5)assert(powerRpm===7300&&Math.abs(peakPower-206)<0.1)
  else{
    const lastRpm=Math.floor(nsxr.limit*0.99/3.6*reduction/radius*30/Math.PI/10)*10
    assert(powerRpm===lastRpm&&peakPower>200&&peakPower<206)
    sim.speed=7300*Math.PI/30*radius/reduction
    assert(sim.speed*3.6>nsxr.limit&&powertrain(sim,1/120,1,false)===0)
  }
}
console.log('2002 NSX-R: 304 Nm at 5300 rpm in six gears, 206 kW at 7300 rpm in 1–5, sixth gear speed limiter passed')
if(process.argv.includes('--nsxr-engine'))process.exit()
for(const speed of [0,25,50,75])for(const damage of ['none','front','rear']){
  const sim=new Drive(path,nsxr,{race:true,damage:true})
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.speed=speed
  Object.assign(rival,{distance:120,speed,side:0,sideSpeed:0,lane:0,target:0,plan:2})
  if(damage!=='none')sim.damage[damage]=rival.damage[damage]=0.5
  contactPatch(sim,1/120,points[0],0,0)
  sim.updateOpponents(1/120)
  assert.equal(sim.setup.dragArea,0.547)
  const areaPressure=0.612*speed*speed*sim.setup.dragArea/0.32
  for(const driver of [sim,rival]){
    assert(Math.abs(driver.frontAero-areaPressure*0.04*(damage==='front'?0.715:1))<1e-8)
    assert(Math.abs(driver.downforce-driver.frontAero-areaPressure*0.06*(damage==='rear'?0.69:1))<1e-8)
    const vertical=driver.wheels.reduce((total,wheel)=>total+wheel.load,0)
    assert(Math.abs(vertical-nsxr.mass*9.81-driver.downforce)<1e-6)
  }
}
console.log('2002 NSX-R: 24 player and rival aero samples matched front and rear Honda lift coefficients, damage and vertical load')
if(process.argv.includes('--nsxr-aero'))process.exit()
for(const direction of [-1,1])for(const frequency of [60,120,240])for(const longitudinal of [-4,0,4]){
  const sim=new Drive(path,nsxr,{race:true})
  const {setup}=sim
  assert.equal(setup.frontRollShare,0.43)
  Object.assign(sim,{speed:23,sideTransfer:direction*5,longTransfer:longitudinal})
  contactPatch(sim,1/frequency,points[0],0,0)
  const check=(wheels,acceleration)=>{
    const [frontLeft,frontRight,rearLeft,rearRight]=wheels
    const front=(frontLeft.load-frontRight.load)*setup.trackFront/2
    const rear=(rearLeft.load-rearRight.load)*setup.trackRear/2
    assert(Math.abs(front+rear-nsxr.mass*setup.cg*acceleration)<1e-6)
    assert(Math.abs(front/(front+rear)-0.43)<1e-9)
  }
  check(sim.wheels,5*direction)
  const rival=sim.rivals[0]
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill((23+longitudinal)/(rival.pace*Math.sqrt(tyreCondition(rival.wheels[0],setup.optimum,sim.settings))))
  Object.assign(rival,{distance:120,speed:23,gear:2,rev:23*3.6/(nsxr.limit*setup.gears[1]),side:direction*0.5,sideSpeed:direction*0.2,lane:0,target:0,plan:2})
  sim.updateOpponents(1/frequency)
  assert(rival.lateral*direction<-0.01)
  assert(longitudinal?rival.acceleration*longitudinal>0:Math.abs(rival.acceleration)<0.02)
  check(rival.wheels,rival.lateral)
}
console.log('2002 NSX-R: 18 player and 18 rival roll moment samples matched 43% front split and preserved total moment')
for(const car of cars){
  const {setup,wheels}=new Drive(path,car,{})
  const {trackFront,trackRear,frontShare}=setup
  for(const fraction of [0.14,0.85])for(const demand of [-1.2,-0.72,0.72,1.2]){
    const front=car.mass*9.81*fraction,rear=car.mass*9.81-front
    const limit=0.482*(front*trackFront+rear*trackRear)
    runtime.exports.antiRoll(wheels,setup,1/120,front,rear,limit*demand,frontShare+0.041)
    const [frontLeft,frontRight,rearLeft,rearRight]=wheels.map(wheel=>wheel.cornerLoad)
    const moment=((frontLeft-frontRight)*trackFront+(rearLeft-rearRight)*trackRear)/2
    assert(Math.abs(moment-limit*Math.max(-1,Math.min(1,demand)))<1e-6)
    assert(Math.abs(frontLeft+frontRight-front)<1e-6&&Math.abs(rearLeft+rearRight-rear)<1e-6)
    const frontFloor=Math.min(frontLeft,frontRight)/front,rearFloor=Math.min(rearLeft,rearRight)/rear
    assert(Math.min(frontFloor,rearFloor)>=0.018-1e-10)
    assert(Math.abs((fraction<0.5?frontFloor:rearFloor)-0.018)<1e-10)
  }
}
console.log(`${cars.length*8} single and dual axle roll limits preserved axle loads and available moment`)
if(process.argv.includes('--nsxr-roll'))process.exit()

const {suspension}=runtime.exports
let stopHits=0,hardHits=0,stopSpread=0,stopRecovery=0
for(const car of cars)for(const corner of [0,3])for(const rise of [0.035,0.065,0.095]){
  const traces=[60,120,240].map(frequency=>{
    const sim=new Drive(path,car,{})
    const wheel=sim.wheels[corner]
    const {travel}=sim.setup
    let maximum=0,peak=0,minimum=Infinity
    const trace=[]
    for(let frame=0;frame<2*frequency;frame++){
      const raised=frame<frequency/4
      suspension(wheel,sim.setup,1/frequency,raised?rise:0,wheel.staticLoad*(raised?1.65:1))
      const stroke=Math.abs(wheel.compression)/travel
      assert(stroke<=1&&wheel.load>=0)
      assert(Math.abs(wheel.stop-Math.max(0,Math.min(1,(stroke-0.77)/0.23)))<1e-10)
      if(stroke===1)assert(wheel.compression*wheel.velocity<=0)
      maximum=Math.max(maximum,wheel.stop)
      if(raised)peak=Math.max(peak,wheel.load)
      else minimum=Math.min(minimum,wheel.load)
      if((frame+1)%(frequency/60)===0)trace.push(wheel.compression/travel,wheel.load/wheel.staticLoad,wheel.stop)
    }
    assert(peak>wheel.staticLoad*1.65&&minimum<wheel.staticLoad)
    assert(!wheel.stop&&Math.abs(wheel.compression)<0.0001)
    if(maximum>0)stopHits++
    if(maximum>0.999)hardHits++
    stopRecovery=Math.max(stopRecovery,Math.abs(wheel.load/wheel.staticLoad-1))
    return trace
  })
  for(const [index,value] of traces[0].entries())stopSpread=Math.max(stopSpread,Math.abs(value-traces[1][index]),Math.abs(value-traces[2][index]))
}
assert(stopHits>hardHits&&hardHits>0&&stopSpread<1e-9&&stopRecovery<1e-6)
console.log(`${cars.length*18} suspension steps, ${stopHits} progressive stop and ${hardHits} full travel events. Normalized trace spread ${stopSpread}, settled load error ${stopRecovery.toExponential(3)}`)
let reboundError=0,loadMirror=0,loadSpread=0
for(const car of cars){
  const crossing=(frequency,side)=>{
    const sim=new Drive(path,car,{wet:true})
    const kerb={...points[0],kerbMask:3}
    const outside=sim.wheels[Number(side>0)]
    const sample=raised=>{
      Object.assign(sim,{speed:24,side:raised?side*(track.width+0.72)-outside.offset:0,sideTransfer:-6*side,longTransfer:0,yawRate:0})
      contactPatch(sim,1/frequency,kerb,0,0)
      return outside.load/outside.staticLoad
    }
    let baseline=0,peak=0,trough=Infinity,final=0
    for(let frame=0;frame<frequency;frame++)baseline=sample(false)
    for(let frame=0;frame<frequency/4;frame++){
      const load=sample(true)
      if((frame+1)%(frequency/60)===0)peak=Math.max(peak,load)
    }
    for(let frame=0;frame<frequency*2;frame++){
      final=sample(false)
      if((frame+1)%(frequency/60)===0)trough=Math.min(trough,final)
    }
    assert(peak>baseline&&trough<baseline&&outside.curbPeak>0)
    reboundError=Math.max(reboundError,Math.abs(final-baseline))
    return [baseline,peak,trough,final]
  }
  const left=crossing(120,-1),right=crossing(120,1),slow=crossing(60,1),fast=crossing(240,1)
  for(const [index,value] of left.entries()){
    loadMirror=Math.max(loadMirror,Math.abs(value-right[index]))
    loadSpread=Math.max(loadSpread,Math.abs(fast[index]-slow[index]))
  }
}
console.log(`${cars.length*4} loaded kerb exits: normalized wheel load recovery error ${reboundError.toExponential(3)}, left/right ${loadMirror.toExponential(3)}, 60/240 Hz spread ${loadSpread.toFixed(5)}`)
assert(reboundError<0.001&&loadMirror<1e-8&&loadSpread<0.02)
if(process.argv.includes('--suspension'))process.exit()

const wheelLongitudinal=wheel=>wheel.forceLong*Math.cos(wheel.steer)+wheel.forceLat*Math.sin(wheel.steer)
const wheelLateral=wheel=>wheel.forceLat*Math.cos(wheel.steer)-wheel.forceLong*Math.sin(wheel.steer)
let supportedBiasError=0,oldBiasError=0,airborneSteps=0
for(const car of cars)for(const frequency of [60,120,240])for(const side of [-1,1])for(const direction of [-1,1]){
  const sim=new Drive(path,car,{wet:true,stability:true})
  const dt=1/frequency,kerb={...points[0],kerbMask:3}
  sim.side=side*(track.width-0.2)
  sim.speed=direction*10
  const lifted=sim.wheels.filter(wheel=>wheel.side===side)
  const [front,rear]=sim.wheels.filter(wheel=>wheel.side!==side)
  for(const wheel of lifted)wheel.rotationRate=direction*10/wheel.rollingRadius
  const clampBias=value=>Math.max(0.362,Math.min(0.782,value+0.015))
  for(let frame=0;frame<frequency/10;frame++){
    const initial=lifted.map(wheel=>wheel.rotationRate)
    for(const wheel of lifted)Object.assign(wheel,{bump:0.45,bumpVelocity:0})
    sim.lat=side*0.48;sim.yawRate=0
    contactPatch(sim,dt,kerb,0,0.12)
    assert(sim.curb===0&&front.water>0&&rear.water>0)
    for(const [index,wheel] of lifted.entries()){
      assert(wheel.airborne&&wheel.curbShare>0&&wheel.curb===0&&wheel.curbPeak===0)
      assert(!wheel.water&&!wheel.hydro&&!wheel.tyreHeat&&!wheel.forceLong&&!wheel.forceLat&&!wheel.slip)
      assert(wheel.rotationRate*direction>=0&&Math.abs(wheel.rotationRate)<=Math.abs(initial[index]))
      const service=(car.mass*sim.normalGravity+sim.downforce)*car.grip*sim.setup.longitudinalGrip*sim.setup.brakingGrip*0.12*1.09
      const axle=wheel.front?sim.brakeBias:1-sim.brakeBias
      checkFreeWheel(wheel,initial[index],dt,service*axle*0.5*wheel.brakeEfficiency)
    }
    assert(!front.abs&&!rear.abs&&front.load>0&&rear.load>0)
    const pressure=wheel=>{
      const along=wheelLongitudinal(wheel)
      return Math.abs(along+wheel.load*rollingResistance(sim,wheel)*Math.tanh(wheel.hubSpeed*2.1))/wheel.brakeEfficiency
    }
    const measured=pressure(front)/(pressure(front)+pressure(rear))
    const expected=clampBias(front.load/(front.load+rear.load))
    const theoretical=clampBias(front.load/(car.mass*sim.normalGravity+sim.downforce))
    supportedBiasError=Math.max(supportedBiasError,Math.abs(measured-expected))
    oldBiasError=Math.max(oldBiasError,Math.abs(theoretical-expected))
    airborneSteps++
  }
  for(const wheel of lifted)Object.assign(wheel,{bump:0,bumpVelocity:0})
  contactPatch(sim,dt,kerb,0,0.12)
  assert(sim.curb>0&&lifted.every(wheel=>wheel.load>0&&wheel.water>0&&wheel.curbPeak>0))
}
assert(supportedBiasError<1e-9&&oldBiasError>0.1)
console.log(`${airborneSteps} side-lift brake steps and ${cars.length*12} kerb recontacts, peak front bias error ${supportedBiasError.toExponential(3)} vs theoretical-weight baseline ${oldBiasError.toFixed(3)}`)
if(process.argv.includes('--kerb-lift'))process.exit()

let axleReserve=1,axleCost=0,axleYawRatio=0
for(const car of cars)for(const frequency of [60,120,240])for(const direction of [-1,1]){
  const reduced={...path,rubber:()=>0.58}
  const sample=(stability,mode)=>{
    const sim=new Drive(reduced,car,{wet:true,stability})
    Object.assign(sim,{speed:mode==='reverse'?-22:22,lat:-direction*1.6,steer:0.08*direction,yawRate:0.62*direction})
    for(const wheel of sim.wheels){
      wheel.slipAngle=-direction*(wheel.front===(mode==='front')?0.13:0.04)
      if(mode==='lift'||mode==='frontLift'&&wheel.front)wheel.bump=0.35
    }
    contactPatch(sim,1/frequency,points[0],0,0.78,mode==='hand'?1:0)
    return sim
  }
  const normal=sample(false),assisted=sample(true)
  for(const wheel of assisted.wheels){
    const baseline=normal.wheels[wheel.corner]
    assert(wheel.absRelease===baseline.absRelease&&!baseline.stabilityRelease)
    if(wheel.front){
      assert(!wheel.stabilityRelease&&wheel.forceLong===baseline.forceLong)
    }else{
      assert(wheel.stabilityRelease>0&&wheel.stabilityRelease<=0.32)
      assert(wheel.sideReserve>baseline.sideReserve&&Math.abs(wheel.forceLat)>Math.abs(baseline.forceLat))
      axleReserve=Math.min(axleReserve,wheel.sideReserve-baseline.sideReserve)
    }
  }
  assert(assisted.accel<0&&assisted.accel>normal.accel)
  axleCost=Math.max(axleCost,1-assisted.accel/normal.accel)
  axleYawRatio=Math.max(axleYawRatio,assisted.yawRate/normal.yawRate)
  for(const mode of ['front','reverse','hand','frontLift','lift']){
    const bypass=sample(true,mode)
    assert(bypass.wheels.every(wheel=>!wheel.stabilityRelease))
    if(mode==='frontLift')assert(bypass.wheels.every(wheel=>wheel.front?!wheel.load:wheel.load>0))
    if(mode==='lift'){
      assert(bypass.wheels.every(wheel=>!wheel.load))
      assert.equal(bypass.yawRate,sample(false,mode).yawRate)
    }
  }
  assisted.reset(true)
  assert(assisted.wheels.every(wheel=>!wheel.stabilityRelease))
}
assert(axleCost<0.24&&axleYawRatio<1)
console.log(`${cars.length*6} low grip braking states improved rear lateral reserve by at least ${axleReserve.toFixed(4)}, peak deceleration reduction ${(100*axleCost).toFixed(2)}%, peak yaw ratio ${axleYawRatio.toFixed(4)}`)
let axleDriftRatio=0,axleSpread=0,axleSpeedCost=0
for(const car of cars){
  const reduced={...path,rubber:()=>0.58}
  const maneuver=(direction,frequency,stability)=>{
    const sim=new Drive(reduced,car,{wet:true,stability})
    Object.assign(sim,{started:true,speed:22,lat:-1.6*direction,steer:0.08*direction,yawRate:0.62*direction})
    for(const wheel of sim.wheels)wheel.slipAngle=-direction*(wheel.front?0.04:0.13)
    let peak=0
    for(let frame=0;frame<frequency;frame++){
      const time=(frame+0.5)/frequency
      const brake=0.78*Math.min(1,Math.max(0,(0.75-time)*4))
      sim.tick(1/frequency,{brake,steer:direction*0.12,wheelSteer:true})
      peak=Math.max(peak,Math.abs(Math.atan2(sim.lat,sim.speed)))
      if(!brake||!stability)assert(sim.wheels.every(wheel=>!wheel.stabilityRelease))
    }
    return {peak,speed:sim.speed,heading:sim.yaw*direction}
  }
  const assisted=maneuver(1,120,true),coarse=maneuver(1,60,true),fine=maneuver(1,240,true)
  const unassisted=maneuver(1,120,false),left=maneuver(-1,120,true)
  assert(Math.abs(assisted.heading-left.heading)<1e-8)
  axleDriftRatio=Math.max(axleDriftRatio,assisted.peak/unassisted.peak)
  axleSpread=Math.max(axleSpread,Math.abs(coarse.heading-fine.heading))
  axleSpeedCost=Math.max(axleSpeedCost,assisted.speed-unassisted.speed)
}
console.log(`${cars.length*5} wet brake entries: peak assisted/unassisted sideslip ratio ${axleDriftRatio.toFixed(3)}, peak 60/240 Hz heading spread ${axleSpread.toFixed(4)} rad, peak forward speed difference ${axleSpeedCost.toFixed(3)} m/s`)
assert(axleDriftRatio<1&&axleSpread<0.03)
if(process.argv.includes('--axle-balance'))process.exit()

let impactRatioChecks=0,impactHeatError=0,impactImpulseError=0
for(const car of cars)for(const frequency of [60,120,240])for(const direction of [-1,1]){
  const dt=1/frequency
  for(const barrier of [-1,0,1]){
    const sim=new Drive(path,car,{wet:true,race:!barrier,damage:false})
    sim.totalIndex=180;sim.reset(true)
    sim.speed=9*direction
    contactPatch(sim,dt,points[180],0,0)
    const initial=sim.wheels.map(wheel=>[wheel.rimSpeed,wheel.rotationRate,wheel.spin])
    if(barrier){
      sim.yaw=direction*barrier*Math.PI/2
      sim.x=barrier*(track.width+5.49)
      sim.locate()
    }else{
      const rival=sim.rivals[0]
      sim.rivals.length=1;sim.traffic=[rival,sim.player]
      Object.assign(rival,{distance:sim.progress+direction*(car.length-0.1),side:0.25,speed:direction<0?10:0})
      sim.updateOpponents(0)
    }
    assert(sim.impact>0&&sim.slip>0)
    for(const wheel of sim.wheels){
      const forward=sim.speed-wheel.offset*sim.yawRate,right=sim.lat+wheel.arm*sim.yawRate
      const hub=forward*Math.cos(wheel.steer)+right*Math.sin(wheel.steer)
      assert(Math.abs(hub-wheel.hubSpeed)<1e-10)
      assert.deepEqual([wheel.rimSpeed,wheel.rotationRate,wheel.spin],initial[wheel.corner])
      assert(wheel.slipRatio*direction>0&&wheel.landingSlip*direction>0)
      if(barrier)assert(wheel.hubSpeed*wheel.rimSpeed<0)
      impactRatioChecks++
    }
    if(!barrier)continue
    sim.yaw=0;sim.x=0;sim.side=0
    const wheel=sim.wheels[0],difference=wheel.landingSlip
    const mass=wheel.staticLoad/9.81*0.046+6
    let heat=0,impulse=0
    for(let frame=0;frame<frequency/2&&wheel.landingSlip;frame++){
      contactPatch(sim,dt,points[180],0,0)
      impulse+=(wheelLongitudinal(wheel)+wheel.load*0.0134*Math.tanh(wheel.hubSpeed*2.1))*dt
      heat+=wheel.landingHeat*dt
      assert(wheel.slipRatio*direction>=0&&wheel.landingHeat>=0)
    }
    assert(!wheel.landingSlip&&!wheel.slipRatio&&wheel.relaxedRatio===null)
    impactHeatError=Math.max(impactHeatError,Math.abs(heat-0.5*mass*difference**2))
    impactImpulseError=Math.max(impactImpulseError,Math.abs(impulse-mass*difference))
    sim.reset(true)
    assert(sim.wheels.every(corner=>!corner.landingSlip&&!corner.slipRatio&&!corner.rimSpeed&&corner.relaxedRatio===null))
  }
}
assert(impactHeatError<1e-5&&impactImpulseError<1e-5)
console.log(`${impactRatioChecks} wet wall and car impact wheel samples retained spin and signed slip. Fixed hub impulse and heat discrepancy ${impactImpulseError.toExponential(3)} Ns, ${impactHeatError.toExponential(3)} J`)
let counterRotation=0
for(const car of cars)for(const direction of [-1,1])for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{wet:true,damage:false})
  const dt=1/frequency
  sim.speed=direction*19;sim.steer=0.16*direction
  sim.wheels[3].bump=0.35
  contactPatch(sim,dt,points[0],0,0)
  sim.yaw=direction*1.35;sim.x=track.width+5.49
  sim.locate()
  const unloaded=sim.wheels[3]
  assert(unloaded.airborne&&!unloaded.slip&&!unloaded.landingSlip)
  for(const wheel of sim.wheels){
    const projection=(sim.speed-wheel.offset*sim.yawRate)*Math.cos(wheel.steer)+(sim.lat+wheel.arm*sim.yawRate)*Math.sin(wheel.steer)
    assert(Math.abs(wheel.hubSpeed-projection)<1e-8)
    if(!wheel.load)continue
    const actual=(wheel.rimSpeed-projection)/Math.max(1,Math.abs(projection))
    assert(Math.abs(wheel.slipRatio-Math.max(-2,Math.min(2,actual)))<1e-8)
  }
  assert(Math.abs(sim.wheels[1].hubSpeed-sim.wheels[0].hubSpeed)>0.01)
  sim.yaw=0;sim.x=0;sim.side=0
  contactPatch(sim,dt,points[0],0,0.65)
  if(sim.energy?.type==='EV')for(const wheel of sim.wheels){
    if(wheel.hubSpeed*wheel.rimSpeed>=0||!wheel.load)continue
    assert(!wheel.recoveryForce&&!wheel.recoverable)
    counterRotation++
  }
}
assert(counterRotation>0)
console.log(`${cars.length*6} oblique contacts passed steered hub projection and airborne isolation, ${counterRotation} counter-rotating EV wheels blocked regeneration`)
if(process.argv.includes('--impact-slip'))process.exit()

let reverseMirror=0,reverseSpread=0
for(const car of cars)for(const wet of [false,true]){
  const reversing=(direction,frequency)=>{
    const sim=new Drive(path,car,{wet,stability:true})
    sim.totalIndex=180;sim.reset(true)
    const stepInput=input=>sim.tick(1/frequency,input)
    for(let frame=0;frame<frequency*1.5;frame++)stepInput({brake:0.72,steer:0.45*direction})
    assert(sim.reversing&&sim.speed<0&&sim.yaw*direction<0)
    assert((sim.x+sim.wheels[2].arm*Math.sin(sim.yaw))*direction>0)
    const yaw=sim.yaw
    stepInput({})
    assert(!sim.reversing&&sim.speed<0)
    for(let frame=0;frame<frequency*2;frame++){
      const previous=Math.abs(sim.steer)
      stepInput({brake:0.34})
      assert(!sim.reversing&&Math.abs(sim.steer)<=previous&&sim.steer*direction>=0)
    }
    assert(sim.speed===0&&sim.lat===0&&sim.yawRate===0&&Math.abs(sim.steer)<1e-8)
    return yaw*direction
  }
  const right=reversing(1,120),left=reversing(-1,120)
  reverseMirror=Math.max(reverseMirror,Math.abs(right-left))
  reverseSpread=Math.max(reverseSpread,Math.abs(right-reversing(1,60)),Math.abs(right-reversing(1,240)))
}
assert(reverseMirror<1e-9&&reverseSpread<0.01)
console.log(`${cars.length*8} reverse turns and braking returns passed. Mirror error ${reverseMirror.toExponential(3)}, peak 60/120/240 Hz yaw spread ${reverseSpread.toFixed(5)} rad`)
for(const direction of [-1,1]){
  const incline={...path,get:index=>({...point(index),grade:0.12*direction})}
  const oval={...path,track:{...track,oval:true},get:index=>({...point(index),curve:0.01*direction})}
  for(const car of cars)for(const frequency of [60,120,240]){
    const sim=new Drive(incline,car,{wet:true,stability:true})
    sim.totalIndex=180;sim.reset(true)
    sim.speed=2
    const tick=brake=>sim.tick(1/frequency,{brake})
    for(let frame=0;frame<frequency*2;frame++)tick(1)
    assert(sim.speed===0&&sim.accel===0&&sim.lateral===0&&sim.hillHold>0&&sim.reverseTime===0)
    const stopped=sim.progress
    tick(0.35)
    for(let frame=0;frame<frequency*0.4;frame++)tick(1)
    assert(sim.progress===stopped&&!sim.reversing)
    for(let frame=0;frame<frequency/4;frame++)tick(1)
    assert(sim.reversing&&sim.speed<0&&sim.progress<stopped)
    const grid=new Drive(oval,car,{stability:true})
    grid.totalIndex=180;grid.reset(true)
    for(let frame=0;frame<frequency;frame++)grid.tick(1/frequency,{brake:1})
    assert(grid.reversing&&grid.speed<0&&grid.steer===0&&grid.yaw===0)
  }
}
console.log(`${cars.length*6} incline stops and oval reverse starts passed without premature reverse, false acceleration or unintended steer`)
let recoveredStops=0
for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{wet,stability:true})
  sim.totalIndex=180;sim.reset(true)
  sim.speed=-5;sim.reverseTime=1;sim.started=true
  if(wet)sim.tick(1/frequency,{})
  let brakeWork=0,recovered=0
  for(let frame=0;frame<frequency*2&&sim.speed<0;frame++){
    const previous=sim.speed
    sim.tick(1/frequency,{throttle:1})
    assert(!sim.reversing&&sim.throttle===0&&sim.brake===1)
    assert(sim.speed>previous&&sim.speed<=0)
    for(const wheel of sim.wheels)brakeWork+=wheel.brakeHeat/frequency
    if(sim.energy)recovered+=sim.energy.regenKW*1000/frequency
  }
  assert(sim.speed===0&&brakeWork>0)
  if(sim.energy?.type==='EV'){
    assert(recovered>0)
    recoveredStops++
  }
  sim.tick(1/frequency,{throttle:1})
  assert(sim.speed>0&&sim.throttle===1&&!sim.brake&&!sim.reverseCoast)
}
console.log(`${cars.length*6} reverse-to-drive stops used service brakes before traction, ${recoveredStops} EV stops recovered battery energy`)
if(process.argv.includes('--reverse-stop'))process.exit()

let wheelMismatch=0,wheelTimingError=0
const wheelTraces=new Map()
for(const car of cars)for(const frequency of [60,120,240]){
  const slow=new Drive(path,car,{stability:true}),fast=new Drive(path,car,{wet:true,stability:true})
  slow.started=fast.started=true
  const trace=[]
  for(const steer of [0.1,-0.05,0.1,1,-1,0])for(let frame=0;frame<frequency/4;frame++){
    slow.speed=5;fast.speed=55
    const before=fast.steer
    const input={steer,wheelSteer:true}
    slow.tick(1/frequency,input)
    fast.tick(1/frequency,input)
    assert(Math.abs(fast.steer-before)<=2.65/frequency+1e-10)
    if((frame+1)%(frequency/60)===0)trace.push(fast.steer)
    wheelMismatch=Math.max(wheelMismatch,Math.abs(slow.steer-fast.steer))
    if(car.rearSteer){
      for(const model of [slow,fast]){
        const left=Math.tan(model.wheels[0].steer),right=Math.tan(model.wheels[1].steer)
        const tangent=left+right?2*left*right/(left+right):0
        wheelMismatch=Math.max(wheelMismatch,Math.abs(Math.atan(tangent)-model.steer))
      }
    }else for(const corner of [0,1])wheelMismatch=Math.max(wheelMismatch,Math.abs(slow.wheels[corner].steer-fast.wheels[corner].steer))
  }
  if(frequency===60)wheelTraces.set(car.id,trace)
  else for(const [index,angle] of trace.entries())wheelTimingError=Math.max(wheelTimingError,Math.abs(angle-wheelTraces.get(car.id)[index]))
  assert(slow.steer<0&&fast.steer<0)
  slow.reset(true);fast.reset(true)
  slow.speed=5;fast.speed=55
  slow.tick(1/frequency,{steer:0.1})
  fast.tick(1/frequency,{steer:0.1})
  assert(slow.steer>fast.steer&&fast.steer>0)
}
assert(wheelMismatch<1e-10,`Speed-sensitive fixed steering error ${wheelMismatch} rad`)
assert(wheelTimingError<1e-10,`Direct steering timing error ${wheelTimingError} rad`)
console.log(`${cars.length*3} direct wheel traces at 5 and 55 m/s passed. Peak speed-dependent deviation ${wheelMismatch} rad, 60/120/240 Hz spread ${wheelTimingError.toExponential(3)} rad`)
for(const car of cars)for(const wheelSteer of [false,true])for(const direction of [-1,1]){
  const sim=new Drive({...path,track:{...track,oval:true}},car,{race:true,stability:true})
  const rivals=sim.rivals.map(rival=>rival.distance)
  const temperatures=sim.wheels.map(wheel=>wheel.temperature)
  const launch=sim.launchTime
  const steering={steer:0.6*direction,wheelSteer}
  for(let frame=0;frame<120;frame++)sim.tick(1/120,steering)
  const [left,right]=sim.wheels
  const expected=steering.steer*runtime.exports.steeringLock(car)
  assert(expected*direction>0&&Math.abs(sim.steer-expected)<1e-5&&left.steer*direction>0&&right.steer*direction>0,`${car.name} grid steering ${sim.steer} vs ${expected}`)
  assert(Math.abs(right.steer)*direction>Math.abs(left.steer)*direction)
  assert(!sim.started&&sim.time===0&&sim.clock===0&&sim.launchTime===launch)
  assert(sim.speed===0&&sim.progress===0&&sim.side===0&&sim.yaw===0)
  assert.deepEqual(sim.wheels.map(wheel=>wheel.temperature),temperatures)
  assert.deepEqual(sim.rivals.map(rival=>rival.distance),rivals)
  const angles=sim.wheels.map(wheel=>wheel.steer)
  sim.tick(1/120,{...steering,throttle:1})
  assert(sim.started&&sim.clock===1/120&&sim.speed>0)
  for(const wheel of sim.wheels)assert(Math.abs(angles[wheel.corner]-wheel.steer)<1e-5)
}
console.log(`${cars.length*4} grid steering trials preserved race state, wheel geometry and launch continuity`)
for(const car of cars)for(const wet of [false,true])for(const direction of [-1,1])for(const frequency of [60,120,240]){
  const dt=1/frequency
  const samples=[]
  for(const lifted of [-direction,0,direction]){
    const sim=new Drive(path,car,{wet})
    Object.assign(sim,{speed:36,side:direction*(track.width+1),sideTransfer:3*direction})
    for(const wheel of sim.wheels)if(wheel.side===lifted)wheel.bump=0.35
    contactPatch(sim,dt,points[0],0,0)
    const grounded=sim.wheels.filter(wheel=>wheel.load>0)
    assert.equal(grounded.length,lifted?2:4)
    const weight=grounded.reduce((sum,wheel)=>sum+wheel.load,0)
    const expected=grounded.reduce((sum,wheel)=>sum+wheel.load/weight*groundGrip(sim,wheel),0)
    assert(Math.abs(sim.surfaceGrip-expected)<1e-12)
    const grip=sim.surfaceGrip
    sim.side=0
    for(const wheel of sim.wheels)Object.assign(wheel,{bump:0.35,bumpVelocity:0})
    contactPatch(sim,dt,points[0],0,0)
    assert(sim.wheels.every(wheel=>!wheel.load))
    assert.equal(sim.surfaceGrip,grip)
    sim.tick(dt,{steer:0.1})
    const stick=sim.steer
    sim.steer=0
    sim.tick(dt,{steer:0.1,wheelSteer:true})
    samples.push({grip,stick,direct:sim.steer})
    sim.reset(true)
    assert.equal(sim.surfaceGrip,1)
  }
  const [outside,both,inside]=samples
  assert(outside.grip<both.grip&&both.grip<inside.grip)
  assert(outside.stick<both.stick&&both.stick<inside.stick)
  assert(outside.direct===both.direct&&both.direct===inside.direct)
}
console.log(`${cars.length*36} split-surface steering trials passed, including airborne grip hold and direct wheel bypass`)
if(process.argv.includes('--steering'))process.exit()

let peakSplitRatio=0,peakSpinTime=0
for(const car of cars)for(const frequency of [60,120,240])for(const direction of [-1,1]){
  const dt=1/frequency
  for(const film of [false,true]){
    const result=(stability,throttle=0)=>{
      const sim=new Drive(path,car,{wet:true,stability})
      sim.speed=22;sim.throttle=throttle
      if(film){
        for(const wheel of sim.wheels)if(wheel.side===direction)wheel.rotorFilm=0.8
      }else sim.side=direction*(track.width+1)
      contactPatch(sim,dt,points[0],0,film?0.42:1)
      const moment=sim.wheels.reduce((sum,wheel)=>sum-wheel.forceLong*wheel.offset,0)
      assert(sim.yawRate*moment>0&&sim.accel<0)
      if(film)assert(sim.yawRate*direction<0)
      return sim
    }
    const assisted=result(true),unassisted=result(false)
    const ratio=assisted.yawRate/unassisted.yawRate
    assert(ratio>0&&ratio<0.82,`${car.name} ${film?'film':'grass'} wet brake yaw ratio ${ratio}`)
    assert(assisted.accel/unassisted.accel>0.63)
    const halfway=result(true,0.06),opened=result(true,0.12)
    const brakeYaw=sim=>{
      const lateralMoment=sim.wheels.reduce((sum,wheel)=>sum+wheelLateral(wheel)*
        (Math.cos(wheel.steer)*wheel.arm+Math.sin(wheel.steer)*wheel.offset),0)
      return sim.yawRate-lateralMoment*dt/sim.setup.inertia*Math.exp(-0.214*dt)
    }
    assert(Math.abs(brakeYaw(halfway)-(brakeYaw(assisted)+brakeYaw(unassisted))/2)<1e-10)
    assert.equal(opened.yawRate,unassisted.yawRate)
    if(!film)peakSplitRatio=Math.max(peakSplitRatio,ratio)
  }
  const sim=new Drive(path,car,{wet:true,stability:true})
  sim.speed=0.04
  sim.yawRate=direction*1.8
  sim.tick(dt,{brake:1})
  assert(sim.yawRate*direction>0&&sim.yaw*direction>0&&sim.reverseTime===0&&sim.hillHold===0)
  while((sim.speed||sim.lat||sim.yawRate)&&sim.clock<3){
    const spinning=Math.abs(sim.yawRate)*sim.wallReach>0.45
    sim.tick(dt,{brake:1})
    if(spinning)assert.equal(sim.reverseTime,0)
    assert(!sim.reversing)
  }
  assert(sim.speed===0&&sim.lat===0&&sim.yawRate===0&&sim.hillHold>0)
  peakSpinTime=Math.max(peakSpinTime,sim.clock)
}
console.log(`${cars.length*12} wet split braking trials, peak grass yaw ratio ${peakSplitRatio.toFixed(3)}. ${cars.length*6} spin stops settled within ${peakSpinTime.toFixed(3)} s`)
for(const car of cars)for(const direction of [-1,1]){
  const baseline=new Drive(path,car,{wet:true,stability:true})
  const {frontShare,cg,trackFront}=baseline.setup
  baseline.speed=22
  contactPatch(baseline,1/120,points[0],0,1)
  const halfLoad=baseline.wheels[0].load
  const sample=(load,stability)=>{
    const sim=new Drive(path,car,{wet:true,stability})
    const light=sim.wheels[Number(direction>0)],heavy=sim.wheels[Number(direction<0)]
    sim.speed=22
    sim.sideTransfer=direction*(halfLoad-load*light.staticLoad)*trackFront/(car.mass*cg*(baseline.setup.frontRollShare??frontShare+0.041))
    contactPatch(sim,1/120,points[0],0,1)
    assert(Math.abs(light.load/light.staticLoad-load)<1e-10)
    return heavy.forceLong
  }
  const reduction=load=>1-sample(load,true)/sample(load,false)
  assert(Math.abs(reduction(0.15))<1e-10)
  assert(reduction(0.25)>0&&reduction(0.25)<reduction(0.35))
  for(const boundary of [0.15,0.35])assert(Math.abs(reduction(boundary+1e-5)-reduction(boundary-1e-5))<1e-4)
}
console.log(`${cars.length*2} left/right brake pressure release transitions passed at 15%, 25% and 35% support`)
let maxSplitDrift=0,maxSplitCost=0,maxSplitError=0
for(const car of cars){
  const stop=(direction,frequency,stability)=>{
    const split={...path,rubber:(index,across)=>across*direction>0?0.57:1}
    const sim=new Drive(split,car,{wet:true,stability})
    sim.speed=20
    let travel=0
    while((sim.speed||sim.lat||sim.yawRate)&&sim.clock<10){
      const previous=Math.hypot(sim.speed,sim.lat)
      sim.tick(1/frequency,{brake:1})
      travel+=(previous+Math.hypot(sim.speed,sim.lat))/(2*frequency)
      assert(!sim.reversing)
    }
    assert(sim.speed===0&&sim.lat===0&&sim.yawRate===0)
    const pose=[sim.x,sim.z,sim.yaw]
    for(let frame=0;frame<frequency/4;frame++)sim.tick(1/frequency,{})
    assert.deepEqual([sim.x,sim.z,sim.yaw],pose)
    return {travel,drift:sim.x*direction}
  }
  const baseline=stop(1,120,false),normal=stop(1,120,true),mirror=stop(-1,120,true),fine=stop(1,240,true)
  assert(Math.abs(normal.drift-mirror.drift)<1e-8)
  assert(Math.abs(normal.drift)<Math.abs(baseline.drift),`${car.name} drift ${normal.drift} m vs ${baseline.drift} m`)
  maxSplitDrift=Math.max(maxSplitDrift,Math.abs(normal.drift))
  maxSplitCost=Math.max(maxSplitCost,normal.travel/baseline.travel)
  maxSplitError=Math.max(maxSplitError,Math.abs(normal.drift-fine.drift))
}
console.log(`${cars.length*4} split friction stops, peak drift ${maxSplitDrift.toFixed(3)} m, peak travel ratio ${maxSplitCost.toFixed(3)}, peak 120/240 Hz drift spread ${maxSplitError.toFixed(3)} m`)
assert(maxSplitDrift<1&&maxSplitError<0.01&&maxSplitCost<1.38)
if(process.argv.includes('--split-brakes'))process.exit()

function combinedRelease(car,wet,frequency,braking){
  const sim=new Drive(path,car,{wet,stability:true})
  const tick=(force,brake)=>{
    Object.assign(sim,{speed:18,steer:0.05,lat:-0.7,yawRate:0,longTransfer:0,sideTransfer:0})
    contactPatch(sim,1/frequency,points[0],force,brake)
  }
  for(let frame=0;frame<frequency/6;frame++)tick(0,0)
  const thrust=braking?0:car.mass*4.5
  for(let frame=0;frame<frequency/6;frame++)tick(thrust,braking?0.4:0)
  const initial=sim.wheels.map(wheel=>wheel.sideReserve)
  assert(Math.min(...initial)<0.99,`${car.name} missing combined grip demand`)
  const samples=[]
  for(let frame=0;frame<frequency/6;frame++){
    const previous=sim.wheels.map(wheel=>wheel.sideReserve)
    tick(0,0)
    for(const wheel of sim.wheels){
      const before=previous[wheel.corner]
      assert(wheel.sideReserve>=before&&wheel.sideReserve<=1)
      if(before<0.999)assert(wheel.sideReserve>before&&wheel.sideReserve<1)
      const side=wheel.forceLat*Math.cos(wheel.steer)-wheel.forceLong*Math.sin(wheel.steer)
      assert(Math.abs(side)<=wheel.capacity*sim.setup.lateralGrip*wheel.sideReserve+1e-8)
    }
    if(frame+1===frequency/60)samples.push(...sim.wheels.map(wheel=>wheel.sideReserve))
  }
  for(const wheel of sim.wheels)assert(wheel.sideReserve>0.985)
  tick(thrust,braking?0.4:0)
  sim.reset(true)
  assert(sim.wheels.every(wheel=>wheel.sideReserve===1))
  return samples
}
let reserveError=0
for(const car of cars)for(const wet of [false,true])for(const braking of [false,true]){
  const samples=[60,120,240].map(frequency=>combinedRelease(car,wet,frequency,braking))
  for(const index of [0,1,2,3]){
    const values=samples.map(sample=>sample[index])
    reserveError=Math.max(reserveError,Math.max(...values)-Math.min(...values))
  }
}
assert(reserveError<0.005,`Combined grip spread ${reserveError}`)
console.log(`${cars.length*12} combined cornering releases at 60/120/240 Hz, peak lateral reserve spread ${reserveError.toFixed(6)}`)
function trailBrake(car,wet,frequency,direction){
  const sim=new Drive(path,car,{wet,stability:true})
  sim.speed=28
  let peakSlip=0,peakYaw=0,heading=0
  for(let frame=0;frame<2*frequency;frame++){
    const time=(frame+0.5)/frequency
    const steer=direction*0.47*Math.min(1,time*1.6,Math.max(0,(1.75-time)*1.25))
    const brake=0.54*Math.max(0,1-time/0.85)
    const throttle=0.67*Math.min(1,Math.max(0,(time-0.85)*1.6))
    sim.tick(1/frequency,{steer,throttle,brake})
    peakSlip=Math.max(peakSlip,Math.abs(Math.atan2(sim.lat,sim.speed)))
    peakYaw=Math.max(peakYaw,Math.abs(sim.yawRate))
    if(frame+1===frequency)heading=direction*sim.yaw
  }
  assert(sim.valid&&heading>0&&direction*sim.yaw>heading&&peakSlip<0.29,`${car.name} unstable trail brake at ${frequency} Hz, ${peakSlip} rad`)
  return {heading,yaw:direction*sim.yaw,peakSlip,peakYaw}
}
let trailHeading=0,trailSlip=0,trailMirror=0
for(const car of cars)for(const wet of [false,true]){
  const coarse=trailBrake(car,wet,60,1),normal=trailBrake(car,wet,120,1)
  const fine=trailBrake(car,wet,240,1),left=trailBrake(car,wet,120,-1)
  for(const field of ['heading','yaw','peakSlip','peakYaw'])trailMirror=Math.max(trailMirror,Math.abs(left[field]-normal[field]))
  for(const field of ['heading','yaw'])trailHeading=Math.max(trailHeading,Math.abs(fine[field]-coarse[field]),Math.abs(fine[field]-normal[field]))
  trailSlip=Math.max(trailSlip,normal.peakSlip)
}
console.log(`${cars.length*8} trail brake into power exit trials, peak slip ${trailSlip.toFixed(5)} rad, heading spread ${trailHeading.toFixed(5)} rad, mirror discrepancy ${trailMirror.toExponential(3)}`)
assert(trailHeading<0.03&&trailMirror<1e-7)
for(const car of cars)for(const wet of [false,true])for(const direction of [-1,1]){
  const sim=new Drive(path,car,{wet})
  Object.assign(sim,{speed:19,lat:-0.4*direction,sideTransfer:5*direction})
  for(const wheel of sim.wheels)wheel.slipAngle=Math.atan2(sim.lat,sim.speed)
  contactPatch(sim,1/120,point(0),0,0)
  for(const axle of [0,2]){
    const outer=sim.wheels[axle+Number(direction<0)],inner=sim.wheels[axle+Number(direction>0)]
    assert(outer.load>inner.load&&outer.forceLat*direction>inner.forceLat*direction)
    const stiffness=wheel=>Math.abs(wheel.forceLat/(wheel.capacity*wheel.slipAngle))
    assert(stiffness(outer)<stiffness(inner),`${car.name} outer tyre did not soften under transfer`)
  }
}
console.log(`${cars.length*8} wet and dry axle load transfers passed sublinear lateral force growth`)
const exitCars=cars.filter(car=>[33,34,36,39,41,45,47,48,51,55,56,59].includes(car.id))
for(const car of exitCars)for(const wet of [false,true])for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{wet,stability:true})
  Object.assign(sim,{speed:17,steer:0.06,lat:-0.4,throttle:0.72})
  for(let frame=0;frame<frequency/2;frame++){
    sim.yawRate=0
    const force=powertrain(sim,1/frequency,sim.throttle,false)
    contactPatch(sim,1/frequency,points[0],force,0)
  }
  assert.equal(sim.shift,0,`${car.name} still shifting during exit measurement`)
  const depleted=wheel=>wheel.sideReserve<0.99999
  assert.equal(sim.wheels.slice(0,2).every(depleted),car.drive!=='RWD',`${car.name} front drive reserve`)
  assert.equal(sim.wheels.slice(2).every(depleted),car.drive!=='FWD',`${car.name} rear drive reserve`)
  for(const wheel of sim.wheels){
    if(car.drive==='FWD'&&!wheel.front||car.drive==='RWD'&&wheel.front)assert.equal(wheel.sideReserve,1)
  }
}
console.log(`${exitCars.length*6} FWD, RWD and AWD power exits matched driven-axle grip usage`)
for(const car of cars)for(const frequency of [60,120,240])for(const direction of [-1,1]){
  const response=(lat,brake,aligned=false)=>{
    const sim=new Drive(path,car,{})
    Object.assign(sim,{speed:24,lat:lat*direction})
    for(const wheel of sim.wheels){
      if(aligned)wheel.staticToe=0
      wheel.slipAngle=Math.atan2(sim.lat,sim.speed)-wheel.staticToe
    }
    const [left,right]=sim.wheels
    const patch={...left}
    contactPatch(sim,1/frequency,points[0],0,brake)
    // Steering reads the post-suspension load with the pressure at step
    // entry. A subsequent heat update changes the next step's pressure.
    patch.load=left.load
    runtime.exports.footprint(patch)
    const length=patch.contactLength
    const scrub=(wheelLongitudinal(left)-wheelLongitudinal(right))*sim.setup.scrubRadius
    const trail=(scrub-sim.steeringTorque*sim.setup.steeringRatio)/(wheelLateral(left)+wheelLateral(right))
    const pneumatic=trail-left.rollingRadius*left.casterSin
    assert(pneumatic>=0&&pneumatic<=length/6)
    return pneumatic/length
  }
  const neutral=response(0.001,0,true),turn=response(0.8,0),combined=response(0.8,0.52),sliding=response(10,0)
  if(car.id===46){
    const factory=response(0.001,0)
    assert(factory<neutral&&factory>turn)
  }
  assert(neutral>0.166&&neutral>turn&&turn>combined&&combined>sliding&&sliding<0.001,`${car.name} pneumatic trail ${[neutral,turn,combined,sliding]}`)
}
console.log(`${cars.length*6} steering feedback tests passed pneumatic trail under lateral and combined loads`)
for(const side of [-1,1])for(const wet of [false,true])for(const car of cars){
  const bank=side*Math.tan(31*Math.PI/180)
  const slope={...path,track:{...track,oval:true},get:index=>({...point(index),bank})}
  const sim=new Drive(slope,car,{wet})
  const fraction=speed=>{
    Object.assign(sim,{speed,yawRate:0,longTransfer:0,sideTransfer:0})
    contactPatch(sim,1/120,slope.get(0),0,0)
    return -sim.holdAcross*(sim.normalGravity+sim.downforce/car.mass)/(9.81*sim.crossSlope)
  }
  const low=fraction(12),high=fraction(22)
  assert(Math.abs(low-1)<1e-10&&high===0)
  assert(Math.abs(fraction(17)-0.5)<1e-10)
  assert(low-fraction(12.01)<0.000004&&fraction(21.99)-high<0.000004)
  for(const speed of [13,15,19,21])assert(Math.abs(fraction(speed)-fraction(-speed))<1e-10)
}
console.log(`${cars.length*4} banked oval transitions passed support continuity and reverse symmetry`)
for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240])for(const direction of [-1,1]){
  const sim=new Drive(path,car,{wet,stability:false})
  const wheel=sim.wheels[car.drive==='FWD'?0:2]
  const mass=wheel.staticLoad/9.81*0.046+6
  sim.speed=8*direction
  wheel.overspeed=direction*13
  let dissipated=0
  for(let frame=0;frame<frequency&&wheel.overspeed;frame++){
    const initial=wheel.overspeed
    sim.yawRate=0
    contactPatch(sim,1/frequency,point(0),0,0)
    const final=wheel.overspeed
    const drag=wheel.load*rollingResistance(sim,wheel)*Math.tanh(wheel.hubSpeed*2.1)
    const traction=wheelLongitudinal(wheel)+drag
    const released=0.5*mass*((wheel.hubSpeed+initial)**2-(wheel.hubSpeed+final)**2)
    const work=(traction*wheel.hubSpeed+wheel.spinHeat)/frequency
    assert(Math.abs(released-work)<1e-7,`${car.name} free wheel energy ${released} versus ${work}`)
    assert(wheel.spinHeat>0&&traction*direction>0&&Math.abs(final)<Math.abs(initial))
    assert(wheel.tyreHeat>=wheel.spinHeat*0.383)
    dissipated+=wheel.spinHeat/frequency
  }
  assert.equal(wheel.overspeed,0)
  assert(Math.abs(dissipated-0.5*mass*13**2)<1e-7)
  sim.reset(true)
  assert.equal(wheel.spinHeat,0)
}
console.log(`${cars.length*12} free wheel releases balanced rotational energy, road impulse and slip heat`)
for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240])for(const direction of [-1,1]){
  const sim=new Drive(path,car,{wet,stability:false})
  const wheel=sim.wheels[car.drive==='FWD'?0:2]
  const mass=wheel.staticLoad/9.81*0.046+6
  sim.speed=8*direction
  wheel.overspeed=direction*13
  let time=0,braking=0
  while(wheel.overspeed&&time<1){
    const initial=wheel.overspeed
    sim.yawRate=0
    contactPatch(sim,1/frequency,point(0),0,0.42)
    const final=wheel.overspeed
    const drag=wheel.load*rollingResistance(sim,wheel)*Math.tanh(wheel.hubSpeed*2.1)
    const power=wheel.forceLong*sim.speed+drag*wheel.hubSpeed
    const slip=(wheel.tyreHeat-Math.abs(drag*wheel.hubSpeed)*0.407)/0.383
    const recovered=wheel.recoveryForce*wheel.signedSpeed
    const released=0.5*mass*((wheel.hubSpeed+initial)**2-(wheel.hubSpeed+final)**2)
    const work=(power+slip+wheel.brakeHeat+recovered)/frequency
    assert(Math.abs(released-work)<1e-7,`${car.name} braking runaway wheel energy ${released} versus ${work}`)
    assert(wheel.spinHeat>=0&&wheel.spinBrakeHeat>0&&wheel.brakeHeat>=wheel.spinBrakeHeat-1e-7)
    braking+=wheel.spinBrakeHeat/frequency
    time+=1/frequency
  }
  assert(time<0.24&&braking>0&&braking<0.5*mass*13**2)
  sim.reset(true)
  assert.equal(wheel.spinBrakeHeat,0)
}
console.log(`${cars.length*12} braked wheel releases balanced road impulse, rotor heat, tyre slip and regeneration`)
let lockCases=0
for(const car of cars)for(const frequency of [60,120,240])for(const wet of [false,true])for(const direction of [-1,1]){
  const sim=new Drive(path,car,{wet,stability:false,wear:false})
  sim.speed=direction*17
  const dt=1/frequency
  const wheel=sim.wheels[2]
  const mass=wheel.staticLoad/9.81*0.046+6
  contactPatch(sim,dt,point(0),0,0)
  const energy=0.5*mass*(wheel.radius*wheel.rotationRate)**2
  assert(energy>0)
  contactPatch(sim,dt,point(0),0,0,1)
  assert(wheel.handLocked&&wheel.rimSpeed===0&&wheel.recoveryForce===0)
  assert(Math.abs(wheel.brakeHeat*dt-energy)<1e-7)
  contactPatch(sim,dt,point(0),0,0,1)
  assert(wheel.rotorLoss===0&&wheel.brakeHeat===0&&wheel.tyreHeat>0)
  let speed=0,heat=0
  for(let frame=0;frame<frequency;frame++){
    contactPatch(sim,dt,point(0),0,0,0)
    assert(!wheel.handLocked&&wheel.brakeHeat===0&&wheel.recoveryForce===0)
    assert(direction*wheel.rimSpeed>speed-1e-9&&direction*wheel.rimSpeed<=17+1e-9)
    speed=direction*wheel.rimSpeed
    if(!frame)assert(speed>0&&speed<17)
    heat+=wheel.landingHeat*dt
    if(!wheel.landingSlip)break
  }
  assert(Math.abs(speed-17*Math.cos(wheel.staticToe))<1e-8&&Math.abs(energy-heat)<1e-7,car.name)
  sim.reset(true)
  assert(!wheel.releaseDirection&&!wheel.handLocked&&!wheel.rotorLoss)
  lockCases++
}
console.log(`${lockCases} grounded handbrake locks and releases balanced rotor heat and tyre slip in both directions`)
if(process.argv.includes('--handbrake-cycles')){
  let cycles=0,maximumError=0
  for(const car of cars)for(const direction of [-1,1])for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{wet:true,damage:false,wear:false})
    const dt=1/frequency
    sim.totalIndex=180
    sim.reset(true)
    sim.speed=direction*9
    for(const hand of [0,1,0])contactPatch(sim,dt,points[180],0,0,hand)
    const rear=sim.wheels[2]
    const prior=rear.rimSpeed
    assert(rear.releaseDirection===direction&&prior*direction>0)
    sim.yaw=direction*Math.PI/2
    sim.x=track.width+5.49
    sim.locate()
    assert(sim.impact>0&&!rear.releaseDirection&&rear.hubSpeed*prior<0)
    assert(rear.rimSpeed===prior)
    const mismatch=prior-rear.hubSpeed
    const mass=rear.staticLoad/9.81*0.046+6
    sim.yaw=0
    sim.x=0
    sim.side=0
    let slipHeat=0
    for(let frame=0;frame<frequency/2&&rear.landingSlip;frame++){
      contactPatch(sim,dt,points[180],0,0)
      slipHeat+=rear.landingHeat*dt
    }
    assert(!rear.landingSlip&&rear.rimSpeed*direction<0)
    assert(Math.abs(slipHeat-0.5*mass*mismatch**2)<1e-6)
  }
  for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240])for(const speed of [17,45]){
    const sim=new Drive(path,car,{wet,stability:false,wear:false})
    sim.speed=speed
    const dt=1/frequency
    contactPatch(sim,dt,point(0),0,0,0)
    const wheels=sim.wheels.slice(2)
    const kinetic=wheel=>0.5*(wheel.staticLoad/9.81*0.046+6)*(wheel.radius*wheel.rotationRate)**2
    const balance=wheels.map(kinetic)
    for(let frame=0;frame<frequency*1.5;frame++){
      const locked=frame<frequency&&(frame*5)%frequency<frequency*0.3
      contactPatch(sim,dt,point(0),0,0,Number(locked))
      for(const [index,wheel] of wheels.entries()){
        const traction=wheelLongitudinal(wheel)+wheel.load*rollingResistance(sim,wheel)
        const roadWork=locked?0:-traction*wheel.hubSpeed
        balance[index]+=(roadWork-wheel.landingHeat-wheel.rotorLoss)*dt
        maximumError=Math.max(maximumError,Math.abs(balance[index]-kinetic(wheel)))
        assert(wheel.recoveryForce===0&&wheel.rimSpeed>=0)
      }
    }
    cycles++
  }
  assert(maximumError<0.003)
  console.log(`${cycles} five-pulse handbrake cycles, peak per-wheel residual ${maximumError.toFixed(6)} J`)
  process.exit()
}
if(process.argv.includes('--combined'))process.exit()

const {pedalDemand}=runtime.exports
for(const softness of [0.36,0.55])for(const speed of [0,1,4,7.9,8,28]){
  let previous=0
  assert.equal(pedalDemand(0,speed,softness),0)
  for(let sample=1;sample<=1024;sample++){
    const travel=sample/1024
    const demand=pedalDemand(travel,speed,softness)
    assert(demand>previous&&demand<=travel)
    assert.equal(demand,pedalDemand(travel,-speed,softness))
    if(speed>=8)assert.equal(demand,travel)
    if(speed===0&&sample<100)assert(demand<0.72*travel)
    previous=demand
  }
  assert.equal(previous,1)
}
let crawlError=0
for(const car of cars){
  const samples=[60,120,240].map(frequency=>{
    const sim=new Drive(path,car,{stability:true})
    const hold=(input,seconds)=>{
      for(let frame=0;frame<frequency*seconds;frame++)sim.tick(1/frequency,input)
    }
    hold({throttle:0.1},0.5)
    const forward=sim.speed
    assert(forward>0&&sim.throttle===0.1)
    sim.reset(true)
    hold({brake:0.34},0.5)
    assert.equal(sim.reverseTime,0)
    hold({brake:0.4},0.4)
    assert.equal(sim.speed,0)
    assert.equal(sim.reversing,false)
    hold({brake:0.4},0.1)
    const initial=sim.speed
    assert.equal(sim.reversing,true)
    assert(initial<0&&sim.brake===0)
    hold({brake:0.1},0.5)
    assert(sim.speed<initial&&sim.reverseTime>0.42&&sim.brake===0)
    const reverse=sim.speed
    sim.tick(1/frequency,{brake:0.01})
    assert.equal(sim.reversing,false)
    assert(sim.reverseTime===0&&sim.throttle===0&&sim.brake===0.01)
    hold({brake:0.1},0.5)
    assert.equal(sim.speed,0)
    return [forward,reverse]
  })
  for(const axis of [0,1]){
    const speeds=samples.map(values=>values[axis])
    const difference=Math.max(...speeds)-Math.min(...speeds)
    assert(difference<0.025,`${car.name} crawl at 60/120/240 Hz: ${speeds}`)
    crawlError=Math.max(crawlError,difference)
  }
}
console.log(`${cars.length} cars passed low-speed pedals, reverse easing and release. Peak 60/120/240 Hz speed spread ${crawlError.toFixed(5)} m/s`)
for(const direction of [1,-1]){
  const incline={...path,get:index=>({...point(index),grade:direction*0.12})}
  for(const car of cars)for(const frequency of [60,120,240]){
    const sim=new Drive(incline,car,{stability:true})
    const tick=input=>sim.tick(1/frequency,input)
    const reverse=direction<0
    const weak=reverse?{brake:0.05}:{throttle:0.025}
    const strong=reverse?{brake:1}:{throttle:1}
    const arm=()=>{
      sim.totalIndex=180
      sim.reset(true)
      const start=sim.progress
      tick({brake:0.2})
      if(reverse)for(let frame=0;frame<Math.ceil(0.42*frequency);frame++)tick({brake:0.36})
      for(let frame=0;frame<frequency;frame++)tick(weak)
      assert.equal(sim.speed,0,`${car.name} rolled on incline while holding`)
      assert.equal(sim.reversing,reverse)
      assert.equal(sim.accel,0)
      assert.equal(sim.progress,start)
    }
    arm()
    for(let frame=0;frame<frequency/4;frame++)tick(strong)
    assert(sim.speed*direction>0&&sim.hillHold===0,`${car.name} failed uphill launch`)
    arm()
    for(let frame=0;frame<frequency/3&&sim.hillHold>0;frame++)tick(weak)
    assert(sim.speed*direction<0&&sim.hillHold===0,`${car.name} did not release hill hold`)
    assert.equal(sim.reversing,reverse)
    if(reverse){
      for(let frame=0;frame<frequency/2;frame++)tick(weak)
      assert(sim.speed>0&&sim.reverseTime===0&&sim.brake===0.05)
      for(let frame=0;frame<frequency/2;frame++)tick({brake:0.34})
      assert(sim.speed===0&&sim.reverseTime===0&&sim.hillHold>0)
    }
  }
}
console.log(`${cars.length*6} forward and reverse incline tests passed weak input, release and timeout`)
for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{stability:true,wet})
  const throttle=0.1
  for(let frame=0;frame<frequency/2;frame++)sim.tick(1/frequency,{throttle,brake:1})
  assert(sim.speed===0&&sim.progress===0&&sim.accel===0,`${car.name} crept against full brakes`)
  assert(sim.reverseTime===0&&sim.throttle===throttle&&sim.brake===1)
  assert(sim.wheels.every(wheel=>wheel.brakeHeat===0&&wheel.tyreHeat===0&&wheel.shaftPower===0))
  for(let frame=0;frame<frequency/4;frame++)sim.tick(1/frequency,{throttle,brake:0.001})
  assert(sim.speed>0&&sim.progress>0,`${car.name} stayed locked after easing brake`)
  sim.speed=2
  for(let frame=0;frame<frequency;frame++){
    sim.tick(1/frequency,{throttle,brake:1})
    assert(sim.speed>=0,`${car.name} reversed under brake at ${frequency} Hz: ${sim.speed}`)
  }
  assert(sim.speed<1e-4,`${car.name} kept rolling at ${frequency} Hz: ${sim.speed}`)
}
console.log(`${cars.length*6} wet and dry simultaneous pedal tests passed static balance and release`)
for(const grade of [-0.12,0,0.12]){
  const incline={...path,get:index=>({...point(index),grade})}
  for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240]){
    const sim=new Drive(incline,car,{stability:true,wet})
    const dt=1/frequency
    for(let frame=0;frame<frequency/2;frame++)sim.tick(dt,{hand:true,throttle:0.1})
    assert(Math.abs(sim.speed)<1e-8&&Math.abs(sim.progress)<1e-8,`${car.name} crept with handbrake`)
    assert(sim.wheels.every(wheel=>Math.abs(wheel.rimSpeed)<1e-8&&wheel.brakeHeat<1e-7))
    const reaction=sim.wheels.reduce((sum,wheel)=>sum+wheel.forceLong,0)
    assert(Math.abs(reaction-car.mass*1.034*9.81*grade)<1e-7)
    for(let frame=0;frame<frequency/4;frame++)sim.tick(dt,{throttle:grade?1:0.1})
    assert(sim.speed>0&&sim.progress>0)
  }
}
for(const car of [cars[40],cars[55]]){
  const sim=new Drive(path,car,{stability:true})
  for(let frame=0;frame<120;frame++)sim.tick(1/120,{hand:true,throttle:1})
  assert(sim.speed>0&&sim.wheels.slice(2).every(wheel=>wheel.handLocked&&wheel.rimSpeed===0))
}
console.log(`${cars.length*18} handbrake hill holds resisted light throttle and released, AWD and FWD exceeded static grip`)
for(const car of cars)for(const wet of [false,true])for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{stability:true,wet})
  const dt=1/frequency
  for(const handTravel of [0.5,1,0]){
    sim.tick(dt,{handTravel})
    assert(sim.handTravel===handTravel&&!sim.started&&sim.clock===0&&sim.progress===0)
  }
  for(let frame=0;frame<frequency/3;frame++)sim.tick(dt,{handTravel:0.5,throttle:0.1})
  assert(Math.abs(sim.speed)<1e-8&&Math.abs(sim.progress)<1e-8,`${car.name} crept at half travel`)
  assert(sim.wheels.every(wheel=>Math.abs(wheel.rimSpeed)<1e-8&&wheel.brakeHeat<1e-7))
  sim.tick(dt,{handTravel:0.005,throttle:0.1})
  assert(sim.speed>0&&sim.progress>0,`${car.name} failed to release with residual handbrake travel`)
}
console.log(`${cars.length*6} handbrake grid inputs, half-travel static holds and partial releases passed`)
for(const direction of [-1,1])for(const bank of [0,0.05,-0.25]){
  const incline={...path,get:index=>({...point(index),bank:bank*direction}),track:{...track,oval:Math.abs(bank)>0.1}}
  for(const car of cars)for(const wet of [false,true]){
    const sim=new Drive(incline,car,{stability:true,wet})
    sim.steer=direction*0.42
    for(let frame=0;frame<30;frame++)sim.tick(1/120,{steer:direction,hand:true,throttle:0.1})
    assert(sim.speed===0&&sim.lat===0&&sim.progress===0&&sim.side===0,`${car.name} wandered with handbrake on ${bank}`)
    assert(sim.yaw===0&&sim.yawRate===0&&sim.wheels.every(wheel=>wheel.brakeHeat===0))
    const torque=sim.wheels.reduce((sum,wheel)=>sum+wheel.forceLat*wheel.arm-wheel.forceLong*wheel.offset,0)
    assert(Math.abs(torque)<1e-7)
  }
}
console.log(`${cars.length*12} left and right steered handbrake trials passed on level ground, crossfall and oval banking`)
let parkingPeak=0
for(const car of cars)for(const handTravel of [0.21,0.5,1])for(const steer of [-0.5,0,0.5]){
  for(const side of [-1,1])for(const ratio of [0.01,0.25,0.5,1]){
    const incline={...path,get:index=>({...point(index),bank:0.25,grade:-0.12}),track:{...track,oval:true},
      rubber:(index,across)=>across*side>0?ratio:1}
    const sim=new Drive(incline,car,{stability:true,wet:true})
    sim.steer=steer
    sim.tick(1/120,{throttle:1,handTravel,steer})
    for(const wheel of sim.wheels.slice(2)){
      const sine=Math.sin(wheel.steer),cosine=Math.cos(wheel.steer)
      const along=(wheel.forceLong*cosine+wheel.forceLat*sine)/sim.setup.longitudinalGrip
      const across=(wheel.forceLat*cosine-wheel.forceLong*sine)/sim.setup.lateralGrip
      const usage=Math.hypot(along,across)/wheel.capacity
      assert(usage<=1+1e-8,`${car.name} exceeded contact limit with ${ratio} grip at ${handTravel} travel`)
      parkingPeak=Math.max(parkingPeak,usage)
    }
  }
}
console.log(`${cars.length*72} split-grip banked hill starts, peak rear friction usage ${parkingPeak.toFixed(6)}`)
for(const grade of [-0.12,0.12])for(const car of cars)for(const frequency of [60,120,240]){
  const incline={...path,get:index=>({...point(index),grade})}
  const sim=new Drive(incline,car,{stability:true,wet:true})
  const dt=1/frequency
  for(const mode of ['weak','rear','all']){
    sim.totalIndex=180
    sim.reset(true)
    sim.started=true
    sim.tick(dt,{hand:true})
    assert(sim.speed===0&&sim.hillHold>0)
    if(mode!=='weak')for(const wheel of sim.wheels)if(!wheel.front||mode==='all')wheel.bump=0.35
    sim.tick(dt,{handTravel:mode==='weak'?0.05:1,brake:mode==='all'?0.28:0})
    assert(sim.speed*grade<0&&sim.hillHold===0,`${car.name} held without grip in ${mode}`)
    if(mode!=='weak')assert(sim.wheels.slice(2).every(wheel=>wheel.load===0&&wheel.forceLong===0))
    if(mode==='all')assert(Math.abs(sim.accel+9.81*grade)<1e-8)
    for(const wheel of sim.wheels)Object.assign(wheel,{bump:0,bumpVelocity:0})
    sim.tick(dt,{hand:true})
    assert(sim.speed===0&&sim.hillHold>0,`${car.name} failed to hold after ${mode}`)
  }
}
console.log(`${cars.length*18} weak, rear lift and four-wheel lift hill holds released and recovered`)
let coastSpread=0
for(const car of cars)for(const direction of [-1,1]){
  const distances=[60,120,240].map(frequency=>{
    const sim=new Drive(path,car,{stability:true})
    sim.totalIndex=180
    sim.reset(true)
    const start=sim.progress
    sim.started=true
    sim.speed=0.18*direction
    for(let frame=0;frame<frequency*10&&sim.speed;frame++){
      const previous=sim.speed*direction
      sim.tick(1/frequency,{})
      assert(sim.speed*direction>=0&&sim.speed*direction<previous)
    }
    assert.equal(sim.speed,0,`${car.name} did not settle from crawl`)
    const distance=(sim.progress-start)*direction
    assert(distance>0.05&&distance<1,`${car.name} coasting distance ${distance}`)
    return distance
  })
  coastSpread=Math.max(coastSpread,Math.max(...distances)-Math.min(...distances))
}
assert(coastSpread<0.006)
console.log(`${cars.length*2} coasting tests passed. Peak 60/120/240 Hz distance spread ${coastSpread.toFixed(5)} m`)
for(const car of cars)for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{stability:true})
  let previous=Infinity
  for(const brake of [0.015,0.04,0.08,0.14,0.3]){
    sim.reset(true)
    sim.speed=0.23
    for(let frame=0;frame<frequency*5&&sim.speed>0;frame++)sim.tick(1/frequency,{brake})
    assert.equal(sim.speed,0)
    assert(sim.progress<previous,`${car.name} failed progressive crawl braking at ${brake} and ${frequency} Hz`)
    previous=sim.progress
  }
}
console.log(`${cars.length*3} brake sweeps passed decreasing crawl stopping distance`)
if(process.argv.includes('--pedals'))process.exit()

const {brakeCapacity}=runtime.exports
for(const car of cars){
  const trials=[60,120,240].map(frequency=>{
    const sim=new Drive(path,car,{wet:true})
    const [wheel,hot,stationary,unloaded]=sim.wheels
    for(const corner of sim.wheels)Object.assign(corner,{water:1,rollingSpeed:30,rimSpeed:30,brakeTemp:55})
    hot.brakeTemp=250;stationary.rollingSpeed=0;unloaded.load=0
    for(let frame=0;frame<frequency*2;frame++)for(const corner of sim.wheels)heat(sim,1/frequency,corner)
    assert(hot.rotorFilm===0&&stationary.rotorFilm===0&&unloaded.rotorFilm===0)
    const wet=wheel.rotorFilm
    assert(wet>0.45&&wet<0.7)
    const dryCapacity=()=>brakeCapacity(sim.setup.brakes,{...wheel,rotorFilm:0})
    assert(Math.abs(brakeCapacity(sim.setup.brakes,wheel)-dryCapacity()*(1-wet*(car.id===49?0.128:0.16)))<1e-10)
    sim.reset()
    assert.equal(wheel.rotorFilm,wet)
    const coasting={...wheel,rollingSpeed:30,rimSpeed:30,water:0}
    Object.assign(wheel,{rollingSpeed:30,rimSpeed:30,water:0,brakeHeat:wheel.staticLoad*14})
    for(let frame=0;frame<frequency/4;frame++){
      heat(sim,1/frequency,coasting)
      heat(sim,1/frequency,wheel)
    }
    assert(coasting.rotorFilm<wet&&wheel.rotorFilm<coasting.rotorFilm*0.05)
    assert(brakeCapacity(sim.setup.brakes,wheel)>0.99*dryCapacity())
    return [wet,coasting.rotorFilm,wheel.rotorFilm]
  })
  for(const index of [0,1,2]){
    const samples=trials.map(values=>values[index])
    assert(Math.max(...samples)-Math.min(...samples)<0.001)
  }
}
console.log(`${cars.length*3} wet brake film trials passed spray, temperature, wipe and airflow recovery`)
for(const car of cars)for(const frequency of [60,120,240]){
  const sample=corner=>{
    const sim=new Drive(path,car,{wet:true})
    sim.speed=22
    if(corner!==null)sim.wheels[corner].rotorFilm=0.58
    contactPatch(sim,1/frequency,point(0),0,0.25)
    return [sim.accel,sim.yawRate,sim.steeringPull]
  }
  const baseline=sample(null),left=sample(0),right=sample(1)
  assert(left[0]>baseline[0]&&right[0]>baseline[0])
  for(const field of [1,2]){
    assert(Math.abs(baseline[field])<1e-9)
    assert(Math.abs(left[field]+right[field])<1e-9&&left[field]*right[field]<0)
  }
}
console.log(`${cars.length*3} split wet rotor trials passed mirrored braking yaw and steering pull`)
if(process.argv.includes('--rotor-film'))process.exit()

for(const id of [36,44,45,46,52,53,54])assert.equal(new Drive(path,cars[id],{}).setup.brakes.material,'ceramic')

for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive(path,car,{wet})
  for(const wheel of sim.wheels){
    const disc=sim.setup.brakes.discs[wheel.front?0:1]
    const classic=classicHardware[car.id],road=roadHardware[car.id],hyper=hyperHardware[car.id]??(car.id<60&&!ironRoad.includes(car.id)?road:null),historic=historicHardware[car.id]??racingHardware[car.id]
    const vintage=classic||car.id===5
    const base=vintage?300:historic?(wheel.front?355:345):hyper?(wheel.front?400:390):car.type==='G'||road?(wheel.front?390:370):(wheel.front?370:330)
    const compact=compactHardware[car.id],drum=car.id===58&&!wheel.front
    const diameter=compact?(wheel.front?275:260):base
    const area=drum?(217**2+4*217*55)/(2*260**2):(disc/diameter)**2
    const thick=(classic??hyper??historic??road)?.[1]??(car.id===15?[35.7,32.1]:[36,32])
    const thickness=wheel.front?thick[0]/(vintage?25:36):thick[1]/(vintage?24:32)
    const gtiRear=car.id===56&&!wheel.front
    const gtiVolume=(Math.PI*(155**2-72.85**2)*13.11+36*4.4*70.55*9.89)/(Math.PI*(130**2-61.1**2)*12)
    const volume=drum?((217**2-201**2)*55+(201**2-90**2)*7)/((260**2-130**2)*12):gtiRear?gtiVolume:compact?area*(wheel.front?compact[1][0]/35:compact[1][1]/12):area*thickness
    const capacity=car.id===46?blackwingCapacity(wheel.front):sim.setup.brakes.capacity*(wheel.front?1.09:0.88)*volume
    const ambient=sim.setup.roadTemperature
    const initial=540
    const expected=area*(initial-ambient)*16+radiatedPower(sim.setup.brakes,wheel.front,initial,ambient)
    Object.assign(wheel,{brakeTemp:initial,temperature:ambient})
    heat(sim,1/120,wheel)
    const removed=thermalChange(sim.setup.brakes,wheel.brakeTemp,initial)*capacity
    const gained=(wheel.temperature-ambient)*10400
    // At rest the tread starts at ambient and sheds some of the incoming
    // heat during this very step. Integrate the fraction still stored.
    const interval=15/(120*10400)
    const retained=(1+4*Math.exp(-interval/2)+Math.exp(-interval))/6
    // Disc brakes also soak heat into the caliper (brake-heat-soak-notes.md).
    // Recover the disc-to-caliper share from the caliper's stored heat and its
    // parked, unbraked exchange rates, using the shared interval-mean temperature.
    const caliperScale=(wheel.front?sim.setup.brakes.frontScale:sim.setup.brakes.rearScale)??1
    const fromDisc=2.2*caliperScale,toAir=3.5*caliperScale
    const caliperStored=wheel.caliperTemp===undefined?0:(wheel.caliperTemp-ambient)*1650*caliperScale
    const caliperMean=(fromDisc*initial+toAir*ambient-caliperStored*120)/(fromDisc+toAir)
    const soaked=wheel.caliperTemp===undefined?0:fromDisc*(initial-caliperMean)/120
    assert(gained>0&&Math.abs((removed-gained/retained-soaked)*120-expected)<1e-6)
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
  wheel.brakeTemp=80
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
for(const id of [1,12,16,33,39,40,41,42,43,56])for(const wet of [false,true]){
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
const redBull2023={
  BH:[21,18.5,-3.1,-1.8],SA:[22.5,21,-3.1,-1.75],AU:[23,21,-3.1,-1.75],AZ:[25,23,-3.1,-1.75],US2:[24,20.5,-3.1,-1.75],
  IT2:[24.5,21.5,-3.1,-1.75],MC:[21,19.5,-3.1,-1.8],ES:[23,20,-3.1,-1.75],CA:[22,20.5,-3.1,-1.8],AT:[23,20,-3.1,-1.75],
  GB:[26.5,23,-2.75,-1.5],HU:[22,19,-3.1,-1.8],BE:[25,23,-2.75,-1.5],NL:[24,21,-3,-1.8],IT:[24.5,22.5,-3,-1.8],
  SG:[22,19,-3.1,-1.8],JP:[25,23,-2.75,-1.5],QA:[25,21.5,-2.75,-1.5],US:[23,20,-3,-1.75],MX:[23.5,20.5,-3.1,-1.75],
  BR:[23,21,-3.1,-1.8],US3:[27,24.5,-3,-1.75],AE:[22,20,-3.1,-1.8]
}
const ferrari2024={
  BH:[22,19,-3.1,-1.8],SA:[24,21,-3.1,-1.75],AU:[24,21.5,-3.1,-1.75],JP:[25,23,-2.75,-1.5],CN:[26,22,-3,-1.75],
  US2:[25,21.5,-3,-1.75],IT2:[25.5,22,-3,-1.75],MC:[20,19,-3.1,-1.8],CA:[23.5,20.5,-3.1,-1.8],ES:[25.5,21,-3,-1.75],
  AT:[23,20,-3,-1.75],GB:[26.5,23.5,-2.75,-1.5],HU:[22,20,-3.1,-1.8],BE:[26,24.5,-2.75,-1.5],NL:[25,22.5,-3,-1.75],
  IT:[25.5,23.5,-3,-1.8],AZ:[26.5,25.5,-3,-1.75],SG:[22,20,-3.1,-1.8],US:[23.5,22,-3,-1.75],MX:[23,21,-3,-1.75],
  BR:[24,22,-3,-1.75],US3:[28,26,-3,-1.75],QA:[26,22.5,-2.75,-1.5],AE:[22.5,21,-3,-1.8]
}
const mercedes2020={
  AU:[22.5,20.5,-3.1,-1.8],AT:[24.5,19,-3.1,-1.8],HU:[20,18,-3.1,-1.8],GB:[25,21,-2.75,-1.75],ES:[23,20.5,-3.1,-1.75],
  BE:[24.5,21,-2.75,-1.5],IT:[26,21.5,-3,-1.8],IT3:[25,20.5,-3,-1.8],RU:[24,20,-3.1,-1.8],DE:[22.5,19,-3.1,-1.8],
  PT:[23,19.5,-3.1,-1.8],IT2:[23,20,-3.1,-1.8],TR:[23,20,-3.1,-1.8],BH:[22.5,21,-3.1,-1.8],AE:[23,20,-3.1,-1.8]
}
const venues=[...new Set([...grandPrix,...Object.keys(mercedes2020)])]
const seasonSetups={1:redBull2023,2:ferrari2024,4:mercedes2020}
for(const id of [1,2,4,33])for(const wet of [false,true]){
  const baseline=new Drive(path,cars[id],{wet})
  for(const [round,venue] of venues.entries()){
    assert(tracks.some(entry=>entry.id===venue))
    const sim=new Drive({...path,track:{...track,id:venue}},cars[id],{wet,race:true})
    for(const wheel of sim.wheels){
      const season=wet?null:seasonSetups[id]?.[venue]
      const original=baseline.wheels[wheel.corner]
      const pressure=season?.[wheel.front?0:1]??(wheel.front?frontPsi:rearPsi)[round]
      const localKPa=localPressure(venue)
      const preheatRatio=(original.startPressureKPa+101.325)/(original.hotPressureKPa+101.325)
      const reference=wet||id===33||!pressure?(original.hotPressureKPa+localKPa)*preheatRatio-localKPa:pressure*6.894757293
      assert(Math.abs(wheel.startPressureKPa-reference)<1e-8,`${venue} start pressure for ${cars[id].name}`)
      const camber=season?season[wheel.front?2:3]*Math.PI/180:original.staticCamber
      assert(Math.abs(wheel.staticCamber-camber)<1e-10)
      for(const rival of sim.rivals){
        assert.equal(rival.wheels[wheel.corner].startPressureKPa,wheel.startPressureKPa)
        assert.equal(rival.wheels[wheel.corner].staticCamber,wheel.staticCamber)
      }
    }
  }
}
console.log(`${venues.length} venues, 62 season-specific slick pressure references, camber limits, wet and non-Formula overrides passed`)

for(const car of cars)for(const wet of [false,true]){
  const sim=new Drive({...path,track:{...track,id:'IT'}},car,{wet,race:true})
  for(const wheel of sim.wheels){
    const {pressureKPa,hotPressureKPa,contactArea,gasTemp,temperature,atmosphereKPa}=wheel
    assert(pressureKPa>135&&pressureKPa<hotPressureKPa&&hotPressureKPa<320)
    assert(contactArea>0&&wheel.contactLength<=wheel.radius*0.66+1e-10)
    assert.equal(sim.rivals[0].wheels[wheel.corner].pressureKPa,pressureKPa)
    if(!wet&&seasonSetups[car.id])assert(Math.abs(pressureKPa/6.894757293-seasonSetups[car.id].IT[wheel.front?0:1])<1e-8)
    if([33,60,61].includes(car.id))assert(Math.abs(hotPressureKPa-250)<1e-8)
    wheel.temperature=temperature+40
    heat(sim,0.1,wheel)
    assert(wheel.gasTemp>gasTemp&&wheel.gasTemp<gasTemp+1&&wheel.pressureKPa>pressureKPa)
    assert(wheel.contactArea<contactArea)
    assert(Math.abs((wheel.pressureKPa+atmosphereKPa)/(pressureKPa+atmosphereKPa)-(wheel.gasTemp+273.15)/(gasTemp+273.15))<1e-10)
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
  const previous=wheel.spin,loss=wheel.pressureLoss
  sim.speed=24
  contactPatch(sim,1/120,point(0),0,0)
  const deflection=Math.min(0.075*wheel.radius,wheel.runFlatHeight?0.22*wheel.runFlatHeight:Infinity)
  const radius=wheel.radius-deflection*loss**2*Math.min(1.2,wheel.load/wheel.staticLoad)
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
  assert(Math.abs(wheel.spin-start-rate*Math.expm1(-0.12/frequency)/0.12)<1e-8)
  sim.reset()
  assert(!wheel.rotationRate&&!wheel.spin)
}
console.log(`${cars.length*6} airborne wheels retained forward and reverse angular velocity until reset`)

for(const car of cars)for(const frequency of [60,120,240])for(const sign of [-1,1]){
  const sim=new Drive(path,car,{})
  sim.speed=sign*22
  contactPatch(sim,1/frequency,points[0],0,0)
  const wheel=sim.wheels[2]
  const initial=wheel.rotationRate
  wheel.bump=0.32
  contactPatch(sim,1/frequency,points[0],0,0,1)
  const parking=wheel.staticLoad*car.grip*sim.setup.longitudinalGrip*1.16*wheel.brakeEfficiency
  assert(!wheel.load&&!wheel.tyreHeat&&!wheel.forceLong&&!wheel.recoveryForce)
  assert(wheel.brakeHeat>0)
  checkFreeWheel(wheel,initial,1/frequency,parking)
  assert(wheel.rimSpeed*sign>=0)
}
console.log(`${cars.length*6} airborne handbrake tests converted wheel rotational energy into brake heat`)

for(const car of cars)for(const frequency of [60,120,240])for(const corner of [0,1])for(const gap of [-8,8]){
  const sim=new Drive(path,car,{})
  sim.speed=22
  const wheel=sim.wheels[corner]
  wheel.airborne=true
  wheel.rotationRate=(sim.speed*Math.cos(wheel.staticToe)+gap)/wheel.radius
  const mass=wheel.staticLoad/9.81*0.046+6
  let dissipated=0,impulse=0
  for(let step=0;step<frequency/3;step++){
    contactPatch(sim,1/frequency,points[0],0,0)
    if(!step)assert(sim.steeringPull*wheel.side*gap<0)
    const longitudinal=wheelLongitudinal(wheel)+wheel.load*0.0134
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
    // Set the gas charge so the load-dependent footprint refresh retains
    // the prescribed gauge pressure before the tyre forces are evaluated.
    const target=wheel.hotPressureKPa*pressure
    wheel.charge=(target+wheel.atmosphereKPa)/(wheel.gasTemp+273.15)
    runtime.exports.footprint(wheel)
    assert(Math.abs(wheel.pressureKPa-target)<1e-10)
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
  const tyre=sim.wheels[0],preview={front:true,treadWidth:tyre.treadWidth,contactLength:tyre.contactLength,
    rollingRadius:tyre.rollingRadius,steer:tyre.steer,pressureKPa:tyre.pressureKPa,sidewallPressureKPa:tyre.sidewallPressureKPa}
  const predicted=runtime.exports.previewHydro(path,point(0),0,across,{speed,settings:sim.settings},tyre)
  const grip=wetGrip(sim,tyre,point(0),0,across,0,speed)
  assert.equal(predicted,tyre.hydro)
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
  // Unloaded steps write no samples and close the full trail into history
  // (tyre-water-trail-check.mjs).
  assert.equal(lead.waterTrail.count,0)
  assert.deepEqual(lead.waterTrail.history.map(entry=>entry.count),[128])
  assert(!sim.rivals[0].wheels[corner-2].waterTrail)
  sim.clock+=0.3
  const delayed=film(0)
  assert(delayed>covered&&delayed<baseline)
  lead.load=lead.staticLoad
  recordWaterTrail(lead,track.length+3,0,42,sim.clock)
  assert.equal(film(0),delayed)
  assert.equal(lead.waterTrail.count,1)
  assert.equal(lead.waterTrail.history[0].count,127)
  sim.clock+=0.76
  assert(Math.abs((baseline-film(0))/(baseline-delayed)-Math.exp(-1))<1e-9)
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
  const delayed=film()
  assert(delayed>wetLine&&delayed<baseline)
  recordWaterTrail(lead,12,0,0,sim.clock)
  recordWaterTrail(copy,12,0,-1,sim.clock)
  assert.equal(film(),delayed)
  assert.equal(lead.waterTrail.count,0)
  assert.equal(copy.waterTrail.count,0)
  sim.clock+=0.76
  assert(Math.abs((baseline-film())/(baseline-delayed)-Math.exp(-1))<1e-9)
  for(const wheel of [lead,copy])recordWaterTrail(wheel,12,0,42,0)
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
    // Align this footprint to the road for the mirror comparison. With
    // stock toe the two shoulders sample different longitudinal stations.
    sim.yaw=sim.road.yaw-wheel.steer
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
  [49,150,284,1.08],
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
  [49,2.1,4.3,9.4],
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
  [36,[4.056,2.301,1.595,1.248,1.001,0.796],3.70,0.351],
  [37,[5.25,3.36,2.172,1.72,1.316,1,0.822,0.64],3.154,0.328],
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
assert.deepStrictEqual(winged.setup.gears,touring.setup.gears)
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

function setHybridSpeed(sim,speed){
  const fraction=speed*3.6/sim.car.limit
  const index=sim.setup.gears.findIndex(ratio=>ratio*0.95>fraction)
  assert(index>=0)
  sim.speed=speed
  sim.gear=index+1
  sim.shift=0
  sim.rev=fraction/sim.setup.gears[index]
}

function hybridCycle(car,frequency){
  const sim=new Drive(path,car,{stability:true})
  const {energy,wheels}=sim
  assert.equal(energy.frontMotor,[6,8,9,10].includes(car.id))
  assert.equal(energy.prototype,car.type==='P')
  assert.equal(energy.lapUseLimit,Infinity)
  assert.equal(energy.lapRegenLimit,Infinity)
  const initial=energy.soc*energy.capacity
  setHybridSpeed(sim,65)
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
  setHybridSpeed(sim,65);energy.soc=0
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
  setHybridSpeed(hybrid,40)
  hybrid.tick(1/120,{throttle:1})
  assert(hybrid.energy.motorTorque.every(value=>value>0))
  hybrid.tick(1/120,{brake:1})
  assert(hybrid.energy.motorTorque.every(value=>value<0))
  if(car.id===29){
    setHybridSpeed(hybrid,80)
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
  const base=car.base/(1-(car.rearSteer?.[0]??0))
  let lock=car.turnRadius?Math.atan(base/(Math.sqrt(car.turnRadius**2-base**2)-car.wheels[0][0]/2)):car.type==='F'?0.513:car.type==='R'?0.621:0.57
  if(car.rearLock){
    const arm=car.base+(car.wheels[0][0]+car.wheels[1][0])/2*Math.tan(car.rearLock)
    const angle=Math.asin(arm*Math.cos(car.rearLock)/car.turnRadius)-car.rearLock
    lock=Math.atan2(car.turnRadius*Math.sin(angle),car.turnRadius*Math.cos(angle)-car.wheels[0][0]/2)
  }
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
    for(let edge=-Math.max(250,Math.ceil(wheel.treadWidth*500));edge<=1900;edge++){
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
