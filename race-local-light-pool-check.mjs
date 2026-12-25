import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {circuitPracticalLights,rivalLightPool} from './race-local-light-pool.js'

const scene=new Scene(),settings={quality:2,detailScale:1,race:true,wet:true}
let lookups=0
const path={track:{id:'MC',length:3337,width:5},step:1,get(index){
  lookups++
  return {x:0,y:index*.02,z:-index,rx:1,rz:0,bank:.12}
}}
const practical=circuitPracticalLights(scene,path,settings)
practical.update({progress:1584})
const lamps=scene.children.filter(node=>node.intensity>0)
assert.equal(lamps.length,2)
assert.deepEqual(lamps.map(light=>[light.position.x,light.position.z]),[[-4.71,-1584],[4.71,-1584]])
assert.equal(lamps[0].position.y,lamps[1].position.y)
const wetIntensity=lamps[0].intensity
settings.lowLight=true
practical.update({progress:1584})
const lowIntensity=lamps[0].intensity
assert.ok(lowIntensity>wetIntensity)
settings.lowLight=false
practical.update({progress:1584,lowLight:true})
assert.equal(lamps[0].intensity,lowIntensity,'fixed lighting follows both low-light sources')
practical.update({progress:1587+path.track.length})
assert.equal(scene.children.filter(node=>node.intensity>0).length,4)
const placements=scene.children.map(lamp=>lamp.position.clone())
const intensity=scene.children[0].intensity
lookups=0
for(let i=1;i<=60;i++)practical.update({progress:1587+i/30})
assert.equal(lookups,0,'60 frames between the same two tunnel housings reuse road samples')
assert.notEqual(scene.children[0].intensity,intensity,'the blend still changes each frame')
assert.deepEqual(scene.children.map(lamp=>lamp.position),placements)
practical.update({progress:1591})
assert.equal(lookups,8,'crossing the next light replaces only one pair')
assert.ok(scene.children.some(lamp=>lamp.userData.practicalFixture==='tunnel:1596'))
practical.update({progress:2})
assert.ok(scene.children.every(lamp=>lamp.userData.practicalFixture.startsWith('garage:')))
lookups=0
for(let i=1;i<=60;i++)practical.update({progress:2+i/30})
assert.equal(lookups,0,'the garage pair also keeps its anchors')
practical.update({progress:1587})
assert.deepEqual(scene.children.map(lamp=>lamp.position),placements,'resetting across venues restores tunnel mounts')
practical.dispose()
assert.equal(scene.children.length,0)

function rig(x){return {root:{visible:true,position:new Vector3(x,0,0)}}}
const vehicles=[rig(0),rig(5),rig(10),rig(35)]
const rivals=[{power:1},{power:1},{power:1}]
const sim={rivals,clock:0,resetSerial:1}
const pool=rivalLightPool(scene,settings,true,rival=>rival.power,(light,rig,rival,power)=>{
  light.position.copy(rig.root.position);light.intensity=power
},true)
const stops=scene.children.filter(node=>node.isSpotLight)
const active=()=>stops.filter(node=>node.intensity>0)
pool.update(sim,vehicles)
assert.deepEqual(active().map(node=>node.position.x),[5,10])
rivals[0].power=0;sim.clock=.016
pool.update(sim,vehicles)
assert.deepEqual(active().map(node=>node.position.x),[10])
rivals[1].power=0;rivals[2].power=1;vehicles[3].root.position.x=14
sim.resetSerial++;sim.clock=.033
pool.update(sim,vehicles)
assert.deepEqual(active().map(node=>node.position.x),[14])
vehicles[3].root.visible=false;sim.clock=.049
pool.update(sim,vehicles)
assert.equal(active().length,0)
pool.dispose()
assert.equal(scene.children.length,0)

// One slot, two lit rivals. A ranking change fades the old light in place,
// then brings up the new lamp. Darkness still clears the slot straight away.
const fleet=[rig(0),rig(16),rig(5)]
const drivers=[{power:1},{power:0}]
const race={rivals:drivers,clock:0,resetSerial:1}
const handover=rivalLightPool(scene,{...settings,quality:1},true,driver=>driver.power,
  (spot,vehicle,driver,power)=>{
    spot.position.copy(vehicle.root.position);spot.intensity=power
  },true)
const spot=scene.children.find(node=>node.isSpotLight)
function tick(clock){race.clock=clock;handover.update(race,fleet)}
tick(0)
assert.equal(spot.position.x,16)
const before=spot.intensity
drivers[1].power=1
tick(.04)
assert.equal(spot.position.x,16)
assert.ok(spot.intensity>0&&spot.intensity<before)
tick(.11)
assert.equal(spot.position.x,16)
tick(.15)
assert.equal(spot.position.x,5)
assert.ok(spot.intensity>0&&spot.intensity<1)
drivers[1].power=0;drivers[0].power=0
tick(.16)
assert.equal(spot.intensity,0)
handover.dispose()
assert.equal(scene.children.length,0)

// Squared reach still includes height and excludes the exact cut-off.
for(const rear of [false,true]){
  const range=rear?34:46,vehicles=[rig(0),rig(range),rig(range-.01),rig(range-.01)]
  vehicles[3].root.position.y=2
  const samples=[]
  const pool=rivalLightPool(scene,settings,true,driver=>{samples.push(driver.slot);return 1},
    (lamp,vehicle,driver,power)=>{lamp.intensity=power},rear)
  pool.update({rivals:[{slot:1},{slot:2},{slot:3}],clock:0},vehicles)
  assert.deepEqual(samples,[2])
  pool.dispose()
}
