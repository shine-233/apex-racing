import assert from 'node:assert/strict'
import {mooredSlope} from './harbor-wave.js'
import {windVector} from './race-wind.js'
import {fountainMotion,mooringLoad,fountainSpeeds,flightSteps,landingRadii} from './waterfront-wind.js'

const close=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol, [x,y].join(' vs '))
const sim={settings:{race:true},wind:{id:'left',base:7,yaw:Math.PI/2,at:55,x:1,z:3}}
const load=mooringLoad(),slopes=new Float32Array(4)
const hull={cos:1,sin:0,beam:3.7,bow:14.8,floor:-.157}
const cross=load(sim,5)
close(cross.east,49)
close(cross.south,0)
mooredSlope(slopes,2,hull,cross,0,0,0)
assert.ok(slopes[2]<0)
close(slopes[3],0)
assert.equal(load(sim,5),null)
sim.wind.yaw=-Math.PI/2
mooredSlope(slopes,0,hull,load(sim,5),0,0,0)
close(slopes[0],-slopes[2]);close(slopes[1],0)
const rotated={...hull,cos:0,sin:1}
mooredSlope(slopes,0,rotated,{east:-49,south:0},0,0,0)
close(slopes[0],-slopes[2]*.23);close(slopes[1],0)
mooredSlope(slopes,0,hull,{east:1000,south:-1000},0,0,hull.floor+.0001)
close(Math.abs(slopes[0])*hull.beam+Math.abs(slopes[1])*hull.bow,.0001)
sim.settings.race=false
assert.deepEqual(load(sim,5),{east:0,south:0})
assert.deepEqual(sim.wind,{id:'left',base:7,yaw:-Math.PI/2,at:55,x:1,z:3})

const fountain=fountainMotion(Math.PI/2,{east:2,south:1})
const {history,landings}=fountain
assert.equal(history.length,2*(flightSteps+1))
for(let i=0;i<=flightSteps;i++){
  close(history[2*i],2);close(history[2*i+1],1)
}
sim.settings.race=true
fountain.update(sim,15)
for(const [index,speed] of fountainSpeeds.entries()){
  close(landings[2*index],0)
  close(landings[2*index+1],-7*.11*(speed/4.905)**2)
  assert.ok(speed*1.04/4.905<flightSteps*.5)
  assert.ok(landingRadii[index]+12.5*.11*(speed/4.905)**2<37.46)
}
sim.wind=null
fountain.update(sim,15)
assert.ok(history.every(x=>x===0));assert.ok(landings.every(x=>x===0))
sim.wind=Object.freeze({id:'gust',base:8.75,yaw:.79,at:17,x:-1,z:4})
const time=86400.435
fountain.update(sim,time)
const snapshot=history.slice(),pressure={...load(sim,time)}
// Compare the piecewise linear flight history to a dense integral of the
// continuous wind. The largest difference comes from the fastest gust.
const reference={...sim.wind,at:NaN}
for(let i=1;i<=flightSteps;i++){
  let east=0,south=0
  for(let j=0;j<1024;j++){
    const t=(j+.5)/1024,wind=windVector(reference,time-t*.5*i)
    east+=2*t*wind.x/1024;south+=2*t*wind.z/1024
  }
  close(history[2*i],east,.2);close(history[2*i+1],south,.2)
}
fountain.update(sim,0);load(sim,0)
fountain.update(sim,time)
assert.deepEqual(snapshot,history)
assert.deepEqual(pressure,load(sim,time))
sim.settings.race=false
fountain.update(sim,time)
close(history[0],2);close(history[1],1)
