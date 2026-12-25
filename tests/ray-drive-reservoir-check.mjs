import {test} from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {driveLightWorker} from '../ray-drive-light-worker.js'
import {driveHierarchy} from '../ray-drive-bvh.js'

const floor={vertices:[-20,0,-20,20,0,-20,20,0,20,-20,0,-20,20,0,20,-20,0,20],tint:[1,1,1]}
const lamps=(count,rgb=[.15,.15,.15])=>Array.from({length:count},(_,i)=>({key:'fixture:'+i,position:[0,3,0],rgb,range:18}))
function thread(){
  let result
  const host={postMessage(data){result=data}}
  runInNewContext('('+driveLightWorker.toString()+')('+driveHierarchy.toString()+',self)',{self:host})
  return (emitters,extra={})=>{
    host.onmessage({data:{cars:[],road:[floor],light:[0,1,0,0,0,0,0],span:[.95,1.4,2.3],samples:48,emitters,...extra}})
    return result
  }
}
const rgb=frame=>Array.from(frame.output).filter((_,i)=>i%4!==3)

test('dense driving lamps reuse winners without changing equal-light energy or the visibility budget',()=>{
  const run=thread(),reference=thread(),pool=lamps(12)
  for(let i=0;i<5;i++){
    const frame=run(pool),exact=reference(lamps(1,[1.8,1.8,1.8]))
    assert.ok(frame.spatialReuse>0)
    assert.equal(frame.temporalReuse>0,i>0)
    assert.equal(frame.rays,18*48+frame.emitterRays)
    assert.equal(frame.emitterCandidates,5*frame.emitterRays)
    assert.equal(frame.emitterRays,exact.emitterRays)
    assert.ok(rgb(frame).some(v=>v>.01))
    assert.ok(rgb(frame).every((v,j)=>Math.abs(v-rgb(exact)[j])<1e-6))
    pool.reverse()
  }
})

test('new beam, shadow, fixture or cut cannot resurrect stored radiance',()=>{
  const run=thread(),pool=lamps(10,[.2,0,0])
  run(pool)
  const green=run(lamps(10,[0,.25,0]))
  assert.ok(green.temporalReuse>0)
  assert.ok(rgb(green).every((v,i)=>i%3===1||v===0))
  assert.ok(rgb(green).some(v=>v>0))
  const roof={...floor,vertices:floor.vertices.map((v,i)=>i%3===1?2:v)}
  const shadow=run(pool,{road:[floor,roof]})
  assert.ok(shadow.emitterBlocked>0)
  assert.ok(rgb(shadow).every(v=>v===0))
  run(pool)
  const beam=run(pool.map(l=>({...l,axis:[0,1,0],inner:.95,outer:.85})))
  assert.equal(beam.emitterRays,0)
  assert.ok(rgb(beam).every(v=>v===0))
  run(pool)
  assert.equal(run(pool.map(l=>({...l,key:'replacement-'+l.key}))).temporalReuse,0)
  assert.equal(run(pool,{reset:true}).temporalReuse,0)
  assert.equal(run(pool,{retention:0}).temporalReuse,0)
  assert.equal(run([]).emitterCandidates,0)
  assert.equal(run(pool).temporalReuse,0)
  assert.equal(run(lamps(4)).spatialReuse,0)
  assert.equal(run(pool.map(l=>({...l,key:'duplicate'}))).temporalReuse,0)
})

test('carried candidates do not overweight a previously bright lamp',()=>{
  const run=thread(),exact=thread(),pool=lamps(10)
  let measured=[0,0,0],expected=0
  for(let i=0;i<48;i++){
    const next=pool.map((l,j)=>({...l,rgb:[j===i%10 ? .45:0,j===i%10?0:.05,.01]}))
    const frame=run(next),reference=exact(lamps(1,[.45,.45,.1]))
    for(const [j,v] of rgb(frame).entries())measured[j%3]+=v
    expected+=rgb(reference).reduce((sum,v,j)=>sum+(j%3===0?v:0),0)
  }
  for(const [j,k] of [1,1,.1/.45].entries())assert.ok(Math.abs(measured[j]/expected-k)<.05)
})

