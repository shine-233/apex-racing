const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {transformSync}=require('esbuild')

function loadTs(file,imports={}){
  const source=readFileSync(join(__dirname,file),'utf8')
  const {code}=transformSync(source,{loader:'ts',format:'cjs',target:'node18'})
  const runtime={exports:{}}
  new Function('module','exports','require',code)(runtime,runtime.exports,name=>{
    if(Object.hasOwn(imports,name))return imports[name]
    throw Error('Unexpected import '+name+' from '+file)
  })
  return runtime.exports
}

const {AdaptiveQuality}=loadTs('adaptive-quality.ts')
const {RaceQuality}=loadTs('runtime.ts',{
  './adaptive-quality.ts':{AdaptiveQuality},
  './hd-pack.ts':{createHdPack:()=>({})},
  './sun-shadow.js':{fitSunBias:()=>{}}
})
const applied=[]
let resized=0
const preferences={quality:1,adaptive:true,reflectionScale:1}
const assets={detail:scale=>applied.push(scale)}
const size={x:2048,y:2048,set(x,y){this.x=x;this.y=y}}
const sun={shadow:{mapSize:size,needsUpdate:false}}
const world={detailScale:1}
const quality=new RaceQuality(preferences,assets,()=>resized++)
quality.attach(sun,world)

for(let frame=0;frame<90;frame++)quality.frame(frame*21)
assert(quality.pixel<1,'slow frames should lower the render scale')
assert(world.detailScale<1,'slow frames should lower world detail')
assert(preferences.reflectionScale<1,'slow frames should lower reflections')
assert(size.x<2048,'slow frames should lower shadow resolution')

preferences.adaptive=false
const before=applied.length
quality.frame(2000)
assert.equal(quality.pixel,1)
assert.equal(world.detailScale,1)
assert.equal(preferences.reflectionScale,1)
assert.equal(size.x,2048)
assert.equal(applied.length,before+1,'disabling adaptive quality should apply one restoration')
const restored=resized
quality.frame(2021)
assert.equal(applied.length,before+1,'stable disabled frames should not repeat the restoration')
assert.equal(resized,restored)
console.log('Adaptive quality disable restoration passed')

function race(){
  const settings={quality:1,adaptive:true,reflectionScale:1}
  const quality=new RaceQuality(settings,{detail(){}},()=>{})
  const size={x:2048,y:2048,set(x,y){this.x=x;this.y=y}}
  quality.attach({shadow:{mapSize:size}},{detailScale:1})
  let now=1000
  quality.frame(now)
  return {quality,frames(count,ms){for(let frame=0;frame<count;frame++)quality.frame(now+=ms)},pause(){now+=30000;quality.interrupt()}}
}

const slow=race()
slow.frames(22,21) // A completed slow window below the downgrade threshold.
assert.equal(slow.quality.pixel,1)
slow.pause()
slow.frames(23,21)
assert.equal(slow.quality.pixel,1,'a pause breaks consecutive slow windows')
slow.frames(22,21)
assert.ok(slow.quality.pixel<1,'uninterrupted slow frames still lower quality')

const recovering=race()
recovering.frames(15,50)
const reducedScale=recovering.quality.pixel
assert.ok(reducedScale<1)
recovering.frames(150,1000/60)
assert.equal(recovering.quality.pixel,reducedScale)
recovering.pause()
recovering.frames(150,1000/60)
assert.equal(recovering.quality.pixel,reducedScale,'frames on either side of a pause do not count as continuous recovery')
recovering.frames(130,1000/60)
assert.ok(recovering.quality.pixel>reducedScale,'uninterrupted stable frames still restore quality')

// Disabling while still at full resolution must also clear the first slow window.
for(const event of ['disable','rewind','invalid']){
  const settings={quality:1,adaptive:true,reflectionScale:1}
  const mapSize={x:2048,y:2048,set(x,y){this.x=x;this.y=y}}
  const runtime=new RaceQuality(settings,{detail(){}},()=>{})
  runtime.attach({shadow:{mapSize}},{detailScale:1})
  let now=5000
  for(let i=0;i<23;i++)runtime.frame(now+=21) // warm-up plus one slow window
  assert.equal(runtime.pixel,1)
  if(event==='disable'){
    settings.adaptive=false
    runtime.frame(now+=21)
    settings.adaptive=true
  }else if(event==='rewind')runtime.frame(now-=1000)
  else runtime.frame(NaN)
  for(let i=0;i<19;i++)runtime.frame(now+=21)
  assert.equal(runtime.pixel,1,event+' separates slow windows at full quality')
  for(let i=0;i<18;i++)runtime.frame(now+=21)
  assert.equal(runtime.pixel,.9,'sustained slow frames still reduce quality after '+event)
}

{
  const settings={quality:1,adaptive:true,reflectionScale:1}
  const mapSize={x:2048,y:2048,set(x,y){this.x=x;this.y=y}}
  const world={detailScale:1}
  const runtime=new RaceQuality(settings,{detail(){}},()=>{})
  runtime.attach({shadow:{mapSize}},world)
  let now=1000
  for(let i=0;i<5;i++)runtime.frame(now+=16)
  for(let window=0;window<3;window++){
    runtime.frame(now+=96)
    for(let i=0;i<22;i++)runtime.frame(now+=16)
  }
  assert.deepEqual([runtime.pixel,world.detailScale,settings.reflectionScale,mapSize.x],[.9,.95,.85,1536])
}

// A stale height also invalidates the requested resolution. The live target
// belongs to the renderer and must stay valid until the next shadow pass.
{
  const settings={quality:1,adaptive:true,reflectionScale:1}
  const map={setSize(){assert.fail("early shadow reallocation")}}
  const shadow={map,mapSize:{x:2048,y:2048,set(x,y){this.x=x;this.y=y}}}
  let changes=0
  const runtime=new RaceQuality(settings,{detail(){}},()=>changes++)
  runtime.attach({shadow},{detailScale:1})
  for(let i=1;i<=18;i++)runtime.frame(50*i)
  const reduced=shadow.mapSize.x
  assert.ok(reduced<2048)
  function expectResolution(size){
    assert.equal(shadow.map,map)
    assert.deepEqual([shadow.mapSize.x,shadow.mapSize.y],[size,size])
    assert.equal(shadow.needsUpdate,true)
  }
  expectResolution(reduced)
  runtime.photo(true);expectResolution(2048)
  runtime.photo(false);expectResolution(reduced)
  settings.adaptive=false;runtime.frame(950);expectResolution(2048)
  shadow.mapSize.y=512;shadow.needsUpdate=false
  runtime.frame(975);expectResolution(2048)
  const restored=changes
  runtime.frame(1000);assert.equal(changes,restored)
}
