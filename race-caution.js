import {slowQueueActive} from './slow-queue.js'
import {liveSlowSignal} from './slow-zone-feed.js'

// A marshal sector extends from the last panel to the next one. Drivers
// also see the approaching panel, up to the race finish on the final lap.
export function panelSignal(lamps,length,time,progress,speed,remaining){
  const location=((progress%length)+length)%length
  const lookAhead=Math.min(remaining,Math.max(42,Math.min(175,speed*1.65)))
  let closest,passed=Infinity,warning=''
  for(const lamp of lamps){
    const gap=(location-lamp.position+length)%length
    if(gap<passed){closest=lamp;passed=gap}
    const ahead=length-gap
    if(ahead>lookAhead||!lamp.caution||lamp.slow)continue
    const arrival=time+ahead/Math.max(0.5,speed)
    if(arrival>=lamp.clear)continue
    if(arrival<lamp.blockedUntil)warning='doubleYellow'
    else if(!warning)warning='yellow'
  }
  // A panel only governs the driver's sector while it is in range, so a slow
  // board passed most of a lap ago does not apply before the car reaches it again.
  const sector=closest&&time<closest.clear&&(closest.lenses||passed<750)
  const activeSlow=sector&&closest.slow?closest.slow:''
  if(activeSlow==='slow80')return activeSlow
  if(warning==='doubleYellow')return warning
  if(activeSlow==='nextSlow')return activeSlow
  if(sector){
    if(time<closest.blockedUntil)return 'doubleYellow'
    if(closest.caution)return 'yellow'
    if(passed<Math.max(48,speed*1.55)&&!warning)warning='green'
  }
  return warning
}

// These are simulated driver responses, not regulatory speed limits. Retain
// stronger braking for a corner, a stopped car or an explicit 80 km/h zone.
export function cautionTarget(flag,freePace){
  if(flag==='fullCourse')return Math.min(32,freePace*.7)
  if(flag==='doubleYellow')return freePace*.56
  if(flag==='yellow')return freePace*.8
  return freePace
}

export function cautionDeceleration(flag){return flag==='doubleYellow'?6:3.9}

export function cautionPace(flag,freePace,speed,dt){
  return Math.min(freePace,Math.max(cautionTarget(flag,freePace),speed-cautionDeceleration(flag)*dt))
}

export function wingUnderCaution(sim){
  return !!sim.cautionAt?.(sim.progress,sim.speed,sim.clock)||slowQueueActive(sim,sim.progress)
}

// The shared yellow signal also drives sounds and the cockpit dashboard.
// Use the referee's course status to make the player-facing wording precise.
export function displayedTrackSignal(sim,signal=sim?.trackSignal){
  if(!sim||sim.finished)return ''
  if(signal==='yellow'&&sim.cautionAt?.(sim.progress,sim.speed,sim.clock)==='fullCourse')return 'fullCourse'
  return liveSlowSignal(sim,signal)??''
}
