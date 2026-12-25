import assert from 'node:assert/strict'
import {Raycaster, Vector3} from 'three'
import {detachedStructure} from '../circuit-structures.js'
import {addSpectator,standOutfit,setCrowdRange} from '../suzuka-spectators.js'

const skin=0xc59874,shirt=0x355d9c,cap=0xedce35
for(const detail of [false,true])for(const wet of [false,true]){
  const kinds=new Set()
  for(let i=0;i<64;i++){
    const x=i*.62,z=0,pose=.5
    const style=standOutfit(x,z,pose,shirt,cap,wet)
    const kind=style.hood?'hood':style.cap==null?'hair':'cap'
    if(kinds.has(kind))continue
    kinds.add(kind)
    let farCount=0
    const person=detachedStructure(detail,undefined,({face})=>{
      const near=detail?[]:null
      addSpectator((quad,color)=>{face(quad,color);farCount+=6},near,x,0,z,.84,.19,shirt,skin,cap,pose,wet)
      if(near)for(const [quad,color] of near)face(quad,color)
    })
    const cast=(sign,height)=>new Raycaster(new Vector3(x,height,sign),new Vector3(0,0,-sign),0,1.6).intersectObject(person)
    for(const dist of [240,95,210]){
      setCrowdRange(person,farCount,dist**2)
      for(const height of [.65,.943])for(const side of [-1,1]){
        const [hit]=cast(side,height)
        assert.ok(hit,[detail,wet,kind,height,side,dist].join('/'))
        assert.ok(hit.face.normal.z*side>.8)
      }
      const back=cast(-1,.943)[0],front=cast(1,.943)[0]
      assert.ok(front.point.z-back.point.z>.14,'back panel has physical depth')
      assert.notEqual(person.geometry.attributes.color.getX(back.face.a),person.geometry.attributes.color.getX(front.face.a))
    }
    if(!detail)assert.equal(farCount,24)
    person.geometry.dispose();person.material.dispose()
  }
  assert.ok(kinds.has('cap')&&kinds.has('hair'))
  assert.equal(kinds.has('hood'),wet)
}