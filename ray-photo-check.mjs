// Run after completing the game with node --test ray-photo-check.mjs.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {setTimeout as wait} from 'node:timers/promises'
import {DirectionalLight,Group,HemisphereLight,InterleavedBuffer,InterleavedBufferAttribute,Matrix4,Mesh,MeshBasicMaterial,MeshStandardMaterial,PerspectiveCamera,PlaneGeometry,PointLight,Scene,SpotLight,Vector3,Vector4} from 'three'
import {photoLights,samePhotoLights} from './ray-light-pool.js'
import {photoTraceWorker} from './ray-photo-worker.js'
import {photoField,photoProbeNormal,photoTrace,photoTraceFrame,photoTraceStatus} from './ray-photo.js'

const size=64,pixels=size*size
function plane(z,receiver){
  return {
    positions:new Float32Array([-4,-4,z,4,-4,z,4,4,z,-4,4,z]),
    normals:new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]),
    indices:new Uint16Array([0,1,2,0,2,3]),matrix:new Matrix4().toArray(),
    normalMatrix:[1,0,0,0,1,0,0,0,1],receiver,
    material:{red:1,green:.02,blue:.01,metal:0,scatter:.5,roughness:.09,
      strength:.93,glowR:0,glowG:0,glowB:0,unlit:!receiver}
  }
}

// A small isolated worker scope uses a controllable clock. The receiver at
// z=-2 reflects a red surface at z=-1. Only the receiver is rasterized here.
function trace({budget=1000,passes=1,wall=true,emitters,screen}={}){
  const self={postMessage:data=>messages.push(data)},messages=[]
  let clock=0
  runInNewContext('('+photoTraceWorker.toString()+')()',{self,performance:{now:()=>clock++}})
  const pieces=[plane(-2,true)]
  if(wall)pieces.push(plane(-1,false))
  if(emitters)Object.assign(pieces[1].material,{unlit:false,scatter:.82,green:1,blue:1})
  if(screen){
    const panel=plane(screen,false)
    for(let k=0;k<panel.positions.length;k+=3)panel.positions[k]=.5+panel.positions[k]*.05
    panel.material.red=panel.material.green=panel.material.blue=0
    pieces.push(panel)
  }
  const camera=new PerspectiveCamera(90,1,.01,20)
  self.onmessage({data:{pieces,count:pieces.length*2,clip:camera.projectionMatrix.toArray(),
    eye:[0,0,0],light:emitters?[0,1,0,0,0,0,0]:[0,1,0,1,1,1,.5],emitters,width:size,height:size,budget,passes}})
  assert.equal(messages.pop()?.done,true)
  return messages
}

test('Reflected local light uses a finite visibility segment and preserves power across split lamps',()=>{
  const lamp={x:1,y:0,z:-1.5,r:4,g:0,b:0,dx:0,dy:0,dz:0,outer:-2,inner:-2,range2:49,decay:2}
  const at=4*(size*size+size/2)
  const [lit]=trace({emitters:[lamp]})
  assert.equal(lit.lampRays,pixels);assert.equal(lit.lampBlocked,0)
  assert.equal(lit.rays,pixels*2)
  assert.ok(lit.output[at]>160);assert.equal(lit.output[at+1],0)
  const [split]=trace({emitters:Array(8).fill({...lamp,r:.5})})
  assert.equal(split.lampRays,lit.lampRays)
  assert.deepEqual(Uint8Array.from(split.output),Uint8Array.from(lit.output))
  const [screened]=trace({emitters:[lamp],screen:-1.25})
  assert.ok(screened.lampBlocked>0);assert.equal(screened.output[at],0)
  const [behind]=trace({emitters:[lamp],screen:-1.75})
  assert.equal(behind.output[at],lit.output[at])
  const [rejected]=trace({emitters:[{...lamp,outer:.98,inner:1,dx:1},{...lamp,range2:.04},{...lamp,z:0}]})
  assert.equal(rejected.output[at],0)
  const mixed=trace({emitters:[lamp,{...lamp,r:0,b:4}],passes:5}).at(-1)
  assert.equal(mixed.pass,5)
  assert.ok(mixed.output[at]>115&&mixed.output[at+2]>115)
  assert.equal(mixed.lampRays,pixels*5)
})

test('Camera layers, circuit fixture reuse and world-space beam aim affect the photo light snapshot',t=>{
  const scene=new Scene(),center=new Vector3(8000,0,-4000),camera=new PerspectiveCamera()
  const point=new PointLight(0xffffff,Math.PI,14),beam=new SpotLight(0x00ff00,Math.PI,28,.32,.5)
  point.name='race-fixed-practical-0';beam.name='race-rival-stop-glow-0'
  point.position.copy(center);beam.position.copy(center);beam.target.position.copy(center);beam.target.position.z+=3
  scene.add(point,beam,beam.target)
  t.after(()=>{point.dispose();beam.dispose()})
  const capture=()=>photoLights(scene,center,camera),a=capture()
  assert.equal(a.length,2);assert.equal(a[1].dz,1);assert.equal(a[1].g,1)
  assert.ok(samePhotoLights(a,capture()))
  point.userData.practicalFixture='tunnel:1578'
  assert.ok(!samePhotoLights(a,capture()))
  const b=capture();beam.target.position.y++
  assert.ok(!samePhotoLights(b,capture()))
  beam.layers.set(2);point.position.x+=100
  assert.equal(capture().length,0)
})

test('One complete reflection sample per receiver, including triangle seams',()=>{
  const [pass]=trace()
  assert.equal(pass.receivers,pixels)
  assert.equal(pass.rays,pixels)
  assert.equal(pass.triangles,4)
  assert.equal(pass.spacing,1)
  assert.equal(pass.output.length,pixels*16)
  for(let i=0;i<pixels;i++){
    const at=4*(i+Math.floor(i/size)*size)
    assert(pass.output[at]>pass.output[at+1]+100)
    assert(pass.output[at+3]>225)
    assert(pass.output[at+8*pixels+3]>0)
  }
  const [miss]=trace({wall:false})
  assert.equal(miss.triangles,2)
  assert.equal(miss.rays,pixels)
  assert(miss.output.subarray(0,pixels*8).every(value=>value===0))
})

test('Accumulation is deterministic and limited first passes have complete lattices',()=>{
  const full=trace({passes:3})
  assert.deepEqual(full.map(pass=>pass.pass),[1,3])
  assert.equal(full.at(-1).rays,pixels*3)
  // Each trace() runs in its own vm realm, so copy into host arrays before the
  // strict comparison (otherwise the differing Uint8Array prototypes fail it).
  assert.deepEqual(Uint8Array.from(full.at(-1).output),Uint8Array.from(trace({passes:3}).at(-1).output))
  const observed=new Set()
  for(let budget=40;budget<=100&&observed.size<2;budget++){
    const [pass]=trace({budget})
    if(!pass||pass.spacing===1||observed.has(pass.spacing))continue
    observed.add(pass.spacing)
    assert.equal(pass.rays,pixels/(pass.spacing**2))
    for(let row=0;row<size;row+=pass.spacing)for(let col=0;col<size;col+=pass.spacing){
      assert(pass.output[4*(row*size*2+col)+3]>225)
    }
  }
  assert.deepEqual([...observed].sort(),[2,4])
})

test('Reframing invalidates the old result and exiting releases workers and textures',async context=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  const jobs=[]
  class PhotoWorker {
    constructor(){jobs.push(this)}
    postMessage(data,transfers){this.data=structuredClone(data,{transfer:transfers})}
    terminate(){this.stopped=true}
  }
  Object.defineProperty(globalThis,'Worker',{value:PhotoWorker,configurable:true})
  const scene=new Scene(),body=new Group(),root=new Group(),camera=new PerspectiveCamera(90,1,.01,20)
  const paint=new MeshStandardMaterial(),wall=new MeshBasicMaterial({color:0xff0000})
  const geometry=new PlaneGeometry(8,8)
  const mirror=new Mesh(geometry,paint),target=new Mesh(geometry,wall)
  mirror.position.z=-2;target.position.z=-1
  body.add(mirror,target);root.add(body);scene.add(root);scene.updateMatrixWorld()
  const rig={root,body,finish:[paint]}
  const renderer={domElement:new EventTarget(),getDrawingBufferSize:out=>out.set(size,size)}
  const frame=()=>photoTraceFrame(renderer,scene,camera,rig,()=>{})
  context.after(()=>{
    photoTrace(false)
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
    geometry.dispose();paint.dispose();wall.dispose()
  })
  photoTrace(true);frame()
  assert.equal(photoTraceStatus().phase,'waiting')
  for(let attempt=0;attempt<60&&!jobs.length;attempt++)await wait(10)
  assert.equal(jobs.length,1)
  assert.equal(photoTraceStatus().phase,'tracing')
  assert.equal(jobs[0].data.count,4)
  assert(geometry.attributes.position.array.byteLength>0,'Never detach live mesh attributes')
  const reply=jobs[0].onmessage
  const [data]=trace()
  reply({data})
  const field=photoField(paint)
  let disposed=0
  field.texture.addEventListener('dispose',()=>disposed++)
  frame();assert.equal(photoTraceStatus().pass,1)
  camera.position.x=.1;frame()
  assert.equal(photoTraceStatus().pass,0)
  assert.equal(jobs[0].stopped,true)
  assert.equal(field.frame.w,0)
  reply({data})
  assert.equal(field.frame.w,0,'Stale replies cannot reactivate the previous camera')
  photoTrace(false);frame()
  assert.equal(photoTraceStatus().phase,'off')
  assert.equal(disposed,1)
  assert.equal(photoField(paint),undefined)
})

test('A stationary photo drops hidden sunlight, moved children, interleaved edits and changed finish bindings before draw',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker'),jobs=[]
  globalThis.Worker=class{
    postMessage(data,transfers){this.data=structuredClone(data,{transfer:transfers});jobs.push(this)}
    terminate(){this.stopped=true}
  }
  const scene=new Scene(),root=new Group(),body=new Group(),hinge=new Group()
  const camera=new PerspectiveCamera(90,1,.01,20),paint=new MeshStandardMaterial(),geometry=new PlaneGeometry(1,1)
  const positions=geometry.attributes.position
  const storage=new InterleavedBuffer(positions.array,3)
  geometry.setAttribute('position',new InterleavedBufferAttribute(storage,3,0))
  const panel=new Mesh(geometry,paint),rig={root,body,finish:[paint]}
  scene.add(root);root.add(body);body.add(hinge);hinge.add(panel);panel.position.z=-2
  const rival=new Group(),rivalBody=new Group(),rivalPaint=new MeshStandardMaterial()
  rivalBody.userData.glazing=true;rivalBody.add(new Mesh(geometry,rivalPaint));rival.add(rivalBody)
  rival.position.x=2
  const point=new PointLight(0xff0000,Math.PI,14);point.name='race-fixed-practical-0'
  const sun=scene.userData.sun=new DirectionalLight(0xffffff,Math.PI)
  const renderer={domElement:new EventTarget(),getDrawingBufferSize:out=>out.set(4,4)}
  const frame=()=>photoTraceFrame(renderer,scene,camera,rig,()=>{})
  t.after(()=>{
    photoTrace(false);geometry.dispose();paint.dispose();sun.dispose();rivalPaint.dispose();point.dispose()
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
  })
  async function publish(){
    const previous=jobs.length
    for(let i=0;i<150&&jobs.length===previous;i++)await wait(10)
    assert.equal(jobs.length,previous+1)
    jobs.at(-1).onmessage({data:{pass:1,rays:1,triangles:2,spacing:1,output:new Uint8Array(256)}})
    frame()
    assert.equal(photoTraceStatus().pass,1)
    return jobs.at(-1).data
  }
  photoTrace(true);frame()
  const initial=await publish()
  assert.equal(initial.pieces[0].matrix[14],-2)
  assert.deepEqual(initial.light.slice(3,6),[1,1,1])
  for(const [change,check] of [
    [()=>sun.visible=false,data=>assert.deepEqual(data.light.slice(3,6),[0,0,0])],
    [()=>hinge.position.x=.25,data=>assert.equal(data.pieces[0].matrix[12],.25)],
    [()=>{storage.array[0]=-.625;storage.needsUpdate=true},data=>assert.equal(data.pieces[0].positions[0],-.625)],
    [()=>scene.add(point),data=>assert.equal(data.emitters[0].r,1)],
    [()=>point.intensity*=2,data=>assert.equal(data.emitters[0].r,2)],
    [()=>point.removeFromParent(),data=>assert.equal(data.emitters.length,0)],
    [()=>scene.add(rival),data=>assert.equal(data.pieces.length,2)],
    [()=>rivalPaint.emissive.r=.6,data=>assert.equal(data.pieces[1].material.glowR,.6)],
    [()=>rival.position.x+=2,data=>assert.equal(data.pieces[1].matrix[12],4)],
    [()=>rival.position.x=13,data=>assert.equal(data.pieces.length,1)]
  ]){
    change();frame()
    assert.equal(photoField(paint).frame.w,0)
    assert.equal(jobs.at(-1).stopped,true)
    check(await publish())
  }
  hinge.visible=false;frame()
  assert.equal(photoField(paint).frame.w,0)
  hinge.visible=true;rig.finish=[];frame()
  assert.equal(photoField(paint),undefined)
})

test('A large paint mesh shares its bounded snapshot with all four wheels and a rival under tunnel lighting',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker'),jobs=[]
  globalThis.Worker=class{
    postMessage(data,transfers){this.data=structuredClone(data,{transfer:transfers});jobs.push(this)}
    terminate(){this.stopped=true}
  }
  const scene=new Scene(),root=new Group(),body=new Group(),other=new Group(),otherBody=new Group()
  const camera=new PerspectiveCamera(90,1,.01,20),paint=new MeshStandardMaterial(),trim=new MeshStandardMaterial()
  const hero=new PlaneGeometry(8,8,380,375),wheel=new PlaneGeometry(1,1,90,90)
  const rig={root,body,finish:[paint]},limits=new Vector4(1.54,7.74,7.74,7.07)
  photoProbeNormal(rig,new Vector3(0,1,0),{barrierLimits:{value:limits}})
  scene.add(root,other);root.add(body);other.add(otherBody);otherBody.userData.glazing=true
  body.add(new Mesh(hero,paint));body.position.z=-2;other.position.x=3
  for(let i=0;i<4;i++){
    const mesh=new Mesh(wheel,trim)
    mesh.position.x=i-2;mesh.position.z=-(i%2)
    body.add(mesh)
  }
  otherBody.add(new Mesh(wheel,trim))
  const fill=new HemisphereLight(0xff0000,0x0000ff,Math.PI),sun=scene.userData.sun=new DirectionalLight(0xffffff,Math.PI)
  scene.add(fill,sun);scene.userData.driveSky={diffuse:[.2,.2,.2]}
  const renderer={domElement:new EventTarget(),getDrawingBufferSize:out=>out.set(4,4)}
  const frame=()=>photoTraceFrame(renderer,scene,camera,rig,()=>{})
  t.after(()=>{
    photoTrace(false);hero.dispose();wheel.dispose();paint.dispose();trim.dispose();fill.dispose();sun.dispose()
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
  })
  photoTrace(true);frame()
  for(let i=0;i<150&&!jobs.length;i++)await wait(10)
  assert.equal(jobs.length,1)
  const {light,pieces,count}=jobs[0].data
  assert.equal(pieces.length,6)
  assert.ok(count<=275000&&count>=155000)
  assert.equal(count,pieces.reduce((total,item)=>total+item.quota,0))
  assert.equal(pieces[0].receiver,true);assert.ok(pieces[0].quota>count*.54)
  assert.ok(pieces.slice(1).every(item=>item.quota>1000&&item.positions===pieces[1].positions))
  assert.equal(pieces.at(-1).matrix[12],3)
  assert.deepEqual(light.slice(3,6),[0,0,0])
  assert.ok(Math.abs(light[7]-1.2*.17)<1e-6&&Math.abs(light[18]-1.028*.17)<1e-6)
  limits.w=0;frame();assert.ok(jobs[0].stopped)
  assert.ok(hero.index.array.byteLength&&wheel.attributes.position.array.byteLength)
})
