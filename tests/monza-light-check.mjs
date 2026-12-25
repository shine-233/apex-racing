import assert from 'node:assert/strict'
import {Color,Matrix4,Mesh,Raycaster,Scene,Texture,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {railInset} from '../surface.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height)}, {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {trackside}=await import('../trackside.js')
const full=process.argv.includes('--full')
const {racetrack}=full?await import('../world.js'):{}
const path=route(tracks.find(track=>track.id==='IT'))
const locations=[[-10,-1],[320,-1],[537,-1],[780,1],[1005,-1],[1194,-1],[1591,1],[2019,-1],[2494,-1],[2830,1],[3180,1],[3336,-1],[3460,1],[4102,1],[4670,-1],[5065,-1],[5414,-1]]
const anchor=new Matrix4(),pose=new Matrix4(),point=new Vector3(),normal=new Vector3(),mount=new Vector3(),ray=new Raycaster(),color=new Color()
for(const quality of [.8,2])for(const wet of [false,true]){
  const settings={quality,wet,race:false}
  const scene=full?racetrack(path,settings):new Scene()
  if(!full)trackside(scene,path,settings,Array.from({length:3},()=>new Texture()))
  scene.updateMatrixWorld(true)
  const arms=scene.children.filter(mesh=>mesh.name==='monza-light-arm')
  assert.equal(arms.length,1)
  const [arm]=arms
  assert.equal(arm.count,locations.length)
  const triangles=arm.geometry.index.count*arm.count/3
  assert.ok(triangles<(quality<1?1500:9000))
  const panels=scene.getObjectByName('monza-signal-panels')
  const instances=[],staticMeshes=[],posts=[],heads=[]
  for(const mesh of scene.children){
    if(!mesh.isMesh||!mesh.visible||!mesh.geometry?.attributes.position||mesh===panels)continue
    if(!mesh.isInstancedMesh){staticMeshes.push(mesh);continue}
    for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,pose)
      point.setFromMatrixPosition(pose)
      if(mesh.name==='marshal-posts')posts.push(point.clone())
      if(mesh.name==='monza-light-housing')heads.push(point.clone())
      if(!locations.some(([station])=>{
        const row=path.get(Math.round(station/path.step))
        return (row.x-point.x)**2+(row.z-point.z)**2<100**2
      }))continue
      const copy=new Mesh(mesh.geometry,mesh.material)
      copy.matrixWorld.copy(pose);copy.name=mesh.name
      instances.push(copy)
    }
  }
  assert.equal(heads.length,locations.length)
  const sim={path,settings,car:{width:1.88,length:4.42},clock:0,side:0,speed:25}
  let views=0,angle=0,margin=Infinity,gap=Infinity,worst=0,blocked=0
  for(const [slot,[station,side]] of locations.entries()){
    const target=(station+path.track.length)%path.track.length
    const road=path.get(Math.round(target/path.step))
    Object.assign(sim,{road,progress:target+4,x:road.x,y:road.y,z:road.z,yaw:road.yaw,clock:0,impact:0})
    scene.userData.resetTrackSignal(sim)
    scene.userData.update(sim)
    assert.equal(panels.visible,false)
    sim.clock=.125;sim.impact=.6
    scene.userData.update(sim)
    scene.updateMatrixWorld(true)
    assert.equal(sim.trackSignal,'yellow')
    let active=0
    for(let index=0;index<panels.count;index++){
      panels.getColorAt(index,color)
      if(color.getHex()!==0xffc900)continue
      panels.getMatrixAt(index,pose);active++
    }
    assert.equal(active,1)
    arm.getMatrixAt(slot,anchor)
    mount.set(0,4.006,1.37).applyMatrix4(anchor)
    worst=Math.max(worst,Math.min(...heads.map(head=>head.distanceTo(mount))))
    point.set(0,0,-.119).applyMatrix4(pose)
    worst=Math.max(worst,point.distanceTo(mount))
    const obstacles=staticMeshes.concat(instances.filter(mesh=>point.distanceToSquared(normal.setFromMatrixPosition(mesh.matrixWorld))<95**2))
    for(const edge of [-.56,.56]){
      point.set(edge,0,0).applyMatrix4(pose)
      const across=side*((point.x-road.x)*road.rx+(point.z-road.z)*road.rz)
      margin=Math.min(margin,across-road.width)
      gap=Math.min(gap,road.width+5.52-railInset(road,side)-across-.41)
    }
    normal.set(0,0,1).transformDirection(pose)
    for(const lead of [25,45,65])for(const offset of [-3,0,3])for(const height of [.78,1.22]){
      const row=path.get(Math.round((target-lead)/path.step))
      ray.ray.origin.set(row.x+offset*row.rx,row.y-offset*row.bank+height,row.z+offset*row.rz)
      point.setFromMatrixPosition(pose)
      ray.ray.direction.subVectors(point,ray.ray.origin).normalize()
      ray.far=ray.ray.origin.distanceTo(point)-.025
      angle=Math.max(angle,normal.angleTo(ray.ray.direction.clone().negate())*180/Math.PI)
      const hit=ray.intersectObjects(obstacles,false)[0]
      if(hit&&blocked++<5)console.log({station,lead,offset,height,name:hit.object.name,vertices:hit.object.geometry.attributes.position.count,point:hit.point})
      views++
    }
  }
  const pair=path.get(Math.round(3828/path.step))
  const opposite=new Set(posts.filter(post=>Math.hypot(post.x-pair.x,post.z-pair.z)<32).map(post=>Math.sign((post.x-pair.x)*pair.rx+(post.z-pair.z)*pair.rz)))
  const flags=scene.getObjectByName('marshal-signal-flags')
  Object.assign(sim,{road:pair,progress:3835,x:pair.x,y:pair.y,z:pair.z,yaw:pair.yaw,clock:0,impact:0})
  scene.userData.resetTrackSignal(sim)
  scene.userData.update(sim)
  sim.clock=.125;sim.impact=.6
  scene.userData.update(sim)
  const signalled=new Set()
  for(let slot=0;slot<flags.count;slot++){
    flags.getColorAt(slot,color)
    if(color.getHex()!==0xffdd11)continue
    flags.getMatrixAt(slot,pose)
    point.setFromMatrixPosition(pose)
    signalled.add(Math.sign((point.x-pair.x)*pair.rx+(point.z-pair.z)*pair.rz))
  }
  assert.equal(signalled.size,2)
  console.log({full,quality,wet,triangles,views,blocked,angle,margin,gap,worst,posts:posts.length,opposite:opposite.size})
  assert.ok(views===306&&worst<.0003&&angle<32&&margin>3&&gap>.25&&posts.length>=25&&opposite.size===2&&blocked===0)
  scene.userData.dispose?.()
}
