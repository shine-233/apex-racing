// Run with node body-occlusion-gpu-check.cjs [car ids] [--software].
// Trace the same worker-prepared mesh twice, excluding voxelization from both
// timings. No WebGL renderer or changes to the shipping worker are required.
const {chromium}=require('playwright-core')
const esbuild=require('esbuild')
const fs=require('node:fs')

async function compare(){
  const software=process.argv.includes('--software')
  const ids=process.argv.slice(2).filter(arg=>/^\d+$/.test(arg)).map(Number)
  if(!ids.length)ids.push(33)
  const bundle=await esbuild.build({
    bundle:true,write:false,target:'es2022',
    plugins:[{
      name:'expose-ao-worker',
      setup(build){
        build.onLoad({filter:/body-occlusion\.js$/},({path})=>({
          contents:fs.readFileSync(path,'utf8')+'\nexport {traceBody,packBody,splitBlocks}'
        }))
      }
    }],
    stdin:{resolveDir:__dirname,contents:`
      import {cars} from './catalog.js'
      import {vehicle,dispose} from './models.js'
      import {bodyGpuScratchStats,shadeBodyGPU,warmBodyGPU} from './body-occlusion-gpu.js'
      import {traceBody,packBody,splitBlocks} from './body-occlusion.js'
      const workerCode='self.packBody='+packBody+';self.splitBlocks='+splitBlocks+';self.onmessage='+traceBody
      const workerEntry=new Function('self',workerCode)
      let device
      window.openDevice=async()=>{
        const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
        if(!adapter)throw Error('WebGPU adapter unavailable')
        device=await adapter.requestDevice()
        device.addEventListener('uncapturederror',event=>{throw event.error})
        const {vendor,architecture,description,isFallbackAdapter}=adapter.info||{}
        return {vendor,architecture,description,isFallbackAdapter,isolated:crossOriginIsolated}
      }
      window.closeDevice=async()=>{
        device.destroy()
        await device.lost
        if(bodyGpuScratchStats(device).idleBytes)throw Error('Body AO scratch survived device loss')
      }
      window.compareBody=async({id,detailed})=>{
        const warmup=warmBodyGPU(device)
        // Flush WebGPU commands before running worker code on this page's
        // thread. The application naturally yields after posting its task.
        await new Promise(resolve=>setTimeout(resolve,0))
        const car=cars[id],rig=vehicle(car,car.color),sources=[]
        let total=0
        for(const {isMesh,isInstancedMesh,geometry,material} of rig.body.children){
          if(!isMesh||isInstancedMesh||geometry.index||!material.isMeshStandardMaterial||material.transparent||material===rig.body.userData.glazing)continue
          const {position,normal}=geometry.attributes
          sources.push({coordinates:position.array,vectors:normal.array})
          total+=position.count
        }
        dispose(rig.root)
        // Retain the grid when the worker posts its input. This also lets us
        // invoke the exact fallback with an empty set of helper channels.
        let message
        const worker={crossOriginIsolated,postMessage(value){message=value}}
        workerEntry(worker)
        worker.onmessage({data:{sources,total,capacity:4,detailed,gpu:true}})
        const input=message
        const count=input.vertices.length/2
        const trace=worker.onmessage
        const waiting=performance.now()
        await warmup
        const compileWaitMs=performance.now()-waiting
        const cpuMs=[],gpuMs=[],initialScratch=bodyGpuScratchStats(device)
        let result,packed
        for(let pass=0;pass<4;pass++){
          const start=performance.now()
          packed=await shadeBodyGPU(device,input)
          if(packed.length!==count)throw Error('Incorrect packed shade count')
          trace({data:packed})
          gpuMs.push(performance.now()-start)
          if(result&&message.some((shade,i)=>shade!==result[i]))throw Error('Unstable GPU readback')
          result=message
        }
        if(result.length!==total)throw Error('Incorrect expanded shade count')
        const warmScratch=bodyGpuScratchStats(device)
        if(warmScratch.reused-initialScratch.reused<3)throw Error('Warm bakes did not reuse scratch buffers')
        if(warmScratch.idleBytes>16*1024**2)throw Error('Body AO scratch exceeded idle budget')
        // Lower only the advertised dispatch bound while using the actual
        // adapter and compiled WGSL to exercise row boundaries and padding.
        const compact=new Proxy(device,{get(target,key){
          if(key==='limits')return {maxBufferSize:target.limits.maxBufferSize,maxComputeWorkgroupsPerDimension:4}
          const value=Reflect.get(target,key,target)
          return typeof value==='function'?value.bind(target):value
        }})
        for(const length of [256,257,511,577,1024]){
          if(length>count)continue
          const vertices=input.vertices.subarray(0,2*length)
          const prefix=await shadeBodyGPU(compact,{...input,vertices})
          if(prefix.length!==length||prefix.some((shade,i)=>shade!==packed[i]))throw Error('Invalid 2D shade row at '+length)
        }
        if(count>1024){
          const vertices=input.vertices.subarray(0,2050)
          const failure=await shadeBodyGPU(compact,{...input,vertices}).then(()=>null,error=>error)
          if(!(failure instanceof RangeError))throw Error('Oversized dispatch was not rejected')
        }
        const prefixInput={...input,vertices:input.vertices.subarray(0,2*61)}
        const pair=await Promise.all([shadeBodyGPU(device,input),shadeBodyGPU(device,prefixInput)])
        if(pair.some(shades=>shades.some((shade,i)=>shade!==packed[i])))throw Error('Concurrent body AO leases overlapped')
        const abort=new AbortController()
        const cancelled=shadeBodyGPU(device,prefixInput,abort.signal).then(()=>false,()=>true)
        await Promise.resolve()
        abort.abort()
        if(!await cancelled)throw Error('Aborted body AO bake resolved')
        // Calling the CPU fallback releases the GPU deduplication indices.
        // Complete all GPU expansions first while that mapping is available.
        for(let pass=0;pass<4;pass++){
          const start=performance.now()
          trace({data:{grid:input.grid}})
          if(message.helpers)worker.onmessage({data:{channels:[]}})
          cpuMs.push(performance.now()-start)
        }
        const reference=message
        if(!(reference instanceof Uint8Array)||reference.length!==total||!reference.some(Boolean))throw Error('Missing CPU reference')
        let maxDelta=0,different=0
        for(let i=0;i<total;i++){
          const delta=Math.abs(result[i]-reference[i])
          if(delta)different++
          maxDelta=Math.max(maxDelta,delta)
        }
        if(maxDelta>1)throw Error(car.name+' AO delta '+maxDelta)
        // Force every byte offset in the last word and a partial workgroup.
        for(const length of [0,1,2,3,4,63,64,65]){
          const vertices=input.vertices.subarray(0,2*length)
          const prefix=await shadeBodyGPU(device,{...input,vertices})
          if(prefix.length!==length||prefix.some((shade,i)=>shade!==packed[i]))throw Error('Invalid tail at '+length)
        }
        const warm=times=>times.slice(1).sort((a,b)=>a-b)[1]
        return {id,total,count,directions:input.rays.length,grid:input.grid.buffer.constructor.name,
          different,maxDelta,compileWaitMs,scratch:bodyGpuScratchStats(device),firstCpuMs:cpuMs[0],firstGpuMs:gpuMs[0],warmCpuMs:warm(cpuMs),warmGpuMs:warm(gpuMs)}
      }
    `}
  })
  const browser=await chromium.launch({channel:'msedge',headless:true,args:software?['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader']:[]})
  try{
    for(const isolated of [false,true]){
      const page=await browser.newPage()
      page.on('pageerror',error=>{console.error(error);process.exitCode=1})
      const headers=isolated?{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}:{}
      await page.route('http://localhost/',route=>route.fulfill({headers,contentType:'text/html',body:'<!doctype html>'}))
      await page.goto('http://localhost/')
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      console.log(await page.evaluate(()=>openDevice()))
      for(const id of ids)for(const detailed of [false,true]){
        console.log(await page.evaluate(options=>compareBody(options),{id,detailed}))
      }
      await page.evaluate(()=>closeDevice())
      await page.close()
    }
  }finally{await browser.close()}
}
compare().catch(error=>{console.error(error);process.exitCode=1})
