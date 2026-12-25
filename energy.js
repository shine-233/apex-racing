import {clamp} from './catalog.js'
import {advanceEnergyTemperature} from './energy-thermal-step.js'

const packs={
  32:[120,452/1352,4,0.326,300,1.13,1.109],
  47:[93.7,288/1138,3,0.297,300,1.04,1.31],
  48:[97,0.37,2,0.262,400,0.55,1.238,105],
  49:[100,0.325,3,0.269,175,1.57,1.095],
  50:[54,0.5,4,0.309,320,1.12,1.1],
  51:[84,175/478,2,0.322,315,1.31,0.941]
}

const highSpeedLoss={32:[40,24,0.228],47:[27,14,0.24],49:[28,16,0.046],50:[28,16,0.325]}

const prototypes={
  6:[4.32e6,200000,200000,true,500000],
  7:[4.86e6,50000,180000,false,500000],
  8:[4.32e6,200000,200000,true,500000],
  9:[4.32e6,200000,200000,true,500000],
  10:[600000,170000,170000,true,null,410000]
}

const roadHybrids={
  23:{capacity:1.2*3.6e6,enginePeak:1001*745.7,combined:1055*735.5,combinedTorque:880,front:0,rear:120000,rearTorque:280,recovery:110000,motors:1,electricReverse:'rear'},
  24:{capacity:8.4*3.6e6,enginePeak:422000,combined:782000,gearLimits:[485000,620000,635000,655000,675000,700000,782000],
    front:240000,rear:120000,recovery:240000,dischargeLimit:390000,motors:3,frontRpm:12000,frontRatio:15.9,rearTorque:145,frontShiftFill:true},
  28:{capacity:2.3*3.6e6,enginePeak:800*735.5,combined:963*735.5,front:0,rear:120000,rearTorque:189,recovery:105000,motors:1},
  29:{capacity:6.8*3.6e6,enginePeak:447000,front:95000,rear:115000,recovery:160000,regenDecel:0.5,dischargeLimit:230000,motors:2,disconnect:265,frontRpm:16000,frontTorque:210,rearTorque:375,weakenRpm:6500},
  35:{capacity:397.4*9.5*3600,enginePeak:607000,combined:747000,front:220000,rear:110000,recovery:180000,dischargeLimit:250000,motors:3,frontRpm:3500,frontRatio:4.95,rearRpm:10000,electricReverse:'front'},
  40:{capacity:3.9*3.6e6,enginePeak:500*735.5-100000,front:50000,rear:50000,recovery:90000,motors:1,shared:true,torque:180,reduction:9}
}

export function powerStorage(car,trackId){
  const prototype=prototypes[car.id],road=roadHybrids[car.id]
  const formula=[1,2,4].includes(car.id)
  if(prototype||road||formula){
    const [capacity,peak,recovery,frontMotor,raceLimit,enginePeak]=prototype??(road?[road.capacity,road.front+road.rear,road.recovery,false]:[4e6,120000,120000,false,null,car.hp*735.5-120000])
    const motors=road?.motors??1
    const baseSpeed=road?.shared?peak*car.wheels[0][2]/(road.torque*road.reduction):19
    return {type:'ERS',prototype:!!prototype,frontMotor,raceLimit,enginePeak,road,capacity,soc:prototype?0.78:0.95,temperature:39,derate:1,motors,peak,recovery,baseSpeed,
      crankTorque:formula?200:null,lapUseLimit:formula?4e6:car.id===10&&trackId==='FR'?2e6:Infinity,lapRegenLimit:formula?2e6:Infinity,
      lapUsed:0,lapRecovered:0,driveKW:0,regenKW:0,motorTorque:Array(motors).fill(0),share:0,coast:0}
  }
  if(!packs[car.id])return null
  const [kwh,frontShare,motors,baseSpeed,recovery,lift,grip,grossKwh=kwh]=packs[car.id]
  const power=car.id===47?1138000:car.id===32?1408000:car.id===51?478000:car.id===48?815000:car.id===50?1000000:car.hp*735.5
  const dischargeLimit=car.id===47?1330000:car.id===51?power/0.905:power*1.089
  return {type:'EV',capacity:kwh*3.6e6,grossCapacity:grossKwh*3.6e6,soc:0.92,temperature:32,derate:1,frontShare,nominalFrontShare:frontShare,motors,grip,lift,
    recovery:recovery*1000,peak:power,dischargeLimit,baseSpeed:car.wheelTorque?power*0.956*car.wheels[0][2]/car.wheelTorque:baseSpeed*car.limit/3.6,attack:0,launch:0,cooldown:0,
    motorTorque:Array(motors).fill(0),traction:[0,0,0,0],driveKW:0,regenKW:0,coast:0}
}

export function resetPower(energy){
  if(!energy)return
  energy.motorTorque.fill(0);energy.traction?.fill(0)
  energy.coast=0;energy.driveKW=0;energy.regenKW=0
  energy.share=0
  energy.motorAvailability=0;energy.frontBudget=0
  energy.motorBudget=energy.type==='EV'&&energy.soc>0?Math.min(energy.peak*energy.derate,energy.dischargeLimit*0.905):0
  energy.frontSplit=null
  if(energy.type==='EV')energy.frontShare=energy.nominalFrontShare
  energy.launch=0;energy.attack=0
}

export function powerLap(energy){
  if(energy?.type!=='ERS')return
  energy.lapUsed=0;energy.lapRecovered=0
}

function frontCoupling(road,speed){
  return road.disconnect?clamp((road.disconnect-speed*3.6)/8):1
}

function motorBaseSpeed(sim,front){
  const {energy,car}=sim,{road}=energy
  if(front){
    if(!road?.frontRpm)return energy.baseSpeed
    if(road.frontRatio)return road.frontRpm*Math.PI/30*car.wheels[0][2]/road.frontRatio
    return road.front*road.disconnect/(road.frontTorque*road.frontRpm*Math.PI/30*3.6)
  }
  if(!energy.crankTorque&&!road?.rearTorque&&!road?.rearRpm)return energy.baseSpeed
  const rated=energy.crankTorque?energy.peak*30/(energy.crankTorque*Math.PI):road.rearRpm??road.rear*30/(road.rearTorque*Math.PI)
  return rated*sim.setup.gears[sim.gear-1]*car.limit/(car.rpm*3.6)
}

function roadDemand(sim,dt,force,motorInput,shiftFactor){
  const {energy,car}=sim,{road}=energy
  const speed=Math.abs(sim.speed)
  const front=road.front*frontCoupling(road,speed)
  const reserve=clamp(energy.soc/0.07)
  const supply=Math.min(road.dischargeLimit??Infinity,energy.capacity*energy.soc/Math.max(dt,1e-6))
  const limit=road.gearLimits?.[sim.gear-1]??road.combined
  const combined=limit?Math.max(0,limit-force*speed/sim.setup.efficiency):Infinity
  const budget=Math.min((front+road.rear)*energy.derate*reserve,supply*0.93,combined)
  energy.motorBudget=budget*0.947
  energy.motorAvailability=budget/(front+road.rear)
  if(road.shared){
    // Match the torque request, including the fraction of a step after
    // the clutch closes. A fixed cut here undercounts the last shift step.
    if(sim.shift>0){energy.motorAvailability*=shiftFactor;energy.motorBudget*=shiftFactor}
    const boost=motorInput*budget*0.947/Math.max(energy.baseSpeed,speed)
    energy.frontSplit=0.5
    energy.share=boost/(force+boost||1)
    return force+boost
  }
  energy.frontBudget=energy.motorBudget*front/(front+road.rear)
  const assist=motorInput*energy.motorAvailability*0.947
  const frontAssist=road.frontShiftFill&&sim.shift>0&&shiftFactor>0?assist/shiftFactor:assist
  const frontForce=frontAssist*front/Math.max(speed,motorBaseSpeed(sim,true))
  const weakening=road.weakenRpm?1-0.24*clamp((sim.rev*car.rpm-road.weakenRpm)/(car.rpm-road.weakenRpm)):1
  let rearForce=assist*road.rear*weakening/Math.max(speed,motorBaseSpeed(sim,false))
  if(road.combinedTorque){
    const topSpeed=sim.setup.gears[sim.gear-1]*car.limit/3.6
    const inputLimit=road.combinedTorque*car.rpm*Math.PI/30/topSpeed
    rearForce=Math.min(rearForce,Math.max(0,inputLimit-force/sim.setup.efficiency)*0.947)
  }
  const output=force+frontForce+rearForce
  energy.frontSplit=frontForce/(output||1)
  energy.share=rearForce/(force+rearForce||1)
  return output
}

export function motorWheelPower(sim,wheel,axleShare=0.5){
  const {energy}=sim,{road}=energy
  if(energy.type==='EV')return wheel.motorBudget
  if(!road){
    if(wheel.front!==energy.frontMotor||!energy.share)return Infinity
    return energy.motorBudget*0.5/(wheel.front?1:energy.share)
  }
  const share=wheel.front&&!road.shared?1:energy.share
  if(!share)return Infinity
  const peak=wheel.front?road.front*frontCoupling(road,Math.abs(sim.speed)):road.rear
  const budget=peak*energy.motorAvailability*0.947*(road.shared?axleShare:0.5)
  return budget/share
}

export function hybridDemand(sim,dt,throttle,force,frontFraction,driveInput,reverse=false,intake=1,engineScale=1,shiftFactor=sim.shift>0?sim.setup.shiftTorque:1){
  const {energy,car,speed}=sim
  const thermal=1-0.83*clamp((energy.temperature-64)/19)
  energy.derate=thermal
  if(reverse){
    const {road}=energy
    const front=road.electricReverse==='front'
    const peak=road[road.electricReverse]*thermal*clamp(energy.soc/0.01)
    const supply=Math.min(road.dischargeLimit??Infinity,energy.capacity*energy.soc/Math.max(dt,1e-6))
    const budget=Math.min(peak,supply*0.93)
    energy.motorBudget=budget*0.947
    energy.frontBudget=front?energy.motorBudget:0
    energy.motorAvailability=budget/road[road.electricReverse]
    energy.frontSplit=Number(front);energy.share=Number(!front)
    const limit=energy.motorBudget/Math.max(motorBaseSpeed(sim,front),Math.abs(speed))
    return -Math.min(car.mass*4.2,limit)*clamp((12-Math.abs(speed))/2)*driveInput
  }
  const enginePeak=energy.road?.enginePeak??energy.enginePeak
  if(enginePeak&&speed>0)force=Math.min(force,enginePeak*sim.setup.efficiency/speed)
  const uncorrected=force
  force*=intake
  if(energy.road)return roadDemand(sim,dt,force*engineScale,driveInput*throttle**2,shiftFactor)
  const deployment=clamp((speed-14)/15)*clamp((throttle-0.36)/0.53)*(sim.shift?0:1)
  const available=Math.min(energy.capacity*energy.soc,Math.max(0,energy.lapUseLimit-energy.lapUsed))
  const torquePower=energy.crankTorque?energy.peak*Math.abs(speed)/motorBaseSpeed(sim,false):Infinity
  const budget=Math.min(energy.peak*deployment*thermal,torquePower,available*0.93/Math.max(dt,1e-6))
  energy.motorBudget=budget*0.947
  const limit=budget*0.947/Math.max(1,speed)
  if(energy.raceLimit&&speed>0)force=Math.min(force,energy.raceLimit*sim.setup.efficiency/speed)
  if(energy.prototype){
    const frontDemand=energy.enginePeak?frontFraction/(1-frontFraction):frontFraction
    const request=force*(energy.frontMotor?frontDemand:energy.peak/energy.raceLimit)
    const boost=Math.min(request,limit)*clamp(energy.soc/0.07)
    // The R18 adds electric assist to diesel output. The other prototypes
    // already include it in their race power limit. Only derate combustion.
    if(energy.enginePeak)force=force*engineScale+boost
    else if(engineScale!==1)force=boost+(force-boost)*engineScale
    energy.share=force>0?boost/force:0
    energy.frontSplit=energy.frontMotor?energy.share:0
    return force
  }
  const boost=Math.min(uncorrected*energy.peak/energy.enginePeak*0.947/sim.setup.efficiency,limit)
  force*=engineScale
  energy.share=boost/(force+boost||1)
  return force+boost
}

function boostPower(sim,dt,throttle){
  const {energy,speed,car}=sim
  if(car.id!==48&&car.id!==51)return energy.peak
  energy.cooldown=energy.cooldown>dt+1e-9?energy.cooldown-dt:0
  energy.attack=energy.attack>dt+1e-9?energy.attack-dt:0
  energy.launch=energy.launch>dt+1e-9?energy.launch-dt:0
  const ready=!energy.cooldown&&throttle>0.94&&energy.soc>0.14&&energy.temperature<55
  if(car.id===51){
    if(ready){energy.attack=10;energy.cooldown=20}
    energy.frontShare=energy.attack?175/478:166/448
    return energy.attack?energy.peak:448000
  }
  if(throttle<0.5)energy.launch=0
  if(ready){
    if(Math.abs(speed)<1){energy.launch=7;energy.cooldown=17}
    else if(speed>12){energy.attack=10;energy.cooldown=30}
  }
  if(energy.launch)return energy.launch>5?815000:760000
  return energy.attack?700000:580000
}

function electricLimit(sim,dt,throttle){
  const {energy,car}=sim
  const speed=Math.abs(sim.speed)
  const thermal=1-0.77*clamp((energy.temperature-51)/16)
  const reserve=clamp(0.23+0.77*energy.soc/0.14)*clamp(Math.sqrt(energy.soc/0.02))
  const profile=highSpeedLoss[car.id]
  const weakening=profile?1-profile[2]*clamp((speed-profile[0])/profile[1]):1
  energy.derate=Math.min(thermal,reserve)
  const power=boostPower(sim,dt,throttle)*energy.derate*weakening
  const supply=Math.min(energy.dischargeLimit,energy.soc*energy.capacity/Math.max(dt,1e-6))
  energy.motorBudget=Math.min(power,supply*0.905)
  return Math.min(power,supply*0.94)
}

export function electricDemand(sim,dt,throttle,reverse,driveLoss){
  const {energy,car}=sim
  const speed=Math.abs(sim.speed)
  const maximum=electricLimit(sim,dt,reverse?0:throttle)
  const baseSpeed=car.id===51&&!energy.attack?energy.baseSpeed*(448000/energy.peak)*(770/740):energy.baseSpeed
  const base=Math.max(speed,baseSpeed)
  let force=maximum*0.956/base
  if(car.id===48){
    const front=energy.nominalFrontShare
    const rear=sim.gear===2&&!reverse?base/Math.max(speed,energy.baseSpeed*1.39):1
    const shift=sim.shift>0&&!reverse?sim.setup.shiftTorque:1
    const delivered=front+(1-front)*rear*shift
    energy.frontShare=front/delivered
    energy.motorBudget*=delivered
    force*=delivered
  }
  energy.coast=reverse?0:car.mass*energy.lift*clamp(speed/6)*(1-throttle)**2
  const traction=reverse?-Math.min(force,car.mass*4.2)*clamp((12-speed)/2):force*clamp((1-speed*3.6/car.limit)*91)
  return traction*throttle*(1-driveLoss)
}

function electricAxle(sim,first,request,fraction){
  const {energy,wheels}=sim
  const left=wheels[first],right=wheels[first+1]
  const vectoring=energy.motors===4||first===2&&energy.motors===3
  const balance=(left.capacity-right.capacity)/(left.capacity+right.capacity||1)
  const yaw=first===2?0.085*Math.tanh(sim.steer*9):0
  const split=clamp(0.5+(vectoring?0.45*balance+yaw:0.11*balance),0.24,0.76)
  const maxForce=energy.peak*fraction*0.956/Math.max(energy.baseSpeed,Math.abs(sim.speed))
  const firstForce=vectoring?clamp(request*split,Math.max(0,request-maxForce/2),maxForce/2):request*split
  energy.traction[first]=firstForce;energy.traction[first+1]=request-firstForce
  const axleBudget=energy.motorBudget*fraction
  const firstShare=vectoring?0.5:request?firstForce/request:0.5
  left.motorBudget=axleBudget*firstShare
  right.motorBudget=axleBudget*(1-firstShare)
}

export function distributePower(sim,force){
  const {energy,wheels}=sim
  const {frontShare}=energy
  const available=energy.peak*0.956/Math.max(energy.baseSpeed,Math.abs(sim.speed))
  const request=Math.abs(force)
  const load=wheels[0].capacity+wheels[1].capacity
  const share=load/(load+wheels[2].capacity+wheels[3].capacity||1)
  const fixed=sim.car.id===48||sim.car.id===51
  const front=fixed?request*frontShare:clamp(request*(0.79*share+0.21*frontShare),Math.max(0,request-available*(1-frontShare)),available*frontShare)
  electricAxle(sim,0,front,frontShare)
  electricAxle(sim,2,request-front,1-frontShare)
  if(force<0)for(let index=0;index<4;index++)energy.traction[index]*=-1
}

function axleRecovery(left,right,independent){
  if(independent)return left.recoverable+right.recoverable
  const leftRate=left.signedSpeed/left.rollingRadius
  const rightRate=right.signedSpeed/right.rollingRadius
  if(leftRate*rightRate<=0){
    left.recoverable=0;right.recoverable=0
    return 0
  }
  const torque=Math.min(left.recoverable/Math.abs(leftRate),right.recoverable/Math.abs(rightRate))
  left.recoverable=torque*Math.abs(leftRate)
  right.recoverable=torque*Math.abs(rightRate)
  return left.recoverable+right.recoverable
}

export function accountPower(sim,dt,rearEngagement=1,driveSpeed=sim.speed){
  const {energy,wheels}=sim
  const speed=Math.abs(driveSpeed)
  const hybrid=energy.type==='ERS'
  const road=energy.road
  const frontPower=road?road.front*frontCoupling(road,speed):0
  const share=hybrid?(energy.frontMotor?Number(energy.share>0):energy.share):1
  const thermal=hybrid?energy.derate:clamp((62-energy.temperature)/12)
  const derate=clamp((1-energy.soc)/0.05)*thermal*clamp((speed-1.1)/4.2)
  let drive=0
  for(const wheel of wheels){
    if(hybrid&&!road&&wheel.front!==energy.frontMotor){wheel.recoverable=0;wheel.recoveryForce=0;continue}
    const assistance=wheel.shaftPower*(road&&!road.shared&&wheel.front?1:share)
    drive+=assistance
    if(assistance>0||sim.dryingForce){wheel.recoverable=0;continue}
    const recoveryShare=sim.car.id===48?energy.nominalFrontShare:energy.frontShare
    const axleShare=hybrid?1:wheel.front?recoveryShare:1-recoveryShare
    const peak=road?(wheel.front?frontPower:road.rear*rearEngagement)*0.5:(hybrid?energy.recovery:energy.peak)*axleShare*0.5
    const torqueLimit=peak/motorBaseSpeed(sim,wheel.front)
    const wheelLimit=Math.min(peak,torqueLimit*Math.abs(wheel.signedSpeed))
    wheel.recoverable=Math.min(wheel.recoverable,wheelLimit)
  }
  const frontIndependent=road?road.motors===3:energy.motors===4
  const rearIndependent=!hybrid&&energy.motors>=3
  if(road?.shared&&drive>0)for(const wheel of wheels)wheel.recoverable=0
  const braking=axleRecovery(wheels[0],wheels[1],frontIndependent)+axleRecovery(wheels[2],wheels[3],rearIndependent)
  const room=energy.capacity*(1-energy.soc)
  const recoverSpace=hybrid?Math.min(room,Math.max(0,energy.lapRegenLimit-energy.lapRecovered)):room
  const efficiency=hybrid?0.88:0.81
  let mechanical=sim.car.id===32?Math.min(braking,energy.recovery*derate):braking
  if((sim.car.id===51||road?.regenDecel)&&braking>0){
    let availableForce=0
    for(const wheel of wheels)if(wheel.signedSpeed)availableForce+=wheel.recoverable/Math.abs(wheel.signedSpeed)
    const limit=(road?.regenDecel??(wheels.some(wheel=>wheel.abs)?0.2:0.6))*sim.car.mass*9.81
    if(availableForce>limit)mechanical*=limit/availableForce
  }
  const recovered=Math.min(mechanical*efficiency,energy.recovery*derate,recoverSpace/dt)
  const draw=drive/(hybrid?0.947*0.93:0.905)
  const supply=Math.min(road?.dischargeLimit??Infinity,energy.capacity*energy.soc/dt)
  const traction=hybrid?Math.min(draw,energy.peak/0.93,Math.max(0,energy.lapUseLimit-energy.lapUsed)/dt,supply):Math.min(draw,supply,energy.dischargeLimit)
  const portion=braking?recovered/(efficiency*braking):0
  energy.motorTorque.fill(0)
  for(let index=0;index<4;index++){
    const wheel=wheels[index]
    if(hybrid&&!road&&wheel.front!==energy.frontMotor)continue
    const motor=road?(wheel.front&&road.motors===3?index:wheel.front?0:road.motors-1):hybrid?0:energy.motors===4?index:index<2?0:energy.motors===3?index-1:1
    wheel.recoveryForce=wheel.recoverable*portion/(wheel.signedSpeed||1)
    const motorShare=road&&!road.shared&&wheel.front?1:share
    energy.motorTorque[motor]+=(wheel.shaftForce*motorShare-wheel.recoveryForce)*wheel.rollingRadius
    wheel.brakeHeat=Math.max(0,wheel.brakeHeat-wheel.recoverable*portion)
  }
  energy.driveKW=traction*0.001;energy.regenKW=recovered*0.001
  energy.soc=clamp(energy.soc+dt*(recovered-traction)/energy.capacity)
  const losses=traction*(0.012+0.047*traction/energy.peak)+recovered*0.041
  const baseCooling=285+speed*3.9*(sim.setup.densityRatio??1)
  const thermalCapacity=hybrid?33700:energy.grossCapacity*0.00152
  energy.temperature=advanceEnergyTemperature(energy.temperature,losses,baseCooling,620,
    thermalCapacity,dt,hybrid?0.17:1)
  if(hybrid){
    energy.lapUsed+=traction*dt
    energy.lapRecovered+=recovered*dt
  }
}
