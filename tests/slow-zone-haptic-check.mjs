import assert from 'node:assert/strict'
import {slowZoneCue,sampleSlowZoneCue,takeSlowZoneCue} from '../slow-zone-haptic.js'
import {drivingPulse} from '../controls.js'
import {drivingVehicle} from '../pad-feedback.js'

const zone=gap=>(_progress,advance)=>advance?0:gap
const sim={started:true,speed:40,settings:{race:true},raceLaps:2,clock:0,progress:660,path:{track:{length:1000}},wheels:[],brake:.5,slowZoneDistance:zone(126)}
const state={}
assert.equal(slowZoneCue({...sim,progress:1920}),'')
assert.equal(slowZoneCue({...sim,slowZoneDistance:zone(160)}),'')
assert.equal(slowZoneCue({...sim,slowZoneDistance:zone(160),settings:{wet:true}}),'慢行区制动提示')
for(const override of [{speed:80/3.6},{speed:-40},{gridHeld:true},{started:false},{finished:true},{wrongWay:{active:true}},{slowZoneDistance:null},{slowZoneDistance:()=>Infinity}])assert.equal(slowZoneCue({...sim,...override}),'')
const alert=drivingPulse(sim,state,0,.8)
assert.equal(alert.source,'慢行区制动提示')
assert.ok(alert.weak>alert.strong)
assert.equal(drivingVehicle(sim,state,alert).slowZoneLevel,1)
assert.equal(drivingPulse(sim,state,90,.8),null)
sim.slowZoneDistance=zone(0)
const excess=drivingPulse(sim,state,110,.8)
assert.equal(excess.source,'慢行区超速')
assert.ok(excess.strong>excess.weak)
assert.equal(drivingPulse(sim,state,1600,.8),null)
const queue={}
sampleSlowZoneCue(sim,queue,0)
assert.equal(takeSlowZoneCue(queue,230,.8),null)
sim.speed=79/3.6
sampleSlowZoneCue(sim,queue,240)
sim.speed=82/3.6
sampleSlowZoneCue(sim,queue,260)
assert.equal(takeSlowZoneCue(queue,270,.8),null)
sim.speed=75/3.6
sampleSlowZoneCue(sim,queue,280)
sim.speed=85/3.6
sampleSlowZoneCue(sim,queue,310)
assert.equal(takeSlowZoneCue(queue,350,.8).source,'慢行区超速')
assert.equal(takeSlowZoneCue(queue,360,.8),null)
sim.slowZoneDistance=null
sampleSlowZoneCue(sim,queue,390)
assert.equal(queue.slowNotice,'')
sim.slowZoneDistance=zone(0)
sim.clock=8;sim.resetSerial=1
sampleSlowZoneCue(sim,queue,410)
assert.equal(takeSlowZoneCue(queue,420,.8).source,'慢行区超速')
sampleSlowZoneCue(sim,queue,1450)
assert.equal(takeSlowZoneCue(queue,1460,.8),null)
sim.clock=1
sampleSlowZoneCue(sim,queue,1480)
assert.equal(takeSlowZoneCue(queue,1490,.8).source,'慢行区超速')
sim.resetSerial++
sampleSlowZoneCue(sim,queue,1510)
assert.equal(takeSlowZoneCue(queue,1520,.8).source,'慢行区超速')
