import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as THREE from 'three'
import {paintProbe,rainReflections} from './reflections.js'
import {reflectionHulls} from './reflection-hulls.js'
import {roadSky} from './ray-road-sky.js'
import {skySources} from './sky-sources.js'
import {venueVisibility} from './venue-visibility.js'

globalThis.self??=globalThis
globalThis.navigator??={userAgent:'Node.js'}
const {nativeReflections}=await import('./native-reflections.js')

test('A wet road samples each sky revision once and stays dark under the actual deck',context=>{
  let reads=0
  const canvas=globalThis.OffscreenCanvas
  globalThis.OffscreenCanvas=class {
    getContext(){return {drawImage(){reads++},getImageData(){return {data:new Uint8ClampedArray(128*32*4).fill(210)}}}}
  }
  const sky=roadSky(),other=roadSky(),world=new THREE.Scene(),source=new THREE.Texture({width:2048,height:1024})
  const pmrem=new THREE.Texture()
  skySources.set(pmrem,source)
  context.after(()=>{
    if(canvas===undefined)delete globalThis.OffscreenCanvas
    else globalThis.OffscreenCanvas=canvas
    sky.dispose();other.dispose();pmrem.dispose();source.dispose()
  })
  source.mapping=THREE.EquirectangularReflectionMapping
  source.needsUpdate=true
  world.background=pmrem;world.backgroundIntensity=.46;world.backgroundRotation.y=Math.PI*.5
  const monaco={track:{id:'MC',length:3337}},monza={track:{id:'IT',length:5793}}
  sky.update(world,monaco,1400,0)
  assert.deepEqual(sky.frame.toArray(),[.25,.46,1,0])
  const uploaded=sky.image.version
  for(let i=0;i<120;i++)sky.update(world,monaco,1630+i,0)
  assert.equal(sky.frame.z,0)
  sky.update(world,monza,3027,0);assert.equal(sky.frame.z,0)
  sky.update(world,monaco,1576,0);assert.ok(sky.frame.z>0&&sky.frame.z<1)
  other.update(world,monza,2900,0)
  assert.equal(reads,1);assert.equal(sky.image.version,uploaded)
  source.needsUpdate=true;sky.update(world,monaco,1400,0)
  assert.equal(reads,2);assert.equal(sky.image.version,uploaded+1)
  world.background=null;sky.update(world,monaco,1400,0);assert.equal(sky.frame.z,0)
})

function drivingScene(native,fast=false,quality=2){
  const world=new THREE.Scene(),screen=new THREE.Vector2(3840,2160)
  const camera=new THREE.PerspectiveCamera(42,16/9,.06,2600)
  const vehicles=Array.from({length:6},()=>({root:new THREE.Group(),body:new THREE.Group(),finish:[]}))
  for(const vehicle of vehicles)world.add(vehicle.root)
  const settings={quality}
  const sim={settings,clock:0,started:true,resetSerial:0,brake:0,rivals:vehicles.slice(1).map(()=>({braking:false}))}
  const frames={color:0,mirror:0,faces:0},targets={},materials=new Set()
  let current=null,hook=null
  const renderer={
    nativeReflections,isWebGPURenderer:native,domElement:new EventTarget(),extensions:{has:()=>true},
    coordinateSystem:native?THREE.WebGPUCoordinateSystem:THREE.WebGLCoordinateSystem,
    shadowMap:{autoUpdate:true,needsUpdate:true},xr:{enabled:false},
    getPixelRatio:()=>settings.quality,getDrawingBufferSize:size=>size.copy(screen),
    getRenderTarget:()=>current,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getRenderObjectFunction:()=>hook,setRenderObjectFunction(callback){hook=callback},
    setRenderTarget(target){current=target},initRenderTarget(){},
    render(scene,view){
      view.updateMatrixWorld()
      if(scene.matrixWorldAutoUpdate)scene.updateMatrixWorld()
      if(scene!==world){
        materials.add(scene.children[0].material)
        if(current)targets.delta=current
      }else if(current?.texture.isCubeTexture)frames.faces++
      else if(current?.texture.userData.wetRoadMask){frames.color++;targets.color=current}
      else if(current){frames.mirror++;targets.mirror=current}
    }
  }
  camera.coordinateSystem=renderer.coordinateSystem
  camera.updateProjectionMatrix()
  camera.position.y=1.4
  const pass=rainReflections(renderer,vehicles,null,true,fast,settings)
  function drive(clock){
    sim.clock=clock
    pass.render(world,camera,clock,0,0,sim)
    assert.equal(current,null)
    assert.equal(hook,null)
    assert.equal(world.matrixWorldAutoUpdate,true)
    assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true})
  }
  return {world,screen,camera,vehicles,settings,sim,frames,targets,materials,renderer,pass,drive}
}

for(const native of [false,true]){
  const backend=native?'WebGPU':'WebGL2'
  for(const fast of [false,true])test(backend+' adaptive wet targets '+(fast?'fast':'full'),context=>{
    const {pass,drive,settings,screen,targets,materials}=drivingScene(native,fast)
    context.after(()=>pass.dispose())
    drive(0)
    const {color,delta,mirror}=targets
    assert.equal(color.width,3840)
    assert.equal(color.height,2160)
    assert.ok(color.depthTexture)
    assert.equal(pass.sceneDepth,color.depthTexture)
    assert.equal(Boolean(delta),fast)
    assert.equal(Boolean(mirror),native)
    const scaled=delta??mirror
    let releases=0
    scaled?.addEventListener('dispose',()=>releases++)
    if(scaled)assert.equal(scaled.width,fast?1280:3840)
    const originalMaterials=[...materials]
    let clock=0
    for(const reflectionScale of [1,.84,.67,.5,.35,.34,-1,NaN,2,undefined]){
      settings.reflectionScale=reflectionScale
      drive(clock+=.1)
      assert.equal(targets.color,color)
      assert.equal(targets.delta,delta)
      assert.equal(targets.mirror,mirror)
      assert.deepEqual([color.width,color.height],[3840,2160])
      assert.deepEqual([...materials],originalMaterials)
      if(reflectionScale<=.35&&scaled)assert.equal(scaled.width,fast?896:1920)
      if(!Number.isFinite(reflectionScale)&&scaled)assert.equal(scaled.width,fast?1280:3840)
      if(!native){
        const trace=originalMaterials[0]
        const signal=trace.uniforms.rainFrame.value.w
        if(reflectionScale<=.35)assert.equal(signal,-4)
        if(!Number.isFinite(reflectionScale))assert.equal(signal,0)
      }
    }
    assert.equal(releases,scaled?5:0)
    settings.reflectionScale=.35
    screen.set(800,450)
    drive(clock+=.1)
    assert.deepEqual([color.width,color.height],[800,450])
    assert.equal(pass.sceneDepth,color.depthTexture)
    if(scaled)assert.equal(scaled.width,fast?400:800)
    const lastRelease=releases
    settings.reflectionScale=.37
    drive(clock+=.1)
    assert.equal(releases,lastRelease)
    pass.dispose()
    assert.equal(pass.sceneDepth,undefined)
    if(scaled)assert.equal(releases,lastRelease+1)
  })

  test(backend+' probe cadence, camera cuts and forced captures',context=>{
    const {pass,renderer,vehicles,settings,sim,world,frames}=drivingScene(native)
    const rig=vehicles[0],probe=paintProbe(renderer,rig,2)
    context.after(()=>{probe.dispose();pass.dispose()})
    settings.reflectionScale=.35
    sim.rivals=[]
    function capture(clock,east,force=false){
      sim.clock=clock
      rig.root.position.x=east
      probe.update(world,force,sim)
      return frames.faces
    }
    assert.equal(capture(0,0),6)
    assert.equal(capture(.34,12),6)
    assert.equal(capture(.63,15),12)
    settings.reflectionScale=1
    assert.equal(capture(.98,28),18)
    assert.equal(capture(.98,28),18)
    assert.equal(capture(.98,28,true),24)
    settings.reflectionScale=.35
    assert.equal(capture(1,90),30)
    sim.resetSerial++
    assert.equal(capture(1,90),36)
  })
}

test('Wet shaders warm the linear target actually read by race optics',context=>{
  for(const native of [true,false])for(const fast of [false,true]){
    const {pass,renderer,settings}=drivingScene(native,fast,1)
    context.after(()=>pass.dispose())
    renderer.backend={device:{features:new Set(['rg11b10ufloat-renderable'])}}
    const targets=[]
    renderer.compileWorld=(_scene,_camera,options)=>targets.push(options?.mirror??null)
    renderer.compile=()=>targets.push(renderer.getRenderTarget())
    for(const mode of ['natural','realism','film','drive','off']){
      settings.raceOptics={mode}
      targets.length=0
      pass.compile()
      assert.equal(renderer.getRenderTarget(),null)
      assert.equal(targets.length,fast?2:1)
      if(fast)assert.equal(targets[0].depthBuffer,false)
      const target=targets.at(-1)
      if(mode==='off')assert.equal(target,null)
      else{
        assert.equal(target.texture.type,THREE.HalfFloatType)
        assert.equal(target.depthBuffer,false)
        assert.equal(target.depthTexture,null)
        assert.equal(target.samples,0)
        assert.equal(target.texture.internalFormat,native&&mode==='natural'?'rg11b10ufloat':null)
      }
    }
    if(!native){
      renderer.extensions.has=()=>false
      settings.raceOptics={mode:'drive'}
      pass.compile()
      assert.equal(targets.at(-1),null)
    }
  }
})

test('Wet passes publish only live world depth across resize, recovery and disabled reflections',context=>{
  for(const native of [false,true])for(const fast of [false,true]){
    const {renderer,world,camera,sim,vehicles,settings,targets,screen,drive,pass}=drivingScene(native,fast,2)
    settings.raceOptics={mode:'realism'}
    renderer.compileWorld=renderer.compile=()=>{}
    context.after(()=>pass.dispose())
    const sourceDepth=pass.sceneDepth
    for(const [width,height] of [[3840,2160],[1153,643]]){
      screen.set(width,height)
      drive(sim.clock+.05)
      const {color,delta,mirror}=targets
      assert.deepEqual([color.width,color.height],[width,height])
      assert.equal(color.depthTexture,sourceDepth)
      assert.equal(pass.sceneDepth,sourceDepth)
      assert.equal(sourceDepth.type,THREE.UnsignedIntType)
      assert.equal(color.depthBuffer,true)
      assert.equal(color.samples,0)
      if(delta)assert.equal(delta.depthBuffer,false)
      if(mirror)assert.notEqual(mirror.depthTexture,sourceDepth)
    }
    if(!native){
      renderer.domElement.dispatchEvent(new Event('webglcontextlost'))
      renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
      pass.compile();drive(sim.clock+.05)
      assert.equal(targets.color.depthTexture,pass.sceneDepth)
    }
    pass.dispose()
    assert.equal(pass.sceneDepth,undefined)
    const fresh=rainReflections(renderer,vehicles,null,true,fast,settings)
    context.after(()=>fresh.dispose())
    fresh.compile();fresh.render(world,camera,sim.clock,0,0,sim)
    assert.equal(targets.color.depthTexture,fresh.sceneDepth)
    assert.notEqual(fresh.sceneDepth,sourceDepth)
    fresh.dispose()
    const disabled=rainReflections(renderer,vehicles,null,false,fast,settings)
    context.after(()=>disabled.dispose())
    assert.equal(disabled.sceneDepth,undefined)
    disabled.render(world,camera,sim.clock,0,0,sim)
    assert.equal(renderer.getRenderTarget(),null)
  }
})

test('WebGPU capture partitions the active venue once and keeps seams, lights and shadow casters',context=>{
  const {world,renderer,pass,drive}=drivingScene(true)
  const geometry=new THREE.BoxGeometry(),material=new THREE.MeshLambertMaterial()
  const cube=new THREE.CubeCamera(.32,420,new THREE.WebGLCubeRenderTarget(24))
  const venue=venueVisibility(world),meshes=[]
  const lamp=new THREE.DirectionalLight()
  lamp.castShadow=true;world.add(lamp)
  const matrices=new THREE.Matrix4(),clip=new THREE.Matrix4(),frustum=new THREE.Frustum()
  const sites=[[-12,0,0],[12,0,0],[0,12,0],[0,-12,0],[0,0,12],[0,0,-12],[12,12,12],[620,0,0]]
  for(let i=0;i<78;i++){
    // A trackside batch may span both sides of the capture point even
    // when its sphere centre is well behind one of the six cameras.
    const spansEye=i>=72
    const mesh=new THREE.InstancedMesh(geometry,material,spansEye?2:1)
    const site=sites[i%sites.length]
    mesh.setMatrixAt(0,matrices.makeTranslation(...site))
    if(spansEye)mesh.setMatrixAt(1,matrices.makeTranslation(...site.map(v=>-9*v)))
    mesh.castShadow=true;mesh.visible=i!==14
    meshes.push(mesh);world.add(mesh)
    venue.register(mesh).prepare()
  }
  context.after(()=>{
    pass.dispose();cube.renderTarget.dispose();geometry.dispose();material.dispose()
    for(const mesh of meshes)mesh.dispose()
  })
  const children=world.children,draw=renderer.render
  let shots=0,fail=false
  renderer.backend={isWebGPUBackend:true}
  function normal(item,view,order,list){
    if(item===lamp)list.lights++
    if(item.isInstancedMesh&&item.layers.test(view.layers)&&frustum.intersectsObject(item))list.push(item)
    for(const child of item.children)if(child.visible)this._projectObject(child,view,order,list)
  }
  renderer._projectObject=normal
  renderer.sortObjects=true
  renderer.render=(scene,view)=>{
    draw(scene,view)
    if(scene!==world||!view.userData.wetMirror&&!renderer.getRenderTarget()?.texture.isCubeTexture)return
    view.coordinateSystem=renderer.coordinateSystem
    if(!view.userData.wetMirror)view.updateProjectionMatrix()
    scene.onBeforeRender(renderer,scene,view,renderer.getRenderTarget())
    assert.notEqual(renderer._projectObject,normal)
    const visible=[],list={lights:0,push(item){visible.push(item.id);if(fail)throw Error('interrupted projection')}}
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse),view.coordinateSystem)
    renderer._projectObject(world,view,0,list)
    assert.equal(list.lights,1)
    assert.deepEqual(visible,meshes.filter(mesh=>mesh.visible&&mesh.layers.test(view.layers)&&frustum.intersectsObject(mesh)).map(mesh=>mesh.id))
    assert.equal(renderer._projectObject,normal)
    scene.onAfterRender(renderer,scene,view)
    shots++
  }
  nativeReflections.captureProbe(renderer,world,cube)
  nativeReflections.captureProbe(renderer,world,cube,0,3)
  nativeReflections.captureProbe(renderer,world,cube,3,6)
  renderer.setRenderTarget(null)
  drive(0)
  assert.equal(shots,13)
  assert.ok(meshes.every(mesh=>mesh.castShadow&&mesh.parent===world))
  fail=true
  assert.throws(()=>nativeReflections.captureProbe(renderer,world,cube),/interrupted projection/)
  assert.equal(world.children,children)
  assert.equal(renderer._projectObject,normal)
})

test('Costly WebGPU probes publish two batches together, and abandon an incomplete cube at cuts or traffic',context=>{
  const {renderer,pass,frames,vehicles,sim,world}=drivingScene(true)
  const times=[],rig=vehicles[0],probe=paintProbe(renderer,rig,2)
  const timing=Object.getOwnPropertyDescriptor(globalThis,'performance')
  let clock=0
  globalThis.performance={now:()=>clock}
  context.after(()=>{Object.defineProperty(globalThis,'performance',timing);probe.dispose();pass.dispose()})
  const draw=renderer.render,bind=renderer.setRenderTarget
  let cube,face
  renderer.setRenderTarget=(target,index)=>{cube=target;face=index;bind(target)}
  renderer.render=(scene,view)=>{
    times.push([face,view.position.x,Number(cube.texture.generateMipmaps)])
    assert.equal(rig.root.visible,false)
    clock+=1.5;draw(scene,view)
  }
  function tick(time,x,force=false){
    sim.clock=time;sim.speed=47;rig.root.position.x=x
    times.length=0;probe.update(world,force,sim)
    assert.equal(cube,null)
    assert.equal(rig.root.visible,true)
    assert.equal(world.matrixWorldAutoUpdate,true)
    assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true})
    return times.length
  }
  assert.equal(tick(0,0),6)
  assert.equal(tick(.34,16),3)
  assert.deepEqual(times,[[0,16,0],[2,16,0],[4,16,0]])
  assert.equal(tick(.34,16),0)
  assert.equal(tick(.36,17),3)
  assert.deepEqual(times,[[1,16,0],[3,16,0],[5,16,1]])
  assert.equal(tick(.70,33),3)
  sim.resetSerial++
  assert.equal(tick(.72,34),6)
  assert.equal(tick(1.07,49),3)
  sim.rivals[0]={road:{x:50,y:0,z:3,rx:1,rz:0,bank:0},side:0}
  assert.equal(tick(1.09,50),6)
  sim.rivals=[]
  assert.equal(tick(1.44,66),6)
  assert.equal(tick(1.79,82),3)
  assert.equal(tick(1.89,87),6)
  assert.equal(tick(2.24,103),3)
  assert.equal(tick(2.24,103,true),6)
  assert.equal(frames.faces,54)
})

test('WebGPU mirror reuses nearby frames and invalidates stale traffic',context=>{
  const {drive,pass,settings,frames,vehicles,camera,sim}=drivingScene(true)
  context.after(()=>pass.dispose())
  settings.reflectionScale=.35
  drive(0)
  camera.position.x+=.02
  drive(.03)
  assert.equal(frames.mirror,1)
  drive(.07)
  assert.equal(frames.mirror,2)
  vehicles[5].root.position.z+=.3
  drive(.08)
  assert.equal(frames.mirror,3)
  sim.rivals[4].braking=true
  drive(.09)
  assert.equal(frames.mirror,4)
  camera.rotation.y=.25
  drive(.1)
  assert.equal(frames.mirror,5)
  sim.resetSerial++
  drive(.11)
  assert.equal(frames.mirror,6)
  settings.reflectionScale=1
  drive(.12)
  drive(.13)
  assert.equal(frames.mirror,8)
  assert.equal(frames.color,9)
})

for(const fast of [false,true])test('WebGPU onboard mirror limits near-car drift and restores rain after cuts '+(fast?'fast':'full'),context=>{
  const {pass,drive,frames,settings,vehicles,camera,world,renderer,sim,targets,screen}=drivingScene(true,fast,1)
  context.after(()=>pass.dispose())
  screen.set(1920,1080)
  settings.reflectionScale=.35
  const [player,rival]=vehicles
  player.root.visible=false
  rival.root.add(rival.body)
  rival.root.position.z=-90
  const rain={visible:true},splash={visible:false}
  world.userData.rainLayers=[rain,splash]
  const draw=renderer.render
  let interrupt=false
  renderer.render=(scene,view)=>{
    if(scene===world){
      assert.equal(rain.visible,view===camera)
      assert.equal(splash.visible,false)
      if(view!==camera){
        assert.equal(view.userData.wetMirror,true)
        if(interrupt)throw Error('interrupted mirror')
      }
    }
    draw(scene,view)
  }
  drive(0)
  camera.position.z=-.6;rival.root.position.z=-89
  drive(.016)
  assert.equal(frames.mirror,1,'distant traffic permits one held frame')
  drive(.032)
  assert.equal(frames.mirror,2)
  rival.root.position.z=-5.6
  drive(.048)
  assert.equal(frames.mirror,3)
  rival.root.position.x+=.06
  drive(.064)
  assert.equal(frames.mirror,4,'six centimetres span several pixels at five metres')
  rival.body.rotation.y+=.011
  drive(.080)
  assert.equal(frames.mirror,5,'a turning car can move its lamps without translating its origin')
  rival.body.position.x+=.0001
  drive(.096)
  assert.equal(frames.mirror,5,'subpixel suspension movement can still reuse the mirror')
  sim.cameraSerial=1
  drive(.097)
  assert.equal(frames.mirror,6)
  sim.cameraSerial++
  drive(.098)
  assert.equal(frames.mirror,7,'a camera cut at the same position invalidates a fresh capture')
  interrupt=true
  player.root.visible=true
  assert.throws(()=>drive(.113),/interrupted mirror/)
  assert.equal(rain.visible,true);assert.equal(splash.visible,false)
  assert.equal(renderer.getRenderObjectFunction(),null)
  assert.equal(renderer.getRenderTarget(),null)
  assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true})
  assert.equal(world.matrixWorldAutoUpdate,true)
  interrupt=false
  player.root.visible=false
  drive(.129)
  assert.equal(frames.mirror,8,'an interrupted capture must not be reused')
  for(const target of Object.values(targets)){
    let releases=0
    target.addEventListener('dispose',()=>releases++)
    context.after(()=>assert.equal(releases,1))
  }
  pass.dispose();pass.dispose()
  assert.equal(pass.sceneDepth,undefined)
})

test('Cached reflection slots reject detached or reparented wheel assemblies and recover on reattachment',t=>{
  const {world,renderer,vehicles,camera,sim,pass,frames}=drivingScene(false)
  const player=vehicles[0],rival=vehicles[1],pivot=new THREE.Group(),axle=new THREE.Group(),foreign=new THREE.Group()
  const paint=new THREE.MeshPhysicalMaterial(),wheel=new THREE.Mesh(new THREE.BoxGeometry(.32,.72,.72),paint)
  const shell=new THREE.Mesh(new THREE.BoxGeometry(1.8,1,4),paint)
  rival.root.add(rival.body,pivot);rival.body.add(shell);rival.finish.push(paint)
  pivot.add(axle);axle.add(wheel);pivot.position.set(-.85,.36,-1.3);shell.position.y=.7
  world.add(foreign);rival.root.position.z=-5
  sim.car={type:'G',width:1.9,length:4.4,height:1.4}
  sim.rivals=[{road:{x:0,y:0,z:-5,rx:1,rz:0,bank:0},side:0,car:{type:'F'},wheels:[{wetTyre:true}]}]
  const wet=reflectionHulls([rival]),probe=paintProbe(renderer,player,2,[rival])
  t.after(()=>{
    wet.uniforms.rimAtlas.value.dispose();probe.dispose();pass.dispose()
    shell.geometry.dispose();wheel.geometry.dispose();paint.dispose()
  })
  const capture=clock=>{
    sim.clock=clock;world.updateMatrixWorld(true);camera.updateMatrixWorld(true)
    wet.update(camera,clock);probe.update(world,false,sim)
    return wet.uniforms.vehicleHulls.value[0].hubs[0].w
  }
  assert.ok(capture(0)>0)
  capture(.29)
  assert.equal(frames.faces,12,'a Formula rival rain flash changes the probe even for a GT player')
  axle.removeFromParent()
  assert.equal(capture(.8),0)
  assert.equal(frames.faces,18)
  foreign.add(axle)
  assert.equal(capture(1.3),0)
  pivot.add(axle)
  assert.ok(capture(1.8)>0)
  foreign.add(pivot)
  assert.equal(capture(2.3),0)
  rival.root.add(pivot);pivot.visible=false
  assert.ok(capture(2.8)<0,'a hidden wheel still reserves its original wheel arch')
  pivot.visible=true
  assert.ok(capture(3.3)>0)
})
