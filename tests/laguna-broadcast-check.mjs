import assert from 'node:assert/strict'
import test from 'node:test'
import {approachYaw,broadcastCamera} from '../laguna-broadcast.js'
import {detachedStructure} from '../circuit-structures.js'
import {MeshStandardMaterial,Raycaster,Vector3} from 'three'

test('the camera points upstream, following the local approach through a bend',()=>{
  const path={step:2,get:i=>({x:0,z:-i*2})}
  for(const side of [-1,1]){
    const base={x:side*18,z:-300,yaw:0}
    const yaw=approachYaw(path,300,base,side)
    assert.ok(Math.abs(yaw-Math.atan2(-side*17.2,71.71))<1e-7)
    assert.equal(approachYaw(path,300,{...base,x:side*120},side),-side*.45)
    assert.equal(approachYaw(path,300,{...base,x:-side*120},side),side*.38)
    for(const angle of [yaw,-side*.45,side*.38]){
      const x=-side*.8,mesh=detachedStructure(true,new MeshStandardMaterial(),kit=>broadcastCamera(kit,x,0,angle))
      mesh.geometry.computeBoundingBox()
      const {min,max}=mesh.geometry.boundingBox
      assert.ok(min.x>-1.5&&max.x<1.5&&max.z<1.73&&min.z>-.96)
      const forward=new Vector3(Math.sin(angle),0,Math.cos(angle))
      const origin=new Vector3(x,1.51,.29).addScaledVector(forward,1.48)
      const lens=new Raycaster(origin,forward.negate(),0,.7).intersectObject(mesh)[0]
      assert.ok(Math.abs(lens.distance-(1.48-1.189+.29))<.001)
      mesh.geometry.dispose();mesh.material.dispose()
    }
  }
})

test('Laguna broadcast gear and operator stay on the platform and leave stair access clear',()=>{
  const floor=3.42
  for(const detail of [true,false])for(const side of [-1,1]){
    const x=-side*.8
    const mesh=detachedStructure(detail,new MeshStandardMaterial(),kit=>broadcastCamera(kit,x,floor))
    const {geometry}=mesh
    geometry.computeBoundingBox()
    const {min,max}=geometry.boundingBox
    assert.ok(Math.abs(min.y-floor)<.001&&max.y<floor+2.39)
    assert.ok(min.x>-1.5&&max.x<1.5&&max.z<1.73&&min.z>-.96)
    const down=(u,v)=>new Raycaster(new Vector3(x+u,floor+.03,v),new Vector3(0,-1,0),0,.05)
    for(const [u,v] of [[-.4,.16],[.4,.16],[0,.92],[-.139,-.661],[.139,-.367]]){
      const ray=down(u,v)
      ray.ray.origin.y=floor-.025
      ray.ray.direction.y=1
      assert.ok(ray.intersectObject(mesh).length,'a foot or tripod pad sits on the deck')
    }
    const lens=new Raycaster(new Vector3(x,floor+1.51,1.67),new Vector3(0,0,-1),0,.65)
    assert.ok(Math.abs(lens.intersectObject(mesh)[0].point.z-1.189)<.001)
    geometry.dispose();mesh.material.dispose()
  }
})
