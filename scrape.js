import {clamp,wrap} from './catalog.js'
import {wallClearance} from './drive.js'
import {carbonWeight} from './panel-layers.js'
import {roadProfile,wheelRoad} from './tyres.js'

export const glassThreshold=0.52

export {exposedTyre,parallelTyre} from './wheel-contact.js'

export function glazingResponse(car){
  return car?.id===15?.42:1
}

export function glassStrain(damage,car){
  const load=clamp((damage-glassThreshold)/(0.98-glassThreshold))
  return load*load*(3-2*load)*glazingResponse(car)
}

export function lampPower(damage,side,front=false){
  const end=front?damage?.front:damage?.rear
  if(!damage?.total)return 1
  const corner=damage.corners?.[(front?0:2)+(side>0?1:0)]
  const flank=side<0?damage.left:damage.right
  if(corner===undefined&&!(end>=.25))return 1
  const impact=corner===undefined?end*.72+(flank||0)*.48:(end||0)*.55+corner*.79
  const load=clamp((impact-.46)/.53)
  return 1-.88*load*load*(3-2*load)
}

export {lampPower as brakeLens}

export function panelPulse(clock,composite,face){
  const phase=clock*(43.3+composite*10.7+face*3.47)+face*2.53
  return 0.69*Math.sin(phase)+0.31*Math.sin(phase*1.37+1.22)
}

function cornerDrop(wheel,travel){
  const compression=wheel.compression??0
  const next=clamp(compression+wheel.velocity*.015,-travel,travel)
  return next-compression-wheel.bumpVelocity*.015
}

export function suspensionStrike(wheel){
  if(wheel.airborne||!(wheel.load>0))return 0
  const load=Math.sqrt(clamp(wheel.load/wheel.staticLoad,0,1.6))
  const closing=Math.max(wheel.velocity??0,wheel.bumpVelocity??0,0)
  return Math.max(wheel.rimStrike||0,load*clamp(closing*0.51))
}

const plankWidth=.27,plankLength=.15
const plankProbe={}
const plankSamples=new WeakMap()
let rippleLength,slowWave=.69,fastWave=1.81

function plankRipple(station,length){
  if(length!==rippleLength){
    const phase=length?2*Math.PI/length:0
    slowWave=phase?phase*Math.round(.69/phase):.69
    fastWave=phase?phase*Math.round(1.81/phase):1.81
    rippleLength=length
  }
  return .053*Math.sin(station*slowWave)+.037*Math.cos(station*fastWave)
}

function plankSurface(path,point,station,offset,speed,length){
  plankProbe.contactLength=length
  const road=wheelRoad(path,point,station,plankProbe)
  const edge=Math.abs(offset)-(road.width??path.track.width)
  return roadProfile(plankProbe,path,road,edge,station,speed,offset)
}

function plankKerb(path,point,station,offset,speed,fraction,length){
  const {id}=path.track
  const seam=(fraction<.5?-fraction:1-fraction)*path.step
  if(id==='US5'||id==='US9'||Math.abs(seam)>=length/2){
    return plankSurface(path,point,station,offset,speed,length)
  }
  const before=length/2+seam,after=length/2-seam
  const first=plankSurface(path,point,wrap(station-after/2,path.track.length),offset,speed,before)
  const loose=plankProbe.looseShare*before
  const last=plankSurface(path,point,wrap(station+before/2,path.track.length),offset,speed,after)
  plankProbe.looseShare=(loose+plankProbe.looseShare*after)/length
  return (first*before+last*after)/length
}

function plankStrip(path,point,station,side,along,curve,cosine,sine,right,speed,length){
  const position=wrap(station-right*sine,path.track.length)
  const sample=position/path.step
  const offset=side+right*cosine-.5*curve*(along-right*sine)**2
  return plankKerb(path,point,position,offset,speed,sample-Math.floor(sample),length)
}

function deckHeight(path,distance,side,curve,cosine,sine,arm,offset){
  const along=arm*cosine-offset*sine
  const across=side+arm*sine+offset*cosine-.5*curve*along*along
  const sample=(distance+along)/path.step,index=Math.floor(sample),fraction=sample-index
  const start=path.get(index),end=path.get(index+1)
  return (start.y-across*start.bank)*(1-fraction)+(end.y-across*end.bank)*fraction
}

function plankRise(sim,body,distance,station,cosine,sine,tail,speed,lever,contact){
  const {path,car,setup}=sim
  contact.leftRise=contact.rightRise=0
  if(!path?.get||!Number.isFinite(distance))return 0
  const side=body.side??0,curve=body.road.curve??0
  const [frontLeft,frontRight,rearLeft,rearRight]=body.wheels
  const front=frontLeft.arm??car.base/2,rear=rearLeft.arm??-car.base/2
  const frontTrack=setup.trackFront??car.width*.83,rearTrack=setup.trackRear??car.width*.83
  const leftFront=deckHeight(path,distance,side,curve,cosine,sine,front,frontLeft.offset??-frontTrack/2)
  const rightFront=deckHeight(path,distance,side,curve,cosine,sine,front,frontRight.offset??frontTrack/2)
  const leftRear=deckHeight(path,distance,side,curve,cosine,sine,rear,rearLeft.offset??-rearTrack/2)
  const rightRear=deckHeight(path,distance,side,curve,cosine,sine,rear,rearRight.offset??rearTrack/2)
  const pitch=(leftFront+rightFront-leftRear-rightRear)/(2*car.base)
  const roll=(rightFront-leftFront+rightRear-leftRear)/(frontTrack+rearTrack)
  const deck=(leftFront+rightFront+leftRear+rightRear)*.25+pitch*lever
  if(!Number.isFinite(deck))return 0
  const along=tail*cosine,offset=side+tail*sine-.5*curve*along*along
  const sample=station/path.step,index=Math.floor(sample),fraction=sample-index
  const start=path.get(index),end=path.get(index+1)
  const height=start.y+(end.y-start.y)*fraction,bank=start.bank+(end.bank-start.bank)*fraction
  const width=start.width??path.track.width
  const edge=Math.abs(offset)-(width+((end.width??path.track.width)-width)*fraction)
  const span=plankWidth*Math.abs(cosine)+plankLength*Math.abs(sine)
  const normal=Math.hypot(1,pitch,roll)
  const center=height-offset*bank
  const half=plankWidth/2,tilt=half*(roll+normal*(body.roll??0))
  let leftKerb=0,rightKerb=0
  if(edge>-span/2){
    plankProbe.treadWidth=half*Math.abs(cosine)+plankLength*Math.abs(sine)
    const length=plankLength*Math.abs(cosine)+half*Math.abs(sine)
    const lateral=side+tail*sine
    leftKerb=plankStrip(path,body.road,station,lateral,along,curve,cosine,sine,-half/2,speed,length)
    const loose=plankProbe.looseShare
    rightKerb=plankStrip(path,body.road,station,lateral,along,curve,cosine,sine,half/2,speed,length)
    if(!path.track.city&&loose+plankProbe.looseShare>=1)return -Infinity
  }
  let left,right
  if(Math.min(fraction,1-fraction)*path.step>=half*Math.abs(sine)){
    const grade=(end.y-start.y-offset*(end.bank-start.bank))/path.step+curve*along*bank
    const difference=half*(grade*sine+bank*cosine)+tilt
    left=center+difference
    right=center-difference
  }else{
    left=deckHeight(path,distance,side,curve,cosine,sine,tail,-half)+tilt
    right=deckHeight(path,distance,side,curve,cosine,sine,tail,half)-tilt
  }
  contact.leftRise=(left-deck)/normal+leftKerb
  contact.rightRise=(right-deck)/normal+rightKerb
  return (center-deck)/normal+(leftKerb+rightKerb)/2
}

function plankApproach(rise,drop,travel){
  return rise+clamp(drop,0,.16*travel)
}

function plankFriction(rise,travel,station,length,speed){
  if(speed<=48)return 0
  const ripple=plankRipple(station,length)
  return clamp((rise/travel+ripple-.935)/.16)*clamp((speed-48)/28)
}

export function plankContact(sim,rival){
  const body=rival||sim
  if(sim.setup.gearbox!=='modern')return 0
  const [frontLeft,frontRight,rearLeft,rearRight]=body.wheels
  if(rearLeft.airborne||rearRight.airborne||!(rearLeft.load>0)||!(rearRight.load>0))return 0
  const tail=-.41*sim.car.base
  const heading=rival?rival.heading:sim.yaw-body.road.yaw
  const cosine=Math.cos(heading),sine=Math.sin(heading)
  const yawRate=body.yawRate??0
  const forward=rival?rival.speed*cosine+rival.sideSpeed*sine:sim.speed
  const lateral=(rival?rival.sideSpeed*cosine-rival.speed*sine:sim.lat)+tail*yawRate
  const speed=Math.hypot(forward,lateral)
  if(speed+Math.abs(yawRate)*plankWidth/2<=48)return 0
  const support=clamp(Math.min(rearLeft.load/rearLeft.staticLoad,rearRight.load/rearRight.staticLoad)/.2)
  const distance=rival?rival.distance:sim.progress,length=sim.path?.track?.length
  const position=distance+tail*cosine,station=length?wrap(position,length):position
  const lever=tail-((frontLeft.arm??0)+(rearLeft.arm??0))*.5
  let sample=plankSamples.get(body)
  if(!sample){
    sample={}
    plankSamples.set(body,sample)
  }
  if(sample.path!==sim.path||sample.car!==sim.car||sample.setup!==sim.setup||sample.reset!==sim.resetSerial||
    sample.bodyReset!==body.resetSerial||sample.leftLanding!==rearLeft.landingSerial||sample.rightLanding!==rearRight.landingSerial||
    sample.distance!==distance||sample.side!==body.side||sample.heading!==heading||sample.curve!==body.road.curve||
    sample.roll!==body.roll||sample.speed!==speed||sample.lever!==lever){
    sample.rise=plankRise(sim,body,distance,station,cosine,sine,tail,speed,lever,sample)
    sample.path=sim.path;sample.car=sim.car;sample.setup=sim.setup;sample.reset=sim.resetSerial
    sample.bodyReset=body.resetSerial;sample.leftLanding=rearLeft.landingSerial;sample.rightLanding=rearRight.landingSerial
    sample.distance=distance;sample.side=body.side;sample.heading=heading;sample.curve=body.road.curve
    sample.roll=body.roll;sample.speed=speed;sample.lever=lever
  }
  if(sample.rise===-Infinity)return 0
  const half=plankWidth/2,travel=sim.setup.travel
  const leftFront=cornerDrop(frontLeft,travel),rightFront=cornerDrop(frontRight,travel)
  const leftRear=cornerDrop(rearLeft,travel),rightRear=cornerDrop(rearRight,travel)
  const front=(leftFront+rightFront)*.5,rear=(leftRear+rightRear)*.5
  const track=(sim.setup.trackFront??sim.car.width*.83)+(sim.setup.trackRear??sim.car.width*.83)
  const rollDrop=half*(rightFront-leftFront+rightRear-leftRear)/track
  const drop=(front+rear)*.5+lever*(front-rear)/sim.car.base
  const center=plankApproach(sample.rise,drop,travel)
  const leftEdge=plankApproach(sample.leftRise,drop-rollDrop,travel)
  const rightEdge=plankApproach(sample.rightRise,drop+rollDrop,travel)
  const deck=body.heave+lever*body.pitch
  if(!yawRate&&!sine)return support*plankFriction(Math.max(center,leftEdge,rightEdge)-deck,travel,station,length,speed)
  const leftSpeed=yawRate?Math.hypot(forward+half*yawRate,lateral):speed
  const rightSpeed=yawRate?Math.hypot(forward-half*yawRate,lateral):speed
  const middle=plankFriction(center-deck,travel,station,length,speed)
  const left=plankFriction(leftEdge-deck,travel,station+half*sine,length,leftSpeed)
  const right=plankFriction(rightEdge-deck,travel,station-half*sine,length,rightSpeed)
  return support*Math.max(middle,left,right)
}

export function panelComposite(car){
  if(car.id===5)return 0
  if(car.type==='F'||car.type==='P'||car.id===15)return 1
  if(car.type==='G'||car.type==='H')return 0.65
  return car.type==='C'?0.08:0.24
}

export function collisionComposite(car,forward,right,height){
  const backing=panelComposite(car)
  const weight=carbonWeight(car.id,Math.abs(right),height,-forward)
  return backing+(1-backing)*weight
}

const wallPasses=new WeakMap()

function matchesWall(path,pose,sign,position){
  if(pose?.side!==sign||!Number.isFinite(pose.wallStation))return false
  const length=path.track.length
  const delta=pose.wallStation-position
  const shift=length?delta-Math.round(delta/length)*length:delta
  const offset=position-Math.floor(position/path.step)*path.step
  if(offset+shift>=-1e-8&&offset+shift<=path.step+1e-8)return true
  return offset<1e-8&&shift>=-path.step-1e-8&&shift<=0||
    path.step-offset<1e-8&&shift<=path.step+1e-8&&shift>=0
}

function currentWall(pass,damage,path,sign,position){
  const history=damage.priorContacts
  let hit=damage.contact,found=false
  for(let index=history?.length??0;hit&&hit.serial>pass.beforeFrame&&hit.clock===pass.clock;index--){
    if(hit.wall){
      if(matchesWall(path,hit.pose,sign,position))return true
      found=true
    }
    if(!index)break
    hit=history[index-1].contact
  }
  return found?false:undefined
}

function wallDepth(path,index,sign){
  const point=path.get(index)
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  return (point.width??path.track.width)-(point[field]??0)
}

function wallAt(path,distance,sign){
  const index=Math.floor(distance),ratio=distance-index
  const first=wallDepth(path,index,sign)
  return first+(wallDepth(path,index+1,sign)-first)*ratio
}

function contactAnchor(path,distance,sign,hit,arm,previous){
  const depth=hit.margin+sign*hit.projection-5.48
  if(Math.abs(wallAt(path,distance+hit.station/path.step,sign)-depth)<=1e-8)return
  const end=distance+arm/path.step
  let best=Infinity
  for(let sample=distance-arm/path.step;;sample=Math.min(end,Math.floor(sample)+1)){
    const station=(sample-distance)*path.step
    const gap=Math.abs(station-previous)
    if(gap<best&&Math.abs(wallAt(path,sample,sign)-depth)<=1e-8){
      best=gap
      hit.station=station
      hit.taper=0
    }
    if(sample>=end)break
  }
}

function cornerClosing(sim,distance,sign,margin,projection,turn,advance,drift,arm){
  const station=Math.sign(sign*turn)*arm
  const sample=distance+station/sim.path.step
  const pace=advance-turn*projection
  const index=pace<0?Math.ceil(sample)-1:Math.floor(sample)
  const first=wallDepth(sim.path,index,sign),last=wallDepth(sim.path,index+1,sign)
  const limit=first+(last-first)*(sample-index)+5.48-sign*projection
  if(Math.abs(limit-margin)>1e-8)return -Infinity
  const slope=(first-last)/sim.path.step
  return (sign*(drift+turn*station)+slope*pace)/Math.hypot(1,slope)
}

export function scrapeContact(sim,rival){
  const body=rival||sim,{road,side}=body
  let pass=wallPasses.get(body)
  const contact=body.damage?.contact
  const serial=contact?.serial??0
  if(!pass||pass.path!==sim.path||pass.car!==sim.car||pass.reset!==sim.resetSerial||pass.bodyReset!==body.resetSerial||sim.clock<pass.clock||serial<pass.serial){
    pass={path:sim.path,car:sim.car,reset:sim.resetSerial,bodyReset:body.resetSerial,serial,beforeFrame:serial,separated:!!pass}
    wallPasses.set(body,pass)
  }
  if(pass.clock!==sim.clock)pass.beforeFrame=pass.serial
  pass.serial=serial
  pass.clock=sim.clock
  const yawRate=body.yawRate??0
  const lateral=(rival?rival.sideSpeed:sim.lat)??0
  if(!body.speed&&!lateral&&!yawRate){
    pass.separated=true
    pass.beforeFrame=serial
    return null
  }
  if(!side||Math.abs(side)+(sim.wallReach??Math.hypot(sim.car.length,sim.car.width)/2)+0.082<=road.width){
    pass.separated=true
    return null
  }
  const heading=rival?rival.heading:sim.yaw-road.yaw,sign=Math.sign(side)
  if(pass.sign&&pass.sign!==sign)pass.separated=true
  pass.sign=sign
  const distance=(rival?rival.distance:sim.progress)/sim.path.step
  const index=Math.floor(distance)
  const hit=wallClearance(sim.path,sim.car,index,distance-index,sign,heading)
  const sine=Math.sin(heading),cosine=Math.cos(heading)
  const arm=Math.abs(sine)<1e-8?sim.car.length/2:Math.abs(cosine)<1e-8?sim.car.width/2:0
  if(arm&&hit.wallOffset===undefined&&Math.abs(hit.station)<arm-1e-8){
    contactAnchor(sim.path,distance,sign,hit,arm,pass.separated?hit.station:pass.station??hit.station)
  }
  const {margin,taper,station,projection,wallOffset}=hit
  const pace=rival?rival.speed:sim.speed*cosine-lateral*sine
  const drift=rival?lateral:sim.speed*sine+lateral*cosine
  const curve=road.curve??0
  const scale=rival?.scale??clamp(1-curve*side,.55,1.45)
  const advance=pace/scale
  const turn=yawRate-curve*((rival?.travelSpeed??pace)/scale)
  const sample=distance+station/sim.path.step,knot=Math.round(sample)
  let slope=sign*taper
  if(wallOffset===undefined&&Math.abs(sample-knot)*sim.path.step<1e-8&&
    Math.abs(Math.abs(station*cosine+projection*sine)-sim.car.length/2)<1e-8&&
    Math.abs(Math.abs(projection*cosine-station*sine)-sim.car.width/2)<1e-8){
    const segment=advance-turn*projection<0?knot-1:knot
    slope=sign*(wallDepth(sim.path,segment,sign)-wallDepth(sim.path,segment+1,sign))/sim.path.step
  }
  const normal=Math.hypot(1,slope)
  const clearance=margin-Math.abs(side)
  const gap=clearance/normal
  const pressure=clamp((0.082-gap)/0.042)
  if(!pressure){
    pass.separated=true
    return null
  }
  const touching=clearance<=(rival?0:.04)+1e-8
  if(touching)pass.separated=false
  else if(serial>pass.beforeFrame&&contact.clock===sim.clock){
    const position=(rival?rival.distance:sim.progress)+(wallOffset??station)
    const match=currentWall(pass,body.damage,sim.path,sign,position)
    if(match!==undefined)pass.separated=!match
  }
  if(pass.separated)return null
  const along=pace-yawRate*projection,across=drift+yawRate*station
  let closing=sign*(wallOffset===undefined
    ?drift+slope*advance+turn*(station-slope*projection)
    :across+slope*along)/normal
  if(!touching&&closing< -1e-6&&arm&&turn&&wallOffset===undefined&&!slope){
    closing=Math.max(closing,cornerClosing(sim,distance,sign,margin,projection,turn,advance,drift,arm))
  }
  if(!touching&&closing< -1e-6){
    pass.separated=true
    return null
  }
  const sliding=(along-slope*across)/normal
  const pan=clamp((projection*cosine-station*sine)/sim.car.width*1.74,-0.92,0.92)
  pass.station=station
  return {station,projection,sign,pan,sliding,pressure,slope,normal}
}
