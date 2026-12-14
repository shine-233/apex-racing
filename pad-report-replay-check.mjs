import assert from 'node:assert/strict'
import {axisSample,controllerReport,parsePadBackup,recordSensorFrame} from './controls.js'
import {replayReport} from './pad-report-replay.mjs'
import {cars} from './catalog.js'
import {steeringTravel} from './steering.js'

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
checkFrames(aligned,'steer',[0,0,0,0,0,0.5,-1,0,0,0,-0.5,1])
assert.deepEqual(aligned.steering,{wheelTravel:900,vehicleTravel:360,clippedFrames:2})
assert.deepEqual(aligned.timeline.map(row=>row.steer.targetDegrees),wheelReport.trace.targetDegrees)
assert.deepEqual(aligned.timeline.map(row=>row.steer.appliedDegrees),[0,0,0,0,0,90,-180,0,0,0,-90,180])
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
  assert(Math.abs(captured.trace.targetDegrees[5]-90)<1e-10,car.name)
  assert(Math.abs(captured.trace.targetDegrees[6]+Math.min(360,travel/2))<1e-10,car.name)
  if(uniqueTravel.has(travel))continue
  uniqueTravel.add(travel)
  const playback=await replayReport(captured,{detail:true})
  assert.deepEqual(playback.timeline.map(row=>row.steer.targetDegrees),captured.trace.targetDegrees)
  assert.equal(playback.steering.clippedFrames,Number(travel<720)+Number(travel<450))
  checkFrames(playback,'steer',[0,0,0,0,0,180/travel,-Math.min(1,720/travel),0,0,0,-180/travel,Math.min(1,450/travel)])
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

const stale=report([-120,-80,-80,-40],{brake:'b9'},{brake:inverted},
  {brake:[0.08,0.92,0.5,0.08]},{brake:[1,0,0.6,1]})
const mismatch=await replayReport(stale,{detail:true,advice:true})
assert.deepEqual(mismatch.channels.brake,{invalid:0,zeroed:1,mismatches:1,peak:1,firstNonzeroMs:-80})
assert.equal(mismatch.timeline[2].brake.expected,0.6)
assert(Math.abs(mismatch.timeline[2].brake.actual-0.5)<1e-7)
assert.match(mismatch.advice.join('\n'),/--detail/)
const oneFrame=report([-85],{brake:'b9'},{brake:inverted},{brake:[0.08]},{brake:[1]})
const fresh=await replayReport(oneFrame,{advice:true})
assert.equal(fresh.spanMs,0)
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
for(const field of channels){
  assert.equal(lost.inputs[field].status,'invalid')
  assert.equal(lost.inputs[field].raw,null)
  assert.equal(lost.inputs[field].output,null,`${field} reported an invalid input as neutral`)
  assert.equal(lost.trace.output[field].at(-1),null)
}
const shared=controllerReport({...capture,pedals:{profile:combined,values:{throttle:capture.values[0],brake:capture.values[0]}}},custom,sensors)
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
for(const [index,field] of channels.entries()){
  assert.equal(resumed.inputs[field].status,'sampling')
  assert.equal(resumed.inputs[field].invalid,0)
  assert.equal(resumed.axes[index].invalid,1)
  assert.equal(restarted.channels[field].zeroed,1)
  checkFrames(restarted,field,[0,0,0,field==='steer'?-1:1])
}
console.log('Invalid raw input, recovered zero, post-interruption window and playback passed')

const disconnected=controllerReport({...capture,pedalsDisconnected:true},custom,sensors)
assert.equal(disconnected.trace.output.throttle.at(-1),1)
assert.equal(disconnected.trace.output.brake.at(-1),1)
const blocked=await replayReport(disconnected,{detail:true,advice:true})
assert.equal(blocked.channels.throttle,undefined)
assert.equal(blocked.channels.brake,undefined)
assert.equal(blocked.pedalsDisconnected,true)
assert.match(blocked.advice.join('\n'),/分体踏板.*配对/)
checkFrames(blocked,'steer',[0,0,0,-1])
checkFrames(blocked,'hand',[0,0,0,1])
console.log('Disconnected split pedal reports do not replay primary pedal values')

for(const [brake,status] of [['-','unassigned'],['b2','unavailable']]){
  const solo={...stats.pedals,profile:{...combined,brake},layout:{axes:1,buttons:0}}
  const partial=controllerReport({...stats,pedals:solo},primary,wheel)
  assert.equal(partial.pedals.inputs.brake.status,status)
  assert.equal(partial.pedals.raw.brake,undefined)
  assert.equal(partial.pedals.output.brake,undefined)
  const playback=await replayReport(partial,{detail:true})
  assert.equal(playback.channels.brake,undefined)
  assert.equal(playback.channels.throttle.peak,0.75)
}
console.log('Absent pedal channels do not leak stale curves into a split-device report')
