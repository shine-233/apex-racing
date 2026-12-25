// Run from the project directory with node tests/paint-weathering-check.mjs.
import assert from 'node:assert/strict'
import {MeshPhysicalMaterial,ShaderLib} from 'three'
import {vehicleFinish,finishMoisture,updateRaceFinish} from '../vehicle-finish.js'

const channels=['earth','dust','rubber']
function fixture(){
  const paint=new MeshPhysicalMaterial({color:0xe23328,metalness:.47,roughness:.211,clearcoat:1,clearcoatRoughness:.091})
  const glass=new MeshPhysicalMaterial({transparent:true})
  vehicleFinish(paint,glass)
  const rig={finish:[glass,paint,{vehicleFinish:paint.vehicleFinish}]}
  const wet=finishMoisture(paint)
  const wheels=Array.from({length:4},(_,i)=>({front:i<2,side:i%2?1:-1,radius:i<2?.31:.36,
    staticLoad:3200,load:3200,dirt:0,tyreHeat:0,brakeDust:0,water:0,road:'asphalt'}))
  const sim={clock:0,speed:32,settings:{wet:false},path:{track:{city:false}},car:{base:2.82,width:1.93},wheels}
  updateRaceFinish(rig,sim)
  return {rig,wet,paint,glass,wheels,sim,state:wet.deposits,step(clock){sim.clock=clock;updateRaceFinish(rig,sim)}}
}
const snapshot=state=>channels.flatMap(key=>state[key].toArray())
const blank=Array(12).fill(0)
function close(a,b){
  assert.equal(a.length,b.length)
  for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<2e-12,[i,a[i],b[i]].join(' '))
}
const race=fixture()
const {sim,rig,wheels,state,step}=race
assert.deepEqual(snapshot(state),blank)
close(state.size.toArray(),[1.41,.965,.31,.36])
wheels[0].dirt=.74
wheels[1].brakeDust=.8
wheels[2].tyreHeat=18000
wheels[3].airborne=true
const wheelSnapshot=JSON.stringify(wheels)
step(3)
assert.equal(JSON.stringify(wheels),wheelSnapshot,'must not mutate the tyre model')
assert.ok(state.earth.x>.1&&state.earth.y===0&&state.earth.z===0)
assert.ok(state.dust.y>10*state.dust.x)
assert.ok(state.rubber.z>10*state.rubber.x)
for(const key of channels)assert.equal(state[key].w,0,'airborne wheel')
const once=snapshot(state)
for(let i=0;i<20;i++)step(3)
assert.deepEqual(snapshot(state),once,'camera warm-up must not deposit more material')
const second=fixture()
updateRaceFinish(second.rig,sim)
assert.deepEqual(snapshot(second.state),once,'second rig at the same simulation time')
assert.notEqual(second.state.earth,state.earth,'uniform values are private to each rig')
updateRaceFinish(second.rig,null)
assert.deepEqual(snapshot(second.state),blank,'showroom cleanup')
assert.deepEqual(snapshot(state),once)
sim.speed=0
step(80)
assert.deepEqual(snapshot(state),once,'parked, dry')
const {wet}=race
sim.settings.wet=true
wet.views=1;wet.mist.value=0
step(82)
assert.deepEqual(snapshot(state),once,'parked under cover')
wet.mist.value=1
step(117)
assert.ok(state.earth.x<once[0]&&state.dust.y<once[5]&&state.rubber.z<once[10])
assert.ok(state.dust.y/once[5]<state.rubber.z/once[10],'dust rinses before rubber')
step(1)
assert.deepEqual(snapshot(state),blank,'rewind')
sim.speed=27
step(3)
assert.ok(state.earth.x>0)
updateRaceFinish(rig,second.sim)
assert.deepEqual(snapshot(state),blank,'new race, reused rig')
const urban=fixture()
urban.sim.path.track.city=true
Object.assign(urban.wheels[2],{road:'runoff',looseShare:1})
urban.step(5)
assert.equal(urban.state.earth.z,0,'paved city runoff')
function run(rate){
  const record=fixture()
  record.sim.settings.wet=true
  for(const wheel of record.wheels)Object.assign(wheel,{brakeDust:.24,dirt:.55,tyreHeat:5600,water:.49})
  for(let i=1;i<=rate*12;i++)record.step(i/rate)
  return snapshot(record.state)
}
const base=run(1)
for(const fps of [24,30,60,120,144])close(run(fps),base)
for(const value of base)assert.ok(value>0&&value<=1)
const injection=material=>{
  const shader={vertexShader:ShaderLib.physical.vertexShader,fragmentShader:ShaderLib.physical.fragmentShader,uniforms:{}}
  material.onBeforeCompile(shader,{})
  return shader
}
const paint=injection(race.paint),glass=injection(race.glass)
assert.equal(paint.uniforms.paintEarth.value,state.earth)
assert.equal(paint.uniforms.paintSize.value,state.size)
assert.ok(paint.fragmentShader.indexOf('float covered=smoothstep(.63,.97,material.clearcoat)')>paint.fragmentShader.indexOf('#include <lights_physical_fragment>'))
assert.ok(paint.fragmentShader.includes('vec4 marks=paintHairlines'))
assert.ok(!glass.fragmentShader.includes('paintSediment'))
assert.ok(!('paintEarth' in glass.uniforms))
console.log('Paint deposits: four wheels, camera reuse, rain, shelter, 1 to 144 fps and material bindings passed.')
