import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

async function source(name){
  const {outputFiles}=await build({entryPoints:[fileURLToPath(new URL(name,import.meta.url))],bundle:true,write:false,format:'esm'})
  return import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
}
const {createGhostRecorder,ghostContext,ghostEngineRules}=await source('./lap-ghost.ts')
const {createLapCoach}=await source('./lap-coach.ts')
const length=100,recorder=createGhostRecorder(length),coach=createLapCoach(length,[])
const sample=(tick,lap=1)=>{
  const t=tick/120,yaw=t<1?Math.PI-.02:-Math.PI+.02
  const x=t<1?t*25:t<2?25:(t-1)*25
  return {time:t,lap,started:true,finished:false,valid:true,last:0,lastValid:true,progress:(lap-1)*length+x,
    x,y:t*.1,z:-t,yaw,speed:25,steer:.03,brake:0,throttle:1,pitch:0,roll:0,heave:0,spin:t*10,trim:0,airbrake:0,
    resetSerial:1,road:{grade:.01,bank:.03,yaw,width:7}}
}
const run=(lap,valid=true)=>{
  for(let tick=0;tick<600;tick++){
    const s=sample(tick,lap)
    if(!valid&&tick>240){s.valid=false;s.resetSerial=2}
    coach.observe(s);recorder.observe(s)
  }
  const closing={...sample(600,lap),lap:lap+1,time:0,last:5,lastValid:valid}
  const updated=coach.finish(closing,valid)
  recorder.finish(closing,updated)
  return updated
}
const standing=run(1)
assert.equal(standing.standing,true)
assert.equal(coach.liveReference(sample(0,2)),undefined,'standing and rolling references stay separate')
assert.equal(recorder.sample(standing,1.5).x,25,'stationary time remains in the recording')
assert.ok(Math.abs(Math.abs(recorder.sample(standing,59/60).yaw)-Math.PI)<1e-5,'yaw wraps along the short arc')
assert.equal(recorder.sample(standing,5).x,100)
assert.equal(recorder.sample(standing,5.1),undefined)
assert.equal(recorder.sample(standing,-1),undefined)
assert.equal(recorder.sample({...standing},1),undefined,'a stale or superseded reference must not play')
const rolling=run(2)
assert.equal(coach.liveReference(sample(0,3)),rolling)
assert.ok(Math.abs(recorder.sample(rolling,.05).x-1.25)<1e-5,'interpolation follows the time axis')
assert.equal(run(3,false),undefined)
assert.equal(recorder.sample(rolling,1.5).x,25,'an invalid lap leaves the existing replay intact')
assert.equal(recorder.sample(standing,1.5).x,25,'separate references retain independent storage')

const payload=recorder.exportTape(standing,'same-context')
const fresh=createGhostRecorder(length)
assert.equal(fresh.importTape(payload,'other-context'),undefined)
const loaded=fresh.importTape(payload,'same-context')
assert.equal(loaded.seconds,5)
assert.equal(loaded.standing,true)
assert.equal(fresh.sample(loaded,1.5,true).x,25)
assert.equal(fresh.sample(loaded,1.5),undefined,'file replays are never eligible for personal best')
assert.equal(fresh.exportTape(loaded,'same-context'),undefined)
for(const modify of [p=>p.version=2,p=>p.frames.splice(0,1),p=>p.frames[0]=1,p=>p.frames[18]=0,
  p=>p.frames[36]=null,p=>p.frames[2]=1e13,p=>p.seconds=3,p=>p.number=-1,p=>p.standing=null]){
  const packet=JSON.parse(payload)
  modify(packet)
  assert.equal(fresh.importTape(JSON.stringify(packet),'same-context'),undefined)
  assert.equal(fresh.sample(loaded,1.5,true).x,25,'invalid import preserves prior tape')
}
const loadedRolling=fresh.importTape(recorder.exportTape(rolling,'same-context'),'same-context')
assert.equal(loadedRolling.standing,false)
assert.equal(fresh.sample(loaded,1.5,true),undefined)
assert.ok(Math.abs(fresh.sample(loadedRolling,.05,true).x-1.25)<1e-5)

const legacyContext=['IT',length,37,false,true,true,true,{}]
const oldFormat=JSON.stringify(legacyContext)
const oldTape=recorder.exportTape(standing,oldFormat)
const fuel={fuelSimulation:true},cooling={engineThermalSimulation:true},both={...fuel,...cooling}
const context=(cylinders,settings)=>ghostContext(legacyContext,ghostEngineRules(cylinders,settings))
assert.equal(context(6,{}),oldFormat)
assert.equal(context(0,both),oldFormat)
assert.ok(fresh.importTape(oldTape,context(6,{})))
const contexts=[fuel,cooling,both].map(settings=>context(6,settings))
assert.equal(new Set(contexts).size,3)
for(const rules of contexts){
  assert.equal(fresh.importTape(oldTape,rules),undefined)
  const tape=recorder.exportTape(standing,rules)
  assert.equal(fresh.importTape(tape,oldFormat),undefined)
  assert.ok(fresh.importTape(tape,rules))
}

const closing=(lap,last=5)=>({...sample(600,lap),lap:lap+1,time:0,last})
const reference=(lap,seconds=5)=>({number:lap,standing:lap===1,seconds})
const contextKey='recording-validation'
{
  const ghost=createGhostRecorder(length)
  for(let tick=0;tick<600;tick++)ghost.observe(sample(tick))
  ghost.observe({...sample(600),progress:99.99999,x:99.99999})
  const elapsed=5+1e-8,ref=reference(1,elapsed)
  ghost.finish(closing(1,elapsed),ref)
  const exported=ghost.exportTape(ref,contextKey)
  assert.ok(exported,'a sub-Float32 interval before the finish must not discard the recording')
  const receiver=createGhostRecorder(length),loaded=receiver.importTape(exported,contextKey)
  assert.equal(loaded.seconds,elapsed,'preserve the official lap time')
  assert.equal(receiver.sample(loaded,elapsed,true).x,100,'the crossing replaces the coincident sample')
}
for(const [label,record,last,seconds] of [
  ['missing samples',(ghost,tick)=>{if(tick<120||tick>=160)ghost.observe(sample(tick))},5,5],
  ['non-finite wheel pose',(ghost,tick)=>ghost.observe({...sample(tick),spin:tick===120?NaN:0}),5,5],
  ['out-of-range road pose',(ghost,tick)=>{
    const pose=sample(tick)
    if(tick===120)pose.road.bank=1e10
    ghost.observe(pose)
  },5,5],
  ['out-of-range progress',(ghost,tick)=>ghost.observe({...sample(tick),progress:tick===120?150:0}),5,5],
  ['non-finite clock',(ghost,tick)=>ghost.observe({...sample(tick),time:tick===120?NaN:tick/120}),5,5],
  ['mismatched crossing time',(ghost,tick)=>ghost.observe(sample(tick)),5,5.01],
  ['crossing over the duration limit',(ghost,tick)=>ghost.observe(sample(tick)),1200.01,1200.01]
]){
  const ghost=createGhostRecorder(length), ref=reference(1,seconds)
  for(let tick=0;tick<600;tick++)record(ghost,tick)
  ghost.finish(closing(1,last),ref)
  assert.equal(ghost.sample(ref,1),undefined,label)
  assert.equal(ghost.exportTape(ref,contextKey),undefined,label)

  for(let tick=0;tick<600;tick++)ghost.observe(sample(tick,2))
  const next=reference(2)
  ghost.finish(closing(2),next)
  const file=ghost.exportTape(next,contextKey)
  assert.ok(file,label+' must not block the next lap')
  const receiver=createGhostRecorder(length), imported=receiver.importTape(file,contextKey)
  assert.ok(imported,label+' must not prevent exporting a reloadable file')
  assert.equal(receiver.sample(imported,5,true).x,100)
}
