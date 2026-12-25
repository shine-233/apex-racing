const {readFile}=require('node:fs/promises')
const {build}=require('esbuild')
const {chromium}=require('playwright-core')

async function gridAndWing(){
  const {Drive,GridStart,gridElapsed,cars,tracks,route,soundOn,sound,gridTone,session}=window.fixture
  const path=route(tracks.find(track=>track.id==='IT'))
  const race=id=>new Drive(path,cars.find(car=>car.id===id),{sound:true,race:true,wet:false,damage:true,wear:true,cam:1,quality:1})
  const sim=race(25),rival=sim.rivals[0]
  sim.rivals.length=1
  const step=1/120
  let checks=0
  function check(condition,message){
    if(!condition)throw Error(message+' after '+checks+' checks at '+sim.clock+' s')
    checks++
  }
  soundOn()
  const audio=session()
  await audio.context.resume()
  const value=param=>audio.targets.get(param)
  const active=layer=>layer&&value(layer.gain)>0
  const frame=dt=>{
    sim.clock+=dt
    audio.update(sim,true)
    return audio.opponents[0]
  }
  try{
    const grid=new GridStart(sim,gridTone,()=>.5),controls={throttle:.65,brake:0,steer:0}
    const start=rival.distance,baseRev=rival.rev
    grid.step(controls,step)
    check(!!audio.gridCue,'First countdown cue was muted before engine start')
    const first=frame(0).heardRev
    for(let i=1;i<300;i++)grid.step(controls,step)
    const prelaunch=frame(0).heardRev
    check(prelaunch>first+.15,'Combustion opponent never prepared to launch')
    check(rival.rev===baseRev&&rival.distance===start&&sim.clock===0,'Audio changed race state')
    check(Math.abs(gridElapsed(sim)-2.5)<1e-8,'Grid time moved independently of physics')
    check(frame(0).heardRev===prelaunch,'Repeated mix advanced the countdown')
    for(let i=0;i<300&&!grid.released;i++)grid.step(controls,step)
    check(grid.released&&gridElapsed(sim)===0,'Launch did not release the pre-grid clock')
    check(!!audio.gridCue,'Missing lights-out cue')
    check(frame(0).heardRev>first+.15,'Opponent dropped to idle before its reaction')
    for(let i=0;i<132;i++){
      sim.tick(step,controls)
      if(i%4===3)frame(0)
    }
    check(audio.opponents[0].gridRev==null,'Engine never returned to drivetrain RPM')
    audio.interrupt()
    check(!audio.gridCue,'Reset retained countdown oscillator')
    const flat={rx:1,rz:0,yaw:0,grade:0,bank:0,x:0,y:0,z:0}
    Object.assign(sim,{started:true,speed:58,x:0,y:0,z:0,yaw:0,eyeOffset:0,progress:0,side:0,rev:.5,gear:3,trim:0,airbrake:0})
    Object.assign(sim.road,flat)
    Object.assign(rival,{speed:58,distance:12,side:0,sideSpeed:0,yawRate:0,heading:0,trim:0,airbrake:0})
    Object.assign(rival.road,flat,{z:-12})
    frame(.01);frame(.06)
    check(!audio.aero&&!audio.opponents[0].aero,'A stationary wing emitted sound')
    for(let i=1;i<=12;i++){
      sim.trim=rival.trim=i*step*2.45
      const other=frame(step)
      if(i===1)check(active(audio.aero)&&!active(other.aero),'Propagation delay lost')
    }
    const wing=value(audio.aero.frequency),other=audio.opponents[0]
    check(active(other.aero),'Nearby opponent wing not audible')
    check(Math.abs(wing-value(other.aero.frequency))<1,'Co-moving pitch mismatch')
    frame(0)
    check(active(audio.aero)&&active(other.aero),'Repeated frame interrupted wing motion')
    sim.airbrake=.07
    frame(step)
    check(value(audio.aero.frequency)<wing*.7,'Airbrake reused flap tone')
    frame(.1);frame(.135);frame(.135)
    check(!audio.aero&&!audio.opponents[0].aero,'Stopped wing left a running oscillator')
    sim.trim=rival.trim=0
    frame(.5)
    check(!audio.aero&&!audio.opponents[0].aero,'Stale position produced false wing motion')
    sim.trackSignal='yellow'
    frame(step)
    const yellow=audio.cautionCue
    check(!!yellow,'Missing local yellow warning')
    frame(.1)
    check(audio.cautionCue===yellow,'Unchanged flag retriggered')
    sim.trackSignal='doubleYellow';frame(step)
    check(audio.cautionCue&&audio.cautionCue!==yellow,'Double yellow did not escalate')
    sim.slowZoneDistance=()=>0
    sim.speed=81/3.6;frame(step)
    check(audio.lastCaution==='overspeed'&&audio.cautionCue,'Flag masked measured slow-zone overspeed')
    sim.trackSignal='slow80';sim.speed=80/3.6;frame(step)
    check(!audio.cautionCue,'Warning persisted at the speed limit')
    sim.speed=80.1/3.6;frame(step)
    check(!audio.cautionCue,'Warning chattered at the speed limit')
    frame(1.9)
    check(!!audio.cautionCue,'Persistent overspeed lost its reminder')
    sim.finished=true;frame(step)
    check(!audio.cautionCue,'Finish retained caution tone')
    audio.interrupt()
    const parked=race(25)
    parked.started=true
    audio.update(parked,true)
    parked.gear=2;parked.clock+=step
    audio.update(parked,true)
    check(audio.bursts.size>0,'Stationary gear selection had no mechanical feedback')
    audio.interrupt()
    const fixed=race(39)
    fixed.started=true;fixed.speed=55
    audio.update(fixed,true)
    fixed.clock+=step;fixed.trim=.1;fixed.airbrake=.05
    audio.update(fixed,true)
    check(!audio.aero,'Fixed-wing car emitted servo sound')
    audio.interrupt()
    const rally=race(41)
    rally.started=true
    const moveLever=travel=>{
      rally.handTravel=travel;rally.clock+=step
      audio.update(rally,true)
      return audio.leverCue
    }
    check(!moveLever(0),'Initial sample emitted a handbrake sound')
    const pull=moveLever(.14)
    check(!!pull,'Pulling the rally handbrake was silent')
    check(moveLever(.07)===pull&&moveLever(.12)===pull,'Handbrake axis chatter retriggered the cue')
    const release=moveLever(0)
    check(release&&release!==pull,'Handbrake return sound was missing')
    check(moveLever(0)===release,'Resting handbrake retriggered the return sound')
    rally.reverseTime=.5
    moveLever(0)
    const reverse=audio.reverseCue
    check(!!reverse,'Selecting reverse at a standstill gave no feedback')
    moveLever(0)
    check(audio.reverseCue===reverse,'Holding reverse retriggered the cue')
    rally.reverseTime=0;rally.reverseCoast=true;rally.speed=-1
    moveLever(0)
    check(audio.reverseCue===reverse,'Coasting backwards retriggered the cue')
    gridTone(true)
    check(!!audio.gridCue,'Cue was not registered for cleanup')
    sound(null,false)
    check(!audio.gridCue,'Paused session retained cue')
    check(!audio.leverCue,'Paused session retained handbrake sound')
    check(!audio.reverseCue,'Paused session retained reverse sound')
    gridTone(false)
    check(!audio.gridCue,'Muted session restarted cue')
    return {checks,prelaunch,wing}
  }finally{audio.close()}
}

async function run(){
  const bundle=await build({
    stdin:{resolveDir:__dirname,contents:[
      "import {Drive} from './drive.js'",
      "import {GridStart,gridElapsed} from './grid-start.js'",
      "import {soundOn,sound,gridTone,session} from './audio.js'",
      "import {cars,tracks,route} from './catalog.js'",
      'window.fixture={Drive,GridStart,gridElapsed,cars,tracks,route,soundOn,sound,gridTone,session}'
    ].join('\n')},
    plugins:[{name:'grid-wing-audio',setup(builder){
      builder.onLoad({filter:/[\\/]audio\.js$/},async({path})=>({contents:await readFile(path,'utf8')+'\nexport const session=()=>audio'}))
    }}],bundle:true,write:false,target:'es2022'
  })
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--autoplay-policy=no-user-gesture-required']})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    console.log('Grid and wing audio passed',await page.evaluate(gridAndWing))
  }finally{await browser.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1})
