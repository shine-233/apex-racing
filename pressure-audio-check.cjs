const {readFile}=require('node:fs/promises')
const {build}=require('esbuild')
const {chromium}=require('playwright-core')

async function pressureAudio(){
  const {Drive,RaceAudio,cars,tracks,route,combustionDemand,gearMesh,rollingGearScale,variableDrive,axleSpeed}=window.fixture
  const context=new AudioContext(),audio=new RaceAudio(context)
  await context.resume()
  const path=route(tracks.find(track=>track.id==='IT'))
  const driver=new Drive(path,cars.find(car=>car.id===33),{race:true,wet:false,damage:true,wear:true,cam:1,quality:1})
  driver.rivals.length=1
  const rival=driver.rivals[0],speed=28,distance=12
  const flat={rx:1,rz:0,yaw:0,grade:0,bank:0,x:0,y:0,z:0}
  Object.assign(driver,{started:true,speed,x:0,y:0,z:0,yaw:0,eyeOffset:0,progress:0,side:0,rev:.5,gear:3})
  Object.assign(driver.road,flat)
  Object.assign(rival,{speed,distance,side:0,sideSpeed:0,yawRate:0,heading:0})
  Object.assign(rival.road,flat,{z:-distance})
  let checks=0,frames=0
  function check(condition,detail){
    if(!condition)throw Error(`${detail} at frame ${frames}, time ${driver.clock.toFixed(4)}`)
    checks++
  }
  function near(actual,expected,detail,tolerance=1e-5){
    check(Math.abs(actual-expected)<tolerance,`${detail}: ${actual} expected ${expected}`)
  }
  function configure(losses,hydro=0){
    for(const owner of [driver,rival])for(const wheel of owner.wheels){
      const loss=losses[wheel.corner]||0
      Object.assign(wheel,{airborne:false,load:wheel.staticLoad,rollingSpeed:speed,rimSpeed:speed,hubSpeed:speed,
        rotationRate:speed/wheel.radius,pressureLoss:loss,leakRate:loss?.025:0,hydro,water:hydro*2,bump:0})
    }
  }
  function frame(elapsed){
    driver.clock+=elapsed
    frames++
    audio.update(driver,true)
    return audio.opponents[0]
  }
  const value=param=>audio.targets.get(param)
  const gain=layer=>layer?value(layer.gain):0
  const active=layer=>gain(layer)>0
  const pan=layer=>value(layer.balance)
  const tone=layer=>value(layer.cutoff)
  const sideLayer=index=>audio.sides[index].pressureRoad
  const opponent=corner=>audio.opponents[0].pressureRoad?.[corner]
  function angle(wheel,range){
    const along=(wheel.front?.5:-.5)*driver.car.base+range-audio.seat.advance
    return wheel.offset/Math.hypot(along,wheel.offset,audio.seat.height,range?1:0)
  }
  try{
    configure([])
    frame(.01);frame(.1)
    for(const wet of [false,true])for(const side of [0,1]){
      driver.settings.wet=wet
      const hydro=wet?.35:0
      for(const corner of [side,side+2]){
        configure({[corner]:.63},hydro)
        const before=frame(.15)
        check(active(sideLayer(side))&&!active(sideLayer(1-side)),'Player side mismatch')
        near(pan(sideLayer(side)),angle(driver.wheels[corner],0),'Player axle pan')
        check(!active(opponent(corner)),'Rival pressure arrived before emission')
        check(!active(before.sidewalls?.[corner]),'Rival sidewall arrived before emission')
        check(before.arrival<driver.clock,'Sound delay missing')
        frame(.075)
        check(active(opponent(corner)),'Rival wheel pressure missing')
        near(pan(opponent(corner)),angle(rival.wheels[corner],distance),'Rival axle pan')
        near(tone(opponent(corner)),tone(sideLayer(side)),'Co-moving pressure tone',.001)
        near(tone(audio.opponents[0].sidewalls[corner]),tone(audio.sidewalls[corner]),'Co-moving sidewall tone',.001)
        const playerLevel=gain(sideLayer(side)),otherLevel=gain(opponent(corner))
        configure({[corner]:.63},1)
        frame(.09);frame(.085)
        if(wet)check(!active(sideLayer(side))&&!active(opponent(corner)),'Full hydroplaning retained pressure noise')
        else{
          near(gain(sideLayer(side)),playerLevel,'Dry player hydro ignored')
          near(gain(opponent(corner)),otherLevel,'Dry rival hydro ignored')
        }
        configure({[corner]:.63},hydro)
        frame(.1);frame(.1)
        for(const owner of [driver,rival])owner.wheels[corner].airborne=true
        frame(.15)
        check(!active(sideLayer(side))&&active(opponent(corner)),'Airborne delay incorrect')
        frame(.06)
        check(!active(opponent(corner)),'Airborne rival remained audible')
        configure([]);frame(.14);frame(.14)
        check(!sideLayer(side)&&!opponent(corner),'Inactive layer retained')
      }
      configure({[side]:.74,[side+2]:.42},hydro)
      frame(.075);frame(.08)
      const front=pan(sideLayer(side))
      check(active(opponent(side))&&active(opponent(side+2)),'Both low pressure wheels must be independent')
      check(tone(opponent(side))<tone(opponent(side+2)),'Severe deflation should lower frequency')
      configure({[side]:.42,[side+2]:.74},hydro)
      frame(.13);frame(.09)
      check(Math.abs(pan(sideLayer(side)))<Math.abs(front),'Same-side pressure shift did not move rearward')
      check(tone(opponent(side))>tone(opponent(side+2)),'Rear pressure tone did not follow deflation')
      configure([]);frame(.15)
      check(!active(sideLayer(side))&&active(opponent(side)),'Repair bypassed propagation delay')
      check(active(audio.opponents[0].sidewalls[side]),'Sidewall repair bypassed propagation delay')
      frame(.07);frame(.15);frame(.15)
      check(!sideLayer(side)&&!opponent(side)&&!opponent(side+2),'Repair retained layers')
    }
    configure([.6,.6,.6,.6]);frame(.06);frame(.06)
    driver.settings.damage=false
    frame(.1);frame(.1)
    for(const side of [0,1])check(!active(sideLayer(side))&&!active(opponent(side))&&!active(opponent(side+2)),'Damage-off leak')
    driver.settings.damage=true
    frame(.08);frame(.08)
    const prior=audio.opponents[0].pressureRoad
    configure([]);frame(.55)
    check(prior.every(layer=>!layer),'Stale source after dropped frames')
    check(!audio.opponents[0].pressureRoad,'New voice reused retired pressure samples')
    driver.settings.wet=false
    const transitions=[]
    for(const enabled of [true,false]){
      configure(enabled?[.55]:[])
      const voice=frame(.15),emission=driver.clock
      check(active(sideLayer(0))===enabled,'Player change was delayed')
      for(let elapsed=0;elapsed<=55;elapsed++){
        if(elapsed)frame(.001)
        const arrived=voice.arrival>=emission
        const audible=enabled===arrived
        check(active(opponent(0))===audible,'Pressure onset did not match arrival')
        check(active(voice.sidewalls?.[0])===audible,'Sidewall onset did not match arrival')
        check(active(voice.leaks?.[0])===audible,'Leak onset did not match arrival')
        if(arrived){transitions.push(elapsed);break}
      }
    }
    check(transitions.length===2&&transitions.every(ms=>ms>=28&&ms<=38),'Unexpected delay at 12 m')
    configure([.64]);frame(.09);frame(.09)
    const playerGain=gain(sideLayer(0)),opponentGain=gain(opponent(0))
    for(const owner of [driver,rival])owner.wheels[0].pressureDrag=.052
    frame(.11);frame(.1)
    check(gain(sideLayer(0))<playerGain,'Player run-flat drag ignored')
    near(gain(opponent(0))/opponentGain,Math.sqrt(.052/.065),'Opponent run-flat drag')
    for(const id of [58,59]){
      const cvt=new Drive(path,cars.find(car=>car.id===id),{race:false,wet:false,damage:true,wear:true,cam:1})
      const {radius,finalDrive}=cvt.setup.variator
      cvt.speed=24;cvt.rev=.7
      const nominalRatio=Math.PI*radius*cvt.car.rpm/(30*finalDrive*cvt.speed)
      for(const corner of [0,1,2,3]){
        for(const wheel of cvt.wheels)wheel.rollingRadius=wheel.radius*(wheel.corner===corner?.94:1)
        const scale=corner<2?2/(1+1/.94):1
        near(rollingGearScale(cvt),scale,'CVT driven axle scale')
        for(const target of [.98,.995,1.01]){
          cvt.cvtRatio=nominalRatio*target*scale
          near(combustionDemand(cvt,cvt.speed),Math.min(1,Math.max(0,1-target)*115),'CVT limiter load')
        }
        cvt.cvtRatio=nominalRatio*.7
        const top=variableDrive(cvt,0,.7,false)
        near(cvt.speed/top,.7/scale,'CVT road speed and loaded ratio')
        cvt.rev=cvt.speed/top
        near(gearMesh(cvt,cvt.speed/scale,1),.7*cvt.car.rpm/60*6.8/scale,'CVT pitch corrected twice')
        cvt.reverseTime=.5;cvt.speed=-11
        near(combustionDemand(cvt,Math.abs(cvt.speed)),.5,'Reverse demand must follow road speed')
        cvt.reverseTime=0;cvt.speed=24
      }
    }
    const geared=new Drive(path,cars.find(car=>car.id===53),{race:false,wet:false,damage:true,wear:true,cam:1})
    geared.speed=24
    for(const wheel of geared.wheels)if(!wheel.front)wheel.rollingRadius=wheel.radius*.94
    const scaled=rollingGearScale(geared),front=geared.setup.drivenFront
    check(scaled<1,'Conventional gearbox scale was not applied')
    for(const wheel of geared.wheels){wheel.rimSpeed=geared.speed;wheel.rotationRate=geared.speed/wheel.rollingRadius}
    const shaft=front*axleSpeed(geared,0)+(1-front)*axleSpeed(geared,2)
    near(shaft,geared.speed/scaled,'Loaded drive shaft speed')
    const ratio=geared.setup.gears[0]
    near(gearMesh(geared,shaft,ratio),gearMesh(geared,geared.speed,ratio)/scaled,'Fixed ratio pitch corrected twice')
    return {checks,frames,onsetMs:transitions[0],repairMs:transitions[1]}
  }finally{audio.close()}
}

async function run(){
  const bundle=await build({
    stdin:{resolveDir:__dirname,contents:`
      import {Drive} from './drive.js'
      import {RaceAudio,combustionDemand,gearMesh,axleSpeed} from './audio.js'
      import {cars,tracks,route} from './catalog.js'
      import {rollingGearScale,variableDrive} from './transmission.js'
      window.fixture={Drive,RaceAudio,cars,tracks,route,combustionDemand,gearMesh,rollingGearScale,variableDrive,axleSpeed}
    `},
    plugins:[{name:'pressure-audio',setup(builder){
      builder.onLoad({filter:/[\\/]audio\.js$/},async({path})=>({contents:await readFile(path,'utf8')+'\nexport {RaceAudio,combustionDemand,gearMesh,axleSpeed}'}))
    }}],bundle:true,write:false,target:'es2022'
  })
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--autoplay-policy=no-user-gesture-required']})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    console.log('Player and rival pressure audio passed',await page.evaluate(pressureAudio))
  }finally{await browser.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1})
