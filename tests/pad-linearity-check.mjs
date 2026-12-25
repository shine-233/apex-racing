import assert from 'node:assert/strict'
import {pedalFraction,pedalSensor,pedalPointList,validPedalPoints} from '../pad-linearity.js'
import {axisRaw,parsePadBackup,calibratedInput,canReleaseTogether,previewCurve} from '../controls.js'
import {replayReport} from '../pad-report-replay.mjs'
const near=(actual,want)=>assert(Math.abs(actual-want)<1e-8,actual+' != '+want)
const bare={steer:'-',throttle:'b4',brake:'f7',hand:'b8',analogHand:true}
for(const [rest,full] of [[0,1],[.95,.05],[.55,.65],[.4,.3]]){
  for(let mask=0;mask<8;mask++){
    const range={rest,full}
    if(mask)range.points=[.11,.32,.69].map((v,i)=>(mask>>i)&1?rest+v*(full-rest):null)
    assert.equal(validPedalPoints(range),!!mask)
    for(const mark of pedalPointList(range))near(pedalFraction(mark.reading,range),mark.travel)
    let last=0
    for(let i=0;i<=400;i++){
      const t=i/400,pos=pedalSensor(t,range)
      near(pedalFraction(pos,range),t)
      const output=pedalFraction(rest+t*(full-rest),range)
      assert(output>=last);last=output
    }
    for(const mode of 'bpnfr'){
      const {profile}=parsePadBackup({...bare,throttle:mode+'1',throttleRange:range,throttleExpo:2,throttleDead:.1})
      for(const travel of [0,.1,.25,.5,.75,1]){
        const {raw,command}=previewCurve(profile,'throttle',travel)
        near(raw,axisRaw(mode,pedalSensor(travel,range)))
        near(command,Math.max(0,(travel-.1)/.9)**2)
      }
      const threshold=Math.fround(axisRaw(mode,pedalSensor(.1+.9*Math.sqrt(.03),range)))
      assert.equal(calibratedInput(profile,'throttle',threshold),.03)
    }
  }
}
const range={rest:.9,full:.1,points:[.78,.61,.4]}
for(const points of [[],[null,null,null],[.65,.66,.3],[.85,.84,.2],[null,.95,null],[.76,.5,NaN],null,{},'bad']){
  assert.throws(()=>parsePadBackup({...bare,throttleRange:{...range,points}}),/中间点/)
}
assert.throws(()=>parsePadBackup({...bare,pressureHand:1}),/手刹/)
const old=parsePadBackup(bare).profile
assert.equal(previewCurve(old,'hand',.5),null)
const profile=parsePadBackup({...bare,pressureHand:true,handRange:range}).profile
assert.notEqual(profile.handRange.points,range.points)
near(calibratedInput(profile,'hand',.61),.5)
const restored=parsePadBackup({format:'apex6-pad-profile',version:1,deviceId:'usb',profile},'usb').profile
assert.deepEqual(restored.handRange,range)
assert.equal(restored.pressureHand,true)
const common={throttle:'f0',brake:'r0',throttleRange:{rest:.5,full:1,points:[.55,null,.93]},brakeRange:{rest:.5,full:.98,points:[null,.64,null]}}
assert(canReleaseTogether(common,['throttle','brake']))
assert(!canReleaseTogether({...common,brakeRange:{rest:.25,full:.98}},['throttle','brake']))
const raw=[.9,.9,.78,.61,.4,.1,.9],output=[0,0,.25,.5,.75,1,0]
for(const split of [false,true]){
  const report={format:'apex6-pad-diagnostics',version:1,bindings:{hand:'b5'},inputs:{hand:{status:'ready',...range,dead:0,pressureHand:true}},trace:{offsetMs:[-150,-125,-100,-75,-50,-25,0],raw:{hand:raw},output:{hand:output}}}
  if(split)report.pedals={bindings:{brake:'b5'},inputs:{brake:{...range,status:'ready',dead:0,expo:1}},raw:{brake:raw},output:{brake:output}}
  const result=await replayReport(report,{curves:true,advice:true,steps:true,detail:true})
  assert.equal(result.splitPedals,split)
  for(const field of split?['hand','brake']:['hand']){
    assert.equal(result.channels[field].mismatches,0)
    assert.equal(result.channels[field].zeroed,0)
    near(result.curvePreview[field][2].raw,.61)
    for(const [index,value] of output.entries())near(result.timeline[index][field].actual,value)
  }
  assert.match(result.advice.join(' '),/实体中间点/)
  const held=structuredClone(report)
  held.trace.raw.hand[0]=.61;held.trace.output.hand[0]=.5
  const gated=await replayReport(held,{detail:true})
  near(gated.timeline[0].hand.actual,0);near(gated.timeline[2].hand.actual,.25)
  const damaged=structuredClone(report)
  damaged.inputs.hand.points=[.1,.2,.3]
  await assert.rejects(replayReport(damaged),/中间点/)
  delete report.inputs.hand.pressureHand
  await assert.rejects(replayReport(report),/映射/)
}
console.log('通过踏板、压敏手刹、多点正反算、配置和分体回放测试。')
