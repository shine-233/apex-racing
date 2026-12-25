// The page-side sampler runs without a browser or a graphics device here.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const source=readFileSync(resolve(__dirname,'../tools/race-benchmark.cjs'),'utf8')
const sampler=source.slice(source.indexOf('function sampleRace('),source.indexOf('async function runCase('))

function run(native,submitEvery,increment=1){
  let tick=0
  const stats={submitted:20,completed:19,skipped:0,queueDepth:1,physicsSteps:0}
  const gl={getExtension:()=>null,isContextLost:()=>false,getParameter:()=>'test'}
  const canvas={isConnected:true,width:1280,height:720,dataset:{renderer:native?'webgpu':'webgl2',optics:'natural/fxaa/off/road/scene-depth'},
    getContext:()=>native?{}:gl,frameStats:native?stats:undefined,qualityStats:()=>({intervals:tick})}
  const speed={textContent:'0'}
  const doc={getElementById:id=>id==='render'?canvas:id==='velocity'?speed:{textContent:''},
    hidden:false,hasFocus:()=>true,querySelector:()=>null}
  const clock={now:()=>tick*1000/60}
  function request(callback){
    tick++
    if(tick===60)speed.textContent='10'
    if(tick%submitEvery===0){stats.submitted+=increment;stats.completed+=increment}
    else stats.skipped++
    stats.physicsSteps+=2
    callback(clock.now())
  }
  const sample=Function('document','requestAnimationFrame','performance',sampler+';return sampleRace')(doc,request,clock)
  return sample({durationMs:1000,startKmh:10})
}

async function verify(){
  const native=await run(true,2),gl=await run(false,1),batched=await run(true,2,2)
  assert.equal(native.rafFps,60)
  assert.equal(native.throughput.submittedFps,30)
  assert.equal(native.throughput.completedFps,30)
  assert.equal(native.throughput.skipped,30)
  assert.equal(native.throughput.physicsSteps,120)
  assert.equal(native.observedSubmissionGaps.samples,29)
  assert.equal(native.observedSubmissionGaps.p95Ms,33.33)
  assert.equal(native.p95Ms,16.67)
  assert.equal(native.start.kmh,10)
  assert.equal(gl.throughput.submittedFps,60)
  assert.equal(gl.throughput.completedFps,null)
  assert.equal(gl.observedSubmissionGaps,null)
  assert.equal(batched.observedSubmissionGaps.combined,30)
  assert.equal(batched.observedSubmissionGaps.p95Ms,null)
  console.log('Race submission, callback and queue-window replay passed')
}
verify().catch(error=>{console.error(error);process.exitCode=1})
