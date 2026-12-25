import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,Group,Scene,Vector3,Vector4} from 'three'
import {nearDeckShadow} from './reflections.js'
import {driveLight} from './ray-drive-light.js'
import {driveHierarchy} from './ray-drive-bvh.js'
import {driveLightWorker} from './ray-drive-light-worker.js'

test('A deck cadence hint follows the sun, clear openings and the actual location of the crossing',()=>{
  const sun=new DirectionalLight(0xffffff,1),center=new Vector4(0,15,0,14),axis=new Vector4(0,-1,20,0)
  sun.position.set(0,1,1)
  const sample=(x,z)=>nearDeckShadow(sun,new Vector3(x,0,z),center,axis,new Vector3(0,0,1))
  assert.equal(sample(0,0),true)
  assert.equal(sample(0,-14),false)
  assert.equal(sample(0,-28),true)
  assert.equal(sample(20,-14),true)
  assert.equal(sample(30,0),false)
  axis.w=.86
  assert.equal(sample(0,-14),true)
  sun.visible=false
  assert.equal(sample(0,-14),false)
  sun.dispose()
})

test('At 90 m/s every 60 Hz phase still traces the narrow Monza footbridge shadow',async t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  const scene=new Scene(),rig={root:new Group()},sun=scene.userData.sun=new DirectionalLight(0xffffff,Math.PI)
  sun.position.set(0,1,0)
  const station=1611,origin=new Vector4(0,7,-station,1.54),axis=new Vector4(0,-1,11,0),shape=new Vector3(0,0,.4)
  const sim={clock:0,started:true,progress:0,speed:90,settings:{quality:2},car:{width:2,height:1.4,length:4},
    path:{count:5802,step:1,track:{id:'IT',length:5802,width:5},
      get:i=>({x:0,y:0,z:-i,rx:1,rz:0,yaw:0,bank:0,width:5,grade:0,curve:0})}}
  t.after(()=>{
    sun.dispose()
    if(descriptor)Object.defineProperty(globalThis,'Worker',descriptor)
    else delete globalThis.Worker
  })
  const jobs=[]
  globalThis.Worker=class{
    constructor(){
      this.host={postMessage:data=>{
        jobs.push({z:sim.progress-station,blocked:data.shadows,green:data.output[29]})
        this.onmessage({data})
      }}
      driveLightWorker(driveHierarchy,this.host)
    }
    postMessage(data,transfer){
      assert.equal(data.span[1],1.4*.94)
      this.host.onmessage({data:structuredClone(data,{transfer})})
    }
    terminate(){}
  }
  async function cross(phase,refine,pressure=0){
    const field=driveLight(rig,[])
    jobs.length=0
    try{
      for(let i=0;i<=28;i++){
        sim.clock=(i+1)/60;sim.progress=station+(i-16+phase)*1.5
        rig.root.position.z=-sim.progress
        const hint=nearDeckShadow(sun,rig.root.position,origin,axis,shape)
        field.update(scene,sim,false,pressure,false,refine&&hint)
        await Promise.resolve()
        if(i===16&&refine&&pressure===0)assert.ok(field.uniforms.bounceExtent.value.y< -1.3)
        if(!hint||!refine||pressure>=1.5)assert.equal(field.uniforms.bounceExtent.value.y,0)
      }
      return {total:jobs.length,peak:Math.max(...jobs.map(item=>item.blocked)),
        center:jobs.filter(item=>Math.abs(item.z)<=1.54).length,
        green:Math.min(...jobs.map(item=>item.green)),initial:jobs[0].green,last:jobs.at(-1).green}
    }finally{field.release()}
  }
  const before=[],after=[]
  for(let phase=0;phase<4;phase++){
    before.push(await cross(phase,false));after.push(await cross(phase,true))
  }
  console.log({before,after})
  assert.equal(before.filter(item=>item.center===0).length,1)
  assert.ok(after.every(item=>item.center>=2&&item.peak>250&&item.green<item.initial*.65&&item.last>item.initial*.91))
  assert.ok(after[2].green<before[2].green)
  assert.deepEqual(await cross(2,true,1.5),await cross(2,false,1.5))
})
