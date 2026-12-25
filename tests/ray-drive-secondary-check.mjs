import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {driveLightWorker} from '../ray-drive-light-worker.js'

test('A coloured wall affects the downward probe through neutral pavement only when indirect rays are enabled',()=>{
  let value
  const host={postMessage(result){value=result}}
  driveLightWorker(driveHierarchy,host)
  const floor={vertices:[-20,0,-20,20,0,-20,20,0,20,-20,0,-20,20,0,20,-20,0,20],tint:[.4,.4,.4]}
  const wall={vertices:[2,0,-12,2,0,12,2,8,12,2,0,-12,2,8,12,2,8,-12],tint:[.92,.02,.02]}
  const data={cars:[],road:[floor,wall],light:[0,1,0,0,0,0,.5],span:[.95,1.4,2.3],samples:96,reset:true}
  function sample(indirect){host.onmessage({data:{...data,indirect}});return value}
  const direct=sample(false),bounce=sample(true),down=4*9
  assert.equal(direct.secondaryRays,0)
  assert.equal(direct.output[down],direct.output[down+1])
  assert.ok(bounce.secondaryHits>0&&bounce.secondaryHits<=bounce.secondaryRays)
  assert.ok(bounce.secondaryRays<=18*data.samples)
  assert.equal(bounce.rays,direct.rays+bounce.secondaryRays)
  assert.ok(bounce.output[down]>bounce.output[down+1])
  assert.ok(bounce.output[down+1]<direct.output[down+1])
  assert.ok(bounce.output.every(Number.isFinite))
  data.road=[floor]
  const clear=sample(true)
  assert.equal(clear.secondaryHits,0)
  assert.deepEqual(clear.output,sample(false).output)
})
