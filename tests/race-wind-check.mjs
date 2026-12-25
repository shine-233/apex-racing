import assert from 'node:assert/strict'
import {assistWindDeceleration} from '../race-wind.js'
import {test} from 'node:test'
import {createRaceWind,raceAir,windVector,raceWindLabel,raceWindReadout,normalizeRaceWind,wakeDrift,wakeOffset} from '../race-wind.js'
const car={length:4.6,height:1.3}
const track=yaw=>({get(){return {yaw}}})
const initial=(raceWind,yaw=0)=>createRaceWind(track(yaw),{race:true,raceWind})
const air=(id,speed=50,yaw=0,cover=0,clock=2,base=0)=>raceAir({},initial(id,base),clock,yaw,speed,cover,car)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' versus '+b)

test('safe static defaults, race-only selection and starting direction',()=>{
  assert.equal(createRaceWind(track(0),{race:false,raceWind:'head'}),null)
  assert.equal(createRaceWind(track(0),{race:true}),null)
  assert.equal(initial('calm'),null)
  assert.equal(initial('unlisted'),null)
  assert.equal(normalizeRaceWind('unknown'),'calm')
  assert.equal(raceWindLabel({race:false,raceWind:'gust'}),'')
  assert.equal(raceWindLabel({race:true,raceWind:'gust'}),'阵风 18–45 km/h')
  const head=air('head'),tail=air('tail')
  near(head.along,-20/3.6)
  near(tail.along,20/3.6)
  near(head.sideForce,0)
  near(tail.sideForce,0)
  assert.ok(head.pressure>air('calm').pressure&&tail.pressure<air('calm').pressure)
  near(air('head',50,Math.PI).dragPressure,tail.dragPressure)
  near(air('head',50,1.2,0,2,1.2).dragPressure,head.dragPressure)
})
test('wind on either side, cover, player heading and launch hold',()=>{
  const left=air('left'),right=air('right')
  near(left.across,25/3.6)
  near(left.sideForce,-right.sideForce)
  assert.ok(left.sideForce>0)
  near(air('left',50,Math.PI/2).along,25/3.6)
  near(air('left',50,0,.5).across,left.across/2)
  near(air('left',50,0,1).sideForce,0)
  near(air('tail',50,0,1).pressure,air('calm').pressure)
  for(const id of ['head','tail','left','right','gust']){
    const atRest=air(id,0)
    near(atRest.sideForce,0);near(atRest.dragPressure,0);near(atRest.pressure,0)
  }
  assert.match(raceWindReadout({wind:initial('left'),windLoad:left}),/左侧来风 25/)
  assert.match(raceWindReadout({wind:initial('right'),windLoad:air('right',40,0,1)}),/当前位置无风/)
})
test('a crosswind shifts the wake downwind, with a sheltered transition',()=>{
  const rate=(id,yaw=0,cover=0,speed=50)=>wakeDrift(initial(id),3,yaw,speed,cover)
  const left=rate('left'),right=rate('right')
  assert.ok(left>0)
  near(left,-right);near(left,-rate('left',Math.PI))
  near(rate('left',0,1),0);near(rate('left',0,0,12),0)
  near(rate('head'),0);near(rate('tail'),0);near(rate('calm'),0)
  near(wakeOffset(left,left,car.length,car.length),0)
  near(wakeOffset(left,right,30,car.length),0)
  near(wakeOffset(left,0,30,car.length),wakeOffset(left,left,30,car.length)/2)
  assert.ok(wakeOffset(left,left,30,car.length)>wakeOffset(left,left,15,car.length))
  assert.ok(rate('left',-.6)<rate('left',.6))
})
test('braking assistance subtracts only the change from still-air drag',()=>{
  const coast=(id,cover=0,draft=0)=>assistWindDeceleration(air(id,60,0,cover),60,.82,1280,draft)
  near(coast('calm'),0);near(coast('head',1),0)
  assert.ok(coast('head')>0&&coast('tail')<0)
  near(coast('head',0,1),.72*coast('head'))
  near(assistWindDeceleration(null,60,.82,1280),0)
})
test('deterministic bounded gust across render rates and shared driver clock',()=>{
  const wind=initial('gust',.71)
  const slow=initial('gust',.71)
  let min=Infinity,max=0
  for(let i=0;i<=120*60;i++){
    const v=windVector(wind,i/120)
    const speed=Math.hypot(v.x,v.z)*3.6
    min=Math.min(min,speed);max=Math.max(max,speed)
    assert.ok(speed>=18-1e-6&&speed<=45+1e-6)
    if(i%4===0){
      const s=windVector(slow,i/120)
      near(s.x,v.x);near(s.z,v.z)
    }
  }
  assert.ok(max-min>20)
  const expected=air('gust',49,.83,0,0,.71)
  assert.deepEqual(raceAir({},wind,0,.83,49,0,car),expected)
})
