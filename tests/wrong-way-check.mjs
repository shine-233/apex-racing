import assert from 'node:assert/strict'
import {createWrongWay,updateWrongWay} from '../wrong-way.js'

const state=createWrongWay()
function drive(seconds,heading,forward,lateral=0,onCourse=true){
  for(let step=0;step<Math.round(seconds*120);step++){
    updateWrongWay(state,1/120,heading,forward,lateral,onCourse)
  }
}

drive(3,0,-6) // Backing up with the nose pointed down the circuit.
assert.equal(state.active,false)
drive(3,Math.PI/2,0,12) // A slide by itself is not a wrong-way run.
assert.equal(state.active,false)
drive(0.5,Math.PI,10)
drive(0.25,Math.PI,0)
drive(1,Math.PI,10) // The brief spin did not carry into the next run.
assert.equal(state.active,false)
drive(0.25,Math.PI,10)
assert.equal(state.active,true)
drive(2,Math.PI,0) // Stopping does not correct the car's direction.
assert.equal(state.active,true)
drive(0.2,0,4)
assert.equal(state.active,true)
drive(0.15,0,4)
assert.equal(state.active,false)
drive(1.25,-Math.PI,10)
assert.equal(state.active,true)
drive(0.25,-Math.PI,10,0,false)
assert.equal(state.active,true,'a brief departure preserves an active warning')
drive(1/120,-Math.PI,10)
assert.equal(state.offCourseElapsed,0,'returning to the track resets the departure timer')
drive(0.25,-Math.PI,10,0,false)
assert.equal(state.active,true,'separate departures do not add together')
drive(0.15,-Math.PI,10,0,false)
assert.deepEqual(state,createWrongWay(),'a continuous departure clears the warning after the grace period')
drive(0.75,Math.PI,10,0,false)
drive(0.75,Math.PI,10)
assert.equal(state.active,false)

drive(0.5,Math.PI,10)
assert.equal(state.active,true,'only on-track movement contributes to a new warning')
drive(0.25,0,5,0,false)
assert.equal(state.active,true,'the warning does not clear from a heading change off track')
drive(0.2,0,5)
assert.equal(state.active,true,'the correction timer starts upon rejoining')
drive(0.15,0,5)
assert.equal(state.active,false)
drive(1.25,Math.PI,10)
assert.equal(state.active,true)
updateWrongWay(state,1/120,NaN,10,0,false)
assert.deepEqual(state,createWrongWay(),'invalid telemetry clears the warning immediately')
