import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

const root=fileURLToPath(new URL('.',import.meta.url))
const source=path.dirname(createRequire(import.meta.url).resolve('three/src/Three.js'))
const native=path.join(root,'three-native.js')
async function buildFixture(serial=false){
  return build({
  plugins:serial?[{name:'serialize-probe',setup(build){
    build.onLoad({filter:/[\\/]reflections\.js$/},async({path})=>{
      const text=await readFile(path,'utf8')
      assert.ok(text.includes('const stagger=timed&&'))
      return {contents:text.replace('const stagger=timed&&','const stagger=false&&')}
    })
  }}]:[],
  alias:{three:path.join(source,'Three.js'),'three/src':source,'three/addons':path.resolve(source,'../examples/jsm'),
    'three/webgpu':native,'three/tsl':native},
  stdin:{resolveDir:root,contents:
    "export * as THREE from 'three/webgpu';export {createNativeRenderer} from './native-renderer.js';export {rainReflections,paintProbe} from './reflections.js';export {skyDome} from './materials.js';export * as photo from './ray-photo.js';export {configureEnvironment} from './graphics-recovery.js';export {underbody} from './underbody.js'"},
  bundle:true,minify:true,write:false,globalName:'fixture',target:'es2022'
  })
}
const bundle=await buildFixture()

// Isolate CPU submission time for a moving car and 1,600 trackside details.
// Warm both cube targets and drive the same 12 open-track captures twice.
async function probeSample(){
  const {THREE,createNativeRenderer,paintProbe}=fixture
  const canvas=document.createElement('canvas'),settings={quality:2,reflectionScale:1}
  const renderer=await createNativeRenderer({canvas,settings,allowSoftware:true})
  const device=renderer.backend.device
  renderer.setSize(256,128);renderer.shadowMap.enabled=false
  device.addEventListener('uncapturederror',event=>console.error(event.error.message))
  const world=new THREE.Scene(),rig={root:new THREE.Group(),body:new THREE.Group(),finish:[]}
  const shape=new THREE.BoxGeometry(1.4,1,1),surface=new THREE.MeshBasicMaterial()
  rig.root.add(rig.body);world.add(rig.root)
  for(let i=0;i<1600;i++){
    const mesh=new THREE.Mesh(shape,surface)
    mesh.position.set((i%2?1:-1)*(9+(i%7)),2.5*(i%3),75-i*.24)
    mesh.updateMatrix();mesh.matrixAutoUpdate=false
    world.add(mesh)
  }
  const probe=paintProbe(renderer,rig,2),sim={clock:0,speed:40,settings,started:true,rivals:[]}
  const draw=renderer.render.bind(renderer)
  let faces=0,submitted=0
  renderer.render=(...args)=>{faces++;return draw(...args)}
  const costs=[],batch=[],positions=[]
  async function compareCubes(){
    const native=renderer.nativeReflections,full=native.probeTarget(renderer,64),split=native.probeTarget(renderer,64)
    const eye=new THREE.CubeCamera(.32,420,full),panels=[],room=new THREE.Scene()
    const colors=[0xff0000,0x00ff00,0x0000ff,0xffff00,0xff00ff,0x00ffff]
    for(let i=0;i<6;i++){
      const box=new THREE.Mesh(shape,new THREE.MeshBasicMaterial({color:colors[i]}))
      box.position.setComponent(i>>1,i%2?-3:3)
      panels.push(box);room.add(box)
    }
    const capture=(target,start,end)=>{
      eye.renderTarget=target
      native.captureProbe(renderer,room,eye,start,end)
      renderer.setRenderTarget(null)
      target.texture.generateMipmaps=true
    }
    async function pixels(target){
      const texture=renderer.backend.get(target.texture).texture
      const bytes=texture.format==='rg11b10ufloat'?4:8,count=texture.mipLevelCount
      const encoder=device.createCommandEncoder(),levels=[]
      let size=0
      for(let level=0;level<count;level++){
        const width=texture.width>>level,stride=Math.ceil(width*bytes/256)*256
        levels.push({width,stride,offset:size})
        size+=6*width*stride
      }
      const buffer=device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      try{
        for(let mipLevel=0;mipLevel<count;mipLevel++){
          const {width,stride,offset}=levels[mipLevel]
          encoder.copyTextureToBuffer({texture,mipLevel},{buffer,bytesPerRow:stride,rowsPerImage:width,offset},[width,width,6])
        }
        device.queue.submit([encoder.finish()]);await buffer.mapAsync(GPUMapMode.READ)
        const output=new Uint8Array(buffer.getMappedRange()).slice(),centers=new Set()
        const {width,stride}=levels[0]
        for(let i=0;i<6;i++){
          const address=stride*(width*i+width/2)+bytes*width/2
          centers.add(output.slice(address,address+bytes).toString())
        }
        return {output,centers:centers.size,count,format:texture.format}
      }finally{buffer.destroy()}
    }
    try{
      capture(full,0,6)
      capture(split,0,3);await device.queue.onSubmittedWorkDone();capture(split,3,6)
      const a=await pixels(full),b=await pixels(split)
      let differences=0
      for(let i=0;i<a.output.length;i++)if(a.output[i]!==b.output[i])differences++
      return {differences,centers:a.centers,mips:a.count,format:a.format}
    }finally{
      renderer.releaseScene?.(room)
      for(const mesh of panels)mesh.material.dispose()
      full.dispose();split.dispose()
    }
  }
  try{
    for(let i=0;i<=480&&submitted<96;i++){
      sim.clock=i/60;rig.root.position.z=-sim.speed*sim.clock
      const start=performance.now()
      probe.update(world,false,sim)
      const cost=performance.now()-start
      if(faces){
        if(submitted>=24){
          costs.push(cost);batch.push(faces);positions.push(i)
        }
        submitted+=faces
        await device.queue.onSubmittedWorkDone();faces=0
      }
    }
    const time=costs.reduce((a,b)=>a+b,0),total=batch.reduce((a,b)=>a+b,0)
    costs.sort((a,b)=>a-b)
    const image=await compareCubes()
    return {total,batch,positions,image,perSix:+(time*6/total).toFixed(2),ms:[.5,.9,1].map(f=>+costs[Math.min(costs.length-1,Math.floor(costs.length*f))].toFixed(2))}
  }finally{
    probe.dispose();renderer.releaseScene?.(world);shape.dispose();surface.dispose();renderer.dispose()
  }
}

async function sample({webgpu,fast,limited}){
  const {THREE,createNativeRenderer,rainReflections}=fixture
  const width=640,height=360
  const canvas=document.createElement('canvas'),copy=document.createElement('canvas')
  copy.width=width;copy.height=height
  const pixels=copy.getContext('2d',{willReadFrequently:true})
  const settings={quality:2,reflectionScale:1}
  const renderer=webgpu?await createNativeRenderer({canvas,settings,allowSoftware:true}):new THREE.WebGLRenderer({canvas,preserveDrawingBuffer:true})
  const device=renderer.backend?.device
  if(limited)renderer.maxTextureSize=320
  device?.addEventListener('uncapturederror',event=>console.error(event.error.message))
  renderer.setSize(width,height)
  renderer.shadowMap.enabled=false
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(50,width/height,.06,500)
  camera.position.y=1.4
  scene.background=new THREE.Color(0x171717)
  const road=webgpu?new THREE.MeshBasicNodeMaterial():new THREE.MeshBasicMaterial({color:0x303030})
  if(webgpu){
    road.fragmentNode=THREE.vec4(.03,.03,.03,.16)
    road.nativeRoadWater=road.nativePavement=true
  }else road.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=.16;')
  }
  const pavement=new THREE.Mesh(new THREE.PlaneGeometry(160,160),road)
  pavement.rotation.x=-Math.PI/2
  const wall=new THREE.Mesh(new THREE.BoxGeometry(6,2,.2),new THREE.MeshBasicMaterial({color:0xff0000}))
  wall.position.set(0,1,-8)
  scene.add(pavement,wall)
  const pass=rainReflections(renderer,[],null,true,fast,settings)
  async function frame(visible,scale,sim){
    wall.visible=visible
    settings.reflectionScale=scale
    pass.render(scene,camera,2,0,0,sim)
    pixels.drawImage(canvas,0,0)
    if(device)await device.queue.onSubmittedWorkDone()
    else if(renderer.getContext().getError())throw Error('WebGL error while rendering wet road')
    return pixels.getImageData(0,Math.floor(height*.75),width,Math.floor(height*.25)).data
  }
  try{
    pass.compile()
    if(webgpu&&!await renderer.finishShaders())throw Error('WebGPU pipelines unavailable')
    const empty=await frame(false,1),full=await frame(true,1)
    const reduced=await frame(true,.35),restored=await frame(true,1)
    let fullRed=0,reducedRed=0,changed=0
    for(let channel=0;channel<full.length;channel+=4){
      if(full[channel]>empty[channel]+8&&full[channel]>full[channel+1]+8)fullRed++
      if(reduced[channel]>empty[channel]+8&&reduced[channel]>reduced[channel+1]+8)reducedRed++
      if(Math.abs(full[channel]-restored[channel])>3)changed++
    }
    let sky=null
    if(!limited){
      // Aim entirely at the track. The local plane is above a low camera on
      // the downslope of a crest, so neither the mirror nor SSR sees sky.
      // Changing background intensity cannot change the flat road material.
      camera.rotation.x=-.49
      const sim={road:{x:0,y:1.5,z:0,rx:1,rz:0,grade:0,bank:0}}
      const dome=fixture.skyDome(false,true)
      scene.background=dome;scene.backgroundBlurriness=.035
      scene.environment=dome
      if(webgpu)renderer.configureEnvironment(scene,true)
      else{
        fixture.configureEnvironment(renderer,scene,true)
        if(scene.background===dome)throw Error('Expected the filtered WebGL background')
      }
      scene.backgroundIntensity=0
      const before=await frame(false,1,sim)
      scene.backgroundIntensity=dome.userData.intensity
      const after=await frame(false,1,sim)
      scene.backgroundRotation.y=Math.PI*.5
      const rotated=await frame(false,1,sim)
      const totals=[0,0,0],samples=before.length/4
      let brighter=0,azimuth=0
      for(let k=0;k<before.length;k+=4){
        if(after[k+2]>before[k+2]+2)brighter++
        if(Math.abs(after[k+2]-rotated[k+2])>1)azimuth++
        for(let c=0;c<3;c++)totals[c]+=after[k+c]-before[k+c]
      }
      sky={samples,brighter,azimuth,deltaRGB:totals.map(sum=>Number((sum/samples).toFixed(2)))}
      renderer.releaseScene?.(scene);scene.background=null;scene.environment=null;dome.dispose()
    }
    return {backend:webgpu?'WebGPU':'WebGL2',fast,limited,fullRed,reducedRed,changed,sky}
  }finally{
    pass.dispose()
    renderer.releaseScene?.(scene)
    for(const mesh of [wall,pavement]){mesh.geometry.dispose();mesh.material.dispose()}
    renderer.dispose()
  }
}

async function chassisSample({webgpu,drive=false}){
  const {THREE,createNativeRenderer,paintProbe,underbody,skyDome,configureEnvironment}=fixture
  const width=256,height=128,settings={quality:2,reflectionScale:1}
  const canvas=document.createElement('canvas'),copy=document.createElement('canvas')
  copy.width=width;copy.height=height
  const pixels=copy.getContext('2d',{willReadFrequently:true})
  const renderer=webgpu?await createNativeRenderer({canvas,settings,allowSoftware:true}):new THREE.WebGLRenderer({canvas,preserveDrawingBuffer:true})
  const device=renderer.backend?.device
  device?.addEventListener('uncapturederror',event=>console.error(event.error.message))
  renderer.setSize(width,height);renderer.shadowMap.enabled=false
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(25,width/height,.06,500)
  const root=new THREE.Group(),body=new THREE.Group(),paint=new THREE.MeshPhysicalMaterial({metalness:1,roughness:.09,clearcoat:.54})
  const extents=[]
  if(drive&&device){
    const utils=renderer.backend.bindingUtils,write=utils.updateBinding.bind(utils)
    utils.updateBinding=binding=>{
      if(binding.isNodeUniformsGroup)for(const u of binding.uniforms){
        const value=u.getValue?.()
        if(value?.isVector4&&Math.abs(value.x-.98)<.001)extents.push([+value.w.toFixed(3),+binding.buffer[u.offset+3].toFixed(3)])
      }
      return write(binding)
    }
  }
  const rig={root,body,finish:[paint]},car={width:2,length:4.4,height:1.4}
  const road=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshBasicMaterial({color:0x969696}))
  road.rotation.x=-Math.PI/2
  const floor=new THREE.Mesh(new THREE.BoxGeometry(1.92,.12,4.2),new THREE.MeshBasicMaterial())
  floor.position.y=.13
  body.add(floor);root.add(body);scene.add(root,road)
  underbody(root,body,car)
  const shade=root.getObjectByName('underbody-occlusion')
  // The opaque test plate bakes the player's shape. Hide it once baked so
  // every measured pixel belongs to a single sloping painted receiver.
  floor.visible=false
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.72),paint)
  panel.rotation.x=.29;panel.position.set(0,.48,.5);root.add(panel)
  const sky=skyDome(false,false)
  scene.background=scene.environment=sky;scene.backgroundIntensity=.91
  if(webgpu)renderer.configureEnvironment(scene,true)
  else configureEnvironment(renderer,scene,true)
  const probe=paintProbe(renderer,rig,2),sim={car,settings,clock:0,started:true,rivals:[]}
  async function frame(enabled,lift=0){
    shade.visible=enabled;body.position.y=lift
    sim.clock+=.04
    camera.position.set(0,1.3,root.position.z+3.3);camera.lookAt(0,.48,root.position.z+.5)
    probe.update(scene,false,sim)
    renderer.render(scene,camera)
    pixels.drawImage(canvas,0,0)
    if(device)await device.queue.onSubmittedWorkDone()
    else if(renderer.getContext().getError())throw Error('WebGL error while rendering paint')
    const image=pixels.getImageData(101,54,54,20).data
    let sum=0
    for(let i=0;i<image.length;i+=4)sum+=image[i+1]
    return Number((sum/(image.length/4)).toFixed(2))
  }
  try{
    if(drive){
      // The direct light used by the integrator is intentionally absent
      // from the renderer. The hidden roof can change only the worker's
      // indirect sunlight, never the rasterized road, sky or shadow map.
      const sun=new THREE.DirectionalLight(0xffffff,Math.PI*3)
      sun.position.set(0,1,0);scene.userData.sun=sun
      sim.progress=0;sim.path={count:160,step:1,track:{id:'IT',length:160,width:5},
        get:i=>({x:0,y:0,z:i>=80?160-i:-i,rx:1,rz:0,width:5,yaw:0,bank:0,grade:0})}
      const roof=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),1)
      roof.receiveShadow=true;roof.layers.set(7)
      scene.add(roof)
      paint.metalness=0;paint.roughness=.64;paint.clearcoat=0
      panel.rotation.x=.91
      const workerFrame=async x=>{
        roof.setMatrixAt(0,new THREE.Matrix4().makeScale(45,1,45).setPosition(x,23,0))
        roof.instanceMatrix.needsUpdate=true
        sim.clock+=3
        await frame(false)
        const deadline=performance.now()+3500
        let status
        do{
          await new Promise(resolve=>setTimeout(resolve,8))
          sim.clock+=.005
          probe.update(scene,false,sim)
          status=probe.driveLightStatus()
          if(status.failed)throw Error('GI Worker failed')
        }while(!status.active&&performance.now()<deadline)
        if(!status.active)throw Error('No driving GI result')
        const initial=await frame(false),green=await frame(false)
        return {x,initial,green,rays:status.rays,structures:status.structureTriangles,shadows:status.shadows,blocked:status.structureBlocked}
      }
      try{
        const open=await workerFrame(142),closed=await workerFrame(0),again=await workerFrame(142)
        const conditions=[]
        for(const [environment,power] of [[.80,2.78],[.45,.41]]){
          scene.environmentIntensity=environment;sun.intensity=power
          const full=await workerFrame(142),shade=await workerFrame(0)
          conditions.push({environment,power,open:full.green,shaded:shade.green})
        }
        scene.environmentIntensity=.8;sun.intensity=2.78
        const elapsed=[],draw=renderer.render.bind(renderer)
        let faces=0,active=0
        renderer.render=(world,view,...args)=>{
          if(world===scene&&view!==camera)faces++
          return draw(world,view,...args)
        }
        sim.speed=60
        for(let i=1;i<=65;i++){
          sim.progress=i;root.position.z=-i;camera.position.z=3.3-i;sim.clock+=1/60
          const then=performance.now()
          probe.update(scene,false,sim)
          elapsed.push(performance.now()-then)
          if(probe.driveLightStatus().active)active++
          renderer.render(scene,camera)
          if(i%8===0){
            if(device)await device.queue.onSubmittedWorkDone()
            else renderer.getContext().finish()
          }
          await new Promise(resolve=>setTimeout(resolve,2))
        }
        elapsed.sort((a,b)=>a-b)
        const driveStats={active,frames:elapsed.length,faces,ms:[32,61,64].map(i=>+elapsed[i].toFixed(3))}
        // Keep the raster scene unchanged and move the player past a real
        // Monza bridge profile. The delayed result should cross the dark
        // interval and return to the same open-track receiver intensity.
        const station=1611,points=[]
        const get=i=>({x:0,y:0,z:station-i,width:5,rx:1,rz:0,yaw:0,bank:0,grade:0,curve:0})
        points[station]=get(station)
        sim.path={count:5802,step:1,track:{id:'IT',width:5,length:5802},points,get}
        sim.progress=station-21;sim.speed=90;root.position.z=21
        await workerFrame(142)
        const samples=[]
        for(let i=-13;i<=13;i++){
          sim.progress=station+i*1.5;root.position.z=-i*1.5;camera.position.z=3.3+root.position.z
          sim.clock+=1/60
          probe.update(scene,false,sim)
          renderer.render(scene,camera)
          pixels.drawImage(canvas,0,0)
          const image=pixels.getImageData(101,54,54,20).data
          let green=0
          for(let p=1;p<image.length;p+=4)green+=image[p]
          samples.push([i*1.5,probe.driveLightStatus().shadows,+(green*4/image.length).toFixed(2)])
          await new Promise(resolve=>setTimeout(resolve,1000/60))
        }
        const darkest=samples.reduce((a,b)=>a[2]<b[2]?a:b)
        const bridge={start:samples[0],darkest,end:samples.at(-1),peak:Math.max(...samples.map(row=>row[1]))}
        return {webgpu,open,closed,again,conditions,driveStats,bridge,extentMismatches:extents.filter(([a,b])=>a!==b).length}
      }finally{roof.geometry.dispose();roof.material.dispose();roof.dispose();sun.dispose()}
    }
    const bright=await frame(false),grounded=await frame(true),lifted=await frame(true,.21)
    panel.rotation.x=-.64
    const skyBefore=await frame(false),skyAfter=await frame(true)
    panel.rotation.x=.29
    root.position.z=-9;sim.clock+=.4
    const beforeBlend=await frame(true),duringBlend=await frame(true)
    sim.clock+=.22
    const afterBlend=await frame(true)
    return {webgpu,bright,grounded,lifted,skyBefore,skyAfter,beforeBlend,duringBlend,afterBlend}
  }finally{
    probe.dispose();renderer.releaseScene?.(scene);sky.dispose();shade.material.map.dispose()
    for(const mesh of [floor,shade,panel,road]){mesh.geometry.dispose();mesh.material.dispose()}
    renderer.dispose()
  }
}

async function photoSample(){
  const {THREE,photo}=fixture
  const root=new THREE.Group(),body=new THREE.Group(),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(80,1,.01,20)
  // The reflector at z=-2 must be visible to the camera. The target at
  // z=-1 initially faces the reflector, then turns to mask it completely.
  const paint=new THREE.MeshStandardMaterial(),wall=new THREE.MeshStandardMaterial({roughness:.82,side:THREE.BackSide})
  const geometry=new THREE.PlaneGeometry(8,8,16,12)
  const mirror=new THREE.Mesh(geometry,paint),panel=new THREE.Mesh(geometry,wall)
  mirror.position.z=-2;panel.position.z=-1
  const lamp=new THREE.PointLight(0xff0000,Math.PI,7)
  lamp.name='race-fixed-practical-0';lamp.position.set(.5,0,-1.5)
  body.add(mirror,panel);root.add(body);scene.add(root,lamp)
  const rig={root,body,finish:[paint]}
  const renderer={domElement:document.createElement('canvas'),getDrawingBufferSize:out=>out.set(64,64)}
  const draw=()=>photo.photoTraceFrame(renderer,scene,camera,rig,()=>{})
  async function run(){
    draw()
    const deadline=performance.now()+7500
    while(performance.now()<deadline){
      const status=photo.photoTraceStatus()
      if(status.phase==='unavailable')throw new Error('Serialized photo worker unavailable')
      if(status.phase==='ready'){
        const field=photo.photoField(paint)?.texture.image.data
        return {...status,center:field?Array.from(field.subarray(16512,16515)):null}
      }
      await new Promise(resolve=>setTimeout(resolve,10))
    }
    throw new Error('Timed out waiting for the photo worker')
  }
  try{
    photo.photoTrace(true)
    const lit=await run()
    lamp.visible=false;draw()
    const disabled=photo.photoField(paint).frame.w===0
    const dark=await run()
    wall.side=THREE.FrontSide
    const hidden=await run()
    wall.side=THREE.BackSide
    const restored=await run()
    return {lit,dark,disabled,hidden,restored}
  }finally{
    photo.photoTrace(false);geometry.dispose();lamp.dispose();paint.dispose();wall.dispose()
  }
}

const browser=await chromium.launch({channel:'msedge',headless:true,args:[
  '--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader'
]})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  await page.route('http://localhost:38110/**',route=>route.fulfill({body:'<body></body>',contentType:'text/html'}))
  await page.goto('http://localhost:38110/reflection')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  await page.context().setOffline(true)
  if(process.argv.includes('--probe')){
    const serial=await buildFixture(true)
    for(const [mode,variant] of [['serial',serial],['adaptive',bundle]]){
      await page.addScriptTag({content:variant.outputFiles[0].text})
      const result=await page.evaluate(probeSample)
      console.log(mode,JSON.stringify(result))
      assert.deepEqual(errors,[])
      assert.equal(result.total,72)
      assert.equal(result.image.centers,6)
      assert.equal(result.image.mips,7)
      assert.equal(result.image.differences,0)
      if(mode==='serial')assert.ok(result.batch.every(count=>count===6))
    }
  }else if(process.argv.includes('--drive')){
    const results=[]
    for(const webgpu of [true,false]){
      const result=await page.evaluate(chassisSample,{webgpu,drive:true})
      console.log('Drive GI',JSON.stringify(result))
      results.push(result)
    }
    for(const result of results){
      assert.deepEqual(errors,[])
      assert.ok(result.closed.blocked>200&&result.open.blocked===0&&result.again.blocked===0)
      assert.ok(result.closed.green<result.open.green-1&&Math.abs(result.open.green-result.again.green)<1)
      assert.equal(result.extentMismatches,0)
      assert.ok(result.conditions.every(({open,shaded})=>open>shaded))
      assert.ok(result.driveStats.active>20)
      const {start,darkest,end,peak}=result.bridge
      assert.ok(peak>180&&darkest[2]<Math.min(start[2],end[2])-5)
    }
  }else{
  const {lit,dark,disabled,hidden,restored}=await page.evaluate(photoSample)
  console.log('Offline photo worker',JSON.stringify({lit,dark,disabled,hidden,restored}))
  assert.equal(disabled,true)
  assert.equal(lit.spacing,1);assert.ok(lit.lampRays>0);assert.equal(lit.lampBlocked,0)
  assert.equal(dark.spacing,1);assert.equal(dark.lampRays,0)
  assert.ok(lit.center[0]>dark.center[0]+20)
  assert.deepEqual(lit.center.slice(1),dark.center.slice(1))
  assert.equal(lit.receivers,64*64);assert.equal(dark.receivers,lit.receivers)
  assert.equal(dark.reused,true)
  assert.equal(hidden.empty,true);assert.equal(hidden.occludedPixels,64*64)
  assert.equal(hidden.receivers,0);assert.equal(hidden.rays,0);assert.equal(hidden.center,null)
  assert.equal(restored.receivers,lit.receivers);assert.deepEqual(restored.center,dark.center)
  for(const webgpu of [false,true]){
    const result=await page.evaluate(chassisSample,{webgpu})
    console.log('Painted contact',JSON.stringify(result))
    assert.deepEqual(errors,[])
    assert.ok(result.bright>result.lifted+10&&result.lifted>result.grounded+10)
    assert.ok(Math.abs(result.skyBefore-result.skyAfter)<1)
    for(const sample of [result.beforeBlend,result.duringBlend,result.afterBlend])assert.ok(Math.abs(sample-result.grounded)<2)
  }
  let nativeCoverage=0
  for(const [webgpu,fast,limited] of [[false,false,false],[false,true,false],[true,false,false],[true,true,false],[true,false,true]]){
    const result=await page.evaluate(sample,{webgpu,fast,limited})
    console.log(result)
    assert.deepEqual(errors,[])
    assert.ok(result.fullRed>100&&result.reducedRed>100,'The reflected wall should remain visible at both budgets')
    assert.equal(result.changed,0,'Restoring full quality should restore identical lighting')
    if(result.sky){
      assert.ok(result.sky.brighter>result.sky.samples*.7,'Sky fills the unsupported reflection')
      assert.ok(result.sky.azimuth>result.sky.samples*.05,'Sky orientation follows the panorama')
    }
    if(webgpu&&!fast&&!limited)nativeCoverage=result.fullRed
    if(limited)assert.ok(result.fullRed>nativeCoverage*.7,'Upscaling the scene should retain the reflected surface')
  }
  }
}finally{await browser.close()}
