import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createWebGPUDevice,rendererComputeDevice} from '../webgpu-device.js'

const tick=()=>new Promise(resolve=>setImmediate(resolve))

function deferred(){
  let resolve
  const promise=new Promise(done=>{resolve=done})
  return {promise,resolve}
}

function mockDevice(){
  const loss=deferred()
  return Object.assign(new EventTarget(),{
    lost:loss.promise,
    lose:()=>loss.resolve({reason:'unknown'}),
    destroyed:0,
    destroy(){
      this.destroyed++
      loss.resolve({reason:'destroyed'})
    }
  })
}

// Drive adapter and device completion independently of the timeout clock.
function setup(t,adapters,options){
  let now=0,requests=0
  const timers=new Map()
  const globals={
    navigator:{gpu:{requestAdapter:()=>adapters[requests++]}},
    performance:{now:()=>now},
    setTimeout(callback,delay){
      timers.set(callback,now+delay)
      return callback
    },
    clearTimeout(callback){timers.delete(callback)}
  }
  for(const [name,value] of Object.entries(globals)){
    const original=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{
      if(original)Object.defineProperty(globalThis,name,original)
      else delete globalThis[name]
    })
  }
  t.after(()=>assert.equal(timers.size,0,'startup timer left running'))
  function advance(ms){
    now+=ms
    for(const [callback,deadline] of timers){
      if(now<deadline)continue
      timers.delete(callback)
      callback()
    }
  }
  return {manager:createWebGPUDevice(options),advance,get requests(){return requests}}
}

function adapter(device){
  return {requestDevice:()=>device}
}

test('a stalled AO bake leaves the renderer alive and follows a recovered device',async t=>{
  const env=setup(t,[])
  const first=mockDevice(),next=mockDevice()
  let renderer={isWebGPURenderer:true,isLost:()=>false,backend:{device:first}}
  const compute=rendererComputeDevice(()=>renderer)
  assert.equal(await compute.acquire(),first)
  compute.timeout(first)
  assert.equal(compute.status,'unavailable')
  assert.equal(first.destroyed,0)
  env.advance(30000)
  assert.equal(await compute.acquire(),first)
  compute.timeout(first)
  renderer.isLost=()=>true
  assert.equal(compute.device,null)
  renderer={isWebGPURenderer:true,isLost:()=>false,backend:{device:next}}
  compute.timeout(first)
  assert.equal(await compute.acquire(),next)
  assert.equal(env.requests,0)
  assert.equal(next.destroyed,0)
  renderer={isWebGLRenderer:true}
  assert.equal(await compute.acquire(),null)
})

test('software renderer compute requires explicit opt-in',async()=>{
  const device={adapterInfo:{isFallbackAdapter:true}}
  const current=()=>({isWebGPURenderer:true,isLost:()=>false,backend:{device}})
  assert.equal(await rendererComputeDevice(current).acquire(),null)
  assert.equal(await rendererComputeDevice(current,{allowFallback:true}).acquire(),device)
})

function state(manager,status,reason='',device=null){
  assert.equal(manager.status,status)
  assert.equal(manager.reason,reason)
  assert.equal(manager.device,device)
}

test('concurrent bakes share initialization and reuse one live device',async t=>{
  const device=mockDevice()
  const env=setup(t,[adapter(device)])
  const {manager}=env
  state(manager,'idle')
  assert.equal(env.requests,0)
  const first=manager.acquire()
  state(manager,'requesting')
  assert.equal(manager.acquire(),first)
  assert.equal(await first,device)
  state(manager,'ready','',device)
  assert.equal(await manager.acquire(),device)
  assert.equal(env.requests,1)
  manager.dispose()
  manager.dispose()
  assert.equal(await manager.acquire(),null)
  assert.equal(device.destroyed,1)
  state(manager,'disposed')
})

test('offline page without WebGPU skips GPU work synchronously',async t=>{
  const {manager}=setup(t,[])
  delete navigator.gpu
  const first=manager.acquire()
  state(manager,'unavailable','unsupported')
  assert.equal(await first,null)
  assert.equal(await manager.acquire(),null)
})

test('software adapters require opt-in on both adapter API versions',async t=>{
  const device=mockDevice()
  const legacy={...adapter(device),isFallbackAdapter:true}
  const modern={...adapter(device),info:{isFallbackAdapter:true}}
  const env=setup(t,[legacy,modern,modern])
  for(const manager of [env.manager,createWebGPUDevice()]){
    assert.equal(await manager.acquire(),null)
    state(manager,'unavailable','fallback-adapter')
    env.advance(60000)
    assert.equal(await manager.acquire(),null)
  }
  assert.equal(env.requests,2)
  const override=createWebGPUDevice({allowFallback:true})
  assert.equal(await override.acquire(),device)
  override.dispose()
})

for(const [name,failed,reason] of [
  ['no adapter',null,'no-adapter'],
  ['device rejection',{requestDevice:async()=>{throw Error('driver offline')}},'request-failed']
]){
  test(name+' backs off and retries once on demand',async t=>{
    const device=mockDevice()
    const env=setup(t,[failed,adapter(device)])
    const {manager,advance}=env
    assert.equal(await manager.acquire(),null)
    state(manager,'unavailable',reason)
    advance(29999)
    assert.equal(await manager.acquire(),null)
    advance(1)
    assert.equal(env.requests,1)
    assert.equal(await manager.acquire(),device)
    assert.equal(env.requests,2)
    state(manager,'ready','',device)
    manager.dispose()
  })
}

test('a cold discrete adapter and device can finish after two seconds',async t=>{
  const discovery=deferred(),opening=deferred(),device=mockDevice()
  const env=setup(t,[discovery.promise])
  const {manager,advance}=env
  const first=manager.acquire()
  advance(1956)
  discovery.resolve(adapter(opening.promise))
  await tick()
  advance(60)
  assert.equal(manager.acquire(),first)
  opening.resolve(device)
  assert.equal(await first,device)
  advance(3500)
  assert.equal(env.requests,1)
  state(manager,'ready','',device)
  manager.dispose()
})

test('a rejected optional feature request retries on a fresh adapter with baseline WGSL',async t=>{
  const device=mockDevice(),descriptors=[]
  const env=setup(t,[
    {features:new Set(['shader-f16','subgroups']),requestDevice(descriptor){
      descriptors.push(descriptor)
      return Promise.reject(Error('optional feature combination rejected'))
    }},
    {features:new Set(['shader-f16','subgroups']),requestDevice(descriptor){
      descriptors.push(descriptor)
      return device
    }}
  ])
  const {manager}=env
  const first=manager.acquire()
  assert.equal(manager.acquire(),first)
  assert.equal(await first,device)
  assert.equal(env.requests,2)
  assert.deepEqual(descriptors.map(({requiredFeatures})=>requiredFeatures??[]),[['shader-f16','subgroups'],[]])
  state(manager,'ready','',device)
  manager.dispose()
})

test('the baseline retry honors the software adapter preference',async t=>{
  const optimized={features:new Set(['shader-f16']),requestDevice(){throw Error('feature unavailable')}}
  let opened=0
  const software={info:{isFallbackAdapter:true},requestDevice(){opened++}}
  const {manager}=setup(t,[optimized,software])
  assert.equal(await manager.acquire(),null)
  state(manager,'unavailable','fallback-adapter')
  assert.equal(opened,0)
})

test('baseline fallback shares the startup deadline and discards a late device',async t=>{
  const optimized=deferred(),baseline=deferred(),late=mockDevice()
  const env=setup(t,[
    {features:new Set(['shader-f16']),requestDevice:()=>optimized.promise},
    adapter(baseline.promise)
  ])
  const {manager,advance}=env
  const waiting=manager.acquire()
  await tick()
  advance(3300)
  optimized.resolve(Promise.reject(Error('feature unavailable')))
  await tick()
  assert.equal(env.requests,2)
  advance(200)
  assert.equal(await waiting,null)
  state(manager,'unavailable','timeout')
  baseline.resolve(late)
  await tick()
  assert.equal(late.destroyed,1)
  assert.equal(await manager.acquire(),null)
  assert.equal(env.requests,2)
})

test('timeout releases waiters and a late device cannot replace the retry',async t=>{
  const pending=deferred(),late=mockDevice(),current=mockDevice()
  const {manager,advance}=setup(t,[adapter(pending.promise),adapter(current)])
  const first=manager.acquire(),second=manager.acquire()
  await tick()
  advance(3499)
  state(manager,'requesting')
  advance(1)
  state(manager,'unavailable','timeout')
  assert.deepEqual(await Promise.all([first,second]),[null,null])
  advance(30000)
  assert.equal(await manager.acquire(),current)
  pending.resolve(late)
  await tick()
  assert.equal(late.destroyed,1)
  state(manager,'ready','',current)
  manager.dispose()
})

test('a stalled bake retires its device once and backs off across car switches',async t=>{
  const stalled=mockDevice(),current=mockDevice()
  const env=setup(t,[adapter(stalled),adapter(current)])
  const {manager,advance}=env
  assert.equal(await manager.acquire(),stalled)
  manager.timeout(stalled)
  await tick()
  state(manager,'unavailable','compute-timeout')
  advance(29999)
  manager.timeout(stalled)
  manager.timeout(null)
  assert.equal(stalled.destroyed,1)
  assert.equal(await manager.acquire(),null)
  assert.equal(env.requests,1)
  advance(1)
  const retry=manager.acquire()
  manager.timeout(null)
  manager.timeout(stalled)
  state(manager,'requesting')
  assert.equal(await retry,current)
  manager.timeout(stalled)
  state(manager,'ready','',current)
  assert.equal(current.destroyed,0)
  manager.dispose()
  manager.timeout(current)
  manager.timeout(null)
  state(manager,'disposed')
  assert.equal(current.destroyed,1)
})

test('timed out adapter never starts a device request',async t=>{
  const pending=deferred()
  const {manager,advance}=setup(t,[pending.promise])
  const first=manager.acquire()
  advance(3500)
  assert.equal(await first,null)
  let opened=false
  pending.resolve({requestDevice(){opened=true}})
  await tick()
  assert.equal(opened,false)
  state(manager,'unavailable','timeout')
})

test('a stale request failure cannot end the next pending acquisition',async t=>{
  const delayed=deferred(),retry=deferred(),current=mockDevice()
  const slow={requestDevice:async()=>{
    await delayed.promise
    throw Error('old driver request failed')
  }}
  const {manager,advance}=setup(t,[slow,adapter(retry.promise)])
  const initial=manager.acquire()
  await tick()
  advance(3500)
  assert.equal(await initial,null)
  advance(30000)
  const next=manager.acquire()
  delayed.resolve()
  await tick()
  state(manager,'requesting')
  assert.equal(manager.acquire(),next)
  retry.resolve(current)
  assert.equal(await next,current)
  manager.dispose()
})

test('page teardown releases pending callers and destroys late resources',async t=>{
  const pending=deferred(),late=mockDevice()
  const {manager}=setup(t,[adapter(pending.promise)])
  const first=manager.acquire()
  await tick()
  manager.dispose()
  assert.equal(await first,null)
  pending.resolve(late)
  await tick()
  assert.equal(late.destroyed,1)
  state(manager,'disposed')
})

test('pre-lost and live device loss each require a fresh adapter',async t=>{
  const dead=mockDevice(),first=mockDevice(),second=mockDevice()
  dead.lose()
  const env=setup(t,[adapter(dead),adapter(first),adapter(second)])
  const {manager}=env
  assert.equal(await manager.acquire(),null)
  state(manager,'lost','device-lost')
  assert.equal(await manager.acquire(),first)
  first.lose()
  await tick()
  state(manager,'lost','device-lost')
  assert.equal(env.requests,2)
  assert.equal(await manager.acquire(),second)
  assert.equal(dead.destroyed,1)
  assert.equal(first.destroyed,1)
  manager.dispose()
})

test('uncaptured errors invalidate only the affected device',async t=>{
  const first=mockDevice(),second=mockDevice()
  const {manager}=setup(t,[adapter(first),adapter(second)])
  assert.equal(await manager.acquire(),first)
  const failure=()=>new Event('uncapturederror',{cancelable:true})
  assert.equal(first.dispatchEvent(failure()),false)
  state(manager,'lost','device-error')
  assert.equal(await manager.acquire(),second)
  assert.equal(first.dispatchEvent(failure()),true)
  assert.equal(first.destroyed,1)
  state(manager,'ready','',second)
  manager.dispose()
})
