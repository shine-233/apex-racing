import assert from 'node:assert/strict'
import {Vector2,Vector3} from 'three'
import {dippedHeadlightAim,headlightGradeCorrection as correction,headlightTurn} from '../race-headlight-aim.js'

function road(y,step=1){return {step,get:index=>{
  const station=index*step
  return {x:0,y:y(station),z:-station}
}}}
const crest=road(s=>s<4?s*.1:.4-(s-4)*.12)
const dip=road(s=>s<4?-s*.1:-.4+(s-4)*.12)
assert.ok(Math.abs(correction(road(s=>s*.1),0,0,-1))<1e-9)
assert.equal(correction(crest,0,0,-1),-.033)
assert.equal(correction(dip,0,0,-1),.012)
assert.equal(correction(crest,0,1,0),0)
assert.equal(correction(crest,NaN,0,-1),0)
assert.equal(correction({step:1},0,0,-1),0)
const reverse=road(s=>crest.get(-s).y)
assert.equal(correction(reverse,0,0,1),-.033)
const mild=road(s=>s>4?-(s-4)*.01:0,2)
assert.ok(Math.abs(correction(mild,0,0,-1)+.006666666666666667)<1e-9)

const steering={speed:8,steer:-.3,wheels:[{steer:.24,load:2000},{steer:.18,load:2200}]}
const curved=headlightTurn(steering)
assert.ok(curved>.04&&curved<.06)
assert.ok(headlightTurn({...steering,speed:55})<curved*.5)
assert.equal(headlightTurn({...steering,reversing:true}),0)
assert.equal(headlightTurn({...steering,speed:0}),0)
assert.equal(headlightTurn({...steering,wheels:steering.wheels.map(w=>({...w,airborne:true}))}),0)
assert.equal(headlightTurn({...steering,wheels:steering.wheels.map(w=>({...w,slipAngle:.4}))}),0)
assert.ok(headlightTurn({...steering,wheels:undefined})<0)

const aim=new Vector2(),forward=new Vector3(0,0,-1)
const flat=road(()=>0)
assert.equal(dippedHeadlightAim(aim,flat,0,forward,steering,0),aim)
assert.equal(aim.x,curved)
assert.equal(aim.y,-.027)
dippedHeadlightAim(aim,crest,0,forward,steering,.10)
assert.ok(Math.abs(aim.y+.047)<1e-9)
dippedHeadlightAim(aim,dip,0,forward,{...steering,reversing:true},-.10)
assert.equal(aim.x,0)
assert.ok(Math.abs(aim.y+.028)<1e-9)
