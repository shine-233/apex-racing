import assert from 'node:assert/strict'
import {resetReserve,updateReserve,reserveReadingsAvailable} from '../drive-reserve.js'
import {PadFeedbackHud} from '../pad-feedback-hud.js'
const parentElement={},hud=new PadFeedbackHud(true)
const axles=[0,1].map(()=>({row:{style:{setProperty(name,value){this[name]=value}}},value:{}}))
hud.display={panel:{parentElement,hidden:true},title:{style:{},setAttribute(){}},status:{},announcement:{},meters:[],axles,usage:{hidden:true}}
const sim={started:true,speed:35,clock:0,slip:0,cornerReserve:resetReserve(),setup:{lateralGrip:1},
  wheels:[.2,.4,.5,.3].map(use=>({road:'asphalt',capacity:3000,load:3000,staticLoad:3000,sideReserve:1,patchLateral:use*3000}))}
let now=0
function render(){
  hud.begin(sim,now+=100);hud.notice();hud.paint(parentElement,()=>'未连接手柄')
  return axles.map(m=>m.value.textContent)
}
function step(){sim.clock+=1/120;updateReserve(sim,1/120);return render()}
assert.equal(reserveReadingsAvailable(sim),false)
assert.deepEqual(step(),['30%','40%'])
assert.equal(hud.display.usage.hidden,false)
assert.equal(axles[0].row.style['--usage'],'0.3')
for(const wheel of sim.wheels)wheel.sideReserve=.5
assert.deepEqual(step(),['60%','80%'])
assert.equal(axles[1].row.style['--gripColor'],'#ffc077')
for(const wheel of sim.wheels)wheel.patchLateral*=-2
assert.deepEqual(step(),['100%','100%'])
assert.equal(axles[1].row.style['--gripColor'],'#ff907d')
for(const [key,value] of [['brakeLocked',true],['handLocked',true],['airborne',true],['hydro',.2],['road','grass'],['abs',true],['stabilityRelease',.12]]){
  const wheel=sim.wheels[2],prior=wheel[key];wheel[key]=value
  assert.deepEqual(step(),['—','—'],key)
  assert.equal(axles[1].row.style['--usage'],'0')
  wheel[key]=prior;assert.deepEqual(step(),['100%','100%'])
}
sim.clock+=.1
assert.deepEqual(render(),['—','—'])
sim.finished=true;render();assert.equal(hud.display.usage.hidden,true)

// Quick left-right transitions need a new cue even with a short neutral phase.
function bend(front,rear,steps){
  for(let i=0;i<4;i++)sim.wheels[i].patchLateral=(i<2?front:rear)*1500
  for(let n=0;n<steps;n++){sim.clock+=1/120;updateReserve(sim,1/120)}
  return sim.cornerReserve.serial
}
sim.finished=false;sim.cornerReserve=resetReserve()
assert.equal(bend(.69,.44,4),1)
assert.equal(bend(.1,.1,3),1)
assert.equal(bend(-.66,-.49,5),1)
assert.equal(bend(.64,.52,12),1)
assert.equal(bend(-.65,.42,10),1)
assert.equal(bend(-.7,-.2,10),1)
assert.equal(bend(-.52,-.73,6),2)
assert.equal(sim.cornerReserve.axle,2)
assert.equal(bend(-.47,-.74,40),2)
assert.equal(bend(.64,.66,6),3)
assert.equal(sim.cornerReserve.axle,3)
assert.equal(bend(0,0,15),3)
assert.equal(bend(.7,.42,3),4)
