import assert from 'node:assert/strict'
import {test} from 'node:test'
import {finishRendererStartup} from '../renderer-startup.js'

for(const mode of ['already lost','compile interrupted','frame interrupted','pipeline rejected','ready']){
  test('renderer startup with '+mode,async()=>{
    let lost=mode==='already lost'
    const native={isWebGPURenderer:true,isLost:()=>lost}
    const compatibility={isWebGPURenderer:false}
    const calls=[]
    const pipelineError=new Error('pipeline rejected')
    await finishRendererStartup(native,{
      async warm(renderer){
        calls.push(renderer===native?'native':'compatibility')
        if(renderer!==native)return true
        if(mode==='compile interrupted')return false
        if(mode==='frame interrupted')lost=true
        if(mode==='pipeline rejected')throw pipelineError
        return true
      },
      fallback(renderer,error){
        calls.push('fallback')
        assert.equal(renderer,native)
        if(mode==='pipeline rejected')assert.equal(error,pipelineError)
        else assert.match(error.message,/丢失/)
        return compatibility
      }
    })
    assert.deepEqual(calls,mode==='ready'?['native']:mode==='already lost'?['fallback','compatibility']:['native','fallback','compatibility'])
  })
}

test('WebGL errors propagate without another fallback',async()=>{
  const compatibility={isWebGPURenderer:false},error=new Error('WebGL context creation failed')
  const warm=async()=>{throw error}
  const fallback=()=>assert.fail('WebGL should not fall back')
  await assert.rejects(finishRendererStartup(compatibility,{warm,fallback}),error)
  await assert.rejects(finishRendererStartup({isWebGPURenderer:true,isLost:()=>true},{
    warm,fallback:()=>compatibility
  }),error)
})
