import {clamp,wrap} from './catalog.js'
import {airborneSpin,landingTurn,recoverableBrakeWork,integrateServiceSlip,serviceRimMean} from './wheel-free-spin.js'
import {advanceShoulderSpread} from './tyre-shoulder-heat.js'
import {advanceTyreTemperature,advanceTyreGasTemperature} from './tyre-heat-step.js'
import {electricDemand,hybridDemand,distributePower,accountPower,motorWheelPower} from './energy.js'
import {transmission,variableDrive,boostFactor,frontDrive,drivenSlip,rearCoupling,drivenSpin,rollingGearScale,clutchTorqueFactor,kickdownGear} from './transmission.js'
import {brakeSystem,brakeCapacity,brakeCooling,discDrying} from './brakes.js'
import {aeroProfile,straightLineTrim,aeroLoads,dragArea} from './aero.js'
import {shelter} from './weather-cover.js'
import {wetPatchDepth,wetPatchLift} from './wheel-water-footprint.js'
import {raceAir} from './race-wind.js'
import {draftPower} from './race-draft-review.js'
import {tyreAirSpeed,wheelTravelSpeed,windy} from './race-cooling-air.js'
import {glenPaint,lagunaGravel,pitShoulder,kerbProfile,railInset} from './surface.js'
import {lagunaShoulder,lagunaStripe,lagunaGravelEdge,lipCoverage,lipBands,yellowLip} from './laguna.js'
import {steeringTravel,steeringLock,rearSteerRatio,rearTangent} from './steering.js'
import {rallyTreads,roadRimInches} from './wheelFitment.js'
import {advanceCamber,advanceWaterLift} from './dynamics-contact.js'
import {circuitDrainage,circuitWaterDepth,drainGrateShare} from './monza-drainage.js'
import {burnRaceFuel} from './race-fuel.js'
import {advanceEngineCooling} from './engine-thermal.js'

const gravity=9.81
const degrees=Math.PI/180
const trim=(value,limit)=>Number.isFinite(value)?clamp(value,-limit,limit):0
const alignment={
  F:[-3.1,-1.8,6.2,0.4,0.31],P:[-2.8,-2.1,6.5,0.36,0.31],G:[-3.2,-2.4,7,0.35,0.29],
  C:[-1.8,-1.4,4.2,0.28,0.24],R:[-1.6,-1.1,5.7,0.18,0.16],H:[-1.5,-1.7,6.6,0.32,0.29],
  S:[-1.2,-1.5,6.2,0.29,0.26],D:[-0.9,-1.3,5.6,0.23,0.25],E:[-1.1,-1.4,6.3,0.26,0.25],
  U:[-0.7,-1.1,5.9,0.22,0.2],B:[-0.6,-1.1,4.5,0.17,0.16],
  33:[-2.1,-1.9,6.8,0.35,0.29],46:[-2.5,-1.5,5.6,0.23,0.25],60:[-1.5,-1.7,6.6,0.33,0.28]
}
const healthy={front:0,rear:0,left:0,right:0,total:0}
const condition=sim=>sim.settings.damage===false?healthy:sim.damage
export const dragPenalty=damage=>0.23*damage.front+0.12*damage.rear+0.08*damage.total
const axleLoads=[
  43.3,45.4,45.7,43.8,45.2,42.5,46.2,46.9,47.1,47.7,
  46.8,43.6,42.1,41.7,42.2,39.8,48.3,49.2,43.1,42.5,
  52.4,43.5,51.2,42.4,44.7,42.1,44.3,44.9,41.0,43,
  43.7,42.1,48.4,39.8,42,43,53.8,51.2,41.7,52,
  56.4,57.5,59.2,60.2,52.7,55.8,53.1,50.4,48.2,48.1,
  46.3,49.2,56.1,54.8,53.2,61.2,60.7,62.1,61.7,60.6,
  39.4
]
const cgHeights={F:0.297,P:0.31,G:0.346,H:0.359,C:0.373,S:0.37,R:0.392,E:0.306,U:0.405,D:0.376,B:0.389}
const brakingGrip={25:0.804,33:0.922,37:0.881,39:0.827,44:0.829,45:0.855,46:0.8,48:0.854,49:0.93,51:1.038,52:1.074,53:0.904,55:0.881,56:1.069,57:0.935,60:0.993}
const lateralGrip={33:1.016,37:1.063,39:0.94,44:1.15,46:1.14,48:1.10,49:1.103,51:0.99,52:1.23,53:1.25,55:1.20,56:1.166,57:1.055,60:1.085}
const gtTorque=[[0,180],[1500,304],[3200,367],[4600,414],[5700,451],[6300,465],[7100,459],[8000,447],[8500,433.7],[9000,392]]
const italiaTorque=[[0,165],[1600,344],[3250,433],[4600,478],[5600,521],[6000,540],[6900,529],[7800,498],[8500,468],[9000,444.8]]
const f1Torque=[[0,226],[1350,391],[2250,516],[3200,559],[4050,602],[4750,634],[5600,649.4],[6300,639],[6900,621],[7400,595],[7500,583]]
const engines={
  0:[0.888,1.061,[[0,176],[1250,319],[2250,427],[3400,493],[4400,535],[5300,557],[6100,572],[6850,569],[7450,556],[8050,540.94],[8500,494]]],
  1:[0.897,1,[[0,112],[2600,207],[4600,310],[6100,402],[7600,484],[8700,537],[9600,565],[10300,571],[10900,553],[11400,534.061],[11900,507],[12500,473]]],
  2:[0.897,1,[[0,118],[2500,211],[4400,305],[5950,391],[7450,483],[8750,543],[9500,559],[10100,565],[10700,548],[11200,531.056],[11700,501],[12300,465]]],
  3:[0.917,1,[[0,96],[2600,204],[4800,303],[6700,368],[8300,414],[9600,437],[10800,428],[11500,418.5],[12000,398],[12300,376]]],
  4:[0.897,1,[[0,116],[2400,219],[4300,319],[6000,415],[7400,496],[8500,544],[9400,568],[10000,574],[10800,551],[11300,532.572],[11800,505],[12400,471]]],
  5:[0.92,1,[[0,92],[2500,190],[4500,241],[6200,295],[7600,333],[8800,349],[9600,343],[10200,327],[10600,308]]],
  6:[0.897,1,[[0,121],[1200,267],[2200,420],[3100,610],[4000,790],[5000,778],[5500,764],[6100,730],[6800,685],[7350,643],[7800,612.134],[8100,570]]],
  7:[0.897,1,[[0,157],[1200,301],[2200,487],[3100,559],[4000,627],[5000,660],[5900,680],[6400,674],[7000,656],[7500,645],[7800,634],[8000,598]]],
  8:[0.897,1,[[0,148],[1200,293],[2200,448],[3100,554],[4000,635],[5000,661],[5800,686],[6400,681],[7000,654],[7600,653.373],[7800,620]]],
  9:[0.897,1,[[0,122],[1200,239],[2200,390],[3100,520],[4000,609],[5000,650],[5900,675],[6500,674],[7200,654],[7700,638],[8000,620.704],[8200,589]]],
  10:[0.897,1,[[0,184],[950,313],[1600,532],[2100,673],[2750,780],[3250,837],[3650,850],[4300,840],[4660,825],[4900,799],[5100,765],[5300,730],[5500,685]]],
  11:[0.904,1.016,[[0,126],[1600,277],[2950,387],[4350,479],[5300,543],[6200,590],[6750,608],[7300,606],[7850,597],[8400,579],[9000,546]]],
  12:[0.905,1,[[0,168],[1700,293],[3100,398],[4350,466],[5600,515],[6500,542],[7200,539],[7700,534],[8000,526.76],[8400,482]]],
  13:[0.894,1,[[0,238],[1050,429],[1850,544],[2500,612],[3200,644],[4100,634],[5000,611],[5700,581],[6200,557.35],[6500,523]]],
  14:[0.908,1.015,[[0,115],[1700,223],[3100,297],[4450,348],[5400,378],[6400,406],[6900,416],[7600,411],[8000,400.34],[8200,382]]],
  15:[0.921,1,[[0,160],[1800,283],[3500,394],[5100,455],[6100,480],[6800,489],[7500,485],[8200,473],[8800,450.94],[9250,417]]],
  16:[0.909,1,[[0,237],[1500,416],[2800,529],[3900,582],[4900,616],[5400,624],[6100,608],[6500,588],[6800,568.08],[7600,488]]],
  17:[0.907,1,[[0,137],[1500,298],[2600,491],[3700,651],[4250,700],[5250,700],[5900,675],[6300,649],[6800,609.39],[7350,547]]],
  18:[0.915,1,[[0,128],[1600,262],[2600,464],[3400,603],[4400,678],[5500,710],[6100,671],[6650,625],[7250,581.26],[7500,554]]],
  19:[0.918,1,[[0,202],[1800,331],[3200,436],[4600,503],[5500,541],[6500,562],[7150,551],[7550,532],[8000,509.2],[8500,468]]],
  20:[0.903,1,[[0,177],[1500,322],[2400,506],[3300,593],[4050,624],[5000,638],[5700,634],[6100,621],[6500,595.38],[7200,517]]],
  21:[0.913,1,[[0,207],[1600,362],[3000,452],[4100,491],[5200,534],[6100,554],[6700,546],[7300,520],[7800,495.25],[8400,443]]],
  22:[0.907,1,[[0,205],[1500,352],[2800,444],[3900,514],[5000,566],[5800,593],[6400,588],[6850,575],[7200,560.91],[7850,491]]],
  23:[0.865,1,[[0,172],[1200,298],[2500,438],[3900,549],[5000,622],[6100,722],[7000,780],[8000,772],[9000,749],[9800,716],[10300,689],[10600,672.45579],[11100,621]]],
  24:[0.865,0.862,[[0,96],[1500,173],[2800,245],[4100,308],[5300,371],[6600,418],[7800,444],[8700,450],[9000,447.75],[9750,409],[10500,367],[11000,337]]],
  25:[0.892,1.08,[[0,138],[1300,293],[2450,451],[3100,567],[4200,744],[5500,800],[6500,796],[7000,787],[7250,775.01],[7800,712],[8500,634]]],
  26:[0.887,1,[[0,223],[1300,462],[2050,743],[2700,1000],[3500,1260],[4400,1430],[5100,1500],[6170,1490],[7250,1476],[7800,1460.7],[8200,1375],[8500,1294]]],
  27:[0.836,1,[[0,460],[1050,842],[1700,1240],[2250,1600],[5500,1600],[6500,1595],[7000,1600],[7100,1582]]],
  28:[0.82,1.045,[[0,170],[1500,358],[2700,474],[4000,565],[5200,632],[6000,672],[6750,700],[7500,689],[8250,658],[8800,637],[9000,624.307],[9250,592]]],
  29:[0.786,0.917,[[0,151],[1500,323],[3000,380],[4000,434],[5000,488],[6000,525],[6700,540],[7400,527],[8100,509],[8500,499],[8700,490.65],[9150,446]]],
  30:[0.89,1,[[0,251],[1200,444],[2100,716],[2900,917],[3500,978],[4000,1000],[4900,992],[5400,955],[5900,899],[6200,865.48],[6500,814],[6800,751]]],
  31:[0.919,1,f1Torque],
  33:[0.823,1,gtTorque],
  34:[0.783,1.094,italiaTorque],
  35:[0.804,0.969,[[0,171],[1300,354],[2600,491],[3900,596],[5000,669],[6100,701],[6750,725],[7500,712],[8300,681],[8900,643],[9250,626.65],[9500,587]]],
  36:[0.891,1.173,[[0,198],[1300,303],[2150,451],[3000,580],[3600,652],[5600,652],[6100,642],[6800,619.3],[7100,574]]],
  37:[0.865,1.114,[[0,186],[950,285],[1520,432],[1800,499],[5000,499],[5500,489],[5800,469],[6000,453.4],[6250,435.2],[6500,418.5],[7000,375]]],
  38:[0.868,1.013,[[0,99],[1700,181],[2600,223],[3900,258],[5300,304],[6100,292],[6600,286],[7300,269.5],[8000,239],[8450,207]]],
  39:[0.799,0.971,[[0,81],[1200,133],[2400,171],[3400,193],[4000,205],[5100,199],[6200,191],[7000,184],[7500,166]]],
  40:[0.897,1,[[0,90],[1600,190],[2800,330],[3900,401],[4600,420],[5500,413],[6200,400],[6800,376],[7400,340],[8500,253]]],
  41:[0.863,1,[[0,100],[1800,251],[2800,396],[3600,505],[4000,520],[4500,470],[5000,424],[5500,389.49],[6000,350],[6900,298],[7900,234]]],
  42:[0.857,0.93,[[0,94],[2500,236],[3700,382],[4800,503],[5500,535],[6400,523],[7300,481],[8000,447.75],[8500,398]]],
  43:[0.872,1,[[0,88],[1800,219],[2800,388],[3500,485],[4000,535],[4400,514],[5000,461],[5500,421],[6200,373],[7000,335.12],[7800,274]]],
  44:[0.86,1.28,[[0,185],[1200,329],[1900,490],[2750,650],[5400,650],[6250,573],[6900,505],[7200,461]]],
  45:[0.77,1.17,[[0,208],[1100,465],[1900,752],[2300,850],[4500,850],[5250,823],[6000,737],[6500,671],[6800,614]]],
  46:[0.75,1.26,[[0,382],[1200,634],[2400,803],[3600,893.5],[4800,868],[5600,824],[6500,731.8],[6600,699]]],
  52:[0.785,1.10,[[0,214],[1100,481],[1800,705],[2250,850],[4500,850],[5300,824],[5700,797],[6000,478000/(200*Math.PI)],[6500,685],[6800,627]]],
  53:[0.808,1.25,[[0,228],[1100,481],[1800,705],[2300,850],[4500,850],[5300,835],[6000,772],[6500,702],[6800,641]]],
  54:[0.846,1.184,[[0,238],[1100,505],[1550,697],[1800,750],[5000,750],[5700,741],[6200,709],[6700,661],[7000,637.13],[7200,602]]],
  55:[0.747,1.327,[[0,105],[1200,196],[1800,275],[2600,420],[4000,420],[5400,395],[6500,357],[7000,324]]],
  56:[0.87,1.10,[[0,123],[1000,209],[1600,370],[4000,370],[5000,336],[5800,295],[6500,265],[6700,244]]],
  57:[0.862,1.125,[[0,111],[1000,214],[1450,300],[4500,300],[5000,286],[5650,253],[6200,231],[6500,207]]],
  58:[0.853,1,[[0,55],[1000,94],[1800,115],[2800,137],[3750,148],[4600,153.2],[5500,149],[6100,143],[6600,138.1],[6800,131]]],
  59:[0.857,1,[[0,64],[1000,108],[1900,139],[2800,160],[3900,170.8],[4900,169],[5600,166],[6100,162.26],[6200,158]]],
  60:[0.85,1,[[0,175],[1500,296],[3200,365],[4600,411],[5700,449],[6100,470],[7100,457],[7900,442],[8400,426.3],[9000,384]]]
}

function torqueAt(curve,rpm){
  for(let index=1;index<curve.length;index++){
    const [end,high]=curve[index]
    if(rpm>end)continue
    const [start,low]=curve[index-1]
    return low+(high-low)*(rpm-start)/(end-start)
  }
  return 0
}

const rb19SlickSetup={
  BH:[21,18.5,-3.5,-2],SA:[22.5,21,-3.25,-1.75],AU:[23,21,-3.25,-1.75],AZ:[25,23,-3.25,-1.75],US2:[24,20.5,-3.25,-1.75],
  IT2:[24.5,21.5,-3.25,-1.75],MC:[21,19.5,-3.5,-2.5],ES:[23,20,-3.25,-1.75],CA:[22,20.5,-3.25,-2],AT:[23,20,-3.25,-1.75],
  GB:[26.5,23,-2.75,-1.5],HU:[22,19,-3.5,-2],BE:[25,23,-2.75,-1.5],NL:[24,21,-3,-2],IT:[24.5,22.5,-3,-2],
  SG:[22,19,-3.5,-2],JP:[25,23,-2.75,-1.5],QA:[25,21.5,-2.75,-1.5],US:[23,20,-3,-1.75],MX:[23.5,20.5,-3.25,-1.75],
  BR:[23,21,-3.25,-2],US3:[27,24.5,-3,-1.75],AE:[22,20,-3.25,-2]
}
const sf24SlickSetup={
  BH:[22,19,-3.5,-2],SA:[24,21,-3.25,-1.75],AU:[24,21.5,-3.25,-1.75],JP:[25,23,-2.75,-1.5],CN:[26,22,-3,-1.75],
  US2:[25,21.5,-3,-1.75],IT2:[25.5,22,-3,-1.75],MC:[20,19,-3.25,-2.25],CA:[23.5,20.5,-3.25,-2],ES:[25.5,21,-3,-1.75],
  AT:[23,20,-3,-1.75],GB:[26.5,23.5,-2.75,-1.5],HU:[22,20,-3.25,-2],BE:[26,24.5,-2.75,-1.5],NL:[25,22.5,-3,-1.75],
  IT:[25.5,23.5,-3,-2],AZ:[26.5,25.5,-3,-1.75],SG:[22,20,-3.25,-2],US:[23.5,22,-3,-1.75],MX:[23,21,-3,-1.75],
  BR:[24,22,-3,-1.75],US3:[28,26,-3,-1.75],QA:[26,22.5,-2.75,-1.5],AE:[22.5,21,-3,-2]
}
const w11SlickSetup={
  AU:[22.5,20.5,-3.75,-2],AT:[24.5,19,-3.5,-2],HU:[20,18,-3.75,-2],GB:[25,21,-2.75,-1.75],ES:[23,20.5,-3.25,-1.75],
  BE:[24.5,21,-2.75,-1.5],IT:[26,21.5,-3,-2],IT3:[25,20.5,-3,-2],RU:[24,20,-3.25,-2],DE:[22.5,19,-3.5,-2],
  PT:[23,19.5,-3.25,-2],IT2:[23,20,-3.5,-2],TR:[23,20,-3.5,-2],BH:[22.5,21,-3.5,-2],AE:[23,20,-3.75,-2]
}
const slickSetups={1:rb19SlickSetup,2:sf24SlickSetup,4:w11SlickSetup}
const slickStartPsi={
  AU:[25.5,22],CN:[26.5,23],JP:[24.5,23.5],BH:[23,21],SA:[25.5,21.5],US2:[24.5,21.5],
  IT2:[24.5,22.5],MC:[20,19],ES:[26,22],CA:[23.5,20.5],AT:[22.5,20],GB:[26.5,23.5],
  BE:[26.5,24.5],HU:[22,20],NL:[25,22.5],IT:[25.5,23.5],AZ:[27,26],SG:[22,20],
  US:[24,22],MX:[23.5,21],BR:[25,23],US3:[28,26],QA:[28,23.5],AE:[23.5,21.5]
}
const hotPressures={F:[192,181],P:[196,190],G:[188,188],C:[183,183],R:[210,200],H:[258,264],S:[257,263],D:[266,264],E:[284,286],U:[271,279],B:[256,247]}
const psiToKPa=6.894757293
const seaLevelKPa=101.325
const sportSvGrossMass=7160*0.45359237
const trackHotKPa={24:[250,250],33:[250,250],51:[230,220],60:[250,250],61:[250,250]}
const coldPressuresKPa={
  34:[210,200],
  36:[230,230],37:[260,260],38:[230,280],39:[29*psiToKPa,29*psiToKPa],
  44:[32*psiToKPa,33*psiToKPa],46:[28*psiToKPa,28*psiToKPa],48:[270,260],49:[276,276],
  52:[240,240],53:[38*psiToKPa,41*psiToKPa],
  55:[240,230],56:[39*psiToKPa,39*psiToKPa],57:[39*psiToKPa,32*psiToKPa],
  58:[33*psiToKPa,32*psiToKPa],59:[230,210]
}
const runFlatCars=new Set([35,36])

function tyreCharge(car,startPsi,front,optimum,ambient,atmosphereKPa,pressureOffset){
  const gasTemp=ambient+0.48*(optimum-15-ambient)
  const hotTemp=ambient+0.56*(optimum-ambient)+1
  const nominal=(trackHotKPa[car.id]??hotPressures[car.type]??hotPressures.S)[front?0:1]
  const coldKPa=car.id===54?(front?44:50)*psiToKPa*clamp(car.mass/sportSvGrossMass):coldPressuresKPa[car.id]?.[front?0:1]
  const stockCharge=coldKPa?(coldKPa+atmosphereKPa)/(ambient+273.15):
    startPsi?(startPsi*psiToKPa+atmosphereKPa)/(gasTemp+273.15):(nominal+atmosphereKPa)/(hotTemp+273.15)
  // Apply the adjustment once at grid temperature. Keep the factory carcass
  // support and water-lift reference fixed as the gauge pressure changes.
  const charge=stockCharge+pressureOffset/(gasTemp+273.15)
  const startPressureKPa=charge*(gasTemp+273.15)-atmosphereKPa
  const hotPressureKPa=charge*(hotTemp+273.15)-atmosphereKPa
  const referenceCharge=coldKPa?(coldKPa+seaLevelKPa)/(ambient+273.15):0
  const carcassPressureKPa=coldKPa?referenceCharge*(hotTemp+273.15)-seaLevelKPa:stockCharge*(hotTemp+273.15)-atmosphereKPa
  const sidewallPressureKPa=coldKPa?referenceCharge*(gasTemp+273.15)-seaLevelKPa:stockCharge*(gasTemp+273.15)-atmosphereKPa
  return {gasTemp,charge,atmosphereKPa,startPressureKPa,hotPressureKPa,carcassPressureKPa,sidewallPressureKPa,
    leakRate:0,lostCharge:0,pressureLoss:0,pressureDrag:runFlatCars.has(car.id)?0.052:0.065}
}

function contactPressure(wheel,pressure=wheel.pressureKPa){
  const reinforcement=wheel.runFlatHeight?0.12*clamp(1-pressure/wheel.sidewallPressureKPa)**2:0
  const support=pressure+wheel.carcassPressureKPa*(0.09+0.074*wheel.load/wheel.staticLoad+reinforcement)
  const maxArea=wheel.treadWidth*0.84*wheel.radius*0.66
  return Math.max(support,wheel.load/(maxArea*1000))
}

export function footprint(wheel){
  const kelvin=wheel.gasTemp+273.15
  const nominal=wheel.charge*kelvin-wheel.atmosphereKPa
  wheel.pressureLoss=wheel.leakRate?clamp(wheel.lostCharge*kelvin/nominal,0,0.84):0
  wheel.pressureKPa=nominal*(1-wheel.pressureLoss)
  const width=wheel.treadWidth*0.84
  wheel.contactArea=wheel.load/(contactPressure(wheel)*1000)
  wheel.contactLength=wheel.contactArea/width
  const sagLimit=wheel.runFlatHeight?Math.min(0.075*wheel.radius,0.22*wheel.runFlatHeight):0.075*wheel.radius
  wheel.rollingRadius=wheel.radius-sagLimit*wheel.pressureLoss**2*clamp(wheel.load/wheel.staticLoad,0,1.2)
  wheel.loadedRadius=Math.sqrt(wheel.rollingRadius**2-0.25*wheel.contactLength**2)
  if(wheel.sectionHeight){
    wheel.loadedSectionHeight=Math.max(0,wheel.loadedRadius-wheel.rimRadius)
    const reserve=wheel.sectionHeight*(0.38+0.4*wheel.pressureLoss)
    wheel.rimClearance=Math.max(0.003,wheel.loadedSectionHeight-reserve)
  }else{
    wheel.rimClearance=Math.max(0.003,wheel.radius*(0.19-0.12*wheel.pressureLoss)-(wheel.radius-wheel.loadedRadius))
  }
}

export function chassis(car,wet,trackId,settings={}){
  const gt3=car.id===33,competition='FPGRC'.includes(car.type),formula=car.type==='F'
  const platform=car.id===61?60:car.id
  const [efficiency,longitudinalGrip,torque]=engines[platform]??[0.897,1,null]
  const aero=aeroProfile(car,trackId)
  const transmissionSetup=transmission(car,aero)
  const rivalEngine=!!car.cyl
  const frontShare=(axleLoads[platform]??50)*0.01
  const touring=platform===60
  const cg=gt3?0.468:touring?0.464:car.id===34?0.445:car.id===29?
    frontShare*car.wheels[0][2]+(1-frontShare)*car.wheels[1][2]:car.height*(cgHeights[car.type]??0.367)
  const trackFront=car.wheels?.[0][0]??car.width-(formula?0.32:0.324)
  const trackRear=car.wheels?.[1][0]??car.width-(formula?0.40:0.324)
  const optimum=wet?57:competition?83:gt3?78:touring?73:64
  const roadTemperature=wet?19:31
  const brakes=brakeSystem(car,trackId)
  const [frontCamber,rearCamber,caster,frontGain,rearGain]=alignment[platform]??alignment[car.type]??alignment.S
  const season=slickSetups[car.id]
  const slicks=!wet&&season?season[trackId]??slickStartPsi[trackId]:null
  const wheels=[]
  for(const front of [true,false])for(const side of [-1,1]){
    const load=car.mass*gravity*(front?frontShare:1-frontShare)/2
    const offset=(front?trackFront:trackRear)*side/2
    const arm=car.base*(front?1-frontShare:-frontShare)
    const radius=car.wheels?.[front?0:1][2]??car.wheelRadius??(formula?0.36:car.type==='U'?0.404:car.type==='B'?0.312:0.35)
    const tyreWidth=car.wheels?.[front?0:1][1]??(formula?(front?0.32:0.4):0.262)
    const rimInches=roadRimInches(car.id,front)
    const rimRadius=rimInches?rimInches*0.0127:null
    const sectionHeight=rimRadius?radius-rimRadius:null
    const runFlatHeight=runFlatCars.has(car.id)?tyreWidth*Math.round(sectionHeight/tyreWidth*20)/20:0
    const treadWidth=[1,2,4].includes(car.id)?(front?0.305:0.405):rallyTreads[car.id]??tyreWidth
    const workLife=(formula?6.9:competition?9.1:gt3?13.8:18.4)*1e6*treadWidth/0.262
    const pressureOffset=trim(front?settings.tyreFrontKPa:settings.tyreRearKPa,25)
    const camberOffset=trim(front?settings.frontCamber:settings.rearCamber,1.5)
    const stockCamber=Math.max(front?frontCamber:rearCamber,slicks?.[front?2:3]??-Infinity)
    const staticCamber=(stockCamber+camberOffset)*degrees
    const staticToe=car.id===46?-side*0.05*degrees:0
    wheels.push({front,side,offset,arm,radius,rimRadius,sectionHeight,tyreWidth,treadWidth,runFlatHeight,staticLoad:load,load,temperature:optimum-15,brakeTemp:brakes.warmup?.initial??80,brakeDust:0,rotorFilm:0,
      ...tyreCharge(car,slicks?.[front?0:1],front,optimum,roadTemperature,aero.atmosphereKPa,pressureOffset),tcRelease:0,
      pressureOffset,camberOffset,brakeLocked:false,brakeSlipSpeed:0,
      staticCamber,camber:staticCamber,camberGain:front?frontGain:rearGain,casterSin:front?Math.sin(caster*degrees):0,
      patchLateral:0,shearRetention:1,trailRatio:1,pneumaticTrail:0,camberDemand:0,camberThrust:0,hydroTarget:0,
      wetTyre:!!wet,innerTemp:optimum-15,outerTemp:optimum-15,innerWear:0,outerWear:0,shoulderBias:0,corner:wheels.length,suspensionDamage:0,toeDamage:0,
      flatSpot:0,flatAngle:0,flatDepth:0,lockWork:0,crossLoad:0,barLoad:0,rimStrike:0,rimStrikePeak:0,
      spin:0,airborneTurn:0,rotorMeanSpeed:null,serviceArc:0,preLockSeconds:0,skidFraction:0,skidWeight:.5,rimSpeed:0,hubSpeed:0,overspeed:0,staticToe,steer:staticToe,compression:0,velocity:0,bump:0,slip:0,slipRatio:0,slipAngle:0,sideReserve:1,capacity:load*car.grip,road:'asphalt',curbPeak:0,curbShare:0,paintShare:0,looseShare:0,gravelShare:0,paverShare:0,runoffShare:0,redZoneShare:0,forceLong:0,forceLat:0,wear:0,dirt:0,rimDamage:0,workLife,bumpVelocity:0,stop:0,barForce:0,water:0,hydro:0})
  }
  for(const wheel of wheels)footprint(wheel)
  return {gt3,frontShare,cg,trackFront,trackRear,competition,formula,optimum,roadTemperature,wheels,brakes,...transmissionSetup,...aero,rivalEngine,
    frontRollShare:car.id===38?0.43:null,brakeOffset:trim(settings.brakeBias,10)*0.01,
    steeringRatio:steeringTravel(car)*degrees/(2*steeringLock(car)),scrubRadius:formula?0.012:competition?0.018:0.016,
    torque,efficiency,longitudinalGrip,brakingGrip:brakingGrip[platform]??1,lateralGrip:lateralGrip[platform]??1,
    ...(car.id===53?{shiftTime:0.12,shiftTorque:0.58}:{}),
    inertia:car.mass*(car.base**2*0.214+car.width**2*0.049),
    aeroFront:car.aeroFront??(gt3?0.36:car.id===61?0.368:touring?0.39:formula?0.427:car.type==='P'?0.415:0.439),
    travel:car.type==='R'?0.148:competition?0.048:gt3?0.062:touring?0.074:car.type==='U'?0.125:0.088,
    barRate:formula?0.275:car.type==='R'?0.075:competition||gt3?0.19:touring?0.17:0.136,
    rate:car.mass*(formula?129:car.type==='R'?36:competition?76:gt3?59:touring?52:42),
    response:competition?25:gt3?20:touring?18:14}
}

export function drivetrainLoss(sim){
  const damage=condition(sim)
  const frontHeavy=sim.setup.frontShare>0.47
  return damage.total*0.12+damage.front*(frontHeavy?0.22:0.08)+damage.rear*(frontHeavy?0.08:0.22)
}

function powerGear(sim,shaft){
  const {gear,car,setup}=sim
  const {gears,torque}=setup
  const current=gears[gear-1]
  let best=gear,force=torqueAt(torque,car.rpm*shaft/current)/current*1.035
  for(let lower=gear-1;lower>0;lower--){
    const ratio=gears[lower-1],rpm=car.rpm*shaft/ratio
    if(rpm>car.rpm*0.95)break
    const available=torqueAt(torque,rpm)/ratio
    if(available>force){best=lower;force=available}
  }
  return best
}

export function engineResistance(sim){
  const drag=sim.setup.gearbox==='rotary'?0.145+sim.rev*0.502:0.20+sim.rev*0.78
  return drag*clamp(Math.abs(sim.speed)/6)
}

function launchAssist(sim,dt,throttle,reverse){
  if(reverse||sim.speed<0||sim.gear!==1||throttle<0.9){
    sim.launchAssist=0
    return 0
  }
  if(!sim.launchAssist){
    if(sim.speed>=0.5||throttle<0.98)return 0
    sim.launchAssist=2
  }
  if(sim.launchAssist<0)return 0
  const rpm=sim.rev*sim.car.rpm
  const blend=clamp(sim.launchAssist/0.25)*clamp((5000-rpm)/1000)*clamp((throttle-0.9)/0.08)
  sim.launchAssist=sim.launchAssist>dt+1e-9?sim.launchAssist-dt:-1
  return 50*blend
}

export function powertrain(sim,dt,throttle,reverse,paddle,holdManualGear=false){
  const {car,setup}=sim,{gears,torque}=setup
  const driveLoss=drivetrainLoss(sim)
  const speed=Math.abs(sim.speed),gearScale=rollingGearScale(sim),roadFraction=speed*3.6/car.limit
  const fraction=roadFraction/gearScale
  const shaftSpeed=setup.axleDiff&&!reverse&&sim.speed>=0?speed+drivenSpin(sim):speed
  const shaftFraction=shaftSpeed*3.6/(car.limit*gearScale)
  sim.shift=Math.max(0,sim.shift-dt)
  const latchAllowed=holdManualGear===true&&!reverse&&gears.length>1&&!setup.variator&&setup.gearbox!=='cvt'
  if(!latchAllowed)sim.manualLatched=false
  sim.manualHold=reverse?0:sim.manualLatched?2.5:Math.max(0,(sim.manualHold||0)-dt)
  if(!sim.shift&&!reverse){
    const previous=sim.gear
    const lst=setup.gearbox==='jesko'
    const automatic=setup.gearbox==='auto8'||setup.gearbox==='street'
    const redline=setup.upshiftAt?.[previous]??(torque?0.984:0.973)
    const shiftDemand=Math.max(throttle,sim.shiftDemand??0)
    const threshold=automatic?0.36+(redline-0.36)*shiftDemand*(0.26+0.74*shiftDemand):redline
    const downshift=automatic?threshold*0.814:0.858
    const requested=previous+(paddle??0)
    if((paddle===1||paddle===-1)&&sim.speed>0&&requested>0&&requested<=gears.length&&setup.gearbox!=='cvt'&&!setup.variator){
      const rpm=(paddle<0?shaftFraction:fraction)/gears[requested-1]
      if(rpm<0.988&&(paddle<0||rpm>0.19)){
        sim.gear=requested
        sim.manualHold=2.5
        sim.manualLatched=latchAllowed
      }
    }
    if(sim.gear===previous){
      if(sim.manualHold){
        if(previous<gears.length&&fraction>=gears[previous-1]*0.995)sim.gear++
        else if(previous>1&&fraction<gears[previous-1]*0.149)sim.gear--
      }else if(car.id===52&&previous===6&&throttle>0.9&&fraction*car.rpm>6000*gears[5]&&
        torqueAt(torque,fraction*car.rpm/gears[6])/gears[6]>torqueAt(torque,fraction*car.rpm/gears[5])/gears[5])sim.gear++
      else if(sim.gear<gears.length&&fraction>gears[sim.gear-1]*threshold&&(throttle>0.04||sim.rev>0.985))sim.gear++
      else if(lst&&throttle>=0.9&&previous>1)sim.gear=powerGear(sim,shaftFraction)
      else if(sim.gear>1&&fraction<gears[sim.gear-2]*downshift){
        let candidate=previous-1
        if(setup.gearbox==='auto8'&&throttle>0.88){
          while(candidate>1&&fraction<gears[candidate-2]*downshift)candidate--
          candidate=kickdownGear(sim,candidate,fraction,gearScale)
        }
        sim.gear=candidate
      }
    }
    if(sim.gear<previous&&shaftFraction>=0.988*gears[sim.gear-1])sim.gear=previous
    if(sim.gear!==previous)sim.shift=setup.shiftTime
  }
  const topSpeed=setup.variator?variableDrive(sim,dt,throttle,reverse):gears[sim.gear-1]*car.limit*gearScale/3.6
  const clutch=sim.gear===1||!(setup.axleDiff||setup.gearbox==='mp4'||setup.gearbox==='lotus')
  const idle=car.id===23?1200/car.rpm:0.114
  const floor=car.cyl&&!sim.fuel?.stalled?idle+(clutch?throttle*(torque?0.414:0.319):0):0
  const motorFraction=car.finalDrive?speed*car.finalDrive*30/(Math.PI*car.wheels[0][2]*car.rpm):0
  const backing=reverse||sim.reverseCoast&&sim.speed<0
  const electricReverse=backing&&sim.energy?.road?.electricReverse
  const redlineSpeed=backing&&!setup.variator?(setup.reverseRedline??14)*gearScale:topSpeed
  const desired=electricReverse?idle:car.finalDrive?clamp(motorFraction):clamp(Math.max(floor,shaftSpeed/redlineSpeed))
  sim.rev+=(desired-sim.rev)*(1-Math.exp(-dt*(sim.shift?28:42)))
  const shift=clutchTorqueFactor(sim,dt)
  const assist=car.id===54?launchAssist(sim,dt,throttle,reverse):0
  if(sim.energy){sim.energy.engineShare=0;sim.energy.engineLoad=0}
  if(sim.energy?.type==='EV')return electricDemand(sim,dt,throttle,reverse,driveLoss)
  if(sim.energy){sim.energy.share=0;sim.energy.frontSplit=sim.energy.road?.shared?setup.drivenFront:0}
  if(reverse){
    const engineScale=advanceEngineCooling(sim,dt,electricReverse?0:throttle*sim.rev)
    if(electricReverse)return burnRaceFuel(sim,dt,throttle,hybridDemand(sim,dt,throttle,0,1,throttle*(1-driveLoss),true),true)
    if(sim.energy)sim.energy.engineShare=car.cyl?1:0
    if(setup.turbo)boostFactor(sim,dt,0)
    const available=setup.variator?torqueAt(torque,sim.rev*car.rpm)*car.rpm*Math.PI/30*setup.efficiency*setup.densityRatio/topSpeed:Infinity
    const backingForce=Math.min(car.mass*4.2,available)*throttle*clamp((12-speed)/2)*(1-driveLoss)*engineScale
    return burnRaceFuel(sim,dt,throttle,-backingForce,true,backingForce,redlineSpeed)
  }
  const coast=car.mass*engineResistance(sim)*(1-throttle)**2
  const limiter=torque?clamp((1-speed/topSpeed)*115)*clamp((1.005-roadFraction)*109):clamp((1-roadFraction)*91)
  const power=car.hp*735.5*(car.cyl?0.897:0.932)
  const force=torque?torqueAt(torque,sim.rev*car.rpm)*(car.rpm*Math.PI/30)*setup.efficiency/topSpeed
    :car.cyl?power*(0.745+0.306*Math.sin(Math.PI*sim.rev*0.837))/topSpeed
    :power/Math.max(speed,topSpeed*0.244)
  const driveInput=throttle*limiter*shift*(1-driveLoss)
  const boosted=boostFactor(sim,dt,throttle)
  const intake=setup.turbo?1-(1-setup.densityRatio)*(1-sim.boost)*(1-setup.turbo[1])/boosted:setup.densityRatio
  const requested=force*driveInput*boosted
  const engineScale=advanceEngineCooling(sim,dt,throttle*sim.rev*shift*(0.22+0.78*limiter))
  const traction=sim.energy?hybridDemand(sim,dt,throttle,requested,frontDrive(sim),driveInput,false,intake,engineScale,shift):requested*intake*engineScale
  if(sim.energy){
    const engineRequest=requested*intake*engineScale
    sim.energy.engineShare=car.cyl&&engineRequest>0?clamp(engineRequest/Math.max(engineRequest,traction)):0
    sim.energy.engineLoad=engineRequest
  }
  const electricAssist=assist*(car.rpm*Math.PI/30)*setup.efficiency/topSpeed*driveInput
  const requestedOutput=traction+electricAssist-coast*Math.sign(sim.speed)
  const output=burnRaceFuel(sim,dt,throttle,requestedOutput,false,traction,topSpeed)
  if(sim.energy&&output<=0){
    sim.energy.share=0
    if(!sim.energy.road?.shared)sim.energy.frontSplit=0
  }
  return output
}

export function suspension(wheel,setup,dt,rise,cornerLoad,refreshLoadedPatch=false){
  cornerLoad+=wheel.crossLoad
  const priorLoad=wheel.load
  const steps=Math.max(1,Math.ceil(dt*240))
  const loss=wheel.pressureLoss
  const nominal=setup.formula?86:setup.competition?73:61
  const rate=loss?nominal*Math.sqrt(1-0.56*loss):nominal
  // The sprung mass and critical damping are constant throughout the
  // 240 Hz substeps, including a rim strike on a deflated tyre.
  const stepTime=dt/steps,mass=wheel.staticLoad/gravity,critical=2*Math.sqrt(mass*setup.rate)
  const impactTravel=wheel.sectionHeight?0.30*wheel.sectionHeight:0.085*wheel.radius
  let impulse=0
  for(let step=0;step<steps;step++){
    const impact=loss?clamp((rise-wheel.bump-wheel.rimClearance)/impactTravel)*loss:0
    springStep(wheel,setup,stepTime,rise,cornerLoad,rate,impact,mass,critical)
    impulse+=impact
    if(loss){
      footprint(wheel)
      wheel.rimStrikePeak=Math.max(wheel.rimStrikePeak,impact)
    }
  }
  wheel.rimStrike=impulse/steps
  if(!loss&&(refreshLoadedPatch?priorLoad!==wheel.load:(priorLoad>0)!==(wheel.load>0)))footprint(wheel)
}

function stopEngagement(compression,travel){
  return clamp((Math.abs(compression)/travel-0.77)/0.23)
}

function springStep(wheel,setup,dt,rise,cornerLoad,unsprungRate,impact,springMass,critical){
  const {rate,travel}=setup
  const contactSpeed=wheel.bumpVelocity
  wheel.bumpVelocity+=dt*(unsprungRate**2*((rise-wheel.bump)*(1+0.7*impact))-1.6*unsprungRate*contactSpeed)
  wheel.bump+=dt*wheel.bumpVelocity
  const stop=stopEngagement(wheel.compression,travel)
  const stopForce=0.28*rate*travel*stop**2*Math.sign(wheel.compression)
  const damping=critical*(wheel.velocity>=0?0.57:0.79)
  const demand=cornerLoad-wheel.staticLoad+rate*wheel.bump*0.51-wheel.barForce
  const acceleration=(demand-wheel.compression*rate-stopForce-damping*wheel.velocity)/springMass
  wheel.velocity+=acceleration*dt
  wheel.compression=clamp(wheel.compression+wheel.velocity*dt,-travel,travel)
  if(Math.abs(wheel.compression)>=travel&&wheel.compression*wheel.velocity>0)wheel.velocity=0
  wheel.stop=stopEngagement(wheel.compression,travel)
  const wheelDamping=critical*(wheel.bumpVelocity>=0?0.57:0.79)
  const strike=rate*(rise-wheel.bump)*(0.53-0.25*wheel.pressureLoss)+wheel.bumpVelocity*wheelDamping*0.14+impact*wheel.staticLoad*0.78
  wheel.load=clamp(cornerLoad+strike+wheel.barLoad,0,cornerLoad+wheel.staticLoad*1.45)
}

export function antiRoll(wheels,setup,dt,frontLoad,rearLoad,moment,fallbackShare){
  const {trackFront,trackRear}=setup
  const share=setup.frontRollShare??fallbackShare
  const frontLimit=frontLoad*0.482,rearLimit=rearLoad*0.482
  let frontDelta=moment*share/trackFront,rearDelta=moment*(1-share)/trackRear
  if(Math.abs(frontDelta)>frontLimit){
    frontDelta=Math.sign(moment)*frontLimit
    rearDelta=clamp((moment-frontDelta*trackFront)/trackRear,-rearLimit,rearLimit)
  }else if(Math.abs(rearDelta)>rearLimit){
    rearDelta=Math.sign(moment)*rearLimit
    frontDelta=clamp((moment-rearDelta*trackRear)/trackFront,-frontLimit,frontLimit)
  }
  const [frontLeft,frontRight,rearLeft,rearRight]=wheels
  frontLeft.cornerLoad=frontLoad/2+frontDelta;frontRight.cornerLoad=frontLoad/2-frontDelta
  rearLeft.cornerLoad=rearLoad/2+rearDelta;rearRight.cornerLoad=rearLoad/2-rearDelta
  const previous=frontLeft.crossLoad
  const sinking=frontLeft.pressureLoss||frontRight.pressureLoss||rearLeft.pressureLoss||rearRight.pressureLoss
  if(sinking||previous){
    const ratio=setup.trackFront/setup.trackRear
    const frontStep=frontLeft.rollingRadius-frontRight.rollingRadius
    const rearStep=rearLeft.rollingRadius-rearRight.rollingRadius
    const twist=(frontStep-ratio*rearStep)/(2*(1+ratio*ratio))
    const limit=0.24*Math.min(frontLeft.staticLoad,rearLeft.staticLoad/ratio)
    const target=clamp(twist*setup.rate,-limit,limit)
    const shift=sinking?previous+(target-previous)*(1-Math.exp(-dt*setup.response)):0
    const reduceLeft=Math.min(frontLeft.cornerLoad,rearRight.cornerLoad/ratio)
    const reduceRight=Math.min(frontRight.cornerLoad,rearLeft.cornerLoad/ratio)
    const transfer=clamp(shift,-0.85*reduceLeft,0.85*reduceRight)
    frontLeft.crossLoad=transfer;frontRight.crossLoad=-transfer
    rearLeft.crossLoad=-transfer*ratio;rearRight.crossLoad=transfer*ratio
  }
  for(let axle=0;axle<4;axle+=2){
    const left=wheels[axle],right=wheels[axle+1]
    const transfer=(left.compression-right.compression)*setup.rate*setup.barRate*(axle===0?1.08:0.92)
    left.barForce=transfer;right.barForce=-transfer
    const barLoad=clamp(transfer*0.18,-left.cornerLoad-left.crossLoad,right.cornerLoad+right.crossLoad)
    left.barLoad=barLoad;right.barLoad=-barLoad
  }
}

export function wheelRoad(path,point,position,wheel){
  if(point.width===undefined)return point
  const sample=position/path.step,index=Math.floor(sample),ratio=sample-index
  const first=path.get(index),next=path.get(index+1)
  const width=first.width??path.track.width
  const local=wheel.surface??={}
  local.width=width+((next.width??path.track.width)-width)*ratio
  local.bank=first.bank+(next.bank-first.bank)*ratio
  local.grade=first.grade+(next.grade-first.grade)*ratio
  local.curve=first.curve+(next.curve-first.curve)*ratio
  local.paverSide=first.paverSide
  // Each painted kerb panel spans the whole segment selected by its start
  // row. Keep interpolating the road for water and suspension, but do not
  // switch the kerb halfway through a panel as the curvature changes.
  local.kerbMask=first.kerbMask
  local.kerbCurve=first.curve
  local.kerbCenter=(index+.5)*path.step
  local.apronMask=first.apronMask
  local.lowKerb=first.lowKerb
  local.gravelSide=first.gravelSide
  if(path.track.id==='US5'){
    local.grassEdge=first.grassEdge&&next.grassEdge?first.grassEdge+(next.grassEdge-first.grassEdge)*ratio:Infinity
    const access=first.accessEdge&&next.accessEdge
    local.accessEdge=access?first.accessEdge+(next.accessEdge-first.accessEdge)*ratio:Infinity
    local.accessOuter=access?first.accessOuter+(next.accessOuter-first.accessOuter)*ratio:Infinity
    const trap=first.gravelEdge!==undefined&&next.gravelEdge!==undefined
    local.gravelEdge=trap?first.gravelEdge+(next.gravelEdge-first.gravelEdge)*ratio:Infinity
    local.gravelOuter=trap&&first.gravelSide>0?first.gravelOuter+(next.gravelOuter-first.gravelOuter)*ratio:Infinity
  }
  if(path.track.id==='US9'){
    local.lip=(first.lip??0)*(1-ratio)+(next.lip??0)*ratio
    local.greenApron=first.greenApron&&next.greenApron
    local.apronEdge=lagunaGravelEdge(first,1)*(1-ratio)+lagunaGravelEdge(next,1)*ratio
  }
  return local
}

export const kerbZones={
  CA:[{turn:1,side:1,start:-22,exit:52,green:1.56,bumps:[]},
      {turn:9,side:-1,start:-15,exit:32,green:1.56,bumps:[]},
      {turn:14,side:-1,start:-15,exit:69,green:1.56,bumps:[]}],
  IT:[{turn:1,side:-1,start:-18,exit:0,green:1.48,bumps:[]},
      {turn:2,side:-1,start:-23,exit:26,green:1.48,bumps:[]},
      {turn:5,side:1,start:-22,exit:24,green:1.48,bumps:[[-11.18,-10.82,1.59,4.12,.062],[-7.18,-6.82,1.59,4.12,.062]]}],
  ES:[{turn:1,side:-1,start:-15,exit:8,green:1.6,bumps:[[1.83,2.17,1.67,4.15,.057],[8.83,9.17,1.67,4.15,.057]]},
      {turn:2,side:-1,start:-18,exit:31,green:1.6,bumps:[[-7,7,1.14,1.57,.072]]}],
  RU:[{turn:2,side:-1,start:-30,end:28,green:2.6,bumps:[[-30,-5,2.55,2.95,.065],[-4,4,1.155,1.625,.075],[5,28,2.55,2.95,.065]]}],
  TR:[{turn:1,side:1,start:8,exit:16,green:2.97,bumps:[[21.83,22.17,1.32,2.79,.053],[31.83,32.17,1.32,2.79,.053]]},
      {turn:9,side:1,start:-19,exit:3,green:1.8,bumps:[[-8.17,-7.83,1.32,4.36,.053]]}]
}

export function flatKerb(track,position,side){
  if(track.id==='AZ'){
    const station=wrap(position,track.length)
    return station>=track.landmarks[7].entry-30&&station<=track.landmarks[11].exit+30
  }
  const mark=track.id==='MC'&&track.landmarks?.[3]
  return !!mark&&Math.sign(side)===(mark.direction==='R'?1:-1)&&Math.abs(position-mark.distance-Math.round((position-mark.distance)/track.length)*track.length)<=16
}

export function raisedKerb(track,point,position,side){
  if(point.kerbMask!==undefined)return !!(point.kerbMask&(side<0?1:2))
  return !track.oval&&Math.abs(point.kerbCurve??point.curve)>.0016&&!flatKerb(track,point.kerbCenter??position,side)
}

const grateSites=new WeakMap()
export function roadsideGrateAllowed(path,index,side,margin,allowRaised=false){
  const {get,step,track}=path,row=get(index),next=get(index+1),station=(index+.5)*step
  if(pitShoulder(track,index*step,side))return false
  if(!allowRaised&&raisedKerb(track,row,station,side)||row.kerbMask&(side<0?4:8)||row.lip||next.lip||row.rightDrain||next.rightDrain)return false
  if(Math.max(railInset(row,side),railInset(next,side))>5.52-margin-.45)return false
  return !kerbZones[track.id]?.some(zone=>{
    const turn=track.landmarks[zone.turn-1]
    return zone.side===side&&station>=turn.distance+zone.start-1&&station<=(zone.end===undefined?turn.exit+zone.exit:turn.distance+zone.end)+1
  })
}

export function circuitGrate(path){
  if(grateSites.has(path))return grateSites.get(path)
  const site=circuitDrainage(path)
  const enabled=site&&roadsideGrateAllowed(path,site.index,site.side,site.shoulder,site.trackId==='NL')?site:null
  grateSites.set(path,enabled)
  return enabled
}

export function kerbScale(path,index,fraction,side,point){
  const mask=side<0?1:2
  const start=path.get(index-1).kerbMask&mask?1:fraction
  const end=path.get(index+1).kerbMask&mask?1:1-fraction
  const amount=Math.min(start,end)
  return amount*(point.lowKerb&&side>0?.5:1)
}

function sweptOverlap(first,last,start,end,travel){
  const half=travel*.5
  if(first>=end+half||last<=start-half)return 0
  if(travel<1e-6)return Math.max(0,Math.min(last,end)-Math.max(first,start))
  if(first>=start+half&&last<=end-half)return last-first
  function ramp(distance){
    if(distance<=-half)return 0
    return distance>=half?distance:(distance+half)**2/(2*travel)
  }
  return ramp(last-start)-ramp(first-start)-ramp(last-end)+ramp(first-end)
}

const kerbWave=[0,.008,0,-.008,0]

function rampSquare(begin,end){
  if(end<=0)return 0
  if(begin>=0)return (begin*begin+begin*end+end*end)/3
  return end**3/(3*(end-begin))
}

function bandArea(inner,outer,left,right,low,high,enter,exit,start,end){
  const first=Math.max(left,inner)-left,last=Math.min(right,outer)-left
  if(last<=first)return 0
  const span=right-left,cutStart=span*(1-enter),cutEnd=span*(1-exit),slope=(high-low)/span
  const tail=start===end?0:rampSquare(last-cutStart,last-cutEnd)-rampSquare(first-cutStart,first-cutEnd)
  const scale=start+(end-start)*(enter+exit)*.5
  return low*scale*(last-first)+.5*slope*(start*(last*last-first*first)+(end-start)*tail)
}

function sweptLip(path,station,travel,side,localHeight,wheel,edge,width){
  const sample=station*4/path.step,span=travel*4/path.step
  const single=span<1e-6||!Number.isFinite(span)
  if(single&&!(localHeight*side>0))return 0
  const first=single?sample:sample-span*.5,last=single?sample:sample+span*.5
  const limit=single?Math.floor(sample)+1:Math.ceil(last)
  const inner=edge-width*.5,outer=edge+width*.5
  let area=0,coverage=0
  for(let section=Math.floor(first);section<limit;section++){
    const index=Math.floor(section/4),row=section-index*4
    const begin=path.get(index).lip??0,finish=path.get(index+1).lip??0
    if((begin+finish)*side<=0)continue
    const enter=Math.max(first-section,0),exit=Math.min(last-section,1)
    const share=single?1:(exit-enter)/span
    coverage+=share
    if(begin===finish){area+=share*Math.abs(begin)*lipCoverage(edge,width);continue}
    const rise=(Math.abs(finish)-Math.abs(begin))*.25,start=Math.abs(begin)+rise*row
    let strip=0
    for(let band=0;band<3;band++){
      strip+=bandArea(inner,outer,lipBands[band],lipBands[band+1],band===0?0:1,band===2?0:1,enter,exit,start,start+rise)
    }
    area+=share*strip/width
  }
  wheel.lipShare=Math.min(1,coverage)
  return clamp(area,0,yellowLip.height*wheel.lipShare)
}

function kerbSection(edge,width,row,enter,exit,start,end,wheel,share){
  const fraction=(enter+exit)*.5
  const wave=kerbWave[row]*start*(1-fraction)+kerbWave[row+1]*end*fraction
  const scale=start+(end-start)*fraction
  const inner=Math.max(0,edge-width*.5),outer=Math.min(1.05,edge+width*.5)
  wheel.curb+=share*((.47+.16*(inner+outer))*scale+.17*wave/.008)
  let area=wave*(outer-inner)
  for(let band=1;band<=2;band++){
    const [left,low]=kerbProfile[band],[right,high]=kerbProfile[band+1]
    area+=bandArea(inner,outer,left,right,low,high,enter,exit,start,end)
  }
  return area/width
}

function rampHeight(path,index,ratio,side,edge,width,travel,wheel){
  const position=ratio*4,half=Math.min(2,travel*2/path.step)
  const begin=position-half,finish=position+half
  wheel.curb=0
  if(half<1e-6){
    const row=Math.min(3,Math.floor(position))
    const point=path.get(index),start=kerbScale(path,index,row/4,side,point),end=kerbScale(path,index,(row+1)/4,side,point)
    return kerbSection(edge,width,row,position-row,position-row,start,end,wheel,1)
  }
  let weighted=0
  for(let sample=Math.floor(begin);sample<finish;sample++){
    const enter=Math.max(0,begin-sample),exit=Math.min(1,finish-sample)
    const shift=Math.floor(sample/4),row=sample-shift*4
    const neighbor=path.get(index+shift)
    if(!(neighbor.kerbMask&(side<0?1:2)))continue
    const start=kerbScale(path,index+shift,row/4,side,neighbor)
    const end=kerbScale(path,index+shift,(row+1)/4,side,neighbor)
    const share=(exit-enter)/(finish-begin)
    weighted+=share*kerbSection(edge,width,row,enter,exit,start,end,wheel,share)
  }
  return weighted
}

function glenPaintShare(path,station,side,edge,width,travel){
  if(side<0)return 0
  const inner=edge-width*.5,outer=edge+width*.5
  const {origin,slope,inner:start,outer:end,bands,branch}=glenPaint
  if(station+travel*.5>=branch.start&&station-travel*.5<branch.end){
    const step=station/path.step,index=Math.floor(step),ratio=step-index
    const first=path.get(index),next=path.get(index+1)
    const east=(first.x+side*first.rx)*(1-ratio)+(next.x+side*next.rx)*ratio-branch.east
    const south=(first.z+side*first.rz)*(1-ratio)+(next.z+side*next.rz)*ratio-branch.south
    const yaw=first.yaw+ratio*Math.atan2(Math.sin(next.yaw-first.yaw),Math.cos(next.yaw-first.yaw))
    return stripeFootprint(east,south,Math.cos(yaw),Math.sin(yaw),width*.5,Math.max(1e-6,travel*.5))
  }
  if(outer<=start||inner>=end||station+travel*.5<origin-(end-start)*slope||station-travel*.5>origin+bands.at(-1)[1])return 0
  const first=station-origin+(Math.max(inner,start)-start)*slope
  const last=station-origin+(Math.min(outer,end)-start)*slope
  let covered=0
  for(const [from,to] of bands)covered+=sweptOverlap(first,last,from,to,travel)
  return clamp(covered/(width*slope))
}

function treadIntegral(start,finish,low,high,halfWidth,halfLength){
  if(start===finish||Math.min(start,finish)>=halfWidth||Math.max(start,finish)<=-halfWidth)return 0
  const left=clamp(start,-halfWidth,halfWidth),right=clamp(finish,-halfWidth,halfWidth)
  const slope=(high-low)/(finish-start)
  const first=low+slope*(left-start),last=low+slope*(right-start)
  const bottom=Math.min(first,last),top=Math.max(first,last)
  if(bottom>=halfLength)return (right-left)*halfLength
  if(top<=-halfLength)return (left-right)*halfLength
  const lower=Math.max(-halfLength,bottom),upper=Math.min(halfLength,top)
  if(bottom===lower&&top===upper)return (right-left)*(lower+upper)*.5
  return (right-left)*((upper-lower)*(upper+lower)*.5+halfLength*(top-upper+bottom-lower))/(top-bottom)
}

function coveredShare(area,width,length){
  const ratio=Math.abs(area)/(4*width*length)
  return ratio<1e-9?0:ratio>1-1e-9?1:ratio
}

function treadStrip(innerX,innerZ,outerX,outerZ,nearX,nearZ,farX,farZ,halfWidth,halfLength){
  return treadIntegral(innerX,outerX,innerZ,outerZ,halfWidth,halfLength)
    +treadIntegral(outerX,farX,outerZ,farZ,halfWidth,halfLength)
    +treadIntegral(farX,nearX,farZ,nearZ,halfWidth,halfLength)
    +treadIntegral(nearX,innerX,nearZ,innerZ,halfWidth,halfLength)
}

function stripeFootprint(east,south,cosine,sine,halfWidth,halfLength){
  const {eastSpan,southSpan,halfWidth:paint}=glenPaint.branch
  const across=eastSpan*cosine+southSpan*sine,along=southSpan*cosine-eastSpan*sine
  const length=Math.hypot(across,along),normalX=-along*paint/length,normalZ=across*paint/length
  const startX=-east*cosine-south*sine,startZ=east*sine-south*cosine
  const endX=startX+across,endZ=startZ+along
  const area=treadStrip(startX-normalX,startZ-normalZ,startX+normalX,startZ+normalZ,
    endX-normalX,endZ-normalZ,endX+normalX,endZ+normalZ,halfWidth,halfLength)
  return coveredShare(area,halfWidth,halfLength)
}

const paintShapes=new WeakMap()
function innerLoopPaint(path){
  const cached=paintShapes.get(path)
  if(cached)return cached
  const {origin,inner,outer,slope,bands}=glenPaint,shapes=[]
  function vertex(index,edge){
    const row=path.get(index),margin=edge?5.52-railInset(row,1):1.56
    return {east:row.x+(row.width+margin)*row.rx,south:row.z+(row.width+margin)*row.rz,
      margin,along:index*path.step-origin+(margin-inner)*slope}
  }
  function clip(points,key,limit,sign){
    const result=[]
    let start=points.at(-1)
    for(const end of points){
      const first=sign*(start[key]-limit),last=sign*(end[key]-limit)
      if((first<0)!==(last<0)){
        const ratio=first/(first-last)
        const mix=field=>start[field]+ratio*(end[field]-start[field])
        result.push({east:mix('east'),south:mix('south'),margin:mix('margin'),along:mix('along')})
      }
      if(last>=0)result.push(end)
      start=end
    }
    return result
  }
  for(let index=Math.floor((origin-(outer-inner)*slope)/path.step);index*path.step<origin+bands.at(-1)[1];index++){
    const near=vertex(index,false),far=vertex(index,true),next=vertex(index+1,false),last=vertex(index+1,true)
    for(const face of [[near,far,next],[far,last,next]]){
      const strip=clip(clip(face,'margin',inner,1),'margin',outer,-1)
      for(const [begin,end] of bands){
        const shape=clip(clip(strip,'along',begin,1),'along',end,-1)
        if(shape.length>=3)shapes.push({index,shape})
      }
    }
  }
  paintShapes.set(path,shapes)
  return shapes
}

function innerLoopFootprint(path,index,east,south,cosine,sine,halfWidth,halfLength){
  let area=0
  for(const patch of innerLoopPaint(path)){
    if(Math.abs(patch.index-index)>3)continue
    const start=patch.shape.at(-1)
    let across=(start.east-east)*cosine+(start.south-south)*sine
    let along=(start.south-south)*cosine-(start.east-east)*sine
    for(const end of patch.shape){
      const lateral=(end.east-east)*cosine+(end.south-south)*sine
      const depth=(end.south-south)*cosine-(end.east-east)*sine
      area+=treadIntegral(across,lateral,along,depth,halfWidth,halfLength)
      across=lateral;along=depth
    }
  }
  return coveredShare(area,halfWidth,halfLength)
}

export function runoffFootprint(path,wheel,body,station,heading,distance,edge){
  if(path.track.id!=='US5'&&(path.track.id!=='US9'||edge<lagunaShoulder-.45-Math.abs(distance)*.5))return
  const road=body.road
  const yaw=road.yaw+heading,axle=(wheel.front?1:-1)*body.car.base*.5
  const east=(body.x??road.x+body.side*road.rx)+axle*Math.sin(yaw)+wheel.offset*Math.cos(yaw)
  const south=(body.z??road.z+body.side*road.rz)-axle*Math.cos(yaw)+wheel.offset*Math.sin(yaw)
  const cosine=Math.cos(yaw+wheel.steer),sine=Math.sin(yaw+wheel.steer)
  return worldFootprint(path,wheel,station,body.side,road.width,east,south,cosine,sine,distance)
}

export function worldFootprint(path,wheel,station,across,width,east,south,cosine,sine,distance=0){
  if(path.track.id==='US5')return glenFootprint(path,wheel,station,across,width,east,south,cosine,sine,distance)
  if(path.track.id!=='US9')return
  const side=Math.sign(across),index=Math.floor(station/path.step)
  const halfWidth=wheel.treadWidth*.5,halfLength=Math.max(.01,wheel.contactLength??0,Math.abs(distance))*.5
  let area=0,loose=0,paint=0,innerX,innerZ,outerX,outerZ,paintX,paintZ
  for(let row=index-3;row<=index+4;row++){
    const point=path.get(row),deltaX=point.x-east,deltaZ=point.z-south
    const across=deltaX*cosine+deltaZ*sine,along=deltaZ*cosine-deltaX*sine
    const axisX=point.rx*cosine+point.rz*sine,axisZ=point.rz*cosine-point.rx*sine
    const inner=side*(point.width+lagunaGravelEdge(point,side)),outer=side*(point.width+5.52-railInset(point,side))
    const nearX=across+inner*axisX,nearZ=along+inner*axisZ,farX=across+outer*axisX,farZ=along+outer*axisZ
    if(side>0&&point.greenApron){
      const margin=point.width+lagunaShoulder
      const startX=across+margin*axisX,startZ=along+margin*axisZ
      if(paintX!==undefined)paint+=treadStrip(paintX,paintZ,innerX,innerZ,startX,startZ,nearX,nearZ,halfWidth,halfLength)
      paintX=startX;paintZ=startZ
    }else paintX=undefined
    if(innerX!==undefined&&!pitShoulder(path.track,wrap(row-1,path.count)*path.step,side)){
      const covered=treadStrip(innerX,innerZ,outerX,outerZ,nearX,nearZ,farX,farZ,halfWidth,halfLength)
      loose+=covered
      if(covered&&lagunaGravel(path,row-1,side))area+=covered
    }
    innerX=nearX;innerZ=nearZ;outerX=farX;outerZ=farZ
  }
  const share=coveredShare(loose,halfWidth,halfLength)
  wheel.trapShare=Math.min(share,coveredShare(area,halfWidth,halfLength))
  wheel.stripeShare=Math.min(1-share,coveredShare(paint,halfWidth,halfLength))
  return share
}

function glenFootprint(path,wheel,station,across,width,east,south,cosine,sine,distance){
  const side=Math.sign(across),index=Math.floor(station/path.step)
  const {branch,origin,inner,outer,slope,bands}=glenPaint,location=wrap(station,path.track.length)
  const stripe=side>0&&location>=branch.start&&location<branch.end
  const innerLoop=across>width+1.56&&location>=origin-(outer-inner)*slope-6&&location<origin+bands.at(-1)[1]+6
  const outerLoop=side<0&&location>=2214&&location<=2370
  if(!stripe&&!innerLoop&&(Math.abs(across)<width+1.56||!outerLoop&&path.get(index).gravelSide!==side&&path.get(index+1).gravelSide!==side))return
  const halfWidth=wheel.treadWidth*.5,halfLength=Math.max(.01,wheel.contactLength??0,Math.abs(distance))*.5
  if(stripe||innerLoop){
    wheel.stripeShare=stripe?stripeFootprint(east-branch.east,south-branch.south,cosine,sine,halfWidth,halfLength):
      innerLoopFootprint(path,Math.floor(location/path.step),east,south,cosine,sine,halfWidth,halfLength)
    wheel.trapShare=0
    return 0
  }
  wheel.stripeShare=0
  let area=0,grass=0,previous=false,innerX,innerZ,outerX,outerZ,wallX,wallZ
  let accessX,accessZ,stripX,stripZ
  for(let row=index-2;row<=index+3;row++){
    const point=path.get(row)
    if(outerLoop?!point.grassEdge:point.gravelSide!==side){previous=false;continue}
    const deltaX=point.x-east,deltaZ=point.z-south
    const across=deltaX*cosine+deltaZ*sine,along=deltaZ*cosine-deltaX*sine
    const axisX=point.rx*cosine+point.rz*sine,axisZ=point.rz*cosine-point.rx*sine
    const inner=side*(point.width+(outerLoop?point.grassEdge:point.gravelEdge))
    const outer=side*(point.width+(outerLoop?5.52-railInset(point,side):point.gravelOuter))
    const nearX=across+inner*axisX,nearZ=along+inner*axisZ,farX=across+outer*axisX,farZ=along+outer*axisZ
    if(outerLoop&&point.accessEdge){
      const start=side*(point.width+point.accessEdge),end=side*(point.width+point.accessOuter)
      const firstX=across+start*axisX,firstZ=along+start*axisZ,lastX=across+end*axisX,lastZ=along+end*axisZ
      if(accessX!==undefined)area-=treadStrip(accessX,accessZ,stripX,stripZ,firstX,firstZ,lastX,lastZ,halfWidth,halfLength)
      accessX=firstX;accessZ=firstZ;stripX=lastX;stripZ=lastZ
    }
    if(side>0){
      const barrier=point.width+5.52-railInset(point,side)
      const endX=across+barrier*axisX,endZ=along+barrier*axisZ
      if(previous)grass+=treadStrip(outerX,outerZ,wallX,wallZ,farX,farZ,endX,endZ,halfWidth,halfLength)
      wallX=endX;wallZ=endZ
    }
    if(previous)area+=treadStrip(innerX,innerZ,outerX,outerZ,nearX,nearZ,farX,farZ,halfWidth,halfLength)
    innerX=nearX;innerZ=nearZ;outerX=farX;outerZ=farZ;previous=true
  }
  wheel.trapShare=outerLoop?0:coveredShare(area,halfWidth,halfLength)
  return Math.max(wheel.trapShare,coveredShare(area+grass,halfWidth,halfLength))
}

function runoffPatch(path,position,across,edge,width,travel,wheel){
  const sample=position/path.step,half=Math.min(.5,travel*.5/path.step)
  const side=Math.sign(across),glen=path.track.id==='US5'
  const start=sample-half,end=sample+half
  const outside=clamp((edge-(glen?1.56:lagunaShoulder))/width+.5)
  let gravel=0,loose=0
  for(let index=Math.floor(start);index<end;index++){
    const first=Math.max(start-index,0),last=Math.min(end-index,1)
    const share=(last-first)/(end-start)
    if(pitShoulder(path.track,wrap(index,path.count)*path.step,side))continue
    if(!glen){
      const begin=lagunaGravelEdge(path.get(index),side),finish=lagunaGravelEdge(path.get(index+1),side)
      const center=begin+(finish-begin)*(first+last)*.5,travel=Math.abs(finish-begin)*(last-first)
      const contact=begin===lagunaShoulder&&finish===lagunaShoulder?outside:edge-width*.5>=center+travel*.5?1:sweptOverlap(edge-width*.5,edge+width*.5,center,Infinity,travel)/width
      loose+=contact*share
      if(lagunaGravel(path,index,side))gravel+=contact*share
      continue
    }
    const row=path.get(index),next=path.get(index+1)
    if(!(row.apronMask&(side<0?1:2))){loose+=outside*share;continue}
    const lawn=side<0&&row.grassEdge&&next.grassEdge
    if(!lawn&&(row.gravelSide!==side||next.gravelSide!==side))continue
    const beyond=boundary=>{
      const slope=next[boundary]-row[boundary]
      const center=row[boundary]+slope*(first+last)*.5
      const sweep=Math.abs(slope)*(last-first)
      return clamp(sweptOverlap(edge-width*.5,edge+width*.5,center,Infinity,sweep)/width)
    }
    const overlap=beyond(lawn?'grassEdge':'gravelEdge')
    loose+=overlap*share
    if(lawn){
      if(row.accessEdge&&next.accessEdge)loose-=(beyond('accessEdge')-beyond('accessOuter'))*share
      continue
    }
    let stones=overlap
    if(side>0&&stones>0)stones-=beyond('gravelOuter')
    gravel+=Math.max(0,stones)*share
  }
  wheel.gravelShare=clamp(gravel)
  return clamp(loose)
}

export function roadProfile(wheel,path,point,edge,position,speed,across=wheel.side,distance=0,footprintShare){
  const width=wheel.treadWidth
  wheel.grateShare=0
  wheel.paverShare=0
  wheel.gravelShare=0
  wheel.lipShare=0
  // A swept footprint can still cover a shoulder at a corner entry.
  if(footprintShare===undefined&&edge < -width*0.5){
    wheel.curbShare=0
    wheel.looseShare=0
    wheel.paintShare=0
    wheel.runoffShare=0
    wheel.redZoneShare=0
    wheel.road='asphalt'
    wheel.curb=0
    return 0
  }
  const outside=clamp(edge/width+0.5)
  const zones=kerbZones[path.track.id]
  if(zones&&edge>=1.05-width/2){
    const travel=Math.max(wheel.contactLength??0.15,0.01,Math.abs(distance))
    let paved=0,paint=0,rise=0,share=0
    for(const zone of zones){
      if(zone.side*across<=0)continue
      const bend=path.track.landmarks?.[zone.turn-1]
      if(!bend)continue
      const station=position-bend.distance-Math.round((position-bend.distance)/path.track.length)*path.track.length
      const finish=zone.end??(bend.exit-bend.distance+zone.exit)
      const distanceInZone=Math.min(station+travel/2,finish)-Math.max(station-travel/2,zone.start)
      if(distanceInZone<=0)continue
      const portion=clamp(distanceInZone/travel)
      paved+=portion
      paint+=portion*clamp((zone.green-edge)/width+0.5)
      for(const [start,end,inner,outer,height] of zone.bumps){
        const length=Math.max(0,Math.min(end,station+travel/2)-Math.max(start,station-travel/2))
        const overlap=Math.max(0,Math.min(outer,edge+width/2)-Math.max(inner,edge-width/2))
        const coverage=length/travel*overlap/width
        share+=coverage;rise+=coverage*height
      }
    }
    if(paved>0){
      const baseCurb=raisedKerb(path.track,point,position,across)?clamp((1.05-edge)/width+0.5):0
      const ripple=Math.sin(position*Math.PI*2/path.step)
      if(baseCurb)rise+=curbHeight(width,edge,baseCurb,ripple)
      const grass=clamp((edge-1.63)/width+0.5)
      wheel.curbShare=clamp(baseCurb+share)
      const remaining=paved>1-1e-9?0:1-paved
      wheel.looseShare=remaining*grass
      wheel.paintShare=clamp(remaining*(1-grass)+paint-wheel.curbShare)
      wheel.runoffShare=0;wheel.redZoneShare=0
      wheel.road=wheel.curbShare>0.1?'curb':wheel.paintShare>0.5?'paint':wheel.looseShare>0.5?(path.track.city?'runoff':'grass'):'asphalt'
      wheel.curb=clamp(rise/0.057)*clamp(Math.abs(speed)/15)
      return rise+wheel.looseShare*0.008*ripple*clamp(Math.abs(speed)/15)
    }
  }
  const abrasive=path.track.id==='FR2'
  const paver=point.paverSide*across>0?clamp((edge-1.56)/width+0.5):0
  const glen=path.track.id==='US5'
  const laguna=path.track.id==='US9'
  const pit=(glen||laguna)&&edge+width*.5>1.56&&pitShoulder(path.track,wrap(Math.floor(position/path.step),path.count)*path.step,Math.sign(across))
  const hardstand=pit||point.apronMask&(across<0?1:2)
  const edgeLimit=glen||path.track.id==='JP'?1.56:laguna?lagunaShoulder:1.63
  const travel=glen||laguna?Math.max(Math.abs(distance),wheel.contactLength??0):0
  const swept=travel>1e-6&&edge+width*.5>edgeLimit
  const looseEdge=across<0&&point.grassEdge<Infinity?point.grassEdge:point.gravelSide*across>0?point.gravelEdge??Infinity:Infinity
  const looseLimit=laguna?lagunaGravelEdge(point,across):edgeLimit
  let grass=footprintShare!==undefined?footprintShare:swept?runoffPatch(path,position,across,edge,width,travel,wheel):hardstand?clamp((edge-looseEdge)/width+0.5):abrasive||paver?0:clamp((edge-looseLimit)/width+0.5)
  if(footprintShare===undefined&&!swept&&across<0&&point.accessEdge<Infinity)grass-=clamp((edge-point.accessEdge)/width+.5)-clamp((edge-point.accessOuter)/width+.5)
  if(footprintShare!==undefined)wheel.gravelShare=wheel.trapShare
  wheel.runoffShare=abrasive?clamp((edge-1.56)/width+0.5):0
  wheel.redZoneShare=abrasive?clamp((edge-3.94)/width+0.5):0
  const raised=raisedKerb(path.track,point,position,across)
  const overlap=outside-clamp((edge-1.05)/width+0.5)
  const mask=across<0?1:2
  let raisedShare=Number(raised),flatShare=Number(!!(point.kerbMask&(mask<<2)))
  if(outside>0&&edge-width*.5<lagunaStripe.outer&&travel>1e-6){
    const sample=position/path.step,index=Math.floor(sample),ratio=sample-index
    const half=Math.min(.5,travel*.5/path.step)
    const shift=ratio<half?-1:ratio>1-half?1:0
    if(shift){
      const neighbor=path.get(index+shift).kerbMask
      const share=(half-Math.min(ratio,1-ratio))/(2*half)
      raisedShare+=share*(Number(!!(neighbor&mask))-raisedShare)
      flatShare+=share*(Number(!!(neighbor&(mask<<2)))-flatShare)
    }
  }
  const curb=raisedShare*overlap
  wheel.curbShare=curb
  wheel.looseShare=grass
  wheel.paverShare=paver
  let lift=0,lipVibration=0
  if(laguna&&edge+width*.5>yellowLip.inner&&edge-width*.5<yellowLip.outer){
    lift=sweptLip(path,position,travel,across,point.lip,wheel,edge,width)
    wheel.curbShare+=lift/yellowLip.height
  }
  if(glen){
    wheel.paintShare=flatShare*overlap
    if(outside)wheel.paintShare+=footprintShare===undefined?glenPaintShare(path,wrap(position,path.track.length),across,edge,width,travel):wheel.stripeShare
  }else if(laguna){
    let paint=flatShare*overlap
    if(footprintShare!==undefined)paint+=wheel.stripeShare??0
    else if(across>0&&point.greenApron)paint+=Math.max(0,clamp((edge-lagunaShoulder)/width+.5)-grass)
    if(raisedShare&&outside)paint+=raisedShare*(clamp((edge-lagunaStripe.inner)/width+.5)-clamp((edge-lagunaStripe.outer)/width+.5))
    if(lift){
      const yellow=clamp((edge-yellowLip.inner)/width+.5)-clamp((edge-yellowLip.outer)/width+.5)
      const contact=yellow*wheel.lipShare
      paint+=contact-lift/yellowLip.height
      lipVibration=Math.min(contact,lift/.057)
    }
    wheel.paintShare=clamp(paint,0,Math.max(0,1-grass-wheel.curbShare))
  }else wheel.paintShare=outside-wheel.curbShare-grass-paver-wheel.runoffShare
  if((path.track.id==='IT'||path.track.id==='NL')&&edge+width*.5>1&&wheel.paintShare>0&&circuitGrate(path)){
    wheel.grateShare=Math.min(wheel.paintShare,drainGrateShare(path,position,across,edge,width,wheel.contactLength,distance))
    wheel.paintShare-=wheel.grateShare
  }
  if(paver){
    const frequency=2*Math.PI*16/4.12
    const halfSweep=Math.abs(distance)*frequency*0.5
    const attenuation=halfSweep>0?Math.sin(halfSweep)/halfSweep:1
    wheel.road=paver>0.5?'paver':'paint'
    wheel.curb=0
    return paver*(0.0036*Math.cos(frequency*position)*attenuation+0.0014*Math.sin(position*4.1))
  }
  const painted=glen||laguna?wheel.paintShare>.5:edge>0
  const runoff=wheel.runoffShare>0.5||hardstand&&edge>1.56
  wheel.road=runoff?'runoff':grass>0.5?(path.track.city?'runoff':'grass'):wheel.curbShare>0.5?'curb':painted?'paint':'asphalt'
  if(!wheel.curbShare&&!grass){wheel.curb=0;return 0}
  const speedFactor=clamp(Math.abs(speed)/15)
  const ripple=Math.sin(position*Math.PI*2/path.step)
  if(footprintShare===undefined&&!swept&&grass&&(point.gravelSide*across>0||laguna&&lagunaGravel(path,Math.floor(position/path.step),Math.sign(across))))wheel.gravelShare=Math.max(0,grass-clamp((edge-(point.gravelOuter??Infinity))/width+.5))
  if(glen&&grass>.5&&wheel.gravelShare<=.5)wheel.road='grass'
  if(wheel.gravelShare){
    if(wheel.gravelShare>0.5)wheel.road='gravel'
    wheel.curb=lipVibration*speedFactor
    const sweep=Math.max(0.01,Math.abs(distance),wheel.contactLength??0.15)
    const wave=Math.PI*sweep/0.69
    const stones=Math.sin(position*2*Math.PI/0.69+across*3.5)*Math.sin(wave)/wave
    return lift+wheel.gravelShare*(-0.017+(0.009*ripple+0.007*stones)*speedFactor)+(grass-wheel.gravelShare)*.008*ripple*speedFactor
  }
  if(grass){wheel.curb=lipVibration*speedFactor;return lift+grass*0.008*ripple*speedFactor}
  if(!curb){wheel.curb=lipVibration*speedFactor;return lift}
  if(glen||laguna){
    const sample=position/path.step,index=Math.floor(sample)
    const height=rampHeight(path,index,sample-index,across,edge,width,travel,wheel)
    wheel.curb=clamp(wheel.curb*overlap+lipVibration)*speedFactor
    return lift+height
  }
  const baseCurb=curb*(0.47+0.17*ripple+0.32*edge)
  wheel.curb=baseCurb*speedFactor
  if(curb&&across>0&&path.track.id==='CA'){
    const seam=Math.round(position/path.step),widthCut=path.get(seam).rightDrain
    if(widthCut){
      const patch=Math.max(.01,wheel.contactLength??.15,Math.abs(distance))
      const gap=Math.abs(position-seam*path.step)
      const covered=clamp(((patch+widthCut)/2-gap)/patch,0,Math.min(1,widthCut/patch))
      const radius=Math.max(.12,wheel.rollingRadius??.33)
      const drop=radius-Math.sqrt(radius*radius-widthCut*widthCut/4)
      const rise=curbHeight(width,edge,curb,ripple)
      return Math.max(0,rise-curb*drop*covered)
    }
  }
  return lift+curbHeight(width,edge,curb,ripple)
}

function curbHeight(width,edge,curb,ripple){
  const inner=Math.max(0,edge-width/2),outer=Math.min(1.05,edge+width/2)
  const crest=clamp(0.81,inner,outer)
  const up=(crest-inner)*(0.012+(inner+crest)*0.04075)
  const down=(outer-crest)*(0.078-((outer+crest)*0.5-0.81)*0.267)
  return (up+down)/width+curb*0.008*ripple
}

export function groundGrip(sim,wheel,speed=sim.speed){
  const loose=sim.path.track.city?0.74:sim.car.type==='R'?0.76:0.432
  const base=1-wheel.looseShare*(1-loose)-wheel.paverShare*(sim.settings.wet?0.42:0.254)-wheel.curbShare*(sim.settings.wet?0.31:0.115)-wheel.paintShare*0.11+wheel.runoffShare*0.025+wheel.redZoneShare*0.065-(wheel.grateShare??0)*(sim.settings.wet?.39:.16)
  if(!sim.setup?.rallyDiff||!wheel.gravelShare||!wheel.load||sim.path.track.city)return base
  const pressure=contactPressure(wheel)
  const stress=clamp((pressure-230)/230,-0.2,0.8)
  const load=clamp(wheel.load/wheel.staticLoad-1,-0.6,1.5)
  const scattering=speed*speed/(speed*speed+22*22)
  const loss=(sim.settings.wet?0.103:0.06)+0.065*stress+0.038*load+0.088*scattering
  return base-wheel.gravelShare*loss
}

export const runoffDrag={city:0.0166,blue:0.029,redExtra:0.034}

function displacedDrag(sim,wheel){
  const soil=sim.path.track.city?0:wheel.looseShare*0.1296+(wheel.gravelShare??0)*(sim.settings.wet?0.094:0.081)
  return soil+wheel.hydro*0.027
}

function deflationDrag(wheel){
  return (wheel.pressureDrag??0.065)*wheel.pressureLoss**2
}

export function rollingResistance(sim,wheel){
  const urban=sim.path.track.city?wheel.looseShare*runoffDrag.city:0
  return 0.0134+urban+displacedDrag(sim,wheel)+wheel.paverShare*0.0386+wheel.runoffShare*runoffDrag.blue+wheel.redZoneShare*runoffDrag.redExtra+deflationDrag(wheel)+0.084*wheel.rimStrike
}

export function alignDamagedWheel(wheel,damage){
  const {left,right,front,rear,corners}=damage??healthy
  const flank=wheel.side<0?left:right,axle=wheel.front?front:rear
  const local=corners?.[wheel.corner]??0
  wheel.suspensionDamage=clamp((local-0.08)/0.92)
  const toe=wheel.side*(flank*0.009+axle*0.003+wheel.suspensionDamage*0.008)
  wheel.toeDamage=wheel.front?toe:-toe*0.24
}

export function cornerDamage(wheel,damage){
  const {left,right,front,rear,corners}=damage??healthy
  const flank=wheel.side<0?left:right,axle=wheel.front?front:rear
  const baseline=clamp(flank*0.82+axle*0.18)
  const local=corners?.[wheel.corner]??0
  wheel.rimDamage=corners?baseline*0.36+local*0.64:baseline
  const damageLevel=clamp((local-0.43)/0.57)
  const rate=damageLevel*(0.009+0.036*damageLevel)
  if(rate!==wheel.leakRate){
    wheel.leakRate=rate
    if(!rate){wheel.rimStrike=0;wheel.rimStrikePeak=0}
    footprint(wheel)
  }
  alignDamagedWheel(wheel,damage)
}

function cornerHeight(wheel){
  return wheel.bump-wheel.compression+(wheel.rollingRadius-wheel.radius)
}

export function suspensionPose(driver,car,setup,result=driver){
  const {wheels}=driver
  const frontLeft=cornerHeight(wheels[0]),frontRight=cornerHeight(wheels[1])
  const rearLeft=cornerHeight(wheels[2]),rearRight=cornerHeight(wheels[3])
  result.heave=(frontLeft+frontRight+rearLeft+rearRight)/4
  result.roll=(frontRight-frontLeft+rearRight-rearLeft)/(setup.trackFront+setup.trackRear)
  result.pitch=(frontLeft+frontRight-rearLeft-rearRight)/(2*car.base)
  return result
}

export function bodyMotion(driver,car,setup){
  suspensionPose(driver,car,setup)
  for(const wheel of driver.wheels){
    const caster=wheel.front?Math.sin(wheel.steer-wheel.staticToe)*wheel.casterSin:0
    const inclination=wheel.staticCamber-wheel.compression*wheel.camberGain+wheel.side*(caster-driver.roll)-wheel.suspensionDamage*2.8*degrees
    wheel.camber=clamp(inclination,-6*degrees,4*degrees)
  }
}

const filmSamples=128

export function recordWaterTrail(wheel,station,across,speed,clock){
  if(!wheel.front)return
  // Keep previous clearing on the road without connecting samples across a hop.
  const layingTrail=speed>=1&&!wheel.airborne&&wheel.load>0
  if(!layingTrail&&!wheel.waterTrail)return
  const trail=wheel.waterTrail??={index:0,count:0,data:new Float64Array(filmSamples*4)}
  const data=trail.data
  const last=trail.index*4
  const gap=station-data[last]
  const elapsed=clock-data[last+3]
  if(clock<trail.clock||elapsed<0){trail.count=0;trail.history=undefined}
  const shifted=clock===trail.clock&&(station!==trail.station||across!==trail.across)
  const jumped=Math.abs(across-trail.across)>3
  trail.clock=clock;trail.station=station;trail.across=across
  if(!layingTrail||shifted||jumped||gap<0||gap>3||elapsed>0.4){
    if(trail.count>=2){
      const history=trail.history??=[]
      history.push({index:trail.index,count:trail.count})
    }
    trail.count=0
    if(!layingTrail){
      if(!trail.history?.length)wheel.waterTrail=null
      return
    }
  }
  if(trail.count&&gap<0.25)return
  trail.index=(trail.index+1)%filmSamples
  if(trail.history?.length){
    const oldest=trail.history[0]
    if((oldest.index-oldest.count+1+filmSamples)%filmSamples===trail.index){
      if(--oldest.count<2)trail.history.shift()
    }
  }
  trail.count=Math.min(trail.count+1,filmSamples)
  const index=trail.index*4
  data[index]=station;data[index+1]=across
  data[index+2]=clamp(wheel.load/wheel.staticLoad)*clamp(speed/9)*(1-wheel.hydro)*Number(wheel.water>0)
  data[index+3]=clock
}

function wheelOverlap(wheel,lead,offset){
  const overlap=(wheel.treadWidth+lead.treadWidth)/2-Math.abs(offset)
  return clamp(overlap,0,Math.min(wheel.treadWidth,lead.treadWidth))/wheel.treadWidth
}

function trailSample(sim,wheel,lead,station,across,data,index,count){
  const latest=data[index*4],length=sim.path.track.length
  const delta=latest-station
  const target=Math.abs(delta)<length*.5?station:station+Math.round(delta/length)*length
  const gap=latest-target
  if(gap<0||gap>=31)return 0
  let newer=filmSamples+index,older=newer-count+1
  if(target<data[(older%filmSamples)*4])return 0
  while(newer-older>1){
    const middle=(newer+older)>>1
    if(data[(middle%filmSamples)*4]<=target)older=middle
    else newer=middle
  }
  const lower=(older%filmSamples)*4,upper=(newer%filmSamples)*4
  const start=data[lower],end=data[upper],begin=data[lower+3],finish=data[upper+3]
  if(end<=start||finish<=begin||finish>sim.clock)return 0
  const ratio=(target-start)/(end-start)
  const center=data[lower+1]+ratio*(data[upper+1]-data[lower+1])
  const overlap=wheelOverlap(wheel,lead,center-across)
  if(!overlap)return 0
  const age=sim.clock-begin-ratio*(finish-begin)
  if(age<0)return 0
  const pressure=data[lower+2]+ratio*(data[upper+2]-data[lower+2])
  return overlap*pressure*Math.exp(-age/0.76)*clamp((31-gap)/8)
}

function trailCoverage(sim,wheel,lead,station,across){
  const trail=lead.waterTrail
  if(!trail)return 0
  const {data,history,index,count}=trail
  let coverage=count<2?0:Math.max(0,trailSample(sim,wheel,lead,station,across,data,index,count))
  if(!history)return coverage
  for(let slot=history.length-1;slot>=0;slot--){
    const segment=history[slot]
    if(segment.count<2)continue
    if(coverage&&Math.exp((data[segment.index*4+3]-sim.clock)/.76)<=coverage)break
    coverage=Math.max(coverage,trailSample(sim,wheel,lead,station,across,data,segment.index,segment.count))
  }
  return coverage
}

function frontClearing(sim,wheel,speed,yawRate,rival,station,across){
  if(wheel.front)return 0
  const lead=(rival??sim).wheels[wheel.corner-2]
  if(lead.waterTrail)return trailCoverage(sim,wheel,lead,station,across)
  if(!lead.load)return 0
  const transit=sim.car.base/Math.max(speed,1)
  const lateral=rival?rival.sideSpeed*Math.cos(rival.heading)-speed*Math.sin(rival.heading):sim.lat
  const center=lead.offset-transit*(lateral+yawRate*(lead.arm-sim.car.base/2))
  const contact=clamp(lead.load/lead.staticLoad)*clamp(speed/9)
  return wheelOverlap(wheel,lead,center-wheel.offset)*contact*(1-lead.hydro)
}

function clearedTrack(sim,wheel,speed,yawRate,rival,station,across){
  if(speed<=0)return 0
  let coverage=frontClearing(sim,wheel,speed,yawRate,rival,station,across)
  if(!sim.rivals?.length)return coverage
  const {traffic,player}=sim,own=rival??player
  for(let index=0;index<traffic.length;index++){
    const driver=traffic[index]
    if(driver===own)continue
    const wheels=driver===player?sim.wheels:driver.wheels
    const left=trailCoverage(sim,wheel,wheels[0],station,across)
    const right=trailCoverage(sim,wheel,wheels[1],station,across)
    coverage=Math.max(coverage,left,right)
  }
  return coverage
}

function standingWaterBase(length,station){
  const position=station*Math.PI*2/length
  const broad=Math.sin(position*Math.round(length/153)+1.71)
  const local=Math.cos(position*Math.round(length/42)+0.61)
  const puddle=clamp((broad*0.54+local*0.46-0.49)/0.51)**2
  return 0.41+1.9*puddle
}

function standingWater(path,point,station,across,base=standingWaterBase(path.track.length,station)){
  const {track}=path
  const shoulder=across/(point.width??track.width)
  const drainage=clamp(1-Math.abs(point.grade)*6+point.bank*shoulder*5,0.37,1.29)
  const baseWater=(base+0.24*shoulder**2)*drainage
  return track.id==='IT'||track.id==='NL'?circuitWaterDepth(baseWater,path,station,shoulder):baseWater
}

function loadedWear(wheel,settings){
  if(settings.wear===false)return 0
  const mean=wheel.wear??0
  if(wheel.innerWear==null||wheel.outerWear==null)return clamp(mean)
  return clamp(mean+0.5*(wheel.shoulderBias??0)*(wheel.innerWear-wheel.outerWear))
}

function shoulderSpread(wheel){
  return wheel.innerTemp==null||wheel.outerTemp==null?0:(wheel.innerTemp-wheel.outerTemp)*0.5
}

// Shared only within synchronous calls. Preview never writes a live wheel.
const previewDepths={},contactDepths={}

// Preview the road's standing water only. Future tyre wakes cannot be known
// at decision time. Never update the live contact patch or its transient lift.
export function previewWater(path,station,result={}){
  result.base=standingWaterBase(path.track.length,station)
  result.cover=path.track.id==='MC'?shelter(path.track,station):0
  return result
}

export function previewHydro(path,point,station,across,driver,wheel,preview=previewWater(path,station)){
  const wear=loadedWear(wheel,driver.settings)
  if(!(driver.speed>21*(1-.32*wear)))return 0
  const depth=wetPatchDepth(path,point,station,across,wheel,0,driver.settings.wear,standingWaterBase,standingWater,preview,previewDepths)
  return wetPatchLift(wheel,previewDepths,depth,1-.9*preview.cover,wear,driver.speed)
}

export function wetGrip(sim,wheel,point,along,across,progress=sim.progress,speed=sim.speed,yawRate=sim.yawRate,rival=null,dt){
  if(!sim.settings.wet){
    wheel.water=0;wheel.hydro=0;wheel.hydroTarget=0
    return 1
  }
  const station=progress+along
  const track=sim.path.track
  wheel.waterStation=station
  if(wheel.load===0||wheel.looseShare===1&&!track.city){
    wheel.water=0;wheel.hydro=0;wheel.hydroTarget=0
    return .732
  }
  const clearing=1-0.14*clearedTrack(sim,wheel,speed,yawRate,rival,station,across)
  const wear=loadedWear(wheel,sim.settings)
  const cover=track.id==='MC'?shelter(track,station):0
  const paving=track.city?1:1-(wheel.looseShare??0)-0.65*(wheel.paverShare??0)
  const heading=rival?rival.heading:sim.yaw-sim.road?.yaw
  const depth=wetPatchDepth(sim.path,point,station,across,wheel,Number.isFinite(heading)?heading:0,
    sim.settings.wear,standingWaterBase,standingWater,undefined,contactDepths)
  const scale=clearing*paving*(1-.9*cover)
  wheel.water=depth*scale
  // A rotating car moves each contact patch through the water at a different
  // speed. Use road-relative hub velocity, not spinning/locked tread speed.
  const rate=yawRate||0
  let forward=speed,lateral=dt===undefined?0:(rival?rival.sideSpeed:sim.lat)||0
  // AI velocities are expressed in the road frame. Convert them to body
  // coordinates before applying the yaw velocity around each wheel arm.
  if(rival&&dt!==undefined&&rate&&Number.isFinite(heading)&&heading){
    const c=rival.headingCos??Math.cos(heading),s=rival.headingSin??Math.sin(heading)
    forward=speed*c+lateral*s
    lateral=lateral*c-speed*s
  }
  forward-=rate*(wheel.offset??0)
  const right=lateral+rate*(wheel.arm??0)
  const travel=right?Math.sqrt(forward*forward+right*right):Math.abs(forward)
  const target=wetPatchLift(wheel,contactDepths,depth,scale,wear,travel)
  wheel.hydro=advanceWaterLift(wheel,target,travel,wear,dt)
  return (0.732+0.13*cover)*(1-wheel.hydro)
}

function laneSlope(path,index,side){
  const grade=path.get(index).grade
  if(!side)return grade
  const first=path.get(index-2),last=path.get(index+2)
  const acrossX=last.rx-first.rx,acrossZ=last.rz-first.rz,bank=last.bank-first.bank
  if(!acrossX&&!acrossZ&&!bank)return grade
  const east=last.x-first.x,south=last.z-first.z
  const horizontal=east*east+south*south
  if(horizontal<1e-8)return grade
  const rise=grade*Math.sqrt(horizontal/Math.max(1e-8,1-grade*grade))-side*bank
  return rise/Math.sqrt(Math.max(1e-8,(east+side*acrossX)**2+(south+side*acrossZ)**2+rise*rise))
}

export function slopeAt(path,position,side=0){
  const base=Math.floor(position)
  const start=laneSlope(path,base,side)
  return start+(laneSlope(path,base+1,side)-start)*(position-base)
}

function curvatureAt(path,position){
  const base=Math.floor(position)
  const start=path.get(wrap(base,path.count)).curve
  return start+(path.get(wrap(base+1,path.count)).curve-start)*(position-base)
}

export function loadCurve(path,point,position,speed){
  if(!path.track.oval)return point.curve
  const span=clamp(Math.abs(speed)*0.079,1.5,6)/path.step
  const inner=curvatureAt(path,position-span)+curvatureAt(path,position+span)
  const outer=curvatureAt(path,position-2*span)+curvatureAt(path,position+2*span)
  return (3*point.curve+2*inner+outer)/9
}

export function normalGravity(path,point,position,alongSpeed,scale=1,curve=loadCurve(path,point,position,alongSpeed),side=0,grade=side?slopeAt(path,position,side):point.grade){
  const laneStep=path.step*scale
  const sample=Math.max(1,(8+0.39*Math.abs(alongSpeed))/laneStep)
  const inner=slopeAt(path,position+sample,side)-slopeAt(path,position-sample,side)
  const outer=slopeAt(path,position+sample*2,side)-slopeAt(path,position-sample*2,side)
  const gradeChange=(inner+2*outer)/(10*sample*laneStep)
  const vertical=clamp(gradeChange,-0.012,0.012)*alongSpeed**2
  if(path.track.oval){
    const load=gravity*Math.sqrt(Math.max(0,1-grade**2))+vertical+point.bank*curve*alongSpeed**2/scale
    return clamp(load/Math.sqrt(1+point.bank**2),0.18*gravity,3.5*gravity)
  }
  const projection=Math.sqrt(Math.max(0,1-grade**2-point.bank**2))
  return clamp(gravity*projection+vertical,0.18*gravity,2.38*gravity)
}

function treadGrip(wear,wet){
  return 1-0.058*wear-(wet?0.152:0.087)*wear**3
}

function treadTemperature(temp,optimum){
  const delta=temp-optimum,overheat=Math.max(0,delta-18)
  return clamp(1-0.000081*delta*delta-0.000014*overheat*overheat,0.69,1)
}

export function tyreCondition(wheel,optimum,settings){
  const wear=settings.wear!==false
  const splitWear=wear&&wheel.innerWear!=null&&wheel.outerWear!=null&&wheel.innerWear!==wheel.outerWear
  const average=wear?treadGrip(wheel.wear,settings.wet):1
  const spread=shoulderSpread(wheel)
  const inside=(splitWear?treadGrip(wheel.innerWear,settings.wet):average)*treadTemperature(wheel.temperature+spread,optimum)
  const outside=(splitWear?treadGrip(wheel.outerWear,settings.wet):average)*treadTemperature(wheel.temperature-spread,optimum)
  const tread=(inside+outside+(inside-outside)*(wheel.shoulderBias??0))*0.5
  const contamination=wheel.dirt*(1-wheel.looseShare)*(settings.wet?0.16:0.097)
  return tread*(1-contamination)*(1-0.74*wheel.pressureLoss**2)
}

// Apply each nonlinear temperature curve before weighting by normal load.
// A hot shoulder can coexist with a cold one in a prolonged corner.
function temperatureFlex(delta){
  const cold=clamp(-delta/48),hot=clamp(delta/50)
  return 0.16*cold*cold+0.26*hot*hot
}

export function relaxationLength(wheel,setup){
  const load=clamp(0.7+wheel.load/wheel.staticLoad*0.3,0.53,1.54)
  const pressure=clamp(Math.sqrt(wheel.carcassPressureKPa/wheel.pressureKPa),0.92,1.48)
  const spread=shoulderSpread(wheel),delta=wheel.temperature-setup.optimum
  const inner=temperatureFlex(delta+spread),outer=spread?temperatureFlex(delta-spread):inner
  const flex=1+0.5*(inner+outer+(inner-outer)*(wheel.shoulderBias??0))+0.24*wheel.hydro
  return wheel.treadWidth*(setup.competition?1.21:1.64)*load*pressure*flex
}

// Beyond the transition to sliding, the previous tanh model kept building
// lateral force indefinitely. Use a smooth, bounded falloff in the tyre
// frame. Only the dynamic shear term fades. The static bank support and the
// longitudinal friction budget must remain independent. Values are estimates.
export function slidingShear(wheel,setup,settings,slipAngle,cornering,cross){
  const excursion=Math.abs(slipAngle)*cornering-1.95
  if(excursion<=0)return 1
  const x=Math.min(1,excursion/2.65)
  const shear=clamp((Math.abs(cross)-1)/4)
  const wear=loadedWear(wheel,settings)
  const spread=shoulderSpread(wheel),excess=wheel.temperature-setup.optimum-10
  const inner=clamp((excess+spread)/55),outer=spread?clamp((excess-spread)/55):inner
  const heat=0.5*(inner+outer+(inner-outer)*(wheel.shoulderBias??0))
  const decay=(wheel.wetTyre?0.135:setup.competition?0.104:0.087)+0.025*wear+0.035*heat
  return 1-decay*x*x*(3-2*x)*shear*(1-wheel.looseShare)
}

// Replace the sheared tread progressively as the tyre rolls out of a slide.
// At very low speed allow the rubber to settle in place. Detaching from the
// road clears this short memory but leaves heat, wear and pressure intact.
export function advanceShear(wheel,target,speed,cross,relaxLength,dt){
  const previous=wheel.shearRetention??1
  if(!wheel.load||wheel.looseShare>=1)return 1
  if(previous===target)return target
  const breakingAway=target<previous
  const distance=breakingAway?0.5*wheel.contactLength+0.16*relaxLength:wheel.contactLength+1.25*relaxLength
  const rate=Math.max(12,(speed+Math.abs(cross)*(breakingAway?1:0.32))/Math.max(0.035,distance))
  const value=target+(previous-target)*Math.exp(-dt*rate)
  return Math.abs(value-target)<1e-7?target:value
}

export function wheelToe(wheel){
  return wheel.staticToe+wheel.toeDamage
}

export function steerWheels(sim){
  const tangent=Math.tan(sim.steer)
  const rear=rearTangent(sim.car,tangent,rearSteerRatio(sim.car,sim.speed))
  const curvature=(tangent-rear)/sim.car.base
  for(const wheel of sim.wheels){
    wheel.steer=Math.atan((wheel.front?tangent:rear)/(1-wheel.offset*curvature))+wheelToe(wheel)
  }
  return curvature
}

function wheelLoads(sim,dt,point,aero,frontAero,grade){
  const {car,setup,settings,path}=sim
  const {wheels,frontShare,cg,optimum}=setup
  const damage=condition(sim)
  const orientation=sim.yaw-point.yaw
  const sine=Math.sin(orientation),cosine=Math.cos(orientation)
  const alongSpeed=sim.speed*cosine-sim.lat*sine
  const position=sim.index+sim.progress/path.step-sim.totalIndex
  const scale=clamp(1-point.curve*sim.side,0.55,1.45)
  sim.normalGravity=normalGravity(path,point,position,alongSpeed,scale,undefined,sim.side,grade)
  sim.crossSlope=path.track.oval?point.bank/Math.sqrt(1+point.bank**2):0
  const support=sim.crossSlope?clamp((22-Math.abs(sim.speed))/10):0
  const staticShare=support*support*(3-2*support)*clamp(1-Math.abs(sim.lat)*0.6)
  sim.holdAcross=-gravity*sim.crossSlope*cosine*staticShare/(sim.normalGravity+aero/car.mass)
  const weight=car.mass*sim.normalGravity,load=weight+aero
  const front=clamp(weight*frontShare+frontAero-car.mass*sim.longTransfer*cg/car.base,load*0.13,load*0.856)
  const lateral=car.mass*sim.sideTransfer*cg
  sim.curb=0
  let supported=0,surfaceForce=0
  for(const wheel of wheels)cornerDamage(wheel,damage)
  sim.steerCurve=steerWheels(sim)
  antiRoll(wheels,setup,dt,front,load-front,lateral,frontShare+0.041)
  for(const wheel of wheels){
    const {offset,arm,side,cornerLoad}=wheel
    const along=arm*cosine-offset*sine
    const across=sim.side+arm*sine+offset*cosine-0.5*point.curve*along*along
    const local=wheelRoad(path,point,sim.progress+along,wheel)
    const edge=Math.abs(across)-(local.width??path.track.width)
    const runoff=edge>0?runoffFootprint(path,wheel,sim,sim.progress,orientation,alongSpeed*dt,edge):undefined
    const rise=roadProfile(wheel,path,local,edge,sim.progress+along,sim.speed,across,alongSpeed*dt,runoff)
    wheel.flatDepth=wheel.flatSpot&&settings.wear!==false?flatDrop(wheel,dt):0
    // The swept road probe uses the incoming patch. Refresh after solving the
    // load so water and steering forces read the new patch in this step.
    suspension(wheel,setup,dt,rise+wheel.flatDepth,cornerLoad,true)
    if(!wheel.load)wheel.curb=0
    const contact=wheel.curb*clamp(wheel.load/wheel.staticLoad)
    sim.curb=Math.max(sim.curb,contact)
    wheel.curbPeak=Math.max(wheel.curbPeak,contact)
    const surface=groundGrip(sim,wheel)
    supported+=wheel.load
    surfaceForce+=surface*wheel.load
    const sensitivity=clamp(1-0.079*(wheel.load/wheel.staticLoad-1),0.79,1.095)
    const flank=side<0?damage.left:damage.right
    const axle=wheel.front?damage.front:damage.rear
    const integrity=1-0.19*flank-0.068*axle
    const rubber=path.rubber?.contact?.(sim.progress+along,across,settings.wet,wheel,orientation)??path.rubber?.(sim.index,across,settings.wet)??1
    wheel.capacity=car.grip*wheel.load*surface*tyreCondition(wheel,optimum,settings)*sensitivity*wetGrip(sim,wheel,local,along,across,sim.progress,sim.speed,sim.yawRate,null,dt)*integrity*rubber
    if(settings.wet&&wheel.front)recordWaterTrail(wheel,sim.progress+along,across,alongSpeed,sim.clock)
  }
  if(supported>0)sim.surfaceGrip=surfaceForce/supported
  return supported
}

function brakeGrip(sim,wheel,brake){
  const {setup}=sim
  const blend=clamp(brake/(wheel.staticLoad*0.56))
  return sim.car.id===47?setup.longitudinalGrip-0.14*blend:setup.longitudinalGrip*(1+(setup.brakingGrip-1)*blend)
}

function integratedSpot(angle){
  const cosine=Math.cos(angle)
  const profile=169/480+cosine*(215/1024+cosine*(31/240+cosine*(95/1536+cosine*(3/160+cosine/384))))
  return Math.sin(angle)*profile
}

export function flatDrop(wheel,dt){
  const turn=wheel.rimSpeed*dt/(wheel.rollingRadius??wheel.radius)
  const phase=wheel.spin-wheel.flatAngle
  const pulse=Math.abs(turn)>1e-5?0.2255859375+(integratedSpot(phase)-integratedSpot(phase-turn))/turn:(0.5+0.5*Math.cos(phase))**6
  return -0.0036*wheel.flatSpot*clamp(pulse)*clamp(Math.abs(wheel.rimSpeed)/4)
}

function lockDamage(wheel,dt,work){
  if(!wheel.lockWork){
    const overlap=(0.5+0.5*Math.cos(wheel.spin-wheel.flatAngle))**12
    wheel.lockWork=wheel.flatSpot*overlap
  }
  const increment=work*dt*65/wheel.workLife
  wheel.lockWork=1-(1-wheel.lockWork)*Math.exp(-increment)
  if(wheel.lockWork>wheel.flatSpot){
    wheel.flatAngle=wheel.spin
    wheel.flatSpot=wheel.lockWork
  }
}

function rotationalMass(wheel){
  return wheel.staticLoad/gravity*0.046+6
}

export function wheelRotation(wheel,dt,hubSpeed,contactSpeed,brake=0){
  let rotation=contactSpeed/wheel.rollingRadius
  wheel.rotorLoss=0
  wheel.airborneTurn=0
  wheel.rotorMeanSpeed=null
  if(wheel.airborne&&wheel.load)wheel.landingSerial=(wheel.landingSerial??0)+1
  wheel.airborne=!wheel.load
  if(wheel.airborne){
    rotation=airborneSpin(wheel,dt,brake,brake>0?rotationalMass(wheel):0)
    if(dt>0)wheel.rotorMeanSpeed=Math.abs(wheel.airborneTurn)*wheel.rollingRadius/dt
  }
  wheel.hubSpeed=hubSpeed
  wheel.rimSpeed=wheel.load?contactSpeed:rotation*wheel.rollingRadius
  wheel.spin-=wheel.load?rotation*dt:wheel.airborneTurn
  wheel.rotationRate=rotation
  return wheel.rimSpeed
}

function transientSlip(wheel){
  const difference=wheel.rimSpeed-wheel.hubSpeed
  wheel.relaxedRatio=wheel.slipRatio
  wheel.slipRatio=clamp(difference/Math.max(1,wheel.rollingSpeed),-2,2)
  wheel.slip=Math.max(wheel.slip,clamp(Math.abs(difference)/12))
}

export function impactWheels(sim){
  sim.slip=0
  for(const wheel of sim.wheels){
    const forward=sim.speed-wheel.offset*sim.yawRate,right=sim.lat+wheel.arm*sim.yawRate
    const rolling=forward*Math.cos(wheel.steer)+right*Math.sin(wheel.steer)
    wheel.hubSpeed=rolling
    wheel.rollingSpeed=Math.abs(rolling)
    wheel.releaseDirection=0
    if(!wheel.load)continue
    wheel.slipRatio=wheel.relaxedRatio??wheel.slipRatio
    wheel.landingSlip=wheel.rimSpeed-rolling-wheel.rollingSpeed*wheel.slipRatio-wheel.overspeed
    transientSlip(wheel)
    sim.slip=Math.max(sim.slip,wheel.slip)
  }
}

const landingMotion={travel:0,crossed:false}
function landingForce(wheel,dt,rolling,capacity,demand,locked,hand){
  wheel.landingHeat=0
  if(!wheel.load||locked){wheel.landingSlip=0;return 0}
  // On a real reversal, clear the old parking-brake deficit before it
  // can generate a fresh contact impulse in the wrong direction.
  if(wheel.releaseDirection&&rolling*wheel.releaseDirection<0){
    wheel.releaseDirection=0
    wheel.landingSlip=0
  }
  const mismatch=wheel.airborne||wheel.handLocked?wheel.rotationRate*wheel.rollingRadius-rolling:wheel.landingSlip
  if(!mismatch||!dt)return 0
  const mass=rotationalMass(wheel)*(wheel.radius/wheel.rollingRadius)**2
  const recovery=wheel.handLocked||wheel.releaseDirection?-Math.expm1(-36*dt/(1+10*hand)):1
  const force=clamp(mismatch*mass*recovery/dt,-capacity-demand,capacity-demand)
  const residual=mismatch-force*dt/mass
  wheel.landingSlip=Math.abs(residual)<1e-6?0:residual
  wheel.landingHeat=force*(mismatch+residual)*0.5
  return force
}

// Fraction of the unloaded brush-model trail that can still contribute to
// self-alignment. A patch loses adhesion immediately under combined demand.
// On release, new tread has to roll into contact before the moment recovers.
// Store a ratio so a change in load, pressure or water never leaves more
// trail than the *current* contact patch can support.
export function pneumaticTrail(wheel,longitudinalUsage,sideDemand,speed,dt){
  if(!wheel.capacity||!wheel.load||!wheel.contactLength){
    wheel.trailRatio=1
    return 0
  }
  const lateralUsage=sideDemand/wheel.capacity
  const utilization=Math.sqrt(longitudinalUsage**2+lateralUsage**2)
  const remaining=Math.max(0,1-utilization)
  const adhesion=Math.cbrt(remaining)
  const target=3*remaining/(1+adhesion+adhesion**2)
  const previous=wheel.trailRatio??1
  const rate=Math.max(12,Math.abs(speed)/Math.max(0.035,wheel.contactLength))
  const recovery=previous<target?(target-previous)*Math.exp(-dt*rate):0
  wheel.trailRatio=target-(recovery>1e-8?recovery:0)
  const length=wheel.contactLength*(1-wheel.pressureLoss)*(1-wheel.hydro)
  return length*wheel.trailRatio/6
}

function recoverSpin(wheel,dt,capacity,demand,brakeForce,parking){
  const mass=rotationalMass(wheel)*(wheel.radius/wheel.rollingRadius)**2
  const initial=wheel.overspeed
  const braking=initial*brakeForce>0?brakeForce:0
  const minimum=parking&&braking?Math.abs(initial)*Math.exp(-dt/0.015):0
  const residual=Math.sign(initial)*Math.max(minimum,Math.abs(initial)*Math.exp(-25*dt)-Math.abs(braking)*dt/mass)
  const change=initial-(Math.abs(residual)<0.001?0:residual)
  const force=clamp(mass*change/dt,-capacity-demand,capacity-demand)
  wheel.overspeed=initial-force*dt/mass
  const meanSpeed=(initial+wheel.overspeed)*0.5
  wheel.spinBrakeHeat=Math.min(braking*meanSpeed,force*meanSpeed)
  wheel.spinHeat=force*meanSpeed-wheel.spinBrakeHeat
  return force
}

function parkingForce(sim,wheel,hand){
  return hand*wheel.staticLoad*sim.car.grip*sim.setup.longitudinalGrip*1.16*wheel.brakeEfficiency
}

export function canHoldSlope(sim,slope,handOnly){
  let support=0
  for(const wheel of sim.wheels){
    if(!wheel.load||handOnly&&wheel.front)continue
    const capacity=wheel.capacity*sim.setup.longitudinalGrip
    support+=handOnly?Math.min(capacity*0.976,parkingForce(sim,wheel,sim.handTravel)):capacity
  }
  return support>0&&support>=gravity*sim.car.mass*1.034*slope
}

function blendedBrake(request,serviceShare,efficiency){
  return request*(1-serviceShare*(1-efficiency))
}

// Excess brake torque slows the rim relative to the road. The same inertia
// has to spin back up before full lateral support returns. Handbrake lock is
// tracked separately for the drivetrain, force feedback and the dashboard.
function serviceSlip(wheel,dt,speed,applied,available,rolling){
  if(!wheel.load||speed<0.6||!(applied>available||wheel.brakeSlipSpeed)){
    wheel.brakeSlipSpeed=0;wheel.brakeLocked=false
    return 0
  }
  const mass=rotationalMass(wheel)*(wheel.radius/wheel.rollingRadius)**2
  return integrateServiceSlip(wheel,dt,speed,applied,available,mass,rolling)
}

function wheelForces(sim,dt,wheel,drive,brake,hand,pressureRelease,serviceShare,axleShare){
  const {setup,settings}=sim
  const {steer,arm,offset}=wheel
  const longitudinalGrip=brakeGrip(sim,wheel,brake)
  const capacity=wheel.capacity*longitudinalGrip
  const angleCos=Math.cos(steer),angleSin=Math.sin(steer)
  const forward=sim.speed-offset*sim.yawRate,right=sim.lat+arm*sim.yawRate
  const rolling=forward*angleCos+right*angleSin,cross=right*angleCos-forward*angleSin
  const speed=Math.abs(rolling)
  const targetAngle=Math.atan2(cross,Math.max(3.86,speed))
  const relaxLength=relaxationLength(wheel,setup)
  const response=1-Math.exp(-dt*Math.max(9,speed)/relaxLength)
  const slipAngle=wheel.slipAngle+(targetAngle-wheel.slipAngle)*response
  const relativeLoad=wheel.load/wheel.staticLoad
  const cornering=(wheel.front?10.21:11.56)/clamp(1+0.11*(relativeLoad-1),0.91,1.18)
  const slipOnly=Math.tanh(slipAngle*cornering)
  const camber=!wheel.front&&hand>=1?0:wheel.camberDemand
  // Apply the shift before saturation. It shares the friction ellipse with
  // braking and drive torque and cannot create grip beyond the patch budget.
  const lateralSlip=camber?Math.tanh(slipAngle*cornering-camber):slipOnly
  const steadyShear=slidingShear(wheel,setup,settings,slipAngle,cornering,cross)
  const retention=advanceShear(wheel,steadyShear,speed,cross,relaxLength,dt)
  const support=sim.holdAcross*wheel.load/Math.max(1,wheel.capacity*setup.lateralGrip)
  const lateral=clamp(support-lateralSlip,-1,1)
  const driveLimit=settings.stability?Math.sqrt(Math.max(0.046,1-lateral*lateral*0.952)):0.994
  const electric=sim.energy?.type==='EV'
  const poweredReverse=electric||sim.reversing&&sim.energy?.road?.electricReverse
  const availablePower=sim.energy&&(drive>0||poweredReverse&&drive<0)?motorWheelPower(sim,wheel,axleShare):Infinity
  if(availablePower<Infinity){
    const direction=Math.sign(drive)
    const limit=availablePower/Math.max(1,direction*rolling,direction*wheel.rimSpeed)
    drive=direction*Math.min(Math.abs(drive),limit)
  }
  const driveForce=clamp(drive,-capacity*driveLimit,capacity*driveLimit)
  const brakeLimit=capacity*Math.sqrt(Math.max(0.1,0.987-lateral*lateral*0.78))
  wheel.brakeEfficiency=brakeCapacity(setup.brakes,wheel)
  const pedalBrake=brake*serviceShare*wheel.brakeEfficiency
  brake=blendedBrake(brake,serviceShare,wheel.brakeEfficiency)
  const coast=Math.max(0,-driveForce*Math.sign(rolling))
  const parking=wheel.front?0:parkingForce(sim,wheel,hand)
  const handLocked=!wheel.front&&(hand>=1||(parking>0&&parking-driveForce*Math.sign(rolling)>=capacity*0.976))
  const hydraulicLimit=Math.max(0,brakeLimit-coast-parking)
  wheel.stabilityRelease=wheel.load&&brake&&hydraulicLimit?pressureRelease:0
  const absEnabled=settings.abs!==false
  const service=(absEnabled?Math.min(brake,hydraulicLimit):brake)*(1-pressureRelease)
  let skid=0
  wheel.serviceArc=0;wheel.preLockSeconds=0;wheel.skidFraction=0;wheel.skidWeight=.5
  const hadSkid=wheel.brakeSlipSpeed>0
  if(!absEnabled&&!handLocked){
    const opposition=Math.max(0,driveForce*Math.sign(rolling))
    skid=serviceSlip(wheel,dt,speed,service,hydraulicLimit+opposition,rolling)
  }else{wheel.brakeSlipSpeed=0;wheel.brakeLocked=false}
  const locked=handLocked||wheel.brakeLocked
  const brakeSpeedFactor=Math.tanh(rolling*3.6)
  const holdLimit=brake?service*(pedalBrake/brake):0
  const staticBrake=driveForce*rolling>=0?clamp(driveForce,-holdLimit,holdLimit):0
  const brakeForce=(service+parking)*brakeSpeedFactor+staticBrake*(1-Math.abs(brakeSpeedFactor))
  const opposed=setup.rallyDiff&&parking&&(drive-driveForce)*brakeForce>0?
    Math.sign(brakeForce)*Math.min(Math.abs(brakeForce),Math.abs(drive-driveForce)):0
  const netBrake=brakeForce-opposed
  const demand=handLocked?-capacity*0.976*Math.tanh(rolling*2):skid?
    -brakeLimit*(1-0.16*skid)*Math.sign(rolling):clamp(driveForce-netBrake,-capacity,capacity)
  const excess=drive-driveForce-opposed
  const spinExcess=clamp(Math.abs(excess)/Math.max(420,capacity))
  wheel.spinHeat=0;wheel.spinBrakeHeat=0
  const landing=dt>0&&wheel.load&&!locked&&(wheel.airborne||wheel.handLocked||
    wheel.landingSlip&&!(wheel.releaseDirection&&rolling*wheel.releaseDirection<0))
  let longitudinal=demand+landingForce(wheel,dt,rolling,capacity,demand,locked,hand)
  if(!wheel.load||locked||settings.stability)wheel.overspeed=0
  else if(spinExcess&&sim.throttle>0.03){
    const redline=setup.gears[sim.gear-1]*sim.car.limit/3.6
    const margin=Math.max(0,Math.min(19-speed*0.76,redline-speed*1.46))
    const freeSpeed=clamp(excess/(rotationalMass(wheel)*13),-margin,margin)
    wheel.overspeed+=(freeSpeed-wheel.overspeed)*(1-Math.exp(-dt*13))
  }else if(wheel.overspeed&&dt>0){
    longitudinal+=recoverSpin(wheel,dt,capacity,longitudinal,netBrake,parking&&setup.rallyDiff)
    if(Math.abs(wheel.overspeed)<0.001)wheel.overspeed=0
  }
  const usage=capacity>0?longitudinal/capacity:0
  const limit=Math.sqrt(Math.max(0,1-usage*usage))
  wheel.sideReserve=wheel.load?Math.min(limit,wheel.sideReserve+(limit-wheel.sideReserve)*response):1
  const available=wheel.capacity*wheel.sideReserve
  const supporting=support*wheel.capacity
  const withoutCamber=support?clamp(supporting-available*slipOnly*retention,-available,available):-slipOnly*available*retention
  const sideDemand=locked?withoutCamber:support?clamp(supporting-available*lateralSlip*retention,-available,available):lateral*available*retention
  const lateralScale=handLocked?0.42:1-0.88*skid
  const sideForce=sideDemand*setup.lateralGrip*lateralScale
  wheel.camberThrust=(sideDemand-withoutCamber)*setup.lateralGrip*lateralScale
  wheel.patchLateral=sideForce
  wheel.shearRetention=retention
  const drag=wheel.load*rollingResistance(sim,wheel)*Math.tanh(rolling*2.1)
  wheel.forceLong=(longitudinal-drag)*angleCos-sideForce*angleSin
  wheel.forceLat=(longitudinal-drag)*angleSin+sideForce*angleCos
  const ratio=capacity>1?demand/capacity:0
  const target=handLocked?-0.99*Math.sign(rolling):ratio*(0.043+0.048*ratio*ratio)+Math.sign(drive)*spinExcess*(settings.stability?0.036:0.384)
  const previousRatio=wheel.handLocked&&!locked?0:wheel.relaxedRatio??wheel.slipRatio
  wheel.relaxedRatio=null
  wheel.slipRatio=wheel.load?previousRatio+(target-previousRatio)*(1-Math.exp(-dt*31)):0
  if(skid){
    wheel.relaxedRatio=wheel.slipRatio
    wheel.slipRatio=-Math.sign(rolling)*Math.max(skid,Math.abs(wheel.slipRatio))
  }
  wheel.slipAngle=wheel.load?slipAngle:0
  if(wheel.front){
    const mechanical=wheel.rollingRadius*wheel.casterSin
    // Sliding cannot restore the pneumatic trail through a lower side force.
    const unscaled=support?clamp(supporting-available*lateralSlip,-available,available):lateral*available
    wheel.pneumaticTrail=pneumaticTrail(wheel,usage,unscaled,speed,dt)*(1-skid)
    const trail=mechanical+wheel.pneumaticTrail*Math.tanh(rolling)
    const scrubForce=wheel.side*(drag-longitudinal)
    sim.steeringTorque+=scrubForce*setup.scrubRadius-sideForce*trail
    sim.steeringPull+=scrubForce
  }
  const sliding=clamp(Math.max((Math.abs(slipAngle)-0.083)*5.5,(Math.abs(wheel.slipRatio)-0.084)*6.5))*clamp(speed/6)
  wheel.slip=wheel.load?Math.max(sliding,clamp(Math.abs(wheel.overspeed)/12),clamp(Math.abs(wheel.landingSlip)/12)):0
  const predicted=rolling+speed*wheel.slipRatio+wheel.overspeed+wheel.landingSlip
  const shaftForce=driveForce+opposed
  const lockLoss=locked&&wheel.load&&dt>0?0.5*rotationalMass(wheel)*(wheel.radius*wheel.rotationRate)**2/dt:0
  const oldRate=wheel.rotationRate
  const releasing=wheel.handLocked||wheel.releaseDirection
  if(wheel.handLocked&&!locked)wheel.releaseDirection=Math.sign(rolling)
  if(locked||!wheel.load||!wheel.landingSlip)wheel.releaseDirection=0
  wheel.handLocked=handLocked&&wheel.load>0
  const contactSpeed=locked||wheel.releaseDirection*predicted<0?0:shaftForce*predicted>availablePower?availablePower/shaftForce:predicted
  const rimSpeed=wheelRotation(wheel,dt,rolling,contactSpeed,brake*(1-pressureRelease)+parking)
  let serviceMean=null
  if(!landing&&!locked&&dt>0&&wheel.skidFraction&&(skid||hadSkid)&&!wheel.overspeed&&!wheel.spinHeat&&!wheel.spinBrakeHeat){
    serviceMean=serviceRimMean(oldRate*wheel.rollingRadius,rimSpeed,rolling,wheel.skidFraction,wheel.skidWeight)
    if(serviceMean!=null){
      wheel.rotorMeanSpeed=serviceMean
      wheel.spin+=(rimSpeed-Math.sign(rolling)*serviceMean)*dt/wheel.rollingRadius
    }
  }
  if(wheel.serviceArc){
    wheel.spin-=wheel.serviceArc/wheel.rollingRadius
    wheel.rotorMeanSpeed=Math.abs(wheel.serviceArc)/dt
  }
  if(landing&&dt>0){
    const radius=wheel.rollingRadius
    const turn=landingTurn(dt,oldRate*radius,contactSpeed,capacity,demand,
      rotationalMass(wheel)*(wheel.radius/radius)**2,releasing,landingMotion)
    // wheelRotation already advanced by the final rate for the whole step.
    wheel.spin+=(contactSpeed*dt-turn)/radius
    wheel.rotorMeanSpeed=landingMotion.travel/dt
  }
  wheel.rotorLoss+=lockLoss
  wheel.rollingSpeed=speed
  if(wheel.landingSlip)transientSlip(wheel)
  wheel.abs=absEnabled&&wheel.load>0&&!locked&&brake>hydraulicLimit&&speed>2
  wheel.absRelease=wheel.abs?clamp(1-hydraulicLimit/brake):0
  wheel.tc=wheel.load>0&&settings.stability&&spinExcess>0.02&&Math.abs(drive)>180
  wheel.tcRelease=wheel.tc?clamp(1-Math.abs(driveForce/drive)):0
  const rollingRim=wheel.spinBrakeHeat?rimSpeed-wheel.overspeed:rimSpeed
  // During the pre-lock arc some road work reaches the disc. Deduct the
  // same power from contact scrub to preserve total mechanical dissipation.
  const beforeLock=wheel.serviceArc?Math.abs(demand)*wheel.rotorMeanSpeed:0
  wheel.rotorLoss+=beforeLock
  const scrubPower=serviceMean==null?Math.max(0,Math.abs(demand*(rollingRim-rolling))-beforeLock):
    Math.abs(demand)*Math.max(0,speed-serviceMean)
  const slipWork=Math.abs(sideForce*cross)+scrubPower+wheel.landingHeat+wheel.spinHeat
  if(locked&&settings.wear!==false&&wheel.load>0&&speed>1){
    // Only the immobile patch cuts a single flat spot. The earlier scrub
    // was spread over moving rubber and already appears in total wear.
    const dwell=dt-wheel.preLockSeconds
    if(dwell>0)lockDamage(wheel,dwell,slipWork+beforeLock)
  }
  else wheel.lockWork=0
  tyreWork(sim,wheel,dt,speed,slipWork,Math.abs(drag*rolling),sideForce)
  // A separately modelled overspeed recovery already allocates its own
  // brake work. Avoid charging that work a second time during touchdown.
  const brakeSpeed=serviceMean??Math.min(speed,landing&&!wheel.spinBrakeHeat?landingMotion.travel/dt:Math.abs(rollingRim))
  wheel.brakeHeat=wheel.load&&!locked?Math.abs(brakeForce)*brakeSpeed+wheel.spinBrakeHeat:wheel.rotorLoss
  // Launch telemetry also needs the delivered wheel force on combustion
  // cars without an electrical energy model.
  wheel.shaftForce=locked?0:shaftForce
  if(sim.energy){
    wheel.signedSpeed=Math.sign(rolling)*brakeSpeed
    wheel.shaftPower=Math.max(0,wheel.shaftForce*rolling,wheel.shaftForce*rimSpeed)
    wheel.recoverable=recoverableBrakeWork(wheel,locked,landing&&landingMotion.crossed,rollingRim,rolling,service,brakeSpeed,longitudinal)
  }
}

function wearMultiplier(temperature,optimum){
  return 1+clamp((temperature-optimum-4)/45,0,1.7)**2
}

export function tyreWork(sim,wheel,dt,speed,slipWork,dragWork,lateral=wheel.forceLat){
  const {settings,setup}=sim
  const displaced=displacedDrag(sim,wheel)
  const flexWork=displaced>0?dragWork*(1-displaced/rollingResistance(sim,wheel)):dragWork
  wheel.tyreHeat=slipWork*0.383+flexWork*0.407
  const shear=wheel.side*lateral/Math.max(wheel.staticLoad*0.25,wheel.load)
  const patchRatio=wheel.load>0?clamp(contactPressure(wheel,wheel.carcassPressureKPa)/contactPressure(wheel),0.8,1.25):1
  wheel.shoulderBias=wheel.load>0?clamp((0.41*shear-5.2*wheel.camber)*patchRatio,-0.75,0.75):0
  if(wheel.load>0&&(wheel.looseShare>0||wheel.dirt>0)){
    const loose=sim.path.track.city?0:wheel.looseShare
    const pickup=Math.max(0,loose-0.54*(wheel.gravelShare??0))/(settings.wet?3.9:6.1)
    const shedding=(1-loose)*(1+wheel.slip*1.65)/(settings.wet?48:33)
    const rate=pickup+shedding
    const travelSpeed=Math.max(speed,Math.abs(wheel.overspeed))
    wheel.dirt+=(pickup/rate-wheel.dirt)*(1-Math.exp(-rate*travelSpeed*dt))
    if(!loose&&wheel.dirt<0.0001)wheel.dirt=0
  }
  if(settings.wear!==false&&wheel.load>0){
    const abrasion=1+wheel.curbShare*0.42+wheel.paverShare*0.28+wheel.looseShare*(sim.path.track.city?0.19:-0.39)+(wheel.gravelShare??0)*0.52+wheel.runoffShare*0.65+wheel.redZoneShare*1.35
    const scrub=slipWork*(1+wheel.slip*0.64)/wheel.workLife
    const rollingWear=speed*wheel.load/wheel.staticLoad/(setup.competition?795000:1980000)
    const flexWear=wheel.pressureLoss?Math.min(flexWork,speed*wheel.load*deflationDrag(wheel))*0.24/wheel.workLife:0
    const increment=((scrub+rollingWear)*abrasion+flexWear)*dt
    const spread=(wheel.innerTemp-wheel.outerTemp)*0.5
    wheel.innerWear=clamp(wheel.innerWear+increment*(1+wheel.shoulderBias)*wearMultiplier(wheel.temperature+spread,setup.optimum))
    wheel.outerWear=clamp(wheel.outerWear+increment*(1-wheel.shoulderBias)*wearMultiplier(wheel.temperature-spread,setup.optimum))
    wheel.wear=(wheel.innerWear+wheel.outerWear)*0.5
  }
}

export function heat(sim,dt,wheel){
  if(!(dt>0&&Number.isFinite(dt))){
    // Preserve the old pressure/contact refresh used by setup and reset
    // callers while keeping thermal reservoirs unchanged on an invalid step.
    footprint(wheel)
    return
  }
  const ambient=sim.setup.roadTemperature,speed=wheel.rollingSpeed
  const {settings}=sim
  const spray=settings.wet?clamp(wheel.load/wheel.staticLoad)*clamp(wheel.water/0.55,0,1.6):0
  const hubSpeed=wheelTravelSpeed(sim,wheel)
  const travelAir=windy(sim.windLoad)?wheelTravelSpeed(sim,wheel,sim.windLoad):hubSpeed
  const airSpeed=tyreAirSpeed(sim,wheel,hubSpeed,travelAir)
  const conductance=15+airSpeed*0.53*(sim.setup.densityRatio??1)+speed*0.51*spray
  const previous=wheel.temperature,disc=wheel.brakeTemp
  const conduction=brakeCooling(sim,dt,wheel,spray,hubSpeed,travelAir,wheel.rotorMeanSpeed)
  wheel.rotorMeanSpeed=null
  wheel.temperature=advanceTyreTemperature(previous,ambient,wheel.tyreHeat,conductance,dt,conduction)
  const spread=shoulderSpread(wheel)
  const diffusion=0.034+speed*(0.00029+0.00032*spray)
  const limit=Math.min(wheel.temperature-ambient,158-wheel.temperature)
  const bias=advanceShoulderSpread(spread,wheel.tyreHeat*wheel.shoulderBias/10400,diffusion,dt,limit)
  wheel.innerTemp=wheel.temperature+bias;wheel.outerTemp=wheel.temperature-bias
  wheel.gasTemp=advanceTyreGasTemperature(wheel.gasTemp,ambient,previous,wheel.temperature,
    disc,wheel.brakeTemp,dt,sim.setup.competition?27:39)
  if(wheel.leakRate){
    const excess=wheel.charge-wheel.atmosphereKPa/(wheel.gasTemp+273.15)
    const flex=1+0.4*clamp(speed/42)*clamp(wheel.load/wheel.staticLoad)
    const escape=-Math.expm1(-wheel.leakRate*flex*dt)
    wheel.lostCharge+=Math.max(0,0.84*excess-wheel.lostCharge)*escape
  }
  footprint(wheel)
}

function axleSlip(left,right){
  return Math.abs(left.slipAngle*left.load+right.slipAngle*right.load)/Math.max(1,left.load+right.load)
}

function rearBrakeRelief(sim,brake,hand){
  if(!sim.settings.stability||hand||brake<=0.15||sim.speed<=4)return 0
  const [frontLeft,frontRight,rearLeft,rearRight]=sim.wheels
  const front=axleSlip(frontLeft,frontRight),rear=axleSlip(rearLeft,rearRight)
  const support=clamp(Math.min((frontLeft.load+frontRight.load)/frontLeft.staticLoad,(rearLeft.load+rearRight.load)/rearLeft.staticLoad))
  const imbalance=clamp((rear-front-0.012)/0.07)
  const turn=clamp((Math.abs(sim.steer)-0.012)/0.04)
  const authority=clamp((sim.speed-4)/8)*clamp((brake-0.15)/0.45)*turn
  return 0.32*authority*support*imbalance*imbalance*(3-2*imbalance)
}

function brakeImbalance(sim,left,right,pressure,serviceShare){
  const support=clamp((Math.min(left.load/left.staticLoad,right.load/right.staticLoad)-0.15)/0.2)
  if(!support)return 0
  const {brakes}=sim.setup
  const leftLimit=left.capacity*brakeGrip(sim,left,pressure)*Math.sqrt(0.987)
  const rightLimit=right.capacity*brakeGrip(sim,right,pressure)*Math.sqrt(0.987)
  const leftBrake=Math.min(leftLimit,blendedBrake(pressure,serviceShare,brakeCapacity(brakes,left)))
  const rightBrake=Math.min(rightLimit,blendedBrake(pressure,serviceShare,brakeCapacity(brakes,right)))
  const resistance=right.load*rollingResistance(sim,right)-left.load*rollingResistance(sim,left)
  const difference=rightBrake-leftBrake+resistance
  return support*support*(3-2*support)*clamp(difference/Math.max(1,difference>0?rightBrake:leftBrake),-1,1)
}

export function driveSplit(setup,leftWheel,rightWheel,coasting=false){
  if(setup.axleDiff){
    const {front,rear,coast,preload,active}=setup.axleDiff
    const lock=leftWheel.front?front:rear
    const bias=0.5*(coasting?Math.min(coast,lock):lock)
    const capacity=leftWheel.capacity+rightWheel.capacity
    if(!capacity)return 0.5
    const load=(leftWheel.capacity-rightWheel.capacity)/capacity
    const speed=Math.abs((leftWheel.hubSpeed??0)+(rightWheel.hubSpeed??0))*0.5
    const excess=coasting?0:drivenSlip(rightWheel)-drivenSlip(leftWheel)
    const response=(active?2.2:3.6)+speed*0.094
    return 0.5+bias*(preload*load+(1-Math.abs(load))*Math.tanh(excess/response))
  }
  if(!leftWheel.front&&(setup.gearbox==='mp4'||setup.gearbox==='lotus')){
    const difference=Math.abs(rightWheel.overspeed)-Math.abs(leftWheel.overspeed)
    const locking=setup.gearbox==='mp4'?0.24:0.19
    const load=(leftWheel.capacity-rightWheel.capacity)/(leftWheel.capacity+rightWheel.capacity||1)
    return 0.5+clamp(0.15*load+locking*Math.tanh(difference/4),-locking,locking)
  }
  const preload=setup.gt3?0.67:setup.competition?0.6:0.38
  const leftShare=leftWheel.capacity/(leftWheel.capacity+rightWheel.capacity||1)
  return 0.5+clamp((leftShare-0.5)*preload,-0.294,0.294)
}

function parkingRange(sim,wheel,hand){
  const along=1/sim.setup.longitudinalGrip**2,across=1/sim.setup.lateralGrip**2
  const sine=Math.sin(wheel.steer),cosine=Math.cos(wheel.steer)
  const scale=cosine*cosine*along+sine*sine*across
  const centre=wheel.forceLat*sine*cosine*(across-along)/scale
  const capacity=wheel.capacity*(wheel.handLocked?0.976:1)
  const reserve=capacity*capacity-wheel.forceLat**2*along*across/scale
  const radius=Math.sqrt(Math.max(0,reserve/scale))
  const lower=centre-radius,upper=centre+radius
  if(wheel.handLocked)return [lower,upper]
  const parking=parkingForce(sim,wheel,hand)/cosine
  return [clamp(wheel.forceLong-parking,lower,upper),clamp(wheel.forceLong+parking,lower,upper)]
}

function parkingContact(setup,wheel,forward,side){
  const sine=Math.sin(wheel.steer),cosine=Math.cos(wheel.steer)
  const along=(forward*cosine+side*sine)/setup.longitudinalGrip
  const across=(side*cosine-forward*sine)/setup.lateralGrip
  return Math.hypot(along,across)<=wheel.capacity*(wheel.handLocked?0.976:1)+1e-8
}

function parkedCornerGrip(sim,point,grade,hand){
  const {car,setup,wheels}=sim
  const [frontLeft,frontRight,rearLeft,rearRight]=wheels
  const incline=sim.yaw-point.yaw
  const sine=Math.sin(incline),cosine=Math.cos(incline)
  const projection=1/Math.sqrt(1+point.bank**2)-1
  const bank=sim.crossSlope?(sim.normalGravity*sim.crossSlope+projection*0.034*gravity*grade*cosine*sine)/
    (1+projection*(1+0.034*sine*sine)):gravity*point.bank
  const forward=car.mass*1.034*(gravity*grade*cosine-bank*sine)
  const side=-car.mass*(bank*cosine+gravity*grade*sine)
  const frontSide=side*setup.frontShare*0.5,rearSide=side*(1-setup.frontShare)*0.5
  const leftFront=frontLeft.forceLong+(frontLeft.forceLat-frontSide)*Math.tan(frontLeft.steer)
  const rightFront=frontRight.forceLong+(frontRight.forceLat-frontSide)*Math.tan(frontRight.steer)
  if(!parkingContact(setup,frontLeft,leftFront,frontSide)||!parkingContact(setup,frontRight,rightFront,frontSide))return false
  const rear=forward-leftFront-rightFront
  const frontMoment=leftFront*frontLeft.offset+rightFront*frontRight.offset
  const leftRear=(frontMoment+rear*rearRight.offset)/(rearRight.offset-rearLeft.offset)
  const rightRear=rear-leftRear
  for(let index=2;index<4;index++){
    const wheel=wheels[index],force=index===2?leftRear:rightRear
    if(!parkingContact(setup,wheel,force,rearSide))return false
    const reaction=(force-wheel.forceLong)*Math.cos(wheel.steer)+(rearSide-wheel.forceLat)*Math.sin(wheel.steer)
    if(!wheel.handLocked&&Math.abs(reaction)>parkingForce(sim,wheel,hand))return false
  }
  frontLeft.forceLong=leftFront;frontRight.forceLong=rightFront
  rearLeft.forceLong=leftRear;rearRight.forceLong=rightRear
  frontLeft.forceLat=frontRight.forceLat=frontSide
  rearLeft.forceLat=rearRight.forceLat=rearSide
  return true
}

function parkedRearGrip(sim,point,grade,hand){
  const {car,wheels}=sim
  const [frontLeft,frontRight,rearLeft,rearRight]=wheels
  if(!rearLeft.load&&!rearRight.load||Math.abs(rearLeft.rimSpeed)+Math.abs(rearRight.rimSpeed)>1e-5)return
  if((point.bank||sim.steer||sim.yaw!==point.yaw)&&parkedCornerGrip(sim,point,grade,hand))return
  const incline=sim.yaw-point.yaw
  const slope=grade*Math.cos(incline)-point.bank*Math.sin(incline)
  const reaction=gravity*car.mass*1.034*slope-frontLeft.forceLong-frontRight.forceLong
  const [leftMin,leftMax]=parkingRange(sim,rearLeft,hand)
  const [rightMin,rightMax]=parkingRange(sim,rearRight,hand)
  const total=clamp(reaction,leftMin+rightMin,leftMax+rightMax)
  const frontMoment=frontLeft.forceLong*frontLeft.offset+frontRight.forceLong*frontRight.offset
  const left=(frontMoment+total*rearRight.offset)/(rearRight.offset-rearLeft.offset)
  rearLeft.forceLong=clamp(left,Math.max(leftMin,total-rightMax),Math.min(leftMax,total-rightMin))
  rearRight.forceLong=total-rearLeft.forceLong
}

export function contactPatch(sim,dt,point,force,brake,hand=0,grade=sim.side?slopeAt(sim.path,sim.progress/sim.path.step,sim.side):point.grade,stepAir){
  const {car,setup}=sim,{wheels}=setup
  const damage=condition(sim)
  const air=stepAir!==undefined?stepAir:sim.wind?raceAir(sim.windLoad??={},sim.wind,sim.clock,sim.yaw,sim.speed,
    shelter(sim.path.track,sim.progress,sim.side),sim.car):null
  const pressure=air?air.pressure:0.612*sim.speed*sim.speed
  straightLineTrim(sim,dt,Math.max(hand,brake))
  const area=dragArea(setup,sim)
  aeroLoads(sim,sim,pressure)
  const support=wheelLoads(sim,dt,point,sim.downforce,sim.frontAero,grade)
  const drivenFront=sim.energy?.frontSplit??frontDrive(sim)
  bodyMotion(sim,car,setup)
  advanceCamber(setup,wheels,sim.speed,dt)
  const normal=car.mass*sim.normalGravity+sim.downforce
  const frontShare=support?(wheels[0].load+wheels[1].load)/support:setup.frontShare
  const bias=clamp(frontShare+0.015+(setup.brakeOffset??0),0.362,0.782)
  sim.brakeBias=bias
  const drying=discDrying(sim,dt,brake>0||hand>0||(sim.energy?.coast??0)>Math.max(0,force))
  const serviceDemand=normal*car.grip*setup.longitudinalGrip*setup.brakingGrip*brake*1.09+drying
  const lift=(sim.energy?.coast??0)*(1-brake)
  const overlap=sim.speed>0?Math.min(lift,Math.max(0,force)):0
  const braking=serviceDemand+(lift-overlap)
  const serviceShare=braking?serviceDemand/braking:0
  const drag=(air?Math.abs(air.dragPressure):pressure)*area*(1-0.28*sim.draft)
  sim.airDamageDrag=drag*dragPenalty(damage)
  if(sim.settings.race){
    const sample=sim.draftSample??={}
    sample.draft=sim.draft
    sample.watts=draftPower(sim.speed,air?air.dragPressure:pressure,area,sim.draft,sim.airDamageDrag)
  }
  const windSide=air?air.sideForce*setup.densityRatio:0
  let forward=-(drag+sim.airDamageDrag)*Math.sign(air?air.dragPressure:sim.speed),right=windSide,moment=windSide*car.base*.06
  sim.slip=0;sim.abs=false;sim.tc=false;sim.brakeLocked=false
  sim.steeringTorque=0;sim.steeringPull=0
  if(sim.energy?.type==='EV')distributePower(sim,force-overlap)
  const sideslip=Math.atan2(sim.lat,Math.max(5,Math.abs(sim.speed)))
  const yawError=sim.yawRate-sim.speed*sim.steerCurve-1.6*sideslip
  const authority=sim.settings.stability&&!hand?clamp(1-Math.abs(sim.steer)*30)*clamp((brake-0.2)*2)*clamp(sim.speed/3):0
  const correction=authority*clamp(yawError*40,-1,1)
  const coast=clamp(1-sim.throttle/0.12)
  const anticipation=authority*0.68*coast*coast*(3-2*coast)
  const rearRelief=rearBrakeRelief(sim,brake,hand)
  const rearEngagement=rearCoupling(setup,hand)
  for(let axle=0;axle<2;axle++){
    const leftWheel=wheels[2*axle],rightWheel=wheels[2*axle+1]
    const requested=force*(axle?(1-drivenFront)*rearEngagement:drivenFront)
    let split=driveSplit(setup,leftWheel,rightWheel,requested*sim.speed<0)
    if(setup.rallyDiff?.active){
      const previous=leftWheel.diffShare??0.5
      if(requested*sim.speed>=0&&requested&&leftWheel.load&&rightWheel.load&&!hand){
        split=previous+(split-previous)*(-Math.expm1(-dt/0.02))
      }
      leftWheel.diffShare=split
    }
    const brakeLoad=braking*(axle?1-bias:bias)*0.5
    const imbalance=anticipation?brakeImbalance(sim,leftWheel,rightWheel,brakeLoad,serviceShare):0
    const release=clamp(correction*(axle?0.47:0.16)+anticipation*imbalance,-0.72,0.72)
    const relief=axle?rearRelief:0
    wheelForces(sim,dt,leftWheel,sim.energy?.traction?.[2*axle]??requested*split,brakeLoad,hand,relief+(1-relief)*Math.max(0,-release),serviceShare,split)
    wheelForces(sim,dt,rightWheel,sim.energy?.traction?.[2*axle+1]??requested*(1-split),brakeLoad,hand,relief+(1-relief)*Math.max(0,release),serviceShare,1-split)
  }
  if(hand&&Math.abs(sim.speed)+Math.abs(sim.lat)+Math.abs(sim.yawRate)<1e-5)parkedRearGrip(sim,point,grade,hand)
  const moving=clamp((Math.abs(sim.speed)-0.3)/2.5)
  sim.steeringTorque*=moving/setup.steeringRatio
  sim.steeringPull=clamp(moving*sim.steeringPull/(0.08*wheels[0].staticLoad),-1,1)
  if(sim.energy)accountPower(sim,dt,rearEngagement)
  for(const wheel of wheels){
    heat(sim,dt,wheel)
    forward+=wheel.forceLong;right+=wheel.forceLat
    moment+=wheel.forceLat*wheel.arm-wheel.forceLong*wheel.offset
    sim.slip=Math.max(sim.slip,wheel.slip);sim.abs||=wheel.abs;sim.tc||=wheel.tc;sim.brakeLocked||=wheel.brakeLocked
  }
  const incline=sim.yaw-point.yaw
  const cosine=Math.cos(incline),sine=Math.sin(incline)
  const across=(right*cosine+forward*sine)/car.mass
  const bank=sim.crossSlope?sim.normalGravity*sim.crossSlope+across*(1/Math.sqrt(1+point.bank**2)-1):gravity*point.bank
  sim.accel=forward/(car.mass*1.034)-gravity*grade*cosine+bank*sine
  sim.lateral=right/car.mass+bank*cosine+gravity*grade*sine
  sim.longTransfer+=(forward/car.mass-sim.longTransfer)*(1-Math.exp(-dt*setup.response))
  sim.sideTransfer+=(right/car.mass-sim.sideTransfer)*(1-Math.exp(-dt*setup.response))
  sim.yawRate+=moment*dt/setup.inertia
  const control=sim.settings.stability&&!hand?clamp((Math.abs(sideslip)-0.029)*8)*clamp(support/normal):0
  sim.yawRate+=control*clamp(sideslip,-0.35,0.35)*dt*12*Math.sign(sim.speed)
  sim.yawRate*=Math.exp(-dt*(0.214+control*3.54))
}
