import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Mesh,PlaneGeometry} from 'three'
import {launchLayout,traceLaunchLayout} from '../ray-drive-launch.js'
import {driveHierarchy} from '../ray-drive-bvh.js'
const path={count:1000,step:3}
function sample(base){
  const groups=new Map()
  function batch(key){if(!groups.has(key))groups.set(key,[]);return groups.get(key)}
  traceLaunchLayout(path,base,6,(x,y,z)=>[x,y,z],batch)
  return driveHierarchy(Array.from(groups.values(),vertices=>({vertices})))
}
function altitude(tree,x,z){
  const hit={}
  return tree.trace(x,2,z,0,-1,0,4,hit)?2-hit.t:null
}
test('Signed launch boxes retain their original face diagonal and ignore distant grid rows',()=>{
  const grid=new BufferGeometry()
  grid.setAttribute('position',new Float32BufferAttribute([0,0,4,2,0,4,0,0,5,2,.4,5, 0,0,50,2,0,50,0,0,51,2,0,51],3))
  grid.setIndex([0,1,2,1,3,2,4,5,6,5,7,6])
  const layout=launchLayout(path);layout.grid(grid,[-4.5,-50.5])
  const release=layout.publish()
  for(const lap of [-1,0,1,3]){
    const tree=sample(lap*path.count)
    assert.equal(tree.count,2)
    assert.ok(Math.abs(altitude(tree,1.5,4.75)-.2)<1e-6)
    assert.equal(altitude(tree,1.5,3.75),null)
  }
  release();assert.equal(sample(0).count,0)
})
test('A transformed timing strip follows its original plane and releases independently',()=>{
  const strip=new Mesh(new PlaneGeometry(10,.9144));strip.position.set(1,.032,0)
  strip.rotation.set(-Math.PI/2,.2,0,'YZX')
  const previous=launchLayout(path).publish(),layout=launchLayout(path)
  layout.plane(strip,0x864e3a)
  const release=layout.publish();previous()
  for(const base of [0,-1000,2000]){
    const tree=sample(base)
    assert.equal(tree.count,2)
    assert.ok(Math.abs(altitude(tree,1,0)-.032)<1e-6)
    assert.equal(altitude(tree,1,1),null)
  }
  assert.equal(sample(50).count,0)
  release();assert.equal(sample(0).count,0)
})

test('Daytona retains the banked timing grid, corrected orientation and alternating paint across laps',()=>{
  const strip=new Mesh(new PlaneGeometry(16,2))
  strip.rotation.set(-Math.PI/2,0,-Math.atan(.12),'YZX')
  strip.position.set(0,.031,0)
  strip.updateMatrix()
  const layout=launchLayout(path);layout.chequered(strip)
  const release=layout.publish()
  for(const base of [-1000,0,1000]){
    const groups=new Map(),parts=[]
    let calls=0
    traceLaunchLayout(path,base,6,(x,y,z)=>{calls++;return [x,y,z]},paint=>{
      if(!groups.has(paint))groups.set(paint,[])
      return groups.get(paint)
    })
    assert.equal(calls,165)
    for(const [paint,vertices] of groups)parts.push({paint,vertices})
    const tree=driveHierarchy(parts)
    assert.equal(tree.count,256)
    for(const row of [0,1,2,3])for(const col of [0,1,16,31]){
      const p=strip.localToWorld(strip.position.clone().set((col+.5)/2-8,1-(row+.5)/2,0)),hit={}
      assert.ok(tree.trace(p.x,2,p.z,0,-1,0,5,hit))
      assert.equal(parts[hit.material].paint,(row+col)%2?0xdadad4:0x37383a)
      assert.ok(Math.abs(2-hit.t-p.y)<1e-5)
    }
  }
  release()
})

test('Timing stripe clips to banking triangles across the start of each lap',()=>{
  const course={count:2,step:3}
  const mesh=new BufferGeometry()
  mesh.setAttribute('position',new Float32BufferAttribute([-8,0,0,8,0,0,-8,.8,-3,8,-.8,-3,-8,0,3,8,0,3],3))
  mesh.setIndex([0,1,2,1,3,2,4,5,0,5,1,0])
  const layout=launchLayout(course);layout.timing(mesh,8)
  const release=layout.publish()
  for(const base of [0,-2,4]){
    const groups=new Map()
    traceLaunchLayout(course,base,1,(x,y,z)=>[x,y,z],paint=>{
      if(!groups.has(paint))groups.set(paint,[])
      return groups.get(paint)
    })
    const parts=Array.from(groups,([paint,vertices])=>({paint,vertices})),tree=driveHierarchy(parts)
    for(const col of [0,15,16,31])for(const sign of [-1,1]){
      const x=col*.5-7.75,z=-sign*.25,hit={}
      assert.ok(tree.trace(x,2,z,0,-1,0,4,hit))
      assert.equal(parts[hit.material].paint,(col+(sign>0?1:2))%2?0xdadad4:0x37383a)
      const u=(x+8)/16,v=.25/3
      const expected=sign<0?0:u+v<=1?.8*v:.8*((1-u)-(u+v-1))
      assert.ok(Math.abs(2-hit.t-.0004-expected)<1e-5)
    }
    assert.equal(altitude(tree,.25,.6),null)
    assert.ok(altitude(tree,.25,.53)>0)
  }
  release()
})
