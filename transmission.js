import {clamp} from './catalog.js'

function redlineSpeeds(ratios,finalDrive,radius,rpm,limit){
  const speed=2*Math.PI*radius*rpm*3.6/(60*finalDrive*limit)
  return ratios.map(ratio=>speed/ratio)
}

const gr6={ratios:[4.056,2.301,1.595,1.248,1.001,0.796],reverse:3.383,finalDrive:3.700,radius:0.351}

const profiles={
  modern:[0.039,0.72,[0.317,0.405,0.498,0.591,0.694,0.807,0.922,1.027]],
  mp4:[0.156,0.07,redlineSpeeds([4,2.94,2.29,1.85,1.55,1.33],3.30,0.321,12300,333)],
  lotus:[0.225,0.02,redlineSpeeds([3.47,2.28,1.71,1.34,1.05],3.92,0.326,10600,305)],
  endurance:[0.062,0.35,[0.298,0.406,0.526,0.647,0.781,0.905,1.031]],
  rotary:[0.178,0.06,[0.289,0.449,0.621,0.806,1.024]],
  classic4:[0.257,0.025,[0.338,0.542,0.775,1.035]],
  classic5:[0.221,0.025,[0.328,0.459,0.634,0.82,1.04]],
  gt:[0.073,0.24,[0.307,0.431,0.564,0.706,0.859,1.029]],
  super:[0.078,0.54,[0.265,0.381,0.513,0.652,0.790,0.914,1.033]],
  volt:[0.081,0.48,redlineSpeeds([3.49,2.47,1.87,1.47,1.21,1.025,0.876],3.71,0.346,8500,328)],
  jesko:[0.031,0.76,[0.224,0.307,0.392,0.477,0.568,0.669,0.785,0.904,1.042]],
  hyper8:[0.064,0.51,[0.255,0.36,0.471,0.587,0.70,0.814,0.935,1.047]],
  single:[0.124,0.04,[0.268,0.368,0.479,0.61,0.742,0.888,1.043]],
  blackwing:[0.224,0.018,redlineSpeeds([2.29,1.61,1.21,1,0.82,0.54],3.73,0.324,6600,322)],
  civicFL5:[0.238,0.018,redlineSpeeds([3.625,2.115,1.529,1.125,0.911,0.734],3.842,0.313,7000,275)],
  f1road:[0.192,0.018,redlineSpeeds([3.23,2.19,1.71,1.39,1.16,0.93],2.37,0.350,7500,386)],
  double6:[0.105,0.586,redlineSpeeds(gr6.ratios,gr6.finalDrive,gr6.radius,7100,315)],
  chiron:[0.113,0.456,[0.238,0.352,0.478,0.644,0.772,0.917,1.074]],
  nsxr:[0.187,0.016,redlineSpeeds([3.066,1.956,1.428,1.125,0.914,0.717],4.235,0.318,8450,280)],
  mx5:[0.247,0.014,redlineSpeeds([5.087,2.991,2.035,1.594,1.286,1],2.866,0.300,7500,219)],
  auto8:[0.159,0.41,[0.211,0.32,0.471,0.596,0.766,0.912,1.07,1.236]],
  rally5:[0.066,0.17,[0.333,0.466,0.617,0.794,1.035]],
  rally6:[0.094,0.19,redlineSpeeds([38/13,34/16,30/18,28/21,25/23,25/28],28/22*31/8,0.318,7900,214)],
  quattro:[0.184,0.026,redlineSpeeds([28/8,25/11,29/17,29/22,26/25,24/27],34/7,0.323,8500,227)],
  rallyOld:[0.186,0.02,redlineSpeeds([3.18,2.46,1.875,1.473,1.238,1.043],3.75,0.303,7800,220)],
  street:[0.168,0.31,[0.246,0.362,0.501,0.635,0.779,0.94,1.147]],
  pdk:[0.083,0.48,redlineSpeeds([3.75,2.38,1.72,1.34,1.11,0.96,0.84],4.54,0.353,9000,296)],
  spyder:[0.081,0.54,redlineSpeeds([3.91,2.29,1.58,1.19,0.97,0.83,0.67],3.09,0.354,9150,345)],
  touringPDK:[0.092,0.48,redlineSpeeds([3.75,2.38,1.72,1.34,1.11,0.96,0.84],4.19,0.35,9000,318)],
  italia:[0.117,0.41,redlineSpeeds([3.077,2.185,1.626,1.286,1.028,0.839,0.693],5.143,0.345,9000,325)],
  electric:[0,1,[1]],
  taycan:[0.104,0.54,[0.313,1]],
  cvt:[0,1,[1.028]]
}

const specials={
  0:'volt',3:'mp4',5:'lotus',11:'rotary',12:'classic4',13:'classic4',14:'classic5',
  23:'single',24:'single',26:'jesko',27:'chiron',29:'spyder',30:'single',31:'f1road',33:'pdk',34:'italia',35:'hyper8',
  36:'double6',37:'auto8',38:'nsxr',39:'mx5',40:'rally5',41:'rally6',42:'quattro',43:'rallyOld',
  46:'blackwing',48:'taycan',55:'civicFL5',57:'street',58:'cvt',59:'cvt',60:'touringPDK',61:'touringPDK'
}

const types={F:'modern',P:'endurance',G:'gt',D:'auto8',U:'auto8',B:'street'}
const quattroRatios=[4.71,3.14,2.11,1.67,1.28,1,0.84,0.67]
const gtiRatios=[3.400*4.166,2.750*3.125,1.766*3.125,0.924*4.166,0.704*4.166,0.754*3.125,0.634*3.125]
const modelGears={
  37:redlineSpeeds([5.25,3.36,2.172,1.72,1.316,1,0.822,0.64],3.154,0.328,7000,250),
  44:redlineSpeeds([5,3.20,2.14,1.72,1.31,1,0.82,0.64],3.15,0.331,7200,290),
  45:redlineSpeeds(quattroRatios,3.20,0.354,6800,305),
  52:redlineSpeeds(quattroRatios,3.56,0.382,6800,305),
  53:redlineSpeeds([4.71,3.14,2.11,1.67,1.29,1,0.84,0.67],2.95,0.38,6800,305),
  54:redlineSpeeds([5.50,3.52,2.20,1.72,1.32,1,0.82,0.64],3.73,0.389,7200,290),
  56:redlineSpeeds(gtiRatios,1,0.316,6700,250),
  57:redlineSpeeds([14.96,8.78,5.46,3.79,2.97,2.35,1.90],1,0.308,6500,242)
}
const prototypeAxles={6:[190,0.389],8:[190,0.385],9:[150,0.375],10:[120,0.348]}
const variators={
  58:{low:2.53,high:0.41,reverse:2.71,finalDrive:4.62,radius:0.294,peak:6600},
  59:{low:2.48,high:0.40,reverse:2.60,finalDrive:4.76,radius:0.308,peak:6100}
}

export function variableDrive(sim,dt,throttle,reverse){
  const {car,setup}=sim,{low,high,finalDrive,peak}=setup.variator
  const radius=setup.variator.radius*rollingGearScale(sim)
  if(reverse||sim.reverseCoast&&sim.speed<0){
    sim.cvtRatio=low
    return car.rpm*Math.PI*radius/(30*finalDrive*setup.variator.reverse)
  }
  const inputSpeed=Math.abs(sim.speed)*finalDrive*30/(Math.PI*radius)
  const targetRpm=car.rpm*0.24+(peak-car.rpm*0.24)*throttle
  const target=clamp(targetRpm/Math.max(1,inputSpeed),high,low)
  const ratio=sim.cvtRatio??target
  const response=target>ratio?0.156:0.235
  const requested=target+(ratio-target)*Math.exp(-dt/response)
  const maximum=clamp(car.rpm*0.99/Math.max(1,inputSpeed),high,low)
  sim.cvtRatio=Math.min(maximum,requested)
  return car.rpm*Math.PI*radius/(30*finalDrive*sim.cvtRatio)
}

function rotationScale(wheel){
  if(wheel.rollingRadius===wheel.radius||!(wheel.rollingRadius>0&&wheel.radius>0))return 1
  return wheel.radius/wheel.rollingRadius
}

export function rollingGearScale(sim){
  if(!sim.car.cyl||sim.energy||!sim.wheels?.length)return 1
  const nominal=sim.setup.drivenFront
  const engagement=rearCoupling(sim.setup,sim.handTravel)
  const front=engagement===1?nominal:nominal/(nominal+(1-nominal)*engagement)
  let excess=0
  for(const wheel of sim.wheels){
    excess+=(wheel.front?front:1-front)*(rotationScale(wheel)-1)*0.5
  }
  return clamp(1/(1+excess),0.86,1.08)
}

export function gearRecovery(sim){
  const {energy,wheels}=sim
  if(energy?.type!=='ERS'||energy.frontMotor||energy.road?.shared||!(energy.regenKW>0))return 0
  let rear=0,total=0
  for(const wheel of wheels){
    const power=Math.abs((wheel.recoveryForce||0)*(wheel.signedSpeed||0))
    total+=power
    if(!wheel.front)rear+=power
  }
  if(!rear)return 0
  return Math.sqrt(clamp(energy.regenKW*1000*rear/(total*sim.car.hp*735.5)))
}

const gtDiff={front:0,rear:0.55,coast:0.30,preload:0.6}
const classicDiff={front:0,rear:0.42,coast:0.21,preload:0.47}
const electronicDiffs={
  0:{front:0,rear:0.58,coast:0.30,preload:0.52,active:true},
  26:{front:0,rear:0.68,coast:0.27,preload:0.65,active:true},
  30:{front:0,rear:0.57,coast:0.24,preload:0.54,active:true}
}
const rallyDiffs={
  40:{nominal:0.5,center:0,front:0.56,rear:0.68,coast:0.34,preload:0.76,release:0.12},
  41:{nominal:0.5,center:0.21,front:0.66,rear:0.74,coast:0.32,preload:0.84,active:true,release:0.16},
  42:{nominal:0.5,center:0.12,front:0.34,rear:0.61,coast:0.28,preload:0.48,release:0.42},
  43:{nominal:0.45,center:0.16,front:0.4,rear:0.9,coast:0.4,preload:0.58,release:0.36}
}

export function drivenSlip(wheel){
  if(!wheel.load||!wheel.capacity||wheel.handLocked)return 0
  const direction=(wheel.hubSpeed||wheel.overspeed)<0?-1:1
  const excess=Math.max(0,direction*(wheel.slipRatio??0)-0.06)
  return Math.max(0,direction*(wheel.overspeed??0))+excess*6
}

export function rearCoupling(setup,hand){
  if(!setup.rallyDiff||!hand)return 1
  const {release}=setup.rallyDiff
  const travel=clamp((hand-release)/(0.8-release))
  return 1-travel*travel*(3-2*travel)
}

export function drivenSpin(sim){
  const front=frontDrive(sim),rear=(1-front)*rearCoupling(sim.setup,sim.handTravel)
  const rolling=sim.car.cyl&&!sim.energy
  let excess=0,share=0
  for(const wheel of sim.wheels){
    if(!wheel.load||wheel.handLocked)continue
    const weight=(wheel.front?front:rear)*(rolling?rotationScale(wheel):1)
    excess+=weight*Math.max(0,Math.min(wheel.overspeed,wheel.rimSpeed-wheel.hubSpeed))
    share+=weight
  }
  return share?excess/share:0
}

export function prototypeFrontDrive(speed,id){
  const axle=prototypeAxles[id]
  const engage=clamp((speed*3.6-axle[0])/12)
  return axle[1]*engage*engage*(3-2*engage)
}

function axleSlip(left,right){
  const leftSlip=left.load===0||left.handLocked?0:left.slipRatio
  const rightSlip=right.load===0||right.handLocked?0:right.slipRatio
  return (leftSlip+rightSlip)/2
}

export function frontDrive(sim,setup=sim.setup){
  if(setup.rallyDiff?.center){
    const {nominal,center,active}=setup.rallyDiff
    const [frontLeft,frontRight,rearLeft,rearRight]=sim.wheels
    const excess=(drivenSlip(rearLeft)+drivenSlip(rearRight)-drivenSlip(frontLeft)-drivenSlip(frontRight))/2
    const front=(frontLeft.capacity??0)+(frontRight.capacity??0),rear=(rearLeft.capacity??0)+(rearRight.capacity??0)
    const unloaded=clamp(1-4*Math.min(front,rear)/(front+rear||1))
    const preferred=Math.sign(front-rear)*unloaded
    const response=active?3.2:3.9
    return nominal+center*(preferred+(1-unloaded)*Math.tanh(excess/(response+0.085*Math.abs(sim.speed))))
  }
  if(sim.car.id===45||sim.car.id===52){
    const wheels=sim.wheels
    const front=Math.abs(axleSlip(wheels[0],wheels[1]))
    const rear=Math.abs(axleSlip(wheels[2],wheels[3]))
    return clamp(setup.drivenFront+1.5*(rear-front),sim.car.id===52?0.13:0.15,0.70)
  }
  if(sim.car.id===36){
    const launch=clamp(1-Math.abs(sim.speed)/33)
    const load=clamp((sim.longTransfer??sim.acceleration??0)/9.81)
    const backing=sim.reversing||sim.reverseCoast&&sim.speed<0
    const slip=clamp(axleSlip(sim.wheels[2],sim.wheels[3])*(backing?-10:10))
    return clamp(0.082+0.326*launch+0.184*slip-0.045*load,0.055,0.5)
  }
  return setup.prototypeAxle?prototypeFrontDrive(sim.speed,sim.car.id):setup.drivenFront
}

const chargers={
  electric:[0.07,0.317,0.52,0.36],
  diesel:[0.266,0.38,0.47,0.16],
  race:[0.165,0.414,0.44,0.24],
  s1:[0.435,0.582,0.61,0.326],
  integrale:[0.423,0.535,0.44,0.066],
  ra168e:[0.39,1-1/2.5,0.67,0.035],
  rally:[0.141,0.45,0.54,0.52],
  impreza:[0.181,0.48,0.5,0.48],
  road:[0.223,0.376,0.32,0.084],
  hyper:[0.295,0.53,0.445,0.1]
}

const turboIds={
  electric:[1,2,4,24],diesel:[10],race:[6,7,8,9,17,18,20],s1:[42],integrale:[43],ra168e:[3],
  rally:[40],impreza:[41],road:[36,37,44,45,52,53,54,55,56,57],hyper:[25,26,27,30]
}

function compressionWork(turbo,atmosphere){
  if(!turbo||!atmosphere)return 1
  const {densityRatio=1,temperatureRatio=1}=atmosphere
  if(densityRatio===1&&temperatureRatio===1)return 1
  const pressureRatio=1/(1-turbo[1])
  const target=pressureRatio/(densityRatio*temperatureRatio)
  return temperatureRatio*(target**(2/7)-1)/(pressureRatio**(2/7)-1)
}

function manifoldPressure(pressure,supply,target,spoolTime,dt){
  const rising=supply===pressure?target>pressure:supply>pressure
  let response=rising?0.072:0.045
  if((supply-pressure)*(supply-target)>0){
    const rate=spoolTime/response-1
    const gap=(supply-pressure)/(supply-target)
    const turn=spoolTime*(Math.abs(rate)<1e-8?gap:Math.log1p(rate*gap)/rate)
    if(turn<dt){
      supply=target+(supply-target)*Math.exp(-turn/spoolTime)
      pressure=supply
      response=rising?0.045:0.072
      dt-=turn
    }
  }
  const decay=Math.exp(-dt/response)
  const residual=Math.abs(spoolTime-response)<1e-9?decay*dt/response:
    spoolTime*(Math.exp(-dt/spoolTime)-decay)/(spoolTime-response)
  return clamp(target+(pressure-target)*decay+(supply-target)*residual)
}

export function boostFactor(sim,dt,throttle){
  if(!sim.setup.turbo)return 1
  const [lag,share,knee,retention]=sim.setup.turbo
  const rise=lag*(sim.setup.compressionWork??1)
  if(sim.setup.gearbox==='mp4'){
    const rotation=clamp((sim.rev-0.28)/(knee-0.28))
    const flow=rotation*rotation*(3-2*rotation)
    const opening=sim.shift>0?throttle*0.08:throttle
    const demand=flow*(retention+(1-retention)*Math.sqrt(opening))
    const spoolTime=demand>sim.turbine?rise*(1.7-0.74*flow):0.45
    const inlet=clamp(opening*2)
    sim.boost=manifoldPressure(sim.boost,inlet*sim.turbine,inlet*demand,spoolTime,dt)
    sim.turbine=demand+(sim.turbine-demand)*Math.exp(-dt/spoolTime)
    return 1-share*(1-sim.boost)
  }
  const rotation=clamp((sim.rev-0.09)/(knee-0.09))
  const vane=throttle*(sim.shift>0?0.45:1)
  const demand=rotation*(retention+(1-retention)*Math.sqrt(vane))
  const response=demand>sim.boost?rise*(1.75-0.84*rotation):lag*0.72
  sim.boost+=(demand-sim.boost)*(1-Math.exp(-dt/response))
  return 1-share*(1-sim.boost)
}

export function transmission(car,atmosphere){
  const gearbox=specials[car.id]??(!car.cyl?'electric':types[car.type]??'super')
  const [shiftTime,shiftTorque,defaultGears]=profiles[gearbox]
  const gears=modelGears[car.id]??defaultGears
  const reverseRedline=car.id===36?car.rpm*Math.PI*gr6.radius/(30*gr6.finalDrive*gr6.reverse):14
  const charger=Object.keys(turboIds).find(key=>turboIds[key].includes(car.id))
  const turbo=chargers[charger]
  const aspiration=!car.cyl?'electric':turbo?'turbo':car.id===46?'supercharged':'natural'
  const rallyDiff=rallyDiffs[car.id]
  const axleDiff=gearbox==='gt'?gtDiff:car.type==='C'?classicDiff:electronicDiffs[car.id]??rallyDiff
  const drivenFront=car.drive==='RWD'?0:car.drive==='FWD'?1:car.id===53?0.35:car.id===45||car.id===52?0.40:rallyDiff?.nominal??0.44
  return {gearbox,shiftTime,shiftTorque,gears,reverseRedline,variator:variators[car.id],turbo,aspiration,compressionWork:compressionWork(turbo,atmosphere),prototypeAxle:prototypeAxles[car.id],rallyDiff,axleDiff,drivenFront}
}
