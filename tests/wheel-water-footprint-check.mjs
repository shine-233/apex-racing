import assert from 'node:assert/strict'
import {test} from 'node:test'
import {wetPatchDepth} from '../wheel-water-footprint.js'
import {previewHydro,previewWater,wetGrip} from '../tyres.js'
import {route,tracks} from '../catalog.js'

const wheel={front:true,side:1,contactLength:.22,treadWidth:.295,rollingRadius:.34,load:2600,steer:.33,shoulderBias:0,wear:0}
const path={track:{length:5600}}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const baseAt=(length,x)=>x*x
const depthAt=(route,p,x,y,base=x*x)=>base+2*y*y
const depth=(w,heading=0,preview,base=baseAt)=>wetPatchDepth(path,{},20,3,w,heading,true,base,depthAt,preview)

test('rotated footprint integrates a quadratic depth across length and tread width',()=>{
  for(const heading of [-.9,-.33,0,.85,1.51]){
    const c=Math.cos(heading+wheel.steer),s=Math.sin(heading+wheel.steer)
    const expected=418+wheel.contactLength**2/12*(c*c+2*s*s)+(.84*wheel.treadWidth)**2/12*(s*s+2*c*c)
    close(depth(wheel,heading),expected)
    close(depth(wheel,heading,{}),expected)
  }
  for(const value of [NaN,undefined,0,-1])assert.equal(depth({...wheel,contactLength:value}),418)
})

test('loaded shoulder switches sides with the car and split tread wear affects weighting',()=>{
  const linear=(w,wear=true)=>wetPatchDepth(path,{},20,3,w,-wheel.steer,wear,baseAt,(_,p,x,y)=>y)
  const offset=.84*wheel.treadWidth/Math.sqrt(12)
  for(const side of [-1,1]){
    close(linear({...wheel,side,shoulderBias:1}),3-side*offset)
    close(linear({...wheel,side,shoulderBias:-1}),3+side*offset)
    const worn={...wheel,side,innerWear:.8,outerWear:0}
    assert.ok((linear(worn)-3)*side>0)
    close(linear(worn,false),3)
  }
})

test('one preview caches only distance samples and invalidates changing wheel geometry',()=>{
  let reads=0
  const base=(length,x)=>{reads++;return x*x}
  const preview={},w={...wheel}
  for(let i=0;i<11;i++)close(depth(w,.12,preview,base),depth(w,.12))
  assert.equal(reads,4)
  w.steer+=.22;close(depth(w,.12,preview,base),depth(w,.12));assert.equal(reads,8)
  w.contactLength*=.5;close(depth(w,.12,preview,base),depth(w,.12));assert.equal(reads,12)
  Object.freeze(preview)
  close(depth(w,.12,preview,base),depth(w,.12));assert.equal(reads,12)
  w.rollingRadius=.04;close(depth(w,.12,preview,base),depth(w,.12));assert.equal(reads,16)
  const left={...w,side:-1}
  close(depth(left,.12,preview,base),depth(left,.12));assert.equal(reads,20)
  close(depth(w,.12,preview,base),depth(w,.12));assert.equal(reads,20)
  assert.deepEqual(Object.keys(preview),[])
})

test('first-pass live hydro and lane preview agree at matching headings and repeat after a lap',()=>{
  for(const id of ['IT','NL','MC','GB']){
    const path=route(tracks.find(t=>t.id===id))
    const sim={path,settings:{wet:true,wear:true},speed:66,yawRate:0}
    const preview={}
    for(let i=0;i<path.count;i+=73){
      const p=path.get(i),x=i*path.step
      previewWater(path,x,preview)
      for(const offset of [-.92,0,.92]){
        const y=offset*(p.width??path.track.width)
        const sample={...wheel,shoulderBias:.26,innerWear:.2,outerWear:.1}
        const next=previewHydro(path,p,x,y,sim,sample,preview)
        assert.equal(sample.water,undefined)
        wetGrip(sim,sample,p,0,y,x)
        close(sample.hydroTarget,next)
        close(next,previewHydro(path,p,x+path.track.length,y,sim,sample))
      }
    }
  }
})


test('changing lane at a yaw angle produces the same water lift in road and body frames',()=>{
  const path=route(tracks.find(t=>t.id==='GB'))
  for(const heading of [-.25,.18])for(const sign of [-1,1]){
    const c=Math.cos(heading),s=Math.sin(heading),rate=sign*.9
    const forward=54,sideways=2.8*sign
    const rival={heading,headingCos:c,headingSin:s,sideSpeed:sideways}
    const sim={path,settings:{wet:true,wear:false},yaw:heading,road:{yaw:0},lat:sideways*c-forward*s}
    let active=0
    for(let index=0;index<path.count;index+=19){
      const p=path.get(index),station=index*path.step
      const a={...wheel,offset:.78*sign,arm:1.2,hydro:0},b={...a}
      wetGrip(sim,a,p,0,1,station,forward*c+sideways*s,rate,null,1/120)
      wetGrip(sim,b,p,0,1,station,forward,rate,rival,1/120)
      close(a.water,b.water);close(a.hydroTarget,b.hydroTarget);close(a.hydro,b.hydro)
      if(a.hydroTarget>0)active++
    }
    assert.ok(active>0)
  }
})


test('legacy wheel readings recover grip with missing contact and pressure samples',async()=>{
  const {advanceWaterLift}=await import('../dynamics-contact.js')
  const old={load:3000,hydro:.4}
  const baseline=advanceWaterLift({...old,pressureLoss:0,contactLength:.15,treadWidth:.27},.02,50,.2,1/120)
  assert.ok(baseline<.4&&baseline>.02)
  for(const v of [NaN,undefined,Infinity]){
    const sparse={...old,pressureLoss:v,contactLength:v,treadWidth:v}
    close(advanceWaterLift(sparse,.02,50,.2,1/120),baseline)
  }
})
