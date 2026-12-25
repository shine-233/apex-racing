// node tools/startup-bench.cjs [before.html] [after.html]
// Set APEX_STARTUP_RUNS, APEX_BROWSER, APEX_RENDERER or APEX_STARTUP_FALLBACK=1.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

function observeStartup(fallback){
  if(fallback){
    Object.defineProperty(window,'Worker',{value:undefined})
    Object.defineProperty(Uint8Array,'fromBase64',{value:undefined})
  }
  const sample=window.apexStartupSample={}
  // Apply the same probes to old and new files without changing the game.
  const observer=new MutationObserver(records=>{
    for(const record of records){
      if(record.target.id==='loading'&&record.target.hidden){
        observer.disconnect()
        sample.garageReady=performance.now()
        // Two animation callbacks bracket a paint opportunity. This is not a
        // hardware timestamp for display scanout or GPU completion.
        requestAnimationFrame(()=>requestAnimationFrame(()=>{sample.afterPaint=performance.now()}))
        return
      }
      if(!sample.scriptQueued&&record.target===document.body){
        for(const node of record.addedNodes){
          if(node.tagName==='SCRIPT'&&node.src.startsWith('blob:'))sample.scriptQueued=performance.now()
        }
      }
    }
  })
  observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
  document.addEventListener('load',event=>{
    if(event.target.tagName==='SCRIPT'&&event.target.src.startsWith('blob:'))sample.scriptLoaded=performance.now()
  },true)
}

async function measure(browser,entry,options){
  const page=await browser.newPage({viewport:{width:1280,height:720},offline:true,serviceWorkers:'block'})
  page.setDefaultTimeout(120000)
  const errors=[],requests=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',request=>{
    const url=request.url()
    if(!url.startsWith('blob:')&&url!==entry.url)requests.push(url)
  })
  try{
    await page.addInitScript(observeStartup,options.fallback)
    await page.goto(entry.url,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>{
      const label=document.getElementById('loadingText')
      return window.apexStartupSample.afterPaint||/失败|无法解压/.test(label?.textContent)
    })
    const result=await page.evaluate(async()=>{
      const text=document.getElementById('licenses').content.textContent
      const bytes=new TextEncoder().encode(text)
      const digest=await crypto.subtle.digest('SHA-256',bytes)
      return {
        times:window.apexStartupSample,
        label:document.getElementById('loadingText').textContent,
        model:document.getElementById('model').textContent.trim(),
        renderer:document.getElementById('render').dataset.renderer,
        licenseBytes:bytes.length,licenseHash:Array.from(new Uint8Array(digest)).join('-')
      }
    })
    assert.deepEqual(errors,[])
    assert.deepEqual(requests,[])
    assert.ok(result.times.afterPaint&&result.model,result.label)
    assert.ok(result.licenseBytes,'Empty notices')
    if(options.renderer==='webgl2')assert.equal(result.renderer,'webgl2')
    return result
  }finally{await page.close()}
}

function median(rows,key){
  const values=rows.map(row=>row[key]).filter(Number.isFinite).sort((a,b)=>a-b)
  if(values.length!==rows.length)return null
  const mid=Math.floor(values.length/2)
  return +((values[mid]+values[values.length-1-mid])/2).toFixed(1)
}

async function run(){
  const options={
    channel:process.env.APEX_BROWSER||'msedge',
    renderer:process.env.APEX_RENDERER||'webgl2',
    runs:Number(process.env.APEX_STARTUP_RUNS||3),
    fallback:process.env.APEX_STARTUP_FALLBACK==='1'
  }
  assert.ok(Number.isSafeInteger(options.runs)&&options.runs>0,'APEX_STARTUP_RUNS must be a positive integer')
  const paths=process.argv.slice(2)
  if(!paths.length)paths.push('dist-offline/APEX.html')
  const entries=paths.map(file=>{
    const url=pathToFileURL(file)
    if(options.renderer!=='auto')url.searchParams.set('renderer',options.renderer)
    return {file,url:url.href,bytes:fs.statSync(file).size,samples:[]}
  })
  const browser=await chromium.launch({channel:options.channel,headless:true,args:['--enable-unsafe-swiftshader']})
  let reference
  try{
    console.log({...options,browser:browser.version()})
    for(let round=0;round<options.runs;round++){
      // Alternate file order to distribute GPU and filesystem warmup costs.
      for(const entry of round%2?[...entries].reverse():entries){
        const result=await measure(browser,entry,options)
        reference??=result
        assert.equal(result.licenseHash,reference.licenseHash,'License text differs between builds')
        assert.equal(result.renderer,reference.renderer,'Renderer changed between samples')
        assert.equal(result.model,reference.model,'Initial car changed between samples')
        entry.samples.push(result.times)
        console.log(round+1,entry.file,JSON.stringify(result.times))
      }
    }
  }finally{await browser.close()}
  console.log({renderer:reference.renderer,model:reference.model,licenseBytes:reference.licenseBytes,externalRequests:0})
  console.log('Median milliseconds since navigation')
  console.table(entries.map(({file,bytes,samples})=>({file,bytes,
    scriptQueued:median(samples,'scriptQueued'),scriptLoaded:median(samples,'scriptLoaded'),
    garageReady:median(samples,'garageReady'),afterPaint:median(samples,'afterPaint')
  })))
}
run().catch(error=>{console.error(error);process.exitCode=1})
