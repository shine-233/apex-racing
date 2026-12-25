import assert from 'node:assert/strict'
import {cars} from '../catalog.js'
import {Drive} from '../drive.js'
import {powertrain} from '../tyres.js'
import {manualGear,indicatedGear} from '../dashboard.js'
import {parsePadBackup} from '../controls.js'

const step=3,count=400,dt=1/120
const get=index=>({x:0,y:0,z:-index*step,yaw:0,rx:1,rz:0,bank:0,grade:0,curve:0})
const path={get,step,count,points:Array.from({length:count},(_,i)=>get(i)),track:{length:step*count,width:240}}
const profile={steer:'a0',throttle:'b7',brake:'b6'}
assert.equal(parsePadBackup(profile,'test').profile.holdManualGear,false)
assert.equal(parsePadBackup({...profile,holdManualGear:true},'test').profile.holdManualGear,true)
assert.throws(()=>parsePadBackup({...profile,holdManualGear:1},'test'),/holdManualGear/)
const create=()=>new Drive(path,cars[1],{})
const shift=(sim,paddle,hold)=>powertrain(sim,dt,0,false,paddle,hold)
const targetSpeed=(sim,gear,rpm)=>sim.car.limit*sim.setup.gears[gear-1]*rpm/3.6
for(const hold of [false,true]){
  const sim=create()
  sim.speed=targetSpeed(sim,2,.55)
  shift(sim,undefined,hold)
  assert.equal(sim.manualLatched,false)
  shift(sim,1,hold)
  assert.equal(sim.gear,2)
  assert.equal(sim.manualLatched,hold)
  assert.equal(indicatedGear(sim,'D'),'M2')
  for(let i=0;i<400;i++)shift(sim,undefined,hold)
  assert.equal(manualGear(sim),hold)
  assert.equal(sim.manualHold,hold?2.5:0)
  if(hold){
    sim.speed=targetSpeed(sim,2,1.03)
    shift(sim,undefined,true)
    assert.equal(sim.gear,3)
    assert.equal(sim.manualLatched,true)
    sim.speed=targetSpeed(sim,3,.65)
    shift(sim,undefined,false)
    assert.equal(sim.manualLatched,false)
    assert.ok(sim.manualHold>2.4&&sim.manualHold<2.5)
    powertrain(sim,dt,0,true,undefined,true)
    assert.equal(sim.manualLatched,false)
    assert.equal(sim.manualHold,0)
  }
}
const denied=create()
denied.speed=targetSpeed(denied,2,.1)
shift(denied,1,true)
assert.equal(denied.manualLatched,false)
const ratio=create()
ratio.setup={...ratio.setup,gearbox:'cvt'}
ratio.speed=targetSpeed(ratio,2,.55)
shift(ratio,1,true)
assert.equal(ratio.manualLatched,false)
