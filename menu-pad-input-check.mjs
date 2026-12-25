import assert from 'node:assert/strict'
import {sampleMenuAxes} from './menu-pad-input.js'

const pad = (x = 0, y = 0) => ({mapping: '', axes: [0, 0, 0, 0, 0, 0, x, y]})
const sample = (controller, state, blocked = false, occupied) => sampleMenuAxes(controller, state, blocked, occupied)

{
  const state = {}
  assert.deepEqual(sample(pad(), state).actions, [])
  assert.deepEqual(sample(pad(-0.8), state).actions, ['prev'])
  assert.deepEqual(sample(pad(-0.9), state).actions, [])
  assert.equal(sample(pad(-0.9), state).held.prev, true)
  assert.deepEqual(sample(pad(-0.1), state).actions, [])
  assert.deepEqual(sample(pad(0.9), state).actions, ['next'])
}

{
  const state = {}
  sample(pad(), state)
  assert.deepEqual(sample(pad(0, -0.9), state).actions, ['trackPrev'])
  assert.deepEqual(sample(pad(0), state).actions, [])
  assert.deepEqual(sample(pad(0, 0.9), state).actions, ['trackNext'])
}

{
  const state = {}
  sample(pad(), state)
  assert.deepEqual(sample(pad(-0.9), state, true).actions, [])
  assert.deepEqual(sample(pad(-0.9), state).actions, [])
  assert.deepEqual(sample(pad(-0.1), state).actions, [])
  assert.deepEqual(sample(pad(-0.9), state).actions, ['prev'])
}

{
  const state = {}
  const occupied = new Set(['6'])
  sample(pad(), state, false, occupied)
  assert.deepEqual(sample(pad(-0.9), state, false, occupied).actions, [])
}

console.log('menu pad input checks passed')
