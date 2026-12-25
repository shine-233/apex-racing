import {lappingHeading,speedInLane,trafficLength} from './race-traffic-geometry.js'

// The race distance distinguishes a lapping pass from a fight for position.
// Signed gaps come from the same wrapped centreline samples as collision avoidance.
export function lappingTraffic(driver,traffic,gaps,car,length,finish,accept){
  if(driver.finished||driver.speed<6||driver.distance<0||Math.abs(driver.side)>driver.room+.1)return -1
  let slot=-1,soonest=Infinity
  for(let i=0;i<traffic.length;i++){
    const other=traffic[i]
    if(other===driver||other.finished||other.speed<6||other.distance>=finish)continue
    const lead=other.distance-driver.distance,gap=gaps[i]
    if(lead<length*.75||Math.abs(gap)>length*.25||Math.abs(other.side)>driver.room+.35)continue
    if(!lappingHeading(other))continue
    const distance=-gap*driver.scale
    if(other.distance-gap>=finish)continue
    const pairLength=trafficLength(car,driver,other)
    const retained=driver.lappingSlot===i
    if(retained&&distance<=pairLength+1&&distance>=-pairLength-2){
      if(!accept||accept(i))return i
      continue
    }
    if(distance<=0)continue
    // Convert centreline speed into the yielding lane before comparing
    // metres of headway, since the two arcs have different lengths.
    const passingRate=speedInLane(other,driver.scale)
    const closing=passingRate-driver.speed
    if(closing<(retained?-.2:.65))continue
    // Use the blue flag's 1.2 s proximity window. A fast closing car also
    // needs time for the existing steering rate limit to move us aside.
    const reach=Math.max(8*driver.scale,passingRate*1.2,Math.min(108,closing*3.4+pairLength))
    if(distance>reach+(retained?5:0)||accept&&!accept(i))continue
    if(retained)return i
    const time=Math.max(0,distance-pairLength)/closing
    if(time<soonest){slot=i;soonest=time}
  }
  return slot
}

// Stay on the same side of the approaching car. Once the fast car has made
// its choice, a late change across its nose is worse than holding the line.
export function lappingSide(driver,other,car,gap,line,wet){
  const pairLength=trafficLength(car,driver,other)
  const separation=driver.side-other.side
  const clearance=car.width+(driver.extraWidth||0)+(wet?.72:.56)+(other.extraWidth||0)
  const prior=driver.lappingSide||0
  const committed=Math.abs(separation)>.32*car.width||-gap<pairLength+1
  // A fast car can already be moving out to pass before its centre leaves
  // our wake. Give its intended lane room, without reacting to small corrections
  // or switching sides once committed. Gap is measured in the yielding lane.
  const closing=speedInLane(other,driver.scale)-driver.speed
  const horizon=closing>0?Math.min(.65,Math.max(0,-gap-pairLength)/closing):0
  const drift=(other.planningVelocity??other.sideSpeed??0)-(driver.planningVelocity??driver.sideSpeed??0)
  const projected=separation-drift*horizon
  const movingOut=horizon>0&&Math.abs(drift)>.48&&Math.abs(projected)>.32*car.width
  const preferred=Math.sign(driver.side-line*driver.room)||Math.sign(driver.lane)||1
  const side=prior||(committed?Math.sign(separation)||preferred:movingOut?Math.sign(projected):preferred)
  if(driver.room-side*other.side>=clearance)return side
  if(!committed&&!prior&&!movingOut&&driver.room+side*other.side>=clearance)return -side
  return 0
}
