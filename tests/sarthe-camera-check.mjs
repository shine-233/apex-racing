import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {tracks,route} from '../catalog.js'
import {addSartheDetails} from '../sarthe-detail.js'

const path=route(tracks.find(track=>track.id==='FR'))
for(const quality of [.65,1.15]){
  const scene=new Scene()
  addSartheDetails(scene,path,{quality})
  scene.userData.fitWoodlandRoots(()=>0)
  const local=name=>new Mesh(...['geometry','material'].map(key=>scene.children.find(mesh=>mesh.name.endsWith(name))[key]))
  const ray=(mesh,x,y,z,dx,dy,dz)=>new Raycaster(new Vector3(x,y,z),new Vector3(dx,dy,dz),0,1).intersectObject(mesh)[0]
  const post=local('marshal-post')
  const lens=ray(post,.98,2.69,4,0,0,-1)
  assert.ok(Math.abs(lens.point.z-(quality>.8?3.8615:3.445))<.002)
  const hood=ray(post,.98,2.791,4,0,0,-1)
  assert.ok(Math.abs(hood.point.z-(quality>.8?3.8575:3.445))<.002)
  assert.ok(Math.abs(ray(post,1.15,1.802,4,0,0,-1).point.z-(quality>.8?3.486:3.445))<.002)
  for(const name of ['hunaudieres-spectator-stand','mulsanne-spectator-stand']){
    const stand=local(name)
    for(const side of [-1,1]){
      const bolt=ray(stand,9.027,.5,side*31.877,0,-1,0)
      assert.ok(Math.abs(bolt.point.y-(quality>.8?.291:.268))<.002)
    }
    assert.equal(ray(stand,8.95,1.4,.61,0,-1,0),undefined)
  }
  for(const mesh of scene.children)mesh.geometry.dispose()
  post.material.dispose()
}
