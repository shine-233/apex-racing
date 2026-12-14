import {tracks,route,cars,clamp} from './catalog.js'
import {Drive} from './drive.js'
import {Euler,Vector3} from 'three'
import {roadFrame} from './road-frame.js'

const frame={},normal=new Vector3(),up=new Vector3(),angles=new Euler()

let hints=0,tagged=0,drift=0
for(const track of tracks){
  const path=route(track),sim=new Drive(path,cars[33],{assist:true,stability:true})
  for(const point of path.points){
    const grade=point.grade/Math.sqrt(1-point.grade**2)
    normal.set(point.bank*point.rx-grade*point.rz,1,point.bank*point.rz+grade*point.rx).normalize()
    for(const slide of [0,0.2,Math.PI/2,-Math.PI/2,Math.PI]){
      const yaw=point.yaw+slide
      roadFrame(point,yaw,frame)
      up.set(0,1,0).applyEuler(angles.set(frame.pitch,-yaw,frame.roll,'YXZ'))
      if(!(up.distanceTo(normal)<1e-8))throw Error('Bank alignment '+track.id+' '+slide)
    }
  }
  if(track.id==='PT2'){
    const widths=[14,14,14,10,10,10,10,10,18,18,14,14,14]
    const straight=track.length-track.landmarks.at(-1).exit+track.landmarks[0].entry
    if(track.length!==4182.72||Math.abs(straight-985.686)>.001||track.landmarks.map(mark=>mark.direction).join('')!=='RRRLRLRRLRRLR')throw Error('Estoril layout')
    for(const mark of track.landmarks){
      const width=track.widthAt(mark.distance/track.length)*2
      if(Math.abs(width-widths[mark.turn-1])>.001)throw Error('Estoril turn width '+mark.turn)
    }
    const slopes=path.points.map(point=>point.grade/Math.sqrt(1-point.grade**2))
    if(Math.abs(Math.max(...slopes)-.0675)>.0002||Math.abs(Math.min(...slopes)+.0556)>.0002)throw Error('Estoril gradients')
  }
  if(track.id==='US5'){
    const heights=path.points.map(point=>point.y)
    const range=Math.max(...heights)-Math.min(...heights)
    if(track.length!==5430||track.landmarks.map(mark=>mark.turn).join()!=='1,2,3,4,4A,4B,4C,4D,5,6,7,8,9,10,11')throw Error('Watkins Glen layout')
    if(track.landmarks.map(mark=>mark.direction).join('')!=='RRLRRLLRRLRRLLR')throw Error('Watkins Glen direction')
    if(!(range>43&&range<45&&track.heightAt(350/track.length)<-10))throw Error('Watkins Glen relief '+range)
    if(Math.abs(path.get(-1).grade-path.get(0).grade)>.01||path.get(0).distanceTo(path.get(-1))>3.1)throw Error('Watkins Glen finish seam')
    const outer=path.points.filter((point,index)=>index*path.step>=2210&&index*path.step<=2380)
    if(outer.some(point=>point.curve<1/250||point.curve>1/75))throw Error('Outer Loop curvature discontinuity')
    if(outer.some((point,index)=>index&&Math.abs(point.bank-outer[index-1].bank)>.003))throw Error('Outer Loop camber step')
    for(const mark of track.landmarks)if(!(mark.entry<mark.distance&&mark.distance<mark.exit))throw Error('Watkins Glen apex '+mark.turn)
  }
  if(track.id==='US9'){
    const heights=path.points.map(point=>point.y)
    const range=Math.max(...heights)-Math.min(...heights)
    const height=station=>track.heightAt(station/track.length)
    const drop=height(2441)-height(2578.16)
    if(track.length!==3602||track.landmarks.map(mark=>mark.turn).join()!=='1,2,3,4,5,6,7,8,8A,9,10,11')throw Error('Laguna Seca layout')
    if(track.landmarks.map(mark=>mark.direction).join('')!=='LLRRLLRLRLRL')throw Error('Corkscrew direction')
    if(!(range>54&&range<56&&Math.abs(drop-17.9832)<.001&&Math.abs(height(2441)-height(2730)-33.2232)<.001))throw Error(`Laguna Seca relief ${range} / ${drop}`)
    for(const [station,slope] of [[2465,.12],[2511,.18]])if(Math.abs((height(station-.1)-height(station+.1))*5-slope)>.001)throw Error('Corkscrew gradient '+station)
    if(Math.abs(path.get(-1).grade-path.get(0).grade)>.01||path.get(0).distanceTo(path.get(-1))>3.1)throw Error('Laguna Seca finish seam')
  }
  if(track.id==='US8'){
    if(Math.abs(track.length-.526*1609.344)>1e-6||track.landmarks.map(mark=>mark.direction).join('')!=='LLLL')throw Error('Martinsville layout')
    for(const lap of [-1,0,1])for(const fraction of [0,.25,.5,.75]){
      const degrees=Math.atan(track.bankAt(lap+fraction))*180/Math.PI
      if(Math.abs(degrees+(fraction%.5?12:0))>1e-6)throw Error('Martinsville bank')
    }
    if(path.points.some(point=>Math.abs(point.y+point.width*point.bank)>1e-6))throw Error('Martinsville apron height')
  }
  if(track.id==='US7'){
    const turns=track.landmarks
    if(track.length!==4023.36||turns.map(mark=>mark.direction).join('')!=='LLLL'||Math.abs(turns[0].entry-579.12)>.001||Math.abs(turns[2].entry-turns[1].exit-914.4)>.001)throw Error('Daytona layout')
    for(const [fraction,degrees] of [[0,18],[.5,3],...turns.map(mark=>[mark.distance/track.length,31])]){
      for(const lap of [-1,0,1])if(!(Math.abs(Math.atan(track.bankAt(lap+fraction))*180/Math.PI+degrees)<.001))throw Error('Daytona banking '+fraction)
    }
    const inner=path.get(0).bank*track.width
    for(const point of path.points){
      if(!(Math.abs(point.y+point.bank*point.width-inner)<.0001))throw Error('Daytona inside line height')
    }
    if(Math.abs(path.get(-1).distanceTo(path.get(0))-path.step)>.01)throw Error('Daytona finish seam')
  }
  if(track.id==='US6'){
    if(track.landmarks.length!==4||Math.abs(track.length-4023.36)>0.001)throw Error('Indianapolis oval distance')
    for(const mark of track.landmarks){
      const apex=path.get(Math.round(mark.distance/path.step))
      if(Math.abs(mark.exit-mark.entry-402.336)>0.001||Math.abs(Math.atan(apex.bank)*180/Math.PI+9.2)>0.001||Math.abs(apex.width*2-18.288)>0.001)throw Error('Indianapolis turn '+mark.turn)
    }
  }
  for(const mark of track.landmarks){
    hints++
    if(mark.direction!==(path.get(Math.round(mark.distance/path.step)).curve>0?'R':'L'))throw Error(`${track.id} ${mark.name}`)
  }
  if(!track.original)tagged+=track.landmarks.length
  const grade=Math.max(...path.points.map(point=>Math.abs(point.grade)))
  if(grade>.19)throw Error(`${track.id} grade ${grade}`)
  for(let frame=0;frame<360;frame++)sim.tick(1/120,{throttle:1,brake:0,steer:0})
  drift=Math.max(drift,Math.abs(sim.side))
  if(!process.argv.slice(2).includes(track.id)&&!process.argv.includes('all'))continue
  let near=[Infinity]
  for(let first=0;first<path.count;first++)for(let second=first+35;second<Math.min(path.count,first+path.count-35);second++){
    const firstPt=path.points[first],secondPt=path.points[second]
    if(track.id==='JP'&&Math.abs(first*path.step-2610)<60&&Math.abs(second*path.step-4691)<60&&Math.abs(firstPt.y-secondPt.y)>8)continue
    if(Math.abs(firstPt.x-secondPt.x)>near[0]||Math.abs(firstPt.z-secondPt.z)>near[0])continue
    const distance=Math.hypot(firstPt.x-secondPt.x,firstPt.z-secondPt.z)
    if(distance<near[0])near=[distance,first*path.step,second*path.step]
  }
  const input={throttle:0.42,brake:0,steer:0}
  let maxSide=0
  for(let frame=0;frame<120*(path.track.length/9+45)&&sim.lap===1;frame++){
    const target=path.get(sim.index+Math.round(1+Math.abs(sim.speed)*0.16))
    const angle=Math.atan2(target.x-sim.x,sim.z-target.z)-sim.yaw
    input.steer=clamp(Math.sin(angle)*Math.max(1.6,sim.speed*0.34),-1,1)
    input.throttle=sim.speed>13?0:0.24
    sim.tick(1/120,input)
    maxSide=Math.max(maxSide,Math.abs(sim.side))
  }
  console.log(path.track.name,sim.lap,sim.last.toFixed(1),maxSide.toFixed(1),sim.progress.toFixed(1),near.map(Math.round))
  if(sim.lap<2||near[0]<24)process.exitCode=1
}
console.log({hints,tagged,drift,special:tracks.filter(track=>!track.original&&track.widthAt).length})
