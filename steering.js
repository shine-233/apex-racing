const travel={F:360,P:480,G:540,R:540,C:720,H:720,S:810,D:900,E:900,U:900,B:900,X:900}
const special={11:720,23:360,24:360,42:720,43:720,50:360}

export function steeringTravel(car){
  return special[car.id]??travel[car.type]??900
}

export function steeringLock(car){
  return car.type==='F'?0.513:car.type==='R'?0.621:0.57
}

export function steeringAngle(car,steer){
  const fraction=Math.max(-1,Math.min(1,steer/steeringLock(car)))
  return -fraction*steeringTravel(car)*Math.PI/360
}
