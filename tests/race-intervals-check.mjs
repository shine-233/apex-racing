import assert from 'node:assert/strict'
import {recordRaceIntervals,raceInterval,nearestRaceInterval,nearbyRaceIntervals,raceIntervalText} from '../race-intervals.js'
const step=.025
function race(progress=83,rivalBefore=77,rivalAfter=83){
  const rival={previousDistance:rivalBefore,distance:rivalAfter,finished:false}
  const sim={path:{track:{length:800}},settings:{race:true},started:true,finished:false,resetSerial:0,clock:1+step,progress,rivals:[rival],reversing:false}
  return {sim,rival}
}
{
  const {sim,rival}=race()
  recordRaceIntervals(sim,77,step)
  assert.equal(raceInterval(sim,rival),0,'equal time at a crossed forward timing point shows zero gap')
  assert.equal(nearestRaceInterval(sim),0)
}
{
  const {sim,rival}=race(81,77,83)
  recordRaceIntervals(sim,75,step)
  assert.ok(Math.abs(raceInterval(sim,rival)-step*(5/6-.5))<1e-10,'crossing times interpolate inside a valid fixed step')
  assert.equal(raceIntervalText(-.054),'−0.1 s')
  assert.equal(raceIntervalText(.05),'+0.1 s')
  assert.equal(raceIntervalText(0),'0.0 s')
}
{
  const {sim,rival}=race(92,70,92)
  recordRaceIntervals(sim,72,step)
  assert.equal(raceInterval(sim,rival),undefined,'an abnormally large segment is not interpolated')
}
{
  const {sim,rival}=race()
  recordRaceIntervals(sim,77,step)
  sim.resetSerial++
  sim.clock+=step
  sim.progress=100
  rival.previousDistance=83;rival.distance=100
  recordRaceIntervals(sim,83,step)
  assert.equal(raceInterval(sim,rival),undefined,'reset invalidates the old player sample')
}
{
  const {sim,rival}=race()
  recordRaceIntervals(sim,77,step)
  sim.clock=20
  assert.equal(raceInterval(sim,rival),undefined,'old timing samples expire')
  sim.clock=1+step
  sim.reversing=true
  assert.equal(raceInterval(sim,rival),undefined,'reverse motion hides timing')
}
{
  const {sim,rival}=race()
  recordRaceIntervals(sim,77,step)
  rival.finished=true
  assert.equal(raceInterval(sim,rival),undefined,'finished rivals are not presented as live intervals')
}
{
  const {sim,rival}=race()
  recordRaceIntervals(sim,77,step)
  sim.clock+=step
  sim.progress=200;rival.previousDistance=84;rival.distance=200
  recordRaceIntervals(sim,84,step)
  assert.equal(raceInterval(sim,rival),undefined,'a recovery jump clears both affected live samples')
}
{
  const {sim,rival}=race()
  recordRaceIntervals(sim,77,step)
  sim.reversing=true;sim.clock+=step
  sim.progress=77;rival.previousDistance=83;rival.distance=77
  recordRaceIntervals(sim,83,step)
  assert.equal(raceInterval(sim,rival),undefined,'reverse travel clears old crossing samples')
  sim.reversing=false;sim.clock+=step
  sim.progress=83;rival.previousDistance=77;rival.distance=83
  recordRaceIntervals(sim,77,step)
  assert.equal(raceInterval(sim,rival),undefined,'recrossing the same marker does not publish a new race interval')
  for(let distance=83;distance<160;distance+=6){
    sim.clock+=step
    sim.progress=distance+6;rival.previousDistance=distance;rival.distance=sim.progress
    recordRaceIntervals(sim,distance,step)
  }
  assert.equal(raceInterval(sim,rival),0,'the next shared forward marker restores timing')
}
for(const backing of ['player','rival']){
  const {sim,rival}=race()
  const advance=(player,opponent)=>{
    const before=sim.progress
    sim.progress=player
    rival.previousDistance=rival.distance;rival.distance=opponent
    sim.clock+=step
    recordRaceIntervals(sim,before,step)
  }
  recordRaceIntervals(sim,77,step)
  const retreat=position=>advance(backing==='player'?position:83,backing==='rival'?position:83)
  retreat(82.97)
  assert.equal(raceInterval(sim,rival),0,backing+' tolerates a single sub-threshold correction')
  retreat(82.94)
  assert.equal(raceInterval(sim,rival),undefined,backing+' accumulated reverse motion invalidates old timing')
  advance(83,83)
  assert.equal(raceInterval(sim,rival),undefined,backing+' recovery to the same progress does not restore old timing')
  for(let position=88;position<=163;position+=5)advance(position,position)
  assert.equal(raceInterval(sim,rival),0,backing+' resumes timing at the next shared forward marker')
}
{
  const {sim,rival}=race()
  recordRaceIntervals(sim,77,step)
  const clock=sim.clock
  sim.clock=0
  assert.equal(raceInterval(sim,rival),undefined,'a rewound clock cannot display the previous gap')
  sim.clock=clock+step
  assert.equal(nearestRaceInterval(sim),undefined,'a frame without a completed sample does not display an old gap')
  sim.clock=clock
  sim.path.track={length:800}
  assert.equal(raceInterval(sim,rival),undefined,'a same-length track change immediately drops the old gap')
  sim.clock+=step
  sim.progress=163;rival.previousDistance=157;rival.distance=163
  recordRaceIntervals(sim,157,step)
  assert.equal(raceInterval(sim,rival),0,'a new track starts independent timing at its next common marker')
  sim.started=false
  assert.equal(nearestRaceInterval(sim),undefined,'the starting grid hides live intervals')
  recordRaceIntervals(sim,163,step)
  sim.started=true
  assert.equal(raceInterval(sim,rival),undefined,'an observed inactive race discards its timing samples')
}
{
  const {sim}=race(82,77,83)
  const behind={previousDistance:76,distance:81,finished:false}
  sim.rivals.push(behind)
  recordRaceIntervals(sim,77,step)
  assert.equal(nearbyRaceIntervals(sim),' · 前车 0.0 s · 后车 0.0 s')
  const closer={distance:82.5,finished:false}
  sim.rivals.push(closer)
  assert.equal(nearbyRaceIntervals(sim),' · 后车 0.0 s','a missing sample does not substitute a more distant rival')
  assert.equal(nearbyRaceIntervals(sim,true,true),'','avoid attributing another interval to the nearest car')
  closer.finished=true
  assert.equal(nearbyRaceIntervals(sim),' · 前车 0.0 s · 后车 0.0 s','an already finished rival is excluded')
  sim.reversing=true
  assert.equal(nearbyRaceIntervals(sim),'')
}
{
  const {sim}=race()
  recordRaceIntervals(sim,77,step)
  assert.equal(nearbyRaceIntervals(sim),' · 并排 0.0 s')
  sim.finished=true
  assert.equal(nearbyRaceIntervals(sim),'')
}
// Thirty metres of separation or less throughout this first-lap chase.
function chase(frontSpeed,rearSpeed){
  const {sim,rival:front}=race(60,76,76)
  const rear={previousDistance:44,distance:44,finished:false}
  sim.rivals.push(rear)
  sim.clock=0
  function advance(progress,a,b){
    const before=sim.progress
    sim.clock+=step
    sim.progress=progress
    front.previousDistance=front.distance;front.distance=a
    rear.previousDistance=rear.distance;rear.distance=b
    recordRaceIntervals(sim,before,step)
  }
  for(let i=1;i<=440;i++){
    const t=i*step
    advance(60+20*t,76+frontSpeed*t,44+rearSpeed*t)
    if(i===280)assert.doesNotMatch(nearbyRaceIntervals(sim),/时差/,'two markers provide only one split')
  }
  return {sim,front,rear,advance}
}
{
  const {sim,front,advance}=chase(19,19)
  assert.equal(nearbyRaceIntervals(sim),' · 前车 +0.4 s（时差缩小） · 后车 −1.3 s（时差扩大）')
  assert.equal(nearbyRaceIntervals(sim,true),' · 前车 +0.4 s↓ · 后车 −1.3 s↑')
  assert.equal(nearbyRaceIntervals(sim,true,true),'前 +0.4s↓')
  advance(286,285.5,253.5)
  advance(286.5,287,254)
  assert.equal(raceInterval(sim,front),undefined,'passing twice within one sector invalidates its old order')
  assert.equal(nearbyRaceIntervals(sim,true),' · 后车 −1.3 s↑','the other rival keeps independent timing')
}
{
  const {sim,front,rear,advance}=chase(21,21)
  assert.equal(nearbyRaceIntervals(sim,true),' · 前车 +1.2 s↑ · 后车 −0.3 s↓')
  assert.equal(nearbyRaceIntervals(sim,true,true),'后 −0.3s↓')
  sim.rivals=[rear]
  advance(280.5,307.5,275.5)
  sim.rivals=[front,rear]
  advance(281,308,276)
  assert.equal(raceInterval(sim,front),undefined,'missing ticks invalidate timing even after a plausible return')
  assert.equal(nearbyRaceIntervals(sim,true),' · 后车 −0.3 s↓')
  sim.resetSerial++
  assert.equal(nearbyRaceIntervals(sim),'')
}
assert.equal(nearbyRaceIntervals(chase(20,20).sim,true),' · 前车 +0.8 s · 后车 −0.8 s','constant gaps stay quiet')
assert.doesNotMatch(nearbyRaceIntervals(chase(20.1,19.9).sim,true),/[↓↑]/,'very small changes stay quiet')
console.log('Race intervals passed')
