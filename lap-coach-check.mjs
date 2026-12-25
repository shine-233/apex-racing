import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const source=fileURLToPath(new URL('./lap-coach.ts',import.meta.url))
const {outputFiles}=await build({entryPoints:[source],bundle:true,write:false,format:'esm'})
const module=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const coach=module.createLapCoach(100,[])
const sample=(progress,time,lap=1,options={})=>({progress,time,lap,speed:options.speed??20,brake:options.brake??0,throttle:1,steer:0,
  rivals:options.rivals,resetSerial:options.resetSerial??1,started:true,finished:false,valid:options.valid??true,last:0,lastValid:true})

coach.observe(sample(0,0))
for(let distance=1;distance<=100;distance++)coach.observe(sample(distance,distance/20))
coach.finish({...sample(100,0,2,{speed:0}),last:5,lastValid:true},true)
coach.observe(sample(100,0,2,{speed:0}))

assert.equal(coach.liveDelta(sample(150,2.5,2)),0,'live delta should compare elapsed lap time with reference at current distance')
assert.ok(Math.abs(coach.liveDelta(sample(152.5,2.5,2))+0.125)<1e-12,'the reference should interpolate between stations')
assert.equal(coach.liveDelta(sample(150,3,2)),0.5,'a slower current sector should show positive time loss')
assert.equal(coach.liveDelta(sample(150,3,2,{valid:false})),undefined,'invalid current laps should not show a delta')
assert.equal(coach.liveDelta(sample(150,3,2,{resetSerial:2})),undefined,'a reset that interrupts sampling should hide the live delta')
coach.observe(sample(150,3,2,{resetSerial:2}))
assert.equal(coach.liveDelta(sample(151,3.1,2,{resetSerial:2})),undefined,'delta should stay hidden after a reset until the lap changes')

const turns=module.createLapCoach(500,[{distance:300},{distance:100},{distance:200},{distance:600}])
assert.deepEqual(turns.sections.map(s=>[s.start,s.end]),[[0,30],[30,50],[50,81]],'adjacent corners share a boundary without overlap, duplicate stations are removed')
const lapTime=d=>d/20+Math.min(1,Math.max(0,(d-150)/100))
for(let d=0;d<500;d+=5)turns.observe(sample(d,d/20))
turns.finish({...sample(500,0,2,{speed:0}),last:25},true)
assert.ok(turns.cornerDeltas(turns.history[0]).every(d=>!d),'a first lap has no baseline')
for(let d=0;d<500;d+=5)turns.observe(sample(500+d,lapTime(d),2))
turns.finish({...sample(1000,0,3,{speed:0}),last:26},true)
const comparison=turns.cornerDeltas(turns.history[1])
assert.deepEqual(comparison.map(d=>d.delta),[0,1,0],'only the second corner loses a second even though the cumulative time stays behind')
assert.equal(comparison[1].baseline,5)
assert.equal(comparison[1].seconds,6)
delete turns.history[1].points[42]
assert.deepEqual(turns.cornerDeltas(turns.history[1]).map(d=>d?.delta),[0,undefined,0],'a missing interior sample excludes its section only')

const interrupted=module.createLapCoach(100,[])
for(let d=0;d<100;d+=5)interrupted.observe(sample(d,d/20,1,{resetSerial:d<25?1:2}))
interrupted.finish({...sample(100,0,2,{speed:0,resetSerial:2}),last:5},true)
assert.equal(interrupted.history[0].comparable,false,'a reset invalidates the reference even if it lands on the exact next station')
assert.equal(interrupted.liveDelta(sample(125,1,2,{resetSerial:2})),undefined)

const lines=module.createLapCoach(30,[])
const placement=(d,lap,offset)=>({...sample((lap-1)*30+d,d/10,lap),side:offset+d/10,road:{width:5+d/10}})
for(let d=0;d<30;d+=10)lines.observe(placement(d,1,-3))
lines.finish({...placement(30,1,-3),lap:2,last:3,speed:0},true)
for(let d=0;d<30;d+=10)lines.observe(placement(d,2,0))
lines.finish({...placement(30,2,0),lap:3,last:3,speed:0},true)
assert.equal(lines.history[0].points[1].side,-2.5,'left side of center is negative with interpolated stations')
assert.equal(lines.history[0].points[1].halfWidth,5.5,'track boundaries follow the actual variable road width')
const rows=module.lapTelemetryCsv(lines.history[1]).split('\r\n')
assert.equal(rows.length,8,'one header and seven stations should be separated by CRLF')
assert.deepEqual(rows[2].split(',').slice(-3),['0.5','11','-2.5'],'CSV exports current and reference positions as well as full width')
assert.equal(module.lapTelemetryCsv(coach.history[0]).includes('NaN'),false,'unknown position and width fields stay blank in CSV')

const brakeOnset=module.createLapCoach(100,[])
brakeOnset.observe(sample(0,0,1,{brake:0}))
brakeOnset.observe(sample(10,1,1,{brake:.5}))
brakeOnset.finish({...sample(100,0,2,{speed:0}),last:10},true)
assert.ok(Math.abs(brakeOnset.history[0].braking[0].distance-2.4)<1e-9,'braking point interpolates the 12 percent onset between continuous samples')
assert.ok(Math.abs(brakeOnset.history[0].braking[0].time-.24)<1e-9,'braking onset time is interpolated with distance')

const crowdedTraffic=module.createLapCoach(100,[])
const twelveRivals=Array.from({length:12},(_,index)=>({distance:index*8,side:index*.2}))
for(let distance=0;distance<100;distance+=5) crowdedTraffic.observe(sample(distance,distance/20,1,{rivals:twelveRivals}))
crowdedTraffic.finish({...sample(100,0,2,{speed:0,rivals:twelveRivals}),last:5},true)
assert.equal(crowdedTraffic.history[0].traffic?.size,9,'traffic review keeps its nine-rival display budget in larger fields')
assert.ok((crowdedTraffic.history[0].traffic?.frames.length??0)>1,'larger fields retain replay frames for their supported rival slots')

const previous=lines.history[0],next=lines.history[1]
assert.equal(lines.reviewChoices(previous).length,1,'a later same-start lap can be selected to review an earlier drive')
assert.equal(lines.reviewChoices(next).length,0,'the automatic baseline should not be listed twice')
const changed=lines.review(previous,next.number)
assert.equal(changed.reference,next)
assert.equal(previous.reference,undefined,'manual review leaves the original lap untouched')
assert.equal(lines.review(previous,previous.number),previous,'a lap cannot be compared with itself')
assert.equal(lines.review(previous,400),previous,'an expired selection falls back to the original baseline')
assert.equal(module.lapTelemetryCsv(changed).split('\r\n')[2].split(',')[6],'0.5','CSV follows the selected comparison')
next.standing=false
assert.equal(lines.reviewChoices(previous).length,0,'different start types cannot be compared')
next.standing=true;next.comparable=false
assert.equal(lines.reviewChoices(previous).length,0,'a non-comparable lap is never offered as a manual baseline')

