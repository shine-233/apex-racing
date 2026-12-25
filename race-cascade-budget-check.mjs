import assert from 'node:assert/strict'
import {MeshBasicMaterial,Mesh,Texture,BoxGeometry,WebGLCoordinateSystem,WebGLRenderTarget,DirectionalLight,PerspectiveCamera,PCFSoftShadowMap,Scene,RenderTarget,DepthTexture,WebGPUCoordinateSystem} from 'three'
import {installRaceCascade} from './race-cascade.js'

const scene=new Scene(),sun=new DirectionalLight(),view=new PerspectiveCamera()
sun.position.set(50,80,10);sun.updateMatrixWorld()
sun.shadow.mapSize.set(2048,2048)
const settings={quality:2,detailScale:1}
const layer=installRaceCascade(scene,sun,settings)
const renderer={isWebGPURenderer:true,coordinateSystem:WebGPUCoordinateSystem,capabilities:{maxTextureSize:4096},shadowMap:{enabled:true,type:PCFSoftShadowMap}}
let initializations=0
renderer.initRenderTarget=map=>{
  assert.equal(map,layer.shadow.map)
  assert.deepEqual([map.width,map.height],[1,1])
  initializations++
}
const prepare=()=>layer.prepare(renderer,view)
layer.bind(renderer)
const depth=new DepthTexture(1,1),target=new RenderTarget(1,1,{depthTexture:depth})
layer.shadow.map=target
let disposals=0
target.addEventListener('dispose',()=>disposals++)
assert.equal(prepare(),true);layer.commit()
assert.equal(target.width,1536)
renderer.shadowMap.enabled=false;assert.equal(prepare(),false)
assert.equal(target.width,1536,'temporary pass override retains far storage')
renderer.shadowMap.enabled=true
settings.detailScale=.65
assert.equal(prepare(),false)
assert.deepEqual([target.width,target.height,layer.stats.texels,layer.params.value.w],[1,1,1,0])
assert.equal(layer.map.value,null)
assert.equal(initializations,1)
const released=disposals
assert.equal(prepare(),false);assert.equal(disposals,released)
assert.equal(initializations,1)
settings.detailScale=1;sun.shadow.mapSize.set(1024,1024)
assert.equal(prepare(),true)
assert.equal(layer.params.value.w,0,'no sampling before the new draw is complete')
layer.commit()
assert.equal(layer.params.value.w,1)
assert.equal(layer.map.value,target.texture)
assert.equal(layer.shadow.map,target);assert.equal(target.depthTexture,depth)
assert.deepEqual([target.width,target.height],[1024,1024])
sun.shadow.mapSize.set(512,512);assert.equal(prepare(),false);assert.equal(target.width,1)
scene.userData.dispose()

// A new alpha mask can have the same version as the prior atlas. Changes
// to UV transforms and thresholds also alter the silhouette without an upload.
{
  const world=new Scene(),source=new DirectionalLight(),camera=new PerspectiveCamera()
  const leaf=new MeshBasicMaterial({alphaTest:.5,map:new Texture(),alphaMap:new Texture()})
  const tree=new Mesh(new BoxGeometry(),leaf)
  tree.castShadow=true;tree.frustumCulled=false
  world.add(source,source.target,tree);world.updateMatrixWorld()
  source.shadow.mapSize.set(2048,2048)
  const options={quality:2,detailScale:1}
  const far=installRaceCascade(world,source,options)
  const gl={isWebGLRenderer:true,coordinateSystem:WebGLCoordinateSystem,capabilities:{maxTextureSize:4096},shadowMap:{enabled:true,type:PCFSoftShadowMap}}
  far.bind(gl);far.shadow.map=new WebGLRenderTarget(1,1)
  let clock=0
  function draw(expected){
    world.userData.update({clock:clock+=.25})
    const redraw=far.prepare(gl,camera)
    assert.equal(redraw,expected)
    if(redraw)far.commit()
  }
  draw(true);draw(false)
  const atlas=leaf.map;leaf.map=new Texture();assert.equal(leaf.map.version,atlas.version)
  draw(true);draw(false)
  leaf.map.offset.x=.125;draw(true);draw(false)
  leaf.alphaMap.needsUpdate=true;draw(true);draw(false)
  leaf.alphaTest=.35;draw(true);draw(false)
  leaf.opacity=.75;draw(true);draw(false)
  const geometry=tree.geometry
  geometry.setAttribute('position',geometry.attributes.position.clone());draw(true);draw(false)
  geometry.setIndex(geometry.index.clone());draw(true);draw(false)
  geometry.setAttribute('uv',geometry.attributes.uv.clone());draw(true);draw(false)
  geometry.attributes.uv.needsUpdate=true;draw(true);draw(false)
  leaf.alphaMap.channel=1
  geometry.setAttribute('uv1',geometry.attributes.uv.clone());draw(true);draw(false)
  geometry.attributes.uv1.needsUpdate=true;draw(true);draw(false)
  leaf.alphaMap.dispose();leaf.alphaMap=null;draw(true);draw(false)
  leaf.alphaTest=0;draw(true);draw(false)
  leaf.map.offset.y=.25;geometry.attributes.uv.needsUpdate=true;draw(false)
  options.detailScale=.5;draw(false);assert.equal(far.staticScene.children.length,0)
  assert.equal(far.shadow.map.width,1);assert.equal(far.map.value,null)
  options.detailScale=1;draw(true);assert.equal(far.stats.casters,1)
  world.userData.dispose();assert.equal(far.stats.texels,0)
  tree.geometry.dispose();leaf.map.dispose();atlas.dispose();leaf.dispose()
}
