import {playerFuelCapacity} from './vehicle-fuel-capacity.js'

const clamp=(value,min=0,max=1)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):min

// Rates are estimates until a car has a published tank and fuel map.
const petrolEnergy=8.9 // kWh/L
const idleLitresPerSecond=0.00018
const reserveLitres=0.12

export function createRaceFuel(car,enabled=false,options={},playerModel=false){
  if(!enabled||!car.cyl)return null
  options??={}
  const capacity=Number.isFinite(options.capacity)?clamp(options.capacity,1,250):playerModel?playerFuelCapacity(car):Math.max(35,car.mass*0.035)
  const initial=Number.isFinite(options.initial)?clamp(options.initial):1
  return {capacity,litres:capacity*initial,enabled:true,used:0,stalled:initial<=0,lastRate:0,playerModel,allowOverrun:playerModel,overrun:false}
}

// During countdown the clutch is open. Match the existing free-rev heat
// model, while retaining idle consumption at zero pedal.
export function advanceGridFuel(sim,dt){
  return advanceRaceFuel(sim.fuel,sim.car,dt,sim.gridThrottle*.3,sim.rev)
}

export function advanceRaceFuel(fuel,car,dt,throttle,rev,engineFraction=1,overrun=false,shaftKW,result={}){
  if(!fuel?.enabled||!Number.isFinite(dt)||!(dt>0))return {used:0,starved:false,rate:0}
  fuel.litres=clamp(Number.isFinite(fuel.litres)?fuel.litres:0,0,fuel.capacity)
  const before=fuel.litres
  const powerScaleBefore=fuelPowerScale(fuel)
  const ratedKW=car.hp*0.7355
  const load=Number.isFinite(shaftKW)&&ratedKW>0?clamp(shaftKW/ratedKW,0,1.18):
    clamp(throttle)*clamp(rev,0.06,1.18)*clamp(engineFraction)
  // The idle term keeps consumption nonzero when the engine is unloaded.
  // Thermal efficiency increases as load approaches rated power.
  const efficiency=0.205+0.135*clamp(load)
  fuel.overrun=overrun===true&&before>0
  const requestedRate=fuel.overrun?0:idleLitresPerSecond+ratedKW*load/(efficiency*3600*petrolEnergy)
  const requested=requestedRate*dt
  const used=Math.min(before,requested)
  const poweredFraction=used<requested?used/requested:1
  const rate=used/dt
  fuel.litres=Math.max(0,fuel.litres-used)
  fuel.used+=used
  fuel.lastRate=rate
  fuel.stalled=fuel.litres===0
  const powerScaleAfter=fuelPowerScale(fuel)
  result.used=used;result.starved=fuel.stalled;result.rate=rate;result.requestedRate=requestedRate
  result.before=before;result.after=fuel.litres
  result.powerScaleBefore=powerScaleBefore;result.powerScaleAfter=powerScaleAfter
  // Average the reserve output while fuel remains, then account for any
  // time after the tank emptied when the combustion engine delivers no power.
  result.powerScale=averagePowerScale(before,fuel.litres,powerScaleBefore,powerScaleAfter)*poweredFraction
  return result
}

export function fuelPowerScale(fuel){
  if(!fuel?.enabled)return 1
  const litres=Number.isFinite(fuel.litres)?fuel.litres:0
  if(fuel.stalled||litres<=0)return 0
  return litres<reserveLitres?0.18+0.82*clamp(litres/reserveLitres):1
}

function averagePowerScale(before,after,beforeScale,afterScale){
  if(!(before>after)||beforeScale===afterScale)return beforeScale
  // The reserve curve approaches 0.18 L/L as the tank reaches zero. The
  // stalled state is applied at the end of the step, so that endpoint has no
  // duration and should not halve the last reserve segment.
  const integralAfterScale=after<=0&&before>0?0.18:afterScale
  if(before<=reserveLitres||after>=reserveLitres)return (beforeScale+integralAfterScale)*0.5
  const above=(before-reserveLitres)/(before-after)
  const below=1-above
  return above+below*(1+integralAfterScale)*0.5
}

function shouldCutFuel(sim,throttle,output,reverse){
  const {fuel,car,setup,speed,rev,gear,shift}=sim
  if(!fuel.allowOverrun||fuel.stalled||!car.cyl||sim.energy||!setup||setup.variator||
    reverse||sim.reverseCoast||sim.gridHeld||!(speed>4)||!Number.isFinite(speed)||
    !Number.isSafeInteger(gear)||gear<1||gear>setup.gears?.length||!setup.gears?.length||shift!==0||
    !Number.isFinite(throttle)||throttle<0||throttle>(fuel.overrun?.018:.008)||!(output<0))return false
  const rpm=rev*car.rpm
  return Number.isFinite(rpm)&&rpm>=(fuel.overrun?1250:1650)
}

// Independent front motors provide the whole front axle demand. On those
// cars energy.share only describes the rear axle. For a shared drivetrain
// or a race ERS it already describes all motor assistance.
function motorFraction(energy){
  if(!energy)return 0
  const share=clamp(energy.share)
  const front=energy.road&&!energy.road.shared?clamp(energy.frontSplit):0
  return front+(1-front)*share
}

function rescaleHybrid(energy,motors,delivered){
  const fraction=delivered>0?clamp(motors/delivered):0
  if(energy.road&&!energy.road.shared){
    const front=Math.min(motors,clamp(energy.frontSplit))
    energy.frontSplit=delivered>0?clamp(front/delivered):0
    energy.share=delivered>front?clamp((motors-front)/(delivered-front)):0
  }else{
    energy.share=fraction
    if(energy.frontMotor)energy.frontSplit=fraction
  }
  energy.engineShare=delivered>0?1-fraction:0
}

// Only the scalar power scale survives a synchronous powertrain step.
const burnResult={}
export function burnRaceFuel(sim,dt,throttle,output,reverse=false,grossForce,redlineSpeed){
  const {fuel,car,energy,rev}=sim
  if(!fuel)return output
  const knownDrive=Number.isFinite(grossForce)&&grossForce>=0&&Number.isFinite(redlineSpeed)&&redlineSpeed>0
  const metered=fuel.playerModel&&knownDrive
  const motors=knownDrive&&!reverse?motorFraction(energy):0
  const engineShare=metered?1-motors:energy?clamp(Number.isFinite(energy.engineShare)?energy.engineShare:1):1
  // Gear-limited speed times normalized revs gives the engine-side equivalent
  // road speed, including launch slip. Net wheel force includes engine braking
  // and electric assistance, neither of which belongs in fuel demand.
  const efficiency=sim.setup?.torque?sim.setup.efficiency:.897
  const shaftKW=metered&&efficiency>0?
    grossForce*engineShare*redlineSpeed*clamp(rev,0,1.18)/(1000*efficiency):undefined
  const burn=advanceRaceFuel(fuel,car,dt,throttle,rev,engineShare,shouldCutFuel(sim,throttle,output,reverse),shaftKW,burnResult)
  const powerScale=Number.isFinite(burn.powerScale)?burn.powerScale:fuelPowerScale(fuel)
  // Rivals estimate consumption from throttle, but once the tank runs low
  // the same known axle forces must survive as on the player's powertrain.
  if(!reverse&&knownDrive&&(metered||energy&&powerScale<1)){
    const combustion=1-motors
    const delivery=1-combustion*(1-powerScale)
    if(energy){
      energy.engineLoad=grossForce*combustion*powerScale
      energy.engineShare=grossForce>0?combustion:0
      if(powerScale<1&&grossForce>0)rescaleHybrid(energy,motors,delivery)
    }
    // Keep coasting resistance and the separate mild-hybrid launch motor.
    return powerScale===1?output:output-grossForce+grossForce*delivery
  }
  return output>0||reverse?output*(1-engineShare*(1-powerScale)):output
}

export function refuelRaceFuel(fuel,litres){
  if(!fuel?.enabled||!Number.isFinite(litres)||litres<=0)return 0
  fuel.litres=clamp(Number.isFinite(fuel.litres)?fuel.litres:0,0,fuel.capacity)
  const added=Math.min(litres,Math.max(0,fuel.capacity-fuel.litres))
  fuel.litres+=added
  if(added>0){
    fuel.stalled=false
    fuel.lastRate=0
    fuel.overrun=false
  }
  return added
}
