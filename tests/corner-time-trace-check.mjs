import assert from 'node:assert/strict'
import {appendTimeTrace,copyTimeTrace,renderTimeTrace,timeTraceSummary} from '../corner-time-trace.js'
import {observeCornerLoad,cornerLoads} from '../corner-load-review.js'
const segment={interval:{start:100,end:110}}
for(let i=0;i<=5;i++)appendTimeTrace(segment,100+i*2,[0,-.02,-.04,-.01,.01,.02][i],2)
const points=copyTimeTrace(segment)
assert.match(timeTraceSummary(points),/104 m.*前段快 0.040 s.*后段慢 0.060 s/)
points[0].station=500;assert.equal(copyTimeTrace(segment)[0].station,100)
for(let i=6;i<2048;i++){
  appendTimeTrace(segment,100+i*2,-i*.02,2);segment.interval.end=100+i*2
  assert.ok(segment.trace.points.length<=65)
}
const reduced=copyTimeTrace(segment)
assert.equal(reduced[0].station,100);assert.equal(reduced.at(-1).station,4194)
assert.ok(reduced.slice(1).every((p,i)=>p.station>reduced[i].station))
segment.timingInvalid=true;assert.equal(copyTimeTrace(segment),null)
function node(tag){return {tag,style:{},attrs:{},children:[],append(...items){this.children.push(...items)},setAttribute(key,value){this.attrs[key]=value}}}
const document={createElement:node,createElementNS(ns,tag){return node(tag)}}
const view=renderTimeTrace(reduced,document)
assert.equal(view.children[1].tag,'svg')
assert.match(view.children[1].attrs['aria-label'],/上一圈.*前段快/)
assert.doesNotMatch(view.children[1].children.find(child=>child.tag==='polyline').attrs.points,/NaN|Infinity/)
assert.equal(renderTimeTrace(null,document),undefined)
const sim={clock:0,started:true,cornerReserve:{},path:{track:{length:1000}},resetSerial:0}
for(const lap of [1,2]){
  sim.lap=lap;sim.speed=lap===1?20:25
  for(let i=0;i<=150;i++){
    sim.clock+=1/120;sim.progress=(lap-1)*1000+100+i*sim.speed/120
    observeCornerLoad(sim,1/120,.92,.75)
  }
}
const [row]=cornerLoads(sim)
// The first lap contains only 25 metres of data. A partial trace must disappear.
assert.equal(row.trace,null)
const {cornerReviewCsv}=await import('../corner-review-csv.js')
const csv=cornerReviewCsv([row,{...row,pedals:null,comparison:null,interval:{start:100,end:120,previous:1,current:.8}}])
assert.equal(csv.charCodeAt(0),0xfeff)
assert.doesNotMatch(csv,/undefined|NaN|null|Infinity/)
const [head,a,b]=csv.split('\r\n').map(line=>line.split(','))
assert.equal(head.length,a.length);assert.equal(a.length,b.length)
assert.equal(a.at(-1),'');assert.equal(b.at(-1),'-0.2')
assert.equal(b[head.indexOf('同点位置 (m)')],'')
assert.equal(b[head.indexOf('带刹 (s)')],'')

// Two single-gate changes would both be lost by keeping every other sample.
for(const sign of [1,-1]){
  const long={interval:{start:20,end:820}},flat={interval:{start:20,end:820}}
  for(let i=0;i<=400;i++){
    appendTimeTrace(long,20+2*i,sign*(i===13?.06:i===15?-.035:0),2)
    appendTimeTrace(flat,20+2*i,0,2)
    for(const s of [long,flat]){
      const p=s.trace.points
      assert.ok(p.length<=65)
      assert.ok(p.slice(1).every((v,j)=>v.station>p[j].station))
      assert.equal(p[0].station,20);assert.equal(p.at(-1).station,20+2*i)
    }
  }
  const retained=copyTimeTrace(long)
  assert.equal(retained.find(p=>p.station===46).seconds,sign*.06)
  assert.equal(retained.find(p=>p.station===50).seconds,-sign*.035)
  assert.ok(copyTimeTrace(flat).length>=3)
}
const rounded={interval:{start:0,end:4}}
appendTimeTrace(rounded,0,0,2)
appendTimeTrace(rounded,2,.0003,2,1)
appendTimeTrace(rounded,4,.1003,2,101)
assert.match(timeTraceSummary(copyTimeTrace(rounded)),/前段慢 0.001 s.*后段慢 0.100 s/)
