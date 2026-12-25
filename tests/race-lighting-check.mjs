import assert from 'node:assert/strict'
import {BoxGeometry,Color,DirectionalLight,DoubleSide,DynamicDrawUsage,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,MeshDepthMaterial,PCFSoftShadowMap,PerspectiveCamera,RGBADepthPacking,Scene,Texture,Vector3,WebGLCoordinateSystem,WebGLRenderTarget} from 'three'
import {installRaceCascade,raceCascade} from '../race-cascade.js'
import {cacheSunShadow} from '../sun-shadow.js'
import {weatherInputs} from '../weather-volume-inputs.js'

const scene=new Scene(),sun=new DirectionalLight(),camera=new PerspectiveCamera()
const settings={quality:2,detailScale:1}
const geometry=new BoxGeometry(),material=new MeshBasicMaterial()
const fixed=new Mesh(geometry,material),car=new Mesh(geometry,material)
fixed.castShadow=car.castShadow=true
scene.add(sun,sun.target,fixed,car)
weatherInputs.set(scene,{vehicles:[{root:car}]})
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-60,right:60,top:60,bottom:-60,near:.5,far:220})
const layer=installRaceCascade(scene,sun,settings)
const draws=[]
function draw(lights,world){
  if(world===scene)return
  assert.deepEqual(world.children.map(item=>item.id),[fixed.id])
  assert.equal(fixed.parent,scene)
  const shadow=lights[0].shadow
  shadow.map??=new WebGLRenderTarget(shadow.mapSize.x,shadow.mapSize.y)
  draws.push(shadow.map.width)
}
const api=()=>({enabled:true,autoUpdate:true,type:PCFSoftShadowMap,render:draw})
const renderer={isWebGLRenderer:true,capabilities:{maxTextureSize:4096},coordinateSystem:WebGLCoordinateSystem,shadowMap:api(),domElement:new EventTarget()}
function frame(x,t){
  sun.target.position.set(x,0,0)
  sun.position.set(x+52,71,22)
  scene.updateMatrixWorld()
  scene.userData.update({clock:t})
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.updateMatrices(sun)
  scene.onBeforeRender(renderer,scene,camera)
  renderer.shadowMap.render([sun],scene,camera)
  if(!layer.params.value.w)return
  const a=layer.transform.value,b=layer.params.value
  const point=new Vector3(x+13,3,7),near=point.clone().applyMatrix4(sun.shadow.matrix)
  const far=point.applyMatrix4(layer.shadow.matrix)
  const mapped=new Vector3(near.x*a.x+a.y,near.y*a.x+a.z,near.z*b.x+a.w)
  assert.ok(far.distanceTo(mapped)<1e-6)
}
frame(0,0);frame(3,.2);frame(23,.4)
assert.deepEqual(draws,[1536]);assert.equal(layer.stats.reuses,2)
// At this solar angle the first 24 m light-space margin to run out is Y.
// A 25 m world-space translation still fits, as does 33 m (23.79 m on Y).
const initialView=layer.shadow.camera.matrixWorldInverse.clone()
const origin=new Vector3().applyMatrix4(initialView)
function projectedShift(x){return new Vector3(x,0,0).applyMatrix4(initialView).sub(origin)}
frame(25,.6);frame(33,.8)
const inside=projectedShift(33)
assert.ok(Math.abs(inside.x)<24&&Math.abs(inside.y)<24&&Math.abs(inside.z)<48)
assert.deepEqual(draws,[1536]);assert.equal(layer.stats.reuses,4)
assert.equal(layer.stats.recenters,1);assert.equal(layer.stats.changes,0)
assert.ok(layer.shadow.camera.matrixWorldInverse.equals(initialView))
// Moving one more metre crosses Y (24.51 m), with no caster change.
const outside=projectedShift(34)
assert.ok(Math.abs(outside.x)<24&&Math.abs(outside.y)>24&&Math.abs(outside.z)<48)
frame(34,1)
assert.deepEqual(draws,[1536,1536]);assert.equal(layer.stats.recenters,2)
assert.equal(layer.stats.changes,0);assert.ok(!layer.shadow.camera.matrixWorldInverse.equals(initialView))
// Changing a caster in place must redraw without moving the light frustum.
const recentered=layer.shadow.camera.matrixWorldInverse.clone()
fixed.position.y=2;frame(34,1.2)
assert.deepEqual(draws,[1536,1536,1536])
assert.equal(layer.stats.changes,1);assert.equal(layer.stats.recenters,2)
assert.ok(layer.shadow.camera.matrixWorldInverse.equals(recentered))
sun.shadow.camera.zoom=3;frame(34,1.4)
assert.equal(layer.stats.nearSpan,40);assert.equal(draws.length,3)
assert.equal(layer.stats.reuses,5)
settings.detailScale=.6;frame(35,1.6);assert.equal(layer.params.value.w,0)
sun.shadow.mapSize.set(1024,1024);settings.detailScale=1;frame(35,1.8)
assert.equal(draws.at(-1),1024)
const old=renderer.shadowMap
renderer.domElement.dispatchEvent(new Event('webglcontextlost'))
assert.equal(layer.params.value.w,0)
renderer.shadowMap=api();frame(35,2)
assert.equal(old.render,draw);assert.deepEqual(draws,[1536,1536,1536,1024,1024])
scene.userData.dispose()
assert.equal(renderer.shadowMap.render,draw);assert.equal(raceCascade(sun.shadow),undefined)
assert.equal(layer.staticScene.children.length,0);assert.equal(layer.map.value,null)
geometry.dispose();material.dispose()

// A trackside photographer pivots in front of a fixed wall. The far pass
// must clear both poses and restore the wall, without touching an unrelated
// building. The camera crew uploads matrices even on unchanged frames.
{
  const world=new Scene(),light=new DirectionalLight(),eye=new PerspectiveCamera()
  const box=new BoxGeometry(2,2,2),paint=new MeshBasicMaterial({side:DoubleSide,transparent:true})
  const crew=new InstancedMesh(box,paint,2),wall=new Mesh(box,paint),building=new Mesh(box,paint)
  crew.castShadow=wall.castShadow=building.castShadow=true
  crew.frustumCulled=false;crew.instanceMatrix.setUsage(DynamicDrawUsage);crew.count=1
  wall.position.set(-9,0,-5);building.position.set(44,0,-5)
  world.userData.sun=light
  light.position.set(0,0,160);light.shadow.mapSize.set(2048,2048)
  Object.assign(light.shadow.camera,{left:-60,right:60,top:60,bottom:-60,near:.5,far:320.5})
  light.shadow.camera.updateProjectionMatrix()
  world.add(light,light.target,crew,wall,building);world.updateMatrixWorld()
  const far=installRaceCascade(world,light,{quality:2,wet:true})
  cacheSunShadow(world,light)
  const shadowMap=api(),gl={...renderer,shadowMap,domElement:new EventTarget()}
  const previousTarget=new WebGLRenderTarget(96,64)
  let activeTarget=previousTarget,face=2,mip=1
  gl.getRenderTarget=()=>activeTarget
  gl.getActiveCubeFace=()=>face
  gl.getActiveMipmapLevel=()=>mip
  gl.setRenderTarget=(target,side,level)=>{activeTarget=target;face=side;mip=level}
  const opaque=new MeshDepthMaterial({depthPacking:RGBADepthPacking,map:new Texture()})
  const cutout=new MeshDepthMaterial({depthPacking:RGBADepthPacking,alphaTest:.5,map:opaque.map})
  const coloured=new InstancedMesh(box,paint,1),packed=new Set()
  coloured.setColorAt(0,new Color(0x676767))
  let released=0
  const submit=gl.renderBufferDirect=function(camera,scene,geometry,depth){
    assert.equal(this,gl)
    if(depth!==cutout&&!packed.has(depth)){
      packed.add(depth)
      assert.notEqual(depth,opaque);assert.equal(depth.map,null)
      depth.addEventListener('dispose',()=>released++)
    }
    return depth
  }
  const pass=[],pose=new Matrix4()
  let clock=0,nearRenders=0,abort=false
  shadowMap.render=(lights,casters)=>{
    if(casters===world){
      if(light.shadow.needsUpdate||light.shadow.autoUpdate){
        light.shadow.map??=new WebGLRenderTarget(2048,2048)
        light.shadow.updateMatrices(light);light.shadow.needsUpdate=false;nearRenders++
      }
      return
    }
    const target=far.shadow.map??=new WebGLRenderTarget(1536,1536)
    const send=(mesh,depth)=>gl.renderBufferDirect(far.shadow.camera,null,box,depth,mesh,null)
    const first=send(wall,opaque)
    assert.notEqual(send(crew,opaque),first);assert.notEqual(send(coloured,opaque),first)
    assert.equal(send(wall,opaque),first);assert.equal(send(crew,cutout),cutout)
    assert.equal(packed.size,3)
    const rect=target.scissorTest?target.scissor.clone():null
    pass.push({rect,objects:casters.children.map(item=>item.id)})
    if(abort){gl.setRenderTarget(target,0,0);throw new Error('interrupted patch')}
  }
  function update(x){
    crew.setMatrixAt(0,pose.makeTranslation(x,0,0));crew.instanceMatrix.needsUpdate=true
    world.userData.update({clock:clock+=.25})
    world.onBeforeRender(gl,world,eye);shadowMap.render([light],world,eye);world.onAfterRender(gl,world,eye)
    assert.equal(gl.renderBufferDirect,submit)
    assert.equal(far.shadow.map.scissorTest,false)
    assert.deepEqual(far.shadow.map.scissor.toArray(),[0,0,1536,1536])
  }
  update(-9)
  // Match r170's two colour passes and an edit outside the active prefix.
  paint.needsUpdate=true;paint.needsUpdate=true
  crew.setMatrixAt(1,pose.makeTranslation(17,10,-1));update(-9)
  assert.equal(pass.length,1);assert.equal(nearRenders,1)
  update(9)
  const {rect,objects}=pass.at(-1)
  assert.deepEqual(objects,[crew.id,wall.id]);assert.equal(far.stats.patches,1)
  assert.ok(rect.z*rect.w<1536**2*.01);assert.equal(nearRenders,2)
  for(const x of [-9,9])for(const dx of [-1,1])for(const dy of [-1,1]){
    const p=new Vector3(x+dx,dy,0).applyMatrix4(far.shadow.matrix).multiplyScalar(1536)
    assert.ok(p.x>=rect.x+1&&p.x<=rect.x+rect.z-1&&p.y>=rect.y+1&&p.y<=rect.y+rect.w-1)
  }
  update(220);assert.equal(pass.length,3,'clear the last in-frame pose')
  update(221);assert.equal(pass.length,3,'both poses outside the map')
  update(11);assert.equal(pass.length,4,'draw the returning pose')
  paint.shadowSide=0;update(12);assert.equal(pass.at(-1).rect,null,'depth state changed')
  abort=true;assert.throws(()=>update(16),/interrupted patch/)
  assert.ok(pass.at(-1).rect);assert.equal(far.shadow.map.scissorTest,false)
  assert.equal(gl.renderBufferDirect,submit)
  assert.equal(activeTarget,previousTarget);assert.equal(face,2);assert.equal(mip,1)
  abort=false;update(16)
  assert.equal(pass.at(-1).rect,null,'failed patch requires full refresh')
  assert.deepEqual(pass.at(-1).objects,[crew.id,wall.id,building.id])
  world.userData.dispose();light.shadow.dispose();crew.dispose();box.dispose();paint.dispose()
  assert.equal(released,3)
  previousTarget.dispose();coloured.dispose();opaque.map.dispose();opaque.dispose();cutout.dispose()
}
console.log('Race cascade projection, LOD, cache and context restoration passed')
