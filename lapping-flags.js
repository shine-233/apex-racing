import {slowQueueActive} from './slow-queue.js'
export {slowQueueActive}
import {laneScale} from './race-traffic-geometry.js'
import {blueFlagGap} from './lap-results.js'
import {eventLaps} from './race-format.js'

function playerSpeedAlongTrack(sim){
  if(!Number.isFinite(sim.yaw)||!Number.isFinite(sim.road?.yaw))return sim.speed
  const angle=sim.yaw-sim.road.yaw
  return sim.speed*Math.cos(angle)-(Number.isFinite(sim.lat)?sim.lat:0)*Math.sin(angle)
}

// Race progress and blue flag distances are in centreline metres. As in
// Drive.updateOpponents, an inside lane covers less road per metre of progress.
function progressRate(car,player=false){
  const speed=player?playerSpeedAlongTrack(car):car.speed
  const curve=car.road?.curve
  const scale=Number.isFinite(curve)&&Number.isFinite(car.side)?laneScale(curve,car.side):
    !player&&Number.isFinite(car.scale)&&car.scale>0?car.scale:1
  return speed/scale
}

// Index -1 represents the player. Panel flags use the closing car's speed
// and final crossing distance for any pair of drivers.
export function blueFlagPair(sim,first,second,length){
  const a=first===-1?sim:sim.rivals?.[first],b=sim.rivals?.[second]
  if(!a||!b||a.finished||b.finished)return
  const aDistance=first===-1?a.progress:a.distance,bDistance=b.distance
  const aYields=aDistance<bDistance
  const aSpeed=progressRate(a,first===-1),bSpeed=progressRate(b)
  const passingSpeed=aYields?bSpeed:aSpeed
  const yieldingSpeed=aYields?aSpeed:bSpeed
  if(!Number.isFinite(passingSpeed)||!Number.isFinite(yieldingSpeed)||passingSpeed<yieldingSpeed-.2)return
  const remaining=eventLaps(sim)*length-Math.max(aDistance,bDistance)
  const gap=blueFlagGap(Math.abs(bDistance-aDistance),passingSpeed,length,remaining)
  if(Number.isFinite(gap))return aYields?first:second
}

// The map ranks eligible lap leaders by proximity to the player.
export function playerBlueFlagGap(sim,index,length){
  if(blueFlagPair(sim,-1,index,length)!==-1||blueFlagSuppressed(sim,-1,index,length))return Infinity
  const rival=sim.rivals[index]
  const remaining=eventLaps(sim)*length-rival.distance
  return blueFlagGap(rival.distance-sim.progress,progressRate(rival),length,remaining)
}

// A car in a caution sector must not be asked to complete a lapped pass. The
// existing caution callback is queried for both cars so local yellow sectors
// keep blue flags active elsewhere on the circuit.
export function blueFlagSuppressed(sim,first,second,length){
  const caution=typeof sim.cautionAt==='function'?sim.cautionAt:null
  const slow=typeof sim.slowZoneDistance==='function'?sim.slowZoneDistance:null
  if(!caution&&!slow)return false
  for(const index of [first,second]){
    const car=index===-1?sim:sim.rivals?.[index]
    if(!car||car.finished)continue
    const progress=index===-1?sim.progress:car.distance
    if(caution){
      const flag=caution(progress,car.speed,sim.clock)
      if(flag==='yellow'||flag==='doubleYellow'||flag==='fullCourse')return true
    }
    if(slow&&slowQueueActive(sim,progress,undefined,length))return true
  }
  return false
}
