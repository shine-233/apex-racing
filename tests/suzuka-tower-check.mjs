import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addSuzukaDetails} from '../suzuka-detail.js'

const path=route(tracks.find(track=>track.id==='JP'))
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSuzukaDetails(scene,path,{quality})
  const tower=scene.getObjectByName('suzuka-hairpin-tower')
  const mesh=new Mesh(tower.geometry,tower.material)
  const ray=(point,dir,far)=>new Raycaster(new Vector3(...point),new Vector3(...dir),0,far).intersectObject(mesh)[0]
  const down=(x,y,z)=>ray([x,y,z],[0,-1,0],4)?.point.y
  for(const [x,top,dir] of [[-.825,2.95,1],[.825,5.78,-1]]){
    const y=down(x+.17,top+.6,0)
    assert(y<top-.8&&y>top-2,'landing leaves a clear stairwell')
    assert(Math.abs(down(x,top+.6,-dir*1.55)-top)<.001,'upper landing connects to stairs')
    assert(down(x+.17,top+.6,-dir*.8)>down(x+.17,top+.6,dir*.8),'flight ascends towards landing')
    if(quality>.8)for(let i=0;i<15;i++){
      const z=dir*(1.35-.18*(i+.5)),expected=top-2.83+2.83*(i+1)/16
      assert(Math.abs(down(x+.17,top+.6,z)-expected)<.001,'evenly spaced treads')
    }
  }
  assert.equal(ray([-2.37,6.32,-.44],[1,0,0],1),undefined,'catwalk enters cabin through open wall')
  assert(ray([-2.37,6.32,.81],[1,0,0],1),'solid cabin wall beyond doorway')
  assert(Math.abs(down(-2.22,7.1,-.44)-5.78)<.001,'catwalk and upper landing share a level')
  for(const x of [-1.21,-.825,-.443])for(const h of [.25,.9,1.4,2.21]){
    assert.equal(ray([x,h,2.54],[0,0,-1],1.13),undefined,'walk-in entrance remains clear below header')
  }
  assert.ok(ray([-.825,2.49,2.54],[0,0,-1],1.13),'front lintel spans entrance')
  assert(Math.abs(down(-.825,.8,2.3)-.08)<.001,'entrance step joins lower deck')
  const materials=new Set()
  scene.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material)})
  for(const material of materials)material.dispose()
}
