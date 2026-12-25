// Deterministic policy replay. This measures controller decisions, not GPU time.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {transformSync}=require('esbuild')

const canvas={width:1920,height:1080,frameStats:{skipped:0}}
const elements={render:canvas,pack:{dataset:{}}}
const document={getElementById:id=>elements[id]}
function load(path,imports={}){
  const module={exports:{}}
  const {code}=transformSync(readFileSync(join(__dirname,path),'utf8'),{loader:'ts',format:'cjs',target:'node18'})
  new Function('module','exports','document','require',code)(module,module.exports,document,name=>{
    assert.ok(Object.hasOwn(imports,name),'unexpected dependency '+name)
    return imports[name]
  })
  return module.exports
}
const policy=load('adaptive-quality.ts')
let notify
const {RaceQuality,delivery}=load('runtime.ts',{
  './adaptive-quality.ts':policy,
  './sun-shadow.js':{fitSunBias(){}},
  './hd-pack.ts':{createHdPack(callback){notify=callback;return {}}}
})

function race(adaptive=true){
  const settings={quality:2,adaptive,reflectionScale:1}
  const mapSize={x:2048,y:2048,set(x,y){this.x=x;this.y=y}}
  const world={detailScale:1}
  let now=0,resizes=0,detailCalls=0
  canvas.width=1920;canvas.height=1080;canvas.frameStats={skipped:0}
  const runtime=new RaceQuality(settings,{detail(){detailCalls++}},()=>{
    canvas.width=Math.floor(1920*runtime.pixel);canvas.height=Math.floor(1080*runtime.pixel);resizes++
  })
  runtime.attach({shadow:{mapSize}},world)
  function frames(count,ms,skips=0){
    for(let i=0;i<count;i++){
      canvas.frameStats.skipped+=skips
      runtime.frame(now+=ms)
    }
  }
  frames(5,16)
  return {runtime,settings,mapSize,world,frames,calls:()=>[resizes,detailCalls]}
}

{
  const {runtime,frames,settings,world,mapSize,calls}=race()
  frames(300,1000/30)
  assert.equal(canvas.qualityStats().switches,0,'30 Hz cap is stable')
  frames(1,1000/30,60);frames(30,1000/30)
  assert.equal(canvas.readbackPressure,false,'one queue stall does not throttle diagnostics')
  frames(40,1000/30,1)
  const congested=canvas.qualityStats()
  assert.equal(congested.queuePressure,true)
  assert.equal(canvas.readbackPressure,true)
  assert.ok(congested.level>0&&world.detailScale<1&&settings.reflectionScale<1&&mapSize.x<2048)
  assert.equal(congested.bufferChanges,congested.switches)
  const level=congested.level
  frames(360,1000/60,1)
  assert.equal(canvas.qualityStats().level,level,'a saturated queue is not recovery headroom')
  frames(90,1000/60)
  assert.equal(canvas.readbackPressure,false)
  const stats=canvas.qualityStats()
  assert.equal(stats.samples,512)
  assert.ok(stats.p50Ms<17&&stats.p95Ms>33)
  assert.equal(stats.skipped,460)
  const saved=runtime.pixel
  runtime.photo(true)
  const photoCalls=calls()
  runtime.photo(true)
  assert.deepEqual(calls(),photoCalls)
  assert.equal(runtime.pixel,1)
  runtime.photo(false)
  assert.equal(runtime.pixel,saved)
  settings.adaptive=false;frames(1,16)
  assert.deepEqual([runtime.pixel,settings.reflectionScale,world.detailScale,mapSize.x],[1,1,1,2048])
  const restored=calls()
  mapSize.y=256;frames(20,16)
  assert.equal(mapSize.y,2048)
  assert.deepEqual(calls(),restored,'shadow-only repair leaves other resources untouched')
  runtime.reset()
  assert.equal(canvas.qualityStats,undefined)
  assert.equal(canvas.readbackPressure,undefined)
}

{
  const {runtime,frames,calls}=race(false)
  frames(60,33,1)
  assert.equal(canvas.qualityStats().queuePressure,true)
  assert.deepEqual(calls(),[0,0],'manual preset remains fixed during queue pressure')
  runtime.interrupt()
  assert.equal(canvas.readbackPressure,false)
  canvas.frameStats={skipped:0}
  frames(600,16)
  const stats=canvas.qualityStats()
  assert.equal(stats.skipped,60,'a device restart cannot subtract old skip counts')
  assert.equal(stats.p99Ms,16,'old timings leave the rolling window')
  runtime.reset()
}

{
  const quality=new policy.AdaptiveQuality()
  function replay(n,ms,skipped=false){for(let i=0;i<n;i++)quality.sample(ms,skipped)}
  replay(500,21)
  assert.equal(quality.qualityLevel,2,'a flat mild slowdown stops after two ineffective trials')
  replay(100,21,true)
  assert.ok(quality.qualityLevel>2,'actual GPU pressure bypasses the flat-cadence guard')
  quality.reset()
  for(let i=0;i<120;i++){quality.sample(33);replay(3,11)}
  assert.equal(quality.qualityLevel,1,'uneven pacing gets a single trial, even with a fast mean')
  quality.reset()
  replay(6,500)
  assert.equal(quality.qualityLevel,6)
  replay(1100,1000/240)
  assert.equal(quality.qualityLevel,4,'ample headroom avoids an intermediate target rebuild')
}

{
  let redraws=0
  delivery(()=>redraws++)
  const loading={state:'loading',loaded:0,total:2,failed:0,deferred:0,codecs:[],fallbacks:0,totalBytes:1048576}
  for(let bytes=0;bytes<=524288;bytes+=1024)notify({...loading,bytes})
  assert.equal(redraws,1,'network-only progress cannot invalidate an idle scene')
  assert.ok(elements.pack.title.includes('0.5 / 1.0 MB'))
  notify({...loading,loaded:1,bytes:524288})
  assert.equal(redraws,2,'mounting a model still invalidates the scene')
}
console.log('Adaptive queue, frame pacing, target reuse and progress checks passed')
