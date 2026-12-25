const assert=require('node:assert/strict')
const {readFile}=require('node:fs/promises')
const {build}=require('esbuild')
const {chromium}=require('playwright-core')

function sample(){
  const {THREE,vehicleMask}=window.modules
  const renderer=new THREE.WebGLRenderer({antialias:false})
  const camera=new THREE.PerspectiveCamera(),scene=new THREE.Scene()
  const vectors=(count,Type=THREE.Vector4)=>Array.from({length:count},()=>new Type())
  const data={
    carSize:new THREE.Vector3(1,2,1.4),roofline:vectors(17),endCompression:vectors(6),
    vehicles:vectors(6),openFront:new THREE.Vector4(),openRear:new THREE.Vector4(),
    roadPlane:vectors(6),suspension:vectors(6),wheelState:vectors(24,THREE.Vector3),carCount:1,
    rotorLight:vectors(24),rotorGain:vectors(6),brakeGlow:vectors(6,THREE.Vector2),
    lampShape:vectors(18),lampHeight:vectors(6,THREE.Vector3),headlights:vectors(12),
    beamShape:vectors(6),beamAxis:vectors(6),headTilt:vectors(6),tailTilt:vectors(6),
    samplePoint:new THREE.Vector3(),droplet:false
  }
  for(const [index,vehicle] of data.vehicles.entries()){
    vehicle.set(0,0,1,0)
    data.suspension[index].set(1,0,1,0)
    data.beamAxis[index].set(0,0,1,0)
    // The dipped aim is supplied per lamp through headTilt (race-headlight-aim.js).
    data.headTilt[index].set(0,-.025,0,-.025)
  }
  for(const strip of data.roofline)strip.set(1.4,.72,.5,1)
  const uniforms=Object.fromEntries(Object.entries(data).map(([key,value])=>[key,{value}]))
  const material=new THREE.ShaderMaterial({
    defines:{WET_SPRAY:1},uniforms,
    vertexShader:`${vehicleMask}
      uniform vec3 samplePoint;
      uniform bool droplet;
      varying vec2 gain;
      void main(){
        vec2 glow;
        float visible=vehicleExposure(samplePoint,true,droplet,glow);
        gain=glow*visible;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`varying vec2 gain;
      void main(){gl_FragColor=vec4(gain,0.,1.);}`
  })
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material)
  quad.frustumCulled=false
  scene.add(quad)
  const target=new THREE.WebGLRenderTarget(1,1),pixel=new Uint8Array(4)
  renderer.setRenderTarget(target)
  function measure(channel){
    renderer.render(scene,camera)
    renderer.readRenderTargetPixels(target,0,0,1,1,pixel)
    return pixel[channel]
  }
  data.brakeGlow[0].set(.1,.1)
  data.lampHeight[0].set(.04,.04,.04)
  data.samplePoint.set(0,.5,3.4)
  const rear=[1,2,3].map(count=>{
    for(let slot=0;slot<3;slot++)data.lampShape[slot].set((slot-1)*.24,.5,2,slot<count?.12:0)
    return measure(0)
  })
  data.headlights[0].set(-.62,.5,-2,.12)
  data.headlights[1].set(.62,.5,-2,.12)
  data.samplePoint.set(-.62,.45,-4)
  const beams=()=>[[1,0],[0,1],[1,1]].map(([left,right])=>{
    data.beamShape[0].set(.04,.04,left,right)
    return measure(1)
  })
  const clear=beams()
  uniforms.carCount.value=2
  data.vehicles[1].set(-.62, -3,1,0)
  const shadow=beams()
  data.vehicles[1].x=9
  const open=beams()
  uniforms.carCount.value=1
  data.beamShape[0].set(.04,.04,1,0)
  const profile=[[0,0],[.5,0],[0,.5],[.92,0],[1.1,0]].map(([east,up])=>{
    data.samplePoint.set(-.62+east*.97,.45+up*.51,-4)
    return measure(1)
  })
  data.headlights[0].set(0,.5,-2,.12)
  data.headlights[1].set(.5,.5,-2,.12)
  data.samplePoint.set(.25,.5,-2.6)
  camera.position.set(1.5,.5,-3.2)
  const mist=beams()
  uniforms.droplet.value=true
  const rightView=beams()
  camera.position.x=-1
  const leftView=beams()
  const error=renderer.getContext().getError()
  quad.geometry.dispose();material.dispose();target.dispose();renderer.dispose()
  return {rear,clear,shadow,open,profile,mist,rightView,leftView,error}
}

async function check(){
  const bundle=await build({
    stdin:{resolveDir:__dirname,contents:`import * as THREE from 'three'
      import {vehicleMask} from './effects.js'
      window.modules={THREE,vehicleMask}`},
    plugins:[{name:'spray-shader',setup(builder){
      builder.onLoad({filter:/[\\/]effects\.js$/},async({path})=>({contents:await readFile(path,'utf8')+'\nexport {vehicleMask}'}))
    }}],bundle:true,write:false,target:'es2022'
  })
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(),errors=[]
    page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text())})
    page.on('pageerror',error=>errors.push(error.message))
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const result=await page.evaluate(sample)
    console.log(result)
    const {rear,clear,shadow,open,profile,mist,rightView,leftView,error}=result
    assert.deepEqual(errors,[]);assert.equal(error,0)
    assert.ok(rear[0]>0&&rear[1]>=rear[0]&&rear[2]>=rear[1])
    assert.ok(clear[0]>0&&clear[2]>=clear[0]&&clear[2]>=clear[1])
    assert.ok(shadow[0]<clear[0]&&shadow[1]===clear[1]&&shadow[2]<clear[2]);assert.deepEqual(open,clear)
    assert.ok(profile[0]>profile[1]&&profile[1]===profile[2]&&profile[2]>profile[3]&&profile[3]>0&&profile[4]===0)
    assert.ok(mist[0]>0&&mist[2]>=mist[0])
    assert.ok(rightView[0]>rightView[1]&&rightView[1]>=0)
    assert.ok(leftView.some((value,index)=>value!==rightView[index]))
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
