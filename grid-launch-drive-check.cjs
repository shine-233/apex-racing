// Exercise the public grid path with real APEX drivetrains and tyres. Run
// alongside grid-launch-summary-check.mjs when the implementation is complete.
const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const {outputFiles}=buildSync({stdin:{contents:[
  "export {Drive} from './drive.js'",
  "export {cars} from './catalog.js'",
  "export {GridStart,gridLaunchRecord} from './grid-start.js'"
].join('\n'),resolveDir:__dirname},bundle:true,platform:'node',format:'cjs',write:false})
const runtime={exports:{}}
new Function('module','exports','require',outputFiles[0].text)(runtime,runtime.exports,require)
const {Drive,cars,GridStart,gridLaunchRecord}=runtime.exports
const dt=1/120,step=3,count=400,track={length:step*count,width:12,id:'A01'}
const point=index=>({x:0,y:0,z:-index*step,yaw:0,rx:1,rz:0,bank:0,grade:0,curve:0,width:track.width})
const points=Array.from({length:count},(_,i)=>point(i))
const path={track,count,step,points,get:i=>points[i]??point(i)}
const combustion=cars.find(car=>car.cyl>0&&car.hp>=400&&!new Drive(path,car,{}).energy)
const electric=cars.find(car=>!car.cyl&&car.hp>=400&&new Drive(path,car,{}).energy?.type==='EV')
assert.ok(combustion&&electric,'test requires a non-hybrid and an electric car')
for(const car of [combustion,electric])for(const wet of [false,true])for(const stability of [false,true]){
  const settings={race:true,wet,stability,assist:false,wear:false,damage:false,sound:false,rivalsCount:1}
  const sim=new Drive(path,car,settings)
  // Isolate the straight-line launch from any grid contact while retaining
  // the ordinary fixed-step player drivetrain.
  sim.rivals.length=0
  const grid=new GridStart(sim,undefined,()=>.4)
  const brake={throttle:0,brake:1,steer:0},go={throttle:1,brake:0,steer:0}
  for(let i=0;i<600&&!grid.released;i++)grid.step(brake,dt)
  assert.ok(grid.released)
  for(let i=1;i<24;i++)grid.step(brake,dt)
  let powered=false,tc=false,spin=false
  for(let i=0;i<120*14&&sim.speed<60/3.6;i++){
    grid.step(go,dt)
    for(const wheel of sim.wheels){
      if(wheel.airborne||wheel.load<=0||wheel.shaftForce<=0)continue
      powered=true
      if(wheel.tc)tc=true
      if(wheel.rimSpeed-wheel.hubSpeed>Math.max(1.5,.15*Math.abs(wheel.hubSpeed)))spin=true
    }
  }
  const result=gridLaunchRecord(sim)
  assert.ok(powered,car.name+' must report delivered wheel force')
  assert.ok(Math.abs(result.brakeRelease-.2)<1e-8)
  assert.ok(Math.abs(result.seconds-.2)<1e-8)
  assert.ok(result.to1>.2&&result.to60>result.to1,car.name+' should move and pass 60 km/h')
  assert.ok(result.to60<=sim.clock+1e-8&&result.to60>=sim.clock-dt-1e-8)
  assert.ok(result.spin60>=0&&result.spin60<=result.to60+1e-8)
  assert.ok(result.tc60>=0&&result.tc60<=result.to60+1e-8)
  assert.equal(result.tc60>0,tc)
  assert.equal(result.spin60>0,spin)
  if(!stability)assert.equal(result.tc60,0)
  grid.dispose()
  assert.equal(gridLaunchRecord(sim),null)
}
