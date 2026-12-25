import assert from 'node:assert/strict'
import {marshalLampActive} from '../cockpit.js'

const active=signal=>Array.from({length:6},(_,index)=>index).filter(index=>marshalLampActive(signal,index))
assert.deepEqual(active('yellow'),[1,4])
assert.deepEqual(active('fullCourse'),[0,1,3,4])
assert.deepEqual(active('doubleYellow'),[0,1,2,3,4,5])
assert.deepEqual(active('chequered'),[0,2,4])
assert.deepEqual(active('nextSlow'),[0,2,3,5])
assert.deepEqual(active('slow80'),[0,1,2,3,4,5])
