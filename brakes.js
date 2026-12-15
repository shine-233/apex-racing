import {clamp} from './catalog.js'

export const rallyDiscs={40:[370,330],41:[368,310],42:[310,290],43:[355,313]}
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
export const historicDiscs={
  3:{disc:[275,265],thick:[25,24]},5:{disc:[265,255],thick:[24,23]},
  11:{disc:[355,345],thick:[36,32]}
}
const carbonReference={disc:[355,345],thick:[36,32]}

const rotor={
  carbon:{material:'carbon',capacity:3260,fade:856,range:246,loss:0.294,cooling:2.43},
  ceramic:{material:'ceramic',capacity:5380,fade:728,range:255,loss:0.315,cooling:1.93},
  ironRace:{material:'ironRace',capacity:6370,fade:664,range:245,loss:0.364,cooling:2.08},
  vintage:{material:'vintage',capacity:4640,fade:463,range:254,loss:0.471,cooling:1.19},
  iron:{material:'iron',capacity:5450,fade:505,range:246,loss:0.438,cooling:1.42},
  compact:{material:'compact',capacity:3930,fade:415,range:228,loss:0.492,cooling:1.16}
}

export function brakeSystem(car){
  const classic=classicDiscs[car.id],hyper=hyperDiscs[car.id],historic=historicDiscs[car.id]
  const hardware=classic??hyper??historic??gtDiscs[car.id]
  if(hardware){
    const vintage=classic||car.id===5
    const {disc,thick}=hardware,base=vintage?classicReference:historic?carbonReference:hyper?hyperReference:gtReference
    const material=vintage?rotor.vintage:historic?rotor.carbon:hyper?rotor.ceramic:rotor.ironRace
    const frontScale=(disc[0]/base.disc[0])**2,rearScale=(disc[1]/base.disc[1])**2
    const frontVolume=frontScale*thick[0]/base.thick[0],rearVolume=rearScale*thick[1]/base.thick[1]
    return {...material,discs:disc,thickness:thick,frontScale,rearScale,frontVolume,rearVolume}
  }
  const discs=rallyDiscs[car.id]
  if(discs)return {...rotor.ironRace,discs,frontScale:(discs[0]/370)**2,rearScale:(discs[1]/330)**2}
  if(car.type==='C')return rotor.vintage
  if('FP'.includes(car.type))return rotor.carbon
  if('GR'.includes(car.type)||car.id===60||car.id===61)return rotor.ironRace
  if(car.type==='H'||[33,34,36,44,45,46,47,48,52,53,54].includes(car.id))return rotor.ceramic
  if(car.type==='B'||[39,59].includes(car.id))return rotor.compact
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
  const area=brakes.discs?(wheel.front?brakes.frontScale:brakes.rearScale):1
  const volume=(wheel.front?brakes.frontVolume:brakes.rearVolume)??area
  const rotorSize=volume*(wheel.front?1.09:0.88)
  const heat=wheel.brakeHeat*0.75
  const deposit=wheel.brakeHeat/(brakes.material==='ceramic'?8.8e6:brakes.material==='carbon'?5.7e6:4.2e6)
  const rinse=sim.settings.wet?clamp(wheel.load/wheel.staticLoad)*clamp(wheel.water/1.2)*wheel.rollingSpeed/580:0
  const rate=deposit+rinse
  const dust=wheel.brakeDust??0
  wheel.brakeDust=rate>0?clamp(dust+(deposit/rate-dust)*-Math.expm1(-rate*dt)):dust
  const film=wheel.rotorFilm??0
  if(film||spray){
    const speed=wheel.rollingSpeed
    const pickup=spray*clamp(speed/28)*clamp((145-wheel.brakeTemp)/90)*0.58
    const wipe=clamp(wheel.brakeHeat/(wheel.staticLoad*12))*14
    const drying=0.08+speed*0.019+clamp((wheel.brakeTemp-60)/100)*3.1+wipe
    const exchange=pickup+drying
    wheel.rotorFilm=clamp(film+(pickup/exchange-film)*-Math.expm1(-exchange*dt))
  }
  const flow=1-0.3*wheel.suspensionDamage
  const cooling=(wheel.brakeTemp-roadTemperature)*(16+brakes.cooling*wheel.rollingSpeed*flow*(1+0.18*spray))
  const radiation=0.0000000068*((wheel.brakeTemp+273.15)**4-(roadTemperature+273.15)**4)
  const conduction=(wheel.brakeTemp-wheel.temperature)*1.04
  wheel.brakeTemp=clamp(wheel.brakeTemp+dt*(heat-area*(cooling+radiation)-conduction)/(brakes.capacity*rotorSize),roadTemperature,1190)
  return conduction
}
