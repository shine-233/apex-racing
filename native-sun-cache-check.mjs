import assert from 'node:assert/strict'
import {BoxGeometry,CanvasTexture,DirectionalLight,InstancedMesh,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,Texture,WebGPUCoordinateSystem} from 'three'
import {cacheSunShadow} from './sun-shadow.js'

globalThis.self??=globalThis
globalThis.navigator??={userAgent:''}
const {installNativeSun}=await import('./native-sun.js')
const scene=new Scene(),sun=new DirectionalLight(),view=new PerspectiveCamera()
const atlas=new CanvasTexture({}),leaf=new MeshBasicMaterial({map:atlas,alphaTest:.5})
const tree=new Mesh(new BoxGeometry(),leaf)
tree.castShadow=true;tree.frustumCulled=false
scene.add(sun,sun.target,tree);scene.updateMatrixWorld()
let depth,disposed=0
const renderer={library:{lightNodes:new Map()},shadowMap:{enabled:true,autoUpdate:true},
  _nodes:{needsRefresh(entry){return !!entry.changed}},
  _handleObjectFunction(object,material){depth=material}}
cacheSunShadow(scene,sun)
sun.shadow.map={width:512,height:512}
sun.shadow.mapSize.set(512,512)
function capture(){
  sun.shadow.needsUpdate=false
  scene.onBeforeRender(renderer,scene,view)
  return sun.shadow.needsUpdate
}
assert.ok(capture());assert.ok(!capture())
leaf.opacity=.35;assert.ok(capture());assert.ok(!capture())

const shadow=installNativeSun(renderer)
const track=new Scene(),light=new DirectionalLight()
track.userData.sun=light;light.castShadow=true
Object.assign(renderer,{isWebGPURenderer:true,_compilationPromises:[],initRenderTarget(){}})
shadow.configure(track)
track.onBeforeRender(renderer,track,view)
const entries=Array.from({length:3},()=>({object:{receiveShadow:true}}))
const check=entry=>renderer._nodes.needsRefresh(entry)
for(const entry of entries){assert.ok(check(entry));assert.ok(!check(entry))}
for(const size of [1536,1024,512,2048]){
  light.shadow.map.setSize(size,size)
  for(const entry of entries.slice(0,2)){assert.ok(check(entry));assert.ok(!check(entry))}
  light.shadow.map.setSize(size,size)
  assert.ok(!check(entries[0]),'unchanged size must not refresh all static receivers')
}
assert.ok(check(entries[2]),'previously culled receiver rebinds on return')
assert.ok(!check(entries[2]))
entries[0].changed=true;assert.ok(check(entries[0]))
assert.ok(!check({object:{receiveShadow:false}}))
// Exercise the actual near draw after compile. Its track marker selects the
// shared matrix stream, while only the main perspective view may use Hi-Z.
const markers=new InstancedMesh(tree.geometry,leaf,30)
markers.castShadow=true
track.add(light,light.target,markers)
track.updateMatrixWorld()
let nearDraws=0
Object.assign(renderer,{_compilationPromises:null,coordinateSystem:WebGPUCoordinateSystem,
  getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget(){},
  render(world,camera){
    nearDraws++
    assert.notEqual(world,track)
    assert.equal(world.userData.sun,light,'near depth must retain the race instance layout')
    assert.deepEqual(world.children,[markers])
    assert.equal(markers.parent,track)
    assert.equal(camera,light.shadow.camera)
    assert.ok(camera.isOrthographicCamera&&!camera.isPerspectiveCamera)
    assert.equal(shadow.passes.get(camera),view)
    assert.ok(view.isPerspectiveCamera)
  }})
track.onBeforeRender(renderer,track,view)
assert.equal(nearDraws,1)
assert.ok(!shadow.passes.has(light.shadow.camera))
markers.dispose()
shadow.release(track)
function draw(changed){
  const previous=depth
  shadow.draw(tree,scene,sun.shadow.camera,tree.geometry,leaf,leaf)
  assert.equal(previous!==depth,changed)
  if(previous!==depth)depth.addEventListener('dispose',()=>disposed++)
}
draw(true);draw(false)
leaf.map.offset.x=.1;leaf.opacity=.62;draw(false)
leaf.map=new CanvasTexture({});draw(true);draw(false)
leaf.map.channel=1;draw(true);draw(false)
leaf.alphaMap=new Texture();draw(true);draw(false)
leaf.alphaMap.channel=1;draw(true);draw(false)
leaf.alphaTest=0;draw(true);draw(false)
leaf.dispose();assert.equal(disposed,6)
atlas.dispose();leaf.map.dispose();leaf.alphaMap.dispose();tree.geometry.dispose()
console.log('Shadow cache follows opacity, atlas and alpha UV bindings and releases stale native casters.')
