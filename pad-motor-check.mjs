import assert from 'node:assert/strict'

const nodes={device:{},dialog:{open:false}}
const pad={index:0,id:'Prototype',mapping:'standard',connected:true,axes:[0],buttons:[]}
const calls=[]
let now=0
const document=Object.assign(new EventTarget(),{hidden:false,getElementById:id=>nodes[id]})
const environment={document,performance:{now:()=>now},navigator:{getGamepads:()=>[pad]}}
const descriptors=new Map()
try{
  for(const [name,value] of Object.entries(environment)){
    descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name))
    Object.defineProperty(globalThis,name,{value,configurable:true})
  }
  const {poll,feedback,drivingPulse,sampleRoadFeedback,keys}=await import('./controls.js')
  const drive={speed:20,wheels:[],impact:0,started:true,clock:0}
  async function frame(time,sim=drive){
    now=time;sim.clock=time
    poll(()=>{})
    feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
  }
  const dual={effects:['dual-rumble'],async playEffect(type,settings){
    calls.push([now,type,settings.duration])
    return 'complete'
  }}
  await frame(0)
  drive.impact=0.9
  await frame(50)
  pad.vibrationActuator=dual
  await frame(100)
  assert.deepEqual(calls,[])
  drive.impact=0;await frame(200)
  drive.impact=0.9;await frame(400)
  assert.deepEqual(calls,[[400,'dual-rumble',110]])
  console.log('No stale collisions when an actuator appears during driving')

  const road={speed:20,wheels:[{load:100,staticLoad:100,abs:true}],started:true}
  const rejected=[],fallback=[]
  let blocked=true
  pad.vibrationActuator={effects:['dual-rumble'],async playEffect(){
    rejected.push(now)
    if(blocked)throw new Error('Rejected by browser')
    return 'complete'
  },async pulse(){fallback.push(now);return true}}
  for(let time=1000;time<=1700;time+=100)await frame(time,road)
  assert.deepEqual(fallback,[1000,1100,1200,1300,1400,1500,1600,1700])
  assert(rejected.length<=2,`Rejected dual motor was retried ${rejected.length} times in 700 ms`)
  blocked=false
  await frame(1850,road)
  assert.equal(rejected.at(-1),1850)
  assert.equal(fallback.at(-1),1700)
  console.log('Repeatedly rejected dual motor is throttled without pausing working fallback')

  pad.vibrationActuator={effects:['unsupported'],async playEffect(){throw new Error('Unsupported effect')}}
  await frame(2000,road)
  pad.vibrationActuator=dual
  await frame(2100,road)
  assert.deepEqual(calls.at(-1),[2100,'dual-rumble',45])
  console.log('Unsupported effect lists do not block a newly available standard motor')

  const unavailable=[]
  const busy={effects:['dual-rumble'],async playEffect(){unavailable.push(now);return 'not-supported'}}
  pad.vibrationActuator=busy;pad.hapticActuators=[busy,dual]
  for(const time of [2200,2300,2400])await frame(time,road)
  assert.deepEqual(unavailable,[2200,2300])
  assert.deepEqual(calls.slice(-3).map(call=>call[0]),[2200,2300,2400])
  pad.connected=false;await frame(2500,road)
  pad.connected=true;await frame(2600,road)
  assert.equal(unavailable.at(-1),2600)
  assert.deepEqual(calls.at(-1),[2600,'dual-rumble',45])
  console.log('Secondary dual motor is independent and reconnect clears route cooldowns')

  pad.hapticActuators=[]
  for(const time of [2700,3449,3450,4949,4950,7949,7950,13949,13950,19949,19950])await frame(time,road)
  assert.deepEqual(unavailable.slice(3),[2700,3450,4950,7950,13950,19950])
  pad.connected=false;await frame(20000,road)
  pad.connected=true;pad.vibrationActuator=dual;await frame(20100,road)
  assert.deepEqual(calls.at(-1),[20100,'dual-rumble',45])
  console.log('All routes rejected: 750/1500/3000/6000 ms backoff and immediate reconnect')

  const pulses=[]
  pad.vibrationActuator={effects:['dual-rumble'],async playEffect(type,settings){
    pulses.push({type,...settings})
    return 'complete'
  }}
  const gravel=(time,share,load=3000)=>frame(time,{speed:32,started:true,wheels:[{
    road:share>0.5?'gravel':'paint',gravelShare:share,looseShare:share,load,staticLoad:3000,bumpVelocity:0.42
  }]})
  await gravel(20300,0.25)
  await gravel(20500,1)
  await gravel(20700,1,0)
  await gravel(20900,0)
  assert.equal(pulses.length,2)
  const [edge,full]=pulses
  assert.equal(full.type,'dual-rumble')
  assert.equal(full.duration,38)
  assert(full.weakMagnitude>full.strongMagnitude&&full.strongMagnitude>0)
  assert.equal(edge.weakMagnitude,full.weakMagnitude/2)
  assert.equal(edge.strongMagnitude,full.strongMagnitude/2)
  console.log('Gravel reaches both motors proportionally at the edge and stops when airborne or back on track')

  const legacyCalls=[]
  const adapter={effects:{0:'dual-rumble',length:1},async playEffect(type){
    legacyCalls.push(type)
    return 'not-supported'
  }}
  const auxiliary={async pulse(strength,duration){legacyCalls.push([strength,duration]);return true}}
  pad.vibrationActuator=null
  pad.hapticActuators={0:adapter,1:adapter,2:auxiliary,length:3}
  await frame(21100,road)
  assert.equal(legacyCalls.length,2)
  assert.equal(legacyCalls[0],'dual-rumble')
  assert(legacyCalls[1][0]>0)
  assert.equal(legacyCalls[1][1],45)
  console.log('Indexed actuator and effect lists work without array methods or duplicate delivery')

  const rimStrike=overrides=>{
    const wheel={rimStrikePeak:0.72,...overrides}
    const state={pending:true}
    const run=time=>drivingPulse({speed:24,wheels:[wheel]},state,time,1)
    assert.equal(run(0),null)
    state.pending=false
    return run(45)
  }
  assert.equal(rimStrike({}).source,'轮圈冲击')
  for(const conditions of [{load:0},{load:NaN},{load:0,staticLoad:3000},{airborne:true},{airborne:true,load:3000,staticLoad:3000}]){
    assert.equal(rimStrike(conditions),null)
  }
  for(const airborne of [false,true]){
    const wheel={load:3000,staticLoad:3000},state={}
    const run=time=>drivingPulse({speed:24,wheels:[wheel]},state,time,1)
    assert.equal(run(0),null)
    wheel.load=0;wheel.airborne=airborne
    assert.equal(run(16),null)
    wheel.load=3000;wheel.airborne=false
    assert.equal(run(120)?.source,airborne?'车轮落地':undefined)
    assert.equal(run(270),null)
  }
  const abs=brake=>drivingPulse({speed:24,brake,wheels:[{load:3000,staticLoad:3000,abs:true}]},{brakeInput:0},0,1)
  assert(abs(undefined).brakePulse>0)
  assert.equal(abs(0).brakePulse,0)
  assert.equal(abs(1).brakePulse,0)
  console.log('Legacy strikes, zero load, explicit flight and released ABS trigger remain distinct')

  const delayedAbs=(firstThrottle,nextThrottle,active=false)=>{
    const wheel={load:3000,staticLoad:3000,abs:true,absRelease:0.5}
    const sim={speed:-10,reverseCoast:true,reversing:false,brake:1,throttle:0,wheels:[wheel]}
    const state={pending:true,throttleInput:firstThrottle,brakeInput:1-firstThrottle}
    assert.equal(drivingPulse(sim,state,0,1),null)
    Object.assign(state,{pending:false,throttleInput:nextThrottle,brakeInput:1-nextThrottle})
    Object.assign(wheel,{abs:active,absRelease:0.03})
    return drivingPulse(sim,state,16,1)
  }
  for(const throttle of [0,1]){
    const full=delayedAbs(throttle,throttle)
    const changed=delayedAbs(1-throttle,throttle,true)
    const output=throttle?'throttlePulse':'brakePulse'
    assert.equal(full[output],0.56)
    assert(changed[output]>0&&changed[output]<full[output])
    assert.equal(changed[throttle?'brakePulse':'throttlePulse'],0)
    assert.equal(delayedAbs(1-throttle,throttle),null)
  }
  for(const field of ['throttle','brake']){
    const effect=field==='brake'?'abs':'tc'
    const wheel={load:3000,staticLoad:3000,[effect]:true}
    const sim={speed:20,[field]:1,wheels:[wheel]}
    const state={pending:true,[field+'Input']:0.45,[field+'Demand']:1}
    assert.equal(drivingPulse(sim,state,0,1),null)
    state.pending=false;state[field+'Demand']=sim[field]=0.45;wheel[effect]=false
    assert.equal(drivingPulse(sim,state,16,1),null)
  }
  console.log('ABS and TC peaks remain on the originating pedal across reverse coast and keyboard handoff')

  for(const field of ['abs','tc']){
    const pedal=field==='abs'?'brake':'throttle'
    const output=pedal+'Pulse'
    const signal=(release,speed=20,strength=1,load=3000)=>drivingPulse({speed,[pedal]:1,wheels:[{
      [field]:true,[field+'Release']:release,load,staticLoad:3000
    }]},{},0,strength)
    const full=signal(1)
    assert.equal(signal(1,1),null)
    assert.equal(signal(1,20,0),null)
    assert.equal(signal(1,20,1,0),null)
    for(const channel of ['strong','weak',output]){
      let previous=0
      for(let step=0;step<=100;step++){
        const value=signal(step/100)[channel]
        assert(value>=previous&&value<=1)
        if(step<=(field==='abs'?50:100))assert(value>previous)
        else assert.equal(value,previous)
        previous=value
      }
      for(const gain of [0.25,0.5,0.75,1]){
        const expected=full[channel]*gain
        assert.equal(signal(1,20,gain)[channel],expected)
        assert.equal(signal(1,1+6*gain)[channel],expected)
        assert.equal(signal(1,20,1,3000*gain)[channel],expected)
      }
    }
  }
  console.log('ABS and TC response curves passed across 101 intervention levels, speed, load and motor gain')

  pad.buttons=Array.from({length:17},()=>({value:0,pressed:false}))
  pad.hapticActuators=[];pad.vibrationActuator=null
  now=22000;poll(()=>{})
  for(const rate of [24,60,120,240])for(const [released,key] of [[6],[7],[6,'KeyS'],[7,'KeyW'],[null]]){
    const sent=[]
    let fail
    pad.vibrationActuator={effects:['trigger-rumble'],playEffect(type,settings){
      sent.push(settings)
      return new Promise(resolve=>{fail=resolve})
    }}
    pad.hapticActuators=[{effects:['trigger-rumble'],async playEffect(type,settings){
      sent.push(settings)
      return 'complete'
    }}]
    pad.buttons[6].value=pad.buttons[7].value=0.7
    const braking={speed:20,brake:0.7,throttle:0.7,wheels:[{load:3000,staticLoad:3000,abs:true,tc:true}]}
    await frame(now+120,braking)
    assert.equal(sent.length,1)
    assert(sent[0].leftTrigger>0&&sent[0].rightTrigger>0)
    if(key)keys.add(key)
    else if(released)pad.buttons[released].value=0
    await frame(now+1000/rate,braking)
    if(key)keys.delete(key)
    else if(released)pad.buttons[released].value=0.7
    await frame(now+1000/rate,braking)
    fail('not-supported')
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,2)
    assert.equal(sent[1].leftTrigger,released===6?0:sent[0].leftTrigger)
    assert.equal(sent[1].rightTrigger,released===7?0:sent[0].rightTrigger)
    assert.equal(sent[1].strongMagnitude,sent[0].strongMagnitude)
    assert.equal(sent[1].weakMagnitude,sent[0].weakMagnitude)
  }
  console.log('Motor retries preserve held pedals and grips after trigger release or keyboard takeover at 24–240 Hz')
  for(const rate of [24,60,120,240])for(const primary of [6,7])for(const changed of [false,true]){
    const sent=[]
    let rejectPrimary
    pad.vibrationActuator={effects:['trigger-rumble'],playEffect(type,settings){
      sent.push(settings)
      return new Promise(resolve=>{rejectPrimary=resolve})
    }}
    pad.hapticActuators=[{effects:['trigger-rumble'],async playEffect(type,settings){
      sent.push(settings)
      return 'complete'
    }}]
    const reverse={speed:-10,reverseCoast:true,reversing:false,brake:0.9,throttle:0,wheels:[{load:3000,staticLoad:3000,abs:true}]}
    function press(index){
      pad.buttons[index].value=0.9
      pad.buttons[13-index].value=0.1
    }
    press(primary)
    await frame(now+120,reverse)
    const trigger=primary===6?'leftTrigger':'rightTrigger'
    assert(sent[0][trigger]>0)
    if(changed)press(13-primary)
    await frame(now+1000/rate,reverse)
    press(primary)
    await frame(now+1000/rate,reverse)
    rejectPrimary('not-supported')
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,2)
    assert.equal(sent[1][trigger],changed?0:sent[0][trigger])
    assert.equal(sent[1][primary===6?'rightTrigger':'leftTrigger'],0)
    assert.equal(sent[1].strongMagnitude,sent[0].strongMagnitude)
  }
  console.log('Reverse-coast motor retries discard old ABS peaks after the dominant pedal changes at 24–240 Hz')

  const roadPulses=[]
  pad.vibrationActuator={effects:['trigger-rumble','dual-rumble'],async playEffect(type,settings){
    roadPulses.push({type,...settings})
    return 'complete'
  }}
  pad.hapticActuators=[]
  pad.buttons[6].value=pad.buttons[7].value=1
  async function physicsBurst(effect,count,peak,mode){
    roadPulses.length=0
    const wheel={load:3000,staticLoad:3000,compression:0.09,velocity:0.4,hubSpeed:25}
    const sim={started:true,speed:25,brake:1,throttle:1,clock:0,resetSerial:1,wheels:[wheel]}
    now+=160
    poll(()=>{});feedback(sim)
    now+=count*1000/120
    poll(()=>{})
    for(let step=1;step<=count;step++){
      sim.clock=step/120
      if(step===peak)wheel[effect]=1
      else if(!['curbPeak','rimStrikePeak'].includes(effect))wheel[effect]=0
      if(step<count)sampleRoadFeedback(sim,(count-step)/120)
      assert.equal(roadPulses.length,0)
    }
    if(mode==='reset')sim.resetSerial++
    if(mode==='release')sim.brake=sim.throttle=0
    if(mode==='airborne')wheel.airborne=true
    if(mode==='pause')nodes.dialog.open=true
    feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    nodes.dialog.open=false
    if(effect==='rimStrikePeak')assert.equal(wheel.rimSoundPeak,1)
    for(let frame=1;frame<=12;frame++){
      now+=1000/60;sim.clock+=1/60;wheel[effect]=0
      feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
    }
    return roadPulses.slice()
  }
  for(const effect of ['abs','tc','slip','stop','curbPeak','rimStrikePeak']){
    const baseline=await physicsBurst(effect,1,1)
    assert.equal(baseline.length,1,effect)
    for(const count of [2,3,4,5,6])for(let peak=1;peak<=count;peak++){
      assert.deepEqual(await physicsBurst(effect,count,peak),baseline,`${effect} ${120/count} Hz step ${peak}`)
    }
  }
  for(const effect of ['abs','tc','slip','stop']){
    for(const mode of ['reset','pause','airborne'])assert.deepEqual(await physicsBurst(effect,5,2,mode),[],`${effect} ${mode}`)
    assert.deepEqual(await physicsBurst(effect,18,1),[],`${effect} expired`)
  }
  for(const effect of ['abs','tc'])assert.deepEqual(await physicsBurst(effect,5,2,'release'),[])
  console.log('Single physics-step road pulses match at all 126 phases across 20–120 Hz without stale or duplicate effects')
}finally{
  for(const [name,descriptor] of descriptors){
    if(descriptor)Object.defineProperty(globalThis,name,descriptor)
    else delete globalThis[name]
  }
}
