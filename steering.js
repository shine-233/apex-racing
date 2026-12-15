const travel={F:360,P:480,G:540,R:540,C:720,H:720,S:810,D:900,E:900,U:900,B:900,X:900}
const special={11:720,23:360,24:360,26:1044,37:756,42:720,43:720,50:360}

export function steeringTravel(car){
  return special[car.id]??travel[car.type]??900
}

export function rearSteerRatio(car,speed){
  if(!car.rearSteer)return 0
  const [low,high]=car.rearSteer
  const transition=car.id===45?110:50
  const fraction=Math.max(0,Math.min(1,(Math.abs(speed)*3.6-30)/transition))
  return low+(high-low)*fraction*fraction*(3-2*fraction)
}

export function steeringLock(car){
  if(car.turnRadius){
    const effectiveBase=car.base/(1-rearSteerRatio(car,0))
    const centre=Math.sqrt(car.turnRadius**2-effectiveBase**2)-car.wheels[0][0]/2
    return Math.atan2(effectiveBase,centre)
  }
  return car.type==='F'?0.513:car.type==='R'?0.621:0.57
}

export function steeringAngle(car,steer){
  const fraction=Math.max(-1,Math.min(1,steer/steeringLock(car)))
  return -fraction*steeringTravel(car)*Math.PI/360
}
