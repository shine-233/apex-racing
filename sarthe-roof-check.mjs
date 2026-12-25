import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {tracks,route} from './catalog.js'
import {addSartheDetails} from './sarthe-detail.js'

const path=route(tracks.find(({id})=>id==='FR'))
const tiers=new Map()
const base=6.65,half=32.5,rear=-13.10,front=13.10,drainX=-13.265,drainZ=32.16
const roofAt=x=>6.85+.34*(x-rear)/(front-rear)
const near=(actual,expected,message,tolerance=.001)=>assert.ok(Math.abs(actual-expected)<tolerance,message)
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSartheDetails(scene,path,{quality,wet:quality>.8})
  scene.userData.fitWoodlandRoots(()=>0)
  const stands=scene.children.filter(mesh=>mesh.name.endsWith('spectator-stand'))
  assert.equal(stands.length,2)
  for(const source of stands){
    const mesh=new Mesh(source.geometry,source.material)
    const cast=(p,d,far=5)=>new Raycaster(new Vector3(...p),new Vector3(...d),0,far).intersectObject(mesh)[0]
    const down=(x,z)=>cast([x,8,z],[0,-1,0],2)
    for(let rib=-4;rib<=4;rib++){
      const z=rib*(65-1.3)/8
      // The vertical tie joins the low end of each brace to the main beam.
      for(const y of [6.04,6.28,6.52]){
        const tie=cast([-.96,y,z],[-1,0,0],.5)
        if(quality>.8)near(tie?.point.x,-1.359,'brace tied back to main beam')
        else assert.equal(tie,undefined)
      }
    }
    for(const z of [12.875,28.625]){
      for(const x of [-12.6,0,12.6]){
        const roof=down(x,z)
        near(roof?.point.y,roofAt(x),'roof slopes toward rear gutter')
        assert.ok(roof.face.normal.y>.999&&roof.face.normal.x<0)
      }
      const underside=cast([0,6.5,z],[0,1,0],1)
      near(underside?.point.y,roofAt(0)-.12,'underside follows the same slope')
      assert.ok(underside.face.normal.y<-.999)
    }
    const seam=-half+10*65/61
    near(down(0,seam)?.point.y,roofAt(0)+(quality>.8?.0325:0),'standing seam only on high quality')
    const profile=cast([0,roofAt(0)-.075,33],[0,0,-1],1)
    near(profile?.point.z,half,'roof end is closed')
    near(down(drainX,0)?.point.y,base+.029,'gutter channel has a floor')
    for(const side of [-1,1]){
      const z=side*drainZ
      near(down(drainX,z)?.point.y,base-.078,'outlet lies below gutter floor')
      near(down(drainX,z-side*.21)?.point.y,base+.029,'gutter floor spans beside outlet')
      const pipe=cast([-13.03,4,z-side*.28],[0,0,side],.5)
      assert.ok(pipe&&Math.abs(pipe.point.z-z)<.07,'existing downpipe reaches each outlet')
    }
    const count=source.geometry.attributes.position.count
    if(tiers.has(source.name))assert.ok(count>tiers.get(source.name))
    tiers.set(source.name,count)
  }
  for(const {geometry} of scene.children)geometry.dispose()
  scene.children[0].material.dispose()
}
console.log('Sarthe stand roof slope, folded skins, seams and gutters sampled')
