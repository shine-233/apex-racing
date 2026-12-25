import {eventLaps} from './race-format.js'
import {slowApproachDistance} from './race-traffic-geometry.js'
import {tyreCondition} from './tyres.js'

import {expired,slowSectorExpired} from './slow-zone-feed.js'
export {slowSectorExpired}

// Active zones are ordered by marshal post and use half-open intervals.
// Follow adjacent zones, including the seam between the last and first.
// The cockpit and the HUD use the same centreline distance to release.
export function slowZoneExit(sim,zones=sim.slowZoneDistance?.zones){
  const length=sim.path?.track?.length
  if(!zones?.length||!(length>0)||!Number.isFinite(sim.progress))return null
  const station=(sim.progress%length+length)%length
  const index=zones.findIndex(zone=>station>=zone.start&&station<zone.stop)
  if(index<0||expired(zones[index],sim.clock))return null
  const remaining=sim.settings?.race?eventLaps(sim)*length-sim.progress:Infinity
  let stop=zones[index].stop
  for(let offset=1;offset<=zones.length;offset++){
    const next=zones[(index+offset)%zones.length]
    if(expired(next,sim.clock))break
    if(next.start!==stop&&!(stop===length&&next.start===0))break
    if(offset===zones.length)return sim.settings?.race&&(sim.lap===eventLaps(sim)||remaining<=length)?'finish':'lap'
    stop=next.stop
  }
  const distance=stop-station+(stop<=station?length:0)
  return distance>=remaining-Number.EPSILON*length*8?'finish':distance
}

// Feedback and HUD can request the same warning within one step. A wheel
// may be updated in place as tyre and brake calculations complete. Cache
// only immutable samples, including the four references in a mutable array.
const brakeSamples=new WeakMap()

// Match the assist's 79 km/h target and five metre buffer. The HUD reads
// wheel efficiency from the physics step and never writes into the simulation.
export function slowBrakeDistance(sim){
  const speed=sim.speed
  if(!Number.isFinite(speed)||!(speed*3.6>80))return 0
  const {wheels,settings={},setup}=sim
  const timed=wheels?.length===4&&Number.isFinite(sim.clock)&&Number.isFinite(sim.resetSerial)&&Number.isFinite(setup?.optimum)&&
    Object.isFrozen(wheels[0])&&Object.isFrozen(wheels[1])&&Object.isFrozen(wheels[2])&&Object.isFrozen(wheels[3])
  const sample=timed&&brakeSamples.get(sim)
  if(sample&&sample.clock===sim.clock&&sample.serial===sim.resetSerial&&sample.speed===speed&&
    sample.a===wheels[0]&&sample.b===wheels[1]&&sample.c===wheels[2]&&sample.d===wheels[3]&&
    sample.wheels===wheels&&sample.setup===setup&&sample.optimum===setup.optimum&&sample.wet===settings.wet&&sample.wear===settings.wear)return sample.distance
  let load=0,grip=0,braking=0,support=0
  if(wheels&&Number.isFinite(setup?.optimum))for(const wheel of wheels){
    if(!wheel)continue
    load+=wheel.load
    grip+=wheel.load*tyreCondition(wheel,setup.optimum,settings)*(1-wheel.hydro)
    support+=wheel.capacity
    braking+=wheel.capacity*wheel.brakeEfficiency
  }
  const available=load>0&&Number.isFinite(grip)?Math.min(1,Math.max(.2,grip/load)):1
  const efficiency=support>0&&Number.isFinite(braking)?braking/support:1
  const deceleration=(settings.wet?3.4:4.8)*efficiency*available
  const distance=deceleration>0?5+(speed**2-(79/3.6)**2)/(2*deceleration):Infinity
  if(timed){
    const next=sample||{}
    next.a=wheels[0];next.b=wheels[1];next.c=wheels[2];next.d=wheels[3]
    next.clock=sim.clock;next.serial=sim.resetSerial;next.speed=speed
    next.wheels=wheels;next.setup=setup;next.optimum=setup.optimum;next.wet=settings.wet;next.wear=settings.wear;next.distance=distance
    if(!sample)brakeSamples.set(sim,next)
  }
  return distance
}

// Hide an entry at or beyond the finish. Old snapshots without a path
// retain their centreline distance. A missing referee feed has no distance.
export function slowEntry(sim,distance=sim.slowZoneDistance?.(sim.progress)){
  const {path,progress,side}=sim
  if(!Number.isFinite(distance)||distance<0)return null
  if(slowSectorExpired(sim,distance))return Infinity
  if(!path?.track?.length||!Number.isFinite(progress))return distance
  const finish=sim.settings?.race?eventLaps(sim)*path.track.length:Infinity
  return slowApproachDistance(path,progress,typeof path.get==='function'?side:0,distance,finish)
}

// At high speed the braking point can precede NEXT SLOW. Offer a driving
// aid there only if the marshal's current incident will still be active at
// the earliest arrival at this speed. A later incident might extend it.
// Cap the horizon to avoid a distant inactive section consuming the HUD.
export function earlySlowEntry(sim){
  const zones=sim?.slowZoneDistance?.zones
  if(!zones?.length||!sim.started||sim.finished||sim.gridHeld||sim.wrongWay?.active||sim.reversing||!Number.isFinite(sim.speed)||!(sim.speed*3.6>80))return null
  const length=sim.path?.track?.length
  if(!(length>0)||!Number.isFinite(sim.progress))return null
  const metres=sim.slowZoneDistance(sim.progress)
  if(!(metres>0&&metres<length))return null
  const horizon=sim.speed*12
  if(metres*.55>horizon)return null
  const distance=slowEntry(sim,metres)
  if(!(distance>0&&distance<=horizon))return null
  const target=((sim.progress+metres)%length+length)%length
  const zone=zones.find(zone=>Math.abs(zone.start-target)<1e-5||Math.abs(Math.abs(zone.start-target)-length)<1e-5)
  if(!zone||Number.isFinite(zone.until)&&sim.clock+distance/sim.speed>=zone.until)return null
  return distance
}

export function slowBrakeDue(sim,distance,holding=false){
  if(!(distance>0&&Number.isFinite(distance)&&Number.isFinite(sim.speed)&&sim.speed*3.6>80))return false
  // Allow 350 ms to react and require an extra 350 ms of room to clear.
  return distance<=slowBrakeDistance(sim)+sim.speed*(holding ? .7 : .35)
}

// Track the urgency separately so variations in wheel load near the
// braking point do not toggle the live region every frame.
const urgent=new WeakMap()
export function slowBrakeWarning(sim,distance){
  if(!(distance>0&&Number.isFinite(distance)&&sim.speed*3.6>80)){
    urgent.delete(sim)
    return false
  }
  const previous=urgent.get(sim)
  const holding=previous&&previous.path===sim.path&&previous.clock<=sim.clock&&
    previous.progress<=sim.progress&&previous.reset===sim.resetSerial&&distance<=previous.distance+5
  if(!slowBrakeDue(sim,distance,holding)){
    urgent.delete(sim)
    return false
  }
  const entry=previous||{}
  entry.path=sim.path;entry.clock=sim.clock;entry.progress=sim.progress
  entry.reset=sim.resetSerial;entry.distance=distance
  urgent.set(sim,entry)
  return true
}
