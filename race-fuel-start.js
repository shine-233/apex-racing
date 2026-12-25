import {fuelPlan,planText} from './race-fuel-plan.js'
import {playerFuelCapacity} from './vehicle-fuel-capacity.js'

// Percentages are deliberately shared between cars. Litres are recalculated
// for the current car, never copied from a previously selected tank.
const presets=[5,10,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95,100]
export function startingPercent(value){
  if(typeof value==='string')value=Number(value.trim())
  return presets.includes(value)?value:100
}
function adjustable(car,settings){
  return !!(settings.race&&car.cyl>0&&settings.fuelSimulation===true&&!Number.isFinite(settings.fuelOptions?.initial))
}
export function startingFuelOptions(car,settings){
  const options=settings.fuelOptions
  if(!adjustable(car,settings))return options
  return {...options,initial:startingPercent(settings.startFuelPercent)/100}
}
export function startingFuelLabel(car,settings){
  const initial=startingFuelOptions(car,settings)?.initial
  if(!settings.race||!Number.isFinite(initial))return '燃油消耗开'
  return '燃油消耗开 · 发车油量 '+Math.round(Math.min(1,Math.max(0,initial))*100)+'%'
}
function tankSize(car,settings){
  const capacity=settings.fuelOptions?.capacity
  return Number.isFinite(capacity)?Math.min(250,Math.max(1,capacity)):playerFuelCapacity(car)
}
export function startingFuelChoices(car,settings){
  const size=tankSize(car,settings)
  return presets.map(percent=>({percent,label:percent+'% · '+(size*percent/100).toFixed(2).replace(/0$/,'')+' L'}))
}
export function mountStartingFuel(parent,toggle,car,settings,persist,track){
  if(!settings.race||!(car.cyl>0)||Number.isFinite(settings.fuelOptions?.initial))return
  const row=document.createElement('label'),select=document.createElement('select')
  row.className='row'
  select.id='startFuelPercent'
  select.setAttribute('aria-label','竞速发车油量，按本车模拟油箱计算')
  for(const {percent,label} of startingFuelChoices(car,settings))select.add(new Option(label,String(percent)))
  select.value=String(startingPercent(settings.startFuelPercent))
  select.onchange=()=>{
    settings.startFuelPercent=startingPercent(select.value)
    persist()
  }
  row.append('发车油量 · 仅玩家',select)
  const summary=document.createElement('small'),capacity=tankSize(car,settings)
  summary.id='startFuelPlan'
  summary.setAttribute('role','status')
  select.setAttribute('aria-describedby',summary.id)
  const update=()=>{
    select.disabled=row.hidden=summary.hidden=!toggle.checked
    if(summary.hidden)return
    const plan=fuelPlan(car,track,settings,capacity)
    const message=planText(plan,capacity*startingPercent(select.value)/100)
    if(summary.textContent!==message)summary.textContent=message
  }
  parent.addEventListener('change',update)
  parent.addEventListener('input',update)
  update()
  parent.append(row,summary)
}
