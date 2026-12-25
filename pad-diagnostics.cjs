const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {readFile}=require('node:fs/promises')
const assert=require('node:assert/strict')

async function pollDiagnostics(){
  const {keys,poll,feedback,pairPedals}=await import('./controls.js')
  const {straightLineTrim}=await import('./aero.js')
  const actions=[],nodes={device:{},dialog:{open:false}}
  const controller={index:0,mapping:'standard',id:'Node test',connected:true,axes:[0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
  const secondary={...controller,index:1,connected:false,axes:[0.5,0],buttons:controller.buttons.map(button=>({...button}))}
  const storage=new Map([
    ['apex5.pad.Node test',{layout:{axes:2,buttons:17,mapping:'standard'},hand:'b0',pause:'b9',cam:'b9',reset:'b9',throttle:'bad',throttleRange:{rest:1,full:0}}],
    ['apex5.pad.slot2.Node test',{steer:'i0',hand:'b015',heat:'b10',drs:'b11',wheelSteer:true,wheelTravel:900,shiftUp:'b12',shiftDown:'b13',debounce:50}],
    ['apex5.pad.layout.'+JSON.stringify(['pad.Node test',3,17,'standard']),{steer:'i2',hand:'b8'}]
  ])
  const frame=()=>poll(action=>actions.push(action))
  const press=(index,value)=>Object.assign(controller.buttons[index],{value,pressed:value>=0.5})
  const neutral={steer:0,throttle:0,brake:0,hand:false}
  const original={}
  let clock=0,timeout
  const environment={document:{hidden:false,getElementById:id=>nodes[id]},navigator:{getGamepads:()=>[controller,secondary]},localStorage:{getItem:key=>JSON.stringify(storage.get(key)??null)},performance:{now:()=>clock},setTimeout:callback=>timeout=callback,clearTimeout:callback=>{if(timeout===callback)timeout=null}}
  for(const [key,value] of Object.entries(environment)){
    original[key]=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
  }
  try{
    for(const index of [7,6,0,9])press(index,1)
    assert.deepEqual(frame(),neutral)
    assert.deepEqual(actions,[])
    press(7,0.1);press(6,0);press(0,0);press(9,0)
    assert.deepEqual(frame(),neutral)
    press(7,0.85);press(6,0.7);press(0,1);press(9,1)
    assert.deepEqual(frame(),{...neutral,brake:0.7,hand:true})
    assert.deepEqual(actions,['pause'])
    press(7,0.09);press(6,0);press(0,0)
    assert.deepEqual(frame(),neutral)
    press(7,0.85);assert.equal(frame().throttle,0)
    press(7,0.03);frame();press(7,0.85);assert.equal(frame().throttle,0)
    press(7,0.029);assert.deepEqual(frame(),neutral)
    press(7,0.85);assert.equal(frame().throttle,0.85)
    keys.add('KeyW');press(7,NaN);assert.equal(frame().throttle,1)
    press(7,1);keys.clear();assert.deepEqual(frame(),neutral)
    press(7,0);frame();press(7,1);assert.equal(frame().throttle,1)
    controller.axes.push(0)
    assert.deepEqual(frame(),neutral)
    assert.deepEqual(actions,['pause','lost'])
    clock=35;frame()
    controller.axes[2]=-1;press(8,1)
    assert.deepEqual(frame(),{...neutral,steer:1,hand:true})
    controller.axes[2]=0;press(8,0)
    controller.connected=false
    assert.deepEqual(frame(),neutral)
    controller.connected=true
    assert.deepEqual(frame(),neutral)
    assert.deepEqual(actions,['pause','lost','lost'])
    press(7,0);frame();press(7,0.92);assert.equal(frame().throttle,0.92)
    const wing={setup:{active:true,gt3:true},settings:{wet:false},speed:38,steer:0,yawRate:0,lateral:0,slip:0,throttle:1,trim:0,airbrake:0}
    const trim=(brake=0)=>{
      wing.drsRequest=frame().drs
      straightLineTrim(wing,1/120,brake)
      return wing.trim
    }
    assert(trim()>0)
    secondary.connected=true;secondary.buttons[11].value=1;frame()
    controller.connected=false
    const recenter=()=>{
      secondary.axes[0]=0;frame();clock+=35;frame();secondary.axes[0]=0.5
    }
    assert.equal(frame().steer,0);assert.equal(frame().wheelSteer,undefined)
    secondary.axes[0]=0;frame();clock+=34;frame();secondary.axes[0]=0.5
    assert.equal(frame().steer,0)
    keys.add('KeyA');assert.equal(frame().steer,-1);keys.clear()
    recenter()
    assert(frame().steer<0)
    assert.equal(frame().wheelSteer,true)
    const formulaInput=()=>poll(()=>{},{type:'F',id:1})
    const baseSteer=frame().steer
    assert.equal(formulaInput().steer,Math.max(-1,baseSteer*2.5))
    keys.add('KeyA');assert.equal(formulaInput().wheelSteer,undefined);keys.clear()
    keys.add('KeyD');assert.equal(frame().steer,1);assert.equal(frame().wheelSteer,undefined);keys.clear()
    secondary.axes[0]=NaN;assert.equal(frame().steer,0);assert.equal(frame().wheelSteer,undefined)
    secondary.axes[0]=0.5;assert.equal(frame().wheelSteer,undefined);assert.equal(frame().steer,0)
    secondary.axes[0]=0;frame();clock+=260;frame();secondary.axes[0]=0.5
    assert.equal(frame().steer,0)
    recenter();assert.equal(frame().wheelSteer,true)
    clock+=260;secondary.axes[0]=-0.5
    assert.equal(frame().steer,-baseSteer);keys.add('KeyA');assert.equal(frame().steer,-1);keys.clear()
    secondary.axes[0]=0.5;assert.equal(frame().steer,baseSteer)
    console.log('Steering held at neutral until recentring after layout change, handover, missing sensor or sample gap')
    const paddle=(now,up,down)=>{
      clock=now;secondary.buttons[12].value=up;secondary.buttons[13].value=down
      return frame().paddle
    }
    const firstShift=paddle(10,1,0)
    assert.equal(firstShift.direction,1);assert.equal(paddle(16,0,0),firstShift)
    assert.equal(paddle(25,1,0),firstShift);assert.equal(paddle(129,1,0),firstShift)
    assert.equal(paddle(130,1,0),undefined);assert.equal(paddle(150,1,0),undefined)
    assert.equal(paddle(170,1,1),undefined);assert.equal(paddle(190,0,1),undefined)
    paddle(210,0,0);assert.equal(paddle(230,0,1).direction,-1)
    nodes.dialog.open=true;assert.equal(paddle(240,0,1),undefined)
    nodes.dialog.open=false;assert.equal(paddle(260,0,1),undefined)
    assert.equal(paddle(280,0,NaN),undefined);assert.equal(paddle(300,0,1),undefined)
    paddle(320,0,0);assert.equal(paddle(340,1,0).direction,1)
    nodes.hud={hidden:false}
    paddle(360,0,0);keys.add('KeyQ');assert.equal(paddle(490,0,0).direction,-1)
    keys.add('KeyE');assert.equal(paddle(520,0,0),undefined)
    keys.clear();paddle(550,0,0);keys.add('KeyE');assert.equal(paddle(590,0,0).direction,1)
    keys.clear();paddle(740,0,0)
    keys.add('KeyE');keys.delete('KeyE');assert.equal(paddle(755,0,0).direction,1)
    paddle(900,0,0);keys.add('KeyQ');keys.delete('KeyQ');assert.equal(paddle(1021,0,0),undefined)
    keys.add('KeyE');keys.delete('KeyE');keys.clear();assert.equal(paddle(1050,0,0),undefined)
    nodes.hud.hidden=true
    keys.add('KeyQ');keys.delete('KeyQ');assert.equal(paddle(1060,0,0),undefined)
    nodes.hud.hidden=false
    console.log('Paddle presses, physical switch bounce, hold, conflicts, pause, invalid signal and Q/E passed')
    assert.equal(trim(),0)
    secondary.buttons[11].value=0;assert.equal(trim(),0)
    secondary.buttons[11].value=1;assert(trim()>0)
    assert.equal(trim(0.1),0)
    wing.settings.wet=true;assert.equal(trim(),0)
    wing.settings.wet=false;assert(trim()>0)
    secondary.buttons[11].value=NaN;assert.equal(trim(),0)
    secondary.buttons[11].value=1;assert.equal(trim(),0)
    secondary.buttons[11].value=0;assert.equal(trim(),0)
    secondary.buttons[11].value=1;assert(trim()>0)
    secondary.buttons[11].value=0;assert.equal(trim(),0)
    console.log('Automatic and held DRS, brake, wet track and release after invalid input passed')
    for(const [value,down] of [[0.5,false],[0.51,true],[0.49,true],[0.51,true],[0.41,true],[0.4,false],[0.49,false],[0.82,true],[NaN,false],[0.9,false],[0,false]]){
      secondary.buttons[11].value=secondary.buttons[15].value=value
      const input=frame()
      keys.consumeHandbrake(input)
      assert.equal(input.hand,down);assert.equal(input.drs,down)
    }
    keys.add('Space');secondary.buttons[15].value=0.45;assert(frame().hand)
    keys.clear();assert(!frame().hand)
    console.log('Handbrake and DRS threshold jitter, signal loss and keyboard isolation passed')
    Object.assign(secondary.buttons[15],{value:1,pressed:true})
    assert.equal(frame().hand,true)
    assert.deepEqual(actions,['pause','lost','lost','lost'])
    secondary.connected=false;frame()
    secondary.index=3;secondary.connected=true;controller.connected=true
    assert.equal(frame().steer,0)
    actions.length=0
    clock+=34
    press(9,1);frame();assert.deepEqual(actions,[])
    clock++;frame();assert.deepEqual(actions,[])
    for(const index of [9,3,2,1,14])press(index,0)
    frame()
    for(const index of [9,3,2,1,14])press(index,1)
    frame();frame()
    assert.deepEqual(actions,['pause'])
    for(const index of [3,2,1,14])press(index,0)
    frame()
    for(const index of [3,2,1,14])press(index,1)
    frame();assert.deepEqual(actions,['pause'])
    press(9,0);frame();assert.deepEqual(actions,['pause'])
    press(1,0);frame();press(1,1);frame();assert.deepEqual(actions,['pause','mode'])
    controller.connected=false;assert.equal(frame().steer,0);recenter();assert(frame().steer<0)
    console.log('Initial connection, input gating, keyboard fallback, duplicate pads, layout change and reconnect passed')
    nodes.hud.hidden=true
    const heat=(time,value)=>{clock=time;secondary.buttons[10].value=value;frame()}
    actions.length=0
    heat(1200,1);nodes.hud.hidden=false;heat(1300,1);heat(1400,0)
    assert.deepEqual(actions,[])
    heat(1500,1);heat(1510,0);heat(1520,1);heat(1580,1);heat(1600,0)
    assert.deepEqual(actions,['heat'])
    nodes.dialog.open=true;heat(1700,1);nodes.dialog.open=false;heat(1800,1);heat(1810,0)
    heat(1900,NaN);heat(1950,1);heat(2000,0)
    assert.deepEqual(actions,['heat'])
    heat(2100,1);heat(2150,0);assert.deepEqual(actions,['heat','heat'])
    console.log('Tyre telemetry shortcut, bounce, inactive HUD, pause, invalid signal and recovery passed')
    let calls=0,resets=0
    secondary.vibrationActuator={playEffect:async()=>{
      calls++
      if(calls===1)return new Promise(()=>{})
      if(calls===2)throw new Error('Unavailable')
      return 'complete'
    },reset:async()=>{resets++}}
    const rumble=async(time,impact=0)=>{
      clock=time
      feedback({speed:18,wheels:[{load:100,staticLoad:100,abs:true}],impact})
      await new Promise(resolve=>setImmediate(resolve))
    }
    await rumble(0);assert.equal(calls,1)
    clock=900;timeout();await new Promise(resolve=>setImmediate(resolve))
    assert.equal(resets,1)
    await rumble(1250,0.8);assert.equal(calls,1)
    await rumble(1650);assert.equal(calls,2)
    await rumble(3149);assert.equal(calls,2)
    await rumble(3150);assert.equal(calls,3)
    await rumble(3250);assert.equal(calls,4)
    console.log('Motor timeout, retry delay and normal cadence after recovery passed')
    const effects=[]
    secondary.vibrationActuator={effects:['trigger-rumble','dual-rumble'],playEffect:async(type,settings)=>{
      effects.push({type,settings})
      if(effects.length===2)throw new Error('Trigger motors unavailable')
      if(effects.length===4)return 'preempted'
      return 'complete'
    }}
    await rumble(3350)
    assert.equal(effects[0].type,'trigger-rumble')
    assert.equal(effects[0].settings.leftTrigger,0.56*0.75);assert.equal(effects[0].settings.rightTrigger,0)
    await rumble(3450)
    assert.equal(effects[1].type,'trigger-rumble');assert.equal(effects[2].type,'dual-rumble')
    assert(!('leftTrigger' in effects[2].settings))
    await rumble(3550)
    assert.equal(effects[3].type,'trigger-rumble');assert.equal(effects.length,4)
    secondary.connected=false;frame()
    assert.equal(effects.length,4)
    secondary.connected=true;frame()
    secondary.vibrationActuator.playEffect=(type,settings)=>{
      effects.push({type,settings})
      return settings.duration?new Promise(()=>{}):Promise.resolve('complete')
    }
    await rumble(3660);assert(effects[4].settings.duration>0)
    secondary.connected=false;frame()
    assert.equal(effects[5].type,'trigger-rumble');assert.equal(effects[5].settings.duration,0)
    assert.equal(effects[5].settings.leftTrigger,0);assert.equal(effects[5].settings.rightTrigger,0)
    console.log('Independent trigger motors, dual-rumble fallback, preemption and disconnection passed')
    const routes=[]
    const grips={effects:['dual-rumble'],playEffect:async type=>{routes.push(type);return 'complete'}}
    const triggers={effects:['trigger-rumble'],playEffect:async type=>{routes.push(type);return routes.length===1?'complete':'not-supported'}}
    secondary.vibrationActuator=grips
    secondary.hapticActuators=[grips,triggers,triggers]
    secondary.connected=true;frame();await rumble(3700);await rumble(3850)
    assert.deepEqual(routes,['trigger-rumble','trigger-rumble','dual-rumble'])
    secondary.connected=false;frame();secondary.hapticActuators=[]
    console.log('Secondary trigger interface, duplicate motors and fallback across interfaces passed')
    const pulses=[]
    let rejectStop
    secondary.vibrationActuator={pulse:async(strength,duration)=>{
      pulses.push([strength,duration])
      return duration&&pulses.length<4?new Promise(()=>{}):true
    },reset:async()=>{throw new Error('Unsupported reset')}}
    secondary.connected=true;frame();await rumble(4000)
    secondary.connected=false;frame();await new Promise(resolve=>setImmediate(resolve))
    assert.equal(pulses.length,2);assert.deepEqual(pulses[1],[0,0])
    secondary.vibrationActuator.reset=()=>new Promise((resolve,reject)=>{rejectStop=reject})
    secondary.connected=true;frame();await rumble(4200)
    secondary.connected=false;frame()
    secondary.connected=true;frame();await rumble(4300)
    rejectStop(new Error('Previous request timed out'));await new Promise(resolve=>setImmediate(resolve))
    assert.equal(pulses.length,4);assert(pulses[3][0]>0)
    console.log('Rejected stop fallback and late stop after same-device reconnection passed')
    const commands=[]
    let rejectDrive,holdingImpact=false
    secondary.vibrationActuator={
      playEffect(type,{duration}){
        commands.push(duration)
        if(commands.length===1)return new Promise((resolve,reject)=>{rejectDrive=reject})
        if(holdingImpact)return new Promise(()=>{})
        return Promise.resolve('complete')
      },
      async reset(){commands.push(0)},
      async pulse(){commands.push(-1);return true}
    }
    const crash={speed:12,wheels:[],impact:0.82,resetSerial:1}
    const impactSignal=async time=>{
      clock=time;feedback(crash);await new Promise(resolve=>setImmediate(resolve))
    }
    await impactSignal(4500);assert.deepEqual(commands,[110])
    nodes.dialog.open=true;frame();frame();await impactSignal(4520)
    rejectDrive(new Error('Paused'));await new Promise(resolve=>setImmediate(resolve))
    assert.deepEqual(commands,[110,0])
    nodes.dialog.open=false;frame();await impactSignal(5000)
    assert.deepEqual(commands,[110,0]);await rumble(5010)
    assert.deepEqual(commands,[110,0,45])
    console.log('Pause stopped pending motor requests without replaying collisions on resume')
    const steeringRun={speed:9,wheels:[]}
    const turnWheel=async(time,position)=>{
      clock=time;secondary.axes[0]=position;keys.consumeHandbrake(formulaInput())
      feedback(steeringRun);await new Promise(resolve=>setImmediate(resolve))
    }
    await turnWheel(5110,0);await turnWheel(5150,0);await turnWheel(5160,0.75);await turnWheel(5310,0.85)
    assert.deepEqual(commands,[110,0,45,41])
    await turnWheel(5320,0);await turnWheel(5340,-1);await turnWheel(5550,-1)
    assert.equal(commands.length,4)
    await turnWheel(5650,0);keys.add('KeyD');await turnWheel(5750,-1);keys.clear()
    await turnWheel(5850,-1);assert.equal(commands.length,4)
    await turnWheel(5950,0);await turnWheel(6050,-1);assert.deepEqual(commands,[110,0,45,41,41])
    secondary.axes[0]=0.5
    console.log('Long-travel wheel stop, repeat suppression and keyboard handover passed')
    holdingImpact=true;await impactSignal(6400);holdingImpact=false
    assert.equal(commands.at(-1),110)
    secondary.connected=false;frame();secondary.connected=true;frame()
    assert.equal(commands.at(-1),0)
    const stopped=commands.length
    await impactSignal(6850)
    assert.equal(commands.length,stopped)
    clock=6900;crash.impact=0;feedback(crash);crash.impact=0.82
    await impactSignal(7100)
    assert.equal(commands.length,stopped+1);assert.equal(commands.at(-1),110)
    crash.resetSerial++;await impactSignal(7400)
    assert.equal(commands.length,stopped+2);assert.equal(commands.at(-1),110)
    console.log('Reconnect ignored the previous collision but preserved the next impact')
    assert.equal(frame().steer,0);recenter()
    const pedals={index:2,id:'Foot controls',axes:[1,-1],buttons:[],connected:true,mapping:''}
    storage.set('apex5.pad.Foot controls',{throttle:'f0',brake:'r1',brakeRange:{rest:0.2,full:0.8}})
    navigator.getGamepads=()=>[secondary,pedals]
    frame();actions.length=0
    assert(!pairPedals(secondary.index));assert(!pairPedals(19));assert(pairPedals(pedals.index))
    secondary.buttons[6].value=secondary.buttons[7].value=1
    let paired=frame()
    assert.equal(paired.throttle,0);assert.equal(paired.brake,0);assert(paired.steer<0)
    pedals.axes=[-1,0.6];frame();pedals.axes=[0.44,0];paired=frame()
    assert.equal(paired.throttle,0.72);assert(Math.abs(paired.brake-0.5)<1e-7)
    pedals.axes[0]=NaN;assert.equal(frame().throttle,0)
    pedals.axes[0]=1;assert.equal(frame().throttle,0)
    pedals.axes[0]=-1;frame();pedals.axes[0]=1;assert.equal(frame().throttle,1)
    pedals.connected=false;paired=frame()
    assert.equal(paired.brake,0);assert.equal(paired.throttle,0);assert.deepEqual(actions,['lost'])
    keys.add('KeyW');assert.equal(frame().throttle,1);keys.clear()
    pedals.connected=true;frame();assert.equal(frame().throttle,0)
    assert(pairPedals(2));assert.equal(frame().throttle,0)
    pedals.axes=[-1,1];frame();pedals.axes=[1,-1];assert.equal(frame().brake,1)
    pedals.axes.push(0);assert.equal(frame().brake,0);assert.deepEqual(actions,['lost','lost'])
    assert(pairPedals(-1));assert.equal(frame().throttle,0)
    secondary.buttons[7].value=0;frame();secondary.buttons[7].value=0.84;assert.equal(frame().throttle,0.84)
    pedals.axes.pop();frame();assert(pairPedals(pedals.index))
    secondary.connected=false;assert.equal(frame().throttle,0)
    secondary.buttons[7].value=0;secondary.connected=true;frame()
    secondary.buttons[7].value=1;assert.equal(frame().throttle,0)
    assert(pairPedals(-1));assert.equal(frame().throttle,0)
    clock+=35;assert.equal(frame().throttle,0)
    console.log('Split pedal calibration, release gating, unplug, layout change, keyboard and return to primary passed')
    const combined={...pedals,id:'Combined HID',axes:[1]}
    storage.set('apex5.pad.Combined HID',{throttle:'f0',brake:'r0',throttleRange:{rest:0.625,full:1},brakeRange:{rest:0.375,full:1},throttleExpo:2,brakeExpo:2})
    navigator.getGamepads=()=>[secondary,combined]
    frame();assert(pairPedals(combined.index))
    const checkPair=(value,gas=0,brake=0)=>{
      combined.axes[0]=value
      const result=frame()
      assert.equal(result.throttle,gas);assert.equal(result.brake,brake)
    }
    checkPair(1);checkPair(-1);checkPair(0.4);checkPair(-1);checkPair(0.25)
    checkPair(1,1);checkPair(-1,0,1);checkPair(NaN);checkPair(-1);checkPair(1)
    keys.add('KeyS');checkPair(1,0,1);keys.clear()
    checkPair(0.25);checkPair(0.625,0.25)
    combined.connected=false;checkPair(1);combined.connected=true;checkPair(-1)
    assert(pairPedals(combined.index));checkPair(-1);checkPair(1);checkPair(0.25);checkPair(-1,0,1)
    assert(pairPedals(-1))
    console.log('Shared HID axis requires both pedals released together after pairing, invalid sample or reconnect')
    const lever={...secondary,axes:[0,-0.5],buttons:[]}
    storage.set('apex5.pad.layout.'+JSON.stringify(['pad.slot2.Node test',2,0,'standard']),{analogHand:true,hand:'f1',handRange:{rest:0.75,full:0.25},handDead:0.2})
    navigator.getGamepads=()=>[lever]
    const travel=value=>{lever.axes[1]=value;return frame()}
    assert.equal(travel(-0.5).handTravel,0)
    clock+=35
    assert.equal(travel(0.5).handTravel,0);assert.equal(travel(0.32).handTravel,0)
    assert(Math.abs(travel(-0.1).handTravel-0.5)<1e-7)
    assert.deepEqual(travel(-0.5),{...neutral,handTravel:1})
    keys.add('Space');assert.deepEqual(travel(NaN),{...neutral,hand:true});keys.clear()
    assert.equal(travel(-0.5).handTravel,0);travel(0.5);assert.equal(travel(-0.5).handTravel,1)
    lever.connected=false;assert.deepEqual(frame(),neutral)
    lever.connected=true;assert.equal(frame().handTravel,0)
    clock+=35
    travel(0.5);assert.equal(travel(-0.5).handTravel,1)
    console.log('Calibrated analog handbrake, dead zone, Space, invalid input and reconnect passed')
    const shortPedals={...pedals,id:'Short pedals',axes:[-0.6,0.6]}
    storage.set('apex5.pad.Short pedals',{throttle:'f0',brake:'r1',throttleExpo:2,brakeExpo:1.5})
    navigator.getGamepads=()=>[lever,shortPedals]
    frame();assert(pairPedals(shortPedals.index))
    frame();shortPedals.axes=[0,0];assert.equal(frame().brake,0);assert.equal(frame().throttle,0)
    shortPedals.axes=[-1,1];frame();shortPedals.axes=[0,0]
    const gentle=frame()
    assert.equal(gentle.throttle,0.25);assert.equal(gentle.brake,0.5**1.5)
    shortPedals.axes=[1,-1];assert.equal(frame().brake,1);assert.equal(frame().throttle,1)
    console.log('Independent progressive throttle and brake, pre-curve release gating and full travel passed')
    assert(pairPedals(-1))
    const digital={...lever,mapping:'',connected:true,axes:[],buttons:Array.from({length:16},()=>({pressed:false,value:0}))}
    storage.set('apex5.pad.layout.'+JSON.stringify(['pad.slot2.Node test',0,16,'']),{turnLeft:'b14',turnRight:'b15'})
    navigator.getGamepads=()=>[digital]
    const turn=(left,right)=>{
      for(const [slot,value] of [[14,left],[15,right]])Object.assign(digital.buttons[slot],{pressed:value>0.5,value})
      return frame().steer
    }
    assert.equal(turn(1,0),0)
    clock+=35
    assert.equal(turn(0,0),0)
    const beforeTurn=actions.length
    assert.equal(turn(1,0),-1)
    assert.equal(turn(1,1),0)
    assert.equal(turn(0,1),1)
    keys.add('KeyA');assert.equal(turn(0,1),-1);keys.clear()
    assert.equal(turn(0,NaN),0)
    assert.equal(turn(0,1),0)
    assert.equal(turn(1,0),0)
    assert.equal(turn(0,0),0)
    assert.equal(turn(0,1),1)
    assert.equal(actions.length,beforeTurn)
    digital.connected=false;frame();digital.connected=true
    assert.equal(turn(0,1),0)
    assert.equal(turn(1,0),0)
    keys.add('KeyD');assert.equal(turn(1,0),1);keys.clear()
    clock+=35
    assert.equal(turn(0,0),0)
    assert.equal(turn(0,1),1)
    console.log('Button-only steering, keyboard priority, simultaneous turn buttons, menu suppression and reconnect passed')
    const wheel={...digital,axes:[0.21],buttons:[]}
    storage.set('apex5.pad.layout.'+JSON.stringify(['pad.slot2.Node test',1,0,'']),{steer:'i0',center:0.2,steerLow:-0.2,steerHigh:1,wheelSteer:true,wheelTravel:2160,dead:0,expo:0.55})
    navigator.getGamepads=()=>[wheel]
    assert.equal(formulaInput().steer,0);clock+=50;assert.equal(formulaInput().steer,0)
    wheel.axes[0]=0.2;assert.equal(formulaInput().wheelSteer,undefined)
    clock+=35;assert.equal(formulaInput().wheelSteer,true)
    wheel.axes[0]=0.21;assert(formulaInput().steer< -0.4)
    wheel.axes[0]=NaN;assert.equal(formulaInput().steer,0)
    wheel.axes[0]=0.19;clock+=40;formulaInput();clock+=40;assert.equal(formulaInput().steer,0)
    console.log('High-gain asymmetric reversed steering checks final vehicle target before unlocking')
    secondary.connected=false;frame();secondary.connected=true
    secondary.buttons[12].value=0;secondary.buttons[13].value=0
    navigator.getGamepads=()=>[secondary]
    frame()
    assert.equal(paddle(clock+16,1,0),undefined)
    assert.equal(paddle(clock+19,1,0),undefined)
    assert.equal(paddle(clock+16,0,0),undefined)
    clock+=16
    assert.equal(paddle(clock,1,0)?.direction,1)
    console.log('Paddle held through reconnect stayed blocked until its first fresh press after neutral')
    secondary.buttons[12].value=0
    recenter()
    for(const sign of [-1,1])for(const mode of ['held','released','reversed','returned','keyboard','stopped','deadline','late']){
      const sent=[],sim={speed:20,wheels:[]}
      let refuse
      secondary.vibrationActuator={effects:['dual-rumble'],playEffect(type,{duration}){
        sent.push(duration)
        return new Promise(resolve=>{refuse=resolve})
      },async pulse(level,duration){sent.push(-duration);return true}}
      const sample=position=>{
        secondary.axes[0]=position
        keys.consumeHandbrake(formulaInput())
      }
      clock+=180;sample(0);feedback(sim)
      clock+=16;sample(sign);feedback(sim)
      assert.deepEqual(sent,[41],mode)
      clock+=mode==='late'?101:mode==='deadline'?100:16
      if(mode==='keyboard')keys.add('KeyA')
      if(mode==='stopped')sim.speed=0
      if(mode==='returned')sample(0)
      sample(mode==='released'?0:mode==='reversed'?-sign:sign)
      keys.clear()
      refuse('not-supported');await new Promise(resolve=>setImmediate(resolve))
      assert.deepEqual(sent,mode==='held'||mode==='deadline'?[41,-41]:[41],`${mode} ${sign}`)
    }
    console.log('Wheel stop retries check both directions, keyboard priority, motion and the initial 100 ms cutoff')
    for(const reverseRoad of [false,true]){
      const sent=[]
      const axes=Array(reverseRoad?5:4).fill(0)
      const pad={...secondary,axes,vibrationActuator:{effects:['dual-rumble'],async playEffect(type,command){sent.push(command);return 'complete'}}}
      storage.set('apex5.pad.layout.'+JSON.stringify(['pad.slot2.Node test',axes.length,17,'standard']),{reverseRoad,strongGain:0.8,weakGain:0.6})
      navigator.getGamepads=()=>[pad]
      frame();clock+=40;frame()
      for(const side of [-1,1]){
        for(const source of ['curb','rim','collision','steering','ABS']){
          const wheel={side,front:true,load:3000,staticLoad:3000,curbPeak:source==='curb'?1:0,rimStrikePeak:source==='rim'?1:0,abs:source==='ABS'}
          const sim={started:true,clock:1,wheels:[wheel],speed:28,steeringPull:source==='steering'?0.44*side:0}
          if(source==='collision')Object.assign(sim,{impact:0.85,car:{width:2},damage:{contact:{wall:true,clock:1,speed:8.5,right:side}}})
          const count=sent.length
          clock+=160;frame();feedback(sim);await new Promise(resolve=>setImmediate(resolve))
          const label=`swapped ${reverseRoad} ${side} ${source}`
          assert.equal(sent.length,count+1,label)
          const {strongMagnitude,weakMagnitude}=sent.at(-1)
          const expectStrong=source==='ABS'||(side<0)!==(reverseRoad&&source!=='steering')
          assert.equal(strongMagnitude/0.8>weakMagnitude/0.6,expectStrong,label)
        }
        for(const peak of [0.65,1]){
          const wheel={side,load:3000,staticLoad:3000,curbPeak:peak,abs:true}
          const count=sent.length
          clock+=160;frame();feedback({started:true,clock:1,speed:28,wheels:[wheel]});await new Promise(resolve=>setImmediate(resolve))
          assert.equal(sent.length,count+1)
          const {strongMagnitude,weakMagnitude}=sent.at(-1)
          const left=(side<0)!==reverseRoad
          assert(Math.abs(strongMagnitude-0.75*0.8*Math.max(0.48,peak*0.69*(left?0.79:0.31)))<1e-8)
          assert(Math.abs(weakMagnitude-0.75*0.6*Math.max(0.27,peak*0.69*(left?0.31:0.79)))<1e-8)
        }
      }
    }
    console.log('Independent road feedback direction, physical grip gains and unaffected steering and ABS passed')
  }finally{
    keys.clear()
    for(const [key,descriptor] of Object.entries(original)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor)
      else delete globalThis[key]
    }
  }
}

async function unitDiagnostics(){
  const {axisCandidates,axisSample,buttonSample,comparePadLayout,controllerReport,drivingPulse,identifyBinding,mappingWarnings,parsePadBackup,pedalNoise,pedalTravelIssue,pedalWarnings,recordSensorFrame,recordSteeringTravel,returnedPedal,samplePedalTravel,searchByControl,sensorTrace,shortcutEdge,steeringNoise,triggerLevels,windowStats}=await import('./controls.js')
  const pads=[0,1].map(index=>({key:'pad'+index,slot:index+1,index,pad:{axes:[0],buttons:[{value:1},{value:0}]}}))
  const search=searchByControl(pads,0)
  assert.equal(search(pads,10),undefined)
  assert.equal(search(pads,20),undefined)
  pads[1].pad.buttons[0].value=0
  search(pads,40)
  pads[1].pad.buttons[0].value=1
  assert.equal(search(pads,50),undefined)
  assert.equal(search(pads,450),undefined)
  assert.equal(search(pads,460).candidate,pads[1])
  const retry=searchByControl(pads,0)
  pads[0].pad.buttons[1].value=NaN
  retry(pads,10)
  pads[0].pad.buttons[1].value=1
  assert.equal(retry(pads,20),undefined)
  assert.equal(retry(pads,30),undefined)
  pads[0].pad.buttons[1].value=0
  retry(pads,40)
  pads[0].pad.buttons[1].value=pads[1].pad.buttons[1].value=1
  assert.match(retry(pads,50).message,/多只手柄/)
  assert.match(searchByControl(pads,0)(pads,12000).message,/超时/)
  assert.match(searchByControl(pads,0)(pads.slice(1),100).message,/变化/)
  const layoutSearch=searchByControl(pads,0)
  pads[1].pad.axes.push(0)
  assert.match(layoutSearch(pads,100).message,/变化/)
  const wheel={key:'wheel',slot:1,index:2,pad:{axes:[0.12,-1],buttons:[]}}
  const devices=[...pads,wheel]
  const heldAxis=()=>{
    wheel.pad.axes[1]=-1
    const find=searchByControl(devices,0)
    wheel.pad.axes[1]=-0.75
    for(const time of [10,80,140,200])assert.equal(find(devices,time),undefined)
    return find
  }
  const findWheel=heldAxis()
  wheel.pad.axes[1]=-0.9;assert.equal(findWheel(devices,220),undefined)
  wheel.pad.axes[1]=-0.99;assert.equal(findWheel(devices,260),undefined)
  wheel.pad.axes[1]=-0.8;assert.equal(findWheel(devices,285),undefined)
  wheel.pad.axes[1]=-0.99;assert.equal(findWheel(devices,310),undefined)
  assert.equal(findWheel(devices,344),undefined)
  assert.equal(findWheel(devices,345).candidate,wheel)
  const interrupted=heldAxis()
  wheel.pad.axes[1]=-1;assert.equal(interrupted(devices,460),undefined)
  const corrupted=heldAxis()
  wheel.pad.axes[1]=NaN;assert.match(corrupted(devices,220).message,/异常/)
  const competing=heldAxis()
  pads[0].pad.buttons[0].value=0;competing(devices,220)
  pads[0].pad.buttons[0].value=1;assert.match(competing(devices,240).message,/同时响应/)
  const hybrid={key:'hybrid',slot:1,index:0,pad:{axes:[0],buttons:[{value:0}]}}
  const hybridSearch=searchByControl([hybrid],0)
  hybrid.pad.axes[0]=0.5
  for(const time of [10,80,140,200])assert.equal(hybridSearch([hybrid],time),undefined)
  hybrid.pad.axes[0]=0.02
  assert.equal(hybridSearch([hybrid],220),undefined)
  assert.equal(hybridSearch([hybrid],255).candidate,hybrid)
  const hybridButton=searchByControl([hybrid],300)
  hybrid.pad.axes[0]=0.9;hybrid.pad.buttons[0].value=1
  assert.equal(hybridButton([hybrid],320),undefined)
  assert.match(hybridButton([hybrid],340).message,/B0/)
  const findTrigger=announce=>{
    hybrid.pad.buttons[0].value=0.1
    const find=searchByControl([hybrid],0,announce)
    const sample=(time,value)=>{hybrid.pad.buttons[0].value=value;return find([hybrid],time)}
    for(const time of [20,140,260,360])assert.equal(sample(time,0.32),undefined)
    return sample
  }
  const findShort=findTrigger()
  assert.equal(findShort(390,0.1),undefined)
  assert.equal(findShort(410,0.2),undefined)
  assert.equal(findShort(435,0.1),undefined)
  assert.equal(findShort(475,0.1).candidate,hybrid)
  assert.match(findTrigger()(390,NaN).message,/扳机信号异常/)
  for(const [rest,full] of [[0.92,0.08],[0.86,0.65]]){
    hybrid.pad.buttons[0].value=full
    const hints=[]
    const find=searchByControl([hybrid],0,message=>hints.push(message),()=>({brake:'b0',brakeRange:{rest,full}}))
    const sample=(time,value)=>{hybrid.pad.buttons[0].value=value;return find([hybrid],time)}
    for(const time of [10,60,110])assert.equal(sample(time,rest),undefined)
    for(const time of [150,250,370,480])assert.equal(sample(time,full),undefined)
    assert.match(hints[0],/完全松开 B0/)
    assert.equal(sample(490,rest),undefined)
    assert.equal(sample(524,rest),undefined)
    assert.equal(sample(525,rest).candidate,hybrid)
  }
  const findHints=[]
  const lostTrigger=findTrigger(message=>findHints.push(message))
  assert.equal(lostTrigger(710,0.1),undefined);assert.equal(lostTrigger(755,0.1),undefined)
  assert.equal(findHints.length,2);assert.match(findHints[0],/完全松开 B0/);assert.match(findHints[1],/采样中断/)
  const previous={pause:false,cam:false}
  assert(shortcutEdge(previous,'pause',true,400,80))
  assert(!shortcutEdge(previous,'pause',false,410,80))
  assert(!shortcutEdge(previous,'pause',true,420,80))
  assert(shortcutEdge(previous,'cam',true,425,80))
  assert(!shortcutEdge(previous,'pause',true,520,80))
  assert(!shortcutEdge(previous,'pause',false,521,80))
  assert(shortcutEdge(previous,'pause',true,522,80))
  const hardware={buttons:Array(17),axes:Array(4)}
  assert.deepEqual(mappingWarnings({throttle:'p1',brake:'n1'},hardware),[])
  assert.match(mappingWarnings({throttle:'p1',brake:'f1'},hardware)[0],/同时控制油门、刹车/)
  const sharedPedals={throttle:'p1',brake:'n1',brakeRange:{rest:0.9,full:0.1}}
  assert.match(mappingWarnings(sharedPedals,hardware)[0],/刹车 100% 同时生效/)
  const fullAxis={throttle:'f1',brake:'r1',throttleRange:{rest:0.5,full:1},brakeRange:{rest:0.5,full:1}}
  assert.deepEqual(mappingWarnings(fullAxis,hardware),[])
  const biased={...fullAxis,throttleRange:{rest:0.46,full:1}}
  assert.equal(pedalWarnings(fullAxis,hardware),'')
  assert.match(pedalWarnings(biased,hardware),/同时生效/)
  assert.match(pedalWarnings({throttle:'b2',brake:'b2'},hardware),/同一按键/)
  assert.equal(pedalWarnings({throttle:'p3',brake:'b3'},hardware),'')
  assert.match(pedalWarnings({throttle:'-',brake:'b25'},hardware),/分配油门、刹车/)
  assert.match(mappingWarnings(biased,hardware)[0],/同时生效/)
  assert.deepEqual(mappingWarnings({...biased,throttleDead:0.08},hardware),[])
  assert.deepEqual(mappingWarnings({...biased,throttleExpo:2},hardware),[])
  const leverPair={throttle:'p1',hand:'n1',analogHand:true,handRange:{rest:0.9,full:0.1}}
  assert.match(mappingWarnings(leverPair,hardware)[0],/油门、手刹.*手刹 100% 同时生效/)
  assert.deepEqual(mappingWarnings({...leverPair,analogHand:false},hardware),[])
  assert.deepEqual(mappingWarnings({...leverPair,handRange:{rest:0.1,full:0.9}},hardware),[])
  const sharedAxis=mappingWarnings({...fullAxis,analogHand:true,hand:'f1'},hardware)
  assert.equal(sharedAxis.length,2);assert.match(sharedAxis[0],/油门、手刹/);assert.match(sharedAxis[1],/刹车、手刹/)
  assert.match(mappingWarnings({pause:'b21'},hardware)[0],/不可用/)
  assert.match(mappingWarnings({hand:'b15'},hardware)[0],/下一辆车/)
  assert.match(mappingWarnings({pause:'b9',cam:'b9',reset:'b9'},hardware)[0],/仅执行开始/)
  assert.match(mappingWarnings({heat:'b10',reset:'b10'},hardware)[0],/仅执行胎温与磨耗/)
  assert.match(mappingWarnings({cam:'b9',reset:'b9'},hardware)[0],/仅执行切换视角/)
  const events=[]
  buttonSample(events,3,0,100)
  buttonSample(events,3,0.42,120)
  buttonSample(events,3,0.93,130)
  buttonSample(events,3,0.8,140)
  const released=buttonSample(events,3,0,175)
  assert.equal(released.presses,1);assert.equal(released.releases,1)
  assert.equal(released.peak,0.93);assert.equal(released.lastHold,45)
  assert.equal(buttonSample(events,3,NaN,180).invalid,1)
  assert.equal(buttonSample(events,3,1,198).presses,1)
  assert.equal(buttonSample(events,3,NaN,235).down,null)
  assert.equal(buttonSample(events,3,0,276).releases,1)
  assert.equal(events[3].lastHold,45)
  assert.equal(buttonSample(events,3,1,320).presses,2)
  assert.equal(buttonSample(events,3,0,375).lastHold,55)
  assert.equal(events[3].shortPresses,0);assert.equal(events[3].shortGaps,0)
  const switches=[]
  for(const [now,value] of [[100,1],[110,0],[145,1],[180,0],[200,1],[216,0],[256,1],[261,NaN],[268,0],[276,1]])buttonSample(switches,0,value,now)
  assert.equal(switches[0].shortPresses,1);assert.equal(switches[0].shortGaps,1)
  assert.deepEqual(switches[0].lastShort,{down:true,spanMs:16})
  const interruptedKey={times:new Float64Array(32),values:[],buttons:[],cursor:0,interruptions:0}
  for(const [time,value] of [[100,0],[120,1],[180,1],[480,1],[500,0],[560,1],[740,1],[900,1],[990,0]]){
    recordSensorFrame(interruptedKey,time)
    buttonSample(interruptedKey.buttons,0,value,time)
  }
  const heldKey=interruptedKey.buttons[0]
  assert.equal(interruptedKey.interruptions,1)
  assert.equal(heldKey.shortPresses,0)
  assert.equal(heldKey.shortGaps,0)
  assert.equal(heldKey.presses,2)
  assert.equal(heldKey.releases,2)
  assert.equal(heldKey.lastHold,430)
  const rollback={times:new Float64Array(8),values:[],buttons:[],cursor:0,ranges:[]}
  for(const [time,value] of [[900,0],[920,1],[890,0],[920,1],[940,0]]){
    recordSensorFrame(rollback,time)
    buttonSample(rollback.buttons,0,value,time)
    axisSample(rollback.ranges,0,value,time)
  }
  assert.equal(rollback.interruptions,1)
  assert.deepEqual(Array.from(rollback.times).filter(Boolean),[890,920,940])
  assert.equal(rollback.ranges[0].spikes,1)
  assert.equal(rollback.buttons[0].shortPresses,1)
  assert.equal(rollback.buttons[0].shortGaps,0)
  const legacy={steer:'i2',throttle:'f1',brake:'b6',brakeRange:{rest:0.92,full:0.08}}
  const migrated=parsePadBackup(legacy,'Standard Pad 1')
  assert(migrated.legacy);assert.equal(migrated.profile.strength,0.75)
  assert.deepEqual(migrated.profile.brakeRange,legacy.brakeRange)
  const padded=parsePadBackup({...legacy,steer:'i02',brake:'b006',hand:'b015'},'Standard Pad 1')
  assert.equal(padded.profile.steer,'i2');assert.equal(padded.profile.hand,'b15')
  assert.equal(padded.profile.brake,'b6');assert.deepEqual(padded.profile.brakeRange,legacy.brakeRange)
  assert.throws(()=>parsePadBackup({...legacy,hand:'b9007199254740992'},'Standard Pad 1'),/手刹/)
  const wrapped={format:'apex6-pad-profile',version:1,deviceId:'Standard Pad 1',profile:migrated.profile}
  const originalProfile={...migrated.profile}
  delete originalProfile.turnLeft
  delete originalProfile.turnRight
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.turnLeft,'-')
  assert.equal(parsePadBackup({...legacy,turnRight:'b15'},wrapped.deviceId).profile.turnRight,'b15')
  assert.throws(()=>parsePadBackup({...legacy,turnRight:'p3'},wrapped.deviceId),/按键右转/)
  delete originalProfile.leftTriggerGain
  delete originalProfile.rightTriggerGain
  delete originalProfile.throttleMotor
  delete originalProfile.brakeMotor
  const originalMotors=parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile
  assert.equal(originalMotors.throttleMotor,'auto');assert.equal(originalMotors.brakeMotor,'auto')
  assert.equal(originalMotors.leftTriggerGain,1);assert.equal(originalMotors.rightTriggerGain,1)
  const tunedMotors=parsePadBackup({...legacy,leftTriggerGain:0,rightTriggerGain:0.55,throttleMotor:'right',brakeMotor:'off'},wrapped.deviceId).profile
  assert.throws(()=>parsePadBackup({...legacy,brakeMotor:'inverted'},wrapped.deviceId),/brakeMotor/)
  assert.throws(()=>parsePadBackup({...legacy,throttleMotor:'toString'},wrapped.deviceId),/throttleMotor/)
  assert.equal(tunedMotors.leftTriggerGain,0);assert.equal(tunedMotors.rightTriggerGain,0.55)
  assert.throws(()=>parsePadBackup({...legacy,leftTriggerGain:-0.1},wrapped.deviceId),/leftTriggerGain/)
  assert.throws(()=>parsePadBackup({...legacy,rightTriggerGain:1.1},wrapped.deviceId),/rightTriggerGain/)
  delete originalProfile.drs
  delete originalProfile.heat
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.heat,'-')
  assert.equal(parsePadBackup({...wrapped,profile:{...originalProfile,heat:'b10'}},wrapped.deviceId).profile.heat,'b10')
  delete originalProfile.wheelSteer
  delete originalProfile.reversePull
  delete originalProfile.reverseRoad
  delete originalProfile.steeringGain
  for(const field of ['strongGain','weakGain']){
    delete originalProfile[field]
    assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile[field],1)
    assert.equal(parsePadBackup({...legacy,[field]:0.35},wrapped.deviceId).profile[field],0.35)
    assert.throws(()=>parsePadBackup({...legacy,[field]:0.09},wrapped.deviceId),new RegExp(field))
    assert.throws(()=>parsePadBackup({...legacy,[field]:1.1},wrapped.deviceId),new RegExp(field))
  }
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.steeringGain,1)
  assert.equal(parsePadBackup({...legacy,steeringGain:0},wrapped.deviceId).profile.steeringGain,0)
  assert.throws(()=>parsePadBackup({...legacy,steeringGain:1.01},wrapped.deviceId),/steeringGain/)
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.reversePull,false)
  assert.equal(parsePadBackup({...legacy,reversePull:true},wrapped.deviceId).profile.reversePull,true)
  assert.throws(()=>parsePadBackup({...legacy,reversePull:1},wrapped.deviceId),/reversePull/)
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.reverseRoad,false)
  assert.equal(parsePadBackup({...legacy,reverseRoad:true},wrapped.deviceId).profile.reverseRoad,true)
  assert.throws(()=>parsePadBackup({...legacy,reverseRoad:1},wrapped.deviceId),/reverseRoad/)
  delete originalProfile.wheelTravel
  delete originalProfile.fastWheel
  delete originalProfile.fastStick
  delete originalProfile.reserveGain
  delete originalProfile.gripBoost
  const legacySettings=parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile
  assert.equal(legacySettings.fastWheel,false)
  assert.equal(legacySettings.fastStick,false)
  assert.equal(parsePadBackup({...legacy,fastStick:true},wrapped.deviceId).profile.fastStick,true)
  assert.throws(()=>parsePadBackup({...legacy,fastStick:'true'},wrapped.deviceId),/fastStick/)
  assert.equal(legacySettings.reserveGain,0.75)
  assert.equal(legacySettings.gripBoost,0)
  for(const gripBoost of [0,0.05,0.35])assert.equal(parsePadBackup({...legacy,gripBoost},wrapped.deviceId).profile.gripBoost,gripBoost)
  for(const value of [-0.01,0.36,NaN,'0.2',false])assert.throws(()=>parsePadBackup({...legacy,gripBoost:value},wrapped.deviceId),/gripBoost/)
  assert.equal(parsePadBackup({...legacy,fastWheel:true},wrapped.deviceId).profile.fastWheel,true)
  assert.equal(parsePadBackup({...legacy,reserveGain:0},wrapped.deviceId).profile.reserveGain,0)
  for(const value of [-0.01,1.01,NaN,'0.4',false])assert.throws(()=>parsePadBackup({...legacy,reserveGain:value},wrapped.deviceId),/reserveGain/)
  assert.throws(()=>parsePadBackup({...legacy,fastWheel:'true'},wrapped.deviceId),/fastWheel/)
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.wheelTravel,0)
  assert.throws(()=>parsePadBackup({...legacy,wheelTravel:-900},wrapped.deviceId),/wheelTravel/)
  for(const wheelTravel of [1,95,587,1027,2160])assert.equal(parsePadBackup({...legacy,wheelTravel},wrapped.deviceId).profile.wheelTravel,wheelTravel)
  for(const wheelTravel of [2161,900.5,'360',Infinity])assert.throws(()=>parsePadBackup({...legacy,wheelTravel},wrapped.deviceId),/wheelTravel/)
  delete originalProfile.shiftUp
  delete originalProfile.shiftDown
  delete originalProfile.handDead
  delete originalProfile.analogHand
  delete originalProfile.throttleExpo
  delete originalProfile.brakeExpo
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.throttleExpo,1)
  assert.throws(()=>parsePadBackup({...legacy,brakeExpo:2.6},wrapped.deviceId),/brakeExpo/)
  assert.throws(()=>parsePadBackup({...legacy,throttleExpo:0.95},wrapped.deviceId),/throttleExpo/)
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.analogHand,false)
  assert.throws(()=>parsePadBackup({...legacy,handDead:0.21},wrapped.deviceId),/handDead/)
  assert.throws(()=>parsePadBackup({...legacy,hand:'f1',handRange:{rest:0.6,full:0.59}},wrapped.deviceId),/手刹/)
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.shiftUp,'-')
  assert.equal(parsePadBackup({...wrapped,profile:{...originalProfile,shiftDown:'b4'}},wrapped.deviceId).profile.shiftDown,'b4')
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.wheelSteer,false)
  assert.equal(parsePadBackup({...wrapped,profile:{...originalProfile,wheelSteer:true}},wrapped.deviceId).profile.wheelSteer,true)
  assert.throws(()=>parsePadBackup({...legacy,wheelSteer:1},wrapped.deviceId),/wheelSteer/)
  assert.equal(parsePadBackup({...wrapped,profile:originalProfile},wrapped.deviceId).profile.drs,'-')
  assert.equal(parsePadBackup({...wrapped,profile:{...originalProfile,drs:'b4'}},wrapped.deviceId).profile.drs,'b4')
  const layout={axes:4,buttons:17,mapping:''}
  assert(!comparePadLayout(layout,hardware,migrated.profile).requiresReview)
  assert(comparePadLayout(null,hardware,migrated.profile).requiresReview)
  assert(comparePadLayout({...layout,mapping:'standard'},hardware,migrated.profile).requiresReview)
  assert(comparePadLayout(layout,hardware,{...migrated.profile,hand:'b22'}).requiresReview)
  assert.throws(()=>parsePadBackup({...wrapped,layout:{...layout,buttons:-1}},wrapped.deviceId),/布局/)
  assert.deepEqual(parsePadBackup(wrapped,wrapped.deviceId).profile,migrated.profile)
  assert.throws(()=>parsePadBackup({...wrapped,version:2},wrapped.deviceId),/版本/)
  assert.throws(()=>parsePadBackup(wrapped,'Standard Pad 2'),/型号/)
  assert.throws(()=>parsePadBackup({...legacy,brakeRange:{rest:0.5,full:0.5}},wrapped.deviceId),/行程/)
  const minimum={...legacy,center:Math.fround(0.4),steerLow:Math.fround(0.3),steerHigh:Math.fround(0.5),brakeRange:{rest:Math.fround(0.5),full:Math.fround(0.4)}}
  const minimumProfile=parsePadBackup(minimum,wrapped.deviceId).profile
  assert.equal(minimumProfile.steerLow,minimum.steerLow)
  assert.equal(minimumProfile.steerHigh,minimum.steerHigh)
  assert.deepEqual(minimumProfile.brakeRange,minimum.brakeRange)
  assert.throws(()=>parsePadBackup({...minimum,steerLow:0.3001},wrapped.deviceId),/steerLow/)
  assert.throws(()=>parsePadBackup({...minimum,brakeRange:{rest:0.5,full:0.4001}},wrapped.deviceId),/行程/)
  assert.throws(()=>parsePadBackup({...legacy,steer:'b2'},wrapped.deviceId),/转向/)
  assert.throws(()=>parsePadBackup({...legacy,dead:2},wrapped.deviceId),/dead/)
  assert.throws(()=>parsePadBackup({...legacy,debounce:250},wrapped.deviceId),/debounce/)
  assert.throws(()=>parsePadBackup({...legacy,brake:undefined},wrapped.deviceId),/刹车/)
  assert.throws(()=>parsePadBackup({},wrapped.deviceId),/缺少/)
  const times=[100,1500,1600,1700,1800,2000,2100,2200,2300,2400,2500]
  const range=windowStats([1,0.03,0.02,0.04,0.02,0.04,0.03,0.03,0.02,0.04,NaN],times,2600)
  assert.equal(range.invalid,1);assert.equal(range.count,9);assert(range.ready)
  assert(Math.abs(range.mean-0.03)<0.00001);assert(Math.abs(range.spread-0.02)<0.00001)
  assert(!windowStats([1],[100],3000).ready)
  const wheelProfile={center:0.12,steerLow:-0.28,steerHigh:0.92}
  const highRate={times:new Float64Array(2048),values:Array.from({length:3},()=>new Float64Array(2048)),cursor:0,interruptions:0,buttons:[{down:true}],raw:[0,0,0]}
  for(let index=1;index<=2200;index++){
    highRate.raw[0]=index===2187?NaN:0.12
    highRate.raw[1]=index===2187?0.7:0
    recordSensorFrame(highRate,index*4)
  }
  const steeringReading=windowStats(highRate.values[0],highRate.times,highRate.now)
  assert.equal(steeringReading.invalid,1);assert.equal(steeringReading.count,500)
  assert.equal(sensorTrace(highRate,migrated.profile,0).split('M').length,3)
  const trace={times:[3500,1200,1500,2500],values:[[-1,0,1,0],[-1,0,1,NaN]],now:3500,cursor:1}
  assert.equal(sensorTrace(trace,migrated.profile,0),'M0.0 34.0L200.0 18.0L400.0 2.0')
  assert.equal(sensorTrace(trace,migrated.profile,1),'M0.0 2.0M400.0 34.0')
  assert.equal(sensorTrace(trace,{...migrated.profile,steer:'-'},0),'')
  assert.equal(steeringNoise(steeringReading,wheelProfile),null)
  assert.equal(windowStats(highRate.values[1],highRate.times,highRate.now).maximum,0.7)
  recordSensorFrame(highRate,highRate.now+251)
  assert.equal(highRate.interruptions,1);assert.equal(highRate.buttons[0].down,null)
  assert.equal(windowStats(highRate.values[0],highRate.times,highRate.now).count,1)
  const quiet=windowStats(Array.from({length:40},(_,index)=>index%2?0.1:0.11),Array.from({length:40},(_,index)=>100+index*45),1900)
  const stale=windowStats(Array(32).fill(0.025),Array.from({length:32},(_,index)=>100+index*48),2000)
  assert.equal(stale.ready,false);assert.equal(stale.span,0);assert.equal(steeringNoise(stale,wheelProfile),null)
  const drift=steeringNoise(quiet,wheelProfile)
  assert(Math.abs(drift.peak-0.05)<0.0001);assert.equal(drift.dead,0.06)
  const sensor={...hardware,id:'Private ID 1981',mapping:'Private mapping',vibrationActuator:{playEffect(){},reset(){}},hapticActuators:[{pulse(){}}]}
  const stats={name:sensor.id,now:1940,interruptions:3,times:Float64Array.from({length:40},(_,index)=>100+((index+7)%40)*45),values:[Array(40).fill(0.1),Array(40).fill(-1),Array(40).fill(NaN)],raw:[0.1,-1,NaN],output:[0,0,0],axes:[NaN,-1,0.1],ranges:[undefined,{min:-1,max:1},{min:0.1,max:0.2}],axisInvalid:[5],buttons:[events[3]]}
  const report=controllerReport(stats,{...migrated.profile,...wheelProfile},sensor)
  assert.equal(report.inputs.steer.advice,null)
  const narrowTurn={...migrated.profile,center:0,steerLow:-0.1,steerHigh:0.12}
  for(const [value,steer,pattern] of [[0.135,'i2',/左转读数.*12\.5%.*最左/],[-0.12,'i2',/右转读数.*20\.0%.*最右/],[0.15,'a2',/右转读数.*25\.0%.*最右/],[-0.12,'a2',/左转读数.*20\.0%.*最左/]]){
    const heldTurn={...stats,values:[Array(40).fill(value),...stats.values.slice(1)],raw:[value,-1,NaN]}
    const heldInput=controllerReport(heldTurn,{...narrowTurn,steer},sensor).inputs.steer
    assert.match(heldInput.advice,pattern)
    assert.equal(Math.abs(heldInput.output),1)
  }
  assert(!JSON.stringify(report).includes('Private'))
  assert.equal(report.layout.mapping,'custom');assert.equal(report.bindings.steer,'i2')
  assert.equal(report.turnKeys,undefined)
  const turnKeys={turnLeft:stats.times.map(()=>0),turnRight:stats.times.map(()=>0)}
  const latest=stats.times.indexOf(Math.max(...stats.times))
  turnKeys.turnLeft[latest]=1
  turnKeys.turnRight[latest]=0.86
  const digitalReport=controllerReport({...stats,turnKeys},{...migrated.profile,turnLeft:'b0',turnRight:'b1'},sensor)
  assert.equal(digitalReport.turnKeys.simultaneous,1)
  assert.equal(digitalReport.turnKeys.turnLeft.length,digitalReport.trace.offsetMs.length)
  assert.equal(digitalReport.turnKeys.turnRight.at(-1),0.86)
  assert.equal(report.timing.medianMs,45);assert.equal(report.timing.p95Ms,45);assert.equal(report.timing.interruptions,3)
  const stamped=stats.times.map(time=>time-5)
  const measureTimestamp=stamps=>controllerReport({...stats,stamps},migrated.profile,sensor).timing.timestamp
  const measuredStamp=measureTimestamp(stamped)
  assert.equal(measuredStamp.status,'ready');assert.equal(measuredStamp.changes,39)
  assert.equal(measuredStamp.medianAgeMs,5);assert.equal(measuredStamp.p95AgeMs,5)
  assert.equal(measuredStamp.observedHz,1000/45)
  for(const [value,status] of [[0,'unavailable'],[NaN,'unavailable'],[Infinity,'unavailable'],[1e12,'unavailable'],[5,'sparse']]){
    const invalid=measureTimestamp(stamped.map(()=>value))
    assert.equal(invalid.status,status);assert.equal(invalid.observedHz,null);assert.equal(invalid.medianAgeMs,null)
  }
  const reversed=stamped.slice();reversed[latest]=10
  assert.equal(measureTimestamp(reversed).status,'nonmonotonic')
  const repeated=measureTimestamp(stats.times.map(time=>95+Math.floor((time-100)/90)*90))
  assert.equal(repeated.changes,19);assert.equal(repeated.medianAgeMs,5)
  const delayed={...stats,now:stats.now+5000,times:stats.times.map(time=>time+5000),stamps:stamped}
  const staleUpdates=controllerReport(delayed,migrated.profile,sensor).timing.timestamp
  assert.equal(staleUpdates.status,'stale');assert.equal(staleUpdates.stale,39)
  assert.equal(staleUpdates.observedHz,null);assert.equal(staleUpdates.medianAgeMs,null)
  for(const mainFault of [true,false])for(const stale of [true,false]){
    const readings=Array.from(stats.times,(_,index)=>index%2?0.023:0)
    const normal=stale?stamped.map(stamp=>stamp+5000):stamped
    const faulty=stale?stamped:reversed
    const profile=parsePadBackup({steer:'a0',throttle:'b0',brake:'b1',dead:0}).profile
    const values={throttle:readings,brake:readings}
    const pedals={profile,values,stamps:mainFault?normal:faulty}
    const capture={...(stale?delayed:stats),stamps:mainFault?faulty:normal,values:[readings,readings,readings],raw:[0,0,0],pedals}
    const sample=controllerReport(capture,profile,sensor)
    assert.equal(sample.inputs.steer.suggestedDead,mainFault?null:0.03)
    assert.equal(sample.inputs.throttle.advice===null,mainFault)
    assert.equal(sample.pedals.inputs.brake.advice===null,!mainFault)
    assert.deepEqual(sample.trace.raw.steer,sample.pedals.raw.brake)
  }
  console.log('Four stale and reversed device clocks isolate stationary suggestions without removing the signal trace')
  {
    const times=Float64Array.from({length:40},(_,index)=>100+Math.floor(index/2)*90)
    const readings=Array.from(times,(_,index)=>index%2?0.023:0)
    const profile=parsePadBackup({steer:'a0',throttle:'b0',brake:'b1',dead:0}).profile
    const pedals={profile,values:{throttle:readings,brake:readings}}
    const capture={...stats,times,values:[readings,readings,readings],raw:[0,0,0],pedals}
    const duplicate=controllerReport(capture,profile,sensor)
    assert.equal(duplicate.timing.duplicates,20)
    assert.equal(duplicate.timing.observedHz,null)
    assert.equal(duplicate.inputs.steer.suggestedDead,null)
    assert.equal(duplicate.inputs.throttle.advice,null)
    assert.equal(duplicate.pedals.inputs.brake.advice,null)
    assert.deepEqual(duplicate.trace.raw.steer,readings)
  }
  for(const rate of [4,8,12,20,30,60,120,144,240,500,1000]){
    const frames={...stats,times:new Float64Array(2048),values:Array.from({length:3},()=>new Float64Array(2048)),cursor:0,interruptions:0,buttons:[],raw:[0.12,-1,0.92],now:0}
    for(let frame=1;frame<=rate*3;frame++)recordSensorFrame(frames,frame*1000/rate)
    const measured=controllerReport(frames,{...migrated.profile,...wheelProfile},sensor)
    assert.equal(measured.timing.samples,rate*2+1)
    assert(Math.abs(measured.timing.observedHz-rate)<1e-7)
    assert.equal(measured.timing.interruptions,0)
    assert(Math.abs(measured.timing.medianMs-1000/rate)<1e-7)
    assert.equal(measured.trace.offsetMs[0],-2000)
    assert.equal(measured.trace.offsetMs.at(-1),0)
    assert.equal(measured.inputs.steer.suggestedDead,rate>=12?0:null)
  }
  assert.equal(report.trace.offsetMs.length,report.timing.samples)
  assert.equal(report.trace.offsetMs[0],-1840);assert.equal(report.trace.offsetMs.at(-1),-85)
  assert.equal(report.trace.raw.throttle.at(-1),-1);assert.equal(report.trace.output.throttle.at(-1),0)
  assert.equal(report.trace.raw.brake.at(-1),null);assert.equal(report.trace.output.brake.at(-1),null)
  assert(!report.trace.targetDegrees)
  const car={type:'F',id:1},linearWheel={...migrated.profile,dead:0,expo:1,wheelSteer:true,wheelTravel:900}
  const wheelHistory={...stats,...trace,car,values:[[-1,0,0.2,NaN],trace.values[1],Array(4).fill(0.92)]}
  const wheelReport=controllerReport(wheelHistory,linearWheel,sensor)
  assert.equal(wheelReport.inputs.steer.vehicleTravel,360)
  assert.deepEqual(wheelReport.trace.output.steer,[-0.2,null,1])
  assert.deepEqual(wheelReport.trace.targetDegrees,[-90,null,180])
  assert.equal(wheelReport.fastWheel,false)
  assert.equal(wheelReport.steeringResponse.mode,'smooth')
  assert.equal(wheelReport.steeringResponse.steps,0)
  assert.equal(wheelReport.steeringResponse.peakDegrees,null)
  assert.equal(wheelReport.trace.rackDegrees[1],null)
  const fastReport=controllerReport(wheelHistory,{...linearWheel,fastWheel:true,reserveGain:0.35,gripBoost:0.21},sensor)
  assert.equal(fastReport.fastWheel,true)
  assert.equal(fastReport.steeringResponse.mode,'fast')
  assert.equal(fastReport.vibration.reserveGain,0.35)
  assert.equal(fastReport.vibration.gripBoost,0.21)
  {
    const times=Array.from({length:101},(_,index)=>50+20*index)
    const values=times.map((_,index)=>index%2?0.198:0.202)
    const readings={...stats,car,times,cursor:0,now:2050,stamps:times.map(time=>time-2),values:[values,values,values],raw:[0.202,0.202,0.202]}
    const profile={...linearWheel,steer:'a0',center:0,steerLow:-1,steerHigh:1}
    const observed=controllerReport(readings,profile,sensor)
    assert.equal(observed.dampingReference.band,0.01)
    assert.equal(observed.trace.dampedSteer,undefined)
    const filtered=controllerReport(readings,{...profile,steerDamping:0.01},sensor)
    assert.equal(filtered.dampingReference,undefined)
    assert.equal(filtered.steeringDamping.adjusted,100)
    assert.deepEqual(filtered.trace.output.steer,observed.trace.output.steer)
    assert.notDeepEqual(filtered.trace.targetDegrees,observed.trace.targetDegrees)
    assert.deepEqual(filtered.trace.targetDegrees,filtered.trace.dampedSteer.map(value=>value*180))
    readings.stamps[52]=100
    assert.equal(controllerReport(readings,profile,sensor).dampingReference,undefined)
  }
  assert.equal(sensorTrace(wheelHistory,linearWheel,0),'M0.0 21.2M400.0 2.0')
  assert.equal(sensorTrace(wheelHistory,linearWheel,0,wheelHistory.values[0],car),'M0.0 26.0M400.0 2.0')
  const history=controllerReport({...stats,...trace,values:[...trace.values,Array(4).fill(0.92)]},migrated.profile,sensor).trace
  assert.deepEqual(history.offsetMs,[-2000,-1000,0]);assert.deepEqual(history.raw.steer,[1,0,-1])
  assert.deepEqual(history.output.steer,[-1,0,1]);assert.deepEqual(history.output.throttle,[1,null,0])
  const separate={profile:migrated.profile,values:{throttle:[1,0,-1,NaN],brake:[0.08,0,0.92,0.5]},id:'Private pedals'}
  const splitStamp=controllerReport({...stats,stamps:stamped,pedals:{...separate,stamps:stats.times.map(time=>time-8),values:{throttle:stats.values[1],brake:stats.values[2]}}},migrated.profile,sensor)
  assert.equal(splitStamp.pedals.timestamp.medianAgeMs,8)
  assert.equal(splitStamp.timing.timestamp.medianAgeMs,5)
  const splitReport=controllerReport({...stats,...trace,values:[...trace.values,Array(4).fill(0.92)],pedals:separate},migrated.profile,sensor)
  assert(!JSON.stringify(splitReport).includes('Private'))
  assert.deepEqual(splitReport.pedals.raw.throttle,[-1,null,1])
  assert.deepEqual(splitReport.pedals.output.throttle,[0,null,1])
  assert.equal(splitReport.pedals.output.brake.length,splitReport.trace.offsetMs.length)
  assert(Math.abs(splitReport.pedals.output.brake[1]-0.5)<1e-7)
  assert.equal(splitReport.pedals.output.brake.at(-1),1)
  assert.equal(splitReport.pedals.inputs.throttle.status,'recovering')
  assert.equal(splitReport.pedals.inputs.throttle.invalid,1)
  assert.equal(splitReport.pedals.inputs.brake.output,1)
  assert.equal(splitReport.pedals.inputs.brake.rest,0.92)
  assert.equal(splitReport.pedals.inputs.brake.full,0.08)
  const separateIdle={profile:tunedMotors,layout:{axes:2,buttons:7},values:{throttle:Array.from({length:40},(_,index)=>index%2?-1:-0.98),brake:Array(40).fill(0.92)}}
  const quietReport=controllerReport({...stats,pedals:separateIdle},tunedMotors,sensor)
  assert.equal(quietReport.vibration.throttleMotor,'right');assert.equal(quietReport.vibration.brakeMotor,'off')
  assert.deepEqual(quietReport.vibration.driveTriggers,{throttle:'off',brake:'off'})
  const routed={...tunedMotors,throttle:'b7',brake:'b6',throttleMotor:'auto',brakeMotor:'auto',rumble:true,strength:0.75}
  const routeReport=(mapping,profile)=>controllerReport(stats,profile,{...sensor,mapping,buttons:Array(10),vibrationActuator:{effects:['trigger-rumble'],playEffect(){}}}).vibration.driveTriggers
  assert.deepEqual(routeReport('standard',routed),{throttle:'right',brake:'off'})
  assert.deepEqual(routeReport('',routed),{throttle:'off',brake:'off'})
  assert.deepEqual(routeReport('',{...routed,brakeMotor:'right'}),{throttle:'off',brake:'right'})
  assert.deepEqual(routeReport('standard',{...routed,rumble:false}),{throttle:'off',brake:'off'})
  assert.equal(quietReport.vibration.leftTriggerGain,0);assert.equal(quietReport.vibration.rightTriggerGain,0.55)
  assert.equal(quietReport.pedals.inputs.throttle.status,'ready')
  assert.match(quietReport.pedals.inputs.throttle.advice,/油门死区可尝试 2%/)
  assert.equal(quietReport.pedals.inputs.brake.spread,0)
  assert.equal(quietReport.pedals.inputs.brake.advice,'')
  const overtravel=controllerReport({...stats,pedals:{...separateIdle,values:{...separateIdle.values,brake:Array(40).fill(0)}}},tunedMotors,sensor)
  assert.match(overtravel.pedals.inputs.brake.advice,/超过已校准满行程 9\.5%.*刹车已提前/)
  assert.equal(overtravel.pedals.inputs.brake.output,1)
  const missingSplit=controllerReport({...stats,pedals:{...separateIdle,layout:{axes:1,buttons:0}}},migrated.profile,sensor)
  assert.equal(missingSplit.pedals.inputs.throttle.status,'unavailable')
  assert.equal(missingSplit.pedals.inputs.brake.invalid,0)
  assert(!report.pedals)
  const leverProfile={...migrated.profile,hand:'r1',analogHand:true,handDead:0.2,handRange:{rest:0.25,full:0.75}}
  const leverStats={...stats,...trace,values:[...trace.values,Array(4).fill(0.92),[-0.5,1,0.5,-0.1]],raw:[...stats.raw,-0.5],pedals:separate}
  const leverReport=controllerReport(leverStats,leverProfile,sensor)
  assert.deepEqual(leverReport.trace.raw.hand,[0.5,-0.1,-0.5])
  assert.equal(leverReport.inputs.hand.output,1)
  assert.equal(leverReport.inputs.hand.dead,0.2)
  assert.equal(leverReport.trace.output.hand[0],0)
  assert(Math.abs(leverReport.trace.output.hand[1]-0.5)<1e-7)
  assert.equal(sensorTrace(leverStats,leverProfile,3),'M0.0 34.0L200.0 18.0L400.0 2.0')
  assert(!leverReport.pedals.raw.hand)
  assert.equal(report.axes[0].invalid,5);assert.equal(report.axes[0].current,null)
  const ranges=[]
  for(const [index,value] of [0,0.04,-0.83,0.05,0,0.25,0,0.03,1,NaN,0].entries())assert.equal(axisSample(ranges,0,value,index*16),Number.isFinite(value))
  axisSample(ranges,0,0.75,185);axisSample(ranges,0,0,251)
  axisSample(ranges,0,-1,520);axisSample(ranges,0,0,536)
  assert.equal(ranges[0].spikes,2)
  assert.deepEqual(ranges[0].lastSpike,{from:0,peak:0.25,to:0,spanMs:32})
  assert.equal(ranges[0].largestStep,1)
  axisSample(ranges,1,-1,1);axisSample(ranges,1,1,255);axisSample(ranges,1,NaN,260);axisSample(ranges,1,-1,277)
  assert.equal(ranges[1].largestStep,0);assert.equal(ranges[1].spikes,0)
  const spikeReport=controllerReport({...stats,ranges},migrated.profile,sensor)
  assert.equal(spikeReport.axes[0].spikes,2)
  assert.deepEqual(spikeReport.axes[0].lastSpike,ranges[0].lastSpike)
  assert.equal(spikeReport.axes[1].lastSpike,null)
  assert.equal(report.buttons[0].holdMs,55);assert.equal(report.inputs.brake.raw,null)
  const switchReport=controllerReport({...stats,buttons:switches},migrated.profile,sensor)
  assert.equal(switchReport.buttons[0].shortPresses,1);assert.equal(switchReport.buttons[0].shortGaps,1)
  assert.deepEqual(switchReport.buttons[0].lastShort,switches[0].lastShort)
  assert.notEqual(switchReport.buttons[0].lastShort,switches[0].lastShort)
  assert.equal(report.inputs.brake.status,'invalid')
  assert.equal(report.inputs.steer.status,'ready')
  const reconfigured=controllerReport({...stats,raw:[-0.28,0.2,0.5]},{...migrated.profile,...wheelProfile,throttleDead:0.2},sensor)
  assert.equal(reconfigured.inputs.steer.output,1)
  assert(Math.abs(reconfigured.inputs.throttle.output-0.5)<1e-6)
  assert(Math.abs(reconfigured.inputs.brake.output-0.5)<1e-6)
  const progressive=controllerReport({...stats,raw:[-0.28,0.2,0.5]},{...migrated.profile,throttleDead:0.2,throttleExpo:2,brakeExpo:2.5},sensor)
  assert.equal(progressive.inputs.throttle.expo,2)
  assert(Math.abs(progressive.inputs.throttle.output-0.25)<1e-6)
  assert(Math.abs(progressive.inputs.brake.output-0.5**2.5)<1e-6)
  const unmapped=controllerReport(stats,{...migrated.profile,steer:'-',brake:'b22'},sensor)
  assert.equal(unmapped.inputs.steer.status,'unassigned');assert.equal(unmapped.inputs.brake.status,'unavailable')
  for(const entry of [unmapped.inputs.steer,unmapped.inputs.brake,missingSplit.pedals.inputs.throttle]){
    assert.equal(entry.raw,null);assert.equal(entry.output,null);assert.equal(entry.samples,0)
  }
  assert.deepEqual(Object.keys(unmapped.trace.raw),['throttle'])
  assert.equal(unmapped.inputs.brake.invalid,0)
  assert.equal(report.inputs.steer.suggestedDead,0.06)
  assert(Math.abs(report.inputs.steer.meanOffset+0.02)<1e-6)
  assert(report.vibration.dualRumble&&report.vibration.pulse&&report.vibration.reset)
  const motorHistory={'dual-rumble':{complete:2,rejected:0,timeout:0,preempted:0,recovered:0}}
  const lastMotorTiming={totalMs:45,routeMs:45,fallbackWaitMs:0}
  const lastDrive={source:'ABS',type:'trigger-rumble',duration:45,strongMagnitude:0.28,weakMagnitude:0.18,leftTrigger:0.4,rightTrigger:0,vehicle:{speedKmh:132.8,absLevel:0.91,absWheels:3,beforeStrong:0.42,beforeWeak:0.23}}
  const capture=controllerReport({...stats,lastMotorCommand:lastDrive,driveSignals:{abs:lastDrive}},migrated.profile,sensor).vibration
  lastDrive.vehicle.speedKmh=12
  assert.equal(capture.lastCommand.vehicle.speedKmh,132.8);assert.equal(capture.driveSignals.abs.vehicle.speedKmh,132.8)
  assert.notEqual(capture.driveSignals.abs.vehicle,capture.lastCommand.vehicle)
  assert.equal(report.vibration.driveSignals,undefined)
  const snapshot=controllerReport({...stats,motorHistory,lastMotorTiming},migrated.profile,sensor)
  lastMotorTiming.totalMs++
  assert.deepEqual(snapshot.vibration.lastTiming,{totalMs:45,routeMs:45,fallbackWaitMs:0})
  motorHistory['dual-rumble'].complete++
  assert.equal(snapshot.vibration.responses['dual-rumble'].complete,2)
  assert.equal(report.vibration.triggerRumble,false)
  assert(controllerReport(stats,migrated.profile,{...sensor,vibrationActuator:{playEffect(){},effects:['trigger-rumble']}}).vibration.triggerRumble)
  const indexedMotors={0:{effects:{0:'trigger-rumble',length:1},playEffect(){}},1:{pulse(){}},length:2}
  const indexedReport=controllerReport(stats,migrated.profile,{...sensor,vibrationActuator:null,hapticActuators:indexedMotors}).vibration
  assert(indexedReport.triggerRumble&&indexedReport.pulse&&!indexedReport.dualRumble)
  assert.equal(controllerReport(stats,migrated.profile,sensor,true).deviceId,sensor.id)
  assert.equal(controllerReport(stats,migrated.profile,{...sensor,id:'Replacement pad'},true).deviceId,sensor.id)
  assert.throws(()=>parsePadBackup(report,sensor.id),/版本/)
  assert.equal(steeringNoise({...quiet,minimum:0.13,maximum:0.14},wheelProfile).dead,0.03)
  for(const invalid of [{invalid:1},{span:1200},{count:10},{spread:0.03},{maximum:0.7}])assert.equal(steeringNoise({...quiet,...invalid},wheelProfile),null)
  const atRest={...quiet,minimum:0.91,maximum:0.92}
  assert.match(pedalNoise(atRest,migrated.profile,'brake'),/刹车死区可尝试 2%/)
  assert.equal(pedalNoise(atRest,{...migrated.profile,brakeDead:0.02},'brake'),'')
  assert.match(pedalNoise(quiet,migrated.profile,'brake'),/重新校准行程/)
  assert.match(pedalNoise({...quiet,minimum:-1,maximum:-0.98},migrated.profile,'throttle'),/油门死区可尝试 2%/)
  assert.equal(pedalNoise({...quiet,invalid:1},migrated.profile,'throttle'),null)
  assert.match(pedalNoise({...atRest,minimum:0.86,spread:0.06},migrated.profile,'brake'),/静置时行程波动/)
  const shortTriggerProfile={...migrated.profile,throttle:'b7',throttleRange:{rest:0.12,full:0.24}}
  assert.match(pedalNoise({...quiet,minimum:0.255,maximum:0.26},shortTriggerProfile,'throttle'),/满行程 12\.5%.*油门已提前/)
  assert.doesNotMatch(pedalNoise({...quiet,minimum:0.247,maximum:0.25},shortTriggerProfile,'throttle'),/已提前/)
  assert.match(pedalNoise({...quiet,minimum:-0.7,maximum:-0.65},leverProfile,'hand'),/手刹已提前/)
  for(const [rest,full] of [[0.12,0.88],[0.92,0.08]]){
    const capture={rest}
    samplePedalTravel(capture,full,100)
    assert.match(pedalTravelIssue(capture,full,100),/尚未稳定/)
    samplePedalTravel(capture,full,500)
    assert.match(pedalTravelIssue(capture,full,500),/尚未稳定/)
    samplePedalTravel(capture,full,520)
    assert.match(pedalTravelIssue(capture,full,521),/尚未稳定/)
    assert.match(pedalTravelIssue(capture,(rest+full)/2,540),/低于刚才/)
    samplePedalTravel(capture,full+0.006,650)
    samplePedalTravel(capture,full-0.006,720)
    assert.equal(pedalTravelIssue(capture,full+0.005,721),'')
    assert(Math.abs(capture.heldValue-full)<1e-7)
    assert.match(pedalTravelIssue(capture,full+0.02,725),/尚未稳定/)
    assert.match(pedalTravelIssue(capture,NaN,740),/尚未稳定/)
    assert.match(pedalTravelIssue(capture,full,980),/尚未稳定/)
  }
  const crossed={rest:0.5}
  for(const [value,now] of [[0.1,40],[0.1,70],[0.9,90],[0.9,110]])samplePedalTravel(crossed,value,now)
  assert.match(pedalTravelIssue(crossed,0.9,112),/两个方向/)
  for(const [rest,full] of [[0,1],[0.92,0.08],[0.5,0.61]]){
    const pedal={rest,deadline:30000}
    for(const now of [10,100,180,240])samplePedalTravel(pedal,full,now)
    assert.equal(returnedPedal(pedal,full,245),null)
    for(const now of [300,400,475])samplePedalTravel(pedal,rest,now)
    assert.equal(returnedPedal(pedal,rest,475),null)
    samplePedalTravel(pedal,rest,540)
    assert.deepEqual(returnedPedal(pedal,rest,545),{rest,full})
    assert.equal(returnedPedal(pedal,full,545),null)
    assert.equal(returnedPedal(pedal,rest,850),null)
    assert.equal(returnedPedal(pedal,rest,30001),null)
  }
  const incomplete={rest:0,deadline:30000}
  for(const [value,now] of [[1,10],[1,50],[0.68,90],[0.68,170],[0.68,240],[0.68,340],[0,380],[0,460],[0,540],[0,620]])samplePedalTravel(incomplete,value,now)
  assert.equal(returnedPedal(incomplete,0,625),null)
  const sampleSeries=(pedal,values,start)=>values.forEach((value,index)=>samplePedalTravel(pedal,value,start+index*80))
  for(const values of [[0.8,0.82,0.8,0.82],[0,1,0,0],[0.7,0.7,0.7]]){
    const pedal={rest:0,deadline:30000}
    sampleSeries(pedal,values,0)
    sampleSeries(pedal,[0.7,0.7],600)
    sampleSeries(pedal,[0,0,0,0],800)
    assert.equal(pedal.full,undefined)
    assert.equal(returnedPedal(pedal,0,1050),null)
  }
  const short={rest:0.5,deadline:30000}
  sampleSeries(short,[0.61,0.61,0.61,0.61],0)
  assert(short.held)
  sampleSeries(short,[0.5,0.51,0.5,0.5],320)
  assert.equal(returnedPedal(short,0.5,570),null)
  sampleSeries(short,[0.5,0.5],640)
  assert.deepEqual(returnedPedal(short,0.5,730),{rest:0.5,full:0.61})
  sampleSeries(short,[0.2,0.2,0.2,0.2,0.5,0.5,0.5,0.5],800)
  assert.equal(returnedPedal(short,0.5,1370),null)
  assert.match(pedalTravelIssue(short,0.5,1370),/两个方向/)
  const travel={start:0,center:0.2,low:0.2,high:0.2}
  const unstable={start:0,center:0,low:0,high:0}
  for(const [time,value] of [[0,0.7],[60,0.681],[120,0.719],[210,0.7]])recordSteeringTravel(unstable,value,time)
  assert.equal(unstable.high,0)
  const narrow={start:0,center:0,low:-0.16,high:0.18}
  for(const time of [0,60,120,210])recordSteeringTravel(narrow,0.03,time)
  assert(!narrow.ready)
  for(const time of [300,360,420,510])recordSteeringTravel(narrow,0.005,time)
  assert(narrow.ready)
  recordSteeringTravel(narrow,0.017,540)
  assert(!narrow.ready)
  for(const time of [565,625,685])recordSteeringTravel(narrow,0.014,time)
  assert(!narrow.ready)
  recordSteeringTravel(narrow,0.014,750)
  assert(narrow.ready)
  const hold=(value,start)=>{for(const time of [0,60,120,210])assert(recordSteeringTravel(travel,value,start+time))}
  assert(recordSteeringTravel(travel,1,50))
  hold(0.8,100);hold(0.2,400)
  assert(!travel.ready);assert.equal(travel.high,0.8)
  hold(-0.6,800);assert(!travel.ready)
  hold(0.2,1200);assert(travel.ready);assert.equal(travel.low,-0.6)
  assert(!recordSteeringTravel(travel,NaN,1700));assert(!recordSteeringTravel(travel,0.2,30001))
  for(const times of [[0,160,100,220],[0,160,160,220],[0,80,160,NaN]]){
    const steering={start:0,center:0,low:-0.6,high:0.32}
    const pedal={rest:0,deadline:30000}
    for(const [index,time] of times.entries()){
      recordSteeringTravel(steering,index===2?0.001:0,time)
      samplePedalTravel(pedal,index===2?0.999:1,time)
    }
    assert(!steering.ready);assert(!pedal.held);assert.equal(pedal.full,undefined)
    samplePedalTravel(pedal,0,260)
    for(const time of [300,380,460,520]){
      assert(recordSteeringTravel(steering,0,time))
      samplePedalTravel(pedal,1,time)
    }
    assert(steering.ready);assert.equal(steering.low,-0.6);assert.equal(steering.high,0.32)
    assert(pedal.held);assert.equal(pedal.full,1)
    assert.match(pedalTravelIssue(pedal,1,519),/尚未稳定/)
    for(const time of [560,640,720,800])samplePedalTravel(pedal,0,time)
    assert.equal(returnedPedal(pedal,0,799),null)
    assert.equal(returnedPedal(pedal,0,NaN),null)
    assert.deepEqual(returnedPedal(pedal,0,800),{rest:0,full:1})
  }
  const {combinedPedals,stablePedalPoint,sharesFullAxis}=await import('./controls.js')
  for(const [rest,throttle,brake] of [[0.125,0.75,-0.25],[-0.125,-0.75,0.25],[0,0.2,-0.2],[0.8,1,-1]]){
    const pair=combinedPedals(1,rest,throttle,brake)
    assert.equal(sharesFullAxis(pair),true)
    assert.equal(sharesFullAxis({...pair,brake:'f2'}),false)
    assert.equal(sharesFullAxis({...pair,brake:'n1'}),false)
    assert.equal(pair.throttle,throttle>rest?'f1':'r1')
    assert.equal(pair.brake,brake>rest?'f1':'r1')
    for(const [field,end] of [['throttle',throttle],['brake',brake]]){
      const direction=end>rest?1:-1
      assert.equal(pair[field+'Range'].rest,(1+direction*rest)/2)
      assert.equal(pair[field+'Range'].full,(1+direction*end)/2)
    }
    assert.deepEqual(mappingWarnings(pair,{axes:[0,0],buttons:[]}),[])
  }
  for(const sample of [[0,0,0.1,-1],[0,0,0.5,0.8],[1,0,NaN,0.5],[1,0,1,-1.1],[-1,0,1,-1],[0,1,0.5,-1]])assert.equal(combinedPedals(...sample),null)
  const sharedPoint={}
  for(const [time,value,ready] of [[0,0,false],[80,0.01,false],[160,0,false],[220,0.01,true],[221,0.06,false],[290,0.06,false],[365,0.06,false],[441,0.06,true],[700,0.06,false],[710,NaN,false],[750,0.06,false]])assert.equal(stablePedalPoint(sharedPoint,value,time),ready)
  assert.deepEqual(axisCandidates('steer',[0,0],[0.55,0.57]).map(item=>item.index),[1,0])
  assert.deepEqual(axisCandidates('steer',[0,0],[0.1,0.1]),[])
  assert.deepEqual(axisCandidates('throttle',[-1,0],[0,0.8]).map(item=>item.code),['p1','f0'])
  for(const [rest,full,code] of [[-0.44,-0.05,'f0'],[0.54,0.08,'r0'],[0.42,0.6,'p0'],[-0.8,-0.96,'n0'],[-0.09,0.31,'f0'],[0.4,-0.2,'r0'],[-0.01,1,'p0'],[-0.05,0.13,'p0']]){
    for(const field of ['brake','throttle'])assert.equal(axisCandidates(field,[Math.fround(rest)],[Math.fround(full)])[0]?.code,code)
  }
  assert.deepEqual(axisCandidates('brake',[-1],[-0.82]),[])
  assert.deepEqual(axisCandidates('hand',[0],[0.25]),[])
  const intermittent=[0]
  assert.deepEqual(axisCandidates('steer',intermittent,[NaN]),[])
  assert.deepEqual(axisCandidates('steer',intermittent,[0.6]),[])
  assert.equal(axisCandidates('steer',intermittent,[-0.8])[0].code,'i0')
  const identify=(field,frames,analogHand=false)=>{
    const matches=[]
    const state={field,analogHand,buttons:[0],axes:[-1],note:{},deadline:12000,finish:code=>matches.push(code)}
    for(const [time,value,axis=-1] of frames)identifyBinding(state,{buttons:[{value}],axes:[axis]},time)
    return matches
  }
  const dualSignal=[[10,1],[85,1,0.2],[110,1,0.8]]
  assert.deepEqual(identify('throttle',dualSignal),[])
  const dualHold=[...dualSignal,[175,1,0.8],[205,1,0.8]]
  assert.deepEqual(identify('throttle',dualHold),[])
  assert.deepEqual(identify('throttle',[...dualHold,[230,1,0.8]]),['f0'])
  assert.deepEqual(identify('throttle',[[10,0,1],[60,0,0.5],[110,0,0.9],[160,0,0.4]]),[])
  assert.deepEqual(identify('brake',[[10,1],[130,1]]),[])
  assert.deepEqual(identify('brake',[[10,1],[50,1],[130,1]]),['b0'])
  assert.deepEqual(identify('brake',[[10,1],[40,0],[130,1]]),[])
  assert.deepEqual(identify('brake',[[10,1],[430,1]]),[])
  const shortTrigger=[[10,0.38],[130,0.39],[240,0.38],[340,0.38],[400,0.26],[480,0.1]]
  assert.deepEqual(identify('brake',shortTrigger),[])
  const shortRelease=[...shortTrigger,[520,0.02]]
  for(const field of ['brake','throttle']){
    const threshold=[[10,0.59],[100,0.61],[190,0.59],[280,0.61],[330,0.59],[340,0.61],[350,0]]
    assert.deepEqual(identify(field,threshold),[])
    assert.deepEqual(identify(field,[...threshold,[385,0]]),['b0'])
    assert.deepEqual(identify(field,[[10,0.59],[100,0.7],[180,0.8],[220,1]]),['b0'])
    assert.deepEqual(identify(field,shortRelease),[])
    assert.deepEqual(identify(field,[...shortRelease,[554,0.01]]),[])
    assert.deepEqual(identify(field,[...shortRelease,[555,0.01]]),['b0'])
    assert.deepEqual(identify(field,[...shortRelease,[534,0.04],[560,0.02],[585,0.02]]),[])
    assert.deepEqual(identify(field,[...shortRelease,[534,0.04],[560,0.02],[595,0.02]]),['b0'])
    assert.deepEqual(identify(field,[...shortRelease,[800,0.02],[840,0.01]]),[])
    assert.deepEqual(identify(field,[...shortRelease,[540,NaN],[560,0.02],[600,0.02]]),[])
    const aborted=[]
    const reverse={field,reversePoints:[{},{}],note:{},saveReverse:{hidden:true},deadline:12000,finish:(code,hint)=>aborted.push([code,hint])}
    const reverseSample=(time,first,second=0.9)=>identifyBinding(reverse,{buttons:[{value:first},{value:second}]},time)
    for(const time of [10,90,170,250])reverseSample(time,0.82)
    reverseSample(300,0.42);reverseSample(320,0.82)
    assert.equal(reverse.reverseCapture,null)
    for(const time of [350,430,510,590])reverseSample(time,0.19)
    assert(reverse.saveReverse.hidden)
    for(const time of [650,730,810,890])reverseSample(time,0.82)
    assert(!reverse.saveReverse.hidden)
    assert.match(reverse.note.textContent,/82\.0%.*19\.0%/)
    reverseSample(900,0.24)
    assert(reverse.saveReverse.hidden)
    assert.deepEqual(aborted,[])
    reverseSample(940,0.24,0.21)
    assert.match(aborted[0][1],/多个扳机/)
  }
  assert.deepEqual(identify('throttle',[...shortTrigger,[490,0.3,0.5],[510,0.35,0.9],[540,0.35,0.9],[610,0.35,0.9],[630,0.35,0.9]]),['f0'])
  for(const field of ['brake','throttle']){
    const matches=[]
    const learning={field,buttons:[0,0],axes:[],note:{},deadline:12000,finish:code=>matches.push(code)}
    const apply=(time,key,trigger)=>identifyBinding(learning,{buttons:[{value:key},{value:trigger}],axes:[]},time)
    for(const time of [10,130,250,370])apply(time,1,0.35)
    assert.deepEqual(matches,[])
    assert.match(learning.note.textContent,/B0、B1 同时变化/)
    for(const time of [400,520,640,760])apply(time,0,0.35)
    apply(800,0,0);apply(840,0,0)
    assert.deepEqual(matches,['b1'])
  }
  assert.deepEqual(identify('hand',[...shortRelease,[560,0.01]],true),[])
  assert.deepEqual(identify('brake',[[10,0,1],[430,0,1]]),[])
  assert.deepEqual(identify('hand',[[10,1,0.7]]),['b0'])
  const shortPress=[[10,0,-0.75],[130,0,-0.76],[240,0,-0.75],[335,0,-0.75]]
  assert.deepEqual(identify('hand',shortPress,true),['f0'])
  assert.deepEqual(identify('hand',[...dualHold,[230,1,0.8]],true),['f0'])
  assert.deepEqual(identify('brake',shortPress),['f0'])
  assert.deepEqual(identify('brake',shortPress.slice(0,3)),[])
  const boundaryHold=[[0,0,-0.615],[70,0,-0.625],[160,0,-0.615],[240,0,-0.625],[320,0,-0.615],[389,0,-0.625]]
  assert.deepEqual(identify('brake',boundaryHold),[])
  assert.deepEqual(identify('brake',[...boundaryHold,[390,0,-0.615]]),['f0'])
  assert.deepEqual(identify('brake',[...shortPress.slice(0,3),[510,0,-0.75]]),[])
  assert.deepEqual(identify('brake',[...shortPress.slice(0,3),[330,0,-0.68]]),[])
  const extending=[[10,0,-0.75],[110,0,-0.44],[120,0,-0.42],[180,0,-0.42]]
  assert.deepEqual(identify('brake',[...extending,[229,0,-0.42]]),[])
  assert.deepEqual(identify('brake',[...extending,[230,0,-0.42]]),['f0'])
  for(const interruption of [[0,0],[-0.8,0],[0.8,0.8],[0,0.8],[0.25,0]]){
    const matches=[]
    const search={field:'steer',axes:[0,0],buttons:[],note:{},deadline:12000,finish:code=>matches.push(code)}
    const turn=(time,axes=[0.8,0])=>identifyBinding(search,{axes,buttons:[]},time)
    turn(10);turn(50);turn(105);turn(115,interruption)
    turn(130,[0,0]);turn(150);turn(210);turn(265);turn(269)
    assert.deepEqual(matches,[])
    turn(270)
    assert.deepEqual(matches,['a0'])
  }
  for(const [field,rest,full,code] of [['steer',0,-0.84,'i0'],['brake',1,-0.7,'r0'],['throttle',-1,0.8,'f0']]){
    const matches=[]
    const search={field,axes:[rest,NaN],buttons:[],note:{},deadline:12000,finish:code=>matches.push(code)}
    const send=(time,axis)=>identifyBinding(search,{axes:[axis,axis],buttons:[]},time)
    send(0,rest);send(40,full);send(80,NaN)
    assert.match(search.note.textContent,/A0.*信号异常/)
    for(const time of [120,180,240,300])send(time,full)
    send(320,rest);send(600,rest);send(630,rest)
    for(const time of [640,690,740,790])send(time,full)
    assert.deepEqual(matches,[])
    send(820,rest);send(855,rest)
    for(const time of [860,910,960,1010])send(time,full)
    assert.deepEqual(matches,[code])
  }
  const shortSteering=[]
  const steeringSearch={field:'steer',buttons:[],axes:[0],note:{},deadline:12000,finish:code=>shortSteering.push(code)}
  for(const time of [0,120,240,360])identifyBinding(steeringSearch,{axes:[-0.23],buttons:[]},time)
  assert.deepEqual(shortSteering,['i0'])
  const sample=(wheel,strength=1,speed=32)=>drivingPulse({speed,curb:0.9,wheels:[{load:3000,staticLoad:3000,...wheel}]},{},0,strength)
  const curb=sample({road:'curb',bumpVelocity:1})
  assert.equal(curb.source,'路肩');assert(curb.weak>curb.strong)
  assert.equal(sample({road:'curb',curb:0}),null)
  const edge=sample({road:'asphalt',curbShare:0.3,bumpVelocity:1})
  assert.equal(edge.source,'路肩');assert(Math.abs(edge.weak-curb.weak*0.3)<1e-6)
  const missed={speed:42,wheels:[{load:3000,staticLoad:3000,curbPeak:0.8,road:'asphalt'}]}
  const curbState={pending:true}
  assert.equal(drivingPulse(missed,curbState,0,1),null)
  assert.equal(missed.wheels[0].curbPeak,0)
  curbState.pending=false
  const replay=drivingPulse(missed,curbState,33,1)
  assert.equal(replay.source,'路肩');assert(Math.abs(replay.weak-0.8*0.69*0.79)<1e-7)
  assert.equal(drivingPulse(missed,curbState,180,1),null)
  missed.wheels[0].curbPeak=0.7;curbState.nextPulse=300
  assert.equal(drivingPulse(missed,curbState,220,1),null)
  assert.equal(drivingPulse(missed,curbState,300,1),null)
  missed.wheels[0].curbPeak=0.9
  assert.equal(drivingPulse(missed,curbState,310,0),null)
  assert.equal(missed.wheels[0].curbPeak,0)
  const partial=sample({road:'paint',looseShare:0.25,bumpVelocity:0.42})
  assert.equal(partial.source,'草地')
  assert.equal(partial.strong,sample({road:'grass',bumpVelocity:0.42}).strong/2)
  const city={speed:32,path:{track:{city:true}},wheels:[{road:'paint',looseShare:0.4,load:3000,staticLoad:3000,bumpVelocity:0.42}]}
  assert.equal(drivingPulse(city,{},0,1).source,'缓冲区')
  const partialBlue=sample({road:'paint',looseShare:0,runoffShare:0.25})
  const paver={road:'paver',paverShare:1,load:3000,staticLoad:3000}
  const paving=sample(paver)
  assert.equal(paving.source,'植草砖');assert(paving.weak>paving.strong)
  assert.equal(sample({...paver,paverShare:0.25}).weak,paving.weak/2)
  assert.equal(sample({...paver,load:0}),null);assert.equal(sample(paver,1,2),null)
  assert(sample({...paver,hydro:0.1}).weak<paving.weak)
  const pavingCadence={}
  const pavingAt=(time,speed)=>drivingPulse({speed,wheels:[paver,paver]},pavingCadence,time,1)
  assert.equal(pavingAt(0,12).source,'植草砖');assert.equal(pavingAt(130,12),null)
  assert.equal(pavingAt(145,45).source,'植草砖');assert.equal(pavingAt(199,45),null)
  assert.equal(pavingAt(200,45).source,'植草砖')
  const fullBlue=sample({road:'runoff',looseShare:0,runoffShare:1})
  assert.equal(partialBlue.source,'缓冲区');assert.equal(partialBlue.weak,fullBlue.weak/2)
  assert.equal(sample({road:'runoff',runoffShare:1,redZoneShare:0.7,load:0}),null)
  const shiftState={},shiftSim={speed:34,gear:2,setup:{shiftTime:0.083,shiftTorque:0.48},throttle:1}
  const shift=(now,gear,overrides={})=>drivingPulse({...shiftSim,gear,...overrides},shiftState,now,1)
  assert.equal(shift(0,2),null)
  const upshift=shift(16,3)
  assert.equal(upshift.source,'换挡');assert.equal(upshift.strong,0.47*0.52)
  assert.equal(shift(120,3),null)
  const downshift=shift(240,2,{throttle:0,brake:0.6})
  assert.equal(downshift.source,'换挡');assert(downshift.strong<upshift.strong)
  assert.equal(shift(320,3),null)
  assert.equal(shift(336,3).source,'换挡')
  assert.equal(shift(480,4,{throttle:0}),null)
  assert.equal(shift(1020,5),null)
  assert.equal(shift(1050,4,{speed:0}),null)
  assert.equal(shift(1160,3,{impact:0.75}).source,'碰撞')
  assert.equal(shift(1320,3),null)
  assert.equal(shift(1450,4,{setup:{shiftTime:0,shiftTorque:1}}),null)
  const grass=sample({road:'grass',bumpVelocity:0.42}),runoff=sample({road:'runoff',bumpVelocity:0.42})
  assert.equal(grass.source,'草地');assert.equal(runoff.source,'缓冲区')
  assert(grass.strong>grass.weak);assert(runoff.weak>runoff.strong)
  assert(grass.strong>sample({road:'grass',bumpVelocity:0.1}).strong)
  assert(grass.strong>sample({road:'grass',bumpVelocity:0.42,load:1200}).strong)
  assert.equal(sample({road:'grass',load:0,tc:true}),null)
  const grassWheel={road:'grass',bumpVelocity:0.42,load:3000,staticLoad:3000}
  const offTrackState={}
  const offTrack=speed=>drivingPulse({speed,wheels:Array(4).fill(grassWheel)},offTrackState,0,1)
  assert.equal(offTrack(32).strong,grass.strong*2)
  const fastGap=offTrackState.nextPulse
  offTrackState.nextPulse=0
  assert(offTrack(10).strong<grass.strong*2);assert(offTrackState.nextPulse>fastGap)
  const traction=sample({tc:true})
  const dirtyWheel={road:'asphalt',dirt:0.81,rimSpeed:23}
  const shedding=sample(dirtyWheel)
  assert.equal(shedding.source,'胎面泥沙');assert.equal(shedding.duration,24)
  assert(sample({...dirtyWheel,dirt:0.25}).weak<shedding.weak)
  assert.equal(sample({...dirtyWheel,dirt:0.1}),null)
  assert.equal(sample({...dirtyWheel,load:0}),null)
  assert.equal(sample({...dirtyWheel,rimSpeed:0}),null)
  assert.equal(sample({...dirtyWheel,hydro:0.4}).source,'水膜')
  assert.equal(sample({...dirtyWheel,road:'grass'}).source,'草地')
  assert.equal(sample({...dirtyWheel,abs:true}).source,'ABS')
  const dirtState={}
  const dirtSignal=(time,extra={},impact=0)=>drivingPulse({speed:23,wheels:[{load:3000,staticLoad:3000,...dirtyWheel,...extra}],impact},dirtState,time,1)
  assert.equal(dirtSignal(0).source,'胎面泥沙')
  assert.equal(dirtSignal(16,{abs:true}),null)
  assert.equal(dirtSignal(25),null)
  assert.equal(dirtSignal(32,{abs:true}).source,'ABS')
  assert.equal(dirtSignal(140).source,'胎面泥沙')
  assert.equal(dirtSignal(147,{},0.9).source,'碰撞')
  assert.equal(traction.source,'牵引力控制');assert(traction.weak>traction.strong)
  assert(sample({tc:true,slipRatio:0.06}).weak<sample({tc:true,slipRatio:0.11}).weak)
  assert(sample({tc:true,tcRelease:0.04,slipRatio:0.11}).weak<sample({tc:true,tcRelease:0.64,slipRatio:0.06}).weak)
  assert.equal(sample({tc:true,tcRelease:1}).weak,traction.weak)
  assert.equal(sample({tc:true,slipRatio:0.06,hydro:0.39}).source,'水膜')
  const mixed=sample({tc:true,abs:true})
  assert.equal(mixed.source,'ABS');assert.equal(mixed.weak,traction.weak)
  const standard={throttle:'b7',brake:'b6'}
  assert.deepEqual(triggerLevels(mixed,standard),{leftTrigger:0.56,rightTrigger:0.44})
  const rawLayout={axes:2,buttons:10,mapping:''}
  assert.deepEqual(triggerLevels(mixed,standard,rawLayout),{leftTrigger:0,rightTrigger:0})
  assert.deepEqual(triggerLevels(mixed,{...standard,brakeMotor:'right',throttleMotor:'left'},rawLayout),{leftTrigger:0.44,rightTrigger:0.56})
  const reduced={...standard,leftTriggerGain:0.5,rightTriggerGain:0}
  assert.deepEqual(triggerLevels(mixed,reduced),{leftTrigger:0.28,rightTrigger:0})
  assert.deepEqual(triggerLevels(mixed,{...reduced,brake:'b7',throttle:'b6'}),{leftTrigger:0.22,rightTrigger:0})
  assert.deepEqual(triggerLevels({leftTrigger:0,rightTrigger:0.25},reduced),{leftTrigger:0,rightTrigger:0.25})
  assert.deepEqual(triggerLevels(mixed,{brake:'b7',throttle:'b6'}),{leftTrigger:0.44,rightTrigger:0.56})
  assert.deepEqual(triggerLevels(mixed,{brake:'a2',throttle:'f3'}),{leftTrigger:0,rightTrigger:0})
  const customAxes={brake:'n0',throttle:'f1',brakeMotor:'right',throttleMotor:'left'}
  assert.deepEqual(triggerLevels(mixed,customAxes,{axes:2,buttons:0}),{leftTrigger:0.44,rightTrigger:0.56})
  assert.deepEqual(triggerLevels(mixed,customAxes,{axes:1,buttons:0}),{leftTrigger:0,rightTrigger:0.56})
  assert.deepEqual(triggerLevels(mixed,{...customAxes,brake:'-'}),{leftTrigger:0.44,rightTrigger:0})
  assert.deepEqual(triggerLevels(mixed,{...customAxes,brakeMotor:'left'}),{leftTrigger:0.56,rightTrigger:0})
  assert.deepEqual(triggerLevels(mixed,{...standard,brakeMotor:'off'}),{leftTrigger:0,rightTrigger:0.44})
  assert.deepEqual(triggerLevels(mixed,{brake:'b7',throttle:'b7'}),{leftTrigger:0,rightTrigger:0.56})
  assert.deepEqual(triggerLevels(sample({tc:true},0.5),standard),{leftTrigger:0,rightTrigger:0.22})
  const pedalRumble=(wheel,inputs)=>triggerLevels(drivingPulse({speed:30,wheels:[{load:3000,staticLoad:3000,...wheel}],...inputs},{},0,1),standard)
  assert.deepEqual(pedalRumble({slipRatio:-0.95},{brake:1}),{leftTrigger:0.75,rightTrigger:0})
  assert.deepEqual(pedalRumble({slipRatio:-0.95},{brake:0}),{leftTrigger:0,rightTrigger:0})
  assert.deepEqual(pedalRumble({tc:true},{speed:-8,reverseTime:1}),{leftTrigger:0.44,rightTrigger:0})
  assert.deepEqual(pedalRumble({tc:true},{speed:-8,reversing:true}),{leftTrigger:0.44,rightTrigger:0})
  assert.deepEqual(pedalRumble({tc:true},{speed:8,reversing:false,reverseTime:1}),{leftTrigger:0,rightTrigger:0.44})
  const delayedTraction=(now,reversing=true)=>{
    const state={pending:true},wheel={load:3000,staticLoad:3000,tc:true}
    const sim={speed:-8,reversing:true,throttle:1,wheels:[wheel]}
    assert.equal(drivingPulse(sim,state,0,1),null)
    state.pending=false;wheel.tc=false;sim.reversing=reversing
    return drivingPulse(sim,state,now,1)
  }
  assert.equal(delayedTraction(55).source,'倒车牵引力控制')
  assert.equal(delayedTraction(56),null)
  assert.equal(delayedTraction(10,false),null)
  const brakeCue=(wheel,state={},now=0,brake=0.6)=>drivingPulse({speed:24,brake,wheels:[{load:3000,staticLoad:3000,...wheel}]},state,now,1)
  const wetDisc={brakeEfficiency:0.91,rotorFilm:0.56},hotDisc={brakeEfficiency:0.72,rotorFilm:0}
  const wetState={},hotState={}
  assert.equal(brakeCue(wetDisc,wetState).source,'制动盘水膜')
  assert.equal(brakeCue(wetDisc,wetState,500),null)
  assert.equal(brakeCue(wetDisc,wetState,510,0),null)
  assert.equal(brakeCue(wetDisc,wetState,580).duration,37)
  assert.equal(brakeCue(hotDisc,hotState).source,'制动热衰减')
  assert.equal(brakeCue(hotDisc,hotState,599),null)
  assert.equal(brakeCue(hotDisc,hotState,600).duration,91)
  for(const wheel of [wetDisc,hotDisc]){
    assert.equal(brakeCue({...wheel,load:0}),null)
    assert.equal(brakeCue({...wheel,abs:true}).source,'ABS')
    assert.equal(brakeCue({...wheel,slipRatio:-0.95}).source,'抱死')
    assert.equal(brakeCue(wheel,{},0,0),null)
    assert.equal(brakeCue(wheel).throttlePulse,0)
    assert(brakeCue(wheel).brakePulse>brakeCue(wheel,{},0,0.3).brakePulse)
  }
  const road={width:5,yaw:0}
  const wall={speed:28,side:9.48,road,yaw:0,yawRate:0,lat:0,progress:12,path:{step:2,get:()=>road},car:{width:2,length:4}}
  const slide=changes=>drivingPulse({...wall,...changes},{},0,1)
  const scrape=slide({})
  assert.equal(scrape.source,'擦墙');assert(scrape.weak>scrape.strong)
  assert.equal(slide({side:9.1}),null)
  assert.equal(slide({speed:0}),null)
  const oppositeScrape=slide({side:-9.48})
  assert.equal(oppositeScrape.strong,scrape.weak)
  assert.equal(oppositeScrape.weak,scrape.strong)
  assert.equal(oppositeScrape.simpleDuration,43)
  assert.equal(scrape.simpleDuration,79)
  const paddedRail={...road,wallInsetRight:0.57}
  const paddedScrape=slide({side:9.48-0.57,path:{step:2,get:()=>paddedRail}})
  assert.equal(paddedScrape.duration,scrape.duration)
  assert(Math.abs(paddedScrape.weak-0.68*scrape.weak)<1e-6)
  assert(slide({speed:15}).weak<scrape.weak)
  assert(slide({settings:{wet:true}}).weak<scrape.weak)
  assert.equal(slide({impact:0.85}).source,'碰撞')
  const lock=sample({slipRatio:-0.95,slip:1}),abs=sample({abs:true})
  assert.equal(lock.source,'抱死');assert.equal(abs.source,'ABS');assert(abs.duration<lock.duration)
  const softAbs=sample({abs:true,absRelease:0.03}),mediumAbs=sample({abs:true,absRelease:0.2})
  assert(softAbs.strong<mediumAbs.strong&&mediumAbs.strong<abs.strong)
  assert(softAbs.brakePulse<mediumAbs.brakePulse&&mediumAbs.brakePulse<abs.brakePulse)
  assert.equal(softAbs.throttlePulse,0)
  assert.deepEqual(sample({abs:true,absRelease:0.8}),abs)
  assert.equal(sample({abs:false,absRelease:0.5}),null)
  const readyState={lastFrame:0,drsReady:false}
  const ready=(now,changes={})=>drivingPulse({speed:52,drsReady:true,drsRequest:false,trim:0,...changes},readyState,now,1)
  const reminder=ready(16)
  assert.equal(reminder.source,'DRS 就绪');assert.equal(reminder.duration,33)
  assert.deepEqual(triggerLevels(reminder,standard),{leftTrigger:0,rightTrigger:0})
  assert.equal(ready(120),null);assert.equal(ready(150,{drsReady:false}),null);assert.equal(ready(180),null)
  assert.equal(ready(1800,{drsReady:false}),null);assert.equal(ready(1820,{drsRequest:undefined}),null)
  assert.equal(ready(1840,{drsReady:false}),null);assert.equal(ready(1860,{drsRequest:true}),null)
  assert.equal(ready(1880,{drsReady:false}),null);assert.equal(ready(1900,{trim:0.2}),null)
  assert.equal(ready(1920,{drsReady:false}),null)
  readyState.pending=true;assert.equal(ready(1940),null)
  readyState.pending=false;assert.equal(ready(2000).source,'DRS 就绪')
  assert.equal(ready(3500,{drsReady:false}),null)
  readyState.pending=true;assert.equal(ready(3520),null)
  readyState.pending=false;assert.equal(ready(3550,{drsRequest:true}),null);assert.equal(ready(3580),null)
  assert.equal(ready(5200,{drsReady:false}),null)
  assert.equal(ready(5220,{impact:0.8}).source,'碰撞');assert.equal(ready(5400),null)
  const limitState={}
  const limitAt=(time,wheelTarget,speed=10)=>{
    limitState.wheelTarget=wheelTarget
    return drivingPulse({speed,wheels:[]},limitState,time,1)
  }
  assert.equal(limitAt(0,1),null);assert.equal(limitAt(15,0.93),null)
  assert.equal(limitAt(30,1).source,'方向盘打满')
  assert.equal(limitAt(120,0.96),null);assert.equal(limitAt(299,1),null)
  assert.equal(limitAt(400,0.1),null);assert.equal(limitAt(460,-1,0),null)
  assert.equal(limitAt(500,-1),null);assert.equal(limitAt(520,0.8),null)
  limitState.pending=true;assert.equal(limitAt(550,-1),null)
  limitState.pending=false;assert.equal(limitAt(602,-1).source,'方向盘打满')
  assert.equal(limitAt(820,0.6),null);assert.equal(limitAt(1150,-1),null)
  for(const sign of [-1,1]){
    const queue={pending:true,wheelTarget:0}
    const sim={speed:20,wheels:[]}
    assert.equal(drivingPulse(sim,queue,0,1),null)
    queue.wheelTarget=sign
    assert.equal(drivingPulse(sim,queue,16,1),null)
    queue.wheelTarget=-sign;queue.pending=false
    assert.equal(drivingPulse(sim,queue,32,1),null)
  }
  const forcePulse=(steeringTorque,steeringPull=0,extra={},state={},time=0)=>drivingPulse({speed:18,steeringTorque,steeringPull,...extra},state,time,1)
  assert.equal(forcePulse(3.9),null)
  assert.equal(forcePulse(10,0,{speed:2}),null)
  assert.equal(forcePulse(NaN,NaN),null)
  const torqueState={}
  const weight=forcePulse(7,0,{},torqueState)
  assert.equal(drivingPulse({speed:18,steeringTorque:7},{},0,1,0),null)
  assert.equal(drivingPulse({speed:18,steeringTorque:7},{},0,1,0.5).strong,weight.strong*0.5)
  assert.equal(drivingPulse({speed:18,steeringPull:0.3},{},0,1,0).source,'向右跑偏')
  assert.equal(weight.source,'转向回正');assert(weight.strong<forcePulse(16).strong)
  assert.equal(forcePulse(7,0,{},torqueState,95),null)
  assert.equal(forcePulse(-7,0,{},torqueState,300).strong,weight.strong)
  const leftPull=forcePulse(0,-0.3),rightPull=forcePulse(0,0.3)
  assert.equal(leftPull.source,'向左跑偏');assert.equal(rightPull.source,'向右跑偏')
  assert.equal(leftPull.strong,rightPull.weak);assert(leftPull.strong>leftPull.weak)
  assert.equal(forcePulse(0,0.1),null);assert.equal(forcePulse(0,0.6,{steer:0.2}),null)
  const dipState={}
  const dip=(time,gravity,oval=false)=>forcePulse(0,0,{normalGravity:gravity*9.81,path:{track:{oval}}},dipState,time)
  assert.equal(dip(0,1.5),null);assert.equal(dip(80,1.6),null)
  assert.equal(dip(160,1),null);assert.equal(dip(240,1.4).source,'坡底增载')
  assert.equal(dip(360,1.6),null);assert.equal(dip(460,1.7),null)
  assert.equal(dip(540,1),null);assert.equal(dip(620,1.8,true),null)
  assert.equal(dip(710,1),null);assert.equal(dip(800,1.5).duration,86)
  assert.equal(dip(950,1),null);assert.equal(dip(1030,0.57).source,'坡顶卸载')
  assert.equal(dip(1120,0.7),null);assert.equal(dip(1270,0.5),null)
  assert.equal(dip(1340,0.93),null);assert.equal(dip(1460,0.5).duration,42)
  assert.equal(dip(1760,0.45),null);assert.equal(dip(1820,0.45),null)
  assert.equal(forcePulse(8,0.6,{wheels:[{load:3000,staticLoad:3000,abs:true}]}).source,'ABS')
  assert.equal(sample({hubSpeed:-10,rimSpeed:-16,slipRatio:-0.6,slip:1},1,-10).source,'滑移')
  assert.equal(sample({hubSpeed:-10,rimSpeed:0,slipRatio:-0.6,slip:1},1,-10).source,'抱死')
  const damaged={load:3000,staticLoad:3000,rimDamage:0.8,rimSpeed:16,radius:0.35}
  const rimState={}
  const rim=(now,overrides={},damage=true)=>drivingPulse({speed:16,wheels:[{...damaged,...overrides}],settings:{damage}},rimState,now,1)
  const thump=rim(0)
  assert.equal(thump.source,'轮圈受损');assert.equal(rim(100),null)
  assert.equal(rim(140).source,'轮圈受损');assert.equal(rim(280,{load:0}),null)
  assert.equal(rim(420,{rimSpeed:0}),null);assert.equal(rim(560,{},false),null)
  assert(rim(700,{load:1500}).strong<thump.strong)
  assert(rim(840,{rimDamage:0.5}).strong<thump.strong)
  assert.equal(rim(980,{rimDamage:0.1}),null)
  const strikeState={pending:true},strikeWheel={rimStrikePeak:0.72,curbPeak:1}
  const kerbHit=(now,damage=true,speed=24)=>drivingPulse({speed,wheels:[strikeWheel],settings:{damage}},strikeState,now,1)
  assert.equal(kerbHit(0),null);assert.equal(strikeWheel.rimStrikePeak,0)
  strikeState.pending=false
  const strikePulse=kerbHit(45)
  assert.equal(strikePulse.source,'轮圈冲击');assert.equal(strikePulse.duration,34)
  assert(strikePulse.strong>strikePulse.weak);assert.equal(kerbHit(145),null)
  strikeWheel.rimStrikePeak=0.6;assert.equal(kerbHit(205,false),null)
  strikeWheel.rimStrikePeak=0.64;assert.equal(kerbHit(345,true,2),null)
  strikeState.pending=true;strikeWheel.rimStrikePeak=0.62;assert.equal(kerbHit(525),null)
  strikeState.pending=false;assert.equal(kerbHit(595),null)
  const leaking={load:3000,staticLoad:3000,pressureLoss:0.68,leakRate:0.034,rimSpeed:10,radius:0.35}
  const rolling=(wheel={},damage=true,state={},now=0)=>drivingPulse({speed:wheel.rimSpeed??10,wheels:[{...leaking,...wheel}],settings:{damage}},state,now,1)
  const leakState={},flex=rolling({},true,leakState)
  assert.equal(flex.source,'轮胎失压');assert.equal(flex.duration,58)
  assert.equal(rolling({},true,leakState,215),null)
  assert.equal(rolling({},true,leakState,221).source,'轮胎失压')
  const deflated={rollingRadius:0.334},loadedState={}
  assert.equal(rolling(deflated,true,loadedState).source,'轮胎失压')
  assert.equal(rolling(deflated,true,loadedState,207),null)
  assert.equal(rolling(deflated,true,loadedState,211).source,'轮胎失压')
  assert.equal(rolling({rimSpeed:-10}).strong,flex.strong)
  assert(rolling({pressureLoss:0.41}).strong<flex.strong)
  assert(rolling({load:2000}).strong<flex.strong)
  assert(rolling({hydro:0.04}).strong<flex.strong)
  assert.equal(rolling({},false),null)
  for(const inactive of [{leakRate:0},{pressureLoss:0.08},{rimSpeed:0},{load:0}])assert.equal(rolling(inactive),null)
  for(const hz of [24,30,40,60,120,144])for(const speed of [-12,12]){
    const wheel={...leaking,rimSpeed:speed},state={}
    let count=0
    for(let frame=0;frame<hz*10;frame++){
      wheel.spin=-frame*speed/(hz*wheel.radius)
      if(drivingPulse({speed,wheels:[wheel]},state,frame*1000/hz,1))count++
    }
    assert.equal(count,Math.ceil(10*Math.abs(speed)/(2*Math.PI*wheel.radius)))
  }
  const worn={load:3000,staticLoad:3000,flatSpot:0.6,rimSpeed:20,flatAngle:0.1}
  const flatState={}
  const flat=(now,spin,overrides={},wear=true)=>drivingPulse({speed:20,wheels:[Object.assign(worn,{spin},overrides)],settings:{wear,damage:false}},flatState,now,1)
  assert.equal(flat(0,1),null);assert.equal(flat(16,0.3),null)
  const flick=flat(32,0.1)
  assert.equal(flick.source,'胎面磨平');assert(flick.weak>flick.strong)
  assert.equal(flat(48,-0.8),null);assert.equal(flat(64,-7),null);assert.equal(flat(96,-8),null)
  assert.equal(flat(160,-13,{load:0}),null);assert.equal(flat(224,-19,{load:3000,rimSpeed:0}),null)
  assert.equal(flat(288,-26,{rimSpeed:20},false),null);assert.equal(flat(352,-33),null)
  assert.equal(flat(416,-30,{rimSpeed:-20}).source,'胎面磨平')
  assert(flat(480,-23,{load:1500}).weak<flick.weak)
  flatState.pending=true;assert.equal(flat(544,-18),null)
  flatState.pending=false;assert.equal(flat(608,-17),null)
  assert.equal(flat(920,-4),null)
  for(const direction of [1,-1]){
    const delayed=(delay,phase)=>{
      const wheel={...worn,rimSpeed:direction*20,flatAngle:0,spin:direction*0.4}
      const pending={pending:true},sim={speed:direction*20,wheels:[wheel]}
      assert.equal(drivingPulse(sim,pending,0,1),null)
      wheel.spin=-direction*0.2
      assert.equal(drivingPulse(sim,pending,10,1),null)
      pending.pending=false;wheel.spin=-direction*phase
      return drivingPulse(sim,pending,10+delay,1)
    }
    assert.equal(delayed(12,0.85).source,'胎面磨平')
    assert.equal(delayed(12,1.7),null)
    assert.equal(delayed(29,0.85),null)
  }
  const stopState={},bump={compression:0.04,load:3100,staticLoad:3000,bumpVelocity:0.6,velocity:0.2}
  const bottom=(now,stop,wheel={},speed=30)=>drivingPulse({speed,wheels:[{...bump,...wheel,stop}]},stopState,now,1)
  assert.equal(bottom(0,0.8),null);assert.equal(bottom(16,0.85),null)
  assert.equal(bottom(30,0.1),null)
  assert.equal(bottom(48,0.92,{load:0}),null);assert.equal(bottom(60,1,{compression:-0.04}),null)
  const hitStop=bottom(80,0.85)
  assert.equal(hitStop.source,'悬架触底');assert(hitStop.strong>hitStop.weak)
  assert.equal(bottom(220,1),null);assert.equal(bottom(260,0.25),null);assert.equal(bottom(300,0.9),null)
  assert.equal(bottom(330,0.1),null);assert.equal(bottom(350,0.8,{},2),null)
  assert.equal(bottom(360,0),null)
  stopState.pending=true;assert.equal(bottom(380,1),null)
  stopState.pending=false;assert.equal(bottom(430,0.9).source,'悬架触底')
  assert.equal(bottom(540,0),null);assert.equal(bottom(820,0.8),null)
  for(const [loadState,expected] of [[{load:undefined,staticLoad:undefined},'悬架触底'],[{load:0},undefined],[{airborne:true},undefined]]){
    const state={}
    const signal=stop=>({speed:30,wheels:[{...bump,...loadState,stop}]})
    assert.equal(drivingPulse(signal(0),state,0,1),null)
    assert.equal(drivingPulse(signal(0.8),state,20,1)?.source,expected)
  }
  for(const side of [0,1]){
    const state={}
    const compression=(now,first,second,rear)=>{
      const stops=[first,second,rear,0]
      const wheels=stops.map((value,index)=>({...bump,stop:side?stops[index^1]:value,front:index<2}))
      return drivingPulse({speed:30,wheels},state,now,1)
    }
    assert.equal(compression(0,0,0,0),null)
    assert.equal(compression(16,0.8,0,0)?.source,'悬架触底')
    assert.equal(compression(40,0.8,0.8,0),null)
    assert.equal(compression(116,0.8,0.8,0),null)
    assert.equal(compression(140,0.8,0.8,0.9)?.source,'悬架触底')
  }
  const hydro=sample({hydro:0.3})
  assert.equal(hydro.source,'水膜');assert(hydro.strong>hydro.weak)
  assert.equal(sample({hydro:0.01}),null)
  const slip=sample({slip:0.78})
  assert.equal(slip.source,'滑移');assert.equal(sample({slip:0.78},0.5).weak,slip.weak/2)
  const slideAt=(front,rear)=>drivingPulse({speed:22,wheels:[{front:true,staticLoad:3000,load:3000,...front},{front:false,staticLoad:3000,load:3000,...rear}]},{},0,1)
  const sliding={slip:0.85,slipAngle:-0.25},gripping={slip:0,slipAngle:0.04}
  const frontSlide=slideAt(sliding,gripping),rearSlide=slideAt(gripping,sliding)
  assert.equal(frontSlide.source,'前轮侧滑');assert.equal(rearSlide.source,'后轮侧滑')
  assert(frontSlide.weak>frontSlide.strong&&rearSlide.weak<rearSlide.strong)
  assert(frontSlide.duration<rearSlide.duration)
  assert.equal(slideAt(sliding,sliding).source,'滑移')
  assert.equal(slideAt({...sliding,slipAngle:0},gripping).source,'滑移')
  assert.equal(slideAt({...sliding,load:0},gripping),null)
  assert.equal(slideAt(gripping,{...sliding,slipRatio:-0.99}).source,'抱死')
  assert.equal(sample({slip:1},0),null);assert.equal(sample({slip:1},1,0),null)
  assert.equal(sample({load:0,slip:1,hydro:0.4,abs:true}),null)
  const state={},strike=(impact,now)=>drivingPulse({impact,speed:0},state,now,0.75)
  assert.equal(strike(0.9,0).source,'碰撞');assert.equal(strike(0.5,150),null)
  assert.equal(strike(0.8,200),null);assert.equal(strike(0.8,310),null)
  assert.equal(strike(0,400),null);assert.equal(strike(0.9,480).strong,0.9*0.75)
  state.pending=true
  assert.equal(strike(0,490),null);assert.equal(strike(0.8,500),null)
  assert.equal(strike(0.2,520),null);assert.equal(strike(1,535),null)
  state.pending=false
  assert.equal(strike(0,735),null);assert.equal(strike(0,740).strong,0.75)
  assert.equal(strike(0,1010),null)
  state.pending=true
  assert.equal(strike(0.7,1020),null)
  state.pending=false
  assert.equal(strike(0,1500),null)
  state.pending=true
  assert.equal(strike(0.7,1520),null)
  state.pending=false
  assert.equal(strike(0,1771),null)
  assert.equal(strike(0.9,1780).source,'碰撞')
  console.log('Controller mapping, profiles, calibration, sensor noise and driving feedback passed')
}

async function simulationDiagnostics(all=false){
  const {cars,tracks,route}=await import('./catalog.js')
  const {Drive}=await import('./drive.js')
  const {drivingPulse,hardwareTravel,wheelTarget,parsePadBackup}=await import('./controls.js')
  const {steeringAngle,steeringLock,steeringTravel}=await import('./steering.js')
  assert.deepEqual(hardwareTravel,[...new Set(hardwareTravel)].sort((left,right)=>left-right))
  for(const wheelTravel of hardwareTravel){
    const settings={steer:'a0',throttle:'b7',brake:'b6',wheelSteer:true,wheelTravel}
    assert.equal(parsePadBackup(settings).profile.wheelTravel,wheelTravel)
  }
  for(const car of cars){
    const travel=steeringTravel(car),lock=steeringLock(car)
    assert(hardwareTravel.includes(travel),`${car.name} has no matching wheel setting for ${travel} degrees`)
    for(const position of [-1,-0.42,-0.18,0,0.18,0.42,1]){
      for(const wheelTravel of hardwareTravel){
        assert.equal(wheelTarget({wheelSteer:false,wheelTravel},car,position),position)
        const target=wheelTarget({wheelSteer:true,wheelTravel},car,position)
        const angle=-steeringAngle(car,target*lock)*180/Math.PI
        const expected=Math.min(travel,Math.max(travel,wheelTravel)*Math.abs(position))*0.5*Math.sign(position)
        assert(Math.abs(angle-expected)<1e-7,`${car.name} ${wheelTravel} ${position}`)
      }
    }
  }
  console.log(`Calibrated steering input and cockpit travel matched on ${cars.length} cars and ${hardwareTravel.length} wheel ranges`)
  const paths=tracks.map(route),sources=new Map()
  const fixedWheel={wheelSteer:true,wheelTravel:900}
  let maximumAngleError=0
  for(const car of cars){
    const sim=new Drive(paths[0],car,{assist:false,stability:true,wet:false})
    sim.started=true
    for(const position of [0.18,-0.18,0.95,-0.95,0]){
      const steer=wheelTarget(fixedWheel,car,position)
      const expected=steer*steeringTravel(car)/2
      for(let frame=0;frame<180;frame++){
        const previous=sim.steer
        sim.tick(1/120,{steer,wheelSteer:true,throttle:0,brake:0,hand:false})
        assert(Math.abs(sim.steer-previous)<=2.65/120+1e-8,car.name)
      }
      const actual=-steeringAngle(car,sim.steer)*180/Math.PI
      const error=Math.abs(actual-expected)
      assert(error<0.01,`${car.name} ${actual} vs ${expected} degrees`)
      maximumAngleError=Math.max(maximumAngleError,error)
    }
  }
  console.log(`900 degree steering settled on ${cars.length} cars, maximum model error ${maximumAngleError.toFixed(5)} degrees`)
  const gt3=cars.find(car=>car.id===33)
  const steering=(speed,wheelSteer,steer=0.1)=>{
    const sim=new Drive(paths[0],gt3,{assist:false,stability:true,wet:false})
    sim.speed=speed;sim.started=true
    for(let frame=0;frame<48;frame++){
      const previous=sim.steer
      sim.tick(1/120,{throttle:0,brake:0,hand:false,steer,wheelSteer})
      assert(Math.abs(sim.steer-previous)<=2.65/120+1e-8)
    }
    return sim.steer
  }
  const lowAngle=steering(5,true),highAngle=steering(55,true)
  assert.equal(lowAngle,steering(5,false));assert(Math.abs(lowAngle-highAngle)<0.002)
  assert(steering(55,false)<highAngle/5);assert(steering(55,true,-1)<-0.4)
  assert.equal(steering(55,1),steering(55,false))
  console.log('Fixed steering lock, rate limit, speed-sensitive steering and keyboard fallback passed')
  const pullLever=handTravel=>{
    const sim=new Drive(paths[0],gt3,{assist:false,stability:true,wet:false})
    sim.speed=22;sim.started=true
    for(let frame=0;frame<60;frame++)sim.tick(1/120,{throttle:0,brake:0,hand:handTravel===undefined,steer:0,handTravel})
    return {speed:sim.speed,travel:sim.handTravel,slip:sim.wheels.map(wheel=>wheel.slipRatio)}
  }
  const [released,light,half,full,digital]=[0,0.18,0.5,1,undefined].map(pullLever)
  assert(released.speed>light.speed&&light.speed>half.speed&&half.speed>full.speed)
  assert.equal(half.travel,0.5);assert.deepEqual(full,digital)
  assert(half.slip.every(ratio=>Math.abs(ratio)<0.2))
  assert(full.slip.every((ratio,index)=>index<2?Math.abs(ratio)<0.2:ratio<-0.9))
  console.log('Progressive handbrake, rear lock and full-travel digital equivalence passed')
  const corner=new Drive(paths[0],gt3,{assist:false,stability:true,wet:false})
  const cornerState={},cornerSignals=[]
  corner.speed=22;corner.started=true
  for(let frame=0;frame<180;frame++){
    corner.tick(1/120,{throttle:0,brake:0,hand:frame>45&&frame<94,steer:frame>70?-0.25:0.45,wheelSteer:true})
    if(frame%2)continue
    const pulse=drivingPulse(corner,cornerState,frame*1000/120,0.75)
    if(pulse&&pulse.source!==cornerSignals.at(-1))cornerSignals.push(pulse.source)
  }
  assert.deepEqual(cornerSignals.slice(0,4),['转向回正','前轮侧滑','抱死','后轮侧滑'])
  console.log('Front scrub, handbrake lock and rear slide while countersteering passed')
  const paddleCar=new Drive(paths[0],gt3,{assist:false,stability:true,wet:false})
  const shiftInput={throttle:0.4,brake:0,hand:false,steer:0,paddle:{direction:1}}
  paddleCar.started=true;paddleCar.speed=13
  const gearState={gear:1,lastFrame:0}
  paddleCar.tick(1/120,shiftInput)
  assert.equal(paddleCar.gear,2);assert.equal(paddleCar.manualHold,2.5)
  assert.equal(drivingPulse({...paddleCar,throttle:0.16},{...gearState},8,0.75),null)
  assert.equal(drivingPulse(paddleCar,gearState,8,0.75)?.source,'换挡')
  for(let frame=0;frame<100;frame++)paddleCar.tick(1/120,shiftInput)
  assert.equal(paddleCar.gear,2);assert(paddleCar.manualHold<2)
  paddleCar.tick(1/120,{...shiftInput,paddle:{direction:-1}})
  assert.equal(paddleCar.gear,1);assert.equal(paddleCar.manualHold,2.5)
  for(let frame=0;frame<310;frame++)paddleCar.tick(1/120,{...shiftInput,paddle:null})
  assert.equal(paddleCar.manualHold,0)
  paddleCar.speed=28;paddleCar.gear=2;paddleCar.shift=0
  paddleCar.tick(1/120,{...shiftInput,paddle:{direction:-1}})
  assert.equal(paddleCar.gear,2);assert.equal(paddleCar.manualHold,0)
  console.log('Temporary paddle control, single consumption per request, haptic feedback and automatic return passed')
  let sequential=0
  for(const car of cars){
    const sim=new Drive(paths[0],car,{assist:false,stability:true,wet:false})
    const input={throttle:0,brake:0,hand:false,steer:0,paddle:{direction:1}}
    sim.started=true;sim.speed=sim.setup.gears[0]*car.limit/3.6*0.74
    sim.tick(1/120,input)
    if(sim.setup.gearbox==='cvt'||sim.setup.gears.length===1){
      assert.equal(sim.manualHold,0,car.name)
      continue
    }
    sequential++
    assert.equal(sim.gear,2,car.name);assert.equal(sim.manualHold,2.5,car.name)
    for(let frame=0;frame<84;frame++)sim.tick(1/120,input)
    assert.equal(sim.gear,2,car.name);assert(sim.manualHold<1.9,car.name)
    sim.tick(1/120,{...input,paddle:{direction:-1}})
    assert.equal(sim.gear,1,car.name);assert.equal(sim.manualHold,2.5,car.name)
  }
  console.log(`Paddle upshifts, held requests and downshifts passed on ${sequential} cars, ignored on ${cars.length-sequential} single-speed or CVT cars`)
  const launch=(drs,wet=false)=>{
    const drive=new Drive(paths[0],gt3,{assist:false,stability:true,wet})
    for(let frame=0;frame<720;frame++)drive.tick(1/120,{throttle:1,brake:0,hand:false,steer:0,drs})
    return drive
  }
  const automatic=launch(undefined),open=launch(true),closed=launch(false),rain=launch(true,true)
  assert.equal(automatic.trim,1);assert.equal(open.trim,1);assert.equal(closed.trim,0);assert.equal(rain.trim,0)
  assert.equal(automatic.speed,open.speed);assert(open.speed>closed.speed)
  assert(open.downforce<closed.downforce)
  for(let frame=0;frame<20;frame++)open.tick(1/120,{throttle:0,brake:1,hand:false,steer:0,drs:true})
  assert.equal(open.trim,0);assert.equal(open.airbrake,1)
  console.log('GT3 RS automatic and manual DRS, reduced drag, wet track and emergency braking passed')
  const brakePulse=(brake,wet)=>{
    const sim=new Drive(paths[0],gt3,{assist:false,stability:true,wet})
    sim.speed=35;sim.started=true
    for(let frame=0;frame<18;frame++)sim.tick(1/120,{throttle:0,brake,steer:0,hand:false})
    for(const wheel of sim.wheels){
      assert(wheel.absRelease>=0&&wheel.absRelease<=1)
      assert.equal(wheel.abs,wheel.absRelease>0)
    }
    const pulse=drivingPulse(sim,{},150,1)
    if(pulse)assert.equal(pulse.throttlePulse,0)
    return pulse?.brakePulse??0
  }
  const dryBrake=brakePulse(0.85,false),fullBrake=brakePulse(1,false),wetBrake=brakePulse(1,true)
  assert.equal(brakePulse(0.25,false),0);assert.equal(brakePulse(0.25,true),0)
  assert(dryBrake>0&&dryBrake<fullBrake&&fullBrake<wetBrake)
  console.log('GT3 RS ABS trigger pressure at 25%, 85% and 100% braking on dry and wet surfaces passed')
  const tractionPulse=(throttle,wet,stability=true)=>{
    const sim=new Drive(paths[0],gt3,{assist:false,stability,wet})
    sim.speed=9;sim.started=true
    for(let frame=0;frame<32;frame++)sim.tick(1/120,{throttle,brake:0,steer:0,hand:false})
    for(const wheel of sim.wheels){
      assert(wheel.tcRelease>=0&&wheel.tcRelease<=1)
      assert.equal(wheel.tc,wheel.tcRelease>0)
    }
    const state={},pulse=drivingPulse(sim,state,32*1000/120,1)
    if(pulse)assert.equal(pulse.brakePulse,0)
    if(!stability){
      // With TC off, genuine driven-wheel spin still loads the accelerator.
      assert.equal(sim.tc,false)
      assert.equal(state.tractionTrigger,null)
      assert(sim.wheels.some(wheel=>!wheel.front&&wheel.load>0&&wheel.overspeed>0))
      assert.equal(state.powerSpinTrigger,'throttlePulse')
      assert(pulse.throttlePulse>0)
    }else{
      assert.equal(!!pulse?.throttlePulse,sim.tc)
      assert.equal(state.tractionTrigger,sim.tc?'throttlePulse':null)
      assert.equal(state.powerSpinTrigger,null)
    }
    return pulse?.throttlePulse??0
  }
  for(const wet of [false,true]){
    assert.equal(tractionPulse(0.35,wet),0)
    assert(tractionPulse(1,wet,false)>0)
  }
  const dryTC=tractionPulse(1,false),wetTC=tractionPulse(1,true),partTC=tractionPulse(0.75,true)
  assert(dryTC>0&&wetTC>dryTC)
  assert(partTC>0&&partTC<wetTC)
  console.log('GT3 RS throttle trigger under dry and wet traction control, light throttle and unassisted launch passed')
  let reverseCues=0
  for(const car of cars){
    const sim=new Drive(paths[0],car,{assist:false,stability:true,wet:true}),state={}
    let lastIntervention=-Infinity
    sim.started=true
    for(let frame=0;frame<480;frame++){
      sim.tick(1/120,{throttle:0,brake:1,steer:0,hand:false})
      const now=frame*1000/120
      if(!sim.reversing||!sim.throttle)lastIntervention=-Infinity
      if(sim.reversing&&sim.tc&&sim.wheels.some(wheel=>wheel.tc&&wheel.load>0))lastIntervention=now
      const pulse=drivingPulse(sim,state,now,1)
      if(!pulse||!sim.reversing)continue
      assert(!pulse.throttlePulse,car.name)
      if(pulse.source!=='倒车牵引力控制')continue
      assert(now-lastIntervention<=55&&sim.speed<0&&pulse.brakePulse>0,car.name)
      lastIntervention=-Infinity
      reverseCues++
    }
  }
  assert(reverseCues>0)
  console.log(`${reverseCues} wet reverse traction control cues routed to brake across ${cars.length} cars`)
  const coast=(launchFrames,flank,damage=true,hand=false)=>{
    const sim=new Drive(paths[0],gt3,{assist:false,stability:true,wet:false,damage})
    for(let frame=0;frame<launchFrames;frame++)sim.tick(1/120,{throttle:1,brake:0,hand:false,steer:0})
    Object.assign(sim.damage,{left:flank,total:flank})
    const state={},rims=[]
    let locked=0
    for(let frame=0;frame<180;frame++){
      sim.tick(1/120,{throttle:0,brake:0,hand,steer:0})
      if(frame%2)continue
      const now=frame*1000/120,pulse=drivingPulse(sim,state,now,0.75)
      if(pulse?.source==='轮圈受损'){
        if(rims.length)assert(now-rims.at(-1)>=65)
        rims.push(now)
      }
      if(pulse?.source==='抱死'){
        locked++
        assert.equal(pulse.brakePulse,0)
        assert(pulse.strong>0)
      }
    }
    return {rims:rims.length,locked}
  }
  const slow=coast(120,0.85),fast=coast(480,0.85)
  assert(slow.rims>1&&fast.rims>slow.rims)
  assert.equal(coast(480,0).rims,0);assert.equal(coast(480,0.85,false).rims,0)
  assert(coast(480,0,true,true).locked>0)
  console.log('Loaded rim cadence, damage disabled, intact wheels and handbrake trigger isolation passed')
  for(const wet of [false,true]){
    const sim=new Drive(paths[0],gt3,{assist:false,stability:true,wet,damage:true})
    sim.started=true;sim.damage.corners=[1,0,0,0]
    const state={}
    let hits=0,last=-Infinity
    for(let frame=0;frame<2880;frame++){
      sim.tick(1/120,{throttle:frame>=2400?0.55:0,brake:0,hand:false,steer:0})
      if(frame%2)continue
      const now=frame*1000/120,pulse=drivingPulse(sim,state,now,1)
      if(frame<2400)assert.equal(pulse,null)
      if(pulse?.source!=='轮胎失压')continue
      assert(now-last>=94);last=now;hits++
      assert.equal(pulse.duration,58)
      assert(sim.wheels[0].pressureLoss>0.4&&sim.wheels[0].load>0)
      assert(sim.wheels.slice(1).every(wheel=>wheel.pressureLoss===0))
    }
    assert(hits>5)
  }
  console.log('Rolling pressure loss after stationary leakage on dry and wet GT3 RS passed')
  const {contactPatch,normalGravity}=await import('./tyres.js')
  const straight={...paths[0].get(0),width:7,curve:0}
  const grassPath={...paths[0],track:{...paths[0].track,width:7,city:false},get:()=>straight}
  const sheddingCounts=[]
  for(const wet of [false,true]){
    const sim=new Drive(grassPath,gt3,{wet,damage:true})
    const state={},signals=[]
    sim.started=true;sim.speed=20
    for(let frame=0;frame<840;frame++){
      sim.side=frame<120?11:0
      contactPatch(sim,1/120,straight,0,0)
      const pulse=drivingPulse(sim,state,frame*1000/120,1)
      if(pulse?.source!=='胎面泥沙')continue
      assert(frame>=120&&frame<810)
      assert(sim.wheels.every(wheel=>wheel.road==='asphalt'))
      assert.equal(pulse.duration,24)
      signals.push(pulse.weak)
    }
    assert(signals.length>10&&signals.at(-1)<signals[0]*0.5)
    sheddingCounts.push(signals.length)
  }
  assert(sheddingCounts[1]>sheddingCounts[0])
  console.log(`Tyre dirt after grass diminished on asphalt, ${sheddingCounts[0]} dry and ${sheddingCounts[1]} wet cues`)
  for(const [id,station] of [['BE',882],['DE2',12036]]){
    const path=paths.find(entry=>entry.track.id===id)
    for(const frequency of [24,60,120])for(const speed of [25,65]){
      const state={},signals=[]
      for(let frame=0;frame<frequency*400/speed;frame++){
        const position=(station-110+frame*speed/frequency)/path.step
        const gravity=normalGravity(path,path.get(Math.floor(position)),position,speed)
        const pulse=drivingPulse({speed,path,normalGravity:gravity},state,frame*1000/frequency,1)
        if(pulse)signals.push(pulse.source)
      }
      assert.deepEqual(signals,speed===65?['坡底增载','坡顶卸载']:[],`${id}, ${frequency} Hz, ${speed} m/s`)
    }
  }
  console.log('Spa and Nordschleife compression and crest cues at 24, 60 and 120 Hz passed')
  const bend={...paths[0].get(0),width:7,curve:0.003}
  const kerbPath={...paths[0],track:{...paths[0].track,width:7},get:()=>bend}
  for(const car of cars)for(const frequency of [60,120,240]){
    const sim=new Drive(kerbPath,car,{damage:true}),wheel=sim.wheels[1]
    sim.damage.corners=[0,1,0,0]
    wheel.lostCharge=0.8*wheel.pressureKPa/(wheel.gasTemp+273.15)
    sim.reset(true);sim.speed=21;sim.side=7.73-wheel.offset
    for(let frame=0;frame<frequency/30;frame++)contactPatch(sim,1/frequency,bend,0,0)
    const peak=wheel.rimStrikePeak
    assert(peak>0.6,`${car.name} rim impact did not register at ${frequency} Hz`)
    for(let frame=0;frame<frequency/60;frame++)contactPatch(sim,1/frequency,bend,0,0)
    // rimStrike averages the entire update. At 60 Hz the window still
    // contains 33–42 ms of contact that a 120/240 Hz sample excludes.
    assert(wheel.rimStrike<(frequency===60?0.28*peak:0.08),`${car.name} rim impact did not decay by 50 ms at ${frequency} Hz`)
    assert.equal(wheel.rimStrikePeak,peak)
    const pulse=drivingPulse(sim,{},0,1)
    assert.equal(pulse?.source,'轮圈冲击',`${car.name} at ${frequency} Hz`)
    assert.equal(pulse.duration,34);assert.equal(wheel.rimStrikePeak,0)
    for(let frame=0;frame<frequency/60;frame++)contactPatch(sim,1/frequency,bend,0,0)
    assert.equal(wheel.rimStrike,0,`${car.name} rim impact persisted at ${frequency} Hz`)
  }
  console.log(`Transient rim impacts retained at 60, 120 and 240 Hz across ${cars.length} cars`)
  for(const wet of [false,true])for(const side of [-1,1]){
    const sim=new Drive(paths[0],gt3,{assist:false,stability:true,wet,damage:true})
    sim.started=true;sim.damage.corners=side<0?[1,0,0,0]:[0,1,0,0]
    const input={throttle:0,brake:0,hand:false,steer:0}
    for(let frame=0;frame<2400;frame++)sim.tick(1/120,input)
    sim.speed=13
    const phases=Array.from({length:6},(_,index)=>Array.from({length:index+1},()=>({pulls:0,losses:0})))
    for(let frame=0;frame<180;frame++){
      sim.tick(1/120,input)
      for(const samples of phases){
        const state=samples[frame%samples.length]
        const pulse=drivingPulse(sim,state,frame*1000/120,1)
        if(pulse?.source==='轮胎失压'){
          assert.equal(Math.sign(pulse.weak-pulse.strong),side)
          assert.equal(pulse.simpleDuration,58+12*side)
          state.losses++
        }
        if(!pulse?.source.includes('跑偏'))continue
        assert.equal(Math.sign(sim.steeringPull),side)
        assert.equal(pulse.source,side<0?'向左跑偏':'向右跑偏')
        state.pulls++
      }
    }
    for(const {pulls,losses} of phases.flat())assert(pulls>0&&losses>pulls)
  }
  console.log('Left and right pressure loss produced matching pull cues in 84 dry/wet sampling cases')
  const skid=(launchFrames,wear=true)=>{
    const sim=new Drive(paths[0],gt3,{assist:false,stability:true,wet:false,wear,damage:false})
    const release=launchFrames+90,state={}
    let hits=0,last=-Infinity
    for(let frame=0;frame<release+240;frame++){
      sim.tick(1/120,{throttle:Number(frame<launchFrames),brake:0,hand:frame>=launchFrames&&frame<release,steer:0})
      if(frame%2)continue
      const now=frame*1000/120,pulse=drivingPulse(sim,state,now,0.75)
      if(pulse?.source!=='胎面磨平')continue
      assert(frame>=release&&now-last>=54)
      assert.equal(pulse.brakePulse+pulse.throttlePulse,0)
      assert(sim.wheels.some(wheel=>wheel.flatSpot>0&&wheel.load>0))
      last=now;hits++
    }
    return hits
  }
  const slowSpots=skid(240),fastSpots=skid(480)
  assert(slowSpots>0&&fastSpots>slowSpots);assert.equal(skid(480,false),0)
  console.log('Handbrake flat spot cadence after release, independent wear and damage toggles passed')
  const ricard=paths.find(path=>path.track.id==='FR2')
  const runoff=(side,wet)=>{
    const sim=new Drive(ricard,gt3,{assist:false,stability:true,wet})
    sim.started=true;sim.speed=30;sim.side=sim.road.width+side
    sim.x+=sim.side*sim.road.rx;sim.z+=sim.side*sim.road.rz
    sim.tick(1/120,{throttle:0,hand:false,steer:0,brake:0})
    const pulse=drivingPulse(sim,{},0,1)
    assert.equal(pulse.source,'缓冲区')
    return pulse.weak
  }
  for(const wet of [false,true]){
    const twoBlue=runoff(1.5,wet),allBlue=runoff(2.8,wet),red=runoff(3.5,wet)
    assert(twoBlue<allBlue&&allBlue<red)
  }
  console.log('Paul Ricard two-wheel, four-wheel and red-zone runoff feedback passed')
  const eifel=paths.find(path=>path.track.id==='DE2')
  for(const [name,side] of [['Adenauer Forst',1],['Brünnchen',-1]]){
    const center=eifel.track.landmarks.find(mark=>mark.name===name).distance
    assert.equal(eifel.get(Math.floor(center/eifel.step)).paverSide,side)
    const paving=(offset,wet)=>{
      const sim=new Drive(eifel,gt3,{assist:false,stability:true,wet})
      sim.totalIndex=Math.floor(center/eifel.step);sim.reset(true)
      sim.started=true;sim.speed=30;sim.side=side*Math.sign(offset)*(sim.road.width+Math.abs(offset))
      sim.x+=sim.side*sim.road.rx;sim.z+=sim.side*sim.road.rz
      sim.tick(1/120,{throttle:0,hand:false,steer:0,brake:0})
      const pulse=drivingPulse(sim,{},150,1)
      assert.equal(pulse.source,offset>0?'植草砖':'草地')
      assert.equal(sim.wheels.filter(wheel=>wheel.paverShare>0).length,offset<0?0:offset===2.1?2:4)
      return pulse.weak
    }
    for(const wet of [false,true]){
      const half=paving(2.1,wet),partial=paving(2.4,wet),full=paving(2.8,wet)
      assert(half<partial&&partial<full)
      paving(-2.8,wet)
    }
  }
  console.log('Nordschleife dry and wet pavers on both sides, tire overlap and opposite grass passed')
  const monza=paths.find(path=>path.track.id==='IT')
  const {straightLineTrim,drsAllowed}=await import('./aero.js')
  const zoneReminder=(id,gap,drsRequest,wet=false,lap=1)=>{
    const sim=new Drive(monza,cars.find(car=>car.id===id),{assist:false,stability:true,wet,race:true})
    const {sensor,start}=sim.drsZones[0],distance=lap*monza.track.length
    const state={}
    Object.assign(sim,{speed:55,throttle:1,drsRequest})
    for(let frame=-1;frame<=125;frame++){
      const time=frame/120
      sim.clock=100+time
      sim.progress=distance+sensor+(time-gap)*sim.speed
      drsAllowed(sim,sim.rivals[0],distance+sensor+time*sim.speed)
      straightLineTrim(sim,1/120,0)
    }
    assert.equal(sim.drsReady,false)
    sim.clock+=4;sim.progress=distance+start-1
    straightLineTrim(sim,1/120,0)
    assert.equal(drivingPulse(sim,state,0,1),null)
    sim.clock+=0.04;sim.progress+=2
    straightLineTrim(sim,1/120,0)
    const pulse=drivingPulse(sim,state,40,1)
    assert.equal(drivingPulse(sim,state,140,1),null)
    return pulse?.source
  }
  for(const id of [1,2,4]){
    assert.equal(zoneReminder(id,0.92,false),'DRS 就绪')
    assert.equal(zoneReminder(id,0.92,true),undefined)
    assert.equal(zoneReminder(id,0.92,undefined),undefined)
    assert.equal(zoneReminder(id,0.92,false,true),undefined)
    assert.equal(zoneReminder(id,0.92,false,false,0),undefined)
    assert.equal(zoneReminder(id,1,false),undefined)
  }
  console.log('Monza DRS haptics matched detection gaps, first-lap exclusion, activation, rain, held and automatic modes')
  const roggia=monza.track.landmarks[4]
  for(let interval=1;interval<=5;interval++)for(let phase=0;phase<interval;phase++){
    const sim=new Drive(monza,gt3,{assist:false,stability:true,wet:false})
    sim.totalIndex=Math.floor((roggia.distance-15)/monza.step);sim.reset(true)
    sim.started=true;sim.speed=42;sim.side=sim.road.width+2.26
    sim.x+=sim.side*sim.road.rx;sim.z+=sim.side*sim.road.rz
    const state={},signals=[]
    for(let frame=0;frame<15;frame++){
      sim.tick(1/120,{throttle:0,brake:0,steer:0,hand:false})
      if(frame%interval!==phase)continue
      const pulse=drivingPulse(sim,state,frame*1000/120,1)
      assert(sim.wheels.every(wheel=>!wheel.curbPeak))
      if(pulse)signals.push(pulse)
    }
    assert.equal(signals.length,1,`Monza 120/${interval} Hz phase ${phase}`)
    assert.equal(signals[0].source,'路肩');assert(signals[0].weak>0.5)
  }
  console.log('Monza Roggia narrow kerb pulse at 24, 30, 40, 60 and 120 Hz across all frame phases passed')
  for(let interval=1;interval<=6;interval++)for(let phase=0;phase<interval;phase++){
    const formula=new Drive(paths[0],cars.find(car=>car.id===1),{assist:false,stability:true,wet:false})
    const compressionState={}
    let bottomed=0
    for(let frame=0;frame<1000;frame++){
      formula.tick(1/120,{throttle:1,brake:0,steer:0,hand:false})
      if(frame%interval!==phase)continue
      const pulse=drivingPulse(formula,compressionState,frame*1000/120,0.75)
      if(pulse?.source==='悬架触底')bottomed++
    }
    assert.equal(bottomed,1,`Suspension 120/${interval} Hz phase ${phase}`)
  }
  console.log('Single bump-stop strike at 20, 24, 30, 40, 60 and 120 Hz across all frame phases passed')
  const count=all?paths.length*cars.length:Math.max(paths.length,cars.length)
  for(let index=0;index<count;index++)for(const wet of [false,true]){
    const path=paths[all?Math.floor(index/cars.length):(index+(wet?7:0))%paths.length],car=cars[index%cars.length]
    const sim=new Drive(path,car,{assist:false,stability:true,wet})
    const state={},strength=0.75
    let pulses=0
    for(let frame=0;frame<960;frame++){
      const braking=frame>=810,turning=frame>=580
      sim.tick(1/120,{throttle:braking?0:1,brake:braking?1:0,steer:turning?(index%2?0.76:-0.76):0,hand:frame>760&&frame<810})
      if(frame%2)continue
      const now=frame*1000/120,pulse=drivingPulse(sim,state,now,strength)
      if(!pulse)continue
      pulses++
      const label=`${car.name}, ${path.track.name}, ${wet?'wet':'dry'}, ${frame}, ${pulse.source}`
      assert(pulse.strong>=0&&pulse.strong<=strength&&pulse.weak>=0&&pulse.weak<=strength,label)
      for(const trigger of [pulse.brakePulse,pulse.throttlePulse])if(trigger!==undefined)assert(trigger>=0&&trigger<=strength,label)
      assert(pulse.duration>0&&state.nextPulse>=now+pulse.duration,label)
      sources.set(pulse.source,(sources.get(pulse.source)||0)+1)
    }
    assert(Number.isFinite(sim.speed+sim.progress+sim.impact)&&pulses>0,`${car.name}, ${path.track.name}, ${wet?'wet':'dry'}`)
    if(all&&wet&&(index+1)%cars.length===0)console.log(`${2*(index+1)} / ${count*2} complete`)
  }
  assert(sources.size>1)
  console.log(`${count*2} dry/wet runs covering ${cars.length} cars and ${paths.length} tracks passed`,Object.fromEntries(sources))
}

async function diagnostics(){
  await unitDiagnostics()
  await pollDiagnostics()
  if(process.argv.includes('--all-combinations'))return simulationDiagnostics(true)
  if(process.argv.includes('--simulation'))return simulationDiagnostics()
  if(process.argv.includes('--unit'))return
  const {chromium}=require('playwright-core')
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  const errors=[]
  const page=await browser.newPage({viewport:{width:720,height:480}})
  page.setDefaultTimeout(45000)
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text().slice(0,340))})
  const input=async state=>page.evaluate(state=>{
    const pad=window.testPad
    if('connected' in state)pad.connected=state.connected
    if('id' in state)pad.id=state.id
    if('mapping' in state)pad.mapping=state.mapping
    if('axes' in state)pad.axes=state.axes
    for(const [index,value] of Object.entries(state.buttons||{})){
      Object.assign(pad.buttons[index],{value,pressed:value>=0.5,touched:value>0})
    }
    pad.timestamp=performance.now()
    return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
  },state)
  const tap=async index=>{
    await input({buttons:{[index]:1}})
    await input({buttons:{[index]:0}})
  }
  const text=selector=>page.locator(selector).textContent()
  const dropdown=label=>page.locator(`select[aria-label="${label}"]`)
  const choose=(label,value)=>dropdown(label).selectOption(value)
  const read=label=>dropdown(label).inputValue()
  const learned=field=>page.waitForSelector(`#learn${field}[aria-pressed="false"]`,{timeout:16000})
  const expectMotorResult=async (selector,message)=>{
    await page.waitForSelector(`${selector}:enabled`,{timeout:4000})
    assert.equal(await text('#padNote'),message)
  }
  const motorRejected='振动接口未接受此次请求，请检查浏览器权限或手柄连接。'
  const stableBaseline=()=>page.evaluate(()=>new Promise(resolve=>{
    let start=performance.now(),last=start,frames=0
    function sample(now){
      if(now-last>250){start=now;frames=0}
      last=now
      if(++frames>=5&&now-start>=300)resolve()
      else requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  }))
  const ready=()=>page.waitForFunction(()=>document.querySelector('#loading')?.hidden&&document.querySelector('#device')?.textContent.includes('已连接'))
  const idle={axes:[0,0,0,0],buttons:{0:0,6:0,7:0}}
  try{
    await page.addInitScript(()=>{
      if(!localStorage.getItem('apex6.settings')){
        localStorage.setItem('apex6.settings',JSON.stringify({quality:0.55,sound:false,reflections:false,race:false,cam:0,assist:false}))
        localStorage.setItem('apex6.track','0')
        localStorage.setItem('apex6.car','33')
      }
      window.effects=[];window.motorResets=0
      window.testPad={id:'Standard Pad 1',mapping:'standard',index:0,connected:true,timestamp:0,axes:[0,0,0,0],
        buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0})),
        vibrationActuator:{type:'dual-rumble',effects:['dual-rumble'],reset:async()=>{
          window.motorResets++
          window.finishMotor?.('preempted');window.finishMotor=null
        },playEffect:async(type,settings)=>{
          window.effects.push({type,...settings})
          if(window.holdMotor&&settings.duration)return new Promise(resolve=>{window.finishMotor=resolve})
          return 'complete'
        }}}
      Object.defineProperty(navigator,'getGamepads',{value:()=>{
        const list=[null,null,null,null]
        for(const item of [window.testPad,window.secondPad])if(item?.connected)list[item.index]=item
        return list
      }})
    })
    const sourceMode=process.argv.includes('--source')
    const target=pathToFileURL(resolve(__dirname,sourceMode?'APEX-source.html':process.env.APEX_FILE||'dist/APEX.html')).href
    if(sourceMode){
      const {build}=require('esbuild')
      const result=await build({absWorkingDir:__dirname,entryPoints:['main.ts'],bundle:true,minify:true,legalComments:'none',write:false,target:'es2022'})
      const style=await readFile(resolve(__dirname,'design.css'),'utf8')
      const template=await readFile(resolve(__dirname,'index.html'),'utf8')
      const body=template.replace('STYLES',()=>style).replace('SCRIPT',()=>result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
      await page.route(target,route=>route.fulfill({contentType:'text/html',body}))
      console.log('Testing in-memory source bundle')
    }
    await page.goto(target)
    await ready()
    const model=await text('#model'),circuit=await text('#circuit'),mode=await text('#mode')
    await input({buttons:{15:NaN,4:NaN,1:NaN}})
    await input({buttons:{15:1,4:1,1:1}})
    assert.equal(await text('#model'),model);assert.equal(await text('#circuit'),circuit);assert.equal(await text('#mode'),mode)
    await input({buttons:{15:0,4:0,1:0}})
    await tap(15);assert.notEqual(await text('#model'),model)
    await tap(14);assert.equal(await text('#model'),model)
    await tap(5);assert.notEqual(await text('#circuit'),circuit)
    await tap(4);assert.equal(await text('#circuit'),circuit)
    await tap(1);assert.notEqual(await text('#mode'),mode)
    await tap(1);assert.equal(await text('#mode'),mode)
    await page.evaluate(()=>{
      window.testPad.buttons[1].value=1;window.testPad.buttons[1].pressed=true
      window.dispatchEvent(new Event('blur'))
      Object.defineProperty(document,'hidden',{configurable:true,value:true})
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('focus'))
    })
    await input({buttons:{1:1}});assert.equal(await text('#mode'),mode)
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})
    await input({buttons:{1:1}});assert.equal(await text('#mode'),mode)
    await input({buttons:{1:0}});await tap(1);assert.notEqual(await text('#mode'),mode);await tap(1)
    await page.evaluate(()=>{
      Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>false})
      window.dispatchEvent(new Event('blur'))
      // Returning to the same document is a history-cache restore. A normal
      // pagehide destroys the renderer and has no subsequent pageshow here.
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await input({});await tap(1);assert.equal(await text('#mode'),mode)
    await page.evaluate(()=>{
      delete document.hasFocus
      window.dispatchEvent(new Event('focus'))
    })
    await input({});await tap(1);assert.notEqual(await text('#mode'),mode);await tap(1)
    await page.evaluate(()=>{
      window.testPad.buttons[1].value=1;window.testPad.buttons[1].pressed=true
      window.dispatchEvent(new Event('blur'))
      window.dispatchEvent(new Event('focus'))
    })
    await input({buttons:{1:1}});assert.equal(await text('#mode'),mode)
    await input({buttons:{1:0}});assert.equal(await text('#mode'),mode)
    await tap(1);assert.notEqual(await text('#mode'),mode)
    await tap(1);assert.equal(await text('#mode'),mode)
    console.log('Held gamepad shortcut across window blur requires release before action')
    console.log('Menu D-pad, shoulders and mode passed',model,circuit)
    await page.click('#control')
    assert.match(await text('#layoutHint'),/4 轴、17 键、标准映射.*RT 加速/)
    await input({mapping:''})
    assert.match(await text('#layoutHint'),/4 轴、17 键、原始映射.*逐项识别/)
    await page.evaluate(()=>{window.originalButtons=window.testPad.buttons;window.testPad.buttons=[]})
    await input({axes:[-1,-1]})
    assert.match(await text('#layoutHint'),/2 轴、0 键.*分体踏板/)
    assert(await page.locator('#learnthrottle').isEnabled())
    assert.equal(await page.locator('#mapthrottle option[value^="b"]:enabled').count(),0)
    assert.equal(await page.locator('#mapthrottle option[value="b7"]:disabled').count(),1)
    assert.equal(await text('#outthrottle'),'缺失')
    assert.equal(await page.locator('#mapthrottle option[value="p2"]').count(),0)
    await page.click('#combinedPedals summary')
    await input({axes:[0,0.125]})
    await stableBaseline()
    await page.click('#combinedDetect')
    assert.equal(await page.locator('#combinedDetect').getAttribute('aria-pressed'),'true')
    await input({axes:[0,-0.75]})
    await page.waitForSelector('#combinedDetect[aria-pressed="false"]')
    assert.equal(await page.locator('#combinedAxis').inputValue(),'1')
    assert.equal(await read('油门'),'b7')
    await input({axes:[0,0.125]})
    const sharedStep=async value=>{
      await input({axes:[0,value]})
      await page.click('#combinedStep')
    }
    await page.click('#combinedStep')
    await sharedStep(0.125)
    await sharedStep(-0.75)
    await sharedStep(-0.5)
    assert.match(await text('#combinedNote'),/反方向/)
    await sharedStep(0.625)
    await input({axes:[0,0.625]})
    assert(await page.locator('#combinedStep').isDisabled())
    assert.equal(await text('#previewBrake'),'100%')
    assert.equal(await text('#previewThrottle'),'0%')
    await input({axes:[0,-0.3125]})
    assert.equal(await text('#previewBrake'),'0%')
    assert.equal(await text('#previewThrottle'),'50%')
    assert.equal(await read('油门'),'b7')
    await sharedStep(0.125)
    assert(await page.locator('#combinedPreview').isHidden())
    assert.equal(await read('油门'),'r1')
    assert.equal(await read('刹车'),'f1')
    for(const [value,gas,brake] of [[0.125,0,0],[-0.3125,50,0],[-0.75,100,0],[0.375,0,50],[0.625,0,100]]){
      await input({axes:[0,value]})
      assert.equal(await text('#outthrottle'),gas+'%')
      assert.equal(await text('#outbrake'),brake+'%')
    }
    await page.click('#combinedStep')
    await sharedStep(0.125)
    await page.click('#combinedCancel')
    assert.equal(await read('油门'),'r1')
    await page.click('#combinedStep')
    await input({axes:[0,NaN]})
    assert.match(await text('#combinedNote'),/信号异常/)
    assert.equal(await read('刹车'),'f1')
    await input({axes:[0,0.125]})
    assert.match(await text('#clearRanges'),/解除共轴/)
    await page.click('#clearRanges')
    assert.equal(await read('油门'),'-')
    assert.equal(await read('刹车'),'-')
    await input({axes:[0,-0.75]})
    assert.equal(await text('#outthrottle'),'—')
    assert.equal(await text('#outbrake'),'—')
    console.log('Raw HID shared pedal axis, reversed endpoints, offset centre, overlap rejection, cancel and signal loss passed')
    await input({axes:[0]})
    await page.click('#combinedPedals summary')
    const singleStep=async value=>{
      await input({axes:[value]})
      await page.click('#combinedStep')
    }
    for(const save of [false,true]){
      await singleStep(0);await singleStep(0);await singleStep(1);await singleStep(-1)
      assert.match(await text('#combinedStep'),/解除此轴转向/)
      assert.equal(await read('转向'),'a0')
      if(save)await singleStep(0)
      else await page.click('#combinedCancel')
      assert.equal(await read('转向'),save?'-':'a0')
    }
    await input({axes:[1]})
    assert.equal(await text('#outsteer'),'—');assert.equal(await text('#outthrottle'),'100%')
    console.log('Single-axis HID removed steering only after explicit pedal assignment and save')
    await input({axes:[]})
    assert.match(await text('#live'),/等待驱动提供按键或轴/)
    assert(await page.locator('#learnthrottle').isDisabled())
    await page.evaluate(()=>{window.testPad.buttons=window.originalButtons});await input({})
    assert.match(await text('#layoutHint'),/仅提供按键/)
    assert(await page.locator('#learnsteer').isDisabled())
    assert.equal(await page.locator('#mapsteer option[value="a0"]:disabled').count(),1)
    assert.equal(await text('#outsteer'),'缺失')
    assert.equal(await page.locator('#mapthrottle option[value="f0"]').count(),0)
    assert(await page.locator('#learnthrottle').isEnabled())
    await page.click('#learnturnLeft');await tap(14);await learned('turnLeft')
    await page.click('#learnturnRight');await tap(15);await learned('turnRight')
    assert.equal(await read('按键左转'),'b14')
    assert.equal(await read('按键右转'),'b15')
    await input({buttons:{14:1,15:0}})
    assert.equal(await text('#outturnLeft'),'100%')
    assert.equal(await text('#outturnRight'),'0%')
    await input({buttons:{14:0}})
    assert.match(await text('#mappingWarnings'),/上一辆车/)
    await input({mapping:'standard',...idle})
    assert.match(await text('#layoutHint'),/标准映射/)
    const sectionKeys=await page.locator('#padSections option').evaluateAll(options=>options.map(option=>option.value))
    assert.deepEqual(sectionKeys,['sensor','mapping','response','pedal','feedback','steering','travel','preview','profile'])
    for(const key of sectionKeys){
      await page.selectOption('#padSections',key)
      await page.locator('#goPadSection').press('Enter')
      const section=await page.evaluate(()=>{
        const heading=document.activeElement,rect=heading.getBoundingClientRect()
        const bar=document.querySelector('#dialog .bar'),dialog=document.querySelector('#dialog')
        return {id:heading.id,visible:rect.bottom<=dialog.getBoundingClientRect().bottom+1&&rect.top>=bar.getBoundingClientRect().bottom-1}
      })
      assert.equal(section.id,'padSection-'+key)
      assert(section.visible,key)
      if(key==='sensor'){
        assert(await page.evaluate(()=>document.querySelector('#sensorPanel').open))
        await page.click('#sensorPanel summary')
      }
      await page.locator('#padSection-'+key+' + button').press('Enter')
      assert.equal(await page.evaluate(()=>document.activeElement.id),'padSections')
      assert.equal(await page.inputValue('#padSections'),key)
    }
    await page.click('#steerCurve summary');await page.click('#pedalCurves summary')
    await page.waitForSelector('#steerCurve tbody td')
    await page.waitForSelector('#pedalCurves tbody td')
    assert.equal(await page.locator('.padCurve polyline[points]').count(),3)
    assert.equal(await page.locator('#pedalCurves tbody tr').count(),2)
    const plottedExpo=page.locator('#adjustexpo'),originalPlottedExpo=await plottedExpo.inputValue()
    const plottedDead=Number(await page.inputValue('#adjustdead'))
    await plottedExpo.fill('2');await input({})
    assert.equal(await text('#steerCurve tbody td:nth-child(3)'),(100*((0.5-plottedDead)/(1-plottedDead))**2).toFixed(1)+'%')
    await plottedExpo.fill(originalPlottedExpo)
    for(const width of [320,390,459,460,720]){
      await page.setViewportSize({width,height:480})
      const fit=await page.evaluate(()=>{
        const panel=document.querySelector('#dialog')
        const choices=[...document.querySelectorAll('#bindings .mappingRow select')]
        const pulse=document.querySelector('#pulseType'),preview=document.querySelector('#pulsePreview')
        const context=document.createElement('canvas').getContext('2d')
        context.font=getComputedStyle(pulse).font
        const longest=Math.max(...Array.from(pulse.options,item=>context.measureText(item.textContent).width))
        return {overflow:panel.scrollWidth-panel.clientWidth,width:Math.min(...choices.map(item=>item.clientWidth)),height:Math.min(...choices.map(item=>item.offsetHeight)),
          pulseWidth:pulse.clientWidth,longest,pressSize:Math.min(preview.offsetHeight,preview.offsetWidth,pulse.offsetHeight),
          directory:Math.min(...[...document.querySelectorAll('#padIndex select,#padIndex button,.padSectionTitle button')].map(item=>Math.min(item.offsetHeight,item.offsetWidth)))}
      })
      assert.equal(fit.overflow,0)
      assert(fit.width>=150&&Number.isFinite(fit.width),`${width}px, map width ${fit.width}px`)
      assert(fit.pulseWidth>=fit.longest+36,`${width}px, preview width ${fit.pulseWidth}px for ${fit.longest}px label`)
      assert(fit.pressSize>=44,`${width}px, preview target ${fit.pressSize}px`)
      assert(fit.directory>=44,`${width}px, section target ${fit.directory}px`)
      if(width<460)assert(fit.height>=44)
    }
    const gain=page.locator('[aria-label="驾驶振动强度"]')
    const damping=page.locator('#adjuststeerDamping')
    assert.equal(await damping.inputValue(),'0')
    await damping.fill('0.003')
    assert.equal(await damping.getAttribute('aria-valuetext'),'0.3%')
    await damping.fill('0')
    assert.equal(await gain.inputValue(),'0.75')
    await gain.fill('0.42');assert.equal(await gain.inputValue(),'0.42')
    const debounce=page.locator('[aria-label="快捷键防抖"]')
    assert.equal(await debounce.inputValue(),'0')
    await debounce.fill('65');assert.equal(await debounce.getAttribute('aria-valuetext'),'65ms')
    assert.equal(await gain.getAttribute('aria-valuetext'),'42%')
    assert.equal(await page.locator('#outsteer').getAttribute('aria-live'),'off')
    await input({axes:[-0.04,0,0,0],buttons:{7:0.63,6:0.27,0:1}})
    assert.equal(await text('#steerCurve .padCurvePlots output'),'4.0% → 0.0%')
    assert.equal(await text('#pedalCurves .padCurvePlots>div:first-child output'),'63.0% → 63.0%')
    await page.click('#steerCurve summary');await page.click('#pedalCurves summary')
    assert.equal(await text('#outsteer'),'0%')
    assert.equal(await text('#outthrottle'),'63%');assert.equal(await text('#outbrake'),'27%')
    assert.equal(await text('#outhand'),'100%')
    await page.locator('#readInputs').press('Enter')
    assert.match(await text('#readingSummary'),/转向回正，按键左转未分配，按键右转未分配，油门 63%，刹车 27%，手刹 100%/)
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>!document.querySelector('#captureSensors').disabled)
    await page.waitForFunction(()=>document.querySelector('#tracethrottle').getAttribute('d')?.includes('L'))
    assert.equal(await text('#meterthrottle'),'63%');assert.equal(await text('#meterbrake'),'27%')
    await input({buttons:{13:0.7}});await input({buttons:{13:0}})
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('B13 按下 1 次 / 松开 1 次'))
    const saveReport=async(snapshot=false)=>{
      const download=page.waitForEvent('download')
      await page.click(snapshot?'#exportSnapshot':'#exportSensors')
      const file=await download
      assert.match(file.suggestedFilename(),snapshot?/^apex6-pad-snapshot-[\dTZ-]+\.json$/:/^apex6-pad-diagnostics-[\dTZ-]+\.json$/)
      return JSON.parse(await readFile(await file.path(),'utf8'))
    }
    const report=await saveReport()
    assert(!JSON.stringify(report).includes('Standard Pad 1'))
    assert.equal(report.buttons[13].presses,1);assert.equal(report.inputs.throttle.output,0.63)
    assert.equal(report.trace.output.throttle.at(-1),0.63);assert.equal(report.trace.offsetMs.at(-1),0)
    assert(report.vibration.dualRumble)
    await page.evaluate(()=>{
      const update=()=>{
        window.testPad.timestamp=performance.now()-5
        window.timestampFrame=requestAnimationFrame(update)
      }
      update()
    })
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('主设备时间戳更新 '))
    const {timing}=await saveReport()
    assert.equal(timing.timestamp.status,'ready')
    assert(timing.timestamp.observedHz>0&&timing.timestamp.observedHz<=timing.observedHz)
    assert(timing.timestamp.medianAgeMs>=5&&timing.timestamp.p95AgeMs>=timing.timestamp.medianAgeMs)
    await page.evaluate(()=>cancelAnimationFrame(window.timestampFrame))
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('主设备时间戳更新次数不足'))
    const stalled=(await saveReport()).timing
    assert.equal(stalled.timestamp.status,'sparse')
    assert.equal(stalled.timestamp.observedHz,null);assert.equal(stalled.timestamp.medianAgeMs,null)
    assert(stalled.observedHz>0)
    console.log('Browser cadence remained available after a stopped Gamepad timestamp cleared its rate and age')
    await page.evaluate(()=>{window.testPad.timestamp-=100})
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('已暂停该设备的静置校准建议'))
    assert(await page.locator('#useDiagnosticCenter').isDisabled())
    assert(await page.locator('#applyDead').isDisabled())
    const interruptedClock=await saveReport()
    assert.equal(interruptedClock.timing.timestamp.status,'nonmonotonic')
    assert.equal(interruptedClock.inputs.steer.suggestedDead,null)
    await page.evaluate(()=>{window.testPad.timestamp=performance.now()-5})
    await page.waitForFunction(()=>!document.querySelector('#useDiagnosticCenter').disabled)
    assert.doesNotMatch(await text('#diagnostics'),/已暂停该设备的静置校准建议/)
    console.log('Device timestamp rollback suspends the live calibration controls until the fault leaves the two-second window')
    await page.check('#reportIdentity')
    assert.equal((await saveReport()).deviceId,'Standard Pad 1')
    assert(!await page.isChecked('#reportIdentity'))
    await input({axes:[-1,0,0,0]});assert.equal(await text('#outsteer'),'-100%')
    assert.equal(await text('#metersteer'),'左 100%')
    await page.click('#readInputs');assert.match(await text('#readingSummary'),/转向向左 100%/)
    await input({axes:[1,0,0,0]});assert.equal(await text('#outsteer'),'100%')
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('A0 -1.000…1.000'))
    await page.evaluate(()=>{
      const pad=window.testPad
      let offset=0.003
      function hold(){
        pad.axes[0]=0.5+offset;offset=-offset
        pad.timestamp=performance.now()
        window.dampingSample=requestAnimationFrame(hold)
      }
      hold();document.querySelector('#resetDiagnostics').click()
    })
    await page.waitForSelector('#applyDamping:visible')
    const suggestedBand=(await saveReport()).dampingReference.band
    assert(suggestedBand>0&&suggestedBand<=0.02)
    await page.evaluate(()=>{
      const value=window.testPad.axes[0]
      window.testPad.axes[0]=0.95;document.querySelector('#applyDamping').click();window.testPad.axes[0]=value
    })
    assert.match(await text('#deadNote'),/未调整中段抑抖/)
    assert.equal(await damping.inputValue(),'0')
    await page.click('#applyDamping')
    assert.equal(Number(await damping.inputValue()),suggestedBand)
    assert.match(await text('#deadNote'),/已采用.*转向中段抑抖/)
    await page.evaluate(()=>cancelAnimationFrame(window.dampingSample))
    await damping.fill('0')
    await input({axes:[0.04,0,0,0],buttons:{0:0,6:0.05,7:0.04}})
    await page.click('#resetDiagnostics')
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('中点偏差 0.040'))
    assert.match(await text('#diagnostics'),/浏览器采样 \d+ 次，约 [\d.]+ Hz，间隔中位数/)
    assert.match(await text('#diagnostics'),/主设备时间戳/)
    assert.match(await text('#diagnostics'),/无法测量硬件轮询率或按键到画面的实际延迟/)
    assert.match(await text('#diagnostics'),/油门 B7.*峰峰值 0.000/)
    assert.match(await text('#diagnostics'),/当前偏差 0\.040/)
    assert.match(await text('#diagnostics'),/油门 B7.*原始 0\.040.*校准后 4\.0%/)
    assert(!(await text('#diagnostics')).includes('A0 -1.000…1.000'))
    const centerDead=page.locator('[aria-label="中心死区"]')
    await centerDead.fill('0.01')
    await page.waitForFunction(()=>!document.querySelector('#applyDead').disabled)
    assert.match(await text('#diagnostics'),/建议将中心死区从 1% 调至 5%/)
    await page.evaluate(()=>{
      window.testPad.axes[0]=0.8
      document.querySelector('#applyDead').click()
      window.testPad.axes[0]=0.04
    })
    assert.equal(await centerDead.inputValue(),'0.01')
    assert.match(await text('#deadNote'),/未修改死区/)
    await page.click('#applyDead');assert.equal(await centerDead.inputValue(),'0.05')
    assert.equal(await centerDead.getAttribute('aria-valuetext'),'5%')
    await centerDead.fill('0.07')
    await page.waitForFunction(()=>!document.querySelector('#useDiagnosticCenter').disabled)
    await page.click('#useDiagnosticCenter');await input({})
    assert.match(await text('#steerNote'),/已采用诊断中点 0\.040/)
    assert.equal(await text('#outsteer'),'0%')
    await page.click('#clearSteer');await input({axes:[0,0,0,0]})
    await page.click('#captureSensors')
    assert.match(await text('#sensorSnapshot'),/手动记录/)
    const savedSnapshot=await text('#sensorSnapshot')
    await page.click('#resetDiagnostics')
    assert.equal(await text('#sensorSnapshot'),savedSnapshot)
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('油门 B7　峰峰值 0.000'))
    const idleTriggers=await text('#diagnostics')
    assert.match(idleTriggers,/B6 按下 0 次 \/ 松开 0 次 · 峰值 0\.050 · 未达到 50% 采样阈值/)
    assert.match(idleTriggers,/B7 按下 0 次 \/ 松开 0 次 · 峰值 0\.040 · 未达到 50% 采样阈值/)
    await input({axes:[0.06,0,0,0],buttons:{7:0.09}})
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('油门 B7　峰峰值 0.050'))
    assert.match(await text('#diagnostics'),/静置/)
    await input({buttons:{7:0.012,6:0.005}})
    await page.click('#resetDiagnostics')
    await page.waitForSelector('#applyDeadthrottle:visible')
    assert.match(await text('#diagnostics'),/按键采样：尚无按键操作/)
    assert.equal(await text('#applyDeadthrottle'),'采用油门死区 2%')
    assert.equal(await text('#applyDeadbrake'),'采用刹车死区 1%')
    await page.evaluate(()=>{
      const trigger=window.testPad.buttons[7]
      trigger.value=0.4
      document.querySelector('#applyDeadthrottle').click()
      trigger.value=0.012
    })
    assert.match(await text('#deadNote'),/未修改死区/)
    assert.equal(await page.inputValue('#adjustthrottleDead'),'0')
    await page.click('#applyDeadthrottle');await input({})
    assert.equal(await page.inputValue('#adjustthrottleDead'),'0.02')
    assert.equal(await page.inputValue('#adjustbrakeDead'),'0')
    await page.click('#applyDeadbrake');await input({})
    assert.equal(await page.inputValue('#adjustbrakeDead'),'0.01')
    assert.equal(await text('#outthrottle'),'0%');assert.equal(await text('#outbrake'),'0%')
    await input({buttons:{7:0.09,6:0.05}})
    await page.click('#sensorPanel summary')
    const throttleDead=page.locator('[aria-label="油门死区"]'),brakeDead=page.locator('[aria-label="刹车死区"]')
    await brakeDead.fill('0')
    await throttleDead.fill('0.1');await input({})
    assert.equal(await text('#outthrottle'),'0%');assert.equal(await text('#outbrake'),'5%')
    await brakeDead.fill('0.08');await input({buttons:{7:0.55}})
    assert.equal(await text('#outthrottle'),'50%');assert.equal(await text('#outbrake'),'0%')
    await throttleDead.fill('0');await brakeDead.fill('0')
    console.log('Rolling sensor readings, reset, center deviation and independent pedal dead zones passed')
    await input(idle)
    await page.click('#vibrate')
    assert.deepEqual(await page.evaluate(()=>window.effects[0]),{type:'dual-rumble',duration:160,strongMagnitude:0.48,weakMagnitude:0.6,startDelay:0})
    await page.selectOption('#pulseType','碰撞');await page.click('#pulsePreview')
    assert.match(await text('#padNote'),/模拟碰撞/)
    assert.equal(await page.evaluate(()=>window.effects[1].strongMagnitude),0.85*0.42)
    await page.click('#learnhand')
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>!document.querySelector('#captureSensors').disabled)
    const resetsBeforeBlur=await page.evaluate(()=>{
      window.holdMotor=true
      document.querySelector('#vibrate').click()
      if(!window.finishMotor)throw Error('Missing active vibration before blur')
      // Replacing a still-running preview can already have reset this motor.
      const before=window.motorResets
      window.dispatchEvent(new Event('blur'))
      window.holdMotor=false
      return before
    })
    assert(await page.locator('#captureSensors').isDisabled())
    assert(await page.locator('#sensorMeters').isHidden())
    assert.match(await text('#sensorSnapshot'),/失焦前/)
    assert.equal(await page.evaluate(()=>window.motorResets),resetsBeforeBlur+1)
    assert.equal(await page.locator('#learnhand').getAttribute('aria-pressed'),'false')
    await input({axes:[-1,0,0,0],buttons:{0:1,6:0.8,7:1}})
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await input({})
    await page.click('#sensorPanel summary')
    assert.match(await text('#inputRecovery'),/松开油门、刹车、手刹/)
    assert.match(await text('#inputRecovery'),/转向轴回正/)
    await page.click('#readInputs');assert.match(await text('#readingSummary'),/油门 100%，需先松开/)
    assert.match(await text('#readingSummary'),/转向向左 100%，请先回正/)
    await input({buttons:{0:0,6:0.09,7:0.1}})
    assert.match(await text('#inputRecovery'),/松开油门、刹车.*低于 3%/)
    await input({buttons:{6:0.029,7:0.03}})
    assert.match(await text('#inputRecovery'),/松开油门。.*低于 3%/)
    await input(idle);await page.waitForSelector('#inputRecovery',{state:'hidden'})
    await page.evaluate(()=>{window.testPad.vibrationActuator=null})
    await page.click('#vibrate')
    await page.waitForFunction(()=>document.querySelector('#padNote').textContent.includes('未提供'))
    assert.equal(await page.evaluate(()=>window.effects.length),3)
    await page.evaluate(()=>{
      window.pulses=[]
      window.testPad.hapticActuators=[{pulse:async(strength,duration)=>{
        window.pulses.push([strength,duration])
        if(window.pulses.length===2)return new Promise(resolve=>{window.finishPulse=resolve})
        if(!duration)window.finishPulse?.(false)
        return true
      }}]
    })
    await page.click('#vibrate')
    await page.waitForFunction(()=>document.querySelector('#padNote').textContent.includes('单马达接口已响应'))
    // The mock acknowledges immediately, although the motor keeps running.
    // Isolate the cancellation below from the preceding preview's timeout.
    await page.locator('#stopPadPreview').waitFor({state:'hidden'})
    await page.click('#vibrate')
    await page.locator('[aria-label="路感振动"]').uncheck()
    assert.deepEqual(await page.evaluate(()=>window.pulses),[[0.6,160],[0.6,160],[0,0]])
    await page.locator('[aria-label="路感振动"]').check()
    await page.evaluate(()=>{window.testPad.vibrationActuator={playEffect:async()=>{throw new Error('Unsupported')}}})
    await page.click('#vibrate')
    assert.deepEqual(await page.evaluate(()=>window.pulses.at(-1)),[0.6,160])
    await page.locator('#stopPadPreview').waitFor({state:'hidden'})
    await page.evaluate(()=>{window.testPad.vibrationActuator={playEffect:()=>new Promise(()=>{})}})
    await page.click('#vibrate')
    await expectMotorResult('#vibrate','设备在 900 毫秒内没有响应，已停止试振。请检查手柄连接。')
    assert(await page.locator('#pulsePreview').isEnabled())
    await page.evaluate(()=>{window.testPad.vibrationActuator={playEffect:async()=>'preempted'}})
    await page.click('#vibrate')
    await expectMotorResult('#vibrate','试振被其他振动请求中断，请稍后重试。')
    assert.equal(await page.evaluate(()=>window.pulses.length),4)
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>!document.querySelector('#captureSensors').disabled)
    const {responses,lastCommand,lastTiming,timingSummary}=(await saveReport()).vibration
    assert.equal(timingSummary.preview.pulse.samples,2)
    assert.equal(timingSummary.preview.pulse.recovered,1)
    assert.equal(timingSummary.preview.pulse.requested.medianMs,160)
    assert.equal(timingSummary.preview['dual-rumble'].samples,2)
    assert.equal(timingSummary.preview['dual-rumble'].fallback,null)
    assert.match(await text('#diagnostics'),/试振与模拟路感.*单马达最近 2 次.*1 次回退/)
    assert(lastTiming.routeMs>=0&&lastTiming.fallbackWaitMs>=0)
    assert.equal(lastTiming.totalMs,lastTiming.routeMs+lastTiming.fallbackWaitMs)
    assert.match(await text('#diagnostics'),/回退前等待 \d+ 毫秒/)
    assert.deepEqual(lastCommand,{type:'pulse',source:'试振',duration:160,strength:0.6,recovered:true})
    assert.match(await text('#diagnostics'),/试振，160 毫秒，回退至单马达 60%/)
    assert.deepEqual(responses['dual-rumble'],{complete:2,rejected:1,timeout:1,preempted:1,recovered:0})
    assert.deepEqual(responses.pulse,{complete:2,rejected:0,timeout:0,preempted:0,recovered:1})
    await page.click('#clearMotorTiming')
    await page.waitForFunction(()=>!document.querySelector('#diagnostics').textContent.includes('单马达最近'))
    assert(await page.locator('#clearMotorTiming').isDisabled())
    const cleared=(await saveReport()).vibration
    assert.equal(cleared.timingSummary,undefined)
    assert.deepEqual(cleared.lastCommand,lastCommand)
    assert.deepEqual(cleared.lastTiming,lastTiming)
    assert.deepEqual(cleared.responses,responses)
    await page.click('#sensorPanel summary')
    for(const response of ['complete','not-supported']){
      await page.evaluate(result=>{
        window.detachedMotor=[]
        let finish
        window.testPad.vibrationActuator={
          playEffect(){window.detachedMotor.push('started');return new Promise(resolve=>{finish=resolve})},
          async reset(){window.detachedMotor.push('stopped')}
        }
        document.querySelector('#vibrate').click()
        window.testPad.vibrationActuator={async playEffect(){window.detachedMotor.push('unexpected');return 'complete'}}
        finish(result)
      },response)
      await expectMotorResult('#vibrate','试振已停止。')
      assert.deepEqual(await page.evaluate(()=>window.detachedMotor),['started','stopped'])
      assert.equal(await page.evaluate(()=>window.pulses.length),4)
    }
    await page.evaluate(()=>{window.testPad.vibrationActuator=null})
    const directional=[
      ['路肩',35,73],['草地',57,87],['植草砖',24,40],['砂石',28,48],['缓冲区',36,60],
      ['轮圈冲击',22,46],['轮胎失压',46,70],['轮圈受损',26,46],['胎面磨平',20,36],['后视镜擦碰',19,39]
    ]
    const wheelPulses=directional.flatMap(([name,left,right])=>[['左'+name,left],['右'+name,right]])
    await page.selectOption('#pulseType','右路肩')
    assert.match(await text('#pulseRequest'),/预计单马达.*73 毫秒/)
    assert.equal(await page.locator('#pulseRequest meter').count(),1)
    assert.equal(await page.evaluate(()=>window.pulses.length),4)
    for(const [source,duration] of [['向左跑偏',20],['向右跑偏',50],['左侧碰撞',84],['右侧碰撞',136],...wheelPulses]){
      await page.selectOption('#pulseType',source)
      await page.click('#pulsePreview')
      await page.waitForFunction(()=>!document.querySelector('#pulsePreview').disabled)
      assert.equal(await page.evaluate(()=>window.pulses.at(-1)[1]),duration)
      assert.match(await text('#padNote'),new RegExp(`${source}.*持续 ${duration} 毫秒。单马达接口已响应`))
      await page.evaluate(()=>{window.testPad.vibrationActuator={playEffect:async()=>{throw new Error('Unsupported')}}})
    }
    console.log('Single-motor directional duration, dual-motor rejection fallback and pulse preview passed')
    await page.evaluate(()=>{window.testPad.vibrationActuator=null;window.testPad.hapticActuators=[]})
    console.log('Analog triggers, dead zone, steering range, handbrake and user vibration test passed')
    await page.evaluate(()=>{
      window.secondPad={...window.testPad,index:1,axes:[0.4,0,0,0],buttons:window.testPad.buttons.map(button=>({...button}))}
      window.triggerCommands=[]
      window.triggerStops=[]
      window.secondPad.vibrationActuator={effects:['trigger-rumble','dual-rumble'],playEffect:async(type,settings)=>{
        // With no reset() the browser gets an explicit zero-length stop.
        if(settings.duration===0){window.triggerStops.push({type,...settings});return 'complete'}
        window.triggerCommands.push({type,...settings})
        if(window.rejectTrigger&&type==='trigger-rumble')throw new Error('Trigger unavailable')
        return 'complete'
      }}
    })
    await input({})
    assert.equal(await page.locator('#triggerMapping').count(),0)
    await page.click('#findPad')
    assert(await page.locator('#padOptions').evaluate(node=>node.inert))
    await page.click('#findPad')
    assert.equal(await read('输入设备'),'-1')
    assert.match(await text('#findNote'),/已取消/)
    await page.click('#findPad')
    await input({buttons:{7:1}})
    await page.waitForFunction(()=>document.querySelector('#deviceList').value==='0')
    assert.match(await text('#inputRecovery'),/松开油门/)
    await input({buttons:{7:0}})
    await page.click('#findPad')
    await input({buttons:{7:0.37}})
    await page.waitForFunction(()=>document.querySelector('#findNote').textContent.includes('完全松开 B7'))
    await input({buttons:{7:0}})
    await page.waitForFunction(()=>document.querySelector('#findNote').textContent.includes('B7 已松开'))
    assert.equal(await read('输入设备'),'0')
    await page.click('#findPad')
    await input({axes:[0.18,0,0,0]})
    await page.waitForFunction(()=>document.querySelector('#findNote').textContent.includes('A0 轴回到起始位置'))
    await page.evaluate(async()=>{
      window.testPad.axes[0]=0
      await new Promise(done=>requestAnimationFrame(done))
      window.testPad.axes[0]=0.18
    })
    await input({})
    assert(await page.locator('#padOptions').evaluate(node=>node.inert))
    await input({axes:[0,0,0,0]})
    await page.waitForFunction(()=>document.querySelector('#findNote').textContent.includes('A0 已回正'))
    assert.equal(await read('输入设备'),'0')
    await page.click('#findPad')
    await page.evaluate(()=>Object.assign(window.secondPad.buttons[9],{value:1,pressed:true}))
    await page.waitForFunction(()=>document.querySelector('#deviceList').value==='1')
    assert.match(await text('#findNote'),/接口 2 · 配置 2/)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'findPad')
    assert.match(await page.locator('#deviceList').getAttribute('aria-description'),/当前接口 2，配置 2/)
    assert(!await page.locator('#padOptions').evaluate(node=>node.inert))
    await page.uncheck('#adjustrumble');assert.match(await text('#triggerMapping'),/驾驶振动已关闭/)
    await page.check('#adjustrumble');assert.match(await text('#triggerMapping'),/左扳机接收刹车，右扳机接收油门/)
    await page.locator('#adjustleftTriggerGain').fill('0')
    assert.match(await text('#triggerMapping'),/左扳机振动比例为 0%，右扳机接收油门/)
    await page.locator('#adjustleftTriggerGain').fill('0.5')
    await page.locator('#adjustrightTriggerGain').fill('0.25')
    await page.selectOption('#pulseType','ABS')
    const requestLevels=()=>page.locator('#pulseRequest meter').evaluateAll(nodes=>nodes.map(node=>node.value))
    assert.match(await text('#pulseRequest'),/预计握把与扳机.*45 毫秒/)
    assert.deepEqual(await requestLevels(),[0.48*0.75,0.27*0.75,0.56*0.75*0.5,0])
    await page.locator('#adjustabsGain').fill('0.5')
    assert.deepEqual(await requestLevels(),[0.48*0.75*0.5,0.27*0.75*0.5,0.56*0.75*0.25,0])
    await page.locator('#adjustabsGain').fill('0')
    assert.match(await text('#pulseRequest'),/ABS 振动比例为 0%/)
    assert.deepEqual(await requestLevels(),[])
    await page.locator('#adjustabsGain').fill('1')
    assert.equal(await page.evaluate(()=>window.triggerCommands.length),0)
    await page.click('#testleftTrigger');await page.click('#testrightTrigger')
    const command=await page.evaluate(()=>window.triggerCommands)
    assert.equal(command.length,2)
    assert.equal(command[0].type,'trigger-rumble');assert.equal(command[0].duration,160)
    assert.equal(command[0].leftTrigger,0.4*0.75*0.5);assert.equal(command[0].rightTrigger,0)
    assert.equal(command[1].rightTrigger,0.4*0.75*0.25);assert.equal(command[1].leftTrigger,0)
    assert(command.every(effect=>effect.strongMagnitude===0&&effect.weakMagnitude===0))
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>!document.querySelector('#captureSensors').disabled)
    assert.deepEqual((await saveReport()).vibration.lastCommand,{...command[1],source:'右扳机单侧试振',recovered:false})
    assert.match(await text('#diagnostics'),/右扳机单侧试振，160 毫秒，握把强 0%、弱 0%，扳机左 0%、右 8%/)
    await page.click('#sensorPanel summary')
    await page.evaluate(()=>{window.rejectTrigger=true})
    await page.click('#testleftTrigger')
    await expectMotorResult('#testleftTrigger',motorRejected)
    assert.equal(await page.evaluate(()=>window.triggerCommands.length),3)
    await page.selectOption('#pulseType','ABS');await page.click('#pulsePreview')
    await page.waitForFunction(()=>document.querySelector('#padNote').textContent.includes('已改用握把双马达'))
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>!document.querySelector('#captureSensors').disabled)
    const {responses:triggerResponses,lastCommand:recoveredTrigger,lastTiming:triggerTiming,timingSummary:triggerDistribution}=(await saveReport()).vibration
    assert.equal(triggerDistribution.preview['trigger-rumble'].samples,2)
    assert.equal(triggerDistribution.preview['trigger-rumble'].recovered,0)
    assert.equal(triggerDistribution.preview['dual-rumble'].samples,1)
    assert.equal(triggerDistribution.preview['dual-rumble'].recovered,1)
    assert.equal(triggerDistribution.preview['dual-rumble'].fallback.medianMs,triggerTiming.fallbackWaitMs)
    assert(triggerTiming.routeMs>=0&&triggerTiming.fallbackWaitMs>=0)
    assert.equal(triggerTiming.totalMs,triggerTiming.routeMs+triggerTiming.fallbackWaitMs)
    assert.deepEqual(recoveredTrigger,{...await page.evaluate(()=>window.triggerCommands.at(-1)),source:'ABS',recovered:true})
    assert(!('leftTrigger' in recoveredTrigger))
    assert.deepEqual(triggerResponses['trigger-rumble'],{complete:2,rejected:2,timeout:0,preempted:0,recovered:0})
    assert.deepEqual(triggerResponses['dual-rumble'],{complete:1,rejected:0,timeout:0,preempted:0,recovered:1})
    assert(!triggerResponses.pulse)
    await page.click('#sensorPanel summary')
    await page.evaluate(()=>{window.rejectTrigger=false})
    const previewEffect=async source=>{
      await page.selectOption('#pulseType',source);await page.click('#pulsePreview')
      return page.evaluate(()=>window.triggerCommands.at(-1))
    }
    const previews=await page.locator('#pulseType option').evaluateAll(options=>options.map(option=>option.value))
    assert.deepEqual(await page.locator('#pulseType optgroup').evaluateAll(groups=>groups.map(group=>[group.label,group.children.length])),[
      ['路面',16],['转向与悬架',8],['加速与制动',12],['抓地与侧滑',8],['轮胎与轮圈',12],['擦碰与撞击',7],['引擎、升挡、路噪与油刹压感',6]
    ])
    assert.deepEqual(previews,[
      ...['路肩','草地','植草砖','砂石','缓冲区'].flatMap(name=>[name,'左'+name,'右'+name]),'水膜',
      '转向回正','方向盘打满','向左跑偏','向右跑偏','悬架触底','车轮落地','坡底增载','坡顶卸载',
      '换挡','DRS 就绪','起步空转','驱动轮空转','牵引力控制','倒车牵引力控制','ABS','抱死','稳定辅助减压','制动盘水膜','制动盘低温','制动热衰减',
      '前轴抓地余量低','后轴抓地余量低','两轴抓地余量低','滑移','前轮侧滑','后轮侧滑','恢复抓地','胎面泥沙',
      ...['轮圈冲击','轮圈受损','轮胎失压','胎面磨平'].flatMap(name=>[name,'左'+name,'右'+name]),
      '擦墙','左后视镜擦碰','右后视镜擦碰','碰撞','左侧碰撞','右侧碰撞','缓冲墙碰撞',
      '引擎转速','发车预转','滚动路噪','升挡提示','油门压感','刹车压感'
    ])
    const textures=['engineGain','roadGain','shiftCueGain','pressureGain']
    for(const key of textures){
      assert.equal(await page.inputValue('#adjust'+key),'0')
      await page.fill('#adjust'+key,'0.5')
    }
    for(const source of previews){
      const count=await page.evaluate(()=>window.triggerCommands.length)
      const effect=await previewEffect(source)
      assert.equal(await page.evaluate(()=>window.triggerCommands.length),count+1,source)
      if(source==='缓冲墙碰撞')assert.equal(effect.duration,146)
      else assert(effect.duration>0&&effect.duration<=110,source)
      assert(Math.max(effect.strongMagnitude,effect.weakMagnitude)>0,source)
      assert((await text('#padNote')).includes(`模拟${source}`),source)
    }
    for(const key of textures)await page.fill('#adjust'+key,'0')
    assert(await page.evaluate(()=>window.triggerStops.every(stop=>!stop.strongMagnitude&&!stop.weakMagnitude&&!stop.leftTrigger&&!stop.rightTrigger)))
    console.log(`All ${previews.length} driving feedback previews reached the simulated actuator`)
    const frontLimit=await previewEffect('前轴抓地余量低'),rearLimit=await previewEffect('后轴抓地余量低'),bothLimit=await previewEffect('两轴抓地余量低')
    assert(frontLimit.duration<bothLimit.duration&&bothLimit.duration<rearLimit.duration)
    assert(frontLimit.weakMagnitude>frontLimit.strongMagnitude)
    assert(rearLimit.strongMagnitude>rearLimit.weakMagnitude)
    assert.equal(bothLimit.strongMagnitude,bothLimit.weakMagnitude)
    const reserveGain=page.locator('#adjustreserveGain')
    assert.equal(await reserveGain.inputValue(),'0.75')
    await reserveGain.fill('0.25')
    const subtleLimit=await previewEffect('前轴抓地余量低')
    assert(Math.abs(frontLimit.weakMagnitude-3*subtleLimit.weakMagnitude)<1e-8)
    await reserveGain.fill('0')
    const beforeDisabled=await page.evaluate(()=>window.triggerCommands.length)
    await previewEffect('后轴抓地余量低')
    assert.equal(await page.evaluate(()=>window.triggerCommands.length),beforeDisabled)
    assert.match(await text('#padNote'),/抓地余量提示为 0%/)
    await reserveGain.fill('0.75')
    for(const [field,source,label] of [['absGain','ABS','ABS'],['curbGain','左路肩','路肩'],['impactGain','右侧碰撞','碰撞'],['impactGain','缓冲墙碰撞','碰撞'],
      ['tractionGain','牵引力控制','牵引力与空转'],['tractionGain','倒车牵引力控制','牵引力与空转'],['tractionGain','起步空转','牵引力与空转'],['tractionGain','驱动轮空转','牵引力与空转'],
      ['slideGain','滑移','侧滑'],['slideGain','前轮侧滑','侧滑'],['slideGain','后轮侧滑','侧滑']]){
      const gain=page.locator('#adjust'+field)
      assert.equal(await gain.inputValue(),'1')
      const full=await previewEffect(source)
      await gain.fill('0.5')
      const half=await previewEffect(source)
      assert.equal(full.duration,half.duration)
      for(const channel of ['strongMagnitude','weakMagnitude','leftTrigger','rightTrigger'])if(full[channel])assert(Math.abs(full[channel]-2*half[channel])<1e-8)
      await gain.fill('0')
      const beforeMute=await page.evaluate(()=>window.triggerCommands.length)
      await previewEffect(source)
      assert.equal(await page.evaluate(()=>window.triggerCommands.length),beforeMute)
      assert((await text('#padNote')).includes(label+' 振动比例为 0%')||(await text('#padNote')).includes(label+'振动比例为 0%'))
      await gain.fill('1')
    }
    const leftCue=await previewEffect('向左跑偏'),rightCue=await previewEffect('向右跑偏')
    const leftHit=await previewEffect('左侧碰撞'),rightHit=await previewEffect('右侧碰撞')
    assert(leftHit.strongMagnitude>leftHit.weakMagnitude)
    assert.equal(leftHit.strongMagnitude,rightHit.weakMagnitude)
    assert.equal(leftHit.weakMagnitude,rightHit.strongMagnitude)
    const paddedHit=await previewEffect('缓冲墙碰撞')
    assert(paddedHit.strongMagnitude<leftHit.strongMagnitude&&paddedHit.weakMagnitude<rightHit.weakMagnitude)
    const rimStrike=await previewEffect('轮圈冲击')
    assert.equal(rimStrike.duration,34);assert(rimStrike.strongMagnitude>rimStrike.weakMagnitude)
    const roadBefore=[]
    for(const [name,short,long] of directional){
      const left=await previewEffect('左'+name),right=await previewEffect('右'+name)
      roadBefore.push([name,left,right])
      assert.equal(left.duration,(short+long)/2);assert.equal(right.duration,left.duration)
      assert(left.strongMagnitude>left.weakMagnitude,name)
      assert(Math.abs(left.strongMagnitude-right.weakMagnitude)<1e-8,name)
      assert(Math.abs(left.weakMagnitude-right.strongMagnitude)<1e-8,name)
    }
    assert.equal((await previewEffect('坡底增载')).duration,86)
    assert.equal((await previewEffect('坡顶卸载')).duration,42)
    const reverseCue=await previewEffect('倒车牵引力控制')
    const spinCue=await previewEffect('驱动轮空转')
    assert(spinCue.rightTrigger>0);assert.equal(spinCue.leftTrigger,0)
    for(const source of ['水膜','制动盘水膜','制动盘低温','制动热衰减']){
      const cue=await previewEffect(source)
      assert(cue.leftTrigger>0);assert.equal(cue.rightTrigger,0)
    }
    assert(reverseCue.leftTrigger>0);assert.equal(reverseCue.rightTrigger,0)
    assert(leftCue.strongMagnitude>leftCue.weakMagnitude)
    assert.equal(leftCue.strongMagnitude,rightCue.weakMagnitude)
    const tyreCue=await previewEffect('轮胎失压')
    assert.equal(tyreCue.duration,58)
    await page.check('#adjustreversePull')
    assert.deepEqual(await previewEffect('向右跑偏'),leftCue)
    assert.deepEqual(await previewEffect('向左跑偏'),rightCue)
    assert.deepEqual(await previewEffect('轮胎失压'),tyreCue)
    await page.check('#adjustreverseRoad')
    assert.deepEqual(await previewEffect('向左跑偏'),rightCue)
    assert.deepEqual(await previewEffect('轮胎失压'),tyreCue)
    assert.deepEqual(await previewEffect('左侧碰撞'),rightHit)
    assert.deepEqual(await previewEffect('右侧碰撞'),leftHit)
    for(const [name,left,right] of roadBefore){
      assert.deepEqual(await previewEffect('左'+name),right)
      assert.deepEqual(await previewEffect('右'+name),left)
    }
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>!document.querySelector('#captureSensors').disabled)
    const switched=(await saveReport()).vibration
    assert.equal(switched.reverseRoad,true)
    assert.equal(switched.lastCommand.reverseRoad,true)
    assert.equal(switched.lastCommand.preview,true)
    assert.equal(switched.lastCommand.source,'右后视镜擦碰')
    await page.uncheck('#adjustreverseRoad')
    const restored=(await saveReport()).vibration
    assert.equal(restored.reverseRoad,false)
    assert.equal(restored.lastCommand.reverseRoad,true)
    await page.click('#sensorPanel summary')
    const gripStrong=page.locator('#adjuststrongGain'),gripWeak=page.locator('#adjustweakGain')
    assert.equal(await gripStrong.inputValue(),'1');assert.equal(await gripWeak.inputValue(),'1')
    const absCue=await previewEffect('ABS')
    const gripBoost=page.locator('#adjustgripBoost')
    assert.equal(await gripBoost.inputValue(),'0')
    await gripBoost.fill('0.2')
    for(const [name,before] of [['ABS',absCue],['前轴抓地余量低',frontLimit],['向左跑偏',rightCue]]){
      const raised=await previewEffect(name)
      const peak=Math.max(before.strongMagnitude,before.weakMagnitude)
      assert(Math.abs(Math.max(raised.strongMagnitude,raised.weakMagnitude)-(peak+0.2*(0.75-peak)))<1e-8)
      assert(Math.abs(before.strongMagnitude*raised.weakMagnitude-before.weakMagnitude*raised.strongMagnitude)<1e-8)
      assert.equal(raised.leftTrigger,before.leftTrigger)
      assert.equal(raised.rightTrigger,before.rightTrigger)
      assert.equal(raised.duration,before.duration)
    }
    await gripStrong.fill('0.5');await gripWeak.fill('0.25')
    await page.click('#gripProbe summary')
    assert.equal(await page.inputValue('#probeLevel'),'5')
    assert.equal(await page.inputValue('#probeDuration'),'60')
    assert(await page.locator('#applyProbe').isDisabled())
    const probeBefore=await page.evaluate(()=>window.triggerCommands.length)
    await page.selectOption('#probeChannel','weak')
    await page.selectOption('#probeDuration','32')
    await page.fill('#probeLevel','12')
    assert.equal(await page.evaluate(()=>window.triggerCommands.length),probeBefore)
    await page.click('#probeOnce')
    await page.waitForFunction(()=>!document.querySelector('#applyProbe').disabled)
    let probeCommand=await page.evaluate(()=>window.triggerCommands.at(-1))
    assert.equal(probeCommand.type,'dual-rumble');assert.equal(probeCommand.duration,32)
    assert.equal(probeCommand.strongMagnitude,0);assert.equal(probeCommand.weakMagnitude,0.12*0.75*0.25)
    assert.equal(await gripBoost.inputValue(),'0.2')
    await page.selectOption('#probeChannel','strong')
    assert(await page.locator('#applyProbe').isDisabled())
    await page.click('#probeOnce')
    await page.click('#applyProbe')
    probeCommand=await page.evaluate(()=>window.triggerCommands.at(-1))
    assert.equal(probeCommand.weakMagnitude,0);assert.equal(probeCommand.strongMagnitude,0.12*0.75*0.5)
    assert.equal(await gripBoost.inputValue(),'0.12')
    assert.match(await text('#probeNote'),/已采用 12%/)
    assert.equal(await page.evaluate(()=>window.triggerCommands.length),probeBefore+2)
    await page.click('#gripProbe summary')
    const orientationStart=await page.evaluate(()=>window.triggerCommands.length)
    for(const [motor,strong,weak] of [['strong',0.5,0],['weak',0,0.25]]){
      await page.click('#test'+motor)
      const command=await page.evaluate(()=>window.triggerCommands.at(-1))
      assert.equal(command.type,'dual-rumble');assert.equal(command.duration,160)
      assert.equal(command.strongMagnitude,0.4*0.75*strong)
      assert.equal(command.weakMagnitude,0.4*0.75*weak)
      await page.click('#gripAtRight')
      assert(await page.locator('#applyGripLocation').isDisabled())
    }
    assert.match(await text('#gripLocationNote'),/两次位置相同/)
    assert.equal(await page.isChecked('#adjustreverseRoad'),false)
    await page.click('#testweak');await page.click('#gripAtLeft')
    assert(await page.locator('#applyGripLocation').isEnabled())
    assert.equal(await page.isChecked('#adjustreverseRoad'),false)
    await page.click('#applyGripLocation')
    assert.equal(await page.isChecked('#adjustreverseRoad'),true)
    assert.equal(await page.isChecked('#adjustreversePull'),true)
    assert.equal(await page.evaluate(()=>window.triggerCommands.length),orientationStart+3)
    assert.match(await text('#gripLocationNote'),/已交换左右/)
    await page.uncheck('#adjustreverseRoad')
    assert(await page.locator('#gripOrientation').isHidden())
    await gripBoost.fill('0')
    await page.evaluate(()=>{
      window.savedMotor=window.secondPad.vibrationActuator
      window.pulseFallback=0
      window.secondPad.vibrationActuator={playEffect:async()=>false,pulse:async()=>{window.pulseFallback++;return true}}
    })
    await page.click('#teststrong')
    await expectMotorResult('#teststrong',motorRejected)
    assert(await page.locator('#gripOrientation').isHidden())
    await page.click('#gripProbe summary')
    await page.click('#probeOnce')
    await page.waitForFunction(()=>document.querySelector('#probeNote').textContent.includes('未接受'))
    assert(await page.locator('#applyProbe').isDisabled())
    await page.click('#gripProbe summary')
    assert.equal(await page.evaluate(()=>window.pulseFallback),0)
    await page.evaluate(()=>{window.secondPad.vibrationActuator=window.savedMotor})
    console.log('Grip channels isolated, independent gains and no single-motor substitution passed')
    for(const [name,cue] of [['ABS',absCue],['向左跑偏',rightCue],['向右跑偏',leftCue]]){
      assert.deepEqual(await previewEffect(name),{...cue,strongMagnitude:cue.strongMagnitude/2,weakMagnitude:cue.weakMagnitude/4})
    }
    await gripStrong.fill('1');await gripWeak.fill('1')
    const torqueCue=await previewEffect('转向回正')
    assert.equal(torqueCue.duration,32)
    const steeringGain=page.locator('#adjuststeeringGain')
    await steeringGain.fill('0.5')
    assert.equal((await previewEffect('转向回正')).strongMagnitude,torqueCue.strongMagnitude/2)
    await steeringGain.fill('0')
    await page.click('#pulsePreview');assert.match(await text('#padNote'),/回正振动比例为 0%/)
    assert.deepEqual(await previewEffect('轮胎失压'),tyreCue)
    await page.selectOption('#pulseType','ABS')
    await page.click('#pulsePreview')
    assert.equal(await page.evaluate(()=>window.triggerCommands.at(-1).leftTrigger),0.56*0.75*0.5)
    await page.selectOption('#adjustbrakeMotor','right');await page.click('#pulsePreview')
    assert.equal(await page.evaluate(()=>window.triggerCommands.at(-1).rightTrigger),0.56*0.75*0.25)
    assert.equal(await page.evaluate(()=>window.triggerCommands.at(-1).leftTrigger),0)
    await page.click('#combinedPedals summary');await page.click('#combinedStep')
    await page.selectOption('#pedalSource','0');await input({})
    assert.match(await text('#combinedNote'),/踏板设备已切换/)
    assert.equal(await text('#combinedStep'),'开始共轴校准')
    assert(await page.locator('#combinedAxis').isEnabled())
    assert.match(await text('#triggerMapping'),/分体踏板/)
    assert(await page.locator('#pedalScope').isVisible())
    assert.match(await text('#pedalScope'),/只影响主设备/)
    assert(await page.locator('#adjustbrakeMotor').isDisabled())
    assert.match(await text('#pulseRequest'),/预计握把双马达/)
    assert.equal((await requestLevels()).length,2)
    await page.click('#pulsePreview')
    assert.equal(await page.evaluate(()=>window.triggerCommands.at(-1).type),'dual-rumble')
    await page.selectOption('#pedalSource','-1');await input({})
    assert(await page.locator('#adjustbrakeMotor').isEnabled())
    assert(await page.locator('#pedalScope').isHidden())
    assert.equal(await page.inputValue('#adjustbrakeMotor'),'right')
    console.log('Per-trigger gains, isolated tests, rejected tests and split pedal suppression passed')
    await page.evaluate(()=>Object.assign(window.secondPad.buttons[9],{value:0,pressed:false}))
    await input({})
    assert.equal(await read('输入设备'),'1')
    await choose('手刹','b11')
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('A0 0.400…0.400'))
    await page.evaluate(()=>{window.secondPad.connected=false});await input({})
    assert.equal(await read('输入设备'),'-2');assert.equal(await text('#outsteer'),'—')
    assert.equal(await page.inputValue('#pulseType'),'ABS')
    assert(await page.locator('#pulsePreview').isDisabled())
    assert.match(await text('#live'),/等待所选手柄重连/)
    assert.match(await text('#sensorSnapshot'),/断开前.*接口 2/)
    assert.match(await text('#sensorSnapshot'),/A0 0.400…0.400/)
    await page.evaluate(()=>{window.secondPad.index=3;window.secondPad.axes[0]=-0.2;window.secondPad.connected=true});await input({})
    assert.equal(await read('输入设备'),'3');assert.equal(await read('手刹'),'b11')
    assert.equal(await page.inputValue('#pulseType'),'ABS')
    assert(await page.locator('#pulsePreview').isEnabled())
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('A0 -0.200…-0.200'))
    assert.match(await text('#sensorSnapshot'),/A0 0.400…0.400/)
    assert.match(await text('#sensorSnapshot'),/最近完成的振动请求为ABS/)
    assert.doesNotMatch(await text('#diagnostics'),/最近完成的振动请求/)
    const reconnectedMotor=(await saveReport()).vibration
    assert.equal(reconnectedMotor.lastCommand,undefined)
    assert.equal(reconnectedMotor.driveSignals,undefined)
    assert.equal(reconnectedMotor.lastTiming,undefined)
    assert.equal(reconnectedMotor.timingSummary,undefined)
    assert.deepEqual(reconnectedMotor.responses,{})
    assert.equal((await saveReport(true)).vibration.lastCommand.source,'ABS')
    assert.equal((await saveReport(true)).vibration.lastCommand.vehicle,undefined)
    await page.evaluate(async()=>{
      const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      document.querySelector('#resetDiagnostics').click();await nextFrame()
      window.secondPad.axes[0]=0.76;window.secondPad.buttons[10].value=1
      await nextFrame()
      window.secondPad.axes[0]=0;window.secondPad.buttons[10].value=0;window.secondPad.connected=false
      await nextFrame();await nextFrame()
    })
    assert.match(await text('#sensorSnapshot'),/断开前.*接口 4/)
    assert.match(await text('#sensorSnapshot'),/A0 -0.200…0.760 · 当前 0.760/)
    assert.match(await text('#sensorSnapshot'),/B10 按下 1 次/)
    const unplugged=await saveReport(true)
    assert.equal(unplugged.captureReason,'断开前')
    assert(!JSON.stringify(unplugged).includes('Standard Pad 1'))
    assert.equal(unplugged.axes[0].current,0.76)
    assert.equal(unplugged.trace.raw.steer.at(-1),0.76)
    assert.equal(unplugged.buttons[10].presses,1)
    assert.equal(unplugged.bindings.hand,'b11')
    await page.evaluate(()=>{window.secondPad.connected=true});await input({})
    await page.click('#clearSnapshot');assert(await page.locator('#sensorSnapshot').isHidden())
    assert(await page.locator('#exportSnapshot').isHidden())
    await page.click('#sensorPanel summary')
    await page.focus('#deviceList')
    await choose('输入设备','0');await input({})
    assert.equal(await page.evaluate(()=>document.activeElement.id),'deviceList')
    assert.equal(await read('手刹'),'b0')
    await page.selectOption('#pedalSource','3');await input({})
    assert(await page.locator('#deviceList option[value="-1"]').isDisabled())
    await page.evaluate(()=>{window.secondPad.buttons[7].value=0.62;window.secondPad.buttons[6].value=0.27})
    await input({});assert.match(await text('#pedalReading'),/接口 4.*62%.*27%/)
    assert.match(await text('#pedalCurves summary'),/驾驶未使用/)
    assert.match(await text('#splitPedalCurves summary'),/驾驶使用接口 4/)
    await page.click('#splitPedalCurves summary');await input({})
    assert.equal(await text('#splitPedalCurves .padCurvePlots>div:first-child output'),'62.0% → 62.0%')
    assert.equal(await text('#splitPedalCurves .padCurvePlots>div:last-child output'),'27.0% → 27.0%')
    await page.click('#splitPedalCurves summary')
    if(!(await page.locator('#sensorPanel').evaluate(panel=>panel.open)))await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>document.querySelector('#meterthrottle').textContent==='62%')
    assert.equal(await text('#meterbrake'),'27%')
    assert.match(await text('#meterSource'),/接口 4/)
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('分体油门 B7　原始 0.620'))
    await page.evaluate(()=>{
      const update=()=>{
        window.secondPad.timestamp=performance.now()-8
        window.pedalFrame=requestAnimationFrame(update)
      }
      update()
    })
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('分体踏板时间戳更新 '))
    const pairedReport=await saveReport()
    assert.equal(pairedReport.pedals.timestamp.status,'ready')
    assert(pairedReport.pedals.timestamp.medianAgeMs>=8)
    assert.equal(pairedReport.timing.timestamp.observedHz,null)
    assert.equal(pairedReport.pedals.inputs.throttle.output,0.62)
    assert.equal(pairedReport.pedalHandoff.split,true)
    assert(pairedReport.pedalHandoff.simultaneous>0)
    assert(Math.abs(pairedReport.pedalHandoff.peak-0.27)<1e-6)
    assert.match(await text('#diagnostics'),/分体踏板.*两侧同时有输入/)
    assert.equal(pairedReport.pedals.inputs.brake.output,0.27)
    await page.waitForFunction(()=>document.querySelector('#tracethrottle').getAttribute('d')?.endsWith('400.0 14.2'))
    await page.evaluate(()=>{cancelAnimationFrame(window.pedalFrame);window.secondPad.connected=false});await input({})
    assert.equal(await page.inputValue('#pedalSource'),'-2');assert.match(await text('#pedalReading'),/归零/)
    assert.equal(await text('#meterthrottle'),'断开');assert.equal(await page.getAttribute('#tracethrottle','d'),'')
    assert.match(await text('#sensorSnapshot'),/分体踏板.*62%.*27%/)
    const pedalSnapshot=await saveReport(true)
    assert.equal(pedalSnapshot.captureReason,'踏板断开前')
    assert.equal(pedalSnapshot.pedals.timestamp.status,'ready')
    assert(pedalSnapshot.pedals.timestamp.medianAgeMs>=8)
    assert.equal(pedalSnapshot.timing.timestamp.observedHz,null)
    await page.click('#sensorPanel summary')
    await page.evaluate(()=>{window.secondPad.connected=true});await input({})
    assert.equal(await page.inputValue('#pedalSource'),'-2')
    await page.selectOption('#pedalSource','3');await input({})
    assert.match(await text('#pedalReading'),/需先松开/)
    await page.evaluate(()=>{window.secondPad.buttons[7].value=NaN;window.secondPad.buttons[6].value=0})
    await input({});assert.match(await text('#pedalReading'),/油门 b7 异常、刹车 b6 0%/)
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>document.querySelector('#meterthrottle').textContent==='异常')
    assert.equal(await text('#meterbrake'),'0%')
    await page.evaluate(()=>{window.secondPad.connected=false});await input({})
    assert.match(await text('#sensorSnapshot'),/分体踏板.*油门 信号异常，输出已归零.*刹车 0%/)
    const invalidSnapshot=await saveReport(true)
    assert.equal(invalidSnapshot.pedals.inputs.throttle.status,'invalid')
    assert.equal(invalidSnapshot.pedals.inputs.throttle.output,null)
    assert.equal(invalidSnapshot.pedals.inputs.brake.output,0)
    await page.evaluate(()=>{window.secondPad.buttons.length=7;window.secondPad.connected=true});await input({})
    assert.equal(await page.inputValue('#pedalSource'),'-2')
    await page.selectOption('#pedalSource','3');await input({})
    assert.match(await text('#pedalReading'),/油门 b7 缺失、刹车 b6 0%/)
    await page.waitForFunction(()=>document.querySelector('#meterthrottle').textContent==='缺失')
    assert.equal(await text('#meterbrake'),'0%')
    await page.evaluate(()=>{window.secondPad.connected=false});await input({})
    assert.match(await text('#sensorSnapshot'),/分体踏板.*油门 当前布局缺少该输入.*刹车 0%/)
    const missingSnapshot=await saveReport(true)
    assert.equal(missingSnapshot.pedals.inputs.throttle.status,'unavailable')
    assert.equal(missingSnapshot.pedals.inputs.throttle.output,null)
    assert.equal(missingSnapshot.pedals.output.throttle,undefined)
    assert.equal(missingSnapshot.pedals.inputs.brake.output,0)
    await page.click('#sensorPanel summary')
    await page.evaluate(()=>{window.secondPad.connected=true});await input({})
    await page.selectOption('#pedalSource','-1');await input({})
    assert(!await page.locator('#deviceList option[value="-1"]').isDisabled())
    await page.evaluate(()=>{window.secondPad=null});await input({})
    assert(await page.locator('#pedalPairing').isHidden())
    console.log('Split pedal pairing, live readings, device pinning and recovery controls passed')
    await choose('输入设备','-1');await input({})
    await page.evaluate(()=>{
      localStorage.setItem('apex5.pad.Warmup',JSON.stringify({steer:'i1',hand:'b4'}))
      window.savedButtons=window.testPad.buttons
      window.testPad.buttons=[]
      window.testPad.axes=[]
      window.testPad.id='Warmup'
    })
    await input({});assert(await page.locator('#exportPad').isDisabled())
    assert.match(await text('#live'),/等待驱动提供/)
    await page.evaluate(()=>{window.testPad.buttons=window.savedButtons;window.testPad.axes=[0,0,0,0]})
    await input({});assert.equal(await read('转向'),'i1');assert.equal(await read('手刹'),'b4')
    await page.evaluate(()=>localStorage.setItem('apex5.pad.Invalid',JSON.stringify({steer:42,center:0.5,dead:1,expo:'bad',steerLow:0.2,steerHigh:-0.8,throttle:'b7',throttleRange:{rest:1,full:1}})))
    await input({id:'Invalid',axes:[NaN,0,0,0],buttons:{7:0.4}})
    assert.equal(await text('#outsteer'),'异常');assert.equal(await text('#outthrottle'),'40%')
    assert(await page.locator('#zero').isDisabled());assert.match(await text('#live'),/异常/)
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('信号异常，输出已归零'))
    assert.equal(await text('#metersteer'),'异常')
    await input({axes:[1,0,0,0]});assert.equal(await text('#outsteer'),'100%')
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('信号已恢复'))
    assert(await page.locator('#applyDead').isDisabled())
    assert(await page.locator('#useDiagnosticCenter').isDisabled())
    await page.click('#sensorPanel summary')
    await page.waitForSelector('#zero:enabled')
    await input({axes:[0,0,0,0]});assert.equal(await text('#outsteer'),'0%')
    await page.evaluate(()=>{
      window.originalSave=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value){
        if(key==='apex5.pad.Invalid')throw new DOMException('Disabled','QuotaExceededError')
        return window.originalSave.call(this,key,value)
      }
    })
    await choose('手刹','b8')
    assert(await page.locator('#saveNote').isVisible())
    await page.click('#retryPadSave')
    assert.match(await text('#saveNote'),/重新保存失败/)
    await page.evaluate(()=>{Storage.prototype.setItem=window.originalSave})
    await input({id:'Standard Pad 1',...idle})
    assert(await page.locator('#retryPadSave').isHidden())
    assert(await page.locator('#pendingProfiles').isVisible())
    assert.match(await text('#pendingProfileList'),/Invalid/)
    const pendingDownload=page.waitForEvent('download')
    await page.click('#exportPendingProfile')
    const pendingBackup=JSON.parse(await readFile(await (await pendingDownload).path(),'utf8'))
    assert.equal(pendingBackup.deviceId,'Invalid')
    assert.equal(pendingBackup.profile.hand,'b8')
    assert.deepEqual(pendingBackup.layout,{axes:4,buttons:17,mapping:'standard'})
    await input({id:'Invalid'})
    assert(await page.locator('#pendingProfiles').isHidden())
    assert.equal(await read('手刹'),'b8')
    assert(await page.locator('#retryPadSave').isVisible())
    await page.click('#retryPadSave')
    assert.match(await text('#saveNote'),/已保存当前布局/)
    assert(await page.locator('#retryPadSave').isHidden())
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('apex5.pad.Invalid')).hand),'b8')
    await input({id:'Standard Pad 1',...idle})
    assert(await page.locator('#pendingProfiles').isHidden())
    console.log('Duplicate pads, port changes, corrupt profiles, blur reset and sensor recovery passed')
    await input({buttons:{7:0.12,6:0.92}})
    await page.waitForSelector('#calibrateThrottle:enabled')
    await page.evaluate(()=>{
      window.testPad.buttons[7].value=0.48
      document.querySelector('#calibrateThrottle').click()
      window.testPad.buttons[7].value=0.12
    })
    assert.match(await text('#rangeNote'),/还不稳定/)
    assert(await page.locator('#cancelPedal').isHidden())
    await page.click('#calibrateThrottle');await page.click('#cancelPedal')
    assert.match(await text('#rangeNote'),/校准已取消/)
    assert(await page.locator('#cancelPedal').isHidden())
    await page.click('#calibrateBrake');await input({buttons:{6:NaN}})
    assert.match(await text('#rangeNote'),/校准已中止/)
    await input({buttons:{6:0.92}})
    await page.click('#calibrateBrake');await input({buttons:{6:0.08}})
    const disconnectedClick=selector=>page.evaluate(selector=>{
      window.testPad.connected=false
      document.querySelector(selector).click()
      window.testPad.connected=true
    },selector)
    await disconnectedClick('#calibrateBrake')
    assert.match(await text('#rangeNote'),/校准已中止/)
    await input({buttons:{6:0.92}})
    await page.click('#calibrateThrottle');await page.click('#calibrateThrottle')
    assert.match(await text('#rangeNote'),/不足/)
    await input({buttons:{7:0.88}});await input({buttons:{7:0.39}})
    await page.click('#calibrateThrottle');assert.match(await text('#rangeNote'),/低于刚才/)
    assert(await page.locator('#cancelPedal').isVisible())
    await input({buttons:{7:0.88}})
    await page.waitForFunction(()=>document.querySelector('#rangeNote').textContent.includes('已采到油门'))
    await page.click('#calibrateThrottle')
    await input({});assert.match(await text('#inputRecovery'),/松开油门/)
    await page.click('#calibrateBrake');await input({buttons:{6:0.08}})
    await page.waitForFunction(()=>document.querySelector('#rangeNote').textContent.includes('已采到刹车'))
    await page.click('#calibrateBrake')
    await input({buttons:{7:0.31,6:0.71}})
    assert.match(await text('#inputRecovery'),/松开油门、刹车/)
    await input({buttons:{7:0.12,6:0.92}});assert(await page.locator('#inputRecovery').isHidden())
    await input({buttons:{7:0.31,6:0.71}})
    assert.equal(await text('#outthrottle'),'25%');assert.equal(await text('#outbrake'),'25%')
    assert(await page.locator('#inputRecovery').isHidden())
    await input({buttons:{6:NaN}});assert.equal(await text('#outbrake'),'异常')
    await input({buttons:{7:0,6:0}})
    assert.equal(await text('#outthrottle'),'0%');assert.equal(await text('#outbrake'),'100%')
    assert.match(await text('#inputRecovery'),/松开刹车/)
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('刹车已提前达到 100%'))
    await page.click('#sensorPanel summary')
    await input({buttons:{6:0.92}});assert(await page.locator('#inputRecovery').isHidden())
    await input({buttons:{6:0}})
    await input({id:'Standard Pad 2'});assert.equal(await text('#outbrake'),'0%')
    await input({id:'Standard Pad 1'});assert.equal(await text('#outbrake'),'100%')
    await page.click('#clearRanges');await input(idle)
    assert.equal(await text('#outbrake'),'0%')
    await input({buttons:{7:0.12}});await page.click('#calibrateThrottle')
    await input({buttons:{7:0.88}})
    await input({buttons:{7:0.5}})
    await page.waitForFunction(()=>document.querySelector('#rangeNote').textContent.includes('完全松开油门'))
    await input({buttons:{7:0.12}})
    await page.waitForFunction(()=>document.querySelector('#rangeNote').textContent.includes('稳定读数不足'))
    assert.equal(await text('#calibrateThrottle'),'确认油门满行程')
    await input({buttons:{7:0.84}})
    await page.waitForFunction(()=>document.querySelector('#rangeNote').textContent.includes('已采到油门'))
    await input({buttons:{7:0.12}})
    await page.waitForFunction(()=>document.querySelector('#calibrateThrottle').textContent.includes('保存'))
    assert.match(await text('#rangeNote'),/12\.0%.*84\.0%/)
    await page.click('#calibrateThrottle');await input({buttons:{7:0.48}})
    assert.equal(await text('#outthrottle'),'50%')
    await page.click('#clearRanges');await input(idle)
    console.log('Trigger calibration, reverse travel, clamping, device isolation and clear passed')
    await input({buttons:{4:0.92}});await page.check('#reverseLearn')
    await page.click('#learnbrake')
    await page.waitForFunction(()=>document.querySelector('#bindings').textContent.includes('只将刹车扳机按到底'))
    await input({buttons:{4:0.08}})
    await page.waitForFunction(()=>document.querySelector('#bindings').textContent.includes('已采到反向刹车 B4'))
    await input({buttons:{4:0.92}});await page.waitForSelector('#saveReversebrake:visible')
    assert.equal(await read('刹车'),'b6')
    await page.evaluate(()=>{
      window.testPad.buttons[4].value=0.37
      document.querySelector('#saveReversebrake').click()
      window.testPad.buttons[4].value=0.92
    })
    assert.equal(await read('刹车'),'b6')
    await page.click('#saveReversebrake');await learned('brake')
    assert.equal(await read('刹车'),'b4')
    await input({buttons:{4:0.92}});assert.equal(await text('#outbrake'),'0%')
    await input({buttons:{4:0.5}});assert.equal(await text('#outbrake'),'50%')
    await input({buttons:{4:0.08}});assert.equal(await text('#outbrake'),'100%')
    await input({buttons:{4:0.92}});await page.click('#learnbrake');await page.uncheck('#reverseLearn')
    await learned('brake');assert.equal(await read('刹车'),'b4')
    await choose('刹车','b6');await input({buttons:{4:0}})
    console.log('Reversed analog button discovery, preview, live recheck, cancellation and pedal output passed')
    await choose('转向','i2');await choose('油门','f1')
    const jumpAndClick=(value,selector)=>page.evaluate(({value,selector})=>{
      window.testPad.axes[2]=value
      document.querySelector(selector).click()
    },{value,selector})
    await input({axes:[0,0.5,0,0]});await page.waitForSelector('#zero:enabled');await jumpAndClick(0.4,'#zero')
    assert.match(await text('#steerNote'),/还不稳定/)
    await input({axes:[0,0.5,0.2,0]});await page.click('#zero');await input({})
    assert.equal(await text('#outsteer'),'0%');assert.equal(await text('#outthrottle'),'75%')
    await page.click('#startTravel');await input({axes:[0,0.5,0.8,0]})
    await page.waitForFunction(()=>document.querySelector('#travelNote').textContent.includes('左 0.800'))
    assert.match(await text('#travelNote'),/向右打满/)
    assert(await page.locator('#applyTravel').isDisabled())
    await page.click('#startTravel');assert(await page.locator('#applyTravel').isHidden())
    assert.match(await text('#steerNote'),/左 1\.000/)
    await input({axes:[0,0.5,0.2,0]});await stableBaseline();await page.click('#startTravel')
    assert.equal(await page.getAttribute('#startTravel','aria-pressed'),'true')
    await input({axes:[0,0.5,-0.6,0]})
    await page.waitForFunction(()=>document.querySelector('#travelNote').textContent.includes('右 -0.600'))
    assert.match(await text('#travelNote'),/向左打满/)
    await input({axes:[0,0.5,0.8,0]})
    await page.waitForFunction(()=>document.querySelector('#travelNote').textContent.includes('左 0.800'))
    assert(await page.locator('#applyTravel').isDisabled())
    await input({axes:[0,0.5,0.2,0]})
    await page.waitForFunction(()=>!document.querySelector('#applyTravel').disabled)
    await jumpAndClick(0.55,'#applyTravel')
    assert(await page.locator('#applyTravel').isDisabled())
    assert.match(await text('#steerNote'),/左 1\.000.*中 0\.200.*右 -1\.000/)
    await input({axes:[0,0.5,0.2,0]});await page.click('#applyTravel')
    assert.match(await text('#steerNote'),/左 0\.800.*中 0\.200.*右 -0\.600/)
    await page.click('#steerLeft');assert.match(await text('#steerNote'),/打满/)
    await jumpAndClick(1,'#steerLeft');assert.match(await text('#steerNote'),/还不稳定/)
    for(const [button,axis] of [['steerLeft',1],['steerRight',-1],['zero',0.35]]){
      await input({axes:[0,0.5,axis,0]})
      await page.waitForSelector(`#${button}:enabled`)
      await disconnectedClick(`#${button}`)
      await input({})
      assert.match(await text('#steerNote'),/左 0\.800.*中 0\.200.*右 -0\.600/)
    }
    await input({axes:[0,0.5,0.8,0]});await page.click('#steerLeft');await input({})
    assert.equal(await text('#outsteer'),'-100%')
    await jumpAndClick(-1,'#steerRight');assert.match(await text('#steerNote'),/还不稳定/)
    await input({axes:[0,0.5,-0.6,0]});await page.click('#steerRight');await input({})
    assert.equal(await text('#outsteer'),'100%')
    await input({axes:[0,0.5,0.32,0]});await page.click('#steerLeft')
    await input({axes:[0,0.5,0.36,0]});await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('左转读数超过已校准行程'))
    assert(await page.locator('#useDiagnosticCenter').isDisabled())
    await input({axes:[0,0.5,0.225,0]});await page.click('#resetDiagnostics')
    await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('距离端点不足'))
    assert(await page.locator('#useDiagnosticCenter').isDisabled())
    await page.click('#sensorPanel summary')
    await page.click('#startTravel');assert.match(await text('#travelNote'),/先回正/)
    await page.click('#zero');assert.match(await text('#steerNote'),/新中点距已记录端点不足 0\.1，原中点和行程已保留/)
    await input({axes:[0,0.5,0.32,0]});assert.equal(await text('#outsteer'),'-100%')
    await input({axes:[0,0.5,-0.6,0]});assert.equal(await text('#outsteer'),'100%')
    await input({axes:[0,0.5,0.2,0]});assert.equal(await text('#outsteer'),'0%')
    await stableBaseline();await page.click('#zero')
    await input({axes:[0,0.5,0.8,0]});await page.click('#steerLeft')
    await input({axes:[0,0.5,0.5,0]})
    const halfTravel=Math.round(100*((0.5-0.07)/(1-0.07))**1.35)
    assert.equal(await text('#outsteer'),`-${halfTravel}%`)
    await input({axes:[0,0.5,-0.2,0]});assert.equal(await text('#outsteer'),`${halfTravel}%`)
    await choose('转向','a2');await input({})
    assert.match(await text('#steerNote'),/左 -0\.600.*中 0\.200.*右 0\.800/)
    assert.equal(await text('#outsteer'),`-${halfTravel}%`)
    await choose('转向','i2');await input({})
    assert.match(await text('#steerNote'),/左 0\.800.*中 0\.200.*右 -0\.600/)
    assert.equal(await text('#outsteer'),`${halfTravel}%`)
    await input({axes:[0,0.5,-1,0]});assert.equal(await text('#outsteer'),'100%')
    await input({id:'Standard Pad 2'});assert.equal(await read('转向'),'a0');assert.equal(await read('油门'),'b7')
    await input({id:'Standard Pad 1'});assert.equal(await read('转向'),'i2');assert.equal(await read('油门'),'f1')
    await page.reload();await ready();await page.click('#control')
    assert.equal(await gain.inputValue(),'0.42')
    assert.equal(await debounce.inputValue(),'65')
    await input({axes:[0,0.5,0.2,0]})
    assert.equal(await read('转向'),'i2');assert.equal(await text('#outsteer'),'0%');assert.equal(await text('#outthrottle'),'75%')
    await input({axes:[1,0.5,0.8,0]});assert.equal(await text('#outsteer'),'-100%')
    await page.evaluate(()=>{
      const original=URL.createObjectURL
      URL.createObjectURL=()=>{throw new Error('File save unavailable')}
      try{document.querySelector('#exportPad').click()}finally{URL.createObjectURL=original}
    })
    assert.match(await text('#profileNote'),/浏览器无法保存配置/)
    const download=page.waitForEvent('download')
    await page.click('#exportPad')
    const backup=JSON.parse(await readFile(await (await download).path(),'utf8'))
    assert.equal(backup.deviceId,'Standard Pad 1');assert.equal(backup.profile.steer,'i2')
    assert.deepEqual(backup.layout,{axes:4,buttons:17,mapping:'standard'})
    assert.equal(backup.profile.center,0.2);assert.equal(backup.profile.strength,0.42)
    const upload=data=>page.setInputFiles('#importProfile',{name:'profile.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await page.click('#defaultPad');assert.equal(await read('转向'),'a0')
    await page.click('#undoProfile');assert.equal(await read('转向'),'i2')
    await page.click('#defaultPad')
    await upload({...backup,deviceId:'Standard Pad 2'})
    await page.waitForFunction(()=>document.querySelector('#profileNote').textContent.includes('型号'))
    assert(await page.locator('#profilePreview').isHidden());assert.equal(await read('转向'),'a0')
    await upload(backup);await page.click('#cancelProfile');assert.equal(await read('转向'),'a0')
    await upload({...backup,layout:{...backup.layout,axes:6}});await page.waitForSelector('#applyProfile')
    assert.match(await text('#profileDiff'),/原布局为 6 轴/)
    assert.match(await text('#profileDiff'),/转向（反向） 左 0\.800 \/ 中 0\.200 \/ 右 -0\.600/)
    assert(await page.locator('#applyProfile').isDisabled())
    await input({axes:[1,0.5,0.8,0,0,0]})
    assert(await page.locator('#profilePreview').isHidden())
    assert.match(await text('#mappingWarnings'),/输入布局已从 4 轴.*改为 6 轴/)
    assert.equal(await page.locator('#mapsteer option[value="a5"]').count(),1)
    await choose('转向','i5');await choose('手刹','b11')
    await input({axes:[1,0.5,0.8,0]})
    assert.equal(await page.locator('#mapsteer option[value="a5"]').count(),0)
    assert.equal(await read('转向'),'a0');assert.equal(await read('手刹'),'b0')
    await page.reload();await ready();await page.click('#control')
    await input({axes:[1,0.5,0.8,0,0,0]})
    assert.equal(await read('转向'),'i5');assert.equal(await read('手刹'),'b11')
    await input({axes:[1,0.5,0.8,0]})
    assert.equal(await read('转向'),'a0');assert.equal(await read('手刹'),'b0')
    await input({id:'Standard Pad 2'});await input({id:'Standard Pad 1'})
    await upload({...backup,slot:backup.slot+1});await page.waitForSelector('#applyProfile')
    assert(await page.locator('#applyProfile').isDisabled())
    await page.locator('#confirmTarget').check()
    assert(await page.locator('#applyProfile').isEnabled())
    await page.click('#cancelProfile')
    await upload(backup);await page.waitForSelector('#applyProfile')
    await choose('手刹','b12');assert(await page.locator('#profilePreview').isHidden())
    await upload(backup);await page.click('#applyProfile');await input({})
    assert.equal(await read('转向'),'i2');assert.equal(await text('#outsteer'),'-100%')
    assert.equal(await gain.inputValue(),'0.42')
    console.log('Profile export, wrong-device refusal, preview, reset, cancellation, undo and restored calibration passed')
    await page.uncheck('#adjustwheelSteer')
    assert(await page.locator('#adjustfastStick').isEnabled())
    await page.waitForSelector('#stickReference')
    assert.match(await text('#stickReference'),/90%.*平滑.*毫秒、快速.*毫秒/)
    await page.check('#adjustfastStick')
    await page.check('#adjustwheelSteer');await page.selectOption('#adjustwheelTravel','900')
    await page.click('#steerCurve summary')
    await page.waitForSelector('#steerCurve tbody tr:nth-child(2)')
    assert.match(await text('#steerCurve tbody tr:nth-child(2)'),/目标角.*°/)
    await page.click('#steerCurve summary')
    assert(await page.locator('#adjustfastStick').isDisabled())
    assert(await page.locator('#stickReference').isHidden())
    assert(await page.locator('#adjustfastWheel').isEnabled())
    await page.check('#adjustfastWheel')
    await page.selectOption('#adjustwheelTravel','custom')
    await page.locator('#customTravel').fill('2161');await page.click('#saveTravel')
    assert.match(await text('#customTravelNote'),/未更改/)
    await page.locator('#customTravel').fill('615');await page.click('#saveTravel')
    assert.match(await text('#customTravelNote'),/615°.*307.5°/)
    await page.selectOption('#adjustwheelTravel','900')
    assert(await page.locator('#customTravel').isHidden())
    await page.click('#steerLinearity summary')
    assert.match(await text('#steerPointTarget option:checked'),/向左 50%.*225°/)
    const recordKnot=async (index,raw)=>{
      await page.selectOption('#steerPointTarget',String(index))
      await input({axes:[0,0.5,raw,0]})
      await page.click('#recordSteerPoint')
      await input({})
    }
    await recordKnot(-2,0.44)
    assert.match(await text('#steerPointSummary'),/左 50% 读数 0.440/)
    assert.match(await text('#steerPointLive'),/修正行程 -50.0%/)
    assert.match(await text('#steerPointLive'),/与所选刻度相差小于 0.05°/)
    await input({axes:[0,0.5,0.41,0]})
    assert.match(await text('#steerPointLive'),/相对所选刻度偏右/)
    await recordKnot(2,0.44)
    assert.match(await text('#steerPointNote'),/方向和选择不符/)
    await recordKnot(2,-0.32)
    assert.match(await text('#steerPointSummary'),/右 50% 读数 -0.320/)
    await recordKnot(3,-0.31)
    assert.match(await text('#steerPointNote'),/顺序颠倒/)
    assert(await page.locator('#removeSteerPoint').isDisabled())
    await page.click('#steerReturn summary')
    await page.selectOption('#returnTarget','-0.5')
    await damping.fill('0.006')
    const approachPoint=async (start,mark)=>{
      const direction=start>mark?'从左侧靠近':'从右侧靠近'
      for(let attempt=0;attempt<3;attempt++){
        await input({axes:[0,0.5,start,0]})
        await page.waitForFunction(direction=>document.querySelector('#returnLive').textContent.includes(direction),direction,{timeout:4000})
        await input({axes:[0,0.5,mark,0]})
        // A sampling gap cancels an approach. Moving away and coming back is
        // required in that case. Simply waiting at the target cannot re-arm it.
        await page.waitForFunction(()=>!document.querySelector('#recordReturn').disabled||document.querySelector('#returnLive').textContent.includes('先向刻度'),null,{timeout:5000})
        if(await page.isEnabled('#recordReturn'))break
        console.log('Steering return approach interrupted',await text('#returnLive'))
      }
      assert((await text('#returnLive')).includes(direction))
      await page.click('#recordReturn',{timeout:5000})
      assert(await page.locator('#recordReturn').isDisabled())
    }
    await approachPoint(0.8,0.44)
    assert.match(await text('#returnResult'),/已记录从左侧.*右侧/)
    await approachPoint(-0.32,0.43)
    assert.match(await text('#returnResult'),/往返差.*折算为.*°.*未重叠/)
    await page.click('#sensorPanel summary')
    await page.waitForFunction(()=>!document.querySelector('#captureSensors').disabled)
    const preciseReport=await saveReport()
    assert.equal(preciseReport.fastWheel,true)
    assert.equal(preciseReport.fastStick,false)
    assert.equal(preciseReport.steeringReturn.target,-0.5)
    assert.equal(preciseReport.steeringDamping.band,0.006)
    assert.equal(preciseReport.trace.dampedSteer.length,preciseReport.trace.offsetMs.length)
    assert.match(await text('#diagnostics'),/中段抑抖范围 0.6%/)
    await damping.fill('0')
    assert.equal(preciseReport.steeringReturn.overlap,false)
    assert(preciseReport.steeringReturn.degrees>0)
    assert.equal(preciseReport.steeringResponse.mode,'fast')
    assert.equal(preciseReport.steeringResponse.rmsDegrees,preciseReport.steeringComparison.fastRmsDegrees)
    assert.match(await text('#wheelTraceLegend'),/平滑 .*°、快速 .*°/)
    assert.equal(preciseReport.trace.targetDegrees.length,preciseReport.trace.rackDegrees.length)
    assert.deepEqual(preciseReport.inputs.steer.steerPoints.map(value=>value===null?null:+value.toFixed(3)),[null,-0.32,null,null,0.44,null])
    await page.click('#sensorPanel summary')
    await choose('转向','a2');await input({})
    assert.equal(await text('#returnResult'),'')
    await page.click('#steerReturn summary')
    assert.match(await text('#steerPointSummary'),/左 50% 读数 -0.320.*右 50% 读数 0.440/)
    await choose('转向','i2');await input({})
    await page.selectOption('#steerPointTarget','-2')
    await page.click('#removeSteerPoint')
    assert.doesNotMatch(await text('#steerPointSummary'),/左 50%/)
    assert.match(await text('#steerPointSummary'),/右 50%/)
    await page.click('#clearSteerPoints')
    assert.match(await text('#steerPointSummary'),/未使用中间点/)
    await page.click('#steerLinearity summary')
    await input({axes:[0,0.5,0.8,0]})
    assert.match(await text('#wheelTravelNote'),/当前目标 -\d+°/)
    await input({axes:[0,0.5,NaN,0]})
    assert.match(await text('#wheelTravelNote'),/转向信号异常/)
    assert.equal(await text('#outsteer'),'异常')
    await input({axes:[0,0.5,0.8,0]})
    await page.click('#clearSteer');await input({})
    assert.notEqual(await text('#outsteer'),'-100%')
    await choose('转向','-');await input({});assert.equal(await text('#outsteer'),'—')
    assert.match(await text('#wheelTravelNote'),/请先分配转向轴/)
    await page.uncheck('#adjustwheelSteer');await input({})
    assert(await page.locator('#adjustfastWheel').isDisabled())
    assert(await page.locator('#wheelTravelNote').isHidden())
    assert(await page.locator('#zero').isDisabled())
    console.log('Asymmetric reversed axis, calibrated midpoint, range persistence and unbound steering passed')
    await input({axes:[-0.3,-1,0.08,1]})
    await input({axes:[0.02,-1,0.08,1],buttons:{11:1}})
    await stableBaseline();await jumpAndClick(0.55,'#learnsteer')
    await page.waitForFunction(()=>document.querySelector('#bindings').textContent.includes('A2 尚未回正'))
    assert.match(await text('#bindings'),/A2 尚未回正.*请先回正至 0\.080/)
    await input({axes:[0.02,-1,0.08,1]})
    await page.waitForFunction(()=>!document.querySelector('#bindings').textContent.includes('A2 尚未回正'))
    assert.equal(await read('转向'),'-')
    await input({axes:[NaN,-1,0.08,1]})
    assert.match(await text('#bindings'),/A0 信号异常/)
    await input({axes:[0.95,-1,0.08,1]})
    assert.match(await text('#bindings'),/A0 尚未回正.*请先回正至 0\.020/)
    await input({axes:[0.02,-1,0.08,1]})
    await page.waitForFunction(()=>!document.querySelector('#bindings').textContent.includes('A0 尚未回正'))
    assert.equal(await read('转向'),'-')
    await input({axes:[-0.07,-0.96,0.16,0.98]})
    assert.equal(await read('转向'),'-')
    await input({axes:[0.88,-1,-0.8,1]})
    assert.equal(await read('转向'),'-')
    assert.match(await text('#bindings'),/同时变化，请仅操作目标轴/)
    await input({axes:[0,-1,-0.8,1]});await learned('steer')
    assert.equal(await read('转向'),'i2')
    await stableBaseline()
    await page.click('#learnbrake');await input({axes:[0,-1,-0.8,-0.8]});await learned('brake')
    assert.equal(await read('刹车'),'r3')
    await stableBaseline()
    await page.click('#learnthrottle');await input({axes:[0,0.75,-0.8,-0.8],buttons:{7:1}});await learned('throttle')
    assert.equal(await read('油门'),'f1')
    await input({buttons:{7:0}})
    await page.click('#learnhand');await input({buttons:{10:1,12:1}})
    assert.match(await text('#bindings'),/B10、B12 同时按下/)
    await input({buttons:{12:0}});await learned('hand')
    assert.equal(await read('手刹'),'b10')
    await page.click('#learncam');await page.click('#learncam')
    await input({buttons:{10:0,11:0,12:1}});assert.equal(await read('切换视角'),'b3')
    await input({buttons:{12:0}})
    await page.click('#learncam');await choose('切换视角','b8');await input({buttons:{12:1}})
    assert.equal(await read('切换视角'),'b8')
    await input({buttons:{12:0}})
    await page.click('#learnthrottle')
    await input({buttons:{7:0.36,6:0.3}})
    await page.waitForFunction(()=>document.querySelector('#bindings').textContent.includes('B6、B7 同时变化'))
    assert.equal(await read('油门'),'f1')
    await input({buttons:{6:1}})
    await page.waitForFunction(()=>document.querySelector('#bindings').textContent.includes('仅保留目标按键或扳机'))
    assert.equal(await read('油门'),'f1')
    await input({buttons:{6:0}})
    await page.waitForFunction(()=>document.querySelector('#bindings').textContent.includes('请完全松开扳机以确认'))
    await input({buttons:{7:0.17}});assert.equal(await read('油门'),'f1')
    await input({buttons:{7:0}});await learned('throttle')
    assert.equal(await read('油门'),'b7')
    await choose('油门','f1')
    console.log('Axis and button learning, drift, held button, cancellation and manual override passed')
    assert.equal(await read('按住 DRS'),'-')
    await page.click('#learndrs');await input({buttons:{12:1}});await learned('drs')
    assert.equal(await read('按住 DRS'),'b12');assert.equal(await text('#outdrs'),'100%')
    await input({buttons:{12:0}});assert.equal(await text('#outdrs'),'0%')
    await choose('按住 DRS','-')
    await page.click('#learnhand');await input({buttons:{15:1}});await learned('hand')
    assert.equal(await read('手刹'),'b15')
    assert.match(await text('#inputRecovery'),/手刹/)
    assert.match(await text('#mappingWarnings'),/停用「下一辆车」/)
    await page.click('#close');await input({buttons:{15:0}});await tap(15)
    assert.equal(await text('#model'),model)
    await page.click('#control')
    await page.click('#defaultPad');await input(idle)
    assert.equal(await debounce.inputValue(),'0')
    assert(await page.locator('#mappingWarnings').isHidden())
    assert.equal(await gain.inputValue(),'0.75')
    assert.equal(await read('油门'),'b7');assert.equal(await read('转向'),'a0')
    await page.click('#close')
    console.log('Device isolation, remap, steering centre, reload and reset passed')
    await input({buttons:{9:0}})
    await tap(9)
    await page.waitForSelector('#hud:not([hidden])')
    await input({buttons:{7:0.75}})
    await page.waitForFunction(()=>+document.querySelector('#velocity').textContent>32)
    assert(Math.abs(await page.locator('#gas').evaluate(node=>parseFloat(node.style.width))-36.75)<0.1)
    await input({buttons:{7:0,6:1}})
    await page.waitForFunction(()=>parseFloat(document.querySelector('#brake').style.width)>48)
    await input(idle)
    assert(await page.evaluate(()=>window.effects.some(effect=>effect.type==='dual-rumble'&&[28,36,38,42,45,48,52,54,55,61,72,76,85,94,110].includes(effect.duration)&&effect.weakMagnitude>0&&Math.max(effect.weakMagnitude,effect.strongMagnitude)<=0.75)))
    console.log('Start, throttle HUD, speed, braking and live dual motor feedback passed')
    await tap(2)
    assert.equal(await text('#velocity'),'0')
    await tap(3)
    assert(await page.locator('.speed').evaluate(node=>node.hidden))
    await tap(3)
    assert(!await page.locator('.speed').evaluate(node=>node.hidden))
    const beforePause=await page.evaluate(()=>{window.holdMotor=true;return window.motorResets})
    await input({buttons:{7:1}})
    await page.waitForFunction(()=>!!window.finishMotor)
    await input({buttons:{9:1,1:1}});await input({buttons:{9:0,1:0}});await page.waitForSelector('dialog[open]')
    assert(await page.evaluate(()=>window.motorResets)>beforePause)
    await input(idle)
    await tap(9);await page.waitForSelector('dialog[open]',{state:'detached'})
    const afterPause=await page.evaluate(()=>window.effects.length)
    await input({buttons:{7:1}})
    await page.waitForFunction(count=>window.effects.slice(count).some(effect=>effect.duration>0),afterPause)
    const resetCount=await page.evaluate(()=>window.motorResets)
    await input({connected:false});await page.waitForSelector('dialog[open]')
    assert(await page.evaluate(()=>window.motorResets)>resetCount)
    await page.evaluate(()=>{window.holdMotor=false})
    const disconnected=await text('#title')
    await input({connected:true,axes:[0.65,0,0,0],buttons:{7:1,9:1}})
    assert(await page.locator('dialog[open]').isVisible())
    assert.equal(await text('#title'),'手柄已连接')
    assert.match(await text('#reconnectStatus'),/转向轴回正.*松开油门/)
    await input({axes:[0,0,0,0],buttons:{9:0}})
    await page.waitForFunction(()=>!document.querySelector('#reconnectStatus').textContent.includes('转向轴回正'))
    const reconnectMessage=await text('#reconnectStatus')
    assert.match(reconnectMessage,/（接口 1，配置 1）。无法唯一匹配已保存的配置。.*请先松开油门。$/)
    await tap(9);await page.waitForSelector('dialog[open]',{state:'detached'})
    assert.equal(await page.locator('#gas').evaluate(node=>parseFloat(node.style.width)),0)
    await input({buttons:{7:0.1}});await input({buttons:{7:0.8}})
    assert.equal(await page.locator('#gas').evaluate(node=>parseFloat(node.style.width)),0)
    await input({buttons:{7:0.09}});await input({buttons:{7:0.75}})
    assert.equal(await page.locator('#gas').evaluate(node=>parseFloat(node.style.width)),0)
    await input({buttons:{7:0.029}});await input({buttons:{7:0.75}})
    await page.waitForFunction(()=>parseFloat(document.querySelector('#gas').style.width)>35)
    await page.keyboard.down('w')
    await input({buttons:{7:NaN}});await input({buttons:{7:0.85}})
    assert(await page.locator('#gas').evaluate(node=>parseFloat(node.style.width)>48))
    await page.keyboard.up('w');await input({})
    assert.equal(await page.locator('#gas').evaluate(node=>parseFloat(node.style.width)),0)
    await input(idle)
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await input({connected:false});await page.waitForSelector('dialog[open]')
    assert.match(await text('#reconnectStatus'),/重新连接手柄/)
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await input({connected:true,...idle})
    await page.waitForFunction(()=>{
      const message=document.querySelector('#reconnectStatus').textContent
      return message.includes('配置编号和实时读数')&&!/转向轴回正|请先松开/.test(message)
    })
    await tap(9);await page.waitForSelector('dialog[open]',{state:'detached'})
    await tap(9);await tap(1);await page.waitForSelector('#garage:not([hidden])')
    console.log('Reset, camera, pause, disconnect, reconnect and return passed',disconnected)
    await page.click('#control')
    await page.locator('[aria-label="路感振动"]').uncheck()
    await page.evaluate(()=>{
      window.secondPad={...window.testPad,id:'Separate pedals',index:1,buttons:window.testPad.buttons.map(button=>({...button}))}
    })
    await page.selectOption('#pedalSource','1');await input({})
    await page.click('#close');await input({buttons:{9:0}});await tap(9);await page.waitForSelector('#hud:not([hidden])')
    await page.evaluate(()=>{window.secondPad.buttons[7].value=1})
    await page.waitForFunction(()=>parseFloat(document.querySelector('#gas').style.width)>40)
    await page.evaluate(()=>{window.secondPad.connected=false})
    await page.waitForSelector('#reconnectStatus')
    assert.equal(await text('#title'),'分体踏板已断开')
    assert.match(await text('#reconnectStatus'),/返回车库重新配对/)
    await input({buttons:{7:1}})
    await page.evaluate(()=>{window.secondPad.connected=true});await input({})
    assert.match(await text('#reconnectStatus'),/返回车库重新配对/)
    await tap(9);await page.waitForSelector('dialog[open]',{state:'detached'})
    await page.waitForFunction(()=>parseFloat(document.querySelector('#gas').style.width)===0)
    await tap(9);await tap(1);await page.waitForSelector('#garage:not([hidden])')
    await page.click('#control');await page.selectOption('#pedalSource','-1');await input(idle)
    console.log('Split pedal interruption in race remained neutral until manual re-pairing')
    await page.click('#close')
    const feedbackCount=await page.evaluate(()=>window.effects.length)
    await input({buttons:{9:0}})
    await tap(9);await page.waitForSelector('#hud:not([hidden])')
    await input({buttons:{7:1}})
    await page.waitForFunction(()=>+document.querySelector('#velocity').textContent>33)
    assert(!(await text('#lap')).includes('无效'))
    await input({axes:[1,0,0,0]})
    await page.waitForFunction(()=>document.querySelector('#lap').textContent.includes('无效'))
    await input(idle)
    assert.equal(await page.evaluate(()=>window.effects.length),feedbackCount)
    console.log('No-actuator fallback and disabled rumble passed')
    console.log('In-race steering crossed the track boundary',await text('#lap'))
    assert.deepEqual(errors,[])
  }catch(error){
    console.error('Browser errors',errors)
    console.error('Visible status',await page.evaluate(()=>Object.fromEntries(['loading','device','model','circuit','lap','velocity','title','toast','padNote','returnLive','returnResult','steerPointLive'].map(id=>[id,document.getElementById(id)?.textContent]))).catch(()=>null))
    throw error
  }finally{await browser.close()}
}
diagnostics().catch(error=>{console.error(error);process.exitCode=1})
