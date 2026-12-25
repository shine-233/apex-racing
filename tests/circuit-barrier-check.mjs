import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {cars,route,tracks} from '../catalog.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height)}, {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('../world.js')
// Compare a normal draw with a forced traversal, including manually placed
// track signs on first use and decals attached during a collision.
function checkWorldTransforms(scene){
  scene.updateMatrixWorld()
  const poses=new Map()
  scene.traverse(node=>poses.set(node,node.matrixWorld.clone()))
  scene.updateMatrixWorld(true)
  for(const [node,pose] of poses)assert.ok(pose.equals(node.matrixWorld),node.name||node.type)
}
for(const [id,circuit,turns] of [['JP','suzuka',[2,5,8,11,14,17]],['GB','silverstone',[2,5,11,14,17]]]){
  const path=route(tracks.find(track=>track.id===id))
  for(const quality of [1,2])for(const wet of [false,true]){
    const settings={quality,wet,race:false},scene=racetrack(path,settings)
    assert.equal(scene.matrixAutoUpdate,false)
    assert.equal(scene.matrixWorldAutoUpdate,true)
    checkWorldTransforms(scene)
    const walls=scene.children.filter(mesh=>mesh.name===circuit+'-tire-wall')
    let columns=0,impacts=0
    for(const wall of walls){
      columns+=wall.count
      assert.equal(wall.material.bumpMap,wall.material.roughnessMap)
      assert.equal(wall.material.bumpMap.image.width,512)
      assert.equal(wall.material.bumpScale,wet?.008:.013)
    }
    const signs=scene.getObjectByName(circuit+'-corner-board')
    const faces=scene.getObjectByName('trackside-sign-faces').geometry.attributes
    const pose=new Matrix4(),rest=new Matrix4(),center=new Vector3(),point=new Vector3()
    assert.ok(signs.count>5)
    for(let slot=0;slot<signs.count;slot++){
      signs.getMatrixAt(slot,rest)
      center.setFromMatrixPosition(rest)
      const corner=new Vector3(-1.634,1.442,.053).applyMatrix4(rest)
      let start=-1,index,nearest=Infinity
      for(let vertex=0;vertex<faces.position.count;vertex+=4){
        if(point.fromBufferAttribute(faces.position,vertex).distanceTo(corner)<.0004)start=vertex
      }
      assert.ok(start>=0)
      path.points.forEach((road,station)=>{
        const gap=center.distanceToSquared(road)
        if(gap<nearest){nearest=gap;index=station}
      })
      const road=path.get(index),side=(center.x-road.x)*road.rx+(center.z-road.z)*road.rz
      const sim={path,settings,car:cars[15],road,index,progress:index*path.step,x:center.x,y:center.y,z:center.z,yaw:road.yaw,
        damage:{total:0},side,speed:42,lat:0,clock:0,time:0,impact:0}
      for(const speed of [-24,42]){
        Object.assign(sim,{speed,clock:0,side,x:center.x,z:center.z})
        scene.userData.resetTrackSignal(sim);scene.userData.update(sim)
        sim.clock=.04;scene.userData.update(sim);signs.getMatrixAt(slot,pose)
        assert.ok(pose.elements[5]<.7)
        const relative=rest.clone().invert().multiply(pose)
        assert.equal(Math.sign(relative.elements[6]),-Math.sign(speed))
        for(let vertex=0;vertex<4;vertex++){
          const expected=new Vector3(((vertex&1)-.5)*3.268,1.845+((vertex>>1)-.5)*.806,.053).applyMatrix4(pose)
          assert.ok(point.fromBufferAttribute(faces.position,start+vertex).distanceTo(expected)<.0005)
          assert.ok(point.fromBufferAttribute(faces.normal,start+vertex).distanceTo(new Vector3().setFromMatrixColumn(pose,2))<.00001)
        }
        if(speed<0){
          Object.assign(sim,{side:0,x:road.x,z:road.z})
          for(let tick=0;tick<76;tick++){sim.clock+=.04;scene.userData.update(sim)}
        }else{
          scene.userData.resetTrackSignal(sim);scene.userData.update(sim)
        }
        signs.getMatrixAt(slot,pose)
        assert.ok(rest.equals(pose))
        assert.ok(point.fromBufferAttribute(faces.position,start).distanceTo(corner)<.0004)
      }
    }
    for(const turn of turns){
      const corner=path.track.landmarks[turn-1],side=corner.direction==='R'?-1:1
      const progress=corner.distance-14.34,index=Math.round(progress/path.step),road=path.get(index)
      const sim={path,settings,car:cars[15],road,index,progress,x:road.x,y:road.y,z:road.z,yaw:road.yaw,
        damage:{total:0},side:side*(road.width+3.67),speed:41,lat:side*6,clock:0,time:0,impact:0}
      scene.userData.resetTrackSignal(sim)
      scene.userData.update(sim)
      const target=new Vector3(road.x+side*road.rx*(road.width+4.948),road.y,road.z+side*road.rz*(road.width+4.948))
      let distance=Infinity,wall,slot
      const matrix=new Matrix4(),point=new Vector3()
      for(const mesh of walls)for(let instance=0;instance<mesh.count;instance++){
        mesh.getMatrixAt(instance,matrix)
        const gap=point.setFromMatrixPosition(matrix).distanceTo(target)
        if(gap<distance){distance=gap;wall=mesh;slot=instance}
      }
      assert.ok(distance<1.2,`${id} T${turn} nearest tire ${distance}`)
      const geometry=wall.geometry,material=wall.material,before=new Set(scene.children)
      const base=wall.instanceMatrix.array.slice()
      const changed=()=>wall.instanceMatrix.array.some((value,index)=>base[index]!==value)
      sim.clock=.16;sim.impact=.8
      sim.damage.contact={wall:true,serial:1,clock:sim.clock,speed:8,forward:0,right:side,pose:{wallStation:progress,side}}
      scene.userData.update(sim)
      const marks=scene.children.filter(mesh=>!before.has(mesh)&&mesh.geometry?.attributes.position?.count&&mesh.material?.transparent)
      assert.ok(marks.length)
      const visible=()=>marks.some(mesh=>mesh.visible&&mesh.geometry.attributes.position.count>0)
      assert.ok(visible())
      sim.clock=.22;scene.userData.update(sim)
      assert.ok(changed(),`${id} T${turn} did not compress`)
      checkWorldTransforms(scene)
      wall.getMatrixAt(slot,matrix)
      assert.ok(new Vector3().setFromMatrixColumn(matrix,2).length()<.99)
      function advance(offset){
        sim.x=wall.boundingSphere.center.x+wall.boundingSphere.radius+offset
        sim.z=wall.boundingSphere.center.z
        sim.clock+=1
        scene.userData.update(sim)
      }
      advance(quality===2?131:97)
      const middle=wall.geometry
      assert.ok(!changed()&&visible())
      assert.notEqual(middle,geometry)
      assert.equal(wall.material,material)
      advance(255)
      assert.notEqual(wall.geometry,middle)
      assert.ok(!wall.material.bumpMap&&visible())
      advance(990)
      assert.ok(!visible())
      advance(0)
      assert.equal(wall.geometry,geometry)
      assert.equal(wall.material,material)
      assert.ok(visible())
      scene.userData.resetTrackSignal(sim)
      scene.userData.update(sim)
      assert.ok(marks.every(mark=>!mark.parent))
      impacts++
    }
    console.log({id,quality,wet,columns,impacts,signs:signs.count})
    scene.userData.dispose?.()
  }
}
