import assert from 'node:assert/strict'
import * as T from 'three'
import {sceneLens} from '../race-optics-lens.js'

function model(z){
  const root=new T.Group(),body=new T.Group()
  root.add(body);root.position.z=z
  body.position.y=-.06;body.rotation.x=.037
  body.userData.exhaustOutlet={point:new T.Vector3(0,.47,2.389),axis:new T.Vector3(0,.052,.281).normalize()}
  root.updateMatrixWorld(true)
  return {body,root}
}
const lens=sceneLens(),car={cyl:6,length:5.5,height:.95},camera=new T.PerspectiveCamera(64,1.78,.06,2600)
camera.position.set(.107,.955,.3848);camera.rotateX(-.095);camera.updateMatrixWorld(true)
const sim={y:0,car,speed:80,lat:1,clock:0,cameraSerial:1,rivals:[{car:{cyl:0}},{car},{car}]}
const player=model(0),electric=model(-6),leader=model(-11),second=model(-16)
const opponents=[electric,leader,second]
for(const native of [true,false])for(const roll of [0,.15,-.08]){
  leader.body.rotation.z=roll;leader.root.updateMatrixWorld(true)
  const {vent0,vent1,wake0,wake1}=lens.updateHeat(camera,sim,player,opponents,2,native)
  assert.ok(wake0.w>0&&wake1.w>0)
  for(const [source,vent] of [[leader,vent0],[second,vent1]]){
    const tip=source.body.userData.exhaustOutlet.point.clone().applyMatrix4(source.body.matrixWorld).project(camera)
    assert.ok(Math.abs(vent.x-(.5+.5*tip.x))<1e-6)
    assert.ok(Math.abs(vent.y-(.5+(native?-.5:.5)*tip.y))<1e-6)
  }
}
sim.wind={}
const stream=sim.rivals[1]
stream.speed=25
function heat(cross,velocity=25){
  stream.windLoad={flow:velocity,across:cross}
  const {vent0,wake0}=lens.updateHeat(camera,sim,player,opponents,2,false)
  return {x:wake0.x,power:wake0.w,tip:vent0.x}
}
const calm=heat(0),left=heat(8),right=heat(-8)
assert.ok(left.x>calm.x&&right.x<calm.x)
assert.equal(left.tip,right.tip)
assert.ok(left.power===right.power&&left.power<calm.power)
assert.ok(heat(0,47).power<calm.power)
assert.deepEqual(heat(NaN,Infinity),calm)
stream.fuel={stalled:true}
assert.equal(lens.updateHeat(camera,sim,player,opponents,2,false).wake1.w,0)
stream.fuel.stalled=false
leader.root.position.x=15;leader.root.updateMatrixWorld(true)
assert.equal(lens.updateHeat(camera,sim,player,opponents,2,false).wake1.w,0)
lens.updateWater(sim,2)
sim.clock=.05
assert.ok(lens.updateWater(sim,2).y>0)
sim.clock=.1;sim.cameraSerial++
const water=lens.updateWater(sim,2)
assert.equal(water.y,0);assert.equal(water.z,0)

const classic=model(-9),classicTail=classic.body.userData.exhaustOutlet
classicTail.point.set(-.32,.524,1.74);classicTail.second=new T.Vector3(.32,.524,1.74)
classicTail.axis.set(0,0,1)
sim.rivals=[{car},{car}]
for(const native of [false,true]){
  const dual=lens.updateHeat(camera,sim,player,[classic],2,native)
  assert.ok(dual.wake0.w>0&&dual.wake1.w>0)
  for(const [vent,point] of [[dual.vent0,classicTail.point],[dual.vent1,classicTail.second]]){
    const tip=point.clone().applyMatrix4(classic.body.matrixWorld).project(camera)
    assert.ok(Math.abs(vent.x-.5-.5*tip.x)<1e-6)
    assert.ok(Math.abs(vent.y-.5-(native?-.5:.5)*tip.y)<1e-6)
  }
  const pair=lens.updateHeat(camera,sim,player,[classic,second],2,native)
  const far=second.body.userData.exhaustOutlet.point.clone().applyMatrix4(second.body.matrixWorld).project(camera)
  assert.ok(Math.abs(pair.vent1.x-.5-.5*far.x)<1e-6)
  classicTail.point.x=-33
  const single=lens.updateHeat(camera,sim,player,[classic],2,native)
  assert.ok(single.wake0.w>0&&single.wake1.w===0)
  assert.equal(lens.updateHeat(camera,sim,player,[],2,native).wake0.w,0)
  classicTail.point.x=-.32
}

const followerView=new T.PerspectiveCamera(65,1.78,.06,300)
const ahead=model(-4)
ahead.body.rotation.x=0; ahead.body.position.y=0
ahead.body.userData.exhaustOutlet.axis.set(0,0,1)
followerView.position.y=.47;followerView.updateMatrixWorld(true)
sim.rivals=[{car,throttle:1,rev:1,speed:0}]
for(const near of [.06,.56])for(const native of [true,false]){
  followerView.near=near;followerView.updateProjectionMatrix()
  const plane=Math.max(.3,near)
  for(const range of [4,2+plane,1.45,.62,plane+.001,plane-.001]){
    ahead.root.position.z=-2.389-range;ahead.root.updateMatrixWorld(true)
    const {wake0,vent0}=lens.updateHeat(followerView,sim,null,[ahead],2,native)
    if(range<plane){assert.equal(wake0.w,0);continue}
    assert.ok(Math.abs(vent0.z-range)<1e-6)
    assert.ok(Math.abs(wake0.z-Math.max(plane,range-2))<1e-6)
    assert.ok(Math.abs(wake0.w-Math.min(1,(range-plane)/2))<1e-6)
    assert.ok(wake0.toArray().every(Number.isFinite))
  }
}
