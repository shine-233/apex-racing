import {eventLaps} from './race-format.js'

// The advance board can precede the finish while the actual zone belongs
// to the next lap. Keep unknown distances conservative for older snapshots.
export function slowQueueActive(sim,progress,metres,trackLength=sim.path?.track?.length??sim.track?.length){
  if(metres===0)return true
  if(sim.slowZoneDistance?.(progress,true)!==0)return false
  if(sim.settings?.race===false||!(trackLength>0))return true
  const distance=metres??sim.slowZoneDistance(progress)
  if(!Number.isFinite(distance)||distance<=0)return true
  return distance<eventLaps(sim)*trackLength-progress-Number.EPSILON*trackLength*8
}
