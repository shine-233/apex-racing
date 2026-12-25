import {MathUtils} from 'three'

const {clamp,smoothstep,lerp}=MathUtils

function roadHeight(path,station){
  const row=station/path.step,index=Math.floor(row)
  const a=path.get(index)?.y,b=path.get(index+1)?.y
  return lerp(a,b,row-index)
}

// Base vehicle orientation already follows road grade. Correct only for the
// difference between nearby grade and the grade farther along the beam.
export function headlightGradeCorrection(path,station,forwardX,forwardZ){
  const step=path?.step
  if(!Number.isFinite(station)||!(step>0)||typeof path.get!=='function')return 0
  const index=Math.round(station/step),behind=path.get(index-1),ahead=path.get(index+1)
  if(!behind||!ahead)return 0
  const dx=ahead.x-behind.x,dz=ahead.z-behind.z
  const length=Math.hypot(dx,dz)*Math.hypot(forwardX,forwardZ)
  if(!(length>.001))return 0
  const alignment=(dx*forwardX+dz*forwardZ)/length
  // No auto aiming when the car is substantially sideways to the track.
  const weight=smoothstep(Math.abs(alignment),.58,.91)
  if(!weight)return 0
  const sign=Math.sign(alignment)
  const here=roadHeight(path,station)
  const near=(roadHeight(path,station+sign*4)-here)/4
  const far=(roadHeight(path,station+sign*24)-here)/24
  // Drop the lamps toward a downhill transition. Raise them only slightly
  // as the road climbs, preserving the dipped direction on the local grade.
  return Number.isFinite(far-near)?clamp((far-near)*.8,-.033,.012)*weight:0
}

// Steer the beam with the loaded front tyres. At high speed keep the light
// closer to the chassis axis, especially if the front axle is sliding.
export function headlightTurn(driver){
  const speed=driver.speed
  if(driver.reversing||!Number.isFinite(speed)||speed<=1)return 0
  let turn=0,slip=0,count=0
  for(let i=0;i<2;i++){
    const wheel=driver.wheels?.[i]
    if(!Number.isFinite(wheel?.steer)||wheel.airborne||wheel.load<=0)continue
    turn+=wheel.steer
    if(Number.isFinite(wheel.slipAngle))slip+=Math.abs(wheel.slipAngle)
    count++
  }
  if(count){turn/=count;slip/=count}
  else if(driver.wheels?.length>=2)return 0
  else turn=Number.isFinite(driver.steer)?driver.steer:0
  const rolling=smoothstep(speed,1,6),highSpeed=smoothstep(speed,20,55)
  const frontGrip=1-smoothstep(slip,.13,.39)
  return clamp(turn*.24,-.085,.085)*rolling*(1-.62*highSpeed)*frontGrip
}

// Slopes in vehicle coordinates, per metre in the forward direction.
export function dippedHeadlightAim(target,path,station,forward,driver,bodyPitch){
  return target.set(headlightTurn(driver),-.027+clamp(bodyPitch*.28,-.013,.013)+
    headlightGradeCorrection(path,station,forward.x,forward.z))
}
