// Private to one pack and one directory. Four immutable blobs, each at most
// 1 MiB. Workers, GPU handles and temporary object URLs stay decoder-owned.
const files=new Set(['basis_transcoder.js','basis_transcoder.wasm','draco_wasm_wrapper.js','draco_decoder.wasm'])
const limit=1024*1024

async function readLibrary(url,signal){
  const response=await fetch(url,{signal,mode:'same-origin',redirect:'error',credentials:'same-origin'})
  if(!response.ok || response.status===206 || !response.body || signal.aborted){
    throw Error('Missing HD decoder '+url.pathname)
  }
  const reader=response.body.getReader()
  const parts=[], prefix=new Uint8Array(96)
  let bytes=0
  try{
    for(;;){
      const {value,done}=await reader.read()
      if(done) break
      if(signal.aborted || bytes+value.byteLength>limit){
        await reader.cancel().catch(()=>{})
        throw Error('Oversized or cancelled HD decoder')
      }
      if(!value.byteLength) continue
      if(bytes<prefix.length) prefix.set(value.subarray(0,prefix.length-bytes),bytes)
      bytes+=value.byteLength
      parts.push(value)
    }
  }finally{reader.releaseLock()}
  if(signal.aborted || bytes<256) throw Error('Invalid HD decoder')
  if(url.pathname.endsWith('.wasm')){
    if(new DataView(prefix.buffer).getUint32(0,true)!==0x6d736100) throw Error('Invalid decoder module')
  }else if(new TextDecoder().decode(prefix).trimStart().startsWith('<')) throw Error('Not a decoder')
  return new Blob(parts)
}

export function hdDecoderCache(directory){
  const entries=new Map()
  function clear(){
    for(const entry of entries.values()) if(!entry.blob) entry.controller.abort()
    entries.clear()
  }
  function invalidate(name,blob){
    if(blob && entries.get(name)?.blob===blob) entries.delete(name)
  }
  async function get(name,signal){
    if(!files.has(name) || !directory || !/^https?:$/.test(directory.protocol) ||
        directory.origin!==location.origin || signal.aborted) throw Error('Invalid HD decoder request')
    let entry=entries.get(name)
    if(entry?.blob) return entry.blob
    if(!entry){
      const controller=new AbortController()
      entry={controller,readers:0}
      entries.set(name,entry)
      entry.promise=readLibrary(new URL(name,directory),controller.signal).then(blob=>{
        entry.blob=blob
        return blob
      },error=>{
        if(entries.get(name)===entry) entries.delete(name)
        controller.abort()
        throw error
      })
    }
    // One cancelled camera must not interrupt another model using the same
    // decoder. Abort the transport as soon as its final consumer goes away.
    entry.readers++
    return new Promise((resolve,reject)=>{
      function cancel(){
        if(!--entry.readers && !entry.blob && entries.get(name)===entry){
          entries.delete(name)
          entry.controller.abort()
        }
        reject(Error('Cancelled HD decoder request'))
      }
      signal.addEventListener('abort',cancel,{once:true})
      entry.promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel))
    })
  }
  return {get,invalidate,clear}
}
