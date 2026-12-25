import assert from 'node:assert/strict'
import {tracks,route} from '../catalog.js'
import {chaseLimit,chaseDistance,chaseYaw,chaseFraming,chaseRatio,chaseSpeedFov,chaseAim,photoClearance} from '../chase-camera.js'
import {PerspectiveCamera,Vector3} from 'three'
import {railInset} from '../surface.js'
import {roadFrame} from '../road-frame.js'

function cornerHeading(side,speed,hydro=0,frequency=60,steady=false){
  const path={step:2,get(index){
    const yaw=side*index*.16
    return {rx:Math.cos(yaw),rz:Math.sin(yaw),yaw}
  }}
  const sim={path,road:path.get(0),progress:0,speed,yaw:0,yawRate:0,lat:0,clock:0,wheels:[{hydro},{hydro}]}
  let angle=chaseYaw(0,sim,0,steady)
  for(let frame=1;frame<=frequency;frame++){
    sim.clock=frame/frequency
    const next=chaseYaw(angle,sim,1/frequency,steady)
    assert.ok((next-angle)*side>=-1e-10&&Math.abs(next-angle)*frequency<.35)
    angle=next
  }
  return angle
}
const hairpin=cornerHeading(1,9)
assert.ok(hairpin>.02&&hairpin<.035)
assert.ok(Math.abs(hairpin+cornerHeading(-1,9))<1e-10)
for(const frequency of [30,120])assert.ok(Math.abs(hairpin-cornerHeading(1,9,0,frequency))<1e-10)
assert.ok(cornerHeading(1,9,.36)<hairpin*.2)
assert.equal(cornerHeading(1,9,0,60,true),0)
assert.equal(cornerHeading(1,0),0)

function lowSpeedTurn(speed,rate,lateral,frequency=60){
  const path={step:2,get(index){
    const yaw=rate*index*2/Math.max(.1,speed)
    return {rx:Math.cos(yaw),rz:Math.sin(yaw),yaw}
  }}
  const sim={path,road:path.get(0),progress:0,speed,yaw:0,yawRate:rate,lat:lateral,clock:0}
  let angle=chaseYaw(0,sim,0)
  for(let frame=1;frame<=frequency;frame++){
    sim.clock=frame/frequency
    sim.progress=speed*sim.clock
    sim.yaw=rate*sim.clock
    sim.road=path.get(sim.progress/path.step)
    angle=chaseYaw(angle,sim,1/frequency)
  }
  return angle-sim.yaw
}
const uTurn=lowSpeedTurn(2,1.4,1.2)
assert.ok(Math.abs(uTurn)<.105,`low speed turn preview ${uTurn}`)
assert.ok(Math.abs(uTurn)>0.025)
assert.ok(Math.abs(lowSpeedTurn(9,1.4,2.5))<.1)

function impactYawRecovery(frequency,side,speed){
  const sim={speed,yaw:0,yawRate:side*1.2,lat:0,clock:0,progress:0,impact:1}
  const reference={...sim}
  let angle=chaseYaw(0,sim,0),neutral=chaseYaw(0,reference,0,true)
  let previous=0
  for(let tick=1;tick<=frequency;tick++){
    sim.clock=tick/frequency
    sim.impact=Math.max(0,1-sim.clock*3)
    sim.progress=speed*sim.clock
    sim.yaw=sim.yawRate*sim.clock
    Object.assign(reference,sim)
    angle=chaseYaw(angle,sim,1/frequency)
    neutral=chaseYaw(neutral,reference,1/frequency,true)
    const lead=side*(angle-neutral)
    assert.ok(lead>=previous-1e-9&&lead-previous<.38/frequency)
    if(sim.impact>=.65||speed===0)assert.ok(Math.abs(lead)<1e-9)
    if(sim.impact>=.6)assert.ok(Math.abs(lead)<.00025)
    previous=lead
  }
  if(speed>0)assert.ok(previous>.06&&previous<.085)
}
for(const frequency of [30,60,120])for(const side of [-1,1]){
  impactYawRecovery(frequency,side,0)
  impactYawRecovery(frequency,side,2)
}

function steeringReversal(side,frequency){
  const sim={speed:36,yaw:side*3.05,clock:0,lat:0,yawRate:0,progress:0}
  const initial=sim.yaw
  let angle=chaseYaw(initial,sim,0),priorRate=0,unwrapped=initial
  for(let tick=1;tick<=frequency*2;tick++){
    sim.clock=tick/frequency
    sim.progress=sim.clock*sim.speed
    sim.yawRate=side*(tick<=frequency*.5?7:tick<=frequency?-7:0)
    sim.lat=sim.yawRate*.8
    unwrapped+=sim.yawRate/frequency
    sim.yaw=Math.atan2(Math.sin(unwrapped),Math.cos(unwrapped))
    const next=chaseYaw(angle,sim,1/frequency)
    const rate=(next-angle)*frequency
    assert.ok(Math.abs(rate)<=9+1e-8&&Math.abs(rate-priorRate)*frequency<63,`yaw reversal ${rate} after ${priorRate}`)
    if(tick<=frequency*.5)assert.ok(rate*side>=0)
    priorRate=rate
    angle=next
  }
  assert.ok(Math.abs(angle-initial)<.002)
  return angle
}
for(const frequency of [30,60,120])assert.ok(Math.abs(steeringReversal(1,frequency)+steeringReversal(-1,frequency))<1e-8)
const dropped={clock:0,progress:0,speed:115,yaw:0,yawRate:.8}
chaseYaw(0,dropped,0)
Object.assign(dropped,{clock:.2,progress:23,yaw:.16})
const recovered=chaseYaw(0,dropped,.2)
assert.ok(recovered>0&&recovered<dropped.yaw)
dropped.progress+=50
dropped.clock+=.01
dropped.yaw=1.5
assert.equal(chaseYaw(recovered,dropped,.01),dropped.yaw)

function pitchAt(speed,crest=false,hydro=0,distance=6.85,steady=false){
  const path={step:1,track:{id:'US8',width:6,length:800},get(index){
    const beyond=crest&&index>4
    return {x:0,y:beyond?-.17*(index-4):0,z:-index,rx:1,rz:0,yaw:0,grade:beyond?-.17:0,bank:0,width:6,curve:0}
  }}
  const sim={path,road:path.get(0),index:0,x:0,y:0,z:0,side:0,progress:0,speed,yaw:0,yawRate:0,lat:0,clock:0,
    wheels:[{hydro},{hydro}],car:{width:1.9,length:4.4,height:1.3},settings:{cam:0,wet:hydro>0}}
  const view=new PerspectiveCamera(64,16/9,.06,2600)
  const ratio=chaseRatio(distance,6.85)
  chaseYaw(0,sim,0,steady)
  chaseFraming(sim,view,{forward:0,right:0},6.85,distance,2.42,7*ratio**3+.05*(1-ratio),0,-1,1/60)
  const direction=view.getWorldDirection(new Vector3())
  assert.ok(Number.isFinite(direction.y)&&view.fov<=105)
  return -direction.y
}
assert.ok(pitchAt(80)<pitchAt(0)-.01)
assert.equal(pitchAt(80,true),pitchAt(0,true))
assert.equal(pitchAt(80,false,.45),pitchAt(0))
assert.equal(pitchAt(80,false,0,6.85,true),pitchAt(0))
assert.ok(Math.abs(pitchAt(80,false,0,.5)-pitchAt(0,false,0,.5))<.001)

function brakingAtSeam(frequency){
  const path={step:1,track:{id:'US8',width:6,length:800},get(index){
    return {x:0,y:0,z:-index,rx:1,rz:0,yaw:0,grade:0,bank:0,width:6,curve:0}
  }}
  const sim={path,road:path.get(0),index:0,x:0,y:0,z:0,side:0,progress:0,speed:80,yaw:0,yawRate:0,lat:0,clock:0,
    car:{width:1.9,length:4.4,height:1.3},settings:{cam:0}}
  const contact={deckHeight(row,east,south,base){return base+(south<=-11.5&&south>=-15?.23:0)}}
  const view=new PerspectiveCamera(64,16/9,.06,2600),direction=new Vector3()
  const elapsed=1/frequency
  let previous,largest=0
  for(let tick=0;tick<=frequency*2;tick++){
    sim.clock=tick*elapsed
    sim.accel=sim.clock<1?-34:0
    sim.speed=sim.clock<1?80-34*sim.clock:0
    sim.brake=1
    sim.progress+=tick?sim.speed*elapsed:0
    sim.index=Math.floor(sim.progress)
    sim.z=-sim.progress
    sim.road=path.get(sim.progress)
    view.fov=64+chaseSpeedFov(sim.speed)
    chaseYaw(0,sim,elapsed)
    chaseFraming(sim,view,{forward:0,right:0},6.85,6.85,2.42,7,0,-1,elapsed,null,null,contact)
    const pitch=-view.getWorldDirection(direction).y
    if(tick>0)largest=Math.max(largest,Math.abs(previous-pitch)*frequency)
    previous=pitch
  }
  assert.ok(largest<.45,`seam or braking pitch rate ${largest} at ${frequency}Hz`)
  assert.ok(Math.abs(previous-pitchAt(0))<.00001)
}
for(const frequency of [30,60,120])brakingAtSeam(frequency)

function reverseStopAndLaunch(frequency){
  const sim={clock:0,yaw:0,yawRate:0,lat:0,speed:-5,reversing:true,reverseCoast:false,reverseTime:.75}
  const elapsed=1/frequency
  let ahead=chaseAim(7,sim,elapsed),heading=chaseYaw(0,sim,0)
  assert.ok(ahead<1.5)
  for(let tick=1;tick<=frequency*2;tick++){
    sim.clock=tick*elapsed
    sim.speed=Math.min(0,-5+10*sim.clock)+Math.max(0,sim.clock-1)*7
    sim.reversing=sim.clock<.5
    sim.reverseTime=sim.reversing ? .75 : 0
    sim.throttle=sim.clock>=1?1:0
    sim.yawRate=sim.speed*.09
    sim.yaw+=sim.yawRate*elapsed
    const next=chaseAim(7,sim,elapsed)
    const angle=chaseYaw(heading,sim,elapsed)
    assert.ok(next>=ahead-1e-8&&next<=ahead+22.4*elapsed+1e-8)
    assert.ok(Math.abs(angle-heading)<elapsed)
    if(tick===frequency/2){
      assert.equal(chaseAim(7,sim,0),next)
      assert.equal(chaseYaw(angle,sim,0),angle)
    }
    if(sim.clock>=.5&&sim.clock<=.65)assert.ok(next<5.1)
    ahead=next;heading=angle
  }
  assert.equal(ahead,7)
}
for(const frequency of [30,60,120])reverseStopAndLaunch(frequency)

function kerbAndImpact(frequency,side){
  const elapsed=1/frequency
  const path={step:1,track:{id:'US8',width:6,length:800},get(index){
    return {x:0,y:0,z:-index,rx:1,rz:0,yaw:0,grade:0,bank:0,width:6,curve:0}
  }}
  const sim={path,speed:18,yaw:0,yawRate:0,lat:0,clock:0,x:0,y:0,z:0,side:0,index:0,progress:0,impact:0,
    car:{width:1.9,length:4.4,height:1.3},settings:{cam:0}}
  const contact={surfaceHeight(row,east,south,base){
    const station=-south
    return base+(station>=0&&station<12&&station%2<1?.14:0)
  }}
  const view=new PerspectiveCamera(64,16/9,.06,2600)
  let heading=0,previousHeight=2.42,maxStep=0,maxRise=0
  function render(delta){
    heading=chaseYaw(heading,sim,delta)
    view.fov=64
    chaseFraming(sim,view,{forward:0,right:0},6.85,6.85,2.42,7,Math.sin(heading),-Math.cos(heading),delta,null,null,contact)
  }
  for(let tick=0;tick<=frequency*3;tick++){
    sim.clock=tick*elapsed
    sim.progress=sim.clock*sim.speed
    sim.index=Math.floor(sim.progress)
    sim.z=-sim.progress
    sim.road=path.get(sim.progress)
    if(tick>=frequency*2){
      sim.impact=Math.max(0,1-3*(sim.clock-2))
      sim.lat=side*Math.max(0,12-42*(sim.clock-2))
    }
    render(elapsed)
    const height=view.position.y
    assert.ok(height>2.3)
    maxStep=Math.max(maxStep,Math.abs(height-previousHeight))
    maxRise=Math.max(maxRise,height-2.42)
    previousHeight=height
    if(tick===frequency){
      render(0)
      assert.equal(view.position.y,height)
      render(elapsed)
      assert.equal(view.position.y,height)
    }
    if(sim.impact>.65)assert.equal(heading,0)
    if(tick===frequency*2)assert.ok(Math.abs(height-2.42)<.001)
    assert.ok(Math.abs(heading)<.04)
  }
  assert.ok(maxRise>.005&&maxRise<.07,`kerb rise ${maxRise} at ${frequency}Hz`)
  assert.ok(maxStep<.04,`kerb step ${maxStep} at ${frequency}Hz`)
  assert.ok(Math.abs(heading)<.0002)
}
for(const frequency of [30,60,120])for(const side of [-1,1])kerbAndImpact(frequency,side)

function collisionReverse(frequency){
  const path={step:1,track:{id:'US8',width:6,length:800},get(index){
    return {x:0,y:0,z:-index,rx:1,rz:0,yaw:0,grade:0,bank:0,width:6,curve:0}
  }}
  const sim={path,road:path.get(0),index:0,x:0,y:0,z:0,side:0,progress:0,speed:-6,yaw:0,yawRate:0,lat:0,
    clock:0,impact:0,reversing:true,reverseCoast:false,reverseTime:.8,
    car:{width:2,length:5,height:1.6,base:3.2},settings:{cam:0}}
  const view=new PerspectiveCamera(64,16/9,.06,2600),elapsed=1/frequency,frame={forward:0,right:0}
  const direction=new Vector3()
  let previousDown=0,initialPitch=0,maximumRate=0
  for(let tick=0;tick<=frequency;tick++){
    sim.clock=tick*elapsed
    if(tick===1)Object.assign(sim,{reversing:false,reverseTime:0,speed:0,impact:1})
    else sim.impact=Math.max(0,sim.impact-3*elapsed)
    sim.progress+=sim.speed*elapsed
    sim.index=Math.floor(sim.progress)
    sim.z=-sim.progress
    sim.road=path.get(sim.progress)
    chaseYaw(0,sim,elapsed)
    view.fov=64
    const ahead=chaseAim(7,sim,elapsed)
    chaseFraming(sim,view,frame,6.85,6.85,2.42,ahead,0,-1,elapsed)
    const down=-Math.asin(view.getWorldDirection(direction).y)
    if(tick)maximumRate=Math.max(maximumRate,(previousDown-down)*frequency)
    else initialPitch=down
    previousDown=down
  }
  assert.ok(initialPitch-previousDown>.12)
  assert.ok(maximumRate<.53,`reverse collision pitch rate ${maximumRate} at ${frequency}Hz`)
}
for(const frequency of [30,60,120])collisionReverse(frequency)

function narrowingBend(side,direction){
  const radius=24,back=10.5
  const path={step:1,track:{id:'US9',width:6,length:800},get(index){
    const angle=side*index/radius
    const rx=Math.cos(angle),rz=Math.sin(angle)
    const inset=-3.48+Math.max(0,Math.min(4,index*direction-17))
    return {x:side*radius*(1-rx),z:-side*radius*rz,rx,rz,width:6,
      railInsetLeft:side<0?inset:0,railInsetRight:side>0?inset:0}
  }}
  const position={x:11*side,z:0}
  const guide=path.get(direction*20)
  const dx=position.x-guide.x-side*guide.rx*12,dz=position.z-guide.z-side*guide.rz*12
  const reach=Math.hypot(dx,dz)
  const east=dx/reach,south=dz/reach
  const limit=chaseLimit(path,0,position,east,south,back)
  assert.ok(limit>8&&limit<=reach-.56+1e-8,`narrowing bend ${side}/${direction} arm ${limit}, guide at ${reach}`)
  assert.equal(chaseLimit(path,0,position,0,-direction,back),back)
  return limit
}
const innerLimit=narrowingBend(1,1)
for(const side of [-1,1])for(const direction of [-1,1])assert.ok(Math.abs(narrowingBend(side,direction)-innerLimit)<1e-8)

const straight={step:3,get:index=>({x:0,z:-3*index,rx:1,rz:0,width:6,railInsetLeft:2,railInsetRight:4})}
for(const side of [-1,1]){
  const offset=side<0?9.52:7.52
  const position={x:side*(offset-2),z:.25}
  assert.ok(Math.abs(chaseLimit(straight,0,position,-side,0,6.85)-(2-.41-.15))<1e-8)
  assert.equal(chaseLimit(straight,0,position,0,-1,6.85),6.85)
  assert.equal(chaseLimit(straight,0,position,side,0,6.85),6.85)
}
assert.equal(chaseDistance(6.85,1.55,0),1.55)
const photo=new PerspectiveCamera(32,16/9,.06,2600)
for(const side of [-1,1]){
  const center=new Vector3(side*(side<0?7.52:5.52),.7,.25)
  const sim={index:0,path:straight,x:center.x,y:0,z:center.z}
  photo.position.copy(center).add(new Vector3(side*8,1,0))
  photoClearance(sim,photo,center)
  assert.ok(Math.abs(photo.position.x-center.x)<1.45&&photo.position.y>8)
  assert.ok(Math.abs(photo.position.distanceTo(center)-Math.sqrt(65))<1e-8)
  const clear=center.clone().add(new Vector3(-side*4,1,0))
  photo.position.copy(clear)
  photoClearance(sim,photo,center)
  assert.ok(photo.position.equals(clear))
  assert.equal(photo.fov,32)
}
const ridge={step:1,track:{id:'US8',length:800,width:6},get:index=>({x:0,y:Math.max(0,1.25-Math.abs(Math.abs(index)-6)*.25),z:-index,rx:1,rz:0,bank:0,width:6})}
const ridgeSim={index:0,progress:0,path:ridge,road:ridge.get(0),x:0,y:0,z:0,side:0}
const subject=new Vector3(0,.65,0)
for(const direction of [-1,1]){
  for(const rise of [0,.2]){
    photo.position.set(0,.95,12*direction)
    const arm=photo.position.distanceTo(subject)
    photoClearance(ridgeSim,photo,subject,{surfaceHeight:(row,east,south,base)=>base+rise})
    const slope=(photo.position.y-subject.y)/Math.abs(photo.position.z)
    assert.ok(subject.y+6*slope>=1.25+rise+.05)
    assert.ok(Math.abs(photo.position.distanceTo(subject)-arm)<1e-8)
    assert.equal(photo.fov,32)
  }
  const clear=new Vector3(0,3,12*direction)
  photo.position.copy(clear)
  photoClearance(ridgeSim,photo,subject)
  assert.ok(photo.position.equals(clear))
}
const tunnel=route(tracks.find(track=>track.id==='MC'))
function driveThrough(path,speed,feature,high=false){
  let center=0
  for(let index=1;index<path.count;index++)if(feature(path,index)>feature(path,center))center=index
  const sim={path,speed,clock:0,side:0,lat:0,settings:{cam:high?2:0},car:{width:1.9,length:4.4,height:1.3}}
  const back=high?10.5:6.85
  const view=new PerspectiveCamera(64,16/9,.06,2600)
  const frame={},previous=new Vector3(),direction=new Vector3()
  let angle,arm=Infinity,largest=0
  const elapsed=1/60
  function render(delta){
    angle=chaseYaw(angle,sim,delta)
    const east=Math.sin(angle),south=-Math.cos(angle)
    roadFrame(sim.road,angle,frame)
    view.fov=(high?59:64)+chaseSpeedFov(speed)
    const limit=chaseLimit(path,sim.index,sim,east,south,back,view)
    arm=chaseDistance(arm,limit,delta,sim,view,back)
    const ratio=chaseRatio(arm,back)
    chaseFraming(sim,view,frame,back,arm,high?4.98:2.42,(high?9:7)*ratio**3+.05*(1-ratio),east,south,delta)
    view.getWorldDirection(direction)
  }
  for(let tick=0;tick<=120;tick++){
    sim.clock=tick*elapsed
    sim.progress=center*path.step+speed*(tick-60)*elapsed
    const station=sim.progress/path.step
    sim.index=Math.floor(station)
    const current=path.get(sim.index),next=path.get(sim.index+1)
    const road={}
    for(const key of ['x','y','z','rx','rz','bank','curve','grade','width'])road[key]=current[key]+(next[key]-current[key])*(station-sim.index)
    road.yaw=Math.atan2(road.rz,road.rx)
    Object.assign(sim,{road,x:road.x,y:road.y,z:road.z,yaw:road.yaw,yawRate:road.curve*speed})
    render(elapsed)
    if(tick>0)largest=Math.max(largest,previous.angleTo(direction))
    previous.copy(direction)
    if(tick===60){
      render(0)
      assert.ok(direction.distanceTo(previous)<1e-8)
      render(elapsed)
      assert.ok(direction.distanceTo(previous)<1e-8)
    }
  }
  assert.ok(largest<.06,`${path.track.id} frame rotation ${largest}`)
}
driveThrough(tunnel,9,(path,index)=>Math.abs(path.get(index).curve))
for(const station of [1575,1815])driveThrough(tunnel,53,(path,index)=>-Math.abs(index*path.step-station),true)
driveThrough(route(tracks.find(track=>track.id==='BE')),68,(path,index)=>path.get(index-2).grade-path.get(index+2).grade)
const monza=route(tracks.find(track=>track.id==='IT'))
for(const station of [1611,4389]){
  const index=Math.round(station/monza.step),point=monza.get(index)
  for(const quality of [.8,1])for(const side of [-1,1]){
    const offset=side*.118
    const sim={path:monza,index,progress:index*monza.step,road:point,x:point.x+offset*point.rx,y:point.y,z:point.z+offset*point.rz,
      side:offset,settings:{quality,cam:2},car:{width:1.94,length:4.8,height:1.45},yaw:point.yaw,clock:0,speed:0}
    const bottom=quality>.8?5.951-.072/2:6.53-.71/2
    const center=new Vector3(sim.x,sim.y+.7,sim.z)
    for(const aspect of [16/9,32/9]){
      const camera=new PerspectiveCamera(59,aspect,.08,2600)
      const halfHeight=camera.near*Math.tan(105*Math.PI/360)
      const margin=Math.max(.3,Math.hypot(camera.near,halfHeight,halfHeight*aspect)+.04)
      camera.position.copy(center).add(new Vector3(0,12,0))
      photoClearance(sim,camera,center)
      assert.ok(Math.abs(camera.position.y+margin-point.y-bottom)<1e-7,`Monza ${station} photo ${quality} ${aspect}`)
      camera.fov=59
      chaseFraming(sim,camera,roadFrame(point,sim.yaw,{}),10.5,1.1,4.98,.05,point.rz,-point.rx,1/60)
      assert.ok(camera.position.y>point.y+5&&camera.position.y+margin<=point.y+bottom+1e-7,`Monza ${station} chase ${quality} ${aspect}`)
    }
  }
}
const station=Math.round(1695/tunnel.step),road=tunnel.get(station)
const center=new Vector3(road.x,road.y+.7,road.z)
photo.position.copy(center).add(new Vector3(0,14,0))
photoClearance({index:station,progress:1695,path:tunnel,road,side:0,x:road.x,y:road.y,z:road.z},photo,center)
assert.ok(photo.position.y>road.y+2&&photo.position.y<road.y+7.5)
assert.ok(photo.fov>32&&photo.fov<=105)
for(const frequency of [30,60,120]){
  let back=1.55
  for(let frame=0;frame<frequency;frame++){
    const next=chaseDistance(back,6.85,1/frequency)
    assert.ok(next>=back&&next<=back+9/frequency+1e-8)
    back=next
  }
  assert.ok(Math.abs(back-(6.85-1.8*Math.exp(-5*(1-3.5/9))))<1e-8)
}
let cases=0
for(const track of tracks){
  const path=route(track)
  for(let index=0;index<path.count;index+=7){
    const point=path.get(index)
    for(const side of [-1,1]){
      const lateral=side*(point.width+5.52-railInset(point,side)-2.6)
      const position={x:point.x+point.rx*lateral,z:point.z+point.rz*lateral}
      for(const length of [6.85,10.5]){
        const limit=chaseLimit(path,index,position,-side*point.rx,-side*point.rz,length)
        assert.ok(limit>=0&&limit<=2.041,`${track.id} ${index} ${side} ${limit}`)
        cases++
      }
    }
  }
}
console.log(cases,'wall approaches across',tracks.length,'tracks')
