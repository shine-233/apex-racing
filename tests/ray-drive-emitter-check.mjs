import assert from 'node:assert/strict'
import {Matrix4,PointLight,Scene,SpotLight,Vector3} from 'three'
import {circuitPracticalLights} from '../race-local-light-pool.js'
import {driveEmitterKey,driveEmitters} from '../ray-drive-emitters.js'

const scene=new Scene()
function spot(name,x){
  const lamp=new SpotLight(0xffffff,1,40,Math.PI/4,.25)
  lamp.name=name
  lamp.position.set(x,1,0)
  lamp.target.position.set(x,1,8)
  scene.add(lamp,lamp.target)
  return lamp
}
function point(name,x){
  const lamp=new PointLight(0xffffff,1,30)
  lamp.name=name
  lamp.position.set(x,2,0)
  scene.add(lamp)
  return lamp
}

spot('race-dipped-left',-3)
spot('race-rival-dipped-right-2',3)
point('race-pit-flood-1',-5)
point('race-fixed-practical-garage-1',5)
spot('race-unrelated-spot',0)
point('race-unrelated-point',1)
const hidden=spot('race-rival-dipped-hidden',0)
hidden.visible=false
const dim=point('race-fixed-practical-dim',0)
dim.intensity=.01
scene.updateMatrixWorld(true)

const lights=driveEmitters(scene,{settings:{wet:false},night:false,lowLight:false},new Matrix4(),[],false)
assert.equal(lights.length,4,'only the four supported visible emitters should be captured')
assert.equal(lights.filter(light=>light.axis!==null).length,2,'legacy and rival dipped beams should produce directed emitters')
assert.equal(lights.filter(light=>light.axis===null).length,2,'pit floods and fixed practicals should produce point emitters')
assert.deepEqual(lights.map(light=>light.range),[29,29,16,16])
assert.ok(lights.every(light=>light.rgb.every(channel=>channel>0)),'captured emitters should preserve visible light energy')
for(const light of lights){
  assert.ok(light.position.every(Number.isFinite),'emitter positions should be finite')
  if(light.axis)assert.ok(new Vector3(...light.axis).length()>.99,'spot axes should be normalized')
}

const tunnel=new Scene(),track={id:'MC',width:5,length:3337}
const path={track,step:1,get:i=>({x:0,y:0,z:-i,rx:1,rz:0,width:5})}
const practicals=circuitPracticalLights(tunnel,path,{quality:2})
const inverse=new Matrix4(),sim={progress:1579,settings:{}}
function tunnelSample(progress){
  sim.progress=progress
  practicals.update(sim)
  inverse.makeTranslation(0,0,progress)
  const emitters=driveEmitters(tunnel,sim,inverse,[],true)
  const fixture=tunnel.getObjectByName('race-fixed-practical-0')
  const key=driveEmitterKey(fixture,'player')
  assert.ok(emitters.some(emitter=>emitter.key===key))
  return {fixture,key,strength:fixture.intensity}
}
try{
  const first=tunnelSample(1579),fading=tunnelSample(1580),moved=tunnelSample(1591)
  assert.equal(fading.fixture,first.fixture)
  assert.equal(fading.key,first.key)
  assert.notEqual(fading.strength,first.strength)
  assert.equal(moved.fixture,first.fixture)
  assert.notEqual(moved.key,first.key)
  assert.match(first.key,/:tunnel:1578$/)
  assert.match(moved.key,/:tunnel:1590$/)
}finally{practicals.dispose()}

console.log('ray-drive emitter identity and filtering passed')
