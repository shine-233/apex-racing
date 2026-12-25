import assert from 'node:assert/strict'
import test from 'node:test'
import {MeshStandardMaterial,Scene} from 'three'
import {route,tracks} from '../catalog.js'
import {addEifelDetails} from '../eifel-detail.js'
import {addLagunaDetails} from '../laguna-detail.js'
import {detachedStructure} from '../circuit-structures.js'
import {createRaceWind,windVector} from '../race-wind.js'
import {bindWindsock,buildLagunaSleeve,windsockPose} from '../race-windsock.js'
const path={get:()=>({yaw:.35})}
const wind=id=>createRaceWind(path,{race:true,raceWind:id})

test('the world direction of each rotated sleeve follows the same air as the cars',()=>{
  for(const mode of ['head','left','right','tail','gust'])for(const yaw of [0,1.25,-2.8]){
    const state=wind(mode),vector=windVector(state,9),pose=windsockPose({},state,9,yaw)
    const x=pose.x*Math.cos(yaw)+pose.z*Math.sin(yaw),z=pose.z*Math.cos(yaw)-pose.x*Math.sin(yaw)
    assert.ok(Math.abs(x*vector.z-z*vector.x)<1e-6)
    assert.ok(x*vector.x+z*vector.z>0)
  }
})

test('calm air, moving cloth, lower cadence and practice restoration',()=>{
  for(const detail of [true,false]){
    const mesh=detachedStructure(detail,new MeshStandardMaterial(),buildLagunaSleeve)
    const update=bindWindsock(mesh,{mouth:.33,length:2.04})
    const pos=mesh.geometry.attributes.position,normal=mesh.geometry.attributes.normal
    const initial=pos.array.slice(),initialN=normal.array.slice()
    const sim={clock:1,wind:null,settings:{race:true}}
    update(sim)
    assert.ok(Math.min(...pos.array.filter((_,i)=>i%3===1))<-1.45)
    const rest=pos.array.slice()
    sim.wind=wind('gust');update(sim)
    assert.notDeepEqual(pos.array,rest)
    const version=pos.version
    sim.clock+=.001;update(sim);assert.equal(pos.version,version)
    sim.clock+=.15;update(sim);assert.ok(pos.version>version)
    sim.settings.race=false;update(sim)
    assert.deepEqual(pos.array,initial);assert.deepEqual(normal.array,initialN)
    mesh.geometry.dispose();mesh.material.dispose()
  }
})

test('a Laguna sleeve hangs clear of its pole when switching from gusts to practice',()=>{
  const mesh=detachedStructure(true,new MeshStandardMaterial(),buildLagunaSleeve)
  const animate=bindWindsock(mesh,{mouth:.33,length:2.04,restorePractice:false})
  const pos=mesh.geometry.attributes.position
  animate(null)
  const calm=pos.array.slice()
  for(let i=0;i<pos.count;i++)if(pos.getY(i)<-.32)assert.ok(pos.getX(i)>.066)
  const sim={settings:{race:true},clock:2,wind:wind('gust')}
  animate(sim);assert.notDeepEqual(pos.array,calm)
  sim.settings.race=false;animate(sim);assert.deepEqual(pos.array,calm)
  mesh.visible=false;sim.settings.race=true;animate(sim);assert.deepEqual(pos.array,calm)
  mesh.visible=true;animate(sim);assert.notDeepEqual(pos.array,calm)
  mesh.geometry.dispose();mesh.material.dispose()
})

test('Flugplatz foundations and Laguna decks remain fixed when direction changes',()=>{
  for(const id of ['DE2','US9'])for(const quality of [.7,1.25]){
    const path=route(tracks.find(track=>track.id===id)),scene=new Scene()
    const add=id==='DE2'?addEifelDetails:addLagunaDetails
    add(scene,path,{quality})
    scene.userData.fitWoodlandRoots?.(()=>0)
    const mesh=scene.getObjectByName(id==='DE2'?'eifel-flugplatz-windsock':'laguna-turn-six')
    const sleeve=id==='DE2'?mesh:mesh.getObjectByName('laguna-turn-six-windsock')
    const base=mesh.geometry.attributes.position.array.slice(0,72)
    const initial=sleeve.geometry.attributes.position.array.slice()
    scene.userData.update({clock:4,x:mesh.position.x,z:mesh.position.z,settings:{race:true},wind:wind('left')})
    assert.deepEqual(mesh.geometry.attributes.position.array.slice(0,72),base)
    assert.notDeepEqual(sleeve.geometry.attributes.position.array,initial)
    scene.traverse(node=>{node.geometry?.dispose();node.material?.dispose?.()})
  }
})
