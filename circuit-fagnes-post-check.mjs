import assert from 'node:assert/strict'
import {Scene} from 'three'
import {route,tracks} from './catalog.js'
import {circuitSites} from './circuit-sites.js'
import {addCircuitWorldDetails} from './circuit-world-details.js'

const track=tracks.find(t=>t.id==='BE'),path=route(track)
const [, , ,width,depth]=circuitSites(track).find(([name])=>name==='fagnes-marshals')
const regions={
  entrance:[-2.2,-.6,2.94,3.25,.55,2.8],
  steps:[-2.2,-.6,3.25,4.15,0,.72],
  window:[2.30,2.52,-.98,.98,.64,1.54],
  gutter:[-2.9,-2.4,-3.55,3.55,3.4,3.72],
  drain:[-3.4,-2.8,-3.1,-2.05,.2,.72],
  roofHatch:[-.65,.65,-.62,.88,3.58,3.84],
  ladder:[-3.32,-2.68,-.42,.42,.3,3.95]
}
function countRegion(position,[minX,maxX,minZ,maxZ,minY,maxY]){
  let count=0
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(x>=minX&&x<=maxX&&z>=minZ&&z<=maxZ&&y>=minY&&y<=maxY)count++
  }
  return count
}
for(const wet of [false,true]){
  const scenes=[]
  for(const quality of [.7,1.25]){
    const scene=new Scene()
    addCircuitWorldDetails(scene,path,{quality,wet})
    const post=scene.getObjectByName('spa-fagnes-marshals')
    assert.ok(post,`Fagnes post ${quality} ${wet}`)
    const position=post.geometry.attributes.position
    assert.ok(position.count>0)
    for(let i=0;i<position.count;i++){
      assert.ok(Number.isFinite(position.getX(i)))
      assert.ok(Number.isFinite(position.getY(i)))
      assert.ok(Number.isFinite(position.getZ(i)))
    }
    post.geometry.computeBoundingBox()
    const {min,max}=post.geometry.boundingBox
    assert.ok(min.x>=-width/2-.001&&max.x<=width/2+.001,'Fagnes lateral footprint')
    assert.ok(min.z>=-depth/2-.001&&max.z<=depth/2+.001,'Fagnes longitudinal footprint')
    assert.ok(countRegion(position,regions.entrance)>0,`entrance ${quality}`)
    assert.ok(countRegion(position,regions.steps)>0,`steps ${quality}`)
    assert.ok(countRegion(position,regions.window)>0,`observation window ${quality}`)
    assert.ok(countRegion(position,regions.gutter)>0,`gutter ${quality}`)
    assert.ok(countRegion(position,regions.drain)>0,`drain ${quality}`)
    assert.ok(countRegion(position,regions.roofHatch)>0,`roof hatch ${quality}`)
    if(quality>.8)assert.ok(countRegion(position,regions.ladder)>0,'inspection ladder')
    scenes.push(scene)
  }
  const low=scenes[0].getObjectByName('spa-fagnes-marshals').geometry.attributes.position.count
  const high=scenes[1].getObjectByName('spa-fagnes-marshals').geometry.attributes.position.count
  assert.ok(high>low,`detail vertex budget ${wet}`)
  for(const scene of scenes){
    for(const mesh of scene.children)mesh.geometry.dispose()
    for(const material of new Set(scene.children.map(mesh=>mesh.material)))material.dispose()
  }
}
console.log('Fagnes marshal post detail checks passed')
