import assert from 'node:assert/strict'
import {warmRaceTextures,waitForRaceTextures} from '../race-texture-warmup.js'

const started=[]
const ready=warmRaceTextures([
  ()=>{started.push('sky');throw Error('Worker creation failed')},
  ()=>{started.push('ground');return Promise.reject(Error('Worker failed'))},
  ()=>{started.push('canopy');return Promise.resolve(true)}
])
assert.deepEqual(started,['sky','ground','canopy'])
assert.deepEqual(await ready,[undefined,undefined,true])
await waitForRaceTextures(ready,250)

let rejectLate
const late=warmRaceTextures([()=>new Promise((_,reject)=>{rejectLate=reject})])
await waitForRaceTextures(late,1)
rejectLate(Error('Optional task finished after the start deadline'))
assert.deepEqual(await late,[undefined])
await waitForRaceTextures(new Promise(()=>{}),0)

console.log('Race continues after optional texture failures and timeouts')
