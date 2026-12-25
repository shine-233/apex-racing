import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {tracks,route} from '../catalog.js'
import {addSartheDetails} from '../sarthe-detail.js'

const path=route(tracks.find(({id})=>id==='FR'))
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSartheDetails(scene,path,{quality,wet:quality>1})
  scene.userData.fitWoodlandRoots(()=>0)
  const stands=scene.children.filter(mesh=>mesh.name.endsWith('spectator-stand'))
  assert.equal(stands.length,2)
  for(const source of stands){
    const mesh=new Mesh(source.geometry,source.material)
    const cast=(p,d,far=6)=>new Raycaster(new Vector3(...p),new Vector3(...d),0,far).intersectObject(mesh)[0]
    const floor=.2,landing=3.845,start=18.6,pitch=.3,count=21,rise=(landing-floor)/count
    for(const sign of [-1,1]){
      for(const x of [-9,-10.2,-11.9])assert.ok(Math.abs(cast([x,5.8,sign*17.4],[0,-1,0]).point.y-landing)<.001)
      assert.equal(cast([-7.5,landing+.84,sign*17.4],[-1,0,0],4.8),undefined,'access bridge has a clear opening')
      assert.ok(cast([-8.2,landing+1.04,0],[-1,0,0],2)?.point.x<-9.6,'rear edge remains guarded between exits')
      for(let i=0;i<count;i++){
        const pos=sign*(start+(i+.5)*pitch)
        assert.ok(Math.abs(cast([-11.87,5.8,pos],[0,-1,0]).point.y-(landing-i*rise))<.001)
      }
      assert.ok(Math.abs(cast([-11.87,2,sign*25.8],[0,-1,0]).point.y-.27)<.001)
      assert.equal(cast([-11.87,floor+.73,sign*27.4],[0,0,-sign],2),undefined,'the lower landing has an open exit')
      assert.ok(cast([-13.03,4,sign*31.8],[0,0,sign],.5),'rear downpipe is outside the stair lane')
      assert.ok(cast([-13.32,1,sign*21.3],[1,0,0],.7),'stair stringer has a support near midspan')
      assert.equal(cast([-11.87,.60,sign*25.7],[1,0,0],.87),undefined,'no posts through the lower landing')
      const signSupport=cast([-10.11,landing+.88,sign*17],[0,0,-sign],.65)
      assert.equal(Boolean(signSupport),quality>.8)
    }
  }
  for(const {geometry} of scene.children)geometry.dispose()
  scene.children[0].material.dispose()
}
