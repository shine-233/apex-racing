// Run from the project root after building. Use the same options on both files.
// node tools/entry-bench.cjs [before.html] [after.html]
// APEX_RENDERER=auto|webgpu|webgl2, APEX_BROWSER=msedge, APEX_ENTRY_RUNS=1
// APEX_ENTRY_SETTINGS accepts a settings JSON object, e.g. {"wet":true,"cam":1}.
// APEX_ENTRY_PROFILE=1 adds GPU API counters. Profile separately from timings.
// APEX_ENTRY_SHORT=1 only measures initial loading and returning to the garage.
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

function recordTransitions({settings,profile,windowMs}){
  localStorage.setItem('apex6.settings',JSON.stringify(settings))
  let active=null
  const samples=window.entrySamples=[]
  const tasks=[]
  let observer
  if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
    observer=new PerformanceObserver(list=>tasks.push(...list.getEntries()))
    observer.observe({type:'longtask'})
  }
  const stats={modules:0,sync:0,async:0,bufferBytes:0,canvasCopies:0}
  if(profile){
    if(window.GPUAdapter){
      const request=GPUAdapter.prototype.requestDevice
      GPUAdapter.prototype.requestDevice=async function(...args){
        const device=await request.apply(this,args)
        device.addEventListener('uncapturederror',e=>console.error(e.error.message))
        return device
      }
    }
    // Hold no command data. Count requests that reach the actual WebGPU API.
    function count(type,method,key){
      const original=type?.prototype[method]
      if(!original)return
      type.prototype[method]=function(...args){
        if(key==='bufferBytes'){
          const [,,data,offset=0,size]=args
          const stride=data.BYTES_PER_ELEMENT??1
          stats[key]+=size==null?data.byteLength-offset*stride:size*stride
        }else stats[key]++
        return original.apply(this,args)
      }
    }
    count(window.GPUDevice,'createShaderModule','modules')
    count(window.GPUDevice,'createRenderPipeline','sync')
    count(window.GPUDevice,'createRenderPipelineAsync','async')
    count(window.GPUQueue,'writeBuffer','bufferBytes')
    count(window.GPUQueue,'copyExternalImageToTexture','canvasCopies')
  }
  function gpuDelta(before){
    if(!profile||document.getElementById('render').dataset.renderer!=='webgpu')return
    return Object.fromEntries(Object.keys(stats).map(key=>[key,stats[key]-before[key]]))
  }
  const byId=id=>document.getElementById(id)
  const round=n=>Math.round(n*10)/10
  const actions=new Set(['go','back','next','prev'])
  document.addEventListener('click',event=>{
    const id=event.target.closest('button')?.id
    if(active||!actions.has(id))return
    active={id,at:performance.now(),before:{...stats},car:byId('model').textContent,stages:[]}
  },true)
  function ready(){
    if(!active||active.ready!=null)return
    const {id,car,stages,at}=active
    if(id==='go'){
      const stage=byId('gridStages')?.querySelectorAll('.active').length
      if(stage&&stages.at(-1)?.stage!==stage)stages.push({stage,ms:round(performance.now()-at)})
      if(!byId('loading').hidden||byId('hud').hidden||!byId('garage').hidden)return
    }else if(id==='back'){
      if(byId('garage').hidden||!byId('hud').hidden)return
    }else if(byId('model').textContent===car)return
    const time=performance.now()
    active.ready=round(time-at)
    const render=byId('render')
    const gpuAtReady={...stats}
    const frames=[]
    let prev=time
    function frame(){
      const now=performance.now()
      frames.push(now-prev)
      prev=now
      // Two callbacks bracket a paint opportunity. Neither callback is a
      // display timestamp. Actual WebGPU completions are reported separately.
      if(frames.length===2)active.paintOpportunity=round(now-at)
      if(frames.length<3||now-time<windowMs){requestAnimationFrame(frame);return}
      const {id,ready,paintOpportunity,before}=active
      if(observer)tasks.push(...observer.takeRecords())
      const blocking=tasks.filter(t=>t.startTime+t.duration>at&&t.startTime<time)
      const gaps=frames.slice(1).sort((a,b)=>a-b)
      const native=render.frameStats
      samples.push({
        id,ready,paintOpportunity,stages,car:byId('model').textContent,
        circuit:byId('circuit').textContent,scale:render.dataset.scale,
        longestTask:observer?round(Math.max(0,...blocking.map(t=>t.duration))):null,
        firstCallback:round(frames[0]),window:round(now-time),callbacks:frames.length,
        p95Gap:round(gaps[Math.ceil(.95*gaps.length)-1]),worstGap:round(gaps.at(-1)),
        over50:gaps.filter(ms=>ms>50).length,
        native:native&&{submitted:native.submitted,completed:native.completed,skipped:native.skipped},
        toReady:gpuDelta(before),afterReady:gpuDelta(gpuAtReady)
      })
      active=null
    }
    requestAnimationFrame(frame)
  }
  // Attach only to transition controls once the initial garage is visible.
  window.watchEntry=()=>{
    const changes=new MutationObserver(ready)
    for(const id of ['hud','garage','loading'])changes.observe(byId(id),{attributes:true,attributeFilter:['hidden']})
    changes.observe(byId('model'),{subtree:true,childList:true,characterData:true})
    const grid=byId('gridStages')
    if(grid)changes.observe(grid,{subtree:true,attributes:true,attributeFilter:['class']})
  }
}

async function measure(browser,file,options){
  const url=pathToFileURL(file)
  if(options.renderer!=='auto')url.searchParams.set('renderer',options.renderer)
  const page=await browser.newPage({viewport:{width:1280,height:720},offline:true,serviceWorkers:'block'})
  page.setDefaultTimeout(120000)
  const errors=[]
  page.on('pageerror',error=>{if(!errors.length)console.error(error.message);errors.push(error.message)})
  page.on('console',message=>{
    if(message.type()==='error'||/GPUValidationError|uncaptured WebGPU error|device lost|invalid (bind group|render pipeline)/i.test(message.text())){
      if(errors.length<6)errors.push(message.text().slice(0,1800))
    }
  })
  page.on('request',request=>{
    if(!request.url().startsWith('blob:')&&request.url()!==url.href)errors.push('Unexpected request '+request.url().slice(0,100))
  })
  try{
    await page.addInitScript(recordTransitions,options)
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>document.querySelector('#loading')?.hidden||/失败|无法解压/.test(document.querySelector('#loadingText')?.textContent),null,{timeout:60000})
    assert.ok(await page.locator('#loading').isHidden(),'Garage unavailable')
    const backend=await page.locator('#render').getAttribute('data-renderer')
    const adapter=backend==='webgl2'?await page.evaluate(()=>{
      const gl=document.getElementById('render').getContext('webgl2')
      const ext=gl?.getExtension('WEBGL_debug_renderer_info')
      return gl?.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
    }):undefined
    console.log(JSON.stringify({file,backend,adapter,garageReady:true}))
    assert.ok(['webgpu','webgl2'].includes(backend),'Missing renderer')
    if(options.renderer!=='auto')assert.equal(backend,options.renderer,'Renderer fallback')
    const car=await page.textContent('#model')
    assert.ok(car.trim())
    await page.evaluate(()=>window.watchEntry())
    const results={}
    for(const [name,id] of [['first','go'],['return','back'],['repeat','go'],['secondReturn','back'],['nextCar','next'],['originalCar','prev']]){
      if(id==='back')await page.keyboard.press('Escape')
      await page.locator('#'+id).click({timeout:20000})
      await page.waitForFunction(n=>window.entrySamples.length>n||document.querySelector('#graphics[open],#dialog[open]'),Object.keys(results).length,{timeout:id==='go'?150000:30000})
      const sample=await page.evaluate(()=>window.entrySamples.at(-1))
      assert.equal(sample?.id,id,'Missing transition '+name)
      assert.equal(await page.locator('#graphics[open],#dialog[open]').count(),0,'Unexpected dialog after '+name)
      assert.deepEqual(errors,[])
      if(name==='nextCar')assert.notEqual(sample.car,car)
      else assert.equal(sample.car,car)
      if(id==='go'&&sample.native)assert.ok(sample.native.submitted>0,'No WebGPU frame submitted after loading')
      if(name==='repeat')assert.equal(sample.circuit,results.first.circuit)
      results[name]=sample
      console.log(JSON.stringify({file,backend,name,...sample}))
      if(name==='return'&&options.short)break
    }
    return {backend,results}
  }catch(error){
    console.error({file,errors,status:await page.evaluate(()=>({
      loading:document.querySelector('#loadingText')?.textContent,
      dialog:document.querySelector('dialog[open]')?.textContent.slice(0,300),
      backend:document.querySelector('#render')?.dataset.renderer,
      completed:window.entrySamples?.map(s=>s.id)
    })).catch(()=>null)})
    throw error
  }finally{await page.close()}
}

function summary(file,runs){
  return Object.keys(runs[0].results).map(name=>{
    const values=runs.map(run=>run.results[name])
    function median(key){
      const list=values.map(x=>x[key]).sort((a,b)=>a-b)
      if(!list.every(Number.isFinite))return null
      const mid=list.length>>1
      return +((list[mid]+list[list.length-1-mid])/2).toFixed(1)
    }
    return {file,name,ready:median('ready'),paintOpportunity:median('paintOpportunity'),
      longestTask:median('longestTask'),p95Gap:median('p95Gap'),worstGap:median('worstGap'),over50:median('over50')}
  })
}

async function run(){
  const options={renderer:process.env.APEX_RENDERER||'auto',channel:process.env.APEX_BROWSER||'msedge',
    runs:Number(process.env.APEX_ENTRY_RUNS||1),profile:process.env.APEX_ENTRY_PROFILE==='1',
    windowMs:Number(process.env.APEX_ENTRY_WINDOW_MS||1000),short:process.env.APEX_ENTRY_SHORT==='1',
    settings:{race:true,raceOptics:{mode:'natural'},...JSON.parse(process.env.APEX_ENTRY_SETTINGS||'{}'),sound:false}}
  assert.ok(['auto','webgl2','webgpu'].includes(options.renderer))
  assert.ok(Number.isSafeInteger(options.runs)&&options.runs>0)
  assert.ok(Number.isFinite(options.windowMs)&&options.windowMs>=100)
  const files=process.argv.slice(2)
  if(!files.length)files.push('dist-offline/APEX.html')
  const builds=files.map(file=>({file,runs:[]}))
  let reference
  for(let round=0;round<options.runs;round++){
    for(const build of round%2?[...builds].reverse():builds){
      // Keep a single GPU process through the garage round trip but avoid
      // lending its compiled shader cache to the other build.
      const browser=await chromium.launch({channel:options.channel,headless:true,args:['--enable-unsafe-swiftshader']})
      try{
        console.log(JSON.stringify({browser:browser.version(),round:round+1,options}))
        const run=await measure(browser,build.file,options)
        reference??=run
        assert.equal(run.backend,reference.backend,'Renderer changed between runs')
        assert.equal(run.results.first.circuit,reference.results.first.circuit,'Circuit changed between runs')
        assert.equal(run.results.first.car,reference.results.first.car,'Car changed between runs')
        build.runs.push(run)
      }finally{await browser.close()}
    }
  }
  console.log('Median elapsed milliseconds from click, callback intervals in milliseconds, over50 counts intervals above 50 ms')
  console.table(builds.flatMap(({file,runs})=>summary(file,runs)))
}
run().catch(error=>{console.error(error);process.exitCode=1})
