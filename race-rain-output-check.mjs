import assert from 'node:assert/strict'
import {Vector3,Vector4} from 'three'
import {rainLampOutput} from './race-rain-lamp.js'

const tail={lamps:[new Vector4(-.5,.43,2.47,.02),new Vector4(0,.23,2.43,.04),
  new Vector4(.5,.43,2.47,.02)],exposure:new Vector3(1,1,1)}
const source=new Vector3()
assert.equal(rainLampOutput(tail,1,1,0,source),1)
assert.ok(source.distanceTo(new Vector3(0,.33,2.45))<1e-9)
for(const side of [-1,1]){
  assert.equal(rainLampOutput(tail,1,1,side,source),.5)
  assert.ok(source.distanceTo(new Vector3(.25*side,.33,2.45))<1e-9)
}
for(const centre of [0,.04])for(const port of [0,.02])for(const starboard of [0,.02]){
  tail.lamps[0].w=port;tail.lamps[1].w=centre;tail.lamps[2].w=starboard
  for(const left of [0,.4,1])for(const right of [0,.7,1]){
    const a=new Vector3(),b=new Vector3()
    const combined=rainLampOutput(tail,left,right,0,source)
    const la=rainLampOutput(tail,left,right,-1,a),lb=rainLampOutput(tail,left,right,1,b)
    assert.ok(Math.abs(la+lb-combined)<1e-9)
    if(combined)assert.ok(a.multiplyScalar(la).addScaledVector(b,lb).distanceTo(source.clone().multiplyScalar(combined))<1e-9)
    if(!port&&!starboard)assert.equal(lb,0)
  }
}
tail.exposure.set(0,0,1)
assert.equal(rainLampOutput(tail,1,1,0,source),.25)
assert.ok(source.distanceTo(new Vector3(.5,.43,2.47))<1e-9)
tail.exposure.z=0
assert.equal(rainLampOutput(tail,1,1,0),0)
