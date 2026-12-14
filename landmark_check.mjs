import * as T from 'three'
import {tracks,route} from './catalog.js'

const context=new Proxy({measureText:()=>({width:370}),createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})},{get:(obj,key)=>obj[key]??(()=>{})})
global.document={createElement:()=>({getContext:()=>context})}
const {landmarks}=await import('./landmarks.js')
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
