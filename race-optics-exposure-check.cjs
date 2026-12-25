// Run after implementation: node race-optics-exposure-check.cjs [--software] [--webgl2|--webgpu]
const {chromium}=require('playwright-core')
const {buildSync}=require('esbuild')
const path=require('node:path')
const assert=require('node:assert/strict')
const native=path.join(__dirname,'three-native.js')
const src=path.dirname(require.resolve('three/src/Three.js'))
const opts=new Set(process.argv.slice(2))
const backends=opts.has('--webgl2')?['webgl2']:opts.has('--webgpu')?['webgpu']:['webgl2','webgpu']

// Bundle the same Three.js source aliases as APEX.html. The frames are small
// enough to measure resolved EV directly on both GPUs without a race setup.
async function expose(backend){
  const gpu=backend==='webgpu'
  const renderer=gpu?new WebGPURenderer():new T.WebGLRenderer()
  if(gpu){
    await renderer.init()
    if(!renderer.backend.device)throw Error('No native WebGPU backend')
    renderer.backend.device.addEventListener('uncapturederror',e=>console.error(e.error.message))
  }
  const Target=gpu?T.RenderTarget:T.WebGLRenderTarget
  const target=(w,h)=>new Target(w,h,{depthBuffer:false,type:T.HalfFloatType})
  const {columns,rows}=exposureMeter
  // WebGPU copyTextureToBuffer pads rows to 256 bytes. 32 RGBA16F pixels
  // meet that requirement without resizing the game's one-pixel meter.
  const readWidth=32,grid=target(columns,rows),results=[target(readWidth,1),target(readWidth,1)]
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),null)
  quad.frustumCulled=false;scene.add(quad)
  const width=180,height=108
  const data=new Uint16Array(width*height*4)
  const frameTex=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType)
  frameTex.minFilter=frameTex.magFilter=T.LinearFilter
  const timing=new T.Vector4()
  const samples=materialFor(renderer,'MeterGrid',{frameTex},fx.meterGrid(gpu))
  const resolve=results.map(rt=>materialFor(renderer,'Meter',{meterTex:grid.texture,lastMeter:rt.texture,timing},fx.meter))
  const half=T.DataUtils.toHalfFloat
  const readPixel=async rt=>{
    const pixel=gpu?await renderer.readRenderTargetPixelsAsync(rt,0,0,readWidth,1):new Uint16Array(readWidth*4)
    if(!gpu)renderer.readRenderTargetPixels(rt,0,0,readWidth,1,pixel)
    const start=(readWidth>>1)*4
    return Array.from(pixel.subarray(start,start+4),T.DataUtils.fromHalfFloat)
  }
  let read=0
  async function measure(base,dt,replace){
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=(x+y*width)*4
      const light=half(replace?.((x+.5)/width,gpu?(y+.5)/height:1-(y+.5)/height)??base)
      data[i]=data[i+1]=data[i+2]=light;data[i+3]=half(1)
    }
    frameTex.needsUpdate=true
    if(dt==null){renderer.setRenderTarget(results[read]);renderer.clear(true,false,false)}
    renderer.setRenderTarget(grid);quad.material=samples;renderer.render(scene,camera)
    timing.set(Number(dt!=null),dt??0,0,0)
    quad.material=resolve[read];read=1-read
    const result=results[read]
    renderer.setRenderTarget(result);renderer.render(scene,camera)
    return (await readPixel(result))[0]
  }
  const texture=(values,w,h)=>{
    const tex=new T.DataTexture(Uint16Array.from(values,half),w,h,T.RGBAFormat,T.HalfFloatType)
    tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true
    return tex
  }
  // Compare the cached SMAA crossing with an independent texture lookup at
  // every pixel, including boundaries, long runs and right-angle corners.
  async function crossings(){
    const n=readWidth,values=[]
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      values.push(+(x%7===0||x+y===17||x===y),+(y%9===0||x===n-y||x+y===24),0,1)
    }
    const edgeTex=texture(values,n,n),pixel=new T.Vector2(1/n,1/n),result=target(n,n)
    async function evaluate(body,name){
      const mat=materialFor(renderer,name,{edgeTex,pixel},body)
      quad.material=mat;renderer.setRenderTarget(result);renderer.render(scene,camera)
      const data=gpu?await renderer.readRenderTargetPixelsAsync(result,0,0,n,n):new Uint16Array(n*n*4)
      if(!gpu)renderer.readRenderTargetPixels(result,0,0,n,n,data)
      renderer.setRenderTarget(null);mat.dispose()
      return data
    }
    const original=fx.areas.replace('corner[j]=crossing[1-k]','corner[j]=READ(edgeTex,at,0.)[1-k]')
    if(original===fx.areas)throw Error('Missing SMAA crossing expression')
    const before=await evaluate(original,'AreaReference'),after=await evaluate(fx.areas,'AreaCached')
    edgeTex.dispose();result.dispose()
    if(!before.some(Boolean))throw Error('No SMAA crossings in fixture')
    if(!after.every((v,i)=>v===before[i]))throw Error('Cached SMAA crossing changed a pixel')
    return after.length
  }
  async function historyEdge(){
    const current=texture([.1,.1,.1,1,.3,.3,.3,1,.3,.3,.3,1,.7,.7,.7,1],4,1)
    const velocity=texture([0,0,5,5],1,1)
    const history=texture([.4,.4,.4,5,0,0,1,50],2,1)
    const result=target(readWidth,1)
    const pixel=new T.Vector2(.25,1),historyPixel=new T.Vector2(.5,1)
    const mat=materialFor(renderer,'Temporal',{frameTex:current,pixel,speedMap:velocity,timing,history,historyPixel},fx.temporal)
    const image=async weight=>{
      timing.set(weight,0,0,0);quad.material=mat;renderer.setRenderTarget(result);renderer.render(scene,camera)
      return readPixel(result)
    }
    const mixed=await image(1),fresh=await image(0)
    const invalid=half(50)
    history.image.data[3]=invalid;history.needsUpdate=true
    const rejected=await image(1)
    renderer.setRenderTarget(null)
    for(const item of [current,velocity,history,result,mat])item.dispose()
    return {mixed,fresh,rejected}
  }
  async function grading(){
    const grade=new T.Vector4(), lens=new T.Vector4(), pixel=new T.Vector2(1,1)
    const lutTex=colourTable('warm'),result=target(readWidth,1)
    const render=async (values,profile)=>{
      const frameTex=texture([...values,1],1,1)
      const options={aa:'off',ao:'off',lut:profile}
      const inputs={frameTex,grade,lens,pixel,timing}
      if(profile!=='neutral')inputs.lutTex=lutTex
      const mat=materialFor(renderer,'FinishGrade',inputs,fx.finish(gpu,options))
      quad.material=mat;renderer.setRenderTarget(result);renderer.render(scene,camera)
      const rgb=(await readPixel(result)).slice(0,3)
      frameTex.dispose();mat.dispose()
      return rgb
    }
    const neutral=await render([1,1,1],'neutral')
    const mid=await render([.45,.45,.45],'warm')
    const shadow=await render([.024,.024,.024],'warm')
    const specular=await render([32,26,24],'warm')
    renderer.setRenderTarget(null);lutTex.dispose();result.dispose()
    return {neutral,mid,shadow,specular}
  }
  const normal=await measure(.25)
  const glare=await measure(.25,null,(x,y)=>Math.abs(x-.5)<.085&&Math.abs(y-.5)<.055?80:null)
  const sky=await measure(.25,null,(_,y)=>y<.32?8:null)
  const dark=await measure(.009)
  const hold=await measure(8,0)
  const exit=await measure(8,.2)
  const bright=await measure(8)
  const entry=await measure(.009,.2)
  const rewind=await measure(.25)
  const taa=await historyEdge()
  const graded=await grading()
  const compared=await crossings()
  renderer.setRenderTarget(null)
  for(const item of [grid,...results,frameTex,samples,...resolve,quad.geometry])item.dispose()
  renderer.dispose()
  return {normal,glare,sky,dark,hold,exit,bright,entry,rewind,taa,graded,compared}
}

async function run(){
  const {exposureContext}=await import('./race-optics-exposure.js')
  const clearNight=exposureContext({wet:false},{night:true})
  const wetDay=exposureContext({wet:true},{clock:1,glassRainClock:1,glassRainField:{mean:.7},wiperWet:.25,wiperPhase:.5})
  assert.deepEqual(clearNight,{visibility:1,adaptation:1.35})
  assert.ok(wetDay.visibility<.7&&wetDay.adaptation===1,'rain glare is rejected without speeding daytime exposure')
  assert.equal(exposureContext({wet:false},{lowLight:true}).adaptation,1.35,'dim scenes recover exposure faster')
  const contents=[
    "import * as T from 'three'",
    "import {WebGPURenderer} from 'three/webgpu'",
    "import * as fx from './race-optics-shaders.js'",
    "import {materialFor} from './race-optics-material.js'",
    "import {exposureMeter} from './race-optics-exposure.js'",
    "import {colourTable} from './race-optics-grade.js'",
    'window.expose='+expose.toString()
  ].join('\n')
  const code=buildSync({absWorkingDir:__dirname,stdin:{contents,resolveDir:__dirname},bundle:true,write:false,
    alias:{three:path.join(src,'Three.js'),'three/src':src,'three/webgpu':native,'three/tsl':native},target:'es2022'}).outputFiles[0].text
  const args=['--enable-unsafe-swiftshader','--enable-unsafe-webgpu']
  if(opts.has('--software'))args.push('--use-webgpu-adapter=swiftshader','--use-angle=swiftshader')
  const browser=await chromium.launch({headless:true,args,...(process.env.APEX_EXECUTABLE?
    {executablePath:process.env.APEX_EXECUTABLE}:{channel:process.env.APEX_BROWSER||'msedge'})})
  let reference
  try{
    for(const backend of backends){
      const page=await browser.newPage(),errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
      await page.route('https://exposure.invalid/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>APEX</title>'}))
      await page.goto('https://exposure.invalid/')
      await page.addScriptTag({content:code})
      const v=await page.evaluate(backend=>window.expose(backend),backend)
      await page.close()
      console.log(backend,v)
      assert.deepEqual(errors,[])
      assert.equal(v.compared,4096)
      assert.ok(Math.abs(v.normal-.12)<.02)
      assert.ok(Math.abs(v.normal-v.glare)<.03&&Math.abs(v.normal-v.sky)<.16)
      assert.ok(Math.abs(v.hold-v.dark)<.01&&Math.abs(v.dark-2.2)<.01)
      assert.ok(Math.abs(v.bright+.82)<.01&&Math.abs(v.rewind-v.normal)<.01)
      assert.ok(v.exit>v.bright&&v.entry<v.dark&&v.dark-v.exit>v.entry-v.bright)
      const {mixed,fresh,rejected}=v.taa
      assert.ok(mixed[0]>fresh[0]+.015&&mixed[0]<.4,'retain the matching history tap')
      assert.ok(Math.abs(mixed[0]-mixed[2])<.002,'discard the mismatched blue tap before interpolation')
      assert.deepEqual(rejected,fresh,'use the current frame if no history tap matches')
      assert.equal(mixed[3],5,'preserve unblended current depth')
      const {neutral,mid,shadow,specular}=v.graded
      assert.deepEqual(neutral,[1,1,1],'leave neutral grading unchanged')
      assert.ok(mid[0]>.49&&mid[2]<.43,'warm the midtones')
      assert.ok(shadow.every(c=>Math.abs(c-.024)<.0005),'keep deep road tones legible')
      assert.deepEqual(specular,[32,26,24],'preserve strong HDR highlights and channel order')
      if(reference)for(const key in v){
        if(key==='taa'){
          for(const i of ['mixed','fresh','rejected'])for(let j=0;j<4;j++)assert.ok(Math.abs(v.taa[i][j]-reference.taa[i][j])<.003,i+' differs by backend')
        }else if(key==='graded'){
          for(const i of ['neutral','mid','shadow','specular'])for(let j=0;j<3;j++)assert.ok(Math.abs(v.graded[i][j]-reference.graded[i][j])<.003,i+' grade differs by backend')
        }else assert.ok(Math.abs(v[key]-reference[key])<.025,key+' differs by backend')
      }
      reference=v
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
