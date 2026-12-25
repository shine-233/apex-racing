import {brakeHeatLevel,brakeTemperature,coldBrake,discFilm,drivingAlerts,flatSpotLevel,hydroLevel,hydroText,percentText,pressureBar,tyreWearLevel} from './dashboard.js'
import {brakeCapacity} from './brakes.js'
import {get} from './controls.js'

const wheelNames=['左前','右前','左后','右后']
const brakeClasses=['','brakeWarm','brakeHot']
const brakeWarnings=['','制动热衰减','制动热衰减严重']
const telemetryPanels=new WeakMap()
function wheelCorner(wheel,index){
  const corner=Number.isInteger(wheel?.corner)?wheel.corner:(wheel?.front==null||wheel?.side==null?index:(wheel.front?0:2)+(wheel.side<0?0:1))
  return Number.isInteger(corner)&&corner>=0&&corner<4?corner:-1
}
function wheelSlots(sim){
  const slots=Array(4)
  if(!Array.isArray(sim?.wheels))return slots
  for(const [index,wheel] of sim.wheels.entries()){
    if(!wheel||typeof wheel!=='object')continue
    const corner=wheelCorner(wheel,index)
    if(corner>=0&&!slots[corner])slots[corner]=wheel
  }
  return slots
}
function telemetryReset(sim,heat){
  const previous=telemetryPanels.get(heat),clock=Number.isFinite(sim?.clock)?sim.clock:undefined
  const changed=!previous||previous.sim!==sim||previous.player!==sim?.player||previous.car!==sim?.car||
    previous.setup!==sim?.setup||previous.path!==sim?.path||previous.serial!==sim?.resetSerial||
    previous.clock!==undefined&&clock!==undefined&&clock<previous.clock
  telemetryPanels.set(heat,{sim,player:sim?.player,car:sim?.car,setup:sim?.setup,path:sim?.path,serial:sim?.resetSerial,clock})
  return changed
}
function heatNodes(heat){
  if(heat.children.length===5&&heat.firstElementChild?.tagName==='SPAN'&&
    [...heat.children].slice(1).every(node=>node.tagName==='B'&&node.querySelector('strong,small'))){
    return [...heat.children].slice(1)
  }
  heat.replaceChildren()
  heat.append(document.createElement('span'))
  for(const name of wheelNames){
    const wheel=document.createElement('b'),pressure=document.createElement('strong'),reading=document.createElement('small'),brake=document.createElement('em')
    wheel.append(document.createTextNode(name+' '),pressure,reading)
    reading.append(document.createTextNode('— / '),brake)
    heat.append(wheel)
  }
  return [...heat.children].slice(1)
}
function clearHeatNode(node,index){
  if(!node)return
  const name=wheelNames[index],pressure=node.querySelector('strong'),reading=node.querySelector('small'),brake=node.querySelector('em')
  if(node.firstChild)node.firstChild.data=name+' '
  if(pressure)pressure.textContent='—'
  if(reading?.firstChild)reading.firstChild.data='— / '
  if(brake)brake.textContent='—'
  node.title=''
  node.className=''
  node.style.borderColor=''
  if(pressure)pressure.style.textDecoration=''
}
function brakeWarning(sim,wheel,level){
  if(level&&Number.isFinite(wheel?.brakeTemp)&&wheel.brakeTemp<=sim.setup?.brakes?.fade)return level===2?'制动盘已降温，热衰减仍严重':'制动盘已降温，制动力尚未恢复'
  return brakeWarnings[level]
}
function affectedWheels(corners){
  const front=corners[0]&&corners[1],rear=corners[2]&&corners[3]
  if(front&&rear)return '四轮'
  if(!front&&!rear){
    if(corners[0]&&corners[2])return '左侧两轮'
    if(corners[1]&&corners[3])return '右侧两轮'
  }
  const names=[]
  if(front)names.push('前轮')
  else if(corners[0]||corners[1])names.push(wheelNames[corners[0]?0:1])
  if(rear)names.push('后轮')
  else if(corners[2]||corners[3])names.push(wheelNames[corners[2]?2:3])
  return names.join('、')
}
function pressureWarning(alerts,corner){
  return alerts.find(alert=>(alert.word==='LOSS'||alert.word==='LEAK')&&alert.corners[corner])
}
export function wheelTreadReview(sim,settings,wheel,urgent,readings){
  if(settings.wear===false||sim.settings?.wear===false)return
  const wear=tyreWearLevel(wheel.wear)
  if(wear===2)urgent.push('胎面磨耗达到模拟上限 100%')
  else if(wear===1)readings.push('胎面磨耗偏高 '+Math.min(99.9,wheel.wear*100).toFixed(1)+'%')
  const flat=flatSpotLevel(sim,wheel)
  if(flat)readings.push('轮胎平斑 '+flat+'%（仪表平斑指数）')
}
export function wheelReview(sim,settings){
  const wheels=wheelSlots(sim)
  if(!wheels.some(Boolean))return
  const alerts=drivingAlerts(sim,false)
  const lowPressure=alerts.find(alert=>alert.word==='TP')
  const rim=alerts.find(alert=>alert.word==='RIM')
  const severeCorners=[]
  const details=document.createElement('details'),summary=document.createElement('summary')
  details.append(summary)
  let count=0
  for(const [corner,name] of wheelNames.entries()){
    const wheel=wheels[corner]
    if(!wheel)continue
    const pressure=pressureWarning(alerts,corner),level=brakeHeatLevel(sim,wheel.brakeTemp,wheel)
    const urgent=[],readings=[]
    const withPressure=reason=>Number.isFinite(wheel.pressureKPa)?`${reason} ${pressureBar(wheel)} bar`:reason
    if(pressure?.word==='LOSS')urgent.push(withPressure(wheel.leakRate>0?'失压且仍在漏气':'失压'))
    const brakeIssues=[]
    if(level)brakeIssues.push(brakeWarning(sim,wheel,level))
    if(coldBrake(sim,wheel.brakeTemp))brakeIssues.push('制动盘温度偏低')
    if(discFilm(sim,wheel))brakeIssues.push('制动盘有水膜')
    if(brakeIssues.length){
      const remaining=sim.setup?.brakes?percentText(brakeCapacity(sim.setup.brakes,wheel)):'–'
      const faults=level===2?urgent:readings
      faults.push(`${brakeIssues.join('、')} ${brakeTemperature(sim,wheel.brakeTemp)} °C　本轮制动效能 ${remaining}`)
    }
    if(pressure?.word==='LEAK'){
      if(pressure.severe&&pressure.corners[corner]===pressure.tint)urgent.push(withPressure('漏气且胎压偏低'))
      else readings.push(withPressure('漏气'))
    }
    if(rim?.corners[corner]){
      if(rim.severe&&rim.corners[corner]===rim.tint)urgent.push('轮圈严重受损')
      else readings.push('轮圈受损')
    }
    if(lowPressure?.corners[corner])readings.push(withPressure('胎压监测提示低压'))
    const water=hydroLevel(sim,wheel)
    if(water)readings.push(`${water===2?'明显水滑':'水滑'}　湿地抓地力额外下降 ${hydroText(wheel)}`)
    wheelTreadReview(sim,settings,wheel,urgent,readings)
    if(!urgent.length&&!readings.length)continue
    if(urgent.length)severeCorners[corner]=true
    const row=document.createElement('p')
    row.textContent=name+'　'+urgent.concat(readings).join('　·　')
    details.append(row);count++
  }
  summary.textContent=`轮胎、轮圈与制动告警　${count} 个车轮`
  if(severeCorners.length)summary.textContent+=`　严重告警：${affectedWheels(severeCorners)}`
  if(!count)return
  if(settings.damage&&sim.damage?.total){
    const parts=[['front','车头'],['rear','车尾'],['left','左侧'],['right','右侧']]
      .filter(([field])=>sim.damage[field]>0)
      .map(([field,name])=>`${name} ${Math.round(sim.damage[field]*100)||'<1'}%`)
    if(parts.length){
      const body=document.createElement('p')
      body.textContent='车身分区损伤　'+parts.join('　·　')
      details.append(body)
    }
  }
  const legend=document.createElement('p')
  legend.textContent='胎压下划线表示低压，制动温度下划线表示热衰减，轮位「!」表示轮圈受损。「+N 项」表示还有 N 项告警，「严重 +N」只计算未显示的严重告警。同类同级告警合并计数，此处按车轮列出。'
  details.append(legend)
  return details
}
function updateDamage(sim,settings,alerts,damagePanel){
  const damage=settings.damage&&sim.damage
  const warnings=[],secondary=[]
  const issues=[]
  const addWarning=(list,corners,issue,perWheel=true)=>{
    const wheels=affectedWheels(corners)
    if(!wheels)return
    list.push(wheels+issue)
    if(settings.heat&&perWheel)corners.forEach((active,corner)=>{
      if(!active)return
      issues[corner]??=[]
      issues[corner].push(issue)
    })
  }
  for(const {word,corners,severe,tint} of alerts){
    if(severe){
      const urgent=corners.map(color=>color===tint)
      if(word==='LOSS')addWarning(warnings,urgent,'失压')
      if(word==='LEAK')addWarning(warnings,urgent,'漏气且低压')
      if(word==='RIM')addWarning(warnings,urgent,'轮圈严重受损')
      if(word==='FADE')addWarning(warnings,urgent,brakeWarnings[2],false)
    }
    const mild=severe?corners.map(color=>color&&color!==tint):corners
    if(word==='LEAK')addWarning(secondary,mild,'漏气')
    if(word==='RIM')addWarning(secondary,mild,'轮圈受损')
    if(word==='FADE')addWarning(secondary,mild,brakeWarnings[1],false)
    if(word==='TP')addWarning(secondary,mild,'胎压偏低')
    if(word==='AQUA')addWarning(secondary,mild,'水滑')
  }
  const severeCount=warnings.length
  warnings.push(...secondary)
  const total=damage?.total?`车损 ${Math.ceil(damage.total*100)}%`:''
  const parts=total?[['front','前'],['rear','后'],['left','左'],['right','右']].filter(([field])=>damage[field]>0).map(([field,name])=>name+(Math.round(damage[field]*100)||'<1')).join('　'):''
  const body=[total,parts].filter(Boolean).join('　')
  const lines=warnings.slice(0,2)
  if(lines.length===2){
    if(total)lines[0]+='　'+total
    if(severeCount>2)lines[1]+=`　严重 +${severeCount-2}`
    else if(warnings.length>2)lines[1]+=`　+${warnings.length-2} 项`
  }else if(body)lines.push(body)
  const message=lines.join('\n')
  if(damagePanel.textContent!==message)damagePanel.textContent=message
  const detail=[...warnings,body].filter(Boolean).join('\n')
  if(damagePanel.title!==detail)damagePanel.title=detail
  if(!damagePanel.hasAttribute('role'))damagePanel.setAttribute('role','note')
  const hiddenParts=warnings.length>=2&&parts?'车身分区损伤 '+parts:''
  const hiddenAlerts=warnings.length>2?'另有'+(warnings.length-2)+'项告警，'+warnings.slice(2).join('、')+'。暂停后可展开逐轮告警。':''
  const accessible=hiddenAlerts+hiddenParts
  if(accessible){
    if(damagePanel.getAttribute('aria-description')!==accessible)damagePanel.setAttribute('aria-description',accessible)
  }else if(damagePanel.hasAttribute('aria-description'))damagePanel.removeAttribute('aria-description')
  return issues
}

export function wheelTelemetry(sim,settings,touch){
  const wheels=wheelSlots(sim),alerts=wheels.some(Boolean)?drivingAlerts(sim):[],damagePanel=get('damage')
  let issues
  if(alerts.length||settings.damage&&sim.damage?.total){
    issues=updateDamage(sim,settings,alerts,damagePanel)
  }else{
    if(damagePanel.textContent)damagePanel.textContent=''
    if(damagePanel.title)damagePanel.title=''
    if(!damagePanel.hasAttribute('role'))damagePanel.setAttribute('role','note')
    if(damagePanel.hasAttribute('aria-description'))damagePanel.removeAttribute('aria-description')
    if(settings.heat)issues=[]
  }
  const heat=get('heat')
  const reset=telemetryReset(sim,heat)
  const heatName='胎压与温度，包括胎温、制动温度'+(settings.wear?'与磨耗':'')
  const expanded=String(!!settings.heat)
  if(heat.getAttribute('aria-label')!==heatName)heat.setAttribute('aria-label',heatName)
  if(heat.getAttribute('aria-expanded')!==expanded)heat.setAttribute('aria-expanded',expanded)
  const heatHelp=settings.heat?'胎压下划线表示低压，制动温度下划线表示热衰减，轮位叹号表示轮圈受损。暂停后可按轮查看告警。':'展开后按轮查看数值。'
  const heatTitle=heatName+(touch?'':'　T')+'。'+heatHelp
  if(heat.title!==heatTitle)heat.title=heatTitle
  let accessibleHeat=heatHelp
  if(settings.heat){
    issues??=[]
    const readingsByWheel=[]
    const lowPressure=alerts.find(alert=>alert.word==='TP'),rim=alerts.find(alert=>alert.word==='RIM')
    const nodes=heatNodes(heat)
    if(reset)nodes.forEach(clearHeatNode)
    const heading='胎压 bar　·　胎温 / 刹车 °C'+(settings.wear?'　·　磨耗':'')
    if(heat.firstElementChild.textContent!==heading)heat.firstElementChild.textContent=heading
    const missing=[]
    nodes.forEach((node,corner)=>{
      const wheel=wheels[corner]
      if(!wheel){clearHeatNode(node,corner);missing.push(wheelNames[corner]);return}
      const delta=Number.isFinite(wheel.temperature)&&Number.isFinite(sim.setup?.optimum)?wheel.temperature-sim.setup.optimum:undefined
      const pressure=pressureBar(wheel)
      const readings=node.querySelector('small'),brake=readings?.querySelector('em')
      const tyreTemp=Number.isFinite(wheel.temperature)?Math.round(wheel.temperature):'–',brakeText=brakeTemperature(sim,wheel.brakeTemp)
      const tyreText=`${tyreTemp} / `,wearText=settings.wear?`　${((wheel.wear??0)*100).toFixed(1)}%`:''
      const level=brakeHeatLevel(sim,wheel.brakeTemp,wheel)
      const warning=brakeWarning(sim,wheel,level)
      const pressureNode=node.querySelector('strong')
      if(pressureNode&&pressureNode.textContent!==pressure)pressureNode.textContent=pressure
      if(readings?.firstChild&&readings.firstChild.data!==tyreText)readings.firstChild.data=tyreText
      if(brake&&brake.textContent!==brakeText)brake.textContent=brakeText
      if(brake&&brake.className!==brakeClasses[level])brake.className=brakeClasses[level]
      if(brake&&brake.title!==warning)brake.title=warning
      if(readings?.lastChild&&readings.lastChild.data!==wearText)readings.lastChild.data=wearText
      const fault=pressureWarning(alerts,corner)
      const low=lowPressure?.corners[corner]||fault?.word==='LEAK'&&fault.severe&&fault.corners[corner]===fault.tint
      const rimTint=rim?.corners[corner]
      const label=wheelNames[corner]+(rimTint?'!':' ')
      if(node.firstChild.data!==label)node.firstChild.data=label
      if(warning){
        issues[corner]??=[]
        if(level===2)issues[corner].unshift(warning)
        else issues[corner].push(warning)
      }
      const title=issues[corner]?wheelNames[corner]+'　'+issues[corner].join('　·　'):''
      if(node.title!==title)node.title=title
      readingsByWheel[corner]=`${title||wheelNames[corner]}，胎压 ${pressure} bar，胎温 ${tyreTemp} °C，制动温度 ${brakeText} °C${wearText?'，磨耗'+wearText:''}`
      node.classList.toggle('leak',!!fault)
      const pressureStyle=pressureNode?.style
      if(low&&pressureStyle&&!pressureStyle.textDecoration)pressureStyle.textDecoration='underline #ffbe41'
      else if(!low&&pressureStyle&&pressureStyle.textDecoration)pressureStyle.textDecoration=''
      node.style.borderColor=delta===undefined?'':delta>18?'#ff603c':delta< -10?'#66c6ff':'#50eba5'
    })
    accessibleHeat+=readingsByWheel.filter(Boolean).join('。')
    if(missing.length)accessibleHeat+='。'+missing.join('、')+'车轮遥测暂不可用，等待新数据。'
  }else{
    const caption=touch?'胎压与温度':'胎压与温度　T'
    if(heat.textContent!==caption)heat.textContent=caption
  }
  if(heat.getAttribute('aria-description')!==accessibleHeat)heat.setAttribute('aria-description',accessibleHeat)
}
