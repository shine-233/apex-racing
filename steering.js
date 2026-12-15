const travel={F:360,P:480,G:540,R:540,C:720,H:720,S:810,D:900,E:900,U:900,B:900,X:900}
const special={11:720,23:360,24:360,26:1044,37:756,42:720,43:720,50:360}

export function steeringTravel(car){
  return special[car.id]??travel[car.type]??900
}

export function rearSteerRatio(car,speed){
  if(!car.rearSteer)return 0
  const [low,high]=car.rearSteer
  const start=car.id===29?50:30
  const end=car.id===45?140:80
  const fraction=Math.max(0,Math.min(1,(Math.abs(speed)*3.6-start)/(end-start)))
  return low+(high-low)*fraction*fraction*(3-2*fraction)
}

export function rearTangent(car,front,ratio){
  if(!car.rearLock||!front)return front*ratio
  const limit=Math.tan(car.rearLock)
  const span=car.wheels[1][0]/(2*car.base)
  const maximum=limit*(1-span*Math.abs(front))/(1-span*limit*Math.sign(ratio))
  return Math.sign(front*ratio)*Math.min(Math.abs(front*ratio),maximum)
}

export function frontTangent(car,curve,ratio){
  const turn=curve*car.base
  const front=turn/(1-ratio)
  if(!car.rearLock||!ratio)return front
  const inner=Math.max(0,1-Math.abs(curve)*car.wheels[1][0]/2)
  const maximum=Math.tan(car.rearLock)*inner
  return Math.abs(front*ratio)<=maximum?front:turn+Math.sign(front*ratio)*maximum
}

export function steeringLock(car){
  if(car.turnRadius){
    if(car.rearLock){
      const slope=Math.tan(car.rearLock)
      const length=car.base+slope*(car.wheels[0][0]+car.wheels[1][0])/2
      const outside=(slope*length+Math.sqrt((1+slope*slope)*car.turnRadius**2-length*length))/(1+slope*slope)
      return Math.atan2(length-slope*outside,outside-car.wheels[0][0]/2)
    }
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
