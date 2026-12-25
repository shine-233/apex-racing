import assert from 'node:assert/strict'
import {parsePadBackup,controllerReport,identifyBinding,pairPedals,pairedRestRanges,pedalWarnings,poll,releaseWarnings,searchByControl,stablePedalPoint,storeProfile,windowStats} from './controls.js'
import {replayReport} from './pad-report-replay.mjs'

const name='Custom analog'
{
  const times=Array.from({length:120},(_,i)=>(i+1)*16)
  const still=value=>windowStats(Array(120).fill(value),times,1920)
  const readings={throttle:still(.04),brake:still(.91)}
  const profile={throttle:'b7',brake:'b6',throttleRange:{rest:0,full:1},brakeRange:{rest:.9,full:.1,points:[.72,.5,.3]}}
  assert.deepEqual(pairedRestRanges(profile,readings),{throttleRange:{rest:.04,full:1},brakeRange:{...profile.brakeRange,rest:.91}})
  assert.equal(pairedRestRanges({...profile,brake:'b7'},readings),null)
  assert.equal(pairedRestRanges(profile,{...readings,throttle:still(.09)}),null)
  assert.equal(profile.throttleRange.rest,0)
}
const legacy={steer:'i00',center:0.2,steerLow:-0.6,steerHigh:0.8,dead:0,expo:1,
  throttle:'f01',throttleRange:{rest:0.8,full:0.2},brake:'b000',brakeRange:{rest:0.9,full:0.1}}
const parsed=parsePadBackup(legacy,name)
assert.equal(parsed.legacy,true)
assert.equal(parsed.profile.hand,'-')
assert.deepEqual(releaseWarnings(parsed.profile),[])
const manualHand=parsePadBackup({...legacy,hand:'b0'},name).profile
assert.match(releaseWarnings(manualHand)[0],/B0.*刹车、手刹无法同时松开/)
assert.deepEqual(releaseWarnings(manualHand,true),[])
assert.equal(pedalWarnings(manualHand,{axes:[0,0],buttons:[0]}),'')
assert.match(pedalWarnings({...manualHand,throttle:'b0',throttleRange:{rest:0,full:1}},{axes:[],buttons:[0]}),/油门、刹车无法同时松开/)
assert.deepEqual(releaseWarnings({throttle:'p2',brake:'n2'}),[])
assert.match(releaseWarnings({throttle:'f2',brake:'r2'})[0],/A2.*油门、刹车无法同时松开/)
assert.deepEqual(releaseWarnings({throttle:'f2',brake:'r2',throttleRange:{rest:0.5,full:1},brakeRange:{rest:0.5,full:1}}),[])
for(const mode of ['b','f','r','p','n']){
  const touching={throttle:mode+'1',brake:mode+'1',throttleRange:{rest:0.4967,full:0.6067},brakeRange:{rest:0.5045,full:0.3545}}
  assert.match(releaseWarnings(touching)[0],/油门、刹车无法同时松开/,mode)
  assert.deepEqual(releaseWarnings({...touching,throttleDead:0.000001}),[],mode)
}
assert.equal(parsePadBackup({...legacy,throttle:'b00',brake:'b6'},name).profile.hand,'-')
assert.equal(parsePadBackup({...legacy,brake:'b6'},name).profile.hand,'b0')
for(const hand of ['b0','b9','-'])assert.equal(parsePadBackup({...legacy,hand},name).profile.hand,hand)
const buttonsOnly={steer:'-',turnLeft:'b00',turnRight:'b02',throttle:'b09',brake:'b03'}
const imported=parsePadBackup(buttonsOnly,name).profile
for(const field of ['hand','reset','pause','cam'])assert.equal(imported[field],'-')
const explicit=parsePadBackup({...buttonsOnly,reset:'b2',pause:'b9',cam:'b3'},name).profile
assert.deepEqual([explicit.reset,explicit.pause,explicit.cam],['b2','b9','b3'])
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
  assert.equal(full.hand,false)
  console.log('Invalid stored layout metadata does not hide a valid legacy calibration')

  const keypad={...pad,id:'Buttons only',axes:[],buttons:Array(10).fill(0)}
  storage.set('apex5.pad.'+keypad.id,buttonsOnly)
  pads[0]=keypad
  const keypadSession=await import('./controls.js?buttons-only')
  const keypadActions=[]
  const readButtons=()=>{now+=35;return keypadSession.poll(action=>keypadActions.push(action))}
  readButtons();readButtons()
  for(const [index,field,value] of [[0,'steer',-1],[2,'steer',1],[9,'throttle',1],[3,'brake',1]]){
    keypad.buttons[index]=1
    const input=readButtons()
    assert.equal(input[field],value)
    assert.equal(input.hand,false)
    keypad.buttons[index]=0
    readButtons()
  }
  assert.deepEqual(keypadActions,[])
  pads[0]=pad
  console.log('Legacy button-only steering and pedals do not inherit conflicting handbrake, reset, pause or camera defaults')

  const rawKey='apex5.pad.'+name,standardKey='apex5.pad.layout.'+JSON.stringify(['pad.'+name,2,1,'standard'])
  let blocked=rawKey
  localStorage.setItem=(key,value)=>{
    if(key===blocked)throw new DOMException('Disabled','QuotaExceededError')
    storage.set(key,JSON.parse(value))
  }
  assert.equal(storeProfile(),false)
  pad.mapping='standard'
  assert.equal(storeProfile(),false)
  frame(0);frame(0)
  assert.equal(storeProfile(),false)
  assert(!storage.has(standardKey))
  blocked=standardKey
  assert.equal(storeProfile(),false)
  assert.deepEqual(storage.get(rawKey).layout,layout)
  assert.deepEqual(storage.get(rawKey).brakeRange,legacy.brakeRange)
  assert(!storage.has(standardKey))
  pad.connected=false;frame(0);assert.equal(storeProfile(),false)
  pad.connected=true;frame(0);frame(0)
  blocked=null
  assert(storeProfile())
  assert.deepEqual(storage.get(standardKey).layout,{...layout,mapping:'standard'})
  assert.equal(storage.get(standardKey).brakeRange,undefined)
  pad.mapping='';frame(0);frame(0)
  assert.deepEqual(frame(3),full)
  assert(storeProfile())
  assert.deepEqual(storage.get(rawKey).throttleRange,legacy.throttleRange)
  assert.deepEqual(storage.get(rawKey).brakeRange,legacy.brakeRange)
  console.log('Failed writes, changed mapping, disconnection and save retry preserve independent layout calibration')

  const firmwareId='Offline calibration'
  const firmwareKey='apex5.pad.'+firmwareId
  const offline={...pad,id:firmwareId,axes:[0,0],buttons:[0]}
  const session=await import('./controls.js?retry-isolation')
  const readOffline=()=>{now+=40;return session.poll(()=>{})}
  const retryLayout='apex5.pad.layout.'+JSON.stringify(['pad.'+firmwareId,2,1,'standard'])
  pads[0]=offline
  storage.set(firmwareKey,{steer:'i0',center:0.15,dead:0,expo:1})
  readOffline()
  blocked=firmwareKey
  assert.equal(session.storeProfile(),false)
  storage.set(firmwareKey,{steer:'i0',center:0.25,dead:0,expo:1})
  blocked=null
  offline.mapping='standard';readOffline()
  assert.equal(session.storeProfile(),true)
  assert.equal(storage.get(retryLayout).layout.mapping,'standard')
  assert.equal(storage.get(firmwareKey).layout.mapping,'')
  assert.equal(storage.get(firmwareKey).center,0.25)
  offline.mapping='';readOffline()
  assert(session.storeProfile())
  assert.equal(storage.get(firmwareKey).center,0.15)
  pads[0]=pad
  console.log('Saving a new firmware mode does not write another mode’s unsaved calibration over newer storage')

  const warming={index:55,id:'Starting HID',connected:true,mapping:''}
  pads.push(warming)
  for(const [axes,buttons] of [[null,[]],[[0],undefined],[{},[]],[{length:-1},[1]],[{length:1.5},[]]]){
    Object.assign(warming,{axes,buttons})
    assert.deepEqual(frame(3),full)
  }
  Object.assign(warming,{axes:[1],buttons:Array(8).fill(1)})
  assert.deepEqual(frame(3),full)
  const originalButtons=pad.buttons
  pad.buttons=undefined
  const events=[]
  const sample=()=>{now+=35;return poll(action=>events.push(action))}
  const neutral={steer:0,throttle:0,brake:0,hand:false}
  assert.deepEqual(sample(),neutral);assert.deepEqual(sample(),neutral)
  assert.deepEqual(events,['lost'])
  assert.equal(storeProfile(),false)
  pad.buttons=originalButtons
  assert.deepEqual(sample(),neutral);assert.deepEqual(sample(),neutral)
  frame(0);frame(0);assert.deepEqual(frame(3),full)
  pads.pop();frame(0);frame(0)
  console.log('Incomplete HID reports isolate the warming port and require neutral before resuming its calibrated inputs')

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
  for(const [rest,full] of [[0.45,0.58],[0.82,0.54]]){
    const dual={key:'dual',slot:1,index:0,pad:{axes:[-1],buttons:[rest]}}
    const notices=[]
    const search=searchByControl([dual],0,message=>notices.push(message),()=>({brake:'b0',brakeRange:{rest,full}}))
    const readDual=(time,axis,button)=>{
      dual.pad.axes[0]=axis;dual.pad.buttons[0]=button
      return search([dual],time)
    }
    for(const time of [10,70,130,190])assert.equal(readDual(time,1,full),undefined)
    assert.deepEqual(notices,[])
    for(const time of [270,330])assert.equal(readDual(time,1,full),undefined)
    assert.match(notices[0],/B0/)
    for(const time of [360,420])assert.equal(readDual(time,-1,full),undefined)
    assert.equal(readDual(440,-1,rest),undefined)
    assert.equal(readDual(474,-1,rest),undefined)
    assert.equal(readDual(475,-1,rest)?.candidate,dual)
    dual.pad.axes[0]=1;dual.pad.buttons[0]=full
    const heldSearch=searchByControl([dual],0,message=>notices.push(message),()=>({brake:'b0',brakeRange:{rest,full}}))
    assert.equal(heldSearch([dual],5),undefined)
    assert.equal(heldSearch([dual],10),undefined)
    assert.equal(notices.length,2)
    assert.match(notices[1],/接口 1 的 B0 扳机尚未松开/)
    dual.pad.buttons[0]=NaN
    assert.equal(heldSearch([dual],15),undefined)
    assert.match(notices[2],/扳机信号异常/)
    dual.pad.axes[0]=-1;dual.pad.buttons[0]=rest
    for(const time of [20,54])assert.equal(heldSearch([dual],time),undefined)
    assert.equal(notices.length,3)
    for(const time of [55,100,160,200])assert.equal(heldSearch([dual],time),undefined)
    assert.equal(notices.length,4)
    assert.match(notices[3],/扳机已松开/)
    dual.pad.axes[0]=1;dual.pad.buttons[0]=full
    for(const time of [240,290,400,560])assert.equal(heldSearch([dual],time),undefined)
    assert.match(notices[4],/B0/)
    dual.pad.axes[0]=-1;dual.pad.buttons[0]=rest
    assert.equal(heldSearch([dual],580),undefined)
    assert.equal(heldSearch([dual],615)?.candidate,dual)
  }
  console.log('A mirrored HID axis cannot bypass a calibrated trigger hold or release during device selection')
  for(const [rest,full] of [[0.21,0.85],[0.91,0.17]])for(const start of [NaN,rest,rest+(full-rest)*0.12]){
    const entry={key:'mirrored',slot:2,index:1,pad:{axes:[-1],buttons:[start]}}
    const notices=[]
    const search=searchByControl([entry],0,text=>notices.push(text),()=>({throttle:'b0',throttleRange:{rest,full}}))
    const sample=(time,axis,button)=>{
      entry.pad.axes[0]=axis;entry.pad.buttons[0]=button
      return search([entry],time)
    }
    if(start===rest)assert.equal(sample(10,-1,NaN),undefined)
    for(const time of [15,100,165,210])assert.equal(sample(time,1,full),undefined)
    for(const time of [230,270])assert.equal(sample(time,-1,full),undefined)
    assert.match(notices.at(-1),/B0 扳机尚未松开/)
    for(const time of [280,314,315])assert.equal(sample(time,-1,rest),undefined)
    assert.match(notices.at(-1),/扳机已松开/)
    for(const time of [340,440,550,660])assert.equal(sample(time,1,full),undefined)
    assert.equal(sample(690,-1,rest),undefined)
    assert.equal(sample(725,-1,rest)?.candidate,entry)
  }
  console.log('A mirrored axis waits for a stable release after a missing or partially pressed calibrated trigger')
  const thresholdPad={key:'edge',slot:1,index:0,pad:{axes:[],buttons:[0.02]}}
  const thresholdSearch=searchByControl([thresholdPad],0,null,()=>({brake:'b0',brakeRange:{rest:0,full:1}}))
  const triggerAt=(time,value)=>{thresholdPad.pad.buttons[0]=value;return thresholdSearch([thresholdPad],time)}
  for(const time of [10,120,240,360])assert.equal(triggerAt(time,1),undefined)
  for(const time of [370,405,440])assert.equal(triggerAt(time,0.03),undefined)
  assert.equal(triggerAt(450,0.029),undefined)
  assert.equal(triggerAt(484,0.029),undefined)
  assert.equal(triggerAt(485,0.029)?.candidate,thresholdPad)
  console.log('Calibrated trigger release must remain strictly below 3% for 35 ms regardless of the initial offset')
  for(const [rest,full,pressedAtRest] of [[0,1,false],[0.05,0.8,false],[0.42,0.76,true],[0.9,0.1,true]]){
    const button={value:rest,pressed:true}
    const entry={key:'trigger',index:0,slot:1,pad:{axes:[],buttons:[button]}}
    const hints=[]
    const find=searchByControl([entry],0,message=>hints.push(message),()=>({brake:'b0',brakeRange:{rest,full}}))
    const sample=(time,value,pressed)=>{
      Object.assign(button,{value,pressed})
      return find([entry],time)
    }
    assert.equal(sample(5,rest,true),undefined)
    if(!pressedAtRest){
      assert.match(hints.at(-1),/仍报告按下/)
      for(const time of [20,130,240,350])assert.equal(sample(time,full,true),undefined)
      for(const time of [360,399])assert.equal(sample(time,rest,true),undefined)
      for(const time of [400,435])assert.equal(sample(time,rest,false),undefined)
    }
    for(const time of [450,560,670,780])assert.equal(sample(time,full,true),undefined)
    assert.match(hints.at(-1),/请完全松开 B0/)
    if(!pressedAtRest){
      assert.equal(sample(800,rest,false),undefined)
      for(const time of [830,870])assert.equal(sample(time,rest,true),undefined)
    }
    assert.equal(sample(880,rest,pressedAtRest),undefined)
    assert.equal(sample(914,rest,pressedAtRest),undefined)
    assert.equal(sample(915,rest,pressedAtRest)?.candidate,entry)
  }
  console.log('Device selection waits for the pressed flag to clear except for offset or reversed calibrated triggers')
  for(const [mode,rest,full] of [['p',0.42,0.52],['n',0.54,0.43],['f',0.68,0.58],['r',0.34,0.46]]){
    const value=position=>mode==='p'?position:mode==='n'?-position:mode==='f'?2*position-1:1-2*position
    const axis={key:'short',slot:1,index:1,pad:{axes:[value(full)],buttons:[]}}
    const profile={throttle:mode+'0',throttleRange:{rest,full}}
    const hints=[]
    const find=searchByControl([axis],0,message=>hints.push(message),()=>profile)
    const sample=(time,position)=>{axis.pad.axes[0]=value(position);return find([axis],time)}
    for(const time of [10,80,140,220])assert.equal(sample(time,rest),undefined)
    assert.equal(hints.length,0)
    sample(240,NaN)
    for(const time of [260,320,400,460])assert.equal(sample(time,full),undefined)
    assert.equal(hints.length,0)
    sample(470,rest);sample(505,rest)
    for(const time of [510,580,650,710])assert.equal(sample(time,full),undefined)
    assert.match(hints[0],/A0/)
    const partial=rest+0.15*(full-rest)
    assert.equal(sample(730,partial),undefined)
    assert.equal(sample(790,partial),undefined)
    assert.equal(sample(800,rest),undefined)
    assert.equal(sample(834,rest),undefined)
    assert.equal(sample(835,rest)?.candidate,axis)
  }
  console.log('Short calibrated pedal axes ignore initial release and held recovery until a fresh press and stable release')
  const interruptedAxis={key:'candidate',slot:1,index:0,pad:{axes:[0.05],buttons:[]}}
  const hints=[]
  const findAxis=searchByControl([interruptedAxis],0,message=>hints.push(message))
  const observeAxis=(time,value)=>{
    interruptedAxis.pad.axes[0]=value
    return findAxis([interruptedAxis],time)
  }
  observeAxis(12,NaN);observeAxis(18,0.85);observeAxis(48,0.85)
  for(const time of [64,117,181,254])assert.equal(observeAxis(time,0.05),undefined)
  assert.deepEqual(hints,[])
  for(const time of [276,320,390,460])assert.equal(observeAxis(time,0.85),undefined)
  assert.equal(hints.length,1)
  assert.equal(observeAxis(480,0.05),undefined)
  assert.equal(observeAxis(515,0.05).candidate,interruptedAxis)
  console.log('Device search preserves the original wheel center through a signal dropout at full lock')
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

  for(const mode of ['different counts','different mappings','same layout'])for(const delayed of [false,true]){
    const id='Prototype '+mode
    const primary={index:2,id,connected:true,mapping:'',axes:[0],buttons:[0]}
    const secondary={index:0,id,connected:true,mapping:mode==='different mappings'?'standard':'',axes:[0],buttons:mode==='different counts'?[0,0]:[0]}
    for(const [key,controller] of [['apex5.pad.',primary],['apex5.pad.slot2.',secondary]]){
      const layout={axes:controller.axes.length,buttons:controller.buttons.length,mapping:controller.mapping}
      storage.set(key+id,{layout,steer:controller===primary?'a0':'i0',dead:0,expo:1})
    }
    const {poll:bootPoll}=await import('./controls.js?cold-boot-'+encodeURIComponent(mode)+'-'+delayed)
    pads.splice(0,pads.length,secondary,null,delayed?null:primary)
    const bootFrame=()=>{now+=40;return bootPoll(()=>{})}
    bootFrame();bootFrame()
    const firstDirection=mode==='same layout'?1:-1
    secondary.axes[0]=1;assert.equal(bootFrame().steer,firstDirection)
    pads[2]=primary;assert.equal(bootFrame().steer,firstDirection)
    secondary.connected=false;bootFrame();bootFrame()
    primary.axes[0]=1;assert.equal(bootFrame().steer,-firstDirection)
  }
  console.log('Cold start matches unique HID layouts in reversed and delayed port order, with ambiguous layouts retaining port order')
  for(const slot of [3,4]){
    const id='Sequential plug-in '+slot
    const controller={index:0,id,connected:true,mapping:'',axes:[0],buttons:[0]}
    const layout={axes:1,buttons:1,mapping:''}
    const expectedKey=`apex5.pad.slot${slot}.${id}`
    storage.set(expectedKey,{layout,steer:'i0',dead:0,expo:1})
    const session=await import('./controls.js?sequential-'+slot)
    pads.splice(0,pads.length,controller)
    const readSingle=()=>{now+=40;return session.poll(()=>{})}
    readSingle();readSingle();controller.axes[0]=1
    assert.equal(readSingle().steer,-1)
    assert(session.storeProfile())
    assert.equal(storage.get(expectedKey).expo,1)
    assert(!storage.has('apex5.pad.'+id))
  }
  console.log('A lone controller with a unique layout restores its third or fourth calibration slot on a fresh start')
  for(const shared of [false,true]){
    const id='Multiple firmware modes '+shared
    const controller={index:0,id,connected:true,mapping:'',axes:[0],buttons:[0]}
    const active={axes:1,buttons:1,mapping:''}
    const firmware={...active,mapping:'standard'}
    storage.set('apex5.pad.'+id,{layout:firmware})
    storage.set('apex5.pad.slot2.'+id,{layout:shared?active:{...firmware,axes:3},steer:'i0',dead:0,expo:1})
    const selected=shared?'pad.'+id:'pad.slot2.'+id
    storage.set('apex5.pad.layout.'+JSON.stringify([selected,1,1,'']),{layout:active,steer:shared?'a0':'i0',dead:0,expo:1})
    const {poll:selectMode}=await import('./controls.js?firmware-'+shared)
    pads.splice(0,pads.length,controller)
    const readMode=()=>{now+=40;return selectMode(()=>{})}
    readMode();readMode();controller.axes[0]=1
    assert.equal(readMode().steer,shared?1:-1)
  }
  console.log('An alternate firmware layout restores the matching profile while ambiguous saved modes keep slot order')
  const chainSession=await import('./controls.js?firmware-chain')
  const chainFrame=()=>{now+=40;return chainSession.poll(()=>{})}
  const orders=[[1,4,3,2],[2,1,4,3],[3,4,2,1],[4,3,2,1]]
  for(const order of orders){
    const id='Linked firmware '+order.join('')
    const devices=order.map((slot,index)=>{
      const key=slot===1?'pad.'+id:`pad.slot${slot}.${id}`
      const layout={axes:slot,buttons:1,mapping:''}
      storage.set('apex5.'+key,{layout,steer:'a0',dead:0,expo:1})
      if(slot<4){
        const alternate='apex5.pad.layout.'+JSON.stringify([key,slot+1,1,''])
        storage.set(alternate,{layout:{...layout,axes:slot+1},steer:'i0',dead:0,expo:1})
      }
      return {index,id,connected:true,mapping:'',axes:Array(slot).fill(0),buttons:[0]}
    })
    pads.splice(0,pads.length,...devices)
    for(const current of devices){
      chainFrame();chainFrame();current.axes[0]=1
      assert.equal(chainFrame().steer,1,`order ${order} at port ${current.index}`)
      current.connected=false
    }
  }
  console.log('Four controllers with interlocking firmware layouts resolve uniquely regardless of port order')
}finally{
  for(const [key,descriptor] of original){
    if(descriptor)Object.defineProperty(globalThis,key,descriptor)
    else delete globalThis[key]
  }
}
