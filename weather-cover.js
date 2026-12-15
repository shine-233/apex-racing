import {clamp,wrap} from './catalog.js'
import {montereyCrossings} from './monterey-crossings.js'
import {railInset} from './surface.js'

const decks={
  IT:[[1611,4],[3027,15,.19],[4389,4]],BE:[[1387,4]],GB:[[1430,4]],AT:[[1262,4]],
  US:[[3227,4]],BH:[[1152,4]],BR:[[867,4]],DE2:[[18210,4]],JP:[[2610,24,-.610865]],
  FR:[[759,6]],CA:[[1740,14.9,0]],AE:[[4340,13.4,0]],MC:[[1695,240]],
  US9:[[27.9,3.92,0,19.8,15.6],...montereyCrossings.map(([station,left,right,turn,width])=>[station,width,turn,left,right])]
}

const siteSpans=new WeakMap()
const sprayDecks=new WeakMap()
const crossingFrames=new WeakMap()
const deckFrames=new WeakMap()
const pathFrames=new WeakMap()
const waterClouds=new WeakMap()
const windowShapes=new WeakMap()
const tyreWater=new WeakMap()
const mistLifetime=.47+.39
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
  state.peak=state.clock===clock?Math.max(state.peak||0,wheel.curbPeak):wheel.curbPeak
  state.clock=clock
}

export function kerbPeak(wheel,clock){
  const state=kerbPeaks.get(wheel)
  return Math.max(state&&state.clock===clock?state.peak:0,wheel.curbPeak||0)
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
  const residue=currentWater(state,wheel,clock)?state.disc:0
  return clamp((wheel.brakeTemp-195)/380)*Math.max(residue,clamp((wheel.water-.45)/1.21))
}

function currentWater(state,wheel,clock){
  return state&&state.clock===clock&&state.spin===wheel.spin&&state.contact===wheel.waterStation&&state.depth===wheel.water&&wheel.load>0
}

function rememberSpray(state,wheel,clock,speed,reset){
  if(!wheel.front)return
  const trail=wheel.waterTrail
  if(reset||trail!==state.trail){
    state.trail=trail
    state.spray?.fill(NaN)
  }
  if(!trail?.count||speed<=15)return
  const {data,index}=trail
  if(data[index*4+3]!==clock||data[index*4]!==wheel.waterStation)return
  const samples=state.spray??=new Float64Array(data.length/2).fill(NaN)
  samples[index*2]=clock
  samples[index*2+1]=wheel.load>0?displacedWater(wheel,undefined,clock,speed):0
}

function priorSpray(wheel,lower,first,last,ratio){
  const state=tyreWater.get(wheel),samples=state?.spray
  if(!samples||state.trail!==wheel.waterTrail)return undefined
  const {data}=state.trail,capacity=data.length/4
  const start=data[lower%capacity*4+3],end=data[(lower+1)%capacity*4+3]
  const clock=start+ratio*(end-start)
  let before,after
  for(let slot=lower;slot>=first;slot--){
    const index=slot%capacity*2,time=data[index*2+3]
    if(clock-time>.18)break
    if(samples[index]===time){before=index;break}
  }
  for(let slot=lower+1;slot<=last;slot++){
    const index=slot%capacity*2,time=data[index*2+3]
    if(time-clock>.18)break
    if(samples[index]===time){after=index;break}
  }
  if(before!==undefined&&after!==undefined){
    const elapsed=samples[after]-samples[before]
    if(elapsed>0&&elapsed<=.18){
      const phase=clamp((clock-samples[before])/elapsed)
      return samples[before+1]+phase*(samples[after+1]-samples[before+1])
    }
  }
  if(before!==undefined&&samples[before]===start&&ratio<=.5)return samples[before+1]
  if(after!==undefined&&samples[after]===end&&ratio>=.5)return samples[after+1]
}

export function releaseWater(wheel,clock,speed,wear,connected){
  const depth=wheel.water
  let state=tyreWater.get(wheel)
  if(!state){state={retained:0,disc:0};tyreWater.set(wheel,state)}
  const elapsed=clock-state.clock
  const average=wheel.wear??0
  const difference=(wheel.innerWear??average)-(wheel.outerWear??average)
  const tread=wear===false?1:1-.68*clamp(average+.5*(wheel.shoulderBias??0)*difference)
  const capacity=.54*tread
  const rate=wheel.rotationRate??(wheel.rimSpeed??speed)/(wheel.rollingRadius??wheel.radius)
  if(!connected||elapsed<0||elapsed>.18||!wheel.load||elapsed===0&&!currentWater(state,wheel,clock)){
    state.retained=0;state.disc=0
  }
  else if(elapsed>0){
    let angle=Number.isFinite(wheel.spin)&&Number.isFinite(state.spin)?Math.abs(wheel.spin-state.spin):Math.abs(rate)*elapsed
    if(state.rate*rate<0)angle=.5*elapsed*(state.rate**2+rate**2)/(Math.abs(state.rate)+Math.abs(rate))
    const turns=angle/(2*Math.PI)
    state.retained=Math.min(capacity,state.retained)*Math.exp(-turns/(1.13*tread)-elapsed*2.4)
    const heat=clamp(((wheel.brakeTemp||0)-195)/380)
    state.disc*=Math.exp(-elapsed*(5+heat*6)-turns*.4)
  }
  if(wheel.load){
    state.retained=Math.min(capacity,Math.max(state.retained,depth))
    state.disc=Math.max(state.disc,clamp((depth-.45)/1.21))
  }
  state.clock=clock
  state.spin=wheel.spin
  state.rate=rate
  state.contact=wheel.waterStation
  state.depth=wheel.water
  rememberSpray(state,wheel,clock,speed,elapsed<0||!connected&&!speed)
  return Math.max(depth,state.retained)
}

export function retainedWater(wheel,clock){
  const state=tyreWater.get(wheel)
  return currentWater(state,wheel,clock)?Math.max(wheel.water,state.retained):wheel.water
}

export function displacedWater(wheel,contact=Math.sqrt(clamp(wheel.load/wheel.staticLoad,0,1.6)),clock,speed=Math.abs(wheel.hubSpeed??0),exposure=1){
  const residue=retainedWater(wheel,clock)-wheel.water
  const rolling=wheel.rimSpeed==null?1:clamp(Math.abs(wheel.rimSpeed)/Math.max(speed,1.9))
  const depth=wheel.water*exposure+residue*(1-unpaved(wheel))*rolling
  return contact*Math.sqrt(clamp(depth/2.5)*clamp((wheel.treadWidth??.27)/.27,.65,1.54))*(1+wheel.hydro)
}

export function damagedFlow(sim,rival){
  const body=rival||sim,damage=body.damage,speed=Math.abs(body.speed)
  if(sim.settings?.damage===false||!damage?.total||speed<=8)return 0
  const drag=body.airDamageDrag||0
  return clamp((speed-8)/16)*Math.sqrt(clamp(drag/(drag+244)))
}

export function wakeSpread(sim,rival,flow,side,reverse=false){
  if(!flow)return 0
  const {damage}=rival||sim
  return flow*(0.58*(reverse?damage.front:damage.rear)+0.32*(side>0?damage.right:damage.left)+0.1*(reverse?damage.rear:damage.front))
}

function mistOverlap(across,rise,span,axisX,axisY,stretch){
  const shift=(across*axisX+rise*axisY)*stretch
  return clamp(1-((across-shift*axisX)/span)**2)*clamp(1-((rise-shift*axisY)/span)**2)
}

function windExposure(distance){
  const exposed=clamp((distance+4)/8)
  return .16+.84*exposed*exposed*(3-2*exposed)
}

function portalDistance(entrance,exit,east,south){
  const into=(east-entrance.x)*entrance.z+(south-entrance.y)*entrance.w
  const out=(east-exit.x)*exit.z+(south-exit.y)*exit.w
  return Math.max(-into,out)
}

function deckGap(deck,east,height,south){
  const crossing=deck.crossing
  const rise=crossing?crossing.grade*((east-crossing.x)*crossing.rz-(south-crossing.z)*crossing.rx):0
  return height-deck.height-rise
}

function groupPanels(panels){
  if(panels.length===1){
    const panel=panels[0],{x,z,rx,rz,grade}=panel.crossing
    const horizontal=panel.halfDepth*Math.abs(rz)+panel.halfWidth*Math.abs(rx)
    const depth=panel.halfDepth*Math.abs(rx)+panel.halfWidth*Math.abs(rz)
    const east=x+rz*panel.shift,south=z-rx*panel.shift
    panel.left=east-horizontal;panel.right=east+horizontal
    panel.near=south-depth;panel.far=south+depth
    panel.maximum=panel.minimum+2*panel.halfDepth*Math.abs(grade)+(panel.thickness??0)
    return panel
  }
  const middle=panels.length>>1
  const first=groupPanels(panels.slice(0,middle)),second=groupPanels(panels.slice(middle))
  return {panels:[first,second],minimum:Math.min(first.minimum,second.minimum),maximum:Math.max(first.maximum,second.maximum),
    left:Math.min(first.left,second.left),right:Math.max(first.right,second.right),near:Math.min(first.near,second.near),far:Math.max(first.far,second.far)}
}

function outsidePanel(deck,east,height,south,targetX,targetY,targetZ,driftX,driftZ){
  return Math.max(height,targetY)<deck.minimum||Math.min(height,targetY)>deck.maximum||
    Math.max(east,targetX)+driftX<deck.left||Math.min(east,targetX)-driftX>deck.right||
    Math.max(south,targetZ)+driftZ<deck.near||Math.min(south,targetZ)-driftZ>deck.far
}

function slabCrossing(panel,east,height,south,targetX,targetY,targetZ){
  const {x,z,rx,rz}=panel.crossing
  const lateral=(east-x)*rx+(south-z)*rz
  const along=(east-x)*rz-(south-z)*rx-panel.shift
  const low=deckGap(panel,east,height,south)
  const dx=targetX-east,dz=targetZ-south
  let entry=0,exit=1
  for(let axis=0;axis<3;axis++){
    const start=axis===0?lateral:axis===1?along:low
    const speed=axis===0?dx*rx+dz*rz:axis===1?dx*rz-dz*rx:deckGap(panel,targetX,targetY,targetZ)-low
    const extent=axis===0?panel.halfWidth:axis===1?panel.halfDepth:panel.thickness
    const minimum=axis===2?0:-extent
    if(Math.abs(speed)<1e-10){
      if(start<minimum||start>extent)return false
      continue
    }
    const first=(minimum-start)/speed,last=(extent-start)/speed
    entry=Math.max(entry,Math.min(first,last));exit=Math.min(exit,Math.max(first,last))
    if(entry>exit)return false
  }
  return true
}

function panelScreened(deck,east,height,south,targetX,targetY,targetZ){
  if(outsidePanel(deck,east,height,south,targetX,targetY,targetZ,0,0))return false
  if(deck.arch){
    const center=deck.arch
    const first=Math.abs((east-center.x)*center.rx+(south-center.z)*center.rz)
    const last=Math.abs((targetX-center.x)*center.rx+(targetZ-center.z)*center.rz)
    const above=Math.max(0,Math.max(height,targetY)-center.y+3.5)
    if(Math.max(first,last)**2+above*above<(center.radius-1.56)**2-.12)return false
    deck.detail??=archPanels(center)
    return panelScreened(deck.detail,east,height,south,targetX,targetY,targetZ)
  }
  if(deck.panels)return panelScreened(deck.panels[0],east,height,south,targetX,targetY,targetZ)||
    panelScreened(deck.panels[1],east,height,south,targetX,targetY,targetZ)
  return slabCrossing(deck,east,height,south,targetX,targetY,targetZ)
}

function sprayBlocked(deck,entrance,exit,origin,speed,index,travel,duration){
  const east=origin.getX(index),height=origin.getY(index),south=origin.getZ(index)
  const targetX=east+speed.getX(index)*travel,targetY=height+speed.getY(index)*travel,targetZ=south+speed.getZ(index)*travel
  const age=2*travel/(1+Math.sqrt(1-1.64*travel/duration))
  const wind=age*age/duration*.67
  if(outsidePanel(deck,east,height,south,targetX,targetY,targetZ,wind*Math.abs(rainfallWind.east),wind*Math.abs(rainfallWind.south)))return false
  const driftRange=wind*Math.hypot(rainfallWind.east,rainfallWind.south)
  if(driftRange<.001)return panelScreened(deck,east,height,south,targetX,targetY,targetZ)
  const reach=entrance?Math.max(Math.abs((targetX-east)*entrance.z+(targetZ-south)*entrance.w),Math.abs((targetX-east)*exit.z+(targetZ-south)*exit.w)):0
  const span=entrance?Math.hypot(exit.x-entrance.x,exit.y-entrance.y):0
  const steps=Math.min(48,Math.ceil(2+9*Math.sqrt(driftRange)+reach/clamp(span*.25,.5,3)))
  let previousX=east,previousY=height,previousZ=south
  for(let step=1;step<=steps;step++){
    const elapsed=age*step/steps
    const distance=elapsed*(1-.41*elapsed/duration)
    const horizontal=east+speed.getX(index)*distance,depth=south+speed.getZ(index)*distance
    const windFactor=entrance?windExposure(portalDistance(entrance,exit,horizontal,depth)):1
    const drift=elapsed*elapsed/duration*.67*windFactor
    const nextX=horizontal+rainfallWind.east*drift,nextY=height+speed.getY(index)*distance,nextZ=depth+rainfallWind.south*drift
    if(panelScreened(deck,previousX,previousY,previousZ,nextX,nextY,nextZ))return true
    previousX=nextX;previousY=nextY;previousZ=nextZ
  }
  return false
}

function washFallback(left,right){
  return {left,right,leftLow:left,rightLow:right,leftHigh:left,rightHigh:right}
}

function clearWash(wash){
  wash.left=wash.right=wash.leftLow=wash.rightLow=wash.leftHigh=wash.rightHigh=0
  return wash
}

function samePose(cloud,sim){
  return cloud.x===sim.x&&cloud.y===sim.y&&cloud.z===sim.z&&cloud.yaw===sim.yaw&&cloud.progress===sim.progress&&cloud.side===sim.side&&
    cloud.grade===sim.road?.grade&&cloud.bank===sim.road?.bank&&cloud.rx===sim.road?.rx&&cloud.rz===sim.road?.rz&&
    cloud.pitch===sim.pitch&&cloud.roll===sim.roll&&cloud.heave===sim.heave
}

function sprayInterrupted(cloud,sim){
  if(cloud.clock===undefined)return false
  const elapsed=sim.clock-cloud.clock
  if(cloud.reset!==sim.resetSerial||cloud.path!==sim.path||cloud.car!==sim.car||elapsed<0||sim.started===false)return true
  if(!elapsed)return !samePose(cloud,sim)
  const range=Math.max(Math.hypot(cloud.speed,cloud.lat||0),Math.hypot(sim.speed,sim.lat||0))*elapsed*1.7+.69
  return (sim.x-cloud.x)**2+(sim.z-cloud.z)**2>range*range||Math.abs(sim.progress-cloud.progress)>range*1.5||
    Math.abs(sim.y-cloud.y)>range*.4+.5
}

function captureSources(cloud,sim){
  const restarted=sprayInterrupted(cloud,sim)
  if(restarted){
    cloud.since=sim.clock;cloud.glass=null
    cloud.section=cloud.deckPath=cloud.screenDeck=cloud.deck=cloud.frame=null
    cloud.upperDeck=false
    cloud.lastMist=cloud.previousMist=null
    cloud.shadows=null
    if(cloud.entrance)sprayDecks.delete(cloud.entrance)
  }
  cloud.clock=sim.clock
  cloud.reset=sim.resetSerial
  cloud.car=sim.car
  cloud.path=sim.path
  cloud.started=sim.started
  if(sim.path?.get&&sim.path.step&&Number.isFinite(sim.progress))fallbackDeck(cloud,sim)
  cloud.x=sim.x;cloud.y=sim.y;cloud.z=sim.z;cloud.yaw=sim.yaw
  cloud.progress=sim.progress;cloud.side=sim.side
  cloud.grade=sim.road?.grade;cloud.bank=sim.road?.bank;cloud.rx=sim.road?.rx;cloud.rz=sim.road?.rz
  cloud.pitch=sim.pitch;cloud.roll=sim.roll;cloud.heave=sim.heave
  cloud.speed=sim.speed;cloud.lat=sim.lat;cloud.turn=sim.yawRate
  cloud.sources.length=sim.rivals.length
  for(let index=0;index<sim.rivals.length;index++){
    const rival=sim.rivals[index]
    const source=cloud.sources[index]??={wheels:[]}
    if(restarted||source.body&&(source.body!==rival||source.reset!==rival.resetSerial))source.since=sim.clock
    source.body=rival
    source.reset=rival.resetSerial
    source.distance=rival.distance;source.side=rival.side
    const wheels=rival.wheels
    source.wheels.length=wheels?.length??0
    for(let slot=0;slot<source.wheels.length;slot++){
      if(source.wheels[slot]&&source.wheels[slot]!==wheels[slot])source.since=sim.clock
      source.wheels[slot]=wheels[slot]
    }
  }
}

function currentSources(cloud,sim){
  if(cloud.clock!==sim.clock||cloud.reset!==sim.resetSerial||cloud.started!==sim.started||cloud.car!==sim.car||cloud.path!==sim.path||cloud.sources.length!==sim.rivals.length)return false
  if(!samePose(cloud,sim)||cloud.speed!==sim.speed||cloud.lat!==sim.lat||cloud.turn!==sim.yawRate)return false
  for(let index=0;index<cloud.sources.length;index++){
    const source=cloud.sources[index],rival=sim.rivals[index]
    if(source.body!==rival||source.reset!==rival.resetSerial||source.wheels.length!==(rival.wheels?.length??0))return false
    if(source.distance!==rival.distance||source.side!==rival.side)return false
    for(let slot=0;slot<source.wheels.length;slot++)if(source.wheels[slot]!==rival.wheels[slot])return false
  }
  return true
}

function estimatedScreen(car){
  let screen=windowShapes.get(car)
  if(screen)return screen
  const points=[],reach=car.base*.28,width=car.width*.31
  const tilt=1/Math.hypot(.47,1),normal={x:0,y:.47*tilt,z:-tilt}
  for(const level of [.61,.5,.83])for(const side of [-1,1]){
    const center={x:side*(level>.7?car.width*.26:width),y:level*car.height,z:-reach}
    points.push({center,normal})
  }
  screen={points,left:-width,right:width,low:car.height*.5,high:car.height*.83,near:reach,far:reach}
  windowShapes.set(car,screen)
  return screen
}

function screenPosition(points,slot,center,sim,east,west,pitchSin,pitchCos,rollSin,rollCos,slope,crossSlope){
  const side=center.x*rollCos-center.y*rollSin
  const vertical=center.x*rollSin+center.y*rollCos
  const forward=-center.z*pitchCos-vertical*pitchSin
  points[slot*3]=sim.x+forward*east+side*west
  points[slot*3+1]=sim.z-forward*west+side*east
  points[slot*3+2]=sim.y+(sim.heave||0)+vertical*pitchCos-center.z*pitchSin+forward*slope+side*crossSlope
}

function screenInterval(prior,sim,time,points){
  if(!prior)return 0
  const elapsed=sim.clock-prior.clock
  if(!(elapsed>0&&elapsed<=.12)||Math.cos(sim.yaw-prior.yaw)<=.997)return 0
  const drift=time-prior.time-elapsed
  if(Math.abs(drift)>.0001&&Math.abs(drift+512)>.0001)return 0
  const east=sim.x-prior.x,south=sim.z-prior.z,rise=sim.y-prior.y
  if(Math.hypot(east,south)>Math.max(Math.abs(sim.speed),Math.abs(prior.speed))*elapsed+1.5)return 0
  for(let base=0;base<18;base+=3){
    const lateral=points[base]-prior.points[base]-east
    const longitudinal=points[base+1]-prior.points[base+1]-south
    const vertical=points[base+2]-prior.points[base+2]-rise
    if(lateral*lateral+longitudinal*longitudinal+vertical*vertical>.25)return 0
  }
  return elapsed
}

export function sampleSpray(sim,geometry,volume,time,entrance,exit,screen){
  if(!sim.settings?.wet||!sim.rivals?.length){waterClouds.delete(sim);return}
  let cloud=waterClouds.get(sim)
  if(!cloud){cloud={sources:[],wash:washFallback(0,0)};waterClouds.set(sim,cloud)}
  captureSources(cloud,sim)
  cloud.sampled=true
  const wash=cloud.wash
  cloud.glass=screen?.points?.length>=6?screen:null
  if(!geometry.instanceCount||sim.started===false){clearWash(wash);cloud.lastMist=cloud.previousMist=null;return}
  const {car}=sim,{origin,speed,timing}=geometry.attributes
  screen=cloud.glass??estimatedScreen(car)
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
  const turning=sim.yawRate||0,slide=sim.lat||0
  const forwardRate=sim.speed*pitchCos
  const sideRate=slide*rollCos-sim.speed*pitchSin*rollSin
  const riseRate=-slide*rollSin-sim.speed*pitchSin*rollCos
  const hasPortal=entrance.z*entrance.z+entrance.w*entrance.w>=.5
  const deck=hasPortal?sprayDecks.get(entrance):cloud.upperDeck?cloud.deck:null
  const lastMist=cloud.lastMist
  if(lastMist&&(lastMist.deck!==deck||lastMist.screen!==screen||lastMist.timing!==timing||lastMist.clock===sim.clock&&lastMist.time!==time)){
    cloud.lastMist=cloud.previousMist=null
  }
  const repeated=cloud.lastMist?.clock===sim.clock
  const prior=repeated?cloud.previousMist:cloud.lastMist
  let elapsed=0
  if(deck){
    const points=cloud.screenPoints??=new Float64Array(18)
    for(let slot=0;slot<6;slot++){
      const {center}=screen.points[slot]
      screenPosition(points,slot,center,sim,east,west,pitchSin,pitchCos,rollSin,rollCos,slope,crossSlope)
    }
    elapsed=screenInterval(prior,sim,time,points)
  }
  const advance=elapsed?Math.max(0,(sim.x-prior.x)*east-(sim.z-prior.z)*west):0
  const oldestAge=cloud.since==null?Infinity:sim.clock-cloud.since+.0001
  for(let index=0;index<geometry.instanceCount;index++){
    if(!(volume[index]>0)||origin.getW&&!(origin.getW(index)>.5))continue
    const age=time-timing.getX(index),duration=timing.getY(index)
    if(!(age>0&&age<duration&&age<=oldestAge))continue
    const life=age/duration
    const travel=age*(1-0.41*life)
    const eastward=origin.getX(index)+speed.getX(index)*travel
    const southward=origin.getZ(index)+speed.getZ(index)*travel
    let wind=age*life*.67
    if(hasPortal)wind*=windExposure(portalDistance(entrance,exit,eastward,southward))
    const deltaX=eastward-sim.x+rainfallWind.east*wind
    const deltaZ=southward-sim.z+rainfallWind.south*wind
    const forward=deltaX*east-deltaZ*west,side=deltaX*west+deltaZ*east
    const lift=origin.getY(index)+speed.getY(index)*travel-chassisHeight-forward*slope-side*crossSlope
    const ahead=forward*pitchCos+lift*pitchSin
    if(ahead<screen.near-1.8-advance||ahead>screen.far+4.8)continue
    const vertical=lift*pitchCos-forward*pitchSin
    const across=side*rollCos+vertical*rollSin
    const rise=vertical*rollCos-side*rollSin
    const radius=Math.abs(timing.getZ(index))*(0.26+1.37*Math.sqrt(life)),spread=radius+0.64
    const limit=spread+radius*.71*(1-life)
    const swept=advance>0&&ahead<screen.near-1.8&&age>=elapsed
    if(!swept&&ahead<screen.near-1.8)continue
    if(!swept&&(across>screen.right+limit||across<screen.left-limit||rise>=limit+screen.high||rise<=screen.low-limit))continue
    if(deck&&!swept&&sprayBlocked(deck,hasPortal?entrance:null,exit,origin,speed,index,travel,duration))continue
    const height=origin.getY(index)+speed.getY(index)*travel
    const drag=1-.82*life,drift=2*wind/age
    const along=(speed.getX(index)*east-speed.getZ(index)*west)*drag+windAlong*drift
    const sideways=(speed.getX(index)*west+speed.getZ(index)*east)*drag+windAcross*drift
    const up=speed.getY(index)*drag-along*slope-sideways*crossSlope
    const verticalRate=up*pitchCos-along*pitchSin
    const horizontal=sideways*rollCos+verticalRate*rollSin,verticalSpeed=verticalRate*rollCos-sideways*rollSin
    const rate=Math.sqrt(horizontal*horizontal+verticalSpeed*verticalSpeed)
    const elongation=Math.min(.71,rate*.13)*(1-life),added=radius*elongation
    const stretch=added/(spread+added),inverse=1/Math.max(.001,rate)
    const closing=forwardRate-along*pitchCos-up*pitchSin
    const density=volume[index]*clamp(life/0.11)*(1-life)**2/Math.sqrt(1+elongation)
    const axisX=horizontal*inverse,axisY=verticalSpeed*inverse
    let previousReach=Infinity,previousMotion=Infinity,blocked=false,contactBack=0
    let contactX=sim.x+deltaX,contactZ=sim.z+deltaZ,contactY=height
    let contactDensity=density,contactSpread=spread,contactStretch=stretch
    for(let slot=0;slot<6;slot++){
      const {center,normal}=screen.points[slot]
      let distance=ahead+center.z
      let back=0
      if(swept){
        const base=slot*3,points=cloud.screenPoints
        const shiftX=prior.points[base]-points[base],shiftZ=prior.points[base+1]-points[base+1]
        const alongShift=shiftX*east-shiftZ*west,sideShift=shiftX*west+shiftZ*east
        const motion=alongShift*pitchCos+(prior.points[base+2]-points[base+2]-alongShift*slope-sideShift*crossSlope)*pitchSin
        if(previousReach!==center.z||Math.abs(previousMotion-motion)>.0001){
          previousReach=center.z;previousMotion=motion
          let low=0,high=1
          blocked=true
          for(let pass=0;pass<10;pass++){
            const fraction=pass?(low+high)*.5:1
            const moment=age-elapsed*fraction,run=moment*(1-.41*moment/duration)
            const horizontal=origin.getX(index)+speed.getX(index)*run,depth=origin.getZ(index)+speed.getZ(index)*run
            const trailWind=moment*moment/duration*.67*(hasPortal?windExposure(portalDistance(entrance,exit,horizontal,depth)):1)
            const gapX=horizontal+rainfallWind.east*trailWind-sim.x-deltaX
            const gapZ=depth+rainfallWind.south*trailWind-sim.z-deltaZ
            const longitudinal=gapX*east-gapZ*west,lateral=gapX*west+gapZ*east
            const vertical=speed.getY(index)*(run-travel)-longitudinal*slope-lateral*crossSlope
            const gap=distance+longitudinal*pitchCos+vertical*pitchSin-motion*fraction
            if(!pass&&gap<0)break
            blocked=false
            if(gap>=0)high=fraction
            else low=fraction
          }
          if(blocked)continue
          back=contactBack=(low+high)*.5
          const at=age-elapsed*back,travelAt=at*(1-.41*at/duration)
          const contactLife=at/duration
          const contactRadius=Math.abs(timing.getZ(index))*(.26+1.37*Math.sqrt(contactLife))
          const contactElongation=Math.min(.71,rate*.13)*(1-contactLife)
          const extra=contactRadius*contactElongation
          contactSpread=contactRadius+.64
          contactStretch=extra/(contactSpread+extra)
          contactDensity=volume[index]*clamp(contactLife/.11)*(1-contactLife)**2/Math.sqrt(1+contactElongation)
          const horizontal=origin.getX(index)+speed.getX(index)*travelAt,depth=origin.getZ(index)+speed.getZ(index)*travelAt
          const driftAt=at*at/duration*.67*(hasPortal?windExposure(portalDistance(entrance,exit,horizontal,depth)):1)
          contactX=horizontal+rainfallWind.east*driftAt;contactZ=depth+rainfallWind.south*driftAt
          contactY=origin.getY(index)+speed.getY(index)*travelAt
          blocked=sprayBlocked(deck,hasPortal?entrance:null,exit,origin,speed,index,travelAt,duration)
        }
        if(blocked)continue
        back=contactBack
        distance=0
      }
      const arrival=clamp(1-(distance/(distance<0?1.8:4.8))**2)
      if(!arrival)continue
      let offset=across-center.x,elevation=rise-center.y
      if(deck){
        const points=cloud.screenPoints,base=slot*3
        const targetX=points[base]+(swept?(prior.points[base]-points[base])*back:0)
        const targetZ=points[base+1]+(swept?(prior.points[base+1]-points[base+1])*back:0)
        const target=points[base+2]+(swept?(prior.points[base+2]-points[base+2])*back:0)
        if(swept){
          const alongGap=(contactX-targetX)*east-(contactZ-targetZ)*west
          const lateralGap=(contactX-targetX)*west+(contactZ-targetZ)*east
          const liftGap=contactY-target-alongGap*slope-lateralGap*crossSlope
          const verticalGap=liftGap*pitchCos-alongGap*pitchSin
          offset=lateralGap*rollCos+verticalGap*rollSin
          elevation=verticalGap*rollCos-lateralGap*rollSin
          if(Math.max(Math.abs(offset),Math.abs(elevation))>contactSpread*1.71)continue
        }
        if(panelScreened(deck,contactX,contactY,contactZ,targetX,target,targetZ))continue
      }
      const lateral=sideRate-horizontal-turning*center.z
      const incoming=-(closing-turning*center.x)*normal.z+(riseRate-verticalSpeed)*normal.y+lateral*normal.x
      const pressure=contactDensity*arrival*(.31+.94*clamp(incoming/59))*(swept?clamp(1-back):1)
      densityAt[slot]+=pressure*mistOverlap(offset,elevation,contactSpread,axisX,axisY,contactStretch)
    }
  }
  if(deck){
    if(!repeated){
      const spare=cloud.previousMist
      cloud.previousMist=cloud.lastMist
      cloud.lastMist=spare
    }
    const last=cloud.lastMist??={points:new Float64Array(18)}
    last.deck=deck;last.screen=screen;last.timing=timing;last.time=time;last.clock=sim.clock
    last.x=sim.x;last.y=sim.y;last.z=sim.z;last.yaw=sim.yaw;last.speed=sim.speed
    last.points.set(cloud.screenPoints)
  }else cloud.lastMist=cloud.previousMist=null
  wash.left=1-Math.exp(-densityAt[0]);wash.right=1-Math.exp(-densityAt[1])
  wash.leftLow=1-Math.exp(-densityAt[2]);wash.rightLow=1-Math.exp(-densityAt[3])
  wash.leftHigh=1-Math.exp(-densityAt[4]);wash.rightHigh=1-Math.exp(-densityAt[5])
}

export function sampledWash(sim){
  const cloud=waterClouds.get(sim)
  if(!cloud)return null
  if(!sim.settings?.wet||!sim.rivals?.length){waterClouds.delete(sim);return null}
  if(currentSources(cloud,sim))return cloud.sampled?cloud.wash:null
  if(cloud.reset!==sim.resetSerial||cloud.path!==sim.path||cloud.car!==sim.car||sim.clock<=cloud.clock||sim.started===false){
    captureSources(cloud,sim)
    cloud.sampled=true
    return clearWash(cloud.wash)
  }
  return null
}

function trailMotion(sim,rival,station,scale){
  const stepSpeed=rival.nextSpeed??rival.speed
  const elapsedStep=stepSpeed>0?(rival.distance-rival.previousDistance)*scale/stepSpeed:0
  const step=elapsedStep>=0&&elapsedStep<=.18?elapsedStep:0
  const heading=rival.heading??0,sine=Math.sin(heading),cosine=Math.cos(heading)
  let interrupted=false
  let motion=null
  for(const wheel of rival.wheels){
    const trail=wheel.waterTrail
    if(!wheel.front||!trail)continue
    const {data,history}=trail,capacity=data.length/4,segments=history?.length??0
    const arm=wheel.arm??0,offset=wheel.offset??0
    const along=arm*cosine-offset*sine,across=arm*sine+offset*cosine-.5*(rival.road.curve??0)*along*along
    const target=station+along
    if(segments){
      const first=((trail.index-trail.count+1+capacity)%capacity)*4
      if(!trail.count||target<data[first]&&sim.clock-data[first+3]<mistLifetime)interrupted=true
    }
    for(let slot=segments;slot>=0;slot--){
      const active=slot===segments
      const {index,count}=active?trail:history[slot]
      if(count<2)continue
      const latest=sim.clock-data[index*4+3]
      if(latest>=mistLifetime){
        if(active&&target<=data[index*4])interrupted=true
        break
      }
      if(latest<0){interrupted=true;continue}
      let upper=capacity+index,lower=upper-count+1
      if(!(target>=data[lower%capacity*4]&&target<=data[index*4]))continue
      while(upper-lower>1){
        const middle=(lower+upper)>>1
        if(data[middle%capacity*4]<=target)lower=middle
        else upper=middle
      }
      const before=lower%capacity*4,after=upper%capacity*4
      const distance=data[after]-data[before],elapsed=data[after+3]-data[before+3]
      if(!(distance>0&&elapsed>0&&data[after+3]<=sim.clock)){interrupted=true;continue}
      const ratio=(target-data[before])/distance
      const age=sim.clock-data[before+3]-elapsed*ratio+(active?step:0)
      if(age>=mistLifetime){interrupted=true;break}
      const speed=distance*scale/elapsed
      const lateral=(data[after+1]-data[before+1])/elapsed
      if(speed*speed+lateral*lateral<=15*15){interrupted=true;continue}
      const sourceSide=data[before+1]+ratio*(data[after+1]-data[before+1])-across
      const sideChange=rival.side-sourceSide
      const start=data[before+3],end=data[after+3]
      const water=priorSpray(wheel,lower,capacity+index-count+1,capacity+index,ratio)
      if(water===undefined&&!data[before+2]&&!data[after+2]){interrupted=true;continue}
      if(motion&&start<motion.end&&end>motion.start&&active===motion.active){
        motion.age=(motion.age+age)*.5
        motion.speed=(motion.speed+speed)*.5
        motion.lateral=(motion.lateral+lateral)*.5
        motion.sideChange=(motion.sideChange+sideChange)*.5
        if(water!==undefined)motion.water=motion.water===undefined?water:(motion.water+water)*.5
      }else if(!motion||age<motion.age)motion={age,speed,lateral,sideChange,start,end,active,water}
      break
    }
  }
  return motion??(interrupted?false:null)
}

function sprayPlane(){
  return {set(east,south,forwardX,forwardZ){this.x=east;this.y=south;this.z=forwardX;this.w=forwardZ}}
}

function fallbackDeck(cloud,sim){
  const {path,progress}=sim
  if(!path.get||!path.step||!Number.isFinite(sim.y))return
  if(cloud.deckPath===path&&cloud.coverProgress===progress){
    if(cloud.section&&cloud.frame)deckFrames.set(cloud.section,cloud.frame)
    return cloud.deck
  }
  cloud.coverProgress=progress
  const {track}=path
  cloud.upperDeck=track.id==='JP'&&Math.abs(wrap(progress-4691+track.length*.5,track.length)-track.length*.5)<=77
  const section=cloud.upperDeck?coveredSection(track,2610):coveredSection(track,progress)??coveredSection(track,progress+46)??coveredSection(track,progress-46)
  if(!section){
    cloud.deckPath=path;cloud.deck=cloud.section=cloud.frame=null
    return
  }
  if(cloud.section!==section||cloud.deckPath!==path){
    cloud.section=section;cloud.deckPath=path
    const entrance=cloud.entrance??=sprayPlane(),exit=cloud.exit??=sprayPlane()
    deckPlanes(path,section,entrance,exit)
    cloud.deck=sprayDecks.get(entrance)
    cloud.frame=deckFrames.get(section)
  }
  if(cloud.frame)deckFrames.set(section,cloud.frame)
  return cloud.deck
}

function trackPosition(path,station,side,target){
  const phase=wrap(station,path.track.length)/path.step,index=Math.floor(phase),part=phase-index
  const start=path.get(index),end=path.get(index+1)
  target.x=start.x+(end.x-start.x)*part+side*(start.rx+(end.rx-start.rx)*part)
  target.z=start.z+(end.z-start.z)*part+side*(start.rz+(end.rz-start.rz)*part)
  target.y=start.y+(end.y-start.y)*part-side*((start.bank??0)*(1-part)+(end.bank??0)*part)
  return target
}

function fallbackScreen(sim,cloud,east,west){
  const screen=cloud.glass??estimatedScreen(sim.car),road=sim.road
  const oriented=Number.isFinite(road?.rz)&&Number.isFinite(road?.rx)
  const cosine=oriented?east*road.rz+west*road.rx:1,sine=oriented?east*road.rx-west*road.rz:0
  const grade=road?.grade??0,bank=road?.bank??0
  const slope=grade*cosine-bank*sine,crossSlope=-grade*sine-bank*cosine
  const pitchSin=Math.sin(sim.pitch||0),pitchCos=Math.cos(sim.pitch||0)
  const rollSin=Math.sin(sim.roll||0),rollCos=Math.cos(sim.roll||0)
  const points=cloud.screenPoints??=new Float64Array(18)
  const previous=cloud.lastScreen??=new Float64Array(18).fill(NaN)
  let changed=cloud.screenDeck!==cloud.deck
  for(let slot=0;slot<6;slot++){
    screenPosition(points,slot,screen.points[slot].center,sim,east,west,pitchSin,pitchCos,rollSin,rollCos,slope,crossSlope)
    const base=slot*3
    if(points[base]!==previous[base]||points[base+1]!==previous[base+1]||points[base+2]!==previous[base+2])changed=true
  }
  if(changed){
    previous.set(points)
    cloud.screenDeck=cloud.deck
    cloud.screenRevision=(cloud.screenRevision??0)+1
  }
  return points
}

function blockedWindows(cloud,source,driver,points){
  const shadows=cloud.shadows??=[]
  shadows.length=cloud.sources.length
  const record=shadows[driver]??={}
  if(record.revision===cloud.screenRevision&&record.x===source.x&&record.y===source.y&&record.z===source.z)return record.mask
  record.revision=cloud.screenRevision
  record.x=source.x;record.y=source.y;record.z=source.z
  let mask=0
  for(let slot=0;slot<6;slot++){
    const base=slot*3
    if(panelScreened(cloud.deck,source.x,source.y,source.z,points[base],points[base+2],points[base+1]))mask|=1<<slot
  }
  record.mask=mask
  return mask
}

export function sprayWash(sim){
  let left=0,right=0
  const sampled=sampledWash(sim)
  if(sampled)return sampled
  if(!sim.settings?.wet||!sim.rivals?.length||sim.started===false)return washFallback(0,0)
  const {car,path,progress}=sim,{length}=path.track
  const east=Math.sin(sim.yaw),west=Math.cos(sim.yaw)
  const crosswind=rainfallWind.east*west+rainfallWind.south*east
  const tunnel=path.track.id==='MC'
  let cloud=waterClouds.get(sim)
  if(!cloud){cloud={sources:[],wash:washFallback(0,0)};waterClouds.set(sim,cloud)}
  if(cloud.clock!==sim.clock){
    captureSources(cloud,sim)
    cloud.sampled=false
  }
  const deck=fallbackDeck(cloud,sim)
  const points=deck?fallbackScreen(sim,cloud,east,west):null
  const samples=deck?(cloud.fallbackSamples??=new Float64Array(6)).fill(0):null
  for(let driver=0;driver<sim.rivals.length;driver++){
    const rival=sim.rivals[driver]
    const gap=wrap(rival.distance-progress,length)
    if(Math.min(gap,length-gap)>51)continue
    const sideSpeed=rival.sideSpeed??0
    const road=rival.road
    const deltaX=road.x+road.rx*rival.side-sim.x,deltaZ=road.z+road.rz*rival.side-sim.z
    const ahead=deltaX*east-deltaZ*west
    if(ahead<=car.length*0.64||ahead>=46)continue
    const lateral=deltaX*west+deltaZ*east
    const relative=road.yaw-sim.yaw,cosine=Math.cos(relative),sine=Math.sin(relative)
    const pace=rival.speed*cosine-sideSpeed*sine,reach=ahead-car.length*.5
    const scale=rival.scale||1
    if(pace<=0&&cosine<=0)continue
    const target=rival.distance-reach*(pace>0?rival.speed/pace:1/cosine)/scale
    const motion=trailMotion(sim,rival,target,scale)
    if(motion===false||!motion&&pace<=0)continue
    const interrupted=rival.nextSpeed!=null&&rival.nextSpeed!==rival.speed
    const acceleration=motion||interrupted?0:rival.acceleration??0
    const square=pace*pace-2*acceleration*cosine*reach
    if(square<0)continue
    const age=motion?.age??(2*reach/(pace+Math.sqrt(square)))
    const source=cloud?.sources[driver]
    const since=Math.max(cloud?.since??0,source?.body===rival?source.since??0:0,rival.reaction??0)
    if(!(age>=0&&age<mistLifetime)||age>sim.clock-since)continue
    const longitudinal=motion?.speed??(rival.speed-acceleration*age)
    const transverse=motion?.lateral??sideSpeed
    const speed=Math.hypot(longitudinal,transverse)
    if(speed<=15)continue
    const travel=Math.atan2(transverse,longitudinal)
    const alignment=Math.cos(relative+travel)
    if(alignment<=0)continue
    const fade=clamp((mistLifetime-age)/.39)
    const stationChange=motion?rival.distance-target:age*(rival.speed-.5*acceleration*age)/scale
    const sideChange=motion?.sideChange??sideSpeed*age
    const sourceStation=rival.distance-stationChange
    const sourceSide=rival.side-sideChange
    const sourcePoint=deck?trackPosition(path,sourceStation,sourceSide,cloud.sourcePosition??={}):null
    const wind=cloud.upperDeck?1:windExposure(sourcePoint?portalDistance(cloud.entrance,cloud.exit,sourcePoint.x,sourcePoint.z):deckDistance(path.track,sourceStation,sourceSide))
    const slip=travel-(rival.heading??0),forward=Math.cos(slip),across=Math.sin(slip)
    const reverse=forward<0,hand=reverse?-1:1
    const yawRate=rival.yawRate??0
    const flow=damagedFlow(sim,rival)*Math.abs(forward)
    const port=wakeSpread(sim,rival,flow,-hand,reverse),starboard=wakeSpread(sim,rival,flow,hand,reverse)
    const center=lateral-stationChange*scale*sine-sideChange*cosine+crosswind*wind*.67*age*(age/mistLifetime)+ahead*.026*(starboard-port)
    const spread=car.width*0.52+ahead*(0.078+0.026*(port+starboard))
    const offset=car.width*0.36
    if(Math.abs(center)>spread+offset)continue
    let water=0
    for(const wheel of rival.wheels){
      if(!(wheel.load>0)||(!path.track.city&&unpaved(wheel)>=1))continue
      const offset=wheel.offset??0
      const along=speed*forward-offset*yawRate,sideways=speed*across+(wheel.arm??0)*yawRate
      const wheelSpeed=Math.hypot(along,sideways)
      const leading=clamp(((wheel.front?along:-along)+Math.sign(offset)*sideways)/Math.max(3,wheelSpeed),-1,1)
      let exposure=1
      if(tunnel){
        const local=wheel.waterStation==null?(wheel.arm??0)*Math.cos(rival.heading??0)-offset*Math.sin(rival.heading??0):wheel.waterStation-(rival.previousDistance??rival.distance)
        const contact=wheel.waterStation??(rival.distance+local)
        const sourceContact=sourceStation+local
        exposure=(1-shelter(path.track,sourceContact))/(1-.9*shelter(path.track,contact))
      }
      water+=displacedWater(wheel,undefined,sim.clock,wheelSpeed,exposure)*(.25-.09*leading)
    }
    if(!water&&motion?.water){
      const cover=tunnel?shelter(path.track,sourceStation):0
      water=motion.water*Math.sqrt((1-cover)/(1-.9*cover))
    }
    const veil=clamp(water)*clamp((speed-15)/32)*clamp(1-(ahead/46)**1.4)*alignment*fade*(car.width*0.52+ahead*0.078)/spread
    const portWash=veil*clamp(1-((center+offset)/spread)**2)
    const starboardWash=veil*clamp(1-((center-offset)/spread)**2)
    if(!deck){
      left=Math.max(left,portWash);right=Math.max(right,starboardWash)
      continue
    }
    if(!portWash&&!starboardWash)continue
    const blocked=blockedWindows(cloud,sourcePoint,driver,points)
    for(let slot=0;slot<6;slot++){
      const wash=slot%2?starboardWash:portWash
      if(wash>samples[slot]&&!(blocked&(1<<slot)))samples[slot]=wash
    }
  }
  if(samples)return {left:samples[0],right:samples[1],leftLow:samples[2],rightLow:samples[3],leftHigh:samples[4],rightHigh:samples[5]}
  return washFallback(left,right)
}

function spansFor(track){
  const cached=siteSpans.get(track)
  if(cached)return cached
  const step=track.length/Math.round(track.length/3)
  const align=(center,depth,turn=0)=>{
    const span=[wrap(Math.round(center/step)*step,track.length),depth,turn]
    const wall=track.width+5.52
    if(depth===4)span.push(wall+3.07,wall+3.07,6.175)
    else if(track.id==='IT')span.push(wall+3.3,wall+3.3,6.135)
    else if(track.id==='US5'&&depth===3.6)span.push(26.2,29.9,6.905)
    else if(track.id==='US5')span.push(wall+6.88,wall+6.88,6.67)
    else if(track.id==='CA')span.push(47,47,7.08)
    else if(track.id==='AE')span.push(wall+5.7,wall+5.7,8.38)
    else if(track.id==='FR'){
      const radius=wall+2.9-1.56,extent=radius*Math.sin(Math.PI*12/35)
      span.push(extent,extent,radius-3.5)
    }
    else if(track.id==='SG')span.push(126,126,19.895)
    else if(track.id==='US2')span.push(80.5,80.5,8.465)
    return span
  }
  let spans=decks[track.id]||[]
  if(track.id==='CN'){
    const bay=Math.max(1,Math.round(12/step))*step
    const extent=track.width+5.52+20.4+3.5
    spans=[-9.5,10.5].map(position=>[wrap(position*bay,track.length),23.91,0,extent,extent])
  }else if(track.id==='IT2')spans=[align(track.landmarks[1].entry-193,4)]
  else if(track.id==='SG')spans=[align(track.landmarks[0].entry-68,34.63,-.159)]
  else if(track.id==='US2')spans=[align(track.landmarks[11].distance,41.2,.23)]
  else if(track.id==='US5')spans=[align(track.glenBridge,3.6),align(track.landmarks[0].exit+49,7.35)]
  else if(track.id==='US9'||track.id==='MC')spans=spans.map(span=>span.slice())
  else spans=spans.map(span=>align(...span))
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

function portal(path,target,station,side){
  const phase=station/path.step,index=Math.floor(phase),part=phase-index
  const point=path.get(index),next=path.get(index+1)
  const rightX=point.rx+(next.rx-point.rx)*part,rightZ=point.rz+(next.rz-point.rz)*part
  const scale=Math.hypot(rightX,rightZ),east=rightZ/scale,south=-rightX/scale
  const slope=(elevation(path,station+3)-elevation(path,station-3))/6
  const overhang=side*3.225-7.74*slope/Math.hypot(1,slope)
  target.set(point.x+(next.x-point.x)*part+east*overhang,point.z+(next.z-point.z)*part+south*overhang,east,south)
}

function elevation(path,station){
  const phase=station/path.step,base=Math.floor(phase),part=phase-base
  return path.get(base).y*(1-part)+path.get(base+1).y*part
}

function tunnelPanels(path,span){
  const panels=[]
  const first=span[0]-span[1]*.5
  for(let offset=3;offset<span[1];offset+=6){
    const station=first+offset,phase=station/path.step,index=Math.floor(phase),part=phase-index
    const start=path.get(index),end=path.get(index+1)
    const point=trackPosition(path,station,0,{})
    const rightX=start.rx+(end.rx-start.rx)*part,rightZ=start.rz+(end.rz-start.rz)*part
    const length=Math.hypot(rightX,rightZ)
    const width=(start.width??path.track.width)*(1-part)+(end.width??path.track.width)*part
    const entry=elevation(path,station-3),exit=elevation(path,station+3)
    const grade=(exit-entry)/6,scale=Math.hypot(1,grade)
    const crossing={x:point.x,z:point.z,rx:rightX/length,rz:rightZ/length,grade}
    const height=(entry+exit)*.5+7.74*scale,shift=-7.74*grade/scale
    const bottom=height+grade*shift-3.225*Math.abs(grade)
    panels.push({crossing,height,shift,halfWidth:width+5.76,halfDepth:3.225,minimum:bottom,thickness:1.34*scale})
  }
  return groupPanels(panels)
}

function archBounds(path,span){
  const center=path.get(Math.round(span[0]/path.step))
  const radius=(center.width??path.track.width)+5.52+2.9
  const extent=(radius+1.56)*Math.sin(Math.PI*12/35)
  const width=Math.abs(center.rx)*extent+Math.abs(center.rz)*3.22
  const depth=Math.abs(center.rz)*extent+Math.abs(center.rx)*3.22
  return {arch:{x:center.x,y:center.y,z:center.z,rx:center.rx,rz:center.rz,radius},
    left:center.x-width,right:center.x+width,near:center.z-depth,far:center.z+depth,
    minimum:center.y-3.5+(radius-1.56)*Math.cos(Math.PI*12/35),maximum:center.y-3.5+radius+1.56}
}

function archPanels(center){
  const {radius}=center
  const panels=[]
  const angle=Math.PI/70
  const profile=[[0,2.72,-1.56,1.43],[2.72,3.03,-1.42,1.19],[3.03,3.16,-1.13,.89],[3.16,3.21,-.94,.72]]
  for(const [inner,outer,bottom,top] of profile){
    for(const side of inner?[-1,1]:[0]){
      const shift=side*(inner+outer)*.5,halfWidth=inner?(outer-inner)*.5:outer
      const first=(radius+bottom)*Math.sin(24*angle),last=(radius+top)*Math.sin(24*angle)
      const cuts=[]
      for(let index=-24;index<=24;index++)cuts.push((radius+bottom)*Math.sin(index*angle))
      cuts.unshift(-last);cuts.push(last)
      const base=across=>Math.abs(across)>first?Math.abs(across)/Math.tan(24*angle):Math.sqrt(Math.max(0,(radius+bottom)**2-across**2))
      for(let index=1;index<cuts.length;index++){
        const left=cuts[index-1],right=cuts[index],middle=(left+right)*.5
        const start=center.y-3.5+base(left),end=center.y-3.5+base(right)
        const height=(start+end)*.5,thickness=center.y-3.5+Math.sqrt((radius+top)**2-middle**2)-height
        const crossing={x:center.x+middle*center.rx+shift*center.rz,z:center.z+middle*center.rz-shift*center.rx,rx:-center.rz,rz:center.rx,grade:(end-start)/(right-left)}
        panels.push({crossing,height,shift:0,halfDepth:(right-left)*.5,halfWidth,minimum:Math.min(start,end),thickness})
      }
    }
  }
  return groupPanels(panels)
}

function layeredDeck(path,span,frame){
  const point=path.get(Math.round(span[0]/path.step))
  const crossing={x:frame.centerX,z:frame.centerZ,rx:-frame.south,rz:frame.east,grade:0}
  const panel=(rise,halfWidth,halfDepth,thickness=0)=>{
    const height=point.y+rise
    return {crossing,height,shift:0,halfWidth,halfDepth,minimum:height,thickness}
  }
  const width=frame.halfWidth
  if(path.track.id==='JP'){
    const upper=crossingFrames.get(span),scale=Math.hypot(1,upper.grade)
    const slab=panel(frame.height-point.y,upper.extent,width,.56*scale)
    slab.crossing=upper
    slab.shift=.48*upper.grade/scale
    slab.minimum+=upper.grade*slab.shift-Math.abs(upper.grade)*width
    return groupPanels([slab])
  }
  if(path.track.id==='SG'||path.track.id==='US2'){
    const singapore=path.track.id==='SG'
    const halves=[]
    for(const side of [-1,1]){
      const slab=panel(frame.height-point.y,width,singapore?8.355:9.86,singapore?.49:1.03)
      slab.shift=side*(singapore?8.96:10.74)
      halves.push(slab)
    }
    return groupPanels(halves)
  }
  if(path.track.id==='CA'){
    const panels=[panel(7.08,width,7.45,.88)]
    for(let index=-4;index<=4;index++){
      const girder=panel(6.305,width,.29,.91)
      girder.shift=index*1.71
      panels.push(girder)
    }
    return groupPanels(panels)
  }
  if(path.track.id==='US5'&&span[1]===3.6){
    const panels=[panel(6.905,width,1.8,.27)]
    for(const offset of [-1.63,0,1.63]){
      const web=panel(6.672,width,.053,.21),foot=panel(6.622,width,.156,.064)
      web.shift=foot.shift=offset
      panels.push(web,foot)
    }
    return groupPanels(panels)
  }
  if(path.track.id==='US9'){
    const rise=frame.height-point.y,half=frame.halfDepth
    if(span[1]===3.92)return groupPanels([panel(rise,width,half),panel(rise+.2975,width+.12,half)])
    const slab=panel(rise+.47,width+.17,half,.42)
    const panels=[slab]
    for(const side of [-1,1]){
      const beam=panel(rise,width+.26,.125,.54),flange=panel(rise-.028,width+.295,.21,.078)
      beam.shift=flange.shift=side*half
      panels.push(beam,flange)
    }
    return groupPanels(panels)
  }
  if(span[1]===4)return groupPanels([panel(6.175,width,1.54,.71),panel(8.93,width+.3,1.75,.28)])
  if(path.track.id==='IT'&&span[1]===15){
    const grade=Math.tan(.046),halfDepth=7.25*Math.cos(.046)
    const slab=panel(7.18-.465,width-.48,halfDepth,.93)
    slab.crossing={...crossing,grade}
    slab.minimum-=grade*halfDepth
    const ribs=[slab]
    for(let index=-4;index<=4;index++){
      const rib=panel(6.135,width,.335,.625+index*1.66*grade)
      rib.shift=index*1.66
      ribs.push(rib)
    }
    return groupPanels(ribs)
  }
  if(path.track.id==='US5'&&span[1]===7.35)return groupPanels([panel(6.67,width-.2,3.17,1.34),panel(10.51,width,3.675,.34)])
  if(path.track.id==='AE')return groupPanels([panel(8.38,width,6.7,.42),panel(13.6,width,6.7,.42)])
  if(path.track.id==='CN'){
    const first=frame.height-point.y
    return groupPanels([panel(first,width,10.76,.59),panel(first+5.33,width,10.76,.59)])
  }
}

function glenExtent(path,station,side){
  const center=Math.round(station/path.step),point=path.get(center)
  let limit=path.track.width+5.52
  for(let index=-2;index<=Math.ceil(23/path.step);index++){
    const sample=path.get(center+index)
    const across=side*((sample.width??path.track.width)+5.52-railInset(sample,side))
    const east=sample.x+sample.rx*across-point.x,south=sample.z+sample.rz*across-point.z
    limit=Math.max(limit,side*(east*point.rx+south*point.rz))
  }
  return limit+4.12+2.56+.2
}

function deckFrame(path,span){
  let frames=pathFrames.get(path)
  if(!frames){frames=new WeakMap();pathFrames.set(path,frames)}
  const cached=frames.get(span)
  if(cached){deckFrames.set(span,cached);return null}
  const {track,step}=path
  const count=path.count??Math.round(track.length/step),center=Math.round(span[0]/step)
  const reach=Math.ceil((span[1]*.5+50)/step)+2
  const first=center-reach,rows=[]
  for(let offset=0;offset<=2*reach;offset++){
    const {x,y,z,rx,rz,bank}=path.get(wrap(first+offset,count))
    rows.push({x,y,z,rx,rz,bank})
  }
  const local={track,step,get:index=>rows[wrap(index-first,count)]}
  const frame={path:local,point:{}}
  frames.set(span,frame)
  deckFrames.set(span,frame)
  return frame
}

export function deckPlanes(path,span,entrance,exit){
  const known=pathFrames.get(path)?.get(span)
  if(known?.planes){
    const {start,end,left,right}=known.planes
    entrance.set(start.x,start.y,start.z,start.w)
    exit.set(end.x,end.y,end.z,end.w)
    if(left!=null){span[3]=left;span[4]=right}
    deckFrames.set(span,known)
    const layers=known.layers??known.tunnel
    if(layers)sprayDecks.set(entrance,layers)
    else sprayDecks.delete(entrance)
    return known.height
  }
  const height=placeDeck(path,span,entrance,exit)
  if(Number.isFinite(height)&&Number.isFinite(span[3]+span[4])){
    const crossing=crossingFrames.get(span)
    const halfWidth=(span[3]+span[4])*.5
    const halfDepth=crossing?crossing.extent:span[1]*.5
    const frame=deckFrame(path,span)
    if(frame){
      const centerX=(entrance.x+exit.x)*.5,centerZ=(entrance.y+exit.y)*.5
      Object.assign(frame,{halfWidth,halfDepth,centerX,centerZ,height,east:entrance.z,south:entrance.w})
      frame.planes={start:{...entrance},end:{...exit},left:span[3],right:span[4]}
      frame.layers=path.track.id==='FR'?archBounds(path,span):layeredDeck(path,span,frame)
    }
    const layers=deckFrames.get(span).layers
    if(layers)sprayDecks.set(entrance,layers)
    else sprayDecks.delete(entrance)
    return height
  }
  if(path.track.id==='MC')sprayDecks.set(entrance,deckFrames.get(span).tunnel)
  else sprayDecks.delete(entrance)
}

function placeDeck(path,span,entrance,exit){
  const [station,depth,turn]=span,half=depth*.5
  if(path.track.id==='JP'){
    const upper=path.get(Math.round(4691/path.step)),lower=path.get(Math.round(station/path.step))
    const grade=upper.grade??0,scale=Math.hypot(1,grade),extent=(upper.width??path.track.width)+5.83
    const sign=upper.rx*lower.rz-upper.rz*lower.rx<0?-1:1
    const east=sign*upper.rx,south=sign*upper.rz
    const shift=.48*grade/scale
    const centerX=upper.x+upper.rz*shift,centerZ=upper.z-upper.rx*shift
    entrance.set(centerX-east*extent,centerZ-south*extent,east,south)
    exit.set(centerX+east*extent,centerZ+south*extent,east,south)
    span[3]=span[4]=31/scale
    crossingFrames.set(span,{x:upper.x,z:upper.z,rx:upper.rx,rz:upper.rz,grade,extent})
    return upper.y-.76*scale
  }
  if(path.track.id==='US9'){
    const start=path.get(0),offset=(span[4]-span[3])*.5
    const phase=station/path.step,index=Math.floor(phase),part=phase-index
    const first=path.get(index),next=path.get(index+1)
    const interpolate=key=>first[key]+(next[key]-first[key])*part
    const paddock=station===decks.US9[0][0]
    const direction=paddock?start.yaw:Math.atan2(interpolate('rz'),interpolate('rx'))-turn
    const east=Math.sin(direction),south=-Math.cos(direction)
    const centerX=(paddock?start.x+start.rz*station:interpolate('x'))-south*offset
    const centerZ=(paddock?start.z-start.rx*station:interpolate('z'))+east*offset
    entrance.set(centerX-east*half,centerZ-south*half,east,south)
    exit.set(centerX+east*half,centerZ+south*half,east,south)
    if(!paddock)return interpolate('y')+6.54
    return (elevation(path,station-2)+elevation(path,station+2))*.5+6.7525
  }
  if(path.track.id==='CN'){
    const start=path.get(0),distance=station>path.track.length*.5?station-path.track.length:station
    entrance.set(start.x+start.rz*(distance-half),start.z-start.rx*(distance-half),start.rz,-start.rx)
    exit.set(start.x+start.rz*(distance+half),start.z-start.rx*(distance+half),start.rz,-start.rx)
    const bay=Math.max(1,Math.round(12/path.step))*path.step
    return (elevation(path,distance-bay)+elevation(path,distance+bay))*.5+18.625
  }
  if(turn===undefined){
    portal(path,entrance,station-half+3,-1);portal(path,exit,station+half-3,1)
    const frame=deckFrame(path,span)
    if(frame){
      frame.entrance={...entrance};frame.exit={...exit}
      frame.planes={start:frame.entrance,end:frame.exit}
      frame.tunnel=tunnelPanels(path,span)
    }
    return
  }
  const point=path.get(Math.round(station/path.step))
  const east=Math.sin(point.yaw-turn),south=-Math.cos(point.yaw-turn)
  if(path.track.id==='US5'&&depth===7.35){
    span[3]=glenExtent(path,station,-1)
    span[4]=glenExtent(path,station,1)
  }else if(path.track.id==='FR'){
    const radius=(point.width??path.track.width)+5.52+2.9-1.56
    span[3]=span[4]=radius*Math.sin(12*Math.PI/35)
    span[5]=radius-3.5
  }else if(point.width!=null&&(depth===4||path.track.id==='IT'||path.track.id==='AE')){
    span[3]=span[4]=point.width+5.52+(depth===4?3.07:path.track.id==='IT'?3.3:5.7)
  }
  const offset=span.length>4?(span[4]-span[3])*.5:0
  const centerX=point.x-south*offset,centerZ=point.z+east*offset
  entrance.set(centerX-east*half,centerZ-south*half,east,south)
  exit.set(centerX+east*half,centerZ+south*half,east,south)
  if(span.length>5)return point.y+span[5]
}

function spanDistance(track,along,halfDepth){
  const distance=Math.abs(along)
  if(track.id==='SG')return Math.max(distance-halfDepth,.605-distance)
  if(track.id==='US2')return Math.max(distance-halfDepth,.88-distance)
  return distance-halfDepth
}

function deckDistance(track,progress,side){
  const span=coveredSection(track,progress)
  if(!span)return Infinity
  const frame=deckFrames.get(span)
  if(frame){
    const point=trackPosition(frame.path,progress,side,frame.point)
    if(frame.entrance)return portalDistance(frame.entrance,frame.exit,point.x,point.z)
    const east=point.x-frame.centerX,south=point.z-frame.centerZ
    const along=east*frame.east+south*frame.south
    const across=south*frame.east-east*frame.south
    return Math.max(spanDistance(track,along,frame.halfDepth),Math.abs(across)-frame.halfWidth)
  }
  const delta=wrap(progress-span[0]+track.length*0.5,track.length)-track.length*0.5
  const sine=span[2]?Math.sin(span[2]):0,cosine=span[2]?Math.cos(span[2]):1
  const along=delta*cosine-side*sine
  let distance=spanDistance(track,along,span[1]*.5)
  if(Number.isFinite(span[3]+span[4])){
    const across=delta*sine+side*cosine
    distance=Math.max(distance,-across-span[3],across-span[4])
  }
  return distance
}

export function shelter(track,progress,side=0){
  const distance=deckDistance(track,progress,side)
  if(track.id==='MC')return clamp((1-distance)/5)
  const cover=clamp((.85-distance)/1.7)
  return cover*cover*(3-2*cover)
}
