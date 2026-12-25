import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Matrix4,Vector3,BoxGeometry,Mesh,MeshStandardMaterial,Scene,PerspectiveCamera} from 'three'
import {route,tracks} from './catalog.js'
import {driveHierarchy} from './ray-drive-bvh.js'
import {driveLightWorker} from './ray-drive-light-worker.js'
import {photoTraceWorker} from './ray-photo-worker.js'
import {captureArchitecture,architectureChanged} from './ray-architecture.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
  measureText:()=>({width:21}),getImageData:(x,y,w,h)=>blank(w,h)},{get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('./world.js')

function snapshot(scene,center){
  const transfer=[],start=performance.now()
  const {parts,state}=captureArchitecture(scene,center,transfer)
  const copied=structuredClone(parts,{transfer}),finish=performance.now()
  const tree=driveHierarchy(copied),built=performance.now()
  assert.equal(architectureChanged(state,scene,true),false)
  console.log({meshes:parts.length,triangles:tree.count,copyMS:+(finish-start).toFixed(2),treeMS:+(built-finish).toFixed(2)})
  return {tree,state,parts:copied}
}
test('Silverstone Wing intersects the real glazing at its bay, not an envelope',()=>{
  const path=route(tracks.find(t=>t.id==='GB')),scene=racetrack(path,{quality:2,race:false})
  const point=path.get(0),center=new Vector3(point.x,point.y,point.z),frame=new Matrix4().makeRotationY(-point.yaw)
  scene.updateMatrixWorld()
  const {tree,state}=snapshot(scene,center)
  const hit={},origin=new Vector3(0,13.42,-25).applyMatrix4(frame),axis=new Vector3(1,0,0).transformDirection(frame)
  assert.ok(tree.trace(...origin.toArray(),...axis.toArray(),42,hit))
  console.log('Silverstone glazing',hit.t)
  assert.ok(Math.abs(hit.t-(21.41-.018))<.04)
  const shell=scene.getObjectByName('silverstone-wing-shell')
  assert.ok(shell.geometry.attributes.position.array.byteLength)
  shell.visible=false
  assert.ok(architectureChanged(state,scene,true))
})
test('Both Shanghai gallery windows and the actual columns are solid while the opening remains passable',()=>{
  const path=route(tracks.find(t=>t.id==='CN')),scene=racetrack(path,{quality:2,race:false})
  scene.updateMatrixWorld()
  let windows=0
  for(const mesh of scene.children)for(const id of mesh.userData.photoInstances??[]){
    const m=new Matrix4()
    mesh.getMatrixAt(id,m)
    if(Math.abs(m.elements[5]-4.82)>.001)continue
    const x=new Vector3().setFromMatrixColumn(m,0),z=new Vector3().setFromMatrixColumn(m,2)
    if(x.length()<50||Math.abs(z.length()-19.62)>.01)continue
    windows++
    const span=x.length()*.5-3
    x.normalize();z.normalize()
    const center=new Vector3().setFromMatrixPosition(m);center.y-=21.62
    const {tree,parts}=snapshot(scene,center),hit={}
    const origin=new Vector3(0,21.62,0).addScaledVector(x,.6).addScaledVector(z,-15)
    assert.ok(tree.trace(...origin.toArray(),...z.toArray(),25,hit))
    console.log('Shanghai window',windows,hit.t)
    assert.ok(Math.abs(hit.t-5.19)<.03)
    origin.y=7.5
    assert.equal(tree.trace(...origin.toArray(),...z.toArray(),30,null),false)
    origin.addScaledVector(x,-span-.6)
    assert.ok(tree.trace(...origin.toArray(),...z.toArray(),30,hit))
    assert.ok(Math.abs(hit.t-(15-17.23/2))<.03)
    const road=[{vertices:[-20,0,-20,20,0,-20,20,0,20,-20,0,-20,20,0,20,-20,0,20],tint:[.12,.12,.12]}]
    const basis=new Matrix4().toArray(),data={cars:[],road,span:[.95,1.4,2.3],samples:48,indirect:true,reset:true,light:[0,1,0,1,1,1,.2]}
    let result
    const host={postMessage(message){result=message}}
    driveLightWorker(driveHierarchy,host)
    host.onmessage({data})
    const open=result.output[12]
    host.onmessage({data:{...data,structures:parts,structureBasis:basis}})
    const shadow=result.output[12]
    assert.ok(result.structureBlocked>150&&shadow<open*.3)
    const blocked=result.structureBlocked
    host.onmessage({data:{...data,structureBasis:basis}})
    assert.equal(result.structureBlocked,blocked)
    basis[12]=z.x*44;basis[14]=z.z*44
    host.onmessage({data:{...data,structureBasis:basis}})
    console.log({blocked,open,shadow,after:result.output[12]})
    assert.ok(result.structureBlocked<blocked*.12)
  }
  assert.equal(windows,2)
})
test('Photo misses use a parallax-corrected HDR direction, and road-bound rays skip distant walls',()=>{
  const geometry=new BoxGeometry(62,32,1),material=new MeshStandardMaterial(),mesh=new Mesh(geometry,material)
  const scene=new Scene()
  mesh.position.set(0,8,24);mesh.userData.photoArchitecture=true
  scene.add(mesh);scene.updateMatrixWorld()
  const {parts}=snapshot(scene,new Vector3())
  const run=structures=>{
    let result
    const host={postMessage(message){if(!message.done)result=message}}
    Function('self','('+photoTraceWorker.toString()+')('+driveHierarchy.toString()+')')(host)
    const camera=new PerspectiveCamera(70,1,.01,50)
    const pieces=[{positions:new Float32Array([-4,-4,-2,4,-4,-2,4,4,-2,-4,4,-2]),indices:[0,1,2,0,2,3],
      normals:new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]),matrix:new Matrix4().toArray(),normalMatrix:[1,0,0,0,1,0,0,0,1],
      receiver:true,material:{roughness:.05,scatter:.1}}]
    host.onmessage({data:{pieces,count:2,clip:camera.projectionMatrix.toArray(),eye:[0,0,0],light:[0,1,0,0,0,0,.25],
      width:64,height:64,budget:5000,passes:1,structures}})
    return result
  }
  const blank=run([]),corrected=run(parts)
  assert.equal(blank.structureHits,0)
  assert.equal(corrected.structureTriangles,12)
  assert.ok(corrected.structureHits>=1800&&corrected.structureHits<=2048)
  assert.equal(corrected.rays,blank.rays)
  const offset=(x,y)=>4*(128*y+x)
  assert.equal(corrected.output[offset(32,12)+3],0)
  assert.ok(corrected.output[offset(32,42)+3]>150)
  const dir=offset(32+64,42)
  const reflectY=(42.5/32-1)*Math.tan(35*Math.PI/180)
  const correctedY=((23.5+4)*reflectY-1.05)/23.5
  assert.ok(Math.abs((corrected.output[dir+1]-127.5)/(corrected.output[dir+2]-127.5)-correctedY)<.012)
  geometry.dispose();material.dispose()
})
