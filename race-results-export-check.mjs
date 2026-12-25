import assert from 'node:assert/strict'
import {GridStart} from './grid-start.js'
import {finishResults,raceReview,recordRaceLap,recordRaceLeader} from './lap-results.js'

const event=(total,rivals)=>({
  settings:{race:true},raceLaps:total,path:{track:{length:1000}},started:true,finished:true,
  lap:total,progress:1000*total,clock:60*total,last:60,lastValid:true,resetSerial:1,side:0,rivals
})
const contextColumns=['赛道','玩家车辆','路面','玩家辅助制动','玩家稳定辅助','车损','胎耗','玩家燃油消耗','玩家发车名次或范围','玩家发动机冷却','玩家发车油门状态','玩家发车油门反应 (s)']
contextColumns.push('玩家灯灭至 60 km/h (s)','玩家灯灭至 100 km/h (s)')
contextColumns.push('玩家灯灭至 60 km/h 空转 (s)','玩家灯灭至 60 km/h 牵引力控制介入 (s)')
contextColumns.push('玩家灯灭至松刹车 (s)','玩家灯灭至 1 km/h (s)','玩家灯灭至首次升挡 (s)','玩家首次升挡车速 (km/h)')
contextColumns.push('竞速风况')
function sheet(sim,context){
  const html=finishResults(sim)
  const matched=html.match(/download="apex-results-(\d+)-laps\.csv" href="data:text\/csv;charset=utf-8,([^"]+)"/)
  assert.ok(matched)
  assert.equal(Number(matched[1]),sim.raceLaps)
  const source=decodeURIComponent(matched[2])
  assert.equal(source.charCodeAt(0),0xfeff)
  assert.doesNotMatch(source,/NaN|Infinity|undefined|null/)
  const [head,...rows]=source.slice(1).split('\r\n').map(row=>row.split(','))
  const contextStart=8+sim.raceLaps*2
  assert.deepEqual(head.slice(contextStart),contextColumns)
  assert.ok(rows.every(row=>row.length===head.length))
  const expected=Array.from({length:contextColumns.length},(_,index)=>context?.[index]??'')
  for(const row of rows)assert.deepEqual(row.slice(contextStart),expected)
  return new Map(rows.map(row=>[row[0],row.slice(0,contextStart)]))
}

const one=event(1,[
  {finished:true,finishTime:59.9998,side:1,distance:1000},
  {finished:false,distance:700,side:2},
  {finished:true,finishTime:NaN,side:0},
  {finished:false,side:0}
])
one.lastValid=false
recordRaceLap(one,0,.01,999)
const rows=sheet(one)
assert.deepEqual([...rows.keys()],['对手 1','你','对手 2','对手 4','对手 3'])
assert.equal(rows.get('对手 1')[3],'59.9998')
assert.ok(Number(rows.get('对手 1')[4])<0)
assert.equal(rows.get('你')[1],'可能 2–3')
assert.deepEqual(rows.get('你').slice(8),['60','无效'])
assert.deepEqual(rows.get('对手 2').slice(2),['未冲线','','','300','0','1','','尚未完成'])
assert.deepEqual(rows.get('对手 3').slice(2),['已冲线，用时待确认','','','','','1','','待确认'])
assert.deepEqual(rows.get('对手 4').slice(2,7),['未冲线，余程未知','','','',''])
one.path.track.title='蒙扎'
one.car={brand:'Ferrari',name:'499P',cyl:6}
Object.assign(one.settings,{wet:true,assist:false,stability:true,damage:true,wear:false,engineThermalSimulation:true})
one.fuel={enabled:true}
const context=['蒙扎','Ferrari 499P','湿地','关','开','开','关','开','','开']
sheet(one,context)
one.settings.engineThermalSimulation=false
sheet(one,[...context.slice(0,-1),'关'])
one.car.cyl=0
one.settings.engineThermalSimulation=true
sheet(one,[...context.slice(0,-1),''])
one.car.cyl=6

// A late correction is visible on the next review without modifying a prior download.
one.rivals[2].finishTime=58
const corrected=sheet(one,context)
assert.equal(corrected.get('对手 3')[3],'58')
assert.equal(corrected.get('你')[1],'3')
assert.equal(rows.get('对手 3')[3],'')

const multi=event(3,[{finished:true,finishTime:176,side:1,distance:3000}])
recordRaceLap(multi,0,.01,2999)
const missing=sheet(multi)
assert.deepEqual(missing.get('对手 1').slice(8),['','过线记录缺失','','过线记录缺失','','过线记录缺失'])
assert.deepEqual(missing.get('你').slice(8),['','过线记录缺失','','过线记录缺失','60','有效'])
const grid=event(1,[{finished:false,distance:4,previousDistance:3.9,side:1},{finished:false,distance:-4,previousDistance:-4.1,side:0}])
Object.assign(grid,{finished:false,clock:.01,lap:1,progress:0})
grid.settings.wet=false
recordRaceLeader(grid,0,.01)
Object.assign(grid,{speed:0,gear:1,holdGrid(){},releaseGrid(){},tick(dt,input){
  this.speed+=dt*10*input.throttle
  if(this.speed>=9.99)this.gear=2
}})
const gridStart=new GridStart(grid,undefined,()=>0)
grid.wheels=Array.from({length:4},()=>({load:3000,shaftForce:1200,hubSpeed:7,rimSpeed:7,tc:false}))
gridStart.step({throttle:0,brake:1},.01)
for(let step=0;step<400&&!gridStart.released;step++)gridStart.step({throttle:0,brake:1},.01)
assert.equal(gridStart.released,true)
for(let i=0;i<300;i++){
  grid.wheels[2].rimSpeed=i<40?12:7
  grid.wheels[3].tc=i<25
  gridStart.step({throttle:1,brake:0},.01)
}
Object.assign(grid,{finished:true,clock:60,progress:1000})
Object.assign(grid.rivals[0],{finished:true,distance:1000,finishTime:58})
grid.rivals[1].distance=900
recordRaceLap(grid,0,.01,999)
sheet(grid,['','','干地','','','','','','2','','灯灭后踩下','0.010','1.677','2.788','0.400','0.250','0.010','0.038','1.010','36.0'])
grid.wind={label:'起点逆风 20 km/h'}
sheet(grid,['','','干地','','','','','','2','','灯灭后踩下','0.010','1.677','2.788','0.400','0.250','0.010','0.038','1.010','36.0','起点逆风 20 km/h'])
delete grid.wind
const launchView=finishResults(grid)
assert.ok(launchView.includes('<summary>发车 · 灯灭至 100 km/h 用时 2.788 秒</summary>'))
assert.ok(launchView.includes('<dt>松刹车</dt><dd>0.010 秒</dd>'))
assert.ok(launchView.includes('<dt>首次升挡</dt><dd>1.010 秒 · 36.0 km/h</dd>'))
assert.ok(launchView.includes('<dt>1 至 60 km/h</dt><dd>1.639 秒</dd>'))
assert.ok(launchView.includes('<dt>60 至 100 km/h</dt><dd>1.111 秒</dd>'))
assert.ok(launchView.includes('<dt>灯灭至 60 km/h 空转</dt><dd>0.400 秒</dd>'))
gridStart.dispose()
assert.doesNotMatch(finishResults(grid),/launch-review/)
const paused=event(1,[{finished:false,distance:400}])
paused.finished=false
paused.progress=500
assert.doesNotMatch(raceReview(paused),/apex-results-/)
assert.equal(finishResults(paused),'')

const fastestLabel=/全场最快已记录圈[^<]*/
assert.match(finishResults(one).match(fastestLabel)?.[0]??'',/对手 3 第 1 圈/)
assert.match(finishResults(multi).match(fastestLabel)?.[0]??'',/你 第 3 圈/)
// The rival's sub-millisecond lead must not break the displayed tie. A finish later than
// the recorded crossing (clock 60, no remaining step) is not yet known, so it stays before 60.
const tie=event(1,[{finished:true,finishTime:59.9998,side:1,distance:1000}])
recordRaceLap(tie,0,.01,999)
const tied=finishResults(tie).match(fastestLabel)?.[0]??''
assert.match(tied,/1:00.000/)
assert.match(tied,/对手 1 第 1 圈/)
assert.match(tied,/你 第 1 圈/)
const unavailable=event(1,[{finished:false,side:1,distance:700}])
unavailable.lastValid=false
recordRaceLap(unavailable,0,.01,999)
assert.doesNotMatch(finishResults(unavailable),fastestLabel)
