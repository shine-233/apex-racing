import assert from 'node:assert/strict'
import {updateEngineThermalCue} from '../engine-thermal-cue.js'

const state={}
const sample=scale=>updateEngineThermalCue(state,scale)
assert.equal(sample(.901),'')
assert.equal(sample(.9),'limited')
assert.equal(sample(.94),'limited') // another cue still has priority
state.announced=true
assert.equal(sample(.95),'')
assert.equal(sample(.989),'')
assert.equal(sample(.99),'recovered')
assert.equal(sample(.9),'') // no recovery cue if the loss has returned
assert.equal(sample(1),'recovered')
state.announced=false
assert.equal(sample(1),'')
assert.equal(sample(.87),'limited')
assert.equal(sample(1),'') // no recovery cue if the loss was never announced
state.announced=true
assert.equal(sample(NaN),'')
assert.equal(sample(1),'')
