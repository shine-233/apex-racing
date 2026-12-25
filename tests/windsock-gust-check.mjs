import assert from 'node:assert/strict'
import test from 'node:test'
import {MeshStandardMaterial} from 'three'
import {detachedStructure} from '../circuit-structures.js'
import {buildLagunaSleeve,bindWindsock,windsockPose} from '../race-windsock.js'
import {createRaceWind,windVector} from '../race-wind.js'

test('delayed cloth response does not change physics wind or depend on previous display frames',()=>{
  const gust=createRaceWind({get:()=>({yaw:.48})},{race:true,raceWind:'gust'})
  const sim={settings:{race:true},wind:gust,clock:8.11}
  windVector(gust,sim.clock)
  const snapshot={...gust}
  let clothStart
  const mesh=detachedStructure(true,new MeshStandardMaterial(),kit=>{clothStart=buildLagunaSleeve(kit)})
  const update=bindWindsock(mesh,{clothStart,length:2.04,mouth:.33,rate:20})
  const position=mesh.geometry.attributes.position
  update(sim)
  const current=position.array.slice()
  assert.deepEqual(gust,snapshot)
  sim.clock=5;update(sim)
  sim.clock=8.11;update(sim)
  assert.deepEqual(position.array,current)
  assert.deepEqual(gust,snapshot)
  const version=position.version
  sim.clock=8.15;update(sim,310*310)
  assert.equal(position.version,version)
  sim.clock=8.2;update(sim,310*310)
  assert.equal(position.version,version)
  sim.clock=8.29;update(sim,310*310)
  assert.equal(position.version,version)
  sim.clock=8.31;update(sim,310*310)
  assert.ok(position.version>version)
  const tick=position.version
  sim.clock=8.37;update(sim,20*20)
  assert.ok(position.version>tick)
  assert.deepEqual(gust,snapshot)
  mesh.geometry.dispose();mesh.material.dispose()
})

test('the stays and inlet swivel as one rigid assembly even when the sleeve droops',()=>{
  for(const detail of [false,true]){
    let clothStart
    const mesh=detachedStructure(detail,new MeshStandardMaterial(),kit=>{clothStart=buildLagunaSleeve(kit)})
    const {position,normal}=mesh.geometry.attributes
    const start=position.array.slice(),normals=normal.array.slice()
    const yaw=1.2,clock=4.75
    const update=bindWindsock(mesh,{clothStart,mouth:.33,length:2.04,yaw})
    assert.ok(clothStart>0&&clothStart<position.count)
    for(const raceWind of ['calm','gust','left','right']){
      const wind=createRaceWind({get:()=>({yaw:.38})},{race:true,raceWind})
      const {x,z}=windsockPose({},wind,clock,yaw)
      update({settings:{race:true},wind,clock})
      for(const [attr,base] of [[position,start],[normal,normals]])for(let i=0;i<clothStart;i++){
        assert.ok(Math.abs(attr.getX(i)-(x*base[i*3]-z*base[i*3+2]))<1e-6)
        assert.ok(Math.abs(attr.getY(i)-base[i*3+1])<1e-6)
        assert.ok(Math.abs(attr.getZ(i)-(z*base[i*3]+x*base[i*3+2]))<1e-6)
      }
      assert.notDeepEqual(position.array.slice(3*clothStart),start.slice(3*clothStart))
    }
    update(null)
    assert.deepEqual(position.array,start);assert.deepEqual(normal.array,normals)
    mesh.geometry.dispose();mesh.material.dispose()
  }
})
