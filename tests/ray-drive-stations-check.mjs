import assert from 'node:assert/strict'
import {test} from 'node:test'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {driveLightWorker} from '../ray-drive-light-worker.js'

test('Longitudinal irradiance varies on each side of a local occluder',()=>{
  const sampled=[],samples=64,span=[.95,1.4,2.3]
  let result
  const host={postMessage(data){result=data}}
  driveLightWorker(parts=>{
    const tree=driveHierarchy(parts),trace=tree.trace
    tree.trace=(x,y,z,...rest)=>{sampled.push([x,y,z]);return trace(x,y,z,...rest)}
    return tree
  },host)
  const road=[{vertices:[-6,-6,1,6,-6,1,-6,6,1,6,-6,1,6,6,1,-6,6,1],tint:[.1,.3,.5]}]
  host.onmessage({data:{cars:[],road,light:[0,1,0,0,0,0,.4],span,samples,reset:true}})
  const pos=cell=>sampled[cell*samples][2]
  assert.equal(pos(4),-.72*span[2])
  assert.equal(pos(5),-span[2])
  assert.equal(pos(10),0)
  assert.equal(pos(11),0)
  assert.equal(pos(16),span[2])
  assert.equal(pos(17),.72*span[2])
  const occlusion=cell=>result.output[4*cell+3]
  assert.ok(occlusion(4)>.65&&occlusion(10)>.65)
  assert.ok(occlusion(17)>.65)
  assert.ok(occlusion(5)<.1&&occlusion(11)<.1&&occlusion(16)<.1)
})
