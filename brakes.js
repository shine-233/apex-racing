import {clamp} from './catalog.js'
import {advanceDryingCycle,dryingCycleOverlap} from './brake-drying-step.js'
import {wheelTravelSpeed,windy} from './race-cooling-air.js'

export const rallyDiscs={40:[370,330],41:[368,310],42:[310,290],43:[355,313]}
const rallyReference={disc:[370,330],thick:[35,29]}
const formulaWarmup={minimum:350,maximum:1000,initial:400,coldLoss:0.18,duct:0.18}
const prototypeWarmup={minimum:250,maximum:850,initial:300,coldLoss:0.12,duct:0.14}
const formulaDuctScale={CA:1.25,AE:1.25,MX:1.25,SG:1.25,GB:0.75,JP:0.75,BR:0.75}
const modernFormula={disc:[328,280],thick:[32,32],warmup:formulaWarmup,
  vents:[{columns:210,rows:5,diameter:3},{columns:180,rows:5,diameter:3}]}
const legacyFormula={disc:[278,266],thick:[32,28],warmup:formulaWarmup,
  vents:[{columns:210,rows:7,diameter:2.5},{columns:180,rows:5,diameter:2.5}]}
const enduranceVent={columns:144,rows:3,diameter:5.6}
const enduranceCarbon={disc:[380,380],thick:[38,38],warmup:prototypeWarmup,vents:[enduranceVent,enduranceVent]}
export const racingCarbon={
  1:modernFormula,2:modernFormula,4:legacyFormula,
  6:enduranceCarbon,7:enduranceCarbon,8:enduranceCarbon,9:enduranceCarbon,10:{disc:[380,355],thick:[32,32]}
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
  39:{disc:[280,280],thick:[22,9.5],solidRear:true,pistons:[1,1]},
  55:{disc:[350,305],thick:[32,11],solidRear:true},
  56:{disc:[340,310],thick:[30,23]},
  57:{disc:[335,280],thick:[30,10],solidRear:true},
  58:{disc:[262,201],thick:[21,55],drumRear:true},
  59:{disc:[275,259],thick:[22,9],solidRear:true}
}
export const roadDiscs={
  0:{disc:[410,390],thick:[35,29],iron:true},
  31:{disc:[332,305],thick:[35,29],iron:true},32:{disc:[390,390],thick:[35,29]},
  33:{disc:[410,390],thick:[35,29]},34:{disc:[398,360],thick:[36,32]},36:{disc:[410,390],thick:[35,29]},
  37:{disc:[348,345],thick:[36,24],pistons:[4,1],iron:true},38:{disc:[298,303],thick:[28,23],iron:true},
  44:{disc:[400,380],thick:[38,28]},45:{disc:[440,370],thick:[40,30]},
  46:{disc:[400,370],thick:[35,29],mass:[7.5,5.8],pistons:[6,4]},
  47:{disc:[430,410],thick:[35,29]},48:{disc:[420,410],thick:[40,32]},49:{disc:[380,365],thick:[32,28],pistons:[4,1],pad:[10.5,8.5],iron:true},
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
export const hatRatio=0.47,faceRatio=0.285
export function discVanes(radius,count=radius>=0.16?44:36){
  const pitch=2*Math.PI/count,outer=radius-0.00075,inner=radius*0.54
  const width=Math.min(0.0044,inner*pitch*0.33)
  return {pitch,inner,outer,width,count}
}
const discArea=diameter=>Math.PI*0.5*(diameter/1000)**2*(1-hatRatio**2)
const defaultArea=discArea(350)
const filmMassPerArea=0.008,waterSpecificHeat=4180
const waterLatentKJ=[2381.948,2369.834,2357.65,2345.384,2333.035,2320.57,2308.008,2295.315,2282.491,2269.521,2256.404,2243.116]
function filmLatentHeat(temperature){
  const position=clamp((temperature-50)/5,0,waterLatentKJ.length-1)
  const index=Math.min(waterLatentKJ.length-2,Math.floor(position))
  const difference=waterLatentKJ[index+1]-waterLatentKJ[index]
  return filmMassPerArea*1000*(waterLatentKJ[index]+difference*(position-index))
}

function boilingPoint(pressure){
  const beta=(pressure/1000)**0.25
  const leading=beta**2-17.073846940092*beta+14.91510861353
  const linear=1167.0521452767*beta**2+12020.82470247*beta-4823.2657361591
  const constant=-724213.16703206*beta**2-3232555.0322333*beta+405113.40542057
  const root=2*constant/(-linear-Math.sqrt(linear**2-4*leading*constant))
  const pole=650.17534844798
  return (pole+root-Math.sqrt((pole-root)**2+4*0.23855557567849))/2
}
const seaBoiling=boilingPoint(101.325)
const boilingOffsets=new Map([[101.325,0]])

function boilingShift(pressure){
  if(!(pressure>=0.611213&&pressure<=22064))return 0
  let shift=boilingOffsets.get(pressure)
  if(shift===undefined){
    shift=seaBoiling-boilingPoint(pressure)
    boilingOffsets.set(pressure,shift)
  }
  return shift
}

function capacityCurve(reference,points){
  const curve=points.map(([kelvin,capacity])=>({temperature:kelvin-273.15,ratio:capacity/reference,slope:0,energy:0}))
  for(let index=1;index<curve.length;index++){
    const current=curve[index],previous=curve[index-1]
    const span=current.temperature-previous.temperature
    previous.slope=(current.ratio-previous.ratio)/span
    current.energy=previous.energy+span*(current.ratio+previous.ratio)*0.5
  }
  return curve
}

const ironCurve=capacityCurve(34.60,[[700,34.60],[800,37.85],[900,43.00],[1000,54.35],[1042,83.68],
  [1100,46.40],[1200,40.77],[1300,38.68],[1400,38.50],[1500,39.26]])
const carbonCurve=capacityCurve(14.623,[[250,6.816],[298.15,8.517],[300,8.581],[350,10.241],[400,11.817],
  [450,13.289],[500,14.623],[600,16.844],[700,18.537],[800,19.827],[900,20.824],[1000,21.610],
  [1100,22.244],[1200,22.766],[1300,23.204],[1400,23.578],[1500,23.904]])

const ceramicMolarCapacity=38.59
const ceramicSpecificHeat=ceramicMolarCapacity/0.0400962
const ceramicCurve=capacityCurve(ceramicMolarCapacity,[[298,26.74],[300,26.93],[400,34.11],[500,38.59],[600,41.72],
  [700,44.02],[800,45.77],[900,47.16],[1000,48.32],[1100,49.29],[1200,50.12],[1300,50.83],[1400,51.45],[1500,52.01]])

const discLimit=1190
function temperatureIndex(curve,temperature){
  let index=0
  while(index+1<curve.length&&curve[index+1].temperature<=temperature)index++
  return index
}
function discEnthalpy(curve,temperature,index=temperatureIndex(curve,temperature)){
  const entry=curve[index],rise=temperature-entry.temperature
  return entry.energy+rise*(entry.ratio+0.5*entry.slope*Math.max(0,rise))
}
const limitEnthalpy=new Map([ironCurve,carbonCurve,ceramicCurve].map(curve=>[curve,discEnthalpy(curve,discLimit)]))

function discTemperature(curve,wheel,input,capacity){
  const initial=wheel.brakeTemp
  if(wheel.brakeExcess)wheel.brakeExcess=0
  if(input===0)return initial
  const increment=input/capacity
  const start=curve[0].temperature,baseline=curve[0].ratio
  if(initial<=start&&initial+increment/baseline<=start)return initial+increment/baseline
  let index=temperatureIndex(curve,initial)
  const energy=discEnthalpy(curve,initial,index)+increment
  if(energy<=0)return start+energy/baseline
  const limit=limitEnthalpy.get(curve)
  if(energy>=limit){
    wheel.brakeExcess=(energy-limit)*capacity
    return discLimit
  }
  while(index>0&&curve[index].energy>energy)index--
  while(index+1<curve.length&&curve[index+1].energy<=energy)index++
  const exit=curve[index],remaining=energy-exit.energy
  return exit.temperature+2*remaining/(exit.ratio+Math.sqrt(exit.ratio**2+2*exit.slope*remaining))
}

const rotor={
  carbon:{material:'carbon',capacity:3260,fade:856,range:246,loss:0.294,cooling:2.43,emissivity:0.82},
  ceramic:{material:'ceramic',capacity:5380,fade:728,range:255,loss:0.315,cooling:1.93,emissivity:0.78},
  ironRace:{material:'ironRace',capacity:6370,fade:664,range:245,loss:0.364,cooling:2.08,emissivity:0.76,fadeLag:0.15},
  vintage:{material:'vintage',capacity:4640,fade:463,range:254,loss:0.471,cooling:1.19,emissivity:0.72,fadeLag:0.15},
  iron:{material:'iron',capacity:5450,fade:505,range:246,loss:0.438,cooling:1.42,emissivity:0.74,fadeLag:0.15},
  compact:{material:'compact',capacity:3930,fade:415,range:228,loss:0.492,cooling:1.16,emissivity:0.70,fadeLag:0.15}
}

function openFraction(spec,axle){
  const {columns,rows,diameter}=spec.vents[axle]
  return columns*rows*diameter**2/(4*spec.disc[axle]*spec.thick[axle])
}

const referenceFraction=openFraction(modernFormula,0)

function rotorPump(spec,axle){
  const radius=spec.disc[axle]/2000
  if(axle&&spec.drumRear)return radius*0.15
  if(axle&&spec.solidRear)return radius*0.24
  const ventilation=spec.vents?openFraction(spec,axle)/referenceFraction:1
  return radius*0.55*ventilation
}

function sizedBrakes(spec,base,material){
  const {disc,thick,mass,warmup}=spec
  const frontScale=(disc[0]/base.disc[0])**2,rearScale=(disc[1]/base.disc[1])**2
  const frontVolume=frontScale*thick[0]/base.thick[0],rearVolume=rearScale*thick[1]/base.thick[1]
  const measuredCapacity=mass&&material===rotor.ceramic?mass.map(kg=>kg*ceramicSpecificHeat):null
  const fade=warmup?.maximum??material.fade
  const range=Math.min(material.range,discLimit-fade)
  return {...material,fade,range,discs:disc,thickness:thick,frontScale,rearScale,frontVolume,rearVolume,measuredCapacity,warmup,
    frontPump:rotorPump(spec,0),rearPump:rotorPump(spec,1),
    frontArea:discArea(disc[0]),rearArea:discArea(disc[1])}
}

const gt3Brakes=sizedBrakes(gt3Iron,gtReference,rotor.ironRace)
const supraBrakes={...sizedBrakes(roadDiscs[37],gtReference,rotor.iron),fadeRecovery:0.65,pressureReserve:0.18,
  drying:{wipers:true,speed:10,period:14,duration:0.6,deceleration:0.065}}
const plaidBrakes={...sizedBrakes(roadDiscs[49],gtReference,rotor.iron),fadeRecovery:0.55,wetRecovery:0.2,pressureReserve:0.15,
  drying:{cold:5,speed:8,period:12,duration:0.5,deceleration:0.05}}
const compactReference={disc:[275,260],thick:[35,12]}

function compactSystem(spec){
  const system=sizedBrakes(spec,compactReference,rotor.compact)
  if(!spec.solidRear&&!spec.drumRear){
    const {count,width,outer,inner}=discVanes(spec.disc[1]/2000)
    const vaneArea=count*width*(outer-inner)
    const ringArea=system.rearArea/2
    system.rearVolume*=2*faceRatio+(1-2*faceRatio)*vaneArea/ringArea
  }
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

export function brakeSystem(car,trackId){
  const classic=classicDiscs[car.id],hyper=hyperDiscs[car.id],historic=historicDiscs[car.id]
  const road=roadDiscs[car.id]
  if(road===gt3Iron)return gt3Brakes
  if(road===roadDiscs[37])return supraBrakes
  if(road===roadDiscs[49])return plaidBrakes
  if(road?.iron)return sizedBrakes(road,gtReference,rotor.iron)
  if(compactBrakes[car.id])return compactSystem(compactBrakes[car.id])
  if(hyper||road)return sizedBrakes(hyper??road,hyperReference,rotor.ceramic)
  if(classic||car.id===5)return sizedBrakes(classic??historic,classicReference,rotor.vintage)
  if(historic)return sizedBrakes(historic,carbonReference,rotor.carbon)
  if(racingCarbon[car.id]){
    const system=sizedBrakes(racingCarbon[car.id],carbonReference,rotor.carbon)
    if(system.warmup){
      const frontRecovery=[6,8,9].includes(car.id)
      const venue=system.warmup===formulaWarmup?formulaDuctScale[trackId]??1:1
      const standard=system.warmup.duct*venue,restricted=standard*0.3
      system.frontDuct=frontRecovery?restricted:standard
      system.rearDuct=frontRecovery?standard:restricted
    }
    return system
  }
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

const waterRetention=temperature=>clamp((145-temperature)/90)
const referencePadFlow=45*(35/45)**0.8

function fadeFraction(system,temperature){
  const factor=clamp((temperature-system.fade)/system.range)
  return factor*factor*(3-2*factor)
}

export function brakeCapacity(system,wheel){
  const warmup=system.warmup
  const filmLoss=0.16*(wheel.rotorFilm??0)
  if(wheel.brakeTemp<=system.fade&&(!warmup||wheel.brakeTemp>=warmup.minimum)&&
    (wheel.retainedFade??0)===0&&!system.pressureReserve)return 1-filmLoss
  const fade=Math.max(fadeFraction(system,wheel.brakeTemp),wheel.retainedFade??0)
  let thermal=1-system.loss*fade
  if(warmup&&wheel.brakeTemp<warmup.minimum){
    const cold=clamp(1-wheel.brakeTemp/warmup.minimum)
    thermal*=1-warmup.coldLoss*cold*cold*(3-2*cold)
  }
  const capacity=thermal*(1-filmLoss)
  if(!system.pressureReserve)return capacity
  const wetFade=(system.wetRecovery??0)*waterRetention(wheel.brakeTemp)
  const target=system.fadeRecovery*(1-thermal)*(1-filmLoss)+wetFade*filmLoss
  return capacity+Math.min(system.pressureReserve*capacity,target)
}

// Allocate service braking around a front bias while respecting each axle's
// live tyre support. Spare demand is transferred before any force is lost.
export function brakeAxleDemand(demand,bias,frontSupport,rearSupport,longitudinalGrip,result=[0,0]){
  const total=Math.max(0,demand),frontLimit=Math.max(0,frontSupport*longitudinalGrip),rearLimit=Math.max(0,rearSupport*longitudinalGrip)
  const front=Math.min(total*clamp(bias,0,1),frontLimit)
  const rear=Math.min(total-front,rearLimit)
  // If demand is still unmet, the rear axle has already reached its limit.
  result[0]=front+Math.min(Math.max(0,total-front-rear),frontLimit-front)
  result[1]=rear
  return result
}

export function dynamicBrakeBias(frontLoad,rearLoad,staticFront,offset=0){
  const front=Math.max(0,frontLoad),total=front+Math.max(0,rearLoad)
  const share=total?front/total:staticFront
  return clamp(share+0.015+offset,0.362,0.782)
}

// Reserve the friction-circle capacity already used by cornering, then account
// for gravity along the road. Positive grade points uphill in the road frame.
export function availableBrakeDeceleration(brake,surface,corner,grade,gravity=9.81){
  const demand=Math.max(0,brake)*Math.max(0,surface)
  const lateral=clamp(Math.abs(corner))
  const reserve=Math.sqrt(Math.max(0.09,1-lateral*lateral))
  return Math.max(0.1,demand*reserve+grade*gravity)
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

function wipersActive(driver){
  const {wheels,clock,wiperPhase,glassRainClock}=driver
  const observed=Number.isFinite(wiperPhase)&&Number.isFinite(glassRainClock)&&clock>=glassRainClock&&clock-glassRainClock<0.25
  return observed?wiperPhase>0||driver.wiperReturnAt!=null&&clock>=driver.wiperReturnAt&&clock-driver.wiperReturnAt<1.32:
    Math.max(wheels[0].water,wheels[1].water)>0.1
}

export function discDrying(driver,dt,braking){
  const control=driver.setup.brakes.drying
  if(!control)return 0
  driver.dryingForce=0
  const weather=control.wipers?driver.settings.wet&&wipersActive(driver):driver.settings.wet||driver.setup.roadTemperature<=control.cold
  if(!weather||driver.speed<control.speed||braking||driver.finished){
    driver.discDryTime=0
    return 0
  }
  if(dt<=0)return 0
  const {period,duration,deceleration}=control
   const previous=driver.discDryTime??0
   driver.discDryTime=advanceDryingCycle(previous,dt,period)
   const overlap=dryingCycleOverlap(previous,dt,period,duration)
  if(overlap<=1e-10||!driver.wheels.some(wheel=>wheel.rotorFilm>0.01))return 0
  driver.dryingForce=driver.car.mass*deceleration*overlap/dt
  return driver.dryingForce
}

function thermalCapacity(brakes,front){
  const volume=(front?brakes.frontVolume:brakes.rearVolume)??(front?brakes.frontScale:brakes.rearScale)??1
  return brakes.measuredCapacity?.[front?0:1]??brakes.capacity*(volume*(front?1.09:0.88))
}

function thermalCurve(brakes){
  return brakes.material==='carbon'?carbonCurve:brakes.material==='ceramic'?ceramicCurve:ironCurve
}

export function storedBrakeHeat(brakes,wheel,baseline){
  const curve=thermalCurve(brakes)
  const change=discEnthalpy(curve,wheel.brakeTemp)-discEnthalpy(curve,baseline)
  return change*thermalCapacity(brakes,wheel.front)+(wheel.brakeExcess??0)
}

let ambientTemperature=NaN,ambientRadiation
function caliperHeatTransfer(wheel,dt,ambient,airSpeed,areaScale,frictionPower){
  if(dt<=0)return 0
  const current=wheel.caliperTemp??ambient
  const capacity=1650*areaScale
  const padContact=clamp(frictionPower/Math.max(1,(wheel.staticLoad??0)*10))
  const fromDisc=areaScale*(2.2+3.6*padContact)
  const toAir=areaScale*(3.5+0.75*airSpeed**0.65)
  const total=fromDisc+toAir
  const equilibrium=ambient+(wheel.brakeTemp-ambient)*fromDisc/total
  const interval=dt*total/capacity
  const response=-Math.expm1(-interval)
  const change=(equilibrium-current)*response
  wheel.caliperTemp=current+change
  // Use the same interval-average temperature for both thermal reservoirs.
  const meanResponse=interval<1e-4?interval*(0.5-interval/6):1-response/interval
  const mean=current+(equilibrium-current)*meanResponse
  return dt*fromDisc*(wheel.brakeTemp-mean)
}

export function brakeCooling(sim,dt,wheel,spray=0,hubSpeed=wheelTravelSpeed(sim,wheel),
  travelAir=windy(sim.windLoad)?wheelTravelSpeed(sim,wheel,sim.windLoad):hubSpeed,meanRimSpeed=null){
  const {brakes,roadTemperature}=sim.setup
  const areaScale=(wheel.front?brakes.frontScale:brakes.rearScale)??1
  const radiatingArea=(wheel.front?brakes.frontArea:brakes.rearArea)??defaultArea
  const capacity=thermalCapacity(brakes,wheel.front)
  const drum=brakes.drumRear&&!wheel.front
  const frictionPower=Math.max(0,wheel.brakeHeat)
  const heat=frictionPower*0.75
  const speed=wheel.rollingSpeed
  // A free wheel can stop during this step. Touchdown can also reverse its
  // spin. Wiping, shedding and pumping then follow the unsigned arc length.
  const rimSpeed=Math.abs(meanRimSpeed??wheel.rimSpeed??speed)
  const spinRate=rimSpeed/(wheel.rollingRadius??wheel.radius??0.33)
  const airSpeed=sim.draft>0?travelAir*Math.sqrt(1-0.28*clamp(sim.draft)):travelAir
  const deposit=drum?0:frictionPower/(brakes.material==='ceramic'?8.8e6:brakes.material==='carbon'?5.7e6:4.2e6)
  const rinse=sim.settings.wet?clamp(wheel.load/wheel.staticLoad)*clamp(wheel.water/1.2)*hubSpeed/580:0
  const rate=deposit+rinse
  const dust=wheel.brakeDust??0
  wheel.brakeDust=rate>0?clamp(dust+(deposit/rate-dust)*-Math.expm1(-rate*dt)):dust
  const film=wheel.rotorFilm??0
  let waterCooling=0
  if(film||spray&&wheel.brakeTemp<145){
    const pickup=spray*clamp(hubSpeed/28)*waterRetention(wheel.brakeTemp)*(drum?0.058:0.58)
    const wetArea=drum?brakes.liningArea:radiatingArea
    const sweep=drum?1.05:brakes.material==='carbon'?1.4:brakes.material==='ceramic'?1.5:1.6
    const wipe=Math.min(clamp(frictionPower/(wheel.staticLoad*12)*Math.min(1.3,Math.max(1,defaultArea/wetArea)))*14,spinRate*sweep/(2*Math.PI))
    const shift=boilingShift(sim.setup.atmosphereKPa)
    const vaporRate=clamp((wheel.brakeTemp+shift-60)/100)*3.1
    const shedding=drum?airSpeed*0.005:airSpeed*0.008+rimSpeed*0.011
    const exchange=pickup+0.08+shedding+vaporRate+wipe
    const equilibrium=pickup/exchange,response=-Math.expm1(-exchange*dt)
    wheel.rotorFilm=clamp(film+(equilibrium-film)*response)
    const filmSeconds=equilibrium*dt+(film-equilibrium)*response/exchange
    const filmTemperature=Math.min(wheel.brakeTemp,seaBoiling-shift-273.15)
    if(pickup){
      const incoming=pickup*Math.max(0,dt-filmSeconds)*wetArea*filmMassPerArea
      waterCooling=incoming*waterSpecificHeat*Math.max(0,filmTemperature-roadTemperature)
    }
    if(vaporRate)waterCooling+=vaporRate*filmSeconds*wetArea*filmLatentHeat(filmTemperature)
  }else if(spray)wheel.rotorFilm=0
  const flow=(1-0.3*wheel.suspensionDamage)*(sim.setup.densityRatio??1)*(drum?0.62:1)
  const rotorPumping=(wheel.front?brakes.frontPump:brakes.rearPump)??0.09625
  const airflow=Math.hypot(airSpeed,spinRate*rotorPumping)
  const forcedFlow=airflow>0?45*(airflow/45)**0.8:0
  const duct=wheel.front?brakes.frontDuct:brakes.rearDuct
  const ventilation=duct===undefined?1:duct*(sim.settings.wet?0.32:1)
  const conductance=areaScale*(16+brakes.cooling*forcedFlow*flow*ventilation*(1+0.18*spray))
  const cooling=conductance*(wheel.brakeTemp-roadTemperature)
  if(ambientTemperature!==roadTemperature){
    ambientTemperature=roadTemperature
    ambientRadiation=(roadTemperature+273.15)**4
  }
  const radiation=stefanBoltzmann*brakes.emissivity*radiatingArea*((wheel.brakeTemp+273.15)**4-ambientRadiation)
  const conduction=(wheel.brakeTemp-wheel.temperature)*1.04
  const caliperTransfer=drum?0:caliperHeatTransfer(wheel,dt,roadTemperature,airSpeed,areaScale,frictionPower)
  wheel.brakeHeatLoss=dt*(cooling+radiation+conduction)+waterCooling+caliperTransfer
  const input=dt*heat-wheel.brakeHeatLoss+(wheel.brakeExcess??0)
  const curve=thermalCurve(brakes)
  const next=Math.max(roadTemperature,discTemperature(curve,wheel,input,capacity))
  if(brakes.fadeLag&&dt>0&&(wheel.retainedFade||wheel.brakeTemp>brakes.fade||next>brakes.fade)){
    const target=(fadeFraction(brakes,wheel.brakeTemp)+fadeFraction(brakes,next))/2
    const previous=wheel.retainedFade??0
    const rate=target>previous?areaScale*(16+brakes.cooling*referencePadFlow*(drum?0.62:1)):conductance
    const response=-Math.expm1(-dt*rate/(capacity*brakes.fadeLag))
    const retained=previous+(target-previous)*response
    wheel.retainedFade=retained<1e-7?0:retained
  }
  wheel.brakeTemp=next
  return conduction
}
