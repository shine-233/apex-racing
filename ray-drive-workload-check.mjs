import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DirectionalLight,Group,Matrix4,Mesh,MeshStandardMaterial,PointLight,Scene} from 'three'
import {driveEmitterRange,driveEmitters,driveLightSources} from './ray-drive-emitters.js'
import {driveLight} from './ray-drive-light.js'
import {scheduleWorkers} from './worker-budget.js'

test('A stable scene visits only lamp slots, including after unrelated scenery edits',t=>{
  const scene=new Scene(),inverse=new Matrix4(),sim={settings:{}}
  const props=Array.from({length:1024},()=>new Group())
  const lamps=Array.from({length:4},(_,i)=>{
    const lamp=new PointLight(0xffffff,4,20)
    lamp.name='race-fixed-practical-'+i
    return lamp
  })
  scene.add(...props,...lamps)
  t.after(()=>lamps.forEach(lamp=>lamp.dispose()))
  let reads=0
  scene.children=new Proxy(scene.children,{get(target,key){
    if(typeof key==='string'&&/^\d+$/.test(key))reads++
    return target[key]
  }})
  // Count child visits on the old per-frame scan and the same schedule
  // using the shared pool. Fifteen of sixty frames include a dispatch.
  let eligible=0
  for(let i=0;i<75;i++)for(const node of scene.children)if(driveEmitterRange(node))eligible++
  const before=reads
  assert.equal(before,75*1028)
  reads=0
  let after=0
  const capture=()=>driveEmitters(scene,sim,inverse,[],false)
  for(let i=0;i<60;i++){
    for(const lamp of driveLightSources(scene))if(driveEmitterRange(lamp))after++
    if(i%4===0)after+=capture().length
  }
  const initial=reads
  assert.equal(initial,1028);assert.equal(after,eligible)
  t.diagnostic('top-level reads '+before+' -> '+initial+', eligible lamps '+eligible+' -> '+after)
  scene.remove(props[0]);scene.add(props[0]);reads=0
  lamps[0].visible=false;lamps[1].intensity=0;lamps[2].name='unused'
  assert.equal(capture().length,1);assert.equal(reads,0)
  lamps[2].name='race-pit-flood-2';lamps[3].removeFromParent()
  assert.deepEqual(capture().map(l=>l.key),['race-pit-flood-2:player'])
  scene.add(lamps[3]);assert.equal(capture().length,2)
})

for(const cut of ['weather','lamps','expired'])test('A queued GI job is discarded before postMessage on '+cut,async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker'),messages=[]
  globalThis.Worker=class{
    postMessage(data,transfer){messages.push(structuredClone(data,{transfer}))}
    terminate(){}
  }
  const blocker=scheduleWorkers(capacity=>{
    for(let i=1;i<capacity;i++)assert.ok(blocker.addHelper())
  },1)
  const scene=new Scene(),rig={root:new Group()},root=new Group(),body=new Group()
  const paint=new MeshStandardMaterial(),shell=new Mesh(new BoxGeometry(1,1,2),paint)
  const lamp=new PointLight(0xffffff,0,12);lamp.name='race-fixed-practical-0'
  root.position.x=2;body.add(shell);root.add(body);scene.add(root,rig.root,lamp)
  scene.userData.sun=new DirectionalLight(0xffffff,Math.PI)
  const sim={clock:1,started:true,progress:50,settings:{},car:{width:2,length:4,height:1},
    path:{count:100,step:1,track:{id:'IT',width:5,length:100},get:i=>({x:0,y:0,z:50-i,rx:1,rz:0,bank:0,width:5})}}
  const field=driveLight(rig,[{root,body,finish:[paint]}])
  t.after(()=>{
    blocker.release();field.release();shell.geometry.dispose();paint.dispose();lamp.dispose()
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
  })
  await Promise.resolve()
  field.update(scene,sim,false,0,false)
  await Promise.resolve()
  assert.equal(messages.length,0)
  sim.clock+=cut==='expired'?.4:.01
  if(cut==='lamps')lamp.intensity=4
  if(cut==='weather')sim.settings.wet=true
  field.update(scene,sim,false,0,false)
  blocker.release()
  await Promise.resolve()
  if(cut==='expired'){
    assert.equal(messages.length,0,'already expired poses cannot occupy a worker')
    sim.clock+=.01;field.update(scene,sim,false,0,false)
    await Promise.resolve()
  }
  assert.equal(messages.length,1)
  assert.equal(messages[0].reset,true)
  assert.ok(messages[0].cars[0].parts?.length,'the worker still needs the cancelled geometry')
  assert.equal(messages[0].emitters.length,cut==='lamps'?1:0)
  assert.equal(messages[0].road[0].tint[0],cut==='weather'?.054:.104)
})
