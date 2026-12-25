import assert from 'node:assert/strict'
import {test} from 'node:test'
import {serviceLockArc,serviceRimMean,integrateServiceSlip,serviceStartWeight} from '../wheel-free-spin.js'
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
for(const sign of [-1,1])for(const hz of [60,120,240]){
  test('partial service lock arc and brake energy '+sign+' at '+hz+' Hz',()=>{
    const dt=1/hz,rolling=sign*24,mass=19,available=3412,excess=5940
    for(const portion of [0,.01,.2,.6,1]){
      const speed=excess*dt*portion/mass
      const state={preLockSeconds:9}
      const arc=serviceLockArc(dt,sign*speed,rolling,speed,mass,excess,state)
      close(state.preLockSeconds,dt*portion)
      close(dt-state.preLockSeconds,dt*(1-portion))
      close(arc,sign*.5*speed*dt*portion)
      const scrub=available*(Math.abs(rolling)*dt-Math.abs(arc))
      const heat=.5*mass*speed**2+available*Math.abs(arc)
      close(heat,(available+excess)*Math.abs(arc))
      close(scrub+heat,available*Math.abs(rolling)*dt+.5*mass*speed**2)
      assert.ok(scrub>=0&&heat>=0)
    }
    close(serviceLockArc(dt,0,rolling,1,mass,excess),0)
    close(serviceLockArc(dt,-sign*3,rolling,1,mass,excess),0)
    close(serviceLockArc(dt,sign*40,rolling,50,mass,excess),sign*12*dt)
    close(serviceLockArc(dt,sign*3,rolling,-1,mass,excess),0)
  })
}

import {cars,route,tracks} from '../catalog.js'
import {Drive} from '../drive.js'
import {contactPatch} from '../tyres.js'
test('wet service lock preserves pre-lock movement and resets its state',()=>{
  const path=route(tracks.find(track=>track.id==='IT'))
  for(const hz of [60,120,240]){
    const dt=1/hz
    const sim=new Drive(path,cars[37],{abs:false,wet:true,wear:true,stability:false,brakeBias:8})
    sim.speed=23
    contactPatch(sim,dt,sim.road,0,0)
    const first=sim.wheels[0]
    first.brakeSlipSpeed=Math.abs(first.hubSpeed)-.001
    first.rotationRate=.001/first.rollingRadius
    const previous=first.spin
    contactPatch(sim,dt,sim.road,0,1)
    assert.equal(first.brakeLocked,true)
    assert.ok(first.serviceArc>0&&first.preLockSeconds>0&&first.preLockSeconds<=dt)
    assert.ok(first.spin<previous&&first.rotorLoss>0)
    assert.equal(first.rimSpeed,0)
    assert.equal(first.rotorMeanSpeed,null)
    const stop=first.spin
    contactPatch(sim,dt,sim.road,0,1)
    close(first.spin,stop)
    close(first.preLockSeconds,0)
    close(first.serviceArc,0)
    contactPatch(sim,dt,sim.road,0,0)
    assert.equal(first.brakeLocked,false)
    assert.ok(first.rimSpeed>0)
    assert.ok(first.spin<stop)
    assert.ok(first.brakeHeat===0)
    first.rotorMeanSpeed=1;first.serviceArc=.2;first.preLockSeconds=.001
    sim.reset(true)
    assert.equal(first.rotorMeanSpeed,null)
    assert.equal(first.serviceArc,0)
    assert.equal(first.preLockSeconds,0)
  }
})

test('slip onset, release and partial recovery use the time integral',()=>{
  for(const sign of [-1,1]){
    const road=sign*24
    close(serviceRimMean(sign*15,sign*3,road),9)
    close(serviceRimMean(0,sign*6,road),3)
    close(serviceRimMean(sign*10,sign*22,road,.25),20.5)
    close(serviceRimMean(sign*10,sign*22,road,0),22)
    assert.equal(serviceRimMean(-sign,sign*15,road),null)
    assert.equal(serviceRimMean(sign*15,-sign,road),null)
    assert.equal(serviceRimMean(sign*26,sign*22,road),null)
  }
})

test('service slip reaches identical endpoints across fixed step subdivisions',()=>{
  for(const [start,applied,available] of [[0,5200,4200],[21,0,4100],[21,4200,5000],[21,3300,0],[15,0,0]]){
    const run=steps=>{
      const w={brakeSlipSpeed:start,rotationRate:0,rollingRadius:.3}
      for(let i=0;i<steps;i++)integrateServiceSlip(w,.05/steps,24,applied,available,18,24)
      return w.brakeSlipSpeed
    }
    for(const n of [3,6,12,24])close(run(n),run(1))
  }
})

test('a stopped wheel releases from the new hub speed after deceleration',()=>{
  const current={brakeSlipSpeed:2},stale={brakeSlipSpeed:21}
  for(const w of [current,stale]){
    integrateServiceSlip(w,1/240,2,0,3000,18,2)
    assert.ok(!w.brakeLocked&&w.brakeSlipSpeed>0&&w.brakeSlipSpeed<2)
  }
  close(stale.brakeSlipSpeed,current.brakeSlipSpeed)
  integrateServiceSlip(stale,1/60,2,0,3000,18,2)
  close(stale.brakeSlipSpeed,0)
  assert.ok(stale.skidFraction>0&&stale.skidFraction<1)
})

test('normalised mean follows the same rising slip curve through lock and release',()=>{
  close(serviceStartWeight(0),.5)
  close(serviceStartWeight(1e-12),.5)
  for(const x of [.001,.049,.05,.051,.3,1,5,18]){
    const integral=1/x-1/Math.expm1(x)
    close(serviceStartWeight(x),1-integral)
  }
  for(const [start,applied] of [[0,10000],[21,0],[8,4500],[18,2400]]){
    const travel=steps=>{
      const w={brakeSlipSpeed:start,rollingRadius:.3}
      const dt=.125/steps
      let distance=0
      for(let i=0;i<steps;i++){
        const initial=24-w.brakeSlipSpeed
        w.rotationRate=initial/w.rollingRadius
        integrateServiceSlip(w,dt,24,applied,4200,18,24)
        const final=24-w.brakeSlipSpeed
        distance+=w.brakeLocked?w.serviceArc:dt*serviceRimMean(initial,final,24,w.skidFraction,w.skidWeight)
      }
      return distance
    }
    for(const n of [2,4,16,64])close(travel(n),travel(1))
  }
})
