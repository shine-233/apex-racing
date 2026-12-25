// Headless geometry budget using the game's main track, road pose and mounted
// camera. Counts submitted mesh triangles, including occluded geometry, before
// clipping. No driver, mirror pass, shadow pass, or graphics timing is implied.
import assert from 'node:assert/strict'
import {Frustum,Matrix4,Object3D,PerspectiveCamera,Vector3} from 'three'
import {cars,route,tracks} from './catalog.js'
import {mountedCamera,roadFrame} from './road-frame.js'
import {galleryContacts} from './paddock-gallery-check.mjs'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
  getImageData:(x,y,w,h)=>blank(w,h),measureText:()=>({width:21})},{get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('./world.js'),{Drive}=await import('./drive.js')
const id=process.argv[2]??'GB',wet=process.argv.includes('--wet'),quality=process.argv.includes('--low')?.8:2
const profile=process.argv.includes('--profile')
const path=route(tracks.find(track=>track.id===id)),settings={quality,wet,race:false,cam:4}
const scene=racetrack(path,settings),car=cars[0],sim=new Drive(path,car,settings)
const gallery=profile?undefined:galleryContacts(scene,id,quality)
const camera=new PerspectiveCamera(64,16/9,.06,2600),frustum=new Frustum(),projection=new Matrix4()
const root=new Object3D(),frame={},normal=new Vector3(),rows=new Map(),buffers=new Set(),allocated=new Set()
let rowBytes=0,siteBytes=0,middleUses=0,released=0
function bytes(geometry){
  let total=0
  for(const attribute of [...Object.values(geometry.attributes),geometry.index]){
    if(!attribute||buffers.has(attribute.array.buffer))continue
    buffers.add(attribute.array.buffer);total+=attribute.array.buffer.byteLength
  }
  return total
}
scene.traverse(mesh=>{
  if(!mesh.isMesh)return
  const geometry=mesh.geometry,{middle,silhouette,seats}=geometry.userData
  if(mesh.name.startsWith('monza-straight-')||mesh.name==='monza-serraglio-gutter'||mesh.name.startsWith('silverstone-national-pits-'))siteBytes+=bytes(geometry)
  if(!seats)return
  rows.set(mesh,geometry)
  if(allocated.has(geometry))return
  allocated.add(geometry)
  rowBytes+=bytes(geometry)
  if(!profile&&geometry.name==='terrace-spectators'&&geometry.userData.columns){
    const {columns,occupied,umbrellas,rain}=geometry.userData
    assert.equal(columns,17)
    assert.ok(occupied>0&&occupied<=columns)
    assert.equal(umbrellas>0,!!rain)
    assert.ok(geometry.index.count/3<columns*85)
    const {gesture,position}=geometry.attributes,pivots=new Set()
    for(let i=0;i<position.count;i++)if(position.getY(i)===0)pivots.add(gesture.getZ(i))
    assert.equal(pivots.size,columns)
    geometry.computeBoundingBox()
    assert.ok(geometry.boundingBox.min.x> -11.25/2&&geometry.boundingBox.max.x<11.25/2)
  }
  if(silhouette)rowBytes+=bytes(silhouette)
  if(!middle)return
  rowBytes+=bytes(middle)
  middle.addEventListener('dispose',()=>released++)
  if(profile)return
  const attributes=geometry.attributes
  for(const key of ['position','normal','color','gesture'])assert.equal(middle.attributes[key],attributes[key])
  assert.ok(attributes.normal.normalized&&attributes.normal.array instanceof Int16Array)
  assert.ok(middle.index.count<geometry.index.count*.65)
  assert.equal(middle.index.count%3,0)
  assert.ok(middle.index.array.every(index=>index<attributes.position.count))
  for(let i=0;i<attributes.normal.count;i++){
    const length=normal.fromBufferAttribute(attributes.normal,i).length()
    assert.ok(length===0||Math.abs(length-1)<.00004)
  }
})

const tyres=[],resources=new Set(),releasedTyres=new Set()
if(!profile)scene.traverse(mesh=>{
  const geo=mesh.geometry,proxy=geo?.userData.pitTyre
  if(!proxy||geo.name!=='pit-tyre-near')return
  tyres.push({mesh,geo,proxy})
  if(resources.has(proxy))return
  assert.equal(geo.index.count,784*3)
  assert.equal(proxy.index.count,168*3)
  for(const shape of [geo,proxy]){
    resources.add(shape)
    shape.addEventListener('dispose',()=>releasedTyres.add(shape))
    assert.ok(shape.attributes.uv.array.every(Number.isFinite))
    shape.computeBoundingBox()
    for(const end of [-1,1]){
      const bound=end<0?shape.boundingBox.min:shape.boundingBox.max
      assert.ok(Math.abs(bound.y-end*.167)<.00001)
    }
  }
})
const materials=new Set(),samples=[],totals=new Map()
let triangles,objects,visibleRows
function submit(mesh){
  if(!mesh.isMesh||!mesh.layers.test(camera.layers)||mesh.frustumCulled&&!frustum.intersectsObject(mesh))return
  const geometry=mesh.geometry,range=geometry.drawRange
  const limit=geometry.index?.count??geometry.attributes.position.count
  const instances=mesh.isInstancedMesh?mesh.count:1
  let drawn=0
  function draw(material,start=0,count=limit){
    if(!material?.visible)return
    const first=Math.max(range.start,start),last=Math.min(limit,start+count,range.start+range.count)
    if(last-first<3||!instances)return
    drawn+=instances*Math.floor((last-first)/3)
    materials.add(material)
  }
  if(Array.isArray(mesh.material))for(const group of geometry.groups)draw(mesh.material[group.materialIndex],group.start,group.count)
  else draw(mesh.material)
  if(!drawn)return
  objects++;triangles+=drawn
  if(rows.has(mesh)){
    visibleRows+=drawn
    if(rows.get(mesh).userData.middle===geometry)middleUses++
  }
  const tag=rows.has(mesh)?'spectators':mesh.name||geometry.name||mesh.material.name||geometry.type
  totals.set(tag,(totals.get(tag)??0)+drawn)
}
for(let station=0;station<path.track.length;station+=30){
  sim.index=sim.totalIndex=Math.round(station/path.step)%path.count
  sim.progress=station;sim.reset(true);sim.started=true
  scene.userData.update(sim);scene.updateMatrixWorld()
  const row=path.get(sim.index)
  roadFrame(row,row.yaw,frame)
  root.rotation.set(frame.pitch,-row.yaw,frame.roll,'YXZ')
  root.position.set(row.x,row.y+.008,row.z)
  mountedCamera(camera,root,null,car.height*.801,-.24,null,sim.index,true)
  camera.updateMatrixWorld()
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  triangles=objects=visibleRows=0;materials.clear()
  scene.traverseVisible(submit)
  samples.push({station,triangles,objects,materials:materials.size,visibleRows})
}
const mean=key=>Math.round(samples.reduce((total,sample)=>total+sample[key],0)/samples.length)
const peak=samples.reduce((a,b)=>a.triangles>b.triangles?a:b)
const top=Array.from(totals).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,total])=>[name,Math.round(total/samples.length)])
const variants=[...allocated].filter(geometry=>geometry.userData.middle)
if(!profile&&variants.length){
  // Exercise both transitions away from the hysteresis band, then return to
  // the near seat. The temporary buffers belong to the original front row.
  const [mesh,geometry]=[...rows].find(([,original])=>original===variants[0])
  const {center,radius}=mesh.boundingSphere
  const visit=distance=>{
    sim.x=center.x+radius+distance;sim.z=center.z;scene.userData.update(sim)
    return mesh.geometry
  }
  assert.ok(visit(32)===geometry,'near row')
  assert.ok(visit(84)===geometry.userData.middle,'middle row')
  assert.ok(visit(258)!==geometry.userData.middle,'far row')
  assert.ok(visit(32)===geometry,'recovered near row')
}
if(!profile){
  if(['GB','CN','BE','JP'].includes(id))assert.ok(tyres.length>1,'split pit tyre batches')
  for(const {mesh,geo,proxy} of tyres){
    const {center,radius}=mesh.boundingSphere
    const visit=distance=>{
      sim.x=center.x+radius+distance;sim.z=center.z;scene.userData.update(sim)
      return mesh.geometry
    }
    assert.ok(visit(2)===geo)
    assert.ok(visit(46)===proxy)
    assert.ok(visit(2)===geo)
  }
}
scene.userData.dispose?.()
assert.equal(releasedTyres.size,resources.size)
if(!profile)assert.equal(released,variants.length)
console.log(JSON.stringify({id,quality,wet,views:samples.length,objects:mean('objects'),materials:mean('materials'),triangles:mean('triangles'),
  spectators:mean('visibleRows'),peak,rowBytes,siteBytes,variants:variants.length,middleUses,top,gallery}))
