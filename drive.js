import {sampleRaceTraffic} from './race-spotter-sampling.js'
import {assistWindDeceleration,createRaceWind,raceAir,wakeDrift,wakeOffset} from './race-wind.js'
import {recordDraftStep} from './race-draft-review.js'
import {recordSlowZoneStep} from './slow-zone-review.js'
import {shelter as windShelter} from './weather-cover.js'
import {adjacentDuringPass,firstOverlap,samplePlayerAcceleration,cuttingIn,followingPace,oncomingLimit,followingClearance,blockedQueueLane,longitudinalOverhang,trafficLength,cityPreviewEnd,outwardDrift,parallelWallAllowance,taperEntry,lanePreviewStation,laneScale,slowApproachDistance,lateralOverhang,longitudinalReach,movingInLane,withinRoad,openRecoveryLane,recoverySweep,rejoinConflict,speedInLane} from './race-traffic-geometry.js'
import {clamp,wrap,speeds} from './catalog.js'
import {racingLine} from './racing-line.js'
import {chassis,powertrain,engineResistance,contactPatch,canHoldSlope,normalGravity,loadCurve,slopeAt,wetGrip,recordWaterTrail,suspension,antiRoll,wheelRoad,roadProfile,runoffFootprint,groundGrip,rollingResistance,bodyMotion,suspensionPose,tyreCondition,tyreWork,heat,dragPenalty,cornerDamage,footprint,wheelRotation,steerWheels,wheelToe,impactWheels,driveSplit} from './tyres.js'
import {drsZones,drsAllowed,aeroLoads,gt3Wing,speedWing,dragArea} from './aero.js'
import {steeringLock,rearSteerRatio,rearTangent,frontTangent,followHandwheel,steeringResponse,stickResponse,counterSteerGain} from './steering.js'
import {frontDrive,boostFactor} from './transmission.js'
import {brakeCapacity,brakeAxleDemand,dynamicBrakeBias,availableBrakeDeceleration,brakingEfficiency,discDrying} from './brakes.js'
import {powerStorage,resetPower,powerLap,accountPower} from './energy.js'
import {gridPosition} from './grid-position.js'
import {contactPlane} from './road-frame.js'
import {exposedTyre,wallTyre,tyreProjection} from './wheel-contact.js'
import {speedwayWall} from './surface.js'
import {resetReserve,updateReserve} from './drive-reserve.js'
import {advanceCamber} from './dynamics-contact.js'
import {startingFuelOptions} from './race-fuel-start.js'
import {advanceGridFuel,createRaceFuel,refuelRaceFuel} from './race-fuel.js'
import {advanceEngineCooling} from './engine-thermal.js'
import {lappingTraffic,lappingSide} from './lapping-line.js'
import {blueFlagSuppressed,slowQueueActive} from './lapping-flags.js'
import {cautionPace,cautionTarget,cautionDeceleration} from './race-caution.js'
import {createWrongWay,updateWrongWay} from './wrong-way.js'
import {previewHydro,previewWater} from './tyres.js'

const gravity=9.81
const wallOffsetFromEdge=5.48
const wetGripScale=0.73
const raceValue=(value,fallback,min,max)=>Number.isFinite(value)?clamp(Math.round(value),min,max):fallback
const driverPace=[0.827,0.874,0.799,0.902,0.854,0.885,0.816,0.864,0.841]
const driverReaction=[0.34,0.25,0.39,0.18,0.29,0.22,0.37,0.27,0.31]
const steeringRateLimit=speed=>Math.min(2.65,1.07+18/Math.max(6,speed))
function gapOnTrack(distance,length){
  // Keep the half-lap tie and lapped traffic on the original rounding path.
  if(Math.abs(distance)<length*.5)return distance
  return distance-Math.round(distance/length)*length
}

const timeAfterLine=(start,end,line,dt)=>end>start?dt*clamp((end-line)/(end-start)):0
const intact=()=>({front:0,rear:0,left:0,right:0,total:0})
const intactBody=intact()

export function pedalDemand(travel,speed,softness){
  const blend=clamp(1-Math.abs(speed)/8)
  return travel*(1-softness*blend*blend*(3-2*blend)*(1-travel)**2)
}

export function sampleRoad(path,index,ratio,road){
  return interpolateRoad(path,path.get(index),path.get(index+1),ratio,road)
}

function interpolateRoad(path,first,next,ratio,road){
  const acrossX=first.rx+(next.rx-first.rx)*ratio,acrossZ=first.rz+(next.rz-first.rz)*ratio
  const norm=Math.hypot(acrossX,acrossZ)
  road.rx=norm>1e-6?acrossX/norm:first.rx
  road.rz=norm>1e-6?acrossZ/norm:first.rz
  road.yaw=Math.atan2(road.rz,road.rx)
  road.x=first.x+(next.x-first.x)*ratio
  road.y=first.y+(next.y-first.y)*ratio
  road.z=first.z+(next.z-first.z)*ratio
  road.grade=first.grade+(next.grade-first.grade)*ratio
  road.bank=first.bank+(next.bank-first.bank)*ratio
  road.curve=first.curve+(next.curve-first.curve)*ratio
  road.width=(first.width??path.track.width)*(1-ratio)+(next.width??path.track.width)*ratio
  road.wallInsetLeft=(first.wallInsetLeft??0)*(1-ratio)+(next.wallInsetLeft??0)*ratio
  road.wallInsetRight=(first.wallInsetRight??0)*(1-ratio)+(next.wallInsetRight??0)*ratio
  return road
}

function wallLimit(sim,driver,side){
  const road=driver===sim.player?sim.road:driver.road
  if(Math.abs(side)+sim.wallReach<=road.width)return side
  const sign=Math.sign(side),station=driver.distance/sim.path.step
  const index=Math.floor(station)
  const hit=wallClearance(sim.path,sim.car,index,station-index,sign,driver.heading,sim.wallHit)
  return sign*Math.min(Math.abs(side),hit.margin)
}

function projectedClearance(path,index,ratio,sign,field,along,across,offset,flank,result){
  const road=sampleRoad(path,index,ratio,projectedRoad)
  const {wallRows}=result
  let margin=Infinity,station,projection,taper,wallOffset,contactStart,contactEnd,parallelCount=0
  let previous,depth,next,slope,segment
  const reach=Math.abs(along)+Math.abs(offset)
  function contact(first,last,start,end){
    const lower=Math.max(previous,Math.min(first,last)),upper=Math.min(next,Math.max(first,last))
    if(lower>upper)return
    const rate=last===first?0:(end-start)/(last-first)
    const parallel=last!==first&&Math.abs(sign*rate-slope)<1e-10
    let distance=sign*rate>slope?upper:lower
    const lateral=last===first?sign*Math.max(sign*start,sign*end):start+(distance-first)*rate
    const limit=depth+slope*(distance-previous)-sign*lateral
    if(parallel&&upper>lower+1e-10){
      if(limit>margin+1e-8)return
      const joined=parallelCount&&Math.abs(limit-margin)<1e-8&&Math.abs(lower-contactEnd)<1e-8&&Math.abs(slope+taper)<1e-10
      if(!joined){contactStart=lower;parallelCount=0}
      contactEnd=upper
      distance=(contactStart+contactEnd)*.5
      const span=parallelSegments[parallelCount++]??={}
      span.first=previous;span.last=next;span.segment=segment
      let slot=0
      while(parallelSegments[slot].last<distance)slot++
      const wall=parallelSegments[slot]
      wallOffset=(wall.segment-1+(distance-wall.first)/(wall.last-wall.first)-ratio)*path.step
      margin=limit;station=distance;projection=start+(distance-first)*rate;taper=-slope
      return
    }
    if(limit>=margin-1e-10)return
    parallelCount=0
    margin=limit;station=distance;projection=lateral;taper=-slope
    wallOffset=(segment-1+(distance-previous)/(next-previous)-ratio)*path.step
  }
  for(segment=-3;segment<=3;segment++){
    const row=path.get(index+segment),edge=sign*(row.width+wallOffsetFromEdge-row[field])
    const east=row.x+row.rx*edge-road.x,south=row.z+row.rz*edge-road.z
    next=east*road.rz-south*road.rx
    const outer=sign*(east*road.rx+south*road.rz)
    if(wallRows){
      const projection=wallRows[segment+3]??={}
      projection.station=next;projection.margin=outer
      projection.base=row.y-edge*row.bank
    }
    if(next>previous+1e-6&&next>=-reach&&previous<=reach){
      slope=(outer-depth)/(next-previous)
      contact(along-offset,-along-offset,across+flank,-across+flank)
      contact(-along-offset,-along+offset,-across+flank,-across-flank)
      contact(-along+offset,along+offset,-across-flank,across-flank)
      contact(along+offset,along-offset,across-flank,across+flank)
    }
    previous=next;depth=outer
  }
  if(!Number.isFinite(margin))return
  result.margin=margin;result.station=station;result.projection=projection
  result.taper=taper;result.wallOffset=wallOffset
  return result
}

const projectedRoad={}
const parallelSegments=[]

export function wallClearance(path,car,index,ratio,sign,yaw,result={}){
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const cosine=Math.cos(yaw),sine=Math.sin(yaw)
  const halfLength=car.length/2,halfWidth=car.width/2
  const along=cosine*halfLength,across=sine*halfLength
  const offset=sine*halfWidth,flank=cosine*halfWidth
  if(path.track?.id==='US9'||path.track?.id==='US5'&&path.get(index).projectWall===sign){
    const actual=projectedClearance(path,index,ratio,sign,field,along,across,offset,flank,result)
    if(actual)return actual
  }
  let margin=Infinity,taper=0,contactStation=0,contactProjection=0,nearest=-Infinity,farthest=Infinity
  let previousSegment=NaN,from,to
  function wallWidth(segment){
    const row=path.get(index+segment)
    return (row.width??path.track.width)-(row[field]??0)
  }
  function bound(station,projection,edgeTaper){
    const position=ratio+station/path.step,segment=Math.floor(position)
    if(segment!==previousSegment){
      const next=segment+1===previousSegment?from:wallWidth(segment+1)
      from=segment===previousSegment+1?to:wallWidth(segment)
      to=next
      previousSegment=segment
    }
    const limit=from+(to-from)*(position-segment)+wallOffsetFromEdge-sign*projection
    if(limit<margin-1e-8){
      margin=limit
      contactStation=station;contactProjection=projection
      nearest=station;farthest=station
      taper=edgeTaper??(from-to)/path.step
    }else if(Math.abs(limit-margin)<1e-8&&Math.abs(projection-contactProjection+sign*taper*(station-contactStation))<1e-8){
      nearest=Math.min(nearest,station);farthest=Math.max(farthest,station)
      const center=(nearest+farthest)/2
      contactProjection+=sign*taper*(contactStation-center)
      contactStation=center
    }
  }
  function edge(start,first,end,last){
    bound(start,first)
    const lower=Math.min(start,end),upper=Math.max(start,end)
    const knot=Math.floor(ratio+lower/path.step)+1
    for(let station=(knot-ratio)*path.step;station<upper-1e-8;station+=path.step){
      if(station>lower+1e-8){
        const slope=(last-first)/(end-start)
        bound(station,first+slope*(station-start),-sign*slope)
      }
    }
  }
  edge(along-offset,across+flank,-along-offset,-across+flank)
  edge(-along-offset,-across+flank,-along+offset,-across-flank)
  edge(-along+offset,-across-flank,along+offset,across-flank)
  edge(along+offset,across-flank,along-offset,across+flank)
  result.margin=margin;result.taper=taper
  result.station=contactStation;result.projection=contactProjection
  if(result.wallOffset!==undefined)result.wallOffset=undefined
  return result
}

function strikeMirror(sim,damage,side,depth,closing,slide,along,slideForward,paintRise,point){
  const load=clamp(clamp(depth/.09)*.62+clamp(closing/5)*.52+clamp(Math.abs(slide)/35)*.29)
  if(load<=sim.mirrorEdges.threshold)return
  if(!damage.mirrorStrikes)Object.defineProperty(damage,'mirrorStrikes',{value:{}})
  const strike=damage.mirrorStrikes[side]??={firstLoad:load,after:damage.contact?.serial??0,forward:along,slideForward,paintRise,
    lensEast:point.lensEast,lensUp:point.lensUp}
  const {clock}=sim
  if(strike.lastTouch===undefined||clock<strike.lastTouch||clock-strike.lastTouch>=.12||strike.resetSerial!==sim.resetSerial){
    strike.clock=clock;strike.pulse=load;strike.resetSerial=sim.resetSerial
  }else if(clock-strike.clock<=.04)strike.pulse=Math.max(load,strike.pulse)
  strike.lastTouch=clock
  if(load<=strike.load)return
  strike.load=load
  strike.peakAfter=damage.contact?.serial??0
}

function mirrorOutline(sim,body,side){
  const edge=sim.mirrorEdges[side],strike=body.damage.mirrorStrikes?.[side],wear=body.damage.mirrorWear?.[side]
  if(edge?.deflected&&wear?.load>sim.mirrorEdges.threshold&&wear.load>=(strike?.load??0))return edge.deflected(wear)
  if(!edge?.deflected||!strike?.load)return edge
  if(strike.settledLoad===undefined&&strike.resetSerial===sim.resetSerial&&sim.clock-strike.clock<.12)return edge
  if(strike.resetSerial!==sim.resetSerial||sim.clock-strike.clock>=.12)strike.settledLoad=strike.load
  return edge.deflected(strike)
}

function mirrorBarrier(sim,sign,hit,ratio,elapsed,body=sim,index=sim.index,priorHeave=body.heave,priorPitch=body.pitch,priorRoll=body.roll){
  const offset=body===sim?sim.side:body.nextSide
  if(Math.abs(offset)<hit.margin-1.1)return
  sweepMirrorBarrier(sim,sign,hit,ratio,elapsed,body,index,priorHeave,priorPitch,priorRoll,offset)
}

// Mirror sweeps run serially. Only the contact values copied by strikeMirror
// survive a sweep, so both sides and all cars can share the geometry buffers.
function mirrorSweepBuffers(){
  return {suspension:{},pose:{},priorPose:{},first:{},last:{},tip:{},face:{},swept:{},
    startHit:{},endHit:{},edgeHit:{},crownTimes:[],segments:[],segmentPool:[]}
}

function sweepMirrorBarrier(sim,sign,hit,ratio,elapsed,body,index,priorHeave,priorPitch,priorRoll,offset){
  const player=body===sim,absolute=Math.abs(offset)
  const heading=player?sim.yaw-sim.road.yaw:body.nextHeading,cosine=Math.cos(heading),sine=Math.sin(heading)
  const side=cosine>0?sign:-sign,edgePoints=mirrorOutline(sim,body,side)
  if(!edgePoints)return
  const {path}=sim
  const top=speedwayWall(path.track.id)?sign>0?1.244:.921:1.02
  const buffers=sim.mirrorSweep??=mirrorSweepBuffers()
  const {roll,pitch,heave}=player||!elapsed?body:suspensionPose(body,sim.car,sim.setup,buffers.suspension)
  const rollCos=Math.cos(roll),rollSin=Math.sin(roll),pitchCos=Math.cos(pitch),pitchSin=Math.sin(pitch)
  const {pose}=buffers
  pose.station=(index+ratio)*path.step;pose.side=offset;pose.heading=heading
  const centerRow=path.get(index),scale=laneScale(centerRow.curve??0,offset)
  const floor=contactPlane(path,sim.car,pose,scale,0,0,pose)+.008
  const grade=pose.grade*cosine+pose.bank*sine,bank=pose.bank*cosine-pose.grade*sine
  const pitchLevel=1/Math.hypot(1,grade),pitchRise=grade*pitchLevel
  const rollLevel=1/Math.hypot(1,bank*pitchLevel),rollRise=bank*pitchLevel*rollLevel
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const width=point=>(point.width??path.track.width)+wallOffsetFromEdge-(point[field]??0)
  let following,preceding
  function rowAt(knot){
    if(knot===0)return centerRow
    if(knot===1)return following??=path.get(index+1)
    if(knot===-1)return preceding??=path.get(index-1)
    return path.get(index+knot)
  }
  let wallSegments
  if(hit.wallOffset!==undefined){
    // Use the same projected knots as the body contact, including the
    // interpolated road frame at the rival's predicted impact station.
    wallSegments=buffers.segments
    wallSegments.length=0
    for(let segment=1;segment<hit.wallRows.length;segment++){
      const start=hit.wallRows[segment-1],end=hit.wallRows[segment]
      if(!(end.station>start.station+1e-6))continue
      const wall=buffers.segmentPool[wallSegments.length]??={}
      wall.start=start.station;wall.end=end.station;wall.margin=start.margin;wall.base=start.base
      wall.slope=(end.margin-start.margin)/(end.station-start.station)
      wall.grade=(end.base-start.base)/(end.station-start.station)
      wallSegments.push(wall)
    }
  }
  function project(point,result,heave,rollCos,rollSin,pitchCos,pitchSin){
    const local=point.x*rollSin+point.y*rollCos,across=point.x*rollCos-point.y*rollSin
    const up=heave+local*pitchCos-point.z*pitchSin,reach=-point.z*pitchCos-local*pitchSin
    const elevation=up*rollLevel+across*rollRise,right=across*rollLevel-up*rollRise
    const forward=reach*pitchLevel-elevation*pitchRise
    result.tip=point;result.forward=forward;result.right=right
    result.station=forward*cosine-right*sine
    result.reach=right*cosine+forward*sine
    result.outer=absolute+sign*result.reach
    result.height=floor+elevation*pitchLevel+reach*pitchRise
  }
  const changing=elapsed>0&&(heave!==priorHeave||roll!==priorRoll||pitch!==priorPitch)
  const previousPose=buffers.priorPose
  if(changing){
    previousPose.rollCos=Math.cos(priorRoll);previousPose.rollSin=Math.sin(priorRoll)
    previousPose.pitchCos=Math.cos(priorPitch);previousPose.pitchSin=Math.sin(priorPitch)
  }
  function transform(point,result){
    project(point,result,heave,rollCos,rollSin,pitchCos,pitchSin)
    result.travel=longitudinal;result.drift=lateral;result.climb=climb
    if(changing){
      project(point,previousPose,priorHeave,previousPose.rollCos,previousPose.rollSin,previousPose.pitchCos,previousPose.pitchSin)
      const along=result.station-previousPose.station,across=result.reach-previousPose.reach
      result.travel+=(along*turnCos+across*turnSin)/elapsed
      result.drift+=(across*turnCos-along*turnSin)/elapsed
      result.climb+=(result.height-previousPose.height)/elapsed
    }
    if(elapsed>0){
      result.eventStation=NaN
      result.crownWall=undefined
      const outer=result.reach,rewindTravel=elapsed*result.travel
      result.reverse=0
      if(turn){
        result.previous=result.station*turnCos+outer*turnSin-rewindTravel
        const now=result.travel-turn*outer,before=result.travel-turn*(outer*turnCos-result.station*turnSin)
        if(now*before<0)result.reverse=reversalTime(result,now,before,result.travel)
      }else result.previous=result.station-rewindTravel
      const previousOuter=absolute+sign*(outer*turnCos-result.station*turnSin-result.drift*elapsed)
      result.limit=Math.max(result.outer,previousOuter)+(Math.abs(outer)+Math.abs(result.station))*arcAllowance
    }
  }
  const pace=player?sim.speed:body.nextSpeed*cosine+body.sideSpeed*sine
  const drift=player?sim.lat:body.sideSpeed*cosine-body.nextSpeed*sine
  let tip,height,along,impactPace,closing,slide,depth=0
  let {first,last}=buffers
  const tolerance=1e-10
  function accept(wall,intrusion,rise,forward,right,start,end,part,rewind=0,point){
    if(intrusion<=0||intrusion<depth-tolerance)return
    const angle=heading-turn*rewind
    const alongCos=rewind&&turn?Math.cos(angle):cosine,alongSin=rewind&&turn?Math.sin(angle):sine
    const speed=point?point.travel:first.travel+(last.travel-first.travel)*part
    const across=point?point.drift:first.drift+(last.drift-first.drift)*part
    const travel=speed-turn*(right*alongCos+forward*alongSin)
    const approach=sign*(across+turn*(forward*alongCos-right*alongSin))-travel*wall.slope
    if(tip&&intrusion<=depth+tolerance&&approach<=closing)return
    depth=intrusion;height=rise;along=forward
    impactPace=speed*alongCos+across*alongSin-turn*right;closing=approach;slide=travel
    if(part<=0)tip=start
    else if(part>=1)tip=end
    else{
      tip=buffers.tip
      tip.y=start.y+(end.y-start.y)*part
      tip.lensEast=start.lensEast+(end.lensEast-start.lensEast)*part
      tip.lensUp=start.lensUp+(end.lensUp-start.lensUp)*part
    }
  }
  function grazingTurn(wall){
    const slope=wall.slope,constant=sign*last.drift-slope*last.travel
    const projection=sign*last.station+slope*last.reach,perpendicular=sign*last.reach-slope*last.station
    const now=constant+turn*projection
    if(now>=0)return
    const before=constant+turn*(projection*turnCos+perpendicular*turnSin)
    if(before<=0)return
    let time=elapsed*now/(now-before)
    for(let pass=0;pass<2;pass++){
      const sine=Math.sin(turn*time),cosine=Math.cos(turn*time)
      const rate=turn*turn*(perpendicular*cosine-projection*sine)
      if(rate<=1e-10)return
      time=clamp(time-(constant+turn*(projection*cosine+perpendicular*sine))/rate,0,elapsed)
    }
    const sine=Math.sin(turn*time),cosine=Math.cos(turn*time)
    const station=last.station*cosine+last.reach*sine-last.travel*time
    if(station<wall.start-tolerance||station>wall.end+tolerance)return
    const rise=last.height-last.climb*time-wall.base-wall.grade*(station-wall.start)
    if(rise<0||rise>top)return
    const reach=last.reach*cosine-last.station*sine
    const intrusion=absolute+sign*(reach-last.drift*time)-wall.margin-slope*(station-wall.start)
    accept(wall,intrusion,rise,last.forward,last.right,last.tip,last.tip,0,time,last)
  }
  function grazingCrown(wall,level,start,end){
    const length=last.station-first.station,width=last.reach-first.reach
    const advance=last.travel-first.travel,shift=last.drift-first.drift,lift=last.climb-first.climb
    let part,station,intrusion
    function rate(time,cosine,sine){
      const span=length*cosine+width*sine-advance*time,across=width*cosine-length*sine
      const baseline=first.station*cosine+first.reach*sine-first.travel*time
      const change=last.height-first.height-wall.grade*span-lift*time
      if(Math.abs(change)<tolerance)return NaN
      part=(level+wall.base+wall.grade*(baseline-wall.start)+first.climb*time-first.height)/change
      if((part<0?-part:part-1)*Math.abs(change)>tolerance)return NaN
      part=clamp(part)
      const reach=first.reach*cosine-first.station*sine+across*part
      station=baseline+span*part
      const drift=first.drift+part*shift,pace=first.travel+part*advance
      intrusion=absolute+sign*(reach-drift*time)-wall.margin-wall.slope*(station-wall.start)
      const travel=pace-turn*reach
      const slip=(first.climb+lift*part-wall.grade*travel)/change
      return wall.slope*travel-sign*(drift+turn*(station+pace*time))+slip*(sign*(across-shift*time)-wall.slope*span)
    }
    let near=start===0?rate(0,1,0):rate(start,Math.cos(turn*start),Math.sin(turn*start))
    if(!(near>0))return
    let far=end===elapsed?rate(elapsed,turnCos,turnSin):rate(end,Math.cos(turn*end),Math.sin(turn*end))
    if(!(far<0))return
    let time
    for(let pass=0;pass<5;pass++){
      time=start+(end-start)*near/(near-far)
      const speed=rate(time,Math.cos(turn*time),Math.sin(turn*time))
      if(!Number.isFinite(speed))return
      if(Math.abs(speed)<tolerance)break
      if(speed>0){start=time;near=speed}
      else{end=time;far=speed}
    }
    if(station<wall.start-tolerance||station>wall.end+tolerance)return
    const forward=first.forward+(last.forward-first.forward)*part,right=first.right+(last.right-first.right)*part
    accept(wall,intrusion,level,forward,right,first.tip,last.tip,part,time)
  }
  const {crownTimes}=buffers
  crownTimes.length=0
  function sweepTip(wall){
    if(!elapsed)return
    if(turn)grazingTurn(wall)
    const rise=last.height-wall.base-wall.grade*(last.station-wall.start),moving=first.climb||last.climb||wall.grade
    if(moving)heightCrossings(wall,last,rise)
    if(!turn&&!changing||first===last)return
    const other=first.height-wall.base-wall.grade*(first.station-wall.start)
    if(moving)heightCrossings(wall,first,other)
    if(!crownTimes.length){
      if((rise>top)!==(other>top))grazingCrown(wall,top,0,elapsed)
      else if((rise<0)!==(other<0))grazingCrown(wall,0,0,elapsed)
      return
    }
    if(crownTimes.length>1)crownTimes.sort((earlier,later)=>earlier-later)
    let start=0
    for(let interval=0;interval<=crownTimes.length;interval++){
      const end=crownTimes[interval]??elapsed
      if(end>start){
        const mid=(end+start)*.5,cosine=Math.cos(turn*mid),sine=Math.sin(turn*mid)
        const base=wall.base-wall.grade*wall.start
        const lower=first.height-base-first.climb*mid-wall.grade*(first.station*cosine+first.reach*sine-first.travel*mid)
        const upper=last.height-base-last.climb*mid-wall.grade*(last.station*cosine+last.reach*sine-last.travel*mid)
        if((lower>top)!==(upper>top))grazingCrown(wall,top,start,end)
        else if((lower<0)!==(upper<0))grazingCrown(wall,0,start,end)
      }
      start=end
    }
    crownTimes.length=0
  }
  function heightCrossings(wall,point,rise){
    const key=wall.knot??wall
    if(point.crownWall===key){
      if(point.crownFirst)crownTimes.push(point.crownFirst)
      if(point.crownSecond)crownTimes.push(point.crownSecond)
      return
    }
    point.crownWall=key;point.crownFirst=point.crownSecond=0
    const before=point.height-point.climb*elapsed-wall.base-wall.grade*(point.previous-wall.start)
    if(turn&&Math.abs(wall.grade)>1e-10){
      const pace=point.travel-point.climb/wall.grade
      const now=pace-turn*point.reach,past=pace-turn*(point.reach*turnCos-point.station*turnSin)
      if(now*past<0){
        const time=reversalTime(point,now,past,pace)
        const station=point.station*Math.cos(turn*time)+point.reach*Math.sin(turn*time)-time*point.travel
        const pivot=point.height-point.climb*time-wall.base-wall.grade*(station-wall.start)
        heightInterval(wall,point,rise,pivot,0,time)
        heightInterval(wall,point,pivot,before,time,elapsed)
        return
      }
    }
    heightInterval(wall,point,rise,before,0,elapsed)
  }
  function heightInterval(wall,point,rise,before,start,end){
    if((rise>top)===(before>top)&&(rise<0)===(before<0))return
    const level=rise>top||before>top?top:0
    let time=start+(end-start)*(rise-level)/(rise-before)
    let station=point.station-point.travel*time,reach=point.reach
    if(turn){
      const passes=start===0&&end===elapsed?5:9
      for(let pass=0;pass<passes;pass++){
        const sine=Math.sin(turn*time),cosine=Math.cos(turn*time)
        station=point.station*cosine+point.reach*sine-point.travel*time
        reach=point.reach*cosine-point.station*sine
        const gap=point.height-time*point.climb-wall.base-wall.grade*(station-wall.start)-level
        if(Math.abs(gap)<=tolerance)break
        const rate=point.climb-wall.grade*(point.travel-turn*reach)
        if(Math.abs(rate)<1e-10||pass===passes-1)return
        time=clamp(time+gap/rate,start,end)
      }
    }
    if(time<=0||time>=elapsed)return
    if((turn||changing)&&first!==last){
      if(point.crownFirst)point.crownSecond=time
      else point.crownFirst=time
      crownTimes.push(time)
    }
    if(station<wall.start-tolerance||station>wall.end+tolerance)return
    const intrusion=absolute+sign*(reach-point.drift*time)-wall.margin-wall.slope*(station-wall.start)
    accept(wall,intrusion,level,point.forward,point.right,point.tip,point.tip,0,time,point)
  }
  function clip(wall){
    sweepTip(wall)
    const span=last.station-first.station,position=first.station-wall.start
    let enter=0,exit=1
    if(Math.abs(span)>1e-12){
      const start=-position/span,end=(wall.end-first.station)/span
      enter=Math.max(0,Math.min(start,end));exit=Math.min(1,Math.max(start,end))
    }
    const rise=first.height-wall.base-wall.grade*position,change=last.height-first.height-wall.grade*span
    if(Math.abs(change)>1e-12){
      const lower=-rise/change,upper=(top-rise)/change
      enter=Math.max(enter,Math.min(lower,upper));exit=Math.min(exit,Math.max(lower,upper))
    }else if(rise<0||rise>top)return
    if(enter>exit&&(enter-exit)*Math.max(Math.abs(span),Math.abs(change))>tolerance)return
    const rate=last.outer-first.outer-wall.slope*span,part=clamp(rate>0?exit:enter)
    const intrusion=first.outer-wall.margin-wall.slope*position+rate*part
    if(intrusion<=0||intrusion<depth-tolerance)return
    const forward=first.forward+(last.forward-first.forward)*part,right=first.right+(last.right-first.right)*part
    accept(wall,intrusion,rise+change*part,forward,right,first.tip,last.tip,part)
  }
  const rim=edgePoints.rim??edgePoints
  const turn=body.yawRate
  const climb=pace*grade+drift*bank,longitudinal=pace*cosine-drift*sine,lateral=pace*sine+drift*cosine
  const turnCos=elapsed&&turn?Math.cos(elapsed*turn):1,turnSin=elapsed&&turn?Math.sin(elapsed*turn):0
  const arcAllowance=(turn*elapsed)**2/8
  if(rim.bounds&&absolute<hit.margin-.15){
    transform(rim.bounds.center,first)
    const spread=changing?Math.abs(roll-priorRoll)+Math.abs(pitch-priorPitch):0
    const distance=rim.bounds.radius*(1+spread)+Math.abs(turn*elapsed)*Math.hypot(first.forward,first.right)+tolerance
    const rewindTravel=elapsed*first.travel
    const reach=first.outer+distance+Math.max(0,-sign*first.drift*elapsed)
    const lower=first.station-distance-Math.max(0,rewindTravel)
    const upper=first.station+distance-Math.min(0,rewindTravel)
    if(wallSegments){
      let covered=lower,clear=true
      for(const wall of wallSegments){
        if(wall.end<lower||wall.start>upper)continue
        if(wall.start>covered){clear=false;break}
        const nearest=wall.slope>0?Math.max(lower,wall.start):Math.min(upper,wall.end)
        if(wall.margin+wall.slope*(nearest-wall.start)<=reach){clear=false;break}
        covered=Math.max(covered,wall.end)
      }
      if(clear&&covered>=upper)return
    }else{
      const final=Math.ceil(ratio+upper/path.step)
      let clear=true
      for(let knot=Math.floor(ratio+lower/path.step);knot<=final;knot++){
        if(width(rowAt(knot))<=reach){clear=false;break}
      }
      if(clear)return
    }
  }
  const {startHit,endHit,edgeHit,face,swept}=buffers
  face.knot=swept.knot=NaN
  function reversalTime(point,now,before,pace){
    let time=elapsed*now/(now-before)
    for(let pass=0;pass<2;pass++){
      const sine=Math.sin(turn*time),cosine=Math.cos(turn*time)
      const acceleration=turn*turn*(point.station*cosine+point.reach*sine)
      if(Math.abs(acceleration)<1e-9)break
      time=clamp(time-(pace-turn*(point.reach*cosine-point.station*sine))/acceleration,0,elapsed)
    }
    return time
  }
  let recent=0,prior=elapsed
  function crossing(result,part,station){
    const endpoint=part===0?first:part===1?last:null
    if(endpoint&&endpoint.eventStation===station&&endpoint.recent===recent&&endpoint.prior===prior){
      result.time=endpoint.time;result.outer=endpoint.hitOuter;result.height=endpoint.hitHeight
      return
    }
    const position=first.station+(last.station-first.station)*part
    const current=first.current+(last.current-first.current)*part
    const previous=first.past+(last.past-first.past)*part
    const reach=first.reach+(last.reach-first.reach)*part
    const advance=first.travel+(last.travel-first.travel)*part
    const span=current-previous
    let time=Math.abs(span)>1e-12?recent+(prior-recent)*clamp((current-station)/span):recent
    if(turn&&time>recent&&time<prior){
      const passes=first.reverse||last.reverse?7:2
      for(let pass=0;pass<passes;pass++){
        const angle=turn*time,sine=Math.sin(angle),cosine=Math.cos(angle)
        const gap=position*cosine+reach*sine-time*advance-station
        const rate=advance-turn*(reach*cosine-position*sine)
        if(Math.abs(rate)<1e-8||Math.abs(gap)<1e-13)break
        time=clamp(time+gap/rate,recent,prior)
      }
    }
    const outer=turn?reach*Math.cos(turn*time)-position*Math.sin(turn*time):reach
    result.time=time
    result.outer=absolute+sign*(outer-(first.drift+(last.drift-first.drift)*part)*time)
    result.height=first.height+(last.height-first.height)*part-time*(first.climb+(last.climb-first.climb)*part)
    if(endpoint){
      endpoint.eventStation=station;endpoint.recent=recent;endpoint.prior=prior
      endpoint.time=time;endpoint.hitOuter=result.outer;endpoint.hitHeight=result.height
    }
  }
  function crossCorner(wall,station,forward){
    const span=station-wall.start,base=wall.base+wall.grade*span
    const margin=wall.margin+wall.slope*span
    if(Math.max(first.limit,last.limit)<margin+depth-tolerance)return
    const signAlong=forward?1:-1
    const from=signAlong*(first.current-station),to=signAlong*(last.current-station)
    const previous=signAlong*(station-first.past),past=signAlong*(station-last.past)
    if(from<0&&to<0||previous<0&&past<0)return
    let lower=0,upper=1
    if(from<0)lower=from/(from-to)
    else if(to<0)upper=from/(from-to)
    if(previous<0)lower=Math.max(lower,previous/(previous-past))
    else if(past<0)upper=Math.min(upper,previous/(previous-past))
    if(lower>upper)return
    crossing(startHit,lower,station)
    crossing(endHit,upper,station)
    let enter=0,exit=1
    const rise=startHit.height-base,change=endHit.height-startHit.height
    if(Math.abs(change)>1e-12){
      const lower=-rise/change,upper=(top-rise)/change
      enter=Math.max(enter,Math.min(lower,upper));exit=Math.min(exit,Math.max(lower,upper))
    }else if(rise<0||rise>top)return
    if(enter>exit)return
    const clipPart=endHit.outer>startHit.outer?exit:enter
    let part=lower+(upper-lower)*clipPart
    let hit=clipPart===0?startHit:endHit
    if(clipPart>0&&clipPart<1){
      hit=edgeHit
      crossing(hit,part,station)
      if((turn||changing)&&(first.climb||last.climb)){
        const target=base+clamp(rise+change*clipPart,0,top)
        let fromHeight=startHit.height,toHeight=endHit.height
        for(let pass=0;pass<4&&Math.abs(hit.height-target)>tolerance;pass++){
          if((hit.height-target)*(fromHeight-target)>0){lower=part;fromHeight=hit.height}
          else{upper=part;toHeight=hit.height}
          part=lower+(upper-lower)*(target-fromHeight)/(toHeight-fromHeight)
          crossing(hit,part,station)
        }
      }
    }
    const intrusion=hit.outer-margin
    if(intrusion<=0||intrusion<depth-tolerance)return
    const alongEdge=first.forward+(last.forward-first.forward)*part,right=first.right+(last.right-first.right)*part
    accept(wall,intrusion,hit.height-base,alongEdge,right,first.tip,last.tip,part,hit.time)
  }
  function sweep(forward){
    const lower=forward?Math.min(first.past,last.past):Math.min(first.current,last.current)
    const upper=forward?Math.max(first.current,last.current):Math.max(first.past,last.past)
    if(wallSegments){
      for(const wall of wallSegments){
        const station=forward?wall.end:wall.start
        if(station>lower&&station<upper){
          sweepTip(wall)
          crossCorner(wall,station,forward)
        }
      }
      return
    }
    const final=ratio+upper/path.step
    for(let knot=Math.floor(ratio+lower/path.step)+1;knot<final;knot++){
      const segment=forward?knot-1:knot
      if(swept.knot!==segment)sampleFace(swept,segment)
      sweepTip(swept)
      crossCorner(swept,(knot-ratio)*path.step,forward)
    }
  }
  function sweepUntil(time){
    prior=time
    if(time===elapsed){
      first.past=first.previous;last.past=last.previous
    }else{
      const cosine=Math.cos(turn*time),sine=Math.sin(turn*time)
      first.past=first.station*cosine+first.reach*sine-first.travel*time
      last.past=last.station*cosine+last.reach*sine-last.travel*time
    }
    if(first.past<first.current||last.past<last.current)sweep(true)
    if(first.past>first.current||last.past>last.current)sweep(false)
    first.current=first.past;last.current=last.past;recent=time
  }
  function sampleFace(target,knot){
    const row=rowAt(knot),next=rowAt(knot+1)
    const margin=width(row),limit=width(next),base=row.y-sign*margin*row.bank
    target.knot=knot;target.start=(knot-ratio)*path.step;target.end=target.start+path.step
    target.margin=margin;target.base=base;target.slope=(limit-margin)/path.step
    target.grade=(next.y-sign*limit*next.bank-base)/path.step
  }
  if(edgePoints.rim)transform(rim[0],first)
  for(let vertex=edgePoints.rim?1:0;vertex<rim.length;vertex++){
    transform(rim[vertex],last)
    if(!edgePoints.rim)first=last
    if(elapsed>0){
      recent=0;first.current=first.station;last.current=last.station
      if(first.reverse||last.reverse){
        const earlier=Math.min(first.reverse,last.reverse),later=Math.max(first.reverse,last.reverse)
        if(earlier>0&&earlier<elapsed)sweepUntil(earlier)
        if(later>recent&&later<elapsed)sweepUntil(later)
      }
      sweepUntil(elapsed)
    }
    const lower=Math.min(first.station,last.station)-tolerance,upper=Math.max(first.station,last.station)+tolerance
    let projected=false
    if(wallSegments)for(const wall of wallSegments){
      if(lower>wall.end||upper<wall.start)continue
      clip(wall);projected=true
    }
    if(!projected){
      const final=Math.floor(ratio+upper/path.step)
      for(let knot=Math.floor(ratio+lower/path.step);knot<=final;knot++){
        if(face.knot!==knot)sampleFace(face,knot)
        clip(face)
      }
    }
    const reuse=first;first=last;last=reuse
  }
  if(!tip)return
  strikeMirror(sim,body.damage,side,depth,closing,slide,along,-impactPace,height-tip.y,tip)
}

function trafficPose(pose,path,car,vehicle,scale,cosine,sine,body,previous){
  pose.station=vehicle.distance;pose.side=vehicle.side;pose.heading=vehicle.heading
  if(previous){
    pose.grade=previous.grade;pose.bank=previous.bank;pose.floor=previous.ground
  }else pose.floor=contactPlane(path,car,pose,scale,0,0,pose)
  pose.ground=pose.floor
  const grade=pose.grade*cosine+pose.bank*sine,bank=pose.bank*cosine-pose.grade*sine
  const pitchLevel=1/Math.hypot(1,grade),rollLevel=1/Math.hypot(1,bank*pitchLevel)
  const pitchRise=grade*pitchLevel,rollRise=bank*pitchLevel*rollLevel
  const pitchCos=Math.cos(body.pitch),pitchSin=Math.sin(body.pitch),rollCos=Math.cos(body.roll),rollSin=Math.sin(body.roll)
  const fore=pitchLevel*pitchCos-pitchRise*rollLevel*pitchSin
  const side=-rollRise*pitchSin,up=pitchRise*pitchCos+pitchLevel*rollLevel*pitchSin
  const longitudinal=-pitchLevel*pitchSin-pitchRise*rollLevel*pitchCos
  const lateral=-rollRise*pitchCos,vertical=-pitchRise*pitchSin+pitchLevel*rollLevel*pitchCos
  pose.forward=fore;pose.out=side;pose.rise=up
  pose.along=-pitchRise*rollRise*rollCos+longitudinal*rollSin
  pose.right=rollLevel*rollCos+lateral*rollSin
  pose.high=pitchLevel*rollRise*rollCos+vertical*rollSin
  pose.nose=pitchRise*rollRise*rollSin+longitudinal*rollCos
  pose.flank=-rollLevel*rollSin+lateral*rollCos
  pose.height=-pitchLevel*rollRise*rollSin+vertical*rollCos
  pose.shift=-pitchRise*rollLevel*body.heave
  pose.offset=-rollRise*body.heave
  pose.floor+=pitchLevel*rollLevel*body.heave
  return pose
}

function priorMirrorPose(vehicle,heave,pitch,roll){
  const pose=vehicle.priorMirrorPose??={}
  pose.heave=heave;pose.pitch=pitch;pose.roll=roll
}

function mirrorTraffic(sim,rival,vehicle,scale,gap,offset,firstCos,firstSin,nextCos,nextSin,elapsed,opposite){
  const {car,path}=sim
  const side=gap*nextSin-offset*nextCos>0?1:-1
  const edge=mirrorOutline(sim,vehicle,side)
  if(!edge?.length)return
  const body=vehicle===sim.player?sim:vehicle,other=rival===sim.player?sim:rival
  const half=car.width*.5,nose=car.length*.5
  const rollCos=Math.cos(body.roll),rollSin=Math.sin(body.roll),pitchCos=Math.cos(body.pitch),pitchSin=Math.sin(body.pitch)
  const rim=edge.rim??edge,{center,radius}=rim.bounds??edge.bounds
  const mid=-center.z*pitchCos-(center.x*rollSin+center.y*rollCos)*pitchSin
  const lateralMid=center.x*rollCos-center.y*rollSin
  const ahead=mid*nextCos-lateralMid*nextSin+gap,away=mid*nextSin+lateralMid*nextCos+offset
  const profile=sim.mirrorEdges.traffic
  const period=elapsed>0&&profile.sweep?elapsed:0
  const pace=rival.speed-vehicle.speed,drift=rival.sideSpeed-vehicle.sideSpeed
  const travel=period*(Math.abs(pace*firstCos+drift*firstSin)+Math.abs(body.yawRate)*(Math.abs(mid)+Math.abs(lateralMid)+radius)+Math.abs(other.yawRate)*(half+.18+radius))
  const driftRange=period*(Math.abs(drift*firstCos-pace*firstSin)+Math.abs(body.yawRate)*(Math.abs(mid)+Math.abs(lateralMid)+radius)+Math.abs(other.yawRate)*(nose+.18+radius))
  if(Math.abs(ahead*firstCos+away*firstSin)>nose+.18+radius+travel||Math.abs(away*firstCos-ahead*firstSin)>half+.18+radius+driftRange)return
  const buffers=sim.mirrorPair??={source:{},target:{},priorSource:{},priorTarget:{},hit:{},previous:{},touch:{},lens:{}}
  const source=opposite?.target??trafficPose(buffers.source,path,car,vehicle,scale,nextCos,nextSin,body)
  const target=opposite?.source??trafficPose(buffers.target,path,car,rival,scale,firstCos,firstSin,other)
  const climb=target.grade*rival.speed+target.bank*rival.sideSpeed-source.grade*vehicle.speed-source.bank*vehicle.sideSpeed
  const priorSource=period&&vehicle.priorMirrorPose
    ?opposite?.priorTarget??trafficPose(buffers.priorSource,path,car,vehicle,scale,nextCos,nextSin,vehicle.priorMirrorPose,source):source
  const priorTarget=period&&rival.priorMirrorPose
    ?opposite?.priorSource??trafficPose(buffers.priorTarget,path,car,rival,scale,firstCos,firstSin,rival.priorMirrorPose,target):target
  const {hit,previous,lens}=buffers
  hit.depth=0
  let touch
  for(let index=0;index<rim.length;index++){
    const point=rim[index]
    const reach=source.offset-point.z*source.out+point.x*source.right+point.y*source.flank
    const along=source.shift-point.z*source.forward+point.x*source.along+point.y*source.nose
    const forward=along*nextCos-reach*nextSin,right=along*nextSin+reach*nextCos
    const relativeAlong=(forward+gap)*firstCos+(right+offset)*firstSin-target.shift
    const relativeAcross=(right+offset)*firstCos-(forward+gap)*firstSin-target.offset
    const rise=body.heave+(point.x*rollSin+point.y*rollCos)*pitchCos-point.z*pitchSin
    const level=source.floor-target.floor-point.z*source.rise+point.x*source.high+point.y*source.height
    const station=relativeAlong*target.forward+relativeAcross*target.out+level*target.rise
    const lateral=relativeAlong*target.along+relativeAcross*target.right+level*target.high
    const height=relativeAlong*target.nose+relativeAcross*target.flank+level*target.height
    const speed=pace+body.yawRate*right-other.yawRate*(right+offset)
    const slide=drift-body.yawRate*forward+other.yawRate*(forward+gap)
    const relativePace=speed*firstCos+slide*firstSin,relativeDrift=slide*firstCos-speed*firstSin
    let localPace=relativePace*target.forward+relativeDrift*target.out+climb*target.rise
    let localDrift=relativePace*target.along+relativeDrift*target.right+climb*target.high
    let contact=false
    if(period){
      const previousReach=priorSource.offset-point.z*priorSource.out+point.x*priorSource.right+point.y*priorSource.flank
      const previousAlong=priorSource.shift-point.z*priorSource.forward+point.x*priorSource.along+point.y*priorSource.nose
      const previousForward=previousAlong*nextCos-previousReach*nextSin+gap+speed*period
      const previousRight=previousAlong*nextSin+previousReach*nextCos+offset+slide*period
      const near=previousForward*firstCos+previousRight*firstSin-priorTarget.shift
      const across=previousRight*firstCos-previousForward*firstSin-priorTarget.offset
      const up=priorSource.floor-priorTarget.floor-point.z*priorSource.rise+point.x*priorSource.high+point.y*priorSource.height+climb*period
      const advance=near*priorTarget.forward+across*priorTarget.out+up*priorTarget.rise-station
      const shift=near*priorTarget.along+across*priorTarget.right+up*priorTarget.high-lateral
      const lift=near*priorTarget.nose+across*priorTarget.flank+up*priorTarget.height-height
      if(index===0||point!==rim[0])contact=profile.sweep(station,height,lateral,advance,lift,shift,hit)
      localPace=advance/period;localDrift=shift/period
    }else{
      const outside=profile(station,height,lateral)
      const end=nose-Math.abs(station),flank=outside-Math.abs(lateral)
      const penetration=Math.min(end,flank)
      if(penetration>hit.depth){
        hit.depth=penetration;hit.normal=end<flank?Math.sign(station):0;hit.side=end<flank?0:Math.sign(lateral)
        contact=true
      }
    }
    const forwardSpeed=speed*nextCos+slide*nextSin,paintRise=rise-point.y
    if(contact){
      touch=buffers.touch
      touch.point=point;touch.along=along;touch.rise=paintRise
      touch.localPace=localPace;touch.localDrift=localDrift;touch.forward=forwardSpeed
    }
    if(!edge.rim||!profile.sweep)continue
    if(index&&profile.sweep(previous.station,previous.height,previous.lateral,station-previous.station,height-previous.height,lateral-previous.lateral,hit)){
      const {part}=hit
      lens.lensEast=previous.point.lensEast+(point.lensEast-previous.point.lensEast)*part
      lens.lensUp=previous.point.lensUp+(point.lensUp-previous.point.lensUp)*part
      touch=buffers.touch
      touch.point=lens
      touch.along=previous.along+(along-previous.along)*part
      touch.rise=previous.rise+(paintRise-previous.rise)*part
      touch.localPace=previous.localPace+(localPace-previous.localPace)*part
      touch.localDrift=previous.localDrift+(localDrift-previous.localDrift)*part
      touch.forward=previous.forward+(forwardSpeed-previous.forward)*part
    }
    previous.station=station;previous.height=height;previous.lateral=lateral
    previous.point=point;previous.along=along;previous.rise=paintRise
    previous.localPace=localPace;previous.localDrift=localDrift;previous.forward=forwardSpeed
  }
  if(touch){
    const closing=touch.localPace*hit.normal+touch.localDrift*hit.side,slide=touch.localPace*hit.side-touch.localDrift*hit.normal
    strikeMirror(sim,vehicle.damage,side,hit.depth,closing,slide,touch.along,touch.forward,touch.rise,touch.point)
  }
  return buffers
}

function rivalWall(sim,rival,moved,dt){
  const {path,car,settings}=sim
  const sign=Math.sign(moved)
  const station=(rival.distance+rival.nextSpeed*dt/rival.scale)/path.step
  const index=Math.floor(station),heading=rival.nextHeading
  const hit=wallClearance(path,car,index,station-index,sign,heading,sim.wallHit)
  if(settings.damage!==false&&sim.mirrorEdges)mirrorBarrier(sim,sign,hit,station-index,dt,rival,index)
  const {margin,taper}=hit
  if(Math.abs(moved)<=margin+1e-8)return
  rival.nextSide=sign*margin
  const normalRight=sign/Math.sqrt(1+taper*taper),normalForward=taper*Math.abs(normalRight)
  const closing=rival.nextSpeed*normalForward+rival.sideSpeed*normalRight
  if(closing<=0)return
  const sliding=rival.nextSpeed*normalRight-rival.sideSpeed*normalForward
  const {push,scrape}=contactImpulse(sim.impulse,1.16*closing,sliding,0,0,1,settings.wet?0.16:0.24)
  const cosine=Math.cos(heading),sine=Math.sin(heading)
  const localForward=normalForward*cosine+normalRight*sine,localRight=normalRight*cosine-normalForward*sine
  recordWall(car,rival,hit,heading,closing,rival.nextSpeed*cosine+rival.sideSpeed*sine,rival.sideSpeed*cosine-rival.nextSpeed*sine,localForward,localRight,station*path.step,sign,sim.clock,sim)
  rival.nextSpeed=Math.max(0,rival.nextSpeed-push*normalForward-scrape*normalRight)
  rival.sideSpeed-=push*normalRight-scrape*normalForward
  rival.nextHeading=Math.atan2(rival.sideSpeed,Math.max(12,rival.nextSpeed))
  if(settings.damage!==false)dent(car,rival.damage,closing,localForward,localRight,sim.mirrorEdges)
}

function runoffSpeed(sim,rival,station,yieldLane,deceleration,inwardRate,inward){
  const {side,speed,scale}=rival
  const {car,path}=sim
  const field=side<0?'wallInsetLeft':'wallInsetRight'
  const drift=outwardDrift(Math.sign(side)*rival.sideSpeed,inwardRate)
  const buffer=.45
  const outside=Math.abs(side)+car.width/2+rival.extraWidth+buffer+drift
  const currentWall=rival.road.width+wallOffsetFromEdge-(rival.road[field]??0)
  const allowance=parallelWallAllowance(outside-currentWall,buffer,drift,yieldLane,inward)
  const reach=longitudinalReach(car,rival.headingSin,rival.headingCos)
  const look=Math.min(120,car.length+speed*1.4+speed*speed/(2*deceleration))
  let limit=allowance>0?2.2:Infinity,distance=0,previous=scale
  let shift=outside-currentWall-allowance
  const base=Math.floor(station)
  for(let index=base+1;distance<look;index++){
    const ahead=path.get(index)
    const next=laneScale(ahead.curve??0,side)
    const step=index===base+1?(index-station)*path.step:path.step
    const start=distance,previousShift=shift
    distance+=step*(previous+next)*.5
    previous=next
    const wall=(ahead.width??path.track.width)+wallOffsetFromEdge-(ahead[field]??0)
    shift=outside-wall-allowance
    if(shift<=1e-8)continue
    const entry=taperEntry(previousShift,shift,start,distance)
    if(entry>=look)break
    // The nose must be clear when the wall first narrows. Use the full
    // interval for the sideways move needed by the end of the taper.
    const space=Math.max(0,distance-reach)
    const time=shift/2.65+0.55
    const approach=yieldLane?0:space/time
    const stopping=Math.sqrt(2*deceleration*Math.max(0,entry-reach))
    limit=Math.min(limit,approach,stopping)
    if(limit===0)break
  }
  return limit
}

function laneRoom(path,index,width,car,rival,station){
  let half=Math.min(width,path.get(index+5).width??width)
  if(path.track.city){
    const look=Math.min(110,car.length+1.8*rival.speed)
    const preview=rival.wallPreview??={}
    const end=cityPreviewEnd(path,station,rival.side,look,preview)
    // Cached wall clearances depend only on the first and last route samples.
    if(preview.index!==index||preview.end!==end){
      let limit=Infinity,relative=Infinity
      for(let offset=1;offset<=end;offset++){
        const point=path.get(index+offset)
        const inset=Math.max(point.wallInsetLeft??0,point.wallInsetRight??0)
        if(point.width==null)relative=Math.min(relative,-inset)
        else limit=Math.min(limit,point.width+wallOffsetFromEdge-inset-0.22)
      }
      preview.index=index
      preview.end=end
      preview.limit=limit
      preview.relative=relative
    }
    const inset=Math.max(rival.road.wallInsetLeft??0,rival.road.wallInsetRight??0)
    half=Math.min(half,preview.limit,width+wallOffsetFromEdge+Math.min(-inset,preview.relative)-0.22)
  }
  return Math.max(0.25,half-car.width/2-rival.extraWidth-0.38)
}

function referenceSpeed(sim,station,base=Math.floor(station),index=wrap(base,sim.path.count)){
  const ratio=station-base
  const start=sim.limits[index]
  const end=sim.limits[index+1===sim.path.count?0:index+1]
  return start+(end-start)*ratio
}

function slowLimit(distance,deceleration){
  if(!Number.isFinite(distance))return Infinity
  return Math.sqrt((79/3.6)**2+2*deceleration*Math.max(0,distance-5))
}

function brakeAssist(sim,dt,off,grade){
  const {settings,car,wheels,path,road,speed}=sim
  sim.assistThrottle=1
  if(!settings.assist||off||speed<1||Math.cos(sim.yaw-road.yaw)<0.5)return 0
  let grip=0,load=0
  const efficiency=brakingEfficiency(sim.setup.brakes,wheels)
  for(const wheel of wheels){
    load+=wheel.load
    grip+=wheel.load*tyreCondition(wheel,sim.setup.optimum,settings)*(1-wheel.hydro)
  }
  const available=load?clamp(grip/load,0.2,1):0.2
  const scale=0.905*Math.sqrt(available)*(settings.damage===false?1:1-sim.damage.total*0.119)
  const station=sim.progress/path.step
  const zone=sim.slowZoneDistance?.(sim.progress)??Infinity
  const finish=settings.race?sim.raceLaps*path.track.length:Infinity
  const distance=slowApproachDistance(path,sim.progress,sim.side,zone,finish)
  const slowingRate=(settings.wet?3.4:4.8)*efficiency*available
  const flag=sim.cautionAt?.(sim.progress,speed,sim.clock)
  const free=referenceSpeed(sim,station)*scale
  // Preserve a gradual speed reduction when the flag changes. A slower
  // corner or an explicit slow zone can still request stronger braking.
  const ramp=flag?Math.max(cautionTarget(flag,free),speed-.1-cautionDeceleration(flag)/3.6):Infinity
  const target=Math.min(free,ramp,slowLimit(distance,slowingRate))
  const horizon=Math.max(3,speed*0.22)
  const upcoming=Math.min(referenceSpeed(sim,lanePreviewStation(path,station,sim.side,horizon))*scale,ramp,slowLimit(distance-horizon,slowingRate))
  const slowing=Math.max(0,(target**2-upcoming**2)/(2*horizon))
  const approach=clamp(1+(speed-target)/1.5)
  const windDelta=sim.wind?assistWindDeceleration(sim.windLoad,speed,dragArea(sim.setup,sim),car.mass,sim.draft):0
  const demand=approach*(slowing-gravity*grade-windDelta)+(speed-target-0.1)*3.6
  sim.assistThrottle=clamp(-demand/5.4)
  const normal=sim.normalGravity+sim.downforce/car.mass
  const response=normal*car.grip*sim.setup.longitudinalGrip*sim.setup.brakingGrip*efficiency*1.09
  const requested=clamp(demand/Math.max(1,response))
  const rate=requested>sim.assistBrake?8:12
  return sim.assistBrake+clamp(requested-sim.assistBrake,-dt*rate,dt*rate)
}

function launchSteer(sim,input,limit,dt){
  if(!sim.launchTime)return 0
  const {road,car,speed,side}=sim
  if(!sim.settings.stability||input.wheelSteer||input.steerNeutral||Math.abs(input.steer||0)>0.04||input.hand||input.handTravel>=0.045||speed<0||speed>32){
    sim.launchTime=0
    return 0
  }
  if(sim.reversing||speed===0&&!input.throttle)return 0
  if(speed>0.25)sim.launchTime=Math.max(0,sim.launchTime-dt)
  const gain=clamp(sim.launchTime)*clamp((32-speed)/9)
  const angle=Math.sin(road.yaw-sim.yaw)
  const look=Math.max(5,speed*0.69)
  const curve=road.curve+2*(angle-(side-sim.launchSide)/look)/look
  const correction=Math.atan(curve*car.base)-sim.lat*0.035
  return gain*clamp(correction,-Math.min(0.065,limit),Math.min(0.065,limit))
}

// One driver at a time consumes these gaps. Actual positions advance only
// after the entire field has picked its speed and lane for this step.
function wake(traffic,driver,car,length,curve,response,gaps){
  let strongest=0
  const drafting=driver.speed>12
  // Only the rivals need the gap table for lane planning. Below drafting speed
  // the player simply loses the previous wake at the usual response rate.
  if(!drafting&&!gaps){
    const previous=driver.draft||0
    return previous+(0-previous)*response
  }
  for(let slot=0;slot<traffic.length;slot++){
    const leader=traffic[slot]
    if(leader===driver)continue
    const gap=gapOnTrack(leader.distance-driver.distance,length)
    if(gaps)gaps[slot]=gap
    if(!drafting||leader.speed<=12)continue
    if(gap<car.length*0.78||gap>115)continue
    const width=car.width*0.86+gap*0.012
    let offset=leader.side-driver.side-curve*gap*gap*0.37
    if(leader.wakeDrift||driver.wakeDrift)offset+=wakeOffset(leader.wakeDrift??0,driver.wakeDrift??0,gap,car.length)
    const coverage=clamp(1-(offset/width)**2)
    if(coverage===0)continue
    const speed=clamp((Math.min(driver.speed,leader.speed)-12)/33)
    const orientation=clamp(Math.cos(leader.heading-driver.heading))
    const strength=coverage*speed*orientation*Math.exp(-Math.max(0,gap-car.length)/39)
    strongest=Math.max(strongest,strength)
  }
  return (driver.draft||0)+(strongest-(driver.draft||0))*response
}

function recordContact(damage,forward,right,speed,wall){
  if(!damage.contact)Object.defineProperty(damage,'contact',{writable:true})
  else{
    if(!damage.priorContacts)Object.defineProperty(damage,'priorContacts',{value:[]})
    const {front,rear,left,right:flank,contact,priorContacts}=damage
    if(priorContacts.length===3)priorContacts.shift()
    priorContacts.push({front,rear,left,right:flank,total:damage.total,corners:damage.corners?.slice(),contact})
  }
  damage.contact={serial:(damage.contact?.serial??0)+1,forward,right,speed,wall}
  if(damage.mirrorStrikes){
    const peaks=damage.mirrorStrikes
    damage.contact.mirrorLoad={[-1]:peaks[-1]?.load,1:peaks[1]?.load}
  }
}

function impactWheel(wheel){
  const {front,side,offset,steer,camber,radius,rollingRadius,tyreWidth,bump,bumpVelocity,rotationRate,rimSpeed,handLocked}=wheel
  return {front,side,offset,steer,camber,radius,rollingRadius,tyreWidth,bump,bumpVelocity,rotationRate,rimSpeed,handLocked}
}

function recordImpactState(sim,body,contact){
  const {wheels}=body
  if(wheels?.length!==4)return
  const {car,settings}=sim
  const {pose,forward,right}=contact
  const rise=sim.setup?panelSpeed(sim,body,contact):0
  const snapshot=contact.snapshot={rise,depth:0,flux:0}
  if(settings.wet){
    const front=clamp(.5+forward/car.base),speed=Math.hypot(pose.pace,pose.drift)
    if(sim.path?.track?.id==='MC')snapshot.spraySources=[]
    for(const wheel of wheels){
      if(!(wheel.load>0)||wheel.airborne||!wheel.water)continue
      const across=right?clamp(.5+.5*right/wheel.offset):.5
      const depth=across*(wheel.front?front:1-front)*wheel.water
      const flux=depth*(wheel.treadWidth??.27)*speed*Math.min(1,Math.sqrt(wheel.load/wheel.staticLoad))
      snapshot.depth+=depth
      snapshot.flux+=flux
      if(snapshot.spraySources&&flux>0){
        const station=wheel.waterStation??(pose.station+wheel.arm*Math.cos(pose.heading)-wheel.offset*Math.sin(pose.heading))
        snapshot.spraySources.push({station,flux})
      }
    }
  }
  if(car.type!=='F'||contact.tyreFirst===false||!right)return
  if(!contact.wall){
    const front=wheels[0].bumpVelocity-wheels[0].velocity+wheels[1].bumpVelocity-wheels[1].velocity
    const rear=wheels[2].bumpVelocity-wheels[2].velocity+wheels[3].bumpVelocity-wheels[3].velocity
    snapshot.pitchRate=(front-rear)/(2*car.base)
  }
  const side=right>0?1:0
  snapshot.wheels=[null,null,null,null]
  snapshot.wheels[side]=impactWheel(wheels[side])
  snapshot.wheels[side+2]=impactWheel(wheels[side+2])
}

function recordWall(car,body,hit,heading,closing,speed,lateral,normalForward,normalRight,distance,side,clock,sim){
  const {damage,yawRate,heave,pitch,roll}=body
  const cosine=Math.cos(heading),sine=Math.sin(heading)
  recordContact(damage,hit.station*cosine+hit.projection*sine,hit.projection*cosine-hit.station*sine,closing,true)
  damage.contact.clock=clock
  damage.contact.pose={heave,pitch,roll,wallStation:distance+(hit.wallOffset??hit.station),side,station:distance,centerSide:body.side,
    heading,yaw:body.road.yaw+heading,yawRate,pace:speed,drift:lateral}
  damage.contact.slideForward=yawRate*damage.contact.right-speed
  damage.contact.slideRight=-yawRate*damage.contact.forward-lateral
  damage.contact.normalForward=normalForward
  damage.contact.normalRight=normalRight
  if(car.type==='F')damage.contact.tyreFirst=!!wallTyre(car,body,damage.contact.forward,damage.contact.right)
  recordImpactState(sim,body,damage.contact)
}

function vehiclePoint(point,car,cosine,sine,along,across){
  const length=car.length/2,width=car.width/2
  const forward=along*cosine+across*sine,right=across*cosine-along*sine
  point.forward=Math.abs(forward)>1e-7?Math.sign(forward)*length:0
  point.right=Math.abs(right)>1e-7?Math.sign(right)*width:0
  return point
}

function recordVehicle(car,damage,point,opposite,gap,side,cosine,sine,closing){
  const {forward,right}=point
  const share=opposite.forward&&opposite.right?1:0.5
  const nose=forward||clamp((gap*cosine+side*sine)*share,-car.length/2,car.length/2)
  const flank=right||clamp((side*cosine-gap*sine)*share,-car.width/2,car.width/2)
  recordContact(damage,nose,flank,closing,false)
}

function contactSlide(contact,paintColor,along,across,cosine,sine){
  contact.paintColor=paintColor
  contact.slideForward=along*cosine+across*sine
  contact.slideRight=across*cosine-along*sine
}

function panelRise(path,car,point,scale,along,across){
  const {pose,forward,right}=point
  return contactPlane(path,car,pose,scale,along,across,pose)+pose.heave+pose.pitch*forward+pose.roll*right
}

export function panelSpeed({car,setup},{wheels},{forward,right}){
  const leftFront=wheels[0].bumpVelocity-wheels[0].velocity
  const rightFront=wheels[1].bumpVelocity-wheels[1].velocity
  const leftRear=wheels[2].bumpVelocity-wheels[2].velocity
  const rightRear=wheels[3].bumpVelocity-wheels[3].velocity
  const lift=(leftFront+rightFront+leftRear+rightRear)*.25
  const tilt=(leftFront+rightFront-leftRear-rightRear)/(2*car.base)
  const bank=(rightFront-leftFront+rightRear-leftRear)/(setup.trackFront+setup.trackRear)
  return lift+tilt*forward+bank*right
}

function tyreContact(car,hit,opposite,wheels,alignment,gap,across,cosine,sine){
  if(alignment<.94||Math.abs(hit.right)<car.width*.49||Math.abs(opposite.right)<car.width*.49)return
  const side=opposite.right<0?0:1,axle=car.base*.5
  const pose=opposite.pose,heading=pose.heading-hit.pose.heading
  const skew=Math.sin(heading)
  let project,strongest=0
  for(let index=side;index<4;index+=2){
    const wheel=wheels[index],radius=wheel.radius
    const spin=Math.abs(wheel.rimSpeed)
    if(!radius||!wheel.rollingRadius||spin<2&&car.type!=='F')continue
    project??=tyreProjection(opposite,hit,gap*cosine+across*sine,across*cosine-gap*sine)
    const offset=wheel.front?axle:-axle
    const steer=heading+wheel.steer
    const forwardAxis=wheel.side*Math.sin(steer)
    const shoulder=wheel.tyreWidth*.5*Math.cos(wheel.camber)
    const deck=clamp(pose.deckTwist*wheel.offset*(wheel.front?1:-1),-.085,.085)
    const {axis,hub}=project(wheel,offset,wheel.rollingRadius+wheel.bump+deck)
    const foreBias=-axis.forward,upBias=-axis.up
    const center=hub.forward+axis.forward*wheel.tyreWidth*.5
    const clearance=car.length*.5-Math.abs(center)
    if(clearance<radius*.5)continue
    const contactDepth=wheel.side*(hub.right+axis.right*wheel.tyreWidth*.5-hit.right)
    const inset=-contactDepth-.88*radius*Math.hypot(foreBias,upBias)
    const travel=center-hit.forward
    const arm=(offset-opposite.forward)*alignment-(wheel.offset-opposite.right)*skew-shoulder*forwardAxis
    const closing=wheel.side*(hit.slideRight+pose.yawRate*arm-hit.pose.yawRate*travel)
    if(car.type==='F'&&inset<.09&&closing>0)hit.tyreFirst=opposite.tyreFirst=true
    if(spin<2||Math.abs(Math.abs(center)-axle)<radius*1.24)continue
    const pressure=clamp((closing-1.85)/6)*clamp((.09-inset)/.065)*clamp((spin-2)/17)
    const coverage=pressure*clamp(clearance/radius)
    if(coverage<=strongest)continue
    const depth=clamp(.045+clamp((closing-1.85)*.019,0,.138)+contactDepth,-.12,.23)
    const height=hub.up+axis.up*wheel.tyreWidth*.5
    const lateralArm=(offset-opposite.forward)*skew+(wheel.offset-opposite.right)*alignment+wheel.side*shoulder*Math.cos(steer)
    const sweep=clamp((hit.slideForward-pose.yawRate*lateralArm)*.012,-.085,.085)
    const dirt=clamp(wheel.dirt),water=clamp(wheel.water*1.4)
    hit.rubber={forward:center,height,radius,pressure,foreBias,upBias,sweep,dirt,water,depth}
    strongest=coverage
  }
}

function relativeSlide(rival,other,nextRate,along,across,firstCos,firstSin,nextCos,nextSin){
  const first=rival.damage.contact,next=other.damage.contact
  const firstRate=rival.yawRate
  const forward=along-firstRate*(first.forward*firstSin+first.right*firstCos)+nextRate*(next.forward*nextSin+next.right*nextCos)
  const right=across+firstRate*(first.forward*firstCos-first.right*firstSin)-nextRate*(next.forward*nextCos-next.right*nextSin)
  contactSlide(first,other.paintColor,-forward,-right,firstCos,firstSin)
  contactSlide(next,rival.paintColor,forward,right,nextCos,nextSin)
}

function dent(car,damage,delta,forward,across,mirrors){
  if(delta<=1.85)return
  const energy=((delta-1.85)/17.2)**1.65
  const nose=forward>=0?'front':'rear',flank=across>=0?'right':'left'
  damage[nose]=clamp(1-(1-damage[nose])*Math.exp(-energy*forward*forward))
  const sideResponse=Math.exp(-energy*across*across)
  damage.contact.sideShock=Math.sign(across)*(1-sideResponse)
  damage[flank]=clamp(1-(1-damage[flank])*sideResponse)
  mirrors?.transfer?.(damage,car.base)
  damage.total=clamp(1-(1-damage.front)*(1-damage.rear)*(1-damage.left)*(1-damage.right))
  if(!damage.corners)Object.defineProperty(damage,'corners',{value:[0,0,0,0]})
  const front=clamp(0.5+damage.contact.forward/car.base)
  const right=clamp(0.5+damage.contact.right/car.width)
  const strike=energy*(0.43+0.77*across*across)
  for(let index=0;index<4;index++){
    const exposure=(index<2?front:1-front)*(index%2?right:1-right)
    damage.corners[index]=1-(1-damage.corners[index])*Math.exp(-strike*exposure)
  }
}

function contactImpulse(result,rebound,sliding,normalArm,tangentArm,movingBodies,friction){
  const normalResponse=movingBodies+normalArm*normalArm,tangentResponse=movingBodies+tangentArm*tangentArm
  const coupling=normalArm*tangentArm
  const determinant=movingBodies*(normalResponse+tangentResponse-movingBodies)
  let push=(rebound*tangentResponse-sliding*coupling)/determinant
  let scrape=(sliding*normalResponse-rebound*coupling)/determinant
  if(Math.abs(scrape)>friction*push){
    const slidingRatio=Math.sign(scrape)*friction
    push=rebound/(normalResponse+coupling*slidingRatio)
    scrape=push*slidingRatio
  }
  result.push=push;result.scrape=scrape
  return result
}

function wallContact(sim,sign,sine,cosine,extent,hit){
  const {car,setup,settings}=sim
  const normalForward=sign*sine,normalRight=sign*cosine
  const inertiaRadius=Math.sqrt(setup.inertia/car.mass)
  const corner=(car.length*Math.abs(cosine)-car.width*Math.abs(sine))*0.5
  const leverage=corner*Math.tanh(24*sine*cosine)
  const normalArm=0.3*Math.tanh(leverage/inertiaRadius)
  const tangentArm=-extent/inertiaRadius
  const rotation=sim.yawRate*inertiaRadius
  const closing=sim.speed*normalForward+sim.lat*normalRight+rotation*normalArm
  if(closing<=0)return
  const sliding=sim.speed*normalRight-sim.lat*normalForward+rotation*tangentArm
  const restitution=0.12+0.045*Math.exp(-closing/17)
  const {push,scrape}=contactImpulse(sim.impulse,(1+restitution)*closing,sliding,normalArm,tangentArm,1,settings.wet?0.16:0.24)
  recordWall(car,sim,hit,sim.yaw-sim.road.yaw,closing,sim.speed,sim.lat,normalForward,normalRight,sim.progress,sign,sim.clock,sim)
  sim.speed-=push*normalForward+scrape*normalRight
  sim.lat-=push*normalRight-scrape*normalForward
  sim.yawRate-=(normalArm*push+tangentArm*scrape)/inertiaRadius
  impactWheels(sim)
  sim.impact=Math.max(sim.impact,clamp(closing/10))
  if(settings.damage!==false)dent(car,sim.damage,closing,normalForward,normalRight,sim.mirrorEdges)
}

function impactPose(station,side,heading,{heave,pitch,roll,road},yawRate,pace,drift){
  return {station,side,heading,heave,pitch,roll,yawRate,yaw:road.yaw+heading,pace,drift}
}

function vehicleContact(sim,rival,other,elapsed,mirrors,reachSquared,reach){
  const scale=(rival.scale+other.scale)*0.5
  const gap=gapOnTrack(other.distance-rival.distance,sim.path.track.length)*scale
  // Reject a separated pair only when the entire swept longitudinal interval
  // misses the contact circle. A fast pass can cross it between two ticks.
  const sweep=mirrors&&elapsed>0
  const alongStep=sweep?(rival.speed-other.speed)*elapsed:0
  // Leave a 3 m guard around the contact circle for the position solver.
  // A more distant pair can sit out later passes until a large correction.
  if(Math.abs(gap)>reach+Math.abs(alongStep))return Math.abs(gap)>reach+3?-1:0
  const side=other.side-rival.side
  const acrossStep=sweep?(rival.sideSpeed-other.sideSpeed)*elapsed:0
  if(gap*gap+side*side>reachSquared){
    const motion=acrossStep*acrossStep+alongStep*alongStep
    if(!motion)return false
    const approach=-(gap*alongStep+side*acrossStep)
    if(approach<=0)return false
    const closest=Math.min(1,approach/motion)
    if((gap+alongStep*closest)**2+(side+acrossStep*closest)**2>reachSquared)return false
  }
  return resolveVehicleContact(sim,rival,other,elapsed,mirrors,scale,gap,side,alongStep,acrossStep)
}

function resolveVehicleContact(sim,rival,other,elapsed,mirrors,scale,gap,side,alongStep,acrossStep){
  const {car,path,player}=sim
  const {headingSin:firstSin,headingCos:firstCos}=rival
  const {headingSin:nextSin,headingCos:nextCos}=other
  const sine=Math.abs(firstCos*nextSin-firstSin*nextCos),cosine=Math.abs(firstCos*nextCos+firstSin*nextSin)
  const length=(car.length*(1+cosine)+car.width*sine)*0.5+0.025
  const width=(car.width*(1+cosine)+car.length*sine)*0.5+0.025
  let overlap=Infinity,along=0,across=0
  for(let axis=0;axis<4;axis++){
    const headingCos=axis<2?firstCos:nextCos
    const headingSin=axis<2?firstSin:nextSin
    const transverse=axis%2===1
    const forward=transverse?-headingSin:headingCos
    const right=transverse?headingCos:headingSin
    const center=gap*forward+side*right
    const penetration=(transverse?width:length)-Math.abs(center)
    if(penetration<overlap){
      if(!mirrors&&penetration<0.0001)return false
      const sign=center>=0?1:-1
      overlap=penetration;along=forward*sign;across=right*sign
    }
  }
  if(mirrors&&overlap+Math.max(0,-alongStep*along-acrossStep*across)>-.5){
    const poses=mirrorTraffic(sim,rival,other,scale,gap,side,firstCos,firstSin,nextCos,nextSin,elapsed)
    mirrorTraffic(sim,other,rival,scale,-gap,-side,nextCos,nextSin,firstCos,firstSin,elapsed,poses)
  }
  if(overlap<0.0001)return false
  const firstStation=rival.distance,firstOffset=rival.side
  const nextStation=other.distance,nextOffset=other.side
  // All entrants share a chassis. Split the correction just like the impulse,
  // transferring only the travel blocked by a barrier to the opposite car.
  const advance=overlap*along*.5/scale,shift=overlap*across*.5
  rival.distance-=advance;other.distance+=advance
  const firstSide=rival.side-shift
  rival.side=wallLimit(sim,rival,firstSide)
  const secondSide=other.side+shift+(rival.side-firstSide)
  other.side=wallLimit(sim,other,secondSide)
  if(other.side!==secondSide)rival.side=wallLimit(sim,rival,rival.side+(other.side-secondSide))
  const inverseRadius=other===player?Math.sqrt(car.mass/sim.setup.inertia):0
  const normalArm=0.5*(side*along-gap*across)*inverseRadius
  const tangentArm=-0.5*(gap*along+side*across)*inverseRadius
  const nextRate=other===player?sim.yawRate:other.yawRate
  const rotation=other===player?nextRate/inverseRadius:0
  const relativeAlong=rival.speed-other.speed,relativeAcross=rival.sideSpeed-other.sideSpeed
  const closing=relativeAlong*along+relativeAcross*across-rotation*normalArm
  if(closing<=0)return true
  const sliding=relativeAcross*along-relativeAlong*across-rotation*tangentArm
  const {push,scrape}=contactImpulse(sim.impulse,1.16*closing,sliding,normalArm,tangentArm,2,sim.settings.wet?0.13:0.2)
  const longitudinal=push*along-scrape*across,lateral=push*across+scrape*along
  // The pack solver revisits compressed pairs. Every impulse must move the
  // chassis, but reporting its smaller residuals as fresh strikes stacks
  // dents and can evict the primary impacts from the pad/audio history.
  // A later, stronger hit (e.g. a third car pushing the queue) still counts.
  const firstId=sim.traffic.indexOf(rival),nextId=sim.traffic.indexOf(other)
  const pair=firstId*sim.traffic.length+nextId
  const strike=closing>sim.contactPeaks[pair]
  const firstPose=strike&&impactPose(firstStation,firstOffset,rival.heading,rival,rival.yawRate,
    rival.speed*firstCos+rival.sideSpeed*firstSin,rival.sideSpeed*firstCos-rival.speed*firstSin)
  const nextPose=strike&&impactPose(nextStation,nextOffset,other.heading,other===player?sim:other,nextRate,
    other.speed*nextCos+other.sideSpeed*nextSin,other.sideSpeed*nextCos-other.speed*nextSin)
  rival.speed=Math.max(0,rival.speed-longitudinal)
  rival.sideSpeed-=lateral
  other.speed+=longitudinal;other.sideSpeed+=lateral
  const localForward=along*nextCos+across*nextSin,localRight=across*nextCos-along*nextSin
  if(other===player){
    sim.impact=Math.max(sim.impact,clamp(closing/15))
    sim.speed+=push*localForward-scrape*localRight;sim.lat+=push*localRight+scrape*localForward
    const postImpact=sim.yawRate+(push*normalArm+scrape*tangentArm)*inverseRadius
    sim.yawRate=clamp(postImpact,Math.min(0,sim.yawRate)-2.16,Math.max(0,sim.yawRate)+2.16)
    impactWheels(sim)
  }else other.speed=Math.max(0,other.speed)
  if(!strike)return true
  sim.contactPeaks[pair]=closing
  const first=vehiclePoint(sim.impulse.first,car,firstCos,firstSin,along,across)
  const next=vehiclePoint(sim.impulse.next,car,nextCos,nextSin,-along,-across)
  recordVehicle(car,rival.damage,first,next,gap+next.forward*nextCos-next.right*nextSin,side+next.forward*nextSin+next.right*nextCos,firstCos,firstSin,closing)
  recordVehicle(car,other.damage,next,first,-gap+first.forward*firstCos-first.right*firstSin,-side+first.forward*firstSin+first.right*firstCos,nextCos,nextSin,closing)
  relativeSlide(rival,other,nextRate,relativeAlong,relativeAcross,firstCos,firstSin,nextCos,nextSin)
  const firstHit=rival.damage.contact,nextHit=other.damage.contact
  firstHit.clock=nextHit.clock=sim.clock
  firstHit.pairId=nextHit.pairId=++sim.contactSerial
  firstHit.otherId=nextId
  nextHit.otherId=firstId
  firstHit.pose=firstPose
  nextHit.pose=nextPose
  recordImpactState(sim,rival,firstHit)
  recordImpactState(sim,other===player?sim:other,nextHit)
  const hitAlong=(firstHit.forward*firstCos-firstHit.right*firstSin+gap+nextHit.forward*nextCos-nextHit.right*nextSin)*.5
  const hitAcross=(firstHit.right*firstCos+firstHit.forward*firstSin+side+nextHit.right*nextCos+nextHit.forward*nextSin)*.5
  const firstHeight=panelRise(path,car,firstHit,scale,hitAlong,hitAcross)
  const nextHeight=panelRise(path,car,nextHit,scale,hitAlong-gap,hitAcross-side)
  firstHit.paintRise=(nextHeight-firstHeight)*.5
  nextHit.paintRise=-firstHit.paintRise
  firstHit.slideUp=panelSpeed(sim,other===player?sim:other,nextHit)-panelSpeed(sim,rival,firstHit)
  nextHit.slideUp=-firstHit.slideUp
  if(sim.settings.damage!==false){
    if(car.type==='F'&&(exposedTyre(car,rival,firstHit.forward,firstHit.right)||exposedTyre(car,other===player?sim:other,nextHit.forward,nextHit.right))){
      firstHit.tyreFirst=nextHit.tyreFirst=true
    }
    const alignment=firstCos*nextCos+firstSin*nextSin
    const separation=overlap-.025
    const touchAlong=gap+separation*along,touchAcross=side+separation*across
    if(Math.abs(across*firstCos-along*firstSin)>.93&&Math.abs(across*nextCos-along*nextSin)>.93){
      tyreContact(car,firstHit,nextHit,other===player?sim.wheels:other.wheels,alignment,touchAlong,touchAcross,firstCos,firstSin)
      tyreContact(car,nextHit,firstHit,rival.wheels,alignment,-touchAlong,-touchAcross,nextCos,nextSin)
    }
    dent(car,rival.damage,push,along*firstCos+across*firstSin,across*firstCos-along*firstSin,sim.mirrorEdges)
    dent(car,other.damage,push,-localForward,-localRight,sim.mirrorEdges)
  }
  return true
}

function syncPlayerPose(sim){
  const {player,road,car}=sim
  const angle=sim.yaw-road.yaw,sine=Math.sin(angle),cosine=Math.cos(angle)
  player.distance=sim.progress;player.side=sim.side;player.heading=angle
  player.headingSin=sine;player.headingCos=cosine
  player.scale=laneScale(road.curve,sim.side)
  player.speed=sim.speed*cosine-sim.lat*sine;player.sideSpeed=sim.lat*cosine+sim.speed*sine
  player.extraWidth=lateralOverhang(car,sine,cosine)
  player.extraLength=longitudinalOverhang(car,sine,cosine)
}

// Resolve the whole pack in road coordinates before moving the player's
// world pose. Preserve its small projection residual on curved road segments.
function applyPlayerCorrection(sim){
  const {player,path,road,side}=sim
  const dx=sim.x-road.x-side*road.rx,dz=sim.z-road.z-side*road.rz
  if(player.distance!==sim.progress){
    sim.progress=player.distance
    const station=sim.progress/path.step
    sim.totalIndex=Math.floor(station)
    sim.index=wrap(sim.totalIndex,path.count)
    sim.road=sampleRoad(path,sim.index,station-sim.totalIndex,sim.contactRoad??={})
  }
  const point=sim.road
  sim.side=player.side
  sim.x=point.x+sim.side*point.rx+dx
  sim.z=point.z+sim.side*point.rz+dz
  sim.y=point.y-sim.side*point.bank
  if(Math.abs(sim.side)>point.width+1.3)sim.valid=false
  syncPlayerPose(sim)
}

function separateTraffic(sim,dt,mirrors){
  const {traffic,car,contactRows,contactTravel}=sim
  const pairs=traffic.length*traffic.length
  if(!sim.contactPeaks||sim.contactPeaks.length<pairs)sim.contactPeaks=new Float64Array(pairs)
  else sim.contactPeaks.fill(0,0,pairs)
  const reachSquared=car.length*car.length+car.width*car.width+1
  const reach=Math.sqrt(reachSquared)
  const all=(1<<traffic.length)-1
  let active=all,refresh=true
  // Preserve slot order. A stationary pair only needs reconsideration when
  // another car moves one of its members. The cap bounds a blocked pile-up.
  for(let pass=0;pass<30;pass++){
    const rebuild=refresh
    refresh=false
    let moved=0
    for(let first=0;first<sim.rivals.length;first++){
      const driver=traffic[first],bit=1<<first
      const remaining=all&-(bit<<1)
      let row=rebuild?remaining:contactRows[first]
      const dirty=active|moved
      let pending=dirty&bit?row:row&dirty
      while(pending){
        const next=pending&-pending
        pending^=next
        const second=31-Math.clz32(next)
        const before=driver.distance
        const hit=vehicleContact(sim,driver,traffic[second],pass?0:dt,mirrors,reachSquared,reach)
        if(hit===-1)row^=next
        else if(hit){
          if(rebuild&&!moved)contactTravel.fill(0)
          // A car first reached in this row can now touch any later slot.
          if(!(dirty&bit))pending=row&-(next<<1)
          moved|=bit|next
          // Both stations move equally. Below 1 m of accumulated correction
          // their separation changes by at most 2 * 1.45 m (laneScale cap).
          const advance=Math.abs(driver.distance-before)
          contactTravel[first]+=advance;contactTravel[second]+=advance
          if(contactTravel[first]>=1||contactTravel[second]>=1)refresh=true
        }
      }
      contactRows[first]=row
    }
    if(!moved)break
    active=refresh?all:moved
  }
  if(sim.player.distance!==sim.progress||sim.player.side!==sim.side)applyPlayerCorrection(sim)
}

function recoveryPose(sim){
  const {car,path,rivals,totalIndex}=sim
  const samples=Math.ceil(car.length/(2*path.step))
  const wall={wallRows:[]}
  let fallback={index:totalIndex,side:0},best=-Infinity
  for(let back=0;back<=Math.ceil(84/path.step);back++){
    const index=totalIndex-back,point=path.get(index)
    let width=point.width??path.track.width
    for(let offset=1;offset<=samples;offset++)width=Math.min(width,path.get(index+offset).width??width,path.get(index-offset).width??width)
    // A street barrier can narrow just one side of a segment. Use the same
    // front and rear corner envelope as the actual collision solver, keeping
    // a small buffer for mirrors and the first steering movement after reset.
    const room=width-car.width/2-.54
    if(room<0)continue
    const left=Math.max(-room,.54-wallClearance(path,car,index,0,-1,0,wall).margin)
    const right=Math.min(room,wallClearance(path,car,index,0,1,0,wall).margin-.54)
    if(left>right)continue
    const middle=clamp(0,left,right)
    const sweeps=[]
    for(const rival of rivals){
      const gap=gapOnTrack(rival.distance-index*path.step,path.track.length)
      const sweep=recoverySweep(rival,car,gap,path,index)
      if(sweep&&sweep.left<=right&&sweep.right>=left)sweeps.push(sweep)
    }
    if(!sweeps.length)return {index,side:middle}
    for(const lane of [0,-.54,.54,-1,1]){
      const side=lane<0?middle+(middle-left)*lane:middle+(right-middle)*lane
      let safety=Infinity
      for(const sweep of sweeps)safety=Math.min(safety,firstOverlap(sweep,side))
      if(safety===Infinity)return {index,side}
      if(safety>best){best=safety;fallback={index,side}}
    }
    const open=openRecoveryLane(sweeps,left,right)
    if(open!==undefined)return {index,side:open}
  }
  return fallback
}

function opponent(index,car,path,setup,settings,paceScale){
  const {lane,distance,side,width}=gridPosition(path,index)
  const station=distance/path.step,base=Math.floor(station)
  const road=sampleRoad(path,base,station-base,{})
  const wheels=setup.wheels.map(wheel=>({...wheel,brakeEfficiency:1,rollingSpeed:0,brakeHeat:0,tyreHeat:0,curb:0,rise:0}))
  return {car,energy:powerStorage(car,path.track.id),fuel:createRaceFuel(car,settings.fuelSimulation===true,settings.fuelOptions),distance,speed:0,side,lane,sideSpeed:0,heading:0,damage:intact(),road,roadDistance:distance,wheels,scale:laneScale(road.curve,side),
    setup,settings,gear:1,cvtRatio:setup.variator?.low,shift:0,rev:car.cyl?0.114:0,boost:0,turbine:0,engineDrag:0,engineBraking:0,
    heave:0,roll:0,pitch:0,steer:0,yawRate:0,airDamageDrag:0,trim:0,frontAero:0,downforce:0,airbrake:0,drsReady:false,
    pace:driverPace[index]*paceScale,reaction:driverReaction[index],
    plan:0,hold:0,target:0,room:width-car.width/2,braking:false,finished:false,finishTime:0,lappingSlot:-1,lappingSide:0,brakeBias:setup.frontShare+0.015+(setup.brakeOffset??0)}
}

// The post-contact sample is also the next step's starting road. A repositioned
// car still needs a fresh sample before the tyres or speed planner use it.
function opponentRoad(path,rival){
  const {distance,road}=rival
  if(rival.roadDistance===distance)return
  const station=distance/path.step,base=Math.floor(station)
  sampleRoad(path,wrap(base,path.count),station-base,road)
  rival.roadDistance=distance
}

function updateHeading(rival){
  if(Object.is(rival.sampledHeading,rival.heading))return
  rival.sampledHeading=rival.heading
  rival.headingSin=Math.sin(rival.heading)
  rival.headingCos=Math.cos(rival.heading)
}

// Damage is usually constant over many steps. Keep cornerDamage in wheel
// order so a pressure change cannot alter this step's runoff footprint.
function wheelDamageChanged(rival,damage){
  const state=rival.wheelDamage??={}
  const {front,rear,left,right,corners}=damage??intactBody
  const sameBody=state.front===front&&state.rear===rear&&state.left===left&&state.right===right
  const sameCorners=!corners||state.fl===corners[0]&&state.fr===corners[1]&&state.rl===corners[2]&&state.rr===corners[3]
  if(sameBody&&state.hasCorners===!!corners&&sameCorners&&state.wheels===rival.wheels)return false
  state.wheels=rival.wheels
  state.front=front;state.rear=rear;state.left=left;state.right=right
  state.hasCorners=!!corners
  if(corners){
    state.fl=corners[0];state.fr=corners[1];state.rl=corners[2];state.rr=corners[3]
  }
  return true
}

function opponentGrip(sim,rival,index,dt){
  const {settings,path,setup}=sim
  const {speed,side,road,heading,scale,headingSin:sine,headingCos:cosine}=rival
  const yawRate=road.curve*speed/scale
  const travel=speed*dt,laneTravel=travel/scale
  const damage=settings.damage===false?null:rival.damage
  const damageChanged=wheelDamageChanged(rival,damage)
  const wet=settings.wet
  const rubberWidth=path.rubber?.widthAt?.(index)
  let support=0,surface=0,lift=0,rolling=0,loose=0,frontSupport=0,frontGrip=0
  let brakeSupport=0,braking=0
  for(const wheel of rival.wheels){
    const along=wheel.arm*cosine-wheel.offset*sine
    const across=side+wheel.arm*sine+wheel.offset*cosine-0.5*road.curve*along*along
    const station=rival.distance+along
    const local=wheelRoad(path,road,station,wheel)
    const edge=Math.abs(across)-local.width
    const runoff=edge>0?runoffFootprint(path,wheel,rival,rival.distance,heading,travel,edge):undefined
    wheel.rise=roadProfile(wheel,path,local,edge,station,speed,across,laneTravel,runoff)
    if(damageChanged)cornerDamage(wheel,damage)
    const water=wetGrip(sim,wheel,local,along,across,rival.distance,speed,yawRate,rival,dt)
    if(wet&&wheel.front)recordWaterTrail(wheel,station,across,speed,sim.clock)
    const rubber=path.rubber?.contact?.(station,across,wet,wheel,heading)??rubberGrip(path,index,across,wet,rubberWidth)??1
    const tyreGrip=water*rubber*tyreCondition(wheel,setup.optimum,settings)
    // roadProfile clears every surface share for a footprint wholly on asphalt.
    const grip=runoff===undefined&&edge < -wheel.treadWidth*0.5?tyreGrip:tyreGrip*groundGrip(sim,wheel,speed)
    if(setup.rallyDiff&&wheel.gravelShare)wheel.gravelGrip=tyreGrip
    wheel.contactGrip=grip
    const weighted=grip*wheel.load
    wheel.capacity=weighted*sim.car.grip
    wheel.brakeEfficiency=brakeCapacity(setup.brakes,wheel)
    braking+=wheel.brakeEfficiency*wheel.capacity
    brakeSupport+=wheel.capacity
    support+=wheel.load
    surface+=weighted
    if(wheel.front){frontSupport+=wheel.load;frontGrip+=weighted}
    const toe=wheelToe(wheel)
    if(!Object.is(toe,wheel.scrubToe)){
      wheel.scrubToe=toe
      wheel.scrubTangent=Math.tanh(toe*(wheel.front?10.21:11.56))
      wheel.scrubSine=Math.sin(toe)
    }
    wheel.scrubDrag=toe?sim.car.grip*grip*wheel.scrubTangent*wheel.scrubSine*clamp(speed/4):0
    lift+=wheel.hydro*wheel.load
    wheel.rollingDrag=rollingResistance(sim,wheel)
    rolling+=(wheel.rollingDrag+wheel.scrubDrag)*wheel.load
    loose+=(wheel.looseShare+wheel.runoffShare+wheel.paverShare*0.55)*wheel.load
  }
  rival.brakeEfficiency=brakeSupport>0?braking/brakeSupport:0
  rival.hydro=lift/(support||1)
  rival.rolling=rolling/(support||1)
  rival.loose=loose/(support||1)
  rival.frontGrip=frontGrip/(frontSupport||1)
  rival.rearGrip=(surface-frontGrip)/(support-frontSupport||1)
  return surface/((support||1)*(wet?0.732:1))
}

function axleTraction(sim,rival,weight,normal,resistance,reserve){
  const {car,setup}=sim
  if(setup.rallyDiff)return Infinity
  const {energy}=rival
  const front=energy?.type==='EV'?energy.frontShare:energy?.frontSplit??frontDrive(rival,setup)
  rival.driveSplit=front
  if(energy&&front>0&&front<1)return Infinity
  const transfer=setup.cg/car.base
  const frontLoad=weight*setup.frontShare+rival.frontAero/car.mass+resistance*transfer
  const friction=car.grip*setup.longitudinalGrip*reserve
  const frontMu=friction*rival.frontGrip,rearMu=friction*rival.rearGrip
  const frontLimit=front>0?clamp(frontMu*frontLoad/(front+frontMu*transfer),0.13*normal*frontMu/front,0.856*normal*frontMu/front):Infinity
  const rear=1-front
  const rearLimit=rear>rearMu*transfer?Math.max(0.144*normal*rearMu/rear,rearMu*(normal-frontLoad)/(rear-rearMu*transfer)):Infinity
  return Math.min(frontLimit,rearLimit,rear>0?0.87*normal*rearMu/rear:Infinity)
}

const slipLinear=0.043,slipCubic=0.048

function driveSlip(longitudinal){
  return longitudinal*(slipLinear+slipCubic*longitudinal**2)
}

function limitedSlipAxle(setup,left,right,demand,reserve){
  const grip=setup.longitudinalGrip*reserve
  const leftLimit=left.capacity*grip,rightLimit=right.capacity*grip
  const share=driveSplit(setup,left,right)
  const leftDrive=Math.min(leftLimit,demand*share)
  const rightDrive=Math.min(rightLimit,demand*(1-share))
  left.axleForce=leftDrive
  right.axleForce=rightDrive
  return leftDrive+rightDrive
}

function splitMotorAxles(energy){
  return energy?.type==='EV'||energy?.frontMotor||energy?.road?.front>0&&!energy.road.shared
}

function motorForceScale(budget,linear,cubic){
  if(budget>=1+linear+cubic)return 1
  let usage=Math.min(1,budget)
  for(let step=0;step<3;step++){
    const scaled=cubic*usage*usage
    const gradient=1+usage*(2*linear+4*scaled)
    usage-=(usage*(1+usage*(linear+scaled))-budget)/gradient
  }
  return budget/(1+usage*(linear+cubic*usage*usage))
}

function motorTractionLimit(wheel,grip,speed,available,longitudinalGrip){
  const requested=Math.min(wheel.capacity*grip,available)
  if(!requested||!speed)return requested
  const usage=requested/(wheel.capacity*longitudinalGrip)
  return requested*motorForceScale(wheel.motorBudget/(speed*requested),slipLinear*usage,slipCubic*usage**3)
}

function sharedMotorForce(rival,driving,speed){
  const {energy,setup,wheels}=rival
  const budget=energy.motorBudget/(speed*driving*energy.share)
  if(budget>=1+driveSlip(1))return driving
  let linear=0,cubic=0
  if(setup.axleDiff){
    for(const wheel of wheels){
      if(!wheel.axleForce)continue
      const usage=wheel.axleForce/(wheel.capacity*setup.longitudinalGrip)
      const share=wheel.axleForce/driving
      linear+=share*usage
      cubic+=share*usage**3
    }
  }else{
    linear=driving/(rival.rearCapacity*setup.longitudinalGrip)
    cubic=linear**3
  }
  const scale=motorForceScale(budget,slipLinear*linear,slipCubic*cubic)
  if(setup.axleDiff)for(const wheel of wheels)wheel.axleForce*=scale
  return driving*scale
}

function electricRivalAxle(rival,left,right,grip,speed){
  const {energy,driveSplit,tractionForce}=rival
  const {motors,motorBudget,road,peak,frontMotor}=energy
  const share=left.front?driveSplit:1-driveSplit
  const request=tractionForce*share
  const independent=road?left.front&&motors===3:motors===4||!left.front&&motors===3
  const frontBudget=road?energy.frontBudget:frontMotor?motorBudget:motorBudget*driveSplit
  const budget=left.front?frontBudget:motorBudget-frontBudget
  const motorFraction=left.front||energy.type==='EV'?1:frontMotor?0:energy.share
  const available=energy.type==='EV'?peak*share*0.956/Math.max(speed,energy.baseSpeed):road&&left.front?budget/10:request
  const capacity=left.capacity+right.capacity
  const split=capacity?left.capacity/capacity:0.5
  left.motorBudget=budget*(independent?0.5:split)
  right.motorBudget=budget-left.motorBudget
  const motorSpeed=speed*motorFraction
  const leftLimit=motorTractionLimit(left,grip,motorSpeed,available*(independent?0.5:split),rival.setup.longitudinalGrip)
  const rightLimit=motorTractionLimit(right,grip,motorSpeed,available*(independent?0.5:1-split),rival.setup.longitudinalGrip)
  const delivered=Math.min(request,leftLimit+rightLimit)
  left.axleForce=clamp(delivered*split,Math.max(0,delivered-rightLimit),Math.min(delivered,leftLimit))
  right.axleForce=delivered-left.axleForce
  return delivered
}

function opponentLoads(sim,rival,dt,reserve,rolling,grade,speedFactor){
  const {car,setup,normal,lateral,acceleration}=rival
  const weight=car.mass*normal-rival.downforce
  const loadedFront=setup.frontShare*weight+rival.frontAero-car.mass*(acceleration+gravity*grade)*setup.cg/car.base
  const front=clamp(loadedFront/(car.mass*normal),0.13,0.856)
  const frontLoad=car.mass*normal*front,rearLoad=car.mass*normal*(1-front)
  const shift=car.mass*lateral*setup.cg
  antiRoll(rival.wheels,setup,dt,frontLoad,rearLoad,shift,front)
  let brakeSupport=0,frontBrakeSupport=0,rearBrakeSupport=0,rollingForce=0
  for(const wheel of rival.wheels){
    const priorStrike=wheel.rimStrike,priorLoss=wheel.pressureLoss
    suspension(wheel,setup,dt,wheel.rise,wheel.cornerLoad)
    if(setup.rallyDiff&&wheel.gravelShare)wheel.contactGrip=wheel.gravelGrip*groundGrip(sim,wheel,rival.speed)
    wheel.capacity=wheel.contactGrip*wheel.load*car.grip
    const resistance=priorStrike===wheel.rimStrike&&priorLoss===wheel.pressureLoss?wheel.rollingDrag:rollingResistance(sim,wheel)
    wheel.rollingForce=resistance*wheel.load*speedFactor
    wheel.scrubForce=wheel.scrubDrag*wheel.load*speedFactor
    rollingForce+=wheel.rollingForce+wheel.scrubForce
    const wheelBrakeSupport=wheel.capacity*wheel.brakeEfficiency
    brakeSupport+=wheelBrakeSupport
    if(wheel.front)frontBrakeSupport+=wheelBrakeSupport
    else rearBrakeSupport+=wheelBrakeSupport
  }
  const [frontLeft,frontRight,rearLeft,rearRight]=rival.wheels
  rival.frontCapacity=frontLeft.capacity+frontRight.capacity
  rival.rearCapacity=rearLeft.capacity+rearRight.capacity
  rival.brakeSupport=brakeSupport
  rival.frontBrakeSupport=frontBrakeSupport
  rival.rearBrakeSupport=rearBrakeSupport
  rival.brakeBias=dynamicBrakeBias(frontLeft.load+frontRight.load,rearLeft.load+rearRight.load,setup.frontShare,setup.brakeOffset??0)
  if(setup.rallyDiff)rival.driveSplit=frontDrive(rival,setup)
  if(!dt)return
  const frontSplit=rival.driveSplit
  const brakeLimit=brakeSupport*setup.longitudinalGrip
  // Ignore the numerical grip floor in free flight. It must neither heat a
  // coasting rotor nor replace the brake demand held at takeoff.
  if(rival.frontCapacity+rival.rearCapacity||rival.brakeForce>car.mass*1.01e-6)rival.brakeDemand=rival.brakeForce
  const drying=discDrying(rival,dt,rival.brakeForce>1e-6)
  const braking=Math.min(rival.brakeForce+drying*rival.brakeEfficiency,brakeLimit)
  let driving=rival.tractionForce
  const {energy}=rival
  const split=splitMotorAxles(energy)
  const corrected=rival.travelSpeed+(rolling-rollingForce/car.mass)*dt*0.5
  const speed=Math.max(0.01,corrected,rival.speed)
  if(split){
    const grip=setup.longitudinalGrip*reserve
    const frontDriveForce=electricRivalAxle(rival,frontLeft,frontRight,grip,speed)
    const rearDriveForce=electricRivalAxle(rival,rearLeft,rearRight,grip,speed)
    driving=frontDriveForce+rearDriveForce
  }else if(setup.axleDiff){
    const frontDriveForce=limitedSlipAxle(setup,frontLeft,frontRight,driving*frontSplit,reserve)
    const rearDriveForce=limitedSlipAxle(setup,rearLeft,rearRight,driving*(1-frontSplit),reserve)
    driving=frontDriveForce+rearDriveForce
  }else{
    const driveLimit=Math.min(frontSplit?rival.frontCapacity/frontSplit:Infinity,frontSplit<1?rival.rearCapacity/(1-frontSplit):Infinity)
    driving=Math.min(driving,driveLimit*setup.longitudinalGrip*reserve)
  }
  if(!split&&energy?.share&&driving)driving=sharedMotorForce(rival,driving,speed)
  const change=driving-rival.tractionForce+rival.brakeForce-braking+car.mass*rolling-rollingForce
  if(change||drying){
    rival.nextSpeed=Math.max(0,rival.nextSpeed+change*dt/car.mass)
    rival.acceleration=(rival.nextSpeed-rival.speed)/dt
    rival.travelSpeed=(rival.speed+rival.nextSpeed)*0.5
    rival.brakeForce=braking
    rival.tractionForce=driving
  }
}

function coastDistribution(rival){
  const {brakeForce,brakeSupport,engineDrag,driveSplit,frontCapacity,rearCapacity}=rival
  rival.engineBraking=0
  if(!engineDrag||!brakeForce||!brakeSupport||rival.dryingForce)return 0
  let total=0,balanced=0
  for(const wheel of rival.wheels){
    const share=wheel.front?driveSplit:1-driveSplit
    const capacity=wheel.front?frontCapacity:rearCapacity
    const support=wheel.capacity*wheel.brakeEfficiency
    const drag=engineDrag*share*wheel.capacity/(capacity||1)
    wheel.engineBrake=Math.min(drag,support*rival.setup.longitudinalGrip)
    total+=wheel.engineBrake
    if(support)balanced=Math.max(balanced,wheel.engineBrake*brakeSupport/support)
  }
  if(!total)return 0
  rival.engineBraking=Math.min(brakeForce,total)
  if(brakeForce<total){
    for(const wheel of rival.wheels)wheel.engineBrake*=brakeForce/total
    return 1
  }
  return brakeForce>=balanced?0:(balanced-brakeForce)/(balanced-total)
}

function opponentWheels(sim,rival,dt,lock,steerResponse){
  const {car,setup}=sim
  const {speed,sideSpeed,lateral,energy,travelSpeed,frontCapacity,rearCapacity,frontBrakeSupport,rearBrakeSupport}=rival
  const frontSplit=rival.driveSplit
  const velocity=sideSpeed===0?Math.abs(speed):Math.hypot(speed,sideSpeed)
  const intended=rival.road.curve/rival.scale+rival.laneAccel/Math.max(64,speed*speed)
  const rearRatio=rearSteerRatio(car,speed)
  const target=clamp(Math.atan(frontTangent(car,intended,rearRatio)),-lock,lock)
  const change=(target-rival.steer)*steerResponse
  const limit=dt*steeringRateLimit(speed)
  rival.steer+=clamp(change,-limit,limit)
  const frontTurn=Math.tan(rival.steer),rearTurn=rearTangent(car,frontTurn,rearRatio)
  const curve=(frontTurn-rearTurn)/car.base
  let rearLeft,rearRight,travelScale=1
  if(rearTurn){
    const rearWidth=curve*setup.trackRear/2
    rearLeft=Math.hypot(1+rearWidth,rearTurn)
    rearRight=Math.hypot(1-rearWidth,rearTurn)
    travelScale=(rearLeft+rearRight)/2
  }
  let lateralReserve=0
  const coastBlend=coastDistribution(rival)
  const useAxleForce=(setup.axleDiff||splitMotorAxles(energy))&&dt
  const brakeDemand=Math.max(0,rival.brakeForce-coastBlend*rival.engineBraking)
  // Keep the setup and load-transfer bias, then hand any axle-limited demand
  // to the opposite axle while there is still tyre capacity available.
  const service=brakeAxleDemand(brakeDemand,rival.brakeBias,frontBrakeSupport,rearBrakeSupport,setup.longitudinalGrip,rival.axleDemand??=[0,0])
  for(const wheel of rival.wheels){
    if(!rival.engineBraking)wheel.engineBrake=0
    const {engineBrake}=wheel
    const axleService=service[wheel.front?0:1]
    const axleSupport=wheel.front?rival.frontBrakeSupport:rival.rearBrakeSupport
    const weighted=axleService*wheel.capacity*wheel.brakeEfficiency/(axleSupport||1)
    const braking=weighted+coastBlend*engineBrake
    let thrust=wheel.axleForce
    if(!useAxleForce){
      const axleCapacity=wheel.front?frontCapacity:rearCapacity
      const motorShare=(wheel.front?frontSplit:1-frontSplit)*wheel.capacity/(axleCapacity||1)
      thrust=rival.tractionForce*motorShare
    }
    wheel.forceLong=thrust-braking
    wheel.abs=wheel.load>0&&speed>2&&braking>0&&rival.brakeDemand>rival.brakeForce+1e-6
    const limit=wheel.capacity*setup.longitudinalGrip
    const longitudinal=limit?clamp(wheel.forceLong/limit,-1,1):0
    wheel.lateralCapacity=wheel.capacity*setup.lateralGrip*Math.sqrt(1-longitudinal**2)
    lateralReserve+=wheel.lateralCapacity
    const slipRatio=driveSlip(longitudinal)
    const radiusRatio=1-curve*wheel.offset
    const turn=wheel.front?frontTurn:rearTurn
    const straight=turn===0&&radiusRatio>0
    wheel.steer=(straight?turn:Math.atan2(turn,radiusRatio))+wheel.scrubToe
    let travel=radiusRatio
    if(!straight){
      if(!wheel.front&&rearTurn&&wheel.offset===wheel.side*setup.trackRear/2)travel=wheel.side<0?rearLeft:rearRight
      else travel=Math.hypot(radiusRatio,turn)
    }
    const hubSpeed=velocity*travel/travelScale
    const brakeTorqueForce=wheel.load?0:(rival.brakeDemand??0)*wheel.staticLoad*wheel.brakeEfficiency/(gravity*car.mass)
    wheelRotation(wheel,dt,hubSpeed,hubSpeed*(1+slipRatio),brakeTorqueForce)
    wheel.rollingSpeed=speed
    const brakingPower=braking*travelSpeed
    wheel.brakeSlipPower=brakingPower*Math.max(0,-slipRatio)
    const shaftSpeed=travelSpeed*(1+Math.min(0,slipRatio))
    wheel.engineBrakePower=engineBrake*shaftSpeed
    wheel.brakeHeat=Math.max(0,braking-engineBrake)*shaftSpeed+wheel.rotorLoss
    if(energy){
      wheel.signedSpeed=Math.min(wheel.hubSpeed,wheel.rimSpeed)
      wheel.recoverable=Math.min(wheel.brakeHeat,braking*wheel.signedSpeed)
      wheel.shaftForce=thrust
      const wheelSpeed=travelSpeed*(1+Math.max(0,slipRatio))
      wheel.shaftPower=wheel.shaftForce*wheelSpeed
    }
    wheel.slipRatio=slipRatio
  }
  const transverse=clamp(car.mass*lateral/(lateralReserve||1),-1,1)
  rival.braking=rival.brakeDemand-rival.engineBraking>car.mass*0.5
  const slipAngle=Math.atanh(clamp(transverse,-0.975,0.975))
  const baseSlip=Math.tanh(slipAngle)
  const slipScale=clamp(speed/6)
  bodyMotion(rival,car,setup)
  advanceCamber(setup,rival.wheels,speed,dt)
  if(energy&&dt>0)accountPower(rival,dt,1,travelSpeed-rival.acceleration*dt/2)
  // Rivals solve the inverse problem. Find the common slip that produces
  // the planned axle force after each wheel's camber shift.
  for(let i=0;i<4;i+=2){
    const left=rival.wheels[i],right=rival.wheels[i+1]
    const a=left.lateralCapacity,b=right.lateralCapacity
    const total=a+b
    // t = tanh(slip + rightCamber), k = tanh(leftCamber - rightCamber).
    // Solving a*(t+k)/(1+t*k) + b*t = target avoids a per-step search.
    const k=Math.tanh(left.camberDemand-right.camberDemand)
    let t=transverse
    if(k&&total&&Math.abs(t)<1){
      const target=transverse*total
      const linear=total-k*target,constant=a*k-target
      t=clamp(-2*constant/(linear+Math.sqrt(Math.max(0,linear*linear-4*b*k*constant))),-1,1)
    }
    const common=(t===transverse?slipAngle:Math.atanh(clamp(t,-0.975,0.975)))-right.camberDemand
    left.forceLat=a*clamp((t+k)/(1+t*k),-1,1)
    right.forceLat=b*t
    const mechanical=clamp(transverse+Math.tanh(common)-baseSlip,-1,1)
    left.camberThrust=left.forceLat-a*mechanical
    right.camberThrust=right.forceLat-b*mechanical
    const angle=common/(left.front?10.21:11.56)
    // The axle shares a slip angle. An unloaded wheel still spins but does
    // no lateral work, and each tyre keeps its own wear and heat history.
    const scrub=Math.tan(angle),lateralSlip=(Math.abs(angle)-0.083)*5.5
    for(let j=i;j<i+2;j++){
      const wheel=rival.wheels[j]
      wheel.slipAngle=wheel.load?angle:0
      wheel.slip=clamp(Math.max(wheel.load?lateralSlip:0,(Math.abs(wheel.slipRatio)-0.084)*6.5))*slipScale
      const longitudinalWork=wheel.brakeSlipPower+Math.max(0,wheel.forceLong)*travelSpeed*Math.max(0,wheel.slipRatio)
      const work=longitudinalWork+travelSpeed*((wheel.load?Math.abs(wheel.forceLat*scrub):0)+wheel.scrubForce)
      const drag=travelSpeed*wheel.rollingForce
      tyreWork(sim,wheel,dt,speed,work,drag)
      heat(rival,dt,wheel)
    }
  }
}

function rubberGrip(path,index,across,wet,width){
  if(width===undefined)return path.rubber?.(index,across,wet)
  return path.rubber(index,across,wet,width)
}

function wheelTrackGrip(path,index,side,trackWidth,width){
  const offset=trackWidth/2
  const left=rubberGrip(path,index,side-offset,true,width)
  const right=rubberGrip(path,index,side+offset,true,width)
  return (left+right)*0.5
}

function highSlip(wheel){
  return wheel.slip>0.35
}

function laneBlocked(traffic,rival,car,gaps){
  for(let slot=0;slot<traffic.length;slot++){
    const other=traffic[slot]
    if(other===rival||movingInLane(other))continue
    const gap=gaps[slot]*rival.scale
    const pairLength=trafficLength(car,rival,other)
    if(blockedQueueLane(rival,other,car,gap,pairLength))return true
  }
  return false
}

const laneCosts=new Float64Array(11),laneOffsets=new Float64Array(11),laneWater={}

function lappingPairSuppressed(sim,driverSlot,passingSlot){
  return blueFlagSuppressed(sim,driverSlot,passingSlot===sim.rivals.length?-1:passingSlot)
}

function chooseLane(sim,driver,traffic,car,path,index,clock,wet,trackWidth,gaps,finish,neutralized,driverSlot){
  const {speed,side,room}=driver
  const line=racingLine(path,index,speed,driver.distance/path.step,side)
  const aim=line*room*(wet?0.78:1)+driver.lane*0.21
  const accept=sim.cautionAt||sim.slowZoneDistance?slot=>!lappingPairSuppressed(sim,driverSlot,slot):undefined
  const yielding=neutralized?-1:lappingTraffic(driver,traffic,gaps,car,path.track.length,finish,accept)
  if(yielding!==driver.lappingSlot){
    driver.lappingSide=0
    driver.lappingSlot=yielding
  }
  const faster=traffic[yielding]
  if(faster)driver.lappingSide=lappingSide(driver,faster,car,gaps[yielding]*driver.scale,line,wet)
  const margin=car.width+driver.extraWidth+(wet?0.58:0.42),look=6+speed*(wet?0.69:0.55)
  const passing=clamp(1-Math.abs(line)*1.4)*clamp((speed-12)/24)
  const preview=wet?wrap(Math.round(lanePreviewStation(path,driver.distance/path.step,side,speed*0.75+6)),path.count):index
  const gripWeight=wet&&path.rubber?clamp(speed/20)*(19+22*Math.abs(line)):0
  const previewWidth=gripWeight?path.rubber.widthAt?.(preview):undefined
  const wetRoad=wet&&speed>14?path.get(preview):null
  const previewStation=preview*path.step
  const previewHalf=wetRoad?.width??path.track.width
  if(wetRoad)previewWater(path,previewStation,laneWater)
  for(let band=-5;band<=5;band++){
    const lane=room*band/5
    laneOffsets[band+5]=lane
    let cost=Math.abs(lane-aim)*0.68+Math.abs(lane-side)*0.31
    if(gripWeight)cost+=gripWeight*(1-wheelTrackGrip(path,preview,lane,trackWidth,previewWidth))
    if(wetRoad){
      const leftSide=lane-trackWidth/2,rightSide=lane+trackWidth/2
      const left=previewHydro(path,wetRoad,previewStation,clamp(leftSide,-previewHalf,previewHalf),driver,driver.wheels[0],laneWater)
      const right=previewHydro(path,wetRoad,previewStation,clamp(rightSide,-previewHalf,previewHalf),driver,driver.wheels[1],laneWater)
      // Split grip matters as well as total lift. Keep this below the cost of
      // moving into a car alongside, even in a deep puddle.
      cost+=Math.min(3.4,4.7*(left+right)+2.1*Math.abs(left-right))
      const over=Math.max(-leftSide,rightSide)-previewHalf
      if(over>0)cost+=Math.min(4,2+over*1.8)
    }
    if(faster&&driver.lappingSide){
      const space=(lane-faster.side)*driver.lappingSide
      const missing=margin+.14+(faster.extraWidth||0)-space
      // Bias the normal search. It still scores passing traffic, other cars,
      // wet grip and blocked lanes, and applies the physical steering limits.
      cost+=Math.min(9,Math.max(0,missing)*3.2)
    }else if(clock<driver.hold)cost+=Math.abs(lane-driver.target)*1.82
    laneCosts[band+5]=cost
  }
  for(let slot=0;slot<traffic.length;slot++){
    const other=traffic[slot]
    if(driver===other)continue
    const gap=gaps[slot]*driver.scale
    const pairLength=trafficLength(car,driver,other),reach=pairLength+look
    const closing=speed-speedInLane(other,driver.scale)
    const pull=gap>reach&&gap<reach+34&&closing>0.3&&closing<7
    const nearby=gap<=reach+Math.max(0,closing)*1.26&&gap>=-pairLength-4+Math.min(0,closing)*0.76
    if(!pull&&!nearby)continue
    // A stopped car behind us cannot block the way around a stalled leader.
    if(gap<-pairLength&&speed<2&&other.speed<2)continue
    const personalSpace=margin+(other.extraWidth||0)
    const converging=gap*closing>0&&Math.abs(closing)>0.25
    const forecast=converging?clamp(gap/closing,0.46,1.26):0.46
    const corner=other.planningCorner
    const steering=(wet?2.1:3)*Math.sqrt(1-0.86*corner*corner)
    const travel=clamp(other.planningVelocity*forecast,-1.3,1.3)
    const limit=0.5*steering*forecast*forecast
    const change=other.planningUntil>clock?clamp(other.planningTarget-other.side-travel,-limit,limit):0
    const projected=other.side+travel+change
    const turn=change?clamp(-travel/(2*change)):0
    const extreme=other.side+turn*(travel+change*turn)
    const left=Math.min(other.side,projected,extreme),right=Math.max(other.side,projected,extreme)
    const adjacent=adjacentDuringPass(gap,closing,pairLength)
    const passingRisk=gap>pairLength&&gap<reach&&closing>0.2?clamp((gap-pairLength)/(speed+1)):0
    const urgency=adjacent?19:gap>0?clamp(1.1-(gap-1.2*Math.max(0,closing))/reach)*11:3
    for(let band=0;band<laneOffsets.length;band++){
      const lane=laneOffsets[band]
      if(pull)laneCosts[band]+=passing*clamp(Math.abs(lane-other.side)/car.width)*0.93
      if(!nearby)continue
      const clearance=Math.max(0,left-lane,lane-right)
      const crossing=(lane-other.side)*(side-other.side)<0
      if(adjacent&&crossing)laneCosts[band]+=56
      if(clearance>=personalSpace){
        if(passingRisk)laneCosts[band]+=passing*clamp((clearance-personalSpace)/car.width)*passingRisk
        continue
      }
      laneCosts[band]+=urgency*(1.12-clearance/personalSpace)
    }
  }
  let best=Infinity,target=side
  for(let band=0;band<laneCosts.length;band++){
    const cost=laneCosts[band]
    if(cost<best){best=cost;target=laneOffsets[band]}
  }
  if(Math.abs(target-side)>car.width*0.7&&clock>=driver.hold)driver.hold=clock+0.64
  driver.target=target
  driver.plan=clock+0.123+driver.reaction*0.13
}

export class Drive {
  constructor(path,car,settings){
    Object.assign(this,{path,car,settings,index:0,totalIndex:0,progress:0,time:0,lap:1,valid:true,last:0,finished:false,started:false,clock:0})
    this.raceLaps=raceValue(settings.raceLaps,3,1,30)
    this.rivalsCount=settings.race?raceValue(settings.rivalsCount,5,1,9):0
    this.pacePercent=raceValue(settings.pacePercent,100,75,105)
    this.setup=chassis(car,settings.wet,path.track.id,settings)
    this.wallReach=Math.hypot(car.length,car.width)/2
    this.wallHit={wallRows:[]}
    this.impulse={first:{},next:{}}
    if(this.setup.formula&&this.setup.active)this.drsZones=drsZones(path.track)
    this.energy=powerStorage(car,path.track.id)
    this.wind=createRaceWind(path,settings)
    this.fuel=createRaceFuel(car,settings.fuelSimulation===true,startingFuelOptions(car,settings),true)
    if(this.energy?.type==='EV')this.setup.longitudinalGrip=this.energy.grip
    this.damage=intact()
    this.road={}
    this.wheels=this.setup.wheels
    this.limits=speeds(path,car,settings.wet)
    // A player's tuning changes neither the opponents' tyres nor their bias.
    const customized=this.rivalsCount&&(this.setup.brakeOffset||this.setup.wheels.some(w=>w.camberOffset||w.pressureOffset))
    const rivalSetup=customized?chassis(car,settings.wet,path.track.id):this.setup
    if(customized&&this.energy?.type==='EV')rivalSetup.longitudinalGrip=this.energy.grip
    this.rivals=Array.from({length:this.rivalsCount},(_,index)=>opponent(index,car,path,rivalSetup,settings,this.pacePercent/100))
    this.player={damage:this.damage};this.traffic=[...this.rivals,this.player]
    this.trafficGaps=new Float64Array(this.traffic.length)
    this.contactSerial=0
    this.wrongWay=createWrongWay()
    this.reset(true)
  }
  get reversing(){
    return this.reverseTime>0.42
  }
  refuel(litres){
    return refuelRaceFuel(this.fuel,litres)
  }
  get racePosition(){
    let position=1
    for(const rival of this.rivals){
      const ahead=this.finished?rival.finished&&rival.finishTime<this.clock:rival.finished||rival.distance>this.progress
      if(ahead)position++
    }
    return position
  }
  reset(first=false){
    this.windLoad=null
    this.resetSerial=(this.resetSerial??0)+1
    // A player recovery changes the signed gaps to every rival. Do not carry
    // a pending lapping target or its committed side across that discontinuity
    // into a new physical formation. Rival positions and race status stay put.
    if(this.rivals)for(const rival of this.rivals){
      rival.lappingSlot=-1
      rival.lappingSide=0
      rival.hold=0
      rival.plan=0
      rival.target=rival.side
    }
    this.wrongWay.active=false;this.wrongWay.elapsed=0
    resetPower(this.energy)
    this.launchAssist=0
    this.gridHeld=false;this.gridThrottle=0;this.gridBrakeHeld=false;this.brakeLocked=false
    this.brakeBias=clamp(this.setup.frontShare+0.015+this.setup.brakeOffset,0.362,0.782)
    this.manualHold=0;this.manualLatched=false
    this.cvtRatio=this.setup.variator?.low
    this.handTravel=0
    if(this.setup.rallyDiff?.active)for(const wheel of this.wheels)wheel.diffShare=0.5
    this.discDryTime=0;this.dryingForce=0
    this.steeringTorque=0;this.steeringPull=0
    this.cornerReserve=resetReserve()
    this.boost=0;this.turbine=0;this.draft=0;this.player.draft=0;this.trim=0
    this.hillHold=0;this.slopeBrake=false;this.reverseCoast=false;this.normalGravity=gravity;this.assistBrake=0;this.assistThrottle=1;this.surfaceGrip=1
    this.airbrake=0;this.downforce=0;this.frontAero=0;this.airDamageDrag=0;this.drsReady=false;this.drsRequest=null
    const pose=first?{index:this.totalIndex,side:0}:recoveryPose(this)
    this.totalIndex=pose.index;this.index=wrap(pose.index,this.path.count)
    this.progress=this.totalIndex*this.path.step
    if(this.drsZones)for(const zone of this.drsZones){
      const record=zone.drivers.get(this.player)
      if(!record)continue
      record.crossing=Math.max(record.crossing,Math.floor((this.progress-zone.sensor)/this.path.track.length))
      record.progress=this.progress
      record.clock=this.clock
      record.pass=-Infinity
      record.eligible=false
    }
    const point=sampleRoad(this.path,this.index,0,this.road)
    const {side}=pose
    this.launchTime=this.path.track.oval&&this.settings.stability?4.5:0
    this.launchSide=side
    this.steerTarget=0;this.steerAssist=0
    this.x=point.x+side*point.rx
    this.z=point.z+side*point.rz
    this.y=point.y-point.bank*side
    this.yaw=point.yaw;this.side=side;this.yawRate=0
    this.speed=0;this.lat=0;this.gear=1;this.shift=0
    if(this.rivals.length)syncPlayerPose(this)
    this.rev=this.car.cyl?0.114:0;this.steer=0
    this.accel=0;this.lateral=0;this.spin=0;this.impact=0;this.slip=0
    this.reverseTime=0;this.throttle=0;this.brake=0;this.curb=0
    this.roll=0;this.pitch=0;this.heave=0
    this.sideTransfer=0;this.longTransfer=0;this.abs=false;this.tc=false
    for(const wheel of this.wheels)Object.assign(wheel,{
      flatAngle:(wheel.flatAngle-wheel.spin)%(2*Math.PI),flatDepth:0,lockWork:0,crossLoad:0,rimStrike:0,rimStrikePeak:0,
      compression:0,bump:0,bumpVelocity:0,velocity:0,stop:0,barForce:0,barLoad:0,spin:0,rotationRate:0,rotorLoss:0,airborneTurn:0,rotorMeanSpeed:null,serviceArc:0,preLockSeconds:0,skidFraction:0,skidWeight:.5,airborne:false,handLocked:false,releaseDirection:0,landingSlip:0,landingHeat:0,rimSpeed:0,hubSpeed:0,overspeed:0,spinHeat:0,spinBrakeHeat:0,slip:0,
      camber:wheel.staticCamber,patchLateral:0,shearRetention:1,trailRatio:1,pneumaticTrail:0,camberDemand:0,camberThrust:0,hydroTarget:0,brakeLocked:false,brakeSlipSpeed:0,
      load:wheel.staticLoad,capacity:wheel.staticLoad*this.car.grip,slipRatio:0,relaxedRatio:null,slipAngle:0,sideReserve:1,abs:false,absRelease:0,stabilityRelease:0,tc:false,tcRelease:0,road:'asphalt',forceLong:0,forceLat:0,shoulderBias:0,
      water:0,hydro:0,waterTrail:null,curb:0,curbPeak:0,curbShare:0,paintShare:0,looseShare:0,gravelShare:0,paverShare:0,runoffShare:0,redZoneShare:0,rollingSpeed:0,signedSpeed:0,brakeHeat:0,tyreHeat:0,shaftForce:0,shaftPower:0,recoverable:0,recoveryForce:0
    })
    for(const wheel of this.wheels){
      cornerDamage(wheel,this.settings.damage===false?null:this.damage)
      wheel.steer=wheelToe(wheel)
      footprint(wheel)
    }
    if(!first)this.valid=false
  }
  locate(elapsed=0,priorHeave=this.heave,priorPitch=this.pitch,priorRoll=this.roll){
    const {path,x,z,index}=this
    const {get,count,step}=path
    let best=Infinity,move=0,ratio=0
    let start=get(index-5),first=start,next
    for(let offset=-5;offset<=5;offset++){
      const end=get(index+offset+1)
      const east=end.x-start.x,south=end.z-start.z
      const deltaX=x-start.x,deltaZ=z-start.z
      const fraction=clamp((deltaX*east+deltaZ*south)/(east*east+south*south||1))
      const dist=(deltaX-east*fraction)**2+(deltaZ-south*fraction)**2
      if(dist<best){
        best=dist;move=offset;ratio=fraction
        first=start;next=end
      }
      start=end
    }
    if(ratio>=1-1e-9){
      move++;ratio=0
      first=next;next=get(index+move+1)
    }
    this.index=wrap(index+move,count)
    const point=next?interpolateRoad(path,first,next,ratio,this.road):sampleRoad(path,this.index,ratio,this.road)
    this.totalIndex+=move
    this.progress=(this.totalIndex+ratio)*step
    this.side=(this.x-point.x)*point.rx+(this.z-point.z)*point.rz
    const width=point.width
    if(Math.abs(this.side)>width+1.3)this.valid=false
    if(Math.abs(this.side)+this.wallReach>width){
      const sign=Math.sign(this.side)
      const hit=wallClearance(this.path,this.car,this.index,ratio,sign,this.yaw-point.yaw,this.wallHit)
      if(this.settings.damage!==false&&this.mirrorEdges)mirrorBarrier(this,sign,hit,ratio,elapsed,this,this.index,priorHeave,priorPitch,priorRoll)
      const {margin,taper}=hit
      const over=Math.abs(this.side)-margin
      if(over>1e-8){
        const angle=this.yaw-point.yaw+sign*Math.atan(taper),sine=Math.sin(angle),cosine=Math.cos(angle)
        const extent=(Math.abs(sine)*this.car.length+Math.abs(cosine)*this.car.width)/2
        this.x-=sign*point.rx*(over+0.04);this.z-=sign*point.rz*(over+0.04)
        this.side=sign*(margin-0.04)
        wallContact(this,sign,sine,cosine,extent,hit)
      }
    }
    this.y=point.y-point.bank*this.side
  }
  // With the clutch disengaged the driver can turn the rack and free-rev.
  // Leave all race clocks, hybrid allocations and tyre wear untouched.
  holdGrid(dt,input={},countdownActive=true){
    if(this.started||this.finished||!(dt>0))return
    this.gridHeld=true
    this.gridThrottle=clamp(input.throttle||0)
    this.tick(dt,{steer:input.steer,wheelSteer:input.wheelSteer,fastWheel:input.fastWheel,fastStick:input.fastStick})
    this.throttle=this.gridThrottle
    this.brake=clamp(input.brake||0)
    this.gridBrakeHeld=this.brake>0.12
    if(this.car.cyl){
      const idle=this.car.id===23?1200/this.car.rpm:0.114
      const running=!this.fuel?.stalled
      const target=running?idle+this.gridThrottle*((this.setup.formula?0.66:this.setup.competition?0.59:0.53)-idle):0
      this.rev+=(target-this.rev)*(-Math.expm1(-dt*(target>this.rev?7.5:4.3)))
      // Neutral revving produces much less exhaust flow than full load.
      // Spool the existing turbo model without driving the wheels or ERS.
      if(running&&this.setup.turbo)boostFactor(this,dt,this.gridThrottle*(this.setup.competition?0.22:0.08))
      if(countdownActive){
        // A free-revving engine produces modest heat with the clutch open.
        if(this.wind)raceAir(this.windLoad??={},this.wind,this.clock,this.yaw,this.speed,
          windShelter(this.path.track,this.progress,this.side),this.car)
        advanceEngineCooling(this,dt,this.gridThrottle*this.rev*0.3)
        if(this.fuel)advanceGridFuel(this,dt)
      }
    }
  }
  releaseGrid(){
    if(this.started||this.finished)return
    this.gridHeld=false;this.gridThrottle=0
    this.started=true
    this.throttle=0;this.brake=0
  }
  tick(dt,input){
    if(this.finished)return
    const {path,car,settings,road:point,progress:start}=this
    this.handTravel=input.hand?1:Number.isFinite(input.handTravel)?clamp(input.handTravel):0
    const waiting=this.gridHeld||(!this.started&&!input.throttle&&!input.brake)
    if(waiting&&!input.steer&&!this.steer){
      this.steerTarget=0;this.steerAssist=0
      return
    }
    const speed=Math.abs(this.speed)
    const off=Math.abs(this.side)>(point.width??path.track.width)
    const mu=car.grip*(settings.wet?wetGripScale:1)*this.surfaceGrip
    const normal=clamp(this.normalGravity,6.87,12.26)+this.downforce/car.mass
    const direct=input.wheelSteer===true
    const response=direct?0:clamp((speed-14)/44)
    const speedBlend=response*response*(3-2*response)
    const lock=steeringLock(car)
    const steerMax=direct?lock:Math.min(lock,0.032+car.base*mu*normal/(speed*speed+12)*1.48)
    const assist=waiting?0:launchSteer(this,input,steerMax,dt)
    const requested=(input.steer||0)*steerMax
    const target=clamp(requested+assist,-steerMax,steerMax)
    this.steerTarget=target
    this.steerAssist=target-clamp(requested,-steerMax,steerMax)
    const steeringRate=direct?2.65:steeringRateLimit(speed)
    const gainScale=1-0.19*speedBlend
    if(direct&&input.fastWheel===true)this.steer=followHandwheel(this.steer,target,dt,this.setup.steeringRatio)
    else if(!direct&&!assist&&input.fastStick===true){
      const gain=gainScale*counterSteerGain(this,target,steerMax)
      this.steer=stickResponse(this.steer,target,dt,steeringRate,gain,steerMax)
    }
    else this.steer=steeringResponse(this.steer,target,dt,steeringRate,gainScale)
    if(waiting){
      if(!target&&Math.abs(this.steer)<1e-8)this.steer=0
      steerWheels(this)
      return
    }
    const draftClock=this.clock,draftSpeed=this.speed
    this.started=true;this.time+=dt;this.clock+=dt
    const grade=this.side?slopeAt(path,start/path.step,this.side):point.grade
    const stepAir=this.wind?raceAir(this.windLoad??={},this.wind,this.clock,this.yaw,this.speed,
      windShelter(this.path.track,this.progress,this.side),this.car):null
    this.assistBrake=brakeAssist(this,dt,off,grade)
    const pedal=clamp(input.brake||0)
    const tilt=this.yaw-point.yaw
    const slope=Math.abs(grade*Math.cos(tilt)-point.bank*Math.sin(tilt))
    const reversing=this.reversing
    const rotatingSpeed=Math.abs(this.yawRate)*this.wallReach
    if(pedal<=0.35)this.slopeBrake=false
    else if(!reversing&&slope>=0.017&&speed>=0.035)this.slopeBrake=true
    const canReverse=reversing?this.speed<0.25&&pedal>0.015:!this.slopeBrake&&speed<0.035&&Math.abs(this.lat)+rotatingSpeed<0.45&&pedal>0.35
    // A pedal already held through lights-out is a stationary service brake.
    // Require a release before the first press-and-hold can request reverse.
    if(pedal<=0.12)this.gridBrakeHeld=false
    if(canReverse&&!this.gridBrakeHeld&&!input.throttle&&this.handTravel<0.045)this.reverseTime+=dt
    else this.reverseTime=0
    const reverse=this.reversing
    this.reverseCoast=(reversing||this.reverseCoast)&&this.speed<0
    const service=this.reverseCoast&&!reverse?Math.max(pedal,clamp(input.throttle||0)):pedal
    const throttle=reverse?(pedal-0.015)/0.985:this.assistBrake>0||this.reverseCoast?0:clamp(input.throttle||0,0,this.assistThrottle)
    const engagement=reverse&&!reversing&&dt>0?clamp((this.reverseTime-0.42)/dt):1
    const brake=reverse?0:Math.max(pedalDemand(service,speed,0.36),this.assistBrake)
    this.throttle=throttle;this.drsRequest=input.drs
    const paddle=input.paddle&&input.paddle!==this.lastPaddle?input.paddle:null
    if(paddle)this.lastPaddle=paddle
    let force=powertrain(this,dt,pedalDemand(throttle,speed,0.55)*engagement,reverse,paddle?.direction,input.holdManualGear)
    const priorHeave=this.heave,priorPitch=this.pitch,priorRoll=this.roll
    contactPatch(this,dt,point,force,brake,this.handTravel,grade,stepAir)
    updateReserve(this,dt,reverse?0:Math.max(service,this.assistBrake))
    const turn=this.yawRate*dt,sine=Math.sin(turn),cosine=Math.cos(turn)
    const forward=this.speed+this.accel*dt,right=this.lat+this.lateral*dt
    this.speed=forward*cosine+right*sine
    this.lat=right*cosine-forward*sine
    const stopSpeed=0.035+0.265*clamp(Math.max(brake,this.handTravel)/0.32)
    const settledAcross=Math.abs(this.lat)+Math.abs(this.yawRate)*this.wallReach<0.45
    const footHold=service>0.045||this.assistBrake>0.045
    const rearHold=this.handTravel>=0.045&&!footHold
    const supported=speed<0.3&&settledAcross&&canHoldSlope(this,slope,rearHold)
    if(!supported)this.hillHold=0
    else if(speed<stopSpeed&&(footHold||rearHold)&&!throttle)this.hillHold=1.25
    else this.hillHold=Math.max(0,this.hillHold-dt)
    const rollback=this.hillHold>0&&speed<1e-5&&(reverse?-this.speed:this.speed)<=0
    const balanced=brake>0||this.handTravel>0&&Math.abs(this.lateral)+Math.abs(this.yawRate)<1e-8
    const settled=balanced&&Math.abs(this.speed)<1e-5&&Math.abs(this.accel)<0.001
    const holding=!throttle&&(this.hillHold>0||slope<0.017&&speed<stopSpeed)||rollback||settled
    if(supported&&holding){
      this.speed=0;this.lat=0;this.yawRate=0
      if(speed<1e-5){this.accel=0;this.lateral=0}
    }else{
      if(throttle)this.hillHold=0
      this.yaw+=turn
    }
    this.spin-=this.speed*dt/0.35
    const yawSine=Math.sin(this.yaw),yawCosine=Math.cos(this.yaw)
    this.x+=(this.speed*yawSine+this.lat*yawCosine)*dt
    this.z+=(-this.speed*yawCosine+this.lat*yawSine)*dt
    this.impact=Math.max(0,this.impact-dt*3)
    this.brake=reverse?0:Math.max(service,this.assistBrake)
    this.locate(dt,priorHeave,priorPitch,priorRoll)
    updateWrongWay(this.wrongWay,dt,this.yaw-point.yaw,this.speed,this.lat,Math.abs(this.side)<=point.width+1.3)
    this.updateOpponents(dt,priorHeave,priorPitch,priorRoll,lock)
    const line=path.track.length*this.lap
    if(this.progress>=line){
      const remaining=timeAfterLine(start,this.progress,line,dt)
      this.last=this.time-remaining;this.lastValid=this.valid;this.valid=true
      this.finished=settings.race&&this.lap>=this.raceLaps
      this.time=this.finished?0:remaining
      if(this.finished)this.clock-=remaining
      if(settings.race&&this.slowZoneDistance)recordSlowZoneStep(this,start,dt,draftSpeed,draftClock)
      if(!this.finished){this.lap++;powerLap(this.energy)}
      if(settings.race)recordDraftStep(this,start,dt,draftSpeed,draftClock,this.finished?this.lap:this.lap-1,remaining)
      this.onLap?.(remaining,dt)
    }else if(settings.race){
      if(this.slowZoneDistance)recordSlowZoneStep(this,start,dt,draftSpeed,draftClock)
      recordDraftStep(this,start,dt,draftSpeed,draftClock,this.lap,0)
    }
  }
  updateOpponents(dt,priorHeave=this.heave,priorPitch=this.pitch,priorRoll=this.roll,lock=steeringLock(this.car)){
    if(!this.rivals.length)return
    const {car,path,traffic,clock,player,rivals}=this
    const mirrors=this.mirrorEdges?.traffic&&this.settings.damage!==false
    const mirrorStep=dt>0&&mirrors
    if(mirrorStep)priorMirrorPose(player,priorHeave,priorPitch,priorRoll)
    const length=path.track.length,finish=length*this.raceLaps
    syncPlayerPose(this)
    player.planningVelocity=player.sideSpeed
    player.planningAcceleration=samplePlayerAcceleration(player,clock,this.resetSerial,dt)
    player.planningCorner=0
    player.planningUntil=0
    if(this.wind)player.wakeDrift=wakeDrift(this.wind,clock,this.road.yaw,player.speed,windShelter(path.track,this.progress,this.side))
    const wakeResponse=1-Math.exp(-dt*9)
    const shiftResponse=this.setup.gearbox==='auto8'||this.setup.gearbox==='street'?Math.exp(-dt/1.25):null
    if(this.trafficGaps.length<traffic.length)this.trafficGaps=new Float64Array(traffic.length)
    if(!this.contactTravel||this.contactTravel.length<traffic.length){
      this.contactRows=new Uint16Array(traffic.length-1)
      this.contactTravel=new Float64Array(traffic.length)
    }
    const gaps=this.trafficGaps
    // Geometry is shared by every driver. Resolve it before any lane or
    // queue decisions so even the first car sees the current bend and yaw
    // of the last car, including after a reset or lateral contact correction.
    for(let slot=0;slot<rivals.length;slot++){
      const rival=rivals[slot]
      opponentRoad(path,rival)
      updateHeading(rival)
      if(this.wind){
        rival.windCover=windShelter(path.track,rival.distance,rival.side)
        rival.wakeDrift=wakeDrift(this.wind,clock,rival.road.yaw,rival.speed,rival.windCover)
      }
      rival.scale=laneScale(rival.road.curve,rival.side)
      // Do not let a later slot see an earlier slot's newly chosen line or
      // a wall impulse which hasn't yet happened for the rest of the field.
      rival.extraWidth=lateralOverhang(car,rival.headingSin,rival.headingCos)
      rival.extraLength=longitudinalOverhang(car,rival.headingSin,rival.headingCos)
      rival.planningVelocity=rival.sideSpeed
      rival.planningAcceleration=rival.acceleration
      rival.planningCorner=rival.capacity>0?clamp(Math.abs(rival.lateral-(rival.laneAccel||0))/rival.capacity):0
      rival.planningUntil=rival.plan
      rival.planningTarget=rival.target
    }
    this.draft=player.draft=wake(traffic,player,car,length,this.road.curve,wakeResponse)
    const grip=car.grip*(this.settings.wet?wetGripScale:1)
    const loosePenalty=path.track.city||path.track.id==='FR2'?0.16:0.41
    const aeroSensitivity=clamp(car.down*0.013)
    const reactionScale=this.settings.wet?1.18:0.79
    for(let slot=0;slot<rivals.length;slot++){
      const rival=rivals[slot]
      const {speed,side,distance}=rival
      rival.previousDistance=distance
      const station=distance/path.step,base=Math.floor(station),index=wrap(base,path.count)
      const here=rival.road
      rival.draft=wake(traffic,rival,car,length,here.curve,wakeResponse,gaps)
      const width=here.width??path.track.width
      rival.room=laneRoom(path,index,width,car,rival,station)
      const slowDistance=this.slowZoneDistance?.(distance)??Infinity
      const caution=this.cautionAt?.(distance,speed,clock)
      const neutralized=!!caution||slowQueueActive(this,distance,slowDistance,length)
      const keepLane=neutralized&&!laneBlocked(traffic,rival,car,gaps)
      if(rival.lappingSlot>=0&&(neutralized||lappingPairSuppressed(this,slot,rival.lappingSlot))){
        rival.lappingSlot=-1;rival.lappingSide=0;rival.hold=0;rival.plan=0
      }
      if(!keepLane&&clock>=rival.plan)chooseLane(this,rival,traffic,car,path,index,clock,this.settings.wet,this.setup.trackFront,gaps,finish,neutralized,slot)
      const wear=this.settings.damage===false?0:rival.damage.total
      const aeroLoss=aeroSensitivity*rival.draft*clamp(Math.abs(here.curve)*144)
      const surface=opponentGrip(this,rival,index,dt)
      const curve=loadCurve(path,here,station,speed)
      const grade=slopeAt(path,station,side)
      const weight=normalGravity(path,here,station,speed,rival.scale,curve,side,grade)
      const brakeGrip=grip*rival.setup.longitudinalGrip*rival.brakeEfficiency
      const brakeLimit=7.4*rival.setup.brakingGrip
      if(this.drsZones){
        const allowed=drsAllowed(this,rival,distance)
        const target=allowed&&!neutralized&&!this.settings.wet&&speed>39&&!rival.braking&&!rival.finished?1:0
        rival.trim+=clamp(target-rival.trim,-dt*10,dt*5)
      }else if(this.setup.gt3||this.setup.active){
        const priorDecel=rival.braking?brakeGrip*Math.min(brakeLimit,weight+rival.downforce/car.mass):0
        const brake=priorDecel>0?clamp((rival.brakeForce??0)/(car.mass*priorDecel)):0
        const yawRate=curve*speed/rival.scale
        if(this.setup.gt3){
          const straight=Math.abs(rival.steer)<0.017&&Math.abs(yawRate)<0.086&&Math.abs(rival.lateral)<3.9
          const enabled=straight&&!neutralized&&!this.settings.wet&&!rival.finished&&rival.acceleration>0.15
          gt3Wing(rival,dt,brake,enabled,true)
        }else{
          const hold=rival.braking||rival.finished||rival.wheels.some(highSlip)
          speedWing(rival,dt,yawRate,hold,brake)
        }
      }
      const air=this.wind?raceAir(rival.windLoad??={},this.wind,clock,here.yaw+rival.heading,speed,rival.windCover,car):null
      aeroLoads(this,rival,air?air.pressure:0.612*speed*speed)
      const normal=weight+rival.downforce/car.mass
      const decel=brakeGrip*Math.min(brakeLimit,normal)
      const across=curve*speed*speed/rival.scale-gravity*here.bank
      // The lane controller must spend some tyre grip countering crosswind.
      const windSide=air?air.sideForce*this.setup.densityRatio/car.mass:0
      const lateral=(path.track.oval?across/Math.sqrt(1+here.bank**2):across)-windSide
      const capacity=Math.max(1e-6,grip*normal*surface)
      rival.capacity=capacity
      const corner=clamp(Math.abs(lateral)/capacity)
      const brakingCorner=clamp(Math.abs(lateral)/Math.max(1e-6,capacity*rival.setup.lateralGrip))
      const draftPace=1+0.046*rival.draft*(1-corner)
      let desired=referenceSpeed(this,station,base,index)*(rival.finished?0.71:rival.pace)*(1-0.17*wear)*(1-aeroLoss)*draftPace*Math.sqrt(surface)
      desired*=1-rival.loose*loosePenalty
      const freePace=desired
      const brakeDecel=availableBrakeDeceleration(decel,surface,brakingCorner,grade,gravity)
      if(caution)desired=cautionPace(caution,freePace,speed,dt)
      if(Number.isFinite(slowDistance)){
        const approach=slowApproachDistance(path,distance,side,slowDistance,this.settings.race?finish:Infinity)
        desired=Math.min(desired,slowLimit(approach,Math.min(4.8,brakeDecel*0.66)))
      }
      const passing=traffic[rival.lappingSlot]
      const passingPace=passing?speedInLane(passing,rival.scale):0
      if(passing&&!neutralized&&!passing.finished&&!rival.finished&&passingPace>speed&&
        (side-passing.side)*rival.lappingSide>car.width+rival.extraWidth+.27+(passing.extraWidth||0)&&
        Math.abs(gaps[rival.lappingSlot]*rival.scale)<trafficLength(car,rival,passing)+Math.max(5,passingPace*.62)){
        // Ease off only after clearing the passing lane. Never brake just to yield.
        desired=Math.min(desired,speed+.18)
      }
      const outside=Math.abs(side)>width
      const rejoinSide=outside?Math.sign(side):0
      const rejoin=rejoinSide*rival.room
      const reaction=rival.reaction*reactionScale
      const headway=speed*reaction
      let yieldLane=false,holdSide=side
      let left=-rival.room,right=rival.room
      for(let neighbor=0;neighbor<traffic.length;neighbor++){
        const other=traffic[neighbor]
        if(rival===other)continue
        const gap=gaps[neighbor]*rival.scale,across=other.side-side
        const margin=car.width+rival.extraWidth+0.23+(other.extraWidth||0)
        const neighborPace=speedInLane(other,rival.scale)
        const pairLength=trafficLength(car,rival,other)
        if(outside&&Math.abs(other.side)<=width&&rejoinConflict(gap,neighborPace-speed,
          pairLength+1,other.side,rejoin,other.planningVelocity,margin,speed)){
          yieldLane=true
          const inset=rejoinSide<0?here.wallInsetLeft:here.wallInsetRight
          const wall=width+wallOffsetFromEdge-inset-car.width/2-rival.extraWidth
          const clearance=Math.min(rejoinSide*other.side+margin,wall-0.23)
          holdSide=rejoinSide*Math.max(rejoinSide*holdSide,clearance)
        }
        // Keep a close queue in line while the bumpers are clear. Sideways
        // avoidance still applies to overlapping cars and blocked lanes.
        const following=(keepLane||speed<2&&other.speed<2)&&!outside&&Math.abs(gap)>pairLength&&Math.abs(across)<margin
        if(!following&&Math.abs(gap)<pairLength+1.4+Math.abs(speed-neighborPace)*0.24){
          // Opposing lane changes need room to arrest lateral motion.
          const closing=(rival.sideSpeed-other.planningVelocity)*Math.sign(across)
          const clearance=margin+Math.max(0,closing)*0.45
          if(across>0)right=Math.min(right,other.side-clearance)
          else left=Math.max(left,other.side+clearance)
        }
        if(gap<=0)continue
        // The neighbour can already be on a wider or narrower sample when a
        // field enters a taper. Use its own road width so a car outside this
        // driver's lane does not accidentally hold a local caution queue.
        const otherWidth=other.road?.width??path.track.width
        const queue=neutralized&&withinRoad(other.side,otherWidth)&&movingInLane(other)
        if(queue&&gap<pairLength+1.2+speed*0.67)desired=Math.min(desired,neighborPace)
        if(!queue&&Math.abs(across)>=margin&&
          !cuttingIn(across,margin,rival,other,reaction,gap,speed-neighborPace,pairLength))continue
        // Match the leader at the requested headway. Below it, ease back
        // to open the gap even while the leader continues braking.
        const space=gap-pairLength-followingClearance-headway
        if(neighborPace<0){
          desired=Math.min(desired,oncomingLimit(space,neighborPace,reaction,brakeDecel))
          continue
        }
        const pace=followingPace(other,neighborPace,rival.scale,reaction)
        const safe=space>0
          ?Math.sqrt(pace*pace+2*brakeDecel*space)
          :Math.max(0,pace+space*0.6)
        desired=Math.min(desired,safe)
      }
      let rejoinSlope=0.26
      if(outside&&!yieldLane){
        // Aim more directly across deep gravel before rolling drag consumes
        // the remaining speed. Flatten the approach over the last car length.
        let gravel=0
        for(const wheel of rival.wheels)gravel+=wheel.gravelShare
        rejoinSlope+=0.34*(gravel/rival.wheels.length)*clamp((Math.abs(side)-width)/car.length)
      }
      const lateralLimit=clock<rival.reaction?0:Math.min(3.67,0.12+speed*rejoinSlope)
      const goal=yieldLane?holdSide:left<=right?clamp(outside?rejoin:keepLane?side:rival.target,left,right):side
      if(yieldLane)desired=Math.min(desired,8)
      const reserve=capacity*0.88
      // A sideways impact can leave the car sliding towards the barrier
      // even while it yields to traffic. Arrest that slide with the available
      // lateral grip, then use the normal lane-change rate for the rejoin.
      // Cornering load still consumes reserve, and reserveLong below reduces
      // acceleration and braking while the tyres work across the road.
      const arrestSlide=outside&&side*rival.sideSpeed>0&&(goal-side)*side<=0
      const steeringRate=arrestSlide?reserve:5.4*grip*surface*Math.sqrt(1-0.86*corner**2)
      const towardLeft=clamp(reserve+lateral,0,steeringRate)
      const towardRight=clamp(reserve-lateral,0,steeringRate)
      if(outside||path.track.city&&Math.abs(side)>rival.room+0.15){
        const stopping=Math.max(0.1,0.67*brakeDecel)
        desired=Math.min(desired,runoffSpeed(this,rival,station,yieldLane,stopping,side>0?towardLeft:towardRight,(goal-side)*side<0))
      }
      const steer=clamp((goal-side)*2.19,-lateralLimit,lateralLimit)
      const laneAccel=clamp((steer-rival.sideSpeed)/Math.max(dt,1e-6),-towardLeft,towardRight)
      const previousHeading=Math.atan2(rival.sideSpeed,Math.max(12,speed))
      rival.sideSpeed+=laneAccel*dt
      const combined=clamp(Math.abs(lateral+laneAccel)/capacity)
      const reserveLong=Math.sqrt(Math.max(0.09,1-combined**2))
      const traction=capacity*reserveLong
      const drag=air?air.dragPressure*dragArea(this.setup,rival)*(1-0.28*rival.draft):
        0.612*dragArea(this.setup,rival)*speed*speed*(1-0.28*rival.draft)
      rival.airDamageDrag=this.settings.damage===false?0:Math.abs(drag)*dragPenalty(rival.damage)
      const speedFactor=Math.tanh(speed*2.1)
      const rolling=rival.rolling*normal*speedFactor
      const dragAndRolling=(drag+(drag<0?-rival.airDamageDrag:rival.airDamageDrag))/car.mass+rolling
      const resistance=dragAndRolling+grade*gravity
      let power
      if(rival.energy?.type==='EV'){
        const {energy}=rival
        const peak=energy.peak*0.956/(Math.max(speed,energy.baseSpeed)*car.mass)
        const demand=(desired-speed)/0.28+resistance
        rival.throttle=clock>=rival.reaction?clamp(demand/peak):0
        const output=powertrain(rival,dt,rival.throttle,false)
        power=output*Math.min(1,rival.pace)/car.mass
      }else{
        const {gears}=this.setup
        const speedRatio=speed*3.6/car.limit
        if(rival.gear<gears.length&&(speedRatio>=gears[rival.gear]||rival.energy&&speedRatio>=gears[rival.gear-1])){
          while(rival.gear<gears.length&&speedRatio>=gears[rival.gear-1]*0.984)rival.gear++
          rival.rev=clamp(speedRatio/gears[rival.gear-1])
          rival.shift=0
        }
        const redline=gears[rival.gear-1]*car.limit/3.6
        const peak=car.hp*735.5*this.setup.efficiency*rival.pace/(redline*car.mass)
        const coast=engineResistance(rival)
        const demand=(desired-speed)/0.28+resistance+coast
        rival.throttle=clock>=rival.reaction?clamp(demand/(peak+coast)):0
        if(shiftResponse!==null){
          const cornering=clamp(Math.abs(lateral)/2.5)
          const braking=clamp((speed-desired)/1.5)
          const retained=(rival.shiftDemand??0)*shiftResponse
          rival.shiftDemand=Math.max(0.94*cornering,0.86*braking,retained,rival.throttle)
        }
        const output=powertrain(rival,dt,rival.throttle,false)
        rival.engineForce=Math.max(0,output)*rival.pace
        rival.engineDrag=Math.max(0,-output)
        power=rival.engineForce/car.mass
      }
      const driven=axleTraction(this,rival,weight,normal,dragAndRolling,reserveLong)
      const propulsion=Math.min(grip*6.1*rival.pace,power,traction,driven)
      const acceleration=propulsion-resistance
      const braking=Math.min(brakeDecel,traction)+resistance
      const lift=this.setup.rivalEngine&&desired===freePace&&desired<speed&&desired>0
      const targetChange=(desired-speed)*(lift?Math.min(1,dt/0.28):1)
      rival.nextSpeed=clock<rival.reaction?0:Math.max(0,speed+clamp(targetChange,-braking*dt,acceleration*dt))
      rival.normal=normal;rival.lateral=lateral+laneAccel;rival.laneAccel=laneAccel
      rival.acceleration=dt>0?(rival.nextSpeed-speed)/dt:0
      rival.travelSpeed=(speed+rival.nextSpeed)*0.5
      rival.brakeForce=car.mass*Math.max(0,-rival.acceleration-resistance)
      rival.tractionForce=rival.nextSpeed>0?car.mass*clamp(rival.acceleration+resistance,0,propulsion):0
      opponentLoads(this,rival,dt,reserveLong,rolling,grade,speedFactor)
      rival.nextHeading=Math.atan2(rival.sideSpeed,Math.max(12,rival.nextSpeed))
      rival.yawRate=rival.road.curve*rival.travelSpeed/rival.scale+(dt>0?(rival.nextHeading-previousHeading)/dt:0)
      const moved=side+rival.sideSpeed*dt
      rival.nextSide=moved
      if(Math.abs(moved)+this.wallReach>width)rivalWall(this,rival,moved,dt)
    }
    const steerResponse=1-Math.exp(-dt*14)
    for(let slot=0;slot<rivals.length;slot++){
      const rival=rivals[slot]
      rival.side=rival.nextSide;rival.speed=rival.nextSpeed;rival.heading=rival.nextHeading
      updateHeading(rival)
      rival.distance+=rival.speed*dt/rival.scale
      if(mirrorStep)priorMirrorPose(rival,rival.heave,rival.pitch,rival.roll)
      opponentWheels(this,rival,dt,lock,steerResponse)
      if(rival.energy&&Math.floor(rival.previousDistance/length)<Math.floor(rival.distance/length))powerLap(rival.energy)
    }
    separateTraffic(this,dt,mirrors)
    for(let slot=0;slot<rivals.length;slot++){
      const rival=rivals[slot]
      opponentRoad(path,rival)
      const inset=rival.side<0?rival.road.wallInsetLeft:rival.road.wallInsetRight
      rival.wallRoom=rival.road.width+wallOffsetFromEdge-inset-(Math.abs(rival.headingCos)*car.width+Math.abs(rival.headingSin)*car.length)/2
      if(!rival.finished&&rival.distance>=finish){
        rival.finished=true;rival.finishTime=clock-timeAfterLine(rival.previousDistance,rival.distance,finish,dt)
      }
    }
    if(dt>0)sampleRaceTraffic(this)
  }
}
