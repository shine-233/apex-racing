import {observeCornerLoad} from './corner-load-review.js'

// Sum lateral forces in each tyre's own frame. Using car-frame force would
// interpret drive torque on a steered wheel as cornering load. sideReserve
// already contains longitudinal demand and its transient relaxation.
function axleUse(wheels,start,lateralGrip){
  let force=0,capacity=0,reference=0
  for(let i=start;i<start+2;i++){
    const w=wheels[i]
    if(!w||w.handLocked||w.brakeLocked||w.airborne||!(w.load>0)||!(w.staticLoad>0)||!(w.capacity>0))return NaN
    if(w.road!=='asphalt'||w.hydro>0.05||w.curbShare>0.05||w.looseShare>0.05||w.runoffShare>0.05||w.paverShare>0.05)return NaN
    if(w.abs||w.tc||w.stabilityRelease>0.03||!(w.sideReserve>=0&&w.sideReserve<=1))return NaN
    force+=w.patchLateral
    capacity+=w.capacity*w.sideReserve*lateralGrip
    reference+=w.staticLoad
  }
  // Avoid noise from near-zero remaining force under threshold braking.
  return capacity>0.25*reference&&Number.isFinite(force)&&Number.isFinite(capacity)?Math.min(1,Math.max(-1,force/capacity)):NaN
}

// The numerical axle readings are also useful before the short vibration
// window and after it saturates. Invalid samples remain distinct from coasting.
export function reserveReadingsAvailable(sim){
  const r=sim.cornerReserve
  return !!(r?.measured&&ready(sim)&&Number.isFinite(sim.clock)&&r.measuredAt===sim.clock&&
    Number.isFinite(r.front)&&Number.isFinite(r.rear)&&r.front>=0&&r.front<=1&&r.rear>=0&&r.rear<=1)
}

export function resetReserve(){
  return {front:0,rear:0,axle:0,direction:0,above:0,below:0,latched:false,serial:0,until:0,level:0,
    measured:false,measuredAt:0,latchedDirection:0,reversalTime:0}
}

function quiet(r,dt){
  r.above=r.axle=r.direction=r.until=r.level=0
  r.below=Math.min(0.12,r.below+dt)
  r.reversalTime=0
  if(r.below>=0.12){r.latched=false;r.latchedDirection=0}
}

function ready(sim){
  return sim.speed>8&&!sim.finished&&!(sim.handTravel>0.03||sim.abs||sim.tc||sim.reversing||sim.reverseCoast||sim.impact>0)
}

// A small dead band keeps the axle label stable while tyre forces fluctuate
// around balance. A cue must still be cancelled if dominance genuinely moves.
function classify(delta,previous){
  if(previous===1&&delta>0.035)return 1
  if(previous===2&&delta< -0.035)return 2
  const threshold=previous===3?0.075:0.055
  return delta>threshold?1:delta< -threshold?2:3
}

// 1=front, 2=rear, 3=balanced. Qualify and re-arm in simulation time,
// independent of display refresh and the duration of OS motor requests.
export function updateReserve(sim,dt,brake=sim.brake){
  const r=sim.cornerReserve
  const {wheels,setup}=sim
  r.measured=false
  const front=ready(sim)?axleUse(wheels,0,setup.lateralGrip):NaN
  const rear=Number.isFinite(front)?axleUse(wheels,2,setup.lateralGrip):NaN
  observeCornerLoad(sim,dt,front,rear,brake)
  if(!Number.isFinite(rear)){
    r.front=r.rear=0
    quiet(r,dt)
    return
  }
  r.measured=true;r.measuredAt=sim.clock
  r.front=Math.abs(front)
  r.rear=Math.abs(rear)
  const high=Math.max(r.front,r.rear)
  if(high<0.5){quiet(r,dt);return}
  r.below=0
  const delta=r.front-r.rear
  const direction=Math.sign(delta>0?front:rear)
  // Opposite lateral forces indicate yaw damping or countersteering. An
  // axle balance estimate in this interval would give a misleading warning.
  const counter=front*rear<0&&Math.min(r.front,r.rear)>0.18
  if(high<0.58||high>=0.79||sim.slip>0.085||counter){
    r.above=r.axle=r.direction=r.until=r.level=0
    r.reversalTime=0
    if(sim.slip>0.085||high>=0.79){r.latched=true;r.latchedDirection=direction}
    return
  }
  // A quick chicane may spend less than 120 ms on a straight. Re-arm only
  // after both axles have sustained the opposite lateral force. Brief yaw
  // corrections or one loaded tyre returning from a kerb cannot qualify.
  const reversed=r.latched&&direction===-r.latchedDirection&&front*rear>0&&Math.min(r.front,r.rear)>=0.28
  r.reversalTime=reversed?r.reversalTime+dt:0
  if(r.reversalTime>=0.05-1e-9){r.latched=false;r.reversalTime=0}
  if(direction!==r.direction){r.above=r.axle=r.until=0;r.direction=direction}
  const axle=classify(delta,r.axle)
  if(axle!==r.axle){r.until=0;r.axle=axle}
  r.above=Math.min(0.024,r.above+dt)
  if(r.latched||r.above<0.024)return
  r.latched=true;r.latchedDirection=direction
  r.serial++
  r.until=sim.clock+0.095
  r.level=0.6+0.4*(high-0.58)/0.21
}

export function reserveActive(sim,serial){
  const r=sim.cornerReserve
  return !!(r&&r.serial===serial&&r.axle&&r.until>sim.clock&&r.until-sim.clock<=0.09500001&&ready(sim)&&!(sim.slip>0.085))
}
