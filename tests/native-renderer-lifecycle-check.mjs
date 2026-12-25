import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createRequire} from 'node:module'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {Script} from 'node:vm'
import {buildSync} from 'esbuild'

// Use the same Three r170 implementation as the game, including its private
// Animation loop. Only the browser APIs and the GPU device are simulated.
const root=fileURLToPath(new URL('../',import.meta.url))
const three=path.dirname(createRequire(import.meta.url).resolve('three/src/Three.js'))
const native=path.join(root,'three-native.js')
const bundle=buildSync({
  stdin:{contents:"export {createNativeRenderer} from './native-renderer.js'; export {WebGPURenderer} from 'three/webgpu'",resolveDir:root},
  alias:{three:path.join(three,'Three.js'),'three/src':three,'three/addons':path.resolve(three,'../examples/jsm'),
    'three/webgpu':native,'three/tsl':native},
  bundle:true,target:'es2022',format:'iife',globalName:'apex',write:false
})
const game=new Script(bundle.outputFiles[0].text+'\napex')
const flush=()=>new Promise(resolve=>setImmediate(resolve))

function setup(){
  const frames=new Map(),warnings=[]
  let next=0,lose
  const calls={cancel:0,destroy:0,dispose:0,adapter:0}
  const self={
    requestAnimationFrame(callback){frames.set(++next,callback);return next},
    cancelAnimationFrame(id){calls.cancel++;frames.delete(id)}
  }
  const device={
    features:new Set(),limits:{maxTextureDimension2D:4096,minUniformBufferOffsetAlignment:256},
    lost:new Promise(resolve=>{lose=()=>resolve({reason:'unknown'})}),
    createTexture:()=>({destroy(){}}),
    destroy(){calls.destroy++;lose()}
  }
  const context={configure(){}}
  const canvas={width:32,height:32,getContext:()=>context}
  const navigator={userAgent:'Node',gpu:{
    getPreferredCanvasFormat:()=>'bgra8unorm',
    async requestAdapter(){calls.adapter++;return {features:new Set(),requestDevice:async()=>device}}
  }}
  const {createNativeRenderer,WebGPURenderer}=game.runInNewContext({
    self,navigator,GPUTextureUsage:{RENDER_ATTACHMENT:16,COPY_SRC:1},performance,setTimeout,clearTimeout,
    console:{...console,warn:(...args)=>warnings.push(args)}
  })
  const proto=WebGPURenderer.prototype,dispose=proto.dispose
  proto.dispose=function(){calls.dispose++;dispose.call(this)}
  async function stopped(cancel=1,disposed=1){
    await flush()
    assert.equal(frames.size,0,'Three animation still scheduled')
    assert.deepEqual(calls,{cancel,destroy:1,dispose:disposed,adapter:1})
  }
  return {canvas,context,device,lose,frames,warnings,proto,stopped,open:options=>createNativeRenderer({canvas,...options})}
}

test('renderer constructor failure destroys the acquired device',async()=>{
  const env=setup(),error=Error('canvas unavailable')
  env.canvas.setAttribute=()=>{throw error}
  await assert.rejects(env.open(),e=>e===error)
  await env.stopped(0,0)
})

for(const stage of ['before animation','after animation','lost during init','lost after init','install']){
  test('native initialization cleanup, '+stage,async()=>{
    const env=setup(),error=Error(stage),init=env.proto.init
    if(stage==='before animation')env.context.configure=()=>{throw error}
    if(stage==='lost during init')env.context.configure=()=>env.lose()
    if(stage==='install')Object.defineProperty(env.device.limits,'minUniformBufferOffsetAlignment',{get(){throw error}})
    env.proto.init=async function(){
      await init.call(this)
      assert.equal(env.frames.size,1)
      if(stage==='after animation')throw error
      if(stage==='lost after init'){env.lose();await Promise.resolve()}
    }
    let notifications=0
    const count=()=>notifications++
    await assert.rejects(env.open({onLost:count,onRestored:count,onRestoreFailed:count}),
      stage.startsWith('lost')?/WebGPU initialization failed/:e=>e===error)
    await env.stopped(stage==='before animation'?0:1,stage.endsWith('animation')?0:1)
    assert.equal(notifications,0)
  })
}

test('a failed cleanup preserves the original setup error and cancels the Three frame',async()=>{
  const env=setup(),error=Error('install'),cleanup=Error('backend'),init=env.proto.init
  env.proto.init=async function(){await init.call(this);this.backend.dispose=()=>{throw cleanup}}
  Object.defineProperty(env.device.limits,'minUniformBufferOffsetAlignment',{get(){throw error}})
  await assert.rejects(env.open(),e=>e===error)
  await env.stopped()
  assert.equal(env.warnings[0]?.[1],cleanup)
})

test('onLost failure still drains the renderer and reports the original error once',async()=>{
  const env=setup(),error=Error('loss handler'),reported=[]
  const renderer=await env.open({onLost(){throw error},onRestored:assert.fail,onRestoreFailed:e=>reported.push(e)})
  renderer.passTimer={release(){throw Error('timer')}}
  env.lose()
  await env.stopped()
  assert.equal(reported.length,1)
  assert.equal(reported[0],error)
  renderer.dispose()
  await env.stopped()
})

for(const fail of [false,true]){
  test('device loss runs the race disposal hook, '+(fail?'throwing':'chained'),async()=>{
    const env=setup(),error=Error('race disposal'),reported=[]
    const renderer=await env.open({onLost:()=>false,onRestored:assert.fail,onRestoreFailed:e=>reported.push(e)})
    const dispose=renderer.dispose
    let calls=0
    renderer.dispose=()=>{
      calls++
      renderer.dispose=dispose
      if(fail)throw error
      dispose()
    }
    env.lose()
    await env.stopped()
    assert.equal(calls,1)
    assert.equal(reported.length,fail?1:0)
    if(fail)assert.equal(reported[0],error)
    renderer.dispose()
    await env.stopped()
  })
}

test('dispose drains later resources after errors and stays idempotent',async()=>{
  const env=setup(),renderer=await env.open(),error=Error('timer'),released=[]
  renderer.passTimer={release(){released.push('timer');throw error}}
  renderer._frameBufferTarget={dispose(){released.push('target');throw Error('target')}}
  renderer.backend.dispose=()=>{released.push('backend');throw Error('backend')}
  assert.throws(()=>renderer.dispose(),e=>e===error)
  renderer.dispose()
  await env.stopped()
  assert.deepEqual(released,['timer','target','backend'])
})

test('normal shutdown cancels the latest frame exactly once',async()=>{
  const env=setup(),renderer=await env.open({onLost:assert.fail})
  const [[id,callback]]=env.frames
  env.frames.delete(id)
  callback(16)
  assert.equal(env.frames.size,1)
  renderer.dispose();renderer.dispose()
  await env.stopped()
})
