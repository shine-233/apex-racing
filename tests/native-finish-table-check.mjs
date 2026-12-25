import assert from 'node:assert/strict'
import NodeFrame from '../node_modules/three/src/nodes/core/NodeFrame.js'

// Three r170 reads these browser globals while it loads the WebGPU entry.
globalThis.self??=globalThis
globalThis.navigator??={userAgent:''}
const {finishData}=await import('../native-car.js')

let packs=0
const values=(size,start=0)=>({value:Array.from({length:size},(_,index)=>start+index)})
function wetness(wet){
  return {
    wet,get value(){packs++;return this.wet},mist:{value:.75},studio:{value:1},
    spray:values(2,2),crossflow:values(1,4),flow:values(2,5),slide:values(9,8),
    pivots:values(4,20),arc:values(4,24),bounds:values(4,28),tip:values(2,32),
    rearHinge:values(2,34),rearArc:values(4,36),rearBounds:values(4,40),trace:values(64,44)
  }
}
const wet=wetness(.5),other=wetness(.25)
const paint=finishData(wet,false),wing=finishData(wet,false),glass=finishData(wet,true)
const rival=finishData(other,false)
assert.equal(paint,wing)
assert.notEqual(paint,glass)
assert.notEqual(paint,rival)
assert.equal(glass,finishData(wet,true))

const frame=new NodeFrame()
frame.renderId++
frame.updateNode(paint.entries)
frame.updateNode(wing.entries)
assert.equal(packs,1)
assert.deepEqual(Array.from(paint.entries.value.slice(0,8)),[.5,1,2,3,4,-5,6,0])
assert.equal(paint.entries.value.length,20)
assert.equal(paint.entries.tableRevision,1)
frame.updateNode(glass.entries)
assert.equal(glass.entries.value[1],.75)
assert.equal(glass.entries.value.length,108)
assert.equal(glass.entries.value.at(-1),107)
frame.updateNode(rival.entries)
assert.equal(rival.entries.value[0],.25)

frame.renderId++
frame.updateNode(paint.entries)
frame.updateNode(wing.entries)
assert.equal(packs,4)
assert.equal(paint.entries.tableRevision,1)
wet.wet=.875
frame.renderId++
frame.updateNode(wing.entries)
assert.equal(paint.entries.value[0],.875)
assert.equal(paint.entries.tableRevision,2)
assert.equal(rival.entries.value[0],.25)
console.log('Native paint and glass share packed values per vehicle and material type.')
