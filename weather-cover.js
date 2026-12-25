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
const screenRain=new WeakMap()
const rainSamples=new WeakMap()
const sprayIdentities=new WeakMap()
const windowShapes=new WeakMap()
const tyreWater=new WeakMap()
const mistLifetime=.47+.39
const defaultTyreRadius=.33
const defaultDrainage=1/(2*Math.PI*1.13*defaultTyreRadius)
const filmStride=10
const mistAxisBound=(1+Math.SQRT2)*.5
const mistStretchBound=.71*mistAxisBound
const widestMistLife=((Math.sqrt((.26*mistStretchBound)**2+3*1.37**2*mistStretchBound*(1+mistStretchBound))-.26*mistStretchBound)/(3*1.37*mistStretchBound))**2
const maxScreenInterval=18/120+1e-8
const kerbPeaks=new WeakMap()

export const rainfallWind={east:2.215,south:0.7}
const wallRayCount=128
const rainBandOffset=Math.sqrt((3*128**2-7)/20)/127
const rainEdgeReach=6
const rainFallBase=6.5,rainFallSpread=2.31,meanRainFall=rainFallBase+rainFallSpread*.5

function rainSlope(band){
  const fall=rainFallBase+rainFallSpread*band
  return {east:(rainfallWind.east+.63*(band-.5))/fall,south:rainfallWind.south/fall}
}

export const unpaved=wheel=>wheel.road==='runoff'?wheel.gravelShare||0:wheel.looseShare||(wheel.road==='grass'?1:0)
export const kerbContact=wheel=>wheel.curbShare||(wheel.road==='curb'?1:0)
export const paverContact=wheel=>wheel.paverShare||(wheel.road==='paver'?1:0)
export const abrasiveContact=wheel=>.42*(wheel.runoffShare||0)+.58*(wheel.redZoneShare||0)

export function gravelContact(path,road,station,side,wheel,sine,cosine){
  if((path.track.id==='US9'||path.track.id==='US5')&&wheel.gravelShare!=null)return wheel.gravelShare>0
  const across=side+wheel.arm*sine+wheel.offset*cosine
  if(path.track.id==='DE2'||path.track.id==='JP'){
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

function waterRadius(wheel){
  if(Number.isFinite(wheel?.rollingRadius)&&wheel.rollingRadius>0)return wheel.rollingRadius
  return Number.isFinite(wheel?.radius)&&wheel.radius>0?wheel.radius:defaultTyreRadius
}

function waterTread(wheel,wear){
  if(!wheel||wear===false)return 1
  const average=wheel.wear??0
  const difference=(wheel.innerWear??average)-(wheel.outerWear??average)
  const effective=average+.5*(wheel.shoulderBias??0)*difference
  return Number.isFinite(effective)?1-.68*clamp(effective):1
}

function filmOffset(wheel,radius){
  if(!Number.isFinite(wheel?.contactLength)||wheel.contactLength<=0)return 0
  return Math.min(wheel.contactLength,2*radius)/Math.sqrt(12)
}

function filmHeading(wheel){
  return Number.isFinite(wheel.steer)?wheel.steer:0
}

function trailHeading(trail,wheel){
  const {data,index,count}=trail
  if(count<2)return filmHeading(wheel)
  const start=(index+data.length/4-1)%(data.length/4)*4,end=index*4
  const along=data[end]-data[start],across=data[end+1]-data[start+1]
  if(!(along>0&&data[end+3]>data[start+3]))return filmHeading(wheel)
  const slip=Number.isFinite(wheel.slipAngle)?wheel.slipAngle:0
  return Math.atan2(across,along)-slip
}

function shoulderOffset(wheel){
  if(!(wheel.treadWidth>0&&Number.isFinite(wheel.treadWidth)))return 0
  return .84*wheel.treadWidth/Math.sqrt(12)
}

function shoulderWeight(wheel,wear){
  const hand=Math.sign(wheel.side||wheel.offset||0)
  if(!hand)return 0
  const bias=clamp(wheel.shoulderBias||0,-1,1)
  const inside=wear===false?1:1-.68*clamp(wheel.innerWear??wheel.wear??0)
  const outside=wear===false?1:1-.68*clamp(wheel.outerWear??wheel.wear??0)
  const inner=(1+bias)*inside,outer=(1-bias)*outside
  return hand*(outer-inner)/(outer+inner)||0
}

function rememberSpray(state,wheel,clock,speed,reset,radius,tread,wear,wheelHeading,rival){
  if(!wheel.front)return
  speed=Math.abs(speed)
  const trail=wheel.waterTrail
  if(trail&&state.spray&&state.spray.length!==trail.data.length/2){
    state.spray=state.film=state.throwProfile=state.carried=null
  }
  if(reset||trail!==state.trail){
    state.trail=trail
    state.spray?.fill(NaN)
    state.carried?.fill(0)
  }
  if(!trail?.count)return
  const {data,index}=trail
  if(data[index*4+3]!==clock||data[index*4]!==wheel.waterStation)return
  const samples=state.spray??=new Float64Array(data.length/2).fill(NaN)
  samples[index*2]=clock
  const spraying=wheel.load>0&&speed>15
  samples[index*2+1]=spraying?displacedWater(wheel,undefined,clock,speed):0
  const film=state.film??=new Float32Array(data.length/4*filmStride),base=filmStride*index
  film[base]=speed
  film[base+1]=1/(2*Math.PI*1.13*radius*tread)-defaultDrainage
  film[base+2]=filmOffset(wheel,radius)
  film[base+3]=shoulderOffset(wheel)
  film[base+4]=Number.isFinite(wheelHeading)?wheelHeading:trailHeading(trail,wheel)
  film[base+5]=shoulderWeight(wheel,wear)
  const along=wheel.waterStation-rival?.previousDistance
  const elapsed=rival?.speed>0?(rival.distance-rival.previousDistance)*(rival.scale||1)/rival.speed:0
  const across=data[index*4+1]-rival?.side+(rival?.sideSpeed||0)*elapsed
  const relative=Number.isFinite(along+across)&&Math.abs(along)<4&&Math.abs(across)<4&&elapsed>=0&&elapsed<=.18
  film[base+6]=relative?along:NaN
  film[base+7]=relative?across:NaN
  const launchFlow=rival?damagedFlow(rival,null,speed):0
  const facing=Math.cos(Math.atan2(rival?.sideSpeed||0,rival?.speed||speed)-(rival?.heading||0))
  const flow=launchFlow*Math.abs(facing),hand=facing<0?-1:1
  film[base+8]=rival?wakeSpread(rival,null,flow,-hand,facing<0):NaN
  film[base+9]=rival?wakeSpread(rival,null,flow,hand,facing<0):NaN
  const throwProfile=state.throwProfile??=new Float32Array(data.length/2)
  const rolling=wheel.hubSpeed??speed,rim=wheel.rimSpeed??rolling
  const slide=Math.abs(rolling)*Math.tan(wheel.slipAngle||0)
  const squeeze=clamp(1-Math.abs(rim)/Math.max(speed,1.9))
  const drift=.82*clamp((Math.abs(slide)-.8)/(5+.18*Math.abs(rolling)))
  const face=(1-drift)*(1-squeeze)*Math.sign(wheel.offset||0)-drift*Math.sign(slide)
  const pool=clamp((wheel.water-.84)/1.45)
  throwProfile[index*2]=face*.34*(wheel.treadWidth??.27)
  const sprayFlow=rival?wakeSpread(rival,null,flow,Math.sign(wheel.offset),true):0
  throwProfile[index*2+1]=face*(1.005+1.05*pool)*(1+.66*sprayFlow)
  if(state.retained>wheel.water||state.carried){
    const carried=state.carried??=new Float64Array(data.length/4)
    carried[index]=state.retained>wheel.water&&spraying?displacedWater(wheel,undefined,clock,speed,0):0
  }
}

export function waterFilm(route,progress,side=0,speed=0,wheel,wear=true,heading=0){
  if(!wheel)return surfaceFilm(route,progress,side,speed,defaultDrainage,0)
  const radius=waterRadius(wheel)
  return surfaceFilm(route,progress,side,speed,1/(2*Math.PI*1.13*radius*waterTread(wheel,wear)),filmOffset(wheel,radius),
    shoulderOffset(wheel),heading+filmHeading(wheel),shoulderWeight(wheel,wear))
}

function surfaceFilm(route,progress,side,speed,drainage,offset,width=0,heading=0,bias=0){
  if(!route||!Number.isFinite(progress+side+speed))return 1
  const track=route.track??route
  const span=coveredSection(track,progress)
  if(!span)return 1
  if(route.track)rainFrame(route,span)
  const pace=Math.abs(speed)
  if(!offset&&!width)return pointFilm(track,progress,side,pace,drainage)
  const cosine=Math.cos(heading),sine=Math.sin(heading)
  const along=offset*cosine,across=offset*sine
  if(!width)return stripFilm(track,progress,side,pace,drainage,along,across)
  const ahead=width*sine,lateral=width*cosine
  const left=stripFilm(track,progress+ahead,side-lateral,pace,drainage,along,across)
  const right=stripFilm(track,progress-ahead,side+lateral,pace,drainage,along,across)
  return left+(right-left)*(.5+.5*bias)
}

function stripFilm(track,progress,side,pace,drainage,along,across){
  if(!along&&!across)return pointFilm(track,progress,side,pace,drainage)
  const first=pointFilm(track,progress-along,side-across,pace,drainage)
  const second=pointFilm(track,progress+along,side+across,pace,drainage)
  return (first+second)*.5
}

function pointFilm(track,progress,side,pace,drainage){
  const distance=deckDistance(track,progress,side)
  const center=1-shelterAmount(track,distance)
  if(center===1)return 1
  const runoff=track.id==='MC'||!pace?0:Math.exp(-Math.max(0,.85-distance)*(drainage+2.4/pace))
  const blown=track.id==='MC'&&side<0?tunnelFilm(track,progress,side):0
  if(center===0)return runoff+blown
  const sky=1-rainShelter(track,progress,side)
  const radius=clamp(.34+.018*pace,.34,2.2)
  const forward=1-shelter(track,progress+radius,side)
  const rear=1-shelter(track,progress-radius,side)
  const edge=(forward+rear)*.5
  const film=clamp(center+center*(1-center)*(.75*(edge-center)+.25*(sky-center)))
  return film+(1-film)*(runoff+blown)
}

function tunnelFilm(track,progress,side){
  const span=coveredSection(track,progress),frame=deckFrames.get(span)?.deref()
  if(!frame?.walls)return 0
  const delta=wrap(progress-span[0]+track.length*.5,track.length)-track.length*.5
  const depth=span[1]*.5-Math.abs(delta)
  if(depth<=5)return 0
  const {x,y,z,rx,rz}=trackPosition(frame.path,progress,side,frame.point)
  const cross=rx*rainfallWind.east+rz*rainfallWind.south
  if(cross<=0)return 0
  const rays=wallRainBands(frame,x,y,z,frame.tunnelSpray)
  const open=rays?rays.open/wallRayCount:1
  return .25*smoothWeight((depth-5)/5)*smoothWeight(cross/3)*open
}

function tunnelOpenRain(rays,east,level,south,roof){
  let open=0,first=-1
  for(let index=0;index<wallRayCount;index++){
    if(!rays.blocked[index]){
      if(first<0)first=index
    }else if(first>=0){
      open+=openRainBands(roof,east,level,south,first,index)
      first=-1
    }
  }
  if(first>=0)open+=openRainBands(roof,east,level,south,first,wallRayCount)
  return clamp(open/wallRayCount)
}

function openRainBands(roof,east,level,south,first,end){
  const count=end-first
  if(count<=0)return 0
  const {local,point,rise,track}=roof
  const center=(first+end-1)/254
  let open=0
  const spread=count<=2?0:Math.sqrt((3*count*count-7)/20)/127
  const edgeWeight=count<=2?1:count*(count*count-1)/(24*(spread*127)**2)
  for(let index=0;index<Math.min(3,count);index++){
    const band=count<=2?(first+index)/127:center+(index-1)*spread,fall=rainFallBase+rainFallSpread*band
    const slopeX=(rainfallWind.east+.63*(band-.5))/fall,slopeZ=rainfallWind.south/fall
    const visible=1-shiftedCover(track,local,point,east,level,south,rise,slopeX,slopeZ)
    open+=visible*(index===1&&count>2?count-2*edgeWeight:edgeWeight)
  }
  return open
}

function sprayExposure(route,station,side,measurement=station,speed=0,wheel,wear,heading){
  const track=route.track??route
  const film=waterFilm(route,station,side,speed,wheel,wear,heading)
  if(film<=0)return 0
  return track.id==='MC'?film/(1-.9*shelter(track,measurement)):film
}

function recordedHeading(film,start,end,phase){
  const rotation=film[end+4]-film[start+4]
  return film[start+4]+phase*(rotation-2*Math.PI*Math.round(rotation/(2*Math.PI)))
}

function recordedFilm(route,state,station,side,first,last=first,phase=0){
  const {film}=state
  const start=first*filmStride,end=last*filmStride
  const speed=film[start]+phase*(film[end]-film[start])
  const drainage=defaultDrainage+film[start+1]+phase*(film[end+1]-film[start+1])
  const offset=film[start+2]+phase*(film[end+2]-film[start+2])
  const width=film[start+3]+phase*(film[end+3]-film[start+3])
  const heading=recordedHeading(film,start,end,phase)
  const bias=film[start+5]+phase*(film[end+5]-film[start+5])
  return surfaceFilm(route,station,side,speed,drainage,offset,width,heading,bias)
}

function trailSpray(route,state,data,slot,station=data[slot*4],side=data[slot*4+1],film){
  const recorded=state?.spray?.[slot*2]===data[slot*4+3]
  const amount=recorded?state.spray[slot*2+1]:data[slot*4+2]
  if(!amount)return 0
  const track=route.track??route
  const local=film??(recorded?recordedFilm(route,state,station,side,slot):waterFilm(route,station,side))
  const measured=recorded&&track.id==='MC'?1-.9*shelter(track,data[slot*4]):1
  const exposure=local/measured
  if(exposure===1)return amount
  const carried=recorded?state.carried?.[slot]??0:0
  return Math.sqrt(carried*carried+Math.max(0,amount*amount-carried*carried)*exposure)
}

function passingSpray(route,wheel,state,data,slot,first,last,offset,since,profile,wear,heading,phase){
  const base=slot*4
  profile.offset=profile.speed=profile.heading=0
  if(phase===1&&state?.spray?.[slot*2]===data[base+3]){
    profile.offset=state.throwProfile[slot*2];profile.speed=state.throwProfile[slot*2+1]
    profile.heading=state.film[slot*filmStride+4]
    return trailSpray(route,state,data,slot)
  }
  if(state?.spray){
    const recorded=priorSpray(wheel,last-offset-1,first,last,phase,since,route,profile)
    if(recorded!==undefined)return recorded
  }
  const before=base?base-4:data.length-4
  const coverage=data[before+2]+phase*(data[base+2]-data[before+2])
  if(!(coverage>0))return 0
  const station=data[before]+phase*(data[base]-data[before])
  const side=data[before+1]+phase*(data[base+1]-data[before+1])
  if(!Number.isFinite(wheel.water)||!Number.isFinite(wheel.hydro))return coverage*waterFilm(route,station,side)
  const contact=Math.sqrt(clamp(coverage/Math.max(.001,1-wheel.hydro)))
  const exposure=sprayExposure(route,station,side,wheel.waterStation,Math.abs(wheel.hubSpeed||0),wheel,wear,heading)
  return displacedWater(wheel,contact,null,undefined,exposure)
}

function priorSpray(wheel,lower,first,last,ratio,since,route,profile){
  const state=tyreWater.get(wheel),samples=state?.spray
  if(!samples||state.trail!==wheel.waterTrail)return undefined
  const {data}=state.trail,capacity=data.length/4
  const firstPoint=lower%capacity*4,secondPoint=(lower+1)%capacity*4
  const start=data[firstPoint+3],end=data[secondPoint+3]
  const dryStart=!data[firstPoint+2]&&samples[firstPoint/2]!==start
  const dryEnd=!data[secondPoint+2]&&samples[secondPoint/2]!==end
  if(dryStart&&dryEnd||dryStart&&ratio===0||dryEnd&&ratio===1)return 0
  const clock=start+ratio*(end-start)
  let before,after
  if(profile?.lower===lower){
    before=profile.before;after=profile.after
  }else{
    for(let slot=lower;slot>=first;slot--){
      const index=slot%capacity*2,time=data[index*2+3]
      if(time<since||start-time>.18)break
      if(samples[index]===time){before=index;break}
    }
    for(let slot=lower+1;slot<=last;slot++){
      const index=slot%capacity*2,time=data[index*2+3]
      if(time-end>.18)break
      if(samples[index]===time){after=index;break}
    }
    if(profile){profile.lower=lower;profile.before=before;profile.after=after}
  }
  if(before!==undefined&&clock-samples[before]>.18)before=undefined
  if(after!==undefined&&samples[after]-clock>.18)after=undefined
  const station=data[firstPoint]+ratio*(data[secondPoint]-data[firstPoint])
  const side=data[firstPoint+1]+ratio*(data[secondPoint+1]-data[firstPoint+1])
  if(before!==undefined&&after!==undefined){
    const elapsed=samples[after]-samples[before]
    if(elapsed>0&&elapsed<=.18){
      const phase=clamp((clock-samples[before])/elapsed)
      if(profile){
        const launch=state.throwProfile
        profile.offset=launch[before]+phase*(launch[after]-launch[before])
        profile.speed=launch[before+1]+phase*(launch[after+1]-launch[before+1])
        profile.heading=recordedHeading(state.film,before/2*filmStride,after/2*filmStride,phase)
      }
      const film=recordedFilm(route,state,station,side,before/2,after/2,phase)
      const firstWater=trailSpray(route,state,data,before/2,station,side,film)
      const lastWater=trailSpray(route,state,data,after/2,station,side,film)
      const contact=dryStart?ratio:dryEnd?1-ratio:1
      return Math.sqrt(contact*((1-phase)*firstWater**2+phase*lastWater**2))
    }
  }
  const nearest=before!==undefined&&samples[before]===start&&ratio<=.5?before:
    after!==undefined&&samples[after]===end&&ratio>=.5?after:undefined
  if(nearest!==undefined){
    if(profile){
      profile.offset=state.throwProfile[nearest];profile.speed=state.throwProfile[nearest+1]
      profile.heading=state.film[nearest/2*filmStride+4]
    }
    return trailSpray(route,state,data,nearest/2,station,side)
  }
}

function angularDrainage(initial,final,initialTread,finalTread){
  const start=1/initialTread,end=1/finalTread
  if(initial*final>=0)return (Math.abs(initial)*(2*start+end)+Math.abs(final)*(start+2*end))/6
  const first=Math.abs(initial),last=Math.abs(final),phase=first/(first+last)
  const middle=start+phase*(end-start)
  return (phase*first*(2*start+middle)+(1-phase)*last*(middle+2*end))/6
}

export function releaseWater(wheel,clock,speed,wear,connected,wheelHeading,rival){
  const depth=wheel.water
  let state=tyreWater.get(wheel)
  if(!state){state={retained:0,disc:0,revision:0};tyreWater.set(wheel,state)}
  state.revision++
  const elapsed=clock-state.clock
  const tread=waterTread(wheel,wear),radius=waterRadius(wheel)
  const capacity=.54*tread
  const rate=wheel.rotationRate??(wheel.rimSpeed??speed)/radius
  if(!connected||elapsed<0||elapsed>.18||!wheel.load||elapsed===0&&!currentWater(state,wheel,clock)){
    state.retained=0;state.disc=0
  }
  else if(elapsed>0){
    const initial=state.rate
    const measured=Number.isFinite(wheel.spin)&&Number.isFinite(state.spin)&&initial*rate>=0
    const meanRate=angularDrainage(initial,rate,1,1)
    const angle=measured?Math.abs(wheel.spin-state.spin):elapsed*meanRate
    const weighted=state.tread===tread||!meanRate?angle/tread:angle*angularDrainage(initial,rate,state.tread,tread)/meanRate
    const turns=angle/(2*Math.PI)
    state.retained=Math.min(capacity,state.retained*Math.exp(-weighted/(2*Math.PI*1.13)-elapsed*2.4))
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
  state.tread=tread
  state.contact=wheel.waterStation
  state.depth=wheel.water
  rememberSpray(state,wheel,clock,speed,elapsed<0||elapsed>mistLifetime||!connected&&!speed,radius,tread,wear,wheelHeading,rival)
  return Math.max(depth,state.retained)
}

export function retainedWater(wheel,clock){
  const state=tyreWater.get(wheel)
  return currentWater(state,wheel,clock)?Math.max(wheel.water,state.retained):wheel.water
}

export function displacedWater(wheel,contact=Math.sqrt(clamp(wheel.load/wheel.staticLoad,0,1.6)),clock,speed=Math.abs(wheel.hubSpeed??0),exposure=1){
  const residue=retainedWater(wheel,clock)-wheel.water
  const rolling=wheel.rimSpeed==null?1:clamp(Math.abs(wheel.rimSpeed)/Math.max(Math.abs(speed),1.9))
  const depth=wheel.water*exposure+residue*(1-unpaved(wheel))*rolling
  return contact*Math.sqrt(clamp(depth/2.5)*clamp((wheel.treadWidth??.27)/.27,.65,1.54))*(1+wheel.hydro)
}

export function damagedFlow(sim,rival,launchSpeed){
  const body=rival||sim,damage=body.damage,speed=Math.abs(launchSpeed??body.speed)
  if(sim.settings?.damage===false||!damage?.total||speed<=8)return 0
  const drag=body.airDamageDrag||0
  return clamp((speed-8)/16)*Math.sqrt(clamp(drag/(drag+244)))
}

export function wakeSpread(sim,rival,flow,side,reverse=false){
  if(!flow)return 0
  const {damage}=rival||sim
  return flow*(0.58*(reverse?damage.front:damage.rear)+0.32*(side>0?damage.right:damage.left)+0.1*(reverse?damage.rear:damage.front))
}

function mistFootprint(shape,horizontal,vertical,radius,life){
  const rate=Math.sqrt(horizontal**2+vertical**2),inverse=1/Math.max(.001,rate)
  const axisX=shape.axisX=horizontal*inverse,axisY=shape.axisY=vertical*inverse
  const elongation=shape.elongation=Math.min(.71,rate*.13)*(1-life),extra=radius*elongation
  const spread=shape.spread=radius+.64
  shape.stretch=extra/(spread+extra)
  const diagonal=extra*(Math.abs(axisX)+Math.abs(axisY))
  shape.width=spread+diagonal*Math.abs(axisX)
  shape.height=spread+diagonal*Math.abs(axisY)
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

function driftRate(entrance,exit,east,south,eastRate,southRate,age,life){
  const entry=(entrance.x-east)*entrance.z+(entrance.y-south)*entrance.w
  const leave=(east-exit.x)*exit.z+(south-exit.y)*exit.w
  const distance=Math.max(entry,leave)
  if(distance>=4)return 1.34*life
  if(distance<=-4)return 1.34*life*.16
  const speed=entry>leave?-eastRate*entrance.z-southRate*entrance.w:eastRate*exit.z+southRate*exit.w
  const phase=(distance+4)/8
  return .67*life*(2*windExposure(distance)+age*.63*phase*(1-phase)*speed)
}

function mistTurn(gapAt,start,end,first,last,bend,depth){
  const span=end-start
  if(!depth||Math.max(first,last)+bend*span*span<0)return 0
  const middle=(start+end)*.5,gap=gapAt(middle)
  if(gap>=0)return middle
  return mistTurn(gapAt,start,middle,first,gap,bend,depth-1)||mistTurn(gapAt,middle,end,gap,last,bend,depth-1)
}

function arcShift(part,curve){
  return part*(1-part)*curve*(2*part-1)
}

function arcSlope(part,curve){
  return (6*part*(1-part)-1)*curve
}

function mistOrientation(state,prior,pose){
  const axis=state.mistAxis??={}
  const {right,up,forward}=pose
  const side=prior.right,top=prior.up,along=prior.forward
  const east=right.y*side.z-right.z*side.y+up.y*top.z-up.z*top.y+forward.y*along.z-forward.z*along.y
  const height=right.z*side.x-right.x*side.z+up.z*top.x-up.x*top.z+forward.z*along.x-forward.x*along.z
  const depth=right.x*side.y-right.y*side.x+up.x*top.y-up.y*top.x+forward.x*along.y-forward.y*along.x
  const twice=Math.hypot(east,height,depth)
  if(twice<1e-10)return null
  axis.x=east/twice;axis.y=height/twice;axis.z=depth/twice
  const trace=projectScreen(right,side.x,side.y,side.z)+projectScreen(up,top.x,top.y,top.z)+projectScreen(forward,along.x,along.y,along.z)
  axis.angle=Math.atan2(twice,trace-1)
  return axis
}

function rotateMistAxis(out,source,axis,cosine,sine){
  const parallel=(1-cosine)*projectScreen(axis,source.x,source.y,source.z)
  out.x=source.x*cosine+axis.x*parallel+(axis.y*source.z-axis.z*source.y)*sine
  out.y=source.y*cosine+axis.y*parallel+(axis.z*source.x-axis.x*source.z)*sine
  out.z=source.z*cosine+axis.z*parallel+(axis.x*source.y-axis.y*source.x)*sine
}

function mistAxesAt(out,pose,axis,part){
  const cosine=Math.cos(axis.angle*part),sine=Math.sin(axis.angle*part)
  rotateMistAxis(out.right,pose.right,axis,cosine,sine)
  rotateMistAxis(out.up,pose.up,axis,cosine,sine)
  rotateMistAxis(out.forward,pose.forward,axis,cosine,sine)
  return out
}

function turningGap(east,height,south,{forward,right,up},normal,axis){
  if(axis===4)return normal.x*projectScreen(right,east,height,south)+normal.y*projectScreen(up,east,height,south)-normal.z*projectScreen(forward,east,height,south)
  return projectScreen(axis===3?up:axis===2?right:forward,east,height,south)
}

function mistSweepAxis(out,pose,normal,swept){
  const {forward,right,up}=pose
  if(swept!==4)return swept===3?up:swept===2?right:forward
  out.x=normal.x*right.x+normal.y*up.x-normal.z*forward.x
  out.y=normal.x*right.y+normal.y*up.y-normal.z*forward.y
  out.z=normal.x*right.z+normal.y*up.z-normal.z*forward.z
  return out
}

function pairedPanels(first,second){
  return {panels:[first,second],minimum:Math.min(first.minimum,second.minimum),maximum:Math.max(first.maximum,second.maximum),
    left:Math.min(first.left,second.left),right:Math.max(first.right,second.right),near:Math.min(first.near,second.near),far:Math.max(first.far,second.far)}
}

function groupPanels(panels){
  if(panels.length===1){
    const panel=panels[0],{x,z,rx,rz,grade}=panel.crossing
    if(panel.wall)return panel
    const horizontal=panel.halfDepth*Math.abs(rz)+panel.halfWidth*Math.abs(rx)
    const depth=panel.halfDepth*Math.abs(rx)+panel.halfWidth*Math.abs(rz)
    const east=x+rz*panel.shift,south=z-rx*panel.shift
    panel.left=east-horizontal;panel.right=east+horizontal
    panel.near=south-depth;panel.far=south+depth
    const topGrade=panel.topGrade??grade
    panel.maximum=panel.height+topGrade*panel.shift+panel.halfDepth*Math.abs(topGrade)+panel.thickness
    return panel
  }
  const middle=panels.length>>1
  return pairedPanels(groupPanels(panels.slice(0,middle)),groupPanels(panels.slice(middle)))
}

function outsidePanel(deck,east,height,south,targetX,targetY,targetZ,driftX,driftZ){
  return Math.max(height,targetY)<deck.minimum||Math.min(height,targetY)>deck.maximum||
    Math.max(east,targetX)+driftX<deck.left||Math.min(east,targetX)-driftX>deck.right||
    Math.max(south,targetZ)+driftZ<deck.near||Math.min(south,targetZ)-driftZ>deck.far
}

function outsideTunnel(deck,east,height,south,targetX,targetY,targetZ,driftX,driftZ){
  if(outsidePanel(deck,east,height,south,targetX,targetY,targetZ,driftX,driftZ))return true
  if(!deck.panels)return false
  return outsideTunnel(deck.panels[0],east,height,south,targetX,targetY,targetZ,driftX,driftZ)&&
    outsideTunnel(deck.panels[1],east,height,south,targetX,targetY,targetZ,driftX,driftZ)
}

function wallCrossing(panel,east,height,south,targetX,targetY,targetZ){
  const {x,z,rx,rz}=panel.crossing
  const along=(east-x)*rz-(south-z)*rx,rise=height-panel.height
  const dx=targetX-east,dz=targetZ-south,travel=dx*rz-dz*rx,lift=targetY-height
  const {cosine,sine}=panel
  let entry=0,exit=1
  for(let axis=0;axis<3;axis++){
    const start=axis===0?(east-x)*rx+(south-z)*rz:axis===1?along*cosine+rise*sine:rise*cosine-along*sine
    const rate=axis===0?dx*rx+dz*rz:axis===1?travel*cosine+lift*sine:lift*cosine-travel*sine
    const extent=axis===0?panel.halfWidth:axis===1?panel.halfDepth:panel.halfHeight
    if(Math.abs(rate)<1e-10){
      if(Math.abs(start)>extent)return false
      continue
    }
    const first=(-extent-start)/rate,last=(extent-start)/rate
    entry=Math.max(entry,Math.min(first,last));exit=Math.min(exit,Math.max(first,last))
    if(entry>exit)return false
  }
  return true
}

function slabCrossing(panel,east,height,south,targetX,targetY,targetZ){
  const {x,z,rx,rz,grade}=panel.crossing
  const lateral=(east-x)*rx+(south-z)*rz
  const along=(east-x)*rz-(south-z)*rx
  const dx=targetX-east,dz=targetZ-south
  const travel=dx*rz-dz*rx
  let entry=0,exit=1
  for(let axis=0;axis<2;axis++){
    const start=axis===0?lateral:along-panel.shift
    const speed=axis===0?dx*rx+dz*rz:travel
    const extent=axis===0?panel.halfWidth:panel.halfDepth
    if(Math.abs(speed)<1e-10){
      if(Math.abs(start)>extent)return false
      continue
    }
    const first=(-extent-start)/speed,last=(extent-start)/speed
    entry=Math.max(entry,Math.min(first,last));exit=Math.min(exit,Math.max(first,last))
    if(entry>exit)return false
  }
  for(let surface=0;surface<2;surface++){
    const slope=surface?panel.topGrade??grade:grade
    const gap=height-panel.height-slope*along
    const start=surface?panel.thickness-gap:gap
    const rate=(targetY-height-slope*travel)*(surface?-1:1)
    if(Math.abs(rate)<1e-10){if(start<0)return false}
    else if(rate>0)entry=Math.max(entry,-start/rate)
    else exit=Math.min(exit,-start/rate)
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
  if(deck.wall)return wallCrossing(deck,east,height,south,targetX,targetY,targetZ)
  return slabCrossing(deck,east,height,south,targetX,targetY,targetZ)
}

function sprayBlocked(deck,entrance,exit,origin,speed,index,travel,duration){
  return mistBlocked(deck,entrance,exit,origin.getX(index),origin.getY(index),origin.getZ(index),
    speed.getX(index),speed.getY(index),speed.getZ(index),travel,duration)
}

function mistBlocked(deck,entrance,exit,east,height,south,rateX,rateY,rateZ,travel,duration){
  const targetX=east+rateX*travel,targetY=height+rateY*travel,targetZ=south+rateZ*travel
  const age=2*travel/(1+Math.sqrt(1-1.64*travel/duration))
  const wind=age*age/duration*.67
  const outside=deck.tunnel?outsideTunnel:outsidePanel
  if(outside(deck,east,height,south,targetX,targetY,targetZ,wind*Math.abs(rainfallWind.east),wind*Math.abs(rainfallWind.south)))return false
  const driftRange=wind*Math.hypot(rainfallWind.east,rainfallWind.south)
  if(driftRange<.001)return panelScreened(deck,east,height,south,targetX,targetY,targetZ)
  const reach=entrance?Math.max(Math.abs((targetX-east)*entrance.z+(targetZ-south)*entrance.w),Math.abs((targetX-east)*exit.z+(targetZ-south)*exit.w)):0
  const span=entrance?Math.hypot(exit.x-entrance.x,exit.y-entrance.y):0
  const steps=Math.min(48,Math.ceil(2+9*Math.sqrt(driftRange)+reach/clamp(span*.25,.5,3)))
  let previousX=east,previousY=height,previousZ=south
  for(let step=1;step<=steps;step++){
    const elapsed=age*step/steps
    const distance=elapsed*(1-.41*elapsed/duration)
    const horizontal=east+rateX*distance,depth=south+rateZ*distance
    const windFactor=entrance?windExposure(portalDistance(entrance,exit,horizontal,depth)):1
    const drift=elapsed*elapsed/duration*.67*windFactor
    const nextX=horizontal+rainfallWind.east*drift,nextY=height+rateY*distance,nextZ=depth+rainfallWind.south*drift
    if(panelScreened(deck,previousX,previousY,previousZ,nextX,nextY,nextZ))return true
    previousX=nextX;previousY=nextY;previousZ=nextZ
  }
  return false
}

function washFallback(left,right){
  return {left,right,leftLow:left,rightLow:right,leftHigh:left,rightHigh:right}
}

const noWash=Object.freeze(washFallback(0,0))

function clearWash(wash){
  wash.left=wash.right=wash.leftLow=wash.rightLow=wash.leftHigh=wash.rightHigh=0
  return wash
}

function sprayIdentity(source){
  if(!source||typeof source!=='object')return source
  let identity=sprayIdentities.get(source)
  if(!identity){identity={};sprayIdentities.set(source,identity)}
  return identity
}

function activeCloud(sim){
  let cloud=waterClouds.get(sim)
  if(!sim.settings?.wet||!sim.rivals?.length){
    if(!sim.settings?.wet)screenRain.delete(sim)
    if(cloud)clearWash(cloud.wash)
    if(cloud!==null)waterClouds.set(sim,null)
    return null
  }
  if(!cloud){
    const since=cloud===null||sim.started===false?sim.clock:undefined
    cloud={sources:[],wash:washFallback(0,0),since}
    waterClouds.set(sim,cloud)
  }else if(cloud.visor&&!sameVisor(cloud.visor,sim)){
    clearMistHistory(cloud)
    cloud.visor=cloud.estimate=null
    cloud.sampled=false
    clearWash(cloud.wash)
  }
  if(cloud.windEast!==rainfallWind.east||cloud.windSouth!==rainfallWind.south){
    cloud.windEast=rainfallWind.east;cloud.windSouth=rainfallWind.south
    cloud.sampleKey=cloud.estimate=null
    cloud.sampled=false
  }
  return cloud
}

function sameLocation(cloud,sim){
  return cloud.x===sim.x&&cloud.y===sim.y&&cloud.z===sim.z&&cloud.yaw===sim.yaw&&cloud.progress===sim.progress&&cloud.side===sim.side
}

function samePose(cloud,sim){
  return sameLocation(cloud,sim)&&
    cloud.grade===sim.road?.grade&&cloud.bank===sim.road?.bank&&cloud.rx===sim.road?.rx&&cloud.rz===sim.road?.rz&&
    cloud.pitch===sim.pitch&&cloud.roll===sim.roll&&cloud.heave===sim.heave
}

function cornerRate(wheel){
  const rate=wheel?.bumpVelocity-wheel?.velocity
  return Number.isFinite(rate)?rate:0
}

function sameSuspension(state,sim){
  const wheels=sim.wheels
  return state.frontLeft===cornerRate(wheels?.[0])&&state.frontRight===cornerRate(wheels?.[1])&&
    state.rearLeft===cornerRate(wheels?.[2])&&state.rearRight===cornerRate(wheels?.[3])
}

function recordPose(cloud,sim){
  cloud.x=sim.x;cloud.y=sim.y;cloud.z=sim.z;cloud.yaw=sim.yaw
  cloud.progress=sim.progress;cloud.side=sim.side
  cloud.grade=sim.road?.grade;cloud.bank=sim.road?.bank;cloud.rx=sim.road?.rx;cloud.rz=sim.road?.rz
  cloud.pitch=sim.pitch;cloud.roll=sim.roll;cloud.heave=sim.heave
  cloud.frontLeft=cornerRate(sim.wheels?.[0]);cloud.frontRight=cornerRate(sim.wheels?.[1])
  cloud.rearLeft=cornerRate(sim.wheels?.[2]);cloud.rearRight=cornerRate(sim.wheels?.[3])
}

function stationDelta(current,previous,length){
  const delta=current-previous
  if(!(length>0)||Math.abs(delta)<=length*.5)return delta
  if(current<0||previous<0||current>length||previous>length)return delta
  return delta>0?delta-length:delta+length
}

function sprayInterrupted(cloud,sim){
  if(cloud.clock===undefined)return false
  const elapsed=sim.clock-cloud.clock
  if(cloud.reset!==sim.resetSerial||cloud.path!==sprayIdentity(sim.path)||cloud.car!==sprayIdentity(sim.car)||elapsed<0||sim.started===false)return true
  if(!elapsed)return !sameLocation(cloud,sim)
  const range=Math.max(Math.hypot(cloud.speed,cloud.lat||0),Math.hypot(sim.speed,sim.lat||0))*elapsed*1.7+.69
  return (sim.x-cloud.x)**2+(sim.z-cloud.z)**2>range*range||Math.abs(stationDelta(sim.progress,cloud.progress,sim.path?.track?.length))>range*1.5||
    Math.abs(sim.y-cloud.y)>range*.4+.5
}

function alignSources(cloud,rivals){
  const {sources}=cloud
  const count=Math.min(sources.length,rivals.length)
  for(let index=0;index<count;index++){
    const body=sprayIdentity(rivals[index])
    if(sources[index].body===body)continue
    const prior=new Map()
    for(let other=index;other<sources.length;other++)prior.set(sources[other].body,sources[other])
    for(let other=index;other<rivals.length;other++)sources[other]=prior.get(sprayIdentity(rivals[other]))??{wheels:[]}
    return
  }
}

function refreshWakeInputs(cloud,sim){
  let changed=!cloud.estimate||cloud.damage!==sim.settings.damage||cloud.wear!==sim.settings.wear
  cloud.damage=sim.settings.damage;cloud.wear=sim.settings.wear
  for(let index=0;index<sim.rivals.length;index++){
    const rival=sim.rivals[index],source=cloud.sources[index],damage=rival.damage
    const state=source.motion??={}
    if(changed||state.speed!==rival.speed||state.lateral!==rival.sideSpeed||state.turn!==rival.yawRate||
      state.heading!==rival.heading||state.acceleration!==rival.acceleration||state.nextSpeed!==rival.nextSpeed||
      state.drag!==rival.airDamageDrag||state.reaction!==rival.reaction||state.total!==damage?.total||
      state.front!==damage?.front||state.rear!==damage?.rear||state.left!==damage?.left||state.right!==damage?.right){
      changed=true
      state.speed=rival.speed;state.lateral=rival.sideSpeed;state.turn=rival.yawRate
      state.heading=rival.heading;state.acceleration=rival.acceleration;state.nextSpeed=rival.nextSpeed
      state.drag=rival.airDamageDrag;state.reaction=rival.reaction
      state.total=damage?.total;state.front=damage?.front;state.rear=damage?.rear
      state.left=damage?.left;state.right=damage?.right
    }
    const wheels=rival.wheels
    if(!wheels?.length)continue
    const water=state.water??=[]
    for(let slot=0;slot<wheels.length;slot++){
      const wheel=wheels[slot],trail=wheel.waterTrail,revision=tyreWater.get(wheel)?.revision
      const snapshot=water[slot]??={}
      if(changed||snapshot.water!==wheel.water||snapshot.hydro!==wheel.hydro||snapshot.load!==wheel.load||
        snapshot.trail!==trail||snapshot.index!==trail?.index||snapshot.count!==trail?.count||snapshot.revision!==revision||
        snapshot.steer!==wheel.steer||snapshot.treadWidth!==wheel.treadWidth||snapshot.offset!==wheel.offset||
        snapshot.length!==wheel.contactLength||snapshot.station!==wheel.waterStation||snapshot.loose!==unpaved(wheel)){
        changed=true
        snapshot.water=wheel.water;snapshot.hydro=wheel.hydro;snapshot.load=wheel.load
        snapshot.trail=trail;snapshot.index=trail?.index;snapshot.count=trail?.count;snapshot.revision=revision
        snapshot.steer=wheel.steer;snapshot.treadWidth=wheel.treadWidth;snapshot.offset=wheel.offset
        snapshot.length=wheel.contactLength;snapshot.station=wheel.waterStation;snapshot.loose=unpaved(wheel)
      }
    }
    water.length=wheels.length
  }
  return changed
}

function captureSources(cloud,sim){
  const restarted=sprayInterrupted(cloud,sim)
  const elapsed=sim.clock-cloud.clock
  cloud.estimate=null
  cloud.sampled=false
  cloud.sampleKey=null
  if(cloud.screenPose)cloud.screenPose.screen=null
  if(restarted){
    cloud.since=sim.clock;cloud.glass=cloud.visor=null
    cloud.mistStart=null
    cloud.section=cloud.deck=cloud.frame=null
    cloud.coverProgress=undefined
    if(cloud.screenPose)cloud.screenPose.deck=null
    cloud.upperDeck=false
    clearMistHistory(cloud)
    if(cloud.entrance)sprayDecks.delete(cloud.entrance)
  }
  cloud.clock=sim.clock
  cloud.reset=sim.resetSerial
  cloud.car=sprayIdentity(sim.car)
  cloud.path=sprayIdentity(sim.path)
  cloud.started=sim.started
  recordPose(cloud,sim)
  cloud.speed=sim.speed;cloud.lat=sim.lat;cloud.turn=sim.yawRate
  alignSources(cloud,sim.rivals)
  cloud.sources.length=sim.rivals.length
  for(let index=0;index<sim.rivals.length;index++){
    const rival=sim.rivals[index]
    const source=cloud.sources[index]??={wheels:[]}
    const wheels=rival.wheels
    const pace=Math.abs(rival.speed/(rival.scale||1)),sideRate=Math.abs(rival.sideSpeed||0)
    const body=sprayIdentity(rival)
    const changed=source.body!==body||source.reset!==rival.resetSerial||source.wheels.length!==(wheels?.length??0)
    const margin=elapsed>0?.69:0
    if(restarted||Number.isFinite(elapsed)&&(changed||
      Math.abs(stationDelta(rival.distance,source.distance,sim.path?.track?.length))>Math.max(pace,source.pace)*elapsed*1.7+margin||
      Math.abs(rival.side-source.side)>Math.max(sideRate,source.sideRate)*elapsed*1.7+margin))source.since=sim.clock
    source.body=body
    source.reset=rival.resetSerial
    source.pace=pace;source.sideRate=sideRate
    source.distance=rival.distance;source.side=rival.side
    source.wheels.length=wheels?.length??0
    for(let slot=0;slot<source.wheels.length;slot++){
      const wheel=sprayIdentity(wheels[slot])
      if(source.wheels[slot]&&source.wheels[slot]!==wheel)source.since=sim.clock
      source.wheels[slot]=wheel
    }
  }
}

function currentSources(cloud,sim,ignoreMotion=false){
  if(cloud.clock!==sim.clock||cloud.reset!==sim.resetSerial||cloud.started!==sim.started||cloud.car!==sprayIdentity(sim.car)||cloud.path!==sprayIdentity(sim.path))return false
  if(ignoreMotion?!sameLocation(cloud,sim):!samePose(cloud,sim)||!sameSuspension(cloud,sim)||cloud.speed!==sim.speed||cloud.lat!==sim.lat||cloud.turn!==sim.yawRate)return false
  if(ignoreMotion)return true
  if(cloud.sources.length!==sim.rivals.length)return false
  alignSources(cloud,sim.rivals)
  for(let index=0;index<cloud.sources.length;index++){
    const source=cloud.sources[index],rival=sim.rivals[index]
    if(source.body!==sprayIdentity(rival)||source.reset!==rival.resetSerial||source.wheels.length!==(rival.wheels?.length??0))return false
    if(source.distance!==rival.distance||source.side!==rival.side)return false
    for(let slot=0;slot<source.wheels.length;slot++)if(source.wheels[slot]!==sprayIdentity(rival.wheels[slot]))return false
  }
  return true
}

function estimatedScreen(car){
  let screen=windowShapes.get(car)
  if(screen)return screen
  const points=[],reach=car.base*.28,width=car.width*.31
  const tilt=1/Math.hypot(.47,1),normal={x:0,y:.47*tilt,z:-tilt}
  for(const level of [.61,.5,.83])for(const side of [-1,1]){
    const depth=-reach+.47*(level-.61)*car.height
    const center={x:side*(level>.7?car.width*.26:width),y:level*car.height,z:depth}
    points.push({center,normal})
  }
  screen={points,left:-width,right:width,low:car.height*.5,high:car.height*.83,near:-points[4].center.z,far:-points[2].center.z,estimated:true}
  windowShapes.set(car,screen)
  return screen
}

function sameVisor(visor,sim){
  return visor.car===sprayIdentity(sim.car)&&visor.lift===(sim.seat?.lift??0)&&visor.reach===(sim.seat?.reach??0)&&
    visor.tilt===(sim.seat?.tilt??0)&&visor.eye===(sim.eyeOffset??0)
}

function contactScreen(cloud,sim){
  if(cloud.glass)return cloud.glass
  const {car}=sim
  if(car.type!=='F')return estimatedScreen(car)
  if(cloud.visor&&sameVisor(cloud.visor,sim))return cloud.visor
  const lift=sim.seat?.lift??0,reach=sim.seat?.reach??0,tilt=sim.seat?.tilt??0,eye=sim.eyeOffset??0
  const mount=Math.atan2(.22-car.height*.801,32-.24),angle=mount+tilt*Math.PI/180
  const cosine=Math.cos(angle),sine=Math.sin(angle)
  const height=car.height*.801+(lift*Math.cos(mount)-reach*Math.sin(mount))/100
  const depth=-.24+(reach*Math.cos(mount)+lift*Math.sin(mount))/100
  function visorPoint(east,up){
    const lateral=east/.971,vertical=up/.971
    const radius=.187/Math.sqrt(1+.88*lateral*lateral+.34*vertical*vertical)
    const center={x:eye+lateral*radius,y:height+(vertical*cosine+sine)*radius,z:depth+(vertical*sine-cosine)*radius}
    const scale=1/Math.hypot(.88*lateral,.34*vertical,1)
    const normal={x:.88*lateral*scale,y:(.34*vertical*cosine+sine)*scale,z:(.34*vertical*sine-cosine)*scale}
    return {center,normal}
  }
  const points=[]
  let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity,near=Infinity,far=-Infinity
  for(const level of [.61,.5,.83])for(const side of [-1,1]){
    const point=visorPoint(side*car.width*(level>.7?.26:.31)-eye,clamp((level-.801)*car.height,-.243,.693))
    const {center}=point
    points.push(point)
    left=Math.min(left,center.x);right=Math.max(right,center.x)
    low=Math.min(low,center.y);high=Math.max(high,center.y)
    near=Math.min(near,-center.z);far=Math.max(far,-center.z)
  }
  return cloud.visor={car:cloud.car,lift,reach,tilt,eye,points,left,right,low,high,near,far,visor:true,visorPoint}
}

function screenPose(sim,cloud,screen,east,west){
  const pose=cloud.screenPose??={points:new Float64Array(18)}
  if(pose.screen===screen&&pose.deck===cloud.deck)return pose
  if(positionScreen(sim,pose,screen,east,west)||pose.deck!==cloud.deck){
    cloud.screenRevision=(cloud.screenRevision??0)+1
    if(cloud.deck?.tunnel)screenBounds(pose)
  }
  pose.horizontal=null
  pose.screen=screen;pose.deck=cloud.deck
  return pose
}

function screenBounds(pose){
  const {points}=pose
  let left=points[0],right=left,near=points[1],far=near,low=points[2],high=low
  for(let base=3;base<points.length;base+=3){
    left=Math.min(left,points[base]);right=Math.max(right,points[base])
    near=Math.min(near,points[base+1]);far=Math.max(far,points[base+1])
    low=Math.min(low,points[base+2]);high=Math.max(high,points[base+2])
  }
  pose.left=left;pose.rightEdge=right;pose.near=near;pose.far=far;pose.low=low;pose.high=high
}

function horizontalScreen(sim,cloud,screen,east,west){
  const pose=screenPose(sim,cloud,screen,east,west)
  if(pose.horizontal)return pose.horizontal
  const {right,up,forward,points}=pose
  const horizontal=pose.horizontalStorage??={across:new Float64Array(6),facing:new Float64Array(6)}
  const lateral=right.x*west+right.z*east,rise=up.x*west+up.z*east,along=forward.x*west+forward.z*east
  let left=Infinity,outer=-Infinity
  for(let slot=0;slot<6;slot++){
    const base=slot*3,deltaX=points[base]-sim.x,deltaZ=points[base+1]-sim.z
    const {normal}=screen.points[slot]
    const side=horizontal.across[slot]=deltaX*west+deltaZ*east
    horizontal.facing[slot]=normal.x*lateral+normal.y*rise-normal.z*along
    left=Math.min(left,side);outer=Math.max(outer,side)
  }
  horizontal.left=left;horizontal.right=outer
  return pose.horizontal=horizontal
}

function screenAxis(axis,side,up,forward,east,west,roadCos,roadSin,bankCos,bankSin){
  const right=side*bankCos-up*bankSin,vertical=side*bankSin+up*bankCos
  const along=forward*roadCos-vertical*roadSin
  axis.x=along*east+right*west
  axis.z=right*east-along*west
  axis.y=vertical*roadCos+forward*roadSin
  return axis
}

function projectScreen(axis,east,rise,south){
  return axis.x*east+axis.y*rise+axis.z*south
}

function screenKinematics(sim,pose){
  const {pitchSin,pitchCos,rollSin,rollCos}=pose
  const speed=sim.speed||0,slide=sim.lat||0,turn=sim.yawRate||0
  const motion=pose.motion??={}
  motion.across=slide*rollCos-speed*pitchSin*rollSin
  motion.up=-slide*rollSin-speed*pitchSin*rollCos
  motion.forward=speed*pitchCos
  motion.turnX=-turn*rollSin*pitchCos
  motion.turnY=-turn*rollCos*pitchCos
  motion.turnZ=turn*pitchSin
  if(sim.wheels?.length===4&&!pose.screen?.visor){
    const frontLeft=cornerRate(sim.wheels[0]),frontRight=cornerRate(sim.wheels[1])
    const rearLeft=cornerRate(sim.wheels[2]),rearRight=cornerRate(sim.wheels[3])
    const width=sim.setup?.trackFront+sim.setup?.trackRear
    const pitchRate=sim.car.base>0?(frontLeft+frontRight-rearLeft-rearRight)/(2*sim.car.base):0
    const heaveRate=(frontLeft+frontRight+rearLeft+rearRight)*.25
    motion.across+=heaveRate*rollSin*pitchCos
    motion.up+=heaveRate*rollCos*pitchCos
    motion.forward+=heaveRate*pitchSin
    motion.turnX+=pitchRate*rollCos
    motion.turnY-=pitchRate*rollSin
    if(width>0)motion.turnZ+=(frontRight-frontLeft+rearRight-rearLeft)/width
  }
  return motion
}

function surfaceRate(motion,center,across,up,forward){
  return across*(motion.across+motion.turnY*center.z-motion.turnZ*center.y)+
    up*(motion.up+motion.turnZ*center.x-motion.turnX*center.z)+
    forward*(motion.forward+motion.turnY*center.x-motion.turnX*center.y)
}

function mistImpact(incoming,growth){
  return incoming<0 ? .31*growth/(growth-incoming):.31+.94*clamp(incoming/59)
}

function positionScreen(sim,pose,screen,east,west){
  const {road}=sim,{points}=pose
  const oriented=Number.isFinite(road?.rz)&&Number.isFinite(road?.rx)
  const cosine=oriented?east*road.rz+west*road.rx:1,sine=oriented?east*road.rx-west*road.rz:0
  const incline=road?.grade??0,bank=road?.bank??0
  const grade=incline/Math.sqrt(Math.max(1e-8,1-incline*incline))
  const slope=grade*cosine-bank*sine,crossSlope=-grade*sine-bank*cosine
  const roadCos=1/Math.hypot(1,slope),roadSin=slope*roadCos
  const bankCos=1/Math.hypot(1,crossSlope*roadCos),bankSin=crossSlope*roadCos*bankCos
  const pitch=screen.visor?0:sim.pitch||0,roll=screen.visor?0:sim.roll||0
  const pitchSin=pose.pitchSin=Math.sin(pitch),pitchCos=pose.pitchCos=Math.cos(pitch)
  const rollSin=pose.rollSin=Math.sin(roll),rollCos=pose.rollCos=Math.cos(roll)
  const right=screenAxis(pose.right??={},rollCos,rollSin*pitchCos,-rollSin*pitchSin,east,west,roadCos,roadSin,bankCos,bankSin)
  const up=screenAxis(pose.up??={},-rollSin,rollCos*pitchCos,-rollCos*pitchSin,east,west,roadCos,roadSin,bankCos,bankSin)
  const forward=screenAxis(pose.forward??={},0,pitchSin,pitchCos,east,west,roadCos,roadSin,bankCos,bankSin)
  const heave=screen.visor?0:sim.heave||0
  const originX=pose.originX=sim.x-heave*(bankSin*west+bankCos*roadSin*east)
  const originZ=pose.originZ=sim.z-heave*(bankSin*east-bankCos*roadSin*west)
  const originY=pose.originY=sim.y+.008+heave*bankCos*roadCos
  let changed=false
  for(let slot=0;slot<screen.points.length&&slot<points.length/3;slot++){
    const {center}=screen.points[slot],base=slot*3
    const horizontal=originX+center.x*right.x+center.y*up.x-center.z*forward.x
    const depth=originZ+center.x*right.z+center.y*up.z-center.z*forward.z
    const rise=originY+center.x*right.y+center.y*up.y-center.z*forward.y
    if(points[base]!==horizontal||points[base+1]!==depth||points[base+2]!==rise)changed=true
    points[base]=horizontal;points[base+1]=depth;points[base+2]=rise
  }
  return changed
}

function screenSpeed(sim){
  return Math.hypot(sim.speed,sim.lat||0)
}

function screenInterval(prior,sim,time,points){
  if(!prior)return 0
  const elapsed=sim.clock-prior.clock
  if(!(elapsed>0&&elapsed<=maxScreenInterval))return 0
  const turn=Math.max(Math.abs(sim.yawRate||0),Math.abs(prior.turn))*elapsed
  if(Math.cos(sim.yaw-prior.yaw)<Math.cos(Math.min(.25,.078+turn)))return 0
  const drift=time-prior.time-elapsed
  if(Math.abs(drift)>.0001&&Math.abs(drift+512)>.0001)return 0
  const east=sim.x-prior.x,south=sim.z-prior.z,rise=sim.y-prior.y
  if(Math.hypot(east,south)>Math.max(screenSpeed(sim),prior.speed)*elapsed+1.5)return 0
  if(prior.pending){
    prior.points??=new Float64Array(18)
    positionScreen(prior,prior,prior.screen,Math.sin(prior.yaw),Math.cos(prior.yaw))
    prior.pending=false
  }
  for(let base=0;base<18;base+=3){
    const lateral=points[base]-prior.points[base]-east
    const longitudinal=points[base+1]-prior.points[base+1]-south
    const vertical=points[base+2]-prior.points[base+2]-rise
    if(lateral*lateral+longitudinal*longitudinal+vertical*vertical>.25)return 0
  }
  return elapsed
}

function clearMistHistory(cloud){
  cloud.lastMist=cloud.previousMist=cloud.sampleKey=null
  if(cloud.screenPose)cloud.screenPose.screen=null
  cloud.shadows=null
}

function rememberMist(cloud,sim,screen,timing,time,points){
  if(cloud.lastMist?.clock!==sim.clock){
    const spare=cloud.previousMist
    cloud.previousMist=cloud.lastMist
    cloud.lastMist=spare
  }
  const last=cloud.lastMist??={}
  last.screen=screen;last.timing=sprayIdentity(timing);last.time=time;last.clock=sim.clock
  last.x=sim.x;last.y=sim.y;last.z=sim.z;last.yaw=sim.yaw;last.speed=screenSpeed(sim);last.turn=sim.yawRate||0
  last.pending=!points
  if(points){
    last.points??=new Float64Array(18)
    last.points.set(points)
    last.originX=cloud.screenPose.originX;last.originY=cloud.screenPose.originY;last.originZ=cloud.screenPose.originZ
    Object.assign(last.right??={},cloud.screenPose.right)
    Object.assign(last.up??={},cloud.screenPose.up)
    Object.assign(last.forward??={},cloud.screenPose.forward)
  }else{
    last.pitch=sim.pitch;last.roll=sim.roll;last.heave=sim.heave
    const road=last.road??={}
    road.rx=cloud.rx;road.rz=cloud.rz;road.grade=cloud.grade;road.bank=cloud.bank
  }
}

function rainState(sim){
  let state=screenRain.get(sim)
  const car=sprayIdentity(sim.car),path=sprayIdentity(sim.path)
  if(!state||state.car!==car||state.path!==path||state.reset!==sim.resetSerial||sim.clock<state.clock||sim.started===false&&state.started===true){
    state={car,path,reset:sim.resetSerial}
    screenRain.set(sim,state)
  }
  return state
}

function repeatSample(cloud,geometry,volume,time,screen,entrance,exit){
  const {origin,speed,timing}=geometry.attributes,count=geometry.instanceCount
  if(count&&!(Number.isFinite(origin.version)&&Number.isFinite(speed.version)&&Number.isFinite(timing.version))){
    cloud.sampleKey=null
    return false
  }
  const valid=!!cloud.sampleKey
  const key=cloud.sampleStorage??={}
  cloud.sampleKey=key
  const source=sprayIdentity(geometry),water=sprayIdentity(volume),surface=sprayIdentity(screen)
  const positions=sprayIdentity(origin),velocities=sprayIdentity(speed),lifetimes=sprayIdentity(timing)
  const deck=sprayIdentity(sprayDecks.get(entrance))
  const repeated=valid&&key.clock===cloud.clock&&key.time===time&&key.source===source&&key.water===water&&key.surface===surface&&
    key.positions===positions&&key.velocities===velocities&&key.lifetimes===lifetimes&&
    key.count===count&&key.origin===origin?.version&&key.speed===speed?.version&&key.timing===timing.version&&
    key.windEast===rainfallWind.east&&key.windSouth===rainfallWind.south&&key.deck===deck&&
    key.entryX===entrance?.x&&key.entryZ===entrance?.y&&key.entryEast===entrance?.z&&key.entrySouth===entrance?.w&&
    key.exitX===exit?.x&&key.exitZ===exit?.y&&key.exitEast===exit?.z&&key.exitSouth===exit?.w
  if(repeated)return true
  key.clock=cloud.clock;key.time=time;key.source=source;key.water=water;key.surface=surface;key.count=count
  key.positions=positions;key.velocities=velocities;key.lifetimes=lifetimes
  key.origin=origin?.version;key.speed=speed?.version;key.timing=timing.version
  key.windEast=rainfallWind.east;key.windSouth=rainfallWind.south;key.deck=deck
  key.entryX=entrance?.x;key.entryZ=entrance?.y;key.entryEast=entrance?.z;key.entrySouth=entrance?.w
  key.exitX=exit?.x;key.exitZ=exit?.y;key.exitEast=exit?.z;key.exitSouth=exit?.w
  return false
}

export function sampleSpray(sim,geometry,volume,time,entrance,exit,screen){
  const glass=screen?.points?.length>=6?screen:null
  if(glass||screenRain.has(sim))rainState(sim).glass=glass
  const cloud=activeCloud(sim)
  if(!cloud)return
  if(!currentSources(cloud,sim))captureSources(cloud,sim)
  cloud.estimate=null
  cloud.sampled=true
  const wash=cloud.wash
  cloud.glass=glass
  if(sim.started===false||!geometry.attributes?.timing){
    clearWash(wash)
    clearMistHistory(cloud)
    return
  }
  const {origin,speed,timing}=geometry.attributes
  screen=contactScreen(cloud,sim)
  const lastMist=cloud.lastMist
  if(lastMist&&(lastMist.screen!==screen||lastMist.timing!==sprayIdentity(timing)||lastMist.clock===sim.clock&&lastMist.time!==time)){
    clearMistHistory(cloud)
  }
  if(repeatSample(cloud,geometry,volume,time,screen,entrance,exit))return
  const sinceReset=sim.clock-cloud.since
  if(sinceReset===0)cloud.mistStart??=time
  if(!geometry.instanceCount){
    rememberMist(cloud,sim,screen,timing,time)
    clearWash(wash)
    return
  }
  if(sim.path?.track?.id==='JP')fallbackDeck(cloud,sim)
  const densityAt=screen.density??=new Float64Array(6)
  densityAt.fill(0)
  const east=Math.sin(sim.yaw),west=Math.cos(sim.yaw)
  const pose=screenPose(sim,cloud,screen,east,west)
  const {points,forward,right,up,originX,originY,originZ}=pose
  const hasPortal=entrance.z*entrance.z+entrance.w*entrance.w>=.5
  const deck=hasPortal?sprayDecks.get(entrance):cloud.upperDeck?cloud.deck:null
  const prior=cloud.lastMist?.clock===sim.clock?cloud.previousMist:cloud.lastMist
  const elapsed=screenInterval(prior,sim,time,points)
  const movement=elapsed?null:screenKinematics(sim,pose)
  const rotation=elapsed?sim.yaw-prior.yaw:0
  const angle=rotation?Math.atan2(Math.sin(rotation),Math.cos(rotation)):0
  const orientation=elapsed?mistOrientation(cloud,prior,pose):null
  const sweep=orientation?.angle||0
  const axes=sweep?(cloud.mistAxes??={right:{},up:{},forward:{}}):null
  const plane=sweep?(cloud.mistPlane??={}):null
  const rotated=sweep?(cloud.rotatedPlane??={}):null
  const yawSpan=sweep?2*Math.sin(sweep*.5):0
  const verticalSpan=sweep?yawSpan*Math.sqrt(Math.max(0,1-projectScreen(orientation,up.x,up.y,up.z)**2)):0
  const curveScale=angle*angle/12
  const turn=angle*.5*(1+curveScale*.25)
  const bows=turn||sweep?(cloud.screenBows??=new Float64Array(48)):null
  const centerX=bows?prior.originX-originX:0,centerZ=bows?prior.originZ-originZ:0,centerY=bows?prior.originY-originY:0
  const sweepScale=sweep*sweep/12,sweepTurn=.5*sweep*(1+sweepScale*.25)
  let advance=0,reverseReach=0,slideReach=0,riseReach=0,planeSlope=0
  const motions=cloud.screenMotion??=new Float64Array(6)
  const slides=cloud.screenSlide??=new Float64Array(6)
  const rises=cloud.screenRise??=new Float64Array(6)
  const normalRates=cloud.screenRates??=new Float64Array(6)
  const present=cloud.present??=new Float64Array(6)
  const supplement=cloud.supplement??=new Float64Array(6)
  const footprint=cloud.footprint??={}
  for(let slot=0;slot<6;slot++){
    const {center,normal}=screen.points[slot]
    if(!elapsed){
      normalRates[slot]=surfaceRate(movement,center,normal.x,normal.y,-normal.z)
      continue
    }
    const base=slot*3
    if(normal.x||normal.y)planeSlope=Math.max(planeSlope,(Math.abs(normal.x)+Math.abs(normal.y))/Math.max(1e-8,Math.abs(normal.z)))
    const shiftX=prior.points[base]-points[base],shiftZ=prior.points[base+1]-points[base+1],shiftY=prior.points[base+2]-points[base+2]
    motions[slot]=projectScreen(forward,shiftX,shiftY,shiftZ)
    slides[slot]=projectScreen(right,shiftX,shiftY,shiftZ)
    const rise=rises[slot]=projectScreen(up,shiftX,shiftY,shiftZ)
    normalRates[slot]=(motions[slot]*normal.z-slides[slot]*normal.x-rise*normal.y)/elapsed
    let reach=-motions[slot],reverse=motions[slot],slide=Math.abs(slides[slot]),lift=Math.abs(rise)
    if(bows){
      const deltaX=shiftX-centerX,deltaY=shiftY-centerY,deltaZ=shiftZ-centerZ
      if(sweep){
        const east=points[base]-originX,high=points[base+2]-originY,south=points[base+1]-originZ
        const rateX=high*orientation.z-south*orientation.y
        const rateY=south*orientation.x-east*orientation.z
        const rateZ=east*orientation.y-high*orientation.x
        normalRates[slot]=turningGap(rateX,rateY,rateZ,pose,normal,4)*sweep/elapsed
      }else normalRates[slot]=0
      const bendX=-centerZ*turn+(sweep?(deltaY*orientation.z-deltaZ*orientation.y)*sweepTurn:0)
      const bendZ=centerX*turn+(sweep?(deltaX*orientation.y-deltaY*orientation.x)*sweepTurn:0)
      const bendY=sweep?(deltaZ*orientation.x-deltaX*orientation.z)*sweepTurn:0
      const along=bows[slot]=projectScreen(forward,bendX,bendY,bendZ)
      const lateral=bows[slot+6]=projectScreen(right,bendX,bendY,bendZ)
      const upward=bows[slot+12]=projectScreen(up,bendX,bendY,bendZ)
      bows[slot+18]=lateral*normal.x+upward*normal.y-along*normal.z
      const curveX=curveScale*centerX+sweepScale*deltaX
      const curveZ=curveScale*centerZ+sweepScale*deltaZ
      const curveY=sweepScale*deltaY
      const ahead=bows[slot+24]=projectScreen(forward,curveX,curveY,curveZ)
      const sideways=bows[slot+30]=projectScreen(right,curveX,curveY,curveZ)
      const slope=bows[slot+36]=projectScreen(up,curveX,curveY,curveZ)
      bows[slot+42]=sideways*normal.x+slope*normal.y-ahead*normal.z
      reach+=Math.max(0,-along)+Math.abs(ahead)
      reverse+=Math.max(0,along)+Math.abs(ahead)
      slide+=Math.abs(lateral)+Math.abs(sideways);lift+=Math.abs(upward)+Math.abs(slope)
    }
    advance=Math.max(advance,reach)
    reverseReach=Math.max(reverseReach,reverse)
    slideReach=Math.max(slideReach,slide)
    riseReach=Math.max(riseReach,lift)
  }
  const windForward=projectScreen(forward,rainfallWind.east,0,rainfallWind.south)
  const windAcross=projectScreen(right,rainfallWind.east,0,rainfallWind.south)
  const windUp=projectScreen(up,rainfallWind.east,0,rainfallWind.south)
  let firstBirth=-Infinity
  if(sinceReset<mistLifetime){
    firstBirth=cloud.mistStart??=Math.fround(time-sinceReset)
    if(firstBirth>time+256)firstBirth-=512
  }
  for(let index=0;index<geometry.instanceCount;index++){
    if(!(volume[index]>0)||origin.getW&&!(origin.getW(index)>.5))continue
    const birth=timing.getX(index),age=time-birth,duration=timing.getY(index)
    if(!(age>0&&age<duration&&birth>=firstBirth))continue
    const life=age/duration
    const travel=age*(1-0.41*life)
    const speedX=speed.getX(index),speedY=speed.getY(index),speedZ=speed.getZ(index)
    const originParticleX=origin.getX(index),originParticleY=origin.getY(index),originParticleZ=origin.getZ(index)
    const eastward=originParticleX+speedX*travel
    const southward=originParticleZ+speedZ*travel
    const portalGap=hasPortal?portalDistance(entrance,exit,eastward,southward):Infinity
    const exposure=hasPortal?windExposure(portalGap):1
    const wind=age*life*.67*exposure
    const deltaX=eastward-originX+rainfallWind.east*wind
    const deltaZ=southward-originZ+rainfallWind.south*wind
    const lift=originParticleY+speedY*travel-originY
    const ahead=projectScreen(forward,deltaX,lift,deltaZ)
    const behind=ahead<screen.near-1.8,beyond=ahead>screen.far+4.8
    const current=!behind&&!beyond
    const history=elapsed?Math.min(1,age/elapsed):0
    if(!current&&!history)continue
    const longitudinal=history?projectScreen(forward,speedX,speedY,speedZ):0
    const driftSpan=hasPortal?age*life*.67:1.34*life*elapsed*history
    let margin=0
    if(!current){
      const travelSpan=history*elapsed
      const possible=beyond?reverseReach*history+Math.max(0,longitudinal)*travelSpan:advance*history+Math.max(0,-longitudinal)*travelSpan
      margin=(beyond?ahead-screen.far-4.8:screen.near-1.8-ahead)-possible-Math.abs(windForward)*driftSpan
      if(!sweep&&margin>0)continue
    }
    const size=Math.abs(timing.getZ(index))
    const currentRadius=size*(.26+1.37*Math.sqrt(life))
    const limit=.64+currentRadius*(1+mistStretchBound*(1-life))
    let sweptLimit=limit
    if(history&&life>widestMistLife){
      const peak=Math.max(widestMistLife,life-elapsed*history/duration)
      sweptLimit=.64+size*(.26+1.37*Math.sqrt(peak))*(1+mistStretchBound*(1-peak))
    }
    const rotationReach=sweep?yawSpan*Math.sqrt(4.8*4.8+2*sweptLimit*sweptLimit)*history:0
    if(margin>rotationReach)continue
    let maxBack=ahead<screen.far-.81?history:0
    let curvature=0,retreat=0,planeBack=0
    if(maxBack){
      const interval=elapsed*maxBack
      const drift=windForward<0?-windForward*wind:hasPortal?windForward*age*life*.67:0
      const closest=ahead+advance*maxBack+Math.max(0,-longitudinal)*interval+drift+rotationReach
      if(closest<screen.near-1.8)continue
      if(planeSlope&&closest+planeSlope*sweptLimit>=screen.near)planeBack=history
      if(closest<screen.near)maxBack=0
      curvature=(.67*windForward*exposure-.41*longitudinal)*elapsed*elapsed/duration
      retreat=-(longitudinal*(1-.82*life)+windForward*exposure*1.34*life)*elapsed
    }
    const across=projectScreen(right,deltaX,lift,deltaZ)
    const rise=projectScreen(up,deltaX,lift,deltaZ)
    const velocity=history?projectScreen(right,speedX,speedY,speedZ):0
    const climb=history?projectScreen(up,speedX,speedY,speedZ):0
    let currentBlocked=!current,sideReach=0,sideRetreat=0,sideCurve=0,sideLimit=0
    let verticalReach=0,verticalRetreat=0,verticalCurve=0,verticalLimit=0
    if(current||history){
      sideLimit=currentRadius+.64
      if(history){
        const lever=sweep?Math.hypot(4.8,sweptLimit)*history:0
        const reach=(slideReach+Math.abs(velocity)*elapsed)*history+Math.abs(windAcross)*driftSpan+yawSpan*lever
        const height=(riseReach+Math.abs(climb)*elapsed)*history+Math.abs(windUp)*driftSpan+verticalSpan*lever
        const lateralPass=reach>sideLimit*.45&&across<=screen.right+reach&&across>=screen.left-reach&&
          rise<screen.high+sweptLimit+height&&rise>screen.low-sweptLimit-height
        const verticalPass=height>sideLimit*.45&&rise<=screen.high+height&&rise>=screen.low-height&&
          across<screen.right+sweptLimit+reach&&across>screen.left-sweptLimit-reach
        if(lateralPass||verticalPass){
          const drag=1-.82*life
          const windRate=hasPortal?driftRate(entrance,exit,eastward,southward,speedX*drag,speedZ*drag,age,life):1.34*life
          const lateral=velocity*drag+windAcross*windRate
          const vertical=climb*drag+windUp*windRate
          mistFootprint(footprint,lateral,vertical,currentRadius,life)
          sideLimit=footprint.width
          sideReach=lateralPass?reach:0
          sideRetreat=-(velocity*(1-.82*life)+windAcross*exposure*1.34*life)*elapsed
          sideCurve=(.67*windAcross*exposure-.41*velocity)*elapsed*elapsed/duration
          verticalLimit=footprint.height
          verticalReach=verticalPass?height:0
          verticalRetreat=-(climb*drag+windUp*exposure*1.34*life)*elapsed
          verticalCurve=(.67*windUp*exposure-.41*climb)*elapsed*elapsed/duration
        }
      }
      currentBlocked=!current||across>screen.right+limit||across<screen.left-limit||rise>=limit+screen.high||rise<=screen.low-limit||
        !!deck&&sprayBlocked(deck,hasPortal?entrance:null,exit,origin,speed,index,travel,duration)
      if(currentBlocked&&!maxBack&&!planeBack&&!sideReach&&!verticalReach)continue
    }
    let previousReach=Infinity,previousSwept,blocked=false,contactBack=0
    let contactPose=pose
    let contactX,contactY,contactZ,contactDensity,contactSpread,contactStretch,contactGrowth,acrossLimit,riseLimit
    let contactHorizontal,contactVertical,contactForward,contactAxisX,contactAxisY
    const lateralStart=maxBack?12:6,verticalStart=lateralStart+(sideReach?6:0)
    const normalStart=verticalStart+(verticalReach?6:0),passes=normalStart+(planeBack?6:0)
    const remaining=duration-age
    const lifeWeight=passes===6||remaining>=elapsed?1:smoothWeight(remaining/elapsed)
    const nearPortal=passes>6&&hasPortal&&Math.abs(portalGap)<4+elapsed*history*(Math.abs(speedX)+Math.abs(speedZ))
    const entryRate=nearPortal?-speedX*entrance.z-speedZ*entrance.w:0
    const exitRate=nearPortal?speedX*exit.z+speedZ*exit.w:0
    const portalRate=Math.max(Math.abs(entryRate),Math.abs(exitRate))
    const variableWind=portalRate>0&&Math.abs(portalGap)<4+elapsed*history*portalRate
    const entryGap=variableWind?(entrance.x-eastward)*entrance.z+(entrance.y-southward)*entrance.w:0
    const exitGap=variableWind?(eastward-exit.x)*exit.z+(southward-exit.y)*exit.w:0
    let initialX,initialY,initialZ,linearX,linearY,linearZ,quadX,quadY,quadZ
    const steady=bows&&passes>6&&!variableWind
    if(steady){
      const drag=-(1-.82*life)*elapsed,windRate=-1.34*life*elapsed*exposure
      const scale=elapsed*elapsed/duration
      linearX=speedX*drag+rainfallWind.east*windRate-centerX+centerZ*turn
      linearY=speedY*drag-centerY
      linearZ=speedZ*drag+rainfallWind.south*windRate-centerZ-centerX*turn
      quadX=(.67*rainfallWind.east*exposure-.41*speedX)*scale-centerZ*turn
      quadY=-.41*speedY*scale
      quadZ=(.67*rainfallWind.south*exposure-.41*speedZ)*scale+centerX*turn
    }
    for(let pass=0;pass<passes;pass++){
      const slot=pass<6?pass:pass%6
      const {center,normal}=screen.points[slot]
      let distance=ahead+center.z
      const sideOffset=across-center.x
      const normalSweep=pass>=normalStart,crossSweep=pass>=lateralStart&&!normalSweep,verticalSweep=pass>=verticalStart&&!normalSweep
      const crossOffset=verticalSweep?rise-center.y:sideOffset
      const crossLimit=verticalSweep?verticalLimit:sideLimit
      const swept=pass<6?0:normalSweep?4:verticalSweep?3:crossSweep?2:1
      const normalDistance=normalSweep?normal.x*sideOffset+normal.y*(rise-center.y)-normal.z*distance:0
      if(!swept){
        if(passes>6)present[slot]=0
        if(passes>12)supplement[slot]=0
        if(currentBlocked||distance< -1.8||distance>4.8)continue
      }else if(normalSweep){
        if(distance>=-.81||normalDistance>=-.45*(currentRadius+.64)||normal.x===0&&normal.y===0)continue
      }else if(crossSweep){
        if(Math.abs(crossOffset)<=crossLimit*.45||Math.abs(crossOffset)>(verticalSweep?verticalReach:sideReach))continue
      }else if(distance>=-.81)continue
      const motion=normalSweep?-normalRates[slot]*elapsed:verticalSweep?rises[slot]:crossSweep?slides[slot]:motions[slot]
      const component=slot+(swept-1)*6
      const bow=swept&&bows?bows[component]:0
      const shiftAlong=swept&&bows?bows[component+24]:0
      const reachAt=normalSweep?slot:verticalSweep?center.y:crossSweep?center.x:center.z
      if(previousSwept!==swept||swept&&previousReach!==reachAt){
        previousSwept=swept
        contactBack=0
        if(swept){
          previousReach=reachAt
          const direction=crossSweep?-Math.sign(crossOffset):1
          const separation=normalSweep?normalDistance:crossSweep?-Math.abs(crossOffset):distance
          const extent=normalSweep?planeBack:crossSweep?history:maxBack
          const windAxis=normalSweep?normal.x*windAcross+normal.y*windUp-normal.z*windForward:verticalSweep?windUp:crossSweep?windAcross:windForward
          const portalWind=variableWind&&(sweep||windAxis)
          if(!portalWind&&!bows){
            let linear,curve
            if(normalSweep){
              const normalSpeed=normal.x*velocity+normal.y*climb-normal.z*longitudinal
              linear=-(normalSpeed*(1-.82*life)+windAxis*exposure*1.34*life)*elapsed-motion
              curve=(.67*windAxis*exposure-.41*normalSpeed)*elapsed*elapsed/duration
            }else{
              linear=((verticalSweep?verticalRetreat:crossSweep?sideRetreat:retreat)-motion)*direction
              curve=(verticalSweep?verticalCurve:crossSweep?sideCurve:curvature)*direction
            }
            const peak=curve<0&&linear>0?Math.min(extent,-.5*linear/curve):extent
            blocked=separation+(linear+curve*peak)*peak<0
            if(blocked)continue
            const root=Math.sqrt(Math.max(0,linear*linear-4*curve*separation))
            contactBack=linear>=0?-2*separation/(linear+root):(root-linear)/(2*curve)
          }else{
            const axisSpeed=normalSweep?normal.x*velocity+normal.y*climb-normal.z*longitudinal:verticalSweep?climb:crossSweep?velocity:longitudinal
            const sweepAxis=sweep?mistSweepAxis(plane,pose,normal,swept):null
            const planeOffset=normalSweep?normal.x*center.x+normal.y*center.y+normal.z*center.z:crossSweep?reachAt:-reachAt
            const gapAt=fraction=>{
              let horizontal,depth,height
              if(steady){
                const correction=arcShift(fraction,curveScale)
                horizontal=deltaX+fraction*(linearX+quadX*fraction)-centerX*correction
                depth=deltaZ+fraction*(linearZ+quadZ*fraction)-centerZ*correction
                height=lift+fraction*(linearY+quadY*fraction)
              }else{
                const moment=age-elapsed*fraction,run=moment*(1-.41*moment/duration)
                const delta=run-travel
                const local=portalWind?windExposure(Math.max(entryGap+entryRate*delta,exitGap+exitRate*delta)):exposure
                const drift=moment*moment/duration*.67*local-wind
                if(!bows)return separation+direction*(axisSpeed*delta+windAxis*drift-motion*fraction)
                const along=fraction+arcShift(fraction,curveScale),across=fraction*(1-fraction)*turn
                horizontal=deltaX+speedX*delta+rainfallWind.east*drift-centerX*along+centerZ*across
                depth=deltaZ+speedZ*delta+rainfallWind.south*drift-centerZ*along-centerX*across
                height=lift+speedY*delta-centerY*fraction
              }
              if(!sweep)return direction*(turningGap(horizontal,height,depth,pose,normal,swept)-planeOffset)
              rotateMistAxis(rotated,sweepAxis,orientation,Math.cos(sweep*fraction),Math.sin(sweep*fraction))
              return direction*(projectScreen(rotated,horizontal,height,depth)-planeOffset)
            }
            let low=0,high=extent,lowGap=separation,highGap
            if(bows&&extent===1){
              if(initialX===undefined){
                const moment=age-elapsed,run=moment*(1-.41*moment/duration)
                const horizontal=originParticleX+speedX*run,depth=originParticleZ+speedZ*run
                const delta=run-travel
                const local=variableWind?windExposure(Math.max(entryGap+entryRate*delta,exitGap+exitRate*delta)):exposure
                const trailWind=moment*moment/duration*.67*local
                initialX=horizontal+rainfallWind.east*trailWind
                initialZ=depth+rainfallWind.south*trailWind
                initialY=originParticleY+speedY*run
              }
              const base=slot*3
              highGap=direction*turningGap(initialX-prior.points[base],initialY-prior.points[base+2],initialZ-prior.points[base+1],prior,normal,swept)
            }else highGap=gapAt(extent)
            const returning=highGap<0
            if(returning){
              const shift=portalWind?age*portalRate:0
              const variation=shift*(.1575*(4+.82*life)+.07875*shift)
              const bend=elapsed*elapsed/(8*duration)*(.82*direction*axisSpeed-1.34*Math.min(direction*windAxis,.16*direction*windAxis)+.67*Math.abs(windAxis)*variation)
              let bound=bend-.25*direction*bow+.75*Math.abs(shiftAlong)
              if(sweep){
                const span=Math.abs(speedX)+Math.abs(speedZ)+Math.abs(speedY)+2*(Math.abs(rainfallWind.east)+Math.abs(rainfallWind.south))
                const reach=Math.abs(sideOffset)+Math.abs(rise-center.y)+Math.abs(distance)
                bound+=sweep*(elapsed*span+Math.abs(motions[slot])+Math.abs(slides[slot])+Math.abs(rises[slot]))*.5+sweep*sweep*reach*.25
              }
              high=mistTurn(gapAt,0,extent,separation,highGap,bound,9)
              blocked=!high
              if(blocked)continue
              highGap=gapAt(high)
            }
            const iterations=returning?13:9
            const refine=sweep&&!returning&&!portalWind&&sweep<.05
            for(let pass=0;pass<iterations&&highGap>0;pass++){
              const projected=refine&&pass<3
              const fraction=projected?low-lowGap*(high-low)/(highGap-lowGap):(low+high)*.5
              const gap=gapAt(fraction)
              if(projected&&Math.abs(gap)<1e-10){high=fraction;highGap=0;break}
              if(gap>=0){high=fraction;highGap=gap}
              else{low=fraction;lowGap=gap}
            }
            contactBack=low-lowGap*(high-low)/(highGap-lowGap)
          }
        }
        const at=swept?Math.max(0,age-elapsed*contactBack):age
        const contactLife=swept?at/duration:life,travelAt=swept?at*(1-.41*contactLife):travel
        blocked=swept&&deck&&sprayBlocked(deck,hasPortal?entrance:null,exit,origin,speed,index,travelAt,duration)
        if(blocked)continue
        const horizontal=swept?originParticleX+speedX*travelAt:eastward
        const depth=swept?originParticleZ+speedZ*travelAt:southward
        const drag=1-.82*contactLife
        const eastRate=speedX*drag,southRate=speedZ*drag
        const drift=hasPortal?driftRate(entrance,exit,horizontal,depth,eastRate,southRate,at,contactLife):1.34*contactLife
        const rateX=eastRate+rainfallWind.east*drift,rateZ=southRate+rainfallWind.south*drift,rateY=speedY*drag
        contactPose=sweep&&swept?mistAxesAt(axes,pose,orientation,contactBack):pose
        contactHorizontal=projectScreen(contactPose.right,rateX,rateY,rateZ)
        contactVertical=projectScreen(contactPose.up,rateX,rateY,rateZ)
        contactForward=projectScreen(contactPose.forward,rateX,rateY,rateZ)
        const radius=swept?size*(.26+1.37*Math.sqrt(contactLife)):currentRadius
        mistFootprint(footprint,contactHorizontal,contactVertical,radius,contactLife)
        contactAxisX=footprint.axisX;contactAxisY=footprint.axisY
        contactSpread=footprint.spread;contactStretch=footprint.stretch
        contactGrowth=.685*size/Math.sqrt(Math.max(1e-8,at*duration))
        acrossLimit=footprint.width;riseLimit=footprint.height
        contactDensity=volume[index]*clamp(contactLife/.11)*(1-contactLife)**2/Math.sqrt(1+footprint.elongation)
        if(swept||deck){
          const driftAt=swept?at*contactLife*.67*(hasPortal?windExposure(portalDistance(entrance,exit,horizontal,depth)):1):wind
          contactX=horizontal+rainfallWind.east*driftAt;contactZ=depth+rainfallWind.south*driftAt
          contactY=originParticleY+speedY*travelAt
        }
      }
      if(blocked)continue
      const back=contactBack
      let offset=sideOffset,elevation=rise-center.y
      if(deck||swept){
        const base=slot*3
        let targetX=points[base],targetZ=points[base+1],target=points[base+2]
        if(swept&&bows){
          const along=back+arcShift(back,curveScale),across=turn*back*(1-back)
          const {right,up,forward}=contactPose
          targetX=originX+centerX*along-centerZ*across+center.x*right.x+center.y*up.x-center.z*forward.x
          targetZ=originZ+centerZ*along+centerX*across+center.x*right.z+center.y*up.z-center.z*forward.z
          target=originY+centerY*back+center.x*right.y+center.y*up.y-center.z*forward.y
        }else if(swept){
          targetX+=(prior.points[base]-targetX)*back
          targetZ+=(prior.points[base+1]-targetZ)*back
          target+=(prior.points[base+2]-target)*back
        }
        if(swept){
          const east=contactX-targetX,south=contactZ-targetZ
          distance=crossSweep||normalSweep?projectScreen(contactPose.forward,east,contactY-target,south):0
          offset=projectScreen(contactPose.right,east,contactY-target,south)
          elevation=projectScreen(contactPose.up,east,contactY-target,south)
        }
        if(Math.abs(offset)>=acrossLimit||Math.abs(elevation)>=riseLimit)continue
        if(deck&&panelScreened(deck,contactX,contactY,contactZ,targetX,target,targetZ))continue
      }else if(Math.abs(offset)>=acrossLimit||Math.abs(elevation)>=riseLimit)continue
      const arrival=clamp(1-(distance/(distance<0?1.8:4.8))**2)
      if(!arrival)continue
      let normalRate=normalRates[slot]
      if(bows){
        const slope=1+arcSlope(back,curveScale),bend=(1-2*back)*turn
        const east=-centerX*slope+centerZ*bend,south=-centerZ*slope-centerX*bend
        normalRate=turningGap(east,-centerY,south,contactPose,normal,4)/elapsed+normalRates[slot]
      }
      const incoming=normalRate+contactForward*normal.z-contactVertical*normal.y-contactHorizontal*normal.x
      const facing=offset*normal.x+elevation*normal.y-distance*normal.z
      const projected=contactAxisX*normal.x+contactAxisY*normal.y
      const reach=contactSpread*Math.sqrt(1+projected*projected*(1/(1-contactStretch)**2-1))
      const overlap=clamp(1+Math.min(0,facing)/reach)
      if(!overlap)continue
      const impact=mistImpact(incoming,contactGrowth)
      const pressure=contactDensity*arrival*overlap*impact*mistOverlap(offset,elevation,contactSpread,contactAxisX,contactAxisY,contactStretch)
      if(!swept){
        if(passes>6)present[slot]=pressure
        densityAt[slot]+=pressure
      }else{
        const depthRatio=-(ahead+center.z)/1.8
        const portion=normalSweep?Math.min(depthRatio,-normalDistance/(currentRadius+.64)):crossSweep?Math.abs(crossOffset)/crossLimit:depthRatio
        const weight=smoothWeight((portion-.45)/.55)
        const extra=weight*lifeWeight*Math.max(0,pressure*clamp(1-back)-present[slot])
        if(passes===12)densityAt[slot]+=extra
        else if(extra>supplement[slot]){
          densityAt[slot]+=extra-supplement[slot]
          supplement[slot]=extra
        }
      }
    }
  }
  rememberMist(cloud,sim,screen,timing,time,points)
  wash.left=-Math.expm1(-densityAt[0]);wash.right=-Math.expm1(-densityAt[1])
  wash.leftLow=-Math.expm1(-densityAt[2]);wash.rightLow=-Math.expm1(-densityAt[3])
  wash.leftHigh=-Math.expm1(-densityAt[4]);wash.rightHigh=-Math.expm1(-densityAt[5])
}

export function sampledWash(sim){
  const cloud=activeCloud(sim)
  if(!cloud||cloud.clock===undefined)return null
  if(currentSources(cloud,sim))return cloud.sampled?cloud.wash:null
  if(sim.clock===cloud.clock&&sim.started!==false&&currentSources(cloud,sim,true)){
    captureSources(cloud,sim)
    return null
  }
  if(cloud.reset!==sim.resetSerial||cloud.path!==sprayIdentity(sim.path)||cloud.car!==sprayIdentity(sim.car)||sim.clock<=cloud.clock||sim.started===false){
    captureSources(cloud,sim)
    cloud.sampled=true
    return clearWash(cloud.wash)
  }
  return null
}

function recordedPosition(state,trail,part,slot,axis,fallback,since){
  if(!state?.spray||state.trail!==trail)return fallback
  const {data}=trail,capacity=data.length/4
  const {film,spray}=state,clock=data[slot*4+3]
  if(clock<since)return fallback
  if(spray[slot*2]===clock){
    const value=film[slot*filmStride+axis]
    return Number.isFinite(value)?value:fallback
  }
  const newer=(part.index-slot+capacity)%capacity
  let before,after,start,end
  for(let step=1;step<part.count-newer;step++){
    const sample=(slot+capacity-step)%capacity,time=data[sample*4+3]
    if(time<since||clock-time>.18)break
    if(spray[sample*2]===time){before=film[sample*filmStride+axis];start=time;break}
  }
  for(let step=1;step<=newer;step++){
    const sample=(slot+step)%capacity,time=data[sample*4+3]
    if(time-clock>.18)break
    if(spray[sample*2]===time){after=film[sample*filmStride+axis];end=time;break}
  }
  if(Number.isFinite(before+after)&&end>start&&end-start<=.18)return before+(after-before)*(clock-start)/(end-start)
  if(Number.isFinite(before)&&clock-start<=.09)return before
  if(Number.isFinite(after)&&end-clock<=.09)return after
  return fallback
}

function recordedFlow(state,trail,lower,first,since){
  if(!state?.spray||state.trail!==trail)return -1
  const {data}=trail,capacity=data.length/4,clock=data[lower%capacity*4+3]
  for(let point=lower;point>=first;point--){
    const slot=point%capacity,time=data[slot*4+3]
    if(time<since||clock-time>.18)break
    if(state.spray[slot*2]===time)return slot*filmStride+8
  }
  return -1
}

function trailMotion(sim,rival,station,scale,since){
  const stepSpeed=rival.nextSpeed??rival.speed
  const length=sim.path.track.length
  const elapsedStep=stepSpeed>0?stationDelta(rival.distance,rival.previousDistance,length)*scale/stepSpeed:0
  const step=elapsedStep>=0&&elapsedStep<=.18?elapsedStep:0
  const heading=rival.heading??0,sine=Math.sin(heading),cosine=Math.cos(heading)
  let interrupted=false
  let motion=null
  for(const wheel of rival.wheels){
    const trail=wheel.waterTrail
    if(!wheel.front||!trail)continue
    const {data,history}=trail,capacity=data.length/4,segments=history?.length??0
    const arm=wheel.arm??0,offset=wheel.offset??0
    const state=tyreWater.get(wheel)
    const along=arm*cosine-offset*sine,currentAcross=arm*sine+offset*cosine-.5*(rival.road.curve??0)*along*along
    const contact=station+along
    if(segments){
      const first=((trail.index-trail.count+1+capacity)%capacity)*4
      if(!trail.count||contact<data[first]&&sim.clock-data[first+3]<mistLifetime)interrupted=true
    }
    for(let slot=segments;slot>=0;slot--){
      const active=slot===segments
      const part=active?trail:history[slot],{index,count}=part
      if(count<2)continue
      const center=station+Math.round((data[index*4]-contact)/length)*length
      const lastPosition=data[index*4]-recordedPosition(state,trail,part,index,6,along,since)
      const latest=sim.clock-data[index*4+3]
      if(latest>=mistLifetime||data[index*4+3]<since){
        if(active&&center<=lastPosition)interrupted=true
        break
      }
      if(latest<0){interrupted=true;continue}
      let upper=capacity+index,lower=upper-count+1
      if(data[lower%capacity*4+3]<since){
        let invalid=lower,valid=upper
        while(valid-invalid>1){
          const middle=(invalid+valid)>>1
          if(data[middle%capacity*4+3]<since)invalid=middle
          else valid=middle
        }
        lower=valid
        if(center<data[lower%capacity*4]-recordedPosition(state,trail,part,lower%capacity,6,along,since))interrupted=true
        if(lower===upper)continue
      }
      let startPosition=data[lower%capacity*4]-recordedPosition(state,trail,part,lower%capacity,6,along,since),endPosition=lastPosition
      if(!(center>=startPosition&&center<=endPosition))continue
      while(upper-lower>1){
        const middle=(lower+upper)>>1
        const position=data[middle%capacity*4]-recordedPosition(state,trail,part,middle%capacity,6,along,since)
        if(position<=center){lower=middle;startPosition=position}
        else{upper=middle;endPosition=position}
      }
      const before=lower%capacity*4,after=upper%capacity*4
      const distance=endPosition-startPosition,elapsed=data[after+3]-data[before+3]
      if(!(distance>0&&elapsed>0&&data[before+3]>=since&&data[after+3]<=sim.clock)){interrupted=true;continue}
      const ratio=(center-startPosition)/distance
      const target=data[before]+ratio*(data[after]-data[before])
      const age=sim.clock-data[before+3]-elapsed*ratio+(active?step:0)
      if(age>=mistLifetime){interrupted=true;break}
      const speed=distance*scale/elapsed
      const firstAcross=recordedPosition(state,trail,part,lower%capacity,7,currentAcross,since)
      const lastAcross=recordedPosition(state,trail,part,upper%capacity,7,currentAcross,since)
      const across=firstAcross+ratio*(lastAcross-firstAcross)
      const lateral=(data[after+1]-data[before+1]-lastAcross+firstAcross)/elapsed
      if(speed*speed+lateral*lateral<=15*15){interrupted=true;continue}
      const sourceSide=data[before+1]+ratio*(data[after+1]-data[before+1])-across
      const sideChange=rival.side-sourceSide
      const start=data[before+3],end=data[after+3]
      let water=priorSpray(wheel,lower,capacity+index-count+1,capacity+index,ratio,since,sim.path)
      if(water===undefined){
        const coverage=data[before+2]+ratio*(data[after+2]-data[before+2])
        if(!coverage)water=0
        else if(Number.isFinite(wheel.water)&&Number.isFinite(wheel.hydro)){
          const contactLoad=Math.sqrt(clamp(coverage/Math.max(.001,1-wheel.hydro)))
          const pace=Math.hypot(speed,lateral)
          const exposure=sprayExposure(sim.path,target,sourceSide+across,wheel.waterStation,pace,wheel,sim.settings.wear,heading)
          water=displacedWater(wheel,contactLoad,null,pace,exposure)
        }
      }
      const flowPoint=recordedFlow(state,trail,ratio<1?lower:upper,capacity+index-count+1,since)
      const port=flowPoint<0?NaN:state.film[flowPoint]
      const starboard=flowPoint<0?NaN:state.film[flowPoint+1]
      if(motion&&active===motion.active&&(start<motion.end&&end>motion.start||Math.abs(age-motion.age)<1e-9)){
        motion.age=(motion.age+age)*.5
        motion.speed=(motion.speed+speed)*.5
        motion.lateral=(motion.lateral+lateral)*.5
        motion.sideChange=(motion.sideChange+sideChange)*.5
        if(!Number.isFinite(motion.port)){motion.port=port;motion.starboard=starboard}
        if(water!==undefined){
          if(motion.water===undefined){motion.water=water;motion.offset=across}
          else{motion.secondWater=water;motion.secondOffset=across}
        }
      }else if(!motion||age<motion.age)motion={age,speed,lateral,sideChange,start,end,active,water,offset:across,port,starboard}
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
  if(cloud.coverProgress===progress){
    if(cloud.section&&cloud.frame)activateDeck(cloud.section,cloud.frame)
    return cloud.deck
  }
  cloud.coverProgress=progress
  const {track}=path
  cloud.upperDeck=track.id==='JP'&&Math.abs(wrap(progress-4691+track.length*.5,track.length)-track.length*.5)<=77
  const section=cloud.upperDeck?coveredSection(track,2610):coveredSection(track,progress)??coveredSection(track,progress+46)??coveredSection(track,progress-46)
  if(!section){
    cloud.deck=cloud.section=cloud.frame=null
    if(cloud.entrance)sprayDecks.delete(cloud.entrance)
    if(cloud.screenPose)cloud.screenPose.deck=null
    return
  }
  if(cloud.section!==section){
    cloud.section=section
    const entrance=cloud.entrance??=sprayPlane(),exit=cloud.exit??=sprayPlane()
    deckPlanes(path,section,entrance,exit)
    cloud.deck=sprayDecks.get(entrance)
    cloud.frame=deckFrames.get(section)
  }
  if(cloud.frame)activateDeck(section,cloud.frame)
  return cloud.deck
}

function trackPosition(path,station,side,target){
  const phase=wrap(station,path.track.length)/path.step,index=Math.floor(phase),part=phase-index
  const start=path.get(index),end=path.get(index+1)
  target.segment=index
  target.rx=start.rx+(end.rx-start.rx)*part
  target.rz=start.rz+(end.rz-start.rz)*part
  target.x=start.x+(end.x-start.x)*part+side*target.rx
  target.z=start.z+(end.z-start.z)*part+side*target.rz
  target.bank=(start.bank??0)*(1-part)+(end.bank??0)*part
  target.grade=(end.y-start.y-side*((end.bank??0)-(start.bank??0)))/path.step
  target.y=start.y+(end.y-start.y)*part-side*target.bank
  return target
}

function passingPoint(path,data,before,base,previous,source,phase,target){
  const sideChange=data[base+1]-data[before+1]
  if(previous.segment!==source.segment)return trackPosition(path,data[before]+phase*(data[base]-data[before]),
    data[before+1]+phase*sideChange,target)
  const correction=phase*(1-phase)*sideChange
  const dx=source.rx-previous.rx,dz=source.rz-previous.rz,bank=source.bank-previous.bank
  target.rx=previous.rx+phase*dx
  target.rz=previous.rz+phase*dz
  target.bank=previous.bank+phase*bank
  target.grade=previous.grade+phase*(source.grade-previous.grade)
  target.x=previous.x+phase*(source.x-previous.x)-correction*dx
  target.z=previous.z+phase*(source.z-previous.z)-correction*dz
  target.y=previous.y+phase*(source.y-previous.y)+correction*bank
  return target
}

function wakeTrajectory(cloud,source,longitudinal,transverse,age,duration,offset=0,throwSpeed=0,heading=0){
  const wake=cloud.trajectory??={}
  const {rx,rz,grade=0,bank=0}=source
  let drag=.0485*longitudinal,slide=throwSpeed-.047*transverse,retreat=0
  if(heading){
    const cosine=Math.cos(heading),sine=Math.sin(heading)
    const rolling=.0485*(longitudinal*cosine+transverse*sine)
    const sideways=throwSpeed-.047*(transverse*cosine-longitudinal*sine)
    drag=rolling*cosine+sideways*sine
    slide=sideways*cosine-rolling*sine
    retreat=offset*sine
    offset*=cosine
  }
  const rateX=wake.rateX=-drag*rz+slide*rx
  const rateZ=wake.rateZ=drag*rx+slide*rz
  const lift=wake.lift=.915+.98*clamp((Math.hypot(longitudinal,transverse)-8)/57)-drag*grade-slide*bank
  const life=age/duration,flight=wake.flight=age*(1-.41*life)
  const startX=wake.startX=source.x+offset*rx-retreat*rz,startZ=wake.startZ=source.z+offset*rz+retreat*rx
  const height=wake.height=source.y+.058-offset*bank-retreat*grade
  const horizontal=startX+rateX*flight,depth=startZ+rateZ*flight
  const portal=cloud.section&&!cloud.upperDeck
  const windScale=wake.windScale=.67*life*age
  const wind=wake.wind=windScale*(portal?windExposure(portalDistance(cloud.entrance,cloud.exit,horizontal,depth)):1)
  wake.east=horizontal+rainfallWind.east*wind
  wake.south=depth+rainfallWind.south*wind
  wake.level=height+lift*flight
  const dragRate=1-.82*life,eastRate=rateX*dragRate,southRate=rateZ*dragRate
  const drift=portal?driftRate(cloud.entrance,cloud.exit,horizontal,depth,eastRate,southRate,age,life):1.34*life
  const velocityX=eastRate+rainfallWind.east*drift,velocityZ=southRate+rainfallWind.south*drift
  const pose=cloud.screenPose
  wake.across=projectScreen(pose.right,velocityX,lift*dragRate,velocityZ)
  wake.up=projectScreen(pose.up,velocityX,lift*dragRate,velocityZ)
  wake.forward=projectScreen(pose.forward,velocityX,lift*dragRate,velocityZ)
  wake.growth=.685*.68/Math.sqrt(Math.max(1e-8,age*duration))
  return wake
}

function wakeImpact(pose,wake,point){
  const {center,normal}=point
  const incident=surfaceRate(pose.motion,center,normal.x,normal.y,-normal.z)+
    wake.forward*normal.z-wake.up*normal.y-wake.across*normal.x
  return mistImpact(incident,wake.growth)
}

const plumeBands=13,openPlume=(1<<(2*plumeBands-1))-1

function plumeMask(cloud,wake,source,extent,duration){
  const {deck,exit}=cloud,entrance=cloud.upperDeck?null:cloud.entrance
  const {startX,height,startZ,rateX,lift,rateZ,flight}=wake
  wake.varyingWind=false
  wake.clearScreen=false
  if(!deck.tunnel)return mistBlocked(deck,entrance,exit,startX,height,startZ,rateX,lift,rateZ,flight,duration)?0:openPlume
  wake.portalIn=entrance;wake.portalOut=exit;wake.duration=duration
  const drift=wake.windScale
  const dx=source.rx*extent,dz=source.rz*extent,dy=-(source.bank??0)*extent
  const horizontal=startX+rateX*flight,depth=startZ+rateZ*flight
  const reachX=Math.abs(dx)+drift*Math.abs(rainfallWind.east),reachZ=Math.abs(dz)+drift*Math.abs(rainfallWind.south)
  const bottom=Math.min(height,wake.level)-Math.abs(dy),top=Math.max(height,wake.level)+Math.abs(dy)
  const screen=cloud.screenPose
  if(screen&&outsideTunnel(deck,Math.min(startX-reachX,horizontal-reachX,screen.left),Math.min(bottom,screen.low),
    Math.min(startZ-reachZ,depth-reachZ,screen.near),Math.max(startX+reachX,horizontal+reachX,screen.rightEdge),
    Math.max(top,screen.high),Math.max(startZ+reachZ,depth+reachZ,screen.far),0,0)){
    wake.clearScreen=true
    return openPlume
  }
  wake.edgeSamples?.fill(0)
  if(entrance&&Math.abs(portalDistance(entrance,exit,horizontal,depth))<4+extent){
    wake.varyingWind=true
    const shifts=wake.shifts??=new Float64Array(2*plumeBands-1)
    for(let slot=0;slot<shifts.length;slot++){
      const fraction=(slot+1-plumeBands)/plumeBands
      const gap=portalDistance(entrance,exit,horizontal+dx*fraction,depth+dz*fraction)
      shifts[slot]=drift*windExposure(gap)-wake.wind
    }
  }
  if(outsideTunnel(deck,startX,bottom,startZ,horizontal,top,depth,reachX,reachZ))return openPlume
  let mask=0
  for(let slot=0;slot<2*plumeBands-1;slot++){
    const fraction=(slot+1-plumeBands)/plumeBands
    if(!mistBlocked(deck,entrance,exit,startX+dx*fraction,height+dy*fraction,startZ+dz*fraction,rateX,lift,rateZ,flight,duration))mask|=1<<slot
  }
  return mask
}

function plumeBoundary(deck,wake,dx,dy,dz,targetX,targetY,targetZ,index,leftVisible){
  const edges=wake.edgeSamples??=new Int8Array((2*plumeBands-2)*8)
  let low=index*8,high=low+8
  for(let step=0;step<3;step++){
    const middle=(low+high)/2,key=middle+(plumeBands-1)*8
    const fraction=middle/(8*plumeBands)
    const east=dx*fraction,height=dy*fraction,south=dz*fraction
    if(!edges[key])edges[key]=mistBlocked(deck,wake.portalIn,wake.portalOut,wake.startX+east,wake.height+height,
      wake.startZ+south,wake.rateX,wake.lift,wake.rateZ,wake.flight,wake.duration)?-1:1
    let visible=edges[key]>0
    if(visible){
      const drift=wake.varyingWind?wake.windScale*windExposure(portalDistance(wake.portalIn,wake.portalOut,
        wake.startX+wake.rateX*wake.flight+east,wake.startZ+wake.rateZ*wake.flight+south))-wake.wind:0
      visible=!panelScreened(deck,wake.east+east+drift*rainfallWind.east,wake.level+height,
        wake.south+south+drift*rainfallWind.south,targetX,targetY,targetZ)
    }
    if(visible===leftVisible)low=middle
    else high=middle
  }
  const boundary=(low+high)/(16*plumeBands)
  return boundary<0?.5*(1+boundary)**2:1-.5*(1-boundary)**2
}

function plumeVisibility(deck,wake,points,slot,source,extent,mask){
  if(!mask)return 0
  if(wake.clearScreen)return 1
  const {east,level,south}=wake,base=slot*3
  const targetX=points[base],targetY=points[base+2],targetZ=points[base+1]
  if(!deck.tunnel)return panelScreened(deck,east,level,south,targetX,targetY,targetZ)?0:1
  const dx=source.rx*extent,dz=source.rz*extent,dy=-(source.bank??0)*extent
  const reach=wake.varyingWind?wake.windScale:0
  if(mask===openPlume&&outsideTunnel(deck,east,Math.min(level-Math.abs(dy),targetY),south,targetX,Math.max(level+Math.abs(dy),targetY),targetZ,
    Math.abs(dx)+reach*Math.abs(rainfallWind.east),Math.abs(dz)+reach*Math.abs(rainfallWind.south)))return 1
  let visible=0
  for(let index=1-plumeBands;index<plumeBands;index++){
    if(!(mask&(1<<(index+plumeBands-1))))continue
    const fraction=index/plumeBands
    const shift=wake.varyingWind?wake.shifts[index+plumeBands-1]:0
    const offsetX=fraction*dx+shift*rainfallWind.east,offsetZ=fraction*dz+shift*rainfallWind.south
    if(!panelScreened(deck,east+offsetX,level+dy*fraction,south+offsetZ,targetX,targetY,targetZ))visible|=1<<(index+plumeBands-1)
  }
  if(!visible||visible===openPlume)return visible?1:0
  let changes=(visible^(visible>>>1))&(openPlume>>>1)
  let exposure=visible>>>(2*plumeBands-2)
  while(changes){
    const bit=31-Math.clz32(changes),leftVisible=!!(visible&(1<<bit))
    const portion=plumeBoundary(deck,wake,dx,dy,dz,targetX,targetY,targetZ,bit+1-plumeBands,leftVisible)
    exposure+=leftVisible?portion:-portion
    changes^=1<<bit
  }
  return clamp(exposure)
}

function wakeVisibility(cloud,wake,driver,points,duration,source,radius){
  const shadows=cloud.shadows??=[]
  shadows.length=cloud.sources.length*2
  const record=shadows[driver]??={visibility:new Float32Array(6)}
  const {startX,height,startZ,rateX,rateZ,lift,flight,wind}=wake
  const extent=Math.min(.65,radius*.42)
  if(record.revision===cloud.screenRevision&&record.x===startX&&record.y===height&&record.z===startZ&&
    record.rateX===rateX&&record.rateZ===rateZ&&record.lift===lift&&record.flight===flight&&record.wind===wind&&record.duration===duration&&
    record.rx===source.rx&&record.rz===source.rz&&record.bank===source.bank&&record.extent===extent&&
    record.east===rainfallWind.east&&record.south===rainfallWind.south)return record.visibility
  record.revision=cloud.screenRevision
  record.rx=source.rx;record.rz=source.rz;record.bank=source.bank;record.extent=extent
  record.x=startX;record.y=height;record.z=startZ
  record.rateX=rateX;record.rateZ=rateZ;record.lift=lift;record.flight=flight;record.wind=wind;record.duration=duration
  record.east=rainfallWind.east;record.south=rainfallWind.south
  const mask=plumeMask(cloud,wake,source,extent,duration)
  if(!mask||wake.clearScreen)return record.visibility.fill(mask?1:0)
  for(let slot=0;slot<6;slot++){
    record.visibility[slot]=plumeVisibility(cloud.deck,wake,points,slot,source,extent,mask)
  }
  return record.visibility
}

function passingTrail(wheel){
  const trail=wheel.waterTrail
  return wheel.front&&(trail?.count>=2||trail?.history?.length)
}

function passingWash(sim,rival,cloud,screen,samples,east,west,since){
  if(!sim.path.get||!sim.path.step)return
  let source=cloud.passingSource??={}
  let previous=cloud.passingPrevious??={}
  const profile=cloud.passingProfile??={}
  const intermediate=cloud.passingPoint??={}
  const wheelSamples=cloud.passingWheelSamples??=new Float64Array(6)
  const {points,originX,originY,originZ,forward,right,up}=screenPose(sim,cloud,screen,east,west)
  const tailwind=Math.max(0,projectScreen(forward,rainfallWind.east,0,rainfallWind.south))
  const pace=rival.nextSpeed??rival.speed
  const step=pace>0?clamp(stationDelta(rival.distance,rival.previousDistance,sim.path.track.length)*(rival.scale||1)/pace,0,maxScreenInterval)||0:0
  for(const wheel of rival.wheels){
    if(!passingTrail(wheel))continue
    wheelSamples.fill(0)
    const trail=wheel.waterTrail
    const segments=trail.history?.length??0
    for(let segment=segments;segment>=0;segment--){
      const active=segment===segments
      const part=active?trail:trail.history[segment]
      if(part.count<2)continue
      const latest=trail.data[part.index*4+3]
      if(latest<since||sim.clock-latest>=mistLifetime)break
      passingSegment(wheel,trail,part,active?step:0)
    }
    for(let sample=0;sample<6;sample++)samples[sample]+=(1-samples[sample])*wheelSamples[sample]
  }
  function passingSegment(wheel,trail,{index,count},lag){
    const {data}=trail,capacity=data.length/4
    profile.lower=-1
    const last=capacity+index,first=last-count+1
    const water=tyreWater.get(wheel)
    let cached=-1
    for(let offset=0;offset<count-1;offset++){
      const slot=(capacity+index-offset)%capacity,base=slot*4
      const age=sim.clock-data[base+3]+lag
      if(age>=mistLifetime||sim.clock-age<since)break
      if(age<0)continue
      const before=(slot+capacity-1)%capacity*4,interval=data[base+3]-data[before+3]
      if(!(interval>0&&interval<=maxScreenInterval&&data[before+3]>=since))continue
      if(cached===base){
        const swap=source;source=previous;previous=swap
      }else trackPosition(sim.path,data[base],data[base+1],source)
      trackPosition(sim.path,data[before],data[before+1],previous)
      cached=before
      const eastRate=(source.x-previous.x)/interval,southRate=(source.z-previous.z)/interval
      const pace=eastRate*source.rz-southRate*source.rx,slide=eastRate*source.rx+southRate*source.rz
      const wheelSpeed=Math.hypot(pace,slide)
      if(!(wheelSpeed>15))continue
      if(previous.segment===source.segment){
        const endDepth=projectScreen(forward,source.x-originX,source.y+.058-originY,source.z-originZ)
        const startDepth=projectScreen(forward,previous.x-originX,previous.y+.058-originY,previous.z-originZ)
        const bank=Math.max(Math.abs(previous.bank),Math.abs(source.bank))
        const grade=Math.max(Math.abs(previous.grade),Math.abs(source.grade))
        const corner=.25*Math.abs(data[base+1]-data[before+1])*(Math.abs(previous.rx-source.rx)+Math.abs(previous.rz-source.rz)+Math.abs(previous.bank-source.bank))
        const travel=Math.min(age+interval,mistLifetime)
        const throwRange=water?.throwProfile ? .34*(wheel.treadWidth??.27)+2.055*1.66*travel:0
        const range=(throwRange+.0485*wheelSpeed*travel)*(1+(grade+bank)*Math.abs(forward.y))
        if(Math.max(startDepth,endDepth)+corner+range+travel*(1.895*Math.abs(forward.y)+.67*tailwind)<screen.near-1.8)continue
      }
      const divisions=Math.min(24,Math.ceil(wheelSpeed*interval/.15))
      for(let part=divisions;part>0;part--){
        const phase=part/divisions,elapsed=age+(1-phase)*interval
        if(elapsed>=mistLifetime||sim.clock-elapsed<since)break
        if(!elapsed)continue
        const point=part===divisions?source:passingPoint(sim.path,data,before,base,previous,source,phase,intermediate)
        estimatePoint(point,elapsed,pace,slide,wheelSpeed,slot,offset,phase)
      }
    }
    function estimatePoint(source,age,pace,slide,wheelSpeed,slot,offset,phase){
      const shortest=Math.max(age,.47),duration=(shortest+mistLifetime)*.5
      const surviving=(mistLifetime-shortest)/.39
      const life=age/duration,travel=age*(1-.41*life)
      const radius=.68*(.26+1.37*Math.sqrt(life))+.64
      const along=projectScreen(forward,source.x-originX,source.y+.058-originY,source.z-originZ)
      const throwRange=water?.throwProfile ? .34*(wheel.treadWidth??.27)+(2.055*1.66+.0015*wheelSpeed)*travel:0
      const spread=.047*Math.abs(slide)*travel
      const drag=.0485*pace*travel
      const liftRange=1.895*travel+Math.abs(drag*source.grade)+spread*Math.abs(source.bank)
      const advance=along-drag*(forward.x*source.rz-forward.z*source.rx)
      const margin=spread*Math.abs(forward.x*source.rx+forward.z*source.rz)+liftRange*Math.abs(forward.y)+
        throwRange*(1+(Math.abs(source.grade)+Math.abs(source.bank))*Math.abs(forward.y))
      if(advance+margin+tailwind*.67*life*age<screen.near-1.8)return
      const recorded=passingSpray(sim.path,wheel,water?.trail===trail?water:null,data,slot,first,last,offset,since,profile,sim.settings.wear,rival.heading,phase)
      if(!(recorded>0))return
      const wake=wakeTrajectory(cloud,source,pace,slide,age,duration,profile.offset,profile.speed,profile.heading)
      const deltaX=wake.east-originX,deltaZ=wake.south-originZ,deltaY=wake.level-originY
      const depth=projectScreen(forward,deltaX,deltaY,deltaZ),side=projectScreen(right,deltaX,deltaY,deltaZ)
      if(depth<screen.near-1.8||depth>screen.far+1.8||side<screen.left-radius||side>screen.right+radius)return
      const height=projectScreen(up,deltaX,deltaY,deltaZ)
      const strength=clamp(recorded)*clamp((wheelSpeed-15)/32)*clamp(life/.11)*(1-life)**2*surviving
      const extent=Math.min(.65,radius*.42)
      let mask
      for(let sample=0;sample<6;sample++){
        const {center,normal}=screen.points[sample]
        const distance=depth+center.z,across=side-center.x
        if(Math.abs(across)>=radius||Math.abs(distance)>=1.8)continue
        const rise=height-center.y
        if(Math.abs(rise)>=radius)continue
        const facing=clamp(1+(across*normal.x+rise*normal.y-distance*normal.z)/radius)
        const wash=clamp(strength*facing*(1-(distance/1.8)**2)*(1-(across/radius)**2)*(1-(rise/radius)**2)*
          wakeImpact(cloud.screenPose,wake,screen.points[sample]))
        if(wash<=wheelSamples[sample])continue
        if(cloud.deck){
          mask??=plumeMask(cloud,wake,source,extent,duration)
          if(!mask)break
          const visible=plumeVisibility(cloud.deck,wake,points,sample,source,extent,mask)
          wheelSamples[sample]=Math.max(wheelSamples[sample],wash*visible)
          continue
        }
        wheelSamples[sample]=wash
      }
    }
  }
}

function wakeWidth(rival,car){
  const body=rival.car?.width??rival.width
  if(body>0)return body
  let left=0,right=0
  for(const wheel of rival.wheels){
    const edge=(wheel.treadWidth??wheel.tyreWidth??.27)*.5
    if(wheel.offset<0)left=Math.max(left,edge-wheel.offset)
    if(wheel.offset>0)right=Math.max(right,edge+wheel.offset)
  }
  return left&&right?left+right:car.width
}

function smoothWeight(value){
  const phase=clamp(value)
  return phase*phase*(3-2*phase)
}

export function sprayWash(sim){
  const sampled=sampledWash(sim)
  if(sampled)return sampled
  if(!sim.settings?.wet||!sim.rivals?.length||sim.started===false)return noWash
  const cloud=waterClouds.get(sim)
  if(cloud.clock!==sim.clock){
    captureSources(cloud,sim)
    cloud.sampled=false
  }
  if(!refreshWakeInputs(cloud,sim))return cloud.estimate
  const {car,path,progress}=sim,{length}=path.track
  let east,west,deck,screen,horizontal,samples
  for(let driver=0;driver<sim.rivals.length;driver++){
    const rival=sim.rivals[driver]
    let gap=Math.abs(rival.distance-progress)
    if(gap>=length)gap%=length
    if(gap>51&&length-gap>51)continue
    const since=Math.max(cloud.since??0,cloud.sources[driver]?.since??0,rival.reaction??0)
    if(sim.clock<=since)continue
    if(east===undefined){
      east=Math.sin(sim.yaw);west=Math.cos(sim.yaw)
    }
    const sideSpeed=rival.sideSpeed??0
    const road=rival.road
    const deltaX=road.x+road.rx*rival.side-sim.x,deltaZ=road.z+road.rz*rival.side-sim.z
    const ahead=deltaX*east-deltaZ*west
    if(ahead<=-car.length*.5||ahead>=46)continue
    const lateral=deltaX*west+deltaZ*east
    const relative=road.yaw-sim.yaw,cosine=Math.cos(relative),sine=Math.sin(relative)
    const delta=rival.distance-progress
    const scale=rival.scale||1
    const arc=(delta-Math.round(delta/length)*length)*scale
    const bend=arc>0&&path.get&&path.step?smoothWeight(Math.abs(Math.sin(relative*.5))/.18):0
    const gapAlong=ahead+bend*(arc-ahead)
    const following=smoothWeight((gapAlong/car.length-.54)/.36)
    const passing=following<1&&rival.wheels?.some(passingTrail)?
      (1-following)*smoothWeight((ahead/car.length+.5)/.5)*smoothWeight((Math.abs(lateral)-car.width*.4)/.16)*
      smoothWeight((car.width+2.25-Math.abs(lateral))/.5)*smoothWeight((cosine-.76)/.08):0
    if(!following&&!passing)continue
    if(!samples){
      deck=fallbackDeck(cloud,sim)
      screen=contactScreen(cloud,sim)
      screenKinematics(sim,screenPose(sim,cloud,screen,east,west))
      samples=(cloud.fallbackSamples??=new Float64Array(6)).fill(0)
    }
    const remaining=cloud.remaining??=new Float64Array(6)
    for(let slot=0;slot<6;slot++)remaining[slot]=1-samples[slot]
    if(passing){
      const beside=cloud.passingSamples??=new Float64Array(6)
      beside.fill(0)
      passingWash(sim,rival,cloud,screen,beside,east,west,since)
      for(let slot=0;slot<6;slot++)samples[slot]+=remaining[slot]*passing*beside[slot]
      if(!following)continue
    }
    const projected=cosine+(1-cosine)*bend
    const pace=rival.speed*projected-sideSpeed*sine*(1-bend),reach=gapAlong-car.length*.5
    if(pace<=0&&projected<=0)continue
    const target=rival.distance-reach*(pace>0&&rival.speed>0?rival.speed/pace:1/projected)/scale
    const motion=trailMotion(sim,rival,target,scale,since)
    if(motion===false||!motion&&pace<=0)continue
    const interrupted=rival.nextSpeed!=null&&rival.nextSpeed!==rival.speed
    const acceleration=motion||interrupted?0:rival.acceleration??0
    const square=pace*pace-2*acceleration*projected*reach
    if(square<0)continue
    const age=motion?.age??(2*reach/(pace+Math.sqrt(square)))
    if(!(age>=0&&age<mistLifetime)||age>sim.clock-since)continue
    const longitudinal=motion?.speed??(rival.speed-acceleration*age)
    const transverse=motion?.lateral??sideSpeed
    const speed=Math.hypot(longitudinal,transverse)
    if(speed<=15)continue
    const travel=Math.atan2(transverse,longitudinal)
    const resetSource=cloud.since!==undefined||cloud.sources[driver]?.since!==undefined||rival.reaction!==undefined
    const onset=resetSource?smoothWeight((sim.clock-since-age)/Math.min(.12,car.length/speed)):1
    const fade=clamp((mistLifetime-age)/.39)*onset
    const stationChange=motion?rival.distance-target:age*(rival.speed-.5*acceleration*age)/scale
    const sideChange=motion?.sideChange??sideSpeed*age
    const sourceStation=rival.distance-stationChange
    const sourceSide=rival.side-sideChange
    const sourcePoint=cloud.sourcePosition??={}
    if(path.get&&path.step)trackPosition(path,sourceStation,sourceSide,sourcePoint)
    else{
      sourcePoint.rx=road.rx;sourcePoint.rz=road.rz
      sourcePoint.x=road.x+road.rx*sourceSide-road.rz*stationChange*scale
      sourcePoint.z=road.z+road.rz*sourceSide+road.rx*stationChange*scale
      sourcePoint.y=road.y??sim.y??0
      sourcePoint.grade=road.grade;sourcePoint.bank=road.bank
    }
    const sourceCos=sourcePoint.rx*west+sourcePoint.rz*east
    const sourceSin=sourcePoint.rz*west-sourcePoint.rx*east
    const alignment=clamp((sourceCos*longitudinal-sourceSin*transverse)/speed)
    if(alignment<=0)continue
    const duration=(Math.max(age,.47)+mistLifetime)*.5
    const slip=travel-(rival.heading??0),forward=Math.cos(slip),across=Math.sin(slip)
    const reverse=forward<0,hand=reverse?-1:1
    const yawRate=rival.yawRate??0
    const historic=Number.isFinite(motion?.port)&&sim.settings.damage!==false
    const flow=historic?0:damagedFlow(sim,rival,motion?.speed)*Math.abs(forward)
    const port=historic?motion.port:wakeSpread(sim,rival,flow,-hand,reverse)
    const starboard=historic?motion.starboard:wakeSpread(sim,rival,flow,hand,reverse)
    const damageDrift=gapAlong*.026*(starboard-port)
    const sourceWidth=wakeWidth(rival,car)
    const spread=sourceWidth*.52+gapAlong*(.078+.026*(port+starboard))
    horizontal??=horizontalScreen(sim,cloud,screen,east,west)
    const reachSide=sourceWidth*.5+Math.abs(damageDrift)+age*(.0485*speed+.67*Math.abs(rainfallWind.east*west+rainfallWind.south*east))
    const sourceCenter=(sourcePoint.x-sim.x)*west+(sourcePoint.z-sim.z)*east
    if(sourceCenter>horizontal.right+spread+reachSide||sourceCenter<horizontal.left-spread-reachSide)continue
    const recorded=motion?.water
    let first=recorded??0,second=motion?.secondWater??0,firstMoment=0,secondMoment=0
    if(recorded===undefined)for(const wheel of rival.wheels){
      if(!(wheel.load>0)||(!path.track.city&&unpaved(wheel)>=1))continue
      const offset=wheel.offset??0
      const along=speed*forward-offset*yawRate,sideways=speed*across+(wheel.arm??0)*yawRate
      const wheelSpeed=Math.hypot(along,sideways)
      const leading=clamp(((wheel.front?along:-along)+Math.sign(offset)*sideways)/Math.max(3,wheelSpeed),-1,1)
      let exposure=1
      if(cloud.section){
        const heading=rival.heading??0,arm=wheel.arm??0
        const local=wheel.waterStation==null?arm*Math.cos(heading)-offset*Math.sin(heading):stationDelta(wheel.waterStation,rival.previousDistance??rival.distance,length)
        const contact=wheel.waterStation??(rival.distance+local)
        const sourceContact=sourceStation+local
        const sourceAcross=sourceSide+arm*Math.sin(heading)+offset*Math.cos(heading)-.5*(road.curve??0)*local*local
        exposure=sprayExposure(path,sourceContact,sourceAcross,contact,wheelSpeed,wheel,sim.settings.wear,heading)
      }
      const amount=displacedWater(wheel,undefined,sim.clock,wheelSpeed,exposure)*(.25-.09*leading)
      if(offset>0){second+=amount;secondMoment+=amount*offset}
      else{first+=amount;firstMoment+=amount*offset}
    }
    const total=first+second
    const water=motion?.secondWater===undefined?total:total*.5
    const veil=clamp(water)*clamp((speed-15)/32)*clamp(1-(gapAlong/46)**1.4)*alignment*fade*(sourceWidth*.52+gapAlong*.078)/spread
    if(!veil)continue
    const combined=cloud.plumeSamples??=new Float64Array(6)
    combined.fill(0)
    for(let lane=0;lane<2;lane++){
      const amount=lane?second:first
      if(!amount)continue
      const shift=recorded===undefined?(lane?secondMoment:firstMoment)/amount*Math.cos(rival.heading??0):lane?motion.secondOffset:motion.offset
      const wake=wakeTrajectory(cloud,sourcePoint,longitudinal,transverse,age,duration,shift)
      const plume=(wake.east-sim.x)*west+(wake.south-sim.z)*east+damageDrift
      const radius=Math.max(.64,spread-.55*Math.abs(shift))
      if(plume>horizontal.right+radius||plume<horizontal.left-radius)continue
      const visibility=deck?wakeVisibility(cloud,wake,driver*2+lane,cloud.screenPose.points,duration,sourcePoint,radius):null
      const density=veil*amount/total*spread/radius
      for(let slot=0;slot<6;slot++){
        const visible=visibility?visibility[slot]:1
        if(!visible)continue
        const offset=plume-horizontal.across[slot]
        const wash=density*clamp(1-(offset/radius)**2)*clamp(1+offset*horizontal.facing[slot]/radius)
        combined[slot]+=visible*wash*wakeImpact(cloud.screenPose,wake,screen.points[slot])
      }
    }
    for(let slot=0;slot<6;slot++)samples[slot]+=remaining[slot]*following*clamp(combined[slot])
  }
  if(!samples)return cloud.estimate=noWash
  return cloud.estimate={left:samples[0],right:samples[1],leftLow:samples[2],rightLow:samples[3],leftHigh:samples[4],rightHigh:samples[5]}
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
  const site={spans,openStart:0,openEnd:0}
  siteSpans.set(track,site)
  return site
}

export function coveredSection(track,progress){
  const site=spansFor(track)
  if(!site.spans.length||progress>site.openStart&&progress<site.openEnd)return null
  const station=wrap(progress,track.length)
  let clearance=Infinity
  for(const span of site.spans){
    const delta=Math.abs(station-span[0])
    const distance=Math.min(delta,track.length-delta)-(span[1]*.5+50)
    if(distance<=0)return span
    clearance=Math.min(clearance,distance)
  }
  site.openStart=progress-clearance
  site.openEnd=progress+clearance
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

function tunnelBlock(crossing,ground,edge,up,width,height,depth,grade){
  const {rx,rz}=crossing,scale=Math.hypot(1,grade),cosine=1/scale,sine=grade/scale
  const halfWidth=width*.5,halfHeight=height*.5,halfDepth=depth*scale*.5
  const along=halfDepth*cosine+halfHeight*Math.abs(sine),rise=halfHeight*cosine+halfDepth*Math.abs(sine)
  const east=halfWidth*Math.abs(rx)+along*Math.abs(rz),south=halfWidth*Math.abs(rz)+along*Math.abs(rx)
  const horizontal=crossing.x+rx*edge,vertical=ground+up,longitudinal=crossing.z+rz*edge
  return {wall:true,crossing:{x:horizontal,z:longitudinal,rx,rz},height:vertical,cosine,sine,halfWidth,halfHeight,halfDepth,
    left:horizontal-east,right:horizontal+east,near:longitudinal-south,far:longitudinal+south,minimum:vertical-rise,maximum:vertical+rise}
}

function tunnelPanels(path,span,frame){
  const panels=[],roof=[],openSide=[],closedSide=[]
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
    const wall=width+4.6,ground=(entry+exit)*.5
    if(offset===3){
      const portal={...crossing,x:point.x-3.4*crossing.rz,z:point.z+3.4*crossing.rx}
      roof.push(tunnelBlock(portal,ground,0,8.1,wall*2+2.42,2.51,.57,0))
    }
    roof.push(tunnelBlock(crossing,ground,0,8.41,wall*2+2.32,1.34,6.45,grade),
      tunnelBlock(crossing,ground,0,9.17,wall*2+2.47,.21,6.44,grade))
    closedSide.push(tunnelBlock(crossing,ground,wall,3.31,1.11,9.25,6.48,grade))
    openSide.push(tunnelBlock(crossing,ground,-wall,3.57,1.18,9.09,1.15,0))
    for(const side of [-1,1]){
      const barriers=side<0?openSide:closedSide
      barriers.push(tunnelBlock(crossing,ground,side*wall,1.22,1.29,.56,6.54,grade),
        tunnelBlock(crossing,ground,side*wall,6.7,1.31,2.23,6.49,grade),
        tunnelBlock(crossing,ground,side*(wall-.72),2.15,.13,.23,6.49,grade))
    }
  }
  frame.tunnel=groupPanels(panels)
  frame.rainTunnel=groupPanels(roof)
  frame.walls=pairedPanels(groupPanels(openSide),groupPanels(closedSide))
  frame.tunnelSpray=pairedPanels(frame.rainTunnel,frame.walls)
  frame.tunnelSpray.tunnel=true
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
      for(let index=1;index<=6;index++){
        const across=first+(last-first)*index/6
        cuts.unshift(-across);cuts.push(across)
      }
      const base=across=>Math.abs(across)>first?Math.abs(across)/Math.tan(24*angle):Math.sqrt(Math.max(0,(radius+bottom)**2-across**2))
      const crown=across=>center.y-3.5+Math.sqrt((radius+top)**2-across**2)
      for(let index=1;index<cuts.length;index++){
        const left=cuts[index-1],right=cuts[index],middle=(left+right)*.5
        const start=center.y-3.5+base(left),end=center.y-3.5+base(right)
        const upperStart=crown(left),upperEnd=crown(right),topGrade=(upperEnd-upperStart)/(right-left)
        const height=(start+end)*.5,thickness=(upperStart+upperEnd)*.5-height
        const crossing={x:center.x+middle*center.rx+shift*center.rz,z:center.z+middle*center.rz-shift*center.rx,rx:-center.rz,rz:center.rx,grade:(end-start)/(right-left)}
        panels.push({crossing,height,shift:0,halfDepth:(right-left)*.5,halfWidth,minimum:Math.min(start,end),thickness,topGrade})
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

function frameReference(frame){
  return typeof WeakRef==='function'?new WeakRef(frame):{deref:()=>frame}
}

function activateDeck(span,reference){
  if(deckFrames.get(span)===reference)return
  const frame=reference.deref()
  if(!frame)return
  const planes=frame.planes
  if(planes?.left!=null){span[3]=planes.left;span[4]=planes.right}
  deckFrames.set(span,reference)
}

function deckFrame(path,span){
  let frames=pathFrames.get(path)
  if(!frames){frames=new WeakMap();pathFrames.set(path,frames)}
  const cached=frames.get(span)
  if(cached){activateDeck(span,cached.reference);return null}
  const {track,step}=path
  const count=path.count??Math.round(track.length/step),center=Math.round(span[0]/step)
  const reach=Math.ceil((span[1]*.5+50)/step)+2
  const first=center-reach,rows=[]
  for(let offset=0;offset<=2*reach;offset++){
    const {x,y,z,rx,rz,bank}=path.get(wrap(first+offset,count))
    rows.push({x,y,z,rx,rz,bank})
  }
  const local={track:{length:track.length},step,get:index=>rows[wrap(index-first,count)]}
  const frame={path:local,point:{}}
  frame.reference=frameReference(frame)
  frames.set(span,frame)
  deckFrames.set(span,frame.reference)
  return frame
}

export function deckPlanes(path,span,entrance,exit){
  const known=pathFrames.get(path)?.get(span)
  if(known?.planes){
    const {start,end}=known.planes
    entrance.set(start.x,start.y,start.z,start.w)
    exit.set(end.x,end.y,end.z,end.w)
    activateDeck(span,known.reference)
    const layers=known.layers??known.tunnelSpray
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
    const layers=frame?.layers
    if(layers)sprayDecks.set(entrance,layers)
    else sprayDecks.delete(entrance)
    return height
  }
  if(path.track.id==='MC')sprayDecks.set(entrance,pathFrames.get(path).get(span).tunnelSpray)
  else sprayDecks.delete(entrance)
}

// Return the cached weather geometry without changing the active spray
// planes on cache hits. Driving rays only read the frame's slab hierarchy.
export function drivingDeckPanels(path,span,entrance,exit){
  let frame=pathFrames.get(path)?.get(span)
  if(!frame){
    deckPlanes(path,span,entrance,exit)
    frame=pathFrames.get(path)?.get(span)
  }
  return frame?.layers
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
      tunnelPanels(path,span,frame)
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

function roofPanels(deck,panels){
  if(deck.panels){
    for(const child of deck.panels)roofPanels(child,panels)
    return
  }
  if(deck.arch){
    const crossing=deck.arch
    for(const [halfDepth,top] of [[2.72,1.43],[3.03,1.19],[3.16,.89],[3.21,.72]]){
      panels.push({crossing,shift:0,halfDepth,halfWidth:(crossing.radius+top)*Math.sin(Math.PI*12/35)})
    }
    return
  }
  panels.push(deck)
}

function roofCut(panel,east,south,dx,dz,ranges){
  let low=0,high=1
  for(const edge of panel.sides){
    const offset=(east-edge.x)*edge.normalX+(south-edge.z)*edge.normalZ
    const rate=dx*edge.normalX+dz*edge.normalZ
    if(rate>1e-9)high=Math.min(high,-offset/rate)
    else if(rate< -1e-9)low=Math.max(low,-offset/rate)
    else if(offset>0)return
    if(low>=high)return
  }
  for(let index=ranges.length-2;index>=0;index-=2){
    const start=ranges[index],end=ranges[index+1]
    if(high<=start||low>=end)continue
    if(low>start){
      ranges[index+1]=low
      if(high<end)ranges.push(high,end)
    }else if(high<end)ranges[index]=high
    else{
      ranges[index]=ranges[ranges.length-2]
      ranges[index+1]=ranges[ranges.length-1]
      ranges.length-=2
    }
  }
}

function roofSides(panel){
  const {x,z,rx,rz}=panel.crossing
  const sides=[]
  for(const side of [-1,1])for(let axis=0;axis<2;axis++){
    const normalX=side*(axis?rz:rx),normalZ=side*(axis?-rx:rz)
    const extent=axis?panel.halfDepth:panel.halfWidth
    const length=2*(axis?panel.halfWidth:panel.halfDepth)
    const dx=normalZ*length,dz=-normalX*length
    const east=x+rz*panel.shift+normalX*extent-dx*.5
    const south=z-rx*panel.shift+normalZ*extent-dz*.5
    sides.push({x:east,z:south,normalX,normalZ,dx,dz,length})
  }
  return sides
}

function roofOutline(deck){
  const panels=deck.projected??[],edges=[],ranges=[],neighbors=[]
  if(!deck.projected)roofPanels(deck,panels)
  for(const panel of panels)panel.sides??=roofSides(panel)
  for(const panel of panels){
    neighbors.length=0
    for(const other of panels){
      if(other===panel||panel.right+1e-6<other.left||panel.left-1e-6>other.right||
        panel.far+1e-6<other.near||panel.near-1e-6>other.far)continue
      neighbors.push(other)
    }
    for(const {x:east,z:south,normalX,normalZ,dx,dz,length,height=0,rise=0} of panel.sides){
      ranges.length=0;ranges.push(0,1)
      for(const other of neighbors){
        roofCut(other,east+normalX*1e-6,south+normalZ*1e-6,dx,dz,ranges)
        if(!ranges.length)break
      }
      for(let index=0;index<ranges.length;index+=2){
        const start=ranges[index],scale=ranges[index+1]-start
        if(scale*length<1e-7)continue
        const left=east+dx*start,near=south+dz*start
        edges.push({x:left,z:near,dx:dx*scale,dz:dz*scale,inverse:1/(length*scale)**2,
          height:height+rise*start,rise:rise*scale,
          left:Math.min(left,left+dx*scale),right:Math.max(left,left+dx*scale),
          near:Math.min(near,near+dz*scale),far:Math.max(near,near+dz*scale)})
      }
    }
  }
  const reach=deck.projected?rainEdgeReach:4,outline={panels,edges}
  if(panels.length>16){
    const stride=Math.ceil((deck.right-deck.left+2*reach)/12)+1
    const cells=[]
    for(const group of ['panels','edges'])for(const item of outline[group]){
      const pad=group==='edges'||deck.projected?reach:0
      const left=Math.floor((item.left-deck.left+reach-pad)/12),right=Math.floor((item.right-deck.left+reach+pad)/12)
      const start=Math.floor((item.near-deck.near+reach-pad)/12),end=Math.floor((item.far-deck.near+reach+pad)/12)
      for(let row=start;row<=end;row++)for(let column=left;column<=right;column++){
        const cell=cells[row*stride+column]??={panels:[],edges:[]}
        cell[group].push(item)
      }
    }
    outline.cells=cells;outline.stride=stride
  }
  return outline
}

function roofArea(deck,point){
  const {x,z}=point
  const reach=deck.projected?rainEdgeReach:4
  if(x<deck.left-reach||x>deck.right+reach||z<deck.near-reach||z>deck.far+reach)return null
  const outline=deck.outline??=roofOutline(deck)
  return outline.cells?outline.cells[Math.floor((z-deck.near+reach)/12)*outline.stride+Math.floor((x-deck.left+reach)/12)]:outline
}

function roofDistance(deck,point,measureHeight=false){
  const reach=deck.projected?rainEdgeReach:4
  if(measureHeight)point.edgeHeight=undefined
  const area=roofArea(deck,point)
  if(!area)return reach
  const {x,z}=point
  const {panels,edges}=area
  let inside=false
  for(const panel of panels){
    if(!panel.crossing){
      if(x<panel.left||x>panel.right||z<panel.near||z>panel.far)continue
      inside=true
      for(const edge of panel.sides){
        if((x-edge.x)*edge.normalX+(z-edge.z)*edge.normalZ>0){inside=false;break}
      }
      if(inside)break
      continue
    }
    const {crossing}=panel
    const east=x-crossing.x,south=z-crossing.z
    if(Math.abs(east*crossing.rz-south*crossing.rx-panel.shift)<=panel.halfDepth&&
      Math.abs(east*crossing.rx+south*crossing.rz)<=panel.halfWidth){inside=true;break}
  }
  let distance=reach*reach
  for(const edge of edges){
    if(x<edge.left-reach||x>edge.right+reach||z<edge.near-reach||z>edge.far+reach)continue
    const east=x-edge.x,south=z-edge.z
    const part=clamp((east*edge.dx+south*edge.dz)*edge.inverse)
    const squared=(east-edge.dx*part)**2+(south-edge.dz*part)**2
    if(squared>=distance)continue
    distance=squared
    if(measureHeight)point.edgeHeight=edge.height+part*edge.rise
  }
  return (inside?-1:1)*Math.sqrt(distance)
}

function deckDistance(track,progress,side){
  const span=coveredSection(track,progress)
  if(!span)return Infinity
  const frame=deckFrames.get(span)?.deref()
  if(frame){
    const point=trackPosition(frame.path,progress,side,frame.point)
    const deck=frame.layers??frame.tunnel
    if(deck)return roofDistance(deck,point)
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

function shelterAmount(track,distance){
  if(distance>=1)return 0
  if(track.id==='MC'){
    const cover=clamp((1-distance)/5)
    return cover*cover*(3-2*cover)
  }
  const cover=clamp((.85-distance)/1.7)
  return cover*cover*(3-2*cover)
}

export function shelter(track,progress,side=0){
  return shelterAmount(track,deckDistance(track,progress,side))
}

function projectedPanel(panel,east,south,lowest,scratch){
  const {x,z,rx,rz,grade}=panel.crossing
  const {shift,halfDepth,halfWidth,height,thickness,topGrade=grade}=panel
  const {points,corners,hull,stations}=scratch
  points.length=hull.length=0
  let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity
  for(let index=0;index<4;index++){
    const along=index===1||index===2?halfDepth:-halfDepth
    if(panel.wall){
      const offset=index<2?-panel.halfHeight:panel.halfHeight
      stations[2*index]=along*panel.cosine-offset*panel.sine
      stations[2*index+1]=height+along*panel.sine+offset*panel.cosine
    }else{
      stations[2*index]=shift+along
      stations[2*index+1]=index<2?height+grade*(shift+along):height+thickness+topGrade*(shift+along)
    }
  }
  for(let index=0;index<8;index+=2){
    const next=(index+2)%8
    const start=stations[index+1],end=stations[next+1]
    const cut=(start<lowest)!==(end<lowest)
    for(let part=start<lowest?1:0;part<=(cut?1:0);part++){
      const level=part?lowest:start
      const along=stations[index]+(part?(stations[next]-stations[index])*(lowest-start)/(end-start):0)
      for(let sign=-1;sign<=1;sign+=2){
        const side=sign*halfWidth
        const horizontal=x+rz*along+rx*side+east*level
        const depth=z-rx*along+rz*side+south*level
        const point=corners[points.length]??={}
        point.x=horizontal;point.z=depth;point.height=level
        points.push(point)
        left=Math.min(left,horizontal);right=Math.max(right,horizontal)
        near=Math.min(near,depth);far=Math.max(far,depth)
      }
    }
  }
  points.sort((first,second)=>first.x-second.x||first.z-second.z)
  for(let direction=1;direction>=-1;direction-=2){
    const start=hull.length
    for(let index=0;index<points.length;index++){
      const next=points[direction===1?index:points.length-index-1]
      while(hull.length>=start+2){
        const first=hull[hull.length-2],last=hull[hull.length-1]
        if((last.x-first.x)*(next.z-last.z)-(last.z-first.z)*(next.x-last.x)>1e-10)break
        hull.pop()
      }
      hull.push(next)
    }
    hull.pop()
  }
  const sides=[]
  for(let index=0;index<hull.length;index++){
    const first=hull[index],last=hull[(index+1)%hull.length]
    const dx=last.x-first.x,dz=last.z-first.z,length=Math.hypot(dx,dz)
    if(length>1e-9)sides.push({x:first.x,z:first.z,dx,dz,length,height:first.height,rise:last.height-first.height,
      normalX:dz/length,normalZ:-dx/length})
  }
  return {left,right,near,far,sides,panel}
}

function rainShadow(deck,slope,lowest=-Infinity,area=null){
  const panels=area?.panels??[]
  if(!area){
    if(deck.arch)deck=deck.detail??=archPanels(deck.arch)
    roofPanels(deck,panels)
  }
  const {east,south}=slope
  const shadow={left:Infinity,right:-Infinity,near:Infinity,far:-Infinity,projected:[],east,south,area,low:-Infinity,high:Infinity}
  const scratch={points:[],corners:[],hull:[],stations:[]}
  for(const source of panels){
    const panel=area?source.panel:source
    if(panel.maximum<=lowest){shadow.low=Math.max(shadow.low,panel.maximum);continue}
    if(lowest>panel.minimum)shadow.low=shadow.high=lowest
    else shadow.high=Math.min(shadow.high,panel.minimum)
    const shape=area&&lowest<=panel.minimum?source:projectedPanel(panel,east,south,lowest,scratch)
    if(shape.sides.length<3)continue
    shadow.projected.push(shape)
    shadow.left=Math.min(shadow.left,shape.left);shadow.right=Math.max(shadow.right,shape.right)
    shadow.near=Math.min(shadow.near,shape.near);shadow.far=Math.max(shadow.far,shape.far)
  }
  return shadow
}

function shadowAtHeight(cache,deck,point,level){
  const shadow=cache.shadow
  if(level<=deck.minimum)return shadow
  const area=roofArea(shadow,point)
  if(!area)return shadow
  const prior=cache.raisedShadow
  if(prior?.area===area&&level>=prior.low&&(level<prior.high||level===prior.low))return prior
  const reach=cache.clipReach??1
  for(const shape of area.panels){
    if(level<=shape.panel.minimum||point.x<shape.left-reach||point.x>shape.right+reach||
      point.z<shape.near-reach||point.z>shape.far+reach)continue
    return cache.raisedShadow=rainShadow(deck,shadow,level,area)
  }
  return shadow
}

function rainFrame(route,span){
  let frame
  if(route.track&&typeof route.get==='function'&&route.step>0){
    frame=pathFrames.get(route)?.get(span)
    if(frame)activateDeck(span,frame.reference)
    else{
      const center=route.get(Math.round(span[0]/route.step))
      if(!center||!Number.isFinite(center.x+center.y+center.z+center.rx+center.rz)||
        !(center.rx||center.rz))return null
      deckPlanes(route,span,sprayPlane(),sprayPlane())
      frame=pathFrames.get(route)?.get(span)
    }
  }else frame=deckFrames.get(span)?.deref()
  return frame
}

function rainFanIntersects(panel,east,level,south,height,dxFirst,dzFirst,dxLast,dzLast){
  const {x,z,rx,rz}=panel.crossing
  const lateral=(east-x)*rx+(south-z)*rz,along=(east-x)*rz-(south-z)*rx,rise=level-panel.height
  const near=dxFirst*rx+dzFirst*rz,far=dxLast*rx+dzLast*rz
  const start=dxFirst*rz-dzFirst*rx,end=dxLast*rz-dzLast*rx
  const {cosine,sine}=panel
  let lower=0,upper=height
  for(let axis=0;axis<3;axis++){
    const origin=axis===0?lateral:axis===1?along*cosine+rise*sine:rise*cosine-along*sine
    const extent=axis===0?panel.halfWidth:axis===1?panel.halfDepth:panel.halfHeight
    const first=axis===0?near:axis===1?start*cosine+sine:cosine-start*sine
    const last=axis===0?far:axis===1?end*cosine+sine:cosine-end*sine
    const minimum=Math.min(first,last),maximum=Math.max(first,last)
    if(minimum>0)upper=Math.min(upper,(extent-origin)/minimum)
    else if(origin>extent){
      if(!minimum)return false
      lower=Math.max(lower,(extent-origin)/minimum)
    }
    if(maximum<0)upper=Math.min(upper,(-extent-origin)/maximum)
    else if(origin< -extent){
      if(!maximum)return false
      lower=Math.max(lower,(-extent-origin)/maximum)
    }
    if(upper<lower-1e-9)return false
  }
  return true
}

function wallRainMask(deck,east,level,south,rays){
  const height=deck.maximum-level
  if(height<=0||east<deck.left-rays.right*height||east>deck.right-rays.left*height||
    south<deck.near-rays.far*height||south>deck.far-rays.near*height)return
  if(deck.panels){
    wallRainMask(deck.panels[0],east,level,south,rays)
    if(rays.open)wallRainMask(deck.panels[1],east,level,south,rays)
    return
  }
  const {dx,dz,blocked}=rays
  let first=0,last=wallRayCount-1
  while(first<last&&blocked[first])first++
  while(last>first&&blocked[last])last--
  if(!rainFanIntersects(deck,east,level,south,height,dx[first],dz[first],dx[last],dz[last]))return
  const start=wallCrossing(deck,east,level,south,east+dx[first]*height,deck.maximum,south+dz[first]*height)
  const end=wallCrossing(deck,east,level,south,east+dx[last]*height,deck.maximum,south+dz[last]*height)
  if(start&&end){
    rays.open=0
    return
  }
  if(start||end){
    let lower=first,upper=last
    while(upper-lower>1){
      const middle=(lower+upper)>>1
      if(wallCrossing(deck,east,level,south,east+dx[middle]*height,deck.maximum,south+dz[middle]*height)===start)lower=middle
      else upper=middle
    }
    if(start)last=lower
    else first=upper
  }
  if(!start&&!end){first++;last--}
  for(let index=first;index<=last;index++){
    if(blocked[index])continue
    if(start||end||wallCrossing(deck,east,level,south,east+dx[index]*height,deck.maximum,south+dz[index]*height)){
      blocked[index]=1
      rays.open--
    }
  }
}

function wallRainBands(frame,east,level,south,walls=frame.walls){
  if(level>=walls.maximum)return null
  const rays=frame.wallRays??={dx:new Float64Array(wallRayCount),dz:new Float64Array(wallRayCount),
    blocked:new Uint8Array(wallRayCount)}
  if(rays.east!==rainfallWind.east||rays.south!==rainfallWind.south){
    rays.east=rainfallWind.east;rays.south=rainfallWind.south
    rays.left=rays.right=rays.near=rays.far=0
    for(let index=0;index<wallRayCount;index++){
      const slope=rainSlope(index/(wallRayCount-1))
      const dx=rays.dx[index]=-slope.east,dz=rays.dz[index]=-slope.south
      rays.left=Math.min(rays.left,dx);rays.right=Math.max(rays.right,dx)
      rays.near=Math.min(rays.near,dz);rays.far=Math.max(rays.far,dz)
    }
  }
  rays.open=wallRayCount
  rays.blocked.fill(0)
  wallRainMask(walls,east,level,south,rays)
  return rays.open===wallRayCount?null:rays
}

function rainProjection(){
  const slow=rainSlope(.5-rainBandOffset),fast=rainSlope(.5+rainBandOffset),center=rainSlope(.5)
  const first=rainSlope(0),last=rainSlope(1)
  return {windEast:rainfallWind.east,windSouth:rainfallWind.south,slow,fast,center,
    spread:Math.hypot(first.east-center.east,first.south-center.south),
    left:Math.min(0,first.east,last.east),right:Math.max(0,first.east,last.east),
    near:Math.min(0,first.south,last.south),far:Math.max(0,first.south,last.south)}
}

function bandCover(track,deck,point,east,level,south,cache){
  const shadow=cache.shadow??=rainShadow(deck,cache)
  point.x=east+shadow.east*level
  point.z=south+shadow.south*level
  return shelterAmount(track,roofDistance(shadowAtHeight(cache,deck,point,level),point))
}

function shiftedCover(track,shadow,point,east,level,south,rise,slopeX,slopeZ){
  point.x=east+shadow.east*level+(shadow.east-slopeX)*rise
  point.z=south+shadow.south*level+(shadow.south-slopeZ)*rise
  return shelterAmount(track,roofDistance(shadow,point))
}

function curvedCover(track,frame,deck,cache,east,level,south){
  const {center,slow,fast}=cache,{point}=frame
  const shadow=center.shadow??=rainShadow(deck,center)
  point.x=east+shadow.east*level
  point.z=south+shadow.south*level
  const margin=cache.spread*(deck.maximum-level)
  center.clipReach=(frame.walls?4:.85)+margin
  const local=shadowAtHeight(center,deck,point,level)
  const distance=roofDistance(local,point,true)
  if(distance<=-(frame.walls?4:.85)-margin)return 1
  const rays=frame.walls?wallRainBands(frame,east,level,south):null
  if(rays&&!rays.open)return 1
  if(distance>=1+margin)return rays?1-rays.open/wallRayCount:0
  const rise=(point.edgeHeight??(deck.minimum+deck.maximum)*.5)-level
  if(rays){
    const roof=cache.openRoof??={}
    roof.track=track;roof.local=local;roof.point=point;roof.rise=rise
    return 1-tunnelOpenRain(rays,east,level,south,roof)
  }
  const lower=shiftedCover(track,local,point,east,level,south,rise,slow.east,slow.south)
  const upper=shiftedCover(track,local,point,east,level,south,rise,fast.east,fast.south)
  return (8*shelterAmount(track,distance)+5*(lower+upper))/18
}

function projectedCover(track,frame,deck,east,level,south){
  const height=deck.maximum-level
  if(height<=0)return 0
  let cache=frame.projection
  if(!cache||cache.windEast!==rainfallWind.east||cache.windSouth!==rainfallWind.south)cache=frame.projection=rainProjection()
  if(east<deck.left-1+cache.left*height||east>deck.right+1+cache.right*height||
    south<deck.near-1+cache.near*height||south>deck.far+1+cache.far*height)return 0
  if(frame.walls||deck.arch)return curvedCover(track,frame,deck,cache,east,level,south)
  const middle=bandCover(track,deck,frame.point,east,level,south,cache.center)
  const slow=bandCover(track,deck,frame.point,east,level,south,cache.slow)
  const fast=bandCover(track,deck,frame.point,east,level,south,cache.fast)
  return (8*middle+5*(slow+fast))/18
}

export function rainShelter(route,progress,side=0,height=0){
  if(!Number.isFinite(progress+side+height))return 0
  const track=route.track??route
  const span=coveredSection(track,progress)
  if(!span)return 0
  const frame=rainFrame(route,span),deck=frame?.layers??frame?.rainTunnel
  if(!deck)return shelter(track,progress,side)
  const point=trackPosition(frame.path,progress,side,frame.point)
  return projectedCover(track,frame,deck,point.x,point.y+height,point.z)
}

function screenRainSteps(state,sim,frame){
  const elapsed=sim.clock-state.clock
  if(!(elapsed>0&&elapsed<=maxScreenInterval)||sim.started===false||state.started===false)return 0
  const speed=screenSpeed(sim)
  if(!Number.isFinite(state.speed+speed))return 0
  const distance=Math.hypot(sim.x-state.x,sim.z-state.z)
  const advance=Math.abs(stationDelta(sim.progress,state.progress,sim.path.track.length))
  if(advance>distance*1.7+1.5)return 0
  const rotation=sim.yaw-state.yaw
  if(distance>Math.max(state.speed,speed)*elapsed+1.5||
    Math.abs(sim.y-state.y)>distance*.4+.5||Math.cos(rotation)<.97)return 0
  state.sweepAngle=Math.atan2(Math.sin(rotation),Math.cos(rotation))
  const roll=state.surface.visor?0:(sim.roll||0)-(state.roll||0)
  const pitch=state.surface.visor?0:(sim.pitch||0)-(state.pitch||0)
  const heave=state.surface.visor?0:(sim.heave||0)-(state.heave||0)
  const incline=(sim.road?.grade||0)-(state.grade||0),bank=(sim.road?.bank||0)-(state.bank||0)
  const tilt=Math.hypot(roll,pitch)+Math.hypot(incline,bank)
  if(tilt>.25||Math.abs(heave)>.3)return 0
  const reach=distance+Math.abs(state.sweepAngle)*state.surface.radius+tilt*state.surface.extent+Math.abs(heave)+Math.abs(sim.y-state.y)
  if(reach<1e-7)return 0
  if(frame.walls){
    const wall=(sim.road?.width??sim.path.track.width)+4.6
    const offset=Math.max(Math.abs(state.side??0),Math.abs(sim.side??0))
    const drift=(Math.hypot(rainfallWind.east,rainfallWind.south)+.315)*8.8/rainFallBase
    if(offset+drift+1+sim.car.width>=wall)return Math.min(80,Math.ceil(reach/.2))
  }
  return Math.min(24,Math.ceil(reach/.64))
}

function rainSurface(screen,sample){
  const points=[],{profile,visorPoint}=screen
  if(sample||visorPoint||profile?.length===5){
    for(let row=0;row<5;row++)for(let column=0;column<5;column++){
      const across=column*.5-1,level=row*.25
      if(visorPoint){points.push(visorPoint(across*1.13,level*.936-.243));continue}
      if(sample){
        const [east,height,depth]=sample(across,level)
        points.push({center:{x:east,y:height,z:depth}})
      }else{
        const section=profile[row],east=section.z*across
        points.push({center:{x:east,y:section.x+east*east*(screen.camber?.[row]??0),z:section.y+section.w*across*across}})
      }
    }
    if(points.every(({center})=>Number.isFinite(center.x+center.y+center.z)))return {points,visor:!!visorPoint,size:5}
    points.length=0
  }
  if(screen.estimated){
    const {center,normal}=screen.points[0]
    const incline=-normal.y/normal.z
    for(const index of [2,0,4]){
      const height=index?screen.points[index].center.y:(screen.low+screen.high)*.5
      const depth=center.z+(height-center.y)*incline
      const width=screen.points[index+1].center.x
      for(const across of [-width,0,width])points.push({center:{x:across,y:height,z:depth}})
    }
    return {points,size:3}
  }
  for(const index of [2,0,4]){
    const left=screen.points[index],right=screen.points[index+1]
    points.push(left,{center:{x:(left.center.x+right.center.x)*.5,y:(left.center.y+right.center.y)*.5,z:(left.center.z+right.center.z)*.5}},right)
  }
  return {points,size:3}
}

function uniformRain(mean){
  return {mean,peak:mean,at(){return mean}}
}

const openRain=uniformRain(1)

function paneTangent(points,slot,step,index,last,out){
  if(index>0&&index<last){
    const before=points[slot-step].center,after=points[slot+step].center
    out.x=(after.x-before.x)*.5
    out.y=(after.y-before.y)*.5
    out.z=(after.z-before.z)*.5
    return
  }
  const direction=index===0?1:-1
  const current=points[slot].center,next=points[slot+direction*step].center,far=points[slot+2*direction*step].center
  out.x=direction*(4*next.x-3*current.x-far.x)*.25
  out.y=direction*(4*next.y-3*current.y-far.y)*.25
  out.z=direction*(4*next.z-3*current.z-far.z)*.25
}

function paneAreas(surface){
  const {points,size}=surface,last=size-1
  const vectors=new Float64Array(points.length*3),weights=new Float64Array(points.length)
  const span={},rise={}
  let total=0
  for(let slot=0;slot<points.length;slot++){
    const column=slot%size,row=Math.floor(slot/size)
    paneTangent(points,slot,1,column,last,span)
    paneTangent(points,slot,size,row,last,rise)
    const forward=span.x*rise.y-span.y*rise.x,sign=forward<0?-1:1
    const across=vectors[3*slot]=(rise.y*span.z-rise.z*span.y)*sign
    const up=vectors[3*slot+1]=(rise.z*span.x-rise.x*span.z)*sign
    const along=vectors[3*slot+2]=forward*sign
    weights[slot]=Math.hypot(across,up,along)
    total+=weights[slot]
  }
  if(total<1e-8){
    for(let row=0;row<size;row++)for(let column=0;column<size;column++){
      weights[row*size+column]=(column===0||column===last ? .5:1)*(row===0||row===last ? .5:1)
    }
    total=last*last
  }
  return {vectors,weights,total}
}

function sampledRainSurface(car,sample){
  let surface=rainSamples.get(sample)
  if(!surface){
    surface=rainSurface(estimatedScreen(car),sample)
    rainSamples.set(sample,surface)
  }
  return surface
}

function rainField(size){
  const levels=new Float64Array(size*size),last=size-1
  return {levels,mean:0,peak:0,at(across,level){
    const horizontal=clamp(.5+across*.5)*last,vertical=clamp(level)*last
    const column=Math.min(last-1,Math.floor(horizontal)),row=Math.min(last-1,Math.floor(vertical))
    const lower=row*size+column,upper=lower+size,fraction=horizontal-column
    const bottom=levels[lower]+(levels[lower+1]-levels[lower])*fraction
    const top=levels[upper]+(levels[upper+1]-levels[upper])*fraction
    return bottom+(top-bottom)*(vertical-row)
  }}
}

function sweptCover(track,frame,deck,east,level,south,dx,dy,dz,part,angle){
  if(!angle)return projectedCover(track,frame,deck,east+dx*part,level+dy*part,south+dz*part)
  const bow=part*(1-part),curve=angle*angle/12
  const along=part+arcShift(part,curve),across=.5*angle*bow*(1+curve*bow)
  return projectedCover(track,frame,deck,east+dx*along-dz*across,level+dy*part,south+dz*along+dx*across)
}

function sweptTunnelCover(track,frame,deck,east,level,south,prior,base,steps,first,previous,angle){
  const dx=prior[base]-east,dy=prior[base+2]-level,dz=prior[base+1]-south
  const refinements=steps<=1?8:steps<=2?7:steps<=4?6:steps<=8?5:4
  let sum=0
  for(let index=0;index<steps;index++){
    const end=index+1
    const last=end===steps?previous:sweptCover(track,frame,deck,east,level,south,dx,dy,dz,end/steps,angle)
    let area=(first+last)*.5
    if(Math.abs(last-first)>.2){
      let low=index,high=end,lower=first,upper=last
      for(let pass=0;pass<refinements;pass++){
        const middle=(low+high)*.5
        const sample=sweptCover(track,frame,deck,east,level,south,dx,dy,dz,middle/steps,angle)
        area+=(sample-(lower+upper)*.5)*(high-low)*.5
        if(Math.abs(sample-lower)>Math.abs(upper-sample)){high=middle;upper=sample}
        else{low=middle;lower=sample}
      }
    }
    sum+=area;first=last
  }
  return sum
}

export function windscreenRain(sim,sample){
  const {path,car,progress,side}=sim,track=path?.track
  const span=track&&Number.isFinite(progress)?coveredSection(track,progress):null
  if(!span||!car||!Number.isFinite(sim.x+sim.y+sim.z+sim.yaw)){
    const prior=screenRain.get(sim)
    if(prior)prior.frame=null
    return span?uniformRain(1-shelter(track,progress,side)):openRain
  }
  const frame=rainFrame(path,span),deck=frame?.layers??frame?.rainTunnel
  if(!deck)return uniformRain(1-shelter(track,progress,side))
  const state=rainState(sim)
  if(!state.glass&&(!(car.width>0)||!(car.height>0)||car.type!=='F'&&!(car.base>0)))return uniformRain(1-shelter(track,progress,side))
  const screen=sample?sampledRainSurface(car,sample):contactScreen(state,sim)
  const changed=state.screen!==screen
  const continuous=!changed&&state.frame===frame.reference
  const sameWind=state.windEast===rainfallWind.east&&state.windSouth===rainfallWind.south
  const sameFlow=state.longitudinal===sim.speed&&state.lateral===sim.lat&&state.turn===sim.yawRate&&sameSuspension(state,sim)
  const repeat=continuous&&state.clock===sim.clock&&samePose(state,sim)
  if(continuous&&sameWind&&sameFlow&&(repeat||!state.steps&&samePose(state,sim))){
    state.clock=sim.clock;state.speed=screenSpeed(sim);state.started=sim.started
    return state.field
  }
  const steps=repeat?state.steps:continuous?screenRainSteps(state,sim,frame):0
  if(changed){
    state.surface=sample?screen:rainSurface(screen)
    state.surface.areas??=paneAreas(state.surface)
    state.surface.radius??=Math.max(...state.surface.points.map(({center})=>Math.hypot(center.x,center.z)))
    state.surface.extent??=Math.max(...state.surface.points.map(({center})=>Math.hypot(center.x,center.y,center.z)))
    state.field=rainField(state.surface.size)
    state.points=new Float64Array(state.surface.points.length*3)
    state.previous=new Float64Array(state.points.length)
    state.tunnelCover=null
  }else if(!repeat){
    const prior=state.points
    state.points=state.previous
    state.previous=prior
  }
  const {points,field,surface}=state,{vectors,weights,total}=surface.areas
  if(!repeat)positionScreen(sim,state,surface,Math.sin(sim.yaw),Math.cos(sim.yaw))
  const tunnelCover=frame.walls?(state.tunnelCover??=new Float64Array(surface.points.length)):null
  state.screen=screen
  const movement=screenKinematics(sim,state)
  const windX=rainfallWind.east,windZ=rainfallWind.south
  movement.across-=projectScreen(state.right,windX,-meanRainFall,windZ)
  movement.up-=projectScreen(state.up,windX,-meanRainFall,windZ)
  movement.forward-=projectScreen(state.forward,windX,-meanRainFall,windZ)
  let areaMean=0,peak=0,flux=0,exposed=0
  let leftArea=0,leftWetArea=0,leftFlux=0,leftExposed=0
  const middle=(surface.size-1)*.5
  for(let base=0;base<points.length;base+=3){
    const east=points[base],south=points[base+1],level=points[base+2]
    if(!Number.isFinite(east+south+level)){
      state.screen=null
      return uniformRain(1-shelter(track,progress,side))
    }
    const slot=base/3
    if(!repeat||!sameWind){
      const prior=state.previous
      let cover=0
      if(tunnelCover){
        const current=projectedCover(track,frame,deck,east,level,south)
        if(steps){
          const previous=sameWind&&!repeat?tunnelCover[slot]:projectedCover(track,frame,deck,prior[base],prior[base+2],prior[base+1])
          cover=sweptTunnelCover(track,frame,deck,east,level,south,prior,base,steps,current,previous,state.sweepAngle)
        }else cover=current
        tunnelCover[slot]=current
      }else if(!steps)cover=projectedCover(track,frame,deck,east,level,south)
      else for(let index=0;index<steps;index++){
        const back=(index+.5)/steps
        cover+=sweptCover(track,frame,deck,east,level,south,prior[base]-east,prior[base+2]-level,prior[base+1]-south,back,state.sweepAngle)
      }
      field.levels[slot]=clamp(1-cover/Math.max(1,steps))
    }
    const local=field.levels[slot]
    const center=surface.points[slot].center
    const impact=Math.max(0,surfaceRate(movement,center,vectors[base],vectors[base+1],vectors[base+2]))
    flux+=impact;exposed+=impact*local
    const column=slot%surface.size
    if(column<=middle){
      const share=column===middle?.5:1
      leftArea+=weights[slot]*share
      leftWetArea+=weights[slot]*share*local
      leftFlux+=impact*share
      leftExposed+=impact*share*local
    }
    peak=Math.max(peak,local)
    areaMean+=local*weights[slot]
  }
  recordPose(state,sim)
  state.clock=sim.clock;state.speed=screenSpeed(sim);state.started=sim.started;state.steps=steps
  state.frame=frame.reference
  state.longitudinal=sim.speed;state.lateral=sim.lat;state.turn=sim.yawRate
  state.windEast=rainfallWind.east;state.windSouth=rainfallWind.south
  field.mean=Math.min(peak,flux>1e-8?exposed/flux:areaMean/total);field.peak=peak
  const byFlow=flux>1e-8
  const left=byFlow?leftFlux:leftArea,right=(byFlow?flux:total)-left
  const wetLeft=byFlow?leftExposed:leftWetArea,wetRight=(byFlow?exposed:areaMean)-wetLeft
  field.leftShare=clamp(left/(left+right))
  field.leftExposure=left>1e-12?clamp(wetLeft/left,0,peak):0
  field.rightExposure=right>1e-12?clamp(wetRight/right,0,peak):0
  return field
}

export function windscreenExposure(sim){
  return windscreenRain(sim).mean
}

export {filmOffset,filmHeading,shoulderOffset,shoulderWeight,waterRadius}
