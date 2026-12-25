import assert from 'node:assert/strict'
import {Color,Group,Vector3} from 'three'
import {cars} from './catalog.js'
import {dispose,vehicle} from './models.js'
import {manualLever} from './coachkit.js'

const dark=new Color(0x88969e),lit=new Color(0xf3feff)
const lens=rig=>rig.body.children.find(m=>m.material?.userData.raceHeadLens)?.material
const batch=process.argv.includes('--all')?cars.filter(car=>car.type!=='F'): [33,60,61,15,6,40,51].map(id=>cars[id])
for(const car of batch){
  // The cache lasts one task. Do not yield between the two constructions.
  const a=vehicle(car,0x383838,true),b=vehicle(car,0xb03030,true)
  const first=lens(a),second=lens(b)
  assert.ok(first&&second,car.name+' headlight surfaces')
  assert.notEqual(first,second,car.name+' shared headlight material')
  assert.notEqual(a.body.userData.stopLens,b.body.userData.stopLens)
  assert.equal(a.triangles,b.triangles)
  assert.deepEqual(b.body.userData.gt3RearFit,a.body.userData.gt3RearFit)
  if(car.id===33)assert.notEqual(a.body.userData.gt3RearFit,b.body.userData.gt3RearFit)
  const rigid=new Set()
  let releasedRigid=0
  if(car.id===33||car.id===60){
    const source=new Set()
    for(const part of a.body.children){
      if(part.isGroup)part.traverse(mesh=>{if(mesh.isMesh)source.add(mesh.geometry)})
    }
    for(const part of b.body.children){
      if(part.isGroup)part.traverse(mesh=>{if(mesh.isMesh)rigid.add(mesh.geometry)})
      if(part.isMesh)assert.ok(!a.body.children.some(mesh=>mesh.geometry===part.geometry),'deformable panel shared by rivals')
    }
    assert.ok(rigid.size>=2)
    for(const geometry of rigid){
      assert.ok(source.has(geometry),car.name+' missing rigid hardware')
      geometry.addEventListener('dispose',()=>releasedRigid++)
    }
    if(car.id===33){
      const {flap}=b.body.userData
      let rotations=0
      const write=flap.quaternion.setFromEuler.bind(flap.quaternion)
      flap.quaternion.setFromEuler=(...args)=>{rotations++;return write(...args)}
      for(let frame=0;frame<120;frame++)b.animate(0,0,false,null,.5)
      assert.equal(rotations,1)
      assert.equal(flap.rotation.x,.175)
      assert.equal(a.body.userData.flap.rotation.x,0)
      b.animate(0,0,false,null,0,1)
      assert.equal(flap.rotation.x,-.48)
      assert.equal(rotations,2)
    }
  }
  for(const [left,right] of [[0,1],[1,0],[.25,.75],[.25,.25]]){
    a.setHeadlightLevel(left)
    b.setHeadlightLevel(right)
    assert.ok(first.color.equals(dark.clone().lerp(lit,left)),car.name+' first lamp at '+left)
    assert.ok(second.color.equals(dark.clone().lerp(lit,right)),car.name+' second lamp at '+right)
  }
  b.animate(0,0,true,null)
  assert.equal(b.body.userData.stopLens.color.getHex(),0xff3611)
  assert.equal(a.body.userData.stopLens.color.getHex(),0xb40916)
  let released=0
  second.addEventListener('dispose',()=>released++)
  dispose(a.root)
  assert.equal(releasedRigid,0,car.name+' prematurely disposed rigid hardware')
  assert.equal(released,0,car.name+' disposed the other car’s light')
  b.setHeadlightLevel(0)
  assert.ok(second.color.equals(dark))
  dispose(b.root)
  assert.equal(releasedRigid,rigid.size,car.name+' retained rigid hardware')
  assert.equal(released,1)
  await Promise.resolve()
}
console.log(batch.length+' pairs of identical rivals have independent front and rear lights.')

const parent=new Group(),base=new Vector3(.15,.2,.1)
let poses=0
manualLever(parent,cars[39],new Group(),base,1,()=>poses++)
const shift=parent.userData.shiftLever,sim={clock:0,gear:2}
shift.update(sim)
const second=shift.knob.clone()
poses=0
for(let frame=1;frame<=120;frame++)shift.update({...sim,clock:frame/60})
assert.equal(poses,0)
shift.update({gear:3,clock:2})
shift.update({gear:3,clock:2.12})
assert.equal(shift.weight,1)
shift.update({gear:3,clock:3})
assert.ok(!shift.knob.equals(second))
assert.equal(shift.weight,0)
shift.update({gear:2,clock:2.9})
assert.ok(shift.knob.equals(second),'seek resets to the selected gear')
shift.update({gear:3,clock:3,resetSerial:1})
assert.ok(!shift.knob.equals(second),'reset did not apply the new gear')
shift.update(null)
const parked=poses
shift.update(null)
assert.equal(poses,parked)
assert.ok(shift.knob.equals(base.clone().add(new Vector3(0,.103,0))))
console.log('Steady shifts skip redundant writes and still reset on seeks or parking.')
