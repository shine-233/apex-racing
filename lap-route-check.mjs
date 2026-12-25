import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
async function source(name){
  const {outputFiles}=await build({entryPoints:[fileURLToPath(new URL(name,import.meta.url))],bundle:true,write:false,format:'esm'})
  return import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
}
const {routeWindow}=await source('./lap-route.ts')
const {recordReplayTraffic,replayTrafficAt}=await source('./lap-traffic.ts')
const path={step:2.5,get:index=>({x:0,z:-index*2.5,rx:1,rz:0,width:5})}
const series=(side,speed)=>Array.from({length:11},(_,i)=>({side,time:i*5/speed,brake:i===4?1:0}))
const run={points:series(2,10),reference:{points:series(-1,12)}}
const full=routeWindow(path,run,[0,10],5,780,460)
const current=full.position(1.25),reference=full.position(1.25,full.reference)
assert.equal(current.index,2.5)
assert.equal(reference.index,3)
assert.ok(current.x>reference.x,'eastward lane offset projects to the right')
assert.ok(current.y>reference.y,'a farther north position is higher on the map')
assert.equal(full.nearest(full.position(3).x,full.position(3).y,1),6)
assert.equal(full.timing(1.25).point.index,2.5)
assert.equal(full.timing(1.25).gap,-2.5,'expose reference gap outside the map canvas')
const corner=routeWindow(path,run,[3,7],5,780,460)
assert.equal(corner.position(1),undefined,'no extrapolation before the selected section')
assert.equal(corner.position(3.1,corner.reference),undefined,'a reference beyond the visible section is hidden')
assert.equal(corner.position(2.5).index,5)
assert.ok(Math.abs(corner.position(2).y-corner.position(2.5).y)>Math.abs(full.position(2).y-full.position(2.5).y),'a corner zooms to the selected segment')
delete run.points[4]
const gap=routeWindow(path,run,[0,10],5,780,460)
assert.equal(gap.position(2),undefined,'do not draw through missing measurements')
assert.equal(gap.position(1.5).index,3)
assert.equal(gap.position(2.5).index,5)
assert.equal(routeWindow(path,{points:[]},[0,10],5,780,460),undefined)

const rivals=[{distance:-5,side:1},{distance:65,side:-1}]
const recording=recordReplayTraffic(rivals.length)
recording.add(0,rivals)
recording.add(.02,rivals)
assert.equal(recording.traffic.frames.length,1,'records once per five hertz interval')
rivals[0].distance=3
rivals[1].distance=75
rivals[1].finished=true
recording.add(.2,rivals)
assert.deepEqual(replayTrafficAt(recording.traffic,.1).map(r=>r.distance),[-1,70],'interpolate unwrapped distances even at the timing line')
assert.equal(replayTrafficAt(recording.traffic,.1)[1].finished,false,'do not show a finish early')
assert.equal(replayTrafficAt(recording.traffic,.2)[1].finished,true)
assert.deepEqual(replayTrafficAt(recording.traffic,.3),[],'no extrapolation beyond known traffic')
const race={points:series(2,10),traffic:recording.traffic,number:1}
const raceMap=routeWindow(path,race,[0,10],5,780,460)
assert.equal(raceMap.opponents(.1).length,2)
assert.equal(raceMap.opponents(.1,0)[0].distance,-1)
assert.equal(raceMap.opponents(.1,1)[0].distance,70)
assert.equal(raceMap.timing(.1,1).rivalGap,69,'expose selected unwrapped rival gap relative to the player')
assert.equal(raceMap.opponents(.1,-2).length,0,'hide all rivals on request')
const raceCorner=routeWindow(path,race,[3,7],5,780,460)
assert.deepEqual(raceCorner.opponents(.1).map(r=>r.index),[1],'an opponent a lap ahead is still visible inside the selected corner')
