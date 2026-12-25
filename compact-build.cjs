const fs=require('node:fs')
const path=require('node:path')
const {gzipSync,gunzipSync}=require('node:zlib')

// Serialized into both the page and its optional local workers. Keep each
// part as bytes: a boundary may cut through a UTF-8 character in the script.
async function inflate(encoded){
  let bytes
  if(encoded instanceof Uint8Array)bytes=encoded
  else if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(encoded)
  else{
    const binary=atob(encoded)
    bytes=new Uint8Array(binary.length)
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
  }
  const stream=new DecompressionStream('gzip')
  const output=new Response(stream.readable)
  const writer=stream.writable.getWriter()
  const [result]=await Promise.all([output.blob(),writer.write(bytes),writer.close()])
  return result
}

function unpackGame(loader,inflate,count){
  const label=document.getElementById('loadingText')
  label.textContent='正在解压游戏…'
  // The shell and its fonts can settle while JS is still being inflated. Only
  // the game script sees these promises, including its inline fallback.
  const layout=new Promise(resolve=>requestAnimationFrame(()=>resolve()))
    .then(()=>document.fonts?.ready).then(()=>{})
  let adapter
  try{
    const query=new URLSearchParams(location.search)
    const override=query.get('renderer')
    if(!document.hidden&&navigator.gpu?.requestAdapter&&query.get('webgpu')!=='0'&&override!=='webgl2'){
      const choice=override==='webgpu'?override:JSON.parse(localStorage.getItem('apex6.settings'))?.renderer
      if(choice==null||choice==='auto'||choice==='webgpu'){
        // Only select the adapter. The renderer still owns the device request,
        // feature negotiation, software fallback policy and recovery sequence.
        adapter=navigator.gpu.requestAdapter({powerPreference:'high-performance'})
        adapter.catch(()=>{}) // graphicsDevice observes the rejection after boot
      }
    }
  }catch{adapter=undefined} // Storage or the GPU API may be unavailable on file:.
  const parts=[],pool=[]
  let workerURL
  function createDecoder(url){
    let worker=url?new Worker(url):null
    let pending,previous=Promise.resolve()
    function stop(){
      worker?.terminate()
      worker=null
      pending?.(null)
    }
    if(worker){
      worker.onerror=event=>{event.preventDefault();stop()}
      worker.onmessageerror=stop
      worker.onmessage=event=>pending?.(event.data)
    }
    async function decode(payload){
      if(worker){
        const result=await new Promise(resolve=>{
          pending=resolve
          try{
            // Transfer the native decoder's bytes without structured-cloning
            // megabytes of HTML text. Older browsers do their atob loop off-thread.
            if(Uint8Array.fromBase64){
              const bytes=Uint8Array.fromBase64(payload)
              worker.postMessage(bytes,[bytes.buffer])
            }else worker.postMessage(payload)
          }catch{stop()}
        })
        pending=null
        if(result!==null)return result
        stop()
      }
      // Retain the part until its worker succeeds, so a blocked worker
      // (including a late error under file://) can retry on this page.
      return inflate(payload)
    }
    function submit(payload){
      const result=previous.then(()=>decode(payload))
      previous=result.then(()=>{},()=>{})
      return result
    }
    return {submit,stop}
  }
  // Start workers before the HTML parser reaches the first large data block.
  // There is at most one in-flight inflate per worker or main-thread decoder.
  try{
    if(count>1&&typeof Worker==='function'){
      const source='self.onmessage=event=>('+inflate+')(event.data).then(value=>self.postMessage(value),()=>self.postMessage(null))'
      workerURL=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
      const cores=navigator.hardwareConcurrency||2
      const limit=navigator.deviceMemory<=2?1:Math.max(1,Math.floor(cores/2))
      for(let i=0;i<Math.min(limit,count);i++)pool.push(createDecoder(workerURL))
    }
  }catch{ /* Reuse any workers that did start. */ }
  if(!pool.length)pool.push(createDecoder())

  async function loadScript(script){
    // Let the browser stream the script from the local Blob instead of copying
    // the entire decompressed program into a DOM text node on the main thread.
    const create=()=>Object.assign(document.createElement('script'),{apexAdapter:adapter,apexLayout:layout})
    const game=create()
    let url
    try{
      url=URL.createObjectURL(script)
      await new Promise((resolve,reject)=>{
        game.onload=resolve
        game.onerror=reject
        game.src=url
        loader.before(game)
      })
    }catch{
      const inline=create()
      inline.textContent=await script.text()
      loader.before(inline)
      inline.remove()
    }finally{
      game.remove()
      if(url)URL.revokeObjectURL(url)
    }
  }
  async function finish(notes){
    // Let the decoders go before script compilation and first-frame work spin
    // up sky, pavement and body workers. Blob text is decoded just once, here.
    Promise.allSettled([...parts,notes]).then(()=>{
      for(const decoder of pool)decoder.stop()
      if(workerURL)URL.revokeObjectURL(workerURL)
    })
    const notices=notes.then(blob=>blob.text()).then(text=>{document.getElementById('licenses').content.textContent=text})
    const game=Promise.all(parts).then(blobs=>{
      if(blobs.length!==count)throw Error('Incomplete APEX script')
      label.textContent='正在装载车库…'
      return loadScript(new Blob(blobs,{type:'text/javascript;charset=utf-8'}))
    })
    const results=await Promise.allSettled([game,notices])
    loader.remove()
    const failure=results.find(result=>result.status==='rejected')
    if(failure){
      label.textContent='无法解压游戏。请用新版 Edge 或 Chrome 打开完整的 APEX.html。'
      console.error(failure.reason)
    }
  }
  loader.consume=marker=>{
    const data=marker.previousElementSibling
    const notes=data.id==='notes-gzip'
    const result=pool[parts.length%pool.length].submit(data.textContent)
    data.remove()
    marker.remove()
    if(notes)finish(result)
    else parts.push(result)
  }
}

function pack(data,notes=false){
  const gzip=gzipSync(data,{level:9,memLevel:notes?8:7})
  const encoded=gzip.toString('base64')
  if(!gunzipSync(Buffer.from(encoded,'base64')).equals(data))throw Error('Compression mismatch')
  // Raw-text data has no tags or entities. The tiny following script runs
  // exactly once the part is complete, independent of the browser's read size.
  return Buffer.from('<script type="application/octet-stream"'+(notes?' id="notes-gzip"':'')+'>'+encoded+
    '</script><script>document.getElementById("game-gzip").consume(document.currentScript)</script>')
}

function compactHTML(html){
  const start=html.indexOf('<script>'),end=html.indexOf('</script>',start)
  const opening='<template id="licenses">'
  const notes=html.indexOf(opening,end),close=html.indexOf('</template>',notes)
  if(start<0||end<=start+8||notes<end||close<=notes+opening.length||html.includes('id="game-gzip"')||html.indexOf('<script>',end)!==-1){
    throw Error('Expected a standard APEX build')
  }
  const notices=html.toString('utf8',notes+opening.length,close)
    .replaceAll('&lt;','<').replaceAll('&amp;','&').replace(/\r\n?/g,'\n')
  const script=html.subarray(start+8,end)
  // A few independent gzip members preserve long compression windows while
  // allowing parsing, decoding and inflation to overlap on local and HD builds.
  const count=Math.min(4,Math.ceil(script.length/(1536*1024)))
  const size=Math.ceil(script.length/count)
  const output=[
    html.subarray(0,start),
    html.subarray(end+'</script>'.length,notes+opening.length),
    Buffer.from('</template><script id="game-gzip">('+unpackGame+')(document.currentScript,'+inflate+','+count+')</script>')
  ]
  for(let offset=0;offset<script.length;offset+=size)output.push(pack(script.subarray(offset,offset+size)))
  output.push(pack(Buffer.from(notices),true),html.subarray(close+'</template>'.length))
  return Buffer.concat(output)
}
module.exports={compactHTML}
if(require.main===module){
  const input=process.argv[2]||'dist-raw/APEX.html'
  const target=path.join(path.dirname(input),'APEX-compact.html')
  const html=fs.readFileSync(input),compact=compactHTML(html)
  fs.writeFileSync(target,compact)
  console.log(target,compact.length,'bytes, saved',((1-compact.length/html.length)*100).toFixed(1)+'%')
}
