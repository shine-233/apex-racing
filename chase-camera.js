import {Box3,Euler,Matrix4,Vector3,Vector4} from 'three'
import {wrap} from './catalog.js'
import {separateRoads} from './lap-results.js'
import {roadFrame,prepareRoadSight,crestVisibility,tunnelElevation,contactPlane} from './road-frame.js'
import {slopeAt} from './tyres.js'
import {hasCatchFence,kerbProfile,pitSide,railInset,roadHeight,speedwayWall} from './surface.js'
import {lipBands} from './laguna.js'
import {coveredSection,deckPlanes} from './weather-cover.js'

const backing=new WeakMap()
const headingHistory=new WeakMap()
const framingZoom=new WeakMap()
const pausedFraming=new WeakMap()
const bodyBounds=new WeakMap()
const fieldProfiles=new WeakMap()
const localBox=new Box3(),localMatrix=new Matrix4()
const profileFace=[new Vector3(),new Vector3(),new Vector3()],profilePoint=new Vector3(),profileMatrix=new Matrix4()
const identityMatrix=new Matrix4()
const axleMatrix=new Matrix4(),wheelMatrix=new Matrix4()
const trafficFrames=new WeakMap()
let trafficFrame=0
const roofMatrix=new Matrix4(),roofAngles=new Euler(),roofFrame={}
const rivalPose={},rivalPlane={}
const entrance=new Vector4(),exit=new Vector4()
const cameraSurface={ground:0,deck:0,crest:0,tail:0,target:0,trafficClearance:0,corner:0,near:0,minimum:0,leftRise:0,rightRise:0}
const edgeSight={origin:{},rows:[]}
const edgeRays=new Float64Array(4*4)
const passingRays=[]
const reverseSamples=new Float64Array(5*4)
const axleArc={},bumperArc={}
const trafficObstacles=[]
const trafficSamples=new Float64Array(12)
const leftSight=new Float64Array(5),rightSight=new Float64Array(5)
const floorCorners=new Uint32Array(4)
const carPlane={grade:0,bank:0,height:0}
const tailPlane={grade:0,bank:0,height:0,normal:1}
const treadCorner=Math.SQRT2-1
const treadRing=[1,treadCorner,-treadCorner,-1,-1,-treadCorner,treadCorner,1]
let vehicleProjection=new Float64Array((4*19+8*4)*3)
let projectionPolar=new Float64Array(vehicleProjection.length)
let projectionHeight=NaN
let projectionLength=0
const maximumFov=105,maximumTangent=.96*Math.tan(maximumFov*Math.PI/360)
const maximumDown=Math.PI/2-.001
const yawResponse=9
const portalMargin=.4
const photoReach=48
const gantryClocks=new Set(['IT','BE','GB','IT2','FR3','DE','DE3'])

function recentPose(state,sim){
  if(!state||state.reset!==sim.resetSerial)return false
  const elapsed=(sim.clock??0)-state.clock
  if(elapsed<0||elapsed>.2+1e-10)return false
  const distance=Math.abs((sim.progress??0)-state.progress)
  return distance<20||distance<=Math.min(32,Math.max(Math.abs(sim.speed??0),Math.abs(state.speed??0))*elapsed+2)
}

function cameraHistory(state,sim,mode){
  return recentPose(state,sim)&&state.mode===mode&&state.camera===sim.cameraSerial&&state.view===sim.settings?.cam
}

function rememberCamera(state,sim,mode){
  state.reset=sim.resetSerial;state.camera=sim.cameraSerial
  state.mode=mode;state.view=sim.settings?.cam
  state.clock=sim.clock??0;state.progress=sim.progress??0
}

function cameraInterval(sim,state,elapsed){
  if(!sim.finished||!(elapsed>0)||!Number.isFinite(sim.clock))return elapsed
  return Math.min(elapsed,Math.max(0,sim.clock-state.clock))
}

function pausedPose(sim,preview=pausedFraming.get(sim)){
  return preview&&preview.clock===sim.clock&&preview.progress===sim.progress&&cameraHistory(preview,sim,preview.mode)&&
    preview.steady===!!steadyHeading(sim)&&
    preview.yaw===sim.yaw&&preview.y===sim.y&&preview.speed===sim.speed&&preview.lat===sim.lat&&preview.yawRate===sim.yawRate&&
    preview.x===sim.x-preview.east*preview.distance&&preview.z===sim.z-preview.south*preview.distance
}

function smoothBlend(value){
  const ratio=Math.max(0,Math.min(1,value))
  return ratio*ratio*(3-2*ratio)
}

function followTarget(previous,start,target,rate,elapsed){
  if(!(elapsed>0))return previous
  const duration=rate*elapsed
  const blend=-Math.expm1(-duration)
  return previous+(start-previous)*blend+(target-start)*(1-blend/duration)
}

export function chaseRatio(distance,back){
  return smoothBlend(distance/back)
}

export function chaseSpeedFov(speed){
  return speed>4?9*smoothBlend((speed-4)/78):0
}

function projectedStation(sim,x,z){
  const {path,road,progress}=sim
  const along=(x-sim.x)*road.rz-(z-sim.z)*road.rx
  const side=(sim.side??0)+(x-sim.x)*road.rx+(z-sim.z)*road.rz
  const scale=Math.max(.5,1-(road.curve??0)*side)
  const estimate=(progress+along/scale)/path.step
  return refineStation(path,x,z,estimate)
}

function refineStation(path,x,z,estimate){
  const index=Math.floor(estimate),fraction=estimate-index
  const before=path.get(index),after=path.get(index+1)
  const from=(x-before.x)*before.rz-(z-before.z)*before.rx
  const to=(x-after.x)*after.rz-(z-after.z)*after.rx
  const correction=(from*(1-fraction)+to*fraction)/Math.max(path.step*.5,from-to)
  return estimate+Math.max(-1,Math.min(1,correction))
}

function contactHeight(ground,station,east,south,baseline,raised=false){
  const sample=raised?ground?.surfaceHeight??ground?.deckHeight:ground?.deckHeight
  if(!sample||!Number.isFinite(baseline))return baseline
  const value=sample.call(ground,Math.floor(station),east,south,baseline)
  return Math.abs(value-baseline)<.5?value:baseline
}

function nearGround(sim,x,z,surface,contact,seed){
  const radius=surface.corner
  let highest=surface.ground
  if(sim.road&&sim.path?.step&&Number.isFinite(sim.progress)){
    const {path}=sim,wall=path.track.width+5.52
    if(!Number.isFinite(highest)){
      const station=seed??projectedStation(sim,x,z)
      const baseline=projectedHeight(path,x,z,station,wall)
      const center=contactHeight(contact,station,x,z,baseline,true)-sim.y
      if(Number.isFinite(center))highest=center
    }
    if(!(radius>0))return highest+.04
    for(let side=-1;side<=1;side+=2){
      for(let end=-1;end<=1;end+=2){
        const east=x+side*radius,south=z+end*radius
        const station=seed===undefined?projectedStation(sim,east,south):refineStation(path,east,south,seed)
        const baseline=projectedHeight(path,east,south,station,wall)
        const height=contactHeight(contact,station,east,south,baseline,true)-sim.y
        if(Number.isFinite(height))highest=Math.max(highest,height)
      }
    }
  }
  return highest+radius+.04
}

function shoulderCrest(sim,x,z,station,wall,contact,tail,target,forward){
  const {road,path}=sim
  if(!contact||!road)return -Infinity
  const dx=x-sim.x,dz=z-sim.z
  const start=sim.progress/path.step
  const first=Math.floor(Math.min(start,station)),last=Math.floor(Math.max(start,station))+1
  let height=-Infinity
  let previous=path.get(first)
  let fromX=previous.x-sim.x,fromZ=previous.z-sim.z
  let fromWidth=previous.width??path.track.width
  let fromStep=previous.rx*dz-previous.rz*dx
  for(let row=first+1;row<=last;row++){
    const point=path.get(row)
    const toX=point.x-sim.x,toZ=point.z-sim.z
    const toWidth=point.width??path.track.width
    const toStep=point.rx*dz-point.rz*dx
    for(let side=-1;side<=1;side+=2){
      const startWidth=side*fromWidth,endWidth=side*toWidth
      const startX=fromX+previous.rx*startWidth,startZ=fromZ+previous.rz*startWidth
      const endX=toX+point.rx*endWidth,endZ=toZ+point.rz*endWidth
      const left=startX*dz-startZ*dx,right=endX*dz-endZ*dx
      const leftStep=side*fromStep,rightStep=side*toStep
      const samples=previous.lip*side>0||point.lip*side>0?lipSamples:shoulderSamples
      const outer=samples[samples.length-1]
      const leftOuter=left+leftStep*outer,rightOuter=right+rightStep*outer
      if(Math.min(left,right,leftOuter,rightOuter)>0||Math.max(left,right,leftOuter,rightOuter)<0)continue
      for(const margin of samples){
        const before=left+leftStep*margin,after=right+rightStep*margin
        if(before*after>0||Math.abs(before-after)<1e-8)continue
        const fraction=before/(before-after)
        const east=(startX+previous.rx*side*margin)*(1-fraction)+(endX+point.rx*side*margin)*fraction
        const south=(startZ+previous.rz*side*margin)*(1-fraction)+(endZ+point.rz*side*margin)*fraction
        const ratio=(east*dx+south*dz)/(dx*dx+dz*dz)
        if(!(ratio>Math.max(0,tail)&&ratio<1))continue
        const sample=row-1+fraction
        const baseline=projectedHeight(path,sim.x+east,sim.z+south,sample,wall)
        const floor=contactHeight(contact,sample,sim.x+east,sim.z+south,baseline,true)-sim.y
        if(!Number.isFinite(floor))continue
        const blend=forward?(1-ratio)/(1-tail):(ratio-tail)/(1-tail)
        height=Math.max(height,target+(floor+(forward ? .12 : 0)-target)/blend)
      }
    }
    previous=point
    fromX=toX;fromZ=toZ;fromWidth=toWidth;fromStep=toStep
  }
  return height
}

const shoulderSamples=[.04,.48,kerbProfile[2][0],.99,kerbProfile[3][0]]
const lipSamples=[...shoulderSamples,...lipBands]

function crestClearance(sim,x,z,station,wall,surface,contact){
  const {path,progress}=sim
  const start=progress/path.step
  const first=Math.floor(Math.min(start,station))+1,last=Math.max(start,station)
  const {tail}=surface,dx=x-sim.x,dz=z-sim.z
  const direction=station<start?-1:1
  let tailSampled=false
  if(tail>0&&contact){
    const east=sim.x+dx*tail,south=sim.z+dz*tail
    const location=projectedStation(sim,east,south)
    const baseline=projectedHeight(path,east,south,location,wall)
    const floor=contactHeight(contact,location,east,south,baseline,true)-sim.y
    if(Number.isFinite(floor)){
      surface.target=Math.max(surface.target,floor+sim.car.height*.65)
      tailSampled=true
    }
  }
  let previous=0,level=0
  let height=-Infinity
  for(let row=direction>0?first:Math.ceil(last)-1;row>=first&&row<last;row+=direction){
    const point=path.get(row)
    const east=sim.x-point.x,south=sim.z-point.z
    const span=dz*point.rx-dx*point.rz
    if(!span)continue
    const fraction=(east*point.rz-south*point.rx)/span
    if(!(fraction>previous&&fraction<1))continue
    if(tailSampled&&fraction<=tail)continue
    const lateral=(east+dx*fraction)*point.rx+(south+dz*fraction)*point.rz
    const baseline=roadHeight(point,lateral,wall)
    const ground=contactHeight(contact,row,sim.x+dx*fraction,sim.z+dz*fraction,baseline,true)-sim.y
    if(!Number.isFinite(ground))continue
    if(fraction<=tail){
      previous=fraction;level=ground
      continue
    }
    if(!tailSampled&&height===-Infinity){
      const floor=level+(ground-level)*(tail-previous)/(fraction-previous)
      surface.target=Math.max(surface.target,floor+sim.car.height*.65)
    }
    const ratio=(fraction-tail)/(1-tail)
    const target=surface.target
    if(ground>target+(height-target)*ratio)height=target+(ground-target)/ratio
  }
  if(!tailSampled&&height===-Infinity&&tail>previous){
    const floor=level+(surface.ground-level)*(tail-previous)/(1-previous)
    surface.target=Math.max(surface.target,floor+sim.car.height*.65)
  }
  return Math.max(height,shoulderCrest(sim,x,z,station,wall,contact,tail,surface.target,false))
}

function projectedHeight(path,x,z,station,wall){
  const base=Math.floor(station),ratio=station-base
  return interpolateHeight(path.get(base),path.get(base+1),x,z,ratio,wall)
}

function interpolateHeight(first,next,x,z,ratio,wall){
  const start=(x-first.x)*first.rx+(z-first.z)*first.rz
  const end=(x-next.x)*next.rx+(z-next.z)*next.rz
  return roadHeight(first,start,wall)*(1-ratio)+roadHeight(next,end,wall)*ratio
}

function railRoom(sim,point,row,x,z,tunnel){
  const across=(x-point.x)*point.rx+(z-point.z)*point.rz
  const side=across<0?-1:1
  return side*(barrierOffset(sim.path,point,row,side,tunnel,sim,true)-across)-.2
}

function railExcess(sim,point,row,x,z,tunnel){
  const room=railRoom(sim,point,row,x,z,tunnel)
  if(room>=0)return 0
  const side=(x-point.x)*point.rx+(z-point.z)*point.rz
  return -Math.sign(side)*room
}

function barrierOffset(path,point,row,side,tunnel,position,ground=false){
  let inset=railInset(point,side)
  if(ground)inset=Math.max(inset,(side<0?point.wallInsetLeft:point.wallInsetRight)??inset)
  if(tunnel){
    const station=wrap(row*path.step,path.track.length)-tunnel[0]
    const gap=Math.abs(station)-tunnel[1]*.5
    let wall=Number.isFinite(position.yaw) ? .92+.72+.13*.5 : 1.475
    if(side>0&&position.settings?.quality>.8){
      const firstBox=33-tunnel[1]*.5
      const nearest=firstBox+36*Math.max(0,Math.min(5,Math.round((station-firstBox)/36)))
      const distance=Math.abs(station-nearest)-.725-path.step
      wall+=(.92+.827+.09*.5-wall)*smoothBlend(1-distance/3)
    }
    inset=Math.max(inset,wall*smoothBlend(1-(gap-path.step)/6))
  }
  return side*((point.width??path.track.width)+5.52-inset)
}

function visibleAhead(sim,east,south,ahead,originX=sim.x,originZ=sim.z,preview=true,station){
  const {road,path,progress}=sim
  if(ahead<=.2||!road||!path?.track||!path.step||!Number.isFinite(progress))return ahead
  const start=preview?progress/path.step:projectedStation(sim,originX,originZ)
  const end=station??projectedStation(sim,originX+east*ahead,originZ+south*ahead)
  const first=Math.floor(Math.min(start,end))-1,last=Math.ceil(Math.max(start,end))+1
  const tunnel=path.track.id==='MC'&&coveredSection(path.track,progress)
  let limit=ahead
  for(let side=-1;side<=1;side+=2){
    let previousAcross,previousDepth
    for(let row=first;row<=last;row++){
      const point=path.get(row)
      const offset=barrierOffset(path,point,row,side,tunnel,sim,true)-side*.2
      const dx=point.x-originX+point.rx*offset,dz=point.z-originZ+point.rz*offset
      const across=dz*east-dx*south,depth=dx*east+dz*south
      if(preview&&depth>0&&depth<limit&&Math.abs(across)<depth*.09){
        const blend=smoothBlend(Math.abs(across)/(depth*.09))
        limit=Math.min(limit,depth+(ahead-depth)*blend)
      }
      if(previousAcross*side>=0&&across*side<=0&&previousAcross!==across){
        const crossing=previousDepth+(depth-previousDepth)*previousAcross/(previousAcross-across)
        if(crossing>=0)limit=Math.min(crossing,limit)
      }
      previousAcross=across;previousDepth=depth
    }
  }
  return limit
}

function trackHeight(sim,x,z,distance,slope,surface,contact,origin=0,station){
  const {path,road,progress}=sim
  const tangent=origin+distance*slope
  let ground=tangent,framed=tangent
  if(surface){
    surface.deck=surface.ground=tangent
    surface.crest=-Infinity
  }
  if(distance&&path?.track&&path.step&&road&&Number.isFinite(progress)){
    station??=projectedStation(sim,x,z)
    const blend=smoothBlend(Math.min(Math.abs(distance),Math.abs(station*path.step-progress))/path.step)
    const wall=path.track.width+5.52
    const index=Math.floor(station),fraction=station-index
    const first=path.get(index),last=path.get(index+1)
    if(!surface){
      const tunnel=path.track.id==='MC'&&coveredSection(path.track,progress)
      const start=railExcess(sim,first,index,x,z,tunnel)*(1-fraction),end=railExcess(sim,last,index+1,x,z,tunnel)*fraction
      x-=start*first.rx+end*last.rx
      z-=start*first.rz+end*last.rz
    }
    const height=contactHeight(contact,station,x,z,interpolateHeight(first,last,x,z,fraction,wall))
    if(Number.isFinite(height))ground=height-sim.y
    const delta=ground-tangent
    framed+=blend*(surface?Math.min(.8,Math.max(-.8,delta)):delta)
    if(surface){
      const raised=contactHeight(contact,station,x,z,height,true)-sim.y
      surface.deck=ground
      surface.ground=Number.isFinite(raised)?Math.max(ground,raised):ground
      surface.crest=crestClearance(sim,x,z,station,wall,surface,contact)
    }
  }
  return framed
}

function forwardCrest(sim,east,south,ahead,distance,target,contact,base,end){
  const {path,road,progress}=sim
  if(ahead<1||!road||!path?.step||!Number.isFinite(progress))return -Infinity
  const wall=path.track.width+5.52
  const start=progress/path.step
  const first=Math.floor(Math.min(start,end))+1,last=Math.max(start,end)
  const tunnel=path.track.id==='MC'&&coveredSection(path.track,progress)
  let height=-Infinity
  for(let index=first;index<last;index++){
    const point=path.get(index)
    const span=east*point.rz-south*point.rx
    if(Math.abs(span)<1e-6)continue
    const along=((point.x-sim.x)*point.rz-(point.z-sim.z)*point.rx)/span
    if(along<=0||along>=ahead)continue
    const x=sim.x+east*along,z=sim.z+south*along
    const lateral=(x-point.x)*point.rx+(z-point.z)*point.rz
    const room=railRoom(sim,point,index,x,z,tunnel)
    if(room<=0)continue
    const floor=contactHeight(contact,index,x,z,roadHeight(point,lateral,wall),true)-sim.y
    if(!Number.isFinite(floor))continue
    const required=target+(floor+.12-target)*(ahead+distance)/(ahead-along)
    const visible=smoothBlend(Math.min(room/.35,along/.5,(ahead-along)/.5))
    height=Math.max(height,base+visible*Math.min(1.15,required-base))
  }
  return Math.max(height,shoulderCrest(sim,sim.x+east*ahead,sim.z+south*ahead,end,wall,contact,-distance/ahead,target,true))
}

function outsideSpan(car,camera,half){
  return Math.max(Math.min(car,camera),-Math.max(car,camera))-half
}

function bridgeCornerGap(across,along,endAcross,endAlong,halfWidth,halfLength){
  const lateral=endAcross-across,forward=endAlong-along
  const span=Math.abs(lateral)+Math.abs(forward)
  if(!span)return -Infinity
  return (Math.abs(across*forward-along*lateral)-halfWidth*Math.abs(forward)-halfLength*Math.abs(lateral))/span
}

function belowSpan(sim,height,ceiling,gap){
  const clearance=Math.max(.3,cameraSurface.corner+.04)
  const blend=smoothBlend(1-(gap-Math.max(portalMargin,clearance))/18)
  const excess=sim.y+height-ceiling+clearance
  return height-Math.max(0,excess)*blend
}

function underPanel(sim,height,ceiling,gap,sideGap,margin=.15){
  const blend=smoothBlend(1-(sideGap-margin)/1.35)
  if(!blend)return height
  return height-(height-belowSpan(sim,height,ceiling,gap))*blend
}

function slopedPadding(margin,slope){
  return Math.max(0,margin*Math.hypot(1,slope)-Math.max(.3,margin))
}

function gantryBrace(sim,height,gap,carSide,cameraSide,offset,level,halfWidth,halfLength,angle,margin){
  const sine=Math.sin(angle),cosine=Math.cos(angle)
  const edge=halfLength*sine+halfWidth*cosine
  const inner=Math.min(carSide,cameraSide)-offset
  const bottom=level-Math.min(halfLength*cosine+halfWidth*sine,(halfWidth-inner*cosine)/sine+slopedPadding(margin,cosine/sine))
  return underPanel(sim,height,bottom,gap,outsideSpan(carSide-offset,cameraSide-offset,edge),margin)
}

function hasGantry(id){
  return id!=='US7'&&id!=='US8'&&id!=='DE2'&&id!=='US9'
}

function mountedOffset(edge,width,span){
  return edge<=width&&width>0?edge*span/width:edge+span-width
}

function pitBoardLift(sim,east,south,distance,tail,height,target){
  const {path,progress}=sim
  if(!path?.track||!path.step||!Number.isFinite(progress))return 0
  const {id,length,width}=path.track
  if(!hasGantry(id)||!(width>0&&length>0)||Math.abs(wrap(progress,length)-57)>distance+18)return 0
  const point=path.get(Math.round(57/path.step))
  if(!(Math.abs(point.curve)<.002)||!Number.isFinite(point.bank))return 0
  const side=pitSide(id),wall=width+5.52
  const edge=wall-railInset(point,side)-1.12,span=point.width??width
  const offset=side*mountedOffset(edge,width,span)
  const dx=point.x+offset*point.rx-sim.x,dz=point.z+offset*point.rz-sim.z
  const depth=-dx*east-dz*south,across=dz*east-dx*south
  const angle=-side*.34
  const right=point.rx*Math.cos(angle)+point.rz*Math.sin(angle)
  const rear=point.rz*Math.cos(angle)-point.rx*Math.sin(angle)
  const facing=Math.abs(east*rear-south*right),turning=Math.abs(east*right+south*rear)
  const halfWidth=.756*facing+.065*turning,halfDepth=.756*turning+.065*facing
  const overlap=smoothBlend(1-(Math.abs(across)-halfWidth-.3)/.9)
  const gap=outsideSpan(depth,depth-distance,halfDepth)
  const blend=overlap*smoothBlend(1-(gap-.3)/10)
  if(!blend)return 0
  const base=roadHeight(point,offset,wall)-sim.y
  const top=base+4.044+.3,bottom=base+2.286
  const sine=Math.sin(sim.yaw),cosine=Math.cos(sim.yaw)
  const speed=(sim.speed??0)*(east*sine-south*cosine)+(sim.lat??0)*(east*cosine+south*sine)
  const lead=Math.max(0,Math.min(10,speed*.1))
  const farSide=depth+halfDepth+lead
  const sight=target+(height-target)*Math.max(0,Math.min(1,(farSide-tail)/Math.max(.1,distance-tail)))
  const obscured=smoothBlend((sight-bottom+.7)/.7)
  const nearCamera=smoothBlend(1-(distance-farSide-.3)/2)
  const fraction=distance>tail?Math.max(.01,Math.min(1,(depth-halfDepth-tail)/(distance-tail))):1
  const required=top+smoothBlend((distance-tail)/1.5)*Math.min(1.15,(top-target)*(1/fraction-1))
  return blend*Math.max(obscured,nearCamera)*Math.max(0,required-height)
}

function underGantry(sim,x,z,height,margin=.15){
  const {path,progress}=sim
  const {id,length}=path.track
  const laguna=id==='US9',station=laguna?27.9:36
  if(!laguna&&!hasGantry(id))return height
  const delta=wrap(progress,length)-station
  const separation=Math.abs(delta-Math.round(delta/length)*length)
  if(separation>35&&separation>Math.hypot(x-sim.x,z-sim.z)+1.35+Math.max(portalMargin,margin)+18+path.step)return height
  const point=path.get(laguna?0:Math.round(station/path.step))
  const shift=laguna?station:0
  const car=(sim.x-point.x)*point.rz-(sim.z-point.z)*point.rx-shift
  const camera=(x-point.x)*point.rz-(z-point.z)*point.rx-shift
  let carSide=(sim.x-point.x)*point.rx+(sim.z-point.z)*point.rz
  let cameraSide=(x-point.x)*point.rx+(z-point.z)*point.rz
  const gap=outsideSpan(car,camera,1.35)
  const reach=1.35+Math.max(portalMargin,margin)+Math.max(0,gap)
  if(Math.abs(camera-car)>portalMargin){
    const slope=(cameraSide-carSide)/(camera-car)
    carSide+=(Math.max(-reach,Math.min(reach,car))-car)*slope
    cameraSide+=(Math.max(-reach,Math.min(reach,camera))-camera)*slope
  }
  const approach=Math.sign(camera)*Math.max(0,Math.abs(camera)-1.35)
  const bank=laguna?0:point.bank??0,grade=laguna?0:point.grade??0
  const base=laguna?(tunnelElevation(path,station-2)+tunnelElevation(path,station+2))*.5:point.y+approach*grade
  const width=path.track.width??point.width??0,span=laguna?width:point.width??width
  const scale=width>0?span/width:1,walkway=span+5.93
  const timingOffset=mountedOffset(6.32,width,span)
  let ceiling=laguna?height:belowSpan(sim,height,Math.min(base+6.815,base+6.773+.37*grade),gap)
  const beam=outsideSpan(carSide,cameraSide,4.91/2)
  ceiling=Math.min(ceiling,underPanel(sim,height,base+5.985-.05*grade,gap,beam,margin))
  if(gantryClocks.has(id)){
    const edge=width+5.52-1.61,radius=.771
    const lateral=outsideSpan(carSide-edge,cameraSide-edge,radius)
    const inner=Math.max(0,lateral+radius-Math.max(.3,margin))
    const bottom=base+6.02-edge*bank-Math.sqrt(Math.max(0,radius*radius-inner*inner))
    ceiling=Math.min(ceiling,underPanel(sim,height,bottom,gap,lateral,margin))
  }
  for(let column=-2;column<=2;column++){
    const offset=column*.814*scale
    const lights=outsideSpan(carSide-offset,cameraSide-offset,.733/2)
    ceiling=Math.min(ceiling,underPanel(sim,height,base+5.33-.18*grade-offset*bank,gap,lights,margin))
  }
  for(let side=-1;side<=1;side+=2){
    const support=side*2.34*scale
    const post=outsideSpan(carSide-support,cameraSide-support,.13/2)
    ceiling=Math.min(ceiling,underPanel(sim,height,base+5.69-.024*grade-support*bank,gap,post,margin))
    const offset=side*timingOffset
    const panel=outsideSpan(carSide-offset,cameraSide-offset,5.44/2)
    ceiling=Math.min(ceiling,underPanel(sim,height,base+5.36-.13*grade-offset*bank,gap,panel,margin))
    if(laguna||!(span>0))continue
    for(let segment=1;segment<8;segment+=2){
      const mount=side*mountedOffset((segment+.5)*(width+5.93)/8,width,span)
      const strip=outsideSpan(carSide-mount,cameraSide-mount,1.09/2)
      ceiling=Math.min(ceiling,underPanel(sim,height,base+6.647-.35*grade-mount*bank,gap,strip,margin))
    }
    const upright=walkway-.91,diagonal=walkway-1.44
    ceiling=Math.min(ceiling,gantryBrace(sim,height,gap,carSide*side,cameraSide*side,upright,base+6.05+.23*grade-side*upright*bank,.086,1.43,.74,margin))
    ceiling=Math.min(ceiling,gantryBrace(sim,height,gap,carSide*side,cameraSide*side,diagonal,base+6.33+.35*grade-side*diagonal*bank,.065,1.72,1.34,margin))
  }
  return ceiling
}

function tunnelFrame(path,center){
  const phase=center/path.step,index=Math.floor(phase),weight=phase-index
  const start=path.get(index),end=path.get(index+1)
  const rightX=start.rx+(end.rx-start.rx)*weight,rightZ=start.rz+(end.rz-start.rz)*weight
  const scale=1/Math.hypot(rightX,rightZ)
  entrance.set(start.x+(end.x-start.x)*weight,start.z+(end.z-start.z)*weight,rightZ*scale,-rightX*scale)
  return (start.width??path.track.width)*(1-weight)+(end.width??path.track.width)*weight
}

function tunnelBay(path,x,z,center,margin,adjacentRoof){
  const width=tunnelFrame(path,center)
  const east=x-entrance.x,south=z-entrance.y
  const offset=east*entrance.z+south*entrance.w
  const lateral=Math.abs(south*entrance.z-east*entrance.w)
  const wall=width+5.52-.92-lateral
  const entry=tunnelElevation(path,center-3),exit=tunnelElevation(path,center+3)
  const slope=(exit-entry)/6
  const base=(entry+exit)*.5+slope*offset
  const sideBeam=6.7-1.115*Math.hypot(1,slope)-slopedPadding(margin,slope)
  const diagonal=5.585+(wall-.81)*1.3-slopedPadding(margin,Math.hypot(1.3,slope))
  const clearance=Math.min(6.9-slopedPadding(margin,slope),Math.max(sideBeam,diagonal))
  const roof=base+clearance
  if(adjacentRoof==null||roof>=adjacentRoof)return adjacentRoof??roof
  const endGap=Math.abs(offset)-3.25-1.115*Math.abs(slope)/Math.hypot(1,slope)
  const coverage=smoothBlend(1-(endGap-Math.max(.3,margin))/.8)
  return adjacentRoof+(roof-adjacentRoof)*coverage
}

function underTunnel(sim,x,z,height,station,depth,margin,eyeStation){
  const {path}=sim
  const first=station-depth*.5,last=station+depth*.5
  const car=wrap(sim.progress,path.track.length)
  const camera=wrap((eyeStation??projectedStation(sim,x,z))*path.step,path.track.length)
  const gap=outsideSpan(car-station,camera-station,depth*.5)
  const center=Math.max(first+3,Math.min(last-3,first+3+6*Math.floor((camera-first)/6)))
  let roof=tunnelBay(path,x,z,center,margin)
  for(let side=-1;side<=1;side+=2){
    const adjacent=center+6*side
    if(adjacent>first&&adjacent<last&&Math.abs(camera-adjacent)<5.5)roof=tunnelBay(path,x,z,adjacent,margin,roof)
  }
  const ceiling=belowSpan(sim,height,roof,gap-.69)
  if(Math.min(camera,car)>first+24)return ceiling
  tunnelFrame(path,first+3)
  const carOffset=(sim.x-entrance.x)*entrance.z+(sim.z-entrance.y)*entrance.w
  const cameraOffset=(x-entrance.x)*entrance.z+(z-entrance.y)*entrance.w
  const portalGap=outsideSpan(carOffset+3.4,cameraOffset+3.4,.285)
  if(portalGap>18.4)return ceiling
  const portal=(tunnelElevation(path,first)+tunnelElevation(path,first+6))*.5+6.845
  return Math.min(ceiling,belowSpan(sim,height,portal,portalGap))
}

function bridgeOffset(sim,x,z,centerX,centerZ,east,south,half){
  const car=(sim.x-centerX)*east+(sim.z-centerZ)*south
  const camera=(x-centerX)*east+(z-centerZ)*south
  const carSide=(sim.z-centerZ)*east-(sim.x-centerX)*south
  const cameraSide=(z-centerZ)*east-(x-centerX)*south
  const widest=Math.max(Math.abs(carSide),Math.abs(cameraSide))
  const span=Math.abs(camera-car)
  if(span<1e-8)return widest
  const near=Math.max(-half,Math.min(half,car))
  const far=Math.max(-half,Math.min(half,camera))
  const delta=(cameraSide-carSide)/(camera-car)
  const clipped=near===far?Math.abs(Math.abs(car)<Math.abs(camera)?carSide:cameraSide):
    Math.max(Math.abs(carSide+delta*(near-car)),Math.abs(cameraSide+delta*(far-camera)))
  return widest+(clipped-widest)*smoothBlend(span/portalMargin)
}

function bridgeGrade(point,plane){
  const grade=point.grade??0
  const slope=grade/Math.sqrt(Math.max(1e-8,1-grade*grade))
  const forward=plane.z*point.rz-plane.w*point.rx
  const right=plane.z*point.rx+plane.w*point.rz
  return (slope*forward-(point.bank??0)*right)/(plane.z*plane.z+plane.w*plane.w)
}

function underBridge(sim,x,z,height,margin=.15,eyeSection,photoCenter,eyeStation){
  const {path,progress}=sim
  const section=coveredSection(path.track,progress)??eyeSection
  if(!section)return height
  const {id}=path.track
  const [station,depth]=section
  if(id==='MC')return underTunnel(sim,x,z,height,station,depth,margin,eyeStation)
  if(id==='JP'&&depth===24){
    const upper=path.get(Math.round(4691/path.step))
    const along=(x-upper.x)*upper.rz-(z-upper.z)*upper.rx
    const across=(x-upper.x)*upper.rx+(z-upper.z)*upper.rz
    const carAlong=(sim.x-upper.x)*upper.rz-(sim.z-upper.z)*upper.rx
    const carAcross=(sim.x-upper.x)*upper.rx+(sim.z-upper.z)*upper.rz
    const grade=upper.grade??0
    const scale=Math.hypot(1,grade),deck=(upper.width??path.track.width)+5.83
    const base=upper.y+along*grade-slopedPadding(margin,grade)
    const start=carAlong*scale,end=along*scale
    const deckEdge=outsideSpan(carAcross,across,deck)
    const slabGap=Math.max(deckEdge,outsideSpan(start-.76*grade,end-.76*grade,31),
      bridgeCornerGap(carAcross,start-.76*grade,across,end-.76*grade,deck,31))
    const girderGap=Math.max(deckEdge,outsideSpan(start-2.155*grade,end-2.155*grade,28),
      bridgeCornerGap(carAcross,start-2.155*grade,across,end-2.155*grade,deck,28))
    let ceiling=Math.min(belowSpan(sim,height,base-.76*scale,slabGap),belowSpan(sim,height,base-2.155*scale,girderGap))
    const spacing=(deck-.48)/4
    const edge=outsideSpan(carAcross,across,deck+.5)
    for(let side=-1;side<=1;side+=2){
      const cap=side*28+3.2305*grade
      const support=side*(28-1.11)+3.7715*grade
      const capGap=Math.max(outsideSpan(start-cap,end-cap,1.72),bridgeCornerGap(carAcross,start-cap,across,end-cap,deck+.5,1.72))
      ceiling=Math.min(ceiling,underPanel(sim,height,base-3.2305*scale,edge,capGap,margin))
      const alongGap=outsideSpan(start-support,end-support,.56)
      if(alongGap>=margin+1.35)continue
      let supportGap=Infinity
      for(let column=-4;column<=4;column++){
        const left=carAcross-column*spacing,right=across-column*spacing
        const gap=Math.max(alongGap,outsideSpan(left,right,.644),bridgeCornerGap(left,start-support,right,end-support,.644,.56))
        supportGap=Math.min(supportGap,gap)
        if(supportGap<=margin)break
      }
      ceiling=Math.min(ceiling,underPanel(sim,height,base-3.7715*scale,edge,supportGap,margin))
    }
    return ceiling
  }
  const center=path.get(Math.round(station/path.step))
  let clearance
  if(depth===4){
    const span=(center.width??path.track.width)+5.52+2.25
    const lateral=bridgeOffset(sim,x,z,center.x,center.z,center.rz,-center.rx,1.54+margin)
    const slope=4.1/3.6
    const underside=id==='IT'&&sim.settings?.quality>.8?5.951-.072*.5:6.175
    clearance=Math.min(underside,2+(span-lateral)*slope-.24*Math.hypot(1,slope)-slopedPadding(margin,slope))
  }
  else if(id==='IT'&&depth===15)clearance=6.135
  else if(id==='US5')clearance=depth===3.6?6.622:6.028
  else if(id==='CA')clearance=6.305
  else if(id==='US2')clearance=7.2
  else if(id==='AE')clearance=8.315
  else if(id==='CN'){
    const bay=Math.max(1,Math.round(12/path.step))*path.step
    const entry=tunnelElevation(path,station-bay),exit=tunnelElevation(path,station+bay)
    clearance=(entry+exit)*.5-center.y+16.58
  }
  else if(id==='SG')clearance=17.59
  else if(id==='FR'){
    const radius=(center.width??path.track.width)+5.52+2.9-1.735
    const across=bridgeOffset(sim,x,z,center.x,center.z,center.rz,-center.rx,3.22+margin)
    clearance=Math.sqrt(Math.max(0,radius*radius-across*across))-3.5
    if(margin>.15){
      const inner=Math.max(0,radius-margin)
      clearance=Math.min(clearance,Math.sqrt(Math.max(0,inner*inner-across*across))-3.5+Math.max(.3,margin))
    }
  }else if(id!=='US9')return height
  let deck
  if(depth===4||id==='FR'){
    const half=id==='FR'?3.22:1.54
    entrance.set(center.x-half*center.rz,center.z+half*center.rx,center.rz,-center.rx)
    exit.set(center.x+half*center.rz,center.z-half*center.rx,center.rz,-center.rx)
  }else deck=deckPlanes(path,section,entrance,exit)
  let ceiling
  if(id==='US9'){
    if(depth===3.92)ceiling=deck+(.7775-.824)
    else{
      const east=entrance.z,south=entrance.w
      const centerX=(entrance.x+exit.x)*.5,centerZ=(entrance.y+exit.y)*.5
      const car=(sim.x-centerX)*east+(sim.z-centerZ)*south
      const camera=(x-centerX)*east+(z-centerZ)*south
      const halfSpan=(section[3]+section[4])*.5
      const slope=3.48/3.26
      const capInset=halfSpan-bridgeOffset(sim,x,z,centerX,centerZ,east,south,depth*.5+.36+margin)
      let clearance=6.512-.282*smoothBlend(1-(capInset-1.41-margin)/1.35)
      for(let side=-1;side<=1;side+=2){
        const shift=side*(depth*.5-.26)
        const gap=outsideSpan(car-shift,camera-shift,.245)
        const coverage=smoothBlend(1-(gap-margin)/1.35)
        if(!coverage)continue
        const lateral=bridgeOffset(sim,x,z,centerX+east*shift,centerZ+south*shift,east,south,.245+margin)
        const inset=halfSpan-lateral
        const brace=3.33+inset*slope-.245*Math.hypot(1,slope)-slopedPadding(margin,slope)
        clearance=Math.min(clearance,6.512+coverage*Math.min(0,brace-6.512))
      }
      ceiling=deck-6.54+clearance
    }
  }else{
    if(id==='US5'&&depth===3.6&&sim.settings?.quality>.8){
      const along=(x-center.x)*center.rz-(z-center.z)*center.rx
      const across=(x-center.x)*center.rx+(z-center.z)*center.rz-1.85
      const carAlong=(sim.x-center.x)*center.rz-(sim.z-center.z)*center.rx
      const carAcross=(sim.x-center.x)*center.rx+(sim.z-center.z)*center.rz-1.85
      const bay=56.1/18
      const first=Math.max(-9,Math.ceil((Math.min(across,carAcross)-margin-1.5)/bay))
      const last=Math.min(9,Math.floor((Math.max(across,carAcross)+margin+1.5)/bay))
      for(let column=first;column<=last;column++){
        const start=carAcross-column*bay,end=across-column*bay
        const support=outsideSpan(start,end,.145)
        clearance=Math.min(clearance,6.622-.0135*smoothBlend(1-(support-margin)/1.35))
        if(column%3)continue
        const light=Math.max(outsideSpan(start,end,.125),outsideSpan(carAlong,along,.56),bridgeCornerGap(start,carAlong,end,along,.125,.56))
        clearance=Math.min(clearance,6.622-.1345*smoothBlend(1-(light-margin)/1.35))
      }
    }
    ceiling=center.y+clearance
  }
  const cameraBefore=(entrance.x-x)*entrance.z+(entrance.y-z)*entrance.w
  const cameraAfter=(x-exit.x)*exit.z+(z-exit.y)*exit.w
  const before=Math.min(cameraBefore,(entrance.x-sim.x)*entrance.z+(entrance.y-sim.z)*entrance.w)
  const after=Math.min(cameraAfter,(sim.x-exit.x)*exit.z+(sim.z-exit.y)*exit.w)
  const deckBottom=ceiling
  if(cameraBefore>0)ceiling-=cameraBefore*bridgeGrade(center,entrance)
  if(cameraAfter>0)ceiling+=cameraAfter*bridgeGrade(center,exit)
  const beyond=Math.max(cameraBefore,cameraAfter)-1.5-margin
  if(photoCenter&&beyond>0&&sim.car?.length>0&&sim.car.width>0){
    const portal=cameraBefore>cameraAfter?entrance:exit
    const offset=(photoCenter.x-portal.x)*portal.z+(photoCenter.z-portal.y)*portal.w
    const radius=Math.hypot(sim.car.length,sim.car.width)*.5
    const reach=Math.max(0,cameraBefore>cameraAfter?offset:-offset)+radius+1.5+margin
    const slope=depth===4?4.1/3.6:id==='FR'?Math.tan(12*Math.PI/35):id==='US9'?3.48/3.26:0
    const room=deckBottom-Math.max(.3,margin)-photoCenter.y-sim.car.height*.75-radius*slope
    if(room>0){
      const sight=deckBottom+room*beyond/reach
      ceiling+=smoothBlend(beyond/2)*Math.max(0,sight-ceiling)
    }
  }
  return belowSpan(sim,height,ceiling,Math.max(before,after))
}

function cameraClearance(sim,x,z,height,margin,eyeSection,photoCenter,eyeStation){
  if(!sim.path?.track||!sim.path.step||!Number.isFinite(sim.progress))return height
  return Math.max(cameraSurface.minimum,Math.min(underBridge(sim,x,z,height,margin,eyeSection,photoCenter,eyeStation),underGantry(sim,x,z,height,margin)))
}

function roadRise(road,forward,lateral){
  const grade=road.grade??0
  return forward*grade/Math.sqrt(Math.max(1e-8,1-grade*grade))-lateral*(road.bank??0)
}

function predictRivalPlane(path,vehicle,rival,heading,scale,travel,horizon,station){
  const initial=heading-rival.road.yaw
  const bend=travel*(rival.road.curve??0)
  if(!(path.step>0&&vehicle.base>0&&path.get&&Number.isFinite(initial+bend+station+travel)))return
  rivalPose.station=station
  rivalPose.side=rival.side??0
  rivalPose.heading=initial
  contactPlane(path,vehicle,rivalPose,scale,0,0,rivalPlane)
  const grade=rivalPlane.grade,bank=rivalPlane.bank
  rivalPose.station+=travel
  rivalPose.side+=horizon*((rival.sideSpeed??0)+.5*horizon*(rival.laneAccel??0))
  rivalPose.heading+=horizon*(rival.yawRate??0)-bend
  contactPlane(path,vehicle,rivalPose,scale,0,0,rivalPlane)
  const offset=initial-bend
  const forward=rivalPlane.grade*Math.cos(offset)+rivalPlane.bank*Math.sin(offset)
  const right=rivalPlane.bank*Math.cos(offset)-rivalPlane.grade*Math.sin(offset)
  if(!Number.isFinite(grade+bank+forward+right))return
  rivalPlane.grade=forward-grade*Math.cos(initial)-bank*Math.sin(initial)
  rivalPlane.bank=right-bank*Math.cos(initial)+grade*Math.sin(initial)
  return rivalPlane
}

function tailDistance(facing,turning,halfLength,halfWidth){
  return 1/Math.max(Math.abs(facing)/halfLength,Math.abs(turning)/halfWidth)
}

function rivalRoof(road,heading,heave,height,rotation,gradeChange=0,bankChange=0){
  if(rotation){
    const offset=heading+rotation.y
    const grade=Math.tan(rotation.x)+gradeChange,bank=Math.tan(rotation.z)/Math.cos(rotation.x)+bankChange
    const forward=grade*Math.cos(offset)+bank*Math.sin(offset)
    const right=bank*Math.cos(offset)-grade*Math.sin(offset)
    roofFrame.pitch=Math.atan(forward)
    roofFrame.roll=Math.atan(right*Math.cos(roofFrame.pitch))
  }else if(Number.isFinite(road.grade))roadFrame(road,heading,roofFrame)
  else{
    const offset=heading-road.yaw
    roofFrame.pitch=Math.atan(-road.bank*Math.sin(offset))
    roofFrame.roll=Math.atan(-road.bank*Math.cos(offset)*Math.cos(roofFrame.pitch))
  }
  roofMatrix.makeRotationFromEuler(roofAngles.set(roofFrame.pitch,-heading,roofFrame.roll,'YXZ'))
  const axes=roofMatrix.elements
  const raisedX=axes[4]*heave,raisedY=axes[5]*heave,raisedZ=axes[6]*heave
  roofMatrix.multiply(localMatrix)
  roofFrame.x=raisedX+axes[4]*height
  roofFrame.y=raisedY+axes[5]*height
  roofFrame.z=raisedZ+axes[6]*height
}

function splitProfileEdge(profile,start,end,first,last,low,step){
  for(let slot=Math.min(first,last);slot<Math.max(first,last);slot++){
    const fraction=(low+(slot+1)*step-start.z)/(end.z-start.z)
    profilePoint.lerpVectors(start,end,Math.max(0,Math.min(1,fraction)))
    profile[slot].expandByPoint(profilePoint)
    profile[slot+1].expandByPoint(profilePoint)
  }
}

const profileSections=8
const profileBoxes=()=>Array.from({length:profileSections},()=>new Box3())

function addProfilePanel(profile,mesh,low,step){
  const {index,attributes:{position}}=mesh.geometry
  const count=index?index.count:position.count
  profileMatrix.compose(mesh.position,mesh.quaternion,mesh.scale)
  const identity=profileMatrix.equals(identityMatrix)
  const [first,second,last]=profileFace
  for(let start=0;start+2<count;start+=3){
    first.fromBufferAttribute(position,index?index.getX(start):start)
    second.fromBufferAttribute(position,index?index.getX(start+1):start+1)
    last.fromBufferAttribute(position,index?index.getX(start+2):start+2)
    if(!identity){
      first.applyMatrix4(profileMatrix)
      second.applyMatrix4(profileMatrix)
      last.applyMatrix4(profileMatrix)
    }
    const begin=Math.max(0,Math.min(profile.length-1,Math.floor((first.z-low)/step)))
    const middle=Math.max(0,Math.min(profile.length-1,Math.floor((second.z-low)/step)))
    const end=Math.max(0,Math.min(profile.length-1,Math.floor((last.z-low)/step)))
    profile[begin].expandByPoint(first)
    profile[middle].expandByPoint(second)
    profile[end].expandByPoint(last)
    if(begin!==middle)splitProfileEdge(profile,first,second,begin,middle,low,step)
    if(middle!==end)splitProfileEdge(profile,second,last,middle,end,low,step)
    if(end!==begin)splitProfileEdge(profile,last,first,end,begin,low,step)
  }
}

function rivalProfile(shape,opponents,car){
  if(shape.profile)return shape.profile
  const shared=!shape.needsRestoredBounds&&fieldProfiles.get(opponents)
  if(shared&&shared.car===car&&shared.bounds.equals(shape.fixed)&&shared.count===shape.panels.length){
    shape.profile=shared.profile
    return shape.profile
  }
  const profile=profileBoxes()
  const low=shape.fixed.min.z,step=(shape.fixed.max.z-low)/profile.length
  for(const panel of shape.panels){
    const {mesh,box,version}=panel
    const slot=Math.max(0,Math.min(profile.length-1,Math.floor((box.min.z-low)/step)))
    if(box.max.z<=low+(slot+1)*step){
      profile[slot].union(box)
      continue
    }
    if(!shape.needsRestoredBounds){
      addProfilePanel(profile,mesh,low,step)
      continue
    }
    // Damaged bodies lose the combined profile whenever a panel deforms.
    // Unchanged panels remain valid if the longitudinal cut planes stay put.
    const cache=panel.sectionCache??={boxes:profileBoxes()}
    if(cache.version!==version||cache.low!==low||cache.step!==step){
      for(const section of cache.boxes)section.makeEmpty()
      addProfilePanel(cache.boxes,mesh,low,step)
      cache.version=version;cache.low=low;cache.step=step
    }
    for(let section=0;section<profile.length;section++)profile[section].union(cache.boxes[section])
  }
  shape.profile=profile.filter(box=>!box.isEmpty())
  if(!shape.needsRestoredBounds)fieldProfiles.set(opponents,{car,bounds:shape.fixed.clone(),count:shape.panels.length,profile:shape.profile})
  return shape.profile
}

function rivalTyres(wheels,base,heave,model,tyreBoxes){
  if(!wheels?.length||!Number.isFinite(base))return 0
  axleMatrix.copy(localMatrix).setPosition(0,heave,0).invert()
  let count=0
  for(let index=0;index<Math.min(wheels.length,4);index++){
    const mount=model?.wheels?.[index],pivot=mount?.pivot
    const wheelIndex=mount?.index??index,wheel=wheels[wheelIndex]
    if(!Number.isFinite(wheel?.offset)||!(wheel.tyreWidth>0&&wheel.radius>0))continue
    const width=wheel.tyreWidth*.5,radius=wheel.radius
    const box=tyreBoxes[count++]
    box.min.set(-width,-radius,-radius);box.max.set(width,radius,radius)
    if(pivot)wheelMatrix.compose(pivot.position,pivot.quaternion,pivot.scale)
    else{
      const height=(wheel.rollingRadius??radius)+(wheel.bump??0)+(model?.deckOffsets?.[wheelIndex]??0)
      wheelMatrix.makeRotationY(-(wheel.steer??0)).setPosition(wheel.offset,height,wheelIndex<2?-base*.5:base*.5)
    }
    box.applyMatrix4(wheelMatrix.premultiply(axleMatrix))
  }
  return count
}

function trafficGap(sim,rival){
  if(!Number.isFinite(rival.distance)||!Number.isFinite(sim.progress))return Infinity
  const gap=rival.distance-sim.progress,length=sim.path.track.length
  return length>0&&Number.isFinite(length)?gap-Math.round(gap/length)*length:gap
}

function trafficFrameAt(index,sim,contact,east,south,elevation,model,gap){
  const rival=sim.rivals[index]
  let frame=trafficFrames.get(rival)
  if(!frame){frame={};trafficFrames.set(rival,frame)}
  if(frame.serial===trafficFrame)return frame
  frame.serial=trafficFrame
  if(separateRoads(sim,rival,gap,east,south,Infinity)){
    frame.level=0
    frame.ground=NaN
    frame.shape=undefined
    return frame
  }
  frame.ground=trafficGround(sim,east,south,contact)
  frame.level=trafficLevel(sim,frame.ground,elevation)
  frame.shape=frame.level?vehicleBounds(model?.body):undefined
  return frame
}

function trafficTyres(shape,rival,car,heave,model){
  if(shape.trafficFrame===trafficFrame)return shape.tyres
  shape.trafficFrame=trafficFrame
  const boxes=shape.tyreBoxes??=Array.from({length:4},()=>new Box3())
  const bounds=shape.trafficBounds??=new Box3()
  shape.tyres=rivalTyres(rival.wheels,car.base,heave,model,boxes)
  bounds.copy(shape.bounds)
  for(let wheel=0;wheel<shape.tyres;wheel++)bounds.union(boxes[wheel])
  return shape.tyres
}

function edgeSeparation(across,depth,right,back,extent){
  const length=Math.hypot(right,back)
  return length>1e-8?(Math.abs(across*back-depth*right)-extent)/length:0
}

function rivalSilhouette(shape,profile,tyres,across,depth,centerY,roofHeight,aimX,aimZ,tail,distance,camera,target,corner,currentLevel,sideRay=false,entryFade=.65){
  const axes=roofMatrix.elements
  const facing=aimX*axes[2]-aimZ*axes[0],turning=aimX*axes[10]-aimZ*axes[8]
  const rightDepth=-aimX*axes[0]-aimZ*axes[2],backDepth=-aimX*axes[8]-aimZ*axes[10]
  const riseAcross=aimX*axes[6]-aimZ*axes[4],riseDepth=-aimX*axes[4]-aimZ*axes[6]
  const {min,max}=shape.trafficBounds
  const side=across+((min.x+max.x)*facing+(min.z+max.z)*turning+(min.y+max.y-2*roofHeight)*riseAcross)*.5
  const span=((max.x-min.x)*Math.abs(facing)+(max.z-min.z)*Math.abs(turning)+(max.y-min.y)*Math.abs(riseAcross))*.5
  if(Math.abs(side)>span+(sideRay?0:corner+.35))return 0
  let lift=0
  const staticCount=profile.length+tyres
  for(let index=0;index<staticCount+shape.parts.length;index++){
    let box=profile[index]
    if(index>=profile.length&&index<staticCount)box=shape.tyreBoxes[index-profile.length]
    if(!box){
      const part=shape.parts[index-staticCount]
      if(!part.visible)continue
      box=part.projected
    }
    const right=(box.min.x+box.max.x)*.5,rear=(box.min.z+box.max.z)*.5
    const width=(box.max.x-box.min.x)*.5,length=(box.max.z-box.min.z)*.5
    const up=box.max.y-roofHeight
    const lateral=across+right*facing+rear*turning+up*riseAcross
    const longitudinal=depth+right*rightDepth+rear*backDepth+up*riseDepth
    const reach=width*Math.abs(facing)+length*Math.abs(turning)
    const halfDepth=width*Math.abs(rightDepth)+length*Math.abs(backDepth)
    const thickness=(box.max.y-box.min.y)*.5
    const elevation=centerY+right*axes[1]+rear*axes[9]+up*axes[5]
    const variation=Math.abs(width*axes[1])+Math.abs(length*axes[9])
    const top=elevation+variation,bottom=elevation-variation-2*thickness*axes[5]
    if(bottom>Math.max(camera,target)+corner+.12)continue
    if(!sideRay&&top+corner>camera&&bottom<=camera+corner+.12){
      const offset=lateral-thickness*riseAcross,range=longitudinal-distance-thickness*riseDepth
      const sideGap=Math.max(0,Math.abs(offset)-reach-thickness*Math.abs(riseAcross))
      const endGap=Math.max(0,Math.abs(range)-halfDepth-thickness*Math.abs(riseDepth))
      const gap=Math.hypot(sideGap,endGap)
      if(gap<corner+.35){
        const separation=Math.max(gap,
          edgeSeparation(offset,range,facing,rightDepth,length*axes[5]+thickness*Math.abs(axes[9])),
          edgeSeparation(offset,range,turning,backDepth,width*axes[5]+thickness*Math.abs(axes[1])),
          edgeSeparation(offset,range,riseAcross,riseDepth,width*Math.abs(axes[9])+length*Math.abs(axes[1])))
        const clearance=(top+corner-camera)*smoothBlend(1-(separation-corner)/.35)*smoothBlend(1-(bottom-camera-corner)/.12)
        if(currentLevel)cameraSurface.trafficClearance=Math.max(cameraSurface.trafficClearance,currentLevel*clearance)
        lift=Math.max(lift,clearance)
      }
    }
    if(distance<=tail||longitudinal+halfDepth<=tail||longitudinal-halfDepth>=distance)continue
    const overlap=smoothBlend((reach-Math.abs(lateral))/.28)
    if(!overlap)continue
    let front=longitudinal-halfDepth,back=longitudinal+halfDepth
    if(Math.abs(turning)>1e-8){
      const center=longitudinal-lateral*backDepth/turning,span=width*axes[5]/Math.abs(turning)
      front=Math.max(front,center-span);back=Math.min(back,center+span)
    }
    if(Math.abs(facing)>1e-8){
      const center=longitudinal-lateral*rightDepth/facing,span=length*axes[5]/Math.abs(facing)
      front=Math.max(front,center-span);back=Math.min(back,center+span)
    }
    if(front>=distance||back<=tail||front>=back)continue
    const coverage=overlap*smoothBlend((distance-front)/.45)*smoothBlend((back-tail)/entryFade)
    front=Math.max(front,tail);back=Math.min(back,distance)
    const roof=elevation+.06+lateral*riseAcross/axes[5]
    const slope=-riseDepth/axes[5]
    const sightSlope=(camera-target)/(distance-tail)
    const clearanceAtTail=target-roof+.06+2*thickness/axes[5]+(longitudinal-tail)*slope
    const sightGap=clearanceAtTail+Math.max((front-tail)*(sightSlope-slope),(back-tail)*(sightSlope-slope))
    const weight=coverage*smoothBlend(1+sightGap/.12)
    if(!weight)continue
    const first=(roof+(front-longitudinal)*slope-target)/Math.max(.5,front-tail)
    const last=(roof+(back-longitudinal)*slope-target)/Math.max(.5,back-tail)
    const required=target+Math.max(first,last)*(distance-tail)
    lift=Math.max(lift,weight*Math.min(1.15,required-camera))
  }
  return lift
}

function sideEdge(offset,facing,turning,halfLength,halfWidth){
  const along=Math.abs(facing)>1e-6?(halfLength+Math.sign(facing)*offset*turning)/Math.abs(facing):Infinity
  const lateral=Math.abs(turning)>1e-6?(halfWidth-Math.sign(turning)*offset*facing)/Math.abs(turning):Infinity
  return Math.min(along,lateral)
}

function shoulderGap(offset,across,depth,distance,heading,halfLength,halfWidth){
  const edge=sideEdge(offset,Math.cos(heading),Math.sin(heading),halfLength,halfWidth)
  const fraction=Math.max(0,Math.min(1,(distance-depth)/Math.max(.3,distance-edge)))
  return across-offset*fraction
}

function addTrafficSample(count,fraction){
  if(!(fraction>0&&fraction<=1))return count
  for(let index=1;index<count;index++)if(Math.abs(trafficSamples[index]-fraction)<1e-6)return count
  trafficSamples[count]=fraction
  return count+1
}

function shoulderRise(sim,contact,east,south,offset,facing,turning,halfLength,halfWidth){
  if(!contact||!sim.road||!sim.path.step||!Number.isFinite(sim.progress))return 0
  const edge=sideEdge(offset,facing,turning,halfLength,halfWidth)
  const across=sim.x-east*edge-south*offset,along=sim.z-south*edge+east*offset
  const station=projectedStation(sim,across,along)
  const baseline=projectedHeight(sim.path,across,along,station,sim.path.track.width+5.52)
  const height=contactHeight(contact,station,across,along,baseline,true)-sim.y
  const pitch=carPlane.grade*facing-carPlane.bank*turning
  const bank=carPlane.grade*turning+carPlane.bank*facing
  const plane=carPlane.height-.008-edge*pitch+offset*bank
  return Number.isFinite(height)?Math.max(0,Math.min(.25,height-plane)):0
}

function sideSight(shape,profile,tyres,across,depth,centerY,roofHeight,aimX,aimZ,distance,camera,offset,facing,turning,halfLength,halfWidth,rise){
  const edge=sideEdge(offset,facing,turning,halfLength,halfWidth),gap=distance-edge
  if(gap<=.3)return 0
  const span=Math.hypot(gap,offset),sine=offset/span,cosine=gap/span
  const east=aimX*cosine-aimZ*sine,south=aimZ*cosine+aimX*sine
  const side=across*cosine+(depth-distance)*sine
  const range=span+(depth-distance)*cosine-across*sine
  const pitch=tailPlane.grade*facing-tailPlane.bank*turning
  const bank=tailPlane.grade*turning+tailPlane.bank*facing
  const height=tailPlane.height-edge*pitch+offset*bank+rise
  return smoothBlend((gap-.3)/.9)*rivalSilhouette(shape,profile,tyres,side,range,centerY,roofHeight,east,south,0,span,camera,height,0,false,true)
}

function trafficGround(sim,east,south,contact,seed){
  const {path,road,progress}=sim
  if(!road)return NaN
  if(path.step&&Number.isFinite(progress)){
    let station=Number.isFinite(seed)?seed:projectedStation(sim,east,south)
    for(let iteration=0;iteration<3;iteration++){
      const next=refineStation(path,east,south,station)
      const shift=Math.abs(next-station)
      station=next
      if(shift*path.step<.02)break
    }
    const baseline=projectedHeight(path,east,south,station,path.track.width+5.52)
    if(Number.isFinite(baseline))return contactHeight(contact,station,east,south,baseline)
  }
  if(Number.isFinite(seed))return NaN
  const offsetX=east-sim.x,offsetZ=south-sim.z
  return sim.y+roadRise(road,offsetX*road.rz-offsetZ*road.rx,offsetX*road.rx+offsetZ*road.rz)
}

function trafficLevel(sim,ground,elevation){
  if(!Number.isFinite(ground)||!Number.isFinite(elevation))return 1
  const difference=Math.abs(elevation-ground)
  return smoothBlend(1-(difference-.55)/Math.max(.65,sim.car.height))
}

function predictedRailRoom(sim,station,east,south,width){
  const {path}=sim
  const row=Math.floor(station),fraction=station-row
  const tunnel=path.track.id==='MC'&&coveredSection(path.track,station*path.step)
  const first=railRoom(sim,path.get(row),row,east,south,tunnel)
  const last=railRoom(sim,path.get(row+1),row+1,east,south,tunnel)
  const room=first+(last-first)*fraction
  return Number.isFinite(room)&&width>0?smoothBlend(room/Math.max(.2,width*.5-.2)):1
}

function recordSight(samples,fraction,rate,lift){
  if(!lift)return
  const step=1/(samples.length-1)
  for(let index=0;index<samples.length;index++){
    if(samples[index]>=lift)continue
    const gap=Math.max(0,Math.abs(fraction-index*step)-step*.5)
    samples[index]=Math.max(samples[index],lift*smoothBlend(1-gap*rate))
  }
}

function sightNeeded(samples,ceiling){
  for(let index=0;index<samples.length;index++)if(samples[index]<ceiling)return true
  return false
}

function passingRay(across,depth,level,centerY,halfBodyWidth,halfBodyLength,vehicle,alignment,weight){
  const side=Math.abs(across)
  const gap=side-halfBodyWidth-vehicle.width*.5
  const length=halfBodyLength+vehicle.length*.5
  const proximity=smoothBlend((1.25-gap)/1.05)*smoothBlend((gap+.7)/.65)
  const overlap=smoothBlend((length-Math.abs(depth))/halfBodyLength)
  const blend=weight*level*proximity*overlap*smoothBlend((alignment-.65)/.3)
  if(!(blend>0))return
  passingRays.push(side-vehicle.width*.14,depth,centerY,blend)
}

function passingFov(aspect,distance,height,down,base){
  const cosine=Math.cos(down),sine=Math.sin(down)
  let extra=0
  for(let index=0;index<passingRays.length;index+=4){
    const along=distance-passingRays[index+1],drop=height-passingRays[index+2]
    const depth=along*cosine+drop*sine
    if(depth<=cameraSurface.near)continue
    const vertical=Math.abs(along*sine-drop*cosine)
    const margin=depth*Math.tan(Math.min(100,base+7)*Math.PI/360)
    const visible=smoothBlend((margin-vertical)/.45)
    const angle=Math.atan2(passingRays[index],.92*aspect*depth)*360/Math.PI
    extra=Math.max(extra,visible*passingRays[index+3]*Math.min(7,angle-base))
  }
  return extra
}

function trafficLift(sim,east,south,distance,along,camera,target,predict,halfBodyLength,halfBodyWidth,opponents,contact,ahead,targetHeight,passing){
  trafficFrame++
  passingRays.length=0
  cameraSurface.trafficClearance=0
  cameraSurface.trafficPresent=0
  const {corner}=cameraSurface
  if(!sim.rivals?.length||!sim.path?.track||distance<=along&&!opponents)return 0
  const {car,path}=sim
  const halfWidth=car.width*.45,halfLength=car.length*.24
  const shoulder=halfBodyWidth*.65
  const forwardSpan=opponents&&ahead>along?ahead:0
  const radius=Math.hypot(halfBodyWidth,halfBodyLength,car.height)+corner+.35+shoulder
  const sightLength=Math.max(distance,forwardSpan)
  const maxGap=2*(sightLength+car.length)
  let firstRival=0
  while(firstRival<sim.rivals.length){
    const rival=sim.rivals[firstRival]
    if(rival.road&&!(Math.abs(trafficGap(sim,rival))>maxGap))break
    firstRival++
  }
  if(firstRival===sim.rivals.length)return 0
  const horizon=predict ? .075 : 0
  const yaw=Math.atan2(east,-south)
  const offset=horizon?headingOffset(sim,sim.speed??0,sim.lat??0):0
  const gapToCar=horizon?yawGap(yaw,sim,undefined,offset):0
  const moving=motionWindow(sim,horizon)
  const yawRate=predictedYawRate(sim,horizon,moving,offset)
  const velocity=headingVelocity(sim,yaw)
  const turn=yawStep(gapToCar,horizon,yawRate,velocity)
  const halfTime=horizon*.5
  const halfRate=predictedYawRate(sim,halfTime,Math.min(moving,halfTime),offset)
  const middle=yawStep(gapToCar,halfTime,halfRate,velocity)
  const sweep=2*sightLength*Math.max(Math.abs(Math.sin(turn*.5)),Math.abs(Math.sin(middle*.5)))
  const midSwing=sightLength*Math.abs(middle-turn*.5)
  const futureEast=east*Math.cos(turn)-south*Math.sin(turn)
  const futureSouth=south*Math.cos(turn)+east*Math.sin(turn)
  const sine=Math.sin(sim.yaw),cosine=Math.cos(sim.yaw)
  const playerX=(sim.speed??0)*sine+(sim.lat??0)*cosine
  const playerZ=-(sim.speed??0)*cosine+(sim.lat??0)*sine
  const acceleration=travelAcceleration(sim.speed??0,sim.accel??0,horizon,moving)
  const sideways=travelAcceleration(sim.lat??0,sim.lateral??0,horizon,moving,false)
  const stopsShort=moving<horizon||acceleration!==(sim.accel??0)
  const playerAccelX=acceleration*sine+sideways*cosine
  const playerAccelZ=-acceleration*cosine+sideways*sine
  const playerRise=sim.road?roadRise(sim.road,playerX*sim.road.rz-playerZ*sim.road.rx,playerX*sim.road.rx+playerZ*sim.road.rz):0
  const playerRiseAccel=sim.road?roadRise(sim.road,playerAccelX*sim.road.rz-playerAccelZ*sim.road.rx,playerAccelX*sim.road.rx+playerAccelZ*sim.road.rz):0
  let playerGround,playerGroundRise,playerMidRise,shouldersSampled=false
  leftSight.fill(0);rightSight.fill(0)
  let lift=0,leadLift=0
  let present=0,leftPresent=0,rightPresent=0
  for(let index=firstRival;index<sim.rivals.length;index++){
    const rival=sim.rivals[index]
    const {road,side=0}=rival
    const gap=trafficGap(sim,rival)
    if(!road||Math.abs(gap)>maxGap)continue
    const model=opponents?.[index],root=model?.root
    const rootX=(root?.position.x??road.x+side*road.rx)-sim.x
    const rootZ=(root?.position.z??road.z+side*road.rz)-sim.z
    const speed=rival.speed??0,lateral=rival.sideSpeed??0
    const relativeX=speed*road.rz+lateral*road.rx-playerX
    const relativeZ=-speed*road.rx+lateral*road.rz-playerZ
    const rawAccel=rival.acceleration??0
    const accel=speed===0?Math.max(0,rawAccel):travelAcceleration(speed,rawAccel,horizon,horizon)
    const scale=rival.scale>0?rival.scale:Math.max(.55,Math.min(1.45,1-(road.curve??0)*side))
    const cornering=Number.isFinite(rival.laneAccel)?rival.laneAccel+(road.curve??0)*speed*speed/scale:rival.lateral??0
    const accelX=accel*road.rz+cornering*road.rx-playerAccelX
    const accelZ=-accel*road.rx+cornering*road.rz-playerAccelZ
    const closest=Math.min(distance,Math.max(forwardSpan&&model?.body?-forwardSpan:halfBodyWidth-shoulder,-rootX*east-rootZ*south))
    const heave=model?.body?.position.y??rival.heave??0
    const reach=radius+Math.abs(heave)+sweep+horizon*(Math.abs(relativeX)+Math.abs(relativeZ)+horizon*.5*(Math.abs(accelX)+Math.abs(accelZ)))
    if((rootX+closest*east)**2+(rootZ+closest*south)**2>reach*reach)continue
    const rootY=(root?.position.y??road.y-side*(road.bank??0)+.008)-sim.y
    if(!Number.isFinite(rootX+rootZ+rootY))continue
    const {ground,level,shape}=trafficFrameAt(index,sim,contact,sim.x+rootX,sim.z+rootZ,sim.y+rootY-.008,model,gap)
    if(!level)continue
    const modeled=shape&&shape.fixed.max.z>shape.fixed.min.z
    const heading=root?-root.rotation.y:road.yaw+(rival.heading??0),spin=rival.yawRate??0
    if(model?.body)localMatrix.makeRotationFromQuaternion(model.body.quaternion)
    else localMatrix.makeRotationFromEuler(roofAngles.set(rival.pitch??0,0,rival.roll??0,'XYZ'))
    const travel=horizon*(speed+.5*horizon*accel)/scale
    const vehicle=rival.car??car
    const localDistance=sim.progress+gap
    const tilt=modeled&&root&&travel&&predictRivalPlane(path,vehicle,rival,heading,scale,travel,horizon,localDistance)
    const gradeChange=tilt?.grade??0,bankChange=tilt?.bank??0
    const tiltReach=halfBodyLength*Math.abs(gradeChange)+halfBodyWidth*Math.abs(bankChange)
    const changing=horizon&&(spin||tiltReach>.001)
    if(changing)rivalRoof(road,heading+horizon*spin,heave,car.height,root?.rotation,gradeChange,bankChange)
    else rivalRoof(road,heading,heave,car.height,root?.rotation)
    const futureRootX=rootX+(relativeX+.5*horizon*accelX)*horizon
    const futureRootZ=rootZ+(relativeZ+.5*horizon*accelZ)*horizon
    const futureX=futureRootX+roofFrame.x,futureZ=futureRootZ+roofFrame.z
    const futureAcross=futureZ*futureEast-futureX*futureSouth
    if(changing)rivalRoof(road,heading,heave,car.height,root?.rotation)
    const axes=roofMatrix.elements
    const rootAcross=(rootZ+roofFrame.z)*east-(rootX+roofFrame.x)*south
    const rootDepth=-(rootX+roofFrame.x)*east-(rootZ+roofFrame.z)*south
    const slide=futureAcross-rootAcross
    const closing=rootDepth+futureX*futureEast+futureZ*futureSouth
    const approach=closing>0?Math.max(0,Math.min(1,(rootDepth-along-halfBodyLength)/closing)):0
    const crossing=rootAcross*slide<0?Math.min(1,-rootAcross/slide):0
    const depthGap=rootDepth-distance
    const sweepSquared=slide*slide+closing*closing
    const nearest=modeled&&horizon&&sweepSquared>0?Math.min(1,(depthGap*closing-rootAcross*slide)/sweepSquared):0
    const nearLens=nearest>0&&Math.hypot(rootAcross+nearest*slide,depthGap-nearest*closing)<=radius
    const relativeRise=horizon?roadRise(road,speed,lateral)-playerRise:0
    const riseAccel=horizon?roadRise(road,accel,cornering)-playerRiseAccel:0
    let startRise=horizon*relativeRise,endRise=startRise+.5*horizon*horizon*riseAccel,endLevel=level
    if(horizon&&path.step>0&&Number.isFinite(ground+localDistance+travel)){
      const advanceX=horizon*(playerX+.5*horizon*playerAccelX)
      const advanceZ=horizon*(playerZ+.5*horizon*playerAccelZ)
      playerGround??=trafficGround(sim,sim.x,sim.z,contact)
      playerGroundRise??=trafficGround(sim,sim.x+advanceX,sim.z+advanceZ,contact)-playerGround
      const rivalX=sim.x+advanceX+futureRootX
      const rivalZ=sim.z+advanceZ+futureRootZ
      const station=localDistance/path.step
      const endStation=station+travel/path.step
      const currentDeck=trafficGround(sim,sim.x+rootX,sim.z+rootZ,contact,station)
      const futureDeck=trafficGround(sim,rivalX,rivalZ,contact,endStation)
      const projectedRise=futureDeck-currentDeck-playerGroundRise
      if(Number.isFinite(projectedRise)){
        endRise=projectedRise
        endLevel=trafficLevel(sim,trafficGround(sim,rivalX,rivalZ,contact),sim.y+rootY-.008+futureDeck-currentDeck)
        const spanSquared=Math.max(travel*travel,advanceX*advanceX+advanceZ*advanceZ)
        const blend=modeled?smoothBlend((spanSquared/(path.step*path.step)-.25)/.75):0
        if(blend){
          const midX=sim.x+halfTime*(playerX+.5*halfTime*playerAccelX)
          const midZ=sim.z+halfTime*(playerZ+.5*halfTime*playerAccelZ)
          playerMidRise??=trafficGround(sim,midX,midZ,contact)-playerGround
          const midRivalX=midX+rootX+halfTime*(relativeX+.5*halfTime*accelX)
          const midRivalZ=midZ+rootZ+halfTime*(relativeZ+.5*halfTime*accelZ)
          const midDeck=trafficGround(sim,midRivalX,midRivalZ,contact,station+.5*travel/path.step)
          const midRise=midDeck-currentDeck-playerMidRise
          if(Number.isFinite(midRise))startRise+=(4*midRise-endRise-startRise)*blend
        }
      }
      endLevel*=predictedRailRoom(sim,endStation,rivalX,rivalZ,vehicle.width)
    }
    if(passing&&modeled){
      const center=rootY+vehicle.height*.5+heave
      passingRay(rootAcross,rootDepth,level,center,halfBodyWidth,halfBodyLength,vehicle,Math.cos(heading-yaw),passing)
      if(horizon&&Math.abs(futureAcross)<Math.abs(rootAcross)){
        const convergence=smoothBlend((Math.abs(rootAcross)-Math.abs(futureAcross))/.28)
        passingRay(futureAcross,rootDepth-closing,endLevel,center+endRise,halfBodyWidth,halfBodyLength,vehicle,Math.cos(heading+horizon*spin-yaw-turn),passing*convergence)
      }
    }
    const riseChange=endRise-startRise
    const risePeak=riseChange<0?-startRise/(2*riseChange):0
    const turningReach=halfBodyLength*Math.max(Math.abs(spin*horizon-turn),Math.abs(moving*(sim.yawRate??0)-turn))
    const crossingRate=Math.max((Math.abs(slide)+turningReach)/.55,Math.abs(closing)/1.5,(Math.abs(endRise)+Math.abs(riseChange))/.35)
    let samples=addTrafficSample(1,approach)
    samples=addTrafficSample(samples,crossing)
    if(nearLens)samples=addTrafficSample(samples,nearest)
    if(modeled&&horizon){
      if(midSwing>.035)samples=addTrafficSample(samples,.5)
      if(risePeak>0&&risePeak<1&&startRise*risePeak>.01)samples=addTrafficSample(samples,risePeak)
      if(forwardSpan&&closing)samples=addTrafficSample(samples,(rootDepth+(forwardSpan+along)*.5)/closing)
      if(stopsShort&&sim.speed*sim.accel<0)samples=addTrafficSample(samples,-sim.speed/(sim.accel*horizon))
      if(speed>0&&accel!==rawAccel)samples=addTrafficSample(samples,-speed/(rawAccel*horizon))
      const initial=sim.yaw-yaw,final=initial+moving*(sim.yawRate??0)-turn
      let converging=false
      for(let side=-1;side<=1;side+=2){
        const offset=shoulder*side
        const start=shoulderGap(offset,rootAcross,rootDepth,distance,initial,halfBodyLength,halfBodyWidth)
        const end=shoulderGap(offset,futureAcross,rootDepth-closing,distance,final,halfBodyLength,halfBodyWidth)
        if(start*end<0)samples=addTrafficSample(samples,start/(start-end))
        if(Math.abs(end)<Math.abs(start))converging=true
      }
      const pullingAhead=forwardSpan&&closing>.01&&rootDepth-closing<-along&&rootDepth>-forwardSpan-radius
      if(converging||pullingAhead||closing<-.01||endRise+tiltReach>.005||turningReach>.01)samples=addTrafficSample(samples,1)
    }
    let tyres
    for(let sample=0;sample<samples;sample++){
      const fraction=trafficSamples[sample]
      const sameLevel=level+(endLevel-level)*fraction
      if(!sameLevel)continue
      const time=fraction*horizon
      const angle=!sample?0:fraction===1?turn:fraction===.5?middle:
        yawStep(gapToCar,time,predictedYawRate(sim,time,Math.min(moving,time),offset),velocity)
      const aimX=angle?east*Math.cos(angle)-south*Math.sin(angle):east
      const aimZ=angle?south*Math.cos(angle)+east*Math.sin(angle):south
      if(sample&&changing)rivalRoof(road,heading+time*spin,heave,car.height,root?.rotation,fraction*gradeChange,fraction*bankChange)
      const determinant=axes[5]
      if(determinant<=0)continue
      const correction=time&&fraction<1&&speed>0&&rawAccel!==accel?predictedTravel(speed,rawAccel,time)-time*(speed+.5*time*accel):0
      let offsetX=rootX+roofFrame.x+time*(relativeX+.5*time*accelX)+correction*road.rz
      let offsetZ=rootZ+roofFrame.z+time*(relativeZ+.5*time*accelZ)-correction*road.rx
      if(time&&fraction<1&&stopsShort){
        const active=Math.min(moving,time)
        const forward=predictedTravel(sim.speed??0,sim.accel??0,active)-time*((sim.speed??0)+.5*time*acceleration)
        const right=active*((sim.lat??0)+.5*active*(sim.lateral??0))-time*((sim.lat??0)+.5*time*sideways)
        offsetX-=forward*sine+right*cosine
        offsetZ+=forward*cosine-right*sine
      }
      const depth=-offsetX*aimX-offsetZ*aimZ
      if(depth<(modeled?-forwardSpan-radius:0)||depth>distance+radius)continue
      const across=offsetZ*aimX-offsetX*aimZ
      const swing=Math.min(time,moving)*(sim.yawRate??0)-angle
      const headingGap=sim.yaw-yaw+swing
      const tail=sample?tailDistance(Math.cos(headingGap),Math.sin(headingGap),halfBodyLength,halfBodyWidth):along
      if(distance<=tail&&!modeled)continue
      const displacement=fraction*(startRise+fraction*riseChange)
      const centerY=rootY+roofFrame.y+displacement
      const shift=sample?Math.max(Math.abs(across-rootAcross)/.35,Math.abs(rootDepth-depth)/halfLength):0
      if(modeled){
        const lead=depth<-tail&&forwardSpan>0?smoothBlend(Math.min(-depth-tail,forwardSpan-along)/halfLength):0
        const behind=depth+radius>=Math.min(halfBodyWidth-shoulder,distance)
        if(Math.abs(across)>radius||!behind&&!lead)continue
        if(centerY-car.height*determinant>Math.max(camera,target,lead?targetHeight:target)+car.height)continue
        const motion=Math.max(shift,halfBodyLength*Math.abs(spin*time-angle)/.35,(displacement+fraction*tiltReach)/.12)
        const weight=sameLevel*(sample?smoothBlend(motion):1)
        const shoulderWeight=sample?sameLevel*smoothBlend(Math.max(motion,halfBodyLength*Math.abs(swing)/.35)):weight
        if(!shoulderWeight)continue
        const profile=rivalProfile(shape,opponents,vehicle)
        tyres??=trafficTyres(shape,rival,vehicle,heave,model)
        if(weight&&lead&&lead*weight*1.15>(sample?Math.max(leadLift,lift):present)){
          const front=weight*lead*rivalSilhouette(shape,profile,tyres,across,depth,centerY,car.height,aimX,aimZ,-forwardSpan,distance,camera,targetHeight,0,0,true,halfBodyLength)
          leadLift=Math.max(leadLift,front)
          if(!sample)present=Math.max(present,front)
        }
        if(!behind)continue
        if(weight){
          const center=weight*rivalSilhouette(shape,profile,tyres,across,depth,centerY,car.height,aimX,aimZ,tail,distance,camera,target,corner,sample?0:sameLevel)
          lift=Math.max(lift,center)
          if(!sample)present=Math.max(present,center)
        }
        const shoulderLimit=sample?2*Math.max(lift,leadLift)-1.15:2*present-1.15
        if(distance>halfBodyWidth&&shoulderWeight*1.15>shoulderLimit){
          const facing=Math.cos(headingGap),turning=Math.sin(headingGap)
          if(!shouldersSampled){
            const forward=Math.cos(sim.yaw-yaw),right=Math.sin(sim.yaw-yaw)
            cameraSurface.leftRise=Math.max(cameraSurface.leftRise,shoulderRise(sim,contact,east,south,-shoulder,forward,right,halfBodyLength,halfBodyWidth))
            cameraSurface.rightRise=Math.max(cameraSurface.rightRise,shoulderRise(sim,contact,east,south,shoulder,forward,right,halfBodyLength,halfBodyWidth))
            shouldersSampled=true
          }
          if(!sample&&shoulderWeight*1.15>leftPresent||sightNeeded(leftSight,shoulderWeight*1.15)){
            const left=shoulderWeight*sideSight(shape,profile,tyres,across,depth,centerY,car.height,aimX,aimZ,distance,camera,-shoulder,facing,turning,halfBodyLength,halfBodyWidth,cameraSurface.leftRise)
            recordSight(leftSight,fraction,crossingRate,left)
            if(!sample)leftPresent=Math.max(leftPresent,left)
          }
          if(!sample&&shoulderWeight*1.15>rightPresent||sightNeeded(rightSight,shoulderWeight*1.15)){
            const right=shoulderWeight*sideSight(shape,profile,tyres,across,depth,centerY,car.height,aimX,aimZ,distance,camera,shoulder,facing,turning,halfBodyLength,halfBodyWidth,cameraSurface.rightRise)
            recordSight(rightSight,fraction,crossingRate,right)
            if(!sample)rightPresent=Math.max(rightPresent,right)
          }
        }
        continue
      }
      const weight=sameLevel*(sample?smoothBlend(shift):1)
      const facing=aimX*axes[2]-aimZ*axes[0],turning=aimX*axes[10]-aimZ*axes[8]
      const width=halfWidth*Math.abs(facing)+halfLength*Math.abs(turning)
      const overlap=smoothBlend((width-Math.abs(across))/.35)
      if(!overlap)continue
      const rightDepth=-aimX*axes[0]-aimZ*axes[2],backDepth=-aimX*axes[8]-aimZ*axes[10]
      let front=tail,rear=distance
      if(Math.abs(turning)>1e-8){
        const center=depth-across*backDepth/turning,span=halfWidth*determinant/Math.abs(turning)
        front=Math.max(front,center-span);rear=Math.min(rear,center+span)
      }
      if(Math.abs(facing)>1e-8){
        const center=depth-across*rightDepth/facing,span=halfLength*determinant/Math.abs(facing)
        front=Math.max(front,center-span);rear=Math.min(rear,center+span)
      }
      const blend=overlap*smoothBlend((rear-front)/1.5)*smoothBlend((depth-tail)/car.width)
      if(!blend)continue
      const sight=target+(camera-target)*(front-tail)/(distance-tail)
      const acrossNormal=aimX*axes[6]-aimZ*axes[4],forwardNormal=aimX*axes[4]+aimZ*axes[6]
      const roof=centerY+across*acrossNormal/determinant
      const slope=forwardNormal/determinant
      const floor=roof+(front-depth)*slope-car.height/determinant
      const sightGap=sight-floor+Math.max(0,(rear-front)*((camera-target)/(distance-tail)-slope))
      if(sightGap<=-.12)continue
      const first=(roof+(front-depth)*slope-target)/Math.max(.5,front-tail)
      const last=(roof+(rear-depth)*slope-target)/Math.max(.5,rear-tail)
      const required=target+Math.max(first,last)*(distance-tail)
      const center=weight*blend*smoothBlend(1+sightGap/.12)*Math.min(1.15,required-camera)
      lift=Math.max(lift,center)
      if(!sample)present=Math.max(present,center)
    }
  }
  cameraSurface.trafficPresent=Math.max(present,(leftPresent+rightPresent)*.5)
  for(let index=0;index<leftSight.length;index++)lift=Math.max(lift,(leftSight[index]+rightSight[index])*.5)
  return Math.max(lift,leadLift)
}

function followTraffic(sim,previous,obstruction,delta){
  if(!previous&&!obstruction)return 0
  const threshold=.035*(1-smoothBlend(Math.hypot(sim.speed??0,sim.lat??0)/5))
  const change=obstruction-previous
  const margin=Math.min(threshold,obstruction*.25)
  if(Math.abs(change)<=margin)return previous
  const target=obstruction-Math.sign(change)*margin
  const eased=previous+(target-previous)*(1-Math.exp(-(change>0?10:6)*delta))
  const present=Math.min(target,cameraSurface.trafficPresent)
  if(present<=previous)return eased
  return Math.max(eased,previous+(present-previous)*(1-Math.exp(-18*delta)))
}

function positionBounds(box,position){
  const {array,itemSize,normalized,count}=position
  if(itemSize!==3||normalized||position.isInterleavedBufferAttribute||position.isFloat16BufferAttribute||count*3!==array.length){
    return box.setFromBufferAttribute(position)
  }
  let left=Infinity,bottom=Infinity,front=Infinity
  let right=-Infinity,top=-Infinity,rear=-Infinity
  for(let offset=0;offset<array.length;offset+=3){
    const east=array[offset],up=array[offset+1],south=array[offset+2]
    left=Math.min(left,east);right=Math.max(right,east)
    bottom=Math.min(bottom,up);top=Math.max(top,up)
    front=Math.min(front,south);rear=Math.max(rear,south)
  }
  box.min.set(left,bottom,front)
  box.max.set(right,top,rear)
  return box
}

function localBounds(group,damaged=false,panels){
  const bounds=new Box3()
  for(const mesh of group.children){
    if(!mesh.isMesh||mesh.isInstancedMesh)continue
    const {geometry}=mesh
    if(!damaged&&geometry.boundingBox)localBox.copy(geometry.boundingBox)
    else positionBounds(localBox,geometry.attributes.position)
    localMatrix.compose(mesh.position,mesh.quaternion,mesh.scale)
    bounds.union(localBox.applyMatrix4(localMatrix))
    if(panels)panels.push({mesh,box:localBox.clone(),position:geometry.attributes.position,version:geometry.attributes.position.version})
  }
  return bounds
}

function vehicleBounds(body){
  if(!body)return
  const deformed=body.userData.endCompression!=null
  let state=bodyBounds.get(body)
  if(!state){
    const {flap,spoiler,formulaWing,activeWing,cornerAero,helmet,navigator}=body.userData
    const hinges=[flap,spoiler,formulaWing?.hinge,activeWing?.hinge]
    if(cornerAero)for(const panel of cornerAero.panels)hinges.push(panel.hinge)
    hinges.push(helmet,navigator?.head)
    const parts=hinges.filter(Boolean).map(hinge=>({hinge,box:localBounds(hinge),matrix:new Matrix4(),projected:new Box3(),visible:false}))
    const panels=[]
    const pivots=[]
    for(const pivot of body.parent?.children??[]){
      if(!pivot.userData?.getContactShadow)continue
      const index=(pivot.position.z>0?2:0)+(pivot.position.x>0?1:0)
      pivots[index]={pivot,matrix:new Matrix4()}
    }
    state={fixed:localBounds(body,deformed,panels),bounds:new Box3(),parts,panels,pivots,needsRestoredBounds:deformed,revision:0}
    bodyBounds.set(body,state)
  }else if(state.needsRestoredBounds&&!deformed){
    state.panels.length=0
    state.profile=null
    state.fixed=localBounds(body,false,state.panels);state.needsRestoredBounds=false
    state.revision++
  }else if(deformed){
    state.needsRestoredBounds=true
    let changed=false
    for(const panel of state.panels){
      const {mesh,box}=panel,position=mesh.geometry.attributes.position
      if(position===panel.position&&position.version===panel.version)continue
      localMatrix.compose(mesh.position,mesh.quaternion,mesh.scale)
      positionBounds(box,position).applyMatrix4(localMatrix)
      panel.position=position
      panel.version=position.version
      if(panel.sectionCache)panel.sectionCache.version=undefined
      changed=true
    }
    if(changed){
      state.profile=null
      state.fixed.makeEmpty()
      for(const panel of state.panels)state.fixed.union(panel.box)
      state.revision++
    }
  }
  const {fixed,bounds,parts}=state
  for(const wheel of state.pivots){
    if(!wheel)continue
    const {pivot,matrix}=wheel
    localMatrix.compose(pivot.position,pivot.quaternion,pivot.scale)
    if(!matrix.equals(localMatrix)){
      matrix.copy(localMatrix)
      state.revision++
    }
  }
  bounds.copy(fixed)
  for(const part of parts){
    const {hinge,box,matrix}=part
    let visible=hinge.visible&&!box.isEmpty()
    localMatrix.compose(hinge.position,hinge.quaternion,hinge.scale)
    for(let parent=hinge.parent;visible&&parent&&parent!==body;parent=parent.parent){
      visible=parent.visible
      roofMatrix.compose(parent.position,parent.quaternion,parent.scale)
      localMatrix.premultiply(roofMatrix)
    }
    const changed=visible!==part.visible||visible&&!matrix.equals(localMatrix)
    if(changed)state.revision++
    part.visible=visible
    if(!visible)continue
    if(changed){
      matrix.copy(localMatrix)
      part.projected.copy(box).applyMatrix4(matrix)
    }
    bounds.union(part.projected)
  }
  return bounds.isEmpty()?undefined:state
}

function fitCarPlane(sim,body,frame,facing,turning){
  const root=body?.parent
  if(root?.rotation.order==='YXZ'){
    carPlane.grade=Math.tan(root.rotation.x)
    carPlane.bank=Math.tan(root.rotation.z)/Math.cos(root.rotation.x)
    carPlane.height=root.position.y-sim.y
  }else{
    carPlane.grade=frame.forward*facing+frame.right*turning
    carPlane.bank=frame.right*facing-frame.forward*turning
    carPlane.height=.008
  }
  const pitch=Math.atan(carPlane.grade),roll=Math.atan(carPlane.bank*Math.cos(pitch))
  roofMatrix.makeRotationFromEuler(roofAngles.set(pitch,0,roll,'YXZ'))
  localMatrix.makeRotationFromEuler(roofAngles.set(sim.pitch??0,0,sim.roll??0,'XYZ'))
  const axes=roofMatrix.multiply(localMatrix).elements
  const normal=Math.max(.5,axes[5])
  tailPlane.normal=normal
  tailPlane.grade=axes[6]/normal
  tailPlane.bank=-axes[4]/normal
  tailPlane.height=carPlane.height+(sim.car.height*.65+(sim.heave??0)*localMatrix.elements[5])/normal
  return carPlane
}

function roofSight(sim,plane,facing,turning,shape,distance,ahead,target){
  const {pitch=0,roll=0,heave=0}=sim
  const {grade,bank}=plane
  const gradeCos=1/Math.hypot(1,grade),normalY=1/Math.hypot(1,grade,bank)
  const roofY=Math.cos(roll)*(normalY*Math.cos(pitch)-grade*gradeCos*Math.sin(pitch))-bank*gradeCos*normalY*Math.sin(roll)
  if(roofY<=0)return -Infinity
  const roof=shape?Math.max(sim.car.height,shape.fixed.max.y):sim.car.height
  const center=plane.height+(roof+heave*Math.cos(roll)*Math.cos(pitch))/roofY
  let required=center+(center-target)*distance/ahead
  if(!shape?.parts.length)return required
  const gradeAngle=Math.atan(grade),bankAngle=Math.atan(bank*gradeCos)
  roofMatrix.makeRotationFromEuler(roofAngles.set(gradeAngle,0,bankAngle,'YXZ'))
  roofMatrix.setPosition(roofMatrix.elements[4]*heave,roofMatrix.elements[5]*heave+plane.height,roofMatrix.elements[6]*heave)
  roofMatrix.multiply(localMatrix.makeRotationFromEuler(roofAngles.set(pitch,0,roll,'XYZ')))
  for(const {matrix,box,visible} of shape.parts){
    if(!visible)continue
    localMatrix.multiplyMatrices(roofMatrix,matrix)
    localBox.copy(box).applyMatrix4(localMatrix)
    if(localBox.max.y<=Math.min(target,center))continue
    const first=facing*localBox.min.x,last=facing*localBox.max.x
    const front=turning*localBox.min.z,rear=turning*localBox.max.z
    const gap=outsideSpan(Math.min(first,last)-Math.max(front,rear),Math.max(first,last)-Math.min(front,rear),0)
    const overlap=smoothBlend(1-gap/.2)
    if(!overlap)continue
    const offset=gap>0?Math.sign(first+last-front-rear)*gap:0
    let depth=-ahead,far=distance
    if(Math.abs(turning)>1e-6){
      const left=(localBox.min.x-offset*facing)/turning,right=(localBox.max.x-offset*facing)/turning
      depth=Math.max(depth,Math.min(left,right));far=Math.min(far,Math.max(left,right))
    }
    if(Math.abs(facing)>1e-6){
      const start=(localBox.min.z+offset*turning)/facing,end=(localBox.max.z+offset*turning)/facing
      depth=Math.max(depth,Math.min(start,end));far=Math.min(far,Math.max(start,end))
    }
    if(depth>far+.001)continue
    const height=target+(localBox.max.y-target)*(distance+ahead)/Math.max(.5,depth+ahead)
    required+=overlap*Math.max(0,Math.min(center+distance,height)-required)
  }
  return required
}

function projectVehicle(sim,plane,aspect,facing,turning,distance,shape,offset=0,profile){
  const {car,pitch=0,roll=0,heave=0}=sim
  const bounds=shape&&!shape.fixed.isEmpty()?shape.fixed:undefined
  const parts=shape?.parts??[]
  const bodyLevels=2*(profile?.length??1)
  const capacity=(4*(1+bodyLevels+2*treadRing.length)+8*parts.length)*3
  if(vehicleProjection.length<capacity){
    vehicleProjection=new Float64Array(capacity)
    projectionPolar=new Float64Array(capacity)
  }
  projectionHeight=NaN
  const pitchSin=Math.sin(pitch),pitchCos=Math.cos(pitch)
  const rollSin=Math.sin(roll),rollCos=Math.cos(roll)
  const {grade,bank}=plane
  const gradeCos=1/Math.hypot(1,grade),gradeSin=grade*gradeCos
  const bankCos=1/Math.hypot(1,bank*gradeCos),bankSin=bank*gradeCos*bankCos
  projectionLength=0
  let corner=0
  for(let front=-1;front<=1;front+=2){
    for(let side=-1;side<=1;side+=2){
      const index=(front>0?0:2)+(side>0?1:0)
      const wheel=sim.wheels?.[index],pivot=shape?.pivots[index]?.matrix.elements
      const steer=wheel?.steer??0
      const steerCos=Math.cos(steer),steerSin=Math.sin(steer)
      const tyre=wheel&&Number.isFinite(wheel.offset)&&wheel.tyreWidth>0&&wheel.radius>0
      for(let level=tyre?-2*treadRing.length:0;level<=bodyLevels+parts.length*2;level++){
        if(level===2&&!bounds)continue
        let right=car.width*side*.5,along=car.length*front*.5,upBody=0
        if(level<0){
          const point=-level-1
          const edge=(point<treadRing.length?1:-1)*wheel.tyreWidth*.5
          const tread=wheel.radius*treadRing[point%treadRing.length]
          const rise=wheel.radius*treadRing[(point+2)%treadRing.length]
          if(pivot){
            right=pivot[12]+edge*pivot[0]+rise*pivot[4]-tread*pivot[8]
            along=-pivot[14]-edge*pivot[2]-rise*pivot[6]+tread*pivot[10]
            upBody=pivot[13]+edge*pivot[1]+rise*pivot[5]-tread*pivot[9]
          }else{
            right=wheel.offset+edge*steerCos+tread*steerSin
            along=front*car.base*.5+tread*steerCos-edge*steerSin
            upBody=(wheel.rollingRadius??wheel.radius)+(wheel.bump??0)+rise
          }
        }else if(level>0){
          const section=profile?.[(level-1)>>1]??bounds
          let length=section?(front>0?-section.min.z:-section.max.z):along
          let width=section?(side>0?section.max.x:section.min.x):right
          let top=!section?car.height:level%2?section.min.y:section.max.y
          if(level>bodyLevels){
            const {visible,box,matrix}=parts[(level-bodyLevels-1)>>1]
            if(!visible)continue
            const axes=matrix.elements
            const east=side>0?box.max.x:box.min.x
            const up=level%2?box.min.y:box.max.y
            const south=front>0?box.min.z:box.max.z
            width=east*axes[0]+up*axes[4]+south*axes[8]+axes[12]
            top=east*axes[1]+up*axes[5]+south*axes[9]+axes[13]
            length=-(east*axes[2]+up*axes[6]+south*axes[10]+axes[14])
          }
          const rise=width*rollSin+top*rollCos
          right=width*rollCos-top*rollSin
          along=length*pitchCos-rise*pitchSin
          upBody=heave+length*pitchSin+rise*pitchCos
        }
        const lateral=right*bankCos-upBody*bankSin
        const elevation=right*bankSin+upBody*bankCos
        const longitudinal=along*gradeCos-elevation*gradeSin
        const forward=longitudinal*facing-lateral*turning
        const across=lateral*facing+longitudinal*turning
        const top=plane.height+along*gradeSin+elevation*gradeCos
        if(level===0)floorCorners[corner++]=projectionLength
        vehicleProjection[projectionLength++]=distance+forward
        vehicleProjection[projectionLength++]=top
        vehicleProjection[projectionLength++]=Math.abs(across+offset)/aspect
      }
    }
  }
}

function vehicleFov(height,down){
  const horizontal=Math.cos(down),vertical=Math.sin(down)
  let tangent=0
  for(let index=0;index<projectionLength;index+=3){
    const forward=vehicleProjection[index],below=height-vehicleProjection[index+1]
    const depth=forward*horizontal+below*vertical
    if(depth<cameraSurface.near)return 180
    const up=forward*vertical-below*horizontal
    tangent=Math.max(tangent,Math.max(Math.abs(up),vehicleProjection[index+2])/depth)
  }
  return Math.atan(tangent/.96)*360/Math.PI
}

function vehicleAngles(height,tangent=maximumTangent,verticalTangent=tangent){
  const limits={min:-maximumDown,max:maximumDown,clipped:false}
  const vertical=Math.atan(verticalTangent)
  const refresh=projectionHeight!==height
  projectionHeight=height
  for(let index=0;index<projectionLength;index+=3){
    if(refresh){
      const forward=vehicleProjection[index],below=height-vehicleProjection[index+1]
      projectionPolar[index]=Math.atan2(below,forward)
      projectionPolar[index+1]=Math.hypot(below,forward)
    }
    const aim=projectionPolar[index],span=projectionPolar[index+1],width=vehicleProjection[index+2]
    const required=Math.max(cameraSurface.near,width/tangent)
    const angle=span>required?Math.min(vertical,Math.acos(required/span)):0
    if(span<required)limits.clipped=true
    limits.min=Math.max(limits.min,aim-angle)
    limits.max=Math.min(limits.max,aim+angle)
  }
  limits.clipped ||= limits.min>limits.max
  return limits
}

function leastCrop(height,limits){
  const upright=vehicleAngles(height,Infinity,maximumTangent)
  const vertical=upright.clipped?Infinity:maximumTangent
  let lower=maximumTangent,upper=maximumTangent*2
  let fit=vehicleAngles(height,upper,Math.min(vertical,upper))
  while(fit.clipped&&upper<maximumTangent*32){
    lower=upper;upper*=2
    fit=vehicleAngles(height,upper,Math.min(vertical,upper))
  }
  if(fit.clipped){
    const clear=upright.clipped?vehicleAngles(height,Infinity):upright
    if(clear.clipped)return limits
    const middle=(limits.min+limits.max)*.5
    const down=Math.max(clear.min,Math.min(clear.max,middle))
    return {min:down,max:down,clipped:true}
  }
  for(let step=0;step<8;step++){
    const probe=(lower+upper)*.5
    const trial=vehicleAngles(height,probe,Math.min(vertical,probe))
    if(trial.clipped)lower=probe
    else{upper=probe;fit=trial}
  }
  fit.clipped=true
  return fit
}

function framingAngles(height,limits,preferred,required){
  if(limits.clipped)return limits
  let lower=preferred,upper=Math.min(maximumFov,required)
  const original=vehicleAngles(height,.96*Math.tan(lower*Math.PI/360))
  if(!original.clipped)return original
  if(upper<maximumFov)limits=vehicleAngles(height,.96*Math.tan(upper*Math.PI/360))
  for(let step=0;step<7&&upper-lower>.2;step++){
    const middle=(lower+upper)*.5
    const trial=vehicleAngles(height,.96*Math.tan(middle*Math.PI/360))
    if(trial.clipped)lower=middle
    else{upper=middle;limits=trial}
  }
  return limits
}

function slipAim(speed,lateral){
  const motion=smoothBlend((Math.hypot(speed,lateral)-3)/12)
  const forward=smoothBlend(1+speed/Math.max(3,Math.abs(lateral)))
  const drift=Math.atan2(lateral,Math.max(3,speed))
  return motion*forward*.14*Math.tanh(2.5*drift)
}

function steadyHeading(sim){
  const state=headingHistory.get(sim)
  return state?.steady&&cameraHistory(state,sim,'heading')
}

function previewGrip(sim,speed,lateral){
  const slip=Math.abs(lateral)/Math.max(1,speed)
  const hydro=((sim.wheels?.[0]?.hydro??0)+(sim.wheels?.[1]?.hydro??0))*.5
  return (1-smoothBlend((slip-.08)/.28))*(1-smoothBlend(hydro/.45))
}

function previewRoad(sim,reach,grade=false){
  const {path,road,progress}=sim
  if(!road||!path?.step||!Number.isFinite(progress))return 0
  const station=(progress+reach)/path.step,index=Math.floor(station),fraction=station-index
  const first=path.get(index),last=path.get(index+1)
  if(grade)return (road.grade??0)-(first.grade??0)*(1-fraction)-(last.grade??0)*fraction
  const right=first.rx*(1-fraction)+last.rx*fraction,south=first.rz*(1-fraction)+last.rz*fraction
  return Math.atan2(road.rx*south-road.rz*right,road.rx*right+road.rz*south)
}

function turnLead(sim,speed,lateral){
  if(speed<=.3)return 0
  const rate=sim.yawRate??0
  const rolling=smoothBlend((speed-.3)/2)
  const slow=.085*Math.tanh(.7*rate),fast=.045*Math.tanh(rate*.055/.045)
  const tracking=slow+(fast-slow)*smoothBlend((speed-7)/7)
  const alignment=Number.isFinite(sim.road?.yaw)?Math.cos(sim.yaw-sim.road.yaw):0
  const weight=smoothBlend((alignment-.8)/.18)*smoothBlend((speed-2)/5)
  const turn=weight?previewRoad(sim,Math.min(16,4+speed*.16)):0
  const visibleTurn=1-smoothBlend((Math.abs(turn)-Math.PI*.5)/(Math.PI*.5))
  const apex=.035*Math.tanh(turn*2.5)*weight*visibleTurn*(1-smoothBlend(-rate*turn/.08))
  return rolling*previewGrip(sim,speed,lateral)*(tracking+apex)
}

function previewDistance(sim,ahead,ratio){
  const speed=sim.speed??0
  if(speed<=0||ratio<=0)return 0
  const travel=predictedTravel(speed,Math.min(0,sim.accel??0),.06)
  const extra=Math.min(4,travel)*previewGrip(sim,speed,sim.lat??0)
  const crest=previewRoad(sim,ahead+extra,true)
  return extra*ratio**3*(1-smoothBlend((crest-.025)/.115))*impactTracking(sim)
}

function impactTracking(sim){
  return 1-smoothBlend((sim.impact??0)/.65)
}

function driftRecovery(sim,speed,lateral){
  const rate=sim.yawRate??0
  if(rate*lateral<=0||speed<3)return 0
  const slip=Math.abs(lateral)/speed
  const weight=smoothBlend((speed-3)/8)*smoothBlend((slip-.08)/.24)
  const swing=Math.abs(rate)*(sim.car?.length??4)*.5
  return Math.sign(rate)*weight*.045*Math.tanh(swing/Math.max(1,Math.abs(lateral)*.5))
}

function headingOffset(sim,speed,lateral,steady=steadyHeading(sim)){
  if(steady)return 0
  const tracking=impactTracking(sim)
  if(!tracking)return 0
  const drift=slipAim(speed,lateral)
  if(speed>=-.035){
    const correction=turnLead(sim,speed,lateral)+driftRecovery(sim,speed,lateral)
    const offset=drift+correction*Math.max(0,1-Math.sign(correction)*drift/.14)
    const maximum=.055+.085*smoothBlend((speed-.3)/4.7)
    const lowSpeed=smoothBlend((speed-.035)/1.2)*smoothBlend((5-speed)/3.5)
    const anticipation=lowSpeed*Math.max(-.09,Math.min(.09,(sim.yawRate??0)*.12))
    return tracking*maximum*Math.tanh((offset+anticipation)/maximum)
  }
  const rear=(sim.car?.length??4)*.5
  const sideways=lateral-rear*(sim.yawRate??0)
  const steer=-.14*Math.tanh(2*sideways/Math.max(1,-speed))
  const alignment=-speed/Math.hypot(speed,sideways)
  const backingWeight=smoothBlend((-speed-.035)/1.2)*alignment*smoothBlend((alignment-.25)/.55)
  return tracking*(drift+(steer-drift)*backingWeight)
}

function motionWindow(sim,time){
  const speed=sim.speed??0,accel=sim.accel??0
  if(!time||!speed&&!sim.lat&&!sim.yawRate&&!sim.throttle)return 0
  if(!(sim.hillHold>0||sim.brake>0||sim.handTravel>=.045))return time
  const stop=speed===0?0:speed*accel<0?-speed/accel:Infinity
  if(stop>=time)return time
  const across=Math.abs((sim.lat??0)+(sim.lateral??0)*stop)+Math.abs(sim.yawRate??0)*(sim.wallReach??2)
  return across<.45?stop:time
}

function predictedYawRate(sim,time,moving,offset){
  const rate=sim.yawRate??0
  if(!time)return rate
  const speed=sim.speed??0,lateral=sim.lat??0
  if(moving<time)return (rate*moving-offset)/time
  const forward=speed+(sim.accel??0)*time
  const along=speed*forward<0?0:forward,across=lateral+(sim.lateral??0)*time
  const sine=Math.sin(rate*time),cosine=Math.cos(rate*time)
  const next=headingOffset(sim,along*cosine+across*sine,across*cosine-along*sine)
  return rate+(next-offset)/time
}

function matchesHeading(state,yaw){
  return Math.abs(Math.sin((yaw-state.angle)*.5))<1e-6
}

function yawGap(previous,sim,steady,offset=headingOffset(sim,sim.speed??0,sim.lat??0,steady)){
  const target=sim.yaw+offset
  const delta=target-previous
  const gap=Math.atan2(Math.sin(delta),Math.cos(delta))
  if(Math.abs(gap)<Math.PI*.5)return gap
  const state=headingHistory.get(sim)
  const continuous=cameraHistory(state,sim,'heading')&&matchesHeading(state,previous)
  if(continuous){
    const prior=state.target-state.angle
    const turn=target-state.target
    const candidate=prior+Math.atan2(Math.sin(turn),Math.cos(turn))
    if(Math.abs(candidate)>Math.PI&&Math.abs(candidate)<Math.PI*1.5&&prior*candidate>0&&state.velocity*candidate>0)return candidate
  }
  if(Math.abs(gap)<Math.PI-.21)return gap
  const direction=continuous&&Math.abs(state.velocity)>.001?state.velocity:sim.yawRate??0
  return gap*direction<0?gap+Math.sign(direction)*Math.PI*2:gap
}

function yawStep(gap,elapsed,rate=0,previous,state){
  if(!(elapsed>0))return 0
  const turning=Math.abs(previous)>.35||Math.max(Math.abs(gap),Math.abs(gap+rate*elapsed))>.2
  const count=turning&&Number.isFinite(previous)?Math.max(1,Math.min(24,Math.ceil(elapsed*120-1e-9))):1
  const interval=elapsed/count
  const response=-Math.expm1(-interval*yawResponse)
  const drift=rate*(interval-response/yawResponse)
  const limit=interval*Math.max(4.5,Math.min(9,Math.abs(rate)+1.5))
  const release=interval*62
  let total=0
  for(let index=0;index<count;index++){
    const desired=Math.max(-limit,Math.min(limit,gap*response+drift))
    let step=desired
    if(Number.isFinite(previous)){
      const requested=desired/interval
      step=interval*Math.max(previous-release,Math.min(previous+release,requested))
    }
    previous=step/interval
    gap+=rate*interval-step
    total+=step
  }
  if(state)state.velocity=previous
  return total
}

function headingVelocity(sim,yaw){
  const state=headingHistory.get(sim)
  if(!cameraHistory(state,sim,'heading')||!matchesHeading(state,yaw))return
  return state.velocity
}

export function leaveChase(sim){
  headingHistory.delete(sim)
  backing.delete(sim)
  pausedFraming.delete(sim)
  framingZoom.delete(sim)
}

export function chaseYaw(previous,sim,elapsed,steady=false){
  let state=headingHistory.get(sim)
  let switchedFrom
  const speed=sim.speed??0
  const view=sim.settings?.cam
  const reset=!!state&&state.reset!==sim.resetSerial
  if(reset){
    leaveChase(sim)
    state=null
    previous=sim.yaw
  }else if(state&&state.steady!==steady){
    const focus=backing.get(sim)
    if(focus)focus.stoppedFor=Infinity
    state.velocity=0
    state.target=state.angle+yawGap(state.angle,sim,steady)
  }
  const uninterrupted=state&&sim.clock-state.clock<=elapsed+1/120+1e-10
  if(state&&view!==state.view&&sim.cameraSerial>state.camera&&Number.isFinite(sim.clock)&&(view===0||view===2)&&(state.view===0||state.view===2)&&
    recentPose(state,sim)&&
    (elapsed>0||sim.clock===state.clock)&&(uninterrupted||
      (state.speed*speed>0||Math.max(Math.abs(state.speed),Math.abs(speed))<=.035)&&
      Math.abs(state.target-state.angle)<=.2&&Math.abs(yawGap(state.angle,sim,steady))<=.2)){
    const interval=sim.clock-state.clock
    if(uninterrupted){
      const preview=pausedFraming.get(sim)
      const last=recentPose(preview,sim)&&preview.camera===state.camera?preview:framingZoom.get(sim)
      if(last?.mode>0&&last.camera===state.camera&&last.view===state.view&&recentPose(last,sim)){
        switchedFrom={distance:last.distance,back:last.mode}
      }
    }
    const focus=backing.get(sim)
    const stopped=Number.isFinite(focus?.stoppedFor)&&Math.max(Math.abs(state.speed),Math.abs(speed))<=.035&&!(sim.impact>0||sim.throttle>0)&&
      Math.abs(sim.lat??0)+Math.abs(sim.yawRate??0)*(sim.wallReach??2)<.45
    if((uninterrupted||stopped)&&focus?.blend!=null&&focus.mode===(state.view===0?7:9)&&focus.camera===state.camera&&
      focus.view===state.view&&focus.reset===state.reset&&focus.clock===state.clock&&focus.progress===state.progress){
      backing.set(sim,{...focus,camera:sim.cameraSerial,view,mode:view===0?7:9,skipped:uninterrupted?0:interval})
    }
    state.camera=sim.cameraSerial
    state.view=view
    previous=state.angle
    if(!uninterrupted)elapsed=interval
  }
  const continuous=cameraHistory(state,sim,'heading')
  if(state)state.switchedFrom=switchedFrom
  if(continuous)elapsed=cameraInterval(sim,state,elapsed)
  const starting=!Number.isFinite(previous)||!continuous&&(state!=null||sim.cameraSerial!=null||previous===sim.yaw)
  const aligned=continuous&&matchesHeading(state,previous)
  if(aligned)previous=state.angle
  if(aligned&&elapsed>0&&state.steady===steady&&pausedPose(sim))return previous
  if(!starting&&!(elapsed>0)){
    if(continuous){
      state.steady=steady
      if(!aligned){
        state.velocity=0
        state.target=previous+yawGap(previous,sim,steady)
        state.angle=previous
      }
    }
    return previous
  }
  if(starting)previous=sim.yaw
  const gap=starting?headingOffset(sim,speed,sim.lat??0,steady):yawGap(previous,sim,steady)
  const settled=Math.abs(speed)<=.3&&Math.abs(sim.lat??0)+Math.abs(sim.yawRate??0)*(sim.wallReach??2)<.45
  let step
  if(starting)step=0
  else if(aligned){
    if(settled&&state.speed!==0&&speed*state.speed<=0)step=yawStep(gap,elapsed,0,state.velocity,state)
    else{
      const change=previous+gap-state.target
      const turn=Math.atan2(Math.sin(change),Math.cos(change))
      const original=state.target-previous
      const start=Math.abs(original-gap)<Math.PI?original:gap-turn
      step=yawStep(start,elapsed,turn/elapsed,state.velocity,state)
    }
  }else step=yawStep(gap,elapsed)
  if(!state){state={};headingHistory.set(sim,state)}
  rememberCamera(state,sim,'heading')
  state.afterReset=reset
  state.steady=steady
  state.speed=speed
  state.target=previous+gap
  if(!aligned||starting)state.velocity=starting?0:step/elapsed
  state.angle=previous+step
  return state.angle
}

function reverseBlend(speed){
  return smoothBlend((-speed-.3)/4.7)
}

function releaseBacking(blend,rate,delta,tail){
  if(!tail)return blend-rate*delta
  const linear=Math.max(0,blend-tail)/rate
  if(delta<=linear)return blend-rate*delta
  const remaining=Math.min(tail,blend)*Math.exp(-rate*(delta-linear)/tail)
  return remaining<.001?0:remaining
}

function backingFocus(sim){
  const speed=sim.speed??0
  if(!sim.reversing&&(!sim.reverseCoast||speed>=0)){
    if(speed>=-.035||sim.hillHold>0||sim.impact>0||!sim.road)return 0
    const across=Math.abs(sim.lat??0)+Math.abs(sim.yawRate??0)*(sim.wallReach??2)
    if(across>=.45)return 0
    const {path,road,side,progress}=sim
    const tilt=sim.yaw-road.yaw
    const lane=side&&path?.step>0&&path.get&&Number.isFinite(progress)?slopeAt(path,progress/path.step,side):road.grade
    const grade=Number.isFinite(lane)?lane:road.grade??0
    const slope=grade*Math.cos(tilt)-(road.bank??0)*Math.sin(tilt)
    if(!(slope>=.017))return 0
    return .36*smoothBlend((-speed-.035)/.85)*smoothBlend((slope-.017)/.017)*smoothBlend(1-across/.45)
  }
  const steady=steadyHeading(sim)
  const engaged=sim.reversing&&!steady?smoothBlend(((sim.reverseTime??0)-.42)/.24)*smoothBlend(1-speed/.25):0
  const creeping=smoothBlend((-speed-.035)/.85)
  const sideways=Math.hypot(sim.lat??0,(sim.wallReach??2)*(sim.yawRate??0))
  const motion=Math.max(.45,-speed)
  const alignment=motion/Math.hypot(motion,sideways)
  const close=.36*Math.max(engaged,creeping)
  return alignment*(steady?close:close+(1-close)*reverseBlend(speed))
}

function reverseObstruction(count,offsetX,offsetZ,sine,cosine,level,halfWidth,halfLength,bottom,top){
  const obstacle=trafficObstacles[count]??={}
  obstacle.right=offsetX*cosine+offsetZ*sine
  obstacle.forward=offsetX*sine-offsetZ*cosine
  obstacle.sine=sine;obstacle.cosine=cosine;obstacle.level=level
  obstacle.width=halfWidth;obstacle.length=halfLength
  obstacle.center=(bottom+top)*.5;obstacle.height=(top-bottom)*.5
  return count+1
}

function reversePanel(count,offsetX,offsetZ,sine,cosine,level,base){
  localBox.applyMatrix4(profileMatrix)
  const {min,max}=localBox
  const right=(min.x+max.x)*.5,back=(min.z+max.z)*.5
  const dx=offsetX-roofFrame.x-right*cosine+back*sine
  const dz=offsetZ-roofFrame.z-right*sine-back*cosine
  return reverseObstruction(count,dx,dz,sine,cosine,level,(max.x-min.x)*.5,(max.z-min.z)*.5,base+min.y,base+max.y)
}

function nearEdgeRay(sim,offsetX,offsetZ,radius,rayCount){
  const originX=edgeSight.origin.x-sim.x,originZ=edgeSight.origin.z-sim.z
  const startX=offsetX+originX,startZ=offsetZ+originZ
  for(let index=0;index<rayCount;index+=4){
    const dx=edgeRays[index]-originX,dz=edgeRays[index+1]-originZ
    const ratio=Math.max(0,Math.min(1,-(startX*dx+startZ*dz)/Math.max(1e-8,dx*dx+dz*dz)))
    if((startX+dx*ratio)**2+(startZ+dz*ratio)**2<=radius*radius)return true
  }
  return false
}

function vehicleObstacles(sim,opponents,contact,reach,rayCount=0){
  const {rivals}=sim
  if(!rivals?.length)return 0
  let count=0
  for(let index=0;index<rivals.length;index++){
    const rival=rivals[index],road=rival.road
    if(!road)continue
    const gap=trafficGap(sim,rival)
    const car=rival.car??sim.car
    if(Math.abs(gap)>2*(reach+car.length))continue
    const model=opponents?.[index],root=model?.root
    const side=rival.side??0
    const east=root?.position.x??road.x+side*road.rx
    const south=root?.position.z??road.z+side*road.rz
    const offsetX=sim.x-east,offsetZ=sim.z-south
    const yaw=root?-root.rotation.y:road.yaw+(rival.heading??0)
    if(!Number.isFinite(offsetX+offsetZ+yaw+car.width+car.length))continue
    const radius=Math.hypot(car.length,car.width,car.height)*.65
    if(Math.hypot(offsetX,offsetZ)>reach+radius)continue
    if(rayCount&&!nearEdgeRay(sim,offsetX,offsetZ,radius,rayCount))continue
    const elevation=root?root.position.y-.008:road.y-side*(road.bank??0)
    const {level,shape}=trafficFrameAt(index,sim,contact,east,south,elevation,model,gap)
    if(!level)continue
    const sine=Math.sin(yaw),cosine=Math.cos(yaw)
    const base=elevation+.008-sim.y
    if(!shape||shape.fixed.max.z<=shape.fixed.min.z){
      count=reverseObstruction(count,offsetX,offsetZ,sine,cosine,level,car.width*.5,car.length*.5,base,base+car.height)
      continue
    }
    const heave=model.body.position.y
    localMatrix.makeRotationFromQuaternion(model.body.quaternion)
    rivalRoof(road,yaw,heave,0,root?.rotation)
    const profile=rivalProfile(shape,opponents,car)
    const tyres=trafficTyres(shape,rival,car,heave,model)
    const fixed=profile.length+tyres
    profileMatrix.makeRotationY(yaw).multiply(roofMatrix)
    for(let part=0;part<fixed+shape.parts.length;part++){
      let box=profile[part]
      if(part>=fixed){
        const panel=shape.parts[part-fixed]
        if(!panel.visible)continue
        box=panel.projected
      }else if(part>=profile.length)box=shape.tyreBoxes[part-profile.length]
      localBox.copy(box)
      count=reversePanel(count,offsetX,offsetZ,sine,cosine,level,base+roofFrame.y)
      if(part>0&&part<profile.length){
        const previous=profile[part-1]
        if(box.min.z-previous.max.z>1e-5)continue
        localBox.copy(box).intersect(previous)
        if(localBox.min.x>=localBox.max.x||localBox.min.y>=localBox.max.y)continue
        localBox.min.z=previous.min.z;localBox.max.z=box.max.z
        count=reversePanel(count,offsetX,offsetZ,sine,cosine,level,base+roofFrame.y)
      }
    }
  }
  return count
}

function trafficRoom(count,axleX,axleZ,across,along,limit,startHeight,endHeight){
  let available=limit
  const sight=startHeight!==undefined
  for(let index=0;index<count;index++){
    const {right,forward,sine,cosine,width,length,level,center,height}=trafficObstacles[index]
    let entry=0,exit=limit,overlap=1
    for(let axis=0;axis<(sight?3:2);axis++){
      const origin=axis===2?startHeight-center:axis?forward+axleX*sine-axleZ*cosine:right+axleX*cosine+axleZ*sine
      const direction=axis===2?(endHeight-startHeight)/limit:axis?across*sine-along*cosine:across*cosine+along*sine
      const half=axis===2?height:axis?length:width
      const closest=Math.abs(direction)<1e-8?0:Math.max(0,Math.min(limit,-origin/direction))
      const room=half-Math.abs(origin+closest*direction)
      overlap=Math.min(overlap,smoothBlend(room/Math.max(.01,Math.min(.28,half))))
      if(!overlap)break
      if(Math.abs(direction)<1e-8)continue
      const start=(-half-origin)/direction,end=(half-origin)/direction
      entry=Math.max(entry,Math.min(start,end))
      exit=Math.min(exit,Math.max(start,end))
    }
    if(!overlap||exit<=entry)continue
    available=Math.min(available,limit-level*overlap*smoothBlend((exit-entry)/.28)*(sight?limit:limit-entry))
    if(!available)break
  }
  return available
}

function visiblePastTraffic(count,east,south,distance,height,dx,dz,floor){
  if(!count)return 1
  const rayX=dx+distance*east,rayZ=dz+distance*south
  const span=Math.hypot(rayX,rayZ,height-floor)
  return span>.01?trafficRoom(count,-distance*east,-distance*south,rayX/span,rayZ/span,span,height,floor)/span:1
}

function reverseArc(sim,reach,pivot,speed,arc){
  const horizon=sim.finished||steadyHeading(sim)?0:Math.min(.4,Math.max(0,reach-pivot)/Math.max(.5,speed))
  const braking=Math.max(0,sim.accel??0)
  const moving=motionWindow(sim,horizon)*smoothBlend(speed/.7)
  const travel=predictedTravel(speed,-braking,moving)
  const turn=Math.max(-.6,Math.min(.6,(sim.yawRate??0)*moving))
  const halfTurn=turn*.5
  const chord=Math.abs(halfTurn)<1e-6?1:Math.sin(halfTurn)/halfTurn
  const slide=Math.max(-.85,Math.min(.85,(sim.lat??0)*moving*chord))
  const along=travel*chord
  arc.sine=Math.sin(turn);arc.cosine=Math.cos(turn)
  arc.across=slide*Math.cos(halfTurn)-along*Math.sin(halfTurn)-pivot*arc.sine
  arc.back=reach-travel+along*Math.cos(halfTurn)+slide*Math.sin(halfTurn)+pivot*(arc.cosine-1)
  return Math.hypot(arc.across,arc.back)
}

function reverseFloor(sim,east,south,distance,halfLength,halfWidth,contact,height,down,aspect,fov,opponents){
  const {path,road,progress}=sim
  if(!road||!path?.track||!path.step||!Number.isFinite(progress))return 0
  const state=backing.get(sim)
  const focus=state?.blend!=null&&cameraHistory(state,sim,state.mode)?state.blend:backingFocus(sim)
  if(!focus)return 0
  const sine=Math.sin(sim.yaw),cosine=Math.cos(sim.yaw)
  const facing=east*sine-south*cosine
  const {grade,bank}=carPlane
  const gradeCos=1/Math.hypot(1,grade),gradeSin=grade*gradeCos
  const tail=halfLength*gradeCos
  const gap=distance*facing-tail
  const weight=smoothBlend(focus/.42)*smoothBlend((gap-.65)/2)*smoothBlend(facing)
  if(!weight)return 0
  const reach=tail+Math.min(gap*.48,.55+focus*1.35)
  const rearTrack=sim.car.wheels?.[1]?.[0]??sim.car.width-(sim.car.type==='F'?.4:.324)
  const sideScale=1/Math.hypot(1,bank*gradeCos)
  const halfTrack=rearTrack*.5*sideScale
  const cornerWidth=Math.max(halfTrack,(halfWidth+.12)*sideScale)
  const stagger=bank*gradeCos*gradeSin
  const rear=(sim.car.base??sim.car.length*.6)*.5*gradeCos
  const speed=Math.max(0,-(sim.speed??0))
  const extent=Math.max(reverseArc(sim,reach,rear,speed,axleArc),reverseArc(sim,reach,tail,speed,bumperArc))
  const wall=path.track.width+5.52
  const tunnel=path.track.id==='MC'&&coveredSection(path.track,progress)
  const width=.94*aspect*Math.tan(Math.min(maximumFov,fov+8)*Math.PI/360)
  const pitch=Math.cos(down),tilt=Math.sin(down)
  const obstacles=vehicleObstacles(sim,opponents,contact,Math.max(distance,extent+cornerWidth*Math.hypot(1,stagger)))
  const origin=edgeSight.origin
  origin.x=sim.x-distance*east;origin.z=sim.z-distance*south;origin.y=sim.y+height
  const sightStart=projectedStation(sim,origin.x,origin.z)
  let direction=0
  for(let side=-2;side<=2;side++){
    const index=(side+2)*4
    const corner=Math.abs(side)===2
    const arc=corner?bumperArc:axleArc
    const offsetSide=corner?Math.sign(side)*cornerWidth:side*halfTrack
    const lateral=arc.across+offsetSide*(arc.cosine-stagger*arc.sine)
    const rearward=arc.back+offsetSide*(arc.sine+stagger*arc.cosine)
    let dx=lateral*cosine-rearward*sine
    let dz=lateral*sine+rearward*cosine
    {
      const axleBack=(corner?tail:rear)+offsetSide*stagger
      const axleX=offsetSide*cosine-axleBack*sine,axleZ=offsetSide*sine+axleBack*cosine
      const across=dx-axleX,along=dz-axleZ
      const span=Math.hypot(across,along)
      if(span>.2){
        const rail=visibleAhead(sim,across/span,along/span,span,sim.x+axleX,sim.z+axleZ,false)
        const limit=trafficRoom(obstacles,axleX,axleZ,across/span,along/span,rail)
        const margin=.35*smoothBlend((span-limit)/.35)
        let blend=Math.max(0,limit-margin)/span
        const axleFloor=carPlane.height-axleBack*grade+offsetSide*bank
        const endFloor=carPlane.height-rearward*grade+lateral*bank
        const startDepth=(distance+axleX*east+axleZ*south)*pitch+(height-axleFloor)*tilt
        const endDepth=(distance+dx*east+dz*south)*pitch+(height-endFloor)*tilt
        const startOffset=axleZ*east-axleX*south
        const offset=startOffset+(along*east-across*south)*blend
        const startRoom=startDepth*width-Math.sign(offset)*startOffset
        const endRoom=(startDepth+(endDepth-startDepth)*blend)*width-Math.abs(offset)
        if(endRoom<0&&startRoom>0)blend*=startRoom/(startRoom-endRoom)
        dx=axleX+across*blend;dz=axleZ+along*blend
      }
    }
    const depth=distance+dx*east+dz*south
    const x=sim.x+dx,z=sim.z+dz
    const station=projectedStation(sim,x,z)
    const row=Math.floor(station),fraction=station-row
    const room=railRoom(sim,path.get(row),row,x,z,tunnel)*(1-fraction)+railRoom(sim,path.get(row+1),row+1,x,z,tunnel)*fraction
    reverseSamples[index+2]=0
    if(room<=0)continue
    const baseline=projectedHeight(path,x,z,station,wall)
    const groundHeight=contactHeight(contact,station,x,z,baseline,true)-sim.y
    if(!Number.isFinite(groundHeight))continue
    const viewDepth=depth*pitch+(height-groundHeight)*tilt
    const offset=Math.abs(dz*east-dx*south)
    const edgeRoom=viewDepth*width-offset
    let visible=smoothBlend(1+edgeRoom/.25)
    if(visible&&station!==sightStart){
      const facing=station<sightStart?-1:1
      if(direction!==facing){
        direction=facing
        prepareRoadSight(edgeSight,path,sightStart,progress,cornerWidth,direction)
      }
      visible*=crestVisibility(path,edgeSight,station,x,groundHeight+sim.y,z)
    }
    if(visible)visible*=visiblePastTraffic(obstacles,east,south,distance,height,dx,dz,groundHeight)
    reverseSamples[index]=depth
    reverseSamples[index+1]=groundHeight
    reverseSamples[index+2]=visible*smoothBlend(room/.55)*smoothBlend((viewDepth-cameraSurface.near)/.8)
    reverseSamples[index+3]=offset
  }
  return weight
}

function framePitch(cameraHeight,targetHeight,distance,ahead,halfFov){
  const margin=Math.atan(.94*halfFov)
  let down=Math.atan2(cameraHeight-targetHeight,distance+ahead)
  for(const index of floorCorners){
    const angle=Math.atan2(cameraHeight-vehicleProjection[index+1],vehicleProjection[index])
    down=Math.max(down,angle-margin)
  }
  return Math.min(maximumDown,down)
}

function reversePitch(height,down,halfFov,weight,retained,previous){
  const margin=Math.atan(.94*halfFov)
  let extra=retained?Math.min(retained,Math.max(0,previous-down)):0
  for(let index=0;weight&&index<reverseSamples.length;index+=4){
    const depth=reverseSamples[index],blend=reverseSamples[index+2]
    if(blend)extra=Math.max(extra,weight*blend*(Math.atan2(height-reverseSamples[index+1],depth)-margin-down))
  }
  return Math.min(maximumDown,down+extra)
}

function reverseFov(fov,down,height,aspect,weight,previous,delta){
  const cosine=Math.cos(down),sine=Math.sin(down)
  let extra=0
  for(let index=0;weight&&index<reverseSamples.length;index+=4){
    const blend=reverseSamples[index+2]
    if(!blend)continue
    const drop=height-reverseSamples[index+1]
    const depth=reverseSamples[index]*cosine+drop*sine
    const vertical=drop*cosine-reverseSamples[index]*sine
    const extent=Math.max(Math.abs(vertical),reverseSamples[index+3]/aspect)
    const required=Math.atan2(extent,depth*.94)*360/Math.PI
    const visible=Math.min(blend,smoothBlend((depth-cameraSurface.near)/.8))
    extra=Math.max(extra,visible*Math.min(8,required-fov))
  }
  const desired=weight*extra
  const retained=previous==null?desired:Math.max(previous-18*delta,Math.min(previous+32*delta,desired))
  return Math.min(maximumFov-fov,retained)
}

export function chaseAim(ahead,sim,elapsed){
  let state=backing.get(sim)
  if(sim.reverseCoast!=null){
    let blend=backingFocus(sim)
    if(!Number.isFinite(sim.clock))return ahead*(1-.8*blend)
    const speed=sim.speed??0
    const rollingAhead=sim.throttle>0&&!sim.reversing
    const slow=speed<=.035&&!(sim.impact>0)
    const lateral=Math.abs(sim.lat??0)+Math.abs(sim.yawRate??0)*(sim.wallReach??2)
    const stable=slow&&lateral<.45
    const backingNow=stable&&(sim.reversing&&!steadyHeading(sim)||speed<-.035&&(sim.reverseCoast||blend>0))
    let stoppedFor=backingNow?0:Infinity
    if(state?.blend!=null&&cameraHistory(state,sim,ahead)){
      if(elapsed===0||elapsed>0&&pausedPose(sim))return ahead*(1-.8*state.blend)
      const delta=state.skipped||(cameraInterval(sim,state,elapsed)??(sim.clock-state.clock))
      const release=sim.reversing?4:1.8+2.2*smoothBlend((Math.abs(speed)-.035)/.265)
      const easing=!sim.reversing&&!sim.impact&&!steadyHeading(sim)
      const tail=easing?0.18*smoothBlend((speed+.3)/.265):0
      if(stable&&!rollingAhead&&Number.isFinite(state.stoppedFor)){
        if(!backingNow){
          const crossing=state.speed<-.035&&speed>=-.035
          const stopped=crossing?delta*(speed+.035)/(speed-state.speed):delta
          stoppedFor=state.stoppedFor+stopped
        }
        const expired=Math.max(0,stoppedFor-.2-Math.min(.42,sim.reverseTime??0))
        const held=Math.min(.36*smoothBlend((speed+.6)/.3),state.blend)
        if(expired>0)stoppedFor=Infinity
        blend=Math.max(blend,releaseBacking(held,release,Math.min(delta,expired),tail))
      }
      const minimum=releaseBacking(state.blend,release,delta,tail)
      blend=Math.max(minimum,Math.min(state.blend+5*delta,blend))
      if(stable&&sim.reversing&&state.speed<0&&speed>state.speed&&speed<=0&&state.blend>=.3){
        blend=Math.min(blend,state.blend)
      }
    }
    if(!state){state={};backing.set(sim,state)}
    state.skipped=0
    state.blend=blend
    state.stoppedFor=stoppedFor
    state.speed=speed
    rememberCamera(state,sim,ahead)
    return ahead*(1-.8*blend)
  }
  if(sim.speed>=-.3||!sim.reversing&&!cameraHistory(state,sim,ahead)){
    if(state&&elapsed!==0)backing.delete(sim)
    return ahead
  }
  if(elapsed!==0){
    if(!state){state={};backing.set(sim,state)}
    rememberCamera(state,sim,ahead)
  }
  return ahead*(1-.8*reverseBlend(sim.speed))
}

function applyFraming(view,x,y,z,east,south,down,fov){
  view.position.set(x,y,z)
  if(view.fov!==fov){
    view.fov=fov
    view.updateProjectionMatrix()
  }
  const reach=Math.cos(down)
  view.lookAt(x+east*reach,y-Math.sin(down),z+south*reach)
}

function relativeChange(previous,current){
  if(previous===current)return 0
  return previous>0&&current>0?Math.abs(current-previous)/Math.min(current,previous):Infinity
}

function viewportChange(state,view){
  if(state.aspect===view.aspect&&state.near===view.near)return 0
  return Math.max(relativeChange(state.aspect,view.aspect),relativeChange(state.near,view.near),
    relativeChange(state.originAspect,view.aspect),relativeChange(state.originNear,view.near))
}

function matchingPreview(preview,sim,view,back,elapsed){
  if(!cameraHistory(preview,sim,back)||preview.steady!==!!steadyHeading(sim))return false
  const change=viewportChange(preview,view)
  return change===0||elapsed!==0&&change<.12&&!pausedPose(sim,preview)
}

function frozenFraming(state,sim,back){
  return sim.finished&&state?.finished&&cameraHistory(state,sim,back)&&pausedPose(sim,state)
}

function portraitAngle(halfLength,halfWidth,facing,turning,back,aspect){
  let angle=0
  for(let side=-1;side<=1;side+=2){
    const lateral=halfWidth*side
    const across=Math.abs(lateral*facing+halfLength*turning)
    const depth=back-Math.abs(halfLength*facing-lateral*turning)
    angle=Math.max(angle,Math.atan2(across,.78*aspect*depth))
  }
  return angle*360/Math.PI
}

function roadEdgeFov(sim,aspect,east,south,distance,ahead,height,down,baseFov,opponents,contact){
  const {road,path,progress,speed}=sim
  if(!(speed>12&&aspect<1.4&&ahead>1&&path?.step>0&&path.track?.width>0&&road&&Number.isFinite(progress)))return 0
  const alignment=east*road.rz-south*road.rx
  const direction=Math.sign(alignment)
  const weight=smoothBlend((speed-12)/26)*smoothBlend((1.4-aspect)/.5)*smoothBlend((Math.abs(alignment)-.72)/.22)*smoothBlend((ahead-1)/4)
  if(!weight)return 0
  const cosine=Math.cos(down),sine=Math.sin(down)
  const wall=path.track.width+5.52
  const preview=Math.min(18,speed*.24)
  let required=0,prepared=false,rayCount=0,reach=distance
  for(let sample=0;sample<2;sample++){
    const forward=ahead+sample*preview
    const station=(progress+direction*forward)/path.step
    const row=Math.floor(station),blend=station-row
    const start=path.get(row),end=path.get(row+1)
    for(let side=-1;side<=1;side+=2){
      const from=side*(start.width??path.track.width),to=side*(end.width??path.track.width)
      const dx=(start.x+from*start.rx)*(1-blend)+(end.x+to*end.rx)*blend-sim.x
      const dz=(start.z+from*start.rz)*(1-blend)+(end.z+to*end.rz)*blend-sim.z
      const along=dx*east+dz*south
      if(!(along>0))continue
      const floor=roadHeight(start,from,wall)*(1-blend)+roadHeight(end,to,wall)*blend-sim.y
      const depth=(distance+along)*cosine+(height-floor)*sine
      if(!(depth>cameraSurface.near))continue
      const vertical=Math.abs((distance+along)*sine-(height-floor)*cosine)
      const across=Math.abs(dz*east-dx*south)/aspect
      const angle=Math.atan2(Math.max(across,vertical),.94*depth)*360/Math.PI
      const limit=Math.min(100,angle)
      if(limit-baseFov<=required)continue
      const coverage=smoothBlend((1-vertical/(depth*Math.tan(limit*Math.PI/360)))/.06)
      const gain=coverage*smoothBlend(along/(forward*.65))*(limit-baseFov)
      if(!(gain>required))continue
      if(!prepared){
        const origin=edgeSight.origin
        origin.x=sim.x-east*distance;origin.y=sim.y+height;origin.z=sim.z-south*distance
        const start=projectedStation(sim,origin.x,origin.z)
        prepareRoadSight(edgeSight,path,start,progress,sim.car.width*.4,direction)
        prepared=true
      }
      const visible=crestVisibility(path,edgeSight,station,sim.x+dx,sim.y+floor,sim.z+dz)
      if(!(visible*gain>required))continue
      if(!sim.rivals?.length){required=visible*gain;continue}
      edgeRays[rayCount++]=dx;edgeRays[rayCount++]=dz
      edgeRays[rayCount++]=floor;edgeRays[rayCount++]=visible*gain
      reach=Math.max(reach,Math.hypot(dx,dz))
    }
  }
  if(rayCount){
    const obstacles=vehicleObstacles(sim,opponents,contact,reach,rayCount)
    for(let index=0;index<rayCount;index+=4){
      const gain=edgeRays[index+3]
      if(gain<=required)continue
      const visible=visiblePastTraffic(obstacles,east,south,distance,height,edgeRays[index],edgeRays[index+1],edgeRays[index+2])
      required=Math.max(required,visible*gain)
    }
  }
  return weight*required
}

export function chaseFraming(sim,view,frame,back,distance,high,ahead,east,south,elapsed,body,opponents,contact){
  if(!(view.aspect>0&&Number.isFinite(view.aspect)))return
  const {car,x,y,z,yaw}=sim
  let zoom=framingZoom.get(sim)
  const frozen=frozenFraming(zoom,sim,back)
  if(frozen)elapsed=0
  const preview=pausedFraming.get(sim)
  if(matchingPreview(preview,sim,view,back,elapsed))zoom=preview
  if(preview&&(elapsed!==0||preview!==zoom))pausedFraming.delete(sim)
  const steady=!!steadyHeading(sim)
  const continuing=cameraHistory(zoom,sim,back)&&zoom.steady===steady
  const resuming=elapsed>0&&preview&&continuing&&pausedPose(sim,zoom)
  const held=elapsed===0||resuming
  const delta=resuming?0:continuing?cameraInterval(sim,zoom,elapsed)??((sim.clock??0)-zoom.clock):elapsed??0
  const ratio=chaseRatio(distance,back)
  const desiredLead=steady?0:previewDistance(sim,ahead,ratio)
  const lead=continuing?Math.min(4*ratio**3,followTarget(zoom.lead,zoom.desiredLead,desiredLead,10,delta)):desiredLead
  ahead+=lead
  const aspectChange=continuing?viewportChange(zoom,view):Infinity
  const reuseClearance=aspectChange<.12&&(!held||distance===zoom.distance&&aspectChange===0)
  const continuity=held?Number(reuseClearance):1-smoothBlend(aspectChange/.12)
  const reuseFraming=continuity>0
  const inputFov=view.fov
  const sameLens=reuseFraming&&(!held||inputFov===zoom.inputFov||inputFov===zoom.fov)
  const cameraX=x-east*distance,cameraZ=z-south*distance
  const shape=vehicleBounds(body),bounds=shape?.bounds
  const sine=Math.sin(yaw),cosine=Math.cos(yaw)
  const facing=east*sine-south*cosine
  const turning=-south*sine-east*cosine
  const plane=fitCarPlane(sim,body,frame,facing,turning)
  if((elapsed===0||resuming&&aspectChange===0&&inputFov===zoom.inputFov)&&sameLens&&zoom.clock===(sim.clock??0)&&zoom.progress===(sim.progress??0)&&
    zoom.contact===contact&&
    zoom.grade===plane.grade&&zoom.bank===plane.bank&&zoom.rootHeight===plane.height&&
    zoom.x===cameraX&&zoom.z===cameraZ&&zoom.y===y&&zoom.yaw===yaw&&zoom.east===east&&zoom.south===south&&
    zoom.high===high&&zoom.ahead===ahead&&zoom.body===body&&zoom.revision===shape?.revision&&
    zoom.pitch===sim.pitch&&zoom.roll===sim.roll&&zoom.heave===sim.heave){
    if(resuming)framingZoom.set(sim,zoom)
    else if(!frozen&&preview!==zoom)pausedFraming.set(sim,{...zoom})
    applyFraming(view,cameraX,y+zoom.height,cameraZ,east,south,zoom.down,zoom.fov)
    return
  }
  const halfLength=bounds?Math.max(car.length*.5,-bounds.min.z,bounds.max.z):car.length*.5
  const halfWidth=bounds?Math.max(car.width*.5,-bounds.min.x,bounds.max.x):car.width*.5
  const roof=bounds?Math.max(car.height,bounds.max.y):car.height
  const radius=Math.hypot(halfLength,halfWidth)
  const clearanceDecay=reuseClearance?Math.exp(-6*delta):0
  const decay=clearanceDecay*continuity
  const baseFov=sameLens?view.fov+Math.max(0,zoom.base-36*delta-view.fov)*continuity:view.fov
  let fov=Math.min(100,baseFov+(sameLens?zoom.portrait*decay:0))
  if(view.aspect<1){
    const minimum=portraitAngle(halfLength,halfWidth,facing,turning,back,view.aspect)
    const speedGain=steady?0:chaseSpeedFov(sim.speed)
    fov=Math.max(fov,Math.min(100,minimum+speedGain+baseFov-view.fov))
  }
  const along=halfLength*Math.abs(facing)+halfWidth*Math.abs(turning)
  const portrait=fov-baseFov
  const halfFov=Math.tan(fov*Math.PI/360)
  const normalFit=roof+radius/(.78*Math.tan(baseFov*Math.PI/360))
  const across=halfWidth*Math.abs(facing)+halfLength*Math.abs(turning)
  const fit=roof+Math.max(radius,across/view.aspect)/(.78*halfFov)
  const lift=Math.max(2.4,normalFit-high)
  const portraitLift=Math.min(back,Math.max(fit-high-lift,sameLens?zoom.lift*decay:0))
  const requestedAhead=ahead
  const retainedLoss=reuseFraming&&zoom.ahead>0?zoom.railLoss*decay*Math.min(1,ahead/zoom.ahead):0
  const onRoad=sim.road&&sim.path?.step&&Number.isFinite(sim.progress)
  let station=onRoad&&ahead>.2&&sim.path.track?projectedStation(sim,x+east*ahead,z+south*ahead):undefined
  ahead=Math.min(visibleAhead(sim,east,south,ahead,x,z,true,station),ahead-retainedLoss)
  const targetX=x+east*ahead,targetZ=z+south*ahead
  if(onRoad&&ahead&&(station===undefined||ahead!==requestedAhead))station=projectedStation(sim,targetX,targetZ)
  const roadSlope=plane.grade*facing-plane.bank*turning
  let targetHeight=.8+trackHeight(sim,targetX,targetZ,ahead,roadSlope,null,contact,plane.height-.008,station)
  const tail=tailDistance(facing,turning,halfLength,halfWidth)
  cameraSurface.tail=distance>tail?tail/distance:0
  const tailSlope=tailPlane.grade*facing-tailPlane.bank*turning
  const railFocus=smoothBlend((requestedAhead-ahead)/along)*smoothBlend(2-ahead/along)
  if(railFocus){
    const top=shape?Math.max(car.height,shape.fixed.max.y):car.height
    const roofLine=tailPlane.height+(top-car.height*.65)/tailPlane.normal+ahead*tailSlope
    targetHeight+=railFocus*Math.max(0,roofLine+.06-targetHeight)
  }
  cameraSurface.target=tailPlane.height-cameraSurface.tail*distance*tailSlope
  cameraSurface.corner=nearCorner(view)
  cameraSurface.near=view.near>0&&Number.isFinite(view.near)?view.near+.015:.015
  const framed=trackHeight(sim,cameraX,cameraZ,-distance,frame.forward,cameraSurface,contact)
  cameraSurface.minimum=nearGround(sim,cameraX,cameraZ,cameraSurface,contact)
  const sameSurface=reuseFraming&&zoom.contact===contact
  const shoulderDecay=sameSurface?Math.exp(-12*delta)*continuity:0
  cameraSurface.leftRise=sameSurface?zoom.leftRise*shoulderDecay:0
  cameraSurface.rightRise=sameSurface?zoom.rightRise*shoulderDecay:0
  const shoulder=cameraSurface.ground-cameraSurface.deck
  const filtered=sameSurface?followTarget(zoom.roadLift,zoom.shoulder,shoulder,14,delta):shoulder
  const roadLift=Math.max(shoulder-.1,filtered,sameSurface?zoom.roadLift*shoulderDecay:0)
  const floorHeight=Math.max(cameraSurface.minimum,cameraSurface.deck+roadLift+2.35)
  const normalHeight=Math.max(floorHeight,framed+high+(lift+portraitLift)*(1-ratio*ratio))
  const retainedCrest=sameSurface?Math.min(zoom.tailRise*decay,zoom.tailClearance-distance*frame.forward-normalHeight):0
  const base=Math.max(cameraSurface.crest,normalHeight+Math.max(0,retainedCrest))
  const weight=smoothBlend((Math.min(ahead,distance)-along)/along)
  const minimum=weight?roofSight(sim,plane,facing,turning,shape,distance,ahead,targetHeight):-Infinity
  const crest=weight?forwardCrest(sim,east,south,ahead,distance,targetHeight,contact,base,station):-Infinity
  const previousCrest=sameSurface&&zoom.crestWeight>0?Math.min(
    zoom.crestRise*decay*Math.min(1,weight/zoom.crestWeight),
    Math.max(0,zoom.crestClearance-distance*frame.forward-base)):0
  const sightRise=weight*Math.max(0,minimum-base,Math.min(1.15,crest-base))
  const crestRise=Math.max(sightRise,previousCrest)
  const height=base+crestRise
  const panelMargin=Math.max(.15,cameraSurface.corner+.04)
  const unobstructed=cameraClearance(sim,cameraX,cameraZ,height,panelMargin)
  const previousDrop=sameSurface?Math.min(zoom.drop*Math.exp(-8*delta),Math.max(0,zoom.drop-1.5*delta))*continuity:0
  const recoveryFloor=previousDrop>0?Math.max(cameraSurface.minimum,Math.min(floorHeight,zoom.clearance-distance*frame.forward+1.5*delta)):floorHeight
  const available=Math.min(unobstructed,Math.max(recoveryFloor,height-previousDrop))
  const liftLimit=extra=>extra>0?available+Math.max(0,cameraClearance(sim,cameraX,cameraZ,height+extra,panelMargin)-unobstructed):available
  const fitLimit=extra=>extra>0?cameraClearance(sim,cameraX,cameraZ,height+extra,panelMargin):unobstructed
  const clearance=available+distance*frame.forward
  const rise=reuseClearance?Math.max(0,clearance-zoom.clearance):0
  const previousBoard=reuseClearance?Math.max(0,zoom.board-rise)*continuity:0
  const boardRequest=pitBoardLift(sim,east,south,distance,tail,available,cameraSurface.target)
  const board=Math.max(boardRequest,previousBoard*clearanceDecay,previousBoard-6*delta)
  const predictTraffic=!sim.finished&&(delta>0||held&&!reuseClearance)
  const passing=steady||sim.finished?0:smoothBlend((1.15-view.aspect)/.45)*smoothBlend(((sim.speed??0)-3)/8)*smoothBlend((ratio-.7)/.3)
  const obstruction=trafficLift(sim,east,south,distance,tail,available,cameraSurface.target,predictTraffic,halfLength,halfWidth,opponents,contact,ahead,targetHeight,passing)
  const remaining=reuseClearance?Math.max(0,zoom.traffic-rise):0
  const trafficRise=prior=>{
    const eased=reuseClearance&&(delta>0||sim.finished||resuming)?followTraffic(sim,prior,obstruction,delta):Math.max(prior,obstruction)
    return Math.max(cameraSurface.trafficClearance,obstruction+(eased-obstruction)*continuity)
  }
  const traffic=trafficRise(remaining)
  const requestedLift=Math.max(board,traffic)
  let initialHeight=liftLimit(requestedLift)
  if(reuseClearance&&zoom.appliedLift<Math.max(zoom.board,zoom.traffic)){
    const prior=Math.max(0,zoom.appliedLift-rise)
    const retained=Math.min(prior*continuity,previousBoard)
    const boardLimit=Math.max(boardRequest,retained*clearanceDecay,retained-6*delta)
    const trafficLimit=trafficRise(Math.min(prior,remaining))
    initialHeight=Math.min(initialHeight,available+Math.max(boardLimit,trafficLimit))
  }
  let cameraHeight=initialHeight
  const fitRange=framed+high+lift+back-height
  let fitRequest=0
  if(sameLens&&zoom.fitRise>0){
    const previousFit=zoom.clearance+zoom.appliedLift+zoom.fitRise
    const retained=Math.min(zoom.fitRise*decay,Math.max(0,previousFit-distance*frame.forward-initialHeight))
    fitRequest=Math.max(0,Math.min(fitRange-requestedLift,zoom.fitRequest*decay))
    const ceiling=fitLimit(requestedLift+fitRequest)
    cameraHeight=Math.max(initialHeight,Math.min(ceiling,initialHeight+retained))
  }
  projectVehicle(sim,plane,view.aspect,facing,turning,distance,shape)
  const roadPitch=Math.atan2(cameraHeight-targetHeight,distance+ahead)
  const smoothRoad=sameSurface&&sameLens&&!steady&&sim.speed>0&&zoom.speed>0
  const obstructionSize=smoothRoad?Math.max(back-Math.min(zoom.distance,distance),requestedAhead-ahead,zoom.railLoss,
    board,traffic,zoom.board,zoom.traffic):Infinity
  const pitchBlend=smoothRoad?smoothBlend((Math.min(sim.speed,zoom.speed)-12)/20)*continuity*(1-smoothBlend(obstructionSize/.3)):0
  const lag=pitchBlend?followTarget(zoom.roadPitch+zoom.pitchLag,zoom.roadPitch,roadPitch,22,delta)-roadPitch:0
  const pitchLag=Math.max(-.025,Math.min(.025,lag))
  const pitchOffset=pitchBlend*pitchLag
  if(pitchOffset)targetHeight=cameraHeight-(distance+ahead)*Math.tan(roadPitch+pitchOffset)
  let neutral=framePitch(cameraHeight,targetHeight,distance,ahead,halfFov)
  let reverse=reverseFloor(sim,east,south,distance,halfLength,halfWidth,contact,cameraHeight,neutral,view.aspect,fov,opponents)
  const priorPitch=sameLens&&!sim.finished?(zoom.reversePitch??0)*continuity:0
  const retainedPitch=Math.max(priorPitch*Math.exp(-(steady?10:14)*delta),priorPitch-(steady ? .32 : .48)*delta)
  let down=reversePitch(cameraHeight,neutral,halfFov,reverse,retainedPitch,zoom?.down)
  let requestedPitch=down
  let required=vehicleFov(cameraHeight,down)
  if(required>fov&&shape&&shape.fixed.max.z>shape.fixed.min.z){
    const profile=rivalProfile(shape,body,car)
    if(profile.length>1){
      projectVehicle(sim,plane,view.aspect,facing,turning,distance,shape,0,profile)
      required=vehicleFov(cameraHeight,down)
    }
  }
  const adjustment=Math.max(smoothBlend((back-distance)/.85),smoothBlend((required-maximumFov+8)/8))
  if(required>fov&&adjustment>0){
    let limits=vehicleAngles(cameraHeight)
    if(limits.clipped){
      let lower=cameraHeight,upper=fitLimit(fitRange)
      if(upper>lower){
        limits=vehicleAngles(upper)
        if(!limits.clipped){
          for(let step=0;step<8&&upper-lower>.01;step++){
            const probe=(lower+upper)*.5
            const trial=vehicleAngles(probe)
            if(trial.clipped)lower=probe
            else{upper=probe;limits=trial}
          }
        }
        cameraHeight=upper
        let request=Math.min(fitRange,Math.max(requestedLift,upper-height))
        if(fitLimit(request)<upper-.001){
          let highRequest=fitRange
          for(let step=0;step<8&&highRequest-request>.01;step++){
            const probe=(request+highRequest)*.5
            if(fitLimit(probe)<upper-.001)request=probe
            else highRequest=probe
          }
          request=highRequest
        }
        fitRequest=Math.max(0,request-requestedLift)
        neutral=framePitch(cameraHeight,targetHeight,distance,ahead,halfFov)
        if(reverse)reverse=reverseFloor(sim,east,south,distance,halfLength,halfWidth,contact,cameraHeight,neutral,view.aspect,fov,opponents)
        down=reversePitch(cameraHeight,neutral,halfFov,reverse,retainedPitch,zoom?.down)
        requestedPitch=down
        required=vehicleFov(cameraHeight,down)
      }
      if(limits.clipped)limits=leastCrop(cameraHeight,limits)
    }
    if(!limits.clipped)limits=framingAngles(cameraHeight,limits,fov,required)
    const middle=(limits.min+limits.max)*.5
    const corrected=limits.min<=limits.max?Math.max(limits.min,Math.min(limits.max,down)):Math.max(-maximumDown,Math.min(maximumDown,middle))
    down+=(corrected-down)*adjustment
    required=vehicleFov(cameraHeight,down)
  }
  const appliedPitch=Math.max(0,Math.min(down,requestedPitch)-neutral)
  fov=Math.max(fov,Math.min(maximumFov,required))
  let roadExtra=steady?0:roadEdgeFov(sim,view.aspect,east,south,distance,ahead,cameraHeight,down,baseFov,opponents,contact)
  let passingExtra=passingRays.length?passingFov(view.aspect,distance,cameraHeight,down,fov):0
  let passingHold=passingExtra>0?0.12:0
  if(sameLens){
    const prior=roadExtra+(zoom.roadExtra-roadExtra)*continuity
    roadExtra=Math.max(prior-18*delta,Math.min(prior+36*delta,roadExtra))
    const previous=passingExtra+(Math.min(zoom.passingExtra,Math.max(0,zoom.fov-fov))-passingExtra)*continuity
    if(passingExtra>=previous&&passingExtra>0)passingHold=.12
    else passingHold=passing?Math.max(0,zoom.passingHold-delta)*continuity:0
    const release=passing?Math.max(0,delta-zoom.passingHold):delta
    passingExtra=Math.max(previous-12*release,Math.min(previous+28*delta,passingExtra))
  }
  passingExtra=Math.min(passingExtra,Math.max(0,100-fov))
  fov=Math.max(fov+passingExtra,Math.min(100,baseFov+roadExtra))
  if(sameLens){
    const minimum=fov+Math.max(0,zoom.fov-zoom.reverseFov-72*delta-fov)*continuity
    fov=Math.max(minimum,Math.min(maximumFov,baseFov+zoom.extra*decay,zoom.fov))
  }
  const desiredDown=down
  if(sameLens&&zoom.down>down&&(zoom.recovering||distance>zoom.distance&&zoom.distance<back*.85)){
    const retained=down+(zoom.down-2.4*delta-down)*continuity
    if(retained>down){
      const limits=vehicleAngles(cameraHeight,.96*Math.tan(fov*Math.PI/360))
      if(!limits.clipped)down=Math.max(down,Math.min(limits.max,retained))
    }
  }
  const priorReverse=sameLens?Math.min(zoom.reverseFov,Math.max(0,zoom.fov-fov))*continuity:null
  const reverseExtra=reverseFov(fov,down,cameraHeight,view.aspect,reverse,priorReverse,delta)
  if(elapsed===0){
    zoom=preview??{}
    pausedFraming.set(sim,zoom)
  }else if(!zoom||zoom===preview){
    zoom??={}
    framingZoom.set(sim,zoom)
  }
  rememberCamera(zoom,sim,back)
  zoom.finished=sim.finished
  zoom.steady=steady
  zoom.speed=sim.speed;zoom.lat=sim.lat;zoom.yawRate=sim.yawRate
  zoom.x=cameraX;zoom.z=cameraZ;zoom.y=y;zoom.yaw=yaw;zoom.height=cameraHeight
  zoom.east=east;zoom.south=south;zoom.high=high;zoom.ahead=requestedAhead;zoom.body=body
  zoom.lead=lead
  zoom.desiredLead=desiredLead
  zoom.roadPitch=roadPitch;zoom.pitchLag=pitchLag
  zoom.railLoss=requestedAhead-ahead
  zoom.revision=shape?.revision
  zoom.contact=contact
  zoom.shoulder=shoulder;zoom.roadLift=roadLift;zoom.drop=Math.max(0,height-available)
  zoom.crestRise=crestRise;zoom.crestWeight=weight
  zoom.crestClearance=Math.min(base+crestRise,available)+distance*frame.forward
  zoom.tailRise=Math.max(0,Math.min(base,available)-normalHeight)
  zoom.tailClearance=Math.min(base,available)+distance*frame.forward
  zoom.leftRise=cameraSurface.leftRise;zoom.rightRise=cameraSurface.rightRise
  zoom.grade=plane.grade;zoom.bank=plane.bank;zoom.rootHeight=plane.height
  zoom.pitch=sim.pitch;zoom.roll=sim.roll;zoom.heave=sim.heave
  if(!reuseClearance||aspectChange===0){
    zoom.originAspect=view.aspect;zoom.originNear=view.near
  }
  zoom.aspect=view.aspect;zoom.near=view.near;zoom.distance=distance
  zoom.down=down;zoom.recovering=down>desiredDown+.001
  zoom.inputFov=inputFov
  zoom.roadExtra=roadExtra
  zoom.passingExtra=passingExtra
  zoom.passingHold=passingHold
  zoom.base=baseFov;zoom.portrait=portrait;zoom.extra=fov-baseFov;zoom.fov=fov+reverseExtra
  zoom.reverseFov=reverseExtra
  zoom.reversePitch=appliedPitch
  zoom.lift=portraitLift*(1-ratio*ratio)>.001?portraitLift:0
  zoom.fitRise=cameraHeight-initialHeight>.001?cameraHeight-initialHeight:0
  zoom.fitRequest=fitRequest
  zoom.traffic=traffic;zoom.board=board;zoom.clearance=clearance
  zoom.appliedLift=initialHeight-available
  applyFraming(view,cameraX,y+cameraHeight,cameraZ,east,south,down,fov+reverseExtra)
}

const minimumRadius=.41+.15
const cornerBlend=.34
const tangentBlend=.1

function nearCorner(view){
  if(!(view?.near>0&&view.aspect>0&&Number.isFinite(view.near*view.aspect)))return 0
  const halfHeight=view.near*Math.tan(maximumFov*Math.PI/360)
  return Math.hypot(view.near,halfHeight,halfHeight*view.aspect)
}

function railEnd(limit,across,depth,back,cameraRadius,opening){
  const gap=Math.abs(across)-cameraRadius
  if(gap<=0){
    const span=Math.sqrt(cameraRadius*cameraRadius-across*across)
    if(depth+span>=0)limit=Math.min(limit,Math.max(0,depth-span))
  }else if(depth>=0&&depth<limit&&gap<cornerBlend){
    const room=gap+opening*smoothBlend(1-depth/1.5)*smoothBlend(gap/tangentBlend)
    limit=Math.min(limit,depth+back*room/cornerBlend)
  }
  return limit
}

function railLimit(limit,across,depth,nextAcross,nextDepth,back,cameraRadius,side,startsFence){
  const reach=cameraRadius+cornerBlend
  if(across>reach&&nextAcross>reach||across< -reach&&nextAcross< -reach)return limit
  const lateral=nextAcross-across,longitudinal=nextDepth-depth
  const straddles=depth*nextDepth<0
  const nearest=straddles?0:Math.min(Math.abs(depth),Math.abs(nextDepth))
  const nearCar=nearest<cameraRadius
  const close=nextDepth>=0&&nextDepth<limit&&Math.abs(nextAcross)<cameraRadius+cornerBlend
  const lengthSquared=lateral*lateral+longitudinal*longitudinal
  const opening=(nearCar||close||startsFence)&&side*lateral<0?Math.min(cornerBlend,Math.abs(lateral)/Math.sqrt(lengthSquared)):0
  if(startsFence)limit=railEnd(limit,across,depth,back,cameraRadius,opening)
  limit=railEnd(limit,nextAcross,nextDepth,back,cameraRadius,opening)
  if(nearCar){
    const atCar=straddles?across-depth*lateral/longitudinal:Math.abs(depth)<Math.abs(nextDepth)?across:nextAcross
    const room=Math.max(0,Math.abs(atCar)-cameraRadius+opening)/cornerBlend
    if(room<1)limit=Math.min(limit,back*(room+(1-room)*smoothBlend(nearest/cameraRadius)))
  }
  const tangentRadius=cameraRadius+tangentBlend
  if(nearest<tangentRadius&&Math.min(across,nextAcross)<tangentRadius&&Math.max(across,nextAcross)>-tangentRadius){
    const fraction=lengthSquared?Math.min(1,Math.max(0,-(across*lateral+depth*longitudinal)/lengthSquared)):0
    const clearance=Math.hypot(across+fraction*lateral,depth+fraction*longitudinal)-cameraRadius
    if(clearance<tangentBlend)limit=Math.min(limit,back*smoothBlend(clearance/tangentBlend))
  }
  if(Math.min(across,nextAcross)>cameraRadius||Math.max(across,nextAcross)<-cameraRadius)return limit
  if(Math.min(depth,nextDepth)>limit+cameraRadius||Math.max(depth,nextDepth)<-cameraRadius)return limit
  if(Math.abs(lateral)<1e-8)return depth*nextDepth<=0?0:limit
  const crossing=depth-across*longitudinal/lateral
  const margin=cameraRadius*Math.sqrt(lengthSquared)/Math.abs(lateral)
  const entry=Math.max(0,crossing-margin)
  if(entry>=limit||crossing+margin<0)return limit
  const projection=(entry-depth)*longitudinal-across*lateral
  return projection>=0&&projection<=lengthSquared?entry:limit
}

const orbitSamples=Array.from({length:9},(_,index)=>{
  const angle=(index+1)*.015
  return {sine:Math.sin(angle),cosine:Math.cos(angle),penalty:angle*(5+22*angle)}
})

function orbitLimit(limit,across,depth,nextAcross,nextDepth,back,radius,side,startsFence,arm){
  const gap=Math.max(Math.min(across,nextAcross),-Math.max(across,nextAcross))
  const furthest=Math.max(Math.abs(depth),Math.abs(nextDepth))
  const widest=orbitSamples[orbitSamples.length-1]
  if(gap*widest.cosine-furthest*widest.sine>radius+cornerBlend)return limit
  let tilt=Math.acos(Math.min(1,limit/arm))
  for(const {sine,cosine,penalty} of orbitSamples){
    if(tilt+penalty>=Math.PI*.5)break
    if(gap*cosine-furthest*sine>radius+cornerBlend)continue
    for(let direction=-1;direction<=1;direction+=2){
      const turn=direction*sine
      const room=railLimit(back,across*cosine+depth*turn,depth*cosine-across*turn,
        nextAcross*cosine+nextDepth*turn,nextDepth*cosine-nextAcross*turn,back,radius,side,startsFence)
      if(room<limit){
        const required=Math.acos(Math.min(1,room/arm))-penalty
        if(required>tilt){tilt=required;limit=Math.min(limit,arm*Math.cos(tilt))}
      }
    }
  }
  return limit
}

function predictedTravel(speed,acceleration,time){
  const moving=speed*(speed+acceleration*time)<0?-speed/acceleration:time
  return moving*(speed+.5*acceleration*moving)
}

function tunnelRailLimit(path,tunnel,position,east,south,back,radius,limit,advance=0,slide=0,cosine=1,sine=0){
  const first=tunnel[0]-tunnel[1]*.5+3,last=tunnel[0]+tunnel[1]*.5-3
  const station=wrap(position.progress,path.track.length)
  const reach=back+radius+6+Math.hypot(advance,slide)
  const end=Number.isFinite(position.eyeStation)?station+position.eyeStation*path.step-position.progress:station
  const from=Math.min(station-reach,end-radius-6),to=Math.max(station+reach,end+radius+6)
  const start=first+6*Math.max(0,Math.ceil((from-first)/6))
  const eyeX=position.x+advance*east-slide*south,eyeZ=position.z+advance*south+slide*east
  const aimX=east*cosine-south*sine,aimZ=south*cosine+east*sine
  for(let center=start;center<=Math.min(last,to);center+=6){
    const wall=tunnelFrame(path,center)+4.6
    const forward=entrance.z*aimX+entrance.w*aimZ
    const across=entrance.w*aimX-entrance.z*aimZ
    const dx=entrance.x-eyeX,dz=entrance.y-eyeZ
    const lateral=dz*aimX-dx*aimZ,depth=-dx*aimX-dz*aimZ
    for(let side=-1;side<=1;side+=2){
      const offset=side*(wall-.72-.065)
      const span=6.49*.5
      const edge=lateral+offset*forward,range=depth+offset*across
      limit=railLimit(limit,edge-span*across,range+span*forward,edge+span*across,range-span*forward,back,radius,side,true)
      if(position.orbitArm)limit=orbitLimit(limit,edge-span*across,range+span*forward,edge+span*across,range-span*forward,back,radius,side,true,position.orbitArm)
    }
  }
  return limit
}

function travelAcceleration(speed,acceleration,time,moving,longitudinal=true){
  if(!time||moving===time&&(!longitudinal||speed*(speed+acceleration*time)>=0))return acceleration
  const travel=longitudinal?predictedTravel(speed,acceleration,moving):moving*(speed+.5*acceleration*moving)
  return 2*(travel/time-speed)/time
}

function railSearchEnd(path,position,row,side,direction,tunnel,radius,extraRows){
  const reachSquared=(radius+path.step)**2
  for(let count=0;count<extraRows;count++){
    const point=path.get(row)
    const offset=barrierOffset(path,point,row,side,tunnel,position)
    const east=point.x-position.x+point.rx*offset,south=point.z-position.z+point.rz*offset
    if(east*east+south*south>reachSquared)break
    row+=direction
  }
  return row
}

export function chaseLimit(path,index,position,east,south,back,view){
  const id=path.track?.id,oval=speedwayWall(id),corner=nearCorner(view)
  const fenceRadius=Math.max(minimumRadius,corner+(oval ? .47 : .51))
  const wallRadius=Math.max(minimumRadius,corner+(oval ? .081 : .115))
  const splitFence=(id==='JP'||id==='US5')&&wallRadius<fenceRadius
  const reach=Math.ceil((back+fenceRadius)/path.step)+5
  const end=Number.isFinite(position.eyeStation)?index+(position.eyeStation-position.progress/path.step):index
  const padding=Math.ceil(fenceRadius/path.step)+5
  const first=Math.min(index-reach,Math.floor(end)-padding),last=Math.max(index+reach,Math.ceil(end)+padding)
  const tunnel=path.track?.id==='MC'&&(coveredSection(path.track,index*path.step)??position.eyeSection)
  const speed=position.speed??0,lateral=position.lat??0
  const motion=Math.hypot(speed,lateral)
  let weight=0,advance=0,slide=0,sine=0,cosine=1
  let arcWeight=0,arcSine=0,arcCosine=1,arcAdvance=0,arcSlide=0
  if(!position.finished&&Number.isFinite(position.yaw)){
    const time=motion>0?Math.min(.075,2/motion):.075
    const yaw=Math.atan2(east,-south)
    const angle=position.yaw-yaw
    const forward=Math.cos(angle),right=Math.sin(angle)
    const accel=position.accel??0,cornering=position.lateral??0
    const moving=motionWindow(position,time)
    const travel=predictedTravel(speed,accel,moving)
    const drift=(lateral+.5*cornering*moving)*moving
    advance=travel*forward-drift*right
    slide=travel*right+drift*forward
    const offset=headingOffset(position,speed,lateral)
    const gap=yawGap(yaw,position,undefined,offset)
    const rate=predictedYawRate(position,time,moving,offset)
    const velocity=headingVelocity(position,yaw)
    const turn=yawStep(gap,time,rate,velocity)
    sine=Math.sin(turn);cosine=Math.cos(turn)
    const midTime=Math.min(moving,time*.5)
    const midRate=predictedYawRate(position,time*.5,midTime,offset)
    const middle=yawStep(gap,time*.5,midRate,velocity)
    const midTravel=predictedTravel(speed,accel,midTime)
    const midDrift=(lateral+.5*cornering*midTime)*midTime
    arcAdvance=midTravel*forward-midDrift*right
    arcSlide=midTravel*right+midDrift*forward
    arcSine=Math.sin(middle);arcCosine=Math.cos(middle)
    const sweep=2*back*Math.max(Math.abs(Math.sin(turn*.5)),Math.abs(Math.sin(middle*.5)))
    const lateralTravel=Math.max(Math.abs(slide),Math.abs(slide-back*sine))
    weight=Math.max(reverseBlend(speed),smoothBlend((motion-8)/14),smoothBlend((Math.max(sweep,lateralTravel)-.15)/.45))
    const sideMiss=arcSlide-slide*.5-back*(arcSine-sine*.5)
    const depthMiss=advance*.5-arcAdvance+back*(arcCosine-(1+cosine)*.5)
    arcWeight=Math.max(smoothBlend((Math.hypot(sideMiss,depthMiss)-.01)/.04),smoothBlend(lateralTravel/wallRadius-1))
  }
  const sweepReach=back+fenceRadius+cornerBlend+Math.max(Math.hypot(advance,slide),Math.hypot(arcAdvance,arcSlide))
  const tunnelEntry=tunnel&&advance>0?tunnel[0]-tunnel[1]*.5:undefined
  const approach=tunnelEntry===undefined?0:Math.min(12,Math.max(2,advance*6))
  const approaching=approach?smoothBlend(advance/.6):0
  let limit=back,predicted=back,arcLimit=back
  for(let side=-1;side<=1;side+=2){
    let cameraRadius=oval&&side<0?wallRadius:fenceRadius
    let previousAcross,previousDepth,priorLateral,priorDepth,arcAcross,arcDepth
    const start=railSearchEnd(path,position,first,side,-1,tunnel,sweepReach,reach)
    const stop=railSearchEnd(path,position,last,side,1,tunnel,sweepReach,reach)
    for(let row=start;row<=stop;row++){
      const point=path.get(row)
      const previousRadius=cameraRadius
      if(splitFence)cameraRadius=hasCatchFence(id,(row-.5)*path.step,side)?fenceRadius:wallRadius
      const startsFence=cameraRadius>previousRadius
      const offset=barrierOffset(path,point,row,side,tunnel,position)
      const wallEast=point.x-position.x+point.rx*offset
      const wallSouth=point.z-position.z+point.rz*offset
      const across=wallSouth*east-wallEast*south
      const depth=-wallEast*east-wallSouth*south
      limit=railLimit(limit,previousAcross??across,previousDepth??depth,across,depth,back,cameraRadius,side,startsFence)
      if(position.orbitArm)limit=orbitLimit(limit,previousAcross??across,previousDepth??depth,across,depth,back,cameraRadius,side,startsFence,position.orbitArm)
      if(approach&&depth<0&&Math.abs(across)<cameraRadius+cornerBlend&&Math.abs(wrap(row*path.step,path.track.length)-tunnelEntry)<path.step*1.5){
        const entry=smoothBlend((-depth-cameraRadius-path.step)/approach)
        const lateral=smoothBlend((Math.abs(across)-cameraRadius)/cornerBlend)
        limit=Math.min(limit,back*(1-approaching*(1-Math.max(entry,lateral))))
      }
      if(weight>0){
        const futureAcross=(across-slide)*cosine+(depth+advance)*sine
        const futureDepth=(depth+advance)*cosine-(across-slide)*sine
        predicted=railLimit(predicted,priorLateral??futureAcross,priorDepth??futureDepth,futureAcross,futureDepth,back,cameraRadius,side,startsFence)
        priorLateral=futureAcross;priorDepth=futureDepth
        if(arcWeight){
          const middleAcross=(across-arcSlide)*arcCosine+(depth+arcAdvance)*arcSine
          const middleDepth=(depth+arcAdvance)*arcCosine-(across-arcSlide)*arcSine
          arcLimit=railLimit(arcLimit,arcAcross??middleAcross,arcDepth??middleDepth,middleAcross,middleDepth,back,cameraRadius,side,startsFence)
          arcAcross=middleAcross;arcDepth=middleDepth
        }
      }
      previousAcross=across;previousDepth=depth
    }
  }
  if(tunnel&&Number.isFinite(position.progress)){
    limit=tunnelRailLimit(path,tunnel,position,east,south,back,fenceRadius,limit)
    if(weight>0)predicted=tunnelRailLimit(path,tunnel,position,east,south,back,fenceRadius,predicted,advance,slide,cosine,sine)
    if(weight>0&&arcWeight>0)arcLimit=tunnelRailLimit(path,tunnel,position,east,south,back,fenceRadius,arcLimit,arcAdvance,arcSlide,arcCosine,arcSine)
  }
  const obstruction=Math.max(0,limit-predicted,arcWeight*(limit-arcLimit))
  return limit-weight*Math.min(.45,obstruction*.5)
}

function photoTrafficSlope(sim,center,east,south,reach,obstacles,slope){
  const offsetX=center.x-sim.x,offsetZ=center.z-sim.z
  const margin=cameraSurface.corner+.04
  let highest=slope
  for(let index=0;index<obstacles;index++){
    const obstacle=trafficObstacles[index]
    const {sine,cosine,width,length}=obstacle
    let entry=0,exit=reach,overlap=obstacle.level
    for(let axis=0;axis<2;axis++){
      const origin=axis?obstacle.forward+offsetX*sine-offsetZ*cosine:obstacle.right+offsetX*cosine+offsetZ*sine
      const direction=axis?east*sine-south*cosine:east*cosine+south*sine
      const half=(axis?length:width)+margin*2
      const nearest=Math.abs(direction)<1e-8?0:Math.max(0,Math.min(reach,-origin/direction))
      overlap=Math.min(overlap,smoothBlend((half-Math.abs(origin+nearest*direction))/margin))
      if(!overlap)break
      if(Math.abs(direction)<1e-8)continue
      const start=(-half-origin)/direction,end=(half-origin)/direction
      entry=Math.max(entry,Math.min(start,end))
      exit=Math.min(exit,Math.max(start,end))
    }
    if(!overlap||exit<=entry)continue
    const rise=sim.y+obstacle.center+obstacle.height+margin-center.y
    const required=rise/Math.max(.04,rise>0?entry:exit)
    if(required>slope)highest=Math.max(highest,slope+(required-slope)*overlap*smoothBlend((exit-entry)/margin))
  }
  return highest
}

function photoSlope(sim,center,eye,contact,obstacles){
  const {path}=sim
  if(!sim.road||!path?.track||!path.step||!Number.isFinite(sim.progress))return -Infinity
  const east=eye.x-center.x,south=eye.z-center.z
  const reach=Math.hypot(east,south)
  if(reach<.5)return -Infinity
  const wall=path.track.width+5.52
  const steps=Math.min(192,Math.ceil(reach/.35))
  let slope=-Infinity,station=projectedStation(sim,center.x,center.z)
  for(let index=1;index<=steps;index++){
    const fraction=index/steps
    const x=center.x+east*fraction,z=center.z+south*fraction
    station=refineStation(path,x,z,station)
    const baseline=projectedHeight(path,x,z,station,wall)
    const height=contactHeight(contact,station,x,z,baseline,true)
    if(Number.isFinite(height))slope=Math.max(slope,(height+.09-center.y)/(fraction*reach))
  }
  return obstacles&&Number.isFinite(slope)?photoTrafficSlope(sim,center,east/reach,south/reach,reach,obstacles,slope):slope
}

function photoStation(sim,eye){
  const {path}=sim
  if(!sim.road||!path?.track||!path.step||!Number.isFinite(sim.progress))return
  const dx=eye.x-sim.x,dz=eye.z-sim.z
  const steps=Math.max(1,Math.min(192,Math.ceil(Math.hypot(dx,dz)*2/path.step)))
  let station=sim.progress/path.step
  for(let index=1;index<=steps;index++){
    const fraction=index/steps
    station=refineStation(path,sim.x+dx*fraction,sim.z+dz*fraction,station)
  }
  return refineStation(path,eye.x,eye.z,station)
}

function photoSection(sim,eye,station){
  if(Math.hypot(eye.x-sim.x,eye.z-sim.z)<25)return
  station??=photoStation(sim,eye)
  if(Number.isFinite(station))return coveredSection(sim.path.track,station*sim.path.step)
}

function photoHeight(sim,center,eye,contact,requested,body,station=photoStation(sim,eye)){
  let lower=nearGround(sim,eye.x,eye.z,cameraSurface,contact,station)
  const margin=Math.max(.15,cameraSurface.corner+.04)
  if(body){
    const span=Math.hypot(eye.x-center.x,eye.z-center.z)
    const overlap=smoothBlend((body.front+margin+.35-span)/.35)
    if(overlap>0){
      const floor=Math.max(lower,Math.min(requested-sim.y,body.top+margin))
      requested=Math.max(requested,sim.y+floor+overlap*Math.max(0,body.top+margin-floor))
      if(overlap===1)lower=Math.max(lower,body.top+margin)
    }
  }
  const upper=cameraClearance(sim,eye.x,eye.z,Math.max(lower,requested-sim.y),margin,photoSection(sim,eye,station),center,station)
  eye.y=sim.y+Math.max(lower,upper)
  return upper>=lower
}

function photoOrbit(sim,center,eye,root,arm){
  if(!root?.quaternion||!Number.isFinite(sim.yaw)||!(arm>0))return
  const elevated=smoothBlend(((eye.y-center.y)/arm-.4)/.2)
  if(!elevated)return
  const local=profilePoint.subVectors(eye,center)
  localMatrix.makeRotationFromQuaternion(root.quaternion).transpose()
  local.applyMatrix4(localMatrix)
  const span=Math.hypot(local.x,local.z)
  if(!(span>1e-6&&local.y>0))return
  const sine=Math.sin(sim.yaw),cosine=Math.cos(sim.yaw)
  const east=local.x*cosine-local.z*sine,south=local.x*sine+local.z*cosine
  const shiftX=eye.x-center.x-east,shiftZ=eye.z-center.z-south
  const blend=elevated*smoothBlend((Math.hypot(shiftX,shiftZ)/span-.25)/1.75)
  if(!blend)return
  const dx=east+shiftX*(1-blend),dz=south+shiftZ*(1-blend)
  eye.set(center.x+dx,center.y+Math.sqrt(Math.max(0,arm*arm-dx*dx-dz*dz)),center.z+dz)
}

function photoProjection(sim,view,center,rig,east,south){
  const sine=Math.sin(sim.yaw),cosine=Math.cos(sim.yaw)
  const facing=east*sine-south*cosine,turning=-south*sine-east*cosine
  const shiftX=sim.x-center.x,shiftZ=sim.z-center.z
  const plane=fitCarPlane(sim,rig.body,null,facing,turning)
  const shape=vehicleBounds(rig.body)
  const profile=shape&&shape.fixed.max.z>shape.fixed.min.z?rivalProfile(shape,rig.body,sim.car):null
  projectVehicle(sim,plane,view.aspect,facing,turning,shiftX*east+shiftZ*south,shape,shiftZ*east-shiftX*south,profile?.length>1?profile:undefined)
  let front=0,top=-Infinity
  for(let index=0;index<projectionLength;index+=3){
    front=Math.max(front,-vehicleProjection[index])
    top=Math.max(top,vehicleProjection[index+1])
  }
  return {front,top}
}

function photoFit(sim,view,center,distance,reach,zoom){
  const horizontal=reach/distance,vertical=(view.position.y-center.y)/distance
  const tangent=Math.tan(view.fov*Math.PI/360)
  const framing=zoom/.96
  let arm=0,required=0
  for(let index=0;index<projectionLength;index+=3){
    const forward=vehicleProjection[index],below=center.y-sim.y-vehicleProjection[index+1]
    const depth=forward*horizontal+below*vertical
    const extent=Math.max(Math.abs(forward*vertical-below*horizontal),vehicleProjection[index+2])*framing
    arm=Math.max(arm,Math.max(view.near+.04,extent/tangent)-depth)
    required=Math.max(required,extent/Math.max(.01,distance+depth))
  }
  return {arm,required}
}

export function photoClearance(sim,view,center,contact,opponents,rig,zoom=1){
  const eye=view.position
  let arm=eye.distanceTo(center)
  photoOrbit(sim,center,eye,rig?.root,arm)
  const east=eye.x-center.x,south=eye.z-center.z
  const reach=Math.hypot(east,south)
  const initialArm=arm
  const framing=rig?.body?.parent?.rotation?.order==='YXZ'&&view.aspect>0&&view.near>0&&reach>1e-6
  let body
  if(framing){
    body=photoProjection(sim,view,center,rig,-east/reach,-south/reach)
    arm=Math.max(arm,photoFit(sim,view,center,arm,reach,zoom).arm)
  }
  const focusArm=arm
  arm=Math.min(photoReach,arm)
  const scale=initialArm>0?arm/initialArm:1
  if(scale!==1)eye.set(center.x+east*scale,center.y+(eye.y-center.y)*scale,center.z+south*scale)
  const extent=reach*scale
  const initialX=eye.x,initialZ=eye.z
  const eyeStation=photoStation(sim,eye)
  const origin={x:center.x,z:center.z,progress:sim.progress,settings:sim.settings,eyeStation,eyeSection:photoSection(sim,eye,eyeStation)}
  if(framing)origin.orbitArm=arm
  const room=extent<1e-6?extent:Math.max(1e-6,chaseLimit(sim.path,sim.index,origin,-east/reach,-south/reach,extent,view))
  if(room<extent){
    const rise=eye.y-center.y
    const overhead=Math.sqrt(Math.max(0,arm*arm-room*room))
    eye.x=center.x+east*room/reach
    eye.z=center.z+south*room/reach
    eye.y=center.y+overhead+2*Math.min(0,rise)*room/extent
  }
  cameraSurface.corner=nearCorner(view)
  trafficFrame++
  const obstacles=vehicleObstacles(sim,opponents,contact,room+cameraSurface.corner)
  let slope=photoSlope(sim,center,eye,contact,obstacles)
  let reachLimit=room
  for(let pass=0;pass<5&&Number.isFinite(slope)&&eye.y<center.y+reachLimit*slope;pass++){
    const span=Math.min(reachLimit,arm/Math.hypot(1,slope))
    eye.set(center.x+east*span/reach,center.y+span*slope,center.z+south*span/reach)
    if(reachLimit-span<.001)break
    reachLimit=span
    slope=photoSlope(sim,center,eye,contact,obstacles)
  }
  cameraSurface.ground=-Infinity
  cameraSurface.minimum=-Infinity
  const span=Math.hypot(eye.x-center.x,eye.z-center.z)
  const requested=Number.isFinite(slope)?Math.max(eye.y,center.y+span*slope):eye.y
  const station=eye.x===initialX&&eye.z===initialZ?eyeStation:undefined
  const clear=photoHeight(sim,center,eye,contact,requested,body,station)
  if(span>.5&&(!clear||eye.y+.001<center.y+span*slope)){
    let lower=0,upper=span
    const trial=new Vector3()
    for(let step=0;step<10&&upper-lower>.02;step++){
      const probe=(lower+upper)*.5
      trial.set(center.x+east*probe/reach,requested,center.z+south*probe/reach)
      const floor=center.y+probe*photoSlope(sim,center,trial,contact,obstacles)
      if(photoHeight(sim,center,trial,contact,Math.max(floor,requested),body)&&trial.y+.001>=floor){
        lower=probe
        eye.set(trial.x,trial.y,trial.z)
      }else upper=probe
    }
  }
  const distance=eye.distanceTo(center)
  if(focusArm>0&&(framing||Math.abs(distance-focusArm)>.001)){
    let tangent=Math.tan(view.fov*Math.PI/360)*focusArm/Math.max(.1,distance)
    if(framing&&distance>.01){
      const span=Math.hypot(eye.x-center.x,eye.z-center.z)
      tangent=Math.max(tangent,photoFit(sim,view,center,distance,span,zoom).required)
    }
    view.fov=Math.min(maximumFov,2*Math.atan(tangent)*180/Math.PI)
  }
}

function resizedDistance(state,limit,sim,view,back){
  if(state.distance>=limit||nearCorner(view)>=nearCorner(state)||!sim.path?.get)return Math.min(state.distance,limit)
  const oldLimit=chaseLimit(sim.path,sim.index,sim,state.east,state.south,back,state)
  return Math.min(limit,state.distance+Math.max(0,limit-oldLimit))
}

export function chaseDistance(previous,limit,elapsed,sim,view,back){
  if(sim&&view){
    const active=framingZoom.get(sim)
    const preview=pausedFraming.get(sim)
    const previewValid=cameraHistory(preview,sim,back)
    const previewChanged=previewValid&&viewportChange(preview,view)!==0
    if(previewValid&&!previewChanged&&pausedPose(sim,preview))return Math.min(preview.distance,limit)
    if(cameraHistory(active,sim,back)&&(sim.finished||previewChanged||viewportChange(active,view)!==0)&&pausedPose(sim,active)){
      return resizedDistance(active,limit,sim,view,back)
    }
    if(previewValid){
      previous=preview.distance
      elapsed=cameraInterval(sim,preview,elapsed)
      if(pausedPose(sim,preview))return resizedDistance(preview,limit,sim,view,back)
    }
    else{
      if(!cameraHistory(active,sim,back)){
        const heading=headingHistory.get(sim)
        const source=heading?.switchedFrom
        if(source&&cameraHistory(heading,sim,'heading'))previous=source.distance*Math.max(1,back/source.back)
        else if(active||heading?.afterReset&&cameraHistory(heading,sim,'heading'))return limit
      }else elapsed=cameraInterval(sim,active,elapsed)
    }
  }
  if(previous>=limit||!Number.isFinite(previous))return limit
  if(elapsed===0)return previous
  const speed=9,decay=5
  const gap=limit-previous
  const cruise=Math.max(0,(gap-speed/decay)/speed)
  if(elapsed<=cruise)return previous+speed*elapsed
  return limit-Math.min(gap,speed/decay)*Math.exp(-decay*(elapsed-cruise))
}
