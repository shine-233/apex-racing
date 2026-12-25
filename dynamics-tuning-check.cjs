// Run from the project folder with node dynamics-tuning-check.cjs.
const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const bundle=buildSync({
  stdin:{contents:[
    "export {Drive} from './drive.js'",
    "export {cars,tracks,route} from './catalog.js'",
    "export {gridPosition} from './grid-position.js'",
    "export {chassis,footprint,contactPatch} from './tyres.js'",
    "export {advanceCamber,advanceWaterLift} from './dynamics-contact.js'"
  ].join('\n'),resolveDir:__dirname},
  bundle:true,platform:'node',format:'cjs',write:false
})
const runtime={exports:{}}
new Function('module','exports','require',bundle.outputFiles[0].text)(runtime,runtime.exports,require)
const {Drive,cars,tracks,route,gridPosition,chassis,footprint,contactPatch,advanceCamber,advanceWaterLift}=runtime.exports
const near=(a,b,tolerance=1e-8)=>assert(Math.abs(a-b)<=tolerance,String(a)+' != '+String(b))
const dt=1/120
const step=3,count=400,track={length:count*step,width:12,id:'A01'}
const point=index=>({x:0,y:0,z:-index*step,yaw:0,rx:1,rz:0,bank:0,grade:0,curve:0,width:track.width})
const points=Array.from({length:count},(_,i)=>point(i))
const path={track,count,step,points,get:i=>points[i]??point(i)}
const setup={tyreFrontKPa:17,tyreRearKPa:-12,frontCamber:-0.5,rearCamber:0.25,brakeBias:4}
for(const car of cars)for(const wet of [false,true]){
  const stock=chassis(car,wet,'IT'),tuned=chassis(car,wet,'IT',setup)
  near(tuned.brakeOffset,0.04)
  for(let i=0;i<4;i++){
    const a=stock.wheels[i],b=tuned.wheels[i],offset=b.front?17:-12
    near(b.pressureKPa-a.pressureKPa,offset)
    near(b.startPressureKPa,b.pressureKPa)
    near((b.staticCamber-a.staticCamber)*180/Math.PI,b.front?-0.5:0.25)
    near(a.sidewallPressureKPa,b.sidewallPressureKPa)
    near(a.carcassPressureKPa,b.carcassPressureKPa)
    assert(b.front?b.contactArea<=a.contactArea:b.contactArea>=a.contactArea)
    const kelvin=b.gasTemp+273.15
    b.gasTemp+=25
    footprint(b)
    near(b.pressureKPa+b.atmosphereKPa,(b.startPressureKPa+b.atmosphereKPa)*(kelvin+25)/kelvin)
  }
}
const car=cars[33]
const race=new Drive(path,car,{race:true,rivalsCount:9,raceLaps:12,pacePercent:85,...setup})
const defaults=new Drive(path,car,{race:true})
assert.deepEqual([defaults.raceLaps,defaults.rivals.length,defaults.pacePercent],[3,5,100])
assert.deepEqual([race.raceLaps,race.rivals.length,race.pacePercent],[12,9,85])
assert.equal(new Drive(path,car,{rivalsCount:9}).rivals.length,0)
const bounded=new Drive(path,car,{race:true,rivalsCount:16,raceLaps:-2,pacePercent:160,tyreFrontKPa:100,frontCamber:-9,brakeBias:-40})
assert.deepEqual([bounded.raceLaps,bounded.rivals.length,bounded.pacePercent],[1,9,105])
assert.deepEqual([bounded.wheels[0].pressureOffset,bounded.wheels[0].camberOffset,bounded.setup.brakeOffset],[25,-1.5,-0.1])
for(let i=0;i<9;i++){
  const rival=race.rivals[i]
  assert(Number.isFinite(rival.pace)&&Number.isFinite(rival.reaction))
  if(i<5)near(rival.pace,defaults.rivals[i].pace*0.85)
  for(const w of rival.wheels)near(w.startPressureKPa,defaults.wheels[w.corner].startPressureKPa)
}
const start=race.rivals.map(r=>r.distance)
const staging=new Drive(path,cars[1],{})
for(let i=0;i<120;i++)staging.holdGrid(dt,{throttle:1,brake:1})
assert(staging.boost>0&&staging.speed===0)
staging.releaseGrid()
for(let i=0;i<90;i++)staging.tick(dt,{brake:1})
assert(!staging.reversing&&staging.speed===0)
staging.tick(dt,{brake:0})
for(let i=0;i<90;i++)staging.tick(dt,{brake:1})
assert(staging.reversing&&staging.speed<0)
for(let i=0;i<120;i++)race.holdGrid(dt,{throttle:1,brake:0.8,steer:0.25})
assert.deepEqual(race.rivals.map(r=>r.distance),start)
assert(!race.started&&race.gridHeld&&race.steer>0&&race.rev>0.4)
assert.deepEqual([race.clock,race.time,race.progress,race.speed],[0,0,0,0])
race.releaseGrid()
for(let i=0;i<120;i++)race.tick(dt,{throttle:0,brake:0,steer:0})
near(race.clock,1)
assert(race.rivals.every((r,i)=>r.distance>start[i]))
for(const r of race.rivals)for(const w of r.wheels){
  assert(Number.isFinite(w.camberThrust))
  assert(Math.abs(w.forceLat)<=w.lateralCapacity+1e-9)
}
// Exercise both timing lines without driving several thousand full laps.
for(const laps of [1,3,12,30]){
  const sim=new Drive(path,car,{race:true,rivalsCount:1,raceLaps:laps})
  sim.lap=laps;sim.started=true;sim.speed=20;sim.clock=7;sim.time=7
  sim.progress=laps*track.length-0.04;sim.totalIndex=laps*count-1
  const rival=sim.rivals[0]
  rival.distance=laps*track.length-0.05;rival.speed=22;rival.side=4
  sim.locate=()=>{sim.progress+=0.14}
  sim.tick(dt,{throttle:0.1})
  assert(sim.finished&&rival.finished)
  assert(sim.clock>7&&sim.clock<7+dt&&rival.finishTime>7&&rival.finishTime<7+dt)
}
// Service braking is independent of the parking brake. The released wheel
// has to roll back up before lateral grip and pneumatic trail recover.
for(const abs of [true,false]){
  const sim=new Drive(path,car,{abs,wet:true,wear:true,stability:false,brakeBias:8})
  sim.speed=23
  let intervened=false,locked=false
  for(let i=0;i<180;i++){
    contactPatch(sim,dt,sim.road,0,1)
    intervened||=sim.abs;locked||=sim.brakeLocked
    assert(sim.wheels.every(w=>!w.handLocked&&Number.isFinite(w.forceLong)))
    for(const w of sim.wheels)if(w.brakeLocked)near(w.rimSpeed,0)
  }
  assert.equal(intervened,abs);assert.equal(locked,!abs)
  if(!abs)assert(sim.wheels.some(w=>w.flatSpot>0))
  for(let i=0;i<120;i++)contactPatch(sim,dt,sim.road,0,0)
  assert(!sim.brakeLocked&&sim.wheels.every(w=>w.brakeSlipSpeed===0))
}
const tyre=chassis(car,true,'IT'),wheel=tyre.wheels[0]
const sample=(steps,initial,target)=>{
  const state={...wheel,hydro:initial}
  for(let i=0;i<steps;i++)state.hydro=advanceWaterLift(state,target,45,0.23,dt/steps)
  return state.hydro
}
const onset=sample(1,0,0.35),drained=sample(1,0.35,0)
assert(onset>0&&onset<0.35&&drained>0&&drained<0.35)
near(onset,sample(8,0,0.35));near(drained,sample(8,0.35,0))
advanceCamber(tyre,tyre.wheels,35,dt)
near(wheel.camberDemand,0)
wheel.camber-=0.03
advanceCamber(tyre,tyre.wheels,35,dt)
assert(wheel.camberDemand>0)
wheel.load=0
advanceCamber(tyre,tyre.wheels,35,dt)
near(wheel.camberDemand,0)
const halfWidth=Math.max(...cars.map(c=>c.width))*0.5
for(const venue of tracks){
  const circuit=route(venue)
  for(let index=-1;index<9;index++){
    const slot=gridPosition(circuit,index)
    assert(Math.abs(slot.side)+halfWidth<=slot.width,venue.id+' grid '+index)
  }
}
console.log('Vehicle tuning, service lock, launch, timing and water-lift checks passed for '+cars.length+' cars and '+tracks.length+' grids.')
