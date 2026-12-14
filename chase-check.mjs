import assert from 'node:assert/strict'
import {tracks,route} from './catalog.js'
import {chaseLimit,chaseDistance} from './chase-camera.js'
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
