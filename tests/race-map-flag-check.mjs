import assert from 'node:assert/strict'
import test from 'node:test'
import {drawMap, clearRaceMap} from '../race-map.js'

// Draw through the real course cache, including the rebuilt layer when the
// referee changes the scope of a yellow without changing trackSignal.
test('race map distinguishes a local caution, a full course yellow and all clear', t => {
  const original=globalThis.Path2D
  globalThis.Path2D=class { moveTo(){} lineTo(){} closePath(){} }
  t.after(()=>{ if(original===undefined)delete globalThis.Path2D;else globalThis.Path2D=original })
  const strokes=[],labels=[],attributes=new Map()
  const noop=()=>{}
  const ownerDocument={createElement(){
    const canvas={addEventListener:noop}
    const context={canvas,stroke(){strokes.push(this.strokeStyle)},save:noop,restore:noop,setTransform:noop,translate:noop,clearRect:noop,setLineDash:noop}
    canvas.getContext=()=>context
    return canvas
  }}
  const canvas={width:528,height:300,ownerDocument,setAttribute:(k,v)=>attributes.set(k,v),removeAttribute:k=>attributes.delete(k)}
  const context={canvas,fillText(text){labels.push(text)},measureText(text){return {width:text.length*24}},drawImage:noop,clearRect:noop,fillRect:noop,save:noop,restore:noop,translate:noop,rotate:noop,stroke:noop,fill:noop,beginPath:noop,arc:noop,moveTo:noop,lineTo:noop,closePath:noop,setLineDash:noop}
  canvas.getContext=()=>context
  const points=[{x:0,z:0},{x:0,z:-250},{x:250,z:-250},{x:250,z:0}]
  const path={points,step:250,get:index=>points[(index%4+4)%4]}
  const track={name:'Circuit',length:1000,points,width:6}
  let referee='yellow'
  const game={settings:{race:true,laps:3},track,path,road:{x:0,z:-140,rx:1,rz:0,yaw:0,width:6},x:0,z:-140,yaw:0,side:0,lat:0,speed:28,lap:1,clock:5,progress:140,started:true,valid:true,rivals:[],trackSignal:'yellow',cautionAt:()=>referee}
  function frame(){labels.length=0;drawMap(canvas,track,true,game);return labels.join(' ')}
  assert.match(frame(),/黄旗 禁止超车/)
  assert.equal(strokes.at(-1),'#f5f9ff')
  referee='fullCourse'
  assert.match(frame(),/全场黄旗 禁止超车/)
  assert.equal(strokes.at(-1),'#ffdc37')
  assert.match(attributes.get('aria-label'),/全场黄旗，减速，禁止超车/)
  assert.equal(attributes.get('aria-label').match(/黄旗/g).length,1)
  const cached=strokes.length
  frame()
  assert.equal(strokes.length,cached)
  game.trackSignal='doubleYellow'
  assert.match(frame(),/双黄旗 准备停车/)
  assert.equal(strokes.at(-1),'#f5f9ff')
  game.trackSignal='fullCourse'
  assert.match(frame(),/全场黄旗/)
  assert.equal(strokes.at(-1),'#ffdc37')
  game.trackSignal='green';referee=''
  assert.doesNotMatch(frame(),/黄旗/)
  assert.equal(strokes.at(-1),'#f5f9ff')
  assert.match(attributes.get('title'),/绿旗/)
  game.drsZones=[{start:120,end:240,sensor:90,drivers:new Map()}]
  game.trackSignal='yellow';referee='fullCourse'
  assert.match(frame(),/全场黄旗/)
  assert.equal(strokes.at(-1),'#ffdc37','inactive DRS must not obscure the full-course signal')
  referee='yellow'
  assert.match(frame(),/黄旗 禁止超车/)
  assert.equal(strokes.at(-1),'#98a9bf','local caution still shows the disabled DRS section')
  game.drsZones=undefined
  const panel={position:920,caution:true,clear:9,blockedUntil:6}
  game.cautionAt.panels=[panel,{position:100,clear:-1}]
  game.trackSignal=''
  assert.doesNotMatch(frame(),/黄旗/,'warning at a remote panel is not a flag for this driver')
  assert.deepEqual(strokes.slice(-2),['#ff8439','#101b2a'],'blocked sector carries dark stripes')
  game.progress=885;game.trackSignal='yellow'
  assert.match(frame(),/黄旗 禁止超车 · 距区间 35 m/,'at 28 m/s the blockage will lift before reaching the post')
  assert.match(attributes.get('aria-label'),/距警戒区入口 35 m/)
  game.progress=900;game.trackSignal='doubleYellow'
  assert.match(frame(),/双黄旗 准备停车 · 距区间 20 m/)
  game.progress=980
  assert.match(frame(),/双黄旗 准备停车 · 区内余 120 m/)
  assert.match(attributes.get('aria-label'),/警戒区内剩余 120 m/)
  canvas.width=342
  assert.match(frame(),/双黄旗准备停车·余120m/)
  canvas.width=528
  frame()
  game.progress=140;game.trackSignal=''
  game.clock=6
  frame()
  assert.equal(strokes.at(-1),'#ffdc37','blocked sector reverts to ordinary yellow')
  game.progress=2140;game.lap=3
  const before=strokes.length
  frame()
  assert.equal(strokes.length,before+1,'the passed section after the finish is excluded on the final lap')
  game.clock=9
  const remaining=strokes.length
  frame()
  assert.equal(strokes.length,remaining,'expired sectors do not draw')
  clearRaceMap(canvas)
})
