// The current selection is the queue. Removing a slot also removes any work
// that has not started, even if a cancelled fetch takes a while to settle.
const priorities=['body','cockpit','landmark','landscape']
const drivingPriorities=['cockpit','body','landmark','landscape']
export function startHdLoads(slots,byteLimit,load,driving=false){
  let active=0, bytes=0
  for(const slot of slots.values()){
    if(!slot.loading) continue
    active++
    bytes+=slot.asset.bytes
  }
  // Hold the permit through parsing, so fast local servers cannot pile up
  // large downloaded buffers while the decoder is busy with another GLB.
  for(const kind of driving?drivingPriorities:priorities){
    if(active>=2) break
    // Keep a lane available to a new driver view. In a race, heavy scenery
    // starts only after the car is ready, one background model at a time.
    if(driving && active && (kind==='landmark'||kind==='landscape')) break
    const slot=slots.get(kind)
    if(!slot || slot.loading || slot.failed || slot.pending || slot.mounted) continue
    if(bytes+slot.asset.bytes>byteLimit) continue
    slot.loading=true
    active++
    bytes+=slot.asset.bytes
    load(slot)
  }
}

// GLTFLoader parses JSON and assembles the object tree on the main thread.
// Yield the current frame before that work, including on a warm cache hit.
export function waitForHdFrame(signal,timeout=450){
  if(signal.aborted) return Promise.resolve()
  return new Promise(resolve=>{
    const idle=typeof requestIdleCallback==='function' && typeof cancelIdleCallback==='function'
    const id=idle?requestIdleCallback(finish,{timeout}):setTimeout(finish,16)
    function finish(){
      signal.removeEventListener('abort',cancel)
      resolve()
    }
    function cancel(){
      if(idle) cancelIdleCallback(id)
      else clearTimeout(id)
      finish()
    }
    signal.addEventListener('abort',cancel,{once:true})
  })
}

// A shared GLB may be published under several vehicle or venue keys. Only
// share its bytes. The pack validates each destination's model contract.
export function hdSourceKey(asset){
  return asset.file && asset.sha256 ? asset.file+':'+asset.bytes+':'+asset.sha256 : asset
}

// Retain only verified, encoded GLBs. Bound both storage and the number of
// small entries so repeatedly browsing the garage never pins every vehicle.
export function hdSourceCache(limit){
  const sources=new Map()
  let used=0
  function drop(key){
    const source=sources.get(key)
    if(!source) return
    sources.delete(key)
    used-=source.size
    return source
  }
  return {
    delete(asset){return drop(hdSourceKey(asset))?.value},
    get(asset){
      const key=hdSourceKey(asset)
      const source=drop(key)
      if(!source || source.value.data.byteLength!==asset.bytes) return
      sources.set(key,source)
      used+=asset.bytes
      return source.value
    },
    set(asset,source){
      if(asset.bytes>limit || source.data.byteLength!==asset.bytes) return
      const key=hdSourceKey(asset)
      drop(key)
      while(sources.size>=64 || used+asset.bytes>limit) drop(sources.keys().next().value)
      sources.set(key,{size:asset.bytes,value:source})
      used+=asset.bytes
    },
    clear(){sources.clear();used=0}
  }
}
