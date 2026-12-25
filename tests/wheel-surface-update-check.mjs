import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Color,Vector2,Vector3,Vector4} from 'three'
import {wheelSurface} from '../wheelSurface.js'

function tracked(value=0){
  let current=value,writes=0
  return {
    get value(){return current},
    set value(next){writes++;current=next},
    get writes(){return writes}
  }
}

test('wheel surface only writes unchanged sweep uniforms on value changes and calls rain switch on wet transitions',()=>{
  const spokeSweep=tracked(),exposure=tracked(),rainCalls=[]
  const tread={roughness:0.6,bumpScale:0.2,color:new Color(),userData:{
    deflection:{side:1,radius:0.34},profile:{value:new Vector4(0,0.11,0,0)},
    spokeSweep,exposure,brakeDust:{value:0},film:{value:new Vector2()},lockWear:{value:new Vector3()},
    setRain:wet=>rainCalls.push(wet)
  }}
  const pivot={position:new Vector3(),rotation:{z:0},userData:{}}
  wheelSurface(pivot,tread,null,{value:0})
  const update=pivot.userData.updateWheel,state={rotationRate:0,water:0,wear:0}

  update(state)
  update(state)
  assert.deepEqual(rainCalls,[false])
  assert.equal(spokeSweep.writes,0)
  assert.equal(exposure.writes,0)

  state.rotationRate=20
  update(state)
  assert.equal(spokeSweep.writes,1)
  assert.equal(exposure.writes,1)
  update(state)
  assert.equal(spokeSweep.writes,1)
  assert.equal(exposure.writes,1)

  state.wetTyre=true
  update(state)
  update(state)
  assert.deepEqual(rainCalls,[false,true])
})
