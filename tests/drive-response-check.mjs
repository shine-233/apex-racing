import assert from 'node:assert/strict'
import {cars} from '../catalog.js'
import {Drive} from '../drive.js'
import {drivingPulse,parsePadBackup} from '../controls.js'
import {contactPatch} from '../tyres.js'
import {followHandwheel,rackReplay,steeringLock,steeringTravel} from '../steering.js'
import {resetReserve,updateReserve,reserveActive} from '../drive-reserve.js'

const close=(a,b,tolerance=1e-8)=>assert(Math.abs(a-b)<tolerance,`${a} != ${b}`)
const step=3,count=400
const get=index=>({x:0,y:0,z:-index*step,yaw:0,rx:1,rz:0,bank:0,grade:0,curve:0})
const path={get,step,count,points:Array.from({length:count},(_,i)=>get(i)),track:{length:step*count,width:240}}
const profile={steer:'a0',throttle:'b7',brake:'b6'}
const original=parsePadBackup(profile,'test').profile
assert.equal(original.fastWheel,false)
assert.equal(original.reserveGain,0.75)
assert.equal(parsePadBackup({...profile,fastWheel:true,reserveGain:0},'test').profile.fastWheel,true)
for(const bad of [{fastWheel:1},{reserveGain:1.1},{reserveGain:-0.01}]){
  assert.throws(()=>parsePadBackup({...profile,...bad},'test'),/fastWheel|reserveGain/)
}
let turns=0,patches=0,pulses=0
for(const car of cars){
  const travel=steeringTravel(car),lock=steeringLock(car),ratio=travel*Math.PI/(360*lock)
  for(const hz of [60,120,240])for(const direction of [-1,1]){
    const dt=1/hz
    const targets=[0,0.01,0.02,0.04,-0.05,-0.06,0,0,0,0,0,0].map(value=>direction*value)
    for(const fast of [false,true]){
      const sim=new Drive(path,car,{})
      const replay=rackReplay(car,targets.map(v=>v*travel/2),targets.map((_,i)=>i*1000/hz),fast,250)
      for(const [i,target] of targets.entries()){
        close(replay.trace[i],sim.steer*travel/(2*lock))
        sim.tick(dt,{wheelSteer:true,fastWheel:fast,steer:target})
      }
      assert(Number.isFinite(replay.rmsDegrees)&&Number.isFinite(replay.peakDegrees))
      assert.equal(replay.steps,targets.length-1)
      turns++
    }
    const requested=direction*lock
    let angle=0
    for(let i=0;i<2*hz;i++){
      const next=followHandwheel(angle,requested,dt,ratio)
      assert(Math.abs(next-angle)<=2.65*dt+1e-10)
      assert(Math.abs(next-angle)*ratio<=Math.PI*6*dt+1e-10)
      assert(Math.abs(next)<=lock)
      angle=next
    }
    close(angle,requested)
  }
  const cut=rackReplay(car,[0,4,null,4,-10,12],[0,16,32,48,500,500],true,250)
  assert.equal(cut.steps,1)
  assert.equal(cut.trace[2],null)
  close(cut.trace[3],4);close(cut.trace[4],-10);close(cut.trace[5],12)
  for(const wet of [false,true])for(const direction of [-1,1]){
    const sim=new Drive(path,car,{wet,stability:false})
    Object.assign(sim,{started:true,speed:29,lat:direction*18})
    for(const wheel of sim.wheels)wheel.slipAngle=direction*0.56
    contactPatch(sim,1/120,sim.road,0,0,0,0)
    for(const wheel of sim.wheels){
      assert(wheel.shearRetention>0.79&&wheel.shearRetention<1,car.name)
      assert(wheel.patchLateral*direction<0,car.name)
      assert(Math.abs(wheel.patchLateral)<=wheel.capacity*wheel.sideReserve*sim.setup.lateralGrip+1e-7)
      close(wheel.patchLateral,wheel.forceLat*Math.cos(wheel.steer)-wheel.forceLong*Math.sin(wheel.steer),1e-6)
      patches++
    }
    sim.reset()
    for(const wheel of sim.wheels){assert.equal(wheel.shearRetention,1);assert.equal(wheel.patchLateral,0)}
    assert.equal(sim.cornerReserve.serial,0)
  }
}

for(const hz of [60,120,240])for(const axis of [1,2,3])for(const sign of [-1,1]){
  const wheels=[0,1,2,3].map(index=>({front:index<2,side:index%2?1:-1,staticLoad:3000,capacity:3000,sideReserve:0.8,load:3000,road:'asphalt'}))
  const sim={cornerReserve:resetReserve(),setup:{lateralGrip:1},speed:30,clock:0,wheels}
  const amount=index=>index<2&&axis===2||index>=2&&axis===1?0.4:0.68
  function run(steps,scale=1){
    for(let i=0;i<steps;i++){
      for(const [index,w] of wheels.entries())w.patchLateral=amount(index)*sign*scale*w.capacity*w.sideReserve
      sim.clock+=1/hz
      updateReserve(sim,1/hz)
    }
  }
  run(Math.ceil(0.024*hz)-1)
  assert.equal(sim.cornerReserve.serial,0)
  run(1)
  assert.equal(sim.cornerReserve.axle,axis)
  assert(reserveActive(sim,1))
  const state={reserveGain:1}
  assert.equal(drivingPulse(sim,{reserveGain:0},0,1),null)
  const pulse=drivingPulse(sim,state,0,1)
  assert.equal(pulse.source,['','前轴抓地余量低','后轴抓地余量低','两轴抓地余量低'][axis])
  assert.equal(pulse.duration,[0,19,44,31][axis])
  assert.equal(drivingPulse(sim,state,64,1),null)
  run(hz)
  assert(!reserveActive(sim,1))
  assert.equal(sim.cornerReserve.serial,1)
  run(Math.ceil(0.14*hz),0)
  run(Math.ceil(0.03*hz))
  assert.equal(sim.cornerReserve.serial,2)
  for(const [object,key,value] of [[sim,'abs',true],[sim,'tc',true],[sim,'handTravel',1],[sim,'speed',-30],[wheels[0],'airborne',true],[wheels[1],'road','curb'],[wheels[3],'hydro',0.25]]){
    const before=object[key]
    object[key]=value
    run(hz)
    assert.equal(sim.cornerReserve.serial,2)
    assert(!reserveActive(sim,2))
    object[key]=before
  }
  pulses++
}
console.log({cars:cars.length,turns,patches,pulses})
