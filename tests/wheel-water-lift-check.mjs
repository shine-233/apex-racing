import assert from 'node:assert/strict'
import {test} from 'node:test'
import {wetPatchDepth,wetPatchLift} from '../wheel-water-footprint.js'
const sample={side:1,offset:.8,steer:0,treadWidth:.27,contactLength:.18,rollingRadius:.32,pressureKPa:210,sidewallPressureKPa:210}
const path={track:{length:4000}}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b)
function read(wheel,depthAt,preview,points={},speed=32,scale=1,wear=0){
  const depth=wetPatchDepth(path,{},100,0,wheel,0,true,()=>0,depthAt,preview,points)
  return {depth,lift:wetPatchLift(wheel,points,depth,scale,wear,speed)}
}
const split=(_,p,x,y)=>y>0?2.5:.1
const even=()=>1.3

test('one wet shoulder begins lifting below the mean-depth onset',()=>{
  const wet=read(sample,()=>2.5)
  assert.ok(wet.lift>0)
  for(const preview of [undefined,Object.freeze({})]){
    const half=read(sample,split,preview),mean=read(sample,even,preview)
    near(half.depth,mean.depth);near(mean.lift,0);near(half.lift,.5*wet.lift)
    near(read({...sample,shoulderBias:1},split,preview).lift,0)
    near(read({...sample,shoulderBias:-1},split,preview).lift,wet.lift)
    near(read({...sample,side:-1,shoulderBias:1},split,preview).lift,wet.lift)
  }
})
test('longitudinal water boundary, uniform water and historical centre probes',()=>{
  const shared={}
  const fore=read(sample,(_,p,x)=>x>100?2.5:.1,undefined,shared)
  near(fore.lift,read(sample,split).lift)
  for(const speed of [0,8,20,32,60,96])for(const wear of [0,.35,1])for(const scale of [0,.1,.86,1]){
    const full=read(sample,even,null,shared,speed,scale,wear)
    const point=read({...sample,contactLength:0},even,null,shared,speed,scale,wear)
    near(full.lift,point.lift)
    assert.ok(point.lift>=0&&point.lift<=.54)
    const wet=read(sample,()=>2.5,null,shared,speed,scale,wear)
    const dry=read(sample,()=>.1,null,shared,speed,scale,wear)
    near(read(sample,split,null,shared,speed,scale,wear).lift,(wet.lift+dry.lift)/2)
  }
})
test('unchanged steering reuses the two longitudinal positions even if the road width changes',()=>{
  const preview=Object.freeze({}),w={...sample},samples={}
  let count=0
  const lookup=(length,x)=>{count++;return x/length}
  const depth=(_,p,x,y,base)=>base+y*y
  for(let i=0;i<11;i++)wetPatchDepth(path,{},100,i,w,0,true,lookup,depth,preview,samples)
  assert.equal(count,2)
  w.steer=.2
  wetPatchDepth(path,{},100,2,w,0,true,lookup,depth,preview,samples)
  assert.equal(count,6)
})
