import assert from 'node:assert/strict'
import {shiftLightCount,shiftLights,shiftPattern} from '../coachkit.js'

for(const id of [1,15,16,17,23,24]){
  const pattern=shiftPattern(id),count=shiftLightCount(id),mid=(count-1)/2
  const paired=id===24||pattern==='center'||pattern==='split'
  const onset=id===23?.69:id===24?.63:.56
  const bins=paired?mid+1:count
  const read=bin=>onset+(bin+.35)*(.955-onset)/bins
  // Split strips light the single centre lamp first; other paired strips start
  // from both ends, so their first rank holds two lamps.
  const first=paired&&pattern!=='split'?2:1,second=paired?2:1
  const colors=[]
  let edits=0
  const lights={instanceColor:{},setColorAt(index,color){colors[index]=color.getHex();edits++}}
  const update=shiftLights(lights,id)
  function apply(rev,clock,expected){
    edits=0
    lights.instanceColor.needsUpdate=false
    update(rev,clock)
    assert.equal(edits,expected)
    assert.equal(lights.instanceColor.needsUpdate,edits>0)
  }
  apply(0,0,count)
  assert(colors.every(color=>color===0x222631))
  apply(0,0,0)
  apply(read(1),0,first)
  apply(read(2),0,second)
  assert.equal(colors.filter(color=>color!==0x222631).length,first+second)
  const beforeFlash=[...colors]
  apply(.97,.09,count)
  assert(colors.every(color=>color===0x93caff))
  apply(.97,.09,0)
  apply(read(2),.16,count)
  assert.deepEqual(colors,beforeFlash)
  apply(0,0,first+second)
  assert(colors.every(color=>color===0x222631))
}
console.log('Shift strips update only rank changes and restore every lamp after flashing.')
