import {clamp,wrap} from './catalog.js'
import {montereyCrossings} from './monterey-crossings.js'

const decks={
  IT:[[1611,4],[3027,15,.19],[4389,4]],BE:[[1387,4]],GB:[[1430,4]],AT:[[1262,4]],
  US:[[3227,4]],BH:[[1152,4]],BR:[[867,4]],DE2:[[18210,4]],JP:[[2610,24,-.610865]],
  FR:[[759,6]],CA:[[1740,14.9,0]],AE:[[4340,13.4,0]],MC:[[1695,240]],
  US9:[[27.9,3.92,0,19.8,15.6],...montereyCrossings.map(([station,left,right,turn,width])=>[station,width,turn,left,right])]
}

const siteSpans=new WeakMap()
const waterClouds=new WeakMap()
const windowShapes=new WeakMap()
const tyreWater=new WeakMap()
const kerbPeaks=new WeakMap()

export const rainfallWind={east:2.215,south:0.7}

export const unpaved=wheel=>wheel.road==='runoff'?wheel.gravelShare||0:wheel.looseShare||(wheel.road==='grass'?1:0)
export const kerbContact=wheel=>wheel.curbShare||(wheel.road==='curb'?1:0)
export const paverContact=wheel=>wheel.paverShare||(wheel.road==='paver'?1:0)
export const abrasiveContact=wheel=>.42*(wheel.runoffShare||0)+.58*(wheel.redZoneShare||0)

export function gravelContact(path,road,station,side,wheel,sine,cosine){
  if((path.track.id==='US9'||path.track.id==='US5')&&wheel.gravelShare!=null)return wheel.gravelShare>0
  const across=side+wheel.arm*sine+wheel.offset*cosine
  if(path.track.id==='DE2'){
    const along=wheel.arm*cosine-wheel.offset*sine
    const mark=path.get(Math.floor((station+along)/path.step)).gravelSide
    return !!mark&&mark===Math.sign(across)
  }
  return Math.abs(road.curve)>.004&&Math.sign(road.curve)!==Math.sign(across)
}

export function sampleKerb(wheel,clock){
  if(!(wheel.curbPeak>0))return
  let state=kerbPeaks.get(wheel)
  if(!state){state={};kerbPeaks.set(wheel,state)}
  state.clock=clock;state.peak=wheel.curbPeak
}

export function kerbPeak(wheel,clock){
  const state=kerbPeaks.get(wheel)
  return state&&state.clock===clock?state.peak:wheel.curbPeak||0
}

export function wheelspin(wheel){
  if(wheel.load<=0||!(wheel.tyreHeat>0))return 0
  const excess=Math.abs(wheel.rimSpeed||0)-Math.abs(wheel.hubSpeed||0)
  return clamp((excess-1.4)/10)*Math.sqrt(clamp(wheel.tyreHeat/(wheel.staticLoad*3.8)))
}

export function waterFlux(wheel,speed,contact){
  return wheel.water*(wheel.treadWidth??.27)*Math.abs(speed)*Math.min(1,contact)
}

export function brakeSteam(wheel,clock){
  if(!(wheel.load>0&&wheel.brakeTemp>195))return 0
  const state=tyreWater.get(wheel)
  const residue=state&&state.clock===clock?state.disc:0
  return clamp((wheel.brakeTemp-195)/380)*Math.max(residue,clamp((wheel.water-.45)/1.21))
}

export function releaseWater(wheel,clock,speed,wear,connected){
  const depth=wheel.water
  let state=tyreWater.get(wheel)
  if(!state){state={retained:0,disc:0};tyreWater.set(wheel,state)}
  const elapsed=clock-state.clock
  const tread=1-.68*(wear===false?0:wheel.wear||0)
  if(!connected||elapsed<0||elapsed>.18||!wheel.load){state.retained=0;state.disc=0}
  else if(elapsed>0){
    const travel=Math.max(Math.abs(wheel.rimSpeed||0),speed*.42)*elapsed
    const turns=travel/(2*Math.PI*wheel.radius)
    state.retained*=Math.exp(-turns/(1.13*tread)-elapsed*2.4)
    const heat=clamp(((wheel.brakeTemp||0)-195)/380)
    state.disc*=Math.exp(-elapsed*(5+heat*6)-turns*.4)
  }
  if(wheel.load){
    state.retained=Math.max(state.retained,Math.min(.54*tread,depth))
    state.disc=Math.max(state.disc,clamp((depth-.45)/1.21))
  }
  state.clock=clock
  return Math.max(depth,state.retained)
}

export function retainedWater(wheel,clock){
  const state=tyreWater.get(wheel)
  return state&&state.clock===clock?Math.max(wheel.water,state.retained):wheel.water
}

export function displacedWater(wheel,contact=Math.sqrt(clamp(wheel.load/wheel.staticLoad,0,1.6)),clock){
  const depth=retainedWater(wheel,clock)
  return contact*Math.sqrt(clamp(depth/2.5)*clamp((wheel.treadWidth??.27)/.27,.65,1.54))*(1+wheel.hydro)
}

export function damagedFlow(sim,rival){
  const body=rival||sim,damage=body.damage,speed=Math.abs(body.speed)
  if(sim.settings?.damage===false||!damage?.total||speed<=8)return 0
  const drag=body.airDamageDrag||0
  return clamp((speed-8)/16)*Math.sqrt(clamp(drag/(drag+244)))
}

export function wakeSpread(sim,rival,flow,side){
  if(!flow)return 0
  const {damage}=rival||sim
  return flow*(0.58*damage.rear+0.32*(side>0?damage.right:damage.left)+0.1*damage.front)
}

function mistOverlap(across,rise,span,axisX,axisY,stretch){
  const shift=(across*axisX+rise*axisY)*stretch
  return clamp(1-((across-shift*axisX)/span)**2)*clamp(1-((rise-shift*axisY)/span)**2)
}

function washFallback(left,right){
  return {left,right,leftLow:left,rightLow:right,leftHigh:left,rightHigh:right}
}

function estimatedScreen(car){
  let screen=windowShapes.get(car)
  if(screen)return screen
  const points=[],reach=car.base*.28,width=car.width*.31
  for(const level of [.61,.5,.83])for(const side of [-1,1]){
    const center={x:side*(level>.7?car.width*.26:width),y:level*car.height,z:-reach}
    points.push({center,normal:{x:0,y:.47,z:-1}})
  }
  screen={points,left:-width,right:width,low:car.height*.5,high:car.height*.83,near:reach,far:reach}
  windowShapes.set(car,screen)
  return screen
}

export function sampleSpray(sim,geometry,volume,time,entrance,exit,screen){
  let cloud=waterClouds.get(sim)
  if(!cloud){cloud={};waterClouds.set(sim,cloud)}
  cloud.clock=sim.clock
  const {car}=sim,{origin,speed,timing}=geometry.attributes
  screen??=estimatedScreen(car)
  const densityAt=screen.density??=new Float64Array(6)
  densityAt.fill(0)
  const east=Math.sin(sim.yaw),west=Math.cos(sim.yaw)
  const forwardCos=east*sim.road.rz+west*sim.road.rx,forwardSin=east*sim.road.rx-west*sim.road.rz
  const slope=sim.road.grade*forwardCos-sim.road.bank*forwardSin
  const crossSlope=-sim.road.grade*forwardSin-sim.road.bank*forwardCos
  const windAlong=rainfallWind.east*east-rainfallWind.south*west
  const windAcross=rainfallWind.east*west+rainfallWind.south*east
  const pitchSin=Math.sin(sim.pitch||0),pitchCos=Math.cos(sim.pitch||0)
  const rollSin=Math.sin(sim.roll||0),rollCos=Math.cos(sim.roll||0)
  const chassisHeight=sim.y+(sim.heave||0)
  for(let index=0;index<geometry.instanceCount;index++){
    if(!volume[index])continue
    const age=time-timing.getX(index),life=age/timing.getY(index)
    if(life<=0||life>=1)continue
    const travel=age*(1-0.41*life)
    const eastward=origin.getX(index)+speed.getX(index)*travel
    const southward=origin.getZ(index)+speed.getZ(index)*travel
    let wind=age*life*.67
    if(entrance.z||entrance.w){
      const into=(eastward-entrance.x)*entrance.z+(southward-entrance.y)*entrance.w
      const out=(eastward-exit.x)*exit.z+(southward-exit.y)*exit.w
      const exposed=clamp((Math.max(-into,out)+4)/8)
      wind*=.16+.84*exposed*exposed*(3-2*exposed)
    }
    const deltaX=eastward-sim.x+rainfallWind.east*wind
    const deltaZ=southward-sim.z+rainfallWind.south*wind
    const forward=deltaX*east-deltaZ*west,side=deltaX*west+deltaZ*east
    const lift=origin.getY(index)+speed.getY(index)*travel-chassisHeight-forward*slope-side*crossSlope
    const ahead=forward*pitchCos+lift*pitchSin
    if(ahead<screen.near-1.8||ahead>screen.far+4.8)continue
    const vertical=lift*pitchCos-forward*pitchSin
    const across=side*rollCos+vertical*rollSin
    const rise=vertical*rollCos-side*rollSin
    const radius=timing.getZ(index)*(0.26+1.37*Math.sqrt(life)),spread=radius+0.64
    const limit=spread+radius*.71*(1-life)
    if(across>screen.right+limit||across<screen.left-limit||rise>=limit+screen.high||rise<=screen.low-limit)continue
    const drag=1-.82*life,drift=2*wind/age
    const along=(speed.getX(index)*east-speed.getZ(index)*west)*drag+windAlong*drift
    const sideways=(speed.getX(index)*west+speed.getZ(index)*east)*drag+windAcross*drift
    const up=speed.getY(index)*drag-along*slope-sideways*crossSlope
    const verticalRate=up*pitchCos-along*pitchSin
    const horizontal=sideways*rollCos+verticalRate*rollSin,verticalSpeed=verticalRate*rollCos-sideways*rollSin
    const rate=Math.sqrt(horizontal*horizontal+verticalSpeed*verticalSpeed)
    const elongation=Math.min(.71,rate*.13)*(1-life),added=radius*elongation
    const stretch=added/(spread+added),inverse=1/Math.max(.001,rate)
    const closing=sim.speed-along*pitchCos-up*pitchSin,turning=sim.yawRate||0
    const density=volume[index]*clamp(life/0.11)*(1-life)**2/Math.sqrt(1+elongation)
    const axisX=horizontal*inverse,axisY=verticalSpeed*inverse
    for(let slot=0;slot<6;slot++){
      const {center,normal}=screen.points[slot]
      const distance=ahead+center.z
      const arrival=clamp(1-(distance/(distance<0?1.8:4.8))**2)
      if(!arrival)continue
      const lateral=sim.lat-horizontal-turning*center.z
      const incoming=-(closing-turning*center.x)*normal.z-verticalSpeed*normal.y+lateral*normal.x
      const pressure=density*arrival*(.31+.94*clamp(incoming/59))
      densityAt[slot]+=pressure*mistOverlap(across-center.x,rise-center.y,spread,axisX,axisY,stretch)
    }
  }
  cloud.left=1-Math.exp(-densityAt[0]);cloud.right=1-Math.exp(-densityAt[1])
  cloud.leftLow=1-Math.exp(-densityAt[2]);cloud.rightLow=1-Math.exp(-densityAt[3])
  cloud.leftHigh=1-Math.exp(-densityAt[4]);cloud.rightHigh=1-Math.exp(-densityAt[5])
}

export function sampledWash(sim){
  if(!sim.settings?.wet||!sim.rivals?.length)return null
  const cloud=waterClouds.get(sim)
  return cloud&&cloud.clock===sim.clock?cloud:null
}

export function sprayWash(sim){
  let left=0,right=0
  if(!sim.settings?.wet||!sim.rivals?.length)return washFallback(0,0)
  const sampled=sampledWash(sim)
  if(sampled)return sampled
  const {car,path,progress}=sim,{length}=path.track
  const east=Math.sin(sim.yaw),west=Math.cos(sim.yaw)
  const crosswind=(rainfallWind.east*west+rainfallWind.south*east)*(1-.84*shelter(path.track,progress))
  for(const rival of sim.rivals){
    if(rival.speed<=15||wrap(rival.distance-progress,length)>51)continue
    const road=rival.road
    const deltaX=road.x+road.rx*rival.side-sim.x,deltaZ=road.z+road.rz*rival.side-sim.z
    const ahead=deltaX*east-deltaZ*west
    if(ahead<=car.length*0.64||ahead>=46)continue
    const lateral=deltaX*west+deltaZ*east
    const heading=road.yaw+rival.heading-sim.yaw
    const flow=damagedFlow(sim,rival)
    const port=wakeSpread(sim,rival,flow,-1),starboard=wakeSpread(sim,rival,flow,1)
    const center=lateral-ahead*Math.sin(heading)*0.4+crosswind*0.55*clamp(ahead/rival.speed,0,0.9)+ahead*0.026*(starboard-port)
    const spread=car.width*0.52+ahead*(0.078+0.026*(port+starboard))
    const offset=car.width*0.36
    if(Math.abs(center)>spread+offset)continue
    let water=0
    for(const wheel of rival.wheels)if(wheel.load>0&&(path.track.city||unpaved(wheel)<1))water+=displacedWater(wheel,undefined,sim.clock)*(wheel.front?0.16:0.34)
    const veil=clamp(water)*clamp((rival.speed-15)/32)*clamp(1-(ahead/46)**1.4)*clamp(Math.cos(heading))*(car.width*0.52+ahead*0.078)/spread
    left=Math.max(left,veil*clamp(1-((center+offset)/spread)**2))
    right=Math.max(right,veil*clamp(1-((center-offset)/spread)**2))
  }
  return washFallback(left,right)
}

function spansFor(track){
  const cached=siteSpans.get(track)
  if(cached)return cached
  const step=track.length/Math.round(track.length/3)
  const align=(center,depth,turn=0)=>[wrap(Math.round(center/step)*step,track.length),depth,turn]
  let spans=decks[track.id]||[]
  if(track.id==='CN'){
    const bay=Math.max(1,Math.round(12/step))*step
    spans=[-9.5,10.5].map(position=>[wrap(position*bay,track.length),23.91,0])
  }else if(track.id==='IT2')spans=[align(track.landmarks[1].entry-193,4)]
  else if(track.id==='SG')spans=[align(track.landmarks[0].entry-68,34.63,-.159)]
  else if(track.id==='US2')spans=[align(track.landmarks[11].distance,41.2,.23)]
  else if(track.id==='US5')spans=[align(track.glenBridge,3.6),align(track.landmarks[0].exit+49,7.35)]
  else if(track.id!=='MC'&&track.id!=='US9')spans=spans.map(span=>align(...span))
  siteSpans.set(track,spans)
  return spans
}

export function coveredSection(track,progress){
  const spans=spansFor(track)
  if(!spans.length)return null
  const station=wrap(progress,track.length)
  for(const span of spans){
    const delta=Math.abs(station-span[0])
    if(Math.min(delta,track.length-delta)<=span[1]*0.5+50)return span
  }
  return null
}

function portal(path,target,station){
  const phase=station/path.step,index=Math.floor(phase),part=phase-index
  const point=path.get(index),next=path.get(index+1)
  target.set(point.x+(next.x-point.x)*part,point.z+(next.z-point.z)*part,
    point.rz+(next.rz-point.rz)*part,-point.rx-(next.rx-point.rx)*part)
}

export function deckPlanes(path,span,entrance,exit){
  const [station,depth,turn]=span,half=depth*.5
  if(path.track.id==='US9'){
    const start=path.get(0),offset=(span[4]-span[3])*.5
    const phase=station/path.step,index=Math.floor(phase),part=phase-index
    const first=path.get(index),next=path.get(index+1)
    const interpolate=key=>first[key]+(next[key]-first[key])*part
    const paddock=span===decks.US9[0]
    const direction=paddock?start.yaw:Math.atan2(interpolate('rz'),interpolate('rx'))-turn
    const east=Math.sin(direction),south=-Math.cos(direction)
    const centerX=(paddock?start.x+start.rz*station:interpolate('x'))-south*offset
    const centerZ=(paddock?start.z-start.rx*station:interpolate('z'))+east*offset
    entrance.set(centerX-east*half,centerZ-south*half,east,south)
    exit.set(centerX+east*half,centerZ+south*half,east,south)
    if(!paddock)return interpolate('y')+6.54
    const height=distance=>{
      const sample=distance/path.step,base=Math.floor(sample)
      return path.get(base).y*(1-sample+base)+path.get(base+1).y*(sample-base)
    }
    return (height(station-2)+height(station+2))*.5+6.7525
  }
  if(path.track.id==='CN'){
    const start=path.get(0),distance=station>path.track.length*.5?station-path.track.length:station
    entrance.set(start.x+start.rz*(distance-half),start.z-start.rx*(distance-half),start.rz,-start.rx)
    exit.set(start.x+start.rz*(distance+half),start.z-start.rx*(distance+half),start.rz,-start.rx)
    return
  }
  if(turn===undefined){
    portal(path,entrance,station-half);portal(path,exit,station+half)
    return
  }
  const point=path.get(Math.round(station/path.step))
  const east=Math.sin(point.yaw-turn),south=-Math.cos(point.yaw-turn)
  const offset=path.track.id==='US5'&&depth===3.6?1.85:0
  const centerX=point.x-south*offset,centerZ=point.z+east*offset
  entrance.set(centerX-east*half,centerZ-south*half,east,south)
  exit.set(centerX+east*half,centerZ+south*half,east,south)
}

export function shelter(track,progress,side=0){
  const span=coveredSection(track,progress)
  if(!span)return 0
  const delta=wrap(progress-span[0]+track.length*0.5,track.length)-track.length*0.5
  const along=span[2]?delta*Math.cos(span[2])-side*Math.sin(span[2]):delta
  const distance=Math.abs(along)-span[1]*0.5
  return track.id==='MC'?clamp((1-distance)/5):clamp(1-distance/19)
}
