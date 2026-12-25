import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addEifelDetails} from '../eifel-detail.js'

const path=route(tracks.find(track=>track.id==='DE2'))
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addEifelDetails(scene,path,{quality})
  function cast(name){
    const model=scene.getObjectByName('eifel-'+name)
    assert.ok(model,name)
    const mesh=new Mesh(model.geometry,model.material)
    return (origin,direction,far=2)=>new Raycaster(new Vector3(...origin),new Vector3(...direction),0,far).intersectObject(mesh)[0]?.point
  }
  const stone=cast('schwedenkreuz')
  for(let i=0;i<40;i++)assert.ok(stone([.043,.425+i*.101,1],[0,0,-1]),'solid upright up to cap')
  assert.ok(stone([1,3.11,1],[0,0,-1]))
  assert.ok(!stone([1,3.7,1],[0,0,-1]))
  const bridge=cast('aremberg-bridge')
  for(const side of [-1,1])for(let k=-3;k<=3;k++){
    const z=1.47*k
    for(const y of [5.724,5.844,5.961]){
      const point=bridge([12*side,y,z],[side,0,0])
      assert.ok(point&&Math.abs(point.x)>12.96&&Math.abs(point.x)<13.1,'individual girder bearing')
    }
    assert.ok(Math.abs(bridge([.82,0,z],[0,1,0],9).y-6.005)<.002,'road clearance')
  }
  for(const [name,front,right,tread] of [['breidscheid-inn',6.93,4.635,.25],['breidscheid-house',5.335,3.815,.18]]){
    const home=cast(name)
    for(let i=0;i<3;i++){
      const z=front+.153+(2.5-i)*tread
      assert.ok(Math.abs(home([.52,.8,z],[0,-1,0]).y-.12*(i+1))<.002,'three increasing solid steps')
      assert.ok(Math.abs(home([1.4,.054,z],[-1,0,0]).x-1)<.002,'support below every tread')
    }
    if(quality>.8)for(const side of [-1,1])for(const end of [-1,1]){
      const point=home([side*(right+1),1.52,end*(front-.26)],[-side,0,0])
      assert.ok(point&&Math.abs(point.x)>right+.2,'downpipe by each corner')
    }
  }
  const geometries=new Set(),materials=new Set()
  scene.traverse(node=>{
    if(node.geometry)geometries.add(node.geometry)
    for(const material of [].concat(node.material??[]))materials.add(material)
  })
  for(const geometry of geometries)geometry.dispose()
  for(const material of materials)material.dispose()
}