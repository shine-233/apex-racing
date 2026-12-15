import {clamp,wrap} from './catalog.js'
import {roadFrame} from './road-frame.js'
import {boostFactor,frontDrive,rearCoupling} from './transmission.js'
import {pedalDemand,sampleRoad,wallClearance} from './drive.js'
import {driveSplit,drivetrainLoss} from './tyres.js'
import {concreteWall,paddedBarrier,roadHeight,speedwayWall} from './surface.js'
import {harborBanks,quaySpan,quayWave} from './harbor-wave.js'
import {abrasiveContact,brakeSteam,coveredSection,damagedFlow,gravelContact,kerbPeak,paverContact,rainfallWind,rainShelter,retainedWater,shelter,sprayWash,unpaved,waterFlux,wheelspin} from './weather-cover.js'
import {collisionComposite,contactWater,exposedTyre,frictionSpeed,glassStrain,grazeStrength,impactBody,impactMark,lampPower,oppositeContact,panelComposite,panelPulse,panelRattle,parallelTyre,plankContact,plankCooling,scrapeContact,scrapePulse,shoulderShare,tyreShoulder,vehicleImpactPoint,wallSlide,wallStrikeRise,wallStrikeSpeed} from './scrape.js'

function voiceProfile(car){
  const gt3Road=car.id===60||car.id===61,boxer=gt3Road||car.id===33||car.id===15||car.id===41
  const formula=car.type==='F',rotary=car.id===11
  const crossPlane=car.cyl===8&&![5,21,25,26,29,34].includes(car.id)
  const competition='FPGRCH'.includes(car.type)||car.id===33||gt3Road
  const pulses=rotary?8:car.cyl
  return {boxer,gt3Road,formula,rotary,crossPlane,competition,pulses,
    banks:crossPlane?'01101001':car.id===41?'0011':'0101010101010101',
    brightness:rotary?1.44:formula?1.38:gt3Road?1.06:boxer?1.14:crossPlane?0.79:competition?1.03:0.84,
    balance:crossPlane?0.13:boxer?0.24:formula?0.46:0.38,
    level:formula?0.91:gt3Road?.92:competition?1:0.72}
}

function cycleWave(context,profile,bank,offset=0){
  const real=new Float32Array(161),imaginary=new Float32Array(161)
  const {pulses,banks,brightness,balance,rotary,boxer}=profile
  for(let harmonic=1;harmonic<real.length;harmonic++){
    const order=harmonic/pulses
    const envelope=Math.exp(-order/(brightness*(bank===2?6.7:3.7)))/Math.sqrt(0.43+order)
    for(let event=0;event<pulses;event++){
      const side=Number(banks[event]),variation=Math.sin(2.31*event+0.43)
      const delay=(side-0.5)*(boxer?0.073:0.026)+variation*(rotary?0.004:0.013)
      const phase=Math.PI*2*order*(event+delay+offset)+Math.atan(order*0.78)
      const weight=bank===2?Math.min(1,order*0.42):side===bank?1:balance
      const strength=weight*envelope*(1+variation*0.084)/pulses
      real[harmonic]+=strength*Math.cos(phase)
      imaginary[harmonic]-=strength*Math.sin(phase)
    }
  }
  return context.createPeriodicWave(real,imaginary)
}

function rimWave(context){
  const real=new Float32Array(29),imaginary=new Float32Array(29)
  for(let harmonic=1;harmonic<real.length;harmonic++){
    const gain=harmonic**1.25*Math.exp(-harmonic*.29)
    real[harmonic]=gain*(1-.38*Math.cos(harmonic*.58))
    imaginary[harmonic]=-.38*gain*Math.sin(harmonic*.58)
  }
  return context.createPeriodicWave(real,imaginary)
}

function hydraulicWave(context){
  const real=new Float32Array(27),imaginary=new Float32Array(27)
  for(let harmonic=1;harmonic<real.length;harmonic++){
    const pressure=harmonic**2*Math.exp(-harmonic*.31)
    const returnStroke=harmonic*2.52
    real[harmonic]=pressure*(1-.46*Math.cos(returnStroke))
    imaginary[harmonic]=-.46*pressure*Math.sin(returnStroke)
  }
  return context.createPeriodicWave(real,imaginary)
}

function flatWave(context,phase){
  const tread=phase!=null
  const cosine=new Float32Array(tread?7:13),sine=new Float32Array(cosine.length)
  let weight=1
  for(let harmonic=1;harmonic<cosine.length;harmonic++){
    weight*=(7-harmonic)/(6+harmonic)
    const compression=tread?weight:Math.exp(-.074*harmonic*harmonic)
    const rebound=.35*harmonic
    const angle=(phase??0)*harmonic
    cosine[harmonic]=compression*(Math.cos(angle)-Math.cos(angle-rebound))
    sine[harmonic]=compression*(Math.sin(angle-rebound)-Math.sin(angle))
  }
  return context.createPeriodicWave(cosine,sine)
}

function transmittedEngine(voice,clock,delay,output,reset){
  const history=voice.history??=new Float64Array(128*3)
  if(reset){voice.cursor=0;voice.samples=0;voice.sourceStart=clock}
  if(clock!==voice.lastClock||reset){
    voice.cursor=(voice.cursor+3)%history.length
    voice.samples=Math.min(history.length/3,voice.samples+1)
  }
  const arrival=reset?clock-delay:Math.max(voice.arrival,clock-delay)
  voice.arrival=arrival
  voice.arrived=arrival>=voice.sourceStart
  let index=voice.cursor
  history[index]=clock;history[index+1]=voice.rev;history[index+2]=output
  for(let sample=1;sample<voice.samples;sample++){
    const previous=index===0?history.length-3:index-3
    if(history[previous]<=arrival){
      const fraction=clamp((arrival-history[previous])/(history[index]-history[previous]))
      voice.older=previous;voice.newer=index;voice.blend=fraction
      voice.heardRev=history[previous+1]+fraction*(history[index+1]-history[previous+1])
      return history[previous+2]+fraction*(history[index+2]-history[previous+2])
    }
    index=previous
  }
  voice.older=index;voice.newer=index;voice.blend=0
  voice.heardRev=history[index+1]
  return history[index+2]
}

const rearMotorHeight=32
const brakeFadeChannel=rearMotorHeight+1
const steamChannels=brakeFadeChannel+1
const sprayChannels=steamChannels+6
const squealChannels=sprayChannels+6
const treadChannels=squealChannels+6
const kerbChannels=treadChannels+2
const yawRateChannel=kerbChannels+6
const gearboxChannels=yawRateChannel+1
const tiltChannels=gearboxChannels+6
const wheelStride=10
const discRiseChannel=tiltChannels+2
const turboChannels=discRiseChannel+1
const plankChannels=turboChannels+2
const scrapeRiseChannel=plankChannels+2
const exhaustChannels=scrapeRiseChannel+1
const scrapeWallChannel=exhaustChannels+3
const roadChannels=scrapeWallChannel+1
const opponentLayers=['engine','wake','scrape','brake','motor','frontMotor','gearbox','steam','spray','squeal','kerb','turbine','plank']

function transmittedRoad(voice,channel,value,blend=voice.blend){
  const history=voice.roadHistory??=new Float32Array(voice.history.length/3*roadChannels)
  const older=voice.older/3*roadChannels+channel,newer=voice.newer/3*roadChannels+channel
  history[voice.cursor/3*roadChannels+channel]=value
  return history[older]+blend*(history[newer]-history[older])
}

function scrapeBlend(voice,sign){
  const {roadHistory,older,newer,cursor,history,blend}=voice
  roadHistory[cursor/3*roadChannels+scrapeWallChannel]=sign
  const from=roadHistory[older/3*roadChannels+scrapeWallChannel]
  const to=roadHistory[newer/3*roadChannels+scrapeWallChannel]
  const gap=history[newer]-history[older]>contactWindow
  const mix=gap?Math.floor(blend):from*to<0?Math.round(blend):blend
  const age=voice.arrival-history[mix===1?newer:older]
  voice.heardWall=age>contactWindow?0:Math.sign(from+mix*(to-from))
  return mix
}

function transmittedWheel(voice,corner,pulse,leak,hub,rise){
  const {history,blend}=voice
  const tracks=voice.wheelHistory??=[]
  const track=tracks[corner]??=new Float32Array(history.length/3*wheelStride)
  const current=voice.cursor/3*wheelStride
  const older=voice.older/3*wheelStride,newer=voice.newer/3*wheelStride
  track[current]=pulse.rim
  track[current+1]=pulse.flex
  track[current+2]=pulse.rate*(pulse.rim+pulse.flex+pulse.flat)
  track[current+3]=pulse.phase??0
  track[current+4]=pulse.contact
  track[current+5]=pulse.flat
  track[current+6]=leak
  track[current+7]=hub
  track[current+8]=pulse.spot
  track[current+9]=rise
  const back=1-blend
  pulse.rim=back*track[older]+blend*track[newer]
  pulse.flex=back*track[older+1]+blend*track[newer+1]
  pulse.flat=back*track[older+5]+blend*track[newer+5]
  pulse.rate=(back*track[older+2]+blend*track[newer+2])/(pulse.rim+pulse.flex+pulse.flat||1)
  pulse.leak=back*track[older+6]+blend*track[newer+6]
  pulse.hub=back*track[older+7]+blend*track[newer+7]
  pulse.rise=back*track[older+9]+blend*track[newer+9]
  const previous=track[older+4],next=track[newer+4]
  const changedSpot=previous&&previous===next&&track[older+8]!==track[newer+8]
  const useOlder=changedSpot?blend<1:blend<.5
  pulse.contact=useOlder?previous:next
  pulse.spot=track[(useOlder?older:newer)+8]
  if(!pulse.contact)pulse.phase=undefined
  else if(previous===next&&!changedSpot)pulse.phase=back*track[older+3]+blend*track[newer+3]
  else{
    const span=history[voice.newer]-history[voice.older]
    const side=useOlder?older:newer
    const rate=track[side+2]/(track[side]+track[side+1]+track[side+5]||1)
    pulse.phase=track[side+3]+(useOlder?blend:blend-1)*span*2*Math.PI*rate
  }
}

function travelDelay(voice,clock,listener,deltaX,deltaY,deltaZ,fallback){
  const {history,roadHistory}=voice
  let index=voice.cursor,recent=0
  for(let sample=0;sample<voice.samples;sample++){
    const age=clock-history[index],offset=index/3*roadChannels+22
    index=index?index-3:history.length-3
    if(age<=recent)continue
    const east=roadHistory[offset]-listener.worldX,height=roadHistory[offset+1]-listener.worldY,south=roadHistory[offset+2]-listener.worldZ
    if((343*age)**2>=east*east+height*height+south*south){
      const gap=deltaX**2+deltaY**2+deltaZ**2-(343*recent)**2
      if(gap<=0)return recent
      const span=age-recent
      const rateX=(east-deltaX)/span,rateY=(height-deltaY)/span,rateZ=(south-deltaZ)/span
      const spread=343**2-rateX**2-rateY**2-rateZ**2
      const radial=343**2*recent-deltaX*rateX-deltaY*rateY-deltaZ*rateZ
      const root=Math.sqrt(Math.max(0,radial**2+spread*gap))
      if(radial>=0&&root+radial>0)return recent+clamp(gap/(root+radial),0,span)
      if(spread>0)return recent+clamp((root-radial)/spread,0,span)
      return clamp(fallback,recent,age)
    }
    deltaX=east;deltaY=height;deltaZ=south;recent=age
  }
  return Math.max(Math.sqrt(deltaX*deltaX+deltaY*deltaY+deltaZ*deltaZ)/343,fallback)
}

function motorRatio(setup,gear,previous,remaining){
  const {gears,shiftTime}=setup
  const target=gears[gear]??1,from=gears[previous]
  if(!from||from===target||!(remaining>0&&shiftTime>0))return target
  const elapsed=clamp(shiftTime-remaining,0,shiftTime)
  const progress=Math.expm1(-28*elapsed)/Math.expm1(-28*shiftTime)
  return 1/((1-progress)/from+progress/target)
}

function opponentEngine(voice,rival,sim,fresh,delay){
  const {clock,setup,car}=sim
  const {gears,gearbox,shiftTime,shiftTorque}=setup
  const coupled=Number.isFinite(rival.throttle)&&Number.isInteger(rival.gear)&&rival.gear>0&&rival.gear<=gears.length&&Number.isFinite(rival.rev)&&Number.isFinite(rival.shift)
  const fraction=rival.speed*3.6/car.limit
  const grip=car.grip*(sim.settings.wet?.73:1)
  const peak=(rival.pace??1)*Math.min(car.mass*grip*6.1,car.hp*639/Math.max(6,rival.speed))
  const load=rival.braking?0:clamp((rival.tractionForce??0)/Math.max(1,peak))
  const automatic=gearbox==='street'||gearbox==='auto8'
  const redline=setup.torque?.984:.973
  const up=automatic?.36+(redline-.36)*load*(.26+.74*load):redline
  const down=automatic?up*0.814:0.858
  let gear=voice.gear??0
  const elapsed=clock-voice.lastClock
  const reset=fresh||!Number.isFinite(elapsed)||elapsed>0.4
  const shiftSpan=reset?0:clamp(voice.shiftEnd-voice.lastClock,0,elapsed)
  if(reset)voice.pops=null
  if(coupled){
    gear=rival.gear-1
    if(reset||gear!==voice.gear){
      const midShift=reset&&rival.shift>0&&gears.length===2
      voice.shiftFrom=midShift?1-gear:reset?gear:voice.gear
    }
    voice.shiftEnd=clock+Math.max(0,rival.shift)
  }else if(reset){
    gear=0
    while(gear<gears.length-1&&fraction>gears[gear]*up)gear++
    voice.shiftEnd=clock
  }else if(elapsed>0&&clock>=voice.shiftEnd){
    if(gear<gears.length-1&&fraction>gears[gear]*up&&(load>.04||voice.rev>.985))gear++
    else if(gear>0&&fraction<gears[gear-1]*down){
      gear--
      if(gearbox==='auto8'&&load>.88){
        while(gear>0&&fraction<gears[gear-1]*down)gear--
      }
    }
    if(gear!==voice.gear){voice.shiftFrom=voice.gear;voice.shiftEnd=clock+shiftTime}
  }
  const variable=gearbox==='cvt',changing=clock<voice.shiftEnd
  if(reset)voice.gearStart=clock
  else if(gear!==voice.gear){
    voice.gearStart=changing?Math.max(voice.lastClock,voice.shiftEnd-shiftTime):clock
  }
  const ratio=variable?clamp(fraction/(0.27+0.671*load),0.227,1.028):gears[gear]
  voice.motorRatio=motorRatio(setup,gear,voice.shiftFrom,voice.shiftEnd-clock)
  const throttle=coupled?clamp(rival.throttle):combustionLoad(rival,load)*clamp(rival.speed/3)
  const closing=(voice.opening??0)-throttle
  voice.exhaustCut=voice.exhaustLift=voice.vent=0
  if(!reset&&car.cyl&&elapsed>0&&elapsed<=contactWindow){
    const previous=voice.exhaustLoad??0
    if(!variable&&gear>voice.gear&&voice.rev>.56&&previous>.36&&changing){
      voice.exhaustCut=previous*(1-shiftTorque)
    }else if(!changing&&gear===voice.gear&&closing>.36&&previous>.36&&voice.rev>.45&&clock>=(voice.nextPop??0)){
      voice.exhaustLift=previous*voice.rev
      voice.nextPop=clock+.37
    }
  }else if(reset)voice.nextPop=0
  if(reset||elapsed>0)voice.opening=voice.exhaustLoad=throttle
  const electric=rival.energy?.type==='EV'
  const split=electric?rival.energy.frontShare:rival.energy?.type==='ERS'?0:rival.driveSplit??setup.drivenFront??0
  const front=split>0?axleSpeed(rival,0):0,rear=split<1?axleSpeed(rival,2):0
  let fractionRev,output
  if(electric){
    motorSpeeds(voice,rival,front,rear,voice.motorRatio)
    fractionRev=(split*voice.frontRotation+(1-split)*voice.rearRotation)*60/car.rpm
    const motion=split*voice.frontMotion+(1-split)*voice.rearMotion
    output=.043*motion
  }else{
    fractionRev=(split*front+(1-split)*rear)*3.6/(car.limit*ratio)
    output=(0.047+0.086*throttle)*(changing?0.39+0.61*shiftTorque:1)
  }
  const target=clamp(fractionRev,car.cyl?0.114+throttle*(setup.torque?0.414:0.319):0,1)
  voice.rev=coupled?clamp(rival.rev):reset||electric?target:voice.rev+(target-voice.rev)*(1-Math.exp(-elapsed*(changing?28:42)))
  if(setup.turbo&&car.cyl){
    const charger=voice.charger??={}
    if(reset){charger.boost=charger.turbine=0;charger.nextVent=0}
    const before=charger.boost
    charger.setup=setup;charger.rev=voice.rev
    let pressure
    if(coupled&&Number.isFinite(rival.boost)){
      charger.boost=clamp(rival.boost)
      charger.turbine=Number.isFinite(rival.turbine)?clamp(rival.turbine):charger.boost
      pressure=1-setup.turbo[1]*(1-charger.boost)
    }else{
      if(shiftSpan>0){
        charger.shift=shiftSpan
        boostFactor(charger,shiftSpan,throttle)
      }
      charger.shift=0
      pressure=boostFactor(charger,reset?Math.max(.45,setup.turbo[0]*1.75)*8:elapsed-shiftSpan,throttle)
    }
    output-=.086*throttle*(1-pressure)*(changing?.39+.61*shiftTorque:1)
    if(reset||elapsed>0)voice.exhaustLoad*=pressure
    if(!reset&&elapsed>0&&elapsed<=contactWindow&&closing>.36&&voice.rev>.45&&clock>=charger.nextVent){
      voice.vent=clamp(before-setup.turbo[3])*clamp(closing*1.2)
      if(voice.vent>.045)charger.nextVent=clock+.37
    }
  }
  const meshFront=electric&&gears.length>1?0:split
  const meshSpeed=meshFront*front+(1-meshFront)*rear
  const drag=car.cyl?overrunLoad(car,voice.rev,Math.abs(rival.speed),throttle):0
  output+=.017*drag*(changing?shiftTorque:1)
  voice.meshPitch=gearMesh(sim,meshSpeed,voice.motorRatio,gear,voice.rev,false)
  voice.meshLoad=clamp(meshSpeed/20)*(.48+load+drag)*(.42+.58*(changing?shiftTorque:1))
  voice.meshStation=car.base*(meshFront-.5)
  voice.meshHeight=meshFront*axleHeight(rival.wheels,0)+(1-meshFront)*axleHeight(rival.wheels,2)
  const transmitted=transmittedEngine(voice,clock,delay,output,reset)
  if(reset&&clock===0&&sim.started===false&&!rival.speed){
    voice.sourceStart=voice.arrival
    voice.arrived=true
  }
  voice.gear=gear;voice.lastClock=clock
  return transmitted
}

function combustionLoad(sim,load){
  const {energy,car}=sim
  if(energy?.type!=='ERS'||!load)return load
  const rated=car.hp*735.5
  const enginePeak=energy.road?.enginePeak??(rated-energy.peak)
  const rear=energy.road?.shared?1:1-(energy.frontSplit??0)
  const engineShare=energy.frontMotor?rear:rear*(1-energy.share)
  return clamp(load*engineShare*rated/enginePeak)
}

function combustionDemand(sim,speed){
  if(sim.reversing)return clamp((12-speed)/2)
  const fraction=speed*3.6/sim.car.limit
  if(!sim.setup.torque)return clamp((1-fraction)*91)
  const ratio=sim.setup.gears[sim.gear-1]??1
  return clamp((1-fraction/ratio)*115)*clamp((1.005-fraction)*109)
}

function engineBraking(sim,speed,pedal){
  if(sim.reversing||!sim.car.cyl)return 0
  return overrunLoad(sim.car,sim.rev,speed,pedal)
}

function overrunLoad(car,rev,speed,pedal){
  const drag=car.id===11?.145+.502*rev:.20+.78*rev
  return drag*clamp(speed/6)*(1-pedal)**2
}

function gearMesh(sim,speed,ratio,gear=sim.gear-1,rev=sim.rev,reverse=sim.reversing){
  const {gearbox,gears}=sim.setup
  if(!sim.car.cyl)return sim.car.finalDrive?axleRotation(sim,speed)*8:speed*15.3/ratio
  if(reverse)return speed*54.2
  if(gearbox==='cvt')return rev*sim.car.rpm/60*6.8
  const input=speed*3.6/(sim.car.limit*ratio)*sim.car.rpm/60
  const teeth=Math.round((gearbox==='modern'?10:12)+(gears[gear]??gears[0])*9)
  return input*teeth
}

function gearboxPan(seat,sim,front){
  if(!seat.mounted)return 0
  const height=front*axleHeight(sim.wheels,0)+(1-front)*axleHeight(sim.wheels,2)
  return interiorPan(seat,sim.car.base*(front-.5),0,height)
}

function wheelRotationRate(wheel){
  return wheel.rotationRate??(wheel.rimSpeed||0)/(wheel.rollingRadius??wheel.radius)
}

function treadSpeed(wheel,travel){
  if(!(wheel.radius>0)||wheel.rotationRate==null&&wheel.rimSpeed==null)return travel
  return Math.abs(wheelRotationRate(wheel))*wheel.radius
}

function axleSpeed(sim,first){
  const left=sim.wheels[first],right=sim.wheels[first+1]
  if(!left||!right||!(left.radius>0&&right.radius>0))return Math.abs(sim.speed)
  if(!Number.isFinite(left.rimSpeed)||!Number.isFinite(right.rimSpeed))return Math.abs(sim.speed)
  if(left.rotationRate==null&&right.rotationRate==null&&!left.hubSpeed&&!right.hubSpeed&&!left.rimSpeed&&!right.rimSpeed)return Math.abs(sim.speed)
  const separate=sim.energy?.type==='EV'?sim.energy.motors>=(first?3:4):!first&&sim.energy?.road?.motors===3
  const leftSpeed=wheelRotationRate(left)*left.radius,rightSpeed=wheelRotationRate(right)*right.radius
  if(!separate)return Math.abs((leftSpeed+rightSpeed)*.5)
  const index=first&&sim.energy.motors===3?1:first
  const torque=sim.energy.motorTorque
  const leftTorque=Math.abs(torque?.[index]||0),rightTorque=Math.abs(torque?.[index+1]||0)
  const share=leftTorque+rightTorque?leftTorque/(leftTorque+rightTorque):.5
  return Math.abs(leftSpeed)*share+Math.abs(rightSpeed)*(1-share)
}

function axleRotation(sim,tread,ratio=1){
  const {car}=sim
  if(car.finalDrive)return Math.min(car.rpm/60,tread*car.finalDrive/(2*Math.PI*car.wheels[0][2]))
  return clamp(tread*3.6/(car.limit*ratio),0,1.1)*car.rpm/60
}

function motorSpeeds(voice,sim,frontSpeed,rearSpeed,rearRatio){
  voice.frontRotation=axleRotation(sim,frontSpeed)
  voice.rearRotation=axleRotation(sim,rearSpeed,rearRatio)
  voice.frontMotion=clamp(frontSpeed/3)*clamp(voice.frontRotation/8)
  voice.rearMotion=clamp(rearSpeed/3)*clamp(voice.rearRotation/8)
}

function electricSplit(sim,drivePower,regenPower,voice){
  const {energy,wheels}=sim
  const {motorTorque,road,frontMotor}=energy
  const driving=drivePower*.094,recovering=regenPower*.085
  const total=driving+recovering
  voice.electricGain=total*(energy.type==='EV'?1:.38)
  voice.rearLoad=0
  const recoveryMix=recovering/(total||1)
  voice.frontHarmonics=voice.rearHarmonics=12-4*recoveryMix
  if(energy.type!=='EV'&&!road)return frontMotor?1:0
  if(road&&!road.front)return 0
  if(driving||recovering){
    let frontDrive=0,rearDrive=0,frontRegen=0,rearRegen=0
    for(const wheel of wheels){
      const recovery=Math.abs((wheel.recoveryForce||0)*(wheel.signedSpeed||0))
      const output=wheel.shaftPower||0
      if(wheel.front){frontDrive+=output;frontRegen+=recovery}
      else{rearDrive+=output*(road?energy.share:1);rearRegen+=recovery}
    }
    if((!driving||frontDrive+rearDrive)&&(!recovering||frontRegen+rearRegen)){
      const driveShare=frontDrive/(frontDrive+rearDrive||1)
      const regenShare=frontRegen/(frontRegen+rearRegen||1)
      voice.rearLoad=drivePower*(1-driveShare)+regenPower*(1-regenShare)
      const frontRecovery=regenShare*recovering,rearRecovery=(1-regenShare)*recovering
      voice.frontHarmonics=12-4*frontRecovery/(frontRecovery+driveShare*driving||1)
      voice.rearHarmonics=12-4*rearRecovery/(rearRecovery+(1-driveShare)*driving||1)
      return (driveShare*driving+frontRecovery)/total
    }
  }
  const frontCount=road?road.motors-1:energy.motors===4?2:1
  let front=0,rear=0
  for(let index=0;index<(motorTorque?.length??0);index++){
    if(index<frontCount)front+=Math.abs(motorTorque[index])
    else rear+=Math.abs(motorTorque[index])
  }
  const share=front+rear?front/(front+rear):energy.frontShare??energy.frontSplit??0
  voice.rearLoad=(drivePower+regenPower)*(1-share)
  return share
}

function electricPower(energy){
  const maximum=energy.type==='EV'?Math.min(energy.dischargeLimit,energy.peak/.905):energy.peak/.93
  return Math.sqrt(clamp(energy.driveKW*1000/maximum))
}

function recoveredPower(energy){
  return Math.sqrt(clamp(energy.regenKW*1000/energy.recovery))
}

function groundSpeed(sim,wheel){
  return Math.hypot(sim.speed-wheel.offset*sim.yawRate,sim.lat+wheel.arm*sim.yawRate)
}

function groundLoad(wheel){
  return wheel.airborne||!(wheel.load>0)?0:Math.sqrt(clamp(wheel.load/wheel.staticLoad,0,1.6))
}

function brakeFade(system,wheel){
  const heat=clamp((wheel.brakeTemp-system.fade)/system.range)
  return heat*heat*(3-2*heat)
}

function brakeTone(speed,heat,fade,film){
  return (1840+speed*6.4+heat*185+fade*438)*(1-.16*film)
}

function rollingGain(settings,wheel){
  if(settings.damage===false||!wheel.pressureLoss)return 1
  return Math.sqrt(1+.065*wheel.pressureLoss**2/.0134)
}

function escapingAir(settings,wheel,speed){
  if(settings.damage===false||!(wheel.leakRate>0)||!(wheel.pressureKPa>0))return 0
  const remaining=Math.max(0,.84*(wheel.charge-101.325/(wheel.gasTemp+273.15))-wheel.lostCharge)
  const flex=1+.4*clamp(speed/42)*clamp(wheel.load/wheel.staticLoad)
  return Math.sqrt(clamp(remaining*wheel.leakRate*flex/.04)*clamp(wheel.pressureKPa/210))
}

function wheelPulses(state,settings,wheel,load){
  const damage=settings.damage===false?0:clamp(((wheel.rimDamage||0)-.12)/.73)
  const loss=settings.damage!==false&&wheel.leakRate>0?clamp((wheel.pressureLoss-.12)/.72):0
  const flat=settings.wear===false?0:clamp(((wheel.flatSpot||0)-.025)/.975)
  state.rate=state.rim=state.flex=state.flat=0
  state.phase=undefined
  state.contact=0
  state.spot=0
  if(!load||!damage&&!loss&&!flat)return
  const rate=Math.abs(wheelRotationRate(wheel))/(2*Math.PI)
  const support=load*(1-.45*(wheel.hydro||0))
  const gain=support*clamp((rate-1.7)/7.4)
  const flatMotion=clamp(Math.abs(wheel.rimSpeed||0)/4)
  state.rate=rate
  state.rim=damage*gain*(1-.62*loss)
  const contact=support*(1-.65*unpaved(wheel))
  state.flex=contact*loss*clamp((rate-.7)/4.5)
  state.flat=contact*flat*flatMotion
  if(flat&&flatMotion&&Number.isFinite(wheel.spin)&&Number.isFinite(wheel.flatAngle)){
    const direction=Math.sign(wheel.rimSpeed)
    state.spot=wrap(wheel.flatAngle,2*Math.PI)
    state.phase=(wheel.flatAngle-wheel.spin)*direction
    state.contact=direction*(1+(wheel.landingSerial||0))
  }
}

function wheelContact(owner,wheel){
  const wheels=owner.contactWheels??=[]
  const contact=wheels[wheel.corner]
  if(contact?.wheel===wheel)return contact
  return wheels[wheel.corner]={wheel,linked:false}
}

function rimImpact(owner,sim,wheel,load,fresh){
  const contact=wheelContact(owner,wheel)
  const peak=owner.rival?0:Math.max(wheel.rimStrikePeak||0,wheel.rimSoundClock===sim.clock?wheel.rimSoundPeak||0:0)
  const strike=sim.settings.damage!==false&&load?Math.max(wheel.rimStrike||0,peak):0
  if(strike<.035)contact.rimContact=false
  if(strike<=.08||contact.rimContact)return 0
  contact.rimContact=true
  if(fresh||contact.linked===false||sim.clock<=(contact.nextRim??0))return 0
  contact.nextRim=sim.clock+.083
  return clamp(strike*load)
}

function landingPressure(wheel){
  return clamp((wheel.load/wheel.staticLoad-.36)*.76+Math.max(0,wheel.bumpVelocity||0)*.32+Math.max(0,wheel.velocity||0)*.48)
}

function kerbEntry(owner,wheel,level,travel,fresh){
  const contact=wheelContact(owner,wheel)
  if(level<.14)contact.onKerb=false
  if(level<=.39||contact.onKerb)return 0
  contact.onKerb=true
  return fresh||!contact.linked||travel<=4?0:clamp(level)*clamp(travel/19)
}

function airborneDuration(flight,elapsed){
  return flight?flight+Math.max(0,elapsed-1/120):Math.min(elapsed*.5,.032)
}

function touchdown(voice,wheel,clock,fresh){
  const state=wheelContact(voice,wheel)
  const elapsed=clock-state.clock,serial=wheel.landingSerial??0
  const linked=!fresh&&elapsed>=0&&elapsed<=contactWindow&&serial>=state.serial
  const landed=linked&&serial>state.serial
  if(!linked||landed||wheel.airborne)state.onKerb=state.rimContact=false
  state.linked=linked
  state.clock=clock;state.serial=serial
  if(!linked)state.flight=state.nextRim=0
  if(wheel.airborne){
    if(linked)state.flight+=elapsed
    return 0
  }
  const flight=state.flight
  state.flight=0
  if(!landed||!(wheel.load>0))return 0
  return landingPressure(wheel)*Math.sqrt(clamp(airborneDuration(flight,elapsed)/.075))
}

function suspensionLimit(owner,wheel,sim){
  const state=wheelContact(owner,wheel)
  const now=sim.clock,elapsed=now-state.stopClock
  const rebound=wheel.compression<0,stop=wheel.stop||0
  const direction=rebound?-1:1
  const linked=state.linked&&elapsed>0&&elapsed<=contactWindow
  const speed=linked?Math.max(direction*(wheel.compression-state.travel)/elapsed,direction*wheel.velocity,0):0
  state.stopClock=now;state.travel=wheel.compression
  if(!state.linked)state.until=0
  if(!state.linked||stop<.16||direction!==state.direction)state.engaged=false
  state.direction=direction
  if(stop<=.56||state.engaged)return 0
  state.engaged=true
  if(!linked||now<state.until||!rebound&&(!wheel.load||wheel.airborne))return 0
  const damage=sim.settings.damage===false?0:wheel.suspensionDamage||0
  const rate=sim.setup.rate,travel=sim.setup.travel
  const springMass=wheel.staticLoad/9.81
  const damping=2*Math.sqrt(springMass*rate)*(rebound?.79:.57)
  const force=.28*rate*travel*stop**2+damping*speed
  const impulse=clamp(force/wheel.staticLoad)*clamp(speed/.21)
  if(impulse<.035)return 0
  state.until=now+.16
  return impulse*(rebound?.47:.86)*(1+.23*damage)
}

function tyreFriction(state,sim,wheel,travel,spin,rival=null,pace=sim.speed,drift=sim.lat){
  state.scrub=state.squeal=state.locking=state.spinning=0
  if(wheel.airborne||!(wheel.load>0))return
  const hub=Math.abs(wheel.hubSpeed||0),rim=Math.abs(wheel.rimSpeed||0)
  const angle=Math.abs(wheel.slipAngle||0)
  const yawRate=(rival||sim).yawRate??0
  const forward=pace-wheel.offset*yawRate,right=drift+wheel.arm*yawRate
  const sine=Math.sin(wheel.steer??0),cosine=Math.cos(wheel.steer??0)
  const cross=Math.abs(right*cosine-forward*sine)
  const lateral=rival?wheel.forceLat||0:(wheel.forceLat||0)*cosine-(wheel.forceLong||0)*sine
  const capacity=(wheel.capacity??wheel.load)*(sim.setup.lateralGrip??1)
  const stress=clamp(Math.abs(lateral)/Math.max(1,capacity))
  const bend=clamp((stress-.55)/.41)*clamp((angle-.025)/.055)*clamp((cross-.16)/1.8)
  const slide=clamp((angle-.083)*5.5)*clamp((cross-.2)/2.7)
  const sideways=clamp((cross-.34*hub-.65)/6)
  const lock=wheelLock(wheel)*clamp((hub-.22)/5.78)
  const reversed=wheel.rimSpeed*wheel.hubSpeed<0
  const landing=wheel.releaseDirection?0:Math.max(0,Math.sign(wheel.rimSpeed||0)*(wheel.landingSlip||0))
  const excess=rim-(reversed?0:hub)-landing
  const flare=clamp((excess-.11*hub-.45)/9)
  const spinning=Math.max(flare,spin*clamp((excess-.1*hub)/2))
  const patch=Math.max(travel,rim)
  const difference=Math.abs((wheel.rimSpeed||0)-(wheel.hubSpeed||0))
  const relative=Math.hypot(cross,difference)
  const residual=Math.min(wheel.slip||0,clamp((patch-.25)/5.75),clamp((relative-.14)/1.7))
  const counterSlip=reversed?clamp((difference-.32)/7):0
  const skid=Math.max(slide,sideways,lock,spinning,residual,counterSlip)
  const total=Math.max(.08,lock+spinning+Math.max(slide,sideways,bend*.25,residual-lock-spinning))
  state.locking=lock/total
  state.spinning=spinning/total
  state.scrub=Math.max(.27*bend,skid)
  state.squeal=Math.max(.12*bend,skid**1.3)
}

function tyrePitch(state,travel,heated){
  return 725+clamp(travel/84)*199-state.scrub*154-112*state.locking+217*state.spinning-51*heated
}

function rubLevel(state,loose,heated){
  return state.scrub*(1+.39*state.locking+.13*heated)*(1-.54*loose)
}

function shoulderHeat(wheel,optimum){
  const spread=((wheel.innerTemp??wheel.temperature)-(wheel.outerTemp??wheel.temperature))*.5
  const rubber=wheel.temperature+spread*(wheel.shoulderBias??0)
  return clamp((rubber-optimum+12)/55)
}

function squealGrip(wheel,loose,locking,wet){
  const compound=wheel.wetTyre?.53:1.12
  const film=(wet?.wetness||0)*(1-loose)
  const dirt=(wheel.dirt||0)*(1-loose)
  return (compound+loose*(.14-compound))*(1-.45*locking)*(1-.27*film-.23*dirt)
}

function churnSpeed(wheel,travel,spin){
  return travel+spin*Math.max(0,Math.abs(wheel.rimSpeed||0)-travel)
}

function tunnelWater(state,track,station,travel,elapsed,after){
  if(!Number.isFinite(station)){state.waterStation=undefined;return}
  const start=state.waterStation,span=station-start
  const before=state.cover
  const spray=state.spray,steam=state.steam,wetness=state.wetness
  if(start!==undefined&&span!==0&&before!==after&&Math.abs(span)<=travel*elapsed*1.7+.69){
    const count=Math.min(16,Math.ceil(Math.abs(span)))
    const threshold=state.influx&&elapsed>0?1-state.entryAge/elapsed:Infinity
    let weight=0,previous=0
    for(let index=1;index<=count;index++){
      const cover=index===count?after:shelter(track,start+span*index/count)
      const progress=clamp((cover-before)/(after-before))
      if(previous<threshold&&progress>=threshold){
        const crossing=(index-1+(threshold-previous)/(progress-previous))/count
        state.entryAge=elapsed*(1-crossing)
      }
      weight+=(previous+progress)*.5
      previous=progress
    }
    weight/=count
    state.spray=state.lastSpray+(spray-state.lastSpray)*weight
    state.steam=state.lastSteam+(steam-state.lastSteam)*weight
    state.wetness=state.lastWetness+(wetness-state.lastWetness)*weight
  }
  state.waterStation=station;state.cover=after
  state.lastSpray=spray;state.lastSteam=steam;state.lastWetness=wetness
}

function waterTurns(state,wheel,elapsed){
  const previous=state.rotation,current=wheel.spin
  const start=state.rotationRate,end=wheelRotationRate(wheel)
  state.rotation=current
  state.rotationRate=end
  if(!(elapsed>0&&elapsed<=contactWindow))return 0
  if(start*end<0)return elapsed*(start*start+end*end)/(4*Math.PI*(Math.abs(start)+Math.abs(end)))
  if(Number.isFinite(previous)&&Number.isFinite(current))return Math.abs(current-previous)/(2*Math.PI)
  return Math.abs(end)*elapsed/(2*Math.PI)
}

function discHiss(state,wheel,elapsed,direct,flux){
  const previousFilm=state.rotorFilm,previous=state.discWater
  const film=state.rotorFilm=wheel.rotorFilm>.0001?clamp(wheel.rotorFilm):0
  if(!(wheel.brakeTemp>100&&elapsed>0)||!previous&&!flux&&previousFilm<=film){
    state.discWater=0
    return 0
  }
  const drying=clamp((wheel.brakeTemp-60)/100)*3.1
  const wipe=clamp((wheel.brakeHeat||0)/(wheel.staticLoad*12))*14
  const loss=.08+Math.abs(wheel.rollingSpeed||0)*.019+drying+wipe
  const evaporated=Math.max(0,previousFilm-film)*drying/loss
  const rinse=direct*clamp(flux/3)*6,exchange=loss+rinse
  const stored=previous+(rinse/exchange-previous)*-Math.expm1(-elapsed*exchange)
  state.discWater=stored>.002?stored:0
  return 11/14*clamp((wheel.brakeTemp-100)/95)*clamp(3*evaporated/elapsed+(previous+stored)*.5)
}

function steamPitch(wheel){
  const heat=clamp(((wheel.brakeTemp||0)-100)/475)
  const ventilation=clamp(Math.abs(wheel.rollingSpeed||0)/48)*(1-.3*clamp(wheel.suspensionDamage||0))
  return 3620+1170*heat+680*ventilation
}

function wetWheel(state,wheel,travel,load,spin,loose,clock,reset,track,wearEnabled){
  const elapsed=clock-state.clock,serial=wheel.landingSerial??0
  const station=wheel.waterStation
  const displaced=(!elapsed||load&&state.grounded)&&Number.isFinite(station)&&Number.isFinite(state.station)&&
    Math.abs(station-state.station)>Math.max(travel,state.travel)*elapsed*1.7+.69
  const linked=!reset&&!displaced&&state.wheel===wheel&&elapsed>=0&&elapsed<=contactWindow&&serial>=state.landingSerial
  if(linked&&elapsed===0&&state.landingSerial===serial){
    state.influx=state.landing=0
    return
  }
  state.station=station;state.travel=travel
  const tunnel=track.id==='MC'&&Number.isFinite(station)
  const cover=tunnel?shelter(track,station):0
  const exposure=(1-cover)/(1-.9*cover)
  const depth=wheel.water*exposure
  if(!linked){
    state.wheel=wheel
    state.grounded=false;state.flight=0;state.airborne=false;state.pool=depth>1.07
    state.film=state.discWater=state.rotorFilm=0
  }
  const landed=linked&&serial>state.landingSerial
  const resumedFlight=landed&&(state.grounded||state.airborne)
  state.airborne=wheel.airborne
  const before=state.grounded&&!landed?state.depth:undefined
  state.depth=depth
  state.entryAge=0
  if(!state.grounded||state.landingSerial!==serial)state.waterStation=undefined
  state.landingSerial=serial
  state.clock=clock
  state.spray=state.spin=state.influx=state.landing=0
  state.wetness=0
  const turns=waterTurns(state,wheel,linked?elapsed:0)
  const hub=Math.abs(wheel.hubSpeed||0),rim=Math.abs(wheel.rimSpeed||0)
  const steam=load&&loose<1&&depth?brakeSteam(wheel,clock)*exposure:0
  if(load)state.spin=clamp((rim-(wheel.rimSpeed*wheel.hubSpeed<0?0:hub)-1.4)/10)
  const flux=steam?waterFlux(wheel,Math.max(travel,state.spin*rim),load)*exposure:0
  const residual=state.steam=discHiss(state,wheel,linked?elapsed:0,steam,flux)
  if(!load){
    state.flight=linked&&wheel.airborne?state.flight+elapsed:0
    state.grounded=false
    if(state.flight&&state.film&&elapsed>0){
      const decay=turns*1.55+elapsed*6,remaining=Math.exp(-decay)
      const released=state.film*(1-remaining)*turns*1.55/decay
      state.film*=remaining
      if(state.film<.015||state.flight>.32)state.film=0
      state.spin=clamp(turns/(elapsed*28))
      state.spray=.14*Math.sqrt(clamp(released/(elapsed*28)))
    }else if(!state.flight)state.film=0
    return
  }
  const locked=wheelLock(wheel)
  const hotSpin=spin*clamp((rim-hub*1.091)/Math.max(1,hub*.14))
  state.grounded=loose<1||travel>=1.9||state.spin>0
  const flight=resumedFlight?airborneDuration(state.flight,elapsed):0
  const freeTime=resumedFlight?flight-state.flight:0
  state.flight=0
  state.wetness=loose
  if(loose>=1||depth<.76)state.pool=false
  if(loose>=1){state.film=0;state.waterStation=undefined;return}
  if(depth>1.07&&!state.pool){
    state.pool=true
    if(travel>9&&before<=1.07){
      state.influx=waterFlux(wheel,travel,load)*exposure
      state.entryAge=elapsed*(depth-1.07)/(depth-before)
    }
  }
  if(flight&&depth>.13){
    state.landing=landingPressure(wheel)*clamp(flight/.075)*clamp((depth-.13)/.82)
  }
  const motion=Math.max(clamp((travel-2)/20),locked*clamp((travel-1.9)/6),hotSpin*.32)
  const sprayMotion=Math.max(motion,state.spin*.32)
  const wearGap=((wheel.innerWear??wheel.wear??0)-(wheel.outerWear??wheel.wear??0))*.5
  const wear=wearEnabled===false?0:clamp((wheel.wear||0)+wearGap*(wheel.shoulderBias||0))
  const tread=1-.68*wear
  if(state.film&&elapsed>0){
    const airborne=freeTime/elapsed
    const loss=turns*(airborne*1.55+(1-airborne)/(1.13*tread))+freeTime*6+(elapsed-freeTime)*2.4
    state.film*=Math.exp(-loss)
    if(state.film<.002/.54)state.film=0
  }
  state.film=Math.min(tread,Math.max(state.film,depth*(1-loose)/.54))
  const retained=Math.max(cover?depth:retainedWater(wheel,clock),state.film*.54)
  const film=depth+(retained-depth)*(1-loose)*clamp(rim/Math.max(travel,1.9))
  const thin=clamp(film/.16)
  state.wetness=loose+(1-loose)*thin
  if(!sprayMotion){state.waterStation=undefined;return}
  const width=clamp((wheel.treadWidth??.27)/.27,.65,1.54),contact=Math.min(load,1.2)
  state.spray=contact*sprayMotion*thin*Math.sqrt(clamp(film/2.5)*width)*(1+wheel.hydro)
  state.steam=steam?contact*steam*Math.max(.65*motion,sprayMotion*thin*clamp(Math.sqrt(film/.52*width)+wheel.hydro,0,1.65)):0
  if(tunnel)tunnelWater(state,track,station,travel,elapsed,cover)
  state.steam=Math.max(state.steam,residual)
}

function alongSpeed(sim,wheel,cosine,sine){
  const forward=sim.speed-wheel.offset*sim.yawRate,right=sim.lat+wheel.arm*sim.yawRate
  return Math.abs(forward*cosine-right*sine)
}

function kerbRipple(wheel,support,along,peak=0){
  return Math.max((wheel.curb||0)*support,peak*.64)*clamp(along/19)
}

function roadJolt(wheel,support,travel){
  if(!support||!travel||!wheel.bumpVelocity)return 0
  const edge=wheel.curbShare||wheel.paverShare||wheel.looseShare
  if(!edge&&Math.abs(wheel.bump||0)<.006)return 0
  const vertical=clamp((Math.abs(wheel.bumpVelocity)-.08)/1.5)
  return vertical*clamp(travel/4)*support*(1-clamp(wheel.stop||0))
}

function wheelLock(wheel){
  const hub=Math.abs(wheel.hubSpeed)
  if(!(hub>.22)||!Number.isFinite(wheel.rimSpeed))return 0
  const landing=wheel.releaseDirection?0:wheel.landingSlip||0
  return clamp((hub-.22)/1.68)*clamp((1-Math.abs(wheel.rimSpeed-landing)/hub-.28)/.62)
}

function torqueCut(wheel){
  return wheel.tc&&!wheel.handLocked&&!wheel.airborne&&wheel.load>0?clamp(wheel.tcRelease||0):0
}

function wheelDriveLoad(wheel){
  if(wheel.airborne||wheel.load<=0)return 0
  const cut=torqueCut(wheel)
  return 1-.21*Math.sqrt(cut)-.47*cut
}

function axleDriveLoad(sim,first){
  const left=sim.wheels[first],right=sim.wheels[first+1]
  const leftLoad=wheelDriveLoad(left),rightLoad=wheelDriveLoad(right)
  if(leftLoad===rightLoad)return leftLoad
  const share=driveSplit(sim.setup,left,right)
  return leftLoad*share+rightLoad*(1-share)
}

function tractionLoad(sim,frontShare,rearShare){
  const front=frontShare>0?frontShare*axleDriveLoad(sim,0):0
  const rear=rearShare>0?rearShare*axleDriveLoad(sim,2):0
  return (front+rear)*(1-drivetrainLoss(sim))
}

function gravelCoverage(path,road,station,side,wheel,sine,cosine,loose){
  if(!loose)return 0
  if(wheel.gravelShare!=null)return clamp(wheel.gravelShare,0,loose)
  return gravelContact(path,road,station,side,wheel,sine,cosine)?loose:0
}

function gravelRipple(sim,wheel,sine,cosine,elapsed){
  const along=wheel.arm*cosine-wheel.offset*sine
  const position=sim.progress+along
  const across=sim.side+wheel.arm*sine+wheel.offset*cosine-.5*sim.road.curve*along*along
  const sweep=Math.max(.01,wheel.contactLength??.15,alongSpeed(sim,wheel,cosine,sine)*elapsed)
  const wave=Math.PI*sweep/.69
  const stones=Math.sin(position*2*Math.PI/.69+across*3.5)*Math.sin(wave)/wave
  return .54+.087*Math.sin(position*2*Math.PI/sim.path.step)+.074*stones
}

function acousticSection(path,listener,index){
  const slot=index&63
  const entry=listener.sections[slot]??={}
  if(entry.index!==index||entry.frame!==listener.frame){
    const segment=path.get(index)
    entry.index=index
    entry.frame=listener.frame
    entry.segment=segment
    entry.across=(listener.worldX-segment.x)*segment.rx+(listener.worldZ-segment.z)*segment.rz
    entry.rise=segment.y-listener.worldY
    entry.left=segment.width+5.48-(segment.wallInsetLeft??0)
    entry.right=segment.width+5.48-(segment.wallInsetRight??0)
  }
  return entry
}

function obstruction(path,listener,rival,deltaX,deltaY,deltaZ){
  const {progress}=listener,{track}=path
  const gap=wrap(rival.distance-progress+track.length*0.5,track.length)-track.length*0.5
  const distance=Math.abs(gap)
  if(distance<8)return 0
  if(distance>180)return 1
  const count=Math.ceil(distance/8)
  let blocked=clamp((distance-160)/20)
  for(let sample=1;sample<count;sample++){
    const phase=sample/count
    const section=acousticSection(path,listener,Math.round((progress+gap*phase)/path.step))
    const {segment}=section
    const across=section.across+(deltaX*segment.rx+deltaZ*segment.rz)*phase
    const wall=across>0?section.right:section.left
    const elevation=section.rise-across*segment.bank-deltaY*phase
    blocked=Math.max(blocked,clamp((Math.abs(across)-wall+0.64)/3.4),clamp((elevation-0.37)/1.35))
    if(blocked===1)return 1
  }
  if(track.id==='MC'){
    const tunnel=Math.abs(shelter(track,progress)-shelter(track,rival.distance))
    blocked=Math.max(blocked,tunnel*0.53*clamp((distance-8)/34))
  }
  return blocked
}

function bridgeLoss(sim,listener,rival,deltaX,deltaY,deltaZ){
  const {track}=sim.path
  if(track.id!=='JP'||Math.abs(deltaY)<sim.car.height)return 1
  const below=deltaY>0?listener.progress:rival.distance
  const above=deltaY>0?rival.distance:listener.progress
  const upperGap=Math.abs(wrap(above-4691+track.length*.5,track.length)-track.length*.5)
  if(upperGap>=31)return 1
  const side=deltaY>0?listener.side:rival.side
  const covered=shelter(track,below,side)*clamp((31-upperGap)/3)
  if(!covered)return 1
  const [station,depth,turn]=coveredSection(track,below)
  const portal=sim.path.get(Math.round(station/sim.path.step))
  const east=Math.sin(portal.yaw-turn),south=-Math.cos(portal.yaw-turn)
  const lowerX=listener.worldX+(deltaY>0?0:deltaX),lowerZ=listener.worldZ+(deltaY>0?0:deltaZ)
  const toCenter=(portal.x-lowerX)*east+(portal.z-lowerZ)*south
  const along=(deltaX*east+deltaZ*south)*Math.sign(deltaY)
  const across=deltaZ*east-deltaX*south
  const near=toCenter-depth*.5,far=toCenter+depth*.5
  const entrance=Math.abs(near)+Math.hypot(along-near,deltaY)
  const exit=Math.abs(far)+Math.hypot(along-far,deltaY)
  const route=Math.hypot(Math.min(entrance,exit),across)
  const direct=Math.hypot(deltaX,deltaY,deltaZ)
  return 1-covered*(1-(1+(direct/8)**1.67)/(1+(route/8)**1.67))
}

function rivalMoved(voice,rival,clock,car){
  if(!voice.rival)return false
  if(voice.rival!==rival||voice.resetSerial!==rival.resetSerial)return true
  const elapsed=clock-voice.positionTime
  if(elapsed<0||elapsed>.4)return true
  if(!elapsed)return (rival.distance-voice.station)**2+(rival.side-voice.side)**2>.69**2
  const along=Math.max(Math.abs(voice.velocity),Math.abs(rival.speed))/(rival.scale||1)
  const across=Math.max(Math.abs(voice.lateral),Math.abs(rival.sideSpeed))
  return Math.abs(rival.distance-voice.station)>car.length+along*elapsed||Math.abs(rival.side-voice.side)>car.width+across*elapsed
}

function vehicleAxes(axes,road,yaw){
  roadFrame(road,yaw,axes)
  return orientedAxes(axes,yaw)
}

function cabinAxes(frame,pitch,roll,yaw){
  if(!pitch&&!roll)return yaw
  const sine=Math.sin(pitch),cosine=Math.cos(pitch)
  const forwardX=frame.forwardX*cosine+frame.upX*sine
  const forwardY=frame.forwardY*cosine+frame.upY*sine
  const forwardZ=frame.forwardZ*cosine+frame.upZ*sine
  const upY=frame.upY*cosine-frame.forwardY*sine
  frame.pitch=Math.atan2(forwardY,Math.hypot(forwardX,forwardZ))
  frame.roll=Math.atan2(frame.rightY,upY)+roll
  const heading=Math.atan2(forwardX,-forwardZ)
  orientedAxes(frame,heading)
  return heading
}

function orientedAxes(axes,yaw){
  const east=Math.sin(yaw),south=-Math.cos(yaw)
  const up=Math.sin(axes.roll),across=Math.cos(axes.roll)
  const rise=Math.sin(axes.pitch),ahead=Math.cos(axes.pitch)
  axes.forwardX=east*ahead;axes.forwardY=rise;axes.forwardZ=south*ahead
  axes.rightX=-south*across-east*up*rise;axes.rightY=up*ahead;axes.rightZ=east*across-south*up*rise
  axes.upX=south*up-east*across*rise;axes.upY=across*ahead;axes.upZ=-east*up-south*across*rise
  return axes
}

function sourceRates(voice,axes,yawRate){
  const elapsed=voice.history[voice.newer]-voice.history[voice.older]
  const older=voice.older/3*roadChannels+tiltChannels
  const newer=voice.newer/3*roadChannels+tiltChannels
  if(elapsed>0&&elapsed<=contactWindow){
    voice.pitchRate=(voice.roadHistory[newer]-voice.roadHistory[older])/elapsed
    voice.rollRate=(voice.roadHistory[newer+1]-voice.roadHistory[older+1])/elapsed
  }else if(elapsed!==0||voice.rateClock!==voice.arrival){
    voice.pitchRate=voice.rollRate=0
  }
  voice.rateClock=voice.arrival
  angularRates(axes,yawRate,voice.pitchRate,voice.rollRate)
}

function angularRates(axes,yawRate,pitchRate,rollRate){
  const turn=yawRate*Math.cos(axes.pitch),sine=Math.sin(axes.roll),cosine=Math.cos(axes.roll)
  axes.turn=turn*cosine+pitchRate*sine
  axes.tilt=pitchRate*cosine-turn*sine
  axes.bankRate=rollRate+yawRate*Math.sin(axes.pitch)
}

function localPosition(axes,east,height,south,along,across,lift){
  axes.deltaX=east+axes.forwardX*along+axes.rightX*across+axes.upX*lift
  axes.deltaZ=south+axes.forwardZ*along+axes.rightZ*across+axes.upZ*lift
  axes.deltaY=height+axes.forwardY*along+axes.rightY*across+axes.upY*lift
  return axes
}

function sourcePosition(listener,axes,east,height,south,along,across,lift=0){
  const {deltaX,deltaY,deltaZ}=localPosition(axes,east,height,south,along,across,lift)
  const range=Math.hypot(deltaX,deltaY,deltaZ,1)
  listener.pan=clamp((deltaX*listener.east+deltaZ*listener.south+deltaY*listener.height)/range,-.95,.95)
  return range
}

function sourceLevel(sim,voice,listener,axes,gap,limit=95,fade=40){
  const {deltaX,deltaY,deltaZ}=axes
  const origin=voice.heardRoad
  const {east,south,direct}=origin
  const gain=direct*clamp((limit-gap)/fade)
  if(!gain){axes.clarity=1;return 0}
  const road=origin.segment??=sim.path.get(Math.round(origin.distance/sim.path.step))
  const across=(deltaX-east)*road.rx+(deltaZ-south)*road.rz
  const along=(deltaX-east)*road.rz-(deltaZ-south)*road.rx
  axes.side=origin.side+across
  axes.distance=origin.distance+along/clamp(1-(road.curve||0)*origin.side,.55,1.45)
  const blocked=obstruction(sim.path,listener,axes,deltaX,deltaY,deltaZ)
  axes.clarity=1-.71*blocked
  return gain*(1-.82*blocked)*bridgeLoss(sim,listener,axes,deltaX,deltaY,deltaZ)/(1+(gap/8)**1.67)
}

function movingSource(listener,axes,east,height,south,along,across,lift,rise=0){
  const range=sourcePosition(listener,axes,east,height,south,along,across,lift)
  const {deltaX,deltaY,deltaZ}=axes
  sourcePitch(listener,axes,deltaX/range,deltaY/range,deltaZ/range,along,across,lift,rise)
  return range
}

function sourcePitch(listener,axes,rayX,rayY,rayZ,along,across,lift,rise,reception=listener,advance=0,drift=0){
  const axial=rayX*axes.forwardX+rayZ*axes.forwardZ+rayY*axes.forwardY
  const lateral=rayX*axes.rightX+rayZ*axes.rightZ+rayY*axes.rightY
  const vertical=rayX*axes.upX+rayZ*axes.upZ+rayY*axes.upY
  const moving=axes.velocityX*rayX+axes.velocityY*rayY+axes.velocityZ*rayZ
  const emitter=moving+vertical*rise+axial*advance+lateral*drift+axes.turn*(along*lateral-across*axial)
    +axes.tilt*(along*vertical-lift*axial)+axes.bankRate*(across*vertical-lift*lateral)
  const receiver=reception.velocityX*rayX+reception.velocityY*rayY+reception.velocityZ*rayZ
  listener.sourcePitch=clamp((343+receiver)/(343+emitter),.62,1.6)
  listener.sourceAngle=clamp(axial,-1,1)
}

function tailStation(sim){
  return sim.setup.gearbox==='modern'?-2.389:-sim.car.length*.485
}

function tailHeight(sim){
  return sim.setup.gearbox==='modern'?.47:sim.car.height*.26
}

function exhaustMount(sim,rival,mount){
  const station=tailStation(sim),height=tailHeight(sim)
  const pitch=rival.pitch??0,roll=rival.roll??0
  const sine=Math.sin(pitch),cosine=Math.cos(pitch),upright=height*Math.cos(roll)
  mount.along=station*cosine-upright*sine
  mount.across=-height*Math.sin(roll)
  mount.lift=station*sine+upright*cosine+(rival.heave??0)
  return mount
}

function movingExhaust(sim,voice,listener,axes,east,height,south){
  const mount=exhaustMount(sim,voice.rival,voice.exhaustMount??={})
  const along=transmittedRoad(voice,exhaustChannels,mount.along)
  const across=transmittedRoad(voice,exhaustChannels+1,mount.across)
  const lift=transmittedRoad(voice,exhaustChannels+2,mount.lift)
  const elapsed=voice.history[voice.newer]-voice.history[voice.older]
  const range=sourcePosition(listener,axes,east,height,south,along,across,lift)
  const older=voice.older/3*roadChannels+exhaustChannels,newer=voice.newer/3*roadChannels+exhaustChannels
  const history=voice.roadHistory,rate=elapsed>0&&elapsed<=contactWindow?1/elapsed:0
  const advance=(history[newer]-history[older])*rate
  const drift=(history[newer+1]-history[older+1])*rate
  const rise=(history[newer+2]-history[older+2])*rate
  sourcePitch(listener,axes,axes.deltaX/range,axes.deltaY/range,axes.deltaZ/range,along,across,lift,rise,listener,advance,drift)
  return range
}

function turboStation(car){
  const behind='FPH'.includes(car.type)||car.id===18
  return car.base*(behind?-.34:.38)
}

function axlePosition(car,wheel){
  return (wheel.front?.5:-.5)*car.base
}

function hubHeight(wheel){
  return (wheel.rollingRadius??wheel.radius)+(wheel.bump??0)
}

function axleHeight(wheels,index){
  return (hubHeight(wheels[index])+hubHeight(wheels[index+1]))*.5
}

function arcMotion(motion,time,turn,velocityX,velocityY,velocityZ){
  const angle=turn*time,cosine=Math.cos(angle),sine=Math.sin(angle)
  const advance=Math.abs(angle)<.00001?time:sine/turn
  const lateral=Math.abs(angle)<.00001?time*angle*.5:(1-cosine)/turn
  motion.east=velocityX*advance-velocityZ*lateral
  motion.south=velocityZ*advance+velocityX*lateral
  motion.height=velocityY*time
  motion.velocityX=velocityX*cosine-velocityZ*sine
  motion.velocityZ=velocityZ*cosine+velocityX*sine
  motion.velocityY=velocityY
  return motion
}

function receiverMotion(listener,time){
  const receiver=listener.receiver??={sections:new Array(64),frame:0}
  return arcMotion(receiver,time,listener.turn,listener.velocityX,listener.velocityY,listener.velocityZ)
}

function listenerOrientation(listener,remaining){
  const orientation=listener.orientation??={}
  orientation.pitch=listener.pitch+listener.pitchRate*remaining
  orientation.roll=listener.roll+listener.rollRate*remaining
  orientedAxes(orientation,listener.yaw+listener.turn*remaining)
  return orientation
}

function arrivingSound(listener,axes,east,height,south,along=0,across=0,lift=0,age=0){
  if(along||across||lift)localPosition(axes,east,height,south,along,across,lift)
  else{axes.deltaX=east;axes.deltaY=height;axes.deltaZ=south}
  const {deltaX,deltaY,deltaZ}=axes
  const originX=deltaX+age*listener.velocityX,originY=deltaY+age*listener.velocityY,originZ=deltaZ+age*listener.velocityZ
  const radial=listener.velocityX*originX+listener.velocityY*originY+listener.velocityZ*originZ
  const squared=originX*originX+originY*originY+originZ*originZ
  let delay=listener.spread>0?(Math.sqrt(radial*radial+listener.spread*squared)-radial)/listener.spread:Math.sqrt(squared)/343
  const receiver=receiverMotion(listener,delay-age)
  if(Math.abs(listener.turn*(delay-age))>.00001){
    for(let pass=0;pass<2;pass++){
      const rayX=deltaX-receiver.east,rayY=deltaY-receiver.height,rayZ=deltaZ-receiver.south
      const distance=Math.hypot(rayX,rayY,rayZ)
      const approach=(rayX*receiver.velocityX+rayY*receiver.velocityY+rayZ*receiver.velocityZ)/Math.max(.001,distance)
      delay=Math.max(0,delay+(distance-343*delay)/Math.max(1,343+approach))
      receiverMotion(listener,delay-age)
    }
  }
  const range=delay*343
  const remaining=delay-age
  const orientation=listenerOrientation(listener,remaining)
  const length=Math.hypot(range,1)
  listener.rayX=(deltaX-receiver.east)/length
  listener.rayY=(deltaY-receiver.height)/length
  listener.rayZ=(deltaZ-receiver.south)/length
  listener.pan=clamp(listener.rayX*orientation.rightX+listener.rayY*orientation.rightY+listener.rayZ*orientation.rightZ,-.95,.95)
  return range
}

function worldAnchor(listener,axes){
  return {world:true,east:listener.worldX+axes.deltaX,height:listener.worldY+axes.deltaY,south:listener.worldZ+axes.deltaZ}
}

function impactCover(sim,listener,origin,axes){
  const {receiver}=listener,{east,height,south}=receiver
  receiver.frame++
  receiver.worldX=listener.worldX+east
  receiver.worldY=listener.worldY+height
  receiver.worldZ=listener.worldZ+south
  const {road}=sim
  const along=east*road.rz-south*road.rx
  receiver.progress=listener.progress+along/clamp(1-(road.curve||0)*listener.side,.55,1.45)
  receiver.side=listener.side+east*road.rx+south*road.rz-.5*(road.curve||0)*along*along
  const deltaX=axes.deltaX-east,deltaY=axes.deltaY-height,deltaZ=axes.deltaZ-south
  const blocked=obstruction(sim.path,receiver,origin,deltaX,deltaY,deltaZ)
  axes.clarity=1-.71*blocked
  return (1-.82*blocked)*bridgeLoss(sim,receiver,origin,deltaX,deltaY,deltaZ)
}

function impactPitch(listener,axes,contact,fallback){
  const {rayX,rayY,rayZ}=listener
  const {velocityX,velocityY,velocityZ}=listener.receiver
  const receiver=velocityX*rayX+velocityY*rayY+velocityZ*rayZ
  const {pose,forward,right,wall}=contact
  if(wall)return clamp((343+receiver)/343,.62,1.6)
  if(!Number.isFinite(pose?.pace)||!Number.isFinite(pose.drift))return fallback
  const rate=pose.yawRate??0
  const axial=axes.forwardX*rayX+axes.forwardY*rayY+axes.forwardZ*rayZ
  const lateral=axes.rightX*rayX+axes.rightY*rayY+axes.rightZ*rayZ
  const emitter=(pose.pace-rate*right)*axial+(pose.drift+rate*forward)*lateral
  return clamp((343+receiver)/(343+emitter),.62,1.6)
}

function wheelImpact(sim,voice,listener,axes,east,height,south,along,across,lift,rise=0,age=0){
  const {rival}=voice,{road,heading}=rival
  const turn=rival.yawRate??0,yaw=road.yaw+heading
  const pitchRate=voice.pitchRate??0,rollRate=voice.rollRate??0
  roadFrame(road,yaw,axes)
  axes.pitch-=pitchRate*age
  axes.roll-=rollRate*age
  orientedAxes(axes,yaw-turn*age)
  angularRates(axes,turn,pitchRate,rollRate)
  arcMotion(axes,-age,turn,road.rz*rival.speed+road.rx*rival.sideSpeed,road.grade*rival.speed-road.bank*rival.sideSpeed,-road.rx*rival.speed+road.rz*rival.sideSpeed)
  const range=arrivingSound(listener,axes,east+axes.east,height+axes.height,south+axes.south,along,across,lift,age)
  sourcePitch(listener,axes,listener.rayX,listener.rayY,listener.rayZ,along,across,lift,rise,listener.receiver)
  const {deltaX,deltaZ}=axes
  const travel=(deltaX-east)*road.rz-(deltaZ-south)*road.rx
  axes.distance=rival.distance+travel/(rival.scale||1)
  axes.side=rival.side+(deltaX-east)*road.rx+(deltaZ-south)*road.rz-.5*(road.curve||0)*travel*travel
  axes.level=impactCover(sim,listener,axes,axes)/(1+(range/8)**1.67)
  axes.tone=axes.clarity*listener.sourcePitch
  return range
}

function crushEnergy(current,previous){
  if(current<=previous||previous>=1)return 0
  return -Math.log(Math.max(0.000001,(1-current)/(1-previous)))
}

function plankTone(car,forward,lateral,turn){
  return 1410+19*Math.hypot(forward,lateral-car.base*.41*turn)
}

function plankPressure(sim,rival){
  const pressure=plankContact(sim,rival)
  return pressure?pressure*(1-.67*plankCooling(sim,rival)):0
}

const panelSound={bass:1,ring:1,decay:1,fracture:1,grind:1,volume:1}
const railSound={bass:.94,ring:1.21,decay:1.17,fracture:1,grind:1.08,volume:1}
const concreteSound={bass:1.04,ring:.85,decay:.67,fracture:.82,grind:.84,volume:.92}
const padSound={bass:.71,ring:.45,decay:.53,fracture:.08,grind:.39,volume:.48}
const tyreSound={bass:.82,ring:.56,decay:.43,fracture:0,grind:.47,volume:.59}

function contactTyre(car,body,contact,other,opposite){
  const {forward,right}=contact
  if(car.type!=='F'||contact.tyreFirst===false)return null
  const wheel=exposedTyre(car,body,forward,right)
  if(wheel)return wheel
  if(contact.wall)return parallelTyre(car,body,forward,right,true)||parallelTyre(car,body,forward,right,false)
  return opposite?exposedTyre(car,impactBody(other,opposite),opposite.forward,opposite.right):null
}

function localImpactMark(sim,contact,opposite){
  const {pose}=contact
  const located=Number.isFinite(pose?.station)&&Number.isFinite(pose.heading)&&Number.isFinite(pose.side)
  const mark=impactMark(contact,located?opposite:null)
  if(!mark||mark.contact===contact)return mark
  const {path,car}=sim
  const {pose:other,right:lateral}=mark.contact
  const sample=other.station/path.step,index=Math.floor(sample)
  const point=sampleRoad(path,index,sample-index,{})
  const sine=Math.sin(other.heading),cosine=Math.cos(other.heading)
  const origin={}
  vehicleImpactPoint(path,car,other,point,mark.forward*cosine-lateral*sine,mark.forward*sine+lateral*cosine,origin)
  const phase=pose.station/path.step,start=Math.floor(phase)
  sampleRoad(path,start,phase-start,point)
  const east=origin.x-point.x,south=origin.z-point.z
  const along=east*point.rz-south*point.rx,across=east*point.rx+south*point.rz-pose.side
  const height=origin.y+mark.height
  vehicleImpactPoint(path,car,pose,point,along,across,origin)
  return {forward:along*Math.cos(pose.heading)+across*Math.sin(pose.heading),
    right:across*Math.cos(pose.heading)-along*Math.sin(pose.heading),height:height-origin.y}
}

function wallSound(path,station,sign){
  if(paddedBarrier(path,station,sign))return padSound
  return concreteWall(path.track.id)||speedwayWall(path.track.id)?concreteSound:railSound
}

function contactSurface(sim,body,forward,right,hit){
  const {car}=sim
  const {contact}=hit
  const vehicle=contact?.pose??body
  const lift=(vehicle.heave||0)+forward*(vehicle.pitch||0)+right*(vehicle.roll||0)
  const belt=car.height*('PCGH'.includes(car.type)?.509:.574)
  let height
  if(contact&&!contact.wall)height=belt*.54+clamp(contact.paintRise||0,-belt*.24,belt*.24)
  else{
    const id=sim.path.track.id
    const level=(concreteWall(id)||speedwayWall(id)?.469:.442)-.008
    height=clamp(level-lift,.018,belt)
  }
  hit.height=lift+height
  hit.composite=collisionComposite(car,forward,right,height)
}

function collisionOrigin(sim,contact,axes,lift){
  const {pose,forward,right,wall}=contact,{path}=sim
  const station=wall?pose?.wallStation:pose?.station
  if(!Number.isFinite(station)||!Number.isFinite(pose.side)||(!wall&&!Number.isFinite(pose.heading)))return null
  const phase=station/path.step,index=Math.floor(phase)
  const point=sampleRoad(path,index,phase-index,axes.road??={})
  const side=wall?pose.side*(point.width+5.48-(pose.side<0?point.wallInsetLeft:point.wallInsetRight)):pose.side
  const east=point.x+point.rx*side-sim.x,south=point.z+point.rz*side-sim.z
  const height=point.y-point.bank*side-sim.y
  if(wall){
    axes.deltaX=east;axes.deltaY=height+lift;axes.deltaZ=south
    axes.distance=station;axes.side=side
    return axes
  }
  const cosine=Math.cos(pose.heading),sine=Math.sin(pose.heading)
  const along=forward*cosine-right*sine,across=forward*sine+right*cosine
  const yaw=pose.yaw??point.yaw+pose.heading
  vehicleAxes(axes,point,yaw)
  if(Number.isFinite(pose.grade)&&Number.isFinite(pose.bank)){
    axes.pitch=Math.atan(pose.grade*cosine+pose.bank*sine)
    axes.roll=Math.atan((pose.bank*cosine-pose.grade*sine)*Math.cos(axes.pitch))
    orientedAxes(axes,yaw)
    const origin=axes.impactPoint??={}
    axes.distance=vehicleImpactPoint(path,sim.car,pose,point,along,across,origin)
    axes.deltaX=origin.x-sim.x
    axes.deltaZ=origin.z-sim.z
    axes.deltaY=origin.y+lift-sim.y
  }else{
    localPosition(axes,east,height,south,forward,right,lift)
    axes.distance=pose.station+along
  }
  axes.side=pose.side+across
  return axes
}

function impactSound(sim,rival,hit){
  const {contact}=hit
  if(!contact)return panelSound
  const {forward,right,wall,pose}=contact
  const rubber=contact.tyreFirst??!!hit.tyre
  if(!wall)return rubber?tyreSound:panelSound
  const angle=rival?rival.heading:sim.yaw-sim.road.yaw
  const station=pose?.wallStation??((rival?rival.distance:sim.progress)+forward*Math.cos(angle)-right*Math.sin(angle))
  if(hit.graze)hit.pulse??=scrapePulse(station,sim.path.track.length)
  if(rubber)return tyreSound
  return wallSound(sim.path,station,pose?.side??Math.sign((rival||sim).side))
}

function pairedScrape(firstSpeed,lastSpeed,frontStation,rearStation,length){
  const firstLevel=firstSpeed<1.2?0:Math.min(firstSpeed,47)
  const lastLevel=lastSpeed<1.2?0:Math.min(lastSpeed,47)
  const firstPower=firstLevel*scrapePulse(frontStation,length)**2
  const lastPower=lastLevel*scrapePulse(rearStation,length)**2
  const total=firstLevel+lastLevel,share=firstPower/(firstPower+lastPower)
  const pulse=Math.sqrt((firstPower+lastPower)/total)
  const pitchSpeed=(share*firstLevel+(1-share)*lastLevel)/47
  return {share,pulse,pitchSpeed,speed:total*.5}
}

function shoulderStrike(sim,body,contact,front,rear,brief){
  const {car}=sim,{forward,right,pose}=contact
  const first=tyreShoulder(car,front||rear),last=front&&rear?tyreShoulder(car,rear):first
  const load=front&&rear?shoulderShare(car,contact,front,rear):1
  const firstSpeed=brief&&load>0?wallStrikeSpeed(sim,body,contact,front||rear,first):0
  const lastSpeed=brief&&load<1?wallStrikeSpeed(sim,body,contact,rear,last):0
  const sliding=Math.max(firstSpeed,lastSpeed)>=1.2
  const heading=pose?.heading??(body===sim?sim.yaw-sim.road.yaw:body.heading)
  const cosine=Math.cos(heading)
  const station=pose?.wallStation??((body===sim?sim.progress:body.distance)+forward*cosine-right*Math.sin(heading))
  const firstStation=station+(first-forward)*cosine,lastStation=station+(last-forward)*cosine
  const mix=sliding&&front&&rear&&load>0&&load<1?pairedScrape(firstSpeed,lastSpeed,firstStation,lastStation,sim.path.track.length):null
  const share=mix?.share??load
  const reach=first*share+last*(1-share)
  const height=hubHeight(front||rear)*share+hubHeight(rear||front)*(1-share)
  const firstRise=wallStrikeRise(sim,body,contact,front||rear)
  const lastRise=front&&rear?wallStrikeRise(sim,body,contact,rear):firstRise
  const slideUp=contact.slideUp??-(firstRise*share+lastRise*(1-share))
  const wallStation=firstStation*share+lastStation*(1-share)
  const slideRight=contact.slideRight==null?undefined:contact.slideRight-(pose?.yawRate??0)*(reach-forward)
  return {graze:sliding?mix?.speed??Math.max(firstSpeed,lastSpeed):0,pulse:mix?.pulse,pitchSpeed:mix?.pitchSpeed,height,
    nose:clamp(reach*2/car.length,-1,1),contact:{...contact,forward:reach,slideRight,slideUp,pose:pose?{...pose,wallStation}:pose}}
}

function scrapePitch(car,material,composite,speed,pulse){
  const local=material===tyreSound||composite==null?0:composite-panelComposite(car)
  return (1170+speed*2310+pulse*510)*material.grind*(1+.19*local)
}

function scrapeSound(sim,rival,hit,seat){
  if(!hit)return null
  const {car}=sim,body=rival||sim
  const heading=rival?rival.heading:sim.yaw-sim.road.yaw
  const sine=Math.sin(heading),cosine=Math.cos(heading)
  const right=hit.projection*cosine-hit.station*sine
  let forward=hit.station*cosine+hit.projection*sine
  if(seat?.mounted)hit.pan=interiorPan(seat,forward,right)
  if(!rival)hit={...hit}
  const front=hit.frontTyre===undefined?parallelTyre(car,body,forward,right,true):hit.frontTyre
  const rear=hit.rearTyre===undefined?parallelTyre(car,body,forward,right,false):hit.rearTyre
  const tyre=front||rear||exposedTyre(car,body,forward,right)
  const station=rival?rival.distance:sim.progress
  const length=sim.path.track.length
  const minimumSpeed=1.2,fullSpeed=47
  let pulse,pitchSpeed,tyrePan
  let frictionSpeed=hit.surfaceSpeed??Math.abs(hit.sliding)
  if(front||rear){
    const rotation=(body.yawRate||0)*(sine+hit.slope*cosine)/hit.normal
    const first=tyreShoulder(car,tyre),last=front&&rear?tyreShoulder(car,rear):first
    const firstSpeed=(front?hit.frontSurfaceSpeed:hit.rearSurfaceSpeed)??hit.surfaceSpeed??Math.abs(hit.sliding-rotation*(first-forward))
    const lastSpeed=front&&rear?hit.rearSurfaceSpeed??Math.abs(hit.sliding-rotation*(last-forward)):firstSpeed
    if(Math.max(firstSpeed,lastSpeed)<minimumSpeed)return null
    let share=1
    frictionSpeed=firstSpeed
    if(front&&rear){
      const frontOffset=hit.frontOffset??(first*cosine-right*sine)
      const rearOffset=hit.rearOffset??(last*cosine-right*sine)
      const mix=pairedScrape(firstSpeed,lastSpeed,station+frontOffset,station+rearOffset,length)
      frictionSpeed=mix.speed;share=mix.share;pulse=mix.pulse;pitchSpeed=mix.pitchSpeed
      hit.rise=(front.bumpVelocity||0)*share+(rear.bumpVelocity||0)*(1-share)
      if(seat?.mounted){
        const frontPan=interiorPan(seat,first,right,hubHeight(front))
        const rearPan=interiorPan(seat,last,right,hubHeight(rear))
        tyrePan=share*frontPan+(1-share)*rearPan
      }
    }
    forward=first*share+last*(1-share)
    hit.height=front&&rear?hubHeight(front)*share+hubHeight(rear)*(1-share):hubHeight(tyre)
    hit.station=forward*cosine-right*sine
    hit.projection=forward*sine+right*cosine
  }else if(frictionSpeed<minimumSpeed)return null
  const travel=station+(hit.wallOffset??hit.station)
  const material=tyre?tyreSound:wallSound(sim.path,travel,hit.sign)
  if(tyre){
    hit.height??=hubHeight(tyre)
    hit.rise??=tyre.bumpVelocity||0
  }
  else contactSurface(sim,body,forward,right,hit)
  pulse??=scrapePulse(travel,length)
  const speed=clamp(frictionSpeed/fullSpeed)
  const water=tyre||material===padSound?0:contactWater(sim,rival,forward,right,hit.height)
  hit.gain=hit.pressure*Math.sqrt(speed)*pulse*(.26-.095*water)*material.volume
  hit.tone=scrapePitch(car,material,hit.composite,pitchSpeed??speed,pulse)
  if(seat?.mounted)hit.pan=tyrePan??interiorPan(seat,forward,right,hit.height)
  return hit
}

const contactWindow=.150001
const pauseFade=.018
const silentFrames=new WeakMap()
let backgroundSerial=0

function rampGain(volume,now,duration,target=0){
  if(volume.cancelAndHoldAtTime)volume.cancelAndHoldAtTime(now)
  else{
    const current=volume.value
    volume.cancelScheduledValues(now)
    volume.setValueAtTime(current,now)
  }
  volume.linearRampToValueAtTime(target,now+duration)
}

function remainingImpact(event,age){
  const {level,duration,attack,rival}=event
  const progress=clamp((age-attack)/Math.max(.003,duration-attack))
  return level*(.0001/level)**progress*(rival?1:3)
}

function advanceCycle(cycle,time){
  const elapsed=time-cycle.time
  if(!(elapsed>0))return
  const {target,rate,ease}=cycle
  const drift=(rate-target)*(1-Math.exp(-elapsed/ease))
  cycle.phase=wrap(cycle.phase+target*elapsed+drift*ease,1)
  cycle.rate=rate-drift
  cycle.time=time
}

function pausedTones(owner,clock,now){
  const tones={clock}
  for(const key of ['motor','frontMotor','inverter','frontInverter','gearbox','transmission','backingGear','turbine']){
    const layer=owner[key]
    if(layer?.gain.value>1e-5)tones[key]=layer.frequency.value
  }
  const engine=owner.engine?.[0]??owner.engine
  if(engine?.ignition){
    tones.ignition={...engine.ignition}
    advanceCycle(tones.ignition,now)
  }
  return tones
}

function pausedDamage(voice){
  const {serial,hitClock,impact,rubSide,strikes,front,rear,left,right,lenses,scrape}=voice
  const savedScrape=scrape?.gain.value>1e-5?{wall:scrape.wall,clock:scrape.clock,cutoff:scrape.cutoff.value,pan:scrape.balance?.value}:null
  return {serial,hitClock,impact,rubSide,strikes,front,rear,left,right,lenses,mirrorTimes:voice.mirrorTimes,savedScrape}
}

function seatShifted(saved,seat){
  return saved&&(saved.advance!==seat.advance||saved.offset!==seat.offset||saved.height!==seat.height)
}

function pausedSource(voice,now){
  if(!voice.engine||!Number.isFinite(voice.lastClock))return null
  const {rival,resetSerial,positionTime,station,side,velocity,lateral,lastClock,gear,shiftFrom,shiftEnd,rev,
    history,roadHistory,cursor,samples,sourceStart,arrival,heardGear,gearClock,wheelHistory,pitchRate,rollRate,rateClock,contactWheels,wetWheels,
    nextKerb}=voice
  return {rival,resetSerial,positionTime,station,side,velocity,lateral,lastClock,gear,shiftFrom,shiftEnd,rev,
    history,roadHistory,cursor,samples,sourceStart,arrival,heardGear,gearClock,wheelHistory,pitchRate,rollRate,rateClock,contactWheels,wetWheels,
    nextKerb,gearStart:voice.gearStart,opening:voice.opening,exhaustLoad:voice.exhaustLoad,nextPop:voice.nextPop,pops:voice.pops,charger:voice.charger,
    tones:pausedTones(voice,lastClock,now),...pausedDamage(voice)}
}

function resumableSource(source,rival,clock,car){
  return source&&clock>=source.lastClock&&clock-source.lastClock<=contactWindow&&!rivalMoved(source,rival,clock,car)&&
    sameContactWheels(source.contactWheels,rival.wheels)
}

function sameContactWheels(contacts,wheels){
  if(!contacts)return true
  for(const wheel of wheels){
    const previous=contacts[wheel.corner]?.wheel
    if(previous&&previous!==wheel)return false
  }
  return true
}

function resumableFrame(frame,sim){
  if(!frame||frame.car!==sim.car||frame.path!==sim.path||frame.serial!==sim.resetSerial)return false
  const elapsed=sim.clock-frame.clock
  if(!(elapsed>=0&&elapsed<=contactWindow)||!sameContactWheels(frame.contactWheels,sim.wheels))return false
  if(frame.east===undefined)return true
  const distance=(sim.x-frame.east)**2+(sim.z-frame.south)**2
  return distance<=.69**2||distance<=(Math.max(frame.travel,Math.hypot(sim.speed,sim.lat))*elapsed*1.7+.69)**2
}

function sameSession(audio,sim){
  return audio.enabled&&audio.sim===sim&&audio.car===sim.car&&audio.arena===sim.path&&
    audio.resetSerial===sim.resetSerial&&sim.clock>=audio.clock
}

function rememberSilentFrame(sim,audio,muted=false,fade=0){
  let frame=silentFrames.get(sim)
  if(!resumableFrame(frame,sim)||muted&&frame.sources)silentFrames.set(sim,frame={car:sim.car,path:sim.path})
  if(!audio&&!muted&&frame.clock!=null)return
  if(muted)frame.muted=true
  if(audio){
    frame.muted=false
    frame.backgroundSerial=backgroundSerial
    const {opponents,listenerFrame:listener,gear,shiftFrom,blip,blipLength,blipStrength,nextPop}=audio
    const axis=audio.listenerAxis
    frame.east=axis&&listener?axis.worldX-listener.deltaX:sim.x
    frame.south=axis&&listener?axis.worldZ-listener.deltaZ:sim.z
    frame.travel=Math.hypot(sim.speed,sim.lat)
    const now=audio.context.currentTime
    const {reverse,driveLoad,rearLoad,previousRev,throttle,lastBoost}=audio
    frame.drivetrain={gear,shiftFrom,blip,blipLength,blipStrength,nextPop,reverse,driveLoad,rearLoad,previousRev,throttle,lastBoost,
      tones:pausedTones(audio,audio.clock,now),pops:audio.pops}
    frame.contactWheels=audio.body.contactWheels
    frame.damage=pausedDamage(audio.body)
    frame.rim={sides:audio.sides.map(({nextKerb,stones})=>({nextKerb,stones}))}
    frame.wetSides=sim.settings.wet?audio.sides.map(({frontWet,rearWet})=>({frontWet,rearWet})):null
    frame.blade=sim.settings.wet&&audio.wiperPhase!=null?{wiperPhase:audio.wiperPhase,wiperTime:audio.wiperTime}:null
    frame.sources=opponents.map(voice=>pausedSource(voice,now))
    const {offset,advance,height}=audio.seat
    frame.seat={offset,advance,height,camera:audio.camera,cameraSerial:audio.cameraSerial}
    frame.pending=[]
    for(const release of audio.bursts.values()){
      const played=release.start<now?fade:0
      if(!release.event||release.start+release.event.duration<=now+played+.006)continue
      const event={...release.event,arrival:audio.clock+release.start-now-played}
      if(event.anchor&&release.balance&&release.start<now){
        event.resumePan=event.pan+(release.balance.value-event.pan)*Math.exp(-played/.017)
      }
      frame.pending.push(event)
    }
    if(listener){
      const {clock,previousPitch,previousRoll,pitchRate,rollRate,camera,cameraSerial,suspension}=listener
      frame.listener={clock,previousPitch,previousRoll,pitchRate,rollRate,camera,cameraSerial,suspension:{...suspension}}
    }else frame.listener=null
  }
  frame.clock=audio?.clock??sim.clock;frame.serial=sim.resetSerial
}

function impactPriority(hit){
  return hit.graze?1:hit.lensOnly?0:2
}

function impactStrength(hit){
  if(hit.graze)return grazeStrength(hit.speed,hit.graze)*(hit.pulse??1)**2
  return hit.lensOnly?hit.lens:hit.speed
}

function collisionEvents(voice,sim,rival,fresh,pausedAt,rub){
  const {clock,car}=sim,body=rival||sim,{damage}=body,impact=rival?0:sim.impact??0
  const previous=voice.serial??0,serial=damage.contact?.serial??0
  const linked=(!fresh||pausedAt!=null)&&clock>=voice.hitClock&&clock-voice.hitClock<=contactWindow&&serial>=previous
  const previousRub=linked?voice.rubSide:null
  voice.rubSide=rub?.sign
  const threshold=voice.impact+.12
  const impulse=linked&&impact>threshold?impact:0
  voice.serial=serial;voice.hitClock=clock;voice.impact=impact
  if(!linked)voice.strikes=null
  const recent=damage.priorContacts
  const earlier=linked||pausedAt!=null?Math.min(recent?.length??0,Math.max(0,serial-previous-1)):0
  let hits=null
  for(let back=earlier;back>=0;back--){
    const current=back?recent[recent.length-back]:damage
    const contact=current.contact?.serial>previous?current.contact:null
    if(back&&!contact)continue
    const wallSide=contact?.wall?(contact.pose?.side??Math.sign(body.side)):0
    const brief=wallSide&&contact.speed>0&&contact.speed<=2.4&&wallSide!==previousRub&&wallSide!==voice.rubSide
    const wheelContact=wallSide&&contact.tyreFirst!==false
    const chassis=impactBody(body,contact)
    const front=wheelContact&&parallelTyre(car,chassis,contact.forward,contact.right,true)
    const rear=wheelContact&&parallelTyre(car,chassis,contact.forward,contact.right,false)
    const shoulders=front||rear?shoulderStrike(sim,body,contact,front,rear,brief):null
    const tyre=brief&&wheelContact?(front||rear||exposedTyre(car,chassis,contact.forward,contact.right)):null
    const scrapeSpeed=brief&&!front&&!rear?wallStrikeSpeed(sim,body,contact,tyre):0
    const localImpact=Number.isFinite(contact?.speed)?contact.speed/(contact.wall?10:15):impulse
    const fallback=impulse&&localImpact>threshold?Math.min(impulse,localImpact):0
    const expired=!linked&&!fresh&&(!Number.isFinite(contact?.clock)||contact.clock>clock||clock-contact.clock>contactWindow)
    const event=collisionEvent(voice,current,contact,clock,fresh&&!linked||expired,car,fallback,pausedAt,wallSide,shoulders?.graze??(scrapeSpeed>=1.2?scrapeSpeed:0))
    if(!event)continue
    if(contact){
      const {forward,right}=contact
      const driver=car.type==='F'&&!contact.wall?sim.traffic?.[contact.otherId]:null
      const other=driver&&driver===sim.player?sim:driver
      const opposite=oppositeContact(other,contact)
      const mark=contact.tyreFirst?localImpactMark(sim,contact,opposite):null
      event.tyre=brief?tyre:contactTyre(car,chassis,contact,other,opposite)
      if(shoulders&&(event.graze||!shoulders.graze))Object.assign(event,shoulders)
      else if(mark){
        event.contact={...contact,forward:mark.forward,right:mark.right??right}
        event.nose=clamp(mark.forward*2/car.length,-1,1)
        event.side=clamp(event.contact.right*2/car.width,-1,1)
        event.height=mark.height
      }else if(event.tyre){
        event.height=hubHeight(event.tyre)
        if(contact.wall&&contact.slideUp==null)event.contact={...contact,slideUp:-wallStrikeRise(sim,body,contact,event.tyre)}
      }
      else contactSurface(sim,body,forward,right,event)
    }
    hits??=[]
    const index=hits.findIndex(hit=>hit.slot===event.slot)
    if(index<0)hits.push(event)
    else{
      const earlier=hits[index]
      const priority=impactPriority(earlier)-impactPriority(event)
      const keep=priority>0||!priority&&impactStrength(earlier)>impactStrength(event)?earlier:event
      const other=keep===event?earlier:event
      keep.glass=Math.max(keep.glass,other.glass)
      mergeLenses(keep,other,true)
      hits[index]=keep
    }
  }
  if(damage.mirrorStrikes&&sim.settings.damage!==false){
    const times=voice.mirrorTimes??={}
    for(const side of [-1,1]){
      const strike=damage.mirrorStrikes[side]
      if(!strike?.pulse||strike.resetSerial!==sim.resetSerial||times[side]===strike.clock)continue
      times[side]=strike.clock
      const age=clock-strike.clock
      if(age<0||age>contactWindow||fresh&&!linked&&!(pausedAt!=null&&strike.clock>pausedAt))continue
      const center=sim.mirrorEdges?.[side]?.bounds?.center
      const contact={forward:center?-center.z:strike.forward,right:center?.x??side*car.width*.5}
      let height=center?.y??car.height*.74
      if(center){
        const roll=body.roll??0,pitch=body.pitch??0
        const upright=center.x*Math.sin(roll)+center.y*Math.cos(roll)
        contact.right=center.x*Math.cos(roll)-center.y*Math.sin(roll)
        contact.forward=-center.z*Math.cos(pitch)-upright*Math.sin(pitch)
        height=upright*Math.cos(pitch)-center.z*Math.sin(pitch)+(body.heave??0)
      }
      const lens=.19+.36*strike.pulse
      hits??=[]
      hits.push({contact,age,lens,lensOnly:true,mirror:true,glass:0,speed:2+strike.pulse*4.5,side,
        height,nose:contact.forward*2/car.length,slot:'mirror'+side})
    }
  }else voice.mirrorTimes=null
  return hits
}

function matchingContact(first,second,firstCar,secondCar){
  if(first.wall||second.wall)return false
  if(first.pairId!=null||second.pairId!=null)return first.pairId===second.pairId
  if(first.speed!==second.speed||first.paintRise!==-second.paintRise)return false
  if(first.clock!=null&&second.clock!=null&&first.clock!==second.clock)return false
  if(first.paintColor!=null&&secondCar?.paintColor!=null&&first.paintColor!==secondCar.paintColor)return false
  if(second.paintColor!=null&&firstCar?.paintColor!=null&&second.paintColor!==firstCar.paintColor)return false
  const slide=Math.hypot(first.slideForward,first.slideRight)
  return Math.abs(slide-Math.hypot(second.slideForward,second.slideRight))<1e-6
}

function mergeLenses(keep,other,sameCar){
  if(!other.lens)return
  const total=keep.lens**2+other.lens**2
  if(sameCar&&other.lamp){
    if(!keep.lamp)keep.lamp=other.lamp
    else{
      const share=other.lens**2/total
      keep.lamp.along+=(other.lamp.along-keep.lamp.along)*share
      keep.lamp.across+=(other.lamp.across-keep.lamp.across)*share
      keep.lamp.level=Math.sqrt(total)
    }
  }
  keep.lens=Math.min(.58,Math.sqrt(total))
}

function crackedLenses(voice,damage,fresh){
  const previous=voice.lenses??0
  let current=0,strength=0,along=0,across=0
  if(damage.total)for(let index=0;index<4;index++){
    const power=lampPower(damage,index%2?1:-1,index<2)
    if(power>.93)continue
    const mask=1<<index
    current|=mask
    if(!fresh&&!(previous&mask)){
      strength+=1-power
      along+=(index<2?1:-1)*(1-power)
      across+=(index%2?1:-1)*(1-power)
    }
  }
  voice.lenses=current
  return strength?{level:.58*Math.sqrt(clamp(strength)),along:along/strength,across:across/strength}:null
}

function collisionEvent(voice,damage,contact,clock,fresh,car,impulse,pausedAt,wallSide,scrapeSpeed){
  const front=fresh?0:crushEnergy(damage.front,voice.front)
  const rear=fresh?0:crushEnergy(damage.rear,voice.rear)
  const left=fresh?0:crushEnergy(damage.left,voice.left)
  const right=fresh?0:crushEnergy(damage.right,voice.right)
  const glass=car.type==='F'||fresh?0:Math.sqrt(Math.max(0,
    front?glassStrain(damage.front,car)-glassStrain(voice.front,car):0,
    rear?glassStrain(damage.rear,car)-glassStrain(voice.rear,car):0,
    left?glassStrain(damage.left,car)-glassStrain(voice.left,car):0,
    right?glassStrain(damage.right,car)-glassStrain(voice.right,car):0))
  voice.front=damage.front;voice.rear=damage.rear;voice.left=damage.left;voice.right=damage.right
  const lamp=car.type==='F'||!contact&&!fresh?null:crackedLenses(voice,damage,fresh)
  const lens=lamp?.level??0
  if(fresh&&!(pausedAt!=null&&contact?.clock>pausedAt&&contact.clock<=clock))return
  const energy=front+rear+left+right
  let graze=0
  if(energy<.016&&!(contact?.speed>2.4)){
    if(scrapeSpeed)graze=scrapeSpeed
    else if(contact?.wall===false&&contact.pairId!=null){
      const speed=frictionSpeed(contact)
      if(speed>=1.2)graze=speed
    }
    if(!graze&&!impulse&&!lens)return
  }
  const speed=contact?.speed??Math.max(impulse*10,energy?1.85+17.2*energy**(1/1.65):0)
  const nose=contact?clamp(contact.forward*2/car.length,-1,1):energy?(front-rear)/energy:0
  const side=contact?clamp(contact.right*2/car.width,-1,1):energy?(right-left)/energy:null
  const region=(contact?.wall?(wallSide<0?9:18):0)+3*(Math.round(nose)+1)+Math.round(side)+1
  const slot=contact?.otherId!=null?`${region}/id/${contact.otherId}`:
    contact?.paintColor!=null?`${region}/paint/${contact.paintColor}`:region
  const strikes=voice.strikes??=Object.create(null)
  const age=Number.isFinite(contact?.clock)?Math.max(0,clock-contact.clock):0
  const time=clock-age,last=strikes[slot]
  const strongerSlide=graze&&last?.graze&&clock===last.clock&&grazeStrength(speed,graze)>grazeStrength(last.speed,last.graze)
  const repeated=last&&!strongerSlide&&time<last.until&&speed<=last.speed+(clock===last.clock?0:1.44)&&(!last.graze||graze)
  if(repeated&&!lens)return
  const lensOnly=!!lens&&(repeated||graze>0||energy<.016&&!impulse&&speed<=2.4)
  if(repeated)graze=0
  if(!lensOnly||graze)strikes[slot]={clock,until:time+(graze?.053:speed<6?.16:.09),speed,graze}
  return {speed,contact,glass,lens,lamp,lensOnly,nose,side,slot,age,graze}
}

function wallRange(sim,sign,offset,progress=sim.progress){
  const {path,side}=sim
  const phase=progress/path.step,start=Math.floor(phase)
  const first=path.get(start),second=path.get(start+1)
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const initial=(first.width??path.track.width)-(first[field]??0)
  const final=(second.width??path.track.width)-(second[field]??0)
  const span=initial+(final-initial)*(phase-start)+offset-sign*side
  const bank=first.bank+(second.bank-first.bank)*(phase-start)
  return span*Math.sqrt((1+bank*bank)/(1+((final-initial)/path.step)**2))
}

function positionSeat(seat,sim,cabin){
  let offset=0,advance=0,height=0
  if(cabin){
    const high=sim.car.height*.801,angle=Math.atan2(.22-high,32-.24)
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const reach=(sim.seat?.reach??0)/100,lift=(sim.seat?.lift??0)/100
    offset=sim.eyeOffset??0
    advance=.24-lift*sine-reach*cosine
    height=high+lift*cosine-reach*sine
  }else if(sim.settings.cam===3){
    advance=1.18; height=sim.car.height*.68+.33
  }else if(sim.settings.cam===4){
    advance=sim.car.length*.5+.1; height=.59
  }
  const moved=seat.offset!==offset||seat.advance!==advance||seat.height!==height
  seat.cabin=cabin;seat.offset=offset;seat.advance=advance;seat.height=height
  seat.mounted=cabin||sim.settings.cam===3||sim.settings.cam===4
  seat.panelHeight=sim.car.height*.471
  seat.vertical=seat.mounted?height-seat.panelHeight:0
  seat.roadSin=Math.sin(sim.yaw-sim.road.yaw);seat.roadCos=Math.cos(sim.yaw-sim.road.yaw)
  seat.across=advance*seat.roadSin+offset*seat.roadCos
  seat.along=advance*seat.roadCos-offset*seat.roadSin
  return moved
}

function interiorPan(seat,forward,right,height=seat.panelHeight){
  const lateral=right-seat.offset
  return clamp(lateral/Math.max(.01,Math.hypot(lateral,forward-seat.advance,seat.height-height)),-.92,.92)
}

function impactPan(seat,anchor,initial){
  let pan=initial??(seat.mounted?interiorPan(seat,anchor.forward,anchor.right,anchor.height):anchor.flank)
  if(anchor.lamp&&seat.mounted){
    const {forward,right,height,share}=anchor.lamp
    pan+=(interiorPan(seat,forward,right,height)-pan)*share
  }
  return anchor.body?pan*.42:pan
}

function followImpact(event,audio,delay){
  if(!event.anchor)return false
  const {anchor}=event
  if(anchor.world){
    const listener=audio.listenerAxis
    if(!listener||event.rival?.resetSerial!==event.serial)return false
    const travel=Math.max(0,delay)
    const motion=receiverMotion(listener,travel)
    const east=anchor.east-listener.worldX-motion.east
    const height=anchor.height-listener.worldY-motion.height
    const south=anchor.south-listener.worldZ-motion.south
    const axes=listenerOrientation(listener,travel)
    const limit=anchor.echo?.89:.95
    event.pan=clamp((east*axes.rightX+height*axes.rightY+south*axes.rightZ)/Math.hypot(east,height,south,1),-limit,limit)
  }else event.pan=impactPan(audio.seat,anchor)
  event.camera=audio.camera
  event.cameraSerial=audio.cameraSerial
  return true
}

function followWorldImpacts(audio){
  const now=audio.context.currentTime
  for(const source of audio.impacts){
    const {balance,event,start}=audio.bursts.get(source)
    if(!balance||!(event?.anchor?.impact||event?.anchor?.echo)||start+event.duration<=now)continue
    const previous=event.pan
    if(!followImpact(event,audio,start-now)||previous===event.pan)continue
    if(start>now)balance.setValueAtTime(event.pan,now)
    else balance.setTargetAtTime(event.pan,now,.017)
  }
}

function emissionDelay(forward,right,height,speed,lateral){
  const spread=343**2-speed**2-lateral**2
  const radial=forward*speed+right*lateral
  const squared=forward**2+right**2+height**2
  return spread>0?(Math.sqrt(radial**2+spread*squared)-radial)/spread:Math.sqrt(squared)/343
}

function roofTraversal(seat,sim,reset){
  const sweep=seat.sweep??={steps:1}
  const {progress,side,clock,path}=sim
  const elapsed=clock-sweep.clock
  if(!reset&&!elapsed&&sweep.progress===progress&&sweep.side===side&&sweep.yaw===sim.yaw)return
  sweep.steps=1
  if(!reset&&elapsed>0&&elapsed<=contactWindow&&Math.cos(sim.yaw-sweep.yaw)>.97){
    const length=path.track.length
    const advance=wrap(progress-sweep.progress+length*.5,length)-length*.5
    const shift=side-sweep.side,distance=Math.hypot(advance,shift)
    if(distance>1.6&&distance<=Math.max(sweep.speed,Math.hypot(sim.speed,sim.lat))*elapsed+1.5&&coveredSection(path.track,progress)){
      sweep.steps=Math.min(16,Math.ceil(distance/.94))
      sweep.advance=advance/sweep.steps
      sweep.shift=shift/sweep.steps
    }
  }
  sweep.progress=progress;sweep.side=side;sweep.clock=clock;sweep.yaw=sim.yaw;sweep.speed=Math.hypot(sim.speed,sim.lat)
}

function roofCover(sim,seat,along,across,level=sim.car.height){
  const forward=along-seat.advance,right=across-seat.offset,height=level-seat.height
  const speed=sim.speed-across*sim.yawRate,lateral=sim.lat+along*sim.yawRate
  const delay=emissionDelay(forward,right,height,speed,lateral)
  const sourceAlong=along-delay*speed,sourceAcross=across-delay*lateral
  const station=sim.progress+sourceAlong*seat.roadCos-sourceAcross*seat.roadSin
  const side=sim.side+sourceAlong*seat.roadSin+sourceAcross*seat.roadCos
  const rise=(sim.heave||0)+along*(sim.pitch||0)+across*(sim.roll||0)
  const sweep=seat.sweep
  if(sweep.steps===1)return rainShelter(sim.path,station,side,level+rise)
  let shade=0
  for(let index=0;index<sweep.steps;index++){
    const offset=index+.5
    shade+=rainShelter(sim.path,station-offset*sweep.advance,side-offset*sweep.shift,level+rise)
  }
  return shade/sweep.steps
}

function roofImpact(sim,point,rain){
  const {along,across,normal}=point
  const straight=sim.speed-rain.forward-across*sim.yawRate
  const lateral=sim.lat-rain.right+along*sim.yawRate
  return Math.max(0,straight*normal.forward+lateral*normal.right-rain.up*normal.up)
}

function windscreenSound(audio,sim,side,shape,rain,mist){
  if(shape){
    const {lower,upper,normal,sweep}=shape
    const forward=-(lower[2]+upper[2])*.5,across=side.sign*(lower[0]+upper[0])*.5,height=(lower[1]+upper[1])*.5
    const straight=sim.speed-rain.forward-across*sim.yawRate,lateral=sim.lat-rain.right+forward*sim.yawRate
    const bend=-side.sign*sweep*normal.z
    const speed=(-straight*normal.z-rain.up*normal.y+lateral*bend)/Math.hypot(1,bend)
    const impact=clamp(speed/68)
    const field=sim.glassRainClock===sim.clock&&sim.glassRainField
    const exposure=field?paneExposure(field,side.sign):1-roofCover(sim,audio.seat,forward,across,height)
    const intensity=exposure*Math.sqrt(impact)
    if(intensity>0){
      const voice=side.glassRain??=audio.layer('noise',0,'bandpass',1.67)
      const thick=clamp((sim.wiperWet||0)*.44+mist*.56)
      const patter=1+.16*Math.sin(sim.clock*47.65+side.sign)+.12*Math.sin(sim.clock*23.14-side.sign)
      if(voice.balance)audio.set(voice.balance,interiorPan(audio.seat,forward,across,height),.025)
      audio.mix(voice,.017*intensity*patter*(1-.25*thick),(1930+1280*impact)*(1-.21*thick),undefined,.022)
      side.glassUntil=sim.clock+.29
      return
    }
  }
  if(side.glassRain){
    audio.set(side.glassRain.gain,0,.022)
    if(sim.clock>=side.glassUntil){side.glassRain.release();side.glassRain=null}
  }
}

function paneExposure(field,sign){
  if(!field.levels)return field.mean
  let total=0
  for(let row=0;row<=4;row++){
    const height=row*.25
    const drops=field.at(0,height)+2*field.at(.5*sign,height)+field.at(sign,height)
    total+=drops*(row===0||row===4?1:2)
  }
  return total/32
}

function wiperPan(sim,phase){
  const blades=sim.wiperBlades
  if(!blades?.length)return (sim.eyeOffset>0?.38:-.38)*Math.cos(phase*Math.PI*2)
  const stroke=Math.sin(phase*Math.PI)**2
  const lift=(sim.seat?.lift??0)/100,reach=(sim.seat?.reach??0)/100
  let total=0,balance=0
  for(const blade of blades){
    const angle=blade.angle-blade.angleSpan*stroke
    const sine=Math.sin(angle),cosine=Math.cos(angle)
    const across=blade.east-blade.direction*(.356*cosine+.008*sine)
    const rise=blade.up-.356*sine+.008*cosine
    const plane=blade.plane,depth=blade.south+(plane?.0036:.005)
    const lateral=plane?plane[0]*across+plane[4]*rise+plane[8]*depth+plane[12]:across
    const vertical=plane?plane[1]*across+plane[5]*rise+plane[9]*depth+plane[13]:rise
    const distance=plane?plane[2]*across+plane[6]*rise+plane[10]*depth+plane[14]:depth
    const range=Math.max(.01,Math.hypot(lateral,vertical-lift,distance-reach))
    const weight=blade.length/range
    balance+=weight*lateral/range
    total+=weight
  }
  return balance/total
}

function treadPan(side,front,rear,width){
  if(!side.interior)return side.sign*width
  const total=front+rear
  return total?(front*side.frontPan+rear*side.rearPan)/total:(side.frontPan+side.rearPan)*.5
}

function wallReflection(seat,sign,wall,across=0,along=0,vertical=seat.vertical){
  const image=sign*2*wall-across-seat.across,relative=along-seat.along
  const distance=Math.hypot(image,relative,vertical)
  const direct=Math.hypot(across-seat.across,relative,vertical)
  const path=seat.reflection??={}
  path.distance=distance;path.delay=(distance-direct)/343
  path.pan=(seat.roadCos*image-seat.roadSin*relative)/Math.max(.01,distance)
  return path
}

function movingReflection(sim,seat,sign,wall){
  const speed=sim.speed*seat.roadCos-sim.lat*seat.roadSin
  const lateral=sim.speed*seat.roadSin+sim.lat*seat.roadCos
  const delay=emissionDelay(-seat.along,2*sign*wall-seat.across,seat.vertical,speed,-lateral)
  const direct=emissionDelay(-seat.along,-seat.across,seat.vertical,speed,lateral)
  const reflection=wallReflection(seat,sign,wall,-lateral*delay,-speed*delay)
  reflection.delay=delay-direct
  const image=2*sign*wall+lateral*delay-seat.across
  const fraction=image?clamp((sign*wall-seat.across)/image):0
  const station=sim.progress+seat.along-(speed*delay+seat.along)*fraction
  reflection.cover=shelter(sim.path.track,station,sim.side+sign*wall)
  return reflection
}

function mountedImpact(sim,hit,seat){
  const {forward,right,pose,wall}=hit.contact
  const turn=pose?.yawRate??sim.yawRate??0
  const longitudinal=pose?.pace??sim.speed,lateral=pose?.drift??sim.lat
  const speed=longitudinal-seat.offset*turn,drift=lateral+seat.advance*turn
  const along=forward-seat.advance,across=right-seat.offset
  const time=emissionDelay(along,across,hit.height-seat.height,speed,drift)
  const east=along-speed*time,south=across-drift*time
  const angle=turn*time,cosine=Math.cos(angle),sine=Math.sin(angle)
  const distance=time*343
  const length=Math.hypot(distance,.35)
  const approach=(east*speed+south*drift)/length
  const receding=wall?0:(east*(longitudinal-right*turn)+south*(lateral+forward*turn))/length
  hit.doppler=clamp((343+approach)/(343+receding),.62,1.6)
  hit.airDistance=distance
  return interiorPan(seat,seat.advance+east*cosine+south*sine,seat.offset+south*cosine-east*sine,hit.height)
}

function impactEcho(sim,hit,seat,remote=false){
  const {contact,age}=hit
  if(!contact||sim.path.track.id!=='MC'||contact.speed<=4)return null
  const {roadSin:sine,roadCos:cosine,cabin}=seat
  const origin=collisionOrigin(sim,contact,seat.contactAxes??={},hit.height)
  if(remote&&!origin)return null
  const across=origin?origin.side-sim.side:contact.right*cosine+contact.forward*sine
  const length=sim.path.track.length
  const along=origin?wrap(origin.distance-sim.progress+length*.5,length)-length*.5:contact.forward*cosine-contact.right*sine
  const station=sim.progress+along
  const cover=shelter(sim.path.track,station,sim.side+across)
  if(cover<.1)return null
  const echoes=[]
  const vertical=(seat.mounted?seat.height:0)-hit.height
  const turn=sim.yawRate||0
  const speed=sim.speed*cosine-sim.lat*sine-seat.across*turn
  const lateral=sim.speed*sine+sim.lat*cosine+seat.along*turn
  const {pose,forward:arm,right:offset}=contact
  const heading=pose?.yaw!=null?pose.yaw-sim.road.yaw:pose?.heading??sim.yaw-sim.road.yaw
  const rotation=pose?.yawRate??turn
  const pace=(pose?.pace??sim.speed)-offset*rotation
  const drift=(pose?.drift??sim.lat)+arm*rotation
  const sourceForward=contact.wall?0:pace*Math.cos(heading)-drift*Math.sin(heading)
  const sourceSide=contact.wall?0:pace*Math.sin(heading)+drift*Math.cos(heading)
  for(const sign of [-1,1]){
    const forward=along-seat.along
    let reflectedAt=station-forward*.5,wall,travel,delay,relative,image
    for(let pass=0;pass<2;pass++){
      wall=sign*wallRange(sim,sign,4,reflectedAt)
      const right=2*wall-across-seat.across
      travel=emissionDelay(forward+speed*age,right+lateral*age,vertical,speed,lateral)
      delay=travel-age
      relative=forward-speed*delay
      image=right-lateral*delay
      const fraction=image?clamp((wall-seat.across-lateral*delay)/image):0
      reflectedAt=station-relative*(1-fraction)
    }
    if(travel<.0035+(hit.airDistance??0)/343)continue
    if((wall-across)*(wall-seat.across-lateral*delay)<=0)continue
    const wallCover=shelter(sim.path.track,reflectedAt,sim.side+wall)
    if(!wallCover)continue
    const distance=travel*343,angle=sim.yaw-sim.road.yaw+turn*delay
    const pan=(Math.cos(angle)*image-Math.sin(angle)*relative)/distance
    const level=Math.min(cover,wallCover)*(cabin?.27:.43)/(1+distance/21)
    const rayLength=Math.hypot(distance,.35)
    const receiver=(speed*relative+lateral*image)/rayLength
    const emitter=(sourceForward*relative-sourceSide*image)/rayLength
    const pitch=clamp((343+receiver)/(343+emitter),.62,1.6)
    const mirrored=2*wall-across
    const {rx,rz,grade,bank}=sim.road
    const anchor={world:true,echo:true,east:sim.x+rz*along+rx*mirrored,south:sim.z-rx*along+rz*mirrored,
      height:sim.y+grade*along-bank*mirrored+hit.height}
    echoes.push({delay,pan:clamp(pan,-.89,.89),level,distance,pitch,anchor})
  }
  return echoes
}

function reflectionDelay(audio,input,output,limit,ease){
  const {context}=audio
  function tap(){
    const delay=context.createDelay(limit),gain=context.createGain()
    gain.gain.value=0
    input.connect(delay).connect(gain).connect(output)
    return {delay,gain}
  }
  let active=tap(),previous=tap(),view,readyAt=0
  function update(time){
    const now=context.currentTime
    if(view!==audio.camera&&now>=readyAt){
      if(view!==undefined){
        const old=active
        active=previous
        previous=old
        rampGain(previous.gain.gain,now,.019)
        rampGain(active.gain.gain,now,.019,1)
        readyAt=now+.019
      }else active.gain.gain.value=1
      view=audio.camera
      audio.targets.delete(active.delay.delayTime)
    }
    if(view===audio.camera)audio.set(active.delay.delayTime,time,ease,now)
  }
  function release(){
    for(const channel of [active,previous]){
      input.disconnect(channel.delay)
      channel.delay.disconnect();channel.gain.disconnect()
    }
  }
  return {update,release}
}

function tunnelVoice(audio){
  const {context,cabin:input,compressor:output}=audio
  const send=context.createGain()
  send.gain.value=0
  input.connect(send)
  const sides=[-1,1].map(side=>{
    const returnGain=context.createGain()
    returnGain.gain.value=0;returnGain.connect(output)
    const late=context.createDelay(0.15)
    const absorb=context.createBiquadFilter(),feedback=context.createGain()
    const pan=context.createStereoPanner?.()
    late.delayTime.value=side<0?0.053:0.061
    absorb.frequency.value=3240;absorb.Q.value=-3
    feedback.gain.value=side<0?0.36:0.48
    const early=reflectionDelay(audio,send,absorb,.15,.065)
    absorb.connect(late).connect(feedback).connect(absorb)
    if(pan){pan.pan.value=side*0.75;absorb.connect(pan).connect(returnGain)}
    else absorb.connect(returnGain)
    return {side,early,late,absorb,feedback,pan,returnGain}
  })
  function update(sim,amount,cabin){
    const time=context.currentTime
    for(const {side,early,pan,returnGain} of sides){
      const reflection=movingReflection(sim,audio.seat,side,wallRange(sim,side,4))
      early.update(clamp(reflection.delay,1.34/343,48/343))
      if(pan)audio.set(pan.pan,.75*reflection.pan,.045)
      returnGain.gain.setTargetAtTime(reflection.cover*(cabin?0.13:0.205),time,0.09)
    }
    send.gain.setTargetAtTime(amount,time,0.045)
  }
  function release(){
    input.disconnect(send)
    for(const {early,late,absorb,feedback,pan,returnGain} of sides){
      returnGain.disconnect()
      early.release();late.disconnect();absorb.disconnect();feedback.disconnect();pan?.disconnect()
    }
  }
  return {update,release}
}

const coastalSources=new WeakMap()

function shorelineSources(path,coast){
  const existing=coastalSources.get(path)
  if(existing)return existing
  const {first,last,sides,water}=coast
  let minimum=Infinity
  for(const point of path.points)minimum=Math.min(minimum,point.y)
  const level=minimum-2.9
  const stride=Math.max(1,Math.round(12/path.step)),step=stride*path.step
  const offset=Math.ceil(first/step),samples=[]
  for(let index=offset;index*step<=last;index++){
    const road=path.get(index*stride),distance=index*step
    const span=coast.span??((road.width??path.track.width)+9.82+quaySpan(distance))
    const banks=[]
    for(const side of sides){
      const east=road.x+road.rx*span*side,south=road.z+road.rz*span*side
      const strength=water?water(east,south)*.78:1
      if(strength>.001)banks.push({east,south,strength,normalX:-side*road.rx,normalZ:-side*road.rz})
    }
    samples.push(banks)
  }
  const shore={offset,step,samples,level}
  coastalSources.set(path,shore)
  return shore
}

function waterfrontSound(audio,sim,station,cover,cabin,coast){
  const {clock,path,settings}=sim,{seat}=audio
  const progress=station+seat.along
  if(progress<coast.first-36||progress>coast.last+36||cover>=1){
    if(audio.quay){
      if(clock>=audio.quay.until)audio.releaseQuay()
      else{
        audio.set(audio.quay.water.gain,0,.06)
        audio.set(audio.quay.foam.gain,0,.044)
        if(audio.quay.rain)audio.set(audio.quay.rain.gain,0,.06)
      }
    }
    return
  }
  const quay=audio.quay??={water:audio.layer('noise',0,'bandpass',.78),foam:audio.layer('noise',0,'bandpass',.68)}
  const phase=progress/path.step,start=Math.floor(phase),fraction=phase-start
  const eye=path.get(start),next=path.get(start+1),shift=sim.side+seat.across
  const east=eye.x+shift*eye.rx+fraction*(next.x-eye.x+shift*(next.rx-eye.rx))
  const south=eye.z+shift*eye.rz+fraction*(next.z-eye.z+shift*(next.rz-eye.rz))
  const rightX=Math.cos(sim.yaw),rightZ=Math.sin(sim.yaw)
  const {step,offset,samples,level:waterLevel}=shorelineSources(path,coast)
  const wall=path.track.width+5.52
  const startLevel=roadHeight(eye,shift,wall),rise=roadHeight(next,shift,wall)-startLevel
  const seatLevel=seat.height+(sim.heave||0)+seat.advance*(sim.pitch||0)+seat.offset*(sim.roll||0)
  const height=startLevel+fraction*rise+seatLevel-waterLevel
  const first=Math.max(0,Math.ceil((progress-36)/step)-offset)
  const last=Math.min(samples.length-1,Math.floor((progress+36)/step)-offset)
  const forward=sim.speed-seat.offset*(sim.yawRate||0),right=sim.lat+seat.advance*(sim.yawRate||0)
  const bank=eye.bank+fraction*(next.bank-eye.bank)
  const climb=(forward*seat.roadCos-right*seat.roadSin)*rise/path.step-(right*seat.roadCos+forward*seat.roadSin)*bank
  let level=0,pan=0,crest=0,foam=0,foamPan=0,rain=0,rainPan=0
  let rollRate=0,foamRate=0,rainRate=0
  for(let index=first;index<=last;index++){
    const distance=(index+offset)*step
    const weight=clamp(1-Math.abs(distance-progress)/36)
    for(const bank of samples[index]){
      const deltaEast=bank.east-east,deltaSouth=bank.south-south
      const range=Math.hypot(deltaEast,deltaSouth,height)
      const amount=weight*weight*clamp(16/range,.2,1.35)*bank.strength
      const wave=quayWave(bank.east,bank.south,clock-range/343)
      const onshore=settings.wet?clamp((rainfallWind.east*bank.normalX+rainfallWind.south*bank.normalZ)/2.4,-1,1):0
      const pulse=clamp(.5+wave*5),spray=amount*(.036+.32*pulse*pulse)*(1+.29*onshore)
      const direction=(deltaEast*rightX+deltaSouth*rightZ)/range
      const approach=(forward*(deltaEast*rightZ-deltaSouth*rightX)-climb*height)/range+right*direction
      level+=amount
      pan+=amount*direction
      rollRate+=amount*approach
      crest+=amount*pulse
      foam+=spray
      foamPan+=spray*direction
      foamRate+=spray*approach
      if(settings.wet){
        const windward=clamp(.74-1.008*onshore)
        rain+=windward*amount
        rainPan+=windward*amount*direction
        rainRate+=windward*amount*approach
      }
    }
  }
  const pulse=crest/Math.max(.001,level),direction=clamp(pan/Math.max(.001,level),-.91,.91)
  const gain=(1-cover)*(settings.wet?1.28:1)*(cabin?.008:.026)
  if(quay.water.balance){
    audio.set(quay.water.balance,direction,.07)
    audio.set(quay.foam.balance,clamp(foamPan/Math.max(.001,foam),-.94,.94),.07)
  }
  const rollPitch=clamp(1+rollRate/(343*Math.max(.001,level)),.63,1.37)
  const foamPitch=clamp(1+foamRate/(343*Math.max(.001,foam)),.63,1.37)
  audio.mix(quay.water,gain*level*(.44+.51*pulse),(214+128*pulse)*rollPitch,undefined,.11)
  audio.mix(quay.foam,gain*foam,((cabin?1050:1770)+591*pulse)*foamPitch,undefined,.065)
  if(rain>.0001){
    const patter=quay.rain??=audio.layer('noise',0,'bandpass',1.42)
    if(patter.balance)audio.set(patter.balance,clamp(rainPan/rain,-.91,.91),.07)
    const rainPitch=clamp(1+rainRate/(343*rain),.63,1.37)
    audio.mix(patter,rain*(1-cover)*(cabin?.0044:.011),(2180+485*pulse)*rainPitch,undefined,.13)
    quay.rainUntil=clock+.4
  }else if(quay.rain){
    audio.set(quay.rain.gain,0,.06)
    if(clock>=quay.rainUntil){quay.rain.release();quay.rain=null}
  }
  quay.until=clock+.4
}

function spectatorField(path){
  const lanes=[new Float32Array(path.count),new Float32Array(path.count)]
  const radius=Math.ceil(92/path.step)
  for(const [center,side] of path.spectatorZones??[]){
    const lane=lanes[side<0?0:1],first=Math.round(center/path.step)
    for(let offset=-radius;offset<=radius;offset++){
      const index=(first+offset+path.count)%path.count
      const distance=(first+offset)*path.step-center
      lane[index]+=0.34*clamp(1-Math.abs(distance)/92)**2
    }
  }
  return lanes
}

function structureVoice(audio){
  const {context,cabin:input,compressor:output}=audio
  const returns=[-1,1].map(side=>{
    const filter=context.createBiquadFilter(),gain=context.createGain()
    const pan=context.createStereoPanner?.()
    filter.type='lowpass';filter.frequency.value=2800;filter.Q.value=-0.4
    gain.gain.value=0
    const delay=reflectionDelay(audio,input,filter,.17,.08)
    filter.connect(gain)
    if(pan){pan.pan.value=side*0.62;gain.connect(pan).connect(output)}
    else gain.connect(output)
    return {side,delay,filter,gain,pan}
  })
  function update(sim,cabin,verge,left,right){
    const speed=Math.hypot(sim.speed,sim.lat),curve=Math.abs(sim.path.get(sim.index).curve)
    for(const {side,delay,filter,gain,pan} of returns){
      const reflection=movingReflection(sim,audio.seat,side,side<0?left:right)
      const distance=clamp(reflection.distance*.5,1.2,52)
      if(pan)audio.set(pan.pan,.62*reflection.pan,.045)
      const amount=sim.path.track.id==='MC'?verge*(1-reflection.cover):Math.max(verge,reflection.cover*.92)
      const material=clamp(1-distance/58)*amount
      const resonance=clamp(curve*distance*0.075)
      delay.update(clamp(reflection.delay+0.012,0.016,0.145))
      audio.set(filter.frequency,(cabin?2100:3900)-resonance*1450,0.1)
      gain.gain.setTargetAtTime(material*(cabin?0.11:0.16)*(0.35+clamp(speed/38)*0.65),context.currentTime,0.08)
    }
  }
  function release(){
    for(const {delay,filter,gain,pan} of returns){delay.release();filter.disconnect();gain.disconnect();pan?.disconnect()}
  }
  return {update,release}
}

const recoveryInputs=globalThis.window?.PointerEvent?['keydown','pointerdown','pointerup']:['keydown','mousedown','touchend']

class RaceAudio {
  constructor(context){
    this.context=context
    this.master=context.createGain();this.master.gain.value=0
    this.master.connect(context.destination)
    this.noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate)
    const data=this.noise.getChannelData(0)
    for(let index=0;index<data.length;index++)data[index]=Math.random()*2-1
    this.sides=[]
    this.opponents=[]
    this.rims=Array(4).fill(null)
    this.flatSpots=Array(4).fill(null)
    this.sidewalls=Array(4).fill(null)
    this.enabled=false
    this.pendingStarts=new Set()
    this.gainStart=new WeakMap()
    this.bursts=new Map()
    this.impacts=new Set()
    this.body={}
    this.seat={}
    this.hubPan=new Float32Array(4)
    this.idleTimer=null
    this.sleepAfterFade=false
    this.sleeping=false
    this.closed=false
    this.targets=new WeakMap()
    this.onGesture=event=>{
      if(!event.isTrusted||event.repeat||this.sleeping||!this.waitingGesture)return
      if(event.type==='pointerdown'&&event.pointerType!=='mouse')return
      if(event.type==='pointerup'&&event.pointerType==='mouse')return
      this.wake(true)
    }
    this.onStateChange=()=>{
      if(context.state==='closed'){this.close();return}
      if(context.state==='running'){
        this.clearRecovery()
        if(this.sleeping)this.sleep()
      }else{
        const active=this.enabled
        if(this.sim&&sameSession(this,this.sim))rememberSilentFrame(this.sim,this)
        if(this.engine)this.interrupt()
        if(this.resumeRequested!==context.state)this.resumeRequested=null
        if(active)this.wake()
      }
    }
    context.addEventListener?.('statechange',this.onStateChange)
  }
  createLayers(car){
    const compressor=this.compressor=this.context.createDynamicsCompressor()
    compressor.threshold.value=-13;compressor.ratio.value=5;compressor.knee.value=8
    compressor.attack.value=0.004;compressor.release.value=0.16
    this.cabin=this.context.createBiquadFilter();this.cabin.frequency.value=11500;this.cabin.Q.value=-3
    this.cabin.connect(compressor).connect(this.master)
    this.engine=[this.layer('sine',-0.48),this.layer('sine',0.48),this.layer('sine',0,'bandpass',1.04)]
    this.car=car
    const voiceKey=`${car.id}/${car.type}/${car.cyl}`
    if(voiceKey!==this.voiceKey){
      this.profile=voiceProfile(car)
      this.waves=car.cyl?this.engine.map((layer,bank)=>cycleWave(this.context,this.profile,bank)):[]
      this.rivalWaves=[]
      this.voiceKey=voiceKey
    }
    this.waves.forEach((wave,bank)=>this.engine[bank].source.setPeriodicWave(wave))
    this.intake=this.layer('noise',-0.18,'bandpass',0.93)
    this.boost=this.layer('noise',0.25,'bandpass',2.4)
    this.motor=this.layer('sine',-0.09)
    this.inverter=this.layer('triangle',0.1)
    this.transmission=this.layer('triangle',0)
    this.brakes=this.layer('noise',0,'bandpass',5.1)
    this.abs=this.layer('sine',0)
    this.abs.source.setPeriodicWave(this.hydraulics??=hydraulicWave(this.context))
    this.sides=[-1,1].map(side=>({
      sign:side,
      wind:this.layer('noise',side*0.79,'bandpass',0.56),
      rain:null,
      wall:this.layer('noise',side*0.88,'bandpass',0.81),
      spectators:null,
      road:this.layer('noise',side*0.6,'lowpass',0.3),
      spray:this.layer('noise',side*0.76,'bandpass',0.82),
      kerb:this.layer('triangle',side*0.58),
      scrub:this.layer('noise',side*0.67,'bandpass',1.48),
      squeal:this.layer('noise',side*0.71,'bandpass',21)
    }))
  }
  releaseLayers(){
    for(const layer of this.engine??[])layer.release()
    for(const key of ['intake','boost','motor','inverter','transmission','backingGear','brakes','rearBrakes','abs']){
      this[key]?.release();this[key]=null
    }
    for(const side of this.sides){
      for(const key of ['wind','wall','road','spray','kerb','scrub','squeal'])side[key].release()
    }
    this.engine=null;this.sides=[];this.car=null
    this.cabin?.disconnect();this.compressor?.disconnect()
    this.cabin=null;this.compressor=null
    this.pendingStarts.clear()
  }
  startLayers(){
    const context=this.context
    const time=context.currentTime+(context.renderQuantumSize??128)/context.sampleRate
    for(const layer of this.pendingStarts){
      if(layer.ignition){
        const cycle=layer.ignition
        cycle.time=time
        cycle.start=time
        layer.frequency.setValueAtTime(cycle.rate,time)
        if(cycle.rate!==cycle.target)layer.frequency.setTargetAtTime(cycle.target,time,cycle.ease)
        this.targets.set(layer.frequency,cycle.target)
      }
      if(layer.phaseTime!=null){
        layer.phase=wrap(layer.phase+2*Math.PI*layer.phaseRate*(time-layer.phaseTime),2*Math.PI)
        layer.phaseTime=time
        layer.source.setPeriodicWave(flatWave(context,layer.phase))
      }
      this.gainStart.set(layer.gain,time)
      this.set(layer.gain,layer.initialGain,layer.initialEase,time)
      layer.start(time)
    }
    this.pendingStarts.clear()
    return time
  }
  fail(error){
    this.failed=true
    this.close()
    console.warn('无法启动赛车音频节点',error)
  }
  source(){
    const source=this.context.createBufferSource()
    source.buffer=this.noise
    return source
  }
  layer(type,pan,filterType='lowpass',quality=-1){
    const context=this.context,noise=type==='noise'
    const source=noise?this.source():context.createOscillator()
    if(noise)source.loop=true
    else source.type=type
    const filter=context.createBiquadFilter(),gain=context.createGain()
    filter.type=filterType;filter.Q.value=quality;gain.gain.value=0
    this.targets.set(gain.gain,0)
    source.connect(filter).connect(gain)
    let balance,stereo
    if(context.createStereoPanner){
      stereo=context.createStereoPanner();stereo.pan.value=pan
      balance=stereo.pan
      gain.connect(stereo).connect(this.cabin)
    }else gain.connect(this.cabin)
    const pending=this.pendingStarts
    function start(time){
      if(noise)source.start(time,Math.random()*2.9)
      else source.start(time)
      pending.delete(layer)
    }
    function release(ended=false){
      if(!pending.delete(layer)&&!ended&&context.state!=='closed')source.stop()
      source.disconnect();filter.disconnect();gain.disconnect();stereo?.disconnect()
    }
    const layer={source,frequency:source.frequency,cutoff:filter.frequency,gain:gain.gain,balance,start,release,initialGain:0,initialEase:0.033}
    pending.add(layer)
    return layer
  }
  set(param,value,ease=0.033,time=this.context.currentTime){
    if(this.targets.get(param)===value)return
    const start=this.gainStart.get(param)
    if(start!==undefined){
      if(time<start){
        param.cancelScheduledValues(start)
        time=start
      }else if(time>start)this.gainStart.delete(param)
    }
    if(!this.targets.has(param)&&param!==this.master.gain)param.setValueAtTime(value,time)
    else param.setTargetAtTime(value,time,ease)
    this.targets.set(param,value)
  }
  mix(layer,volume,cutoff,pitch,ease=0.033,time=this.context.currentTime,pitchEase=ease){
    if(layer.frequency)this.set(layer.frequency,pitch,pitchEase,time)
    this.set(layer.cutoff,cutoff,ease,time)
    if(this.pendingStarts.has(layer)){
      layer.initialGain=volume;layer.initialEase=ease
    }else this.set(layer.gain,volume,ease,time)
  }
  rotatingTone(layer,volume,cutoff,pitch,ease=.022,pitchEase=ease){
    if(!volume){this.set(layer.gain,0,ease);return}
    if(this.targets.get(layer.gain)===0&&layer.gain.value<1e-5)this.targets.delete(layer.frequency)
    this.mix(layer,volume,cutoff,pitch,ease,this.context.currentTime,pitchEase)
  }
  driveTone(owner,key,volume,cutoff,pitch,ease=.022,pitchEase=ease){
    const layer=owner[key],tones=owner.tones
    if(volume>0&&tones?.[key]>0&&this.pendingStarts.has(layer)){
      const age=this.clock-tones.clock
      if(age>=0&&age<=contactWindow){
        const start=pitch+(tones[key]-pitch)*Math.exp(-age/pitchEase)
        this.set(layer.frequency,start,pitchEase)
        this.mix(layer,volume,cutoff,pitch,ease,this.context.currentTime,pitchEase)
        return
      }
    }
    this.rotatingTone(layer,volume,cutoff,pitch,ease,pitchEase)
  }
  engineTone(owner,layer,bank,offset,volume,cutoff,pitch,ease,time,pitchEase){
    if(this.car.cyl){
      if(!layer.ignition){
        const cycle=layer.ignition={time,target:pitch,rate:pitch,ease:pitchEase,phase:0}
        const tones=owner.tones
        if(tones?.ignition&&this.clock>=tones.clock&&this.clock-tones.clock<=contactWindow){
          cycle.phase=tones.ignition.phase
          cycle.rate=tones.ignition.rate
          cycle.time=time-(this.clock-tones.clock)
          advanceCycle(cycle,time)
          layer.source.setPeriodicWave(cycleWave(this.context,this.profile,bank,offset+cycle.phase*this.profile.pulses))
        }
      }else{
        const cycle=layer.ignition
        if(time<cycle.start){
          time=cycle.start
          if(cycle.target!==pitch){
            layer.frequency.cancelScheduledValues(time)
            layer.frequency.setValueAtTime(cycle.rate,time)
            this.targets.set(layer.frequency,cycle.rate)
          }
        }else advanceCycle(cycle,time)
        if(cycle.target!==pitch){cycle.target=pitch;cycle.ease=pitchEase}
      }
    }
    this.mix(layer,volume,cutoff,pitch,ease,time,pitchEase)
  }
  moveSource(layer,pan,voice){
    const {balance}=layer
    if(!balance)return
    const previous=this.targets.get(balance)??pan
    const travel=Math.abs(pan-previous)
    const crossing=clamp(travel*2)*voice.panInterval
    const ease=Math.max(voice.panEase,crossing)
    this.set(balance,pan,ease)
    return ease
  }
  reserveImpactLayers(count,owner){
    if(owner)return this.impacts.size+count<=12
    while(this.impacts.size+count>18){
      const now=this.context.currentTime
      let selected,quietest=Infinity
      for(const source of this.impacts){
        const release=this.bursts.get(source)
        const weight=remainingImpact(release.event,now-release.start)
        if(weight<quietest){quietest=weight;selected=release}
      }
      if(!selected)return false
      selected.fade(now)
    }
    return true
  }
  burst(frequency,level,duration,delay=0,pan,resonance=0,owner,offset=Math.random()*2,endFrequency=frequency*.28,anchor,attack=.003,partner){
    if(!(level>.0001))return
    if(delay<0){
      const age=-delay
      if(duration-age<=.006)return
      frequency*=(endFrequency/frequency)**(age/duration)
      const ramp=Math.max(.001,attack-age)
      level*=(.0001/level)**clamp((age+ramp-attack)/Math.max(.003,duration-attack))
      attack=ramp
      offset+=age
      duration-=age
      delay=0
    }
    if(resonance&&!this.reserveImpactLayers(1,owner))return
    const context=this.context,start=context.currentTime+delay,source=this.source()
    const filter=context.createBiquadFilter(),gain=context.createGain()
    gain.gain.value=0
    const stereo=(pan||anchor)&&context.createStereoPanner?context.createStereoPanner():null
    if(resonance){filter.type='bandpass';filter.Q.value=resonance;this.impacts.add(source)}
    filter.frequency.setValueAtTime(frequency,start)
    filter.frequency.exponentialRampToValueAtTime(endFrequency,start+duration)
    gain.gain.setValueAtTime(0,start)
    gain.gain.linearRampToValueAtTime(level,start+attack)
    gain.gain.exponentialRampToValueAtTime(0.0001,start+duration)
    source.connect(filter).connect(gain)
    if(stereo){stereo.pan.value=pan;gain.connect(stereo).connect(this.cabin)}
    else gain.connect(this.cabin)
    const release=()=>{
      source.onended=null
      this.bursts.delete(source)
      this.impacts.delete(source)
      owner?.bursts.delete(source)
      partner?.bursts.delete(source)
      source.disconnect();filter.disconnect();gain.disconnect();stereo?.disconnect()
    }
    release.start=start
    release.balance=stereo?.pan
    release.event={frequency,endFrequency,level,duration,attack,pan,resonance,offset,anchor,rival:owner?.rival,serial:owner?.resetSerial,
      camera:this.camera,cameraSerial:this.cameraSerial,partner:partner?.rival,partnerSerial:partner?.resetSerial}
    if(owner||pan!==undefined||resonance){
      release.fade=now=>{
        if(now<=start){source.stop();release();return}
        release.event=null
        rampGain(gain.gain,now,.012)
        source.stop(now+.013)
        this.impacts.delete(source)
        release.fade=null
      }
    }
    this.bursts.set(source,release)
    if(owner)(owner.bursts??=new Set()).add(source)
    if(partner)(partner.bursts??=new Set()).add(source)
    source.onended=release
    source.start(start,offset,duration)
    return release
  }
  resumeBursts(sim,pending,sources,savedSeat){
    const {clock,car}=sim
    const restoredVoice=(rival,serial)=>{
      if(!rival||serial!==rival.resetSerial)return
      const index=sim.rivals.indexOf(rival)
      if(!resumableSource(sources?.[index],rival,clock,car))return
      const voice=this.opponents[index]
      if(voice?.rival===rival)return voice
    }
    const seatMoved=seatShifted(savedSeat,this.seat)
    if(this.impacts.size+pending.length>12){
      for(const event of pending)event.weight=event.resonance?remainingImpact(event,clock-event.arrival):0
      pending.sort((first,second)=>second.weight-first.weight)
    }
    for(const event of pending){
      if(event.resonance&&this.impacts.size>=(event.rival?12:18))continue
      const owner=restoredVoice(event.rival,event.serial)
      const partner=restoredVoice(event.partner,event.partnerSerial)
      if(event.rival&&!owner||event.partner&&!partner)continue
      const changed=event.camera!==this.camera||event.cameraSerial!==this.cameraSerial
      if(changed||seatMoved){
        if(!followImpact(event,this,event.arrival-clock)&&changed)continue
      }
      const release=this.burst(event.frequency,event.level,event.duration,event.arrival-clock,event.pan,event.resonance,owner,event.offset,event.endFrequency,event.anchor,event.attack,partner)
      if(!changed&&!seatMoved&&release?.balance&&event.resumePan!=null&&event.resumePan!==event.pan){
        release.balance.setValueAtTime(event.resumePan,release.start)
        release.balance.setTargetAtTime(event.pan,release.start,.017)
      }
    }
  }
  wheelSplash(sim,wheel,wet,travel,flux,total,splash,power){
    const seat=this.seat,turn=sim.yawRate||0
    const station=axlePosition(sim.car,wheel),height=wheel.bump??0
    const speed=sim.speed-seat.offset*turn,lateral=sim.lat+seat.advance*turn
    const time=seat.mounted?emissionDelay(station-seat.advance,wheel.offset-seat.offset,height-seat.height,speed,lateral):0
    const anchor={forward:station-speed*time,right:wheel.offset-lateral*time,height,flank:wheel.side*.74}
    const pan=impactPan(seat,anchor)
    const rate=clamp(travel/84),gain=power*Math.sqrt(flux/total)
    this.burst((wheel.front?2040:1760)+rate*1150,gain,.11+.1*splash,time-wet.entryAge,pan,0,undefined,undefined,undefined,anchor)
  }
  opponentSplash(sim,voice,listener,axes,east,height,south,cabin,total,landing,entrySpeed){
    const power=Math.sqrt(clamp(total/52))
    const energy=Math.max(landing,clamp((entrySpeed/total-9)/33)*power)
    for(const wheel of voice.rival.wheels){
      const wet=voice.wetWheels[wheel.corner]
      if(!wet.volume)continue
      const age=wet.entryAge,station=axlePosition(sim.car,wheel)
      const gap=wheelImpact(sim,voice,listener,axes,east,height,south,station,wheel.offset,wheel.bump??0,wheel.bumpVelocity,age)
      const gain=(cabin?.14:.24)*energy*Math.sqrt(wet.volume/total)*axes.level*clamp((45-gap)/10)
      this.burst(axes.tone*(1930+24*wet.travel),gain,.11+.08*power,gap/343-age,listener.pan,0,voice,undefined,undefined,worldAnchor(listener,axes))
    }
  }
  gearStrike(setup,down,force,age,pan,pitch=1,owner){
    const duration=.049+setup.shiftTime*.54
    if(age>=duration)return
    const attack=clamp(1-setup.shiftTime/.29)
    const tone=(280+243*attack)*(down?.88:1)*pitch
    this.burst(tone,force,duration,-age,pan,0,owner)
  }
  tailPop(sim,tone,gain,duration,delay){
    const pending=this.pops??=[]
    pending.push({clock:sim.clock+delay,tone,gain,duration})
  }
  playerPops(sim){
    const pending=this.pops
    if(!pending?.length)return
    const {speed,lat,yawRate}=sim
    const along=tailStation(sim),lift=tailHeight(sim)
    const lateral=lat+along*(yawRate||0)
    const {advance,offset,height,mounted}=this.seat
    const travel=emissionDelay(along-advance,-offset,lift-height,speed,lateral)
    const pan=mounted?interiorPan(this.seat,along-speed*travel,-lateral*travel,lift):0
    for(let index=pending.length-1;index>=0;index--){
      const event=pending[index],age=sim.clock-event.clock
      if(age<0)continue
      pending.splice(index,1)
      this.burst(event.tone,event.gain,event.duration,travel-age,pan)
    }
  }
  opponentPop(sim,voice,listener,axes,east,height,south,cabin){
    const pending=voice.pops??=[]
    if(voice.exhaustCut){
      const {shiftTime}=sim.setup
      pending.push({clock:voice.gearStart+shiftTime*.31,tone:2200,level:.14*voice.exhaustCut,duration:.052+shiftTime*.28})
    }else if(voice.exhaustLift){
      pending.push({clock:sim.clock+.073,tone:1800,level:.18*voice.exhaustLift,duration:.129})
      if(voice.rev>.76)pending.push({clock:sim.clock+.154,tone:970,level:.15*voice.exhaustLift,duration:.116})
    }
    for(let index=pending.length-1;index>=0;index--){
      const event=pending[index],age=sim.clock-event.clock
      if(age<0)continue
      pending.splice(index,1)
      if(age>event.duration+65/343)continue
      const mount=exhaustMount(sim,voice.rival,voice.exhaustMount??={})
      const range=wheelImpact(sim,voice,listener,axes,east,height,south,mount.along,mount.across,mount.lift,0,age)
      const gain=(cabin?.63:1)*axes.level*clamp((65-range)/25)
      this.burst(event.tone*axes.tone,event.level*gain,event.duration,range/343-age,listener.pan,0,voice)
    }
  }
  opponentVent(sim,voice,listener,axes,east,height,south,cabin){
    const [lag,share]=sim.setup.turbo
    const station=turboStation(sim.car)
    const range=wheelImpact(sim,voice,listener,axes,east,height,south,station,0,sim.car.height*.43)
    const gain=(cabin?.63:1)*axes.level*clamp((48-range)/20)
    const pitch=3320+voice.rev*1380+voice.vent*560
    this.burst(pitch*axes.tone,voice.vent*(.039+.075*share)*gain,.127+.59*lag+.091*voice.vent,range/343,listener.pan,0,voice)
  }
  opponentTurbo(sim,voice,listener,axes,east,height,south){
    const {charger}=voice
    const pressure=transmittedRoad(voice,turboChannels,charger.boost)
    const spool=transmittedRoad(voice,turboChannels+1,sim.setup.gearbox==='mp4'?charger.turbine:charger.boost)
    const residual=clamp(spool-pressure)
    const strength=spool*(.006*pressure+.012*residual)
    if(strength*voice.heardRoad.direct>.0001){
      const gap=movingSource(listener,axes,east,height,south,turboStation(sim.car),0,sim.car.height*.43)
      const gain=strength*sourceLevel(sim,voice,listener,axes,gap,54,24)
      if(gain>.00005){
        const layer=voice.turbine??=this.layer('sine',listener.pan)
        const ease=this.moveSource(layer,listener.pan,voice)??voice.panEase
        this.driveTone(voice,'turbine',gain,axes.clarity*5400,(650+spool*2850)*listener.sourcePitch,.018,ease)
        layer.until=sim.clock+.25
        return
      }
    }
    if(voice.turbine){
      this.set(voice.turbine.gain,0,.018)
      if(sim.clock>=voice.turbine.until){voice.turbine.release();voice.turbine=null}
    }
  }
  collision(hit,pan,distance=0,level=1,owner){
    const material=impactSound(this.sim,owner?.rival,hit)
    const contact=hit.contact
    hit.water=contact&&material!==tyreSound&&material!==padSound?contactWater(this.sim,owner?.rival,contact.forward,contact.right,hit.height,undefined,contact.snapshot):0
    if(hit.contact?.wall===false){
      const pending=this.pendingContacts??=[]
      for(const event of pending){
        if(event.owner===owner||event.paired)continue
        if(!matchingContact(event.hit.contact,hit.contact,event.owner?.rival??this.sim.player,owner?.rival??this.sim.player))continue
        event.paired=true
        event.hit.partner=owner
        if(event.hit.doppler!=null&&hit.doppler!=null)event.hit.doppler=(event.hit.doppler+hit.doppler)*.5
        const heavy=impactPriority(event.hit)===2||impactPriority(hit)===2
        event.hit.graze=heavy?0:Math.max(event.hit.graze,hit.graze)
        event.hit.lensOnly=!heavy&&(event.hit.lensOnly||hit.lensOnly)
        event.hit.glass=Math.max(event.hit.glass,hit.glass)
        mergeLenses(event.hit,hit,false)
        if(hit.composite!=null&&event.hit.composite!=null)event.hit.composite=(event.hit.composite+hit.composite)*.5
        if(material===tyreSound)event.material=material
        event.hit.water=event.material===tyreSound?0:(event.hit.water+hit.water)*.5
        return
      }
      pending.push({hit,pan,distance,level,owner,material})
    }else this.playCollision(hit,pan,distance,level,owner,material)
  }
  playCollision(hit,pan,distance,level,owner,material){
    const {partner}=hit
    const delay=(owner?distance:hit.airDistance??0)/343-hit.age
    const bodyDelay=owner?delay:-hit.age
    const anchor=owner?hit.origin:hit.contact?{forward:hit.contact.forward,right:hit.contact.right,height:hit.height,flank:.86*hit.side}:undefined
    if(hit.graze){
      const speed=clamp(hit.graze/47),pressure=clamp(hit.speed/2.4)
      const pulse=hit.pulse??1
      const gain=level*Math.sqrt(speed*pressure)*material.volume*(.26-.095*hit.water)*pulse
      const tone=scrapePitch(this.car,material,hit.composite,hit.pitchSpeed??speed,pulse)*(hit.clarity??1)*(hit.doppler??1)
      this.burst(tone,gain,.053,delay,pan,1.29,owner,undefined,undefined,anchor,undefined,partner)
      if(!hit.lens)return
      hit.lensOnly=true
    }
    const {mass}=this.car
    const energy=(hit.contact?.wall===false ? .25 : .5)*mass*hit.speed**2
    const force=clamp(Math.sqrt(energy/126000))
    const fracture=Math.max(hit.glass,hit.lens,hit.lensOnly?0:material.fracture*clamp((energy-16500)/78500))
    const composite=hit.composite??panelComposite(this.car)
    const sliding=clamp(frictionSpeed(hit.contact)/47)
    const friction=sliding*(1-.44*hit.water)
    const duration=(.12+force*(.32-composite*.14)+friction*.072)*material.decay
    const bassDuration=.14+force*.27
    const glassDuration=.17+fracture*.12-hit.glass*.06-Math.max(0,hit.lens-hit.glass)*.09
    const tail=(.14+force*.12)*(material===tyreSound?material.decay:1)
    const panelLayers=hit.lensOnly?0:Number(bassDuration+bodyDelay>.006)+Number(duration+delay+.007>.006)
    const dryLayers=panelLayers+Number(fracture>0&&glassDuration+delay+.022>.006)
    const capacity=12-this.impacts.size-dryLayers
    if(owner&&capacity<0)return
    if(owner)hit.airDistance=distance
    const reflections=hit.lensOnly||owner&&(!capacity||distance>=45)?null:impactEcho(this.sim,hit,this.seat,!!owner)?.filter(echo=>tail+.007+echo.delay>.006)
    if(owner&&reflections?.length>capacity){
      reflections.sort((first,second)=>second.level-first.level)
      reflections.length=capacity
    }
    const layers=dryLayers+(reflections?.length||0)
    if(!layers||!this.reserveImpactLayers(layers,owner))return
    const gain=force*level/Math.sqrt(1+this.impacts.size*0.17)
    const resonance=(1+hit.nose*.13)*clamp((1350/mass)**.24,.85,1.24)
    const tone=resonance*(hit.doppler??1)
    const clarity=hit.clarity??1
    const bodyPan=owner?pan:pan*0.42
    const naturalRing=(820+composite*460)*resonance*material.ring*Math.sqrt(clarity)
    const ring=naturalRing*(hit.doppler??1)
    if(panelLayers){
      this.burst(224*(owner?tone:resonance)*material.bass,gain*2.48*material.bass,bassDuration,bodyDelay,bodyPan,.86,owner,undefined,undefined,anchor&&!owner?{...anchor,body:true}:anchor,undefined,partner)
      this.burst(ring,gain*material.volume*(1.04+friction*.22),duration,delay+.007,pan,1.15,owner,undefined,undefined,anchor,undefined,partner)
    }
    if(fracture>0){
      const brightness=(3310+composite*2540+Math.max(hit.glass*1790,hit.lens*2690))*tone*clarity/(1+distance/46)
      const intensity=gain*fracture*clarity*(.42+.2*composite+hit.glass*.19)
      let glassAnchor=anchor
      if(hit.lamp&&anchor&&!owner){
        const lamp={forward:this.car.length*.49*hit.lamp.along,right:this.car.width*.48*.72*hit.lamp.across,
          height:this.car.height*.43,share:Math.min(hit.lens,hit.lamp.level)**2/(fracture**2+hit.glass**2)}
        glassAnchor={...anchor,lamp}
      }
      const direction=glassAnchor?.lamp?impactPan(this.seat,glassAnchor,pan):pan
      this.burst(brightness,intensity,glassDuration,delay+0.022,direction,1.48+hit.glass*1.17,owner,undefined,undefined,glassAnchor,undefined,partner)
    }
    if(reflections)for(const echo of reflections){
      const frequency=naturalRing*echo.pitch/(1+echo.distance/54)
      const mix=owner?clamp((45-distance)/18):1
      this.burst(frequency,gain*mix*echo.level*material.volume,tail,.007+echo.delay,echo.pan,.91,owner,undefined,undefined,echo.anchor,undefined,partner)
    }
  }
  releaseBursts(viewChange=false,seatMoved=false){
    const now=this.context.currentTime
    for(const [source,release] of this.bursts){
      if(viewChange||seatMoved){
        if(!release.fade)continue
        const event=release.event
        if(followImpact(event,this,release.start-now)){
          if(release.balance){
            if(release.start>now)release.balance.setValueAtTime(event.pan,now)
            else release.balance.setTargetAtTime(event.pan,now,.017)
          }
          continue
        }
        if(!viewChange)continue
        if(release.start<now){release.fade(now);continue}
      }
      if(this.context.state!=='closed')source.stop()
      release()
    }
  }
  scraping(voice,sim,direction,gain,tone,wall){
    const saved=voice.savedScrape
    if(saved)voice.savedScrape=null
    if(voice.scrape&&(sim.clock-voice.scrape.clock>contactWindow||gain&&voice.scrape.wall!==wall)){
      this.retireLayer(voice.scrape,true)
      voice.scrape=null
    }
    if(!gain){
      if(voice.scrape)this.set(voice.scrape.gain,0,0.022)
      return
    }
    const scrape=voice.scrape??=this.layer('noise',direction,'bandpass',1.29)
    scrape.wall=wall;scrape.clock=sim.clock
    if(saved&&saved.wall===wall){
      const age=sim.clock-saved.clock
      if(age>=0&&age<=contactWindow){
        this.set(scrape.cutoff,tone+(saved.cutoff-tone)*Math.exp(-age/.014))
        if(scrape.balance&&saved.pan!=null){
          const ease=voice===this.body ? .017 : voice.panEase
          this.set(scrape.balance,direction+(saved.pan-direction)*Math.exp(-age/ease))
        }
      }
    }
    if(voice===this.body){
      if(scrape.balance)this.set(scrape.balance,direction,.017)
    }else this.moveSource(scrape,direction,voice)
    this.mix(scrape,gain,tone,undefined,.014)
  }
  retireLayer(layer,fade){
    if(!layer)return
    if(!fade||this.pendingStarts.has(layer)||layer.gain.value<.0001||this.context.state!=='running'){
      layer.release()
      return
    }
    const now=this.context.currentTime
    const retiring=this.retiring??=new Set()
    rampGain(layer.gain,now,.012)
    function finish(ended=false){
      if(!retiring.delete(finish))return
      layer.source.onended=null
      layer.release(ended)
    }
    retiring.add(finish)
    layer.source.onended=()=>finish(true)
    layer.source.stop(now+.013)
  }
  releaseOpponentLayers(voice,fade=true){
    for(const key of opponentLayers){
      this.retireLayer(voice[key],fade)
      voice[key]=null
    }
    this.releasePulses(voice,fade)
    voice.car=null
    voice.pops=null;voice.charger=null;voice.exhaustLoad=0
    voice.wheelHistory=null
    voice.rateClock=undefined
    voice.history=voice.roadHistory=null
    voice.wetWheels=null
  }
  releaseOpponent(voice,fade=true){
    this.releaseOpponentLayers(voice,fade)
    if(voice.bursts)for(const source of voice.bursts){
      const release=this.bursts.get(source)
      if(fade&&release.start<this.context.currentTime){
        release.fade?.(this.context.currentTime)
        continue
      }
      if(this.context.state!=='closed')source.stop()
      release()
    }
  }
  releaseOpponents(count=0,fade=false){
    while(this.opponents.length>count)this.releaseOpponent(this.opponents.pop(),fade)
  }
  releaseScrapes(){
    this.body.scrape?.release();this.body.scrape=null
    this.plank?.release();this.plank=null
    for(const voice of this.opponents){
      voice.scrape?.release();voice.scrape=null
      voice.brake?.release();voice.brake=null
    }
    for(const side of this.sides){
      side.whistle?.release();side.whistle=null
      side.pavers?.release();side.pavers=null
      side.steam?.release();side.steam=null
      side.rain?.release();side.rain=null
      side.glassRain?.release();side.glassRain=null
      const spectators=side.spectators
      if(spectators?.roof){spectators.roof.release();spectators.roof=null}
    }
    this.wiper?.release();this.wiper=null;this.wiperPhase=null
    this.frontMotor?.release();this.frontMotor=null
    this.frontInverter?.release();this.frontInverter=null
    this.turbine?.release();this.turbine=null
    this.releasePulses(this)
  }
  releasePulses(owner,fade=false){
    for(const voices of [owner.rims,owner.flatSpots,owner.sidewalls,owner.leaks]){
      if(!voices)continue
      for(const voice of voices)this.retireLayer(voice,fade)
      voices.fill(null)
    }
  }
  rollingPulse(sim,index,voices,gain,rate,cutoff,owner=this,pan,pulse){
    let voice=voices[index]
    if(!gain){
      if(voice){
        this.set(voice.gain,0,.015)
        voice.phaseTime=undefined
        if(sim.clock>voice.until){voice.release();voices[index]=null}
      }
      return
    }
    const contact=pulse?.contact||0
    const movedSpot=contact&&voice&&Math.cos(voice.spot-pulse.spot)<.8
    if(voice&&(voice.contact!==contact||contact&&voice.phaseTime==null||movedSpot)){
      this.retireLayer(voice,true)
      voice=voices[index]=null
    }
    if(pan==null)pan=this.seat.mounted?this.hubPan[index]:sim.wheels[index].side*.62
    if(!voice){
      const layer=this.layer('sine',pan)
      layer.contact=contact
      layer.spot=pulse?.spot
      if(!contact){
        const wave=voices===owner.rims?(this.rimWave??=rimWave(this.context)):(this.flatWave??=flatWave(this.context))
        layer.source.setPeriodicWave(wave)
      }
      layer.frequency.value=rate
      voices[index]=layer
    }else if(owner!==this)this.moveSource(voice,pan,owner)
    else if(voice.balance)this.set(voice.balance,pan,.018)
    const layer=voices[index]
    if(contact){
      const now=this.context.currentTime,turn=2*Math.PI
      const sample=owner===this?sim.clock:owner.arrival
      if(this.pendingStarts.has(layer)){
        layer.phase=pulse.phase;layer.phaseTime=now;layer.phaseRate=rate;layer.phaseSample=sample
      }else if(now>layer.phaseTime&&sample!==layer.phaseSample){
        const elapsed=now-layer.phaseTime
        layer.phase=wrap(layer.phase+turn*layer.phaseRate*elapsed,turn)
        layer.phaseTime=now;layer.phaseSample=sample
        const error=wrap(pulse.phase-layer.phase+Math.PI,turn)-Math.PI
        layer.phaseRate=rate+error/turn/Math.max(1/rate,elapsed*1.5)
      }
      rate=layer.phaseRate
      if(this.targets.get(layer.frequency)!==rate){
        layer.frequency.setValueAtTime(rate,now)
        this.targets.set(layer.frequency,rate)
      }
      this.mix(layer,gain,cutoff,rate,.027,now)
    }else{
      layer.phaseTime=undefined
      this.rotatingTone(layer,gain,cutoff,rate,.027)
    }
    layer.until=sim.clock+.3
  }
  leakNoise(owner,index,clock,gain,tone,pan){
    const leak=owner.leaks?.[index]
    if(!(gain>.0001)){
      if(leak){
        this.set(leak.gain,0,.04)
        if(clock>=leak.until){leak.release();owner.leaks[index]=null}
      }
      return
    }
    const leaks=owner.leaks??=[]
    const layer=leaks[index]??=this.layer('noise',pan,'bandpass',1.9)
    if(owner!==this)this.moveSource(layer,pan,owner)
    else if(layer.balance)this.set(layer.balance,pan,.018)
    this.mix(layer,gain,tone,undefined,.043)
    layer.until=clock+.34
  }
  axleBrakes(sim,index,speed,pace){
    const left=sim.wheels[index],right=sim.wheels[index+1]
    const leftHeat=left.brakeHeat||0,rightHeat=right.brakeHeat||0
    const power=leftHeat+rightHeat
    const key=index?'rearBrakes':'brakes'
    if(!power){
      if(this[key])this.set(this[key].gain,0)
      return
    }
    const system=sim.setup.brakes
    const share=leftHeat/power,other=rightHeat/power
    const heat=clamp((share*left.brakeTemp+other*right.brakeTemp)/system.fade)
    const fade=share*brakeFade(system,left)+other*brakeFade(system,right)
    const film=share*(left.rotorFilm??0)+other*(right.rotorFilm??0)
    const travel=share*treadSpeed(left,speed)+other*treadSpeed(right,speed)
    const friction=clamp(travel/3.5)*Math.sqrt(clamp(power/(sim.car.mass*9.81*Math.max(3,travel))))
    const pan=this.seat.mounted?share*this.hubPan[index]+other*this.hubPan[index+1]:.76*(other-share)
    const layer=this[key]??=this.layer('noise',pan,'bandpass',5.1)
    if(layer.balance)this.set(layer.balance,pan)
    const tone=brakeTone(travel,heat,fade,film)
    this.mix(layer,friction*(.053+.076*(1-pace)+.063*heat+.056*fade),tone)
  }
  wheelNoise(sim,index,load,cabin,fresh){
    const wheel=sim.wheels[index]
    const pulse=this.pulse??={}
    wheelPulses(pulse,sim.settings,wheel,load)
    this.rollingPulse(sim,index,this.rims,pulse.rim*(cabin?.089:.063),pulse.rate,wheel.front?472:382)
    this.rollingPulse(sim,index,this.flatSpots,pulse.flat*(cabin?.134:.084),pulse.rate,wheel.front?163:132,this,undefined,pulse)
    this.rollingPulse(sim,index,this.sidewalls,pulse.flex*(cabin?.113:.071),pulse.rate,wheel.front?105:89)
    const leak=escapingAir(sim.settings,wheel,Math.abs(sim.speed))
    if(leak||this.leaks?.[index]){
      const pan=this.seat.mounted?this.hubPan[index]:wheel.side*.73
      this.leakNoise(this,index,sim.clock,leak*(cabin?.041:.068),2750+2400*leak,pan)
    }
    const strike=rimImpact(this.body,sim,wheel,load,fresh)
    if(strike)this.burst(wheel.front?1480:1110,strike*(cabin?.25:.18),.064,0,this.seat.mounted?this.hubPan[index]:wheel.side*.73,2.3)
  }
  windshield(sim,cabin){
    if(!cabin||sim.car.type==='F'||!sim.settings.wet||!Number.isFinite(sim.wiperPhase)){
      this.wiperPhase=null
      if(this.wiper){
        this.set(this.wiper.gain,0,.012)
        this.wiperUntil=Math.min(this.wiperUntil,sim.clock+.09)
        if(sim.clock>=this.wiperUntil){this.wiper.release();this.wiper=null}
      }
      return
    }
    const phase=sim.wiperPhase,wet=clamp(sim.wiperWet||0),previous=this.wiperPhase
    const previousTime=this.wiperTime,elapsed=sim.clock-previousTime
    const linked=previous!=null&&elapsed>0&&elapsed<=.68
    this.wiperPhase=phase;this.wiperTime=sim.clock
    const frequency=.9+.46*wet
    if(linked){
      const turn=sim.wiperReverseAt===undefined
        ?(phase>=.5&&(previous<.5||phase<previous)?sim.clock-(phase-.5)/frequency:null):sim.wiperReverseAt
      const stop=sim.wiperReturnAt===undefined
        ?(phase<previous&&phase<.5?Math.min(sim.clock,previousTime+(1-previous)/frequency):null):sim.wiperReturnAt
      const parked=(stop??-Infinity)>(turn??-Infinity)
      const instant=parked?stop:turn,age=sim.clock-instant
      if(instant!=null&&instant>previousTime&&age>=0&&age<.071){
        const remaining=1-age/.071
        this.burst((parked?328:514)*(.28+.72*remaining),(.135-.056*wet)*remaining**2,Math.max(.007,.071-age),0,wiperPan(sim,parked?0:.5))
      }
    }
    if(!phase){
      if(this.wiper){
        this.set(this.wiper.gain,0,.024)
        if(sim.clock>=this.wiperUntil){this.wiper.release();this.wiper=null}
      }
      return
    }
    const voice=this.wiper??=this.layer('noise',0,'bandpass',2.4)
    const rate=Math.abs(Math.sin(phase*Math.PI*2))*frequency/1.13
    if(voice.balance)this.set(voice.balance,wiperPan(sim,phase),.022)
    this.mix(voice,rate*(.088-.032*wet),530+434*rate+310*(1-wet),undefined,.019)
    this.wiperUntil=sim.clock+.4
  }
  releaseTunnel(){
    this.tunnel?.release();this.tunnel=null
  }
  releaseQuay(){
    this.quay?.water.release();this.quay?.foam.release();this.quay?.rain?.release();this.quay=null
  }
  releaseStructure(){
    this.structure?.release();this.structure=null
  }
  releaseCrowd(){
    for(const side of this.sides){
      if(!side.spectators)continue
      side.spectators.voices.release();side.spectators.whistles.release();side.spectators.roof?.release();side.spectators=null
    }
    this.arena=null;this.crowd=null
  }
  clearRecovery(){
    this.resumeRequested=null
    if(!this.waitingGesture)return
    this.waitingGesture=false
    for(const type of recoveryInputs)window.removeEventListener(type,this.onGesture,true)
  }
  silenceForReset(duration){
    const now=this.context.currentTime
    if(this.muteAt==null){
      rampGain(this.master.gain,now,duration)
      this.targets.set(this.master.gain,0)
      this.muteAt=now+duration
      for(const [source,release] of this.bursts){
        if(release.start<now)continue
        source.stop();release()
      }
    }
    if(this.idleTimer===null){
      const timer=setTimeout(()=>{
        if(this.idleTimer!==timer)return
        this.idleTimer=null
        if(this.sleepAfterFade)this.sleep()
        else if(this.engine&&this.context.currentTime>=this.muteAt)this.interrupt()
      },45)
      this.idleTimer=timer
    }
    return now>=this.muteAt
  }
  interrupt(){
    const now=this.context.currentTime
    if(!this.sleepAfterFade){
      clearTimeout(this.idleTimer)
      this.idleTimer=null
    }
    this.muteAt=null
    const gain=this.master.gain
    if(this.context.state!=='closed'){
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(0,now)
    }
    this.targets=new WeakMap()
    this.enabled=false;this.sim=null
    if(this.retiring)for(const finish of this.retiring)finish()
    this.releaseBursts();this.releaseScrapes();this.releaseOpponents()
    this.releaseTunnel();this.releaseQuay();this.releaseStructure();this.releaseCrowd();this.releaseLayers()
    this.body={};this.pendingContacts=null;this.pops=null
    this.clearRecovery()
  }
  wake(gesture=false){
    if(this.closed||this.context.state==='closed'||globalThis.document?.hidden)return
    this.sleepAfterFade=false
    if(this.idleTimer!==null){
      if(!this.engine||this.muteAt!=null&&this.context.currentTime>=this.muteAt)this.interrupt()
    }
    this.sleeping=false
    if(this.suspending&&!gesture)return
    if(this.context.state==='running'){
      this.clearRecovery()
      if(gesture&&this.suspending)this.resume()
      return
    }
    if(this.engine)this.interrupt()
    if(!this.waitingGesture){
      this.waitingGesture=true
      for(const type of recoveryInputs)window.addEventListener(type,this.onGesture,true)
    }
    if(this.resumeRequested===this.context.state&&!gesture)return
    this.resumeRequested=this.context.state
    this.resume()
  }
  async resume(){
    try{
      await this.context.resume()
    }catch{
      if(this.context.state==='closed')this.close()
      return
    }
    if(this.closed||this.context.state!=='running')return
    this.clearRecovery()
    if(this.sleeping)this.sleep()
  }
  sleep(){
    if(this.closed)return
    clearTimeout(this.idleTimer)
    this.sleeping=true;this.sleepAfterFade=false;this.idleTimer=null
    this.interrupt()
    if(this.context.state!=='running'||this.suspending)return
    this.suspending=true
    const settled=()=>{
      this.suspending=false
      if(!this.sleeping&&this.idleTimer===null&&!this.closed)this.wake()
    }
    this.context.suspend().then(settled,settled)
  }
  idle(immediate=false,paused=false){
    if(this.closed||this.sleeping||(!immediate&&this.sleepAfterFade))return
    this.clearRecovery()
    if((immediate||paused)&&this.sim&&sameSession(this,this.sim)){
      rememberSilentFrame(this.sim,this,false,!immediate&&this.context.state==='running'?pauseFade:0)
    }
    this.sim=null;this.enabled=false
    if(immediate||this.context.state!=='running'){this.sleep();return}
    this.sleepAfterFade=true
    this.silenceForReset(pauseFade)
  }
  close(){
    if(this.closed)return
    this.closed=true
    clearTimeout(this.idleTimer)
    this.context.removeEventListener?.('statechange',this.onStateChange)
    this.interrupt()
    this.master.disconnect()
    this.noise=null;this.waves=null;this.rivalWaves=null;this.flatWave=null;this.rimWave=null;this.hydraulics=null
    if(this.context.state!=='closed')this.context.close().catch(()=>{})
  }
  opponentWheel(sim,voice,wheel,load,listener,axes,east,height,south){
    const pulse=this.pulse??={},corner=wheel.corner
    wheelPulses(pulse,sim.settings,wheel,load)
    transmittedWheel(voice,corner,pulse,escapingAir(sim.settings,wheel,Math.abs(voice.rival.speed)),hubHeight(wheel),wheel.bumpVelocity||0)
    const {rim,flex,flat,leak,hub,rate:rotation}=pulse
    if(!rim&&!flex&&!flat&&!leak&&!voice.rims?.[corner]&&!voice.flatSpots?.[corner]&&!voice.sidewalls?.[corner]&&!voice.leaks?.[corner])return
    const gap=movingSource(listener,axes,east,height,south,axlePosition(sim.car,wheel),wheel.offset,hub,pulse.rise)
    const doppler=listener.sourcePitch,volume=sourceLevel(sim,voice,listener,axes,gap)
    const clarity=axes.clarity
    const rate=doppler*rotation
    if(rim||voice.rims?.[corner])this.rollingPulse(sim,corner,voice.rims??=[],volume*rim*.063,rate,clarity*doppler*(wheel.front?472:382),voice,listener.pan)
    if(flat||voice.flatSpots?.[corner])this.rollingPulse(sim,corner,voice.flatSpots??=[],volume*flat*.084,rate,clarity*doppler*(wheel.front?163:132),voice,listener.pan,pulse)
    if(flex||voice.sidewalls?.[corner])this.rollingPulse(sim,corner,voice.sidewalls??=[],volume*flex*.071,rate,clarity*doppler*(wheel.front?105:89),voice,listener.pan)
    this.leakNoise(voice,corner,sim.clock,volume*leak*.068,clarity*doppler*(2750+2400*leak),listener.pan)
  }
  opponentMotor(sim,voice,listener,axes,east,height,south,direct,detail,front,active,rotation){
    const power=transmittedRoad(voice,front?9:18,active)
    const tone=transmittedRoad(voice,front?10:11,active*rotation)
    const lift=transmittedRoad(voice,front?19:rearMotorHeight,active*axleHeight(voice.rival.wheels,front?0:2))
    const name=front?'frontMotor':'motor'
    if(power>0&&direct>0){
      const station=sim.car.base*(front?.5:-.5)
      const gap=movingSource(listener,axes,east,height,south,station,0,lift/power)
      const motor=voice[name]??=this.layer('triangle',listener.pan)
      const ease=this.moveSource(motor,listener.pan,voice)??voice.panEase
      const volume=sourceLevel(sim,voice,listener,axes,gap)*power*.39
      this.driveTone(voice,name,volume,detail*axes.clarity/(1+gap/60),listener.sourcePitch*tone/power,.022,ease)
      motor.until=sim.clock+.25
    }else if(voice[name]){
      const motor=voice[name]
      this.set(motor.gain,0,.022)
      if(sim.clock>=motor.until){motor.release();voice[name]=null}
    }
  }
  opponentGearbox(sim,voice,listener,axes,east,height,south,direct,entering){
    const pitch=transmittedRoad(voice,gearboxChannels,voice.meshPitch)
    const load=transmittedRoad(voice,gearboxChannels+1,voice.meshLoad)
    const station=transmittedRoad(voice,gearboxChannels+2,voice.meshStation)
    const lift=transmittedRoad(voice,gearboxChannels+3,voice.meshHeight)
    transmittedRoad(voice,gearboxChannels+4,voice.gear)
    transmittedRoad(voice,gearboxChannels+5,sim.clock-voice.gearStart)
    const next=voice.newer/3*roadChannels+gearboxChannels
    const start=voice.history[voice.newer]-voice.roadHistory[next+5]
    const sample=voice.arrival>=start?voice.newer:voice.older
    const gear=voice.roadHistory[sample/3*roadChannels+gearboxChannels+4]
    const previous=voice.heardGear,clock=voice.history[sample]-voice.roadHistory[sample/3*roadChannels+gearboxChannels+5]
    const shifted=!entering&&previous!=null&&gear!==previous&&clock>voice.gearClock
    if(entering||voice.gearClock==null||clock>=voice.gearClock){
      voice.heardGear=gear
      voice.gearClock=clock
    }
    if(direct>0&&load>0){
      const gap=movingSource(listener,axes,east,height,south,station,0,lift)
      const doppler=listener.sourcePitch
      const level=shifted||gap<45?sourceLevel(sim,voice,listener,axes,gap):0
      const {shiftTime,shiftTorque}=sim.setup
      if(shifted&&shiftTime>0){
        const force=(.16+.18*(1-shiftTorque))*(.64+.36*clamp(load))
        this.gearStrike(sim.setup,gear<previous,force*level,Math.max(0,voice.arrival-clock),listener.pan,axes.clarity*doppler,voice)
      }
      if(pitch>0&&gap<45){
        const layer=voice.gearbox??=this.layer('triangle',listener.pan)
        const ease=this.moveSource(layer,listener.pan,voice)??voice.panEase
        const gain=(this.profile.competition?.013:.004)*level*load*clamp((45-gap)/18)
        this.driveTone(voice,'gearbox',gain,axes.clarity*3700,doppler*pitch,.022,ease)
        voice.gearboxUntil=sim.clock+.25
        return
      }
    }
    if(voice.gearbox){
      this.set(voice.gearbox.gain,0,.022)
      if(sim.clock>=voice.gearboxUntil){voice.gearbox.release();voice.gearbox=null}
    }
  }
  positionListener(sim,cabin,fresh,changed,savedListener){
    const {yaw}=sim
    const east=Math.sin(yaw),west=Math.cos(yaw)
    const road=sim.road
    const frame=vehicleAxes(this.listenerFrame??={},road,yaw)
    const heave=cabin?sim.heave??0:0
    const liftX=frame.upX*heave,liftY=frame.upY*heave,liftZ=frame.upZ*heave
    const heading=cabin?cabinAxes(frame,sim.pitch??0,sim.roll??0,yaw):yaw
    const resumed=fresh&&savedListener&&savedListener.camera===sim.settings.cam&&savedListener.cameraSerial===sim.cameraSerial
    if(resumed)Object.assign(frame,savedListener)
    const {rightX:earEast,rightZ:earSouth,rightY:earHeight}=frame
    const {offset,advance,height}=this.seat
    localPosition(frame,liftX,liftY,liftZ,advance,offset,height)
    const elapsed=sim.clock-frame.clock
    const suspension=frame.suspension??={}
    if((fresh||changed)&&!resumed||!(elapsed>=0&&elapsed<=contactWindow)||suspension.east==null){
      frame.pitchRate=frame.rollRate=0
      suspension.velocityX=suspension.velocityY=suspension.velocityZ=0
    }else if(elapsed>0){
      frame.pitchRate=(frame.pitch-frame.previousPitch)/elapsed
      frame.rollRate=(frame.roll-frame.previousRoll)/elapsed
      suspension.velocityX=(liftX-suspension.east)/elapsed
      suspension.velocityY=(liftY-suspension.height)/elapsed
      suspension.velocityZ=(liftZ-suspension.south)/elapsed
    }
    suspension.east=liftX;suspension.height=liftY;suspension.south=liftZ
    frame.camera=sim.settings.cam;frame.cameraSerial=sim.cameraSerial
    frame.clock=sim.clock;frame.previousPitch=frame.pitch;frame.previousRoll=frame.roll
    angularRates(frame,sim.yawRate||0,frame.pitchRate,frame.rollRate)
    const forwardRate=-offset*frame.turn-height*frame.tilt
    const rightRate=advance*frame.turn-height*frame.bankRate
    const upRate=advance*frame.tilt+offset*frame.bankRate
    const centerX=sim.speed*east+sim.lat*west,centerZ=sim.lat*east-sim.speed*west
    const centerY=road.grade*(centerX*road.rz-centerZ*road.rx)-road.bank*(centerX*road.rx+centerZ*road.rz)
    const velocityX=centerX+suspension.velocityX+forwardRate*frame.forwardX+rightRate*frame.rightX+upRate*frame.upX
    const velocityY=centerY+suspension.velocityY+forwardRate*frame.forwardY+rightRate*frame.rightY+upRate*frame.upY
    const velocityZ=centerZ+suspension.velocityZ+forwardRate*frame.forwardZ+rightRate*frame.rightZ+upRate*frame.upZ
    const listenerAxis=this.listenerAxis??={sections:new Array(64),frame:0}
    listenerAxis.frame++
    listenerAxis.east=earEast;listenerAxis.south=earSouth;listenerAxis.height=earHeight
    listenerAxis.worldX=sim.x+frame.deltaX;listenerAxis.worldY=sim.y+frame.deltaY;listenerAxis.worldZ=sim.z+frame.deltaZ
    listenerAxis.progress=sim.progress+this.seat.along;listenerAxis.side=sim.side+this.seat.across
    listenerAxis.velocityX=velocityX;listenerAxis.velocityY=velocityY;listenerAxis.velocityZ=velocityZ
    listenerAxis.yaw=heading;listenerAxis.pitch=frame.pitch;listenerAxis.roll=frame.roll
    listenerAxis.pitchRate=frame.pitchRate;listenerAxis.rollRate=frame.rollRate
    listenerAxis.turn=sim.yawRate||0;listenerAxis.spread=343**2-velocityX**2-velocityY**2-velocityZ**2
    return resumed
  }
  nearby(sim,cabin,fresh,changed,pausedAt,sources,resumed){
    const {car,rivals}=sim
    this.releaseOpponents(rivals.length,true)
    if(!rivals.length)return
    const {listenerAxis,listenerFrame:frame}=this
    const {velocityX,velocityY,velocityZ,east:earEast,height:earHeight,south:earSouth}=listenerAxis
    const margin=Math.hypot(car.length*.5,car.width*.5,car.height)
    const horizon=95/343,reach=(95+margin)**2
    const {east:aheadX,height:aheadY,south:aheadZ}=receiverMotion(listenerAxis,horizon)
    const samplingRange=1+Math.hypot(velocityX,velocityY,velocityZ)/343
    const brakeReach=(40*samplingRange+margin)**2
    const waterReach=(45*samplingRange+margin)**2
    const wheelReach=(34*samplingRange+margin)**2
    for(let index=0;index<rivals.length;index++){
      const rival=rivals[index]
      let voice=this.opponents[index]??={}
      const snapshot=sources?.[index]
      const saved=resumableSource(snapshot,rival,sim.clock,car)?snapshot:null
      if(saved)Object.assign(voice,saved)
      if(rivalMoved(voice,rival,sim.clock,car)){
        this.releaseOpponent(voice)
        voice=this.opponents[index]={}
      }
      if(!resumed)voice.tones=null
      voice.rival=rival;voice.resetSerial=rival.resetSerial;voice.positionTime=sim.clock
      voice.station=rival.distance;voice.side=rival.side;voice.velocity=rival.speed;voice.lateral=rival.sideSpeed
      const here=rival.road,{rx:rightX,rz:rightZ,bank,grade}=here
      const roadX=here.x+rightX*rival.side-sim.x,roadZ=here.z+rightZ*rival.side-sim.z
      const roadY=here.y-bank*rival.side-sim.y
      const deltaX=roadX-frame.deltaX,deltaZ=roadZ-frame.deltaZ,deltaY=roadY-frame.deltaY
      const squared=deltaX*deltaX+deltaZ*deltaZ+deltaY*deltaY
      const audible=squared<=reach
      const inRange=audible||(deltaX-aheadX)**2+(deltaY-aheadY)**2+(deltaZ-aheadZ)**2<=reach
      if(!inRange&&(!voice.engine||fresh||sim.clock>voice.audibleUntil)){
        voice.lastClock=undefined
        if(!voice.engine)continue
        this.releaseOpponentLayers(voice)
        continue
      }
      const reset=voice.lastClock===undefined
      const rub=scrapeSound(sim,rival,scrapeContact(sim,rival))
      const hits=collisionEvents(voice,sim,rival,fresh||reset||!inRange,inRange&&saved?pausedAt:undefined,rub)
      const engine=voice.engine??=this.layer('sine',0)
      const wake=voice.wake??=this.layer('noise',0,'bandpass',0.65)
      if(inRange)voice.audibleUntil=sim.clock+.65
      if(voice.car!==car){
        voice.car=car
        if(car.cyl){
          const offset=(index+1)*(Math.sqrt(5)-1)*.5
          const wave=this.rivalWaves[index]??=cycleWave(this.context,this.profile,0,offset)
          engine.source.setPeriodicWave(wave)
        }else engine.source.type='sine'
      }
      const sourceX=rightZ*rival.speed+rightX*rival.sideSpeed
      const sourceZ=-rightX*rival.speed+rightZ*rival.sideSpeed
      const sourceY=grade*rival.speed-bank*rival.sideSpeed
      const radial=sourceX*deltaX+sourceY*deltaY+sourceZ*deltaZ
      const spread=343**2-sourceX**2-sourceY**2-sourceZ**2
      const entering=fresh||reset||!Number.isFinite(voice.lastClock)||sim.clock-voice.lastClock>.4
      const newContact=entering&&!(saved&&voice.contactWheels&&voice.contactWheels===saved.contactWheels)
      const interval=sim.clock-voice.lastClock
      if(entering)voice.panInterval=0
      else if(interval>0)voice.panInterval=clamp(interval*.6,.006,.024)
      const estimate=spread>0?(Math.sqrt(radial*radial+spread*squared)-radial)/spread:Math.sqrt(squared)/343
      const delay=reset?estimate:travelDelay(voice,sim.clock,listenerAxis,deltaX,deltaY,deltaZ,estimate)
      if(changed&&!reset)voice.arrival=sim.clock-delay
      const engineLevel=opponentEngine(voice,rival,sim,reset,delay),rev=voice.heardRev
      const heardX=transmittedRoad(voice,22,sim.x+roadX)-listenerAxis.worldX
      const heardY=transmittedRoad(voice,23,sim.y+roadY)-listenerAxis.worldY
      const heardZ=transmittedRoad(voice,24,sim.z+roadZ)-listenerAxis.worldZ
      const heardEast=transmittedRoad(voice,25,sourceX),heardRise=transmittedRoad(voice,26,sourceY),heardSouth=transmittedRoad(voice,27,sourceZ)
      const range=Math.hypot(heardX,heardY,heardZ,1)
      const pan=clamp((heardX*earEast+heardZ*earSouth+heardY*earHeight)/range,-0.95,0.95)
      const relativeSpeed=Math.hypot(heardEast-velocityX,heardRise-velocityY,heardSouth-velocityZ)
      const panEase=entering?.004:changed?.022:clamp(range/(8*Math.max(1,relativeSpeed)),.004,.033)
      voice.panEase=panEase
      const listener=(velocityX*heardX+velocityY*heardY+velocityZ*heardZ)/range
      const source=(heardEast*heardX+heardRise*heardY+heardSouth*heardZ)/range
      const doppler=clamp((343+listener)/(343+source),0.62,1.6)
      const nearby=audible||range<95
      const heardRoad=voice.heardRoad??={}
      heardRoad.segment=null
      heardRoad.distance=transmittedRoad(voice,30,rival.distance)
      heardRoad.side=transmittedRoad(voice,31,rival.side)
      const blocked=nearby?obstruction(sim.path,listenerAxis,heardRoad,heardX,heardY,heardZ):0
      const exposure=nearby?(1-0.82*blocked)*bridgeLoss(sim,listenerAxis,heardRoad,heardX,heardY,heardZ):0
      const clarity=1-0.71*blocked
      const direct=voice.arrived&&range<95+margin?(cabin?0.63:1):0
      heardRoad.east=heardX;heardRoad.south=heardZ;heardRoad.direct=direct
      const transmission=direct*exposure*clamp((95-range)/40)
      const level=transmission/(1+(range/8)**1.67)
      const headingCos=Math.cos(rival.heading),headingSin=Math.sin(rival.heading)
      const yawRate=rival.yawRate??0,sourceYaw=here.yaw+rival.heading
      const heardTurn=transmittedRoad(voice,yawRateChannel,yawRate)
      const heardYaw=Math.atan2(transmittedRoad(voice,28,Math.sin(sourceYaw)),transmittedRoad(voice,29,Math.cos(sourceYaw)))
      const axes=this.heardAxes??={}
      roadFrame(here,sourceYaw,axes)
      axes.pitch=transmittedRoad(voice,tiltChannels,axes.pitch)
      axes.roll=transmittedRoad(voice,tiltChannels+1,axes.roll)
      orientedAxes(axes,heardYaw)
      axes.velocityX=heardEast;axes.velocityY=heardRise;axes.velocityZ=heardSouth
      sourceRates(voice,axes,heardTurn)
      const impactAxes=this.impactAxes??={}
      if(voice.vent>.045)this.opponentVent(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,cabin)
      if(this.profile.competition&&(voice.exhaustCut||voice.exhaustLift||voice.pops?.length)){
        this.opponentPop(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,cabin)
      }
      const gainAtSource=rub?.gain??0
      const scrapeMix=scrapeBlend(voice,rub?.sign??0)
      const scrapeGain=transmittedRoad(voice,13,gainAtSource,scrapeMix)
      const scrapeTone=transmittedRoad(voice,14,rub?gainAtSource*rub.tone:0,scrapeMix)
      const scrapeStation=transmittedRoad(voice,15,rub?gainAtSource*(rub.station*headingCos+rub.projection*headingSin):0,scrapeMix)
      const scrapeSide=transmittedRoad(voice,16,rub?gainAtSource*(rub.projection*headingCos-rub.station*headingSin):0,scrapeMix)
      const scrapeHeight=transmittedRoad(voice,20,rub?gainAtSource*rub.height:0,scrapeMix)
      const scrapeRise=transmittedRoad(voice,scrapeRiseChannel,gainAtSource*(rub?.rise||0),scrapeMix)
      if(scrapeGain>0&&direct>0&&voice.heardWall){
        const rubRange=movingSource(listenerAxis,axes,heardX,heardY,heardZ,scrapeStation/scrapeGain,scrapeSide/scrapeGain,scrapeHeight/scrapeGain,scrapeRise/scrapeGain)
        const amplitude=sourceLevel(sim,voice,listenerAxis,axes,rubRange)*scrapeGain
        this.scraping(voice,sim,listenerAxis.pan,amplitude,axes.clarity*listenerAxis.sourcePitch*scrapeTone/scrapeGain,voice.heardWall)
      }else this.scraping(voice,sim,0,0)
      if(hits)for(const hit of hits){
        const origin=hit.contact&&collisionOrigin(sim,hit.contact,this.contactAxes??={},hit.height)
        let range,amplitude
        if(origin){
          const {deltaX:east,deltaY:height,deltaZ:south}=origin
          range=arrivingSound(listenerAxis,impactAxes,east-frame.deltaX,height-frame.deltaY,south-frame.deltaZ,0,0,0,hit.age)
          hit.doppler=impactPitch(listenerAxis,origin,hit.contact,doppler)
          const exposure=impactCover(sim,listenerAxis,origin,impactAxes)
          amplitude=(cabin?.63:1)*clamp((95-range)/40)/(1+(range/8)**1.67)*exposure*(hit.contact.wall?.72:1)
        }else{
          const forward=hit.contact?.forward??hit.nose*car.length*.5
          const right=hit.contact?.right??(hit.side??0)*car.width*.5
          const lift=hit.height??car.height*.471
          range=wheelImpact(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,forward,right,lift,0,hit.age)
          hit.doppler=hit.contact?impactPitch(listenerAxis,impactAxes,hit.contact,listenerAxis.sourcePitch):listenerAxis.sourcePitch
          amplitude=(cabin?.63:1)*clamp((95-range)/40)*impactAxes.level*.72
        }
        if(amplitude>0){
          hit.clarity=impactAxes.clarity
          hit.origin=worldAnchor(listenerAxis,impactAxes)
          hit.origin.impact=true
          this.collision(hit,listenerAxis.pan,range,amplitude,voice)
        }
      }
      let enginePan=pan,engineRange=range,engineShift=doppler,engineGain=level,exhaust=0,engineClarity=clarity
      if(car.cyl){
        engineRange=movingExhaust(sim,voice,listenerAxis,axes,heardX,heardY,heardZ)
        enginePan=listenerAxis.pan
        engineShift=listenerAxis.sourcePitch
        engineGain=sourceLevel(sim,voice,listenerAxis,axes,engineRange)
        engineClarity=axes.clarity
        exhaust=listenerAxis.sourceAngle
      }
      const pitchEase=this.moveSource(engine,enginePan,voice)??panEase
      const pitch=rev*car.rpm/60*engineShift*(car.cyl?0.5:4)
      const gain=(car.cyl?.025:0)+rev*engineLevel
      const detail=car.cyl?530+rev*1690:4200
      const ignitionOffset=(index+1)*(Math.sqrt(5)-1)*.5
      this.engineTone(voice,engine,0,ignitionOffset,engineGain*gain*(1+.21*exhaust),detail*engineClarity*(1+.24*exhaust)/(1+engineRange/60),pitch,.033,this.context.currentTime,pitchEase)
      const resumedGear=saved&&resumed&&saved.heardGear!=null
      this.opponentGearbox(sim,voice,listenerAxis,axes,heardX,heardY,heardZ,direct,entering&&!resumedGear)
      if(voice.charger)this.opponentTurbo(sim,voice,listenerAxis,axes,heardX,heardY,heardZ)
      const energy=rival.energy
      if(energy){
        const driving=electricPower(energy),recovering=recoveredPower(energy)
        const share=electricSplit(rival,driving,recovering,voice)
        if(energy.type!=='EV'){
          const frontSpeed=share?axleSpeed(rival,0):0,rearSpeed=share<1?axleSpeed(rival,2):0
          motorSpeeds(voice,rival,frontSpeed,rearSpeed,voice.motorRatio)
        }
        const {frontRotation,rearRotation}=voice
        const frontLevel=share*voice.frontMotion,rearLevel=(1-share)*voice.rearMotion
        const active=voice.electricGain
        this.opponentMotor(sim,voice,listenerAxis,axes,heardX,heardY,heardZ,direct,detail,true,active*frontLevel,frontRotation*voice.frontHarmonics)
        this.opponentMotor(sim,voice,listenerAxis,axes,heardX,heardY,heardZ,direct,detail,false,active*rearLevel,rearRotation*voice.rearHarmonics)
      }
      voice.tones=null
      const forward=rival.speed*headingCos+rival.sideSpeed*headingSin
      const centerSlide=rival.sideSpeed*headingCos-rival.speed*headingSin
      let waterTone=0,shoulder=0,gravel=0,kerbRoll=0,plunge=0,landing=0,entrySpeed=0
      let treadMotion=0,treadWeight=0,roadHeight=0,roadRise=0
      let roadGain=0,roadAlong=0,roadAcross=0,brakePower=0,discHeat=0,discFilm=0,discFade=0,brakeAlong=0,brakeAcross=0,brakeTravel=0
      let kerbStrike=0,kerbWheel=null,brakeHeight=0,brakeRise=0
      let steam=0,steamAlong=0,steamAcross=0,steamHeight=0,steamRise=0,steamTone=0
      let sprayLevel=0,sprayAlong=0,sprayAcross=0,sprayHeight=0,sprayRise=0
      let squealLevel=0,squealAlong=0,squealAcross=0,squealTone=0,squealHeight=0,squealRise=0
      let kerbLevel=0,kerbAlong=0,kerbAcross=0,kerbMotion=0,kerbHeight=0,kerbRise=0
      let landingWheel=null,landingStrike=0,landingRebound=false
      if(!sim.settings.wet)voice.wetWheels=null
      for(const wheel of rival.wheels){
        const load=groundLoad(wheel)
        const corner=wheel.corner
        if(wheel.rimDamage>.12||wheel.leakRate>0||wheel.flatSpot>.025||voice.wheelHistory?.[corner]){
          this.opponentWheel(sim,voice,wheel,load,listenerAxis,axes,heardX,heardY,heardZ)
        }
        const strength=touchdown(voice,wheel,sim.clock,newContact)
        const strike=rimImpact(voice,sim,wheel,load,newContact)
        if(strike&&inRange){
          const gap=wheelImpact(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,axlePosition(car,wheel),wheel.offset,wheel.bump??0,wheel.bumpVelocity)
          const volume=(cabin?.63:1)*.18*strike*clamp((95-gap)/40)*impactAxes.level
          this.burst(impactAxes.tone*(wheel.front?1480:1110),volume,.064,gap/343,listenerAxis.pan,2.3,voice,undefined,undefined,worldAnchor(listenerAxis,impactAxes))
        }
        const limit=suspensionLimit(voice,wheel,sim)
        const strikeLevel=Math.max(strength,limit)
        if(strikeLevel>landingStrike){
          landingStrike=strikeLevel;landingWheel=wheel
          landingRebound=limit>=strength&&wheel.compression<0
        }
        const axle=axlePosition(car,wheel)
        const travel=load?Math.hypot(forward-wheel.offset*yawRate,centerSlide+wheel.arm*yawRate):0
        const spin=load?wheelspin(wheel):0,loose=sim.path.track.city?0:unpaved(wheel)
        if(squared<brakeReach&&wheel.brakeHeat>0){
          brakePower+=wheel.brakeHeat
          discHeat+=wheel.brakeHeat*wheel.brakeTemp
          discFilm+=wheel.brakeHeat*(wheel.rotorFilm??0)
          discFade+=wheel.brakeHeat*brakeFade(sim.setup.brakes,wheel)
          brakeAlong+=wheel.brakeHeat*axle
          brakeHeight+=wheel.brakeHeat*hubHeight(wheel)
          brakeRise+=wheel.brakeHeat*(wheel.bumpVelocity||0)
          brakeAcross+=wheel.brakeHeat*wheel.offset
          brakeTravel+=wheel.brakeHeat*treadSpeed(wheel,travel)
        }
        let wet=null
        if(sim.settings.wet){
          const states=voice.wetWheels??=[]
          wet=states[wheel.corner]??={}
          const wetReset=entering&&!(saved&&states===saved.wetWheels)
          wetWheel(wet,wheel,travel,load,spin,loose,sim.clock,wetReset,sim.path.track,sim.settings.wear)
          wet.volume=0
          if(squared<waterReach&&(wet.influx||wet.landing)){
            wet.volume=Math.max(wet.influx,52*wet.landing**2)
            wet.travel=travel
            plunge+=wet.volume
            entrySpeed+=wet.volume*travel
            landing=Math.max(landing,wet.landing)
          }
          if(wet.spray){
            const pace=clamp(churnSpeed(wheel,travel,wet.spin)/84)
            const sprayTone=1370+pace*2110-(load?wheel.hydro*920:0)+wet.spin*210
            const water=(wheel.front?.29:.21)*wet.spray*(.072+.082*pace)
            waterTone+=water*sprayTone
            sprayAlong+=water*axle
            sprayAcross+=water*wheel.offset
            sprayHeight+=water*(load?wheel.bump??0:hubHeight(wheel))
            sprayRise+=water*(wheel.bumpVelocity||0)
            sprayLevel+=water
          }
          if(wet.steam){
            const vapour=(wheel.front?.64:.53)*wet.steam
            steam+=vapour
            steamAlong+=vapour*axle
            steamAcross+=vapour*wheel.offset
            steamHeight+=vapour*hubHeight(wheel)
            steamRise+=vapour*(wheel.bumpVelocity||0)
            steamTone+=vapour*steamPitch(wheel)
          }
        }
        const entry=kerbEntry(voice,wheel,load&&wheel.curb>0?wheel.curb*clamp(wheel.load/wheel.staticLoad):0,travel,newContact)
        if(!load)continue
        if(entry>kerbStrike&&squared<wheelReach){kerbStrike=entry;kerbWheel=wheel}
        const movement=clamp(churnSpeed(wheel,travel,spin)/38)
        const support=load*(sim.settings.wet?1-(wheel.hydro||0):1)
        const friction=voice.friction??={}
        tyreFriction(friction,sim,wheel,travel,spin,rival,forward,centerSlide)
        const slip=friction.scrub
        const tread=treadSpeed(wheel,travel),rolling=clamp(tread/20)*support
        treadMotion+=rolling*tread;treadWeight+=rolling
        const locking=friction.locking
        let wheelGain=.25*rolling*rollingGain(sim.settings,wheel)*(.013+.026*clamp(tread/84))
        if(slip>0&&support>0){
          const grip=squealGrip(wheel,loose,locking,wet)
          const strength=.25*support*friction.squeal*load**.3*grip
          const heated=shoulderHeat(wheel,sim.setup.optimum)
          wheelGain+=.055*support*rubLevel(friction,loose,heated)
          const pitch=tyrePitch(friction,travel,heated)+wheel.side*55
          squealLevel+=strength
          squealTone+=strength*pitch
          squealAlong+=strength*axle
          squealAcross+=strength*wheel.offset
          squealHeight+=strength*(wheel.bump||0)
          squealRise+=strength*(wheel.bumpVelocity||0)
        }
        let ripple=roadJolt(wheel,support,travel)
        if(wheel.curb>0){
          const along=Math.abs(rival.speed-yawRate*(wheel.offset*headingCos+wheel.arm*headingSin))
          const rumble=kerbRipple(wheel,support,along)
          kerbLevel+=rumble
          kerbAlong+=rumble*axle
          kerbAcross+=rumble*wheel.offset
          kerbMotion+=rumble*along
          kerbHeight+=rumble*(wheel.bump||0)
          kerbRise+=rumble*(wheel.bumpVelocity||0)
          ripple=Math.max(ripple,.45*rumble)
        }
        kerbRoll+=.25*ripple
        wheelGain+=.177*.25*ripple
        if(!sim.path.track.city){
          const paving=paverContact(wheel),abrasive=abrasiveContact(wheel)*(sim.settings.wet?.8:1)
          const grit=(wheel.dirt||0)*(1-loose)
          const rough=.25*(movement*support*loose+rolling*(abrasive*.63+(paving+grit)*.78))
          shoulder+=rough
          wheelGain+=rough*.089
          if(loose){
            const share=gravelCoverage(sim.path,here,rival.distance,rival.side,wheel,headingSin,headingCos,loose)
            const stones=movement*share*.25*support*(sim.settings.wet?.34:1)
            gravel+=stones
            wheelGain+=stones*.062
          }
        }
        roadGain+=wheelGain;roadAlong+=wheelGain*axle;roadAcross+=wheelGain*wheel.offset
        roadHeight+=wheelGain*(wheel.bump||0)
        roadRise+=wheelGain*(wheel.bumpVelocity||0)
      }
      if(landingWheel&&squared<wheelReach){
        const gap=wheelImpact(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,axlePosition(car,landingWheel),landingWheel.offset,landingWheel.bump??0,landingWheel.bumpVelocity)
        const volume=(cabin?.085:.14)*landingStrike*clamp((34-gap)/14)*impactAxes.level
        this.burst(impactAxes.tone*(landingWheel.front?390:305)*(landingRebound?1.68:1),volume,landingRebound?.083:.134,gap/343,listenerAxis.pan,0,voice,undefined,undefined,worldAnchor(listenerAxis,impactAxes))
        voice.nextKerb=sim.clock+.074
      }
      if(newContact)voice.nextKerb=sim.clock
      if(kerbWheel&&!hits&&sim.clock>=voice.nextKerb){
        const axle=axlePosition(car,kerbWheel)
        const gap=wheelImpact(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,axle,kerbWheel.offset,kerbWheel.bump??0,kerbWheel.bumpVelocity)
        const direction=listenerAxis.pan
        const volume=(cabin?.085:.14)*kerbStrike*clamp((34-gap)/14)*impactAxes.level
        this.burst(impactAxes.tone*(kerbWheel.front?612:458),volume,.07,gap/343,direction,0,voice,undefined,undefined,worldAnchor(listenerAxis,impactAxes))
        voice.nextKerb=sim.clock+.074
      }
      brakePower=transmittedRoad(voice,0,brakePower)
      discHeat=transmittedRoad(voice,1,discHeat)
      brakeAlong=transmittedRoad(voice,2,brakeAlong)
      brakeAcross=transmittedRoad(voice,3,brakeAcross)
      const pressure=plankPressure(sim,rival)
      const plank=transmittedRoad(voice,plankChannels,pressure)
      const plankPitch=transmittedRoad(voice,plankChannels+1,pressure?pressure*plankTone(car,forward,centerSlide,yawRate):0)
      if(plank>.002&&direct>0){
        const gap=movingSource(listenerAxis,axes,heardX,heardY,heardZ,-car.base*.41,0,.013)
        const scrape=voice.plank??=this.layer('noise',listenerAxis.pan,'bandpass',1.7)
        this.moveSource(scrape,listenerAxis.pan,voice)
        const gain=sourceLevel(sim,voice,listenerAxis,axes,gap)*.078*plank
        this.mix(scrape,gain,axes.clarity*listenerAxis.sourcePitch*plankPitch/plank,undefined,.012)
        voice.plankUntil=sim.clock+.23
      }else if(voice.plank){
        this.set(voice.plank.gain,0,.015)
        if(sim.clock>=voice.plankUntil){voice.plank.release();voice.plank=null}
      }
      roadGain=transmittedRoad(voice,4,roadGain)
      roadAlong=transmittedRoad(voice,5,roadAlong)
      roadAcross=transmittedRoad(voice,6,roadAcross)
      roadHeight=transmittedRoad(voice,treadChannels,roadHeight)
      roadRise=transmittedRoad(voice,treadChannels+1,roadRise)
      const flow=damagedFlow(sim,rival)
      const rollSpeed=treadWeight?treadMotion/treadWeight:Math.abs(rival.speed)
      const roughTone=transmittedRoad(voice,7,rollSpeed*13-shoulder*190+gravel*741+kerbRoll*420+flow*460)
      kerbLevel=transmittedRoad(voice,kerbChannels,kerbLevel)
      kerbAlong=transmittedRoad(voice,kerbChannels+1,kerbAlong)
      kerbAcross=transmittedRoad(voice,kerbChannels+2,kerbAcross)
      kerbMotion=transmittedRoad(voice,kerbChannels+3,kerbMotion)
      kerbHeight=transmittedRoad(voice,kerbChannels+4,kerbHeight)
      kerbRise=transmittedRoad(voice,kerbChannels+5,kerbRise)
      if(kerbLevel>.015&&direct>0&&range<40+margin){
        const gap=movingSource(listenerAxis,axes,heardX,heardY,heardZ,kerbAlong/kerbLevel,kerbAcross/kerbLevel,kerbHeight/kerbLevel,kerbRise/kerbLevel)
        const layer=voice.kerb??=this.layer('triangle',listenerAxis.pan)
        const ease=this.moveSource(layer,listenerAxis.pan,voice)??panEase
        const gain=sourceLevel(sim,voice,listenerAxis,axes,gap,40,16)*.083*clamp(kerbLevel/2)
        const pitch=listenerAxis.sourcePitch*(24+1.24*kerbMotion/kerbLevel)
        this.rotatingTone(layer,gain,axes.clarity*420,pitch,.011,ease)
        voice.kerbUntil=sim.clock+.25
      }else if(voice.kerb){
        this.set(voice.kerb.gain,0,.011)
        if(sim.clock>=voice.kerbUntil){voice.kerb.release();voice.kerb=null}
      }
      squealLevel=transmittedRoad(voice,squealChannels,squealLevel)
      squealTone=transmittedRoad(voice,squealChannels+1,squealTone)
      squealAlong=transmittedRoad(voice,squealChannels+2,squealAlong)
      squealAcross=transmittedRoad(voice,squealChannels+3,squealAcross)
      squealHeight=transmittedRoad(voice,squealChannels+4,squealHeight)
      squealRise=transmittedRoad(voice,squealChannels+5,squealRise)
      if(squealLevel>.004&&direct>0&&range<60+margin){
        const gap=movingSource(listenerAxis,axes,heardX,heardY,heardZ,squealAlong/squealLevel,squealAcross/squealLevel,squealHeight/squealLevel,squealRise/squealLevel)
        const squeal=voice.squeal??=this.layer('noise',listenerAxis.pan,'bandpass',17)
        this.moveSource(squeal,listenerAxis.pan,voice)
        const gain=sourceLevel(sim,voice,listenerAxis,axes,gap,60,20)*.52*squealLevel
        this.mix(squeal,gain,axes.clarity*listenerAxis.sourcePitch*squealTone/squealLevel,undefined,.024)
        voice.squealUntil=sim.clock+.26
      }else if(voice.squeal){
        this.set(voice.squeal.gain,0,.024)
        if(sim.clock>=voice.squealUntil){voice.squeal.release();voice.squeal=null}
      }
      sprayLevel=transmittedRoad(voice,sprayChannels,sprayLevel)
      waterTone=transmittedRoad(voice,sprayChannels+1,waterTone)
      sprayAlong=transmittedRoad(voice,sprayChannels+2,sprayAlong)
      sprayAcross=transmittedRoad(voice,sprayChannels+3,sprayAcross)
      sprayHeight=transmittedRoad(voice,sprayChannels+4,sprayHeight)
      sprayRise=transmittedRoad(voice,sprayChannels+5,sprayRise)
      if(sprayLevel>.0001&&direct>0){
        const gap=movingSource(listenerAxis,axes,heardX,heardY,heardZ,sprayAlong/sprayLevel,sprayAcross/sprayLevel,sprayHeight/sprayLevel,sprayRise/sprayLevel)
        const spray=voice.spray??=this.layer('noise',listenerAxis.pan,'bandpass',.82)
        this.moveSource(spray,listenerAxis.pan,voice)
        const volume=sourceLevel(sim,voice,listenerAxis,axes,gap)*sprayLevel
        this.mix(spray,volume,axes.clarity*listenerAxis.sourcePitch*waterTone/sprayLevel,undefined,.046)
        voice.sprayUntil=sim.clock+.36
      }else if(voice.spray){
        this.set(voice.spray.gain,0,.046)
        if(sim.clock>=voice.sprayUntil){voice.spray.release();voice.spray=null}
      }
      const sky=sim.settings.wet?1-shelter(sim.path.track,rival.distance,rival.side):0
      const airSpeed=Math.hypot(sourceX-rainfallWind.east*sky,sourceZ-rainfallWind.south*sky)
      const turbulence=transmittedRoad(voice,21,clamp(airSpeed/38)*(.078+.067*flow))
      const discTravel=transmittedRoad(voice,8,brakeTravel)
      discFilm=transmittedRoad(voice,12,discFilm)
      discFade=transmittedRoad(voice,brakeFadeChannel,discFade)
      steam=transmittedRoad(voice,steamChannels,steam)
      steamAlong=transmittedRoad(voice,steamChannels+1,steamAlong)
      steamAcross=transmittedRoad(voice,steamChannels+2,steamAcross)
      steamHeight=transmittedRoad(voice,steamChannels+3,steamHeight)
      steamRise=transmittedRoad(voice,steamChannels+4,steamRise)
      steamTone=transmittedRoad(voice,steamChannels+5,steamTone)
      if(steam>.02&&direct>0&&range<39+margin){
        const gap=movingSource(listenerAxis,axes,heardX,heardY,heardZ,steamAlong/steam,steamAcross/steam,steamHeight/steam,steamRise/steam)
        const hiss=voice.steam??=this.layer('noise',listenerAxis.pan,'bandpass',1.64)
        this.moveSource(hiss,listenerAxis.pan,voice)
        const strength=clamp(steam*.5)
        const volume=sourceLevel(sim,voice,listenerAxis,axes,gap,39,16)*strength*.063
        this.mix(hiss,volume,axes.clarity*listenerAxis.sourcePitch*steamTone/steam,undefined,.03)
        voice.steamUntil=sim.clock+.4
      }else if(voice.steam){
        this.set(voice.steam.gain,0,.076)
        if(sim.clock>=voice.steamUntil){voice.steam.release();voice.steam=null}
      }
      brakeHeight=transmittedRoad(voice,17,brakeHeight)
      brakeRise=transmittedRoad(voice,discRiseChannel,brakeRise)
      const brakeSpeed=brakePower?discTravel/brakePower:0
      if(brakePower>0&&brakeSpeed>2&&direct>0&&range<40+margin){
        const friction=Math.sqrt(clamp(brakePower/(car.mass*9.81*Math.max(3,brakeSpeed))))
        const heat=clamp(discHeat/(brakePower*sim.setup.brakes.fade))
        const discRange=movingSource(listenerAxis,axes,heardX,heardY,heardZ,brakeAlong/brakePower,brakeAcross/brakePower,brakeHeight/brakePower,brakeRise/brakePower)
        const direction=listenerAxis.pan
        const volume=sourceLevel(sim,voice,listenerAxis,axes,discRange,40,16)*friction*clamp((brakeSpeed-2)/4)
        const brake=voice.brake??=this.layer('noise',direction,'bandpass',5.1)
        this.moveSource(brake,direction,voice)
        const fade=discFade/brakePower
        const tone=brakeTone(brakeSpeed,heat,fade,discFilm/brakePower)
        this.mix(brake,volume*(.041+.037*heat+.033*fade),axes.clarity*listenerAxis.sourcePitch*tone)
        voice.brakeUntil=sim.clock+.25
      }else if(voice.brake){
        this.set(voice.brake.gain,0,.027)
        if(sim.clock>=voice.brakeUntil){voice.brake.release();voice.brake=null}
      }
      if(plunge)this.opponentSplash(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,cabin,plunge,landing,entrySpeed)
      let roadLevel=level,direction=pan,wakePitch=clarity*doppler
      if(roadGain>0){
        const roadRange=movingSource(listenerAxis,axes,heardX,heardY,heardZ,roadAlong/roadGain,roadAcross/roadGain,roadHeight/roadGain,roadRise/roadGain)
        roadLevel=sourceLevel(sim,voice,listenerAxis,axes,roadRange)
        const combined=level*turbulence+roadLevel*roadGain
        if(combined>0){
          const share=roadLevel*roadGain/combined
          direction+=(listenerAxis.pan-pan)*share
          wakePitch+=(axes.clarity*listenerAxis.sourcePitch-wakePitch)*share
        }
      }
      this.moveSource(wake,direction,voice)
      this.mix(wake,level*turbulence+roadLevel*roadGain,wakePitch*(410+roughTone))
    }
  }
  update(sim,enabled){
    if(this.closed)return
    if(globalThis.document?.hidden){this.idle(true);return}
    if(!sim||!enabled){
      this.idle(false,!sim)
      return
    }
    if(this.suspending||this.context.state!=='running'){
      const interrupted=sameSession(this,sim)
      rememberSilentFrame(sim,interrupted?this:undefined)
      this.wake()
      return
    }
    const {car,settings,rev,throttle,gear,shift,impact,clock}=sim
    const cabin=settings.cam===1,speed=Math.abs(sim.speed),pace=clamp(speed/84)
    const fresh=!sameSession(this,sim)
    if(fresh&&this.engine){
      this.wake()
      this.enabled=false
      if(this.engine&&!this.silenceForReset(.009)){
        rememberSilentFrame(sim)
        return
      }
    }
    const elapsed=fresh?0:Math.min(.15,clock-this.clock)
    this.clock=clock
    let pausedAt,sources,savedListener,savedDrive,savedContacts,savedWet,savedRim,pendingSounds,savedBlade,savedSeat
    if(fresh){
      const pause=silentFrames.get(sim)
      silentFrames.delete(sim)
      if(resumableFrame(pause,sim)&&!pause.muted){
        sources=pause.sources
        savedListener=pause.listener
        savedSeat=pause.seat
        savedDrive=pause.drivetrain
        savedContacts=pause.contactWheels
        savedWet=pause.wetSides
        savedRim=pause.rim
        if(pause.backgroundSerial===backgroundSerial)pendingSounds=pause.pending
        else if(savedDrive){
          savedDrive.pops=null
          for(const source of sources)if(source){source.pops=null;source.heardGear=null}
        }
        savedBlade=pause.blade
        if(pause.damage||clock>pause.clock)pausedAt=pause.clock
      }
      this.wake()
      if(this.engine)this.interrupt()
      try{
        this.createLayers(car)
      }catch(error){
        this.fail(error)
        return
      }
      this.arena=sim.path;this.crowd=spectatorField(sim.path)
      this.sim=sim;this.resetSerial=sim.resetSerial;this.enabled=true;this.nextPop=savedDrive?.nextPop??0;this.blip=0
      this.pops=savedDrive?.pops
      if(pause?.damage&&savedDrive)Object.assign(this.body,pause.damage)
      if(savedContacts)this.body.contactWheels=savedContacts
      if(savedBlade&&cabin&&settings.wet)Object.assign(this,savedBlade)
      if(savedRim)for(let index=0;index<this.sides.length;index++)Object.assign(this.sides[index],savedRim.sides[index])
      if(savedWet&&settings.wet){
        for(let index=0;index<this.sides.length;index++)Object.assign(this.sides[index],savedWet[index])
      }
    }
    const moved=positionSeat(this.seat,sim,cabin)
    const {mounted}=this.seat
    const changed=this.camera!==settings.cam||this.cameraSerial!==sim.cameraSerial
    this.camera=settings.cam;this.cameraSerial=sim.cameraSerial
    if(savedSeat&&(savedSeat.camera!==this.camera||savedSeat.cameraSerial!==this.cameraSerial||seatShifted(savedSeat,this.seat))){
      if(this.body.savedScrape)this.body.savedScrape.pan=undefined
      for(const source of sources)if(source?.savedScrape)source.savedScrape.pan=undefined
    }
    const needListener=sim.rivals.length||pendingSounds?.length||this.impacts.size
    const resumed=needListener&&this.positionListener(sim,cabin,fresh,changed||moved,savedListener)
    if(!fresh&&(changed||moved))this.releaseBursts(changed,moved)
    else if(this.impacts.size)followWorldImpacts(this)
    const openTop=cabin&&sim.openTop
    this.set(this.cabin.frequency,openTop?7900:cabin?3400:11800,.04)
    this.windshield(sim,cabin)
    const scrapeHit=scrapeContact(sim)
    const rub=scrapeSound(sim,null,scrapeHit,this.seat)
    this.scraping(this.body,sim,rub?.pan,rub?.gain,rub?.tone,rub?.sign)
    const plank=plankPressure(sim,null)
    if(plank){
      const scrape=this.plank??=this.layer('noise',0,'bandpass',1.7)
      if(scrape.balance)this.set(scrape.balance,cabin?interiorPan(this.seat,-car.base*.41,0,.013):0,.017)
      this.mix(scrape,plank*(cabin?.22:.16),plankTone(car,sim.speed,sim.lat,sim.yawRate),undefined,.012)
      this.plankUntil=clock+.23
    }else if(this.plank){
      this.set(this.plank.gain,0,.015)
      if(clock>=this.plankUntil){this.plank.release();this.plank=null}
    }
    if(this.pendingContacts)this.pendingContacts.length=0
    const hits=collisionEvents(this.body,sim,null,fresh,pausedAt,rub)
    if(hits)for(const hit of hits){
      const flank=hit.side??scrapeHit?.pan??(Math.abs(sim.side)>sim.road.width?Math.sign(sim.side)*Math.cos(sim.yaw-sim.road.yaw):0)
      let pan=.86*flank
      if(mounted&&hit.contact)pan=mountedImpact(sim,hit,this.seat)
      this.collision(hit,pan)
    }
    this.nearby(sim,cabin,fresh,changed||moved,pausedAt,sources,resumed)
    if(this.pendingContacts?.length){
      for(const event of this.pendingContacts){
        if(!event.paired){
          const {contact}=event.hit
          const other=sim.traffic?.[contact.otherId]
          if(other!==sim.player&&oppositeContact(other,contact)){
            const partner=this.opponents[sim.rivals.indexOf(other)]
            if(partner?.rival===other&&partner!==event.owner)event.hit.partner=partner
          }
        }
        this.playCollision(event.hit,event.pan,event.distance,event.level,event.owner,event.material)
      }
      this.pendingContacts.length=0
    }
    if(pendingSounds?.length)this.resumeBursts(sim,pendingSounds,sources,savedSeat)
    const {competition,level,brightness}=this.profile
    const reverse=Boolean(sim.reversing)
    const reverseCoast=!reverse&&sim.reverseCoast&&sim.speed<0
    const backing=reverse||reverseCoast
    const energy=sim.energy,ev=energy?.type==='EV'
    const frontShare=ev?energy.frontShare:energy?.type==='ERS'?0:frontDrive(sim)??0
    const rearShare=(1-frontShare)*rearCoupling(sim.setup,sim.handTravel)
    const meshShare=frontShare/(frontShare+rearShare||1)
    const rearGearbox=ev&&sim.setup.gears.length>1
    const meshPan=gearboxPan(this.seat,sim,rearGearbox?0:meshShare)
    const {turbo}=sim.setup,boost=turbo&&!reverse?clamp(sim.boost):0
    const turboPan=turbo&&mounted?interiorPan(this.seat,turboStation(car),0,car.height*.43):0
    if(turbo&&this.boost.balance)this.set(this.boost.balance,turboPan,.022)
    if(savedDrive){
      this.gear=savedDrive.gear;this.reverse=savedDrive.reverse
      this.driveLoad=savedDrive.driveLoad;this.rearLoad=savedDrive.rearLoad
      this.previousRev=savedDrive.previousRev;this.throttle=savedDrive.throttle;this.lastBoost=savedDrive.lastBoost
    }
    if(backing){
      this.blip=0
      this.pops=null
    }
    if(backing||!shift)this.shiftFrom=undefined
    else if(fresh){
      this.shiftFrom=savedDrive?.gear===gear?savedDrive.shiftFrom:savedDrive?savedDrive.gear-1:undefined
      if(savedDrive?.gear===gear&&savedDrive.blip>clock){
        this.blip=savedDrive.blip
        this.blipLength=savedDrive.blipLength
        this.blipStrength=savedDrive.blipStrength
      }
    }
    else if(gear!==this.gear)this.shiftFrom=this.gear-1
    if(!fresh||savedDrive){
      if(this.gear!==gear&&!backing&&!this.reverse&&sim.speed>0&&sim.setup.shiftTime>0){
        const {shiftTime,shiftTorque}=sim.setup
        const down=gear<this.gear,cut=1-shiftTorque
        const age=clamp(shiftTime-shift,0,shiftTime)
        const shiftLoad=car.cyl?this.driveLoad:this.rearLoad
        const force=(.29+.31*cut+.12*shiftLoad)*clamp(sim.speed/4)
        this.gearStrike(sim.setup,down,force*(cabin?1:.72),age,meshPan)
        this.blip=0
        if(down&&car.cyl){
          const target=clamp(sim.speed*3.6/(car.limit*sim.setup.gears[gear-1]))
          this.blipStrength=clamp((target-this.previousRev)/.24)
          this.blipLength=Math.min(shiftTime,.046+.62*shiftTime)
          this.blip=clock+this.blipLength-age
        }else if(car.cyl&&competition&&this.previousRev>.56&&this.driveLoad>.36&&cut>0){
          this.tailPop(sim,2200,.43*cut*this.driveLoad,.052+shiftTime*.28,shiftTime*.31-age)
        }
      }
      if(car.cyl&&!backing&&!this.reverse&&this.throttle-throttle>0.36&&rev>0.45&&clock>this.nextPop){
        if(turbo){
          const [lag,share,,retention]=turbo
          const vent=clamp(Math.max(this.lastBoost,boost)-retention)*clamp((this.throttle-throttle)*1.2)
          if(vent>.045){
            const station=turboStation(car),height=car.height*.43
            const {advance,offset}=this.seat
            const travel=emissionDelay(station-advance,-offset,height-this.seat.height,sim.speed,sim.lat+station*(sim.yawRate||0))
            this.burst(3320+rev*1380+vent*560,vent*(.087+.16*share),.127+.59*lag+.091*vent,travel,turboPan)
          }
        }
        if(competition&&this.driveLoad>.36&&this.gear===gear&&!shift){
          this.tailPop(sim,1800,0.56*rev*this.driveLoad,0.129,0.073)
          if(rev>0.76)this.tailPop(sim,970,0.47*rev*this.driveLoad,0.116,0.154)
        }
        this.nextPop=clock+0.37
      }
    }
    this.playerPops(sim)
    this.gear=gear;this.throttle=throttle;this.lastBoost=boost;this.previousRev=rev
    const blip=!reverse&&shift>0&&this.blip>clock?this.blipStrength*clamp((this.blip-clock)/this.blipLength):0
    const reverseGear=reverse&&car.cyl>0
    const torque=shift&&!reverseGear?(sim.setup.shiftTorque??.19):1
    const recovering=energy?recoveredPower(energy):0
    const driving=energy?electricPower(energy):0
    const pedal=ev?0:pedalDemand(throttle,speed,.55)
    const demand=ev?driving:pedal*combustionDemand(sim,speed)
    const pressure=turbo&&!reverse?1-turbo[1]*(1-boost):1
    this.reverse=backing;this.driveLoad=ev?driving:demand*torque*pressure*tractionLoad(sim,frontShare,rearShare)
    const load=Math.max(this.driveLoad,blip*0.86)
    const rotation=rev*car.rpm/60,overrun=ev?recovering:engineBraking(sim,speed,pedal)
    const idle=0.007*Math.sin(clock*16)+0.011*Math.sin(clock*23.7)
    const cycle=rotation*.5*(1+idle*(1-rev)**2)
    const exhaust=car.cyl?level*(0.12+rev*0.074+load*0.29+overrun*0.046):0
    const opening=this.profile.gt3Road?clamp((rev*car.rpm-3900)/2300+load*.35):1
    const cutoff=brightness*(355+rev*1480+load*2350)*(.78+.22*opening)
    const cycleTime=this.context.currentTime
    this.tones=savedDrive?.tones
    this.engineTone(this,this.engine[0],0,0,exhaust,cutoff,cycle,.018,cycleTime,.018)
    this.engineTone(this,this.engine[1],1,0,exhaust,cutoff*.956,cycle,.018,cycleTime,.018)
    this.engineTone(this,this.engine[2],2,0,exhaust*(cabin?1.53:.86),brightness*(570+rev*1210),cycle,.021,cycleTime,.018)
    this.mix(this.intake,car.cyl?(0.027+load*0.15+overrun*0.052)*rev:0,538+rev*1360)
    if(turbo&&sim.setup.gearbox==='mp4'&&Number.isFinite(sim.turbine)){
      const spool=clamp(sim.turbine),residual=clamp(spool-boost)
      const whistle=spool*(.009*boost+.018*residual)
      this.mix(this.boost,.133*boost+.038*residual,1900+spool*1650+boost*500,undefined,.016)
      if(whistle>.0001){
        const turbine=this.turbine??=this.layer('sine',turboPan)
        if(turbine.balance)this.set(turbine.balance,turboPan,.022)
        this.driveTone(this,'turbine',whistle,5400,650+spool*2850,.018)
      }else if(this.turbine)this.set(this.turbine.gain,0,.018)
    }else this.mix(this.boost,0.133*boost,1900+rev*1650+boost*500,undefined,turbo?turbo[0]*.12+.019:.055)
    const frontSpeed=energy||frontShare>0?axleSpeed(sim,0):0
    const rearSpeed=energy||frontShare<1?axleSpeed(sim,2):0
    const shaftSpeed=meshShare*frontSpeed+(1-meshShare)*rearSpeed
    const rearRatio=motorRatio(sim.setup,gear-1,this.shiftFrom,shift)
    let meshLoad=load+overrun
    if(energy){
      const share=electricSplit(sim,driving,recovering,this)
      if(rearGearbox)meshLoad=this.rearLoad
      const electric=this.electricGain
      motorSpeeds(this,sim,frontSpeed,rearSpeed,rearRatio)
      const {frontRotation,rearRotation,frontMotion,rearMotion}=this
      const rolling=ev?.023:0,frontRoll=ev?energy.frontShare:0
      const frontMotorGain=(rolling*frontRoll+electric*share)*frontMotion
      const rearMotorGain=(rolling*(1-frontRoll)+electric*(1-share))*rearMotion
      const frontFade=frontSpeed<.35?.009:.022,rearFade=rearSpeed<.35?.009:.022
      const frontPan=cabin?interiorPan(this.seat,car.base*.5,0,axleHeight(sim.wheels,0)):0
      const rearPan=cabin?interiorPan(this.seat,-car.base*.5,0,axleHeight(sim.wheels,2)):0
      if(frontMotorGain>0){
        const motor=this.frontMotor??=this.layer('sine',frontPan)
        if(motor.balance)this.set(motor.balance,frontPan,.022)
        this.driveTone(this,'frontMotor',frontMotorGain,3800,frontRotation*6,frontFade)
      }else if(this.frontMotor)this.set(this.frontMotor.gain,0,frontFade)
      if(this.motor.balance)this.set(this.motor.balance,mounted?rearPan:-.09,.022)
      this.driveTone(this,'motor',rearMotorGain,4500,rearRotation*4,rearFade)
      const frontGain=electric*.39*frontMotion*share,rearGain=electric*.39*rearMotion*(1-share)
      const control=sim.tc&&driving?driving/(driving+recovering):0
      const frontCut=control*Math.max(torqueCut(sim.wheels[0]),torqueCut(sim.wheels[1]))
      const rearCut=control*Math.max(torqueCut(sim.wheels[2]),torqueCut(sim.wheels[3]))
      if(frontGain>0){
        const inverter=this.frontInverter??=this.layer('triangle',frontPan)
        if(inverter.balance)this.set(inverter.balance,frontPan,.022)
        this.driveTone(this,'frontInverter',frontGain,6800-4300*frontCut,frontRotation*this.frontHarmonics,frontFade*1.5)
      }else if(this.frontInverter)this.set(this.frontInverter.gain,0,frontFade*1.5)
      if(this.inverter.balance)this.set(this.inverter.balance,mounted?rearPan:.1,.022)
      this.driveTone(this,'inverter',rearGain,6800-4300*rearCut,rearRotation*this.rearHarmonics,rearFade*1.5)
    }
    const meshSpeed=rearGearbox?rearSpeed:shaftSpeed
    const reverseMesh=backing&&car.cyl>0
    const coupling=clamp((meshSpeed-.035)/.42)*(.48+meshLoad)*(cabin?1.84:1)*(.42+.58*torque)
    const whine=reverseMesh?0:(competition?.024:.008)*clamp(meshSpeed/20)*coupling
    if(this.transmission.balance)this.set(this.transmission.balance,meshPan,.022)
    this.driveTone(this,'transmission',whine,3700,gearMesh(sim,meshSpeed,rearRatio),!whine?.009:shift?.017:.032)
    if(reverseMesh&&coupling){
      const layer=this.backingGear??=this.layer('triangle',meshPan)
      if(layer.balance)this.set(layer.balance,meshPan,.022)
      const gain=.061*clamp(meshSpeed/6)*coupling*(reverseCoast?.48:1)
      this.driveTone(this,'backingGear',gain,2540,gearMesh(sim,meshSpeed,rearRatio,gear-1,rev,true),.024)
      layer.until=clock+.17
    }else if(this.backingGear){
      this.set(this.backingGear.gain,0,.009)
      if(clock>=this.backingGear.until){this.backingGear.release();this.backingGear=null}
    }
    this.tones=null
    const wheels=sim.wheels
    const frontSupport=wheels[0].load+wheels[1].load
    const support=frontSupport+wheels[2].load+wheels[3].load
    const bias=clamp((support?frontSupport/support:sim.setup.frontShare)+.015,.362,.782)
    const brakePressure=Math.max(sim.assistBrake||0,pedalDemand(sim.brake||0,speed,.36))
    let release=0,releaseSide=0,stability=0,releaseSpeed=0
    for(let index=0;index<wheels.length;index++){
      const wheel=wheels[index]
      if(mounted){
        this.hubPan[index]=interiorPan(this.seat,axlePosition(car,wheel),wheel.offset,hubHeight(wheel))
      }
      if(brakePressure&&!wheel.handLocked&&!wheel.airborne&&wheel.load>0&&Math.abs(wheel.hubSpeed)>2){
        const contact=clamp(wheel.load/wheel.staticLoad)
        const hydraulic=brakePressure*(wheel.front?bias:1-bias)*.5*contact*clamp((Math.abs(wheel.hubSpeed)-2)/1.2)
        const abs=wheel.abs?clamp(wheel.absRelease||0):0
        const control=settings.stability?(1-abs)*clamp(wheel.stabilityRelease||0):0
        const relief=hydraulic*(abs+control)
        release+=relief
        releaseSpeed+=relief*Math.abs(wheel.hubSpeed)
        stability+=hydraulic*control
        releaseSide+=relief*(mounted?this.hubPan[index]:.52*wheel.side)
      }
    }
    this.axleBrakes(sim,0,speed,pace)
    this.axleBrakes(sim,2,speed,pace)
    if(this.abs.balance&&release)this.set(this.abs.balance,releaseSide/release,.023)
    const absGain=(cabin?.076:.043)*Math.sqrt(clamp(release*2))
    const modulation=stability/(release||1)
    const pulseRate=10.8+3.6*clamp(releaseSpeed/(release||1)/52)+1.8*clamp(release*2)-2*modulation
    this.rotatingTone(this.abs,absGain,260+48*modulation,pulseRate,.013,.024)
    const {path}=sim,{track}=path
    const station=wrap(sim.progress,track.length),cover=shelter(track,station+this.seat.along,sim.side+this.seat.across)
    const tunnel=track.id==='MC'?cover:0
    const coast=harborBanks[track.id]
    if(coast)waterfrontSound(this,sim,station,cover,cabin,coast)
    else if(this.quay)this.releaseQuay()
    const openSky=settings.wet?1-cover:0
    if(settings.wet)roofTraversal(this.seat,sim,fresh||changed||moved||!this.sides[0].rain)
    const east=settings.wet?Math.cos(sim.yaw):0,south=settings.wet?Math.sin(sim.yaw):0
    const headwind=rainfallWind.south*east-rainfallWind.east*south
    const crosswind=rainfallWind.east*east+rainfallWind.south*south
    const wash=sprayWash(sim)
    const pane=settings.wet&&cabin&&car.type!=='F'&&sim.windscreenShape
    let rainAxis
    if(pane||settings.wet&&cabin&&sim.roofPoints?.[0][0].normal){
      const axes=vehicleAxes(this.glassAxes??={},sim.road,sim.yaw)
      cabinAxes(axes,sim.pitch||0,sim.roll||0,sim.yaw)
      const fall=7.655,{east,south}=rainfallWind
      rainAxis=this.glassVelocity??={}
      rainAxis.forward=east*axes.forwardX-fall*axes.forwardY+south*axes.forwardZ
      rainAxis.right=east*axes.rightX-fall*axes.rightY+south*axes.rightZ
      rainAxis.up=east*axes.upX-fall*axes.upY+south*axes.upZ
    }
    const flow=damagedFlow(sim),composite=panelComposite(car)
    const roadWidth=path.get(sim.index).width??track.width
    const leftWall=wallRange(sim,-1,5.48),rightWall=wallRange(sim,1,5.48)
    const angle=sim.yaw-sim.road.yaw,{roadCos,roadSin}=this.seat
    const reach=sim.wallReach??.5*Math.hypot(car.width,car.length)
    const verge=clamp((Math.abs(sim.side)-roadWidth*0.29)/(roadWidth*0.83))
    const section=coveredSection(track,station)
    if(track.id==='MC'&&section){
      this.tunnel??=tunnelVoice(this)
      this.tunnel.update(sim,shelter(track,station,sim.side),cabin)
      this.tunnel.until=clock+.45
    }else if(this.tunnel){
      if(clock>=this.tunnel.until)this.releaseTunnel()
      else this.tunnel.update(sim,0,cabin)
    }
    if(verge*.45>.012||section&&track.id!=='MC'){
      this.structure??=structureVoice(this)
      this.structure.update(sim,cabin,verge*.45,leftWall,rightWall)
      this.structure.until=clock+.4
    }else if(this.structure){
      if(clock>=this.structure.until)this.releaseStructure()
      else this.structure.update(sim,cabin,0,leftWall,rightWall)
    }
    for(let index=0;index<2;index++){
      const side=this.sides[index],{wind,road,spray,kerb,scrub,squeal}=side
      const cheers=this.crowd[index],phase=station/path.step
      const first=Math.floor(phase)%path.count,second=(first+1)%path.count
      const presence=clamp(cheers[first]+(cheers[second]-cheers[first])*(phase-Math.floor(phase)))*(1-tunnel)
      if(presence>0||side.spectators){
        const pan=(index?0.8:-0.8)*roadCos
        const crowd=side.spectators??={voices:this.layer('noise',pan,'bandpass',3.9),whistles:this.layer('noise',pan,'bandpass',17)}
        if(crowd.voices.balance&&presence>0){
          this.set(crowd.voices.balance,pan)
          this.set(crowd.whistles.balance,pan)
        }
        const distance=clamp(1+side.sign*(sim.side+this.seat.across)/36,0.4,1.4)
        const swell=0.89+0.14*Math.sin(clock*3.71+index)+0.06*Math.cos(clock*8.2+index*4)
        const loudness=presence*distance*swell*(cabin?0.047:0.11)*(0.45+0.55*clamp(speed/24))
        this.mix(crowd.voices,loudness,709+85*Math.sin(clock*2.8+index),undefined,0.1)
        this.mix(crowd.whistles,loudness*0.49*clamp(Math.sin(clock*2.06+index*1.32))**4,1940+124*Math.sin(clock*4.32+index),undefined,0.05)
        if(settings.wet&&presence>0.002){
          const roof=crowd.roof??=this.layer('noise',pan,'bandpass',1.2)
          if(roof.balance)this.set(roof.balance,pan)
          const range=(index?rightWall:leftWall)+10.6
          const gain=presence*openSky*(cabin?.022:.048)*clamp(22/Math.max(1,range),.42,1.55)
          const patter=.8+.125*Math.sin(clock*19.7+index*3.11)+.075*Math.cos(clock*26.45+index*4.24)
          this.mix(roof,gain*patter,(cabin?1940:3560)/(1+Math.max(0,range)*.012),undefined,.06)
          crowd.until=clock+.4
        }else if(crowd.roof){
          this.set(crowd.roof.gain,0,.054)
          if(clock>=crowd.until||!settings.wet){crowd.roof.release();crowd.roof=null}
        }
      }
      let sky=0
      if(pane||side.glassRain)windscreenSound(this,sim,side,pane,rainAxis,index?wash.right:wash.left)
      if(settings.wet){
        side.rain??=this.layer('noise',index?0.92:-0.92,'bandpass',0.27)
        const patter=1+Math.sin(clock*13.7+index*3)*0.12+Math.sin(clock*29.8+index)*0.068
        const mist=index?wash.right:wash.left
        const visor=cabin&&car.type==='F'
        const samples=sim.roofPoints?.[index]
        const offset=visor?this.seat.offset+side.sign*.102:side.sign*car.width*.38
        const frontTarget=visor?this.seat.advance+.15:samples?.[0].along??car.base*.5
        const rearTarget=visor?this.seat.advance-.083:samples?.[1].along??-car.base*.5
        const frontLevel=visor?this.seat.height+.017:samples?.[0].height??car.height
        const rearLevel=visor?this.seat.height+.114:samples?.[1].height??car.height
        const frontOffset=samples?.[0].across??offset,rearOffset=samples?.[1].across??offset
        const frontShade=roofCover(sim,this.seat,frontTarget,frontOffset,frontLevel)
        const rearShade=roofCover(sim,this.seat,rearTarget,rearOffset,rearLevel)
        const shade=(frontShade+rearShade)*.5
        sky=1-shade
        const airflow=visor||openTop?clamp((sim.speed+headwind)/68):0
        const windSide=visor||openTop?clamp((sim.lat-crosswind)/11,-1,1)*side.sign:0
        const visorRain=visor&&sim.glassRainClock===clock&&sim.glassRainField
        const exposed=visorRain?paneExposure(visorRain,side.sign):sky
        const rim=1-frontShade,fold=1-rearShade
        const rimRain=.0067*rim*(1+.57*airflow),foldRain=.0041*fold
        const roof=openTop?(rimRain+foldRain)*(1+.22*windSide):
          exposed*(visor?.015*(1+.74*airflow)*(1+.23*windSide):cabin?.022:.014)*(1+.33*pace)
        const glass=mist*(visor?.113:cabin?.096:.055)
        const shower=roof+glass
        const ahead=openTop&&roof?rimRain/(rimRain+foldRain):sky?.5*rim/sky:.5
        const frontShare=shower?(roof*ahead+glass)/shower:.5
        if(side.rain.balance){
          let pan=side.sign*.92
          if(mounted){
            const frontPan=interiorPan(this.seat,frontTarget,frontOffset,frontLevel)
            const rearPan=interiorPan(this.seat,rearTarget,rearOffset,rearLevel)
            pan=rearPan+(frontPan-rearPan)*frontShare
          }
          this.set(side.rain.balance,pan,.025)
        }
        const brightness=1+(frontShare-.5)*(cabin?.53:.18)
        let tone=visor?2370+820*airflow+190*windSide:openTop?1180+1650*frontShare+370*airflow:cabin?1740:5200
        if(roof&&rainAxis&&samples?.[0].normal){
          const impact=roofImpact(sim,samples[0],rainAxis)*ahead+roofImpact(sim,samples[1],rainAxis)*(1-ahead)
          tone+=clamp((impact-7.655)/14,-.5,1)*620*roof/shower
        }
        this.mix(side.rain,shower*patter,tone*brightness*(1-0.32*mist),undefined,0.026)
      }else if(side.rain){side.rain.release();side.rain=null}
      const front=wheels[index],rear=wheels[index+2]
      side.interior=mounted
      if(mounted){
        side.frontPan=interiorPan(this.seat,car.base*.5,front.offset,front.bump??0)
        side.rearPan=interiorPan(this.seat,-car.base*.5,rear.offset,rear.bump??0)
      }
      const frontLoad=groundLoad(front),rearLoad=groundLoad(rear)
      const frontTravel=groundSpeed(sim,front),rearTravel=groundSpeed(sim,rear)
      const frontTread=treadSpeed(front,frontTravel),rearTread=treadSpeed(rear,rearTravel)
      const frontRoll=clamp(frontTread/20),rearRoll=clamp(rearTread/20)
      const newContact=fresh&&!savedContacts
      const frontLanding=touchdown(this.body,front,clock,newContact),rearLanding=touchdown(this.body,rear,clock,newContact)
      this.wheelNoise(sim,index,frontLoad,cabin,newContact);this.wheelNoise(sim,index+2,rearLoad,cabin,newContact)
      const frontRattle=panelRattle(sim,front,side,fresh,impact)
      const rearRattle=panelRattle(sim,rear,side,fresh,impact)
      if(frontRattle||rearRattle){
        const volume=(cabin?.34:.23)*Math.max(frontRattle,rearRattle)/Math.hypot(frontRattle,rearRattle)
        for(let axle=0;axle<2;axle++){
          const shake=axle?rearRattle:frontRattle
          if(!shake)continue
          const frequency=(axle?937:1220)*(1+panelComposite(car)*.37)
          const intensity=shake*volume,pan=mounted?this.hubPan[index+axle*2]:index?.71:-.71
          this.burst(frequency,intensity,0.053,0,pan)
          this.burst(frequency*0.68,intensity*0.57,0.044,0.026+shake*0.013,pan)
        }
      }
      const frontStop=suspensionLimit(this.body,front,sim)
      const rearStop=suspensionLimit(this.body,rear,sim)
      const landing=Math.max(frontLanding,rearLanding)
      const stop=Math.max(frontStop,rearStop)
      const stopWheel=frontStop>rearStop?front:rear
      if(!newContact&&(landing||stop)){
        const wheel=stop>=landing?stopWheel:frontLanding>rearLanding?front:rear
        const pan=mounted?this.hubPan[wheel.front?index:index+2]:index?.66:-.66
        const rebound=stop>=landing&&wheel.compression<0
        this.burst((wheel.front?390:305)*(rebound?1.68:1),Math.max(stop,landing)*(cabin?.92:.52),rebound?.083:.134,0,pan)
        side.nextKerb=clock+.074
      }
      const wet=settings.wet
      const frontSpin=frontLoad?wheelspin(front):0,rearSpin=rearLoad?wheelspin(rear):0
      const frontChurn=churnSpeed(front,frontTravel,frontSpin),rearChurn=churnSpeed(rear,rearTravel,rearSpin)
      const frontGrip=wet?1-front.hydro:1,rearGrip=wet?1-rear.hydro:1
      const frontSoil=track.city?0:unpaved(front),rearSoil=track.city?0:unpaved(rear)
      const frontLoose=frontSoil*frontLoad,rearLoose=rearSoil*rearLoad
      const frontGravel=frontLoad*gravelCoverage(path,sim.road,station,sim.side,front,roadSin,roadCos,frontSoil)
      const rearGravel=rearLoad*gravelCoverage(path,sim.road,station,sim.side,rear,roadSin,roadCos,rearSoil)
      const gravel=(frontGravel+rearGravel)*.5
      const gravelSpeed=gravel?(frontChurn*frontGravel+rearChurn*rearGravel)/(frontGravel+rearGravel):0
      if(!gravel||settings.wet||gravelSpeed<=5||fresh)side.stones=0
      else{
        side.stones+=elapsed*Math.min(12,gravelSpeed*.22)*clamp(gravel)
        if(elapsed>0&&side.stones>=1){
          side.stones-=Math.min(side.stones,.76+Math.random()*.48)
          const size=Math.random(),strength=clamp(gravel)*clamp((gravelSpeed-5)/34)
          const level=strength*(.055+.18*size)*(cabin?1:.72)
          const pan=treadPan(side,frontGravel*frontChurn,rearGravel*rearChurn,.78)
          this.burst(4130-size*2420,level,.021+.033*size,0,pan)
        }
      }
      const frontAbrasive=abrasiveContact(front),rearAbrasive=abrasiveContact(rear)
      const abrasive=(frontAbrasive*frontLoad+rearAbrasive*rearLoad)*.5
      const frontPeak=frontLoad?kerbPeak(front,clock):0,rearPeak=rearLoad?kerbPeak(rear,clock):0
      const frontEntry=kerbEntry(this.body,front,frontPeak,frontTravel,newContact)
      const rearEntry=kerbEntry(this.body,rear,rearPeak,rearTravel,newContact)
      const kerbEnergy=Math.max(frontEntry,rearEntry)
      if(kerbEnergy&&!stop&&clock>=(side.nextKerb??0)){
        const pan=treadPan(side,frontEntry,rearEntry,.76)
        this.burst((frontEntry>=rearEntry?612:458)+pace*184,kerbEnergy*(cabin?.41:.28),.055+kerbEnergy*.039,0,pan)
        side.nextKerb=clock+.074
      }
      if(fresh&&!savedRim)side.nextKerb=0
      const frontFriction=side.frontFriction??={},rearFriction=side.rearFriction??={}
      tyreFriction(frontFriction,sim,front,frontTravel,frontSpin)
      tyreFriction(rearFriction,sim,rear,rearTravel,rearSpin)
      const frontHeat=shoulderHeat(front,sim.setup.optimum),rearHeat=shoulderHeat(rear,sim.setup.optimum)
      const frontSlip=rubLevel(frontFriction,frontSoil,frontHeat)*frontLoad*frontGrip
      const rearSlip=rubLevel(rearFriction,rearSoil,rearHeat)*rearLoad*rearGrip
      const frontWeight=frontSlip+rearSlip?frontSlip/(frontSlip+rearSlip):.5
      const locking=frontFriction.locking*frontWeight+rearFriction.locking*(1-frontWeight)
      const spinning=frontFriction.spinning*frontWeight+rearFriction.spinning*(1-frontWeight)
      const frontPaver=paverContact(front),rearPaver=paverContact(rear)
      const frontPaving=frontPaver*frontLoad*frontGrip,rearPaving=rearPaver*rearLoad*rearGrip
      const paving=(frontPaving+rearPaving)*.5
      const frontAlong=frontPaving||front.curb||frontPeak?alongSpeed(sim,front,roadCos,roadSin):0
      const rearAlong=rearPaving||rear.curb||rearPeak?alongSpeed(sim,rear,roadCos,roadSin):0
      const crossing=paving?(frontPaving*frontAlong+rearPaving*rearAlong)/(frontPaving+rearPaving):0
      if(crossing>2){
        const rate=crossing/(4.12/16)
        if(!side.pavers){
          side.pavers=this.layer('triangle',index?.68:-.68)
          side.pavers.frequency.value=rate
        }
        const pressure=paving*clamp((crossing-2)/17)
        if(side.pavers.balance)this.set(side.pavers.balance,treadPan(side,frontPaving*frontAlong,rearPaving*rearAlong,.68),.017)
        this.mix(side.pavers,pressure*(cabin?.12:.086),410+pace*220,rate,.017)
        side.pavers.until=clock+.24
      }else if(side.pavers){
        this.set(side.pavers.gain,0,.017)
        if(clock>=side.pavers.until){side.pavers.release();side.pavers=null}
      }
      const jitter=Math.sin(clock*29+index*4)*33+Math.sin(clock*18.7+index)*19
      const draft=sim.draft||0
      const flutter=1-draft*(0.26+0.114*Math.sin(clock*28.1+index*1.9)+0.068*Math.cos(clock*39.7))
      const airSpeed=Math.hypot(sim.speed+headwind*sky,sim.lat-crosswind*sky)
      const airPace=clamp(airSpeed/84)
      const flank=index?sim.damage.right:sim.damage.left
      const exposure=flow*(flank*0.74+sim.damage.front*0.51+sim.damage.rear*0.34)
      if(wind.balance)this.set(wind.balance,mounted?interiorPan(this.seat,0,side.sign*car.width*.5,car.height*.68):side.sign*.79,.025)
      const gust=openTop?1+.26*side.sign*clamp((sim.lat-crosswind*sky)/12,-1,1):1
      this.mix(wind,airPace**1.6*(openTop?.236*gust:cabin?.16:.25)*flutter*(1+.6*exposure),375+airPace*((openTop?1260:855)-337*draft+exposure*434))
      if(exposure>0.025){
        const face=flank*0.74>Math.max(sim.damage.front*0.51,sim.damage.rear*0.34)?index+2:sim.damage.front*0.51>sim.damage.rear*0.34?0:1
        const pulse=panelPulse(clock,composite,face)
        const whistle=side.whistle??=this.layer('noise',index?0.74:-0.74,'bandpass',6.8)
        if(whistle.balance){
          const along=face<2?(face===0?.5:-.5)*car.length:0
          const across=side.sign*car.width*(face<2?.25:.5)
          this.set(whistle.balance,mounted?interiorPan(this.seat,along,across):side.sign*.74,.025)
        }
        const frequency=(510+23*speed)*(1+0.082*composite+0.04*pulse+0.034*index)
        this.mix(whistle,pace*exposure*(cabin?0.096:0.134)*(1+0.37*pulse),frequency,undefined,0.016)
        side.whistleUntil=clock+0.22
      }else if(side.whistle){
        this.set(side.whistle.gain,0,0.026)
        if(clock>=side.whistleUntil){side.whistle.release();side.whistle=null}
      }
      const sign=index?1:-1
      let wallContact=0,wallPan=sign*.88*roadCos
      if(scrapeHit?.sign===sign){
        wallContact=1;wallPan=scrapeHit.pan
      }else if(sign*sim.side+reach+1.72>sim.road.width){
        const phase=sim.progress/path.step,segment=Math.floor(phase)
        const near=wallClearance(path,car,segment,phase-segment,sign,angle)
        const gap=(near.margin-sign*sim.side)/Math.hypot(1,near.taper)
        wallContact=clamp((1.72-gap)/.78)
        const right=near.projection*roadCos-near.station*roadSin
        const direction=mounted?interiorPan(this.seat,near.station*roadCos+near.projection*roadSin,right):clamp(right*1.74/car.width,-.92,.92)
        wallPan+=(direction-wallPan)*wallContact
      }
      if(side.wall.balance&&wallContact)this.set(side.wall.balance,wallPan,.025)
      this.mix(side.wall,clamp(airSpeed/20)*wallContact*(0.017+Math.abs(sim.lat)*0.0042)*(0.72+0.28*Math.sin(clock*47+index*2)**2),690+airPace*920+Math.abs(sim.lat)*73)
      const stoneGain=wet?.34:1
      const frontRumble=frontGravel?gravelRipple(sim,front,roadSin,roadCos,elapsed):.43
      const rearRumble=rearGravel?gravelRipple(sim,rear,roadSin,roadCos,elapsed):.43
      const frontMotion=clamp(frontChurn/20)*frontGrip,rearMotion=clamp(rearChurn/20)*rearGrip
      const frontTerrain=frontMotion*(.43*frontLoose+(frontRumble-.43)*frontGravel*stoneGain)
      const rearTerrain=rearMotion*(.43*rearLoose+(rearRumble-.43)*rearGravel*stoneGain)
      const terrain=frontMotion*frontLoose+rearMotion*rearLoose
      const loose=terrain/(frontMotion*frontLoad+rearMotion*rearLoad||1)
      const gravelMix=stoneGain*(frontMotion*frontGravel+rearMotion*rearGravel)/(terrain||1)
      const looseTone=495+gravelMix*(215+clamp(gravelSpeed/84)*265)
      const frontSound=frontRoll*frontLoad*frontGrip,rearSound=rearRoll*rearLoad*rearGrip
      const frontMix=frontSound/(frontSound+rearSound||1),rearMix=rearSound/(frontSound+rearSound||1)
      const treadPace=clamp((frontMix*frontTread+rearMix*rearTread)/84)
      const roadTone=150+treadPace*212
      const frontGrit=(front.dirt||0)*(1-frontSoil)
      const rearGrit=(rear.dirt||0)*(1-rearSoil)
      const grit=clamp(frontMix*frontGrit+rearMix*rearGrit)
      const pavingTone=frontMix*frontPaver+rearMix*rearPaver
      const abrasiveTone=(frontMix*frontAbrasive+rearMix*rearAbrasive)*(wet?.8:1)
      const roughness=abrasive*(wet?.8:1)
      const roughRoll=wet?.8:1
      const roughGain=.5*(frontSound*frontAbrasive+rearSound*rearAbrasive)*roughRoll
      const frontRolling=frontSound*rollingGain(settings,front),rearRolling=rearSound*rollingGain(settings,rear)
      const rolling=.5*(frontRolling+rearRolling)
      const frontRumbleGain=frontTerrain+.19*frontSound*(frontPaver+frontGrit)
      const rearRumbleGain=rearTerrain+.19*rearSound*(rearPaver+rearGrit)
      const rumble=.5*(frontRumbleGain+rearRumbleGain)
      const spectrum=roadTone+clamp(loose)*(looseTone-roadTone)+grit*173+abrasiveTone*428+pavingTone*264
      if(road.balance)this.set(road.balance,treadPan(side,frontRolling+frontRumbleGain,rearRolling+rearRumbleGain,.6))
      this.mix(road,rolling*(0.13+0.26*treadPace)+rumble+roughGain*(.17+.12*treadPace),spectrum)
      let water=0,steam=0,sprayTone=1370
      if(wet){
        const frontWet=side.frontWet??={},rearWet=side.rearWet??={}
        wetWheel(frontWet,front,frontTravel,frontLoad,frontSpin,frontSoil,clock,fresh&&!savedWet?.[index].frontWet,track,settings.wear)
        wetWheel(rearWet,rear,rearTravel,rearLoad,rearSpin,rearSoil,clock,fresh&&!savedWet?.[index].rearWet,track,settings.wear)
        const frontFlux=Math.max(frontWet.influx,43*frontWet.landing**2)
        const rearFlux=Math.max(rearWet.influx,43*rearWet.landing**2)
        const influx=frontFlux+rearFlux
        if(influx){
          const splash=Math.sqrt(clamp(influx/43))
          const travel=(frontFlux*frontTravel+rearFlux*rearTravel)/influx
          const power=Math.max(frontWet.landing,rearWet.landing,clamp(travel/20)*splash)*(.25+.36*clamp(travel/84))
          if(frontFlux)this.wheelSplash(sim,front,frontWet,frontTravel,frontFlux,influx,splash,power)
          if(rearFlux)this.wheelSplash(sim,rear,rearWet,rearTravel,rearFlux,influx,splash,power)
        }
        const forward=.58*frontWet.spray,behind=.42*rearWet.spray,total=forward+behind
        if(total){
          if(spray.balance)this.set(spray.balance,treadPan(side,forward,behind,.76),.023)
          const hydro=(forward*(frontLoad?front.hydro:0)+behind*(rearLoad?rear.hydro:0))/total
          const spin=(forward*frontWet.spin+behind*rearWet.spin)/total
          const frontSpeed=churnSpeed(front,frontTravel,frontWet.spin),rearSpeed=churnSpeed(rear,rearTravel,rearWet.spin)
          const rate=clamp((forward*frontSpeed+behind*rearSpeed)/(total*84))
          water=total*(.104+.136*rate)
          sprayTone+=rate*2110-hydro*920+spin*210
        }
        steam=.64*frontWet.steam+.53*rearWet.steam
      }else side.frontWet=side.rearWet=null
      this.mix(spray,water,sprayTone,undefined,.046)
      if(steam>.02){
        const hiss=side.steam??=this.layer('noise',index?.72:-.72,'bandpass',1.64)
        const frontSteam=.64*side.frontWet.steam,rearSteam=.53*side.rearWet.steam
        const tone=(frontSteam*steamPitch(front)+rearSteam*steamPitch(rear))/steam
        if(hiss.balance)this.set(hiss.balance,treadPan(side,frontSteam,rearSteam,.72))
        this.mix(hiss,clamp(steam)*(cabin?.057:.104),tone,undefined,.03)
        side.quietAt=clock+.4
      }else if(side.steam){
        this.set(side.steam.gain,0,.076)
        if(fresh||!wet||clock>=side.quietAt){side.steam.release();side.steam=null}
      }
      const frontJolt=roadJolt(front,frontLoad*frontGrip,frontTravel),rearJolt=roadJolt(rear,rearLoad*rearGrip,rearTravel)
      const frontRipple=Math.max(frontJolt,kerbRipple(front,frontLoad*frontGrip,frontAlong,frontPeak*frontGrip))
      const rearRipple=Math.max(rearJolt,kerbRipple(rear,rearLoad*rearGrip,rearAlong,rearPeak*rearGrip))
      const frontRate=frontRipple===frontJolt?frontTravel:frontAlong,rearRate=rearRipple===rearJolt?rearTravel:rearAlong
      const kerbSpeed=frontRipple+rearRipple?(frontRipple*frontRate+rearRipple*rearRate)/(frontRipple+rearRipple):0
      if(kerb.balance&&kerbSpeed)this.set(kerb.balance,treadPan(side,frontRipple,rearRipple,.58),.011)
      this.mix(kerb,Math.max(frontRipple,rearRipple)*0.177,420,24+kerbSpeed*1.24,0.011)
      const rubbing=.365*Math.max(frontSlip,rearSlip)
      const frontFilm=side.frontWet?.wetness??0,rearFilm=side.rearWet?.wetness??0
      const frontRub=frontWeight*rubbing+frontRolling*(.007+.0155*frontFilm)+frontSound*frontAbrasive*roughRoll*.028
      const rearRub=(1-frontWeight)*rubbing+rearRolling*(.007+.0155*rearFilm)+rearSound*rearAbrasive*roughRoll*.028
      const rubGain=frontRub+rearRub
      const wetRub=(frontRub*frontFilm+rearRub*rearFilm)/(rubGain||1)
      const dryTone=880+treadPace*335
      const shiftTone=1+(.2*spinning-.27*locking)*rubbing/(rubGain||1)
      if(scrub.balance&&rubGain)this.set(scrub.balance,treadPan(side,frontRub,rearRub,.67))
      this.mix(scrub,rubGain,(dryTone+(1930-dryTone)*wetRub)*shiftTone+roughness*297,undefined,rubGain?.024:.013)
      const frontTone=squealGrip(front,frontSoil,frontFriction.locking,side.frontWet)*frontGrip
      const rearTone=squealGrip(rear,rearSoil,rearFriction.locking,side.rearWet)*rearGrip
      const frontSqueal=frontFriction.squeal*frontLoad**1.3*frontTone,rearSqueal=rearFriction.squeal*rearLoad**1.3*rearTone
      const strength=Math.max(frontSqueal,rearSqueal)
      if(strength){
        const frontPitch=tyrePitch(frontFriction,frontTravel,frontHeat),rearPitch=tyrePitch(rearFriction,rearTravel,rearHeat)
        const pitch=(frontPitch*frontSqueal+rearPitch*rearSqueal)/(frontSqueal+rearSqueal)
        if(squeal.balance)this.set(squeal.balance,treadPan(side,frontSqueal,rearSqueal,.71),.02)
        this.mix(squeal,strength,pitch+jitter+side.sign*55,undefined,.023)
      }else this.set(squeal.gain,0,.013)
    }
    if(this.pendingStarts.size){
      if(this.context.state!=='running'){this.interrupt();return}
      try{
        const start=this.startLayers()
        if(fresh)this.set(this.master.gain,0.68,0.028,start)
      }catch(error){
        this.fail(error)
        return
      }
    }
  }
}

let audio,requested=false
export function soundOn(){
  const Context=globalThis.window?.AudioContext||globalThis.window?.webkitAudioContext
  if(!Context)return
  if(audio?.closed||audio?.context.state==='closed'){audio.close();audio=null}
  if(!audio){
    let context
    try{
      try{
        context=new Context({latencyHint:'interactive'})
      }catch(error){
        if(!(error instanceof TypeError))throw error
        context=new Context()
      }
      audio=new RaceAudio(context)
    }catch(error){
      context?.close().catch(()=>{})
      console.warn('无法初始化赛车音频',error)
      return
    }
  }
  audio.wake(true)
}
export function sound(sim,enabled){
  const active=Boolean(sim&&enabled&&!globalThis.document?.hidden)
  if(sim&&!active&&!globalThis.document?.hidden){
    if(!enabled&&sim.started)rememberSilentFrame(sim,null,true)
    else silentFrames.delete(sim)
  }
  const retry=!requested&&(!audio||audio.failed)
  const interrupted=audio&&!audio.failed&&(audio.closed||audio.context.state==='closed')
  if(active&&(retry||interrupted))soundOn()
  requested=active
  audio?.update(sim,enabled)
}

if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{
  if(document.hidden){audio?.idle(true);backgroundSerial++}
})

if(typeof window!=='undefined')window.addEventListener('pagehide',event=>{
  if(!audio)return
  if(event.persisted){audio.idle(true);backgroundSerial++;return}
  audio.close()
  audio=null
})
