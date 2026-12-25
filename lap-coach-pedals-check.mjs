import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const source=fileURLToPath(new URL('./lap-coach-pedals.ts',import.meta.url))
const {outputFiles}=await build({entryPoints:[source],bundle:true,write:false,format:'esm'})
const {exitThrottle,exitThrottleNotes,drawPedalTraces,pedalCursorForKey,pedalCursorForPoint,containedCanvasPoint}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const sample=(throttle,i)=>({distance:i*5,throttle,brake:0})
const now=[.1,.92,.6,.4,.85,.95,.99].map(sample)
const baseline=[.1,.1,.95,.95,.95,.95,.95].map(sample)
assert.equal(exitThrottle(now,0,6),20,'one brief opening must not qualify')
assert.ok(Math.abs(exitThrottle([sample(.3,0),sample(.95,1),sample(.95,2)],0,2)-5*11/13)<1e-9,'sustained acceleration position interpolates the throttle threshold')
assert.equal(exitThrottle([sample(.2,0),sample(.85,1),sample(.9,2)],0,2),5,'a threshold reached exactly on a sample keeps that station')
assert.ok(Math.abs(exitThrottle([{...sample(.95,0),brake:.1},{...sample(.95,1),brake:.04},{...sample(.95,2),brake:.02}],0,2)-2.5)<1e-9,'sustained acceleration position interpolates the brake release threshold')
assert.equal(exitThrottle(now,0,4),undefined,'confirmation cannot spill into the next corner')
assert.equal(exitThrottle([{...now[4],brake:.07},now[5]],0,1),undefined,'braking still active')
assert.equal(exitThrottle([now[4],undefined,now[5],now[6]],0,3),undefined,'no inference across gaps')
// The reference crosses 85% at 5+5*.75/.85 ≈ 9.4 m (interpolated), so the gap to 20 m rounds to 11 m.
assert.match(exitThrottleNotes(now,baseline,0,5,6),/晚 11 m/)
assert.match(exitThrottleNotes(baseline,now,0,5,6),/早 11 m/)
assert.match(exitThrottleNotes([sample(.1,0),sample(.95,1),sample(.95,2)],undefined,2,5,2),/弯标后约 3 m 达标/,'a non-grid corner marker is not rounded forward and called an exact point')
assert.doesNotMatch(exitThrottleNotes(now,undefined,0,5,6),/参考圈/)
assert.doesNotMatch(exitThrottleNotes(now,baseline,10,5,6),/晚 [0-9]/,'a car already at high throttle does not reveal the precise start')
assert.equal(exitThrottleNotes(now,undefined,30,5,6),'')
assert.equal(pedalCursorForKey('ArrowRight',2,[0,5]),3)
assert.equal(pedalCursorForKey('ArrowLeft',0,[0,5]),0)
assert.equal(pedalCursorForKey('PageUp',2,[0,15]),12)
assert.equal(pedalCursorForKey('PageDown',4,[0,15]),0)
assert.equal(pedalCursorForKey('Home',3,[2,10]),2)
assert.equal(pedalCursorForKey('End',3,[2,10]),10)
assert.equal(pedalCursorForKey('Enter',3,[2,10]),undefined)
const bitmap={width:780,height:320},stations=[10,30]
assert.deepEqual(containedCanvasPoint(300,120,{width:780,height:160},bitmap),{x:210,y:240})
assert.deepEqual(containedCanvasPoint(300,120,{width:390,height:320},bitmap),{x:600,y:80})
assert.equal(containedCanvasPoint(690,120,{width:780,height:160},bitmap),undefined)
assert.equal(containedCanvasPoint(300,250,{width:390,height:320},bitmap),undefined)
assert.equal(pedalCursorForPoint(57+703*.25,160,bitmap,bitmap,stations),15)
assert.equal(pedalCursorForPoint(195+(57+703*.25)/2,80,{width:780,height:160},bitmap,stations),15,'landscape letterboxing preserves chart position')
assert.equal(pedalCursorForPoint(100,80,{width:780,height:160},bitmap,stations),undefined,'left letterbox does not move the cursor')
assert.equal(pedalCursorForPoint(204.25,40,{width:390,height:320},bitmap,stations),undefined,'top letterbox does not move the cursor')
assert.equal(pedalCursorForPoint(204.25,160,{width:390,height:320},bitmap,stations),20)
assert.equal(pedalCursorForPoint(0,0,{width:390,height:0},bitmap,stations),undefined)

const strokes=[]
let path=[],dash=[]
const ctx={canvas:{width:780,height:320},save(){},restore(){},fillRect(){},fillText(){},setLineDash(v){dash=v},
  beginPath(){path=[]},moveTo(x,y){path.push(['M',x,y])},lineTo(x,y){path.push(['L',x,y])},
  stroke(){if(this.lineWidth===2.2)strokes.push({path,dash})}}
const gap=now.slice();gap[3]=undefined
drawPedalTraces(ctx,gap,baseline,[1,5],i=>57+(i-1)*703/4,5,{})
assert.equal(strokes.length,4)
assert.equal(strokes[0].path.filter(p=>p[0]==='M').length,2)
assert.deepEqual(strokes.map(s=>s.dash.length),[0,2,0,2])
assert.ok(strokes.every(s=>s.path.every(([,x,y])=>x>=57&&x<=760&&y>=33&&y<=183)))
