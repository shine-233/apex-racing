import assert from 'node:assert/strict'
import {addSpectator,standOutfit} from '../suzuka-spectators.js'
const hats=new Set(),poses=new Set(),hair=new Set()
for(let i=0;i<64;i++){
  const x=(i-32)*.63,z=i%4*.85,pose=(i%31)/30
  const style=standOutfit(x,z,pose,0x3350c7,0x242323)
  assert.deepEqual(standOutfit(x,z,pose,0x3350c7,0x242323),style)
  hats.add(style.cap);poses.add(style.folded);hair.add(style.hair)
  const basic=[],full=[],near=[]
  const args=[x,0,z,.81,.21,0x3350c7,0xc59874,0x242323,pose]
  addSpectator((...face)=>basic.push(face),null,...args)
  addSpectator((...face)=>full.push(face),near,...args)
  assert.equal(basic.length,4)
  assert(near.length>20)
  assert.equal(basic[0][1],full[0][1])
  for(const [corners] of [...full,...near])for(const [u,h,v] of corners){
    assert(Math.abs(u-x)<.36&&h>=0&&h<1.1&&Math.abs(v-z)<.435)
  }
}
assert(hats.has(null)&&hats.size>=4&&poses.size===2&&hair.size>=3)

// Rain does not alter the seating plan. Hoods have a separate silhouette
// without adding the full sleeve geometry underneath the cape.
const rainStyles=new Set()
for(let i=0;i<80;i++){
  const x=i*.625,z=i%3*.85,pose=(i%31)/30
  const outfit=standOutfit(x,z,pose,0x234150,0x222222,true)
  assert.equal(standOutfit(x,z,pose,0x234150,0x222222,false).hood,false)
  rainStyles.add(outfit.hood)
  const args=[x,0,z,.82,.2,0x234150,0xc59874,0x222222,pose,true]
  const faces=[],near=[],low=[]
  addSpectator((...face)=>faces.push(face),near,...args)
  addSpectator((...face)=>low.push(face),null,...args)
  if(!outfit.hood)continue
  assert.equal(outfit.cap,null)
  assert.equal(low.length,4)
  assert.equal(low[2][1],faces.at(-1)[1])
  assert.equal(low[0][1],outfit.shirt);assert.equal(low[3][1],outfit.shirt)
  assert(near.length<24)
  for(const [corners] of [...faces,...near])for(const [u,h,v] of corners){
    assert(Math.abs(u-x)<.36&&h>0&&h<1.1&&Math.abs(v-z)<.435)
  }
}
assert.equal(rainStyles.size,2)
// The widest body, largest lean and maximum head height can occur together.
// Extreme cases must leave neighbouring seats and the next riser clear.
for(const wet of [false,true])for(const pose of [0,.25,.5,.75,1])for(const h of [.74,.92]){
  for(let i=0;i<64;i++){
    const x=i*.62,z=-.85*(i%10)
    const near=[],faces=[]
    addSpectator((...face)=>faces.push(face),near,x,0,z,h,.231,0x724537,0xc59874,0x222222,pose,wet)
    for(const [corners] of [...faces,...near])for(const [a,b,c] of corners){
      assert(Math.abs(a-x)<.31,'occupied seat pitch')
      assert(Math.abs(c-z)<.425,'clearance to adjacent riser')
      assert(b>=0&&b<=1.19,'spectator stays on step')
    }
  }
}

