import assert from 'node:assert/strict'
import {test} from 'node:test'
import {driveHierarchy} from '../ray-drive-bvh.js'

test('Local drive BVH skips invalid triangles and keeps equal-centroid panels traceable',()=>{
  const vertices=[],indices=[]
  for(let i=0;i<1024;i++){
    const offset=vertices.length/3
    if(i%2===0){
      vertices.push(-1,0,0,1,0,0,0,1,0)
      indices.push(offset,offset+1,offset+2)
    }else{
      vertices.push(-1,0,0,0,0,0,1,0,0)
      indices.push(offset,offset+1,offset+2)
    }
  }
  const tree=driveHierarchy([
    {vertices:new Float32Array([NaN,0,0,1,0,0,0,1,0,0,0,0,1,0,0,2,0,0]),indices:new Uint32Array([0,1,2,0,1,99])},
    {vertices:new Float32Array(vertices),indices:new Uint32Array(indices),transform:new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])},
    {vertices:new Float32Array([-1,0,0,1,0,0,0,1,0]),transform:[NaN,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}
  ])
  assert.equal(tree.count,512)
  const hit={}
  assert.equal(tree.trace(0,.25,2,0,0,-1,5,hit),true)
  assert.equal(hit.material,1)
  assert.ok(Math.abs(hit.t-2)<1e-6)
  assert.ok(Math.abs(Math.hypot(hit.x,hit.y,hit.z)-1)<1e-6)
  assert.equal(tree.trace(4,0,2,0,0,-1,5,hit),false)
})

test('Part material identifiers remain intact after skipped early panels',()=>{
  const tree=driveHierarchy([
    {vertices:new Float32Array([0,0,0,0,0,0,0,0,0])},
    {vertices:new Float32Array([NaN,0,0,1,0,0,0,1,0])},
    {vertices:new Float32Array([-1,-1,0,1,-1,0,0,1,0])}
  ])
  assert.equal(tree.count,1)
  const hit={}
  assert.equal(tree.trace(0,0,1,0,0,-1,2,hit),true)
  assert.equal(hit.material,2)
})

test('Shadow queries skip only the originating triangle and retain nearby thin geometry',()=>{
  const tree=driveHierarchy([
    {vertices:[-1,-1,0,1,-1,0,0,1,0]},
    {vertices:[-1,-1,.0014,1,-1,.0014,0,1,.0014]}
  ])
  const hit={}
  assert.equal(tree.trace(0,0,-1,0,0,1,2,hit),true)
  assert.equal(hit.material,0)
  const origin=hit.triangle
  assert.equal(tree.trace(0,0,-.0004,0,0,1,.001,null,origin,.00035),false)
  assert.equal(tree.trace(0,0,-.0004,0,0,1,.001,null,-1,.00035),true)
  assert.equal(tree.trace(0,0,-.0004,0,0,1,.01,hit,origin,.00035),true)
  assert.equal(hit.material,1)
  assert.ok(Math.abs(hit.t-.0018)<1e-7)
})

test('Hit interpolates vertex normals while keeping its geometric normal for shadows',()=>{
  const tree=driveHierarchy([{
    vertices:[0,0,0,1,0,0,0,1,0],vertexNormals:[0,0,1,1,0,1,0,1,1],
    transform:[2,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],normalTransform:[.5,0,0,0,1,0,0,0,1]
  }])
  const front={},back={},scale=1/Math.hypot(.125,.25,1)
  assert.equal(tree.trace(.5,.25,1,0,0,-1,2,front),true)
  assert.equal(front.z,1)
  for(const [value,expected] of [[front.sx,.125],[front.sy,.25],[front.sz,1]])assert.ok(Math.abs(value-expected*scale)<1e-7)
  assert.equal(tree.trace(.5,.25,-1,0,0,1,2,back),true)
  assert.equal(back.z,-1)
  assert.equal(back.sz,-front.sz)
})

test('Coplanar triangles keep a shared edge closed to oblique rays in either direction',()=>{
  const a=[-1.25,-.875,0],b=[1.5,-.875,0],c=[-.625,1.375,0],d=[1.875,1.375,0]
  const tree=driveHierarchy([{vertices:[...a,...b,...c]},{vertices:[...b,...d,...c]}])
  const dx=.1875,dy=-.3125,edgeX=(b[0]+c[0])/2,edgeY=(b[1]+c[1])/2
  for(const sign of [-1,1]){
    const z=-2*sign
    for(const side of [-1,0,1]){
      const x=edgeX+side*1e-7-2*dx,y=edgeY-2*dy,hit={}
      assert.equal(tree.trace(x,y,z,dx,dy,sign,3,hit),true)
      assert.ok(Math.abs(hit.t-2)<1e-12)
      assert.equal(hit.z,-sign)
      if(side)assert.equal(hit.material,side<0?0:1)
      else{
        assert.equal(tree.trace(x,y,z,dx,dy,sign,3,null,hit.triangle),true)
        assert.equal(tree.trace(x,y,z,dx,dy,sign,2,null),false)
      }
    }
  }
  assert.equal(tree.trace(b[0],b[1],1,0,0,-1,2,null),true)
  assert.equal(tree.trace(b[0],b[1],1,0,0,0,2,null),false)
})
