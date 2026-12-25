import assert from 'node:assert/strict'
import {Matrix4,Raycaster,Vector3} from 'three'
import {cars,route,tracks} from '../catalog.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
globalThis.document={createElement:()=>{
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
    getImageData:(east,south,width,height)=>blank(width,height),measureText:()=>({width:21})},
    {get:(target,key)=>target[key]??noop})
  return {getContext:()=>context}
}}
const {racetrack}=await import('../world.js')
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
      // world.js vergeLight() now reprojects every turf UV in world space, so
      // recognise the outer bank by the slope of its first quad instead.
      const expected=Math.hypot(44-path.track.width-5.52,3.751),{position}=mesh.geometry.attributes
      const slope=Math.hypot(position.getX(1)-position.getX(0),position.getY(1)-position.getY(0),position.getZ(1)-position.getZ(0))
      if(position.count>=4&&Math.abs(slope-expected)<.001)surface.push(mesh)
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
  const pool=scene.getObjectByName('rescue-light-pool'),shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>'}
  assert.equal(!!pool,wet&&quality>.8)
  if(pool){
    pool.material.onBeforeCompile(shader)
    const {position}=pool.geometry.attributes
    for(let index=0;index<position.count;index++){
      assert.ok(Math.abs(position.getX(index))<1.57&&Math.abs(position.getZ(index))<3.235)
      assert.ok(Math.abs(position.getY(index)-.026)<.0001)
    }
  }
  assert.equal(!!glow,wet&&quality>.8)
  if(glow)assert.equal(glow.instanceMatrix,lights.instanceMatrix)
  const platforms=scene.children.filter(mesh=>mesh.name==='media-tower'||mesh.name==='media-platform')
  const feet=scene.getObjectByName('media-footings'),people=scene.getObjectByName('media-photographers'),mounts=scene.getObjectByName('media-monopods')
  assert.ok(platforms.length&&feet&&people&&mounts)
  const pads=[]
  for(let slot=0;slot<feet.count;slot++){
    feet.getMatrixAt(slot,support)
    const width=new Vector3().setFromMatrixColumn(support,0).length()
    if(Math.abs(width-.228)<.00001||Math.abs(width-.52)<.00001)pads.push(support.clone())
  }
  let checkedFeet=0,views=0
  for(const mesh of platforms)for(let slot=0;slot<mesh.count;slot++){
    const tower=mesh.name==='media-tower'
    mesh.getMatrixAt(slot,base)
    for(const side of [-1,1])for(const end of [-1,1]){
      point.set(side*(tower?1.32:.616),0,end*(tower?1.27:.6)).applyMatrix4(base)
      const pad=pads.find(item=>Math.hypot(item.elements[12]-point.x,item.elements[14]-point.z)<.001)
      assert.ok(pad,`${id} ${mesh.name} ${slot} ${side} ${end} missing pad`)
      for(const across of [-.5,.5])for(const along of [-.5,.5]){
        point.set(across,.5,along).applyMatrix4(pad)
        cast.ray.origin.copy(point);cast.ray.origin.y+=.5
        const hit=cast.intersectObjects(surface,false)[0]
        assert.ok(hit&&hit.distance>.499&&hit.distance<.501+pad.elements[5],`${id} ${mesh.name} footing height ${hit?.distance}`)
      }
      checkedFeet++
    }
    const local=base.clone().invert()
    point.setFromMatrixPosition(base)
    let nearest=Infinity,index
    path.points.forEach((road,station)=>{
      const gap=point.distanceToSquared(road)
      if(gap<nearest){nearest=gap;index=station}
    })
    for(const offset of [-12,0,12]){
      const road=path.get(index+offset)
      const sim={path,settings,car:cars[15],index:index+offset,progress:(index+offset)*path.step,x:road.x,y:road.y,z:road.z,road,yaw:road.yaw,side:0,speed:22,impact:0,clock:4+offset*.15}
      scene.userData.update(sim)
      assert.ok(people.visible&&mounts.visible&&people.count===mounts.count)
      assert.ok(feet.visible&&feet.count>=16)
      if(!offset){
        function nearby(){
          const blocks=[]
          for(let part=0;part<feet.count;part++){
            feet.getMatrixAt(part,support)
            const [east,,south]=support.elements.slice(12)
            if(Math.hypot(east-road.x,south-road.z)<180)blocks.push(...support.elements,...feet.instanceColor.array.slice(part*3,part*3+3))
          }
          assert.ok(blocks.length>=16*19)
          return blocks
        }
        const before=nearby()
        sim.x+=20000;sim.clock+=.1;scene.userData.update(sim)
        assert.ok(!feet.visible&&feet.count===0)
        sim.x=road.x;sim.clock+=.1;scene.userData.update(sim)
        assert.ok(feet.visible&&feet.count>=16)
        assert.deepEqual(nearby(),before)
      }
      let onDeck=0
      for(let person=0;person<people.count;person++){
        people.getMatrixAt(person,base);mounts.getMatrixAt(person,support)
        const head=new Vector3(0,1.443,.417).applyMatrix4(base)
        const tip=new Vector3(0,1,0).applyMatrix4(support)
        assert.ok(head.distanceTo(tip)<.001)
        const foot=point.setFromMatrixPosition(support).applyMatrix4(local)
        if(Math.hypot(foot.x,foot.z)>2.5)continue
        const expected=tower?(foot.x<0?[-.41,4.35,.987]:[.49,4.35,.557]):[0,.752,.417]
        assert.ok(foot.distanceTo(new Vector3(...expected))<.001)
        head.applyMatrix4(local)
        if(tower)assert.ok(Math.abs(head.x)<1.24&&Math.abs(head.z)<1.2)
        else assert.ok(Math.abs(head.x)<.61&&head.z>-.16)
        onDeck++
      }
      assert.equal(onDeck,tower?2:1)
      views++
    }
    const detailed=mesh.geometry,road=path.get(index)
    const sim={path,settings,car:cars[15],index,progress:index*path.step,x:road.x+450,y:road.y,z:road.z,road,yaw:road.yaw,side:0,speed:22,impact:0,clock:8}
    scene.userData.update(sim)
    assert.notEqual(mesh.geometry,detailed)
    mesh.geometry.computeBoundingBox()
    assert.ok(mesh.geometry.boundingBox.min.y<-1.4)
    sim.x=road.x;sim.clock+=.2;scene.userData.update(sim)
    assert.equal(mesh.geometry,detailed)
  }
  assert.equal(checkedFeet,pads.length)
  console.log({id,checkedFeet,views,cameraVertices:people.geometry.attributes.position.count})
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
    const glass=van.geometry.attributes.rescueGlass,finish=van.material
    assert.equal(!!glass,quality>.8)
    if(glass){
      assert.equal(glass.count,van.geometry.attributes.position.count)
      assert.equal(glass.array.filter(weight=>weight===255).length,143)
      assert.equal(glass.array.filter(weight=>weight===221).length,48)
      assert.equal(glass.array.filter(weight=>weight===217).length,48)
      assert.equal(finish.customProgramCacheKey(),wet?'rescue-van-wet':'rescue-van-clear')
    }
    assert.ok(!lights.visible&&!glow?.visible&&!pool?.visible)
    for(const side of [-1,1]){
      sim.impact=.68;sim.clock=side<0?.02:.14;scene.userData.update(sim)
      assert.equal(lights.count,3)
      assert.ok(lights.visible)
      if(glow)assert.ok(glow.visible&&glow.count===3)
      if(pool){
        assert.ok(pool.visible&&pool.count===1)
        assert.equal(shader.uniforms.lampSide.value,side)
        pool.getMatrixAt(0,support)
        assert.ok(support.equals(base))
      }
      for(const [serial,offset] of [[0,[side*.541,2.642,.882]],[1,[-side*.451,.99,2.766]],[2,[-side*.761,2.374,-2.774]]]){
        lights.getMatrixAt(serial,support)
        point.setFromMatrixPosition(support).applyMatrix4(inverse)
        assert.ok(point.distanceTo(new Vector3(...offset))<.0006)
      }
    }
    sim.impact=0;sim.clock=.5;sim.x+=175;scene.userData.update(sim)
    assert.ok(lights.visible&&!pool?.visible)
    sim.clock=1;sim.x+=425;scene.userData.update(sim)
    assert.ok(!lights.visible&&!glow?.visible&&!pool?.visible)
    assert.ok(!van.geometry.attributes.rescueGlass)
    if(glass)assert.notEqual(van.material,finish)
    sim.clock=2;sim.x=road.x;scene.userData.update(sim)
    assert.equal(van.geometry.attributes.rescueGlass,glass)
    assert.equal(van.material,finish)
    assert.ok(lights.visible)
    sim.clock=13;scene.userData.update(sim)
    assert.ok(!lights.visible&&!glow?.visible)
  }
  scene.userData.dispose?.()
}
if(!sites.length)assert.ok(extensions>0)
