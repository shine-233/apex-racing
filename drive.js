import {clamp,wrap,speeds} from './catalog.js'
import {chassis,powertrain,engineResistance,contactPatch,canHoldSlope,normalGravity,loadCurve,slopeAt,wetGrip,recordWaterTrail,suspension,antiRoll,wheelRoad,roadProfile,runoffFootprint,groundGrip,rollingResistance,bodyMotion,suspensionPose,tyreCondition,tyreWork,heat,dragPenalty,cornerDamage,alignDamagedWheel,footprint,wheelRotation,steerWheels,wheelToe,impactWheels,driveSplit} from './tyres.js'
import {drsZones,drsAllowed,aeroLoads,gt3Wing,speedWing,dragArea} from './aero.js'
import {steeringLock,rearSteerRatio,rearTangent,frontTangent} from './steering.js'
import {frontDrive} from './transmission.js'
import {brakingEfficiency,discDrying} from './brakes.js'
import {powerStorage,resetPower,powerLap,accountPower} from './energy.js'
import {gridPosition} from './grid-position.js'
import {contactPlane} from './road-frame.js'
import {exposedTyre,wallTyre,tyreProjection} from './wheel-contact.js'
import {speedwayWall} from './surface.js'

const gapOnTrack=(distance,length)=>distance-Math.round(distance/length)*length
const laneScale=(curve,side)=>clamp(1-curve*side,0.55,1.45)
const timeAfterLine=(start,end,line,dt)=>end>start?dt*clamp((end-line)/(end-start)):0
const intact=()=>({front:0,rear:0,left:0,right:0,total:0})

export function pedalDemand(travel,speed,softness){
  const blend=clamp(1-Math.abs(speed)/8)
  return travel*(1-softness*blend*blend*(3-2*blend)*(1-travel)**2)
}

export function sampleRoad(path,index,ratio,road){
  const first=path.get(index),next=path.get(index+1)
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
  const hit=wallClearance(sim.path,sim.car,index,station-index,sign,driver.heading)
  return sign*Math.min(Math.abs(side),hit.margin)
}

function projectedClearance(path,index,ratio,sign,field,along,across,offset,flank){
  const road=sampleRoad(path,index,ratio,{})
  let margin=Infinity,station,projection,taper,wallOffset,contactStart,contactEnd,parallelSegments
  let previous,depth
  for(let segment=-3;segment<=3;segment++){
    const row=path.get(index+segment),edge=sign*(row.width+5.48-row[field])
    const east=row.x+row.rx*edge-road.x,south=row.z+row.rz*edge-road.z
    const next=east*road.rz-south*road.rx,outer=sign*(east*road.rx+south*road.rz)
    if(next>previous+1e-6){
      const slope=(outer-depth)/(next-previous)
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
          const joined=parallelSegments&&Math.abs(limit-margin)<1e-8&&Math.abs(lower-contactEnd)<1e-8&&Math.abs(slope+taper)<1e-10
          if(!joined){contactStart=lower;parallelSegments=[]}
          contactEnd=upper
          distance=(contactStart+contactEnd)*.5
          parallelSegments.push({first:previous,last:next,segment})
          const wall=parallelSegments.find(item=>item.last>=distance)
          wallOffset=(wall.segment-1+(distance-wall.first)/(wall.last-wall.first)-ratio)*path.step
          margin=limit;station=distance;projection=start+(distance-first)*rate;taper=-slope
          return
        }
        if(limit>=margin-1e-10)return
        parallelSegments=null
        margin=limit;station=distance;projection=lateral;taper=-slope
        wallOffset=(segment-1+(distance-previous)/(next-previous)-ratio)*path.step
      }
      if(offset===undefined)contact(along,along,across,across)
      else{
        contact(along-offset,-along-offset,across+flank,-across+flank)
        contact(-along-offset,-along+offset,-across+flank,-across-flank)
        contact(-along+offset,along+offset,-across-flank,across-flank)
        contact(along+offset,along-offset,across-flank,across+flank)
      }
    }
    previous=next;depth=outer
  }
  if(Number.isFinite(margin))return {margin,station,projection,taper,wallOffset}
}

export function wallClearance(path,car,index,ratio,sign,yaw){
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const cosine=Math.cos(yaw),sine=Math.sin(yaw)
  const halfLength=car.length/2,halfWidth=car.width/2
  const along=cosine*halfLength,across=sine*halfLength
  const offset=sine*halfWidth,flank=cosine*halfWidth
  if(path.track?.id==='US9'||path.track?.id==='US5'&&path.get(index).projectWall===sign){
    const actual=projectedClearance(path,index,ratio,sign,field,along,across,offset,flank)
    if(actual)return actual
  }
  let margin=Infinity,taper=0,contactStation=0,contactProjection=0,nearest=-Infinity,farthest=Infinity
  function bound(station,projection,edgeTaper){
    const position=ratio+station/path.step,segment=Math.floor(position)
    const start=path.get(index+segment),end=path.get(index+segment+1)
    const from=(start.width??path.track.width)-(start[field]??0)
    const to=(end.width??path.track.width)-(end[field]??0)
    const limit=from+(to-from)*(position-segment)+5.48-sign*projection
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
  return {margin,taper,station:contactStation,projection:contactProjection}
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
  const player=body===sim,offset=player?sim.side:body.nextSide
  const absolute=Math.abs(offset)
  if(absolute<hit.margin-1.1)return
  const heading=player?sim.yaw-sim.road.yaw:body.nextHeading,cosine=Math.cos(heading),sine=Math.sin(heading)
  const side=cosine>0?sign:-sign,edgePoints=mirrorOutline(sim,body,side)
  if(!edgePoints)return
  const {path}=sim
  const top=speedwayWall(path.track.id)?sign>0?1.244:.921:1.02
  const {roll,pitch,heave}=player||!elapsed?body:suspensionPose(body,sim.car,sim.setup,{})
  const rollCos=Math.cos(roll),rollSin=Math.sin(roll),pitchCos=Math.cos(pitch),pitchSin=Math.sin(pitch)
  const pose={station:(index+ratio)*path.step,side:offset,heading}
  const centerRow=path.get(index),scale=laneScale(centerRow.curve??0,offset)
  const floor=contactPlane(path,sim.car,pose,scale,0,0,pose)+.008
  const grade=pose.grade*cosine+pose.bank*sine,bank=pose.bank*cosine-pose.grade*sine
  const pitchLevel=1/Math.hypot(1,grade),pitchRise=grade*pitchLevel
  const rollLevel=1/Math.hypot(1,bank*pitchLevel),rollRise=bank*pitchLevel*rollLevel
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const width=point=>(point.width??path.track.width)+5.48-(point[field]??0)
  let following,preceding
  function rowAt(knot){
    if(knot===0)return centerRow
    if(knot===1)return following??=path.get(index+1)
    if(knot===-1)return preceding??=path.get(index-1)
    return path.get(index+knot)
  }
  let wallSegments
  if(hit.wallOffset!==undefined){
    const road=player?sim.road:sampleRoad(path,index,ratio,{})
    wallSegments=[]
    let previous,priorMargin,priorBase
    for(let segment=-3;segment<=3;segment++){
      const row=rowAt(segment),edge=sign*width(row)
      const east=row.x+row.rx*edge-road.x,south=row.z+row.rz*edge-road.z
      const next=east*road.rz-south*road.rx,outer=sign*(east*road.rx+south*road.rz),base=row.y-edge*row.bank
      if(next>previous+1e-6)wallSegments.push({start:previous,end:next,margin:priorMargin,base:priorBase,
        slope:(outer-priorMargin)/(next-previous),grade:(base-priorBase)/(next-previous)})
      previous=next;priorMargin=outer;priorBase=base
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
  const previousPose=changing?{rollCos:Math.cos(priorRoll),rollSin:Math.sin(priorRoll),pitchCos:Math.cos(priorPitch),pitchSin:Math.sin(priorPitch)}:null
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
  let first={},last={}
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
    tip=part<=0?start:part>=1?end:{y:start.y+(end.y-start.y)*part,lensEast:start.lensEast+(end.lensEast-start.lensEast)*part,
      lensUp:start.lensUp+(end.lensUp-start.lensUp)*part}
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
  const crownTimes=[]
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
  const rim=edgePoints.rim??edgePoints,face={}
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
  const startHit={},endHit={},edgeHit={}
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
  const swept={}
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

function trafficPose(path,car,vehicle,scale,cosine,sine,body,previous){
  const pose={station:vehicle.distance,side:vehicle.side,heading:vehicle.heading}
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

function mirrorTraffic(sim,rival,vehicle,scale,gap,offset,firstCos,firstSin,nextCos,nextSin,elapsed){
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
  const source=trafficPose(path,car,vehicle,scale,nextCos,nextSin,body)
  const target=trafficPose(path,car,rival,scale,firstCos,firstSin,other)
  const climb=target.grade*rival.speed+target.bank*rival.sideSpeed-source.grade*vehicle.speed-source.bank*vehicle.sideSpeed
  const priorSource=period&&vehicle.priorMirrorPose?trafficPose(path,car,vehicle,scale,nextCos,nextSin,vehicle.priorMirrorPose,source):source
  const priorTarget=period&&rival.priorMirrorPose?trafficPose(path,car,rival,scale,firstCos,firstSin,rival.priorMirrorPose,target):target
  const hit={depth:0},previous={}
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
    if(contact)touch={point,along,rise:paintRise,localPace,localDrift,forward:forwardSpeed}
    if(!edge.rim||!profile.sweep)continue
    if(index&&profile.sweep(previous.station,previous.height,previous.lateral,station-previous.station,height-previous.height,lateral-previous.lateral,hit)){
      const mix=(from,to)=>from+(to-from)*hit.part
      touch={point:{lensEast:mix(previous.point.lensEast,point.lensEast),lensUp:mix(previous.point.lensUp,point.lensUp)},
        along:mix(previous.along,along),rise:mix(previous.rise,paintRise),localPace:mix(previous.localPace,localPace),
        localDrift:mix(previous.localDrift,localDrift),forward:mix(previous.forward,forwardSpeed)}
    }
    previous.station=station;previous.height=height;previous.lateral=lateral
    previous.point=point;previous.along=along;previous.rise=paintRise
    previous.localPace=localPace;previous.localDrift=localDrift;previous.forward=forwardSpeed
  }
  if(!touch)return
  const closing=touch.localPace*hit.normal+touch.localDrift*hit.side,slide=touch.localPace*hit.side-touch.localDrift*hit.normal
  strikeMirror(sim,vehicle.damage,side,hit.depth,closing,slide,touch.along,touch.forward,touch.rise,touch.point)
}

function rivalWall(sim,rival,moved,dt){
  const {path,car,settings}=sim
  const sign=Math.sign(moved)
  const station=(rival.distance+rival.nextSpeed*dt/rival.scale)/path.step
  const index=Math.floor(station),heading=rival.nextHeading
  const hit=wallClearance(path,car,index,station-index,sign,heading)
  if(settings.damage!==false&&sim.mirrorEdges)mirrorBarrier(sim,sign,hit,station-index,dt,rival,index)
  const {margin,taper}=hit
  if(Math.abs(moved)<=margin+1e-8)return
  rival.nextSide=sign*margin
  const normalRight=sign/Math.sqrt(1+taper*taper),normalForward=taper*Math.abs(normalRight)
  const closing=rival.nextSpeed*normalForward+rival.sideSpeed*normalRight
  if(closing<=0)return
  const sliding=rival.nextSpeed*normalRight-rival.sideSpeed*normalForward
  const {push,scrape}=contactImpulse(1.16*closing,sliding,0,0,1,settings.wet?0.16:0.24)
  const cosine=Math.cos(heading),sine=Math.sin(heading)
  const localForward=normalForward*cosine+normalRight*sine,localRight=normalRight*cosine-normalForward*sine
  recordWall(car,rival,hit,heading,closing,rival.nextSpeed*cosine+rival.sideSpeed*sine,rival.sideSpeed*cosine-rival.nextSpeed*sine,localForward,localRight,station*path.step,sign,sim.clock,sim)
  rival.nextSpeed=Math.max(0,rival.nextSpeed-push*normalForward-scrape*normalRight)
  rival.sideSpeed-=push*normalRight-scrape*normalForward
  rival.nextHeading=Math.atan2(rival.sideSpeed,Math.max(12,rival.nextSpeed))
  if(settings.damage!==false)dent(car,rival.damage,closing,localForward,localRight,sim.mirrorEdges)
}

function runoffSpeed(sim,rival,station,yieldLane,deceleration){
  const {side,speed,scale}=rival
  const {car,path}=sim
  const field=side<0?'wallInsetLeft':'wallInsetRight'
  const outside=Math.abs(side)+car.width/2+0.45
  const look=Math.min(120,car.length+speed*1.4+speed*speed/(2*deceleration))
  let limit=Infinity
  for(let index=Math.floor(station)+1;(index-station)*path.step*scale<look;index++){
    const ahead=path.get(index)
    const wall=(ahead.width??path.track.width)+5.48-(ahead[field]??0)
    const shift=outside-wall
    if(shift<=0)continue
    const space=Math.max(0,(index-station)*path.step*scale-car.length/2)
    const time=shift/2.65+0.55
    const approach=yieldLane?0:space/time
    const stopping=Math.sqrt(2*deceleration*space)
    limit=Math.min(limit,approach,stopping)
  }
  return limit
}

function laneRoom(path,index,width,car,speed){
  let half=Math.min(width,path.get(index+5).width??width)
  if(path.track.city){
    const look=Math.min(110,car.length+1.8*speed)
    for(let offset=1;offset*path.step<=look;offset++){
      const point=path.get(index+offset)
      const wall=(point.width??width)+5.48-Math.max(point.wallInsetLeft??0,point.wallInsetRight??0)
      half=Math.min(half,wall-0.22)
    }
  }
  return Math.max(0.25,half-car.width/2-0.38)
}

function referenceSpeed(sim,station){
  const index=Math.floor(station),ratio=station-index
  const start=sim.limits[wrap(index,sim.path.count)]
  const end=sim.limits[wrap(index+1,sim.path.count)]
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
  const distance=sim.slowZoneDistance?.(sim.progress)??Infinity
  const slowingRate=(settings.wet?3.4:4.8)*efficiency*available
  const target=Math.min(referenceSpeed(sim,station)*scale,slowLimit(distance,slowingRate))
  const horizon=Math.max(3,speed*0.22)
  const upcoming=Math.min(referenceSpeed(sim,station+horizon/path.step)*scale,slowLimit(distance-horizon,slowingRate))
  const slowing=Math.max(0,(target**2-upcoming**2)/(2*horizon))
  const approach=clamp(1+(speed-target)/1.5)
  const demand=approach*(slowing-9.81*grade)+(speed-target-0.1)*3.6
  sim.assistThrottle=clamp(-demand/5.4)
  const normal=sim.normalGravity+sim.downforce/car.mass
  const response=normal*car.grip*sim.setup.longitudinalGrip*sim.setup.brakingGrip*efficiency*1.09
  const requested=clamp(demand/Math.max(1,response))
  const rate=requested>sim.assistBrake?8:12
  return sim.assistBrake+clamp(requested-sim.assistBrake,-dt*rate,dt*rate)
}

function steeringResponse(current,target,dt,rate,gainScale){
  if(current*target<0){
    const returnGain=16*gainScale
    const remaining=Math.abs(target)
    const distance=Math.abs(current)
    const linear=Math.min(distance,Math.max(0,distance+remaining-rate/returnGain))
    const centerTime=linear/rate+Math.log1p((distance-linear)/remaining)/returnGain
    if(dt>=centerTime){
      current=0
      dt-=centerTime
    }
  }
  const returning=Math.abs(target)<Math.abs(current)||target*current<0
  const gain=(returning?16:11)*gainScale
  const error=Math.abs(target-current)
  const linear=Math.max(0,error-rate/gain)
  if(linear>=rate*dt)return current+Math.sign(target-current)*rate*dt
  return target+(current-target>0?1:-1)*(error-linear)*Math.exp(-gain*(dt-linear/rate))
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

function wake(traffic,driver,car,length,curve,dt){
  let strongest=0
  if(driver.speed>12)for(const leader of traffic){
    if(leader===driver||leader.speed<=12)continue
    const gap=gapOnTrack(leader.distance-driver.distance,length)
    if(gap<car.length*0.78||gap>115)continue
    const width=car.width*0.86+gap*0.012
    const offset=leader.side-driver.side-curve*gap*gap*0.37
    const coverage=clamp(1-(offset/width)**2)
    const speed=clamp((Math.min(driver.speed,leader.speed)-12)/33)
    const orientation=clamp(Math.cos(leader.heading-driver.heading))
    const strength=coverage*speed*orientation*Math.exp(-Math.max(0,gap-car.length)/39)
    strongest=Math.max(strongest,strength)
  }
  return (driver.draft||0)+(strongest-(driver.draft||0))*(1-Math.exp(-dt*9))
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

function vehiclePoint(car,cosine,sine,along,across){
  const length=car.length/2,width=car.width/2
  const forward=along*cosine+across*sine,right=across*cosine-along*sine
  return {forward:Math.abs(forward)>1e-7?Math.sign(forward)*length:0,right:Math.abs(right)>1e-7?Math.sign(right)*width:0}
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

function tyreContact(car,hit,opposite,wheels,alignment,gap,across){
  if(alignment<.94||Math.abs(hit.right)<car.width*.49||Math.abs(opposite.right)<car.width*.49)return
  const side=opposite.right<0?0:1,axle=car.base*.5
  const pose=opposite.pose,heading=pose.heading-hit.pose.heading
  const skew=Math.sin(heading)
  const cosine=Math.cos(hit.pose.heading),sine=Math.sin(hit.pose.heading)
  const project=tyreProjection(opposite,hit,gap*cosine+across*sine,across*cosine-gap*sine)
  let strongest=0
  for(const index of [side,side+2]){
    const wheel=wheels[index],radius=wheel.radius
    const spin=Math.abs(wheel.rimSpeed)
    if(!radius||!wheel.rollingRadius||spin<2&&car.type!=='F')continue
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

function contactImpulse(rebound,sliding,normalArm,tangentArm,movingBodies,friction){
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
  return {push,scrape}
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
  const {push,scrape}=contactImpulse((1+restitution)*closing,sliding,normalArm,tangentArm,1,settings.wet?0.16:0.24)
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

function vehicleContact(sim,rival,other,elapsed){
  const {car,path,player}=sim
  const scale=(rival.scale+other.scale)*0.5
  const gap=gapOnTrack(other.distance-rival.distance,path.track.length)*scale
  const side=other.side-rival.side
  const mirrors=sim.mirrorEdges?.traffic&&sim.settings.damage!==false
  const reachSquared=car.length*car.length+car.width*car.width+1
  const acrossStep=mirrors&&elapsed>0?(rival.sideSpeed-other.sideSpeed)*elapsed:0
  const alongStep=mirrors&&elapsed>0?(rival.speed-other.speed)*elapsed:0
  if(gap*gap+side*side>reachSquared){
    const motion=acrossStep*acrossStep+alongStep*alongStep
    if(!motion)return false
    const closest=clamp(-(gap*alongStep+side*acrossStep)/motion)
    if((gap+alongStep*closest)**2+(side+acrossStep*closest)**2>reachSquared)return false
  }
  const firstSin=Math.sin(rival.heading),firstCos=Math.cos(rival.heading)
  const nextSin=Math.sin(other.heading),nextCos=Math.cos(other.heading)
  const sine=Math.abs(firstCos*nextSin-firstSin*nextCos),cosine=Math.abs(firstCos*nextCos+firstSin*nextSin)
  const length=(car.length*(1+cosine)+car.width*sine)*0.5+0.025
  const width=(car.width*(1+cosine)+car.length*sine)*0.5+0.025
  let overlap=Infinity,along=0,across=0
  function axis(forward,right,extent){
    const center=gap*forward+side*right
    const penetration=extent-Math.abs(center)
    if(penetration<overlap){
      const sign=center>=0?1:-1
      overlap=penetration;along=forward*sign;across=right*sign
    }
  }
  axis(firstCos,firstSin,length);axis(-firstSin,firstCos,width)
  axis(nextCos,nextSin,length);axis(-nextSin,nextCos,width)
  if(mirrors&&overlap+Math.max(0,-alongStep*along-acrossStep*across)>-.5){
    mirrorTraffic(sim,rival,other,scale,gap,side,firstCos,firstSin,nextCos,nextSin,elapsed)
    mirrorTraffic(sim,other,rival,scale,-gap,-side,nextCos,nextSin,firstCos,firstSin,elapsed)
  }
  if(overlap<0.0001)return false
  const firstStation=rival.distance,firstOffset=rival.side
  const nextStation=other.distance,nextOffset=other.side
  const share=other===player?1:0.5
  const firstSide=rival.side-overlap*across*share
  rival.distance-=overlap*along*share/scale
  rival.side=wallLimit(sim,rival,firstSide)
  const secondSide=other.side+overlap*across*(1-share)+(rival.side-firstSide)
  if(other!==player){
    other.distance+=overlap*along*(1-share)/scale
    other.side=wallLimit(sim,other,secondSide)
    rival.side=wallLimit(sim,rival,rival.side+(other.side-secondSide))
  }else if(secondSide!==other.side){
    const resolved=wallLimit(sim,player,secondSide)
    const shift=resolved-player.side
    sim.x+=shift*sim.road.rx;sim.z+=shift*sim.road.rz
    sim.y-=shift*sim.road.bank
    sim.side=player.side=resolved
  }
  const inverseRadius=other===player?Math.sqrt(car.mass/sim.setup.inertia):0
  const normalArm=0.5*(side*along-gap*across)*inverseRadius
  const tangentArm=-0.5*(gap*along+side*across)*inverseRadius
  const nextRate=other===player?sim.yawRate:other.yawRate
  const rotation=other===player?nextRate/inverseRadius:0
  const relativeAlong=rival.speed-other.speed,relativeAcross=rival.sideSpeed-other.sideSpeed
  const closing=relativeAlong*along+relativeAcross*across-rotation*normalArm
  if(closing<=0)return true
  const sliding=relativeAcross*along-relativeAlong*across-rotation*tangentArm
  const {push,scrape}=contactImpulse(1.16*closing,sliding,normalArm,tangentArm,2,sim.settings.wet?0.13:0.2)
  const longitudinal=push*along-scrape*across,lateral=push*across+scrape*along
  const firstPose=impactPose(firstStation,firstOffset,rival.heading,rival,rival.yawRate,
    rival.speed*firstCos+rival.sideSpeed*firstSin,rival.sideSpeed*firstCos-rival.speed*firstSin)
  const nextPose=impactPose(nextStation,nextOffset,other.heading,other===player?sim:other,nextRate,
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
  const first=vehiclePoint(car,firstCos,firstSin,along,across)
  const next=vehiclePoint(car,nextCos,nextSin,-along,-across)
  recordVehicle(car,rival.damage,first,next,gap+next.forward*nextCos-next.right*nextSin,side+next.forward*nextSin+next.right*nextCos,firstCos,firstSin,closing)
  recordVehicle(car,other.damage,next,first,-gap+first.forward*firstCos-first.right*firstSin,-side+first.forward*firstSin+first.right*firstCos,nextCos,nextSin,closing)
  relativeSlide(rival,other,nextRate,relativeAlong,relativeAcross,firstCos,firstSin,nextCos,nextSin)
  const firstHit=rival.damage.contact,nextHit=other.damage.contact
  firstHit.clock=nextHit.clock=sim.clock
  firstHit.pairId=nextHit.pairId=++sim.contactSerial
  firstHit.otherId=sim.traffic.indexOf(other)
  nextHit.otherId=sim.traffic.indexOf(rival)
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
      tyreContact(car,firstHit,nextHit,other===player?sim.wheels:other.wheels,alignment,touchAlong,touchAcross)
      tyreContact(car,nextHit,firstHit,rival.wheels,alignment,-touchAlong,-touchAcross)
    }
    dent(car,rival.damage,push,along*firstCos+across*firstSin,across*firstCos-along*firstSin,sim.mirrorEdges)
    dent(car,other.damage,push,-localForward,-localRight,sim.mirrorEdges)
  }
  return true
}

function recoveryGap(rival,car,gap,side){
  const sine=Math.abs(Math.sin(rival.heading)),cosine=Math.abs(Math.cos(rival.heading))
  const length=(car.length*(1+cosine)+car.width*sine)/2+1
  const span=(car.width*(1+cosine)+car.length*sine)/2+0.55
  const lateral=rival.side-side
  if(gap>length||gap<-length-rival.speed*0.8)return Infinity
  const start=rival.speed?Math.max(0,(-length-gap)/rival.speed):0
  const end=rival.speed?Math.min(0.8,(length-gap)/rival.speed):0.8
  if(!rival.sideSpeed)return Math.abs(lateral)>=span?Infinity:start
  const direction=Math.sign(rival.sideSpeed)
  const enter=(-direction*span-lateral)/rival.sideSpeed
  const leave=(direction*span-lateral)/rival.sideSpeed
  const first=Math.max(start,enter)
  return first<=Math.min(end,leave)?first:Infinity
}

function recoveryPose(sim){
  const {car,path,rivals,totalIndex}=sim
  const samples=Math.ceil(car.length/(2*path.step))
  let fallback={index:totalIndex,side:0},best=-Infinity
  for(let back=0;back<=Math.ceil(84/path.step);back++){
    const index=totalIndex-back,point=path.get(index)
    let width=point.width??path.track.width
    for(let offset=1;offset<=samples;offset++)width=Math.min(width,path.get(index+offset).width??width,path.get(index-offset).width??width)
    const room=Math.max(0,width-car.width/2-0.54)
    for(const lane of [0,-0.54,0.54,-1,1]){
      const side=room*lane
      let safety=Infinity
      for(const rival of rivals){
        const gap=gapOnTrack(rival.distance-index*path.step,path.track.length)
        safety=Math.min(safety,recoveryGap(rival,car,gap,side))
      }
      if(safety===Infinity)return {index,side}
      if(safety>best){best=safety;fallback={index,side}}
    }
  }
  return fallback
}

function opponent(index,car,path,setup,settings){
  const {lane,distance,side,width}=gridPosition(path,index)
  const station=distance/path.step,base=Math.floor(station)
  const road=sampleRoad(path,base,station-base,{})
  const wheels=setup.wheels.map(wheel=>({...wheel,brakeEfficiency:1,rollingSpeed:0,brakeHeat:0,tyreHeat:0,curb:0,rise:0}))
  return {car,energy:powerStorage(car,path.track.id),distance,speed:0,side,lane,sideSpeed:0,heading:0,damage:intact(),road,wheels,scale:laneScale(road.curve,side),
    setup,settings,gear:1,cvtRatio:setup.variator?.low,shift:0,rev:car.cyl?0.114:0,boost:0,turbine:0,engineDrag:0,engineBraking:0,
    heave:0,roll:0,pitch:0,steer:0,yawRate:0,airDamageDrag:0,trim:0,frontAero:0,downforce:0,airbrake:0,drsReady:false,
    pace:[0.827,0.874,0.799,0.902,0.854][index],reaction:[0.34,0.25,0.39,0.18,0.29][index],
    plan:0,hold:0,target:0,room:width-car.width/2,braking:false,finished:false,finishTime:0}
}

function opponentGrip(sim,rival,index,dt){
  const {settings,path,setup}=sim
  const {speed,side,road,heading,scale}=rival
  const sine=Math.sin(heading),cosine=Math.cos(heading)
  const yawRate=road.curve*speed/scale
  let support=0,surface=0,lift=0,rolling=0,loose=0,frontSupport=0,frontGrip=0
  for(const wheel of rival.wheels){
    const along=wheel.arm*cosine-wheel.offset*sine
    const across=side+wheel.arm*sine+wheel.offset*cosine-0.5*road.curve*along*along
    const local=wheelRoad(path,road,rival.distance+along,wheel)
    const edge=Math.abs(across)-local.width
    const runoff=edge>0?runoffFootprint(path,wheel,rival,rival.distance,heading,speed*dt,edge):undefined
    wheel.rise=roadProfile(wheel,path,local,edge,rival.distance+along,speed,across,speed*dt/scale,runoff)
    cornerDamage(wheel,settings.damage===false?null:rival.damage)
    const water=wetGrip(sim,wheel,local,along,across,rival.distance,speed,yawRate,rival)
    if(settings.wet&&wheel.front)recordWaterTrail(wheel,rival.distance+along,across,speed,sim.clock)
    const rubber=path.rubber?.(index,across,settings.wet)??1
    const tyreGrip=water*rubber*tyreCondition(wheel,setup.optimum,settings)
    const grip=tyreGrip*groundGrip(sim,wheel,speed)
    if(setup.rallyDiff&&wheel.gravelShare)wheel.gravelGrip=tyreGrip
    wheel.contactGrip=grip
    wheel.capacity=grip*wheel.load*sim.car.grip
    support+=wheel.load
    surface+=grip*wheel.load
    if(wheel.front){frontSupport+=wheel.load;frontGrip+=grip*wheel.load}
    const toe=wheelToe(wheel)
    wheel.scrubDrag=toe?sim.car.grip*grip*Math.tanh(toe*(wheel.front?10.21:11.56))*Math.sin(toe)*clamp(speed/4):0
    lift+=wheel.hydro*wheel.load
    rolling+=(rollingResistance(sim,wheel)+wheel.scrubDrag)*wheel.load
    loose+=(wheel.looseShare+wheel.runoffShare+wheel.paverShare*0.55)*wheel.load
  }
  rival.brakeEfficiency=brakingEfficiency(setup.brakes,rival.wheels)
  rival.hydro=lift/(support||1)
  rival.rolling=rolling/(support||1)
  rival.loose=loose/(support||1)
  rival.frontGrip=frontGrip/(frontSupport||1)
  rival.rearGrip=(surface-frontGrip)/(support-frontSupport||1)
  return surface/((support||1)*(settings.wet?0.732:1))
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

function opponentLoads(sim,rival,dt,reserve,rolling,grade){
  const {car,setup}=sim
  const {normal,lateral,acceleration}=rival
  const weight=car.mass*normal-rival.downforce
  const loadedFront=setup.frontShare*weight+rival.frontAero-car.mass*(acceleration+9.81*grade)*setup.cg/car.base
  const front=clamp(loadedFront/(car.mass*normal),0.13,0.856)
  const frontLoad=car.mass*normal*front,rearLoad=car.mass*normal*(1-front)
  const shift=car.mass*lateral*setup.cg
  antiRoll(rival.wheels,setup,dt,frontLoad,rearLoad,shift,front)
  let brakeSupport=0,rollingForce=0
  const speedFactor=Math.tanh(rival.speed*2.1)
  for(const wheel of rival.wheels){
    suspension(wheel,setup,dt,wheel.rise,wheel.cornerLoad)
    if(setup.rallyDiff&&wheel.gravelShare)wheel.contactGrip=wheel.gravelGrip*groundGrip(sim,wheel,rival.speed)
    wheel.capacity=wheel.contactGrip*wheel.load*car.grip
    wheel.rollingForce=rollingResistance(sim,wheel)*wheel.load*speedFactor
    wheel.scrubForce=wheel.scrubDrag*wheel.load*speedFactor
    rollingForce+=wheel.rollingForce+wheel.scrubForce
    brakeSupport+=wheel.capacity*wheel.brakeEfficiency
  }
  const [frontLeft,frontRight,rearLeft,rearRight]=rival.wheels
  rival.frontCapacity=frontLeft.capacity+frontRight.capacity
  rival.rearCapacity=rearLeft.capacity+rearRight.capacity
  rival.brakeSupport=brakeSupport
  if(setup.rallyDiff)rival.driveSplit=frontDrive(rival,setup)
  if(!dt)return
  const frontSplit=rival.driveSplit
  const brakeLimit=brakeSupport*setup.longitudinalGrip
  if(rival.frontCapacity+rival.rearCapacity||rival.brakeForce>1e-6)rival.brakeDemand=rival.brakeForce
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

function opponentWheels(sim,rival,dt){
  const {car,setup}=sim
  const {speed,sideSpeed,lateral,energy,travelSpeed,frontCapacity,rearCapacity,brakeSupport}=rival
  const frontSplit=rival.driveSplit
  const velocity=Math.hypot(speed,sideSpeed)
  const intended=rival.road.curve/rival.scale+rival.laneAccel/Math.max(64,speed*speed)
  const lock=steeringLock(car)
  const rearRatio=rearSteerRatio(car,speed)
  const target=clamp(Math.atan(frontTangent(car,intended,rearRatio)),-lock,lock)
  const change=(target-rival.steer)*(1-Math.exp(-dt*14))
  const limit=dt*Math.min(2.65,1.07+18/Math.max(6,speed))
  rival.steer+=clamp(change,-limit,limit)
  const frontTurn=Math.tan(rival.steer),rearTurn=rearTangent(car,frontTurn,rearRatio)
  const curve=(frontTurn-rearTurn)/car.base
  const rearWidth=curve*setup.trackRear/2
  const travelScale=rearTurn?(Math.hypot(1+rearWidth,rearTurn)+Math.hypot(1-rearWidth,rearTurn))/2:1
  let lateralReserve=0
  const coastBlend=coastDistribution(rival)
  for(const wheel of rival.wheels){
    if(!rival.engineBraking)wheel.engineBrake=0
    const {engineBrake}=wheel
    const weighted=(rival.brakeForce-coastBlend*rival.engineBraking)*wheel.capacity*wheel.brakeEfficiency/(brakeSupport||1)
    const braking=weighted+coastBlend*engineBrake
    const axleCapacity=wheel.front?frontCapacity:rearCapacity
    const motorShare=(wheel.front?frontSplit:1-frontSplit)*wheel.capacity/(axleCapacity||1)
    const thrust=(setup.axleDiff||splitMotorAxles(energy))&&dt?wheel.axleForce:rival.tractionForce*motorShare
    wheel.forceLong=thrust-braking
    wheel.abs=wheel.load>0&&speed>2&&braking>0&&rival.brakeDemand>rival.brakeForce+1e-6
    const limit=wheel.capacity*setup.longitudinalGrip
    const longitudinal=limit?clamp(wheel.forceLong/limit,-1,1):0
    wheel.lateralCapacity=wheel.capacity*setup.lateralGrip*Math.sqrt(1-longitudinal**2)
    lateralReserve+=wheel.lateralCapacity
    const slipRatio=driveSlip(longitudinal)
    const radiusRatio=1-curve*wheel.offset
    const turn=wheel.front?frontTurn:rearTurn
    wheel.steer=Math.atan2(turn,radiusRatio)+wheelToe(wheel)
    const hubSpeed=velocity*Math.hypot(radiusRatio,turn)/travelScale
    const brakeTorqueForce=wheel.load?0:(rival.brakeDemand??0)*wheel.staticLoad*wheel.brakeEfficiency/(9.81*car.mass)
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
  bodyMotion(rival,car,setup)
  if(energy&&dt>0)accountPower(rival,dt,1,travelSpeed-rival.acceleration*dt/2)
  for(const wheel of rival.wheels){
    wheel.forceLat=wheel.lateralCapacity*transverse
    wheel.slipAngle=wheel.load?slipAngle/(wheel.front?10.21:11.56):0
    wheel.slip=clamp(Math.max((Math.abs(wheel.slipAngle)-0.083)*5.5,(Math.abs(wheel.slipRatio)-0.084)*6.5))*clamp(speed/6)
    const longitudinalWork=wheel.brakeSlipPower+Math.max(0,wheel.forceLong)*travelSpeed*Math.max(0,wheel.slipRatio)
    const work=longitudinalWork+travelSpeed*(Math.abs(wheel.forceLat*Math.tan(wheel.slipAngle))+wheel.scrubForce)
    const drag=travelSpeed*wheel.rollingForce
    tyreWork(sim,wheel,dt,speed,work,drag)
    heat(rival,dt,wheel)
  }
}

function racingLine(path,index,speed){
  const ahead=Math.round((12+speed*0.67)/path.step)
  const apex=path.get(index-2).curve+2*path.get(index).curve+path.get(index+2).curve
  const approach=path.get(index+ahead-2).curve+path.get(index+ahead+2).curve
  return Math.tanh(20*apex-22*approach)*0.74
}

function wheelTrackGrip(path,index,side,trackWidth,wet){
  if(!path.rubber)return 1
  const left=path.rubber(index,side-trackWidth/2,wet)
  const right=path.rubber(index,side+trackWidth/2,wet)
  return (left+right)*0.5
}

const laneCosts=new Float64Array(11)

function chooseLane(driver,traffic,car,path,index,clock,wet,trackWidth){
  const {distance,speed,side,room}=driver
  const line=racingLine(path,index,speed)
  const aim=line*room*(wet?0.78:1)+driver.lane*0.21
  const margin=car.width+(wet?0.58:0.42),reach=car.length+6+speed*(wet?0.69:0.55)
  const passing=clamp(1-Math.abs(line)*1.4)*clamp((speed-12)/24)
  const preview=wrap(index+Math.round((speed*0.75+6)/path.step),path.count)
  const gripWeight=wet?clamp(speed/20)*(19+22*Math.abs(line)):0
  for(let band=-5;band<=5;band++){
    const lane=room*band/5
    let cost=Math.abs(lane-aim)*0.68+Math.abs(lane-side)*0.31
    if(gripWeight)cost+=gripWeight*(1-wheelTrackGrip(path,preview,lane,trackWidth,true))
    if(clock<driver.hold)cost+=Math.abs(lane-driver.target)*1.82
    laneCosts[band+5]=cost
  }
  for(const other of traffic){
    if(driver===other)continue
    const gap=gapOnTrack(other.distance-distance,path.track.length)*driver.scale
    const closing=speed-other.speed*driver.scale/other.scale
    const pull=gap>reach&&gap<reach+34&&closing>0.3&&closing<7
    const nearby=gap<=reach+Math.max(0,closing)*1.26&&gap>=-car.length-4+Math.min(0,closing)*0.76
    if(!pull&&!nearby)continue
    const personalSpace=margin+(other.extraWidth||0)
    const converging=gap*closing>0&&Math.abs(closing)>0.25
    const forecast=converging?clamp(gap/closing,0.46,1.26):0.46
    const corner=other.capacity>0?clamp(Math.abs(other.lateral-(other.laneAccel||0))/other.capacity):0
    const steering=(wet?2.1:3)*Math.sqrt(1-0.86*corner*corner)
    const travel=clamp(other.sideSpeed*forecast,-1.3,1.3)
    const limit=0.5*steering*forecast*forecast
    const change=other.plan>clock?clamp(other.target-other.side-travel,-limit,limit):0
    const projected=other.side+travel+change
    const turn=change?clamp(-travel/(2*change)):0
    const extreme=other.side+turn*(travel+change*turn)
    const left=Math.min(other.side,projected,extreme),right=Math.max(other.side,projected,extreme)
    const adjacent=Math.abs(gap)<car.length+1.5||Math.abs(gap-closing*0.55)<car.length+1
    for(let band=-5;band<=5;band++){
      const lane=room*band/5
      if(pull)laneCosts[band+5]+=passing*clamp(Math.abs(lane-other.side)/car.width)*0.93
      if(!nearby)continue
      const clearance=Math.max(0,left-lane,lane-right)
      const crossing=(lane-other.side)*(side-other.side)<0
      if(adjacent&&crossing)laneCosts[band+5]+=56
      if(gap>car.length&&gap<reach&&closing>0.2&&clearance>=personalSpace){
        const risk=clamp((gap-car.length)/(speed+1))
        laneCosts[band+5]+=passing*clamp((clearance-personalSpace)/car.width)*risk
      }
      if(clearance>=personalSpace)continue
      const urgency=adjacent?19:gap>0?clamp(1.1-(gap-1.2*Math.max(0,closing))/reach)*11:3
      laneCosts[band+5]+=urgency*(1.12-clearance/personalSpace)
    }
  }
  let best=Infinity,target=side
  for(let band=-5;band<=5;band++){
    const cost=laneCosts[band+5]
    if(cost<best){best=cost;target=room*band/5}
  }
  if(Math.abs(target-side)>car.width*0.7&&clock>=driver.hold)driver.hold=clock+0.64
  driver.target=target
  driver.plan=clock+0.123+driver.reaction*0.13
}

export class Drive {
  constructor(path,car,settings){
    Object.assign(this,{path,car,settings,index:0,totalIndex:0,progress:0,time:0,lap:1,valid:true,last:0,finished:false,started:false,clock:0})
    this.setup=chassis(car,settings.wet,path.track.id)
    this.wallReach=Math.hypot(car.length,car.width)/2
    if(this.setup.formula&&this.setup.active)this.drsZones=drsZones(path.track)
    this.energy=powerStorage(car,path.track.id)
    if(this.energy?.type==='EV')this.setup.longitudinalGrip=this.energy.grip
    this.damage=intact()
    this.road={}
    this.wheels=this.setup.wheels
    this.limits=speeds(path,car,settings.wet)
    this.rivals=Array.from({length:settings.race?5:0},(_,index)=>opponent(index,car,path,this.setup,settings))
    this.player={damage:this.damage};this.traffic=[...this.rivals,this.player]
    this.contactSerial=0
    this.reset(true)
  }
  get reversing(){
    return this.reverseTime>0.42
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
    this.resetSerial=(this.resetSerial??0)+1
    resetPower(this.energy)
    this.launchAssist=0
    this.manualHold=0
    this.cvtRatio=this.setup.variator?.low
    this.handTravel=0
    if(this.setup.rallyDiff?.active)for(const wheel of this.wheels)wheel.diffShare=0.5
    this.discDryTime=0;this.dryingForce=0
    this.steeringTorque=0;this.steeringPull=0
    this.boost=0;this.turbine=0;this.draft=0;this.player.draft=0;this.trim=0
    this.hillHold=0;this.slopeBrake=false;this.reverseCoast=false;this.normalGravity=9.81;this.assistBrake=0;this.assistThrottle=1;this.surfaceGrip=1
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
    Object.assign(this,{x:point.x+side*point.rx,z:point.z+side*point.rz,y:point.y-point.bank*side,yaw:point.yaw,side,yawRate:0,speed:0,lat:0,gear:1,shift:0,rev:this.car.cyl?0.114:0,steer:0,accel:0,lateral:0,spin:0,impact:0,slip:0,reverseTime:0,throttle:0,brake:0,curb:0,roll:0,pitch:0,heave:0,sideTransfer:0,longTransfer:0,abs:false,tc:false})
    for(const wheel of this.wheels)Object.assign(wheel,{
      flatAngle:(wheel.flatAngle-wheel.spin)%(2*Math.PI),flatDepth:0,lockWork:0,crossLoad:0,rimStrike:0,rimStrikePeak:0,
      compression:0,bump:0,bumpVelocity:0,velocity:0,stop:0,barForce:0,barLoad:0,spin:0,rotationRate:0,rotorLoss:0,airborne:false,handLocked:false,releaseDirection:0,landingSlip:0,landingHeat:0,rimSpeed:0,hubSpeed:0,overspeed:0,spinHeat:0,spinBrakeHeat:0,slip:0,
      camber:wheel.staticCamber,
      load:wheel.staticLoad,capacity:wheel.staticLoad*this.car.grip,slipRatio:0,relaxedRatio:null,slipAngle:0,sideReserve:1,abs:false,absRelease:0,stabilityRelease:0,tc:false,tcRelease:0,road:'asphalt',forceLong:0,forceLat:0,shoulderBias:0,
      water:0,hydro:0,waterTrail:null,curb:0,curbPeak:0,curbShare:0,paintShare:0,looseShare:0,gravelShare:0,paverShare:0,runoffShare:0,redZoneShare:0,rollingSpeed:0,signedSpeed:0,brakeHeat:0,tyreHeat:0,shaftForce:0,shaftPower:0,recoverable:0,recoveryForce:0
    })
    for(const wheel of this.wheels){
      alignDamagedWheel(wheel,this.settings.damage===false?null:this.damage)
      wheel.steer=wheelToe(wheel)
      footprint(wheel)
    }
    if(!first)this.valid=false
  }
  locate(elapsed=0,priorHeave=this.heave,priorPitch=this.pitch,priorRoll=this.roll){
    const {get,count,step}=this.path
    let best=Infinity,move=0,ratio=0
    for(let offset=-5;offset<=5;offset++){
      const start=get(this.index+offset),end=get(this.index+offset+1)
      const east=end.x-start.x,south=end.z-start.z
      const fraction=clamp(((this.x-start.x)*east+(this.z-start.z)*south)/(east*east+south*south||1))
      const dist=(this.x-start.x-east*fraction)**2+(this.z-start.z-south*fraction)**2
      if(dist<best){best=dist;move=offset;ratio=fraction}
    }
    if(ratio>=1-1e-9){move++;ratio=0}
    this.index=wrap(this.index+move,count)
    const point=sampleRoad(this.path,this.index,ratio,this.road)
    this.totalIndex+=move
    this.progress=(this.totalIndex+ratio)*step
    this.side=(this.x-point.x)*point.rx+(this.z-point.z)*point.rz
    const width=point.width
    if(Math.abs(this.side)>width+1.3)this.valid=false
    if(Math.abs(this.side)+this.wallReach>width){
      const sign=Math.sign(this.side)
      const hit=wallClearance(this.path,this.car,this.index,ratio,sign,this.yaw-point.yaw)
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
  tick(dt,input){
    if(this.finished)return
    const {path,car,settings,road:point,progress:start}=this
    this.handTravel=input.hand?1:Number.isFinite(input.handTravel)?clamp(input.handTravel):0
    const waiting=!this.started&&!input.throttle&&!input.brake
    if(waiting&&!input.steer&&!this.steer){
      this.steerTarget=0;this.steerAssist=0
      return
    }
    const speed=Math.abs(this.speed)
    const off=Math.abs(this.side)>(point.width??path.track.width)
    const mu=car.grip*(settings.wet?0.73:1)*this.surfaceGrip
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
    const steeringRate=direct?2.65:Math.min(2.65,1.07+18/Math.max(6,speed))
    this.steer=steeringResponse(this.steer,target,dt,steeringRate,1-0.19*speedBlend)
    if(waiting){
      if(!target&&Math.abs(this.steer)<1e-8)this.steer=0
      steerWheels(this)
      return
    }
    this.started=true;this.time+=dt;this.clock+=dt
    const grade=this.side?slopeAt(path,start/path.step,this.side):point.grade
    this.assistBrake=brakeAssist(this,dt,off,grade)
    const pedal=clamp(input.brake||0)
    const tilt=this.yaw-point.yaw
    const slope=Math.abs(grade*Math.cos(tilt)-point.bank*Math.sin(tilt))
    const reversing=this.reversing
    const rotatingSpeed=Math.abs(this.yawRate)*this.wallReach
    if(pedal<=0.35)this.slopeBrake=false
    else if(!reversing&&slope>=0.017&&speed>=0.035)this.slopeBrake=true
    const canReverse=reversing?this.speed<0.25&&pedal>0.015:!this.slopeBrake&&speed<0.035&&Math.abs(this.lat)+rotatingSpeed<0.45&&pedal>0.35
    if(canReverse&&!input.throttle&&this.handTravel<0.045)this.reverseTime+=dt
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
    const force=powertrain(this,dt,pedalDemand(throttle,speed,0.55)*engagement,reverse,paddle?.direction)
    const priorHeave=this.heave,priorPitch=this.pitch,priorRoll=this.roll
    contactPatch(this,dt,point,force,brake,this.handTravel,grade)
    const turn=this.yawRate*dt
    const forward=this.speed+this.accel*dt,right=this.lat+this.lateral*dt
    this.speed=forward*Math.cos(turn)+right*Math.sin(turn)
    this.lat=right*Math.cos(turn)-forward*Math.sin(turn)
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
    this.x+=(this.speed*Math.sin(this.yaw)+this.lat*Math.cos(this.yaw))*dt
    this.z+=(-this.speed*Math.cos(this.yaw)+this.lat*Math.sin(this.yaw))*dt
    this.impact=Math.max(0,this.impact-dt*3)
    this.brake=reverse?0:Math.max(service,this.assistBrake)
    this.locate(dt,priorHeave,priorPitch,priorRoll)
    this.updateOpponents(dt,priorHeave,priorPitch,priorRoll)
    const line=path.track.length*this.lap
    if(this.progress>=line){
      const remaining=timeAfterLine(start,this.progress,line,dt)
      this.last=this.time-remaining;this.lastValid=this.valid;this.valid=true
      this.finished=settings.race&&this.lap===3
      this.time=this.finished?0:remaining
      if(this.finished)this.clock-=remaining
      else{this.lap++;powerLap(this.energy)}
      this.onLap?.(remaining,dt)
    }
  }
  updateOpponents(dt,priorHeave=this.heave,priorPitch=this.pitch,priorRoll=this.roll){
    if(!this.rivals.length)return
    const {car,path,traffic,clock,player}=this
    const mirrorStep=dt>0&&this.mirrorEdges?.traffic&&this.settings.damage!==false
    if(mirrorStep)priorMirrorPose(player,priorHeave,priorPitch,priorRoll)
    const length=path.track.length,finish=length*3
    const angle=this.yaw-this.road.yaw,sine=Math.sin(angle),cosine=Math.cos(angle)
    player.distance=this.progress;player.side=this.side;player.heading=angle
    player.scale=laneScale(this.road.curve,this.side)
    player.speed=this.speed*cosine-this.lat*sine;player.sideSpeed=this.lat*cosine+this.speed*sine
    player.extraWidth=(Math.abs(sine)*car.length+(Math.abs(cosine)-1)*car.width)/2
    this.draft=player.draft=wake(traffic,player,car,length,this.road.curve,dt)
    const grip=car.grip*(this.settings.wet?0.73:1),decel=grip*7.4
    for(const rival of this.rivals){
      const {speed,side,distance}=rival
      rival.previousDistance=distance
      const station=distance/path.step,base=Math.floor(station),index=wrap(base,path.count)
      const here=sampleRoad(path,index,station-base,rival.road)
      rival.scale=laneScale(here.curve,side)
      rival.draft=wake(traffic,rival,car,length,here.curve,dt)
      const width=here.width??path.track.width
      rival.room=laneRoom(path,index,width,car,speed)
      const slowDistance=this.slowZoneDistance?.(distance)??Infinity
      const neutralized=slowDistance===0||this.slowZoneDistance?.(distance,true)===0
      const blocked=neutralized&&traffic.some(other=>{
        if(other===rival||other.speed>2&&Math.abs(other.heading)<0.58)return false
        const gap=gapOnTrack(other.distance-distance,length)
        return gap>-car.length&&gap<car.length+12+speed*1.7&&Math.abs(side-other.side)<car.width+0.5+(other.extraWidth||0)
      })
      const keepLane=neutralized&&!blocked
      if(!keepLane&&clock>=rival.plan)chooseLane(rival,traffic,car,path,index,clock,this.settings.wet,this.setup.trackFront)
      const wear=this.settings.damage===false?0:rival.damage.total
      const aeroLoss=clamp(car.down*0.013)*rival.draft*clamp(Math.abs(here.curve)*144)
      const surface=opponentGrip(this,rival,index,dt)
      const curve=loadCurve(path,here,station,speed)
      const grade=slopeAt(path,station,side)
      const weight=normalGravity(path,here,station,speed,rival.scale,curve,side,grade)
      if(this.drsZones){
        const allowed=drsAllowed(this,rival,distance)
        const target=allowed&&!this.settings.wet&&speed>39&&!rival.braking&&!rival.finished?1:0
        rival.trim+=clamp(target-rival.trim,-dt*10,dt*5)
      }else if(this.setup.gt3){
        const straight=Math.abs(rival.steer)<0.017&&Math.abs(curve*speed/rival.scale)<0.086&&Math.abs(rival.lateral)<3.9
        const brake=rival.braking?clamp((rival.brakeForce??0)/(car.mass*decel)):0
        const enabled=straight&&!this.settings.wet&&!rival.finished&&rival.acceleration>0.15
        gt3Wing(rival,dt,brake,enabled,true)
      }else if(this.setup.active){
        const hold=rival.braking||rival.finished||rival.wheels.some(wheel=>wheel.slip>0.35)
        const brake=rival.braking?clamp((rival.brakeForce??0)/(car.mass*decel)):0
        speedWing(rival,dt,curve*speed/rival.scale,hold,brake)
      }
      aeroLoads(this,rival,0.612*speed*speed)
      const normal=weight+rival.downforce/car.mass
      const across=curve*speed*speed/rival.scale-9.81*here.bank
      const lateral=path.track.oval?across/Math.sqrt(1+here.bank**2):across
      const capacity=Math.max(1e-6,grip*normal*surface)
      rival.capacity=capacity
      const corner=clamp(Math.abs(lateral)/capacity)
      const draftPace=1+0.046*rival.draft*(1-corner)
      let desired=referenceSpeed(this,station)*(rival.finished?0.71:rival.pace)*(1-0.17*wear)*(1-aeroLoss)*draftPace*Math.sqrt(surface)
      desired*=1-rival.loose*(path.track.city||path.track.id==='FR2'?0.16:0.41)
      const freePace=desired
      desired=Math.min(desired,slowLimit(slowDistance*rival.scale,Math.min(4.8,decel*surface*rival.brakeEfficiency*0.66)))
      const outside=Math.abs(side)>width
      const rejoin=outside?Math.sign(side)*rival.room:0
      let yieldLane=false
      let left=-rival.room,right=rival.room
      for(const other of traffic){
        if(rival===other)continue
        const gap=gapOnTrack(other.distance-distance,length)*rival.scale,across=other.side-side
        const margin=car.width+0.23+(other.extraWidth||0)
        if(outside&&Math.abs(other.side)<=width&&gap<=car.length+1){
          const closing=other.speed-speed
          const arrival=gap>=-car.length-1?0:closing>0?(-gap-car.length-1)/closing:Infinity
          if(arrival<1.25&&Math.abs(other.side+other.sideSpeed*arrival-rejoin)<margin+0.48)yieldLane=true
        }
        if(Math.abs(gap)<car.length+1.4+Math.abs(speed-other.speed)*0.24){
          if(across>0)right=Math.min(right,other.side-margin)
          else left=Math.max(left,other.side+margin)
        }
        if(gap<=0)continue
        const queue=neutralized&&other.speed>2&&Math.abs(other.side)<width&&Math.abs(other.heading)<0.58
        if(queue&&gap<car.length+1.2+speed*0.67)desired=Math.min(desired,other.speed)
        if(!queue&&Math.abs(across)>=margin)continue
        const reactionGap=rival.reaction*(this.settings.wet?1.18:0.79)
        const space=Math.max(0,gap-car.length-0.67-speed*reactionGap)
        const safe=Math.sqrt(Math.max(0,other.speed)**2+2*decel*space*surface*rival.brakeEfficiency)
        desired=Math.min(desired,safe)
      }
      const lateralLimit=clock<rival.reaction?0:Math.min(3.67,0.12+speed*0.26)
      const goal=yieldLane?side:left<=right?clamp(outside?rejoin:keepLane?side:rival.target,left,right):side
      if(yieldLane)desired=Math.min(desired,8)
      if(outside||path.track.city&&Math.abs(side)>rival.room+0.15){
        const stopping=Math.max(1,0.67*decel*surface*rival.brakeEfficiency)
        desired=Math.min(desired,runoffSpeed(this,rival,station,yieldLane,stopping))
      }
      const steer=clamp((goal-side)*2.19,-lateralLimit,lateralLimit)
      const steeringRate=5.4*grip*surface*Math.sqrt(1-0.86*corner**2)
      const reserve=capacity*0.88
      const towardLeft=clamp(reserve+lateral,0,steeringRate)
      const towardRight=clamp(reserve-lateral,0,steeringRate)
      const laneAccel=clamp((steer-rival.sideSpeed)/Math.max(dt,1e-6),-towardLeft,towardRight)
      const previousHeading=Math.atan2(rival.sideSpeed,Math.max(12,speed))
      rival.sideSpeed+=laneAccel*dt
      const combined=clamp(Math.abs(lateral+laneAccel)/capacity)
      const reserveLong=Math.sqrt(Math.max(0.09,1-combined**2))
      const traction=capacity*reserveLong
      const drag=0.612*dragArea(this.setup,rival)*speed*speed*(1-0.28*rival.draft)
      rival.airDamageDrag=this.settings.damage===false?0:drag*dragPenalty(rival.damage)
      const rolling=rival.rolling*normal*Math.tanh(speed*2.1)
      const dragAndRolling=(drag+rival.airDamageDrag)/car.mass+rolling
      const resistance=dragAndRolling+grade*9.81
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
        if(this.setup.gearbox==='auto8'||this.setup.gearbox==='street'){
          const cornering=clamp(Math.abs(lateral)/2.5)
          const braking=clamp((speed-desired)/1.5)
          const retained=(rival.shiftDemand??0)*Math.exp(-dt/1.25)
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
      const braking=Math.min(decel*surface*rival.brakeEfficiency,traction)+resistance
      const lift=this.setup.rivalEngine&&desired===freePace&&desired<speed&&desired>0
      const targetChange=(desired-speed)*(lift?Math.min(1,dt/0.28):1)
      rival.nextSpeed=clock<rival.reaction?0:Math.max(0,speed+clamp(targetChange,-braking*dt,acceleration*dt))
      rival.normal=normal;rival.lateral=lateral+laneAccel;rival.laneAccel=laneAccel
      rival.acceleration=dt>0?(rival.nextSpeed-speed)/dt:0
      rival.travelSpeed=(speed+rival.nextSpeed)*0.5
      rival.brakeForce=car.mass*Math.max(0,-rival.acceleration-resistance)
      rival.tractionForce=rival.nextSpeed>0?car.mass*clamp(rival.acceleration+resistance,0,propulsion):0
      opponentLoads(this,rival,dt,reserveLong,rolling,grade)
      rival.nextHeading=Math.atan2(rival.sideSpeed,Math.max(12,rival.nextSpeed))
      rival.yawRate=rival.road.curve*rival.travelSpeed/rival.scale+(dt>0?(rival.nextHeading-previousHeading)/dt:0)
      const moved=side+rival.sideSpeed*dt
      rival.nextSide=moved
      if(Math.abs(moved)+this.wallReach>width)rivalWall(this,rival,moved,dt)
    }
    for(const rival of this.rivals){
      rival.side=rival.nextSide;rival.speed=rival.nextSpeed;rival.heading=rival.nextHeading
      rival.distance+=rival.speed*dt/rival.scale
      if(mirrorStep)priorMirrorPose(rival,rival.heave,rival.pitch,rival.roll)
      opponentWheels(this,rival,dt)
      if(rival.energy&&Math.floor(rival.previousDistance/length)<Math.floor(rival.distance/length))powerLap(rival.energy)
    }
    for(let pass=0;pass<this.rivals.length;pass++){
      let corrected=false
      for(let first=0;first<this.rivals.length;first++)for(let second=first+1;second<traffic.length;second++){
        if(vehicleContact(this,traffic[first],traffic[second],pass?0:dt))corrected=true
      }
      if(!corrected)break
    }
    for(const rival of this.rivals){
      const station=rival.distance/path.step,base=Math.floor(station)
      sampleRoad(path,wrap(base,path.count),station-base,rival.road)
      const inset=rival.side<0?rival.road.wallInsetLeft:rival.road.wallInsetRight
      rival.wallRoom=rival.road.width+5.48-inset-(Math.abs(Math.cos(rival.heading))*car.width+Math.abs(Math.sin(rival.heading))*car.length)/2
      if(!rival.finished&&rival.distance>=finish){
        rival.finished=true;rival.finishTime=clock-timeAfterLine(rival.previousDistance,rival.distance,finish,dt)
      }
    }
  }
}
