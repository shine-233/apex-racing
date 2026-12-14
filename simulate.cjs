const esbuild=require('esbuild')
esbuild.buildSync({entryPoints:['catalog.js','drive.js'],bundle:true,platform:'node',format:'cjs',outdir:'qa',outExtension:{'.js':'.cjs'}})
const {tracks,cars,route,clamp}=require('./qa/catalog.cjs'),{Drive}=require('./qa/drive.cjs')
console.log(cars.length,tracks.length)
const paths=tracks.map(route)
for(const path of paths){
 const max=Math.max(...path.points.map(point=>Math.abs(point.grade)))
 const sim=new Drive(path,cars[33],{assist:true,stability:true})
 if(path.track.landmarks?.some(mark=>!Number.isFinite(mark.distance)))throw Error(path.track.name+' invalid corner')
 for(let frame=0;frame<360;frame++)sim.tick(1/120,{throttle:1,brake:0,steer:0})
 if(max>0.19||Math.abs(sim.side)>3||!Number.isFinite(sim.progress))console.log(path.track.name,max.toFixed(2),sim.progress.toFixed(),(sim.speed*3.6).toFixed(),sim.side.toFixed(1))
}
for(const car of cars)for(const wet of [false,true]){
 const sim=new Drive(paths[3],car,{assist:true,stability:true,wet})
 for(let frame=0;frame<540;frame++)sim.tick(1/120,{throttle:1,brake:0,steer:0})
 const peak=sim.speed
 for(let frame=0;frame<480&&sim.speed>0.01;frame++)sim.tick(1/120,{throttle:0,brake:1,steer:0})
 if(!Number.isFinite(sim.speed)||sim.progress<4||sim.speed>=peak||sim.wheels.some(wheel=>![wheel.temperature,wheel.load,wheel.brakeTemp,wheel.spin].every(Number.isFinite)))throw Error(car.name)
}
console.log('All cars accelerated and braked in wet and dry conditions')
let completed=0
for(const path of paths){
 const race=path.track.id==='IT'
 const sim=new Drive(path,cars[33],{assist:true,stability:true,race})
 const input={throttle:0.42,brake:0,steer:0}
 let maxSide=0
 for(let frame=0;frame<120*(path.track.length/9+45)*(race?3:1)&&(race?!sim.finished:sim.lap===1);frame++){
  const target=path.get(sim.index+Math.round(1+Math.abs(sim.speed)*0.16))
  const angle=Math.atan2(target.x-sim.x,sim.z-target.z)-sim.yaw
  input.steer=clamp(Math.sin(angle)*Math.max(1.6,sim.speed*0.34),-1,1)
  input.throttle=sim.speed>13?0:0.24
  sim.tick(1/120,input);maxSide=Math.max(maxSide,Math.abs(sim.side))
 }
 console.log(path.track.name,sim.lap,sim.last.toFixed(1),maxSide.toFixed(1),sim.progress.toFixed(1))
 if(race?sim.finished&&sim.rivals.every(rival=>Number.isFinite(rival.distance+rival.side+rival.heading)):sim.lap>1)completed++
}
console.log('Completed',completed,'/',paths.length)
if(completed!==paths.length)process.exitCode=1
