import assert from 'node:assert/strict'
import {beginPedals,samplePedals,pedalSummary,describePedals} from '../corner-pedals.js'
for(const hz of [60,120,240]){
  const state=beginPedals()
  let sample=0
  function period(seconds,brake,throttle,assistBrake=0){
    for(let j=0;j<Math.round(seconds*hz);j++)samplePedals(state,{brake,throttle,assistBrake},100+20*sample++/hz,1/hz)
  }
  period(.1,.55,0,.55)
  assert.equal(pedalSummary(state),null)
  period(.1,0,0)
  period(.2,0,.7)
  const summary=pedalSummary(state)
  assert.equal(summary.releaseStation,102)
  assert.equal(summary.driveStation,104)
  assert.match(describePedals(summary),/带刹 0.10 s.*最高 55%.*辅助制动介入 0.10 s.*首次松刹 102 m.*滑行 0.10 s.*重新给油 104 m/)
  period(.1,.8,0);period(.1,0,.55)
  assert.equal(pedalSummary(state).releaseStation,102)
  assert.equal(pedalSummary(state).driveStation,104)
  assert.equal(summary.peakBrake,.55)
}
for(const fault of [{brake:NaN},{throttle:Infinity},{handTravel:.2}]){
  const state=beginPedals()
  for(let i=0;i<10;i++)samplePedals(state,{brake:.7,throttle:0},100,1/120)
  samplePedals(state,{brake:0,throttle:0,...fault},101,1/120)
  for(let i=0;i<20;i++)samplePedals(state,{brake:0,throttle:.6},102,1/120)
  const summary=pedalSummary(state)
  assert.equal(summary.releaseStation,undefined)
  assert.equal(summary.driveStation,undefined)
}
