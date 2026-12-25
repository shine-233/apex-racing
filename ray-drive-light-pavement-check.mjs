import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {DirectionalLight,Group,Matrix4,MeshStandardMaterial,Scene,Vector3} from 'three'
import {driveHierarchy} from './ray-drive-bvh.js'
import {driveSunVisibility} from './ray-drive-confidence.js'
import {bindDrivePavement} from './ray-drive-irradiance.js'
import {advanceDriveLight,driveLight,releaseDriveLight} from './ray-drive-light.js'
import {pavementIntegrator} from './ray-drive-light-pavement.js'
import {driveLightWorker} from './ray-drive-light-worker.js'

function roadStrip(){
  const points=[]
  for(let z=36;z>-36;z-=2)points.push(-6,0,z,6,0,z,-6,0,z-2,6,0,z,6,0,z-2,-6,0,z-2)
  return {vertices:new Float32Array(points),tint:[.16,.16,.16]}
}
const roof={vertices:[-90,3,-90,90,3,-90,-90,3,90,90,3,-90,90,3,90,-90,3,90],tint:[1,.024,.024]}
const window={columns:11,rows:17,phase:0,period:1000,pitch:2,step:2,start:36,samples:4,reset:false}
const light=[0,1,0,.8,.8,.8,.5,.00465]
const frame={span:[.95,1.35,2.2],samples:24,indirect:true,light,cars:[],pavement:window}
function tracer(){
  let result
  const self={postMessage(value,transfer){result=structuredClone(value,{transfer})}}
  runInNewContext('('+driveLightWorker.toString()+')('+driveHierarchy.toString()+',self,'+pavementIntegrator.toString()+')',{self})
  return data=>{self.onmessage({data:{...frame,...data}});return result}
}

test('Both strip diagonals return physical track coordinates and terrain respects indexed vertex colours',()=>{
  const strip=driveHierarchy([roadStrip()],{road:true,pavementUV:true})
  const hit={}
  for(const [u,v] of [[.2,.35],[.6,.9],[.5,.5]]){
    assert.ok(strip.trace(-6+12*u,1,-2*v,0,-1,0,2,hit))
    assert.ok(Math.abs(hit.stripU-u)<1e-5&&Math.abs(hit.stripV-v-18)<1e-5)
  }
  const tree=driveHierarchy([{vertices:[0,0,0,1,0,0,0,0,1],indices:[2,2,2,0,1,2],vertexColors:[1,0,0,0,1,0,0,0,1]}])
  assert.ok(tree.trace(.25,1,.5,0,-1,0,2,hit))
  assert.ok(hit.painted)
  assert.deepEqual([hit.red,hit.green,hit.blue],[.25,.25,.5])
})

test('Dry, banked and sloping receivers retain the cosine distribution in all quality tiers',()=>{
  const d=new Vector3(),origin=new Vector3()
  for(const [samples,pitch,roll] of [[20,0,0],[32,.03,.11],[48,-.1,-.17]]){
    const pose=new Matrix4().makeRotationX(pitch).multiply(new Matrix4().makeRotationZ(roll))
    const upward=new Vector3(0,1,0).transformDirection(pose)
    const roadBasis=pose.clone().invert().toArray()
    const accum=Array.from({length:18},()=>new Vector3()),ground=new Vector3()
    let bodies=0,roads=0,groundPass=false
    const build=()=>({count:0,trace(x,y,z,dx,dy,dz){
      d.set(dx,dy,dz)
      assert.ok(Math.abs(d.lengthSq()-1)<1e-6)
      if(groundPass){
        // The road basis has returned the rays to the horizontal strip.
        assert.ok(Math.abs(y-.036)<1e-6&&dy>=0)
        ground.add(d.transformDirection(pose));roads++
      }else{
        const i=Math.floor(bodies++/samples)%18
        d.transformDirection(pose)
        assert.ok(d.getComponent(Math.floor(i%6/2))*(i%2?-1:1)>=0)
        accum[i].add(d)
      }
      return false
    }})
    const host={postMessage(){}}
    driveLightWorker(build,host,()=>{
      const integrate=pavementIntegrator()
      return (...args)=>{
        groundPass=true
        const result=integrate(...args)
        groundPass=false
        return result
      }
    })
    const data={...frame,road:[roadStrip()],roadBasis,samples,pavement:{...window,samples:samples===48?5:samples===32?3:2}}
    for(let i=0;i<32;i++)host.onmessage({data})
    assert.equal(bodies,32*18*samples)
    assert.ok(roads>0)
    // Integral of n dot omega under a cosine density is 2/3.
    assert.ok(ground.divideScalar(roads).distanceTo(upward.multiplyScalar(2/3))<.008)
    for(let i=0;i<18;i++){
      const expected=origin.set(0,0,0).setComponent(Math.floor(i%6/2),i%2?-2/3:2/3)
      assert.ok(accum[i].divideScalar(32*samples).distanceTo(expected)<.004)
    }
  }
})

test('A static roof occludes sky and relights immediately, even on a reused station across the lap seam',()=>{
  const run=tracer(),road=[roadStrip(),roof]
  let result=run({road,pavement:{...window,phase:999,reset:true},reset:true})
  const center=4*(8*11+5),pixels=result.pavement.output
  assert.ok(result.pavementLookups>0&&result.pavement.hits>0)
  assert.ok(pixels[center]>pixels[center+1]&&pixels[center+3]>180)
  const roadBasis=new Matrix4().makeTranslation(0,0,-2).toArray()
  for(let i=0;i<10;i++)result=run({roadBasis,pavement:{...window,start:38}})
  assert.ok(result.roadReuse&&result.pavement.reused===11*17)
  assert.ok(result.pavement.casts<.5*11*17*window.samples)
  const night=run({roadBasis,pavement:{...window,start:38},light:[0,1,0,0,0,0,0]})
  assert.ok(night.pavement.output[center+3]>180)
  assert.ok(night.pavement.output.every((v,i)=>i%4===3||v===0))
  const clear=run({road:[roadStrip()],pavement:{...window,reset:true},reset:true})
  assert.equal(clear.pavement.hits,0)
  assert.ok(clear.pavement.output.every(v=>v===0))
})

test('Actual steering-column displacement selects a solar visibility sample, not wall time',()=>{
  const root=new Group(),pose={position:new Vector3(),rotation:root.quaternion.clone()}
  const strip={samples:[1,.25,0],step:[0,0,-2]}
  root.position.z=-1
  assert.equal(driveSunVisibility(strip,pose,root,1),.625)
  root.position.z=-4
  assert.equal(driveSunVisibility(strip,pose,root,1),0)
  root.position.x=2
  assert.equal(driveSunVisibility(strip,pose,root,1),1)
  const run=tracer(),cabin={station:[.35,.93,-.16],step:[0,0,-1.5],samples:8}
  const dark=run({cabin,road:[roadStrip(),roof]})
  assert.ok(dark.sunStrip.samples.every(v=>v===0))
  const sun=run({cabin,road:[roadStrip()]})
  assert.ok(sun.sunStrip.samples.every(v=>v===1))
})

test('Body, cockpit and road share a worker through camera changes and release the texture on disposal',async t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  let workers=0,jobs=0,stopped=0,finished
  globalThis.Worker=class{
    constructor(url){
      workers++
      this.self={postMessage:(v,transfer)=>{this.onmessage({data:structuredClone(v,{transfer})});finished()}}
      this.ready=fetch(url).then(r=>r.text()).then(s=>runInNewContext(s,{self:this.self}))
    }
    postMessage(payload,transfer){
      jobs++
      const data=structuredClone(payload,{transfer})
      this.ready.then(()=>this.self.onmessage({data}))
    }
    terminate(){stopped++}
  }
  const scene=new Scene(),material=new MeshStandardMaterial(),rig={root:new Group()},opponents=[]
  const settings={quality:2},track={id:'IT',width:6,length:600},path={count:200,step:3,track,
    get:i=>({x:0,y:0,z:300-i*3,rx:1,rz:0,bank:0,width:6})}
  const sim={started:true,clock:1,settings,path,progress:300,car:{width:1.9,height:1.3,length:4.2}}
  scene.add(rig.root);scene.userData.sun=new DirectionalLight(0xffffff,2.7)
  scene.driveCockpitStation=new Vector3(0,1,0)
  material.nativePavement={length:600,step:3,rows:201}
  bindDrivePavement(scene,material,settings)
  const driver=driveLight(rig,opponents)
  t.after(()=>{
    releaseDriveLight(rig);scene.userData.sun.dispose();material.dispose()
    if(descriptor)Object.defineProperty(globalThis,'Worker',descriptor)
    else delete globalThis.Worker
  })
  for(let i=0;i<3;i++){
    rig.root.visible=i!==1
    const pending=new Promise(resolve=>{finished=resolve})
    // A newly resumed paint cube requests its own refresh even though the
    // cockpit was tracking the same live race throughout the camera cut.
    if(rig.root.visible)driver.update(scene,sim,i===2,0,false)
    if(i===2)assert.ok(scene.drivePavement.frame.w>0&&driver.status().active)
    advanceDriveLight(scene,sim,rig,opponents)
    await pending
    sim.clock+=.005
    advanceDriveLight(scene,sim,rig,opponents)
    assert.ok(driver.status().active&&scene.drivePavement.frame.w>0)
    assert.equal(driver.status().roadReuse,i>0)
    sim.clock+=.07
  }
  assert.equal(workers,1);assert.equal(jobs,3)
  releaseDriveLight(rig)
  assert.equal(stopped,1);assert.equal(scene.drivePavement.frame.w,0)
  material.dispose();assert.equal(scene.drivePavement,undefined)
})
