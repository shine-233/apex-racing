import assert from 'node:assert/strict'
import {Matrix4,Object3D,PerspectiveCamera,Vector2,Vector3} from 'three'
import {frameResponse,jitterVelocity,motionBlurScale,motionVehicles,temporalHistoryScale} from '../race-optics-motion.js'

const drySettings={wet:false},wetSettings={wet:true}
const rainState={clock:4,glassRainClock:4,glassRainField:{mean:.7},wiperWet:.25,wiperPhase:.5}
assert.equal(motionBlurScale(drySettings,rainState),1,'dry-track blur keeps the configured shutter')
assert.equal(motionBlurScale({wet:false},{night:true}),.82,'night driving reduces streaking even on a dry track')
assert.ok(motionBlurScale(wetSettings,rainState)<.8,'wet lens reduces synthetic motion streaking')
assert.equal(motionBlurScale(wetSettings,{...rainState,glassRainField:{mean:1},wiperWet:1,wiperPhase:1}),.56,
  'heavy rain keeps a readable minimum blur contribution')
assert.equal(temporalHistoryScale(drySettings,rainState),1,'dry TAA keeps its full history')
assert.ok(temporalHistoryScale(wetSettings,rainState)<.75,'wet lens shortens unstable temporal history')

assert.equal(motionBlurScale({lowLight:true},{}),.82,'low-light settings also reduce dry-track streaking')
assert.equal(temporalHistoryScale(wetSettings,{...rainState,glassRainClock:3}),1-.38*.25,
  'temporal history uses wiper moisture when the rain field is stale')
assert.equal(temporalHistoryScale(wetSettings,{wiperWet:Infinity}),1,'invalid moisture has no effect')

const camera=new PerspectiveCamera(60,1,.1,200)
camera.updateMatrixWorld(true)
const vp=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
const car={width:2,height:1.2,length:4.8}
const sim={car,rivals:[{car},{car},{car}]}
function model(x,z){
  const root=new Object3D()
  root.position.set(x,0,z)
  root.updateMatrixWorld(true)
  return {root}
}
const far=model(0,-15),near=model(0,-9),outside=model(100,-8)
const rivals=[far,near,outside]
const track=motionVehicles(2)
const first=track(camera,vp,vp,sim,null,rivals,4,0,false)
const point=new Vector3(0,.6,-9)
assert.equal(first.count,2)
assert.ok(point.clone().applyMatrix4(first.inputs.local1).length()<.2)
const slot=first.inputs.move1

far.root.position.z=-6
far.root.updateMatrixWorld(true)
const swapped=track(camera,vp,vp,sim,null,rivals,4,1,true)
assert.equal(swapped.inputs.move1,slot,'a stable uniform object survives a change in slot assignment')
const oldCenter=new Vector3(0,.6,-6).applyMatrix4(swapped.inputs.move1)
const expected=new Vector3(0,.6,-15).applyMatrix4(vp)
assert.ok(oldCenter.distanceTo(expected)<1e-6,'overtaking car keeps its own previous transform')

far.root.visible=false
const hidden=track(camera,vp,vp,sim,null,rivals,4,2,true)
assert.deepEqual(point.clone().applyMatrix4(hidden.inputs.local1).toArray(),[2,2,2])
assert.ok(point.clone().applyMatrix4(hidden.inputs.local0).length()<.2)

far.root.visible=true
far.root.position.z=-5
far.root.updateMatrixWorld(true)
const returned=track(camera,vp,vp,sim,null,rivals,4,3,true)
const center=new Vector3(0,.6,-5)
assert.ok(center.clone().applyMatrix4(returned.inputs.move1).distanceTo(center.clone().applyMatrix4(vp))<1e-6,
  'a vehicle returning to view starts with fresh history')

for(const fps of [30,60,120]){
  const response=frameResponse(true,1/fps,1000/fps)
  assert.equal(response.temporal,1)
  assert.equal(response.shutter/fps,1/60)
}
assert.equal(frameResponse(true,0,30).shutter,0)
assert.equal(frameResponse(false,.016,16).shutter,0)
assert.equal(frameResponse(true,-.016,16).valid,false)
assert.equal(frameResponse(true,.016,2200).meter,false)
assert.equal(frameResponse(true,.2,250).temporal,.25)
assert.equal(frameResponse(true,.35,350).meter,true)
assert.equal(frameResponse(true,.35,350).valid,false)

for(const native of [true,false]){
  const last=[7,-7],next=[-3,5]
  const project=j=>{
    const matrix=camera.projectionMatrix.clone()
    matrix.elements[8]+=j[0]/(8*1600);matrix.elements[9]+=j[1]/(8*900)
    const {x,y}=point.clone().applyMatrix4(matrix)
    return new Vector2(.5+.5*x,.5+(native?-.5:.5)*y)
  }
  const displaced=project(last).sub(project(next))
  assert.ok(displaced.distanceTo(jitterVelocity(new Vector2(),last,next,1600,900,native))<1e-10,
    'a stationary point retains zero velocity across jitter samples')
}

console.log('race optics vehicle motion, shutter, and wet-lens response passed')
