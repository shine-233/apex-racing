import assert from 'node:assert/strict'
import {axisSample,controllerReport,parsePadBackup,recordControllerSignals,recordSensorFrame} from './controls.js'
import {replayReport} from './pad-report-replay.mjs'
import {cars,route,tracks} from './catalog.js'
import {Drive} from './drive.js'
import {steeringAngle,steeringTravel} from './steering.js'

const environment=()=>['performance','document','navigator','localStorage'].map(name=>Object.getOwnPropertyDescriptor(globalThis,name))
const original=environment()
const pedal={status:'ready',rest:0,full:1,dead:0,expo:1}
const inverted={...pedal,rest:0.92,full:0.08}
const steer={status:'ready',center:0.2,low:-0.6,high:0.8,dead:0,expo:1}

function report(offsetMs,bindings,inputs,raw,output){
  return {format:'apex6-pad-diagnostics',version:1,bindings,inputs,trace:{offsetMs,raw,output}}
}

function checkFrames(summary,field,expected){
  assert.equal(summary.frames,expected.length)
  assert.equal(summary.channels[field].mismatches,0)
  for(const [index,value] of expected.entries()){
    const actual=summary.timeline[index][field].actual
    assert(Math.abs(actual-value)<1e-7,`${field} frame ${index}: ${actual} != ${value}`)
  }
}

const analog=report([-135,-100,-75,-50,-25,0],
  {steer:'i17',throttle:'f7',brake:'b9',hand:'n3'},
  {steer,throttle:pedal,brake:inverted,hand:pedal},
  {steer:[0.2,0.2,-0.2,0.5,-0.6,0.8],throttle:[-1,-1,0,1,-1,0.5],brake:[0.92,0.92,0.5,0.08,0.92,0.71],hand:[0,0,-0.4,-1,0.8,0]},
  {steer:[0,0,0.5,-0.5,1,-1],throttle:[0,0,0.5,1,0,0.75],brake:[0,0,0.5,1,0,0.25],hand:[0,0,0.4,1,0,0]})
const result=await replayReport(analog,{detail:true,advice:true})
assert.equal(result.splitPedals,false)
assert.equal(result.spanMs,135)
assert.equal(result.curvePreview,undefined)
{
  const values={throttle:[0,0.8,0.5,0.2,0],brake:[0,0,0.2,0.75,0.9]}
  const control=report([-100,-80,-50,-35,0],{throttle:'b0',brake:'b1'},{throttle:pedal,brake:pedal},values,values)
  control.pedalHandoff={latest:'Private ID'}
  const response=await replayReport(control,{advice:true})
  assert.deepEqual(response.pedalHandoff.latest,{phase:'overlap',from:'throttle',to:'brake',observedMs:50,minimumMs:15,maximumMs:80})
  assert.equal(response.pedalHandoff.simultaneous,2)
  assert.doesNotMatch(JSON.stringify(response),/Private ID/)
  assert.match(response.advice.join(' '),/油门转刹车.*重叠约 50 毫秒/)
}
{
  const withCurves=await replayReport({...analog,curvePreview:'Private ID'},{curves:true})
  const {steer,throttle,brake}=withCurves.curvePreview
  assert.equal(withCurves.timeline,undefined)
  assert.equal(withCurves.curvePreview.hand,undefined)
  assert.deepEqual(steer.map(point=>point.travel),[-1,-0.75,-0.5,-0.25,0,0.25,0.5,0.75,1])
  assert.deepEqual(throttle.map(point=>point.raw),[-1,-0.5,0,0.5,1])
  assert.equal(steer[2].raw,0.5)
  assert(Math.abs(steer[6].raw+0.2)<1e-10)
  assert(Math.abs(steer[6].command-0.5)<1e-10)
  assert.equal(steer[6].degrees,null)
  assert(Math.abs(brake[1].raw-0.71)<1e-10)
  assert(Math.abs(brake[1].command-0.25)<1e-10)
  assert.doesNotMatch(JSON.stringify(withCurves),/Private ID/)
  const wheel=structuredClone(analog)
  Object.assign(wheel.inputs.steer,{wheelSteer:true,wheelTravel:720,vehicleId:24,vehicleTravel:360})
  const fixed=await replayReport(wheel,{curves:true})
  assert.equal(fixed.curvePreview.steer[0].degrees,-180)
  assert.equal(fixed.curvePreview.steer.at(-1).degrees,180)
}
for(const [field,expected] of Object.entries(analog.trace.output)){
  checkFrames(result,field,expected)
  assert.equal(result.channels[field].firstNonzeroMs,-75)
  assert.equal(result.channels[field].zeroed,0)
}
assert.deepEqual(environment(),original)

const recovery=report([-170,-150,-130,-110,-90,-70,-50,-35,0],
  {steer:'i17',brake:'b9'},{steer,brake:inverted},
  {steer:[0.2,0.2,-0.6,0.2,0.2,0.2,null,0.8,-0.6],brake:[0.08,0.92,0.08,null,0.08,0.89,0.08,0.92,0.5]},
  {steer:[0,0,1,0,0,0,null,-1,1],brake:[1,0,1,null,1,1/28,1,0,0.5]})
const guarded=await replayReport(recovery,{detail:true,advice:true})
checkFrames(guarded,'steer',[0,0,0,0,0,0,0,0,0])
checkFrames(guarded,'brake',[0,0,1,0,0,0,0,0,0.5])
assert.deepEqual(guarded.channels.steer,{invalid:1,zeroed:3,mismatches:0,peak:0,firstNonzeroMs:null})
assert.deepEqual(guarded.channels.brake,{invalid:1,zeroed:4,mismatches:0,peak:1,firstNonzeroMs:-130})
assert.match(guarded.advice.join('\n'),/130.*35/)
assert.match(guarded.advice.join('\n'),/170.*松开刹车/)
assert.deepEqual(environment(),original)
console.log('Analog controls and guarded recovery passed')

const motorReport={...analog,vibration:{enabled:true,strength:0.75,dualRumble:true,triggerRumble:true,pulse:false,
  responses:{'trigger-rumble':{complete:0,rejected:3,timeout:1,preempted:2,recovered:0},
    'dual-rumble':{complete:4,rejected:0,timeout:0,preempted:0,recovered:3}}}}
const feedbackNotes=async vibration=>(await replayReport({...analog,vibration},{advice:true})).advice.join('\n')
const motorNotes=await feedbackNotes(motorReport.vibration)
{
  const vehicle={speedKmh:105.2,beforeStrong:0.46,beforeWeak:0.12,absWheels:5,absLevel:0.86,brake:0.56}
  const abs={type:'trigger-rumble',strongMagnitude:0.26,weakMagnitude:0.14,leftTrigger:0.39,rightTrigger:0,duration:45,vehicle}
  const read=command=>feedbackNotes({driveSignals:{abs:command,'Private ID':command}})
  assert.match(await read(abs),/驾驶ABS.*左前、左后轮.*105.2 km\/h.*86%.*56%.*46%.*握把强 26%、弱 14%.*扳机左 39%、右 0%/)
  const fallback=await read({...abs,type:'pulse',strength:0.42,recovered:true,source:'Private ID'})
  assert.match(fallback,/回退后请求单马达 42%.*45 毫秒/)
  assert.doesNotMatch(fallback,/Private ID|扳机左/)
  for(const override of [{duration:0},{duration:'Private ID'},{leftTrigger:1.1},{strongMagnitude:-1},{type:'Private ID'},
    {vehicle:{...vehicle,absLevel:2}},{vehicle:{...vehicle,speedKmh:'Private ID'}},{vehicle:{...vehicle,beforeStrong:null}}]){
    assert.doesNotMatch(await read({...abs,...override}),/驾驶ABS|Private ID/)
  }
  assert.doesNotMatch(await read({...abs,vehicle:{...vehicle,absWheels:'Private ID',brake:'Private ID',curbLevel:{toString:'Private ID'}}}),/Private ID|制动输入|混合请求/)
}
assert.match(motorNotes,/扳机接口.*3 次拒绝.*1 次超时.*2 次被中断/)
assert.match(motorNotes,/握把双马达.*3 次.*接替/)
assert.match(motorNotes,/单侧试振/)
const timingReport={lastCommand:{recovered:true},lastTiming:{totalMs:110,routeMs:60,fallbackWaitMs:50}}
assert.match(await feedbackNotes(timingReport),/回退前等待了 50 毫秒/)
for(const overrides of [{totalMs:111},{fallbackWaitMs:'Private ID'},{routeMs:-1,totalMs:49},{fallbackWaitMs:49,totalMs:109}]){
  assert.doesNotMatch(await feedbackNotes({...timingReport,lastTiming:{...timingReport.lastTiming,...overrides}}),/回退前等待|Private ID/)
}
assert.doesNotMatch(await feedbackNotes({...timingReport,lastCommand:{recovered:false}}),/回退前等待/)
const distribution=(medianMs,p95Ms=medianMs,maximumMs=p95Ms)=>({medianMs,p95Ms,maximumMs})
const timingWindow={samples:35,recovered:3,total:distribution(47,104,115),route:distribution(47,48,52),requested:distribution(45),fallback:distribution(60,65)}
const notesForWindow=stats=>feedbackNotes({timingSummary:{drive:{'dual-rumble':stats,'Private ID':timingWindow},'Private ID':{pulse:timingWindow}}})
const windowAdvice=await notesForWindow(timingWindow)
assert.match(windowAdvice,/驾驶.*握把双马达.*35 次.*45 毫秒.*47 毫秒.*95%.*104 毫秒.*3 次回退.*60 毫秒/)
assert.match(windowAdvice,/无法测量实体马达启动延迟/)
assert.doesNotMatch(windowAdvice,/Private ID|单马达/)
for(const bad of [{samples:0},{samples:65},{samples:3.5},{recovered:36},{recovered:0},{recovered:-2},{requested:distribution('Private ID')},
  {requested:distribution(0)},{total:distribution(48,44)},{fallback:null},{fallback:distribution(100,116)},
  {route:distribution(45,47,48)},{route:distribution(48,52)},{route:distribution(47,48,60001)}]){
  assert.doesNotMatch(await notesForWindow({...timingWindow,...bad}),/Private ID|接口完成耗时|单马达/)
}
const manualOff=await feedbackNotes({enabled:false,strength:0.75})
assert.match(await feedbackNotes({steeringGain:0,absGain:0,curbGain:0,impactGain:0,tractionGain:0,slideGain:0}),/回正、ABS、路肩、碰撞、牵引力与空转、侧滑振动比例为 0%/)
assert.doesNotMatch(await feedbackNotes({enabled:false,curbGain:0}),/路肩振动比例/)
assert.doesNotMatch(await feedbackNotes({impactGain:'Private ID',absGain:false,steeringGain:'0'}),/Private ID|振动比例为 0%/)
assert.match(manualOff,/路感振动已关闭/)
assert.match(await feedbackNotes({enabled:true,strength:0}),/驾驶振动强度为 0%/)
assert.match(await feedbackNotes({enabled:true,strength:0.9,pulse:false,triggerRumble:false,dualRumble:false}),/未报告可用的振动接口/)
const badStats=await feedbackNotes({responses:{'Private ID':{timeout:3},'dual-rumble':{complete:0,recovered:2,rejected:-1,timeout:'Private ID'}}})
assert.doesNotMatch(badStats,/Private ID|接替|拒绝|超时/)
console.log('Vibration advice distinguishes disabled output, driver failures and successful fallback without device data')

const gripAdvice=lastCommand=>feedbackNotes({lastCommand})
for(const type of ['trigger-rumble','dual-rumble'])for(const name of ['路肩','草地','植草砖','砂石','缓冲区','轮圈冲击','轮圈受损','轮胎失压','胎面磨平','后视镜擦碰','侧碰撞'])for(const left of [true,false]){
  const source=(left?'左':'右')+name
  const sample={type,source,strongMagnitude:left?0.6:0.3,weakMagnitude:left?0.3:0.6}
  if(name==='后视镜擦碰'||name==='侧碰撞'){
    for(const preview of [undefined,false,1,'Private ID'])assert.doesNotMatch(await gripAdvice({...sample,reverseRoad:true,preview}),/通道比例|Private ID/)
    sample.preview=true
  }
  assert.doesNotMatch(await gripAdvice(sample),/通道比例/)
  assert.match(await gripAdvice({...sample,reverseRoad:true}),/通道比例/)
  assert.doesNotMatch(await gripAdvice({...sample,reverseRoad:true,strongMagnitude:sample.weakMagnitude,weakMagnitude:sample.strongMagnitude}),/通道比例/)
  for(const ratio of [1,0.5]){
    const advice=await gripAdvice({...sample,[left?'strongMagnitude':'weakMagnitude']:0.3*ratio})
    assert(advice.includes(source)&&advice.includes('通道比例'))
  }
}
for(const change of [{type:'pulse'},{source:'右侧碰撞'},{source:'右路肩 Private ID'},{weakMagnitude:NaN},{strongMagnitude:1.1}]){
  assert.doesNotMatch(await gripAdvice({type:'dual-rumble',source:'右路肩',strongMagnitude:0.7,weakMagnitude:0.2,...change}),/通道比例|Private ID/)
}
console.log('Directional preview advice identifies equal or inverted grip requests on both interfaces')

const idleTimes=Array.from({length:26},(_,index)=>(index-25)*60)
const restAxis=idleTimes.map((_,index)=>index%2?0.218:0.206)
const restPedal=idleTimes.map((_,index)=>index%2?0.904:0.92)
const restReport=report(idleTimes,{steer:'i0',brake:'b1'},
  {steer:{...steer,suggestedDead:'Private ID'},brake:{...inverted,advice:'Private ID'}},
  {steer:restAxis,brake:restPedal},{steer:restAxis.map(value=>(0.2-value)/0.6),brake:restPedal.map(value=>(0.92-value)/0.84)})
const idleAdvice=async data=>(await replayReport(data,{advice:true})).advice.join('\n')
const steady=await idleAdvice(restReport)
assert.match(steady,/中心死区.*4%/)
assert.match(steady,/刹车死区可尝试 3%/)
assert.doesNotMatch(steady,/Private ID/)
for(const field of ['steer','brake']){
  const stale=structuredClone(restReport)
  stale.trace.output[field][8]=0.9
  const advice=await idleAdvice(stale)
  const steering=/中心死区.*4%/,braking=/刹车死区可尝试 3%/
  assert.doesNotMatch(advice,field==='steer'?steering:braking)
  assert.match(advice,field==='steer'?braking:steering)
}
for(const mode of ['short','gap','duplicate','old','invalid','moving','covered']){
  const test=structuredClone(restReport)
  if(mode==='short')test.trace.offsetMs=test.trace.offsetMs.map(value=>value/2)
  if(mode==='gap')test.trace.offsetMs[0]=-2000
  if(mode==='duplicate')test.trace.offsetMs[2]=test.trace.offsetMs[1]
  if(mode==='old')test.trace.offsetMs=test.trace.offsetMs.map(value=>value-300)
  if(mode==='covered')test.inputs.steer.dead=test.inputs.brake.dead=0.08
  if(mode==='invalid'||mode==='moving')for(const field of ['brake','steer']){
    test.trace.raw[field][5]=test.trace.output[field][5]=mode==='invalid'?null:1
  }
  assert.doesNotMatch(await idleAdvice(test),/中心死区|刹车死区可尝试|Private ID/,mode)
}
console.log('Resting steering and pedal advice recalculates calibrated noise only from stable recent raw samples')

for(const source of ['primary','paired'])for(const status of ['sparse','unavailable','stale','nonmonotonic']){
  const paired=structuredClone(restReport)
  paired.pedals={bindings:{brake:paired.bindings.brake},inputs:{brake:paired.inputs.brake},
    raw:{brake:paired.trace.raw.brake},output:{brake:paired.trace.output.brake}}
  delete paired.bindings.brake
  delete paired.inputs.brake
  delete paired.trace.raw.brake
  delete paired.trace.output.brake
  const timestamp={source:'Gamepad.timestamp',status,stale:Number(status==='stale'),backwards:Number(status==='nonmonotonic')}
  if(source==='primary')paired.timing={timestamp}
  else paired.pedals.timestamp=timestamp
  const advice=await idleAdvice(paired),exclude=status==='stale'||status==='nonmonotonic'
  assert.equal((advice.match(/静置死区建议/g)??[]).length,Number(exclude))
  if(exclude){
    assert.match(advice,source==='primary'?/主手柄时间戳/:/分体踏板时间戳/)
    assert.match(advice,status==='nonmonotonic'?/出现倒退/:/已超过两秒/)
  }
  assert.equal(/中心死区.*4%/.test(advice),!exclude||source==='paired',`${source} ${status} steering`)
  assert.equal(/刹车死区可尝试 3%/.test(advice),!exclude||source==='primary',`${source} ${status} brake`)
}
for(const timestamp of [undefined,{source:'other',status:'stale'},{source:'Gamepad.timestamp',status:'unknown'}]){
  const missingClock=structuredClone(restReport)
  if(timestamp===undefined)delete missingClock.timing
  else missingClock.timing={timestamp}
  assert.match(await idleAdvice(missingClock),/中心死区.*4%/)
}
console.log('Independent gamepad timestamps isolate stale or nonmonotonic resting calibration advice')

for(const direction of [-1,1])for(const mode of ['a','i']){
  const turn=direction*(mode==='i'?-1:1)
  const held=report(idleTimes,{steer:mode+'0',brake:'b1'},
    {steer,brake:inverted},{steer:idleTimes.map(()=>direction*.95),brake:idleTimes.map(()=>.01)},
    {steer:idleTimes.map(()=>turn),brake:idleTimes.map(()=>1)})
  const advice=await idleAdvice(held)
  assert.match(advice,turn<0?/重新记录最左/:/重新记录最右/)
  assert.match(advice,/满行程 8.3%，刹车已提前达到 100%/)
  assert.doesNotMatch(advice,/死区可尝试|中心死区/)
  held.trace.raw.steer[5]=direction>0?.81:-.61
  held.trace.raw.brake[5]=.075
  assert.doesNotMatch(await idleAdvice(held),/提前达到 100%/)
}
console.log('Steering endpoints and inverted brake overtravel match the live diagnostic thresholds')

const leftTrace=[1,0,1,0.44,0.4,1,0,null,1,0,0]
const rightTrace=[0,0,0,0,0,1,1,0,0,0,1]
const digital=report(leftTrace.map((_,index)=>(index-10)*25),{turnLeft:'b14',turnRight:'b15'},{},{},{})
digital.turnKeys={turnLeft:leftTrace,turnRight:rightTrace}
const turnsOnly=await replayReport(digital,{detail:true,advice:true})
assert.deepEqual(turnsOnly.turnKeys,{left:2,right:2,simultaneous:1,invalid:1,blocked:2})
assert.deepEqual(turnsOnly.timeline.map(row=>row.turnKeys.actual),[0,0,-1,-1,0,0,1,0,0,0,1])
assert.match(turnsOnly.advice.join('\n'),/同时松开/)
assert.match(turnsOnly.advice.join('\n'),/串扰/)
assert.deepEqual(turnsOnly.channels,{})
const hybrid={...analog,bindings:{...analog.bindings,turnRight:'b0'},turnKeys:{turnRight:[0,0,1,1,1,0]}}
const both=await replayReport(hybrid,{detail:true})
assert.deepEqual(both.channels,result.channels)
assert.deepEqual(both.timeline.map(row=>row.turnKeys.actual),[0,0,1,1,1,0])
assert.deepEqual(both.drivingSteer,{axis:3,buttons:3,neutral:0,overridden:2})
assert.deepEqual(both.timeline.map(row=>row.drivingSteer.source),['axis','axis','buttons','buttons','buttons','axis'])
const mixedConflict={...hybrid,bindings:{...hybrid.bindings,turnLeft:'b1'},turnKeys:{...hybrid.turnKeys,turnLeft:[0,0,0,1,0.44,0]}}
const mixedResult=await replayReport(mixedConflict,{advice:true,detail:true})
assert.deepEqual(mixedResult.drivingSteer,{axis:3,buttons:1,neutral:2,overridden:3})
assert.deepEqual(mixedResult.timeline.map(row=>row.drivingSteer.actual),[0,0,1,0,0,-1])
assert.match(mixedResult.advice.join('\n'),/3 帧转向按键改变/)
assert.match(mixedResult.advice.join('\n'),/1 帧按键读数已经回落.*40%/)
assert.deepEqual((await replayReport(mixedConflict,{advice:true})).advice,mixedResult.advice)
const sticky=report([-100,-75,-50,-25,0],{turnLeft:'b1',turnRight:'b2'},{},{},{})
sticky.turnKeys={turnLeft:[0,1,0.5,0.41,0.4],turnRight:[0,0,1,1,1]}
const stickyAdvice=await replayReport(sticky,{advice:true})
assert.match(stickyAdvice.advice.join('\n'),/2 帧按键读数已经回落/)
assert.equal(stickyAdvice.turnKeys.simultaneous,0)
assert.equal(stickyAdvice.turnKeys.right,1)
assert.equal(stickyAdvice.timeline,undefined)
assert.deepEqual((await replayReport(mixedConflict)).drivingSteer,mixedResult.drivingSteer)
await assert.rejects(replayReport({...hybrid,bindings:{...hybrid.bindings,turnRight:'b9'}}),/共用输入/)
assert.equal((await replayReport(hybrid)).timeline,undefined)
await assert.rejects(replayReport({...digital,turnKeys:{turnLeft:[1]}}),/转向按键曲线/)
await assert.rejects(replayReport({...digital,bindings:{turnLeft:'p0'}}),/转向按键映射/)
const oneSide={id:'Custom directional switch',mapping:'',axes:[],buttons:[{value:1}]}
const assigned=parsePadBackup({steer:'-',turnLeft:'b0',throttle:'-',brake:'-',hand:'-'}).profile
const missing=leftTrace.map(()=>NaN)
const keyStats={now:350,times:leftTrace.map((_,index)=>100+25*index),values:[missing,missing,missing],raw:[NaN,NaN,NaN],axes:[],ranges:[],axisInvalid:[],buttons:[],turnKeys:{turnLeft:leftTrace,turnRight:missing}}
const singleTurn=JSON.parse(JSON.stringify(controllerReport(keyStats,assigned,oneSide,true)))
const singlePlayback=await replayReport(singleTurn,{detail:true,advice:true})
assert.deepEqual(singlePlayback.timeline.map(row=>row.turnKeys.actual),[0,0,-1,-1,0,-1,0,0,0,0,0])
assert.equal(singlePlayback.turnKeys.invalid,1)
assert.equal(singlePlayback.turnKeys.blocked,2)
assert.match(singlePlayback.advice.join('\n'),/松开左转按键/)
assert.doesNotMatch(singlePlayback.advice.join('\n'),/同时松开/)
assert(!JSON.stringify(singlePlayback).includes(oneSide.id))
assert.deepEqual(environment(),original)
console.log('Digital turn keys replay held inputs, recovery and conflicts independently of analog steering')
for(const status of ['nonmonotonic','stale'])for(const interval of [0,30,251]){
  const timing={timestamp:{source:'Gamepad.timestamp',status}}
  const sample={...report([-interval,0],{turnLeft:'b0'},{},{},{}),timing,turnKeys:{turnLeft:[0,1]}}
  const advice=(await replayReport(sample,{advice:true})).advice.join('\n')
  assert.match(advice,status==='nonmonotonic'?/主手柄时间戳出现倒退/:/主手柄时间戳更新时已超过两秒/)
  assert.doesNotMatch(advice,/静置死区/)
  if(interval===0)assert.match(advice,/采样时间相同/)
  if(interval===251)assert.match(advice,/间隔超过 250 毫秒/)
}
console.log('Six digital-only reports retain timestamp warnings alongside duplicate and missing frames')

const veryShort={...report([-26,-22,-18,-14,-10,-6,0],{turnRight:'b9'},{},{},{}),turnKeys:{turnRight:[0,1,0,0,0,0,0]}}
const stepped=await replayReport(veryShort,{steps:true,detail:true,advice:true})
assert.deepEqual(stepped.steps,{hz:120,count:3,withoutStep:3,clamped:0,left:0,right:1,turnTaps:1,drs:0})
assert.deepEqual(stepped.timeline.map(frame=>frame.steps.map(input=>input.steer)),[[],[],[],[1],[],[0],[0]])
assert.match(stepped.advice.join('\n'),/1 次转向短按/)
assert.deepEqual((await replayReport(veryShort,{steps:true})).steps,stepped.steps)
const simultaneous={...veryShort,bindings:{...veryShort.bindings,turnLeft:'b8'},turnKeys:{...veryShort.turnKeys,turnLeft:veryShort.turnKeys.turnRight}}
const neutralTap=await replayReport(simultaneous,{steps:true,detail:true})
assert.equal(neutralTap.steps.turnTaps,1)
assert.equal(neutralTap.timeline.flatMap(frame=>frame.steps).filter(input=>input.steerNeutral).length,1)
for(const end of [0,null,0.8]){
  const values=[0,0,0.8,end,end,0]
  const flick=report([-60,-18,-15,-12,-9,0],{steer:'a0'},
    {steer:{...steer,center:0,low:-1,high:1}},{steer:values},{steer:values})
  const replay=await replayReport(flick,{steps:true,detail:true,advice:true})
  assert.equal(replay.steps.turnTaps,0)
  assert.equal(replay.steps.axisTaps,Number(end===0))
  assert.equal(replay.steps.right,Number(end!==null))
  if(end===0)assert.match(replay.advice.join('\n'),/转向轴有 1 次短暂偏转/)
  assert.doesNotMatch(replay.advice.join('\n'),/转向短按/)
}
const activeAxis=report([-100,-60,-56,-52,-48,-44,0],{steer:'a0',turnRight:'b9'},
  {steer:{...steer,center:0,low:-1,high:1}},{steer:[0,0,0,-1,-1,-1,-1]},{steer:[0,0,0,-1,-1,-1,-1]})
activeAxis.turnKeys={turnRight:[0,0,1,0,0,0,0]}
const resumedAxis=await replayReport(activeAxis,{steps:true,detail:true})
assert.equal(resumedAxis.steps.turnTaps,0)
assert.equal(resumedAxis.timeline.at(-1).steps.at(-1).steer,-1)
const interruptedTap={...veryShort,trace:{offsetMs:[-500,-496,-492,-300,-200,-10,0]}}
const expired=await replayReport(interruptedTap,{steps:true})
assert.equal(expired.steps.clamped,2)
assert.equal(expired.steps.turnTaps,0)
assert.equal(expired.steps.right,0)
const longFrames=[-1000,-850.01,-850,-700,-549.99,-299.99,0]
const limits=await replayReport({...veryShort,trace:{offsetMs:longFrames},turnKeys:{turnRight:longFrames.map(()=>0)}},{steps:true,detail:true})
assert.equal(limits.steps.clamped,3)
assert.deepEqual(limits.timeline.map(frame=>frame.steps.length),[0,17,1,18,18,18,18])
console.log('Fixed 120 Hz playback consumes short steering taps once and respects active wheels and elapsed caps')

for(const field of ['throttle','brake'])for(const paired of [false,true]){
  for(const mode of ['short','peak','held','invalid','expired','noise','opposite']){
    const other=field==='brake'?'throttle':'brake'
    const times=[0,4,9,10,14,20,26]
    if(mode==='expired'){times[5]=130;times[6]=140}
    const values=[0,0,0,mode==='noise'?.02:.7,mode==='peak'?.9:mode==='invalid'?null:mode==='held'?.7:0,mode==='held'?.7:0,0]
    const opposite=times.map((_,index)=>mode==='opposite'&&index===4?.5:0)
    const raw=values.map(value=>value===null?null:.92-value*.84)
    const source=report(times.map(time=>time-times.at(-1)),{[field]:'b1',[other]:'b2'},
      {[field]:inverted,[other]:pedal},{[field]:raw,[other]:opposite},{[field]:values,[other]:opposite})
    if(paired){
      source.pedals={bindings:source.bindings,inputs:source.inputs,raw:source.trace.raw,output:source.trace.output}
      source.bindings={};source.inputs={};source.trace.raw={};source.trace.output={}
    }
    const playback=await replayReport(source,{steps:true,detail:true,advice:true})
    const applied=playback.timeline.flatMap(row=>row.steps.map(step=>step[field])).filter(value=>value>1e-7)
    const label=`${field} paired ${paired} ${mode}`
    const short=mode==='short'||mode==='peak'
    assert.equal(applied.length,Number(short||mode==='held'),label)
    if(applied.length)assert(Math.abs(applied[0]-(mode==='peak'?.9:.7))<1e-7,label)
    assert.equal(playback.steps.pedalTaps?.[field]??0,Number(short),label)
    if(short)assert.match(playback.advice.join('\n'),/1 次短踩/,label)
  }
}
console.log('Inverted primary and split pedals retain short peaks for one step and cancel stale or conflicting input')

const levels=[1,0.1,0.99,0.09,0.5,0.51,0.49,0.41,0.4,null,1,0,1]
const drsTimes=levels.map((_,index)=>(index-levels.length+1)*30)
const drs={pressAbove:0.5,releaseAtOrBelow:0.4,values:levels}
const drsOnly={...report(drsTimes,{drs:'p4'},{},{},{}),drs}
const request=await replayReport(drsOnly,{advice:true,detail:true})
assert.deepEqual(request.drs,{requested:4,blocked:3,invalid:1,held:2})
assert.deepEqual(request.timeline.map(row=>Number(row.drs.requested)),[0,0,0,0,0,1,1,1,0,0,0,0,1])
assert.match(request.advice.join('\n'),/DRS 有 3 帧.*10%/)
assert.match(request.advice.join('\n'),/2 帧已降至.*40%/)
const drsCapture={...keyStats,now:600,times:drsTimes.map(time=>600+time),drs:levels.map(value=>value??NaN),turnKeys:null}
const drsConfig=parsePadBackup({steer:'-',throttle:'-',brake:'-',hand:'-',drs:'b0'}).profile
const drsExport=JSON.parse(JSON.stringify(controllerReport(drsCapture,drsConfig,oneSide,true)))
assert.deepEqual(drsExport.drs,drs)
const drsReplay=await replayReport(drsExport,{detail:true})
assert.deepEqual(drsReplay.timeline,request.timeline)
assert(!JSON.stringify(drsReplay).includes(oneSide.id))
const drsKeys={...drsOnly,bindings:{drs:'b5',turnRight:'b6'},turnKeys:{turnRight:levels}}
const keysRequest=await replayReport(drsKeys,{detail:true})
assert.deepEqual(keysRequest.drs,request.drs)
assert.equal(keysRequest.turnKeys.right,request.drs.requested)
await assert.rejects(replayReport({...drsOnly,drs:{...drs,values:[1]}}),/DRS 曲线/)
await assert.rejects(replayReport({...drsOnly,drs:{...drs,pressAbove:0.6}}),/DRS 按下/)
await assert.rejects(replayReport({...drsOnly,bindings:{drs:'i1'}}),/DRS 映射/)
const sharedDrs={...drsKeys,bindings:{drs:'b05',turnRight:'b5'}}
assert.deepEqual((await replayReport(sharedDrs)).drs,request.drs)
await assert.rejects(replayReport({...sharedDrs,turnKeys:{turnRight:levels.map(()=>0)}}),/DRS 与共用输入/)
const sharedAxis={...report([-120,-80,-40,0],{throttle:'p7',drs:'r07'},
  {throttle:pedal},{throttle:[1,0,-1,null]},{throttle:[1,0,0,null]}),drs:{...drs,values:[0,0.5,1,null]}}
const replayAxis=await replayReport(sharedAxis,{detail:true})
assert.deepEqual(replayAxis.timeline.map(row=>row.drs.requested),[false,false,true,false])
await assert.rejects(replayReport({...sharedAxis,drs:{...drs,values:[0,0.5,1,0]}}),/DRS 与共用输入/)
for(const mode of ['b','p','n','f','r'])for(const precision of [Number,Math.fround]){
  const raw=[0.1,1,0.099,0.5,0.501,0.401,0.4,0.5,1].map(value=>precision(mode==='n'?-value:mode==='f'?2*value-1:mode==='r'?1-2*value:value))
  const values=raw.map(value=>mode==='n'?-value:mode==='f'?(1+value)/2:mode==='r'?(1-value)/2:value)
  const capture=report(values.map((_,index)=>(index-values.length+1)*20),{drs:mode+'1'},{},{},{})
  capture.drs={...drs,values}
  const standalone=await replayReport(capture,{detail:true,steps:true})
  capture.bindings.hand=mode+'1'
  capture.switches={hand:raw}
  const shared=await replayReport(capture,{detail:true,steps:true})
  const label=`${mode} ${precision.name}`
  assert.deepEqual(standalone.timeline.map(row=>Number(row.drs.requested)),[0,0,0,0,1,1,0,0,1],label)
  assert.deepEqual(shared.timeline.map(row=>row.drs),standalone.timeline.map(row=>row.drs),label)
  assert.equal(shared.steps.drs,standalone.steps.drs,label)
}
console.log('Standalone and shared DRS traces agree at release and recovery thresholds for all five input modes')
assert.deepEqual(environment(),original)
console.log('Manual DRS requests honor release, hysteresis and signal loss independently of turn keys')

const wheel={id:'Private wheel',axes:[0],buttons:[]}
const primary=parsePadBackup({steer:'a0',throttle:'-',brake:'-',dead:0,expo:1}).profile
const combined=parsePadBackup({steer:'-',throttle:'f0',brake:'r0',throttleRange:{rest:0.5,full:1},brakeRange:{rest:0.5,full:1}}).profile
const axis=[1,-1,0,0.5,-1,NaN,1,0,0.75]
const turns=[0,0,0.6,-0.5,0.25,0,-0.4,1,0.25]
const idle=axis.map(()=>NaN)
const stats={now:1505,times:axis.map((_,index)=>1100+index*40),axes:wheel.axes,ranges:[],axisInvalid:[],buttons:[],
  raw:[turns.at(-1),NaN,NaN],values:[turns,idle,idle],pedals:{profile:combined,values:{throttle:axis,brake:axis}}}
const exported=JSON.parse(JSON.stringify(controllerReport(stats,primary,wheel,true)))
assert.equal(exported.deviceId,wheel.id)
assert.equal(exported.trace.offsetMs.at(-1),-85)
const split=await replayReport(exported,{detail:true,advice:true})
assert.equal(split.splitPedals,true)
assert.equal(split.spanMs,320)
assert.deepEqual(split.timeline.map(frame=>frame.offsetMs),exported.trace.offsetMs)
assert(!JSON.stringify(split).includes(wheel.id))
checkFrames(split,'steer',turns)
checkFrames(split,'throttle',[0,0,0,0.5,0,0,0,0,0.75])
checkFrames(split,'brake',[0,0,0,0,1,0,0,0,0])
assert.equal(split.channels.throttle.zeroed,2)
assert.equal(split.channels.brake.zeroed,1)
assert.equal(split.channels.throttle.invalid,1)
assert.equal(split.channels.brake.invalid,1)
assert.match(split.advice.join('\n'),/油门、刹车共用同一根轴.*同时松开/)
exported.pedals.raw.brake[0]=-1
await assert.rejects(replayReport(exported),/共用输入/)
assert.deepEqual(environment(),original)
console.log('Split pedals, shared axis and delayed report export passed')

for(const rate of [24,60,120,144,240,360]){
  const times=Array.from({length:rate+1},(_,index)=>500+1000*index/rate)
  const zeros=times.map(()=>0),on=times.map((_,index)=>Number(index>=rate/2))
  const profile=parsePadBackup({...primary,hand:'-',turnLeft:'b0',turnRight:'b1',drs:'b2'}).profile
  const pedalProfile=parsePadBackup({steer:'-',throttle:'b0',brake:'b1',brakeRange:{rest:1,full:0}}).profile
  const capture={...stats,times,now:1500,values:[zeros,zeros,zeros],turnKeys:{turnLeft:zeros,turnRight:on},drs:on,
    pedals:{profile:pedalProfile,values:{throttle:on,brake:on.map(value=>1-value)}}}
  const report=controllerReport(capture,profile,{...wheel,buttons:[0,0,0]})
  const summary=await replayReport(report,{steps:true,detail:true})
  const snapshots=summary.timeline.flatMap(row=>row.steps)
  assert.equal(snapshots.length,120,`120 Hz physics at ${rate} Hz input`)
  assert.equal(summary.steps.count,120)
  assert.equal(summary.steps.withoutStep,Math.max(rate-120,0))
  assert.equal(summary.steps.right,summary.steps.drs)
  assert.equal(summary.steps.turnTaps,0)
  for(const [index,frame] of summary.timeline.entries()){
    const due=Math.floor(index*120/rate)-Math.floor(Math.max(index-1,0)*120/rate)
    assert.equal(frame.steps.length,due,`${rate} Hz frame ${index}`)
  }
  for(const snapshot of snapshots){
    assert.equal(snapshot.steer,Number(snapshot.drs))
    assert.equal(snapshot.throttle,snapshot.steer)
    assert.equal(snapshot.brake,snapshot.steer)
  }
}
console.log('Mixed DRS, turn keys and split pedals retain exactly 120 steps per second at 24–360 Hz')

const paddleProfile=parsePadBackup({steer:'-',throttle:'-',brake:'-',shiftUp:'b0',shiftDown:'n1',debounce:40}).profile
const paddleUp=[0,1,1,0,1,0,1,0,0,0,1,0,NaN,1,0,1]
const paddleDown=[0,0,0,0,0,0,0,0,-1,0,-1,0,0,0,0,0]
const paddleCapture={...stats,now:1150,axes:[0,0],times:paddleUp.map((_,index)=>1000+10*index),pedals:null,
  switches:{shiftUp:paddleUp,shiftDown:paddleDown},pressed:{b0:paddleUp.map(value=>Number(!!value))}}
const paddleExport=controllerReport(paddleCapture,paddleProfile,{...wheel,axes:[0,0],buttons:[0]})
assert.deepEqual(paddleExport.switches.shiftDown,paddleDown)
assert.equal(paddleExport.switches.shiftUp[12],null)
assert.equal(paddleExport.pressed.b0[12],false)
const gearRequests=await replayReport(paddleExport,{detail:true,steps:true,advice:true})
assert.deepEqual(gearRequests.paddles,{up:3,down:1,invalid:1,debounceMs:40})
assert.deepEqual(gearRequests.timeline.map(row=>row.paddles.request),[0,1,0,0,0,0,1,0,-1,0,0,0,0,0,0,1])
assert.deepEqual(gearRequests.steps.paddles,{up:3,down:1})
assert.deepEqual(gearRequests.timeline.flatMap(row=>row.steps.map(step=>step.paddle?.direction)).filter(Boolean),[1,1,-1,1])
assert.match(gearRequests.advice.join('\n'),/拨片有 1 帧/)
const paddleOnly={...report([-20,-18,-16,-14,-12,-10,-8,0],{shiftUp:'b0',shiftDown:'b1'},{},{},{}),debounceMs:0,
  switches:{shiftUp:[0,1,0,1,0,0,0,0],shiftDown:[0,0,0,0,0,1,0,0]},
  pressed:{b0:[false,true,false,true,false,false,false,false],b1:[false,false,false,false,false,true,false,false]}}
const queuedPaddles=await replayReport(paddleOnly,{steps:true,advice:true})
assert.equal(queuedPaddles.paddles.up,2)
assert.equal(queuedPaddles.paddles.down,1)
assert.deepEqual(queuedPaddles.steps.paddles,{up:2,down:0})
assert.match(queuedPaddles.advice.join('\n'),/1 次换挡请求/)
const drained=await replayReport({...paddleOnly,trace:{...paddleOnly.trace,offsetMs:[-30,-28,-26,-24,-22,-20,-18,0]}},{steps:true,detail:true,advice:true})
assert.deepEqual(drained.steps.paddles,{up:2,down:1})
assert.deepEqual(drained.timeline.flatMap(frame=>frame.steps.map(step=>step.paddle?.direction)),[1,1,-1])
assert.doesNotMatch(drained.advice.join('\n'),/次换挡请求/)
const heldSwitch=structuredClone(paddleOnly)
heldSwitch.pressed.b0[2]=true
assert.equal((await replayReport(heldSwitch)).paddles.up,1)
for(const code of ['b1','n1']){
  const queue=(up,down,delay=30)=>({...report([0,1,2,3,4,5,6,7,delay].map(time=>time-delay),{shiftUp:'b0',shiftDown:code},{},{},{}),
    debounceMs:0,switches:{shiftUp:up,shiftDown:down.map(value=>value===null?null:code==='n1'?-value:value)}})
  const up=[0,1,0,0,0,1,0,0,0],down=[0,0,0,1,0,0,0,0,0]
  for(const [source,expected] of [
    [queue(up,down),[1,-1,1]],
    [queue(up,down,121),[-1,1]],
    [queue(up,down,123),[1]],
    [queue(up,down,125),[]],
    [queue(up,[0,0,0,1,0,1,0,0,0]),[]],
    [queue(up,[0,0,0,1,0,0,null,0,0]),[1,1]],
    [queue([0,1,0,0,0,1,null,0,0],down),[-1]]
  ]){
    const replayed=await replayReport(source,{steps:true,detail:true})
    const delivered=replayed.timeline.flatMap(row=>row.steps.map(input=>input.paddle?.direction)).filter(Boolean)
    assert.deepEqual(delivered,expected,`${code} ${JSON.stringify(source.switches)} delay ${-source.trace.offsetMs[0]}`)
  }
}
await assert.rejects(replayReport({...paddleOnly,debounceMs:201}),/拨片防抖/)
await assert.rejects(replayReport({...paddleOnly,switches:{shiftUp:[1]}}),/拨片曲线/)
await assert.rejects(replayReport({...paddleOnly,pressed:{b0:[true]}}),/按下状态/)
await assert.rejects(replayReport({...paddleOnly,bindings:{shiftUp:'b0',shiftDown:'b00'}}),/共用输入/)
for(const [up,down,expected] of [['b0','b00',/同一输入/],['p1','p01',/同一输入/],['f1','r1',/无法同时松开/],['p1','n1',null],['b0','b1',/有 1 帧同时超过/],['b0','-',null],['-','b1',null]]){
  const signals={}
  if(up!=='-')signals.shiftUp=[0,1,0]
  if(down!=='-')signals.shiftDown=[0,1,0]
  const capture={...report([-80,-40,0],{shiftUp:up,shiftDown:down},{},{},{}),debounceMs:0,switches:signals}
  const replay=await replayReport(capture,{advice:true,steps:true})
  if(expected)assert.match(replay.advice.join('\n'),expected)
  else assert.doesNotMatch(replay.advice.join('\n'),/升挡和降挡拨片/)
}
console.log('Seven paddle diagnostics distinguish duplicates, incompatible axes, simultaneous shifts and single controls')
console.log('Button and axis paddles retain debounce, switch state and unique requests at physics updates')

for(const button of [false,true]){
  const raw=button?[0,0.5,1]:[-1,0,1]
  const shared=report([-80,-40,0],button?{throttle:'b07',brake:'b7'}:{throttle:'f7',brake:'r7'},
    {throttle:pedal,brake:button?{...pedal,rest:1,full:0}:pedal},
    {throttle:raw,brake:raw},{throttle:[0,0.5,1],brake:[1,0.5,0]})
  const locked=await replayReport(shared,{detail:true,advice:true})
  checkFrames(locked,'throttle',[0,0,0]);checkFrames(locked,'brake',[0,0,0])
  assert.match(locked.advice.join('\n'),button?/同一个按键.*没有能.*同时松开/:/同一根轴.*没有能.*同时松开/)
  shared.inputs.throttle=shared.inputs.brake={...pedal,rest:0.4,full:1,dead:0.2,expo:2.5}
  shared.trace.output.throttle=[0,0,1]
  shared.trace.output.brake=button?[0,0,1]:[1,0,0]
  if(button){
    shared.trace.raw.throttle=shared.trace.raw.brake=[1,0.5,1]
    shared.trace.output.throttle=shared.trace.output.brake=[1,0,1]
  }
  const released=await replayReport(shared,{advice:true,detail:true})
  checkFrames(released,'throttle',[0,0,1])
  assert.match(released.advice.join('\n'),/需同时松开/)
  assert.doesNotMatch(released.advice.join('\n'),/没有能/)
}
console.log('Shared axes and buttons distinguish incompatible release calibration from an ordinary release guard')

const sharedHand=report([-80,-40,0],{brake:'b9',hand:'b009'},{brake:inverted},
  {brake:[0.92,0.5,0.08]},{brake:[0,0.5,1]})
const conflicted=await replayReport(sharedHand,{detail:true,advice:true})
checkFrames(conflicted,'brake',[0,0,0])
assert.match(conflicted.advice.join('\n'),/刹车、手刹共用同一个按键.*重新校准/)
assert.doesNotMatch(conflicted.advice.join('\n'),/完全松开刹车/)
assert(!conflicted.channels.hand)
const independent=await replayReport({...sharedHand,bindings:{brake:'b9',hand:'p9'}},{detail:true})
checkFrames(independent,'brake',[0,0.5,1])
const analogueSwitch=report([-80,-40,0],{throttle:'p8',hand:'n8'},{throttle:pedal},
  {throttle:[-1,1,0]},{throttle:[0,1,0]})
const gatedSwitch=await replayReport(analogueSwitch,{advice:true,detail:true})
checkFrames(gatedSwitch,'throttle',[0,0,0])
assert.match(gatedSwitch.advice.join('\n'),/油门、手刹共用同一根轴.*需同时松开/)
console.log('Digital handbrake guards reuse a shared pedal trace and ignore unrelated inputs')

const handRaw=[0,1,0,0,0,0,0],handPressed=handRaw.map(Boolean)
const momentary={...report(veryShort.trace.offsetMs,{hand:'b0'},{},{},{}),switches:{hand:handRaw},pressed:{b0:handPressed}}
const handSteps=await replayReport(momentary,{detail:true,steps:true,advice:true})
assert.deepEqual(handSteps.handSwitch,{active:1,invalid:0})
assert.deepEqual(handSteps.steps.handSwitch,{active:1,taps:1})
assert.deepEqual(handSteps.timeline.map(row=>row.steps.map(input=>input.hand)),[[],[],[],[true],[],[false],[false]])
assert.match(handSteps.advice.join('\n'),/1 次手刹短按/)
const faultySwitch={...momentary,switches:{hand:[0,1,null,1,1,0,1]}}
const rejectedTap=await replayReport(faultySwitch,{steps:true,advice:true})
assert.deepEqual(rejectedTap.handSwitch,{active:2,invalid:1})
assert.deepEqual(rejectedTap.steps.handSwitch,{active:1,taps:0})
assert.match(rejectedTap.advice.join('\n'),/开关手刹有 1 帧/)
for(const [binding,rest,full] of [['n8',0,-1],['p8',0,1],['f8',-1,1],['r8',1,-1]]){
  const axis=raw=>({...momentary,bindings:{hand:binding},pressed:undefined,switches:{hand:raw.map(value=>value===null?null:value?full:rest)}})
  const axisSteps=await replayReport(axis(handRaw),{steps:true,detail:true,advice:true})
  assert.deepEqual(axisSteps.handSwitch,handSteps.handSwitch,binding)
  assert.deepEqual(axisSteps.steps.handSwitch,handSteps.steps.handSwitch,binding)
  assert.deepEqual(axisSteps.timeline.map(row=>row.steps),handSteps.timeline.map(row=>row.steps),binding)
  const invalid=await replayReport(axis(faultySwitch.switches.hand),{steps:true})
  assert.deepEqual(invalid.handSwitch,rejectedTap.handSwitch,binding)
  assert.deepEqual(invalid.steps.handSwitch,rejectedTap.steps.handSwitch,binding)
  const travel=handRaw.map(value=>value*0.625)
  const continuous=report(momentary.trace.offsetMs,{hand:binding},{hand:pedal},
    {hand:travel.map(value=>rest+(full-rest)*value)},{hand:travel})
  const analogSteps=await replayReport(continuous,{steps:true,detail:true,advice:true})
  checkFrames(analogSteps,'hand',travel)
  assert.deepEqual(analogSteps.steps.handTravel,{active:1,taps:1,peak:0.625},binding)
  assert.deepEqual(analogSteps.timeline.flatMap(row=>row.steps.map(input=>input.handTravel)),[0.625,0,0],binding)
  assert.match(analogSteps.advice.join('\n'),/模拟手刹有 1 次短拉/)
}
await assert.rejects(replayReport({...analog,switches:momentary.switches}),/开关和模拟/)
console.log('Handbrake button and axis taps match one physics step, preserve analog travel and discard interrupted signals')

for(const delay of [119,120,121]){
  const offsets=[-delay-4,-delay,-delay+1,0]
  const samples=[0,0.75,0,0]
  const analogGrip=report(offsets,{hand:'p0'},{hand:pedal},{hand:samples},{hand:samples})
  const buttonGrip={...report(offsets,{hand:'b0'},{},{},{}),switches:{hand:samples}}
  const active=delay<120?1:0
  const toggle=await replayReport(buttonGrip,{steps:true,detail:true})
  const pressure=await replayReport(analogGrip,{steps:true,detail:true})
  assert.deepEqual(toggle.steps.handSwitch,{active,taps:active})
  assert.deepEqual(pressure.steps.handTravel,{active,taps:active,peak:active*0.75})
  assert(toggle.timeline.at(-1).steps.slice(1).every(input=>!input.hand))
  assert(pressure.timeline.at(-1).steps.slice(1).every(input=>!input.handTravel))
}
for(const release of [0,null,1]){
  const values=[0,-0.6,-0.38,release,0]
  const shared=report([-35,-33,-32,-30,0],{throttle:'p3',hand:'n3'},{throttle:pedal,hand:pedal},
    {hand:values,throttle:values},{hand:[0,0.6,0.38,release===null?null:0,0],throttle:[0,0,0,release,0]})
  const replay=await replayReport(shared,{steps:true,detail:true})
  const active=release===0?1:0
  assert.deepEqual(replay.steps.handTravel,{active,taps:active,peak:active*0.38})
  assert.deepEqual(replay.timeline.at(-1).steps.map(input=>input.handTravel),[active*0.38,0,0,0])
}
console.log('Handbrake short pulls expire at 120 ms and cancel on missing data or shared throttle movement')

for(const field of ['throttle','brake'])for(const analog of [true,false])for(const route of ['shared','separate','split']){
  const label=`${field} / ${analog?'analog':'switch'} / ${route}`
  const shared=route==='shared'
  const pressure=[0,0.6,0.38,0,0],pull=[0,0,0,0.8,0]
  const values=shared?[0,0.6,0.38,-0.8,0]:pressure
  const hand=shared?values:pull.map(value=>-value)
  const source=report([-35,-33,-32,-30,0],{[field]:'p3',hand:route==='separate'?'n4':'n3'},{[field]:pedal},
    {[field]:values},{[field]:pressure})
  if(route==='split'){
    source.pedals={bindings:{[field]:'p3'},inputs:source.inputs,raw:source.trace.raw,output:source.trace.output}
    source.bindings[field]='-';source.inputs={};source.trace.raw={};source.trace.output={}
  }
  if(analog){
    source.inputs.hand=pedal
    source.trace.raw.hand=hand
    source.trace.output.hand=pull
  }else source.switches={hand}
  const replay=await replayReport(source,{steps:true,detail:true})
  assert.equal(replay.splitPedals,route==='split',label)
  const steps=replay.timeline.at(-1).steps
  assert.deepEqual(steps.map(input=>input[field]),[shared?0:0.6,0,0,0],label)
  assert.deepEqual(steps.map(input=>input.handTravel??input.hand),analog?[0.8,0,0,0]:[true,false,false,false],label)
  assert.equal(replay.steps.pedalTaps?.[field]??0,Number(!shared),label)
}
const sharedButtonValues=[0,0.75,0,0,0]
const sharedButton={...report([-35,-33,-32,-30,0],{throttle:'b0',hand:'b0'},{throttle:pedal},
  {throttle:sharedButtonValues},{throttle:sharedButtonValues}),
  pressed:{b0:[false,true,false,false,false]},switches:{hand:sharedButtonValues}}
const sharedButtonReplay=await replayReport(sharedButton,{steps:true,detail:true})
assert.equal(sharedButtonReplay.steps.pedalTaps?.throttle??0,0)
assert.deepEqual(sharedButtonReplay.steps.handSwitch,{active:0,taps:0})
console.log('Handbrake direction reversals cancel pending pedal taps only on a shared channel')
for(const field of ['throttle','brake'])for(const analog of [false,true])for(const fault of ['before','during','after','shared']){
  const other=field==='brake'?'throttle':'brake'
  const label=`${field} ${analog?'analog':'switch'} fault ${fault}`
  const pressure=[0,0.65,0,0,0],axis=[0,0,0,0,0]
  if(fault==='shared')axis[1]=0.65
  axis[fault==='before'?0:fault==='during'?1:2]=null
  const independent=fault==='shared'?Array(5).fill(0):pressure
  const source=report([-35,-33,-31,-30,0],{[field]:'b7',[other]:'p3',hand:'n3'},{[field]:pedal,[other]:pedal},
    {[field]:independent,[other]:axis},{[field]:independent,[other]:axis})
  if(analog){
    source.inputs.hand=pedal
    source.trace.raw.hand=axis
    source.trace.output.hand=axis.map(value=>value===null?null:0)
  }else source.switches={hand:axis}
  const replay=await replayReport(source,{steps:true,detail:true})
  const steps=replay.timeline.at(-1).steps
  assert.deepEqual(steps.map(input=>input[field]),[independent[1],0,0,0],label)
  assert(steps.every(input=>!input[other]&&!input.hand&&!input.handTravel),label)
  assert.equal(replay.steps.pedalTaps?.[field]??0,Number(fault!=='shared'),label)
}
console.log('16 shared handbrake dropouts cancel only the affected channel and preserve an independent pedal tap')

for(const split of [false,true]){
  const offsetMs=[-48,-40,-32,-24,-16,-8,0]
  const brake=[0.6,0,0.03,0.029,null,0,0.52],hand=[0.5,0,0.03,0.55,0.7,0,0.61]
  const source=report(offsetMs,{brake:'p1',hand:'p2'},{brake:pedal,hand:pedal},{hand,brake},{hand,brake})
  if(split){
    source.pedals={bindings:{brake:'p2'},inputs:{brake:pedal},raw:{brake},output:{brake}}
    source.trace.raw.brake=source.trace.output.brake=offsetMs.map(()=>0)
  }
  const replay=await replayReport(source,{detail:true,advice:true,steps:true})
  assert.deepEqual(replay.combinedBraking,{samples:6,simultaneous:3,latest:{offsetMs:0,brake:0.52,handTravel:0.61},split})
  assert.equal(replay.steps.combinedBraking,2)
  assert.equal(replay.steps.combinedBraking,replay.timeline.flatMap(row=>row.steps).filter(step=>step.brake>=0.03&&step.handTravel>=0.03).length)
  assert.match(replay.advice.join('\n'),/脚刹与模拟手刹.*3 帧.*2 步/)
  const disconnected=await replayReport({...source,pedalsDisconnected:true},{steps:true})
  assert.equal(disconnected.combinedBraking,undefined)
  assert.equal(disconnected.steps.combinedBraking,undefined)
}
console.log('Brake and handbrake overlap distinguishes calibrated samples from guarded physics updates on both pedal layouts')

const triggerSignal=[0,0.8,0.8,0,1],switchSignal=[true,true,true,false,true]
const triggerStats={...stats,times:[100,120,140,160,180],now:180,values:[[],triggerSignal,[]],raw:[NaN,1,NaN],pressed:{b0:switchSignal},pedals:null}
const triggerProfile=parsePadBackup({steer:'-',throttle:'b0',brake:'-'}).profile
const triggerReport=controllerReport(triggerStats,triggerProfile,{...wheel,buttons:[1]})
assert.deepEqual(triggerReport.pressed.b0,switchSignal)
const blockedSignal=await replayReport(triggerReport,{detail:true,steps:true,advice:true})
checkFrames(blockedSignal,'throttle',[0,0,0,0,1])
assert.match(blockedSignal.advice.join('\n'),/油门 B0.*设备仍报告按下/)
const oldSignal=await replayReport({...triggerReport,pressed:undefined},{detail:true})
checkFrames(oldSignal,'throttle',triggerSignal)
const keypadProfile=parsePadBackup({steer:'-',turnLeft:'b0',drs:'b0',throttle:'-',brake:'-'}).profile
const keypadStats={...triggerStats,drs:triggerSignal,turnKeys:{turnLeft:triggerSignal,turnRight:[]},
  pedals:{profile:triggerProfile,values:{throttle:triggerSignal,brake:[]},pressed:{b0:[false,true,true,false,true]}}}
const splitSignals=controllerReport(keypadStats,keypadProfile,{...wheel,buttons:[1]})
assert.equal(splitSignals.pressed.b0[0],true)
assert.equal(splitSignals.pedals.pressed.b0[0],false)
const independentSignals=await replayReport(splitSignals,{detail:true,steps:true,advice:true})
checkFrames(independentSignals,'throttle',triggerSignal)
assert.equal(independentSignals.advice.filter(text=>/按键左转 B0.*设备仍报告按下/.test(text)).length,1)
assert.doesNotMatch(independentSignals.advice.join('\n'),/分体油门/)
assert.deepEqual(independentSignals.timeline.map(frame=>frame.turnKeys.actual),[0,0,0,0,-1])
assert.deepEqual(independentSignals.timeline.map(frame=>frame.drs.requested),[false,false,false,false,true])
assert(independentSignals.timeline[1].steps.every(input=>input.throttle===0.8&&!input.steer&&!input.drs))
const standaloneDrs=await replayReport({...splitSignals,turnKeys:undefined},{detail:true})
assert.deepEqual(standaloneDrs.drs,independentSignals.drs)
console.log('Separate pressed bits prevent false releases across primary and paired devices sharing B0')

const testCar=cars.find(car=>car.id===33),circuit=route(tracks.find(track=>track.id==='IT'))
function carRun(wet){
  const sim=new Drive(circuit,testCar,{assist:false,stability:true,wet})
  sim.started=true;sim.speed=24
  return sim
}
function physicsSample(sim){
  const values=[sim.x,sim.z,sim.speed,sim.yaw,sim.gear,sim.handTravel,...sim.wheels.map(wheel=>wheel.rimSpeed)]
  assert(values.every(Number.isFinite))
  return values
}
for(const interval of [3,5,10,20])for(const handMode of ['button','switch','analog']){
  const live=await import(`./controls.js?sampled=${interval}-${handMode}`)
  const wet=interval===3||interval===10,simulation=carRun(wet)
  const analogHand=handMode==='analog'
  const profile=parsePadBackup({steer:'i0',turnLeft:'b1',turnRight:'b2',drs:'b3',shiftUp:'b4',shiftDown:'n1',
    throttle:'b5',brake:'b6',hand:handMode==='button'?'b0':'n2',analogHand,debounce:40,throttleExpo:1.4,brakeDead:0.05,cam:'-',pause:'-',reset:'-'}).profile
  const controller={id:'test controls',connected:true,index:0,mapping:'',axes:[0,0,0],buttons:Array.from({length:7},()=>({value:0,pressed:false}))}
  const nodes={device:{},hud:{hidden:false},dialog:{open:false}}
  const sensors={now:0,cursor:0,interruptions:0,axes:controller.axes,buttons:[],ranges:[],axisInvalid:[],
    times:new Float64Array(2048),values:Array.from({length:analogHand?4:3},()=>new Float64Array(2048))}
  const expected=[],physics=[]
  let time=0
  const devices={navigator:{getGamepads:()=>[controller]},performance:{now:()=>time},document:{hidden:false,getElementById:key=>nodes[key]},
    localStorage:{getItem:key=>key==='apex5.pad.'+controller.id?JSON.stringify(profile):null}}
  try{
    for(const [key,value] of Object.entries(devices))Object.defineProperty(globalThis,key,{configurable:true,value})
    for(let index=0;index<=Math.floor(1800/interval);index++){
      time=100+index*interval
      controller.axes[0]=index%29<9?0:Math.sin(index/5)
      controller.axes[1]=index%21===5?-1:0
      for(const [channel,button] of controller.buttons.entries()){
        const phase=(index*(channel+3))%43
        button.value=phase===42?NaN:phase<22?0:phase<30?(phase-22)/8:1
        button.pressed=phase>=26||phase===0
      }
      sensors.raw=[controller.axes[0],controller.buttons[5].value,controller.buttons[6].value]
      controller.axes[2]=-controller.buttons[0].value
      if(analogHand)sensors.raw.push(controller.axes[2])
      recordControllerSignals(sensors,profile,controller)
      recordSensorFrame(sensors,time)
      const due=Math.floor(index*interval*120/1000)-Math.floor(Math.max(0,index-1)*interval*120/1000)
      const input=live.poll(()=>{},testCar,due),steps=[]
      for(let step=0;step<due;step++){
        steps.push({...input})
        simulation.tick(1/120,input)
        physics.push(physicsSample(simulation))
        live.keys.consumeHandbrake(input,simulation.lastPaddle)
      }
      expected.push(steps)
    }
  }finally{
    for(const [index,key] of ['performance','document','navigator','localStorage'].entries()){
      if(original[index])Object.defineProperty(globalThis,key,original[index])
      else delete globalThis[key]
    }
  }
  const recorded=JSON.parse(JSON.stringify(controllerReport(sensors,profile,controller)))
  const replayed=await replayReport(recorded,{steps:true,detail:true,advice:true})
  assert.equal(replayed.steps.count,216)
  const replaySim=carRun(wet)
  let stepIndex=0
  for(const [index,row] of replayed.timeline.entries()){
    const label=`${handMode} sampled ${interval} ms frame ${index}`
    assert.deepEqual(row.steps,expected[index],label)
    for(const input of row.steps){
      replaySim.tick(1/120,input)
      assert.deepEqual(physicsSample(replaySim),physics[stepIndex++],label)
    }
  }
  assert(physics.some(values=>values[5]>0))
}
assert.deepEqual(environment(),original)
console.log('Live and replayed GT3 RS inputs, trajectory, wheel speeds, gear and handbrake match on 2592 dry and wet steps')

const short=report([-120,-100,-80,-60,-40,-20,0],
  {throttle:'b18',brake:'p18'},
  {throttle:{...pedal,rest:0.6,full:0.4,dead:0.1,expo:2},brake:pedal},
  {throttle:[0.571,0.4,0.58,0.49,0.4,0.61,0.3],brake:[0,0.5,-1,1,0,0,1]},
  {throttle:[0.0025,1,0,0.25,1,0,1],brake:[0,0.5,0,1,0,0,1]})
const nonlinear=await replayReport(short,{detail:true,advice:true})
checkFrames(nonlinear,'throttle',[0,0,0,0.25,1,0,1])
checkFrames(nonlinear,'brake',short.trace.output.brake)
assert.equal(nonlinear.channels.throttle.zeroed,2)
assert.equal(nonlinear.channels.throttle.firstNonzeroMs,-60)
assert.match(nonlinear.advice.join('\n'),/油门曲线输出低于 3%.*仍有 5%/)
assert.doesNotMatch(nonlinear.advice.join('\n'),/共用同一根轴/)

for(const paired of [false,true])for(const position of [0.03,0.029999,0.08]){
  const expo=2.5
  const threshold=report([-20,0],{brake:'b6'},{brake:{...pedal,dead:0.1,expo}},
    {brake:[0.1+0.9*position,1]},{brake:[0.03**expo,1]})
  if(paired){
    threshold.pedals={bindings:threshold.bindings,inputs:threshold.inputs,...threshold.trace}
    threshold.inputs={};threshold.bindings={}
  }
  const playback=await replayReport(threshold,{advice:true})
  const warning=playback.advice.find(message=>message.startsWith('刹车曲线输出低于'))
  if(position===0.03)assert.match(warning,/仍有 3%/)
  else assert.equal(warning,undefined)
}
console.log('Nonlinear trigger advice uses measured travel at 3% and ignores inconsistent calibration')

const samples=Array.from({length:2048},(_,index)=>(index-2047)*2000/2047)
const raw=samples.map((_,index)=>index%2?0.08:0.92)
const output=samples.map((_,index)=>index%2)
const burst=report(samples,{brake:'b9007199254740991'},{brake:inverted},{brake:raw},{brake:output})
const fast=await replayReport(burst,{advice:true})
assert.equal(fast.frames,2048)
assert.equal(fast.spanMs,2000)
assert.equal(fast.timeline,undefined)
assert.deepEqual(fast.channels.brake,{invalid:0,zeroed:0,mismatches:0,peak:1,firstNonzeroMs:samples[1]})
for(const offsetMs of [[],[...samples,0],[-2001,0],[-20,1],[-20,-21,0]]){
  await assert.rejects(replayReport({...burst,trace:{...burst.trace,offsetMs}}),/采样时间/)
}
await assert.rejects(replayReport({...burst,bindings:{brake:'b9007199254740992'}}),/映射无效/)
assert.deepEqual(environment(),original)
console.log('Short inverted trigger, shared index and 2048-frame limit passed')

const fixed={...primary,wheelSteer:true,wheelTravel:900}
const positions=[0,0,0.4,0,0,0.2,-0.8,NaN,0,0,-0.2,0.5]
const wheelStats={...stats,pedals:null,car:{type:'F'},now:1000,
  times:[300,551,570,600,635,650,670,690,700,950,975,1000],
  raw:[positions.at(-1),NaN,NaN],values:[positions]}
const wheelReport=controllerReport(wheelStats,fixed,wheel)
assert.deepEqual(wheelReport.trace.targetDegrees,[0,0,180,0,0,90,-180,null,0,0,-90,180])
const aligned=await replayReport(wheelReport,{detail:true,advice:true})
assert.deepEqual(aligned.timing,{duplicates:0,longGaps:1,maximumMs:251,interruptions:null})
assert.match(aligned.advice.join('\n'),/1 次间隔超过 250 毫秒，最长 251 毫秒/)
checkFrames(aligned,'steer',[0,0,0,0,0,0.5,-1,0,0,0,-0.5,1])
assert.deepEqual(aligned.steering,{wheelTravel:900,vehicleTravel:360,clippedFrames:2})
assert.deepEqual(aligned.timeline.map(row=>row.steer.targetDegrees),wheelReport.trace.targetDegrees)
assert.deepEqual(aligned.timeline.map(row=>row.steer.appliedDegrees),[0,0,0,0,0,90,-180,0,0,0,-90,180])
assert.deepEqual(aligned.timeline.map(row=>row.steer.recordedDegrees),wheelReport.trace.targetDegrees)
for(const mode of ['a0','i0'])for(const expo of [0.55,1,2.5]){
  const profile={...fixed,steer:mode,center:0.31,steerLow:-0.82,steerHigh:0.53,dead:0.07,expo}
  const sweep=[profile.center,profile.center]
  for(const side of [-1,1]){
    const travel=(side<0?profile.steerLow:profile.steerHigh)-profile.center
    for(const limit of [0.99999,1,1.00001]){
      const raw=profile.center+travel*(profile.dead+(1-profile.dead)*(limit/2.5)**(1/expo))
      sweep.push(Math.fround(raw))
    }
  }
  const capture=controllerReport({...wheelStats,times:sweep.map((_,index)=>650+index*50),values:[sweep],raw:[sweep.at(-1),NaN,NaN]},profile,wheel)
  const replay=await replayReport(capture,{detail:true})
  assert.equal(replay.steering.clippedFrames,2,`${mode} exponent ${expo}`)
  for(const frame of [3,4,6,7])assert.equal(Math.abs(replay.timeline[frame].steer.appliedDegrees),180)
}
console.log('Single-precision wheel samples count only overtravel beyond the physical stop in 36 asymmetric turns')
const changedTargets=structuredClone(wheelReport)
changedTargets.trace.targetDegrees[5]=73.75
changedTargets.trace.targetDegrees[6]=-170
const changedAngles=await replayReport(changedTargets,{detail:true,advice:true})
assert.deepEqual(changedAngles.steering.targetMismatch,{frames:2,maximumDegrees:16.25,firstMs:-350})
assert.equal(changedAngles.channels.steer.mismatches,0)
assert.match(changedAngles.advice.join('\n'),/2 帧座舱目标.*16.25°/)
delete changedTargets.trace.targetDegrees
const legacyTarget=await replayReport(changedTargets,{detail:true})
assert.equal(legacyTarget.steering.targetMismatch,undefined)
assert.equal(legacyTarget.timeline[5].steer.recordedDegrees,undefined)
for(const angles of [[1],wheelReport.trace.targetDegrees.map(value=>value??0),wheelReport.trace.targetDegrees.map(value=>value===90?Infinity:value)]){
  await assert.rejects(replayReport({...wheelReport,trace:{...wheelReport.trace,targetDegrees:angles}}),/座舱目标角度/)
}
assert.match(aligned.advice.join('\n'),/900°.*360°.*2 帧.*180°/)
assert.deepEqual(aligned.channels.steer,{invalid:1,zeroed:1,mismatches:0,peak:1,firstNonzeroMs:-350})
const unscaled=controllerReport({...wheelStats,car:undefined},fixed,wheel)
await assert.rejects(replayReport(unscaled),/车型总转角/)
unscaled.inputs.steer.vehicleTravel=999
await assert.rejects(replayReport(unscaled),/车型总转角/)
assert.deepEqual(environment(),original)
console.log('Fixed wheel travel, clipping and 250/251 ms center guard passed')

const uniqueTravel=new Set()
for(const car of cars){
  const travel=steeringTravel(car)
  const captured=controllerReport({...wheelStats,car},fixed,wheel)
  assert.equal(captured.inputs.steer.vehicleTravel,travel)
  const range=Math.max(fixed.wheelTravel,travel)
  assert(Math.abs(captured.trace.targetDegrees[5]-range*0.1)<1e-10,car.name)
  assert(Math.abs(captured.trace.targetDegrees[6]+Math.min(range*0.4,travel/2))<1e-10,car.name)
  if(uniqueTravel.has(travel))continue
  uniqueTravel.add(travel)
  const playback=await replayReport(captured,{detail:true})
  assert.deepEqual(playback.timeline.map(row=>row.steer.targetDegrees),captured.trace.targetDegrees)
  assert.equal(playback.steering.clippedFrames,Number(travel<720)+Number(travel<450))
  const scale=range/travel
  checkFrames(playback,'steer',[0,0,0,0,0,0.2*scale,-Math.min(1,0.8*scale),0,0,0,-0.2*scale,Math.min(1,0.5*scale)])
  const matching=controllerReport({...wheelStats,car},{...fixed,wheelTravel:travel},wheel)
  const matched=await replayReport(matching,{detail:true,steps:true})
  assert.deepEqual(matched.steering,{wheelTravel:travel,vehicleTravel:travel,clippedFrames:0})
  assert.deepEqual(matched.timeline.map(row=>row.steer.targetDegrees),matching.trace.targetDegrees)
  checkFrames(matched,'steer',[0,0,0,0,0,0.2,-0.8,0,0,0,-0.2,0.5])
}
assert.deepEqual(environment(),original)
console.log(`Steering report angles matched ${cars.length} cars and replay covered all ${uniqueTravel.size} travel ranges`)

const compact=controllerReport({...wheelStats,car:{type:'D'}},{...fixed,wheelTravel:270},wheel)
const expanded=await replayReport(compact,{detail:true,advice:true})
assert.deepEqual(expanded.steering,{wheelTravel:270,vehicleTravel:900,clippedFrames:0})
assert.equal(expanded.timeline[11].steer.appliedDegrees,225)
assert.match(expanded.advice.join('\n'),/270°.*900°.*135°.*450°/)
assert.deepEqual(environment(),original)
console.log('A compact 270 degree wheel spans the full 900 degree travel without a false clipping warning')

const steeringRuns=new Map()
const steeringDeflection=wheel=>wheel.steer-wheel.staticToe
let geometryChecks=0,rearSteeringChecks=0,limitedRearTurns=0,toeSteps=0
for(const car of cars)for(const wheelTravel of [270,900,2160]){
  const travel=steeringTravel(car),key=`${travel}/${wheelTravel}`
  if(!steeringRuns.has(key)){
    const positions=[0,0,...Array(7).fill(-1),...Array(10).fill(1),...Array(7).fill(0)]
    const times=positions.map((_,index)=>100+index*80)
    const capture=controllerReport({...wheelStats,car,times,now:times.at(-1),raw:[0,NaN,NaN],values:[positions]},
      {...fixed,wheelTravel},wheel)
    const replay=await replayReport(capture,{steps:true,detail:true})
    assert.equal(replay.steps.count,240,key)
    assert.equal(replay.steps.axisTaps,0,key)
    assert.equal(replay.steering.clippedFrames,wheelTravel>travel?17:0,key)
    steeringRuns.set(key,replay.timeline)
  }
  const sample=steeringRuns.get(key)
  for(const speed of car.rearSteer?[0,55]:[0]){
    const sim=new Drive(circuit,car,{assist:false,stability:false,wet:false})
    sim.speed=speed
    const aligned=sim.wheels.some(wheel=>wheel.staticToe!==0)&&!car.rearSteer
    const baseline=aligned?sim.wheels.map(wheel=>wheel.staticToe):null
    for(const [frame,row] of sample.entries()){
      for(const input of row.steps){
        const previous=sim.steer
        sim.tick(1/120,input)
        assert(Math.abs(sim.steer-previous)<=2.65/120+1e-8,car.name)
        if(aligned){
          const center=Math.tan(sim.steer)
          for(const [index,wheel] of sim.wheels.entries()){
            const turn=wheel.front?Math.atan2(car.base*center,car.base-wheel.offset*center):0
            assert.equal(wheel.staticToe,baseline[index],car.name)
            assert(Math.abs(wheel.steer-turn-baseline[index])<1e-8,`${car.name} ${key} frame ${frame} wheel ${index}`)
          }
          toeSteps++
        }
      }
      if(![8,18,25].includes(frame))continue
      const label=`${car.name} ${key} ${speed} m/s frame ${frame}`
      const angle=-steeringAngle(car,sim.steer)*180/Math.PI
      assert(Math.abs(angle-row.steer.appliedDegrees)<travel*0.005,label)
      if(frame===25){
        assert(sim.wheels.every(wheel=>Math.abs(steeringDeflection(wheel))<0.001),label)
        continue
      }
      const side=Math.sign(row.steer.appliedDegrees)
      const bySide=(front,sign)=>sim.wheels.find(wheel=>wheel.front===front&&wheel.side===sign)
      const inner=steeringDeflection(bySide(true,side)),outer=steeringDeflection(bySide(true,-side))
      assert(inner*side>outer*side&&outer*side>0,label)
      const frontTangent=Math.tan(sim.steer)
      let rearRatio=car.rearSteer?.[Number(speed>0)]??0
      let radius=car.base/((1-rearRatio)*frontTangent)
      if(car.rearLock){
        const inside=bySide(false,side)
        const requested=rearRatio*frontTangent*radius/(radius-inside.offset)
        if(Math.abs(Math.atan(requested))>car.rearLock){
          const limited=Math.sign(requested)*Math.tan(car.rearLock)
          radius=(car.base-limited*inside.offset)/(frontTangent-limited)
          rearRatio=limited*(radius-inside.offset)/(frontTangent*radius)
          assert(Math.abs(Math.abs(steeringDeflection(inside))-car.rearLock)<1e-8,label)
          limitedRearTurns++
        }
      }
      for(const sign of [-1,1]){
        const rear=bySide(false,sign),front=bySide(true,sign)
        const frontAxis=Math.tan(steeringDeflection(front))*(radius-front.offset)
        const rearTurn=steeringDeflection(rear)
        const rearAxis=Math.tan(rearTurn)*(radius-rear.offset)
        assert(Math.abs(frontAxis-rearAxis-car.base)<1e-8,label)
        if(!car.rearSteer)assert.equal(Math.abs(rearTurn),0,label)
        else{
          if(car.rearLock)assert(Math.abs(rearTurn)<=car.rearLock+1e-8,label)
          assert(Math.abs(rearAxis/frontAxis-rearRatio)<1e-8,label)
          rearSteeringChecks++
        }
      }
      geometryChecks++
    }
  }
}
assert(limitedRearTurns>0)
assert(toeSteps>0)
console.log(`Static toe remained independent of steering across ${toeSteps} physical steps`)
console.log(`Cockpit angle and inside wheel geometry passed ${geometryChecks} turns, including ${rearSteeringChecks} rear steer angle checks and ${limitedRearTurns} limited turns`)

const stale=report([-120,-80,-80,-40],{brake:'b9'},{brake:inverted},
  {brake:[0.08,0.92,0.5,0.08]},{brake:[1,0,0.6,1]})
const mismatch=await replayReport(stale,{detail:true,advice:true})
assert.equal(mismatch.timing.duplicates,1)
assert.match(mismatch.advice.join('\n'),/1 帧与上一帧的采样时间相同/)
assert.deepEqual(mismatch.channels.brake,{invalid:0,zeroed:1,mismatches:1,peak:1,firstNonzeroMs:-80})
assert.equal(mismatch.timeline[2].brake.expected,0.6)
assert(Math.abs(mismatch.timeline[2].brake.actual-0.5)<1e-7)
assert.match(mismatch.advice.join('\n'),/--detail/)
const oneFrame=report([-85],{brake:'b9'},{brake:inverted},{brake:[0.08]},{brake:[1]})
const fresh=await replayReport(oneFrame,{advice:true})
assert.equal(fresh.spanMs,0)
assert.equal(fresh.timing.maximumMs,null)
const interrupted=await replayReport({...oneFrame,timing:{interruptions:2}},{advice:true})
assert.match(interrupted.advice.join('\n'),/曾有 2 次采样中断/)
assert.deepEqual(fresh.channels.brake,{invalid:0,zeroed:1,mismatches:0,peak:0,firstNonzeroMs:null})
assert.match(fresh.advice[0],/85/)
oneFrame.trace.raw.brake[0]=null
await assert.rejects(replayReport(oneFrame),/帧格式无效/)
oneFrame.trace.raw.brake.pop()
await assert.rejects(replayReport(oneFrame),/长度不匹配/)
assert.deepEqual(environment(),original)
console.log('Duplicate timestamps, stale calibration and isolated reconnect passed')

const channels=['steer','throttle','brake','hand']
const custom=parsePadBackup({steer:'a0',throttle:'f1',brake:'r2',hand:'p3',analogHand:true,dead:0,expo:1}).profile
const sensors={id:'Prototype',axes:[0,-1,1,0],buttons:[]}
const capture={now:0,interruptions:0,cursor:0,axes:sensors.axes,ranges:[],axisInvalid:[],buttons:[],times:new Float64Array(16),values:channels.map(()=>new Float64Array(16))}
function sampleInput(time,values){
  capture.raw=values
  for(const [index,value] of values.entries()){
    sensors.axes[index]=value
    if(!axisSample(capture.ranges,index,value,time))capture.axisInvalid[index]=(capture.axisInvalid[index]||0)+1
  }
  recordSensorFrame(capture,time)
}
sampleInput(10,[0,-1,1,0]);sampleInput(30,[0.7,1,-1,1]);sampleInput(50,[NaN,NaN,NaN,NaN])
const lost=controllerReport(capture,custom,sensors)
assert.deepEqual(lost.combinedBraking,{samples:2,simultaneous:1,latest:{offsetMs:-20,brake:1,handTravel:1},split:false})
assert.deepEqual((await replayReport(lost)).combinedBraking,lost.combinedBraking)
for(const field of channels){
  assert.equal(lost.inputs[field].status,'invalid')
  assert.equal(lost.inputs[field].raw,null)
  assert.equal(lost.inputs[field].output,null,`${field} reported an invalid input as neutral`)
  assert.equal(lost.trace.output[field].at(-1),null)
}
const shared=controllerReport({...capture,pedals:{profile:combined,values:{throttle:capture.values[0],brake:capture.values[0]}}},custom,sensors)
assert.equal(shared.combinedBraking.split,true)
assert.deepEqual((await replayReport(shared)).combinedBraking,shared.combinedBraking)
for(const field of ['throttle','brake']){
  assert.equal(shared.pedals.inputs[field].status,'invalid')
  assert.equal(shared.pedals.inputs[field].output,null)
  assert.equal(shared.pedals.output[field].at(-1),null)
}
sampleInput(70,[0,-1,1,0])
const restored=controllerReport(capture,custom,sensors)
for(const field of channels){
  assert.equal(restored.inputs[field].status,'recovering')
  assert.equal(restored.inputs[field].output,0)
}
sampleInput(321,[1,1,-1,1]);sampleInput(341,[0,-1,1,0]);sampleInput(376,[0,-1,1,0]);sampleInput(396,[-1,1,-1,1])
const resumed=controllerReport(capture,custom,sensors)
assert.equal(resumed.timing.interruptions,1)
assert.deepEqual(resumed.trace.offsetMs,[-75,-55,-20,0])
const restarted=await replayReport(resumed,{detail:true})
assert.deepEqual(resumed.combinedBraking,{samples:4,simultaneous:2,latest:{offsetMs:0,brake:1,handTravel:1},split:false})
assert.deepEqual(restarted.combinedBraking,resumed.combinedBraking)
for(const [index,field] of channels.entries()){
  assert.equal(resumed.inputs[field].status,'sampling')
  assert.equal(resumed.inputs[field].invalid,0)
  assert.equal(resumed.axes[index].invalid,1)
  assert.equal(restarted.channels[field].zeroed,1)
  checkFrames(restarted,field,[0,0,0,field==='steer'?-1:1])
}
console.log('Invalid raw input, recovered zero, post-interruption window and playback passed')

const disconnected=controllerReport({...capture,pedalsDisconnected:true},custom,sensors)
assert.equal(disconnected.combinedBraking,undefined)
assert.equal(disconnected.trace.output.throttle.at(-1),1)
assert.equal(disconnected.trace.output.brake.at(-1),1)
const blocked=await replayReport(disconnected,{detail:true,advice:true})
assert.equal(blocked.channels.throttle,undefined)
assert.equal(blocked.channels.brake,undefined)
assert.equal(blocked.pedalsDisconnected,true)
assert.equal(blocked.splitPedals,false)
assert.match(blocked.advice.join('\n'),/分体踏板.*配对/)
checkFrames(blocked,'steer',[0,0,0,-1])
checkFrames(blocked,'hand',[0,0,0,1])
console.log('Disconnected split pedal reports do not replay primary pedal values')

for(const [brake,status] of [['-','unassigned'],['b2','unavailable']]){
  const solo={...stats.pedals,profile:{...combined,brake},layout:{axes:1,buttons:0}}
  const partialBrake=controllerReport({...capture,pedals:{...solo,values:{throttle:capture.values[0],brake:capture.values[3]}}},custom,sensors)
  assert.equal(partialBrake.combinedBraking,undefined,status)
  assert.equal(controllerReport(capture,{...custom,brake},sensors).combinedBraking,undefined,status)
  const partial=controllerReport({...stats,pedals:solo},primary,wheel)
  assert.equal(partial.pedals.inputs.brake.status,status)
  assert.equal(partial.pedals.inputs.brake.output,null)
  assert.equal(partial.pedals.raw.brake,undefined)
  assert.equal(partial.pedals.output.brake,undefined)
  const playback=await replayReport(partial,{detail:true,advice:true})
  assert.equal(playback.channels.brake,undefined)
  assert.equal(playback.channels.throttle.peak,0.75)
  assert.match(playback.advice.join('\n'),status==='unassigned'?/分体踏板的刹车未分配/:/分体踏板的刹车通道缺失/)
  assert.doesNotMatch(playback.advice.join('\n'),/主手柄的刹车|未检测到输入异常/)
  const legacy=structuredClone(partial)
  legacy.pedals.inputs.brake.output=0
  assert.deepEqual(await replayReport(legacy,{detail:true,advice:true}),playback)
}
console.log('Absent pedal channels do not leak stale curves into a split-device report')

const incomplete=structuredClone(analog)
incomplete.inputs.brake={status:'unavailable',raw:null,output:null}
incomplete.bindings.brake='Private ID'
const missingAdvice=await idleAdvice(incomplete)
assert.match(missingAdvice,/主手柄的刹车通道缺失/)
assert.doesNotMatch(missingAdvice,/Private ID/)
const withoutAxis=structuredClone(digital)
withoutAxis.inputs.steer={status:'unassigned',raw:null,output:null}
assert.doesNotMatch(await idleAdvice(withoutAxis),/转向未分配/)
for(const primaryInput of [analog,withoutAxis]){
  const pedalFault=structuredClone(primaryInput)
  pedalFault.pedals={inputs:{throttle:{status:'unassigned'},brake:{status:'unavailable'}}}
  const playback=await replayReport(pedalFault,{advice:true,detail:true,steps:true})
  assert.equal(playback.splitPedals,true)
  assert.equal(playback.channels.throttle,undefined)
  assert.equal(playback.channels.brake,undefined)
  assert.match(playback.advice.join('\n'),/分体踏板的油门未分配/)
  assert.match(playback.advice.join('\n'),/分体踏板的刹车通道缺失/)
  assert(playback.steps.count>0)
}
console.log('Replay advice distinguishes unavailable controls from intentional button-only steering')

const queued=structuredClone(drsOnly)
const pending=[replayReport(digital),replayReport({}),replayReport(queued),replayReport(analog)]
queued.drs.values.fill(0)
const batch=await Promise.allSettled(pending)
assert.deepEqual(batch.map(entry=>entry.status),['fulfilled','rejected','fulfilled','fulfilled'])
assert.match(batch[1].reason.message,/APEX/)
assert.deepEqual(batch[2].value.drs,request.drs)
assert.deepEqual(batch[3].value.channels,result.channels)
assert.deepEqual(environment(),original)
console.log('Queued replay snapshots survive edits and rejected reports without changing host input globals')
