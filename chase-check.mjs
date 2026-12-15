import assert from 'node:assert/strict'
import {tracks,route} from './catalog.js'
import {chaseLimit,chaseDistance,photoClearance} from './chase-camera.js'
import {PerspectiveCamera,Vector3} from 'three'
import {railInset} from './surface.js'

const straight={step:3,get:index=>({x:0,z:-3*index,rx:1,rz:0,width:6,railInsetLeft:2,railInsetRight:4})}
for(const side of [-1,1]){
  const offset=side<0?9.52:7.52
  const position={x:side*(offset-2),z:.25}
  assert.ok(Math.abs(chaseLimit(straight,0,position,-side,0,6.85)-(2-.41-.15))<1e-8)
  assert.equal(chaseLimit(straight,0,position,0,-1,6.85),6.85)
  assert.equal(chaseLimit(straight,0,position,side,0,6.85),6.85)
}
assert.equal(chaseDistance(6.85,1.55,0),1.55)
const photo=new PerspectiveCamera(32,16/9,.06,2600)
for(const side of [-1,1]){
  const center=new Vector3(side*(side<0?7.52:5.52),.7,.25)
  const sim={index:0,path:straight,x:center.x,y:0,z:center.z}
  photo.position.copy(center).add(new Vector3(side*8,1,0))
  photoClearance(sim,photo,center)
  assert.ok(Math.abs(photo.position.x-center.x)<1.45&&photo.position.y>8)
  assert.ok(Math.abs(photo.position.distanceTo(center)-Math.sqrt(65))<1e-8)
  const clear=center.clone().add(new Vector3(-side*4,1,0))
  photo.position.copy(clear)
  photoClearance(sim,photo,center)
  assert.ok(photo.position.equals(clear))
  assert.equal(photo.fov,32)
}
const ridge={step:1,track:{id:'US8',length:800,width:6},get:index=>({x:0,y:Math.max(0,1.25-Math.abs(Math.abs(index)-6)*.25),z:-index,rx:1,rz:0,bank:0,width:6})}
const ridgeSim={index:0,progress:0,path:ridge,road:ridge.get(0),x:0,y:0,z:0,side:0}
const subject=new Vector3(0,.65,0)
for(const direction of [-1,1]){
  for(const rise of [0,.2]){
    photo.position.set(0,.95,12*direction)
    const arm=photo.position.distanceTo(subject)
    photoClearance(ridgeSim,photo,subject,{surfaceHeight:(row,east,south,base)=>base+rise})
    const slope=(photo.position.y-subject.y)/Math.abs(photo.position.z)
    assert.ok(subject.y+6*slope>=1.25+rise+.05)
    assert.ok(Math.abs(photo.position.distanceTo(subject)-arm)<1e-8)
    assert.equal(photo.fov,32)
  }
  const clear=new Vector3(0,3,12*direction)
  photo.position.copy(clear)
  photoClearance(ridgeSim,photo,subject)
  assert.ok(photo.position.equals(clear))
}
const tunnel=route(tracks.find(track=>track.id==='MC'))
const station=Math.round(1695/tunnel.step),road=tunnel.get(station)
const center=new Vector3(road.x,road.y+.7,road.z)
photo.position.copy(center).add(new Vector3(0,14,0))
photoClearance({index:station,progress:1695,path:tunnel,road,side:0,x:road.x,y:road.y,z:road.z},photo,center)
assert.ok(photo.position.y>road.y+2&&photo.position.y<road.y+7.5)
assert.ok(photo.fov>32&&photo.fov<=105)
for(const frequency of [30,60,120]){
  let back=1.55
  for(let frame=0;frame<frequency;frame++){
    const next=chaseDistance(back,6.85,1/frequency)
    assert.ok(next>=back&&next<=back+9/frequency+1e-8)
    back=next
  }
  assert.ok(Math.abs(back-(6.85-1.8*Math.exp(-5*(1-3.5/9))))<1e-8)
}
let cases=0
for(const track of tracks){
  const path=route(track)
  for(let index=0;index<path.count;index+=7){
    const point=path.get(index)
    for(const side of [-1,1]){
      const lateral=side*(point.width+5.52-railInset(point,side)-2.6)
      const position={x:point.x+point.rx*lateral,z:point.z+point.rz*lateral}
      for(const length of [6.85,10.5]){
        const limit=chaseLimit(path,index,position,-side*point.rx,-side*point.rz,length)
        assert.ok(limit>=0&&limit<=2.041,`${track.id} ${index} ${side} ${limit}`)
        cases++
      }
    }
  }
}
console.log(cases,'wall approaches across',tracks.length,'tracks')
