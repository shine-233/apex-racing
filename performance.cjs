const esbuild=require('esbuild')
const assert=require('node:assert/strict')
const bundle=esbuild.buildSync({
  stdin:{contents:`export {cars,route,tracks} from './catalog.js';export {Drive} from './drive.js';export {contactPatch,powertrain,driveSplit,groundGrip,footprint} from './tyres.js';export {frontDrive} from './transmission.js';export {accountPower} from './energy.js';export {runningSurface} from './surface.js';export {storedBrakeHeat,brakeCooling} from './brakes.js'`,resolveDir:__dirname},
  bundle:true,platform:'node',format:'cjs',write:false
})
const runtime={exports:{}}
new Function('module','exports','require',bundle.outputFiles[0].text)(runtime,runtime.exports,require)
const {Drive,cars,route,tracks,contactPatch,powertrain,runningSurface}=runtime.exports
const step=3,count=6000,runway={length:count*step,width:12}
const point=index=>({x:0,y:0,z:-step*index,rx:1,rz:0,yaw:0,grade:0,bank:0,curve:0})
const points=Array.from({length:count},(_,index)=>point(index))
const path={track:runway,count,step,points,get:index=>points[index]??point(index)}
const full={throttle:1,brake:0,steer:0},braking={throttle:0,brake:1,steer:0}

function measure(car,wet=false,frequency=120){
  const dt=1/frequency,options={stability:true,assist:false,race:false,wet}
  const sim=new Drive(path,car,options),stop=new Drive(path,car,options)
  const times=[]
  let peak=0
  for(let frame=0;frame<frequency*125;frame++){
    const before=sim.speed*3.6
    sim.tick(dt,full)
    const after=sim.speed*3.6
    peak=Math.max(peak,after)
    for(const threshold of [100,200])if(before<threshold&&after>=threshold&&!times[threshold]){
      const delta=(threshold-before)/(after-before)
      times[threshold]=(frame+delta)*dt
    }
  }
  assert(Number.isFinite(peak)&&sim.progress<runway.length&&sim.valid&&times[200]>times[100],car.name+' invalid acceleration run')
  for(let frame=0;frame<frequency*15&&stop.speed<100/3.6;frame++)stop.tick(dt,full)
  assert(stop.speed>=100/3.6,car.name+' launch failed')
  stop.speed=100/3.6
  const start=stop.progress
  for(let frame=0;frame<frequency*15&&stop.speed>0;frame++)stop.tick(dt,braking)
  assert.equal(stop.speed,0,car.name+' failed to stop')
  const distance=stop.progress-start
  assert(distance>0&&Number.isFinite(distance)&&stop.valid,car.name+' invalid braking run')
  const results=[times[100],times[200],distance,peak]
  console.log(`${car.name} ${wet?'wet':'dry'} ${frequency} Hz | 0-100 ${times[100].toFixed(2)} s | 0-200 ${times[200].toFixed(2)} s | 100-0 ${distance.toFixed(2)} m | peak ${peak.toFixed(1)} km/h`)
  return results
}

if(process.argv.includes('--urus')){
  const car=cars[52]
  for(const frequency of [60,120,240]){
    const stand=new Drive(path,car,{race:true})
    for(const driver of [stand,stand.rivals[0]])for(const rpm of [2250,3600,4500,6000]){
      const redline=driver.setup.gears[3]*car.limit/3.6
      Object.assign(driver,{gear:4,manualHold:1,boost:1,rev:rpm/car.rpm,speed:redline*rpm/car.rpm})
      const force=powertrain(driver,1/frequency,1,false)/driver.setup.efficiency
      const torque=force*redline*30/(Math.PI*car.rpm)
      if(rpm===6000)assert(Math.abs(force*driver.speed-478000)<1e-6)
      else assert(Math.abs(torque-850)<1e-6)
    }
    for(const [kmh,hold,expected] of [[275,0,6],[299,0,7],[299,1,6]]){
      const driver=new Drive(path,car,{stability:true})
      Object.assign(driver,{gear:6,manualHold:hold,boost:1,speed:kmh/3.6,rev:kmh/(driver.setup.gears[5]*car.limit)})
      powertrain(driver,1/frequency,1,false)
      assert.equal(driver.gear,expected)
    }
    const [first,second,distance,peak]=measure(car,false,frequency)
    assert(Math.abs(first-3.6)<0.15&&Math.abs(second-12.8)<0.55)
    assert(Math.abs(distance-33.7)<1.6&&Math.abs(peak-305)<2)
  }
  process.exit()
}

if(process.argv.includes('--formula-power')){
  for(const [id,peakRpm] of [[1,11400],[2,11200],[4,11300]]){
    const car=cars[id],bench=new Drive(path,car,{stability:true})
    const {setup,energy}=bench
    assert.equal(setup.gears.length,8)
    assert.equal(energy.capacity,4e6);assert.equal(energy.peak,120000)
    assert.equal(energy.crankTorque,200)
    assert.equal(energy.enginePeak,car.hp*735.5-120000)
    const fractions=Array.from({length:44},(_,index)=>(55+index)/100)
    fractions.push(peakRpm/car.rpm)
    let samples=0,peaks=0
    for(const [index,ratio] of setup.gears.entries())for(const fraction of fractions){
      const speed=ratio*car.limit/3.6*fraction
      let baseline=0
      for(const [soc,lapUsed,shift] of [[0,0,0],[0.95,0,0],[0.95,4e6,0],[0.95,0,0.03]]){
        Object.assign(bench,{speed,gear:index+1,rev:fraction,manualHold:1,shift,boost:1})
        Object.assign(energy,{soc,lapUsed})
        const output=powertrain(bench,1/120,1,false)*speed
        const motor=output*energy.share/0.947,engine=output*(1-energy.share)/setup.efficiency
        assert(engine>=0&&engine<=energy.enginePeak+1e-6&&motor>=0&&motor<=energy.peak+1e-6)
        assert.equal(energy.frontSplit,0)
        if(!soc)baseline=engine
        if(!shift)assert(Math.abs(engine-baseline)<1e-6)
        if(!soc||lapUsed||shift||speed<=14)assert.equal(motor,0)
        if(soc&&!lapUsed&&!shift&&fraction===peakRpm/car.rpm&&speed>=29){
          assert(Math.abs(motor-120000)<1&&Math.abs(engine+motor-car.hp*735.5)<1)
          peaks++
        }
        samples++
      }
    }
    assert(peaks>=7)
    console.log(`${car.name} ${samples} eight-gear samples, ${peaks} rated power points`)
    let recoveries=0
    for(const [index,ratio] of setup.gears.entries())for(const rpm of [2400,4000,5500,5700,5800,6500,9300])for(const frequency of [60,120,240]){
      const fraction=rpm/car.rpm,speed=ratio*car.limit/3.6*fraction
      const dt=1/frequency,angular=rpm*Math.PI/30
      const permitted=Math.min(120000,200*angular)
      Object.assign(bench,{speed,gear:index+1,rev:fraction,manualHold:1,shift:0,boost:1})
      Object.assign(energy,{soc:0.5,lapUsed:0,lapRecovered:0,temperature:35})
      const output=powertrain(bench,dt,1,false)*speed
      assert(output*energy.share/0.947<=permitted+1e-6)
      assert(energy.motorBudget<=permitted*0.947+1e-6)
      for(const wheel of bench.wheels)Object.assign(wheel,{shaftPower:0,shaftForce:0,signedSpeed:speed,brakeHeat:90000,recoverable:90000})
      runtime.exports.accountPower(bench,dt)
      assert(Math.abs(energy.regenKW*1000-permitted*0.88)<1e-6)
      assert(Math.abs(energy.lapRecovered-permitted*0.88*dt)<1e-6)
      for(const wheel of bench.wheels){
        const removed=wheel.front?0:permitted/2
        assert(Math.abs(wheel.recoveryForce*speed-removed)<1e-6)
        assert(Math.abs(wheel.brakeHeat-(90000-removed))<1e-6)
      }
      recoveries++
    }
    console.log(`${car.name} ${recoveries} MGU-K torque and brake blending samples`)
    for(const frequency of [60,120,240]){
      let chargedTime=0
      for(const initial of [0.95,0]){
        const sim=new Drive(path,car,{stability:true}),dt=1/frequency,times={}
        sim.energy.soc=initial
        let peak=0,motorPeak=0
        for(let frame=0;frame<frequency*24;frame++){
          const before=sim.speed
          sim.tick(dt,full)
          const {energy,wheels}=sim
          const motor=(wheels[2].shaftPower+wheels[3].shaftPower)*energy.share/0.947
          assert.equal(wheels[0].shaftPower+wheels[1].shaftPower,0)
          assert(motor<=120000.001&&Math.abs(motor-energy.driveKW*930)<1e-6)
          assert(Math.abs((initial-energy.soc)*energy.capacity-energy.lapUsed)<0.001)
          if(!initial||sim.shift)assert.equal(motor,0)
          motorPeak=Math.max(motorPeak,motor)
          peak=Math.max(peak,sim.speed*3.6)
          for(const target of [100,200,300])if(!times[target]&&sim.speed*3.6>=target)times[target]=(frame+(target/3.6-before)/(sim.speed-before))*dt
        }
        if(initial){assert(motorPeak>115000);chargedTime=times[200]}
        else assert(motorPeak===0&&times[200]>chargedTime)
        assert(peak>310&&times[300]<20)
        console.log(`${car.name} ${frequency} Hz ${initial?'charged':'empty'} | ${Object.values(times).map(value=>value.toFixed(3)).join(' / ')} s | ${peak.toFixed(2)} km/h | MGU-K ${(motorPeak/1000).toFixed(2)} kW`)
      }
    }
  }
  process.exit()
}

if(process.argv.includes('--r18-flywheel')){
  const car=cars[10],leMans={...path,track:{...runway,id:'FR'}}
  const bench=new Drive(leMans,car,{stability:true})
  const {setup}=bench
  let samples=0,assisted=0
  for(const [index,ratio] of setup.gears.entries())for(let percent=55;percent<99;percent++){
    const fraction=percent/100,speed=ratio*car.limit/3.6*fraction
    let baseline=0
    for(const soc of [0,0.78]){
      Object.assign(bench,{speed,gear:index+1,rev:fraction,manualHold:1,shift:0,boost:1})
      bench.energy.soc=soc
      const output=powertrain(bench,1/120,1,false)*speed
      const diesel=output*(1-bench.energy.share)/setup.efficiency
      const motor=output*bench.energy.share/0.947
      assert((speed*3.6>=car.limit*1.005?diesel===0:diesel>0)&&diesel<=410000.001&&motor<=170000.001)
      if(!soc)baseline=diesel
      else assert(Math.abs(diesel-baseline)<1e-6)
      if(!soc||speed*3.6<=120)assert.equal(motor,0)
      if(motor>169999)assisted++
      samples++
    }
  }
  assert(assisted>0)
  console.log(`R18 ${samples} engine samples, ${assisted} with full front motor assist`)
  for(const initial of [0.78,0]){
    const sim=new Drive(path,car,{stability:true}),times={}
    sim.energy.soc=initial
    let peak=0,enginePeak=0,motorPeak=0
    for(let frame=0;frame<120*75;frame++){
      const before=sim.speed
      sim.tick(1/120,full)
      const diesel=(sim.wheels[2].shaftForce+sim.wheels[3].shaftForce)*before/setup.efficiency
      const motor=(sim.wheels[0].shaftPower+sim.wheels[1].shaftPower)/0.947
      assert(diesel<=410000.001&&motor<=170000.001)
      assert(Math.abs(motor-sim.energy.driveKW*930)<1e-6)
      if(!initial||sim.shift||before*3.6<=120)assert.equal(motor,0)
      enginePeak=Math.max(enginePeak,diesel);motorPeak=Math.max(motorPeak,motor)
      peak=Math.max(peak,sim.speed*3.6)
      for(const target of [100,200,300])if(!times[target]&&sim.speed*3.6>=target)times[target]=(frame+(target/3.6-before)/(sim.speed-before))/120
    }
    assert(enginePeak>405000&&peak>315&&times[300]<25)
    assert(initial?motorPeak>165000:motorPeak===0)
    console.log(`R18 ${initial?'charged':'empty'} | ${Object.values(times).map(value=>value.toFixed(3)).join(' / ')} s | ${peak.toFixed(2)} km/h | TDI ${(enginePeak/1000).toFixed(2)} kW, front ${(motorPeak/1000).toFixed(2)} kW`)
  }
  for(const id of [undefined,'IT','FR2','FR3']){
    const sim=new Drive({...path,track:{...runway,id}},car,{race:true})
    for(const driver of [sim,...sim.rivals])assert.equal(driver.energy.lapUseLimit,Infinity)
  }
  for(const frequency of [60,120,240])for(const initial of [0.78,0])for(const opponent of [false,true]){
    const sim=new Drive(leMans,car,{race:opponent,stability:true}),dt=1/frequency
    const driver=opponent?sim.rivals[0]:sim
    const {energy}=driver
    assert.equal(energy.capacity,600000)
    assert.equal(energy.lapUseLimit,2e6)
    assert.equal(energy.lapRegenLimit,Infinity)
    energy.soc=initial
    if(opponent){
      sim.rivals.length=1;sim.traffic=[driver,sim.player];sim.clock=1
      Object.assign(driver,{distance:50,side:0,target:0,plan:200})
    }
    let accelerating=false,afterLimit=0,restored=0
    function advance(driving){
      if(accelerating!==driving&&opponent)sim.limits.fill(driving?95:0)
      accelerating=driving
      if(opponent){sim.clock+=dt;sim.updateOpponents(dt)}
      else sim.tick(dt,driving?full:braking)
    }
    for(let frame=0;frame<frequency*120;frame++){
      const spent=energy.lapUsed===2e6
      advance(driver.speed<30||accelerating&&driver.speed<65)
      assert(energy.soc>=0&&energy.soc<=1&&energy.lapUsed<=2e6)
      assert(Math.abs((initial-energy.soc)*energy.capacity+energy.lapRecovered-energy.lapUsed)<0.001)
      if(!initial&&!energy.lapRecovered)assert.equal(energy.driveKW,0)
      if(spent){
        assert.equal(energy.driveKW,0)
        assert.equal(energy.frontSplit,0)
        restored+=energy.regenKW*1000*dt
        if(accelerating&&driver.wheels[2].shaftPower>0)afterLimit++
        if(restored>100000&&afterLimit>frequency)break
      }
    }
    assert(restored>100000&&afterLimit>frequency)
    const charge=energy.soc,regenerated=energy.lapRecovered
    if(opponent){sim.progress=500;driver.distance=runway.length-0.03}
    else{
      sim.reset()
      assert.equal(energy.lapUsed,2e6);assert.equal(energy.lapRecovered,regenerated)
      Object.assign(sim,{z:-runway.length+0.01,index:count-1,totalIndex:count-1,speed:42})
    }
    advance(true)
    assert(Math.abs((energy.soc-charge)*energy.capacity-energy.regenKW*1000*dt)<1e-6)
    assert.equal(energy.lapUsed,0);assert.equal(energy.lapRecovered,0)
    for(let frame=0;frame<frequency;frame++)advance(true)
    assert(energy.lapUsed>0&&energy.soc<charge)
    console.log(`R18 ${frequency} Hz ${opponent?'rival':'player'} ${initial?'charged':'empty'} | 600 kJ flywheel, 2 MJ deployed, ${(regenerated/1000).toFixed(2)} kJ recovered, independent lap rollover`)
  }
  const sarthe=route(tracks.find(track=>track.id==='FR'))
  for(const wet of [false,true]){
    const sim=new Drive(sarthe,car,{race:true,wet}),driver=sim.rivals[0],dt=1/60
    sim.rivals.length=1;sim.traffic=[driver,sim.player]
    const {energy}=driver
    let initial=energy.soc,used=0,recovered=0,laps=0
    for(let frame=0;frame<60*1500&&!driver.finished;frame++){
      sim.clock+=dt
      sim.updateOpponents(dt)
      used+=energy.driveKW*1000*dt
      recovered+=energy.regenKW*1000*dt
      assert(used<=2e6+1e-6)
      assert(Math.abs((initial-energy.soc)*energy.capacity+recovered-used)<0.001)
      if(driver.distance<(laps+1)*sarthe.track.length)continue
      assert(Math.abs(used-2e6)<0.001)
      assert.equal(energy.lapUsed,0);assert.equal(energy.lapRecovered,0)
      laps++
      console.log(`R18 Le Mans ${wet?'wet':'dry'} lap ${laps} | ${(used/1000).toFixed(2)} kJ used, ${(recovered/1000).toFixed(2)} kJ recovered`)
      initial=energy.soc;used=0;recovered=0
    }
    assert(driver.finished&&laps===3)
  }
  process.exit()
}

if(process.argv.includes('--prototype-power')){
  for(const [id,threshold,motorLimit] of [[6,190,200000],[7,0,50000],[8,190,200000],[9,150,200000]]){
    const car=cars[id],bench=new Drive(path,car,{stability:true})
    const {setup,energy}=bench
    assert.equal(setup.gears.length,7)
    assert.equal(energy.frontMotor,!!threshold)
    assert.equal(energy.peak,motorLimit)
    assert.equal(energy.raceLimit,500000)
    const barePeak=Math.max(...setup.torque.map(([rpm,torque])=>rpm*torque*Math.PI/30))
    assert(id===6?Math.abs(barePeak-500000)<100:barePeak>515000&&barePeak<521000)
    let samples=0,substituted=0
    const fractions=Array.from({length:44},(_,index)=>(55+index)/100)
    if(id===6)fractions.push(7800/car.rpm)
    for(const [index,ratio] of setup.gears.entries())for(const fraction of fractions){
      const speed=ratio*car.limit/3.6*fraction
      let emptyPower=0
      for(const soc of [0,0.78]){
        Object.assign(bench,{speed,gear:index+1,rev:fraction,manualHold:1,shift:0,boost:1})
        energy.soc=soc
        const output=powertrain(bench,1/120,1,false)*speed/setup.efficiency
        const motor=output*energy.share*setup.efficiency/0.947
        assert(output<=500000.001&&motor<=motorLimit+0.001)
        assert.equal(energy.frontSplit,threshold?energy.share:0)
        if(!soc)emptyPower=output
        else assert(Math.abs(output-emptyPower)<0.001)
        if(!soc||threshold&&speed*3.6<=threshold)assert.equal(motor,0)
        if(soc&&output>499999&&speed*3.6>threshold+12){
          assert(motor>0)
          if(id===7){
            const deployment=Math.min(1,Math.max(0,(speed-14)/15))
            const expected=Math.min(50000,50000*deployment*0.947/setup.efficiency)
            assert(Math.abs(output*(1-energy.share)-(500000-expected))<0.001)
          }
          substituted++
        }
        samples++
      }
    }
    assert(substituted>0)
    console.log(`${car.name} ${samples} seven-gear power samples, ${substituted} at full output with electric assist`)
    for(const frequency of [60,120,240])for(const soc of [0.78,0]){
      const sim=new Drive(path,car,{stability:true}),dt=1/frequency
      const {energy,wheels}=sim
      energy.soc=soc
      let peak=0,motorPeak=0,combinedPeak=0,error=0
      const times={}
      for(let frame=0;frame<frequency*60;frame++){
        const before=sim.speed,charge=energy.soc
        sim.tick(dt,full)
        const front=wheels[0].shaftPower+wheels[1].shaftPower
        const rear=wheels[2].shaftPower+wheels[3].shaftPower
        const electrical=energy.frontMotor?front:rear*energy.share
        const equivalent=wheels.reduce((sum,wheel)=>sum+wheel.shaftForce,0)*before/setup.efficiency
        assert(Math.abs(electrical-energy.driveKW*930*0.947)<1e-6)
        assert(equivalent<=500000.001&&electrical<=motorLimit*0.947+0.001)
        if(!threshold||before*3.6<=threshold)assert.equal(front,0)
        if(!soc||sim.shift)assert.equal(electrical,0)
        error=Math.max(error,Math.abs((charge-energy.soc)*energy.capacity-energy.driveKW*1000*dt))
        combinedPeak=Math.max(combinedPeak,equivalent)
        motorPeak=Math.max(motorPeak,electrical/0.947)
        peak=Math.max(peak,sim.speed*3.6)
        for(const target of [100,200,300])if(!times[target]&&sim.speed*3.6>=target)times[target]=(frame+(target/3.6-before)/(sim.speed-before))*dt
      }
      assert(combinedPeak>499999&&error<1e-6)
      assert(soc?motorPeak>motorLimit*0.85:motorPeak===0)
      assert(peak>330&&times[100]<3.1&&times[200]<7&&times[300]<16)
      console.log(`${car.name} ${frequency} Hz ${soc?'charged':'empty'} | ${[100,200,300].map(target=>times[target].toFixed(3)).join(' / ')} s | ${peak.toFixed(2)} km/h | motor ${(motorPeak/1000).toFixed(2)} kW | combined ${(combinedPeak/1000).toFixed(2)} kW | ${error.toExponential(3)} J`)
    }
  }
  process.exit()
}

if(process.argv.includes('--laferrari')||process.argv.includes('--valkyrie')){
  const valkyrie=process.argv.includes('--valkyrie'),car=cars[valkyrie?23:28]
  const engineLimit=valkyrie?1001*745.7:588400,combinedLimit=car.hp*735.5
  if(valkyrie){
    const sim=new Drive(path,car,{stability:true}),{setup,energy}=sim
    let trials=0
    for(const gear of [1,2,3,4,5,6,7])for(const soc of [0.95,0])for(const rpm of [5800,6500,7000,7900,8600,9400,10000,10600]){
      const topSpeed=car.limit*setup.gears[gear-1]/3.6
      const speed=topSpeed*rpm/car.rpm
      Object.assign(sim,{gear,speed,shift:0,manualHold:1,rev:rpm/car.rpm})
      energy.soc=soc
      const force=powertrain(sim,1/120,1,false)
      const motor=force*energy.share/0.947
      const engine=force*(1-energy.share)/setup.efficiency
      const torque=(engine+motor)*topSpeed*30/(car.rpm*Math.PI)
      assert(torque<=880.001&&engine*speed<=engineLimit+0.001&&(engine+motor)*speed<=combinedLimit+0.001)
      if(rpm===7000)assert(Math.abs(torque-(soc?880:780))<0.001)
      if(rpm===10600){
        const limiter=Math.min(1,(1.005-speed*3.6/car.limit)*109)
        assert(Math.abs(engine*speed-engineLimit*limiter)<0.01,`${gear} ${soc} ${engine*speed} ${limiter}`)
        if(soc&&limiter===1)assert(Math.abs((engine+motor)*speed-combinedLimit)<0.01)
      }
      if(!soc)assert.equal(motor,0)
      trials++
    }
    console.log(`${trials} ${car.name} seven-speed V12 engine, combined power and torque samples passed`)
  }
  for(const frequency of [60,120,240]){
    const results=[]
    for(const soc of [0.95,0]){
      const sim=new Drive(path,car,{stability:true}),dt=1/frequency
      const {energy,wheels,setup}=sim
      energy.soc=soc
      assert.equal(setup.gears.length,7)
      assert(setup.torque.some(([rpm,value])=>valkyrie?rpm===7000&&value===780:rpm===6750&&value===700))
      assert(setup.torque.some(([rpm,value])=>rpm===(valkyrie?10600:9000)&&Math.abs(rpm*value*Math.PI/30-engineLimit)<50))
      const times=[]
      let peak=0,enginePeak=0,motorPeak=0,combinedPeak=0,error=0
      for(let frame=0;frame<frequency*90;frame++){
        const before=sim.speed*3.6,initial=energy.soc
        sim.tick(dt,full)
        const after=sim.speed*3.6
        const engine=(wheels[2].shaftForce+wheels[3].shaftForce)*(1-energy.share)*before/3.6/setup.efficiency
        const motor=(wheels[2].shaftPower+wheels[3].shaftPower)*energy.share/0.947
        assert(!wheels[0].shaftPower&&!wheels[1].shaftPower&&!energy.frontSplit)
        assert(Math.abs(motor-energy.driveKW*930)<1e-6)
        assert(engine<=engineLimit+0.001&&motor<=120000.001&&engine+motor<=combinedLimit+0.001)
        peak=Math.max(peak,after)
        enginePeak=Math.max(enginePeak,engine);motorPeak=Math.max(motorPeak,motor)
        combinedPeak=Math.max(combinedPeak,engine+motor)
        error=Math.max(error,Math.abs((initial-energy.soc)*energy.capacity-energy.driveKW*1000*dt))
        for(const threshold of [100,200,300])if(before<threshold&&after>=threshold&&!times[threshold])times[threshold]=(frame+(threshold-before)/(after-before))*dt
      }
      console.log(`${car.name} ${frequency} Hz ${soc?'hybrid':'V12'} | ${[100,200,300].map(speed=>times[speed].toFixed(3)).join(' / ')} s | ${peak.toFixed(2)} km/h | V12 ${(enginePeak/1000).toFixed(2)} kW | KERS ${(motorPeak/1000).toFixed(2)} kW | total ${(combinedPeak/1000).toFixed(2)} kW | ${error.toExponential(3)} J`)
      assert(enginePeak>engineLimit-400&&error<1e-6)
      if(soc){
        assert(motorPeak>(valkyrie?70000:119000)&&combinedPeak>combinedLimit-300)
        if(valkyrie)assert(times[100]<3.5&&times[200]<7.5&&times[300]<15&&peak>350)
        else assert(times[100]<3&&Math.abs(times[200]-6.9)<0.2&&Math.abs(times[300]-15)<0.32&&peak>349)
      }else assert(motorPeak===0&&energy.soc===0)
      results.push(times)
    }
    assert(results[0][200]<results[1][200]&&results[0][300]<results[1][300])
  }
  process.exit()
}

if(process.argv.includes('--amg-one')){
  const car=cars[24]
  const limits=[485000,620000,635000,655000,675000,700000,782000]
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{stability:true}),dt=1/frequency
    const {energy,wheels,setup}=sim
    assert.equal(setup.gears.length,7)
    assert.deepEqual(energy.road.gearLimits,limits)
    assert.equal(energy.capacity,8.4*3.6e6)
    assert(setup.torque.some(([rpm,value])=>rpm===9000&&Math.abs(rpm*value*Math.PI/30-422000)<50))
    const times=[],peaks=limits.map(()=>0)
    let peak=0,maximum=0,shiftFrames=0,peakError=0
    for(let frame=0;frame<frequency*60;frame++){
      const before=sim.speed*3.6,initial=energy.soc
      sim.tick(dt,full)
      const after=sim.speed*3.6
      peak=Math.max(peak,after)
      const front=wheels[0].shaftPower+wheels[1].shaftPower
      const rear=(wheels[2].shaftPower+wheels[3].shaftPower)*energy.share
      const combustion=(wheels[2].shaftForce+wheels[3].shaftForce)*(1-energy.share)*before/3.6/setup.efficiency
      const total=combustion+energy.driveKW*930
      peaks[sim.gear-1]=Math.max(peaks[sim.gear-1],total)
      maximum=Math.max(maximum,total)
      assert(combustion<=422000.001&&energy.driveKW<=390.000001)
      assert(total<=limits[sim.gear-1]+0.001,`${sim.gear}: ${total} W at ${before} km/h`)
      for(const power of [wheels[0].shaftPower,wheels[1].shaftPower,rear])assert(power<=120000*0.947+1e-5)
      assert(Math.abs(front+rear-energy.driveKW*947*0.93)<1e-6)
      peakError=Math.max(peakError,Math.abs((initial-energy.soc)*energy.capacity-energy.driveKW*1000*dt))
      if(sim.shift&&after<340){
        const shifted=Math.min(1,sim.shift*frequency)
        const limit=setup.shiftTorque*shifted+(1-shifted)
        // Check the original 8 kW cut on the interrupted portion. During
        // re-engagement the remainder of the step transmits full torque.
        assert(front>50000&&rear*setup.shiftTorque<8000*limit)
        const rearForce=(wheels[2].shaftForce+wheels[3].shaftForce)*energy.share
        assert(rearForce*before/3.6<=120000*0.947*limit+1e-6)
        shiftFrames++
      }
      for(const threshold of [100,200,300])if(before<threshold&&after>=threshold&&!times[threshold])times[threshold]=(frame+(threshold-before)/(after-before))*dt
    }
    console.log(`AMG ONE ${frequency} Hz | 0-100 ${times[100].toFixed(3)} s | 0-200 ${times[200].toFixed(3)} s | 0-300 ${times[300].toFixed(3)} s | peak ${peak.toFixed(2)} km/h | ${(maximum*0.001).toFixed(1)} kW | ${shiftFrames} shift frames | ${peakError.toExponential(3)} J`)
    assert(shiftFrames>frequency*0.55&&peakError<1e-6)
    console.log(`Gear peaks: ${peaks.map(value=>(value/1000).toFixed(2)).join(', ')} kW`)
    assert(peaks.every((value,index)=>value>limits[index]*(index===0?0.90:0.99)))
    assert(Math.abs(times[100]-2.9)<0.06&&Math.abs(times[200]-7)<0.1&&Math.abs(times[300]-15.6)<0.15)
    assert(Math.abs(peak-352)<1&&maximum>780000)
  }
  process.exit()
}

if(process.argv.includes('--revuelto')){
  const car=cars[35]
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{stability:true}),dt=1/frequency
    const {gears,torque,frontShare,efficiency}=sim.setup
    assert.equal(gears.length,8);assert.equal(frontShare,0.43)
    assert.equal(sim.setup.trackFront,1.72);assert.equal(sim.setup.trackRear,1.701)
    assert(torque.some(([rpm,value])=>rpm===6750&&value===725))
    assert(torque.some(([rpm,value])=>rpm===9250&&Math.abs(rpm*value*Math.PI/30-607000)<50))
    assert.equal(sim.energy.capacity,397.4*9.5*3600)
    let peak=0,maximum=0
    const times=[]
    for(let frame=0;frame<frequency*90;frame++){
      const before=sim.speed*3.6
      sim.tick(dt,full)
      const after=sim.speed*3.6
      peak=Math.max(peak,after)
      const {energy,wheels}=sim
      const combustion=(wheels[2].shaftForce+wheels[3].shaftForce)*(1-energy.share)*before/3.6/efficiency
      const total=combustion+energy.driveKW*930
      maximum=Math.max(maximum,total)
      assert(total<747000.001,`System power ${total} W at ${before} km/h`)
      assert(energy.driveKW<=250.000001)
      assert(wheels[0].shaftPower<=110000*0.947+1e-5&&wheels[1].shaftPower<=110000*0.947+1e-5)
      for(const threshold of [100,200,300])if(before<threshold&&after>=threshold&&!times[threshold])times[threshold]=(frame+(threshold-before)/(after-before))*dt
    }
    console.log(`Revuelto ${frequency} Hz | 0-100 ${times[100].toFixed(3)} s | 0-200 ${times[200].toFixed(3)} s | 0-300 ${times[300].toFixed(3)} s | peak ${peak.toFixed(2)} km/h | ${(maximum*0.001).toFixed(1)} kW`)
    assert(Math.abs(times[100]-2.5)<0.12&&Math.abs(times[200]-7)<0.35&&peak>346&&maximum>700000)
  }
  process.exit()
}

if(process.argv.includes('--spyder')){
  const car=cars[29],ratios=[3.91,2.29,1.58,1.19,0.97,0.83,0.67]
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,car,{stability:true}),dt=1/frequency
    const {gears,torque}=sim.setup
    assert.equal(gears.length,7)
    assert(torque.some(([rpm,value])=>rpm===6700&&value===540))
    assert(torque.some(([rpm,value])=>rpm===8700&&Math.abs(rpm*value*Math.PI/30-447000)<50))
    for(const [index,ratio] of ratios.entries()){
      const rpm=gears[index]*car.limit/3.6*ratio*3.09*30/(Math.PI*0.354)
      assert(Math.abs(rpm-9150)<1e-7)
    }
    let peak=0
    const times=[]
    for(let frame=0;frame<frequency*90;frame++){
      const before=sim.speed*3.6
      sim.tick(dt,full)
      const after=sim.speed*3.6
      peak=Math.max(peak,after)
      for(const threshold of [100,200,300])if(before<threshold&&after>=threshold&&!times[threshold])times[threshold]=(frame+(threshold-before)/(after-before))*dt
    }
    console.log(`918 Spyder ${frequency} Hz | 0-100 ${times[100].toFixed(3)} s | 0-200 ${times[200].toFixed(3)} s | 0-300 ${times[300].toFixed(3)} s | peak ${peak.toFixed(2)} km/h`)
    assert(Math.abs(times[100]-2.6)<0.1&&Math.abs(times[200]-7.3)<0.22&&Math.abs(times[300]-20.9)<0.9&&Math.abs(peak-345)<3)
  }
  process.exit()
}

const targets=[{id:33,reference:[3.2,10.6,29,296]},{id:34,reference:[3.4,10.4,32.5,325]}]
function checkRatedPower(car,curve,torque){
  assert.equal(Math.max(...curve.map(point=>point[1])),torque)
  for(let index=1;index<curve.length;index++){
    const [start,low]=curve[index-1],[end,high]=curve[index]
    const slope=(high-low)/(end-start)
    const peak=slope<0?Math.min(end,Math.max(start,(start-low/slope)/2)):end
    const watts=peak*(low+(peak-start)*slope)*Math.PI/30
    assert(watts<=(car.hp+0.2)*735.5,`${car.name} exceeds rated power at ${peak} rpm`)
  }
}

if(process.argv.includes('--volt')){
  const volt=cars[0],{setup}=new Drive(path,volt,{})
  assert.equal(volt.name,'VOLT R')
  assert.equal(setup.gears.length,7)
  assert(setup.axleDiff.active&&!setup.turbo&&setup.drivenFront===0)
  checkRatedPower(volt,setup.torque,572)
  const peak=setup.torque.find(([rpm])=>rpm===8050)[1]*8050*Math.PI/30
  assert(Math.abs(peak/735.5-volt.hp)<0.2)
  const trials=[60,120,240].map(frequency=>measure(volt,false,frequency))
  for(const trial of trials){
    assert(trial[0]>2.7&&trial[0]<4&&trial[3]>315)
    assert(Math.abs(trial[0]-trials[2][0])<0.12)
  }
  const wet=measure(volt,true)
  assert(wet[0]>trials[1][0]&&wet[2]>trials[1][2])
  process.exit()
}

if(process.argv.includes('--cvt')){
  for(const id of [58,59])for(const frequency of [60,120,240]){
    const car=cars[id],sim=new Drive(path,car,{race:true,stability:true})
    const dt=1/frequency,fit=id===58
    const {torque,variator,gears}=sim.setup
    const {low,high,finalDrive,radius,peak,reverse}=variator
    assert.deepEqual([low,high,finalDrive,peak,reverse],fit?[2.53,0.41,4.62,6600,2.71]:[2.48,0.40,4.76,6100,2.60])
    assert(Math.abs(sim.setup.trackFront/0.0254-(fit?58.1:60.3))<1e-9)
    assert(Math.abs(sim.setup.trackRear/0.0254-(fit?57.7:61))<1e-9)
    for(const direction of [-1,1]){
      const steering=new Drive(path,car,{stability:true})
      for(let frame=0;frame<2*frequency;frame++)steering.tick(dt,{steer:direction,wheelSteer:true})
      const outside=steering.wheels[Number(direction<0)]
      const diameter=car.base*2/Math.sin(outside.steer*direction)+outside.tyreWidth
      assert(Math.abs(diameter/0.3048-(fit?35.1:35.6))<1e-6)
    }
    assert.equal(gears.length,1)
    checkRatedPower(car,torque,fit?153.2:170.8)
    const power=torque.find(([rpm])=>rpm===peak)[1]*peak*Math.PI/30
    assert(Math.abs(power/735.5-car.hp)<0.3)
    const hold=(speed,throttle,backwards=false)=>{
      sim.speed=speed
      let force=0
      for(let frame=0;frame<frequency*4;frame++){
        force=powertrain(sim,dt,throttle,backwards,frame%2?1:-1)
        assert(sim.gear===1&&sim.shift===0&&sim.manualHold===0)
        assert(sim.cvtRatio<=low+1e-9&&sim.cvtRatio>=high-1e-9)
      }
      return force
    }
    assert(hold(4,1)>0&&sim.cvtRatio===low)
    for(const speed of [22,32,43]){
      const force=hold(speed,1)
      assert(Math.abs(sim.rev*car.rpm-peak)<0.01)
      assert(Math.abs(force*speed-power*sim.setup.efficiency)<0.2)
    }
    assert(hold(43,0)<0&&Math.abs(sim.cvtRatio-high)<1e-6)
    const before=sim.cvtRatio
    powertrain(sim,dt,1,false)
    assert(sim.cvtRatio>before&&sim.cvtRatio<before+0.1)
    assert(hold(-7,0.7,true)<0)
    assert(Math.abs(sim.rev*car.rpm-7*reverse*finalDrive*30/(Math.PI*radius))<0.01)
    for(const venue of ['MX','IT','AZ']){
      const bench=new Drive({...path,track:{...runway,id:venue}},car,{stability:true})
      for(const [rpm,value] of torque){
        const speed=rpm*Math.PI*radius/(30*reverse*finalDrive)
        if(rpm<car.rpm*0.24||speed>=12)continue
        Object.assign(bench,{speed:-speed,rev:rpm/car.rpm})
        const output=-powertrain(bench,dt,0.25,true)
        const available=value*reverse*finalDrive*bench.setup.efficiency*bench.setup.densityRatio/radius
        const limit=Math.min(available,car.mass*4.2)*0.25*Math.min(1,(12-speed)/2)
        assert(Math.abs(output-limit)<1e-7)
      }
      bench.speed=-12
      assert(powertrain(bench,dt,1,true)===0)
    }
    sim.reset(true)
    assert.equal(sim.cvtRatio,low)
    for(const wet of [false,true]){
      const player=new Drive(path,car,{wet,stability:true})
      let launch=0
      for(let frame=0;frame<frequency*50;frame++){
        player.tick(dt,full)
        if(!launch&&player.speed*3.6>=100)launch=player.time
      }
      assert(launch>6&&launch<15&&player.speed*3.6>car.limit*0.88)
      const peakSpeed=player.speed*3.6
      const start=player.progress
      while(player.speed>0&&player.time<65)player.tick(dt,braking)
      assert.equal(player.speed,0)
      console.log(`${car.name} ${frequency} Hz ${wet?'wet':'dry'} CVT launch ${launch.toFixed(2)} s, 50 s speed ${peakSpeed.toFixed(1)} km/h, stop ${(player.progress-start).toFixed(1)} m`)
    }
  }
  process.exit()
}

if(process.argv.includes('--sport-sv')){
  const sport=cars[54]
  const {torque,gears,turbo}=new Drive(path,sport,{}).setup
  assert.equal(sport.name,'Sport SV')
  assert.equal(gears.length,8)
  assert(turbo&&sport.drive==='AWD'&&sport.rpm>7000)
  checkRatedPower(sport,torque,750)
  assert.equal(torque.find(([rpm])=>rpm===1800)[1],750)
  const peak=torque.find(([rpm])=>rpm===7000)[1]*7000*Math.PI/30
  assert(Math.abs(peak/735.5-sport.hp)<0.2)
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,sport,{race:true}),dt=1/frequency
    const {trackFront,trackRear,gears,efficiency}=sim.setup
    assert(Math.abs(trackFront-67.5*0.0254)<1e-9&&Math.abs(trackRear-67.8*0.0254)<1e-9)
    const launchRpm=sport.rpm*0.528
    const torqueScale=gears[0]*sport.limit/3.6*30/(Math.PI*sport.rpm*efficiency)
    for(const id of ['MX','ZA','IT']){
      const track={...path,track:{...runway,id}}
      const assisted=new Drive(track,sport,{race:true}),plain=new Drive(track,sport,{race:true})
      for(const [active,base] of [[assisted,plain],[assisted.rivals[0],plain.rivals[0]]]){
        base.launchAssist=-1
        for(let frame=0;frame<frequency;frame++){
          const normal=powertrain(base,dt,1,false),boosted=powertrain(active,dt,1,false)
          assert(Math.abs((boosted-normal)*torqueScale-50)<1e-6)
        }
      }
    }
    for(const driver of [sim,sim.rivals[0]]){
      Object.assign(driver,{speed:0,rev:launchRpm/sport.rpm,boost:1})
      for(let frame=0;frame<frequency*3;frame++){
        const age=frame*dt
        const expected=750+50*Math.min(1,Math.max(0,(2-age)/0.25))
        const measured=powertrain(driver,dt,1,false)*torqueScale
        assert(Math.abs(measured-expected)<1e-6)
      }
      powertrain(driver,dt,0,false)
      driver.speed=2;driver.boost=1;driver.rev=0.528
      assert(Math.abs(powertrain(driver,dt,1,false)*torqueScale-750)<1e-6)
      driver.speed=0
      powertrain(driver,dt,1,false)
      for(const rpm of [4000,4500,5000]){
        driver.rev=rpm/sport.rpm;driver.speed=gears[0]*sport.limit/3.6*driver.rev
        const expected=750+50*(5000-rpm)/1000
        assert(Math.abs(powertrain(driver,dt,1,false)*torqueScale-expected)<1e-6)
      }
      powertrain(driver,dt,1,false,1)
      assert.equal(driver.gear,2);assert.equal(driver.launchAssist,0)
      driver.gear=1;driver.shift=0;driver.speed=0
      powertrain(driver,dt,1,false)
      assert(driver.launchAssist>0)
      assert(powertrain(driver,dt,1,true)<0&&driver.launchAssist===0)
    }
    powertrain(sim,dt,1,false)
    sim.reset(true)
    assert.equal(sim.launchAssist,0)
  }
  const trials=[60,120,240].map(frequency=>measure(sport,false,frequency))
  for(const trial of trials){
    assert(trial[0]>3.1&&trial[0]<4.5&&trial[3]>270)
    assert(Math.abs(trial[0]-trials[2][0])<0.12)
  }
  const wet=measure(sport,true)
  assert(wet[0]>trials[1][0]&&wet[2]>trials[1][2])
  process.exit()
}

if(process.argv.includes('--huayra')){
  const huayra=cars[30]
  assert.equal(huayra.name,'Huayra BC')
  assert.equal(huayra.mass,1218)
  assert.equal(huayra.hp,764)
  assert(Math.abs(huayra.wheels[0][2]-(20*0.0127+0.255*0.30))<1e-9)
  for(const frequency of [60,120,240]){
    drivenWheelSpeed(huayra.id,frequency)
    const sim=new Drive(path,huayra,{stability:true})
    const {gears,torque,efficiency,axleDiff}=sim.setup
    checkRatedPower(huayra,torque,1000)
    assert.equal(gears.length,7)
    assert(axleDiff.active&&axleDiff.front===0&&axleDiff.rear>axleDiff.coast)
    sim.gear=3
    sim.manualHold=10
    const redline=gears[2]*huayra.limit/3.6
    for(const rpm of [4000,6200]){
      sim.speed=redline*rpm/huayra.rpm
      let force=0
      for(let frame=0;frame<frequency*4;frame++)force=powertrain(sim,1/frequency,1,false)
      assert.equal(sim.gear,3)
      assert(Math.abs(sim.rev*huayra.rpm-rpm)<0.1)
      if(rpm===4000)assert(Math.abs(force*redline*30/(Math.PI*huayra.rpm*efficiency)-1000)<0.1)
      else assert(Math.abs(force*sim.speed/(efficiency*735.5)-764)<0.1)
    }
    const [first,second,,peak]=measure(huayra,false,frequency)
    assert(first<4&&second<9&&peak>350&&peak<=370)
  }
  process.exit()
}

if(process.argv.includes('--jesko')){
  const jesko=cars[26]
  assert.equal(jesko.name,'Jesko Absolut')
  assert.equal(jesko.mass,1390)
  assert.equal(jesko.rpm,8500)
  assert.equal(jesko.hp,Math.round(1600*745.7/735.5))
  const runs=[]
  for(const frequency of [60,120,240]){
    const dt=1/frequency,sim=new Drive(path,jesko,{stability:true,assist:false})
    const {gears,torque,efficiency,dragArea,steeringRatio}=sim.setup
    checkRatedPower(jesko,torque,1500)
    assert.equal(gears.length,9)
    assert.equal(dragArea,0.278*1.88)
    const turnCentre=Math.sqrt(((11-0.265)/2)**2-jesko.base**2)-jesko.wheels[0][0]/2
    assert(Math.abs(steeringRatio*Math.atan(jesko.base/turnCentre)-2.9*Math.PI)<1e-8)
    drivenWheelSpeed(jesko.id,frequency)
    for(const [speed,expected] of [[85,1],[130,2],[168,3],[210,4],[255,5],[300,6],[350,7],[400,8],[450,9]]){
      const kick=new Drive(path,jesko,{})
      Object.assign(kick,{gear:9,speed:speed/3.6,rev:speed/(gears[8]*jesko.limit),boost:1})
      powertrain(kick,dt,1,false)
      assert.equal(kick.gear,expected,`Jesko kickdown at ${speed} km/h`)
      assert.equal(kick.shift,expected===9?0:kick.setup.shiftTime)
      for(let frame=0;frame<frequency;frame++){
        powertrain(kick,dt,1,false)
        assert(kick.rev<=1&&kick.gear===expected)
      }
    }
    const manual=new Drive(path,jesko,{})
    Object.assign(manual,{gear:9,speed:130/3.6,rev:130/(gears[8]*jesko.limit)})
    powertrain(manual,dt,1,false,-1)
    assert.equal(manual.gear,8)
    for(let frame=0;frame<2*frequency;frame++)powertrain(manual,dt,1,false)
    assert.equal(manual.gear,8)
    for(let frame=0;frame<frequency;frame++)powertrain(manual,dt,1,false)
    assert.equal(manual.gear,2)
    const spinning=new Drive(path,jesko,{})
    Object.assign(spinning,{gear:9,speed:130/3.6})
    for(const wheel of spinning.wheels)if(!wheel.front)Object.assign(wheel,{hubSpeed:spinning.speed,rimSpeed:spinning.speed+7,overspeed:7})
    powertrain(spinning,dt,1,false)
    assert.equal(spinning.gear,3)
    for(const speed of [125,250,350,480,500]){
      sim.speed=speed/3.6
      contactPatch(sim,dt,point(0),0,0,false)
      assert(Math.abs(sim.downforce/9.81-Math.min(150,40*(speed/250)**2))<1e-7)
    }
    sim.gear=4
    sim.manualHold=10
    for(const rpm of [5100,7800]){
      const redline=gears[3]*jesko.limit/3.6
      sim.speed=redline*rpm/jesko.rpm
      let force=0
      for(let frame=0;frame<frequency*4;frame++)force=powertrain(sim,dt,1,false)
      assert.equal(sim.gear,4)
      assert(Math.abs(sim.rev*jesko.rpm-rpm)<0.1)
      if(rpm===5100)assert(Math.abs(force*redline*30/(Math.PI*jesko.rpm*efficiency)-1500)<0.1)
      else assert(Math.abs(force*sim.speed/(efficiency*745.7)-1600)<0.1)
    }
    const sprint=new Drive(path,jesko,{stability:true,assist:false})
    let accelerating=0,stopping=0
    while(sprint.speed*3.6<400&&accelerating<30){sprint.tick(dt,full);accelerating+=dt}
    assert(sprint.speed*3.6>=400&&sprint.gear===8)
    while(sprint.speed>0&&stopping<15){sprint.tick(dt,braking);stopping+=dt}
    assert(sprint.speed===0&&sprint.gear===1&&sprint.valid)
    runs.push([accelerating,stopping])
    console.log(`Jesko Absolut ${frequency} Hz | 0–400 ${accelerating.toFixed(3)} s, 400–0 ${stopping.toFixed(3)} s`)
  }
  for(const [index,value] of runs[0].entries())assert(Math.abs(value-runs[2][index])<0.12)
  const results=measure(jesko)
  assert(results[3]>475&&results[3]<=480)
  process.exit()
}

if(process.argv.includes('--senna')){
  const senna=cars[25]
  assert.equal(senna.name,'Senna')
  assert.equal(senna.mass,Math.round(3030*0.45359237))
  for(const frequency of [60,120,240]){
    const dt=1/frequency,sim=new Drive(path,senna,{stability:true,assist:false})
    const {gears,torque,efficiency}=sim.setup
    const aero=new Drive(path,senna,{race:true,damage:true}),rival=aero.rivals[0]
    aero.rivals.length=1
    aero.traffic=[rival,aero.player]
    aero.limits.fill(140)
    aero.clock=1
    Object.assign(rival,{target:0,plan:60})
    for(const speed of [125,200,250,282.5,315,330]){
      const trim=Math.min(1,Math.max(0,(speed-250)/65))
      for(let frame=0;frame<frequency;frame++){
        Object.assign(rival,{distance:450,speed:speed/3.6,side:0})
        aero.updateOpponents(dt)
        aero.speed=speed/3.6
        contactPatch(aero,dt,point(0),0,0,false)
      }
      const load=800*9.81*Math.min(1,(speed/250)**2)*(1-0.185*trim)
      for(const driver of [aero,rival]){
        assert(Math.abs(driver.trim-trim)<1e-7)
        assert(Math.abs(driver.downforce-load)<1e-6)
        assert(Math.abs(driver.frontAero-load*0.415)<1e-6)
      }
    }
    aero.steer=0.08
    for(let frame=0;frame<frequency/4;frame++)contactPatch(aero,dt,point(0),0,0,false)
    assert.equal(aero.trim,0)
    assert(Math.abs(aero.downforce-800*9.81)<1e-6)
    Object.assign(aero.damage,{front:0.4,rear:0.7})
    contactPatch(aero,dt,point(0),0,0,false)
    assert(Math.abs(aero.frontAero-800*9.81*0.415*(1-0.57*0.4))<1e-6)
    assert(Math.abs(aero.downforce-aero.frontAero-800*9.81*0.585*(1-0.62*0.7))<1e-6)
    checkRatedPower(senna,torque,800)
    assert.equal(gears.length,7)
    sim.gear=3
    sim.manualHold=10
    for(const rpm of [5500,7250]){
      const redline=gears[2]*senna.limit/3.6
      sim.speed=redline*rpm/senna.rpm
      let force=0
      for(let frame=0;frame<frequency*4;frame++)force=powertrain(sim,dt,1,false)
      assert.equal(sim.gear,3)
      assert(Math.abs(sim.rev*senna.rpm-rpm)<0.1)
      if(rpm===5500)assert(Math.abs(force*redline*30/(Math.PI*senna.rpm*efficiency)-590*1.355818)<0.4)
      else assert(Math.abs(force*sim.speed/(efficiency*745.7)-789)<0.2)
    }
    const stop=new Drive(path,senna,{stability:true,assist:false})
    const startSpeed=70*0.44704
    for(let frame=0;frame<frequency*8&&stop.speed<startSpeed;frame++)stop.tick(dt,full)
    assert(stop.speed>=startSpeed)
    stop.speed=startSpeed
    const start=stop.progress
    let wing=0
    for(let frame=0;frame<frequency*8&&stop.speed>0;frame++){
      stop.tick(dt,braking)
      wing=Math.max(wing,stop.airbrake)
    }
    assert.equal(stop.speed,0)
    assert.equal(wing,1)
    assert.equal(stop.airbrake,0)
    const distance=stop.progress-start
    assert(Math.abs(distance-136*0.3048)<0.9)
    console.log(`Senna ${frequency} Hz | 70 mph to rest ${distance.toFixed(2)} m`)
    const [first,second,,peak]=measure(senna,false,frequency)
    assert(Math.abs(first-2.8)<0.2&&Math.abs(second-6.8)<0.3&&Math.abs(peak-335)<3)
  }
  process.exit()
}

const raceEngines=[
  [12,6500,542,8000],[13,3200,644,6200],[14,6900,416,8000],
  [15,6800,489,8800],[16,5400,624,6800],[17,4250,700,6800],[18,5500,710,7250],
  [19,6500,562,8000],[20,5000,638,6500],[21,6100,554,7800],[22,5800,593,7200]
]
for(const [id,peakRpm,torque,powerRpm] of raceEngines){
  const car=cars[id],sim=new Drive(path,car,{stability:false})
  const {gears,efficiency,torque:curve}=sim.setup
  assert.equal(car.type,id<15?'C':'G')
  assert.equal(gears.length,id<14?4:id===14?5:6)
  checkRatedPower(car,curve,torque)
  if(id===20)assert.equal(car.mass,1285)
  const [left,right]=sim.wheels.slice(2)
  const {driveSplit}=runtime.exports
  left.hubSpeed=11;right.hubSpeed=13
  assert.equal(driveSplit(sim.setup,left,right),0.5)
  left.overspeed=5
  const share=driveSplit(sim.setup,left,right)
  assert(share<0.5&&share>=(id<15?0.29:0.225))
  assert(Math.abs(share+driveSplit(sim.setup,right,left)-1)<1e-10)
  assert.equal(driveSplit(sim.setup,left,right,true),0.5)
  left.overspeed=0
  for(const frequency of [60,120,240]){
    drivenWheelSpeed(id,frequency)
    const redline=gears[2]*car.limit/3.6
    sim.gear=3
    sim.manualHold=12
    for(const rpm of [car.rpm*0.35,peakRpm,powerRpm]){
      sim.speed=rpm*redline/car.rpm
      let force=0
      for(let frame=0;frame<frequency*4;frame++)force=powertrain(sim,1/frequency,1,false)
      assert.equal(sim.gear,3)
      assert(Math.abs(sim.rev*car.rpm-rpm)<0.1)
      if(rpm===peakRpm)assert(Math.abs(force*redline*30/(Math.PI*car.rpm*efficiency)-torque)<0.2,car.name)
      else if(rpm===powerRpm)assert(Math.abs(force*sim.speed/(efficiency*735.5)-car.hp)<0.2,car.name)
      else assert(force>0&&force*sim.speed<car.hp*735.5*0.5,car.name)
    }
  }
  if(process.argv.includes(id<15?'--classic-engines':'--gt-engines')){
    const results=measure(car)
    assert(results[3]/car.limit>0.956&&results[3]/car.limit<1.005,car.name)
    if(id===14)assert(results[0]<4&&Math.abs(results[3]-198*1.609344)<2)
  }
}
if(process.argv.includes('--gt-engines')||process.argv.includes('--classic-engines'))process.exit()

if(process.argv.some(option=>/^--(gt|classic|hyper|sports|historic|road|rally|cvt|volt|ev|hybrid)-circuits$/.test(option))){
  const category=process.argv.includes('--classic-circuits')?'C':'G'
  const fleets={historic:[3,5,11],sports:[27,31,33,34,36,38,39,60,61],hyper:[25,26,30],road:[37,44,45,46,52,53,54,55,56,57],rally:[41,42,43],cvt:[58,59],volt:[0],ev:[32,47,48,49,50,51],hybrid:[1,2,4,6,7,8,9,10,23,24,28,29,35,40]}
  const fleetIds=fleets[Object.keys(fleets).find(group=>process.argv.includes(`--${group}-circuits`))]
  const fleet=fleetIds?fleetIds.map(index=>cars[index]):cars.filter(model=>model.type===category)
  for(const [id,wet] of [['IT',false],['BE',true]]){
    const circuit=route(tracks.find(track=>track.id===id))
    for(const car of fleet){
      const sim=new Drive(circuit,car,{race:true,wet,stability:true})
      const rival=sim.rivals[0],dt=1/60
      sim.rivals.length=1
      sim.traffic=[rival,sim.player]
      let peakSpeed=0,peakBrake=0,up=0,down=0,priorGear=1
      const {variator}=sim.setup
      const {energy}=rival
      const initial=energy?.soc
      const carbon=fleetIds===fleets.hybrid&&sim.setup.brakes.warmup
      const thermal=fleetIds===fleets.road||carbon?rival.wheels.map(wheel=>({initial:wheel.brakeTemp,previous:wheel.brakeTemp,
        input:0,loss:0,heated:false,cooled:false})):null
      const controls=carbon&&[undefined,carbon.duct].map(duct=>({
        ...rival,setup:{...sim.setup,brakes:{...sim.setup.brakes,frontDuct:duct,rearDuct:duct}},
        wheels:rival.wheels.map(wheel=>({...wheel}))
      }))
      const entries=carbon&&[0,1].map(()=>({count:0,ready:0,hot:0,total:0,baseline:0,equal:0,friction:0,regen:0}))
      let lastBraking=-Infinity
      let peakThermalError=0
      let draw=0,recovered=0,friction=0,lowestBrake=Infinity
      let shortest=Infinity,longest=0
      for(let frame=0;frame<60*(variator?1080:900)&&!rival.finished;frame++){
        sim.clock+=dt
        if(carbon)for(const control of controls)for(const wheel of rival.wheels){
          control.wheels[wheel.corner].temperature=wheel.temperature
          control.wheels[wheel.corner].rollingRadius=wheel.rollingRadius
        }
        sim.updateOpponents(dt)
        if(carbon){
          for(const control of controls)Object.assign(control,{speed:rival.speed,sideSpeed:rival.sideSpeed,heading:rival.heading,yawRate:rival.yawRate,draft:rival.draft})
          if(rival.braking&&rival.brakeForce>car.mass*3){
            if(sim.clock-lastBraking>1&&rival.speed>20)for(const wheel of rival.wheels){
              const stats=entries[wheel.front?0:1],temperature=thermal[wheel.corner].previous
              stats.count++
              stats.total+=temperature
              stats.baseline+=controls[0].wheels[wheel.corner].brakeTemp
              stats.equal+=controls[1].wheels[wheel.corner].brakeTemp
              stats.ready+=Number(temperature>=carbon.minimum&&temperature<=carbon.maximum)
              stats.hot+=Number(temperature>carbon.maximum)
            }
            lastBraking=sim.clock
          }
        }
        assert(Number.isFinite(rival.speed+rival.distance+rival.rev+rival.boost+rival.shift))
        assert(rival.rev>=0&&rival.rev<=1&&rival.gear>=1&&rival.gear<=sim.setup.gears.length)
        if(energy){
          assert(energy.soc>=0&&energy.soc<=1&&Number.isFinite(energy.temperature))
          assert(energy.driveKW>=0&&energy.regenKW>=0)
          if(energy.type==='ERS')assert(energy.lapUsed<=energy.lapUseLimit+1e-7&&energy.lapRecovered<=energy.lapRegenLimit+1e-7)
          draw+=energy.driveKW*1000*dt
          recovered+=energy.regenKW*1000*dt
        }
        let brakePower=0
        for(const [index,wheel] of rival.wheels.entries()){
          const regenerative=energy?wheel.recoveryForce*wheel.signedSpeed:0
          friction+=wheel.brakeHeat*dt
          brakePower+=wheel.brakeHeat+wheel.engineBrakePower+wheel.brakeSlipPower+regenerative-wheel.rotorLoss
          lowestBrake=Math.min(lowestBrake,wheel.brakeTemp)
          peakBrake=Math.max(peakBrake,wheel.brakeTemp)
          if(thermal){
            const rotor=thermal[index]
            if(carbon){
              const stats=entries[wheel.front?0:1]
              stats.friction+=wheel.brakeHeat*dt
              stats.regen+=regenerative*dt
              const {rollingSpeed,rimSpeed,brakeHeat,water,load,suspensionDamage}=wheel
              const spray=wet?Math.min(1,load/wheel.staticLoad)*Math.min(1.6,water/0.55):0
              for(const control of controls){
                const shadow=control.wheels[index]
                Object.assign(shadow,{rollingSpeed,rimSpeed,brakeHeat,water,load,suspensionDamage})
                runtime.exports.brakeCooling(control,dt,shadow,spray)
              }
            }
            rotor.input+=wheel.brakeHeat*dt*0.75
            rotor.loss+=wheel.brakeHeatLoss
            rotor.heated||=wheel.brakeHeat>0&&wheel.brakeTemp>rotor.previous
            rotor.cooled||=wheel.brakeHeat===0&&wheel.brakeTemp<rotor.previous
            rotor.previous=wheel.brakeTemp
            const stored=runtime.exports.storedBrakeHeat(sim.setup.brakes,wheel,rotor.initial)
            const error=Math.abs(rotor.input-rotor.loss-stored)
            assert(error<0.001,`${car.name} ${id} rotor ${index} thermal balance ${error} J`)
            peakThermalError=Math.max(peakThermalError,error)
          }
        }
        assert(Math.abs(brakePower-rival.brakeForce*rival.travelSpeed)<1e-6,`${car.name} ${id} braking energy`)
        if(variator){
          assert(rival.cvtRatio>=variator.high&&rival.cvtRatio<=variator.low&&rival.shift===0)
          shortest=Math.min(shortest,rival.cvtRatio)
          longest=Math.max(longest,rival.cvtRatio)
        }
        up+=Number(rival.gear>priorGear)
        down+=Number(rival.gear<priorGear)
        priorGear=rival.gear
        peakSpeed=Math.max(peakSpeed,rival.speed*3.6)
      }
      const minimumPace=car.type==='B'&&wet?0.69:0.74
      if(energy){
        assert(draw>0&&recovered>0&&Math.abs((initial-energy.soc)*energy.capacity-draw+recovered)<0.001,`${car.name} ${id} energy balance`)
        assert(friction>0&&lowestBrake<(carbon?.initial??80)&&Number.isFinite(peakBrake),`${car.name} ${id} thermal response`)
        if(carbon){
          assert(thermal.every(rotor=>rotor.heated&&rotor.cooled&&rotor.loss>0&&rotor.input>0))
          for(const [axle,stats] of entries.entries()){
            assert(stats.count>=6&&stats.equal>stats.baseline&&stats.hot===0)
            if(energy.frontMotor===(axle===0))assert(stats.regen>0&&stats.total>stats.equal)
            else assert(stats.regen===0&&Math.abs(stats.total-stats.equal)<1e-6)
            const mean=value=>(value/stats.count).toFixed(1)
            console.log(car.name+' '+id+(axle?' rear':' front')+' brake entries '+stats.count+', window '+stats.ready+', mean '+mean(stats.total)+' C, equal '+mean(stats.equal)+' C, open '+mean(stats.baseline)+' C, friction '+(stats.friction/1e6).toFixed(2)+' MJ, regen '+(stats.regen/1e6).toFixed(2)+' MJ')
          }
          assert(Math.abs((entries[0].regen+entries[1].regen)*0.88-recovered)<0.001)
        }
        assert(up<120&&down<120,`${car.name} ${id} gear hunting`)
      }else if(thermal){
        assert(thermal.every(rotor=>rotor.heated&&rotor.cooled&&rotor.loss>0&&rotor.input>0),`${car.name} ${id} rotor response`)
        assert(lowestBrake<thermal[0].initial&&peakBrake>thermal[0].initial,`${car.name} ${id} brake temperature range`)
        if(!wet||sim.setup.brakes.material!=='compact')assert(peakBrake>100,`${car.name} ${id} brake temperature`)
      }else assert(peakBrake>(wet&&car.type==='F'?90:100),`${car.name} ${id} brake temperature`)
      if(variator)assert(up===0&&down===0&&longest-shortest>1.4)
      else if(!car.cyl)assert(car.id===48?up>0&&down>0:up===0&&down===0)
      else assert(up>10&&down>10,`${car.name} ${id} shift count`)
      assert(rival.finished&&peakSpeed>Math.min(180,car.limit*minimumPace),`${car.name} ${id}`)
      if(car.id===26)assert(up<120&&down<120,`Jesko ${id} gear hunting`)
      if(['auto8','street'].includes(sim.setup.gearbox)){
        const limit=wet?130:100
        assert(up<limit&&down<limit,`${car.name} ${id} gear hunting`)
      }
      const battery=energy?`, ${(draw/3.6e6).toFixed(2)} kWh drawn ${(recovered/3.6e6).toFixed(2)} kWh recovered, ${(energy.soc*100).toFixed(1)}% remaining`:''
      const balance=thermal?`, peak thermal error ${peakThermalError.toExponential(2)} J`:''
      console.log(`${car.name} ${id} ${wet?'wet':'dry'} 3 laps ${rival.finishTime.toFixed(1)} s, ${up} up ${down} down, peak ${peakSpeed.toFixed(1)} km/h ${peakBrake.toFixed(1)} C, min ${lowestBrake.toFixed(1)} C, ${(friction/1e6).toFixed(2)} MJ friction${battery}${balance}`)
    }
  }
  process.exit()
}

if(process.argv.includes('--rally-hairpin')){
  const pad={...path,track:{...runway,width:200}}
  const turn=(car,wet,frequency,direction,hand)=>{
    const sim=new Drive(pad,car,{wet,stability:false})
    Object.assign(sim,{speed:15,gear:2,manualHold:4,started:true,progress:900,totalIndex:300,index:300,z:-900})
    let slide=0,locked=0
    for(let frame=0;frame<frequency*3;frame++){
      const time=frame/frequency
      const handTravel=hand*Math.max(0,Math.min(1,(time-0.35)*10,(1.05-time)*8))
      const steer=direction*(time<1.4?0.8:time<1.75?-0.25:0)
      sim.tick(1/frequency,{handTravel,throttle:time>1.1?0.68:0.1,steer,wheelSteer:true})
      if(time<=1.1)slide=Math.max(slide,Math.abs(sim.lat))
      if(sim.wheels[2].handLocked&&sim.wheels[3].handLocked)locked++
    }
    if(hand){
      assert(locked>frequency*0.4&&sim.wheels.every(wheel=>!wheel.handLocked&&wheel.rimSpeed>0))
      assert(Math.abs(sim.lat)<0.1&&sim.speed>2&&sim.valid)
    }else assert.equal(locked,0)
    return {angle:direction*sim.yaw*180/Math.PI,speed:sim.speed*3.6,slide}
  }
  for(const car of cars.filter(model=>model.type==='R'))for(const wet of [false,true]){
    const control=turn(car,wet,120,1,0)
    const trials=[60,120,240].map(frequency=>{
      const left=turn(car,wet,frequency,-1,1),right=turn(car,wet,frequency,1,1)
      assert(Math.abs(left.angle-right.angle)<1e-7&&Math.abs(left.speed-right.speed)<1e-7)
      assert(left.angle>control.angle+30&&left.slide>control.slide+1)
      return left
    })
    const angles=trials.map(trial=>trial.angle),speeds=trials.map(trial=>trial.speed)
    const spread=Math.max(...angles)-Math.min(...angles)
    assert(spread<2&&Math.max(...speeds)-Math.min(...speeds)<0.3)
    console.log(`${car.name} ${wet?'wet':'dry'} | 3 s yaw ${angles[1].toFixed(2)} deg vs ${control.angle.toFixed(2)} deg without handbrake, spread ${spread.toFixed(2)} deg, exit speed ${speeds[1].toFixed(2)} km/h`)
  }
  process.exit()
}
if(process.argv.includes('--traffic')){
  for(const wet of [false,true]){
    const sim=new Drive(path,cars[33],{stability:true,race:true,wet})
    const [slow,fast]=sim.rivals
    sim.clock=1
    Object.assign(slow,{distance:120,speed:40,side:0,pace:0.61})
    Object.assign(fast,{distance:64,speed:44,side:0,pace:0.96})
    for(let index=2;index<5;index++)sim.rivals[index].distance=2000+index*100
    let draft=0,clearance=Infinity
    for(let frame=0;frame<120*15;frame++){
      sim.clock+=1/120;sim.updateOpponents(1/120)
      draft=Math.max(draft,fast.draft)
      if(Math.abs(slow.distance-fast.distance)<sim.car.length)clearance=Math.min(clearance,Math.abs(slow.side-fast.side))
    }
    assert(fast.distance>slow.distance+10&&draft>0.2&&clearance>=sim.car.width&&clearance<Infinity,`gap ${slow.distance-fast.distance}, clearance ${clearance}, draft ${draft}, speed delta ${fast.speed-slow.speed}, sides ${fast.side} ${slow.side}`)
    assert.equal(fast.damage.total+slow.damage.total,0)
    console.log(`${wet?'Wet':'Dry'} overtake | ${Math.round(draft*100)}% peak draft, ${(clearance-sim.car.width).toFixed(2)} m minimum side clearance`)
  }
  for(const [id,model,wet] of [['BE',1,false],['CN',47,true],['JP',40,true],['MC',58,true],['DE2',33,false],['FR',11,false]]){
    const circuit=route(tracks.find(track=>track.id===id))
    const sim=new Drive(circuit,cars[model],{stability:true,race:true,wet})
    const limit=circuit.track.length*3/12
    const start=sim.rivals.map(rival=>rival.distance)
    for(let frame=0;frame<120*limit;frame++){
      sim.clock+=1/120;sim.updateOpponents(1/120)
      if(sim.rivals.every(rival=>rival.finished))break
      if(frame%1200===1199)for(let index=0;index<5;index++){
        const rival=sim.rivals[index]
        assert(rival.finished||rival.distance-start[index]>10,`${id} stalled ${rival.distance} m, rival ${index}`)
        start[index]=rival.distance
      }
    }
    const times=sim.rivals.map(rival=>rival.finishTime)
    assert(times.every(value=>Number.isFinite(value)&&value>0),id+' incomplete field')
    console.log(`${id} ${sim.car.name} ${wet?'wet':'dry'} five-car three-lap race completed ${Math.min(...times).toFixed(1)}–${Math.max(...times).toFixed(1)} s`)
  }
  process.exit()
}
if(process.argv.includes('--terrain')){
  for(const track of tracks){
    const circuit=route(track),sim=new Drive(circuit,cars[33],{stability:true})
    let minimum=Infinity,maximum=0,change=0,limited=0
    for(let index=0;index<circuit.count;index++){
      const here=circuit.get(index)
      sim.index=index;sim.totalIndex=index;sim.yaw=here.yaw;sim.speed=sim.limits[index];sim.progress=index*circuit.step
      const prior=sim.normalGravity
      contactPatch(sim,1/120,here,0,0,false)
      const load=sim.normalGravity/9.81
      if(index)change=Math.max(change,Math.abs(sim.normalGravity-prior)/9.81)
      minimum=Math.min(minimum,load);maximum=Math.max(maximum,load)
      if(load<=0.181||load>=2.379)limited++
      assert(Number.isFinite(load)&&sim.wheels.every(wheel=>Number.isFinite(wheel.load)&&wheel.load>=0))
    }
    console.log(`${track.id} ${track.name} | vertical load ${minimum.toFixed(2)}–${maximum.toFixed(2)} g | peak step ${change.toFixed(3)} g | clipped ${limited} samples`)
  }
  process.exit()
}
function classicFormula(id,frequency){
  const car=cars[id],sim=new Drive(path,car,{stability:false})
  const {gears,torque}=sim.setup
  const mp4=id===3
  assert.equal(gears.length,mp4?6:5)
  assert(Math.abs(Math.max(...torque.map(([rpm,value])=>rpm*value*Math.PI/30000))-(mp4?504:475*0.7355))<0.3)
  const dt=1/frequency
  const [left,right]=sim.wheels.slice(2)
  const split=runtime.exports.driveSplit
  assert.equal(split(sim.setup,left,right),0.5)
  left.overspeed=9
  const reduced=split(sim.setup,left,right)
  assert(reduced<0.35&&reduced>0.25)
  assert(Math.abs(reduced+split(sim.setup,right,left)-1)<1e-10)
  left.overspeed=0
  sim.speed=gears[0]*car.limit*0.93/3.6
  sim.rev=0.93
  const run=(seconds,throttle)=>{
    let force=0
    for(let frame=0;frame<Math.round(seconds*frequency);frame++)force=powertrain(sim,dt,throttle,false)
    return force
  }
  const peak=run(3,1)
  const cut=powertrain(sim,dt,1,false,1)
  assert.equal(sim.gear,2)
  assert(cut<peak*0.1)
  run(0.1,1)
  if(mp4)assert(sim.turbine>0.78&&sim.boost<0.26)
  const shiftForce=run(0.2,1)
  assert(shiftForce>0&&sim.shift===0)
  const shiftRecovery=sim.boost
  run(1,0)
  assert(sim.boost<0.001)
  const restart=run(0.15,1)
  if(mp4){
    assert(shiftRecovery>sim.boost+0.3&&shiftForce>restart*1.25)
    assert(sim.turbine>sim.boost)
  }else assert(Math.abs(shiftForce/restart-1)<0.001)
  const liftRecovery=sim.boost
  sim.speed=gears[1]*car.limit*0.32/3.6
  sim.manualHold=2.5
  run(1,1)
  assert.equal(sim.gear,2)
  assert(Math.abs(sim.rev-0.32)<1e-6)
  assert(sim.boost<0.1)
  sim.reset(true)
  assert.equal(sim.turbine,0)
  assert.equal(sim.boost,0)
  const launch=new Drive(path,car,{wet:true,stability:false})
  let wheelspin=0
  for(let frame=0;frame<frequency*3;frame++){
    launch.tick(dt,full)
    wheelspin=Math.max(wheelspin,launch.wheels[2].overspeed)
  }
  assert(wheelspin>0&&launch.speed>10&&launch.wheels[0].overspeed===0)
  return {shiftRecovery,liftRecovery,wheelspin}
}
for(const id of [3,5]){
  const trials=[60,120,240].map(frequency=>classicFormula(id,frequency))
  for(const trial of trials){
    assert(Math.abs(trial.shiftRecovery-trials[2].shiftRecovery)<0.04)
    assert(Math.abs(trial.liftRecovery-trials[2].liftRecovery)<0.005)
  }
  console.log(`${cars[id].name} | post-shift boost ${trials[1].shiftRecovery.toFixed(3)} | post-lift boost ${trials[1].liftRecovery.toFixed(3)} | wet rear overspeed ${trials[1].wheelspin.toFixed(2)} m/s`)
}
if(process.argv.includes('--classic-formula'))process.exit()

let rallyBoostSamples=0
for(const frequency of [60,120,240])for(const [gear,speed] of [[1,0],[1,6],[2,15],[3,19],[3,28],[4,34],[5,48]]){
  const dt=1/frequency
  const demand=(soc,boost)=>{
    const sim=new Drive(path,cars[40],{stability:true})
    Object.assign(sim,{speed,gear,throttle:1,rev:Math.max(0.528,speed*3.6/(sim.setup.gears[gear-1]*sim.car.limit)),boost,manualHold:1})
    const {energy}=sim
    energy.soc=soc
    const force=powertrain(sim,dt,1,false)
    const motor=force*energy.share
    const expected=soc?0.947*Math.min(180*9/0.325,100000/speed):0
    assert(Math.abs(motor-expected)<1e-6)
    contactPatch(sim,dt,point(0),force,0)
    assert(Math.abs(energy.motorTorque[0])<=180*9*0.947+1e-6)
    assert(Math.abs((soc-energy.soc)*energy.capacity-energy.driveKW*1000*dt)<1e-6)
    rallyBoostSamples++
    return force
  }
  const cold=demand(0.7,0),spooled=demand(0.7,1)
  const empty=demand(0,0),engine=demand(0,1)
  assert(cold>empty&&spooled>cold&&engine>empty)
  assert(Math.abs((spooled-engine)-(cold-empty))<1e-6)
}
console.log(`GR Yaris Rally1 ${rallyBoostSamples} samples kept motor torque independent of turbo pressure and capped at 180 Nm / 100 kW`)

let shiftSamples=0
for(const frequency of [60,120,240])for(const wet of [false,true])for(const stability of [false,true]){
  const sim=new Drive(path,cars[40],{wet,stability})
  const {energy,setup}=sim
  const shifts=new Set()
  for(let frame=0;frame<frequency*12;frame++){
    const before=energy.soc
    sim.tick(1/frequency,full)
    // Integrate the Rally1's rectangular shift cut across the current
    // frame, including the full torque delivered after re-engagement.
    const shifted=Math.min(1,sim.shift*frequency)
    const limit=setup.shiftTorque*shifted+(1-shifted)
    assert(Math.abs(energy.motorAvailability-limit)<1e-9)
    const motor=energy.driveKW*1000*0.947*0.93
    assert(motor<=94700*limit+1e-6)
    assert(energy.motorTorque[0]<=180*9*0.947*limit+1e-6)
    assert(Math.abs((before-energy.soc)*energy.capacity-energy.driveKW*1000/frequency)<1e-6)
    if(sim.shift>0){
      assert(motor>0)
      shifts.add(sim.gear)
      shiftSamples++
    }
  }
  assert.deepEqual([...shifts],[2,3,4,5])
}
console.log(`GR Yaris Rally1 ${shiftSamples} upshift frames respected motor torque and power limits including wet wheelspin`)

for(const frequency of [60,120,240])for(const wet of [false,true]){
  const dt=1/frequency
  const sim=new Drive(path,cars[40],{stability:true,wet})
  const {energy,wheels}=sim
  assert.equal(energy.capacity,3.9*3.6e6)
  assert.equal(energy.peak,100000)
  assert.equal(energy.motors,1)
  assert.equal(sim.setup.gears.length,5)
  const cycle=(charge,brake)=>{
    sim.reset(true)
    sim.speed=28
    sim.gear=3
    energy.soc=charge
    let drive=0,regen=0
    for(let frame=0;frame<frequency;frame++){
      sim.tick(dt,brake?braking:full)
      assert.equal(energy.frontSplit,0.5)
      const motor=wheels.reduce((sum,wheel)=>sum+wheel.shaftPower,0)*energy.share
      const recovered=wheels.reduce((sum,wheel)=>sum+wheel.signedSpeed*wheel.recoveryForce,0)
      assert(motor<=energy.peak*0.947+1e-6)
      assert(Math.abs(motor-energy.driveKW*1000*0.947*0.93)<1e-6)
      assert(Math.abs(recovered*0.88-energy.regenKW*1000)<1e-6)
      drive+=energy.driveKW*1000*dt
      regen+=energy.regenKW*1000*dt
    }
    assert(Math.abs((energy.soc-charge)*energy.capacity-regen+drive)<1e-5)
    return {drive,regen,speed:sim.speed}
  }
  const powered=cycle(0.7,false),empty=cycle(0,false)
  assert(powered.drive>0&&empty.drive===0&&powered.speed>empty.speed&&empty.speed>28)
  assert(cycle(0.5,true).regen>0&&cycle(1,true).regen===0)
  console.log(`GR Yaris Rally1 ${frequency} Hz ${wet?'wet':'dry'} | 1 s electric draw ${(powered.drive/1000).toFixed(1)} kJ | acceleration advantage ${((powered.speed-empty.speed)*3.6).toFixed(2)} km/h`)
}
let rallyPowerPeak=0
for(const frequency of [60,120,240])for(const wet of [false,true])for(const stability of [false,true]){
  const mirror=side=>{
    const splitPath={...path,rubber:(index,across)=>across*side>0?0.3:1}
    const sim=new Drive(splitPath,cars[40],{stability,wet})
    Object.assign(sim,{speed:32,throttle:1,gear:3,rev:0.93,boost:1})
    const {energy,wheels}=sim
    const dt=1/frequency
    let power=0
    for(let frame=0;frame<frequency;frame++){
      if(frame===frequency/2)energy.temperature=74
      if(frame===frequency*3/4)energy.soc=0.025
      const before=energy.soc*energy.capacity
      contactPatch(sim,dt,point(0),powertrain(sim,dt,1,false),0)
      const motor=wheels.map(wheel=>wheel.shaftPower*energy.share)
      const limit=energy.peak*0.947*energy.motorAvailability
      assert(motor[0]+motor[1]<=limit/2+1e-6&&motor[2]+motor[3]<=limit/2+1e-6)
      const mechanical=motor.reduce((sum,value)=>sum+value,0)
      assert(Math.abs(mechanical-energy.driveKW*1000*0.947*0.93)<1e-6)
      assert(Math.abs(before-energy.soc*energy.capacity-energy.driveKW*1000*dt)<1e-6)
      rallyPowerPeak=Math.max(rallyPowerPeak,...motor)
      power+=mechanical*dt
    }
    return power
  }
  assert(Math.abs(mirror(1)-mirror(-1))<1e-6)
}
assert(rallyPowerPeak>100000*0.947/4)
console.log(`GR Yaris Rally1 24 split-grip hybrid trials, peak single wheel ${(rallyPowerPeak/1000).toFixed(2)} kW within shared axle limits`)
for(const frequency of [60,120,240])for(const wet of [false,true]){
  const sim=new Drive(path,cars[40],{wet,stability:true})
  const dt=1/frequency
  let previous=Infinity
  for(const travel of [0,0.12,0.25,0.5,0.65,0.75,0.8,0.85,1]){
    sim.reset(true)
    Object.assign(sim,{speed:17,gear:2})
    const {energy,wheels}=sim
    energy.soc=0.5
    contactPatch(sim,dt,point(0),powertrain(sim,dt,0,false),0.5,travel)
    const rear=wheels.slice(2).reduce((sum,wheel)=>sum+wheel.recoveryForce*wheel.signedSpeed,0)
    const front=wheels.slice(0,2).reduce((sum,wheel)=>sum+wheel.recoveryForce*wheel.signedSpeed,0)
    assert(front>0&&rear<=previous+1e-6)
    if(travel===0)assert(rear>0)
    if(travel>=0.8)assert.equal(rear,0)
    assert(Math.abs(energy.regenKW*1000-(rear+front)*0.88)<1e-6)
    assert(Math.abs((energy.soc-0.5)*energy.capacity-energy.regenKW*1000*dt)<1e-6)
    previous=rear
  }
}
console.log('GR Yaris Rally1 54 blended handbrake and service brake trials kept front regeneration as the rear decoupled')
let combinedFrames=0
for(const frequency of [60,120,240])for(const wet of [false,true])for(const hand of [0,0.4,0.8,1]){
  const sim=new Drive(path,cars[40],{wet,stability:true})
  const {energy,wheels}=sim
  const dt=1/frequency
  Object.assign(sim,{speed:19,gear:2,rev:0.73,boost:1})
  for(const charge of [0.7,0.025]){
    energy.soc=charge
    for(const throttle of [1,0.4,0.1,0]){
      sim.throttle=throttle
      for(let frame=0;frame<frequency/4;frame++){
        const chargeBefore=energy.soc
        contactPatch(sim,dt,point(0),powertrain(sim,dt,throttle,false),1,hand)
        const drive=wheels.reduce((sum,wheel)=>sum+wheel.shaftPower*energy.share,0)
        const recovery=wheels.reduce((sum,wheel)=>sum+wheel.recoveryForce*wheel.signedSpeed,0)
        assert(Math.abs(drive-1000*energy.driveKW*0.947*0.93)<1e-6)
        assert(Math.abs(recovery*0.88-1000*energy.regenKW)<1e-6)
        assert(Math.abs((energy.soc-chargeBefore)*energy.capacity-(energy.regenKW-energy.driveKW)*1000*dt)<1e-6)
        if(throttle){
          assert(drive>0&&recovery===0&&energy.motorTorque[0]>0)
          assert(wheels.every(wheel=>wheel.recoveryForce===0))
          assert(wheels[0].brakeHeat>0&&wheels[1].brakeHeat>0)
        }else assert(drive===0&&recovery>0&&energy.motorTorque[0]<0)
        combinedFrames++
      }
    }
  }
}
console.log(`GR Yaris Rally1 ${combinedFrames} simultaneous pedal frames kept single-motor boost and regeneration exclusive`)
if(process.argv.includes('--rally-hybrid'))process.exit()

let motorTrials=0
for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  if(!sim.energy)continue
  const {energy,wheels}=sim
  const electric=energy.type==='EV'
  const motorMap=electric?
    (energy.motors===4?[0,1,2,3]:energy.motors===3?[0,0,1,2]:[0,0,1,1]):
    energy.road?.shared?[0,0,0,0]:energy.road?.front?(energy.motors===3?[0,1,2,2]:[0,0,1,1]):energy.frontMotor?[0,0,null,null]:[null,null,0,0]
  sim.speed=26
  for(const frequency of [60,120,240])for(const [index,motor] of motorMap.entries()){
    if(motor===null)continue
    Object.assign(energy,{soc:0.5,share:1})
    for(const [corner,wheel] of wheels.entries()){
      const force=corner===index?100:0
      Object.assign(wheel,{signedSpeed:26,shaftForce:force,shaftPower:force*26,recoverable:1300,brakeHeat:1300})
    }
    runtime.exports.accountPower(sim,1/frequency)
    assert(energy.motorTorque[motor]>0)
    for(const [corner,wheel] of wheels.entries()){
      const available=motorMap[corner]!==null&&motorMap[corner]!==motor
      assert.equal(wheel.recoveryForce>0,available)
      assert(Math.abs(wheel.recoveryForce*26+wheel.brakeHeat-1300)<1e-8)
    }
    assert.equal(energy.regenKW>0,energy.motors>1)
    const discharge=energy.driveKW*1000*(electric?0.905:0.947*0.93)
    const recovered=wheels.reduce((sum,wheel)=>sum+26*wheel.recoveryForce,0)
    assert(Math.abs(discharge-2600)<1e-6)
    assert(Math.abs(recovered*(electric?0.81:0.88)-energy.regenKW*1000)<1e-6)
    assert(Math.abs((energy.soc-0.5)*energy.capacity-(energy.regenKW-energy.driveKW)*1000/frequency)<1e-6)
    motorTrials++
  }
}
console.log(`${motorTrials} motor isolation trials kept independent regeneration and friction heat at unloaded motors`)
let dragSamples=0
for(const car of cars)for(const frequency of [60,120,240]){
  const sim=new Drive(path,car,{stability:true})
  const {energy,wheels}=sim
  if(energy?.type!=='ERS')continue
  const dt=1/frequency
  for(const speed of [18,38,55])for(const charge of [0,0.5,1]){
    let coast=false,drive=false
    for(let step=0;step<=80;step++){
      const throttle=step/200
      Object.assign(sim,{speed,gear:sim.setup.gears.length,throttle,rev:0.6,boost:1,manualHold:1})
      energy.soc=charge
      const force=powertrain(sim,dt,throttle,false)
      contactPatch(sim,dt,point(0),force,0)
      assert.equal(energy.regenKW,0)
      assert(energy.motorTorque.every(value=>value>=0))
      if(force<=0){
        assert.equal(energy.share,0)
        assert.equal(energy.frontSplit,energy.road?.shared?0.5:0)
        assert.equal(energy.driveKW,0)
        assert(energy.motorTorque.every(value=>value===0))
        if(!energy.road?.shared)assert(wheels.slice(0,2).every(wheel=>wheel.shaftForce===0))
        coast=true
      }else drive=true
      dragSamples++
    }
    assert(coast&&drive,`${car.name} ${speed} m/s ${charge} SOC coast transition`)
  }
}
console.log(`${dragSamples} hybrid pedal samples isolated engine drag from motor torque and electrical recovery`)
let coastFrames=0
for(const id of [32,47,48,49,50,51])for(const frequency of [60,120,240])for(const wet of [false,true]){
  const sim=new Drive(path,cars[id],{wet,stability:true})
  Object.assign(sim,{speed:24,gear:1,rev:0.73})
  const {energy,wheels}=sim
  energy.soc=0.5
  const dt=1/frequency
  let previous=-Infinity,previousPower=-Infinity
  for(let step=0;step<=300;step++){
    sim.throttle=step/1000
    const charge=energy.soc
    const drive=powertrain(sim,dt,sim.throttle,false)
    const net=drive-energy.coast
    contactPatch(sim,dt,point(0),drive,0)
    const battery=energy.driveKW-energy.regenKW
    assert(Math.abs((charge-energy.soc)*energy.capacity-battery*1000*dt)<1e-6)
    assert(net<0?energy.driveKW===0&&energy.regenKW>0:energy.regenKW===0&&energy.driveKW>0)
    assert(sim.accel>previous&&battery>previousPower,`${sim.car.name} pedal ${step} ${sim.accel} ${battery}`)
    previous=sim.accel;previousPower=battery
    if(net>=0)assert(wheels.every(wheel=>wheel.brakeHeat===0))
    coastFrames++
  }
}
console.log(`${coastFrames} dry and wet electric pedal samples passed continuous transition from lift regeneration to drive`)
let blendFrames=0
for(const id of [32,47,48,49,50,51])for(const frequency of [60,120,240])for(const speed of [0.2,1.1,3,24,-12]){
  const dt=1/frequency
  const sample=(charge,temperature,rotor,brake=0)=>{
    const sim=new Drive(path,cars[id],{stability:true})
    sim.speed=speed
    const {energy,wheels}=sim
    Object.assign(energy,{soc:charge,temperature})
    for(const wheel of wheels)if(wheel.side<0)Object.assign(wheel,rotor)
    contactPatch(sim,dt,point(0),powertrain(sim,dt,0,false),brake)
    const heat=wheels.reduce((sum,wheel)=>sum+wheel.brakeHeat,0)
    const mechanical=wheels.reduce((sum,wheel)=>sum+wheel.recoveryForce*wheel.signedSpeed,0)
    assert.equal(energy.driveKW,0)
    assert(Math.abs((energy.soc-charge)*energy.capacity-energy.regenKW*1000*dt)<1e-6)
    assert(Math.abs(mechanical*0.81-energy.regenKW*1000)<1e-6)
    assert.equal(mechanical>0,charge<1&&temperature<62&&Math.abs(speed)>1.1)
    assert(speed*sim.accel<0)
    blendFrames++
    return {accel:sim.accel,yaw:sim.yawRate,heat,work:heat+mechanical}
  }
  const baseline=sample(0.5,32,{})
  for(const rotor of [{brakeTemp:1000},{rotorFilm:0.8}]){
    for(const [charge,temperature] of [[0.5,32],[0.999,32],[1,32],[0.5,61.9],[0.5,62]]){
      const coast=sample(charge,temperature,rotor)
      assert(Math.abs(coast.yaw)<1e-10&&Math.abs(coast.accel-baseline.accel)<1e-10)
      assert(Math.abs(coast.work-baseline.work)<1e-6&&coast.heat>=baseline.heat-1e-6)
    }
    const pedal=sample(1,32,rotor,0.15)
    assert(Math.abs(pedal.yaw)>1e-9&&Math.abs(pedal.accel)>Math.abs(baseline.accel))
  }
}
console.log(`${blendFrames} electric lift and brake trials covered reverse, low speed, full charge, battery heat, disc fade and water film`)
if(process.argv.includes('--motor-isolation'))process.exit()

function rallyDrive(id){
  const {frontDrive,driveSplit,groundGrip,footprint}=runtime.exports
  const sim=new Drive(path,cars[id],{stability:false,wet:false})
  const {setup,wheels}=sim
  const nominal=id===43?0.45:0.5
  assert.equal(setup.gears.length,id===40?5:6)
  const [section,tread,radius,track]={
    40:[0.225,0.21,0.325,1.59],
    41:[0.225,0.21,0.325,sim.car.width-0.275],
    42:[0.256,0.225,0.3305,1.554],
    43:[0.25,0.23,0.31,1.47]
  }[id]
  for(const wheel of wheels){
    assert.equal(wheel.tyreWidth,section)
    assert.equal(wheel.treadWidth,tread)
    assert.equal(wheel.radius,radius)
    assert.equal(Math.abs(wheel.offset)*2,track)
    assert(Math.abs(wheel.contactLength*tread*0.84-wheel.contactArea)<1e-10)
  }
  assert.equal(frontDrive(sim),nominal)
  const [frontLeft,frontRight,rearLeft,rearRight]=wheels
  sim.speed=4
  for(const wheel of wheels)wheel.hubSpeed=4+wheel.side
  for(const [left,right] of [[frontLeft,frontRight],[rearLeft,rearRight]]){
    assert.equal(driveSplit(setup,left,right),0.5)
    left.overspeed=5
    const launch=driveSplit(setup,left,right)
    assert(launch>0&&launch<0.5)
    assert(Math.abs(launch+driveSplit(setup,right,left)-1)<1e-10)
    assert.equal(driveSplit(setup,left,right,true),0.5)
    assert(launch<driveSplit(setup,{...left,hubSpeed:39},{...right,hubSpeed:41}))
    assert.equal(launch,driveSplit(setup,{...left,hubSpeed:-3,overspeed:-5},{...right,hubSpeed:-5}))
    const stopped={...right,hubSpeed:0}
    const firstForward=driveSplit(setup,{...left,hubSpeed:0,slipRatio:0.25},stopped)
    const firstReverse=driveSplit(setup,{...left,hubSpeed:0,slipRatio:-0.25,overspeed:-5},stopped)
    assert(firstForward<launch&&firstReverse===firstForward)
    left.overspeed=0
    left.slipRatio=-0.91
    assert.equal(driveSplit(setup,left,right),0.5)
    assert.equal(frontDrive(sim),nominal)
    left.slipRatio=0
    assert(driveSplit(setup,{...left,capacity:0},right)<0.5)
    assert(driveSplit(setup,{...left,capacity:0},{...right,overspeed:9})<0.5)
    assert.equal(driveSplit(setup,{...left,capacity:0},{...right,capacity:0}),0.5)
    for(const state of [{load:0},{handLocked:true},{capacity:0}]){
      const free={...left,...state,overspeed:0,slipRatio:0}
      const stale={...free,overspeed:8,slipRatio:0.65}
      assert.equal(driveSplit(setup,free,right),driveSplit(setup,stale,right))
      const baseline={...sim,wheels:wheels.map(wheel=>wheel===left?free:wheel)}
      const transient={...sim,wheels:wheels.map(wheel=>wheel===left?stale:wheel)}
      assert.equal(frontDrive(baseline),frontDrive(transient))
    }
  }
  rearLeft.overspeed=rearRight.overspeed=5
  const launch=frontDrive(sim)
  const stopped={...sim,speed:0,wheels:wheels.map(wheel=>({...wheel,hubSpeed:0}))}
  const firstForward=frontDrive(stopped)
  for(const wheel of stopped.wheels)wheel.overspeed*=-1
  assert.equal(frontDrive(stopped),firstForward)
  sim.speed=40
  if(id===40)assert.equal(launch,nominal)
  else assert(launch>frontDrive(sim)&&frontDrive(sim)>nominal)
  sim.speed=4
  rearLeft.overspeed=rearRight.overspeed=0
  frontLeft.overspeed=frontRight.overspeed=5
  assert(Math.abs(launch+frontDrive(sim)-2*nominal)<1e-10)
  const airborne={...sim,wheels:wheels.map(wheel=>({...wheel,capacity:wheel.front?wheel.capacity:0}))}
  assert.equal(frontDrive(airborne),nominal+setup.rallyDiff.center)
  for(const wheel of airborne.wheels)wheel.capacity=0
  assert.equal(frontDrive(airborne),nominal)
  const gravel={...frontLeft,looseShare:1,gravelShare:1}
  const slow=groundGrip(sim,gravel)
  assert.equal(groundGrip(sim,frontLeft),1)
  assert.equal(groundGrip(sim,{...gravel,gravelShare:0}),0.76)
  assert(Math.abs(groundGrip(sim,{...gravel,gravelShare:0.5})-(slow+0.76)/2)<1e-10)
  const fast=groundGrip(sim,gravel,35)
  assert(fast>0.5&&fast<slow&&slow<0.76)
  const loaded={...gravel,load:gravel.load*1.5}
  footprint(loaded)
  assert(groundGrip(sim,loaded)<slow)
  const harder={...gravel,charge:gravel.charge*1.1}
  footprint(harder)
  assert(groundGrip(sim,harder)<slow)
  sim.settings.wet=true
  assert(groundGrip(sim,gravel)<slow)
  return {launch,slow,fast}
}

function drivenWheelSpeed(id,frequency){
  const sim=new Drive(path,cars[id],{stability:false})
  const redline=sim.setup.gears[1]*sim.car.limit/3.6
  const run=(front,rear,hand=0,lift=false)=>{
    Object.assign(sim,{speed:redline*0.54,gear:2,manualHold:2,handTravel:hand,rev:0.54})
    for(const wheel of sim.wheels){
      wheel.hubSpeed=sim.speed+wheel.side*1.35
      wheel.overspeed=wheel.front?front:rear
      wheel.rimSpeed=wheel.hubSpeed+wheel.overspeed
      wheel.load=lift&&!wheel.front?0:wheel.staticLoad
      wheel.handLocked=hand===1&&!wheel.front&&sim.car.drive==='RWD'
    }
    for(let frame=0;frame<frequency/2;frame++)powertrain(sim,1/frequency,0.65,false)
    return sim.rev
  }
  assert.equal(run(0,0),0.54)
  assert.equal(run(0,3,1),0.54)
  assert.equal(run(0,3,0,true),0.54)
  assert.equal(run(-2,-2),0.54)
  const both=run(3,3)
  assert(Math.abs(both-0.54-3/redline)<1e-8)
  if(sim.car.drive==='RWD'){
    assert.equal(run(3,0),0.54)
    assert.equal(run(0,3),both)
    return
  }
  assert(Math.abs(run(3,0,1)-both)<1e-8)
  const rear=run(0,3),partial=run(0,3,0.55)
  assert(both>rear&&rear>partial&&partial>0.54)
  assert(run(24,24)>0.99999&&sim.rev<=1)
}

function rallyPower(frequency){
  const retained=[]
  for(const [id,mass,peakRpm,torque,powerRpm,kw] of [[41,1230,4000,520,5500,224],[42,1090,5500,535,8000,375],[43,1100,4000,535,7000,246]]){
    const car=cars[id],sim=new Drive(path,car,{stability:false})
    const {gears,efficiency,torque:curve}=sim.setup
    assert.equal(car.mass,mass)
    checkRatedPower(car,curve,torque)
    if(id===43){
      const ratios=[3.18,2.46,1.875,1.473,1.238,1.043]
      gears.forEach((gear,index)=>assert(Math.abs(gear*ratios[index]-gears[0]*ratios[0])<1e-10))
    }
    sim.gear=3
    sim.manualHold=20
    const redline=gears[sim.gear-1]*car.limit/3.6
    const steady=rpm=>{
      sim.speed=rpm*redline/car.rpm
      let force=0
      for(let frame=0;frame<frequency*5;frame++)force=powertrain(sim,1/frequency,1,false)
      assert.equal(sim.gear,3)
      assert(Math.abs(sim.rev*car.rpm-rpm)<0.1)
      return force/efficiency
    }
    const measured=steady(peakRpm)*redline*30/(Math.PI*car.rpm)
    assert(Math.abs(measured-torque)<0.2)
    const power=steady(powerRpm)*sim.speed
    assert(Math.abs(power/735.5-car.hp)<0.2)
    assert.equal(Math.round(power/1000),kw)
    for(let frame=0;frame<frequency;frame++)powertrain(sim,1/frequency,0,false)
    retained.push(sim.boost)
  }
  assert(retained[0]>retained[1]&&retained[1]>retained[2])
}

for(const frequency of [60,120,240]){
  rallyPower(frequency)
  const sim=new Drive(path,cars[42],{stability:true})
  let time=Infinity
  for(let frame=0;frame<frequency*5;frame++){
    const before=sim.speed*3.6
    sim.tick(1/frequency,full)
    const after=sim.speed*3.6
    if(after>=100){
      time=(frame+(100-before)/(after-before))/frequency
      break
    }
  }
  assert(Math.abs(time-3.1)<0.08&&sim.gear===3)
  console.log(`Quattro S1 ${frequency} Hz dry | 0-100 ${time.toFixed(3)} s`)
}

function rallyLaunch(id,frequency,wet,gravel){
  const sim=new Drive(path,cars[id],{stability:false,wet})
  const surface={...point(0),gravelSide:1}
  const dt=1/frequency
  sim.side=gravel?runway.width+3:0
  sim.throttle=1
  let peakSpin=0
  for(let frame=0;frame<frequency*2;frame++){
    contactPatch(sim,dt,surface,powertrain(sim,dt,1,false),0,0,0)
    if(sim.gear===1){
      const clutch=sim.setup.torque?0.528:0.433
      if(id===41&&gravel&&frame>frequency*1.7){
        const rearDelta=Math.abs(sim.wheels[2].overspeed-sim.wheels[3].overspeed)
        assert(rearDelta<0.1,`Impreza rear wheel oscillation ${frequency} Hz ${wet?'wet':'dry'} ${rearDelta} m/s`)
      }
      const roadRev=sim.speed*3.6/(sim.setup.gears[0]*sim.car.limit)
      peakSpin=Math.max(peakSpin,(sim.rev-Math.max(clutch,roadRev))*sim.car.rpm)
      assert(sim.rev<=1)
    }
    sim.speed+=sim.accel*dt
    sim.progress+=sim.speed*dt
    assert(sim.wheels.every(wheel=>wheel.gravelShare===Number(gravel)&&Number.isFinite(wheel.forceLong)))
    if(id===40)assert.equal(sim.energy.frontSplit,0.5)
  }
  if(gravel)assert(peakSpin>1000)
  return {speed:sim.speed*3.6,peakSpin}
}

function rallyHandbrake(id,frequency,wet){
  const sim=new Drive(path,cars[id],{wet,stability:false})
  const dt=1/frequency
  Object.assign(sim,{speed:17,throttle:1,gear:2,boost:1,rev:0.73,manualHold:4})
  const [front,,rear]=sim.wheels
  for(let frame=0;frame<frequency/2;frame++)contactPatch(sim,dt,point(0),powertrain(sim,dt,1,false),0,0)
  let previous=rear.forceLong
  for(let index=0;index<frequency*2;index++){
    const travel=1-Math.abs(1-index/frequency)
    contactPatch(sim,dt,point(0),powertrain(sim,dt,1,false),0,travel)
    assert(Math.abs(rear.forceLong-previous)<0.2*rear.staticLoad,`${id} ${frequency} Hz handbrake step ${index}, ${rear.forceLong-previous} N`)
    previous=rear.forceLong
    assert(front.forceLong>0&&front.rimSpeed>0)
    if(travel>=0.8&&sim.energy)assert.equal(rear.shaftPower,0)
    if(travel===1){
      assert.equal(rear.rimSpeed,0)
      assert(rear.forceLong<0&&rear.brakeHeat===0&&rear.tyreHeat>0)
    }
    if(sim.energy){
      const motor=sim.wheels.reduce((sum,wheel)=>sum+wheel.shaftPower,0)*sim.energy.share
      assert(Math.abs(motor-sim.energy.driveKW*1000*0.947*0.93)<1e-6)
      assert.equal(sim.energy.regenKW,0)
    }
  }
  assert(rear.forceLong>0&&rear.rimSpeed>0)
}

for(const id of [40,41,42,43]){
  const {launch,slow,fast}=rallyDrive(id)
  const trials=[60,120,240].map(frequency=>{
    drivenWheelSpeed(id,frequency)
    for(const wet of [false,true])rallyHandbrake(id,frequency,wet)
    const tarmac=rallyLaunch(id,frequency,false,false)
    const dry=rallyLaunch(id,frequency,false,true)
    const wet=rallyLaunch(id,frequency,true,true)
    assert(wet.speed>0&&dry.speed>wet.speed&&tarmac.speed>dry.speed,`${id} ${frequency} Hz ${tarmac.speed}, ${dry.speed}, ${wet.speed}`)
    return {dry,wet}
  })
  const speeds=trials.map(trial=>trial.dry.speed)
  assert(Math.max(...speeds)-Math.min(...speeds)<0.25)
  for(const condition of ['dry','wet']){
    const spins=trials.map(trial=>trial[condition].peakSpin)
    assert(Math.max(...spins)-Math.min(...spins)<(id===41?10:40),`${cars[id].name} ${condition} spin ${spins.join('/')} rpm`)
  }
  console.log(`${cars[id].name} | rear spin front share ${(launch*100).toFixed(1)}% | gravel grip scale ${slow.toFixed(3)} to ${fast.toFixed(3)} | 2 s gravel launch ${speeds.map(speed=>speed.toFixed(2)).join('/')} km/h | dry/wet spin ${Math.round(trials[1].dry.peakSpin)}/${Math.round(trials[1].wet.peakSpin)} rpm`)
}
for(const trackId of ['US9','DE2']){
  const circuit=route(tracks.find(track=>track.id===trackId))
  const turns=trackId==='US9'?[[8,1],['8A',-1],[11,1]]:[['Aremberg',-1]]
  for(const [turn,side] of turns){
    const bend=circuit.track.landmarks.find(mark=>mark.turn===turn||mark.name===turn)
    const field=side<0?'wallInsetLeft':'wallInsetRight'
    const apex=Math.round(bend.distance/circuit.step)
    let index=apex
    for(let sample=apex-8;sample<=apex+8;sample++)if(circuit.get(sample)[field]<circuit.get(index)[field])index=sample
    const station=index*circuit.step,road=circuit.get(index)
    for(const id of [40,41,42,43])for(const wet of [false,true]){
      const sim=new Drive(circuit,cars[id],{wet,race:true,stability:true})
      const speed=18,offset=side*(road.width+(side>0?road.apronEdge??1.63:1.63)+1.37)
      Object.assign(sim,{index,totalIndex:index,progress:station,side:offset,yaw:road.yaw,speed,throttle:1,gear:3,
        x:road.x+road.rx*offset,z:road.z+road.rz*offset})
      Object.assign(sim.road,road)
      contactPatch(sim,1/120,road,30000,0,0,road.grade)
      assert(sim.wheels.every(wheel=>wheel.gravelShare===1))
      assert(sim.surfaceGrip>0.5&&sim.surfaceGrip<0.75)
      const rival=sim.rivals[0]
      sim.rivals.length=1
      sim.traffic=[rival,sim.player]
      sim.clock=1
      sim.speed=0
      sim.progress=0
      Object.assign(rival,{distance:station,speed,side:offset,sideSpeed:0})
      sim.updateOpponents(1/120)
      for(const wheel of rival.wheels){
        assert.equal(wheel.gravelShare,1)
        const expected=wheel.gravelGrip*runtime.exports.groundGrip(sim,wheel,speed)*wheel.load*sim.car.grip
        assert(Math.abs(wheel.capacity-expected)<0.01)
      }
    }
  }
}
console.log('32 wet and dry rally gravel loads matched at Laguna Seca T8, T8A, T11 and Nordschleife Aremberg')
for(const [id,front,rear] of [[40,370,330],[41,368,310],[42,310,290],[43,355,313]]){
  const temperatures=[]
  for(const frequency of [60,120,240]){
    const sim=new Drive(path,cars[id],{wet:false,stability:true})
    assert.deepEqual(sim.setup.brakes.discs,[front,rear])
    const dt=1/frequency
    sim.speed=33
    if(sim.energy)sim.energy.soc=1
    for(let frame=0;frame<frequency*3;frame++)contactPatch(sim,dt,point(0),0,0.8)
    const [frontLeft,frontRight,rearLeft,rearRight]=sim.wheels
    assert(frontLeft.brakeTemp>80&&rearLeft.brakeTemp>80)
    assert(frontLeft.brakeTemp===frontRight.brakeTemp&&rearLeft.brakeTemp===rearRight.brakeTemp)
    temperatures.push([frontLeft.brakeTemp,rearLeft.brakeTemp])
  }
  for(const axle of [0,1])assert(Math.abs(temperatures[0][axle]-temperatures[2][axle])<0.4)
  console.log(`${cars[id].name} ${front}/${rear} mm brake discs at 33 m/s, 3 s front and rear temperatures ${temperatures[1].map(value=>value.toFixed(1)).join('/')} C`)
}
if(process.argv.includes('--rally-diff'))process.exit()

function sprint(car){
  const sim=new Drive(path,car,{stability:true})
  let rollout=0,quarter=0,hundred=0,threeHundred=0
  for(let frame=0;frame<120*40;frame++){
    const speed=sim.speed*3.6,distance=sim.progress
    sim.tick(1/120,full)
    const crossing=(threshold,start,end)=>(frame+(threshold-start)/(end-start))/120
    if(!rollout&&sim.progress>=0.3048)rollout=crossing(0.3048,distance,sim.progress)
    if(!quarter&&sim.progress>=402)quarter=crossing(402,distance,sim.progress)
    if(!hundred&&sim.speed*3.6>=100)hundred=crossing(100,speed,sim.speed*3.6)
    if(!threeHundred&&sim.speed*3.6>=300)threeHundred=crossing(300,speed,sim.speed*3.6)
    if(quarter&&(threeHundred||car.limit<=300))break
  }
  console.log(`${car.name} rollout ${rollout.toFixed(3)} s | 0-100 static ${hundred.toFixed(3)} s, after one foot ${(hundred-rollout).toFixed(3)} s | 402 m static ${quarter.toFixed(3)} s${threeHundred?' | 0-300 after one foot '+(threeHundred-rollout).toFixed(3)+' s':''}`)
}
sprint(cars[32]);sprint(cars[51]);sprint(cars[47])
for(const frequency of [60,120,240]){
  const dt=1/frequency
  const sim=new Drive(path,cars[51],{race:true})
  const rival=sim.rivals[0]
  assert(Math.abs(sim.setup.trackFront-65.6*0.0254)<1e-9)
  assert(Math.abs(sim.setup.trackRear-65.8*0.0254)<1e-9)
  assert(sim.wheels.every(wheel=>wheel.tyreWidth===0.275&&Math.abs(wheel.radius-0.36295)<1e-9))
  assert(Math.abs((sim.car.turnRadius*2+sim.wheels[0].tyreWidth)/0.3048-40.7)<1e-9)
  const motorTest=new Drive(path,cars[51],{race:true})
  const boostSpeed=260/3.6*0.322,torqueForce=478000*0.956/boostSpeed/770
  for(const driver of [motorTest,motorTest.rivals[0]])for(const boost of [true,false]){
    const power=boost?478000:448000,torque=boost?770:740
    for(const speed of [0,10,22,22.9,23.3,32,56])for(const temperature of [32,61])for(const soc of [0.8,0.05]){
      Object.assign(driver.energy,{attack:boost?9:0,cooldown:12,soc,temperature})
      driver.speed=speed
      const output=powertrain(driver,dt,1,false)
      const expected=Math.min(torque*torqueForce,power*0.956/speed)*driver.energy.derate
      assert(Math.abs(output-expected)<1e-6)
    }
  }
  for(const lifted of [true,false]){
    const test=new Drive(path,cars[51],{race:true}),opponent=test.rivals[0]
    test.rivals.length=1;test.traffic=[opponent,test.player];test.clock=1;test.limits.fill(0)
    Object.assign(opponent,{distance:90,speed:25,side:0,target:0,plan:5})
    if(lifted)for(const wheel of opponent.wheels)if(!wheel.front)wheel.bump=0.14
    test.updateOpponents(dt)
    assert.equal(opponent.wheels.some(wheel=>wheel.abs),lifted)
    const regen=opponent.wheels.reduce((total,wheel)=>total+wheel.recoveryForce,0)/(opponent.car.mass*9.81)
    assert(lifted?regen>0&&regen<=0.2+1e-8:regen>0.2&&regen<=0.6+1e-8)
    test.limits.fill(120)
    test.updateOpponents(dt)
    assert(opponent.wheels.every(wheel=>!wheel.abs))
  }
  sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
  sim.limits.fill(120)
  Object.assign(rival,{side:0,target:0,plan:25})
  sim.speed=46
  for(let frame=0;frame<=20*frequency;frame++){
    rival.distance=200;rival.speed=sim.speed
    powertrain(sim,dt,1,false)
    sim.updateOpponents(dt)
    sim.clock+=dt
    assert.equal(rival.throttle,1)
    const boost=frame<10*frequency||frame===20*frequency
    for(const driver of [sim,rival]){
      assert(Math.abs(driver.energy.motorBudget-(boost?478000:448000))<1e-6)
      assert.equal(driver.energy.frontShare,boost?175/478:166/448)
      assert.equal(driver.energy.attack>0,boost)
    }
  }
  const nevera=new Drive(path,cars[32],{stability:true})
  nevera.speed=65
  nevera.tick(dt,braking)
  const mechanical=nevera.wheels.reduce((sum,wheel)=>sum+wheel.recoveryForce*wheel.signedSpeed,0)
  assert(Math.abs(mechanical-300000)<1e-5)
  assert(Math.abs(nevera.energy.regenKW-243)<1e-6)
  for(const abs of [false,true])for(const direction of [-1,1])for(const charge of [0.5,1]){
    const blend=new Drive(path,cars[51],{})
    blend.speed=direction*18
    blend.energy.soc=charge
    for(const [index,wheel] of blend.wheels.entries()){
      const speed=[22,26,7,9][index]
      const power=speed*7200
      Object.assign(wheel,{signedSpeed:direction*speed,brakeHeat:power,recoverable:power,abs:abs&&index===0,shaftPower:0,shaftForce:0})
    }
    runtime.exports.accountPower(blend,dt)
    const recovered=blend.wheels.reduce((sum,wheel)=>sum+wheel.recoveryForce*wheel.signedSpeed,0)
    const force=blend.wheels.reduce((sum,wheel)=>sum+Math.abs(wheel.recoveryForce),0)
    const target=charge===1?0:(abs?0.2:0.6)*blend.car.mass*9.81
    assert(Math.abs(force-target)<1e-6)
    assert(Math.abs(recovered*0.81-blend.energy.regenKW*1000)<1e-6)
    for(const wheel of blend.wheels)assert(Math.abs(wheel.brakeHeat+wheel.recoveryForce*wheel.signedSpeed-7200*Math.abs(wheel.signedSpeed))<1e-6)
  }
  for(const car of cars.filter(car=>!car.cyl)){
    const test=new Drive(path,car,{race:true})
    const opponent=test.rivals[0]
    test.rivals.length=1;test.traffic=[opponent,test.player];test.clock=1
    test.limits.fill(135)
    Object.assign(opponent,{side:0,target:0,plan:25})
    test.speed=67
    let last=Infinity
    for(const charge of [0.8,0.1,0.02,0.01,0.001,0]){
      test.energy.soc=opponent.energy.soc=charge
      opponent.distance=200;opponent.speed=test.speed
      powertrain(test,dt,1,false)
      test.updateOpponents(dt)
      assert.equal(opponent.throttle,1)
      const budget=test.energy.motorBudget
      assert.equal(opponent.energy.motorBudget,budget)
      assert(budget<last&&budget>=0)
      if(!charge)assert.equal(budget,0)
      if(charge===0.8&&[32,47,49,50].includes(car.id))assert(Math.abs(budget/test.energy.peak-({32:0.772,47:0.760,49:0.954,50:0.675})[car.id])<1e-10)
      last=budget
    }
  }
  const ep9=new Drive(path,cars[50],{race:true,stability:true})
  assert.equal(ep9.energy.capacity,54*3.6e6)
  assert.equal(ep9.energy.peak,1000000)
  assert.equal(ep9.energy.motors,4)
  assert(ep9.wheels.every(wheel=>wheel.tyreWidth===0.32&&wheel.radius===0.3525))
  ep9.speed=24
  for(let frame=0;frame<frequency;frame++){
    const force=powertrain(ep9,dt,1,false)
    assert(Math.abs(force*0.3525-6334)<1e-6)
  }
  assert(Math.abs(ep9.rev*ep9.car.rpm-24*4.283*30/(Math.PI*0.3525))<1e-5)
  ep9.speed=313/3.6
  contactPatch(ep9,dt,point(0),0,1)
  assert(Math.abs(ep9.downforce-24019)<1e-6)
  const sprintTest=new Drive(path,ep9.car,{stability:true})
  while(sprintTest.speed<200/3.6&&sprintTest.clock<12)sprintTest.tick(dt,full)
  assert(Math.abs(sprintTest.clock-7.1)<0.16)
  console.log(`EP9 ${frequency} Hz | 0–200 km/h ${sprintTest.clock.toFixed(3)} s | maximum trim load ${ep9.downforce.toFixed(0)} N`)
}
console.log('IONIQ 5 N 740/770 Nm, 10 s boost / 10 s rest, rival ABS recovery, Nevera 300 kW wheel recovery and EV power limits passed at 60/120/240 Hz')
for(const level of [0.42,1]){
  const sim=new Drive(path,cars[51],{stability:true})
  sim.speed=21
  sim.tick(1/120,{...braking,brake:level})
  const limit=sim.abs?0.2:0.6
  const regen=sim.wheels.reduce((sum,wheel)=>sum+wheel.recoveryForce,0)/(sim.car.mass*9.81)
  assert.equal(sim.abs,level===1)
  assert(regen>0&&regen<=limit+1e-8)
  console.log(`IONIQ 5 N recovery ${regen.toFixed(3)} g, ABS ${sim.abs}`)
}
if(process.argv.includes('--ev-limits'))process.exit()
if(process.argv.includes('--fleet')){
  for(const car of cars){
    const sim=new Drive(path,car,{stability:true})
    const dt=1/120
    let launch=0,peak=0
    for(let frame=0;frame<120*100;frame++){
      sim.tick(dt,full)
      const speed=sim.speed*3.6
      if(speed>=100&&!launch)launch=dt*(frame+1)
      peak=Math.max(peak,speed)
    }
    assert(launch&&Number.isFinite(peak)&&sim.valid,car.name+' invalid runway test')
    assert(peak/car.limit>0.956&&peak/car.limit<1.005,`${car.name} outside estimated top speed envelope at ${peak.toFixed(1)} km/h`)
    console.log(`${car.id} ${car.name} ${launch.toFixed(2)}s ${peak.toFixed(1)}/${car.limit} km/h ${Math.round(peak*100/car.limit)}%`)
  }
  process.exit()
}
const tolerance=[0.07,0.06,0.09,0.025]
const transmissions=new Set()
for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  const {gearbox,gears}=sim.setup
  if(sim.setup.torque){
    const curve=sim.setup.torque
    assert(curve.every(([rpm,torque],index)=>torque>0&&(!index||rpm>curve[index-1][0])))
    assert.equal(curve.at(-1)[0],car.rpm)
    const engine=Math.max(...curve.map(([rpm,torque])=>rpm*torque*Math.PI/30))
    const road=sim.energy?.road
    if(road){
      assert(Math.abs(engine-road.enginePeak)<100)
      assert(engine<car.hp*735.5&&car.hp*735.5<=engine+sim.energy.peak+100)
    }
    if(sim.energy?.enginePeak){
      assert(Math.abs(engine-sim.energy.enginePeak)<100)
      assert(Math.abs((engine+sim.energy.peak)/735.5-car.hp)<1)
    }else if(sim.energy?.raceLimit){
      assert(car.id===6?Math.abs(engine-500000)<100:engine>515000&&engine<521000,`${car.name} engine-only torque curve outside nominal power`)
      assert(Math.abs(sim.energy.raceLimit-car.hp*735.5)<200,`${car.name} combined race power outside nominal power`)
    }else if(!road||road.shared){
      const peak=(engine+(road?sim.energy.peak:0))/735.5
      assert(Math.abs(peak/car.hp-1)<0.025,`${car.name} peak torque curve outside nominal power ${peak}`)
    }
  }
  transmissions.add(gearbox)
  assert(gears.every((ratio,index)=>index===0?ratio>0:ratio>gears[index-1]))
  const expected=gears.filter((ratio,index)=>!index||gears[index-1]*0.973<1).length
  for(const direction of [1,-1]){
    for(let frame=0;frame<=1200;frame++){
      sim.speed=(direction===1?frame/1200:1-frame/1200)*car.limit/3.6
      const gear=sim.gear,force=powertrain(sim,1/120,direction===1?1:0,false)
      assert(Number.isFinite(force)&&sim.rev>=0&&sim.rev<=1&&sim.gear>=1&&sim.gear<=gears.length)
      assert((sim.gear-gear)*direction>=0,car.name+' gear hunting')
    }
    if(direction===1)assert.equal(sim.gear,expected,car.name+' unexpected top gear')
    else assert.equal(sim.gear,1,car.name+' did not return to first')
  }
}
console.log(`${cars.length} cars, ${transmissions.size} gearbox profiles passed rising and falling speed ramps`)
for(const id of [6,8,9,10]){
  const sim=new Drive(path,cars[id],{stability:true})
  const [threshold]=sim.setup.prototypeAxle
  const force=[]
  for(const offset of [-1,6,12]){
    sim.speed=(threshold+offset)/3.6
    contactPatch(sim,1/120,point(0),5500,0,false)
    force.push(sim.wheels[0].forceLong+sim.wheels[1].forceLong)
  }
  assert(force[0]<0&&force[1]>0&&force[2]>force[1],sim.car.name+' invalid front axle engagement')
}
function turboTest(id,frequency){
  const sim=new Drive(path,cars[id],{stability:true})
  sim.speed=sim.setup.gears[0]*sim.car.limit*0.73/3.6
  sim.rev=0.73
  const dt=1/frequency
  let early=0
  for(let frame=0;frame<frequency*3;frame++){
    powertrain(sim,dt,1,false)
    if(frame+1===frequency/5)early=sim.boost
  }
  if(sim.setup.turbo)assert(sim.boost>0.99&&sim.boost>early&&early>0)
  else assert.equal(sim.boost,0)
  for(let frame=0;frame<frequency;frame++)powertrain(sim,dt,0,false)
  const off=sim.boost
  if(sim.setup.turbo){
    sim.speed=-2
    for(let frame=0;frame<frequency*2;frame++){
      const reverse=powertrain(sim,dt,0.15,true)
      assert(Math.abs(reverse+sim.car.mass*4.2*0.15)<1e-8)
    }
    assert(sim.boost<off&&sim.boost<0.13)
    sim.speed=0
    const low=sim.boost
    for(let frame=0;frame<frequency;frame++)powertrain(sim,dt,1,false)
    assert(sim.boost>low)
  }
  sim.reset();assert.equal(sim.boost,0)
  return [early,off]
}
for(const car of cars){
  const standard=turboTest(car.id,120),fine=turboTest(car.id,240)
  assert(standard.every((value,index)=>Math.abs(value-fine[index])<0.001))
}
assert(turboTest(3,120)[0]<turboTest(1,120)[0])
assert(turboTest(40,120)[1]>turboTest(42,120)[1])
console.log(`${cars.length} cars passed throttle response, turbo retention and reverse pressure decay at 120/240 Hz`)
function laneChange(car,steer,frequency,wet){
  const sim=new Drive(path,car,{stability:true,wet})
  sim.speed=25;sim.started=true
  let peak=0,roll=0
  for(let frame=0;frame<frequency*3;frame++){
    const input=frame<frequency?steer*Math.sin(Math.PI*2*frame/frequency):0
    sim.tick(1/frequency,{throttle:0,steer:input,brake:0})
    peak=Math.max(peak,Math.abs(sim.yawRate))
    roll=Math.max(roll,Math.abs(sim.roll))
  }
  assert(sim.valid&&sim.slip<0.05&&Math.abs(sim.yawRate)<0.04&&Math.abs(sim.lat)<0.3,car.name+' unstable lane change')
  const minRoll=0.026*car.mass/sim.setup.rate
  const minYaw=0.06*car.grip*(wet?0.732:1)
  assert(sim.x*steer>0&&roll>minRoll&&roll<0.16&&peak>minYaw,`${car.name} poor steering response ${[sim.x,roll,peak]}`)
  return {peak,roll,side:sim.x}
}
for(const car of cars)for(const wet of [true,false]){
  const right=laneChange(car,0.23,120,wet),left=laneChange(car,-0.23,120,wet),fine=laneChange(car,0.23,240,wet)
  assert(Math.abs(right.side+left.side)<0.03,car.name+' asymmetric lane change')
  assert(Math.abs(right.peak/fine.peak-1)<0.052&&Math.abs(right.side/fine.side-1)<0.12,car.name+' steering frequency response')
}
console.log(`${cars.length} cars passed left/right wet and dry lane changes at 120/240 Hz`)
for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  let previous=1
  for(const speed of [0,15,30,55,70]){
    sim.reset();sim.speed=speed;sim.started=true
    for(let frame=0;frame<36;frame++)sim.tick(1/120,{steer:0.12,brake:0,throttle:0})
    const peak=sim.steer
    assert(peak>0&&peak<previous,car.name+' steering lock progression')
    for(let frame=0;frame<36;frame++)sim.tick(1/120,{steer:0,brake:0,throttle:0})
    assert(sim.steer>=0&&sim.steer<peak*0.03,car.name+' steering return')
    previous=peak
  }
}
console.log(`${cars.length} cars passed 12% steering steps and speed-sensitive self-centring`)
for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  sim.started=true
  for(let frame=0;frame<120;frame++)sim.tick(1/120,{throttle:0,brake:0,steer:1})
  assert.equal(sim.speed,0);assert.equal(sim.yawRate,0)
  assert(sim.wheels[1].steer>sim.wheels[0].steer&&sim.wheels[0].steer>0)
  for(let frame=0;frame<48;frame++)sim.tick(1/120,braking)
  assert.equal(sim.speed,0,car.name+' reverse detent')
  for(let frame=0;frame<150;frame++)sim.tick(1/120,{...braking,steer:0.37})
  const rearAxle=sim.x+sim.wheels[2].arm*Math.sin(sim.yaw)
  assert(sim.speed<-2&&sim.yaw<0&&sim.progress<0&&rearAxle>0,`${car.name} reverse turn ${[sim.speed,sim.yaw,sim.progress,rearAxle]}`)
  for(let frame=0;frame<180;frame++)sim.tick(1/120,full)
  assert(sim.speed>1&&sim.valid&&sim.impact===0,`${car.name} failed reverse to drive ${sim.speed}`)
}
console.log(`${cars.length} cars passed stationary steering, Ackermann, reverse detent and return to forward drive`)
for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  const weight=car.mass*9.81
  const [leftFront,rightFront,leftRear,rightRear]=sim.wheels
  for(const wheel of sim.wheels){
    const axle=car.wheels?.[wheel.front?0:1]
    const expected=car.width-wheel.tyreWidth-(car.type==='F'?0:0.062)
    assert(Math.abs(Math.abs(wheel.offset)*2-(axle?.[0]??expected))<1e-6)
    if(axle)assert(wheel.tyreWidth===axle[1]&&wheel.radius===axle[2])
    if(car.wheelRadius)assert.equal(wheel.radius,car.wheelRadius)
  }
  assert(Math.abs(sim.wheels.reduce((total,wheel)=>total+wheel.staticLoad,0)-weight)<1e-6)
  for(const acceleration of [0,6,-7]){
    sim.longTransfer=acceleration
    contactPatch(sim,1/120,point(0),0,0,false)
    const front=leftFront.load+rightFront.load,rear=leftRear.load+rightRear.load
    assert(Math.abs(front+rear-weight)<1e-6)
    assert(Math.abs(front-weight*sim.setup.frontShare+car.mass*acceleration*sim.setup.cg/car.base)<1e-5)
  }
}
console.log(`${cars.length} cars passed static axle balance and longitudinal load transfer`)
for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  for(let frame=0;frame<360;frame++)sim.tick(1/120,full)
  for(let frame=0;frame<15;frame++)sim.tick(1/120,braking)
  const clock=sim.clock,time=sim.time,soc=sim.energy?.soc
  const stored=sim.wheels.map(wheel=>[wheel.temperature,wheel.brakeTemp,wheel.wear])
  sim.reset()
  assert.equal(sim.clock,clock);assert.equal(sim.time,time);assert.equal(sim.energy?.soc,soc)
  assert(!sim.valid&&!sim.abs&&!sim.tc&&!sim.speed&&!sim.throttle&&!sim.brake&&!sim.impact)
  for(const wheel of sim.wheels){
    for(const field of ['shaftPower','shaftForce','recoveryForce','brakeHeat','tyreHeat','rollingSpeed','signedSpeed','recoverable'])assert.equal(wheel[field],0)
  }
  assert.deepEqual(sim.wheels.map(wheel=>[wheel.temperature,wheel.brakeTemp,wheel.wear]),stored)
}
console.log(`${cars.length} cars passed mid-braking reset, telemetry cleared and session state preserved`)
for(const orientation of [-1,1]){
  const grade=orientation*0.086
  const terrain={...path,get:index=>({...point(index),grade})}
  const sim=new Drive(terrain,cars[33],{stability:true})
  const idle={throttle:0,brake:0,steer:0}
  for(let frame=0;frame<36;frame++)sim.tick(1/120,braking)
  for(let frame=0;frame<120;frame++)sim.tick(1/120,idle)
  assert.equal(sim.speed,0)
  for(let frame=0;frame<180;frame++)sim.tick(1/120,idle)
  assert(sim.speed*orientation<-0.36)
  const curve={...path,get:index=>({...point(index),grade:orientation*index*step*0.0012})}
  const crest=new Drive(curve,cars[33],{stability:true})
  crest.speed=40
  contactPatch(crest,1/120,point(0),0,0,false)
  const normal=crest.wheels.reduce((total,wheel)=>total+wheel.load,0)
  assert(Math.abs(normal-crest.downforce-crest.car.mass*(9.81+orientation*1.92))<1e-5)
}
console.log('Uphill and downhill roll, brake hold, crest and dip loads passed')
function standingWater(speed,wear,wet,lap=0){
  const sim=new Drive(path,cars[33],{wet,stability:true})
  sim.speed=speed
  const wheel=sim.wheels[0]
  wheel.wear=wheel.innerWear=wheel.outerWear=wear
  let deepest=0,loss=0
  for(let distance=0;distance<1100;distance++){
    sim.progress=distance+runway.length*lap
    contactPatch(sim,1/120,point(0),0,0,false)
    deepest=Math.max(deepest,wheel.water)
    loss=Math.max(loss,wheel.hydro)
  }
  return {deepest,loss}
}
const dryRun=standingWater(62,1,false),slow=standingWater(11,1,true),fast=standingWater(45,0,true),bald=standingWater(45,1,true),repeat=standingWater(45,0,true,1)
assert(dryRun.deepest===0&&dryRun.loss===0&&slow.loss===0&&slow.deepest>2)
assert(fast.loss>0&&fast.loss<bald.loss&&Math.abs(repeat.loss-fast.loss)<1e-8)
console.log(`Wet grip | ${fast.deepest.toFixed(2)} mm peak simulated water film, ${Math.round(fast.loss*100)}% fresh vs ${Math.round(bald.loss*100)}% worn peak hydro loss at 162 km/h`)
for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  sim.speed=car.id===25?90:62;sim.throttle=1
  for(let frame=0;frame<120;frame++)contactPatch(sim,1/120,point(0),0,0,false)
  assert.equal(sim.trim,sim.setup.active?1:0)
  const downforce=sim.wheels[2].load
  for(let frame=0;frame<15;frame++)contactPatch(sim,1/120,point(0),0,0.001,false)
  assert.equal(sim.trim,0)
  if(sim.setup.active)assert(sim.wheels[2].load>downforce)
}
for(const wet of [false,true]){
  const pristine=new Drive(path,cars[33],{wet,stability:true})
  const sample={...path,rubber:(index,across,rain)=>index===0&&across>0?(rain?0.93:1.03):1}
  const rubbered=new Drive(sample,cars[33],{wet,stability:true})
  for(const sim of [pristine,rubbered])contactPatch(sim,1/120,point(0),0,0,false)
  for(let index=0;index<4;index++){
    const expected=index%2===0?1:wet?0.93:1.03
    assert(Math.abs(rubbered.wheels[index].capacity/pristine.wheels[index].capacity-expected)<1e-8)
  }
}
const monza=route(tracks.find(track=>track.id==='IT'))
const running=runningSurface(monza)
monza.rubber=running.rubber
function stopOnRubber(wet){
  const sim=new Drive(monza,cars[33],{wet,stability:true})
  sim.speed=100/3.6
  for(let frame=0;frame<1200&&sim.speed>0;frame++)sim.tick(1/120,braking)
  assert.equal(sim.speed,0)
  return sim.progress
}
const cleanDry=stopOnRubber(false),cleanWet=stopOnRubber(true)
const trailDriver=new Drive(monza,cars[33],{wet:false,stability:true})
Object.assign(trailDriver,{started:true,speed:31,slip:0.62,brake:0.86})
for(let lap=0;lap<15;lap++)for(let index=0;index<24;index++){
  trailDriver.index=index;running.deposit(trailDriver)
}
const usedDry=stopOnRubber(false),usedWet=stopOnRubber(true)
assert(usedDry<cleanDry&&usedWet>cleanWet)
assert(running.flush()&&!running.flush())
trailDriver.settings.wet=true;trailDriver.index=24;running.deposit(trailDriver)
assert(!running.flush())
console.log(`Monza 100-0 km/h with additional rubber, dry ${cleanDry.toFixed(2)} to ${usedDry.toFixed(2)} m, wet ${cleanWet.toFixed(2)} to ${usedWet.toFixed(2)} m`)
for(const [speed,reference] of [[200,409],[285,860]]){
  const sim=new Drive(path,cars[33],{stability:true})
  sim.speed=speed/3.6;sim.throttle=1;sim.drsRequest=false
  const hold=(brake,frames=120)=>{
    for(let frame=0;frame<frames;frame++)contactPatch(sim,1/120,point(0),0,brake,false)
  }
  hold(0)
  const standard=sim.downforce/9.81,drag=sim.accel
  assert(sim.drsReady&&sim.trim===0&&Math.abs(standard-reference)<0.001)
  sim.drsRequest=true;hold(0)
  const flat=sim.downforce/9.81
  assert(sim.trim===1&&flat<standard&&sim.accel>drag)
  hold(1,15)
  assert(sim.airbrake===1&&sim.trim===0&&!sim.drsReady&&Math.abs(sim.downforce/9.81-reference)<0.001)
  hold(0.22,30);assert(!sim.airbrake&&!sim.trim)
  sim.settings.wet=true;hold(0);assert(!sim.trim&&!sim.drsReady)
  sim.settings.wet=false;sim.steer=0.06;hold(0);assert(!sim.trim&&!sim.drsReady)
  sim.steer=0;sim.lateral=0;sim.yawRate=0;sim.speed=21;hold(0);assert(!sim.trim&&!sim.drsReady)
  console.log(`GT3 RS ${speed} km/h | normal ${standard.toFixed(3)} kgf, DRS ${flat.toFixed(3)} kgf | airbrake and lockouts passed`)
}
function wakeTest(gap,side,position=0){
  const sim=new Drive(path,cars[1],{stability:true,race:true})
  sim.speed=62;sim.clock=1;sim.progress=position
  const leader=sim.rivals[0]
  for(let frame=0;frame<120;frame++){
    Object.assign(leader,{distance:(position+gap)%runway.length,speed:62,side,heading:0})
    for(let index=1;index<5;index++)Object.assign(sim.rivals[index],{distance:300+index*50,speed:45,side:0})
    sim.updateOpponents(1/120)
  }
  contactPatch(sim,1/120,point(0),0,0,false)
  const draft=sim.draft,front=sim.wheels[0].load,accel=sim.accel
  sim.reset();assert.equal(sim.draft,0)
  return {draft,front,accel}
}
const aligned=wakeTest(12,0),beside=wakeTest(12,3.7),far=wakeTest(75,0),behind=wakeTest(-12,0),wrapped=wakeTest(12,0,runway.length-6)
assert(aligned.draft>far.draft&&far.draft>0&&beside.draft===0&&behind.draft===0)
assert(aligned.front<beside.front&&aligned.accel>beside.accel)
assert.equal(wrapped.draft,aligned.draft)
console.log(`RB19 slipstream at 62 m/s and 12 m centre gap | drag relief ${(aligned.accel-beside.accel).toFixed(2)} m/s², front load loss ${(2*(beside.front-aligned.front)).toFixed(0)} N`)
function brakeTest(id,temp){
  const sim=new Drive(path,cars[id],{stability:true})
  sim.speed=100/3.6
  for(const wheel of sim.wheels)wheel.brakeTemp=temp
  for(let frame=0;frame<1200&&sim.speed>0;frame++)sim.tick(1/120,braking)
  assert.equal(sim.speed,0)
  const distance=sim.progress
  const hot=sim.wheels[0].brakeTemp
  for(let frame=0;frame<120*65;frame++)contactPatch(sim,1/120,point(0),0,0,false)
  assert(sim.wheels[0].brakeTemp<hot)
  return distance
}
for(const id of [1,12,16,33,44,55]){
  const baseline=id===1?400:80
  const fresh=brakeTest(id,baseline),warm=brakeTest(id,630),hot=brakeTest(id,1120)
  if(id===1){
    const cold=brakeTest(id,80),fullFade=brakeTest(id,1190)
    assert(cold>fresh&&hot>cold&&fullFade>hot&&fullFade>fresh*1.1,'RB19 brake temperature response')
    console.log(`RB19 100-0 braking at 80/1190 C: ${cold.toFixed(2)}/${fullFade.toFixed(2)} m`)
  }else{
    assert(hot>fresh*1.1&&hot>warm,`${cars[id].name} brake fade missing`)
  }
  if(id===1||id===33)assert(Math.abs(warm/fresh-1)<0.01)
  if(id===12||id===55)assert(warm>fresh*1.15)
  console.log(`${cars[id].name} 100-0 braking at ${baseline}/630/1120 C: ${[fresh,warm,hot].map(value=>value.toFixed(2)).join('/')} m`)
}
for(const car of cars.filter(car=>!car.cyl)){
  const create=()=>new Drive(path,car,{stability:true})
  const sim=create(),fullCharge=create(),hot=create(),low=create()
  const {energy}=sim
  assert.equal(energy.type,'EV')
  assert.equal(energy.motorTorque.length,energy.motors)
  const start=energy.soc,dt=1/120
  let consumed=0,regenerated=0
  hot.energy.temperature=68;low.energy.soc=0.02
  for(let frame=0;frame<720;frame++){
    for(const run of [sim,hot,low])run.tick(dt,full)
    consumed+=energy.driveKW*1000*dt
    assert(energy.driveKW>=0&&energy.driveKW*1000<=energy.dischargeLimit+1e-6&&energy.regenKW===0,`${car.name} drive ${energy.driveKW*1000} W, cap ${energy.dischargeLimit} W, regen ${energy.regenKW} kW`)
  }
  assert(energy.temperature>32&&energy.soc<start&&hot.speed<sim.speed&&low.speed<sim.speed)
  assert(energy.motorTorque.every(value=>value>0)&&Math.abs(consumed-(start-energy.soc)*energy.capacity)<0.001)
  fullCharge.energy.soc=1;fullCharge.speed=sim.speed
  for(const wheel of fullCharge.wheels)wheel.temperature=sim.wheels[0].temperature
  for(let frame=0;frame<120&&sim.speed>0;frame++){
    for(const run of [sim,fullCharge])run.tick(dt,braking)
    regenerated+=energy.regenKW*1000*dt
    assert(energy.regenKW*1000<=energy.recovery+1e-6&&fullCharge.energy.regenKW===0)
    assert(energy.driveKW===0&&Math.abs(sim.speed-fullCharge.speed)<0.35)
  }
  assert(regenerated>0&&regenerated<consumed&&fullCharge.wheels[0].brakeTemp>sim.wheels[0].brakeTemp)
  assert(Math.abs(consumed-regenerated-(start-energy.soc)*energy.capacity)<0.001)
  const charge=energy.soc,temp=energy.temperature
  sim.reset();assert.equal(energy.temperature,temp);assert.equal(energy.soc,charge)
  assert(energy.motorTorque.every(value=>value===0)&&!energy.regenKW&&!energy.driveKW)
  sim.speed=24;sim.tick(dt,{...full,throttle:0})
  assert(energy.regenKW>0&&sim.accel<0&&energy.soc>charge)
  if(energy.motors>=3){
    sim.steer=0.12;sim.tick(dt,{...full,throttle:0.38,steer:0.65})
    assert(energy.motorTorque.at(-2)>energy.motorTorque.at(-1))
  }
  sim.reset()
  for(let frame=0;frame<160;frame++)sim.tick(dt,braking)
  assert(sim.speed<0&&energy.driveKW>0&&energy.regenKW===0)
  assert(sim.wheels.every(wheel=>wheel.spin>0&&wheel.shaftPower>Math.abs(wheel.shaftForce*wheel.rollingSpeed)))
  for(const speed of [0.35,4,12,25,50,86]){
    const brakeSim=create()
    brakeSim.speed=speed;brakeSim.tick(dt,braking)
    const pack=brakeSim.energy
    let wheelPower=0
    for(const wheel of brakeSim.wheels){
      const share=wheel.front?pack.frontShare:1-pack.frontShare
      const limit=pack.peak*share*0.5/pack.baseSpeed
      assert(Math.abs(wheel.recoveryForce)<=limit+1e-5&&wheel.brakeHeat>=0)
      wheelPower+=wheel.recoveryForce*wheel.signedSpeed
    }
    assert(Math.abs(wheelPower*0.81-pack.regenKW*1000)<1e-5)
    if(speed<=1.1)assert.equal(pack.regenKW,0)
  }
  console.log(`${car.name} ${energy.motors} motors | 6 s launch ${(consumed/1e6).toFixed(3)} MJ | 1 s recovery ${(regenerated/1e6).toFixed(3)} MJ | charge, temperature, reverse and restart passed`)
}
const ultra=new Drive(path,cars[47],{stability:true})
ultra.speed=350/3.6
contactPatch(ultra,1/120,point(0),0,1,false)
assert(Math.abs(ultra.downforce/9.81-285)<1e-6)
assert.equal(ultra.energy.dischargeLimit,1330000)
assert.equal(ultra.energy.motors,3)
assert(Math.abs(ultra.energy.peak*(1-ultra.energy.frontShare)*0.5-425000)<1e-6)
console.log(`SU7 Ultra | 350 km/h high downforce ${ultra.downforce/9.81} kgf, ${ultra.energy.dischargeLimit/1000} kW discharge cap`)
measure(cars[47]);measure(cars[47],true);measure(cars[47],false,240)
measure(cars[48]);measure(cars[48],false,240)
const taycan=new Drive(path,cars[48],{stability:true})
taycan.tick(1/120,full);assert.equal(taycan.energy.launch,7)
for(let frame=0;frame<120*8;frame++)taycan.tick(1/120,full)
assert(!taycan.energy.launch&&!taycan.energy.attack&&taycan.energy.cooldown>0)
for(let frame=0;frame<120*10;frame++)taycan.tick(1/120,full)
assert(taycan.energy.attack>8&&taycan.energy.attack<10)
for(let frame=0;frame<120*10;frame++)taycan.tick(1/120,full)
assert(!taycan.energy.attack&&taycan.energy.cooldown>0)
for(const id of [1,2,4]){
  const car=cars[id],sim=new Drive(path,car,{stability:true})
  const {energy}=sim,dt=1/120,initial=energy.soc*energy.capacity
  assert.equal(energy.type,'ERS')
  let peak=0
  for(let frame=0;frame<120*125;frame++){
    const demand=frame%1200<780?full:braking
    sim.tick(dt,demand)
    peak=Math.max(peak,energy.driveKW)
    assert(energy.driveKW>=0&&energy.driveKW<=120/0.93+1e-6&&energy.regenKW<=120+1e-6)
    assert(energy.lapUsed<=4e6+1e-6&&energy.lapRecovered<=2e6+1e-6)
    assert(Math.abs(initial+energy.lapRecovered-energy.lapUsed-energy.soc*energy.capacity)<0.001)
    if(sim.speed<=0&&demand===braking)sim.reverseTime=0
  }
  assert(peak>80&&energy.lapUsed>3.99e6&&energy.lapRecovered>1.99e6)
  sim.reset();assert(energy.lapUsed>3.99e6&&energy.lapRecovered>1.99e6)
  const charge=energy.soc
  sim.z=-runway.length+0.01;sim.index=count-1;sim.totalIndex=count-1;sim.speed=42
  sim.tick(dt,full)
  assert.equal(sim.lap,2);assert.equal(energy.soc,charge)
  assert(energy.lapUsed===0&&energy.lapRecovered===0)
  for(let frame=0;frame<120;frame++)sim.tick(dt,full)
  assert(energy.driveKW>0&&energy.soc<charge)
  console.log(`${car.name} ERS battery peak ${peak.toFixed(1)} kW | 4 MJ deployment, 2 MJ recovery, lap rollover and accounting passed`)
}
for(const id of [3,5])assert.equal(new Drive(path,cars[id],{}).energy,null)
for(const {id,reference} of targets){
  const car=cars[id],dry=measure(car),wet=measure(car,true),fine=measure(car,false,240)
  assert(wet[0]>dry[0]&&wet[2]>dry[2],car.name+' invalid wet traction')
  assert(fine.every((value,index)=>Math.abs(value/dry[index]-1)<0.012),car.name+' timestep sensitivity')
  if(!dry.every((value,index)=>Math.abs(value/reference[index]-1)<tolerance[index])){
    console.error(`${car.name} outside approximate dry calibration envelope`)
    process.exitCode=1
  }
}

function hitWall(sim,direction,speed){
  const orientation={front:Math.PI/2,rear:-Math.PI/2,right:0,left:Math.PI,corner:Math.PI/4}[direction]
  sim.x=runway.width+5.49;sim.yaw=orientation
  sim.speed=Math.sin(orientation)*speed;sim.lat=Math.cos(orientation)*speed
  sim.locate()
  assert(sim.x<runway.width+5.48&&Math.abs(sim.side-sim.x)<1e-8)
  assert(sim.speed*Math.sin(orientation)+sim.lat*Math.cos(orientation)<0)
  for(const amount of Object.values(sim.damage))assert(amount>=0&&amount<=1)
}

function collisionCheck(car){
  const create=options=>new Drive(path,car,{stability:true,...options})
  const control=create(),damaged=create(),disabled=create({damage:false})
  hitWall(disabled,'front',30);assert.equal(disabled.damage.total,0)
  hitWall(damaged,'front',1.5);assert.equal(damaged.damage.total,0)
  hitWall(damaged,'front',9)
  const light=damaged.damage.total
  hitWall(damaged,'front',24)
  const heavy=damaged.damage.total
  assert(heavy>light&&light>0)
  damaged.reset();disabled.reset();assert.equal(damaged.damage.total,heavy)
  for(let frame=0;frame<720;frame++)for(const sim of [control,damaged,disabled])sim.tick(1/120,full)
  assert.equal(control.speed,disabled.speed)
  assert(damaged.speed<control.speed&&damaged.speed>10)
  assert.equal(create().damage.total,0)
  for(const direction of ['front','left','right','rear','corner']){
    const sim=create()
    hitWall(sim,direction,19)
    if(direction==='corner')assert(sim.damage.front>0&&sim.damage.right>0)
    else assert(sim.damage[direction]>0.5&&Math.abs(sim.damage.total-sim.damage[direction])<1e-6)
  }
  for(const direction of ['front','left','right','rear']){
    const sim=create({race:true}),rival=sim.rivals[0]
    const longitudinal=direction==='front'||direction==='rear'
    const sign=direction==='front'||direction==='right'?1:-1
    rival.distance=longitudinal?sign*(car.length-0.08):0
    rival.side=longitudinal?0:sign*(car.width-0.04);rival.speed=direction==='rear'?19:0
    sim.clock=1;sim.speed=direction==='front'?19:0;sim.lat=longitudinal?0:sign*13
    sim.updateOpponents(1/120)
    assert(sim.damage[direction]>0&&rival.damage.total>0,direction+' contact failed')
  }
  const near=create({race:true})
  near.yaw=Math.PI/4;near.speed=18
  Object.assign(near.rivals[0],{distance:3.67,side:-2.43})
  near.updateOpponents(1/120)
  assert.equal(near.damage.total,0,'false positive on diagonal pass')
  const pair=create({race:true}),[rear,front]=pair.rivals
  pair.clock=1
  Object.assign(rear,{distance:10,speed:26,side:0})
  Object.assign(front,{distance:10+car.length,speed:3,side:0})
  pair.updateOpponents(1/120)
  assert(rear.damage.front>0&&front.damage.rear>0&&pair.damage.total===0)
  for(const sign of [-1,1])for(const frequency of [60,120,240]){
    const edge=create({race:true}),outside=edge.rivals[0],dt=1/frequency
    const label=`${car.name} ${frequency} Hz side ${sign}`
    edge.clock=1;edge.side=sign*(runway.width-car.width);edge.lat=sign*11
    Object.assign(outside,{distance:0,side:sign*(runway.width-1.4),speed:13})
    edge.updateOpponents(dt)
    assert(sign*(outside.side-edge.side)>car.width-0.01&&Math.abs(outside.side)<=outside.wallRoom,label+' initial separation')
    let leftRoad=false
    for(let frame=0;frame<4*frequency;frame++){
      edge.clock+=dt;edge.updateOpponents(dt)
      if(sign*outside.side>runway.width)leftRoad=true
      assert(!outside.damage.contact?.wall,label+' hit the barrier while recovering')
      assert(Math.abs(outside.lateral)<=outside.capacity*0.88+1e-6,label+' exceeded lateral grip reserve')
    }
    assert(leftRoad,label+' missing runoff excursion')
    assert(Math.abs(outside.side)<outside.room,label+' car failed to rejoin')
  }
  for(const side of [-1,1]){
    const spin=create({race:true})
    spin.clock=1;spin.speed=24
    Object.assign(spin.rivals[0],{distance:car.length-0.1,side:side*0.68,speed:7})
    spin.updateOpponents(1/120)
    assert(spin.yawRate*side>0.1&&Math.abs(spin.yawRate)<=2.16,'invalid off-centre collision yaw')
  }
  console.log(`${car.name} wall & vehicle collisions passed | after 6 s full throttle: intact ${(control.speed*3.6).toFixed(1)} km/h, damaged ${(damaged.speed*3.6).toFixed(1)} km/h`)
}
for(const {id} of targets)collisionCheck(cars[id])

for(const car of cars){
  const race=new Drive(path,car,{race:true,stability:true})
  Object.assign(race.rivals[0],{distance:0,side:0,speed:7})
  race.reset()
  assert(race.progress<=0&&!race.valid)
  for(const rival of race.rivals)assert(Math.abs(rival.distance-race.progress)>car.length||Math.abs(rival.side-race.side)>car.width,car.name+' unsafe reset')
  for(const wet of [false,true]){
    const sim=new Drive(path,car,{wet,stability:true})
    hitWall(sim,'rear',21);hitWall(sim,'left',13);sim.reset()
    assert(sim.damage.rear>0&&sim.damage.left>0&&sim.damage.right===0)
    for(let frame=0;frame<360;frame++)sim.tick(1/120,full)
    assert(sim.speed>3&&sim.progress>4&&sim.impact===0,`${car.name} failed launch ${JSON.stringify({wet,speed:sim.speed,distance:sim.progress,x:sim.x,yaw:sim.yaw,impact:sim.impact})}`)
    for(let frame=0;frame<1200&&sim.speed>0;frame++)sim.tick(1/120,braking)
    assert.equal(sim.speed,0,car.name+' crash recovery failed to stop')
    assert(Number.isFinite(sim.x+sim.z+sim.progress+sim.roll+sim.pitch+sim.damage.total))
  }
}
console.log(`${cars.length} cars passed occupied restart, damaged launch and stop in dry and wet conditions`)

function rubberTest(car,wet,wear,enabled=true){
  const sim=new Drive(path,car,{wet,wear:enabled,stability:true})
  sim.speed=100/3.6
  for(const wheel of sim.wheels)wheel.wear=wear
  for(let frame=0;frame<1200&&sim.speed>0;frame++)sim.tick(1/120,braking)
  assert.equal(sim.speed,0)
  return sim.progress
}
for(const {id} of targets){
  const car=cars[id]
  for(const wet of [false,true]){
    const fresh=rubberTest(car,wet,0),half=rubberTest(car,wet,0.5),worn=rubberTest(car,wet,1)
    assert(fresh<half&&half<worn&&half<fresh*1.09&&worn<fresh*1.32)
    assert.equal(rubberTest(car,wet,0,false),rubberTest(car,wet,1,false))
    console.log(`${car.name} ${wet?'wet':'dry'} stopping distance from 100 km/h, new/half/worn: ${[fresh,half,worn].map(value=>value.toFixed(2)).join('/')} m`)
  }
}

for(const car of cars){
  const sim=new Drive(path,car,{stability:true})
  const curb={...point(0),curve:0.01}
  sim.speed=20;sim.side=runway.width-0.11
  let peak=0
  for(let frame=0;frame<90;frame++){
    sim.progress+=sim.speed/120
    contactPatch(sim,1/120,curb,0,0,false)
    peak=Math.max(peak,sim.wheels[1].bump)
    for(const wheel of sim.wheels){
      assert(wheel.load>=0&&wheel.stop>=0&&wheel.stop<=1&&Math.abs(wheel.compression)<=sim.setup.travel)
      assert(wheel.wear>=0&&wheel.wear<=1&&Math.abs(wheel.barForce)<wheel.staticLoad)
    }
  }
  assert(peak>0.025&&sim.wheels[0].bump===0&&sim.roll>0,car.name+' curb response')
  sim.speed=0;sim.side=0;sim.yawRate=0
  for(let frame=0;frame<240;frame++)contactPatch(sim,1/120,point(0),0,0,false)
  assert(sim.wheels.every(wheel=>Math.abs(wheel.compression)<0.0001&&Math.abs(wheel.bump)<0.0001))
  sim.speed=30
  for(let frame=0;frame<120;frame++)contactPatch(sim,1/120,point(0),0,0,true)
  const wear=sim.wheels.map(wheel=>wheel.wear)
  assert(wear[2]>wear[0]&&wear[3]>wear[1]&&wear.every(value=>value>0&&value<=1))
  sim.reset();assert.deepEqual(sim.wheels.map(wheel=>wheel.wear),wear)
  assert(new Drive(path,car,{}).wheels.every(wheel=>wheel.wear===0))
  sim.settings.wear=false;sim.speed=28
  for(let frame=0;frame<60;frame++)contactPatch(sim,1/120,point(0),0,0,true)
  assert.deepEqual(sim.wheels.map(wheel=>wheel.wear),wear)
}
console.log(`${cars.length} cars passed one-sided curb, rebound, locked wheel wear, reset, restart and disabled wear`)
for(const {id} of targets){
  const car=cars[id],sim=new Drive(path,car,{stability:true})
  for(let cycle=0;cycle<18;cycle++){
    for(let frame=0;frame<1800&&sim.speed<47;frame++)sim.tick(1/120,full)
    for(let frame=0;frame<1200&&sim.speed>0;frame++)sim.tick(1/120,braking)
    assert.equal(sim.speed,0)
  }
  const wear=sim.wheels.map(wheel=>wheel.wear)
  assert(wear.every(value=>value>0.001&&value<0.35))
  assert(wear[2]>wear[0])
  console.log(`${car.name} ${Math.round(sim.progress)} m, 18 full acceleration/braking cycles, wear % FL/FR/RL/RR: ${wear.map(value=>(value*100).toFixed(2)).join('/')}`)
  const slide=new Drive(path,car,{stability:true})
  slide.speed=40
  slide.wheels[2].temperature=slide.setup.optimum+54
  slide.wheels[3].temperature=slide.setup.optimum
  for(let frame=0;frame<120;frame++)contactPatch(slide,1/120,point(0),0,0,true)
  assert(slide.wheels[2].wear>slide.wheels[3].wear)
  for(let frame=0;frame<120*80;frame++)contactPatch(slide,1/120,point(0),0,0,true)
  assert(slide.wheels[2].wear===1&&slide.wheels[3].wear===1)
}
for(const [id,car,wet] of [['IT',33,false],['MC',34,true]]){
  const circuit=route(tracks.find(track=>track.id===id))
  const sim=new Drive(circuit,cars[car],{race:true,wet,stability:true})
  sim.clock=1
  Object.assign(sim.rivals[0],{distance:10,speed:27,side:0})
  Object.assign(sim.rivals[1],{distance:10+sim.car.length,speed:2,side:0})
  for(let frame=0;frame<120*730;frame++){
    sim.clock+=1/120;sim.updateOpponents(1/120)
    if(sim.rivals.every(rival=>rival.finished))break
  }
  assert(sim.rivals[0].damage.front>0&&sim.rivals[1].damage.rear>0)
  assert(sim.rivals.every(rival=>rival.finished&&rival.finishTime>0&&Number.isFinite(rival.distance+rival.heading+rival.side)))
  console.log(`${id} ${wet?'wet':'dry'} AI cars completed three laps with a stationary player after a collision in ${sim.clock.toFixed(1)} s`)
}
