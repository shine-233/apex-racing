import assert from 'node:assert/strict'
import {test} from 'node:test'
import {airborneSpin} from '../wheel-free-spin.js'
import {wheelRotation} from '../tyres.js'
const close=(a,b)=>assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b)),a+' vs '+b)
const mass=17,radius=.345
function sample(rate,brake,seconds,dt){
  const wheel={rotationRate:rate,radius}
  let rotation=0,heat=0
  for(let t=0;t<seconds-1e-10;t+=dt){
    const step=Math.min(dt,seconds-t)
    wheel.rotationRate=airborneSpin(wheel,step,brake,mass)
    rotation+=wheel.airborneTurn
    heat+=wheel.rotorLoss*step
  }
  return {rotation,heat,final:wheel.rotationRate}
}
for(const sign of [-1,1]){
  test('free hub drag and brake energy '+sign,()=>{
    for(const brake of [0,.1,250,3400,38000]){
      const rate=sign*100
      const reference=sample(rate,brake,.25,.25)
      if(!brake){
        close(reference.final,rate*Math.exp(-.12*.25))
        close(reference.rotation,-rate*Math.expm1(-.12*.25)/.12)
      }
      close(reference.heat,Math.abs(reference.rotation)*radius*brake)
      const lost=.5*mass*radius**2*(rate**2-reference.final**2)
      assert.ok(reference.heat>=0&&reference.heat<=lost+1e-7)
      assert.ok(sign*reference.rotation>0&&sign*reference.final>=0)
      for(const hz of [60,120,240]){
        const run=sample(rate,brake,.25,1/hz)
        for(const key of ['final','rotation','heat'])close(run[key],reference[key])
      }
    }
  })
  test('a wheel stopping inside the step retains motion only until it stops '+sign,()=>{
    const w={radius,rotationRate:sign*.5}
    assert.equal(airborneSpin(w,1/120,4400,mass),0)
    assert.ok(sign*w.airborneTurn>0&&sign*w.airborneTurn<.5/120)
    assert.ok(w.rotorLoss>0)
    w.rotationRate=0
    assert.equal(airborneSpin(w,1/120,4400,mass),0)
    assert.equal(w.airborneTurn,0);assert.equal(w.rotorLoss,0)
  })
  test('wheelRotation advances signed spin and preserves ground contact '+sign,()=>{
    const w={load:0,radius,rollingRadius:radius,rotationRate:sign*65,spin:0,staticLoad:3300,treadWidth:.28}
    wheelRotation(w,1/120,sign*24,0,0)
    close(w.spin,sign*65*Math.expm1(-.12/120)/.12)
    close(w.rimSpeed,w.rotationRate*radius)
    const previous=w.spin
    w.load=3300
    wheelRotation(w,1/120,sign*24,sign*26,0)
    close(w.spin,previous-sign*26/radius/120)
    close(w.rimSpeed,sign*26)
    assert.equal(w.rotorLoss,0)
  })
}

import {landingTurn} from '../wheel-free-spin.js'
for(const sign of [-1,1]){
  test('touchdown angle follows the limited momentum exchange '+sign,()=>{
    const step=1/120,maximum=4500
    close(landingTurn(step,0,sign*2,maximum,0,20,false),sign*step)
    close(landingTurn(step,sign*6,sign*6.1,maximum,0,20,false),sign*(6.1*step-.05*.1*20/maximum))
    close(landingTurn(step,sign*6,sign*6.1,maximum,0,20,true),sign*6.05*step)
    close(landingTurn(step,-sign,sign,maximum,0,20,true),0)
    close(landingTurn(step,sign*2,sign*2,maximum,0,20,false),sign*2*step)
  })
}


test('unsigned work retains both halves of a zero crossing and the final coast',()=>{
  const result={}
  for(const sign of [-1,1]){
    close(landingTurn(.01,-2*sign,2*sign,4000,0,10,false,result),0)
    assert.equal(result.crossed,true);close(result.travel,.01)
    close(landingTurn(.02,-2*sign,2*sign,4000,0,10,false,result),.02*sign)
    assert.equal(result.crossed,true);close(result.travel,.03)
    close(landingTurn(.01,0,2*sign,4000,0,10,true,result),.01*sign)
    assert.equal(result.crossed,false);close(result.travel,.01)
    close(landingTurn(0,0,0,4000,0,10,true,result),0)
    assert.equal(result.crossed,false);assert.equal(result.travel,0)
  }
})

import {cars,route,tracks} from '../catalog.js'
import {Drive} from '../drive.js'
import {recoverableBrakeWork} from '../wheel-free-spin.js'

test('a sign crossing produces heat without recovering motor power',()=>{
  const state={brakeHeat:1300,signedSpeed:20}
  for(const sign of [1,-1]){
    state.signedSpeed=20*sign
    const longitudinal=-100*sign
    close(recoverableBrakeWork(state,false,false,18*sign,20*sign,80,20,longitudinal),1300)
    close(recoverableBrakeWork(state,false,false,18*sign,20*sign,35,20,longitudinal),700)
    close(recoverableBrakeWork(state,false,false,18*sign,20*sign,80,20,-20*sign),400)
    for(const [locked,crossed,rim] of [[true,false,18],[false,true,18],[false,false,-18],[false,false,0]]){
      close(recoverableBrakeWork(state,locked,crossed,rim*sign,20*sign,80,20,longitudinal),0)
    }
  }
})

test('small positive brake forces do not prevent freewheel decay',()=>{
  for(const dt of [1e-8,1e-6,.001,1/120])for(const sign of [1,-1]){
    const w={rotationRate:sign*130,radius:.33}
    const final=airborneSpin(w,dt,1e-12,15)
    close(final,sign*130*Math.exp(-.12*dt))
    close(w.airborneTurn,-sign*130*Math.expm1(-.12*dt)/.12)
    assert.ok(w.rotorLoss>0&&w.rotorLoss<1e-9)
  }
})

test('electric car recontact clears obsolete airborne work at either frame cadence',()=>{
  const path=route(tracks.find(track=>track.id==='IT'))
  const car=cars.find(car=>car.id===51)
  for(const hz of [60,120,240]){
    const sim=new Drive(path,car,{race:false,wet:false,assist:false,stability:true,abs:true})
    sim.reset(true);sim.started=true;sim.speed=32
    const w=sim.wheels[0],load=w.load,dt=1/hz
    w.rotationRate=76;w.load=0
    wheelRotation(w,dt,32,0,500)
    assert.ok(w.airborne&&w.rotorLoss>0)
    const serial=w.landingSerial??0
    w.load=load
    sim.tick(dt,{brake:.16})
    assert.equal(w.landingSerial,serial+1)
    assert.equal(w.airborne,false)
    assert.equal(w.airborneTurn,0)
    assert.equal(w.rotorLoss,0)
    assert.ok(w.landingHeat>=0&&w.brakeHeat>=0)
    assert.ok(Number.isFinite(w.recoverable)&&w.recoverable>=0)
    assert.ok(Number.isFinite(sim.energy.regenKW)&&sim.energy.regenKW>=0)
    sim.reset(true)
    assert.equal(w.airborneTurn,0)
  }
})
