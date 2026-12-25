import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Drive,sampleRoad} from './drive.js'
import {cars,tracks,route} from './catalog.js'

const monza=route(tracks.find(track=>track.id==='IT'))
const car=cars[33],length=car.length+.025,width=car.width+.025
const near=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<=tolerance,a+' differs from '+b)
const settings={race:true,rivalsCount:9,assist:true,stability:true,damage:true}
function place(sim,index,side=0){
  const point=sampleRoad(sim.path,index,0,sim.road)
  Object.assign(sim,{index,totalIndex:index,progress:index*sim.path.step,side,
    x:point.x+point.rx*side,z:point.z+point.rz*side,y:point.y-point.bank*side,yaw:point.yaw})
}
function field(wet=false){
  const sim=new Drive(monza,car,{...settings,wet})
  place(sim,49)
  for(const [i,rival] of sim.rivals.entries())Object.assign(rival,{distance:sim.progress+(i+1)*180,side:0,plan:100})
  return sim
}
function samePose(sim){
  near(sim.player.side,sim.side);near(sim.player.distance,sim.progress)
  near(sim.player.heading,sim.yaw-sim.road.yaw)
  near(sim.y,sim.road.y-sim.side*sim.road.bank)
  near(sim.player.speed,sim.speed*sim.player.headingCos-sim.lat*sim.player.headingSin)
}

for(const wet of [false,true])test('ten-car '+(wet?'wet':'dry')+' grid stays put until release',()=>{
  const sim=new Drive(monza,car,{...settings,wet})
  const start=sim.traffic.map(driver=>driver.distance)
  const input={throttle:1,steer:0,brake:0}
  for(let i=0;i<30;i++)sim.holdGrid(1/120,input)
  assert.equal(sim.clock,0)
  assert.deepEqual(sim.traffic.map(driver=>driver.distance),start)
  sim.releaseGrid()
  for(let i=0;i<144;i++)sim.tick(1/120,input)
  samePose(sim)
  assert.ok(sim.traffic.every((driver,i)=>driver.distance>start[i]&&driver.speed>0))
  assert.equal(sim.contactSerial,0)
})

test('a free chassis splits separation equally on both axes, including lapped rivals',()=>{
  for(const human of [false,true])for(const axial of [false,true])for(const sign of [-1,1]){
    const sim=field(),a=sim.rivals[8],b=human?sim.player:sim.rivals[0]
    const start=sim.progress+(human?0:90),offset=sign*((axial?length:width)-.12)
    if(!human)b.distance=start
    Object.assign(a,{distance:start+monza.track.length+(axial?offset:0),side:axial?0:offset})
    sim.updateOpponents(0)
    const delta=axial?a.distance-monza.track.length-start-offset:a.side-offset
    near(delta,sign*.06);near(axial?b.distance-start:b.side,-delta)
    samePose(sim)
    const {progress,side}=sim
    sim.locate();near(sim.progress,progress);near(sim.side,side)
    assert.equal(sim.contactSerial,0)
  }
})

test('ten-car compression clears bodywork in different grid orders without moving the pack centre',()=>{
  for(const sign of [-1,1])for(const stride of [1,2,4,5,7,8]){
    const sim=field(),start=sim.progress
    const unwrap=driver=>driver.distance-Math.round((driver.distance-start)/monza.track.length)*monza.track.length
    for(const [i,rival] of sim.rivals.entries()){
      rival.distance=start+sign*(1+i*stride%9)*(length-.12)+(i%3)*monza.track.length
    }
    const total=()=>sim.traffic.reduce((sum,driver)=>sum+unwrap(driver),0)
    sim.player.distance=start
    const before=total()
    sim.updateOpponents(0)
    near(total(),before)
    const positions=sim.traffic.map(unwrap).sort((a,b)=>a-b)
    for(let i=1;i<positions.length;i++)assert.ok(positions[i]-positions[i-1]>=car.length)
    samePose(sim)
    const {progress}=sim
    sim.locate();near(sim.progress,progress)
  }
})

test('overtaking the last rival transfers both the lateral impulse and displacement',()=>{
  for(const wet of [false,true])for(const sign of [-1,1])for(const hz of [60,120,240]){
    const sim=field(wet),rival=sim.rivals[8]
    Object.assign(sim,{speed:45,lat:sign*3,clock:1,started:true})
    Object.assign(rival,{distance:sim.progress+1.3,side:sign*(width-.075),target:sign*width,speed:33})
    sim.updateOpponents(1/hz)
    assert.ok(sim.side*sign<0&&sim.lat*sign<3&&rival.sideSpeed*sign>0)
    near(sim.side,rival.nextSide-rival.side)
    const {contact}=sim.damage
    assert.equal(contact.otherId,8)
    assert.equal(contact.pairId,rival.damage.contact.pairId)
    assert.ok(contact.speed>0);near(contact.speed,rival.damage.contact.speed)
    samePose(sim)
  }
})

test('two-sided compression records the primary hits, not their solver residuals',()=>{
  for(const sign of [-1,1])for(const damage of [true,false]){
    const model=cars[0],sim=new Drive(monza,model,{...settings,damage,rivalsCount:2})
    for(const step of [0,1]){
      place(sim,0)
      Object.assign(sim,{clock:1+step/120,speed:60,lat:sign*2,yawRate:0,started:true})
      for(const [i,rival] of sim.rivals.entries()){
        const side=i?-sign:sign
        Object.assign(rival,{distance:0,side:side*(model.width-.04),speed:60,plan:2,target:side*model.width,
          sideSpeed:-side*(i?8:18)})
      }
      sim.updateOpponents(1/120)
      const {contact,priorContacts}=sim.damage,first=priorContacts.at(-1).contact
      assert.equal(sim.contactSerial,2*(step+1))
      assert.equal(first.otherId,0);assert.equal(contact.otherId,1)
      assert.equal(first.pairId,sim.rivals[0].damage.contact.pairId)
      assert.equal(contact.pairId,sim.rivals[1].damage.contact.pairId)
      assert.ok(first.speed>contact.speed&&contact.speed>15)
      assert.ok(first.right*sign>0&&contact.right*sign<0)
      assert.ok(sim.rivals.every(driver=>Math.abs(driver.side-sim.side)>=model.width))
      assert.equal(Boolean(sim.damage.total),damage)
    }
  }
})

test('recovery from the Baku castle wall leaves the full approaching field clear',()=>{
  const path=route(tracks.find(track=>track.id==='AZ'))
  const index=Math.floor(path.track.landmarks[8].distance/path.step)
  for(const sign of [-1,1]){
    const sim=new Drive(path,car,{...settings,wet:sign<0})
    place(sim,index,sign*(path.get(index).width+6))
    Object.assign(sim,{clock:2,started:true,speed:19,lat:sign*4})
    sim.locate()
    assert.ok(sim.damage.contact.wall)
    for(const [i,rival] of sim.rivals.entries())Object.assign(rival,{
      distance:index*path.step-(9-i)*9+(i===8?path.track.length:0),side:i%2?.3:-.3,speed:25,plan:5,target:0})
    const before=sim.rivals.map(driver=>driver.distance)
    sim.reset()
    assert.deepEqual(sim.rivals.map(driver=>driver.distance),before)
    assert.ok(sim.progress<index*path.step&&Math.abs(sim.side)+car.width*.5<sim.road.width)
    samePose(sim)
    for(let i=0;i<96;i++)sim.tick(1/120,{steer:0,throttle:0,brake:0})
    assert.equal(sim.contactSerial,0)
  }
})
