import assert from 'node:assert/strict'
import {counterSteerGain,stickResponse} from '../steering.js'
import {Drive} from '../drive.js'
import {cars,route,tracks} from '../catalog.js'

const surface=route(tracks.find(track=>track.id==='IT'))
for(const sign of [-1,1]){
  const sim={started:true,speed:28,yawRate:-0.45*sign,steer:-0.03*sign,
    wheels:[0.035,0.04,0.18,0.17].map(v=>({load:3000,slipAngle:v*sign}))}
  const lock=0.08,target=sign*0.055
  const boost=counterSteerGain(sim,target,lock)
  assert.equal(boost,1.3)
  for(const input of [0,-target,0.079*lock*sign])assert.equal(counterSteerGain(sim,input,lock),1)
  for(const change of [{impact:0.1},{speed:8},{speed:-20},{yawRate:0},{handTravel:0.5},{started:false},{steer:target*1.1},{steer:target*0.99},{finished:true},{reverseCoast:true}]){
    assert.equal(counterSteerGain({...sim,...change},target,lock),1)
  }
  for(const i of [0,1,2,3])for(const change of [{brakeLocked:true},{load:0},{airborne:true},{slipAngle:NaN}]){
    const wheels=sim.wheels.map((w,j)=>j===i?{...w,...change}:w)
    assert.equal(counterSteerGain({...sim,wheels},target,lock),1)
  }
  const restored=sim.wheels.map((w,i)=>i<2?w:{...w,slipAngle:-w.slipAngle})
  assert.equal(counterSteerGain({...sim,wheels:restored},target,lock),1)
  const pushing=sim.wheels.map((w,i)=>i<2?{...w,slipAngle:0.18}:w)
  assert.equal(counterSteerGain({...sim,wheels:pushing},target,lock),1)
  const partial=counterSteerGain({...sim,speed:14},target,lock)
  assert.ok(Math.abs(partial-1.15)<1e-12)
  for(const hz of [60,120,240]){
    const normal=stickResponse(0,target,1/hz,1.5,.81,lock)
    const corrected=stickResponse(0,target,1/hz,1.5,.81*boost,lock)
    assert.ok(Math.abs(corrected)>Math.abs(normal))
    assert.ok(Math.abs(corrected)<=1.5/hz+1e-12)
    assert.ok(Math.abs(corrected)<=Math.abs(target))
  }
  const car=cars.find(c=>c.type==='G')??cars[0]
  for(const mode of [{},{fastStick:true},{wheelSteer:true,fastStick:true}]){
    const drive=sliding=>{
      const state=new Drive(surface,car,{wet:false,assist:false,stability:false})
      state.reset(true);state.started=true;state.speed=34;state.yawRate=-0.45*sign
      for(const w of state.wheels)w.slipAngle=(sliding&&!w.front?0.17:0.03)*sign
      state.tick(1/120,{...mode,steer:0.33*sign})
      return state
    }
    const straight=drive(false),outward=drive(true)
    assert.equal(straight.steerTarget,outward.steerTarget)
    if(mode.fastStick&&!mode.wheelSteer)assert.ok(sign*outward.steer>sign*straight.steer)
    else assert.equal(straight.steer,outward.steer)
  }
}
