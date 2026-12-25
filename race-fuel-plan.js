import {eventLaps} from './race-format.js'
import {normalizeRaceWind} from './race-wind.js'

// Session measurements only. Never import a lap from a different car,
// circuit layout or surface. Changing the event length reuses per-lap data.
const samples=new Map()
function key(car,track,settings){
  if(car?.id==null||track?.id==null||!Number.isFinite(track.length)||track.length<=0)return
  return JSON.stringify([car.id,track.recordId??track.id,track.length,!!settings.wet,normalizeRaceWind(settings.raceWind)])
}
export function rememberFuelLap(sim,litres){
  if(!sim.settings?.race||sim.lastValid===false||sim.fuel?.stalled||!(sim.fuel?.litres>0)||!Number.isFinite(litres)||litres<=0)return
  const id=key(sim.car,sim.path.track,sim.settings)
  if(!id)return
  const laps=samples.get(id)??[]
  if(laps.length===3)laps.shift()
  laps.push(litres)
  samples.set(id,laps)
}
export function fuelPlan(car,track,settings,capacity){
  if(!settings.race||settings.fuelSimulation!==true||!(car.cyl>0)||!(capacity>0)||!Number.isFinite(capacity))return
  const laps=samples.get(key(car,track,settings))
  if(!laps)return
  const perLap=laps.reduce((sum,x)=>sum+x,0)/laps.length
  const count=eventLaps({settings})
  const demand=perLap*count
  const target=demand*1.05+.2
  const percent=Math.max(5,Math.ceil(target/capacity*20-1e-10)*5)
  return {perLap,count,samples:laps.length,demand,target,percent:percent>100?null:percent}
}
export function planText(plan,selectedLitres){
  if(!plan)return '在本页跑完一圈后，可按同车、同赛道、同风况和相同干湿路况的油耗估算发车油量。'
  const {perLap,count,samples,demand,target,percent}=plan
  const basis='最近 '+samples+' 圈平均 '+perLap.toFixed(2)+' L，'+count+' 圈预计用油 '+demand.toFixed(2)+' L。'
  const recommendation=percent===null?'加上预留量已超出油箱容量。':'预留 5% 和 0.2 L 后建议选 '+percent+'%。'
  if(selectedLitres<demand-1e-8)return basis+recommendation+'按当前油量预计缺 '+(Math.ceil((demand-selectedLitres)*100-1e-9)/100).toFixed(2)+' L。'
  if(selectedLitres<target-1e-8)return basis+recommendation+'当前油量不足以覆盖全部预留。'
  return basis+recommendation
}
