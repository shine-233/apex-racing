import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {tracks,route} from '../catalog.js'
import {addSartheDetails} from '../sarthe-detail.js'

const path=route(tracks.find(({id})=>id==='FR'))
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSartheDetails(scene,path,{quality})
  scene.userData.fitWoodlandRoots(()=>0)
  const mesh=new Mesh(scene.children[0].geometry,scene.children[0].material)
  const cast=(p,d,far=1)=>new Raycaster(new Vector3(...p),new Vector3(...d),0,far).intersectObject(mesh)[0]
  const block=30.7,count=Math.floor((block-.5)/(quality>.8 ? .88 : 2.3)),pitch=(block-.5)/count
  for(const row of [0,4,8])for(const side of [-1,1])for(const seat of [0,Math.floor(count/2),count-1]){
    const x=8.45-1.76*(row+.5),z=side*(1.35+(seat+.5)*pitch),y=.2+.405*(row+1)
    const top=cast([x+.17,y+.77,z],[0,-1,0])
    assert.ok(top.point.y-y>.25&&top.point.y-y<.3)
    assert.ok(top.face.normal.y>.9)
    const back=cast([x+.54,y+.57,z],[-1,0,0])
    assert.ok(back.face.normal.x>.9)
    if(quality>.8)assert.ok(back.face.normal.y>.1)
    const reverse=cast([x-.49,y+.57,z],[1,0,0])
    assert.ok(reverse.face.normal.x<-.9)
    assert.ok(cast([x+.44,y+.145,z],[-1,0,0],.29),'longitudinal support tube')
    if(seat===0)assert.equal(cast([x+.16,y+.26,side*.5],[0,0,side],.52),undefined,'clear central aisle')
  }
  for(const {geometry} of scene.children)geometry.dispose()
  scene.children[0].material.dispose()
}
