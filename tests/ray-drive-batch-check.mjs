import assert from 'node:assert/strict'
import {test} from 'node:test'
import {roadBatch,roadQuad} from '../ray-drive-batch.js'

function pack(batch){
  const parts=[],transfer=[]
  batch.finish(parts,transfer,[1,1,1])
  return structuredClone(parts,{transfer})[0]
}
function expand(part){
  if(!part.indices)return Array.from(part.vertices)
  return Array.from(part.indices,i=>Array.from(part.vertices.subarray(i*3,i*3+3))).flat()
}
test('Ribbon points persist within their own material and transfer the original winding',()=>{
  const a=roadBatch(),b=roadBatch(),expected=[]
  let left=[0,0,0],right=[1,0,0]
  for(let i=1;i<=20;i++){
    const c=[0,1,-i],d=[1,0,-i]
    for(const list of [a,b,expected])roadQuad(list,left,right,c,d)
    left=c;right=d
  }
  for(const batch of [a,b]){
    const data=pack(batch)
    assert.deepEqual(expand(data),expected)
    assert.equal(data.vertices.length,42*3)
    assert.equal(data.indices.length,120)
    assert.ok(data.vertices.byteLength+data.indices.byteLength<expected.length*4)
  }
})
test('Independent paint remains unindexed and a mixed batch never drops a face',()=>{
  const triangle=[0,0,0,1,0,0,1,0,1],paint=roadBatch(),mixed=roadBatch(),expected=[]
  paint.push(...triangle)
  const part=pack(paint)
  assert.equal(part.indices,undefined)
  assert.deepEqual(expand(part),triangle)
  for(let i=0;i<14;i++)for(const list of [mixed,expected])list.push(...triangle)
  for(const list of [mixed,expected])roadQuad(list,[0,0,0],[0,0,1],[1,0,0],[1,0,1])
  assert.deepEqual(expand(pack(mixed)),expected)
  assert.equal(pack(roadBatch()),undefined)
})
