import * as T from 'three'
import assert from 'node:assert/strict'
import {tracks,route} from './catalog.js'

const context=new Proxy({measureText:()=>({width:370}),createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})},{get:(obj,key)=>obj[key]??(()=>{})})
global.document={createElement:()=>({getContext:()=>context})}
const {landmarks}=await import('./landmarks.js')
function tunnelSupports(scene,detail){
  const shell=scene.getObjectByName('monaco-tunnel-shell'),lamps=scene.getObjectByName('monaco-tunnel-lamps')
  const slab=[],ties=[],lightRails=[],walls=[],trunks=[],braces=[],pipes=[]
  const local=new T.Vector3(),point=new T.Vector3(),matrix=new T.Matrix4()
  for(let i=0;i<shell.count;i++){
    shell.getMatrixAt(i,matrix)
    matrix.premultiply(shell.matrixWorld)
    const {x,y,z}=local.setFromMatrixScale(matrix),same=(a,b)=>Math.abs(a-b)<.001
    if(x>10&&same(y,1.34))slab.push(matrix.clone().invert())
    if(x>10&&same(z,.35))ties.push(matrix.clone().invert())
    if(same(x,.46)&&z>6)lightRails.push(matrix.clone())
    if((same(x,1.11)||same(x,1.18))&&y>9)walls.push(matrix.clone().invert())
    if(same(y,.23)&&z>6)trunks.push(matrix.clone())
    if(same(y,.45)&&same(z,.45))braces.push(matrix.clone().invert())
    if(same(x,.17)&&same(y,.19)&&z>6)pipes.push(matrix.clone())
  }
  const inside=(boxes,p)=>boxes.some(box=>{
    const {x,y,z}=local.copy(p).applyMatrix4(box)
    return Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<.5
  })
  assert.equal(lamps.count,80)
  assert.equal(lightRails.length,80)
  assert.equal(trunks.length,80)
  assert.equal(braces.length,detail?80:0)
  assert.equal(pipes.length,detail?80:0)
  assert.equal(ties.length,40)
  for(let i=0;i<lamps.count;i++){
    lamps.getMatrixAt(i,matrix)
    point.set(0,.5,0).applyMatrix4(matrix.premultiply(lamps.matrixWorld))
    assert.ok(inside([matrix.copy(lightRails[i]).invert()],point),'lamp lens contacts housing')
    point.set(0,.49,0).applyMatrix4(lightRails[i])
    assert.ok(inside(ties,point),'housing attached to overhead member')
    point.y+=.36
    assert.ok(inside(slab,point),'gallery ceiling above light')
  }
  for(const tie of ties)assert.ok(inside(slab,point.set(0,.49,0).applyMatrix4(matrix.copy(tie).invert())),'tie meets roof slab')
  for(const trunk of trunks)assert.ok([-.49,.49].some(x=>inside(walls,point.set(x,0,0).applyMatrix4(trunk))),'wall cable tray')
  for(const pipe of pipes)assert.ok(inside(braces,point.setFromMatrixPosition(pipe)),'conduit supported by diagonal')
}
for(const track of tracks){
  if(process.argv.length>2&&!process.argv.slice(2).includes(track.id))continue
  const path=route(track)
  const grid=new Map()
  const key=(east,north)=>Math.floor(east/16)*1e5+Math.floor(north/16)
  for(const [index,road] of path.points.entries()){
    for(const east of [-16,0,16])for(const north of [-16,0,16]){
      const block=key(road.x+east,road.z+north)
      if(!grid.has(block))grid.set(block,[])
      grid.get(block).push([road,index])
    }
  }
  for(const quality of [.6,1]){
    const scene=new T.Scene(),transform=new T.Matrix4(),corner=new T.Vector3()
    landmarks(scene,path,{quality})
    scene.updateMatrixWorld(true)
    if(track.id==='MC')tunnelSupports(scene,quality>.8)
    let total=0,overlaps=0,minClearance=Infinity,example
    const check=(point,index)=>{
      if(!Number.isFinite(point.x+point.y+point.z))throw Error(`${track.id} Invalid coordinates`)
      for(const [road,station] of grid.get(key(point.x,point.z))??[]){
        const east=point.x-road.x,north=point.z-road.z
        if(Math.abs(east*road.rz-north*road.rx)>1.6)continue
        const lateral=road.rx*east+road.rz*north
        if(Math.abs(lateral)>road.width)continue
        const clearance=point.y-road.y+lateral*road.bank
        if(clearance<0)continue
        minClearance=Math.min(minClearance,clearance)
        if(clearance<4.5){
          overlaps++
          example??=[index,station*path.step,lateral,clearance].map(value=>Math.round(value*10)/10)
        }
      }
    }
    for(const mesh of scene.children){
      for(const data of Object.values(mesh.geometry.attributes))if(!data.array.every(Number.isFinite))throw Error(track.id)
      if(!mesh.isInstancedMesh)continue
      for(let index=0;index<mesh.count;index++){
        mesh.getMatrixAt(index,transform)
        transform.premultiply(mesh.matrixWorld)
        for(const edge of [-.5,0,.5])for(const up of [-.5,0,.5])for(const depth of [-.5,0,.5])check(corner.set(edge,up,depth).applyMatrix4(transform),total+index)
      }
      total+=mesh.count
    }
    if(total)console.log(track.id,quality,total,minClearance.toFixed(2),overlaps,example??'')
    scene.userData.dispose?.()
    if(overlaps)process.exitCode=1
  }
}
