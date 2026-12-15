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
    const sim={started:true,speed:25,brake:1,throttle:1,clock:0,resetSerial:1,wheels:[wheel],settings:{wet:true}}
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
    if(mode==='dry')sim.settings.wet=false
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
  for(const effect of ['abs','tc','slip','stop','curbPeak','rimStrikePeak','hydro']){
    const baseline=await physicsBurst(effect,1,1)
    assert.equal(baseline.length,1,effect)
    for(const count of [2,3,4,5,6])for(let peak=1;peak<=count;peak++){
      assert.deepEqual(await physicsBurst(effect,count,peak),baseline,`${effect} ${120/count} Hz step ${peak}`)
    }
  }
  for(const effect of ['abs','tc','slip','stop','hydro']){
    for(const mode of ['reset','pause','airborne'])assert.deepEqual(await physicsBurst(effect,5,2,mode),[],`${effect} ${mode}`)
    assert.deepEqual(await physicsBurst(effect,18,1),[],`${effect} expired`)
  }
  for(const effect of ['abs','tc'])assert.deepEqual(await physicsBurst(effect,5,2,'release'),[])
  assert.deepEqual(await physicsBurst('hydro',5,2,'dry'),[])
  for(const effect of ['curbPeak','rimStrikePeak']){
    const baseline=await physicsBurst(effect,1,1)
    for(const mode of ['reset','pause','airborne'])assert.deepEqual(await physicsBurst(effect,5,2,mode),[],`${effect} ${mode}`)
    for(const step of [1,9,10,11,17,18]){
      const expected=(18-step)*1000/120<=65?baseline:[]
      assert.deepEqual(await physicsBurst(effect,18,step),expected,`${effect} after ${(18-step)*1000/120} ms`)
    }
  }
  console.log('Single physics-step road pulses match at all 147 phases across 20–120 Hz without stale or duplicate effects')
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

  for(const effect of ['abs','tc','slip','front','rear','curb','rimStrike']){
    const lifetime=effect==='abs'||effect==='tc'?55:effect==='curb'||effect==='rimStrike'?65:60
    const sample=(state,time,level,angle=0.18)=>{
      const wheel=state.testWheel??={load:3000,staticLoad:3000,hubSpeed:24}
      if(effect==='abs')Object.assign(wheel,{abs:level>0,absRelease:level*level/2})
      else if(effect==='tc')Object.assign(wheel,{tc:level>0,tcRelease:level*level})
      else if(effect==='curb'||effect==='rimStrike')wheel[effect+'Peak']=level
      else Object.assign(wheel,{slip:level,slipAngle:angle,front:effect==='slip'?undefined:effect==='front'})
      const other={front:!wheel.front,load:3000,staticLoad:3000,slipAngle:0.01}
      return drivingPulse({speed:24,brake:1,throttle:1,wheels:[wheel,other]},state,time,1)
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
  console.log('Busy motors recover the strongest fresh sample across three successive contacts and 42 expiry boundaries')

  const {Drive,wallClearance}=await import('./drive.js')
  const {route,tracks,cars}=await import('./catalog.js')
  const monza=route(tracks.find(track=>track.id==='IT'))
  const roggia=monza.track.landmarks.find(corner=>corner.turn===5)
  const gt3=cars.find(car=>car.id===33)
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

  const {contactPatch,wetGrip}=await import('./tyres.js')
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
      peak=Math.max(peak,wheel.rimStrike)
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
  for(const side of [-1,1])for(let ratio=0;ratio<=10;ratio++){
    const wheels=[{side,rimStrikePeak:1},{side:-side,rimStrikePeak:ratio/10}]
    const pulse=drivingPulse({speed:25,wheels},{},0,1)
    const bias=side*(1-ratio/10)
    assert.equal(pulse.source,'轮圈冲击')
    assert.equal(pulse.simpleDuration??pulse.duration,Math.round(34+12*bias))
    if(!bias){assert.equal(pulse.strong,0.94);assert.equal(pulse.weak,0.51)}
    if(Math.abs(bias)===1)assert((pulse.weak-pulse.strong)*side>0)
  }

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
    assert.equal(Math.max(strongMagnitude,weakMagnitude),peak*0.75,label)
    assert((weakMagnitude-strongMagnitude)*side>peak*0.25,label)
  }
  console.log('GT3 RS wall impact peaks and directions match across 36 combinations of sides, speeds and render rates')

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

  if(process.argv.includes('--barriers')){
    const {Scene,Texture}=await import('three')
    const {paddedBarrier}=await import('./surface.js')
    const {scrapeContact}=await import('./scrape.js')
    const noop=()=>{},gradient=()=>({addColorStop:noop})
    const createImageData=(width,height)=>({data:new Uint8ClampedArray(width*height*4)})
    const context=new Proxy({createImageData,createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:21})},{get:(object,key)=>object[key]??noop})
    document.createElement=()=>({getContext:()=>context})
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
        const {margin,taper}=wallClearance(path,gt3,index,0,sign,heading)
        const sim={speed,reversing:speed<0,side:sign*(margin-0.003),road,yaw:road.yaw+heading,yawRate:0,lat:0,progress,path,car:gt3}
        const hit=scrapeContact(sim)
        const label=`${id} scrape ${index} heading ${heading} flank ${sign} speed ${speed}`
        assert(hit,label)
        const tangent=speed*Math.cos(heading+Math.atan(sign*taper))
        assert(Math.abs(hit.sliding-tangent)<1e-6,label)
        assert.equal(hit.pressure,1,label)
        const sliding=Math.abs(tangent)
        const onset=Math.max(0,Math.min(1,(sliding-1.2)/1.2))
        const padded=paddedBarrier(path,progress+hit.station,sign)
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
