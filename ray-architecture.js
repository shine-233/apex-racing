import {Box3,Matrix4,Vector3} from 'three'
import {architectureIndex,nearbyFacades,facadeRegionChanged,prepareFacadeSlices} from './ray-buildings.js'
import {captureWoodland} from './ray-drive-woodland.js'

// World axes relative to an anchor give the driving worker a reusable tree
// as the car turns. Photography samples the same geometry at the lens pose.
// A transformed bounding box only rejects distant instances. The hierarchy
// itself always receives the source triangles, including open bridge spans.
const radius=88,box=new Box3(),world=new Matrix4(),instance=new Matrix4()
const version=attribute=>attribute?.data?.version??attribute?.version
function eligible(mesh){
  const material=mesh.material
  return mesh.visible&&mesh.isMesh&&material?.visible&&!material.transparent&&!(material.alphaTest>0)&&
    material.opacity>=.95&&mesh.geometry?.attributes.position?.itemSize===3
}
function record(mesh){
  const {geometry,instanceMatrix,material}=mesh,position=geometry.attributes.position
  return {mesh,eligible:eligible(mesh),material,geometry,position,pversion:version(position),
    index:geometry.index,iversion:version(geometry.index),first:geometry.drawRange.start,length:geometry.drawRange.count,
    slots:mesh.userData.photoInstances,instanceMatrix,version:version(instanceMatrix),pose:mesh.matrixWorld.clone()}
}
export function architectureChanged(snapshot,scene,refresh=false,clock){
  if(!snapshot)return true
  const cache=architectureIndex(scene,refresh,clock)
  if(snapshot.cache!==cache||facadeRegionChanged(cache,snapshot.center,radius,snapshot.revision))return true
  snapshot.revision=cache.revision
  for(const item of snapshot.tracked){
    const {mesh,geometry}=item
    if(item.eligible!==eligible(mesh)||item.material!==mesh.material||item.geometry!==mesh.geometry||
      item.first!==geometry.drawRange.start||item.length!==geometry.drawRange.count||
      item.position!==geometry.attributes.position||item.pversion!==version(item.position)||
      item.index!==geometry.index||item.iversion!==version(item.index)||
      item.slots!==mesh.userData.photoInstances||item.instanceMatrix!==mesh.instanceMatrix||
      item.version!==version(mesh.instanceMatrix)||!mesh.matrixWorld.equals(item.pose))return true
  }
  return false
}

// Copy only once per source geometry. The serialized worker may transfer
// these buffers, without touching the renderer's live attributes.
function copy(geometry){
  const {index,attributes,drawRange}=geometry,p=attributes.position
  const start=Math.max(0,drawRange.start),end=Math.min(index?.count??p.count,start+drawRange.count)
  if(end-start<3||end-start>72000||p.count>72000)return null
  const direct=p.array instanceof Float32Array&&p.itemSize===3&&!p.isInterleavedBufferAttribute
  const vertices=direct?p.array.slice(0,p.count*3):new Float32Array(p.count*3)
  if(!direct)for(let i=0;i<p.count;i++){
    vertices[3*i]=p.getX(i);vertices[3*i+1]=p.getY(i);vertices[3*i+2]=p.getZ(i)
  }
  const indices=index?index.array.slice(start,end):start||end!==p.count?Uint32Array.from({length:end-start},(_,i)=>i+start):null
  return {vertices,indices,count:Math.floor((end-start)/3)}
}

export function captureArchitecture(scene,center,transfers){
  const slices=captureArchitectureSlices(scene,center,transfers)
  let step
  do step=slices.next();while(!step.done)
  return step.value
}

export function* captureArchitectureSlices(scene,center,transfers){
  const cache=architectureIndex(scene,true),tracked=[],parts=[],buffers=new Map(),tagged=new Map()
  yield* prepareFacadeSlices(cache,center,radius)
  const revision=cache.revision
  let triangles=0,visits=0
  function add(mesh,id,explicit){
    if(!explicit&&tagged.get(mesh)?.has(id))return
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    if(mesh.isInstancedMesh){
      if(!Number.isInteger(id)||id<0||id>=mesh.instanceMatrix.count)return
      mesh.getMatrixAt(id,instance)
      world.multiplyMatrices(mesh.matrixWorld,instance)
    }else world.copy(mesh.matrixWorld)
    if(box.copy(geometry.boundingBox).applyMatrix4(world).distanceToPoint(center)>radius)return
    if(!buffers.has(geometry)){
      const source=copy(geometry)
      buffers.set(geometry,source)
      if(source){
        transfers.push(source.vertices.buffer)
        if(source.indices)transfers.push(source.indices.buffer)
      }
    }
    const source=buffers.get(geometry)
    if(!source||triangles+source.count>24000)return
    const transform=world.toArray()
    transform[12]-=center.x;transform[13]-=center.y;transform[14]-=center.z
    parts.push({vertices:source.vertices,indices:source.indices,transform})
    triangles+=source.count
  }
  for(const mesh of cache.tagged){
    mesh.updateWorldMatrix(true,false)
    tracked.push(record(mesh))
    if(!eligible(mesh))continue
    if(!mesh.isInstancedMesh){add(mesh,0,true);yield;continue}
    const ids=mesh.userData.photoInstances
    const selected=new Set(ids??[])
    tagged.set(mesh,selected)
    if(!ids){
      for(let i=0;i<mesh.count;i++){
        selected.add(i);add(mesh,i,true)
        if(++visits%64===0)yield
      }
    }else for(const id of selected){
      add(mesh,id,true)
      if(++visits%64===0)yield
    }
  }
  let count=0
  for(const {mesh,id} of nearbyFacades(scene,cache,center,radius,false,true)){
    if(!eligible(mesh)||tagged.get(mesh)?.has(id))continue
    add(mesh,id,false)
    if(++count>=64)break
  }
  const state={cache,revision,tracked,center:new Vector3().copy(center),triangles}
  return {state,parts}
}

// The same local tree serves light visibility and coloured diffuse returns.
// Snapshot linear colour only at rebuild time, in packed matrix order.
const vertexTints=new WeakMap()
function surfaceTint(color){
  const entry=vertexTints.get(color)
  if(entry&&entry.revision===version(color))return entry.rgb
  const rgb=[0,0,0]
  for(let i=0;i<color.count;i++){
    rgb[0]+=color.getX(i);rgb[1]+=color.getY(i);rgb[2]+=color.getZ(i)
  }
  for(let i=0;i<3;i++)rgb[i]/=color.count
  vertexTints.set(color,{revision:version(color),rgb})
  return rgb
}
function diffuse(mesh,id,target=[],at=0){
  const {color,metalness}=mesh.material,paint=mesh.instanceColor
  const attribute=mesh.material.vertexColors&&mesh.geometry.attributes.color
  const surface=attribute?.count?surfaceTint(attribute):null
  const gain=1-.6*Math.min(1,Math.max(0,metalness??0))
  const tinted=paint&&id<paint.count
  target[at]=gain*(color?.r??.45)*(tinted?paint.getX(id):1)*(surface?.[0]??1)
  target[at+1]=gain*(color?.g??.45)*(tinted?paint.getY(id):1)*(surface?.[1]??1)
  target[at+2]=gain*(color?.b??.45)*(tinted?paint.getZ(id):1)*(surface?.[2]??1)
  return target
}

// Stream the transforms of structural members in one packed message. Skip
// thin decorative trim. A fresh local tree is needed only after 24 metres
// of travel or a change to the scene's static batches.
export function captureDriveShadows(scene,center,transfers){
  const cache=architectureIndex(scene),tracked=[],parts=[],tagged=new Map()
  const cubeCapacity=320,sources=new Map()
  let count=0,triangles=0,cubeSource,tints,packet
  function pack(mesh,id){
    if(count>=cubeCapacity||!Number.isInteger(id)||id<0||id>=mesh.instanceMatrix.count)return
    const data=mesh.instanceMatrix.array,p=id*16
    const x=data[p+12]-center.x,y=data[p+13]-center.y,z=data[p+14]-center.z
    // A conservative world-space box is used for culling only.
    if(Math.abs(x)>radius+.5*(Math.abs(data[p])+Math.abs(data[p+4])+Math.abs(data[p+8]))||
       Math.abs(z)>radius+.5*(Math.abs(data[p+2])+Math.abs(data[p+6])+Math.abs(data[p+10])))return
    const a=data[p]**2+data[p+1]**2+data[p+2]**2,b=data[p+4]**2+data[p+5]**2+data[p+6]**2
    const c=data[p+8]**2+data[p+9]**2+data[p+10]**2
    if(Math.max(a*b,a*c,b*c)<1.55**2)return
    if(!cubeSource){
      cubeSource=mesh
      packet=new Float32Array(12*cubeCapacity)
      tints=new Float32Array(3*cubeCapacity)
    }
    diffuse(mesh,id,tints,count*3)
    const j=(count++)*12
    for(let k=0;k<3;k++){
      packet[j+k]=data[p+k];packet[j+3+k]=data[p+4+k];packet[j+6+k]=data[p+8+k]
    }
    packet[j+9]=x;packet[j+10]=y;packet[j+11]=z
  }
  for(const mesh of cache.tagged){
    tracked.push(record(mesh))
    if(!eligible(mesh))continue
    const geometry=mesh.geometry,dims=geometry.parameters,ids=mesh.userData.photoInstances
    if(mesh.isInstancedMesh&&dims?.width===1&&dims.height===1&&dims.depth===1&&geometry.type==='BoxGeometry'&&
       mesh.matrixWorld.equals(identity)&&geometry.drawRange.start===0&&geometry.drawRange.count>=36){
      if(ids){
        const selected=new Set(ids)
        tagged.set(mesh,selected)
        for(const id of selected)pack(mesh,id)
      }else{
        tagged.set(mesh,null)
        for(let i=0;i<mesh.count;i++)pack(mesh,i)
      }
      continue
    }
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    function append(id){
      if(triangles>=6000)return
      if(mesh.isInstancedMesh){mesh.getMatrixAt(id,instance);world.multiplyMatrices(mesh.matrixWorld,instance)}
      else world.copy(mesh.matrixWorld)
      if(box.copy(geometry.boundingBox).applyMatrix4(world).distanceToPoint(center)>radius)return
      if(!sources.has(geometry))sources.set(geometry,copy(geometry))
      const source=sources.get(geometry)
      if(!source||triangles+source.count>6000)return
      if(!source.sent){
        source.sent=true
        transfers.push(source.vertices.buffer)
        if(source.indices)transfers.push(source.indices.buffer)
      }
      const transform=world.toArray()
      transform[12]-=center.x;transform[13]-=center.y;transform[14]-=center.z
      parts.push({vertices:source.vertices,indices:source.indices,transform,tint:diffuse(mesh,id)});triangles+=source.count
    }
    if(!mesh.isInstancedMesh)append(0)
    else if(ids)for(const id of new Set(ids))append(id)
    else for(let i=0;i<mesh.count;i++)append(i)
  }
  let generic=0
  if(count<cubeCapacity)for(const {mesh,id} of nearbyFacades(scene,cache,center,radius,true)){
    if(!eligible(mesh)||tagged.has(mesh)&&(!tagged.get(mesh)||tagged.get(mesh).has(id)))continue
    pack(mesh,id)
    if(++generic>=80||count===cubeCapacity)break
  }
  if(cubeSource){
    const source=copy(cubeSource.geometry)
    if(source){
      transfers.push(packet.buffer,tints.buffer,source.vertices.buffer)
      if(source.indices)transfers.push(source.indices.buffer)
      parts.push({matrices:packet.subarray(0,count*12),tints:tints.subarray(0,count*3),vertices:source.vertices,indices:source.indices})
      triangles+=count*source.count
    }
  }
  triangles+=captureWoodland(cache.woods,center,scene.userData?.sunOffset,parts,transfers,
    Math.min(48,cubeCapacity-count))
  return {state:{cache,revision:cache.revision,tracked,center:center.clone(),triangles},parts}
}
const identity=new Matrix4()
