import assert from 'node:assert/strict'
import * as T from 'three'
import {groundProjection,underbody} from './underbody.js'

function specimen(height,car={width:2,length:4}){
  const root=new T.Group(),body=new T.Group()
  const plate=new T.Mesh(new T.BoxGeometry(1.3,.16,1.42),new T.MeshBasicMaterial())
  plate.position.set(.2,height+.08,-.9)
  body.add(plate);root.add(body)
  underbody(root,body,car)
  const shade=root.getObjectByName('underbody-occlusion')
  const {data,width,height:rows}=shade.material.map.image
  const sample=(east,south)=>data[Math.floor((.5-south/shade.geometry.parameters.height)*rows)*width+Math.floor((.5+east/shade.geometry.parameters.width)*width)]
  assert.ok(data.every((value,index)=>index%width>0&&index%width<width-1&&index>=width&&index<data.length-width||value===0))
  return {data,sample,shade,body}
}
const car={width:2,length:4},low=specimen(.09,car),raised=specimen(.58)
assert.ok(low.sample(.2,-.9)>180)
assert.ok(low.sample(.2,-.9)>raised.sample(.2,-.9)*1.5)
assert.ok(low.sample(.2,.9)<10)
assert.ok(low.sample(.72,-.9)>low.sample(-.72,-.9)*2)
const repeat=specimen(.09,car)
assert.equal(low.data,repeat.data)
assert.notEqual(low.shade.material,repeat.shade.material)
const shader={fragmentShader:T.ShaderLib.basic.fragmentShader,vertexShader:T.ShaderLib.basic.vertexShader,uniforms:{}}
low.shade.material.onBeforeCompile(shader)
low.body.rotation.set(.05,0,-.025);low.body.position.y=.08
low.shade.onBeforeRender()
const lift=shader.uniforms.contactLift.value
assert.ok(lift.x<0&&lift.y>0&&lift.z===.08)
console.log({lower:low.sample(.2,-.9),raised:raised.sample(.2,-.9),empty:low.sample(.2,.9),bytes:low.data.byteLength})

const root=low.shade.parent
const patch=new T.Mesh(new T.PlaneGeometry(.62,.67,6,6),new T.MeshBasicMaterial())
patch.name='wheel-contact'
patch.rotation.set(-Math.PI/2,0,-.36)
patch.position.set(.81,.018,-1.24)
patch.scale.set(1.06,1.21,1)
root.add(patch)
root.position.set(18,3.008,-32)
root.rotation.set(.063,-.31,-.042,'YXZ')
const sampleHeight=(east,south)=>3-.06*(east-18)-.085*(south+32)
const projection=groundProjection(root,(index,east,south,fallback,normal)=>{
  assert.equal(index,9)
  normal.set(-.06,-.085)
  return sampleHeight(east,south)+.009
})
projection.project(9)
root.updateMatrixWorld(true)
let error=0,vertices=0
for(const mesh of [low.shade,patch]){
  const position=mesh.geometry.attributes.position
  for(let index=0;index<position.count;index++){
    const world=new T.Vector3().fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld)
    const gap=world.y-sampleHeight(world.x,world.z)
    error=Math.max(error,Math.abs(gap-(mesh===patch?.015:.013)))
    vertices++
  }
}
assert.ok(error<=.00011)
const version=low.shade.geometry.attributes.position.version
projection.project(9)
assert.equal(low.shade.geometry.attributes.position.version,version)
projection.restore()
for(const mesh of [low.shade,patch]){
  const position=mesh.geometry.attributes.position
  for(let index=0;index<position.count;index++)assert.equal(position.getZ(index),0)
}
console.log({vertices,error})
