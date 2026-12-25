// Numeric sky and fog probes. Run with node daylight-check.cjs [--software].
const {chromium}=require('playwright-core')
const {buildSync}=require('esbuild')
const path=require('node:path')
const assert=require('node:assert/strict')
async function measure(gpu){
  const canvas=document.createElement('canvas')
  const renderer=gpu?await createNativeRenderer({canvas,allowSoftware:true}):new T.WebGLRenderer({canvas})
  if(gpu)renderer.backend.device.addEventListener('uncapturederror',e=>console.error(e.error.message))
  renderer.setSize(65,65);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.09
  const camera=new T.PerspectiveCamera(8,1,.1,2000),scene=new T.Scene()
  const source=skyDome(),sun=trackSun.clone().normalize()
  scene.background=scene.environment=source
  scene.backgroundIntensity=source.userData.intensity
  scene.backgroundRotation.y=scene.environmentRotation.y=-Math.atan2(sun.z,sun.x)
  scene.fog=new T.FogExp2(source.userData.horizon,.002)
  scene.userData.sunOffset=trackSun
  const base=scene.fog.color.clone()
  if(gpu)renderer.configureEnvironment(scene,true)
  else{
    const point={y:0}
    weatherInputs.set(scene,{settings:{},path:{points:[point],get:()=>point}})
    configureEnvironment(renderer,scene,true)
    scene.children.find(o=>o.userData.volumetricWeather).visible=false
  }
  const Target=gpu?T.RenderTarget:T.WebGLRenderTarget
  const rt=new Target(65,65,{type:T.HalfFloatType})
  const buffer=new Uint16Array(64*4)
  async function read(direction){
    camera.lookAt(direction);renderer.setRenderTarget(rt);renderer.render(scene,camera)
    const line=gpu?await renderer.readRenderTargetPixelsAsync(rt,0,32,64,1):buffer
    if(!gpu)renderer.readRenderTargetPixels(rt,0,32,64,1,line)
    return Array.from(line.slice(32*4,32*4+3),T.DataUtils.fromHalfFloat)
  }
  const disc=await read(sun),halo=await read(sun.clone().applyAxisAngle(camera.up,.018))
  const away=await read(new T.Vector3(-sun.x,sun.y,-sun.z))
  // The fixed sky seed puts a cloud edge opposite the sun at (126,530).
  const yaw=((126.5/source.image.width)-.5)*Math.PI*2
  const height=Math.PI*(.5-530.5/source.image.height)
  const cloud=await read(new T.Vector3(Math.cos(yaw),Math.tan(height),Math.sin(yaw))
    .applyAxisAngle(camera.up,scene.backgroundRotation.y))
  const horizon=new T.Vector3(1,0,0),sky=await read(horizon)
  scene.backgroundRotation.y+=Math.PI/2
  const turned=await read(sun.clone().applyAxisAngle(camera.up,Math.PI/2))
  const direct=[]
  if(!gpu){
    renderer.setRenderTarget(null);camera.lookAt(horizon);renderer.render(scene,camera)
    const gl=renderer.getContext(),pixel=new Uint8Array(4)
    gl.readPixels(32,32,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    const fog=scene.fog.color.clone().convertLinearToSRGB().multiplyScalar(255).toArray()
    direct.push(...fog.map((v,i)=>Math.abs(v-pixel[i])))
  }
  renderer.setRenderTarget(null);rt.dispose()
  if(gpu)renderer.releaseScene(scene)
  else{releaseEnvironment(scene);scene.userData.dispose()}
  if(scene.background!==source||scene.children.length)throw Error('sky release')
  renderer.dispose()
  return {disc,halo,away,cloud,turned,sky,fog:base.toArray(),direct}
}
;(async()=>{
  const native=path.join(__dirname,'three-native.js'),src=path.dirname(require.resolve('three/src/Three.js'))
  const contents=[
    "import * as T from 'three'",
    "import {createNativeRenderer} from './native-renderer.js'",
    "import {configureEnvironment,releaseEnvironment} from './graphics-recovery.js'",
    "import {skyDome,trackSun} from './materials.js'",
    "import {weatherInputs} from './weather-volume-inputs.js'",
    'window.measure='+measure.toString()
  ].join('\n')
  const code=buildSync({absWorkingDir:__dirname,stdin:{contents,resolveDir:__dirname},bundle:true,write:false,
    alias:{three:path.join(src,'Three.js'),'three/src':src,'three/addons':path.resolve(src,'../examples/jsm'),
      'three/webgpu':native,'three/tsl':native},target:'es2022'}).outputFiles[0].text
  const args=['--enable-unsafe-swiftshader','--enable-unsafe-webgpu']
  if(process.argv.includes('--software'))args.push('--use-webgpu-adapter=swiftshader','--use-angle=swiftshader')
  const browser=await chromium.launch({headless:true,args,...(process.env.APEX_EXECUTABLE?
    {executablePath:process.env.APEX_EXECUTABLE}:{channel:process.env.APEX_BROWSER||'msedge'})})
  let reference
  function compare(a,b,epsilon){a.forEach((x,i)=>assert.ok(Math.abs(x-b[i])<epsilon,x+' vs '+b[i]))}
  try{
    for(const gpu of [false,true]){
      const page=await browser.newPage(),errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
      await page.route('https://daylight.invalid/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>APEX</title>'}))
      await page.goto('https://daylight.invalid/')
      await page.addScriptTag({content:code})
      const v=await page.evaluate(gpu=>window.measure(gpu),gpu)
      await page.close()
      console.log(gpu?'WebGPU':'WebGL 2',v)
      assert.deepEqual(errors,[])
      assert.ok(v.disc[0]>2&&v.disc[0]>v.halo[0]&&v.halo[0]>v.away[0])
      assert.ok(v.cloud[0]>.82&&v.cloud[0]<v.halo[0]&&v.away[0]<.12)
      assert.ok(v.direct.every(x=>x<3))
      compare(v.sky,v.fog,.006)
      compare(v.disc,v.turned,.035)
      if(reference)for(const field of ['disc','halo','away','cloud','sky'])compare(v[field],reference[field],.08)
      reference=v
    }
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
