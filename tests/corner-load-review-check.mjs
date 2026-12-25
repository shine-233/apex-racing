import assert from 'node:assert/strict'
import {resetReserve,updateReserve} from '../drive-reserve.js'
import {cornerLoads} from '../corner-load-review.js'
const sim={started:true,speed:40,clock:0,progress:150,lap:1,path:{track:{length:1000}},resetSerial:1,
  setup:{lateralGrip:1},cornerReserve:resetReserve(),wheels:Array.from({length:4},()=>({road:'asphalt',load:3000,staticLoad:3000,capacity:3000,sideReserve:1}))}
function step(front,rear,steps=1){
  for(let i=0;i<4;i++)sim.wheels[i].patchLateral=(i<2?front:rear)*3000
  for(let i=0;i<steps;i++){
    sim.clock+=1/120;sim.progress+=sim.speed/120
    updateReserve(sim,1/120)
  }
}
step(.83,.5,17);assert.deepEqual(cornerLoads(sim),[])
sim.speed=36;step(.64,.94);const station=sim.progress
sim.speed=30;step(.7,.71,10);step(0,0)
const [entry]=cornerLoads(sim)
assert.equal(entry.front,.64);assert.equal(entry.rear,.94)
assert.equal(entry.station,station);assert.equal(entry.speed,36);assert.equal(entry.minSpeed,30)
assert.ok(Math.abs(entry.seconds-28/120)<1e-8)
entry.front=0;assert.equal(cornerLoads(sim)[0].front,.64)
step(.81,.46,10);sim.wheels[2].airborne=true;step(.82,.7);sim.wheels[2].airborne=false;step(.8,.72,10);step(0,0)
assert.equal(cornerLoads(sim).length,1)
step(.83,-.52,50);assert.equal(cornerLoads(sim).length,1)
for(let lap=2;lap<=9;lap++){
  sim.lap=lap;sim.progress=(lap-1)*1000+100
  step(-.88,-.46,18);step(0,0)
}
assert.deepEqual(cornerLoads(sim).map(entry=>entry.lap),[9,8,7,6,5,4])
assert.ok(cornerLoads(sim).every(entry=>entry.station>100&&entry.station<101))
sim.resetSerial++;assert.deepEqual(cornerLoads(sim),[])
step(.77,.56,18);assert.equal(cornerLoads(sim).length,1)
sim.clock=0;assert.deepEqual(cornerLoads(sim),[])

// A peak can move within a bend. Compare both laps at the same gate.
sim.cornerReserve=resetReserve();sim.lap=1;sim.progress=199.5;sim.speed=30
step(0,0,12)
sim.lap=2;sim.progress=1199.5;sim.speed=36
step(0,0,2);step(.88,.57,18)
const first=cornerLoads(sim)[0]
assert.deepEqual(first.comparison,{station:200,current:36,reference:30})
first.comparison.reference=0
assert.equal(cornerLoads(sim)[0].comparison.reference,30)
sim.lap=4;sim.progress=3199.5;step(0,0,2);step(.88,.57,18)
assert.equal(cornerLoads(sim)[0].comparison,null)
sim.lap=5;sim.progress=4190;step(0,0);sim.progress=4200.1;step(.88,.57,18)
assert.equal(cornerLoads(sim)[0].comparison,null)
// A second crossing after reversing cannot fill a gate missed on first pass.
sim.reversing=true;sim.progress=4199;step(0,0)
sim.reversing=false;sim.progress=4199.5;step(0,0,2);step(.86,.42,18)
assert.equal(cornerLoads(sim)[0].comparison,null)
sim.lap=6;sim.progress=5199.5;step(0,0,2);step(.86,.42,18)
assert.equal(cornerLoads(sim)[0].comparison,null)
// Crossing the line backwards cannot create a fresh sector near lap end.
const previous=cornerLoads(sim)
sim.progress=4992;step(.83,.57,18)
assert.deepEqual(cornerLoads(sim),previous)

// The published sim.brake is updated later in tick(). The passed service
// value has to win even when a previous frame had exactly zero demand.
sim.cornerReserve=resetReserve();sim.brake=0;sim.lap=1;sim.progress=199.75;sim.speed=30
function capture(station,throttle,brake,loaded=false){
  sim.progress=station;sim.clock+=1/120;sim.throttle=throttle
  for(const w of sim.wheels)w.patchLateral=loaded?2500:0
  updateReserve(sim,1/120,brake)
}
capture(199.75,0,.8);capture(200.25,.2,.4)
sim.lap=2
capture(1199.75,.4,0);capture(1200.25,.8,.2,true)
for(let i=1;i<=18;i++)capture(1200.25+i*.25,.5,.3,true)
const record=cornerLoads(sim)[0]
assert.deepEqual(record.comparison,{station:200,current:30,reference:30,previousThrottle:10,throttle:60,previousBrake:60,brake:10})
assert.equal(record.pedals.peakBrake,.3)
sim.lap=3;capture(2199.75,NaN,0);capture(2200.25,.4,0,true)
for(let i=1;i<=18;i++)capture(2200.25+i*.25,.5,0,true)
assert.deepEqual(cornerLoads(sim)[0].comparison,{station:200,current:30,reference:30,previousBrake:10,brake:0})

// Race timing subtracts the part of the final step driven after crossing
// the finish line. This must not make the review look like a clock reset.
const beforeFinish=cornerLoads(sim)
sim.finished=true;sim.clock-=.007
assert.deepEqual(cornerLoads(sim),beforeFinish)
sim.clock-=.01;assert.deepEqual(cornerLoads(sim),[])
sim.finished=false;sim.clock+=.017
sim.cornerReserve=resetReserve();sim.lap=1
for(let i=0;i<=20;i++)capture(90+i/4,.4,.2,true)
const stopped=cornerLoads(sim)
assert.equal(stopped.length,1)
for(let i=0;i<45;i++)capture(95,.4,.2,true)
assert.deepEqual(cornerLoads(sim),stopped)
// A short retreat including a negative station may approach the same
// furthest point but cannot extend the previous section or bridge timing.
capture(-.5,.4,.2,true)
for(let i=0;i<=24;i++)capture(89+i/4,.4,.2,true)
assert.deepEqual(cornerLoads(sim),stopped)
for(let i=1;i<=20;i++)capture(95+i/4,.4,.2,true)
assert.equal(cornerLoads(sim).length,2)
assert.equal(cornerLoads(sim)[0].startStation,95.25)
// A peak after retreating may have a preceding first-pass gate on the old
// span. Exclude that speed and those pedals even when both arrays are full.
sim.cornerReserve=resetReserve()
for(let lap=1;lap<=2;lap++){
  sim.lap=lap
  for(let i=0;i<=12;i++)capture(1000*(lap-1)+99+i/4,.4,.2)
}
capture(1101,.4,.2)
for(let i=1;i<=22;i++)capture(1101+i/4,.4,.2,true)
assert.equal(cornerLoads(sim)[0].comparison,null)
