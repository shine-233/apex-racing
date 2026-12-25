// Deterministic replay of submission and pass timings. No device or DOM needed.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {transformSync}=require('esbuild')
const canvas={width:1920,height:1080,frameStats:{skipped:0},ownerDocument:{hidden:false}}
const hud={dataset:{}}
const document={getElementById:id=>id==='render'?canvas:id==='pack'?hud:null}
let clock=0,notify
function load(name,imports={}){
  const module={exports:{}}
  const source=readFileSync(resolve(__dirname,'..',name),'utf8')
  const {code}=transformSync(source,{loader:'ts',format:'cjs',target:'node18'})
  new Function('module','exports','require','document','performance',code)(module,module.exports,key=>{
    assert.ok(Object.hasOwn(imports,key),key)
    return imports[key]
  },document,{now:()=>clock})
  return module.exports
}
const policy=load('adaptive-quality.ts')
const {RaceQuality,delivery}=load('runtime.ts',{
  './adaptive-quality.ts':policy,
  './sun-shadow.js':{fitSunBias(){}},
  './hd-pack.ts':{createHdPack(callback){notify=callback;return {}}}
})

const plan=new policy.AdaptiveQuality()
function replay(count,interval,draw,pass=0,skipped=false){
  for(let i=0;i<count;i++)plan.sample(interval,skipped,true,draw,pass,1920*1080)
}
replay(40,50,40)
assert.equal(plan.drawMs,40)
assert.equal(plan.pixelScale,.8,'flat submission times protect road resolution')
assert.equal(plan.effectsScale,.4,'expensive secondary work can still be reduced')
assert.equal(plan.renderPressure,true)
replay(40,50,40,47,true)
assert.equal(plan.pixelScale,.4,'a later GPU bottleneck can still lower pixel cost')
replay(60,16,4,4)
assert.equal(plan.renderPressure,true,'brief relief must not restart optional work')
replay(100,16,4,4)
assert.equal(plan.renderPressure,false)

plan.reset()
replay(36,33,3)
assert.equal(plan.qualityLevel,0,'a cheap 30 Hz cap stays at full quality')
replay(12,33,3,26)
assert.equal(plan.pixelScale,.9,'a GPU-loaded 30 Hz window differs from the cap')
assert.equal(plan.detailScale,1)
assert.equal(plan.shadowScale,1)
replay(12,33,3,24)
assert.equal(plan.pixelScale,.8)
assert.equal(plan.detailScale,.95)
replay(300,16,3,15)
assert.equal(plan.pixelScale,.8,'a larger framebuffer would exceed the measured budget')
replay(300,16,3,9)
assert.equal(plan.pixelScale,.9,'sustained measured headroom permits an upgrade')

for(const [w,h,scale] of [[312,675,.8],[675,312,.8],[1280,720,.5],[1920,1080,.4]]){
  plan.reset()
  for(let i=0;i<80;i++){
    const pixels=Math.floor(w*plan.pixelScale)*Math.floor(h*plan.pixelScale)
    plan.sample(40,true,true,4,32,pixels)
  }
  assert.equal(plan.effectsScale,.4)
  assert.equal(plan.pixelScale,scale,'the readable floor follows drawing-buffer area')
}

const settings={quality:2,adaptive:true,reflectionScale:1}
const size={x:2048,y:2048,set(x,y){this.x=x;this.y=y}}
const runtime=new RaceQuality(settings,{detail(){}},()=>{
  canvas.width=Math.round(1920*runtime.pixel);canvas.height=Math.round(1080*runtime.pixel)
})
runtime.attach({shadow:{mapSize:size}},{detailScale:1})
function frame(ms,still=false){
  clock+=ms
  if(runtime.idle(clock,still))return 0
  runtime.frame(clock)
  runtime.drawn(clock+3)
  runtime.drawn(clock+120) // duplicate completion must not replace the paired draw
  return 1
}
let draws=0
for(let i=0;i<500;i++)draws+=frame(16,true)
assert.ok(draws>90&&draws<160)
assert.equal(canvas.qualityStats().idleSkips,500-draws)
assert.equal(frame(16),1,'new input wakes the next draw immediately')
for(let i=0;i<45;i++)frame(16)
assert.equal(canvas.qualityStats().p99Ms,16,'idle periods are not slow race frames')
assert.equal(canvas.qualityStats().drawMs,3)
assert.equal(runtime.pixel,1)
const timer={samples:2,lastMs:26,lastAt:clock}
runtime.useTimer(timer)
for(let i=0;i<20;i++)frame(33)
assert.equal(runtime.pixel,1,'a replacement timer starts with no usable samples')
timer.samples++;timer.lastAt=clock
for(let i=0;i<12;i++)frame(33)
assert.equal(runtime.pixel,.9)
runtime.photo(true)
assert.equal(runtime.pixel,1)
assert.equal(runtime.effects,1)
assert.equal(canvas.renderPressure,false)
runtime.photo(false)
assert.equal(runtime.pixel,.9)
for(let i=0;i<60;i++){
  timer.samples++;timer.lastAt=clock;timer.lastMs=48
  frame(56)
}
assert.equal(settings.reducedCabin,true)
assert.deepEqual({...settings},{quality:2,adaptive:true})
runtime.photo(true)
assert.equal(settings.reducedCabin,false)
runtime.photo(false)
assert.equal(settings.reducedCabin,true)
frame(16);frame(5000)
assert.ok(canvas.qualityStats().maxMs<100,'a suspended tab is not a render hitch')
runtime.reset()
assert.equal(canvas.renderPressure,undefined)
assert.equal(settings.reducedCabin,false)

let redraws=0
delivery(()=>redraws++)
const status={state:'loading',loaded:0,total:2,failed:0,bytes:0,totalBytes:128,deferred:0,
  codecs:[],fallbacks:0,catalogAction:null,revision:0}
notify(status)
notify({...status,failed:1,state:'partial',catalogAction:'retry'})
notify({...status,totalBytes:256})
assert.equal(redraws,1,'catalogue and network changes only update the HUD')
notify({...status,loaded:1,revision:1})
notify({...status,loaded:1,revision:2})
assert.equal(redraws,3,'a changed model with the same counts still redraws')
console.log('Adaptive load, idle rendering and camera recovery replay passed')

// Optional Node replay. Delays below use a synthetic frame clock, whereas
// the microbenchmark measures real host time, excluding GPU and DOM work.
if(process.argv.includes('--profile')){
  function simulate(name,stages,timed=true){
    const changes=[]
    clock=0;timer.samples=0;timer.lastAt=-1000
    canvas.width=1920;canvas.height=1080;canvas.frameStats.skipped=0
    size.set(2048,2048)
    runtime.attach({shadow:{mapSize:size}},{detailScale:1},timed?timer:undefined)
    for(let i=0;i<5;i++)frame(16)
    for(const [label,count,load] of stages){
      const start=clock
      let previous=runtime.effects,pixel=runtime.pixel
      for(let i=0;i<count;i++){
        const [ms,draw,gpu,missed]=typeof load==='function'?load(i):load
        clock+=ms
        if(missed)canvas.frameStats.skipped++
        if(timed&&clock-timer.lastAt>=1000){timer.samples++;timer.lastMs=gpu;timer.lastAt=clock}
        runtime.frame(clock);runtime.drawn(clock+draw)
        if(runtime.effects!==previous||runtime.pixel!==pixel){
          const {reason,level}=runtime.snapshot()
          changes.push([label,Math.round(clock-start),level,runtime.pixel,reason])
          previous=runtime.effects;pixel=runtime.pixel
        }
      }
    }
    const {bufferChanges,shadowChanges,p95Ms}=runtime.snapshot()
    runtime.reset()
    console.log(JSON.stringify({name,changes,bufferChanges,shadowChanges,p95Ms}))
  }
  const clean=[1000/60,4,8,false],high=[1000/120,3,6,false]
  simulate('stable 60 Hz',[['idle',3600,clean]])
  simulate('fixed 30 Hz',[['cap',1800,[1000/30,4,10,false]]])
  simulate('GPU queue + recovery',[['queue',90,[50,5,43,true]],['clean',1800,clean]])
  simulate('flat CPU cost + recovery',[['cpu',90,[50,40,0,false]],['clean',1800,clean]],false)
  simulate('one loading spike',[['loading',600,i=>i===100?[350,310,8,false]:clean]])
  simulate('continuous small misses',[['mild',600,[21,15,0,false]],['clean',800,high]],false)
  simulate('failed upgrades',[['trial',5400,()=>runtime.pixel===1?[21,16,0,false]:clean]],false)
  simulate('GPU-limited 30 Hz',[['limited',450,[1000/30,3,26,false]]])
  const count=200000,durations=[]
  runtime.attach({shadow:{mapSize:size}},{detailScale:1},timer)
  for(let run=0;run<10;run++){
    const start=process.hrtime.bigint()
    for(let i=0;i<count;i++){
      clock+=1000/60
      if(i%60===0){timer.samples++;timer.lastAt=clock;timer.lastMs=8}
      runtime.idle(clock,false);runtime.frame(clock);runtime.drawn(clock+4)
    }
    if(run)durations.push(Number(process.hrtime.bigint()-start)/count)
  }
  durations.sort((a,b)=>a-b)
  console.log(JSON.stringify({node:process.version,framesPerRun:count,nsPerFrame:durations.map(Math.round),medianNs:Math.round(durations[4])}))
  runtime.reset()
}
