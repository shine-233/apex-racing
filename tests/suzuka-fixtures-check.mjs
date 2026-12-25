import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addSuzukaDetails} from '../suzuka-detail.js'
const path=route(tracks.find(track=>track.id==='JP'))
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSuzukaDetails(scene,path,{quality})
  const local=id=>{const item=scene.getObjectByName('suzuka-'+id);return new Mesh(item.geometry,item.material)}
  const cast=(m,a,b,distance=8)=>new Raycaster(new Vector3(...a),new Vector3(...b),0,distance).intersectObject(m)[0]
  const med=local('degner-medical'),panel=local('casio-panel'),sign=local('spoon-billboard')
  for(const z of [-2.89,-1.33,.23]){
    const front=(y,v=z)=>cast(med,[4,y,v],[-1,0,0]).point.x
    const pane=front(2.203,z+.257)
    assert(pane>2.13&&pane<2.16)
    assert(front(2.203,z+.707)>pane+.07)
    assert(front(1.31)>2.38)
  }
  for(const z of [2.083,3.017]){
    assert(cast(med,[4,2.15,z],[-1,0,0]).point.x<2.24)
    assert(cast(med,[4,3.16,z],[-1,0,0]).point.x>3)
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*1.13
    const lens=cast(panel,[x,5.17,2],[0,0,-1]).point.z
    assert(lens>=.974&&lens<1.01)
    const crest=cast(panel,[x,6.5,1.198],[0,-1,0])
    assert(crest&&crest.point.y>5.62&&crest.point.y<5.66)
    assert.equal(cast(panel,[x,5.17,1.21],[0,0,-1],.17),undefined)
    const inside=cast(panel,[x,5.17,1.198],[0,1,0])
    assert(inside&&inside.point.y>5.58&&inside.point.y<5.62)
  }
  const deck=cast(sign,[1.09,5.3,-.283],[0,-1,0],2)
  assert.equal(!!deck,quality>.8)
  if(deck)assert(Math.abs(deck.point.y-3.8535)<.001)
  if(quality>.8){
    for(const y of [4.07,4.57,4.871])assert.equal(cast(sign,[-6.37,y,-.26],[1,0,0],.74),undefined,'ladder handrails leave an exit')
    const rung=cast(sign,[-6.021,4.27,-.26],[0,-1,0],.48)
    assert(rung&&Math.abs(rung.point.y-3.879)<.001,'top rung height meets deck')
  }
  const materials=new Set()
  scene.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material)})
  for(const m of materials)m.dispose()
}
