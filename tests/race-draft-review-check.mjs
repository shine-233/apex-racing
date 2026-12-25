import assert from 'node:assert/strict'
import {test} from 'node:test'
import {draftPower,recordDraftStep,draftReviewData,draftCsv,draftStintCsv} from '../race-draft-review.js'
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const event=()=>({started:true,settings:{race:true},path:{track:{length:1000}},raceLaps:3,clock:1,progress:900,resetSerial:1,draftSample:{draft:.5,watts:7000}})
function advance(game,start,end,dt=1,time=dt,lap=Math.floor(start/1000)+1,remaining=0){
  const clock=game.clock
  game.clock+=time;game.progress=end
  recordDraftStep(game,start,dt,50,clock,lap,remaining)
}
test('sample actual drag reduction including air damage at the same speed',()=>{
  const speed=50,pressure=1500,area=.8,draft=.5
  const still=pressure*area,actual=still*(1-.28*draft)
  near(draftPower(speed,pressure,area,draft,actual*.15),speed*(still-actual)*1.15)
  for(const args of [[-50,pressure,area,.5],[50,-10,area,.5],[0,pressure,area,.5],[50,pressure,area,0]])near(draftPower(...args),0)
})
test('split a crossing and clip the last tick to the finish clock',()=>{
  const game=event()
  advance(game,975,1025,1,1,1,.5)
  advance(game,1025,1075)
  const {total,rows}=draftReviewData(game)
  near(total.distance,100);near(total.longest,2);near(total.joules,14000)
  near(rows[0].joules,3500);near(rows[1].joules,10500)
  near(rows[0].longest,.5);near(rows[1].longest,1.5)
  game.finished=true;advance(game,2990,3040,1,.2)
  const last=draftReviewData(game).rows[2]
  near(last.seconds,.2);near(last.distance,10);near(last.joules,1400)
})
test('repeating an already passed timing line retains the official lap',()=>{
  const game=event()
  advance(game,990,1010,1,1,1,.5)
  advance(game,1010,990,1,1,2)
  advance(game,990,1010,1,1,2)
  const {rows}=draftReviewData(game)
  near(rows[0].seconds,.5);near(rows[1].seconds,2.5)
})
test('partial CSV reports elapsed race time and distinguishes the pending lap',()=>{
  const game=event()
  game.lap=2;game.wind={label:'阵风 18–45 km/h'}
  assert.equal(draftCsv(game),'')
  advance(game,975,1025,1,1,1,.5)
  const csv=draftCsv(game)
  assert.equal(csv.charCodeAt(0),0xfeff)
  const [header,first,next,total]=csv.slice(1).split('\r\n').map(row=>row.split(','))
  assert.equal(header.length,9);assert.equal(first.length,9)
  assert.equal(first[0],'第 1 圈');assert.equal(next[0],'第 2 圈（进行中）')
  assert.deepEqual(total,['截至暂停','1.0000','1.0000','100.00','50.00','1.0000','7.000','7.000','阵风 18–45 km/h'])
  game.finished=true
  assert.ok(draftCsv(game).includes('全场,'));assert.ok(!draftCsv(game).includes('进行中'))
})
test('short fades count work but do not inflate follow time, resets break continuity',()=>{
  const game=event()
  advance(game,100,150);game.resetSerial++;advance(game,150,200)
  game.draftSample={draft:.01,watts:12};advance(game,200,250)
  const {total}=draftReviewData(game)
  near(total.seconds,3);near(total.longest,1);near(total.following,2);near(total.joules,14012)
  game.clock=0;advance(game,0,50)
  near(draftReviewData(game).total.seconds,1)
  const practice=event();practice.settings.race=false;advance(practice,0,50)
  assert.equal(draftReviewData(practice),null)
})
test('a duplicated race sample is ignored, a new clock restarts collection',()=>{
  const game=event()
  advance(game,900,950)
  recordDraftStep(game,900,1,50,1,1,0)
  near(draftReviewData(game).total.seconds,1)
  game.clock=1.8;advance(game,940,960,.4)
  near(draftReviewData(game).total.seconds,.4)
  game.clock+=.2;advance(game,960,980,.4)
  const {total}=draftReviewData(game)
  near(total.seconds,.8);near(total.longest,.4)
})
test('a reverse step and a finish retain time without false draft distance',()=>{
  const game=event()
  game.clock=2;game.progress=870
  recordDraftStep(game,900,1,-30,1,1,0)
  near(draftReviewData(game).total.distance,0)
  game.clock=3;game.progress=1000;game.lap=2
  recordDraftStep(game,950,1,50,2,1,0)
  assert.equal(draftReviewData(game).rows.length,1)
  game.finished=true;game.clock=3.5;game.progress=3000
  recordDraftStep(game,2975,1,50,3,3,.5)
  const {total,rows}=draftReviewData(game)
  near(rows[2].seconds,.5);near(total.distance,75)
  near(total.joules,10500)
})
test('best stint retains the global start and separates both sides of the line',()=>{
  const game=event()
  advance(game,925,975)
  advance(game,975,1025,1,1,1,.5)
  game.draftSample.watts=9000
  advance(game,1025,1075)
  const {rows,total}=draftReviewData(game)
  assert.deepEqual([total.bestLap,total.bestStart,total.bestEndLap,total.bestEnd],[1,925,2,1075])
  assert.deepEqual([rows[0].bestStart,rows[0].bestEnd,rows[1].bestStart,rows[1].bestEnd],[925,1000,1000,1075])
  assert.deepEqual([total.peakLap,total.peakPosition,rows[1].peakPosition],[2,1025,1025])
  game.resetSerial++;advance(game,1050,1100)
  assert.equal(draftReviewData(game).total.bestEnd,1075)
})
test('longest stint ends exactly on the finish line even with tick overshoot',()=>{
  const game=event();game.finished=true
  advance(game,2990,3040,1,.2,3,.8)
  const {rows,total}=draftReviewData(game)
  assert.deepEqual([rows[2].bestStart,rows[2].bestEnd,total.bestEnd,total.bestEndLap],[2990,3000,3000,3])
})
test('stints retain cross-lap work and distinguish a reset from an open interval',()=>{
  const game=event()
  assert.equal(draftStintCsv(game),'')
  advance(game,975,1025,1,1,1,.5)
  const first=draftStintCsv(game).split('\r\n')[1].split(',')
  assert.deepEqual(first,['1','1.0000','2.0000','1','975.00','2','25.00','1.0000','50.00','7.000','7.000','1','975.00','静风','进行中'])
  game.resetSerial++
  assert.ok(draftStintCsv(game).endsWith('已结束'))
  advance(game,1025,1075)
  game.draftSample.draft=.025
  advance(game,1075,1125)
  const rows=draftStintCsv(game).split('\r\n')
  assert.equal(rows.length,3);assert.ok(rows[2].endsWith('已结束'))
})
test('interval storage stays bounded without dropping time from totals',()=>{
  const game=event()
  for(let n=0;n<1002;n++){game.resetSerial++;advance(game,400,450)}
  const rows=draftStintCsv(game).split('\r\n')
  assert.equal(rows.length,1001);assert.ok(rows[1].startsWith('3,'))
  assert.ok(rows[1000].startsWith('1002,'));near(draftReviewData(game).total.following,1002)
})
