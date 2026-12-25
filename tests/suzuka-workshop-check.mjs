import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addSuzukaSpectatorSites} from '../suzuka-stands.js'
const path=route(tracks.find(({id})=>id==='JP'))
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSuzukaSpectatorSites(scene,path,{quality})
  scene.userData.fitWoodlandRoots((x,z)=>.05*x-.04*z)
  const object=scene.getObjectByName('suzuka-hairpin-workshops')
  assert.ok(object)
  const mesh=new Mesh(object.geometry,object.material)
  const cast=(p,d,far=20)=>new Raycaster(new Vector3(...p),new Vector3(...d),0,far).intersectObject(mesh)[0]
  assert.equal(cast([0,1,6],[0,0,-1],12),undefined,'alley open through the full building depth')
  assert.equal(cast([-9.1,1.8,5.8],[0,0,-1],2),undefined,'open bay has an actual doorway')
  assert.ok(cast([-9.1,1.8,5.8],[0,0,-1],11).point.z<0,'open bay reveals recessed interior')
  assert.ok(cast([9.1,1.8,5.8],[0,0,-1],2).point.z>4.7,'opposite bay remains closed')
  for(const center of [-9.1,9.1])for(const shift of [-6,0,6]){
    const ridge=cast([center+shift,8,0],[0,-1,0]).point.y
    const eave=cast([center+shift,8,4.8],[0,-1,0]).point.y
    assert.ok(ridge>5.4&&ridge-eave>.95,'ridge runs along the long axis')
  }
  if(quality>.8){
    for(const center of [-9.1,9.1])for(const sign of [-1,1]){
      const wall=center+sign*7.62
      const louvre=cast([wall+sign*.55,4.685,0],[-sign,0,0],.6)
      const window=cast([wall+sign*.55,2.67,1.72],[-sign,0,0],.6)
      assert.ok(louvre&&(louvre.point.x-wall)*sign>.05,'gable vent projects beyond plaster')
      assert.ok(window&&(window.point.x-wall)*sign>.065,'side glazing sits in its own frame')
    }
    const fixture=cast([-9.1,2,1.17],[0,1,0],2)
    assert.ok(fixture&&fixture.point.y>3.62&&fixture.point.y<3.73,'suspended light above open bay')
    const door=cast([-9.1,3.339,5.8],[0,0,-1],1.35)
    assert.ok(door&&door.point.z>4.7,'shutter head fills the gap below the lintel')
    const stripe=cast([-9.1+1.61,1,1],[0,-1,0],1)
    assert.ok(stripe&&Math.abs(stripe.point.y-.12)<.001,'painted parking line')
  }
  for(const center of [-9.1,9.1])for(const sign of [-1,1]){
    const nearEdge=center+sign*6.94
    const door=cast([nearEdge,1.31,5.8],[0,0,-1],1.3)
    assert.ok(door&&Math.abs(door.point.z-4.87)<.001,'outermost shutter remains visible to its jamb')
    const pier=cast([center+sign*7.33,1.31,5.8],[0,0,-1],1.3)
    assert.ok(pier&&Math.abs(pier.point.z-4.9)<.001,'outer pier meets shutter without covering its edge')
  }
  const materials=new Set()
  scene.traverse(({geometry,material})=>{geometry?.dispose();if(material)materials.add(material)})
  for(const material of materials)material.dispose()
}
console.log('Suzuka workshops retain the open alley, open bay and longitudinal ridges')
