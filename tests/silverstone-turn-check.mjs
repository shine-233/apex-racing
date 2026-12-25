import assert from 'node:assert/strict'
import {Matrix4,Mesh,Raycaster,Vector3} from 'three'
import {route,tracks} from '../catalog.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height)}, {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('../world.js')
const path=route(tracks.find(track=>track.id==='GB'))
const pose=new Matrix4(),base=new Matrix4(),point=new Vector3(),normal=new Vector3(),ray=new Raycaster()
for(const quality of [.8,2])for(const wet of [false,true]){
  const settings={quality,wet,race:false},scene=racetrack(path,settings)
  const references=scene.children.filter(mesh=>mesh.name.startsWith('silverstone-')&&mesh.isInstancedMesh)
  const sim={path,settings,car:{length:4.5,width:1.88},speed:20,clock:0,side:0}
  let views=0,blocked=0,impacts=0,margin=Infinity,angle=0,triangles=0
  for(const [turn,lead,side] of [[6,27,1],[9,31,-1],[16,29,1],[6,0,-1]]){
    const mark=path.track.landmarks[turn-1]
    const name=lead?'silverstone-turn-'+turn:'silverstone-brooklands-bollard'
    const meshes=references.filter(mesh=>mesh.name===name)
    assert.equal(meshes.reduce((sum,mesh)=>sum+mesh.count,0),lead?1:3,name)
    for(const mesh of meshes)for(let slot=0;slot<mesh.count;slot++){
      triangles+=mesh.geometry.index.count/3
      mesh.getMatrixAt(slot,base)
      const location=new Vector3().setFromMatrixPosition(base)
      const target=lead?mark.entry-lead:mark.distance
      let nearest=Infinity,station=0
      for(let index=0;index<path.count;index++){
        const row=path.get(index),distance=Math.hypot(location.x-row.x,location.z-row.z)
        if(distance<nearest){nearest=distance;station=index*path.step}
      }
      assert.ok(Math.abs(station-target)<(lead?6:9))
      const road=path.get(Math.round(station/path.step))
      const offset=(location.x-road.x)*road.rx+(location.z-road.z)*road.rz
      assert.equal(Math.sign(offset),side)
      margin=Math.min(margin,Math.abs(offset)-road.width-(lead?.673:.109))
      Object.assign(sim,{road,progress:station,x:road.x,y:road.y,z:road.z,side:0,yaw:road.yaw,clock:0})
      scene.userData.update(sim);scene.updateMatrixWorld(true)
      if(lead){
        const obstacles=[]
        for(const candidate of scene.children){
          if(!candidate.isMesh||!candidate.visible||candidate===mesh||!candidate.geometry?.attributes.position)continue
          if(!candidate.isInstancedMesh){obstacles.push(candidate);continue}
          for(let index=0;index<candidate.count;index++){
            candidate.getMatrixAt(index,pose)
            if(location.distanceToSquared(point.setFromMatrixPosition(pose))>90**2)continue
            const copy=new Mesh(candidate.geometry,candidate.material)
            copy.matrixWorld.copy(pose);copy.name=candidate.name
            obstacles.push(copy)
          }
        }
        normal.set(0,0,1).transformDirection(base)
        for(const gap of [22,40,60])for(const lateral of [-3,0,3])for(const height of [.78,1.22]){
          const row=path.get(Math.round((station-gap)/path.step))
          ray.ray.origin.set(row.x+lateral*row.rx,row.y+height-lateral*row.bank,row.z+lateral*row.rz)
          point.set(0,.54,.012).applyMatrix4(base)
          ray.ray.direction.subVectors(point,ray.ray.origin).normalize()
          ray.far=ray.ray.origin.distanceTo(point)-.02
          angle=Math.max(angle,normal.angleTo(ray.ray.direction.clone().negate())*180/Math.PI)
          const hit=ray.intersectObjects(obstacles,false)[0]
          if(hit&&blocked++<3)console.log({turn,gap,lateral,height,name:hit.object.name,vertices:hit.object.geometry.attributes.position.count})
          views++
        }
      }
      Object.assign(sim,{x:location.x,y:location.y,z:location.z,side:offset,clock:.04})
      scene.userData.update(sim);mesh.getMatrixAt(slot,pose)
      assert.ok(pose.elements[5]<base.elements[5]-.35)
      Object.assign(sim,{x:road.x,y:road.y,z:road.z,side:0})
      for(let tick=2;tick<72;tick++){sim.clock=tick*.04;scene.userData.update(sim)}
      mesh.getMatrixAt(slot,pose)
      assert.ok(pose.equals(base))
      impacts++
    }
  }
  const posts=scene.children.filter(mesh=>mesh.name==='marshal-posts')
  for(const [station,side] of [[1715,1],[3201,-1],[5278,-1],[5496,-1]]){
    const row=path.get(Math.round(station/path.step))
    let distance=Infinity
    for(const post of posts)for(let slot=0;slot<post.count;slot++){
      post.getMatrixAt(slot,pose);point.setFromMatrixPosition(pose)
      if(((point.x-row.x)*row.rx+(point.z-row.z)*row.rz)*side>0)distance=Math.min(distance,Math.hypot(row.x-point.x,row.z-point.z))
    }
    assert.ok(distance<34,`Post at ${station} is ${distance} m away`)
  }
  console.log({quality,wet,views,blocked,angle,margin,impacts,triangles,batches:references.length})
  assert.ok(views===54&&blocked===0&&angle<25&&margin>1.5&&impacts===6&&triangles<3100)
  scene.userData.dispose?.()
}
