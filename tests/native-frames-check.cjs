const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {transformSync}=require('esbuild')
const file=require.resolve('../native-frames.ts')
const {createNativeFrames}=new Function('module',transformSync(readFileSync(file,'utf8'),{loader:'ts',format:'cjs'}).code+';return module.exports')({exports:{}})

function start(canvas={},draw){
  const events=[],pending=[]
  draw??=(dt,input)=>events.push([dt,input])
  const queue={onSubmittedWorkDone:()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))}
  const quality={frame:()=>events.push('frame'),drawn:()=>events.push('drawn')}
  const timer={begin:()=>events.push('begin'),end:()=>events.push('end')}
  const frames=createNativeFrames(canvas,{queue},quality,timer,draw,()=>events.push('done'),error=>events.push(error))
  return {...frames,events,pending}
}

test('GPU backlog skips presentation, preserves input and caps accumulated display time',async()=>{
  const {draw,stats,pending,events}=start()
  draw(.02,1);draw(.02,2);draw(.04,3);draw(.04,4)
  assert.deepEqual(stats,{submitted:2,completed:0,skipped:2,queueDepth:2,physicsSteps:0})
  pending[0].resolve();await Promise.resolve()
  draw(.02,5);draw(.14,6)
  pending[1].resolve();await Promise.resolve()
  draw(.04,7)
  assert.deepEqual(events.filter(Array.isArray),[[.02,1],[.02,2],[.1,5],[.15,7]])
  assert.equal(events.filter(x=>x==='begin').length,4)
  assert.equal(stats.completed,2);assert.equal(stats.queueDepth,2)
})

test('old device callbacks cannot update or stop a new race',async()=>{
  const canvas={},old=start(canvas)
  old.draw(.02,1);old.draw(.02,2)
  const current=start(canvas)
  old.pending[0].resolve();old.pending[1].reject(new Error('lost'))
  await Promise.resolve()
  assert.equal(old.stats.queueDepth,0);assert.equal(old.events.at(-1),'drawn')
  assert.equal(canvas.frameStats,current.stats);assert.deepEqual(current.events,[])
  const lost=new Error('current device')
  current.draw(.02,3);current.pending[0].reject(lost);await Promise.resolve()
  assert.equal(current.stats.queueDepth,0);assert.equal(current.events.at(-1),lost)
})

test('a failed draw closes timers without reserving a queue slot',()=>{
  const {draw,events,stats,pending}=start({},()=>{throw Error('draw failed')})
  assert.throws(()=>draw(.02,0),/draw failed/)
  assert.deepEqual(events,['frame','begin','end','drawn'])
  assert.equal(stats.queueDepth,0);assert.equal(pending.length,0)
})
