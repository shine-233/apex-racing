import {coveredSection} from './weather-cover.js'
import {pitShoulder,shoulderLevel,speedwayWall} from './surface.js'

const startSlope={},endSlope={}

function gradeSection(section,path,index,grade=0){
  section.slope=grade/Math.sqrt(Math.max(1e-8,1-grade**2))
  const first=path.get(index-2),last=path.get(index+2)
  section.east=last.x-first.x;section.south=last.z-first.z
  section.rx=last.rx-first.rx;section.rz=last.rz-first.rz
  section.bank=(last.bank??0)-(first.bank??0)
  section.rise=section.slope*Math.hypot(section.east,section.south)
}

function laneGrade(section,side){
  if(!side)return section.slope
  const length=Math.hypot(section.east+side*section.rx,section.south+side*section.rz)
  return length>1e-4?(section.rise-side*section.bank)/length:section.slope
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
  sight.point.set(0,lift,reach).applyQuaternion(view.quaternion).add(view.position)
  sight.inverse.copy(view.quaternion).invert()
  sight.cosine=Math.cos(tilt);sight.sine=Math.sin(tilt)
  return lensBounds(view,sight)
}

function sightClearance(gap,margin){
  const weight=Math.max(0,Math.min(1,(gap+margin)/(2*margin)))
  return weight*weight*(3-2*weight)
}

export function prepareRoadSight(frame,path,start,progress,halfTrack,direction=1){
  frame.direction=direction
  frame.start=start*direction;frame.base=Math.floor(frame.start);frame.count=0
  frame.speedway=speedwayWall(path.track?.id)
  frame.tunnel=path.track?.id==='MC'&&coveredSection(path.track,progress)
  if(frame.tunnel)frame.tunnelCenter=frame.tunnel[0]+Math.round((progress-frame.tunnel[0])/path.track.length)*path.track.length
  frame.halfTrack=Math.max(0,halfTrack)
}

function sightRows(path,frame,station){
  const {origin,rows,base}=frame
  const count=Math.ceil(station)-base+1
  while(frame.count<count){
    const index=frame.count++
    const stationIndex=(base+index)*frame.direction
    const row=path.get(stationIndex)
    const section=rows[index]??={}
    const east=row.x-origin.x,south=row.z-origin.z
    section.east=east;section.south=south
    section.rx=row.rx;section.rz=row.rz
    section.forward=east*row.rz-south*row.rx
    section.side=east*row.rx+south*row.rz
    section.width=row.width??path.track?.width??Infinity
    section.bank=row.bank??0
    section.altitude=row.y-origin.y
    const barrier=section.width+(frame.speedway?5.445:5.52)
    section.left=(row.wallInsetLeft??row.railInsetLeft??0)-barrier
    section.right=barrier-(row.wallInsetRight??row.railInsetRight??0)
    const position=(path.count>0?stationIndex-Math.floor(stationIndex/path.count)*path.count:stationIndex)*path.step
    const shoulder=frame.speedway?5.445:path.track?.id==='US9'?1.63:1.56
    section.apronLeft=path.track&&pitShoulder(path.track,position,-1)?0:shoulder
    section.apronRight=path.track&&pitShoulder(path.track,position,1)?0:shoulder
    section.tunnel=0
    if(frame.tunnel){
      const station=stationIndex*path.step-frame.tunnelCenter
      const inside=frame.tunnel[1]*.5+(6.48-6)*.5-Math.abs(station)
      section.tunnel=sightClearance(inside,path.step*.5)
      if(section.tunnel){
        const inner=section.width+5.52-.92-1.29*.5
        section.left+=Math.max(0,-inner-section.left)*section.tunnel
        section.right-=Math.max(0,section.right-inner)*section.tunnel
      }
    }
    section.railMask=0
  }
}

function railVisibility(frame,station,dx,dy,dz,side){
  const {rows,base}=frame
  const length=dx*dx+dz*dz
  if(length<1e-6)return 1
  const distance=Math.sqrt(length)
  const span=distance/Math.max(.12,frame.halfTrack*.5)
  let previous,previousDepth,previousHeight,visible=1,penetration=0
  const mask=side<0?1:2
  const outward=frame.direction*side
  const last=Math.ceil(station)-base
  for(let index=0;index<=last;index++){
    const row=rows[index]
    if(!(row.railMask&mask)){
      const edge=side<0?row.left:row.right
      if(!Number.isFinite(edge))return 1
      const rail=row[mask]??={}
      rail.east=row.east+row.rx*edge
      rail.south=row.south+row.rz*edge
      const railTop=(frame.speedway?(side>0?1.244:.921):1.02)-row.bank*edge
      const tunnelTop=side<0?1.22+.56*.5:3.31+9.25*.5
      rail.height=row.altitude+railTop+row.tunnel*(tunnelTop-railTop)
      row.railMask|=mask
    }
    const {east:offsetX,south:offsetZ,height}=row[mask]
    const across=offsetX*dz-offsetZ*dx
    const depth=(offsetX*dx+offsetZ*dz)/length
    if(depth>=0&&depth<=1)penetration=Math.max(penetration,outward*across)
    if(index&&previousDepth!==depth){
      const near=Math.min(previousDepth,depth),far=Math.max(previousDepth,depth)
      if(near<0&&far>0||near<1&&far>1){
        const gradient=(across-previous)/(depth-previousDepth)
        if(near<0&&far>0)penetration=Math.max(penetration,outward*(previous-previousDepth*gradient))
        if(near<1&&far>1)penetration=Math.max(penetration,outward*(previous+(1-previousDepth)*gradient))
      }
    }
    if(previous*across<=0&&previous!==across){
      const fraction=previous/(previous-across)
      const range=previousDepth+(depth-previousDepth)*fraction
      if(range>0&&range<1){
        const top=previousHeight+(height-previousHeight)*fraction
        const gap=dy*range-top
        const coverage=Math.min(1,span*Math.min(range,1-range))
        const weight=coverage*coverage*(3-2*coverage)
        visible=Math.min(visible,1-weight*(1-sightClearance(gap,.12)))
      }
    }
    previous=across;previousDepth=depth;previousHeight=height
  }
  const overlap=Math.min(1,penetration/(.12*distance))
  return 1-(1-visible)*overlap*overlap*(3-2*overlap)
}

function tunnelRay(path,frame,station,dx,dy,dz){
  const start=Math.min(frame.start*frame.direction,station*frame.direction)*path.step
  const end=Math.max(frame.start*frame.direction,station*frame.direction)*path.step
  const first=frame.tunnelCenter-frame.tunnel[1]*.5+3
  const last=first+frame.tunnel[1]-6
  const begin=Math.max(first,first+6*Math.ceil((start-first-4)/6))
  const {origin}=frame
  let visibility=1
  for(let center=begin;center<=Math.min(last,end+4)&&visibility>0;center+=6){
    const phase=center/path.step,index=Math.floor(phase),part=phase-index
    const point=path.get(index),next=path.get(index+1)
    const rightX=point.rx+(next.rx-point.rx)*part,rightZ=point.rz+(next.rz-point.rz)*part
    const scale=Math.hypot(rightX,rightZ)
    const east=origin.x-point.x-(next.x-point.x)*part,south=origin.z-point.z-(next.z-point.z)*part
    const across=(east*rightX+south*rightZ)/scale,along=(east*rightZ-south*rightX)/scale
    const slide=(dx*rightX+dz*rightZ)/scale,advance=(dx*rightZ-dz*rightX)/scale
    const width=(point.width??path.track.width)*(1-part)+(next.width??path.track.width)*part
    const wall=width+4.6
    if(Math.max(Math.abs(across),Math.abs(across+slide))<wall-.85)continue
    const entry=tunnelElevation(path,center-3),exit=tunnelElevation(path,center+3)
    const grade=(exit-entry)/6,level=origin.y-(entry+exit)*.5
    function intersect(edge,up,halfWidth,halfHeight,halfDepth,slope=grade){
      const cosine=1/Math.hypot(1,slope),sine=slope*cosine
      let from=0,to=1
      function limit(offset,speed,radius){
        if(Math.abs(speed)<1e-8)return Math.abs(offset)<=radius
        const middle=-offset/speed,extent=radius/Math.abs(speed)
        from=Math.max(from,middle-extent);to=Math.min(to,middle+extent)
        return from<to
      }
      if(!limit(across-edge,slide,halfWidth)||!limit((level-up)*cosine-along*sine,dy*cosine-advance*sine,halfHeight))return
      if(!limit(along*cosine+(level-up)*sine,advance*cosine+dy*sine,halfDepth/cosine))return
      visibility=Math.min(visibility,1-sightClearance((to-from)*Math.hypot(dx,dy,dz)-.06,.06))
    }
    intersect(-wall,3.57,.59,4.545,.575,0)
    intersect(wall,3.31,.555,4.625,3.24)
    for(let side=-1;side<=1;side+=2){
      intersect(side*wall,6.7,.655,1.115,3.245)
      intersect(side*(wall-.72),2.15,.065,.115,3.245)
    }
  }
  return visibility
}

export function tunnelElevation(path,station){
  const phase=station/path.step,index=Math.floor(phase),weight=phase-index
  return path.get(index).y*(1-weight)+path.get(index+1).y*weight
}

export function crestVisibility(path,frame,station,east,altitude,south){
  const {origin,start,rows,base}=frame
  station*=frame.direction
  if(station<=start)return 1
  const dx=east-origin.x,dy=altitude-origin.y,dz=south-origin.z
  const last=Math.ceil(station)
  if(frame.count<last-base+1)sightRows(path,frame,station)
  let visible=1,checkLeft=false,checkRight=false
  for(let index=base;index<=last;index++){
    const row=rows[index-base]
    const span=dx*row.rz-dz*row.rx
    const across=row.east*dz-row.south*dx
    if((across-row.left*span)*frame.direction<0)checkLeft=true
    if((across-row.right*span)*frame.direction>0)checkRight=true
    if(index===base||index===last)continue
    if(!(row.forward*frame.direction>0&&(span-row.forward)*frame.direction>0))continue
    const fraction=row.forward/span
    const side=(dx*row.rx+dz*row.rz)*fraction-row.side
    const outside=Math.abs(side)-row.width
    const edge=Math.min((side<0?row.apronLeft:row.apronRight)-outside,side<0?side-row.left:row.right-side)
    if(edge<=0)continue
    const apron=outside<=0?0:frame.speedway?-.007*(1+outside/5.52):shoulderLevel
    const gap=dy*fraction-row.altitude+side*row.bank-apron
    const margin=Math.max(.0001,.12*(1-fraction))
    if(gap>=margin)continue
    const coverage=Math.min(1,index-start,station-index,edge/Math.max(.12,frame.halfTrack*.5))
    const blend=coverage*coverage*(3-2*coverage)
    visible=Math.min(visible,1-blend*(1-sightClearance(gap,margin)))
    if(!visible)break
  }
  if(visible&&checkLeft)visible=Math.min(visible,railVisibility(frame,station,dx,dy,dz,-1))
  if(visible&&checkRight)visible=Math.min(visible,railVisibility(frame,station,dx,dy,dz,1))
  if(visible&&frame.tunnel)visible=Math.min(visible,tunnelRay(path,frame,station,dx,dy,dz))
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
    const facing=forward*Math.sign(alignment)
    if(facing<=.8)return current
    right=Math.sin(offset)
    weight=Math.min(1,(facing-.8)/Math.min(.18,Math.abs(alignment)-.8))
  }
  const width=first.width!=null&&next.width!=null?first.width+(next.width-first.width)*fraction:path.track?.width??Infinity
  const lateralScale=frame?frame.rollCos*forward-frame.rollPitch*right:1
  const axle=side+drift
  const eye=frame?.eyeLane??side
  const lane=Math.max(Math.min(-width,eye),Math.min(Math.max(width,eye),axle+(frame?.offset??0)*lateralScale))
  const alongScale=frame?-frame.rollCos*right-frame.rollPitch*forward:0
  const bend=(first.curve??0)*(1-fraction)+(next.curve??0)*fraction
  let slopeIndex
  function visibleChange(side,offset){
    const shift=offset*alongScale/Math.max(.5,1-bend*side)
    const sample=station+shift/path.step,row=Math.floor(sample),part=sample-row
    const start=row===index?first:path.get(row),end=row===index?next:path.get(row+1)
    if(row!==slopeIndex){
      gradeSection(startSlope,path,row,start.grade)
      gradeSection(endSlope,path,row+1,end.grade)
      slopeIndex=row
    }
    const slope=laneGrade(startSlope,side)*(1-part)+laneGrade(endSlope,side)*part
    const bank=(start.bank??0)*(1-part)+(end.bank??0)*part
    const turn=shift*bend,cosine=Math.cos(turn),sine=Math.sin(turn)
    const along=forward*cosine+right*sine,across=right*cosine-forward*sine
    const change=Math.atan(slope*along-bank*across)-current
    if(Math.abs(change)<1e-7)return 0
    return change*roadVisibility(path,frame,row,start,end,part,side,bank)
  }
  let change=visibleChange(lane,frame?.offset??0)
  if(frame?.halfTrack){
    const halfTrack=frame.halfTrack*lateralScale
    const left=Math.max(-width,Math.min(width,axle-halfTrack))
    const rightLane=Math.max(-width,Math.min(width,axle+halfTrack))
    const leftChange=visibleChange(left,-frame.halfTrack)
    const rightChange=visibleChange(rightLane,frame.halfTrack)
    change=(2*change+leftChange+rightChange)*.25
  }
  return current+change*weight*weight*(3-2*weight)
}

function mountTilt(high,back){
  return Math.atan2(.22-high,32+back)
}

function advanceSight(frame,path,midpoint,heading,distance){
  const index=Math.floor(midpoint),fraction=midpoint-index
  const first=path.get(index),next=path.get(index+1)
  if(!Number.isFinite(first.yaw+next.yaw))return false
  const turn=next.yaw-first.yaw
  const relative=heading-first.yaw-fraction*Math.atan2(Math.sin(turn),Math.cos(turn))
  const bend=(first.curve??0)*(1-fraction)+(next.curve??0)*fraction
  const drift=distance*Math.sin(relative)
  const scale=Math.max(.5,1-bend*(frame.lane+drift*.5))
  frame.station+=distance*frame.direction*Math.max(0,frame.direction*Math.cos(relative))/(path.step*scale)
  frame.lane+=drift
  return true
}

const courseHistory=new WeakMap()
const mountedFrames=new WeakMap()

function driverCourseRate(sim,speed,lateral,magnitude,view){
  const {clock,progress,cameraSerial,resetSerial,yawRate}=sim
  if(!Number.isFinite(sim.lateral)||!Number.isFinite(yawRate))return yawRate
  const rate=(speed*sim.lateral-lateral*(sim.accel??0))/(magnitude*magnitude)
  if(!Number.isFinite(rate))return yawRate
  if(!Number.isFinite(clock))return rate
  let history=courseHistory.get(sim)
  if(!history){history={};courseHistory.set(sim,history)}
  const elapsed=clock-history.clock
  const frame=mountedFrames.get(view)
  const continuous=elapsed>=0&&elapsed<=.2&&Math.abs(progress-history.progress)<20&&
    history.camera===cameraSerial&&history.reset===resetSerial&&history.view===view&&
    (frame===history.frame||frame===history.frame+1)
  history.rate=continuous?history.rate+(rate-history.rate)*-Math.expm1(-elapsed*14):rate
  history.camera=cameraSerial;history.reset=resetSerial;history.clock=clock;history.progress=progress
  history.view=view;history.frame=frame
  return history.rate
}

export function driverPitch(sim,bodyPitch,bodyRoll,view,seat=sim.seat){
  const {speed,path,road,progress,yaw}=sim
  if(speed<=5||sim.reversing||!(path?.step>0)||!Number.isFinite(progress))return 0
  const alignment=Math.cos(yaw-road.yaw),across=Math.sin(yaw-road.yaw)
  const lateral=sim.lat??0,along=speed*alignment-lateral*across
  const magnitude=Math.hypot(speed,lateral),heading=along/magnitude
  const travelSign=Math.sign(alignment)
  const forward=Math.min(speed,along*travelSign),facing=Math.min(Math.abs(alignment),heading*travelSign)
  if(forward<=5||facing<=.8)return 0
  const velocity=Math.min(1,(forward-5)/18),direction=Math.min(1,(facing-.8)/.18)
  const incline=road.grade??0,bank=road.bank??0
  const grade=incline/Math.sqrt(Math.max(1e-8,1-incline**2))
  const current=bodyPitch??Math.atan(grade*alignment-bank*across)
  const roll=bodyRoll??Math.atan((-grade*across-bank*alignment)*Math.cos(current))
  const offset=sim.eyeOffset??0,high=(sim.car?.height??0)*.801,back=high?-.24:0
  const tilt=mountTilt(high,back),lift=(seat?.lift??0)/100,reach=(seat?.reach??0)/100
  const frame=driverSight(view,offset,lift,reach,(seat?.tilt??0)*Math.PI/180)
  let side,advance,eyeLane,eyeAdvance
  if(frame&&Number.isFinite(road.x+road.z+road.rx+road.rz)){
    const east=frame.origin.x-road.x,south=frame.origin.z-road.z
    eyeLane=east*road.rx+south*road.rz
    eyeAdvance=east*road.rz-south*road.rx
    const centerX=frame.point.x-road.x,centerZ=frame.point.z-road.z
    side=centerX*road.rx+centerZ*road.rz
    advance=centerX*road.rz-centerZ*road.rx
  }else{
    const rise=high+lift*Math.cos(tilt)-reach*Math.sin(tilt)
    const forwardOffset=-back-lift*Math.sin(tilt)-reach*Math.cos(tilt)
    const right=-rise*Math.sin(roll)
    const centerForward=forwardOffset*Math.cos(current)-rise*Math.cos(roll)*Math.sin(current)
    side=(sim.side??0)+right*alignment+centerForward*across
    advance=centerForward*alignment-right*across
    eyeLane=side+offset*(Math.cos(roll)*alignment-Math.sin(roll)*Math.sin(current)*across)
    eyeAdvance=advance-offset*(Math.cos(roll)*across+Math.sin(roll)*Math.sin(current)*alignment)
    if(!frame){side=eyeLane;advance=eyeAdvance}
  }
  const scale=Math.max(.5,1-(road.curve??0)*side)
  const distance=Math.min(32,9+forward*.32),drift=distance*(speed*across+lateral*alignment)/magnitude
  const travel=distance*heading/(path.step*scale),origin=(progress+advance/scale)/path.step
  if(frame){
    const start=(progress+eyeAdvance/Math.max(.5,1-(road.curve??0)*eyeLane))/path.step
    const track=sim.car?.wheels?.[0]?.[0]??(sim.car?.width??0)-(sim.car?.type==='F'?.32:.324)
    prepareRoadSight(frame,path,start,progress,track*.5,travelSign)
    frame.rollCos=Math.cos(roll);frame.rollPitch=Math.sin(roll)*Math.sin(current)
    frame.offset=offset;frame.eyeLane=eyeLane
  }
  const duration=distance/magnitude
  const courseRate=driverCourseRate(sim,speed,lateral,magnitude,view)
  const courseTurn=Math.max(-Math.PI*.5,Math.min(Math.PI*.5,courseRate*duration))
  const turn=Number.isFinite(sim.yawRate)?Math.max(-Math.PI*.5,Math.min(Math.PI*.5,courseRate*duration+(sim.yawRate-courseRate)*Math.min(duration,.12))):NaN
  const course=yaw+Math.atan2(lateral,speed)
  let nearStation=origin+travel*.5,farStation=origin+travel
  let nearDrift=drift*.5,farDrift=drift
  if(frame&&Number.isFinite(courseTurn)){
    frame.station=origin;frame.lane=side
    if(advanceSight(frame,path,origin+travel*.25,course+courseTurn*.25,distance*.5)){
      nearStation=frame.station;nearDrift=frame.lane-side
      const midpoint=nearStation+(nearStation-origin)*.5
      if(advanceSight(frame,path,midpoint,course+courseTurn*.75,distance*.5)){
        farStation=frame.station;farDrift=frame.lane-side
      }
    }
  }
  const near=pitchAhead(path,nearStation,alignment,across,side,nearDrift,yaw+turn*.5,current,frame)
  const far=pitchAhead(path,farStation,alignment,across,side,farDrift,yaw+turn,current,frame)
  const moisture=frame&&sim.settings?.wet&&Number.isFinite(sim.wiperWet)?Math.max(0,Math.min(1,sim.wiperWet)):0
  let preview=far
  if(moisture>0){
    let station=(nearStation+farStation)*.5,lane=(nearDrift+farDrift)*.5
    if(Number.isFinite(courseTurn)){
      frame.station=nearStation;frame.lane=side+nearDrift
      if(advanceSight(frame,path,nearStation+(farStation-nearStation)*.25,course+courseTurn*.625,distance*.25)){
        station=frame.station;lane=frame.lane-side
      }
    }
    const middle=pitchAhead(path,station,alignment,across,side,lane,yaw+turn*.75,current,frame)
    const weight=moisture*moisture*(3-2*moisture)
    preview+=weight*((near+2*middle+far)*.25-far)
  }
  const change=(2*near+preview)/3-current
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
  mountedFrames.set(view,(mountedFrames.get(view)??0)+1)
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
