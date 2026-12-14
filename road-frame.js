function gradeAhead(path,station){
  const index=Math.floor(station),fraction=station-index
  const grade=path.get(index).grade
  return grade+(path.get(index+1).grade-grade)*fraction
}

export function driverPitch(sim){
  const {speed,path,road,progress,yaw}=sim
  if(speed<=5)return 0
  const alignment=Math.cos(yaw-road.yaw)
  if(alignment<=.8)return 0
  const velocity=Math.min(1,(speed-5)/18),direction=Math.min(1,(alignment-.8)/.18)
  const travel=Math.min(32,9+speed*.32)/path.step,origin=progress/path.step
  const grade=(2*gradeAhead(path,origin+travel*.5)+gradeAhead(path,origin+travel))/3
  const change=Math.asin(grade)-Math.asin(road.grade)
  return .045*Math.tanh(change*9)*velocity**2*(3-2*velocity)*direction**2*(3-2*direction)
}

export function mountedCamera(view,root,body,high,back){
  view.position.set(0,high,back)
  view.quaternion.copy(root.quaternion)
  if(body){
    view.position.applyQuaternion(body.quaternion).add(body.position)
    view.quaternion.multiply(body.quaternion)
  }
  view.position.applyQuaternion(root.quaternion).add(root.position)
  view.rotateX(Math.atan2(.22-high,32+back))
}

export function fitWheelbase(frame,ground,index,position,yaw,car){
  const forward=Math.sin(yaw),right=Math.cos(yaw)
  const length=car.base/Math.sqrt(1+frame.forward**2)
  const front=car.wheels?.[0]?.[0]??car.width*.83,rear=car.wheels?.[1]?.[0]??car.width*.83
  const height=position.y-.008
  function sample(across,along){
    const east=position.x+right*across+forward*along
    const south=position.z+forward*across-right*along
    const baseline=height+frame.forward*along+frame.right*across
    const value=ground.deckHeight(index,east,south,baseline)
    return Math.abs(value-baseline)<.5?value:baseline
  }
  const leftFront=sample(-front/2,length/2),rightFront=sample(front/2,length/2)
  const leftRear=sample(-rear/2,-length/2),rightRear=sample(rear/2,-length/2)
  frame.forward=(rightFront+leftFront-leftRear-rightRear)/(2*length)
  frame.right=((rightFront-leftFront)/front+(rightRear-leftRear)/rear)*.5
  frame.pitch=Math.atan(frame.forward)
  frame.roll=Math.atan2(frame.right,Math.sqrt(1+frame.forward**2))
  position.y=(leftFront+rightFront+leftRear+rightRear)*.25+.008
  return frame
}

export function wheelDeckOffsets(root,ground,index,wheels,offsets){
  root.updateMatrix()
  const matrix=root.matrix.elements
  for(const wheel of wheels){
    const {x:across,z:along}=wheel.pivot.position
    const east=matrix[12]+matrix[0]*across+matrix[8]*along
    const south=matrix[14]+matrix[2]*across+matrix[10]*along
    const height=matrix[13]+matrix[1]*across+matrix[9]*along-.008
    const difference=ground.deckHeight(index,east,south,height)-height
    offsets[wheel.index]=Math.abs(difference)<.5?Math.max(-.085,Math.min(.085,difference*matrix[5])):0
  }
}

export function roadFrame(point,yaw,frame){
  const offset=yaw-point.yaw,cosine=Math.cos(offset),sine=Math.sin(offset)
  const grade=point.grade/Math.sqrt(Math.max(1e-8,1-point.grade**2))
  frame.forward=grade*cosine-point.bank*sine
  frame.right=-grade*sine-point.bank*cosine
  frame.pitch=Math.atan(frame.forward)
  frame.roll=Math.atan2(frame.right,Math.sqrt(1+frame.forward**2))
  return frame
}

export function contactPlane(path,car,pose,scale,along,across,slopes){
  const sine=Math.sin(pose.heading),cosine=Math.cos(pose.heading)
  const front=car.wheels?.[0]?.[0]??car.width*.83,rear=car.wheels?.[1]?.[0]??car.width*.83
  function ground(forward,right){
    const distance=pose.station+(forward*cosine-right*sine)/scale
    const side=pose.side+forward*sine+right*cosine
    const station=distance/path.step,index=Math.floor(station),fraction=station-index
    const first=path.get(index),next=path.get(index+1)
    return (first.y-side*first.bank)*(1-fraction)+(next.y-side*next.bank)*fraction
  }
  const leftFront=ground(car.base/2,-front/2),rightFront=ground(car.base/2,front/2)
  const leftRear=ground(-car.base/2,-rear/2),rightRear=ground(-car.base/2,rear/2)
  const height=(leftFront+rightFront+leftRear+rightRear)*.25
  const pitch=(leftFront+rightFront-leftRear-rightRear)/(2*car.base)
  const frontBank=(rightFront-leftFront)/front,rearBank=(rightRear-leftRear)/rear
  const roll=(frontBank+rearBank)*.5
  if(slopes){
    slopes.grade=pitch*cosine-roll*sine
    slopes.bank=pitch*sine+roll*cosine
    slopes.deckTwist=(frontBank-rearBank)*.5/Math.sqrt(1+pitch*pitch+roll*roll)
  }
  return height+pitch*(along*cosine+across*sine)+roll*(across*cosine-along*sine)
}
