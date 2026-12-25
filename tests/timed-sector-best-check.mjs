import assert from 'node:assert/strict'
import {recordSectorBest,sectorBestSummary} from '../timed-sector-best.js'
const lap=(number,...segments)=>({number,segments,time:segments.reduce((sum,value)=>sum+value,0)})
let dry=recordSectorBest(undefined,lap(1,10,10,10))
assert.equal(dry,undefined)
dry=recordSectorBest(dry,lap(2,20,22,24))
assert.equal(sectorBestSummary(dry),undefined)
dry=recordSectorBest(dry,lap(3,21,21,23))
dry=recordSectorBest(dry,lap(4,20,20,26))
assert.deepEqual(sectorBestSummary(dry),{time:63,gain:2,best:{number:3,time:65},
  sectors:[{number:2,seconds:20},{number:4,seconds:20},{number:3,seconds:23}],count:3})
assert.equal(recordSectorBest(dry,lap(4,10,10,10)),dry)
assert.equal(recordSectorBest(dry,{...lap(5,20,20,20),time:61}),dry)
assert.equal(recordSectorBest(dry,lap(6,20,20)),dry)
const wet=recordSectorBest(recordSectorBest(undefined,lap(7,30,30,30)),lap(8,34,33,32))
assert.equal(sectorBestSummary(dry).time,63)
assert.equal(sectorBestSummary(wet).gain,0)
