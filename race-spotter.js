import {observeRaceTraffic} from './race-spotter-sampling.js'
import {liveTraffic,nearbyExit} from './lap-results.js'

const states=new WeakMap()
const confirmation=.1
const clearance=.35
const maxSampleGap=.25
// Even the tightest inside lane cannot shorten this gap enough to reach
// the shared 13 m exit radius. Apply it to cumulative distances modulo a
// lap so a front runner crossing the start line still sees lapped traffic.
const localReach=Math.sqrt(nearbyExit)/.55

// Each direction has its own debounce and rearm delay. A car entering either
// side can trigger a cue while a different car remains on the opposite side.
export function updateSpotter(state,clock,mask,confirmed=mask){
  if(!Number.isFinite(clock)||clock<0){
    state.length=0
    return 0
  }
  if(!Number.isInteger(mask)||mask<0)mask=0
  mask&=3
  let entered=0
  for(let i=0;i<2;i++){
    const bit=1<<i
    let side=state[i]
    if(!side||clock<side.clock){
      state[i]=side={active:false,since:clock,near:false,clock}
    }
    // A frame stall confirms neither an arrival nor a departure. Keep a latched
    // flank occupied until a clear observation has lasted long enough to rearm.
    if(clock-side.clock>maxSampleGap&&side.active!==side.near)side.since=clock
    side.clock=clock
    const near=!!(mask&bit)
    if(near!==side.near){side.near=near;side.since=clock}
    if(near&&!side.active&&(confirmed&bit)&&clock-side.since+1e-8>=confirmation){
      side.active=true
      entered|=bit
    }else if(!near&&side.active&&clock-side.since+1e-8>=clearance)side.active=false
  }
  return entered
}

// While the renderer is busy several fixed updates can occur between
// deliveries. Only observe a running session already enabled by the player.
// Keep the result until delivery, dropping alerts that are no longer valid.
export function sampleRaceSpotter(sim){
  if(!states.has(sim))return
  observeSpotter(sim,sim.settings?.sound&&sim.settings?.spotterAudio,false)
}

export function raceSpotter(sim,enabled){
  return observeSpotter(sim,enabled,true)
}

function observeSpotter(sim,enabled,deliver){
  const path=sim.path,length=path?.track?.length,clock=sim.clock
  if(!enabled||!sim.settings?.race||!sim.started||sim.finished||sim.reversing||!Number.isFinite(length)||length<=0||!Number.isFinite(clock)||clock<0){
    if(states.delete(sim))observeRaceTraffic(sim,null)
    return 0
  }
  let session=states.get(sim)
  // Route changes and respawns invalidate both sides, even at the same clock.
  if(!session||sim.resetSerial!==session.serial||
    path!==session.path||path.track!==session.track||length!==session.length){
    session={serial:sim.resetSerial,path,track:path.track,length,sides:[],location:{},clock,frame:0,pending:0,seen:new WeakMap()}
    states.set(sim,session)
    observeRaceTraffic(sim,sampleRaceSpotter)
  }

  // Older records can contain an invalid position for one car. Remember
  // only that car's most recent flank and only while it stays in the field.
  if(clock<session.clock)session.seen=new WeakMap()
  if(clock<session.clock)session.pending=0
  session.clock=clock
  const valid=Number.isFinite(sim.x)&&Number.isFinite(sim.z)&&Number.isFinite(sim.progress)&&sim.road
  const frame=++session.frame
  let mask=0,confirmed=0,unknown=valid?0:3
  for(const rival of sim.rivals??[]){
    if(!rival||typeof rival!=='object')continue
    let observation=session.seen.get(rival)
    if(valid&&Number.isFinite(rival.distance)){
      const delta=rival.distance-sim.progress
      if(Math.abs(delta-Math.round(delta/length)*length)>localReach){
        if(observation)session.seen.delete(rival)
        continue
      }
    }
    // An edge of the overlap envelope should not depend on the map's refresh
    // rate. Carry this car's own last valid direction for at most one hitch.
    if(observation&&observation.frame!==frame-1){
      // An old car object can be reused after it has left the field. It
      // needs a fresh approach before it can use the wider exit margins.
      session.seen.delete(rival)
      observation=undefined
    }
    const previous=observation&&clock-observation.lastSeen<=maxSampleGap?observation.direction:''
    const location=valid?liveTraffic(sim,rival,length,session.location,previous):undefined
    // A distant car or a car on another deck is known to be clear even
    // if its heading is missing. A nearby position alone cannot establish
    // clearance, since the overlap uses both cars’ longitudinal axes.
    const lostHeading=location?.direction&&(!Number.isFinite(sim.yaw)||
      !Number.isFinite(rival.heading??0)||!Number.isFinite(rival.road.yaw??Math.atan2(rival.road.rz,rival.road.rx)))
    if(!location||lostHeading){
      if(observation){
        // A missing sample breaks the individual entry timer even while
        // a different car keeps the direction continuously occupied.
        observation.since=undefined
        unknown|=observation.flank
        observation.frame=frame
      }
      continue
    }
    const flank=location.direction==='左侧并排'?1:location.direction==='右侧并排'?2:0
    mask|=flank
    if(!flank){
      if(observation)session.seen.delete(rival)
      continue
    }
    if(!observation){observation={};session.seen.set(rival,observation)}
    // Two brief passes on the same side cannot confirm one another.
    // Once active the side remains occupied until every car is clear.
    if(observation.flank!==flank||observation.since===undefined||clock-observation.lastSeen>maxSampleGap){
      observation.since=clock
    }
    if(clock-observation.since+1e-8>=confirmation)confirmed|=flank
    observation.flank=flank
    observation.direction=location.direction
    observation.lastSeen=clock
    observation.frame=frame
  }
  // A car may depart before the renderer consumes its alert. Never replay
  // a departure or an unobserved flank just because that side remains latched.
  // Requiring a currently confirmed car also handles a handover between two
  // rivals on the same side while the first cue is pending. Re-arm only
  // an undelivered side so its replacement can still earn a fresh cue.
  const dropped=session.pending&~confirmed
  if(dropped&1)session.sides[0].active=false
  if(dropped&2)session.sides[1].active=false
  session.pending&=confirmed
  // Never confirm a new vehicle from stale data. Hold only a latched side.
  if(unknown)for(let i=0;i<session.sides.length;i++){
    const side=session.sides[i]
    if(clock>=side.clock&&side.active)mask|=unknown&(1<<i)
  }
  session.pending|=updateSpotter(session.sides,clock,mask,confirmed)
  if(!deliver)return 0
  const result=session.pending
  session.pending=0
  return result
}
