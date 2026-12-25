import assert from 'node:assert/strict'
import {recordWaterTrail} from '../tyres.js'

for(const interruption of [{airborne:true},{load:0}]){
  const wheel={front:true,load:3200,staticLoad:3200,water:.9,hydro:0}
  Object.assign(wheel,interruption)
  recordWaterTrail(wheel,0,0,20,0)
  assert.equal(wheel.waterTrail,undefined,'the wheel cannot start a trail without contact')
  Object.assign(wheel,{airborne:false,load:3200})
  recordWaterTrail(wheel,0,0,20,.01)
  recordWaterTrail(wheel,.5,0,20,.04)
  const trail=wheel.waterTrail,oldIndex=trail.index
  assert.equal(trail.count,2)
  Object.assign(wheel,interruption)
  recordWaterTrail(wheel,1,0,20,.07)
  recordWaterTrail(wheel,1.5,0,20,.1)
  assert.equal(trail.index,oldIndex,'unloaded steps do not write contact samples')
  assert.equal(trail.count,0)
  assert.deepEqual(trail.history,[{index:oldIndex,count:2}])
  Object.assign(wheel,{airborne:false,load:3200})
  recordWaterTrail(wheel,2,0,20,.13)
  recordWaterTrail(wheel,2.5,0,20,.16)
  assert.equal(trail.count,2,'landing starts a separate segment')
  const prior=(trail.index-1+trail.data.length/4)%(trail.data.length/4)
  assert.equal(trail.data[prior*4],2)
  assert.equal(trail.data[oldIndex*4],.5,'the wet surface retains previous contact')
}

