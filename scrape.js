import {clamp,wrap} from './catalog.js'
import {plankWidth,plankLength,plankBevel,plankContactDepth,plankRoadSide} from './formula-skid-dimensions.js'
import {panelSpeed,sampleRoad,wallClearance} from './drive.js'
import {carbonWeight} from './panel-layers.js'
import {contactPlane} from './road-frame.js'
import {roadProfile,wetGrip,wheelRoad} from './tyres.js'
import {kerbPeak,shelter,waterFlux} from './weather-cover.js'
import {exposedTyre,parallelTyre} from './wheel-contact.js'

export const glassThreshold=0.52
export const poolDepth=.84,poolExitDepth=.55

export {exposedTyre,parallelTyre}

export function glazingResponse(car){
  return car?.id===15?.42:1
}

export function glassStrain(damage,car){
  const load=clamp((damage-glassThreshold)/(0.98-glassThreshold))
  return load*load*(3-2*load)*glazingResponse(car)
}

export function lampPower(damage,side,front=false){
  if(!damage?.total)return 1
  const end=(front?damage.front:damage.rear)??0
  const index=(front?0:2)+(side>0?1:0)
  const corner=damage.corners?.[index]
  let impact
  if(corner===undefined){
    if(end<.25)return 1
    const flank=side<0?damage.left:damage.right
    impact=end*.72+(flank||0)*.48
  }else{
    const centered=1-(1-clamp(corner))**(2/.43)
    impact=Math.min(end,centered)*.55+corner*.79
  }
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
  const next=clamp(compression+(wheel.velocity??0)*.015,-travel,travel)
  return next-compression-(wheel.bumpVelocity??0)*.015
}

const suspensionSamples=new WeakMap()

function limitStrike(wheel,sample,setup,elapsed,continuous){
  const compression=wheel.compression??0,stop=wheel.stop??0
  const previous=sample.compression
  sample.compression=compression
  if(!continuous||stop<.16||compression*previous<0)sample.atLimit=false
  if(stop<=.56||sample.atLimit)return 0
  sample.atLimit=true
  if(!continuous||!(elapsed>0)||!setup?.rate||!setup.travel)return 0
  const direction=compression<0?-1:1
  const speed=Math.max(0,direction*(compression-previous)/elapsed,direction*(wheel.velocity??0))
  const damping=2*Math.sqrt(wheel.staticLoad/9.81*setup.rate)*(direction<0?.79:.57)
  const force=.28*setup.rate*setup.travel*stop**2+damping*speed
  return clamp(force/wheel.staticLoad)*clamp(speed/.21)
}

function landingStrike(wheel,clock,body,load){
  let sample=suspensionSamples.get(wheel)
  if(!sample){sample={};suspensionSamples.set(wheel,sample)}
  const serial=wheel.landingSerial??0,elapsed=clock-sample.clock
  const airborne=!load
  const linked=sample.body===body&&sample.reset===body.resetSerial&&elapsed>=0&&elapsed<=.150001&&serial>=sample.serial
  if(!linked||elapsed||sample.serial!==serial||sample.airborne!==airborne){
    if(!linked||elapsed){
      sample.excludedKerb=sample.excludedRim=0
      sample.frameKerb=sample.frameRim=0
    }else{
      sample.excludedKerb=sample.frameKerb
      sample.excludedRim=sample.frameRim
    }
    const landed=linked&&!airborne&&serial>sample.serial
    const flight=linked?sample.flight:0
    const continuous=linked&&!airborne&&!sample.airborne&&!landed
    sample.limit=limitStrike(wheel,sample,body.setup,elapsed,continuous)
    sample.previousKerb=continuous?sample.kerb:0
    sample.previousRaised=continuous&&sample.raised
    sample.previousRim=continuous&&sample.rimActive
    sample.kerb=0
    sample.raised=sample.rimActive=false
    sample.clock=clock;sample.serial=serial;sample.airborne=airborne
    sample.body=body;sample.reset=body.resetSerial
    sample.flight=linked&&airborne?flight+elapsed:0
    sample.duration=landed?(flight?flight+Math.max(0,elapsed-1/120):Math.min(elapsed*.5,.032)):0
  }
  sample.frameKerb=Math.max(sample.frameKerb,kerbPeak(wheel,clock))
  sample.frameRim=Math.max(sample.frameRim,wheel.rimStrikePeak||0,wheel.rimSoundClock===clock?wheel.rimSoundPeak||0:0)
  if(!sample.duration)return 0
  const pressure=clamp((wheel.load/wheel.staticLoad-.36)*.76+Math.max(0,wheel.bumpVelocity||0)*.32+Math.max(0,wheel.velocity||0)*.48)
  return pressure*Math.min(1,load)*Math.sqrt(clamp(sample.duration/.075))
}

export function suspensionStrike(wheel,clock,body){
  const ratio=!wheel.airborne&&wheel.load>0&&wheel.staticLoad>0?wheel.load/wheel.staticLoad:0
  const load=Math.sqrt(clamp(ratio,0,1.6))
  const landing=body&&Number.isFinite(clock)?landingStrike(wheel,clock,body,load):0
  if(!load)return 0
  const closing=Math.max(wheel.velocity??0,wheel.bumpVelocity??0,0)
  const rim=clamp((wheel.rimStrike||0)*load)
  const kerb=clamp(ratio)*(wheel.curb||0)
  const strike=Math.max(rim,load*clamp(closing*0.51))
  if(clock===undefined)return Math.max(strike,.67*kerb)
  const sample=body&&Number.isFinite(clock)?suspensionSamples.get(wheel):null
  let crest=kerb,limit=0,peak=0
  if(sample){
    if(sample.frameKerb>sample.excludedKerb)crest=Math.max(kerb,sample.frameKerb)
    if(sample.frameRim>sample.excludedRim)peak=sample.frameRim
    limit=sample.limit*Math.min(1,load)
    sample.kerb=Math.max(sample.kerb,crest)
    sample.raised=sample.kerb>.39||sample.previousRaised&&sample.kerb>=.14
    const entered=sample.raised&&!sample.previousRaised
    crest=entered||sample.previousKerb<.14?sample.kerb:Math.max(0,sample.kerb-sample.previousKerb)
    sample.impulse=Math.max(landing,limit,entered?.67*crest:0)
  }else{
    crest=Math.max(kerb,kerbPeak(wheel,clock))
    peak=Math.max(wheel.rimStrikePeak||0,wheel.rimSoundClock===clock?wheel.rimSoundPeak||0:0)
  }
  const rimPeak=clamp(peak*load)
  if(sample){
    const contact=Math.max(wheel.rimStrike||0,peak)
    sample.rimActive=contact>.08||sample.previousRim&&contact>=.035
    if(sample.rimActive&&!sample.previousRim)sample.impulse=Math.max(sample.impulse,rim,rimPeak)
  }
  return Math.max(strike,landing,limit,.67*crest,rimPeak)
}

function panelDamage(damage,wheel){
  const flank=((wheel.side??wheel.offset)<0?damage.left:damage.right)||0
  const end=(wheel.front?damage.front:damage.rear)||0
  const {corners}=damage,index=wheel.corner
  const local=corners?.[index]
  if(local==null)return Math.max(flank,end)
  const across=corners[index^1],along=corners[index^2]
  const lateral=along>local?flank*(.36+.64*local/along):flank
  const axial=across>local?end*(.36+.64*local/across):end
  return Math.max(lateral,axial)
}

export function panelRattle(sim,wheel,side,fresh,impact=0){
  const {clock,damage}=sim
  const key=wheel.front?'frontRattle':'rearRattle'
  const active=sim.settings?.damage!==false&&damage?.total>.16&&Math.abs(sim.speed)>7
  const level=suspensionStrike(wheel,clock,sim)
  let state=side[key]
  if(!state||fresh||state.wheel!==wheel||state.serial!==sim.resetSerial||state.clock>clock){
    const until=fresh||state?clock+.21:-Infinity
    state=side[key]={wheel,serial:sim.resetSerial,clock,peak:0,until,impulseAfter:until}
  }
  state.clock=clock
  if(!active){state.peak=0;return 0}
  const previous=state.peak
  state.peak=level
  if(level<=.14||clock<state.impulseAfter)return 0
  const collision=impact>=.12
  if(collision&&!(clock-damage.contact?.clock>=.074))return 0
  const force=!collision&&clock>=state.until&&level>previous+.06?level:suspensionSamples.get(wheel)?.impulse
  const shake=force?clamp((force*panelDamage(damage,wheel)-.14)/.62):0
  if(shake){
    state.until=clock+.147+.126*(1-shake)
    state.impulseAfter=clock+.074
  }
  return shake
}

let plankProbe={}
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
  const paving=plankProbe.paverShare*before
  const last=plankSurface(path,point,wrap(station+before/2,path.track.length),offset,speed,after)
  plankProbe.looseShare=(loose+plankProbe.looseShare*after)/length
  plankProbe.paverShare=(paving+plankProbe.paverShare*after)/length
  return (first*before+last*after)/length
}

function deckHeight(path,distance,side,curve,cosine,sine,arm,offset){
  const along=arm*cosine-offset*sine
  const across=plankRoadSide(side+arm*sine+offset*cosine,curve,along)
  const sample=(distance+along)/path.step,index=Math.floor(sample),fraction=sample-index
  const start=path.get(index),end=path.get(index+1)
  return (start.y-across*start.bank)*(1-fraction)+(end.y-across*end.bank)*fraction
}

function plankCrest(path,distance,side,curve,cosine,sine,tail,right,slope){
  const reach=plankLength/2
  const first=deckHeight(path,distance,side,curve,cosine,sine,tail-reach,right)+slope*reach
  const last=deckHeight(path,distance,side,curve,cosine,sine,tail+reach,right)-slope*reach
  const station=distance+tail*cosine-right*sine
  const seam=Math.round(station/path.step)*path.step-station
  if(Math.abs(seam)>=reach*Math.abs(cosine))return Math.max(first,last)
  const shift=seam/cosine
  const peak=deckHeight(path,distance,side,curve,cosine,sine,tail+shift,right)-slope*shift
  return Math.max(first,last,peak)
}

function plankShoulder(path,index,fraction,start,end,offset,along,curve,across,forward){
  const width=path.track.width
  const outer=Math.abs(offset)+across+Math.abs(curve)*forward*(Math.abs(along)+forward*.5)
  const first=start.width??width,last=end.width??width
  const span=forward/path.step
  if(outer>first+(last-first)*fraction-Math.abs(last-first)*span)return true
  if(fraction<span&&outer>first+((path.get(index-1).width??width)-first)*(span-fraction))return true
  return 1-fraction<span&&outer>last+((path.get(index+2).width??width)-last)*(span+fraction-1)
}

function plankRise(sim,body,distance,station,cosine,sine,tail,speed,lever,contact){
  const {path,car,setup}=sim
  contact.leftRise=contact.rightRise=0
  contact.leftPaved=contact.rightPaved=contact.centerPaved=1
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
  const along=tail*cosine,offset=plankRoadSide(side+tail*sine,curve,along)
  const sample=station/path.step,index=Math.floor(sample),fraction=sample-index
  const start=path.get(index),end=path.get(index+1)
  const height=start.y+(end.y-start.y)*fraction,bank=start.bank+(end.bank-start.bank)*fraction
  const half=plankWidth/2,reach=plankLength/2
  const across=half*Math.abs(cosine)+reach*Math.abs(sine)
  const forward=half*Math.abs(sine)+reach*Math.abs(cosine)
  const normal=Math.hypot(1,pitch,roll)
  let center=height-offset*bank
  const tilt=half*(roll+normal*(body.roll??0))
  let leftKerb=0,rightKerb=0,centerKerb=0
  if(plankShoulder(path,index,fraction,start,end,offset,along,curve,across,forward)){
    if(plankProbe.trackId!==path.track.id)plankProbe={trackId:path.track.id}
    const length=plankLength*Math.abs(cosine)+half*Math.abs(sine)
    const lateral=side+tail*sine
    const widthRate=((end.width??path.track.width)-(start.width??path.track.width))/path.step
    function strip(right){
      const position=right&&sine?wrap(station-right*sine,path.track.length):station
      const phase=position/path.step,segment=Math.floor(phase)
      const local=along-right*sine
      const across=plankRoadSide(lateral+right*cosine,curve,local)
      let rate=widthRate
      if(segment!==index){
        const first=path.get(segment).width??path.track.width,last=path.get(segment+1).width??path.track.width
        rate=(last-first)/path.step
      }
      const slope=curve*local+Math.sign(across)*rate
      plankProbe.treadWidth=half*Math.abs(cosine+slope*sine)+plankLength*Math.abs(sine-slope*cosine)
      return plankKerb(path,body.road,position,across,speed,phase-segment,length)
    }
    leftKerb=strip(-half/2)
    const leftLoose=plankProbe.looseShare
    rightKerb=strip(half/2)
    const rightLoose=plankProbe.looseShare
    if(!path.track.city){
      contact.leftPaved=clamp(1-leftLoose)
      contact.rightPaved=clamp(1-rightLoose)
      if(!contact.leftPaved&&!contact.rightPaved){
        contact.leftRise=contact.rightRise=-Infinity
        return -Infinity
      }
      if(!contact.leftPaved)leftKerb=-Infinity
      if(!contact.rightPaved)rightKerb=-Infinity
    }
    centerKerb=strip(0)
    if(!path.track.city){
      contact.centerPaved=clamp(1-plankProbe.looseShare)
      if(plankProbe.looseShare>=.5)centerKerb=-Infinity
    }
  }
  let left,right
  const slope=pitch+normal*body.pitch
  if(Math.min(fraction,1-fraction)*path.step>=forward){
    const grade=(end.y-start.y-offset*(end.bank-start.bank))/path.step+curve*along*bank
    const difference=half*(grade*sine+bank*cosine)+tilt
    center+=reach*Math.abs(grade*cosine-bank*sine-slope)
    left=center+difference
    right=center-difference
  }else{
    center=Math.max(center,plankCrest(path,distance,side,curve,cosine,sine,tail,0,slope))
    left=plankCrest(path,distance,side,curve,cosine,sine,tail,-half,slope)+tilt
    right=plankCrest(path,distance,side,curve,cosine,sine,tail,half,slope)-tilt
  }
  contact.leftRise=(left-deck)/normal+leftKerb
  contact.rightRise=(right-deck)/normal+rightKerb
  return (center-deck)/normal+centerKerb
}

function plankDepth(compression,ripple,stop){
  return stop?Math.max(compression+ripple,compression*stop):compression+ripple
}

function plankPressure(depth,drop,travel){
  if(depth<=0)return 0
  return clamp((depth+clamp(drop/travel,0,depth))/.16)
}

function plankStart(center,edge,paved){
  if(center===-Infinity)return 1-paved
  return center<0&&edge>0?-center/(edge-center):0
}

function plankSpan(center,edge,paved,start){
  if(center<=0&&edge<=0)return 0
  if(center===-Infinity)return paved
  const end=edge<0?Math.min(paved,center/(center-edge)):paved
  return Math.max(0,end-start)
}

function plankSample(sim,rival,tail,lever){
  const body=rival||sim
  const [frontLeft,frontRight,rearLeft,rearRight]=body.wheels
  const distance=rival?rival.distance:sim.progress,length=sim.path?.track?.length
  const heading=rival?rival.heading:sim.yaw-body.road.yaw
  const slide=rival?rival.sideSpeed:sim.lat
  const yawRate=body.yawRate??0
  let sample=plankSamples.get(body)
  if(sample&&sample.clock===sim.clock&&sample.session===sim.resetSerial&&sample.reset===body.resetSerial&&
    sample.path===sim.path&&sample.car===sim.car&&sample.setup===sim.setup&&sample.travel===sim.setup.travel&&
    sample.frontLeft===frontLeft&&sample.frontRight===frontRight&&sample.rearLeft===rearLeft&&sample.rearRight===rearRight&&
    sample.distance===distance&&sample.side===body.side&&sample.heading===heading&&sample.curve===body.road.curve&&
    sample.roll===body.roll&&sample.pitch===body.pitch&&sample.lever===lever&&sample.speed===body.speed&&
    sample.slide===slide&&sample.yawRate===yawRate)return sample
  if(!sample){
    sample={}
    plankSamples.set(body,sample)
  }
  sample.clock=sim.clock;sample.session=sim.resetSerial;sample.reset=body.resetSerial
  sample.path=sim.path;sample.car=sim.car;sample.setup=sim.setup;sample.travel=sim.setup.travel
  sample.frontLeft=frontLeft;sample.frontRight=frontRight;sample.rearLeft=rearLeft;sample.rearRight=rearRight
  sample.distance=distance;sample.side=body.side;sample.heading=heading;sample.curve=body.road.curve
  sample.roll=body.roll;sample.pitch=body.pitch;sample.lever=lever
  sample.speed=body.speed;sample.slide=slide;sample.yawRate=yawRate
  sample.cooling=undefined
  const half=plankWidth/2,cosine=Math.cos(heading),sine=Math.sin(heading)
  const forward=rival?body.speed*cosine+slide*sine:body.speed
  const lateral=(rival?slide*cosine-body.speed*sine:slide)+tail*yawRate
  const speed=Math.hypot(forward,lateral)
  sample.active=speed+Math.abs(yawRate)*half>48
  if(!sample.active)return sample
  const position=distance+tail*cosine,station=length?wrap(position,length):position
  sample.rise=plankRise(sim,body,distance,station,cosine,sine,tail,speed,lever,sample)
  sample.active=sample.rise!==-Infinity||sample.leftRise!==-Infinity||sample.rightRise!==-Infinity
  if(!sample.active)return sample
  sample.ripple=plankRipple(station,length)
  sample.leftRipple=sine?plankRipple(station+half*sine,length):sample.ripple
  sample.rightRipple=sine?plankRipple(station-half*sine,length):sample.ripple
  const travel=sim.setup.travel
  sample.contactLevel=Math.max(sample.rise+travel*Math.max(0,sample.ripple),
    sample.leftRise+travel*Math.max(0,sample.leftRipple),sample.rightRise+travel*Math.max(0,sample.rightRipple))-.935*travel
  sample.sliding=clamp((speed-48)/28)
  sample.leftSliding=yawRate?clamp((Math.hypot(forward+half*yawRate,lateral)-48)/28):sample.sliding
  sample.rightSliding=yawRate?clamp((Math.hypot(forward-half*yawRate,lateral)-48)/28):sample.sliding
  return sample
}

function plankFilm(sim,rival,sample,tail,right,width){
  const {path}=sim,body=rival||sim
  if(!path?.get||!Number.isFinite(sample.distance))return 0
  const cosine=Math.cos(sample.heading),sine=Math.sin(sample.heading)
  const along=tail*cosine-right*sine
  const across=plankRoadSide((sample.side??0)+tail*sine+right*cosine,sample.curve??0,along)
  const station=wrap(sample.distance+along,path.track.length)
  const length=plankLength*Math.abs(cosine)+width*Math.abs(sine)
  if(plankProbe.trackId!==path.track.id)plankProbe={trackId:path.track.id}
  plankProbe.treadWidth=width*Math.abs(cosine)+plankLength*Math.abs(sine)
  const phase=station/path.step
  plankKerb(path,body.road,station,across,sample.speed,phase-Math.floor(phase),length)
  const road=wheelRoad(path,body.road,station,plankProbe)
  plankProbe.load=1;plankProbe.offset=right;plankProbe.corner=2
  wetGrip(sim,plankProbe,road,along,across,sample.distance,sample.speed,sample.yawRate,rival)
  let depth=plankProbe.water
  if(depth>0&&sample.speed>0){
    plankProbe.corner=3
    wetGrip(sim,plankProbe,road,along,across,sample.distance,sample.speed,sample.yawRate,rival)
    depth=Math.min(depth,plankProbe.water)
  }
  return clamp(depth/.84)
}

function plankWetness(sim,rival,sample,tail){
  const {left,middle,right,leftStart,rightStart,leftSpan,rightSpan,leftWeight,rightWeight}=sample
  const half=plankWidth*.5,total=leftWeight+rightWeight
  const first=leftStart*leftWeight+leftSpan**2*(middle+2*left)/3
  const last=rightStart*rightWeight+rightSpan**2*(middle+2*right)/3
  if(leftWeight&&rightWeight&&(leftStart||rightStart)){
    const inside=plankFilm(sim,rival,sample,tail,-half*first/leftWeight,half*leftSpan)
    const outside=plankFilm(sim,rival,sample,tail,half*last/rightWeight,half*rightSpan)
    return (inside*leftWeight+outside*rightWeight)/total
  }
  const width=half*((leftWeight?leftSpan:0)+(rightWeight?rightSpan:0))
  return plankFilm(sim,rival,sample,tail,half*(last-first)/total,width)
}

function plankResponse(sim,rival){
  if(sim.setup.gearbox!=='modern')return 0
  const body=rival||sim
  const [frontLeft,frontRight,rearLeft,rearRight]=body.wheels
  if(rearLeft.airborne||rearRight.airborne||!(rearLeft.load>0)||!(rearRight.load>0))return 0
  const tail=-plankContactDepth(sim.car.base),half=plankWidth/2,travel=sim.setup.travel
  if(Math.abs(body.speed)+Math.abs(rival?rival.sideSpeed:sim.lat)+Math.abs(body.yawRate??0)*(half-tail)<=48)return 0
  const lever=tail-((frontLeft.arm??0)+(rearLeft.arm??0))*.5
  const sample=plankSample(sim,rival,tail,lever)
  if(!sample.active)return 0
  const deck=body.heave+lever*body.pitch
  if(deck>=sample.contactLevel)return 0
  const center=(sample.rise-deck)/travel-.935
  const leftEdge=(sample.leftRise-deck)/travel-.935
  const rightEdge=(sample.rightRise-deck)/travel-.935
  const leftFront=cornerDrop(frontLeft,travel),rightFront=cornerDrop(frontRight,travel)
  const leftRear=cornerDrop(rearLeft,travel),rightRear=cornerDrop(rearRight,travel)
  const front=(leftFront+rightFront)*.5,rear=(leftRear+rightRear)*.5
  const track=(sim.setup.trackFront??sim.car.width*.83)+(sim.setup.trackRear??sim.car.width*.83)
  const rollDrop=half*(rightFront-leftFront+rightRear-leftRear)/track
  const drop=(front+rear)*.5+lever*(front-rear)/sim.car.base
  const stop=rearLeft.compression>0&&rearRight.compression>0?Math.min(rearLeft.stop??0,rearRight.stop??0)**2:0
  const depth=plankDepth(center,sample.ripple,stop)
  const leftDepth=plankDepth(leftEdge,sample.leftRipple,stop)
  const rightDepth=plankDepth(rightEdge,sample.rightRipple,stop)
  const middle=plankPressure(depth,drop,travel)*sample.sliding*sample.centerPaved
  const leftStart=plankStart(depth,leftDepth,sample.leftPaved),rightStart=plankStart(depth,rightDepth,sample.rightPaved)
  const leftSpan=plankSpan(depth,leftDepth,sample.leftPaved,leftStart)
  const rightSpan=plankSpan(depth,rightDepth,sample.rightPaved,rightStart)
  const left=leftSpan?plankPressure(leftDepth,drop-rollDrop,travel)*sample.leftSliding*sample.leftPaved:0
  const right=rightSpan?plankPressure(rightDepth,drop+rollDrop,travel)*sample.rightSliding*sample.rightPaved:0
  const support=clamp(Math.min(rearLeft.load/rearLeft.staticLoad,rearRight.load/rearRight.staticLoad)/.2)
  sample.pressure=support*Math.max(middle,left,right)
  if(!sample.pressure)return 0
  if(sample.left!==left||sample.middle!==middle||sample.right!==right||
    sample.leftSpan!==leftSpan||sample.rightSpan!==rightSpan||sample.leftStart!==leftStart||sample.rightStart!==rightStart)sample.cooling=undefined
  sample.left=left;sample.middle=middle;sample.right=right
  sample.leftSpan=leftSpan;sample.rightSpan=rightSpan
  sample.leftStart=leftStart;sample.rightStart=rightStart
  sample.leftWeight=sample.leftSpan*(left+middle)
  sample.rightWeight=sample.rightSpan*(right+middle)
  return sample
}

function contactCooling(sim,rival,sample){
  if(!sample||!sim.settings.wet)return 0
  return sample.cooling??=plankWetness(sim,rival,sample,-plankContactDepth(sim.car.base))
}

// This sample belongs to the car and is reused on the next step. Consume
// it synchronously so every spark uses the same load and contact patch.
export function plankEffects(sim,rival,updateSkid){
  const sample=plankResponse(sim,rival)
  const cooling=contactCooling(sim,rival,sample)
  if(sample)sample.quench=cooling
  updateSkid?.(sim,sample?sample.pressure:0,cooling,plankBandPressure,sample)
  return sample
}

export function plankContact(sim,rival,updateSkid){
  const sample=updateSkid?plankEffects(sim,rival,updateSkid):plankResponse(sim,rival)
  return sample?sample.pressure:0
}

// Integrate the same piecewise linear pressure distribution that generates
// sparks. Bands run left to right, omitting the 4 mm bevel on either side.
// A split contact at a kerb may leave the middle completely clear.
export function plankBandPressure(sample,bands){
  bands.fill(0)
  if(!sample||!bands.length)return bands
  const peak=Math.max(sample.left,sample.middle,sample.right)
  if(!(peak>0&&sample.pressure>0))return bands
  const half=plankWidth*.5,extent=half-plankBevel,width=2*extent/bands.length
  const scale=sample.pressure/(peak*width)
  for(let side=-1;side<=1;side+=2){
    const start=(side<0?sample.leftStart:sample.rightStart)*half
    const span=(side<0?sample.leftSpan:sample.rightSpan)*half
    if(!(span>0))continue
    const slope=((side<0?sample.left:sample.right)-sample.middle)/span
    for(let i=0;i<bands.length;i++){
      const x=(side<0?bands.length-1-i:i)*width-extent
      const lo=Math.max(x,start),hi=Math.min(x+width,start+span)
      if(hi<=lo)continue
      const pressure=sample.middle+slope*((lo+hi)*.5-start)
      bands[i]+=scale*(hi-lo)*Math.max(0,pressure)
    }
  }
  return bands
}

export function plankCooling(sim,rival){
  if(!sim.settings.wet)return 0
  return contactCooling(sim,rival,plankResponse(sim,rival))
}

export function plankSparkOffset(sim,rival,unit){
  return sampleSparkOffset(plankResponse(sim,rival),unit)
}

export function sampleSparkOffset(sample,unit){
  if(!sample)return 0
  const {left,middle,right,leftWeight,rightWeight}=sample
  if(!(leftWeight+rightWeight>0))return 0
  const target=clamp(unit)*(leftWeight+rightWeight)
  const first=target<leftWeight||!rightWeight
  const span=first?sample.leftSpan:sample.rightSpan
  const start=first?left:middle,end=first?middle:right
  const area=(first?target:Math.max(0,target-leftWeight))/span
  const fraction=area?area/(start+Math.sqrt(Math.max(0,start*start+(end-start)*area))):0
  const origin=first?-sample.leftStart-span:sample.rightStart
  return plankWidth*.5*(origin+span*clamp(fraction))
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

function currentWall(pass,damage,path,sign,position,recorded){
  const history=damage.priorContacts
  let hit=damage.contact,found=false
  for(let index=history?.length??0;hit&&hit.serial>pass.beforeFrame&&hit.clock===pass.clock;index--){
    if(hit.wall){
      if(matchesWall(path,hit.pose,sign,position)||recorded!==position&&matchesWall(path,hit.pose,sign,recorded))return true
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

function projectedSlope(path,road,segment,sign,fallback){
  const first=path.get(segment),last=path.get(segment+1)
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const from=sign*((first.width??path.track.width)+5.48-(first[field]??0))
  const to=sign*((last.width??path.track.width)+5.48-(last[field]??0))
  const east=last.x-first.x+last.rx*to-first.rx*from
  const south=last.z-first.z+last.rz*to-first.rz*from
  const along=east*road.rz-south*road.rx
  return along>1e-6?-(east*road.rx+south*road.rz)/along:fallback
}

function wallMotion(sim,road,hit,wallStation,direction,slope,along,across,motion=hit){
  const sample=wallStation/sim.path.step,knot=Math.round(sample)
  const seam=Math.abs(sample-knot)*sim.path.step<1e-8
  let tangent=slope,slide=along-slope*across
  if((hit.wallOffset===undefined||seam)&&Number.isFinite(road.rx)&&Number.isFinite(road.rz)){
    const segment=seam?(direction<0?knot-1:knot):Math.floor(sample)
    if(motion.motionSegment!==segment||motion.motionX!==road.rx||motion.motionZ!==road.rz){
      motion.motionSlope=projectedSlope(sim.path,road,segment,hit.sign,null)
      motion.motionSegment=segment;motion.motionX=road.rx;motion.motionZ=road.rz
      motion.otherSlope=undefined
    }
    tangent=motion.motionSlope??slope
    slide=along-tangent*across
    if(seam&&(direction<0?slide>0:slide<0)){
      const other=direction<0?knot:knot-1
      if(motion.otherSegment!==other||motion.otherSlope===undefined){
        motion.otherSegment=other
        motion.otherSlope=projectedSlope(sim.path,road,other,hit.sign,null)
      }
      const adjacent=motion.otherSlope??tangent
      const next=along-adjacent*across
      if(next*slide>0){tangent=adjacent;slide=next}
      else slide=0
    }
  }
  motion.tangent=tangent
  motion.normal=Math.hypot(1,tangent)
  return slide/motion.normal
}

function seamSlope(sim,road,hit,knot,direction,station,slope){
  const {cosine,sine,projection,sign,wallOffset}=hit
  const forward=station*cosine+projection*sine
  const right=projection*cosine-station*sine
  const end=Math.abs(Math.abs(forward)-sim.car.length/2)<1e-8
  const flank=Math.abs(Math.abs(right)-sim.car.width/2)<1e-8
  if(!end&&flank&&Math.abs(cosine)>1e-8)return -sine/cosine
  if(!flank&&end&&Math.abs(sine)>1e-8)return cosine/sine
  if(!end||!flank||!direction)return slope
  const segment=direction<0?knot-1:knot
  if(wallOffset===undefined)slope=sign*(wallDepth(sim.path,segment,sign)-wallDepth(sim.path,segment+1,sign))/sim.path.step
  else slope=projectedSlope(sim.path,road,segment,sign,slope)
  if(Math.abs(cosine)>1e-8&&direction*forward*cosine>0){
    const edge=-sine/cosine
    if(sign*direction*(edge-slope)>0)slope=edge
  }
  if(Math.abs(sine)>1e-8&&direction*right*sine<0){
    const edge=cosine/sine
    if(sign*direction*(edge-slope)>0)slope=edge
  }
  return slope
}

function projectedShoulder(path,distance,sign,station){
  const index=Math.floor(distance),road=sampleRoad(path,index,distance-index,{})
  let previous,depth
  for(let segment=index-3;segment<=index+3;segment++){
    const row=path.get(segment),edge=sign*(wallDepth(path,segment,sign)+5.48)
    const east=row.x+row.rx*edge-road.x,south=row.z+row.rz*edge-road.z
    const next=east*road.rz-south*road.rx,outer=sign*(east*road.rx+south*road.rz)
    if(next>previous+1e-6&&station>=previous-1e-8&&station<=next+1e-8){
      const ratio=clamp((station-previous)/(next-previous))
      return {depth:depth+(outer-depth)*ratio,wallOffset:(segment-1+ratio-distance)*path.step,taper:(depth-outer)/(next-previous)}
    }
    previous=next;depth=outer
  }
}

function projectedFace(path,distance,sign,hit,arm){
  const depth=hit.margin+sign*hit.projection
  function offset(station){
    const wall=projectedShoulder(path,distance,sign,station)
    if(wall&&Math.abs(wall.depth-depth)<=1e-8)return wall.wallOffset
  }
  const start=offset(-arm)
  if(start===undefined)return
  const end=offset(arm)
  if(end===undefined)return
  const center=offset(0)
  if(center===undefined)return
  hit.faceStart=start;hit.faceEnd=end;hit.wallOffset=center
  hit.station=0
}

function nearestShoulder(sim,body,distance,sign,hit){
  const {path,car}=sim
  const {sine,cosine,margin}=hit
  const right=sign*Math.sign(cosine)*car.width*.5
  let best
  for(const front of [true,false]){
    const wheel=parallelTyre(car,body,0,right,front)
    if(!wheel)continue
    const reach=tyreShoulder(car,wheel)
    if(exposedTyre(car,body,reach,right)!==wheel)continue
    const station=reach*cosine-right*sine,projection=reach*sine+right*cosine
    const phase=distance+station/path.step,index=Math.floor(phase)
    let depth,taper,wallOffset
    if(hit.wallOffset!==undefined){
      const projected=projectedShoulder(path,distance,sign,station)
      if(!projected)continue
      depth=projected.depth;taper=projected.taper;wallOffset=projected.wallOffset
    }else{
      const start=wallDepth(path,index,sign),end=wallDepth(path,index+1,sign)
      depth=start+(end-start)*(phase-index)+5.48
      taper=(start-end)/path.step
    }
    const limit=depth-sign*projection
    if(limit-margin>.025||limit<margin-1e-7||best&&limit>=best.margin)continue
    best={...hit,margin:limit,station,projection,taper,wallOffset,arm:0}
  }
  return best??hit
}

function shoulderStation(sim,body,distance,sign,hit,cosine){
  const {car,path}=sim
  const right=hit.projection*cosine
  const index=right>0?1:0
  const leading=body.wheels?.[index],trailing=body.wheels?.[index+2]
  if(hit.shoulder!==undefined&&hit.leading===leading&&hit.trailing===trailing&&
    hit.frontSteer===leading?.steer&&hit.rearSteer===trailing?.steer)return hit.shoulder
  const depth=hit.margin+sign*hit.projection-5.48
  function wallPosition(station){
    if(hit.wallOffset!==undefined){
      const projected=projectedShoulder(path,distance,sign,station)
      if(projected&&Math.abs(projected.depth-5.48-depth)<=1e-8)return projected.wallOffset
      return
    }
    if(Math.abs(wallAt(path,distance+station/path.step,sign)-depth)<=1e-8)return station
  }
  function shoulder(front){
    const wheel=parallelTyre(car,body,0,right,front)
    if(!wheel)return
    const reach=tyreShoulder(car,wheel)
    const station=reach*cosine
    if(exposedTyre(car,body,reach,right)!==wheel)return
    const offset=wallPosition(station)
    if(offset===undefined)return
    if(front)hit.frontOffset=offset
    else hit.rearOffset=offset
    return station
  }
  const front=shoulder(true),rear=shoulder(false)
  hit.leading=leading;hit.trailing=trailing
  hit.frontShoulder=front;hit.rearShoulder=rear
  hit.frontSteer=leading?.steer;hit.rearSteer=trailing?.steer
  if(front!==undefined&&rear!==undefined){
    hit.centerOffset=wallPosition(0)
    hit.shoulder=hit.centerOffset!==undefined?0:Math.abs(hit.station-front)<Math.abs(hit.station-rear)?front:rear
  }else hit.shoulder=front??rear??hit.station
  return hit.shoulder
}

function tyreRotation(wheel){
  if(wheel.handLocked)return 0
  if(Number.isFinite(wheel.rotationRate))return wheel.rotationRate
  const radius=wheel.rollingRadius||wheel.radius
  return radius?(wheel.rimSpeed||0)/radius:0
}

function movingShoulder(wheel){
  return tyreRotation(wheel)||wheel.bumpVelocity
}

function movingPanel(wheel){
  return wheel.bumpVelocity||wheel.velocity
}

export function tyreShoulder(car,wheel){
  return (wheel.front?.5:-.5)*car.base-Math.sin(wheel.steer)*Math.sign(wheel.offset)*wheel.tyreWidth*.5
}

export function oppositeContact(other,contact){
  if(!other||contact.pairId==null)return null
  const {contact:latest,priorContacts}=other.damage
  return latest?.pairId===contact.pairId?latest:priorContacts?.find(entry=>entry.contact?.pairId===contact.pairId)?.contact
}

function tyreMark(contact){
  if(!contact?.tyreFirst)return null
  const {rubber,pose,right}=contact
  if(!Number.isFinite(rubber?.forward)||!Number.isFinite(rubber.height))return null
  const {forward,height}=rubber
  return {contact,forward,height:height+(pose?.heave??0)+forward*(pose?.pitch??0)+right*(pose?.roll??0)}
}

export function impactMark(contact,opposite){
  const own=tyreMark(contact)
  if(!contact.tyreFirst||!opposite?.tyreFirst)return own
  const {pose}=opposite
  if(!Number.isFinite(pose?.station)||!Number.isFinite(pose.heading)||!Number.isFinite(pose.side))return own
  const other=tyreMark(opposite)
  if(!own||!other)return own||other
  const difference=(opposite.rubber.pressure??0)-(contact.rubber.pressure??0)
  return difference>0||!difference&&opposite.otherId<contact.otherId?other:own
}

export function vehicleImpactPoint(path,car,pose,point,along,across,origin){
  const side=pose.side+across
  origin.x=point.x+point.rz*along+point.rx*side
  origin.z=point.z-point.rx*along+point.rz*side
  if(Number.isFinite(pose.grade)&&Number.isFinite(pose.bank)){
    const scale=clamp(1-(point.curve||0)*pose.side,.55,1.45)
    origin.y=contactPlane(path,car,pose,scale,along,across)
    return pose.station+along/scale
  }
  origin.y=point.y+point.grade*along-point.bank*side
  return pose.station+along
}

export function wallSlide(contact,reach=contact.forward){
  const {normalForward,normalRight,slideForward,slideRight,forward}=contact
  const normal=Math.hypot(normalForward,normalRight)
  if(!normal||!Number.isFinite(slideForward+slideRight))return
  const rotation=(contact.pose?.yawRate??0)*(reach-forward)
  return ((slideRight-rotation)*normalForward-slideForward*normalRight)/normal
}

export function frictionSpeed(contact){
  if(!Number.isFinite(contact?.speed))return 0
  const {slideForward=0,slideRight=0,slideUp=0,speed}=contact
  if(contact.wall){
    const sliding=wallSlide(contact)
    const rise=contact.slideUp??contact.snapshot?.rise??0
    if(sliding!==undefined)return Math.hypot(sliding,rise)
  }
  const horizontal=Math.max(0,slideForward**2+slideRight**2-speed**2)
  return Math.sqrt(horizontal+slideUp**2)
}

export function grazeStrength(speed,slide){
  return Math.min(47,slide)*clamp(speed/2.4)
}

function sprayExposure(track,station){
  if(!Number.isFinite(station))return 1
  const cover=shelter(track,station)
  return (1-cover)/(1-.9*cover)
}

function impactSpray(track,damage,snapshot,forward,lateral){
  if(snapshot.spraySources){
    let flux=0
    for(const source of snapshot.spraySources)flux+=source.flux*sprayExposure(track,source.station)
    return flux
  }
  const pose=damage?.contact?.snapshot===snapshot?damage.contact.pose:
    damage?.priorContacts?.find(entry=>entry.contact.snapshot===snapshot)?.contact.pose
  if(!pose)return snapshot.flux
  const station=pose.wallStation??(pose.station+forward*Math.cos(pose.heading)-lateral*Math.sin(pose.heading))
  return snapshot.flux*sprayExposure(track,station)
}

export function contactWater(sim,rival,forward,lateral,height,speed,snapshot){
  const lift=clamp((height-.04)/.41),mist=lift*lift*(3-2*lift)
  const body=rival||sim,track=sim.path?.track,tunnel=track?.id==='MC'
  if(Number.isFinite(snapshot?.depth)&&Number.isFinite(snapshot.flux)){
    const flux=mist&&tunnel&&snapshot.flux?impactSpray(track,body.damage,snapshot,forward,lateral):snapshot.flux
    return (1-mist)*clamp(snapshot.depth/poolDepth)+mist*clamp(flux/32)
  }
  if(!sim.settings.wet)return 0
  const front=clamp(.5+forward/sim.car.base)
  if(mist)speed??=Math.hypot(body.speed,rival?rival.sideSpeed:sim.lat)
  let depth=0,flux=0
  for(const wheel of body.wheels){
    if(!wheel.load||wheel.airborne||!wheel.water)continue
    const across=lateral?clamp(.5+.5*lateral/wheel.offset):.5
    const weight=across*(wheel.front?front:1-front)
    depth+=weight*wheel.water
    if(mist&&weight){
      let station=wheel.waterStation
      if(tunnel&&station==null){
        const heading=rival?rival.heading:sim.yaw-body.road?.yaw
        station=(rival?rival.distance:sim.progress)+wheel.arm*Math.cos(heading)-wheel.offset*Math.sin(heading)
      }
      const exposure=tunnel?sprayExposure(track,station):1
      flux+=weight*waterFlux(wheel,speed,Math.sqrt(wheel.load/wheel.staticLoad))*exposure
    }
  }
  return (1-mist)*clamp(depth/poolDepth)+mist*clamp(flux/32)
}

export function scrapePulse(station,length){
  if(!(length>0))return .82
  const cycle=2*Math.PI/length
  const phase=station*cycle
  return .82+.11*Math.sin(phase*Math.round(2.81/cycle))+.07*Math.sin(phase*Math.round(5.96/cycle))
}

export function shoulderShare(car,contact,front,rear){
  const {forward,slideForward,slideRight,normalForward,normalRight,pose}=contact
  const turn=pose?.yawRate*normalRight
  if(!turn)return .5
  const closing=-slideForward*normalForward-slideRight*normalRight
  const first=Math.max(0,closing+turn*(tyreShoulder(car,front)-forward))
  const last=Math.max(0,closing+turn*(tyreShoulder(car,rear)-forward))
  return first+last>0?first/(first+last):.5
}

export function wallStrikeRise(sim,body,contact,tyre){
  if(tyre?hasImpactWheel(contact,tyre):Number.isFinite(contact.snapshot?.rise))return impactRise(contact,tyre)
  if(contact.clock!==sim.clock)return 0
  if(tyre)return tyre.bumpVelocity??0
  return sim.setup&&body.wheels?.length===4?panelSpeed(sim,body,contact):0
}

export function wallStrikeSpeed(sim,body,contact,tyre,reach=contact.forward){
  const sliding=wallSlide(contact,reach)
  if(sliding===undefined)return 0
  if(tyre){
    if(contact.clock!==sim.clock&&!hasImpactWheel(contact,tyre))return Math.abs(sliding)
    const heading=Math.atan2(contact.normalForward,contact.normalRight)
    return shoulderSpeed(sim.car,tyre,reach,contact.right,heading,{tangent:0,normal:1},sliding)
  }
  return Math.hypot(sliding,wallStrikeRise(sim,body,contact,tyre))
}

export function impactBody(body,contact){
  const snapshot=contact?.snapshot
  if(!Array.isArray(snapshot?.wheels)||snapshot.wheels.length!==4)return body
  for(let index=contact.right>0?1:0;index<4;index+=2){
    const wheel=snapshot.wheels[index]
    if(!wheel||!!wheel.front!==(index<2)||!(wheel.radius>0&&wheel.tyreWidth>0)||!Number.isFinite(wheel.steer+wheel.offset))return body
  }
  return snapshot
}

function hasImpactWheel(contact,tyre){
  const wheels=contact.snapshot?.wheels
  return Array.isArray(wheels)&&wheels.includes(tyre)
}

export function impactRise(contact,tyre,forward=contact.forward){
  const {snapshot}=contact
  if(tyre&&hasImpactWheel(contact,tyre)&&Number.isFinite(tyre.bumpVelocity))return tyre.bumpVelocity
  if(!Number.isFinite(snapshot?.rise))return 0
  const pitchRate=Number.isFinite(snapshot.pitchRate)?snapshot.pitchRate:0
  return snapshot.rise+pitchRate*(forward-contact.forward)
}

function shoulderSpeed(car,wheel,forward,right,heading,motion,sliding){
  const rotation=tyreRotation(wheel)
  const vertical=wheel.bumpVelocity??0
  if(!rotation)return Math.hypot(sliding,vertical)
  const steer=wheel.steer??0,camber=wheel.camber??0
  const reach=forward-(wheel.front?.5:-.5)*car.base
  const offset=reach*Math.cos(steer)+(right-wheel.offset)*Math.sin(steer)
  const radius=wheel.rollingRadius??wheel.radius
  const height=Math.sqrt(Math.max(0,radius*radius-offset*offset))
  const angle=heading+steer,sine=Math.sin(angle),cosine=Math.cos(angle)
  const along=(cosine-motion.tangent*sine)/motion.normal
  const across=(sine+motion.tangent*cosine)/motion.normal
  const spin=rotation*offset
  const side=wheel.side??Math.sign(wheel.offset)
  const tilt=Math.sin(camber),upright=Math.cos(camber)
  const drift=sliding+side*spin*tilt*across
  const rise=vertical-spin*upright
  const rolling=rotation*height*along
  if(!tilt||!rolling)return Math.hypot(drift,rise,rolling)
  const lateral=side*((right-wheel.offset)*Math.cos(steer)-reach*Math.sin(steer))
  const overlap=wheel.tyreWidth*.5*upright+.025-lateral
  const upper=Math.max(0,overlap+height*tilt),lower=Math.max(0,overlap-height*tilt)
  if(!upper&&!lower)return Math.hypot(drift,rise,rolling)
  const share=upper/(upper+lower)
  return Math.sqrt(rise*rise+share*(drift+rolling)**2+(1-share)*(drift-rolling)**2)
}

function contactAnchor(path,distance,sign,hit,arm){
  const depth=hit.margin+sign*hit.projection-5.48
  const center=hit.station
  hit.taper=0
  if(Math.abs(wallAt(path,distance+center/path.step,sign)-depth)<=1e-8)return
  const end=distance+arm/path.step
  let best=Infinity
  for(let sample=distance-arm/path.step;;sample=Math.min(end,Math.floor(sample)+1)){
    const station=(sample-distance)*path.step
    const gap=Math.abs(station-center)
    if(gap<best&&Math.abs(wallAt(path,sample,sign)-depth)<=1e-8){
      best=gap
      hit.station=station
    }
    if(sample>=end)break
  }
}

function turningAnchor(path,distance,hit,toward){
  const key=toward>0?'positiveAnchor':'negativeAnchor'
  if(hit[key]!==undefined)return hit[key]
  const depth=hit.margin+hit.sign*hit.projection-5.48
  const corner=toward*hit.arm
  const sample=distance+corner/path.step
  let station=hit.station
  if(Math.abs(wallAt(path,sample,hit.sign)-depth)<=1e-8)station=corner
  else{
    const limit=distance+station/path.step
    for(let knot=toward>0?Math.floor(sample):Math.ceil(sample);toward*(knot-limit)>0;knot-=toward){
      if(Math.abs(wallDepth(path,knot,hit.sign)-depth)>1e-8)continue
      station=(knot-distance)*path.step
      break
    }
  }
  hit[key]=station
  return station
}

function wallSample(pass,sim,distance,sign,heading){
  const cached=pass.wall
  if(cached&&cached.clock===sim.clock&&cached.reset===sim.resetSerial&&cached.distance===distance&&
    cached.sign===sign&&cached.heading===heading)return cached
  const index=Math.floor(distance)
  const hit=wallClearance(sim.path,sim.car,index,distance-index,sign,heading)
  hit.recordedOffset=hit.wallOffset??hit.station
  const sine=Math.sin(heading),cosine=Math.cos(heading)
  const arm=Math.abs(sine)<1e-8?sim.car.length/2:Math.abs(cosine)<1e-8?sim.car.width/2:0
  if(arm&&hit.wallOffset===undefined&&Math.abs(hit.station)<arm-1e-8){
    contactAnchor(sim.path,distance,sign,hit,arm)
  }else if(arm&&hit.wallOffset!==undefined&&Math.abs(hit.taper)<1e-8){
    projectedFace(sim.path,distance,sign,hit,arm)
  }
  hit.clock=sim.clock;hit.reset=sim.resetSerial;hit.distance=distance
  hit.sign=sign;hit.heading=heading;hit.sine=sine;hit.cosine=cosine;hit.arm=arm
  pass.wall=hit
  return hit
}

export function scrapeContact(sim,rival){
  const body=rival||sim,{road,side}=body
  let pass=wallPasses.get(body)
  const contact=body.damage?.contact
  const serial=contact?.serial??0
  const position=rival?rival.distance:sim.progress
  const lateral=(rival?rival.sideSpeed:sim.lat)??0
  const travel=(body.speed**2+lateral**2)/(rival?.scale??clamp(1-(road.curve??0)*side,.55,1.45))**2
  if(!pass||pass.path!==sim.path||pass.car!==sim.car||pass.session!==sim.resetSerial||pass.reset!==body.resetSerial||
    sim.clock<pass.clock||sim.clock-pass.clock>.150001||serial<pass.serial){
    pass={path:sim.path,car:sim.car,session:sim.resetSerial,reset:body.resetSerial,serial,beforeFrame:serial,separated:!!pass}
    wallPasses.set(body,pass)
  }else if(!pass.separated){
    const elapsed=sim.clock-pass.clock
    const moved=(position-pass.position)**2+(side-pass.side)**2
    if(moved>.69**2&&moved>(Math.sqrt(Math.max(travel,pass.travel))*elapsed*1.7+.69)**2){
      pass.separated=true
      pass.wall=undefined
      pass.beforeFrame=serial
    }
  }
  if(pass.clock!==sim.clock)pass.beforeFrame=pass.serial
  pass.position=position;pass.side=side;pass.travel=travel
  pass.serial=serial
  pass.clock=sim.clock
  const yawRate=body.yawRate??0
  const stationary=!body.speed&&!lateral&&!yawRate
  if(stationary&&!body.wheels?.some(movingPanel)&&(sim.car.type!=='F'||!body.wheels?.some(movingShoulder))){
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
  const distance=position/sim.path.step
  let hit=wallSample(pass,sim,distance,sign,heading)
  if(sim.car.type==='F'&&Math.abs(hit.sine)<.1&&hit.margin-Math.abs(side)<.082&&
    (Math.abs(hit.sine)>=1e-8||Math.abs(hit.taper)>=1e-8)){
    hit=nearestShoulder(sim,body,distance,sign,hit)
  }
  const {sine,cosine,arm,margin,taper,projection}=hit
  let {station,wallOffset}=hit
  const pace=rival?rival.speed:sim.speed*cosine-lateral*sine
  const drift=rival?lateral:sim.speed*sine+lateral*cosine
  const curve=road.curve??0
  const scale=rival?.scale??clamp(1-curve*side,.55,1.45)
  const advance=pace/scale
  const turn=yawRate-curve*((rival?.travelSpeed??pace)/scale)
  const along=pace-yawRate*projection
  const direction=wallOffset===undefined?advance-turn*projection:along
  const clearance=margin-Math.abs(side)
  const touching=clearance<=(rival?0:.04)+1e-8
  if(stationary&&!touching){
    pass.separated=true
    pass.beforeFrame=serial
    return null
  }
  let slope=sign*taper
  const flat=wallOffset===undefined&&!taper&&Math.abs(station)<arm-1e-8
  const parallel=sim.car.type==='F'&&Math.abs(slope)<1e-8&&Math.abs(sine)<1e-8&&
    (wallOffset!==undefined||Math.abs(station)<arm-1e-8)
  if(parallel)station=shoulderStation(sim,body,distance,sign,hit,cosine)
  let paired=parallel&&hit.frontShoulder!==undefined&&hit.rearShoulder!==undefined
  if(paired){
    const rotation=wallOffset===undefined?turn:yawRate
    const normalDrift=drift+slope*along
    const frontLost=sign*(normalDrift+rotation*hit.frontShoulder)< -1e-6
    const rearLost=sign*(normalDrift+rotation*hit.rearShoulder)< -1e-6
    if(frontLost!==rearLost){
      station=frontLost?hit.rearShoulder:hit.frontShoulder
      paired=false
    }
  }else if(hit.faceStart!==undefined&&yawRate&&station===0){
    const inward=sign*(drift+slope*along)
    const rotation=Math.abs(yawRate)*arm
    if(inward-rotation< -1e-6&&(inward+rotation>1e-6||!touching)){
      station=Math.sign(sign*yawRate)*arm
      wallOffset=station>0?hit.faceEnd:hit.faceStart
    }
  }else if(flat&&turn){
    const toward=Math.sign(sign*turn)
    const pressing=turningAnchor(sim.path,distance,hit,toward)
    const releases=sign*(drift+turn*station)< -1e-6
    const shoulder=parallel&&(hit.frontShoulder!==undefined||hit.rearShoulder!==undefined)
    const split=(!shoulder||releases)&&sign*(drift+turn*pressing)>1e-6&&
      sign*(drift+turn*turningAnchor(sim.path,distance,hit,-toward))< -1e-6
    if(releases&&!touching||split)station=pressing
    if(station===pressing&&Math.abs(station)>=arm-1e-8){
      const segment=Math.floor(distance+station/sim.path.step)
      const first=wallDepth(sim.path,segment,sign),last=wallDepth(sim.path,segment+1,sign)
      slope=sign*(first-last)/sim.path.step
    }
  }
  if(parallel&&wallOffset!==undefined){
    if(station===hit.frontShoulder)wallOffset=hit.frontOffset
    else if(station===hit.rearShoulder)wallOffset=hit.rearOffset
    else if(paired)wallOffset=hit.centerOffset
  }
  let motion=hit,sliding,frontSlide,rearSlide
  let surfaceSpeed,frontSurfaceSpeed,rearSurfaceSpeed,frontOffset,rearOffset,rise
  if(paired){
    function tyreSlide(offset,reach,motion){
      return wallMotion(sim,road,hit,position+offset,direction,slope,along,drift+yawRate*reach,motion)
    }
    const front=tyreSlide(hit.frontOffset,hit.frontShoulder,hit.frontMotion??={})
    const rear=tyreSlide(hit.rearOffset,hit.rearShoulder,hit.rearMotion??={})
    const right=projection*cosine
    const frontSpeed=shoulderSpeed(sim.car,hit.leading,hit.frontShoulder*cosine,right,heading,hit.frontMotion,front)
    const rearSpeed=shoulderSpeed(sim.car,hit.trailing,hit.rearShoulder*cosine,right,heading,hit.rearMotion,rear)
    if(station){
      const leading=frontSpeed===rearSpeed?station!==hit.rearShoulder:frontSpeed>rearSpeed
      station=leading?hit.frontShoulder:hit.rearShoulder
      if(wallOffset!==undefined)wallOffset=leading?hit.frontOffset:hit.rearOffset
      motion=leading?hit.frontMotion:hit.rearMotion
      sliding=leading?front:rear
      surfaceSpeed=leading?frontSpeed:rearSpeed
    }else{
      sliding=tyreSlide(hit.centerOffset,0,hit)
      frontOffset=hit.frontOffset;rearOffset=hit.rearOffset
      frontSlide=front;rearSlide=rear
      frontSurfaceSpeed=frontSpeed;rearSurfaceSpeed=rearSpeed
      surfaceSpeed=(frontSpeed+rearSpeed)*.5
    }
  }
  const wallStation=position+(wallOffset??station)
  const sample=wallStation/sim.path.step,knot=Math.round(sample)
  if(Math.abs(sample-knot)*sim.path.step<1e-8)slope=seamSlope(sim,road,hit,knot,direction,station,slope)
  const normal=Math.hypot(1,slope)
  const gap=clearance/normal
  const pressure=clamp((0.082-gap)/0.042)
  if(!pressure){
    pass.separated=true
    return null
  }
  if(touching)pass.separated=false
  else if(serial>pass.beforeFrame&&contact.clock===sim.clock){
    if(hit.serial!==serial||hit.position!==wallStation||hit.beforeFrame!==pass.beforeFrame){
      hit.match=currentWall(pass,body.damage,sim.path,sign,wallStation,position+hit.recordedOffset)
      hit.serial=serial;hit.position=wallStation;hit.beforeFrame=pass.beforeFrame
    }
    if(hit.match!==undefined)pass.separated=!hit.match
  }
  if(pass.separated)return null
  const across=drift+yawRate*station
  const closing=sign*(wallOffset===undefined
    ?drift+slope*advance+turn*(station-slope*projection)
    :across+slope*along)/normal
  if(!touching&&closing< -1e-6){
    pass.separated=true
    return null
  }
  sliding??=wallMotion(sim,road,hit,wallStation,direction,slope,along,across)
  const right=projection*cosine-station*sine,forward=station*cosine+projection*sine
  const pan=clamp(right/sim.car.width*1.74,-0.92,0.92)
  const frontTyre=parallel&&(frontOffset!==undefined||station===hit.frontShoulder)?hit.leading:null
  const rearTyre=parallel&&(rearOffset!==undefined||station===hit.rearShoulder)?hit.trailing:null
  if(surfaceSpeed===undefined){
    const tyre=frontTyre||rearTyre||exposedTyre(sim.car,body,forward,right)
    if(tyre)surfaceSpeed=shoulderSpeed(sim.car,tyre,forward,right,heading,motion,sliding)
    else if(sim.setup&&body.wheels?.length===4){
      rise=panelSpeed(sim,body,{forward,right})
      if(rise)surfaceSpeed=Math.hypot(sliding,rise)
    }
  }
  if(frontTyre&&!rearTyre){
    frontOffset=hit.frontOffset
    frontSurfaceSpeed=surfaceSpeed
  }else if(rearTyre&&!frontTyre){
    rearOffset=hit.rearOffset
    rearSurfaceSpeed=surfaceSpeed
  }
  if(stationary&&Math.max(surfaceSpeed??0,frontSurfaceSpeed??0,rearSurfaceSpeed??0)<1.2){
    pass.separated=true
    pass.beforeFrame=serial
    return null
  }
  return {station,wallOffset,wallStation,projection,sign,pan,sliding,pressure,surfaceSpeed,rise,frontTyre,rearTyre,frontSurfaceSpeed,rearSurfaceSpeed,frontOffset,rearOffset,frontSlide,rearSlide,slope:motion.tangent,normal:motion.normal}
}
