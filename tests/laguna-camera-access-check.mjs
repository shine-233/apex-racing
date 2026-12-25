import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addLagunaDetails} from '../laguna-detail.js'

const path=route(tracks.find(({id})=>id==='US9'))
const sites=[['andretti',1],['turn-six',-1],['corkscrew-crest',1],['rainey',1]]
for(const quality of [.7,1.25])for(const slope of [0,.13]){
  const scene=new Scene(),surface=(x,z)=>.06*z+slope*x
  addLagunaDetails(scene,path,{quality,wet:false})
  scene.userData.fitWoodlandRoots(surface)
  for(const [site,side] of sites){
    const original=scene.getObjectByName('laguna-'+site)
    assert.ok(original)
    const mesh=new Mesh(original.geometry,original.material)
    const cast=(x,y,z,dx,dy,dz,far)=>new Raycaster(new Vector3(x,y,z),new Vector3(dx,dy,dz),0,far).intersectObject(mesh)
    const down=(x,z)=>cast(x,21,z,0,-1,0,42)[0]?.point.y
    const level=down(side*2.13,-1.42),base=down(side*2.13,2.12)
    assert.ok(Number.isFinite(level)&&Number.isFinite(base)&&level>base+1.5)
    const steps=Math.max(8,Math.ceil((level-base)/.205)),pitch=2.84/steps
    for(let i=0;i<steps;i++){
      const y=down(side*2.13,1.87-(i+.5)*pitch)
      assert.ok(Math.abs(y-(base+(i+1)*(level-base)/steps))<.018)
    }
    // Sample the turn through the deck guard at waist height and the threshold below.
    assert.equal(cast(side*1.19,level+.64,-1.38,side,0,0,1.11).length,0)
    const threshold=cast(side*1.594,level+.35,-1.38,0,-1,0,.5)[0]?.point.y
    assert.ok(Math.abs(threshold-level)<.012)
    assert.ok(cast(side*1.24,level+.9,.29,side,0,0,.5).length,'guard remains along the rest of the deck')
    assert.ok(cast(side*1.24,level+1,-1.78,side,0,0,1.49).length,'end of landing is guarded')
  }
  const materials=new Set()
  scene.traverse(({geometry,material})=>{geometry?.dispose();if(material)materials.add(material)})
  for(const material of materials)material.dispose()
}
console.log('Laguna Seca camera platforms have a continuous stair and landing connection')
