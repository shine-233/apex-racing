import assert from 'node:assert/strict'
import {Color,Matrix4,Mesh,Raycaster,Scene,Texture,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {railInset,roadHeight} from '../surface.js'

const noop=()=>{},gradient=()=>({addColorStop:noop}),digits=[]
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height),
  fillText:value=>{if(/^(50|100|150|200|250)$/.test(value))digits.push(String(value))}},
  {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {trackside}=await import('../trackside.js')
const full=process.argv.includes('--full')
const {racetrack}=full?await import('../world.js'):{}
const path=route(tracks.find(track=>track.id==='BE'))
const markers=[[1,150],[1,100],[1,50],[5,250],[5,200],[5,150],[8,150],[8,100],[18,150],[18,100],[18,50]]
const anchor=row=>{
  const offset=-(row.width+5.52-railInset(row,-1))
  return new Vector3(row.x+row.rx*offset,roadHeight(row,offset,path.track.width+5.52),row.z+row.rz*offset)
}
const pose=new Matrix4(),point=new Vector3(),fore=new Vector3(),post=new Vector3(),ray=new Raycaster()
for(const quality of [.8,2])for(const wet of [false,true]){
  digits.length=0
  const scene=full?racetrack(path,{quality,wet}):new Scene()
  if(!full)trackside(scene,path,{quality,wet},Array.from({length:3},()=>new Texture()))
  scene.updateMatrixWorld(true)
  assert.ok(digits.join(',').includes('50,100,150,200,250'))
  const frames=scene.children.filter(mesh=>mesh.name==='spa-fence-board')
  assert.equal(frames.length,1)
  const [frame]=frames
  assert.equal(frame.count,markers.length)
  const triangles=frame.geometry.index.count/3*frame.count
  assert.ok(triangles<(quality<1?1200:9500))
  const stations=[],obstacles=[]
  const colors=new Map([[1,new Set()],[8,new Set()]]),tint=new Color()
  const origins=markers.map(([turn,distance])=>anchor(path.get(Math.round((path.track.landmarks[turn-1].entry-distance)/path.step))))
  for(const mesh of scene.children){
    if(!mesh.isMesh||!mesh.visible||!mesh.geometry?.attributes.position)continue
    if(!mesh.isInstancedMesh){obstacles.push(mesh);continue}
    for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,pose)
      point.setFromMatrixPosition(pose)
      if(mesh.name==='marshal-posts')stations.push(point.clone())
      if(mesh.name==='spa-pad-wall')for(const [turn,palette] of colors){
        const corner=path.get(Math.round(path.track.landmarks[turn-1].distance/path.step))
        if(Math.hypot(corner.x-point.x,corner.z-point.z)>50)continue
        mesh.getColorAt(slot,tint)
        if(tint.r>tint.b*4)palette.add(tint.g>tint.r*.3?'yellow':'red')
      }
      if(!origins.some(origin=>point.distanceToSquared(origin)<92**2))continue
      const copy=new Mesh(mesh.geometry,mesh.material)
      copy.matrixWorld.copy(pose);copy.name=mesh.name
      obstacles.push(copy)
    }
  }
  let worst=0,angle=0,margin=Infinity,access=Infinity,views=0
  for(const [turn,palette] of colors)assert.deepEqual(palette,new Set(['yellow','red']),`T${turn} pad colors`)
  for(const [slot,[turn,distance]] of markers.entries()){
    const station=path.track.landmarks[turn-1].entry-distance,index=Math.floor(station/path.step)
    const left=anchor(path.get(index)).lerp(anchor(path.get(index+1)),station/path.step-index)
    frame.getMatrixAt(slot,pose)
    worst=Math.max(worst,left.distanceTo(point.setFromMatrixPosition(pose)))
    point.set(2.043,2.796,.03).applyMatrix4(pose)
    for(const row of path.points)margin=Math.min(margin,Math.hypot(row.x-point.x,row.z-point.z)-row.width)
    for(const stationPoint of stations)access=Math.min(access,Math.hypot(stationPoint.x-left.x,stationPoint.z-left.z))
    post.set(1.113,2.796,.025).applyMatrix4(pose)
    fore.set(0,0,1).transformDirection(pose)
    for(const lead of [32,55,78])for(const offset of [-3,0,3])for(const height of [.78,1.22]){
      const row=path.get(Math.round((station-lead)/path.step))
      ray.ray.origin.set(row.x+offset*row.rx,row.y-offset*row.bank+height,row.z+offset*row.rz)
      ray.ray.direction.subVectors(post,ray.ray.origin).normalize()
      ray.far=ray.ray.origin.distanceTo(post)-.025
      angle=Math.max(angle,fore.angleTo(ray.ray.direction.clone().negate())*180/Math.PI)
      const hit=ray.intersectObjects(obstacles,false)[0]
      assert.ok(!hit,`T${turn} ${distance} from ${lead}/${offset}/${height} blocked by ${hit?.object.name} at ${hit?.distance}`)
      views++
    }
  }
  console.log({full,quality,wet,triangles,views,worst,angle,margin,access,stations:stations.length})
  assert.ok(views===198&&worst<.0003&&angle<25&&margin>2.4&&access>3.6&&stations.length>16)
  scene.userData.dispose?.()
}
