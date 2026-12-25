import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,DirectionalLight,Group,Matrix4,Mesh,MeshStandardMaterial,Scene} from 'three'
import {driveLight} from '../ray-drive-light.js'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {driveLightWorker} from '../ray-drive-light-worker.js'
import {lowWheel} from '../rims.js'

test('Packed rival wheels and fixed calipers follow their own poses and leave no shadow when removed',async context=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  const scene=new Scene(),rig={root:new Group()},body=new Group(),root=new Group()
  const paint=new MeshStandardMaterial({color:0xff3311}),rubber=new MeshStandardMaterial({color:0x171719})
  const shell=new Mesh(new BoxGeometry(.75,.65,3.2),paint),pivot=new Group(),axle=new Group()
  root.add(body,pivot);pivot.add(axle);body.add(shell);scene.add(root,rig.root)
  root.position.x=2.08;shell.position.y=.65;pivot.position.set(-.84,.36,-1.58)
  lowWheel(pivot,axle,-1,.32,.36,true,4,{rubber})
  const tyre=axle.children[0].geometry.attributes.position
  assert.ok(tyre.array instanceof Int16Array&&tyre.normalized)
  const casting=pivot.children.find(mesh=>mesh.material?.name==='wheel-caliper')
  assert.ok(casting&&casting.geometry.attributes.position.normalized)
  const duplicate=axle.children[0].clone()
  duplicate.position.x=40;duplicate.updateMatrix();axle.add(duplicate)
  scene.userData.sun=new DirectionalLight(0xffffff,2.8)
  scene.userData.sun.position.set(.8,.6,0)
  const sim={clock:1,started:true,progress:0,settings:{},car:{width:1.9,length:4.6,height:1.4},
    path:{count:100,step:1,track:{id:'IT',width:5,length:100},get:i=>({x:0,y:0,z:i>=50?100-i:-i,rx:1,rz:0,bank:0,width:5})}}
  const field=driveLight(rig,[{root,body,finish:[paint],wheels:[{pivot,axle,index:0}]}])
  let request,response
  globalThis.Worker=class{
    constructor(){
      this.host={postMessage:data=>{response=data;this.onmessage({data})}}
      driveLightWorker(driveHierarchy,this.host)
    }
    postMessage(data,transfer){
      request=structuredClone(data,{transfer})
      this.host.onmessage({data:request})
    }
    terminate(){}
  }
  context.after(()=>{
    field.release();rubber.dispose()
    const resources=new Set()
    for(const group of [body,pivot,axle])group.traverse(node=>{if(node.isMesh){resources.add(node.geometry);resources.add(node.material)}})
    for(const resource of resources)resource.dispose()
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
  })
  async function advance(){
    request=response=null
    field.update(scene,sim,false,0,false)
    await Promise.resolve()
    assert.ok(request&&response)
    sim.clock+=.01
    field.update(scene,sim,false,0,false)
    sim.clock+=.07
    return field.status()
  }
  const first=await advance()
  assert.ok(first.contacts>first.wheelContacts&&first.wheelContacts>0)
  assert.equal(request.cars.length,3)
  const [chassis,wheel,caliper]=request.cars
  assert.equal(chassis.id,wheel.id)
  assert.notEqual(chassis.key,wheel.key)
  assert.equal(wheel.parts.length,4)
  const positions=wheel.parts[0].vertices
  assert.ok(positions instanceof Float32Array&&tyre.array.byteLength>0)
  assert.equal(wheel.parts[3].vertices,positions)
  assert.equal(wheel.parts[3].vertexNormals,wheel.parts[0].vertexNormals)
  assert.equal(wheel.parts[3].indices,wheel.parts[0].indices)
  assert.notDeepEqual(wheel.parts[3].transform,wheel.parts[0].transform)
  for(let i=0;i<tyre.count;i++)assert.ok(Math.abs(positions[i*3]-tyre.getX(i))<1e-6)
  assert.equal(caliper.key,'1:caliper:0')
  assert.equal(caliper.parts.length,1)
  assert.equal(caliper.parts[0].indices.length,casting.geometry.index.count)
  assert.deepEqual(caliper.parts[0].transform,casting.matrix.toArray())
  assert.deepEqual(caliper.m,pivot.matrixWorld.toArray())
  axle.rotation.x=.71
  const moving=await advance()
  assert.equal(moving.frame,2)
  assert.equal(moving.triangles,first.triangles)
  assert.ok(request.cars.every(part=>!part.parts))
  assert.deepEqual(request.cars[0].m,chassis.m)
  assert.notDeepEqual(request.cars[1].m,wheel.m)
  assert.deepEqual(request.cars[1].m,axle.matrixWorld.toArray())
  assert.deepEqual(request.cars[2].m,caliper.m)
  pivot.rotation.y=.12;pivot.position.y+=.04
  await advance()
  assert.ok(request.cars.every(part=>!part.parts))
  assert.notDeepEqual(request.cars[2].m,caliper.m)
  assert.deepEqual(request.cars[2].m,pivot.matrixWorld.toArray())
  casting.visible=false
  const noCaliper=await advance()
  assert.equal(noCaliper.frame,1)
  assert.equal(noCaliper.triangles,first.triangles-casting.geometry.index.count/3)
  assert.equal(request.cars.length,2)
  casting.visible=true
  assert.equal((await advance()).triangles,first.triangles)
  assert.ok(request.cars[2].parts)
  pivot.visible=false
  const hidden=await advance(),baseline=response.output.slice()
  assert.equal(hidden.frame,1)
  assert.ok(hidden.contacts>0&&hidden.triangles<first.triangles)
  assert.equal(hidden.wheelContacts,0)
  assert.equal(request.cars.length,1)
  pivot.visible=true
  assert.ok((await advance()).wheelContacts>0)
  assert.ok(!request.cars[0].parts&&request.cars[1].parts)
  axle.removeFromParent()
  assert.deepEqual(await advance(),hidden)
  assert.deepEqual(response.output,baseline)
})

test('Part bounds skip all tree walks for a distant wheel and follow its next pose',()=>{
  let response,visits=0,builds=0
  const host={postMessage(data){response=data}}
  const bounds=new BoxGeometry(.25,.72,.72)
  const parts=[{vertices:bounds.attributes.position.array,indices:bounds.index.array}]
  driveLightWorker(data=>{
    const tree=driveHierarchy(data)
    if(data===parts){
      builds++
      const trace=tree.trace
      tree.trace=(...args)=>{visits++;return trace(...args)}
    }
    return tree
  },host)
  const wheel={id:1,key:'1:wheel:0',wheel:true,parts,colors:[[.12,.12,.12]],m:new Matrix4().makeTranslation(40,.4,0).toArray()}
  const data={cars:[wheel],road:[],light:[.8,.6,0,1,1,1,.4],span:[.95,1.4,2.3],samples:128,reset:true}
  host.onmessage({data})
  assert.equal(visits,0)
  assert.equal(response.wheelContacts,0)
  delete wheel.parts
  wheel.m=new Matrix4().makeRotationY(.47).setPosition(1.25,.43,0).toArray()
  host.onmessage({data})
  assert.equal(builds,1)
  assert.ok(response.wheelContacts>0)
  assert.ok(visits>0&&visits<response.rays)
  bounds.dispose()
})
