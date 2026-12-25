import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BufferGeometry,Float32BufferAttribute} from 'three'
import {indexSarthePaint,traceSarthePaint,sarthePublicRoad} from '../sarthe-paint-rays.js'
import {roadBatch} from '../ray-drive-batch.js'
import {driveHierarchy} from '../ray-drive-bvh.js'

test('Sarthe dashes retain gaps, banking, lap wrapping and replacement scene ownership',()=>{
  const path={count:100,step:3}
  function install(y){
    const geometry=new BufferGeometry(),positions=[],colors=[],indices=[],stations=[]
    for(const start of [30,36,144]){
      const first=stations.length
      for(const d of [start,start+3])for(const x of [-.08,.08]){
        positions.push(x,y+.1*x,-d);colors.push(.7,.68,.63);stations.push(d)
      }
      indices.push(first,first+1,first+2,first+1,first+3,first+2)
    }
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
    geometry.setIndex(indices)
    indexSarthePaint(path,geometry,stations,[[30,147]])
    return geometry
  }
  function sample(base){
    const vertices=[]
    traceSarthePaint(path,base,5,(x,y,z)=>[x,y,z+30],()=>vertices)
    return driveHierarchy([{vertices}])
  }
  const old=install(.012),current=install(.02)
  old.dispose()
  assert.equal(sarthePublicRoad(path,9),false)
  assert.equal(sarthePublicRoad(path,10),true)
  for(const base of [-90,10,110]){
    const tree=sample(base),hit={}
    assert.equal(tree.count,4)
    assert.ok(tree.trace(.05,1,-1,0,-1,0,2,hit))
    assert.ok(Math.abs(hit.t-.975)<1e-5)
    assert.equal(tree.trace(.05,1,-4,0,-1,0,2,hit),false)
    assert.ok(tree.trace(.05,1,-7,0,-1,0,2,hit))
  }
  current.dispose()
  assert.equal(sample(10).count,0)
})

test('The public road diffuse sample follows the source paint under changing light and rain',()=>{
  const path={step:3,count:100}
  function pigment(v){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,1,0,-2],3))
    geometry.setAttribute('color',new Float32BufferAttribute([v,v,v,v,v,v,v,v,v],3))
    geometry.setIndex([0,1,2])
    indexSarthePaint(path,geometry,[0,0,2],[[0,2]])
    let color
    traceSarthePaint(path,0,2,(x,y,z)=>[x,y,z],key=>{color=key;return []})
    geometry.dispose()
    return color
  }
  assert.equal(pigment(0),0)
  assert.equal(pigment(1),0xffffff)
  assert.ok(pigment(.44)<pigment(.68))
})

test('Paint fans project a shared vertex once without combining different pigments',()=>{
  const path={step:3,count:100},geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,1,0,-2,0,0,-2,.5,0,-3],3))
  geometry.setAttribute('color',new Float32BufferAttribute([1,0,0,1,0,0,0,1,0,0,1,0,0,1,0],3))
  geometry.setIndex([0,1,2,0,2,3,2,4,3])
  indexSarthePaint(path,geometry,[0,0,2,2,3],[[0,3]])
  let calls=0
  const groups=new Map(),parts=[],transfer=[]
  traceSarthePaint(path,0,2,(x,y,z)=>{calls++;return [x,y,z]},key=>{
    if(!groups.has(key))groups.set(key,roadBatch())
    return groups.get(key)
  })
  for(const [key,group] of groups)group.finish(parts,transfer,key)
  assert.equal(calls,5)
  assert.equal(parts.length,2)
  assert.equal(parts[0].tint,0xff0000);assert.equal(parts[1].tint,0x00ff00)
  assert.equal(parts[0].vertices.length,12);assert.equal(parts[1].vertices.length,9)
  assert.equal(driveHierarchy(structuredClone(parts,{transfer})).count,3)
  assert.equal(geometry.attributes.position.array.length,15)
  geometry.dispose()
})
