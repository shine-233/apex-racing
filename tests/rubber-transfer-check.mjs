import assert from 'node:assert/strict'
import {wheelRubberTransfer} from '../rubber-transfer.js'
import {runningSurface} from '../surface.js'

const count=64,step=2
const row={curve:0,width:6}
const path={count,step,track:{length:count*step,width:6},get:()=>row}
const tyre=(offset,arm=0)=>({offset,arm,side:Math.sign(offset),staticLoad:3600,load:3600,treadWidth:.285,
  slipRatio:0,slipAngle:0,contactArea:.035})
const driver=(wheels=[tyre(-.92),tyre(.92)])=>({wheels,side:0,speed:28,road:{curve:0,yaw:0},yaw:0,
  resetSerial:1,progress:0,started:true,settings:{wet:false},rivals:[]})
const transfer=wheelRubberTransfer(path),marks=[]
function stamp(car,station,heading=0){
  marks.length=0
  transfer(car,station,heading,car.resetSerial,(row,across,radius,amount)=>marks.push({row,across,radius,amount}))
  return marks
}

const four=driver([tyre(-.85,1.4),tyre(.85,1.4),tyre(-.9,-1.2),tyre(.9,-1.2)])
four.wheels[0].slipRatio=-.75
four.wheels[1].dirt=.6
four.wheels[2].load=0
four.wheels[3].airborne=true
stamp(four,0)
assert.deepEqual(marks.map(m=>m.across),[-.85,.85])
assert.ok(marks[0].amount>marks[1].amount)
assert.equal(stamp(four,.1).length,0)
four.wheels[0].load=0
stamp(four,.2)
four.wheels[0].load=3600
assert.equal(stamp(four,.3).length,0)
four.wheels[0].looseShare=1
assert.deepEqual(stamp(four,2).map(m=>m.across),[.85])
const angled=driver([tyre(-.7,1.25)])
angled.road.curve=.005
const yaw=.27
stamp(angled,10,yaw)
const along=1.25*Math.cos(yaw)+.7*Math.sin(yaw)
assert.ok(Math.abs(marks[0].across-(1.25*Math.sin(yaw)-.7*Math.cos(yaw)-.0025*along**2))<1e-10)

const seam=driver([tyre(.88)])
stamp(seam,124.2)
seam.side=1
assert.deepEqual(stamp(seam,130.2).map(m=>m.row),[63,0,1])
assert.ok(marks[0].across<marks[1].across&&marks[1].across<marks[2].across)
seam.speed=-18
assert.deepEqual(stamp(seam,124.1).map(m=>m.row),[0,63,62])
seam.resetSerial++
assert.deepEqual(stamp(seam,128.2).map(m=>m.row),[0])
assert.deepEqual(stamp(seam,48.1).map(m=>m.row),[24])
seam.speed=0
assert.equal(stamp(seam,54.1).length,0)

const surface=runningSurface(path,true),player=driver(),other=driver([tyre(1.5)])
other.distance=11;other.heading=0
player.rivals.push(other)
const before=surface.data.slice()
player.settings.wet=true;surface.deposit(player)
assert.deepEqual(surface.data,before)
player.settings.wet=false;surface.deposit(player)
const first=surface.data.slice(),width=surface.columns
assert.notDeepEqual(first.slice(0,width),before.slice(0,width))
assert.notDeepEqual(first.slice(5*width,6*width),before.slice(5*width,6*width))
assert.deepEqual(first.slice(0,width),first.slice(-width))
surface.deposit(player);assert.deepEqual(surface.data,first)
assert.ok(surface.flush());assert.equal(surface.flush(),false)
assert.ok(Number.isFinite(surface.rubber(count-1,path.track.width,false)))
const lane=runningSurface(path),sample=tyre(.84)
lane.data.fill(0)
lane.data.fill(255,0,width);lane.data.fill(255,count*width)
assert.equal(lane.rubber.contact(0,0,false,sample,0),1+.029)
assert.equal(lane.rubber.contact(0,0,true,sample,0),1-.068)
assert.equal(lane.rubber.contact(step,0,false,sample,0),1)
assert.equal(lane.rubber.contact(-step*.5,0,false,sample,0),1+.029*.5)
assert.equal(lane.rubber.contact(step*(count-.5),0,true,sample,0),1-.068*.5)
assert.equal(lane.rubber.contact(-.05,path.track.width-.01,false,sample,.2)>1,true)
assert.equal(lane.rubber.contact(0,path.track.width+1,false,sample,0),1)
lane.data.fill(0);lane.data.fill(255,0,width/2)
sample.shoulderBias=.65
const inner=lane.rubber.contact(0,0,false,sample,0)
sample.shoulderBias=-.65
assert.ok(inner>lane.rubber.contact(0,0,false,sample,0))
console.log('Player and rival rubber transfer, load, slip, airborne separation and seam continuity passed')
