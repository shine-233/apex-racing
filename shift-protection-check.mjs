import assert from 'node:assert/strict'
import {cars} from './catalog.js'
import {Drive} from './drive.js'
import {rollingGearScale} from './transmission.js'
import {rememberPedals,shiftCaption,shiftTarget} from './dashboard.js'
import {drivingNotice} from './pad-feedback-hud.js'

const step=3,count=40,dt=1/120
const get=index=>({x:0,y:0,z:-index*step,yaw:0,rx:1,rz:0,bank:0,grade:0,curve:0})
const path={get,step,count,points:Array.from({length:count},(_,i)=>get(i)),track:{length:step*count,width:240}}
const sim=new Drive(path,cars[1],{})
sim.gear=2
const ratio=sim.setup.gears[1]/sim.setup.gears[0]
const currentRpm=0.988/ratio*1.02
sim.speed=sim.car.limit*sim.setup.gears[1]*rollingGearScale(sim)*currentRpm/3.6
const paddle={direction:-1}
rememberPedals(sim,{paddle},dt)
sim.lastPaddle=paddle
assert.equal(shiftCaption(sim),'HIGH')
assert.equal(shiftTarget(sim),1)
assert.deepEqual(drivingNotice('降挡转速保护'),{
  label:'降挡转速过高',
  detail:'降挡后转速将达到保护阈值，已保留当前挡位',
  color:'#ffc077'
})
sim.clock+=0.56
assert.equal(shiftCaption(sim),'')
console.log('Blocked downshift protection notice checks passed.')
