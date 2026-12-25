// Exercise garage interruptions without waiting for a browser frame or a
// wall clock timeout. One request allows at most one generator step.
import assert from 'node:assert/strict'
import {tracks,route} from './catalog.js'
import {runningSurface} from './surface.js'
import {pavingHistory,prewarmPavementHistory} from './pavement-wear.js'

const callbacks=new Map(),previousIdle=globalThis.requestIdleCallback,previousCancel=globalThis.cancelIdleCallback
let sequence=0,turns=0
function oneTurn(){
  assert.equal(callbacks.size,1,'only the selected track can prepare its history')
  const [token,callback]=callbacks.entries().next().value
  callbacks.delete(token)
  let fresh=true
  callback({timeRemaining(){if(!fresh)return 0;fresh=false;return 4}})
  assert.ok(++turns<20000,'idle preparation did not finish')
}
function finish(){while(callbacks.size)oneTurn()}
function start(path,settings){
  const surface=runningSurface(path,true)
  const {history,joints}=pavingHistory(path,surface.wear,settings)
  assert.equal(callbacks.size,0,'race start should retire the garage task')
  assert.equal(history.image.height,path.count)
  assert.equal(history.image.width,settings.quality>.8?384:192)
  return {surface,history,joints}
}
const cold={quality:1,wet:false},rain={quality:2,wet:true},low={quality:.8,wet:false}
const pathFor=id=>route(tracks.find(track=>track.id===id))
const track=pathFor('US9'),oval=pathFor('US8')
try{
  globalThis.requestIdleCallback=callback=>{callbacks.set(++sequence,callback);return sequence}
  globalThis.cancelIdleCallback=token=>callbacks.delete(token)
  const initial=start(track,cold),data=initial.history.image.data.slice()
  const freshRubber=initial.surface.data.slice(),seals=initial.joints.attribute.array.slice()
  initial.surface.deposit({started:true,index:0,settings:cold,speed:47,slip:.8,side:0,brake:1,rivals:[]})
  assert.notDeepEqual(initial.surface.data,freshRubber)
  assert.deepEqual(initial.surface.data.slice(0,64),initial.surface.data.slice(-64))
  const replay=start(track,cold)
  assert.notEqual(replay.surface.data,initial.surface.data)
  assert.deepEqual(replay.surface.data,freshRubber)
  assert.equal(replay.history.image.data,initial.history.image.data,'reuse the immutable atlas bytes')
  assert.notEqual(replay.history,initial.history,'separate disposable textures')
  assert.notEqual(replay.joints.attribute.array,initial.joints.attribute.array)
  initial.history.dispose();replay.history.dispose()

  // Swap venue while groove seeding is in progress, then deliver an old
  // callback as if it had already been queued by the browser.
  prewarmPavementHistory(track,cold)
  oneTurn()
  const stale=callbacks.values().next().value
  prewarmPavementHistory(oval,low)
  stale({timeRemaining:()=>5})
  oneTurn()
  const interrupted=start(oval,low)
  assert.equal(interrupted.joints,null)
  interrupted.history.dispose()

  // Launch in the middle of painting strips. The exact seal table and
  // rubber field must match the uninterrupted synchronous path.
  prewarmPavementHistory(track,cold)
  for(let i=0;i<Math.ceil(track.count/128)+4;i++)oneTurn()
  const partial=start(track,cold)
  assert.notEqual(partial.history.image.data,initial.history.image.data)
  assert.deepEqual(partial.history.image.data,data)
  assert.deepEqual(partial.joints.attribute.array,seals)
  assert.deepEqual(partial.surface.data,freshRubber)
  partial.history.dispose()

  // Upgrade quality after a completed idle bake. This keeps the original
  // field and only prepares the shared high-detail aggregate.
  prewarmPavementHistory(track,cold);finish()
  prewarmPavementHistory(track,rain);finish()
  const high=start(track,rain)
  assert.equal(high.history.image.data,partial.history.image.data)
  assert.equal(high.joints.micro.tile.image.width,512)
  assert.deepEqual(high.joints.attribute.array,seals)
  high.history.dispose()

  prewarmPavementHistory(oval,low);finish()
  const finished=start(oval,low)
  assert.deepEqual(finished.history.image.data,interrupted.history.image.data)
  finished.history.dispose()
  prewarmPavementHistory(track,rain);oneTurn()
  prewarmPavementHistory(track,low);oneTurn()
  prewarmPavementHistory(null)
  assert.equal(callbacks.size,0)
  console.log(JSON.stringify({idleTurns:turns,staticBytes:data.length,sealBytes:seals.byteLength,mutableTyreBytes:freshRubber.length}))
}finally{
  prewarmPavementHistory(null)
  if(previousIdle)globalThis.requestIdleCallback=previousIdle
  else delete globalThis.requestIdleCallback
  if(previousCancel)globalThis.cancelIdleCallback=previousCancel
  else delete globalThis.cancelIdleCallback
}
