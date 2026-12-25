import assert from 'node:assert/strict'
import {Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from './catalog.js'
import {drainGrate,monzaDrainage} from './monza-drainage.js'
import {circuitGrate} from './tyres.js'

const path=route(tracks.find(track=>track.id==='IT'))
const origin=path.get(Math.round(3027/path.step)),p=new Vector3()
const site=monzaDrainage(path)
assert.equal(site,circuitGrate(path))
const down=new Vector3(0,-1,0)
function probe(mesh,along,across){
  const position=(site.station+along)/path.step,index=Math.floor(position)
  const point=i=>{
    const row=path.get(i),x=site.side*(row.width+site.shoulder+across)
    return new Vector3(row.x+x*row.rx,row.y-x*row.bank+1,row.z+x*row.rz)
  }
  const from=point(index).lerp(point(index+1),position-index)
  return new Raycaster(from,down,0,2).intersectObject(mesh)[0]
}
for(const quality of [.8,2])for(const wet of [false,true]){
  const scene=new Scene()
  path.track.addMonzaDetails(scene,path,{quality,wet})
  const gutter=scene.getObjectByName('monza-serraglio-gutter')
  for(const along of [-.99,0,.99])for(const across of [-.99,0,.99]){
    assert.equal(probe(gutter,along*drainGrate.halfLength,across*drainGrate.halfWidth),undefined,
      'the procedural shoulder must leave the simulated inlet unobstructed')
  }
  for(const side of [-1,1]){
    assert.ok(probe(gutter,0,side*(drainGrate.halfWidth+.024)))
    assert.ok(probe(gutter,side*(drainGrate.halfLength+.025),0))
    for(const spacing of [9,21,39])assert.ok(probe(gutter,side*spacing,0).distance<.991)
  }
  const {position}=gutter.geometry.attributes
  let maxOffset=0,inside=0
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i)
    const across=(p.x-origin.x)*origin.rx+(p.z-origin.z)*origin.rz
    maxOffset=Math.max(maxOffset,Math.abs(across))
    assert.ok(Math.abs(across)<13,'a transverse offset escaped the Serraglio guardrail')
  }
  assert.ok(gutter.geometry.boundingSphere.radius<65)
  for(const point of path.points){
    scene.userData.update(point)
    if(gutter.visible)inside++
  }
  assert.ok(inside>0&&inside<path.count*.15)
  scene.userData.update(origin)
  assert.ok(gutter.visible)
  scene.userData.update(path.get(0))
  assert.ok(!gutter.visible)
  for(const name of ['straight-roofs','straight-parapet']){
    const {geometry}=scene.getObjectByName('monza-'+name)
    const {coarse}=geometry.userData
    assert.equal(geometry.drawRange.count,geometry.index.count)
    assert.ok(coarse>0&&coarse<=geometry.index.count&&coarse%3===0)
    const row=path.get(0)
    scene.userData.update({x:row.x+207*row.rz+120*row.rx,z:row.z-207*row.rx+120*row.rz})
    // Both sides of the trigger use the footprint including the garage ends.
    scene.userData.update({x:row.x+220*row.rx,z:row.z+220*row.rz})
    assert.equal(geometry.drawRange.count,coarse)
    scene.userData.update(row)
    assert.equal(geometry.drawRange.count,geometry.index.count)
  }
  console.log({quality,wet,maxOffset,radius:gutter.geometry.boundingSphere.radius,inside,count:path.count})
  scene.userData.dispose?.()
  for(const mesh of scene.children)mesh.geometry.dispose()
  for(const material of new Set(scene.children.map(mesh=>mesh.material)))material.dispose()
}
