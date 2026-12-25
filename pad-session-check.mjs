import assert from 'node:assert/strict'

const nodes={device:{},dialog:{open:false},photo:{hidden:true},hud:{hidden:true},garage:{hidden:false},loading:{hidden:true}}
const pads=[]
let now=0
const controller=index=>({index,id:'Input '+index,mapping:'standard',connected:true,axes:[0],
  buttons:Array.from({length:17},()=>({value:0,pressed:false}))})
const environment={window:new EventTarget(),document:Object.assign(new EventTarget(),{hidden:false,getElementById:id=>nodes[id]}),
  navigator:{getGamepads:()=>pads},performance:{now:()=>now},localStorage:{getItem:()=>null}}
for(const [name,value] of Object.entries(environment))Object.defineProperty(globalThis,name,{value,configurable:true})
const {poll,pairPedals,menuPadLabels,keys}=await import('./controls.js')
const neutral={steer:0,throttle:0,brake:0,hand:false},actions=[]
const frame=()=>{now+=40;return poll(name=>actions.push(name),undefined,1)}
const press=(controller,index,value)=>Object.assign(controller.buttons[index],{value,pressed:value>=.5})
const show=name=>{for(const id of ['garage','loading','hud'])nodes[id].hidden=id!==name}

// Empty ports and temporarily unavailable APIs must not manufacture a pad
// shortcut, steal keyboard control or replay a press from before suspension.
show('hud')
for(const read of [undefined,()=>[null,null],()=>[],()=>{throw new Error('unavailable')},()=>[controller(0)].map(p=>({...p,connected:false}))]){
  navigator.getGamepads=read
  assert.deepEqual(frame(),neutral)
  assert.ok(Object.values(menuPadLabels()).every(item=>item===null))
  keys.add('KeyW');keys.add('KeyA');keys.add('KeyE')
  const active=frame()
  assert.equal(active.throttle,1);assert.equal(active.steer,-1);assert.equal(active.paddle.direction,1)
  window.dispatchEvent(new Event('blur'))
  window.dispatchEvent(new Event('pagehide'))
  assert.deepEqual(frame(),neutral)
  window.dispatchEvent(new Event('pageshow'))
  assert.deepEqual(frame(),neutral)
  window.dispatchEvent(new Event('focus'))
  assert.deepEqual(frame(),neutral)
}
assert.deepEqual(actions,[])

navigator.getGamepads=()=>pads
pads.push(controller(0),controller(1))
for(const source of pads){
  show('garage');frame();frame()
  if(source.index)assert.ok(pairPedals(1))
  frame();frame()
  for(const [field,index] of [['throttle',7],['brake',6]]){
    show('garage');keys.clear();frame()
    press(source,index,.9);frame()
    show('loading');frame()
    keys.clear();show('hud')
    assert.equal(frame()[field],0,'a held garage pedal must not start the next race')
    assert.equal(frame()[field],0)
    press(source,index,0);frame()
    press(source,index,.9);assert.equal(frame()[field],.9)
    press(source,index,0);frame()
    show('garage');keys.clear();frame()
    show('loading');frame()
    keys.clear();show('hud')
    press(source,index,.9);assert.equal(frame()[field],.9,'a fresh press after loading is immediate')
    press(source,index,0);frame()
  }
}
assert.deepEqual(actions,[])

// Port 1 acquired control before port 0 appeared. An unavailable snapshot
// must pause safely and retain the selected port when device order changes.
for(const sameName of [false,true])for(const missing of [1,3]){
  const session=await import('./controls.js?interrupted='+sameName+'-'+missing)
  const primary=controller(1),spare=controller(0),reported=[null,primary]
  if(sameName)spare.id=primary.id
  const events=[],reason=Object.assign(new Error('temporarily unavailable'),{name:missing===1?'Error':'SecurityError'})
  let failed=false,reads=0
  navigator.getGamepads=()=>{
    reads++
    if(failed)throw reason
    return reported
  }
  const read=()=>{now+=40;return session.poll(event=>events.push(event),undefined,1)}
  show('hud');read();reported[0]=spare;read()
  press(primary,7,.75)
  assert.equal(read().throttle,.75)
  failed=true
  for(let i=0;i<missing;i++){
    reads=0
    assert.deepEqual(read(),neutral)
    assert.match(session.padInstructions(true),missing===1?/读取手柄失败/:/浏览器限制了手柄访问/)
    assert.equal(reads,1,'a failed poll fetched the device list twice')
  }
  assert.deepEqual(events,['lost'])
  // A browser may supply a new snapshot object for the same port. Held
  // throttle and camera buttons need a release before they can fire again.
  reported[1]={...primary}
  press(primary,3,1);failed=false
  assert.deepEqual(read(),neutral);assert.deepEqual(read(),neutral)
  press(primary,7,0);press(primary,3,0);read();read()
  press(spare,7,.4)
  assert.equal(read().throttle,0,'the lower port took over after a read error')
  press(primary,7,.85)
  assert.equal(read().throttle,.85,'the original device lost its throttle binding')
  assert.doesNotMatch(session.padInstructions(true),/读取手柄失败|浏览器限制了手柄访问/)
  assert.deepEqual(events,['lost'],'a held shortcut or disconnect was replayed')
}
console.log('Transient Gamepad API failures preserve the active port and require a fresh press')
