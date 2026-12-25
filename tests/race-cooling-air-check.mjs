import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createRaceWind,raceAir} from '../race-wind.js'
import {wheelTravelSpeed,radiatorAirSpeed,tyreAirSpeed} from '../race-cooling-air.js'
import {advanceEngineCooling} from '../engine-thermal.js'
import {brakeCooling} from '../brakes.js'
import {Drive} from '../drive.js'
import {cars,route,tracks} from '../catalog.js'

const car=cars.find(c=>c.cyl>0&&c.id===0)??cars.find(c=>c.cyl>0)
const path=route(tracks.find(t=>t.id==='IT'))
const wind=(id,speed,cover=0)=>raceAir({},createRaceWind(path,{race:true,raceWind:id}),2,path.get(0).yaw,speed,cover,car)
const close=(a,b,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
const wheel={offset:.82,arm:1.22,rollingSpeed:40}

test('relative motion keeps wheel spin separate from hub travel and duct flow',()=>{
  for(const id of ['head','tail','left','right','gust','calm']){
    const sim={speed:40,lat:0,yawRate:0,windLoad:wind(id,40)}
    const {along,across}=sim.windLoad
    close(wheelTravelSpeed(sim,wheel),40)
    close(radiatorAirSpeed(sim),Math.hypot(40-along,.24*across))
    close(tyreAirSpeed(sim,wheel),Math.hypot(40-along,across))
    close(tyreAirSpeed(sim,{...wheel,rimSpeed:110}),tyreAirSpeed(sim,wheel))
    sim.windLoad=wind(id,40,1)
    assert.equal(tyreAirSpeed(sim,wheel),40)
    assert.equal(radiatorAirSpeed(sim),40)
  }
})

test('lateral chassis velocity combines with crosswind and yaw at each hub',()=>{
  const sim={speed:40,lat:3,yawRate:.44,windLoad:{along:-3,across:4}}
  close(wheelTravelSpeed(sim,wheel,sim.windLoad),Math.hypot(43-.44*wheel.offset,-1+.44*wheel.arm))
  const heading=.24,s=Math.sin(heading),c=Math.cos(heading)
  const rival={speed:40*c-3*s,sideSpeed:40*s+3*c,heading,yawRate:sim.yawRate,windLoad:sim.windLoad}
  close(wheelTravelSpeed(rival,wheel,sim.windLoad),wheelTravelSpeed(sim,wheel,sim.windLoad))
  close(tyreAirSpeed(rival,wheel),tyreAirSpeed(sim,wheel))
  for(const air of [null,{}, {along:0,across:NaN}, {along:Infinity,across:3}]){
    sim.windLoad=air
    assert.equal(tyreAirSpeed(sim,wheel),40)
    assert.equal(radiatorAirSpeed(sim),40)
  }
})

test('headwind cools the engine and discs more, drafting slows both',()=>{
  const sample=(id,draft=0,cover=0)=>{
    const sim=new Drive(path,car,{race:true,engineThermalSimulation:true,wet:false,stability:true,assist:false})
    sim.speed=40;sim.windLoad=wind(id,40,cover);sim.draft=draft
    const w=sim.wheels[0]
    Object.assign(w,{rollingSpeed:40,rimSpeed:40,brakeTemp:450,brakeHeat:0})
    for(let i=0;i<240;i++){
      advanceEngineCooling(sim,1/120,.4)
      brakeCooling(sim,1/120,w)
    }
    return [sim.engineThermal.temperature,w.brakeTemp]
  }
  const head=sample('head'),calm=sample('calm'),tail=sample('tail'),behind=sample('head',1)
  for(const i of [0,1])assert.ok(head[i]<calm[i]&&calm[i]<tail[i]&&behind[i]>head[i])
  assert.deepEqual(sample('head',0,1),calm)
})

test('first rolling physics step already sees current wind and no stale wind after reset',()=>{
  const driving=id=>{
    const sim=new Drive(path,car,{race:true,raceWind:id,engineThermalSimulation:true,wet:false,stability:true,assist:false})
    sim.reset(true);sim.started=true;sim.gridHeld=false;sim.speed=34;sim.progress=0;sim.yaw=path.get(0).yaw
    sim.tick(1/120,{throttle:.4})
    return sim
  }
  const head=driving('head'),tail=driving('tail')
  assert.ok(head.engineThermal.temperature<tail.engineThermal.temperature)
  assert.ok(head.windLoad.along<0&&tail.windLoad.along>0)
  head.reset(true);assert.equal(head.windLoad,null)
})


test('radiator flow remains continuous on either side of a standstill',()=>{
  const sample=(speed,along,across=0)=>radiatorAirSpeed({speed,windLoad:{along,across}})
  for(const along of [-6,-2,0,2,6])for(const across of [-1,0,1]){
    close(sample(-1e-10,along,across),sample(0,along,across))
    close(sample(1e-10,along,across),sample(0,along,across))
    close(sample(along,along,across),Math.abs(.24*across))
  }
  close(sample(-5,0),5)
  close(sample(-5,5),6.75)
  close(sample(-5,-3),2)
  close(sample(1,5),1.4)
})

test('stationary wheels under strong wind receive no road spray or dust rinse',()=>{
  const sim=new Drive(path,car,{race:true,wet:true,stability:true,assist:false})
  sim.speed=0;sim.lat=0;sim.yawRate=0;sim.windLoad={along:-11,across:4}
  for(const w of sim.wheels){
    Object.assign(w,{rollingSpeed:0,rimSpeed:0,brakeTemp:80,water:1.2,brakeDust:.4,rotorFilm:0,brakeHeat:0})
    brakeCooling(sim,1/120,w,1)
    assert.equal(w.rotorFilm,0);assert.equal(w.brakeDust,.4)
    close(tyreAirSpeed(sim,w),Math.hypot(11,4))
  }
})

test('wheel heat uses identical wind at the tyre, caliper and rotor',async()=>{
  const {heat}=await import('../tyres.js')
  const sample=(id,wet,cover=0)=>{
    const sim=new Drive(path,car,{race:true,wet,stability:true,assist:false})
    sim.speed=40;sim.lat=2;sim.yawRate=.25;sim.windLoad=wind(id,40,cover)
    return sim.wheels.map(w=>{
      Object.assign(w,{rollingSpeed:40,rimSpeed:40,temperature:90,innerTemp:92,outerTemp:88,
        brakeTemp:425,caliperTemp:160,water:wet?.9:0,brakeHeat:0,tyreHeat:0,shoulderBias:0})
      heat(sim,1/120,w)
      return [w.temperature,w.brakeTemp,w.caliperTemp]
    })
  }
  for(const wet of [false,true]){
    const head=sample('head',wet),calm=sample('calm',wet),tail=sample('tail',wet)
    assert.deepEqual(sample('head',wet,1),calm)
    for(let i=0;i<4;i++)for(let j=0;j<3;j++){
      assert.ok(head[i][j]<calm[i][j]&&calm[i][j]<tail[i][j])
    }
  }
})
