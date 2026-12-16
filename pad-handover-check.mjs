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
  const {poll,feedback,pairPedals,identifyBinding,keys}=await import('./controls.js')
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
    }
  }
  console.log('16 primary and split trigger reconnects discard taps, enforce strict 3% release and preserve calibrated thresholds')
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
  for(const split of [false,true])for(const mode of ['disconnect','replacement','flag','layout'])for(const response of ['early','complete','not-supported']){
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
  console.log('24 primary and split-pedal interruptions stop active motors on device events and suppress retries before the next poll')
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
}finally{
  for(const [name,descriptor] of originals){
    if(descriptor)Object.defineProperty(globalThis,name,descriptor)
    else delete globalThis[name]
  }
}
