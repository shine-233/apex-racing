import assert from 'node:assert/strict'
import {route,tracks} from './catalog.js'
import {practiceSurface,practiceProfile} from './practice-profile.js'
import {practiceLaunch} from './lap-results.js'

const synthetic={track:{length:900},step:3,get:i=>({y:((i%300)+300)%300,grade:-.6,bank:-1})}
const p=practiceSurface(synthetic,4.5)
assert.equal(p.y,1.5)
assert.ok(Math.abs(p.slope+75)<1e-8)
assert.equal(p.bank,-45)
assert.equal(practiceProfile(synthetic,undefined),null)
assert.equal(practiceProfile({...synthetic,get:()=>({y:1,bank:0,grade:1})},{distance:100}),null)
const crossing=practiceProfile(synthetic,{distance:0,entry:850,exit:60})
assert.equal(crossing.toApex,180)
assert.equal(crossing.after,60)
assert.equal(crossing.delta,-240)
assert.equal(crossing.exit,true)
assert.equal(crossing.apexX,.75)
let samples=0
for(const track of tracks){
  const path=route(track)
  for(const mark of [...(track.landmarks??[]),{distance:0},{distance:track.length}]){
    if(!Number.isFinite(mark.distance))continue
    const data=practiceProfile(path,mark)
    assert.ok(data,track.id+' '+mark.name)
    const {points,apex,delta,apexX,toApex}=data
    const {launchIndex}=practiceLaunch(mark.distance%track.length,track.length,path.step)
    assert.ok(Math.abs(delta-(apex.y-path.get(launchIndex).y))<1e-6)
    assert.ok(Math.abs(toApex-180)<=path.step/2+1e-6)
    assert.equal(points[0].x,0)
    assert.equal(points.at(-1).x,1)
    assert.ok(points.some(q=>q.x===apexX&&q.y===delta))
    assert.ok(points.every((q,i)=>Number.isFinite(q.y)&&(!i||points[i-1].x<=q.x)))
    samples++
  }
}
assert.ok(samples>tracks.length*2)
console.log('Practice road profiles',tracks.length,'tracks',samples,'corners and timing line samples')
