import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {tracks,route,cars} from './catalog.js'
import {Drive,sampleRoad} from './drive.js'
import {effects} from './effects.js'

const path=route(tracks.find(track=>track.id==='IT'))
function field(t,wet,car,count=9){
  const settings={quality:1,wet,race:true,rivalsCount:count,cam:0,damage:true,wear:true}
  const sim=new Drive(path,car,settings),scene=new T.Scene()
  const camera=new T.PerspectiveCamera(70,1,.1,250)
  const particles=effects(scene,path,settings,null,[],{isWebGPURenderer:true})
  t.after(()=>particles.dispose())
  sim.started=true
  camera.position.set(sim.x,sim.y+2,sim.z)
  const traces=scene.children.find(mesh=>mesh.geometry.attributes.treadMark).geometry
  const spray=scene.children.find(mesh=>mesh.geometry.attributes.tint).geometry
  return {sim,traces,spray,update:dt=>particles.update(sim,camera,dt)}
}

for(const wet of [false,true])for(const count of [6,7,8,9]){
  test(count+' rivals complete '+(wet?'wet':'dry')+' driving and reset',t=>{
    const {sim,update}=field(t,wet,cars.find(car=>count%2?car.id===33:car.type==='F'),count)
    assert.equal(sim.rivals.length,count)
    for(let step=0;step<36;step++){
      sim.tick(1/120,{steer:0,throttle:1,brake:0})
      update(1/120)
    }
    assert.ok(sim.clock>0&&sim.rivals.every(car=>Number.isFinite(car.distance)))
    sim.reset();update(0)
  })
}

for(const wet of [false,true])for(const index of [7,8])test('rival '+(index+1)+' owns and clears its own '+(wet?'mist':'smoke')+' and tread marks',t=>{
  const {sim,update,traces,spray}=field(t,wet,cars.find(car=>car.id===33))
  const rival=sim.rivals[index],wheel=rival.wheels[2]
  rival.speed=24;rival.side=0;rival.distance=sim.progress+5
  Object.assign(wheel,{hubSpeed:24,rimSpeed:wet?24:0,slip:wet?0:1,tyreHeat:wet?0:wheel.staticLoad*7,load:wheel.staticLoad,water:wet?1.6:0})
  for(let frame=0;frame<20;frame++){
    sim.clock+=.025;rival.distance+=.6;wheel.spin-=wheel.rimSpeed*.025/wheel.radius
    const row=rival.distance/path.step
    sampleRoad(path,Math.floor(row),row-Math.floor(row),rival.road)
    update(.025)
  }
  assert.ok(traces.drawRange.count>0,'loaded tyre should leave a trace')
  // Resetting a different car also compacts the batch, discarding droplets
  // already past their lifetime, including any secondary splash phase.
  const {timing,surface}=spray.attributes
  let live=0
  for(let i=0;i<spray.instanceCount;i++){
    if(timing.getX(i)+timing.getY(i)-Math.min(0,surface.getZ(i))>Math.fround(sim.clock))live++
  }
  assert.ok(live>0,'loaded tyre should emit airborne particles')
  const before=[traces.drawRange.count,live]
  sim.rivals[0].resetSerial=(sim.rivals[0].resetSerial??0)+1;update(0)
  assert.deepEqual([traces.drawRange.count,spray.instanceCount],before)
  rival.resetSerial=(rival.resetSerial??0)+1;update(0)
  assert.deepEqual([traces.drawRange.count,spray.instanceCount],[0,0])
})
