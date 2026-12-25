import assert from 'node:assert/strict'
import {wingUnderCaution} from '../race-caution.js'
import {slowQueueActive} from '../slow-queue.js'
import {blueFlagSuppressed} from '../lapping-flags.js'

// Exercise a slow-sector warning whose control board and speed limit are
// separated by the race finish. Both players and rivals use absolute distance.
for(const raceLaps of [1,3,17,30]){
  const length=13626,finish=length*raceLaps
  for(const extra of [-2,-.01,0,.01,2]){
    const progress=finish-37.5
    const sim={settings:{race:true},raceLaps,path:{track:{length}},progress,clock:65,speed:45,
      rivals:[{distance:progress-15,speed:50}],
      slowZoneDistance:(current,advance)=>advance?0:finish-current+extra}
    assert.equal(wingUnderCaution(sim),extra<0)
    assert.equal(slowQueueActive(sim,progress,37.5+extra),extra<0)
    assert.equal(blueFlagSuppressed(sim,-1,0),extra<0)
    for(const caution of ['yellow','doubleYellow','fullCourse']){
      assert.equal(wingUnderCaution({...sim,cautionAt:()=>caution}),true)
    }
    assert.equal(wingUnderCaution({...sim,settings:{race:false}}),true)
    assert.equal(wingUnderCaution({...sim,slowZoneDistance:()=>0}),true)
    assert.equal(wingUnderCaution({...sim,slowZoneDistance:()=>Infinity}),false)
    assert.equal(wingUnderCaution({...sim,slowZoneDistance:null}),false)
    assert.equal(wingUnderCaution({...sim,path:undefined}),true)
    assert.equal(wingUnderCaution({...sim,path:undefined,track:{length}}),extra<0)
  }
}

// Avoid the second distance query when no advance board is active or the
// caller already has the actual zone distance. Preserve owner-bound methods.
{
  const sim={settings:{race:true,raceLaps:2},progress:1990,path:{track:{length:1000}},reads:0,
    slowZoneDistance(progress,advance){this.reads++;return advance?0:15}}
  assert.equal(slowQueueActive(sim,1990,15),false)
  assert.equal(sim.reads,1)
  assert.equal(slowQueueActive(sim,1990,0),true)
  assert.equal(sim.reads,1)
  assert.equal(wingUnderCaution(sim),false)
  assert.equal(sim.reads,3)
  sim.slowZoneDistance=()=>Infinity
  assert.equal(wingUnderCaution(sim),false)
}
