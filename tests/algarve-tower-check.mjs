import assert from 'node:assert/strict'
import {algarveTower,algarveTowerFootingRadius} from '../algarve-tower.js'

function geometry(detail){
  const faces=[],beams=[]
  algarveTower({detail,face:(points,color)=>faces.push({points,color}),
    beam:(a,b,size)=>beams.push({a,b,size}),box:()=>{}},{ground:()=>0})
  return {faces,beams}
}
const close=(a,b)=>Math.abs(a-b)<1e-6
const radius=([x,,z])=>Math.hypot(x,z)
for(const detail of [false,true]){
  const {faces,beams}=geometry(detail)
  const doors=faces.filter(f=>f.color===0x285163)
  assert.equal(doors.length,8)
  for(const {points} of doors){
    assert(close(points[0][1],.22))
    assert(close(points[1][1],.22+2.43))
    assert(points.every(p=>radius(p)<algarveTowerFootingRadius))
  }
  assert.equal(beams.filter(b=>b.size===.105).length,12)
  assert.equal(faces.filter(f=>f.color===0x70868b).length,detail?96:0)
  const floor=.22+3.16*4+.3
  const decking=faces.filter(({points})=>points.every(point=>close(point[1],floor+.042)))
  assert.equal(decking.length,detail?48:24)
  for(const side of [-1,1]){
    let area=0
    for(const {points} of decking){
      if(Math.sign(points[0][0])!==side)continue
      for(let i=0;i<points.length;i++){
        const [x,,z]=points[i],[u,,v]=points[(i+1)%points.length]
        area+=(z*u-x*v)/2
      }
    }
    assert(Math.abs(area-149)<.6,'terrace area and face orientation')
  }
  const parasols=beams.filter(({size})=>size===.056)
  assert.equal(parasols.length,6)
  const tableTops=faces.filter(({points:p})=>p.length>4 && p.every(q=>close(q[1],floor+.042+.77)))
  assert.equal(tableTops.length,12)
  for(const {points} of tableTops){
    const center=points.reduce(([x,z],[u,,v])=>[x+u/points.length,z+v/points.length],[0,0])
    const sides=faces.filter(f=>f.points.length===4&&points.includes(f.points[3]))
    assert.equal(sides.length,points.length)
    for(const {points:[a,b,c]} of sides){
      const nx=-(b[2]-a[2])*(c[1]-a[1]),nz=(b[0]-a[0])*(c[1]-a[1])
      assert(nx*(a[0]-center[0])+nz*(a[2]-center[1])>0,'table trim faces outward')
    }
  }
  const roof=.22+3.16*5
  for(const {points} of faces.filter(f=>f.color===0xd4c2a2||f.color===0xdcd8cd)){
    assert(points.every(p=>p[1]<roof && radius(p)<21.78*23.35/22.16))
  }
  const supports=beams.filter(b=>b.size===.15)
  assert.equal(supports.length,detail?3*16*4:0)
  for(const {a,b} of supports){
    assert(close(radius(a),(21.78-.68)*23.35/22.16))
    assert(close(a[1],b[1]))
  }
  const pans=faces.filter(({points:p})=>p.length===4 && p.every(q=>close(q[1],p[0][1])) &&
    [0,1,2].some(i=>close(p[0][1],.22+3.16*(i+1)+.3+.42)))
  assert.equal(pans.length,detail?3*16*4*3:0)
  for(const {points:[a,b,c]} of pans){
    const up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])
    assert(up>0,'seat pan must face up')
    assert(radius(c)>radius(a),'front edge faces track')
  }
}
