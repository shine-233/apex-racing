import assert from 'node:assert/strict'
import * as T from 'three'
import {finish,translateKernel} from '../race-optics-shaders.js'

const camera=new T.PerspectiveCamera(73,1.78,.06,2500)
const start=new T.Vector3(-.43,.12,-3.1)
for(const native of [false,true]){
  camera.coordinateSystem=native?T.WebGPUCoordinateSystem:T.WebGLCoordinateSystem
  camera.updateProjectionMatrix()
  const source=translateKernel(finish(native,{heat:30,aa:'off',ao:'off',lut:'neutral'}),native)
  for(const index of [0,1]){
    assert.ok(source.includes('span'+index+'*vent'+index+'.z/max(.0001,mix(wake'+index+'.z,vent'+index+'.z,span'+index+'))'))
  }
  for(const depth of [.3,.9,3.1,4.76,12.1]){
    const end=new T.Vector3(.05,.56,-depth)
    const a=start.clone().project(camera),b=end.clone().project(camera)
    const step=new T.Vector2(b.x-a.x,b.y-a.y)
    for(let i=0;i<=24;i++){
      const point=start.clone().lerp(end,i/24)
      const p=point.clone().project(camera)
      const span=new T.Vector2(p.x-a.x,p.y-a.y).dot(step)/step.lengthSq()
      const rate=span*(-start.z)/T.MathUtils.lerp(depth,-start.z,span)
      assert.ok(Math.abs(rate-i/24)<1e-6)
      assert.ok(Math.abs(T.MathUtils.lerp(-start.z,depth,rate)+point.z)<1e-6)
    }
  }
}
