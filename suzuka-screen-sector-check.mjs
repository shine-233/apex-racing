import assert from 'node:assert/strict'
import {Group} from 'three'
import {screenInSector,attachSpeedBoard} from './suzuka-speed-board.js'

const length=5807,station=30
for(const lap of [-1,0,1,16]){
  const d=station+lap*length
  assert(screenInSector(station,length,d-330))
  assert(!screenInSector(station,length,d-331))
  assert(screenInSector(station,length,d+32))
  assert(!screenInSector(station,length,d+33))
}
const parent=new Group(),update=attachSpeedBoard(parent,station,length)
const mesh=parent.children[0]
const sim={clock:2,speed:50,progress:length-25}
update(sim,120**2)
assert.equal(mesh.userData.speed,'180')
const stamp=mesh.geometry.index.version
sim.progress=length-550
sim.trackSignal='yellow';update(sim,30**2)
assert(!mesh.visible,'adjacent sector does not echo the driver warning')
assert.equal(mesh.geometry.index.version,stamp,'no index upload for an unrelated sector')
sim.progress=length-25;sim.speed=25;sim.trackSignal='';update(sim,120**2)
assert(mesh.visible)
assert.equal(mesh.userData.speed,'90','returning on the same tick must resample the car')
sim.clock=2.07;sim.speed=40;update(sim,120**2)
assert.equal(mesh.userData.speed,'90','ordinary frames retain the ten-hertz reading')
sim.clock=2.03;update(sim,120**2)
assert.equal(mesh.userData.speed,'144','a replay seek inside one tick resamples speed')
sim.speed=0;sim.resetSerial=1;update(sim,120**2)
assert.equal(mesh.userData.speed,'0','a reset at a frozen clock clears the old speed')
mesh.geometry.dispose();mesh.material.dispose()
