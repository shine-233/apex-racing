import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addSuzukaDetails} from '../suzuka-detail.js'
const path=route(tracks.find(track=>track.id==='JP'))
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSuzukaDetails(scene,path,{quality})
  const m=scene.getObjectByName('suzuka-park-observation-tower')
  const mesh=new Mesh(m.geometry,m.material)
  const down=(x,y,z,d=.94)=>new Raycaster(new Vector3(x,y,z),new Vector3(0,-1,0),0,d).intersectObject(mesh)[0]
  for(const [i,y] of [1.4,4.82,8.24,11.66,15.24].entries()){
    const x=i%2===0?.91:-.91
    assert.equal(down(x,y+.5,.57),undefined,'open hatch')
    assert(Math.abs(down(-x,y+.5,.57).point.y-y)<.001,'other side is a landing')
    assert(Math.abs(down(x,y+.5,.814).point.y-y-.0225)<.001,'top rung reaches slab')
    assert(Math.abs(down(x,y+1.25,.995).point.y-y-1.065)<.001,'rear guardrail')
    assert.equal(down(x,y+.985,.145,.88),undefined,'front exit remains clear')
  }
  const materials=new Set()
  scene.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material)})
  for(const m of materials)m.dispose()
}
