// Optional GPU integration fixture bundled by hd-check.cjs --browser. The
// shipping game does not import this module, or expose any renderer internals.
import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, PerspectiveCamera, Scene, WebGLRenderer, type Texture, type MeshStandardMaterial
} from 'three'
import {WebGPURenderer} from 'three/webgpu'
import {featureReport} from './gpu-features.ts'
import {createHdPack} from './hd-pack.ts'
import {wheelTrimFor} from './hd-contract.cjs'

// Opt in with --webgpu. Exercise both the adapter's enabled compression
// features and a second real device requested without any of those features.
async function exerciseGpu(carId=34,compression=true) {
  const adapter=await navigator.gpu?.requestAdapter()
  if (!adapter) throw Error('WebGPU integration requested but no adapter was available')
  const names:GPUFeatureName[]=['texture-compression-bc','texture-compression-astc','texture-compression-etc2']
  const requiredFeatures=compression ? names.filter(name=>adapter.features.has(name)) : []
  const device=await adapter.requestDevice({requiredFeatures})
  const renderer=new WebGPURenderer({device,antialias:false})
  const scene=new Scene(),body=new Group(),cabin=new Group(),wheel=new Group()
  const hd=createHdPack()
  const camera=new PerspectiveCamera(55,1,.01,100)
  const report=document.createElement('details')
  const textures=new Map<Texture,number>()
  if(carId===33){body.userData.flap=new Group();body.add(body.userData.flap)}
  wheel.name='steering-wheel'
  cabin.add(wheel)
  scene.add(cabin,new HemisphereLight(0xffffff,0xcccccc,2))
  camera.position.set(0,1.15,3)
  camera.lookAt(0,.65,0)
  device.pushErrorScope('validation')
  try {
    await renderer.init()
    if (renderer.backend.device!==device) throw Error('Unexpected WebGPU fallback')
    renderer.setSize(160,160)
    featureReport(report,renderer,device)
    hd.sync({carId,body,cabin,renderer,inside:true})
    const until=performance.now()+30000
    while (hd.status().state==='loading' && performance.now()<until) {
      await new Promise<void>(resolve=>setTimeout(resolve,10))
    }
    const status=hd.status()
    if (status.state!=='ready'||status.loaded!==2) throw Error('Incomplete GPU fixture '+JSON.stringify(status))
    cabin.traverse(node=>{
      const mesh=node as Mesh
      if (!mesh.isMesh) return
      mesh.frustumCulled=false
      for (const material of [mesh.material].flat() as MeshStandardMaterial[]) {
        const map=material.roughnessMap
        if (!map || textures.has(map)) continue
        textures.set(map,0)
        map.addEventListener('dispose',()=>textures.set(map,textures.get(map)!+1))
      }
    })
    const recorded=()=>!!report.textContent?.includes('高清座舱材质')
    if (recorded()) throw Error('GPU texture recorded without a draw')
    await renderer.renderAsync(scene,camera)
    await device.queue.onSubmittedWorkDone()
    const uploads=[...textures.keys()].map(texture=>{
      const image:GPUTexture=renderer.backend.get(texture).texture
      return {format:image.format,mips:image.mipLevelCount,expected:texture.mipmaps?.length}
    })
    const used=recorded()
    hd.cockpit(false,renderer)
    if (wheel.children.length || cabin.children.length!==1) throw Error('GPU cockpit still mounted')
    if ([...textures.values()].some(count=>count!==1)) throw Error('Shared GPU texture disposal imbalance')
    const failure=await device.popErrorScope()
    if (failure) throw Error(failure.message)
    return {status,requiredFeatures,uploads,used}
  } finally {
    hd.clear()
    renderer.dispose()
    // Three reports explicit GPUDevice destruction through its loss handler too.
    // Only this fixture's device is being retired, after disposal has finished.
    const onLoss=renderer.onDeviceLost
    renderer.onDeviceLost=info=>{
      if (info.reason!=='destroyed') onLoss.call(renderer,info)
    }
    device.destroy()
    await device.lost
  }
}

async function exercise(carId=33, cycles=3, hasBody=true) {
  const hd=createHdPack()
  const bodyCount=hasBody?1:0
  const body=new Group(), cabin=new Group(), wheel=new Group()
  if(carId===33){body.userData.flap=new Group();body.add(body.userData.flap)}
  wheel.name='steering-wheel'
  cabin.add(wheel)
  const scene=new Scene()
  scene.add(body,cabin,new HemisphereLight(0xffffff,0xbbbbbb,1.5))
  const camera=new PerspectiveCamera(55,1,.05,10000)
  camera.position.set(0,1.35,6)
  camera.lookAt(0,.8,0)
  const rings=[-20,-19,-18].map(order=>{
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new BufferAttribute(new Float32Array([0,0,0,.1,0,0,0,.1,0]),3))
    geometry.setAttribute('color',new BufferAttribute(new Float32Array(9).fill(1),3))
    if (order===-20) geometry.setAttribute('mountainParallax',new BufferAttribute(new Float32Array(3),1))
    const ring=new Mesh(geometry,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
    ring.renderOrder=order
    ring.name='terrain-ridgeline'
    ring.frustumCulled=false
    scene.add(ring)
    return {ring,geometry}
  })
  const route={step:1,get:()=>({x:0,y:0,z:0,yaw:0,rx:1,rz:0})}
  const selection={carId,body,cabin,scene,trackId:'IT',path:route,sim:{damage:{total:0}}}
  if (location.protocol==='file:') {
    hd.sync(selection)
    hd.retry()
    hd.clear()
    return {offline:hd.status().state}
  }
  const renderer=new WebGLRenderer({antialias:false})
  renderer.setSize(160,160)
  function draw() {
    renderer.render(scene,camera)
    const {memory,render,programs}=renderer.info
    return {geometries:memory.geometries,textures:memory.textures,programs:programs?.length,triangles:render.triangles}
  }
  async function ready(count:number) {
    const end=performance.now()+30000
    while (hd.status().state==='loading' && performance.now()<end) {
      await new Promise<void>(resolve=>setTimeout(resolve,10))
    }
    const status=hd.status()
    if (status.state!==(count?'ready':'idle')||status.loaded!==count) throw Error('Unexpected HD progress '+JSON.stringify(status))
  }
  const frames=[]
  try {
    const baseline=draw()
    for (let cycle=0;cycle<cycles;cycle++) {
      hd.sync({carId,body})
      await ready(bodyCount)
      if(carId===33&&!body.userData.flap.children.some((part:Group)=>part.userData.apexHD==='body:33')) throw Error('Missing active wing trim')
      const garage=draw()
      hd.sync({...selection,renderer,inside:false})
      await ready(bodyCount+2)
      if (wheel.children.length || cabin.children.length!==1) throw Error('Hidden cockpit unexpectedly mounted')
      const exterior=draw()
      hd.cockpit(true,renderer)
      await ready(bodyCount+3)
      const decoded=hd.status()
      const anchor=wheelTrimFor('cockpit:'+carId,wheel.children)
      const trim=wheel.getObjectByName(anchor)
      if (!trim || trim.parent!==wheel || trim.userData.apexHD!=='cockpit:'+carId || !trim.children.length) throw Error('Missing steering trim')
      const driving=draw()
      hd.detail(.4)
      const reduced=draw()
      hd.detail(1)
      const restored=draw()
      hd.cockpit(false,renderer)
      await ready(bodyCount+2)
      if (wheel.children.length || cabin.children.length!==1) throw Error('Cockpit still resident')
      const left=draw()
      hd.sync({carId,body})
      await ready(bodyCount)
      if (wheel.children.length || rings.some(({ring,geometry})=>ring.geometry!==geometry)) throw Error('Stale race model')
      const returned=draw()
      hd.clear()
      if(carId===33&&body.userData.flap.children.length) throw Error('Stale active wing trim')
      const cleared=draw()
      frames.push({garage,exterior,driving,reduced,restored,left,returned,cleared,decoded,anchor})
    }
    return {baseline,frames,webglError:renderer.getContext().getError()}
  } finally {
    hd.clear()
    for (const {ring,geometry} of rings) {geometry.dispose();ring.material.dispose()}
    renderer.dispose()
    renderer.forceContextLoss()
  }
}

Object.assign(window,{exerciseHd:exercise,exerciseHdGpu:exerciseGpu})
