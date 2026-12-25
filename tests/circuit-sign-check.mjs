import assert from 'node:assert/strict'
import {Matrix4,Mesh,Raycaster,Vector3} from 'three'
import {cars,route,tracks} from '../catalog.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height)}, {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('../world.js')
const full=process.argv.includes('--full')
const point=new Vector3(),aim=new Vector3(),pose=new Matrix4(),sample=new Matrix4(),ray=new Raycaster()
for(const id of ['JP','GB'])for(const quality of full?[.8,2]:[2])for(const wet of full?[false,true]:[false]){
  const path=route(tracks.find(track=>track.id===id)),settings={quality,wet,race:false},scene=racetrack(path,settings)
  const boards=scene.children.filter(mesh=>mesh.name==='braking-board-frames'||mesh.name.endsWith('-corner-board'))
  let views=0,blocked=0,worst=0,margin=Infinity,signs=0
  const obstructions=new Map()
  for(const mesh of boards)for(let slot=0;slot<mesh.count;slot++){
    const braking=mesh.name==='braking-board-frames'
    mesh.getMatrixAt(slot,pose)
    point.setFromMatrixPosition(pose)
    let nearest=Infinity,index
    path.points.forEach((row,station)=>{
      const gap=point.distanceToSquared(row)
      if(gap<nearest){nearest=gap;index=station}
    })
    const road=path.get(index),station=Math.round(index*path.step)
    const sim={path,settings,car:cars[15],index,road,progress:station,x:road.x,y:road.y,z:road.z,yaw:road.yaw,clock:0,side:0,speed:25}
    scene.userData.resetTrackSignal(sim);scene.userData.update(sim);scene.updateMatrixWorld(true)
    const obstacles=[]
    for(const other of scene.children){
      if(!other.isMesh||!other.visible||!other.geometry?.attributes.position)continue
      if(!other.isInstancedMesh){obstacles.push(other);continue}
      for(let part=0;part<other.count;part++){
        other.getMatrixAt(part,sample);sample.premultiply(other.matrixWorld)
        if(point.distanceToSquared(aim.setFromMatrixPosition(sample))>85**2)continue
        const copy=new Mesh(other.geometry,other.material)
        copy.matrixWorld.copy(sample);copy.name=other.name
        obstacles.push(copy)
      }
    }
    const normal=new Vector3().setFromMatrixColumn(pose,2)
    for(const flank of [-1,1]){
      const edge=point.set(flank*(braking?.953:1.655),braking?.63:1.845,0).applyMatrix4(pose)
      margin=Math.min(margin,Math.abs((edge.x-road.x)*road.rx+(edge.z-road.z)*road.rz)-road.width)
    }
    signs++
    aim.set(0,braking?.63:1.845,braking?0:.053).applyMatrix4(pose)
    for(const lead of [25,45,65])for(const offset of [-3,0,3])for(const height of [.78,1.22]){
      const row=path.get(Math.round((station-lead)/path.step))
      ray.ray.origin.set(row.x+offset*row.rx,row.y-offset*row.bank+height,row.z+offset*row.rz)
      ray.ray.direction.subVectors(aim,ray.ray.origin).normalize()
      ray.far=ray.ray.origin.distanceTo(aim)-.025
      worst=Math.max(worst,normal.angleTo(ray.ray.direction.clone().negate())*180/Math.PI)
      const hit=ray.intersectObjects(obstacles,false)[0]
      if(hit){
        if(process.argv.includes('--detail'))console.log(id,station,lead,offset,height,hit.object.name,hit.object.material.type,hit.object.geometry.attributes.position.count,hit.distance.toFixed(2))
        const key=[braking?'brake':'name',station,hit.object.name||hit.object.geometry.attributes.position.count].join('/')
        obstructions.set(key,(obstructions.get(key)??0)+1);blocked++
      }
      views++
    }
  }
  console.log({id,quality,wet,signs,views,blocked,worst,margin,obstructions})
  if(blocked||worst>39||margin<1.37||signs<24)process.exitCode=1
  assert.equal(views,18*signs)
  scene.userData.dispose?.()
}
