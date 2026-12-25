import assert from 'node:assert/strict'
import {adjacentDuringPass,firstOverlap,samplePlayerAcceleration,cuttingIn,followingPace,oncomingLimit,blockedQueueLane,longitudinalOverhang,trafficLength,cityPreviewEnd,outwardDrift,parallelWallAllowance,taperEntry,lanePreviewStation,laneScale,slowApproachDistance,lateralOverhang,longitudinalReach,speedInLane,openRecoveryLane,recoveryLaneGap,recoverySweep,rejoinConflict,movingInLane,lappingHeading} from '../race-traffic-geometry.js'
import {Drive,wallClearance} from '../drive.js'
import {cars,route,tracks} from '../catalog.js'

for(const direction of [-1,1]){
  const curve=direction/30
  const inner=laneScale(curve,direction*3),outer=laneScale(curve,-direction*3)
  assert.equal(inner,.9)
  assert.equal(outer,1.1)
  const fast={speed:36,scale:inner}
  assert.ok(Math.abs(speedInLane(fast,outer)-44)<1e-10)
  assert.ok(Math.abs(speedInLane({speed:44,scale:outer},inner)-36)<1e-10)
  assert.equal(speedInLane(fast,inner),36)
  for(const turns of [-2,-1,0,1,2]){
    const heading=turns*2*Math.PI+direction*.45
    assert.equal(movingInLane({speed:7,heading}),true)
    assert.equal(lappingHeading({heading}),false)
    assert.equal(movingInLane({speed:7,heading:heading+Math.PI}),false)
    assert.equal(movingInLane({speed:.2,heading}),false)
  }
}

// Under a local caution the AI must queue behind a slow player
// in a different lane regardless of yaw wrap.
const path=route(tracks.find(track=>track.id==='IT'))
for(const wet of [false,true]){
  const run=turns=>{
    const sim=new Drive(path,cars[15],{race:true,raceLaps:4,rivalsCount:1,wet})
    const road=path.get(Math.floor(144/path.step)),rival=sim.rivals[0]
    Object.assign(sim,{clock:23,progress:path.track.length+144,road,side:2,speed:6,yaw:road.yaw+turns*2*Math.PI,lat:0})
    Object.assign(rival,{distance:path.track.length+131,side:-2,speed:18,plan:0})
    sim.cautionAt=()=> 'yellow'
    sim.updateOpponents(1/120)
    return rival
  }
  const normal=run(0)
  assert.ok(normal.speed<18,'caution keeps the queue behind a slow player')
  for(const turns of [-2,1]){
    const wrapped=run(turns)
    assert.ok(Math.abs(normal.speed-wrapped.speed)<1e-9)
    assert.ok(Math.abs(normal.side-wrapped.side)<1e-9)
  }
}

// A repositioned leader in the last slot must already be visible to the
// first driver's planning callback with its current yaw and lane scale.
for(const wet of [false,true]){
  const sim=new Drive(path,cars[15],{race:true,raceLaps:4,rivalsCount:2,wet})
  const [first,last]=sim.rivals
  sim.clock=12
  sim.progress=650
  Object.assign(first,{distance:120,speed:18,side:2,sideSpeed:.4,plan:0})
  Object.assign(last,{distance:134,speed:8,side:-2,heading:2*Math.PI,headingCos:-1,sampledHeading:Math.PI,scale:.55})
  let observed=false
  sim.cautionAt=station=>{
    if(station===134){
      assert.equal(first.planningVelocity,.4,'later driver still reads the start-of-step lane change')
      assert.equal(first.planningUntil,0)
      assert.equal(first.planningCorner,0)
      assert.notEqual(first.sideSpeed,.4,'steering has already advanced in the first slot')
    }
    if(station===120){
      observed=true
      assert.equal(last.roadDistance,134)
      assert.equal(last.scale,laneScale(last.road.curve,last.side))
      assert.equal(movingInLane(last),true)
    }
    return 'yellow'
  }
  sim.updateOpponents(1/120)
  assert.ok(observed)
  assert.ok(first.speed<18)
}

for(const sign of [-1,1]){
  const conflict=(gap,delta,side,drift)=>rejoinConflict(gap,delta,5,sign*side,sign*5,sign*drift,2.2,15)
  // For a car gaining 10 m/s from 10 m back the overlap lasts from 0.5 to
  // 1.5 s. At 0.5 s the adjacent lane is still free. At 1.5 s it is occupied.
  assert.equal(conflict(-10,10,0,2),true)
  assert.equal(conflict(-10,10,0,1),false,'lateral crossing is after the pass')
  assert.equal(conflict(-10,10,5,-6),false,'already clear before arrival')
  assert.equal(conflict(-10,-10,5,0),false,'receding rear traffic')
  assert.equal(conflict(10,10,5,0),false,'receding front traffic')
  assert.equal(conflict(10,-10,5,0),true,'slower car ahead in merge lane')
  assert.equal(conflict(10,-10,0,0),false,'slower car in a separate lane')
  assert.equal(conflict(0,0,0,2),true,'parallel car crossing into merge lane')
  assert.equal(conflict(0,0,0,0),false)
  assert.equal(conflict(0,0,5,0),true)
  assert.equal(conflict(-100,10,5,0),false,'distant car beyond the crossing window')
}

const body={length:4,width:2}
const recoveryGap=(rival,car,gap,side,curve)=>firstOverlap(recoverySweep(rival,car,gap,{step:2,get:()=>({curve})},0),side)
for(const sign of [-1,1]){
  const incoming={side:sign*3,heading:0,sideSpeed:0,speed:20}
  const lane=incoming.side
  const inside=sign/30,outside=-inside
  // The inner car covers 19.8 physical metres at a 22 metre station gap.
  assert.ok(Math.abs(recoveryGap(incoming,body,-22,lane,inside)-.74)<1e-10)
  assert.equal(recoveryGap(incoming,body,-22,lane,outside),Infinity)
  assert.equal(recoveryGap(incoming,body,22,lane,inside),Infinity)
  const reverse={...incoming,speed:-20}
  assert.ok(Math.abs(recoveryGap(reverse,body,22,lane,inside)-.74)<1e-10)
  assert.equal(recoveryGap(reverse,body,-22,lane,inside),Infinity)
  assert.equal(recoveryGap({...incoming,speed:0},body,5.2,lane,inside),0)
  assert.equal(recoveryGap({...incoming,speed:0},body,5.2,lane,outside),Infinity)
  assert.equal(recoveryGap({...incoming,sideSpeed:sign*4},body,-22,lane,inside),Infinity)
  assert.equal(recoveryGap({...incoming,sideSpeed:-sign*4},body,-22,0,inside)<.8,true)
}

for(const sign of [-1,1]){
  assert.equal(adjacentDuringPass(sign*12,sign*49,4),true,'complete pass inside the lane prediction window')
  assert.equal(adjacentDuringPass(sign*12,sign*14,4),true,'bumper enters the forecast margin')
  assert.equal(adjacentDuringPass(sign*12,sign*10,4),false,'approach is still distant')
  assert.equal(adjacentDuringPass(sign*12,-sign*49,4),false,'fast but opening gap')
  assert.equal(adjacentDuringPass(sign*5.4,-sign*49,4),true,'keep immediate margin even when opening')
}

// Both cars can be angled as they change lanes. Compare their combined
// projected half widths with the four corners of each oriented rectangle.
const {lappingSide}=await import('../lapping-line.js')
for(const sign of [-1,1]){
  const angle=sign*.16,sine=Math.sin(angle),cosine=Math.cos(angle)
  const corners=[]
  for(const end of [-1,1])for(const flank of [-1,1]){
    corners.push(end*body.length*.5*sine+flank*body.width*.5*cosine)
  }
  const extra=lateralOverhang(body,sine,cosine)
  assert.ok(Math.abs(body.width*.5+extra-Math.max(...corners))<1e-12)
  assert.equal(lateralOverhang(body,0,1),0)
  assert.equal(lateralOverhang(body,0,-1),0)
  assert.equal(lateralOverhang(body,sign,0),(body.length-body.width)/2)
  const yielding={side:0,lane:sign,scale:1,speed:30,room:3,extraWidth:extra}
  const approaching={side:0,scale:1,speed:40,extraWidth:extra}
  assert.equal(lappingSide(yielding,approaching,body,-20,0,false),0,'two yawed bodies do not fit the same narrow lane')
  assert.equal(lappingSide({...yielding,extraWidth:0},approaching,body,-20,0,false),sign)
  assert.equal(lappingSide({...yielding,room:4},approaching,body,-20,0,true),sign)
}

// A synthetic narrowing at one sample forces a safe offset. Simulate both
// orientations without mutating the real track or its shared path samples.
for(const sign of [-1,1]){
  const index=60,car=cars[15],width=7
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const road={...path,track:{...path.track,width},get:i=>{
    const point={...path.get(i),width,wallInsetLeft:0,wallInsetRight:0}
    if(i===index)point[field]=width+5.48-car.width/2-.25
    return point
  }}
  const sim=new Drive(path,car,{race:false})
  sim.path=road
  sim.totalIndex=index
  sim.reset()
  assert.equal(sim.totalIndex,index)
  assert.ok(sim.side*sign<0,'use the free side when one wall reaches the centre')
  for(const direction of [-1,1]){
    const wall=wallClearance(road,car,index,0,direction,0)
    assert.ok(wall.margin-sim.side*direction>=.54-1e-8)
  }
  const get=road.get
  road.get=i=>{
    const point=get(i)
    if(i===index)point.wallInsetLeft=point.wallInsetRight=width+5.48-car.width/2-.25
    return point
  }
  sim.totalIndex=index
  sim.reset()
  assert.ok(sim.totalIndex<index,'try an earlier station when both sides are too narrow')
  for(const direction of [-1,1]){
    const wall=wallClearance(road,car,sim.totalIndex,0,direction,0)
    assert.ok(wall.margin-sim.side*direction>=.54-1e-8)
  }
}

// The regular candidates at 0, +/-3.24 and +/-6 all intersect the three cars.
// A safe strip remains around 2.7 m between the middle and outside cars.
for(const sign of [-1,1]){
  const lanes=[-4.5,0,5.4].map(x=>({side:x*sign,heading:0,speed:0,sideSpeed:0}))
  const sweeps=lanes.map(car=>recoverySweep(car,body,0))
  for(const position of [0,-3.24,3.24,-6,6])assert.ok(sweeps.some(s=>firstOverlap(s,position)===0))
  const open=openRecoveryLane(sweeps,-6,6)
  assert.ok(Math.abs(open-2.7*sign)<1e-10)
  assert.ok(sweeps.every(s=>firstOverlap(s,open)===Infinity))
  lanes[1].sideSpeed=sign*1.4
  assert.equal(openRecoveryLane(lanes.map(car=>recoverySweep(car,body,0)),-6,6),undefined)
}
assert.equal(openRecoveryLane([{left:-8,right:8},{left:-1,right:1}],-6,6),undefined)
assert.equal(openRecoveryLane([{left:-9,right:-3},{left:-7,right:-1},{left:3,right:9}],-6,6),1)
assert.equal(openRecoveryLane([{left:-8,right:-.006},{left:.006,right:7}],-6,6),undefined)

// The centreline curvature ramps up from zero over 10 m, then stays level.
// Moving five metres along the first interval covers 4.875 m on the inside.
for(const sign of [-1,1]){
  const route={step:10,get:index=>({curve:index===0?0:1/30})}
  assert.ok(Math.abs(recoveryLaneGap(route,0,sign*5,3)-sign*4.875)<1e-9)
  assert.ok(Math.abs(recoveryLaneGap(route,0,sign*15,3)-sign*14)<1e-9)
  assert.ok(Math.abs(recoveryLaneGap(route,0,sign*15,-3)-sign*16)<1e-9)
  assert.equal(recoveryLaneGap(route,0,sign*15,0),sign*15)
  const invalid={step:1,get:()=>{throw new Error('distant opponent sampled')}}
  assert.equal(recoverySweep({speed:50,side:3,heading:0},body,sign*500,invalid,0),null)
}

// The nose of a yawed car can arrive at a barrier before its front centre.
for(const angle of [-Math.PI,-.3,-.01,0,.01,.3,Math.PI/2,Math.PI]){
  const sine=Math.sin(angle),cosine=Math.cos(angle)
  const corners=[]
  for(const end of [-1,1])for(const side of [-1,1]){
    corners.push(end*body.length*.5*cosine-side*body.width*.5*sine)
  }
  assert.ok(Math.abs(longitudinalReach(body,sine,cosine)-Math.max(...corners))<1e-12)
}
assert.equal(recoveryLaneGap({step:0},0,-20,2),-20)

// The approach starts halfway through a linear transition. Inside scale
// runs from .95 to .9 for five metres and stays at .9 in the next bend.
for(const sign of [-1,1]){
  const approach={step:10,track:{length:100},get:i=>({curve:(i%10+10)%10===9?0:sign/30})}
  const inside=sign*3,outside=-inside
  assert.ok(Math.abs(lanePreviewStation(approach,9.5,inside,4.625)-10)<1e-10)
  assert.ok(Math.abs(lanePreviewStation(approach,9.5,inside,13.625)-11)<1e-10)
  assert.ok(Math.abs(lanePreviewStation(approach,-.5,outside,16.375)-1)<1e-10)
  assert.ok(Math.abs(lanePreviewStation(approach,9.5,inside,2.34375)-9.75)<1e-10)
  assert.equal(lanePreviewStation(approach,9.5,0,15),11)
  assert.equal(lanePreviewStation(approach,9.5,inside,0),9.5)
  assert.ok(Math.abs(slowApproachDistance(approach,95,inside,5,200)-4.625)<1e-10)
  assert.ok(Math.abs(slowApproachDistance(approach,95,outside,5,200)-5.375)<1e-10)
  assert.equal(slowApproachDistance(approach,95,inside,5,100),Infinity)
  assert.equal(slowApproachDistance(approach,95,inside,6,100),Infinity)
  assert.equal(slowApproachDistance(approach,95,inside,0,100),0)
  assert.equal(slowApproachDistance(approach,95,inside,Infinity,200),Infinity)
  assert.equal(slowApproachDistance(approach,95,0,5,200),5)
}
{
  let reads=0
  const straight={step:3,track:{length:13600},get(){reads++;return {curve:0}}}
  assert.equal(slowApproachDistance(straight,0,4,12000,13600),12000)
  assert.ok(reads<=24)
}

// A driver on an offset lane should see the approach to a chicane at
// the same travelled distance as the wet surface under that lane.
for(const routeId of ['IT','JP','MC','NL']){
  const course=route(tracks.find(track=>track.id===routeId))
  for(const start of [-3,0,Math.floor(course.count/3),course.count-1,course.count+5]){
    for(const offset of [-3,0,3])for(const speed of [15,35,60]){
      for(const horizon of [12+speed*.67,6+speed*.75,Math.max(3,speed*.22)]){
        const predicted=lanePreviewStation(course,start,offset,horizon)
        const distance=recoveryLaneGap(course,start,(predicted-start)*course.step,offset)
        assert.ok(Math.abs(distance-horizon)<1e-8,routeId+' preview travels the requested lane length')
        const nextLap=lanePreviewStation(course,start+course.count,offset,horizon)
        assert.ok(Math.abs(nextLap-predicted-course.count)<1e-8)
      }
    }
  }
}

// City walls are sampled from exact progress, including offsets just before
// a crossing. A cached scan can survive a small drift but must respond to
// changes in lane, speed, and start station as soon as the far knot changes.
{
  let reads=0
  const city={step:10,get:()=>{reads++;return {curve:1/30}}}
  const cache={}
  assert.equal(cityPreviewEnd(city,5.5,3,14,cache),2)
  const first=reads
  assert.equal(cityPreviewEnd(city,5.51,3.01,14.01,cache),2)
  assert.equal(reads,first)
  assert.equal(cityPreviewEnd(city,5.5,-3,14,cache),1)
  assert.equal(cityPreviewEnd(city,5.5,-3,17,cache),2)
  assert.equal(cityPreviewEnd(city,5.5,-3,5,cache),0)
  assert.equal(cityPreviewEnd(city,5.6,-3,5,cache),1)
  assert.equal(cityPreviewEnd(city,-.25,0,2.5,cache),1)
  assert.equal(cityPreviewEnd(city,0,0,2.5,cache),0)
  assert.equal(cityPreviewEnd({step:0},0,0,50,{}),0)
}
{
  const city=route(tracks.find(track=>track.id==='MC'))
  const preview={}
  for(let frame=0;frame<600;frame++){
    const station=city.count-4+frame*.065
    const offset=2.4*Math.sin(frame*.042)
    const look=50+30*Math.cos(frame*.015)
    const end=cityPreviewEnd(city,station,offset,look,preview)
    assert.equal(end,Math.floor(lanePreviewStation(city,station,offset,look))-Math.floor(station))
  }
}

// A taper reaches the car part way down the segment. For a 3 m sample
// step and 1 m of starting clearance, a 3 m taper closes after one metre.
assert.equal(taperEntry(-1,2,6,9),7)
assert.equal(taperEntry(-2,1,6,9),8)
assert.equal(taperEntry(-1,-.25,6,9),Infinity)
assert.equal(taperEntry(.1,1,6,9),6)
assert.equal(taperEntry(0,2,6,9),6)
assert.equal(outwardDrift(-2,4),0)
assert.equal(outwardDrift(0,0),0)
assert.equal(outwardDrift(2,4),.5)
assert.equal(outwardDrift(2,0),1.1)
assert.ok(outwardDrift(2,2)>.5&&outwardDrift(2,2)<1.1)

// Relax the preferred margin only for recovery toward a clear track.
for(const gap of [.1,.35,.45]){
  assert.equal(parallelWallAllowance(gap,.45,0,false,true),gap)
  assert.equal(parallelWallAllowance(gap,.45,.1,false,true),0)
  assert.equal(parallelWallAllowance(gap,.45,0,true,true),0)
  assert.equal(parallelWallAllowance(gap,.45,0,false,false),0)
  const extra=parallelWallAllowance(gap,.45,0,false,true)
  assert.equal(taperEntry(gap-extra,gap+.1-extra,3,6),3)
}
assert.equal(parallelWallAllowance(.6,.45,0,false,true),.45)
assert.equal(parallelWallAllowance(-.1,.45,0,false,true),0)

// A 3 m bend between distant sample midpoints still changes the approach.
// Repeating the same view on the next lap should reuse the same table.
{
  let reads=0
  const circuit={step:3,count:120,track:{length:360},get(i){reads++;return {curve:i===20?.1:0}}}
  for(const side of [-6,-2,2,6]){
    const correction=Math.sign(side)*Math.min(.45,Math.abs(side)*.1)*3
    for(const start of [-5,0,2,355,360,362]){
      const distance=slowApproachDistance(circuit,start,side,300,2000)
      assert.ok(Math.abs(distance-(300-correction))<1e-8)
    }
    const partial=slowApproachDistance(circuit,58.5,side,3,2000)
    assert.ok(Math.abs(partial-(3-correction*.75))<1e-8)
  }
  assert.equal(reads,circuit.count)
}
for(const id of ['IT','JP','MC','NL']){
  const course=route(tracks.find(track=>track.id===id))
  for(const offset of [-4,2,6])for(const start of [-5.8,44.74,course.count-.4]){
    const metres=302.1
    const distance=slowApproachDistance(course,start*course.step,offset,metres,Infinity)
    assert.ok(Math.abs(lanePreviewStation(course,start,offset,distance)-start-metres/course.step)<1e-7)
  }
}

// Clamp extrema at a block boundary affect both adjacent segments. A
// terminal partial block and the closing segment share the lap seam.
for(const apex of [0,31,32,64,127,134]){
  const count=135,step=3
  const bend={step,count,track:{length:count*step},get(i){
    const index=(i%count+count)%count
    return {curve:index===apex?.18:Math.sin(index*.06)*.012}
  }}
  for(const offset of [-5,5])for(const start of [-4.25,0,1,31.75,64,128.5]){
    for(const travel of [83,96,129.75,155.5]){
      const length=slowApproachDistance(bend,start*step,offset,travel*step,Infinity)
      assert.ok(Math.abs(lanePreviewStation(bend,start,offset,length)-start-travel)<1e-8)
    }
  }
}

// Le Mans is the course with active marshal slow zones. Progress can
// cross start/finish between the advance board and the actual entry.
{
  const course=route(tracks.find(track=>track.id==='FR2'))
  const lap=course.track.length
  for(const side of [-3.4,0,3.4])for(const gap of [1.25,31.8,179.9,915.5,3100]){
    const start=lap-gap*.6
    const toEntry=slowApproachDistance(course,start,side,gap,2*lap)
    assert.ok(Number.isFinite(toEntry))
    const station=lanePreviewStation(course,start/course.step,side,toEntry)
    assert.ok(Math.abs(station*course.step-(start+gap))<1e-7)
    assert.equal(slowApproachDistance(course,start,side,gap,lap),Infinity)
    const slightlyCloser=slowApproachDistance(course,start+.05,side,gap-.05,2*lap)
    const difference=toEntry-slightlyCloser
    assert.ok(difference>=.05*.55-1e-8&&difference<=.05*1.45+1e-8)
  }
}

// Project the four corners along the road. Test both cars turning in
// opposite directions, a stationary queue, and the legacy footprint.
{
  const shape={length:4.6,width:2.0}
  for(const first of [-Math.PI,-.41,-.01,0,.05,.34,.9,Math.PI/2]){
    for(const second of [-.26,0,.07,Math.PI]){
      const footprint=angle=>{
        const sine=Math.sin(angle),cosine=Math.cos(angle)
        const corners=[]
        for(const end of [-1,1])for(const side of [-1,1]){
          corners.push(end*shape.length*.5*cosine-side*shape.width*.5*sine)
        }
        const extraLength=longitudinalOverhang(shape,sine,cosine)
        assert.ok(Math.abs(extraLength-Math.max(0,Math.max(...corners)-shape.length*.5))<1e-12)
        return {extraLength}
      }
      const a=footprint(first),b=footprint(second)
      const pair=trafficLength(shape,a,b)
      assert.ok(pair>=shape.length)
      assert.ok(Math.abs(pair-trafficLength(shape,b,a))<1e-12)
      assert.equal(adjacentDuringPass(pair+1.49,0,pair),true)
      assert.equal(adjacentDuringPass(pair+1.51,0,pair),false)
    }
  }
  assert.equal(trafficLength(shape,{},{}),shape.length)
  const turning={extraLength:longitudinalOverhang(shape,Math.sin(.34),Math.cos(.34))}
  const gap=shape.length+1.6,pair=trafficLength(shape,turning,turning)
  assert.equal(adjacentDuringPass(gap,0,shape.length),false)
  assert.equal(adjacentDuringPass(gap,0,pair),true)
  assert.equal(rejoinConflict(pair+1.01,0,pair+1,2,2,0,2,10),false)
  assert.equal(rejoinConflict(pair+.99,0,pair+1,2,2,0,2,10),true)
}

// A braking car is still moving. Forecast its speed after the follower's
// reaction time, without giving credit for acceleration or reverse travel.
{
  const leader={scale:1,planningAcceleration:-10,acceleration:4}
  assert.equal(followingPace(leader,35,1,.2),33)
  assert.equal(followingPace(leader,35,1,1.5),30.5)
  assert.equal(followingPace(leader,35,1,0),35)
  assert.equal(followingPace(leader,1,1,.25),0)
  assert.equal(followingPace(leader,-10,1,.25),0)
  assert.equal(followingPace({...leader,planningAcceleration:4},35,1,.2),35)
  assert.equal(followingPace({...leader,planningAcceleration:NaN},35,1,.2),35)
  assert.equal(followingPace({...leader,planningAcceleration:-200},35,1,.25),30.5)
  assert.equal(followingPace({...leader,scale:.8},35,1.2,.2),32)
  assert.ok(followingPace(leader,35,1,.36)<followingPace(leader,35,1,.22))
}

// A discarded frame after reset or rewind cannot stand in for braking.
{
  const player={speed:40},dt=1/120
  assert.equal(samplePlayerAcceleration(player,0,0,dt),0)
  player.speed-=12*dt
  assert.ok(Math.abs(samplePlayerAcceleration(player,dt,0,dt)+12)<1e-9)
  player.speed=0
  assert.equal(samplePlayerAcceleration(player,2*dt,1,dt),0)
  player.speed=30
  assert.equal(samplePlayerAcceleration(player,dt,1,dt),0)
  player.speed=10
  assert.equal(samplePlayerAcceleration(player,1,1,dt),0)
  player.speed=NaN
  assert.equal(samplePlayerAcceleration(player,1+dt,1,dt),0)
  player.speed=12
  assert.equal(samplePlayerAcceleration(player,1+2*dt,1,dt),0)
  player.speed=11.9
  assert.ok(Math.abs(samplePlayerAcceleration(player,1+3*dt,1,dt)+12)<1e-9)
  assert.equal(samplePlayerAcceleration(player,1+3*dt,1,0),0)
}

// A vehicle impact follows the current planning sample, a wall impact
// precedes it. Neither velocity jump represents continued hard braking.
for(const wall of [false,true]){
  const player={speed:50,damage:{total:0},scale:1},dt=1/120
  samplePlayerAcceleration(player,2,1,dt)
  player.damage.contact={serial:1,wall,clock:wall?2+dt:2}
  player.speed=24
  player.planningAcceleration=samplePlayerAcceleration(player,2+dt,1,dt)
  assert.equal(player.planningAcceleration,0)
  assert.equal(followingPace(player,player.speed,1,.4),24)
  player.speed-=10*dt
  const braking=samplePlayerAcceleration(player,2+2*dt,1,dt)
  assert.ok(Math.abs(braking+10)<1e-8)
  player.damage.contact={serial:3,wall,clock:2+3*dt}
  player.speed=19
  assert.equal(samplePlayerAcceleration(player,2+3*dt,1,dt),0)
}

// Drive records an actual player impact even when visual damage is off.
for(const damage of [false,true]){
  const car=cars[15],sim=new Drive(path,car,{race:true,raceLaps:4,rivalsCount:1,wet:false,damage})
  const dt=1/120,road=path.get(Math.floor(144/path.step)),rival=sim.rivals[0]
  Object.assign(sim,{clock:23,progress:144,road,side:0,speed:36,yaw:road.yaw,lat:0,yawRate:0})
  Object.assign(rival,{distance:144+car.length-.2,side:0,speed:15,sideSpeed:0,heading:0,target:0,plan:30})
  sim.updateOpponents(dt)
  assert.ok(sim.speed<36)
  assert.ok(sim.damage.contact?.serial>0)
  if(!damage)assert.equal(sim.damage.total,0)
  rival.distance+=100
  sim.clock+=dt
  sim.updateOpponents(dt)
  assert.equal(sim.player.planningAcceleration,0)
  sim.clock+=dt
  sim.speed-=9*dt
  sim.updateOpponents(dt)
  assert.ok(Math.abs(sim.player.planningAcceleration+9)<1e-8)
}

// The two drivers see the same lateral speeds throughout a planning pass.
for(const sign of [-1,1]){
  const forecast=(clearance,leader,follower=0,reaction=.25,gap=8,closing=9)=>
    cuttingIn(sign*(2.5+clearance),2.5,{planningVelocity:sign*follower,speed:40},
      {planningVelocity:sign*leader,sideSpeed:99},reaction,gap,closing,5)
  assert.equal(forecast(.49,-2),true)
  assert.equal(forecast(.5,-2),false)
  // Crossing from right to left (or mirrored) takes 180 ms at 30 m/s.
  // At 40 m/s and 250 ms response, the buffer is 15.67 m. A 20 m/s
  // closing rate removes 3.6 m by exit, leaving the boundary at 19.27 m.
  assert.equal(forecast(.4,-30,0,.25,19.26,20),true)
  assert.equal(forecast(.4,-30,0,.25,19.28,20),false)
  assert.equal(forecast(.4,-30,0,.25,30,-5),false)
  assert.equal(forecast(.4,-3,0,.25,30,20),true)
  assert.equal(forecast(.51,-2),false)
  assert.equal(forecast(.1,2),false)
  assert.equal(forecast(.1,0,2),false)
  assert.equal(forecast(.1,-2,-2),false)
  assert.equal(forecast(.1,-2,-3),false)
  assert.equal(forecast(.6,-2,1),true)
  assert.equal(forecast(.9,-2,0,1),false)
  assert.equal(forecast(1.4,-20),false)
  assert.equal(forecast(1,-20,-3,.35),true)
  assert.equal(forecast(.4,-2,0,.25,1,40),false)
  assert.equal(forecast(.2,-2,0,.25,1,40),true)
  assert.equal(forecast(.2,-2,0,.25,-1),false)
  assert.equal(forecast(.1,NaN),false)
  assert.equal(forecast(.1,-Infinity),false)
  assert.equal(forecast(.1,-2,0,0),false)
}

// A slower player drifting in prompts the existing follower to brake even
// before the margins touch. Parallel travel in the next lane remains free.
for(const sign of [-1,1])for(const wet of [false,true]){
  const run=velocity=>{
    const car=cars[15],sim=new Drive(path,car,{race:true,raceLaps:4,rivalsCount:1,wet})
    const road=path.get(Math.floor(144/path.step)),rival=sim.rivals[0]
    Object.assign(sim,{clock:20,progress:144,road,side:sign*(car.width+.32),speed:9,yaw:road.yaw,lat:velocity*sign})
    Object.assign(rival,{distance:144-car.length-4,side:0,sideSpeed:0,speed:23,plan:30,target:0,reaction:.25})
    sim.updateOpponents(1/120)
    return rival.speed
  }
  const entering=run(-2),parallel=run(0),leaving=run(2)
  assert.ok(entering<parallel)
  assert.ok(entering<leaving)
  assert.ok(entering<23)
}

// The approaching driver can be moving backwards or facing the wrong way.
// Integrate both journeys up to the instant the follower reaches rest.
for(const speed of [2,17,45,82])for(const incoming of [.05,8,55,96]){
  for(const reaction of [0,.19,.33])for(const decel of [2,8.5,17]){
    const time=speed/decel
    const space=speed*time/2+incoming*(time+reaction)
    const solution=oncomingLimit(space,-incoming,reaction,decel)
    assert.ok(Math.abs(solution-speed)<1e-9)
    assert.ok(solution<oncomingLimit(space,0,reaction,decel))
    assert.equal(oncomingLimit(incoming*reaction,-incoming,reaction,decel),0)
    assert.equal(oncomingLimit(-1,-incoming,reaction,decel),0)
    assert.equal(oncomingLimit(space,-incoming,reaction,0),0)
  }
}
assert.ok(oncomingLimit(1e-12,-95,0,1)>0)
assert.equal(oncomingLimit(8,0,.3,4),8)

// Monza, identical roadway speed for a reversing or fully spun player.
// The chosen gap is adequate for a stationary vehicle yet not for a car
// approaching us at speed. An entirely clear adjacent lane stays usable.
for(const wet of [false,true]){
  const run=(speed,angle,side=0)=>{
    const car=cars[15],game=new Drive(path,car,{race:true,raceLaps:4,rivalsCount:1,wet})
    const road=path.get(Math.floor(225/path.step)),rival=game.rivals[0]
    Object.assign(game,{clock:20,progress:225,road,side,speed,yaw:road.yaw+angle,lat:0})
    Object.assign(rival,{distance:145,side:0,sideSpeed:0,speed:16,plan:30,target:0,reaction:.25})
    game.updateOpponents(1/120)
    return rival.speed
  }
  const reversing=run(-90,0),spun=run(90,Math.PI)
  assert.ok(reversing<16)
  assert.ok(Math.abs(reversing-spun)<1e-8)
  assert.ok(reversing<run(0,0))
  assert.ok(reversing<run(-90,0,cars[15].width+.8))
}

// Reverse travel contributes once to the distance closed during a crossing.
for(const sign of [-1,1]){
  const driver={speed:20,planningVelocity:0},other={speed:-20,planningVelocity:-30*sign}
  const exit=(2.9+2.5)/30
  const closing=driver.speed-other.speed
  const atExit=5+.67+20*.25+closing*exit
  const predict=gap=>cuttingIn(sign*2.9,2.5,driver,other,.25,gap,closing,5)
  assert.equal(predict(atExit),true)
  assert.equal(predict(atExit+.01),false)
  assert.equal(predict(atExit-.01),true)
}

// A local yellow must allow evasion while the wrong-way car is still far
// enough away to move aside. Preserve ordinary stopped-car boundaries.
for(const sign of [-1,1]){
  const car={width:2},driver={side:.4*sign,speed:20,scale:1,extraWidth:0}
  const other={side:.4*sign,speed:0,scale:1,extraWidth:0}
  const blocked=gap=>blockedQueueLane(driver,other,car,gap,5)
  assert.equal(blocked(50.99),true)
  assert.equal(blocked(51),false)
  assert.equal(blocked(80),false)
  other.speed=-40
  assert.equal(blocked(80),true)
  assert.equal(blocked(98),false)
  assert.equal(blocked(-5),false)
  other.side=sign*3.1
  assert.equal(blocked(80),false)
  other.extraWidth=.25
  assert.equal(blocked(80),true)
  other.scale=1.4
  assert.equal(blocked(90),false)
  other.scale=.8
  assert.equal(blocked(90),true)
}

for(const wet of [false,true]){
  const run=speed=>{
    const car=cars[15],game=new Drive(path,car,{race:true,raceLaps:4,rivalsCount:1,wet})
    const road=path.get(Math.floor(225/path.step)),rival=game.rivals[0]
    Object.assign(game,{clock:20,progress:225,road,side:0,speed,yaw:road.yaw,lat:0})
    Object.assign(rival,{distance:145,side:0,sideSpeed:0,speed:20,plan:0,target:0})
    game.cautionAt=()=>'yellow'
    game.updateOpponents(1/120)
    return rival.plan
  }
  assert.equal(run(9),0,'ordinary slowing traffic maintains the caution queue')
  assert.equal(run(0),0,'a distant stationary car preserves the original preview')
  assert.ok(run(-40)>20,'the wrong-way car releases the lane for evasive planning')
}
