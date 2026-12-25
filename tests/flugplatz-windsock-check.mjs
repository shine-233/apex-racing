import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addEifelDetails} from '../eifel-detail.js'

const track=tracks.find(({id})=>id==='DE2'),path=route(track)
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addEifelDetails(scene,path,{quality,wet:false})
  const source=scene.getObjectByName('eifel-flugplatz-windsock')
  assert.ok(source,'Flugplatz landmark')
  const mesh=new Mesh(source.geometry,source.material)
  const cast=(origin,direction,far)=>new Raycaster(new Vector3(...origin),new Vector3(...direction),0,far).intersectObject(mesh)
  const height=7.8-.196*.5-.405*.25,center=.46*.25,mid=.55+2.77*.5
  const inner=cast([mid,height,center],[0,1,0],.8)[0]?.point.y
  const outer=cast([mid,height+1,center],[0,-1,0],1)[0]?.point.y
  assert.ok(inner>height+.28&&inner<height+.36,'continuous interior at the middle of the sleeve')
  assert.ok(outer-inner>.004&&outer-inner<.025,'inside and outside are separate surfaces')
  assert.equal(cast([.42,7.8,.17],[1,0,0],.44).length,0,'mouth remains open around the hanger')
  assert.equal(cast([3.48,7.199,.46],[-1,0,0],.23).length,0,'tail remains open')
  const geometries=new Set(),materials=new Set()
  scene.traverse(node=>{
    if(node.geometry)geometries.add(node.geometry)
    for(const material of [].concat(node.material??[]))materials.add(material)
  })
  for(const geometry of geometries)geometry.dispose()
  for(const material of materials)material.dispose()
  console.log('DE2 Flugplatz',quality,'open ends and sleeve surfaces sampled')
}
