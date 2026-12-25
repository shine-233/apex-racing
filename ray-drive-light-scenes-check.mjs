import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,BufferAttribute,BufferGeometry,DirectionalLight,Group,InstancedMesh,Matrix4,
  Mesh,MeshStandardMaterial,Scene,Vector3} from 'three'
import {architectureChanged,captureArchitecture,captureArchitectureSlices,captureDriveShadows} from './ray-architecture.js'
import {architectureIndex,buildingRays} from './ray-buildings.js'
import {appendDriveTerrain} from './ray-drive-light-terrain.js'
import {driveHierarchy} from './ray-drive-bvh.js'
import {driveLight} from './ray-drive-light.js'
import {driveLightWorker} from './ray-drive-light-worker.js'
import {bindDrivePavement} from './ray-drive-irradiance.js'

function addBatch(t,scene,x,z,count=2){
  const mesh=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial(),count)
  mesh.receiveShadow=true
  for(let i=0;i<count;i++)mesh.setMatrixAt(i,new Matrix4().makeScale(7,5,4).setPosition(x,2.5,z-i*5))
  mesh.computeBoundingSphere()
  t.after(()=>{mesh.dispose();mesh.material.dispose();mesh.geometry.dispose()})
  scene.add(mesh)
  return mesh
}

test('The local index skips distant batches and ignores distant LOD, but tracks edits at both ends of a move',t=>{
  const scene=new Scene(),near=addBatch(t,scene,12,0),far=addBatch(t,scene,1040,0)
  const rays=buildingRays(),here=new Vector3()
  rays.update(scene,here,true,0,1)
  const cache=architectureIndex(scene)
  assert.ok(cache.pending.has(far)&&cache.batches.has(near))
  assert.equal(rays.vectors[0].x,12)
  const state=captureDriveShadows(scene,here,[]).state
  const distant=captureArchitecture(scene,new Vector3(1030,0,0),[]).state
  assert.equal(state.triangles,24)
  far.count=1
  assert.equal(architectureChanged(state,scene,true),false)
  assert.equal(architectureChanged(distant,scene,true),true)
  far.setMatrixAt(0,new Matrix4().makeScale(6,4,3).setPosition(-7,2,0))
  far.instanceMatrix.needsUpdate=true
  assert.equal(architectureChanged(state,scene,true),true)
  rays.update(scene,here,false,0,500)
  assert.ok([0,2,4,6].some(i=>rays.vectors[i].x===-7&&rays.vectors[i].w===2))
  const moved=captureDriveShadows(scene,here,[]).state
  far.removeFromParent()
  assert.equal(architectureChanged(moved,scene,true),true)
  near.visible=false
  rays.update(scene,here,false,0,800)
  assert.equal(rays.vectors[0].w,0)
  const roof=addBatch(t,scene,0,0,1)
  roof.setMatrixAt(0,new Matrix4().makeScale(16,.18,8).setPosition(0,7,0))
  rays.update(scene,here,false,0,1100)
  assert.equal(rays.vectors[0].w,0)
  assert.equal(captureDriveShadows(scene,here,[]).state.triangles,12)
  assert.equal(captureArchitecture(scene,here,[]).state.triangles,0)
})

test('A photo can yield during a structural capture without aliasing the renderer or duplicating a tagged facade',t=>{
  const scene=new Scene(),center=new Vector3(),mesh=addBatch(t,scene,12,0,144)
  mesh.userData.photoArchitecture=true
  mesh.userData.photoInstances=Array.from({length:144},(_,i)=>i)
  const transfers=[],work=captureArchitectureSlices(scene,center,transfers)
  let step=work.next(),steps=0
  while(!step.done){
    captureDriveShadows(scene,center,[])
    steps++;step=work.next()
  }
  const {parts,state}=step.value
  assert.ok(steps>=2)
  assert.deepEqual(parts,captureArchitecture(scene,center,[]).parts)
  const copy=structuredClone(parts,{transfer:transfers})
  assert.ok(mesh.geometry.attributes.position.array.byteLength>0)
  assert.equal(new Set(copy.map(p=>p.transform[14])).size,copy.length)
  assert.equal(architectureChanged(state,scene,true),false)
  assert.equal(driveHierarchy(copy).count,state.triangles)
})

test('Adjacent terrain slabs share border indices, while equal indices from different attribute owners stay distinct',t=>{
  const p=new BufferAttribute(new Float32Array([2,0,3,3,0,3,2,0,4,3,0,4]),3)
  const color=new BufferAttribute(new Uint8Array([255,0,0,0,255,0,0,0,255,255,255,255]),3,true)
  const tiles=[[0,1,2],[1,3,2],[0,1,2]].map((indices,i)=>{
    const tile=new BufferGeometry().setAttribute('position',i===2?p.clone():p).setAttribute('color',color)
    tile.setIndex(indices);tile.computeBoundingBox();t.after(()=>tile.dispose())
    return tile
  })
  const parts=[],transfers=[]
  assert.equal(appendDriveTerrain(tiles,new Vector3(2,0,3),parts,transfers),3)
  const [packed]=structuredClone(parts,{transfer:transfers})
  assert.equal(packed.vertices.length,7*3)
  assert.deepEqual(Array.from(packed.indices),[0,1,2,1,3,2,4,5,6])
  assert.deepEqual(Array.from(packed.vertexColors.slice(0,6)),[1,0,0,0,1,0])
  assert.equal(p.array.byteLength,48)
})

function drive(t){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  const scene=new Scene(),rig={root:new Group()},paint=new MeshStandardMaterial(),geometry=new BoxGeometry(1,1,3)
  scene.userData.sun=new DirectionalLight(0xffffff,2.7)
  scene.add(rig.root)
  const settings={quality:2},track={id:'IT',width:6,length:600},path={count:200,step:3,track,
    get:i=>({x:0,y:0,z:300-i*3,rx:1,rz:0,bank:0,width:6})}
  const sim={started:true,clock:1,settings,path,progress:300,car:{width:1.9,height:1.3,length:4.2}}
  paint.nativePavement={length:600,step:3,rows:201}
  bindDrivePavement(scene,paint,settings)
  let created=0,stopped=0
  const requests=[],responses=[]
  globalThis.Worker=class{
    constructor(){
      created++
      this.host={postMessage:data=>{responses.push(data);this.onmessage({data})}}
      driveLightWorker(driveHierarchy,this.host)
    }
    postMessage(data,transfer){
      const packet=structuredClone(data,{transfer})
      requests.push(packet);this.host.onmessage({data:packet})
    }
    terminate(){stopped++}
  }
  const rivals=[],field=driveLight(rig,rivals)
  t.after(()=>{
    field.release();paint.dispose();geometry.dispose();scene.userData.sun.dispose()
    if(descriptor)Object.defineProperty(globalThis,'Worker',descriptor)
    else delete globalThis.Worker
  })
  function rival(x){
    const body=new Group(),root=new Group(),panel=new Mesh(geometry,paint)
    root.add(body);body.add(panel);scene.add(root)
    panel.position.y=.5;root.position.x=x
    rivals.push({root,body,finish:[paint]})
    return root
  }
  async function step(progress=sim.progress,reset=false){
    sim.clock+=.16;sim.progress=progress;rig.root.position.z=300-progress
    const before=requests.length
    field.update(scene,sim,reset,0,false)
    await Promise.resolve()
    assert.equal(before+1,requests.length)
    assert.equal(created,1);assert.equal(stopped,0)
    return requests.at(-1)
  }
  return {scene,field,rival,step,responses,sim,rig}
}
test('Driving retargets scenery ahead inside the original radius and rebuilds on a local edit while the cubemap is parked',async t=>{
  const {scene,rig,step}=drive(t),wall=addBatch(t,scene,10,-20,20)
  rig.root.visible=false
  let uploads=0
  for(let i=0;i<=30;i++){
    const {structureBasis,structures}=await step(300+i*4)
    if(structures)uploads++
    assert.ok(structureBasis&&Math.abs(structureBasis[14])<=24)
  }
  assert.ok(uploads<5)
  wall.visible=false
  let packet=await step(420)
  if(!packet.structures)packet=await step(420)
  assert.deepEqual(packet.structures,[])
  assert.ok(packet.reset&&packet.pavement.reset)
})

test('Parked geometry survives a photo, a displaced rival casts no ghost shadow, and a returning mesh is revalidated',async t=>{
  const {field,step,rival,responses}=drive(t)
  rival(2.5);const b=rival(-3),c=rival(5)
  const initial=await step()
  assert.equal(initial.cars.length,2)
  assert.ok(initial.cars.every(car=>car.parts))
  field.park();field.park()
  assert.equal(field.status().active,false)
  const resumed=await step(300,true)
  assert.ok(resumed.reset&&resumed.cars.every(car=>!car.parts)&&!resumed.structures)
  c.position.x=2.8;b.position.x=-8
  const changed=await step()
  assert.deepEqual(changed.inactive,[2])
  assert.equal(changed.cars.length,2)
  const clean=responses.at(-1)
  b.visible=false
  const absent=await step(300,true)
  assert.ok(!absent.inactive)
  assert.deepEqual(responses.at(-1).output,clean.output)
  b.visible=true;b.position.x=-3;c.position.x=5
  assert.ok((await step()).cars.find(car=>car.id===2).parts)
  b.position.x=-8;c.position.x=2.8
  await step();b.position.x=-3;c.position.x=5
  assert.ok((await step()).cars.every(car=>!car.parts))
  b.position.x=-8;c.position.x=2.8
  await step();b.position.x=-3;c.position.x=5
  b.children[0].children[0].position.y+=.05
  assert.ok((await step()).cars.find(car=>car.id===2).parts)
})
