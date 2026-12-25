import {Color,Vector3,Matrix4} from 'three'

// Bridge support matrices come directly from the visible landmark batch.
// Preserve their grade, skew and sheared retaining panels. The simple
// weather slab remains available even without a rendered scene.
const installed=new WeakMap()
const corners=[[-.5,-.5,-.5],[.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5],[-.5,-.5,.5],[.5,-.5,.5],[-.5,.5,.5],[.5,.5,.5]]
const faces=[0,1,2,1,3,2,4,5,6,5,7,6,0,1,4,1,5,4,2,3,6,3,7,6,0,2,4,2,6,4,1,3,5,3,7,5]
export function registerBridgeMesh(path,mesh){
  if(!mesh?.count)return
  const blocks=[],palette=new Map(),m=new Matrix4(),color=new Color()
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m)
    const p=m.elements,w=Math.hypot(p[0],p[1],p[2]),h=Math.hypot(p[4],p[5],p[6]),d=Math.hypot(p[8],p[9],p[10])
    const major=Math.max(w,h,d),area=Math.max(w*h,w*d,h*d)
    if(major<1||area<.32)continue
    // Weather-cover already provides the broad deck, with identical pitch.
    if(w>16&&d>58)continue
    const large=area>=3||major>=20
    if(mesh.instanceColor)mesh.getColorAt(i,color)
    else color.setHex(0x9d9b90)
    const key=color.getHex()
    if(!palette.has(key))palette.set(key,color.clone().multiplyScalar(.72).toArray())
    const extent=[0,1,2].map(k=>(Math.abs(p[k])+Math.abs(p[k+4])+Math.abs(p[k+8]))*.5)
    blocks.push({pose:m.clone(),tint:palette.get(key),large,extent})
  }
  installed.set(path,blocks)
  mesh.geometry.addEventListener('dispose',()=>{if(installed.get(path)===blocks)installed.delete(path)})
}

export function traceBridgeMesh(path,progress,detailed,inverse,parts,transfers){
  const blocks=installed.get(path)
  if(!blocks)return
  const station=((progress%path.track.length)+path.track.length)%path.track.length
  if(Math.min(Math.abs(station-2610),Math.abs(station-4691))>84)return
  const origin=new Vector3().setFromMatrixPosition(inverse.clone().invert())
  const batches=new Map(),v=new Vector3(),transform=new Matrix4()
  for(const {pose,tint,large,extent} of blocks){
    if(!large&&!detailed)continue
    const p=pose.elements
    const dx=Math.max(0,Math.abs(origin.x-p[12])-extent[0]),dy=Math.max(0,Math.abs(origin.y-p[13])-extent[1]),dz=Math.max(0,Math.abs(origin.z-p[14])-extent[2])
    const reach=large?32:12
    if(dx*dx+dy*dy+dz*dz>reach*reach)continue
    let group=batches.get(tint)
    if(!group)batches.set(tint,group={vertices:[],indices:[]})
    const first=group.vertices.length/3
    transform.multiplyMatrices(inverse,pose)
    for(const corner of corners)v.fromArray(corner).applyMatrix4(transform).toArray(group.vertices,group.vertices.length)
    for(const index of faces)group.indices.push(first+index)
  }
  for(const [tint,group] of batches){
    const vertices=new Float32Array(group.vertices),indices=new Uint16Array(group.indices)
    transfers.push(vertices.buffer,indices.buffer)
    parts.push({vertices,indices,tint})
  }
}
