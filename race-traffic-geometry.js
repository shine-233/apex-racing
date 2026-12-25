// Physical lane lengths differ on either side of the apex, including during a rejoin.
export function laneScale(curve,side){
  const bend=Number.isFinite(curve)?curve:0
  const offset=Number.isFinite(side)?side:0
  return Math.max(.55,Math.min(1.45,1-bend*offset))
}

export function speedInLane(other,scale){
  const speed=Number.isFinite(other?.speed)?other.speed:0
  const lane=Number.isFinite(scale)&&scale>0?scale:1
  const source=Number.isFinite(other?.scale)&&other.scale>0?other.scale:1
  return speed*lane/source
}

// Player heading accumulates turns. Drive caches its cosine each physics step.
const alignedForQueue=Math.cos(.58)
const alignedForLapping=Math.cos(.35)
// A crawling queue still holds position under NEXT SLOW and SLOW 80.
export function movingInLane(driver){
  return driver.speed>.25&&(driver.headingCos??Math.cos(driver.heading))>alignedForQueue
}

// A neighbouring car is judged against the road sample under that car. This
// matters at tapers where two cars in one planning step can see different
// widths. Invalid samples stay outside the queue candidate.
export function withinRoad(side,width){
  return Number.isFinite(side)&&Number.isFinite(width)&&width>0&&Math.abs(side)<width
}

export function lappingHeading(driver){
  return (driver.headingCos??Math.cos(driver.heading??0))>=alignedForLapping
}

// Test the entire time interval when both cars can overlap longitudinally.
// A single point at arrival misses a lane change during the pass. Positive
// gap is ahead, positive relative speed means the other car moves forward
// relative to us. Positions and velocities are in the rejoining car's lane.
export function rejoinConflict(gap,relativeSpeed,reach,side,rejoin,sideSpeed,margin,speed){
  if(gap>reach&&relativeSpeed>=0||gap< -reach&&relativeSpeed<=0)return false
  const crossingTime=Math.min(1.25,margin/Math.min(3.67,.12+speed*.26))
  const horizon=1.25+crossingTime
  let entry=0,exit=horizon
  if(relativeSpeed!==0){
    const first=(-reach-gap)/relativeSpeed,last=(reach-gap)/relativeSpeed
    entry=Math.max(0,Math.min(first,last))
    exit=Math.min(horizon,Math.max(first,last))
  }
  if(entry>exit||entry>=horizon)return false
  const offset=side-rejoin
  const from=offset+sideSpeed*entry,to=offset+sideSpeed*exit
  const clearance=margin+.48
  return Math.min(from,to)<clearance&&Math.max(from,to)>-clearance
}

// A reset is infrequent, so integrate the sampled lane lengths between the
// candidate and each nearby car. A hairpin entry may be straight at one end
// and tightly curved at the other. The last interval can be a partial step.
export function recoveryLaneGap(path,index,centreGap,side){
  if(!side||!centreGap||!path||!(path.step>0)||!Number.isFinite(centreGap))return centreGap
  if(!Number.isFinite(index))index=0
  const direction=Math.sign(centreGap),step=path.step
  let remaining=Math.abs(centreGap),distance=0
  let scale=laneScale(path.get(index).curve??0,side)
  while(remaining>0){
    index+=direction
    const next=laneScale(path.get(index).curve??0,side)
    const length=Math.min(step,remaining)
    distance+=length*(scale+(next-scale)*.5*length/step)
    scale=next
    remaining-=length
  }
  return direction*distance
}

// A stationary reset candidate occupies the road immediately. The lane
// scale is at least .55, so distant cars need no route sampling at all.
export function recoverySweep(rival,car,centreGap,path,index){
  const sine=Math.abs(Math.sin(rival.heading)),cosine=Math.abs(Math.cos(rival.heading))
  const reach=car.length/2+longitudinalReach(car,sine,cosine)+1
  if(Math.abs(centreGap)*.55>reach+Math.abs(rival.speed)*.8)return null
  const span=car.width+lateralOverhang(car,sine,cosine)+.55
  const gap=recoveryLaneGap(path,index,centreGap,rival.side)
  let start=0,end=.8
  if(rival.speed){
    const a=(-reach-gap)/rival.speed,b=(reach-gap)/rival.speed
    start=Math.max(start,Math.min(a,b))
    end=Math.min(end,Math.max(a,b))
    if(start>end)return null
  }else if(Math.abs(gap)>reach)return null
  const drift=rival.sideSpeed||0
  const from=rival.side+drift*start,to=rival.side+drift*end
  return {start,end,side:rival.side,drift,span,left:Math.min(from,to)-span,right:Math.max(from,to)+span}
}

export function firstOverlap(sweep,side){
  if(!sweep||side<sweep.left||side>sweep.right)return Infinity
  const {start,drift,span}=sweep
  if(!drift)return Math.abs(sweep.side-side)>=span?Infinity:start
  return Math.max(start,(side-sweep.side-Math.sign(drift)*span)/drift)
}

// Only needed when all five preferred reset positions are occupied. Merge
// the swept lateral intervals and take the midpoint of the widest free gap.
// Leave an extra centimetre per flank to keep clear of touching endpoints.
export function openRecoveryLane(sweeps,left,right){
  sweeps.sort((a,b)=>a.left-b.left)
  let cursor=left,widest=.02,chosen
  for(const sweep of sweeps){
    if(sweep.right<=cursor)continue
    if(sweep.left>=right)break
    if(sweep.left-cursor>widest){
      widest=sweep.left-cursor
      chosen=(cursor+sweep.left)*.5
    }
    cursor=Math.max(cursor,sweep.right)
    if(cursor>=right)return chosen
  }
  return right-cursor>widest?(cursor+right)*.5:chosen
}

// A quick pass can start and finish between the current position and the
// 550 ms forecast. Keep the larger immediate buffer but apply the forecast
// buffer to the entire signed gap segment, including a change of order.
export function adjacentDuringPass(gap,closing,length){
  if(Math.abs(gap)<length+1.5)return true
  const future=gap-closing*.55
  return gap>0?future<length+1:future> -length-1
}

// Each vehicle contributes its own projected half span. Reuse the heading
// sample used by contact resolution rather than estimating it from steering.
export function lateralOverhang(car,sine,cosine){
  const length=Number.isFinite(car?.length)?Math.max(0,car.length):0
  const width=Number.isFinite(car?.width)?Math.max(0,car.width):0
  const lateral=Number.isFinite(sine)?Math.abs(sine):0
  const forward=Number.isFinite(cosine)?Math.abs(cosine):1
  return (lateral*length+(forward-1)*width)/2
}

export function longitudinalReach(car,sine,cosine){
  const length=Number.isFinite(car?.length)?Math.max(0,car.length):0
  const width=Number.isFinite(car?.width)?Math.max(0,car.width):0
  const lateral=Number.isFinite(sine)?Math.abs(sine):0
  const forward=Number.isFinite(cosine)?Math.abs(cosine):1
  return (forward*length+lateral*width)/2
}

// Follow a constant offset through a short preview. The lane scale varies
// linearly between samples. Invert the trapezoid area in the last segment
// using the stable root, including constant curvature and fractional starts.
export function lanePreviewStation(path,station,side,metres){
  const step=path.step
  const preview=Number.isFinite(metres)&&step>0?metres/step:0
  if(!Number.isFinite(station))return preview
  if(!side||!Number.isFinite(side)||!(preview>0))return station+preview
  let index=Math.floor(station),fraction=station-index
  let scale=laneScale(path.get(index).curve??0,side)
  let remaining=preview
  while(remaining>0){
    const next=laneScale(path.get(index+1).curve??0,side)
    const delta=next-scale,start=scale+delta*fraction
    const span=(1-fraction)*(start+next)*.5
    if(remaining<=span){
      const end=Math.sqrt(start*start+2*delta*remaining)
      return index+fraction+2*remaining/(start+end)
    }
    remaining-=span
    index++
    fraction=0
    scale=next
  }
  return index
}

// Track curvature is fixed after route creation. Store the integrated turn
// once per path so a longer view never skips a short bend between samples.
// The weak key releases the table with the old course on track changes.
const approachTurns=new WeakMap()
function courseTurns(path){
  let turns=approachTurns.get(path)
  if(turns)return turns
  const count=path.count,curve=new Float64Array(count+1),area=new Float64Array(count+1)
  let peak=0
  for(let index=0;index<count;index++){
    curve[index]=path.get(index).curve??0
    peak=Math.max(peak,Math.abs(curve[index]))
  }
  curve[count]=curve[0]
  const blockPeak=new Float64Array(Math.ceil(count/32))
  for(let index=0;index<count;index++){
    area[index+1]=area[index]+.5*(curve[index]+curve[index+1])
    const block=Math.floor(index/32)
    blockPeak[block]=Math.max(blockPeak[block],Math.abs(curve[index]),Math.abs(curve[index+1]))
  }
  turns={count,curve,area,peak,blockPeak}
  approachTurns.set(path,turns)
  return turns
}

function turnAt({count,curve,area},station){
  const knot=Math.floor(station),fraction=station-knot
  const lap=Math.floor(knot/count),index=knot-lap*count
  const start=curve[index],delta=curve[index+1]-start
  return lap*area[count]+area[index]+fraction*(start+.5*delta*fraction)
}

// Tight bends can hit the lane-scale clamp on one or more samples. In
// that case integrate the clamped scales, including partial end segments.
function tightTurnDistance({curve,count,area,blockPeak},station,side,steps){
  const knot=Math.floor(station),offset=Math.abs(side)
  let index=knot-Math.floor(knot/count)*count,fraction=station-knot
  let total=0
  while(steps>0){
    // A single hairpin may set the peak for a long circuit. Skip whole
    // blocks when both endpoints of every segment stay within the clamp.
    const block=Math.floor(index/32)
    const end=Math.min(count,(block+1)*32)
    if(fraction===0&&steps>=end-index&&offset*blockPeak[block]<=.45){
      total+=(end-index)-side*(area[end]-area[index])
      steps-=end-index
      index=end===count?0:end
      continue
    }
    let start=laneScale(curve[index],side)
    while(steps>0&&index<end){
      const next=laneScale(curve[index+1],side)
      const span=Math.min(1-fraction,steps)
      total+=span*(start+(next-start)*(fraction+.5*span))
      steps-=span
      start=next
      index++
      fraction=0
    }
    if(index===count)index=0
  }
  return total
}

// The marshal post reports distance along the centreline. Integrate the
// offset-lane metric along the same interval, including across start/finish.
export function slowApproachDistance(path,progress,side,metres,finish){
  if(!Number.isFinite(progress)||Number.isNaN(finish))return Infinity
  if(!Number.isFinite(metres)||metres>=finish-progress-Number.EPSILON*path.track.length*8)return Infinity
  if(!(metres>0)||!side||!(path.step>0))return metres
  const station=progress/path.step,steps=metres/path.step
  if(Number.isInteger(path.count)&&path.count>0){
    const turns=courseTurns(path)
    if(Math.abs(side)*turns.peak>.45)return path.step*tightTurnDistance(turns,station,side,steps)
    return metres-side*path.step*(turnAt(turns,station+steps)-turnAt(turns,station))
  }
  // Partial route adapters in archived scenarios may omit the sample count.
  const count=Math.min(12,Math.max(1,Math.ceil(steps))),stride=steps/count
  let sum=0
  for(let sample=0;sample<count;sample++){
    const point=station+(sample+.5)*stride,index=Math.floor(point)
    const a=laneScale(path.get(index).curve??0,side)
    const b=laneScale(path.get(index+1).curve??0,side)
    sum+=a+(b-a)*(point-index)
  }
  return metres*(sum/count)
}

// Number of sample points reached from a fractional station, measured
// along the current lane. Reuse the previous two bracketing distances
// whenever a conservative bound proves that neither has been crossed.
export function cityPreviewEnd(path,station,side,look,cache){
  const start=Number.isFinite(station)?station:0
  const offset=Number.isFinite(side)?side:0
  const base=Math.floor(start),step=path.step
  if(!(step>0)||!Number.isFinite(look)||look<=0)return 0
  if(cache.base===base&&cache.path===path){
    // Movement of the start is bounded by the largest possible lane scale.
    // Lateral motion changes each scale by at most |curvature| * |delta|.
    const motion=Math.abs(start-cache.station)*step*1.45
    const error=motion+Math.abs(offset-cache.side)*cache.curvature
    if(cache.lower+error<=look&&cache.upper-error>look)return cache.count
  }
  let index=base,fraction=start-base,lower=0,upper=0,curvature=0
  let from=path.get(index).curve??0
  while(upper<=look){
    lower=upper
    const to=path.get(++index).curve??0
    const a=laneScale(from,offset),b=laneScale(to,offset)
    upper+=step*(1-fraction)*(a+(b-a)*fraction+b)*.5
    curvature+=step*Math.max(Math.abs(from),Math.abs(to))
    fraction=0
    from=to
  }
  cache.path=path
  cache.base=base
  cache.station=start
  cache.side=offset
  cache.curvature=curvature
  cache.lower=lower
  cache.upper=upper
  cache.count=index-base-1
  return cache.count
}

// Predict only outward travel before lateral velocity is arrested. The
// finite preview caps the extrapolation on gravel or low grip surfaces.
export function outwardDrift(velocity,acceleration){
  if(!(velocity>0))return 0
  const rate=Math.max(0,acceleration)
  const time=rate>0?Math.min(.55,velocity/rate):.55
  return time*(velocity-.5*rate*time)
}

// First place at which a linearly tapering wall reaches the occupied strip.
// Negative shift means clearance. Existing encroachment starts at the nose.
export function taperEntry(previousShift,shift,start,end){
  if(previousShift>=0)return start
  if(!(shift>0))return Infinity
  return start+(end-start)*(-previousShift)/(shift-previousShift)
}

// A parallel wall may already be closer than the desired buffer. An inward
// steering command allows a crawl along that wall, keeping the actual car
// envelope intact. A new taper still takes priority over this allowance.
export function parallelWallAllowance(shift,buffer,drift,yieldLane,inward){
  if(yieldLane||drift>0||!inward||shift<=0)return 0
  return Math.min(buffer,shift)
}

// Keep the original minimum nose-to-tail buffer when a car is spinning.
// At modest yaw a front corner reaches further than the centre of the nose.
export function longitudinalOverhang(car,sine,cosine){
  return Math.max(0,longitudinalReach(car,sine,cosine)-car.length/2)
}

export function trafficLength(car,driver,other){
  const length=Number.isFinite(car?.length)?Math.max(0,car.length):0
  const first=Number.isFinite(driver?.extraLength)?Math.max(0,driver.extraLength):0
  const second=Number.isFinite(other?.extraLength)?Math.max(0,other.extraLength):0
  return length+first+second
}

// Read the leader's braking at the start of the step, before any driver
// chooses a new throttle position. Only project slowing over the follower's
// response window. The existing headway already covers distance travelled.
export function followingPace(leader,pace,scale,reaction){
  if(!(pace>0))return 0
  const rate=leader.planningAcceleration
  if(!(rate<0)||!Number.isFinite(rate)||!(reaction>0))return pace
  const response=Math.min(.45,reaction)
  return Math.max(0,pace+Math.max(-18,rate)*scale/leader.scale*response)
}

// Projected forward speed already includes heading and lateral velocity.
// Use successive physics samples rather than the player's dashboard units.
// Do not interpret a respawn, replay jump or invalid sample as hard braking.
export function samplePlayerAcceleration(player,clock,reset,dt){
  const previous=player.brakeSample
  const elapsed=clock-previous?.clock
  // recordContact increments this for walls and other cars even with damage
  // off. Wall impulses precede this sample, car impulses follow it. Comparing
  // serials rejects only the pair of readings spanning the velocity jump.
  const contact=player.damage?.contact?.serial??0
  const usable=previous&&previous.reset===reset&&previous.contact===contact&&Number.isFinite(previous.speed)&&
    Number.isFinite(player.speed)&&dt>0&&elapsed>0&&elapsed<=.1&&
    Math.abs(elapsed-dt)<=Math.max(1e-7,dt*.02)
  const value=usable?(player.speed-previous.speed)/elapsed:0
  const sample=previous??(player.brakeSample={})
  sample.speed=player.speed
  sample.clock=clock
  sample.reset=reset
  sample.contact=contact
  return value
}


// Preserve the same bumper clearance for lateral forecasts and braking.
export const followingClearance=.67

// A leader cutting across a clear lane can enter the bumper envelope before
// the next reaction. Require observed motion toward us, including our own
// lateral drift. The same 1.3 m travel cap as the lane planner prevents a
// sideways spin from blocking the whole straight. Stop forecasting once
// the faster car has fully cleared the other car longitudinally.
export function cuttingIn(across,margin,driver,other,reaction,gap,closing,length){
  const direction=Math.sign(across)
  const incoming=-direction*other.planningVelocity
  if(!(incoming>0)||!(reaction>0)||!(gap>0))return false
  let time=Math.min(.45,reaction)
  if(closing>0)time=Math.min(time,(gap+length)/closing)
  // If we drift away faster than the leader moves in, the gap never shrinks.
  // Check the leader's travel cap as well as the end of the window. The
  // minimum clearance can occur there when both cars drift the same way.
  const drift=direction*driver.planningVelocity
  if(!(incoming+drift>0)||!Number.isFinite(incoming)||!Number.isFinite(drift))return false
  if(drift<0)time=Math.min(time,1.3/incoming)
  const travel=Math.min(1.3,incoming*time)+Math.min(1.3,drift*time)
  const offset=Math.abs(across)
  if(offset-margin+1e-8>=travel)return false
  // A spinning car can also leave on the opposite side before we arrive.
  // Measure exit from the actual velocity, keeping the capped travel only
  // for deciding whether to react to a car several lanes away. If it will
  // still be in our path at the horizon, retain the normal braking preview.
  const exit=(offset+margin)/(incoming+drift)
  if(exit<Math.min(.45,reaction)){
    const buffer=length+followingClearance+driver.speed*reaction
    // Measure only the actual crossing interval. Against a reversing car
    // the closing rate already contains its full opposing speed.
    if(gap-Math.max(0,closing)*exit>buffer+1e-8)return false
  }
  return true
}

// space already excludes the follower's reaction distance and bumper gap.
// An oncoming car at speed u also advances during reaction and the v/a
// seconds we need to stop. Solve v² + 2uv = 2a(space - u*reaction) with
// the stable positive root for very small remaining distances.
export function oncomingLimit(space,pace,reaction,deceleration){
  const incoming=Math.max(0,-pace)
  const remaining=space-incoming*reaction
  if(!(remaining>0)||!(deceleration>0))return 0
  const energy=2*deceleration*remaining
  return energy/(Math.sqrt(incoming*incoming+energy)+incoming)
}

// A local yellow ordinarily holds the current line. Release that lateral
// constraint for an obstacle in the way. The stationary-car preview stays
// unchanged. For an oncoming obstruction include the distance it covers
// during the lane planner's existing 1.26 s horizon, without allowing a
// vehicle on a clear parallel lane to break up the queue.
export function blockedQueueLane(driver,other,car,gap,length){
  if(!(gap>-length))return false
  const margin=car.width+driver.extraWidth+.5+(other.extraWidth||0)
  if(!(Math.abs(driver.side-other.side)<margin))return false
  const stationaryReach=length+12+driver.speed*1.7
  if(gap<stationaryReach)return true
  if(!(other.speed<0))return false
  const closing=driver.speed-speedInLane(other,driver.scale)
  return gap<length+6+driver.speed*.55+closing*1.26
}
