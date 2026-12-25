import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,DirectionalLight,Group,Matrix4,Mesh,MeshPhysicalMaterial,Ray,Scene,Vector3} from 'three'
import {runInNewContext} from 'node:vm'
import {driveLight} from '../ray-drive-light.js'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {driveLightWorker} from '../ray-drive-light-worker.js'

const box=new BoxGeometry(1.9,1.4,4.6,10,7,20)
const part={vertices:box.attributes.position.array,indices:box.index.array,transform:new Matrix4().makeTranslation(0,.72,0).toArray()}

test('Moving shell BVH matches direct triangles for both sides and parallel rays',()=>{
  const bvh=driveHierarchy([part]),ray=new Ray(),result={},point=new Vector3()
  assert.equal(bvh.count,part.indices.length/3)
  const vertices=Array.from({length:box.attributes.position.count},(_,i)=>new Vector3().fromBufferAttribute(box.attributes.position,i).applyMatrix4(new Matrix4().fromArray(part.transform)))
  for(let i=0;i<384;i++){
    const phi=i*2.3999632,y=(i%31)/15-1
    ray.direction.set(Math.cos(phi),y,Math.sin(phi)).normalize()
    ray.origin.set(Math.sin(phi*2),.69,Math.cos(phi*5)*2.35).addScaledVector(ray.direction,i%4?-4:0)
    if(i%13===0)ray.direction.set(0,-1,0)
    const limit=i%5?12:1
    let distance=limit
    for(let face=0;face<part.indices.length;face+=3){
      const a=vertices[part.indices[face]],b=vertices[part.indices[face+1]],c=vertices[part.indices[face+2]]
      if(!ray.intersectTriangle(a,b,c,false,point))continue
      const d=ray.origin.distanceTo(point)
      if(d>=.002)distance=Math.min(distance,d)
    }
    const args=[...ray.origin.toArray(),...ray.direction.toArray(),limit]
    assert.equal(bvh.trace(...args,result),distance<limit)
    assert.equal(bvh.trace(...args,null),distance<limit)
    if(distance<limit){
      assert.ok(Math.abs(distance-result.t)<1e-5)
      assert.ok(ray.direction.dot(result)<=0)
    }
  }
  assert.equal(driveHierarchy([]).trace(0,0,0,1,0,0,10,null),false)
})

test('Nearby vehicle occludes sunlight, returns diffuse colour and leaves no history after a cut',()=>{
  let value
  const host={postMessage(data){value=data}}
  driveLightWorker(driveHierarchy,host)
  const road=[{vertices:[-20,0,-20,20,0,-20,20,0,20,-20,0,-20,20,0,20,-20,0,20],tint:[.12,.12,.12]}]
  const frame={cars:[],road,light:[.8,.6,0,1,1,1,.4],span:[.95,1.4,2.3],samples:128,reset:true}
  host.onmessage({data:frame})
  const baseline=value.output.slice()
  assert.equal(value.contacts,0)
  assert.equal(value.triangles,2)
  const car={parts:[part],id:1,colors:[[1,.01,.01]],m:new Matrix4().makeTranslation(2.1,0,0).toArray()}
  frame.cars=[car]
  host.onmessage({data:frame})
  assert.ok(value.contacts>0&&value.shadows>0)
  assert.equal(value.triangles,part.indices.length/3+2)
  assert.ok(value.output[24]>value.output[25])
  assert.ok(value.output[27]>value.output[31])
  delete car.parts
  frame.reset=false;car.m[12]=-2.1
  host.onmessage({data:frame})
  assert.equal(value.frame,2)
  assert.ok(value.output[31]>value.output[27])
  assert.ok(value.output.every(Number.isFinite))
  frame.cars=[];frame.reset=true
  host.onmessage({data:frame})
  assert.deepEqual(value.output,baseline)
})
test('The serialized worker receives live poses, rebuilds on damage and releases on quality cuts',async context=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  const scene=new Scene(),rig={root:new Group()},body=new Group(),root=new Group(),paint=new MeshPhysicalMaterial({color:0xff3333})
  const mesh=new Mesh(box,paint)
  body.add(mesh);root.add(body);scene.add(root,rig.root);mesh.position.y=.72;root.position.x=2.1
  scene.userData.sun=new DirectionalLight(0xffffff,2.5);scene.userData.sun.position.set(.8,.6,0)
  const sim={clock:1,started:true,progress:0,settings:{},car:{width:1.9,length:4.6,height:1.4},
    path:{count:100,step:1,track:{id:'IT',width:5,length:100},get:i=>({x:0,y:0,z:i>=50?100-i:-i,rx:1,rz:0,bank:0,width:5})}}
  const field=driveLight(rig,[{root,body,finish:[paint]}]),events=[]
  let stopped=0,completed
  globalThis.Worker=class{
    constructor(url){
      this.host={postMessage:data=>{this.onmessage({data});completed()}}
      this.ready=fetch(url).then(response=>response.text()).then(source=>runInNewContext(source,{self:this.host}))
    }
    postMessage(data,transfer){
      events.push(!!data.cars[0]?.parts)
      const copy=structuredClone(data,{transfer})
      this.ready.then(()=>this.host.onmessage({data:copy}))
    }
    terminate(){stopped++}
  }
  context.after(()=>{
    field.release();box.dispose();paint.dispose()
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
  })
  async function advance(reset=false){
    const next=new Promise(resolve=>{completed=resolve})
    field.update(scene,sim,reset,0,false)
    await next
    sim.clock+=.01
    field.update(scene,sim,false,0,false)
    sim.clock+=.07
  }
  await advance(true)
  assert.ok(field.status().active&&field.status().contacts>0)
  assert.ok(box.attributes.position.array.byteLength>0)
  root.position.x=-2.1
  await advance()
  assert.equal(field.status().frame,1)
  mesh.geometry.attributes.position.needsUpdate=true
  await advance()
  assert.deepEqual(events,[true,false,true])
  assert.equal(field.status().frame,1)
  field.update(scene,sim,false,4,false)
  assert.equal(field.status().active,false)
  assert.equal(stopped,1)
})
