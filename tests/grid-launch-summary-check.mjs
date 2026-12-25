import assert from 'node:assert/strict'
import {GridStart,gridLaunchSummary,gridLaunchRecord} from '../grid-start.js'

const zero={throttle:0,brake:0},brake={throttle:0,brake:1},go={throttle:1,brake:0}
const dt=1/120
function release(input){
  const sim={settings:{sound:false},holdGrid(){},releaseGrid(){},tick(){}}
  const grid=new GridStart(sim,undefined,()=>0)
  grid.step(brake,dt)
  assert.equal(gridLaunchSummary(sim),'')
  for(let step=0;step<600&&!grid.released;step++)grid.step(input,dt)
  assert.equal(grid.released,true)
  return {sim,grid}
}

const held=release(go)
assert.equal(gridLaunchSummary(held.sim),'灯灭时已预踩油门')
held.grid.dispose()
assert.equal(gridLaunchSummary(held.sim),'')

const response=release(zero)
for(let step=1;step<24;step++)response.grid.step(zero,dt)
response.grid.step(go,dt)
assert.equal(gridLaunchSummary(response.sim),'灯灭后 0.200 秒首次踩下油门')

const missed=release(zero)
for(let step=1;step<600;step++)missed.grid.step(zero,dt)
assert.equal(gridLaunchRecord(missed.sim).kind,'missed','close the window at 5 seconds without an extra step')
missed.grid.step(go,dt)
assert.equal(gridLaunchSummary(missed.sim),'灯灭后 5 秒内未踩下油门')

for(const change of [{resetSerial:2},{reversing:true},{finished:true},{speed:-1}]){
  const {grid,sim}=release(zero)
  let ticks=0
  sim.tick=()=>ticks++
  Object.assign(sim,change)
  grid.step(go,dt)
  assert.equal(ticks,1,'cutting telemetry must not skip a simulation step')
  assert.equal(gridLaunchRecord(sim).kind,'interrupted')
  assert.equal(gridLaunchRecord(sim).seconds,undefined)
  assert.equal(gridLaunchSummary(sim),'油门反应计时中断')
  Object.assign(sim,{resetSerial:undefined,reversing:false,finished:false,speed:0})
  grid.step(go,dt)
  assert.equal(gridLaunchRecord(sim).kind,'interrupted','a new recovery does not revive the launch')
}
{
  const {grid,sim}=release(zero)
  sim.tick=()=>{sim.reversing=true}
  grid.step(zero,dt)
  sim.reversing=false
  grid.step(go,dt)
  assert.equal(gridLaunchRecord(sim).kind,'interrupted','reverse during the preceding step has already ended timing')
}

function launchRun(rate,delay=0,wheels){
  const step=1/rate
  const sim={settings:{sound:false},speed:0,resetSerial:1,steps:0,wheels,holdGrid(){},releaseGrid(){},
    tick(dt,input){this.steps++;this.speed+=dt*9*input.throttle}}
  const grid=new GridStart(sim,undefined,()=>0)
  grid.step(brake,step)
  for(let i=0;i<rate*6&&!grid.released;i++)grid.step(delay?zero:go,step)
  assert.equal(sim.steps,1,'release step is counted once')
  for(let i=1;i<delay*rate;i++)grid.driveStep(zero,step)
  const run=seconds=>{for(let i=0;i<seconds*rate;i++)grid.driveStep(go,step)}
  return {sim,grid,run}
}
for(const rate of [60,120,240])for(const delay of [0,.2]){
  const {sim,grid,run}=launchRun(rate,delay)
  run(2)
  assert.match(gridLaunchSummary(sim),/灯灭至 60 km\/h 用时/)
  const first=gridLaunchRecord(sim)
  assert.ok(Math.abs(first.to1-delay-1/3.6/9)<1e-8)
  assert.equal(first.brakeRelease,undefined,'no brake was held at release')
  assert.ok(Math.abs(first.to60-delay-60/3.6/9)<1e-8)
  assert.equal(first.to100,undefined)
  assert.equal(first.kind,delay?'response':'held')
  run(2)
  const full=gridLaunchRecord(sim)
  assert.ok(Math.abs(full.to100-delay-100/3.6/9)<1e-8)
  assert.equal(full.to60,first.to60)
  assert.match(gridLaunchSummary(sim),/灯灭至 100 km\/h 用时/)
  run(1)
  assert.deepEqual(gridLaunchRecord(sim),full)
  grid.dispose()
  assert.equal(gridLaunchRecord(sim),null)
}
for(const change of [{resetSerial:2},{reversing:true},{speed:-2},{speed:NaN}]){
  const {sim,run}=launchRun(120)
  run(2)
  Object.assign(sim,change)
  run(1)
  sim.reversing=false;sim.speed=20
  run(3)
  const record=gridLaunchRecord(sim)
  assert.ok(record.to60>0)
  assert.equal(record.to100,undefined,'an interrupted run preserves only prior crossings')
}
{
  const {grid,sim,run}=launchRun(120)
  for(let i=0;i<120*15;i++)grid.driveStep(zero,dt)
  run(4)
  assert.equal(gridLaunchRecord(sim).to60,undefined,'later straights do not count')
}

function launchWheels(){
  return Array.from({length:4},()=>({load:3000,hubSpeed:12,rimSpeed:12,shaftForce:1500,tc:false}))
}
for(const rate of [60,120,240]){
  const wheels=launchWheels()
  for(const wheel of wheels){wheel.rimSpeed=16;wheel.tc=true}
  const {sim,run}=launchRun(rate,0,wheels)
  run(1)
  assert.equal(gridLaunchRecord(sim).spin60,undefined,'do not publish an incomplete interval')
  run(3)
  const record=gridLaunchRecord(sim)
  assert.ok(Math.abs(record.spin60-record.to60)<1e-8,'four wheels and the interpolated final step count once')
  assert.ok(Math.abs(record.tc60-record.to60)<1e-8)
  assert.match(gridLaunchSummary(sim),/空转 1.85 秒，牵引力控制介入 1.85 秒/)
}
{
  const wheels=launchWheels()
  Object.assign(wheels[0],{airborne:true,rimSpeed:90,tc:true})
  Object.assign(wheels[1],{shaftForce:0,rimSpeed:90})
  Object.assign(wheels[2],{rimSpeed:0})
  Object.assign(wheels[3],{hubSpeed:0,rimSpeed:1})
  const {sim,run}=launchRun(120,0,wheels)
  run(3)
  assert.equal(gridLaunchRecord(sim).spin60,0,'airborne, free rolling, braking and low-speed jitter do not count')
  assert.equal(gridLaunchRecord(sim).tc60,0)
}
{
  const wheels=launchWheels()
  const {sim,run}=launchRun(120,0,wheels)
  wheels[2].rimSpeed=NaN
  run(1)
  wheels[2].rimSpeed=20
  run(2)
  assert.ok(gridLaunchRecord(sim).to60>0)
  assert.equal(gridLaunchRecord(sim).spin60,undefined,'missing telemetry must not look like zero slip')
}

// Separate a preloaded throttle, a brake still held at the signal and
// the first wheel-driven movement. The left paddle is not itself a shift.
for(const variator of [false,true]){
  const sim={settings:{sound:false},setup:{variator},speed:0,gear:1,steps:0,
    holdGrid(){},releaseGrid(){},tick(step,input){
      if(input.brake<=.12)this.speed+=step*10
      this.steps++
      if(this.steps===150)this.gear=2
      if(this.steps===270)this.gear=3
    }}
  const grid=new GridStart(sim,undefined,()=>0)
  for(let i=0;i<600&&!grid.released;i++)grid.step({throttle:1,brake:1},dt)
  for(let i=1;i<30;i++)grid.step({throttle:1,brake:.121},dt)
  grid.step({throttle:1,brake:.12},dt)
  for(let i=31;i<120;i++)grid.step({...go,paddle:{direction:1}},dt)
  const early=gridLaunchRecord(sim)
  assert.ok(Math.abs(early.brakeRelease-.25)<1e-8)
  assert.ok(Math.abs(early.to1-.25-1/36)<1e-8)
  assert.equal(early.upshift,undefined)
  for(let i=120;i<350;i++)grid.step(go,dt)
  const record=gridLaunchRecord(sim)
  assert.equal(record.kind,'held')
  assert.match(gridLaunchSummary(sim),/灯灭后 0.250 秒松刹车/)
  if(variator){assert.equal(record.upshift,undefined);assert.equal(record.upshiftSpeed,undefined)}
  else{
    assert.ok(Math.abs(record.upshift-1.25)<1e-8)
    assert.ok(Math.abs(record.upshiftSpeed-36)<1e-8)
  }
}
