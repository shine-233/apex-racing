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
    now=time;sim.clock=time/1000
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
  for(const rate of [24,60,120,240])for(const [released,key,limit] of [[6],[7],[6,'KeyS'],[7,'KeyW'],[null],[7,null,0],[null,null,0.3]]){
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
    if(limit!==undefined){
      braking.throttle=limit
      braking.assistBrake=limit===0?0.6:0
    }else if(key)keys.add(key)
    else if(released)pad.buttons[released].value=0
    await frame(now+1000/rate,braking)
    if(limit!==undefined){
      braking.throttle=0.7
      braking.assistBrake=0
    }else if(key)keys.delete(key)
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
  console.log('Motor retries preserve held pedals and grips after trigger release, keyboard takeover or assisted throttle cut at 24–240 Hz')
  for(const rate of [24,60,120,240])for(const mode of ['forward','reverse','coast'])for(const pedal of [6,7])for(const change of ['steady','airborne','unloaded','replacement','unrelated','half','pair','weaker','interrupted']){
    if(mode==='reverse'&&pedal===6||mode==='coast'&&pedal===7)continue
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['trigger-rumble'],playEffect(type,settings){
      sent.push(settings)
      return new Promise(resolve=>{refuse=resolve})
    }}
    pad.hapticActuators=[{effects:['trigger-rumble'],async playEffect(type,settings){sent.push(settings);return 'complete'}}]
    pad.buttons[6].value=mode==='coast'?0:0.7
    pad.buttons[7].value=mode==='reverse'?0:0.7
    const wheels=[{front:true,abs:true},{front:false,tc:true},{front:true}].map(wheel=>({...wheel,load:3000,staticLoad:3000}))
    if(change==='pair'||change==='weaker')Object.assign(wheels[2],{abs:pedal===6,tc:pedal===7,load:change==='pair'?3000:900})
    const sim={speed:mode==='forward'?20:-20,brake:0.7,throttle:0.7,wheels}
    if(mode==='reverse'){sim.reversing=true;sim.brake=0;wheels[0].abs=false}
    if(mode==='coast'){sim.reverseCoast=true;sim.throttle=0;wheels[1].tc=false}
    const label=`${rate} Hz ${mode} pedal ${pedal} contact ${change}`
    await frame(now+120,sim)
    assert.equal(sent[0].leftTrigger>0,mode!=='coast',label)
    assert.equal(sent[0].rightTrigger>0,mode!=='reverse',label)
    const wheel=wheels[pedal-6]
    if(change==='airborne'||change==='pair'||change==='weaker')wheel.airborne=true
    if(change==='half')wheel.load=1500
    if(change==='unloaded')wheel.load=0
    if(change==='replacement')wheels[pedal-6]={...wheel}
    if(change==='unrelated')wheels[2].airborne=true
    if(change==='interrupted'){
      if(pedal===6)wheel.hubSpeed=2
      else sim.settings={stability:false}
    }
    await frame(now+1000/rate,sim)
    wheels[pedal-6]=wheel;wheel.airborne=false;wheel.load=3000
    wheel.hubSpeed=sim.speed;sim.settings={stability:true}
    await frame(now+1000/rate,sim)
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    const scale=change==='half'?0.5:change==='weaker'?0.3:Number(['steady','unrelated','pair'].includes(change))
    assert.equal(sent.length,2,label)
    const left=mode==='forward'?pedal===6:mode==='reverse'
    assert(Math.abs(sent[1].leftTrigger-(left?scale:1)*sent[0].leftTrigger)<1e-9,label)
    assert(Math.abs(sent[1].rightTrigger-(left?1:scale)*sent[0].rightTrigger)<1e-9,label)
  }
  console.log('144 delayed ABS and TC trigger retries follow wheel loads, speed and assists in forward, reverse and coasting')
  for(const rate of [24,60,120,240,360])for(const start of [0.4,0.8])for(const end of [0.2,0.4,0.8]){
    const sent=[]
    let fail
    pad.vibrationActuator={effects:['trigger-rumble'],playEffect(type,settings){
      sent.push(settings)
      return new Promise(resolve=>{fail=resolve})
    }}
    pad.hapticActuators=[{effects:['trigger-rumble'],async playEffect(type,settings){sent.push(settings);return 'complete'}}]
    pad.buttons[6].value=start;pad.buttons[7].value=0
    const sim={speed:20,brake:0.8,assistBrake:0.8,throttle:0,wheels:[{load:3000,staticLoad:3000,abs:true}]}
    await frame(now+120,sim)
    assert(sent[0].leftTrigger>0)
    pad.buttons[6].value=end
    if(rate>120){
      now+=1000/rate
      poll(()=>{})
    }else await frame(now+1000/rate,sim)
    pad.buttons[6].value=start
    await frame(now+1000/rate,sim)
    fail('not-supported');await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,2)
    assert.equal(sent[1].leftTrigger,sent[0].leftTrigger*Math.min(1,end/start))
    assert.equal(sent[1].rightTrigger,0)
    assert.equal(sent[1].strongMagnitude,sent[0].strongMagnitude)
  }
  console.log('30 assisted brake handovers limit delayed trigger output to the remaining driver share')
  for(const rate of [24,60,120,240])for(const primary of [6,7])for(const changed of [false,true,'betweenSteps']){
    if(changed==='betweenSteps'&&rate<240)continue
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
    if(changed==='betweenSteps'){
      now+=1000/rate
      poll(()=>{})
    }else await frame(now+1000/rate,reverse)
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
    const sim={started:true,speed:25,brake:1,throttle:1,clock:0,resetSerial:1,wheels:[wheel],settings:{wet:true,stability:true}}
    now+=160
    poll(()=>{});feedback(sim)
    now+=count*1000/120
    poll(()=>{})
    for(let step=1;step<=count;step++){
      sim.clock=step/120
      if(step===peak)wheel[effect]=effect==='stabilityRelease'?0.32:effect==='slipRatio'?-0.98:1
      else if(!['curbPeak','rimStrikePeak'].includes(effect))wheel[effect]=0
      if(step<count)sampleRoadFeedback(sim,(count-step)/120)
      assert.equal(roadPulses.length,0)
    }
    if(mode==='reset')sim.resetSerial++
    if(mode==='release')sim.brake=sim.throttle=0
    if(mode==='airborne')wheel.airborne=true
    if(mode==='pause')nodes.dialog.open=true
    if(mode==='dry')sim.settings.wet=false
    if(mode==='disabled')sim.settings.stability=false
    if(mode==='slow')sim.speed=4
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
  for(const effect of ['abs','tc','slip','stop','curbPeak','rimStrikePeak','hydro','stabilityRelease','slipRatio']){
    const baseline=await physicsBurst(effect,1,1)
    assert.equal(baseline.length,1,effect)
    for(const count of [2,3,4,5,6])for(let peak=1;peak<=count;peak++){
      assert.deepEqual(await physicsBurst(effect,count,peak),baseline,`${effect} ${120/count} Hz step ${peak}`)
    }
  }
  for(const effect of ['abs','tc','slip','stop','hydro','stabilityRelease','slipRatio']){
    for(const mode of ['reset','pause','airborne'])assert.deepEqual(await physicsBurst(effect,5,2,mode),[],`${effect} ${mode}`)
    assert.deepEqual(await physicsBurst(effect,18,1),[],`${effect} expired`)
  }
  for(const effect of ['abs','tc','stabilityRelease','slipRatio'])assert.deepEqual(await physicsBurst(effect,5,2,'release'),[])
  for(const mode of ['disabled','slow'])assert.deepEqual(await physicsBurst('stabilityRelease',5,2,mode),[])
  assert.deepEqual(await physicsBurst('hydro',5,2,'dry'),[])
  const waterBrake=(await physicsBurst('hydro',5,2))[0]
  assert.equal(waterBrake.type,'trigger-rumble')
  assert.equal(waterBrake.leftTrigger,0.34*0.75)
  assert.equal(waterBrake.rightTrigger,0)
  assert.equal((await physicsBurst('hydro',5,2,'release'))[0].type,'dual-rumble')
  function poweredWheel(frontDrive=false){
    const wheels=Array.from({length:4},(_,index)=>({front:index<2,load:3000,staticLoad:3000,hubSpeed:12,rimSpeed:12,overspeed:0}))
    return {started:true,speed:12,car:{id:33},clock:0,resetSerial:1,setup:{drivenFront:Number(frontDrive)},settings:{stability:false},throttle:1,brake:0,wheels}
  }
  for(const front of [true,false])for(const index of [0,1,2,3])for(const direction of [1,-1]){
    for(const mode of ['normal','counter','slowing','released','braking','landing','hand','disconnected','electric','freewheel']){
      const sim=poweredWheel(front),wheel=sim.wheels[index]
      sim.speed=direction*0.5;sim.reversing=direction<0;sim.reverseCoast=direction<0
      Object.assign(wheel,{overspeed:direction*8,hubSpeed:sim.speed,rimSpeed:direction*8.5})
      if(mode==='counter'){wheel.overspeed*=-1;wheel.rimSpeed*=-1}
      if(mode==='slowing')wheel.rimSpeed=direction*2.5
      if(mode==='released')sim.throttle=0
      if(mode==='braking')wheel.spinBrakeHeat=45
      if(mode==='landing')wheel.landingSlip=1
      if(mode==='hand')wheel.handLocked=true
      if(mode==='disconnected'){sim.setup.rallyDiff={release:0.2};sim.handTravel=1}
      if(mode==='electric'||mode==='freewheel'){
        sim.energy={frontSplit:0.5,traction:[0,0,0,0]}
        if(mode==='electric')sim.energy.traction[index]=direction*1000
      }
      const pulse=drivingPulse(sim,{},0,1)
      const active=mode==='electric'||wheel.front===front&&(mode==='normal'||mode==='disconnected'&&front)
      const label=`${front} ${index} ${direction} ${mode}`
      assert.equal(pulse?.source,active?'起步空转':undefined,label)
      if(active){
        assert.equal(pulse[direction<0?'brakePulse':'throttlePulse'],0.6*0.32,label)
        assert.equal(pulse[direction<0?'throttlePulse':'brakePulse'],0,label)
      }
    }
  }
  console.log('160 launch cues follow axle coupling, signed wheel speed and independent electric wheel torque')
  const launchMotor=pad.vibrationActuator
  for(const direction of [-1,1])for(const intermediate of [false,true])for(const mode of ['active','lift','swap','grounded','reduced','reverse','release','moving','stability','expired']){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['trigger-rumble'],playEffect(type,settings){
      sent.push(settings)
      return new Promise(resolve=>{refuse=resolve})
    }}
    pad.hapticActuators=[{effects:['trigger-rumble'],async playEffect(type,settings){sent.push(settings);return 'complete'}}]
    const sim=poweredWheel(),wheel=sim.wheels[2]
    sim.speed=direction*0.5;sim.reversing=direction<0
    Object.assign(wheel,{overspeed:direction*8,hubSpeed:sim.speed,rimSpeed:direction*8.5})
    if(mode==='grounded')Object.assign(sim.wheels[3],wheel)
    now+=250;poll(()=>{});feedback(sim)
    const label=`${direction} ${mode} ${intermediate}`
    assert.equal(sent.length,1,label)
    if(mode==='swap')Object.assign(sim.wheels[3],wheel)
    if(['lift','swap','grounded'].includes(mode))wheel.airborne=true
    if(mode==='reduced')wheel.load=1500
    if(mode==='reverse')sim.reversing=!sim.reversing
    if(mode==='release')sim.throttle=0
    if(mode==='moving')sim.speed=8*direction
    if(mode==='stability')sim.settings.stability=true
    now+=mode==='expired'?121:24;sim.clock=0.01
    if(intermediate){
      sampleRoadFeedback(sim,0.005)
      wheel.airborne=false;wheel.load=3000;sim.throttle=1;sim.settings.stability=false
      sim.reversing=direction<0;sim.speed=direction*0.5;sim.clock=0.015
      poll(()=>{});feedback(sim)
    }
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    const valid=['active','grounded','reduced'].includes(mode)
    assert.equal(sent.length,valid?2:1,label)
    if(valid){
      const scale=mode==='reduced'?0.5:1
      const field=direction<0?'leftTrigger':'rightTrigger'
      assert(sent[0][field]>0,label)
      assert.equal(sent[1][field],sent[0][field]*scale,label)
      assert.equal(sent[1].weakMagnitude,sent[0].weakMagnitude*scale,label)
    }
  }
  pad.vibrationActuator=launchMotor;pad.hapticActuators=[]
  console.log('40 delayed launch retries respect original powered wheels, direction, load and spin')
  for(const front of [true,false])for(const index of [0,1,2,3]){
    const sim=poweredWheel(front),wheel=sim.wheels[index]
    Object.assign(wheel,{overspeed:6,rimSpeed:18})
    const pulse=drivingPulse(sim,{},0,1)
    if(front!==wheel.front){assert.equal(pulse,null);continue}
    assert.equal(pulse.source,'驱动轮空转')
    assert.equal(pulse.throttlePulse,0.52);assert.equal(pulse.brakePulse,0)
    wheel.slip=0.94
    const combined=drivingPulse(sim,{},0,1)
    assert.equal(combined.source,'滑移');assert.equal(combined.throttlePulse,0.52)
  }
  for(const count of [1,2,3,4,5,6,8])for(let peak=1;peak<=count;peak++){
    const sim=poweredWheel(),wheel=sim.wheels[3]
    roadPulses.length=0;now+=200;poll(()=>{});feedback(sim)
    now+=count*1000/120
    for(let step=1;step<=count;step++){
      sim.clock=step/120
      wheel.overspeed=step===peak?6:0;wheel.rimSpeed=12+wheel.overspeed
      if(step<count)sampleRoadFeedback(sim,(count-step)/120)
    }
    feedback(sim);await new Promise(resolve=>setImmediate(resolve))
    if((count-peak)*1000/120>55){assert.deepEqual(roadPulses,[]);continue}
    assert.equal(roadPulses.length,1)
    const pulse=roadPulses[0]
    assert.equal(pulse.type,'trigger-rumble');assert.equal(pulse.duration,35)
    assert.equal(pulse.rightTrigger,0.52*0.75);assert.equal(pulse.leftTrigger,0)
  }
  for(const mode of ['slow','stable','lifted','braking','hand','recovery','reverse','release','reset']){
    const sim=poweredWheel(),wheel=sim.wheels[2],state={pending:true}
    Object.assign(wheel,{overspeed:6,rimSpeed:18})
    assert.equal(drivingPulse(sim,state,0,1),null)
    state.pending=false;sim.clock=1/120;wheel.overspeed=0;wheel.rimSpeed=12
    if(mode==='slow')sim.speed=7
    if(mode==='stable')sim.settings.stability=true
    if(mode==='lifted')wheel.airborne=true
    if(mode==='braking')wheel.spinBrakeHeat=100
    if(mode==='hand')wheel.handLocked=true
    if(mode==='recovery')wheel.spinHeat=12000
    if(mode==='reverse')sim.reversing=true
    if(mode==='release')sim.throttle=0
    if(mode==='reset')sim.resetSerial++
    const pulse=drivingPulse(sim,state,1000/120,1)
    assert.notEqual(pulse?.source,'驱动轮空转',mode)
    assert(!pulse?.throttlePulse,mode)
  }
  console.log('Driven-wheel spin follows the powered axle and 55 ms peak window. Water lift reaches the brake trigger only under braking')
  const savedActuator=pad.vibrationActuator
  for(const water of [false,true])for(const mixed of [false,true])for(const mode of ['held','late','lift','load','release','disabled']){
    const sim=poweredWheel(),wheel=sim.wheels[2],sent=[]
    const limit=water?60:55,field=water?'leftTrigger':'rightTrigger'
    let reject
    pad.vibrationActuator={effects:['trigger-rumble'],playEffect(type,settings){
      sent.push(settings)
      return new Promise(resolve=>{reject=resolve})
    }}
    pad.hapticActuators=[{effects:['trigger-rumble'],async playEffect(type,settings){sent.push(settings);return 'complete'}}]
    sim.settings.wet=water
    if(water){sim.brake=1;sim.throttle=0;wheel.hydro=0.5}
    else Object.assign(wheel,{overspeed:6,rimSpeed:18})
    if(mixed)sim.wheels[0].slip=1
    const start=Math.ceil(now)+200
    await frame(start,sim)
    assert.equal(sent.length,1);assert(sent[0][field]>0)
    now=start+limit+Number(mode==='late')
    if(mode==='lift')wheel.airborne=true
    if(mode==='load')wheel.load*=0.5
    if(mode==='release')sim.brake=sim.throttle=0
    if(mode==='disabled'){sim.settings.wet=false;sim.settings.stability=true}
    sim.clock=now/1000;sampleRoadFeedback(sim,0)
    reject('not-supported');await new Promise(resolve=>setImmediate(resolve))
    const valid=mode==='held'||mode==='load'
    const grip=valid||mixed||water&&mode==='release'
    const label=`${field} ${mode} mixed ${mixed}`
    assert.equal(sent.length,grip?2:1,label)
    if(grip)assert.equal(sent[1][field],valid?sent[0][field]*(mode==='load'?0.5:1):0,label)
  }
  pad.vibrationActuator=savedActuator;pad.hapticActuators=[]
  console.log('24 delayed spin and water retries preserve independent grip cues and stop expired pedal signals')
  for(const effect of ['curbPeak','rimStrikePeak']){
    const baseline=await physicsBurst(effect,1,1)
    for(const mode of ['reset','pause','airborne'])assert.deepEqual(await physicsBurst(effect,5,2,mode),[],`${effect} ${mode}`)
    for(const step of [1,9,10,11,17,18]){
      const expected=(18-step)*1000/120<=65?baseline:[]
      assert.deepEqual(await physicsBurst(effect,18,step),expected,`${effect} after ${(18-step)*1000/120} ms`)
    }
  }
  console.log('Single physics-step road pulses match at all 189 phases across 20–120 Hz without stale or duplicate effects')
  for(const side of [-1,1])for(const direction of [-1,1])for(const count of [1,2,3,4,5,6,18]){
    for(let peak=1;peak<=count;peak++)for(const mode of ['loaded','unloaded','lifted','missing']){
      const wheel={side,load:3000,staticLoad:3000,flatSpot:1,flatAngle:0,spin:direction*(peak-0.5)*0.3,rimSpeed:direction*12}
      const sim={started:true,clock:0,speed:direction*12,wheels:[wheel]}
      roadPulses.length=0;now+=160;poll(()=>{});feedback(sim)
      now+=count*1000/120;poll(()=>{})
      for(let step=1;step<=count;step++){
        sim.clock=step/120
        wheel.spin=direction*(peak-0.5-step)*0.3
        wheel.load=step===peak?(mode==='unloaded'?1500:mode==='lifted'?0:3000):3000
        wheel.flatSpot=Number(mode!=='missing'||step!==peak)
        if(step<count)sampleRoadFeedback(sim,(count-step)/120)
        assert.equal(roadPulses.length,0)
      }
      feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
      const label=`Flat tyre ${mode} sample ${peak}/${count} side ${side} direction ${direction}`
      const effective=(count-peak)*1000/120<=28&&mode!=='lifted'&&mode!=='missing'
      assert.equal(roadPulses.length,Number(effective),label)
      if(effective){
        assert.equal(roadPulses[0].duration,28,label)
        assert.equal(roadPulses[0][side<0?'strongMagnitude':'weakMagnitude'],0.75*0.37*(mode==='unloaded'?0.5:1),label)
      }
    }
  }
  console.log('Flat spot vibration uses load at the contact step and expires within 28 ms across 624 low-frame-rate cases')
  async function scrapeBurst(sign,wet,padded,count,peak,mode){
    roadPulses.length=0
    const inset=padded?0.57:0
    const road={width:5,yaw:0,wallInsetLeft:inset,wallInsetRight:inset}
    const sim={started:true,speed:28,road,yaw:0,yawRate:0,lat:0,side:0,progress:12,path:{step:2,get:()=>road},car:{width:2,length:4},settings:{wet},clock:0,resetSerial:1}
    now+=160;poll(()=>{});feedback(sim)
    now+=count*1000/120;poll(()=>{})
    for(let step=1;step<=count;step++){
      sim.clock=step/120
      sim.side=step===peak?sign*(9.48-inset):0
      if(step===peak&&mode==='impact')sim.impact=0.9
      if(step<count)sampleRoadFeedback(sim,(count-step)/120)
    }
    if(mode==='reset')sim.resetSerial++
    if(mode==='pause')nodes.dialog.open=true
    if(mode==='stop')sim.speed=0
    feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    nodes.dialog.open=false
    sim.side=0;sim.speed=28
    for(let frame=1;frame<=12;frame++){
      now+=1000/60;sim.clock+=1/60
      feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
    }
    return roadPulses.slice()
  }
  for(const sign of [-1,1])for(const wet of [false,true])for(const padded of [false,true]){
    const baseline=await scrapeBurst(sign,wet,padded,1,1)
    assert.equal(baseline.length,1)
    assert.equal(baseline[0].duration,61)
    assert((baseline[0].weakMagnitude-baseline[0].strongMagnitude)*sign>0)
    for(const count of [2,3,4,5,6,18])for(let peak=1;peak<=count;peak++){
      const pulses=await scrapeBurst(sign,wet,padded,count,peak)
      assert.deepEqual(pulses,count-peak>6?[]:baseline,`scrape ${sign} wet ${wet} padded ${padded} step ${peak}/${count}`)
    }
    for(const mode of ['reset','pause','stop'])assert.deepEqual(await scrapeBurst(sign,wet,padded,5,2,mode),[],mode)
    const crash=await scrapeBurst(sign,wet,padded,5,2,'impact')
    assert.deepEqual(crash.map(pulse=>pulse.duration),[110])
  }
  console.log('Single-step scrapes match on both sides and both surfaces over 312 frame phases, with impacts taking priority')
  for(const direction of [-1,1])for(const wet of [false,true]){
    const wheels=[-1,1].map(side=>({side,offset:side,arm:1.4,load:3000,staticLoad:3000,paverShare:1,hydro:wet?0.02:0}))
    const sim={speed:direction*20,road:{yaw:0.7},yaw:0.7,lat:0,yawRate:0,settings:{wet},wheels}
    const along=drivingPulse(sim,{},0,1)
    assert.equal(along.source,'植草砖')
    assert.equal(drivingPulse({...sim,yaw:0.7+Math.PI/2},{},0,1),null)
    for(const offset of [0,Math.PI/3,Math.PI/2,Math.PI])for(const yawRate of [-2,0,2])for(const lat of [0,12]){
      const state={}
      const pulse=drivingPulse({...sim,yaw:0.7+offset,yawRate,lat},state,0,1)
      const crossing=wheels.reduce((total,wheel)=>total+Math.abs((sim.speed-wheel.offset*yawRate)*Math.cos(offset)-(lat+wheel.arm*yawRate)*Math.sin(offset)),0)/2
      const gain=Math.max(0,Math.min(1,(crossing-2)/17))
      if(along.weak*gain<0.045)assert.equal(pulse,null)
      else{
        assert.equal(pulse?.source,'植草砖')
        assert(Math.abs(pulse.weak-along.weak*gain)<1e-7)
        assert(Math.abs(state.nextPulse-Math.max(55,Math.min(145,1000*7*4.12/16/crossing)))<1e-7)
      }
    }
  }
  console.log('Paving cadence follows row crossings in 96 dry/wet heading, yaw, lateral travel and reverse cases')
  for(const side of [-1,1])for(const share of [0,0.25,0.5,0.75,1])for(const mode of ['load','coverage','flight']){
    const first={offset:side,arm:1.4,load:3000,staticLoad:3000,paverShare:1}
    const second={...first,offset:-side}
    if(mode==='load')second.load*=share
    if(mode==='coverage')second.paverShare=share
    if(mode==='flight')second.airborne=true
    const state={}
    const pulse=drivingPulse({speed:19,road:{yaw:0},yaw:0,yawRate:3,wheels:[first,second]},state,0,1)
    const weight=mode==='flight'?0:share
    const crossing=19-side*3*(1-weight)/(1+weight)
    const gain=Math.sqrt((1+weight)/4)*Math.min(1,(crossing-2)/17)
    assert.equal(pulse?.source,'植草砖')
    assert(Math.abs(pulse.weak-0.51*gain)<1e-7)
    assert(Math.abs(state.nextPulse-1000*7*4.12/16/crossing)<1e-7)
  }
  console.log('Inner and outer wheel paving cadence tracks partial contact and ignores airborne wheels')
  const shoulders=[
    ['草地',{road:'grass'},15],['砂石',{road:'gravel'},10],
    ['植草砖',{paverShare:1},8],['缓冲区',{road:'runoff'},12]
  ]
  for(const [name,signal,durationBias] of shoulders)for(const side of [-1,1])for(const ratio of [0,0.25,0.5,0.75,1]){
    const wheel={...signal,side,load:3000,staticLoad:3000,bumpVelocity:0.4}
    const other={...wheel,side:-side,load:3000*ratio}
    const state={}
    const run=(wheels,settings={})=>drivingPulse({speed:28,wheels},settings,0,1)
    const normal=run([wheel,other],state)
    const bias=side*(1-ratio)/(1+ratio)
    assert.equal(normal.source,name)
    assert.equal(Math.sign(normal.weak-normal.strong),Math.sign(bias)||0)
    assert.equal(normal.simpleDuration??normal.duration,Math.round(normal.duration+durationBias*bias))
    assert.deepEqual(run([other,wheel]),normal)
    const reverse=run([wheel,other],{reverseRoad:true})
    assert.equal(reverse.weak,normal.strong)
    assert.equal(reverse.strong,normal.weak)
    assert.equal(reverse.simpleDuration,normal.simpleDuration)
    const crossed=drivingPulse({speed:28,wheels:[{...wheel,airborne:true},{...other,load:3000}]},state,200,1)
    assert.equal(Math.sign(crossed.weak-crossed.strong),-side)
  }
  for(const side of [-1,1])for(const reverseRoad of [false,true])for(const front of [false,true]){
    const sim=poweredWheel(front)
    const driven=sim.wheels[front?0:2]
    Object.assign(driven,{side,curbShare:1,curb:0.4})
    const baseline=drivingPulse(sim,{reverseRoad},0,1)
    Object.assign(driven,{overspeed:4,rimSpeed:16})
    sim.drsReady=true;sim.drsRequest=false
    const state={lastFrame:0,drsReady:false,reverseRoad}
    const combined=drivingPulse(sim,state,10,1)
    assert.equal(combined.source,'路肩')
    assert.equal(combined.strong,baseline.strong)
    assert.equal(combined.weak,baseline.weak)
    assert(combined.throttlePulse>0&&combined.brakePulse===0)
    Object.assign(driven,{curbShare:0,curb:0,overspeed:0,rimSpeed:12})
    assert.equal(drivingPulse(sim,state,150,1).source,'DRS 就绪')
  }
  console.log('40 weighted rough-surface pairs preserve grip direction and 8 combined kerb and wheelspin cues defer DRS')
  for(const sign of [-1,1])for(const wet of [false,true])for(const flip of [false,true]){
    const road={width:5,yaw:0}
    const sim={speed:28,road,yaw:0,yawRate:0,lat:0,progress:12,path:{step:2,get:()=>road},car:{width:2,length:4},settings:{wet}}
    const strongest={...sim,side:sign*9.48}
    const fresh={...sim,side:sign*9.42,yaw:flip?Math.PI:0}
    const clear={...sim,side:0}
    const first=drivingPulse(strongest,{},0,1),last=drivingPulse(fresh,{},0,1)
    assert(first&&last)
    assert.equal(Math.sign(last.weak-last.strong),flip?-sign:sign)
    for(const wait of [50,51,75,76]){
      const state={pending:true}
      assert.equal(drivingPulse(strongest,state,0,1),null)
      assert.equal(drivingPulse(clear,state,10,1),null)
      assert.equal(drivingPulse(fresh,state,25,1),null)
      state.pending=false
      assert.deepEqual(drivingPulse(clear,state,wait,1),wait<=50?first:wait<=75?last:null)
      assert.equal(drivingPulse(clear,state,200,1),null)
    }
    const state={pending:true}
    assert.equal(drivingPulse(strongest,state,0,1),null)
    state.pending=false
    assert.deepEqual(drivingPulse({...fresh,side:-fresh.side},state,12,1),drivingPulse({...fresh,side:-fresh.side},{},12,1))
  }
  console.log('Busy motors preserve scrape direction at peak contact across 32 expiry boundaries and discard opposite walls')
  for(const effect of ['curb','rimStrike'])for(const second of [0,1])for(const level of [0.36,1]){
    const wheels=[-1,1].map(side=>({side,load:3000,staticLoad:3000,hubSpeed:25,curbShare:0}))
    const sim={started:true,speed:25,clock:0,resetSerial:1,wheels}
    now+=160;poll(()=>{});feedback(sim)
    const reference=[]
    for(const early of [0,1,1,8,10]){
      roadPulses.length=0
      now+=150;poll(()=>{})
      for(let step=1;step<=18;step++){
        sim.clock+=1/120
        for(const [index,wheel] of wheels.entries()){
          wheel[effect]=step===early&&index===0?1:step===12&&index===second?level:0
          wheel.curbShare=Number(wheel.curb>0)
          wheel[effect+'Peak']=Math.max(wheel[effect+'Peak']||0,wheel[effect])
        }
        if(step<18)sampleRoadFeedback(sim,(18-step)/120)
      }
      feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
      const label=`${effect} wheel ${second} level ${level} after stale contact ${early}`
      assert.equal(roadPulses.length,1,label)
      if(!early)reference.push(...roadPulses)
      else assert.deepEqual(roadPulses,reference,label)
      for(const [index,wheel] of wheels.entries()){
        assert.equal(wheel[effect+'Peak'],0,label)
        const sound=effect==='rimStrike'?(early&&index===0?1:index===second?level:0):0
        assert.equal(wheel.rimSoundPeak,sound,label)
        assert.equal(wheel.rimSoundClock,sim.clock,label)
      }
    }
  }
  console.log('150 ms frames retain fresh kerb and rim contacts on either wheel without replaying old peaks or changing audio')

  for(const effect of ['abs','tc','stability','slip','front','rear','curb','rimStrike']){
    const lifetime=['abs','tc','stability'].includes(effect)?55:effect==='curb'||effect==='rimStrike'?65:60
    const sample=(state,time,level,angle=0.18)=>{
      const wheel=state.testWheel??={load:3000,staticLoad:3000,hubSpeed:24}
      if(effect==='abs')Object.assign(wheel,{abs:level>0,absRelease:level*level/2})
      else if(effect==='tc')Object.assign(wheel,{tc:level>0,tcRelease:level*level})
      else if(effect==='stability')wheel.stabilityRelease=level*0.32
      else if(effect==='curb'||effect==='rimStrike')wheel[effect+'Peak']=level
      else Object.assign(wheel,{slip:level,slipAngle:angle,front:effect==='slip'?undefined:effect==='front'})
      const other={front:!wheel.front,load:3000,staticLoad:3000,slipAngle:0.01}
      return drivingPulse({speed:24,brake:1,throttle:1,wheels:[wheel,other],settings:{stability:true}},state,time,1)
    }
    for(const elapsed of [lifetime,lifetime+1,lifetime+10,lifetime+11,lifetime+20,lifetime+21]){
      const state={pending:true}
      assert.equal(sample(state,0,1,0.3),null)
      assert.equal(sample(state,10,0.46),null)
      assert.equal(sample(state,20,0.25,0.15),null)
      state.pending=false
      const expected=elapsed<=lifetime?sample({},elapsed,1,0.3):elapsed<=lifetime+10?sample({},elapsed,0.46):elapsed<=lifetime+20?sample({},elapsed,0.25,0.15):null
      assert.deepEqual(sample(state,elapsed,0,0.01),expected,`${effect} peak at ${elapsed} ms`)
      assert.equal(sample(state,elapsed+200,0,0.01),null)
    }
  }
  console.log('Busy motors recover the strongest fresh sample across three successive contacts and 48 expiry boundaries')

  for(const mode of ['braking','driving','reverse','coast','stability'])for(const rate of [144,240,360])for(const change of ['held','release','keyboard','renewed','opposite']){
    const reverse=mode==='reverse',coast=mode==='coast',driving=reverse||mode==='driving'
    const stability=mode==='stability',peakStep=stability?15:10
    const trigger=coast||mode==='driving'?7:6,key=trigger===7?'KeyW':'KeyS'
    const wheel={load:3000,staticLoad:3000,hubSpeed:reverse||coast?-20:20}
    const sim={speed:wheel.hubSpeed,reversing:reverse,reverseCoast:coast,started:true,clock:0,brake:driving?0:0.8,throttle:driving?0.8:0,wheels:[wheel]}
    if(stability)sim.settings={stability:true}
    roadPulses.length=0
    const start=now+160
    let previous=0,switched=false
    for(let frameIndex=0;frameIndex<=Math.ceil(rate*(stability?0.18:0.14));frameIndex++){
      now=start+frameIndex*1000/rate
      const step=Math.floor(frameIndex*120/rate)
      const interrupt=step>=peakStep&&step===previous&&!switched
      if(interrupt)switched=true
      if(interrupt&&change==='keyboard')keys.add(key)
      pad.buttons[trigger].value=interrupt&&(change==='release'||change==='renewed')?0:0.8
      pad.buttons[13-trigger].value=change==='opposite'&&!interrupt?0.1:0
      poll(()=>{},null,step-previous)
      sim.clock=step/120
      const intervening=step===0||step===peakStep||switched&&change==='renewed'&&step===peakStep+1
      if(stability)wheel.stabilityRelease=intervening?0.32:0
      else wheel[driving?'tc':'abs']=intervening
      feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
      keys.delete(key)
      previous=step
    }
    assert(switched)
    assert.equal(roadPulses.length,change==='release'||change==='keyboard'?1:2,`${mode} ${rate} Hz ${change} during cooldown`)
    if(roadPulses.length===2)assert.deepEqual(roadPulses[1],roadPulses[0])
  }
  pad.buttons[6].value=pad.buttons[7].value=1
  console.log('75 pedal changes at 144–360 Hz preserve fresh ABS, TC and stability events and discard interrupted peaks during motor cooldown')

  const {Drive,wallClearance}=await import('./drive.js')
  const {route,tracks,cars}=await import('./catalog.js')
  const monza=route(tracks.find(track=>track.id==='IT'))
  const roggia=monza.track.landmarks.find(corner=>corner.turn===5)
  const gt3=cars.find(car=>car.id===33)
  const {powertrain}=await import('./tyres.js')
  let powerShifts=0,skipShifts=0
  for(const car of cars){
    const sim=new Drive(monza,car,{stability:true})
    if(!['auto8','jesko'].includes(sim.setup.gearbox))continue
    for(const speed of [80,120,160,220,310])for(const throttle of [0.92,1]){
      const state={}
      sim.speed=speed/3.6;sim.gear=sim.setup.gears.length;sim.shift=0;sim.throttle=throttle
      const initial=sim.gear,label=`${car.name} ${speed} km/h throttle ${throttle}`
      assert.equal(drivingPulse(sim,state,0,1),null,label)
      powertrain(sim,1/120,throttle,false)
      const pulse=drivingPulse(sim,state,1000/120,1)
      if(sim.gear===initial){assert.equal(pulse,null,label);continue}
      assert.equal(pulse?.source,'换挡',label)
      const skipped=initial-sim.gear>1
      const load=0.34+(skipped?0.36*throttle:0)
      assert(Math.abs(pulse.strong-0.47*load*(1-sim.setup.shiftTorque))<1e-8,label)
      assert.equal(drivingPulse(sim,state,100,1),null,label)
      if(skipped)skipShifts++
      powerShifts++
    }
  }
  assert(skipShifts>0&&powerShifts>skipShifts)
  console.log(`${powerShifts} direct gearbox downshifts, including ${skipShifts} multi-gear selections, produced one load-sensitive pulse each`)
  nodes.hud={hidden:false}
  pad.buttons[6].value=pad.buttons[7].value=0
  let reference
  for(const rate of [120,20,24,30,40,50,60,72,75,90,100,144,165,200,240,360])for(let phase=1;phase<=12;phase++){
    const sim=new Drive(monza,gt3,{assist:false,stability:true,wet:false})
    sim.totalIndex=Math.floor((roggia.distance-15)/monza.step);sim.reset(true)
    sim.started=true;sim.speed=42;sim.side=sim.road.width+2.26
    sim.x+=sim.side*sim.road.rx;sim.z+=sim.side*sim.road.rz
    roadPulses.length=0;now+=160;poll(()=>{},gt3)
    let lag=0,steps=0,elapsed=phase/(12*rate)
    while(steps<15){
      now+=elapsed*1000;lag+=elapsed;elapsed=1/rate
      const input=poll(()=>{},gt3)
      while(lag+1e-10>=1/120){
        sim.tick(1/120,input);steps++
        if(lag+1e-10>=2/120){
          const peaks=()=>sim.wheels.map(wheel=>[wheel.rimSoundPeak,wheel.rimStrikePeak,wheel.curbPeak])
          const before=peaks()
          sampleRoadFeedback(sim,lag-1/120)
          assert.deepEqual(peaks(),before)
        }
        keys.consumeHandbrake(input);lag=Math.max(0,lag-1/120)
      }
      feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
    }
    const label=`Monza Roggia GT3 RS ${rate} Hz phase ${phase}/12`
    assert.equal(roadPulses.length,1,label)
    const pulse=roadPulses[0]
    reference??=pulse
    assert.equal(pulse.duration,reference.duration,label)
    assert(pulse.weakMagnitude>0.4&&Math.abs(pulse.weakMagnitude-reference.weakMagnitude)<0.01,label)
  }
  console.log('Monza Roggia GT3 RS kerb triggered one consistent motor pulse across 192 render phases at 20–360 Hz')

  for(const wet of [false,true])for(const kind of ['hand','handTravel'])for(let count=1;count<=6;count++)for(let peak=1;peak<=count;peak++){
    const sim=new Drive(monza,gt3,{assist:false,stability:true,wet})
    sim.speed=23;sim.started=true
    const coast={throttle:0,brake:0,steer:0,hand:false,handTravel:0}
    for(let step=0;step<15;step++)sim.tick(1/120,coast)
    roadPulses.length=0;now+=160;poll(()=>{},gt3);feedback(sim)
    now+=count*1000/120
    const label=`GT3 RS ${kind} wet ${wet} lock ${peak}/${count}`
    for(let step=1;step<=count;step++){
      sim.tick(1/120,step===peak?{...coast,[kind]:1}:coast)
      for(const wheel of sim.wheels)assert.equal(wheel.handLocked,!wheel.front&&step===peak,label)
      if(step<count)sampleRoadFeedback(sim,(count-step)/120)
    }
    feedback(sim);await new Promise(resolve=>setImmediate(resolve))
    assert.equal(roadPulses.length,1,label)
    const [pulse]=roadPulses
    assert.equal(pulse.duration,85,label)
    assert.equal(pulse.type,'dual-rumble',label)
    assert(pulse.strongMagnitude>pulse.weakMagnitude,label)
  }
  console.log('GT3 RS digital and analog handbrake taps preserved rear lock without pedal vibration across 84 dry and wet render phases')
  for(const direction of [-1,1])for(const mode of ['expire','stop','airborne','reset','release','brake','light','reverse','turn','abs']){
    const wheel={front:false,handLocked:true,load:3000,staticLoad:3000,hubSpeed:direction*23,rimSpeed:0}
    const sim={speed:wheel.hubSpeed,wheels:[wheel],handTravel:1,brake:0,reversing:direction<0,resetSerial:1}
    const state={pending:true}
    assert.equal(drivingPulse(sim,state,0,1),null)
    state.pending=false;wheel.handLocked=false;sim.handTravel=0;wheel.rimSpeed=wheel.hubSpeed
    if(mode==='airborne')wheel.airborne=true
    if(mode==='reset')sim.resetSerial++
    if(mode==='reverse')sim.reversing=!sim.reversing
    if(mode==='turn')wheel.hubSpeed=wheel.rimSpeed=-wheel.hubSpeed
    if(mode==='abs')wheel.abs=true
    if(mode==='stop')wheel.hubSpeed=2*direction
    if(mode==='brake')sim.brake=0.65
    if(mode==='light')wheel.load=900
    const pulse=drivingPulse(sim,state,mode==='expire'?51:50,1)
    if(['release','light','brake'].includes(mode)){
      assert.equal(pulse?.source,'抱死',mode)
      assert.equal(pulse.brakePulse,0,mode)
      assert.equal(pulse.throttlePulse,0,mode)
      assert.equal(pulse.strong,0.77*(wheel.load/wheel.staticLoad),mode)
    }else if(mode==='abs')assert.equal(pulse?.source,'ABS',mode)
    else assert.equal(pulse,null,mode)
  }
  console.log('Rear lock follows contact load, expires after 50 ms and stays off the pedals in forward and reverse')

  for(const coast of [false,true])for(const front of [false,true])for(const mode of ['held','expire','unloaded','lifted','release','slow','hand','abs','keyboard','handover','turn']){
    const speed=coast?-20:20
    const wheel={front,load:3000,staticLoad:3000,hubSpeed:speed,slipRatio:coast?0.98:-0.98}
    const sim={speed,wheels:[wheel],reverseCoast:coast,brake:0.8,throttle:0,handTravel:0}
    const state={pending:true,brakeInput:coast?0:0.8,throttleInput:coast?0.8:0}
    const label=`foot lock ${mode} front ${front} coast ${coast}`
    assert.equal(drivingPulse(sim,state,0,1),null,label)
    state.pending=false;wheel.slipRatio=0
    if(mode==='unloaded')wheel.load=900
    if(mode==='lifted')wheel.airborne=true
    if(mode==='release')sim.brake=0
    if(mode==='slow')wheel.hubSpeed=coast?-2:2
    if(mode==='turn')wheel.hubSpeed=-speed
    if(mode==='hand'){wheel.handLocked=!front;sim.handTravel=1}
    if(mode==='abs')wheel.abs=true
    if(mode==='keyboard')state[coast?'throttleDemand':'brakeDemand']=1
    if(mode==='handover'){state.brakeInput=coast?0.8:0;state.throttleInput=coast?0:0.8}
    const pulse=drivingPulse(sim,state,mode==='expire'?51:50,1)
    if(mode==='held'||mode==='unloaded'||mode==='hand'&&front){
      const load=wheel.load/wheel.staticLoad
      assert.equal(pulse?.source,'抱死',label)
      assert.equal(pulse.strong,0.77*load,label)
      assert.equal(pulse.brakePulse,coast?0:0.75*load,label)
      assert.equal(pulse.throttlePulse,coast?0.75*load:0,label)
    }else if(mode==='abs')assert.equal(pulse?.source,'ABS',label)
    else assert.equal(pulse,null,label)
  }
  console.log('44 service-lock cases follow the original braking pedal, wheel direction, handbrake takeover, load and 50 ms expiry')

  const {contactPatch,wetGrip}=await import('./tyres.js')
  for(const car of cars)for(const wet of [false,true])for(const direction of [-1,1]){
    const sim=new Drive(monza,car,{wet,stability:true})
    Object.assign(sim,{started:true,speed:22,brake:0.48,yawRate:0.03*direction})
    contactPatch(sim,1/120,sim.road,0,sim.brake)
    const label=`${car.name} stability ${direction} wet ${wet}`
    const immediate=drivingPulse(sim,{},0,1)
    assert.equal(immediate?.source,'稳定辅助减压',label)
    assert.equal(immediate.duration,30,label)
    assert(immediate.brakePulse>0&&!immediate.throttlePulse,label)
    const states=Array.from({length:3},()=>({pending:true}))
    for(const state of states)assert.equal(drivingPulse(sim,state,0,1),null,label)
    for(const state of states)state.pending=false
    for(const wheel of sim.wheels)wheel.stabilityRelease=0
    assert.deepEqual(drivingPulse(sim,states[0],55,1),immediate,label)
    assert.notEqual(drivingPulse(sim,states[1],56,1)?.source,'稳定辅助减压',label)
    Object.assign(sim.wheels[0],{abs:true,absRelease:0.5})
    assert.deepEqual(drivingPulse(sim,states[2],16,1),drivingPulse(sim,{},16,1),label)
  }
  console.log(`${4*cars.length} dry and wet stability pulses retain brake pressure for 55 ms and yield to ABS across ${cars.length} cars`)
  for(const track of tracks){
    const path=route(track),sim=new Drive(path,gt3,{wet:true})
    sim.started=true;sim.speed=60
    for(const wheel of sim.wheels.slice(0,2)){
      const gripAt=station=>wetGrip(sim,wheel,path.get(Math.floor(station/path.step)),0,wheel.offset,station,sim.speed,0)
      let maximum=0,location=0
      for(let station=0;station<track.length;station+=2){
        gripAt(station)
        if(wheel.hydro>maximum){maximum=wheel.hydro;location=station}
      }
      const label=`${track.id} side ${wheel.side} water lift ${maximum}`
      assert(maximum>0.1,label)
      const road={settings:sim.settings,wheels:[wheel],speed:sim.speed,path}
      gripAt(location)
      const signal=drivingPulse(road,{},0,1)
      assert.equal(signal?.source,'水膜',label)
      assert.equal(signal.duration,94,label)
      for(const wait of [60,61]){
        const state={pending:true}
        gripAt(location)
        assert.equal(drivingPulse(road,state,0,1),null,label)
        state.pending=false;wheel.hydro=0
        assert.deepEqual(drivingPulse(road,state,wait,1),wait===60?signal:null,label)
      }
      for(const mode of ['dry','airborne','surface','invalid']){
        const state={pending:true}
        gripAt(location)
        assert.equal(drivingPulse(road,state,0,1),null,label)
        state.pending=false
        if(mode==='dry')sim.settings.wet=false
        if(mode==='airborne')wheel.airborne=true
        if(mode==='surface')wheel.looseShare=1
        if(mode==='invalid')wheel.hydro=NaN
        const pulse=drivingPulse(road,state,25,1)
        if(mode!=='surface'||!track.city)assert.notEqual(pulse?.source,'水膜',`${label} ${mode}`)
        sim.settings.wet=true;wheel.airborne=false;wheel.looseShare=0
      }
      wheel.hydro=0
    }
  }
  console.log(`Peak water lift retention, timing and cancellation passed on ${tracks.length} tracks for both GT3 RS front wheels`)
  const roadActuator=pad.vibrationActuator
  for(const wait of [60,61])for(const age of [0,25,50])for(const mode of ['steady','dry','airborne','invalid','gravel','city','left','right','both','lighter']){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      sent.push([type,settings.duration]);return new Promise(resolve=>{refuse=resolve})
    },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
    const wheel={side:-1,load:3000,staticLoad:3000,hydro:0},other={...wheel,side:1}
    const sim={started:true,speed:55,clock:0,wheels:[wheel,other],settings:{wet:true},path:{track:{city:mode==='city'}}}
    const start=Math.ceil(now)+200
    await frame(start,sim)
    const signal=start+20
    wheel.hydro=0.48;now=signal+age;sim.clock=0.02
    if(['left','right','both','lighter'].includes(mode))other.hydro=mode==='lighter'?0.22:0.48
    if(age){sampleRoadFeedback(sim,age/1000);wheel.hydro=other.hydro=0;sim.clock+=age/1000}
    poll(()=>{});feedback(sim)
    assert.deepEqual(sent,[['dual-rumble',94]])
    if(mode==='dry')sim.settings.wet=false
    if(['airborne','left','both','lighter'].includes(mode))wheel.airborne=true
    if(mode==='right'||mode==='both')other.airborne=true
    if(mode==='invalid')wheel.hydro=NaN
    if(mode==='gravel'||mode==='city')wheel.looseShare=1
    now=signal+wait;sim.clock+=(wait-age)/1000
    sampleRoadFeedback(sim,0)
    wheel.hydro=other.hydro=0;wheel.airborne=other.airborne=false;wheel.looseShare=0;sim.settings.wet=true
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    const active=wait===60&&['steady','city','left','right'].includes(mode)
    assert.equal(sent.length,active?2:1,`water age ${age} ms wait ${wait} ms ${mode}`)
    if(active)assert.deepEqual(sent[1],['pulse',94])
  }
  console.log('60 water-lift retries require original peak contact, wet surface and valid 60 ms deadlines')
  pad.vibrationActuator=roadActuator
  const bend={...monza.get(0),width:7,curve:0.003}
  const kerbPath={...monza,track:{...monza.track,width:7},get:()=>bend}
  for(const count of [1,6,18])for(const car of cars)for(const index of [0,1,2,3])for(const wet of [false,true]){
    const sim=new Drive(kerbPath,car,{damage:true,wet}),wheel=sim.wheels[index]
    sim.damage.corners=[0,0,0,0];sim.damage.corners[index]=1
    wheel.lostCharge=0.8*wheel.pressureKPa/(wheel.gasTemp+273.15)
    sim.reset(true);sim.speed=21;sim.side=wheel.side*7.73-wheel.offset;sim.started=true
    roadPulses.length=0;now+=160;poll(()=>{},car);feedback(sim)
    now+=count*1000/120;poll(()=>{},car)
    let peak=0
    for(let step=1;step<=count;step++){
      sim.clock=step/120
      contactPatch(sim,1/120,bend,0,0)
      assert(wheel.rimStrikePeak+1e-12>=wheel.rimStrike)
      peak=Math.max(peak,wheel.rimStrikePeak)
      if(step<count)sampleRoadFeedback(sim,(count-step)/120)
    }
    feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    const label=`${car.name} wheel ${index} wet ${wet} ${count} steps`
    assert(peak>0.6,label)
    assert.equal(wheel.rimSoundPeak,peak,label)
    assert.equal(wheel.rimSoundClock,sim.clock,label)
    assert.equal(roadPulses.length,1,label)
    const pulse=roadPulses[0]
    if(count===18)assert.notEqual(pulse.duration,34,label)
    else{
      assert.equal(pulse.duration,34,label)
      assert((pulse.weakMagnitude-pulse.strongMagnitude)*wheel.side>0,label)
    }
  }
  console.log(`Deflated wheel kerb checks passed for ${cars.length*24} dry and wet impacts including 150 ms frames`)
  for(const mode of ['rim','tyre'])for(const sign of [-1,1])for(const speed of [-21,21]){
    const tyre=mode==='tyre'
    const damage=tyre?{pressureLoss:0.84,leakRate:0.03}:{rimDamage:0.85}
    const primary={...damage,rimSpeed:speed,side:sign,load:3000,staticLoad:3000,radius:0.35}
    const secondary={...primary,side:-sign}
    const signal=(first,second)=>drivingPulse({speed,wheels:[first,second]},{},0,1)
    const full=tyre?0.46:0.32,low=tyre?0.09:0.14,duration=tyre?58:36,span=tyre?12:10
    for(let step=0;step<=10;step++){
      const ratio=step/10
      secondary.load=ratio*secondary.staticLoad
      const pulse=signal(primary,secondary)
      assert.deepEqual(pulse,signal(secondary,primary))
      assert.equal(pulse.source,tyre?'轮胎失压':'轮圈受损')
      assert.equal(pulse.duration,duration)
      assert.equal(pulse.simpleDuration??pulse.duration,Math.round(duration+sign*span*(1-ratio)))
      assert.equal(sign<0?pulse.strong:pulse.weak,full)
      assert(Math.abs((sign<0?pulse.weak:pulse.strong)-(low+(full-low)*ratio))<1e-7)
    }
    for(const ignored of [{airborne:true},{load:0},{rimSpeed:0}]){
      const pulse=signal(primary,{...secondary,...ignored})
      assert.equal(pulse.simpleDuration,duration+sign*span)
    }
  }
  console.log('Rim and pressure loss signals follow both wheel loads, side and travel direction across 88 samples')
  for(const tyre of [false,true])for(const side of [-1,1])for(const direction of [-1,1])for(const reverse of [false,true]){
    const issue=tyre?{pressureLoss:0.84,leakRate:0.03}:{rimDamage:0.85}
    const turn=2*Math.PI*direction
    const slow={...issue,rimSpeed:turn*0.35/0.30,side,load:3000,staticLoad:3000,radius:0.35}
    const fast={...slow,rimSpeed:turn*0.35/0.20,side:-side,load:1100}
    const sim={speed:10*direction,wheels:reverse?[fast,slow]:[slow,fast]},state={}
    for(let frame=0;frame<=60;frame++){
      slow.spin=-turn*frame/30;fast.spin=-turn*frame/20
      const pulse=drivingPulse(sim,state,frame*10,1)
      const source=tyre?'轮胎失压':'轮圈受损'
      assert.equal(pulse?.source,frame%30&&frame%20?undefined:source,`${source} at ${frame*10} ms`)
      if(pulse)assert.equal(Math.sign(pulse.weak-pulse.strong),frame%30?-side:side)
    }
  }
  console.log('Damaged wheels follow independent rotation angles over 16 forward and reverse sequences')
  for(const mode of ['speed','angular','interrupted'])for(const direction of [-1,1])for(const side of [-1,1])for(const tyre of [false,true]){
    const issue=tyre?{pressureLoss:.84,leakRate:.033}:{rimDamage:.85}
    const slow={...issue,side,front:true,load:3000,staticLoad:3000,radius:.35,rollingRadius:.33}
    const fast={...slow,side:-side,load:1100,rollingRadius:.31}
    const state={}
    const sample=(wheel,period,frame)=>{
      const rate=direction*2*Math.PI/period
      const item={...wheel,rimSpeed:rate*wheel.rollingRadius}
      if(mode==='angular'){item.rotationRate=rate;item.rimSpeed=direction*6}
      if(mode==='interrupted'&&frame%11>3)item.spin=-rate*frame/100
      return item
    }
    for(let frame=0;frame<=120;frame++){
      const wheels=[sample(slow,.30,frame),sample(fast,.20,frame)]
      if(frame%2)wheels.reverse()
      const sim={speed:10*direction,wheels,clock:frame/100}
      const pulse=drivingPulse(sim,state,frame*10,1)
      const expected=frame%30&&frame%20?undefined:tyre?'轮胎失压':'轮圈受损'
      assert.equal(pulse?.source,expected,`${mode}, ${direction}, ${side}, ${frame}`)
      if(pulse)assert.equal(Math.sign(pulse.weak-pulse.strong),frame%30?-side:side)
    }
  }
  console.log('24 dual-wheel sequences preserve independent periods through missing angles and reordered samples')
  for(const direction of [-1,1])for(const side of [-1,1]){
    const wheel={side,front:true,load:3000,staticLoad:3000,radius:.35,rollingRadius:.33,pressureLoss:.84,leakRate:.033}
    const sim={wheels:[wheel],speed:direction*12},state={}
    const crossings=[]
    for(let frame=0;frame<=100;frame++){
      wheel.rotationRate=direction*2*Math.PI*(3+frame*.04)
      sim.clock=frame/100
      if(drivingPulse(sim,state,10*frame,1))crossings.push(frame)
    }
    assert.deepEqual(crossings,[0,29,50,69,86,100])
    wheel.rotationRate=direction*10*Math.PI
    const signal=changes=>drivingPulse({...sim,wheels:[{...wheel,...changes}]},{},0,1)
    const hard=signal({loadedRadius:.342}),soft=signal({loadedRadius:.315})
    const channel=side<0?'strong':'weak'
    assert(hard[channel]<soft[channel])
    assert.equal(signal({rotationRate:0,rimSpeed:18}),null)
    const phases={}
    const sample=(time,changes={})=>drivingPulse({...sim,clock:time/1000,wheels:[{...wheel,...changes}]},phases,time,1)
    assert.equal(sample(0).source,'轮胎失压')
    assert.equal(sample(210,{airborne:true}),null)
    assert.notEqual(sample(250)?.source,'轮胎失压')
    assert.equal(sample(400).source,'轮胎失压')
    assert.equal(sample(510,{pressureLoss:0}),null)
    assert.equal(sample(520).source,'轮胎失压')
    assert.equal(sample(620,{rimDamage:.6}),null)
  }
  console.log('Loaded sidewall pulses track angular acceleration, air time, repair and combined rim damage')
  for(const tyre of [false,true])for(const side of [-1,1])for(const direction of [-1,1])for(const unloaded of [false,true])for(const turns of [1,2,3]){
    const issue=tyre?{pressureLoss:0.84,leakRate:0.03}:{rimDamage:0.85}
    const wheel={...issue,side,load:3000,staticLoad:3000,radius:0.35,rimSpeed:direction*18,spin:0}
    const period=1000*2*Math.PI*wheel.radius/Math.abs(wheel.rimSpeed)
    const sim={speed:wheel.rimSpeed,wheels:[wheel]},state={}
    const source=tyre?'轮胎失压':'轮圈受损'
    assert.equal(drivingPulse(sim,state,0,1).source,source)
    wheel.airborne=!unloaded;wheel.load=unloaded?0:3000
    for(let turn=1;turn<=turns;turn++){
      wheel.spin=-direction*(turn+0.01)*2*Math.PI
      assert.equal(drivingPulse(sim,state,period*(turn+0.01),1),null)
    }
    wheel.airborne=false;wheel.load=3000
    wheel.spin=-direction*(turns+0.1)*2*Math.PI
    const landing=drivingPulse(sim,state,period*(turns+0.1),1)
    assert.notEqual(landing?.source,source,`${source} repeated an airborne rotation`)
    wheel.spin=-direction*(turns+1)*2*Math.PI
    assert.equal(drivingPulse(sim,state,(turns+1)*period,1)?.source,source)
  }
  console.log('48 unloaded or airborne wheel sequences skip missed damage pulses and retain the next full contact')
  for(const side of [-1,1])for(const direction of [-1,1])for(const tyre of [false,true]){
    const issue=tyre?{pressureLoss:0.84,leakRate:0.03}:{rimDamage:0.85}
    const wheel={...issue,side,spin:0,load:3000,staticLoad:3000,radius:0.35,rimSpeed:direction*(tyre?1.6:4)}
    const state={},sim={speed:wheel.rimSpeed,wheels:[wheel]}
    assert.equal(drivingPulse(sim,state,0,1),null)
    sim.speed=wheel.rimSpeed=direction*7
    wheel.spin=-direction*2
    const pulse=drivingPulse(sim,state,120,1)
    assert.equal(pulse?.source,tyre?'轮胎失压':'轮圈受损')
    assert.equal(drivingPulse(sim,state,240,1),null)
    for(const road of ['grass','runoff'])for(const share of [0,0.25,0.5,0.75,1]){
      const sample={...wheel,rimSpeed:direction*21,road:share?road:'asphalt',gravelShare:road==='runoff'?share:0,looseShare:share,runoffShare:0}
      const measure=damage=>drivingPulse({speed:direction*21,wheels:[sample],settings:{damage}}, {},0,1)
      const surface=measure(true),baseline=measure(false)
      const expected=tyre?0.46*(1-0.65*share):0.32
      const channel=side<0?'strong':'weak'
      assert(Math.abs(surface[channel]-Math.max(expected,baseline?.[channel]||0))<1e-7,`${road} ${share} ${side} ${tyre}`)
    }
  }
  console.log('First perceptible damaged-wheel pulses survive a slow launch and match loose surface damping in 80 samples')
  for(const side of [-1,1])for(const direction of [-1,1])for(const reverse of [false,true])for(const ratio of [0,0.25,0.5,0.75,1]){
    const motion=(delay,update)=>{
      const primary={side,load:3000,staticLoad:3000,flatSpot:1,flatAngle:0,spin:direction*0.1,rimSpeed:direction*12}
      const secondary={...primary,side:-side,load:3000*ratio}
      const state={pending:true},sim={speed:direction*12,wheels:reverse?[secondary,primary]:[primary,secondary]}
      assert.equal(drivingPulse(sim,state,0,1),null)
      primary.spin=secondary.spin=-direction*0.1
      assert.equal(drivingPulse(sim,state,10,1),null)
      Object.assign(primary,update)
      state.pending=false
      const pulse=drivingPulse(sim,state,10+delay,1)
      assert.equal(drivingPulse(sim,state,90,1),null)
      return pulse
    }
    const pulse=motion(10,{})
    assert.equal(pulse?.source,'胎面磨平')
    assert.equal(pulse.duration,28)
    assert.equal(pulse.simpleDuration??pulse.duration,28+8*side*(1-ratio))
    assert.equal(side<0?pulse.strong:pulse.weak,0.37)
    assert(Math.abs((side<0?pulse.weak:pulse.strong)-(0.23+0.14*ratio))<1e-7)
    for(const update of [{airborne:true},{load:0},{spin:-direction*1.8},{rimSpeed:0},{rimSpeed:-direction*12},{flatAngle:0.25}]){
      const partial=motion(28,update)
      if(!ratio)assert.equal(partial,null)
      else{
        assert.equal(partial.simpleDuration,28-8*side)
        assert.equal(Math.max(partial.strong,partial.weak),0.37*ratio)
      }
    }
    assert.equal(motion(29,{}),null)
  }
  console.log('Flat spots preserve the other tyre after a contact disappears across 40 loaded pairs and 240 cancellations')
  for(const strike of [false,true])for(const side of [-1,1])for(const reverse of [false,true])for(const load of [0.25,1])for(let ratio=0;ratio<=100;ratio++){
    const signal=strike?{rimStrikePeak:1}:{curb:1,curbShare:1}
    const primary={...signal,side,load:3000*load,staticLoad:3000}
    const secondary={...primary,side:-side,load:primary.load*ratio/100}
    const wheels=reverse?[secondary,primary]:[primary,secondary]
    const pulse=drivingPulse({speed:25,wheels},{},0,1)
    const bias=side*(1-ratio/100)
    const scale=strike?Math.sqrt(load):0.69*load
    const peak=strike?0.94:0.79,opposite=strike?0.28:0.31
    assert.equal(pulse.source,strike?'轮圈冲击':'路肩')
    assert.equal(pulse.simpleDuration??pulse.duration,Math.round(strike?34+12*bias:54+19*bias))
    assert(Math.abs((side<0?pulse.strong:pulse.weak)-peak*scale)<1e-7)
    assert(Math.abs((side<0?pulse.weak:pulse.strong)-(opposite+(peak-opposite)*ratio/100)*scale)<1e-7)
  }
  console.log('Grip intensity and single motor timing follow 1616 weighted kerb and rim contact pairs on either side')

  for(const side of [-1,1])for(const closing of [1.5,3.2,11])for(let count=1;count<=6;count++){
    const sim=new Drive(monza,gt3,{assist:false,stability:true,wet:false,damage:true})
    const {margin}=wallClearance(monza,gt3,sim.index,0,side,0)
    const distance=side*(margin-0.003)-sim.side
    sim.x+=distance*sim.road.rx;sim.z+=distance*sim.road.rz
    sim.started=true;sim.speed=15;sim.lat=side*closing
    roadPulses.length=0;now+=160;poll(()=>{},gt3);feedback(sim)
    let peak=0
    for(let frame=0;frame<3;frame++){
      now+=count*1000/120
      const input=poll(()=>{},gt3)
      for(let step=1;step<=count;step++){
        sim.tick(1/120,input);keys.consumeHandbrake(input)
        peak=Math.max(peak,sim.impact)
        if(step<count)sampleRoadFeedback(sim,(count-step)/120)
      }
      feedback(sim);await new Promise(resolve=>setImmediate(resolve))
    }
    const label=`Monza wall ${side} ${closing} m/s at ${120/count} Hz`
    assert(peak>0.08,label)
    assert.equal(roadPulses.length,1,label)
    assert.equal(roadPulses[0].duration,110,label)
    const {strongMagnitude,weakMagnitude}=roadPulses[0]
    assert(Math.abs(Math.max(strongMagnitude,weakMagnitude)-peak*0.75)<=Number.EPSILON,label)
    assert((weakMagnitude-strongMagnitude)*side>peak*0.25,label)
  }
  console.log('GT3 RS wall impact peaks and directions match across 36 combinations of sides, speeds and render rates')

  const {scrapeContact}=await import('./scrape.js')
  const cities=tracks.filter(track=>track.city)
  for(const track of cities){
    const path=route(track)
    for(const sign of [-1,1])for(const wet of [false,true])for(const approaching of [true,false]){
      let baseline
      for(let count=1;count<=6;count++){
        const sim=new Drive(path,gt3,{assist:false,stability:true,wet,damage:true})
        const {margin}=wallClearance(path,gt3,sim.index,0,sign,0)
        const distance=sign*(margin-0.025)-sim.side
        sim.x+=distance*sim.road.rx;sim.z+=distance*sim.road.rz
        sim.started=true;sim.speed=53;sim.lat=sign*(approaching?1.5:-5)
        roadPulses.length=0;now+=160;poll(()=>{},gt3);feedback(sim)
        now+=count*1000/120
        const input=poll(()=>{},gt3)
        const label=`${track.id} GT3 RS scrape ${sign} wet ${wet} approaching ${approaching} ${120/count} Hz`
        for(let step=1;step<=count;step++){
          if(step===2)sim.lat=-sign*5
          sim.tick(1/120,input);keys.consumeHandbrake(input,sim.lastPaddle)
          assert.equal(Boolean(scrapeContact(sim)),approaching&&step===1,label)
          assert.equal(sim.impact,0,label)
          if(step<count)sampleRoadFeedback(sim,(count-step)/120)
        }
        feedback(sim);await new Promise(resolve=>setImmediate(resolve))
        if(!approaching){assert(roadPulses.every(request=>request.duration!==61),label);continue}
        assert.equal(roadPulses.length,1,label)
        const {duration,strongMagnitude,weakMagnitude}=roadPulses[0]
        assert.equal(duration,61,label)
        assert((weakMagnitude-strongMagnitude)*sign>0,label)
        const dominant=Math.max(strongMagnitude,weakMagnitude)
        baseline??=dominant
        assert.equal(dominant,baseline,label)
      }
    }
  }
  console.log(`GT3 RS single-step wall grazes retained and false scrapes on departure excluded across ${cities.length*48} dry and wet street circuit runs`)

  const paddedMonza=route(monza.track)
  for(let index=-5;index<=5;index++){
    const point=paddedMonza.get(index)
    point.wallInsetLeft=(point.railInsetLeft??0)+0.57
  }
  for(const side of [-1,1])for(const damage of [false,true])for(const lap of [0,1]){
    const sim=new Drive(paddedMonza,gt3,{assist:false,stability:true,wet:false,damage})
    sim.totalIndex=lap*paddedMonza.count;sim.reset(true)
    const {margin}=wallClearance(paddedMonza,gt3,sim.index,0,side,0)
    const distance=side*(margin-0.003)-sim.side
    sim.x+=distance*sim.road.rx;sim.z+=distance*sim.road.rz
    sim.started=true;sim.speed=15;sim.lat=side*6
    sim.tick(1/120,poll(()=>{},gt3))
    const pulse=drivingPulse(sim,{},now,1)
    const label=`GT3 RS barrier ${side} lap ${lap} damage ${damage}`
    assert.equal(pulse.source,side<0?'左侧缓冲墙碰撞':'右侧碰撞',label)
    assert.equal(pulse.duration,side<0?146:110,label)
    assert(Math.abs(Math.max(pulse.strong,pulse.weak)-sim.impact*(side<0?0.68:1))<1e-6,label)
  }
  console.log('Monza test barrier distinguishes left padding and right hard wall at the lap boundary')

  const hit=(right,speed=9,wall=false,clock=2)=>({right,speed,wall,clock})
  const sidePulse=(contact,priorContacts=[])=>drivingPulse({speed:20,clock:2,impact:0.6,car:{width:2},damage:{contact,priorContacts}}, {},0,1)
  const left=sidePulse(hit(-1)),right=sidePulse(hit(1))
  assert.equal(left.strong,right.weak);assert.equal(left.weak,right.strong)
  assert(left.strong>left.weak&&left.simpleDuration<110&&right.simpleDuration>110)
  assert.deepEqual(sidePulse(hit(1,6,true)),right)
  assert.deepEqual(sidePulse(hit(-1,1,true),[{contact:hit(1)}]),right)
  const center=sidePulse(hit(0))
  assert.deepEqual(sidePulse(hit(1,9,false,1.8)),center)
  assert.deepEqual(sidePulse(hit(1,1)),center)
  assert.deepEqual(sidePulse(hit(NaN)),center)
  for(const side of [-1,1]){
    const state={pending:true}
    const contact={...hit(side,6,true),pose:{wallStation:-0.1,side:-1}}
    const sim={path:paddedMonza,speed:20,clock:2,impact:0.6,car:{width:2},damage:{contact:hit(1,1),priorContacts:[{contact}]}}
    assert.equal(drivingPulse(sim,state,0,1),null)
    state.pending=false;sim.impact=0;sim.clock+=0.1;contact.pose.side=1
    const pulse=drivingPulse(sim,state,100,1)
    assert.equal(pulse.source,side<0?'左侧缓冲墙碰撞':'右侧缓冲墙碰撞')
    assert.equal(pulse.simpleDuration,side<0?120:172)
    assert.equal(Math.max(pulse.strong,pulse.weak),0.6*0.68)
  }
  for(const first of [-1,1])for(const stronger of [false,true]){
    const state={pending:true}
    const send=(side,clock,impact)=>drivingPulse({speed:20,clock,impact,car:{width:2},damage:{contact:hit(side,impact*10,true,clock)}},state,clock*1000,1)
    assert.equal(send(first,1,0.6),null)
    assert.equal(send(first,1.1,0.3),null)
    assert.equal(send(-first,1.15,stronger?0.8:0.5),null)
    state.pending=false
    const queued=send(0,1.2,0)
    const expected=stronger?-first:first
    assert.equal(queued.source,expected<0?'左侧碰撞':'右侧碰撞')
    assert.equal(Math.max(queued.strong,queued.weak),stronger?0.8:0.6)
  }
  console.log('Wall and vehicle impacts use the matching contact at the current physics step')

  for(const sign of [-1,1])for(const padding of [-1,1])for(const latency of [0,80,250])for(const simple of [false,true]){
    const sent=[]
    let refuse
    const primary={effects:['dual-rumble'],playEffect(){return new Promise(resolve=>{refuse=resolve})}}
    const secondary=simple?{async pulse(level,duration){sent.push(duration);return true}}:
      {effects:['dual-rumble'],async playEffect(type,settings){sent.push(settings.duration);return 'complete'}}
    pad.vibrationActuator=latency?primary:secondary
    pad.hapticActuators=latency?[secondary]:[]
    const contact={...hit(sign,6,true),pose:{wallStation:-0.1,side:padding}}
    const sim={started:true,path:paddedMonza,speed:20,clock:2,impact:0.6,car:{width:2},damage:{contact},wheels:[{abs:true}]}
    now+=400;poll(()=>{});feedback(sim)
    const start=now
    if(latency){now+=latency;refuse('not-supported')}
    await new Promise(resolve=>setImmediate(resolve))
    const duration=(padding<0?146:110)+(simple?sign*26:0)
    const cutoff=Math.max(155,latency+duration)
    assert.deepEqual(sent,[duration])
    sim.impact=0;sim.clock+=0.01
    pad.vibrationActuator=secondary;pad.hapticActuators=[]
    now=start+cutoff-1;poll(()=>{});feedback(sim)
    assert.deepEqual(sent,[duration],`collision cut short ${sign} ${padding} ${latency} ${simple}`)
    now++;sim.clock+=0.001;poll(()=>{});feedback(sim)
    assert.deepEqual(sent,[duration,45])
    await new Promise(resolve=>setImmediate(resolve))
  }
  console.log('All 24 directional collision requests finish before ABS restarts, including late single-motor fallback')

  const singleMotor=[]
  pad.vibrationActuator={async pulse(level,duration){singleMotor.push({level,duration});return true}}
  for(const side of [-1,1])for(const wheelLoad of [1,0.25])for(const opposing of [0,0.5,1]){
    const wheels=[{side,load:3000*wheelLoad,staticLoad:3000,rimStrikePeak:1},{side:-side,rimStrikePeak:opposing*wheelLoad}]
    const sim={started:true,speed:21,clock:1,wheels}
    singleMotor.length=0;now+=160;poll(()=>{});feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(singleMotor.length,1)
    assert.equal(singleMotor[0].duration,Math.round(34+12*side*(1-opposing)))
    if(opposing===0)assert.equal(singleMotor[0].level,0.75*0.94*Math.sqrt(wheelLoad))
  }
  console.log('Single motor rim strikes follow the loaded side from 22 to 46 ms')
  for(const tyre of [false,true])for(const side of [-1,1])for(const opposing of [0,0.5,1]){
    const damage=tyre?{pressureLoss:0.84,leakRate:0.03}:{rimDamage:0.85}
    const primary={...damage,side,load:3000,staticLoad:3000,rimSpeed:21,radius:0.35}
    const wheels=[primary,{...primary,side:-side,load:3000*opposing}]
    singleMotor.length=0;now+=160;poll(()=>{});feedback({started:true,speed:21,clock:1,wheels})
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(singleMotor.length,1)
    assert.equal(singleMotor[0].duration,(tyre?58:36)+(tyre?12:10)*side*(1-opposing))
    assert.equal(singleMotor[0].level,0.75*(tyre?0.46:0.32))
  }
  console.log('Single motor pulses distinguish damaged rims and deflating tyres on both sides')
  for(const side of [-1,1])for(const direction of [-1,1])for(const opposing of [0,0.5,1]){
    const primary={side,flatSpot:1,flatAngle:0,spin:direction*0.1,rimSpeed:direction*12,load:3000,staticLoad:3000}
    const secondary={...primary,side:-side,load:3000*opposing}
    const sim={started:true,speed:direction*12,clock:1,wheels:[primary,secondary]}
    singleMotor.length=0;now+=160;poll(()=>{});feedback(sim)
    primary.spin=secondary.spin=-direction*0.1
    now+=10;sim.clock+=0.01;poll(()=>{});feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(singleMotor.length,1)
    assert.equal(singleMotor[0].duration,28+8*side*(1-opposing))
    assert.equal(singleMotor[0].level,0.75*0.37)
  }
  console.log('Single motor flat spot pulses follow weighted contact from 20 to 36 ms')
  const interruptedContacts=['rolling','landed','unlocked','resumed','regainedGrip']
  for(const side of [-1,1])for(const direction of [-1,1])for(const age of [0,10,25]){
    for(const mode of ['fresh','expired','lifted','stopped','reversed','turned','renewed','disabled','lost','hydroplaning','wet',...interruptedContacts]){
      const sampled=interruptedContacts.includes(mode)
      if(sampled&&28-age<2000/120)continue
      const sent=[]
      let refuse
      pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
        sent.push(['dual',settings.duration])
        if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
        return Promise.resolve('complete')
      },async pulse(value,duration){sent.push(['pulse',duration]);return true}}
      const wheel={side,flatSpot:1,flatAngle:0,spin:direction*0.1,rimSpeed:direction*12,load:3000,staticLoad:3000}
      const sim={started:true,speed:direction*12,clock:1,wheels:[wheel],settings:{wear:true}}
      now+=160;poll(()=>{});feedback(sim)
      now+=10+age;wheel.spin=-direction*0.1;sim.clock+=0.01
      if(age){sampleRoadFeedback(sim,age/1000);sim.clock+=age/1000}
      poll(()=>{});feedback(sim)
      assert.deepEqual(sent,[['dual',28]])
      if(mode==='lifted')wheel.airborne=true
      if(mode==='stopped')wheel.rimSpeed=0
      if(mode==='reversed')wheel.rimSpeed*=-1
      if(mode==='turned')wheel.spin=-direction*1.6
      if(mode==='renewed')wheel.flatAngle=0.05
      if(mode==='disabled')sim.settings.wear=false
      if(mode==='lost')sim.wheels=[]
      if(mode==='hydroplaning')wheel.hydro=1
      if(mode==='wet')wheel.hydro=0.54
      if(sampled){
        now+=28-age;sim.clock+=1/120
        wheel.airborne=mode==='landed'
        if(mode==='regainedGrip')wheel.hydro=1
        if(mode==='unlocked')wheel.rimSpeed=0
        if(mode==='resumed')wheel.rimSpeed*=-1
        sampleRoadFeedback(sim,1/120)
        wheel.airborne=false;wheel.hydro=0;wheel.rimSpeed=direction*12;sim.clock+=1/120
        poll(()=>{});feedback(sim)
      }else now+=28-age+Number(mode==='expired')
      refuse('not-supported')
      await new Promise(resolve=>setImmediate(resolve))
      const expected=mode==='fresh'||mode==='rolling'||mode==='wet'?[['dual',28],['pulse',28+8*side]]:[['dual',28]]
      assert.deepEqual(sent,expected,`${mode} ${age} ms before first attempt`)
      now+=10;sim.clock+=0.01;sim.impact=0.9
      poll(()=>{});feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
      assert.deepEqual(sent.at(-1),['dual',110])
    }
  }
  console.log('Flat spot retries respect contact interruptions, original deadline and quarter-turn limit across 172 driver delays')
  pad.vibrationActuator={async pulse(level,duration){singleMotor.push({level,duration});return true}}
  for(const car of cars)for(const side of [-1,1])for(const damage of [false,true]){
    const sim=new Drive(monza,car,{race:true,wet:false,damage})
    sim.rivals.length=1
    const rival=sim.rivals[0]
    sim.traffic=[rival,sim.player]
    Object.assign(rival,{distance:0,side:side*(car.width-0.04),speed:24,plan:2,target:side*car.width})
    Object.assign(sim,{clock:1,speed:30,lat:side*8,started:true})
    sim.updateOpponents(1/120)
    const label=`${car.name} side ${side} damage ${damage}`
    assert(sim.impact>0.08&&sim.damage.contact.right*side>0,label)
    const pulse=drivingPulse(sim,{},now,0.75)
    assert.equal(pulse.source,side<0?'左侧碰撞':'右侧碰撞',label)
    assert((pulse.weak-pulse.strong)*side>0,label)
    singleMotor.length=0;now+=160;poll(()=>{},car);feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(singleMotor.length,1,label)
    assert.equal(singleMotor[0].duration,side<0?84:136,label)
    assert(Math.abs(singleMotor[0].level-sim.impact*0.75)<1e-6,label)
  }
  console.log(`Directional grip and single motor pulses matched ${cars.length*4} vehicle contacts with damage on and off`)

  for(const car of cars)for(const first of [-1,1])for(const damage of [false,true])for(const strongerFirst of [true,false]){
    const sim=new Drive(monza,car,{race:true,wet:false,damage})
    sim.rivals.length=2
    sim.traffic=[...sim.rivals,sim.player]
    for(const [index,rival] of sim.rivals.entries()){
      const side=index?-first:first
      const approach=index?(strongerFirst?8:15):18
      Object.assign(rival,{distance:0,side:side*(car.width-0.04),speed:60,plan:2,target:side*car.width,sideSpeed:-side*approach})
    }
    Object.assign(sim,{clock:1,speed:60,lat:2*first,started:true})
    sim.updateOpponents(1/120)
    const early=sim.damage.priorContacts.at(-1).contact,late=sim.damage.contact
    const label=`${car.name} simultaneous impacts first ${first} damage ${damage} strongerFirst ${strongerFirst}`
    assert(Math.min(early.speed,late.speed)>=15&&early.right*late.right<0,label)
    assert.equal(early.speed>late.speed,strongerFirst,label)
    const pulse=drivingPulse(sim,{},now,1)
    assert((pulse.weak-pulse.strong)*(strongerFirst?early:late).right>0,label)
    assert.equal(Math.max(pulse.strong,pulse.weak),1,label)
  }
  console.log(`Stronger side selected before clipping grip levels in ${cars.length*8} double impacts`)

  async function queuedCollision(mode,wait){
    const sim={started:true,speed:17,clock:0,impact:0,resetSerial:1,wheels:[]}
    const pulses=[]
    let complete
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      if(!settings.duration)return Promise.resolve('complete')
      pulses.push(settings)
      if(pulses.length===1)return new Promise(resolve=>{complete=resolve})
      return Promise.resolve('complete')
    }}
    now+=160;poll(()=>{});feedback(sim)
    const start=now
    async function render(time){
      now=start+time;sim.clock=time/1000
      poll(()=>{});feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
    }
    sim.impact=0.45;await render(10)
    now=start+60;sim.clock=0.02;sim.impact=0.9
    sim.car=gt3;sim.damage={contact:hit(1,9,true,sim.clock)}
    sampleRoadFeedback(sim,0.04)
    sim.impact=0.78;await render(60)
    assert.equal(pulses.length,1)
    if(mode==='reset')sim.resetSerial++
    if(mode==='pause')nodes.dialog.open=true
    if(mode==='disconnect')pad.connected=false
    sim.impact=0;await render(150)
    nodes.dialog.open=false;pad.connected=true
    complete('complete');await new Promise(resolve=>setImmediate(resolve))
    await render(269)
    assert.equal(pulses.length,1)
    await render(20+wait)
    return pulses.slice(1)
  }
  const delayed=await queuedCollision('active',300)
  assert.equal(delayed.length,1)
  assert.equal(delayed[0].weakMagnitude,0.9*0.75)
  assert(delayed[0].strongMagnitude<delayed[0].weakMagnitude)
  assert.deepEqual(await queuedCollision('active',301),[])
  for(const mode of ['reset','pause','disconnect'])assert.deepEqual(await queuedCollision(mode,260),[],mode)
  console.log('Queued collisions expire from their physics step and clear on reset, pause or disconnect')

  for(const first of [-1,1])for(const fast of [false,true])for(const secondAt of [30,108,145])for(const paused of [false,true]){
    const sent=[]
    let finish
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      if(!settings.duration)return Promise.resolve('complete')
      sent.push(settings)
      if(!fast&&sent.length===1)return new Promise(resolve=>{finish=resolve})
      return Promise.resolve('complete')
    },async reset(){}}
    const sim={speed:20,clock:0,started:true,impact:0.4,car:{width:2},wheels:[],damage:{contact:{...hit(first,4,true,0),pose:{wallStation:-0.1,side:-1}}},path:paddedMonza}
    now+=500;poll(()=>{});feedback(sim);await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent[0].duration,146)
    now+=secondAt;sim.clock=secondAt/1000;sim.impact=0.9;sim.damage.contact=hit(-first,9,true,sim.clock)
    poll(()=>{});feedback(sim)
    if(paused)keys.clearForPause()
    now+=146-secondAt;sim.clock=0.146;sim.impact=0
    finish?.('complete');await new Promise(resolve=>setImmediate(resolve))
    poll(()=>{});feedback(sim)
    now+=113;sim.clock=0.259;poll(()=>{});feedback(sim)
    assert.equal(sent.length,1)
    now++;sim.clock=0.260;poll(()=>{});feedback(sim)
    assert.equal(sent.length,paused?1:2,`fast ${fast} second collision at ${secondAt} ms paused ${paused}`)
    if(!paused){
      assert.equal(sent[1].duration,110)
      assert((sent[1].strongMagnitude-sent[1].weakMagnitude)*first>0)
    }
    await new Promise(resolve=>setImmediate(resolve))
  }
  console.log('24 successive wall-hit pairs preserve the second contact independently of motor acknowledgement timing')

  for(const first of [-1,1])for(const wall of [false,true])for(const reverseRoad of [false,true])for(const speed of [0,18]){
    for(const event of ['opposite','saturated','same','central','stale','light','repeated']){
      const state={reverseRoad}
      const sim={speed,clock:0,car:{width:2},damage:{contact:hit(first,12,true,0)},impact:1}
      const original=drivingPulse(sim,state,0,1)
      const expected=event==='saturated'?1:event==='light'?0.08:0.36
      const side=event==='same'?first:event==='central'?0.3*first:-first
      sim.clock=event==='repeated'?0:0.012
      sim.impact=Math.max(expected,1-sim.clock*3)
      sim.damage.contact=hit(side,expected*(wall?10:15),wall,event==='stale'?0:sim.clock)
      assert.equal(drivingPulse(sim,state,12,1),null)
      sim.clock=0.26;sim.impact=0.22
      const pulse=drivingPulse(sim,state,260,1)
      const label=`${first} ${wall} ${reverseRoad} ${speed} ${event}`
      if(event==='opposite'||event==='saturated'){
        assert.equal(pulse?.source,first<0?'右侧碰撞':'左侧碰撞',label)
        assert((pulse.strong-pulse.weak)*(original.strong-original.weak)<0,label)
        assert(Math.abs(Math.max(pulse.strong,pulse.weak)-expected)<1e-8,label)
      }else assert.equal(pulse,null,label)
      sim.clock=0.4;sim.impact=0
      assert.equal(drivingPulse(sim,state,400,1),null,label)
    }
  }
  console.log('112 successive impacts preserve opposite-side contact energy beneath a fading or saturated impact')
  for(const first of [-1,1])for(const firstHeavy of [false,true])for(const intermediate of [false,true])for(const speed of [0,18]){
    const sent=[]
    pad.vibrationActuator={effects:['dual-rumble'],async playEffect(type,settings){if(settings.duration)sent.push(settings);return 'complete'}}
    const sim={speed,clock:0,started:true,impact:0,car:{width:2},wheels:[],damage:{}}
    now+=500;poll(()=>{});feedback(sim)
    now+=25
    sim.clock=0.01;sim.impact=1;sim.damage.contact=hit(first,firstHeavy?20:11,true,sim.clock)
    if(intermediate){
      sampleRoadFeedback(sim,0.015)
      sim.clock=0.02;sim.damage.contact=hit(-first,firstHeavy?17:30,false,sim.clock)
      sampleRoadFeedback(sim,0.005)
    }else{
      const state={pending:true}
      drivingPulse(sim,state,now,1)
      sim.clock=0.02;sim.damage.contact=hit(-first,firstHeavy?17:30,false,sim.clock)
      drivingPulse(sim,state,now+10,1)
      sim.clock=0.025;state.pending=false
      const pulse=drivingPulse(sim,state,now+15,1)
      assert((pulse.weak-pulse.strong)*(firstHeavy?first:-first)>0)
      continue
    }
    sim.clock=0.025;sim.impact=0.985
    poll(()=>{});feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,1)
    assert((sent[0].weakMagnitude-sent[0].strongMagnitude)*(firstHeavy?first:-first)>0)
  }
  console.log('16 saturated wall and vehicle pairs preserve the stronger side across physics substeps and pending requests')

  for(const mode of ['dual','single','trigger'])for(const delay of [16,60,120,121]){
    const sent=[]
    let decline
    const primary=mode==='trigger'?'trigger-rumble':'dual-rumble'
    pad.vibrationActuator={effects:[primary],playEffect(type,settings){
      sent.push([type,settings.duration])
      if(sent.length===1)return new Promise(resolve=>{decline=resolve})
      return Promise.resolve('not-supported')
    }}
    pad.hapticActuators=[mode==='single'?{async pulse(value,duration){sent.push(['pulse',duration]);return true}}:
      {effects:['dual-rumble'],async playEffect(type,settings){sent.push(['backup',settings.duration]);return 'complete'}}]
    pad.buttons[6].value=mode==='trigger'?1:0
    const wheel={load:3000,staticLoad:3000,abs:mode==='trigger',curbPeak:mode==='trigger'?0:1}
    const sim={started:true,clock:0,speed:20,brake:pad.buttons[6].value,wheels:[wheel],impact:0}
    now+=160;poll(()=>{});feedback(sim)
    const start=now
    assert.deepEqual(sent,[[primary,mode==='trigger'?45:54]])
    sim.impact=0.8;sim.clock=0.01;now+=10;wheel.abs=false
    poll(()=>{});feedback(sim)
    now=start+delay;decline('not-supported')
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,1,`${mode} fallback replayed a road signal after collision at ${delay} ms`)
    now+=10;sim.clock+=0.01;sim.impact=0
    poll(()=>{});feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(sent.at(-1),[mode==='single'?'pulse':'backup',110])
    assert(sent.slice(1).every(([,duration])=>duration===110))
  }
  pad.buttons[6].value=0;pad.hapticActuators=[]
  console.log('A queued impact supersedes a rejected kerb or ABS request before any fallback motor starts')

  for(const delay of [300,301,600]){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      sent.push(['dual',settings.duration])
      if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
    const sim={clock:0,speed:18,started:true,impact:0.7,wheels:[]}
    now+=160;poll(()=>{});feedback(sim)
    const start=now
    for(let elapsed=100;elapsed<delay;elapsed+=100){
      now=start+elapsed;sim.clock=elapsed/1000;sim.impact=Math.max(0,0.7-sim.clock*3)
      poll(()=>{});feedback(sim)
    }
    now=start+delay;refuse('not-supported')
    await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(sent,delay===300?[['dual',110],['pulse',110]]:[['dual',110]])
    now+=20;sim.clock=(delay+20)/1000;sim.impact=0.8
    poll(()=>{});feedback(sim)
    assert.deepEqual(sent.at(-1),['dual',110])
    assert.equal(sent.length,delay===300?3:2)
    await new Promise(resolve=>setImmediate(resolve))
  }
  console.log('A delayed driver rejection never repeats an expired collision or suppresses a fresh one')

  for(const delay of [120,121,600])for(const pedal of [6,7]){
    let refuse
    const sent=[]
    pad.buttons[pedal].value=0.8
    pad.vibrationActuator={effects:['trigger-rumble','dual-rumble'],playEffect(type,settings){
      sent.push([type,settings.duration])
      if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    }}
    const wheel={load:3000,staticLoad:3000,abs:pedal===6,tc:pedal===7}
    const sim={speed:20,brake:pedal===6?0.8:0,throttle:pedal===7?0.8:0,started:true,clock:0,wheels:[wheel]}
    now+=160;poll(()=>{});feedback(sim)
    const start=now
    assert.equal(sent[0][0],'trigger-rumble')
    wheel.abs=wheel.tc=false
    pad.buttons[pedal].value=0
    for(let elapsed=60;elapsed<delay;elapsed+=60){
      now=start+elapsed;sim.clock=elapsed/1000;poll(()=>{});feedback(sim)
    }
    now=start+delay;refuse('not-supported')
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,delay===120?2:1)
    if(delay===120)assert.deepEqual(sent[1],['dual-rumble',sent[0][1]])
    now+=20;sim.clock=(delay+20)/1000;sim.impact=0.9
    poll(()=>{});feedback(sim)
    await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(sent.at(-1),['dual-rumble',110])
  }
  console.log('ABS and TC fallback stop after 120 ms while fresh collision requests continue')

  const {brakeSystem,brakeCapacity}=await import('./brakes.js')
  const brakes=brakeSystem(cars[0])
  const disc=wet=>{
    const wheel={load:3000,staticLoad:3000,brakeTemp:wet?50:brakes.fade+brakes.range,rotorFilm:wet?0.5:0}
    wheel.brakeEfficiency=brakeCapacity(brakes,wheel)
    return wheel
  }
  for(const wet of [false,true])for(const restore of [false,true]){
    for(const mode of ['steady','lighter','released','recovered','switched','slow','airborne','abs']){
      const sent=[]
      let refuse
      pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
        sent.push(['dual',settings.duration])
        if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
        return Promise.resolve('complete')
      },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
      const wheel=disc(wet),duration=wet?37:91
      const sim={clock:0,speed:24,brake:0.6,started:true,wheels:[wheel],setup:{brakes}}
      now+=160;poll(()=>{});feedback(sim)
      assert.deepEqual(sent,[['dual',duration]])
      if(mode==='lighter')sim.brake=0.4
      if(mode==='released')sim.brake=0
      if(mode==='recovered')Object.assign(wheel,{rotorFilm:0,brakeEfficiency:1,brakeTemp:110})
      if(mode==='switched')Object.assign(wheel,disc(!wet))
      if(mode==='slow')sim.speed=4
      if(mode==='airborne')wheel.airborne=true
      if(mode==='abs')wheel.abs=true
      now+=1000/60;sim.clock+=1/120
      if(restore){
        sampleRoadFeedback(sim,1/120)
        Object.assign(wheel,disc(wet),{airborne:false,abs:false});sim.speed=24;sim.brake=0.6;sim.clock+=1/120
        poll(()=>{});feedback(sim)
      }
      refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
      const valid=mode==='steady'||mode==='lighter'
      assert.equal(sent.length,valid?2:1,`wet ${wet} ${mode} restore ${restore}`)
      if(valid)assert.deepEqual(sent[1],['pulse',duration])
    }
  }
  console.log('Brake film and fade retries check pedal, speed, assistance and disc recovery across 32 driver delays')
  for(const restore of [false,true])for(const mode of ['steady','lighter','ended','released','disabled','slow','reversing','airborne','abs','locked']){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      sent.push(['dual',settings.duration])
      if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
    const wheel={load:3000,staticLoad:3000,stabilityRelease:0.32},other={load:3000,staticLoad:3000}
    const sim={clock:0,speed:24,brake:0.6,started:true,wheels:[wheel,other],settings:{stability:true}}
    now+=160;poll(()=>{});feedback(sim)
    assert.deepEqual(sent,[['dual',30]])
    if(mode==='lighter')sim.brake=0.4
    if(mode==='ended')wheel.stabilityRelease=0
    if(mode==='released')sim.brake=0
    if(mode==='disabled')sim.settings.stability=false
    if(mode==='slow')sim.speed=4
    if(mode==='reversing')sim.reversing=true
    if(mode==='airborne')wheel.airborne=true
    if(mode==='abs')other.abs=true
    if(mode==='locked')other.slipRatio=-0.98
    now+=1000/60;sim.clock+=1/120
    if(restore){
      sampleRoadFeedback(sim,1/120)
      Object.assign(wheel,{airborne:false,stabilityRelease:0.32});Object.assign(other,{abs:false,slipRatio:0})
      Object.assign(sim,{speed:24,brake:0.6,reversing:false});sim.settings.stability=true;sim.clock+=1/120
      poll(()=>{});feedback(sim)
    }
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    const valid=mode==='steady'||mode==='lighter'||mode==='ended'
    assert.equal(sent.length,valid?2:1,`stability ${mode} restore ${restore}`)
    if(valid)assert.deepEqual(sent[1],['pulse',30])
    if(mode==='abs'||mode==='locked'){
      other.abs=mode==='abs';other.slipRatio=mode==='locked'?-0.98:0
      now+=1000/60;sim.clock+=1/60
      poll(()=>{});feedback(sim);await new Promise(resolve=>setImmediate(resolve))
      assert.deepEqual(sent[1],['dual',mode==='abs'?45:85],`stability priority ${mode} restore ${restore}`)
    }
  }
  console.log('Stability retries cancel interrupted braking, unloaded wheels, lock and ABS across 20 driver delays')
  for(const coast of [false,true])for(const age of [0,25,45])for(const mode of ['held','expire','airborne','release','abs','hand','slow','turn','counter']){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      sent.push([type,settings.duration])
      if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
    pad.buttons[6].value=coast?0:0.8;pad.buttons[7].value=coast?0.8:0
    const speed=coast?-20:20
    const wheel={front:false,load:3000,staticLoad:3000,hubSpeed:speed,slipRatio:0}
    const sim={speed,wheels:[wheel],reverseCoast:coast,brake:0.8,throttle:0,handTravel:0,started:true}
    if(mode==='counter')sim.speed=-speed
    const start=Math.ceil(now)+180
    await frame(start,sim)
    const signal=start+16
    wheel.slipRatio=coast?0.98:-0.98;now=signal+age;sim.clock=signal/1000
    if(age){sampleRoadFeedback(sim,age/1000);wheel.slipRatio=0;sim.clock=now/1000}
    poll(()=>{});feedback(sim)
    const label=`service lock retry ${mode} coast ${coast} age ${age}`
    assert.deepEqual(sent,[['dual-rumble',85]],label)
    wheel.slipRatio=0
    if(mode==='airborne')wheel.airborne=true
    if(mode==='release')sim.brake=0
    if(mode==='abs')wheel.abs=true
    if(mode==='hand')wheel.handLocked=true
    if(mode==='slow')wheel.hubSpeed=coast?-2:2
    if(mode==='turn')wheel.hubSpeed=-speed
    now=signal+(mode==='expire'?51:50);sim.clock=now/1000
    sampleRoadFeedback(sim,0)
    Object.assign(wheel,{airborne:false,handLocked:false,abs:false,hubSpeed:speed});sim.brake=0.8
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    const valid=mode==='held'||mode==='counter'
    assert.equal(sent.length,valid?2:1,label)
    if(valid)assert.deepEqual(sent[1],['pulse',85],label)
    if(mode==='abs'){
      wheel.abs=true
      await frame(now+10,sim)
      assert.deepEqual(sent.at(-1),['dual-rumble',45],label)
    }
  }
  pad.buttons[7].value=0
  console.log('54 service-lock retries honor the 50 ms deadline, wheel direction, driver braking, handbrake and ABS')
  pad.buttons[6].value=0
  for(const direction of [-1,1])for(const age of [0,25,45])for(const mode of ['held','release','brake','expire','airborne','abs','slow','turn','reverse','counter']){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['dual-rumble','trigger-rumble'],playEffect(type,settings){
      sent.push(type==='dual-rumble'?[type,settings.duration]:[type,settings.duration,settings.leftTrigger,settings.rightTrigger])
      if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    }}
    const speed=direction*23
    const wheel={front:false,load:3000,staticLoad:3000,hubSpeed:speed,rimSpeed:speed}
    const sim={speed:mode==='counter'?-speed:speed,wheels:[wheel],reversing:direction<0,brake:0,throttle:0,handTravel:0,started:true}
    const signal=Math.ceil(now)+200
    await frame(signal-16,sim)
    const release=()=>{wheel.handLocked=false;wheel.rimSpeed=speed;sim.handTravel=0}
    wheel.handLocked=true;wheel.rimSpeed=0;sim.handTravel=1
    now=signal+age;sim.clock=signal/1000
    if(age){sampleRoadFeedback(sim,age/1000);if(mode!=='held')release();sim.clock=now/1000}
    poll(()=>{});feedback(sim)
    const label=`handbrake retry ${mode} direction ${direction} age ${age}`
    assert.deepEqual(sent,[['dual-rumble',85]],label)
    if(mode!=='held')release()
    if(mode==='brake')sim.brake=0.6
    if(mode==='airborne')wheel.airborne=true
    if(mode==='abs')wheel.abs=true
    if(mode==='slow')wheel.hubSpeed=direction*2
    if(mode==='turn')wheel.hubSpeed=-speed
    if(mode==='reverse')sim.reversing=!sim.reversing
    now=signal+(mode==='expire'?51:50);sim.clock=now/1000
    sampleRoadFeedback(sim,0)
    Object.assign(wheel,{airborne:false,abs:false,hubSpeed:speed});sim.reversing=direction<0
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    const valid=['held','release','brake','counter'].includes(mode)
    assert.equal(sent.length,valid?2:1,label)
    if(valid)assert.deepEqual(sent[1],['trigger-rumble',85,0,0],label)
  }
  console.log('60 rear-lock retries preserve a brief handbrake tap for 50 ms without activating pedal motors')
  for(const source of ['hand','foot','stability','water'])for(const route of ['pulse','dual-rumble','trigger-rumble'])for(const mode of ['light','restored','pair','lost','both','steady']){
    const sent=[]
    let refuse
    const brake=source==='foot'||source==='stability'?1:0
    const initial=brake?'trigger-rumble':'dual-rumble'
    pad.buttons[6].value=brake
    pad.vibrationActuator={effects:[initial],playEffect(type,settings){
      sent.push(settings)
      return new Promise(resolve=>{refuse=resolve})
    }}
    pad.hapticActuators=[route==='pulse'?{async pulse(level,duration){sent.push({level,duration});return true}}:
      {effects:[route],async playEffect(type,settings){sent.push(settings);return 'complete'}}]
    const wheel={front:false,load:3000,staticLoad:3000,hubSpeed:23,rimSpeed:23}
    if(source==='hand')Object.assign(wheel,{rimSpeed:0,handLocked:true})
    if(source==='foot')wheel.slipRatio=-0.98
    if(source==='stability')wheel.stabilityRelease=0.49
    if(source==='water')wheel.hydro=0.5
    const other={...wheel}
    const pair=['pair','lost','both'].includes(mode)
    const sim={started:true,speed:23,wheels:pair?[wheel,other]:[wheel],brake,handTravel:Number(source==='hand'),settings:{stability:true,wet:true}}
    const label=`${source} ${route} ${mode}`
    now+=180;sim.clock=now/1000;poll(()=>{});feedback(sim)
    assert.equal(sent.length,1,label)
    const first={...sent[0]}
    wheel.load=mode==='steady'?3000:750
    if(mode==='both')other.load=1500
    if(mode==='lost')other.airborne=true
    if(mode==='restored'){
      now+=8;sim.clock+=0.008;sampleRoadFeedback(sim,0)
      wheel.load=3000
    }
    now+=10;refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    const scale=mode==='steady'||mode==='pair'?1:mode==='both'?0.5:0.25
    assert.equal(sent.length,2,label)
    assert.deepEqual(sent[0],first,label)
    const retry=sent[1]
    assert.equal(retry.duration,first.duration,label)
    if(route==='pulse')assert.equal(retry.level,Math.max(first.strongMagnitude,first.weakMagnitude)*scale,label)
    else{
      assert.equal(retry.strongMagnitude,first.strongMagnitude*scale,label)
      assert.equal(retry.weakMagnitude,first.weakMagnitude*scale,label)
      if(route==='trigger-rumble')assert.equal(retry.leftTrigger,(first.leftTrigger||0)*scale,label)
    }
  }
  pad.hapticActuators=[]
  console.log('72 peak retries track remaining contact load on one or two wheels across three motor interfaces')
  pad.buttons[6].value=0.6
  for(const otherLevel of [0.18,0.32,0.42])for(const swap of [false,true])for(const lifted of ['none','first','second','both'])for(const late of [0,1]){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      sent.push(['dual',settings.duration])
      if(sent.length===2)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
    const first={},second={}
    const sim={started:true,speed:22,brake:0.6,impact:0.9,wheels:swap?[second,first]:[first,second],settings:{stability:true}}
    const start=Math.ceil(now)+180
    await frame(start,sim)
    sim.impact=0;first.stabilityRelease=0.32
    await frame(start+115,sim)
    first.stabilityRelease=0;second.stabilityRelease=otherLevel
    await frame(start+135,sim)
    second.stabilityRelease=0
    await frame(start+155,sim)
    assert.deepEqual(sent,[['dual',110],['dual',30]])
    first.airborne=lifted==='first'||lifted==='both'
    second.airborne=lifted==='second'||lifted==='both'
    const firstValid=!first.airborne&&otherLevel<=0.32,secondValid=!second.airborne&&otherLevel>=0.32
    now=start+(secondValid?135:115)+55+late
    const valid=(firstValid||secondValid)&&!late
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,valid?3:2,`stability ${otherLevel} swap ${swap} late ${late} lifted ${lifted}`)
    if(valid)assert.deepEqual(sent.at(-1),['pulse',30])
  }
  pad.buttons[6].value=0
  console.log('Queued stability retries share the strongest recent contact deadline across 48 two-wheel boundaries')
  for(const release of [0,0.079,0.08,0.12]){
    const sent=[]
    pad.vibrationActuator={effects:['dual-rumble'],async playEffect(type,settings){sent.push(settings.duration);return 'complete'}}
    const sim={clock:0,speed:24,brake:0.6,started:true,wheels:[disc(true)],setup:{brakes}}
    now+=160;poll(()=>{});feedback(sim);await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(sent,[37])
    sim.brake=release;sim.clock+=1/120;now+=60
    sampleRoadFeedback(sim,1/120)
    sim.brake=0.6;sim.clock+=1/120;poll(()=>{});feedback(sim);await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(sent,release<0.08?[37,37]:[37],`disc re-arm at ${release}`)
  }
  for(const car of cars){
    const system=brakeSystem(car)
    if(system.warmup){
      const minimum=system.warmup.minimum
      for(const [brakeTemp,rotorFilm,expected] of [[35,0,'制动盘低温'],[35,.02,'制动盘低温'],[35,1,'制动盘水膜'],[minimum,0,undefined]]){
        const wheel={load:3000,staticLoad:3000,brakeTemp,rotorFilm}
        wheel.brakeEfficiency=brakeCapacity(system,wheel)
        const sim={speed:24,brake:.6,wheels:[wheel],setup:{brakes:system}}
        const state={}
        const pulse=drivingPulse(sim,state,0,1)
        assert.equal(pulse?.source,expected,car.name+' brake temperature '+brakeTemp+' film '+rotorFilm)
        if(expected==='制动盘低温')assert.equal(pulse.duration,63)
        if(expected==='制动盘水膜')assert.equal(drivingPulse(sim,state,120,1)?.source,'制动盘低温')
      }
    }
    for(const [heat,film,expected] of [[0.01,0.5,'制动盘水膜'],[1,0.05,'制动热衰减'],[0.01,0.01,undefined]]){
      const wheel={load:3000,staticLoad:3000,brakeTemp:system.fade+heat*system.range,rotorFilm:film}
      wheel.brakeEfficiency=brakeCapacity(system,wheel)
      const pulse=drivingPulse({speed:24,brake:0.6,wheels:[wheel],setup:{brakes:system}},{},0,1)
      assert.equal(pulse?.source,expected,`${car.name} heat ${heat} film ${film}`)
    }
  }
  console.log(`Brake film re-arms below 8% on intermediate steps and mixed wet and thermal losses match ${cars.length} cars`)

  for(const torque of [false,true])for(const sign of [-1,1])for(const restore of [false,true]){
    for(const mode of ['steady','weaker','reversed','released','airborne','stopped','lost','unloaded','otherFront','changedCue','sideways','reverse','reverseCoast','reverseSpeed','finished']){
      const sent=[]
      let refuse
      pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
        sent.push(['dual',settings.duration])
        if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
        return Promise.resolve('complete')
      },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
      const wheel={front:true,load:3000,staticLoad:3000}
      const field=torque?'steeringTorque':'steeringPull',value=sign*(torque?10:0.42)
      const other=torque?'steeringPull':'steeringTorque'
      const sim={clock:0,speed:22,started:true,wheels:[wheel,{front:false,load:3000,staticLoad:3000}],[field]:value}
      now+=160;poll(()=>{});feedback(sim)
      assert.deepEqual(sent,[['dual',torque?32:39]])
      if(mode==='weaker')sim[field]*=0.8
      if(mode==='reversed')sim[field]*=-1
      if(mode==='released')sim[field]=0
      if(mode==='airborne')wheel.airborne=true
      if(mode==='stopped')sim.speed=0
      if(mode==='sideways'){sim.speed=2;sim.lat=17}
      if(mode==='reverse')sim.reversing=true
      if(mode==='reverseCoast')sim.reverseCoast=true
      if(mode==='reverseSpeed')sim.speed=-22
      if(mode==='finished')sim.finished=true
      if(mode==='lost')sim[field]=NaN
      if(mode==='unloaded')wheel.load=0
      if(mode==='otherFront'){wheel.airborne=true;sim.wheels.push({...wheel,airborne:false})}
      if(mode==='changedCue'){sim[field]=0;sim[other]=sign*(torque?0.42:10)}
      now+=1000/60;sim.clock+=1/120
      if(restore){
        sampleRoadFeedback(sim,1/120)
        wheel.airborne=false;wheel.load=3000;sim[field]=value;sim[other]=0;sim.speed=22;sim.clock+=1/120
        sim.reversing=sim.reverseCoast=sim.finished=false;sim.lat=0
        poll(()=>{});feedback(sim)
      }
      refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
      const valid=mode==='steady'||mode==='weaker'||mode==='otherFront'||torque&&['reverse','reverseCoast','reverseSpeed'].includes(mode)
      assert.equal(sent.length,valid?2:1,`${field} ${sign} ${mode} restore ${restore}`)
      if(valid)assert.deepEqual(sent[1],['pulse',torque?32:sign<0?20:50])
      now+=16;sim.clock+=0.016;sim.impact=0.8
      poll(()=>{});feedback(sim);await new Promise(resolve=>setImmediate(resolve))
      assert.deepEqual(sent.at(-1),['dual',110])
    }
  }
  console.log('Directional steering retries discard reversed or interrupted loads across 120 driver delays')

  for(const shift of [false,true])for(const restore of [false,true]){
    const changes=shift?[{gear:4},{gear:2},{speed:4},{speed:-12},{reversing:true}]:[{drsReady:false},{drsRequest:true},{drsRequest:null},{trim:0.2},{settings:{wet:true}},{brake:0.2},{handTravel:0.4}]
    for(const change of [{},...changes]){
      const sent=[]
      let refuse
      pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
        sent.push(['dual',settings.duration])
        if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
        return Promise.resolve('complete')
      },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
      const sim={started:true,speed:55,clock:0,wheels:[],gear:2,throttle:1,setup:{shiftTime:0.083,shiftTorque:0.48},drsReady:false,drsRequest:false,trim:0}
      now+=180;poll(()=>{});feedback(sim)
      now+=16;sim.clock+=0.016
      if(shift)sim.gear=3
      else sim.drsReady=true
      poll(()=>{});feedback(sim)
      assert.deepEqual(sent,[['dual',shift?42:33]])
      const current={...sim}
      Object.assign(sim,change)
      now+=16;sim.clock+=1/120
      if(restore){
        sampleRoadFeedback(sim,1/120)
        Object.assign(sim,current,{clock:current.clock+1/60,reversing:false,settings:{wet:false},brake:0,handTravel:0})
        poll(()=>{});feedback(sim)
      }
      refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
      const valid=!Object.keys(change).length
      assert.equal(sent.length,valid?2:1,`${shift?'shift':'DRS'} ${JSON.stringify(change)} restore ${restore}`)
      if(valid)assert.deepEqual(sent[1],['pulse',shift?42:33])
      now+=16;sim.clock+=0.016;sim.impact=0.8
      poll(()=>{});feedback(sim);await new Promise(resolve=>setImmediate(resolve))
      assert.deepEqual(sent.at(-1),['dual',110])
    }
  }
  console.log('Shift and DRS retries discard outdated or interrupted cues across 28 driver delays')

  for(const shift of [false,true])for(const late of [0,1]){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      sent.push(['dual',settings.duration])
      if(sent.length===2)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
    const sim={started:true,speed:55,impact:0.9,wheels:[],gear:2,throttle:1,setup:{shiftTime:0.083,shiftTorque:0.48},drsReady:false,drsRequest:false,trim:0}
    const start=now+180,signal=start+(shift?80:16),duration=shift?42:33
    await frame(start,sim)
    sim.impact=0
    if(shift)sim.gear=3
    else sim.drsReady=true
    await frame(signal,sim)
    assert.deepEqual(sent,[['dual',110]])
    await frame(start+155,sim)
    assert.deepEqual(sent,[['dual',110],['dual',duration]])
    now=signal+(shift?90:200)+late
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,late?2:3)
    if(!late)assert.deepEqual(sent.at(-1),['pulse',duration])
  }
  console.log('Queued shift and DRS cues share their original time limit across both motor interfaces')
  for(const count of [2,3,4,5,6,18])for(let peak=1;peak<=count;peak++)for(const mode of ['shift','DRS','mirror']){
    const sent=[]
    pad.vibrationActuator={effects:['dual-rumble'],async playEffect(type,command){sent.push(command);return 'complete'}}
    const sim={speed:38,started:true,clock:0,gear:2,throttle:1,wheels:[],setup:{shiftTime:0.083,shiftTorque:0.48},drsReady:false,drsRequest:false,trim:0,damage:{mirrorStrikes:{}}}
    now+=160;poll(()=>{});feedback(sim)
    now+=count*1000/120;poll(()=>{})
    for(let step=1;step<=count;step++){
      sim.clock=step/120
      if(step===peak){
        if(mode==='DRS')sim.drsReady=true
        if(mode==='shift')sim.gear=3
        if(mode==='mirror')sim.damage.mirrorStrikes[-1]={clock:sim.clock,pulse:0.81}
      }
      if(step>peak)sim.throttle=0.18
      if(step<count)sampleRoadFeedback(sim,(count-step)/120)
      assert.equal(sent.length,0)
    }
    feedback(sim);await new Promise(resolve=>setImmediate(resolve))
    const label=`${mode} ${peak}/${count}`
    const expired=mode!=='DRS'&&(count-peak)*1000/120>90
    assert.equal(sent.length,expired?0:1,label)
    if(!expired){
      assert.equal(sent[0].duration,mode==='DRS'?33:mode==='shift'?42:29,label)
      if(mode==='shift')assert(Math.abs(sent[0].strongMagnitude-0.47*0.52*0.75)<1e-8,label)
    }
  }
  console.log('114 shift, DRS and mirror cues use physics-step load and timestamps through 150 ms frames')

  for(const side of [-1,1])for(const reverseRoad of [false,true])for(const delay of [0,16,40,90,91]){
    const strike={clock:1,pulse:0.36}
    const sim={clock:1,speed:24,wheels:[],damage:{mirrorStrikes:{[side]:strike}}}
    const state={pending:true,reverseRoad}
    assert.equal(drivingPulse(sim,state,100,1),null)
    strike.pulse=0.81
    sim.clock+=delay/1000;state.pending=false
    const pulse=drivingPulse(sim,state,100+delay,1)
    if(delay>90)assert.equal(pulse,null)
    else{
      assert.equal(pulse.source,side<0?'左后视镜擦碰':'右后视镜擦碰')
      assert.equal(pulse.duration,29)
      assert.equal(pulse.simpleDuration,29+side*10)
      assert.equal(pulse.strong>pulse.weak,(side<0)!==reverseRoad)
      assert(Math.abs(Math.max(pulse.strong,pulse.weak)-0.42*0.9)<1e-8)
    }
    sim.clock+=0.14
    assert.equal(drivingPulse(sim,state,240+delay,1),null)
    strike.clock=sim.clock
    assert.equal(drivingPulse(sim,state,241+delay,1).duration,29)
  }
  for(const mode of ['collision','both','disabled','old','invalid','stopped']){
    const sim={speed:mode==='stopped'?0:23,wheels:[],clock:1,damage:{mirrorStrikes:{1:{clock:1,pulse:0.5}}}}
    if(mode==='collision')sim.impact=0.8
    if(mode==='both')sim.damage.mirrorStrikes[-1]={clock:1,pulse:0.5}
    if(mode==='disabled')sim.settings={damage:false}
    if(mode==='old')sim.clock=1.2
    if(mode==='invalid')sim.damage.mirrorStrikes[1].pulse=NaN
    const state={},pulse=drivingPulse(sim,state,100,1)
    if(mode==='collision')assert.equal(pulse.source,'碰撞')
    else if(mode==='both'){assert.equal(pulse.source,'后视镜擦碰');assert.equal(pulse.strong,pulse.weak)}
    else if(mode==='stopped')assert.equal(pulse.source,'右后视镜擦碰')
    else assert.equal(pulse,null)
    sim.clock=1.22
    assert.equal(drivingPulse(sim,state,320,1),null)
  }
  console.log('26 mirror strikes preserve side, peak, cooldown and body impact priority')
  for(const side of [-1,1])for(const mode of ['deadline','expired','missing','disabled','opposite','collision','newer']){
    const sent=[]
    let refuse
    pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
      sent.push(['dual',settings.duration])
      if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
      return Promise.resolve('complete')
    },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
    const sim={started:true,speed:35,clock:1,wheels:[],damage:{mirrorStrikes:{[side]:{clock:1,pulse:0.75}}}}
    now+=160;poll(()=>{});feedback(sim)
    assert.deepEqual(sent,[['dual',29]])
    const delay=mode==='deadline'?90:mode==='expired'?91:24
    now+=delay;sim.clock+=delay/1000
    if(mode==='missing')sim.damage={}
    if(mode==='disabled')sim.settings={damage:false}
    if(mode==='opposite')sim.damage.mirrorStrikes[-side]={clock:sim.clock,pulse:0.55}
    if(mode==='newer')sim.damage.mirrorStrikes[side]={clock:sim.clock,pulse:0.96}
    if(mode==='collision')sim.impact=0.9
    poll(()=>{});feedback(sim)
    refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
    assert.equal(sent.length,mode==='deadline'?2:1,`stale mirror ${side} ${mode}`)
    if(mode==='deadline')assert.deepEqual(sent[1],['pulse',29+side*10])
    now+=36;sim.clock+=0.036
    poll(()=>{});feedback(sim);await new Promise(resolve=>setImmediate(resolve))
    if(mode==='collision')assert.deepEqual(sent[1],['dual',110])
    else if(mode==='opposite'||mode==='newer')assert.deepEqual(sent[1],['dual',29])
    else if(mode!=='deadline')assert.equal(sent.length,1)
  }
  console.log('14 mirror retry boundaries discard stale side, damage and impact cues')

  for(const tyre of [false,true])for(const side of [-1,1])for(const sign of [-1,1])for(const restore of [false,true]){
    for(const mode of ['steady','airborne','unloaded','reversed','stopped','disabled','repaired','removed','turned','unrelated','light','slow','barelyDamaged','reduced','shifted','sameSide','estimatedTurn','estimatedPartial','lostSpin','clockRewind']){
      const sent=[]
      let refuse
      pad.vibrationActuator={effects:['dual-rumble'],playEffect(type,settings){
        sent.push(['dual',settings.duration])
        if(sent.length===1)return new Promise(resolve=>{refuse=resolve})
        return Promise.resolve('complete')
      },async pulse(level,duration){sent.push(['pulse',duration]);return true}}
      const issue=tyre?{pressureLoss:0.84,leakRate:0.03}:{rimDamage:0.85}
      const initial={...issue,side,spin:0,airborne:false,load:3000,staticLoad:3000,rimSpeed:sign*21,radius:0.35}
      if(mode.startsWith('estimated'))delete initial.spin
      const wheel={...initial},wheels=[wheel]
      if(mode==='shifted'||mode==='sameSide')wheels.push({...initial,side:mode==='shifted'?-side:side,load:1500})
      if(mode==='unrelated')wheels.push({...initial,side:-side,load:100,rimDamage:0.36,rimSpeed:sign*(tyre?18:2),pressureLoss:tyre?0:0.18,leakRate:0.03})
      const sim={clock:0,speed:sign*21,started:true,wheels,settings:{damage:true}}
      now+=160;poll(()=>{});feedback(sim)
      const duration=tyre?58:36
      assert.deepEqual(sent,[['dual',duration]])
      if(mode==='airborne')wheel.airborne=true
      if(mode==='unloaded')wheel.load=0
      if(mode==='light')wheel.load=30
      if(mode==='slow')wheel.rimSpeed=sign*(tyre?0.71:1.71)*2*Math.PI*wheel.radius
      if(mode==='barelyDamaged')wheel.pressureLoss=wheel.rimDamage=0.121
      if(mode==='reduced')wheel.load=2400
      if(mode==='shifted'||mode==='sameSide'){wheel.load=1500;wheels[1].load=3000}
      if(mode==='reversed')wheel.rimSpeed*=-1
      if(mode==='stopped')wheel.rimSpeed=0
      if(mode==='disabled')sim.settings.damage=false
      if(mode==='repaired')wheel.pressureLoss=wheel.rimDamage=0
      if(mode==='removed')sim.wheels=[]
      if(mode==='turned')wheel.spin=-sign*2*Math.PI
      if(mode==='unrelated')wheels[1].airborne=true
      now+=1000/60;sim.clock+=1/120
      if(mode==='lostSpin')delete wheel.spin
      if(mode==='estimatedTurn'||mode==='lostSpin')sim.clock=2*Math.PI/60
      if(mode==='estimatedPartial')sim.clock=0.08
      if(mode==='clockRewind')sim.clock=-1/120
      if(restore){
        sampleRoadFeedback(sim,1/120)
        Object.assign(wheel,initial);sim.wheels=wheels;sim.settings.damage=true;sim.clock+=1/120
        if(mode==='shifted'||mode==='sameSide')wheels[1].load=1500
        poll(()=>{});feedback(sim)
      }
      refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
      const valid=mode==='steady'||mode==='unrelated'||mode==='reduced'||mode==='sameSide'||mode==='estimatedPartial'
      assert.equal(sent.length,valid?2:1,`tyre ${tyre} ${mode} restore ${restore}`)
      if(valid)assert.deepEqual(sent[1],['pulse',duration+side*(tyre?12:10)])
      now+=16;sim.clock+=0.016;sim.impact=0.8
      poll(()=>{});feedback(sim);await new Promise(resolve=>setImmediate(resolve))
      assert.deepEqual(sent.at(-1),['dual',110])
    }
  }
  console.log('320 damaged rim and deflating tyre retries respect rotation, contact, direction and damage changes')
  for(const type of ['dual-rumble','trigger-rumble','pulse'])for(const mode of ['pending','callback','accepted','cooldown']){
    const label=`${type} ${mode}`
    const session=await import(`./controls.js?motorRollback=${type}-${mode}`)
    const sent=[]
    let resolveOld
    const success=type==='pulse'?true:'complete'
    const send=duration=>{
      sent.push(duration)
      if(mode==='cooldown'&&sent.length<=2)return false
      if(sent.length===1&&(mode==='pending'||mode==='callback'))return new Promise(resolve=>{resolveOld=resolve})
      return success
    }
    pad.vibrationActuator={effects:[type],reset(){sent.push('reset')}}
    if(type==='pulse')pad.vibrationActuator.pulse=(strength,duration)=>send(duration)
    else pad.vibrationActuator.playEffect=(effect,command)=>send(command.duration)
    pad.hapticActuators=[]
    const sim={started:true,clock:0,speed:20,wheels:[{load:100,staticLoad:100,abs:true}]}
    const step=async elapsed=>{
      now+=elapsed;sim.clock+=1/120
      session.poll(()=>{},undefined,1)
      session.feedback(sim)
      await new Promise(resolve=>setImmediate(resolve))
    }
    await step(3000)
    if(mode==='cooldown')await step(750)
    const first=sent[0]
    assert(first>0,label)
    if(mode==='callback'){
      now-=500
      resolveOld(false)
      await new Promise(resolve=>setImmediate(resolve))
      await step(1)
    }else await step(-500)
    if(mode==='pending'){
      resolveOld(false)
      await new Promise(resolve=>setImmediate(resolve))
    }
    assert.deepEqual(sent,mode==='cooldown'?[first,first,first]:[first,'reset',first],label)
  }
  console.log('12 motor clock regressions cancel stale requests and cooldowns while accepting fresh braking pulses')

  if(process.argv.includes('--barriers')){
    const {Scene,Texture}=await import('three')
    const {paddedBarrier}=await import('./surface.js')
    const noop=()=>{},gradient=()=>({addColorStop:noop})
    const createImageData=(width,height)=>({data:new Uint8ClampedArray(width*height*4)})
    const context=new Proxy({createImageData,createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:21})},{get:(object,key)=>object[key]??noop})
    document.createElement=()=>({getContext:()=>context})
    const {vehicle,dispose}=await import('./models.js')
    const {deformation}=await import('./crumple.js')
    const mirrorCar=cars.find(car=>car.id===44)
    const rig=vehicle(mirrorCar,mirrorCar.color,false)
    for(const projected of [false,true])for(const side of [-1,1]){
      const count=100,step=3,track={width:7,id:projected?'US5':'IT',length:count*step}
      const points=Array.from({length:count},(_,index)=>({x:0,y:0,z:-index*step,rx:1,rz:0,yaw:0,grade:0,bank:0,curve:0,width:7,wallInsetLeft:0,wallInsetRight:0,projectWall:projected?side:0}))
      const path={track,points,count,step,get:index=>points[(index%count+count)%count]}
      const sim=new Drive(path,mirrorCar,{damage:true})
      const model=deformation(rig.body,mirrorCar,sim)
      const state={},center=side*(track.width+5.48-mirrorCar.width/2-0.005)
      Object.assign(sim,{x:center,z:-30,index:10,totalIndex:10,speed:33,lat:side*4,clock:1})
      sim.locate()
      assert.equal(sim.damage.total,0)
      assert(!sim.damage.contact)
      const pulse=drivingPulse(sim,state,0,1)
      assert.equal(pulse.source,side<0?'左后视镜擦碰':'右后视镜擦碰')
      assert.equal(pulse.strong>pulse.weak,side<0)
      for(let tick=1;tick<=24;tick++){
        sim.clock=1+tick/120;sim.locate()
        assert(!drivingPulse(sim,state,tick*1000/120,1)?.source.includes('后视镜'))
      }
      sim.x=0;sim.clock=1.25;sim.locate();drivingPulse(sim,state,250,1)
      sim.x=center;sim.clock=1.45;sim.locate()
      assert.equal(drivingPulse(sim,state,450,1)?.source,pulse.source)
      model.restore()
    }
    dispose(rig.root)
    console.log(`${mirrorCar.name} mirror mesh contacts retriggered only after separation on both wall projections`)
    const {trackside}=await import('./trackside.js')
    for(const id of ['US5','US9']){
      const path=route(tracks.find(track=>track.id===id))
      const boards=Array.from({length:id==='US9'?4:5},()=>new Texture())
      trackside(new Scene(),path,{quality:0.8,wet:false},boards)
      let soft=0,hard=0,light=0,clear=0
      for(const side of [-1,1])for(let index=0;index<path.count;index+=3){
        const sim=new Drive(path,gt3,{assist:false,stability:true,wet:false,damage:true})
        sim.totalIndex=index;sim.reset(true)
        const {margin}=wallClearance(path,gt3,sim.index,0,side,0)
        const distance=side*(margin-0.003)-sim.side
        sim.x+=distance*sim.road.rx;sim.z+=distance*sim.road.rz
        sim.started=true;sim.speed=15;sim.lat=side*6
        sim.tick(1/120,{throttle:0,brake:0,steer:0,hand:false})
        const hit=sim.damage.contact,pulse=drivingPulse(sim,{},0,1)
        const label=`${id} segment ${index} side ${side}`
        if(!hit?.wall||sim.impact<=0.08){
          assert(!pulse?.source.includes('碰撞'),label)
          if(hit?.wall)light++
          else clear++
          continue
        }
        const padded=paddedBarrier(path,hit.pose.wallStation,hit.pose.side)
        assert.equal(pulse?.duration,padded?146:110,label)
        assert.equal(pulse.source.includes('缓冲墙'),padded,label)
        assert((pulse.weak-pulse.strong)*hit.right>0,label)
        if(padded)soft++
        else hard++
      }
      assert(soft>0&&hard>0,id)
      console.log(`${id} physical contact checks: ${soft} padded, ${hard} rigid, ${light} below threshold, ${clear} clear`)
      let scrapes=0,reverse=0,softScrapes=0,silent=0
      for(const sign of [-1,1])for(let index=0;index<path.count;index+=11)for(const heading of [-0.25,0,0.25,Math.PI])for(const speed of [28,-9]){
        const road=path.get(index),progress=index*path.step
        const {margin}=wallClearance(path,gt3,index,0,sign,heading)
        const sim={speed,reversing:speed<0,side:sign*(margin-0.003),road,yaw:road.yaw+heading,yawRate:0,lat:0,progress,path,car:gt3}
        const hit=scrapeContact(sim)
        const label=`${id} scrape ${index} heading ${heading} flank ${sign} speed ${speed}`
        assert(hit,label)
        const station=progress+(hit.wallOffset??hit.station)
        assert.equal(hit.wallStation,station,label)
        const sample=station/path.step,knot=Math.round(sample)
        const segment=Math.abs(sample-knot)*path.step<1e-8?knot-Number(speed*Math.cos(heading)<0):Math.floor(sample)
        const point=index=>{
          const row=path.get(index),inset=sign<0?row.wallInsetLeft:row.wallInsetRight
          const edge=sign*(row.width+5.48-(inset??0))
          return {east:row.x+row.rx*edge,south:row.z+row.rz*edge}
        }
        const first=point(segment),last=point(segment+1)
        const wallYaw=Math.atan2(last.east-first.east,first.south-last.south)
        const tangent=speed*Math.cos(sim.yaw-wallYaw)
        assert(Math.abs(hit.sliding-tangent)<1e-6,label)
        assert.equal(hit.pressure,1,label)
        const sliding=Math.abs(tangent)
        const onset=Math.max(0,Math.min(1,(sliding-1.2)/1.2))
        const padded=paddedBarrier(path,station,sign)
        const level=onset*Math.sqrt(Math.min(1,sliding/47))*(padded?0.68:1)
        const bias=Math.max(-1,Math.min(1,hit.pan/0.87))
        for(const wet of [false,true]){
          const pulse=drivingPulse({...sim,settings:{wet}},{},0,1)
          const gain=level*(wet?0.64:1)
          const strong=(0.565-0.145*bias)*gain,weak=(0.565+0.145*bias)*gain
          if(Math.max(strong,weak)<0.045){
            assert.equal(pulse,null,label)
            silent++
          }else{
            assert.equal(pulse?.source,'擦墙',label)
            assert(Math.abs(pulse.strong-strong)<1e-6,label)
            assert(Math.abs(pulse.weak-weak)<1e-6,label)
            assert.equal(pulse.simpleDuration??pulse.duration,Math.round(61+18*bias),label)
          }
        }
        if(padded)softScrapes++
        if(sign*hit.pan<0)reverse++
        scrapes++
      }
      assert(softScrapes>0&&reverse>0,id)
      console.log(`${id} ${scrapes} dry/wet scrape pairs, ${softScrapes} padded, ${reverse} facing backwards, ${silent} silent pulses`)
    }
  }
}finally{
  for(const [name,descriptor] of descriptors){
    if(descriptor)Object.defineProperty(globalThis,name,descriptor)
    else delete globalThis[name]
  }
}
