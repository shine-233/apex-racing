import {clamp} from './catalog.js'
import {wingUnderCaution} from './race-caution.js'

export const drsActivations={
  DE:[[11,55],[16,73]],DE3:[[1,60],[4,140]],
  TR:[[11,-82],[14,69]],RU:[[1,-95],[10,70]],IT3:[[15,290]],
  FR2:[[7,170],[15,115]],PT:[[4,180],[15,245]],
  IT:[[7,170],[0,12]],CN:[[13,375,'exit'],[16,98]],JP:[[0,-100]],BE:[[4,305],[19,30]],
  NL:[[10,50],[13,40]],GB:[[5,30],[14,50]],AT:[[1,102],[3,100],[10,106]],
  CA:[[7,95],[12,-155],[14,70]],MC:[[19,18]],HU:[[1,6],[14,40]],BH:[[3,23],[10,50],[15,250]],
  US:[[11,345],[20,80]],ES:[[9,40],[16,57]],AU:[[8,250],[10,100],[14,30],[2,30]],
  AE:[[5,260],[7,165]],AZ:[[2,54],[20,347]],SG:[[5,48],[13,78],[14,100],[19,0,'exit']],
  MX:[[11,80],[17,240],[3,115]],BR:[[3,30],[15,-160]],US2:[[9,30],[16,525],[19,0]],
  QA:[[16,305]],US3:[[4,20],[14,-870]],SA:[[19,0,'exit'],[25,0,'entry'],[27,240]],IT2:[[19,40]]
}

const drsEnds={
  DE:[13,1],DE3:[2,6],TR:[12,1],RU:[2,13],IT3:[1],FR2:[8,1],PT:[5,1],
  IT:[8,1],CN:[14,1],JP:[1],BE:[5,1],NL:[11,1],GB:[6,15],AT:[3,4,1],
  CA:[8,13,1],MC:[1],HU:[2,1],BH:[4,11,1],US:[12,1],ES:[10,1],AU:[9,11,1,3],
  AE:[6,9],AZ:[3,1],SG:[7,14,16,1],MX:[12,1,4],BR:[4,1],US2:[11,17,1],
  QA:[1],US3:[5,14],SA:[22,27,1],IT2:[2]
}

const drsDetections={
  DE:[[10,-45],[15,-115]],DE3:[[1,-105],[4,0,'exit']],FR2:[[7,-75],[14,0]],
  TR:[[9,-82],[13,33]],RU:[[18,72],[10,-72]],IT3:[[15,0,'entry']],PT:[[4,-35],[15,65,'entry']],
  CN:[[12,0],[16,-35]],JP:[[15,40]],BH:[[1,-50],[9,-10],[14,-110]],ES:[[9,-86],[16,-80]],
  AU:[[6,40],[6,40],[13,-90],[13,-90]],US2:[[8,90],[16,70],[17,15]],SA:[[17,0,'exit'],[22,0,'entry'],[27,0,'exit']],
  IT:[[7,-95],[11,20]],BE:[[2,-240],[18,-160]],NL:[[10,0,'entry'],[12,20]],
  GB:[[3,-25],[11,0]],AT:[[1,-160],[3,-40],[10,-120]],CA:[[5,15],[9,110],[9,110]],
  MC:[[16,80]],HU:[[14,-5],[14,-5]],US:[[10,150],[18,65]],AE:[[5,-250],[7,50]],
  MX:[[9,70],[15,0,'exit'],[15,0,'exit']],BR:[[2,0],[13,30]],QA:[[15,40]],
  US3:[[2,10],[14,-1203]],IT2:[[17,-385]],AZ:[[2,-100],[20,0]],SG:[[4,0],[13,-102],[13,-102],[17,105]]
}

function turnMark(track,number){
  return track.landmarks?.find((mark,index)=>(mark.turn??index+1)===number)
}

function lineAt(track,[number,offset,anchor='distance']){
  const mark=number?turnMark(track,number):{distance:0}
  if(!mark)return null
  const station=mark[anchor]??mark.distance+(anchor==='exit'?35:-36)
  return (station+offset+track.length)%track.length
}

export function drsLines(track){
  return (drsActivations[track.id]??[]).map(line=>lineAt(track,line)).filter(Number.isFinite)
}

export function drsZones(track){
  const zones=[]
  for(const [index,line] of (drsActivations[track.id]??[]).entries()){
    const start=lineAt(track,line)
    const end=lineAt(track,[drsEnds[track.id][index],0,'entry'])
    if(!Number.isFinite(start)||!Number.isFinite(end))continue
    const detection=drsDetections[track.id]?.[index]
    const point=detection&&lineAt(track,detection)
    const sensor=point??(start-200+track.length)%track.length
    zones.push({start,end,sensor,drivers:new Map()})
  }
  return zones
}

export function drsAllowed(sim,driver,progress){
  const {length,id}=sim.path.track
  if(!id)return true
  if(!Number.isFinite(progress)||!Number.isFinite(length)||length<=0)return false
  const station=progress-Math.floor(progress/length)*length
  let allowed=false
  for(const zone of sim.drsZones){
    const {start,end,sensor}=zone
    const active=start<end?station>=start&&station<end:station>=start||station<end
    if(!sim.settings.race){
      if(active)return true
      continue
    }
    const entrant=driver===sim?sim.player:driver
    const clock=sim.clock
    const crossing=Math.floor((progress-sensor)/length)
    let record=zone.drivers.get(entrant)
    if(!record){
      record={crossing,eligible:false,pass:-Infinity,progress,furthest:progress,clock,resetSerial:driver===sim?sim.resetSerial:undefined}
      zone.drivers.set(entrant,record)
    }
    if(driver===sim&&record.resetSerial!==sim.resetSerial){
      record.furthest=record.progress
      record.resetSerial=sim.resetSerial
    }
    const elapsed=clock-record.clock,travel=progress-record.progress
    // The detector only accepts a forward crossing from a continuous physics
    // sample. Consume jumps as well so reversing and recrossing cannot reuse them.
    // Continuity is judged by plausible travel; a sparse sampling interval
    // still interpolates the crossing time.
    const interrupted=!Number.isFinite(elapsed)||elapsed<0||
      travel>220*elapsed+1||progress<record.furthest-.05
    if(interrupted||crossing<record.crossing){
      record.crossing=Math.max(crossing,record.crossing)
      record.eligible=false
      record.pass=-Infinity
      record.furthest=progress
    }else if(crossing>record.crossing){
      const line=crossing*length+sensor
      const valid=crossing===record.crossing+1&&elapsed>0&&travel>0&&record.progress<line
      record.pass=valid?record.clock+elapsed*((line-record.progress)/travel):-Infinity
      record.crossing=crossing
      record.eligible=false
      for(const [vehicle,other] of zone.drivers){
        // Cars on different laps can still pass this physical detector together.
        if(vehicle===entrant||vehicle.finished||other.pass>clock)continue
        const gap=record.pass-other.pass
        if(gap>0&&gap<1-1e-9)record.eligible=true
        if(gap<0&&gap>1e-9-1)other.eligible=true
      }
    }
    record.furthest=Math.max(record.furthest,progress)
    record.progress=progress
    record.clock=sim.clock
    if(active&&progress>=length&&record.eligible&&record.crossing===crossing)allowed=true
  }
  return allowed
}

const dragAreas={
  1:1.13,2:1.145,3:0.796,4:1.14,5:0.728,6:0.722,7:0.731,8:0.742,9:0.764,10:0.702,
  11:0.714,12:0.578,13:0.596,14:0.584,15:0.898,16:0.851,17:0.882,18:0.902,
  19:0.862,20:0.84,21:0.856,22:0.91,30:0.674,31:0.519,39:0.594,55:0.602,56:0.628,57:0.584
}

const active={1:[0.186,0.274],2:[0.179,0.266],4:[0.184,0.269],23:[0.093,0.161],24:[0.133,0.204],
  25:[0.089,0.185],27:[0.084,0.153],28:[0.078,0.183],29:[0.089,0.164],32:[0.093,0.17],33:[0.134,0.318],47:[0.068,0.114],50:[0.155,0.275]}

const lowArea=409*9.81/(0.612*(200/3.6)**2)
const highArea=860*9.81/(0.612*(285/3.6)**2)
const ultraArea=285*9.81/(0.612*(350/3.6)**2)
const taycanArea=220*9.81/(0.612*(305/3.6)**2)

export function downforceArea(sim,speed=sim.speed){
  if(sim.car.id===25)return sim.car.down/Math.max(1,(speed*3.6/250)**2)
  if(sim.car.id===26)return sim.car.down/Math.max(1,(speed*3.6/250)**2*40/150)
  if(sim.car.id===47)return ultraArea
  if(sim.car.id===48)return taycanArea
  if(!sim.setup.gt3)return sim.car.down
  const fraction=clamp((Math.abs(speed)*3.6-200)/85)
  return lowArea+(highArea-lowArea)*fraction
}

export function aeroLoads(sim,driver,pressure){
  const {setup}=sim
  const nominal=downforceArea(sim,driver.speed)*pressure*setup.densityRatio
  const trim=setup.active?1-setup.active[1]*driver.trim:1
  const damage=sim.settings.damage===false?null:driver.damage
  const front=nominal*setup.aeroFront*(1-0.57*(damage?.front??0))*(1-0.33*driver.draft)*(setup.gt3||sim.car.id===25?trim:1)
  const rear=nominal*(1-setup.aeroFront)*(1-0.62*(damage?.rear??0))*(1-0.136*driver.draft)*trim
  driver.frontAero=front
  driver.downforce=front+rear
}

const circuitElevations={
  MX:2238,ZA:1532,BR:779,AT:679,ES2:676,US3:632,DE:619,DE2:618,US5:481,BE:417,
  AU:3,BH:10,CN:3,ES:121,MC:11,CA:8,FR2:426,GB:152,DE3:102,HU:236,IT:187,SG:5,RU:2,JP:37,US:157,AE:5,IT2:40,PT:102,
  IT3:260,MY:36,TR:133,NL:6,FR3:218,PT2:130,BR2:4,SA:3,US2:2,QA:12,AZ:-22,US4:225,US6:225,AR:12,US7:8,US8:223,US9:231,FR:54
}

export function aeroProfile(car,trackId){
  const elevation=circuitElevations[trackId]??0
  const temperatureRatio=1-0.0065*elevation/288.15
  const densityRatio=temperatureRatio**4.25588
  const atmosphereKPa=101.325*temperatureRatio*densityRatio
  return {dragArea:dragAreas[car.id]??car.drag,active:active[car.id],densityRatio,temperatureRatio,atmosphereKPa}
}

export function dragArea(setup,driver){
  return setup.dragArea*setup.densityRatio*(setup.active?1-setup.active[0]*driver.trim+0.202*driver.airbrake:1)
}

export function gt3Wing(driver,dt,brake,straight,request){
  const velocity=driver.speed*3.6
  const emergency=brake>=0.78&&velocity>70
  driver.drsReady=velocity>100&&straight&&!brake
  const target=driver.drsReady&&request?1:0
  driver.trim+=clamp(target-driver.trim,-dt*9,dt*4.4)
  driver.airbrake+=clamp(Number(emergency)-driver.airbrake,-dt*5,dt*8.5)
}

export function speedWing(driver,dt,yawRate,hold,brake){
  const senna=driver.car.id===25
  const speed=senna?clamp((driver.speed*3.6-250)/65):clamp((driver.speed-39)/14)
  if(senna){
    const target=clamp((brake-0.2)/0.6)*clamp((driver.speed-16)/12)
    driver.airbrake+=clamp(target-driver.airbrake,-dt*5,dt*8.5)
  }
  const straight=clamp(1-Math.abs(driver.steer)*86)*clamp(1-Math.abs(yawRate)*4.5)
  const requested=hold?0:speed*straight
  const rate=requested>driver.trim?2.45:10
  driver.trim+=clamp(requested-driver.trim,-dt*rate,dt*rate)
}

export function straightLineTrim(sim,dt,brake){
  const {active}=sim.setup
  if(!active)return
  if(sim.setup.formula){
    const allowed=drsAllowed(sim,sim,sim.progress)
    sim.drsReady=allowed&&!wingUnderCaution(sim)&&!brake&&!sim.settings.wet&&sim.speed>39&&sim.throttle>=0.8&&sim.slip<0.35
    const target=sim.drsReady&&(sim.drsRequest??true)?1:0
    sim.trim+=clamp(target-sim.trim,-dt*10,dt*5)
    return
  }
  if(sim.setup.gt3){
    const straight=Math.abs(sim.steer)<0.017&&Math.abs(sim.yawRate)<0.086&&Math.abs(sim.lateral)<3.9
    gt3Wing(sim,dt,brake,straight&&!wingUnderCaution(sim)&&sim.slip<0.12&&!sim.settings.wet&&sim.throttle>=0.86,sim.drsRequest??true)
    return
  }
  speedWing(sim,dt,sim.yawRate,brake||sim.slip>0.35,brake)
}
