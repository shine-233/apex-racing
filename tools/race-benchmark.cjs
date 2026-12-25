// node tools/race-benchmark.cjs [OLD.html] NEW.html OUTPUT_DIR
// APEX_BROWSER=msedge|chrome|<executable>, APEX_REALISM=1 adds a third run.
// APEX_ADAPTIVE=1 enables dynamic quality for all runs. Durations are in ms.
// APEX_RENDERER=webgl2 (original GL-only test), webgpu (hardware), or auto.
// APEX_DEFAULTS=1 keeps a new player's empty profile and automatic renderer.
// APEX_RACE_WET=1 runs a saved-preset comparison on wet pavement.
// APEX_RACE_PROFILE=1 logs GL shader links. Profile separately from timings.
// Every run launches a fresh browser. The OS and driver may still cache shaders.
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

function milliseconds(name,fallback){
  const value=Number(process.env[name]||fallback)
  if(!Number.isInteger(value)||value<1||value>2147483647)throw Error('Invalid duration for '+name)
  return value
}
const args=process.argv.slice(2)
if(args.length<2||args.length>3)throw Error('Usage: node tools/race-benchmark.cjs [OLD.html] NEW.html OUTPUT_DIR')
const [oldFile,newFile,folder]=args.length===2?[null,...args]:args
const output=path.resolve(folder)
const defaults=process.env.APEX_DEFAULTS==='1'
const wet=process.env.APEX_RACE_WET==='1'
const renderer=process.env.APEX_RENDERER||(defaults?'auto':'webgl2')
if(!['auto','webgl2','webgpu'].includes(renderer))throw Error('Invalid APEX_RENDERER')
if(defaults&&(renderer!=='auto'||process.env.APEX_REALISM==='1'||process.env.APEX_ADAPTIVE!=null||wet)){
  throw Error('APEX_DEFAULTS=1 uses the untouched game settings. Unset renderer, realism, wet and adaptive overrides.')
}
const cases=[{name:'new',file:newFile,mode:'natural'}]
if(oldFile)cases.unshift({name:'old',file:oldFile,mode:'natural'})
if(process.env.APEX_REALISM==='1')cases.push({name:'new-realism',file:newFile,mode:'realism'})
const durationMs=milliseconds('APEX_RACE_MS',6000)
const initTimeoutMs=milliseconds('APEX_RACE_INIT_MS',300000)
const options={
  browser:process.env.APEX_BROWSER||'msedge',viewport:{width:1280,height:720},deviceScaleFactor:1,
  renderer,defaults,profile:process.env.APEX_RACE_PROFILE==='1',initTimeoutMs,durationMs,startKmh:10,
  timeoutMs:milliseconds('APEX_RACE_TIMEOUT_MS',(2*initTimeoutMs+durationMs+150000)*cases.length),
  settings:defaults?null:{race:true,cam:0,wet,sound:false,quality:2,resolution:0,adaptive:process.env.APEX_ADAPTIVE==='1',
    reflections:true,fastReflections:false,bodyShade:true}
}
// A rolling quality snapshot can include pre-launch intervals. Only counter
// deltas are tied to the motion-aligned measurement window below.
const report={options,runs:[]}
let server,stage='launch'
function save(){
  fs.writeFileSync(path.join(output,'race-benchmark.json'),JSON.stringify(report,null,2)+'\n')
}

// Optional ANGLE diagnostic. Only observe calls made by the game on the live
// race context. No additional GL queries or fences. CPU timestamps are upper
// bounds on completion, since polling can start well after a link is ready.
function watchLinks(){
  const gl=document.getElementById('render').getContext('webgl2')
  const shaders=new WeakMap(),programs=new WeakMap(),rows=[],restore=[]
  let clicked=performance.now()
  document.getElementById('go').addEventListener('click',()=>{clicked=performance.now()},{capture:true,once:true})
  const round=n=>Math.round(n*10)/10
  const now=()=>performance.now()-clicked
  const tags=['panelRest','scuffHash','lampDamage','lampPower','panelMotion','probeBefore',
    'wallScrapes','rayPressure','panelCenters','rainFrame','wetRadiance','roadDrainSite',
    'dashboardBounds','cabinScreens','cabinAcross','wiper','glassPane','probeFacade']
  function wrap(key,make){
    const own=Object.getOwnPropertyDescriptor(gl,key)
    gl[key]=make(gl[key].bind(gl))
    restore.push(()=>{if(own)Object.defineProperty(gl,key,own);else delete gl[key]})
  }
  wrap('createShader',create=>type=>{
    const shader=create(type)
    if(shader)shaders.set(shader,{stage:type===gl.VERTEX_SHADER?'vertex':'fragment'})
    return shader
  })
  wrap('shaderSource',source=>(shader,code)=>{
    const record=shaders.get(shader)
    if(record){
      record.chars=code.length
      record.type=code.match(/#define SHADER_TYPE (\w+)/)?.[1]
      record.tags=tags.filter(tag=>code.includes(tag))
    }
    return source(shader,code)
  })
  wrap('compileShader',compile=>shader=>{
    const s=shaders.get(shader),at=now()
    const result=compile(shader)
    if(s){s.compileAtMs=round(at);s.callMs=round(now()-at)}
    return result
  })
  wrap('attachShader',attach=>(program,shader)=>{
    const s=shaders.get(shader)
    if(s&&program){
      if(!programs.has(program))programs.set(program,{})
      programs.get(program)[s.stage]=s
    }
    return attach(program,shader)
  })
  wrap('linkProgram',link=>program=>{
    const row=programs.get(program)??{}
    const at=now(),result=link(program)
    row.id=rows.length+1;row.linkAtMs=round(at);row.linkCallMs=round(now()-at)
    row.polls=0;row.worstPollMs=0
    rows.push(row)
    if(program)programs.set(program,row)
    return result
  })
  const completionStatus=0x91B1
  wrap('getProgramParameter',get=>(program,param)=>{
    const row=programs.get(program)
    if(!row||row.readyAtMs!=null||param!==completionStatus&&param!==gl.LINK_STATUS)return get(program,param)
    const at=now(),value=get(program,param),end=now()
    if(param===completionStatus){
      if(row.polls++===0){row.firstPollMs=round(at);row.firstReady=!!value}
      row.worstPollMs=Math.max(row.worstPollMs,round(end-at))
    }
    if(value){
      row.readyAtMs=round(end);row.observedWaitMs=round(end-row.linkAtMs)
      row.observedVia=param===completionStatus?'KHR':'LINK_STATUS'
    }
    return value
  })
  window.finishRaceProfile=()=>{
    for(const undo of restore.splice(0))undo()
    const polled=rows.filter(r=>r.polls),ready=rows.filter(r=>r.readyAtMs!=null)
    const firstHits=polled.filter(r=>r.firstReady).length
    return {links:rows.length,observedReady:ready.length,khrPrograms:polled.length,
      firstPollMs:polled.length?Math.min(...polled.map(r=>r.firstPollMs)):null,firstHits,
      firstHitRatio:polled.length?firstHits/polled.length:null,
      tail:ready.sort((a,b)=>b.readyAtMs-a.readyAtMs).slice(0,5).map(r=>r.id),rows}
  }
}

// Record transitions on the page clock. Long synchronous work can delay a
// MutationObserver or combine stages. Leave unobserved durations unknown.
function watchEntry(){
  const byId=id=>document.getElementById(id)
  const result=window.raceEntry={stages:[],readyMs:null,lightingMs:null}
  let clicked
  const elapsed=()=>Math.round((performance.now()-clicked)*10)/10
  byId('go').addEventListener('click',()=>{clicked=performance.now()},{capture:true,once:true})
  const changes=new MutationObserver(()=>{
    if(clicked===undefined)return
    const stage=byId('gridStages')?.querySelectorAll('.active').length
    if(stage&&result.stages.at(-1)?.stage!==stage){
      result.stages.push({stage,ms:elapsed(),label:byId('loadingText')?.textContent})
      const third=result.stages.find(s=>s.stage===3)
      if(stage===4&&third)result.lightingMs=Math.round((result.stages.at(-1).ms-third.ms)*10)/10
    }
    if(!byId('hud').hidden&&byId('loading').hidden){
      result.readyMs=elapsed()
      changes.disconnect()
    }
  })
  for(const id of ['hud','loading'])changes.observe(byId(id),{attributes:true,attributeFilter:['hidden']})
  const stages=byId('gridStages')
  if(stages)changes.observe(stages,{attributes:true,subtree:true,attributeFilter:['class']})
}

// Executed in the page. No GPU readbacks, new GPU devices or screenshots in
// the timing window. Observe the adapter actually bound to the game's canvas.
function sampleRace({durationMs,startKmh}){
  const canvas=document.getElementById('render'),velocity=document.getElementById('velocity')
  const native=canvas.dataset.renderer==='webgpu'
  const gl=native?null:canvas.getContext('webgl2')
  if(!native&&!gl)throw Error('WebGL 2 unavailable')
  const debug=gl?.getExtension('WEBGL_debug_renderer_info')
  const device=native?canvas.getContext('webgpu')?.getConfiguration?.()?.device:null
  const info=device?.adapterInfo
  const adapter=info?{vendor:info.vendor,architecture:info.architecture,device:info.device,
    description:info.description,software:info.isFallbackAdapter,timestamps:device.features.has('timestamp-query')}:null
  const gpu=native?[info?.vendor,info?.architecture,info?.description].filter(Boolean).join(' ')||null:
    gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
  const contextLost=()=>gl?gl.isContextLost():!canvas.isConnected||document.getElementById('graphics')?.open===true
  const snapshot=()=>({
    width:canvas.width,height:canvas.height,cssWidth:canvas.clientWidth,cssHeight:canvas.clientHeight,
    drawingBufferWidth:gl?.drawingBufferWidth??canvas.width,drawingBufferHeight:gl?.drawingBufferHeight??canvas.height,
    contextLost:contextLost(),dataset:{...canvas.dataset},
    quality:canvas.qualityStats?.()??null,frameStats:canvas.frameStats?{...canvas.frameStats}:null,
    kmh:Number(velocity.textContent),hud:!document.getElementById('hud').hidden,
    race:document.getElementById('raceName').textContent,timer:document.getElementById('timer').textContent
  })
  const intervals=[],sizes=[],opticsFrames={},qualityTrace=[],gaps=[]
  let lastSubmit,lastSubmitTime,combined=0
  let first,previous,start,peakKmh=0,startedAt,nextQuality=0
  const armed=performance.now()
  return new Promise((resolve,reject)=>{
    function frame(now){
      try{
        if(contextLost()||document.querySelector('#graphics[open],#dialog[open]')||document.hidden||!document.hasFocus()){
          throw Error('Race interrupted or rendering context lost')
        }
        const speed=Number(velocity.textContent)
        if(first===undefined){
          // The red-light hold is randomized. Align both windows to motion.
          if(!(speed>=startKmh)){
            if(now-armed>90000)throw Error('No movement after throttle input')
            return requestAnimationFrame(frame)
          }
          first=now;startedAt=performance.now();start=snapshot()
        }else intervals.push(now-previous)
        // Observe the game's monotonic submission counter without touching
        // the GPU queue. Only pair complete observations inside this window.
        // The observed tick is not a compositor presentation timestamp.
        const submittedNow=canvas.frameStats?.submitted
        if(native&&Number.isFinite(submittedNow)&&submittedNow!==lastSubmit){
          if(lastSubmit!==undefined){
            if(submittedNow===lastSubmit+1){
              if(lastSubmitTime!==undefined)gaps.push(now-lastSubmitTime)
              lastSubmitTime=now
            }else{combined++;lastSubmitTime=undefined}
          }
          lastSubmit=submittedNow
        }
        previous=now
        peakKmh=Math.max(peakKmh,speed)
        const optics=canvas.dataset.optics||'unknown'
        opticsFrames[optics]=(opticsFrames[optics]||0)+1
        const elapsedMs=now-first,last=sizes.at(-1)
        const resized=!last||last.width!==canvas.width||last.height!==canvas.height
        if(resized){
          sizes.push({atMs:elapsedMs,width:canvas.width,height:canvas.height,scale:Number(canvas.dataset.scale||1)})
        }
        if(elapsedMs<durationMs&&canvas.qualityStats&&(resized||elapsedMs>=nextQuality)){
          const q=elapsedMs===0?start.quality:canvas.qualityStats()
          qualityTrace.push({atMs:Math.round(elapsedMs),level:q.level,reason:q.reason,pixel:q.pixelScale,effects:q.effectsScale,
            detail:q.detailScale,shadow:q.shadowSize,drawMs:q.drawMs,passMs:q.passMs,queuePressure:q.queuePressure,
            renderPressure:q.renderPressure,submitted:canvas.frameStats?.submitted,completed:canvas.frameStats?.completed})
          nextQuality=elapsedMs+1000
        }
        if(elapsedMs<durationMs)return requestAnimationFrame(frame)
        const measuredMs=performance.now()-startedAt,end=snapshot()
        const sorted=intervals.slice().sort((a,b)=>a-b)
        const percentile=p=>sorted[Math.ceil(p*sorted.length)-1]
        const round=n=>Math.round(n*100)/100
        // Preserve the legacy fps, p50/p95 and intervals fields as rAF data.
        // Queue counters are cumulative, so calculate their window deltas.
        // A completion may belong to a frame in flight before the window.
        const delta=(group,key)=>{
          const a=start[group]?.[key],b=end[group]?.[key]
          if(!Number.isFinite(a)||!Number.isFinite(b))return null
          if(b<a)throw Error('Counter reset during race: '+key)
          return b-a
        }
        const submitted=native?delta('frameStats','submitted'):delta('quality','intervals')
        const completed=delta('frameStats','completed')
        const rate=count=>count===null?null:round(count*1000/measuredMs)
        const rafFps=round(intervals.length*1000/elapsedMs)
        gaps.sort((a,b)=>a-b)
        const gap=p=>gaps.length?round(gaps[Math.ceil(p*gaps.length)-1]):null
        const observedSubmissionGaps=native?{samples:gaps.length,combined,p50Ms:gap(.5),p95Ms:gap(.95),
          maxMs:gap(1),over50:gaps.filter(ms=>ms>50).length}:null
        const throughput={elapsedMs:round(measuredMs),source:native?'frameStats.submitted':'qualityStats.intervals',
          submitted,submittedFps:rate(submitted),completed,completedFps:rate(completed),
          skipped:delta('frameStats','skipped'),physicsSteps:delta('frameStats','physicsSteps'),
          idleSkips:delta('quality','idleSkips'),switches:delta('quality','switches'),
          queueAtStart:start.frameStats?.queueDepth??null,queueAtEnd:end.frameStats?.queueDepth??null}
        resolve({gpu,adapter,elapsedMs:round(elapsedMs),intervals:intervals.length,fps:rafFps,rafFps,throughput,observedSubmissionGaps,
          p50Ms:round(percentile(.5)),p95Ms:round(percentile(.95)),maxMs:round(sorted.at(-1)),
          peakKmh,start,end,sizes,opticsFrames,qualityTrace,rafIntervalsMs:intervals.map(round)})
      }catch(error){reject(error)}
    }
    requestAnimationFrame(frame)
  })
}

async function runCase(browser,entry){
  // The URL preview override also permits software WebGPU. Select the
  // production renderer through its saved preference for a hardware test.
  const settings=defaults?null:{...options.settings,raceOptics:{mode:entry.mode}}
  if(renderer==='webgpu')settings.renderer='webgpu'
  const file=pathToFileURL(entry.file)
  if(renderer==='webgl2'){
    file.searchParams.set('renderer','webgl2')
    file.searchParams.set('webgpu','0')
  }
  const result={name:entry.name,url:file.href,settings,pageErrors:[],renderErrors:[],renderWarnings:[],otherErrors:[],externalRequests:[]}
  result.browserVersion=browser.version()
  result.browserPid=server.process().pid
  report.runs.push(result)
  stage=entry.name+' open'
  console.log(stage,file.href)
  const page=await browser.newPage({viewport:options.viewport,deviceScaleFactor:options.deviceScaleFactor,offline:true,serviceWorkers:'block'})
  page.setDefaultTimeout(options.initTimeoutMs)
  page.on('pageerror',error=>result.pageErrors.push(error.stack||error.message))
  page.on('crash',()=>result.pageErrors.push('Browser page crashed'))
  page.on('request',request=>{
    if(request.url()!==file.href&&!request.url().startsWith('blob:'))result.externalRequests.push(request.url())
  })
  page.on('console',message=>{
    const type=message.type(),text=message.text()
    if(!['error','warning'].includes(type))return
    if(/webgl|gpu|shader|framebuffer|gl_invalid|gl_out_of_memory|context lost|three\.|render|渲染|后处理|着色器|管线|显存|图形/i.test(text)){
      const severe=type==='error'||/invalid_(operation|enum|value)|gl_out_of_memory|context lost|compile failed|link failed|GPUValidationError|invalid (bind group|render pipeline)|device lost|不可用|失败/i.test(text)
      const list=severe?result.renderErrors:result.renderWarnings
      if(!list.includes(text))list.push(text)
    }else if(type==='error')result.otherErrors.push(text)
  })
  try{
    if(settings)await page.addInitScript(settings=>localStorage.setItem('apex6.settings',JSON.stringify(settings)),settings)
    await page.goto(file.href,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>document.getElementById('loading')?.hidden||/失败|无法解压/.test(document.getElementById('loadingText')?.textContent))
    if(!await page.locator('#loading').isHidden())throw Error(await page.locator('#loadingText').textContent())
    result.garage=await page.evaluate(()=>({
      car:document.getElementById('model').textContent.trim(),track:document.getElementById('circuit').textContent.trim(),
      renderer:document.getElementById('render').dataset.renderer,cores:navigator.hardwareConcurrency,deviceMemory:navigator.deviceMemory
    }))
    if(!['webgl2','webgpu'].includes(result.garage.renderer)||!result.garage.car||!result.garage.track)throw Error('Incomplete garage')
    if(renderer!=='auto'&&result.garage.renderer!==renderer)throw Error('Unexpected renderer fallback: '+result.garage.renderer)
    stage=entry.name+' load race'
    if(options.profile&&result.garage.renderer==='webgl2')await page.evaluate(watchLinks)
    await page.evaluate(watchEntry)
    await page.locator('#go').click()
    await page.waitForFunction(()=>window.raceEntry.readyMs!==null||!!document.querySelector('#graphics[open],#dialog[open]'))
    result.entry=await page.evaluate(()=>window.raceEntry)
    if(options.profile)result.linkProfile=await page.evaluate(()=>window.finishRaceProfile?.())
    if(result.entry.readyMs===null)throw Error('Race entry interrupted')
    console.log(entry.name,'ready',result.garage.renderer,result.entry)
    stage=entry.name+' throttle'
    await page.keyboard.down('w')
    try{
      result.timing=await page.evaluate(sampleRace,{durationMs:options.durationMs,startKmh:options.startKmh})
      stage=entry.name+' screenshot'
      await page.screenshot({path:path.join(output,entry.name+'.png'),timeout:20000})
      result.screenshot=entry.name+'.png'
    }finally{await page.keyboard.up('w').catch(()=>{})}
    const t=result.timing
    if(t.end.contextLost||!t.end.hud||!t.end.drawingBufferWidth||!t.end.drawingBufferHeight)throw Error('Invalid final canvas state')
    if(t.adapter?.software)throw Error('Software WebGPU adapter')
    const counts=t.throughput
    if(counts.submitted===0)throw Error('No frame submissions during race')
    if(result.garage.renderer==='webgpu'){
      if(counts.submitted==null||counts.completed==null)throw Error('Missing WebGPU frame counters')
      if(counts.queueAtStart!=null&&counts.queueAtEnd!=null&&counts.submitted-counts.completed!==counts.queueAtEnd-counts.queueAtStart){
        throw Error('WebGPU queue depth inconsistent with frame counters')
      }
    }
    // Older builds can disable post processing below 55% effects quality.
    const expected=state=>defaults?!['failed','unsupported'].includes(state.dataset.optics):
      state.dataset.optics?.startsWith(entry.mode+'/')||
      (settings.adaptive&&state.dataset.optics==='off'&&(state.quality?.effectsScale??Number(state.dataset.scale))<.55)
    if(!expected(t.start)||!expected(t.end)){
      throw Error('Requested '+entry.mode+' optics, got '+t.start.dataset.optics+' to '+t.end.dataset.optics)
    }
    if(wet&&![t.start,t.end].every(s=>s.dataset.optics==='off'||s.dataset.optics?.endsWith('/wet-depth'))){
      throw Error('Requested wet pavement but the camera did not receive wet scene depth')
    }
    const baseline=report.runs[0]
    if(baseline.garage&&(result.garage.car!==baseline.garage.car||result.garage.track!==baseline.garage.track))throw Error('Default car or circuit changed')
    if(settings&&!settings.adaptive&&baseline.timing&&(t.sizes.length!==1||t.end.drawingBufferWidth!==baseline.timing.end.drawingBufferWidth||
      t.end.drawingBufferHeight!==baseline.timing.end.drawingBufferHeight))throw Error('Fixed render size changed')
  }catch(error){
    result.failure=error.message
    result.failedAt=stage
    if(options.profile&&!result.linkProfile)result.linkProfile=await page.evaluate(()=>window.finishRaceProfile?.()).catch(()=>null)
    result.status=await page.evaluate(()=>({entry:window.raceEntry,loading:document.getElementById('loadingText')?.textContent,
      dialog:document.querySelector('dialog[open]')?.textContent.slice(0,300),renderer:document.getElementById('render')?.dataset.renderer})).catch(()=>null)
    if(result.status?.entry)result.entry=result.status.entry
    save()
    await page.screenshot({path:path.join(output,entry.name+'-failure.png'),timeout:5000}).catch(()=>{})
  }finally{await page.close().catch(()=>{})}
  result.ok=!result.failure&&![result.pageErrors,result.renderErrors,result.otherErrors,result.externalRequests].some(list=>list.length)
  if(!result.ok)process.exitCode=1
  save()
  const t=result.timing
  console.log(entry.name,{ok:result.ok,failure:result.failure,backend:result.garage?.renderer,
    rafFps:t?.rafFps,submittedFps:t?.throughput.submittedFps,completedFps:t?.throughput.completedFps,
    skipped:t?.throughput.skipped,submitP95Ms:t?.observedSubmissionGaps?.p95Ms,rafP50Ms:t?.p50Ms,rafP95Ms:t?.p95Ms,
    intervals:t?.intervals,size:t&&[t.end.drawingBufferWidth,t.end.drawingBufferHeight],optics:t?.end.dataset.optics,
    pageErrors:result.pageErrors.length,renderErrors:result.renderErrors.length,renderWarnings:result.renderWarnings.length})
}

async function run(){
  fs.mkdirSync(output,{recursive:true})
  for(const entry of cases)if(!fs.statSync(entry.file).isFile())throw Error('Expected a local HTML file: '+entry.file)
  // A page timeout alone cannot stop a hung browser or an unresolved rAF.
  const watchdog=setTimeout(()=>{
    report.timeout={stage,ms:options.timeoutMs}
    console.error('Race benchmark hard timeout',report.timeout)
    try{server?.process().kill('SIGKILL')}finally{try{save()}finally{process.exit(124)}}
  },options.timeoutMs)
  try{
    const browserOption=fs.existsSync(options.browser)?{executablePath:path.resolve(options.browser)}:{channel:options.browser}
    for(const entry of cases){
      stage=entry.name+' launch'
      server=await chromium.launchServer({...browserOption,headless:true})
      try{
        const browser=await chromium.connect(server.wsEndpoint())
        report.browserVersion=browser.version()
        await runCase(browser,entry)
      }finally{
        stage=entry.name+' close browser'
        await server.close()
        server=undefined
      }
    }
  }finally{
    clearTimeout(watchdog);save()
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
