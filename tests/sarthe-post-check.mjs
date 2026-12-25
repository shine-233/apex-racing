import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {tracks,route} from '../catalog.js'
import {addSartheDetails} from '../sarthe-detail.js'

const path=route(tracks.find(({id})=>id==='FR'))
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSartheDetails(scene,path,{quality})
  scene.userData.fitWoodlandRoots(()=>0)
  const post=scene.children.find(mesh=>mesh.name.endsWith('marshal-post'))
  const mesh=new Mesh(post.geometry,post.material)
  const cast=(p,d,far=8)=>new Raycaster(new Vector3(...p),new Vector3(...d),0,far).intersectObject(mesh)[0]
  const near=(value,target)=>assert.ok(Math.abs(value-target)<.002)
  for(const x of [-1.9,-1.25,-.89,-.43,.16]){
    near(cast([x,2.55,0],[0,0,1]).point.z,3.424)
    near(cast([x,2.55,4.3],[0,0,-1]).point.z,3.510)
    near(cast([x,1.62,0],[0,0,1]).point.z,3.255)
    near(cast([x,3.54,0],[0,0,1]).point.z,3.255)
    near(cast([x,2.50,3.735],[0,1,0]).point.y,3.4035)
  }
  for(const x of [-2.055,.295])near(cast([x,2.41,5],[0,0,-1]).point.z,3.531)
  for(const z of [-2.4,-1.05,.05,1.39,2.53])near(cast([-4,2.54,z],[1,0,0]).point.x,-2.384)
  near(cast([1.23,6,-1.62],[0,-1,0]).point.y,quality>.8?4.7375:4.06)
  if(quality>.8){
    for(let i=0;i<7;i++)near(cast([0,4.246+i*.06,-1.62],[1,0,0]).point.x,.4815)
    assert.ok(cast([1.83,5.20,3.25],[0,0,-1],.65))
  }
  post.geometry.computeBoundingBox()
  const {max,min}=post.geometry.boundingBox
  assert.ok(max.x<=2.901&&min.x>=-2.901&&max.z<=3.901&&min.z>=-3.901)
  for(const {geometry} of scene.children)geometry.dispose()
  post.material.dispose()
}
