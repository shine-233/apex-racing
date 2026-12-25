/** The host persists active settings. Inactive A/B snapshots live separately. */
import {createSetupBank,setupBankPanel,setupDifferences} from './race-setup-bank.js'
const LIMITS = Object.freeze({
  raceLaps:[1,30,1], rivalsCount:[1,9,1], pacePercent:[75,105,1],
  abs:[0,1,1], brakeBias:[-10,10,0.5], tyreFrontKPa:[-25,25,1], tyreRearKPa:[-25,25,1],
  frontCamber:[-1.5,1.5,0.1], rearCamber:[-1.5,1.5,0.1]
})
const LABELS = Object.freeze({
  raceLaps:'比赛圈数', rivalsCount:'对手数量', pacePercent:'AI 节奏', abs:'防抱死制动 ABS',
  brakeBias:'前轴制动偏置', tyreFrontKPa:'前胎压', tyreRearKPa:'后胎压', frontCamber:'前轮外倾', rearCamber:'后轮外倾'
})
const factory={abs:true,brakeBias:0,tyreFrontKPa:0,tyreRearKPa:0,frontCamber:0,rearCamber:0}
const defaults={raceLaps:3,rivalsCount:5,pacePercent:100,...factory}
const setupKeys=Object.keys(factory)
// All offsets refer to the current vehicle's base setup. No event or weather keys here.
const presets=[
  {id:'dry',name:'干地',description:'略降胎压，增加负外倾角。',setup:{...factory,brakeBias:-0.5,tyreFrontKPa:-4,tyreRearKPa:-3,frontCamber:-0.4,rearCamber:-0.2}},
  {id:'wet',name:'湿地',description:'制动稍向前移，提高胎压，减小负外倾角。',setup:{...factory,brakeBias:1,tyreFrontKPa:6,tyreRearKPa:5,frontCamber:0.4,rearCamber:0.3}},
  {id:'endurance',name:'耐力',description:'小幅提高胎压，略减负外倾角。',setup:{...factory,tyreFrontKPa:2,tyreRearKPa:2,frontCamber:0.2,rearCamber:0.1}},
  {id:'factory',name:'恢复原厂',description:'ABS 开启，制动偏置、胎压与外倾调整量归零。',setup:factory}
]
function clampValue(key,value){
  const [min,max,step]=LIMITS[key]
  const n=typeof value==='number'||typeof value==='boolean'||typeof value==='string'&&value.trim()?Number(value):NaN
  if(!Number.isFinite(n))return Number(defaults[key])
  const snapped=Math.round((n-min)/step)*step+min
  return Math.min(max,Math.max(min,Number(snapped.toFixed(3))))
}
function fieldValue(key,raw){
  const n=clampValue(key,raw)
  return key==='abs'?Boolean(n):n
}
export function encodeVehicleSetup(settings,carId){
  const setup=Object.fromEntries(setupKeys.map(key=>[key,fieldValue(key,settings[key])]))
  const packet={version:1,setup}
  if(Number.isSafeInteger(carId)&&carId>=0)packet.carId=carId
  return JSON.stringify(packet)
}
function parseVehicleSetup(text){
  if(typeof text!=='string'||text.length>4096)return null
  try{
    const packet=JSON.parse(text)
    if(packet?.version!==1||!packet.setup||Array.isArray(packet.setup)||Object.keys(packet.setup).length!==setupKeys.length||
      Object.keys(packet).some(key=>!['version','setup','carId'].includes(key))||
      Object.hasOwn(packet,'carId')&&(!Number.isSafeInteger(packet.carId)||packet.carId<0))return null
    const setup={}
    for(const key of setupKeys){
      if(!Object.hasOwn(packet.setup,key))return null
      const raw=packet.setup[key]
      if(key==='abs'?typeof raw!=='boolean':typeof raw!=='number'||!Number.isFinite(raw))return null
      const value=fieldValue(key,raw)
      if(key!=='abs'&&Math.abs(value-raw)>1e-8)return null
      setup[key]=value
    }
    return {carId:packet.carId,setup}
  }catch{return null}
}
export function decodeVehicleSetup(text,expectedCarId){
  const packet=parseVehicleSetup(text)
  if(!packet||Number.isSafeInteger(expectedCarId)&&packet.carId!==undefined&&packet.carId!==expectedCarId)return null
  return packet.setup
}
export function assessVehicleSetupImport(text,vehicleId){
  const packet=parseVehicleSetup(text)
  if(!packet)return {status:'invalid'}
  if(packet.carId!==undefined&&packet.carId!==vehicleId)return {status:'wrong-car',carId:packet.carId}
  return {status:'ready',setup:packet.setup}
}
function displayValue(key,value){
  const n=clampValue(key,value),sign=n>0?'+':''
  if(key==='abs')return n?'开启':'关闭'
  if(key==='brakeBias')return sign+n.toFixed(1)+' 个百分点'
  if(key.endsWith('KPa'))return sign+n+' kPa'
  if(key.endsWith('Camber'))return sign+n.toFixed(1)+'°'
  if(key==='pacePercent')return n+'%'
  return String(n)
}
const bank=createSetupBank(encodeVehicleSetup,decodeVehicleSetup)
export function mountRaceTuning(container,settings={},onChange=()=>{},vehicleId){
  if(!container)throw new TypeError('mountRaceTuning requires a container')
  const root=document.createElement('section')
  root.className='race-tuning'
  root.id='raceTuning'
  root.innerHTML='<h3>比赛设置</h3><p class="race-tuning-help">在车库选择竞速模式后，以下三项生效。</p>'
  const fields=new Map(),values={}
  const undo=document.createElement('button')
  undo.type='button'
  undo.textContent='撤销上次调校'
  undo.disabled=true
  let comparison,previous=null
  const buttons=document.createElement('div'),status=document.createElement('p')
  buttons.className='buttons tuning-presets'
  buttons.setAttribute('role','group')
  buttons.setAttribute('aria-label','调校预设')
  status.className='race-tuning-help'
  status.setAttribute('role','status')
  function updatePreset(){
    const selected=presets.find(p=>Object.entries(p.setup).every(([key,v])=>values[key]===v))
    for(const button of buttons.children)button.setAttribute('aria-pressed',String(selected?.id===button.dataset.preset))
    status.textContent=selected?(selected.id==='factory'?'原厂':selected.name)+' · '+selected.description:'自定义 · 数值相对当前车辆的原厂设定。'
    comparison?.refresh()
    undo.disabled=!previous
  }
  function update(key,raw){
    const field=fields.get(key),value=fieldValue(key,raw)
    values[key]=settings[key]=value
    if(key==='abs')field.checked=value
    else field.value=String(value)
  }
  function write(next={}){
    if(setupKeys.some(key=>Object.hasOwn(next,key)&&fieldValue(key,next[key])!==values[key])){
      previous=decodeVehicleSetup(encodeVehicleSetup(values))
    }
    for(const key of fields.keys())if(Object.hasOwn(next,key))update(key,next[key])
    updatePreset()
  }
  for(const preset of presets){
    const button=document.createElement('button')
    button.type='button'
    button.dataset.preset=preset.id
    button.textContent=preset.name
    button.title=preset.description
    button.onclick=()=>{
      write(preset.setup)
      onChange('preset',preset.id,settings)
    }
    buttons.append(button)
  }
  for(const [key,[min,max,step]] of Object.entries(LIMITS)){
    if(key==='abs'){
      root.insertAdjacentHTML('beforeend','<h3>车辆调校</h3><p class="race-tuning-help">预设只调整下方六项，保留赛事和天气设置。所有驾驶模式共用。</p>')
      root.append(buttons,status)
    }
    const row=document.createElement('label')
    row.className='row tuning-row'
    row.dataset.tuning=key
    row.textContent=LABELS[key]
    // Native selects also let controllers with only an advance button wrap to earlier values.
    const field=document.createElement(key==='abs'?'input':'select')
    field.id='tune-'+key
    if(key==='abs')field.type='checkbox'
    else for(let i=0;i<=Math.round((max-min)/step);i++){
      const n=clampValue(key,min+i*step)
      field.add(new Option(displayValue(key,n),String(n)))
    }
    fields.set(key,field)
    update(key,settings[key])
    field.onchange=()=>{
      write({[key]:key==='abs'?field.checked:field.value})
      onChange(key,values[key],settings)
    }
    row.append(field)
    root.append(row)
  }
  comparison=setupBankPanel(bank,values,setupKeys,LABELS,displayValue,(snapshot,slot)=>{
    if(!setupDifferences(values,snapshot).length)return
    write(snapshot)
    onChange('preset','slot-'+slot,settings)
  })
  undo.onclick=()=>{
    if(!previous)return
    write(previous)
    previous=null
    undo.disabled=true
    onChange('preset','undo',settings)
  }
  root.append(undo,comparison.panel)
  const transfer=document.createElement('details')
  transfer.innerHTML='<summary>分享或导入车辆调校</summary><p class="race-tuning-help">分享当前的六项原厂基准偏移。可指定适用车型，换车时核对后再应用。比赛和天气设置保持不变。</p>'
  const tagLabel=document.createElement('label'),carTag=document.createElement('input')
  tagLabel.className='row'
  carTag.type='checkbox'
  carTag.setAttribute('data-tag-car','')
  carTag.checked=Number.isSafeInteger(vehicleId)&&vehicleId>=0
  carTag.disabled=!carTag.checked
  tagLabel.append(carTag,' 限定给当前车型')
  transfer.append(tagLabel)
  const field=document.createElement('textarea'),actions=document.createElement('div')
  const share=document.createElement('button'),apply=document.createElement('button'),notice=document.createElement('p')
  field.rows=3
  field.maxLength=4096
  field.spellcheck=false
  field.setAttribute('aria-label','车辆调校文本')
  field.placeholder='在此粘贴调校文本'
  field.style.cssText='box-sizing:border-box;width:100%;font-size:16px;resize:vertical'
  actions.className='buttons tuning-presets'
  share.type=apply.type='button'
  share.textContent='生成并选中文本'
  apply.textContent='应用调校'
  notice.className='race-tuning-help'
  notice.setAttribute('role','status')
  share.onclick=()=>{
    field.value=encodeVehicleSetup(values,carTag.checked?vehicleId:undefined)
    field.focus();field.select()
    notice.textContent='已选中调校文本，可以复制。'
  }
  field.oninput=()=>{notice.textContent=''}
  apply.onclick=()=>{
    const result=assessVehicleSetupImport(field.value,vehicleId)
    if(result.status==='wrong-car'){
      notice.textContent='此调校限定车型 '+String(result.carId)+'。请先选择对应车辆。'
      return
    }
    if(result.status==='invalid'){
      notice.textContent='调校文本无效。请粘贴完整且未经修改的分享文本。'
      return
    }
    write(result.setup)
    notice.textContent='已应用六项原厂基准调校偏移。'
    onChange('preset','import',settings)
  }
  actions.append(share,apply)
  transfer.append(field,actions,notice)
  root.append(transfer)
  updatePreset()
  container.append(root)
  return {element:root,read:()=>({...values}),write,destroy(){
    for(const field of fields.values())field.onchange=null
    for(const button of buttons.children)button.onclick=null
    comparison.destroy()
    undo.onclick=null
    share.onclick=apply.onclick=field.oninput=null
    root.remove()
  }}
}
export {LIMITS as raceTuningLimits,LABELS as raceTuningLabels,clampValue as clampRaceTuningValue,displayValue as formatRaceTuningValue}
