import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addSuzukaPark} from '../suzuka-park.js'

const path=route(tracks.find(t=>t.id==='JP'))
const reference=[]
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSuzukaPark(scene,path,{quality})
  scene.userData.fitWoodlandRoots(()=>0)
  const park=scene.getObjectByName('suzuka-amusement-coaster')
  const track=park.getObjectByName('suzuka-park-rails')
  const local=new Mesh(track.geometry,track.material)
  const cast=(x,y,z,sign=-1)=>new Raycaster(new Vector3(x,y,z),new Vector3(0,sign,0)).intersectObject(local)[0]?.point.y
  // Check a station section between rafters, away from the ridge cover.
  for(const s of [-1,1]){
    const samples=[.5,1.5,2.5].map(d=>cast(.54,11,-37+d*s))
    assert(samples[0]>samples[1]&&samples[1]>samples[2])
    assert(Math.abs(samples[0]+samples[2]-2*samples[1])<1e-4)
    assert(Math.abs(samples[1]-cast(.54,6,-37+1.5*s,1)-.13)<1e-4)
  }
  const top=4.1+.27
  assert(Math.abs(cast(6.43,6,-33.32)-top)<.001)
  assert(Math.abs(cast(5.77,6,-33.32)-top)<.001)
  for(const x of [5.94,6.43,6.86]){
    const opening=new Raycaster(new Vector3(x,top+.84,-32.98),new Vector3(0,0,-1),0,.92)
    assert.equal(opening.intersectObject(local).length,0,'clear boarding gate at the landing')
    for(const z of [-33.73,-33.74])assert(Math.abs(cast(x,6,z)-top)<.001,'flush landing')
  }
  const cars=park.children.filter(o=>o.name==='suzuka-coaster-car')
  assert.equal(cars.length,quality>.8?4:2)
  const update=clock=>scene.userData.update({x:park.position.x,z:park.position.z,clock})
  for(const [i,t] of [0,2,8,11,21,47,120,0].entries()){
    update(t)
    const lead=cars[0].matrix
    if(quality>.8)assert(lead.equals(reference[i]),'same phase in both detail levels')
    else reference.push(lead.clone())
    for(const car of cars)assert(Math.abs(car.matrix.determinant()-1)<1e-6)
    const a=new Vector3().setFromMatrixPosition(lead),b=new Vector3().setFromMatrixPosition(cars[1].matrix)
    assert(Math.abs(a.distanceTo(b)-2.34)<.17)
  }
  const first=cars[0].matrix.clone()
  scene.userData.update({x:park.position.x+5000,z:park.position.z,clock:17})
  assert(!park.visible&&cars[0].matrix.equals(first))
  update(17);assert(park.visible&&!cars[0].matrix.equals(first))
  update(NaN);assert(cars[0].matrix.equals(first))
  track.geometry.dispose();cars[0].geometry.dispose();track.material.dispose()
}
