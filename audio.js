import {clamp,wrap} from './catalog.js'
import {gridElapsed} from './grid-start.js'
import {measuredSlowSector,liveSlowSignal} from './slow-zone-feed.js'
import {showFinalLapNotice} from './race-final-lap.js'
import {raceSpotter} from './race-spotter.js'
import {updateEngineThermalCue} from './engine-thermal-cue.js'
import {roadFrame} from './road-frame.js'
import {boostFactor,clutchTorqueFactor,drivenSpin,frontDrive,rearCoupling,rollingGearScale,gearRecovery} from './transmission.js'
import {pedalDemand,sampleRoad,wallClearance} from './drive.js'
import {driveSplit,drivetrainLoss,engineResistance,runoffDrag} from './tyres.js'
import {concreteWall,paddedBarrier,roadHeight,speedwayWall} from './surface.js'
import {harborBanks,quaySpan,quayWave} from './harbor-wave.js'
import {abrasiveContact,brakeSteam,coveredSection,damagedFlow,gravelContact,kerbPeak,paverContact,rainfallWind,rainShelter,retainedWater,shelter,sprayWash,unpaved,waterFlux,wheelspin} from './weather-cover.js'
import {collisionComposite,contactWater,exposedTyre,frictionSpeed,glassStrain,grazeStrength,impactBody,impactMark,lampPower,oppositeContact,panelComposite,panelPulse,panelRattle,parallelTyre,plankContact,plankCooling,poolDepth,poolExitDepth,scrapeContact,scrapePulse,shoulderShare,tyreShoulder,vehicleImpactPoint,wallSlide,wallStrikeRise,wallStrikeSpeed} from './scrape.js'

function voiceProfile(car){
  const gt3Road=car.id===60||car.id===61,boxer=gt3Road||car.id===33||car.id===15||car.id===41
  const formula=car.type==='F',rotary=car.id===11
  const inline=[17,37,39,40,42,43,44,55,56,57,58,59].includes(car.id)
  const crossPlane=car.cyl===8&&![5,7,21,25,26,29,34].includes(car.id)
  const competition='FPGRCH'.includes(car.type)||car.id===33||gt3Road
  const pulses=rotary?8:car.cyl
  return {boxer,gt3Road,formula,rotary,inline,crossPlane,competition,pulses,
    alternatingOffset:car.id===19?18/72:0,
    banks:crossPlane&&car.id!==13?'01101001':car.id===41?'0011':'0101010101010101',
    brightness:rotary?1.44:formula?1.38:gt3Road?1.06:boxer?1.14:crossPlane?0.79:competition?1.03:0.84,
    balance:crossPlane?0.13:boxer?0.24:formula?0.46:0.38,
    level:formula?0.91:gt3Road?.92:competition?1:0.72}
}

function bankSpectrum(profile,bank){
  const real=new Float64Array(161),imaginary=new Float64Array(161)
  const {pulses,banks,brightness,balance,rotary,boxer,inline,alternatingOffset}=profile
  const shared=inline||rotary
  for(let event=0;event<pulses;event++){
    const side=shared?.5:Number(banks[event]),variation=Math.sin(2.31*event+0.43)
    const delay=(side-0.5)*(boxer?0.073:0.026)+variation*(rotary?0.004:0.013)
    const firing=event+(event%2)*alternatingOffset
    const weight=bank===2||shared||side===bank?1:balance
    const strength=weight*(1+variation*0.084)/pulses
    for(let harmonic=1;harmonic<real.length;harmonic++){
      const order=harmonic/pulses
      const phase=Math.PI*2*order*(firing+delay)
      real[harmonic]+=strength*Math.cos(phase)
      imaginary[harmonic]-=strength*Math.sin(phase)
    }
  }
  for(let harmonic=1;harmonic<real.length;harmonic++){
    const order=harmonic/pulses
    const envelope=Math.exp(-order/(brightness*(bank===2?6.7:3.7)))/Math.sqrt(0.43+order)
    const gain=envelope*(bank===2?Math.min(1,order*0.42):1)
    const phase=Math.atan(order*.78),cos=Math.cos(phase),sin=Math.sin(phase)
    const a=real[harmonic],b=imaginary[harmonic]
    real[harmonic]=gain*(a*cos+b*sin)
    imaginary[harmonic]=gain*(b*cos-a*sin)
  }
  return {real,imaginary}
}

const engineSpectra=new WeakMap()

function cycleWave(context,profile,bank,offset=0){
  // Firing order and bank colouring are shared. Only the phase differs for
  // each car on the grid and for an engine resuming mid-cycle.
  let spectra=engineSpectra.get(profile)
  if(!spectra)engineSpectra.set(profile,spectra=[])
  const base=spectra[bank]??=bankSpectrum(profile,bank)
  const real=new Float32Array(base.real),imaginary=new Float32Array(base.imaginary)
  if(offset){
    const phase=Math.PI*2*offset/profile.pulses
    for(let harmonic=1;harmonic<real.length;harmonic++){
      const cos=Math.cos(phase*harmonic),sin=Math.sin(phase*harmonic)
      const a=base.real[harmonic],b=base.imaginary[harmonic]
      real[harmonic]=a*cos+b*sin
      imaginary[harmonic]=b*cos-a*sin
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

const historySamples=128

function transmittedEngine(voice,clock,delay,output,reset){
  const history=voice.history??=new Float64Array(historySamples*3)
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
const wheelStride=14
const discRiseChannel=tiltChannels+2
const turboChannels=discRiseChannel+1
const plankChannels=turboChannels+2
const scrapeRiseChannel=plankChannels+2
const exhaustChannels=scrapeRiseChannel+1
const farExhaustChannels=exhaustChannels+3
const scrapeWallChannel=farExhaustChannels+3
const exhaustPoseChannels=scrapeWallChannel+1
const turboMountChannels=exhaustPoseChannels+2
const aeroTrimChannel=turboMountChannels+3
const aeroBrakeChannel=aeroTrimChannel+1
const roadChannels=aeroBrakeChannel+1
const opponentLayers=['engine','rightExhaust','wake','scrape','brake','motor','frontMotor','gearbox','steam','spray','squeal','kerb','turbine','plank','aero']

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

function emissionBlend(previous,next,blend){
  return !!previous===!!next?blend:Number(blend>=1)
}

function transmittedWheel(voice,corner,pulse,leak,hub,rise){
  const {history,blend}=voice
  const tracks=voice.wheelHistory??=[]
  const track=tracks[corner]??=new Float32Array(history.length/3*wheelStride)
  const current=voice.cursor/3*wheelStride
  const older=voice.older/3*wheelStride,newer=voice.newer/3*wheelStride
  track[current]=pulse.rim
  track[current+1]=pulse.flex
  track[current+2]=pulse.rate
  track[current+3]=pulse.phase??0
  track[current+4]=pulse.contact
  track[current+5]=pulse.flat
  track[current+6]=leak
  track[current+7]=hub
  track[current+8]=pulse.spot
  track[current+9]=rise
  track[current+10]=pulse.pressureLevel
  track[current+11]=pulse.pressureTone
  track[current+12]=pulse.surface
  track[current+13]=pulse.flexTone
  const back=1-blend
  const pressureBlend=emissionBlend(track[older+10],track[newer+10],blend)
  const flexBlend=emissionBlend(track[older+1],track[newer+1],blend)
  const leakBlend=emissionBlend(track[older+6],track[newer+6],blend)
  pulse.pressureLevel=(1-pressureBlend)*track[older+10]+pressureBlend*track[newer+10]
  pulse.pressureTone=(1-pressureBlend)*track[older+11]+pressureBlend*track[newer+11]
  pulse.surface=(1-pressureBlend)*track[older+12]+pressureBlend*track[newer+12]
  pulse.flexTone=(1-flexBlend)*track[older+13]+flexBlend*track[newer+13]
  pulse.rim=back*track[older]+blend*track[newer]
  pulse.flex=(1-flexBlend)*track[older+1]+flexBlend*track[newer+1]
  pulse.flat=back*track[older+5]+blend*track[newer+5]
  const oldLoad=back*(track[older]+track[older+5])+(1-flexBlend)*track[older+1]
  const newLoad=blend*(track[newer]+track[newer+5])+flexBlend*track[newer+1]
  pulse.rate=(oldLoad*track[older+2]+newLoad*track[newer+2])/(oldLoad+newLoad||1)
  pulse.leak=(1-leakBlend)*track[older+6]+leakBlend*track[newer+6]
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
    const rate=track[side+2]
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

// With the clutch open the wheels cannot tell us the crank speed. Model the
// neutral run-up only in the mix, then hand back to transmitted drivetrain RPM
// after this driver's reaction. The race's physics and clocks stay untouched.
function gridRunup(voice,rival,sim,delay,output,idle){
  const reaction=rival.reaction??.3
  if(sim.gridHeld&&!sim.started){
    const time=gridElapsed(sim)-delay
    const windup=Math.max(0,time-.65-3*reaction)
    if(!windup){voice.gridRev=undefined;return output}
    const limit=sim.setup.formula?.66:sim.setup.competition?.59:.53
    const opening=(.84-.32*reaction+.026*Math.sin(16*windup))*(-Math.expm1(-7.5*windup))
    voice.gridRev=idle+(limit-idle)*opening
    voice.gridLevel=output+.036*opening
  }
  if(!voice.gridRev)return output
  const age=Math.max(0,voice.arrival-reaction)
  if(age>.55){voice.gridRev=undefined;return output}
  const share=Math.exp(-14*age)
  voice.heardRev+=(voice.gridRev-voice.heardRev)*share
  return output+(voice.gridLevel-output)*share
}

function opponentEngine(voice,rival,sim,fresh,delay){
  const {clock,setup,car}=sim
  const {gears,gearbox,shiftTime,shiftTorque}=setup
  const hasPedal=Number.isFinite(rival.throttle)
  const initialized=hasPedal||rival.gear!==1||rival.shift>0||rival.rev!==(car.cyl?.114:0)
  const hasGear=initialized&&Number.isInteger(rival.gear)&&rival.gear>0&&rival.gear<=gears.length&&Number.isFinite(rival.shift)
  const hasRev=initialized&&Number.isFinite(rival.rev)
  const hasBoost=initialized&&Number.isFinite(rival.boost)
  const scale=!hasGear&&rival.setup&&rival.car?rollingGearScale(rival):1
  const fraction=rival.speed*3.6/(car.limit*scale)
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
  const remaining=reset?0:Math.max(0,voice.shiftEnd-voice.lastClock)
  const shiftSpan=reset?0:Math.min(remaining,elapsed)
  if(reset)voice.pops=null
  if(hasGear){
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
  const shifted=!reset&&gear!==voice.gear
  const interval=reset||elapsed>contactWindow?0:elapsed
  const torque=!hasGear&&changing?shiftTorque:!reset&&!elapsed&&!shifted&&voice.torque!=null?voice.torque:
    shiftTransmission(setup,Math.max(0,voice.shiftEnd-clock),remaining,shifted,interval)
  voice.torque=torque
  if(reset)voice.gearStart=clock
  else if(gear!==voice.gear){
    voice.gearStart=changing?Math.max(voice.lastClock,voice.shiftEnd-shiftTime):clock
  }
  if(reset||!hasGear||!hasRev||!car.cyl||variable||elapsed>contactWindow){
    voice.blip=voice.blipLoad=0
  }else if(elapsed>0){
    const previous=downshiftOpening(voice,clock,elapsed)
    if(gear!==voice.gear){
      voice.blip=0
      if(gear<voice.gear&&rival.speed>0&&shiftTime>0){
        startDownshift(voice,rival,voice.rev,clock-clamp(shiftTime-rival.shift,0,shiftTime))
      }
      voice.blipLoad=clamp(previous+downshiftOpening(voice,clock,elapsed))
    }else voice.blipLoad=previous
  }
  const ratio=variable?clamp(fraction/(0.27+0.671*load),0.227,1.028):gears[gear]
  voice.motorRatio=motorRatio(setup,gear,voice.shiftFrom,voice.shiftEnd-clock)
  const throttle=hasPedal?clamp(rival.throttle):combustionLoad(rival,load)*clamp(rival.speed/3)
  const combustion=hasPedal?throttle*combustionShare(rival.energy):throttle
  const closing=(voice.opening??0)-throttle
  voice.exhaustCut=voice.exhaustLift=voice.vent=0
  if(!reset&&car.cyl&&elapsed>0&&elapsed<=contactWindow){
    const previous=voice.exhaustLoad??0
    if(!variable&&gear>voice.gear&&voice.rev>.56&&previous>.36&&(changing||torque<1)){
      voice.exhaustCut=previous*(1-shiftTorque)
    }else if(!changing&&gear===voice.gear&&closing>.36&&previous>.36&&voice.rev>.45&&clock>=(voice.nextPop??0)){
      voice.exhaustLift=previous*voice.rev
      voice.nextPop=clock+.37
    }
  }else if(reset)voice.nextPop=0
  if(reset||elapsed>0){voice.opening=throttle;voice.exhaustLoad=combustion}
  const electric=rival.energy?.type==='EV'
  const split=electric?rival.energy.frontShare:rival.energy?.road?.shared?rival.energy.frontSplit??setup.drivenFront:rival.energy?.type==='ERS'?0:rival.driveSplit??setup.drivenFront??0
  const front=split>0?axleSpeed(rival,0):0,rear=split<1?axleSpeed(rival,2):0
  let fractionRev,output
  if(electric){
    motorSpeeds(voice,rival,front,rear,voice.motorRatio)
    fractionRev=(split*voice.frontRotation+(1-split)*voice.rearRotation)*60/car.rpm
    const motion=split*voice.frontMotion+(1-split)*voice.rearMotion
    output=.043*motion
  }else{
    const shaft=split*front+(1-split)*rear
    fractionRev=variable&&setup.variator&&rival.cvtRatio>0?
      variatorRev(shaft,setup.variator,rival.cvtRatio,car.rpm):shaft*3.6/(car.limit*ratio)
    output=(0.047+0.086*combustion)*(.39+.61*torque)
  }
  const idle=car.id===23?1200/car.rpm:.114
  const clutch=gear===0||!(setup.axleDiff||gearbox==='mp4'||gearbox==='lotus')
  const target=clamp(fractionRev,car.cyl?idle+(clutch?throttle*(setup.torque?.414:.319):0):0,1)
  voice.rev=hasRev?clamp(rival.rev):reset||electric?target:voice.rev+(target-voice.rev)*(1-Math.exp(-elapsed*(changing?28:42)))
  if(setup.turbo&&car.cyl){
    const charger=voice.charger??={}
    if(reset){charger.boost=charger.turbine=0;charger.nextVent=0}
    const before=charger.boost
    charger.setup=setup;charger.rev=voice.rev
    if(hasBoost){
      charger.boost=clamp(rival.boost)
      charger.turbine=Number.isFinite(rival.turbine)?clamp(rival.turbine):charger.boost
    }else{
      if(shiftSpan>0){
        charger.shift=shiftSpan
        boostFactor(charger,shiftSpan,throttle)
      }
      charger.shift=0
      boostFactor(charger,reset?Math.max(.45,setup.turbo[0]*1.75)*8:elapsed-shiftSpan,throttle)
    }
    if(!reset&&elapsed>0&&elapsed<=contactWindow&&closing>.36&&voice.rev>.45&&clock>=charger.nextVent){
      voice.vent=clamp(before-setup.turbo[3])*clamp(closing*1.2)
      if(voice.vent>.045)charger.nextVent=clock+.37
    }
  }
  if(car.cyl&&hasPedal){
    const pressure=intakePressure(setup,voice.charger?.boost??0)
    output-=.086*combustion*(1-pressure)*(.39+.61*torque)
    if(reset||elapsed>0)voice.exhaustLoad*=pressure
  }
  const meshFront=electric&&gears.length>1?0:split
  const meshSpeed=meshFront*front+(1-meshFront)*rear
  const drag=car.cyl?overrunLoad(car,voice.rev,Math.abs(rival.speed),throttle)*(1-voice.blipLoad):0
  if(voice.blipLoad)output+=.086*Math.max(0,.86*voice.blipLoad-combustion)
  output+=.017*drag*torque
  voice.meshPitch=gearMesh(sim,meshSpeed,voice.motorRatio,gear,voice.rev,false)
  const recovery=gearRecovery(rival)
  const coupling=hasGear&&changing?clutchTorqueFactor(rival.setup?rival:{setup,shift:rival.shift}):torque
  voice.meshLoad=clamp(meshSpeed/20)*(.48+load+drag+recovery)*(.42+.58*coupling)
  voice.meshStation=car.base*(meshFront-.5)
  voice.meshHeight=meshFront*axleHeight(rival.wheels,0)+(1-meshFront)*axleHeight(rival.wheels,2)
  const transmitted=transmittedEngine(voice,clock,delay,output,reset)
  if(reset&&clock===0&&sim.started===false&&!rival.speed){
    voice.sourceStart=voice.arrival
    voice.arrived=true
  }
  voice.gear=gear;voice.lastClock=clock
  if(car.cyl&&(sim.gridHeld||voice.gridRev))return gridRunup(voice,rival,sim,delay,transmitted,idle)
  return transmitted
}

function combustionShare(energy){
  if(energy?.type!=='ERS')return 1
  const share=clamp(energy.engineShare??1)
  return energy.prototype&&!energy.enginePeak?share*(1-clamp(energy.share??0)):share
}

function combustionLoad(sim,load){
  const {energy,car}=sim
  if(energy?.type!=='ERS'||!load)return load
  const rated=car.hp*735.5
  const enginePeak=energy.road?.enginePeak??energy.enginePeak??energy.raceLimit??(rated-energy.peak)
  const rear=energy.road?.shared?1:1-(energy.frontSplit??0)
  const engineShare=energy.frontMotor?1-(energy.share??energy.frontSplit??0):rear*(1-(energy.share??0))
  return clamp(load*engineShare*rated/enginePeak)
}

function variatorRev(shaft,variator,ratio,rpm){
  return shaft*30*variator.finalDrive*ratio/(Math.PI*variator.radius*rpm)
}

function combustionDemand(sim,speed){
  if(sim.reversing)return sim.energy?.road?.electricReverse?0:clamp((12-speed)/2)
  const fraction=speed*3.6/sim.car.limit
  if(!sim.setup.torque)return clamp((1-fraction)*91)
  const {gears,variator}=sim.setup
  const scale=rollingGearScale(sim)
  const rev=variator&&sim.cvtRatio?variatorRev(speed/scale,variator,sim.cvtRatio,sim.car.rpm):fraction/((gears[sim.gear-1]??1)*scale)
  return clamp((1-rev)*115)*clamp((1.005-fraction)*109)
}

function intakePressure(setup,boost){
  const {turbo,densityRatio=1}=setup
  return turbo?boost+(1-boost)*(1-turbo[1])*densityRatio:densityRatio
}

function engineBraking(sim,pedal){
  if(sim.reversing||!sim.car.cyl)return 0
  return engineResistance(sim)*(1-pedal)**2
}

function overrunLoad(car,rev,speed,pedal){
  const drag=car.id===11?.145+.502*rev:.20+.78*rev
  return drag*clamp(speed/6)*(1-pedal)**2
}

function gearMesh(sim,speed,ratio,gear=sim.gear-1,rev=sim.rev,reverse=sim.reversing){
  const {gearbox,gears,gearTeeth,reverseTeeth,reverseRedline}=sim.setup
  if(!sim.car.cyl)return sim.car.finalDrive?axleRotation(sim,speed)*8:speed*15.3/ratio
  if(reverse)return reverseTeeth&&reverseRedline?speed*sim.car.rpm*reverseTeeth/(60*reverseRedline):speed*54.2
  if(gearbox==='cvt')return rev*sim.car.rpm/60*6.8
  const input=speed*3.6/(sim.car.limit*ratio)*sim.car.rpm/60
  const teeth=gearTeeth?.[gear]??Math.round((gearbox==='modern'?10:12)+(gears[gear]??gears[0])*9)
  return input*teeth
}

function driverMesh(sim,speed,ratio,previous){
  const {gear,shift,setup}=sim
  if(!shift||!sim.car.cyl||sim.reversing||previous==null||!setup.gears[previous])return gearMesh(sim,speed,ratio)
  const travel=clamp(1-shift/setup.shiftTime)
  const mesh=travel*travel*(3-2*travel)
  const departing=gearMesh(sim,speed,setup.gears[previous],previous)
  const arriving=gearMesh(sim,speed,setup.gears[gear-1])
  return departing+(arriving-departing)*mesh
}

function throttleLift(audio,throttle,boost,elapsed,reset){
  if(!reset&&!elapsed)return 0
  if(reset||throttle>audio.throttle||elapsed>=.15){
    audio.liftPedal=throttle
    audio.liftLoad=reset?0:audio.driveLoad||0
    audio.liftBoost=boost
    return 0
  }
  const memory=Math.exp(-elapsed/.18)
  audio.liftPedal=Math.max(audio.throttle,throttle+(audio.liftPedal-throttle)*memory)
  audio.liftLoad=Math.max(audio.driveLoad,audio.liftLoad*memory)
  audio.liftBoost=Math.max(audio.lastBoost,boost,audio.liftBoost*memory)
  return throttle<audio.throttle?audio.liftPedal-throttle:0
}

function startDownshift(audio,sim,previousRev,start){
  const {car,gear,setup}=sim
  const shaft=sim.speed+(setup.axleDiff?drivenSpin(sim):0)
  const target=clamp(shaft*3.6/(car.limit*setup.gears[gear-1]*rollingGearScale(sim)))
  audio.blipStrength=clamp((target-previousRev)/.24)
  audio.blipLength=Math.min(setup.shiftTime,.046+.62*setup.shiftTime)
  audio.blip=start+audio.blipLength
}

function blipArea(phase){
  if(phase<=.17)return .5*phase*phase/.17
  const tail=(1-phase)/.83
  return .5-.83*tail**3*(1-.5*tail)
}

function downshiftOpening(audio,clock,elapsed){
  if(!audio.blip||audio.blip<=clock-elapsed)return 0
  const phase=clamp(1-(audio.blip-clock)/audio.blipLength)
  const interval=elapsed/audio.blipLength
  if(!interval){
    const tail=clamp((1-phase)/.83)
    return audio.blipStrength*clamp(phase/.17)*tail*tail*(3-2*tail)
  }
  const previous=clamp(1-(audio.blip-clock+elapsed)/audio.blipLength)
  return audio.blipStrength*(blipArea(phase)-blipArea(previous))/interval
}

function shiftTransmission(setup,shift,remaining,changed,elapsed){
  if(!setup.shiftTime)return 1
  const torque=setup.shiftTorque??.19
  if(changed&&shift>=setup.shiftTime-1e-9)return torque
  if(!elapsed)return shift?torque:1
  const midpoint=.5*Math.min(elapsed,setup.shiftTime)
  const departing=Math.min(elapsed,Math.max(0,remaining-midpoint))
  const arriving=changed?setup.shiftTime-Math.max(0,shift-midpoint):0
  const active=departing+arriving
  return 1-(1-torque)*clamp(active/elapsed)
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

function driveMotorSpeeds(audio,sim,frontSpeed,rearSpeed,rearRatio,shaftSpeed){
  const {road}=sim.energy
  if(road?.shared){
    audio.frontRotation=audio.frontMotion=0
    audio.rearRotation=shaftSpeed*road.reduction/(2*Math.PI*sim.car.wheels[0][2])
    audio.rearMotion=clamp(shaftSpeed/3)*clamp(audio.rearRotation/8)
    return
  }
  motorSpeeds(audio,sim,frontSpeed,rearSpeed,rearRatio)
  if(road?.frontRatio){
    audio.frontRotation=frontSpeed*road.frontRatio/(2*Math.PI*sim.car.wheels[0][2])
    audio.frontMotion=clamp(frontSpeed/3)*clamp(audio.frontRotation/8)
  }else if(road?.disconnect&&road.frontRpm){
    const engaged=Math.abs(sim.speed)*3.6<road.disconnect
    audio.frontRotation=engaged?frontSpeed*3.6/road.disconnect*road.frontRpm/60:0
    audio.frontMotion=clamp(frontSpeed/3)*clamp(audio.frontRotation/8)
  }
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

function discSound(state,wheel,system,speed,diameter,clock){
  const power=wheel.brakeHeat||0
  const elapsed=clock-state.discTime
  const previous=state.discFilm
  const film=state.discFilm=clamp(wheel.rotorFilm||0)
  if(elapsed!==0||previous!==film){
    state.wetness=film
    if(elapsed>0&&elapsed<=contactWindow){
      state.wetness=film>0&&previous-film>.0001?(previous-film)/Math.log(previous/film):(previous+film)*.5
    }
  }
  state.discTime=clock
  state.strength=state.tone=state.heat=state.fade=0
  if(!(power>0))return
  const travel=treadSpeed(wheel,speed)
  if(!(travel>0))return
  const rate=discSpeed(wheel,travel,diameter)
  const heat=clamp(wheel.brakeTemp/system.fade),fade=brakeFade(system,wheel)
  const wetness=state.wetness
  const force=power/Math.max(3,travel)
  const motion=clamp(rate/1.75)
  const cold=clamp((145-wheel.brakeTemp)/90)
  const crawl=cold*clamp(1-rate/2.5)*clamp(force/Math.max(1,wheel.staticLoad))
  state.strength=force*motion*motion*(1-.16*wetness)**2
  state.tone=brakeTone(rate*2,heat,fade,wetness)*(1-.47*crawl)
  state.heat=heat
  state.fade=fade
}

function discSpeed(wheel,travel,diameter){
  return diameter&&wheel.radius>0?travel*diameter/(2000*wheel.radius):travel*.5
}

function hydraulicShare(wheel,release){
  const recovered=Math.abs((wheel.recoveryForce||0)*(wheel.signedSpeed||0))
  if(!recovered)return 1
  const friction=wheel.brakeHeat||0
  return 1-(1-release)*recovered/(recovered+friction)
}

function rollingGain(settings,wheel){
  if(settings.damage===false||!wheel.pressureLoss)return 1
  return Math.sqrt(1+(wheel.pressureDrag??.065)*wheel.pressureLoss**2/.0134)
}

const pressurePowerShare=.58
function pressureTone(speed,loss){
  return (142+108*clamp(speed/84))*Math.sqrt(1-.82*clamp(loss,0,.84))
}

function runoffTexture(track,wheel){
  const paved=abrasiveContact(wheel)
  if(!track.city)return paved
  const urban=(wheel.looseShare||0)*runoffDrag.city/(runoffDrag.blue+runoffDrag.redExtra)
  return clamp(paved+urban)
}

function escapingAir(settings,wheel,speed){
  if(settings.damage===false||!(wheel.leakRate>0)||!(wheel.pressureKPa>0))return 0
  const remaining=Math.max(0,.84*(wheel.charge-(wheel.atmosphereKPa??101.325)/(wheel.gasTemp+273.15))-wheel.lostCharge)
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
  const current=wheel.rimSoundClock===sim.clock&&wheel.rimSoundReset===sim.resetSerial
  const peak=owner.rival?0:Math.max(wheel.rimStrikePeak||0,current?wheel.rimSoundPeak||0:0)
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

function playerKerbEntry(owner,wheel,level,travel,grip,suspension){
  const contact=wheelContact(owner,wheel)
  const entry=kerbEntry(owner,wheel,level,travel,!contact.linked)
  if(!contact.linked)contact.nextKerb=0
  if(suspension)contact.nextKerb=contact.clock+.074
  if(!entry||contact.clock<(contact.nextKerb??0))return 0
  contact.nextKerb=contact.clock+.074
  return entry*grip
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
  if(!linked||elapsed||landed||wheel.airborne)state.groundShare=1
  state.clock=clock;state.serial=serial
  if(!linked)state.flight=state.nextRim=0
  if(wheel.airborne){
    if(linked)state.flight+=elapsed
    return 0
  }
  const flight=state.flight
  state.flight=0
  if(!landed||!(wheel.load>0))return 0
  const duration=airborneDuration(flight,elapsed)
  if(elapsed>0)state.groundShare=clamp(1-(duration-flight)/elapsed)
  return landingPressure(wheel)*Math.sqrt(clamp(duration/.075))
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
  state.scrub=state.squeal=state.locking=state.spinning=state.cornering=0
  if(wheel.airborne||!(wheel.load>0))return
  const hub=Math.abs(wheel.hubSpeed||0),rim=Math.abs(wheel.rimSpeed||0)
  const angle=Math.abs(wheel.slipAngle||0)
  const yawRate=(rival||sim).yawRate??0
  const forward=pace-wheel.offset*yawRate,right=drift+wheel.arm*yawRate
  const sine=Math.sin(wheel.steer??0),cosine=Math.cos(wheel.steer??0)
  const cross=Math.abs(right*cosine-forward*sine)
  const lateral=rival?wheel.forceLat||0:(wheel.forceLat||0)*cosine-(wheel.forceLong||0)*sine
  const capacity=(wheel.capacity??wheel.load)*(sim.setup.lateralGrip??1)
  const reserve=rival?1:clamp(wheel.sideReserve??1,.15,1)
  const stress=clamp(Math.abs(lateral)/Math.max(1,capacity*reserve))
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
  // Let lateral tread scrub precede the narrow squeal. Distinguish the axles
  // only in a turn so wheelspin and straight-line braking retain their pitch.
  state.cornering=bend*(1-state.locking-state.spinning)
  state.scrub=Math.max((rival?.27:.38)*bend,skid)
  state.squeal=Math.max(.12*bend,skid**1.3)
}

function tyrePitch(state,travel,heated){
  return 725+clamp(travel/84)*199-state.scrub*154-112*state.locking+217*state.spinning-51*heated
}

function rubLevel(state,loose,heated){
  return state.scrub*(1+.39*state.locking+.13*heated)*(1-.54*loose)
}

function rubTone(state,travel,tread,film,abrasive,sliding,level){
  if(!level)return 0
  const share=sliding/level
  const speed=tread+share*(Math.max(travel,tread)-tread)
  const dry=880+clamp(speed/84)*335
  const shift=1+(.2*state.spinning-.27*state.locking)*share
  return level*((dry+(1930-dry)*film)*shift+abrasive*297)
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

function spraySpeed(wheel,travel,wet){
  const ground=churnSpeed(wheel,travel,wet.spin)
  return ground+(wet.freeSpeed-ground)*wet.freeShare
}

const tunnelProgress=new Float64Array(17)
function tunnelSteps(state,track,station,travel,elapsed,after){
  const span=station-state.waterStation,before=state.cover
  if(!Number.isFinite(span)||!span||before===after||elapsed<=0||Math.abs(span)>travel*elapsed*1.7+.69)return 0
  const boundary=(before===1)!==(after===1)||(before===0)!==(after===0)
  const count=boundary?Math.min(16,Math.max(2,Math.ceil(Math.abs(span)/.5))):1
  let total=.5
  for(let index=1;index<count;index++){
    const local=shelter(track,state.waterStation+span*index/count)
    tunnelProgress[index]=clamp((local-before)/(after-before))
    total+=tunnelProgress[index]
  }
  tunnelProgress[count]=1
  state.rainWeight=total/count
  return count
}

function sprayDepth(depth){
  return clamp(depth/.16)*Math.sqrt(clamp(depth/2.5))
}

function wetDuration(threshold,count,strict=false){
  for(let index=1;index<=count;index++){
    const previous=tunnelProgress[index-1],progress=tunnelProgress[index]
    if(strict?previous<=threshold&&progress>threshold:previous<threshold&&progress>=threshold){
      return (count-index+(progress-threshold)/(progress-previous))/count
    }
  }
  return 1-threshold
}

function surfaceWater(state,station,elapsed,after,count,crossing,before,drive){
  const depth=state.depth,wetness=state.wetness
  const spray=drive*sprayDepth(depth)
  state.spray=spray
  const change=before==null?0:Math.abs(depth-before)
  const waterEdge=before!=null&&!!before!==!!depth
  const rollingChange=before!=null&&!!state.lastDrive!==!!drive&&(before||depth)
  if(count||crossing||change>.12||waterEdge||rollingChange){
    if(count&&state.influx)state.entryAge=elapsed*wetDuration(1-state.entryAge/elapsed,count)
    const weight=count?state.rainWeight:.5
    const steps=Math.max(count,Math.min(16,Math.ceil(change/.12)),waterEdge?2:1)
    let sum=(state.lastSpray+spray)*.5
    for(let index=1;index<steps;index++){
      const phase=index/steps
      let fraction=phase
      if(count>1){
        const offset=phase*count,base=Math.floor(offset)
        fraction=tunnelProgress[base]+(tunnelProgress[base+1]-tunnelProgress[base])*(offset-base)
      }
      const local=state.lastDrive+(drive-state.lastDrive)*phase
      sum+=local*sprayDepth(before+(depth-before)*fraction)
    }
    state.spray=sum/steps
    state.wetness=state.lastWetness+(wetness-state.lastWetness)*weight
  }
  state.waterStation=station;state.cover=after
  state.lastDrive=drive;state.lastSpray=spray;state.lastWetness=wetness
}

function elapsedTurns(state,wheel,elapsed){
  const previous=state.rotation,current=wheel.spin
  const start=state.rotationRate,end=wheelRotationRate(wheel)
  state.rotation=current
  state.rotationRate=end
  if(!(elapsed>0&&elapsed<=contactWindow))return 0
  if(start*end<0)return elapsed*(start*start+end*end)/(4*Math.PI*(Math.abs(start)+Math.abs(end)))
  if(Number.isFinite(previous)&&Number.isFinite(current))return Math.abs(current-previous)/(2*Math.PI)
  return Number.isFinite(end)?Math.abs(end)*elapsed/(2*Math.PI):0
}

function discHiss(state,wheel,elapsed,rinse,groundShare){
  const previousFilm=state.rotorFilm,previous=state.discWater
  const film=state.rotorFilm=wheel.rotorFilm>.0001?clamp(wheel.rotorFilm):0
  if(!(wheel.brakeTemp>100&&elapsed>0)||!previous&&!rinse&&previousFilm<=film){
    state.discWater=state.landingHiss=0
    return 0
  }
  const drying=clamp((wheel.brakeTemp-60)/100)*3.1
  const wipe=clamp((wheel.brakeHeat||0)/(wheel.staticLoad*12))*14
  const loss=.08+Math.abs(wheel.rollingSpeed||0)*.019+drying+wipe
  const evaporated=Math.max(0,previousFilm-film)*drying/loss
  const exchange=loss+rinse
  const contact=groundShare<1?previous*Math.exp(-elapsed*(1-groundShare)*loss):previous
  const stored=contact+(rinse/exchange-contact)*-Math.expm1(-elapsed*groundShare*exchange)
  const heat=11/14*clamp((wheel.brakeTemp-100)/95)
  if(groundShare<1)state.landingHiss=Math.min(state.residual,heat*clamp(contact+3*evaporated/elapsed))
  state.discWater=stored>.002?stored:0
  return heat*clamp(3*evaporated/elapsed+(contact+stored)*.5)
}

function meanDiscLevel(firstSpray,lastSpray,firstFilm,lastFilm){
  const start=firstSpray-firstFilm,end=lastSpray-lastFilm
  const correction=start*end<0?start*end/Math.abs(end-start):0
  return (Math.max(firstSpray,firstFilm)+Math.max(lastSpray,lastFilm)+correction)*.5
}

function discWaterSound(state,wheel,elapsed,direct,pickup,steps,groundShare=1){
  const linked=elapsed>0&&state.pickup!=null
  const weight=steps?state.rainWeight:.5
  const rinse=linked?groundShare<1?pickup*.5:state.pickup+(pickup-state.pickup)*weight:pickup
  const residual=discHiss(state,wheel,elapsed,rinse,groundShare)
  let level=Math.max(direct,residual)
  if(linked&&groundShare<1){
    const remaining=state.landingHiss
    level=meanDiscLevel(0,direct,remaining,residual)*groundShare+(state.residual+remaining)*.5*(1-groundShare)
  }else if(linked&&steps>1){
    let sum=0,priorContact=state.direct,priorStored=state.residual
    for(let index=1;index<=steps;index++){
      const contact=state.direct+(direct-state.direct)*tunnelProgress[index]
      const stored=state.residual+(residual-state.residual)*index/steps
      sum+=meanDiscLevel(priorContact,contact,priorStored,stored)
      priorContact=contact;priorStored=stored
    }
    level=sum/steps
  }else if(linked)level=meanDiscLevel(state.direct,direct,state.residual,residual)
  state.pickup=pickup;state.direct=direct;state.residual=residual
  state.steam=level
}

function steamPitch(wheel){
  const heat=clamp(((wheel.brakeTemp||0)-100)/475)
  const ventilation=clamp(Math.abs(wheel.rollingSpeed||0)/48)*(1-.3*clamp(wheel.suspensionDamage||0))
  return 3620+1170*heat+680*ventilation
}

function shedFilm(state,rotationLoss,drying,elapsed){
  const decay=rotationLoss+drying
  const remaining=state.film*Math.exp(-decay)
  const released=(state.film-remaining)*rotationLoss/decay
  state.film=remaining
  return .14*Math.sqrt(clamp(released/(elapsed*28)))
}

function waterRotation(phase,start,end,turns,elapsed){
  if(phase>=1)return turns
  if(!turns||phase<=0)return 0
  const first=Math.abs(start),last=Math.abs(end)
  if(start*end<0){
    const split=first/(first+last)
    const rate=first-(first+last)*phase
    return elapsed*(phase<=split?(first+rate)*phase:first*split-rate*(phase-split))/(4*Math.PI)
  }
  if(!first&&!last)return phase*turns
  if(!first||!last){
    const duration=clamp(turns*4*Math.PI/((first+last)*elapsed))
    if(!duration)return 0
    if(first)return turns*(1-clamp(1-phase/duration)**2)
    return turns*clamp(1-(1-phase)/duration)**2
  }
  return turns*phase*(2*first+(last-first)*phase)/(first+last)
}

function treadWaterSound(state,elapsed,before,depth,tread,turns,startRate,steps){
  const capacity=.54*tread
  state.film=Math.min(state.film,tread)
  if(depth>=capacity&&before>=capacity){state.film=tread;return 0}
  if(!depth&&!before)return state.film?shedFilm(state,turns/(1.13*tread),elapsed*2.4,elapsed):0
  const count=steps||Math.min(12,Math.max(1,Math.ceil(Math.abs(depth-before)/.12)))
  let start=0,previous=before,rotation=0,released=0
  for(let index=1;index<=count;index++){
    const progress=steps?tunnelProgress[index]:index/count
    const water=before+(depth-before)*progress
    const end=index/count
    if(previous>capacity&&water<capacity){
      start+=(end-start)*(previous-capacity)/(previous-water)
      rotation=waterRotation(start,startRate,state.rotationRate,turns,elapsed)
      state.film=tread
    }
    const cumulative=waterRotation(end,startRate,state.rotationRate,turns,elapsed)
    const rotationLoss=Math.max(0,cumulative-rotation)/(1.13*tread)
    const decay=rotationLoss+elapsed*2.4*(end-start)
    const remaining=Math.min(tread,Math.max(water/.54,state.film*Math.exp(-decay)))
    if(rotationLoss)released+=Math.max(0,state.film-remaining)*rotationLoss/decay
    state.film=remaining
    start=end;previous=water;rotation=cumulative
  }
  return .14*Math.sqrt(clamp(released/(elapsed*28)))
}

function wetWheel(state,wheel,travel,load,spin,loose,clock,reset,track,wearEnabled){
  if(!track.city)loose=wheel.looseShare??loose
  const elapsed=clock-state.clock,serial=wheel.landingSerial??0
  const station=wheel.waterStation
  const grounded=!!load&&!wheel.airborne
  const jumpedStation=(!elapsed||load&&state.grounded)&&Number.isFinite(station)&&Number.isFinite(state.station)&&
    Math.abs(station-state.station)>Math.max(travel,state.travel)*elapsed*1.7+.69
  const linked=!reset&&!jumpedStation&&state.wheel===wheel&&elapsed>=0&&elapsed<=contactWindow&&serial>=state.landingSerial
  if(linked&&elapsed===0){
    state.influx=state.landing=state.entryAge=0
    return
  }
  state.station=station;state.travel=travel
  const tunnel=track.id==='MC'&&Number.isFinite(station)
  const cover=tunnel?shelter(track,station):0
  const exposure=(1-cover)/(1-.9*cover)
  const depth=grounded&&loose<1?wheel.water*exposure:0
  if(!linked){
    state.wheel=wheel
    state.grounded=false;state.flight=0;state.departed=false;state.pool=depth>=poolDepth
    state.film=state.discWater=state.rotorFilm=0
  }
  const landed=linked&&serial>state.landingSerial
  const resumedFlight=landed&&(state.grounded||state.departed)
  const before=state.grounded&&!landed?state.depth:undefined
  state.depth=depth
  state.entryAge=0
  if(!state.grounded||state.landingSerial!==serial)state.waterStation=undefined
  state.landingSerial=serial
  state.clock=clock
  state.spray=state.spin=state.influx=state.landing=0
  state.freeShare=state.freeSpeed=0
  state.wetness=0
  const previousSpin=state.rotation,startRate=state.rotationRate
  const turns=elapsedTurns(state,wheel,linked?elapsed:0)
  const hub=Math.abs(wheel.hubSpeed||0),rim=Math.abs(wheel.rimSpeed||0)
  if(grounded)state.spin=clamp((rim-(wheel.rimSpeed*wheel.hubSpeed<0?0:hub)-1.4)/10)
  const steps=grounded&&tunnel?tunnelSteps(state,track,station,travel,elapsed,cover):0
  if(!grounded){
    state.pickup=state.direct=0
    discWaterSound(state,wheel,linked?elapsed:0,0,0,0)
    state.pool=false
    state.waterStation=undefined
    state.departed=!!wheel.airborne&&(state.grounded||state.departed)
    state.flight=state.departed?state.flight+elapsed:0
    state.grounded=false
    if(state.flight&&state.film&&elapsed>0){
      state.spray=shedFilm(state,turns*1.55,elapsed*6,elapsed)
      if(state.film<.015||state.flight>.32)state.film=0
      state.spin=clamp(turns/(elapsed*28))
      state.freeSpeed=turns*2*Math.PI*(wheel.radius??wheel.rollingRadius??.33)/elapsed
      state.freeShare=1
    }else if(!state.departed)state.film=0
    return
  }
  state.grounded=true
  const flight=resumedFlight?airborneDuration(state.flight,elapsed):0
  const freeTime=resumedFlight?flight-state.flight:0
  const groundShare=freeTime>0?clamp(1-freeTime/elapsed):1
  let airborneSpray=0
  if(state.film&&freeTime>0){
    const rate=state.rotationRate||0
    const rotation=state.flight&&Number.isFinite(previousSpin)&&Number.isFinite(wheel.spin)
      ?previousSpin-wheel.spin-rate*(elapsed-freeTime):rate*freeTime
    const released=shedFilm(state,Math.abs(rotation)*1.55/(2*Math.PI),freeTime*6,freeTime)
    airborneSpray=released*Math.sqrt(1-groundShare)
    state.freeSpeed=Math.abs(rotation)*(wheel.radius??wheel.rollingRadius??.33)/freeTime
    if(state.film<.015||flight>.32)state.film=0
  }
  state.departed=false;state.flight=0
  state.wetness=loose
  if(depth<=poolExitDepth)state.pool=false
  if(depth>=poolDepth&&!state.pool){
    state.pool=true
    if(elapsed>0&&travel>6&&before<poolDepth){
      state.influx=waterFlux(wheel,travel,load)*exposure*clamp((travel-6)/3)
      state.entryAge=elapsed*(depth-poolDepth)/(depth-before)
    }
  }
  if(flight&&depth>.13){
    state.landing=landingPressure(wheel)*clamp(flight/.075)*clamp((depth-.13)/.82)
    if(state.landing)state.entryAge=elapsed-freeTime
  }
  const rolling=clamp((travel-2)/20),sliding=clamp((travel-1.9)/6)
  const rollingShare=clamp(rim/Math.max(travel,1.9))
  const sprayMotion=Math.max(rolling,(1-rollingShare)*sliding,state.spin*.32)
  const width=clamp((wheel.treadWidth??.27)/.27,.65,1.54),contact=Math.min(load,1.2)
  const steam=depth?brakeSteam(wheel,clock)*exposure:0
  let direct=0,pickup=0,rinseShare=groundShare
  if(steam){
    const flux=Math.max(waterFlux(wheel,travel,load),state.spin*waterFlux(wheel,rim,load))*exposure
    const hotSpin=spin*clamp((rim-hub*1.091)/Math.max(1,hub*.14))
    const motion=Math.max(rolling,wheelLock(wheel)*sliding,hotSpin*.32)
    const displaced=clamp(Math.sqrt(depth/.52*width)+wheel.hydro,0,1.65)*clamp(depth/.16)
    direct=steam*contact*Math.max(.65*motion,sprayMotion*displaced)
    pickup=steam*clamp(flux/3)*6
    if(direct&&!state.direct&&before<=.45&&depth>.45)rinseShare=wetDuration((.45-before)/(depth-before),steps,true)
  }
  discWaterSound(state,wheel,linked?elapsed:0,direct,pickup,steps,rinseShare)
  const wearGap=((wheel.innerWear??wheel.wear??0)-(wheel.outerWear??wheel.wear??0))*.5
  const wear=wearEnabled===false?0:clamp((wheel.wear||0)+wearGap*(wheel.shoulderBias||0))
  const tread=1-.68*wear
  let shed=airborneSpray
  if(elapsed>0&&before!=null){
    shed=treadWaterSound(state,elapsed,before,depth,tread,turns,startRate,steps)
  }else if(resumedFlight&&state.film&&elapsed>freeTime){
    const contactTime=elapsed-freeTime,rate=state.rotationRate||0
    const remaining=treadWaterSound(state,contactTime,depth,depth,tread,Math.abs(rate)*contactTime/(2*Math.PI),rate,0)
    shed=Math.hypot(airborneSpray,remaining*Math.sqrt(groundShare))
  }
  state.film=Math.min(tread,Math.max(state.film,depth/.54))
  if(state.film<.002/.54)state.film=0
  if(loose<1){
    const retained=Math.max(tunnel?depth:retainedWater(wheel,clock),state.film*.54)
    const film=depth+(retained-depth)*(1-loose)*rollingShare
    state.wetness=loose+(1-loose)*clamp(film/.16)
  }
  const paver=wheel.paverShare||0,curb=wheel.curbShare||0
  const crossing=before!=null&&(state.loose!==loose||state.paver!==paver||state.curb!==curb)
  state.loose=loose;state.paver=paver;state.curb=curb
  const drive=contact*sprayMotion*Math.sqrt(width)*(1+(wheel.hydro||0))
  surfaceWater(state,station,elapsed,cover,steps,crossing,before,drive)
  if(groundShare<1)state.spray*=Math.sqrt(groundShare)
  if(shed)state.spray=Math.hypot(state.spray,shed)
  if(airborneSpray&&state.spray)state.freeShare=clamp((airborneSpray/state.spray)**2)
}

function wheelStationRate(wheel,cosine,sine,stationRate,headingRate){
  return stationRate-headingRate*(wheel.arm*sine+wheel.offset*cosine)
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

function wheelCoastLoad(wheel){
  if(wheel.airborne||wheel.handLocked||wheel.load<=0)return 0
  const support=wheel.staticLoad>0?clamp(wheel.load/wheel.staticLoad):1
  return support*(1-wheelLock(wheel))
}

function axleCoastLoad(sim,first){
  const left=sim.wheels[first],right=sim.wheels[first+1]
  const port=wheelCoastLoad(left),starboard=wheelCoastLoad(right)
  if(port===starboard)return port
  const share=driveSplit(sim.setup,left,right,true)
  return port*share+starboard*(1-share)
}

function gravelCoverage(path,road,station,side,wheel,sine,cosine,loose){
  if(!loose)return 0
  if(wheel.gravelShare!=null)return clamp(wheel.gravelShare,0,loose)
  return gravelContact(path,road,station,side,wheel,sine,cosine)?loose:0
}

function gravelStrikes(owner,wheel,gravel,loose,churn,elapsed,wet){
  const state=wheelContact(owner,wheel)
  const travelTurns=elapsedTurns(state,wheel,state.linked?elapsed:0)
  if(!state.linked)state.carry=0
  if(!elapsed||!state.linked||wheel.airborne||!(wheel.load>0))return 0
  if(!gravel&&!state.carry)return 0
  const turns=state.groundShare<1?Math.abs(wheelRotationRate(wheel))*elapsed*state.groundShare/(2*Math.PI):travelTurns
  const contact=groundLoad(wheel)
  if(loose&&turns){
    const pickup=-Math.expm1(-turns*loose*contact)
    state.carry+=pickup*(clamp(gravel/(loose*contact))-state.carry)
  }
  const washing=wet?clamp((wheel.water||0)/.55):0
  const release=-Math.expm1(-turns*(1-loose)*(1+.65*(wheel.slip||0)+.55*washing)*1.12)
  const shed=state.carry*release
  state.carry-=shed
  if(state.carry<.001)state.carry=0
  const direct=gravel*clamp((churn-5)/8)*Math.min(6,churn*.11)*elapsed*state.groundShare
  return (direct+2.5*shed*clamp((churn-3)/10))*(wet?.55:1)
}

function averagedRipple(phase,halfSweep){
  return Math.abs(halfSweep)<.0001?Math.sin(phase):Math.sin(phase-halfSweep)*Math.sin(halfSweep)/halfSweep
}

function gravelRipple(state,sim,wheel,sine,cosine,elapsed,stationRate,headingRate){
  if(!elapsed&&state.rippleClock===sim.clock)return state.ripple
  const along=wheel.arm*cosine-wheel.offset*sine
  const right=wheel.arm*sine+wheel.offset*cosine
  const position=sim.progress+along
  const curve=sim.road.curve||0
  const across=sim.side+right-.5*curve*along*along
  const lateral=sim.speed*sine+sim.lat*cosine+along*headingRate*(1+curve*right)
  const wave=Math.PI/.69
  const footprint=Math.max(.01,wheel.contactLength??.15)*wave
  const sweep=(stationRate*wave+lateral*1.75)*elapsed
  const stones=averagedRipple(position*2*wave+across*3.5,sweep)*Math.sin(footprint)/footprint
  const patch=Math.PI/sim.path.step
  state.rippleClock=sim.clock
  state.ripple=.54+.087*averagedRipple(position*2*patch,stationRate*elapsed*patch)+.074*stones
  return state.ripple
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

function alignOpponentSources(sources,rivals){
  for(let index=0;index<rivals.length&&index<sources.length;index++){
    const rival=rivals[index]
    if(sources[index]?.rival===rival)continue
    const previous=sources.findIndex(source=>source?.rival===rival)
    const source=previous<0?null:sources.splice(previous,1)[0]
    sources.splice(index,0,source)
  }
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

function cabinClarity(sim,listener,axes,range){
  if(!listener.cabin)return 1
  const {deltaX,deltaY,deltaZ}=axes
  const forward=(deltaX*listener.forwardX+deltaY*listener.forwardY+deltaZ*listener.forwardZ)/range
  const down=-(deltaX*listener.upX+deltaY*listener.upY+deltaZ*listener.upZ)/range
  const below=clamp((down-.12)/.46)
  if(sim.openTop||sim.car.type==='F')return 1-.23*below
  const rear=clamp((-forward-.21)/.64),front=clamp((forward-.31)/.56)
  return (1-.36*below)*(1-.24*rear-.11*front)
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

const exhaustLayout={
  0:{along:-2.38,height:.554},3:{along:-1.749,height:.524},5:{along:-1.682,height:.534},
  6:{along:-2.518,height:.342},7:{along:-2.51,height:.333},8:{along:-2.417,height:.379},
  9:{along:-2.497,height:.499},10:{along:-2.282,height:.336},11:{along:-2.175,height:.378},
  12:{along:-1.986,height:.266},13:{along:-2.028,height:.539},14:{along:-2.085,height:.318},15:{along:-2.269,height:.428},
  16:{along:-.609,height:.171,side:.982},17:{along:-.677,height:.177,side:.994},
  18:{along:-2.241,height:.406},19:{along:-2.196,height:.541},20:{along:-.594,height:.173,side:.998},
  21:{along:-2.296,height:.416},22:{along:-.643,height:.175,side:1.004},23:{along:-2.238,height:.664},
  24:{along:-2.329,height:.316},25:{along:-2.358,height:.71},26:{along:-2.394,height:.604},27:{along:-2.365,height:.251},
  28:{along:-2.204,height:.238},29:{along:-1.078,height:1.041},30:{along:-2.296,height:.663},
  31:{along:-2.051,height:.264},33:{along:-2.315,height:.19},34:{along:-2.218,height:.249},35:{along:-2.408,height:.686},
  36:{along:-2.324,height:.238},37:{along:-2.153,height:.216},38:{along:-2.205,height:.269},
  39:{along:-1.95,height:.189,offset:.336},40:{along:-2.101,height:.224,offset:.028},
  41:{along:-2.164,height:.224,offset:-.476},42:{along:-2.079,height:.224,offset:-.502},43:{along:-1.915,height:.224,offset:-.478},
  44:{along:-2.359,height:.259},45:{along:-2.473,height:.291},46:{along:-2.391,height:.269},
  52:{along:-2.486,height:.364},53:{along:-2.457,height:.35},54:{along:-2.43,height:.384},
  55:{along:-2.29,height:.242},56:{along:-2.071,height:.232},57:{along:-1.902,height:.225},
  58:{along:-1.982,height:.235,offset:-.472},59:{along:-2.235,height:.242,offset:.546},
  60:{along:-2.315,height:.19},61:{along:-2.315,height:.19}
}

function tailStation(sim){
  return exhaustLayout[sim.car.id]?.along??(sim.setup.gearbox==='modern'?-2.389:-sim.car.length*.485)
}

function tailHeight(sim){
  return exhaustLayout[sim.car.id]?.height??(sim.setup.gearbox==='modern'?.47:sim.car.height*.26)
}

const exhaustSpread={
  0:.116,3:.32,5:.176,6:.172,7:.276,8:.306,9:.235,10:.2,11:.327,12:.37,13:.084,14:.292,
  15:.102,18:.102,19:.459,21:.439,23:.078,25:.096,27:.435,28:.663,30:.058,31:.17,33:.069,
  29:.406,35:.141,36:.655,37:.551,38:.548,39:.05,44:.456,45:.539,46:.508,52:.566,53:.1,54:.601,56:.512,57:.065,
  60:.069,61:.069
}

const roofIntake={
  1:[-.205,.857],2:[-.205,.855],4:[-.205,.863],
  23:[-.203,1.032],24:[.123,1.217],25:[.128,1.167],26:[.058,1.179],31:[.129,1.114]
}

const prototypeIntake=[.165,.159,.157,.197,.144]

function intakePosition(sim,point){
  const {car}=sim,{id,base,height,type}=car
  const scoop=roofIntake[id]
  const rear=id===15||id===33||id===60||id===61
  const mid='FPCH'.includes(type)||id===18||id===19||id===21||id===34||id===38
  point.along=scoop?.[0]??prototypeIntake[id-6]??base*(rear?-.53:mid?-.34:.38)
  point.height=scoop?.[1]??(id>=6&&id<=10?height-.037:height*.48)
  return point
}

function positionExhaust(audio,sim){
  const {seat,engine}=audio
  if(!sim.car.cyl)return
  const inlet=intakePosition(sim,seat.inlet??={})
  if(!engine[0].balance)return
  const layout=exhaustLayout[sim.car.id]
  const spread=layout?.side??exhaustSpread[sim.car.id]??0
  const along=tailStation(sim),height=tailHeight(sim),offset=layout?.offset??0
  const left=seat.mounted?interiorPan(seat,along,offset-spread,height):-.48
  const right=seat.mounted?interiorPan(seat,along,offset+spread,height):.48
  audio.set(engine[0].balance,left,.022)
  audio.set(engine[1].balance,right,.022)
  audio.set(engine[2].balance,(left+right)*.5,.022)
  if(audio.intake.balance)audio.set(audio.intake.balance,seat.mounted?interiorPan(seat,inlet.along,0,inlet.height):-.18,.022)
}

function bodyMount(rival,mount,station,offset,height){
  const pitch=rival.pitch??0,roll=rival.roll??0
  const sine=Math.sin(pitch),cosine=Math.cos(pitch),upright=height*Math.cos(roll)+offset*Math.sin(roll)
  mount.along=station*cosine-upright*sine
  mount.across=offset*Math.cos(roll)-height*Math.sin(roll)
  mount.lift=station*sine+upright*cosine+(rival.heave??0)
  return mount
}

function exhaustMount(sim,rival,mount,side=0){
  const layout=exhaustLayout[sim.car.id]
  const offset=layout?.offset??side*(layout?.side??0)
  return bodyMount(rival,mount,tailStation(sim),offset,tailHeight(sim))
}

function movingMount(voice,listener,axes,east,height,south,mount,channel,audible=true){
  const along=transmittedRoad(voice,channel,mount.along)
  const across=transmittedRoad(voice,channel+1,mount.across)
  const lift=transmittedRoad(voice,channel+2,mount.lift)
  if(!audible)return 0
  const elapsed=voice.history[voice.newer]-voice.history[voice.older]
  const range=sourcePosition(listener,axes,east,height,south,along,across,lift)
  const older=voice.older/3*roadChannels+channel,newer=voice.newer/3*roadChannels+channel
  const history=voice.roadHistory,rate=elapsed>0&&elapsed<=contactWindow?1/elapsed:0
  const advance=(history[newer]-history[older])*rate
  const drift=(history[newer+1]-history[older+1])*rate
  const rise=(history[newer+2]-history[older+2])*rate
  sourcePitch(listener,axes,axes.deltaX/range,axes.deltaY/range,axes.deltaZ/range,along,across,lift,rise,listener,advance,drift)
  return range
}

function movingExhaust(sim,voice,listener,axes,east,height,south,side=0){
  const mount=exhaustMount(sim,voice.rival,voice.exhaustMount??={},side)
  const channel=side===1?farExhaustChannels:exhaustChannels
  const range=movingMount(voice,listener,axes,east,height,south,mount,channel)
  const pitch=transmittedRoad(voice,exhaustPoseChannels,voice.rival.pitch??0)
  const roll=transmittedRoad(voice,exhaustPoseChannels+1,voice.rival.roll??0)
  listener.sourceAngle=exhaustDirection(sim,side,pitch,roll,listener.sourceAngle,axes,axes.deltaX/range,axes.deltaY/range,axes.deltaZ/range)
  return range
}

function exhaustDirection(sim,side,pitch,roll,axial,axes,rayX,rayY,rayZ){
  axes.bodyShadow=0
  const vertical=rayX*axes.upX+rayY*axes.upY+rayZ*axes.upZ
  const cosine=Math.cos(pitch),sine=Math.sin(pitch)
  const forward=axial*cosine+vertical*sine
  if(!side&&sim.car.id!==29&&sim.setup.gearbox!=='modern')return forward
  const radial=rayX*axes.rightX+rayY*axes.rightY+rayZ*axes.rightZ
  const level=vertical*cosine-axial*sine
  if(side){
    const across=radial*Math.cos(roll)+level*Math.sin(roll)
    const inward=side*across
    if(inward>0){
      const layout=exhaustLayout[sim.car.id]
      const half=sim.car.width*.44
      const up=level*Math.cos(roll)-radial*Math.sin(roll)
      const edge=sim.car.length*.43+Math.sign(forward)*layout.along
      const clearance=up>0?layout.height-.09:sim.car.height*.62-layout.height
      const through=Math.min((layout.side+half)/inward,edge/Math.max(.001,Math.abs(forward)),clearance/Math.max(.001,Math.abs(up)))
      const inside=Math.max(0,through-(layout.side-half)/inward)
      axes.bodyShadow=clamp(inside*inward/(half*2))
    }
    return (.105*forward-side*across)/Math.hypot(1,.105)
  }
  const up=level*Math.cos(roll)-radial*Math.sin(roll)
  return sim.car.id===29?(.036*forward-.105*up)/.111:(forward-.185*up)/Math.hypot(1,.185)
}

function turboStation(car){
  const behind='FPH'.includes(car.type)||car.id===18
  return car.base*(behind?-.34:.38)
}

function turboMount(car,voice){
  return bodyMount(voice.rival,voice.turboMount??={},turboStation(car),0,car.height*.43)
}

function emittedMount(voice,mount,channel,age){
  const {history,roadHistory,samples,cursor}=voice
  mount.advance=mount.drift=mount.rise=0
  mount.pitch=voice.rival.pitch??0
  mount.roll=voice.rival.roll??0
  if(!roadHistory||!(samples>1))return mount
  const emitted=history[cursor]-age
  let next=cursor
  for(let index=1;index<samples;index++){
    const previous=next===0?history.length-3:next-3
    const span=history[next]-history[previous]
    if(!(span>0&&span<=contactWindow))break
    const base=previous/3*roadChannels+channel
    const pose=previous/3*roadChannels+exhaustPoseChannels
    const pitch=roadHistory[pose],roll=roadHistory[pose+1]
    const along=roadHistory[base],across=roadHistory[base+1],lift=roadHistory[base+2]
    if(history[previous]<=emitted){
      const elapsed=emitted-history[previous]
      mount.advance=(mount.along-along)/span
      mount.drift=(mount.across-across)/span
      mount.rise=(mount.lift-lift)/span
      mount.along=along+elapsed*mount.advance
      mount.across=across+elapsed*mount.drift
      mount.lift=lift+elapsed*mount.rise
      mount.pitch=pitch+(mount.pitch-pitch)*elapsed/span
      mount.roll=roll+(mount.roll-roll)*elapsed/span
      break
    }
    mount.along=along;mount.across=across;mount.lift=lift
    mount.pitch=pitch;mount.roll=roll
    next=previous
  }
  return mount
}

function blowerPitch(rpm){
  return rpm/60*2.5*4
}

function turboPitch(setup,spool){
  const work=setup.compressionWork??1
  return 650+2850*spool*Math.sqrt(Math.max(0,work))
}

function turboLevel(spool,pressure){
  return spool*(.009*pressure+.018*clamp(spool-pressure))
}

function blowerLevel(rev,load){
  return clamp((rev-.12)/.88)*(.002+.026*clamp(load))
}

function rotaryRunner(rpm){
  const travel=clamp((rpm-4500)/4000)
  const length=.49-.24*travel*travel*(3-2*travel)
  return 3*343/(4*length)
}

function axlePosition(car,wheel){
  return (wheel.front?.5:-.5)*car.base
}

function hubAnchor(car,wheel,width){
  return {forward:axlePosition(car,wheel),right:wheel.offset,height:hubHeight(wheel),flank:wheel.side*width}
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

function worldAnchor(listener,axes,distance,cabinGain=.63,limit=95,fade=40){
  const scale=(1+(distance/8)**1.67)/Math.max(.0001,clamp((limit-distance)/fade))
  return {world:true,scale,limit,fade,cabin:listener.cabin,cabinGain,
    east:listener.worldX+axes.deltaX,height:listener.worldY+axes.deltaY,south:listener.worldZ+axes.deltaZ}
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

function wheelImpact(sim,voice,listener,axes,east,height,south,along,across,lift,rise=0,age=0,advance=0,drift=0){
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
  sourcePitch(listener,axes,listener.rayX,listener.rayY,listener.rayZ,along,across,lift,rise,listener.receiver,advance,drift)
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
let silentFrames=new WeakMap()
let backgroundSerial=0
let queuedFrame,queuePausedAt

// Differentiate the physical wing position on the emission clock. The sign
// selects the airbrake actuator when both mechanisms are moving together.
function wingMotion(owner,trim,brake,clock,reset){
  const elapsed=clock-owner.aeroClock
  // Rendering and propagation can resample the same physics instant. Keep
  // the prior envelope until a new sample establishes the movement rate.
  if(!reset&&elapsed===0&&trim===owner.aeroTrim&&brake===owner.aeroBrake)return null
  const flap=Math.abs(trim-owner.aeroTrim),airbrake=Math.abs(brake-owner.aeroBrake)
  owner.aeroTrim=trim;owner.aeroBrake=brake;owner.aeroClock=clock
  if(reset||!(elapsed>0&&elapsed<=contactWindow))return 0
  const movement=(flap+airbrake*.72)/elapsed
  if(!(movement>.12))return 0
  return (airbrake>flap?-1:1)*clamp(movement/8)
}

const cautionChimes={
  yellow:[660],doubleYellow:[740,580],nextSlow:[720,480],overspeed:[935,935],wrongWay:[425,625,425]
}

// Use the same measured zone and speed as the cockpit. A yellow flag can
// replace the displayed zone label while the actual 80 km/h limit remains.
function cautionSignal(sim){
  if(!sim.started||sim.finished||sim.gridHeld)return ''
  const signal=sim.settings.race?liveSlowSignal(sim,sim.trackSignal):''
  if(sim.settings.race&&Math.abs(sim.speed)*3.6>80&&measuredSlowSector(sim))return 'overspeed'
  if(signal==='doubleYellow')return signal
  if(sim.wrongWay?.active)return 'wrongWay'
  return signal==='yellow'||signal==='nextSlow'?signal:''
}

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
  if(level<=.0001||age>=duration)return 0
  const progress=clamp((age-attack)/Math.max(.003,duration-attack))
  return level*(.0001/level)**progress*(rival?1:3)*(event.attenuation??1)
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
    if(owner.rightExhaust?.ignition){
      tones.rightIgnition={...owner.rightExhaust.ignition}
      advanceCycle(tones.rightIgnition,now)
    }
    if(Array.isArray(owner.engine)){
      tones.exhaust=owner.engine.map(layer=>layer.cutoff.value)
      tones.intake=owner.intake.cutoff.value
    }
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

function pausedSource(voice,now,pending){
  if(!voice)return null
  const {rival,resetSerial,positionTime,station,side,velocity,lateral,lastClock,gear,shiftFrom,shiftEnd,rev,
    aeroTrim,aeroBrake,aeroClock,
    history,roadHistory,cursor,samples,sourceStart,arrival,heardGear,gearClock,wheelHistory,pitchRate,rollRate,rateClock,contactWheels,wetWheels,
    nextKerb}=voice
  if(!voice.engine||!Number.isFinite(lastClock)){
    const queued=voice.bursts?.size||pending?.some(event=>event.rival===rival||event.partner===rival)
    return queued?{rival,resetSerial,positionTime,station,side,velocity,lateral,contactWheels}:null
  }
  return {rival,resetSerial,positionTime,station,side,velocity,lateral,lastClock,gear,shiftFrom,shiftEnd,rev,
    aeroTrim,aeroBrake,aeroClock,gridRev:voice.gridRev,gridLevel:voice.gridLevel,
    torque:voice.torque,blip:voice.blip,blipStrength:voice.blipStrength,blipLength:voice.blipLength,blipLoad:voice.blipLoad,
    history,roadHistory,cursor,samples,sourceStart,arrival,heardGear,gearClock,wheelHistory,pitchRate,rollRate,rateClock,contactWheels,wetWheels,
    nextKerb,audibleUntil:voice.audibleUntil,gearStart:voice.gearStart,opening:voice.opening,exhaustLoad:voice.exhaustLoad,nextPop:voice.nextPop,pops:voice.pops,charger:voice.charger,
    tones:pausedTones(voice,lastClock,now),...pausedDamage(voice)}
}

function resumableSource(source,rival,clock,car,from=source?.lastClock){
  return source&&clock>=from&&clock-from<=contactWindow&&!rivalMoved(source,rival,clock,car)&&
    sameContactWheels(source.contactWheels,rival.wheels)
}

function sameContactWheels(contacts,wheels){
  if(!contacts)return true
  for(const wheel of wheels){
    const previous=contacts[wheel.corner]
    if(previous&&(previous.wheel!==wheel||(wheel.landingSerial??0)<previous.serial))return false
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

function clearQueuedFrame(){
  queuedFrame=null
  queuePausedAt=undefined
  if(audio)audio.pauseTail=null
}

function discardEvents(frame){
  clearQueuedFrame()
  frame.backgroundSerial=-1
  frame.pending=null
  frame.blade=null
  if(frame.damage)frame.damage.savedScrape=null
  for(const side of frame.roadSides??[])side.stones=0
  if(frame.drivetrain){frame.drivetrain.pops=null;frame.drivetrain.engagement=null}
  for(const source of frame.sources??[])if(source){source.pops=null;source.heardGear=null;source.savedScrape=null}
}

function canResumeEvents(frame){
  if(frame.backgroundSerial===backgroundSerial&&(frame.eventsUntil==null||performance.now()<=frame.eventsUntil))return true
  if(frame.pending)discardEvents(frame)
  return false
}

function resumeQueuedEvents(frame){
  const pausedAt=queuePausedAt
  queuePausedAt=undefined
  if(frame?.eventsUntil==null||!frame.pending||frame.backgroundSerial!==backgroundSerial)return
  if(frame.eventsUntil<pausedAt){discardEvents(frame);return}
  const duration=performance.now()-pausedAt
  frame.eventsUntil+=duration
  for(const event of frame.pending)if(event.eventsUntil!=null)event.eventsUntil+=duration
}

function limitBurst(event,deadline){
  if(deadline!=null)event.eventsUntil=Math.min(event.eventsUntil??Infinity,deadline)
}

function queueSilentBurst(frame,event){
  limitBurst(event,frame.eventsUntil)
  if(event.eventsUntil!=null&&performance.now()>event.eventsUntil)return
  event.seat??=frame.seat
  frame.pending.push(event)
}

function rememberSilentFrame(sim,audio,fade=0,now=audio?.context.currentTime,reason){
  if(!silentFrames.has(sim))return
  if(sim.finished){
    queuedFrame=null
    silentFrames.delete(sim)
    return
  }
  let frame=silentFrames.get(sim)
  if(!resumableFrame(frame,sim)){
    const expired=!!frame&&!audio&&frame.serial===sim.resetSerial
    queuedFrame=null
    frame={car:sim.car,path:sim.path,backgroundSerial,muted:expired}
    silentFrames.set(sim,frame)
  }
  if(!audio&&!frame.muted&&reason!=='fade')frame.eventsUntil??=performance.now()+contactWindow*1000
  if(!audio&&frame.clock!=null){
    if(canResumeEvents(frame)&&frame.pending?.length){
      const time=performance.now()
      let retained=0
      for(const event of frame.pending){
        if(!currentBurst(event,time)||event.arrival+event.duration<=sim.clock+.006)continue
        frame.pending[retained++]=event
      }
      frame.pending.length=retained
    }
    return
  }
  if(audio){
    frame.muted=false
    frame.backgroundSerial=backgroundSerial
    const recovering=audio.eventDeadline!=null&&now<=audio.eventStart
    frame.eventsUntil=recovering?audio.eventDeadline:reason==='interrupted'?performance.now()+contactWindow*1000:undefined
    const {opponents,listenerFrame:listener,gear,shiftFrom,blip,blipLength,blipStrength,nextPop}=audio
    const axis=audio.listenerAxis
    frame.east=axis&&listener?axis.worldX-listener.deltaX:sim.x
    frame.south=axis&&listener?axis.worldZ-listener.deltaZ:sim.z
    frame.travel=Math.hypot(sim.speed,sim.lat)
    const {reverse,driveLoad,rearLoad,previousRev,throttle,lastBoost,engagement,fuelCut,coastLoad}=audio
    frame.drivetrain={gear,shiftFrom,blip,blipLength,blipStrength,nextPop,reverse,driveLoad,rearLoad,previousRev,throttle,lastBoost,engagement,fuelCut,coastLoad,
      clock:audio.clock,shiftLeft:audio.shiftLeft,shiftTorque:audio.shiftTorque,blipLoad:audio.blipLoad,steadyLoad:audio.steadyLoad,
      liftPedal:audio.liftPedal,liftLoad:audio.liftLoad,liftBoost:audio.liftBoost,
      tones:pausedTones(audio,audio.clock,now),pops:audio.pops}
    frame.contactWheels=audio.body.contactWheels
    frame.damage=pausedDamage(audio.body)
    frame.roadSides=audio.sides.map(({stones=0,frontRattle,rearRattle})=>({stones,frontRattle,rearRattle}))
    frame.wetSides=sim.settings.wet?audio.sides.map(({frontWet,rearWet})=>({frontWet,rearWet})):null
    frame.blade=sim.settings.wet&&audio.wiperPhase!=null?{wiperPhase:audio.wiperPhase,wiperTime:audio.wiperTime}:null
    const {offset,advance,height}=audio.seat
    frame.seat={offset,advance,height,camera:audio.camera,cameraSerial:audio.cameraSerial}
    const background=reason==='background'||globalThis.document?.hidden||globalThis.document?.hasFocus?.()===false
    const discard=background||recovering&&performance.now()>frame.eventsUntil
    if(discard)frame.pending=null
    else{
      frame.pending=[]
      if(globalThis.WeakRef)queuedFrame=new WeakRef(frame)
    }
    const start=Number.isFinite(audio.eventStart)?audio.eventStart:now
    const eventTime=Math.max(now,start)
    if(frame.pending)for(const release of audio.bursts.values()){
      const playing=release.start<now&&now>=eventTime
      if(!release.event||release.event.transient||!currentBurst(release.event)||release.start+release.event.duration<=eventTime+.006)continue
      const event={...release.event,arrival:audio.clock+release.start-eventTime}
      if(playing||reason==='pause'&&!recovering)event.eventsUntil=undefined
      if(event.anchor&&playing){
        if(release.balance)event.resumePan=release.balance.value
        if(release.volume)event.resumeVolume=release.volume.value
      }
      if(playing&&fade){
        const tail=audio.pauseTail??={start:now,fade,events:[]}
        tail.events.push(event)
      }
      queueSilentBurst(frame,event)
    }
    if(frame.pending)for(const events of [audio.deferredSounds,audio.interruptedBursts,audio.openingBursts]){
      if(!events)continue
      for(const event of events){
        if(event.scheduledAt!=null){
          event.arrival=audio.clock+event.scheduledAt-eventTime
          event.scheduledAt=undefined
        }else if(audio.openingBursts)event.arrival-=eventTime-start
        if(!currentBurst(event)||event.arrival+event.duration<=audio.clock+.006)continue
        event.ownerVoice=event.partnerVoice=undefined
        queueSilentBurst(frame,event)
      }
    }
    frame.sources=opponents.map(voice=>pausedSource(voice,now,frame.pending))
    if(frame.pending?.length&&audio.restoringSources){
      for(const source of audio.restoringSources){
        if(!source||frame.sources.some(saved=>saved?.rival===source.rival))continue
        if(frame.pending.some(event=>event.rival===source.rival||event.partner===source.rival))frame.sources.push(source)
      }
    }
    if(discard)discardEvents(frame)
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
    const expired=Number.isFinite(contact?.clock)
      ?contact.clock>clock||clock-contact.clock>contactWindow
      :!linked&&!fresh
    const event=collisionEvent(voice,current,contact,clock,fresh&&!linked||expired,car,fallback,pausedAt,wallSide,shoulders?.graze??(scrapeSpeed>=1.2?scrapeSpeed:0),hits)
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
      if(earlier.contact?.pairId!=null&&event.contact?.pairId!=null){
        const pairs=earlier.pairs??[earlier.contact.pairId]
        pairs.push(event.contact.pairId)
        keep.pairs=pairs
      }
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

function matchingContact(firstHit,secondHit,firstCar,secondCar){
  const first=firstHit.contact,second=secondHit.contact
  if(first.wall||second.wall)return false
  if(first.pairId!=null||second.pairId!=null){
    if(first.pairId===second.pairId)return true
    if(firstHit.pairs&&secondHit.pairs)return firstHit.pairs.some(pair=>secondHit.pairs.includes(pair))
    return firstHit.pairs?.includes(second.pairId)||secondHit.pairs?.includes(first.pairId)
  }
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

function collisionEvent(voice,damage,contact,clock,fresh,car,impulse,pausedAt,wallSide,scrapeSpeed,hits){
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
  if(fresh&&!(pausedAt!=null&&contact?.clock>pausedAt&&contact.clock<=clock&&clock-contact.clock<=contactWindow))return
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
  if(repeated&&!lens){
    if(last.clock===clock&&(glass>0||contact?.pairId!=null)){
      const hit=hits?.find(hit=>hit.slot===slot)
      if(hit){
        hit.glass=Math.max(hit.glass,glass)
        if(contact?.pairId!=null&&hit.contact?.pairId!=null)(hit.pairs??=[hit.contact.pairId]).push(contact.pairId)
      }
    }
    return
  }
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
  let pan=initial??anchor.flank
  if(initial==null&&seat.mounted)pan=anchor.motion?mountedImpact(anchor,seat):interiorPan(seat,anchor.forward,anchor.right,anchor.height)
  const secondary=anchor.lamp??anchor.rear
  if(secondary&&seat.mounted){
    const {forward,right,height,share}=secondary
    pan+=(interiorPan(seat,forward,right,height)-pan)*share
  }
  return anchor.body?pan*.42:pan
}

function directAttenuation(anchor,range){
  return anchor.scale*clamp((anchor.limit-range)/anchor.fade)/(1+(range/8)**1.67)
}

function currentBurst(event,time){
  return (event.eventsUntil==null||time==null||time<=event.eventsUntil)&&
    event.rival?.resetSerial===event.serial&&event.partner?.resetSerial===event.partnerSerial
}

function resumableBursts(frame,sim){
  const {pending,sources}=frame
  if(!pending?.length)return
  const now=performance.now()
  const present=rival=>{
    if(!rival)return true
    const source=sources?.[sim.rivals.indexOf(rival)]
    return resumableSource(source,rival,sim.clock,sim.car,source?.positionTime)
  }
  return pending.filter(event=>currentBurst(event,now)&&present(event.rival)&&present(event.partner))
}

function followImpact(event,audio,delay){
  if(!event.anchor)return false
  const {anchor}=event
  if(anchor.wiperPhase!=null){
    if(!audio.seat.cabin||!audio.sim.settings.wet)return false
    event.pan=wiperPan(audio.sim,anchor.wiperPhase)
  }else if(anchor.world){
    const listener=audio.listenerAxis
    if(!listener)return false
    const travel=Math.max(0,delay)
    const motion=receiverMotion(listener,travel)
    const east=anchor.east-listener.worldX-motion.east
    const height=anchor.height-listener.worldY-motion.height
    const south=anchor.south-listener.worldZ-motion.south
    const axes=listenerOrientation(listener,travel)
    const limit=anchor.echo?.89:.95
    const range=Math.hypot(east,height,south)
    event.pan=clamp((east*axes.rightX+height*axes.rightY+south*axes.rightZ)/Math.sqrt(range*range+1),-limit,limit)
    event.attenuation=anchor.echo?(21+anchor.distance)/(21+range):directAttenuation(anchor,range)
    if(anchor.direct){
      const direct=anchor.direct
      const gap=Math.hypot(direct.east-listener.worldX-motion.east,direct.height-listener.worldY-motion.height,direct.south-listener.worldZ-motion.south)
      event.attenuation*=directAttenuation(direct,gap)*clamp((45-gap)/18)/anchor.mix
    }
    if(anchor.cabin!==listener.cabin)event.attenuation*=listener.cabin?anchor.cabinGain:1/anchor.cabinGain
  }else{
    event.pan=impactPan(audio.seat,anchor)
    if(anchor.cabinGain!=null){
      const {cabin}=audio.seat
      event.attenuation=anchor.cabin===cabin?1:cabin?anchor.cabinGain:1/anchor.cabinGain
    }
  }
  event.camera=audio.camera
  event.cameraSerial=audio.cameraSerial
  return true
}

function positionBurst(release,audio,now,seatChanged=false){
  const {event,start,balance,volume}=release
  if(!currentBurst(event)){
    release.fade(now)
    return true
  }
  const {pan,attenuation}=event
  if(!followImpact(event,audio,start-now))return false
  if(balance&&(pan!==event.pan||seatChanged&&event.resumePan!=null)){
    if(start>=now){
      event.resumePan=undefined
      balance.cancelScheduledValues(now)
      balance.setValueAtTime(event.pan,now)
    }else balance.setTargetAtTime(event.pan,now,.017)
  }
  if(volume&&(attenuation!==event.attenuation||seatChanged&&event.resumeVolume!=null)){
    if(start>=now){
      event.resumeVolume=undefined
      volume.cancelScheduledValues(now)
      volume.setValueAtTime(event.attenuation,now)
    }else volume.setTargetAtTime(event.attenuation,now,.017)
  }
  return true
}

function followWorldBursts(audio){
  const now=audio.context.currentTime
  for(const release of audio.bursts.values()){
    if(release.end<=now){release();continue}
    const {event,start}=release
    if(!event||!event.anchor?.world&&!event.partner)continue
    if(!event.anchor?.world&&currentBurst(event))continue
    positionBurst(release,audio,now)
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

function acousticCover(track,sweep,station,side){
  if(sweep.steps===1)return shelter(track,station,side)
  let amount=0
  for(let index=0;index<sweep.steps;index++){
    const offset=index+.5
    amount+=shelter(track,station-offset*sweep.advance,side-offset*sweep.shift)
  }
  return amount/sweep.steps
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
  if(field.leftShare!=null)return sign<0?field.leftExposure:field.rightExposure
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

function treadAnchor(car,front,rear,share,width){
  return {forward:car.base*.5,right:front.offset,height:front.bump??0,flank:front.side*width,
    rear:{forward:-car.base*.5,right:rear.offset,height:rear.bump??0,share}}
}

function movingReflection(sim,seat,sign,wall,origin='tail'){
  const {car}=sim,layout=exhaustLayout[car.id]
  const tail=car.cyl&&origin==='tail'
  const inlet=origin==='bay'?seat.inlet:null
  const station=tail?tailStation(sim):inlet?.along??(car.cyl?0:car.base*((sim.energy?.frontShare??.5)-.5))
  const offset=tail?layout?.offset??sign*(layout?.side??0):0
  const height=tail?tailHeight(sim):inlet?.height??(car.cyl?seat.panelHeight:car.height*.26)
  const source=bodyMount(sim,seat.reflectionSource??={},station,offset,height)
  const forward=source.along*seat.roadCos-source.across*seat.roadSin
  const across=source.along*seat.roadSin+source.across*seat.roadCos
  const turn=sim.yawRate||0
  const speed=sim.speed*seat.roadCos-sim.lat*seat.roadSin-turn*across
  const lateral=sim.speed*seat.roadSin+sim.lat*seat.roadCos+turn*forward
  const ear=seat.mounted?bodyMount(sim,seat.reflectionEar??={},seat.advance,seat.offset,seat.height):null
  const earForward=ear?ear.along*seat.roadCos-ear.across*seat.roadSin:0
  const earAcross=ear?ear.along*seat.roadSin+ear.across*seat.roadCos:0
  const vertical=ear?ear.lift-source.lift:0
  const delay=emissionDelay(forward-earForward,2*sign*wall-across-earAcross,vertical,speed,-lateral)
  const direct=emissionDelay(forward-earForward,across-earAcross,vertical,speed,lateral)
  const reflection=seat.reflection??={}
  reflection.distance=343*delay
  reflection.delay=delay-direct
  const image=2*sign*wall-across+lateral*delay-earAcross
  const relative=forward-speed*delay-earForward
  const rayRight=seat.roadCos*image-seat.roadSin*relative
  const rayForward=seat.roadSin*image+seat.roadCos*relative
  const pitch=ear?sim.pitch??0:0,roll=ear?sim.roll??0:0
  const projection=rayRight*Math.cos(roll)-(vertical*Math.cos(pitch)+rayForward*Math.sin(pitch))*Math.sin(roll)
  reflection.pan=clamp(projection/Math.max(.01,reflection.distance),-1,1)
  const fraction=image?clamp((sign*wall-earAcross)/image):0
  const bounce=sim.progress+earForward+relative*fraction
  reflection.cover=acousticCover(sim.path.track,seat.sweep,bounce,sim.side+sign*wall)
  return reflection
}

function playerImpactAnchor(sim,hit){
  const {forward,right,pose,wall}=hit.contact
  const turn=pose?.yawRate??sim.yawRate??0
  const longitudinal=pose?.pace??sim.speed,lateral=pose?.drift??sim.lat
  return {forward,right,height:hit.height,flank:.86*hit.side,motion:{turn,longitudinal,lateral,wall}}
}

function engineBurstAnchor(sim,seat,forward,right,height,flank,origin){
  const motion={turn:sim.yawRate??0,longitudinal:sim.speed,lateral:sim.lat,arc:true}
  const anchor={forward,right,height,flank,motion,origin}
  mountedImpact(anchor,seat,anchor)
  return anchor
}

function mountedImpact(anchor,seat,hit){
  const {forward,right,height,motion}=anchor
  const {turn,longitudinal,lateral,wall}=motion
  const speed=longitudinal-seat.offset*turn,drift=lateral+seat.advance*turn
  const along=forward-seat.advance,across=right-seat.offset
  let time=emissionDelay(along,across,height-seat.height,speed,drift)
  let east=along-speed*time,south=across-drift*time
  let pace=speed,slide=drift
  if(motion.arc&&turn){
    const receiver=motion.receiver??={}
    for(let step=0;step<4;step++){
      arcMotion(receiver,time,turn,speed,0,drift)
      east=along-receiver.east;south=across-receiver.south
      pace=receiver.velocityX;slide=receiver.velocityZ
      const distance=Math.hypot(east,south,height-seat.height)
      const error=distance-343*time
      if(Math.abs(error)<1e-8||step===3)break
      time+=error/(343+(east*pace+south*slide)/distance)
    }
  }
  const angle=turn*time,cosine=Math.cos(angle),sine=Math.sin(angle)
  if(hit){
    const distance=time*343
    const length=Math.hypot(distance,.35)
    const approach=(east*pace+south*slide)/length
    const receding=wall?0:(east*(longitudinal-right*turn)+south*(lateral+forward*turn))/length
    hit.doppler=clamp((343+approach)/(343+receding),.62,1.6)
    hit.airDistance=distance
  }
  return interiorPan(seat,seat.advance+east*cosine+south*sine,seat.offset+south*cosine-east*sine,height)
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
    const anchor={world:true,echo:true,distance,cabin,cabinGain:(remote?.63:1)*.27/.43,
      east:sim.x+rz*along+rx*mirrored,south:sim.z-rx*along+rz*mirrored,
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
  const seat={}
  function update(time,now){
    if(view!==audio.camera||seatShifted(seat,audio.seat)){
      if(now<readyAt)return
      if(view!==undefined){
        const old=active
        active=previous
        previous=old
        rampGain(previous.gain.gain,now,.019)
        rampGain(active.gain.gain,now,.019,1)
        readyAt=now+.019
      }else active.gain.gain.value=1
      view=audio.camera
      seat.advance=audio.seat.advance;seat.offset=audio.seat.offset;seat.height=audio.seat.height
      audio.targets.delete(active.delay.delayTime)
    }
    audio.set(active.delay.delayTime,time,ease,now)
  }
  function release(){
    for(const channel of [active,previous]){
      input.disconnect(channel.delay)
      channel.delay.disconnect();channel.gain.disconnect()
    }
  }
  return {update,release}
}

function reflectionBuses(audio){
  const buses=[{origin:'center',input:audio.cabin}]
  if(audio.tail)buses.push({origin:'tail',input:audio.tail},{origin:'bay',input:audio.bay})
  return buses
}

function tunnelVoice(audio){
  const {context,compressor:output}=audio
  const sides=reflectionBuses(audio).flatMap(({origin,input})=>[-1,1].map(side=>{
    const send=context.createGain()
    send.gain.value=0
    input.connect(send)
    const returnGain=context.createGain()
    returnGain.gain.value=0;returnGain.connect(output)
    audio.targets.set(returnGain.gain,0)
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
    return {side,origin,input,send,early,late,absorb,feedback,pan,returnGain}
  }))
  function update(sim,amount,cabin){
    const time=context.currentTime
    const left=wallRange(sim,-1,4),right=wallRange(sim,1,4)
    for(const {side,origin,send,early,pan,absorb,returnGain} of sides){
      const reflection=movingReflection(sim,audio.seat,side,side<0?left:right,origin)
      early.update(clamp(reflection.delay,1.34/343,48/343),time)
      if(pan)audio.set(pan.pan,.75*reflection.pan,.045,time)
      const loss=clamp((reflection.distance-4)/44)
      audio.set(absorb.frequency,3950-1610*loss,.09,time)
      audio.set(returnGain.gain,reflection.cover*(cabin?0.13:0.205)*(1.22-.55*loss),.09,time)
      audio.set(send.gain,amount,.045,time)
    }
  }
  function release(){
    for(const {input,send,early,late,absorb,feedback,pan,returnGain} of sides){
      input.disconnect(send)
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
      if(side<0&&distance>(coast.leftEnd??last))continue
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

function fadeWaterfront(audio,clock){
  const {quay}=audio
  if(!quay)return
  if(clock>=quay.until){audio.releaseQuay();return}
  audio.set(quay.water.gain,0,.06)
  audio.set(quay.foam.gain,0,.044)
  if(quay.rain)audio.set(quay.rain.gain,0,.06)
}

function waterfrontSound(audio,sim,station,cover,cabin,coast){
  const {clock,path,settings}=sim,{seat}=audio
  const progress=station+seat.along
  if(progress<coast.first-36||progress>coast.last+36||cover>=1)return fadeWaterfront(audio,clock)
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
  if(!level)return fadeWaterfront(audio,clock)
  const quay=audio.quay??={water:audio.layer('noise',0,'bandpass',.78),foam:audio.layer('noise',0,'bandpass',.68)}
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

const spectatorFields=new WeakMap()

function spectatorField(path){
  const zones=path.spectatorZones
  const cached=spectatorFields.get(path)
  if(cached&&cached.zones===zones&&cached.count===zones?.length)return cached.lanes
  const lanes=Array.from({length:2},()=>({level:new Float32Array(path.count),moment:new Float32Array(path.count)}))
  const radius=Math.ceil(92/path.step)
  for(const [center,side] of zones??[]){
    const lane=lanes[side<0?0:1],first=Math.round(center/path.step)
    for(let offset=-radius;offset<=radius;offset++){
      const index=(first+offset+path.count)%path.count
      const distance=(first+offset)*path.step-center
      const weight=.34*clamp(1-Math.abs(distance)/92)**2
      lane.level[index]+=weight
      lane.moment[index]-=distance*weight
    }
  }
  spectatorFields.set(path,{zones,count:zones?.length,lanes})
  return lanes
}

function structureVoice(audio){
  const {context,compressor:output}=audio
  const returns=reflectionBuses(audio).flatMap(({origin,input})=>[-1,1].map(side=>{
    const filter=context.createBiquadFilter(),gain=context.createGain()
    const pan=context.createStereoPanner?.()
    filter.type='lowpass';filter.frequency.value=2800;filter.Q.value=-0.4
    gain.gain.value=0
    audio.targets.set(gain.gain,0)
    const delay=reflectionDelay(audio,input,filter,.17,.08)
    filter.connect(gain)
    if(pan){pan.pan.value=side*0.62;gain.connect(pan).connect(output)}
    else gain.connect(output)
    return {side,origin,delay,filter,gain,pan}
  }))
  function update(sim,cabin,verge,left,right){
    const time=context.currentTime
    const speed=Math.hypot(sim.speed,sim.lat),curve=Math.abs(sim.path.get(sim.index).curve)
    for(const {side,origin,delay,filter,gain,pan} of returns){
      const reflection=movingReflection(sim,audio.seat,side,side<0?left:right,origin)
      const distance=clamp(reflection.distance*.5,1.2,52)
      if(pan)audio.set(pan.pan,.62*reflection.pan,.045,time)
      const amount=sim.path.track.id==='MC'?verge*(1-reflection.cover):Math.max(verge,reflection.cover*.92)
      const material=clamp(1-distance/58)*amount
      const resonance=clamp(curve*distance*0.075)
      delay.update(clamp(reflection.delay+0.012,0.016,0.145),time)
      audio.set(filter.frequency,(cabin?2100:3900)-resonance*1450,.1,time)
      audio.set(gain.gain,material*(cabin?.11:.16)*(.35+clamp(speed/38)*.65),.08,time)
    }
  }
  function release(){
    for(const {delay,filter,gain,pan} of returns){delay.release();filter.disconnect();gain.disconnect();pan?.disconnect()}
  }
  return {update,release}
}

const recoveryInputs=globalThis.window?.PointerEvent?['keydown','pointerdown','pointerup','click']:['keydown','mousedown','touchend','click']

function recoveryGesture(event){
  if(!event.isTrusted||event.repeat||globalThis.document?.hidden)return false
  if(event.type==='click')return event.detail===0
  if(event.type==='pointerdown')return event.pointerType==='mouse'
  if(event.type==='pointerup')return event.pointerType!=='mouse'
  return true
}

function deviceClosed(error,context){
  return error?.name==='InvalidStateError'&&context?.state==='closed'
}

function stopBurst(context,source,time=0){
  if(context.state==='closed')return
  try{source.stop(time)}catch(error){
    if(!deviceClosed(error,context))throw error
  }
}

function canRetryAudio(error,context){
  if(error?.name==='InvalidStateError')return deviceClosed(error,context)
  return error?.name!=='NotAllowedError'&&error?.name!=='SecurityError'
}

async function closeAudioContext(context){
  if(!context||context.state==='closed')return
  try{await context.close?.()}catch{}
}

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
    this.resumeInFlight=null
    this.resumeRetryCount=0
    this.resumeRetryTimer=null
    this.sinkRetryUsed=false
    this.targets=new WeakMap()
    this.onGesture=event=>{
      if(!this.waitingGesture||!this.resumeNeeded()||!recoveryGesture(event))return
      this.wake(true,true)
    }
    this.onSinkChange=()=>{
      if(!this.resumeNeeded()||context.state==='running'||this.suspending||this.sinkRetryUsed)return
      const previous=this.resumeInFlight
      if(previous){
        if(context.state!=='interrupted'||previous.retried||performance.now()-previous.since<800)return
        this.sinkRetryUsed=true
        this.resume(false,true)
        return
      }
      if(!this.resumeRetryCount||this.resumeRetryTimer!==null)return
      this.sinkRetryUsed=true
      this.resumeRequested=null
      this.wake()
    }
    this.onStateChange=()=>{
      if(this.closed||audio!==this)return
      if(context.state==='closed'){this.close();return}
      if(context.state==='running')this.recovered()
      else{
        this.gridCue?.()
        this.cautionCue?.()
        this.finishCue?.()
        this.greenCue?.()
        this.blueCue?.()
        this.finalLapCue?.()
        this.clearTrafficWarning()
        this.fuelCue?.()
        this.brakeWarningCue?.()
        this.engineThermalCue?.()
        if(this.engine)this.deviceInterrupted()
        if(this.resumeRequested!=null&&this.resumeRequested!==context.state){
          this.resumeRequested=context.state
          if(!this.resumeInFlight)return
          this.resumeInFlight=null
          this.retryResume()
          return
        }
        if(this.resumeNeeded())this.wake()
      }
    }
    context.addEventListener?.('statechange',this.onStateChange)
    context.addEventListener?.('sinkchange',this.onSinkChange)
  }
  createLayers(car){
    const compressor=this.compressor=this.context.createDynamicsCompressor()
    compressor.threshold.value=-13;compressor.ratio.value=5;compressor.knee.value=8
    compressor.attack.value=0.004;compressor.release.value=0.16
    this.cabin=this.context.createBiquadFilter();this.cabin.frequency.value=11500;this.cabin.Q.value=-3
    this.cabin.connect(compressor).connect(this.master)
    if(car.cyl){
      this.tail=this.context.createBiquadFilter()
      this.bay=this.context.createBiquadFilter()
      for(const filter of [this.tail,this.bay]){
        filter.Q.value=-3
        filter.connect(compressor)
      }
    }
    // A live graph uses an empty bank on electric cars. Null means released.
    this.engine=car.cyl?[this.layer('sine',-0.48,'lowpass',-1,this.tail),this.layer('sine',0.48,'lowpass',-1,this.tail),this.layer('sine',0,'bandpass',1.04,this.tail)]:[]
    this.car=car
    const voiceKey=`${car.id}/${car.type}/${car.cyl}`
    if(voiceKey!==this.voiceKey){
      this.profile=voiceProfile(car)
      this.waves=car.cyl?this.engine.map((layer,bank)=>cycleWave(this.context,this.profile,bank)):[]
      this.rivalWaves=[]
      this.voiceKey=voiceKey
    }
    this.waves.forEach((wave,bank)=>this.engine[bank].source.setPeriodicWave(wave))
    if(car.cyl)this.intake=this.layer('noise',-0.18,'bandpass',0.93,this.bay)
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
      spray:null,
      kerb:this.layer('triangle',side*0.58),
      scrub:this.layer('noise',side*0.67,'bandpass',1.48),
      squeal:this.layer('noise',side*0.71,'bandpass',21)
    }))
  }
  prepare(sim){
    if(this.prepared===sim&&this.car===sim.car)return
    if(this.prepared)this.interrupt()
    if(this.engine||this.closed||this.suspending||this.context.state!=='running')return
    // Leave sources in pendingStarts. The first live update supplies RPM,
    // spatial positions and the common start time for the entire grid.
    this.createLayers(sim.car)
    this.prepared=sim
    if(sim.setup.turbo)this.boost=this.layer('noise',0,'bandpass',2.4,this.bay)
    if(sim.setup.aspiration==='supercharged')this.turbine=this.layer('sine',0,'lowpass',-1,this.bay)
    if(sim.energy){
      this.motor=this.layer('sine',-.09)
      this.inverter=this.layer('triangle',.1)
    }
    if(sim.settings.wet){
      for(const side of this.sides){
        side.rain=this.layer('noise',side.sign*.92,'bandpass',.27)
        side.spray=this.layer('noise',side.sign*.76,'bandpass',.82)
      }
    }
    spectatorField(sim.path)
    // Cache shoreline emitters alongside the crowd before the first drive-by.
    const coast=harborBanks[sim.path.track.id]
    if(coast)shorelineSources(sim.path,coast)
    for(let index=0;index<sim.rivals.length;index++){
      const rival=sim.rivals[index]
      const voice=this.opponents[index]={rival,resetSerial:rival.resetSerial,positionTime:sim.clock,
        station:rival.distance,side:rival.side,velocity:rival.speed,lateral:rival.sideSpeed}
      if(Math.abs(rival.distance-sim.progress)>95)continue
      voice.history=new Float64Array(historySamples*3)
      voice.roadHistory=new Float32Array(historySamples*roadChannels)
      this.gridVoice(voice,sim.car,index)
    }
  }
  gridVoice(voice,car,index){
    const paired=exhaustLayout[car.id]?.side
    const engine=voice.engine??=this.layer('sine',0)
    if(paired)voice.rightExhaust??=this.layer('sine',0)
    voice.wake??=this.layer('noise',0,'bandpass',.65)
    voice.car=car
    if(!car.cyl)return
    const offset=(index+1)*(Math.sqrt(5)-1)*.5
    const wave=this.rivalWaves[index*2]??=cycleWave(this.context,this.profile,0,offset)
    engine.source.setPeriodicWave(wave)
    if(paired)voice.rightExhaust.source.setPeriodicWave(this.rivalWaves[index*2+1]??=cycleWave(this.context,this.profile,1,offset))
  }
  releaseLayers(){
    this.prepared=null
    for(const layer of this.engine??[])layer.release()
    for(const key of ['intake','boost','motor','inverter','transmission','backingGear','brakes','rearBrakes','abs','aero']){
      this[key]?.release();this[key]=null
    }
    for(const side of this.sides){
      for(const key of ['wind','wall','road','spray','kerb','scrub','squeal'])side[key]?.release()
    }
    this.engine=null;this.sides=[];this.car=null
    this.tail?.disconnect();this.bay?.disconnect()
    this.tail=this.bay=undefined
    this.cabin?.disconnect();this.compressor?.disconnect()
    this.cabin=null;this.compressor=null
    for(const pending of this.pendingStarts)pending.release()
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
    if(this.sim&&sameSession(this,this.sim))rememberSilentFrame(this.sim,this,0,this.context.currentTime,'interrupted')
    this.failed=true
    scheduleReconnect(error,this.context)
    this.close()
    console.warn('无法启动赛车音频节点',error)
  }
  source(){
    const source=this.context.createBufferSource()
    source.buffer=this.noise
    return source
  }
  layer(type,pan,filterType='lowpass',quality=-1,bus=this.cabin){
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
      gain.connect(stereo).connect(bus)
    }else gain.connect(bus)
    const pending=this.pendingStarts
    let started=false,released=false
    function start(time){
      if(noise)source.start(time,Math.random()*2.9)
      else source.start(time)
      started=true
      pending.delete(layer)
    }
    function release(ended=false){
      if(released)return
      released=true
      pending.delete(layer)
      if(started&&!ended&&context.state!=='closed')source.stop()
      source.disconnect();filter.disconnect();gain.disconnect();stereo?.disconnect()
    }
    const layer={source,frequency:source.frequency,cutoff:filter.frequency,gain:gain.gain,balance,start,release,initialGain:0,initialEase:0.033}
    pending.add(layer)
    return layer
  }
  set(param,value,ease=0.033,time=this.burstTime){
    const previous=this.targets.get(param)
    if(previous===value)return
    // Keep full precision for motion and ignition tracking, but Web Audio
    // receives float targets and cannot hear sub-float changes.
    if(previous!==undefined&&Math.fround(previous)===Math.fround(value)){
      this.targets.set(param,value)
      return
    }
    time??=this.context.currentTime
    const start=this.gainStart.get(param)
    if(start!==undefined){
      if(time<start){
        param.cancelScheduledValues(start)
        time=start
      }else if(time>start)this.gainStart.delete(param)
    }
    if(previous===undefined&&param!==this.master.gain)param.setValueAtTime(value,time)
    else param.setTargetAtTime(value,time,ease)
    this.targets.set(param,value)
  }
  mix(layer,volume,cutoff,pitch,ease=0.033,time=this.burstTime,pitchEase=ease){
    const pending=this.pendingStarts.has(layer)
    // startLayers schedules the initial ignition rate and its ramp together.
    if(layer.frequency&&!(pending&&layer.ignition))this.set(layer.frequency,pitch,pitchEase,time)
    this.set(layer.cutoff,cutoff,ease,time)
    if(pending){
      layer.initialGain=volume;layer.initialEase=ease
    }else this.set(layer.gain,volume,ease,time)
  }
  rotatingTone(layer,volume,cutoff,pitch,ease=.022,pitchEase=ease){
    if(!volume){this.set(layer.gain,0,ease);return}
    if(this.targets.get(layer.gain)===0&&layer.gain.value<1e-5)this.targets.delete(layer.frequency)
    this.mix(layer,volume,cutoff,pitch,ease,this.burstTime,pitchEase)
  }
  wingServo(owner,motion,speed,level,pan,doppler=1,clarity=1){
    const rate=Math.abs(motion),load=clamp(speed/90)
    const gain=level*Math.sqrt(rate)*(.72+.28*rate)*clamp(speed/18)
    if(!(gain>.00001)){
      if(!owner.aero)return
      this.set(owner.aero.gain,0,.018)
      if(this.clock>=owner.aeroUntil){owner.aero.release();owner.aero=null}
      return
    }
    const servo=owner.aero??=this.layer('triangle',pan,'bandpass',2.15)
    if(owner!==this)this.moveSource(servo,pan,owner)
    else if(servo.balance)this.set(servo.balance,pan,.025)
    const pitch=(motion<0?365:785)*(.88+.2*rate+.08*load)*doppler
    this.rotatingTone(servo,gain,pitch*(1.08+.22*load)*clarity,pitch,.014)
    owner.aeroUntil=this.clock+.2
  }
  cautions(sim){
    const signal=cautionSignal(sim),clock=sim.clock
    if(signal!==this.lastCaution){
      this.cautionCue?.()
      const deescalating=this.lastCaution==='doubleYellow'&&signal==='yellow'
      this.lastCaution=signal
      if(!signal||deescalating)return
    }else if(signal!=='overspeed')return
    // Per-signal cooldowns suppress both flicker between posts and repeated
    // threshold crossings without delaying the first urgent warning.
    const cooldown=this.cautionUntil??={}
    if(clock<cooldown[signal])return
    cooldown[signal]=clock+(signal==='overspeed'?1.8:3)
    playChime(this,'cautionCue',this.master,cautionChimes[signal],.105,.037)
  }
  raceFlag(sim,fresh){
    if(this.flagSim!==sim||this.flagSerial!==sim.resetSerial){
      this.flagSim=sim;this.flagSerial=sim.resetSerial
      this.lastTrackSignal=undefined;this.blueCueUntil=-Infinity
    }
    const signal=sim.trackSignal,previous=this.lastTrackSignal
    this.lastTrackSignal=signal
    if(fresh||!sim.settings.race||!sim.started||sim.finished||sim.gridHeld)return
    if(signal==='green'&&(previous==='yellow'||previous==='doubleYellow')){
      playChime(this,'greenCue',this.master,[587,784],.085,.036)
    }
    if(signal==='blue'&&previous!=='blue'&&sim.clock>=this.blueCueUntil){
      // Higher-priority flags can briefly replace an active blue flag.
      if(playChime(this,'blueCue',this.master,[1046,784],.085,.035))this.blueCueUntil=sim.clock+3
    }
  }
  finalLapWarning(sim){
    const prior=this.finalLapSignal
    if(prior?.sim===sim&&prior.serial===sim.resetSerial&&prior.lap===sim.lap)return
    if(!showFinalLapNotice(sim)||this.gridCue||this.cautionCue||this.greenCue||this.blueCue||this.brakeWarningCue||this.fuelCue)return
    if(playChime(this,'finalLapCue',this.master,[587,784,988],.08,.033)){
      this.finalLapSignal={sim,serial:sim.resetSerial,lap:sim.lap}
    }
  }
  clearTrafficWarning(){
    this.spotterCue?.()
    if(this.sim)raceSpotter(this.sim,false)
  }
  trafficWarning(sim){
    const enabled=sim.settings?.sound&&sim.settings?.spotterAudio&&sim.settings?.race&&sim.started&&!sim.finished&&!sim.reversing
    const entered=raceSpotter(sim,enabled)
    const priority=this.gridCue||this.cautionCue||this.greenCue||this.blueCue||this.finalLapCue||this.fuelCue||this.brakeWarningCue||this.engineThermalCue||this.finishCue
    if(!enabled||priority){this.spotterCue?.();return}
    // A cue expires if it cannot play at the time of overlap.
    if(!entered)return
    const notes=entered===3?[475,845,475]:entered===1?[475,475]:[845,845]
    playChime(this,'spotterCue',this.master,notes,.062,.022)
  }
  fuelWarning(sim,fresh){
    const fuel=sim.fuel
    const stalled=fuel?.enabled===true&&fuel.stalled===true
    const previous=this.fuelStalled,previousTank=this.warningTank
    const wasLow=fuel===previousTank&&this.fuelLow
    const ratio=fuel?.enabled&&fuel.capacity>0?fuel.litres/fuel.capacity:Infinity
    // Match the dashboard reserve threshold, and rearm after a noticeable refill.
    const low=ratio<=(wasLow ? .13 : .12)
    this.fuelStalled=stalled;this.warningTank=fuel;this.fuelLow=low
    if(fuel!==previousTank||!low)this.fuelLowWarned=false
    if(!sim.settings.race||!sim.started||sim.gridHeld||sim.finished)return
    if(stalled){
      if(!fresh&&fuel===previousTank&&previous===false)playChime(this,'fuelCue',this.master,[515,365],.125,.043)
      return
    }
    if(previous&&fuel===previousTank||!low&&wasLow)this.fuelCue?.()
    if(low&&!this.fuelLowWarned&&!this.cautionCue&&!this.brakeWarningCue){
      this.fuelLowWarned=Boolean(playChime(this,'fuelCue',this.master,[660,550],.08,.029))
    }
  }
  engineThermalWarning(sim){
    let state=this.engineThermalSignal
    if(state?.sim!==sim)state=this.engineThermalSignal={sim}
    if(sim.settings?.engineThermalSimulation!==true||!sim.started||sim.gridHeld||sim.finished||sim.fuel?.stalled){
      updateEngineThermalCue(state,undefined)
      this.engineThermalCue?.()
      return
    }
    const cue=updateEngineThermalCue(state,sim.engineThermal?.powerScale)
    const priority=this.gridCue||this.cautionCue||this.greenCue||this.blueCue||this.finalLapCue||this.fuelCue||this.brakeWarningCue||this.finishCue
    if(priority){this.engineThermalCue?.();return}
    if(!cue||this.engineThermalCue)return
    const limited=cue==='limited'
    const notes=limited?[820,625,440]:[440,625,820]
    if(playChime(this,'engineThermalCue',this.master,notes,.092,.03))state.announced=limited
  }
  brakeHeatWarning(sim){
    const system=sim.setup?.brakes
    if(!system||!sim.started||sim.gridHeld||sim.finished){
      this.brakeWarningSim=null
      this.brakeHeatAlerted=false
      return
    }
    if(this.brakeWarningSim!==sim||this.brakeWarningSerial!==sim.resetSerial){
      this.brakeWarningSim=sim;this.brakeWarningSerial=sim.resetSerial
      this.brakeHeatAlerted=false
    }
    // Enter at the dashboard's severe threshold and recover below it.
    const point=this.brakeHeatAlerted ? .4 : .5
    let hot=false
    for(const wheel of sim.wheels||[]){
      if(wheel.brakeTemp>=system.fade+system.range*point||system.fadeLag&&wheel.retainedFade>=point){
        hot=true
        break
      }
    }
    if(hot&&!this.brakeHeatAlerted&&!this.cautionCue){
      this.brakeHeatAlerted=Boolean(playChime(this,'brakeWarningCue',this.master,[523,523,392],.09,.039))
    }else if(!hot&&this.brakeHeatAlerted){
      this.brakeWarningCue?.()
      this.brakeHeatAlerted=false
    }
  }
  handbrakeMechanism(sim,fresh){
    if(!sim.setup.rallyDiff||sim.gridHeld||sim.finished)return
    const travel=clamp(sim.handTravel||0),held=this.leverHeld
    // Use hysteresis around engagement so a slightly noisy analog axis does
    // not sound as though the lever is repeatedly returning to its stop.
    const engaged=travel>(held?.045:.1)
    const elapsed=sim.clock-this.leverClock
    this.leverHeld=engaged;this.leverClock=sim.clock
    if(fresh||!(elapsed>0&&elapsed<=contactWindow)||held===undefined||held===engaged||this.context.state!=='running')return
    const right=(sim.car.id===41?.16:.20)*Math.sign(-this.seat.offset||1)
    const pan=this.seat.mounted?interiorPan(this.seat,.06,right,.32):0
    const volume=this.seat.cabin?.062:.019
    // The pull and stop are short mechanical sounds. Wheel slip remains in
    // the existing tyre voices and is audible independently of the lever.
    this.leverCue?.()
    const anchor={forward:.06,right,height:.32}
    const burst=this.burst(engaged?1310:810,volume,engaged?.05:.035,0,pan,0,undefined,undefined,engaged?670:420,anchor)
    this.leverCue=burst?.fade&&burst.event?()=>burst.fade?.(this.context.currentTime):null
    if(burst?.event)burst.event.transient=true
  }
  reverseEngagement(sim,fresh){
    const reverse=Boolean(sim.reversing),previous=this.reverseSelected
    const elapsed=sim.clock-this.reverseSelectedAt
    this.reverseSelected=reverse;this.reverseSelectedAt=sim.clock
    if(fresh||sim.gridHeld||sim.finished||!reverse||previous!==false||!(elapsed>0&&elapsed<=contactWindow))return
    const electric=Boolean(!sim.car.cyl||sim.energy?.road?.electricReverse)
    const anchor={forward:0,right:0,height:.27}
    const pan=this.seat.mounted?interiorPan(this.seat,anchor.forward,anchor.right,anchor.height):0
    const level=this.seat.cabin?1:.33
    this.reverseCue?.()
    const burst=this.burst(electric?1500:880,(electric?.032:.052)*level,electric?.032:.058,0,pan,0,undefined,undefined,electric?880:370,anchor)
    this.reverseCue=burst?.fade&&burst.event?()=>burst.fade?.(this.context.currentTime):null
    if(burst?.event)burst.event.transient=true
  }
  driveTone(owner,key,volume,cutoff,pitch,ease=.022,pitchEase=ease){
    const layer=owner[key],tones=owner.tones
    if(volume>0&&tones?.[key]>0&&this.pendingStarts.has(layer)){
      const age=this.clock-tones.clock
      if(age>=0&&age<=contactWindow){
        const start=pitch+(tones[key]-pitch)*Math.exp(-age/pitchEase)
        this.set(layer.frequency,start,pitchEase)
        this.mix(layer,volume,cutoff,pitch,ease,this.burstTime,pitchEase)
        return
      }
    }
    this.rotatingTone(layer,volume,cutoff,pitch,ease,pitchEase)
  }
  combustionSound(sim,load,overrun,blip,driveTime,pitchEase,cabin,openTop,fuelStarved){
    const {rev,car,clock}=sim
    const {level,brightness,rotary,gt3Road}=this.profile
    // Track the torque envelope in simulation time. A sharp opening or clutch
    // re-engagement briefly hardens the intake and exhaust before settling.
    const lag=load-this.steadyLoad
    this.steadyLoad=load-lag*Math.exp(-driveTime/(lag>0?.085:.034))
    const attack=clamp(load-this.steadyLoad)
    const firing=1-this.fuelCut*.57
    const idle=.007*Math.sin(clock*16)+.011*Math.sin(clock*23.7)
    const rpm=rev*car.rpm
    const cycle=rpm/120*(1+idle*(1-rev)**2)
    const enclosed=cabin&&!openTop
    const exhaust=level*((.12+rev*.074)*firing+load*.29+overrun*.046+attack*.039)
    const opening=gt3Road?clamp((rpm-3900)/2300+load*.35):1
    const cutoff=brightness*(355+rev*1480*firing+load*2350+attack*870)*(.78+.22*opening)
    const response=.018-.011*this.fuelCut
    const resonance=brightness*(570+rev*1210*firing+load*180)*(enclosed?.75:1)
    const intakeCutoff=rotary?rotaryRunner(rpm):538+rev*(1360-410*overrun)+attack*570
    const intakeEase=rotary?.055:.031-.014*Math.max(blip,attack)
    const cycleTime=this.context.currentTime
    if(this.tones?.exhaust){
      const restore=(layer,before,after,ease)=>this.set(layer.cutoff,after+(before-after)*Math.exp(-driveTime/ease),ease,cycleTime)
      restore(this.engine[0],this.tones.exhaust[0],cutoff,response)
      restore(this.engine[1],this.tones.exhaust[1],cutoff*.956,response)
      restore(this.engine[2],this.tones.exhaust[2],resonance,response+.003)
      restore(this.intake,this.tones.intake,intakeCutoff,intakeEase)
    }
    // The drivetrain can keep turning after combustion stops.
    const tailGain=fuelStarved?0:exhaust*(enclosed?.78:1)
    const bodyGain=fuelStarved?0:exhaust*(enclosed?1.56:openTop?1.15:.86)
    this.engineTone(this,this.engine[0],0,0,tailGain,cutoff,cycle,response,cycleTime,pitchEase)
    this.engineTone(this,this.engine[1],1,0,tailGain,cutoff*.956,cycle,response,cycleTime,pitchEase)
    this.engineTone(this,this.engine[2],2,0,bodyGain,resonance,cycle,response+.003,cycleTime,pitchEase)
    const intakeGain=(.027+load*.15+overrun*.052+attack*.09)*rev*(enclosed?1.19:1)*(fuelStarved?.2:1)
    this.mix(this.intake,intakeGain,intakeCutoff,undefined,intakeEase)
  }
  engineTone(owner,layer,bank,offset,volume,cutoff,pitch,ease,time,pitchEase){
    if(this.car.cyl){
      if(!layer.ignition){
        const cycle=layer.ignition={time,target:pitch,rate:pitch,ease:pitchEase,phase:0,offset}
        const tones=owner.tones
        const before=owner.rightExhaust===layer?tones?.rightIgnition:tones?.ignition
        if(before&&this.clock>=tones.clock&&this.clock-tones.clock<=contactWindow){
          cycle.offset=before.offset
          cycle.phase=before.phase
          cycle.rate=before.rate
          cycle.time=time-(this.clock-tones.clock)
          advanceCycle(cycle,time)
          layer.source.setPeriodicWave(cycleWave(this.context,this.profile,bank,cycle.offset+cycle.phase*this.profile.pulses))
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
  reclaimSilentImpacts(count,limit=12){
    if(this.impacts.size+count<=limit)return
    const now=this.context.currentTime
    for(const source of this.impacts){
      const release=this.bursts.get(source)
      if(release.end>now&&release.event.attenuation!==0&&currentBurst(release.event))continue
      release.fade(now)
    }
  }
  makeRoomForImpact(level,echoOnly=false,remote=true){
    const now=this.context.currentTime
    let echo,tail,echoLevel=level,tailLevel=level
    for(const source of this.impacts){
      const release=this.bursts.get(source)
      const {event,start}=release
      if(remote&&!event.rival)continue
      const weight=remainingImpact(event,now-start)
      if(event.anchor?.echo){
        if(weight<echoLevel){echo=release;echoLevel=weight}
      }else if(!echoOnly&&now-start>event.attack&&weight<tailLevel){
        tail=release;tailLevel=weight
      }
    }
    const selected=echo??tail
    selected?.fade(now)
  }
  reserveImpactLayers(count,owner){
    this.reclaimSilentImpacts(count,owner?12:18)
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
  burst(frequency,level,duration,delay=0,pan,resonance=0,owner,offset=Math.random()*2,endFrequency=frequency*.28,anchor,attack=.003,partner,restored){
    if(!(level>.0001))return
    if(this.openingBursts||this.interruptedBursts||this.context.state!=='running'){
      if(duration+delay<=.006)return
      const pending=this.openingBursts??(this.interruptedBursts??=[])
      if(this.openingBursts&&resonance)this.openingImpacts++
      const event=restored??{frequency,endFrequency,level,duration,attack,pan,resonance,offset,anchor,attenuation:1,
        rival:owner?.rival,serial:owner?.resetSerial,partner:partner?.rival,partnerSerial:partner?.resetSerial,
        camera:this.camera,cameraSerial:this.cameraSerial,arrival:this.clock+delay,ownerVoice:owner,partnerVoice:partner}
      if(!this.openingBursts)event.scheduledAt=(this.burstTime??this.context.currentTime)+delay
      pending.push(event)
      return
    }
    const context=this.context,now=Math.max(context.currentTime,this.burstTime??0)
    delay-=now-(this.burstTime??now)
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
    const start=now+delay
    const event={frequency,endFrequency,level,duration,attack,pan,resonance,offset,anchor,attenuation:1,rival:owner?.rival,serial:owner?.resetSerial,
      camera:this.camera,cameraSerial:this.cameraSerial,partner:partner?.rival,partnerSerial:partner?.resetSerial}
    const interrupted=()=>{
      event.scheduledAt=start
      if(restored){
        event.eventsUntil=restored.eventsUntil
        event.resumePan=restored.resumePan
        event.resumeVolume=restored.resumeVolume
      }
      const pending=this.interruptedBursts??=[]
      pending.push(event)
    }
    let source,filter,gain,stereo,distanceGain
    try{
      source=this.source()
      filter=context.createBiquadFilter()
      gain=context.createGain()
      if((pan||anchor)&&context.createStereoPanner)stereo=context.createStereoPanner()
      if(anchor?.world||anchor?.cabinGain!=null)distanceGain=context.createGain()
    }catch(error){
      source?.disconnect();filter?.disconnect();gain?.disconnect();stereo?.disconnect()
      if(!deviceClosed(error,context))throw error
      interrupted()
      return
    }
    gain.gain.value=0
    if(resonance){filter.type='bandpass';filter.Q.value=resonance}
    filter.frequency.setValueAtTime(frequency,start)
    filter.frequency.exponentialRampToValueAtTime(endFrequency,start+duration)
    gain.gain.setValueAtTime(0,start)
    gain.gain.linearRampToValueAtTime(level,start+attack)
    const tail=anchor?.world&&duration>attack?Math.min(.005,(duration-attack)*.5):0
    const decayEnd=tail?level*(.0001/level)**(1-tail/(duration-attack)):.0001
    gain.gain.exponentialRampToValueAtTime(decayEnd,start+duration-tail)
    if(tail)gain.gain.linearRampToValueAtTime(0,start+duration)
    source.connect(filter).connect(gain)
    if(distanceGain)gain.connect(distanceGain)
    const output=distanceGain??gain
    const bus=anchor?.origin==='tail'?this.tail:anchor?.origin==='bay'?this.bay:this.cabin
    if(stereo){stereo.pan.value=pan;output.connect(stereo).connect(bus)}
    else output.connect(bus)
    let released=false
    const release=()=>{
      if(released)return
      released=true
      source.onended=null
      this.bursts.delete(source)
      this.impacts.delete(source)
      owner?.bursts?.delete(source)
      partner?.bursts?.delete(source)
      source.disconnect();filter.disconnect();gain.disconnect();distanceGain?.disconnect();stereo?.disconnect()
    }
    release.start=start
    release.end=start+duration
    release.balance=stereo?.pan
    release.volume=distanceGain?.gain
    release.event=event
    if(distanceGain&&followImpact(release.event,this,delay)){
      if(stereo)stereo.pan.value=release.event.pan
      release.volume.value=release.event.attenuation
    }
    if(restored){
      const {eventsUntil,resumePan,resumeVolume}=restored
      release.event.eventsUntil=eventsUntil
      if(release.volume&&resumeVolume!=null&&resumeVolume!==release.event.attenuation){
        release.event.resumeVolume=resumeVolume
        release.volume.setValueAtTime(resumeVolume,start)
        release.volume.setTargetAtTime(release.event.attenuation,start,.017)
      }
      if(release.balance&&resumePan!=null&&resumePan!==release.event.pan){
        release.event.resumePan=resumePan
        release.balance.setValueAtTime(resumePan,start)
        release.balance.setTargetAtTime(release.event.pan,start,.017)
      }
    }
    if(owner||pan!==undefined||resonance){
      release.fade=now=>{
        if(release.end<=now){release();return}
        if(now<=start){stopBurst(context,source);release();return}
        release.event=null
        rampGain(gain.gain,now,Math.min(.012,release.end-now))
        release.end=Math.min(release.end,now+.013)
        stopBurst(context,source,release.end)
        this.impacts.delete(source)
        release.fade=null
      }
    }
    source.onended=release
    try{
      source.start(start,offset,duration)
    }catch(error){
      release()
      if(context.state!=='running'){
        interrupted()
        return
      }
      if(!this.burstFailure){
        this.burstFailure=true
        console.warn('无法播放赛车短音效',error)
      }
      return
    }
    this.burstFailure=false
    this.bursts.set(source,release)
    if(resonance)this.impacts.add(source)
    if(owner)(owner.bursts??=new Set()).add(source)
    if(partner)(partner.bursts??=new Set()).add(source)
    return release
  }
  resumeBursts(sim,pending){
    const {clock,rivals}=sim
    const time=performance.now()
    const elapsed=Math.max(0,this.context.currentTime-this.burstTime)
    const restoredVoice=rival=>{
      if(!rival)return
      const voice=this.opponents[rivals.indexOf(rival)]
      if(voice?.rival===rival&&voice.resetSerial===rival.resetSerial)return voice
    }
    let retained=0,impactCount=0,remoteCount=0
    for(let index=0;index<pending.length;index++){
      const event=pending[index]
      limitBurst(event,this.eventDeadline)
      if(!currentBurst(event,time)||event.arrival+event.duration<=clock+elapsed+.006)continue
      if(event.anchor?.splash&&!sim.settings.wet)continue
      event.ownerVoice??=restoredVoice(event.rival)
      event.partnerVoice??=restoredVoice(event.partner)
      if(event.rival&&!event.ownerVoice||event.partner&&!event.partnerVoice)continue
      const changed=event.camera!==this.camera||event.cameraSerial!==this.cameraSerial
      const seatMoved=seatShifted(event.seat,this.seat)
      if(changed||seatMoved||event.anchor?.world||event.anchor?.wiperPhase!=null){
        if(!followImpact(event,this,event.arrival-clock-elapsed))continue
        if(changed||seatMoved)event.resumePan=event.resumeVolume=undefined
      }
      event.seat=undefined
      if(event.resonance){
        impactCount++
        if(event.rival)remoteCount++
      }
      pending[retained++]=event
    }
    pending.length=retained
    if(impactCount>0&&this.impacts.size+impactCount>(remoteCount?12:18)){
      this.reclaimSilentImpacts(impactCount,18)
      if(remoteCount)this.reclaimSilentImpacts(remoteCount)
      for(const event of pending)event.weight=event.resonance?remainingImpact(event,clock+elapsed-event.arrival):0
      pending.sort((first,second)=>Number(!!first.anchor?.echo)-Number(!!second.anchor?.echo)||second.weight-first.weight)
      const remote=[],local=[]
      let selected=0
      for(const event of pending){
        if(event.resonance){
          if(!event.weight)continue
          const capacity=event.rival?Math.min(12-remote.length,18-selected):18-selected
          if(this.impacts.size===capacity&&!event.anchor?.echo)this.makeRoomForImpact(event.weight,true,!!event.rival)
          if(this.impacts.size>=capacity)continue
          selected++
        }
        if(event.resonance&&event.rival)remote.push(event)
        else local.push(event)
      }
      pending=remote.concat(local)
    }
    let index=0
    try{
      for(;index<pending.length;index++){
        const event=pending[index]
        if(event.eventsUntil!=null&&performance.now()>event.eventsUntil)continue
        if(this.context.state!=='running'||this.interruptedBursts)break
        this.burst(event.frequency,event.level,event.duration,event.arrival-clock,event.pan,event.resonance,event.ownerVoice,event.offset,event.endFrequency,event.anchor,event.attack,event.partnerVoice,event)
      }
    }finally{
      if(index<pending.length){
        this.deferredSounds=pending.slice(index)
        for(const queued of this.deferredSounds){
          queued.scheduledAt=this.burstTime+(queued.arrival-clock)
          queued.ownerVoice=queued.partnerVoice=undefined
        }
      }
    }
  }
  localBurst(frequency,level,duration,delay,anchor,resonance=0){
    this.burst(frequency,level,duration,delay,impactPan(this.seat,anchor),resonance,undefined,undefined,undefined,anchor)
  }
  cabinBurst(frequency,level,duration,delay,anchor,inside,outside,resonance=0){
    const {cabin}=this.seat
    const position={...anchor,cabin,cabinGain:inside/outside}
    this.localBurst(frequency,level*(cabin?inside:outside),duration,delay,position,resonance)
  }
  wheelSplash(sim,wheel,wet,travel,flux,total,splash,power){
    const seat=this.seat,turn=sim.yawRate||0
    const station=axlePosition(sim.car,wheel),height=wheel.bump??0
    const speed=sim.speed-seat.offset*turn,lateral=sim.lat+seat.advance*turn
    const time=seat.mounted?emissionDelay(station-seat.advance,wheel.offset-seat.offset,height-seat.height,speed,lateral):0
    const anchor={forward:station-speed*time,right:wheel.offset-lateral*time,height,flank:wheel.side*.74,splash:true}
    const rate=clamp(travel/84),gain=power*Math.sqrt(flux/total)
    this.localBurst((wheel.front?2040:1760)+rate*1150,gain,.11+.1*splash,time-wet.entryAge,anchor)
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
      const anchor=worldAnchor(listener,axes,gap,.14/.24,45,10)
      anchor.splash=true
      this.burst(axes.tone*(1930+24*wet.travel),gain,.11+.08*power,gap/343-age,listener.pan,0,voice,undefined,undefined,anchor)
    }
  }
  gearStrike(setup,down,force,age,pan,anchor,pitch=1,owner){
    const duration=.049+setup.shiftTime*.54
    if(age>=duration)return
    const attack=clamp(1-setup.shiftTime/.29)
    const tone=(280+243*attack)*(down?.88:1)*pitch
    if(owner)this.burst(tone,force,duration,-age,pan,0,owner,undefined,undefined,anchor)
    else this.cabinBurst(tone,force,duration,-age,anchor,1,.72)
  }
  gearEngagement(sim,anchor){
    const {clock,down,force,load}=this.engagement
    this.engagement=null
    const duration=.03+.12*sim.setup.shiftTime
    const age=Math.max(0,sim.clock-clock)
    if(age>=duration||sim.speed<=0)return
    const pull=sim.car.cyl?Math.max(sim.throttle,engineBraking(sim,sim.throttle)):sim.energy?electricPower(sim.energy):0
    const gain=force*(.17+.32*Math.max(load,pull))*clamp(sim.speed/4)
    const tone=(down?176:219)*(1+.41*sim.rev)
    this.cabinBurst(tone,gain,duration,-age,anchor,1,.48)
  }
  tailPop(sim,tone,gain,duration,delay){
    const pending=this.pops??=[]
    pending.push({clock:sim.clock+delay,tone,gain,duration})
  }
  playerPops(sim){
    const pending=this.pops
    if(!pending?.length)return
    const along=tailStation(sim),lift=tailHeight(sim)
    const layout=exhaustLayout[sim.car.id]
    for(let index=pending.length-1;index>=0;index--){
      const event=pending[index],age=sim.clock-event.clock
      if(age<0)continue
      pending.splice(index,1)
      const paired=layout?.side
      for(let side=paired?-1:0;side<=1;side+=2){
        const across=layout?.offset??side*(layout?.side??0)
        const anchor=engineBurstAnchor(sim,this.seat,along,across,lift,side,'tail')
        this.localBurst(event.tone*anchor.doppler,event.gain*(paired?Math.SQRT1_2:1),event.duration,anchor.airDistance/343-age,anchor)
      }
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
      const paired=exhaustLayout[sim.car.id]?.side
      for(let side=paired?-1:0;side<=1;side+=2){
        const mount=exhaustMount(sim,voice.rival,voice.exhaustMount??={},side)
        emittedMount(voice,mount,side===1?farExhaustChannels:exhaustChannels,age)
        const range=wheelImpact(sim,voice,listener,axes,east,height,south,mount.along,mount.across,mount.lift,mount.rise,age,mount.advance,mount.drift)
        const direction=exhaustDirection(sim,side,mount.pitch,mount.roll,listener.sourceAngle,axes,listener.rayX,listener.rayY,listener.rayZ)
        const gain=(cabin?.63:1)*axes.level*clamp((65-range)/25)*(paired?Math.SQRT1_2:1)*(1+.21*direction)*(1-.32*axes.bodyShadow)
        const tone=event.tone*axes.tone*(1+.24*direction)*(1-.56*axes.bodyShadow)
        this.burst(tone,event.level*gain,event.duration,range/343-age,listener.pan,0,voice,undefined,undefined,worldAnchor(listener,axes,range,.63,65,25))
      }
    }
  }
  opponentVent(sim,voice,listener,axes,east,height,south,cabin){
    const [lag,share]=sim.setup.turbo
    const mount=emittedMount(voice,turboMount(sim.car,voice),turboMountChannels,0)
    const range=wheelImpact(sim,voice,listener,axes,east,height,south,mount.along,mount.across,mount.lift,mount.rise,0,mount.advance,mount.drift)
    const gain=(cabin?.63:1)*axes.level*clamp((48-range)/20)
    const pitch=3320+voice.rev*1380+voice.vent*560
    this.burst(pitch*axes.tone,voice.vent*(.039+.075*share)*gain,.127+.59*lag+.091*voice.vent,range/343,listener.pan,0,voice,undefined,undefined,worldAnchor(listener,axes,range,.63,48,20))
  }
  opponentTurbo(sim,voice,listener,axes,east,height,south){
    const {charger}=voice
    const blower=sim.setup.aspiration==='supercharged'
    const pressure=transmittedRoad(voice,turboChannels,blower?Math.max(voice.opening,.86*voice.blipLoad):charger.boost)
    const spool=transmittedRoad(voice,turboChannels+1,blower?voice.rev:sim.setup.gearbox==='mp4'?charger.turbine:charger.boost)
    const strength=blower?.65*blowerLevel(spool,pressure):turboLevel(spool,pressure)*2/3
    const audible=strength*voice.heardRoad.direct>.0001
    const gap=movingMount(voice,listener,axes,east,height,south,turboMount(sim.car,voice),turboMountChannels,audible)
    if(audible){
      const gain=strength*sourceLevel(sim,voice,listener,axes,gap,54,24)
      if(gain>.00005){
        const layer=voice.turbine??=this.layer('sine',listener.pan)
        const ease=this.moveSource(layer,listener.pan,voice)??voice.panEase
        const pitch=blower?blowerPitch(spool*sim.car.rpm):turboPitch(sim.setup,spool)
        this.driveTone(voice,'turbine',gain,axes.clarity*cabinClarity(sim,listener,axes,gap)*5400,pitch*listener.sourcePitch,.018,ease)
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
      let event
      for(const candidate of pending){
        if(candidate.owner===owner||candidate.paired)continue
        if(!matchingContact(candidate.hit,hit,candidate.owner?.rival??this.sim.player,owner?.rival??this.sim.player))continue
        if(candidate.hit.contact.pairId===hit.contact.pairId){event=candidate;break}
        event??=candidate
      }
      if(event){
        event.paired=true
        event.hit.partner=owner
        if(event.hit.doppler!=null&&hit.doppler!=null)event.hit.doppler=(event.hit.doppler+hit.doppler)*.5
        const priority=impactPriority(hit),previous=impactPriority(event.hit)
        const heavy=priority===2||previous===2
        if(priority>previous||priority===previous&&impactStrength(hit)>impactStrength(event.hit)){
          event.hit.speed=hit.speed
          event.hit.graze=hit.graze
          event.hit.pulse=hit.pulse
          event.hit.pitchSpeed=hit.pitchSpeed
          event.hit.age=hit.age
        }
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
    const anchor=hit.origin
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
    const peak=force*level
    if(!(peak>0))return
    const fracture=Math.max(hit.glass,hit.lens,hit.lensOnly?0:material.fracture*clamp((energy-16500)/78500))
    const composite=hit.composite??panelComposite(this.car)
    const sliding=clamp(frictionSpeed(hit.contact)/47)
    const friction=sliding*(1-.44*hit.water)
    const duration=(.12+force*(.32-composite*.14)+friction*.072)*material.decay
    const bassDuration=.14+force*.27
    const glassDuration=.17+fracture*.12-hit.glass*.06-Math.max(0,hit.lens-hit.glass)*.09
    const tail=(.14+force*.12)*(material===tyreSound?material.decay:1)
    const elapsed=this.openingBursts?0:this.context.currentTime-this.burstTime
    const cutoff=elapsed+.006
    const bassLevel=2.48*material.bass
    const ringLevel=material.volume*(1.04+friction*.22)
    const clarity=hit.clarity??1
    const glassLevel=fracture*clarity*(.42+.2*composite+hit.glass*.19)
    let bass=!hit.lensOnly&&peak*bassLevel>.0001&&bassDuration+bodyDelay>cutoff
    let panel=!hit.lensOnly&&peak*ringLevel>.0001&&duration+delay+.007>cutoff
    let glass=peak*glassLevel>.0001&&glassDuration+delay+.022>cutoff
    let dryLayers=Number(bass)+Number(panel)+Number(glass)
    if(owner)this.reclaimSilentImpacts(dryLayers)
    if(owner&&dryLayers&&this.impacts.size+dryLayers>12){
      const levelNow=(scale,duration,delay)=>remainingImpact({level:peak*scale,duration,attack:.003,rival:owner},elapsed-delay)
      const layers=[]
      if(bass)layers.push({name:'bass',weight:levelNow(bassLevel,bassDuration,bodyDelay)})
      if(panel)layers.push({name:'panel',weight:levelNow(ringLevel,duration,delay+.007)})
      if(glass)layers.push({name:'glass',weight:levelNow(glassLevel,glassDuration,delay+.022)})
      layers.sort((first,second)=>second.weight-first.weight)
      if(this.impacts.size===12)this.makeRoomForImpact(layers[0].weight/Math.sqrt(1+this.impacts.size*.17))
      const free=12-this.impacts.size
      if(free<=0)return
      layers.length=free
      bass=layers.some(layer=>layer.name==='bass')
      panel=layers.some(layer=>layer.name==='panel')
      glass=layers.some(layer=>layer.name==='glass')
      dryLayers=free
    }
    const capacity=(owner?12:18)-this.impacts.size-dryLayers
    if(owner&&capacity<0)return
    if(owner)hit.airDistance=distance
    const mix=owner?clamp((45-distance)/18):1
    const reflections=hit.lensOnly||capacity<=0||!mix?null:impactEcho(this.sim,hit,this.seat,!!owner)?.filter(echo=>tail+.007+echo.delay>cutoff&&peak*mix*echo.level*material.volume>.0001)
    if(reflections?.length>capacity){
      reflections.sort((first,second)=>second.level-first.level)
      reflections.length=capacity
    }
    const layers=dryLayers+(reflections?.length||0)
    if(!layers||!this.reserveImpactLayers(layers,owner))return
    if(reflections?.length&&!this.listenerAxis)this.positionListener(this.sim,this.seat.cabin,true,false)
    const occupied=this.openingBursts?Math.min(18,this.openingImpacts):this.impacts.size
    const gain=peak/Math.sqrt(1+occupied*.17)
    const resonance=(1+hit.nose*.13)*clamp((1350/mass)**.24,.85,1.24)
    const tone=resonance*(hit.doppler??1)
    const bodyPan=owner?pan:pan*0.42
    const naturalRing=(820+composite*460)*resonance*material.ring*Math.sqrt(clarity)
    const ring=naturalRing*(hit.doppler??1)
    if(bass)this.burst(224*(owner?tone:resonance)*material.bass,gain*bassLevel,bassDuration,bodyDelay,bodyPan,.86,owner,undefined,undefined,anchor&&!owner?{...anchor,body:true}:anchor,undefined,partner)
    if(panel)this.burst(ring,gain*ringLevel,duration,delay+.007,pan,1.15,owner,undefined,undefined,anchor,undefined,partner)
    if(glass){
      const brightness=(3310+composite*2540+Math.max(hit.glass*1790,hit.lens*2690))*tone*clarity/(1+distance/46)
      const intensity=gain*glassLevel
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
      if(owner){echo.anchor.direct=anchor;echo.anchor.mix=mix}
      this.burst(frequency,gain*mix*echo.level*material.volume,tail,.007+echo.delay,echo.pan,.91,owner,undefined,undefined,echo.anchor,undefined,partner)
    }
  }
  releaseBursts(viewChange=false,seatMoved=false){
    const now=this.context.currentTime
    for(const [source,release] of this.bursts){
      if(viewChange||seatMoved){
        if(release.end<=now){release();continue}
        if(!release.fade)continue
        if(positionBurst(release,this,now,true))continue
        if(release.start<now){release.fade(now);continue}
      }
      stopBurst(this.context,source)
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
    voice.aeroClock=undefined
    voice.gridRev=undefined
  }
  releaseOpponent(voice,fade=true){
    if(!voice)return
    const now=this.context.currentTime
    this.releaseOpponentLayers(voice,fade)
    if(voice.bursts)for(const source of voice.bursts){
      const release=this.bursts.get(source)
      if(release.end<=now){release();continue}
      if(fade&&release.start<now&&this.context.state==='running'){
        release.fade?.(now)
        continue
      }
      stopBurst(this.context,source)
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
      if(!voice)continue
      voice.scrape?.release();voice.scrape=null
      voice.brake?.release();voice.brake=null
    }
    for(const side of this.sides){
      side.whistle?.release();side.whistle=null
      side.pavers?.release();side.pavers=null
      side.pressureRoad?.release();side.pressureRoad=null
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
    for(const voices of [owner.rims,owner.flatSpots,owner.sidewalls,owner.leaks,owner.pressureRoad]){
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
    const system=sim.setup.brakes,diameter=system.discs?.[index/2]
    const port=wheelContact(this.body,left).disc??={},starboard=wheelContact(this.body,right).disc??={}
    discSound(port,left,system,speed,diameter,sim.clock)
    discSound(starboard,right,system,speed,diameter,sim.clock)
    const force=port.strength+starboard.strength
    const key=index?'rearBrakes':'brakes'
    if(!force){
      if(this[key])this.set(this[key].gain,0,left.handLocked||right.handLocked||speed<1?.011:.033)
      return
    }
    const share=port.strength/force,other=starboard.strength/force
    const heat=share*port.heat+other*starboard.heat
    const fade=share*port.fade+other*starboard.fade
    const friction=Math.sqrt(clamp(force/(sim.car.mass*9.81)))
    const pan=this.seat.mounted?share*this.hubPan[index]+other*this.hubPan[index+1]:.76*(other-share)
    const layer=this[key]??=this.layer('noise',pan,'bandpass',5.1)
    if(layer.balance)this.set(layer.balance,pan)
    const tone=share*port.tone+other*starboard.tone
    this.mix(layer,friction*(.053+.076*(1-pace)+.063*heat+.056*fade),tone)
  }
  handBrakeSound(sim,wheel){
    const state=wheelContact(this.body,wheel)
    const previous=state.turnSpeed
    const locked=wheel.handLocked&&wheel.load>0&&!wheel.airborne
    state.turnSpeed=locked||wheel.airborne||!(wheel.load>0)?0:treadSpeed(wheel,0)
    if(!state.linked)state.nextLock=0
    if(!locked||!state.linked||!(previous>2)||state.groundShare<1||sim.clock<(state.nextLock??0))return
    state.nextLock=sim.clock+.085
    const system=sim.setup.brakes
    const travel=discSpeed(wheel,previous,system.discs?.[1])
    const heat=clamp(wheel.brakeTemp/system.fade),fade=brakeFade(system,wheel)
    const film=clamp(wheel.rotorFilm||0)
    const energy=wheel.rotorLoss>0?wheel.rotorLoss/120:.5*(wheel.staticLoad/9.81*.046+6)*previous**2
    const level=Math.sqrt(clamp(energy/12000)*clamp(wheel.load/wheel.staticLoad))*(1-.16*film)
    this.cabinBurst(brakeTone(travel*2,heat,fade,film),level,.037+.025*heat,0,hubAnchor(sim.car,wheel,.76),.074,.11)
  }
  wheelNoise(sim,index,load,cabin,fresh){
    const wheel=sim.wheels[index]
    if(!wheel.front)this.handBrakeSound(sim,wheel)
    const pulse=this.pulse??={}
    wheelPulses(pulse,sim.settings,wheel,load)
    const pressure=sim.settings.damage===false?1:Math.sqrt(1-clamp(wheel.pressureLoss||0,0,.84))
    this.rollingPulse(sim,index,this.rims,pulse.rim*(cabin?.089:.063),pulse.rate,wheel.front?472:382)
    this.rollingPulse(sim,index,this.flatSpots,pulse.flat*(cabin?.134:.084),pulse.rate,wheel.front?163:132,this,undefined,pulse)
    this.rollingPulse(sim,index,this.sidewalls,pulse.flex*(cabin?.113:.071),pulse.rate,(wheel.front?105:89)*pressure)
    const leak=escapingAir(sim.settings,wheel,Math.abs(wheel.rollingSpeed??wheel.hubSpeed??sim.speed))
    if(leak||this.leaks?.[index]){
      const pan=this.seat.mounted?this.hubPan[index]:wheel.side*.73
      this.leakNoise(this,index,sim.clock,leak*(cabin?.041:.068),2750+2400*leak,pan)
    }
    const strike=rimImpact(this.body,sim,wheel,load,fresh)
    if(strike)this.cabinBurst(wheel.front?1480:1110,strike,.064,0,hubAnchor(sim.car,wheel,.73),.25,.18,2.3)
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
        const anchor={wiperPhase:parked?0:.5}
        this.burst((parked?328:514)*(.28+.72*remaining),(.135-.056*wet)*remaining**2,Math.max(.007,.071-age),0,
          wiperPan(sim,anchor.wiperPhase),0,undefined,undefined,undefined,anchor)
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
  releaseStand(side){
    const crowd=side.spectators
    if(!crowd)return
    crowd.voices.release();crowd.whistles.release();crowd.roof?.release()
    side.spectators=null
  }
  releaseCrowd(){
    for(const side of this.sides)this.releaseStand(side)
    this.arena=null;this.crowd=null
  }
  clearRecovery(){
    this.resumeInFlight=null
    this.resumeRequested=null
    clearTimeout(this.resumeRetryTimer)
    this.resumeRetryTimer=null
    this.resumeRetryCount=0
    this.sinkRetryUsed=false
    if(!this.waitingGesture)return
    this.waitingGesture=false
    for(const type of recoveryInputs)window.removeEventListener(type,this.onGesture,true)
  }
  recovered(){
    if(this.closed||audio!==this)return
    this.clearRecovery()
    if(!requested||this.sleeping||globalThis.document?.hidden)this.sleep()
  }
  silenceForReset(duration,now=this.context.currentTime,savePending=false){
    if(this.muteAt==null){
      rampGain(this.master.gain,now,duration)
      this.targets.set(this.master.gain,0)
      this.muteAt=now+duration
      for(const [source,release] of this.bursts){
        if(release.end<=now){release();continue}
        if(release.start<now)continue
        stopBurst(this.context,source)
        if(!savePending)release()
      }
    }
    if(this.idleTimer===null){
      const timer=setTimeout(()=>{
        if(this.idleTimer!==timer)return
        this.idleTimer=null
        if(this.sleepAfterFade)this.sleep()
        else if(this.muteAt!=null)this.interrupt()
      },45)
      this.idleTimer=timer
    }
    return now>=this.muteAt
  }
  deviceInterrupted(){
    const {sim}=this
    if(sim&&sameSession(this,sim))rememberSilentFrame(sim,this,0,this.context.currentTime,'interrupted')
    this.interrupt()
  }
  interrupt(){
    this.gridCue?.()
    this.cautionCue?.()
    this.finishCue?.()
    this.greenCue?.()
    this.blueCue?.()
    this.finalLapCue?.()
    this.clearTrafficWarning()
    this.fuelCue?.()
    this.brakeWarningCue?.()
    this.engineThermalCue?.()
    this.lastCaution='';this.cautionUntil=null
    this.leverCue=null;this.leverHeld=undefined;this.leverClock=undefined
    this.reverseCue=null;this.reverseSelected=undefined;this.reverseSelectedAt=undefined
    this.clearRecovery()
    const now=this.context.currentTime
    if(this.pauseTail){
      const {start,fade,events}=this.pauseTail
      const played=clamp(now-start,0,fade),decay=Math.exp(-played/.017)
      for(const event of events){
        event.arrival-=played
        if(event.resumePan!=null)event.resumePan=event.pan+(event.resumePan-event.pan)*decay
        if(event.resumeVolume!=null)event.resumeVolume=event.attenuation+(event.resumeVolume-event.attenuation)*decay
      }
      this.pauseTail=null
    }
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
    this.listenerFrame=this.listenerAxis=null
    this.body={};this.pendingContacts=null;this.pops=null;this.engagement=null
    this.deferredSounds=this.interruptedBursts=this.openingBursts=this.restoringSources=null
    this.burstTime=undefined
    this.eventDeadline=this.eventStart=undefined
  }
  wake(gesture=false,trusted=gesture&&globalThis.navigator?.userActivation?.isActive===true){
    if(audio!==this||!requested||this.closed||this.context.state==='closed'||globalThis.document?.hidden)return
    if(this.idleTimer!==null&&this.muteAt==null){
      clearTimeout(this.idleTimer)
      this.idleTimer=null
    }
    this.sleepAfterFade=false
    if(this.engine&&this.muteAt!=null&&this.context.currentTime>=this.muteAt)this.interrupt()
    this.sleeping=false
    if(this.context.state==='running'&&!this.suspending){
      this.clearRecovery()
      return
    }
    if(this.engine)this.deviceInterrupted()
    if(!this.waitingGesture){
      this.waitingGesture=true
      for(const type of recoveryInputs)window.addEventListener(type,this.onGesture,true)
    }
    if(this.suspending&&!gesture)return
    const previous=this.resumeInFlight
    if(previous&&(!trusted||previous.trusted&&(previous.retried||performance.now()-previous.since<800)))return
    if(this.resumeRequested!=null&&!gesture)return
    clearTimeout(this.resumeRetryTimer)
    this.resumeRetryTimer=null
    if(gesture)this.resumeRetryCount=0
    this.resumeRequested=this.suspending&&this.context.state==='running'?'suspended':this.context.state
    this.resume(trusted,!!previous?.trusted)
  }
  resumeNeeded(){
    return audio===this&&requested&&!this.closed&&!this.sleeping&&!this.sleepAfterFade&&
      !globalThis.document?.hidden&&this.context.state!=='closed'
  }
  retryResume(){
    if(!this.resumeNeeded()||this.resumeRetryTimer!==null||this.resumeRetryCount>=2)return
    const delay=this.resumeRetryCount===0?250:800
    this.resumeRetryCount++
    const timer=setTimeout(()=>{
      if(this.resumeRetryTimer!==timer)return
      this.resumeRetryTimer=null
      if(this.resumeNeeded()){
        this.resumeRequested=null
        this.wake()
      }
    },delay)
    this.resumeRetryTimer=timer
  }
  async resume(trusted,retried){
    if(!this.resumeNeeded())return
    const attempt=this.resumeInFlight={trusted,retried,since:performance.now()}
    try{
      await this.context.resume()
    }catch(error){
      if(attempt!==this.resumeInFlight)return
      this.resumeInFlight=null
      if(this.context.state==='closed')this.close()
      else if(this.context.state==='running')this.recovered()
      else if(canRetryAudio(error)){
        if(!requested)this.resumeRequested=null
        else this.retryResume()
      }else this.resumeRetryCount=0
      return
    }
    if(attempt!==this.resumeInFlight)return
    this.resumeInFlight=null
    if(this.context.state==='running')this.recovered()
    else if(this.context.state==='closed')this.close()
    else if(!requested)this.resumeRequested=null
    else this.retryResume()
  }
  async sleep(){
    if(this.closed)return
    clearTimeout(this.idleTimer)
    this.sleeping=true;this.sleepAfterFade=false;this.idleTimer=null
    this.interrupt()
    if(this.context.state!=='running'||this.suspending)return
    this.suspending=true
    try{await this.context.suspend?.()}catch{
      if(this.context.state==='closed')this.close()
    }
    this.suspending=false
    if(this.idleTimer===null&&this.resumeNeeded())this.wake()
  }
  idle(immediate=false,paused=false,finished=false){
    this.gridCue?.()
    this.cautionCue?.()
    this.finishCue?.()
    this.greenCue?.()
    this.blueCue?.()
    this.finalLapCue?.()
    this.clearTrafficWarning()
    this.fuelCue?.()
    this.brakeWarningCue?.()
    this.engineThermalCue?.()
    this.leverCue?.();this.leverCue=null
    this.reverseCue?.();this.reverseCue=null
    if(this.closed||this.sleeping||(!immediate&&this.sleepAfterFade))return
    this.clearRecovery()
    const pauseTime=this.context.currentTime
    const fade=!immediate&&!this.prepared&&this.engine&&this.context.state==='running'
    if(fade)this.silenceForReset(pauseFade,pauseTime,paused)
    if((immediate||paused)&&this.sim&&sameSession(this,this.sim)){
      const reason=immediate?'background':fade?'pause':'interrupted'
      rememberSilentFrame(this.sim,this,reason==='pause'?pauseFade:0,pauseTime,reason)
    }
    if(fade&&paused)for(const release of this.bursts.values())if(release.start>=pauseTime)release()
    this.sim=null;this.enabled=false
    if(finished&&!immediate&&this.context.state==='running'){
      // The result menu fades the driving bus immediately. Let the short
      // finish cue run on its own bus before suspending the context.
      const cueLength=playChime(this,'finishCue',this.context.destination,[784,1047,1319],.09,.045)
      if(cueLength){
        clearTimeout(this.idleTimer)
        this.sleepAfterFade=true
        const timer=setTimeout(()=>{
          if(this.idleTimer===timer)this.sleep()
        },Math.round((cueLength+.05)*1000))
        this.idleTimer=timer
        return
      }
    }
    if(!fade||this.context.state!=='running'){this.sleep();return}
    this.sleepAfterFade=true
  }
  close(){
    if(this.closed)return
    this.closed=true
    this.sleepAfterFade=false
    this.context.removeEventListener?.('statechange',this.onStateChange)
    this.context.removeEventListener?.('sinkchange',this.onSinkChange)
    if(this.context.state==='closed'&&!this.failed)this.deviceInterrupted()
    else this.interrupt()
    if(requested&&audio===this&&!globalThis.document?.hidden)armInitializationRetry(true)
    this.master.disconnect()
    this.noise=null;this.waves=null;this.rivalWaves=null;this.flatWave=null;this.rimWave=null;this.hydraulics=null
    closeAudioContext(this.context)
  }
  opponentWheel(sim,voice,wheel,load,listener,axes,east,height,south,tread,pressureLevel){
    const pulse=this.pulse??={},corner=wheel.corner
    wheelPulses(pulse,sim.settings,wheel,load)
    const loss=clamp(wheel.pressureLoss||0,0,.84)
    pulse.pressureLevel=pressureLevel
    pulse.pressureTone=pressureLevel?pressureTone(tread,loss):0
    pulse.surface=wheel.bump||0
    pulse.flexTone=pulse.flex*Math.sqrt(1-loss)
    transmittedWheel(voice,corner,pulse,escapingAir(sim.settings,wheel,Math.abs(voice.rival.speed)),hubHeight(wheel),wheel.bumpVelocity||0)
    const pressure=voice.pressureRoad?.[corner]
    if(pulse.pressureLevel>0&&voice.heardRoad.direct){
      const gap=movingSource(listener,axes,east,height,south,axlePosition(sim.car,wheel),wheel.offset,pulse.surface,pulse.rise)
      const gain=sourceLevel(sim,voice,listener,axes,gap)*pulse.pressureLevel
      const layers=voice.pressureRoad??=[]
      const layer=layers[corner]??=this.layer('noise',listener.pan,'bandpass',1.18)
      this.moveSource(layer,listener.pan,voice)
      this.mix(layer,gain,axes.clarity*listener.sourcePitch*pulse.pressureTone,undefined,.023)
      layer.until=sim.clock+.24
    }else if(pressure){
      this.set(pressure.gain,0,.018)
      if(sim.clock>=pressure.until){pressure.release();voice.pressureRoad[corner]=null}
    }
    const {rim,flex,flat,leak,hub,rate:rotation}=pulse
    if(!rim&&!flex&&!flat&&!leak&&!voice.rims?.[corner]&&!voice.flatSpots?.[corner]&&!voice.sidewalls?.[corner]&&!voice.leaks?.[corner])return
    const gap=movingSource(listener,axes,east,height,south,axlePosition(sim.car,wheel),wheel.offset,hub,pulse.rise)
    const doppler=listener.sourcePitch,volume=sourceLevel(sim,voice,listener,axes,gap)
    const clarity=axes.clarity
    const rate=doppler*rotation
    if(rim||voice.rims?.[corner])this.rollingPulse(sim,corner,voice.rims??=[],volume*rim*.063,rate,clarity*doppler*(wheel.front?472:382),voice,listener.pan)
    if(flat||voice.flatSpots?.[corner])this.rollingPulse(sim,corner,voice.flatSpots??=[],volume*flat*.084,rate,clarity*doppler*(wheel.front?163:132),voice,listener.pan,pulse)
    if(flex||voice.sidewalls?.[corner])this.rollingPulse(sim,corner,voice.sidewalls??=[],volume*flex*.071,rate,clarity*doppler*(wheel.front?105:89)*(flex?pulse.flexTone/flex:1),voice,listener.pan)
    this.leakNoise(voice,corner,sim.clock,volume*leak*.068,clarity*doppler*(2750+2400*leak),listener.pan)
  }
  opponentMotor(sim,voice,listener,axes,east,height,south,direct,detail,front,active,rotation){
    const power=transmittedRoad(voice,front?9:18,active)
    const tone=transmittedRoad(voice,front?10:11,active*rotation)
    const shared=voice.rival.energy.road?.shared
    const lift=transmittedRoad(voice,front?19:rearMotorHeight,active*(shared?voice.meshHeight:axleHeight(voice.rival.wheels,front?0:2)))
    const name=front?'frontMotor':'motor'
    if(power>0&&direct>0){
      const station=shared?voice.meshStation:sim.car.base*(front?.5:-.5)
      const gap=movingSource(listener,axes,east,height,south,station,0,lift/power)
      const motor=voice[name]??=this.layer('triangle',listener.pan)
      const ease=this.moveSource(motor,listener.pan,voice)??voice.panEase
      const volume=sourceLevel(sim,voice,listener,axes,gap)*power*.39
      this.driveTone(voice,name,volume,detail*axes.clarity*cabinClarity(sim,listener,axes,gap)/(1+gap/60),listener.sourcePitch*tone/power,.022,ease)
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
      voice.gearClock=Math.max(voice.gearClock??clock,clock)
    }
    if(direct>0&&load>0){
      const gap=movingSource(listener,axes,east,height,south,station,0,lift)
      const doppler=listener.sourcePitch
      const level=shifted||gap<45?sourceLevel(sim,voice,listener,axes,gap):0
      const {shiftTime,shiftTorque}=sim.setup
      if(shifted&&shiftTime>0){
        const force=(.16+.18*(1-shiftTorque))*(.64+.36*clamp(load))
        this.gearStrike(sim.setup,gear<previous,force*level,Math.max(0,voice.arrival-clock),listener.pan,worldAnchor(listener,axes,gap),axes.clarity*doppler,voice)
      }
      if(pitch>0&&gap<45){
        const layer=voice.gearbox??=this.layer('triangle',listener.pan)
        const ease=this.moveSource(layer,listener.pan,voice)??voice.panEase
        const gain=(this.profile.competition?.013:.004)*level*load*clamp((45-gap)/18)
        this.driveTone(voice,'gearbox',gain,axes.clarity*cabinClarity(sim,listener,axes,gap)*3700,doppler*pitch,.022,ease)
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
    const heave=this.seat.mounted?sim.heave??0:0
    const liftX=frame.upX*heave,liftY=frame.upY*heave,liftZ=frame.upZ*heave
    const heading=this.seat.mounted?cabinAxes(frame,sim.pitch??0,sim.roll??0,yaw):yaw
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
    listenerAxis.cabin=cabin
    listenerAxis.east=earEast;listenerAxis.south=earSouth;listenerAxis.height=earHeight
    listenerAxis.forwardX=frame.forwardX;listenerAxis.forwardY=frame.forwardY;listenerAxis.forwardZ=frame.forwardZ
    listenerAxis.upX=frame.upX;listenerAxis.upY=frame.upY;listenerAxis.upZ=frame.upZ
    listenerAxis.worldX=sim.x+frame.deltaX;listenerAxis.worldY=sim.y+frame.deltaY;listenerAxis.worldZ=sim.z+frame.deltaZ
    listenerAxis.progress=sim.progress+this.seat.along;listenerAxis.side=sim.side+this.seat.across
    listenerAxis.velocityX=velocityX;listenerAxis.velocityY=velocityY;listenerAxis.velocityZ=velocityZ
    listenerAxis.yaw=heading;listenerAxis.pitch=frame.pitch;listenerAxis.roll=frame.roll
    listenerAxis.pitchRate=frame.pitchRate;listenerAxis.rollRate=frame.rollRate
    listenerAxis.turn=sim.yawRate||0;listenerAxis.spread=343**2-velocityX**2-velocityY**2-velocityZ**2
    return resumed
  }
  nearby(sim,cabin,fresh,changed,pausedAt,sources){
    const {car,rivals}=sim
    alignOpponentSources(this.opponents,rivals)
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
      if(!saved)voice.tones=null
      voice.rival=rival;voice.resetSerial=rival.resetSerial;voice.positionTime=sim.clock
      voice.station=rival.distance;voice.side=rival.side;voice.velocity=rival.speed;voice.lateral=rival.sideSpeed
      const here=rival.road,{rx:rightX,rz:rightZ,bank,grade}=here
      const roadX=here.x+rightX*rival.side-sim.x,roadZ=here.z+rightZ*rival.side-sim.z
      const roadY=here.y-bank*rival.side-sim.y
      const deltaX=roadX-frame.deltaX,deltaZ=roadZ-frame.deltaZ,deltaY=roadY-frame.deltaY
      const squared=deltaX*deltaX+deltaZ*deltaZ+deltaY*deltaY
      const audible=squared<=reach
      const inRange=audible||(deltaX-aheadX)**2+(deltaY-aheadY)**2+(deltaZ-aheadZ)**2<=reach
      const trailing=(voice.engine||saved)&&sim.clock<=voice.audibleUntil
      if(!inRange&&!trailing){
        voice.lastClock=undefined
        if(!voice.engine)continue
        this.releaseOpponentLayers(voice)
        continue
      }
      const reset=voice.lastClock===undefined
      const rub=scrapeSound(sim,rival,scrapeContact(sim,rival))
      const hits=collisionEvents(voice,sim,rival,fresh||reset||!inRange,inRange&&saved?pausedAt:undefined,rub)
      if(!voice.engine||voice.car!==car)this.gridVoice(voice,car,index)
      const {engine,wake}=voice
      const paired=exhaustLayout[car.id]?.side
      if(inRange)voice.audibleUntil=sim.clock+.65
      const sourceX=rightZ*rival.speed+rightX*rival.sideSpeed
      const sourceZ=-rightX*rival.speed+rightZ*rival.sideSpeed
      const sourceY=grade*rival.speed-bank*rival.sideSpeed
      const radial=sourceX*deltaX+sourceY*deltaY+sourceZ*deltaZ
      const spread=343**2-sourceX**2-sourceY**2-sourceZ**2
      const entering=fresh||reset||!Number.isFinite(voice.lastClock)||sim.clock-voice.lastClock>.4
      const newContact=entering&&!(pausedAt!=null&&saved&&voice.contactWheels&&voice.contactWheels===saved.contactWheels)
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
      if(sim.setup.active){
        const heardTrim=transmittedRoad(voice,aeroTrimChannel,rival.trim||0)
        const heardBrake=transmittedRoad(voice,aeroBrakeChannel,rival.airbrake||0)
        const motion=wingMotion(voice,heardTrim,heardBrake,voice.arrival,entering||changed)
        if(motion&&direct&&range<40+margin){
          const gap=movingSource(listenerAxis,axes,heardX,heardY,heardZ,-car.base*.43,0,car.height*.57)
          const gain=sourceLevel(sim,voice,listenerAxis,axes,gap,40,16)*.041
          this.wingServo(voice,motion,Math.hypot(heardEast,heardRise,heardSouth),gain,listenerAxis.pan,listenerAxis.sourcePitch,axes.clarity)
        }else if(voice.aero&&(!direct||range>=40+margin||motion===0||this.clock>=voice.aeroUntil)){
          this.wingServo(voice,0,0,0,0)
        }
      }
      const impactAxes=this.impactAxes??={}
      if(!fresh||pausedAt!=null){
        if(voice.vent>.045)this.opponentVent(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,cabin)
        if(this.profile.competition&&(voice.exhaustCut||voice.exhaustLift||voice.pops?.length)){
          this.opponentPop(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,cabin)
        }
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
          hit.origin=worldAnchor(listenerAxis,impactAxes,range)
          this.collision(hit,listenerAxis.pan,range,amplitude,voice)
        }
      }
      const gain=((car.cyl?.025:0)+rev*engineLevel)*(paired?Math.SQRT1_2:1)
      const detail=car.cyl?530+rev*1690:4200
      const ignitionOffset=(index+1)*(Math.sqrt(5)-1)*.5
      const cycleTime=this.context.currentTime
      for(let bank=0;bank<(paired?2:1);bank++){
        const layer=bank?voice.rightExhaust:engine
        let enginePan=pan,engineRange=range,engineShift=doppler,engineGain=level,exhaust=0,engineClarity=clarity
        if(car.cyl){
          engineRange=movingExhaust(sim,voice,listenerAxis,axes,heardX,heardY,heardZ,paired?2*bank-1:0)
          enginePan=listenerAxis.pan
          engineShift=listenerAxis.sourcePitch
          engineGain=sourceLevel(sim,voice,listenerAxis,axes,engineRange)*(1-.32*axes.bodyShadow)
          engineClarity=axes.clarity*(1-.56*axes.bodyShadow)*cabinClarity(sim,listenerAxis,axes,engineRange)
          exhaust=listenerAxis.sourceAngle
        }
        const pitchEase=this.moveSource(layer,enginePan,voice)??panEase
        const pitch=rev*car.rpm/60*engineShift*(car.cyl?0.5:4)
        this.engineTone(voice,layer,bank,ignitionOffset,engineGain*gain*(1+.21*exhaust),detail*engineClarity*(1+.24*exhaust)/(1+engineRange/60),pitch,.033,cycleTime,pitchEase)
      }
      const resumedGear=saved&&saved.heardGear!=null
      if(saved&&pausedAt==null)voice.gearClock=sim.clock
      this.opponentGearbox(sim,voice,listenerAxis,axes,heardX,heardY,heardZ,direct,entering&&!resumedGear)
      if(voice.charger||sim.setup.aspiration==='supercharged')this.opponentTurbo(sim,voice,listenerAxis,axes,heardX,heardY,heardZ)
      const energy=rival.energy
      if(energy){
        const driving=electricPower(energy),recovering=recoveredPower(energy)
        const split=electricSplit(rival,driving,recovering,voice),shared=energy.road?.shared
        const share=shared?0:split
        if(energy.type!=='EV'){
          const frontSpeed=share||shared?axleSpeed(rival,0):0,rearSpeed=share<1?axleSpeed(rival,2):0
          const shaftFront=energy.frontSplit??sim.setup.drivenFront
          const shaftSpeed=shaftFront*frontSpeed+(1-shaftFront)*rearSpeed
          if(shared)voice.rearHarmonics=12-4*recovering/(driving+recovering||1)
          driveMotorSpeeds(voice,rival,frontSpeed,rearSpeed,voice.motorRatio,shaftSpeed)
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
        const travel=load?Math.hypot(forward-wheel.offset*yawRate,centerSlide+wheel.arm*yawRate):0
        const support=load*(sim.settings.wet?1-(wheel.hydro||0):1)
        const tread=treadSpeed(wheel,travel),rolling=clamp(tread/20)*support
        const baseGain=.25*rolling*(.013+.026*clamp(tread/84))
        const drag=rollingGain(sim.settings,wheel)
        const extraPower=(drag-1)*(drag+1)
        const pressureLevel=baseGain*Math.sqrt(pressurePowerShare*extraPower)
        if(pressureLevel||wheel.rimDamage>.12||wheel.leakRate>0||wheel.flatSpot>.025||voice.wheelHistory?.[corner]){
          this.opponentWheel(sim,voice,wheel,load,listenerAxis,axes,heardX,heardY,heardZ,tread,pressureLevel)
        }
        const strength=touchdown(voice,wheel,sim.clock,newContact)
        const strike=rimImpact(voice,sim,wheel,load,newContact)
        if(strike&&inRange){
          const gap=wheelImpact(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,axlePosition(car,wheel),wheel.offset,wheel.bump??0,wheel.bumpVelocity)
          const volume=(cabin?.63:1)*.18*strike*clamp((95-gap)/40)*impactAxes.level
          this.burst(impactAxes.tone*(wheel.front?1480:1110),volume,.064,gap/343,listenerAxis.pan,2.3,voice,undefined,undefined,worldAnchor(listenerAxis,impactAxes,gap))
        }
        const limit=suspensionLimit(voice,wheel,sim)
        const strikeLevel=Math.max(strength,limit)
        if(strikeLevel>landingStrike){
          landingStrike=strikeLevel;landingWheel=wheel
          landingRebound=limit>=strength&&wheel.compression<0
        }
        const axle=axlePosition(car,wheel)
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
          brakeTravel+=wheel.brakeHeat*tread
        }
        let wet=null
        if(sim.settings.wet){
          const states=voice.wetWheels??=[]
          wet=states[wheel.corner]??={}
          const wetReset=entering&&!(saved&&states===saved.wetWheels)
          wetWheel(wet,wheel,travel,load,spin,loose,sim.clock,wetReset,sim.path.track,sim.settings.wear)
          wet.volume=0
          if(!newContact&&squared<waterReach&&(wet.influx||wet.landing)){
            wet.volume=Math.max(wet.influx,52*wet.landing**2)
            wet.travel=travel
            plunge+=wet.volume
            entrySpeed+=wet.volume*travel
            landing=Math.max(landing,wet.landing)
          }
          if(wet.spray){
            const pace=clamp(spraySpeed(wheel,travel,wet)/84)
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
        const friction=voice.friction??={}
        tyreFriction(friction,sim,wheel,travel,spin,rival,forward,centerSlide)
        const slip=friction.scrub
        treadMotion+=rolling*tread;treadWeight+=rolling
        const locking=friction.locking
        let wheelGain=baseGain*Math.sqrt(1+(1-pressurePowerShare)*extraPower)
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
        this.burst(impactAxes.tone*(landingWheel.front?390:305)*(landingRebound?1.68:1),volume,landingRebound?.083:.134,gap/343,listenerAxis.pan,0,voice,undefined,undefined,worldAnchor(listenerAxis,impactAxes,gap,.085/.14,34,14))
        voice.nextKerb=sim.clock+.074
      }
      if(newContact)voice.nextKerb=sim.clock
      if(kerbWheel&&sim.clock>=voice.nextKerb&&!hits?.some(hit=>!hit.lensOnly||hit.graze)){
        const axle=axlePosition(car,kerbWheel)
        const gap=wheelImpact(sim,voice,listenerAxis,impactAxes,deltaX,deltaY,deltaZ,axle,kerbWheel.offset,kerbWheel.bump??0,kerbWheel.bumpVelocity)
        const direction=listenerAxis.pan
        const volume=(cabin?.085:.14)*kerbStrike*clamp((34-gap)/14)*impactAxes.level
        this.burst(impactAxes.tone*(kerbWheel.front?612:458),volume,.07,gap/343,direction,0,voice,undefined,undefined,worldAnchor(listenerAxis,impactAxes,gap,.085/.14,34,14))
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
      if(this.engine)this.deviceInterrupted()
      rememberSilentFrame(sim)
      this.wake()
      return
    }
    const {car,settings,rev,throttle,gear,shift,impact,clock}=sim
    const cabin=settings.cam===1,speed=Math.abs(sim.speed),pace=clamp(speed/84)
    const fresh=!sameSession(this,sim)
    if(this.prepared&&(this.prepared!==sim||this.car!==car))this.interrupt()
    if(fresh&&this.engine&&!this.prepared){
      this.wake()
      this.enabled=false
      if(this.engine&&!this.silenceForReset(.009)){
        rememberSilentFrame(sim,null,0,undefined,'fade')
        return
      }
    }
    const elapsed=fresh?0:Math.min(.15,clock-this.clock)
    this.clock=clock
    let pausedAt,sources,savedListener,savedDrive,savedContacts,savedWet,savedRoad,savedSeat
    if(fresh){
      const pause=silentFrames.get(sim)
      const restoring=resumableFrame(pause,sim)&&!pause.muted
      this.wake()
      if(this.prepared)this.prepared=null
      else{
        if(this.engine)this.interrupt()
        try{
          this.createLayers(car)
        }catch(error){
          this.fail(error)
          return
        }
      }
      if(this.context.state!=='running'){
        this.interrupt()
        rememberSilentFrame(sim)
        this.wake()
        return
      }
      if(restoring){
        sources=pause.sources
        if(sources)alignOpponentSources(sources,sim.rivals)
        savedListener=pause.listener
        savedSeat=pause.seat
        savedDrive=pause.drivetrain
        savedContacts=pause.contactWheels
        savedWet=pause.wetSides
        savedRoad=pause.roadSides
        if(canResumeEvents(pause)){
          this.deferredSounds=resumableBursts(pause,sim)
          if(this.deferredSounds?.length)this.restoringSources=sources
          this.eventDeadline=pause.eventsUntil
          this.eventStart=Infinity
          if(pause.damage||clock>pause.clock)pausedAt=pause.clock
        }
      }
      queuedFrame=null
      silentFrames.set(sim,null)
      this.arena=sim.path;this.crowd=spectatorField(sim.path)
      this.sim=sim;this.resetSerial=sim.resetSerial;this.enabled=true;this.nextPop=savedDrive?.nextPop??0;this.blip=0
      this.pops=savedDrive?.pops
      this.engagement=savedDrive?.engagement
      this.fuelCut=savedDrive?.fuelCut??0
      this.coastLoad=savedDrive?.coastLoad??0
      this.shiftLeft=savedDrive?.shiftLeft??0
      this.shiftTorque=savedDrive?.shiftTorque
      this.blipLoad=savedDrive?.blipLoad??0
      if(pause?.damage&&savedDrive)Object.assign(this.body,pause.damage)
      if(savedContacts)this.body.contactWheels=savedContacts
      if(pausedAt!=null&&pause.blade&&cabin&&settings.wet)Object.assign(this,pause.blade)
      for(let index=0;index<this.sides.length;index++)Object.assign(this.sides[index],savedRoad?.[index]??{stones:0})
      if(savedWet&&settings.wet){
        for(let index=0;index<this.sides.length;index++)Object.assign(this.sides[index],savedWet[index])
      }
    }
    // Share one frame timestamp for stereo controls and bursts. Ignition
    // phase, reflection tap changes and source starts use the live clock.
    this.burstTime=this.context.currentTime
    this.cautions(sim)
    this.raceFlag(sim,fresh)
    this.brakeHeatWarning(sim)
    this.fuelWarning(sim,fresh)
    this.finalLapWarning(sim)
    this.engineThermalWarning(sim)
    this.trafficWarning(sim)
    const moved=positionSeat(this.seat,sim,cabin)
    const {mounted}=this.seat
    const changed=this.camera!==settings.cam||this.cameraSerial!==sim.cameraSerial
    this.camera=settings.cam;this.cameraSerial=sim.cameraSerial
    if(fresh||changed||moved)positionExhaust(this,sim)
    if(savedSeat&&(savedSeat.camera!==this.camera||savedSeat.cameraSerial!==this.cameraSerial||seatShifted(savedSeat,this.seat))){
      if(this.body.savedScrape)this.body.savedScrape.pan=undefined
      for(const source of sources)if(source?.savedScrape)source.savedScrape.pan=undefined
    }
    const needListener=sim.rivals.length||this.deferredSounds?.length||this.impacts.size
    if(needListener)this.positionListener(sim,cabin,fresh,changed||moved,savedListener)
    else this.listenerFrame=this.listenerAxis=null
    if(!fresh&&(changed||moved))this.releaseBursts(changed,moved)
    else if(this.bursts.size)followWorldBursts(this)
    this.handbrakeMechanism(sim,fresh)
    this.reverseEngagement(sim,fresh)
    const openTop=cabin&&sim.openTop
    this.set(this.cabin.frequency,openTop?7900:cabin?3400:11800,.04)
    if(car.cyl){
      const roof=this.seat.inlet.height>car.height*.72
      this.set(this.tail.frequency,openTop?7300:cabin?2750:11800,.04)
      this.set(this.bay.frequency,openTop?8800:cabin?roof?4250:3050:11800,.04)
    }
    if(fresh){this.openingBursts=[];this.openingImpacts=0}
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
      if(hit.contact){
        hit.origin=playerImpactAnchor(sim,hit)
        if(mounted)pan=mountedImpact(hit.origin,this.seat,hit)
      }
      this.collision(hit,pan)
    }
    this.nearby(sim,cabin,fresh,changed||moved,pausedAt,sources)
    this.restoringSources=null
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
    if(fresh&&pausedAt!=null&&this.eventDeadline!=null&&performance.now()>this.eventDeadline){
      pausedAt=undefined
      this.pops=null
      this.engagement=null
      this.deferredSounds=null
    }
    const {competition}=this.profile
    const fuelStarved=sim.fuel?.enabled===true&&sim.fuel.stalled===true
    const reverse=Boolean(sim.reversing)
    const reverseCoast=!reverse&&sim.reverseCoast&&sim.speed<0
    const backing=reverse||reverseCoast
    const energy=sim.energy,ev=energy?.type==='EV'
    const shared=energy?.road?.shared
    const frontShare=ev?energy.frontShare:shared?energy.frontSplit??sim.setup.drivenFront:energy?.type==='ERS'?0:frontDrive(sim)??0
    const rearShare=(1-frontShare)*rearCoupling(sim.setup,sim.handTravel)
    const meshShare=frontShare/(frontShare+rearShare||1)
    const rearGearbox=ev&&sim.setup.gears.length>1
    const meshFront=rearGearbox?0:meshShare
    const meshForward=car.base*(meshFront-.5)
    const meshHeight=meshFront*axleHeight(sim.wheels,0)+(1-meshFront)*axleHeight(sim.wheels,2)
    const meshPan=mounted?interiorPan(this.seat,meshForward,0,meshHeight):0
    const {turbo}=sim.setup,boost=turbo&&!reverse?clamp(sim.boost):0
    const driveTime=savedDrive?clamp(clock-savedDrive.clock,0,.15):elapsed
    const blower=sim.setup.aspiration==='supercharged'
    const turboPan=(turbo||blower)&&mounted?interiorPan(this.seat,turboStation(car),0,car.height*.43):0
    if(turbo){
      this.boost??=this.layer('noise',turboPan,'bandpass',2.4,this.bay)
      if(this.boost.balance)this.set(this.boost.balance,turboPan,.022)
    }
    if(savedDrive){
      this.gear=savedDrive.gear;this.reverse=savedDrive.reverse
      this.driveLoad=savedDrive.driveLoad;this.rearLoad=savedDrive.rearLoad
      this.previousRev=savedDrive.previousRev;this.throttle=savedDrive.throttle;this.lastBoost=savedDrive.lastBoost
      this.liftPedal=savedDrive.liftPedal;this.liftLoad=savedDrive.liftLoad;this.liftBoost=savedDrive.liftBoost
    }
    // Active wings and DRS move on the fixed physics clock. Give the driver a
    // restrained actuator cue whose pitch and level follow the actual travel.
    if(sim.setup.active){
      const motion=wingMotion(this,sim.trim||0,sim.airbrake||0,clock,fresh)
      if(motion!==null&&(motion||this.aero)){
        const pan=mounted?interiorPan(this.seat,-car.base*.43,0,car.height*.57):0
        this.wingServo(this,motion,speed,cabin?.024:.014,pan)
      }
    }
    const closing=throttleLift(this,throttle,boost,driveTime,fresh&&!savedDrive||backing||this.reverse||this.gear!==gear)
    if(backing||fuelStarved){
      this.blip=0
      this.pops=null
    }
    if(backing){
      this.engagement=null
    }
    if(savedDrive?.blip>clock-driveTime&&!backing&&!fuelStarved){
      this.blip=savedDrive.blip
      this.blipLength=savedDrive.blipLength
      this.blipStrength=savedDrive.blipStrength
    }
    const priorBlip=backing?0:downshiftOpening(this,clock,driveTime)
    if(backing||!shift)this.shiftFrom=undefined
    else if(fresh){
      this.shiftFrom=savedDrive?.gear===gear?savedDrive.shiftFrom:savedDrive?savedDrive.gear-1:undefined
    }
    else if(gear!==this.gear)this.shiftFrom=this.gear-1
    if(!fresh||savedDrive&&pausedAt!=null){
      const meshAnchor=this.gear!==gear||this.engagement&&!shift?{forward:meshForward,right:0,height:meshHeight,flank:0}:undefined
      if(this.engagement&&(this.gear!==gear||!shift))this.gearEngagement(sim,meshAnchor)
      if(this.gear!==gear&&!backing&&!this.reverse&&sim.speed<=0&&sim.setup.shiftTime>0){
        this.gearStrike(sim.setup,gear<this.gear,.032*(car.cyl?.62:1),0,meshPan,{forward:meshForward,right:0,height:meshHeight,flank:0})
      }else if(this.gear!==gear&&!backing&&!this.reverse&&sim.speed>0&&sim.setup.shiftTime>0){
        const {shiftTime,shiftTorque}=sim.setup
        const down=gear<this.gear,cut=1-shiftTorque
        const age=clamp(shiftTime-shift,0,shiftTime)
        const shiftLoad=car.cyl?this.driveLoad:this.rearLoad
        const force=(.29+.31*cut+.12*shiftLoad)*clamp(sim.speed/4)
        this.gearStrike(sim.setup,down,force,age,meshPan,meshAnchor)
        if(shiftTime>.055&&cut>0){
          this.engagement={clock:clock+shift,down,force:force*cut,load:shiftLoad}
          if(!shift)this.gearEngagement(sim,meshAnchor)
        }
        this.blip=0
        if(down&&car.cyl&&!fuelStarved){
          startDownshift(this,sim,this.previousRev,clock-age)
        }else if(car.cyl&&!fuelStarved&&competition&&this.previousRev>.56&&this.driveLoad>.36&&cut>0){
          this.tailPop(sim,2200,.43*cut*this.driveLoad,.052+shiftTime*.28,shiftTime*.31-age)
        }
      }
      if(car.cyl&&closing>.36&&rev>.45&&clock>this.nextPop){
        if(turbo){
          const [lag,share,,retention]=turbo
          const vent=clamp(this.liftBoost-retention)*clamp(closing*1.2)
          if(vent>.045){
            const station=turboStation(car),height=car.height*.43
            const anchor=engineBurstAnchor(sim,this.seat,station,0,height,0,'bay')
            this.localBurst((3320+rev*1380+vent*560)*anchor.doppler,vent*(.087+.16*share),.127+.59*lag+.091*vent,anchor.airDistance/343,anchor)
          }
        }
        if(competition&&!fuelStarved&&this.liftLoad>.36&&this.gear===gear&&!shift){
          this.tailPop(sim,1800,0.56*rev*this.liftLoad,0.129,0.073)
          if(rev>0.76)this.tailPop(sim,970,0.47*rev*this.liftLoad,0.116,0.154)
        }
        this.nextPop=clock+0.37
      }
    }
    this.playerPops(sim)
    const shifted=(!fresh||savedDrive)&&this.gear!==gear&&!backing&&!this.reverse&&sim.speed>0
    const heldFrame=!driveTime&&!shifted&&!backing&&(!fresh||savedDrive)
    const torque=backing?1:heldFrame&&this.shiftTorque!=null?this.shiftTorque:shiftTransmission(sim.setup,shift,this.shiftLeft,shifted,driveTime)
    this.shiftTorque=torque
    this.shiftLeft=backing?0:shift
    this.gear=gear;this.throttle=throttle;this.lastBoost=boost;this.previousRev=rev
    const blip=backing||fuelStarved?0:heldFrame?this.blipLoad:shifted?clamp(priorBlip+downshiftOpening(this,clock,driveTime)):priorBlip
    this.blipLoad=blip
    const electricBacking=backing&&energy?.road?.electricReverse
    const recovering=energy?recoveredPower(energy):0
    const driving=energy?electricPower(energy):0
    const pedal=ev?0:pedalDemand(throttle,speed,.55)
    const limiter=ev?1:combustionDemand(sim,speed)
    const engineShare=ev?0:combustionShare(energy)
    const demand=ev?driving:fuelStarved?0:pedal*limiter*engineShare
    this.reverse=backing
    this.driveLoad=ev?driving:demand*torque*(reverse?1:intakePressure(sim.setup,boost))*tractionLoad(sim,frontShare,rearShare)
    const load=Math.max(this.driveLoad,blip*0.86)
    const coastContact=!ev&&!electricBacking&&car.cyl?
      (frontShare?frontShare*axleCoastLoad(sim,0):0)+(rearShare?rearShare*axleCoastLoad(sim,2):0):0
    const coastTarget=coastContact?engineBraking(sim,pedal)*coastContact*(1-blip)*torque:0
    const coastEase=coastTarget>this.coastLoad?.038:.016
    this.coastLoad=fresh&&!savedDrive||ev?coastTarget:coastTarget+(this.coastLoad-coastTarget)*Math.exp(-driveTime/coastEase)
    const overrun=ev?recovering:this.coastLoad
    const cut=ev||backing?0:pedal*(1-limiter*torque)*(1-blip)
    const fall=cut>this.fuelCut?.006:.015+.022*(1-torque)
    this.fuelCut=fresh&&!savedDrive||backing?cut:cut+(this.fuelCut-cut)*Math.exp(-driveTime/fall)
    this.tones=savedDrive?.tones
    const pitchEase=shift?clamp(sim.setup.shiftTime*.12,.005,.018):.018
    if(car.cyl){
      if(fresh)this.steadyLoad=savedDrive?.steadyLoad??load
      if(backing)this.steadyLoad=load
      this.combustionSound(sim,load,overrun,blip,driveTime,pitchEase,cabin,openTop,fuelStarved)
    }
    if(blower){
      const layer=this.turbine??=this.layer('sine',turboPan,'lowpass',-1,this.bay)
      if(layer.balance)this.set(layer.balance,turboPan,.022)
      this.driveTone(this,'turbine',blowerLevel(rev,load),5400,blowerPitch(rev*car.rpm),.018,pitchEase)
    }else if(turbo){
      const separate=sim.setup.gearbox==='mp4'&&Number.isFinite(sim.turbine)
      const spool=separate?clamp(sim.turbine):boost
      const whistle=turboLevel(spool,boost)
      if(separate)this.mix(this.boost,.133*boost+.038*clamp(spool-boost),1900+spool*1650+boost*500,undefined,.016)
      else this.mix(this.boost,.133*boost,1900+rev*1650+boost*500,undefined,turbo[0]*.12+.019)
      if(whistle>.0001){
        const turbine=this.turbine??=this.layer('sine',turboPan,'lowpass',-1,this.bay)
        if(turbine.balance)this.set(turbine.balance,turboPan,.022)
        this.driveTone(this,'turbine',whistle,5400,turboPitch(sim.setup,spool),.018)
      }else if(this.turbine)this.set(this.turbine.gain,0,.018)
    }
    const frontSpeed=energy||frontShare>0?axleSpeed(sim,0):0
    const rearSpeed=energy||frontShare<1?axleSpeed(sim,2):0
    const shaftSpeed=meshShare*frontSpeed+(1-meshShare)*rearSpeed
    const rearRatio=motorRatio(sim.setup,gear-1,this.shiftFrom,shift)
    let meshLoad=load+overrun
    if(energy){
      this.motor??=this.layer('sine',-.09)
      this.inverter??=this.layer('triangle',.1)
      const split=electricSplit(sim,driving,recovering,this)
      const share=shared?0:split
      if(shared)this.rearHarmonics=12-4*recovering/(driving+recovering||1)
      if(rearGearbox)meshLoad=this.rearLoad
      else if(!ev)meshLoad+=gearRecovery(sim)
      const electric=this.electricGain
      driveMotorSpeeds(this,sim,frontSpeed,rearSpeed,rearRatio,shaftSpeed)
      const {frontRotation,rearRotation,frontMotion,rearMotion}=this
      const rolling=ev?.023:0,frontRoll=ev?energy.nominalFrontShare??energy.frontShare:0
      const frontMotorGain=(rolling*frontRoll+electric*share)*frontMotion
      const rearMotorGain=(rolling*(1-frontRoll)+electric*(1-share))*rearMotion
      const frontFade=frontSpeed<.35?.009:.022,rearFade=rearSpeed<.35?.009:.022
      const frontPan=cabin?interiorPan(this.seat,car.base*.5,0,axleHeight(sim.wheels,0)):0
      const rearPan=shared?meshPan:cabin?interiorPan(this.seat,-car.base*.5,0,axleHeight(sim.wheels,2)):0
      if(frontMotorGain>0){
        const motor=this.frontMotor??=this.layer('sine',frontPan)
        if(motor.balance)this.set(motor.balance,frontPan,.022)
        this.driveTone(this,'frontMotor',frontMotorGain,3800,frontRotation*6,frontFade)
      }else if(this.frontMotor)this.set(this.frontMotor.gain,0,frontFade)
      if(this.motor.balance)this.set(this.motor.balance,mounted?rearPan:-.09,.022)
      this.driveTone(this,'motor',rearMotorGain,4500,rearRotation*4,rearFade)
      const frontGain=electric*.39*frontMotion*share,rearGain=electric*.39*rearMotion*(1-share)
      const control=sim.tc&&driving
      const frontRelease=control?Math.max(torqueCut(sim.wheels[0]),torqueCut(sim.wheels[1])):0
      const rearRelease=control?Math.max(torqueCut(sim.wheels[2]),torqueCut(sim.wheels[3])):0
      const frontCut=frontRelease*clamp((this.frontHarmonics-8)/4)
      const rearCut=(shared?frontRelease*meshShare+rearRelease*(1-meshShare):rearRelease)*clamp((this.rearHarmonics-8)/4)
      if(frontGain>0){
        const inverter=this.frontInverter??=this.layer('triangle',frontPan)
        if(inverter.balance)this.set(inverter.balance,frontPan,.022)
        this.driveTone(this,'frontInverter',frontGain,6800-4300*frontCut,frontRotation*this.frontHarmonics,frontFade*1.5)
      }else if(this.frontInverter)this.set(this.frontInverter.gain,0,frontFade*1.5)
      if(this.inverter.balance)this.set(this.inverter.balance,mounted?rearPan:.1,.022)
      this.driveTone(this,'inverter',rearGain,6800-4300*rearCut,rearRotation*this.rearHarmonics,rearFade*1.5)
    }
    const meshSpeed=rearGearbox?rearSpeed:shaftSpeed
    const reverseMesh=backing&&car.cyl>0&&!electricBacking
    const engagement=shift&&!backing?clutchTorqueFactor(sim):torque
    const coupling=clamp((meshSpeed-.035)/.42)*(.48+meshLoad)*(cabin?1.84:1)*(.42+.58*engagement)
    const whine=reverseMesh||electricBacking?0:(competition?.024:.008)*clamp(meshSpeed/20)*coupling
    if(this.transmission.balance)this.set(this.transmission.balance,meshPan,.022)
    this.driveTone(this,'transmission',whine,3700-650*this.coastLoad,driverMesh(sim,meshSpeed,rearRatio,this.shiftFrom),!whine?.009:shift?.017:.032)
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
    const brakePressure=sim.reversing?0:Math.max(sim.assistBrake||0,pedalDemand(sim.brake||0,speed,.36))
    let release=0,releaseSide=0,stability=0,releaseSpeed=0
    for(let index=0;index<wheels.length;index++){
      const wheel=wheels[index]
      if(mounted){
        this.hubPan[index]=interiorPan(this.seat,axlePosition(car,wheel),wheel.offset,hubHeight(wheel))
      }
      if(brakePressure&&!wheel.handLocked&&!wheel.airborne&&wheel.load>0&&Math.abs(wheel.hubSpeed)>2){
        const contact=clamp(wheel.load/wheel.staticLoad)
        const pressure=brakePressure*(wheel.front?bias:1-bias)*.5*clamp(wheel.brakeEfficiency??1)
        const abs=wheel.abs?clamp(wheel.absRelease||0):0
        const control=settings.stability?(1-abs)*clamp(wheel.stabilityRelease||0):0
        const reduction=abs+control
        if(!reduction)continue
        const mechanical=sim.energy?hydraulicShare(wheel,reduction):1
        const hydraulic=pressure*contact*mechanical*clamp((Math.abs(wheel.hubSpeed)-2)/1.2)
        const relief=hydraulic*reduction
        release+=relief
        releaseSpeed+=relief*Math.min(Math.abs(wheel.hubSpeed),Math.abs(wheel.rimSpeed??wheel.hubSpeed))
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
    roofTraversal(this.seat,sim,fresh||changed||moved)
    const station=wrap(sim.progress,track.length)
    const cover=acousticCover(track,this.seat.sweep,station+this.seat.along,sim.side+this.seat.across)
    const tunnel=track.id==='MC'?cover:0
    const coast=harborBanks[track.id]
    if(coast)waterfrontSound(this,sim,station,cover,cabin,coast)
    else if(this.quay)this.releaseQuay()
    const openSky=settings.wet?1-cover:0
    const east=settings.wet?Math.cos(sim.yaw):0,south=settings.wet?Math.sin(sim.yaw):0
    const headwind=rainfallWind.south*east-rainfallWind.east*south
    const crosswind=rainfallWind.east*east+rainfallWind.south*south
    const relativeForward=sim.speed+headwind*openSky
    const relativeAcross=sim.lat-crosswind*openSky
    const draft=(sim.draft||0)*clamp(relativeForward/Math.hypot(relativeForward,relativeAcross,1))*clamp(sim.speed/4)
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
    const curve=sim.road.curve||0
    const stationRate=(sim.speed*roadCos-sim.lat*roadSin)/clamp(1-curve*sim.side,.55,1.45)
    const headingRate=sim.yawRate-curve*stationRate
    const reach=sim.wallReach??.5*Math.hypot(car.width,car.length)
    const verge=clamp((Math.abs(sim.side)-roadWidth*0.29)/(roadWidth*0.83))
    const section=coveredSection(track,station)
    if(track.id==='MC'&&section){
      this.tunnel??=tunnelVoice(this)
      this.tunnel.update(sim,acousticCover(track,this.seat.sweep,station,sim.side),cabin)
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
    const crowdPhase=wrap(station+this.seat.along,track.length)/path.step
    const crowdFirst=Math.floor(crowdPhase)%path.count,crowdNext=(crowdFirst+1)%path.count
    const crowdBlend=crowdPhase-Math.floor(crowdPhase)
    const listenerAlong=sim.speed*roadCos-sim.lat*roadSin-this.seat.across*sim.yawRate
    const listenerAcross=sim.speed*roadSin+sim.lat*roadCos+this.seat.along*sim.yawRate
    for(let index=0;index<2;index++){
      const side=this.sides[index],{wind,road,kerb,scrub,squeal}=side
      const {level,moment}=this.crowd[index]
      const weight=level[crowdFirst]+(level[crowdNext]-level[crowdFirst])*crowdBlend
      const presence=clamp(weight)*(1-tunnel)
      if(!presence&&side.spectators&&clock>=side.spectators.quietAt)this.releaseStand(side)
      if(presence>0||side.spectators){
        const ahead=weight?(moment[crowdFirst]+(moment[crowdNext]-moment[crowdFirst])*crowdBlend)/weight:0
        const range=(index?rightWall:leftWall)+10.6-side.sign*this.seat.across
        const separation=Math.hypot(range,ahead,1)
        const pan=.8*(side.sign*range*roadCos-ahead*roadSin)/separation
        const approach=(listenerAlong*ahead+listenerAcross*side.sign*range)/separation
        const pitch=clamp(1+approach/343,.63,1.37)
        const crowd=side.spectators??={voices:this.layer('noise',pan,'bandpass',3.9),whistles:this.layer('noise',pan,'bandpass',17)}
        if(presence)crowd.quietAt=clock+.75
        if(crowd.voices.balance&&presence>0){
          this.set(crowd.voices.balance,pan)
          this.set(crowd.whistles.balance,pan)
        }
        const distance=clamp(1+side.sign*(sim.side+this.seat.across)/36,0.4,1.4)
        const swell=0.89+0.14*Math.sin(clock*3.71+index)+0.06*Math.cos(clock*8.2+index*4)
        const loudness=presence*distance*swell*(cabin?0.047:0.11)*(0.45+0.55*clamp(speed/24))
        this.mix(crowd.voices,loudness,(709+85*Math.sin(clock*2.8+index))*pitch,undefined,0.1)
        this.mix(crowd.whistles,loudness*0.49*clamp(Math.sin(clock*2.06+index*1.32))**4,(1940+124*Math.sin(clock*4.32+index))*pitch,undefined,0.05)
        if(settings.wet&&presence>0.002){
          const roof=crowd.roof??=this.layer('noise',pan,'bandpass',1.2)
          if(roof.balance)this.set(roof.balance,pan)
          const gain=presence*openSky*(cabin?.022:.048)*clamp(22/separation,.42,1.55)
          const patter=.8+.125*Math.sin(clock*19.7+index*3.11)+.075*Math.cos(clock*26.45+index*4.24)
          this.mix(roof,gain*patter,(cabin?1940:3560)*pitch/(1+separation*.012),undefined,.06)
          crowd.until=clock+.4
        }else if(crowd.roof){
          this.set(crowd.roof.gain,0,.054)
          if(clock>=crowd.until){crowd.roof.release();crowd.roof=null}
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
        const frontFlow=visor||openTop?clamp((sim.speed+headwind-frontOffset*sim.yawRate)/68):0
        const rearFlow=openTop?clamp((rearOffset*sim.yawRate-sim.speed-headwind)/68):0
        const windSide=visor||openTop?clamp((sim.lat-crosswind+frontTarget*sim.yawRate)/11,-1,1)*side.sign:0
        const rearWind=openTop?clamp((sim.lat-crosswind+rearTarget*sim.yawRate)/11,-1,1)*side.sign:0
        const visorRain=visor&&sim.glassRainClock===clock&&sim.glassRainField
        const exposed=visorRain?paneExposure(visorRain,side.sign):sky
        const rim=1-frontShade,fold=1-rearShade
        const rimRain=.0067*rim*(1+.57*frontFlow)*(1+.22*windSide)
        const foldRain=.0041*fold*(1+.57*rearFlow)*(1+.22*rearWind)
        const roof=openTop?rimRain+foldRain:
          exposed*(visor?.015*(1+.74*frontFlow)*(1+.23*windSide):cabin?.022:.014)*(1+.33*pace)
        const glass=mist*(visor?.113:cabin?.096:.055)
        const shower=roof+glass
        const ahead=openTop&&roof?rimRain/roof:sky?.5*rim/sky:.5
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
        const airflow=frontFlow*ahead+rearFlow*(1-ahead)
        let tone=visor?2370+820*frontFlow+190*windSide:openTop?1180+1650*frontShare+370*airflow:cabin?1740:5200
        if(roof&&rainAxis&&samples?.[0].normal){
          const impact=roofImpact(sim,samples[0],rainAxis)*ahead+roofImpact(sim,samples[1],rainAxis)*(1-ahead)
          tone+=clamp((impact-7.655)/14,-.5,1)*620*roof/shower
        }
        this.mix(side.rain,shower*patter,tone*brightness*(1-0.32*mist),undefined,0.026)
        side.rainUntil=clock+.2
      }else if(side.rain){
        this.set(side.rain.gain,0,.026)
        if(side.rainUntil==null||clock>=side.rainUntil){this.retireLayer(side.rain,true);side.rain=null}
      }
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
      const newContact=fresh&&(!savedContacts||pausedAt==null)
      const frontLanding=touchdown(this.body,front,clock,newContact),rearLanding=touchdown(this.body,rear,clock,newContact)
      this.wheelNoise(sim,index,frontLoad,cabin,newContact);this.wheelNoise(sim,index+2,rearLoad,cabin,newContact)
      const frontRattle=panelRattle(sim,front,side,newContact,impact)
      const rearRattle=panelRattle(sim,rear,side,newContact,impact)
      if(frontRattle||rearRattle){
        const volume=Math.max(frontRattle,rearRattle)/Math.hypot(frontRattle,rearRattle)
        for(let axle=0;axle<2;axle++){
          const shake=axle?rearRattle:frontRattle
          if(!shake)continue
          const frequency=(axle?937:1220)*(1+panelComposite(car)*.37)
          const intensity=shake*volume,anchor=hubAnchor(car,axle?rear:front,.71)
          this.cabinBurst(frequency,intensity,0.053,0,anchor,.34,.23)
          this.cabinBurst(frequency*0.68,intensity*0.57,0.044,0.026+shake*0.013,anchor,.34,.23)
        }
      }
      const frontStop=suspensionLimit(this.body,front,sim)
      const rearStop=suspensionLimit(this.body,rear,sim)
      const landing=Math.max(frontLanding,rearLanding)
      const stop=Math.max(frontStop,rearStop)
      const stopWheel=frontStop>rearStop?front:rear
      if(!newContact&&(landing||stop)){
        const wheel=stop>=landing?stopWheel:frontLanding>rearLanding?front:rear
        const rebound=stop>=landing&&wheel.compression<0
        this.cabinBurst((wheel.front?390:305)*(rebound?1.68:1),Math.max(stop,landing),rebound?.083:.134,0,hubAnchor(car,wheel,.66),.92,.52)
      }
      const wet=settings.wet
      const frontSpin=frontLoad?wheelspin(front):0,rearSpin=rearLoad?wheelspin(rear):0
      const frontChurn=churnSpeed(front,frontTravel,frontSpin),rearChurn=churnSpeed(rear,rearTravel,rearSpin)
      const frontContact=wheelContact(this.body,front),rearContact=wheelContact(this.body,rear)
      const frontGrip=(wet?1-front.hydro:1)*Math.sqrt(frontContact.groundShare)
      const rearGrip=(wet?1-rear.hydro:1)*Math.sqrt(rearContact.groundShare)
      const frontSoil=track.city?0:unpaved(front),rearSoil=track.city?0:unpaved(rear)
      const frontLoose=frontSoil*frontLoad,rearLoose=rearSoil*rearLoad
      const frontGravel=frontLoad*gravelCoverage(path,sim.road,station,sim.side,front,roadSin,roadCos,frontSoil)
      const rearGravel=rearLoad*gravelCoverage(path,sim.road,station,sim.side,rear,roadSin,roadCos,rearSoil)
      const gravel=(frontGravel+rearGravel)*.5
      const gravelSpeed=gravel?(frontChurn*frontGravel+rearChurn*rearGravel)/(frontGravel+rearGravel):0
      const frontStones=gravelStrikes(this.body,front,frontGravel,frontSoil,frontChurn,driveTime,wet)
      const rearStones=gravelStrikes(this.body,rear,rearGravel,rearSoil,rearChurn,driveTime,wet)
      const thrown=frontStones+rearStones
      if(!thrown){
        if(driveTime)side.stones=0
      }else{
        side.stones+=thrown
        if(side.stones>=1){
          side.stones=Math.max(0,side.stones-.76-Math.random()*.48)%1
          const strikeSpeed=(frontStones*frontChurn+rearStones*rearChurn)/thrown
          const size=Math.random(),strength=(.48+.52*clamp(gravel))*clamp((strikeSpeed-3)/36)
          const level=strength*(.055+.18*size)*(wet?.5:1)
          const anchor=treadAnchor(car,front,rear,rearStones/thrown,.78)
          this.cabinBurst((4130-size*2420)*(wet?.72:1),level,.021+.033*size,0,anchor,1,.72)
        }
      }
      const frontAbrasive=runoffTexture(track,front),rearAbrasive=runoffTexture(track,rear)
      const frontPeak=frontLoad?kerbPeak(front,clock):0,rearPeak=rearLoad?kerbPeak(rear,clock):0
      const frontEntry=playerKerbEntry(this.body,front,frontPeak,frontTravel,frontGrip,frontLanding||frontStop)
      const rearEntry=playerKerbEntry(this.body,rear,rearPeak,rearTravel,rearGrip,rearLanding||rearStop)
      const kerbEnergy=Math.max(frontEntry,rearEntry)
      if(kerbEnergy){
        const anchor=treadAnchor(car,front,rear,rearEntry/(frontEntry+rearEntry),.76)
        const tone=(612*frontEntry+458*rearEntry)/(frontEntry+rearEntry)
        this.cabinBurst(tone+pace*184,kerbEnergy,.055+kerbEnergy*.039,0,anchor,.41,.28)
      }
      const frontFriction=side.frontFriction??={},rearFriction=side.rearFriction??={}
      tyreFriction(frontFriction,sim,front,frontTravel,frontSpin)
      tyreFriction(rearFriction,sim,rear,rearTravel,rearSpin)
      const frontHeat=shoulderHeat(front,sim.setup.optimum),rearHeat=shoulderHeat(rear,sim.setup.optimum)
      const frontSlip=rubLevel(frontFriction,frontSoil,frontHeat)*frontLoad*frontGrip
      const rearSlip=rubLevel(rearFriction,rearSoil,rearHeat)*rearLoad*rearGrip
      const frontWeight=frontSlip+rearSlip?frontSlip/(frontSlip+rearSlip):.5
      const frontPaver=paverContact(front),rearPaver=paverContact(rear)
      const frontPaving=frontPaver*frontLoad*frontGrip,rearPaving=rearPaver*rearLoad*rearGrip
      const paving=(frontPaving+rearPaving)*.5
      const frontStation=wheelStationRate(front,roadCos,roadSin,stationRate,headingRate)
      const rearStation=wheelStationRate(rear,roadCos,roadSin,stationRate,headingRate)
      const frontAlong=Math.abs(frontStation),rearAlong=Math.abs(rearStation)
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
      const flutter=1-draft*(0.26+0.114*Math.sin(clock*28.1+index*1.9)+0.068*Math.cos(clock*39.7))
      const flankTurn=side.sign*car.width*.5*sim.yawRate
      const airSpeed=Math.hypot(relativeForward-flankTurn,relativeAcross)
      const airPace=clamp(airSpeed/84)
      const flank=index?sim.damage.right:sim.damage.left
      const exposure=flow*(flank*0.74+sim.damage.front*0.51+sim.damage.rear*0.34)
      if(wind.balance)this.set(wind.balance,mounted?interiorPan(this.seat,0,side.sign*car.width*.5,car.height*.68):side.sign*.79,.025)
      const gust=openTop?1+.26*side.sign*clamp(relativeAcross/12,-1,1):1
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
      let alongWall=sim.speed*roadCos-sim.lat*roadSin,acrossWall=sim.speed*roadSin+sim.lat*roadCos
      let taper=0
      if(scrapeHit?.sign===sign){
        wallContact=1;wallPan=scrapeHit.pan
      }else if(sign*sim.side+reach+1.72>sim.road.width){
        const phase=sim.progress/path.step,segment=Math.floor(phase)
        const near=wallClearance(path,car,segment,phase-segment,sign,angle)
        const gap=(near.margin-sign*sim.side)/Math.hypot(1,near.taper)
        wallContact=clamp((1.72-gap)/.78)
        alongWall-=near.projection*sim.yawRate
        acrossWall+=near.station*sim.yawRate
        taper=near.taper
        const right=near.projection*roadCos-near.station*roadSin
        const direction=mounted?interiorPan(this.seat,near.station*roadCos+near.projection*roadSin,right):clamp(right*1.74/car.width,-.92,.92)
        wallPan+=(direction-wallPan)*wallContact
      }
      if(side.wall.balance&&wallContact)this.set(side.wall.balance,wallPan,.025)
      const wallSpeed=Math.hypot(alongWall,acrossWall)
      const normalSpeed=Math.abs(sign*acrossWall+taper*alongWall)/Math.hypot(1,taper)
      this.mix(side.wall,clamp(wallSpeed/20)*wallContact*(0.017+normalSpeed*0.0042)*(0.72+0.28*Math.sin(clock*47+index*2)**2),690+airPace*920+normalSpeed*73)
      const stoneGain=wet?.34:1
      const frontRumble=frontGravel?gravelRipple(frontContact,sim,front,roadSin,roadCos,elapsed,frontStation,headingRate):.43
      const rearRumble=rearGravel?gravelRipple(rearContact,sim,rear,roadSin,roadCos,elapsed,rearStation,headingRate):.43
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
      const roughRoll=wet?.8:1
      const roughGain=.5*(frontSound*frontAbrasive+rearSound*rearAbrasive)*roughRoll
      const frontGain=rollingGain(settings,front),rearGain=rollingGain(settings,rear)
      const frontRolling=frontSound*frontGain,rearRolling=rearSound*rearGain
      const rolling=.5*(frontRolling+rearRolling)
      const baseRoll=.5*(frontSound+rearSound),roadLevel=.13+.26*treadPace
      const extraPower=Math.max(0,(rolling-baseRoll)*(rolling+baseRoll))
      const lowPower=pressurePowerShare*extraPower
      if(lowPower>1e-6){
        const frontFlex=frontSound*(frontGain-1),rearFlex=rearSound*(rearGain-1)
        const frontShare=frontFlex/(frontFlex+rearFlex)
        const loss=clamp(frontShare*(front.pressureLoss||0)+(1-frontShare)*(rear.pressureLoss||0),0,.84)
        const speed=frontShare*frontTread+(1-frontShare)*rearTread
        const pan=treadPan(side,frontFlex,rearFlex,.73)
        const pressureRoad=side.pressureRoad??=this.layer('noise',pan,'bandpass',1.18)
        if(pressureRoad.balance)this.set(pressureRoad.balance,pan,.019)
        this.mix(pressureRoad,Math.sqrt(lowPower)*roadLevel,pressureTone(speed,loss),undefined,.023)
        pressureRoad.until=clock+.24
      }else if(side.pressureRoad){
        this.set(side.pressureRoad.gain,0,.018)
        if(clock>=side.pressureRoad.until){side.pressureRoad.release();side.pressureRoad=null}
      }
      const frontRumbleGain=frontTerrain+.19*frontSound*(frontPaver+frontGrit)
      const rearRumbleGain=rearTerrain+.19*rearSound*(rearPaver+rearGrit)
      const rumble=.5*(frontRumbleGain+rearRumbleGain)
      const spectrum=roadTone+clamp(loose)*(looseTone-roadTone)+grit*173+abrasiveTone*428+pavingTone*264
      if(road.balance)this.set(road.balance,treadPan(side,frontRolling+frontRumbleGain+frontSound*frontAbrasive*roughRoll,rearRolling+rearRumbleGain+rearSound*rearAbrasive*roughRoll,.6))
      const roadRoll=lowPower>1e-6?Math.sqrt(rolling*rolling-lowPower):rolling
      this.mix(road,roadRoll*roadLevel+rumble+roughGain*(.17+.12*treadPace),spectrum)
      let water=0,steam=0,sprayTone=1370
      if(wet){
        const frontWet=side.frontWet??={},rearWet=side.rearWet??={}
        wetWheel(frontWet,front,frontTravel,frontLoad,frontSpin,frontSoil,clock,fresh&&!savedWet?.[index].frontWet,track,settings.wear)
        wetWheel(rearWet,rear,rearTravel,rearLoad,rearSpin,rearSoil,clock,fresh&&!savedWet?.[index].rearWet,track,settings.wear)
        const frontFlux=Math.max(frontWet.influx,43*frontWet.landing**2)
        const rearFlux=Math.max(rearWet.influx,43*rearWet.landing**2)
        const influx=frontFlux+rearFlux
        if(influx&&!newContact){
          const splash=Math.sqrt(clamp(influx/43))
          const travel=(frontFlux*frontTravel+rearFlux*rearTravel)/influx
          const power=Math.max(frontWet.landing,rearWet.landing,clamp(travel/20)*splash)*(.25+.36*clamp(travel/84))
          if(frontFlux)this.wheelSplash(sim,front,frontWet,frontTravel,frontFlux,influx,splash,power)
          if(rearFlux)this.wheelSplash(sim,rear,rearWet,rearTravel,rearFlux,influx,splash,power)
        }
        const forward=.58*frontWet.spray,behind=.42*rearWet.spray,total=forward+behind
        if(total){
          const spray=side.spray??=this.layer('noise',side.sign*.76,'bandpass',.82)
          if(spray.balance)this.set(spray.balance,treadPan(side,forward,behind,.76),.023)
          const hydro=(forward*(1-frontWet.freeShare)*(frontLoad?front.hydro:0)+behind*(1-rearWet.freeShare)*(rearLoad?rear.hydro:0))/total
          const spin=(forward*frontWet.spin+behind*rearWet.spin)/total
          const frontSpeed=spraySpeed(front,frontTravel,frontWet),rearSpeed=spraySpeed(rear,rearTravel,rearWet)
          const rate=clamp((forward*frontSpeed+behind*rearSpeed)/(total*84))
          water=total*(.104+.136*rate)
          sprayTone+=rate*2110-hydro*920+spin*210
        }
        steam=.64*frontWet.steam+.53*rearWet.steam
      }else side.frontWet=side.rearWet=null
      if(water){
        this.mix(side.spray,water,sprayTone,undefined,.046)
        side.spray.until=clock+.4
      }else if(side.spray){
        this.set(side.spray.gain,0,.046)
        if(!wet&&(side.spray.until==null||clock>=side.spray.until)){
          this.retireLayer(side.spray,true);side.spray=null
        }
      }
      if(steam>.02){
        const hiss=side.steam??=this.layer('noise',index?.72:-.72,'bandpass',1.64)
        const frontSteam=.64*side.frontWet.steam,rearSteam=.53*side.rearWet.steam
        const tone=(frontSteam*steamPitch(front)+rearSteam*steamPitch(rear))/steam
        if(hiss.balance)this.set(hiss.balance,treadPan(side,frontSteam,rearSteam,.72))
        this.mix(hiss,clamp(steam)*(cabin?.057:.104),tone,undefined,.03)
        side.quietAt=clock+.4
      }else if(side.steam){
        this.set(side.steam.gain,0,.076)
        if(fresh||!wet||clock>=side.quietAt){this.retireLayer(side.steam,true);side.steam=null}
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
      const frontSlide=frontWeight*rubbing,rearSlide=(1-frontWeight)*rubbing
      const frontScrape=frontAbrasive*roughRoll,rearScrape=rearAbrasive*roughRoll
      const frontRub=frontSlide+frontRolling*(.007+.0155*frontFilm)+Math.max(frontSound,frontSlip)*frontScrape*.028
      const rearRub=rearSlide+rearRolling*(.007+.0155*rearFilm)+Math.max(rearSound,rearSlip)*rearScrape*.028
      const rubGain=frontRub+rearRub
      const frontRubTone=rubTone(frontFriction,frontTravel,frontTread,frontFilm,frontScrape,frontSlide,frontRub)+frontSlide*frontFriction.cornering*230
      const rearRubTone=rubTone(rearFriction,rearTravel,rearTread,rearFilm,rearScrape,rearSlide,rearRub)-rearSlide*rearFriction.cornering*155
      if(scrub.balance&&rubGain)this.set(scrub.balance,treadPan(side,frontRub,rearRub,.67))
      if(rubGain)this.mix(scrub,rubGain,(frontRubTone+rearRubTone)/rubGain,undefined,.024)
      else this.set(scrub.gain,0,.013)
      const frontTone=squealGrip(front,frontSoil,frontFriction.locking,side.frontWet)*frontGrip
      const rearTone=squealGrip(rear,rearSoil,rearFriction.locking,side.rearWet)*rearGrip
      const frontSqueal=frontFriction.squeal*frontLoad**1.3*frontTone,rearSqueal=rearFriction.squeal*rearLoad**1.3*rearTone
      const strength=Math.max(frontSqueal,rearSqueal)
      if(strength){
        const frontPitch=tyrePitch(frontFriction,frontTravel,frontHeat)+frontFriction.cornering*86
        const rearPitch=tyrePitch(rearFriction,rearTravel,rearHeat)-rearFriction.cornering*64
        const pitch=(frontPitch*frontSqueal+rearPitch*rearSqueal)/(frontSqueal+rearSqueal)
        const jitter=Math.sin(clock*29+index*4)*33+Math.sin(clock*18.7+index)*19
        if(squeal.balance)this.set(squeal.balance,treadPan(side,frontSqueal,rearSqueal,.71),.02)
        this.mix(squeal,strength,pitch+jitter+side.sign*55,undefined,.023)
      }else this.set(squeal.gain,0,.013)
    }
    if(this.context.state!=='running'||this.interruptedBursts){this.deviceInterrupted();return}
    if(this.pendingStarts.size){
      try{
        const start=this.startLayers()
        if(fresh){
          this.eventStart=start
          this.set(this.master.gain,0.68,0.028,start)
          if(this.context.state==='running'){
            const opening=this.openingBursts
            const timely=this.eventDeadline==null||performance.now()<=this.eventDeadline
            if(timely&&this.deferredSounds)opening.push(...this.deferredSounds)
            this.openingBursts=this.deferredSounds=null
            this.burstTime=start
            if(timely&&opening.length)this.resumeBursts(sim,opening)
          }
        }
        if(this.context.state!=='running'||this.interruptedBursts)this.deviceInterrupted()
      }catch(error){
        this.fail(error)
        return
      }
    }
  }
}

let audio,requested=false,retryOnInput=false,reconnectCount=0,reconnectAt=0

function scheduleReconnect(error,context){
  if(!canRetryAudio(error,context))reconnectCount=3
  else if(!reconnectCount){
    reconnectCount=1
    reconnectAt=performance.now()+250
  }
}

function retryInitialization(event){
  if(requested&&retryOnInput&&recoveryGesture(event))soundOn()
}

function armInitializationRetry(enabled){
  if(retryOnInput===enabled||typeof window==='undefined')return
  retryOnInput=enabled
  for(const type of recoveryInputs){
    if(enabled)window.addEventListener(type,retryInitialization,true)
    else window.removeEventListener(type,retryInitialization,true)
  }
}

export function soundOn(){
  if(globalThis.document?.hidden)return
  const Context=globalThis.window?.AudioContext||globalThis.window?.webkitAudioContext
  if(!Context)return
  requested=true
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
      if(context.state==='closed')throw new Error('赛车音频设备初始化时已关闭')
      audio=new RaceAudio(context)
    }catch(error){
      scheduleReconnect(error,context)
      closeAudioContext(context)
      armInitializationRetry(true)
      console.warn('无法初始化赛车音频',error)
      return
    }
  }
  armInitializationRetry(false)
  audio.wake(true)
}
export function warmSound(sim){
  if(!sim?.settings.sound||sim.started||!requested||!audio?.resumeNeeded())return
  try{audio.prepare(sim)}catch(error){audio.fail(error)}
}
export function sound(sim,enabled,finished=false){
  const active=Boolean(sim&&enabled&&!globalThis.document?.hidden)
  const waiting=Boolean(sim&&!enabled&&!sim.started&&sim.settings?.sound&&!globalThis.document?.hidden)
  if(sim&&!silentFrames.has(sim)){
    clearQueuedFrame()
    silentFrames=new WeakMap([[sim,null]])
  }
  if(active&&queuePausedAt!=null)resumeQueuedEvents(silentFrames.get(sim))
  const retry=!requested&&(!audio||audio.failed)
  const interrupted=audio&&(audio.closed||audio.context.state==='closed')
  requested=active||waiting
  if(requested&&retry)soundOn()
  else if(requested&&(interrupted||!audio&&reconnectCount)&&reconnectCount<3){
    const now=performance.now()
    if(now>=reconnectAt){
      reconnectAt=now+(reconnectCount?800:250)
      reconnectCount++
      soundOn()
    }
  }
  if(waiting){
    if(audio?.enabled)audio.idle()
    if(audio&&(audio.sleeping||audio.sleepAfterFade||audio.suspending||audio.context.state!=='running'))audio.wake()
    if(audio&&audio.prepared!==sim)warmSound(sim)
  }else if(audio&&finished&&!sim&&!enabled){
    audio.idle(Boolean(globalThis.document?.hidden),true,true)
  }else if(audio){
    try{
      audio.update(sim,enabled)
    }catch(error){
      if(!deviceClosed(error,audio.context))throw error
      audio.fail(error)
    }
  }
  if(sim&&!enabled){
    clearQueuedFrame()
    const frame=silentFrames.get(sim)
    if(!sim.started||sim.finished)silentFrames.set(sim,null)
    else if(!frame?.muted||frame.serial!==sim.resetSerial)silentFrames.set(sim,{muted:true,serial:sim.resetSerial})
  }
  const unavailable=!audio||audio.closed||audio.context.state==='closed'
  if(!sim&&!globalThis.document?.hidden)queuePausedAt??=performance.now()
  if(!requested||!unavailable&&(waiting||audio.enabled)&&audio.context.state==='running'&&audio.context.currentTime>=.25)reconnectCount=reconnectAt=0
  if(active&&unavailable&&silentFrames.get(sim))rememberSilentFrame(sim)
  armInitializationRetry(requested&&unavailable&&Boolean(globalThis.window?.AudioContext||globalThis.window?.webkitAudioContext))
}

function discardQueuedEvents(){
  const frame=queuedFrame?.deref()
  if(frame)discardEvents(frame)
  else clearQueuedFrame()
  backgroundSerial++
}

function backgroundAudio(){
  requested=false
  reconnectCount=reconnectAt=0
  armInitializationRetry(false)
  audio?.idle(true)
  discardQueuedEvents()
}

if(typeof document!=='undefined'){
  document.addEventListener('webglcontextlost',event=>{
    if(event.target?.id==='render'&&requested&&!audio?.enabled)sound(null,false)
  },true)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)backgroundAudio()})
  document.addEventListener('freeze',backgroundAudio)
}

if(typeof window!=='undefined'){
  window.addEventListener('blur',backgroundAudio)
  window.addEventListener('pagehide',event=>{
    backgroundAudio()
    if(event.persisted||!audio)return
    audio.close()
    audio=null
  })
}

function playChime(owner,key,bus,notes,duration,volume){
  const ctx=owner.context
  if(ctx.state!=='running'||!ctx.createOscillator)return
  owner[key]?.()
  let osc,gain,started=false
  function release(ended=false){
    if(owner[key]===release)owner[key]=null
    if(osc){
      osc.onended=null
      if(started&&!ended){try{stopBurst(ctx,osc)}catch{}}
      osc.disconnect()
    }
    gain?.disconnect()
  }
  try{
    const t=ctx.currentTime,span=duration+.035
    osc=ctx.createOscillator();gain=ctx.createGain()
    for(let i=0;i<notes.length;i++){
      const start=t+i*span
      osc.frequency.setValueAtTime(notes[i],start)
      gain.gain.setValueAtTime(0,start)
      gain.gain.linearRampToValueAtTime(volume,start+.007)
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
      gain.gain.linearRampToValueAtTime(0,start+duration+.005)
    }
    osc.connect(gain);gain.connect(bus)
    owner[key]=release
    osc.onended=()=>release(true)
    const length=(notes.length-1)*span+duration+.01
    osc.start(t);started=true;osc.stop(t+length)
    return length
  }catch{release()}
}

// The first lamp precedes the first live engine mix, so the cue needs an
// independent gain. Keep it owned by the session through pause and device loss.
export function gridTone(go,lamp=1){
  if(!audio?.resumeNeeded())return
  const frequency=go?990:550*2**((clamp(lamp,1,5)-1)/12)
  playChime(audio,'gridCue',audio.context.destination,[frequency],go?.26:.115,.055)
}
