import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cabinFuelHint,observeRaceFuel,raceFuelEstimate,raceFuelHint,raceFuelReview} from '../race-fuel-range.js'

function race(){
  const sim={settings:{race:true,raceLaps:3},raceLaps:2,started:true,finished:false,
    path:{track:{length:1600}},clock:0,progress:0,resetSerial:0,fuel:{enabled:true,litres:20,used:0}}
  observeRaceFuel(sim)
  const move=(distance,burn)=>{
    sim.progress+=distance;sim.clock+=Math.max(.01,Math.abs(distance)/50)
    sim.fuel.used+=burn;sim.fuel.litres-=burn
    observeRaceFuel(sim)
  }
  return {sim,move}
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)

test('Quarter-lap warm-up, interpolation and objective race length',()=>{
  const {sim,move}=race()
  move(350,3.5)
  assert.equal(raceFuelEstimate(sim),undefined)
  move(100,1)
  const estimate=raceFuelEstimate(sim)
  assert.equal(estimate.samples,4)
  close(estimate.perLap,16);close(estimate.required,27.5);close(estimate.margin,-12)
  assert.match(raceFuelReview(sim),/余程需节油约 44%/)
  assert.match(raceFuelHint(sim,{percent:78,fraction:.775}),/预计缺油 12.0 L/)
  assert.equal(raceFuelHint(sim,{percent:0,fraction:.003,reserve:true}),'燃油 <1% · 低油量 · 预计缺油 12.0 L')
  assert.equal(raceFuelHint(sim,{percent:0,fraction:0,empty:true}),'燃油 0% · 油箱已空')
})
test('The remaining circuit uses its own historical fuel costs and updates one bin at a time',()=>{
  const {sim,move}=race()
  move(800,8);move(800,4)
  close(raceFuelEstimate(sim).perLap,12)
  move(850,2.125)
  const estimate=raceFuelEstimate(sim)
  close(estimate.perLap,6);close(estimate.required,3.75)
  assert.match(raceFuelReview(sim),/预计冲线剩余 2.1 L/)
  sim.finished=true
  assert.doesNotMatch(raceFuelReview(sim),/还需|预计缺油|冲线剩余/)
})
test('A clipped finish clock still records the final lap at very high speed',()=>{
  const {sim,move}=race()
  sim.raceLaps=1
  move(1599.99,7.99995)
  sim.progress=1601.2;sim.clock+=.00007;sim.finished=true;sim.fuel.used=8.006;sim.fuel.litres=11.994
  observeRaceFuel(sim)
  assert.match(raceFuelReview(sim),/第 1 圈 8.00 L/)
})
test('Stationary fuel consumption belongs to the next forward crossing',()=>{
  const {sim,move}=race()
  move(300,1.5);move(0,.25);move(-.1,0);move(100.1,.5)
  close(raceFuelEstimate(sim).perLap,9)
})
test('Reverse, resets, refuelling, clock rewinds, track changes and missing data restart the estimate',()=>{
  for(const change of [s=>s.reversing=true,s=>s.resetSerial++,s=>s.fuel.litres+=2,s=>s.clock=0,
    s=>s.progress-=3,s=>s.path.track={length:1600},s=>s.fuel.used=NaN,s=>s.progress+=200]){
    const {sim,move}=race()
    move(400,2);assert.ok(raceFuelEstimate(sim));change(sim);observeRaceFuel(sim)
    assert.equal(raceFuelEstimate(sim),undefined)
  }
  const {sim,move}=race()
  move(400,2);sim.settings.race=false;observeRaceFuel(sim)
  assert.equal(raceFuelReview(sim),'')
  sim.fuel=null;observeRaceFuel(sim);assert.equal(raceFuelHint(sim,null),'')
})


test('The first moving step retains the grid crossing, excluding countdown fuel',()=>{
  const source=race().sim
  const sim={...source,clock:.01,progress:.2,fuel:{enabled:true,litres:19.9,used:.102,capacity:20}}
  observeRaceFuel(sim,0,.1)
  sim.clock=9;sim.progress=400;sim.fuel.used=4.1;sim.fuel.litres=15.9
  observeRaceFuel(sim)
  close(raceFuelEstimate(sim).perLap,16)
})

test('Cabin reminders are short, repeat on simulation time and escalate immediately',()=>{
  const {sim,move}=race()
  const tank={fraction:.8,percent:80,litres:16}
  sim.fuel.capacity=20
  move(400,4)
  assert.match(cabinFuelHint(sim,tank),/预计缺油 12.0 L/)
  move(0,0);assert.match(cabinFuelHint(sim,tank),/预计缺油/)
  sim.clock+=3;observeRaceFuel(sim)
  assert.equal(cabinFuelHint(sim,tank),'')
  sim.clock+=27;observeRaceFuel(sim)
  assert.match(cabinFuelHint(sim,tank),/预计缺油/)
  sim.clock+=4;observeRaceFuel(sim)
  assert.equal(cabinFuelHint(sim,tank),'')
  move(0,16)
  assert.equal(cabinFuelHint(sim,{empty:true}),'油箱已空')
  sim.finished=true;assert.equal(cabinFuelHint(sim,{empty:true}),'')
})


test('Count only completed laps and interpolate consumption across the timing line',()=>{
  const {sim,move}=race()
  move(1550,7.75);move(100,.5)
  assert.match(raceFuelReview(sim),/第 1 圈 8.00 L/)
  move(1500,6);move(100,.4)
  sim.finished=true
  assert.match(raceFuelReview(sim),/第 2 圈 6.45 L，比上一圈少用 1.55 L/)
  assert.doesNotMatch(raceFuelReview(sim),/滚动估算/)
})
test('A recovery gap cannot turn a partial lap into a fuel saving',()=>{
  const {sim,move}=race()
  sim.raceLaps=3
  move(1600,5);move(400,1)
  sim.resetSerial++;observeRaceFuel(sim)
  move(1200,2);assert.match(raceFuelReview(sim),/第 1 圈 5.00 L/)
  move(1600,4)
  assert.match(raceFuelReview(sim),/第 3 圈 4.00 L/)
  assert.doesNotMatch(raceFuelReview(sim),/上一圈/)
  sim.clock=0;sim.progress=0;observeRaceFuel(sim)
  assert.doesNotMatch(raceFuelReview(sim),/第 3 圈/)
})

test('Completed laps survive reversing in the same race but never cross into another event',()=>{
  for(const change of [s=>s.path.track={length:1600},s=>s.path.track.length=1700,s=>s.car={},
    s=>s.fuel={...s.fuel},s=>s.clock-=.01,s=>s.fuel.used-=.02]){
    const {sim,move}=race()
    move(1600,5);move(100,.5)
    sim.reversing=true;move(-25,.1)
    assert.match(raceFuelReview(sim),/第 1 圈 5.00 L/)
    assert.equal(raceFuelEstimate(sim),undefined)
    sim.reversing=false;change(sim)
    assert.doesNotMatch(raceFuelReview(sim),/第 1 圈/)
    observeRaceFuel(sim)
    assert.doesNotMatch(raceFuelReview(sim),/第 1 圈/)
  }
  const {sim,move}=race()
  move(1600,5);sim.reversing=true;move(-50,.1)
  sim.reversing=false;move(100,.2)
  assert.match(raceFuelReview(sim),/第 1 圈 5.00 L/)
  assert.equal(raceFuelEstimate(sim),undefined)
})
