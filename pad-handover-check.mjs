import assert from 'node:assert/strict'

const events=new EventTarget()
const nodes={device:{},dialog:{open:false}}
const logs=[],actions=[]
let now=0
function controller(index,serial){
  return {index,id:'Custom racer',mapping:'standard',connected:true,axes:[0],
    buttons:Array.from({length:17},()=>({value:0,pressed:false})),
    vibrationActuator:{
      playEffect(type,settings){
        logs.push([serial,type,settings.duration])
        return new Promise(resolve=>{this.finish=resolve})
      },
      async reset(){logs.push([serial,'reset'])}
    }}
}
const first=controller(0,'first'),spare=controller(1,'spare'),pads=[first,spare]
const page=Object.assign(new EventTarget(),{hidden:false,getElementById:id=>nodes[id]})
function freshPage(){
  Object.defineProperty(globalThis,'window',{value:new EventTarget(),configurable:true})
  Object.defineProperty(globalThis,'document',{value:Object.assign(new EventTarget(),{hidden:false,getElementById:page.getElementById}),configurable:true})
}
const environment={window:events,document:page,navigator:{getGamepads:()=>pads},performance:{now:()=>now},
  localStorage:{getItem:key=>key==='apex5.pad.slot2.Custom racer'?JSON.stringify({steer:'i0'}):null}}
const originals=new Map()
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const disconnect=gamepad=>window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad}))
const neutral={steer:0,throttle:0,brake:0,hand:false}
function hold(pad,held){
  pad.axes[0]=Number(held)
  for(const index of [0,6,7,9])Object.assign(pad.buttons[index],{value:Number(held),pressed:held})
}
try{
  for(const [name,value] of Object.entries(environment)){
    originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name))
    Object.defineProperty(globalThis,name,{value,configurable:true})
  }
  const {poll,feedback,pairPedals,identifyBinding,searchByControl,keys}=await import('./controls.js')
  const frame=(elapsed=16)=>{now+=elapsed;return poll(action=>actions.push(action))}
  const drive={speed:20,wheels:[{load:100,staticLoad:100,abs:true}]}
  frame();frame(35)
  first.axes[0]=1
  keys.add('KeyA');assert.equal(frame().steer,-1);keys.clear()
  assert.equal(frame().steer,1)
  keys.add('KeyA');assert.equal(frame().steer,-1);keys.clearForPause()
  first.buttons[7].value=1
  assert.deepEqual(frame(),neutral)
  hold(first,false);frame();frame(35)
  first.axes[0]=1;assert.equal(frame().steer,1)
  first.axes[0]=0;frame()
  console.log('Keyboard handoff restores the wheel while a pause between polls guards steering and throttle')
  first.buttons[7].value=1
  assert.equal(frame().throttle,1)
  feedback(drive)
  assert.deepEqual(logs,[['first','dual-rumble',45]])
  const replacement=controller(0,'replacement')
  first.connected=false;pads[0]=replacement;hold(replacement,true)
  assert.deepEqual(frame(),neutral)
  assert.deepEqual(actions,['lost'])
  assert.deepEqual(logs.at(-1),['first','reset'])
  first.vibrationActuator.finish('not-supported');await tick()
  assert.equal(logs.length,2)
  hold(replacement,false);frame();frame(35)
  replacement.axes[0]=1;replacement.buttons[7].value=1
  assert.equal(frame().steer,1);assert.equal(frame().throttle,1)
  feedback(drive);assert.deepEqual(logs.at(-1),['replacement','dual-rumble',45])
  disconnect(first)
  assert.equal(logs.length,3)
  assert.equal(frame().throttle,1);assert.deepEqual(actions,['lost'])
  console.log('Same-name replacement on a reused port requires neutral and stops the previous motor')
  events.dispatchEvent(new Event('blur'))
  assert.deepEqual(logs.at(-1),['replacement','reset'])
  hold(replacement,true);assert.deepEqual(frame(),neutral)
  page.hidden=true;page.dispatchEvent(new Event('visibilitychange'))
  events.dispatchEvent(new Event('focus'))
  hold(replacement,false);frame();frame(40)
  hold(replacement,true);page.hidden=false;page.dispatchEvent(new Event('visibilitychange'))
  assert.deepEqual(frame(),neutral);assert.deepEqual(actions,['lost'])
  hold(replacement,false);frame();frame(35)
  replacement.buttons[7].value=1;assert.equal(frame().throttle,1)
  replacement.vibrationActuator.finish('not-supported');await tick()
  assert.equal(logs.length,4)
  console.log('Blur, hidden focus and held buttons do not transfer motor or throttle state')
  assert(pairPedals(1));frame();spare.buttons[7].value=1;assert.equal(frame().throttle,1)
  events.dispatchEvent(new Event('blur'))
  navigator.getGamepads=()=>[]
  assert.deepEqual(frame(),neutral)
  assert.deepEqual(actions,['lost'],'suppressed background gamepads must not be treated as unplugged')
  navigator.getGamepads=()=>pads
  events.dispatchEvent(new Event('focus'))
  assert.deepEqual(frame(),neutral)
  spare.buttons[7].value=0;frame();spare.buttons[7].value=0.72
  assert.equal(frame().throttle,0.72)
  console.log('Temporary background device suppression preserves the pedal pairing and release guard')
  spare.connected=false;pads[1]=controller(1,'new pedals');hold(pads[1],true)
  assert.deepEqual(frame(),neutral);assert.deepEqual(actions,['lost','lost'])
  hold(pads[1],false);frame();hold(pads[1],true);assert.equal(frame().throttle,0)
  assert(pairPedals(1));assert.equal(frame().throttle,0)
  hold(pads[1],false);frame();hold(pads[1],true);assert.equal(frame().throttle,1)
  disconnect(spare)
  assert.equal(frame().throttle,1);assert.deepEqual(actions,['lost','lost'])
  console.log('Paired pedals replaced under the same name and index must be paired again')
  replacement.connected=false;disconnect(replacement)
  assert.deepEqual(frame(),neutral)
  assert.deepEqual(actions,['lost','lost','lost'])
  replacement.connected=true;hold(replacement,true);assert.deepEqual(frame(),neutral)
  hold(replacement,false);frame();frame(35)
  replacement.axes[0]=1;assert.equal(frame().steer,1)
  console.log('Late disconnect events are isolated and a live disconnect still requires recentering')
  for(let sample=0;sample<4;sample++){
    pads[0]={...replacement,axes:[0.6],buttons:replacement.buttons.map(button=>({...button}))}
    assert(frame().steer>0)
  }
  assert.equal(actions.length,3)
  events.dispatchEvent(new Event('pagehide'))
  events.dispatchEvent(new Event('blur'))
  events.dispatchEvent(new Event('pageshow'))
  hold(pads[0],false);frame();frame(40)
  hold(pads[0],true);assert.deepEqual(frame(),neutral)
  events.dispatchEvent(new Event('focus'))
  assert.deepEqual(frame(),neutral);assert.equal(actions.length,3)
  hold(pads[0],false);frame();frame(35)
  pads[0].axes[0]=1;assert.equal(frame().steer,1)
  console.log('Fresh snapshots preserve ownership and pageshow alone does not release the focus guard')
  hold(pads[0],false);hold(pads[1],false);frame();assert(pairPedals(1));frame()
  pads[1].buttons[6].value=0.9;assert.equal(frame().brake,0.9)
  events.dispatchEvent(new Event('blur'))
  pads[1].connected=false;disconnect(pads[1]);assert.deepEqual(frame(),neutral)
  assert.equal(actions.length,4)
  pads[1]=controller(1,'background replacement');hold(pads[1],true)
  assert(!pairPedals(1));assert.deepEqual(frame(),neutral)
  events.dispatchEvent(new Event('focus'))
  assert.deepEqual(frame(),neutral)
  hold(pads[1],false);frame();hold(pads[1],true);assert.deepEqual(frame(),neutral)
  assert(pairPedals(1));assert.deepEqual(frame(),neutral)
  hold(pads[1],false);frame();pads[1].buttons[6].value=0.65;assert.equal(frame().brake,0.65)
  assert.equal(actions.length,4)
  console.log('Actual background disconnect and replacement require explicit pairing after focus')
  for(const field of ['pause','cam','reset','heat','drs','shiftUp','shiftDown','hand']){
    const matches=[]
    const state={field,buttons:[],axes:[-1],deadline:12000,note:{},finish:code=>matches.push(code)}
    const sample=(time,value)=>identifyBinding(state,{axes:[value],buttons:[]},time)
    sample(0,NaN);sample(16,1);sample(32,1);sample(48,-1);sample(64,-1)
    assert.deepEqual(matches,[],`${field} learned the release direction after signal loss`)
    sample(315,-1);sample(349,-1);sample(360,1);sample(380,1)
    assert.deepEqual(matches,[],`${field} did not reset the neutral timer after a 251 ms gap`)
    sample(400,-1);sample(435,-1);sample(450,1);sample(470,1)
    assert.deepEqual(matches,['f0'])
  }
  console.log('Axis shortcut discovery keeps its original rest direction after invalid samples and gaps')
  for(const field of ['brake','throttle'])for(const inverted of [false,true])for(const dead of [0.04,0.2]){
    const [rest,full]=inverted?[0.9,0.35]:[0.05,0.75]
    const profile={[field]:'b0',[field+'Range']:{rest,full},[field+'Dead']:dead,[field+'Expo']:2.5}
    const button={value:full,pressed:full>=0.5}
    const entry={key:'pedals',index:0,slot:1,pad:{buttons:[button],axes:[]}}
    const search=searchByControl([entry],0,undefined,()=>profile)
    const sample=(time,travel)=>{
      button.value=Math.fround(rest+(full-rest)*(dead+travel*(1-dead)))
      button.pressed=button.value>=0.5
      return search([entry],time)
    }
    for(const time of [10,45])assert.equal(sample(time,0.029),undefined)
    for(const time of [60,180,290,390])assert.equal(sample(time,0.6),undefined)
    for(const time of [410,460])assert.equal(sample(time,0.03),undefined)
    assert.equal(sample(470,0.029),undefined)
    assert.equal(sample(504,0.029),undefined)
    assert.equal(sample(505,0.029)?.candidate,entry,`${field} ${inverted} ${dead}`)
  }
  console.log('Eight calibrated trigger searches honor dead zones and the strict 3% linear release threshold')
  for(const mode of ['p','n','f','r'])for(const dead of [0,0.2])for(const inverted of [false,true]){
    const rest=inverted?0.84:0.15,full=inverted?0.2:0.82
    const profile={brake:mode+'0',brakeRange:{rest,full},brakeDead:dead,brakeExpo:2.5}
    const raw=travel=>{
      const value=rest+(full-rest)*(dead+travel*(1-dead))
      return Math.fround(mode==='n'?-value:mode==='f'?2*value-1:mode==='r'?1-2*value:value)
    }
    const entry={key:'pedals',index:0,slot:1,pad:{buttons:[],axes:[raw(0.029)]}}
    const hints=[]
    const search=searchByControl([entry],0,text=>hints.push(text),()=>profile)
    const sample=(time,travel)=>{entry.pad.axes[0]=raw(travel);return search([entry],time)}
    for(const time of [10,80,140,220])assert.equal(sample(time,0.02),undefined)
    assert.equal(hints.length,0)
    for(const time of [250,325,390,435])assert.equal(sample(time,0.8),undefined)
    assert.match(hints.at(-1),/A0/)
    for(const time of [460,510])assert.equal(sample(time,0.03),undefined)
    assert.equal(sample(520,0.029),undefined)
    assert.equal(sample(554,0.029),undefined)
    assert.equal(sample(555,0.029)?.candidate,entry,`${mode} ${dead} ${inverted}`)
  }
  for(const direction of [-1,1]){
    const entry={key:'combined',index:0,slot:1,pad:{buttons:[],axes:[0]}}
    const profile={throttle:'f0',brake:'r0',throttleRange:{rest:0.5,full:1},brakeRange:{rest:0.5,full:1},brakeDead:0.2}
    const search=searchByControl([entry],0,null,()=>profile)
    const sample=(time,value)=>{entry.pad.axes[0]=value;return search([entry],time)}
    for(const time of [10,80,140,220])assert.equal(sample(time,direction),undefined)
    for(const time of [230,280])assert.equal(sample(time,0.031),undefined)
    assert.equal(sample(290,-0.2),undefined)
    assert.equal(sample(325,-0.2)?.candidate,entry)
  }
  console.log('18 pedal axis searches share driving dead zones and wait for both halves of a combined pedal to release')
  for(const mode of ['b','p','n','f','r'])for(const field of ['brake','throttle']){
    const profile={[field]:mode+'0',[field+'Dead']:0.2}
    const raw=value=>Math.fround(mode==='n'?-value:mode==='f'?2*value-1:mode==='r'?1-2*value:value)
    const input=[raw(0.2)]
    const entry={key:'offset',index:0,slot:1,pad:{buttons:mode==='b'?input:[],axes:mode==='b'?[]:input}}
    const hints=[]
    const search=searchByControl([entry],0,text=>hints.push(text),()=>profile)
    const sample=(time,value)=>{input[0]=raw(value);return search([entry],time)}
    for(const time of [10,125,235,355])assert.equal(sample(time,0.19),undefined)
    assert.equal(hints.length,0)
    for(const time of [370,485,590,720])assert.equal(sample(time,0.83),undefined)
    assert.match(hints.at(-1),mode==='b'?/B0/:/A0/)
    assert.equal(sample(730,0.2),undefined)
    assert.equal(sample(765,0.2)?.candidate,entry,`${field} ${mode}`)
  }
  console.log('Ten dead-zone-only configurations reject resting noise without a stored travel range')
  for(const mode of ['p','n','f','r'])for(const mirrored of [false,true]){
    const raw=value=>Math.fround(mode==='n'?-value:mode==='f'?2*value-1:mode==='r'?1-2*value:value)
    const entry={key:'hybrid',index:0,slot:1,pad:{buttons:[0],axes:[raw(0)]}}
    const hints=[]
    const search=searchByControl([entry],0,text=>hints.push(text),()=>({brake:'b0',brakeDead:0.2}))
    const sample=(time,value)=>{
      entry.pad.buttons[0]=mirrored?value:0
      entry.pad.axes[0]=raw(value)
      return search([entry],time)
    }
    for(const time of [10,80,140,220])assert.equal(sample(time,0.19),undefined)
    assert.equal(hints.length,mirrored?0:1)
    assert.equal(sample(235,0),undefined)
    assert.equal(sample(270,0)?.candidate,mirrored?undefined:entry)
    if(!mirrored)continue
    for(const time of [300,415,520,625])assert.equal(sample(time,0.84),undefined)
    assert.match(hints.at(-1),/B0/)
    assert.equal(sample(635,0),undefined)
    assert.equal(sample(670,0)?.candidate,entry)
  }
  console.log('Eight hybrid searches distinguish mirrored trigger noise from independent controller axes')
  for(const mode of ['p','n','f','r'])for(const initial of [1,NaN])for(const interruption of ['held','gap','rollback']){
    const raw=value=>Math.fround(mode==='n'?-value:mode==='f'?2*value-1:mode==='r'?1-2*value:value)
    const entry={key:'pedals',index:0,slot:1,pad:{buttons:[],axes:[raw(initial)]}}
    const hints=[]
    const search=searchByControl([entry],0,text=>hints.push(text),()=>({brake:mode+'0',brakeRange:{rest:0,full:1}}))
    const sample=(time,value)=>{entry.pad.axes[0]=raw(value);return search([entry],time)}
    sample(10,0);sample(44,0)
    if(interruption==='gap')sample(295,0)
    if(interruption==='rollback')sample(40,0)
    const restart=interruption==='gap'?300:45
    for(const offset of [0,70,150,220])assert.equal(sample(restart+offset,1),undefined)
    assert.equal(hints.length,0,`${mode} ${initial} ${interruption}`)
    sample(600,0);sample(635,0)
    for(const time of [650,720,810,875])assert.equal(sample(time,1),undefined)
    assert.match(hints.at(-1),/A0/)
    assert.equal(sample(900,0),undefined)
    assert.equal(sample(935,0)?.candidate,entry)
  }
  console.log('24 initial pedal holds and invalid axis samples require 35 ms at rest before device selection')
  for(const mode of ['p','n','f','r'])for(const precision of [Number,Math.fround]){
    const matches=[]
    const raw=value=>precision(mode==='n'?-value:mode==='f'?2*value-1:mode==='r'?1-2*value:value)
    const state={field:'drs',buttons:[],axes:[raw(0)],deadline:12000,note:{},finish:code=>matches.push(code),axisRecovery:new Map([[0,{releaseMode:mode}]])}
    const sample=(time,value)=>identifyBinding(state,{axes:[raw(value)],buttons:[]},time)
    sample(0,0.1);sample(35,0.1);sample(45,1);sample(65,1)
    assert.deepEqual(matches,[],`${mode} ${precision.name} accepted 10% as released`)
    sample(80,0.099);sample(115,0.099);sample(125,1);sample(145,1)
    assert.deepEqual(matches,[mode+'0'],`${mode} ${precision.name} missed release`)
  }
  console.log('DRS axis discovery requires a true sub-10% release for single and double precision input')
  for(const field of ['pause','cam','drs','shiftUp','shiftDown','hand','throttle','brake','steer'])for(const rollback of [true,false]){
    const matches=[]
    const rest=field==='steer'?0:-1
    const state={field,buttons:[],axes:[rest],deadline:12000,note:{},finish:code=>matches.push(code)}
    const sample=(time,value)=>identifyBinding(state,{axes:[value],buttons:[]},time)
    sample(0,NaN);sample(10,rest);sample(40,rest)
    if(!rollback)sample(NaN,rest)
    const restart=rollback?30:41
    sample(restart,rest);sample(restart+34,rest)
    for(const offset of [40,80,120,160])sample(restart+offset,1)
    assert.deepEqual(matches,[],`${field} ${rollback} counted neutral time across a discontinuity`)
    sample(300,rest);sample(335,rest)
    for(const time of [350,390,430,470])if(!matches.length)sample(time,1)
    assert.deepEqual(matches,[field==='steer'?'a0':'f0'],`${field} ${rollback}`)
  }
  console.log('18 binding recovery timers require a fresh stable neutral interval after a clock interruption')

  const pinned=controller(2,'pinned'),pedals=controller(3,'pairing')
  pinned.id='Prototype HID';pedals.id='Split pedals'
  pads.splice(0,pads.length,pinned,pedals)
  const session=await import('./controls.js?pinned')
  const readPinned=()=>{now+=40;return session.poll(()=>{})}
  readPinned();readPinned()
  assert(session.pairPedals(pedals.index));assert(session.pairPedals(-1))
  assert.deepEqual(readPinned(),neutral)
  pinned.buttons[7].value=1;assert.equal(readPinned().throttle,1)
  pinned.connected=false;assert.deepEqual(readPinned(),neutral)
  const different=controller(4,'different')
  different.id=pinned.id;different.mapping='';different.axes.push(0);pads.push(different)
  readPinned();readPinned();different.buttons[7].value=1;different.axes[0]=1
  assert.deepEqual(readPinned(),neutral)
  pinned.connected=true;pinned.index=5;assert.deepEqual(readPinned(),neutral)
  pinned.buttons[7].value=0;readPinned();pinned.buttons[7].value=0.8
  assert.equal(readPinned().throttle,0.8)
  console.log('A pinned device rejects a different same-name layout on another port and reconnects after moving ports')

  pinned.hapticActuators=[{async pulse(strength,duration){logs.push(['backup',strength,duration]);return true}}]
  const impact={speed:0,wheels:[],impact:1}
  logs.length=0
  session.feedback(impact)
  assert.equal(logs[0][1],'dual-rumble')
  session.keys.clearForPause()
  assert.deepEqual(logs[1],['pinned','reset'])
  nodes.dialog.open=true
  nodes.dialog.open=false
  pinned.vibrationActuator.finish('not-supported');await tick()
  now+=16;session.feedback(impact)
  assert.equal(logs.length,2,'a pause between frames must discard the pending request and its fallback')
  impact.impact=0;now+=16;session.feedback(impact)
  impact.impact=1;now+=16;session.feedback(impact)
  assert.deepEqual(logs.slice(2),[logs[0]])
  pinned.vibrationActuator.finish('complete');await tick()
  console.log('Pausing between polls stops a pending impact and only a new collision restarts vibration')

  pinned.hapticActuators=[]
  for(const type of ['dual-rumble','trigger-rumble','pulse'])for(const reset of ['absent','refused','late']){
    const sent=[]
    let releaseStop
    const motor={effects:[type]}
    const request=command=>{
      sent.push(command)
      if(command.duration)return new Promise(resolve=>{motor.finish=resolve})
      return Promise.resolve(type==='pulse'?true:'complete')
    }
    if(type==='pulse')motor.pulse=(strength,duration)=>request({strength,duration})
    else motor.playEffect=(effect,settings)=>request({effect,...settings})
    if(reset==='refused')motor.reset=async()=>false
    if(reset==='late')motor.reset=()=>new Promise(resolve=>{releaseStop=resolve})
    pinned.vibrationActuator=motor
    readPinned();session.feedback({...impact})
    assert(sent[0].duration>0)
    const finishFirst=motor.finish
    session.keys.clearForPause();await tick()
    if(reset==='late'){
      readPinned();session.feedback({...impact})
      assert(sent[1].duration>0)
      releaseStop(false);await tick()
      motor.finish(type==='pulse'?true:'complete')
    }else{
      const stopped=type==='pulse'?{strength:0,duration:0}:{effect:type,duration:0,strongMagnitude:0,weakMagnitude:0,leftTrigger:0,rightTrigger:0,startDelay:0}
      assert.deepEqual(sent[1],stopped)
    }
    finishFirst(type==='pulse'?false:'not-supported');await tick()
    assert.equal(sent.length,2,`${type} ${reset} sent an obsolete motor command`)
  }
  console.log('Pausing stops all three motor APIs without reset support and delayed reset failures preserve new requests')
  for(const type of ['dual-rumble','trigger-rumble','pulse'])for(const age of [0,109,110,200])for(const mode of ['pause','swap','reset','disconnect']){
    const sent=[]
    const motor={effects:[type],async reset(){sent.push('stop')}}
    if(type==='pulse')motor.pulse=async(value,duration)=>{sent.push(duration);return true}
    else motor.playEffect=async(effect,settings)=>{sent.push(settings.duration);return 'complete'}
    pinned.vibrationActuator=motor
    const previousSim={...impact,resetSerial:1}
    readPinned();session.feedback(previousSim);await tick()
    now+=age
    if(mode==='pause')session.keys.clearForPause()
    if(mode==='swap')session.feedback({speed:0,wheels:[]})
    if(mode==='reset'){
      previousSim.resetSerial++;previousSim.impact=0
      session.feedback(previousSim)
    }
    if(mode==='disconnect'){
      pinned.connected=false;session.poll(()=>{})
      pinned.connected=true;readPinned();readPinned()
    }
    await tick()
    assert.deepEqual(sent,age<110?[110,'stop']:[110],`${type} ${mode} ${age} ms after a fast acknowledgement`)
  }
  console.log('48 pause, car swap, reset and disconnect cases interrupt acknowledged motor pulses only while active')
  for(const mode of ['pause','blur','disconnect','pedals'])for(const pending of [false,true])for(const lock of [false,true]){
    const sent=[]
    let refuse
    const duration=lock?85:45
    const wheel=lock?{front:false,hubSpeed:23,rimSpeed:0,handLocked:true}:{abs:true}
    const sim={started:true,clock:1,speed:23,brake:lock?0:0.8,handTravel:lock?1:0,wheels:[wheel]}
    const label=`${mode} ${pending?'pending':'acknowledged'} ${duration} ms`
    pinned.vibrationActuator={effects:['dual-rumble'],async reset(){sent.push('stop')},playEffect(type,settings){
      sent.push(settings.duration)
      if(pending&&sent.length===1)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    },async pulse(){sent.push('fallback');return true}}
    readPinned()
    if(mode==='pedals')assert(session.pairPedals(pedals.index))
    session.feedback(sim);await tick()
    assert.deepEqual(sent,[duration],label)
    if(mode==='pause')session.keys.clearForPause()
    if(mode==='blur'){
      events.dispatchEvent(new Event('blur'));events.dispatchEvent(new Event('focus'))
    }
    if(mode==='disconnect'||mode==='pedals'){
      const device=mode==='disconnect'?pinned:pedals
      device.connected=false;session.poll(()=>{})
      device.connected=true;session.poll(()=>{})
      if(mode==='pedals')assert(session.pairPedals(-1))
    }
    refuse?.('not-supported');await tick()
    readPinned();session.feedback(sim);await tick()
    assert.deepEqual(sent,[duration,'stop'],`${label} repeated the frozen physics step`)
    sim.clock+=1/120;now+=1000/120
    session.feedback(sim);await tick()
    assert.deepEqual(sent,[duration,'stop',duration],`${label} dropped the next physics step`)
    now+=100
  }
  console.log('16 handovers suppressed frozen ABS and handbrake pulses while preserving the next physics step')
  for(const mode of ['pause','blur','disconnect','hidden'])for(const side of [-1,1]){
    const sent=[]
    const strike={clock:1,pulse:0.81}
    const sim={started:true,clock:1,speed:25,wheels:[],damage:{mirrorStrikes:{[side]:strike}}}
    pinned.vibrationActuator={effects:['dual-rumble'],async reset(){sent.push('stop')},async playEffect(type,{duration}){sent.push(duration);return 'complete'}}
    readPinned();session.feedback(sim);await tick()
    assert.deepEqual(sent,[29])
    if(mode==='pause')session.keys.clearForPause()
    if(mode==='blur'){
      events.dispatchEvent(new Event('blur'));events.dispatchEvent(new Event('focus'))
    }
    if(mode==='disconnect'){
      pinned.connected=false;session.poll(()=>{})
      pinned.connected=true;readPinned()
    }
    if(mode==='hidden'){
      page.hidden=true;session.feedback(sim);page.hidden=false
    }
    readPinned();session.feedback(sim);await tick()
    assert.deepEqual(sent,[29,'stop'],`${mode} repeated ${side} mirror contact`)
    now+=150;sim.clock=strike.clock=1.15;session.feedback(sim);await tick()
    assert.deepEqual(sent,[29,'stop',29],`${mode} discarded a fresh ${side} mirror contact`)
  }
  console.log('Eight mirror handovers stopped the previous signal and preserved a fresh strike')
  nodes.hud={hidden:false}
  pads.splice(0,pads.length,controller(0,'main'),controller(1,'pedals'))
  const racing=await import('./controls.js?pedalHandover')
  const sample=(field,steps)=>{
    now+=2
    const input=racing.poll(()=>{},undefined,steps)
    const value=input[field]
    if(steps)racing.keys.consumeHandbrake(input)
    return value
  }
  sample('throttle',1)
  for(const [field,index] of [['throttle',7],['brake',6]])for(const paired of [false,true]){
    assert(racing.pairPedals(paired?1:-1))
    const pedal=pads[Number(paired)].buttons[index]
    assert.equal(sample(field,1),0)
    pedal.value=0.61
    assert.equal(sample(field,0),0.61)
    assert.equal(racing.keys.pedalSample?.value,0.61)
    assert(racing.pairPedals(paired?-1:1))
    assert(racing.pairPedals(paired?1:-1))
    pedal.value=0
    assert.equal(sample(field,1),0,`${field} stale after re-pairing`)
    pedal.value=0.76
    assert.equal(sample(field,1),0.76)
    racing.keys.clearForPause();racing.keys.resumeDriving()
    assert.equal(sample(field,0),0.76)
    pedal.value=0
    assert.equal(sample(field,1),0,`${field} held across pause was counted twice`)
    racing.keys.clearForPause();racing.keys.resumeDriving()
    pedal.value=0.58
    assert.equal(sample(field,0),0.58)
    pedal.value=0
    assert.equal(sample(field,1),0.58,`${field} new tap after resume was ignored`)
    assert.equal(sample(field,1),0)
  }
  console.log('Pending pedal taps do not cross pairing changes or repeat held inputs after resume')
  for(const [field,index] of [['throttle',7],['brake',6]])for(const paired of [false,true]){
    for(const [rest,full] of [[0,1],[0.92,0.08]])for(const expo of [1,2]){
      const label=`${field} ${paired?'paired':'main'} ${rest} to ${full} exponent ${expo}`
      const source=Number(paired),dead=0.1
      const profile={[field]:'b'+index,[field+'Range']:{rest,full},[field+'Dead']:dead,[field+'Expo']:expo}
      const raw=position=>rest+(full-rest)*(dead+(1-dead)*position)
      const create=()=>{
        const device=controller(source,'trigger')
        device.id='Calibrated trigger'
        device.buttons[index].value=rest
        return device
      }
      pads.length=0
      if(paired)pads.push(controller(0,'wheel'))
      pads[source]=create()
      localStorage.getItem=key=>key==='apex5.pad.Calibrated trigger'?JSON.stringify(profile):null
      Object.defineProperty(globalThis,'window',{value:new EventTarget(),configurable:true})
      Object.defineProperty(globalThis,'document',{value:Object.assign(new EventTarget(),{hidden:false,getElementById:page.getElementById}),configurable:true})
      const session=await import(`./controls.js?reconnect=${encodeURIComponent(label)}`)
      const actions=[]
      const read=(value,steps=1)=>{
        now+=2
        if(pads[source])pads[source].buttons[index].value=value
        const input=session.poll(action=>actions.push(action),undefined,steps)
        const result=input[field]
        if(steps)session.keys.consumeHandbrake(input)
        return result
      }
      read(rest)
      if(paired)assert(session.pairPedals(source),label)
      read(rest)
      assert.equal(read(full,0),1,label)
      assert.equal(session.keys.pedalSample?.value,1,label)
      pads[source].connected=false
      disconnect(pads[source]);pads[source]=null
      assert.equal(read(),0,label)
      assert.equal(session.keys.pedalSample,null,label)
      assert.deepEqual(actions,['lost'],label)
      pads[source]=create()
      assert.equal(read(full),0,label)
      if(paired)assert(session.pairPedals(source),label)
      else{
        now+=29
        assert.equal(read(rest),0,label)
        assert.equal(read(full),0,`${label} accepted an early neutral sample`)
      }
      assert.equal(read(raw(0.03)),0,label)
      assert.equal(read(full),0,`${label} unlocked at exactly 3%`)
      assert.equal(read(raw(0.029999)),0,label)
      assert.equal(read(full),1,label)
      assert.equal(read(raw(0)),0,`${label} dead zone`)
      read(raw(0.03**(1/expo)),0)
      assert.equal(read(rest),0.03,`${label} tap at exactly 3%`)
      assert.equal(read(rest),0,label)
      read(raw(0.029999**(1/expo)),0)
      assert.equal(read(rest),0,`${label} tap below 3%`)
      read(NaN)
      assert.equal(read(Math.fround(raw(0.03))),0,label)
      assert.equal(read(full),0,`${label} single-precision release guard`)
      read(Math.fround(raw(0.029999)))
      assert.equal(read(full),1,label)
      read(rest)
      read(Math.fround(raw(0.03**(1/expo))),0)
      assert.equal(read(rest),0.03,`${label} single-precision short tap`)
      assert.equal(read(rest),0,label)
    }
  }
  console.log('16 primary and split trigger reconnects discard taps, enforce strict 3% release and preserve calibrated thresholds')
  for(const mode of ['p','n','f','r'])for(const field of ['throttle','brake','hand'])for(const reverse of [false,true]){
    const range=reverse?{rest:0.92,full:0.08}:{rest:0.08,full:0.92}
    const expo=field==='hand'?1:2.5
    const profile={[field]:mode+'0',[field+'Dead']:0.1,[field+'Range']:range,[field+'Expo']:expo,analogHand:true}
    for(const linear of [false,true]){
      const read=value=>{
        const fraction=0.1+0.9*value**(1/(linear?1:expo))
        const position=range.rest+(range.full-range.rest)*fraction
        const raw=mode==='p'?position:mode==='n'?-position:mode==='f'?2*position-1:1-2*position
        return racing.calibratedInput(profile,field,Math.fround(raw),linear)
      }
      const label=`${mode} ${field} reverse ${reverse} linear ${linear}`
      assert.equal(read(0.03),0.03,label)
      assert(read(0.029999)<0.03,label)
      assert(read(0.030001)>0.03,label)
    }
  }
  console.log('48 single-precision pedal axis boundaries preserve calibrated half, full and inverted travel')
  for(const mode of ['b','p','n','f','r']){
    const main=controller(0,'switches')
    main.axes.push(0)
    pads.splice(0,pads.length,main)
    freshPage()
    const code=mode==='b'?'b14':mode+'1'
    const profile={hand:code,drs:code,cam:code,turnLeft:mode==='b'?code:'-'}
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify(profile):null
    const session=await import(`./controls.js?switchThreshold=${mode}`)
    const events=[]
    const sample=value=>{
      now+=10
      const position=Math.fround(mode==='n'?-value:mode==='f'?2*value-1:mode==='r'?1-2*value:value)
      if(mode==='b')main.buttons[14].value=position
      else main.axes[1]=position
      const input=session.poll(field=>events.push(field),undefined,1)
      const result=[input.hand,input.drs,input.steer]
      session.keys.consumeHandbrake(input)
      return result
    }
    const released=[false,false,0],active=[true,true,mode==='b'?-1:0]
    assert.deepEqual(sample(0.1),released,mode)
    assert.deepEqual(sample(0.9),released,mode)
    sample(0.099)
    assert.deepEqual(sample(0.5),released,mode)
    assert.deepEqual(sample(0.6),active,mode)
    assert.deepEqual(events,[],mode)
    assert.deepEqual(sample(0.601),active,mode)
    assert.deepEqual(sample(0.401),active,mode)
    assert.deepEqual(sample(0.4),released,mode)
    sample(0.35);sample(0.601)
    assert.deepEqual(events,['cam','cam'],mode)
  }
  console.log('Five single-precision switch mappings preserve recovery, hold and shortcut thresholds')
  for(const mode of ['hotplug','focus','replacement','layout'])for(const gap of [0,250,251]){
    const label=`${mode} ${gap} ms`
    let device=controller(0,'active')
    const surface=new EventTarget()
    Object.defineProperty(globalThis,'window',{value:surface,configurable:true})
    Object.defineProperty(globalThis,'document',{value:Object.assign(new EventTarget(),{hidden:false,getElementById:page.getElementById}),configurable:true})
    localStorage.getItem=()=>null
    const session=await import(`./controls.js?takeover=${mode}-${gap}`)
    const actions=[]
    const read=(elapsed,held)=>{
      now+=elapsed
      for(const index of [0,7,9])Object.assign(device.buttons[index],{value:Number(held),pressed:held})
      const input=session.poll(action=>actions.push(action),undefined,1)
      const result=[input.throttle,input.hand]
      session.keys.consumeHandbrake(input)
      return result
    }
    pads.splice(0,pads.length,device)
    if(mode==='hotplug')pads.length=0
    read(1,false)
    if(mode==='hotplug')pads.push(device)
    if(mode==='replacement'){
      device.connected=false
      device=pads[0]=controller(0,'replacement')
    }
    if(mode==='layout')device.axes.push(0)
    if(mode==='focus'){
      surface.dispatchEvent(new Event('blur'));surface.dispatchEvent(new Event('focus'))
    }
    assert.deepEqual(read(1,false),[0,false],label)
    actions.length=0
    if(gap)assert.deepEqual(read(gap,false),[0,false],label)
    if(gap!==250){
      assert.deepEqual(read(34,true),[0,false],label)
      assert.deepEqual(read(1,true),[0,false],label)
      assert.deepEqual(actions,[],label)
      assert.deepEqual(read(1,false),[0,false],label)
    }
    assert.deepEqual(read(1,true),[1,true],label)
    assert.deepEqual(actions,['pause'],label)
  }
  console.log('12 hotplug, focus, same-port replacement and layout changes enforce 35 ms settlement across 250/251 ms sample gaps')
  {
    freshPage()
    const storage=localStorage.getItem
    const original=controller(0,'original layout')
    const updated=controller(0,'updated layout')
    updated.axes.push(0)
    pads.splice(0,pads.length,original)
    const originalLayout={axes:1,buttons:17,mapping:'standard'}
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify({steer:'i0',layout:originalLayout}):null
    try{
      const session=await import('./controls.js?reconnectedLayoutNotice')
      const frame=(elapsed=16)=>{now+=elapsed;return session.poll(()=>{})}
      const instructions=()=>session.padInstructions(true)
      frame();frame(35)
      assert.doesNotMatch(instructions(),/输入布局已从/)
      original.axes[0]=1;assert.equal(frame().steer,-1)
      original.connected=false;pads[0]=null;frame()
      pads[0]=updated;frame();frame(35)
      assert.match(instructions(),/输入布局已从 1 轴、17 键、标准映射 改为 2 轴、17 键、标准映射/)
      updated.axes[0]=1;assert.equal(frame().steer,1)
      updated.connected=false;pads[0]=null;frame()
      updated.connected=true;updated.axes[0]=0;pads[0]=updated;frame()
      assert.doesNotMatch(instructions(),/输入布局已从/)
      updated.connected=false;pads[0]=null;frame()
      original.connected=true;original.axes[0]=0;pads[0]=original;frame();frame(35)
      assert.match(instructions(),/输入布局已从 2 轴、17 键、标准映射 改为 1 轴、17 键、标准映射/)
      original.axes[0]=1;assert.equal(frame().steer,-1)
    }finally{localStorage.getItem=storage}
  }
  for(const split of [false,true])for(const mode of ['disconnect','replacement','flag','layout','stale','moved','missing'])for(const response of ['early','complete','not-supported']){
    const label=`${split?'split':'primary'} ${mode} ${response}`
    const primary=controller(0,'primary'),pedals=controller(1,'pedals')
    pads.splice(0,pads.length,primary,pedals)
    const target=split?pedals:primary
    const surface=new EventTarget()
    Object.defineProperty(globalThis,'window',{value:surface,configurable:true})
    Object.defineProperty(globalThis,'document',{value:Object.assign(new EventTarget(),{hidden:false,getElementById:page.getElementById}),configurable:true})
    const session=await import(`./controls.js?motorDisconnect=${split}-${mode}-${response}`)
    const actions=[],sent=[]
    let finish
    primary.vibrationActuator={effects:['dual-rumble'],playEffect(type,{duration}){
      sent.push(duration)
      if(response!=='early')return new Promise(resolve=>{finish=resolve})
      return Promise.resolve('complete')
    },async reset(){sent.push('stop')},async pulse(){sent.push('fallback');return true}}
    const read=()=>session.poll(action=>actions.push(action),undefined,1)
    read()
    if(split)assert(session.pairPedals(1))
    read()
    target.buttons[6].value=0.8
    assert.equal(read().brake,0.8,label)
    session.feedback({started:true,clock:1,speed:23,brake:0.8,wheels:[{front:true,abs:true,hubSpeed:23}]})
    await tick()
    assert.deepEqual(sent,[45],label)
    now+=10
    if(mode==='replacement'){
      pads[target.index]=controller(target.index,'replacement')
      surface.dispatchEvent(Object.assign(new Event('gamepadconnected'),{gamepad:pads[target.index]}))
    }else if(['stale','moved','missing'].includes(mode)){
      const replacement=controller(target.index,'new snapshot')
      if(mode==='stale')replacement.id='unrelated device'
      if(mode==='moved')replacement.index=3
      pads[target.index]=mode==='missing'?null:replacement
      assert(!session.pairPedals(1),label)
    }else if(mode==='layout')target.axes.push(0)
    else{
      target.connected=false
      if(mode==='disconnect')disconnect(target)
    }
    const event=mode==='replacement'||mode==='disconnect'
    if(event)assert.deepEqual(sent,[45,'stop'],label)
    finish?.(response);await tick()
    if(finish){
      assert.deepEqual(sent,[45,'stop'],label)
      target.connected=true;target.axes.length=1
    }
    assert.equal(read().brake,0,label)
    assert.deepEqual(actions,['lost'],label)
    assert.deepEqual(sent,[45,'stop'],label)
  }
  console.log('42 primary and split-pedal interruptions stop active motors on device events and suppress retries before the next poll')
  for(const split of [false,true])for(const change of ['active','backup','order'])for(const result of ['complete','not-supported']){
    const label=`${split} ${change} ${result}`
    const primary=controller(0,'primary'),pedals=controller(1,'pedals')
    pads.splice(0,pads.length,primary,pedals)
    freshPage()
    const session=await import(`./controls.js?motorMove=${split}-${change}-${result}`)
    const actions=[],sent=[]
    let finish
    const active={effects:['dual-rumble'],playEffect(){sent.push('active');return new Promise(resolve=>{finish=resolve})},async reset(){sent.push('stop')}}
    const backup={async pulse(){sent.push('backup');return true}}
    const incoming={async pulse(){sent.push('incoming');return true}}
    primary.vibrationActuator=active;primary.hapticActuators=[backup]
    const read=()=>session.poll(action=>actions.push(action),undefined,1)
    read()
    if(split)assert(session.pairPedals(1))
    read()
    const source=split?pedals:primary
    source.buttons[6].value=0.8
    assert.equal(read().brake,0.8,label)
    const sim={started:true,clock:1,speed:23,brake:0.8,wheels:[{front:true,abs:true,hubSpeed:23}]}
    session.feedback(sim)
    pads[0]={...primary,vibrationActuator:change==='active'?incoming:change==='order'?backup:active,
      hapticActuators:change==='active'?[backup]:change==='order'?[active]:[incoming]}
    now+=8;finish(result);await tick()
    const expected=change==='active'?['active','stop']:change==='order'&&result==='not-supported'?['active','backup']:['active']
    assert.deepEqual(sent,expected,label)
    assert.equal(read().brake,0.8,label)
    assert.deepEqual(actions,[],label)
    if(change==='active'){
      sim.clock+=0.02;now+=20;read();session.feedback(sim);await tick()
      assert.deepEqual(sent,[...expected,'incoming'],label)
    }
  }
  console.log('12 motor-only changes preserve pedal control and skip detached actuator routes during retries')
  for(const type of ['pulse','dual-rumble','trigger-rumble'])for(const acknowledged of [false,true]){
    const primary=controller(0,'primary')
    pads.splice(0,pads.length,primary)
    freshPage()
    const session=await import(`./controls.js?motorPort=${type}-${acknowledged}`)
    const sent=[]
    let finish
    const command=()=>{
      sent.push(type)
      return acknowledged?Promise.resolve(type==='pulse'?true:'complete'):new Promise(resolve=>{finish=resolve})
    }
    primary.vibrationActuator={effects:[type],[type==='pulse'?'pulse':'playEffect']:command,async reset(){sent.push('stop')}}
    const read=()=>session.poll(()=>{},undefined,1)
    read();primary.buttons[6].value=0.82;read()
    const sim={started:true,clock:1,speed:23,brake:0.82,wheels:[{front:true,abs:true,hubSpeed:23}]}
    session.feedback(sim);await tick()
    now+=10;primary.vibrationActuator={async pulse(){sent.push('new');return true}}
    assert.equal(read().brake,0.82)
    assert.deepEqual(sent,[type,'stop'])
    now+=10;sim.clock+=0.02;read();session.feedback(sim);await tick()
    finish?.('not-supported');await tick()
    assert.deepEqual(sent,[type,'stop','new'])
  }
  console.log('Six hot-swapped motor routes resume without waiting for stale acknowledgements')
  for(const split of [false,true])for(const mode of ['missing','moved','layout']){
    const label=`timeout ${split} ${mode}`
    const main=controller(0,'wheel'),pedals=controller(1,'pedals')
    pads.splice(0,pads.length,main,pedals)
    freshPage()
    const session=await import(`./controls.js?timeoutPort=${split}-${mode}`)
    const actions=[],sent=[]
    const read=()=>session.poll(action=>actions.push(action),undefined,1)
    read()
    if(split)assert(session.pairPedals(1))
    read()
    const target=split?pedals:main
    target.buttons[6].value=0.8
    assert.equal(read().brake,0.8,label)
    let finish,timeout
    main.vibrationActuator={effects:['dual-rumble'],playEffect(type,{duration}){
      sent.push(duration)
      return new Promise(resolve=>{finish=resolve})
    },async reset(){sent.push('stop')},async pulse(){sent.push('fallback');return true}}
    const originalTimer=globalThis.setTimeout
    try{
      globalThis.setTimeout=(callback,delay)=>{
        assert.equal(delay,900,label)
        timeout=callback
      }
      session.feedback({started:true,clock:1,speed:23,brake:0.8,wheels:[{front:true,abs:true,hubSpeed:23}]})
    }finally{globalThis.setTimeout=originalTimer}
    const replacement=controller(mode==='moved'?3:target.index,'replacement')
    if(mode==='layout')replacement.axes.push(0)
    pads[target.index]=mode==='missing'?null:replacement
    now+=900;timeout();await tick()
    pads[target.index]=target
    finish('not-supported');await tick()
    assert.deepEqual(sent,[45,'stop'],label)
    assert.equal(read().brake,0,label)
    assert.deepEqual(actions,['lost'],label)
  }
  console.log('Six timeouts detect silent device changes even when the previous port returns before the next poll')
  for(const change of ['swap','pedals','order','pair','unpair'])for(const response of ['early','complete','not-supported']){
    const label=`${change} ${response}`
    const main=controller(0,'wheel'),split=controller(1,'pedals'),other=controller(2,'other')
    pads.splice(0,pads.length,main,split,other)
    freshPage()
    const session=await import(`./controls.js?portMove=${change}-${response}`)
    const actions=[],sent=[]
    let finish
    main.vibrationActuator={effects:['dual-rumble'],playEffect(type,{duration}){
      sent.push(duration)
      return response==='early'?Promise.resolve('complete'):new Promise(resolve=>{finish=resolve})
    },async reset(){sent.push('stop')},async pulse(){sent.push('fallback');return true}}
    const read=(elapsed=3)=>{
      now+=elapsed
      const input=session.poll(action=>actions.push(action),undefined,1)
      session.keys.consumeHandbrake(input)
      return input
    }
    read()
    if(change!=='pair')assert(session.pairPedals(1))
    read(40)
    split.buttons[6].value=main.buttons[6].value=other.buttons[6].value=0.8
    assert.equal(read().brake,0.8,label)
    session.feedback({started:true,clock:1,speed:23,brake:0.8,wheels:[{front:true,abs:true,hubSpeed:23}]})
    await tick()
    assert.deepEqual(sent,[45],label)
    if(change==='pair'||change==='unpair')assert(session.pairPedals(change==='pair'?1:-1))
    else if(change==='order')pads.reverse()
    else{
      const swapped=change==='swap'?main:other
      split.index=swapped.index
      swapped.index=1
      pads.sort((first,second)=>first.index-second.index)
      assert(!session.pairPedals(1),label)
    }
    finish?.(response);await tick()
    if(response!=='early'&&change!=='order')assert.deepEqual(sent,[45,'stop'],label)
    if(change==='order'){
      assert.equal(read().brake,0.8,label)
      assert.deepEqual(sent,response==='not-supported'?[45,'fallback']:[45],label)
      assert.deepEqual(actions,[],label)
      continue
    }
    assert.equal(read().brake,0,label)
    assert.deepEqual(sent,[45,'stop'],label)
    const moved=change==='swap'||change==='pedals'
    assert.deepEqual(actions,moved?['lost']:[],label)
    main.buttons[6].value=split.buttons[6].value=0
    read(40)
    split.buttons[6].value=0.61
    assert.equal(read().brake,change==='pair'?0.61:0,label)
    if(moved){
      assert(session.pairPedals(split.index),label)
      assert.equal(read().brake,0,label)
      split.buttons[6].value=0;read()
      split.buttons[6].value=0.72
      assert.equal(read().brake,0.72,label)
    }
  }
  console.log('15 same-name device swaps, enumeration changes and pedal routing changes preserve only current motor requests')
  for(const split of [false,true])for(const response of ['early','complete','not-supported'])for(const braking of [false,true]){
    const label=`repeat pairing ${split} ${response} ${braking}`
    const primary=controller(0,'main'),pedals=controller(1,'pedals')
    pads.splice(0,pads.length,primary,pedals)
    freshPage()
    const session=await import(`./controls.js?repeatPair=${split}-${response}-${braking}`)
    const sent=[]
    let finish
    primary.vibrationActuator={effects:['dual-rumble'],playEffect(type,{duration}){
      sent.push(duration)
      return response==='early'?Promise.resolve('complete'):new Promise(resolve=>{finish=resolve})
    },async reset(){sent.push('stop')},async pulse(){sent.push('fallback');return true}}
    const read=()=>session.poll(()=>{},undefined,1)
    const field=braking?'brake':'throttle',index=split?1:-1
    const pedal=(split?pedals:primary).buttons[braking?6:7]
    read();assert(session.pairPedals(index));read()
    pedal.value=0.8
    assert.equal(read()[field],0.8,label)
    session.feedback({started:true,clock:1,speed:23,[field]:0.8,wheels:[{front:true,abs:braking,tc:!braking,hubSpeed:23}]})
    await tick()
    assert.equal(sent.length,1,label)
    now+=4;assert(session.pairPedals(index));finish?.(response);await tick()
    assert.deepEqual(sent,[sent[0],'stop'],label)
    assert.equal(read()[field],0,label)
    pedal.value=0;read();pedal.value=0.64
    assert.equal(read()[field],0.64,label)
  }
  console.log('12 repeated pedal selections stop acknowledged and pending ABS or traction pulses and rearm on release')
  for(const paired of [false,true])for(const source of ['empty','error','wrongId','order'])for(const sign of [-1,1]){
    const label=`${paired} ${source} ${sign}`
    const main=controller(0,'wheel'),split=controller(1,'pedals')
    pads.splice(0,pads.length,main,split)
    freshPage()
    const session=await import(`./controls.js?pauseSnapshot=${paired}-${source}-${sign}`)
    const pedal=(paired?split:main).buttons[sign<0?6:7]
    const field=sign<0?'brake':'throttle'
    const read=elapsed=>{
      now+=elapsed
      const input=session.poll(()=>{},undefined,1)
      session.keys.consumeHandbrake(input)
      return [input.steer,input[field]]
    }
    read(1)
    if(paired)assert(session.pairPedals(1))
    read(40)
    main.axes[0]=sign;pedal.value=0.65
    assert.deepEqual(read(2),[sign,0.65],label)
    session.keys.clearForPause()
    navigator.getGamepads=()=>{
      if(source==='error')throw new Error('snapshot unavailable')
      if(source==='empty')return []
      if(source==='wrongId')return [{...main,id:'another wheel'},split]
      return [split,main]
    }
    try{session.keys.resumeDriving()}finally{navigator.getGamepads=()=>pads}
    const expected=source==='order'?[sign,0.65]:[0,0]
    assert.deepEqual(read(1),expected,label)
    assert.deepEqual(read(40),expected,label)
    main.axes[0]=0;pedal.value=0
    read(1);read(35)
    main.axes[0]=sign;pedal.value=0.78
    assert.deepEqual(read(1),[sign,0.78],label)
  }
  console.log('16 resume snapshots preserve valid pressure, guard missing controls and require a fresh centred steering sample')
  const savedProfiles=localStorage.getItem
  for(const paired of [false,true])for(const centre of [-0.2,0,0.2])for(const direction of [-1,1]){
    const main=controller(0,'wheel'),split=controller(1,'shared pedals')
    const unit=paired?split:main
    unit.id='Shared HID'
    unit.axes.push(centre)
    pads.splice(0,pads.length,main,split)
    freshPage()
    const session=await import(`./controls.js?sharedPause=${paired}-${centre}-${direction}`)
    const profile=session.combinedPedals(1,centre,direction,-direction)
    localStorage.getItem=key=>key==='apex5.pad.Shared HID'?JSON.stringify({...profile,throttleExpo:2,brakeExpo:2}):null
    const read=value=>{
      unit.axes[1]=value
      now+=4
      const input=session.poll(()=>{},undefined,1)
      session.keys.consumeHandbrake(input)
      return [input.throttle,input.brake]
    }
    read(centre)
    if(paired)assert(session.pairPedals(1))
    read(centre)
    for(const start of [-1,1])for(const mode of ['reverse','invalid','held','neutral']){
      const label=`${paired} ${centre} ${direction} ${start} ${mode}`
      const active=start===direction?[1,0]:[0,1]
      const opposite=active.slice().reverse()
      assert.deepEqual(read(start),active,label)
      session.keys.clearForPause()
      unit.axes[1]=mode==='invalid'?NaN:mode==='held'?start:mode==='reverse'?-start:centre
      session.keys.resumeDriving()
      if(mode==='held')assert.deepEqual(read(start),active,label)
      else if(mode==='neutral')assert.deepEqual(read(-start),opposite,label)
      else{
        assert.deepEqual(read(-start),[0,0],label)
        assert.deepEqual(read(start),[0,0],label)
        assert.deepEqual(read(centre+(start-centre)*0.03),[0,0],label)
        assert.deepEqual(read(-start),[0,0],label)
      }
      assert.deepEqual(read(centre),[0,0],label)
      assert.deepEqual(read(-start),opposite,label)
      read(centre)
    }
  }
  localStorage.getItem=savedProfiles
  console.log('96 shared-axis resume cases preserve calibrated rest, direction and pre-curve 3% release thresholds')
  for(const mode of ['disconnect','replacement'])for(const response of ['complete','not-supported'])for(const paired of [false,true]){
    const label=`spare ${mode} ${response} paired ${paired}`
    const primary=controller(0,'primary'),unused=controller(1,'spare')
    pads.splice(0,pads.length,primary,unused,controller(2,'pedals'))
    const surface=new EventTarget()
    Object.defineProperty(globalThis,'window',{value:surface,configurable:true})
    Object.defineProperty(globalThis,'document',{value:Object.assign(new EventTarget(),{hidden:false,getElementById:page.getElementById}),configurable:true})
    const session=await import(`./controls.js?spare=${mode}-${response}-${paired}`)
    const actions=[],sent=[]
    let finish
    primary.vibrationActuator={effects:['dual-rumble'],playEffect(type,{duration}){
      sent.push(duration)
      return new Promise(resolve=>{finish=resolve})
    },async reset(){sent.push('stop')},async pulse(level,duration){sent.push(-duration);return true}}
    const read=()=>session.poll(action=>actions.push(action),undefined,1)
    read()
    if(paired)assert(session.pairPedals(2))
    read()
    const driver=paired?pads[2]:primary
    driver.buttons[6].value=0.8
    assert.equal(read().brake,0.8,label)
    session.feedback({started:true,clock:1,speed:23,brake:0.8,wheels:[{front:true,abs:true,hubSpeed:23}]})
    now+=10
    if(mode==='replacement'){
      pads[1]=controller(1,'new spare')
      surface.dispatchEvent(Object.assign(new Event('gamepadconnected'),{gamepad:pads[1]}))
    }else{
      unused.connected=false
      disconnect(unused)
    }
    finish(response);await tick()
    assert.equal(read().brake,0.8,label)
    assert.deepEqual(actions,[],label)
    session.keys.clearForPause();await tick()
    assert.deepEqual(sent,response==='complete'?[45,'stop']:[45,-45,'stop'],label)
  }
  console.log('Eight inactive-port changes preserve live braking, backup feedback and immediate pause stops')
  for(const split of [false,true]){
    pads.splice(0,pads.length,controller(0,'primary'),controller(1,'pedals'))
    const session=await import(`./controls.js?pedalPhases=${split}`)
    session.poll(()=>{})
    if(split)assert(session.pairPedals(1))
    for(const [field,index] of [['throttle',7],['brake',6]])for(const rate of [144,165,180,200,240,300,360,480]){
      const pedal=pads[Number(split)].buttons[index]
      for(let phase=0;phase<10;phase++)for(const hold of [1,2,3,4,9,15]){
        const label=`${field} split ${split} ${rate} Hz phase ${phase} hold ${hold}`
        let lag=phase/1200,heldSteps=0,applied=0
        for(let frame=0;frame<=15+hold;frame++){
          now+=1000/rate;lag+=1/rate
          const steps=Math.floor((lag+1e-10)*120),active=frame>=5&&frame<5+hold
          if(active)heldSteps+=steps
          pedal.value=active?0.76:0
          const input=session.poll(()=>{},undefined,steps)
          if(!steps)continue
          const delivered=input[field]
          assert.equal(delivered,active||frame>=5+hold&&!heldSteps&&!applied?0.76:0,label)
          if(delivered)applied++
          session.keys.consumeHandbrake(input);lag-=1/120
        }
        assert.equal(applied,Math.max(1,heldSteps),label)
      }
    }
  }
  console.log('1920 primary and split pedal taps and held pressures match 120 Hz physics at 144–480 Hz')
  for(const continuation of ['release','throttle']){
    pads.splice(0,pads.length,controller(0,'primary'),controller(1,'split pedals'))
    const session=await import(`./controls.js?pedalChord=${continuation}`)
    session.poll(()=>{})
    assert(session.pairPedals(1))
    const sample=(steps,throttle,brake,hand)=>{
      pads[1].buttons[7].value=throttle;pads[1].buttons[6].value=brake;pads[0].buttons[0].value=hand
      const input=session.poll(()=>{},undefined,steps)
      const result={throttle:input.throttle,brake:input.brake,hand:input.hand}
      if(steps)session.keys.consumeHandbrake(input)
      return result
    }
    sample(0,0,0,0)
    const chord=sample(0,0.74,0.88,1)
    assert.deepEqual([chord.throttle,chord.brake,chord.hand],[0.74,0.88,true],continuation)
    if(continuation==='release')assert.deepEqual(sample(1,0,0,0),{throttle:0,brake:0.88,hand:true})
    else{
      sample(0,0.74,0,1)
      assert.deepEqual(sample(1,0,0,0),{throttle:0,brake:0,hand:true})
    }
  }
  console.log('Split-pedal brake wins simultaneous short taps; independent handbrake survives without replaying throttle')
  for(const split of [false,true]){
    pads.splice(0,pads.length,controller(0,'primary'),controller(1,'split pedals'))
    const session=await import(`./controls.js?pedalDrift=${split}`)
    session.poll(()=>{})
    if(split)assert(session.pairPedals(1))
    const sample=(throttle,brake,steps=0)=>{
      const buttons=pads[Number(split)].buttons
      buttons[7].value=throttle;buttons[6].value=brake
      now+=2
      const input=session.poll(()=>{},undefined,steps)
      const result=[]
      for(let step=0;step<steps;step++){
        result.push([input.throttle,input.brake])
        session.keys.consumeHandbrake(input)
      }
      return result
    }
    sample(0,0,1)
    for(const drift of [0.001,0.015,0.029999]){
      const label=`split ${split} drift ${drift}`
      const rest=[drift,drift]
      sample(0.55,0.64)
      assert.deepEqual(sample(drift,drift,2),[[drift,0.64],rest],label)
      sample(0.74,drift)
      assert.deepEqual(sample(drift,drift,2),[[0.74,drift],rest],label)
      sample(drift,0.58)
      assert.deepEqual(sample(drift,drift,2),[[drift,0.58],rest],label)
      sample(0.61,drift);sample(drift,0.03)
      assert.deepEqual(sample(drift,drift,2),[[drift,0.03],rest],label)
    }
    for(const [code,pointer] of [['KeyW'],['ArrowUp'],['TouchKeyW',1]])for(const pressure of [0.029,0.03,0.031]){
      const label=`split ${split} ${code} brake ${pressure}`
      sample(0,0,1)
      session.keys.add(code,pointer)
      now+=4
      session.keys.delete(code,false,pointer)
      const live=[0,pressure]
      assert.deepEqual(sample(0,pressure,2),[pressure<0.03?[1,0]:live,live],label)
    }
    for(const pressure of [0.029,0.03,0.031]){
      sample(0,0,1)
      session.keys.add('KeyS')
      now+=18
      session.keys.delete('KeyS')
      assert.deepEqual(sample(pressure,0,2),[[0,1],pressure<0.03?[0,1]:[pressure,0]],`split ${split} throttle ${pressure}`)
    }
  }
  console.log('24 pedal transitions retain short taps through sub-3% drift and preserve live residual positions')
  console.log('24 keyboard and touch pedal handovers reserve steps only for active opposing pedals')
  for(const field of ['throttle','brake'])for(const direction of [1,-1]){
    const main=controller(0,'shared axis')
    main.axes.push(0)
    pads.splice(0,pads.length,main)
    const profile={[field]:direction===1?'p1':'n1',hand:direction===1?'n1':'p1',analogHand:true}
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify(profile):null
    freshPage()
    const session=await import(`./controls.js?sharedDrift=${field}-${direction}`)
    const sample=(value,steps=0)=>{
      now+=2
      main.axes[1]=value*direction
      const input=session.poll(()=>{},undefined,steps)
      const result=[]
      for(let step=0;step<steps;step++){
        result.push([input[field],input.handTravel])
        session.keys.consumeHandbrake(input)
      }
      return result
    }
    sample(0,1)
    for(const sign of [-1,1])for(const rebound of [0.029,0.03,0.031]){
      sample(sign*0.71);sample(-sign*rebound)
      const expected=sign*(rebound<0.03?0.71:-rebound)
      const result=expected>0?[expected,0]:[0,-expected]
      assert.deepEqual(sample(0,2),[result,[0,0]],`${field} ${direction} ${sign} ${rebound}`)
    }
  }
  localStorage.getItem=savedProfiles
  console.log('24 shared handbrake and pedal reversals distinguish mechanical rebound from a deliberate opposite tap')
  pads.splice(0,pads.length,controller(0,'primary'),controller(1,'pedals'))
  const reconnecting=await import('./controls.js?splitAllInputsReconnect')
  reconnecting.poll(()=>{})
  assert(reconnecting.pairPedals(1))
  const pairedInput=(throttle,brake,hand)=>{
    Object.assign(pads[0].buttons[0],{value:hand,pressed:hand>=0.5})
    if(pads[1]){
      Object.assign(pads[1].buttons[7],{value:throttle,pressed:throttle>=0.5})
      Object.assign(pads[1].buttons[6],{value:brake,pressed:brake>=0.5})
    }
    const input=reconnecting.poll(()=>{},undefined,1)
    const received={throttle:input.throttle,brake:input.brake,hand:input.hand}
    reconnecting.keys.consumeHandbrake(input)
    return received
  }
  pairedInput(0,0,0)
  assert.deepEqual(pairedInput(0.7,0.8,1),{throttle:0.7,brake:0.8,hand:true})
  pads[1].connected=false;disconnect(pads[1]);pads[1]=null
  assert.deepEqual(pairedInput(0,0,1),{throttle:0,brake:0,hand:false})
  pads[1]=controller(1,'replacement pedals');hold(pads[1],true)
  assert.deepEqual(reconnecting.poll(()=>{},undefined,1),neutral)
  assert(reconnecting.pairPedals(1))
  assert.deepEqual(pairedInput(1,1,1),{throttle:0,brake:0,hand:false})
  assert.deepEqual(pairedInput(0,0,0),{throttle:0,brake:0,hand:false})
  assert.deepEqual(pairedInput(1,1,1),{throttle:1,brake:1,hand:true})
  console.log('Split-pedal reconnect blocks held throttle, brake and handbrake until each returns to neutral')
  const wheel=controller(0,'wheel')
  pads.splice(0,pads.length,wheel)
  localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify({wheelSteer:true,wheelTravel:900,dead:0,expo:1}):null
  const wheelSession=await import('./controls.js?shortWheelStop')
  const car={type:'F',id:1}
  const sent=[]
  wheel.vibrationActuator={effects:['dual-rumble'],async playEffect(type,{duration}){sent.push(duration);return 'complete'}}
  for(const sign of [-1,1])for(const rate of [144,240,360])for(const returnTo of [0,0.93,0.94,0.95]){
    const held=returnTo>0
    const sim={speed:20,wheels:[],started:true,clock:0}
    const render=async (position,elapsed,steps)=>{
      now+=elapsed;wheel.axes[0]=position
      const input=wheelSession.poll(()=>{},car,steps)
      const target=input.steer
      if(steps){sim.clock+=steps/120;wheelSession.keys.consumeHandbrake(input)}
      wheelSession.feedback(sim);await tick()
      return target
    }
    sent.length=0
    await render(0,160,1)
    await render(0,40,5)
    assert.equal(await render(sign,1000/rate,0),sign)
    assert.equal(await render(held?sign:0,1000/120,1),sign)
    assert.deepEqual(sent,held?[41]:[],`${rate} Hz wheel stop ${sign} held ${held}`)
    if(held){
      await render(sign,150,18)
      await render(sign,110,13)
      await render(sign*returnTo/2.5,1000/rate,0)
      await render(sign,1000/120,1)
      assert.deepEqual(sent,returnTo<0.94?[41,41]:[41],`${rate} Hz wheel stop ${sign} rearm after ${returnTo}`)
    }
    assert.equal(await render(0,1000/120,1),0)
  }
  console.log('24 short wheel turns honor physical limit, release and rearming at 94% across 144–360 Hz')
  for(const wheelTravel of [0,900,2160])for(const steer of ['a0','i0'])for(const expo of [0.55,1,2.5]){
    const axis=controller(0,'axis')
    const profile={steer,wheelSteer:!!wheelTravel,wheelTravel,center:0.31,steerLow:-0.82,steerHigh:0.53,dead:0.07,expo}
    pads.splice(0,pads.length,axis)
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify(profile):null
    freshPage()
    const session=await import(`./controls.js?axisFlick=${wheelTravel}-${steer}-${expo}`)
    const pulses=[]
    axis.vibrationActuator={effects:['dual-rumble'],async playEffect(type,{duration}){pulses.push(duration);return 'complete'}}
    const axisRaw=target=>{
      const direction=Math.sign(target)*(steer==='i0'?-1:1)
      const travel=direction<0?profile.center-profile.steerLow:profile.steerHigh-profile.center
      const scale=Math.max(1,wheelTravel/360)
      return profile.center+direction*travel*(profile.dead+(1-profile.dead)*(Math.abs(target)/scale)**(1/expo))
    }
    const sample=(target,steps=0,elapsed=2,values)=>{
      now+=elapsed
      axis.axes[0]=axisRaw(target)
      const input=session.poll(()=>{},car,steps)
      const position=input.steer
      for(let step=0;step<steps;step++){
        values?.push(input.steer)
        session.keys.consumeHandbrake(input)
      }
      return position
    }
    sample(0,1);sample(0,1,40)
    for(const side of [-1,1]){
      const label=`${wheelTravel} ${steer} ${expo} ${side}`
      const close=(actual,expected)=>assert(Math.abs(actual-expected)<1e-10,`${label} ${actual} expected ${expected}`)
      close(sample(side*0.015,1),side*0.015)
      close(sample(0,1),0)
      for(const rest of [0.015,0.0299,0.03]){
        close(sample(side*0.64,1),side*0.64)
        close(sample(side*rest,1),side*rest)
        sample(side*0.42)
        close(sample(0,1),rest<0.03?side*0.42:0)
        close(sample(0,1),0)
      }
      sample(side*0.029)
      close(sample(0,1),0)
      sample(side*0.03)
      close(sample(0,1),side*0.03)
      for(const level of [0.0299,0.03]){
        now+=2
        axis.axes[0]=Math.fround(axisRaw(side*level))
        const live=session.poll(()=>{},car,0)
        close(sample(0,1),level===0.03?live.steer:0)
        close(sample(0,1),0)
      }
      sample(side*0.6);sample(0);sample(side*0.35)
      close(sample(0,1),side*0.6)
      sample(side*0.6);sample(0);sample(-side*0.03)
      close(sample(0,1),-side*0.03)
      sample(side*0.6);sample(-side*0.012);sample(side*0.42)
      close(sample(0,1),side*0.6)
      close(sample(0,1),0)
      sample(side*0.6);sample(side*0.42);sample(-side*0.012)
      close(sample(0,1),side*0.6)
      close(sample(0,1),0)
      sample(side);sample(-side*0.51);sample(-side*0.35)
      close(sample(0,1),-side*0.51)
      close(sample(0,1),0)
      sample(side);sample(side*0.1,0,110)
      close(sample(0,1,10),0)
      sample(side);close(sample(-side*0.4,1),-side*0.4)
      close(sample(0,1),0)
      const edge=side<0?profile.steerLow:profile.steerHigh
      const boundary=profile.center+(edge-profile.center)*profile.dead
      assert.equal(session.calibratedInput(profile,'steer',boundary),0,label)
      assert.equal(session.calibratedInput(profile,'steer',Math.fround(boundary)),0,label)
      const outside=Math.fround(boundary+side*0.000001)
      assert.equal(Math.sign(session.calibratedInput(profile,'steer',outside)),side*(steer==='i0'?-1:1),label)
      sample(side*0.6)
      close(sample(NaN,1),0)
      close(sample(side,1),0)
      close(sample(0,1),0)
      close(sample(0,1,30),0)
      close(sample(0,1,-10),0)
      close(sample(0,1,15),0)
      close(sample(side,1),0)
      close(sample(0,1),0)
      axis.axes[0]=Math.fround(boundary)
      now+=35
      const centered=session.poll(()=>{},car,1)
      close(centered.steer,0)
      session.keys.consumeHandbrake(centered)
      close(sample(side*0.4,1),side*0.4)
      close(sample(0,1),0)
      sample(side*0.8)
      const key=side===1?'KeyA':'KeyD'
      session.keys.add(key)
      close(sample(side*0.7,1),-side)
      session.keys.delete(key)
      close(sample(0,1),0)
      for(const rate of [24,30,60]){
        const count=120/rate,elapsed=1000/rate
        const held=[],returned=[],short=[]
        sample(side*0.8,count,elapsed,held)
        for(const value of held)close(value,side*0.8)
        sample(0,count,elapsed,returned)
        for(const value of returned)close(value,0)
        sample(side*0.8);sample(-side*0.45);sample(0);sample(-side*0.2)
        sample(0,count,elapsed,short)
        close(short[0],-side*0.45)
        for(const value of short.slice(1))close(value,0)
      }
      if(!wheelTravel)continue
      for(const limit of [0.94,1]){
        const position=target=>session.calibratedInput(profile,'steer',Math.fround(axisRaw(side*target)))
        assert.equal(session.wheelTarget(profile,car,position(limit)),side*limit,label)
        const before=position(limit-0.00001)
        assert(Math.abs(session.wheelTarget(profile,car,before))<limit,label)
      }
      const sim={started:true,clock:0,speed:20,wheels:[]}
      const send=async (target,elapsed)=>{
        const position=sample(target,1,elapsed)
        sim.clock+=elapsed/1000
        session.feedback(sim);await tick()
        return position
      }
      pulses.length=0
      await send(0,40)
      assert.equal(await send(side,15),side,label)
      await send(0.94*side,150)
      await send(side,120)
      assert.deepEqual(pulses,[41],label)
      await send(side*0.939999,15)
      await send(side,15)
      assert.deepEqual(pulses,[41,41],label)
      await send(0,15)
    }
  }
  console.log('36 asymmetric steering sweeps preserve the final countersteer peak, reject tiny return noise and respect both wheel stops')
  console.log('108 same-side steering reattacks rearm below 3% and preserve live fine steering')
  console.log('48 single-precision steering boundaries preserve both the exact stop and the adjacent approach')
  console.log('216 low-rate steering arcs preserve peak direction and consume the return supplement for one physics step')
  for(const steer of ['a0','i0'])for(const expo of [0.55,1]){
    const main=controller(0,'wheel')
    pads.splice(0,pads.length,main)
    freshPage()
    const profile={steer,wheelSteer:true,wheelTravel:2160,center:0.31,steerLow:-0.82,steerHigh:0.53,dead:0,expo}
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify(profile):null
    const session=await import(`./controls.js?singlePrecisionCenter=${steer}-${expo}`)
    for(const side of [-1,1])for(const target of [0.0999,0.1,0.1001]){
      const label=`${steer} ${expo} ${side} ${target}`
      const end=side<0?profile.steerLow:profile.steerHigh
      const raw=Math.fround(profile.center+(end-profile.center)*(target/6)**(1/expo))
      const sample=(value,elapsed)=>{
        now+=elapsed;main.axes[0]=value
        const input=session.poll(()=>{},car,1)
        const position=input.steer
        session.keys.consumeHandbrake(input)
        return position
      }
      assert.equal(sample(NaN,2),0,label)
      assert.equal(sample(raw,2),0,label)
      assert.equal(sample(raw,34),0,label)
      const ready=target<0.1
      assert.equal(Math.abs(sample(raw,1))>0,ready,label)
      assert.equal(Math.abs(sample(end,2)),Number(ready),label)
      assert.equal(sample(profile.center,2),0,label)
      assert.equal(sample(profile.center,35),0,label)
      assert.equal(Math.abs(sample(end,2)),1,label)
    }
  }
  console.log('24 high-gain recovery sweeps require strictly less than 10% steering at single precision')
  for(const hand of ['b0','p1','n1'])for(const paired of [false,true])for(const steps of [1,4]){
    const analogHand=hand!=='b0',label=`${hand} ${paired} ${steps}`
    const main=controller(0,'main'),pedals=controller(1,'pedals')
    main.axes.push(0)
    pads.splice(0,pads.length,main,pedals)
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify({hand,analogHand}):null
    freshPage()
    const session=await import(`./controls.js?handResume=${hand}-${paired}-${steps}`)
    const setHand=value=>{
      if(analogHand)main.axes[1]=hand==='n1'?-value:value
      else Object.assign(main.buttons[0],{value,pressed:value>0.5})
    }
    const sample=(value,count=steps,elapsed=2)=>{
      now+=elapsed
      setHand(value)
      const input=session.poll(()=>{},car,count)
      const first=Number(input.handTravel??input.hand)
      for(let step=0;step<count;step++)session.keys.consumeHandbrake(input)
      return first
    }
    sample(0)
    if(paired)assert(session.pairPedals(1),label)
    sample(0,1,40)
    const pulled=analogHand?0.62:1
    sample(pulled,0)
    assert.equal(sample(0,steps,-1),0,label)
    sample(pulled,0)
    assert.equal(sample(0),pulled,label)
    session.keys.clearForPause()
    setHand(pulled)
    session.keys.resumeDriving(car)
    assert.equal(sample(pulled),0,label)
    assert.equal(sample(0),0,label)
    assert.equal(sample(pulled),pulled,label)
    sample(0)
    sample(pulled,0,5)
    const recovered=analogHand?0.72:1
    sample(recovered,0,-1)
    assert.equal(sample(0),recovered,label)
    assert.equal(sample(pulled),pulled,label)
    session.keys.clearForPause()
    session.keys.resumeDriving(car)
    assert.equal(sample(pulled),pulled,label)
    assert.equal(sample(0),0,label)
  }
  console.log('12 handbrake handovers separate a consumed short pull from held input and reject out-of-order releases')
  for(const split of [false,true])for(const side of [-1,1]){
    const main=controller(0,'main'),pedals=controller(1,'pedals')
    main.axes.push(0)
    pads.splice(0,pads.length,main,pedals)
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify({dead:0,expo:1,turnLeft:'b14',turnRight:'b15',hand:'p1',analogHand:true}):null
    freshPage()
    const session=await import(`./controls.js?controllerTime=${split}-${side}`)
    const button=main.buttons[side<0?14:15]
    const trigger=(split?pedals:main).buttons[side<0?6:7]
    const sample=(strength,digital,elapsed,steps=0)=>{
      now+=elapsed
      main.axes[0]=digital?0:side*strength
      button.value=digital?strength:0
      trigger.value=main.axes[1]=strength
      const input=session.poll(()=>{},car,steps)
      const result=[]
      for(let step=0;step<steps;step++){
        result.push([input.steer,input[side<0?'brake':'throttle'],input.handTravel])
        session.keys.consumeHandbrake(input)
      }
      return result
    }
    sample(0,false,1,1)
    if(split)assert(session.pairPedals(1))
    sample(0,false,40,1)
    for(const digital of [false,true])for(const rollback of [-1,-6])for(const fresh of [false,true]){
      sample(0.85,digital,12)
      sample(0.77,digital,4)
      sample(fresh?0.61:0,digital,rollback)
      const expected=fresh?[digital?side:side*0.61,0.61,0.61]:[0,0,0]
      assert.deepEqual(sample(0,digital,2,2),[expected,[0,0,0]],`${split} ${side} ${digital} ${rollback} ${fresh}`)
    }
  }
  console.log('32 controller clock regressions discard stale peaks and retain fresh analog or digital input for one step')
  pads.splice(0,pads.length,controller(0,'keyboard clock'))
  freshPage()
  localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify({debounce:150,shiftUp:'b12',shiftDown:'b13'}):null
  const keyboardClock=await import('./controls.js?keyboardClock')
  const keySample=(elapsed,steps=0)=>{
    now+=elapsed
    const input=keyboardClock.poll(()=>{},car,steps)
    const result=input.throttle
    for(let step=0;step<steps;step++)keyboardClock.keys.consumeHandbrake(input)
    return result
  }
  keySample(1,1)
  keyboardClock.keys.add('KeyW');now+=10;keyboardClock.keys.delete('KeyW')
  assert.equal(keySample(0),1)
  assert.equal(keySample(-30,2),0)
  keyboardClock.keys.add('KeyW');assert.equal(keySample(0),1)
  assert.equal(keySample(-20),1)
  keyboardClock.keys.delete('KeyW');assert.equal(keySample(1,1),0)
  for(const [code,pointer] of [['KeyW'],['TouchKeyW',4]]){
    now+=50
    keyboardClock.keys.add(code,pointer,now)
    now-=10
    assert(keyboardClock.keys.delete(code,false,pointer,now))
    assert.equal(keySample(1,1),0)
  }
  for(const [code,button,sign] of [['KeyE',12,1],['KeyQ',13,-1]]){
    for(const physical of [true,false]){
      const activate=down=>{
        if(physical)pads[0].buttons[button].value=Number(down)
        else if(down)keyboardClock.keys.add(code,undefined,now)
        else keyboardClock.keys.delete(code,false,undefined,now)
        return keyboardClock.poll(()=>{},car)
      }
      now+=210
      assert.equal(activate(true).paddle.direction,sign)
      now-=80
      assert.equal(activate(false).paddle,undefined)
      now+=2
      const fresh=activate(true)
      assert.equal(fresh.paddle.direction,sign)
      keyboardClock.keys.consumeHandbrake(fresh,fresh.paddle)
      activate(false)
    }
  }
  const cameraEvents=[]
  for(const delta of [210,-80,2]){
    now+=delta
    pads[0].buttons[3].value=Number(delta>0)
    keyboardClock.poll(field=>cameraEvents.push(field),car,1)
  }
  assert.deepEqual(cameraEvents,['cam','cam'])
  console.log('Keyboard physical holds survive clock regression while stale tap spans are discarded')
  for(const split of [false,true])for(const steps of [1,2])for(const pointer of [undefined,12])for(const sign of [-1,1]){
    const label=`split ${split} steps ${steps} pointer ${pointer} sign ${sign}`
    const main=controller(0,'wheel'),pedals=controller(1,'pedals')
    pads.splice(0,pads.length,main,pedals)
    freshPage()
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify({dead:0,expo:1}):null
    const session=await import(`./controls.js?tapResume=${encodeURIComponent(label)}`)
    const throttle=(split?pedals:main).buttons[7]
    const sample=(count,elapsed=2)=>{
      now+=elapsed
      const input=session.poll(()=>{},car,count)
      const result=[]
      for(let step=0;step<count;step++){
        result.push([input.steer,input.throttle,input.brake])
        session.keys.consumeHandbrake(input)
      }
      return result
    }
    sample(1)
    if(split)assert(session.pairPedals(1),label)
    sample(1,40)
    main.axes[0]=sign*0.43;throttle.value=0.72
    const live=[main.axes[0],throttle.value,0]
    assert.deepEqual(sample(1),[live],label)
    for(const key of [sign>0?'KeyA':'KeyD','KeyS']){
      const code=pointer?'Touch'+key:key
      session.keys.add(code,pointer)
      now+=2
      session.keys.delete(code,false,pointer)
    }
    const applied=sample(steps)
    assert.deepEqual(applied[0],[-sign,0,1],label)
    if(steps===2)assert.deepEqual(applied[1],live,label)
    session.keys.clearForPause();session.keys.resumeDriving(car)
    assert.deepEqual(sample(1),[steps===1?[0,0,0]:live],label)
    main.axes[0]=throttle.value=0
    sample(1);sample(1,35)
    main.axes[0]=sign*0.43;throttle.value=0.72
    assert.deepEqual(sample(1),[live],label)
  }
  console.log('16 pause snapshots guard physical steering and pedal inputs masked by the last keyboard or touch step')
  for(const split of [false,true])for(const digital of [false,true])for(const side of [-1,1]){
    const main=controller(0,'wheel'),pedals=controller(1,'pedals')
    pads.splice(0,pads.length,main,pedals)
    freshPage()
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify({dead:0,expo:1,turnLeft:'b14',turnRight:'b15'}):null
    const session=await import(`./controls.js?beforeStepPause=${split}-${digital}-${side}`)
    const sample=(pressed,steps=1,elapsed=2)=>{
      now+=elapsed
      main.axes[0]=pressed&&!digital?side:0
      main.buttons[side<0?14:15].value=Number(pressed&&digital)
      const pedal=(split?pedals:main).buttons[side<0?6:7]
      pedal.value=pressed?0.68:0
      const input=session.poll(()=>{},car,steps)
      const result=[input.steer,input[side<0?'brake':'throttle']]
      if(steps)session.keys.consumeHandbrake(input)
      return result
    }
    sample(false)
    if(split)assert(session.pairPedals(1))
    sample(false,1,40)
    for(const consumed of [0,1]){
      const label=`split ${split} digital ${digital} side ${side} steps ${consumed}`
      assert.deepEqual(sample(true,consumed),[side,0.68],label)
      session.keys.clearForPause();session.keys.resumeDriving(car)
      assert.deepEqual(sample(true),consumed?[side,0.68]:[0,0],label)
      assert.deepEqual(sample(false),[0,0],label)
      sample(false,1,35)
    }
  }
  console.log('16 pre-step pauses guard fresh axis, button and pedal taps while preserving physically applied holds')
  for(const axis of [false,true]){
    const profile=axis?{steer:'-',shiftUp:'p0',shiftDown:'n0'}:{shiftUp:'b12',shiftDown:'b13'}
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify(profile):null
    const shifter=controller(0,'shifter')
    pads.splice(0,pads.length,shifter)
    const {poll:read,keys:keyboard}=await import(`./controls.js?mixedPaddles=${axis}`)
    const sample=()=>{
      now+=2
      return read(()=>{})
    }
    const shift=direction=>{
      if(axis)shifter.axes[0]=direction
      else{
        shifter.buttons[12].value=Number(direction===1)
        shifter.buttons[13].value=Number(direction===-1)
      }
    }
    sample()
    for(const direction of [1,-1])for(const first of ['keyboard','physical','simultaneous'])for(const conflict of [false,true]){
      const label=`${axis?'axis':'button'} ${direction} ${first} conflict ${conflict}`
      const code=direction===1?'KeyE':'KeyQ'
      if(first==='keyboard')keyboard.add(code)
      if(first!=='keyboard')shift(conflict?-direction:direction)
      if(first!=='simultaneous')sample()
      if(first!=='keyboard')keyboard.add(code)
      if(first==='keyboard')shift(conflict?-direction:direction)
      const input=sample()
      assert.equal(input.paddle?.direction,conflict?undefined:direction,label)
      keyboard.consumeHandbrake(input,input.paddle)
      assert.equal(input.paddle,undefined,label)
      keyboard.delete(code)
      assert.equal(sample().paddle,undefined,label)
      shift(0)
      assert.equal(sample().paddle,undefined,label)
      shift(direction)
      const fresh=sample()
      assert.equal(fresh.paddle?.direction,direction,label)
      keyboard.consumeHandbrake(fresh,fresh.paddle)
      shift(0)
      assert.equal(sample().paddle,undefined,label)
    }
  }
  console.log('24 mixed keyboard and paddle requests coalesce matching inputs and cancel opposing shifts until release')
  for(const axis of [false,true])for(const direction of [1,-1])for(const action of ['cancel','direct','release','invalid','both','untouched']){
    const profile=axis?{steer:'-',shiftUp:'p0',shiftDown:'n0'}:{shiftUp:'b12',shiftDown:'b13'}
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify(profile):null
    const device=controller(0,'mixed shift')
    pads.splice(0,pads.length,device)
    freshPage()
    const session=await import(`./controls.js?touchPaddles=${axis}-${direction}-${action}`)
    const code=direction>0?'TouchKeyE':'TouchKeyQ'
    const sample=()=>{now+=2;return session.poll(()=>{})}
    const press=value=>{
      if(axis)device.axes[0]=direction*value
      else device.buttons[direction>0?12:13].value=value
    }
    sample();session.keys.add(code,5);sample()
    if(action!=='untouched')press(1)
    if(action!=='direct')sample()
    if(action==='invalid'||action==='both')press(NaN)
    if(action==='invalid')sample()
    session.keys.delete(code,action!=='release'&&action!=='invalid',5)
    if(action==='release')press(NaN)
    const input=sample(),blocked=action==='both'||action==='untouched'
    assert.equal(input.paddle?.direction,blocked?undefined:direction,`${axis} ${direction} ${action}`)
    session.keys.consumeHandbrake(input,input.paddle)
    assert.equal(sample().paddle,undefined)
    press(0);sample();press(1)
    assert.equal(sample().paddle?.direction,direction)
  }
  console.log('24 shared touch and paddle shifts retain the surviving source after cancellation or signal loss')
  for(const direction of [1,-1])for(const lost of [false,true])for(const cancelled of [false,true])for(const pointers of [1,2]){
    const label=`${direction} lost ${lost} cancelled ${cancelled} pointers ${pointers}`
    const device=controller(0,'paddle first')
    pads.splice(0,pads.length,device)
    freshPage()
    localStorage.getItem=key=>key==='apex5.pad.Custom racer'?JSON.stringify({shiftUp:'b12',shiftDown:'b13'}):null
    const session=await import(`./controls.js?paddleFirst=${encodeURIComponent(label)}`)
    const code=direction>0?'TouchKeyE':'TouchKeyQ',button=device.buttons[direction>0?12:13]
    const read=()=>{now+=3;return session.poll(()=>{})}
    read();button.value=1
    const pending=read().paddle
    for(let pointer=1;pointer<=pointers;pointer++)session.keys.add(code,pointer)
    if(lost)button.value=NaN
    assert.equal(read().paddle,pending,label)
    for(let pointer=1;pointer<=pointers;pointer++)session.keys.delete(code,cancelled,pointer)
    const input=read()
    assert.equal(input.paddle,lost&&cancelled?undefined:pending,label)
    session.keys.consumeHandbrake(input,input.paddle)
    assert.equal(read().paddle,undefined,label)
  }
  console.log('16 paddle-first shifts distinguish surviving single and multi-touch presses from full cancellation')
}finally{
  for(const [name,descriptor] of originals){
    if(descriptor)Object.defineProperty(globalThis,name,descriptor)
    else delete globalThis[name]
  }
}
