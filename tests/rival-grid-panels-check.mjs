import assert from 'node:assert/strict'
import {Scene} from 'three'
import {cars} from '../catalog.js'
import {vehicle,dispose} from '../models.js'
import {deformation,damageDrawables,releaseDamageDrawables} from '../crumple.js'
import {restPanelGeometry} from '../rival-panels.js'
import {headLamps,tailLamps} from '../reflection-hulls.js'
import {installRaceLights} from '../race-lights.js'

const grids=process.argv.includes('--all')?cars:[1,6,15,24,27,28,30,31,33,51,60].map(id=>cars[id])
const panels=rig=>rig.body.children.filter(mesh=>mesh.isMesh)
const paint=rig=>panels(rig).find(mesh=>mesh.material===rig.finish[1])
const report={models:0,triangles:0,drawsBefore:0,drawsAfter:0,corners:0,vertices:0,oldBytes:0,sharedBytes:0,sharedFittings:0}
const bytes=geometry=>Object.values(geometry.attributes).reduce((n,attr)=>n+attr.array.byteLength,geometry.index?.array.byteLength??0)
function checkWheels(car,player,a,b){
  const scene=new Scene(),settings={quality:2,race:true},path={track:{id:'TEST',length:100,width:5},step:1}
  const states=[]
  for(const {index,rest} of a.wheels)states[index]={spin:.7+index,steer:.13-.035*index,camber:.006*index,
    rollingRadius:rest-.006*(index+1),bump:.004*index,staticLoad:3100,load:3200,contactLength:.17,treadWidth:.25}
  const tyre=wheel=>wheel.axle.children.find(node=>node.material.nativeWheel?.kind==='distant')
  const previous=b.wheels.map(wheel=>({spin:wheel.axle.rotation.x,shape:tyre(wheel).material.nativeWheel.patch.clone()}))
  a.animate(0,0,false,states)
  for(const [slot,{index,pivot,axle}] of a.wheels.entries()){
    const state=states[index],label=car.name+' wheel '+index
    assert.equal(axle.rotation.x,state.spin,label+' spin')
    assert.equal(pivot.rotation.y,-state.steer,label+' steering')
    assert.equal(pivot.position.y,state.rollingRadius+state.bump,label+' suspension')
    assert.equal(b.wheels[slot].axle.rotation.x,previous[slot].spin,label+' moved another car')
    const tread=tyre(a.wheels[slot]),other=tyre(b.wheels[slot])
    assert.equal(tread.geometry,other.geometry,label+' duplicated tyre geometry')
    assert.notEqual(tread.customDepthMaterial,other.customDepthMaterial,label+' shared tyre shadow')
    assert.equal(tread.customDepthMaterial.nativeWheelDepth,tread.material.nativeWheel,label+' detached tyre shadow')
    assert.ok(tread.material.nativeWheel.patch.x>0,label+' flat contact')
    assert.ok(other.material.nativeWheel.patch.equals(previous[slot].shape),label+' deformed another car')
  }
  installRaceLights(scene,{path,settings,vehicles:[player,a,b]})
  const rival={car,distance:5,wheels:states}
  const sim={car,clock:0,progress:0,rivals:[rival,{car,distance:8,wheels:states.map(state=>({...state}))}]}
  const patch=scene.getObjectByName('race-rival-tyre-contact')
  scene.userData.update(sim)
  assert.equal(patch.geometry.drawRange.count,8*72,car.name+' missing contact shadows')
  states[3].airborne=true
  sim.clock=.02
  scene.userData.update(sim)
  assert.equal(patch.geometry.drawRange.count,7*72,car.name+' airborne shadow')
  scene.userData.dispose()
}
for(const car of grids){
  const race=[{},{}],scene=new Scene()
  // A fresh catalog identity forces two independent footprint bakes.
  const single=vehicle({...car},0x882010,true)
  const a=vehicle(car,0x882010,true,race),b=vehicle(car,0x107ca0,true,race)
  const label=car.name,first=panels(a),second=panels(b)
  assert.equal(a.triangles,single.triangles,label+' changed triangle budget')
  assert.equal(a.triangles,b.triangles,label+' lost triangles on the second build')
  assert.equal(first.length,second.length,label)
  assert.ok(first.length<=panels(single).length,label+' grew draw list')
  const footprint=rig=>rig.root.getObjectByName('underbody-occlusion').material.map.image.data
  assert.notEqual(footprint(a),footprint(single))
  assert.deepEqual(footprint(a),footprint(single),label+' changed the underbody silhouette or air gap')
  const ground=rig=>rig.root.getObjectByName('underbody-occlusion')
  const shadow=ground(a).material.map
  assert.equal(shadow,ground(b).material.map,label+' duplicated the ground texture')
  assert.notEqual(ground(a).material,ground(b).material,label+' shared pitch or lift')
  assert.notEqual(ground(a).geometry,ground(b).geometry,label+' shared road projection')
  const resources=new Set([shadow]),released=new Set()
  const aMaterials=new Set()
  a.body.traverse(mesh=>{if(mesh.isMesh)aMaterials.add(mesh.material)})
  b.body.traverse(mesh=>{
    if(!mesh.isMesh||!aMaterials.has(mesh.material))return
    const m=mesh.material
    assert.ok(m.isMeshStandardMaterial&&!m.isMeshPhysicalMaterial&&m!==b.finish[0]&&!m.transparent,label+' shared a live material')
    assert.deepEqual(Object.keys(m.userData),[],label+' shared panel behaviour')
    resources.add(m)
  })
  report.sharedFittings+=resources.size-1
  for(const resource of resources)resource.addEventListener('dispose',()=>{
    assert.ok(!released.has(resource),label+' released a grid asset twice')
    released.add(resource)
  })
  report.models++;report.triangles+=a.triangles
  report.drawsBefore+=panels(single).length;report.drawsAfter+=first.length
  for(const mesh of panels(single))report.oldBytes+=bytes(mesh.geometry)
  let releases=0
  const untouched=[]
  for(let i=0;i<first.length;i++){
    const {geometry,material}=first[i]
    assert.equal(second[i].geometry,geometry,label+' did not share an intact panel')
    if(material.driverFinish)assert.equal(second[i].material,material,label+' duplicated static trim')
    if(!resources.has(material))assert.notEqual(second[i].material,material,label+' shared a live material')
    geometry.addEventListener('dispose',()=>releases++)
    const rest=restPanelGeometry(geometry)
    assert.equal(rest.index,null,label+' collision corners are indexed')
    report.sharedBytes+=bytes(geometry)
    report.corners+=rest.attributes.position.count
    report.vertices+=geometry.attributes.position.count
    const expanded=geometry.index?geometry.toNonIndexed():geometry
    for(const [name,attr] of Object.entries(rest.attributes)){
      assert.deepEqual(expanded.attributes[name].array,attr.array,label+' changed '+name+' at a seam')
    }
    if(expanded!==geometry)expanded.dispose()
    untouched.push([rest,rest.attributes.position.array.slice(),rest.attributes.normal.array.slice()])
  }
  assert.deepEqual(headLamps(a.body).lamps,headLamps(single.body).lamps,label+' headlight position')
  assert.deepEqual(tailLamps(a.body).lamps,tailLamps(single.body).lamps,label+' tail light position')
  assert.notEqual(a.finish[1].rivalVarnish,b.finish[1].rivalVarnish,label+' shared paint water')
  const caliper=rig=>rig.wheels[0].pivot.children.find(mesh=>mesh.material?.name==='wheel-caliper')?.material
  const left=caliper(a),right=caliper(b)
  if(left){
    assert.notEqual(left,right,label+' shared live caliper finish')
    const cold=right.roughness
    a.wheels[0].pivot.userData.updateWheel({brakeDust:.61,brakeTemp:890})
    assert.ok(left.roughness>cold&&left.emissive.r>0,label+' detached caliper shader')
    assert.equal(right.roughness,cold,label+' contaminated another car’s caliper')
  }
  const restingWing=b.body.userData.activeWing?.hinge.quaternion.clone()
  a.animate(2,.12,true,null,.45,.32,53,.7,.1)
  single.animate(2,.12,true,null,.45,.32,53,.7,.1)
  const active=a.body.userData.activeWing,other=b.body.userData.activeWing
  if(active){
    assert.notEqual(active.hinge,other.hinge,label+' shared wing')
    assert.ok(other.hinge.quaternion.equals(restingWing),label+' moved untouched wing')
    assert.ok(active.hinge.position.equals(single.body.userData.activeWing.hinge.position),label+' wing height')
    assert.ok(active.hinge.quaternion.equals(single.body.userData.activeWing.hinge.quaternion),label+' wing rotation')
    b.animate(0,.12,true,null,.45,.32,53,.7,.1)
    assert.ok(active.hinge.quaternion.equals(other.hinge.quaternion),label+' cached wing rotation')
    for(const [i,part] of active.supports?.children.entries()??[]){
      const copy=other.supports.children[i]
      assert.notEqual(part,copy,label+' shared support object')
      assert.ok(part.position.equals(copy.position)&&part.quaternion.equals(copy.quaternion)&&part.scale.equals(copy.scale),label+' support pose')
    }
  }
  if(a.body.userData.cornerAero){
    b.animate(0,.12,true,null,.45,.32,53,.7,.1)
    for(const [i,{hinge}] of a.body.userData.cornerAero.panels.entries()){
      const copy=b.body.userData.cornerAero.panels[i].hinge
      assert.notEqual(hinge,copy,label+' shared corner actuator')
      assert.ok(hinge.quaternion.equals(copy.quaternion),label+' corner pose')
    }
  }
  checkWheels(car,single,a,b)
  scene.add(a.root,b.root)
  const damage=deformation(a.body,car),secondDamage=deformation(b.body,car)
  damageDrawables(scene,true)
  damageDrawables(scene,false)
  const hit={total:.75,front:.74,rear:.08,left:.42,right:.16,corners:[.77,.65,.14,.1]}
  damage.dent(hit)
  assert.notEqual(paint(a).geometry,paint(b).geometry,label+' damage failed to detach')
  assert.ok(paint(a).geometry.attributes.panelRest,label+' no scuff rest pose')
  assert.equal(paint(a).geometry.index,null,label+' damaged body still indexed')
  for(const [rest,position,normal] of untouched){
    assert.deepEqual(rest.attributes.position.array,position,label+' leaked a dent')
    assert.deepEqual(rest.attributes.normal.array,normal,label+' leaked a normal')
  }
  damage.restore()
  for(let i=0;i<first.length;i++)assert.equal(first[i].geometry,second[i].geometry,label+' did not rejoin after repair')
  secondDamage.dent(hit)
  releaseDamageDrawables(scene)
  dispose(a.root)
  assert.equal(releases,0,label+' released a panel needed by the second car')
  assert.equal(released.size,0,label+' released a texture or fitting still in use')
  secondDamage.restore()
  dispose(b.root)
  assert.equal(releases,first.length,label+' leaked a shared panel')
  assert.equal(released.size,resources.size,label+' leaked a grid asset')
  const fresh=vehicle(car,0x882010,true,[{},{}])
  assert.notEqual(ground(fresh).material.map,shadow,label+' reused a retired texture')
  assert.notEqual(paint(fresh).geometry,paint(a).geometry,label+' restarted on a disposed mesh')
  dispose(fresh.root);dispose(single.root)
  await Promise.resolve()
}
assert.ok(report.drawsAfter<report.drawsBefore&&report.vertices<report.corners&&report.sharedFittings>0)
console.log(JSON.stringify(report))
