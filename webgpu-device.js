const retryDelay=30000
// Cold discrete adapters can take over two seconds to wake. Leave time for
// dispatch and readback inside the AO worker's five-second fallback window.
const startupTimeout=3500

// A native renderer owns its device and may replace it after loss. A slow
// bake can temporarily opt out of compute, but must never tear down the scene.
export function rendererComputeDevice(getRenderer,{allowFallback=false}={}){
  let stalled=null,retryAfter=0
  function current(){
    const renderer=getRenderer()
    if(!renderer?.isWebGPURenderer||renderer.isLost())return null
    const device=renderer.backend.device
    if(!allowFallback&&device.adapterInfo?.isFallbackAdapter)return null
    if(stalled===device&&performance.now()<retryAfter)return null
    stalled=null
    return device
  }
  return {
    acquire(){return Promise.resolve(current())},
    get device(){return current()},
    get status(){return current()?'ready':'unavailable'},
    timeout(device){
      if(!device||device!==current())return
      stalled=device
      retryAfter=performance.now()+retryDelay
    }
  }
}

// WebGL canvases need a separate device for compute.
export function createWebGPUDevice({allowFallback=false}={}){
  let device=null,pending=null,status='idle',reason=''
  let retryAfter=0

  function destroy(candidate){
    if(!candidate)return
    candidate.removeEventListener?.('uncapturederror',onError)
    candidate.destroy?.()
  }

  function lose(candidate,cause,delay=0){
    if(!candidate||candidate!==device)return
    device=null
    status=delay?'unavailable':'lost'
    retryAfter=delay?performance.now()+delay:0
    reason=cause
    destroy(candidate)
  }

  // A stalled pipeline belongs to the device used by that bake. A newer
  // device may already be active by the time the watchdog fires.
  function timeout(candidate){
    lose(candidate,'compute-timeout',retryDelay)
  }

  function onError(event){
    event.preventDefault()
    lose(event.currentTarget,'device-error')
  }

  function finish(request,nextStatus,cause=''){
    if(request!==pending)return
    clearTimeout(request.timer)
    pending=null
    status=nextStatus
    reason=cause
    request.resolve(device)
  }

  // Driver start-up and power transitions can outlast the initial bake.
  // Back off for subsequent car switches without scheduling background work.
  function defer(request,cause){
    if(request!==pending)return
    retryAfter=performance.now()+retryDelay
    finish(request,'unavailable',cause)
  }

  function softwareAdapter(adapter){
    return !allowFallback&&(adapter.info?.isFallbackAdapter??adapter.isFallbackAdapter)
  }

  async function open(request){
    let candidate
    try{
      const gpu=globalThis.navigator?.gpu
      if(!gpu?.requestAdapter)return finish(request,'unavailable','unsupported')
      const adapter=await gpu.requestAdapter({powerPreference:'high-performance'})
      if(request!==pending)return
      if(!adapter)return defer(request,'no-adapter')
      if(softwareAdapter(adapter)){
        return finish(request,'unavailable','fallback-adapter')
      }
      const requiredFeatures=['shader-f16','subgroups'].filter(name=>adapter.features?.has(name))
      const label='APEX body AO'
      try{
        candidate=await adapter.requestDevice({label,requiredFeatures})
      }catch(error){
        if(request!==pending)return
        if(!requiredFeatures.length)throw error
        // A failed device request may consume its adapter. Try the portable
        // shader on a new adapter within the existing acquisition deadline.
        const baseline=await gpu.requestAdapter({powerPreference:'high-performance'})
        if(request!==pending)return
        if(!baseline)return defer(request,'no-adapter')
        if(softwareAdapter(baseline))return finish(request,'unavailable','fallback-adapter')
        candidate=await baseline.requestDevice({label})
      }
      // A timed out or cancelled request can still return a live GPUDevice.
      if(request!==pending)return destroy(candidate)
      // requestDevice can succeed with an already lost device. Give its loss
      // handler a microtask before publishing the device to waiting bakes.
      candidate.lost.then(()=>{
        if(request===pending)finish(request,'lost','device-lost')
        else lose(candidate,'device-lost')
      })
      await Promise.resolve()
      if(request!==pending)return destroy(candidate)
      candidate.addEventListener('uncapturederror',onError)
      device=candidate
      finish(request,'ready')
    }catch{
      defer(request,'request-failed')
      destroy(candidate)
    }
  }

  function acquire(){
    if(pending)return pending.promise
    if(status==='disposed'||device)return Promise.resolve(device)
    if(status==='unavailable'&&(!retryAfter||performance.now()<retryAfter))return Promise.resolve(null)
    // Share initialization across bakes. A lost device is replaced only on
    // demand and always through a fresh adapter.
    const request=pending={}
    retryAfter=0
    status='requesting'
    reason=''
    request.promise=new Promise(resolve=>{request.resolve=resolve})
    request.timer=setTimeout(()=>defer(request,'timeout'),startupTimeout)
    open(request)
    return request.promise
  }

  function dispose(){
    const previous=device
    device=null
    if(pending)return finish(pending,'disposed')
    status='disposed'
    reason=''
    destroy(previous)
  }

  return {
    acquire,timeout,dispose,
    get device(){return device},
    get status(){return status},
    get reason(){return reason}
  }
}
