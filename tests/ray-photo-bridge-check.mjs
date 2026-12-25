import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {setTimeout as wait} from 'node:timers/promises'
import {Group,Matrix4,Mesh,MeshStandardMaterial,PerspectiveCamera,PlaneGeometry,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {capturePhotoCrossing,driveRoadPatch} from '../ray-drive-road.js'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {photoProbeNormal,photoTrace,photoTraceFrame} from '../ray-photo.js'
import {photoTraceWorker} from '../ray-photo-worker.js'

// Looking straight down onto an off-centre patch of paint makes its mirror
// ray vertical. Only parallax from the actual deck can tilt the probe lookup.
const size=33
async function cameraJob(t,path,progress,center){
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  let job
  globalThis.Worker=class{
    postMessage(data,transfer){job=structuredClone(data,{transfer})}
    terminate(){}
  }
  const scene=new Scene(),root=new Group(),body=new Group(),paint=new MeshStandardMaterial({roughness:.05})
  const panel=new PlaneGeometry(2,2).rotateX(-Math.PI/2).translate(1,1,0)
  t.after(()=>{
    photoTrace(false);panel.dispose();paint.dispose()
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else delete globalThis.Worker
  })
  scene.add(root);root.add(body);body.add(new Mesh(panel,paint))
  root.position.copy(center)
  const rig={root,body,finish:[paint]}
  const camera=new PerspectiveCamera(24,1,.01,20)
  camera.position.set(1,3,0).add(center)
  camera.up.set(0,0,-1)
  camera.lookAt(new Vector3(1,1,0).add(center))
  const renderer={domElement:new EventTarget(),getDrawingBufferSize:out=>out.set(size,size)}
  photoProbeNormal(rig,new Vector3(0,1,0),{},{path,progress})
  photoTrace(true)
  photoTraceFrame(renderer,scene,camera,rig,()=>{})
  for(let i=0;i<150&&!job;i++)await wait(10)
  assert.ok(job?.structures?.length,'The camera must send the bridge to the worker')
  return job
}

function photograph(job,structures){
  let frame
  const self={postMessage(message){if(message.output)frame=message}}
  runInNewContext('('+photoTraceWorker.toString()+')('+driveHierarchy.toString()+')',{self,performance:{now:()=>0}})
  self.onmessage({data:structuredClone({...job,structures,passes:1})})
  assert.equal(frame?.spacing,1)
  return frame
}

test('Serraglio paint looks up the same bridge ribs and sloping deck that block driving light',async t=>{
  const path=route(tracks.find(track=>track.id==='IT')),progress=3027
  const row=path.get(Math.round(progress/path.step)),center=new Vector3(row.x-1,row.y,row.z)
  const inverse=new Matrix4().makeTranslation(-center.x,-center.y,-center.z)
  const driving=driveHierarchy(driveRoadPatch({path,progress,settings:{quality:2}},inverse))
  const job=await cameraJob(t,path,progress,center),photo=driveHierarchy(job.structures)
  assert.equal(photo.count,120)
  assert.equal(capturePhotoCrossing(path,progress+path.track.length,center,[]).triangles,photo.count)
  assert.equal(capturePhotoCrossing(path,2700,center,[]).triangles,0)
  // Probe across the span, including the open sky past its two ends.
  let centralHeight
  const yaw=row.yaw-.19
  for(const offset of [-8,-3.32,-.83,0,.83,3.32,8]){
    const x=1+offset*Math.sin(yaw),z=-offset*Math.cos(yaw),driveHit={},photoHit={}
    const blocked=driving.trace(x,1,z,0,1,0,9,driveHit)
    assert.equal(blocked,Math.abs(offset)<7.25)
    assert.equal(photo.trace(x,1,z,0,1,0,9,photoHit),blocked)
    if(!blocked)continue
    assert.ok(Math.abs(driveHit.t-photoHit.t)<.001)
    if(Math.abs(offset)===.83)assert.ok(Math.abs(1+photoHit.t-(6.715+offset*Math.tan(.046)))<.002)
    if(!offset)centralHeight=1+driveHit.t
  }
  assert.ok(Math.abs(centralHeight-6.135)<.001)

  const bare=photograph(job,[]),covered=photograph(job,job.structures)
  assert.equal(covered.receivers,bare.receivers)
  assert.equal(covered.structureHits,size*size)
  const mid=(size-1)/2,at=4*(2*size*mid+mid),direction=at+4*size
  assert.equal(bare.output[at+3],0)
  assert.ok(covered.output[at+3]>150)
  const slope=(covered.output[direction]-127.5)/(covered.output[direction+1]-127.5)
  assert.ok(Math.abs(slope-1/(centralHeight-1.05))<.01)
})
