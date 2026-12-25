import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {circuitSites} from '../circuit-sites.js'
import {addCircuitWorldDetails} from '../circuit-world-details.js'
import {algarveTowerFootingRadius} from '../algarve-tower.js'

import {addGbDetails} from '../gb-detail.js'
import {addEifelDetails} from '../eifel-detail.js'

const names={BE:'spa',CN:'shanghai',ZA:'kyalami',PT:'algarve'}
const observationPosts=new Set(['fagnes-marshals','bruxelles-control','shanghai-t1-tower','shanghai-t11-marshals','kyalami-crowthorne-tower'])
const chosen=process.argv.slice(2)
// Ray keeps the direction vector by reference, and the bridge casts below set
// it upward. Give the raycaster its own copy so `down` stays pointing down.
const down=new Vector3(0,-1,0),ray=new Raycaster(undefined,down.clone()),point=new Vector3()
for(const [id,prefix] of Object.entries(names)){
  if(chosen.length&&!chosen.includes(id))continue
  const track=tracks.find(track=>track.id===id),path=route(track),sites=circuitSites(track)
  for(const quality of [.7,1.25]){
    const scene=new Scene(),settings={quality,wet:false}
    addCircuitWorldDetails(scene,path,settings)
    const original=new Map(scene.children.map(mesh=>[mesh,mesh.geometry]))
    // Deliberate cross slope makes the two bridge approaches differ.
    const ground=(x,z)=>1.7*Math.sin(x/32)+1.2*Math.cos(z/31)
    scene.userData.fitWoodlandRoots(ground)
    scene.updateMatrixWorld(true)
    assert.equal(scene.children.length,sites.length,id)
    assert.ok(scene.userData.circuitFootprints.length>=sites.length,id)
    let minClearance=Infinity,triangles=0
    for(const [name,station,side,width,depth] of sites){
      const mesh=scene.getObjectByName(prefix+'-'+name),geometry=mesh?.geometry
      const label=id+' '+quality+' '+name
      assert.ok(geometry,label)
      for(const attr of Object.values(geometry.attributes))assert.ok(attr.array.every(Number.isFinite),label)
      assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count),label)
      if(observationPosts.has(name)){
        geometry.computeBoundingBox()
        const {min,max}=geometry.boundingBox
        assert.ok(min.x>=-width/2-.02&&max.x<=width/2+.02,label+' lateral site footprint')
        assert.ok(min.z>=-depth/2-.02&&max.z<=depth/2+.02,label+' longitudinal site footprint')
        assert.ok(max.y>(name==='bruxelles-control'||name==='shanghai-t1-tower'?10:5),label+' mast above roof')
      }
      triangles+=geometry.index.count/3
      const fitted=!side||name==='torre-vip'
      assert.equal(geometry!==original.get(mesh),fitted,label)
      if(!side){
        // Cast up from the road and record the first underside over the deck.
        const up=new Vector3(0,1,0)
        for(let offset=-4;offset<=4;offset+=2){
          const road=path.get(Math.round((station+offset)/path.step))
          for(const lateral of [-road.width*.87,0,road.width*.87]){
            ray.set(point.set(road.x+lateral*road.rx,road.y-lateral*road.bank,road.z+lateral*road.rz),up)
            const hit=ray.intersectObject(mesh)[0]
            if(hit)minClearance=Math.min(minClearance,hit.distance)
          }
        }
        ray.set(point.set(mesh.position.x,mesh.position.y,mesh.position.z),up)
        assert.ok(Math.abs(ray.intersectObject(mesh)[0]?.distance-6.19)<1e-4,label+' centre clearance')
        assert.ok(minClearance>=4.5,label+' road clearance '+minClearance.toFixed(2))
      }
      if(name==='torre-vip'){
        // The base footprint must fit clear of the whole driven centreline.
        const shortest=Math.min(...path.points.map(road=>Math.hypot(road.x-mesh.position.x,road.z-mesh.position.z)-road.width))
        assert.ok(shortest>algarveTowerFootingRadius,label+' road separation '+shortest.toFixed(2))
        ray.set(point.set(mesh.position.x,mesh.position.y+70,mesh.position.z),down)
        assert.ok(ray.intersectObject(mesh).length,label+' roof')
      }
      scene.userData.update({x:mesh.position.x,z:mesh.position.z})
      assert.ok(mesh.visible,label+' nearby')
      scene.userData.update({x:mesh.position.x+2000,z:mesh.position.z+2000})
      assert.ok(!mesh.visible,label+' out of range')
      geometry.dispose()
    }
    for(const material of new Set(scene.children.map(mesh=>mesh.material)))material.dispose()
    console.log(id,quality,triangles+' triangles',Number.isFinite(minClearance)?minClearance.toFixed(2)+' m sampled bridge clearance':'')
  }
}

const accessTests={
  GB:{prefix:'silverstone',build:addGbDetails,sites:['stowe-grandstand','national-pits-0','national-pits-1','national-pits-2']},
  DE2:{prefix:'eifel',build:addEifelDetails,sites:['pflanzgarten-deck']}
}
for(const [id,{prefix,build,sites}] of Object.entries(accessTests)){
  if(chosen.length&&!chosen.includes(id))continue
  const track=tracks.find(track=>track.id===id),path=route(track)
  for(const quality of [.7,1.25]){
    const scene=new Scene()
    build(scene,path,{quality,wet:false})
    for(const name of sites){
      const source=scene.getObjectByName(prefix+'-'+name)
      const label=id+' '+quality+' '+name
      assert.ok(source?.geometry,label)
      const mesh=new Mesh(source.geometry,source.material)
      const surface=(x,z,from)=>{
        ray.set(point.set(x,from,z),down)
        return ray.intersectObject(mesh)[0]?.point.y
      }
      const expect=(x,z,from,y)=>assert.ok(Math.abs(surface(x,z,from)-y)<.012,
        label+' surface at '+x+', '+z+' = '+surface(x,z,from)+' expected '+y)
      if(name==='stowe-grandstand'){
        for(let i=0;i<6;i++)expect(-6.6+(i+.5)*1.48/6,0,7,.12+(i+1)*.94/6)
        for(let row=0;row<9;row++){
          const x=-4.82+row*1.2,h=1.06+row*.57
          expect(x-.18,0,7,h)
          if(row<8)for(let i=0;i<3;i++)expect(x+.3+(i+.5)*.2,0,7,h+(i+1)*.19)
        }
        expect(5.12,0,7,5.62)
      }else if(name.startsWith('national-pits-')){
        for(let k=-4;k<=4;k++){
          const z=k*5.71
          expect(-8.31,z,.9,.074)
          expect(-7.86,z,.9,.068)
          expect(-7.86,z-2.78,.9,.158)
        }
      }else{
        const start=-5.68,landing=-1.65,bottom=.052,rise=(2.648-bottom)/14
        expect(-1.515,-5.84,4,bottom)
        for(let i=0;i<14;i++)expect(-1.515,start+(i+.5)*(landing-start)/14,4,bottom+(i+1)*rise)
        expect(-1.515,-1.47,4,2.648)
        expect(-2.47,-4.91,4,2.648)
      }
    }
    const geometries=new Set(),materials=new Set()
    scene.traverse(mesh=>{
      if(mesh.geometry)geometries.add(mesh.geometry)
      for(const material of [].concat(mesh.material??[]))materials.add(material)
    })
    for(const geometry of geometries)geometry.dispose()
    for(const material of materials)material.dispose()
    console.log(id,quality,sites.join(', ')+' access surfaces sampled')
  }
}
