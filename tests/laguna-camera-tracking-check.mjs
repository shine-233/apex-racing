import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshStandardMaterial} from 'three'
import {makeBroadcastPan,attachBroadcastPan} from '../laguna-camera-tracking.js'
import {broadcastCamera} from '../laguna-broadcast.js'
import {detachedStructure} from '../circuit-structures.js'

const origin={x:0,z:0,yaw:0}
const race=()=>({started:true,settings:{race:true},clock:0,progress:956,speed:30,x:7,z:40,resetSerial:1,rivals:[]})

test('broadcast tracking uses route position and holds its chosen car through a close pass',()=>{
  const pan=makeBroadcastPan(15,1000,origin,0,0),sim=race()
  assert.equal(pan.update(sim,true),0)
  assert.equal(pan.selected,-1)
  const rival={distance:969,side:-5,speed:27,road:{x:0,z:32,rx:1,rz:0}}
  sim.rivals=[rival];sim.clock=.05
  const angle=pan.update(sim,true)
  assert.ok(angle>0&&angle<=1.3*.05)
  assert.equal(pan.selected,-1)
  assert.equal(pan.update(sim,true),angle)
  rival.distance=976;sim.clock=.1
  assert.ok(pan.update(sim,true)<angle)
  assert.equal(pan.selected,0)
  rival.distance=667;sim.progress=1016;sim.clock=.2
  pan.update(sim,true)
  assert.equal(pan.selected,-2)
  rival.distance=990;rival.road.z=-10;sim.clock=.3
  pan.update(sim,true)
  assert.equal(pan.selected,-2)
  rival.road.z=27;sim.settings.race=false;sim.clock=.4
  pan.update(sim,true)
  assert.equal(pan.selected,-2)
})

test('a swivel changes only its own vertices, resets at restart and restores original normals',()=>{
  const sim=race(),pan=makeBroadcastPan(15,1000,origin,-.8,0)
  let rig
  const mesh=detachedStructure(true,new MeshStandardMaterial(),kit=>{
    kit.box(0,-.1,0,3,.2,3,0xcddddd)
    rig=broadcastCamera(kit,-.8,0,0,kit.vertexCount)
  })
  const {position,normal}=mesh.geometry.attributes
  const before=position.array.slice(),normals=normal.array.slice()
  const update=attachBroadcastPan(mesh,pan,rig)
  update(sim,true);sim.clock=.1;update(sim,true)
  const offset=(position.count-rig.count)*3
  assert.ok(offset>24*3)
  assert.deepEqual(position.array.slice(0,offset),before.slice(0,offset))
  assert.notDeepEqual(position.array,before)
  const version=position.version
  update(sim,true);assert.equal(position.version,version)
  sim.resetSerial++;update(sim,true)
  assert.deepEqual(position.array,before)
  assert.deepEqual(normal.array,normals)
  sim.clock=.2;update(sim,true);update(sim,false)
  assert.deepEqual(position.array,before)
  assert.deepEqual(normal.array,normals)
  mesh.geometry.dispose();mesh.material.dispose()
})

test('a car descending below the platform changes pitch even when centred horizontally',()=>{
  const sim=race(),pan=makeBroadcastPan(15,1000,origin,-.8,0)
  sim.x=-.8;sim.side=2;sim.road={y:-5,bank:.15}
  let rig
  const mesh=detachedStructure(true,new MeshStandardMaterial(),kit=>{rig=broadcastCamera(kit,-.8,0,0,kit.vertexCount)})
  mesh.position.y=2
  const update=attachBroadcastPan(mesh,pan,rig)
  const {position}=mesh.geometry.attributes,first=position.count-rig.count
  const before=position.array.slice()
  update(sim,true);sim.clock=.1;update(sim,true)
  assert.ok(pan.tilt<0&&pan.tilt>=-.065)
  assert.deepEqual(position.array.slice(0,first*3),before.slice(0,first*3))
  for(const {hand} of rig.grips)assert.ok(position.getY(first+hand)>before[(first+hand)*3+1])
  sim.road.y=8
  for(let i=0;i<6;i++){sim.clock+=.1;update(sim,true)}
  assert.ok(pan.tilt>0&&pan.tilt<=.104)
  sim.clock=.01;update(sim,true)
  assert.deepEqual(position.array,before)
  mesh.geometry.dispose();mesh.material.dispose()
})
