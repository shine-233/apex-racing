import {hdSourceKey} from './hd-pipeline.js'

const glbHeaderBytes=12
const glbMagic=0x46546c67

// A different target (including a different car) may still use an active
// transfer. Each consumer owns its decoding work and can leave independently.
// Digest verification belongs to the transfer, model validation to the slot.
export function hdTransfers(read){
  const jobs=new Map()
  return function acquire(asset,signal,reload,progress,background=false){
    if(signal.aborted) return Promise.reject(Error('Cancelled HD load'))
    const key=(reload?'reload:':'default:')+hdSourceKey(asset)
    let job=jobs.get(key)
    if(!job){
      const controller=new AbortController()
      job={controller,bytes:0,listeners:new Set()}
      jobs.set(key,job)
      job.result=read(asset,controller,reload,bytes=>{
        job.bytes=bytes
        for(const listener of job.listeners) listener(bytes)
      },background).finally(()=>{
        if(jobs.get(key)===job) jobs.delete(key)
      })
    }
    return new Promise((resolve,reject)=>{
      const report=bytes=>progress(bytes)
      function cancel(){
        job.listeners.delete(report)
        if(!job.listeners.size && jobs.get(key)===job){
          jobs.delete(key)
          job.controller.abort()
        }
        reject(Error('Cancelled HD load'))
      }
      job.listeners.add(report)
      signal.addEventListener('abort',cancel,{once:true})
      if(job.bytes) report(job.bytes)
      job.result.then(resolve,reject).finally(()=>{
        job.listeners.delete(report)
        signal.removeEventListener('abort',cancel)
      })
    })
  }
}

// Validate the container prefix before allocating the manifest-sized buffer.
// Response chunks can split the prefix at any byte.
export function hdDownloadBuffer(limit,glb,headers){
  // Fetch exposes decoded chunks but keeps Content-Length in wire bytes.
  // When compressed or unframed, rely on the stream limits below instead.
  const size=headers?.get('content-length')
  const encoding=headers?.get('content-encoding')?.trim().toLowerCase()
  let expected
  if(size!=null && (!encoding || encoding==='identity')){
    const declared=Number(size)
    if(!/^\d+$/.test(size.trim()) || !Number.isSafeInteger(declared) || declared===0 ||
        declared>limit || (glb && declared!==limit)) throw Error('Invalid HD response length')
    expected=declared
  }
  // The catalogue limit is a ceiling. Allocate its real size when framed
  // and grow by chunks for compressed manifests with unknown decoded size.
  let data=glb?null:new Uint8Array(expected??0)
  let length=0
  let header
  return {
    append(chunk,ownChunk=false){
      const end=length+chunk.byteLength
      if(end>(expected??limit))throw Error('Oversized HD response')
      if(!glb && end>data.byteLength){
        const grown=new Uint8Array(Math.min(limit,Math.max(end,8192,data.byteLength*2)))
        grown.set(data)
        data=grown
      }
      if(!data){
        if(length || end<glbHeaderBytes){
          header??=new Uint8Array(glbHeaderBytes)
          header.set(chunk.subarray(0,glbHeaderBytes-length),length)
          if(end<glbHeaderBytes)return length=end
        }
        const prefix=length?header:chunk
        const view=new DataView(prefix.buffer,prefix.byteOffset,glbHeaderBytes)
        if(view.getUint32(0,true)!==glbMagic||view.getUint32(4,true)!==2||view.getUint32(8,true)!==limit){
          throw Error('Invalid HD GLB header')
        }
        // A fetch reader may hand over a complete file. Only adopt dedicated
        // buffers; a subarray can expose unrelated bytes before/after the GLB.
        if(ownChunk && !length && end===limit && chunk.byteOffset===0 &&
            chunk.buffer instanceof ArrayBuffer && chunk.buffer.byteLength===limit){
          data=chunk
          return length=end
        }
        data=new Uint8Array(limit)
        if(length)data.set(header.subarray(0,length))
      }
      data.set(chunk,length)
      length=end
      return length
    },
    finish(){
      if(glb&&(!data||length!==limit))throw Error('Truncated GLB')
      if(expected!==undefined && expected!==length)throw Error('Truncated HD response')
      return length===data.byteLength?data.buffer:data.buffer.slice(0,length)
    }
  }
}
