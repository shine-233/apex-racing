const {readFile}=require('node:fs/promises')
const {build}=require('esbuild')
const {chromium}=require('playwright-core')

async function downshiftAudio(){
  const {Drive,RaceAudio,cars,tracks,route,powertrain,opponentEngine,pausedSource,voiceProfile,cycleWave,exhaustMount,movingExhaust}=window.fixture
  const path=route(tracks.find(track=>track.id==='IT'))
  const context=new AudioContext(),audio=new RaceAudio(context)
  await context.resume()
  let checks=0,downshifts=0,blocked=0
  function near(actual,expected,detail){
    if(!(Math.abs(actual-expected)<1e-8))throw Error(`${detail}: ${actual} expected ${expected}`)
    checks++
  }
  try{
    for(const id of [55,46,53,15,29]){
      const car=cars.find(entry=>entry.id===id)
      const sim=new Drive(path,car,{race:false,wet:false,damage:true,wear:true,cam:1,quality:1})
      const {gears,axleDiff}=sim.setup
      const top=gears[2]*car.limit/3.6
      Object.assign(sim,{started:true,gear:4,rev:.5,speed:top*.6})
      audio.update(sim,true)
      for(const hz of [60,120,240])for(const corner of [-1,0,1,2,3]){
        const dt=1/hz,label=`${car.name} ${hz} Hz corner ${corner}`
        const spin=axleDiff&&corner>=0?.7:0
        for(const wheel of sim.wheels){
          const rollingRadius=wheel.radius*(corner===wheel.corner?.94:1)
          const rimSpeed=sim.speed+spin
          Object.assign(wheel,{rollingRadius,rimSpeed,hubSpeed:sim.speed,overspeed:spin,rotationRate:rimSpeed/rollingRadius})
        }
        const before=.5
        Object.assign(sim,{clock:sim.clock+.3,gear:4,rev:before,shift:0,manualHold:0})
        audio.update(sim,true)
        const opponent={engine:{},rival:sim}
        opponentEngine(opponent,sim,sim,true,dt)
        powertrain(sim,dt,0,false,-1)
        sim.clock+=dt
        audio.update(sim,true)
        opponentEngine(opponent,sim,sim,false,dt)
        near(sim.gear,3,`${label} paddle`)
        const target=before+(sim.rev-before)/(-Math.expm1(-28*dt))
        near(audio.blipStrength,(target-before)/.24,`${label} rev matching`)
        near(opponent.blipStrength,audio.blipStrength,`${label} opponent rev matching`)
        near(opponent.heardRev,before,`${label} sound propagation`)
        downshifts++
        const strength=audio.blipStrength
        const resumed=pausedSource(opponent,context.currentTime)
        sim.clock+=dt
        sim.shift-=dt
        audio.update(sim,true)
        opponentEngine(resumed,sim,sim,false,dt)
        const opening=audio.blipLoad
        if(!(opening>0&&opening<=strength))throw Error(`${label} missing blip envelope`)
        near(resumed.blipLoad,opening,`${label} resumed opponent envelope`)
        const emitted=resumed.history[resumed.cursor+2]
        const dry=opponentEngine({},sim,sim,true,0)
        if(!(emitted>dry))throw Error(`${label} opponent blip inaudible`)
        near(opponentEngine(resumed,sim,sim,false,dt),dry,`${label} delayed opponent audio`)
        audio.update(sim,true)
        near(audio.blipLoad,opening,`${label} repeated audio frame`)
        sim.clock+=dt
        sim.shift-=dt
        near(opponentEngine(resumed,sim,sim,false,dt),emitted,`${label} arriving opponent blip`)
      }
      for(const wheel of sim.wheels)wheel.rollingRadius=wheel.radius
      if(id===55||id===46){
        const fallback={...sim,rev:undefined,gear:undefined,tractionForce:0,speed:top*.97}
        for(const wheel of fallback.wheels){
          const voice={}
          wheel.rollingRadius=wheel.radius*.94
          opponentEngine(voice,fallback,sim,true,0)
          near(voice.gear,wheel.front===(id===55)?3:2,`${car.name} fallback gear at corner ${wheel.corner}`)
          near(voice.blipLoad,0,`${car.name} no blip without rev telemetry`)
          wheel.rollingRadius=wheel.radius
        }
        const partial={...sim,throttle:.33,boost:.42,gear:5,rev:undefined}
        const voice={}
        opponentEngine(voice,partial,sim,true,0)
        near(voice.gear,4,`${car.name} retained gear`)
        near(voice.opening,.33,`${car.name} retained pedal`)
        if(sim.setup.turbo)near(voice.charger.boost,.42,`${car.name} retained boost`)
        opponentEngine(voice,{...partial,gear:undefined,rev:.69},sim,true,0)
        near(voice.rev,.69,`${car.name} retained rev`)
        opponentEngine(voice,{...partial,rev:.5,throttle:undefined},sim,true,0)
        near(voice.gear,4,`${car.name} gear without pedal telemetry`)
        near(voice.rev,.5,`${car.name} rev without pedal telemetry`)
      }
      Object.assign(sim,{clock:sim.clock+.3,gear:4,shift:0,manualHold:2,speed:top*.995,rev:.8})
      audio.update(sim,true)
      powertrain(sim,1/120,0,false,-1)
      sim.clock+=1/120
      audio.update(sim,true)
      near(sim.gear,4,`${car.name} overrev protection`)
      near(audio.blipLoad,0,`${car.name} rejected downshift`)
      blocked++
      audio.interrupt()
    }
    for(const id of [48,58,59]){
      const car=cars.find(entry=>entry.id===id)
      const sim=new Drive(path,car,{race:false,wet:false,damage:true,wear:true,cam:1,quality:1})
      const opponent={}
      Object.assign(sim,{started:true,gear:sim.setup.gears.length,speed:18,rev:.5})
      audio.update(sim,true)
      opponentEngine(opponent,sim,sim,true,0)
      for(let step=0;step<12;step++){
        powertrain(sim,1/120,0,false,step===0?-1:0)
        sim.clock+=1/120
        audio.update(sim,true)
        opponentEngine(opponent,sim,sim,false,0)
        near(sim.gear,1,`${car.name} low ratio`)
        near(audio.blipLoad,0,`${car.name} player blip`)
        near(opponent.blipLoad,0,`${car.name} opponent blip`)
      }
      if(sim.setup.variator){
        const {radius,finalDrive}=sim.setup.variator
        for(const ratio of [.9,1.3,1.6]){
          const fallback={...sim,rev:undefined,cvtRatio:ratio}
          for(const wheel of sim.wheels){
            wheel.rimSpeed=sim.speed
            wheel.rotationRate=sim.speed/(wheel.radius*(wheel.corner===0?.94:1))
          }
          const voice={}
          opponentEngine(voice,fallback,sim,true,0)
          const shaft=sim.speed*(1+1/.94)/2
          near(voice.rev,shaft*30*finalDrive*ratio/(Math.PI*radius*car.rpm),`${car.name} fallback ratio ${ratio}`)
        }
      }
      audio.interrupt()
    }
    for(const [id,driven,reverse,finalDrive,radius] of [
      [41,[38,34,30,28,25,25],32,28/22*31/8,.318],
      [42,[28,25,29,29,26,24],38,34/7,.323]
    ]){
      const car=cars.find(entry=>entry.id===id)
      const sim=new Drive(path,car,{race:false,wet:false,damage:true,cam:1,quality:1})
      sim.started=true
      for(const speed of [2,7,12])for(const corner of [-1,0,1,2,3]){
        const shaft=speed*(corner===-1?1:(3+1/.94)/4)
        const output=shaft*finalDrive/(2*Math.PI*radius)
        for(const gear of [-1,0,1,2,3,4,5,6]){
          const travel=gear>0?speed:-speed
          Object.assign(sim,{speed:travel,gear:Math.max(1,gear),reverseTime:gear<0?.6:0,reverseCoast:gear===0})
          for(const wheel of sim.wheels){
            const rollingRadius=wheel.radius*(wheel.corner===corner?.94:1)
            Object.assign(wheel,{rollingRadius,rotationRate:travel/rollingRadius,hubSpeed:travel,rimSpeed:travel})
          }
          sim.clock+=1/60
          audio.update(sim,true)
          const layer=gear>0?audio.transmission:audio.backingGear
          const pitch=output*(gear>0?driven[gear-1]:reverse)
          near(audio.targets.get(layer.frequency),pitch,`${car.name} gear ${gear} speed ${speed} corner ${corner}`)
          if(!(audio.targets.get(layer.gain)>0))throw Error(`${car.name} silent mesh at gear ${gear}`)
        }
      }
      audio.interrupt()
    }
    for(const [id,ratio] of [[24,15.9],[35,4.95],[29,0],[40,9]]){
      const car=cars.find(entry=>entry.id===id)
      const race=new Drive(path,car,{race:true,wet:false,cam:1,quality:1})
      race.rivals.length=1
      const rival=race.rivals[0]
      Object.assign(rival,{side:0,distance:race.progress+8})
      Object.assign(rival.road,race.road,{x:race.x+8*race.road.rz,z:race.z-8*race.road.rx})
      const circumference=2*Math.PI*car.wheels[0][2]
      for(const kmh of id===29?[100,257,264.9,265,270,250]:[54,108])for(const corner of [-1,0,2]){
        const speed=kmh/3.6,label=`${car.name} ${kmh} km/h corner ${corner}`
        for(const vehicle of [race,rival]){
          Object.assign(vehicle,{started:true,speed,gear:3,rev:.5,throttle:.7})
          Object.assign(vehicle.energy,{driveKW:40,regenKW:0,frontSplit:.5,share:.5})
          for(const wheel of vehicle.wheels){
            const rollingRadius=wheel.radius*(corner===wheel.corner?.94:1)
            Object.assign(wheel,{rollingRadius,rimSpeed:speed,hubSpeed:speed,rotationRate:speed/rollingRadius,shaftPower:10000})
          }
        }
        for(let frame=0;frame<12;frame++){
          race.clock+=1/120
          audio.update(race,true)
        }
        const front=speed*(corner===0?(1+1/.94)/2:1),rear=speed*(corner===2?(1+1/.94)/2:1)
        const expected=id===40?0:id===29?kmh<265?front*3.6/265*16000/60:0:front*ratio/circumference
        const heard=audio.opponents[0]
        for(const source of [audio,heard]){
          near(source.frontRotation,expected,`${label} front shaft`)
          near(source.frontMotion,Number(expected>0),`${label} front engagement`)
          if(id===40)near(source.rearRotation,(front+rear)*.5*ratio/circumference,`${label} common shaft`)
          if(Boolean(source.frontMotor&&audio.targets.get(source.frontMotor.gain)>0)!==Boolean(expected))throw Error(`${label} front motor gain`)
          if(!(source.motor&&audio.targets.get(source.motor.gain)>0))throw Error(`${label} silent rear motor`)
        }
        near(heard.rearRotation,audio.rearRotation,`${label} opponent rear shaft`)
        if(id===40)near(heard.meshStation,0,`${label} common drive position`)
      }
      audio.interrupt()
    }
    const valkyrie=new Drive(path,cars.find(car=>car.id===23),{race:true,wet:false})
    const voice={}
    opponentEngine(voice,valkyrie.rivals[0],valkyrie,true,0)
    near(voice.rev*valkyrie.car.rpm,1200,'Valkyrie initial idle')
    opponentEngine(voice,{...valkyrie.rivals[0],throttle:0},valkyrie,true,0)
    near(voice.rev,valkyrie.rivals[0].rev,'Valkyrie reported idle')
    opponentEngine(voice,{...valkyrie.rivals[0],rev:undefined},valkyrie,true,0)
    near(voice.rev*valkyrie.car.rpm,1200,'Valkyrie idle')
    const spyder=new Drive(path,cars.find(car=>car.id===29),{race:true,wet:false})
    const source={rival:spyder.rivals[0]}
    opponentEngine(source,source.rival,spyder,true,0)
    const mount=exhaustMount(spyder,source.rival,{})
    near(mount.along,-1.078,'Spyder upper deck position')
    near(mount.lift,1.041,'Spyder upper deck height')
    const axes={forwardX:0,forwardY:0,forwardZ:-1,upX:0,upY:1,upZ:0,rightX:1,rightY:0,rightZ:0,
      velocityX:0,velocityY:0,velocityZ:0,turn:0,tilt:0,bankRate:0}
    const listener={east:1,height:0,south:0,velocityX:0,velocityY:0,velocityZ:0}
    const {Euler,Vector3}=window.fixture
    for(const id of [1,2,4,16,17,20,22,29,33]){
      const car=cars.find(entry=>entry.id===id)
      const modern=[1,2,4].includes(id)
      const sim={car,setup:{gearbox:modern?'modern':'gt'}}
      const sides=[16,17,20,22].includes(id)?[-1,1]:[0]
      for(const side of sides)for(const sign of [-1,1]){
        const rival={pitch:sign*.157,roll:-sign*.23,heave:.062}
        const delayed={rival,history:new Float64Array([1,0,0,1.02,0,0]),cursor:0,older:0,newer:0,blend:0}
        const direction=side?new Vector3(side,0,.105):id===29?new Vector3(0,.105,.036):new Vector3(0,modern?.185:0,1)
        const origin=exhaustMount(sim,{},{},side)
        const pose=new Euler(rival.pitch,0,rival.roll)
        const axis=direction.normalize().applyEuler(pose)
        const position=new Vector3(origin.across,origin.lift,-origin.along).applyEuler(pose)
        position.add(new Vector3(3,2+rival.heave,-7))
        const expected=-axis.dot(position)/Math.hypot(1,position.length())
        const label=`${car.name} side ${side} pitch ${rival.pitch}`
        movingExhaust(sim,delayed,listener,axes,3,2,-7,side)
        if(Math.abs(listener.sourceAngle-expected)>1e-7)throw Error(`${label} radiation ${listener.sourceAngle} expected ${expected}`)
        checks++
        const before=listener.sourceAngle
        rival.pitch*=-1;rival.roll*=-1
        delayed.cursor=3
        movingExhaust(sim,delayed,listener,axes,3,2,-7,side)
        near(listener.sourceAngle,before,`${label} radiation changed before arrival`)
        delayed.older=delayed.newer=3
        movingExhaust(sim,delayed,listener,axes,3,2,-7,side)
        if(Math.abs(listener.sourceAngle-before)<.001)throw Error(`${label} orientation not propagated`)
      }
    }
    for(const side of [-1,1]){
      movingExhaust(spyder,source,listener,axes,0,side*3-mount.lift,mount.along)
      near(listener.sourceAngle,-side*3*.105/(Math.sqrt(10)*.111),'Spyder vertical radiation')
    }
    for(const [id,along,height] of [[16,-.609,.171],[17,-.677,.177],[20,-.594,.173],[22,-.643,.175]]){
      const car=cars.find(entry=>entry.id===id)
      const sim={car,setup:{gearbox:'gt'},clock:1,speed:0,lat:0,yawRate:0}
      const sideVoice={rival:{},history:new Float64Array([1,0,0]),cursor:0,older:0,newer:0,blend:0}
      const left=exhaustMount(sim,sideVoice.rival,{},-1),right=exhaustMount(sim,sideVoice.rival,{},1)
      near(left.along,along,`${car.name} side exhaust position`)
      near(left.lift,height,`${car.name} side exhaust height`)
      near(left.across,-right.across,`${car.name} mirrored outlets`)
      const bursts=[]
      const probe={seat:{advance:0,offset:.35,height:1},pops:[{clock:1,tone:1600,gain:1,duration:.08}],
        localBurst(tone,gain,duration,delay,anchor){bursts.push({gain,delay,anchor})}}
      RaceAudio.prototype.playerPops.call(probe,sim)
      near(bursts.length,2,`${car.name} paired bursts`)
      near(bursts[0].gain**2+bursts[1].gain**2,1,`${car.name} burst energy`)
      near(bursts[1].delay,Math.hypot(along,right.across-.35,height-1)/343,`${car.name} right exit delay`)
      if(!(bursts[0].delay>bursts[1].delay))throw Error(`${car.name} side arrival order`)
      movingExhaust(sim,sideVoice,listener,axes,4,-height,along,-1)
      const rightPan=listener.pan,rightAngle=listener.sourceAngle
      movingExhaust(sim,sideVoice,listener,axes,-4,-height,along,1)
      near(listener.pan,-rightPan,`${car.name} symmetric pass`)
      near(listener.sourceAngle,rightAngle,`${car.name} symmetric radiation`)
      if(!(rightAngle>.85))throw Error(`${car.name} side exhaust projection`)
      movingExhaust(sim,sideVoice,listener,axes,0,-height,along,-1)
      const leftPan=listener.pan
      movingExhaust(sim,sideVoice,listener,axes,0,-height,along,1)
      near(listener.pan,-leftPan,`${car.name} central crossover`)
      if(!(leftPan<-.5))throw Error(`${car.name} merged side exhausts`)
      axes.turn=1
      movingExhaust(sim,sideVoice,listener,axes,0,-height,along-8,-1)
      const leftPitch=listener.sourcePitch
      movingExhaust(sim,sideVoice,listener,axes,0,-height,along-8,1)
      if(!(leftPitch<1&&listener.sourcePitch>1))throw Error(`${car.name} no differential Doppler`)
      axes.turn=0
      const race=new Drive(path,car,{race:true,wet:false,cam:1,quality:1})
      race.rivals.length=1
      const rival=race.rivals[0]
      Object.assign(race,{started:true,speed:22,rev:.5,gear:3})
      Object.assign(rival,{speed:22,gear:3,rev:.6,throttle:.7,side:0,distance:race.progress+8,yawRate:.8})
      Object.assign(rival.road,race.road,{x:race.x+8*race.road.rz,z:race.z-8*race.road.rx})
      for(let frame=0;frame<12;frame++){
        race.clock+=1/120
        audio.update(race,true)
      }
      const heard=audio.opponents[0]
      const leftTone=heard.engine,rightTone=heard.rightExhaust
      if(!(audio.targets.get(leftTone.balance)<audio.targets.get(rightTone.balance)))throw Error(`${car.name} exhaust stereo order`)
      const snapshot=pausedSource(heard,context.currentTime)
      const {ignition,rightIgnition}=snapshot.tones
      if(!(Math.abs(ignition.target-rightIgnition.target)>.01))throw Error(`${car.name} side rates merged`)
      const resumed={tones:snapshot.tones}
      for(const bank of [0,1]){
        const tone=audio.layer('sine',0),saved=bank?rightIgnition:ignition
        if(bank)resumed.rightExhaust=tone
        audio.engineTone(resumed,tone,bank,0,.1,2700,saved.target,.01,context.currentTime,.02)
        near(tone.ignition.phase,saved.phase,`${car.name} bank ${bank} resumed phase`)
        near(tone.ignition.rate,saved.rate,`${car.name} bank ${bank} resumed pitch`)
        tone.release()
      }
      audio.interrupt()
      if(heard.engine||heard.rightExhaust)throw Error(`${car.name} retained engine after release`)
    }
    for(const [id,height,offset] of [[25,.71,0],[30,.663,0],[35,.686,0],[39,.189,.336],[40,.224,.028],[41,.224,-.476],[42,.224,-.502],[43,.224,-.478],[58,.235,-.472],[59,.242,.546]]){
      const car=cars.find(entry=>entry.id===id)
      const point=exhaustMount({car,setup:{}},{},{})
      near(point.across,offset,`${car.name} outlet offset`)
      near(point.lift,height,`${car.name} outlet height`)
    }
    for(const [id,station,level,center,spread] of [[16,-.609,.171,0,.982],[29,-1.078,1.041,0,.406],[33,-2.315,.19,0,.069],[35,-2.408,.686,0,.141],[39,-1.95,.189,.336,.05],[41,-2.164,.224,-.476,0],[58,-1.982,.235,-.472,0],[59,-2.235,.242,.546,0],[60,-2.315,.19,0,.069],[61,-2.315,.19,0,.069]]){
      const car=cars.find(entry=>entry.id===id)
      const driver=new Drive(path,car,{race:false,wet:false,cam:1,quality:1})
      Object.assign(driver,{started:true,speed:17,gear:3,rev:.4,throttle:.62})
      for(const [camera,eye] of [[1,-.35],[1,.35],[3,0],[4,0],[0,0],[1,0]]){
        driver.settings.cam=camera
        driver.eyeOffset=eye
        driver.clock+=1/120
        audio.update(driver,true)
        const {advance,offset,height}=audio.seat
        const balance=side=>{
          if(!camera)return side*.48
          const across=center+side*spread-offset
          return Math.max(-.92,Math.min(.92,across/Math.hypot(across,station-advance,level-height)))
        }
        const left=balance(-1),right=balance(1)
        const label=`${car.name} camera ${camera} offset ${eye}`
        near(audio.targets.get(audio.engine[0].balance),left,`${label} left exhaust`)
        near(audio.targets.get(audio.engine[1].balance),right,`${label} right exhaust`)
        near(audio.targets.get(audio.engine[2].balance),(left+right)/2,`${label} exhaust resonance`)
      }
      audio.interrupt()
    }
    const capture={createPeriodicWave:(real,imaginary)=>({real,imaginary})}
    const mazda=new Drive(path,cars.find(car=>car.id===11),{race:false,wet:false,cam:1})
    Object.assign(mazda,{started:true,speed:40,gear:3,throttle:.7})
    const rotary=voiceProfile(mazda.car),spectrum=cycleWave(capture,rotary,0)
    near(rotary.pulses/2,4,'787B four impulses per shaft rotation')
    if(!(Math.hypot(spectrum.real[8],spectrum.imaginary[8])>10*Math.hypot(spectrum.real[4],spectrum.imaginary[4])))throw Error('787B split-bank subharmonic')
    for(const [rpm,length] of [[4000,.49],[4500,.49],[6500,.37],[8500,.25],[9000,.25]]){
      mazda.rev=rpm/mazda.car.rpm
      mazda.clock+=1/60
      audio.update(mazda,true)
      near(audio.targets.get(audio.intake.cutoff),3*343/(4*length),`R26B intake at ${rpm} rpm`)
    }
    audio.interrupt()
    for(const id of [7,13,29,46]){
      const car=cars.find(entry=>entry.id===id),profile=voiceProfile(car)
      const wave=cycleWave(capture,profile,0)
      const quarter=Math.hypot(wave.real[4],wave.imaginary[4])
      const firing=Math.hypot(wave.real[8],wave.imaginary[8])
      if((quarter/firing>.25)!==(id!==46))throw Error(`${car.name} V8 exhaust bank spacing`)
      near(Number(profile.crossPlane),Number(id===13||id===46),`${car.name} V8 crank layout`)
    }
    const huracan=voiceProfile(cars.find(car=>car.id===19))
    const stepAngle=720/huracan.pulses
    near(stepAngle*(1+huracan.alternatingOffset),90,'Huracán long firing interval')
    near(stepAngle*(1-huracan.alternatingOffset),54,'Huracán short firing interval')
    const oddFire=cycleWave(capture,huracan,2)
    const evenFire=cycleWave(capture,{...huracan,alternatingOffset:0},2)
    const oddPair=Math.hypot(oddFire.real[5],oddFire.imaginary[5])
    const evenPair=Math.hypot(evenFire.real[5],evenFire.imaginary[5])
    if(!(oddPair>evenPair*3))throw Error('Huracán pulse spacing missing from combined exhaust')
    const shifted=cycleWave(capture,huracan,2,3.5)
    near(Math.hypot(shifted.real[5],shifted.imaginary[5]),oddPair,'Huracán resumed spectrum')
    for(const id of [56,42,37]){
      const car=cars.find(entry=>entry.id===id)
      const profile=voiceProfile(car)
      const left=cycleWave(capture,profile,0),right=cycleWave(capture,profile,1)
      const magnitude=order=>Math.hypot(left.real[order],left.imaginary[order])
      if(!(magnitude(car.cyl)>.35))throw Error(`${car.name} missing firing harmonic`)
      for(let harmonic=1;harmonic<=car.cyl*2;harmonic++){
        near(left.real[harmonic],right.real[harmonic],`${car.name} shared exhaust real ${harmonic}`)
        near(left.imaginary[harmonic],right.imaginary[harmonic],`${car.name} shared exhaust imaginary ${harmonic}`)
        if(harmonic<car.cyl&&magnitude(harmonic)>.15)throw Error(`${car.name} false bank harmonic ${harmonic}`)
      }
    }
    const blackwing=new Drive(path,cars.find(car=>car.id===46),{race:true,wet:false,damage:true,wear:true,cam:1,quality:1})
    blackwing.rivals.length=1
    const rival=blackwing.rivals[0]
    Object.assign(blackwing,{started:true,speed:26,gear:3,rev:.5,throttle:.08})
    Object.assign(rival,{speed:26,gear:3,rev:.5,throttle:1,side:0,distance:blackwing.progress+8})
    Object.assign(rival.road,blackwing.road,{x:blackwing.x+8*blackwing.road.rz,z:blackwing.z-8*blackwing.road.rx})
    for(let frame=0;frame<12;frame++){
      blackwing.clock+=1/120
      audio.update(blackwing,true)
    }
    near(audio.targets.get(audio.turbine.frequency),550,'Blackwing 3300 rpm blower')
    const light=audio.targets.get(audio.turbine.gain)
    blackwing.throttle=1
    blackwing.clock+=1/120
    audio.update(blackwing,true)
    if(!(audio.targets.get(audio.turbine.gain)>light))throw Error('Blackwing blower ignored throttle')
    const remote=audio.opponents[0].turbine
    if(!(remote&&audio.targets.get(remote.gain)>0))throw Error('Missing opponent blower')
    const heard=audio.targets.get(remote.frequency)
    if(!(heard>540&&heard<560))throw Error(`Incorrect opponent blower pitch ${heard}`)
    blackwing.rev=.8
    blackwing.clock+=1/120
    audio.update(blackwing,true)
    near(audio.targets.get(audio.turbine.frequency),880,'Blackwing 5280 rpm blower')
    return {checks,downshifts,blocked}
  }finally{audio.close()}
}

function outletAlignment(id){
  const {vehicle,dispose,cars,exhaustMount}=window.fixture
  const car=cars.find(entry=>entry.id===id)
  window.sockets=[]
  const model=vehicle(car,0x8899aa,false)
  try{
    const {fixed,rear}=model.body.userData.bonnet??{}
    const sim={car,setup:{gearbox:[1,2,4].includes(id)?'modern':null}}
    const point=exhaustMount(sim,{},{})
    let sideError=0
    let surface=0,across=0,lift=0,along=0
    for(const [east,height,depth,weight=1] of window.sockets){
      if([16,17,20,22].includes(id))sideError=Math.max(sideError,Math.abs(east-exhaustMount(sim,{},{},Math.sign(east)).across))
      surface+=weight
      across+=east*weight
      lift+=height*weight
      along-=(depth>fixed?fixed+(depth-fixed)*rear:depth)*weight
    }
    const error=Math.max(sideError,Math.abs(across/surface-point.across),Math.abs(lift/surface-point.lift),Math.abs(along/surface-point.along))
    if(!(error<=.0005+1e-12))throw Error(`${car.name} outlet ${error*1000} mm from sound source`)
    return error*1000
  }finally{dispose(model.root)}
}

async function run(){
  const outlets=process.argv.includes('--outlets')
  const bundle=await build({
    stdin:{resolveDir:__dirname,contents:`
      import {Drive} from './drive.js'
      import {RaceAudio,opponentEngine,pausedSource,voiceProfile,cycleWave,exhaustMount,movingExhaust} from './audio.js'
      import {cars,tracks,route} from './catalog.js'
      import {powertrain} from './tyres.js'
      import {Euler,Vector3} from 'three'
      window.fixture={Drive,RaceAudio,cars,tracks,route,powertrain,opponentEngine,pausedSource,voiceProfile,cycleWave,exhaustMount,movingExhaust,Euler,Vector3}
      ${outlets?"import {vehicle,dispose} from './models.js';Object.assign(window.fixture,{vehicle,dispose})":''}
    `},
    plugins:[{name:'downshift-audio',setup(builder){
      builder.onLoad({filter:/[\\/]audio\.js$/},async({path})=>({contents:await readFile(path,'utf8')+'\nexport {RaceAudio,opponentEngine,pausedSource,voiceProfile,cycleWave,exhaustMount,movingExhaust}'}))
      if(outlets)builder.onLoad({filter:/[\\/](coachkit|gt3|gtclass|formula|jesko|hybrids|revuelto)\.js$/},async({path})=>{
        const contents=(await readFile(path,'utf8'))
          .replace('welded=false){','welded=false){globalThis.sockets.push([...center,wide*high]);')
          .replace(/patch\(coating,48,6,\(around,ratio\)=>pipe\(around,.*?,([\d.]+)-/, 'globalThis.sockets.push(pipe(0,0,$1));$&')
          .replace('const throat=(around,span,offset)=>','globalThis.sockets.push([tangency[0],level,station]);const throat=(around,span,offset)=>')
          .replace('grid(titanium,low?18:56,low?3:18,(around,along)=>exhaust','globalThis.sockets.push(exhaust(0,1,0));grid(titanium,low?18:56,low?3:18,(around,along)=>exhaust')
          .replace('grid(grate,72,8,(around,ratio)=>tip','globalThis.sockets.push(tip(0,0));grid(grate,72,8,(around,ratio)=>tip')
          .replace('const center=nacelle(0.398,0.487,0.032)','const center=nacelle(0.398,0.487,0.032);globalThis.sockets.push(center)')
          .replace('grid(carbon,4,3,(along,ratio)=>blend(exhaust','if(!index)globalThis.sockets.push(exhaust(0,0));grid(carbon,4,3,(along,ratio)=>blend(exhaust')
        return {contents}
      })
    }}],bundle:true,write:false,target:'es2022'
  })
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--autoplay-policy=no-user-gesture-required']})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    console.log('Downshift audio passed',await page.evaluate(downshiftAudio))
    if(outlets){
      const ids=await page.evaluate(()=>window.fixture.cars.filter(car=>car.cyl).map(car=>car.id))
      let maximum=0
      for(const id of ids)maximum=Math.max(maximum,await page.evaluate(outletAlignment,id))
      console.log('Outlet alignment passed',{cars:ids.length,maxAxisErrorMm:maximum})
    }
  }finally{await browser.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1})
