// node gpu-track-traffic-regression.cjs --software
// Read the indirect particle count after real compute dispatches. No pixels,
// test-specific shaders or production exports are needed.
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const fs=require('node:fs')

async function run(){
  const source=await build({write:false,bundle:true,format:'iife',target:'es2022',globalName:'traffic',
    plugins:[{name:'traffic-test-exports',setup(builder){
      builder.onLoad({filter:/gpu-track-particles\.ts$/},({path})=>({loader:'ts',
        contents:fs.readFileSync(path,'utf8')+'\nexport {build as particles,createDropletProfiles}'}))
      builder.onLoad({filter:/[/\\]effects\.js$/},({path})=>({loader:'js',
        contents:fs.readFileSync(path,'utf8')+'\nexport {atmosphere}'}))
    }}],stdin:{resolveDir:__dirname,contents:
      "export * as T from 'three/webgpu';export {particles,createDropletProfiles} from './gpu-track-particles.ts';"+
      "export {atmosphere} from './effects.js';export {cars} from './catalog.js'"}})
  const browser=await chromium.launch({channel:process.env.APEX_BROWSER||'msedge',headless:true,
    args:process.argv.includes('--software')?['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader']:[]})
  try{
    const page=await browser.newPage()
    await page.route('http://localhost/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
    await page.goto('http://localhost/')
    await page.addScriptTag({content:source.outputFiles[0].text})
    const result=await page.evaluate(async()=>{
      const {T,cars,atmosphere,particles,createDropletProfiles}=traffic
      const adapter=await navigator.gpu?.requestAdapter()
      if(!adapter)throw Error('WebGPU unavailable')
      const device=await adapter.requestDevice(),issues=[],resources=[]
      device.addEventListener('uncapturederror',e=>issues.push(e.error.message))
      const scene=new T.Scene(),path={track:{id:'IT',length:5793}}
      const road=(x,z)=>({x,z,y:0,rx:1,rz:0,yaw:0,bank:0,grade:0})
      const rivals=Array.from({length:9},(_,i)=>({road:road(0,-30+3*i),side:0,heading:0,braking:i===8}))
      const sim={x:0,y:0,z:0,yaw:0,road:road(0,0),progress:0,car:cars.find(car=>car.type!=='F'),rivals,settings:{wet:true}}
      const fallback=atmosphere(scene,path,null,[],false)
      fallback.update(sim)
      const gl=fallback.uniforms
      const nearest=gl.vehicles.value.map(car=>car.y)
      const brake=gl.brakeGlow.value.map(lamp=>lamp.x)
      const native=atmosphere(scene,path,null,[],true),fields=native.uniforms
      Object.assign(fields,{cameraSpeed:{value:new T.Vector3()},angularVelocity:{value:new T.Vector3()},
        mountedView:{value:0},clock:{value:.15}})
      const camera=new T.PerspectiveCamera(70,1,.1,120)
      camera.position.y=.55;camera.updateMatrixWorld()
      const target={color:'rgba8unorm',depth:'depth32float',samples:1,mask:false}
      const attachment=format=>{
        const texture=device.createTexture({size:[16,16],format,usage:GPUTextureUsage.RENDER_ATTACHMENT})
        resources.push(texture)
        return texture.createView()
      }
      const color=attachment(target.color),depth=attachment(target.depth)
      const destination=device.createBuffer({size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      const profiles=createDropletProfiles(device)
      resources.push(destination,profiles.texture)
      const streams=[[0,.55,-6,1],[0,0,0,0],[0,1,.35,0],[.8,.8,.8,.9],[0],[0,0,0]].map(row=>{
        const data=new Float32Array(256*row.length)
        for(let i=0;i<256;i++)data.set(row,i*row.length)
        const buffer=device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
        resources.push(buffer);device.queue.writeBuffer(buffer,0,data)
        return buffer
      })
      const samples=[]
      try{
        for(const wet of [false,true]){
          sim.settings.wet=wet
          const source={rainEffect:'spray',defines:{RIVAL_SPRAY:1,WET_SPRAY:wet},uniforms:fields}
          const variant=await particles(device,source,target,{},async()=>profiles)
          try{
            for(const count of [1,256])for(const x of [0,4,80,0]){
              rivals[8].side=x;native.update(sim)
              const compute=device.createCommandEncoder(),render=device.createCommandEncoder()
              const pass=render.beginRenderPass({colorAttachments:[{view:color,loadOp:'clear',storeOp:'store'}],
                depthStencilAttachment:{view:depth,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}})
              const {grid}=variant.run(camera,fields,streams,count,pass,compute)
              pass.end();render.copyBufferToBuffer(variant.order,0,destination,0,16)
              device.queue.submit([compute.finish(),render.finish()])
              await destination.mapAsync(GPUMapMode.READ)
              const visible=new Uint32Array(destination.getMappedRange())[1]
              destination.unmap()
              samples.push({wet,grid,x,count,visible,cars:fields.carCount.value})
            }
          }finally{variant.release()}
        }
        await device.queue.onSubmittedWorkDone()
        return {nearest,brake,samples,issues}
      }finally{for(const resource of resources)resource.destroy();device.destroy()}
    })
    assert.deepEqual(result.issues,[])
    assert.deepEqual(result.nearest,[0,-6,-9,-12,-15,-18])
    assert(result.brake[1]>0&&result.brake.filter(Boolean).length===1)
    for(const sample of result.samples){
      assert.equal(sample.cars,sample.x===80?9:10)
      assert.equal(sample.grid,sample.count>=256)
      assert.equal(sample.visible,sample.x===0?0:sample.count,JSON.stringify(sample))
    }
    console.log(result.samples.length+' dry/wet smoke and spray dispatches passed with nine rivals, including grid masks and re-entry. WebGL selected the nearest five with matching brake lamps.')
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
