function laneGrade(path,index,grade=0,side){
  const slope=grade/Math.sqrt(Math.max(1e-8,1-grade**2))
  if(!side)return slope
  const first=path.get(index-2),last=path.get(index+2)
  const east=last.x-first.x,south=last.z-first.z
  const length=Math.hypot(east+side*(last.rx-first.rx),south+side*(last.rz-first.rz))
  if(!(length>1e-4))return slope
  return (slope*Math.hypot(east,south)-side*((last.bank??0)-(first.bank??0)))/length
}

let sight

function lensBounds(view,bounds){
  const projection=view.projectionMatrix?.elements
  const perspective=projection?.[11]===-1&&projection[0]>0&&projection[5]>0
  bounds.height=perspective?1/projection[5]:Math.tan(view.fov*Math.PI/360)/(view.zoom??1)
  bounds.width=perspective?1/projection[0]:bounds.height*view.aspect
  bounds.centerX=perspective?projection[8]:0
  bounds.centerY=perspective?projection[9]:0
  bounds.near=view.near??0
  return bounds
}

function driverSight(view,offset,lift,reach,tilt){
  if(!view?.position||!view.quaternion||!(view.aspect>0&&view.fov>0))return
  sight??={point:view.position.clone(),origin:view.position.clone(),inverse:view.quaternion.clone(),rows:[]}
  sight.origin.set(offset,lift,reach).applyQuaternion(view.quaternion).add(view.position)
  sight.inverse.copy(view.quaternion).invert()
  sight.cosine=Math.cos(tilt);sight.sine=Math.sin(tilt)
  return lensBounds(view,sight)
}

function sightClearance(gap,margin){
  const weight=Math.max(0,Math.min(1,(gap+margin)/(2*margin)))
  return weight*weight*(3-2*weight)
}

function sightRows(path,frame,station){
  const {origin,rows,base}=frame
  const count=Math.ceil(station)-base+1
  while(frame.count<count){
    const index=frame.count++
    const row=path.get(base+index)
    const section=rows[index]??={}
    const east=row.x-origin.x,south=row.z-origin.z
    section.east=east;section.south=south
    section.rx=row.rx;section.rz=row.rz
    section.forward=east*row.rz-south*row.rx
    section.side=east*row.rx+south*row.rz
    section.width=row.width??path.track?.width??Infinity
    section.bank=row.bank??0
    section.altitude=row.y-origin.y
    section.left=(row.wallInsetLeft??row.railInsetLeft??0)-section.width-5.52
    section.right=section.width+5.52-(row.wallInsetRight??row.railInsetRight??0)
    section.railMask=0
  }
}

function railVisibility(frame,station,dx,dy,dz,side){
  const {rows,base}=frame
  const length=dx*dx+dz*dz
  if(length<1e-6)return 1
  let previous,previousDepth,previousHeight,visible=1,penetration=0
  const mask=side<0?1:2
  const last=Math.ceil(station)-base
  for(let index=0;index<=last;index++){
    const row=rows[index]
    if(!(row.railMask&mask)){
      const edge=side<0?row.left:row.right
      if(!Number.isFinite(edge))return 1
      const rail=row[mask]??={}
      rail.east=row.east+row.rx*edge
      rail.south=row.south+row.rz*edge
      rail.height=row.altitude-row.bank*edge+1.02
      row.railMask|=mask
    }
    const {east:offsetX,south:offsetZ,height}=row[mask]
    const across=offsetX*dz-offsetZ*dx
    const depth=(offsetX*dx+offsetZ*dz)/length
    if(depth>0&&depth<1)penetration=Math.max(penetration,side*across)
    if(previous*across<=0&&previous!==across){
      const fraction=previous/(previous-across)
      const range=previousDepth+(depth-previousDepth)*fraction
      if(range>0&&range<1){
        const top=previousHeight+(height-previousHeight)*fraction
        const gap=dy*range-top
        visible=Math.min(visible,sightClearance(gap,.12))
      }
    }
    previous=across;previousDepth=depth;previousHeight=height
  }
  const overlap=Math.min(1,penetration/(.12*Math.sqrt(length)))
  return 1-(1-visible)*overlap*overlap*(3-2*overlap)
}

function crestVisibility(path,frame,station,east,altitude,south){
  const {origin,start,rows,base}=frame
  const dx=east-origin.x,dy=altitude-origin.y,dz=south-origin.z
  if(frame.count<Math.ceil(station)-base+1)sightRows(path,frame,station)
  let visible=1,checkLeft=false,checkRight=false
  for(let index=base+1;index<station;index++){
    const row=rows[index-base]
    const span=dx*row.rz-dz*row.rx
    if(!(row.forward>0&&span>row.forward))continue
    const fraction=row.forward/span
    const side=(dx*row.rx+dz*row.rz)*fraction-row.side
    if(side<row.left)checkLeft=true
    if(side>row.right)checkRight=true
    if(Math.abs(side)>row.width)continue
    const gap=dy*fraction-row.altitude+side*row.bank
    const margin=Math.max(.0001,.12*(1-fraction))
    if(gap>=margin)continue
    const coverage=Math.min(1,index-start,station-index)
    const blend=coverage*coverage*(3-2*coverage)
    visible=Math.min(visible,1-blend*(1-sightClearance(gap,margin)))
    if(!visible)break
  }
  if(visible&&checkLeft)visible=Math.min(visible,railVisibility(frame,station,dx,dy,dz,-1))
  if(visible&&checkRight)visible=Math.min(visible,railVisibility(frame,station,dx,dy,dz,1))
  return visible
}

function roadVisibility(path,frame,index,first,next,fraction,lane,bank){
  if(!frame)return 1
  const {point,origin,inverse,cosine,sine,width,height,centerX,centerY}=frame
  const east=(first.x+lane*first.rx)*(1-fraction)+(next.x+lane*next.rx)*fraction
  const altitude=first.y*(1-fraction)+next.y*fraction-lane*bank
  const south=(first.z+lane*first.rz)*(1-fraction)+(next.z+lane*next.rz)*fraction
  point.set(east,altitude,south).sub(origin).applyQuaternion(inverse)
  const depth=point.y*sine-point.z*cosine
  if(!Number.isFinite(depth))return 1
  if(depth<=frame.near)return 0
  const edge=Math.max(Math.abs(point.x/(width*depth)-centerX),Math.abs((point.y*cosine+point.z*sine)/(height*depth)-centerY))
  if(edge>=1)return 0
  const weight=Math.min(1,(1-edge)/.25)
  return weight*weight*(3-2*weight)*crestVisibility(path,frame,index+fraction,east,altitude,south)
}

function pitchAhead(path,station,alignment,across,side,drift,heading,current,frame){
  const index=Math.floor(station),fraction=station-index
  const first=path.get(index),next=path.get(index+1)
  let forward=alignment,right=across,weight=1
  if(Number.isFinite(heading)&&Number.isFinite(first.yaw)&&Number.isFinite(next.yaw)){
    const turn=next.yaw-first.yaw
    const offset=heading-first.yaw-fraction*Math.atan2(Math.sin(turn),Math.cos(turn))
    forward=Math.cos(offset)
    if(forward<=.8)return current
    right=Math.sin(offset)
    weight=Math.min(1,(forward-.8)/Math.min(.18,alignment-.8))
  }
  const width=first.width!=null&&next.width!=null?first.width+(next.width-first.width)*fraction:path.track?.width??Infinity
  const lane=Math.max(Math.min(-width,side),Math.min(Math.max(width,side),side+drift))
  const slope=laneGrade(path,index,first.grade,lane)*(1-fraction)+laneGrade(path,index+1,next.grade,lane)*fraction
  const bank=(first.bank??0)*(1-fraction)+(next.bank??0)*fraction
  const change=Math.atan(slope*forward-bank*right)-current
  if(Math.abs(change)<1e-7)return current
  let visible=roadVisibility(path,frame,index,first,next,fraction,lane,bank)
  if(frame?.halfTrack){
    const axle=side+drift-frame.eyeSide
    const left=Math.max(-width,Math.min(width,axle-frame.halfTrack))
    const right=Math.max(-width,Math.min(width,axle+frame.halfTrack))
    const leftWeight=left===lane?visible:roadVisibility(path,frame,index,first,next,fraction,left,bank)
    const rightWeight=right===lane?visible:right===left?leftWeight:roadVisibility(path,frame,index,first,next,fraction,right,bank)
    visible=(2*visible+leftWeight+rightWeight)*.25
  }
  return current+change*visible*weight*weight*(3-2*weight)
}

function mountTilt(high,back){
  return Math.atan2(.22-high,32+back)
}

export function driverPitch(sim,bodyPitch,bodyRoll,view){
  const {speed,path,road,progress,yaw}=sim
  if(speed<=5||sim.reversing||!(path?.step>0)||!Number.isFinite(progress))return 0
  const alignment=Math.cos(yaw-road.yaw),across=Math.sin(yaw-road.yaw)
  const lateral=sim.lat??0,along=speed*alignment-lateral*across
  const magnitude=Math.hypot(speed,lateral),heading=along/magnitude
  const forward=Math.min(speed,along),facing=Math.min(alignment,heading)
  if(forward<=5||facing<=.8)return 0
  const velocity=Math.min(1,(forward-5)/18),direction=Math.min(1,(facing-.8)/.18)
  const incline=road.grade??0,bank=road.bank??0
  const grade=incline/Math.sqrt(Math.max(1e-8,1-incline**2))
  const current=bodyPitch??Math.atan(grade*alignment-bank*across)
  const roll=bodyRoll??Math.atan((-grade*across-bank*alignment)*Math.cos(current))
  const offset=sim.eyeOffset??0,high=(sim.car?.height??0)*.801,back=high?-.24:0
  const tilt=mountTilt(high,back),lift=(sim.seat?.lift??0)/100,reach=(sim.seat?.reach??0)/100
  const frame=driverSight(view,offset,lift,reach,(sim.seat?.tilt??0)*Math.PI/180)
  let side,advance
  if(frame&&Number.isFinite(road.x+road.z+road.rx+road.rz)){
    const east=frame.origin.x-road.x,south=frame.origin.z-road.z
    side=east*road.rx+south*road.rz
    advance=east*road.rz-south*road.rx
  }else{
    const rise=high+lift*Math.cos(tilt)-reach*Math.sin(tilt)
    const forwardOffset=-back-lift*Math.sin(tilt)-reach*Math.cos(tilt)
    const right=offset*Math.cos(roll)-rise*Math.sin(roll)
    const eyeForward=forwardOffset*Math.cos(current)-(offset*Math.sin(roll)+rise*Math.cos(roll))*Math.sin(current)
    side=(sim.side??0)+right*alignment+eyeForward*across
    advance=eyeForward*alignment-right*across
  }
  const scale=Math.max(.5,1-(road.curve??0)*side)
  const distance=Math.min(32,9+forward*.32),drift=distance*(speed*across+lateral*alignment)/magnitude
  const travel=distance*heading/(path.step*scale),origin=(progress+advance/scale)/path.step
  if(frame){
    frame.start=origin
    frame.base=Math.floor(origin)
    frame.count=0
    const track=sim.car?.wheels?.[0]?.[0]??(sim.car?.width??0)-(sim.car?.type==='F'?.32:.324)
    const lateralScale=Math.cos(roll)*alignment-Math.sin(roll)*Math.sin(current)*across
    frame.halfTrack=Math.max(0,track*.5*lateralScale)
    frame.eyeSide=offset*lateralScale
  }
  const turn=Number.isFinite(sim.yawRate)?Math.max(-Math.PI*.5,Math.min(Math.PI*.5,sim.yawRate*distance/magnitude)):NaN
  const near=pitchAhead(path,origin+travel*.5,alignment,across,side,drift*.5,yaw+turn*.5,current,frame)
  const far=pitchAhead(path,origin+travel,alignment,across,side,drift,yaw+turn,current,frame)
  const change=(2*near+far)/3-current
  const range=frame?Math.min(.045,Math.atan(.072*frame.height)):.045
  return range*Math.tanh(change*9)*velocity**2*(3-2*velocity)*direction**2*(3-2*direction)
}

const hoodPanels=new WeakMap()
const bumperLens={}
const hoodBlock=3*128
const hoodFace=new Float64Array(24),hoodCut=new Float64Array(24)
let bumperCenter,bumperSide,mountUp

function cutPanel(input,output,count,axis,bound,sign){
  let written=0
  for(let previous=count-3,vertex=0;vertex<count;previous=vertex,vertex+=3){
    const before=(input[previous+axis]-bound)*sign,after=(input[vertex+axis]-bound)*sign
    if(before*after<0){
      const fraction=before/(before-after)
      for(let component=0;component<3;component++){
        const value=input[previous+component]
        output[written++]=value+fraction*(input[vertex+component]-value)
      }
    }
    if(after>=0){
      output[written++]=input[vertex];output[written++]=input[vertex+1];output[written++]=input[vertex+2]
    }
  }
  return written
}

function clippedTop(vertices,first,second,last,back,span){
  for(let component=0;component<3;component++){
    hoodFace[component]=vertices[first+component]
    hoodFace[3+component]=vertices[second+component]
    hoodFace[6+component]=vertices[last+component]
  }
  let count=cutPanel(hoodFace,hoodCut,9,2,back-.25,1)
  count=cutPanel(hoodCut,hoodFace,count,2,back+.18,-1)
  count=cutPanel(hoodFace,hoodCut,count,0,-span,1)
  count=cutPanel(hoodCut,hoodFace,count,0,span,-1)
  let ceiling=-Infinity
  for(let vertex=1;vertex<count;vertex+=3)ceiling=Math.max(ceiling,hoodFace[vertex])
  return ceiling
}

function blockCeiling(vertices,indices,back,span,begin,end){
  let ceiling=-Infinity
  for(let start=begin;start+2<end;start+=3){
    const first=3*(indices?indices[start]:start),second=indices?3*indices[start+1]:first+3,last=indices?3*indices[start+2]:first+6
    const top=Math.max(vertices[first+1],vertices[second+1],vertices[last+1])
    if(top<=ceiling)continue
    if(Math.min(vertices[first+2],vertices[second+2],vertices[last+2])>back+.18||Math.max(vertices[first+2],vertices[second+2],vertices[last+2])<back-.25)continue
    if(Math.min(vertices[first],vertices[second],vertices[last])>span||Math.max(vertices[first],vertices[second],vertices[last])< -span)continue
    const peak=top===vertices[first+1]?first:top===vertices[second+1]?second:last
    if(Math.abs(vertices[peak])<=span&&vertices[peak+2]>=back-.25&&vertices[peak+2]<=back+.18)ceiling=top
    else ceiling=Math.max(ceiling,clippedTop(vertices,first,second,last,back,span))
  }
  return ceiling
}

function panelCeiling(geometry,back,span){
  const {position}=geometry.attributes,{index}=geometry
  const vertices=position.array,indices=index?.array,count=index?.count??position.count
  let cache=hoodPanels.get(geometry)
  if(!cache||cache.back!==back||cache.span!==span||cache.count!==count||cache.position!==position||cache.vertices!==vertices||cache.index!==index||cache.indices!==indices||cache.indexVersion!==index?.version){
    cache={back,span,count,position,vertices,index,indices,indexVersion:index?.version,blocks:new Float64Array(Math.ceil(count/hoodBlock))}
    hoodPanels.set(geometry,cache)
  }else if(cache.version===position.version)return cache.ceiling
  const {blocks}=cache
  if(!index&&position.version===cache.version+1&&position.updateRanges?.length){
    for(const range of position.updateRanges){
      const begin=Math.floor(range.start/(3*hoodBlock)),end=Math.ceil((range.start+range.count)/(3*hoodBlock))
      blocks.fill(NaN,begin,end)
    }
  }else blocks.fill(NaN)
  let ceiling=-Infinity
  for(let block=0;block<blocks.length;block++){
    if(Number.isNaN(blocks[block]))blocks[block]=blockCeiling(vertices,indices,back,span,block*hoodBlock,Math.min(count,(block+1)*hoodBlock))
    ceiling=Math.max(ceiling,blocks[block])
  }
  cache.version=position.version;cache.ceiling=ceiling
  return ceiling
}

function hoodHeight(view,body,high,back,steady,lens){
  const {near}=view
  const halfHeight=near*lens.height*(1+Math.abs(lens.centerY))
  const steadyExtent=near*Math.tan(73*Math.PI/360)/(view.zoom??1)
  const heightLimit=Math.max(halfHeight,steadyExtent)
  const halfWidth=Math.max(near*lens.width,steadyExtent*lens.width/lens.height)*(1+Math.abs(lens.centerX))
  const sway=steady?(high+.15)*.065:0
  const span=Math.max(.4,Math.ceil((halfWidth+sway)*10)/10)
  let ceiling=-Infinity
  for(const mesh of body.children){
    if(!mesh.isMesh||mesh.isInstancedMesh||!mesh.visible)continue
    ceiling=Math.max(ceiling,panelCeiling(mesh.geometry,back,span))
  }
  if(!Number.isFinite(ceiling))return high
  const travel=steady?.031+.042*(Math.abs(back)+near)+.065*halfWidth:0
  let stable=high
  for(let step=0;step<4;step++){
    const tilt=mountTilt(stable,back)
    const needed=ceiling+.025+heightLimit*Math.cos(tilt)-near*Math.sin(tilt)+travel
    if(needed<=stable)break
    stable=needed
  }
  if(!steady)return stable
  const tilt=mountTilt(stable,back),cosine=Math.cos(tilt),sine=Math.sin(tilt)
  const up=(mountUp??=body.position.clone()).set(0,1,0).applyQuaternion(body.quaternion)
  const level=stable*up.y+back*up.z-up.dot(body.position)
  const drop=near*(up.z*cosine-up.y*sine)+halfWidth*Math.abs(up.x)+halfHeight*Math.abs(up.y*cosine+up.z*sine)
  return stable+Math.max(0,ceiling+.025+Math.max(0,drop)-level)/Math.max(.5,up.y)
}

function roadLift(ground,index,east,altitude,south){
  const height=ground.surfaceHeight(index,east,south,NaN)
  const rise=height-altitude
  return Number.isFinite(height)&&rise<.5?rise+.012:-Infinity
}

function rowLift(ground,index,position,center,across,divisions,scale=1){
  const east=position.x+center.x*scale,altitude=position.y+center.y*scale,south=position.z+center.z*scale
  const step=scale/divisions
  let lift=-Infinity
  for(let side=-divisions;side<=divisions;side++){
    const offset=side*step
    lift=Math.max(lift,roadLift(ground,index,east+offset*across.x,altitude+offset*across.y,south+offset*across.z))
  }
  return lift
}

function clearRoad(view,ground,index,lens){
  const {position,quaternion,near}=view
  const halfWidth=near*lens.width,halfHeight=near*lens.height
  const horizontal=halfWidth*lens.centerX,vertical=halfHeight*lens.centerY
  const divisions=Math.max(1,Math.min(16,Math.ceil(halfWidth/.035)))
  const across=(bumperSide??=position.clone()).set(halfWidth,0,0).applyQuaternion(quaternion)
  const center=(bumperCenter??=position.clone()).set(horizontal,vertical-halfHeight,-near).applyQuaternion(quaternion)
  const originLift=roadLift(ground,index,position.x,position.y,position.z)
  let lift=Math.max(originLift,rowLift(ground,index,position,center,across,divisions))
  const radius=Math.hypot(near,halfWidth+Math.abs(horizontal),halfHeight+Math.abs(vertical))
  if(lift>-.15||originLift+radius>-.15){
    lift=Math.max(lift,rowLift(ground,index,position,center,across,Math.ceil(divisions/2),.5))
    const rows=Math.max(1,Math.min(8,Math.ceil(halfHeight/.035)))
    for(let row=1-rows;row<=rows;row++){
      center.set(horizontal,vertical+row*halfHeight/rows,-near).applyQuaternion(quaternion)
      lift=Math.max(lift,rowLift(ground,index,position,center,across,divisions))
    }
  }
  position.y+=Math.max(0,lift)
}

export function mountedCamera(view,root,body,high,back,ground,index,steady=false){
  const lens=ground?lensBounds(view,bumperLens):null
  const height=ground&&body?.children&&root.visible?hoodHeight(view,body,high,back,steady,lens):high
  view.position.set(0,height,back)
  view.quaternion.copy(root.quaternion)
  if(body&&!steady){
    view.position.applyQuaternion(body.quaternion).add(body.position)
    view.quaternion.multiply(body.quaternion)
  }
  view.position.applyQuaternion(root.quaternion).add(root.position)
  view.rotateX(mountTilt(height,back))
  if(ground)clearRoad(view,ground,index,lens)
}

export function fitWheelbase(frame,ground,index,position,yaw,car){
  const forward=Math.sin(yaw),right=Math.cos(yaw)
  const grade=frame.forward,bank=frame.right
  const front=car.wheels?.[0]?.[0]??car.width-(car.type==='F'?.32:.324)
  const rear=car.wheels?.[1]?.[0]??car.width-(car.type==='F'?.4:.324)
  const height=position.y-.008
  function sample(across,along){
    const east=position.x+right*across+forward*along
    const south=position.z+forward*across-right*along
    const baseline=height+grade*along+bank*across
    const value=ground.deckHeight(index,east,south,baseline)
    return Math.abs(value-baseline)<.5?value:baseline
  }
  for(let pass=0;pass<2;pass++){
    const pitchCos=1/Math.hypot(1,frame.forward),length=car.base*pitchCos
    const rollCos=1/Math.hypot(1,frame.right*pitchCos)
    const stagger=frame.right*frame.forward*pitchCos**2*rollCos
    const leftFront=sample(-front*rollCos/2,(length+front*stagger)/2)
    const rightFront=sample(front*rollCos/2,(length-front*stagger)/2)
    const leftRear=sample(-rear*rollCos/2,(-length+rear*stagger)/2)
    const rightRear=sample(rear*rollCos/2,(-length-rear*stagger)/2)
    frame.forward=(rightFront+leftFront-leftRear-rightRear)/(2*length)
    const cross=((rightFront-leftFront)/front+(rightRear-leftRear)/rear)*.5
    frame.right=(cross+frame.forward*stagger)/rollCos
    position.y=(leftFront+rightFront+leftRear+rightRear)*.25+.008
    if(Math.abs(frame.forward-grade)+Math.abs(frame.right-bank)<1e-8)break
  }
  frame.pitch=Math.atan(frame.forward)
  frame.roll=Math.atan2(frame.right,Math.sqrt(1+frame.forward**2))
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
