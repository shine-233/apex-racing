import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DirectionalLight,Group,Mesh,MeshStandardMaterial,Scene,SpotLight} from 'three'
import {driveLight} from './ray-drive-light.js'

test('A delayed worker recovers with fresh geometry, ignores stale replies and caps repeated timeouts',async t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Worker'),schedule=globalThis.setTimeout
  const timers=[],workers=[]
  globalThis.setTimeout=(run,delay,...args)=>{
    if(delay!==2500)return schedule(run,delay,...args)
    timers.push(run)
  }
  globalThis.Worker=class{
    constructor(){workers.push(this)}
    postMessage(data,transfer){this.payload=structuredClone(data,{transfer})}
    terminate(){this.closed=true}
  }
  const scene=new Scene(),rig={root:new Group()},sun=scene.userData.sun=new DirectionalLight(0xffffff,Math.PI)
  const sim={clock:0,started:true,progress:0,settings:{wet:false},car:{width:2,height:1.4,length:4},
    path:{count:100,step:1,track:{id:'IT',width:5,length:100},get:i=>({x:0,y:0,z:i>50?100-i:-i,rx:1,rz:0,bank:0,width:5})}}
  const field=driveLight(rig,[])
  t.after(()=>{
    field.release();sun.dispose();globalThis.setTimeout=schedule
    if(descriptor)Object.defineProperty(globalThis,'Worker',descriptor)
    else delete globalThis.Worker
  })
  async function step(){sim.clock+=.08;field.update(scene,sim,false,0,false);await Promise.resolve()}
  await step()
  const oldReply=workers[0].onmessage
  timers.shift()()
  assert.ok(workers[0].closed&&!field.status().failed)
  await step()
  assert.ok(workers[1].payload.reset&&Array.isArray(workers[1].payload.structures))
  const reply=level=>({data:{output:new Float32Array(72).fill(level)}})
  oldReply(reply(7));workers[1].onmessage(reply(.25))
  const oldTimeout=timers.shift()
  await step();oldTimeout()
  assert.equal(field.status().timeouts,0)
  assert.equal(field.uniforms.bounceSamples.value[0].x,.25)
  for(let j=0;j<3;j++){timers.shift()();await step()}
  assert.equal(workers.length,4)
  assert.equal(field.status().failed,true)
})

test('Driving GI drops pending and delivered samples across lighting and road changes',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker'),jobs=[]
  let worker
  globalThis.Worker=class{
    constructor(){worker=this}
    postMessage(data,transfer){jobs.push(structuredClone(data,{transfer}))}
    terminate(){}
  }
  const scene=new Scene(),sun=scene.userData.sun=new DirectionalLight(0xffffff,Math.PI)
  const rig={root:new Group()},root=new Group(),body=new Group(),paint=new MeshStandardMaterial()
  const panel=new Mesh(new BoxGeometry(1,1,2),paint)
  body.add(panel);root.add(body);root.position.x=2;scene.add(root,rig.root)
  const sim={clock:1,started:true,progress:25,settings:{wet:false},car:{width:2,height:1.4,length:4},
    path:{count:100,step:1,track:{id:'IT',width:5,length:100},get:i=>({x:0,y:0,z:-i,rx:1,rz:0,bank:0,width:5})}}
  rig.root.position.z=root.position.z=-25
  const field=driveLight(rig,[{root,body,finish:[paint]}])
  t.after(()=>{
    field.release();panel.geometry.dispose();paint.dispose()
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
  })
  async function update(covered=false,dt=.005){
    sim.clock+=dt
    field.update(scene,sim,false,0,covered)
    await Promise.resolve()
  }
  function deliver(level){worker.onmessage({data:{output:new Float32Array(72).fill(level)}})}
  const sample=()=>field.uniforms.bounceSamples.value[0].x
  await update()
  assert.equal(jobs[0].light[3],1)
  assert.ok(jobs[0].cars[0].parts)
  deliver(1)
  await update();assert.equal(sample(),1);assert.equal(field.status().active,true)
  await update(false,.07);assert.equal(jobs[1].reset,false)
  await update(true)
  assert.equal(field.status().active,false);assert.equal(jobs.length,2)
  deliver(2)
  await update(true)
  assert.equal(field.status().active,false);assert.equal(sample(),0)
  assert.equal(jobs[2].light[3],0);assert.equal(jobs[2].reset,true)
  assert.equal(jobs[2].cars[0].parts,undefined)
  deliver(3)
  await update(true);assert.equal(sample(),3)
  await update();assert.equal(sample(),0);assert.equal(jobs[3].light[3],1)
  deliver(4)
  sun.visible=false
  await update();assert.equal(sample(),0);assert.equal(jobs[4].light[3],0)
  deliver(5);await update();assert.equal(sample(),5)
  sun.visible=true;sun.intensity=0
  await update();assert.equal(sample(),5);assert.equal(jobs.length,5)
  sun.intensity=Math.PI
  await update();assert.equal(sample(),0);assert.equal(jobs[5].reset,true)
  deliver(6);await update();assert.equal(sample(),6)
  sim.settings.wet=true
  await update();assert.equal(sample(),0)
  assert.ok(jobs[6].road[0].tint[0]<jobs[5].road[0].tint[0])
  deliver(7);sim.path={...sim.path}
  await update();assert.equal(sample(),0);assert.equal(jobs[7].reset,true)
})


test('player dipped emitter reach rejects a late packet at the capture boundary',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker'),jobs=[]
  let worker
  globalThis.Worker=class{
    constructor(){worker=this}
    postMessage(data,transfer){jobs.push(structuredClone(data,{transfer}))}
    terminate(){}
  }
  const scene=new Scene(),rig={root:new Group()},lamp=new SpotLight(0xffffff,2,65)
  scene.userData.sun=new DirectionalLight(0xffffff,Math.PI)
  lamp.name='race-dipped-left'
  lamp.position.set(0,0,-39)
  scene.add(rig.root,lamp,lamp.target)
  const field=driveLight(rig,[])
  const sim={clock:1,started:true,progress:0,settings:{},car:{width:2,height:1.4,length:4},
    path:{count:100,step:1,track:{id:'IT',width:5,length:100},get:i=>({x:0,y:0,z:-i,rx:1,rz:0,bank:0,width:5})}}
  t.after(()=>{
    field.release();lamp.dispose()
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
  })
  async function update(){sim.clock+=.006;field.update(scene,sim,false,0,false);await Promise.resolve()}
  await update()
  assert.equal(jobs[0].emitters.length,1)
  lamp.position.z=-42.01
  await update()
  worker.onmessage({data:{output:new Float32Array(72).fill(1)}})
  await update()
  assert.equal(field.status().active,false)
  assert.equal(jobs.length,2)
  assert.equal(jobs[1].emitters.length,0)
  assert.equal(jobs[1].reset,true)
  worker.onmessage({data:{output:new Float32Array(72).fill(.3)}})
  await update()
  assert.equal(field.status().active,true)
  lamp.position.z=-42
  await update()
  assert.equal(field.status().active,false)
  assert.equal(jobs[2].emitters.length,1)
})
