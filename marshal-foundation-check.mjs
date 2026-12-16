import assert from 'node:assert/strict'
import {Matrix4,Raycaster,Vector3} from 'three'
import {cars,route,tracks} from './catalog.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
globalThis.document={createElement:()=>{
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
    getImageData:(east,south,width,height)=>blank(width,height),measureText:()=>({width:21})},
    {get:(target,key)=>target[key]??noop})
  return {getContext:()=>context}
}}
const {racetrack}=await import('./world.js')
const wet=process.argv.includes('--wet'),quality=process.argv.includes('--low')?.8:2
const cast=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,32)
const base=new Matrix4(),support=new Matrix4(),point=new Vector3()
const sites=process.argv.slice(2).filter(value=>!value.startsWith('--'))
let extensions=0
for(const id of sites.length?sites:['US5','US9','BE','IT','GB','JP']){
  const path=route(tracks.find(track=>track.id===id)),settings={quality,wet,race:false},scene=racetrack(path,settings)
  scene.updateMatrixWorld(true)
  const surface=[],posts=[],vans=[]
  scene.traverse(mesh=>{
    if(mesh.name==='terrain-tile'||mesh.name.includes('-bank-'))surface.push(mesh)
    else if((id==='JP'||id==='GB')&&!mesh.isInstancedMesh&&mesh.geometry?.attributes.uv){
      const expected=Math.hypot(44-path.track.width-5.52,3.751)/10
      if(Math.abs(mesh.geometry.attributes.uv.getX(1)-expected)<.00001)surface.push(mesh)
    }
    if(mesh.name==='marshal-posts')posts.push(mesh)
    if(mesh.name==='rescue-vans')vans.push(mesh)
  })
  assert.ok(surface.length&&posts.length&&vans.length)
  if(id==='JP'||id==='GB')assert.ok(surface.filter(mesh=>mesh.name!=='terrain-tile').length>=2)
  assert.equal(scene.userData.fitWoodlandRoots,undefined)
  for(const [name,meshes,width,length,top,depth] of [['marshal',posts,1.65,1.155,.6,.6495],['rescue',vans,1.57,3.234,.76,.805]]){
    const foundations=scene.getObjectByName(name+'-foundations'),bases=new Map()
    for(let slot=0;slot<(foundations?.count??0);slot++){
      foundations.getMatrixAt(slot,support)
      const key=[support.elements[12],support.elements[14]].join(',')
      bases.set(key,support.clone())
    }
    let checked=0,stations=0,worst=-Infinity,prior=-Infinity
    for(const mesh of meshes)for(let slot=0;slot<mesh.count;slot++){
      stations++
      mesh.getMatrixAt(slot,base)
      const key=[base.elements[12],base.elements[14]].join(',')
      assert.equal(base.elements[5],1)
      const footing=bases.get(key)
      let bottom=base.elements[13]-depth
      if(footing){
        assert.ok(Math.abs(footing.elements[13]+footing.elements[5]*.5-base.elements[13]+top)<.0001)
        bottom=footing.elements[13]-footing.elements[5]*.5
        bases.delete(key)
        extensions++
      }
      for(let serial=0;serial<48;serial++){
        const edge=Math.floor(serial/12),fraction=(serial%12)/6-1
        point.set(width*(edge%2?fraction:edge-1),0,length*(edge%2?edge-2:fraction)).applyMatrix4(base)
        cast.ray.origin.copy(point);cast.ray.origin.y+=4
        const [hit]=cast.intersectObjects(surface,false)
        assert.ok(hit,`${id} ${name} ${stations} sample ${serial} has no ground`)
        prior=Math.max(prior,point.y-depth-hit.point.y)
        worst=Math.max(worst,bottom-hit.point.y)
        checked++
      }
    }
    console.log({id,name,quality,wet,stations,checked,extended:foundations?.count??0,prior,worst})
    assert.equal(bases.size,0)
    assert.ok(worst<.001)
  }
  const lights=scene.getObjectByName('rescue-lights'),glow=scene.getObjectByName('rescue-light-glow')
  assert.equal(!!glow,wet&&quality>.8)
  if(glow)assert.equal(glow.instanceMatrix,lights.instanceMatrix)
  for(const van of vans)for(let slot=0;slot<van.count;slot++){
    van.getMatrixAt(slot,base)
    point.setFromMatrixPosition(base)
    let nearest=Infinity,index
    path.points.forEach((road,station)=>{
      const gap=point.distanceToSquared(road)
      if(gap<nearest){nearest=gap;index=station}
    })
    const road=path.get(index),inverse=base.clone().invert()
    const sim={path,settings,car:cars[15],index,progress:index*path.step,x:road.x,y:road.y,z:road.z,road,yaw:road.yaw,side:0,speed:22,impact:0,clock:0}
    scene.userData.resetTrackSignal(sim);scene.userData.update(sim)
    assert.ok(!lights.visible&&!glow?.visible)
    for(const side of [-1,1]){
      sim.impact=.68;sim.clock=side<0?.02:.14;scene.userData.update(sim)
      assert.equal(lights.count,3)
      assert.ok(lights.visible)
      if(glow)assert.ok(glow.visible&&glow.count===3)
      for(const [serial,offset] of [[0,[side*.541,2.642,.882]],[1,[-side*.451,.99,2.766]],[2,[-side*.761,2.374,-2.774]]]){
        lights.getMatrixAt(serial,support)
        point.setFromMatrixPosition(support).applyMatrix4(inverse)
        assert.ok(point.distanceTo(new Vector3(...offset))<.0006)
      }
    }
    sim.impact=0;sim.clock=1;sim.x+=600;scene.userData.update(sim)
    assert.ok(!lights.visible&&!glow?.visible)
    sim.clock=2;sim.x=road.x;scene.userData.update(sim)
    assert.ok(lights.visible)
    sim.clock=13;scene.userData.update(sim)
    assert.ok(!lights.visible&&!glow?.visible)
  }
  scene.userData.dispose?.()
}
if(!sites.length)assert.ok(extensions>0)
