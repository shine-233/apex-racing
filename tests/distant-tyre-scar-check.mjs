import assert from 'node:assert/strict'
import {MeshStandardMaterial,ShaderLib,Vector3} from 'three'
import {distantTyre} from '../wheelSurface.js'
import {nativeWheelProperties} from '../native-wheel-properties.js'

const right=new Vector3(1,0,0),up=new Vector3(0,1,0),down=new Vector3(0,-1,0)
for(const side of [-1,1]){
  const material=new MeshStandardMaterial()
  const update=distantTyre(material,.34,.24,.13,null,1,side)
  const shader={...ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  const scar=material.userData.flatScar.value
  assert.equal(shader.uniforms.flatScar.value,scar)
  assert.equal(material.nativeWheel.state.flatScar.value,scar)
  assert.match(shader.vertexShader,/casingAngle=contactPoint[.]yz/)
  assert.match(shader.fragmentShader,/0[.]14[*]flatMark/)
  const depth=nativeWheelProperties(material.userData.wheelDepth())
  assert(!('flatScar' in depth.uniforms))
  for(const spin of [-Math.PI,-1.2,0,.7,2.13,Math.PI]){
    const state={flatSpot:.8,flatAngle:spin,rimSpeed:0,rollingRadius:.34,load:3500,staticLoad:3500}
    update(state)
    const normal=new Vector3(0,scar.x,scar.y)
    if(side<0)normal.applyAxisAngle(up,Math.PI)
    normal.applyAxisAngle(right,spin)
    assert(normal.distanceTo(down)<1e-9)
    assert.equal(scar.z,.8)
    update({...state,rimSpeed:.34*28})
    assert(Math.abs(scar.z-.4)<1e-9)
    update({...state,rimSpeed:-.34*50})
    assert.equal(scar.z,0)
    update({...state,flatSpot:0})
    assert.equal(scar.lengthSq(),0)
  }
  material.dispose()
}
console.log('Distant tyre flat spots track both axles and fade under motion blur')
