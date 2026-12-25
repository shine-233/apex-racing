import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addSuzukaSpectatorSites} from '../suzuka-stands.js'
import {suzukaSites} from '../suzuka-sites.js'
import {addSpectator} from '../suzuka-spectators.js'
import {detachedStructure} from '../circuit-structures.js'

const figure=detachedStructure(true,undefined,({face})=>{
  const near=[]
  addSpectator(face,near,0,0,0,.84,.19,0xdb3022,0xc59874,0x242527,.5)
  for(const [corners,tint] of near)face(corners,tint)
})
for(const h of [.61,.94])for(const [x,z] of [[0,1],[0,-1],[1,0],[-1,0]]){
  const ray=new Raycaster(new Vector3(x,h,z+.08),new Vector3(-x,0,-z),0,1)
  assert.ok(ray.intersectObject(figure).length,'spectator has visible sides at torso and head height')
}
figure.geometry.dispose();figure.material.dispose()
const path=route(tracks.find(({id})=>id==='JP'))
for(const quality of [.7,1.25]){
  const scene=new Scene(),materials=new Set()
  addSuzukaSpectatorSites(scene,path,{quality})
  scene.userData.fitWoodlandRoots(()=>0)
  for(const site of suzukaSites(path.track).filter(s=>s.type==='stand')){
    const mesh=scene.getObjectByName(site.id),geometry=mesh.geometry
    const range=distance=>{
      scene.userData.update({x:mesh.position.x+distance,z:mesh.position.z})
      return Math.min(geometry.drawRange.count,geometry.index.count)
    }
    const far=range(300),near=range(100)
    assert.equal(near,geometry.index.count)
    assert.equal(near>far,quality>.8)
    assert.equal(range(160),near);assert.equal(range(180),far);assert.equal(range(160),far)
    assert.equal(range(140),near);assert.equal(range(1000),far);assert(!mesh.visible)
    assert(far>0&&far%3===0)
    const local=new Mesh(geometry,mesh.material)
    const x=site.span/site.blocks-site.span/2
    if(quality>.8){
      const cast=new Raycaster(new Vector3(x,3,site.depth*.5-1.615),new Vector3(0,-1,0))
      const p=cast.intersectObject(local)[0].point
      assert(Math.abs(p.y-1.09)<.001,'first half-riser sits inside the aisle')
    }
    if(site.label==='D'||site.label==='D2'){
      const x=-site.span/2+1.45+.807,y=.88+(site.rows-1)*.42+1.49+.68
      const hit=new Raycaster(new Vector3(x,y,-site.depth*.5+.5),new Vector3(0,0,-1),0,.239)
      assert.equal(hit.intersectObject(local).length>0,site.label==='D2','D2 has a separate second glyph')
    }
  }
  scene.traverse(({geometry,material})=>{geometry?.dispose();if(material)materials.add(material)})
  for(const material of materials)material.dispose()
}
