// node gpu-lab-check.cjs [--browser] [--software]
// Fixture is built in memory. No game state, physical controller or HD pack needed.
const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
function bundle(browser){
  return buildSync({write:false,bundle:true,platform:browser?'browser':'node',format:browser?'iife':'cjs',
    globalName:browser?'lab':undefined,target:'es2022',stdin:{resolveDir:__dirname,contents:[
      'export * from "./gpu-features.ts"','export * from "./gpu-catalog.ts"','export {testFeatures} from "./feature-lab.ts"',
      browser?'export {WebGPURenderer,Scene,PerspectiveCamera,Mesh,BoxGeometry,MeshBasicMaterial} from "three/webgpu"':''
    ].join('\n')}}).outputFiles[0].text
}
async function negotiation(){
  const mod={exports:{}}
  new Function('module','exports',bundle(false))(mod,mod.exports)
  const {names,requested,graphicsDevice,testFeatures}=mod.exports
  assert.equal(names.length,25)
  assert.deepEqual(requested(names,['texture-formats-tier2']),['rg11b10ufloat-renderable','texture-formats-tier1','texture-formats-tier2'])
  assert.deepEqual(requested(['subgroup-size-control','timestamp-query'],names),['timestamp-query'])
  assert.deepEqual(requested(['texture-compression-astc','texture-compression-unaligned'],['texture-compression-unaligned']),['texture-compression-astc','texture-compression-unaligned'])
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  const gpu={}
  const adapter=(features,requestDevice,software=false)=>({features:new Set(features),requestDevice,info:{isFallbackAdapter:software}})
  const fake=(lost=new Promise(()=>{}))=>({features:new Set(),limits:{},lost,destroyed:0,destroy(){this.destroyed++}})
  try{
    Object.defineProperty(globalThis,'navigator',{value:{gpu},configurable:true})
    const requests=[],lost=fake(Promise.resolve({reason:'unknown'})),live=fake()
    const adapters=[adapter(names,()=>{throw Error('software device should have been skipped')},true),
      adapter(['shader-f16'],async d=>{requests.push(d.requiredFeatures);return lost}),
      adapter(['timestamp-query'],async d=>{requests.push(d.requiredFeatures);return live})]
    gpu.requestAdapter=async()=>adapters.shift()
    const inventory=await graphicsDevice(false)
    assert.equal(inventory.device,live);assert.equal(inventory.profile,2);assert.equal(inventory.failures.length,2)
    assert.deepEqual(requests,[['shader-f16'],['timestamp-query']]);assert.equal(lost.destroyed,1);assert.equal(live.destroyed,0)
    const cancel=new AbortController(),late=fake()
    let finish
    const waiting=new Promise(resolve=>{finish=resolve})
    gpu.requestAdapter=async()=>adapter(['shader-f16'],()=>{cancel.abort();return waiting})
    await assert.rejects(testFeatures(()=>{},{signal:cancel.signal}),{name:'AbortError'})
    finish(late);await Promise.resolve()
    assert.equal(late.destroyed,1)
    const split=[],reports=new Map()
    gpu.requestAdapter=async()=>adapter(['timestamp-query','shader-f16'],async d=>{
      split.push(d.requiredFeatures);throw Error('fixture rejected')
    })
    await testFeatures((key,state)=>reports.set(key,state))
    assert.deepEqual(split,[['timestamp-query','shader-f16'],['timestamp-query'],['shader-f16']])
    assert.equal(reports.size,25);assert.equal([...reports.values()].filter(v=>v==='失败').length,2)
    assert.equal([...reports.values()].filter(v=>v==='未提供').length,23)
    const attempts=[],issues=[]
    gpu.requestAdapter=async options=>{
      attempts.push(options?.powerPreference??'default')
      if(options?.powerPreference)throw Error('preferred adapter refused')
      return adapter([],async()=>{throw Error('no supported tests')})
    }
    reports.clear()
    await testFeatures((key,state)=>reports.set(key,state),{onIssue:event=>issues.push(event)})
    assert.deepEqual(attempts,['high-performance','default'])
    assert.equal(issues.length,1);assert.equal(issues[0].stage,'adapter');assert.equal(issues[0].retry,true)
    assert.equal(reports.size,25);assert([...reports.values()].every(state=>state==='未提供'))
    const replacement=fake()
    gpu.requestAdapter=async options=>{
      if(options?.powerPreference)throw Error('preferred adapter refused')
      return adapter([],async()=>replacement)
    }
    const fallback=await graphicsDevice(false)
    assert.equal(fallback.selection,'default');assert.equal(fallback.device,replacement);assert.equal(fallback.profile,1)
    // A compatibility adapter may expose optional features without core.
    attempts.length=0;reports.clear()
    gpu.requestAdapter=async options=>{
      attempts.push([options?.featureLevel??'core',options?.powerPreference??'default'])
      if(options?.featureLevel!=='compatibility')return null
      return adapter(['shader-f16'],async()=>({...fake(),features:new Set(['shader-f16'])}))
    }
    const observed=[]
    await testFeatures((key,state)=>{reports.set(key,state);if(state==='执行中')observed.push(key)})
    assert.deepEqual(attempts,[['core','high-performance'],['core','default'],['compatibility','high-performance']])
    assert.equal(reports.get('core-features-and-limits'),'未提供');assert.deepEqual(observed,['shader-f16'])
    // Fail all selection policies. There is no feature inventory here, so
    // the report must not classify all 25 features as unsupported.
    gpu.requestAdapter=async()=>null
    issues.length=0;reports.clear()
    await assert.rejects(testFeatures((key,state)=>reports.set(key,state),{onIssue:event=>issues.push(event)}),/适配器请求失败/)
    assert.equal(reports.size,0);assert.deepEqual(issues.map(issue=>issue.retry),[true,true,true,false])
    // Shorten the device watchdog only inside this fixture. A late device
    // must be retired even once the replacement request has already failed.
    const schedule=globalThis.setTimeout,lateDevice=fake()
    try{
      globalThis.setTimeout=(fn,ms,...args)=>schedule(fn,ms===8000?2:ms,...args)
      issues.length=0;reports.clear();attempts.length=0
      let complete
      gpu.requestAdapter=async options=>{
        attempts.push(options?.powerPreference??'default')
        return adapter(['shader-f16'],async()=>{
          if(options?.powerPreference)return new Promise(resolve=>{complete=resolve})
          throw Error('replacement device rejected')
        })
      }
      await testFeatures((key,state)=>reports.set(key,state),{onIssue:event=>issues.push(event)})
      complete(lateDevice);await new Promise(resolve=>schedule(resolve,0))
      assert.equal(lateDevice.destroyed,1);assert.deepEqual(attempts,['high-performance','default'])
      assert.deepEqual(issues.map(issue=>issue.retry),[true,false])
      assert.equal(reports.get('shader-f16'),'失败');assert.equal(reports.get('subgroups'),'未提供')
    }finally{globalThis.setTimeout=schedule}
    // An error returned by popErrorScope must not hide the compiler location.
    // Missing or wedged compilation info must leave the pipeline error usable.
    const usage=Object.getOwnPropertyDescriptor(globalThis,'GPUBufferUsage')
    try{
      Object.defineProperty(globalThis,'GPUBufferUsage',{configurable:true,value:{MAP_READ:1,COPY_DST:2,STORAGE:4,COPY_SRC:8}})
      const scenarios=[
        {info:async()=>({messages:[{type:'warning',message:'skip this warning'},
          {type:'error',lineNum:4,linePos:12,message:'bad half precision\n  expression'}]}), expected:'WGSL · compute 第 4 行第 12 列 · bad half precision expression'},
        {info:undefined,expected:'pipeline descriptor invalid'},
        {info:()=>new Promise(()=>{}),expected:'pipeline descriptor invalid'}
      ]
      for(const {info,expected} of scenarios){
        let popped=0,freed=0
        const d={...fake(),features:new Set(['shader-f16']),pushErrorScope(){},
          popErrorScope:async()=>++popped===3?{message:'generic scoped error'}:null,
          createCommandEncoder:()=>({}),createBuffer:()=>({destroy(){freed++}}),
          createShaderModule:()=>({getCompilationInfo:info}),
          createComputePipelineAsync:async()=>{throw Error('pipeline descriptor invalid')}}
        gpu.requestAdapter=async()=>adapter(['shader-f16'],async()=>d)
        reports.clear();issues.length=0
        await testFeatures((key,state,description)=>reports.set(key,{state,description}),{onIssue:event=>issues.push(event)})
        assert.deepEqual(reports.get('shader-f16'),{state:'失败',description:expected})
        assert.equal(issues.length,1);assert.equal(issues[0].reason,expected)
        assert.equal(popped,3);assert.equal(freed,2);assert.equal(d.destroyed,1)
      }
    }finally{
      if(usage)Object.defineProperty(globalThis,'GPUBufferUsage',usage)
      else delete globalThis.GPUBufferUsage
    }
    console.log('WebGPU negotiation, fallback, device loss, cancellation, split requests and compiler diagnostics passed')
  }finally{
    if(original)Object.defineProperty(globalThis,'navigator',original)
    else delete globalThis.navigator
  }
}
async function browserCheck(software){
  const {chromium}=require('playwright-core')
  const browser=await chromium.launch({channel:process.env.APEX_BROWSER||'msedge',headless:true,
    args:software?['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader']:[]})
  try{
    const page=await browser.newPage({viewport:{width:360,height:720}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('http://localhost/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><dialog></dialog>'}))
    await page.goto('http://localhost/')
    await page.addScriptTag({content:bundle(true)})
    const summary=await page.evaluate(async()=>{
      const dialog=document.querySelector('dialog')
      const inventory=await lab.graphicsDevice(true),device=inventory.device
      const renderer=new lab.WebGPURenderer({device,antialias:false})
      renderer._getFallback=null
      const errors=[]
      device.addEventListener('uncapturederror',e=>errors.push(e.error.message))
      await renderer.init();renderer.setSize(32,32);renderer.gpuInventory=inventory
      const original=renderer.backend.initTimestampQuery,start=renderer.backend.beginRender
      const timer=renderer.passTimer=lab.passTimer(renderer)
      const mesh=new lab.Mesh(new lab.BoxGeometry(),new lab.MeshBasicMaterial())
      const scene=new lab.Scene(),camera=new lab.PerspectiveCamera(50,1,.1,10)
      scene.add(mesh);camera.position.z=3
      try{
        const open=()=>{
          const report=document.createElement('details');report.open=true
          dialog.replaceChildren(report);if(!dialog.open)dialog.showModal()
          lab.featureReport(report,renderer)
          return report.querySelector('[data-gpu-run]')
        }
        const run=open();run.click();run.click();dialog.close()
        const next=open()
        await new Promise(resolve=>setTimeout(resolve,60))
        if(run.onclick||!next.onclick)throw Error('stale dialog listener')
        next.click()
        const end=performance.now()+95000
        while(next.textContent!=='重新检测'&&performance.now()<end)await new Promise(resolve=>setTimeout(resolve,30))
        const rows=[...dialog.querySelectorAll('li[data-result]')].map(e=>({state:e.dataset.result,text:e.textContent}))
        if(!rows.length)throw Error(dialog.textContent)
        const until=performance.now()+5000
        do{
          timer?.begin();await renderer.renderAsync(scene,camera);timer?.end()
          await device.queue.onSubmittedWorkDone();await new Promise(resolve=>setTimeout(resolve,50))
        }while(timer&&!timer.stats.samples&&!timer.stats.failure&&performance.now()<until)
        timer?.release()
        if(renderer.backend.initTimestampQuery!==original||renderer.backend.beginRender!==start)throw Error('timer retained backend hooks')
        dialog.close()
        return {timer:timer?.stats,rows,errors,vendor:device.adapterInfo?.vendor,architecture:device.adapterInfo?.architecture,
          software:device.adapterInfo?.isFallbackAdapter,hasTimer:device.features.has('timestamp-query')}
      }finally{timer?.release();mesh.geometry.dispose();mesh.material.dispose();renderer.dispose();device.destroy()}
    })
    console.log(JSON.stringify(summary,null,2))
    assert.deepEqual(errors,[]);assert.deepEqual(summary.errors,[])
    assert.equal(summary.rows.length,25)
    assert.deepEqual(summary.rows.filter(row=>!['ok','na'].includes(row.state)),[])
    assert(summary.rows.some(row=>row.state==='ok'))
    if(summary.hasTimer)assert(summary.timer?.samples>0)
  }finally{await browser.close()}
}
negotiation().then(()=>{
  const software=process.argv.includes('--software')
  if(software||process.argv.includes('--browser'))return browserCheck(software)
}).catch(error=>{console.error(error);process.exitCode=1})
