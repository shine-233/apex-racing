function laneGrade(path,index,grade,side){
  const slope=grade/Math.sqrt(Math.max(1e-8,1-grade**2))
  if(!side)return slope
  const first=path.get(index-2),last=path.get(index+2)
  const east=last.x-first.x,south=last.z-first.z
  const length=Math.hypot(east+side*(last.rx-first.rx),south+side*(last.rz-first.rz))
  if(!(length>1e-4))return slope
  return (slope*Math.hypot(east,south)-side*((last.bank??0)-(first.bank??0)))/length
}

function pitchAhead(path,station,alignment,across,side){
  const index=Math.floor(station),fraction=station-index
  const first=path.get(index),next=path.get(index+1)
  const slope=laneGrade(path,index,first.grade,side)*(1-fraction)+laneGrade(path,index+1,next.grade,side)*fraction
  const bank=(first.bank??0)*(1-fraction)+(next.bank??0)*fraction
  return Math.atan(slope*alignment-bank*across)
}

export function driverPitch(sim,bodyPitch){
  const {speed,path,road,progress,yaw}=sim
  if(speed<=5||sim.reversing)return 0
  const alignment=Math.cos(yaw-road.yaw),across=Math.sin(yaw-road.yaw)
  const lateral=sim.lat??0,along=speed*alignment-lateral*across
  const heading=along/Math.hypot(speed,lateral)
  const forward=Math.min(speed,along),facing=Math.min(alignment,heading)
  if(forward<=5||facing<=.8)return 0
  const velocity=Math.min(1,(forward-5)/18),direction=Math.min(1,(facing-.8)/.18)
  const side=sim.side??0,scale=Math.max(.5,1-(road.curve??0)*side)
  const travel=Math.min(32,9+forward*.32)*heading/(path.step*scale),origin=progress/path.step
  const near=pitchAhead(path,origin+travel*.5,alignment,across,side)
  const far=pitchAhead(path,origin+travel,alignment,across,side)
  const current=bodyPitch??Math.atan(road.grade*alignment/Math.sqrt(Math.max(1e-8,1-road.grade**2))-(road.bank??0)*across)
  const change=(2*near+far)/3-current
  return .045*Math.tanh(change*9)*velocity**2*(3-2*velocity)*direction**2*(3-2*direction)
}

const hoodPanels=new WeakMap()
let bumperProbe,mountUp,mountOrigin,mountInverse

function panelCeiling(geometry,back){
  const {position}=geometry.attributes
  const cached=hoodPanels.get(geometry)
  if(cached?.position===position&&cached.version===position.version&&cached.back===back)return cached.ceiling
  const vertices=position.array,indices=geometry.index?.array
  const count=indices?.length??position.count
  let ceiling=-Infinity
  for(let start=0;start+2<count;start+=3){
    const first=3*(indices?indices[start]:start),second=indices?3*indices[start+1]:first+3,last=indices?3*indices[start+2]:first+6
    if(Math.min(vertices[first+2],vertices[second+2],vertices[last+2])>back+.18||Math.max(vertices[first+2],vertices[second+2],vertices[last+2])<back-.25)continue
    if(Math.min(vertices[first],vertices[second],vertices[last])>.4||Math.max(vertices[first],vertices[second],vertices[last])<-.4)continue
    ceiling=Math.max(ceiling,vertices[first+1],vertices[second+1],vertices[last+1])
  }
  hoodPanels.set(geometry,{position,version:position.version,back,ceiling})
  return ceiling
}

function hoodHeight(view,body,high,back,steady){
  let ceiling=-Infinity
  for(const mesh of body.children){
    if(!mesh.isMesh||mesh.isInstancedMesh||!mesh.visible)continue
    ceiling=Math.max(ceiling,panelCeiling(mesh.geometry,back))
  }
  if(!Number.isFinite(ceiling))return high
  const {near,aspect,fov}=view
  const halfHeight=near*Math.tan(fov*Math.PI/360)/(view.zoom??1)
  const clearance=ceiling+halfHeight+.025
  if(!steady)return Math.max(high,clearance)
  const inverse=(mountInverse??=body.quaternion.clone()).copy(body.quaternion).invert()
  const up=(mountUp??=body.position.clone()).set(0,1,0).applyQuaternion(body.quaternion)
  const origin=(mountOrigin??=body.position.clone()).set(0,high,back).sub(body.position).applyQuaternion(inverse)
  const margin=halfHeight*aspect*Math.abs(up.x)+near*Math.abs(up.z)
  return high+Math.max(0,clearance+margin-origin.y)/Math.max(.5,up.y)
}

function roadLift(ground,index,point){
  const height=ground.surfaceHeight(index,point.x,point.z,NaN)
  const rise=height-point.y
  return Number.isFinite(height)&&rise<.5?rise+.012:-Infinity
}

function clearRoad(view,ground,index){
  const {position,quaternion,near,aspect,fov}=view
  const halfHeight=near*Math.tan(fov*Math.PI/360)/(view.zoom??1)
  const halfWidth=halfHeight*aspect
  const divisions=Math.max(1,Math.min(8,Math.ceil(halfWidth/.035)))
  const probe=bumperProbe??=position.clone()
  let lift=roadLift(ground,index,position)
  for(let side=-divisions;side<=divisions;side++){
    probe.set(side*halfWidth/divisions,-halfHeight,-near).applyQuaternion(quaternion).add(position)
    lift=Math.max(lift,roadLift(ground,index,probe))
  }
  if(lift>-.15){
    const halfDivisions=Math.ceil(divisions/2)
    for(let side=-halfDivisions;side<=halfDivisions;side++){
      probe.set(side*halfWidth/(2*halfDivisions),-halfHeight*.5,-near*.5).applyQuaternion(quaternion).add(position)
      lift=Math.max(lift,roadLift(ground,index,probe))
    }
  }
  position.y+=Math.max(0,lift)
}

export function mountedCamera(view,root,body,high,back,ground,index,steady=false){
  const height=ground&&body?.children&&root.visible?hoodHeight(view,body,high,back,steady):high
  view.position.set(0,height,back)
  view.quaternion.copy(root.quaternion)
  if(body&&!steady){
    view.position.applyQuaternion(body.quaternion).add(body.position)
    view.quaternion.multiply(body.quaternion)
  }
  view.position.applyQuaternion(root.quaternion).add(root.position)
  view.rotateX(Math.atan2(.22-high,32+back))
  if(ground)clearRoad(view,ground,index)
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
