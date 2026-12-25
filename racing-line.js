import {lanePreviewStation} from './race-traffic-geometry.js'

// Normalized free-running target shared by the rival planner and the
// braking guide. A car approaching on the inside travels a shorter arc.
export function racingLine(path,index,speed,station,side){
  const ahead=Math.round(lanePreviewStation(path,station,side,12+speed*0.67))
  const apex=path.get(index-2).curve+2*path.get(index).curve+path.get(index+2).curve
  const approach=path.get(ahead-2).curve+path.get(ahead+2).curve
  return Math.tanh(20*apex-22*approach)*0.74
}
