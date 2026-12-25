import assert from 'node:assert/strict'
import {drivingPulse} from '../controls.js'
import {resetReserve,updateReserve} from '../drive-reserve.js'
import {drivingVehicle,rememberDriveSignals,copyDriveSignals,driveSignalLines} from '../pad-feedback.js'

function save(signals,sim,state,pulse,recovered=false){
  assert.ok(pulse)
  rememberDriveSignals(signals,{type:'dual-rumble',duration:pulse.duration,strongMagnitude:pulse.strong,
    weakMagnitude:pulse.weak,recovered,vehicle:drivingVehicle(sim,state,pulse)})
}

// Read the same fixed-step grip estimate as the motor request. The live
// simulation may have changed by the time the browser resolves the promise.
for(const [front,rear,axle] of [[.7,.43,'前轴'],[.45,.74,'后轴'],[.65,.65,'两轴']]){
  const sim={started:true,speed:30,clock:0,slip:0,setup:{lateralGrip:1},cornerReserve:resetReserve(),
    wheels:[front,front,rear,rear].map((use,index)=>({front:index<2,side:index%2?1:-1,road:'asphalt',
      capacity:3000,load:3000,staticLoad:3000,sideReserve:1,patchLateral:3000*use}))}
  for(let i=0;i<3;i++){sim.clock+=1/120;updateReserve(sim,1/120)}
  const state={reserveGain:.6},signals={}
  const pulse=drivingPulse(sim,state,25,.8)
  assert.equal(pulse?.source,axle+'抓地余量低')
  save(signals,sim,state,pulse)
  save(signals,sim,state,pulse,true)
  sim.cornerReserve.front=0;sim.cornerReserve.rear=0
  const copy=JSON.parse(JSON.stringify(copyDriveSignals(signals)))
  assert.equal(copy.reserve.vehicle.frontUse,front)
  assert.equal(copy.reserve.vehicle.rearUse,rear)
  const [line]=driveSignalLines(copy)
  assert.ok(line.includes(axle+'抓地余量低'))
  assert.ok(line.includes('前轴 '+Math.round(front*100)+'%、后轴 '+Math.round(rear*100)+'%'))
  assert.match(line,/振动比例 60%.*完成 2 次，其中回退 1 次/)
  assert.equal(drivingPulse(sim,state,90,.8),null)
}
{
  const sim={started:true,speed:55,clock:0,wheels:[],gear:5,throttle:.95,drsReady:true,drsRequest:false,trim:0}
  const state={lastFrame:0,drsReady:false},signals={}
  const pulse=drivingPulse(sim,state,16,.8)
  assert.equal(pulse?.source,'DRS 就绪')
  save(signals,sim,state,pulse)
  assert.match(driveSignalLines(copyDriveSignals(signals))[0],/DRS 就绪.*当前 5 挡.*油门输入 95%/)
  assert.equal(signals.drsReady.vehicle.drsReadyGain,undefined)
  assert.equal(drivingVehicle(sim,{},null),null)
}
for(const [source,key,bias] of [['轮胎失压','deflation','flexBias'],['轮圈受损','rimDamage','rimBias'],
  ['砂石','offTrack','gravelBias'],['擦墙','scrape','scrapeBias'],['悬架触底','suspension'],['水膜','hydro']]){
  const signals={}
  save(signals,{speed:20,brake:.8},{selectedLevel:.7,[bias]:-.5,mixedAbs:.6,absMask:3},
    {source,strong:.4,weak:.1,duration:55})
  const report=copyDriveSignals(signals)
  assert.equal(report[key].vehicle.driverCue,source)
  const lines=driveSignalLines(report)
  assert.equal(lines.length,2)
  assert.ok(lines[1].includes(source)&&lines[1].includes('混合请求'))
  if(bias)assert.match(lines[1],/偏左50%/)
  report[key].vehicle.driverCue='<invalid>'
  assert.equal(driveSignalLines(report).length,1)
}
{
  const sim={started:true,speed:35,clock:2,damage:{mirrorStrikes:{'-1':{clock:2,pulse:.8}}},wheels:[]}
  const state={},signals={}
  const pulse=drivingPulse(sim,state,20,.8)
  assert.equal(pulse?.source,'左后视镜擦碰')
  save(signals,sim,state,pulse)
  assert.equal(signals.mirror.vehicle.mirrorLevel,.8)
  assert.match(driveSignalLines(signals)[0],/左后视镜擦碰.*信号 80%/)
}
{
  const {PadFeedbackHud}=await import('../pad-feedback-hud.js')
  const hud=new PadFeedbackHud(true),parentElement={}
  const display={panel:{parentElement,hidden:true},title:{style:{},setAttribute(){}},status:{},announcement:{},meters:[]}
  hud.display=display
  const reserve={serial:1,axle:1,direction:1,until:1.095}
  const sim={started:true,speed:32,clock:1,cornerReserve:reserve,resetSerial:1}
  const show=(now,cue='',loss=0)=>{
    hud.begin(sim,now);hud.notice(cue,loss);hud.paint(parentElement,()=>'未连接手柄')
    return display.title.textContent
  }
  assert.equal(show(0),'前轴余量低')
  assert.equal(display.announcement.textContent,'前轴横向抓地余量低')
  sim.clock=1.2
  assert.equal(show(200),'前轴余量低')
  assert.equal(show(300,'制动盘水膜',.17),'盘湿 −17%')
  assert.equal(show(400,'升挡提示'),'建议升挡')
  assert.equal(show(500),'前轴余量低')
  assert.equal(show(600),'车况峰值')
  Object.assign(reserve,{serial:2,axle:2,until:1.295})
  assert.equal(show(700),'后轴余量低')
  sim.tc=true
  assert.equal(show(800),'车况峰值')
  sim.tc=false
  assert.equal(show(900),'车况峰值')
  Object.assign(reserve,{serial:3,axle:3})
  assert.equal(show(1000),'两轴余量低')
  sim.finished=true
  assert.equal(show(1100),'车况峰值')
}

