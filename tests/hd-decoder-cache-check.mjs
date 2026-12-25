import assert from 'node:assert/strict'
import {hdDecoderCache} from '../hd-decoder-cache.js'

const page=new URL('https://example.invalid/game/APEX.html')
const directory=new URL('./hd/',page)
const cache=hdDecoderCache(directory)
const name='basis_transcoder.wasm'
const bytes=new Uint8Array(256)
bytes.set([0,97,115,109])
const saved=['location','fetch'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)])
try{
  const requests=[]
  Object.defineProperty(globalThis,'location',{configurable:true,value:page})
  globalThis.fetch=(url,options)=>new Promise((resolve,reject)=>{
    const {signal}=options
    signal.addEventListener('abort',()=>reject(Error('Stopped')),{once:true})
    requests.push({url,options,reply:body=>resolve(new Response(body))})
  })
  const first=new AbortController(),second=new AbortController()
  const get=()=>cache.get(name,second.signal)
  await assert.rejects(hdDecoderCache(null).get(name,first.signal))
  await assert.rejects(hdDecoderCache(new URL('https://elsewhere.invalid/')).get(name,first.signal))
  await assert.rejects(cache.get('../'+name,first.signal))
  assert.equal(requests.length,0)
  const one=cache.get(name,first.signal),two=get()
  assert.equal(requests.length,1)
  assert.equal(requests[0].url.href,new URL(name,directory).href)
  assert.equal(requests[0].options.mode,'same-origin')
  assert.equal(requests[0].options.redirect,'error')
  first.abort()
  await assert.rejects(one)
  assert(!requests[0].options.signal.aborted)
  requests[0].reply(new ReadableStream({start(stream){
    stream.enqueue(bytes.subarray(0,2))
    stream.enqueue(bytes.subarray(2))
    stream.close()
  }}))
  const blob=await two
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),bytes)
  assert.equal(await get(),blob)
  assert.equal(requests.length,1)
  cache.invalidate(name,blob)
  const broken=get()
  requests[1].reply(new Uint8Array(256))
  await assert.rejects(broken,/Invalid decoder module/)
  const large=get()
  requests[2].reply(new Uint8Array(1024*1024+1))
  await assert.rejects(large,/Oversized/)
  const replacement=get()
  requests[3].reply(bytes)
  const next=await replacement
  assert.notEqual(next,blob)
  cache.invalidate(name,blob)
  assert.equal(await get(),next)
  cache.clear()
  const pending=get()
  cache.clear()
  assert(requests[4].options.signal.aborted)
  await assert.rejects(pending)
  const cancelled=get()
  second.abort()
  assert(requests[5].options.signal.aborted)
  await assert.rejects(cancelled)
}finally{
  cache.clear()
  for(const [key,descriptor] of saved){
    if(descriptor) Object.defineProperty(globalThis,key,descriptor)
    else delete globalThis[key]
  }
}
