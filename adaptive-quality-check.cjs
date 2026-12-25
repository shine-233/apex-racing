const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {transformSync}=require('esbuild')
const source=readFileSync(join(__dirname,'adaptive-quality.ts'),'utf8')
const {code}=transformSync(source,{loader:'ts',format:'cjs',target:'node18'})
const runtime={exports:{}}
new Function('module','exports',code)(runtime,runtime.exports)
const {AdaptiveQuality}=runtime.exports
const quality=new AdaptiveQuality()
const scales=()=>[quality.pixelScale,quality.shadowScale,quality.reflectionScale,quality.detailScale]
const maximum=[1,1,1,1],minimum=[.4,0,.35,.4]

function sample(interval){
  const before=scales(),changed=quality.sample(interval),after=scales()
  assert.equal(changed,before[0]!==after[0])
  for(const [index,scale] of after.entries()){
    assert(scale>=minimum[index]&&scale<=maximum[index])
    if(after[0]<before[0])assert(scale<=before[index])
    else if(changed)assert(scale>=before[index])
    else assert.equal(scale,before[index])
  }
  return changed
}

function replay(pattern,frames){
  let changes=0
  for(let frame=0;frame<frames;frame++)if(sample(pattern[frame%pattern.length]))changes++
  return changes
}

function timeToChange(interval){
  for(let frame=1;frame*interval<40000;frame++)if(sample(interval))return frame*interval
  assert.fail('Quality did not change within 40s')
}

assert.deepEqual(scales(),maximum)
for(const pattern of [[33.3,33.4,33.3],[16.6,16.7,16.7],[1000/120],[1000/144],[1000/240]]){
  quality.reset()
  assert.equal(replay(pattern,600),0)
}
assert.equal(replay([0,-1,NaN,Infinity,-Infinity],50),0)
assert.equal(replay([16.7,16.6,16.7],79),0)
assert.equal(sample(4200),false)
assert.equal(replay([16.7,16.6,16.7],80),0)

quality.reset()
const rain=[50,50,1000/30,50]
assert.equal(replay(rain,11),1)
assert(quality.pixelScale<=.8)
assert.equal(replay(rain,24),2)
assert.deepEqual(scales(),minimum)
assert.equal(replay(rain,100),0)
assert.equal(replay([1000/60],180),0)
assert.equal(replay([1000/60],1800),6)
assert.deepEqual(scales(),maximum)

quality.reset()
assert.equal(replay([1000/3],2),0)
assert.equal(sample(1000/3),true)
assert(quality.pixelScale<=.5)
assert.equal(replay([1000/3],3),1)
assert.deepEqual(scales(),minimum)
quality.reset()
assert.deepEqual(scales(),maximum)
assert(replay([8,83],20)>0)

quality.reset()
assert.equal(replay([1000/60],100),0)
assert(replay([33,34,33],90)<=1)
assert(quality.pixelScale>=.9)
replay([33,34,33],300)
assert.deepEqual(scales(),maximum)

for(const rate of [60,144]){
  quality.reset()
  const firstDrop=timeToChange(21)
  assert(firstDrop>=700&&firstDrop<1000)
  assert.equal(replay([19],150),0)
  const recovery=timeToChange(1000/rate)
  assert(recovery>=4000&&recovery<5000)
  assert(timeToChange(21)<1000)
  const retry=timeToChange(1000/rate)
  assert(retry>=8000&&retry<9000)
  assert.deepEqual(scales(),maximum)
}
// A peak once per window used to be invisible even when it cost a fifth
// of the total frame time. 22 * 16ms and 11 * 33ms both cross 350ms.
for(const [normal,count] of [[16,22],[33,11]]){
  const hit=[96,...Array(count).fill(normal)],clean=Array(count+1).fill(normal)
  quality.reset()
  assert.equal(replay(hit,hit.length*2),0,'two loading hitches remain transient')
  quality.interrupt()
  assert.equal(replay(hit,hit.length),0,'a pause clears peak history')
  assert.equal(replay(clean,clean.length),0)
  assert.equal(replay(hit,hit.length*2),1,'three hit windows out of four lower one tier')
  assert.equal(quality.qualityLevel,1)
  assert.equal(replay(hit,hit.length*24),0,'persistent peaks alone cannot exhaust quality or cause oscillation')
  assert.equal(replay(clean,clean.length*16),1,'sustained smooth playback restores quality')
  assert.deepEqual(scales(),maximum)
  assert.equal(replay(hit,hit.length*3),1,'later episodes are independent')
  assert(replay([50],30)>0,'sustained low FPS still takes precedence')
}
console.log('Adaptive quality replay passed')
