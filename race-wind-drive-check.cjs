// Exercise race wind through the same fixed-step physics and traffic as a race.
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
const car=cars.find(entry=>entry.cyl>0&&entry.hp>=400&&entry.down>0)
assert.ok(car,'requires a car with aerodynamic downforce')
function straight(wind,offset=0,gap=160){
  const settings={race:true,wet:false,assist:false,stability:false,wear:false,damage:false,sound:false,rivalsCount:1}
  if(wind!==undefined)settings.raceWind=wind
  const sim=new Drive(path,car,settings)
  const leader=sim.rivals[0]
  Object.assign(sim,{started:true,clock:5,speed:50,x:offset,yaw:0,side:offset,lat:0,yawRate:0})
  Object.assign(leader,{distance:sim.progress+gap,side:0,sideSpeed:0,speed:50,heading:0,plan:20,target:0})
  sim.tick(dt,{throttle:0,brake:0,steer:0})
  return sim
}
const base=straight(),calm=straight('calm'),head=straight('head'),tail=straight('tail')
for(const key of ['speed','downforce','side','yaw','lat','draft'])assert.equal(base[key],calm[key],key)
for(const key of ['speed','downforce','distance','draft'])assert.equal(base.rivals[0][key],calm.rivals[0][key],key)
for(const [up,still,down] of [[head,calm,tail],[head.rivals[0],calm.rivals[0],tail.rivals[0]]]){
  assert.ok(up.windLoad.along<0&&down.windLoad.along>0)
  assert.ok(up.windLoad.dragPressure>down.windLoad.dragPressure)
  assert.ok(up.downforce>still.downforce&&still.downforce>down.downforce)
}
const left=straight('left'),right=straight('right')
assert.ok(left.windLoad.sideForce>0&&right.windLoad.sideForce<0)
assert.ok(left.lat>right.lat)
assert.ok(left.rivals[0].windLoad.sideForce>0&&right.rivals[0].windLoad.sideForce<0)
// The same geometric gap gives more draft on the downwind side.
assert.ok(straight('left',1.4,20).draft>straight('left',-1.4,20).draft)
assert.ok(straight('right',-1.4,20).draft>straight('right',1.4,20).draft)
assert.ok(straight('calm',0,20).draft>straight('left',0,20).draft)
left.reset()
assert.equal(left.windLoad,null)
assert.equal(left.wind.id,'left')
