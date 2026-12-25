import assert from 'node:assert/strict'
import {test} from 'node:test'
import {driveLightWorker} from '../ray-drive-light-worker.js'

test('Sampling the solar disc gives partial visibility at the same shadow ray cost',()=>{
  const samples=48,expected=18*samples,shadow=[]
  let response
  const host={postMessage(data){response=data}}
  // All primary rays hit the same up-facing material. The synthetic edge
  // covers the negative half of the solar disc without adding geometry noise.
  driveLightWorker(()=>({count:1,trace(x,y,z,dx,dy,dz,limit,out){
    if(!out){shadow.push([dx,dy,dz]);return dx<0}
    Object.assign(out,{x:0,y:1,z:0,t:1,material:0})
    return true
  }}),host)
  const data={cars:[],road:[{tint:[1,1,1]}],light:[0,1,0,1,1,1,0,0],span:[.95,1.4,2.3],samples,reset:true}
  host.onmessage({data})
  assert.equal(response.rays,2*expected)
  assert.equal(response.shadows,0)
  assert.equal(response.output[0],1)
  assert.equal(shadow.length,expected)
  shadow.length=0;data.light[7]=.00465
  host.onmessage({data})
  assert.equal(response.rays,2*expected)
  assert.equal(shadow.length,expected)
  assert.ok(response.shadows>expected*.4&&response.shadows<expected*.6)
  assert.ok(response.output[0]>.15&&response.output[0]<.85)
  assert.ok(shadow.every(([x,y,z])=>y>0&&Math.hypot(x,z)<=.00465&&Math.abs(Math.hypot(x,y,z)-1)<1e-10))
})
