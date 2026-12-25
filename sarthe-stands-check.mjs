import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {tracks,route} from './catalog.js'
import {addSartheDetails} from './sarthe-detail.js'

const path=route(tracks.find(({id})=>id==='FR'))
const tiers=new Map()
for(const quality of [.7,1.25]){
  const scene=new Scene(),terrain=(x,z)=>x*.09-z*.05
  addSartheDetails(scene,path,{quality})
  addSartheDetails(scene,path,{quality})
  scene.userData.fitWoodlandRoots(terrain)
  assert.equal(scene.children.length,3,'the original three sites remain')
  for(const source of scene.children){
    const isStand=source.name.endsWith('spectator-stand'),width=isStand?27:5.8,depth=isStand?66:7.8
    const local=new Mesh(source.geometry,source.material)
    const cast=(p,d,near=0,far=80)=>new Raycaster(new Vector3(...p),new Vector3(...d),near,far).intersectObject(local)[0]
    for(const x of [-width/2+.045,0,width/2-.045])for(const z of [-depth/2+.05,0,depth/2-.05]){
      const world=new Vector3(x,0,z).applyMatrix4(source.matrix)
      const ground=terrain(world.x,world.z)-source.position.y
      source.geometry.computeBoundingBox()
      assert.ok(source.geometry.boundingBox.min.y<ground-.18,'foundation extends below the surface')
    }
    if(isStand){
      for(let row=0;row<9;row++){
        const edge=8.45-row*1.76
        for(let i=0;i<3;i++){
          const hit=cast([edge-(i+.5)*1.76/3,5.6,.64],[0,-1,0])
          assert.ok(Math.abs(hit.point.y-(.2+(row+(i+1)/3)*.405))<.013)
        }
      }
      assert.equal(cast([9.7,.76,.59],[-1,0,0],0,1.05),undefined,'central entrance remains open')
      assert.ok(cast([.65,.7,16],[0,1,0],5,7)?.point.y>=6.5,'raised roof leaves headroom over seats')
      const count=source.geometry.attributes.position.count
      if(tiers.has(source.name))assert.ok(count>tiers.get(source.name))
      tiers.set(source.name,count)
    }else{
      const pane=cast([-5,2.54,.12],[1,0,0])
      assert.ok(pane&&pane.point.x>-2.43&&pane.point.x<-2.3,'glass panes face the route')
      const forward=cast([-.95,2.54,5],[0,0,-1])
      assert.ok(forward&&forward.point.z>3.45,'approach side has an observation pane')
    }
  }
  const stands=scene.children.filter(mesh=>mesh.name.endsWith('spectator-stand'))
  const {geometry:first}=stands[0],{geometry:second}=stands[1]
  const buffers=new Set(stands.flatMap(({geometry})=>[geometry.index,...Object.values(geometry.attributes)]))
  const bytes=[...buffers].reduce((sum,attr)=>sum+attr.array.byteLength,0)
  const close=first.index.count-first.drawRange.start,distant=first.drawRange.start
  console.log({quality,bytes,close:close/3,distant:distant/3})
  if(!process.argv.includes('--profile')){
    assert.equal(buffers.size,4)
    assert.notEqual(first.drawRange,second.drawRange)
    assert.ok(distant>0&&distant<close*.23)
    const ranges=geometry=>[geometry.drawRange.start,geometry.drawRange.count]
    for(const mesh of stands){
      const {geometry,position:{x,z}}=mesh
      const visit=offset=>{scene.userData.update({x:x+offset,z});return ranges(geometry)}
      assert.deepEqual(visit(2),[distant,close])
      assert.deepEqual(visit(320),[distant,close])
      assert.deepEqual(visit(341),[0,distant])
      assert.deepEqual(visit(320),[0,distant])
      const local=new Mesh(geometry,mesh.material)
      const cast=(x,y,z)=>new Raycaster(new Vector3(x,y,z),new Vector3(0,-1,0),0,2).intersectObject(local)[0]
      for(const side of [-1,1]){
        for(let i=0;i<9;i++){
          const x=8.45-(i+.5)*1.76,y=.2+(i+1)*.405
          const seat=cast(x,y+.8,side*12)
          assert.ok(seat&&seat.point.y>y+.3&&seat.point.y<y+.68,'coloured bank')
          assert.ok(Math.abs(cast(x,y+.8,side*.6).point.y-y)<.001,'open aisle')
        }
        const top=cast(7.64,8,side*31)
        assert.ok(Math.abs(top.point.y-(6.85+.34*(7.64+13.1)/26.2))<.001,'roof slope')
      }
      visit(1600);assert.equal(mesh.visible,false)
      assert.deepEqual(visit(299),[distant,close])
      assert.equal(mesh.visible,true)
    }
  }
  for(const {geometry} of scene.children)geometry.dispose()
  scene.children[0].material.dispose()
}
console.log('Sarthe terrain foundations, stairs, roof clearance and observation panes sampled')
