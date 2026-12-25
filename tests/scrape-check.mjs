import assert from 'node:assert/strict'
import {cars,route,tracks} from '../catalog.js'
import {drivingPulse} from '../controls.js'
import {Drive,wallClearance} from '../drive.js'
import {panelRattle,plankContact,plankSparkOffset,scrapeContact} from '../scrape.js'
import {sampleKerb} from '../weather-cover.js'
import '../audio.js'

function near(actual,expected,label){
  assert(Math.abs(actual-expected)<1e-7,`${label} expected ${expected}, found ${actual}`)
}

function fixture(sign,heading,progress,id,spacing=2){
  const car={type:'F',length:4,width:2,base:2.8}
  const track={width:5,id,length:400}
  const path={step:2,track,get:index=>({width:5,wallInsetLeft:0,wallInsetRight:0,projectWall:sign,
    x:0,y:0,z:-index*spacing,rx:1,rz:0,yaw:0,grade:0,bank:0,curve:0})}
  const wheels=[]
  for(const front of [true,false])for(const side of [-1,1]){
    wheels.push({side,offset:side*.84,arm:front?1.4:-1.4,front,steer:0,camber:0,radius:.33,rollingRadius:.33,
      tyreWidth:.34,rotationRate:front?42:60,load:3500,staticLoad:3500,compression:0,velocity:0,bumpVelocity:0})
  }
  return {speed:28,lat:0,side:sign*9.48,yaw:heading,yawRate:0,progress,clock:1,resetSerial:1,
    road:path.get(6),path,car,wheels,settings:{wet:false}}
}

let contacts=0
for(const id of ['IT','US5','US9'])for(const sign of [-1,1])for(const yaw of [0,Math.PI]){
  for(const progress of [12,12.6,13,13.4])for(const mode of ['both','front','rear','locked']){
    const sim=fixture(sign,yaw,progress,id,id==='IT'?2:2.25)
    const flank=sign*Math.cos(yaw)
    const front=sim.wheels[flank>0?1:0],rear=sim.wheels[flank>0?3:2]
    if(mode==='front')rear.offset=flank*.6
    if(mode==='rear')front.offset=flank*.6
    if(mode==='locked')rear.handLocked=true
    const label=`${id} ${sign} ${yaw} ${progress} ${mode}`
    const hit=scrapeContact(sim)
    const frontSpeed=Math.hypot(28,42*.33),rearSpeed=Math.hypot(28,rear.handLocked?0:60*.33)
    const surfaceSpeed=mode==='front'?frontSpeed:mode==='rear'?rearSpeed:(frontSpeed+rearSpeed)/2
    const station=(mode==='front'?1.4:mode==='rear'?-1.4:0)*Math.cos(yaw)
    near(hit.station,station,label)
    near(hit.wallStation,progress+station*(id==='IT'?1:2/2.25),label)
    near(hit.surfaceSpeed,surfaceSpeed,label)
    near(hit.sliding,28*Math.cos(yaw),label)
    const pulse=drivingPulse(sim,{},0,1)
    assert.equal(pulse.source,'擦墙',label)
    near(Math.max(pulse.weak,pulse.strong),.71*Math.sqrt(surfaceSpeed/47),label)
    assert.equal(Math.sign(pulse.weak-pulse.strong),flank,label)
    const rival={...sim,heading:yaw,distance:progress,speed:28*Math.cos(yaw),sideSpeed:0}
    const other=scrapeContact(sim,rival)
    near(other.surfaceSpeed,surfaceSpeed,label)
    near(other.wallStation,hit.wallStation,label)
    contacts++
  }
}
console.log(`${contacts} open-wheel player and rival wall contacts agree on shoulder speed, station and grip amplitude`)

for(const field of ['left','right','front','rear']){
  const sim=fixture(1,0,12,'IT')
  sim.damage={total:.55,[field]:.9}
  const voices=[{},{}]
  function render(fresh=false,impact=0){
    return sim.wheels.map(wheel=>panelRattle(sim,wheel,voices[wheel.side>0?1:0],fresh,impact))
  }
  const silence=[0,0,0,0]
  assert.deepEqual(render(true),silence)
  sim.clock+=.1
  for(const wheel of sim.wheels)wheel.velocity=2
  assert.deepEqual(render(),silence)
  for(const wheel of sim.wheels)wheel.velocity=0
  sim.clock+=.1
  assert.deepEqual(render(),silence)
  sim.clock+=.02
  for(const wheel of sim.wheels){wheel.curbPeak=1;sampleKerb(wheel,sim.clock);wheel.curbPeak=0}
  const expected=sim.wheels.map(wheel=>Number((wheel.front?'front':'rear')===field||(wheel.side<0?'left':'right')===field))
  assert.deepEqual(render().map(value=>Number(value>0)),expected)
  assert.deepEqual(render(),silence)
  sim.clock+=.2
  assert.deepEqual(render(),silence)
  for(const wheel of sim.wheels){wheel.rimStrikePeak=1;wheel.airborne=true}
  assert.deepEqual(render(),silence)
  for(const wheel of sim.wheels)wheel.airborne=false
  assert.deepEqual(render(false,.5),silence)
  for(const wheel of sim.wheels)wheel.rimStrikePeak=0
  sim.clock+=.02
  assert.deepEqual(render(),silence)
  sim.settings.damage=false
  assert.deepEqual(render(),silence)
  sim.settings.damage=true
  sim.resetSerial++
  assert.deepEqual(render(true),silence)
  sim.clock+=.22
  assert.deepEqual(render(),silence)
  for(const wheel of sim.wheels)wheel.velocity=2
  assert.deepEqual(render().map(value=>Number(value>0)),expected)
  sim.damage.total=0
  assert.deepEqual(render(),silence)
}
console.log('Panel rattles follow damaged faces, ignore flight and simultaneous impacts, and reset after repairs')

for(const roll of [-.08,0,.08]){
  const sim=fixture(1,0,12,'IT')
  Object.assign(sim,{speed:80,side:0,roll,heave:-.047,pitch:0,setup:{gearbox:'modern',travel:.05}})
  const pressure=plankContact(sim)
  assert(pressure>0&&pressure<=1)
  let previous=-Infinity
  for(let step=0;step<=64;step++){
    const offset=plankSparkOffset(sim,null,step/64)
    assert(offset>=previous-1e-9&&Math.abs(offset)<=.1350001)
    previous=offset
  }
  if(roll)assert(plankSparkOffset(sim,null,.5)*roll<0)
  sim.wheels[2].airborne=true
  assert.equal(plankContact(sim),0)
  assert.equal(plankSparkOffset(sim,null,.5),0)
}
console.log('Underfloor spark sources follow roll, stay within the plank and stop with a lifted rear wheel')

function wallVertex(path,index,sign){
  const row=path.get(index),inset=sign<0?row.wallInsetLeft:row.wallInsetRight
  const offset=sign*(row.width+5.48-(inset??0))
  return {east:row.x+row.rx*offset,south:row.z+row.rz*offset}
}

function checkWall(sim,hit,label){
  const {path,road,progress,speed,side}=sim,sign=Math.sign(side)
  const phase=hit.wallStation/path.step,knot=Math.round(phase)
  const segment=Math.abs(phase-knot)*path.step<1e-8?knot-Number(speed<0):Math.floor(phase)
  const start=wallVertex(path,segment,sign),end=wallVertex(path,segment+1,sign)
  const heading=Math.atan2(end.east-start.east,start.south-end.south)
  near(hit.sliding,speed*Math.cos(sim.yaw-heading),label)
  if(hit.wallOffset===undefined)near(hit.wallStation,progress+hit.station,label)
  else{
    const east=start.east+(end.east-start.east)*(phase-segment)-road.x
    const south=start.south+(end.south-start.south)*(phase-segment)-road.z
    near(hit.station,east*road.rz-south*road.rx,label)
    const gap=sign*(east*road.rx+south*road.rz-hit.projection-side)
    assert(gap>=-.000001&&gap<=.028001,`${label} gap ${gap}`)
  }
}

for(const id of ['IT','US5','US9']){
  const path=route(tracks.find(track=>track.id===id))
  let contacts=0,compound=0,shoulders=0,projected=0
  for(const car of cars.filter(car=>car.type==='F')){
    const sim=new Drive(path,car,{damage:true})
    const previous=shoulders
    for(const sign of [-1,1])for(let index=0;index<path.count;index+=5){
      const road=path.get(index)
      const {margin}=wallClearance(path,car,index,0,sign,0)
      for(const speed of [28,-9]){
        Object.assign(sim,{side:sign*(margin-.003),speed,lat:0,yaw:road.yaw,yawRate:0,road,progress:index*path.step})
        sim.clock+=1/120
        for(const wheel of sim.wheels)wheel.rotationRate=speed/wheel.radius
        const label=`${id} ${car.name} ${index} ${sign} ${speed}`
        const hit=scrapeContact(sim)
        assert(hit,label)
        checkWall(sim,hit,label)
        assert.equal(hit.pressure,1,label)
        if(hit.wallOffset!==undefined)projected++
        if(hit.frontSurfaceSpeed!==undefined){
          near(hit.surfaceSpeed,(hit.frontSurfaceSpeed+hit.rearSurfaceSpeed)/2,label)
          compound++
        }
        if(hit.surfaceSpeed!==undefined){
          assert(Number.isFinite(hit.surfaceSpeed)&&hit.surfaceSpeed>=0,label)
          shoulders++
        }
        contacts++
      }
    }
    assert(shoulders>previous,`${id} ${car.name} missed every tyre contact`)
  }
  console.log(`${id} ${contacts} contacts, ${projected} projected tangents, ${shoulders} surface speeds, ${compound} wheel pairs`)
}
