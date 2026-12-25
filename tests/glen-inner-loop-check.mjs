import assert from 'node:assert/strict'
import {Matrix4,Raycaster,Scene,Texture,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {railInset,roadHeight} from '../surface.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21})},{get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {trackside}=await import('../trackside.js')
const path=route(tracks.find(track=>track.id==='US5'))
const entry=path.track.landmarks.find(mark=>mark.turn==='4A').entry
const turnTen=path.track.landmarks.find(mark=>mark.turn===10).entry
const pose=new Matrix4(),ray=new Raycaster(),normal=new Vector3(),center=new Vector3()
const boards=Array.from({length:5},()=>new Texture())
for(const quality of [.8,2])for(const wet of [false,true]){
  const scene=new Scene()
  trackside(scene,path,{quality,wet},boards)
  const headers=scene.children.filter(mesh=>mesh.name==='glen-board-header')
  const frames=scene.children.filter(mesh=>mesh.name==='braking-board-frames')
  assert.equal(headers.length,1)
  const [header]=headers
  assert.equal(header.count,6)
  const right=new Set(),bases=new Set()
  for(let slot=0;slot<header.count;slot++){
    header.getMatrixAt(slot,pose)
    right.add(pose.elements.join(','))
  }
  for(const frame of frames)for(let slot=0;slot<frame.count;slot++){
    frame.getMatrixAt(slot,pose)
    bases.add(pose.elements.join(','))
  }
  const faces=boards.map(board=>scene.children.find(mesh=>mesh.material?.map===board))
  const lamps=scene.children.filter(mesh=>mesh.geometry?.name==='glen-lamp-head')
  const obstacles=[...frames,...headers,...faces,...lamps]
  const lampPose=new Matrix4(),head=new Vector3()
  let count=0,worst=0,views=0,angle=0,gap=Infinity
  for(const [order,face] of faces.entries()){
    const anchor=(row,side)=>{
      const edge=side*(row.width+5.52-railInset(row,side))
      return new Vector3(row.x+row.rx*edge,roadHeight(row,edge,path.track.width+5.52)+.921,row.z+row.rz*edge)
    }
    const sides=new Set()
    for(let slot=0;slot<face.count;slot++){
      face.getMatrixAt(slot,pose)
      if(pose.elements[5]===1)continue
      const underLamp=pose.elements[5]===Math.fround(.635)
      const station=(underLamp?turnTen:entry)-30.48*(order+1),index=Math.floor(station/path.step)
      if(!underLamp)assert.equal(pose.elements[5],Math.fround(.74))
      const key=pose.elements.join(',')
      assert.ok(bases.has(key))
      const side=right.delete(key)?1:-1
      sides.add(side);count++
      const target=anchor(path.get(index),side).lerp(anchor(path.get(index+1),side),station/path.step-index)
      const pivot=new Vector3(side*1.035,-.121,-.131).applyMatrix4(pose)
      worst=Math.max(worst,pivot.distanceTo(target))
      center.set(0,.63,0).applyMatrix4(pose)
      if(underLamp){
        assert.equal(order,0)
        assert.equal(side,1)
        header.geometry.computeBoundingBox()
        const top=header.geometry.boundingBox.clone().applyMatrix4(pose).max.y
        for(const lamp of lamps)for(let instance=0;instance<lamp.count;instance++){
          lamp.getMatrixAt(instance,lampPose)
          head.set(0,2.383,0).applyMatrix4(lampPose)
          if(Math.hypot(head.x-center.x,head.z-center.z)<.12)gap=Math.min(gap,head.y-top)
        }
      }
      normal.set(0,0,1).transformDirection(pose)
      for(const distance of [30,50,75])for(const lateral of [-3,0,3]){
        const road=path.get(Math.round((station-distance)/path.step))
        ray.ray.origin.set(road.x+lateral*road.rx,road.y+1.05-lateral*road.bank,road.z+lateral*road.rz)
        ray.ray.direction.subVectors(center,ray.ray.origin).normalize()
        ray.far=ray.ray.origin.distanceTo(center)-.04
        angle=Math.max(angle,normal.angleTo(ray.ray.direction.clone().negate())*180/Math.PI)
        assert.equal(ray.intersectObjects(obstacles,false).length,0)
        views++
      }
    }
    assert.equal(sides.size,2)
  }
  assert.equal(right.size,0)
  assert.ok(count===11&&views===99&&worst<.0002&&angle<25)
  assert.ok(gap>.02&&gap<.06)
  const triangles=header.count*header.geometry.index.count/3
  assert.ok(triangles<3840)
  console.log({quality,wet,count,views,angle,worst,triangles,gap})
  scene.userData.dispose?.()
}
