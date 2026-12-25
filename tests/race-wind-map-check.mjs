import assert from 'node:assert/strict'
import test from 'node:test'
import {windBadgeSlot,windBadgeFree,drawWindBadge,windMapDescription} from '../race-wind-map.js'
import {createRaceWind} from '../race-wind.js'

const map=()=>({width:480,height:360,placed:[],flag:{},mapX:x=>x,mapY:z=>z})
const points=[{x:120,z:120},{x:350,z:120},{x:350,z:250},{x:120,z:250}]

test('reserve space for the route, warning rows, traffic and flag',()=>{
  const board=map(),slot=windBadgeSlot(board,points,100,.4)
  assert.ok(slot.y>=100+slot.radius)
  assert.equal(windBadgeSlot(board,points,100,.4),slot)
  assert.equal(windBadgeSlot(board,points,100,.2),null)
  assert.equal(windBadgeSlot(board,points,260,.4),null)
  const {x,y,radius}=slot
  assert.equal(windBadgeFree(slot,[x,y,{},12],board.flag),false)
  assert.equal(windBadgeFree(slot,[x+radius+16,y,board.flag,7],board.flag),false)
  assert.equal(windBadgeFree(slot,[x+radius+16,y,{},7],board.flag),true)
  // Long closing and opening edges can cross all corners even though no
  // sampled vertex is near a badge centre.
  const edges=[{x:-50,z:100},{x:540,z:100},{x:540,z:330},{x:-50,z:330}]
  assert.equal(windBadgeSlot(board,edges,65,.4),null)
})

test('arrow follows world wind, speed honors local cover and no-space fallback',()=>{
  const board=map(),path={points,get:()=>({yaw:0})},settings={race:true,raceWind:'left'}
  const game={wind:createRaceWind(path,settings),settings,path,clock:0}
  const calls=[],noop=()=>{}
  const ctx={save:noop,restore:noop,translate:noop,rotate:r=>calls.push(r),beginPath:noop,arc:noop,moveTo:noop,lineTo:noop,stroke:noop,fill:noop,fillText:text=>calls.push(text)}
  const frame=()=>{calls.length=0;drawWindBadge(ctx,board,game,70,.4);return calls.slice()}
  const arrow=frame()
  assert.ok(Math.abs(arrow[0])<1e-8)
  assert.equal(arrow[1],'25')
  game.yaw=Math.PI;game.windLoad={along:0,across:-25/3.6}
  assert.deepEqual(frame(),arrow)
  game.windLoad={along:0,across:0};assert.deepEqual(frame(),['静风'])
  const {x,y}=windBadgeSlot(board,points,70,.4)
  board.placed=[x,y,{},16];assert.deepEqual(frame(),[])
  board.placed=[];game.finished=true;assert.deepEqual(frame(),[])
  game.finished=false;settings.race=false;assert.deepEqual(frame(),[])
  settings.race=true;game.wind=null;assert.deepEqual(frame(),[])
})

test('coalesce accessible wind text without leaking old data through resets',()=>{
  const settings={race:true,raceWind:'left'},path={get:()=>({yaw:0})}
  const game={settings,wind:createRaceWind(path,settings),clock:4,resetSerial:1,windLoad:{along:0,across:25/3.6}}
  const first=windMapDescription(game)
  assert.match(first,/左侧来风 25/)
  game.windLoad.across=0;game.clock=4.99
  assert.equal(windMapDescription(game),first)
  game.clock=5;assert.match(windMapDescription(game),/当前位置无风/)
  game.windLoad={along:15/3.6,across:0};game.clock=5.1;game.resetSerial++
  assert.match(windMapDescription(game),/顺风 15/)
  game.windLoad.along=-15/3.6;game.clock=0
  assert.match(windMapDescription(game),/逆风 15/)
  game.finished=true;assert.equal(windMapDescription(game),'')
})
