import assert from 'node:assert/strict'
import test from 'node:test'
import {swingBanner,updateBannerGroups} from '../terrace-banner-wind.js'

test('banner hinge stays on its rail and limits reverse travel',()=>{
  const rest=[.6,.8,1,.75,.8,43,12,-44],matrix=new Float32Array(16)
  const swing=(flow,race=true)=>{
    swingBanner(matrix,0,rest,0,1,3,race,flow)
    for(let k=0;k<3;k++)assert.ok(Math.abs(matrix[12+k]+.605*matrix[4+k]-rest[5+k]-(k===1?.605:0))<1e-5)
    assert.ok(Math.abs(Math.hypot(...matrix.slice(4,7))-1)<1e-6)
    return matrix[9]
  }
  const front=swing({x:6,z:8}),reverse=swing({x:-6,z:-8})
  assert.ok(front>0&&reverse<0&&-reverse<front*.4)
  assert.ok(Math.abs(swing({x:8,z:-6}))<1e-8)
  assert.equal(swing(null),0)
  assert.ok(swing(null,false)>0)
  assert.equal(swing({x:6,z:8}),front)
})

test('hidden groups reset both attachments immediately on transition to still air',()=>{
  const rest=[1,0,1,.75,.4,14,7,83,0,1,1,.73,.2,16,7,84]
  const array=new Float32Array(32),mesh={visible:true,instanceMatrix:{array,needsUpdate:false}}
  const groups=[{mesh,rest}]
  updateBannerGroups(groups,1,5,true,{x:4,z:5})
  assert.ok(array[9]>0&&array[25]>0)
  mesh.visible=false;mesh.instanceMatrix.needsUpdate=false
  updateBannerGroups(groups,.9,6,true,{x:-4,z:-5})
  assert.equal(mesh.instanceMatrix.needsUpdate,false)
  updateBannerGroups(groups,1,7,true,null)
  assert.ok(mesh.instanceMatrix.needsUpdate)
  assert.equal(array[9],0);assert.equal(array[25],0)
  assert.deepEqual(Array.from(array.slice(12,15)),[14,7,83])
  assert.deepEqual(Array.from(array.slice(28,31)),[16,7,84])
})
