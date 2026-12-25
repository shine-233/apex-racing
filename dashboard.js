import {eventLaps} from './race-format.js'
import {displayedTrackSignal,wingUnderCaution} from './race-caution.js'
import {slowZoneExit} from './slow-zone-approach.js'
import {measuredSlowSector,slowSectorExpired} from './slow-zone-feed.js'
import * as T from 'three'
import {texture,touringSpoiler} from './models.js'
import {shiftPattern,classicGaugeLayout} from './coachkit.js'
import {brakeCapacity,brakeSystem} from './brakes.js'
import {pedalDemand} from './drive.js'
import {rollingGearScale,drivenSpin} from './transmission.js'
import {steeringLock} from './steering.js'
import {completeLapRecord,drivingBackwards,finalCornerApproach,nextTimedSplit,practiceGoal,previousBrakeDistance,raceFinishStatus,raceRunIn,repeatedStarts,repeatedTimingLine,reverseMotion,timedReferenceNumber,timedReturnPoint,timedSplitDistance} from './lap-results.js'

const tau=Math.PI*2
const light='#f6f9fb',subtle='#b4c3d2',red='#ff453d'
const blueFlagLabel='BLUE FLAG',blueFlagTint='#75caff'
const finishFlagLabel='CHEQUERED FLAG'

const kmPerMile=1.609344
const slowLimitMph=(80/kmPerMile).toFixed(1)
const reverseLimitStart=10,reverseLimitEnd=12
function speedKmh(sim){
  return Math.abs(sim.speed)*3.6
}
function slowZone(sim){
  return measuredSlowSector(sim)
}
function reverseSpeedBand(speed){
  return -speed>=reverseLimitEnd?2:-speed>reverseLimitStart?1:0
}
export function speedReading(sim,unit='km/h'){
  const kmh=speedKmh(sim),raw=unit==='mph'?kmh/kmPerMile:kmh,rounded=Math.round(raw)
  if(raw>0&&raw<1)return '<1'
  if(unit==='mph'){
    if(rounded!==50||!slowZone(sim))return rounded
    const value=raw.toFixed(1)
    return kmh>80&&value===slowLimitMph?'>'+value:value
  }
  if(rounded===80&&raw>80&&slowZone(sim))return '>80'
  if(sim.reversing&&reverseSpeedBand(sim.speed)&&reverseRequested(sim)){
    const model=sim.car?.id
    if(model===33||model===60||model===61)return (Math.floor(kmh*10)/10).toFixed(1)
  }
  return rounded
}
export function fuelGaugeState(sim){
  const fuel=sim?.fuel
  if(fuel?.enabled!==true||!Number.isFinite(fuel.capacity)||fuel.capacity<=0||!Number.isFinite(fuel.litres))return null
  const litres=T.MathUtils.clamp(fuel.litres,0,fuel.capacity),fraction=litres/fuel.capacity
  const empty=fuel.stalled===true||litres===0
  const reserve=!empty&&fraction<=0.12
  return {litres,capacity:fuel.capacity,fraction,percent:Math.round(fraction*100),low:empty||reserve,empty,reserve,status:empty?'EMPTY':reserve?'RESERVE':'OK'}
}
export function fuelGaugeLabel(fuel){
  if(!fuel)return ''
  const state=fuel.status==='EMPTY'?' EMPTY':fuel.status==='RESERVE'?' RESERVE':''
  const percent=(!fuel.empty&&fuel.fraction>0&&fuel.fraction<.01?'<1':fuel.percent)+'%'
  const litres=!fuel.empty&&fuel.litres>0&&fuel.litres<.1?'<0.1':fuel.litres.toFixed(1)
  return 'FUEL '+percent+state+'  '+litres+' L'
}
function fuelGaugeText(ctx,sim,east,down,size,maxWidth){
  const fuel=fuelGaugeState(sim)
  if(!fuel)return false
  const tint=fuel.low?red:'#ffcf55'
  label(ctx,fuelGaugeLabel(fuel),east,down,size,tint,800,false,maxWidth)
  return true
}
function steppedDrive(sim){
  const setup=sim.setup
  return setup?.gears?.length>1&&!setup.variator&&setup.gearbox!=='cvt'
}
export function manualGear(sim){
  return (sim.manualLatched===true||sim.manualHold>0)&&!sim.finished&&!sim.reversing&&steppedDrive(sim)
}
function changingGear(sim){
  return sim.shift>0&&!sim.finished&&!sim.reversing&&steppedDrive(sim)&&sim.setup.shiftTime>0
}
export function indicatedGear(sim,forward=sim.gear){
  if(sim.reversing)return 'R'
  const electric=sim.energy?.type==='EV'||sim.car?.cyl===0
  if(sim.setup?.variator||sim.setup?.gearbox==='cvt'||sim.setup?.gears?.length===1)return 'D'
  if(!steppedDrive(sim))return electric?'D':forward
  if(electric||forward==='D'||typeof forward==='string'&&forward===`D${sim.gear}`)return `${manualGear(sim)?'M':'D'}${sim.gear}`
  return forward
}
function rollingBack(sim){
  return !sim.reversing&&sim.speed<-.035
}
function handInput(input){
  return input.hand?1:Number.isFinite(input.handTravel)?T.MathUtils.clamp(input.handTravel,0,1):0
}
function handTravel(sim){
  if(sim.finished)return 0
  const sample=pedalSample(sim)
  return sample?.released?0:sample?.hand??sim.handTravel??0
}
function barSteps(level,steps){
  return level>=1?steps:level>0?T.MathUtils.clamp(Math.round(level*steps),1,steps-1):0
}
function handbrakeLevel(sim){
  return barSteps(handTravel(sim),100)
}
function handbrakeLabel(sim){
  const travel=handTravel(sim)
  if(!travel)return ''
  if(travel<sim.handTravel)return 'HB'
  const left=sim.wheels?.[2]?.handLocked,right=sim.wheels?.[3]?.handLocked
  return left?right?'LOCK':'HBL':right?'HBR':'HB'
}
function digitalHandbrake(sim){
  if(sim.finished)return ''
  const label=handbrakeLabel(sim),travel=handTravel(sim)
  if(label!=='HB'||travel===1)return label
  return `HB ${percentText(travel)}`
}
function emptyBattery(sim){
  const battery=sim.energy
  return Number.isFinite(battery?.soc)&&battery.soc<=0&&(battery.type==='EV'||battery.road?.electricReverse&&reverseRequested(sim))
}
const pedalSamples=new WeakMap()
const shiftRequests=new WeakMap()
function clearPedalSample(sim){
  const sample={serial:sim.resetSerial,player:sim.player,car:sim.car,setup:sim.setup,path:sim.path,clock:sim.clock,released:true}
  pedalSamples.set(sim,sample)
  shiftRequests.delete(sim)
  return sample
}
export function releasePedals(sim){
  if(!sim||sim.finished)return
  if(!pedalsReleased(sim))clearPedalSample(sim)
}
function pedalsReleased(sim){
  return pedalSample(sim)?.released===true
}
function steeringMode(input){
  return input.wheelSteer===true?'direct':input.steerNeutral?'neutral':'speed'
}
export function previewPedals(sim,input){
  if(!sim||sim.finished)return
  const sample=pedalSample(sim)
  if(!sample||sample.released)return
  const gasInput=Math.max(0,input.throttle||0),brakeInput=Math.max(0,input.brake||0)
  const throttle=Math.min(sample.appliedThrottle,gasInput)
  const brake=Math.min(sample.appliedBrake,brakeInput)
  const coast=sim.reverseCoast&&!sim.reversing
  sample.liveThrottle=gasInput
  sample.previewBrake=coast?Math.max(gasInput,brakeInput):brakeInput
  let pedalsReduced=throttle!==sample.appliedThrottle||brake!==sample.appliedBrake
  if(coast){
    const applied=Math.max(sample.appliedThrottle,sample.appliedBrake)
    sample.coastBrake=Math.min(applied,sample.previewBrake)
    sample.coastGas=gasInput>brakeInput
    pedalsReduced=sample.coastBrake<applied
  }
  const travel=handInput(input)
  const hand=Math.min(sample.appliedHand,travel)
  const mode=steeringMode(input),steer=input.steer||0
  const cancelAssist=sim.steerAssist&&(mode!=='speed'||Math.abs(steer)>0.04||travel>=0.045)
  sample.steerPending=mode!==sample.steerMode||Math.sign(steer)!==Math.sign(sample.steer)||
    (Math.abs(steer)>=1)!==(Math.abs(sample.steer)>=1)||!!cancelAssist
  const cancel=!!(sim.reversing||sim.reverseTime>0)&&(input.throttle>0||travel>=0.045||brake<=(sim.reversing?0.015:0.35))
  sample.previewHand=travel
  const cancelWing=input.drs===false&&(sim.drsRequest===true||!!sim.drsReady&&sim.drsRequest!==false)
  sample.throttle=throttle
  sample.brake=brake
  sample.hand=hand
  sample.powerPending=cancel||pedalsReduced||hand!==sample.appliedHand
  sample.cancelReverse=cancel
  sample.cancelWing=cancelWing
}
export function reverseRequested(sim){
  if(sim.finished||!sim.reversing&&!(sim.reverseTime>0))return false
  const sample=pedalSample(sim)
  return !sample?.released&&!sample?.cancelReverse
}
export function rememberPedals(sim,input,dt){
  if(sim.finished)return
  let sample=pedalSample(sim)
  rememberShift(sim,input.paddle,dt,handInput(input))
  if(!sample){
    sample={}
    pedalSamples.set(sim,sample)
  }
  rememberTraction(sim,sample)
  sample.serial=sim.resetSerial
  sample.player=sim.player
  sample.car=sim.car
  sample.setup=sim.setup
  sample.path=sim.path
  sample.clock=sim.clock
  sample.released=false
  sample.steerMode=steeringMode(input)
  sample.steer=input.steer||0
  sample.steerPending=false
  sample.powerPending=false
  sample.cancelReverse=false
  sample.cancelWing=false
  sample.previewBrake=0
  sample.previewHand=0
  sample.speed=sim.speed
  sample.battery=sim.energy
  sample.wheels=sim.wheels
  sample.brakeWork=null
  sample.axlePower=null
  sample.soc=sim.energy?.soc
  sample.temperature=sim.energy?.temperature
  sample.reversing=sim.reversing
  sample.dt=dt
  sample.liveThrottle=sample.throttle=sample.appliedThrottle=T.MathUtils.clamp(input.throttle||0,0,1)
  sample.brake=sample.appliedBrake=T.MathUtils.clamp(input.brake||0,0,1)
  sample.reverseHandoff=!!(sim.reversing||sample.reverseHandoff)&&sample.brake>0.015&&!sample.throttle
  sample.coastBrake=Math.max(sample.throttle,sample.brake)
  sample.coastGas=sample.throttle>sample.brake
  sample.hand=sample.appliedHand=handInput(input)
}
function pedalSample(sim){
  const sample=pedalSamples.get(sim)
  if(!sample)return null
  if(sample.serial!==sim.resetSerial){
    pedalSamples.delete(sim)
    shiftRequests.delete(sim)
    return null
  }
  if(sample.player!==sim.player||sample.car!==sim.car||sample.setup!==sim.setup||
    sample.path!==sim.path||sample.clock>sim.clock)return clearPedalSample(sim)
  return sample
}
function rememberTraction(sim,sample){
  if(!sim.started||sim.settings?.stability||sim.reversing||sim.reverseCoast||sim.handTravel||!sim.wheels||sim.clock<sample.spinTime){
    sample.spin=null;sample.gripUntil=0
    return
  }
  const spin=sample.spin??=new Float32Array(4)
  sample.spinTime=sim.clock
  let recovering=false,slipping=false
  for(const wheel of sim.wheels){
    const index=wheelCorner(wheel),previous=spin[index]
    const contact=wheel.load>0&&!wheel.airborne&&!wheel.landingSlip&&!(wheel.landingHeat>0)
    const excess=contact?Math.abs(wheel.overspeed||0):0
    spin[index]=excess
    if(excess>1)slipping=true
    else if(contact&&previous>1&&wheel.spinHeat>0)recovering=true
  }
  if(slipping)sample.gripUntil=0
  else if(recovering)sample.gripUntil=sim.clock+0.18
}
function shiftReason(sim,target,dt,hand=sim.handTravel){
  if(sim.shift>dt)return 'WAIT'
  if(target<1)return 'MIN'
  const gears=sim.setup.gears
  if(target>gears.length)return 'MAX'
  const drivetrain=hand===sim.handTravel?sim:{car:sim.car,setup:sim.setup,energy:sim.energy,wheels:sim.wheels,handTravel:hand,
    speed:sim.speed,longTransfer:sim.longTransfer,acceleration:sim.acceleration,reversing:sim.reversing,reverseCoast:sim.reverseCoast}
  const scale=sim.car&&Number.isFinite(sim.setup.drivenFront)?rollingGearScale(drivetrain):1
  // The downshift interlock uses driven shaft speed, including wheelspin.
  const spin=target<sim.gear&&sim.setup.axleDiff&&sim.wheels?.length===4?drivenSpin(drivetrain):0
  const rpm=(sim.speed+spin)*3.6/(sim.car?.limit*scale)/gears[target-1]
  if(rpm>=0.988)return 'HIGH'
  if(target>sim.gear&&rpm<=0.19)return 'LOW'
  return Number.isFinite(rpm)?'':'RPM'
}
function rememberShift(sim,paddle,dt,hand){
  if(!steppedDrive(sim)||sim.speed<=0||sim.reversing){
    shiftRequests.delete(sim)
    return
  }
  if(!paddle||paddle===sim.lastPaddle){
    if(shiftRequests.has(sim)&&!rejectedShift(sim))shiftRequests.delete(sim)
    return
  }
  if(paddle.direction!==1&&paddle.direction!==-1){
    shiftRequests.delete(sim)
    return
  }
  const target=sim.gear+paddle.direction
  const detail=shiftReason(sim,target,dt,hand)
  if(!detail){
    shiftRequests.delete(sim)
    return
  }
  const reason=detail==='HIGH'||detail==='LOW'?'RPM':detail
  const until=sim.clock+(reason==='WAIT'?Math.max(sim.shift+0.15,0.3):0.55)
  shiftRequests.set(sim,{paddle,target,reason,detail,until,clock:sim.clock,gear:sim.gear,serial:sim.resetSerial,player:sim.player,car:sim.car,setup:sim.setup,path:sim.path})
}
function rejectedShift(sim){
  const request=shiftRequests.get(sim)
  if(!request||sim.finished||sim.reversing||sim.speed<=0||!steppedDrive(sim))return null
  if(request.serial!==sim.resetSerial||request.player!==sim.player||request.car!==sim.car||request.setup!==sim.setup||request.path!==sim.path){
    shiftRequests.delete(sim)
    return null
  }
  if(request.clock>sim.clock||sim.clock>=request.until||request.paddle!==sim.lastPaddle||request.gear!==sim.gear)return null
  return request
}
export function shiftNotice(sim,detailed=false){
  const request=rejectedShift(sim)
  if(!request)return ''
  return detailed?request.detail:request.reason
}
export function shiftCaption(sim){
  const request=rejectedShift(sim)
  if(!request)return ''
  if(request.detail!=='WAIT'||changingGear(sim))return request.detail
  return shiftReason(sim,request.target,0)||'RETRY'
}
export function shiftTarget(sim){
  return rejectedShift(sim)?.target??null
}
export function gearProgress(sim){
  if(pedalsReleased(sim)||rejectedShift(sim))return null
  if(changingGear(sim))return T.MathUtils.clamp(1-sim.shift/sim.setup.shiftTime,0,1)
  if(manualGear(sim))return sim.manualLatched?1:T.MathUtils.clamp(sim.manualHold/2.5,0,1)
  return null
}
function brakeTravel(sim,sample=pedalSample(sim)){
  if(sample?.released||sim.reversing)return 0
  if(sample)return sim.reverseCoast?sample.coastBrake:sample.brake
  return sim.brake>0&&sim.brake>brakeAssistDemand(sim)?sim.brake:0
}
function manualBraking(sim){
  const sample=pedalSample(sim)
  return pedalDemand(brakeTravel(sim,sample),sample?.speed??sim.speed,0.36)
}
export function brakeRequest(sim){
  return sim.finished||sim.reversing||pedalsReleased(sim)?0:Math.max(brakeAssistDemand(sim),manualBraking(sim))
}
export function driveRequest(sim){
  const sample=pedalSample(sim)
  if(sim.finished||sample?.released||sim.reversing&&sample?.cancelReverse)return 0
  let throttle=sim.throttle||0
  if(sample?.powerPending)throttle=Math.min(throttle,sim.reversing?(sample.brake-0.015)/0.985:sample.throttle)
  const demand=pedalDemand(throttle,sample?.speed??sim.speed,0.55)
  if(sim.reversing&&sample?.dt>0&&!sample.reversing)return demand*T.MathUtils.clamp((sim.reverseTime-0.42)/sample.dt,0,1)
  return demand
}
function brakeAssistDemand(sim){
  if(sim.finished||sim.settings?.assist===false||sim.reversing||sim.reverseCoast||sim.reverseTime>0||pedalsReleased(sim))return 0
  return sim.assistBrake||0
}
export function assistedBraking(sim){
  return brakeAssistDemand(sim)>manualBraking(sim)
}
export function throttleLimited(sim){
  if(sim.finished||sim.settings?.assist===false||sim.reversing||sim.reverseCoast||sim.reverseTime>0||!(sim.assistBrake>0||sim.assistThrottle<1))return false
  const sample=pedalSample(sim)
  return !!sample&&!sample.released&&sample.throttle>sim.throttle
}
function hillStatus(sim){
  if(!(sim.hillHold>0)||sim.speed!==0)return ''
  return brakeTravel(sim)>0.045||brakeAssistDemand(sim)>0.045||handTravel(sim)>=0.045||driveRequest(sim)||drivingBackwards(sim)?'HOLD':'GAS'
}
function secondaryHold(sim,status){
  return !!status&&status!=='OFF'&&status!=='HOLD'&&sim.hillHold>0&&sim.speed===0
}
function holdCountdown(sim){
  if(!(sim.hillHold>0)||sim.speed!==0)return null
  if(sim.hillHold>=1.25&&hillStatus(sim)!=='GAS')return null
  return Math.floor(sim.hillHold*10+1e-8)
}
function reverseBrakeHint(sim,status){
  if(sim.finished||sim.reversing||status==='OFF'||status==='R…'||status==='0%'||Math.abs(sim.speed)>=0.035)return ''
  if(Math.abs(sim.lat)+Math.abs(sim.yawRate)*sim.wallReach>=0.45)return ''
  const sample=pedalSample(sim)
  if(sample){
    if(sample.released||sample.powerPending)return ''
    if(sample.liveThrottle)return sample.liveThrottle<0.03&&sample.brake>0.35?'RELEASE THROTTLE':''
    if(!(sample.brake>0.35||sample.reverseHandoff&&sample.brake>0.015))return ''
  }else if(sim.reverseCoast||driveRequest(sim)||brakeTravel(sim)<=0.35)return ''
  if(handTravel(sim)>=0.045)return 'RELEASE HANDBRAKE'
  if(sample?.brake<=0.35)return 'HOLD BRAKE >35%'
  return sim.slopeBrake?'RELEASE & REAPPLY BRAKE':''
}
function reverseReduction(sim){
  if(!sim.reversing||!reverseRequested(sim))return 0
  const speed=-(pedalSample(sim)?.speed??sim.speed)
  return T.MathUtils.clamp((speed-reverseLimitStart)/(reverseLimitEnd-reverseLimitStart),0,1)
}
function reverseSpeedLimit(sim){
  const reduction=reverseReduction(sim)
  return reduction===1?'RMAX':reduction>0?'RLIM':''
}
export function pedalStatus(sim){
  if(sim.finished)return ''
  if(pedalsReleased(sim))return emptyBattery(sim)?'0%':''
  if(sim.reversing){
    if(!reverseRequested(sim))return sim.speed<0?'BWD':'OFF'
    if(emptyBattery(sim))return '0%'
    return reverseSpeedLimit(sim)
  }
  if(reverseRequested(sim))return 'R…'
  if(sim.reverseCoast&&sim.speed<0)return 'BWD'
  if(assistedBraking(sim))return 'BAS'
  if(emptyBattery(sim))return '0%'
  if(throttleLimited(sim))return sim.throttle?'LIM':'CUT'
  if(rollingBack(sim))return 'ROLL'
  return hillStatus(sim)
}
function digitalPedalStatus(sim){
  if(!sim.finished&&pedalsReleased(sim))return 'OFF'
  const status=pedalStatus(sim)
  if(status==='GAS'||!status&&!sim.finished&&sim.hillHold>0&&sim.speed===0)return 'HOLD'
  return status
}
function analogPedalStatus(sim){
  if(!sim.finished&&pedalsReleased(sim)&&(sim.reversing||sim.reverseCoast&&sim.speed<0))return 'OFF'
  const status=pedalStatus(sim)
  return status==='GAS'?'HOLD':status
}
function parkingChanged(sample){
  return !!sample&&(sample.hand<sample.appliedHand||sample.previewHand>sample.appliedHand)
}
function interventionCurrent(sim,field){
  const sample=pedalSample(sim)
  if(sample?.released||sim.finished)return false
  if(sample?.powerPending&&!(field==='abs'?brakeRequest(sim):driveRequest(sim)))return false
  return !parkingChanged(sample)||!sim.wheels?.length||sim.wheels.some(wheel=>wheel.front&&wheel[field])
}
export function digitalAbs(sim){
  return !!sim.abs&&interventionCurrent(sim,'abs')
}
export function digitalTc(sim){
  return !!sim.tc&&sim.settings?.stability!==false&&interventionCurrent(sim,'tc')
}
function wheelInterventions(sim,abs,tc,esc=escAxles(sim)){
  const hand=handTravel(sim),parking=hand>0&&hand>=sim.handTravel
  if(!abs&&!tc&&!parking&&!esc)return 0
  const frontOnly=parkingChanged(pedalSample(sim))
  let controls=0
  for(const wheel of sim.wheels||[]){
    const current=!frontOnly||wheel.front
    const reduction=barSteps(escRelease(wheel,esc),15)
    const flags=(current&&abs&&wheel.abs?1:0)|(current&&tc&&wheel.tc?2:0)|(parking&&wheel.handLocked?4:0)|(reduction<<3)
    controls|=flags<<(7*wheelCorner(wheel))
  }
  return controls
}
function pedalTint(status){
  if(status==='0%')return red
  if(status==='OFF')return subtle
  return status==='GAS'?'#62e6b0':status==='HOLD'?'#75caff':'#ffbe41'
}
function escAxles(sim){
  if(!sim.settings?.stability||sim.finished||sim.handTravel)return 0
  const sample=pedalSample(sim)
  if(sample?.released||sample?.previewHand)return 0
  const braking=sample?.powerPending?brakeRequest(sim):1
  const rearOnly=braking<=0.2
  if(braking<=0.15||rearOnly&&(sample.speed<=4||Math.abs(sim.steer)<=0.012))return 0
  return rearOnly?2:3
}
function escRelease(wheel,axles){
  return (axles&(wheel.front?1:2))&&wheel.stabilityRelease>=0.01?wheel.stabilityRelease:0
}
function digitalEsc(sim,axles=escAxles(sim)){
  if(!axles)return 0
  let peak=0
  for(const wheel of sim.wheels||[])peak=Math.max(peak,escRelease(wheel,axles))
  return peak
}
function bodySlip(sim){
  return sim.speed>6&&Number.isFinite(sim.lat)?Math.atan2(sim.lat,sim.speed):0
}
function slideCue(sim){
  const slip=bodySlip(sim)
  if(!(sim.speed>6)||Math.abs(slip)<0.083&&!(Math.abs(sim.steer)>0.05))return ''
  let front=0,rear=0,frontLoad=0,rearLoad=0,frontDirection=0
  for(const wheel of sim.wheels||[]){
    if(!(wheel.load>0)||!Number.isFinite(wheel.slipAngle))continue
    const weighted=Math.abs(wheel.slipAngle)*wheel.load
    if(wheel.front){frontLoad+=wheel.load;front+=weighted;frontDirection+=wheel.slipAngle*wheel.load}
    else if(wheel.front===false){rearLoad+=wheel.load;rear+=weighted}
  }
  if(!frontLoad||!rearLoad)return ''
  front/=frontLoad;rear/=rearLoad
  if(Math.abs(slip)>=0.083&&rear>Math.max(0.083,front+0.035)){
    const counter=Math.abs(sim.steer)>0.012&&Math.abs(sim.yawRate)>0.08&&sim.steer*sim.yawRate<0&&sim.steer*slip>0
    if(counter)return sim.steer<0?'←CTR':'CTR→'
    return 'SLIP'
  }
  if(front>Math.max(0.135,rear+0.055)&&Math.abs(sim.steer)>0.05&&frontDirection*sim.steer<0&&sim.yawRate*sim.steer>=0)return 'PUSH'
  return ''
}
export function steeringCue(sim){
  if(sim.finished||sim.reversing||sim.reverseCoast||pedalsReleased(sim))return ''
  const slide=slideCue(sim)
  if(slide)return slide
  const sample=pedalSample(sim)
  if(sim.settings?.stability&&Math.abs(sim.steerAssist)>=0.001&&!sample?.steerPending&&(!sample||sample.steerMode==='speed'))return sim.steerAssist<0?'←AST':'AST→'
  return ''
}
function trackCue(sim,cue){
  if(cue||sim.finished||pedalsReleased(sim)||sim.reversing||sim.reverseCoast)return cue
  if(sim.speed>=4&&Math.abs(sim.steer)<0.06&&Math.abs(sim.steeringTorque)<4&&Math.abs(sim.steeringPull)>=0.14&&
    sim.wheels?.some(wheel=>wheel.front&&wheel.load>0&&!wheel.airborne))return sim.steeringPull<0?'←PULL':'PULL→'
  const sample=pedalSample(sim)
  if(sim.clock<sample?.gripUntil&&!sample.previewHand&&!handTravel(sim)&&!sim.settings?.stability&&sim.speed>0&&
    sim.wheels?.some(wheel=>wheel.load>0&&!wheel.airborne)&&
    !sim.wheels.some(wheel=>Math.abs(wheel.overspeed)>1||wheel.landingSlip||wheel.landingHeat>0||wheel.handLocked||wheel.slip>0.6))return 'GRIP'
  if(sample&&!sample.steerPending&&Math.abs(sample.steer)>=1&&sim.steerTarget*sample.steer>0){
    const lock=steeringLock(sim.car)
    if(sample.steerMode==='speed'&&Math.abs(sim.steerTarget)<lock-0.001)return 'CAP'
    if(Math.abs(sim.steerTarget)>=lock-0.001&&Math.abs(sim.steer-sim.steerTarget)<=0.001)return 'FULL'
  }
  return ''
}
function steeringTint(cue){
  if(cue==='SLIP'||cue==='PUSH'||cue==='CAP'||cue.includes('PULL'))return '#ffbe41'
  return cue==='GRIP'||cue.includes('CTR')?'#70f3b8':'#75caff'
}
function steeringBar(sim){
  if(!(Math.abs(sim.speed)>=4&&Math.abs(sim.steeringTorque)>=4&&sim.wheels?.some(wheel=>wheel.front&&wheel.load>0)))return 0
  return T.MathUtils.clamp(sim.steeringTorque/20,-1,1)
}
function steeringTrack(ctx,sim,east,down,width,size){
  if(sim.finished||pedalsReleased(sim)||!Number.isFinite(sim.steer))return
  const cue=trackCue(sim,steeringCue(sim)),tint=steeringTint(cue),lock=steeringLock(sim.car)
  const sample=pedalSample(sim)
  const actual=sim.steer,desired=sample?.steerPending?null:sim.steerTarget
  const center=east+width*0.08,span=width*0.21
  const position=angle=>center+T.MathUtils.clamp(angle/lock,-1,1)*span
  const value=Math.round(actual*1800/Math.PI)/10
  const mode=sample?.steerMode==='direct'&&!sample.steerPending?'WHEEL':'STEER'
  const caption=cue==='SLIP'?`SLIP ${Math.round(bodySlip(sim)*180/Math.PI)}°`:cue||mode
  label(ctx,caption,east-width*0.33,down,size,cue?tint:subtle,700,false,width*0.31)
  line(ctx,[center-span,down],[center+span,down],'#405369',size*0.32)
  line(ctx,[center,down-size*0.32],[center,down+size*0.32],subtle,2)
  line(ctx,[center,down],[position(actual),down],tint,size*0.32)
  if(Number.isFinite(desired)){
    const marker=position(desired)
    line(ctx,[marker,down-size*0.43],[marker,down+size*0.43],light,Math.max(2,size*0.1))
  }
  circle(ctx,position(actual),down,size*0.26,tint)
  const torque=steeringBar(sim)
  if(torque){
    const baseline=down+size*0.55
    line(ctx,[center,baseline],[center+span*torque,baseline],torque*actual<0?'#70f3b8':'#ffbe41',size*0.14)
  }
  label(ctx,`${value>0?'+':''}${value.toFixed(1)}°`,east+width*0.405,down,size,light,700,false,width*0.18)
}
function reversePercent(sim){
  return Math.min(99,Math.floor(sim.reverseTime*100/0.42))
}
function pedalLevel(sim,status){
  if(status==='HB'||status==='LOCK'||status==='HBL'||status==='HBR')return handTravel(sim)
  if(status==='ESC')return digitalEsc(sim)
  if(status==='ABS'||status==='TC'){
    let peak=0
    const frontOnly=parkingChanged(pedalSample(sim))
    for(const wheel of sim.wheels||[]){
      if(frontOnly&&!wheel.front)continue
      const release=status==='ABS'?wheel.abs&&wheel.absRelease:wheel.tc&&wheel.tcRelease
      if(release>peak)peak=release
    }
    return peak
  }
  if(status==='R…')return reversePercent(sim)/100
  if(status==='BWD'||status==='ROLL')return brakeRequest(sim)
  if(status==='BAS')return brakeAssistDemand(sim)
  if(status==='CUT')return 1
  if(status==='LIM'){
    const sample=pedalSample(sim)
    const requested=sample?pedalDemand(sample.throttle,sample.speed,0.55):0
    return requested>0?T.MathUtils.clamp(1-driveRequest(sim)/requested,0,1):0
  }
  if(status==='RLIM'||status==='RMAX')return reverseReduction(sim)
  if(status==='HOLD'||status==='GAS')return T.MathUtils.clamp(sim.hillHold/1.25,0,1)
  return 0
}
function driveLabel(sim,normal='GAS'){
  if(sim.finished||pedalsReleased(sim))return 'OFF'
  if(sim.reversing){
    if(!reverseRequested(sim))return sim.speed<0?'BWD':'OFF'
    return reverseSpeedLimit(sim)||emptyBattery(sim)?'R IN':'REV'
  }
  if(sim.reverseCoast&&sim.speed<0)return 'BWD'
  return throttleLimited(sim)?sim.throttle?'LIM':'CUT':normal
}
function brakingWithGas(sim,sample=pedalSample(sim)){
  return !!(sim.reverseCoast&&!sim.reversing&&sample?.coastGas&&sample.coastBrake>0)
}
function brakeLabel(sim,normal='BRK'){
  if(sim.finished||pedalsReleased(sim))return 'OFF'
  if(brakingWithGas(sim))return 'G→B'
  return assistedBraking(sim)?'BAS':normal
}
export function upshiftLight(sim,threshold=0.95){
  if(sim.finished||!(sim.rev>=threshold)||!(sim.speed>0)||sim.reversing||sim.shift||!steppedDrive(sim))return false
  if(sim.gear>=sim.setup.gears.length||pedalsReleased(sim)||rejectedShift(sim))return false
  return !shiftReason(sim,sim.gear+1,0)
}
const upshiftThresholds=[0.94,0.945,0.946,0.95,0.965,0.97]
function shiftLightBand(sim){
  if(!upshiftLight(sim,upshiftThresholds[0]))return 0
  let band=1
  while(band<upshiftThresholds.length&&sim.rev>=upshiftThresholds[band])band++
  return band
}
export function drsButtonPressed(sim){
  const sample=pedalSample(sim)
  return sim.drsRequest===true&&!sim.finished&&!sample?.released&&!sample?.cancelWing
}
export function drsStatus(sim){
  const sample=pedalSample(sim)
  if(sim.finished||sample?.released)return ''
  const lifted=sample?.powerPending&&sample.throttle<(sim.setup?.gt3?0.86:0.8)
  const ready=sim.drsReady&&!lifted&&!sample?.previewBrake&&!sample?.previewHand&&!sim.brake&&!sim.handTravel&&!sim.settings.wet
  const opening=ready&&sim.drsRequest!==false&&!sample?.cancelWing
  if(opening)return sim.trim>=1-1e-6?'DRS OPEN':'OPENING'
  if(sim.trim>1e-6)return 'CLOSING'
  return ready?'DRS READY':''
}
function wingZoneLimit(sim){
  const track=sim.path?.track
  if(!track?.id||!(track.length>0)||!sim.drsZones||!Number.isFinite(sim.progress))return ''
  if(!sim.drsZones.length)return 'NO DRS ZONE'
  const race=sim.settings.race
  if(race&&sim.progress<track.length)return sim.lap>1?'DRS · LINE':'DRS · LAP 1'
  const station=sim.progress-Math.floor(sim.progress/track.length)*track.length
  let inside=false
  for(const {start,end,sensor,drivers} of sim.drsZones){
    if(!(start<end?station>=start&&station<end:station>=start||station<end))continue
    if(!race)return ''
    inside=true
    const record=drivers.get(sim.player)
    if(record?.eligible&&record.crossing===Math.floor((sim.progress-sensor)/track.length))return ''
  }
  return inside?'DRS · WAIT':'OUT OF ZONE'
}
function wingReadout(sim){
  const state=drsStatus(sim)
  if(state||!sim.setup?.active||!drsButtonPressed(sim)||sim.reversing||sim.reverseCoast)return state
  const sample=pedalSample(sim),gt3=sim.setup.gt3
  if(wingUnderCaution(sim))return 'DRS · FLAG'
  if(sim.settings.wet)return 'DRS · WET'
  if(sim.brake||sim.handTravel||sample?.previewBrake||sample?.previewHand)return 'DRS · BRAKE'
  if(!gt3){
    const zone=wingZoneLimit(sim)
    if(zone)return zone
  }
  if(gt3?sim.speed*3.6<=100:sim.speed<=39)return 'DRS · SPEED'
  if(gt3&&(Math.abs(sim.steer)>=0.017||Math.abs(sim.yawRate)>=0.086||Math.abs(sim.lateral)>=3.9))return 'DRS · TURN'
  if(sim.slip>=(gt3?0.12:0.35))return 'DRS · SLIP'
  if(Math.min(sim.throttle,sample?.throttle??1)<(gt3?0.86:0.8))return 'DRS · GAS'
  return 'DRS · WAIT'
}
function wingAngle(sim){
  // Relative to the built-in camber of the physical GT3 RS wing.
  return 0.35*(sim.trim??0)-0.48*(sim.airbrake??0)
}
export function brakeHeatLevel(sim,temperature,wheel){
  if(!Number.isFinite(temperature))return 0
  const system=sim.setup?.brakes??(sim.car?.type?brakeSystem(sim.car):null)
  return brakeFadeLevel(system,temperature,wheel)
}
function brakeFadeLevel(system,temperature,wheel){
  if(!system)return 0
  const retained=system.fadeLag&&Number.isFinite(wheel?.retainedFade)?wheel.retainedFade:0
  if(temperature>=system.fade+system.range*0.5||retained>=0.5)return 2
  return temperature>system.fade||retained*system.loss>=0.005?1:0
}
export function coldBrake(sim,temperature){
  return Number.isFinite(temperature)&&temperature<sim.setup?.brakes?.warmup?.minimum
}
export function discFilm(sim,wheel){
  return !!sim.setup?.brakes&&wheel.rotorFilm>0.01&&Number.isFinite(wheel.brakeTemp)
}
function discReadiness(sim,measure=false){
  if(sim.finished||!sim.setup?.brakes)return null
  let cold,film
  let capacity=1
  for(const wheel of sim.wheels||[]){
    const warming=coldBrake(sim,wheel.brakeTemp),wet=discFilm(sim,wheel)
    if(!warming&&!wet)continue
    const corner=wheelCorner(wheel)
    if(warming)(cold??=[])[corner]='#8fe3ff'
    if(wet)(film??=[])[corner]='#68baff'
    if(measure)capacity=Math.min(capacity,brakeCapacity(sim.setup.brakes,wheel))
  }
  return cold?.length||film?.length?{cold:cold??[],film:film??[],capacity}:null
}
function discSummary(sim){
  const discs=discReadiness(sim,true)
  if(!discs)return ''
  const state=discs.cold.length?discs.film.length?'COLD + WET':'COLD':'WET'
  return 'BRK · '+state+' · MIN '+percentText(discs.capacity)
}
function brakeTint(sim,temperature,normal=light,wheel){
  const level=brakeHeatLevel(sim,temperature,wheel)
  return level===2?red:level?'#ffab27':coldBrake(sim,temperature)?'#8fe3ff':normal
}
export function brakeTemperature(sim,temperature){
  if(!Number.isFinite(temperature))return '–'
  const rounded=Math.round(temperature)
  if(brakeHeatLevel(sim,temperature)===brakeHeatLevel(sim,rounded)&&coldBrake(sim,temperature)===coldBrake(sim,rounded))return String(rounded)
  return (temperature<rounded?'<':'>')+rounded
}
function hottestWheel(sim,field){
  let peak=null
  for(const wheel of sim.wheels||[]){
    const temperature=wheel[field]
    if(Number.isFinite(temperature)&&(!peak||temperature>peak[field]))peak=wheel
  }
  return peak
}
function peakWheelTemperature(sim,field){
  return hottestWheel(sim,field)?.[field]??null
}
function meanTyreTemperature(sim){
  let total=0,count=0
  for(const wheel of sim.wheels||[]){
    if(!Number.isFinite(wheel.temperature))return null
    total+=wheel.temperature;count++
  }
  return count?total/count:null
}
function damageLevel(value){
  return value>0.33?2:value>0.05?1:0
}
function cornerDamageLevel(value){
  return value>=0.45?2:value>=0.12?1:0
}
const wheelCodes=['FL','FR','RL','RR']
function wheelCorner(wheel){
  return wheel.corner??((wheel.front?0:2)+(wheel.side<0?0:1))
}
export function hydroLevel(sim,wheel){
  if(!sim.settings?.wet||wheel.airborne||!(wheel.load>0)||!(wheel.hydro>0.025))return 0
  if(wheel.looseShare===1&&!sim.path?.track?.city)return 0
  return wheel.hydro>=0.25?2:1
}
function waterLevel(sim,wheel){
  return sim.finished||pedalsReleased(sim)?0:hydroLevel(sim,wheel)
}
function monitorWater(sim){
  return !sim.finished&&sim.wheels&&sim.wheels.length!==0&&!pedalsReleased(sim)&&sim.settings?.wet
}
export function hydroText(wheel){
  const fraction=wheel?.hydro
  return fraction<0.25&&Math.round(fraction*100)===25?'<25%':percentText(fraction)
}
function waterTint(level){
  return level===2?'#ffbe41':level?'#78dbff':'#536275'
}
function dryingDiscs(sim){
  if(!(sim.dryingForce>0)||sim.finished||!sim.setup?.brakes?.drying)return false
  const sample=pedalSample(sim)
  return !sample?.released&&!sample?.previewBrake&&!sample?.previewHand&&!sim.brake&&!sim.handTravel
}
function faultSignature(sim){
  const damage=sim.settings?.damage!==false
  let signature=damage?damageLevel(sim.damage?.total):0
  if(dryingDiscs(sim))signature+=3
  const water=monitorWater(sim)
  let system=sim.setup?.brakes
  for(const wheel of sim.wheels||[]){
    const state=pressureState(wheel,damage)
    const rim=damage?cornerDamageLevel(wheel.rimDamage):0
    const arm=damage?cornerDamageLevel(wheel.suspensionDamage):0
    signature=signature*2+Number(discFilm(sim,wheel))
    signature=signature*5+state
    signature=signature*3+rim
    signature=signature*3+arm
    const temperature=wheel.brakeTemp
    const measured=Number.isFinite(temperature)
    if(measured&&system==null&&sim.car?.type)system=brakeSystem(sim.car)
    const heat=measured?brakeFadeLevel(system,temperature,wheel):0
    const retained=heat&&!brakeFadeLevel(system,temperature)
    signature=signature*6+(retained?heat+3:heat||(coldBrake(sim,wheel.brakeTemp)?3:0))
    signature=signature*3+(water?hydroLevel(sim,wheel):0)
  }
  return signature
}
function faultLamps(sim){
  const damage=sim.settings?.damage===false?0:damageLevel(sim.damage?.total)
  const faults=panelAlerts(sim)
  for(let index=0;index<faults.length;index++){
    const alert=faults[index]
    faults[index]=[alert.word==='FADE'?'BRK':alert.word,alert.tint,null,alert.corners]
  }
  if(damage===2){
    const firstWarning=faults.findIndex(([,tint])=>tint!==red)
    faults.splice(firstWarning<0?faults.length:firstWarning,0,['DMG',red])
  }else if(damage)faults.push(['DMG','#ffbe41'])
  const discs=discReadiness(sim)
  if(discs){
    if(discs.cold.length)faults.push(['COLD','#8fe3ff',null,discs.cold])
    if(discs.film.length)faults.push(['WET B','#68baff',null,discs.film])
  }
  return faults
}
function wheelWarning(word){
  return word==='TP'||word==='LEAK'||word==='LOSS'||word==='BRK'||word==='COLD'||word==='WET B'||word==='AQUA'||word==='RIM'||word==='SUS'
}
export function wheelAlerts(sim,includePressure=false,includeWater=false){
  if(sim.finished&&!includePressure)return []
  return collectWheelAlerts(sim,includePressure,includeWater,false,false)
}
const unmonitoredCars=[3,5,11,31,38,41,42,43]
function addWheelAlert(alerts,word,corner,tint){
  let alert
  for(const entry of alerts)if(entry.word===word){alert=entry;break}
  if(!alert){
    alert={word,tint,corners:[],severe:false}
    alerts.push(alert)
  }
  if(tint===red){alert.tint=red;alert.severe=true}
  if(word==='AQUA'&&tint===waterTint(2))alert.tint=tint
  alert.corners[corner]=tint
}
function wheelPriority(alert){
  return alert.word==='LOSS'?0:alert.word==='TP'?5:alert.word==='AQUA'?6:(alert.severe?1:3)+(alert.word==='FADE'?0:1)
}
function compareWheelAlerts(first,second){
  return wheelPriority(first)-wheelPriority(second)
}
function collectWheelAlerts(sim,includePressure,includeWater,includeRims,includeSuspension){
  const alerts=[],damage=sim.settings?.damage!==false
  const water=includeWater&&monitorWater(sim)
  let system=sim.setup?.brakes,rims,suspension
  for(const wheel of sim.wheels||[]){
    const pressure=pressureState(wheel,damage)
    if(pressure>=2||pressure&&includePressure&&sim.car&&sim.car.type!=='C'&&!unmonitoredCars.includes(sim.car.id)){
      addWheelAlert(alerts,pressureWord(pressure),wheelCorner(wheel),pressure>=3?red:'#ffbe41')
    }
    if(Number.isFinite(wheel.brakeTemp)){
      if(system==null&&sim.car?.type)system=brakeSystem(sim.car)
      const heat=brakeFadeLevel(system,wheel.brakeTemp,wheel)
      if(heat)addWheelAlert(alerts,'FADE',wheelCorner(wheel),heat===2?red:'#ffab27')
    }
    const hydro=water&&hydroLevel(sim,wheel)
    if(hydro)addWheelAlert(alerts,'AQUA',wheelCorner(wheel),waterTint(hydro))
    if(damage&&includeRims){
      const rim=cornerDamageLevel(wheel.rimDamage)
      if(rim)(rims??=[])[wheelCorner(wheel)]=rim===2?red:'#ffbe41'
    }
    if(damage&&includeSuspension){
      const arm=cornerDamageLevel(wheel.suspensionDamage)
      if(arm)(suspension??=[])[wheelCorner(wheel)]=arm===2?red:'#ffbe41'
    }
  }
  if(alerts.length>1)alerts.sort(compareWheelAlerts)
  if(rims)addCornerAlert(alerts,'RIM',rims)
  if(suspension)addCornerAlert(alerts,'SUS',suspension)
  return alerts
}
function wheelAlertRows(ctx,alerts,east,down,width,height){
  const compact=alerts.length>=3&&height/alerts.length<30
  const rows=compact?Math.ceil(alerts.length/2):alerts.length
  const step=height/rows,left=east-width/2
  const counts=compact?alerts.map(alert=>alert.corners.filter(Boolean).length):null
  ctx.save();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.shadowColor='transparent'
  for(const [index,alert] of alerts.entries()){
    if(compact){
      const row=Math.floor(index/2),affected=counts[index],other=counts[index^1]
      const title=Math.min(70,width*0.22)
      const span=other?title+(width-title*2)*affected/(affected+other):width
      const across=left+(index%2?width-span:0),center=down+(row+0.5)*step
      const slot=(span-title-4)/affected,size=Math.min(25,step*0.72)
      ctx.fillStyle='#111b25';ctx.fillRect(across,center-step*0.46,span-2,step*0.92)
      label(ctx,alert.word,across+title/2,center,size,alert.tint,900,false,title-5)
      let start=across+title
      for(const [corner,tint] of alert.corners.entries()){
        if(!tint)continue
        ctx.fillStyle=tint;ctx.fillRect(start,center-step*0.39,slot-2,step*0.78)
        label(ctx,wheelCodes[corner],start+slot/2-1,center,size*0.9,'#070c12',800,false,slot-4)
        start+=slot
      }
      continue
    }
    const center=down+(index+0.5)*step
    const size=Math.min(step*0.75,width*0.097)
    ctx.fillStyle='#111b25';ctx.fillRect(left,center-step*0.46,width,step*0.92)
    label(ctx,alert.word,left+width*0.17,center,size,alert.tint,900,false,width*0.31)
    for(const [corner,code] of wheelCodes.entries()){
      const across=left+width*(0.425+0.162*corner),tint=alert.corners[corner]
      if(tint){
        ctx.fillStyle=tint;ctx.fillRect(across-width*0.075,center-step*0.394,width*0.15,step*0.788)
      }
      label(ctx,code,across,center,size*0.93,tint?'#070c12':'#667888',800,false,width*0.136)
    }
  }
  ctx.restore()
}
function wheelLamp(ctx,corners,word,east,down,width,height,tint){
  ctx.save();ctx.translate(east,down)
  ctx.fillStyle='#262d35';ctx.fillRect(-width/2,-height/2,width,height)
  for(let corner=0;corner<wheelCodes.length;corner++){
    const center=corner%2?width*0.405:width*0.235,top=corner<2?-height*0.4:height*0.05
    ctx.fillStyle=corners[corner]||'#536275'
    ctx.fillRect(center-width*0.066,top,width*0.132,height*0.35)
  }
  const compact=height<width*0.42
  if(compact||word!=='TP')label(ctx,word,-width*0.19,0,Math.min(height*0.9,width*0.29),tint,800,false,width*0.57)
  else{
    ctx.translate(-width*0.16,0);ctx.scale(width*0.31,height*0.67)
    ctx.strokeStyle=tint;ctx.lineWidth=0.124;ctx.lineCap='round'
    ctx.beginPath();ctx.moveTo(-0.56,-0.52)
    ctx.quadraticCurveTo(-0.98,0,-0.62,0.43);ctx.lineTo(0.62,0.43)
    ctx.quadraticCurveTo(0.98,0,0.56,-0.52)
    for(let tooth=-2;tooth<=2;tooth++){ctx.moveTo(tooth*0.227,0.43);ctx.lineTo(tooth*0.227,0.54)}
    ctx.moveTo(0,-0.46);ctx.lineTo(0,0.015);ctx.stroke()
    circle(ctx,0,0.227,0.075,tint)
  }
  ctx.restore()
}
function shiftBadge(ctx,sim,notice,east,down,width,height){
  const edge=Math.max(1,Math.round(height*0.065))
  const target=shiftTarget(sim),direction=target===null?0:target-sim.gear
  const showTarget=target>0&&target<=sim.setup.gears.length&&width>=height*3
  const prefix=direction?(direction>0?'↑':'↓')+(showTarget?target+' ':''):''
  const caption=width>=150&&width>=height*3.7&&(notice==='HIGH'||notice==='LOW')?'RPM '+notice:notice
  ctx.save()
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.shadowColor='transparent'
  ctx.fillStyle='#10161c';ctx.fillRect(east-width/2,down-height/2,width,height)
  ctx.fillStyle='#ffca52';ctx.fillRect(east-width/2+edge,down-height/2+edge,width-edge*2,height-edge*2)
  const compact=width<height*2.1&&prefix
  if(compact){
    label(ctx,prefix,east-width*0.345,down,height*0.85,'#10161c',900,false,width*0.23)
    label(ctx,caption,east+width*0.1,down,height*0.63,'#10161c',800,false,width*0.69)
  }else label(ctx,prefix+caption,east,down,Math.min(height*0.8,width*0.33),'#10161c',800,false,width-edge*3)
  ctx.restore()
}
function appendDriverLamps(lamps,sim,digital,notice){
  if(sim.finished)return
  const hand=digital?digitalHandbrake(sim):handbrakeLabel(sim)
  if(hand)lamps.push([hand,red,handTravel(sim)])
  const status=digital?digitalPedalStatus(sim):analogPedalStatus(sim)
  if(status)lamps.push([status,pedalTint(status)])
  if(digital&&secondaryHold(sim,status))lamps.push(['HOLD',pedalTint('HOLD')])
  if((status==='BAS'||digital&&status==='0%')&&throttleLimited(sim))lamps.push([sim.throttle?'LIM':'CUT','#ffbe41'])
  if(digital){
    const cue=steeringCue(sim)
    const correction=cue==='SLIP'||cue==='PUSH'||cue.includes('CTR')
    if(cue&&(correction||!notice&&lamps.length<4))lamps.push([cue,steeringTint(cue)])
  }
  if(sim.reversing||pedalsReleased(sim)||digital&&notice)return
  const manual=manualGear(sim)
  const shifting=digital&&changingGear(sim)
  if(!shifting&&(!manual||!digital&&lamps.length>=4))return
  const prefixed=digital&&(sim.energy?.type==='EV'||sim.car?.cyl===0||sim.car?.id===57)
  const caption=prefixed?shifting?'SHIFT':sim.manualLatched?'M':`${(Math.ceil(sim.manualHold*10)/10).toFixed(1)}s`:manual?'M':'D'
  lamps.push([caption,shifting?'#a5f6df':'#75caff',digital?gearProgress(sim):null])
}
function stackedLamps(ctx,sim,lamps,faultCount,notice,east,down,size,available){
  const reserve=notice?Math.min(size*2.75,available*0.32):0
  const weights=lamps.map(([word])=>lampWeight(word,true))
  const units=weights.reduce((sum,weight)=>sum+weight,0)
  const target=units*available/(available*2-reserve)
  let split=1,upper=weights[0]
  while(split<lamps.length-(notice?0:1)){
    if(upper+weights[split]/2>target&&split>=Math.min(faultCount,3))break
    upper+=weights[split++]
  }
  const baseline=down+size*0.37
  lampRow(ctx,sim,lamps.slice(0,split),east,down-size*0.37,size*0.53,available,upper,true,true)
  if(split<lamps.length)lampRow(ctx,sim,lamps.slice(split),east-reserve/2,baseline,size*0.53,available-reserve,units-upper,true,true)
  if(notice)shiftBadge(ctx,sim,notice,split===lamps.length?east:east+(available-reserve)/2,baseline,reserve-size*0.12,size*0.68)
  return true
}
function driveLamps(ctx,sim,east,down,size,includeFaults=true,available=size*8.4){
  const lamps=includeFaults?faultLamps(sim):[]
  const faultCount=lamps.length
  if(digitalAbs(sim))lamps.push(['ABS','#ffbe41'])
  if(digitalTc(sim))lamps.push(['TC','#ffbe41'])
  if(digitalEsc(sim))lamps.push(['ESC','#ffbe41'])
  const notice=includeFaults&&shiftCaption(sim)
  appendDriverLamps(lamps,sim,includeFaults,notice)
  const gap=size*0.18
  if(includeFaults&&(lamps.length>=4||notice&&faultCount))return stackedLamps(ctx,sim,lamps,faultCount,notice,east,down,size,available)
  if(notice){
    const width=Math.min(size*3.65,available*(lamps.length?0.4:1))
    shiftBadge(ctx,sim,notice,lamps.length?east+(available-width)/2:east,down,width,size*1.3)
    available-=width+gap
    east-=(width+gap)/2
  }
  if(!lamps.length)return !!notice
  const units=lamps.reduce((total,[sign])=>total+Math.max(2,sign.length),0)
  if(includeFaults&&lamps.length>1&&available-gap*(lamps.length-1)<units*size*0.43){
    let split=1,upper=Math.max(2,lamps[0][0].length)
    while(split<lamps.length-1){
      const next=Math.max(2,lamps[split][0].length)
      if(upper+next/2>units/2)break
      upper+=next;split++
    }
    lampRow(ctx,sim,lamps.slice(0,split),east,down-size*0.34,size*0.47,available,upper,true)
    lampRow(ctx,sim,lamps.slice(split),east,down+size*0.34,size*0.47,available,units-upper,true)
  }else lampRow(ctx,sim,lamps,east,down,size,available,units,includeFaults)
  return true
}
function lampWeight(word,stacked){
  return Math.max(2,word.length)+(stacked&&wheelWarning(word)?1:0)
}
function lampRow(ctx,sim,lamps,east,down,size,available,units,includeFaults,stacked=false){
  const gap=size*0.18
  const unit=Math.min(size*(stacked?1.32:0.91),(available-gap*(lamps.length-1))/units)
  let left=east-(unit*units+gap*(lamps.length-1))/2
  for(const [sign,tint,progress,corners] of lamps){
    const width=lampWeight(sign,stacked)*unit
    if(corners)wheelLamp(ctx,corners,sign,left+width/2,down,width,size*1.3,tint)
    else{
      ctx.fillStyle=tint;ctx.fillRect(left,down-size*0.65,width,size*1.3)
      label(ctx,sign,left+width/2,down,Math.min(size,unit*1.3),'#10161c',700,false,width*0.92)
    }
    const level=progress??pedalLevel(sim,sign)
    if(level||progress===0){
      ctx.fillStyle='#163452';ctx.fillRect(left,down+size*0.49,width,size*0.16)
      ctx.fillStyle=light;ctx.fillRect(left,down+size*0.49,width*level,size*0.16)
    }
    left+=width+gap
  }
}
function brakeReferenceBlocked(sim){
  if(pedalsReleased(sim)||sim.reversing||sim.reverseCoast)return true
  const sample=pedalSample(sim)
  return sample?.previewBrake>0.025||sample?.previewHand>0.025||brakeTravel(sim,sample)>0.025||handTravel(sim)>0.025||brakeAssistDemand(sim)>0.045
}
function tyreChannelReading(channel,wheel){
  if(channel==='SLIP'){
    if(wheel.airborne||wheel.load<=0)return NaN
    if(Number.isFinite(wheel.hubSpeed)&&Number.isFinite(wheel.rimSpeed)){
      const difference=wheel.rimSpeed-wheel.hubSpeed
      return T.MathUtils.clamp(difference/Math.max(1,Math.abs(wheel.hubSpeed)),-2,2)
    }
    return wheel.slipRatio
  }
  if(channel==='LOAD')return wheel.load/wheel.staticLoad
  if(channel==='WEAR')return wheel.wear
}
function tyreChannelAlert(channel,wheel,reading){
  if(channel==='SLIP'){
    if(!(Math.abs(reading)>0.084+0.6/6.5))return 0
    const locked=wheel.handLocked&&Math.abs(wheel.hubSpeed)>6*0.6
    if(locked||wheel.slip>0.6)return 2
    return wheel.releaseDirection&&wheel.landingSlip?1:0
  }
  if(channel==='WEAR')return tyreWearLevel(reading)
  return 0
}
export function tyreWearLevel(reading){
  return Number.isFinite(reading)?reading>=1?2:reading>=0.75?1:0:0
}
export function flatSpotLevel(sim,wheel){
  if(sim.settings?.wear===false||!Number.isFinite(wheel.flatSpot)||wheel.flatSpot<=0.025)return 0
  return barSteps(wheel.flatSpot,100)
}
function tyreSamplesChanged(sim,previous,sameClock,channel){
  const wheels=sim.wheels||[]
  if(previous.length!==wheels.length)return true
  for(let index=0;index<wheels.length;index++){
    const wheel=wheels[index],sample=previous[index]
    if(wheel!==sample.wheel||tyreHeatLevel(sim,wheel.temperature)!==sample.level)return true
    if(channel==='SPOT'&&flatSpotLevel(sim,wheel)!==sample.flatSpot)return true
    if(tyreHeatLevel(sim,wheel.innerTemp??wheel.temperature)!==sample.innerLevel||tyreHeatLevel(sim,wheel.outerTemp??wheel.temperature)!==sample.outerLevel)return true
    if(Number.isFinite(wheel.pressureKPa)!==Number.isFinite(sample.pressureKPa)||Number.isFinite(wheel.brakeTemp)!==Number.isFinite(sample.brakeTemp))return true
    if(channel&&channel!=='SPOT'&&!(channel==='WEAR'&&sim.settings?.wear===false)){
      const reading=tyreChannelReading(channel,wheel)
      if(tyreChannelAlert(channel,wheel,reading)!==sample.alert)return true
      if(sameClock?!Object.is(reading,sample.reading):Number.isFinite(reading)!==Number.isFinite(sample.reading))return true
    }
    if(sameClock&&(!Object.is(wheel.temperature,sample.temperature)||!Object.is(wheel.brakeTemp,sample.brakeTemp)||!Object.is(wheel.pressureKPa,sample.pressureKPa)||
      waterLevel(sim,wheel)&&!Object.is(wheel.hydro,sample.hydro)||
      sim.settings?.wear!==false&&(!Object.is(wheel.wear,sample.wear)||!Object.is(wheel.innerWear,sample.innerWear)||!Object.is(wheel.outerWear,sample.outerWear))||
      !Object.is(wheel.innerTemp,sample.innerTemp)||!Object.is(wheel.outerTemp,sample.outerTemp)))return true
  }
  return false
}
const energyFields=['soc','temperature','derate','driveKW','regenKW','launch','attack','cooldown','lapUsed','lapRecovered','motorBudget']
function energySampleChanged(energy,sample,sameClock){
  if(sameClock)for(const field of energyFields)if(!Object.is(energy[field],sample[field]))return true
  if(Number.isFinite(energy.lapUseLimit)&&lapBudgetBand(energy.lapUsed,energy.lapUseLimit)!==lapBudgetBand(sample.lapUsed,energy.lapUseLimit))return true
  if(Number.isFinite(energy.lapRegenLimit)&&lapBudgetBand(energy.lapRecovered,energy.lapRegenLimit)!==lapBudgetBand(sample.lapRecovered,energy.lapRegenLimit))return true
  if(sample.torque.length!==(energy.motorTorque?.length??0))return true
  for(let index=0;index<sample.torque.length;index++){
    const previous=sample.torque[index],current=energy.motorTorque[index]
    if(sameClock&&!Object.is(previous,current))return true
    if(Number.isFinite(previous)!==Number.isFinite(current)||Number.isFinite(current)&&Math.sign(previous)!==Math.sign(current))return true
  }
  return false
}
// In a multi-screen cabin all displays see the same instantaneous controls.
// Keep each display's own history and cadence. A paused clock can still have
// new inputs, so the caller explicitly invalidates this record on every frame.
function panelSignals(sim,out){
  out.status=digitalPedalStatus(sim)
  out.cue=steeringCue(sim)
  out.axles=escAxles(sim)
  out.esc=digitalEsc(sim,out.axles)
  out.abs=digitalAbs(sim)
  out.tc=digitalTc(sim)
  out.faults=faultSignature(sim)
  out.upshift=shiftLightBand(sim)
  out.notice=shiftCaption(sim)
  out.target=out.notice?shiftTarget(sim):null
  return out
}
function panelRefresh(period,steering=false,tyres=false){
  const local={}
  const tyreSamples=[]
  const channel=typeof tyres==='string'?tyres:null
  let lastMeanLevel
  const energySample={torque:[]}
  let lastCue,lastSteer,lastDesired,lastMode,lastPending,lastTorque=0
  let lastSpeed,lastRev,lastShiftTime,lastManualHold,lastAccel,lastLateral,lastTurbo,lastIndex
  let lastInterventions,lastControlLevels,lastBlend,lastMixedFlow,lastCountdown,lastRecoveryWheels,lastFriction
  let lastSim,lastSample,lastReleased,lastPreview,lastReversePercent,lastReverseLimit,lastHold,lastReverseHint,lastCoast,lastInput,lastStopped
  let previous=-Infinity,lastGear,lastHand,lastLock,lastShift,lastManual,lastStatus,lastReset,lastWing,lastShiftTarget
  let lastAirbrake,lastTrim,lastDownforce
  let lastDrive,lastBrake,lastRegen,lastLimited,lastBattery,lastBoost,lastUpshift,lastNotice,lastFullInput,lastPowerLimit,lastRecoveryLimit,lastPack
  let lastLap,lastValid,lastFinish,lastGuide,lastFaults,lastSector,lastTime,lastStarted,lastSpeedLimit,lastCrawl,lastFlow,lastThermal
  let lastPlayer,lastCar,lastSetup,lastPath,lastDamage,lastWet,lastTarget,lastAbs,lastTc,lastEsc,lastRace,lastDriverReset,lastWear
  let lastAssist,lastStability
  return (sim,guide,frame)=>{
    const {status,cue:statusCue,axles,esc,abs,tc,faults,upshift,notice,target}=
      frame?.faults!=null?frame:panelSignals(sim,frame??local)
    const gear=indicatedGear(sim),hand=handbrakeLevel(sim)
    const shift=changingGear(sim),manual=manualGear(sim)
    const stopped=sim.speed===0
    const crawl=speedKmh(sim)<1?Math.sign(sim.speed):0
    const speedLimit=slowZone(sim)?speedKmh(sim)>80?2:1:0
    const lock=digitalHandbrake(sim)
    const drive=driveRequest(sim),brake=brakeRequest(sim),regen=sim.energy?.regenKW>0
    const sample=pedalSample(sim),released=sample?.released===true
    const blend=brake&&sim.energy?brakeBlend(sim):null
    let blendMode=blendState(blend)
    if(!powerSampleCurrent(sim,sample))blendMode=-1
    else if(sim.car?.id===51&&blend!==null)blendMode+=4*blendState(brakeBlend(sim,true))+16*blendState(brakeBlend(sim,false))
    const cue=steering?trackCue(sim,statusCue):statusCue
    const torque=steering&&!released&&!sim.finished?steeringBar(sim):0
    const steeringChanged=lastCue!==cue||steering&&(lastMode!==sample?.steerMode||lastPending!==sample?.steerPending||
      Math.sign(lastTorque)!==Math.sign(torque)||
      Math.sign(lastDesired||0)!==Math.sign(sim.steerTarget||0)||Math.sign(lastSteer||0)!==Math.sign(sim.steer||0)||
      (!sim.started||sim.clock===previous)&&(lastSteer!==sim.steer||lastDesired!==sim.steerTarget||lastTorque!==torque))
    const fullInput=(sample?.throttle===1?1:0)+(sample?.brake===1?2:0)+(handTravel(sim)===1?4:0)+(brakingWithGas(sim,sample)?8:0)
    const limited=throttleLimited(sim)?sim.throttle?1:2:0,energy=sim.energy
    const mixedFlow=sim.car?.id===51&&energy&&axlePower(sim,sample).mode
    const friction=energy&&tyres?powerBand(frictionPower(sim)):null
    let recoveryWheels=0
    if(regen&&(sim.car?.id===51||energy?.motors===4)){
      for(const wheel of sim.wheels||[])if(wheel.recoveryForce)recoveryWheels|=1<<wheelCorner(wheel)
    }
    const flow=energy&&Number.isFinite(energy.driveKW)&&Number.isFinite(energy.regenKW)?powerBand(energy.driveKW-energy.regenKW)+(energy.driveKW>0&&regen?5:0):null
    const thermal=energy&&temperatureBand(energy)
    const reverseProgress=status==='R…'?reversePercent(sim):0
    const reverseLimit=status==='0%'?reverseSpeedLimit(sim):''
    const hold=sim.speed===0?sim.hillHold:0,reverseHint=reverseBrakeHint(sim,status)
    const countdown=guide&&hold?holdCountdown(sim):null
    const battery=energy&&chargeText(energy.soc,energy)
    const powerLimit=energy&&deploymentLimit(sim),recovery=energy&&recoveryLimit(sim)
    const boost=energy&&(boostPhase(sim)||boostReady(sim)||boostLock(sim))
    const wing=sim.car?.id===60?spoilerStage(touringSpoiler(sim.speed)):sim.setup?.gt3||sim.setup?.formula?wingReadout(sim):''
    const wingChanged=wing!==lastWing||sim.setup?.gt3&&(sim.airbrake>0.1)!==(lastAirbrake>0.1)||
      sim.clock===previous&&((sim.setup?.gt3||sim.setup?.formula)&&sim.trim!==lastTrim||sim.setup?.gt3&&(sim.airbrake!==lastAirbrake||sim.downforce!==lastDownforce))
    const driveResampled=sim.reversing&&reverseSpeedBand(lastSpeed)!==reverseSpeedBand(sim.speed)||
      sim.clock===previous&&(lastSpeed!==sim.speed||lastRev!==sim.rev||lastShiftTime!==sim.shift||lastManualHold!==sim.manualHold||
      lastAccel!==sim.accel||lastLateral!==sim.lateral||lastTurbo!==sim.boost||lastIndex!==sim.index)
    const indicatorsChanged=driveResampled||lastBattery!==battery||lastPack!==energy||lastPowerLimit!==powerLimit||lastRecoveryLimit!==recovery||lastBoost!==boost||lastUpshift!==upshift||lastNotice!==notice||lastShiftTarget!==target||lastStopped!==stopped||lastSpeedLimit!==speedLimit||lastCrawl!==crawl||lastFlow!==flow||lastThermal!==thermal
    const pedalsChanged=friction!==lastFriction||recoveryWheels!==lastRecoveryWheels||mixedFlow!==lastMixedFlow||blendMode!==lastBlend||sample!==lastSample||released!==lastReleased||fullInput!==lastFullInput||lock!==lastLock||limited!==lastLimited||regen!==lastRegen||sim.reverseCoast!==lastCoast||!!drive!==!!lastDrive||!!brake!==!!lastBrake||
      !!hold!==!!lastHold||countdown!==lastCountdown||reverseHint!==lastReverseHint||reverseLimit!==lastReverseLimit||reverseProgress!==lastReversePercent||
      (sample?.powerPending||lastPreview||sim.clock===previous)&&(hand!==lastHand||drive!==lastDrive||brake!==lastBrake||hold!==lastHold||sample?.throttle!==lastInput)
    const valid=lapValid(sim),sector=guide?guide.sector:timedSector(sim),time=lapTime(sim)
    const timeChanged=time<lastTime||(sim.finished||sim.clock===previous)&&time!==lastTime
    const lapChanged=sim.lap!==lastLap||valid!==lastValid||sim.finished!==lastFinish||sim.driverResetLap!==lastDriverReset||sector!==lastSector||sim.started!==lastStarted||timeChanged
    const guideChanged=guide&&roadGuideChanged(guide,lastGuide,sim.clock===previous)
    const sameRun=lastSim===sim&&lastPlayer===sim.player&&lastCar===sim.car&&lastSetup===sim.setup&&lastPath===sim.path&&lastTarget===sim.practiceTarget
    const interventions=tyres?wheelInterventions(sim,abs,tc,esc?axles:0):0
    const controlLevels=(abs?barSteps(pedalLevel(sim,'ABS'),10):0)+16*(tc?barSteps(pedalLevel(sim,'TC'),10):0)
    const meanLevel=tyres&&sim.car?.id===39?tyreHeatLevel(sim,meanTyreTemperature(sim)):null
    const sameSettings=lastDamage===sim.settings?.damage&&lastWet===sim.settings?.wet&&lastWear===sim.settings?.wear&&lastRace===sim.settings?.race&&
      lastAssist===sim.settings?.assist&&lastStability===sim.settings?.stability&&lastAbs===abs&&lastTc===tc&&lastEsc===barSteps(esc,15)&&lastControlLevels===controlLevels
    if(sameRun&&sameSettings&&interventions===lastInterventions&&!steeringChanged&&!wingChanged&&faults===lastFaults&&!lapChanged&&!indicatorsChanged&&!guideChanged&&sim.clock>=previous&&sim.clock-previous<period&&gear===lastGear&&!pedalsChanged&&shift===lastShift&&manual===lastManual&&status===lastStatus&&sim.resetSerial===lastReset&&
      (!energy||!energySampleChanged(energy,energySample,sim.clock===previous))&&(!tyres||meanLevel===lastMeanLevel&&!tyreSamplesChanged(sim,tyreSamples,sim.clock===previous,channel)))return false
    if(energy){
      for(const field of energyFields)energySample[field]=energy[field]
      energySample.torque.length=energy.motorTorque?.length??0
      for(let index=0;index<energySample.torque.length;index++)energySample.torque[index]=energy.motorTorque[index]
    }
    if(tyres){
      lastMeanLevel=meanLevel
      tyreSamples.length=sim.wheels?.length??0
      for(let index=0;index<tyreSamples.length;index++){
        const wheel=sim.wheels[index]
        const sample=tyreSamples[index]??={}
        sample.wheel=wheel;sample.level=tyreHeatLevel(sim,wheel.temperature)
        sample.innerLevel=tyreHeatLevel(sim,wheel.innerTemp??wheel.temperature)
        sample.outerLevel=tyreHeatLevel(sim,wheel.outerTemp??wheel.temperature)
        sample.temperature=wheel.temperature;sample.innerTemp=wheel.innerTemp;sample.outerTemp=wheel.outerTemp
        sample.hydro=wheel.hydro;sample.wear=wheel.wear;sample.innerWear=wheel.innerWear;sample.outerWear=wheel.outerWear
        sample.pressureKPa=wheel.pressureKPa;sample.brakeTemp=wheel.brakeTemp
        if(channel==='SPOT')sample.flatSpot=flatSpotLevel(sim,wheel)
        else if(channel){
          sample.reading=tyreChannelReading(channel,wheel)
          sample.alert=tyreChannelAlert(channel,wheel,sample.reading)
        }
      }
    }
    lastInterventions=interventions;lastControlLevels=controlLevels;lastBlend=blendMode;lastMixedFlow=mixedFlow
    lastSpeed=sim.speed;lastRev=sim.rev;lastShiftTime=sim.shift;lastManualHold=sim.manualHold
    lastAccel=sim.accel;lastLateral=sim.lateral;lastTurbo=sim.boost;lastIndex=sim.index
    lastCue=cue;lastSteer=sim.steer;lastDesired=sim.steerTarget;lastTorque=torque
    lastMode=sample?.steerMode;lastPending=sample?.steerPending
    lastWing=wing;lastShiftTarget=target
    lastAirbrake=sim.airbrake;lastTrim=sim.trim;lastDownforce=sim.downforce
    lastBattery=battery;lastBoost=boost;lastUpshift=upshift;lastNotice=notice;lastStopped=stopped
    lastPack=energy;lastPowerLimit=powerLimit;lastRecoveryLimit=recovery
    lastSim=sim;lastSample=sample;lastReleased=released;lastPreview=sample?.powerPending;lastReversePercent=reverseProgress
    lastHold=hold;lastCountdown=countdown;lastReverseHint=reverseHint;lastReverseLimit=reverseLimit;lastCoast=sim.reverseCoast
    lastInput=sample?.throttle;lastFullInput=fullInput
    lastDrive=drive;lastBrake=brake;lastRegen=regen;lastLimited=limited;lastRecoveryWheels=recoveryWheels;lastFriction=friction
    lastGuide=guide;lastSpeedLimit=speedLimit
    lastCrawl=crawl;lastFlow=flow;lastThermal=thermal
    lastPlayer=sim.player;lastCar=sim.car;lastSetup=sim.setup;lastPath=sim.path;lastTarget=sim.practiceTarget
    lastDamage=sim.settings?.damage;lastWet=sim.settings?.wet;lastWear=sim.settings?.wear;lastAbs=abs;lastTc=tc
    lastAssist=sim.settings?.assist;lastStability=sim.settings?.stability
    lastFaults=faults;lastEsc=barSteps(esc,15)
    lastLap=sim.lap;lastValid=valid;lastFinish=sim.finished;lastRace=sim.settings?.race;lastDriverReset=sim.driverResetLap
    lastSector=sector;lastTime=time;lastStarted=sim.started
    previous=sim.clock;lastGear=gear;lastHand=hand;lastLock=lock;lastShift=shift;lastManual=manual;lastStatus=status;lastReset=sim.resetSerial
    return true
  }
}

function label(ctx,value,east,down,size,color=light,weight=600,slant=false,maxWidth){
  ctx.font=`${slant?'italic ':''}${weight} ${size}px Arial,sans-serif`
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle'
  if(maxWidth)ctx.fillText(value,east,down,maxWidth)
  else ctx.fillText(value,east,down)
}
function ring(ctx,east,down,radius,start,end,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(east,down,radius,start,end);ctx.stroke()
}
function circle(ctx,east,down,radius,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(east,down,radius,0,tau);ctx.fill()
}
function line(ctx,from,to,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);ctx.stroke()
}
function lapTime(sim){
  if(!sim.finished)return sim.time
  return completeLapRecord(sim)?sim.last:null
}
function lapValid(sim){
  if(!sim.finished)return sim.valid!==false
  if(sim.lastValid===false)return false
  return completeLapRecord(sim)?true:null
}
function practiceStart(sim){
  return !sim.finished&&sim.practiceTarget!=null&&sim.lap===1&&!sim.settings.race
}
function timedSector(sim){
  if(sim.settings?.race!==false||!sim.started||sim.finished||!sim.valid||practiceStart(sim))return null
  const next=nextTimedSplit(sim)
  return repeatedTimingLine(sim,sim.path?.track?.length,next)?null:next
}
function sectorReference(sim,sector){
  if(!sector)return null
  const number=timedReferenceNumber(sim)
  return Number.isSafeInteger(number)&&number>0&&number<sim.lap?number:null
}
function timingStatus(sim){
  if(sim.finished)return completeLapRecord(sim)?'':sim.lastValid===false?'VOID':'NO TIME'
  if(sim.settings.race)return ''
  if(practiceStart(sim))return 'OUT'
  if(sim.driverResetLap===sim.lap&&sim.valid===false)return 'RESET'
  return sim.valid===false?'VOID':''
}
function lapStatus(sim){
  if(sim.finished)return lapValid(sim)===false?'VOID':timingStatus(sim)
  if(sim.settings.race&&!lapValid(sim))return sim.driverResetLap===sim.lap?'RESET':'VOID'
  return timingStatus(sim)
}
function timingTitle(sim,normal='LAP TIME'){
  const status=lapStatus(sim)
  if(sim.finished)return status==='VOID'?'LAST VOID':status||'LAST LAP'
  if(status)return status==='VOID'?'INVALID':`${status} LAP`
  const sector=timedSector(sim)
  if(sector===0)return 'SPLIT OFF'
  if(sector)return `L${sim.lap}  S${sector}`
  return normal
}
function lapLabel(sim,compact=false){
  const status=lapStatus(sim)
  if(sim.finished)return status?`FIN ${status}`:`FIN L${sim.lap}`
  if(status)return compact?status:status==='OUT'?'OUT LAP':`L${sim.lap} ${status}`
  if(sim.settings.race)return `L${sim.lap}/${eventLaps(sim)}`
  const sector=timedSector(sim)
  if(sector!==null)return `L${sim.lap} S${sector||'–'}`
  return (compact?'L':'LAP ')+sim.lap
}
function lapMarker(sim){
  const status=lapStatus(sim)
  if(sim.finished)return status?`FIN ${status}`:`${sim.lap} FIN`
  if(status)return status
  if(sim.settings.race)return `${sim.lap}/${eventLaps(sim)}`
  const sector=timedSector(sim)
  return sector===null?String(sim.lap):`${sim.lap} S${sector||'–'}`
}
function clockTint(sim,normal=light,invalid=red,untimed='#ffbe41'){
  const valid=lapValid(sim)
  if(practiceStart(sim)||valid===null)return untimed
  return valid?normal:invalid
}
function clock(sim){
  const status=timingStatus(sim)
  if(status)return status
  const tenths=Math.round(lapTime(sim)*10)
  return `${Math.floor(tenths/600)}:${(tenths%600/10).toFixed(1).padStart(4,'0')}`
}
function pressureState(wheel,damageEnabled){
  if(!damageEnabled&&wheel.pressureLoss>0)return 0
  const low=wheel.pressureKPa<wheel.hotPressureKPa*0.8
  if(damageEnabled&&wheel.pressureLoss>=0.2)return 4
  if(damageEnabled&&wheel.leakRate>0)return low?3:2
  return low?1:0
}
function pressureLevel(wheel,damageEnabled){
  const state=pressureState(wheel,damageEnabled)
  return state>=3?2:state?1:0
}
function pressureWord(state){
  return state===4?'LOSS':state>=2?'LEAK':state?'TP':''
}
function warningReadings(sim){
  const queue=faultLamps(sim)
  const faultCount=queue.length
  const notice=shiftCaption(sim)
  appendDriverLamps(queue,sim,true,notice)
  const esc=!!digitalEsc(sim),abs=digitalAbs(sim),tc=digitalTc(sim)
  return {queue,faultCount,notice,esc,abs,tc}
}
function warnings(ctx,sim,east,down,size,activeOnly=false,readings=warningReadings(sim)){
  const {queue,faultCount,notice,esc,abs,tc}=readings
  if(activeOnly&&!abs&&!tc&&!esc&&!queue.length&&!notice)return false
  const states=[['ABS',abs,'#ffbe41'],['TC',tc,'#ffbe41'],[esc?'ESC':'DMG',esc,'#ffbe41']]
  const count=queue.length+Number(abs)+Number(tc)+Number(esc)+Number(!!notice)
  if(notice&&count<=2){
    const active=states.find(([,enabled])=>enabled)
    if(active)queue.push([active[0],active[2]])
    if(queue.length)lampRow(ctx,sim,queue,east-size*2.79,down,size,size*2.8,lampWeight(queue[0][0],false),true)
    shiftBadge(ctx,sim,notice,east+(queue.length?size*1.48:0),down,size*(queue.length?5.44:6.5),size*1.48)
    return true
  }
  if(count>3){
    let slot=faultCount
    for(const [word,active,tint] of states)if(active)queue.splice(slot++,0,[word,tint])
    return stackedLamps(ctx,sim,queue,faultCount,notice,east,down,size,size*8.4)
  }
  if(notice)queue.push([notice,'#ffca52'])
  let slot=2
  for(const [word,tint,progress,corners] of queue){
    while(slot>=0&&states[slot][1])slot--
    if(slot>=0)states[slot--]=[word,true,tint,progress,corners]
  }
  for(const [index,[word,active,tint,progress,corners]] of states.entries()){
    const offset=east+(index-1)*size*2.92
    if(word===notice){
      shiftBadge(ctx,sim,notice,offset,down,size*2.56,size*1.48)
      continue
    }
    if(corners){
      wheelLamp(ctx,corners,word,offset,down,size*2.56,size*1.48,tint)
      continue
    }
    ctx.fillStyle=active?tint:'#262d35';ctx.fillRect(offset-size*1.28,down-size*0.74,size*2.56,size*1.48)
    label(ctx,word,offset,down,word.length>3?size*0.8:size,active?'#0b0e10':'#969fa8',700,false,size*2.37)
    const level=active?progress??pedalLevel(sim,word):0
    if(progress===0||level){
      ctx.fillStyle=tint===red?'#461f24':'#163452';ctx.fillRect(offset-size*1.28,down+size*0.5,size*2.56,size*0.24)
      ctx.fillStyle=light;ctx.fillRect(offset-size*1.28,down+size*0.5,size*2.56*T.MathUtils.clamp(level,0,1),size*0.24)
    }
  }
  return true
}
function glint(ctx,width,height){
  ctx.save()
  ctx.lineWidth=Math.max(1,height*0.008);ctx.strokeStyle='#a7c8e826'
  ctx.strokeRect(0,0,width,height);ctx.restore()
}
function needle(ctx,east,down,angle,radius,tint){
  ctx.save();ctx.translate(east,down);ctx.rotate(angle)
  ctx.shadowColor='#000';ctx.shadowOffsetY=3;ctx.shadowBlur=6
  ctx.fillStyle=tint;ctx.beginPath();ctx.moveTo(-28,5);ctx.lineTo(radius,2);ctx.lineTo(radius,-2);ctx.lineTo(-28,-5);ctx.closePath();ctx.fill()
  ctx.restore();circle(ctx,east,down,14,'#020408');ring(ctx,east,down,13,0,tau,'#737781',1.5)
}
function backdrop(car){
  const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=416
  const ctx=displayContext(canvas)
  ctx.fillStyle='#030508';ctx.fillRect(0,0,1440,416)
  for(const [east,radius] of [[153,128],[419,154],[1287,128],[1021,154],[720,202]]){
    const gradient=ctx.createRadialGradient(east,204,18,east,204,radius)
    gradient.addColorStop(0,'#20272d');gradient.addColorStop(0.86,'#0d121a');gradient.addColorStop(1,'#020306')
    circle(ctx,east,208,radius,gradient);ring(ctx,east,208,radius-1,0,tau,east===720?'#757981':'#424b54',3)
    ring(ctx,east,208,radius-10,Math.PI*0.755,Math.PI*2.245,'#b4c0c9',2)
  }
  const maxTicks=car.cyl?Math.ceil(car.rpm/1000)+1:10
  const redline=car.cyl?car.rpm/(maxTicks*1000):0.94
  for(let step=0;step<=10*maxTicks;step++){
    const ratio=step/(10*maxTicks),angle=Math.PI*(0.735+ratio*1.53),major=step%10===0
    const mark=radius=>[720+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
    const tint=ratio>=redline?red:light
    line(ctx,mark(190),mark(major?168:step%5===0?175:182),tint,major?5:2)
    if(major)label(ctx,car.cyl?step/10:step,...mark(145),maxTicks>11?23:28,tint,700,true)
  }
  ring(ctx,720,208,184,Math.PI*(0.735+redline*1.53),Math.PI*2.265,'#ff211aa0',16)
  label(ctx,car.id===33?'GT3 RS':car.name.slice(0,12),720,120,26,light,800,true)
  label(ctx,car.cyl?'RPM × 1000':'POWER %',720,151,18,subtle)
  for(let step=0;step<=40;step++){
    const angle=Math.PI*(0.75+step*1.5/40),tick=radius=>[419+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
    line(ctx,tick(144),tick(step%5===0?125:136),light,step%5===0?4:1.5)
    if(step%5===0)label(ctx,step*10,...tick(103),19,subtle)
  }
  label(ctx,'km/h',419,254,22,subtle);label(ctx,'LAP',419,305,19,subtle)
  label(ctx,'G-FORCE',153,132,23)
  for(const radius of [28,56])ring(ctx,153,210,radius,0,tau,'#5f707f',1.5)
  line(ctx,[87,210],[219,210],'#8594a2',1.5);line(ctx,[153,145],[153,275],'#8594a2',1.5)
  label(ctx,'TRACK',1021,95,24)
  label(ctx,'INPUT',1287,131,21)
  ctx.fillStyle='#343d49';ctx.fillRect(1264,176,94,18);ctx.fillRect(1264,222,94,18)
  return canvas
}

function telemetry(car,compact){
  const width=compact?800:1440,height=compact?218:416
  const map=screenTexture(width,height),ctx=map.image.getContext('2d')
  const refresh=panelRefresh(compact?0.09:0.032,true)
  function update(sim){
    if(!refresh(sim))return
    const speed=speedReading(sim),gear=indicatedGear(sim,car.cyl?sim.gear:'D')
    ctx.fillStyle='#070b10';ctx.fillRect(0,0,width,height)
    if(compact){
      ctx.fillStyle='#131920';ctx.fillRect(0,0,width,54)
      label(ctx,'TRACK',87,29,28,light,700,true)
      warnings(ctx,sim,381,27,26)
      label(ctx,sim.settings.wet?'WET':'DRY',677,29,26,subtle)
      ctx.fillStyle=red;ctx.fillRect(21,51,132,4)
      label(ctx,clock(sim),165,110,61,clockTint(sim),700,false,257)
      label(ctx,lapLabel(sim),164,172,28,clockTint(sim,subtle),600,false,245)
      label(ctx,speed,361,109,63,light,700,true,112)
      label(ctx,'km/h',361,172,25,subtle)
      fuelGaugeText(ctx,sim,750,29,19,88)
      ctx.fillStyle=upshiftLight(sim)?red:'#29323e';ctx.fillRect(432,81,53,100)
      label(ctx,gear,459,132,String(gear).length>1?33:51,light,700,false,47)
    }else{
      const gradient=ctx.createLinearGradient(0,0,0,370)
      gradient.addColorStop(0,'#101d2c');gradient.addColorStop(1,'#050608')
      ctx.fillStyle=gradient;ctx.fillRect(4,4,1432,405)
      for(let segment=0;segment<36;segment++){
        const tint=segment<22?'#44d19d':segment<30?'#ffd34f':'#ff453d'
        ctx.fillStyle=segment+1<=sim.rev*36?tint:'#2c3440';ctx.fillRect(22+segment*39,28,33,31)
      }
      label(ctx,lapLabel(sim),201,134,44,clockTint(sim,subtle),600,false,345)
      label(ctx,clock(sim),201,217,71,clockTint(sim),600,false,345)
      warnings(ctx,sim,197,317,34)
      line(ctx,[392,91],[392,317],'#56606c',3)
      line(ctx,[1002,91],[1002,317],'#56606c',3)
      label(ctx,gear,533,197,String(gear).length>1?155:219,upshiftLight(sim,0.94)?red:'#ffcc40',800,true,205)
      label(ctx,speed,812,177,154,light,800,true,289)
      label(ctx,'km/h',812,277,35,subtle)
      label(ctx,`${Math.round(sim.rev*car.rpm)} RPM`,702,358,48)
      label(ctx,car.name,1221,119,46,light,700,true,367)
      fuelGaugeText(ctx,sim,1221,265,31,365)
      label(ctx,sim.settings.wet?'WET':'DRY',1221,329,36,subtle)
    }
    const across=compact?575:1181,down=compact?95:194,length=compact?187:208
    for(const [index,word,level,tint] of [[0,driveLabel(sim),driveRequest(sim),'#62e6b0'],[1,brakeLabel(sim),brakeRequest(sim),red]]){
      const lineY=down+index*(compact?54:64)
      label(ctx,word,across-(compact?46:68),lineY,compact?26:36,subtle,600,false,compact?74:106)
      ctx.fillStyle='#2b323c';ctx.fillRect(across,lineY-12,length,24)
      if(index)brakeFill(ctx,sim,across,lineY-12,length*(level||0),24)
      else{ctx.fillStyle=tint;ctx.fillRect(across,lineY-12,length*(level||0),24)}
    }
    if(compact)steeringTrack(ctx,sim,637,190,263,22)
    else steeringTrack(ctx,sim,1215,379,369,27)
    glint(ctx,width,height);map.needsUpdate=true
  }
  return {map,update}
}

function instrumentHistoryReset(){
  let priorSim,player,car,setup,path,serial,clock
  return sim=>{
    const reset=priorSim!==sim||player!==sim.player||car!==sim.car||setup!==sim.setup||path!==sim.path||serial!==sim.resetSerial||clock>sim.clock
    priorSim=sim;player=sim.player;car=sim.car;setup=sim.setup;path=sim.path;serial=sim.resetSerial;clock=sim.clock
    return reset
  }
}
function mechanicalPanel(car){
  const ford=car.id===13,porsche=car.id===12,lotus=car.id===5,rotary=car.id===11,classic=car.type==='C'
  const brakes=brakeSystem(car),degrees=value=>ford?value*1.8+32:value
  const scale=Math.ceil(car.rpm/1000)+1
  const ivory=ford?'#ebe8da':porsche?'#f9f5eb':lotus?'#e9d29f':classic?'#fff5d7':'#fafafa'
  const start=0.77*Math.PI,span=1.46*Math.PI
  const instrumentAngle=(index,fraction)=>{
    if(index===4)return tau*fraction-Math.PI/2
    if(!porsche)return start+fraction*span
    const degrees=!index?15+280*fraction:index===1?218+104*fraction:132+276*fraction
    return degrees*Math.PI/180
  }
  const gauges=[
    {title:car.id===14?'GIRI × 1000':porsche?'1/min × 1000':'RPM × 1000',max:scale,steps:scale,limit:car.rpm/1000,radius:rotary?0.055:0.048,read:sim=>sim.rev*car.rpm/1000},
    {title:ford?'MPH':'KM/H',max:ford?220:360,steps:ford?11:9,read:sim=>speedKmh(sim)/(ford?kmPerMile:1)},
    {title:ford?'BRAKE °F':'BRAKE °C',max:ford?1800:1000,steps:ford?6:5,warn:degrees(brakes.fade),limit:degrees(brakes.fade+brakes.range*0.5),radius:0.033,read:sim=>peakDegrees(sim,'brakeTemp')},
    {title:ford?'TYRE °F':'TYRE °C',max:ford?320:160,steps:4,radius:0.033,read:sim=>peakDegrees(sim,'temperature')},
    {title:'SEC',max:60,steps:12,radius:0.034,read:sim=>timingStatus(sim)?0:lapTime(sim)%60}
  ]
  function peakDegrees(sim,field){
    const peak=peakWheelTemperature(sim,field)
    return peak===null?0:degrees(peak)
  }
  const engine=porsche||ford?{oilHeat:82,oilPressure:0,fuel:1,lowFuel:false}:null
  if(porsche){
    gauges.length=3
    gauges[1]={title:'°C',max:80,steps:4,read:()=>engine.oilHeat-40}
    gauges[2]={title:'kp/cm²',max:10,steps:10,read:()=>engine.oilPressure}
  }else if(ford){
    gauges.push(
      {title:'OIL °F',max:300,steps:6,read:()=>degrees(engine.oilHeat)},
      {title:'OIL PSI',max:120,steps:6,read:()=>engine.oilPressure*14.22334},
      {title:'FUEL %',max:100,steps:4,read:sim=>(fuelGaugeState(sim)?.fraction??engine.fuel)*100}
    )
  }else if(!classic){
    gauges.length=lotus?4:3
    gauges[1].radius=lotus?0.034:0.031
    gauges[2].radius=0.028
    if(lotus)gauges[3].radius=0.028
  }
  if(classic)for(const [index,gauge] of gauges.entries())gauge.radius=classicGaugeLayout[car.id][index][2]
  const tile=384
  let tyreTarget
  function face(ctx,index){
      const {title,max,steps,warn,limit}=gauges[index]
      ctx.save();ctx.translate(tile*(index+0.5),tile/2)
      const fade=ctx.createRadialGradient(-37,-49,0,0,0,192)
      fade.addColorStop(0,ford?'#333537':porsche?'#252927':'#2d2928');fade.addColorStop(0.87,'#111316');fade.addColorStop(1,'#040507')
      circle(ctx,0,0,192,fade)
      if(porsche){
        const divisions=index===1?2:5,count=steps*divisions
        const angle=fraction=>instrumentAngle(index,fraction)
        if(index===1)for(const radius of [147,176])ring(ctx,0,0,radius,angle(0),angle(1),ivory,3)
        if(index===2)ring(ctx,0,0,175,angle(0),angle(1),ivory,8)
        for(let tick=index?0:5;tick<=count;tick++){
          const major=tick%divisions===0,phase=angle(tick/count)
          const at=radius=>[radius*Math.cos(phase),radius*Math.sin(phase)]
          if(index===1)line(ctx,at(177),at(147),ivory,major?6:3)
          else line(ctx,at(184),at(major?164:173),ivory,major?7:3)
          if(major)label(ctx,(index===1?40:0)+tick*max/count,...at(index===1?119:135),index===1?27:36,ivory,700)
        }
        if(index)label(ctx,title,0,index===1?-48:104,29,ivory,600)
        else label(ctx,'VDO',150,0,16,ivory,700)
        ring(ctx,0,0,187,0,tau,'#656462',2)
        ctx.restore();return
      }
      const timer=index===4,angle=fraction=>instrumentAngle(index,fraction)
      if(ford&&!index){
        ring(ctx,0,0,183,angle(limit/max),angle(1),'#cf472d',7)
        for(let tick=0;tick<=steps*10;tick++){
          const major=tick%10===0,half=tick%5===0,phase=angle(tick/(steps*10))
          const point=radius=>[Math.cos(phase)*radius,Math.sin(phase)*radius]
          line(ctx,point(176),point(major?145:half?154:162),ivory,major?5:half?3:2)
          if(major)label(ctx,tick/10,...point(120),32,ivory,500)
        }
        label(ctx,'R.P.M.',0,-68,20,ivory,600)
        label(ctx,'× 1000',0,67,19,ivory,500)
        for(const east of [-46,46]){
          circle(ctx,east,0,6,'#484a49');circle(ctx,east,0,4,'#161818')
          line(ctx,[east-2,-2],[east+2,2],'#656967',1.5)
        }
        ctx.restore();return
      }
      if(warn)ring(ctx,0,0,166,angle(warn/max),angle(limit/max),'#bc7b1a',23)
      if(index===3&&tyreTarget!==undefined){
        const marks=[0,...tyreBands.map(delta=>T.MathUtils.clamp(degrees(tyreTarget+delta)/max,0,1)),1]
        const inks=['#316a9e','#5897ad','#527748','#bc7b1a','#b93123']
        for(const [band,ink] of inks.entries())ring(ctx,0,0,166,angle(marks[band]),angle(marks[band+1]),ink,23)
      }
      if(limit)ring(ctx,0,0,166,angle(limit/max),angle(1),'#b93123',23)
      ring(ctx,0,0,178,angle(0),angle(1),ivory,2)
      for(let tick=0;tick<=steps*5-(timer?1:0);tick++){
        const major=tick%5===0,ratio=tick/(steps*5),phase=angle(ratio)
        const point=radius=>[Math.cos(phase)*radius,Math.sin(phase)*radius]
        line(ctx,point(176),point(major?148:165),ivory,major?5:2.7)
        if(major)label(ctx,Math.round(ratio*max),...point(119),index===2?25:30,ivory,porsche?500:700)
      }
      if(!timer)label(ctx,title,0,78,index?26:22,ivory,600)
      if(!index)label(ctx,car.name.toUpperCase(),0,115,20,ivory,600)
      ring(ctx,0,0,185,Math.PI*1.11,Math.PI*1.86,'#ffffff38',3)
      ctx.restore()
  }
  const map=texture(tile*gauges.length,tile,ctx=>gauges.forEach((gauge,index)=>face(ctx,index)))
  const screen=map.image.getContext('2d'),original=document.createElement('canvas')
  original.width=184;original.height=78
  original.getContext('2d').drawImage(map.image,100,315,184,42,0,0,184,42)
  const speedCenter=tile*1.5,limitText=ford?slowLimitMph:'80'
  original.getContext('2d').drawImage(map.image,speedCenter-79,288,158,36,0,42,158,36)
  let previousLimit=0
  const historyReset=instrumentHistoryReset()
  let previous=-1,previousSignal=0,previousStatus='',previousTimer,previousTint,previousLevel=0
  let peak=0
  function updateEngine(sim,reset,delta){
    const fraction=T.MathUtils.clamp(gauges[0].read(sim)/gauges[0].max,0,1)
    peak=reset?fraction:Math.max(peak,fraction)
    const load=T.MathUtils.clamp(sim.throttle*sim.rev,0,1),cooling=Math.min(1,Math.abs(sim.speed)/55)
    engine.oilHeat=reset?82:T.MathUtils.damp(engine.oilHeat,89+39*load-10*cooling,1/57,delta)
    engine.oilPressure=T.MathUtils.clamp(fraction*10*(1.12-(engine.oilHeat-82)*0.005),0,8.2)
    engine.fuel=reset?1:Math.max(0,engine.fuel-delta*(0.000012+load*0.00042))
    if(porsche)engine.lowFuel=fuelGaugeState(sim)?.low??(engine.fuel<0.1)
    if(porsche)gauges[0].peak.rotation.z=-instrumentAngle(0,peak)
  }
  function advance(sim){
    const delta=sim.clock-previous
    const reset=historyReset(sim)
    if(gauges[3]&&tyreTarget!==tyreOptimum(sim)){
      tyreTarget=tyreOptimum(sim)
      screen.clearRect(tile*3,0,tile,tile);face(screen,3);map.needsUpdate=true
    }
    if(engine)updateEngine(sim,reset,delta)
    for(const [index,gauge] of gauges.entries()){
      const target=T.MathUtils.clamp(gauge.read(sim)/gauge.max,0,1)
      if(reset||delta>0.35||index===4){
        gauge.fraction=target;gauge.velocity=0
      }else if(classic&&index===0&&delta>0){
        const rate=ford?42:porsche?52:47,decay=Math.exp(-rate*delta)
        const offset=gauge.fraction-target,impulse=gauge.velocity+rate*offset
        const fraction=target+(offset+impulse*delta)*decay
        gauge.fraction=T.MathUtils.clamp(fraction,0,1)
        gauge.velocity=fraction===gauge.fraction?(gauge.velocity-impulse*rate*delta)*decay:0
      }else if(delta>0)gauge.fraction=T.MathUtils.damp(gauge.fraction,target,index===0?29:index===1?11:4,delta)
      gauge.sampleClock=sim.clock
      gauge.needle.rotation.z=-instrumentAngle(index,gauge.fraction)
    }
    previous=sim.clock
  }
  return {map,gauges,engine,advance:classic?advance:null,update(sim){
    advance(sim)
    if(gauges.length>=5){
      const timer=lapStatus(sim)||(sim.finished?'FIN':'SEC'),tint=clockTint(sim,ivory)
      if(timer!==previousTimer||tint!==previousTint){
        previousTimer=timer;previousTint=tint
        const center=tile*4.5
        screen.fillStyle='#111316';screen.fillRect(center-59,241,118,34)
        label(screen,timer,center,258,26,tint,600,false,111)
        map.needsUpdate=true
      }
    }
    const limit=!porsche&&slowZone(sim)?speedKmh(sim)>80?2:1:0
    if(previousLimit!==limit){
      previousLimit=limit
      screen.drawImage(original,0,42,158,36,speedCenter-79,288,158,36)
      if(limit){
        screen.fillStyle=limit===2?red:'#ffcd69';screen.fillRect(speedCenter-79,288,158,36)
        label(screen,(limit===2?'OVER ':'LIM ')+limitText,speedCenter,306,23,'#131418',700,false,148)
      }
      map.needsUpdate=true
    }
    const status=analogPedalStatus(sim),manual=manualGear(sim)&&!pedalsReleased(sim)
    const absActive=digitalAbs(sim),tcActive=digitalTc(sim),esc=barSteps(digitalEsc(sim),40)
    const hand=sim.finished?0:handbrakeLevel(sim),lock=hand?handbrakeLabel(sim):''
    const limited=status==='BAS'&&throttleLimited(sim)
    const signal=(sim.reversing?1:manual?2:0)+(absActive?4:0)+(tcActive?8:0)+
      (lock==='LOCK'||lock==='HBL'?16:0)+(lock==='LOCK'||lock==='HBR'?32:0)+(limited?sim.throttle?64:128:0)
    const abs=absActive?barSteps(pedalLevel(sim,'ABS'),40):0
    const traction=tcActive?barSteps(pedalLevel(sim,'TC'),40):0
    const progress=status==='R…'?reversePercent(sim):barSteps(pedalLevel(sim,status),40)
    const reduction=limited?barSteps(pedalLevel(sim,'LIM'),40):0
    const level=hand+128*(abs+64*(traction+64*(esc+64*(progress+128*reduction))))
    if(previousSignal!==signal||previousStatus!==status||previousLevel!==level){
      previousSignal=signal;previousStatus=status;previousLevel=level
      screen.drawImage(original,0,0,184,42,100,315,184,42)
      const reverseLamps=sim.reversing&&(absActive||tcActive||esc||hand||status)
      if(sim.reversing)label(screen,'R',reverseLamps?262:192,336,32,ivory,700)
      driveLamps(screen,sim,reverseLamps?172:192,336,20,false,reverseLamps?137:168)
      map.needsUpdate=true
    }
  }}
}

function mp44Display(car){
  return digitalSurface(768,256,0.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#07090d';ctx.fillRect(0,0,768,128)
    const rpm=sim.rev*car.rpm
    for(let index=0;index<=40;index++){
      const east=44+index*17,major=index%5===0,threshold=6000+index*200
      if(major)label(ctx,threshold/1000,east,24,30,'#d2d7d7')
      line(ctx,[east,major?44:55],[east,67],'#c5c8c4',major?4:2)
      ctx.fillStyle=rpm<threshold?'#252727':threshold>=car.rpm*0.96?'#ff4730':'#f6b564'
      ctx.fillRect(east-6,72,13,43)
    }
    const fade=ctx.createLinearGradient(0,128,0,256)
    fade.addColorStop(0,'#958765');fade.addColorStop(1,'#d0c098')
    ctx.fillStyle=fade;ctx.fillRect(0,128,768,128)
    label(ctx,indicatedGear(sim),79,197,109,'#28291e',800)
    line(ctx,[150,140],[150,244],'#484632',5)
    label(ctx,speed,281,197,104,'#28291e',800,false,209)
    label(ctx,'km/h',452,204,40,'#28291e',600,false,103)
    const discs=discSummary(sim)
    const lamps=driveLamps(ctx,sim,644,sim.finished?224:discs?173:195,26)
    if(discs)label(ctx,discs,644,224,22,'#14283a',800,false,221)
    if(sim.finished||!lamps)label(ctx,clock(sim),644,lamps?168:195,lamps?50:64,clockTint(sim,'#28291e','#8a1717','#654917'),600,false,224)
  })
}

function segmentedDisplay(){
  const lit='#ffb858',unlit='#402010'
  const segments=[[8,4,38,7],[46,11,7,38],[46,58,7,38],[8,96,38,7],[1,58,7,38],[1,11,7,38],[8,50,38,7]]
  const masks=[63,6,91,79,102,109,125,7,127,111]
  return digitalSurface(544,224,0.067,(ctx,sim)=>{
    ctx.fillStyle='#1c1109';ctx.fillRect(0,0,544,224)
    const digit=(value,east,down,scale,tint=lit)=>{
      const mask=masks[value]||0
      for(const [index,[left,top,width,height]] of segments.entries()){
        ctx.fillStyle=mask&(1<<index)?tint:unlit
        ctx.fillRect(east+left*scale,down+top*scale,width*scale,height*scale)
      }
    }
    if(sim.reversing)label(ctx,'R',64,112,157,lit,900)
    else digit(sim.gear,15,17,1.77)
    line(ctx,[127,15],[127,209],lit,3)
    const status=timingStatus(sim)
    if(status)label(ctx,status,332,76,83,clockTint(sim,lit,red,lit),800,false,352)
    else{
      const tenths=Math.round(lapTime(sim)*10)
      const seconds=String(tenths%600).padStart(3,'0')
      const minutes=String(Math.floor(tenths/600)).padStart(2,'0')
      const tint=clockTint(sim,lit)
      ctx.save();ctx.translate(145,0);ctx.scale(132/(66*minutes.length),1)
      for(const [index,value] of [...minutes].entries())digit(value,index*66,16,1.06,tint)
      ctx.restore()
      for(const [index,value] of [...seconds].entries())digit(value,[300,366,460][index],16,1.06,tint)
      for(const down of [52,92])circle(ctx,282,down,6,tint)
      circle(ctx,442,119,6,tint)
    }
    if(!driveLamps(ctx,sim,222,176,19))label(ctx,lapLabel(sim),222,176,practiceStart(sim)?31:39,clockTint(sim,lit,red,lit),800,false,164)
    const peak=peakWheelTemperature(sim,'temperature')
    label(ctx,`TYRE ${tyreTemperature(sim,peak)} °C`,426,176,34,lit,800,false,211)
    glint(ctx,544,224)
  },{tyres:true})
}

const percentageLabels=Array.from({length:101},(_,percent)=>percent+'%')
export function percentText(fraction){
  if(!Number.isFinite(fraction))return '–'
  if(fraction>0&&fraction<0.01)return '<1%'
  if(fraction<1&&fraction>0.99)return '>99%'
  return percentageLabels[Math.round(T.MathUtils.clamp(fraction,0,1)*100)]
}
export function chargeText(soc,battery){
  if(battery?.road?.electricReverse&&soc>0&&soc<0.01)return '<1%'
  const threshold=Math.round(soc*100)/100
  if(battery&&soc!==threshold&&(threshold===0.95||battery.type==='EV'&&(threshold===0.14||threshold===0.02)||(battery.prototype||battery.road)&&threshold===0.07)){
    return (soc<threshold?'<':'>')+percentText(threshold)
  }
  return percentText(soc)
}
function thresholdText(value,thresholds){
  if(!Number.isFinite(value))return '–'
  const rounded=Math.round(value)
  if(rounded===value||!thresholds.includes(rounded))return String(rounded)
  return (value<rounded?'<':'>')+rounded
}
const electricThresholds=[50,51,55,62,67],hybridThresholds=[64,83]
export function batteryTemperature(battery){
  return thresholdText(battery?.temperature,battery?.type==='ERS'?hybridThresholds:electricThresholds)
}
function temperatureBand(battery){
  if(!Number.isFinite(battery.temperature))return -1
  const thresholds=battery.type==='ERS'?hybridThresholds:electricThresholds
  for(let index=0;index<thresholds.length;index++){
    if(battery.temperature<thresholds[index])return index*2
    if(battery.temperature===thresholds[index])return index*2+1
  }
  return thresholds.length*2
}
function lowCharge(battery){
  if(!Number.isFinite(battery.soc))return false
  if(battery.type==='EV')return battery.soc<0.14
  return !!(battery.road||battery.prototype)&&battery.soc<0.07
}
function chargeTint(battery,normal=light){
  if(!Number.isFinite(battery?.soc))return subtle
  return battery.soc<=0||lowCharge(battery)?red:normal
}
function dischargePower(battery){
  return battery.type==='ERS'?Math.min(battery.peak/0.93,battery.road?.dischargeLimit??Infinity):battery.dischargeLimit
}
function recoveryPower(sim){
  return sim.energy.recovery*(sim.car?.id===32?0.81:1)
}
function electricTempTint(temperature,normal=light){
  if(!Number.isFinite(temperature))return subtle
  return temperature>=62?red:temperature>51?'#ffbe41':normal
}
function boostDisplay(sim){
  return sim.energy?.soc>0&&!sim.finished&&!pedalsReleased(sim)&&!sim.reversing&&!sim.reverseCoast&&!(sim.reverseTime>0)
}
function boostPhase(sim){
  if(!boostDisplay(sim))return ''
  const {launch,attack,cooldown}=sim.energy
  if(launch&&driveRequest(sim)>=0.5)return 'LAUNCH'
  return attack?'ATTACK':cooldown?'COOLDOWN':''
}
function boostAvailable(sim){
  return (sim.car?.id===48||sim.car?.id===51)&&boostDisplay(sim)&&brakePowerCurrent(sim)&&!rollingBack(sim)&&!brakeRequest(sim)&&!handTravel(sim)&&!pedalSample(sim)?.previewBrake
}
function boostSpeedAllowed(sim){
  return sim.car.id===51||Math.abs(sim.speed)<1||sim.speed>12
}
function boostReady(sim){
  const {energy}=sim
  if(!boostAvailable(sim))return false
  if(energy.cooldown||!Number.isFinite(energy.soc)||!Number.isFinite(energy.temperature)||energy.soc<=0.14||energy.temperature>=55)return false
  if(pedalDemand(sim.assistThrottle??1,sim.speed,0.55)<=0.94)return false
  return boostSpeedAllowed(sim)
}
function boostLock(sim){
  if(!boostAvailable(sim))return ''
  const {energy}=sim
  if(energy.cooldown||energy.attack||energy.launch||!(driveRequest(sim)>0.94))return ''
  const low=Number.isFinite(energy.soc)&&energy.soc<=0.14,hot=Number.isFinite(energy.temperature)&&energy.temperature>=55
  return low&&hot?'LOW + HOT':hot?'PACK HOT':low?'LOW SOC':boostSpeedAllowed(sim)?'':'SPEED BAND'
}
function boostTime(seconds){
  return (Math.ceil(seconds*10-1e-8)/10).toFixed(1)+' s'
}
export function powerReading(kilowatts){
  if(!Number.isFinite(kilowatts))return '–'
  if(!kilowatts)return '0'
  const amount=Math.abs(kilowatts)
  if(amount<0.001)return kilowatts<0?'>-0.001':'<0.001'
  if(amount<0.1)return kilowatts.toPrecision(2)
  const magnitude=amount<10?amount.toFixed(1):String(Math.round(amount))
  return kilowatts<0?'-'+magnitude:magnitude
}
function powerBand(kilowatts){
  if(!Number.isFinite(kilowatts))return null
  if(!kilowatts)return 0
  return Math.sign(kilowatts)*(Math.abs(kilowatts)<0.1?1:2)
}
function powerMetric(kilowatts){
  const watts=Math.abs(powerBand(kilowatts))===1
  return {reading:powerReading(watts?kilowatts*1000:kilowatts),unit:watts?'W':'kW'}
}
export function powerText(kilowatts){
  if(!Number.isFinite(kilowatts))return '–'
  const {reading,unit}=powerMetric(kilowatts)
  return `${reading} ${unit}`
}
function torqueText(torque){
  if(!Number.isFinite(torque))return '–'
  if(torque&&Math.abs(torque)<1)return torque<0?'>-1':'<1'
  return String(Math.round(torque))
}
function frictionPower(sim){
  if(!sim.speed&&!sim.lat&&!sim.yawRate&&pedalSample(sim)?.speed)return null
  let heat=0
  for(const wheel of sim.wheels)heat+=wheel.brakeHeat||0
  return heat*0.001
}
function powerSampleCurrent(sim,sample){
  if(sim.finished||sample?.released||sample?.powerPending)return false
  if(sample?.previewHand>sample?.appliedHand)return false
  const resumed=sample?.liveThrottle>0&&!sample.appliedThrottle&&!sim.reverseCoast&&sim.assistThrottle!==0
  if((sample?.previewBrake||resumed)&&sim.energy?.coast>0&&sim.energy.regenKW>0&&!sim.energy.driveKW&&!brakeRequest(sim))return false
  return sample?sample.battery===sim.energy&&sample.wheels===sim.wheels:!pedalSamples.has(sim)
}
function brakePowerCurrent(sim,sample=pedalSample(sim)){
  return Number.isFinite(sim.energy?.driveKW)&&Number.isFinite(sim.energy?.regenKW)&&powerSampleCurrent(sim,sample)
}
export function netBatteryPower(sim){
  if(!brakePowerCurrent(sim))return null
  const net=sim.energy.driveKW-sim.energy.regenKW
  return Number.isFinite(net)?net:null
}
function workReading(recovered,friction){
  const total=recovered+friction
  if(!(total>0)||!Number.isFinite(total))return null
  if(friction<=Number.EPSILON*total*8)friction=0
  return {blend:friction?recovered/total:1,recovered:recovered*0.001,friction:friction*0.001}
}
function brakeWork(sim,front){
  const sample=pedalSample(sim)
  if(!sample||!brakePowerCurrent(sim,sample)||!(sim.speed*sample.speed>0))return null
  if(!(brakeTravel(sim,sample)>0)||sample.appliedHand||assistedBraking(sim))return null
  if(!sample.brakeWork){
    let frontRegen=0,rearRegen=0,frontHeat=0,rearHeat=0
    for(const wheel of sim.wheels||[]){
      const recovered=Math.max(0,wheel.recoveryForce*wheel.signedSpeed)
      const friction=Math.max(0,wheel.brakeHeat)
      if(wheel.front){frontRegen+=recovered;frontHeat+=friction}
      else{rearRegen+=recovered;rearHeat+=friction}
    }
    sample.brakeWork={front:workReading(frontRegen,frontHeat),rear:workReading(rearRegen,rearHeat),total:workReading(frontRegen+rearRegen,frontHeat+rearHeat)}
  }
  return front===undefined?sample.brakeWork.total:front?sample.brakeWork.front:sample.brakeWork.rear
}
export function brakeBlend(sim,front){
  return brakeWork(sim,front)?.blend??null
}
function blendState(blend){
  return blend===null?0:blend===0?1:blend===1?3:2
}
function brakeFill(ctx,sim,left,top,width,height){
  const blend=brakeBlend(sim)
  ctx.fillStyle=blend===null?red:'#ff9954';ctx.fillRect(left,top,width,height)
  if(blend>0){
    ctx.fillStyle='#53e9c7';ctx.fillRect(left,top,width*blend,height)
  }
}
function blendReadout(ctx,blend,east,down,width,size){
  const text=blend===0?'FRIC':`REG ${percentText(blend)}`
  label(ctx,text,east,down,size,blend===0?'#ff9954':'#53e9c7',800,false,width)
  const left=east-width/2,top=down+size*0.57,height=Math.max(3,size*0.16)
  ctx.fillStyle='#ff9954';ctx.fillRect(left,top,width,height)
  if(blend>0){ctx.fillStyle='#53e9c7';ctx.fillRect(left,top,width*blend,height)}
}
function axleBrakeReadout(ctx,work,down,drive){
  const driving=drive>0&&!work.recovered
  const text=driving?'DRV '+powerText(drive*0.001):'REG '+powerText(work.recovered)
  label(ctx,text,748,down,24,driving?'#a9dcff':'#53e9c7',700,false,181)
  label(ctx,percentText(work.blend),891,down,24,light,800,false,91)
  label(ctx,`FRIC ${powerText(work.friction)}`,1034,down,24,'#ff9954',700,false,181)
  ctx.fillStyle='#ff9954';ctx.fillRect(657,down+17,468,5)
  ctx.fillStyle='#53e9c7';ctx.fillRect(657,down+17,468*work.blend,5)
}
function axlePowerReadout(ctx,watts,total,down,coasting,mixed){
  const recovery=watts<0||coasting
  const fraction=Math.abs(watts)/total
  const tint=recovery?'#53e9c7':'#a9dcff'
  const title=!watts?'IDLE':coasting?'LIFT REG':recovery?'REGEN':'DRIVE'
  const text=`${title} ${powerText(Math.abs(watts)*0.001)}`
  if(mixed){
    label(ctx,text,891,down,24,tint,700,false,458)
    line(ctx,[657,down+19],[1125,down+19],watts?tint:'#405669',4)
    return
  }
  label(ctx,text,800,down,24,tint,700,false,272)
  label(ctx,percentText(fraction),1034,down,24,light,800,false,165)
  ctx.fillStyle='#405669';ctx.fillRect(657,down+17,468,5)
  ctx.fillStyle=tint;ctx.fillRect(657,down+17,468*fraction,5)
}
function deploymentLimit(sim){
  const battery=sim.energy
  if(!battery||sim.finished)return ''
  const hybrid=battery.type==='ERS',known=Number.isFinite(battery.soc),limited=Number.isFinite(battery.derate)&&battery.derate<1
  if(battery.road?.electricReverse&&reverseRequested(sim)){
    if(known&&battery.soc<=0)return 'R · EMPTY'
    if(known&&battery.soc<0.01)return limited?'LOW + HOT':'R · LOW SOC'
    return limited?'ERS HOT':''
  }
  const exhausted=Number.isFinite(battery.lapUseLimit)&&battery.lapUsed>=battery.lapUseLimit
  if(known&&battery.soc<=0)return hybrid?exhausted?'EMPTY + LAP':'ERS EMPTY':'EMPTY'
  if(exhausted)return lowCharge(battery)?'LOW + LAP':'LAP LIMIT'
  const low=lowCharge(battery)
  const hot=limited&&(hybrid||battery.temperature>51)
  if(low&&hot)return 'LOW + HOT'
  if(low)return 'LOW SOC'
  if(hot)return hybrid?'ERS HOT':'PACK HOT'
  if(limited)return 'PWR LIMIT'
  return ''
}
function unrecoveredPower(sim){
  let recoverable=0
  for(const wheel of sim.wheels||[])recoverable+=wheel.recoverable||0
  const input=recoverable*(sim.energy.type==='ERS'?0.88:0.81)*0.001
  const gap=input-sim.energy.regenKW
  return gap>Number.EPSILON*input*8?gap:0
}
function axleRecoveryLimit(sim){
  const roadLimit=sim.energy?.road?.regenDecel
  if((sim.car?.id!==51&&!roadLimit)||!sim.wheels?.length)return ''
  const abs=!roadLimit&&sim.wheels.some(wheel=>wheel.abs)
  if(abs&&!digitalAbs(sim))return ''
  const deceleration=roadLimit??(abs?0.2:0.6)
  const limit=deceleration*sim.car.mass*9.81
  let applied=0,available=0
  for(const wheel of sim.wheels){
    if(!wheel.signedSpeed)continue
    applied+=Math.abs(wheel.recoveryForce)
    available+=wheel.recoverable/Math.abs(wheel.signedSpeed)
  }
  if(!(available>limit&&Math.abs(applied-limit)<=limit*1e-8))return ''
  return abs?'ABS REGEN':`${deceleration}g LIM`
}
function packRecoveryLimit(sim,speed,soc,temperature){
  const battery=sim.energy
  if(!(speed>1.1&&battery.regenKW>0))return ''
  const thermal=battery.type==='ERS'?battery.derate:T.MathUtils.clamp((62-temperature)/12,0,1)
  const room=T.MathUtils.clamp((1-soc)/0.05,0,1)
  const ramp=T.MathUtils.clamp((speed-1.1)/4.2,0,1)
  const limit=recoveryPower(sim)*thermal*room*ramp
  if(!(limit>0&&Math.abs(battery.regenKW*1000-limit)<=limit*1e-8))return ''
  if(speed<5.3)return 'LOW · LIM'
  if(soc>0.95&&thermal<1)return 'HIGH SOC + HOT'
  if(thermal<1)return 'HOT · LIM'
  return soc>0.95?'HIGH SOC':'REGEN LIM'
}
function recoveryLimit(sim){
  const battery=sim.energy
  if(!battery||sim.finished||pedalsReleased(sim))return ''
  if(Number.isFinite(battery.lapRegenLimit)&&battery.lapRecovered>=battery.lapRegenLimit)return 'LAP REGEN'
  const ioniq=sim.car?.id===51
  if(sim.speed===0&&!sim.lat&&!sim.yawRate&&!sim.throttle&&!battery.driveKW&&!battery.regenKW)return ''
  if(!brakePowerCurrent(sim))return ''
  const sample=pedalSample(sim)
  const previous=sample?.battery===battery?sample:null
  const speed=Math.abs(previous?.speed??sim.speed)
  const temperature=previous?.temperature??battery.temperature
  const soc=previous?.soc??battery.soc
  if(!unrecoveredPower(sim)&&!(ioniq&&speed<=1.1&&brakeBlend(sim)===0))return ''
  if(soc>=1||battery.soc>=1)return 'FULL'
  if(battery.type==='EV'&&temperature>=62)return 'REGEN HOT'
  if(speed<=1.1)return ioniq?'LOW · OFF':'LOW SPEED'
  const forceLimit=axleRecoveryLimit(sim)
  if(forceLimit)return forceLimit
  const cap=packRecoveryLimit(sim,speed,soc,temperature)
  if(cap)return cap
  if(soc>0.95)return 'HIGH SOC'
  return battery.regenKW>0?'REGEN LIM':'REGEN OFF'
}
function energyLimit(sim){
  const power=deploymentLimit(sim)
  if(Number.isFinite(sim.energy?.soc)&&sim.energy.soc<=0)return power
  return recoveryLimit(sim)||power
}
function energyWarnings(ctx,sim,east,down,width,size,stacked=false){
  const power=deploymentLimit(sim),recovery=recoveryLimit(sim)
  if(!power&&!recovery)return false
  const split=!!(power&&recovery)
  const across=split&&!stacked?width/4:0,offset=split&&stacked?size*0.48:0
  const span=width-2*across-6,font=offset?size*0.85:size
  if(power)label(ctx,power,east-across,down-offset,font,sim.energy.soc<=0?red:'#ffbe41',800,false,span)
  if(recovery)label(ctx,recovery,east+across,down+offset,font,'#ffbe41',800,false,span)
  return true
}
function roadEnergy(ctx,sim,east,down,width,accent){
  const battery=sim.energy,output=deploymentLimit(sim),recovery=recoveryLimit(sim)
  const status=recovery||output,combined=output&&recovery
  const net=netBatteryPower(sim),regen=net<0
  const limit=(regen?battery.recovery:dischargePower(battery))*0.001
  const power=limit>0?T.MathUtils.clamp(net/limit,-1,1):0
  const soc=Number.isFinite(battery.soc)?T.MathUtils.clamp(battery.soc,0,1):NaN,tone=regen?'#49eeb2':accent
  const scale=width/300
  ctx.save();ctx.translate(east,down);ctx.scale(scale,scale)
  ctx.fillStyle='#34404e';ctx.fillRect(-142,-17,44,28);ctx.fillRect(-99,-10,5,14)
  ctx.fillStyle=chargeTint(battery);ctx.fillRect(-139,-14,38*soc,22)
  label(ctx,chargeText(soc,battery),-54,combined?5:-1,combined?19:24,chargeTint(battery),700,false,75)
  if(combined)label(ctx,output,-54,-14,14,soc<=0?red:'#ffbe41',800,false,78)
  if(status)label(ctx,status,65,-14,16,!recovery&&soc<=0?red:'#ffbe41',700,false,153)
  label(ctx,powerText(net),65,status?5:-1,status?21:30,tone,700,false,153)
  ctx.fillStyle='#334455';ctx.fillRect(-142,18,284,7)
  ctx.fillStyle=tone;ctx.fillRect(0,18,142*power,7)
  ctx.fillStyle=light;ctx.fillRect(-1,15,2,13)
  ctx.restore()
}

// The mechanically swept scales live on one square per dial. Their texture
// coordinates are also the coordinate system of the projected needle shadows.
function roadDialPlate(dials,paint){
  const diameter=416
  const dialMap=displayTexture(diameter*dials.length,diameter,ctx=>{
    ctx.fillStyle='#080b0e';ctx.fillRect(0,0,diameter*dials.length,diameter)
    for(const [index,dial] of dials.entries()){
      ctx.save();ctx.translate(diameter*(index+.5),diameter/2)
      const sweep=value=>Math.PI*(dial.start+(3-2*dial.start)*value/dial.range)
      dial.angle=sim=>{
        const reading=dial.value(sim)
        return -sweep(Number.isFinite(reading)?T.MathUtils.clamp(reading,0,dial.range):0)
      }
      paint(ctx,dial,sweep);ctx.restore()
    }
  })
  return {dialMap,roadDials:dials,tach(sim){
    for(const dial of dials)dial.needle.rotation.z=dial.angle(sim)
  }}
}

function italiaPanel(car){
  const dials=[{name:'tach',start:.75,range:10000,value:sim=>sim.rev*car.rpm}]
  const plate=roadDialPlate(dials,(ctx,dial,sweep)=>{
    const finish=ctx.createRadialGradient(-14,-20,5,0,0,208)
    finish.addColorStop(0,'#ffe95b');finish.addColorStop(.81,'#ffc412');finish.addColorStop(1,'#a9660b')
    circle(ctx,0,0,208,finish)
    ring(ctx,0,0,188,sweep(car.rpm),sweep(dial.range),'#db2415',23)
    ring(ctx,0,0,199,sweep(0),sweep(dial.range),'#302006',2)
    for(let rpm=0;rpm<=dial.range;rpm+=100){
      const angle=sweep(rpm),major=rpm%1000===0
      const point=r=>[r*Math.cos(angle),r*Math.sin(angle)]
      line(ctx,point(198),point(major?158:rpm%500?190:174),'#151108',major?6:rpm%500?2:4)
      if(major)label(ctx,rpm/1000,...point(132),36,'#151108',800,true)
    }
    label(ctx,'RPM × 1000',0,-68,21,'#382407',800,true)
    // A raised, matte surround isolates the in-dial gear window.
    ctx.fillStyle='#836127';ctx.fillRect(-61,40,122,119)
    ctx.fillStyle='#160f0a';ctx.fillRect(-58,43,116,113)
    line(ctx,[-57,156],[57,156],'#fff1a0',2)
  })
  // Two 360 × 256 TFTs and the small in-dial gear indicator share one upload.
  const display=digitalSurface(840,264,.033,(ctx,sim,speed)=>{
    ctx.fillStyle='#07090b';ctx.fillRect(0,0,840,264)
    for(const x of [4,368]){
      ctx.fillStyle='#101a24';ctx.fillRect(x,4,360,58)
      line(ctx,[x,64],[x+360,64],'#46515b',2)
      line(ctx,[x,64],[x+64,64],'#f8c734',3)
    }
    label(ctx,'458 ITALIA',184,35,36,light,800,true)
    label(ctx,speed,184,145,128,light,750,true,332)
    label(ctx,'km/h',184,230,34,subtle,700,true)
    label(ctx,timingTitle(sim),548,35,30,clockTint(sim,subtle),700,false,320)
    label(ctx,clock(sim),548,117,69,clockTint(sim),700,false,334)
    label(ctx,lapLabel(sim),548,179,33,clockTint(sim,subtle),600,false,320)
    warnings(ctx,sim,548,229,31)
    label(ctx,indicatedGear(sim),784,59,97,upshiftLight(sim)?red:light,700,true,97)
  })
  return {...plate,...display}
}

// A separate digital layout keeps the HY-KERS flow visible without putting
// artificial mechanical parts over the LaFerrari's single TFT surface.
function laFerrariPanel(car){
  const accent='#ffd339',cx=600,cy=190,radius=176
  const sweep=rpm=>Math.PI*(.76+1.48*rpm/10000)
  const face=document.createElement('canvas');face.width=1200;face.height=364
  const ctx=displayContext(face)
  const shade=ctx.createLinearGradient(0,0,0,364)
  shade.addColorStop(0,'#192432');shade.addColorStop(.48,'#080e15');shade.addColorStop(1,'#04070b')
  ctx.fillStyle=shade;ctx.fillRect(0,0,1200,364)
  for(const side of [-1,1]){
    const edge=600+side*220,outer=600+side*560
    line(ctx,[edge,85],[outer,85],'#516274',2)
    line(ctx,[edge,85],[edge+side*56,85],accent,4)
  }
  label(ctx,'LaFerrari',210,48,43,light,800,true)
  label(ctx,'km/h',210,239,33,subtle,600,true)
  circle(ctx,cx,cy,radius,'#070b10')
  ring(ctx,cx,cy,157,sweep(0),sweep(10000),'#344050',28)
  ring(ctx,cx,cy,157,sweep(car.rpm),sweep(10000),'#a52521',28)
  for(let rpm=0;rpm<=10000;rpm+=200){
    const angle=sweep(rpm),point=r=>[cx+r*Math.cos(angle),cy+r*Math.sin(angle)]
    line(ctx,point(173),point(rpm%1000?166:151),light,rpm%1000?2:4)
    if(rpm%1000===0)label(ctx,rpm/1000,...point(122),31,rpm>=car.rpm?red:light,700,true)
  }
  label(ctx,'RPM × 1000',cx,288,19,subtle,700,true)
  return digitalSurface(1200,364,.033,(screen,sim,speed)=>{
    screen.drawImage(face,0,0)
    const rpm=sim.rev*car.rpm,angle=sweep(T.MathUtils.clamp(rpm,0,10000)),shift=upshiftLight(sim)
    if(rpm>0)ring(screen,cx,cy,150,sweep(0),angle,shift?red:accent,14)
    line(screen,[cx+138*Math.cos(angle),cy+138*Math.sin(angle)],[cx+177*Math.cos(angle),cy+177*Math.sin(angle)],light,5)
    label(screen,indicatedGear(sim),cx,cy+6,145,shift?red:light,800,true,152)
    label(screen,speed,210,163,125,light,750,true,325)
    label(screen,timingTitle(sim),990,48,34,clockTint(sim,subtle),700,false,335)
    label(screen,clock(sim),990,143,69,clockTint(sim),700,false,340)
    label(screen,lapLabel(sim),990,212,35,clockTint(sim,subtle),600,false,325)
    if(Number.isFinite(sim.energy?.soc))roadEnergy(screen,sim,990,294,350,accent)
    warnings(screen,sim,210,310,34)
  })
}

function nismoConsole(){
  const history=[]
  const historyReset=instrumentHistoryReset()
  return digitalSurface(960,540,0.041,(ctx,sim)=>{
    ctx.fillStyle='#060d16';ctx.fillRect(0,0,960,540)
    ctx.fillStyle='#172430';ctx.fillRect(0,0,960,66)
    const notice=shiftCaption(sim)
    label(ctx,'GT-R     /     PERFORMANCE',247,37,31,light,700,true,457)
    if(notice)shiftBadge(ctx,sim,notice,546,33,124,48)
    label(ctx,clock(sim),793,37,40,clockTint(sim),700)
    const lateral=sim.lateral/9.81,axial=sim.accel/9.81,total=Math.hypot(lateral,axial)
    const scale=181/Math.max(2,total),east=239+lateral*scale,down=290+axial*scale
    for(const radius of [45,90,135,180])ring(ctx,239,290,radius,0,tau,'#516472',2)
    line(ctx,[55,290],[423,290],'#677986',2);line(ctx,[239,105],[239,475],'#677986',2)
    if(historyReset(sim))history.length=0
    if(history.at(-1)?.time===sim.clock)history.pop()
    history.push({east,down,time:sim.clock})
    while(history.length&&sim.clock-history[0].time>1.1)history.shift()
    for(const sample of history){
      ctx.globalAlpha=Math.max(0,1-(sim.clock-sample.time)/1.1)
      circle(ctx,sample.east,sample.down,5,'#9fc7ed')
    }
    ctx.globalAlpha=1;circle(ctx,east,down,12,red)
    label(ctx,total.toFixed(2)+' g',239,505,41,light)
    for(const [index,text,value,tint] of [[0,'BOOST',sim.boost,'#5eaaff'],[1,driveLabel(sim,'THROTTLE'),driveRequest(sim),'#63e8b2'],[2,brakeLabel(sim,'BRAKE'),brakeRequest(sim),red]]){
      const rise=140+index*132
      label(ctx,text,594,rise,36,subtle,600,false,235)
      label(ctx,index?percentText(value):Math.round(value*100)+'%',837,rise,49,light,600,false,146)
      for(let tick=0;tick<30;tick++)line(ctx,[479+tick*14,rise+37],[479+tick*14,rise+71],tick<Math.round(value*30)?tint:'#273642',11)
    }
    steeringTrack(ctx,sim,687,507,432,29)
  },{steering:true})
}

function mclarenPanel(car){
  const ink='#242325',paper='#e9e6dd',lcd='#b8c460',letters='#283415'
  const dialMap=texture(1440,416,()=>{}),face=dialMap.image.getContext('2d')
  const dials=[]
  function gauge(name,east,down,radius,start,span,lower,upper,step,divisions,read){
    const angle=value=>Math.PI/180*(start+span*T.MathUtils.clamp((value-lower)/(upper-lower),0,1))
    const small=radius<100,count=Math.round((upper-lower)/step)*divisions
    ring(face,east,down,radius,angle(lower),angle(upper),ink,small?2:3)
    for(let index=0;index<=count;index++){
      const value=lower+(upper-lower)*index/count,major=index%divisions===0
      const direction=angle(value),at=scale=>[east+Math.cos(direction)*radius*scale,down+Math.sin(direction)*radius*scale]
      line(face,at(1),at(major?0.875:0.94),ink,major?2.7:1.4)
      if(major)label(face,value,...at(small?0.67:0.756),small?14:radius>150?24:17,ink,700,true)
    }
    dials.push({name,east,down,radius,rotation:sim=>-angle(read(sim))})
  }
  for(const [east,radius] of [[310,155],[720,204],[1130,155]]){
    const gradient=face.createRadialGradient(east-23,179,10,east,208,radius)
    gradient.addColorStop(0,'#f5f1ec');gradient.addColorStop(0.88,paper);gradient.addColorStop(1,'#9f9b95')
    circle(face,east,208,radius,gradient)
    ring(face,east,208,radius-4,0,tau,ink,3)
  }
  const historyReset=instrumentHistoryReset()
  let fuel,oil,water,trip,lastSpeed,lastClock=-1
  gauge('fuel',310,182,89,205,130,0,90,30,3,sim=>fuelGaugeState(sim)?.litres??fuel)
  gauge('oil',242,282,67,206,126,70,150,20,4,()=>oil)
  gauge('water',378,282,67,206,126,45,145,25,5,()=>water)
  gauge('tach',720,208,186,45,270,0,9000,1000,2,sim=>sim.rev*car.rpm)
  gauge('speed',1130,208,144,48,336,0,400,20,2,speedKmh)
  label(face,'litres',310,157,14,ink);label(face,'fuel',310,193,17,ink)
  label(face,'oil',251,311,16,ink);label(face,'water',363,311,16,ink)
  label(face,'°C',210,290,13,ink);label(face,'°C',410,290,13,ink)
  label(face,'rpm',720,252,26,ink,700,true);label(face,'F1',806,206,38,ink,800,true)
  label(face,'km/h',1130,251,21,ink,700,true)
  ring(face,720,208,195,Math.PI/180*(45+30*car.rpm/1000),Math.PI*1.75,'#a21917',7)
  const map=screenTexture(512,52),display=map.image.getContext('2d')
  const refresh=panelRefresh(0.1)
  function advance(sim){
    if(historyReset(sim)){
      fuel=90;oil=90;water=82;lastClock=sim.clock
      trip=0;lastSpeed=Math.abs(sim.speed)
    }
    const elapsed=sim.clock-lastClock
    const speed=Math.abs(sim.speed)
    trip+=elapsed*(lastSpeed+speed)/2
    lastSpeed=speed
    lastClock=sim.clock
    const load=T.MathUtils.clamp(driveRequest(sim)*sim.rev,0,1),flow=Math.min(1,Math.abs(sim.speed)/42)
    fuel=Math.max(0,fuel-elapsed*(0.00072+0.044*load))
    oil+=(93+36*load-7*flow-oil)*(1-Math.exp(-elapsed/48))
    water+=(87+24*load-6*flow-water)*(1-Math.exp(-elapsed/26))
  }
  return {map,dialMap,mclarenDials:dials,advance,update(sim){
    advance(sim)
    for(const dial of dials)dial.needle.rotation.z=dial.rotation(sim)
    if(!refresh(sim))return
    display.fillStyle=lcd;display.fillRect(0,0,512,52)
    const lamps=driveLamps(display,sim,407,26,22),result=lamps&&sim.finished
    const tint=clockTint(sim,letters,'#87181e','#6f4312')
    label(display,result?'FIN':'TRIP',52,26,26,result?tint:letters,600,true)
    label(display,result?clock(sim):(trip/1000).toFixed(1)+' km',171,26,25,result?tint:letters,600,true,145)
    label(display,indicatedGear(sim),286,26,33,upshiftLight(sim)?'#87181e':letters,700,true,40)
    if(!lamps)label(display,clock(sim),407,26,28,tint,600,true,187)
    map.needsUpdate=true
  }}
}

function nismoPanel(car){
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=displayContext(plate),sweep=fraction=>Math.PI*(0.75+1.5*T.MathUtils.clamp(fraction,0,1))
  face.fillStyle='#090b0d';face.fillRect(0,0,1440,416)
  for(const [east,radius,legend,steps,increment] of [[310,155,'km/h',9,40],[720,204,'× 1000 RPM',8,1],[1130,155,'BOOST %',5,20]]){
    const shade=face.createRadialGradient(east-radius*0.2,176,3,east,208,radius)
    shade.addColorStop(0,'#252729');shade.addColorStop(0.82,'#111416');shade.addColorStop(1,'#030405')
    circle(face,east,208,radius,east===720?'#9e151b':shade)
    ring(face,east,208,radius-5,0,tau,'#8b8c86',4)
    if(east===720)ring(face,east,208,radius*0.855,sweep(car.rpm/8000),sweep(1),'#ffd54e',radius*0.094)
    for(let tick=0;tick<=steps*5;tick++){
      const angle=sweep(tick/(steps*5)),major=tick%5===0
      const point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      line(face,point(radius*0.91),point(radius*(major?0.75:0.85)),'#efe9d7',major?4.2:1.8)
      if(major)label(face,tick*increment/5,...point(radius*0.624),east===720?33:22,'#e4dfd1',700)
    }
    label(face,legend,east,208-radius*0.32,east===720?21:18,'#d9d9d7',600)
  }
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    ctx.drawImage(plate,0,0)
    label(ctx,speed,310,272,47,'#e5c196',700)
    label(ctx,indicatedGear(sim),720,310,61,upshiftLight(sim)?red:'#e5c196',700)
    driveLamps(ctx,sim,720,360,19)
    label(ctx,clock(sim),1130,269,30,clockTint(sim,'#e5c196'),700)
    glint(ctx,1440,416)
  })
}

function mx5Panel(car){
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const plate=displayContext(face),sweep=fraction=>Math.PI*(0.75+1.5*T.MathUtils.clamp(fraction,0,1))
  plate.fillStyle='#101215';plate.fillRect(0,0,1440,416)
  for(let row=0;row<416;row+=4){
    plate.fillStyle=row%8?'#14171a':'#171a1d';plate.fillRect(0,row,1440,2)
  }
  for(const [east,radius,steps,max,title] of [[331,148,7,140,'TYRE °C'],[720,196,8,8,'×1000 r/min'],[1109,148,6,240,'km/h']]){
    const shade=plate.createRadialGradient(east-radius*0.18,168,7,east,208,radius)
    shade.addColorStop(0,'#30363a');shade.addColorStop(0.81,'#161a1d');shade.addColorStop(1,'#07090b')
    circle(plate,east,208,radius,shade);ring(plate,east,208,radius-5,0,tau,'#92999d',3)
    ring(plate,east,208,radius-12,0,tau,'#41474b',3)
    if(east===331){
      label(plate,'LAP DIST',east,115,23,subtle,700)
      line(plate,[227,185],[435,185],'#727779',2)
      line(plate,[227,232],[435,232],'#727779',2)
      continue
    }
    if(east===720){
      const redline=car.rpm/8000
      ring(plate,east,208,176,sweep(redline),sweep(1),'#ce3223',10)
      for(let stripe=0;stripe<8;stripe++){
        const angle=sweep(redline-(8-stripe)/128)
        line(plate,[east+170*Math.cos(angle),208+170*Math.sin(angle)],[east+181*Math.cos(angle+0.013),208+181*Math.sin(angle+0.013)],'#ec513e',3.6)
      }
    }
    for(let tick=0;tick<=steps*5;tick++){
      const fraction=tick/(steps*5),angle=sweep(fraction),major=tick%5===0
      const point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      const alert=east===720&&fraction*8000>=car.rpm
      line(plate,point(radius*0.89),point(radius*(major?0.75:0.83)),alert?'#de4033':'#e5e4de',major?3.7:1.7)
      if(major)label(plate,Math.round(fraction*max),...point(radius*0.58),radius>170?23:19,'#eceae3',700)
    }
    label(plate,title,east,208-radius*0.31,radius>170?20:18,'#ccd0d2',600)
  }
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    ctx.drawImage(face,0,0)
    const avgTire=meanTyreTemperature(sim)
    const length=sim.path.track.length,distance=T.MathUtils.clamp(sim.progress-(sim.lap-1)*length,0,length)
    label(ctx,(distance/1000).toFixed(1)+' km',331,153,37,light,700)
    label(ctx,`TYRE ${tyreTemperature(sim,avgTire)} °C`,331,209,26,tyreTint(sim,avgTire),600)
    ctx.fillStyle='#070a0d';ctx.fillRect(674,267,92,80)
    label(ctx,indicatedGear(sim),720,310,63,'#e5ebe9',700)
    ctx.fillStyle='#070a0d';ctx.fillRect(1059,283,100,46)
    label(ctx,speed,1109,307,42,light,700)
    label(ctx,clock(sim),331,258,28,clockTint(sim),600)
    warnings(ctx,sim,331,304,18)
    glint(ctx,1440,416)
  },{tyres:true})
}

function nsxrPanel(car){
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=displayContext(plate),sweep=fraction=>Math.PI*(0.75+1.5*T.MathUtils.clamp(fraction,0,1))
  face.fillStyle='#101011';face.fillRect(0,0,1440,416)
  for(let row=0;row<52;row++)for(let east=(row%4-3)*4;east<1440;east+=16){
    face.fillStyle='#1b1b1c';face.fillRect(east,row*8,7,7)
    face.fillStyle='#252526';face.fillRect(east,row*8,2,7)
    face.fillStyle='#171719';face.fillRect(east+8,row*8,7,3)
  }
  for(const [east,radius,title,maximum,steps] of [[372,198,'×1000 r/min',9,9],[1068,198,'km/h',320,8]]){
    const faceGradient=face.createRadialGradient(east-radius*0.15,170,4,east,208,radius)
    faceGradient.addColorStop(0,'#29292a');faceGradient.addColorStop(0.82,'#151516');faceGradient.addColorStop(1,'#08080a')
    circle(face,east,208,radius,faceGradient)
    ring(face,east,208,radius-8,0,tau,'#d9241b',7)
    ring(face,east,208,radius-13,0,tau,'#6b130c',2)
    if(east===372)ring(face,east,208,radius-21,sweep(car.rpm/9000),sweep(1),'#df3e40',11)
    for(let tick=0;tick<=steps*5;tick++){
      const fraction=tick/(steps*5),angle=sweep(fraction),major=tick%5===0
      const point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      line(face,point(radius*0.91),point(radius*(major?0.76:0.84)),east===372&&fraction*9000>=car.rpm?'#ff4436':'#ff9c48',major?4:1.7)
      if(major)label(face,Math.round(maximum*fraction),...point(radius*0.62),24,'#ff882e',700)
    }
    label(face,title,east,208+radius*0.33,20,'#ff9a48',700)
  }
  label(face,'NSX-R',720,75,42,'#f84335',800,true)
  label(face,'km/h',720,229,28,subtle)
  return digitalSurface(1440,416,0.032,(screen,sim,speed)=>{
    screen.drawImage(plate,0,0)
    label(screen,speed,720,167,96,'#ff9c48',700)
    screen.fillStyle='#09090a';screen.fillRect(585,251,270,69)
    label(screen,indicatedGear(sim),620,288,50,light,700)
    label(screen,clock(sim),766,287,42,clockTint(sim),600,false,165)
    warnings(screen,sim,720,352,26)
    glint(screen,1440,416)
  })
}

function spyderPanel(car){
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const plate=displayContext(face),sweep=fraction=>Math.PI*(0.735+1.53*T.MathUtils.clamp(fraction,0,1))
  plate.fillStyle='#06090d';plate.fillRect(0,0,1440,416)
  for(const [east,radius] of [[322,149],[720,199],[1118,149]]){
    const shade=plate.createRadialGradient(east-radius*0.18,173,6,east,208,radius)
    shade.addColorStop(0,'#1e2933');shade.addColorStop(0.74,'#0a1016');shade.addColorStop(0.96,'#1c2730');shade.addColorStop(1,'#080b0e')
    circle(plate,east,208,radius,shade);ring(plate,east,208,radius-5,0,tau,'#9ba4a7',3)
    ring(plate,east,208,radius-12,0,tau,'#414b52',2)
    for(let tick=0;tick<=50;tick++){
      const fraction=tick/50,major=tick%5===0,angle=sweep(fraction),point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      line(plate,point(radius*0.91),point(radius*(major?0.75:0.84)),fraction>0.9&&east===720?'#ff4b39':'#e8ebec',major?4:1.6)
      if(major)label(plate,Math.round((east===720?10:east===322?350:100)*fraction),...point(radius*0.61),east===720?21:18,'#dce2e5',700)
    }
    if(east!==1118)label(plate,east===720?'×1000 RPM':'km/h',east,208-radius*0.29,17,'#b5c0c6',700)
  }
  return digitalSurface(1440,416,0.032,(screen,sim,speed)=>{
    screen.drawImage(face,0,0)
    const braking=brakeRequest(sim)>0
    const battery=sim.energy,net=netBatteryPower(sim)
    const tint=battery?net===null?subtle:net<0?'#49eeb2':'#b9f947':braking?red:'#b9f947'
    const status=energyLimit(sim)
    const title=battery?net===null?'BATTERY':net<0?'REGEN %':'E-POWER %':`${braking?brakeLabel(sim):driveLabel(sim)} %`
    label(screen,status||title,1118,167,21,status?'#ffbe41':tint,700,false,114)
    label(screen,speed,322,265,47,light,700)
    if(battery){
      label(screen,chargeText(battery.soc,battery),1118,240,27,chargeTint(battery),700,false,106)
      label(screen,powerText(net),1118,271,24,tint,700,false,87)
      screen.fillStyle='#34404e';screen.fillRect(1060,296,116,8)
      screen.fillStyle=chargeTint(battery,'#b9f947');screen.fillRect(1060,296,116*T.MathUtils.clamp(battery.soc,0,1),8)
    }else label(screen,clock(sim),1118,252,30,clockTint(sim),600,false,110)
    label(screen,indicatedGear(sim),720,294,70,upshiftLight(sim)?red:light,700)
    if(!driveLamps(screen,sim,720,352,20))label(screen,'918',720,352,26,'#b9f947',700,true)
    glint(screen,1440,416)
  })
}

function jeskoPanel(car){
  let rotation=0
  const panel=digitalSurface(800,480,0.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#05090c';ctx.fillRect(0,0,800,480)
    const scale=1/(Math.abs(Math.cos(rotation))+800/480*Math.abs(Math.sin(rotation)))
    ctx.translate(400,240);ctx.rotate(rotation);ctx.scale(scale,scale);ctx.translate(-400,-240)
    const pulse=upshiftLight(sim),accent=pulse?red:'#e3f18d'
    for(let step=0;step<48;step++){
      const angle=Math.PI*(1.11+step*0.78/47)
      const point=radius=>[400+Math.cos(angle)*radius,402+Math.sin(angle)*radius]
      line(ctx,point(373),point(338),step<sim.rev*48?step>43?red:accent:'#31424a',12)
    }
    label(ctx,speed,400,191,169,light,600,false,278)
    label(ctx,'km/h',400,287,39,subtle)
    label(ctx,indicatedGear(sim),135,292,104,accent,700)
    driveLamps(ctx,sim,135,203,25)
    const out=timingStatus(sim)==='OUT'
    label(ctx,sim.finished?'FINISH':out?'OUT':'LAP',657,248,31,subtle,600,false,164)
    label(ctx,out?'LAP':sim.finished?lapStatus(sim)||sim.lap:lapMarker(sim),657,310,61,clockTint(sim),600,false,175)
    line(ctx,[29,366],[771,366],'#344148',3)
    label(ctx,`${Math.round(sim.rev*car.rpm)} RPM`,194,422,48,accent)
    label(ctx,clock(sim),603,422,54,clockTint(sim))
    glint(ctx,800,480)
  })
  panel.level=angle=>{rotation=angle}
  return panel
}

function mechanicalGmeter(){
  const historyReset=instrumentHistoryReset()
  let position=0,velocity=0,previous=-1
  function readings(sim){
    const elapsed=sim.clock-previous,gravity=9.81
    const target=Math.atan2(sim.lateral,gravity)
    if(historyReset(sim)||elapsed>0.24){position=target;velocity=0}
    else if(elapsed>0){
      const count=Math.ceil(elapsed*120),step=elapsed/count
      for(let index=0;index<count;index++){
        velocity+=((target-position)*172-velocity*16)*step
        position+=velocity*step
      }
    }
    previous=sim.clock
    return [position,Math.abs(sim.lateral/gravity).toFixed(2)+' g']
  }
  return digitalSurface(320,320,0.032,(ctx,sim,speed,guide,[angle,lateral])=>{
    circle(ctx,160,160,160,'#101416')
    ring(ctx,160,160,151,0,tau,'#717978',3)
    for(let tick=-10;tick<=10;tick++){
      const angle=Math.PI/2-Math.atan(tick/5),major=tick%5===0
      const point=radius=>[160+Math.cos(angle)*radius,141+Math.sin(angle)*radius]
      line(ctx,point(143),point(major?118:131),major?light:subtle,major?5:2)
      if(major)label(ctx,Math.abs(tick/5),...point(102),22,light)
    }
    label(ctx,'LATERAL',160,66,21,subtle)
    label(ctx,lateral,160,102,31,light)
    needle(ctx,160,141,Math.PI/2-angle,125,'#e3f18d')
    glint(ctx,320,320)
  },{readings,transparent:true})
}

const routeWarnings={
  '车头反向，沿赛道正向移动':'FACING BACK · TRACK FWD',
  '车头反向':'FACING BACK',
  '逆向行驶':'WRONG WAY',
  '沿赛道反向移动':'MOVING AGAINST COURSE',
  '车辆后溜':'ROLLING BACK'
}

function routeStatus(sim,motion){
  if(sim.finished&&sim.settings.race&&sim.rivals?.length){
    const {position,uncertain}=raceFinishStatus(sim)
    if(uncertain)return 'FINISH · RANK PENDING'
    if(Number.isSafeInteger(position)&&position>0&&position<=sim.rivals.length+1)return `FINISH P${position}`
  }
  if(sim.finished)return 'FINISH'
  if(routeWarnings[motion])return routeWarnings[motion]
  if(motion==='已挂倒挡'&&sim.speed>=-.035)return reverseRequested(sim)?'R SELECTED':'R SELECTED · OFF'
  if(pedalsReleased(sim)&&(sim.reversing||sim.reverseCoast&&sim.speed<0))return 'BWD · OFF'
  if(sim.reversing)return reverseRequested(sim)?'REVERSE':'REVERSE COAST'
  if(reverseRequested(sim))return 'R…'
  if(sim.reverseCoast&&sim.speed<0)return brakeRequest(sim)>0?'REVERSE BRAKING':'REVERSE COAST'
  return rollingBack(sim)?'ROLLING BACK':''
}

function slowZoneEnd(sim,zones){
  const distance=slowZoneExit(sim,zones)
  if(distance===null)return ''
  if(distance==='finish')return 'TO FINISH'
  if(distance==='lap')return 'FULL LAP'
  return `FOR ${Math.ceil(distance)} m`
}
export function cautionLabel(sim,direction){
  if(sim.finished)return ''
  const signal=displayedTrackSignal(sim)
  const yellow=signal==='fullCourse'?'FULL COURSE YELLOW':signal==='doubleYellow'?'DBL YELLOW':signal==='yellow'?'YELLOW':''
  const green=signal==='green'?'GREEN':''
  const notice=direction?'':signal==='blue'?blueFlagLabel:signal==='chequered'?finishFlagLabel:''
  const slow=sim.slowZoneDistance
  if(slowZone(sim)){
    const limit=speedKmh(sim)>80?'OVER 80':'LIMIT 80'
    if(yellow)return `${yellow} · ${limit}`
    const end=direction?'':slowZoneEnd(sim,slow?.zones)
    return end?`${limit} · ${end}`:limit
  }
  if(direction||signal!=='nextSlow'&&slow?.(sim.progress,true)!==0)return yellow||green||notice
  const distance=slow?.(sim.progress)
  if(slowSectorExpired(sim,distance))return yellow||green||notice
  if(!Number.isFinite(distance)||distance<=0)return !slow&&signal==='nextSlow'?'NEXT 80':yellow||green||notice
  const length=sim.path.track.length
  if(sim.settings.race&&distance>=eventLaps(sim)*length-sim.progress-Number.EPSILON*length*8)return yellow||green||notice
  if(green&&!yellow)return green
  const preview=`80 IN ${Math.ceil(distance)} m`
  return yellow?`${yellow} · ${preview}`:preview
}
function timingApproach(sim,sector,turn){
  if(sim.finished)return null
  const length=sim.path.track.length
  const out=practiceStart(sim)
  const reset=out&&(sim.driverResetLap===sim.lap||sim.practiceStartSerial!=null&&sim.resetSerial>sim.practiceStartSerial)
  if(!sim.started&&!out)return null
  const repeats=repeatedStarts(sim,length)
  if(repeats){
    const remaining=(sim.lap-repeats)*length-sim.progress
    const title=`STAY L${sim.lap}${repeats>1?` ×${repeats}`:''}`
    return remaining>0?{title,distance:Math.ceil(remaining),repeat:true}:null
  }
  if(sim.settings.race){
    const remaining=raceRunIn(sim)
    return Number.isFinite(remaining)?{title:'FINISH',distance:Math.ceil(remaining)}:null
  }
  if(out||sim.valid===false||sector===0){
    const remaining=sim.lap*length-sim.progress
    return remaining>0&&(reset||turn?.crossing||remaining<=100)?{title:out?'START':`L${sim.lap+1}`,distance:Math.ceil(remaining),reset}:null
  }
  if(!sector){
    const previous=timedReturnPoint(sim)
    if(!previous)return null
    const remaining=timedSplitDistance(sim,length,previous)
    if(!(remaining>0&&remaining<=100))return null
    const label=previous===1&&nextTimedSplit(sim)===3?'S1 + S2':`S${previous}`
    return {title:`${label} LOGGED`,distance:Math.ceil(remaining),repeat:true}
  }
  const remaining=timedSplitDistance(sim,length,sector)
  return remaining>0&&remaining<=100?{title:sector===3?'LINE':`S${sector}`,distance:Math.ceil(remaining)}:null
}
function upcoming(sim,ahead=0){
  const {length,landmarks}=sim.path.track
  if(!landmarks?.length)return null
  const station=T.MathUtils.euclideanModulo(sim.progress,length)
  let index=0
  while(index<landmarks.length&&!(landmarks[index].distance>station))index++
  const slot=index+ahead
  const turn=landmarks[slot%landmarks.length]
  const distance=turn.distance-station+Math.floor(slot/landmarks.length)*length
  const last=!ahead&&sim.settings.race&&sim.lap===eventLaps(sim)?finalCornerApproach(sim):null
  const finishApex=last?.atFinish&&last.turn===turn
  if(sim.settings.race&&!finishApex&&distance>=eventLaps(sim)*length-sim.progress-Number.EPSILON*length*8)return null
  const goal=sim.practiceTarget!=null?practiceGoal(sim,length):null
  const pending=goal&&!goal.passed&&goal.distance>sim.progress
  const target=pending&&goal.target===turn.distance&&Math.abs(goal.distance-sim.progress-distance)<0.001
  const brake=pending&&!ahead&&!brakeReferenceBlocked(sim)?previousBrakeDistance(sim,goal):Infinity
  const line=practiceStart(sim)?length-sim.progress:Infinity
  const entry=pending&&!ahead&&goal.window.lead>=1?goal.window.start-sim.progress:Infinity
  const entrance=entry>0&&entry<=300&&entry<line&&entry<=distance
  const reference=brake>0&&brake<=100&&brake<line&&brake<=distance&&(!entrance||brake<entry)&&!guideAlerts(sim).some(blocksBrakeCue)?Math.ceil(brake):0
  const later=!target&&pending&&!ahead&&(entrance||reference)
  const approach=last?.turn===turn?{title:last.apex?finishApex?'FINISH APEX':'LAST APEX':'LAST ENTRY',distance:last.distance,final:true}:
    entrance&&!reference?{title:goal.window.entry?'ENTRY':'SAMPLE',distance:Math.ceil(entry),later}:null
  const wetEntry=!ahead&&!target&&sim.settings.wet&&sim.path.track.id==='FR'&&turn.entry<=turn.distance?
    turn.entry-station+Math.floor(slot/landmarks.length)*length:Infinity
  const wet=wetEntry>=0&&wetEntry<=300?{title:'ENTRY',distance:Math.ceil(wetEntry),wet:true}:null
  const offset=target?goal.distance-length:Infinity
  const crossing=target&&offset>=0&&sim.progress<length
  const startRelation=offset===0?'AT LINE':offset>0&&offset<1?'JUST AFTER LINE':''
  return {right:turn.direction==='R',distance:Math.ceil(distance),station:turn.distance,number:turn.turn,name:turn.name,radius:turn.radius,target,later,reference,attempt:reference?goal.brakeReference:null,approach,crossing,startRelation,wet}
}

function turnLabel(turn){
  return turn.number?`T${turn.number}`:turn.name||''
}

function turnDetail(turn,approach){
  if(approach?.repeat||approach?.reset)return `${approach.title} ${approach.distance} m`
  if(turn.reference)return `${turn.later?'TARGET ':''}${turn.attempt?`#${turn.attempt}`:'PREV'} BRK ${turn.reference} m`
  if(!approach)return ''
  if(approach.later)return `TARGET ${approach.title} ${approach.distance} m`
  if(approach.final)return approach.title
  if(approach.title==='START'&&turn.startRelation)return turn.startRelation
  return `${approach.title} ${approach.distance} m`
}

function repeatedLine(approach){
  return approach?.repeat?`${approach.title} ${approach.distance} m`:''
}
function compactGuide(route,turn,flag,approach){
  if(route)return route
  if(approach?.reset)return `RESET · START ${approach.distance} m`
  if(approach?.repeat)return repeatedLine(approach)
  if(!turn)return approach?`${approach.title} ${approach.distance} m`:''
  const line=approach&&approach.distance<=turn.distance?approach:null
  const detail=flag?'':turnDetail(turn,line)
  const side=turn.right?'R':'L'
  if(line?.final)return `${side} · ${line.title} ${line.distance} m`
  if(line?.wet)return `${side} · ${detail}`
  const cue=`${turn.target?'TARGET ':''}${side} ${turn.distance} m`
  if(!detail)return cue
  if(turn.later)return `${side} ${turn.distance} m · ${detail}`
  if(!turn.target)return detail
  if(detail===turn.startRelation)return `${cue} · ${detail}`
  if(turn.crossing&&line?.title==='START'&&!turn.reference)return `${detail} · ${cue}`
  return `TARGET ${side} · ${detail}`
}

function direction(ctx,east,down,side,scale,color){
  ctx.save();ctx.translate(east,down);ctx.scale(side?scale:-scale,scale)
  ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=9
  ctx.beginPath();ctx.moveTo(-19,24);ctx.lineTo(-19,1);ctx.quadraticCurveTo(-19,-15,-4,-15);ctx.lineTo(24,-15);ctx.stroke()
  ctx.beginPath();ctx.moveTo(10,-29);ctx.lineTo(24,-15);ctx.lineTo(10,-1);ctx.stroke();ctx.restore()
}

function roadGuide(sim){
  const motion=sim.finished?'':reverseMotion(sim)
  const route=routeStatus(sim,motion),turn=route?null:upcoming(sim),flag=cautionLabel(sim,route)
  const warning=!!route&&!sim.finished&&route!=='R…'&&(!sim.reversing||!!routeWarnings[motion])
  const sector=timedSector(sim)
  const timing=timingApproach(sim,sector,turn)
  const wet=turn?.wet
  const nearest=wet&&(!timing||wet.distance<timing.distance)?wet:timing
  const approach=timing?.repeat?timing:route?null:timing?.reset?timing:turn?.approach||nearest
  const keepLine=approach?.final||approach?.repeat||approach?.reset||approach?.title==='FINISH'
  return {route,warning,turn,flag,sector,approach:flag&&!keepLine?null:approach}
}
function roadGuideChanged(guide,previous,sameClock){
  if(!previous||guide.route!==previous.route||guide.flag!==previous.flag||guide.warning!==previous.warning)return true
  const {turn,approach}=guide,priorTurn=previous.turn,priorApproach=previous.approach
  if(approach?.title!==priorApproach?.title||!!approach?.reset!==!!priorApproach?.reset)return true
  if(turn?.station!==priorTurn?.station||turn?.right!==priorTurn?.right||turn?.number!==priorTurn?.number||turn?.target!==priorTurn?.target)return true
  if(turn?.attempt!==priorTurn?.attempt||!!turn?.reference!==!!priorTurn?.reference)return true
  const distance=approach?.final?approach.distance:turn?.distance
  const priorDistance=priorApproach?.final?priorApproach.distance:priorTurn?.distance
  if((distance<90)!==(priorDistance<90)||(distance<130)!==(priorDistance<130))return true
  return sameClock&&(turn?.distance!==priorTurn?.distance||turn?.reference!==priorTurn?.reference||approach?.distance!==priorApproach?.distance)
}
// Frequently uploaded displays and their cached layers share a CPU canvas
// backing to avoid a GPU readback on every sRGB texture update.
function displayContext(canvas){
  return canvas.getContext('2d',{willReadFrequently:true})
}

function displayTexture(width,height,paint){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const context=displayContext(canvas)
  paint?.(context)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}

function screenTexture(width,height,{paint,transparent=false}={}){
  const map=displayTexture(width,height,paint)
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  if(transparent)return map
  // A fully painted panel can use the canvas's native row order and alpha.
  // Flip the texture coordinates once instead of converting every upload.
  map.flipY=false;map.repeat.y=-1;map.offset.y=1
  map.premultiplyAlpha=true
  return map
}

function digitalSurface(width,height,period,render,{practiceGuide=false,steering=false,tyres=false,readings=null,transparent=false}={}){
  const map=screenTexture(width,height,{transparent})
  const ctx=map.image.getContext('2d')
  const refresh=panelRefresh(period,steering,tyres)
  let previous
  return {map,update(sim,frame){
    const guide=practiceGuide?roadGuide(sim):null
    if(!refresh(sim,guide,frame))return
    // Event-driven refreshes can affect another display while this one's pixels stay identical.
    const speed=speedReading(sim)
    const values=readings?.(sim,speed)
    if(values&&previous?.length===values.length&&values.every((value,i)=>Object.is(previous[i],value)))return
    ctx.save()
    if(transparent)ctx.clearRect(0,0,width,height)
    render(ctx,sim,speed,guide,values);ctx.restore();map.needsUpdate=true
    previous=values
  }}
}

function guideAlerts(sim){
  return sim.finished?[]:panelAlerts(sim)
}
function panelAlerts(sim){
  return collectWheelAlerts(sim,true,true,true,true)
}
export function drivingAlerts(sim,includeWater=true){
  return collectWheelAlerts(sim,true,includeWater,true,false)
}
function addCornerAlert(alerts,word,corners){
  const severe=corners.includes(red)
  const index=alerts.findIndex(alert=>severe?!alert.severe:alert.word==='TP'||alert.word==='AQUA')
  alerts.splice(index<0?alerts.length:index,0,{word,corners,severe,tint:severe?red:'#ffbe41'})
}

function blocksBrakeCue(alert){
  return alert.severe||alert.word==='LEAK'||alert.word==='FADE'||alert.word==='AQUA'&&alert.tint===waterTint(2)
}

function guideAxle(alerts){
  if(!alerts.length)return ''
  const pressure=alerts.filter(alert=>alert.word==='LOSS'||alert.word==='LEAK'||alert.word==='TP')
  const affected=corner=>pressure.some(alert=>alert.corners[corner])
  const front=affected(0)&&affected(1),rear=affected(2)&&affected(3)
  if(!front&&!rear)return ''
  if(front&&rear)return 'PRESSURE · ALL'
  const extra=wheelCodes.find((code,corner)=>(corner<2)!==front&&affected(corner))
  const pair=front?'FRONT':'REAR'
  return extra?`PRESS · ${pair} + ${extra}`:`PRESSURE · ${pair}`
}

function guideAdvice(sim,alerts){
  if(!alerts.length)return ''
  const primary=alerts[0].word
  const water=primary==='AQUA'||alerts.some(alert=>alert.word==='AQUA'&&alert.tint===waterTint(2))
  if(!sim.speed&&!sim.lat){
    if(primary==='FADE')return sim.wheels.some(wheel=>brakeHeatLevel(sim,wheel.brakeTemp))?'COOL BRAKES':'WAIT · BRAKE FADE'
    if(primary==='RIM')return 'CHECK RIM'
    if(primary==='SUS')return 'CHECK SUSPENSION'
    if(primary==='AQUA')return 'WET SURFACE'
    return 'CHECK TYRES'
  }
  if(water)return !sim.reversing&&driveRequest(sim)>0?'EASE OFF':'STEER GENTLY'
  if(alerts.some(alert=>alert.word==='FADE'))return primary==='FADE'?'BRAKE EARLY':'SLOW · BRAKE EARLY'
  if(primary==='RIM'||primary==='SUS')return alerts[0].severe?'SLOW · AVOID KERBS':'AVOID KERBS'
  if(primary==='TP')return 'CHECK PRESSURE'
  return 'SLOW DOWN'
}

export function compactHazard(route,flag,alerts){
  if(flag.includes('OVER'))return ['>80',red]
  if(route==='WRONG WAY'||route==='MOVING AGAINST COURSE')return ['WRONG WAY',red]
  if(flag.startsWith('FULL COURSE YELLOW'))return ['FCY','#ffce59']
  if(flag.includes('YELLOW'))return [flag.startsWith('DBL')?'DBL YEL':'YELLOW','#ffce59']
  const primary=alerts[0]
  if(primary?.word==='LOSS'||primary?.tint===red)return [primary.word,primary.tint,primary.corners]
  if(route.startsWith('FACING BACK'))return ['FACING BACK','#ffce59']
  if(route==='ROLLING BACK')return ['ROLL BACK','#ffce59']
  if(flag.startsWith('LIMIT 80'))return ['LIM 80','#ffce59']
  const water=alerts.find(alert=>alert.word==='AQUA'&&alert.tint===waterTint(2))
  if(water)return [water.word,water.tint,water.corners]
  if(primary&&primary.word!=='AQUA')return [primary.word,primary.tint,primary.corners]
  if(flag===blueFlagLabel)return [blueFlagLabel,blueFlagTint]
  if(flag===finishFlagLabel)return ['CHEQUERED',light]
  return null
}

function guidePedalLabel(word){
  if(word==='LIM')return 'G LIM'
  if(word==='CUT')return 'G CUT'
  return word
}

function guideReduction(word){
  return word==='LIM'||word==='RLIM'||word==='RMAX'
}

function guidePedalAmount(word,level){
  if(word==='HOLD'){
    const tenths=Math.floor(level*12.5+1e-8)
    return tenths?`${(tenths/10).toFixed(1)}s`:'<0.1s'
  }
  if(word==='R…')return Math.round(level*100)+'%'
  if(!guideReduction(word)||!(level>0))return percentText(level)
  if(level<0.01)return '>−1%'
  if(level>0.99&&level<1)return '<−99%'
  return '−'+percentText(level)
}

function guidePedals(sim,status,projection=false){
  if(sim.finished)return []
  if(pedalsReleased(sim))return [{word:'OFF',tint:subtle}]
  const rows=[]
  const manual=manualBraking(sim)
  if(status&&status!=='BAS'){
    const level=status==='BWD'||status==='ROLL'?0:pedalLevel(sim,status)
    const countdown=status==='HOLD'&&holdCountdown(sim)!==null
    rows.push({word:status,tint:pedalTint(status),level,amount:status==='R…'||countdown})
  }
  if(!projection&&secondaryHold(sim,status))rows.push({word:'HOLD',tint:pedalTint('HOLD'),level:pedalLevel(sim,'HOLD'),amount:holdCountdown(sim)!==null})
  const forward=!sim.reversing&&(projection||rollingBack(sim)||status==='HOLD')?driveRequest(sim):0
  if(forward>0)rows.push({word:'GAS',level:forward,tint:'#62e6b0',amount:true})
  const reverse=sim.reversing?driveRequest(sim):0
  if(reverse>0)rows.push({word:driveLabel(sim),level:reverse,tint:'#75caff',amount:true})
  if(assistedBraking(sim))rows.push({word:'BAS',level:brakeAssistDemand(sim),tint:pedalTint('BAS'),amount:true})
  if(manual>0)rows.push({word:brakingWithGas(sim)?'G→B':'BRK',level:manual,tint:red,amount:true})
  const hand=handTravel(sim)
  if(hand)rows.push({word:digitalHandbrake(sim),level:hand,tint:red})
  if((status==='BAS'||status==='0%')&&throttleLimited(sim)){
    const word=sim.throttle?'LIM':'CUT'
    rows.push({word,tint:pedalTint(word),level:pedalLevel(sim,word)})
  }
  return rows
}

function projectionPedals(ctx,sim,offset,gear,upshift,shifting,rows){
  const dense=rows.length>2
  const center=dense?27:rows.length===2?42:rows.length?50:83
  const size=String(gear).length>1?55:76
  label(ctx,gear,offset+53,center,dense?42:size,upshift?red:'#a8f3d4',700,false,90)
  const progress=gearProgress(sim)
  if(progress!==null){
    const down=center+(dense?21:29)
    line(ctx,[offset+14,down],[offset+92,down],'#23475a',4)
    if(progress)line(ctx,[offset+14,down],[offset+14+78*progress,down],shifting?'#a5f6df':'#75caff',4)
  }
  const step=dense?111/rows.length:41
  for(const [index,{word,tint,level,amount}] of rows.entries()){
    const down=rows.length===1?123:163-(rows.length-index-0.5)*step
    const font=Math.min(32,step*0.7)
    if(amount||guideReduction(word)){
      label(ctx,guidePedalLabel(word),offset+29,down,Math.min(21,font),tint,800,false,41)
      label(ctx,guidePedalAmount(word,level),offset+75,down,Math.min(21,font),light,700,false,46)
    }else label(ctx,guidePedalLabel(word),offset+53,down,font,tint,700,false,88)
    if(level>0){
      const base=down+step*0.39
      line(ctx,[offset+13,base],[offset+93,base],'#34475b',4)
      if(word==='BRK'||word==='G→B')brakeFill(ctx,sim,offset+13,base-2,80*level,4)
      else line(ctx,[offset+13,base],[offset+13+80*level,base],tint,4)
    }
  }
}

function electricHud(showGear=false){
  return digitalSurface(768,168,0.032,(ctx,sim,speed,{route,warning,turn,flag,approach,sector})=>{
    const status=digitalPedalStatus(sim),hand=sim.finished?0:handbrakeLevel(sim)
    const alerts=guideAlerts(sim),advice=guideAdvice(sim,alerts),axle=guideAxle(alerts)
    const energy=energyLimit(sim)
    const interrupted=!route&&!flag&&!approach&&(sector===0||!lapValid(sim)&&timingStatus(sim)!=='OUT')?timingTitle(sim):''
    const overLimit=flag.includes('OVER'),caution=overLimit?'#ff805a':flag==='GREEN'?'#65ed9a':flag===blueFlagLabel?blueFlagTint:flag===finishFlagLabel?light:'#ffce59'
    const esc=digitalEsc(sim)
    const hold=secondaryHold(sim,status),reverseHint=reverseBrakeHint(sim,status)
    const notice=shiftCaption(sim)
    const abs=digitalAbs(sim),tc=digitalTc(sim)
    const lowerRow=reverseHint||!sim.finished&&(abs||tc||esc||hold||notice)
    ctx.shadowBlur=11;ctx.shadowColor='#092333';ctx.shadowOffsetY=3
    const manual=manualGear(sim),shifting=changingGear(sim)
    const upshift=upshiftLight(sim,[46,55,57].includes(sim.car?.id)?0.94:0.95)
    const offset=turn||approach||route||flag||interrupted||alerts.length||energy?0:167
    const gear=indicatedGear(sim,showGear||manual?'D':sim.gear)
    if(showGear||steppedDrive(sim)||sim.reversing||sim.reverseCoast&&brakeRequest(sim)>0||status||hand||sim.finished){
      projectionPedals(ctx,sim,offset,gear,upshift,shifting,guidePedals(sim,status,true))
    }else{
      label(ctx,gear,offset+53,27,43,'#a8f3d4',700,false,90)
      for(const [braking,word,level,tint] of [[false,driveLabel(sim),driveRequest(sim),'#62e6b0'],[true,brakeLabel(sim),brakeRequest(sim),red]]){
        const down=braking?126:70
        if(level>0){
          label(ctx,word,offset+29,down,20,tint,700,false,41)
          label(ctx,percentText(level),offset+75,down,20,light,700,false,46)
        }else label(ctx,word,offset+53,down,25,tint,700,false,88)
        line(ctx,[offset+13,down+22],[offset+93,down+22],'#34475b',6)
        if(braking)brakeFill(ctx,sim,offset+13,down+19,80*level,6)
        else if(level>0)line(ctx,[offset+13,down+22],[offset+13+80*level,down+22],tint,6)
      }
    }
    const hazard=sim.car?.id===57?compactHazard(route,flag,alerts):null
    const compactSpeed=advice&&hazard
    label(ctx,speed,offset+(compactSpeed?182:213),axle?40:advice?51:65,axle?69:advice?82:108,overLimit?caution:'#eefeff',700,false,compactSpeed?130:192)
    if(axle)label(ctx,axle,213,84,19,'#ffce59',800,false,195)
    if(advice)label(ctx,advice,213,109,23,alerts[0].severe?red:'#ffce59',800,false,195)
    if(hazard){
      const [word,tint,positions]=hazard
      ctx.fillStyle='#101b28e0';ctx.fillRect(316,48,116,44)
      label(ctx,word,374,positions?60:70,positions?23:35,tint,800,false,112)
      if(positions){
        const count=positions.filter(Boolean).length,span=112/count
        let across=318+span/2
        for(const [corner,color] of positions.entries()){
          if(!color)continue
          label(ctx,wheelCodes[corner],across,81,18,color,800,false,span-2)
          across+=span
        }
      }
      line(ctx,[316,93],[432,93],tint,4)
      if(advice)label(ctx,'km/h',280,axle?42:64,20,'#cef8ff',700,false,54)
      else label(ctx,'km/h',213,117,25,'#cef8ff')
    }else label(ctx,'km/h',offset+374,82,36,'#cef8ff')
    const energyBelowSpeed=!lowerRow&&alerts.length>1&&energy
    const cue=lowerRow||energyBelowSpeed?steeringCue(sim):''
    if(cue)label(ctx,cue,offset+374,33,29,steeringTint(cue),800,false,108)
    const blend=brakeBlend(sim)
    if(blend!==null)blendReadout(ctx,blend,offset+374,cue?115:32,106,cue?17:22)
    else if(!cue&&sim.car?.id===51&&boostDisplay(sim)){
      const {attack,cooldown}=sim.energy
      if(attack||cooldown){
        const tint=attack?'#ffbe41':'#a9dcff'
        label(ctx,attack?'ATTACK':'COOLDOWN',offset+374,17,18,tint,800,false,106)
        label(ctx,boostTime(attack||cooldown),offset+374,41,22,tint,700,false,106)
      }
    }
    if(energyBelowSpeed){
      energyWarnings(ctx,sim,offset+269,144,320,25)
    }else if(reverseHint){
      label(ctx,'FOR R · '+reverseHint,offset+269,145,20,'#ffbe41',700,false,329)
    }else if(lowerRow){
      const controls=[abs&&'ABS',tc&&'TC',esc&&'ESC',hold&&'HOLD'].filter(Boolean)
      const reserved=notice?112:0
      if(notice)shiftBadge(ctx,sim,notice,offset+(controls.length?375:269),144,controls.length?104:180,40)
      const spacing=Math.min(90,(320-reserved)/Math.max(1,controls.length)),width=spacing-8
      for(const [index,word] of controls.entries()){
        const across=offset+269-reserved/2+(index-(controls.length-1)/2)*spacing
        const tint=pedalTint(word)
        label(ctx,word,across,144,24,tint,700,false,width)
        line(ctx,[across-width/2,161],[across+width/2,161],'#34475b',4)
        line(ctx,[across-width/2,161],[across-width/2+width*pedalLevel(sim,word),161],tint,4)
      }
    }else steeringTrack(ctx,sim,offset+269,144,320,25)
    if(alerts.length||energy){
      const guide=compactGuide(route,turn,flag,approach)
      const timingNote=route&&repeatedLine(approach)||interrupted
      const showEnergy=alerts.length&&energy&&!energyBelowSpeed
      const notes=Number(!!flag)+Number(!!guide)+Number(!!timingNote)+Number(!!showEnergy)
      const crowded=alerts.length>=3||alerts.length===2&&notes===4
      const row=crowded?23:30
      const energyRow=showEnergy?row:0
      const reserved=notes*row
      const height=Math.min(alerts.length?54*alerts.length:90,162-reserved)
      const top=(168-reserved-height)/2
      if(alerts.length)wheelAlertRows(ctx,alerts,606,top,306,height)
      else{
        energyWarnings(ctx,sim,606,top+height*0.27,308,31)
        label(ctx,chargeText(sim.energy.soc,sim.energy),534,top+height*0.75,36,chargeTint(sim.energy),800,false,142)
        label(ctx,`${batteryTemperature(sim.energy)} °C`,683,top+height*0.75,35,electricTempTint(sim.energy.temperature),700,false,140)
      }
      const first=top+height+row/2,last=first+reserved-row
      if(energyRow)energyWarnings(ctx,sim,606,first,308,crowded?20:24)
      if(flag)label(ctx,flag,606,first+energyRow,crowded?20:26,caution,800,false,302)
      if(timingNote)label(ctx,timingNote,606,last-(guide?row:0),crowded?20:22,interrupted?caution:'#cef8ff',700,false,302)
      if(guide)label(ctx,guide,606,last,crowded?20:25,warning||turn?.target?'#ffce59':'#cef8ff',700,false,302)
    }else if(turn){
      const distance=approach?.final?approach.distance:turn.distance
      const tone=turn.target||distance<90?'#ffce59':'#9effed'
      line(ctx,[446,30],[446,128],'#e5ffffbd',4)
      const showLine=approach&&(approach.repeat||approach.reset||approach.distance<=turn.distance)
      const tag=flag&&approach?.final?approach.title:approach?.reset?'RESET':(showLine||turn.reference||flag)&&turn.target?'TARGET':''
      direction(ctx,501,tag?95:83,turn.right,1.28,tone)
      if(tag)label(ctx,tag,501,28,21,tone,700,false,90)
      const detail=flag||turnDetail(turn,showLine?approach:null)||(turn.target?'TARGET':interrupted||turnLabel(turn))
      if(flag.includes(' · ')){
        const [signal,limit]=flag.split(' · ')
        label(ctx,signal,655,22,25,caution,700,false,198)
        label(ctx,limit,655,52,25,caution,700,false,198)
      }else if(detail)label(ctx,detail,655,38,turn.reference?23:27,flag||detail===interrupted?caution:tone,700,false,198)
      label(ctx,`${distance} m`,655,detail?106:88,distance>=1000?44:50,tone,600,false,198)
      if(flag&&(approach?.repeat||approach?.reset))label(ctx,turnDetail(turn,approach),605,150,24,'#cef8ff',700,false,297)
    }else if(route){
      line(ctx,[446,30],[446,128],'#e5ffffbd',4)
      const tint=warning?'#ffbe41':'#cef8ff'
      const repeat=repeatedLine(approach)
      if(!sim.finished&&!flag&&!repeat&&route.includes(' · ')){
        const [heading,motion]=route.split(' · ')
        label(ctx,heading,605,45,39,tint,700,false,287)
        label(ctx,motion,605,112,36,tint,700,false,287)
      }else label(ctx,route,605,repeat&&flag?28:sim.finished||flag||repeat?45:84,route.length>9?36:44,tint,700,false,287)
      if(flag)label(ctx,flag,605,repeat?83:112,36,caution,700,false,287)
      if(repeat)label(ctx,repeat,605,flag?139:112,33,'#cef8ff',700,false,287)
      if(sim.finished)label(ctx,timingStatus(sim)||`${lapStatus(sim)||'LAST'} ${clock(sim)}`,605,112,43,clockTint(sim),700,false,287)
    }else if(flag||interrupted){
      line(ctx,[446,30],[446,128],'#e5ffffbd',4)
      label(ctx,flag||interrupted,605,approach?46:84,44,caution,700,false,287)
      if(approach)label(ctx,compactGuide(route,turn,flag,approach),605,111,36,'#eefeff',700,false,287)
    }else if(approach){
      line(ctx,[446,30],[446,128],'#e5ffffbd',4)
      label(ctx,approach.reset?'RESET · START':approach.title,605,48,36,'#cef8ff',700,false,287)
      label(ctx,`${approach.distance} m`,605,110,58,'#eefeff',700,false,287)
    }
  },{practiceGuide:true,steering:true,transparent:true})
}

function routeDisplay(east,down,width,height,compact=false){
  const layers=compact?[[5,'#b9cdd8']]:[[24,'#080e15'],[15,'#8194a9'],[6,'#dfebfa']]
  // Include the outside stroke and keep the cached layer aligned to whole pixels.
  const pad=layers[0][0]/2+1,left=Math.floor(east-width/2-pad),top=Math.floor(down-height/2-pad)
  const route=document.createElement('canvas')
  route.width=Math.ceil(east+width/2+pad)-left;route.height=Math.ceil(down+height/2+pad)-top
  const surface=displayContext(route)
  let path,center,scale
  return (ctx,sim,color)=>{
    if(path!==sim.path){
      path=sim.path
      const bounds=new T.Box3().setFromPoints(path.points),size=bounds.getSize(new T.Vector3())
      center=bounds.getCenter(new T.Vector3())
      scale=Math.min(width/size.x,height/size.z)
      surface.clearRect(0,0,route.width,route.height)
      const stroke=new Path2D()
      for(const sample of path.points)stroke.lineTo(east-left+(sample.x-center.x)*scale,down-top+(sample.z-center.z)*scale)
      stroke.closePath()
      surface.lineJoin='round';surface.lineCap='round'
      for(const [thickness,tone] of layers){
        surface.strokeStyle=tone;surface.lineWidth=thickness;surface.stroke(stroke)
      }
    }
    ctx.drawImage(route,left,top)
    const here=path.get(sim.index),x=east+(here.x-center.x)*scale,y=down+(here.z-center.z)*scale
    ctx.save()
    if(!compact)circle(ctx,x,y,25,'#060b16')
    circle(ctx,x,y,compact?8:19,color)
    ctx.restore()
  }
}

const energyLabels={
  'LOW · OFF':'低速回收退出','LOW · LIM':'低速回收受限','0.5g LIM':'回收达到 0.5g','0.6g LIM':'回收达到 0.6g',
  'REGEN OFF':'回收暂停','REGEN LIM':'回收受限','LAP REGEN':'本圈回收达限','ABS REGEN':'ABS 限制回收',FULL:'已满电',
  'LOW SPEED':'低速暂停回收','REGEN HOT':'高温暂停回收','HIGH SOC':'高电量限回收',
  'HIGH SOC + HOT':'高电量及高温限回收','HOT · LIM':'高温限回收',
  EMPTY:'电量耗尽','ERS EMPTY':'电量耗尽','LOW SOC':'电量不足','LOW + HOT':'低电量及过热',
  'R · EMPTY':'倒车电量耗尽','R · LOW SOC':'倒车低电量限功率',
  'LAP LIMIT':'本圈释放达限','EMPTY + LAP':'电量及本圈额度耗尽','LOW + LAP':'低电量及本圈达限',
  'ERS HOT':'混动热降额','PACK HOT':'电池热降额','PWR LIMIT':'功率受限'
}
export function recoveryStatus(sim){
  return energyLabels[recoveryLimit(sim)]||''
}
function electricConsole(car){
  const route=routeDisplay(293,326,438,322)
  const accent=car.id===47?'#ffe658':'#76d3ff'
  const plate=document.createElement('canvas');plate.width=1120;plate.height=672
  const face=displayContext(plate)
  const background=face.createLinearGradient(0,0,0,672)
  background.addColorStop(0,'#1a242e');background.addColorStop(1,'#04080d')
  face.fillStyle=background;face.fillRect(0,0,1120,672)
  face.fillStyle=accent;face.fillRect(36,27,9,40)
  label(face,car.id===47?'ULTRA':car.brand.toUpperCase(),139,50,39,accent,800,true,160)
  line(face,[33,92],[1087,92],'#425369',2)
  const grid=new Path2D()
  for(let across=40;across<=540;across+=40)for(let down=125;down<580;down+=40){
    grid.moveTo(across+2,down);grid.arc(across,down,2,0,tau)
  }
  face.fillStyle='#344354';face.fill(grid)
  return digitalSurface(1120,672,0.083,(ctx,sim)=>{
    ctx.drawImage(plate,0,0)
    const battery=sim.energy,power=deploymentLimit(sim),recovery=recoveryStatus(sim)
    if(battery){
      const current=brakePowerCurrent(sim)
      const friction=current?frictionPower(sim):null,regen=current?battery.regenKW:null
      label(ctx,`回充 ${powerText(regen)}`,334,49,29,regen?'#62fcc0':subtle,600,false,205)
      label(ctx,`摩擦制动 ${powerText(friction)}`,584,49,29,friction?'#ffab71':subtle,600,false,268)
    }else label(ctx,'赛道模式',330,49,34)
    label(ctx,sim.path.track.title,battery?907:851,49,35,light,600,false,battery?350:465)
    route(ctx,sim,accent)
    const status=timingStatus(sim)
    const timing=status==='OUT'?'过线计时':status==='RESET'?'已复位':status==='NO TIME'?'圈速未记录':status==='VOID'?'本圈无效':clock(sim)
    const sector=timedSector(sim)
    const reference=sectorReference(sim,sector)
    const title=sim.finished?'末圈':status==='OUT'?'起步段':`第 ${sim.lap} 圈`
    const detail=lapValid(sim)===false&&sim.settings.race?(lapStatus(sim)==='RESET'?'已复位':'无效'):sector===0?'本圈分段中断':reference?`S${sector} · 参考 ${reference} 圈`:sector?`第 ${sector} 段`:''
    label(ctx,title,142,detail?530:551,detail?31:36,clockTint(sim,subtle),600,false,179)
    if(detail)label(ctx,detail,142,567,27,sector===0?'#ffbe41':clockTint(sim,subtle),600,false,179)
    label(ctx,timing,397,546,status?50:66,clockTint(sim),700,false,286)
    line(ctx,[567,119],[567,566],'#344356',2)
    label(ctx,'轮胎温度  °C',829,151,37,subtle)
    const controls=wheelInterventions(sim,digitalAbs(sim),digitalTc(sim))
    for(const wheel of sim.wheels){
      const east=835+wheel.side*115,down=wheel.front?242:343
      const color=tyreTint(sim,wheel.temperature)
      tyreBackground(ctx,sim,wheel,controls,east-96,down-43,192,82,'#223142')
      ctx.fillStyle=color;ctx.fillRect(east-96+(wheel.side<0&&waterLevel(sim,wheel)?6:0),down-43,8,82)
      label(ctx,wheelCodes[wheelCorner(wheel)],east-48,down,29,pressureTint(sim,wheel,subtle))
      label(ctx,tyreTemperature(sim,wheel.temperature),east+30,down,56,color,700,false,112)
    }
    const load=Math.hypot(sim.lateral,sim.accel)/9.81
    const hottest=hottestWheel(sim,'brakeTemp'),peak=hottest?.brakeTemp
    const tied=hottest&&sim.wheels.some(wheel=>wheel!==hottest&&wheel.brakeTemp===peak)
    const location=hottest&&!tied?' · '+wheelCodes[wheelCorner(hottest)]:''
    const fading=brakeHeatLevel(sim,peak,hottest)&&!brakeHeatLevel(sim,peak)
    label(ctx,'加速度',712,458,32,subtle)
    label(ctx,'最高刹车温度'+location,958,458,30,subtle,600,false,246)
    label(ctx,`${load.toFixed(2)} g`,712,522,48)
    const tint=brakeTint(sim,peak,light,hottest)
    label(ctx,`${brakeTemperature(sim,peak)} °C`,957,fading?508:522,49,tint,700,false,246)
    if(fading)label(ctx,'降温后仍有热衰减',957,555,23,tint,700,false,246)
    ctx.fillStyle='#18202a';ctx.fillRect(0,597,1120,75)
    const limit=power||recovery,condition=energyLabels[power]||recovery||'电池'
    const combined=power&&recovery
    label(ctx,'赛道',134,635,32,accent)
    label(ctx,battery?`${condition}  ${batteryTemperature(battery)} °C`:'实时数据',387,combined?620:635,combined?26:32,limit?'#ffbe41':subtle,600,false,302)
    if(combined)label(ctx,recovery,387,651,25,'#ffbe41',600,false,302)
    label(ctx,sim.settings.wet?'湿地':'干地',685,635,32,subtle);warnings(ctx,sim,919,636,28)
    glint(ctx,1120,672)
  },{tyres:true})
}

function plaidPanel(){
  const ink='#f6f8fa',green='#5dc396'
  return digitalSurface(1280,360,0.032,(ctx,sim,speed)=>{
    const energy=sim.energy,power=netBatteryPower(sim),regen=power<0
    const limit=regen?energy.recovery:energy?.dischargeLimit
    const demand=limit?T.MathUtils.clamp(power*1000/limit,-1,1):0
    const background=ctx.createLinearGradient(0,0,0,360)
    background.addColorStop(0,'#12161b');background.addColorStop(1,'#252b31')
    ctx.fillStyle=background;ctx.fillRect(0,0,1280,360)
    const drying=dryingDiscs(sim),discs=discSummary(sim)
    label(ctx,drying?'DISC DRYING':'TRACK',167,discs?35:57,37,drying?'#8fe3ff':subtle,500,false,301)
    if(discs)label(ctx,discs,167,78,24,'#8fe3ff',700,false,301)
    label(ctx,clock(sim),174,141,63,clockTint(sim,ink,red,'#b07816'),500,false,301)
    label(ctx,lapLabel(sim),168,202,34,clockTint(sim,subtle,red,'#b07816'),500,false,292)
    warnings(ctx,sim,171,281,31)
    const gear=indicatedGear(sim)
    for(const [index,letter] of ['R','D'].entries())label(ctx,letter,412,136+index*76,letter===gear?55:41,letter===gear?ink:'#69747d',600)
    label(ctx,speed,621,134,185,ink,500)
    label(ctx,'km/h',621,242,39,subtle,500)
    line(ctx,[355,304],[874,304],'#434b53',8)
    line(ctx,[513,289],[513,319],ink,3)
    if(demand)line(ctx,[513,304],[513+demand*(regen?158:361),304],regen?green:ink,10)
    const batteryColor=chargeTint(energy,green)
    ctx.strokeStyle='#99a2aa';ctx.lineWidth=4;ctx.strokeRect(944,60,118,47)
    ctx.fillStyle='#99a2aa';ctx.fillRect(1065,73,7,20)
    ctx.fillStyle=batteryColor;ctx.fillRect(949,65,108*(energy?.soc||0),37)
    label(ctx,chargeText(energy?.soc,energy),1168,87,52,chargeTint(energy,ink),500,false,166)
    label(ctx,powerText(power),1070,185,62,regen?green:ink,500,false,370)
    if(!energyWarnings(ctx,sim,1070,246,364,29,true))label(ctx,power===null?'POWER':regen?'REGEN':power?'DRIVE':'IDLE',1070,246,31,subtle,500)
    label(ctx,energy?`${batteryTemperature(energy)} °C`:'',1070,305,43,electricTempTint(energy?.temperature,subtle),500,false,350)
    glint(ctx,1280,360)
  })
}

function taycanPanel(car,mode){
  if(mode==='projection')return electricHud()
  if(mode==='console')return electricConsole(car)
  if(mode==='lower')return digitalSurface(800,568,0.112,(ctx,sim,speed,guide,values)=>{
    const [soc,charge,storedText,temperature,temperatureTint,status,draw,regen,limit,current]=values
    ctx.fillStyle='#07090e';ctx.fillRect(0,0,800,568)
    label(ctx,status||'ENERGY',400,62,39,status?'#ffbe41':subtle)
    for(let step=0;step<32;step++){
      ctx.fillStyle='#32424b';ctx.fillRect(81+step*20,111,16,56)
      ctx.fillStyle=charge;ctx.fillRect(81+step*20,111,16*T.MathUtils.clamp(soc*32-step,0,1),56)
    }
    label(ctx,`${storedText} kWh`,240,231,54,charge)
    label(ctx,temperature+' °C',595,231,52,temperatureTint)
    for(const [index,[name,value]] of [['DRAW',draw],['REGEN',regen],['BATTERY LIMIT',limit]].entries()){
      const down=326+index*83
      label(ctx,name,224,down,36,subtle,600,false,284)
      label(ctx,value,578,down,48,index===1&&current?'#7ee2bb':light)
      line(ctx,[78,down+39],[722,down+39],'#263440',2)
    }
    glint(ctx,800,568)
  },{readings:sim=>{
    const {soc,temperature,driveKW,regenKW,capacity,derate}=sim.energy
    const current=brakePowerCurrent(sim)
    const stored=Number.isFinite(soc)?capacity*soc/3.6e6:NaN
    const storedText=Number.isFinite(stored)?stored>0&&stored<0.1?'<0.1':stored.toFixed(1):'–'
    const limit=!Number.isFinite(soc)?null:soc<=0?0:derate
    return [soc,chargeTint(sim.energy,'#7ee2bb'),storedText,batteryTemperature(sim.energy),electricTempTint(temperature),
      energyLimit(sim),current?powerText(driveKW):'–',current?powerText(regenKW):'–',chargeText(limit),current]
  }})
  const plate=document.createElement('canvas');plate.width=1600;plate.height=442
  const face=displayContext(plate),phase=value=>Math.PI*(0.735+1.53*value)
  face.fillStyle='#05070b';face.fillRect(0,0,1600,442)
  for(const [east,radius] of [[430,162],[800,212],[1170,162]]){
    circle(face,east,221,radius,'#0e151c')
    ring(face,east,221,radius-9,phase(0),phase(1),'#364653',15)
    for(let tick=0;tick<=40;tick++){
      const angle=phase(tick/40),point=length=>[east+Math.cos(angle)*length,221+Math.sin(angle)*length]
      line(face,point(radius-20),point(radius-(tick%5?25:33)),subtle,tick%5?1.5:3)
    }
  }
  return digitalSurface(1600,442,0.033,(ctx,sim,speed)=>{
    const {energy}=sim,net=netBatteryPower(sim),current=net!==null
    const timer=boostPhase(sim)
    const active=timer==='LAUNCH'?energy.launch:timer==='ATTACK'?energy.attack:0
    const ready=boostReady(sim)&&!pedalStatus(sim),blocked=boostLock(sim)
    const boost=timer||timingTitle(sim)
    ctx.drawImage(plate,0,0)
    ring(ctx,430,221,153,phase(0),phase(energy.soc),'#74dbb6',15)
    const status=energyLimit(sim)
    label(ctx,status||(ready?'BOOST READY':'BATTERY'),430,158,28,status?'#ffbe41':ready?'#74dbb6':subtle,600,false,214)
    label(ctx,chargeText(energy.soc,energy),430,227,64,chargeTint(energy),600,false,214)
    label(ctx,batteryTemperature(energy)+' °C',430,295,33,electricTempTint(energy.temperature,subtle))
    const demand=!current?0:net<0?-net*1000/energy.recovery:net*1000/energy.dischargeLimit
    const tone=net<0?'#74dbb6':active?'#ffb92b':'#d8edff'
    ring(ctx,800,221,203,phase(0),phase(Math.min(1,demand)),tone,15)
    label(ctx,indicatedGear(sim,`D${sim.gear}`),800,108,46,light)
    label(ctx,speed,800,208,125,light)
    label(ctx,'km/h',800,281,32,subtle)
    label(ctx,powerText(net),800,354,37,tone)
    if(active)ring(ctx,1170,221,153,phase(0),phase(active/(energy.launch?7:10)),'#ffb92b',15)
    label(ctx,blocked?'BOOST OFF':boost,1170,156,32,active||blocked?'#ffb92b':subtle,600,false,192)
    const showBoost=timer&&(active||energy.cooldown)
    label(ctx,blocked||(showBoost?boostTime(showBoost):clock(sim)),1170,231,blocked?37:53,blocked||showBoost?light:clockTint(sim),600,false,235)
    warnings(ctx,sim,1170,296,23)
    glint(ctx,1600,442)
  })
}

function electricHyperPanel(car,mode){
  const ep9=car.id===50,accent=ep9?'#61e2dc':'#99cfff'
  if(mode==='console')return electricConsole(car)
  if(mode==='wheel')return digitalSurface(640,256,0.035,(ctx,sim,speed)=>{
    ctx.fillStyle='#04090e';ctx.fillRect(0,0,640,256)
    label(ctx,speed,319,110,139,light)
    label(ctx,'km/h',319,206,35,subtle)
    label(ctx,indicatedGear(sim,'D'),94,104,82,accent,600,false,145)
    driveLamps(ctx,sim,94,232,21)
    label(ctx,chargeText(sim.energy.soc,sim.energy),541,103,52,chargeTint(sim.energy,accent),600,false,164)
    for(const side of [-1,1]){
      const across=320+side*226,value=side<0?brakeRequest(sim):driveRequest(sim)
      label(ctx,side<0?brakeLabel(sim):driveLabel(sim),across,157,22,subtle,700,false,144)
      ctx.fillStyle='#27303b';ctx.fillRect(across-72,179,144,26)
      if(side<0)brakeFill(ctx,sim,across-72,179,144*value,26)
      else{ctx.fillStyle=accent;ctx.fillRect(across-72,179,144*value,26)}
    }
    glint(ctx,640,256)
  })
  if(mode==='passenger')return digitalSurface(1120,300,0.078,(ctx,sim,speed,guide,values)=>{
    ctx.fillStyle='#060d13';ctx.fillRect(0,0,1120,300)
    const [gear,,timer,time,lateral,charge,clockColor,chargeColor]=values
    const metrics=[[`${gear} · km/h`,speed],[timer,time],['LATERAL G',lateral],['BATTERY',charge]]
    for(const [index,[title,value]] of metrics.entries()){
      const across=index*280+140
      label(ctx,title,across,84,32,index===1?clockTint(sim,subtle):subtle,600,false,249)
      label(ctx,value,across,184,68,index===1?clockColor:index===3?chargeColor:accent,600,false,249)
      if(index)line(ctx,[across-140,63],[across-140,231],'#263e51',3)
    }
    glint(ctx,1120,300)
  },{readings:(sim,speed)=>[indicatedGear(sim),speed,timingTitle(sim),clock(sim),(sim.lateral/9.81).toFixed(2),
    chargeText(sim.energy.soc,sim.energy),clockTint(sim,accent),chargeTint(sim.energy,accent)]})
  return digitalSurface(1280,400,0.042,(ctx,sim,speed)=>{
    const energy=sim.energy,net=netBatteryPower(sim),current=net!==null,returning=net<0
    const flowColor=returning?'#81efb8':accent
    const depth=ctx.createLinearGradient(0,0,0,400)
    depth.addColorStop(0,ep9?'#112a2f':'#172033');depth.addColorStop(1,'#020408')
    ctx.fillStyle=depth;ctx.fillRect(0,0,1280,400)
    const torques=energy.motorTorque??[]
    const maxTorque=Math.max(1000,...torques.filter(Number.isFinite).map(Math.abs))
    label(ctx,'WHEEL  N·m',237,54,29,subtle)
    for(const [index,corner] of wheelCodes.entries()){
      const torque=torques[index]
      const across=index%2?340:133,down=index<2?128:250,tint=sim.wheels[index]?.recoveryForce?'#81efb8':accent
      label(ctx,corner,across-62,down,26,subtle)
      label(ctx,current?torqueText(torque):'–',across+24,down,43,light,600,false,118)
      ctx.fillStyle='#304253';ctx.fillRect(across-85,down+36,170,11)
      if(current&&Number.isFinite(torque)){ctx.fillStyle=tint;ctx.fillRect(across-85,down+36,170*Math.abs(torque)/maxTorque,11)}
    }
    const gear=indicatedGear(sim)
    label(ctx,sim.reversing?gear:`${ep9?'EP9':'N E V E R A'}  ·  ${gear}`,640,51,sim.reversing?55:35,accent,800,true,373)
    label(ctx,speed,640,176,148,light,600)
    label(ctx,'km/h',640,268,36,subtle)
    warnings(ctx,sim,640,350,32)
    const status=energyWarnings(ctx,sim,1035,54,323,30,true)
    const mixed=current&&energy.driveKW>0&&energy.regenKW>0
    if(status)label(ctx,powerText(net),1035,mixed?138:151,mixed?62:71,flowColor,600,false,324)
    else{
      const {reading,unit}=powerMetric(Math.abs(net))
      const flow=mixed?'NET':returning?'REGEN':net?'DRAW':'IDLE'
      label(ctx,current?flow+'  '+unit:'POWER',1035,54,30,subtle)
      label(ctx,current?reading:'–',1035,mixed?134:151,mixed?78:92,flowColor,600,false,324)
    }
    if(mixed){
      label(ctx,'OUT '+powerText(energy.driveKW),949,199,21,accent,700,false,157)
      label(ctx,'IN '+powerText(energy.regenKW),1121,199,21,'#81efb8',700,false,157)
    }
    ctx.fillStyle='#304253';ctx.fillRect(872,223,326,18)
    ctx.fillStyle=flowColor;ctx.fillRect(872,223,326*Math.min(1,Math.abs(net)*1000/(returning?recoveryPower(sim):energy.dischargeLimit)),18)
    label(ctx,chargeText(energy.soc,energy),956,308,48,chargeTint(energy),600,false,145)
    label(ctx,batteryTemperature(energy)+' °C',1125,308,44,electricTempTint(energy.temperature),600,false,175)
    glint(ctx,1280,400)
  })
}

const idleAxles={front:0,rear:0,total:0,mode:0}
function axlePower(sim,sample=pedalSample(sim)){
  if(!brakePowerCurrent(sim,sample)||handTravel(sim))return idleAxles
  const {coast,driveKW,regenKW}=sim.energy
  const coasting=coast>0&&regenKW>0&&!driveKW&&!brakeRequest(sim)&&!sim.reversing&&sim.speed*(sample?.speed??sim.speed)>0
  const mixed=driveKW>0&&regenKW>0
  if(!coasting&&!mixed&&!(driveKW>0&&driveRequest(sim)))return idleAxles
  if(sample?.axlePower)return sample.axlePower
  let front=0,rear=0
  for(const wheel of sim.wheels){
    const watts=wheel.shaftPower-Math.max(0,wheel.recoveryForce*wheel.signedSpeed)
    if(wheel.front)front+=watts
    else rear+=watts
  }
  const total=Math.abs(front)+Math.abs(rear)
  const mode=(mixed?18:coasting?9:0)+5+Math.sign(front)+3*Math.sign(rear)
  const power={front,rear,total,mode,coasting,mixed}
  if(sample)sample.axlePower=power
  return power
}

function ioniqPanel(car,mode){
  if(mode==='projection')return electricHud()
  if(mode==='console'){
    const route=routeDisplay(312,243,506,313)
    return digitalSurface(1200,480,0.079,(ctx,sim)=>{
      ctx.fillStyle='#101827';ctx.fillRect(0,0,1200,480)
      route(ctx,sim,'#ff5341')
      const limit=recoveryLimit(sim)
      label(ctx,limit||'N   TRACK',898,71,48,limit?'#ffbe41':'#a8d7ff',800,true,500)
      label(ctx,clock(sim),898,173,94,clockTint(sim),600,false,535)
      const current=brakePowerCurrent(sim)
      const power=axlePower(sim)
      for(const [index,name] of ['FRONT','REAR'].entries()){
        const front=index===0,value=sim.energy.motorTorque?.[index],down=277+index*103
        const work=brakeWork(sim,front)
        label(ctx,name,715,down,31,subtle)
        const recovering=current&&sim.wheels.some(wheel=>wheel.front===front&&wheel.recoveryForce)
        label(ctx,current&&Number.isFinite(value)?`${torqueText(value)} N·m`:'–',985,down,47,recovering?'#65e9c7':light,600,false,345)
        const watts=front?power.front:power.rear
        if(work)axleBrakeReadout(ctx,work,down+41,watts)
        else if(power.total>0)axlePowerReadout(ctx,watts,power.total,down+41,power.coasting,power.mixed)
        else line(ctx,[657,down+38],[1120,down+38],'#405669',3)
      }
      glint(ctx,1200,480)
    })
  }
  return digitalSurface(1200,480,0.035,(ctx,sim,speed)=>{
    const {energy}=sim,net=netBatteryPower(sim),current=net!==null
    const tint=net<0?'#68f5bf':'#a9dcff'
    ctx.fillStyle='#081322';ctx.fillRect(0,0,1200,480)
    const angle=ratio=>Math.PI*(0.72+ratio*1.56)
    const capacity=net<0?energy.recovery:energy.dischargeLimit
    for(let step=0;step<65;step++){
      const phase=angle(step/64),point=radius=>[600+Math.cos(phase)*radius,241+Math.sin(phase)*radius]
      line(ctx,point(185),point(219),step/65<Math.abs(net)*1000/capacity?tint:'#263a52',10)
    }
    const boost=boostPhase(sim)||(boostReady(sim)?'BOOST READY':'')
    const blocked=boostLock(sim)
    label(ctx,boost||(blocked?'BOOST OFF':car.name),600,117,32,boost==='ATTACK'||blocked?'#ffbe41':'#a9dcff',900,true,216)
    if(boost&&(energy.attack||energy.cooldown))label(ctx,boostTime(energy.attack||energy.cooldown),600,154,27,light,700)
    else if(blocked)label(ctx,blocked,600,154,25,'#ffbe41',700,false,204)
    label(ctx,speed,600,236,137,light)
    label(ctx,'km/h',600,324,35,subtle)
    label(ctx,indicatedGear(sim,'D'),600,407,57,light)
    if(!energyWarnings(ctx,sim,211,130,283,35,true))label(ctx,'BATTERY',211,130,35,subtle,600,false,283)
    label(ctx,chargeText(energy.soc,energy),211,229,77,chargeTint(energy),600,false,280)
    label(ctx,batteryTemperature(energy)+' °C',211,330,45,electricTempTint(energy.temperature,tint),600,false,280)
    const {reading,unit}=powerMetric(Math.abs(net))
    const mixed=current&&energy.driveKW>0&&energy.regenKW>0
    const flow=mixed?net<0?'NET IN':net>0?'NET OUT':'NET':net<0?'REGEN':net?'DRAW':'IDLE'
    if(mixed){
      label(ctx,`OUT ${powerText(energy.driveKW)}`,899,70,23,'#a9dcff',700,false,168)
      label(ctx,`IN ${powerText(energy.regenKW)}`,1081,70,23,'#68f5bf',700,false,168)
    }
    label(ctx,current?`${flow}  ${unit}`:'POWER',990,130,33,tint)
    label(ctx,current?reading:'–',990,229,77,light,600,false,310)
    warnings(ctx,sim,990,338,29)
    const blend=brakeBlend(sim)
    if(blend!==null)blendReadout(ctx,blend,990,410,258,31)
    glint(ctx,1200,480)
  })
}

function electricPanel(car){
  const accent=car.id===47?'#fbe047':'#73ddfe'
  return digitalSurface(1152,324,0.032,(ctx,sim,speed)=>{
    const gradient=ctx.createLinearGradient(0,0,0,337)
    gradient.addColorStop(0,'#141f31');gradient.addColorStop(0.73,'#040812');gradient.addColorStop(1,'#121b25')
    ctx.fillStyle=gradient;ctx.fillRect(0,0,1152,324)
    if(!warnings(ctx,sim,576,41,31,true))label(ctx,car.id===47?'ULTRA':car.brand.toUpperCase(),576,40,38,accent,800,true)
    label(ctx,speed,575,150,174,light,600);label(ctx,'km/h',576,254,34,subtle)
    label(ctx,lapLabel(sim),137,113,32,clockTint(sim,subtle),600,false,221)
    label(ctx,clock(sim),137,175,51,clockTint(sim),600,false,221)
    label(ctx,indicatedGear(sim,'D'),335,142,81,light,600,false,132)
    const battery=sim.energy,watts=netBatteryPower(sim)
    if(battery)label(ctx,chargeText(battery.soc,battery),334,215,36,chargeTint(battery,'#76e9a8'),600,false,134)
    else if(!sim.finished&&!pedalsReleased(sim)&&!sim.reversing&&!sim.brake&&!sim.handTravel&&!pedalStatus(sim))label(ctx,'READY',334,215,36,'#76e9a8')
    const demand=battery?watts*1000/(watts<0?battery.recovery:dischargePower(battery)):-brakeRequest(sim)||driveRequest(sim)
    const tint=demand<0?battery?'#62fcc0':red:accent
    if(energyWarnings(ctx,sim,890,211,261,30,true))label(ctx,powerText(watts),889,143,52,light,600,false,261)
    else{
      const {reading,unit}=powerMetric(Math.abs(watts))
      const title=battery?watts===null?'POWER':`${demand<0?'REGEN':watts?'POWER':'IDLE'} ${unit}`:demand<0?brakeLabel(sim,'BRAKE'):driveLabel(sim,'PEDAL')
      label(ctx,battery?watts===null?'–':reading:percentText(Math.abs(demand)),889,143,67,light,600,false,261)
      label(ctx,title,890,211,31,tint)
    }
    for(const sign of [-1,1])for(let step=0;step<14;step++){
      const across=576+sign*(157+step*25),base=293-step**2*0.22
      line(ctx,[across,base],[across+sign*9,base-22],step<Math.abs(demand)*14?tint:'#334050',16)
    }
    glint(ctx,1152,324)
  })
}

function lapBudgetBand(spent,limit){
  if(!Number.isFinite(spent)||!Number.isFinite(limit)||limit<=0)return -1
  const remaining=limit-spent
  return remaining<=0?0:remaining<10000?1:remaining<=limit*0.1?2:3
}
function lapAllowance(spent,limit,tint){
  if(!Number.isFinite(spent)||!Number.isFinite(limit)||limit<=0)return {remaining:0,amount:'–',color:subtle}
  const joules=T.MathUtils.clamp(limit-spent,0,limit)
  const remaining=joules/limit
  const amount=joules>0&&joules<10000?'<0.01':(Math.floor(joules/10000)/100).toFixed(2)
  const color=remaining>0.1?tint:remaining?'#ffbe41':red
  return {remaining,amount,color}
}

function lapBudget(ctx,left,title,spent,limit,tint){
  const {remaining,amount,color}=lapAllowance(spent,limit,tint)
  label(ctx,title,left+57,320,22,color,800,false,110)
  label(ctx,amount+' MJ',left+187,320,22,color,700,false,137)
  ctx.fillStyle='#303845';ctx.fillRect(left+2,335,254,7)
  ctx.fillStyle=color;ctx.fillRect(left+2,335,barSteps(remaining,254),7)
}

function grandPrixPanel(car){
  const accent=car.id===1?'#f9d534':car.id===2?'#ff625a':'#42dfc0'
  return digitalSurface(800,480,0.024,(ctx,sim,speed)=>{
    const net=netBatteryPower(sim)
    const charge=T.MathUtils.clamp(sim.energy?.soc??0,0,1)
    ctx.fillStyle='#06090f';ctx.fillRect(0,0,800,480)
    ctx.fillStyle='#24303e';ctx.fillRect(0,0,800,78)
    label(ctx,car.name,126,42,52,accent,800,true,210)
    label(ctx,lapLabel(sim,true),326,42,40,clockTint(sim),700,false,141)
    label(ctx,clock(sim),589,42,62,clockTint(sim),700,false,355)
    ctx.fillStyle=upshiftLight(sim)?red:accent;ctx.fillRect(12,92,214,246)
    label(ctx,indicatedGear(sim),112,221,232,'#040609',900,true,164)
    const wing=wingReadout(sim)
    label(ctx,speed,407,wing?157:178,wing?137:164,light,800,true,284)
    if(wing){
      label(ctx,'km/h',410,224,28,subtle)
      ctx.fillStyle=wing==='DRS OPEN'?'#62ffaa':'#ffdf74';ctx.fillRect(247,244,324,49)
      label(ctx,wing,409,270,41,'#040609',800,false,312)
      if(wing==='OPENING'||wing==='CLOSING'){
        ctx.fillStyle='#37484f';ctx.fillRect(247,294,324,9)
        ctx.fillStyle='#62ffaa';ctx.fillRect(247,294,324*sim.trim,9)
      }
    }else label(ctx,'km/h',414,275,49,subtle)
    const power=deploymentLimit(sim),recovery=recoveryLimit(sim),both=power&&recovery
    label(ctx,power||recovery||'ERS SOC',687,both?111:128,power||recovery?30:38,sim.energy?.soc<=0?red:power||recovery?'#ffbe41':accent,600,false,197)
    if(both)label(ctx,recovery,687,144,27,'#ffbe41',700,false,197)
    label(ctx,chargeText(sim.energy?.soc,sim.energy),687,201,74,chargeTint(sim.energy),700,false,196)
    label(ctx,powerText(net),686,274,45,net<0?'#64da96':light,600,false,196)
    const energy=sim.energy
    if(Number.isFinite(energy?.lapUseLimit)&&Number.isFinite(energy?.lapRegenLimit)){
      lapBudget(ctx,239,'DEPLOY',energy.lapUsed,energy.lapUseLimit,accent)
      lapBudget(ctx,527,'REGEN',energy.lapRecovered,energy.lapRegenLimit,'#64da96')
    }else{
      ctx.fillStyle='#303845';ctx.fillRect(239,317,544,21)
      ctx.fillStyle=chargeTint(sim.energy,accent);ctx.fillRect(239,317,544*charge,21)
    }
    const rpm=Math.round(sim.rev*car.rpm)
    const discs=discSummary(sim)
    label(ctx,rpm+' RPM',204,discs?378:398,discs?48:rpm>=10000?60:64,sim.rev>=0.98?red:light,700,false,376)
    if(discs)label(ctx,discs,204,418,25,'#8fe3ff',800,false,373)
    warnings(ctx,sim,604,398,42)
    steeringTrack(ctx,sim,400,455,469,31)
    glint(ctx,800,480)
  },{steering:true})
}

const tyreBands=[-22,-10,14,28]
const tyreOptimum=sim=>sim.setup?.optimum??(sim.settings?.wet?57:64)
export function tyreHeatLevel(sim,temperature){
  if(!Number.isFinite(temperature))return null
  const delta=temperature-tyreOptimum(sim)
  return delta<tyreBands[0]?-2:delta<tyreBands[1]?-1:delta<tyreBands[2]?0:delta<tyreBands[3]?1:2
}
const tyreTints=['#449eea','#8fe3ff','#87f695','#ffbe41',red]
function tyreTint(sim,temperature){
  const level=tyreHeatLevel(sim,temperature)
  return level===null?subtle:tyreTints[level+2]
}
function tyreTemperature(sim,temperature){
  if(!Number.isFinite(temperature))return '–'
  const rounded=Math.round(temperature)
  if(tyreHeatLevel(sim,temperature)===tyreHeatLevel(sim,rounded))return String(rounded)
  return (temperature<rounded?'<':'>')+rounded
}
function tyreBackground(ctx,sim,wheel,controls,east,down,width,height,background){
  const flags=(controls>>(7*wheelCorner(wheel)))&127
  const abs=flags&1,tc=flags&2,locked=flags&4,esc=flags>>3
  ctx.fillStyle=locked?'#64202a':abs?'#654222':tc?'#26543c':background
  ctx.fillRect(east,down,width,height)
  if((abs||locked)&&tc){
    ctx.fillStyle='#26543c';ctx.fillRect(east+width/2,down,width/2,height)
  }
  if(esc){
    ctx.fillStyle='#513810'
    ctx.fillRect(east+8,down+height-6,width-16,5)
    ctx.fillStyle='#ffbe41'
    ctx.fillRect(east+8,down+height-6,(width-16)*esc/15,5)
  }
  const water=waterLevel(sim,wheel)
  if(water){
    ctx.fillStyle=waterTint(water)
    ctx.fillRect(east+(wheel.side<0?0:width-5),down,5,height)
  }
}
function treadBand(ctx,sim,wheel,east,down){
  for(let zone=-1;zone<=1;zone++){
    const inner=zone===-wheel.side
    const temperature=zone?(inner?wheel.innerTemp:wheel.outerTemp):wheel.temperature
    const wear=zone?(inner?wheel.innerWear:wheel.outerWear):wheel.wear
    const spent=sim.settings.wear===false?0:T.MathUtils.clamp(wear??wheel.wear??0,0,1)
    const left=east+zone*65-30
    ctx.fillStyle=tyreTint(sim,temperature??wheel.temperature)
    ctx.fillRect(left,down,60,9)
    if(spent){
      ctx.fillStyle='#0b1018';ctx.fillRect(left+60*(1-spent),down+4,60*spent,5)
    }
  }
}

function pressureTint(sim,wheel,normal){
  const level=pressureLevel(wheel,sim.settings?.damage!==false)
  return level===2?red:level?'#ffbe41':normal
}
export function pressureBar(wheel){
  if(!Number.isFinite(wheel?.pressureKPa))return '–'
  const threshold=wheel.hotPressureKPa*0.8,rounded=Math.round(wheel.pressureKPa)
  const value=(rounded/100).toFixed(2)
  if(wheel.pressureKPa<threshold&&rounded>=threshold)return '<'+value
  if(wheel.pressureKPa>=threshold&&rounded<threshold)return '>'+value
  return value
}
function tyrePressure(ctx,sim,wheel,east,down,size,color=light,reading=pressureBar(wheel)){
  const tint=pressureTint(sim,wheel,color),active=tint!==color
  label(ctx,reading,east,down,size,tint,active?800:600,false,size*2.8)
  if(active){
    ctx.fillStyle=tint;ctx.fillRect(east-size,down+size*0.42,2*size,Math.max(2,size*0.075))
  }
}

function cornerReadout(ctx,sim,wheel,east,down,channel=false){
  const damage=sim.settings.damage!==false
  const rim=damage?cornerDamageLevel(wheel.rimDamage):0,arm=damage?cornerDamageLevel(wheel.suspensionDamage):0
  const pressure=pressureLevel(wheel,damage)
  const count=Number(!!rim)+Number(!!arm)
  const available=channel?count?138:108:200
  const badge=channel?25:count===2?37:65
  const width=available-count*(badge+4)
  const left=east-(channel?105:100),center=left+width/2
  const alert=(text,across,span,level,size)=>{
    ctx.fillStyle=level===2?red:'#ffbe41';ctx.fillRect(across-span/2,down-17,span,34)
    label(ctx,text,across,down+1,size,'#070c12',900,false,span-5)
  }
  if(pressure){
    const state=pressureWord(pressureState(wheel,damage))
    const value=pressureBar(wheel)
    if(width<100){
      const tint=pressure===2?red:'#ffbe41'
      label(ctx,state,center,down-9,16,tint,800,false,width-3)
      label(ctx,value,center,down+9,21,tint,800,false,width-3)
    }else alert(`${state} ${value}`,center,width,pressure,Math.min(30,width/5))
  }else tyrePressure(ctx,sim,wheel,center,down,Math.min(34,width/2.8),subtle)
  if(rim)alert(badge<50?'R':'RIM',left+width+4+badge/2,badge,rim,channel?23:28)
  if(arm)alert(badge<50?'S':'SUS',left+available-badge/2,badge,arm,channel?23:28)
  return count
}

function gtDisplay(car){
  const revPattern=shiftPattern(car.id)
  const [accent,layout,channel]=[
    ['#ff684e','time drive tyres','WEAR'],
    ['#3af1d1','tyres drive time','LOAD'],
    ['#82ccff','drive time tyres','SLIP'],
    ['#ffe434','time drive tyres','LOAD'],
    ['#acfc46','tyres time drive','WEAR'],
    ['#fe564a','tyres drive time','SLIP'],
    ['#ffdb30','drive tyres time','LOAD'],
    ['#94bfff','time tyres drive','WEAR']
  ][car.id-15]
  const order=layout.split(' '),across=name=>240+order.indexOf(name)*480
  const drive=across('drive'),time=across('time'),tyres=across('tyres')
  const face=digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    const shift=upshiftLight(sim),rev=T.MathUtils.clamp((sim.rev-0.48)/0.48,0,1)
    ctx.fillStyle=shift?'#661514':'#05090d';ctx.fillRect(0,0,1440,416)
    for(let index=0;index<48;index++){
      const rank=revPattern==='center'?23.5-Math.abs(index-23.5):revPattern==='split'?Math.abs(index-23.5)-0.5:index
      const progress=rank/(revPattern==='ramp'?48:24),height=revPattern==='ramp'?18+42*progress:36+18*progress
      ctx.fillStyle=progress>=rev?'#2f3a48':progress>0.82?red:progress>0.62?'#ffbd32':accent
      ctx.fillRect(index*30+3,66-height,25,height)
    }
    for(const middle of [time,drive,tyres]){
      ctx.fillStyle='#101d2a';ctx.fillRect(middle-234,80,468,328)
      ctx.fillStyle='#253b51';ctx.fillRect(middle-232,82,464,61)
    }
    label(ctx,car.name.toUpperCase(),time,115,41,accent,800,true,429)
    label(ctx,clock(sim),time,193,78,clockTint(sim),800,false,433)
    label(ctx,lapLabel(sim),time-114,254,38,clockTint(sim),800,false,207)
    label(ctx,sim.settings.wet?'WET':'DRY',time+118,254,38,sim.settings.wet?'#81dcff':'#f4cb68',800)
    for(const [offset,word,pedal,color] of [[0,brakeLabel(sim),brakeRequest(sim),red],[1,driveLabel(sim),driveRequest(sim),'#64f780']]){
      const start=time-141,down=283+offset*34
      label(ctx,word,time-182,down+13,24,light,700,false,57)
      ctx.fillStyle='#394756';ctx.fillRect(start,down,351,24)
      const fill=351*T.MathUtils.clamp(pedal||0,0,1)
      if(!offset)brakeFill(ctx,sim,start,down,fill,24)
      else{ctx.fillStyle=color;ctx.fillRect(start,down,fill,24)}
    }
    steeringTrack(ctx,sim,time,374,427,31)
    label(ctx,Math.round(car.rpm*sim.rev)+' RPM',drive,116,49,shift||sim.rev>=0.98?red:light,800)
    ctx.fillStyle=shift?red:accent;ctx.fillRect(drive-225,155,151,238)
    label(ctx,indicatedGear(sim),drive-156,285,201,'#091017',900,true,117)
    label(ctx,speed,drive+74,233,143,light,800,true,243)
    label(ctx,'km/h',drive+77,307,36,subtle)
    warnings(ctx,sim,drive+77,364,33)
    const wearOff=channel==='WEAR'&&sim.settings.wear===false
    const controls=wheelInterventions(sim,digitalAbs(sim),digitalTc(sim))
    const discs=discSummary(sim)
    label(ctx,`T °C   B °C   bar   ${channel} ${wearOff?'OFF':'%'}`,tyres,discs?99:115,discs?24:31,accent,800,false,430)
    if(discs)label(ctx,discs,tyres,128,22,'#8fe3ff',800,false,430)
    for(const wheel of sim.wheels){
      const center=tyres+wheel.side*114,down=wheel.front?214:337
      tyreBackground(ctx,sim,wheel,controls,center-111,down-57,222,114,'#182b3b')
      treadBand(ctx,sim,wheel,center,down-54)
      const temp=tyreTint(sim,wheel.temperature)
      label(ctx,tyreTemperature(sim,wheel.temperature),center-54,down-14,52,temp,700,false,96)
      label(ctx,brakeTemperature(sim,wheel.brakeTemp),center+53,down-14,44,brakeTint(sim,wheel.brakeTemp,light,wheel),700,false,99)
      const damaged=cornerReadout(ctx,sim,wheel,center,down+32,true)
      const reading=tyreChannelReading(channel,wheel)
      const alert=tyreChannelAlert(channel,wheel,reading)
      const tone=wearOff?subtle:alert===2?red:alert?'#ffbe41':light
      const percent=channel==='WEAR'?Math.floor(reading*100):Math.round(reading*100)
      const value=wearOff||!Number.isFinite(reading)?'–':percent+'%'
      label(ctx,value,center+(damaged?71:55),down+32,damaged?25:32,tone,700,false,damaged?67:96)
    }
    glint(ctx,1440,416)
  },{steering:true,tyres:channel})
  face.driveCenter=drive
  return face
}

const enduranceTint=['#ffd629','#f16a72','#f6f7f7','#bdea13','#ed5262']

function motorStandby(sim){
  const battery=sim.energy
  if(!battery?.prototype||battery.motorBudget||battery.driveKW||battery.regenKW||sim.reversing||sim.reverseCoast||!brakePowerCurrent(sim))return ''
  const sample=pedalSample(sim)
  if(!sample||!(sim.throttle>0)||brakeRequest(sim)||handTravel(sim))return ''
  if(sim.shift>0)return 'MGU · SHIFT'
  if(sample.speed<=14)return 'MGU · LOW SPEED'
  if(pedalDemand(sim.throttle,sample.speed,0.55)<=0.36)return 'MGU · LOW GAS'
  return ''
}

function endurancePower(car){
  const accent=enduranceTint[car.id-6],capacity=76,period=0.078,history=new Float32Array(capacity)
  const historyReset=instrumentHistoryReset()
  let last=-1,length=0,start=0,priorPack
  return digitalSurface(768,384,0.064,(ctx,sim)=>{
    const battery=sim.energy,hybrid=!!battery
    const deploy='#ffb83a',recovery='#53e9c7'
    let front=0,rear=0
    for(const wheel of sim.wheels){
      const forward=sim.speed-wheel.offset*sim.yawRate,right=sim.lat+wheel.arm*sim.yawRate
      const work=(wheel.forceLong*forward+wheel.forceLat*right)*0.001
      if(wheel.front)front+=work
      else rear+=work
    }
    const current=powerSampleCurrent(sim,pedalSample(sim))
    const power=hybrid?netBatteryPower(sim):current&&Number.isFinite(front+rear)?front+rear:null
    const limit=hybrid?Math.max(dischargePower(battery),battery.recovery)*0.001:car.hp*0.7355
    const scale=Math.max(1,limit),tint=power===null?subtle:power>=0?deploy:recovery
    const charge=Number.isFinite(battery?.soc)?T.MathUtils.clamp(battery.soc,0,1):null
    if(historyReset(sim)||sim.clock-last>0.45||priorPack!==battery){length=0;start=0;last=-1}
    priorPack=battery
    if(current&&(last<0||sim.clock-last>=period)){
      const elapsed=last<0?1:Math.floor((sim.clock-last)/period)
      for(let gap=1;gap<elapsed;gap++){
        history[start]=NaN;start=(start+1)%capacity
      }
      start=(start+1)%capacity
      length=Math.min(capacity,length+elapsed)
      last=last<0?sim.clock:last+elapsed*period
    }
    if(current&&length)history[(start+capacity-1)%capacity]=power===null?NaN:power/scale
    ctx.fillStyle='#08111a';ctx.fillRect(0,0,768,384)
    ctx.fillStyle='#1c3043';ctx.fillRect(0,0,768,58)
    const notice=shiftCaption(sim)
    if(notice)shiftBadge(ctx,sim,notice,172,29,164,50)
    else label(ctx,car.name,172,31,37,accent,800,true,303)
    const drive=hybrid&&battery.prototype?(battery.frontMotor?'FRONT MGU':'REAR MGU'):'HYBRID'
    label(ctx,hybrid?drive+'  /  kW':'CONTACT  /  kW',553,31,36,light,800,false,395)
    const axis=460,spacing=5.86
    label(ctx,`±${Math.round(scale)} kW`,93,71,17,subtle,700,false,148)
    for(let seconds=0;seconds<capacity*period;seconds++){
      const across=axis-seconds*spacing/period
      line(ctx,[across,83],[across,297],'#21364a',1)
      label(ctx,seconds?`-${seconds}s`:'0s',across,310,16,subtle,600,false,44)
    }
    line(ctx,[12,190],[470,190],'#556c7e',1.5)
    for(let bar=0;bar<length;bar++){
      const sample=history[(start-1-bar+capacity)%capacity]
      if(!Number.isFinite(sample))continue
      const value=T.MathUtils.clamp(sample,-1,1)
      const across=axis-bar*spacing-2.4
      if(!value){ctx.fillStyle='#b7c8da';ctx.fillRect(across,188,4.8,4)}
      else{
        ctx.fillStyle=value>0?deploy:recovery
        ctx.fillRect(across,190,4.8,-Math.sign(value)*Math.max(2,Math.abs(value)*107))
      }
    }
    for(const level of [-1,1])line(ctx,[12,190+level*107],[470,190+level*107],'#667482',1.5)
    label(ctx,power===null?'–':powerReading(power),614,hybrid?115:147,hybrid?72:81,tint,800,false,260)
    const flow=power===null?'POWER':!power?'IDLE':hybrid?(power<0?'REGEN':'DRIVE'):(power<0?'RETARD':'TRACTION')
    if(hybrid){
      const status=deploymentLimit(sim),regen=recoveryLimit(sim)
      const temp=Number.isFinite(battery.temperature)?batteryTemperature(battery)+' °C':'–'
      const thermal=Number.isFinite(battery.derate)&&battery.derate<1
      const heat=thermal?`${temp}  × ${percentText(battery.derate)}`:temp
      const standby=motorStandby(sim)
      label(ctx,status||standby||flow,615,175,32,status?charge===0?red:'#ffbe41':standby?subtle:tint,800,false,260)
      label(ctx,heat,615,214,31,thermal?'#ffbe41':subtle,700,false,260)
      label(ctx,regen||'REGEN  '+powerText(power===null?null:battery.regenKW),615,250,28,regen?'#ffbe41':recovery,800,false,260)
      label(ctx,'SOC '+chargeText(charge,battery),615,292,39,chargeTint(battery),700,false,265)
      const gap=regen&&power!==null?unrecoveredPower(sim):0
      const capped=Number.isFinite(battery.lapUseLimit)&&Number.isFinite(battery.lapUsed)
      const width=gap||capped?314:736,segments=gap||capped?10:24
      ctx.fillStyle='#203747';ctx.fillRect(16,326,width,38)
      if(charge!==null){ctx.fillStyle=chargeTint(battery,recovery);ctx.fillRect(16,326,width*charge,38)}
      for(let index=1;index<segments;index++)line(ctx,[16+index*width/segments,326],[16+index*width/segments,364],'#08111a',3)
      if(gap){
        label(ctx,`IN ${powerText(battery.regenKW)}`,439,345,28,recovery,700,false,191)
        label(ctx,`GAP ${powerText(gap)}`,647,345,28,'#ffbe41',700,false,205)
      }else if(capped){
        const budget=lapAllowance(battery.lapUsed,battery.lapUseLimit,deploy)
        label(ctx,`LAP LEFT  ${budget.amount} MJ`,551,337,30,budget.color,800,false,394)
        ctx.fillStyle='#203747';ctx.fillRect(350,359,402,8)
        ctx.fillStyle=budget.color;ctx.fillRect(350,359,barSteps(budget.remaining,402),8)
      }
    }else{
      label(ctx,flow,615,218,32,tint,800,false,260)
      label(ctx,'Σ  kW',615,274,43,light,700,false,265)
      label(ctx,'FRONT  '+powerReading(current?front:null),186,348,43,light,700,false,350)
      label(ctx,'REAR  '+powerReading(current?rear:null),572,348,43,light,700,false,350)
    }
    glint(ctx,768,384)
  })
}

function racePanel(car){
  const accent=enduranceTint[car.id-6]||'#ffe36b'
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    const flashing=upshiftLight(sim),lower=car.type==='P'?0.43:0.54
    ctx.fillStyle=flashing?'#701212':'#07111d';ctx.fillRect(0,0,1440,416)
    const level=T.MathUtils.clamp((sim.rev-lower)/(1-lower),0,1)
    for(let stripe=0;stripe<40;stripe++){
      const across=19+stripe*35,down=43-stripe*0.75
      ctx.fillStyle=stripe>=level*40?'#2f3844':stripe>32?'#ff3a39':stripe>26?'#ffcb39':'#59e099'
      ctx.fillRect(across,down,30,78-down)
    }
    for(const start of [18,986]){
      ctx.fillStyle='#0d2033';ctx.fillRect(start,93,436,306)
      line(ctx,[start,162],[start+436,162],'#607488',3)
    }
    label(ctx,`${car.type==='P'?'ENDURANCE':car.type==='R'?'RALLY':'GT'}    ${lapLabel(sim)}`,233,129,practiceStart(sim)?36:44,clockTint(sim,accent),800,true,401)
    if(sim.energy?.prototype){
      const battery=sim.energy,net=netBatteryPower(sim)
      label(ctx,clock(sim),233,201,62,clockTint(sim),700,false,402)
      label(ctx,`${Math.round(car.rpm*sim.rev)} RPM`,233,255,40,light,700,false,398)
      label(ctx,'SOC '+chargeText(battery.soc,battery),132,309,34,chargeTint(battery),800,false,187)
      label(ctx,powerText(net),336,309,35,net<0?'#53e9c7':accent,700,false,192)
      if(!energyWarnings(ctx,sim,233,363,411,33)){
        const motor=battery.frontMotor?'FRONT MGU':'REAR MGU'
        const standby=motorStandby(sim)
        if(!standby&&Number.isFinite(battery.lapUseLimit)&&Number.isFinite(battery.lapUsed)){
          const budget=lapAllowance(battery.lapUsed,battery.lapUseLimit,accent)
          label(ctx,`LAP LEFT  ${budget.amount} MJ`,233,363,33,budget.color,800,false,404)
        }else label(ctx,standby||motor,233,363,30,subtle,700,false,404)
      }
      fuelGaugeText(ctx,sim,233,393,22,408)
    }else if(car.id===40&&sim.energy?.type==='ERS'){
      label(ctx,clock(sim),233,202,65,clockTint(sim),700,false,402)
      label(ctx,`${Math.round(car.rpm*sim.rev)} RPM`,233,266,46,light,700)
      roadEnergy(ctx,sim,233,340,412,accent)
      fuelGaugeText(ctx,sim,233,393,22,408)
    }else{
      fuelGaugeText(ctx,sim,233,382,26,408)
      label(ctx,clock(sim),233,225,85,clockTint(sim),700,false,402)
      label(ctx,`${Math.round(car.rpm*sim.rev)} RPM`,233,327,58,light,700)
    }
    ctx.fillStyle=flashing?'#ff4425':accent;ctx.fillRect(467,93,184,246)
    label(ctx,indicatedGear(sim),555,236,240,'#030a11',900,true,144)
    label(ctx,speed,811,183,156,light,800,true,257)
    label(ctx,'km/h',806,277,34,subtle)
    steeringTrack(ctx,sim,815,322,309,26)
    warnings(ctx,sim,709,374,35)
    const discs=discSummary(sim)
    label(ctx,'T °C   /   B °C   /   bar',1204,discs?112:129,discs?26:37,accent,800)
    if(discs)label(ctx,discs,1204,143,25,'#8fe3ff',800,false,408)
    const controls=wheelInterventions(sim,digitalAbs(sim),digitalTc(sim))
    for(const wheel of sim.wheels){
      const east=1204+wheel.side*110,down=wheel.front?226:338
      tyreBackground(ctx,sim,wheel,controls,east-105,down-53,210,102,'#162d43')
      treadBand(ctx,sim,wheel,east,down-47)
      const color=tyreTint(sim,wheel.temperature)
      cornerReadout(ctx,sim,wheel,east,down+29)
      label(ctx,tyreTemperature(sim,wheel.temperature),east-49,down-13,40,color,700,false,88)
      label(ctx,brakeTemperature(sim,wheel.brakeTemp),east+48,down-13,38,brakeTint(sim,wheel.brakeTemp,light,wheel),700,false,91)
    }
    glint(ctx,1440,416)
  },{steering:true,tyres:true})
}

function rallyGauges(car){
  const impreza=car.id===41,quattro=car.id===42
  const accent=impreza?'#ef9437':quattro?'#f6e7bd':'#d3ee93'
  const maximum=Math.ceil(car.rpm/1000)+1
  const dials=impreza?[[325,151,'SPEED'],[720,199,'RPM'],[1115,151,'BOOST']]:quattro?
    [[196,136,'TYRE'],[544,194,'RPM'],[926,172,'SPEED'],[1253,133,'BOOST']]:
    [[183,128,'BOOST'],[526,186,'SPEED'],[914,186,'RPM'],[1257,128,'BRAKE']]
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const ink=displayContext(face),phase=ratio=>Math.PI*(0.76+1.48*ratio)
  const scales={SPEED:[240,6,'km/h'],RPM:[maximum,maximum,'× 1000 RPM'],BOOST:[100,5,'BOOST %'],TYRE:[160,4,'TYRE °C'],BRAKE:[900,6,'BRAKE °C']}
  for(const [east,radius,title] of dials){
    const [limit,steps,legend]=scales[title]
    circle(ink,east,208,radius,'#090b0c');ring(ink,east,208,radius-7,0,tau,'#414647',6)
    if(title==='RPM')ring(ink,east,208,radius-27,phase(car.rpm/(1000*maximum)),phase(1),'#c91a15',19)
    if(title==='BRAKE'){
      const brakes=brakeSystem(car),severe=brakes.fade+brakes.range*0.5
      ring(ink,east,208,radius-27,phase(brakes.fade/limit),phase(severe/limit),'#bc7b1a',19)
      ring(ink,east,208,radius-27,phase(severe/limit),phase(1),'#c91a15',19)
    }
    for(let mark=0;mark<=steps*5;mark++){
      const ratio=mark/(steps*5),angle=phase(ratio),point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      line(ink,point(radius-15),point(radius-(mark%5?22:36)),accent,mark%5?2:4)
      if(!(mark%5))label(ink,Math.round(limit*ratio),...point(radius-55),radius>170?28:21,accent)
    }
    label(ink,legend,east,205+radius*0.34,19,accent)
  }
  const map=displayTexture(1440,416),screen=map.image.getContext('2d')
  const tach=dials.find(([, ,title])=>title==='RPM')[0]
  const read={SPEED:speedKmh,RPM:sim=>car.rpm*sim.rev/1000,BOOST:sim=>100*sim.boost,
    TYRE:sim=>peakWheelTemperature(sim,'temperature')??0,BRAKE:sim=>peakWheelTemperature(sim,'brakeTemp')??0}
  const rallyDials=dials.map(([east,radius,title])=>({east,radius,title,angle:sim=>-phase(T.MathUtils.clamp(read[title](sim)/scales[title][0],0,1))}))
  let previousGear=null,previousHand,previousLock,previousStatus,previousShift,previousProgress
  return {map,rallyDials,update(sim){
    for(const dial of rallyDials)dial.needle.rotation.z=dial.angle(sim)
    const released=pedalsReleased(sim)
    const gear=indicatedGear(sim,manualGear(sim)?'D':sim.gear)
    const hand=handbrakeLevel(sim),status=analogPedalStatus(sim)
    const progress=barSteps(pedalLevel(sim,status),36)
    const shift=upshiftLight(sim)?2:!released&&changingGear(sim)?1:0
    const lock=hand?handbrakeLabel(sim):''
    if(gear===previousGear&&hand===previousHand&&lock===previousLock&&status===previousStatus&&shift===previousShift&&progress===previousProgress)return
    previousGear=gear;previousHand=hand;previousLock=lock;previousStatus=status;previousShift=shift
    previousProgress=progress
    screen.drawImage(face,0,0)
    label(screen,gear,tach,316,39,shift===2?red:shift?'#ffffff':accent,600,false,58)
    if(hand){
      label(screen,lock,tach-60,316,23,red,700,false,53)
      line(screen,[tach-78,332],[tach-78+36*hand/100,332],red,4)
    }
    if(status)label(screen,status,tach+63,316,status.length>3?17:21,pedalTint(status),700)
    if(progress)line(screen,[tach+45,332],[tach+45+progress,332],pedalTint(status),4)
    glint(screen,1440,416);map.needsUpdate=true
  }}
}

function rallyPedals(ctx,sim,notice){
  const status=digitalPedalStatus(sim)
  const rows=guidePedals(sim,status)
  if(!rows.length){
    if(notice)shiftBadge(ctx,sim,notice,226,36,180,58)
    return !!notice
  }
  const reserved=notice?106:0
  if(notice)shiftBadge(ctx,sim,notice,125,36,99,48)
  const span=(365-reserved)/rows.length
  for(const [index,{word,amount,level}] of rows.entries()){
    const across=75+reserved+(index+0.5)*span
    const measure=amount||guideReduction(word)
    const color=word==='BRK'||word==='G→B'||word==='BAS'||word==='CUT'||word==='LIM'?'#a12a19':'#182834'
    label(ctx,guidePedalLabel(word),across,measure?23:38,measure?28:35,color,800,true,span-8)
    if(measure)label(ctx,guidePedalAmount(word,level),across,51,25,'#182834',700,true,span-8)
    if(index)line(ctx,[across-span/2,12],[across-span/2,60],'#a2aaaf',2)
  }
  return true
}

function rallyNotes(){
  return digitalSurface(880,450,0.066,(ctx,sim,speed,{route,warning,turn,flag,approach,sector})=>{
    const alerts=guideAlerts(sim),advice=guideAdvice(sim,alerts),axle=guideAxle(alerts)
    ctx.fillStyle='#d5cfb7';ctx.fillRect(0,0,880,450)
    for(let down=71;down<450;down+=67)line(ctx,[5,down],[875,down],'#a2aaaf',2)
    line(ctx,[67,0],[67,450],'#cf7360',3)
    const notice=shiftCaption(sim)
    const reference=!route&&!flag&&sectorReference(sim,sector)
    const reverseHint=!route&&!flag&&reverseBrakeHint(sim,digitalPedalStatus(sim))
    if(!rallyPedals(ctx,sim,notice)){
      const title=reference?`REF L${reference}`:turn&&turnLabel(turn)||'ROAD BOOK'
      label(ctx,title,226,39,40,'#182834',700,true,350)
    }
    const station=sim.finished?sim.path.track.length:T.MathUtils.euclideanModulo(sim.progress,sim.path.track.length)
    const detail=reverseHint?'FOR R · '+reverseHint:turn&&(approach?.reset?compactGuide(route,turn,flag,approach):turnDetail(turn,approach))||`${(station/1000).toFixed(2)} km`
    const recovery=flag==='GREEN'
    const passing=flag===blueFlagLabel
    const chequered=flag===finishFlagLabel
    if(flag){ctx.fillStyle=recovery?'#8fe7a9':passing?blueFlagTint:chequered?light:'#ffce59';ctx.fillRect(457,5,414,63)}
    label(ctx,flag||detail,665,39,reverseHint?26:turn?.reference?38:45,flag?(recovery?'#124c31':passing||chequered?'#102a40':'#a12a19'):reverseHint?'#a12a19':'#293a47',700,true,382)
    if(turn){
      const next=sim.path.track.landmarks.length>1?upcoming(sim,1):null
      const grade=corner=>Number.isFinite(corner.radius)?[28,48,78,123,192].filter(bound=>Math.abs(corner.radius)>bound).length+1:''
      const note=corner=>(corner.right?'R':'L')+grade(corner)
      if(turn.target){ctx.fillStyle='#f8d35a';ctx.fillRect(102,102,291,102)}
      direction(ctx,161,163,turn.right,2.3,'#142638')
      label(ctx,note(turn),327,149,86,'#203449',700,true)
      const distance=approach?.final?approach.distance:turn.distance
      label(ctx,`${distance} m`,625,152,81,distance<130?'#bb2b18':'#1e263a',700,true,418)
      if(flag&&(approach?.repeat||approach?.reset)){
        label(ctx,detail,469,260,47,'#293a47',700,true,722)
      }else if(next){
        const gap=Math.ceil(next.station-turn.station+(next.station<turn.station?sim.path.track.length:0))
        if(next.target){ctx.fillStyle='#f8d35a';ctx.fillRect(102,219,291,86)}
        direction(ctx,163,264,next.right,1.19,'#516276')
        label(ctx,note(next),326,260,59,'#516276',700,true)
        label(ctx,`+ ${gap} m`,622,260,51,'#516276',700,true)
      }else if(flag&&approach?.final)label(ctx,approach.title,469,260,51,'#516276',700,true,645)
    }else if(route){
      label(ctx,route,455,approach?.repeat?154:195,65,warning?'#a12a19':'#213249',700,false,754)
      if(approach?.repeat)label(ctx,repeatedLine(approach),455,257,48,'#293a47',700,true,700)
    }else if(approach)label(ctx,compactGuide(route,turn,flag,approach),455,195,65,'#213249',700,false,754)
    else label(ctx,sim.path.track.title,466,195,65,'#213249',600,false,754)
    const timingNote=alerts.length&&(sector===0||sim.settings.race&&lapValid(sim)===false&&!timingStatus(sim))
    if(alerts.length)wheelAlertRows(ctx,alerts,254,309,344,132)
    else label(ctx,timingTitle(sim,'STAGE'),232,367,53,'#213249',700,true,241)
    if(axle){
      label(ctx,axle,513,330,23,'#293a47',800,true,146)
      line(ctx,[594,315],[594,344],'#a2aaaf',2)
    }
    if(advice)label(ctx,advice,axle?728:650,330,35,'#a12a19',800,true,axle?246:401)
    if(timingNote)label(ctx,timingTitle(sim),650,364,27,'#a12a19',700,true,401)
    label(ctx,clock(sim),alerts.length?650:581,timingNote?410:advice?394:363,timingNote?61:alerts.length?77:95,clockTint(sim,'#11263e','#a12a19','#875511'),700,true,406)
    for(let down=19;down<450;down+=34){
      circle(ctx,29,down,9,'#0c1522');line(ctx,[3,down],[27,down],'#5a636c',6)
    }
  },{practiceGuide:true})
}

function dualDials(car){
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const ctx=displayContext(plate),speedRange=Math.ceil(car.limit/40)*40,rpmRange=Math.ceil(car.rpm/1000)+1
  const white=[38,39,57].includes(car.id),tint=white?'#191c1e':'#ececec'
  const face=white?'#f3f1dd':'#101317',accent=[41,44,57].includes(car.id)?'#ff8b23':'#ff303e'
  ctx.fillStyle='#06090b';ctx.fillRect(0,0,1440,416)
  for(const [east,limit,increment,legend] of [[372,rpmRange,1,'× 1000 RPM'],[1068,speedRange,40,'km/h']]){
    circle(ctx,east,208,198,face);ring(ctx,east,208,195,0,tau,'#878d94',5)
    ring(ctx,east,208,188,0,tau,'#34373d',6)
    if(east<720)ring(ctx,east,208,170,Math.PI*(0.74+car.rpm*1.52/1000/limit),Math.PI*2.26,'#db473f',23)
    for(let tick=0;tick<=limit/increment*10;tick++){
      const angle=Math.PI*(0.74+1.52*tick*increment/(10*limit)),major=tick%10===0
      const spot=radius=>[east+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
      line(ctx,spot(182),spot(major?151:tick%5===0?164:174),tint,major?5:2)
      if(major)label(ctx,tick*increment/10,...spot(125),28,tint,700,true)
    }
    label(ctx,legend,east,281,24,tint,600)
  }
  ctx.fillStyle='#101b28';ctx.fillRect(570,52,300,313)
  label(ctx,'km/h',720,248,28,subtle)
  return digitalSurface(1440,416,0.032,(screen,sim,speed)=>{
    screen.drawImage(plate,0,0)
    if(car.id!==59){
      needle(screen,372,208,Math.PI*(0.74+1.52*car.rpm*sim.rev/1000/rpmRange),169,accent)
      needle(screen,1068,208,Math.PI*(0.74+1.52*Math.min(1,speedKmh(sim)/speedRange)),169,accent)
    }
    label(screen,speed,720,181,123,light,700)
    screen.fillStyle=upshiftLight(sim,0.945)?red:'#344452';screen.fillRect(586,279,70,70)
    label(screen,indicatedGear(sim,car.id===59?'D':sim.gear),620,316,59,light,700,false,60)
    label(screen,clock(sim),763,316,48,clockTint(sim),600,false,187)
    if(!warnings(screen,sim,720,87,28,true))label(screen,car.brand.toUpperCase(),720,90,31,light,600)
    glint(screen,1440,416)
  })
}

function huayraPanel(car){
  const bronze='#f3c285',ink='#1e232c'
  const plate=roadDialPlate([
    {name:'tach',start:.71,range:8000,value:sim=>sim.rev*car.rpm},
    {name:'speed',start:.71,range:400,value:speedKmh},
    {name:'boost',start:.77,range:100,value:sim=>100*sim.boost,small:true},
    {name:'g',start:.77,range:2,value:sim=>Math.hypot(sim.lateral,sim.accel)/9.81,small:true}
  ],(ctx,dial,sweep)=>{
    const tach=dial.name==='tach'
    const enamel=ctx.createLinearGradient(0,-208,0,208)
    enamel.addColorStop(0,'#99989c');enamel.addColorStop(.39,'#ecebe7');enamel.addColorStop(.57,'#cccac5');enamel.addColorStop(1,'#a6a19c')
    circle(ctx,0,0,208,enamel)
    ring(ctx,0,0,197,0,tau,'#393639',3)
    for(let radius=50;radius<185;radius+=4)ring(ctx,0,0,radius,0,tau,'#30303c22',1)
    if(dial.small){
      for(let tick=0;tick<=20;tick++){
        const value=tick*dial.range/20,a=sweep(value),major=tick%5===0
        const point=r=>[Math.cos(a)*r,Math.sin(a)*r]
        line(ctx,point(187),point(major?147:169),ink,major?8:4)
        if(major)label(ctx,value,...point(112),42,ink,750,false,91)
      }
      label(ctx,dial.name==='boost'?'BOOST %':'G',0,106,38,ink,700,true,154)
      return
    }
    if(tach)ring(ctx,0,0,172,sweep(car.rpm),sweep(dial.range),red,19)
    for(let tick=0;tick<=80;tick++){
      const value=tick*dial.range/80,angle=sweep(value),major=tick%10===0
      const point=r=>[Math.cos(angle)*r,Math.sin(angle)*r]
      line(ctx,point(189),point(major?151:tick%5===0?164:175),ink,major?5:2)
      if(major)label(ctx,tach?value/1000:value,...point(121),34,ink,700,true)
    }
    label(ctx,tach?'× 1000 RPM':'km/h',0,73,22,ink,700,true)
    ring(ctx,0,0,44,0,tau,'#3a3636',2)
  })
  const display=digitalSurface(280,296,.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#060d13';ctx.fillRect(0,0,280,296)
    label(ctx,'HUAYRA  BC',140,29,27,bronze,700,true)
    line(ctx,[20,49],[260,49],'#69543d',2)
    label(ctx,speed,140,104,103,light,700,true,245)
    label(ctx,'km/h',140,166,24,subtle)
    label(ctx,indicatedGear(sim),47,211,66,upshiftLight(sim,.945)?red:bronze,700,false,70)
    label(ctx,clock(sim),175,211,42,clockTint(sim),650,false,182)
    warnings(ctx,sim,140,264,28)
  })
  return {...plate,...display}
}

// The four small displays share one texture and one material. Only changed
// numerals get repainted, including assisted braking and reverse transitions.
function chironControls(car){
  const cells=Array.from({length:4},()=>({title:null,value:null}))
  return digitalSurface(512,128,.04,(ctx,sim,speed,guide,values)=>{
    for(let index=0;index<cells.length;index++){
      const cell=cells[index],title=values[2*index],value=values[2*index+1]
      if(cell.title===title&&cell.value===value)continue
      cell.title=title;cell.value=value
      const mid=64+128*index
      ctx.fillStyle='#080c12';ctx.fillRect(mid-64,0,128,128)
      ring(ctx,mid,64,60,0,tau,'#445565',2)
      label(ctx,title,mid,36,26,'#92cff7',700,false,92)
      label(ctx,value,mid,82,41,light,700,false,101)
    }
  },{readings:sim=>{
    const g=Math.hypot(sim.lateral,sim.accel)/9.81
    return ['RPM',Number.isFinite(sim.rev)?Math.round(sim.rev*car.rpm):'–','G',Number.isFinite(g)?g.toFixed(2):'–',
      driveLabel(sim),percentText(driveRequest(sim)),brakeLabel(sim),percentText(brakeRequest(sim))]
  }})
}

function chironPanel(car){
  const blue='#65c6ff'
  const plate=roadDialPlate([{name:'speed',start:.727,range:500,value:speedKmh}],(ctx,dial,sweep)=>{
    const enamel=ctx.createRadialGradient(-7,-25,10,0,0,208)
    enamel.addColorStop(0,'#1b2633');enamel.addColorStop(.63,'#0a1017');enamel.addColorStop(.97,'#232a30');enamel.addColorStop(1,'#0a1014')
    circle(ctx,0,0,208,enamel)
    for(let r=85;r<=154;r+=3)ring(ctx,0,0,r,0,tau,'#62748333',.8)
    ring(ctx,0,0,196,0,tau,'#aab2ba',4)
    ring(ctx,0,0,190,sweep(0),sweep(500),'#3a556a',2)
    for(let speed=0;speed<=500;speed+=5){
      const angle=sweep(speed),major=speed%50===0
      const point=r=>[r*Math.cos(angle),r*Math.sin(angle)]
      line(ctx,point(189),point(major?157:speed%10?181:173),major?light:'#bccdd7',major?5:2)
      if(major)label(ctx,speed,...point(132),30,light,700)
    }
    label(ctx,'km/h',0,-68,25,subtle)
    label(ctx,'CHIRON',0,147,21,light,700,true)
    ctx.fillStyle='#333e48';ctx.fillRect(-67,47,134,80)
    ctx.fillStyle='#070b0f';ctx.fillRect(-64,50,128,74)
  })
  const display=digitalSurface(784,328,.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#030609';ctx.fillRect(0,0,784,328)
    for(const x of [164,488]){
      circle(ctx,x,164,155,'#0d151e')
      ring(ctx,x,164,148,0,tau,'#384353',4)
      ring(ctx,x,164,140,Math.PI*.765,Math.PI*2.235,'#7d92a8',2)
    }
    const revs=sim.rev*car.rpm,gear=indicatedGear(sim)
    ring(ctx,164,164,123,Math.PI*.765,Math.PI*(.765+1.47*T.MathUtils.clamp(revs/8000,0,1)),sim.rev>.946?red:blue,14)
    for(let tick=0;tick<=8;tick++){
      const angle=Math.PI*(.765+1.47*tick/8)
      label(ctx,tick,164+Math.cos(angle)*100,164+Math.sin(angle)*100,23,tick*1000>=car.rpm?red:light)
    }
    label(ctx,'× 1000',164,113,24,subtle)
    label(ctx,gear,164,180,94,upshiftLight(sim,.946)?red:light,700,false,122)
    label(ctx,Math.round(revs)+' RPM',164,265,22,subtle,600,false,146)
    label(ctx,timingTitle(sim),488,86,24,subtle,700,false,174)
    label(ctx,lapMarker(sim),488,125,39,clockTint(sim,blue),600,false,175)
    label(ctx,clock(sim),488,179,53,clockTint(sim),650,false,234)
    warnings(ctx,sim,488,234,23)
    label(ctx,speed,716,39,61,light,700,false,120)
  })
  return {...plate,...display}
}

function hyperCluster(car,slim){
  const valkyrie=car.id===23,senna=car.id===25,accent=valkyrie?'#beef59':senna?'#ff9e31':'#5ee9d7'
  const width=valkyrie?850:1200,height=slim?174:valkyrie?480:460
  return digitalSurface(width,height,0.032,(ctx,sim,speed)=>{
    const gear=indicatedGear(sim),rpm=Math.round(sim.rev*car.rpm)
    const shift=upshiftLight(sim),tone=shift?red:accent
    const shade=ctx.createLinearGradient(0,0,0,height)
    shade.addColorStop(0,shift?'#520c14':'#152332');shade.addColorStop(1,'#020508')
    ctx.fillStyle=shade;ctx.fillRect(0,0,width,height)
    if(slim){
      label(ctx,gear,79,92,136,tone,800,true,118)
      label(ctx,speed,283,87,110,light,700,true,182);label(ctx,'km/h',450,111,40,subtle)
      for(let step=0;step<30;step++){
        ctx.fillStyle=step>=sim.rev*30?'#303740':step>26?red:accent
        ctx.fillRect(526+step*21,54-step*0.83,17,34+step*0.83)
      }
      if(!driveLamps(ctx,sim,669,127,26))label(ctx,`${rpm} RPM`,669,127,38,sim.rev>=0.98?red:light,700,true)
      label(ctx,clock(sim),1032,127,42,clockTint(sim),700)
    }else if(valkyrie){
      ctx.fillStyle=tone;ctx.fillRect(17,19,816,54)
      label(ctx,'TRACK',117,48,40,'#0a1214',800,true)
      label(ctx,`${rpm} RPM`,674,48,42,'#0a1214',700)
      line(ctx,[310,92],[310,372],'#53636e',3)
      label(ctx,gear,166,233,286,tone,800,true)
      label(ctx,speed,571,171,170,light,700,true);label(ctx,'km/h',562,261,37,subtle)
      if(!reverseEnergy(ctx,sim,168,412,284,31))label(ctx,lapLabel(sim),168,412,51,clockTint(sim),700,false,284)
      label(ctx,clock(sim),562,409,64,clockTint(sim),700)
      warnings(ctx,sim,562,324,39)
    }else if(senna){
      for(let step=0;step<43;step++){
        const east=53+step*26,down=52+Math.abs(21-step)**2*0.13
        line(ctx,[east,down+45],[east+6,down],step>=43*sim.rev?'#46525d':step>38?red:accent,20)
      }
      if(!driveLamps(ctx,sim,223,195,32))label(ctx,'SENNA',223,195,43,accent,800,true)
      label(ctx,clock(sim),227,271,65,clockTint(sim),600)
      label(ctx,lapLabel(sim),227,343,38,clockTint(sim,subtle),600,false,295)
      label(ctx,gear,591,240,213,tone,800,true)
      label(ctx,speed,928,235,138,light,700,true);label(ctx,'km/h',934,325,41,subtle)
      label(ctx,`${rpm} RPM`,591,388,40,light,600)
    }else{
      for(let row=0;row<9;row++){
        const base=142+row*33
        line(ctx,[41,base],[1159,base],row%2?'#14202d':'#1f3242',2)
      }
      for(let step=0;step<55;step++){
        const east=34+step*20.7,down=81-step*0.96
        ctx.fillStyle=step>=55*sim.rev?'#364451':step>49?red:step>44?'#f2d447':accent
        ctx.fillRect(east,down,16,115-down)
        if(step%5===0)label(ctx,step/5,east+7,143,27,subtle)
      }
      label(ctx,'AMG  ONE',203,211,46,accent,800,true)
      label(ctx,`${rpm} RPM`,202,286,45,light,700)
      warnings(ctx,sim,201,374,33)
      ctx.fillStyle=shift?red:'#b1eee8';ctx.fillRect(406,175,195,256)
      label(ctx,gear,504,317,228,'#071516',800,true)
      label(ctx,speed,800,268,146,light,700,true);label(ctx,'km/h',795,377,43,subtle)
      const battery=Number.isFinite(sim.energy?.soc)?sim.energy:null
      const status=energyLimit(sim)
      label(ctx,status||(battery?'HYBRID':'LAP'),1062,231,35,status?'#ffbe41':subtle,600,false,239)
      label(ctx,battery?chargeText(battery.soc,battery):lapMarker(sim),1062,298,52,battery?chargeTint(battery,accent):clockTint(sim,accent),700,false,224)
      label(ctx,sim.settings.wet?'WET':'DRY',1062,378,32,subtle)
    }
    glint(ctx,width,height)
  })
}

function hyperConsole(car){
  const portrait=car.id===25||car.id===26||car.id===35,width=portrait?544:1024,height=portrait?800:530
  const accent=car.id===26?'#e3f18d':car.id===35?'#ffca45':portrait?'#ffa33b':car.id===23?'#baf45a':'#63eed7'
  const route=routeDisplay(portrait?272:268,portrait?261:283,405,portrait?260:280)
  return digitalSurface(width,height,0.084,(ctx,sim)=>{
    ctx.fillStyle='#060d14';ctx.fillRect(0,0,width,height)
    ctx.fillStyle='#1a2734';ctx.fillRect(0,0,width,74)
    label(ctx,portrait?'TRACK':car.id===60?'GT3 TOURING':car.name.toUpperCase(),portrait?119:car.type==='U'||car.id===46?236:186,39,37,accent,800,true)
    label(ctx,lapLabel(sim),width-113,39,34,clockTint(sim),600,false,193)
    route(ctx,sim,accent)
    const across=portrait?272:770,base=portrait?469:144
    const hybrid=sim.energy?.type==='ERS',tight=hybrid&&portrait
    label(ctx,clock(sim),across,base,83,clockTint(sim),700,false,430)
    for(const [index,text,value,color] of [[0,driveLabel(sim),driveRequest(sim),accent],[1,brakeLabel(sim),brakeRequest(sim),red]]){
      const level=base+(tight?78:94)+index*(tight?48:64)
      label(ctx,text,across-163,level,35,light)
      ctx.fillStyle='#364251';ctx.fillRect(across-91,level-13,302,27)
      if(index)brakeFill(ctx,sim,across-91,level-13,302*value,27)
      else{ctx.fillStyle=color;ctx.fillRect(across-91,level-13,302*value,27)}
    }
    steeringTrack(ctx,sim,across,base+(tight?165:201),416,tight?25:29)
    warnings(ctx,sim,across,base+(tight?216:253),38)
    if(hybrid)roadEnergy(ctx,sim,across,portrait?750:478,411,accent)
    else if(!portrait)label(ctx,sim.settings.wet?'WET':'DRY',across,474,36,subtle)
    glint(ctx,width,height)
  },{steering:true})
}

function reverseEnergy(ctx,sim,east,down,width,size){
  const battery=sim.energy
  if(!battery?.road?.electricReverse||sim.finished)return false
  const requested=reverseRequested(sim)
  const hint=!requested&&reverseBrakeHint(sim,digitalPedalStatus(sim))
  if(hint){
    label(ctx,'FOR R',east,down-size*0.65,size,'#ffbe41',800,false,width)
    label(ctx,hint,east,down+size*0.65,size*0.8,light,700,false,width)
    return true
  }
  if(!requested&&!sim.reversing&&!(sim.reverseCoast&&sim.speed<0))return false
  if(!requested){
    const rolling=sim.speed<0,brake=brakeRequest(sim)
    const caption=brake>0?`${brakeLabel(sim)} ${percentText(brake)}`:rolling?'BWD':'R · OFF'
    label(ctx,caption,east,down-size*0.65,size,brake>0?red:rolling?'#ffbe41':subtle,800,false,width)
    label(ctx,chargeText(battery.soc,battery),east,down+size*0.65,size,light,700,false,width)
    return true
  }
  const status=deploymentLimit(sim)
  const speedLimit=reverseSpeedLimit(sim)
  const color=!Number.isFinite(battery.soc)?subtle:battery.soc<=0?red:status||speedLimit?'#ffbe41':'#60e9b1'
  const charge=chargeText(battery.soc,battery)
  const pending=sim.reversing?'':`R… ${reversePercent(sim)}%`
  const motor=battery.road.electricReverse==='rear'?'REAR EV':'FRONT EV'
  const caption=speedLimit==='RMAX'?'R · MAX':speedLimit?'R · SPEED LIM':pending||motor
  const detail=status&&speedLimit?speedLimit:pending||powerText(netBatteryPower(sim))
  label(ctx,status||caption,east,down-size*0.65,size,color,800,false,width)
  label(ctx,sim.reversing||status?`${charge}  ·  ${detail}`:charge,east,down+size*0.65,size,light,700,false,width)
  return true
}

function revueltoPanel(car,mode){
  if(mode==='console')return hyperConsole(car)
  if(mode==='passenger')return digitalSurface(960,224,0.065,(ctx,sim,speed,guide,values)=>{
    ctx.fillStyle='#090e13';ctx.fillRect(0,0,960,224)
    label(ctx,speed,148,93,122,light,800,true);label(ctx,'km/h',146,182,36,subtle)
    const pending=reverseRequested(sim)&&!sim.reversing
    label(ctx,values?.[1]??indicatedGear(sim),379,93,122,'#ffca45',800,true)
    label(ctx,pending?`R… ${reversePercent(sim)}%`:'GEAR',379,182,31,pending?'#ffca45':subtle,700,false,167)
    for(const [index,title,value,color] of [[0,driveLabel(sim),driveRequest(sim),'#60e9b1'],[1,brakeLabel(sim),brakeRequest(sim),red]]){
      const down=73+index*81
      if(index&&sim.reversing&&reverseEnergy(ctx,sim,720,down+5,399,29))continue
      label(ctx,title,560,down,37,light)
      ctx.fillStyle='#34393d';ctx.fillRect(627,down-16,290,32)
      if(index)brakeFill(ctx,sim,627,down-16,290*value,32)
      else{ctx.fillStyle=color;ctx.fillRect(627,down-16,290*value,32)}
    }
  },{readings:(sim,speed)=>sim.reversing?null:[speed,indicatedGear(sim),reverseRequested(sim)?reversePercent(sim):null,
    driveLabel(sim),driveRequest(sim),brakeLabel(sim),brakeRequest(sim),brakeBlend(sim)]})
  return digitalSurface(1200,440,0.032,(ctx,sim,speed)=>{
    const rpm=car.rpm*sim.rev,accent=rpm>car.rpm*0.94?red:'#ffca45'
    ctx.fillStyle='#060b11';ctx.fillRect(0,0,1200,440)
    for(const side of [-1,1]){
      for(let index=0;index<5;index++){
        const east=600+side*(145+index*25)
        line(ctx,[east,36],[east+side*123,220],'#282d32',7)
        line(ctx,[east+side*123,220],[east,404],'#282d32',7)
      }
      line(ctx,[600+side*141,34],[600+side*266,220],accent,6)
      line(ctx,[600+side*266,220],[600+side*141,406],accent,6)
    }
    for(let step=0;step<=50;step++){
      const angle=Math.PI*(0.81+1.38*step/50)
      const point=radius=>[600+radius*Math.cos(angle),229+radius*Math.sin(angle)]
      const tint=step*200>car.rpm?red:step*200<=rpm?accent:'#4d5158'
      line(ctx,point(206),point(183),tint,13)
      if(step%5===0)label(ctx,step/5,...point(154),31,light)
    }
    label(ctx,indicatedGear(sim),600,207,151,upshiftLight(sim,0.94)?red:'#ffca45',800,true)
    if(!reverseEnergy(ctx,sim,600,336,217,30)){
      label(ctx,Math.round(rpm),600,314,53,light,700,true)
      label(ctx,'RPM',600,367,29,subtle)
    }
    label(ctx,speed,167,202,127,light,800,true);label(ctx,'km/h',167,300,34,subtle)
    label(ctx,lapLabel(sim),1030,118,39,clockTint(sim,subtle),600,false,270)
    label(ctx,clock(sim),1030,204,63,clockTint(sim),700,false,306)
    warnings(ctx,sim,1030,305,37)
    glint(ctx,1200,440)
  })
}

function fitPanel(car){
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const ctx=displayContext(face),phase=value=>Math.PI*(0.75+1.5*value)
  ctx.fillStyle='#101318';ctx.fillRect(0,0,1440,416)
  for(const [east,radius,limit,step,title] of [[339,150,8,1,'× 1000 RPM'],[720,200,220,20,'km/h']]){
    circle(ctx,east,208,radius,'#05090f')
    ring(ctx,east,208,radius-8,0,tau,'#869198',8)
    ring(ctx,east,208,radius-17,0,tau,'#59bdff',5)
    if(east===339)ring(ctx,east,208,radius-28,phase(car.rpm/8000),phase(1),'#e84541',18)
    for(let tick=0;tick<=5*limit/step;tick++){
      const angle=phase(tick*step/(5*limit)),point=length=>[east+Math.cos(angle)*length,208+Math.sin(angle)*length]
      line(ctx,point(radius-23),point(radius-(tick%5?31:42)),light,tick%5?2:4)
      if(!(tick%5))label(ctx,tick*step/5,...point(radius-62),east===339?24:27,light)
    }
    label(ctx,title,east,278,18,subtle)
  }
  circle(ctx,1100,208,147,'#111b25');ring(ctx,1100,208,145,0,tau,'#84939f',6)
  return digitalSurface(1440,416,0.033,(screen,sim,speed)=>{
    screen.drawImage(face,0,0)
    label(screen,indicatedGear(sim,'D'),1100,130,54,'#a5fbd3')
    label(screen,speed+' km/h',1100,207,41,light)
    label(screen,clock(sim),1100,269,32,clockTint(sim,subtle))
    driveLamps(screen,sim,1100,306,21)
    glint(screen,1440,416)
  })
}

function wheelDisplay(monitor){
  const rows=[]
  function readings(sim){
    const damage=sim.settings.damage!==false
    const values=[wheelInterventions(sim,digitalAbs(sim),digitalTc(sim))]
    rows.length=sim.wheels.length
    for(let i=0;i<rows.length;i++){
      const row=rows[i]??={},wheel=sim.wheels[i],brake=wheel.brakeTemp
      row.index=wheelCorner(wheel)
      row.state=pressureState(wheel,damage)
      row.pressure=pressureBar(wheel)
      row.temperature=tyreTemperature(sim,wheel.temperature)
      row.tint=tyreTint(sim,wheel.temperature)
      row.water=waterLevel(sim,wheel)
      row.heat=brakeHeatLevel(sim,brake,wheel)
      values.push(row.index,wheel.side,row.state,row.pressure,row.temperature,row.tint,row.water,row.heat)
      if(monitor){
        row.rim=damage?cornerDamageLevel(wheel.rimDamage):0
        row.arm=damage?cornerDamageLevel(wheel.suspensionDamage):0
        row.hydro=row.water?hydroText(wheel):''
        row.flat=flatSpotLevel(sim,wheel)
        values.push(row.rim,row.arm,row.hydro,row.flat)
      }
      if(!monitor||row.heat){
        const normal=monitor?light:!Number.isFinite(brake)?subtle:brake<90?'#76beff':'#82e7b4'
        row.brake=brakeTemperature(sim,brake)
        row.brakeColor=brakeTint(sim,brake,normal,wheel)
        values.push(row.brake,row.brakeColor)
      }
    }
    return values
  }
  return {rows,readings}
}

function avantPanel(car,mode){
  if(mode==='console')return hyperConsole(car)
  if(mode==='lower')return avantTyres()
  return avantCluster(car)
}

function avantTyres(){
  const {rows,readings}=wheelDisplay(false)
  return digitalSurface(864,396,0.15,(ctx,sim,speed,guide,[controls])=>{
    ctx.fillStyle='#101318';ctx.fillRect(0,0,864,396)
    line(ctx,[432,24],[432,372],'#57616c',3)
    for(const side of [-1,1]){
      const center=432+side*216
      label(ctx,side<0?'TYRES   °C   /   bar':'BRAKES   °C',center,56,36,subtle,700)
      for(let i=0;i<rows.length;i++){
        const wheel=sim.wheels[i],row=rows[i],index=row.index
        const across=center+(index%2?98:-98),down=index<2?163:298
        const tint=side<0?row.tint:row.brakeColor
        const warning=side<0?pressureWord(row.state):row.heat?'FADE':''
        const alertTint=side<0?pressureTint(sim,wheel,subtle):tint
        tyreBackground(ctx,sim,wheel,controls,across-89,down-58,178,116,'#202834')
        label(ctx,wheelCodes[index],across-(side<0?48:0),down-26,26,warning?alertTint:subtle)
        if(side<0)tyrePressure(ctx,sim,wheel,across+29,down-26,32,light,row.pressure)
        if(warning)label(ctx,warning,across-47,down+20,24,alertTint,800,false,72)
        label(ctx,side<0?row.temperature:row.brake,across+(warning?37:0),down+20,warning?39:52,tint,700,false,warning?92:163)
      }
    }
    glint(ctx,864,396)
  },{tyres:true,readings})
}

function avantCluster(car){
  const route=routeDisplay(214,206,263,189)
  return digitalSurface(1200,440,0.033,(ctx,sim,speed)=>{
    const back=ctx.createLinearGradient(0,0,0,440)
    back.addColorStop(0,'#2b333a');back.addColorStop(0.45,'#05060a');back.addColorStop(1,'#171b21')
    ctx.fillStyle=back;ctx.fillRect(0,0,1200,440)
    const phase=fraction=>Math.PI*(0.78+fraction*1.44)
    const scale=car.rpm/8000
    ring(ctx,600,220,182,phase(0),phase(1),'#454e58',49)
    ring(ctx,600,220,182,phase(scale),phase(1),'#ad1922',49)
    ring(ctx,600,220,182,phase(0),phase(scale*sim.rev),sim.rev>0.96?red:'#e4e6eb',11)
    for(let step=0;step<=40;step++){
      const angle=phase(step/40),point=radius=>[600+Math.cos(angle)*radius,220+Math.sin(angle)*radius]
      line(ctx,point(204),point(step%5?196:188),light,step%5?1.4:3)
      if(!(step%5))label(ctx,step/5,...point(139),29,light)
    }
    needle(ctx,600,220,phase(sim.rev*scale),200,red)
    circle(ctx,600,220,106,'#0a0e13')
    label(ctx,indicatedGear(sim),600,203,120,light,700)
    label(ctx,'× 1000 RPM',600,276,23,subtle)
    label(ctx,speed,600,358,71,light)
    label(ctx,'km/h',600,409,24,subtle)
    route(ctx,sim,red)
    label(ctx,'RS 6',214,371,36,light,800,true)
    label(ctx,lapLabel(sim),993,114,36,clockTint(sim,subtle),600,false,235)
    label(ctx,clock(sim),993,195,68,clockTint(sim))
    warnings(ctx,sim,993,303,28)
    glint(ctx,1200,440)
  })
}

function mView(car,mode){
  if(mode==='console'){
    const route=routeDisplay(336,249,540,308)
    return digitalSurface(1280,480,0.076,(ctx,sim,speed,guide,values)=>{
      const background=ctx.createLinearGradient(0,0,1200,250)
      background.addColorStop(0,'#092342');background.addColorStop(0.55,'#121826');background.addColorStop(1,'#170f19')
      ctx.fillStyle=background;ctx.fillRect(0,0,1280,480)
      route(ctx,sim,'#64cdff')
      line(ctx,[650,57],[650,424],'#55616b',2)
      label(ctx,'M3  COMPETITION',968,75,38,light,700,true)
      const [time,tint,drive,brake,gasText,brakeText]=values
      label(ctx,time,965,166,85,tint,700)
      for(const side of [-1,1]){
        const across=960+side*144,actual=side<0?drive:brake,color=side<0?'#23adfd':'#ff4234'
        label(ctx,side<0?gasText:brakeText,across,266,33,subtle)
        label(ctx,percentText(actual),across,326,54,color,600,false,222)
        ctx.fillStyle='#273544';ctx.fillRect(across-111,379,222,16)
        ctx.fillStyle=color;ctx.fillRect(across-111,379,222*actual,16)
      }
      glint(ctx,1280,480)
    },{readings:sim=>[clock(sim),clockTint(sim),driveRequest(sim),brakeRequest(sim),driveLabel(sim),brakeLabel(sim,'BRAKE'),sim.path,sim.index]})
  }
  return digitalSurface(1200,440,0.032,(ctx,sim,speed)=>{
    const rpm=sim.rev*car.rpm
    ctx.fillStyle='#050811';ctx.fillRect(0,0,1200,440)
    for(const side of [-1,1]){
      const ramp=ctx.createLinearGradient(0,331,0,45)
      ramp.addColorStop(0,'#004781');ramp.addColorStop(0.7,'#55ccff');ramp.addColorStop(1,'#e6f6ff')
      for(let step=0;step<40;step++){
        const proportion=step/40,across=600+side*(225+156*proportion),down=374-314*proportion
        const hot=step*200>=car.rpm
        ctx.fillStyle=rpm>step*200?(hot?red:ramp):hot?'#94232c':'#25384b'
        ctx.fillRect(across-39,down-7,78,6)
        if(!(step%5))label(ctx,step/5,across+side*78,down,32,light)
      }
      label(ctx,'8',600+side*458,59,34,red)
      for(let lamp=0;lamp<8;lamp++){
        const active=rpm>car.rpm*(0.8+lamp*0.025)
        ctx.fillStyle=active?(lamp>5?red:lamp>3?'#ffcf31':'#32c672'):'#243443'
        ctx.fillRect(586+side*(226-29*lamp),40,26,15)
      }
    }
    label(ctx,indicatedGear(sim),600,137,115,upshiftLight(sim,0.97)?red:light,700)
    label(ctx,speed,600,260,125,light,700)
    label(ctx,'km/h',600,337,32,subtle)
    warnings(ctx,sim,600,399,25)
    glint(ctx,1200,440)
  })
}

function cooperPanel(car){
  const route=routeDisplay(384,393,306,192)
  return digitalSurface(768,768,0.04,(ctx,sim,speed)=>{
    const glow=ctx.createRadialGradient(384,320,40,384,384,393)
    glow.addColorStop(0,'#124449');glow.addColorStop(0.83,'#08202a');glow.addColorStop(1,'#030a13')
    circle(ctx,384,384,384,glow)
    const rpm=sim.rev*car.rpm,tint=upshiftLight(sim,0.94)?red:'#9bffd0'
    ring(ctx,384,384,359,Math.PI*0.82,Math.PI*2.18,'#244653',13)
    ring(ctx,384,384,359,Math.PI*0.82,Math.PI*(0.82+1.36*sim.rev),tint,13)
    for(let step=0;step<=60;step++){
      const angle=Math.PI*(0.82+1.36*step/60),point=radius=>[384+radius*Math.cos(angle),384+radius*Math.sin(angle)]
      line(ctx,point(340),point(step%5?333:322),'#b5e7ea',step%5?2:4)
    }
    label(ctx,speed,369,165,124,light,700,false,212);label(ctx,'km/h',518,183,29,tint,700,false,72)
    label(ctx,'COOPER S',384,252,30,tint,700,true)
    route(ctx,sim,'#ffa744')
    label(ctx,indicatedGear(sim,'D'+sim.gear),147,362,52,upshiftLight(sim,0.94)?red:light,700,false,128)
    label(ctx,'GEAR',147,410,23,subtle)
    label(ctx,Math.round(rpm),621,362,43,light,700)
    label(ctx,'RPM',621,410,23,subtle)
    label(ctx,lapLabel(sim),384,543,31,clockTint(sim,tint),600,false,245)
    label(ctx,clock(sim),384,596,58,clockTint(sim),700)
    warnings(ctx,sim,384,672,28)
  },{transparent:true})
}

function sportDials(car){
  const supra=car.id===37
  const plate=document.createElement('canvas');plate.width=1200;plate.height=440
  const ctx=displayContext(plate)
  const dials=supra?[[600,8000,8,'× 1000']]:[[259,8000,8,'× 1000'],[941,300,10,'km/h']]
  const angle=ratio=>Math.PI*(0.71+1.58*ratio)
  function paintFace(){
    ctx.fillStyle=supra?'#101216':'#0c101b';ctx.fillRect(0,0,1200,440)
    if(!supra)for(let row=0;row<9;row++)for(let column=0;column<22;column++){
      const east=column*58+(row%2)*29,down=row*50
      const point=step=>[east+30*Math.sin(step*Math.PI/3),down+30*Math.cos(step*Math.PI/3)]
      for(let edge=0;edge<3;edge++)line(ctx,point(edge),point(edge+1),'#232738',3)
    }
    for(const [east,limit,steps,title] of dials){
      const point=(phase,size)=>[east+size*Math.cos(phase),221+size*Math.sin(phase)]
      circle(ctx,east,221,213,'#0e131b')
      ring(ctx,east,221,192,angle(0),angle(1),'#495566',19)
      if(limit===8000)ring(ctx,east,221,208,angle(car.rpm/8000),angle(1),red,7)
      for(let tick=0;tick<=steps*5;tick++){
        const phase=angle(tick/(steps*5))
        line(ctx,point(phase,179),point(phase,tick%5?172:156),light,tick%5?2:4)
        if(tick%5===0)label(ctx,limit===8000?tick/5:tick*6,...point(phase,133),31,light)
      }
      label(ctx,title,east,316,28,subtle)
    }
  }
  paintFace()
  return digitalSurface(1200,440,0.032,(ctx,sim,speed)=>{
    const rpm=sim.rev*car.rpm,gear=indicatedGear(sim)
    ctx.drawImage(plate,0,0)
    for(const [east,limit] of dials){
      const reading=limit===8000?rpm:speedKmh(sim)
      const phase=angle(Math.min(1,reading/limit))
      const point=size=>[east+size*Math.cos(phase),221+size*Math.sin(phase)]
      ring(ctx,east,221,192,angle(0),phase,supra?'#e8f0fa':'#fe3534',19)
      line(ctx,point(92),point(182),supra?red:'#ffe1d9',7)
      label(ctx,limit===8000?gear:speed,east,211,limit===8000?122:94,light,700,true)
    }
    if(supra){
      label(ctx,speed,205,191,150,light,700,true);label(ctx,'km/h',205,306,35,subtle)
      const drying=dryingDiscs(sim),discs=discSummary(sim)
      if(drying)label(ctx,'DISC DRYING',990,discs?354:368,32,'#8fe3ff',700,false,286)
      if(discs)label(ctx,discs,990,drying?394:368,24,'#8fe3ff',700,false,286)
    }else label(ctx,'GTI',600,104,72,red,800,true)
    const east=supra?990:600
    label(ctx,lapLabel(sim),east,supra?114:179,40,clockTint(sim,subtle),600,false,284)
    label(ctx,clock(sim),east,supra?196:250,68,clockTint(sim),700,false,320)
    warnings(ctx,sim,east,supra?295:340,36)
    glint(ctx,1200,440)
  })
}

function sportsManualPanel(car){
  const civic=car.id===55,accent=civic?'#ff4836':'#6acdfa'
  return digitalSurface(1200,440,0.028,(ctx,sim,speed)=>{
    const rpm=Math.round(sim.rev*car.rpm),gear=indicatedGear(sim)
    const background=ctx.createLinearGradient(0,0,0,440)
    background.addColorStop(0,civic?'#290f14':'#172536');background.addColorStop(1,'#050810')
    ctx.fillStyle=background;ctx.fillRect(0,0,1200,440)
    if(civic){
      for(let tick=0;tick<=80;tick++){
        const east=97+tick*12.55,up=58+Math.max(0,17-tick)*4.7
        line(ctx,[east,up],[east-9,up+52],tick*100<=rpm?tick>=70?red:'#fff2d7':tick>=70?'#9a2c26':'#423e45',9)
        if(tick%10===0)label(ctx,tick/10,east+1,up-24,34,tick>=70?red:light,700,true)
      }
      label(ctx,'TYPE R',200,265,62,accent,800,true)
      label(ctx,rpm+' rpm',201,340,40,subtle)
      label(ctx,gear,417,240,166,upshiftLight(sim,0.94)?accent:light,800,true,127)
      label(ctx,speed,655,240,172,light,700,true,261);label(ctx,'km/h',656,342,37,subtle)
      label(ctx,lapLabel(sim),974,203,43,clockTint(sim,subtle),600,false,293)
      label(ctx,clock(sim),989,282,62,clockTint(sim),700,false,328)
      warnings(ctx,sim,968,367,36)
    }else{
      for(let tick=0;tick<=80;tick++){
        const angle=(0.89+1.22*tick/80)*Math.PI,point=radius=>[600+radius*Math.cos(angle),295+radius*Math.sin(angle)]
        line(ctx,point(252),point(tick%10?230:216),tick*100<=rpm?tick*100>=car.rpm?red:accent:tick*100>=car.rpm?'#8e3629':'#394656',8)
        if(tick%10===0)label(ctx,tick/10,...point(193),35,tick*100>=car.rpm?red:light)
      }
      label(ctx,speed,600,223,135,light,700);label(ctx,'km/h',600,302,34,subtle)
      label(ctx,gear,600,374,78,upshiftLight(sim,0.94)?red:accent,800)
      label(ctx,'BLACKWING',175,128,42,light,700,true)
      label(ctx,lapLabel(sim),175,209,41,clockTint(sim,subtle),600,false,275)
      label(ctx,clock(sim),175,276,65,clockTint(sim),700,false,306)
      label(ctx,'RPM',1022,137,37,subtle);label(ctx,rpm,1022,218,84,accent,700)
      warnings(ctx,sim,1022,322,37)
    }
    glint(ctx,1200,440)
  })
}

function suvPanel(car){
  const urus=car.id===52,accent=urus?'#ffd04e':'#dcbc92'
  return digitalSurface(1200,440,0.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#080e13';ctx.fillRect(0,0,1200,440)
    const gear=indicatedGear(sim)
    if(urus){
      for(let row=0;row<9;row++){
        const width=row*28
        line(ctx,[85,315+row*9],[285+width,81+row*9],'#162531',2)
        line(ctx,[1115,315+row*9],[915-width,81+row*9],'#162531',2)
      }
      const mark=(fraction,offset)=>[119+962*fraction,165-Math.min(115,560*fraction)+offset]
      for(let index=0;index<=70;index++){
        const ratio=index/70,active=ratio<=sim.rev*car.rpm/7000
        line(ctx,mark(ratio,0),mark(ratio,40),active?index>=62?red:accent:'#424952',10)
        if(index%10===0)label(ctx,index/10,...mark(ratio,68),32,index>60?red:light,800,true)
      }
      label(ctx,'URUS',223,301,53,accent,800,true)
      label(ctx,speed,509,248,154,light,800,true)
      label(ctx,'km/h',524,351,34,subtle)
      label(ctx,gear,756,248,144,upshiftLight(sim,0.94)?red:accent,800,true)
      label(ctx,clock(sim),987,226,54,clockTint(sim))
      warnings(ctx,sim,993,307,31)
    }else{
      for(const side of [-1,1]){
        const east=600+side*369,fraction=side<0?speedKmh(sim)/320:sim.rev*car.rpm/8000
        const end=Math.PI*(0.77+1.46*Math.min(1,fraction))
        ring(ctx,east,217,178,Math.PI*0.77,Math.PI*2.23,'#263139',6)
        ring(ctx,east,217,178,Math.PI*0.77,end,side>0&&sim.rev>0.94?red:accent,6)
        for(let index=0;index<=40;index++){
          const angle=Math.PI*(0.77+index*1.46/40)
          const point=radius=>[east+Math.cos(angle)*radius,217+Math.sin(angle)*radius]
          const tint=side>0&&index>=34?red:subtle
          line(ctx,point(167),point(index%5?162:151),tint,index%5?2:4)
          if(index%5===0)label(ctx,index/5*(side<0?40:1),...point(127),25,tint,400)
        }
        label(ctx,side<0?speed:Math.round(sim.rev*car.rpm),east,218,side<0?79:59,light,500)
        label(ctx,side<0?'km/h':'rpm',east,286,29,subtle)
      }
      label(ctx,'S V',600,74,46,accent,700,true)
      label(ctx,gear,600,184,128,light,500)
      label(ctx,clock(sim),600,287,56,clockTint(sim),500)
      warnings(ctx,sim,600,362,31)
    }
    glint(ctx,1200,440)
  })
}

function tireMonitor(){
  const {rows,readings}=wheelDisplay(true)
  return digitalSurface(840,270,0.15,(ctx,sim,speed,guide,[controls])=>{
    ctx.fillStyle='#040a10';ctx.fillRect(0,0,840,270)
    label(ctx,'PRESSURE   bar',190,44,36,'#ffce4f',800,true)
    label(ctx,'TYRES   °C',596,44,38,'#ffce4f',800,true)
    line(ctx,[381,20],[381,250],'#39454e',3)
    for(let i=0;i<rows.length;i++){
      const wheel=sim.wheels[i],row=rows[i]
      const {index,tint,rim,arm,heat,water,flat}=row
      const east=index%2?657:439,down=index<2?119:211
      const center=index%2?282:102,word=pressureWord(row.state)
      tyreBackground(ctx,sim,wheel,controls,center-85,down-43,170,86,'#040a10')
      const indicators=!!(word||rim||arm)
      if(rim||arm){
        const count=Number(!!rim)+Number(!!arm),span=word?48:72
        if(word)label(ctx,word,center-count*span/2,down-24,24,pressureTint(sim,wheel,subtle),800,false,168-count*span)
        const first=word?center+84-(count-0.5)*span:center-(count-1)*span/2
        if(rim)label(ctx,'RIM',first,down-24,23,rim===2?red:'#ffbe41',800,false,span-4)
        if(arm)label(ctx,'SUS',first+(rim?span:0),down-24,23,arm===2?red:'#ffbe41',800,false,span-4)
      }else if(word)label(ctx,`${wheelCodes[index]} ${word}`,center,down-24,26,pressureTint(sim,wheel,subtle),800,false,168)
      tyrePressure(ctx,sim,wheel,center,down+(indicators?13:0),indicators?42:54,light,row.pressure)
      const both=heat&&(water||flat)||water&&flat,top=both?down-25:heat||water||flat?down-16:down
      label(ctx,wheelCodes[index],east,top,both?31:39,subtle)
      label(ctx,row.temperature,east+98,top,both?35:heat||water||flat?47:56,tint,600,false,119)
      if(heat)label(ctx,`BRK FADE ${row.brake}°`,east+50,down+(both?5:22),both?21:23,row.brakeColor,800,false,196)
      const split=heat&&water&&flat
      if(water)label(ctx,`AQUA ${row.hydro}`,east+(split?0:50),down+(heat?30:flat?5:22),both?21:23,waterTint(water),800,false,split?96:196)
      if(flat)label(ctx,`${split?'SPOT':'FLAT SPOT'} ${flat}%`,east+(split?100:50),down+(both?30:22),both?21:23,'#ffbe41',800,false,split?96:196)
    }
    glint(ctx,840,270)
  },{tyres:'SPOT',readings})
}

function performancePanel(car){
  const accent=({23:'#6ef3c3',24:'#28edce',25:'#ffa91b',26:'#bbf088',27:'#7baff9',28:'#ffdb47',30:'#fab97b',35:'#f1ce4f',44:'#52bcff',45:'#fd526b',46:'#fed28b',52:'#f9ce2a'})[car.id]||'#cce1fc'
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=displayContext(plate),sweep=face.createLinearGradient(530,0,905,0)
  sweep.addColorStop(0,'#406482');sweep.addColorStop(0.59,accent);sweep.addColorStop(1,'#ff6546')
  face.fillStyle='#070d17';face.fillRect(0,0,1440,416)
  for(const side of [-1,1]){
    const across=720+side*213
    for(let row=0;row<7;row++){
      const base=118+row*32
      line(face,[across,base],[across+side*484,base+row*8-35],'#1c2b3a',2)
    }
  }
  circle(face,720,208,201,'#101821');ring(face,720,208,187,Math.PI*0.76,Math.PI*2.24,'#344253',25)
  const maximum=Math.ceil(car.rpm/1000)
  for(let tick=0;tick<=maximum*5;tick++){
    const ratio=tick*200/car.rpm,radians=Math.PI*(0.76+1.48*ratio)
    if(ratio>1.004)break
    const position=length=>[720+Math.cos(radians)*length,208+Math.sin(radians)*length]
    line(face,position(173),position(tick%5?165:153),light,tick%5?2:4)
    if(tick%5===0)label(face,tick/5,...position(137),23,light,700,true)
  }
  label(face,car.name.toUpperCase(),315,127,33,accent,700,true,381)
  label(face,'G-FORCE',1108,129,33,accent,700,true)
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    ctx.drawImage(plate,0,0)
    const angle=Math.PI*(0.76+1.48*sim.rev)
    ring(ctx,720,208,187,Math.PI*0.76,angle,sweep,25)
    label(ctx,indicatedGear(sim),720,131,73,upshiftLight(sim,0.945)?red:accent,800,true)
    label(ctx,speed,720,226,117,light,800,true);label(ctx,'km/h',720,299,30,subtle)
    label(ctx,`${Math.round(sim.rev*car.rpm)} rpm`,720,366,35,light,700)
    label(ctx,clock(sim),329,219,72,clockTint(sim),700,false,314)
    label(ctx,lapLabel(sim),328,299,32,clockTint(sim,subtle),600,false,204)
    label(ctx,(Math.hypot(sim.lateral,sim.accel)/9.81).toFixed(2)+' g',1108,220,67)
    warnings(ctx,sim,1108,303,31)
    glint(ctx,1440,416)
  })
}

function spoilerStage(travel){
  return travel>=1?2:travel>0?1:0
}
function spoilerIndicator(ctx,travel){
  const tint=spoilerStage(travel)===2?'#9ce6fb':'#ffd071'
  ctx.save();ctx.translate(1055,210)
  label(ctx,'SPOILER',0,-64,29,subtle,700)
  ctx.strokeStyle=light;ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath()
  ctx.moveTo(-81,-16);ctx.quadraticCurveTo(-40,-12,-17,9)
  ctx.bezierCurveTo(2,17,27,20,62,20);ctx.lineTo(68,35);ctx.lineTo(-12,35);ctx.stroke()
  const raise=33*travel
  for(const east of [16,47])line(ctx,[east,18],[east-5*travel,11-raise-(east-16)*0.17*travel],subtle,4)
  ctx.save();ctx.translate(29-5*travel,9-raise);ctx.rotate(-0.172*travel)
  line(ctx,[-33,0],[35,0],tint,9);ctx.restore()
  label(ctx,percentText(travel),0,72,32,tint,700)
  ctx.restore()
}

const flatSixRefresh=0.032

// The console always shows downforce. The cluster only shows it with the
// moving wing, and uses the same space for the route or gear otherwise.
function rsReadings(consoleScreen){
  let lamps
  const temperatures=Array(4)
  function readings(sim,speed){
    lamps=warningReadings(sim)
    const {queue,faultCount,notice,esc,abs,tc}=lamps
    const wing=wingReadout(sim),braking=sim.airbrake>0.1
    const aero=consoleScreen||braking||wing==='DRS OPEN'||wing==='CLOSING'||wing==='OPENING'
    const focused=sim.settings.race===true
    const route=consoleScreen||!aero&&!focused
    const values=[speed,clock(sim),clockTint(sim),consoleScreen?lapLabel(sim):lapMarker(sim),
      consoleScreen?sim.reversing:indicatedGear(sim),focused,wing,braking,sim.drsReady,
      faultCount,notice,abs,tc,esc]
    if(route)values.push(sim.path,sim.index)
    // The outer pages disappear in race mode. Do not upload a new texture
    // for temperature changes there, or for the separate centre console.
    if(!consoleScreen&&!focused){
      temperatures.fill(null)
      for(const wheel of sim.wheels||[]){
        const corner=wheelCorner(wheel)
        temperatures[corner]=wheel
        values.push(corner,tyreTemperature(sim,wheel.temperature),tyreTint(sim,wheel.temperature),
          brakeTemperature(sim,wheel.brakeTemp),brakeTint(sim,wheel.brakeTemp,light,wheel))
      }
    }
    if(aero)values.push(wingAngle(sim),Math.round((sim.downforce||0)/9.81))
    else if(focused)values.push(upshiftLight(sim,0.965))
    if(notice)values.push(shiftTarget(sim),sim.gear,sim.setup.gears.length)
    if(abs)values.push(pedalLevel(sim,'ABS'))
    if(tc)values.push(pedalLevel(sim,'TC'))
    if(esc)values.push(pedalLevel(sim,'ESC'))
    for(const [word,tint,progress,corners] of queue){
      values.push(word,tint,progress,progress??pedalLevel(sim,word))
      if(corners)values.push(...corners)
    }
    return values
  }
  return {readings,tyres:!consoleScreen,temperatures,get lamps(){return lamps}}
}

// Use the same centreline section and actuator attachment points as the
// exterior model. The screen's X axis points aft, and Y points down.
function rsSection(chord,rise){
  const points=[]
  for(let index=0;index<48;index++){
    const phase=index*tau/48,depth=.5-.5*Math.cos(phase)
    points.push([chord*depth,17*Math.sin(Math.PI*depth)-rise*depth-17*Math.sin(phase)*(1-.74*depth)])
  }
  return points
}
const rsLower=rsSection(233,43),rsUpper=rsSection(165,73)
function rsAeroSchematic(ctx,sim,x,y,scale,tint,compact=false){
  const turn=wingAngle(sim)
  const foil=(points,paint)=>{
    ctx.fillStyle=paint;ctx.beginPath();ctx.moveTo(...points[0])
    for(let index=1;index<points.length;index++)ctx.lineTo(...points[index])
    ctx.closePath();ctx.fill()
  }
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale)
  ctx.save();ctx.translate(-240,46);foil(rsLower,'#9eacb9');ctx.restore()
  if(!compact){
    const pin=[-149,-40],lever=[31*Math.cos(turn)+44*Math.sin(turn),31*Math.sin(turn)-44*Math.cos(turn)]
    const length=Math.hypot(lever[0]-pin[0],lever[1]-pin[1])
    const sleeve=[pin[0]+132*(lever[0]-pin[0])/length,pin[1]+132*(lever[1]-pin[1])/length]
    line(ctx,pin,lever,'#c7d1db',6);line(ctx,pin,sleeve,'#53616d',15)
    line(ctx,[0,0],lever,'#8896a1',8)
    for(const end of [pin,lever]){
      circle(ctx,...end,9,'#b9c3cb');circle(ctx,...end,4,'#202832')
    }
    ring(ctx,0,0,189,-.90,-.066,'#394752',3)
    for(const angle of [-.90,-.42,-.066])line(ctx,[182*Math.cos(angle),182*Math.sin(angle)],[196*Math.cos(angle),196*Math.sin(angle)],'#71818e',4)
    circle(ctx,189*Math.cos(turn-.416),189*Math.sin(turn-.416),6,tint)
  }
  ctx.rotate(turn);foil(rsUpper,tint)
  circle(ctx,0,0,compact?10:8,'#697d89');circle(ctx,0,0,compact?5:4,'#161922')
  ctx.restore()
}

function aeroConsole(){
  const route=routeDisplay(254,245,398,245)
  const display=rsReadings(true)
  return digitalSurface(1024,530,flatSixRefresh,(ctx,sim,speed)=>{
    const braking=sim.airbrake>0.1,wing=wingReadout(sim)
    const tint=braking?red:wing==='DRS OPEN'?'#62ffaa':wing?'#ffdf74':light
    ctx.fillStyle='#070909';ctx.fillRect(0,0,1024,530)
    ctx.fillStyle='#202225';ctx.fillRect(0,0,1024,72)
    label(ctx,'GT3 RS',116,37,42,light,700,true)
    label(ctx,lapLabel(sim),540,37,33,clockTint(sim,subtle),600,false,243)
    label(ctx,clock(sim),851,37,46,clockTint(sim),700)
    line(ctx,[508,109],[508,484],'#394044',2)
    route(ctx,sim,'#ffdc34')
    warnings(ctx,sim,254,450,43,false,display.lamps)
    label(ctx,braking?'AIR BRAKE':wing||'DOWNFORCE',766,126,46,tint,700)
    rsAeroSchematic(ctx,sim,786,273,.76,tint)
    label(ctx,Math.round((sim.downforce||0)/9.81)+' kgf',766,369,74,light,700)
    label(ctx,(sim.reversing?'R · ':'')+speed+' km/h',766,452,42,subtle,600,false,317)
    glint(ctx,1024,530)
  },display)
}

function flatSixThermalPage(ctx,sim,temperatures){
  for(let corner=0;corner<4;corner++){
    const wheel=temperatures[corner],dx=corner%2?47:-47,y=corner<2?185:243
    const rotor=wheel?.brakeTemp,tread=wheel?.temperature
    const rotorTint=brakeTint(sim,rotor,light,wheel),treadTint=tyreTint(sim,tread)
    label(ctx,brakeTemperature(sim,rotor),134+dx,y,34,rotorTint,700,false,81)
    label(ctx,tyreTemperature(sim,tread),1306+dx,y,35,treadTint,700,false,77)
    for(const [x,color] of [[134,rotorTint],[1306,treadTint]]){
      ctx.fillStyle=color;ctx.fillRect(x+dx-19,y+20,38,3)
    }
  }
}

// The 408px centre crop maps to a 124.8mm dial, separate from the LCDs.
// Bake stationary highlights once. The cover and the needle move in 3D.
function flatSixDial(face,rs,touring){
  const steel=face.createLinearGradient(564,359,855,41)
  for(const [t,tint] of [[0,'#212226'],[.18,'#747376'],[.34,'#303135'],[.55,'#1b1c20'],[.8,'#34353a'],[1,'#131416']])steel.addColorStop(t,tint)
  circle(face,720,208,204,steel)
  circle(face,720,208,191,'#07080c')
  const barrel=face.createRadialGradient(720,208,109,720,208,188)
  for(const [t,tint] of [[0,'#06070b'],[.09,'#191a20'],[.28,'#38383a'],[.56,'#26272b'],[.62,'#0a0c10'],[1,'#101115']])barrel.addColorStop(t,tint)
  circle(face,720,208,185,barrel)
  for(let radius=118;radius<=150;radius+=3.25)ring(face,720,208,radius,0,tau,'#0f0e106e',1.5)
  ring(face,720,208,111,0,tau,steel,3)
  circle(face,720,208,108,'#0b0c10')
  ring(face,720,208,174,Math.PI*2,Math.PI*2.125,'#751125',6)
  for(let step=0;step<=100;step++){
    const angle=Math.PI*(0.875+step*0.0125),major=step%10===0
    const position=radius=>[720+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
    if(major)line(face,position(184),position(151),'#040506',11)
    if(step<=90||major)line(face,position(181),position(major?153:step%5===0?169:173),step>=90?'#ff273b':major?light:touring?'#bcc3cd':'#dbb342',major?7:2.2)
    if(major)label(face,step/10,...position(132),28,light,700)
  }
  label(face,rs?'GT3 RS':'GT3',720,160,23,'#a7a6a4',700,true)
  label(face,'1/min × 1000',720,370,15,light,500)
  // A chord at the top of the speed window leaves room for the counterweight.
  const window=face.createLinearGradient(720,250,720,315)
  window.addColorStop(0,'#101b2f');window.addColorStop(1,'#06101f')
  face.fillStyle=window;face.beginPath();face.arc(720,208,104,0.404,Math.PI-0.404);face.closePath();face.fill()
  line(face,[748,257],[748,303],'#36404c',2)
}

function flatSixCluster(car){
  const touring=car.id===60,rs=car.id===33
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=displayContext(plate)
  face.fillStyle='#030407';face.fillRect(0,0,1440,416)
  for(const side of [-1,1]){
    const across=720+side*335
    const gradient=face.createLinearGradient(across,45,across,366)
    gradient.addColorStop(0,'#080c13');gradient.addColorStop(.28,'#101a2a');gradient.addColorStop(1,'#060c15')
    face.fillStyle=gradient;face.fillRect(side<0?12:935,39,493,343)
    for(const x of [across,720+side*586]){
      const radius=x===across?118:109
      ring(face,x,209,radius,0,tau,'#090e17',7)
      ring(face,x,209,radius,0,tau,'#526271',2)
      ring(face,x,209,radius,Math.PI*1.18,Math.PI*1.83,'#9aaaba',2)
    }
  }
  flatSixDial(face,rs,touring)
  label(face,'LAP',385,145,33,subtle)
  if(rs){
    for(const x of [134,1306]){
      label(face,x===134?'BRAKE °C':'TYRE °C',x,138,24,subtle,600,false,142)
      line(face,[x,164],[x,266],'#526271',2)
      line(face,[x-13,175],[x+13,175],'#526271',2)
      line(face,[x-13,251],[x+13,251],'#526271',2)
      label(face,'L      R',x,288,19,subtle,600)
    }
  }else{
    label(face,'PDK',134,155,31,subtle)
    label(face,'TYRE °C',1306,155,28,subtle)
  }
  const route=routeDisplay(1055,230,150,97,true)
  const display=rs?rsReadings(false):{tyres:true}
  return digitalSurface(1440,416,flatSixRefresh,(ctx,sim,speed)=>{
    ctx.drawImage(plate,0,0)
    label(ctx,clock(sim),385,217,53,clockTint(sim),600,false,209)
    label(ctx,lapMarker(sim),385,277,37,clockTint(sim),700,false,169)
    const braking=rs&&sim.airbrake>0.1,wing=rs?wingReadout(sim):'',open=wing==='DRS OPEN'||wing==='CLOSING'||wing==='OPENING'
    const focused=sim.settings.race===true
    if(focused){
      ctx.fillStyle='#04070b'
      ctx.fillRect(12,39,251,343);ctx.fillRect(1177,39,251,343)
    }else if(rs){
      flatSixThermalPage(ctx,sim,display.temperatures)
    }else{
      label(ctx,indicatedGear(sim,'D'+sim.gear),134,231,70,light,700)
      for(const wheel of sim.wheels){
        const temperature=tyreTemperature(sim,wheel.temperature)
        label(ctx,temperature,1306+wheel.side*43,wheel.front?207:252,35,tyreTint(sim,wheel.temperature),700,false,80)
      }
    }
    const travel=touring?touringSpoiler(sim.speed):0
    if(spoilerStage(travel))spoilerIndicator(ctx,travel)
    else if(braking||open){
      const tint=braking?red:wing==='DRS OPEN'?'#62ffaa':'#ffdf74'
      label(ctx,braking?'AIR BRAKE':wing,1055,147,25,tint)
      rsAeroSchematic(ctx,sim,1069,225,.415,tint,true)
      label(ctx,Math.round((sim.downforce||0)/9.81)+' kgf',1055,283,30,light)
    }else{
      label(ctx,wing||'TRACK',1055,147,wing?25:30,wing?'#ffdf74':subtle,600,false,186)
      if(focused){
        label(ctx,indicatedGear(sim),1055,229,105,upshiftLight(sim,0.965)?red:light,700)
        label(ctx,'PDK',1055,292,27,subtle)
      }else{
        route(ctx,sim,'#fcec56')
      }
    }
    label(ctx,speed,696,272,49,light,700,false,94);label(ctx,'km/h',706,299,18,subtle)
    label(ctx,indicatedGear(sim),769,274,39,sim.reversing?'#ffcb64':light,700,false,31)
    warnings(ctx,sim,386,315,25,true,display.lamps)
    glint(ctx,1440,416)
  },display)
}

function stopwatch(){
  const map=screenTexture(320,320,{transparent:true,paint:ctx=>{
    const shadow=ctx.createRadialGradient(146,156,16,160,160,160)
    for(const [t,color] of [[0,'#202125'],[.5,'#0d0f16'],[.69,'#14171c'],[.8,'#0b0c11'],[1,'#020306']])shadow.addColorStop(t,color)
    circle(ctx,160,160,160,shadow)
    ring(ctx,160,160,150,0,tau,'#52545b',1.8)
    ring(ctx,160,160,86,0,tau,'#373d46',1.6)
    for(let radius=76;radius<86;radius+=2.5)ring(ctx,160,160,radius,0,tau,'#272b30',.9)
    for(let tick=0;tick<240;tick++){
      if(tick%4===0)continue
      const angle=tick*tau/240
      line(ctx,[160+145*Math.cos(angle),160+145*Math.sin(angle)],[160+140*Math.cos(angle),160+140*Math.sin(angle)],'#848790',1)
    }
    for(let index=0;index<60;index++){
      const angle=Math.PI*(index/30-.5),mark=radius=>[160+radius*Math.cos(angle),160+radius*Math.sin(angle)]
      line(ctx,mark(147),mark(index%5?136:121),light,index%5?1.8:5)
      if(index%5===0)label(ctx,index||60,...mark(103),23)
    }
    label(ctx,'LAP',160,117,20,subtle,600)
    ctx.fillStyle='#030508';ctx.fillRect(97,183,126,38)
    line(ctx,[97,221],[223,221],'#383a42',2)
  }})
  const ctx=map.image.getContext('2d'),refresh=panelRefresh(0.066)
  let lastTime,lastTint
  return {map,update(sim){
    if(!refresh(sim))return
    const time=clock(sim),tint=clockTint(sim)
    if(time===lastTime&&tint===lastTint)return
    ctx.fillStyle='#0b1220';ctx.fillRect(100,186,120,32)
    label(ctx,time,160,203,28,tint,600,false,114)
    lastTime=time;lastTint=tint;map.needsUpdate=true
  }}
}

export function instrumentPanel(car,mode){
  if(car.id===51)return ioniqPanel(car,mode)
  if(car.id===48)return taycanPanel(car,mode)
  if(car.id===32||car.id===50)return electricHyperPanel(car,mode)
  if(car.id===58||car.id===59)return mode==='console'?hyperConsole(car):car.id===58?fitPanel(car):{...dualDials(car),bezel:'dual'}
  if(car.id===36)return mode==='console'?nismoConsole():nismoPanel(car)
  if(car.id===35)return revueltoPanel(car,mode)
  if(car.id===44)return mView(car,mode)
  if(car.id===45)return avantPanel(car,mode)
  if(car.id===57)return mode==='projection'?electricHud(true):cooperPanel(car)
  if([37,56].includes(car.id))return mode==='console'?hyperConsole(car):sportDials(car)
  if(car.id===46||car.id===55)return mode==='projection'?electricHud():mode==='console'?hyperConsole(car):sportsManualPanel(car)
  if(car.id===3)return mp44Display(car)
  if(car.type==='C'||[5,11].includes(car.id))return mode==='aux'&&car.id===11?segmentedDisplay():mechanicalPanel(car)
  if([1,2,4].includes(car.id)&&!mode)return grandPrixPanel(car)
  if(car.id===30)return mode==='console'?hyperConsole(car):huayraPanel(car)
  if(car.id===27&&mode==='dials')return chironControls(car)
  if(car.type==='U'){
    if(mode==='console')return hyperConsole(car)
    if(mode==='tires')return tireMonitor()
    if(car.id!==53)return suvPanel(car)
  }
  if(car.id===26)return mode==='console'?hyperConsole(car):mode==='stopwatch'?mechanicalGmeter():jeskoPanel(car)
  if([23,24,25].includes(car.id))return mode==='console'?hyperConsole(car):hyperCluster(car,mode==='slim')
  if(car.id===31&&!mode)return mclarenPanel(car)
  if(car.id===39)return mode==='console'?hyperConsole(car):mx5Panel(car)
  if(car.id===38&&!mode)return {...nsxrPanel(car),bezel:'dual'}
  if(car.id===49&&!mode)return plaidPanel()
  if(car.id===29&&!mode)return spyderPanel(car)
  if([33,60,61].includes(car.id)){
    if(mode==='console')return car.id===33?aeroConsole():hyperConsole(car)
    return mode==='stopwatch'?stopwatch():flatSixCluster(car)
  }
  if(!car.cyl)return mode==='projection'?electricHud():mode==='console'?electricConsole(car):electricPanel(car)
  if(car.type==='R')return mode==='console'?rallyNotes():car.id===40?racePanel(car):rallyGauges(car)
  if(!mode&&car.type==='G')return gtDisplay(car)
  if(car.type==='P'&&car.id!==11)return mode==='console'?endurancePower(car):racePanel(car)
  if(mode==='console'||car.type==='F')return telemetry(car,mode==='console')
  if(car.id===27)return {...chironPanel(car),bezel:'single'}
  if(car.id===28)return laFerrariPanel(car)
  if(car.id===34)return italiaPanel(car)
  if('HDXU'.includes(car.type)&&![29,31,53,59].includes(car.id))return {...performancePanel(car),bezel:'single'}
  if(![29,33,53].includes(car.id))return {...dualDials(car),bezel:'dual'}
  const face=backdrop(car),map=screenTexture(face.width,face.height,{paint:ctx=>ctx.drawImage(face,0,0)})
  const ctx=map.image.getContext('2d')
  const route=routeDisplay(1021,210,182,136,true)
  const refresh=panelRefresh(0.032)
  function update(sim){
    if(!refresh(sim))return
    ctx.drawImage(face,0,0)
    const speed=speedReading(sim),rpm=sim.rev*car.rpm
    const scale=car.cyl?(Math.ceil(car.rpm/1000)+1)*1000:1
    const fraction=car.cyl?rpm/scale:driveRequest(sim)
    needle(ctx,419,208,Math.PI*(0.75+1.5*Math.min(1,speedKmh(sim)/400)),136,red)
    needle(ctx,720,208,Math.PI*(0.735+1.53*fraction),175,'#ff302d')
    const gear=indicatedGear(sim,car.cyl?sim.gear:'D')
    ctx.fillStyle='#080d13';ctx.fillRect(620,248,200,114)
    ctx.fillStyle=upshiftLight(sim,0.94)?'#d01716':'#29323e';ctx.fillRect(627,263,55,65)
    label(ctx,gear,653,296,49,light,700,true,44)
    label(ctx,speed,750,293,73,light,700,true,113);label(ctx,'km/h',750,345,23,subtle)
    label(ctx,lapMarker(sim),472,305,28,clockTint(sim),600,false,81)
    const lateral=sim.lateral/9.81,axial=sim.accel/9.81,load=Math.hypot(lateral,axial)
    const gain=load>2?56/load:28
    circle(ctx,153+lateral*gain,210+axial*gain,8,'#5afae1')
    label(ctx,load.toFixed(2)+' g',153,292,24)
    route(ctx,sim,red)
    label(ctx,clock(sim),1021,316,36,clockTint(sim))
    label(ctx,driveLabel(sim),1232,185,18,subtle);label(ctx,brakeLabel(sim),1232,231,18,subtle)
    ctx.fillStyle='#62e6b0';ctx.fillRect(1264,176,94*driveRequest(sim),18)
    ctx.fillStyle=red;ctx.fillRect(1264,222,94*brakeRequest(sim),18)
    label(ctx,sim.settings.wet?'WET':'DRY',1287,282,24,subtle)
    warnings(ctx,sim,720,127,24,true)
    glint(ctx,1440,416)
    map.needsUpdate=true
  }
  return {map,update}
}
