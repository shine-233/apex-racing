// Node CPU microbenchmarks. No rendering, no browser, no worker startup
// or GPU time. The observer and reflected patch use the production worker.
import assert from 'node:assert/strict'
import {Group,Matrix4,PerspectiveCamera,PlaneGeometry,PointLight,Scene,Vector3} from 'three'
import {driveEmitterRange,driveEmitters,driveLightSources} from './ray-drive-emitters.js'
import {photoLights} from './ray-light-pool.js'
import {photoTraceWorker} from './ray-photo-worker.js'

const scene=new Scene(),camera=new PerspectiveCamera(60,16/9,.01,20),lamps=[]
for(let i=0;i<1024;i++)scene.add(new Group())
for(let i=0;i<4;i++){
  const lamp=new PointLight(0xfff0cd,12,15)
  lamp.name='race-fixed-practical-'+i
  lamp.position.set(i&1?2.6:-2.6,i&2?2.1:-2.1,-1.5)
  scene.add(lamp);lamps.push(lamp)
}
const plain={children:scene.children},inverse=new Matrix4(),sim={settings:{}}
function schedule(scene){
  let count=0
  for(let i=0;i<60;i++){
    for(const lamp of driveLightSources(scene))if(driveEmitterRange(lamp))count++
    if(i%4===0)count+=driveEmitters(scene,sim,inverse,[],false).length
  }
  return count
}
function measure(action,n,repeat=1){
  for(let i=0;i<3;i++)action()
  const times=[]
  let result
  for(let i=0;i<n;i++){
    const begin=performance.now()
    for(let j=0;j<repeat;j++)result=action()
    times.push((performance.now()-begin)/repeat)
  }
  times.sort((a,b)=>a-b)
  const at=percent=>Number(times[Math.floor(n*percent)].toFixed(4))
  return {medianMS:at(.5),p90MS:at(.9),result}
}
const scan=measure(()=>schedule(plain),21,20),pool=measure(()=>schedule(scene),21,20)
assert.equal(scan.result,300);assert.equal(pool.result,scan.result)
console.log(JSON.stringify({node:process.version,children:scene.children.length,frames:60,captures:15,scan,pool}))

const geometry=new PlaneGeometry(8,8,112,84),width=160,height=90
const material={red:.7,green:.55,blue:.4,metal:.45,scatter:.45,roughness:.08,
  strength:.93,glowR:0,glowG:0,glowB:0,unlit:false}
function patch(z,receiver){
  return {positions:geometry.attributes.position.array.slice(),indices:geometry.index.array.slice(),
    normals:geometry.attributes.normal.array.slice(),matrix:new Matrix4().makeTranslation(0,0,z).toArray(),
    normalMatrix:[1,0,0,0,1,0,0,0,1],receiver,material:{...material}}
}
const emitters=photoLights(scene,new Vector3(),camera)
let result
const host={postMessage(data){if(!data.done)result=data}}
Function('self','('+photoTraceWorker.toString()+')()')(host)
function trace(emitters,layers){
  result=null
  const pieces=[patch(-2,true),patch(-1,false)]
  for(let i=1;i<=layers;i++)pieces.push(patch(-2-.43*i,false),patch(-1+.43*i,false))
  host.onmessage({data:{pieces,count:geometry.index.count*pieces.length/3,
    clip:camera.projectionMatrix.toArray(),eye:[0,0,0],light:[0,1,0,0,0,0,.16],
    emitters,width,height,budget:3300,passes:1}})
  const {triangles,rays,lampRays,spacing,receivers}=result
  assert.equal(spacing,1);assert.equal(receivers,width*height)
  assert.equal(lampRays,emitters.length?receivers:0)
  return {triangles,rays,lampRays,spacing,receivers}
}
for(const [lights,layers] of [[[],0],[emitters.slice(0,1),0],[emitters,0],[emitters,3]]){
  const samples=measure(()=>trace(lights,layers),13)
  console.log(JSON.stringify({width,height,lights:lights.length,...samples}))
}
geometry.dispose();for(const lamp of lamps)lamp.dispose()
