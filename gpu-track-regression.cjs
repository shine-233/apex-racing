// node gpu-track-regression.cjs [--software]
// Exercise real WGSL, GPU-generated indirect arguments and readback without
// a race save or gamepad. No production exports are needed for the fixture.
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const fs=require('node:fs')

async function run(){
  const source=await build({write:false,bundle:true,format:'iife',target:'es2022',globalName:'fixture',
    plugins:[{name:'expose-particle-build',setup(builder){
      builder.onLoad({filter:/gpu-track-particles.ts$/},({path})=>({loader:'ts',
        contents:fs.readFileSync(path,'utf8')+'\nexport {build as particles,createDropletProfiles}'}))
    }}],stdin:{resolveDir:__dirname,contents:`
      export * as T from 'three/webgpu'
      export * as tsl from 'three/src/nodes/TSL.js'
      export {nativeGround} from './terrain-ground.js'
      export {createTrackHiZ} from './gpu-track-hiz.ts'
      export {createTrackMeshlets} from './gpu-track-meshlets.ts'
      export {createTrackRelief} from './gpu-track-relief.ts'
      export {localizeGround} from './gpu-track-locality.js'
      export {particles,createDropletProfiles} from './gpu-track-particles.ts'
      export {trackSprayProgram} from './native-rain.js'
    `}})
  const browser=await chromium.launch({channel:process.env.APEX_BROWSER||'msedge',headless:true,
    args:process.argv.includes('--software')?['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader']:[]})
  try{
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('http://localhost/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
    await page.goto('http://localhost/')
    await page.addScriptTag({content:source.outputFiles[0].text})
    const result=await page.evaluate(async()=>{
      const {T,createTrackHiZ,createTrackMeshlets,createTrackRelief,localizeGround,particles,trackSprayProgram,nativeGround,tsl}=fixture
      const adapter=await navigator.gpu?.requestAdapter()
      if(!adapter)throw Error('WebGPU unavailable')
      const device=await adapter.requestDevice(),issues=[]
      device.addEventListener('uncapturederror',e=>issues.push(e.error.message))
      const wait=async predicate=>{
        for(let i=0;i<200;i++){if(predicate())return;await new Promise(r=>setTimeout(r,25))}
        throw Error('GPU readback timed out '+issues.join(' '))
      }
      const renderer=new T.WebGPURenderer({device,antialias:false})
      await renderer.init()
      const relief=createTrackRelief(renderer)
      renderer.gpuDrivenRacing={terrainRelief:relief.acquire}
      const map=new T.DataTexture(new Uint8Array([100,139,99,255]),1,1)
      map.needsUpdate=true
      const material=nativeGround({source:new T.MeshLambertMaterial({map}),renderer,tsl},{wet:true,grass:map})
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(62,2,.1,200)
      camera.coordinateSystem=T.WebGPUCoordinateSystem;camera.updateProjectionMatrix();camera.updateMatrixWorld()
      const plane=new T.PlaneGeometry(10,10,64,64)
      plane.setAttribute('color',new T.BufferAttribute(new Float32Array(plane.attributes.position.count*3).fill(1),3))
      plane.rotateX(-Math.PI/2);plane.computeBoundingBox()
      // A regular 64-column plane is already perfectly packed into 32×1
      // strips. Test both retention and a deliberately interleaved input.
      const original=Array.from(plane.index.array)
      localizeGround([plane])
      if(plane.index.array.some((v,i)=>v!==original[i]))throw Error('Optimal input rewritten')
      const triangles=original.length/3
      for(let i=0;i<triangles;i++){
        const src=3*((i*2111)%triangles)
        plane.index.array.set(original.slice(src,src+3),i*3)
      }
      localizeGround([plane])
      const faces=arr=>{const all=[];for(let i=0;i<arr.length;i+=3)all.push(arr.slice(i,i+3).join('/'));return all.sort().join(',')}
      if(faces(original)!==faces(Array.from(plane.index.array)))throw Error('Triangle winding changed')
      const ground=new T.Mesh(plane,material);ground.position.set(0,-1,-6);scene.add(ground)
      await wait(()=>relief.stats.status!=='compiling')
      renderer.render(scene,camera)
      const meshlets=await createTrackMeshlets(renderer,1024*1024,false,1,false)
      const z=await createTrackHiZ(renderer,1024*1024,false,1,false)
      await meshlets.attachDepth(z)
      scene.userData.sun=true
      const resources=[]
      function upload(array,usage){
        const b=device.createBuffer({size:Math.ceil(array.byteLength/4)*4,usage:usage|GPUBufferUsage.COPY_SRC,mappedAtCreation:true})
        new array.constructor(b.getMappedRange()).set(array);b.unmap();resources.push(b);return b
      }
      const commands=device.createCommandEncoder(),key=device.createCommandEncoder()
      const depth=device.createTexture({size:[128,64],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT})
      const pass=key.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}})
      const vs=device.createShaderModule({code:'@vertex fn main(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return vec4f(f32(i%2u),f32(i/2u),.1,1.);}'})
      const pipeline=await device.createRenderPipelineAsync({layout:'auto',vertex:{module:vs},depthStencil:{format:'depth32float',depthCompare:'less',depthWriteEnabled:true}})
      pass.setPipeline(pipeline)
      const entries=[]
      const context={width:800,height:400,depth:true}
      function entryFor(geometry){
        const object=new T.Mesh(geometry,new T.MeshBasicMaterial())
        const index=geometry.index,position=geometry.attributes.position
        renderer.backend.get(index).buffer=upload(index.array,GPUBufferUsage.INDEX)
        renderer.backend.get(position).buffer=upload(position.array,GPUBufferUsage.STORAGE|GPUBufferUsage.VERTEX)
        object.name='terrain-tile'
        return {object,geometry,material:object.material,camera,scene,context,drawRange:geometry.drawRange,
          getIndex:()=>index,getDrawParameters:()=>({vertexCount:index.count,firstVertex:0})}
      }
      const blocker=new T.PlaneGeometry(1,1).translate(0,10,-4)
      const basic=entryFor(blocker)
      for(let i=0;i<8;i++)z.collect(basic,key)
      blocker.attributes.position.trackGroundPositions=true
      z.collect(basic,key)
      if(!z.encode(key,commands,camera,scene))throw Error('Missing depth pass')
      for(const Type of [Uint16Array,Uint32Array]){
        for(const flags of [[0,1,1,1,1],[1,0,1,0,0],[0,0,0,0,0],[1,1,1,1,1]]){
          const geo=new T.BufferGeometry()
          geo.setAttribute('position',new T.Float32BufferAttribute([0,0,-3,1,0,-3,0,1,-3,60,0,-3,61,0,-3,60,1,-3],3))
          const order=Type.from({length:192*5-3},(_,i)=>i%3+(flags[Math.floor(i/192)]?0:3))
          geo.setIndex(new T.BufferAttribute(order,1))
          const entry=entryFor(geo);entries.push(entry)
          if(!meshlets.record(entry,key,pass,renderer.backend.get(geo.index).buffer,order.length,0))throw Error('Meshlet rejected')
        }
      }
      pass.end()
      const sampled=meshlets.encode(key,commands,z)
      device.queue.submit([commands.finish(),key.finish()])
      meshlets.submitted(key,sampled,performance.now());meshlets.recycle(key);z.recycle(key)
      await wait(()=>meshlets.stats.sampledAt>0)
      const first={...meshlets.stats}
      // Only the view changes on the next frame. Verify actual indirect
      // arguments, then change a single geometry in place and repeat.
      async function frame(list,reset=false){
        const key=device.createCommandEncoder(),c=device.createCommandEncoder()
        const p=key.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}})
        p.setPipeline(pipeline)
        for(const e of list){
          const index=e.getIndex(),source=renderer.backend.get(index).buffer
          if(!meshlets.record(e,key,p,source,index.count,0))throw Error('Repeated draw rejected')
        }
        p.end()
        const before=meshlets.stats.sampledAt
        if(!reset)await wait(()=>performance.now()-before>2)
        const sampled=reset?meshlets.recover(key,c):meshlets.encode(key,c)
        device.queue.submit([c.finish(),key.finish()])
        if(!reset)meshlets.submitted(key,sampled,performance.now())
        meshlets.recycle(key)
        if(!reset)await wait(()=>meshlets.stats.sampledAt>before)
        return {...meshlets.stats}
      }
      camera.position.x=.05;camera.updateMatrixWorld()
      const stable=await frame(entries)
      const pos=entries[0].geometry.attributes.position
      pos.setX(0,75);pos.setX(1,76);pos.setX(2,75);pos.needsUpdate=true
      const changed=await frame(entries)
      await frame(entries,true)
      const recovered=await frame(entries)
      const short=await frame(entries.slice(0,2))
      const restored=await frame(entries)
      const reuse={first,stable,changed,recovered,short,restored}
      const variants=[]
      const profiles=fixture.createDropletProfiles(device)
      const getProfiles=async()=>profiles
      try{
        for(const kind of ['spray','rain','splash']){
          const defines={WET_SPRAY:1,RIVAL_SPRAY:1,RAIN_GLASS:kind!=='splash'}
          const uniforms={}
          for(const name of trackSprayProgram(defines,kind).tables){
            const width=({brakeGlow:2,edges:3,wheelState:3,lampHeight:3,screenCamber:1})[name]||4
            const length=({edges:34,roadBounds:4,roofline:17,screenCamber:5,windscreen:5,wheelState:40,rotorLight:40,lampShape:30,headlights:20})[name]||10
            uniforms[name]={value:Array.from({length},()=>width===1?0:new T['Vector'+width]())}
          }
          const variant=await particles(device,{defines,uniforms,rainEffect:kind},{color:'rgba8unorm',depth:'depth32float',samples:1,mask:false},{},getProfiles)
          variants.push(variant.kind);variant.release()
        }
      }finally{profiles.texture.destroy()}
      await device.queue.onSubmittedWorkDone()
      const stats={relief:{...relief.stats},localized:plane.userData.meshletAreaRatio,z:z.stats,meshlets:first,reuse,variants,issues}
      meshlets.release();z.release();relief.release();depth.destroy();for(const item of resources)item.destroy()
      renderer.dispose();device.destroy();return stats
    })
    const {first,stable,changed,recovered,short,restored}=result.reuse
    delete result.reuse
    console.log(JSON.stringify(result))
    assert(first.indexCopyBytes>0&&first.boundsUploadBytes>0)
    assert.equal(stable.indexCopyBytes,first.indexCopyBytes);assert.equal(stable.boundsUploadBytes,first.boundsUploadBytes)
    assert.equal(stable.indexReuseBytes,first.indexCopyBytes);assert.equal(stable.boundsReuseBytes,first.boundsUploadBytes)
    assert.equal(stable.sampledVisible,first.sampledVisible)
    assert.equal(changed.sampledVisible,first.sampledVisible-255);assert.equal(changed.boundsUploadBytes-first.boundsUploadBytes,5*32)
    assert.equal(recovered.sampledVisible,changed.sampledVisible);assert.equal(recovered.indexCopyBytes-changed.indexCopyBytes,2*first.indexCopyBytes)
    assert.equal(short.sampledVisible,128);assert.equal(restored.sampledVisible,changed.sampledVisible)
    assert.deepEqual([...errors,...result.issues],[])
    assert.equal(result.relief.status,'ready');assert(result.localized<.94)
    assert.equal(result.z.bundleDraws,8);assert.equal(result.z.sharedGroundDraws,1)
    assert.equal(result.meshlets.depthPasses,1);assert.equal(result.meshlets.indirectDispatches,1)
    assert.equal(result.meshlets.sampledDirectSpans,4);assert.equal(result.meshlets.sampledEmptyDraws,2)
    assert.equal(result.meshlets.sampledCopiedClusters,4);assert.equal(result.meshlets.sampledVisible,(255+128+319)*2)
    assert.deepEqual(result.variants,['spray','rain','splash'])
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
