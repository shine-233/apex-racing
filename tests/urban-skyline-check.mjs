// Run with node tests/urban-skyline-check.mjs after all scene programs are complete.
import assert from 'node:assert/strict'
import {Scene,FogExp2,Vector3} from 'three'
import {tracks,route} from '../catalog.js'
import {routeRegions} from '../landscape-routes.js'
import {installUrbanSkyline} from '../urban-skyline.js'

const expected={AZ:2,SG:2,SA:1,BH:1,QA:1,AE:2,US2:1,US3:1,ES2:1,CN:1}
let districts=0,samples=0
for(const [id,count] of Object.entries(expected)){
  const path=route(tracks.find(track=>track.id===id))
  const wetScene=new Scene()
  installUrbanSkyline(wetScene,path,{wet:true,quality:1})()
  assert.equal(wetScene.children.length,0,id+' rain')
  let lowTriangles=0
  for(const quality of [.7,1]){
    const scene=new Scene()
    scene.fog=new FogExp2(0xbcd0dd,.0021)
    scene.userData.sunOffset=new Vector3(75,51,-31)
    let updates=0,cleanups=0,disposed=0
    const update=()=>updates++,dispose=()=>cleanups++
    Object.assign(scene.userData,{update,dispose})
    const release=installUrbanSkyline(scene,path,{quality,wet:false})
    const root=scene.getObjectByName('urban-skyline-'+id)
    assert.equal(root.children.length,count,id+' districts')
    const material=root.children[0].material
    material.addEventListener('dispose',()=>disposed++)
    let triangles=0
    const start=path.get(0),[lat,lon]=root.userData.origin
    const anchors=new Map()
    for(const mesh of root.children){
      // The terrain survey records the bearing of world -Z independently of
      // the grid direction. Both layers should agree even on Shanghai's +X grid.
      const {reference:[north,east],anchorDistance}=mesh.userData
      const azimuth=Math.atan2((east-lon)*Math.cos((north+lat)*Math.PI/360),north-lat)
      const bearing=azimuth-routeRegions[id][0]
      anchors.set(mesh,{x:start.x+anchorDistance*Math.sin(bearing),z:start.z-anchorDistance*Math.cos(bearing)})
      const geometry=mesh.geometry
      assert.equal(mesh.material,material)
      assert.equal(geometry.index.count%3,0,id+' indices')
      assert.ok(geometry.index.count>0)
      assert.equal(geometry.attributes.position.count,geometry.attributes.color.count)
      assert.ok(geometry.attributes.position.array.every(Number.isFinite))
      assert.ok(geometry.attributes.color.array.every(Number.isFinite))
      assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))
      geometry.addEventListener('dispose',()=>disposed++)
      triangles+=geometry.index.count/3
    }
    if(quality<.8)lowTriangles=triangles
    else assert.ok(triangles>=lowTriangles)
    let visits=0
    for(let station=0;station<path.count;station+=16){
      const point=path.get(station)
      scene.userData.update(point);visits++
      for(const mesh of root.children){
        const {position,scale,geometry}=mesh
        const range=Math.hypot(position.x-point.x,position.z-point.z)
        assert.ok(range>540&&range<=1250.001,id+' radial bounds')
        assert.ok(scale.x>0&&scale.x<=1&&scale.x===scale.y&&scale.y===scale.z)
        // Undo range compression. Site headings round to 0.001 degrees.
        const anchor=anchors.get(mesh)
        const x=point.x+(position.x-point.x)/scale.x,z=point.z+(position.z-point.z)/scale.z
        assert.ok(Math.hypot(x-anchor.x,z-anchor.z)<.25,mesh.name+' terrain alignment at sample '+station)
        const {center,radius}=geometry.boundingSphere
        assert.ok(range+(center.length()+radius)*scale.x<2600,id+' clip plane')
        assert.ok(geometry.drawRange.count>0,id+' draw count')
        samples++
      }
    }
    assert.equal(updates,visits)
    if(quality<.8){release();release();assert.equal(cleanups,0)}
    scene.userData.dispose()
    assert.equal(cleanups,1,id+' chained disposal')
    assert.equal(disposed,count+1,id+' geometry and shared material')
    assert.equal(scene.children.length,0)
    assert.equal(scene.userData.update,update)
    assert.equal(scene.userData.dispose,dispose)
  }
  districts+=count
}
assert.equal(districts,13)
assert.ok(samples>1000)
console.log(JSON.stringify({sites:Object.keys(expected).length,districts,samples}))
