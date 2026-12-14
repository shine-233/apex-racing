import assert from 'node:assert/strict'
import {parsePadBackup,controllerReport,identifyBinding,pairPedals,poll,searchByControl,stablePedalPoint} from './controls.js'
import {replayReport} from './pad-report-replay.mjs'

const name='Custom analog'
const legacy={steer:'i00',center:0.2,steerLow:-0.6,steerHigh:0.8,dead:0,expo:1,
  throttle:'f01',throttleRange:{rest:0.8,full:0.2},brake:'b000',brakeRange:{rest:0.9,full:0.1}}
const parsed=parsePadBackup(legacy,name)
assert.equal(parsed.legacy,true)
assert.deepEqual(parsePadBackup({...legacy,deviceId:name},name).profile,parsed.profile)
assert.throws(()=>parsePadBackup({...legacy,deviceId:'Other pad'},name),/型号/)
const backup={format:'apex6-pad-profile',version:1,profile:parsed.profile,deviceId:name}
const layout={axes:2,buttons:1,mapping:''}
assert.throws(()=>parsePadBackup({...backup,layout:{...layout,axes:Number.MAX_SAFE_INTEGER+1}},name),/布局/)
console.log('Legacy profiles retain calibration and explicit device identities are checked')

const pad={id:name,connected:true,index:0,axes:[0.2,0.6],buttons:[{value:0.9,pressed:true}],mapping:''}
const values=[[0.2,0.2,0.5,-0.6],[0.6,0.6,0,-0.6],[0.9,0.9,0.5,0.1]]
const stats={now:200,times:[100,135,160,200],values,raw:values.map(series=>series.at(-1)),axes:pad.axes,buttons:[],ranges:[],axisInvalid:[]}
const report=controllerReport(stats,parsed.profile,pad)
const summary=await replayReport(JSON.parse(JSON.stringify(report)),{detail:true})
assert.equal(summary.timeline.at(-1).steer.actual,1)
assert.equal(summary.timeline.at(-1).throttle.actual,1)
assert.equal(summary.timeline.at(-1).brake.actual,1)
assert(Math.abs(summary.timeline[2].steer.actual+0.5)<1e-7)
assert(Math.abs(summary.timeline[2].throttle.actual-0.5)<1e-7)
assert(Math.abs(summary.timeline[2].brake.actual-0.5)<1e-7)
console.log('Reversed axes and trigger calibration survive report export and replay')

const storage=new Map([['apex5.pad.'+name,{...legacy,layout:{...layout,axes:-1}}]])
const pads=[pad]
let now=0
const nodes={device:{},dialog:{open:false}}
const environment={document:{hidden:false,getElementById:id=>nodes[id]},performance:{now:()=>now},navigator:{getGamepads:()=>pads},localStorage:{getItem:key=>JSON.stringify(storage.get(key)??null)}}
const original=new Map()
try{
  for(const [key,value] of Object.entries(environment)){
    original.set(key,Object.getOwnPropertyDescriptor(globalThis,key))
    Object.defineProperty(globalThis,key,{value,configurable:true})
  }
  function frame(index){
    now+=35
    pad.axes[0]=values[0][index];pad.axes[1]=values[1][index]
    pad.buttons[0].value=values[2][index]
    return poll(()=>{})
  }
  frame(0);frame(1)
  const full=frame(3)
  assert.equal(full.steer,1)
  assert.equal(full.throttle,1)
  assert.equal(full.brake,1)
  console.log('Invalid stored layout metadata does not hide a valid legacy calibration')

  const second={...pad,index:1,axes:[0,0],buttons:[{value:0,pressed:false}]}
  const named={...second,index:2,id:'slot2.'+name,axes:[0,0]}
  storage.set('apex5.pad.slot2.'+name,{steer:'i0',dead:0,expo:1})
  pads.push(second,named);frame(0)
  pad.connected=false;frame(0);frame(0)
  second.axes[0]=1;assert.equal(frame(0).steer,-1)
  second.connected=false;frame(0);frame(0)
  named.axes[0]=1;assert.equal(frame(0).steer,1)
  named.connected=false;second.connected=true;second.axes[0]=0;frame(0);frame(0)
  second.axes[0]=1;assert.equal(frame(0).steer,-1)
  console.log('Duplicate controller slots stay distinct from literal firmware names')

  second.connected=false
  const numeric={id:'Legacy analog',index:3,connected:true,mapping:'',axes:[0.2,0.6],buttons:[0.9]}
  pads.push(numeric)
  storage.set('apex5.pad.'+numeric.id,legacy)
  for(const [index,row] of summary.timeline.entries()){
    numeric.axes=[values[0][index],values[1][index]];numeric.buttons[0]=values[2][index]
    const output=frame(index)
    for(const field of ['steer','throttle','brake'])assert.equal(output[field],row[field].actual,`${field} frame ${index}`)
  }
  numeric.buttons[0]=NaN;assert.equal(frame(0).brake,0)
  numeric.buttons[0]=0.1;assert.equal(frame(0).brake,0)
  numeric.buttons[0]=0.9;assert.equal(frame(0).brake,0)
  numeric.buttons[0]=0.1;assert.equal(frame(0).brake,1)
  const found=[]
  const binding={field:'throttle',buttons:[0],axes:[],deadline:12000,note:{},finish:code=>found.push(code)}
  for(const time of [0,60,120])identifyBinding(binding,{axes:[],buttons:[1]},time)
  assert.deepEqual(found,['b0'])
  console.log('Legacy numeric buttons match modern report playback, recovery and binding')
  for(const [rest,full,code] of [[-1,0.8,'f0'],[1,-0.8,'r0']]){
    for(const field of ['throttle','brake','hand']){
      const matches=[]
      const state={field,analogHand:true,buttons:[0,0],axes:[rest,rest],deadline:12000,note:{},finish:input=>matches.push(input)}
      const sample=(time,otherAxis=rest,otherButton=0)=>identifyBinding(state,{axes:[full,otherAxis],buttons:[1,otherButton]},time)
      for(const time of [0,40,80])sample(time)
      sample(120,full)
      assert.match(state.note.textContent,/A0、A1 同时变化/)
      for(const time of [140,180,220])sample(time)
      sample(260,rest,1)
      assert.match(state.note.textContent,/B0、B1 同时变化/)
      for(const time of [280,320,360,399])sample(time)
      assert.deepEqual(matches,[])
      sample(400)
      assert.deepEqual(matches,[code])
    }
  }
  console.log('Numeric trigger and axis pairs retain full travel only after independent inputs stop competing')
  for(const field of ['throttle','brake']){
    const matches=[]
    const state={field,buttons:[0],axes:[],deadline:12000,note:{},finish:input=>matches.push(input)}
    const sample=(time,value)=>identifyBinding(state,{axes:[],buttons:[value]},time)
    sample(0,1);sample(60,NaN)
    for(const time of [90,150,210])sample(time,1)
    sample(240,0);sample(274,0)
    for(const time of [285,345,405])sample(time,1)
    assert.deepEqual(matches,[])
    sample(435,0);sample(470,0)
    for(const time of [480,540,600])sample(time,1)
    assert.deepEqual(matches,['b0'])
  }
  console.log('Interrupted numeric trigger requires 35 ms at rest before a new press can bind')
  for(const field of ['throttle','brake']){
    const matches=[]
    const binding={field,buttons:[NaN],axes:[],deadline:12000,note:{},finish:code=>matches.push(code)}
    const sample=(time,value,timestamp=0)=>identifyBinding(binding,{buttons:[value],axes:[],timestamp},time)
    sample(0,1);sample(60,1);sample(120,1)
    sample(150,0);sample(185,0)
    sample(200,1,190);sample(260,1,190);sample(NaN,1)
    sample(320,1);sample(380,1);sample(440,1)
    sample(460,0);sample(495,0)
    sample(510,1,500);sample(630,1,60);sample(630,1,60)
    assert.deepEqual(matches,[])
    sample(650,1,NaN)
    assert.deepEqual(matches,['b0'])
  }
  const rawTrigger=[{key:'single',index:0,slot:1,pad:{buttons:[0],axes:[],mapping:''}}]
  const selectTrigger=searchByControl(rawTrigger,0)
  rawTrigger[0].pad.buttons[0]=1
  for(const time of [20,20,10,NaN,30,30])assert.equal(selectTrigger(rawTrigger,time),undefined)
  assert.equal(selectTrigger(rawTrigger,45)?.candidate,rawTrigger[0])
  const neutralPoint={}
  for(const time of [0,80,160,120,220,NaN,260,340,420])assert(!stablePedalPoint(neutralPoint,0.12,time))
  assert(stablePedalPoint(neutralPoint,0.12,480))
  console.log('Single trigger recovery and device selection reject duplicate or invalid sample times without requiring a hardware clock')
  const steeringMatches=[]
  const steering={field:'steer',buttons:[],axes:[0.02,-1,0.08,1],axisRecovery:new Map([[2,{rest:0.08}]]),note:{},deadline:12000,finish:code=>steeringMatches.push(code)}
  const turn=(time,first,third)=>identifyBinding(steering,{buttons:[],axes:[first,-1,third,1]},time)
  turn(0,0.02,0.55)
  assert.match(steering.note.textContent,/A2 尚未回正.*请先回正至 0\.080/)
  turn(20,0.02,0.08);turn(54,0.02,0.08)
  assert(steering.axisRecovery.has(2))
  turn(55,0.02,0.08)
  assert(!steering.axisRecovery.has(2))
  turn(70,NaN,0.08)
  assert.match(steering.note.textContent,/A0 信号异常/)
  turn(110,0.95,0.08)
  assert.match(steering.note.textContent,/A0 尚未回正.*请先回正至 0\.020/)
  turn(130,0.02,0.08);turn(165,0.02,0.08)
  turn(180,0.88,-0.8)
  assert.match(steering.note.textContent,/同时变化，请仅操作目标轴/)
  for(const time of [190,230,270,309])turn(time,0,-0.8)
  assert.deepEqual(steeringMatches,[])
  turn(310,0,-0.8)
  assert.deepEqual(steeringMatches,['i2'])
  console.log('Steering prompts distinguish invalid samples from offset neutral and enforce the 35 ms recovery')
  for(const [rest,full] of [[0.42,0.56],[0.84,0.64]]){
    const devices=[0,1].map(index=>({key:`device${index}`,index,slot:index+1,pad:{...numeric,index,buttons:[rest]}}))
    const search=searchByControl(devices,0,null,()=>({throttle:'b0',throttleRange:{rest,full}}))
    devices[1].pad.buttons[0]=full
    for(const time of [10,110,220,340])assert.equal(search(devices,time),undefined)
    devices[1].pad.buttons[0]=rest
    assert.equal(search(devices,360),undefined)
    assert.equal(search(devices,394),undefined)
    assert.equal(search(devices,395)?.candidate,devices[1])
  }
  console.log('Device selection respects short forward and reverse trigger calibration')
  for(const step of [8,20,50,100]){
    for(const reset of [false,true]){
      const center={}
      for(let time=0;time<30000;time+=step)stablePedalPoint(center,0,time)
      if(reset)stablePedalPoint(center,-0.3,30000)
      for(let time=30000+step;time<=30500;time+=step)stablePedalPoint(center,0.02,time)
      assert(center.ready&&center.last-center.since>=220&&center.count>=4)
      assert(Math.abs(center.sum/center.count-0.02)<1e-7)
      assert.equal(center.low,0.02);assert.equal(center.high,0.02)
    }
  }
  console.log('Recent steering neutral follows small adjustments after a 30 second dwell at four sampling rates')
  const split={id:'Indexed pedals',index:4,connected:true,mapping:'',axes:{0:1,length:1},buttons:{0:0,length:1}}
  const devices=[{index:split.index,key:split.id,slot:1,pad:split}]
  const select=searchByControl(devices,0)
  split.buttons[0]=1
  assert.equal(select(devices,10),undefined)
  assert.equal(select(devices,20)?.candidate,devices[0])
  const learned=[]
  const trigger={field:'throttle',buttons:[0],axes:[1],note:{},deadline:12000,finish:code=>learned.push(code)}
  for(const time of [0,60,120])identifyBinding(trigger,split,time)
  assert.deepEqual(learned,['b0'])
  storage.set('apex5.pad.'+split.id,{steer:'-',throttle:'b0',brake:'r0',hand:'-'})
  pads.push(split);frame(0)
  assert(pairPedals(split.index));assert.equal(frame(0).throttle,0)
  split.buttons[0]=0;frame(0)
  split.buttons[0]=0.72;split.axes[0]=-0.5
  assert.equal(frame(0).throttle,0.72);assert.equal(frame(0).brake,0.75)
  split.axes[0]=NaN;assert.equal(frame(0).brake,0)
  split.axes[0]=-1;assert.equal(frame(0).brake,0);assert.equal(frame(0).throttle,0.72)
  split.axes[0]=1;frame(0);split.axes[0]=-1;assert.equal(frame(0).brake,1)
  console.log('Indexed split pedal device selection, trigger binding and isolated axis recovery passed')
}finally{
  for(const [key,descriptor] of original){
    if(descriptor)Object.defineProperty(globalThis,key,descriptor)
    else delete globalThis[key]
  }
}
