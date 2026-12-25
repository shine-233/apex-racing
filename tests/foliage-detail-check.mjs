import assert from 'node:assert/strict'
import {Box3,Scene,ShaderLib,Vector3} from 'three'
import {route,tracks} from '../catalog.js'

const skip=()=>{},gradient=()=>({addColorStop:skip})
globalThis.document={createElement:()=>({getContext:()=>new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},
  {get:(target,key)=>target[key]??skip})})}
const {foliage}=await import('../foliage.js')

const count=720,step=3,start=360
const points=Array.from({length:count},(_,index)=>Object.assign(new Vector3(0,0,(start-index)*step),
  {width:6,rx:1,rz:0,bank:0,curve:0,yaw:0}))
const get=index=>points[(index+count)%count]
const path={track:{id:'level',index:77,width:6,length:count*step},count,step,points,get}
const scene=new Scene(),settings={quality:2}
foliage(scene,path,settings)
const update=scene.userData.update
const name='vegetation-meadow-'+start
const origin=get(start+9)
update(origin)
const meadow=scene.getObjectByName(name)
assert.ok(meadow?.visible)
const initial=new Set(scene.children.map(mesh=>mesh.name.split('-').at(-1)))
for(let frame=0;frame<12;frame++){
  update(origin)
  const chunks=new Set(scene.children.map(mesh=>mesh.name.split('-').at(-1)))
  assert.ok([...chunks].filter(key=>!initial.has(key)).length<=1)
  for(const key of chunks)initial.add(key)
}

const matrix=meadow.instanceMatrix,colors=meadow.instanceColor,roots=new Box3(),position=new Vector3()
for(let index=0;index<matrix.count;index++)roots.expandByPoint(position.fromArray(matrix.array,index*16+12))
const pose=roots.getCenter(new Vector3())
function approach(distance,frames=12){
  pose.x=roots.max.x+distance
  for(let frame=0;frame<frames;frame++)update(pose)
  return scene.getObjectByName(name)
}
function triangles(){
  return scene.children.reduce((total,mesh)=>total+(mesh.visible?mesh.count*mesh.geometry.index.count/3:0),0)
}

const close=approach(8).geometry
assert.equal(approach(37).geometry,close)
const middle=approach(43).geometry
assert.equal(approach(37).geometry,middle)
assert.equal(approach(28).geometry,close)
const distant=approach(72).geometry
assert.equal(approach(60).geometry,distant)
assert.equal(approach(52).geometry,middle)
assert.ok(close.index.count>middle.index.count&&middle.index.count>distant.index.count)
assert.equal(meadow.instanceMatrix,matrix)
assert.equal(meadow.instanceColor,colors)
for(const [larger,smaller] of [[close,middle],[middle,distant]]){
  const vertices=new Set(larger.index.array)
  assert.ok(smaller.index.array.every(index=>vertices.has(index)))
  for(const key of Object.keys(larger.attributes))assert.equal(larger.attributes[key],smaller.attributes[key])
}
for(const geometry of [close,middle,distant]){
  const reach=geometry.attributes.plantRange.array,indices=geometry.index.array
  for(let offset=0;offset<indices.length;offset+=3){
    assert.equal(reach[indices[offset]],reach[indices[offset+1]])
    assert.equal(reach[indices[offset]],reach[indices[offset+2]])
  }
}

const shader={...ShaderLib.lambert,uniforms:{}}
meadow.material.onBeforeCompile(shader)
const state=shader.uniforms.plantState.value
assert.equal(state.x,1)
assert.ok(state.z>0&&state.w>0)
assert.equal(approach(29).geometry,close)
const full=triangles()
settings.detailScale=.1
update(pose)
assert.ok(state.x<1&&state.x>.4)
assert.equal(approach(29,48).geometry,middle)
assert.equal(state.x,.4)
const reduced=triangles()
assert.ok(reduced<full)
settings.detailScale=Number.NaN
assert.equal(approach(29,48).geometry,close)
assert.equal(state.x,1)
assert.equal(meadow.instanceMatrix,matrix)
assert.equal(meadow.instanceColor,colors)

let retired=0,atlases=0,materials=0
meadow.addEventListener('dispose',()=>retired++)
const atlas=meadow.material.map
atlas.addEventListener('dispose',()=>atlases++)
meadow.material.addEventListener('dispose',()=>materials++)
const released=new Map()
for(const geometry of [close,middle,distant])geometry.addEventListener('dispose',()=>released.set(geometry,(released.get(geometry)??0)+1))
assert.equal(approach(173),undefined)
assert.equal(retired,1)
const reloaded=approach(8)
assert.equal(reloaded.geometry,close)
assert.deepEqual(reloaded.instanceMatrix.array,matrix.array)
assert.deepEqual(reloaded.instanceColor.array,colors.array)
assert.equal(released.size,0)
const second=new Scene()
foliage(second,path,{quality:.8})
assert.equal(second.children[0].material.map,atlas)
scene.userData.dispose()
scene.userData.dispose()
update(origin)
assert.equal(scene.children.length,0)
assert.equal(materials,1)
assert.equal(atlases,0)
assert.equal(released.size,3)
for(const times of released.values())assert.equal(times,1)
second.userData.dispose()
assert.equal(atlases,1)

for(const [id,station] of [['US5',3297],['BE',1030]])for(const quality of [.8,2]){
  const course=route(tracks.find(track=>track.id===id)),world=new Scene()
  foliage(world,course,{quality,detailScale:.4})
  world.userData.update(course.get(Math.round(station/course.step)))
  const lawns=world.children.filter(mesh=>mesh.visible&&mesh.name.startsWith('vegetation-lawn-'))
  assert.ok(lawns.length)
  for(const lawn of lawns){
    const capacity=lawn.instanceMatrix.count
    assert.equal(lawn.count,capacity)
    lawn.onBeforeRender()
    assert.ok(lawn.count>0&&lawn.count<=capacity)
    lawn.onAfterRender()
    assert.equal(lawn.count,capacity)
  }
  world.userData.dispose()
}
console.log({full,reduced,meadowTriangles:[close,middle,distant].map(geometry=>geometry.index.count/3)})
