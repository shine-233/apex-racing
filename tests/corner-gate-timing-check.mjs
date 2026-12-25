import assert from 'node:assert/strict'
import {observeCornerLoad,cornerLoads,cornerLoadReview} from '../corner-load-review.js'
import {describeGateTime} from '../corner-gate-timing.js'
const drive=(gap,rate=120)=>{
  const sim={clock:0,started:true,cornerReserve:{},path:{track:{length:1000}},progress:0,resetSerial:0}
  for(const lap of [1,2]){
    sim.lap=lap;sim.speed=lap===1?20:25
    const samples=Math.ceil(27*rate/sim.speed)
    for(let i=0;i<=samples;i++){
      const x=98+i*sim.speed/rate
      sim.clock+=1/rate
      sim.progress=(lap-1)*1000+x
      if(gap===lap&&i===Math.floor(11*rate/sim.speed))continue
      const load=x>100&&x<124
      observeCornerLoad(sim,1/rate,load?.86:0,load?.48:0)
    }
  }
  return sim
}
for(const rate of [60,120,240]){
  const sim=drive(0,rate)
  const [entry,first]=cornerLoads(sim)
  assert.equal(first.interval,undefined)
  assert.equal(entry.interval.start,102);assert.equal(entry.interval.end,122)
  assert.ok(Math.abs(entry.interval.current-.8)<1e-8)
  assert.ok(Math.abs(entry.interval.previous-1)<1e-8)
  assert.match(describeGateTime(entry.interval),/102–122 m.*1.000 s.*0.800 s.*快 0.200 s/)
  entry.interval.start=0;assert.equal(cornerLoads(sim)[0].interval.start,102)
  assert.equal(cornerLoads(drive(1,rate))[0].interval,null)
  const partial=cornerLoads(drive(2,rate)).filter(r=>r.lap===2)
  assert.ok(partial.length>=2)
  assert.ok(partial.every(row=>!row.interval||row.interval.end<109||row.interval.start>109))
}
assert.match(describeGateTime({start:10,end:14,current:.3004,previous:.3003}),/用时相同/)
assert.match(describeGateTime({start:10,end:14,current:.4006,previous:.3003}),/慢 0.101 s/)
assert.equal(describeGateTime(null),'')
{
  const sim={clock:0,started:true,cornerReserve:{},path:{track:{length:1000}},progress:90,resetSerial:0,speed:30,lap:1}
  const hold=(front,rear,n)=>{
    for(let i=0;i<n;i++){
      sim.clock+=1/120;sim.progress+=.25
      observeCornerLoad(sim,1/120,front,rear)
    }
  }
  hold(.96,.82,12);hold(.91,.98,6);hold(.78,.93,12)
  const [row]=cornerLoads(sim)
  assert.ok(Math.abs(row.frontTime-.15)<1e-8)
  assert.ok(Math.abs(row.rearTime-.15)<1e-8)
  assert.ok(Math.abs(row.bothTime-.05)<1e-8)
  assert.equal(row.frontPeak,.96);assert.equal(row.rearPeak,.98)
  assert.equal(row.front,.91);assert.equal(row.rear,.98)
  sim.progress+=40;hold(.91,.82,12)
  sim.progress+=90;hold(.91,.82,12)
  assert.equal(cornerLoads(sim).length,1)
  sim.progress-=70;hold(.91,.82,30)
  assert.equal(cornerLoads(sim).length,1)
}
const prior=globalThis.document
try{
  globalThis.document={createElement(tag){return {tag,style:{},children:[],append(child){this.children.push(child)}}}}
  const view=cornerLoadReview(drive(0))
  assert.equal(view.tag,'details')
  const entry=view.children[1]
  assert.equal(entry.tag,'section');assert.match(entry.children[0].textContent,/第 2 圈/)
  assert.match(entry.children[1].textContent,/同段.*快 0.200 s/)
  assert.match(entry.children[2].textContent,/峰值位置.*前轴 86%.*后轴 48%/)
  assert.match(entry.children[3].textContent,/同点.*72.0 km.h.*90.0 km.h/)
}finally{if(prior)globalThis.document=prior;else delete globalThis.document}

{
  const {startGateLap,recordGate,measureGates}=await import('../corner-gate-timing.js')
  for(const missing of [-1,1,2,3]){
    const run={progress:8,furthest:8},segment={}
    startGateLap(run,5,false)
    for(let i=0;i<5;i++)if(i!==missing)recordGate(run,i,i/10)
    startGateLap(run,5,true)
    for(let i=0;i<5;i++)recordGate(run,i,1+i/8)
    measureGates(run,segment,0,2)
    measureGates(run,segment,8,2)
    if(missing>=0)assert.equal(segment.interval,null)
    else {
      assert.deepEqual(segment.trace.points.map(p=>p.station),[0,2,4,6,8])
      assert.equal(segment.trace.points.at(-1).deltaMs,100)
    }
  }
}
