import assert from 'node:assert/strict'
import {cars,route,tracks} from '../catalog.js'
import {calibratedInput,drivingPulse,gripProbe,parsePadBackup,previewCurve,previewMotorRequest,steeringClipped,steeringNoise,wheelTarget} from '../controls.js'
import {Drive} from '../drive.js'
import {resetReserve,reserveActive,updateReserve} from '../drive-reserve.js'
import {replayReport} from '../pad-report-replay.mjs'
import {recordMotorTiming,motorTimingSummary,motorTimingLines} from '../pad-timing.js'
import {drivingVehicle,rememberDriveSignals,copyDriveSignals,driveSignalLines,expectedMotorCommand,motorPlanComparison} from '../pad-feedback.js'
import {pedalHandoff,describePedalHandoff} from '../pad-pedals.js'
import {dampSteering,dampingTrace,dampingReference} from '../steering.js'
import {rackReplay,steeringAngle,steeringFraction,steeringSensor,steeringTravel,validSteeringPoints,steeringResponse,stickResponse,stickReference,trackSteeringApproach,steeringReturnSummary} from '../steering.js'
import {advanceShear,slidingShear,pneumaticTrail} from '../tyres.js'

const near=(a,b,tolerance=1e-9)=>assert(Math.abs(a-b)<=tolerance,`${a} differs from ${b}`)
const blank={steer:'a0',throttle:'b7',brake:'b6'}
const defaults=parsePadBackup(blank).profile
{
  const pulse={strong:0.7,weak:0.21,brakePulse:0.32,throttlePulse:0.16,duration:54,simpleDuration:35}
  const profile={...defaults,leftTriggerGain:0.5,rightTriggerGain:0.25}
  const layout={axes:1,buttons:10,mapping:'standard'}
  const capabilities={dualRumble:true,triggerRumble:true,pulse:true}
  const predict=(config=profile,device=capabilities,request=pulse)=>previewMotorRequest(request,config,layout,device)
  const plan=predict()
  const expected=expectedMotorCommand(plan)
  assert.deepEqual(expected,{type:'trigger-rumble',strongMagnitude:0.7,weakMagnitude:0.21,leftTrigger:0.16,rightTrigger:0.04,duration:54})
  assert.equal(motorPlanComparison({...expected,expected}),'')
  const fallback={type:'pulse',strength:0.7,duration:35,recovered:true,expected}
  assert.match(motorPlanComparison(fallback),/原预计握把强 70%.*扳机左 16%、右 4%.*54 毫秒/)
  assert.equal(motorPlanComparison({...fallback,expected:{...expected,duration:'Private ID'}}),'')
  assert.equal(motorPlanComparison({...fallback,expected:{...expected,leftTrigger:-1}}),'')
  assert.deepEqual(expectedMotorCommand(predict(profile,{pulse:true})),{type:'pulse',duration:35,strength:0.7})
  assert.equal(expectedMotorCommand(null),null)
  assert.equal(plan.type,'trigger-rumble');assert.equal(plan.duration,54)
  assert.deepEqual(plan.channels.map(row=>row.level),[0.7,0.21,0.16,0.04])
  assert.equal(predict({}).type,'dual-rumble')
  assert.equal(predict({...profile,brakeMotor:'off',throttleMotor:'off'}).type,'dual-rumble')
  assert.equal(predict(profile,{dualRumble:true}).type,'dual-rumble')
  assert.equal(predict(profile,{pulse:true}).duration,35)
  assert.deepEqual(predict(profile,{pulse:true}).channels,[{label:'单马达',level:0.7}])
  assert.equal(predict(profile,{},pulse),null)
  assert.equal(predict(profile,{pulse:true},{...pulse,gripOnly:true}),null)
  assert.equal(predict(profile,capabilities,{...pulse,simpleOnly:true}).type,'pulse')
  assert.equal(predict(profile,{dualRumble:true,pulse:true},{...pulse,triggerOnly:true}),null)
  assert.equal(predict(profile,{triggerRumble:true},{...pulse,brakePulse:0,throttlePulse:0}).channels.length,4)
}
{
  const motors=(sim,settings)=>drivingPulse(sim,settings,20,0.8)
  const abs={speed:32,brake:0.7,wheels:[{front:true,side:1,abs:true,hubSpeed:32}]}
  const curb={speed:38,wheels:[{road:'curb',curb:0.9,side:-1,front:false}]}
  const impact={speed:35,impact:0.9}
  const traction={speed:30,throttle:0.9,wheels:[{front:false,side:-1,tc:true,tcRelease:0.8}]}
  const launch={speed:0.9,throttle:0.87,wheels:[{overspeed:10,rimSpeed:11}]}
  const slide={speed:29,lat:3.5,wheels:[{load:3000,staticLoad:3000,front:false,slip:0.8,slipAngle:0.24},{load:3000,staticLoad:3000,front:true,slipAngle:0.04}]}
  for(const [key,sim] of [['absGain',abs],['curbGain',curb],['impactGain',impact],['tractionGain',traction],['tractionGain',launch],['slideGain',slide]]){
    assert.equal(defaults[key],1)
    assert.equal(motors(sim,{[key]:0}),null)
    const full=motors(sim,{}),half=motors(sim,{[key]:0.5}),low=motors(sim,{[key]:0.01})
    near(half.strong,full.strong/2);near(half.weak,full.weak/2)
    near(low.strong,full.strong/100);near(low.weak,full.weak/100)
    assert.equal(half.source,full.source);assert.equal(half.duration,full.duration)
    if(key==='absGain')near(half.brakePulse,full.brakePulse/2)
    if(key==='tractionGain')near(half.throttlePulse,full.throttlePulse/2)
    for(const invalid of [-0.1,1.01,NaN,'0.5',false])assert.throws(()=>parsePadBackup({...blank,[key]:invalid}),new RegExp(key))
    for(const level of [0,0.05,0.8,1])assert.equal(parsePadBackup({...blank,[key]:level}).profile[key],level)
  }
  const simultaneous={...abs,wheels:[...abs.wheels,...curb.wheels],impact:0.92}
  const tcState={tractionGain:0.25},slideState={slideGain:0.4}
  const tcSnapshot=drivingVehicle(traction,tcState,motors(traction,tcState))
  const slideSnapshot=drivingVehicle(slide,slideState,motors(slide,slideState))
  assert.equal(tcSnapshot.tractionCue,'牵引力控制');near(tcSnapshot.tractionGain,0.25);assert.equal(tcSnapshot.tractionWheels,4)
  assert.equal(slideSnapshot.slideCue,'后轮侧滑');near(slideSnapshot.slideGain,0.4);near(slideSnapshot.lateralKmh,12.6)
  const history={}
  const expected={type:'dual-rumble',duration:38,strongMagnitude:0.12,weakMagnitude:0.34}
  const complete={type:'pulse',strength:0.34,duration:38,recovered:true,expected}
  rememberDriveSignals(history,{...complete,vehicle:tcSnapshot})
  rememberDriveSignals(history,{...complete,vehicle:tcSnapshot,recovered:false})
  rememberDriveSignals(history,{...complete,vehicle:slideSnapshot})
  const snapshot=copyDriveSignals(history)
  assert.equal(snapshot.traction.completed,2);assert.equal(snapshot.traction.fallbacks,1);assert.equal(snapshot.slide.completed,1)
  assert.notEqual(snapshot.slide.expected,expected)
  assert.match(driveSignalLines(snapshot)[0],/牵引力控制.*左后轮.*油门输入 90%.*25%.*2 次.*回退 1 次.*原预计握把/)
  assert.match(driveSignalLines(snapshot)[1],/后轮侧滑.*横向车速 12.6 km.h.*40%/)
  const combo={...traction,wheels:[...traction.wheels,...slide.wheels]}
  const tcOff={tractionGain:0},slipOff={slideGain:0}
  const slipping=motors(combo,tcOff),spinning=motors(combo,slipOff)
  assert.equal(slipping.source,'后轮侧滑');assert.equal(slipping.throttlePulse,0)
  assert.equal(spinning.source,'牵引力控制');assert(spinning.throttlePulse>0)
  assert.equal(motors(combo,{tractionGain:0,slideGain:0}),null)
  const roadOnly={absGain:0,curbGain:0.5,impactGain:0}
  const pulse=motors(simultaneous,roadOnly)
  assert.equal(pulse.source,'路肩');assert.equal(pulse.brakePulse,0)
  const roadSignal=drivingVehicle(simultaneous,roadOnly,pulse)
  assert.equal(roadSignal.absLevel,undefined);assert.equal(roadSignal.curbGain,0.5)
  near(roadSignal.curbLevel,0.9*0.69)
  const brakeOnly=motors(simultaneous,{impactGain:0,curbGain:0,absGain:0.5})
  assert.equal(brakeOnly.source,'ABS');near(brakeOnly.brakePulse,0.56*0.8/2)
  assert.equal(motors(simultaneous,{impactGain:0.02,curbGain:1,absGain:1}).source,'碰撞')
  const stale={lastFrame:-1000,impactGain:0,absGain:0,curbGain:0}
  assert.equal(motors(simultaneous,stale),null)
}
{
  const vehicle=(sim,state={},now=0)=>drivingVehicle(sim,state,drivingPulse(sim,state,now,0.8))
  const signals={}
  const save=snapshot=>rememberDriveSignals(signals,{type:'dual-rumble',duration:45,strongMagnitude:0.31,weakMagnitude:0.26,vehicle:snapshot})
  const wheels=[{front:true,side:-1,abs:true,absRelease:0.5,hubSpeed:40},{front:false,side:1,curb:0.8,curbShare:1}]
  const mixed=vehicle({speed:40,lat:0,brake:0.75,wheels})
  assert.equal(mixed.speedKmh,144);assert.equal(mixed.absWheels,1);assert.equal(mixed.curbWheels,8)
  near(mixed.curbLevel,0.8*0.69);near(mixed.absLevel,1);near(mixed.brake,0.75)
  near(mixed.beforeStrong,0.48*0.8);near(mixed.beforeWeak,0.79*0.8*0.69*0.8)
  save(mixed)
  const torque=vehicle({speed:24,steeringTorque:-11.5,steeringPull:0.23},{wheelTarget:-0.35})
  assert.equal(torque.steeringCue,'转向回正');near(torque.torqueNm,-11.5);near(torque.target,-0.35)
  near(torque.steeringLevel,Math.sqrt(9.5/18));save(torque)
  const newRun={lastFrame:-500},turn={speed:20,steeringTorque:12}
  near(drivingVehicle(turn,newRun,drivingPulse(turn,newRun,0,0.8,0.3)).steeringGain,0.3)
  assert.equal(vehicle({speed:28,steeringPull:-0.29}).steeringCue,'向左跑偏')
  assert.equal(vehicle({speed:20},{wheelTarget:1,lastFrame:0,steeringLimit:0},16).steeringCue,'方向盘打满')
  const pending={pending:true},sim={speed:35,clock:0,car:{width:2},impact:0.8,damage:{contact:{clock:0,wall:true,right:-0.72,speed:8}}}
  assert.equal(vehicle(sim,pending),null)
  Object.assign(sim,{speed:7,clock:0.1,impact:0});pending.pending=false
  const hit=vehicle(sim,pending,100)
  near(hit.speedKmh,126);near(hit.impactLevel,0.8);near(hit.impactBias,-0.72);near(hit.contactKmh,28.8)
  save(hit)
  const copy=copyDriveSignals(signals)
  assert.deepEqual(Object.keys(copy),['steering','abs','curb','impact'])
  mixed.absWheels=0;hit.speedKmh=0
  assert.equal(copy.abs.vehicle.absWheels,1);assert.equal(copy.impact.vehicle.speedKmh,126)
  assert.notEqual(copy.abs.vehicle,copy.curb.vehicle)
  const lines=driveSignalLines(copy)
  assert.equal(lines.length,4)
  assert.match(lines[0],/转向回正.*-11.5 N·m.*-35%/)
  assert.match(lines[1],/ABS.*左前轮.*制动输入 75%.*混合请求/)
  assert.match(lines[2],/路肩.*右后轮.*偏右100%.*混合请求/)
  assert.match(lines[3],/碰撞.*126 km\/h.*偏左72%.*28.8 km\/h/)
  assert.equal(copyDriveSignals({}),undefined)
  const grass={speed:28,wheels:[{road:'grass',load:3000,staticLoad:3000,side:1,front:true,looseShare:1}]}
  const grassPulse=drivingPulse(grass,{},0,.8)
  assert.equal(grassPulse?.source,'草地')
  assert.equal(vehicle(grass).driverCue,'草地')
  assert.equal(vehicle({speed:28,wheels:[{road:'asphalt'}]}),null)
}
{
  const times=[0,20,35,75,90]
  const active=[0.6,0.9,0.15,0.03,0.029]
  const released=[0.029,0.03,0.11,0.86,0.9]
  const both=pedalHandoff(times,active,released,true)
  assert.equal(both.simultaneous,3);assert.equal(both.peak,0.11);assert.equal(both.transitions,1)
  assert.deepEqual(both.latest,{from:'throttle',to:'brake',phase:'overlap',observedMs:70,minimumMs:55,maximumMs:90})
  assert.match(describePedalHandoff(both),/分体踏板.*3 帧.*11%.*油门转刹车.*重叠约 70 毫秒.*55 至 90/)
  const neither=pedalHandoff(times,[0,0,0,0.5,1],[1,0.02,0,0,0])
  assert.equal(neither.simultaneous,0)
  assert.deepEqual(neither.latest,{from:'brake',to:'throttle',phase:'neutral',observedMs:55,minimumMs:15,maximumMs:75})
  assert.match(describePedalHandoff(neither),/主设备.*刹车转油门.*两侧都松开/)
  const direct=pedalHandoff([0,40,60],[1,0,1],[0,1,0])
  assert.equal(direct.transitions,2)
  assert.deepEqual(direct.latest,{from:'brake',to:'throttle',phase:'unresolved',intervalMs:20})
  assert.match(describePedalHandoff(direct),/相邻两帧.*20 毫秒.*无法判断/)
  assert.equal(pedalHandoff([0,50,65],[1,0,0],[0,0,1]).latest.minimumMs,0)
  for(const gaps of [[0,0,20],[0,200,210],[0,5,160],[0,NaN,20],[3,1,20]])assert.equal(pedalHandoff(gaps,[1,0,0],[0,0,1]),null)
  for(const invalid of [-1,NaN,null,Infinity,1.1])assert.equal(pedalHandoff([0,10,20],[1,invalid,0],[0,0,1]),null)
  assert.equal(pedalHandoff([0,10,20,30],[1,1,0,0],[0,1,0,1]).latest,null)
  assert.equal(pedalHandoff([0,10,20,30],[1,0,1,0],[0,0,0,0]),null)
  assert.equal(pedalHandoff(times,active,undefined),null)
}
{
  const car={type:'F',id:24}
  const profile={...defaults,steer:'i0',center:0.08,steerLow:-0.82,steerHigh:0.95,steerPoints:[-0.2,-0.46,null,0.24,0.49,0.68],wheelTravel:720,wheelSteer:true,dead:0.1,expo:2}
  for(const sign of [-1,1])for(const position of [0,0.05,0.1,0.25,0.5,0.75,1]){
    const value=previewCurve(profile,'steer',sign*position,car)
    const command=sign*Math.min(1,2*(Math.max(0,position-0.1)/0.9)**2)
    near(value.command,command);near(value.degrees,command*180)
    near(steeringFraction(profile,value.raw),-sign*position)
    assert.equal(previewCurve({...profile,wheelSteer:false},'steer',sign*position,car).degrees,null)
  }
  for(const mode of ['f','r','n','p','b'])for(const [rest,full] of [[0.2,0.6],[0.95,0.05]]){
    const config={...profile,brake:mode+'2',brakeRange:{rest,full},brakeDead:0.12,brakeExpo:1.55}
    for(const position of [0,0.12,0.25,0.5,0.75,1]){
      const value=previewCurve(config,'brake',position)
      near(value.command,(Math.max(0,position-0.12)/0.88)**1.55)
      assert.equal(value.degrees,null)
    }
  }
  assert.equal(previewCurve({...defaults,steer:'-'},'steer',0),null)
  for(const position of [NaN,Infinity,1.01,-1.01])assert.equal(previewCurve(defaults,'steer',position),null)
  assert.equal(previewCurve(defaults,'brake',-0.01),null)
  assert.equal(previewCurve(defaults,'hand',0.5),null)
}
{
  const profile={...defaults,rumble:true,strength:0.72,strongGain:0.4,weakGain:0.9,gripBoost:0.35}
  for(const side of ['strong','weak','mono'])for(const duration of [32,60,160])for(const percent of [1,5,7,22,35]){
    const pulse=gripProbe(profile,side,percent,duration)
    assert.equal(pulse.gripOnly,side!=='mono')
    assert.equal(pulse.simpleOnly,side==='mono')
    assert.equal(pulse.duration,duration)
    near(pulse.strong,side==='weak'?0:percent*0.0072*0.4)
    near(pulse.weak,side==='strong'?0:percent*0.0072*0.9)
    assert.deepEqual(pulse,gripProbe({...profile,gripBoost:0},side,percent,duration))
  }
  for(const percent of [0,1.2,-1,36,NaN,Infinity,'12'])assert.equal(gripProbe(profile,'mono',percent,160),null)
  assert.equal(gripProbe(profile,'trigger',10,160),null)
  assert.equal(gripProbe(profile,'strong',10,1000),null)
  assert.equal(gripProbe({...profile,rumble:false},'weak',10,60),null)
  assert.equal(gripProbe({...profile,strength:0},'weak',10,60),null)
}
{
  const timings={}
  for(const bad of [[NaN,0,0,10],[0,1,0,10],[-1,0,0,10],[0,0,0,Infinity],[2,1,3,10],[0,0,0,0]]){
    assert.equal(recordMotorTiming(timings,'preview','pulse',...bad,true),null)
  }
  assert.equal(recordMotorTiming(timings,'drive','unsupported',1,1,2,3,false),null)
  assert.equal(recordMotorTiming(timings,'private','pulse',1,1,2,3,false),null)
  assert.equal(recordMotorTiming(timings,'drive','pulse',1,2,3,4,false),null)
  assert.deepEqual(timings,{})
  for(let i=3;i<=84;i++)recordMotorTiming(timings,'drive','pulse',0,i%2?3:0,i,30,!!(i%2))
  assert.deepEqual(recordMotorTiming(timings,'preview','pulse',100.1,103.7,106.3,160,true),{totalMs:6,routeMs:2,fallbackWaitMs:4})
  const report=motorTimingSummary(timings)
  assert.equal(report.drive.pulse.samples,64)
  assert.equal(report.drive.pulse.recovered,32)
  assert.equal(report.drive.pulse.fallback.medianMs,3)
  assert.deepEqual(report.drive.pulse.total,{medianMs:52,p95Ms:81,maximumMs:84})
  assert.equal(report.preview.pulse.samples,1)
  assert.equal(report.preview.pulse.requested.maximumMs,160)
  assert.match(motorTimingLines(report)[0],/驾驶.*64 次.*95%.*81 毫秒.*32 次回退/)
  assert.match(motorTimingLines(report)[1],/试振与模拟路感.*最长 6 毫秒.*等待中位数 4 毫秒/)
  recordMotorTiming(timings,'preview','pulse',0,0,44,66,false)
  assert.equal(report.preview.pulse.samples,1)
  assert.equal(motorTimingSummary(timings).preview.pulse.samples,2)
}
assert.equal(defaults.wheelSteer,false)
assert.equal(defaults.fastWheel,false)
assert.equal(defaults.fastStick,false)
assert.equal(defaults.steerDamping,0)
for(const steerDamping of [0,0.001,0.006,0.02])assert.equal(parsePadBackup({...blank,steerDamping}).profile.steerDamping,steerDamping)
for(const steerDamping of [-0.1,0.02001,NaN,Infinity,'0.005'])assert.throws(()=>parsePadBackup({...blank,steerDamping}),/steerDamping/)
for(const sign of [-1,1]){
  const command=value=>sign*value
  const initial={value:command(0.5),time:0}
  const nearStep=command(0.506),band=0.01
  const single=dampSteering({...initial},nearStep,48,band)
  near(single,command(0.506-0.006*Math.exp(-1.5)))
  const repeated={...initial}
  for(let time=8;time<=48;time+=8)dampSteering(repeated,nearStep,time,band)
  near(repeated.value,single)
  for(const value of [0,0.03,0.1,0.52,0.95,1,-0.5])near(dampSteering({...initial},command(value),8,band),command(value))
  for(const value of [0,0.03,0.1,0.94,1]){
    const prior=value<0.5?value+0.005:value-0.005
    near(dampSteering({value:command(prior),time:0},command(value),8,band),command(value))
  }
  for(const time of [-1,0,251])near(dampSteering({...initial},nearStep,time,band),nearStep)
  for(let index=0;index<=1000;index++){
    const target=command(0.47+0.06*index/1000)
    const value=dampSteering({...initial},target,0.5,band)
    assert(Math.abs(value-target)<=band)
    assert((target-value)*(value-initial.value)>=-1e-15)
    assert.equal(dampSteering({...initial},target,8,0),target)
  }
  const wave=Array.from({length:100},(_,index)=>command(index%2?0.504:0.496))
  const {trace,summary}=dampingTrace(wave,wave.map((_,i)=>8*i),band)
  assert.equal(summary.adjusted,99);assert(summary.peak<band)
  assert(Math.max(...trace.slice(20))-Math.min(...trace.slice(20))<0.002)
  assert.deepEqual(dampingTrace([initial.value,null,nearStep,initial.value],[0,16,32,300],band).trace,[initial.value,null,nearStep,initial.value])
}
assert.equal(parsePadBackup({...blank,fastStick:true}).profile.fastStick,true)
assert.throws(()=>parsePadBackup({...blank,fastStick:1}),/fastStick/)
assert.equal(defaults.steerPoints,undefined)
for(let i=-100;i<=100;i++){
  const raw=i/100
  near(calibratedInput(defaults,'steer',raw),Math.sign(raw)*Math.max(0,(Math.abs(raw)-0.07)/0.93)**1.35)
}

const axis={...blank,center:0.08,steerLow:-0.71,steerHigh:0.95,dead:0,expo:1}
const points=[-0.015,-0.29,-0.49,0.34,0.62,0.82]
for(const steer of ['a0','i0']){
  for(let mask=1;mask<64;mask++){
    const knots=points.map((point,i)=>mask&(1<<i)?point:null)
    const profile=parsePadBackup({...axis,steer,steerPoints:knots}).profile
    assert.deepEqual(profile.steerPoints,knots)
    assert.notEqual(profile.steerPoints,knots)
    let last=-Infinity
    for(let n=-256;n<=256;n++){
      const fraction=n/256
      const raw=steeringSensor(profile,fraction)
      assert(raw>last)
      last=raw
      near(steeringFraction(profile,raw),fraction)
      near(calibratedInput(profile,'steer',raw),steer==='i0'?-fraction:fraction)
    }
    for(const [i,value] of knots.entries())if(value!==null){
      near(steeringFraction(profile,value),(i<3?-1:1)*(i%3+1)/4)
    }
    for(const dead of [0.01,0.1,0.25,0.4])for(const side of [-1,1]){
      const edge=Math.fround(steeringSensor(profile,side*dead))
      assert.equal(calibratedInput({...profile,dead},'steer',edge),0)
      assert(Math.abs(calibratedInput({...profile,dead},'steer',edge+side*0.0001))>0)
    }
  }
}
for(const invalid of [null,[],Array(6).fill(null),[...points,0],['-0.1',...points.slice(1)],
  [NaN,...points.slice(1)],[0.08,...points.slice(1)],[-0.27,-0.28,...points.slice(2)],
  [-0.35,-0.3,...points.slice(2)],[...points.slice(0,5),1],[-0.8,...points.slice(1)]]){
  assert.equal(validSteeringPoints(axis,invalid),false)
  assert.throws(()=>parsePadBackup({...axis,steerPoints:invalid}),/中间点/)
}
assert.throws(()=>parsePadBackup({...axis,steer:'-',steerPoints:points}),/中间点/)
const nonlinear={...axis,steerPoints:points,steer:'i0',wheelSteer:true,fastWheel:true}
const heldValue=(mean,range=0)=>({mean,low:mean-range,high:mean+range})
for(const direction of [-1,1]){
  const state={}
  const track=(distance,now)=>trackSteeringApproach(state,direction*distance,now)
  for(let now=0;now<=800;now+=100)assert.equal(track(0,now),false)
  assert.equal(track(0.125,900),false)
  assert.equal(state.direction,direction)
  assert.equal(track(0.05,1000),false)
  assert.equal(track(0,1100),false)
  assert.equal(track(0,1300),false)
  assert.equal(track(0.005,1500),false)
  assert.equal(track(0,1600),true)
  assert.equal(track(0,1851),false)
  assert.equal(state.direction,0)
  track(0.2,1900);track(0.01,2000);track(0.06,2090)
  assert.equal(state.direction,0)
  track(0.3,2100);track(0,2099)
  assert.equal(state.direction,0)
  track(0.3,2200);track(NaN,2250)
  assert.equal(state.direction,0)
}
for(const steer of ['a0','i0'])for(const target of [-0.75,-0.5,-0.25,0,0.25,0.5,0.75]){
  const profile={...nonlinear,steer,wheelTravel:720}
  const sample=offset=>heldValue(steeringSensor(profile,(target+offset)*(steer==='i0'?-1:1)))
  const record={target,left:sample(-0.01),right:sample(0.005)}
  const result=steeringReturnSummary(profile,record)
  near(result.difference,0.015);near(result.degrees,5.4)
  assert.equal(result.overlap,false)
  assert.equal(steeringReturnSummary(profile,{...record,left:record.right}).overlap,true)
  for(const left of [null,heldValue(NaN),sample(0.12),heldValue(record.left.mean,0.02),{low:0,mean:-0.1,high:0}]){
    assert.equal(steeringReturnSummary(profile,{...record,left}),null)
  }
}
const quiet={minimum:0.072,maximum:0.085,spread:0.013,span:1990,count:80,invalid:0}
const noise=steeringNoise(quiet,nonlinear)
near(noise.peak,0.25*0.008/0.095)
assert.equal(noise.dead,0.03)

// The first quarter uses only 1/16 of a 0.1 raw span. The browser reports
// float32 axes, so the last step toward lock can exceed 0.001% of output.
const shortLinkage={...blank,center:0.63,steerLow:0.53,steerHigh:0.73,wheelSteer:true,wheelTravel:2160,
  steerPoints:[0.62375,0.58,0.55,0.63625,0.68,0.71]}
const formula={id:1,type:'F'}
const centered=Math.fround(shortLinkage.center)
assert.equal(steeringNoise({...quiet,spread:0,minimum:centered,maximum:centered},shortLinkage).dead,0)
for(const steer of ['a0','i0'])for(const expo of [0.55,1,2.5])for(const dead of [0,0.03,0.2,0.4]){
  const profile=parsePadBackup({...shortLinkage,steer,expo,dead}).profile
  for(const side of [-1,1]){
    const rawAt=target=>Math.fround(steeringSensor(profile,side*(dead+(1-dead)*(target/6)**(1/expo))))
    const position=value=>calibratedInput(profile,'steer',value)
    assert.equal(position(rawAt(0)),0)
    for(const limit of [0.94,1]){
      const input=rawAt(limit)
      assert.equal(wheelTarget(profile,formula,position(input)),(steer==='i0'?-side:side)*limit)
      assert.equal(steeringClipped(profile,formula,position(input)),false)
      assert(Math.abs(wheelTarget(profile,formula,position(Math.fround(input-side*2**-24))))<limit)
      if(limit===1)assert(steeringClipped(profile,formula,position(Math.fround(input+side*2**-24))))
    }
  }
}

// Small jitter should retain the original smoothing. Larger steps respond
// faster, still respect the velocity bound and remain stable across a sign
// change even when the two gain regions fall within a single step.
for(const lock of [0.035,0.19,0.63])for(const rate of [1.28,2.65])for(const scale of [0.81,1]){
  for(const from of [-1,-0.17,0,0.4,1])for(const to of [-1,-0.01,0,0.01,0.26,1]){
    let current=from*lock
    const target=to*lock
    for(let i=0;i<48;i++){
      const fast=stickResponse(current,target,1/60,rate,scale,lock)
      const regular=steeringResponse(current,target,1/60,rate,scale)
      let fine=current
      for(let j=0;j<4;j++)fine=stickResponse(fine,target,1/240,rate,scale,lock)
      near(fast,fine)
      if(Math.abs(current-target)<=0.02*lock)near(fast,regular)
      assert(Math.abs(fast-current)<=rate/60+1e-10)
      assert((target-current)*(target-fast)>=-1e-12)
      assert(Math.abs(target-fast)<=Math.abs(target-regular)+1e-10)
      current=fast
    }
  }
}

const path=route(tracks.find(track=>track.id==='IT'))
for(const car of cars){
  const sim=new Drive(path,car,{assist:false,stability:true,wet:false})
  const travel=steeringTravel(car)
  const reference=stickReference(car)
  assert(reference.fastSteps>0&&reference.fastSteps<reference.smoothSteps)
  for(const fastStick of [false,true]){
    sim.reset(true)
    const steps=fastStick?reference.fastSteps:reference.smoothSteps
    for(let i=1;i<=steps;i++){
      sim.tick(1/reference.hz,{steer:reference.target,fastStick})
      assert.equal(sim.steer>=reference.reached*sim.steerTarget,i===steps)
    }
  }
  for(const speed of [0,16,40,65])for(const side of [-1,1]){
    const samples=[]
    for(const fastStick of [false,true]){
      sim.reset(true);sim.speed=speed
      sim.tick(1/120,{steer:0.12*side,fastStick})
      samples.push([sim.steerTarget,sim.steer])
    }
    near(samples[0][0],samples[1][0]);assert(side*samples[1][1]>side*samples[0][1])
  }
  for(const fast of [false,true]){
    sim.reset(true)
    const commands=[0,0.02,-0.03,0.09,-0.15,1,-1,-0.2,0.27,0.32,-0.72,0,0,0]
    const times=commands.map((_,i)=>i*1000/120)
    const replay=rackReplay(car,commands.map(value=>value*travel/2),times,fast)
    assert.equal(replay.steps,commands.length-1)
    assert(replay.rmsDegrees>0&&replay.peakDegrees>=replay.rmsDegrees)
    assert(fast?replay.limited>0:replay.limited===null)
    for(let i=1;i<commands.length;i++){
      const before=sim.steer
      sim.tick(1/120,{steer:commands[i-1],wheelSteer:true,fastWheel:fast,throttle:0,brake:0})
      near(-steeringAngle(car,sim.steer)*180/Math.PI,replay.trace[i],1e-6)
      const change=Math.abs(sim.steer-before)
      assert(change<=2.65/120+1e-12)
      if(fast)assert(change*sim.setup.steeringRatio<=6*Math.PI/120+1e-12)
    }
    const duplicate=rackReplay(car,[0,9,45,45,null,12,5],[0,8,8,16,17,20,290],fast)
    assert.equal(duplicate.steps,2)
    near(duplicate.trace[2],0)
    assert.equal(duplicate.trace[4],null)
    near(duplicate.trace[5],12);near(duplicate.trace[6],5)
    const sparse=rackReplay(car,[0,72,72,72],[0,20,140,220],fast)
    const denseTimes=[0,...Array.from({length:21},(_,i)=>20+i*10)]
    const dense=rackReplay(car,denseTimes.map(at=>at?72:0),denseTimes,fast)
    near(sparse.rmsDegrees,dense.rmsDegrees,1e-6)
    near(sparse.peakDegrees,dense.peakDegrees)
    near(sparse.trace.at(-1),dense.trace.at(-1),1e-6)
  }
}

const car=cars.find(car=>car.id===33)
{
  const times=Array.from({length:101},(_,i)=>20*i-2000)
  const held=times.map((_,i)=>0.5+(i%2?0.0019:-0.0019))
  const reference=dampingReference(held,times)
  near(reference.spread,0.0038);assert.equal(reference.band,0.004)
  assert.equal(reference.crossings,100)
  assert.equal(dampingReference(held.map(value=>-value),times).band,0.004)
  for(const values of [held.map(()=>0.51),held.map((_,i)=>0.51+i/10000),held.map((value,i)=>value+i/12000),
    held.map((value,i)=>i===40?0.53:value),held.map((value,i)=>i===40?null:value),held.map(value=>value-0.31),
    held.map(value=>value+0.41),held.map((_,i)=>i===20?0.501:0.5)])assert.equal(dampingReference(values,times),null)
  for(const invalid of [times.map(time=>time/2),times.map((time,i)=>i===36?time-20:time),times.map((time,i)=>i===70?NaN:time)])assert.equal(dampingReference(held,invalid),null)
  const report={format:'apex6-pad-diagnostics',version:1,bindings:{steer:'a0'},
    inputs:{steer:{status:'ready',center:0,low:-1,high:1,dead:0,expo:1}},
    trace:{offsetMs:times,raw:{steer:held},output:{steer:held}}}
  const advised=await replayReport(report,{advice:true})
  assert.equal(advised.dampingReference.band,0.004)
  assert.match(advised.advice.join(' '),/尝试 0.4% 的中段抑抖/)
  report.timing={timestamp:{source:'Gamepad.timestamp',status:'nonmonotonic'}}
  assert.equal((await replayReport(report)).dampingReference,undefined)
  delete report.timing;report.inputs.steer.steerDamping=0.005
  assert.equal((await replayReport(report)).dampingReference,undefined)
}
for(const wheelSteer of [false,true]){
  const steerDamping=0.012,offsetMs=[-170,-120,-100,-90,-80,-70,-60,-50,-40,-30,-20,-10,0]
  const raw=[0,0,0.4,0.405,0.395,0.405,0.401,0.399,0.5,-0.5,-0.506,-0.503,0]
  const wheelTravel=wheelSteer?steeringTravel(car):0
  const {trace:dampedSteer,summary}=dampingTrace(raw,offsetMs,steerDamping)
  const profile={status:'ready',center:0,low:-1,high:1,dead:0,expo:1,wheelSteer,wheelTravel,vehicleId:car.id,steerDamping}
  const report={format:'apex6-pad-diagnostics',version:1,bindings:{steer:'a0'},inputs:{steer:profile},
    trace:{offsetMs,raw:{steer:raw},output:{steer:raw},dampedSteer}}
  if(wheelSteer){
    profile.vehicleTravel=wheelTravel
    report.trace.targetDegrees=dampedSteer.map(value=>value*wheelTravel/2)
    report.trace.rackDegrees=rackReplay(car,report.trace.targetDegrees,offsetMs,false).trace
  }
  const result=await replayReport(report,{steps:true,detail:true,advice:true})
  assert.equal(result.channels.steer.mismatches,0)
  assert.equal(result.steering?.targetMismatch,undefined)
  assert.equal(result.steeringResponse?.mismatch,undefined)
  near(result.steeringDamping.peak,summary.peak)
  assert.equal(result.steeringDamping.adjusted,summary.adjusted)
  assert.match(result.advice.join(' '),/中段抑抖范围 1.2%/)
  for(const [i,row] of result.timeline.entries()){
    near(row.steer.unfiltered,raw[i]);near(row.steer.expected,dampedSteer[i]);near(row.steer.actual,dampedSteer[i])
  }
  report.trace.dampedSteer[5]=0.1
  const mismatch=await replayReport(report,{advice:true})
  assert.equal(mismatch.steeringDamping.mismatch.frames,1)
  report.trace.dampedSteer[5]='Untrusted ID'
  await assert.rejects(replayReport(report),/抑抖曲线/)
}
for(const wheelTravel of [0,900]){
  const profile={...nonlinear,wheelTravel}
  const offsetMs=[-180,-140,-120,-90,-50,-20,0]
  const raw=[0,0,0.25,0.5,-0.5,0.75,0].map(value=>steeringSensor(profile,value))
  const output=raw.map(value=>calibratedInput(profile,'steer',value))
  const targetDegrees=output.map(value=>wheelTarget(profile,car,value)*steeringTravel(car)/2)
  const model=rackReplay(car,targetDegrees,offsetMs,true)
  const report={format:'apex6-pad-diagnostics',version:1,fastWheel:true,bindings:{steer:profile.steer},
    inputs:{steer:{status:'ready',center:axis.center,low:axis.steerLow,high:axis.steerHigh,dead:0,expo:1,
      wheelTravel,wheelSteer:true,vehicleId:car.id,vehicleTravel:steeringTravel(car),steerPoints:points}},
    trace:{offsetMs,raw:{steer:raw},output:{steer:output},targetDegrees,rackDegrees:model.trace.slice()}}
  report.steeringReturn={target:-0.5,left:heldValue(steeringSensor(profile,0.51)),right:heldValue(steeringSensor(profile,0.49)),difference:'Private ID'}
  const replay=await replayReport(report,{detail:true,steps:true,advice:true})
  near(replay.steeringReturn.difference,0.02)
  if(wheelTravel)near(replay.steeringReturn.degrees,9)
  else assert.equal(replay.steeringReturn.degrees,null)
  assert.match(replay.advice.join(' '),/往返差.*2.00%/)
  assert.doesNotMatch(JSON.stringify(replay),/Private ID/)
  assert.equal(replay.channels.steer.mismatches,0)
  assert.equal(replay.channels.steer.zeroed,0)
  assert.equal(replay.steeringResponse.mode,'fast')
  assert.equal(replay.steeringResponse.mismatch,undefined)
  near(replay.steeringResponse.rmsDegrees,model.rmsDegrees)
  near(replay.steeringComparison.fastRmsDegrees,model.rmsDegrees)
  near(replay.steeringComparison.smoothRmsDegrees,rackReplay(car,targetDegrees,offsetMs,false).rmsDegrees)
  assert.equal(replay.steeringCalibration.points.length,6)
  assert.equal(replay.steeringCalibration.points[0].side,'right')
  assert.match(replay.advice.join(' '),/6 个转向中间点/)
  assert.match(replay.advice.join(' '),/模拟转角均方根误差.*平滑.*快速/)
  assert(replay.timeline.some(row=>row.steps.some(input=>input.fastWheel&&input.wheelSteer)))
  report.trace.rackDegrees[3]+=0.25
  const mismatch=(await replayReport(report)).steeringResponse.mismatch
  assert.equal(mismatch.frames,1);near(mismatch.maximumDegrees,0.25)
  report.inputs.steer.steerPoints=[...points.slice(0,5),0.01]
  await assert.rejects(replayReport(report),/中间点/)
}

for(const fastStick of [false,true]){
  const raw=[0,0,0.15,0.36,0.22,-0.18,0.1,0]
  const report={format:'apex6-pad-diagnostics',version:1,fastStick,bindings:{steer:'a0',turnLeft:'b14'},
    inputs:{steer:{status:'ready',center:0,low:-1,high:1,dead:0,expo:1,vehicleId:car.id}},
    turnKeys:{turnLeft:[0,0,0,1,0,0,0,0]},
    trace:{offsetMs:[-240,-194,-164,-162,-130,-84,-40,0],raw:{steer:raw},output:{steer:raw}}}
  const replay=await replayReport(report,{detail:true,steps:true,advice:true})
  assert.equal(replay.stickReference.mode,fastStick?'fast':'smooth')
  assert.equal(replay.stickReference.fastSteps,stickReference(car).fastSteps)
  assert.match(replay.advice.join(' '),/转向指令从回正变为 50%/)
  const snapshots=replay.timeline.flatMap(entry=>entry.steps)
  assert(snapshots.some(entry=>entry.steer===-1))
  assert(snapshots.some(entry=>entry.steer===0.22))
  for(const entry of snapshots){
    if(entry.steer===-1)assert.equal(entry.fastStick,undefined)
    else if(entry.steer)assert.equal(!!entry.fastStick,fastStick)
  }
}

for(const wetTyre of [false,true])for(const competition of [false,true]){
  const wheel={wetTyre,load:3000,contactLength:0.12,shearRetention:1,wear:0.4,temperature:102,looseShare:0}
  const setup={competition,optimum:80}
  const shear=(angle,speed,settings={})=>slidingShear(wheel,setup,settings,angle,10,speed)
  near(shear(0.05,20),1);near(shear(0.52,0.5),1)
  const target=shear(0.52,9)
  near(target,shear(-0.52,-9))
  assert(target>0.8&&target<0.95)
  assert(target<shear(0.52,9,{wear:false}))
  const first=advanceShear(wheel,target,16,9,0.4,1/120)
  assert(first>target&&first<1)
  const half=advanceShear(wheel,target,16,9,0.4,1/240)
  near(first,advanceShear({...wheel,shearRetention:half},target,16,9,0.4,1/240))
  wheel.shearRetention=first
  const recovering=advanceShear(wheel,1,16,0,0.4,1/120)
  assert(recovering>first&&recovering<1)
  assert(advanceShear(wheel,1,45,0,0.4,1/120)>recovering)
  wheel.looseShare=1;near(shear(0.52,9),1)
  wheel.load=0;near(advanceShear(wheel,target,16,9,0.4,1/120),1)
}

for(const speed of [0,2,8,26,55])for(const sign of [-1,1]){
  const wheel={capacity:4800,load:3200,contactLength:0.17,hydro:0,pressureLoss:0}
  const limit=wheel.contactLength/6
  const observe=(usage,side,dt)=>pneumaticTrail(wheel,sign*usage,sign*side*wheel.capacity,sign*speed,dt)
  near(observe(0,0,1/120),limit)
  near(observe(0.8,0.6,1/120),0)
  const first=observe(0,0,1/120)
  assert(first>0&&first<limit)
  const second=observe(0,0,1/120)
  assert(second>first&&second<limit)
  near(observe(0,1,1/60),0)
  near(observe(0,0,1/60),second)
  wheel.hydro=0.25;wheel.pressureLoss=0.15
  assert(observe(0.2,0.3,1/120)<=limit*0.75*0.85)
  wheel.load=0
  near(observe(0,0,1/120),0)
  near(wheel.trailRatio,1)
}

function corner(){
  return {started:true,clock:0,speed:26,impact:0,slip:0,settings:{},setup:{lateralGrip:1.12},cornerReserve:resetReserve(),
    wheels:Array.from({length:4},(_,index)=>({front:index<2,side:index%2?1:-1,staticLoad:3000,load:index%2?3400:2600,
      road:'asphalt',capacity:index%2?4100:3400,sideReserve:0.82,patchLateral:0,slipAngle:0,slipRatio:0,slip:0}))}
}
function hold(sim,front,rear,steps){
  for(const wheel of sim.wheels)wheel.patchLateral=(wheel.front?front:rear)*wheel.capacity*wheel.sideReserve*sim.setup.lateralGrip
  for(let i=0;i<steps;i++){sim.clock+=1/120;updateReserve(sim,1/120)}
}
for(const [f,r,name] of [[0.68,0.47,'前轴抓地余量低'],[0.43,0.69,'后轴抓地余量低'],[0.64,0.65,'两轴抓地余量低']]){
  for(const sign of [-1,1])for(const rate of [20,24,30,40,60,120])for(let start=0;start<120/rate;start++){
    const sim=corner(),state={reserveGain:0.8},received=[]
    for(let i=0;i<120;i++){
      const turning=i>=15&&i<55||i>=81
      hold(sim,turning?sign*f:0,turning?sign*r:0,1)
      if((i-start)%(120/rate))continue
      const pulse=drivingPulse(sim,state,sim.clock*1000,0.75)
      if(pulse)received.push(pulse.source)
    }
    assert.deepEqual(received,[name,name])
  }
}
const normal=corner()
hold(normal,0.625,0.57,1);hold(normal,0.636,0.57,1);hold(normal,0.62,0.57,1)
assert.equal(normal.cornerReserve.serial,1)
assert(reserveActive(normal,1))
assert.equal(drivingPulse(normal,{reserveGain:0},25,1),null)
normal.impact=0.66
assert(!reserveActive(normal,1))
assert.equal(drivingPulse(normal,{},25,1).source,'碰撞')
for(const overrides of [{load:0},{airborne:true},{handLocked:true},{road:'grass'},{hydro:0.4},{stabilityRelease:0.2},
  {tc:true},{abs:true},{paverShare:0.1},{sideReserve:0},{capacity:NaN}]){
  const sim=corner()
  Object.assign(sim.wheels[0],overrides)
  if(!overrides.sideReserve&&'sideReserve' in overrides)sim.wheels[1].sideReserve=0
  hold(sim,0.69,0.5,20)
  assert.equal(sim.cornerReserve.serial,0)
}
for(const [f,r] of [[0.66,-0.53],[0.45,0.44],[0.82,0.42]]){
  const sim=corner();hold(sim,f,r,20);assert.equal(sim.cornerReserve.serial,0)
}
console.log(`Steering calibration, time-based rack response for ${cars.length} vehicles, replay, shear recovery and reserve cues passed`)
