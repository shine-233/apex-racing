import assert from 'node:assert/strict'
import {Color,Matrix4,Mesh,Raycaster,Scene,Texture,Vector3} from 'three'
import {route,tracks} from '../catalog.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height)}, {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {trackside}=await import('../trackside.js')
const full=process.argv.includes('--full')
const {racetrack}=full?await import('../world.js'):{}
const stations={
  GB:[-8,194,681,871,1024,1384,1627,1971,2350,2994,3528,4013,4249,4456,4826,5197,5483],
  JP:[43,521,757,1074,1367,1547,1723,2015,2341,2470,2807,2935,3269,3490,3622,3873,4159,4375,4536,4760,5161,5364]
}
const pose=new Matrix4(),base=new Matrix4(),point=new Vector3(),normal=new Vector3(),mount=new Vector3()
const ray=new Raycaster(),color=new Color()
for(const [id,name,reach] of [['GB','silverstone',1.64],['JP','suzuka',1.53]])for(const quality of [.8,2])for(const wet of [false,true]){
  const path=route(tracks.find(track=>track.id===id))
  const settings={quality,wet,race:false}
  const scene=full?racetrack(path,settings):new Scene()
  if(!full)trackside(scene,path,settings,Array.from({length:3},()=>new Texture()))
  const panels=scene.getObjectByName(name+'-signal-panels')
  const glow=scene.getObjectByName(name+'-signal-panels-glow')
  assert.equal(!!glow,wet&&quality>.8)
  const arms=scene.getObjectByName(name+'-light-arm')
  const details=scene.getObjectByName(name+'-light-arm-details')
  assert.equal(!!details,quality>.8)
  assert.equal(arms.count,stations[id].length)
  const sim={path,settings,car:{width:1.88,length:4.42},clock:0,side:0,speed:25}
  let views=0,blocked=0,worst=0,margin=Infinity,angle=0
  for(const [slot,station] of stations[id].entries()){
    const road=path.get(Math.round(station/path.step))
    Object.assign(sim,{road,progress:station+4,x:road.x,y:road.y,z:road.z,yaw:road.yaw,clock:0,impact:0})
    scene.userData.resetTrackSignal(sim)
    scene.userData.update(sim)
    assert.equal(panels.visible,false)
    if(glow)assert.equal(glow.visible,false)
    sim.clock=.125;sim.impact=.6
    scene.userData.update(sim)
    scene.updateMatrixWorld(true)
    assert.equal(sim.trackSignal,'yellow')
    if(glow){
      assert.ok(glow.visible)
      assert.equal(glow.count,panels.count)
      assert.equal(glow.instanceColor,panels.instanceColor)
      assert.equal(glow.instanceMatrix,panels.instanceMatrix)
    }
    let amber=0
    for(let index=0;index<panels.count;index++){
      panels.getColorAt(index,color)
      if(color.getHex()!==0xffc900)continue
      panels.getMatrixAt(index,pose);amber++
    }
    assert.equal(amber,1)
    arms.getMatrixAt(slot,base)
    if(details){
      assert.ok(details.visible&&details.count<arms.count)
      let matched=false
      const hardware=new Matrix4()
      for(let index=0;index<details.count;index++){
        details.getMatrixAt(index,hardware)
        if(hardware.equals(base))matched=true
      }
      assert.ok(matched)
    }
    mount.set(0,4.006,reach).applyMatrix4(base)
    point.set(0,0,-.119).applyMatrix4(pose)
    worst=Math.max(worst,point.distanceTo(mount))
    for(const edge of [-.56,.56]){
      point.set(edge,0,0).applyMatrix4(pose)
      margin=Math.min(margin,Math.abs((point.x-road.x)*road.rx+(point.z-road.z)*road.rz)-road.width)
    }
    point.setFromMatrixPosition(pose)
    const obstacles=[]
    for(const mesh of scene.children){
      if(!mesh.isMesh||!mesh.visible||mesh===panels||mesh===glow||!mesh.geometry?.attributes.position)continue
      if(!mesh.isInstancedMesh){obstacles.push(mesh);continue}
      for(let index=0;index<mesh.count;index++){
        mesh.getMatrixAt(index,base)
        base.premultiply(mesh.matrixWorld)
        if(point.distanceToSquared(mount.setFromMatrixPosition(base))>90**2)continue
        const copy=new Mesh(mesh.geometry,mesh.material)
        copy.matrixWorld.copy(base);copy.name=mesh.name
        obstacles.push(copy)
      }
    }
    normal.set(0,0,1).transformDirection(pose)
    for(const lead of [25,45,65])for(const offset of [-3,0,3])for(const height of [.78,1.22]){
      const row=path.get(Math.round((station-lead)/path.step))
      ray.ray.origin.set(row.x+offset*row.rx,row.y-offset*row.bank+height,row.z+offset*row.rz)
      ray.ray.direction.subVectors(point,ray.ray.origin).normalize()
      ray.far=ray.ray.origin.distanceTo(point)-.025
      angle=Math.max(angle,normal.angleTo(ray.ray.direction.clone().negate())*180/Math.PI)
      const hit=ray.intersectObjects(obstacles,false)[0]
      if(hit&&blocked++<3)console.log({id,station,lead,offset,height,name:hit.object.name,vertices:hit.object.geometry.attributes.position.count})
      views++
    }
  }
  console.log({id,quality,wet,views,blocked,worst,margin,angle})
  assert.ok(worst<.0003&&margin>3&&angle<35&&blocked===0)
  if(details){
    sim.x+=15000
    scene.userData.update(sim)
    assert.equal(details.visible,false)
    assert.equal(details.count,0)
  }
  scene.userData.dispose?.()
}
