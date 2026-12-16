import {clamp} from './catalog.js'

export const rallyDiscs={40:[370,330],41:[368,310],42:[310,290],43:[355,313]}
const rallyReference={disc:[370,330],thick:[35,29]}
const modernFormula={disc:[328,280],thick:[32,32]}
const enduranceCarbon={disc:[380,380],thick:[38,38]}
export const racingCarbon={
  1:modernFormula,2:modernFormula,4:{disc:[278,266],thick:[32,28]},
  6:enduranceCarbon,7:enduranceCarbon,8:enduranceCarbon,9:enduranceCarbon,10:{disc:[380,355],thick:[36,32]}
}
export const classicDiscs={
  12:{disc:[300,300],thick:[25,24]},13:{disc:[298,291],thick:[26,24]},
  14:{disc:[295,280],thick:[24,22]}
}
export const gtDiscs={
  15:{disc:[390,370],thick:[35.7,32.1]},16:{disc:[390,360],thick:[36,32]},
  17:{disc:[390,370],thick:[36,32]},18:{disc:[390,332],thick:[36,32]},
  19:{disc:[380,355],thick:[36,32]},20:{disc:[390,355],thick:[36,32]},
  21:{disc:[390,360],thick:[36,32]},22:{disc:[390,370],thick:[36,32]}
}
const classicReference={disc:[300,300],thick:[25,24]}
const gtReference={disc:[390,370],thick:[36,32]}
export const hyperDiscs={
  23:{disc:[420,385],thick:[35,29]},
  24:{disc:[398,380],thick:[38,34]},
  25:{disc:[391,391],thick:[35,29]},26:{disc:[410,395],thick:[38,32]},
  27:{disc:[420,400],thick:[44,33]},28:{disc:[398,380],thick:[36,34]},
  29:{disc:[410,390],thick:[36,32]},30:{disc:[380,380],thick:[34,34]},
  35:{disc:[410,390],thick:[38,32]}
}
const hyperReference={disc:[400,390],thick:[36,32]}
const gt3Iron={disc:[408,380],thick:[34,30]}
export const compactBrakes={
  39:{disc:[279,279],thick:[35,12],solidRear:true},
  55:{disc:[351,305],thick:[35,12],solidRear:true},
  56:{disc:[340,310],thick:[35,12],solidRear:true},
  57:{disc:[335,279],thick:[35,12],solidRear:true},
  58:{disc:[262,201],thick:[21,55],drumRear:true},
  59:{disc:[274,259],thick:[35,12],solidRear:true}
}
export const roadDiscs={
  0:{disc:[410,390],thick:[35,29],iron:true},
  31:{disc:[332,305],thick:[35,29],iron:true},32:{disc:[390,390],thick:[35,29]},
  33:{disc:[410,390],thick:[35,29]},34:{disc:[398,360],thick:[35,29]},36:{disc:[410,390],thick:[35,29]},
  37:{disc:[348,345],thick:[36,24],iron:true},38:{disc:[298,303],thick:[35,29],iron:true},
  44:{disc:[399,381],thick:[35,29]},45:{disc:[440,370],thick:[40,30]},46:{disc:[399,371],thick:[35,29]},
  47:{disc:[430,410],thick:[35,29]},48:{disc:[420,410],thick:[40,32]},49:{disc:[380,365],thick:[32,28],iron:true},
  50:{disc:[408,408],thick:[40,36]},51:{disc:[400,360],thick:[34,20],iron:true},
  52:{disc:[440,370],thick:[40,30]},53:{disc:[441,410],thick:[40,32]},
  54:{disc:[440,390],thick:[35,29]},60:gt3Iron,61:gt3Iron
}
export const historicDiscs={
  3:{disc:[275,265],thick:[25,24]},5:{disc:[265,255],thick:[24,23]},
  11:{disc:[355,345],thick:[36,32]}
}
const carbonReference={disc:[355,345],thick:[36,32]}
const stefanBoltzmann=5.670374419e-8
const discArea=diameter=>Math.PI*0.5*(diameter/1000)**2*(1-0.47**2)
const defaultArea=discArea(350)
const fullFilmLatentHeat=0.008*2.257e6
const ironCurve=[[700,34.60],[800,37.85],[900,43.00],[1000,54.35],[1042,83.68],
  [1100,46.40],[1200,40.77],[1300,38.68],[1400,38.50],[1500,39.26]]
  .map(([kelvin,capacity])=>({temperature:kelvin-273.15,ratio:capacity/34.60,slope:0,energy:0}))
for(let index=1;index<ironCurve.length;index++){
  const current=ironCurve[index],previous=ironCurve[index-1]
  const span=current.temperature-previous.temperature
  previous.slope=(current.ratio-previous.ratio)/span
  current.energy=previous.energy+span*(current.ratio+previous.ratio)*0.5
}

function ironTemperature(initial,increment){
  if(increment===0)return initial
  const start=ironCurve[0].temperature
  if(initial<=start&&initial+increment<=start)return initial+increment
  let index=0
  while(index+1<ironCurve.length&&ironCurve[index+1].temperature<=initial)index++
  const entry=ironCurve[index],rise=initial-entry.temperature
  const energy=entry.energy+rise*(entry.ratio+0.5*entry.slope*Math.max(0,rise))+increment
  if(energy<=0)return start+energy
  while(index>0&&ironCurve[index].energy>energy)index--
  while(index+1<ironCurve.length&&ironCurve[index+1].energy<=energy)index++
  const exit=ironCurve[index],remaining=energy-exit.energy
  return exit.temperature+2*remaining/(exit.ratio+Math.sqrt(exit.ratio**2+2*exit.slope*remaining))
}

const rotor={
  carbon:{material:'carbon',capacity:3260,fade:856,range:246,loss:0.294,cooling:2.43,emissivity:0.82},
  ceramic:{material:'ceramic',capacity:5380,fade:728,range:255,loss:0.315,cooling:1.93,emissivity:0.78},
  ironRace:{material:'ironRace',capacity:6370,fade:664,range:245,loss:0.364,cooling:2.08,emissivity:0.76},
  vintage:{material:'vintage',capacity:4640,fade:463,range:254,loss:0.471,cooling:1.19,emissivity:0.72},
  iron:{material:'iron',capacity:5450,fade:505,range:246,loss:0.438,cooling:1.42,emissivity:0.74},
  compact:{material:'compact',capacity:3930,fade:415,range:228,loss:0.492,cooling:1.16,emissivity:0.70}
}

function sizedBrakes({disc,thick,solidRear,drumRear},base,material){
  const frontScale=(disc[0]/base.disc[0])**2,rearScale=(disc[1]/base.disc[1])**2
  const frontVolume=frontScale*thick[0]/base.thick[0],rearVolume=rearScale*thick[1]/base.thick[1]
  return {...material,discs:disc,thickness:thick,frontScale,rearScale,frontVolume,rearVolume,
    frontPump:disc[0]/2000*0.55,rearPump:disc[1]/2000*(drumRear?0.15:solidRear?0.24:0.55),
    frontArea:discArea(disc[0]),rearArea:discArea(disc[1])}
}

const gt3Brakes=sizedBrakes(gt3Iron,gtReference,rotor.ironRace)
const compactReference={disc:[275,260],thick:[35,12]}

function compactSystem(spec){
  const system=sizedBrakes(spec,compactReference,rotor.compact)
  if(!spec.drumRear)return system
  const bore=spec.disc[1],depth=spec.thick[1],shell=bore+16
  const reference=compactReference.disc[1]
  const drumVolume=(shell**2-bore**2)*depth+(bore**2-90**2)*7
  const discVolume=(reference**2-130**2)*compactReference.thick[1]
  system.drumRear=true
  system.liningArea=Math.PI*bore*depth*1e-6
  system.rearArea=Math.PI*(shell*depth+(shell**2-56.1**2)/4)*1e-6
  system.rearScale=(shell**2+4*shell*depth)/(2*reference**2)
  system.rearVolume=drumVolume/discVolume
  return system
}

export function brakeSystem(car){
  const classic=classicDiscs[car.id],hyper=hyperDiscs[car.id],historic=historicDiscs[car.id]
  const road=roadDiscs[car.id]
  if(road===gt3Iron)return gt3Brakes
  if(road?.iron)return sizedBrakes(road,gtReference,rotor.iron)
  if(compactBrakes[car.id])return compactSystem(compactBrakes[car.id])
  if(hyper||road)return sizedBrakes(hyper??road,hyperReference,rotor.ceramic)
  if(classic||car.id===5)return sizedBrakes(classic??historic,classicReference,rotor.vintage)
  if(historic)return sizedBrakes(historic,carbonReference,rotor.carbon)
  if(racingCarbon[car.id])return sizedBrakes(racingCarbon[car.id],carbonReference,rotor.carbon)
  if(gtDiscs[car.id])return sizedBrakes(gtDiscs[car.id],gtReference,rotor.ironRace)
  const discs=rallyDiscs[car.id]
  if(discs)return sizedBrakes({disc:discs,thick:rallyReference.thick},rallyReference,rotor.ironRace)
  if(car.type==='C')return rotor.vintage
  if('FP'.includes(car.type))return rotor.carbon
  if('GR'.includes(car.type))return rotor.ironRace
  if(car.type==='H')return rotor.ceramic
  if(car.type==='B')return rotor.compact
  return rotor.iron
}

export function brakeCapacity(system,wheel){
  const factor=clamp((wheel.brakeTemp-system.fade)/system.range)
  const thermal=1-system.loss*factor*factor*(3-2*factor)
  return thermal*(1-0.16*(wheel.rotorFilm??0))
}

export function brakingEfficiency(system,wheels){
  let support=0,braking=0
  for(const wheel of wheels){
    wheel.brakeEfficiency=brakeCapacity(system,wheel)
    braking+=wheel.brakeEfficiency*wheel.capacity
    support+=wheel.capacity
  }
  return support>0?braking/support:0
}

export function brakeCooling(sim,dt,wheel,spray=0){
  const {brakes,roadTemperature}=sim.setup
  const areaScale=(wheel.front?brakes.frontScale:brakes.rearScale)??1
  const radiatingArea=(wheel.front?brakes.frontArea:brakes.rearArea)??defaultArea
  const volume=(wheel.front?brakes.frontVolume:brakes.rearVolume)??areaScale
  const rotorSize=volume*(wheel.front?1.09:0.88)
  const drum=brakes.drumRear&&!wheel.front
  const frictionPower=Math.max(0,wheel.brakeHeat)
  const heat=frictionPower*0.75
  const speed=wheel.rollingSpeed
  const rimSpeed=Math.abs(wheel.rimSpeed??speed)
  const spinRate=rimSpeed/(wheel.rollingRadius??wheel.radius??0.33)
  const deposit=drum?0:frictionPower/(brakes.material==='ceramic'?8.8e6:brakes.material==='carbon'?5.7e6:4.2e6)
  const rinse=sim.settings.wet?clamp(wheel.load/wheel.staticLoad)*clamp(wheel.water/1.2)*speed/580:0
  const rate=deposit+rinse
  const dust=wheel.brakeDust??0
  wheel.brakeDust=rate>0?clamp(dust+(deposit/rate-dust)*-Math.expm1(-rate*dt)):dust
  const film=wheel.rotorFilm??0
  let evaporation=0
  if(film||spray){
    const pickup=spray*clamp(speed/28)*clamp((145-wheel.brakeTemp)/90)*(drum?0.058:0.58)
    const wetArea=drum?brakes.liningArea:radiatingArea
    const sweep=drum?1.05:brakes.material==='carbon'?1.4:brakes.material==='ceramic'?1.5:1.6
    const wipe=Math.min(clamp(frictionPower/(wheel.staticLoad*12)*Math.min(1.3,Math.max(1,defaultArea/wetArea)))*14,spinRate*sweep/(2*Math.PI))
    const vaporRate=clamp((wheel.brakeTemp-60)/100)*3.1
    const shedding=drum?speed*0.005:speed*0.008+rimSpeed*0.011
    const exchange=pickup+0.08+shedding+vaporRate+wipe
    const equilibrium=pickup/exchange,response=-Math.expm1(-exchange*dt)
    wheel.rotorFilm=clamp(film+(equilibrium-film)*response)
    const filmSeconds=equilibrium*dt+(film-equilibrium)*response/exchange
    evaporation=vaporRate*filmSeconds*wetArea*fullFilmLatentHeat
  }
  const flow=(1-0.3*wheel.suspensionDamage)*(sim.setup.densityRatio??1)*(drum?0.62:1)
  const rotorPumping=(wheel.front?brakes.frontPump:brakes.rearPump)??0.09625
  const airflow=Math.hypot(speed,spinRate*rotorPumping)
  const forcedFlow=airflow>0?45*(airflow/45)**0.8:0
  const cooling=areaScale*(wheel.brakeTemp-roadTemperature)*(16+brakes.cooling*forcedFlow*flow*(1+0.18*spray))
  const radiation=stefanBoltzmann*brakes.emissivity*radiatingArea*((wheel.brakeTemp+273.15)**4-(roadTemperature+273.15)**4)
  const conduction=(wheel.brakeTemp-wheel.temperature)*1.04
  const increment=(dt*(heat-cooling-radiation-conduction)-evaporation)/(brakes.capacity*rotorSize)
  const next=brakes.material==='carbon'||brakes.material==='ceramic'?wheel.brakeTemp+increment:ironTemperature(wheel.brakeTemp,increment)
  wheel.brakeTemp=clamp(next,roadTemperature,1190)
  return conduction
}
