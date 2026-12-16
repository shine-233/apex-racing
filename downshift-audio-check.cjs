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
    near(mount.lift,1.04,'Spyder upper deck height')
    const axes={forwardX:0,forwardY:0,forwardZ:-1,upX:0,upY:1,upZ:0,rightX:1,rightY:0,rightZ:0,
      velocityX:0,velocityY:0,velocityZ:0,turn:0,tilt:0,bankRate:0}
    const listener={east:1,height:0,south:0,velocityX:0,velocityY:0,velocityZ:0}
    for(const side of [-1,1]){
      movingExhaust(spyder,source,listener,axes,0,side*3-mount.lift,mount.along)
      near(listener.sourceAngle,-side*3*.105/(Math.sqrt(10)*.111),'Spyder vertical radiation')
    }
    const capture={createPeriodicWave:(real,imaginary)=>({real,imaginary})}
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

async function run(){
  const bundle=await build({
    stdin:{resolveDir:__dirname,contents:`
      import {Drive} from './drive.js'
      import {RaceAudio,opponentEngine,pausedSource,voiceProfile,cycleWave,exhaustMount,movingExhaust} from './audio.js'
      import {cars,tracks,route} from './catalog.js'
      import {powertrain} from './tyres.js'
      window.fixture={Drive,RaceAudio,cars,tracks,route,powertrain,opponentEngine,pausedSource,voiceProfile,cycleWave,exhaustMount,movingExhaust}
    `},
    plugins:[{name:'downshift-audio',setup(builder){
      builder.onLoad({filter:/[\\/]audio\.js$/},async({path})=>({contents:await readFile(path,'utf8')+'\nexport {RaceAudio,opponentEngine,pausedSource,voiceProfile,cycleWave,exhaustMount,movingExhaust}'}))
    }}],bundle:true,write:false,target:'es2022'
  })
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--autoplay-policy=no-user-gesture-required']})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    console.log('Downshift audio passed',await page.evaluate(downshiftAudio))
  }finally{await browser.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1})
