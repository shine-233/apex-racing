import assert from 'node:assert/strict'
import {Scene} from 'three'
import {cars} from '../catalog.js'
import {deformation,damageDrawables,damageState,releaseDamageDrawables} from '../crumple.js'
import {vehicle,dispose} from '../models.js'
import {restPanelGeometry,sharedPanel} from '../rival-panels.js'

const models=process.argv.includes('--all')?cars:[1,15,24,33,44,51,60].map(id=>cars[id])
let previews=0,trim=0,paint=0,omitted=0
for(const car of models){
  const scene=new Scene(),grid=[{},{}]
  const a=vehicle(car,0x883344,true,grid),b=vehicle(car,0x445599,true,grid)
  scene.add(a.root,b.root)
  const left=deformation(a.body,car),right=deformation(b.body,car)
  const warm=damageDrawables(scene,true)
  assert.equal(warm,damageDrawables(scene,true))
  const seen=new Set(),materials=new Set(),released=new Set()
  for(const mesh of warm.children){
    const source=mesh.damageSource
    mesh.geometry.addEventListener('dispose',()=>released.add(mesh.geometry))
    materials.add(mesh.material)
    if(!source)continue
    const geometry=mesh.geometry,rest=restPanelGeometry(source.geometry)
    assert.equal(source.parent,a.body,car.name+' warmed the same grid twice')
    assert.ok(sharedPanel(source.geometry))
    assert.equal(geometry.index,null)
    assert.equal(mesh.receiveShadow,source.receiveShadow)
    assert.equal(mesh.castShadow,source.castShadow)
    for(const [name,attribute] of Object.entries(rest.attributes)){
      const test=geometry.attributes[name]
      assert.equal(test.array.constructor,attribute.array.constructor)
      assert.equal(test.gpuType,attribute.gpuType)
      assert.equal(test.itemSize,attribute.itemSize)
      assert.equal(test.normalized,attribute.normalized)
      assert.equal(test.count,3)
    }
    const {panelRest,position}=geometry.attributes
    if(panelRest){
      assert.notEqual(panelRest,position)
      omitted++
      if(source.material===a.finish[1])paint++
    }
    if(source.material.driverFinish){
      assert.ok(source.geometry.index)
      assert.ok(mesh.material.driverFinish)
      trim++
    }
    seen.add(source)
    previews++
  }
  for(const mesh of a.body.children)if(mesh.material===a.finish[1]||
    mesh.material?.driverFinish&&mesh.geometry.index)assert.ok(seen.has(mesh),car.name+' missed a pipeline')
  for(const material of materials)material.addEventListener('dispose',()=>released.add(material))
  const count=warm.children.length
  // The car without its own previews must still receive a complete set of
  // state and detached collision buffers on the first hit, even after repair.
  const hit={total:.75,front:.74,rear:.08,left:.42,right:.16,corners:[.77,.65,.14,.1]}
  const shell=rig=>rig.body.children.find(mesh=>mesh.material===rig.finish[1])
  const original=shell(a).geometry
  right.dent(hit)
  const changed=shell(b)
  assert.equal(shell(a).geometry,original)
  assert.notEqual(changed.geometry,original)
  assert.notEqual(changed.geometry.attributes.panelRest,changed.geometry.attributes.position)
  assert.equal(damageState(changed.material).kind,'scuff')
  assert.ok(!damageState(shell(a).material))
  right.restore()
  assert.equal(shell(b).geometry,original)
  left.dent(hit);left.restore()
  releaseDamageDrawables(scene)
  assert.equal(released.size,count+materials.size)
  dispose(a.root);dispose(b.root)
  await Promise.resolve()
}
assert.ok(trim&&paint&&omitted)

// A non-grid shell can alias rest and position. A different shadow receiver
// on an otherwise identical rival must retain a separate set of pipelines.
const car=cars[33],grid=[{},{}],scene=new Scene()
const a=vehicle(car,0x883344,true,grid),b=vehicle(car,0x445599,true,grid),solo=vehicle(car,0x667788,true)
const shell=rig=>rig.body.children.find(mesh=>mesh.material===rig.finish[1])
shell(b).receiveShadow=!shell(a).receiveShadow
for(const rig of [a,b,solo]){scene.add(rig.root);deformation(rig.body,car)}
const warm=damageDrawables(scene,true)
assert.ok(warm.children.some(mesh=>mesh.damageSource===shell(b)))
const layouts=warm.children.filter(mesh=>mesh.damageSource===shell(solo)).map(mesh=>mesh.geometry.attributes)
assert.ok(layouts.some(({position,panelRest})=>position===panelRest))
assert.ok(layouts.some(({position,panelRest})=>panelRest&&position!==panelRest))
releaseDamageDrawables(scene)
for(const rig of [a,b,solo])dispose(rig.root)
console.log({models:models.length,previews,trim,paint,omittedAliasLayouts:omitted})
