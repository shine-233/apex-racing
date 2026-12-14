import {clamp} from './catalog.js'
import {scrapeContact} from './scrape.js'
import {runoffDrag} from './tyres.js'
import {steeringTravel} from './steering.js'
import {paverContact} from './weather-cover.js'
export const get=id=>document.getElementById(id)
class DrivingKeys extends Set{
  taps=new Map()
  add(code){
    if((code==='KeyE'||code==='KeyQ')&&!this.has(code))this.taps.set(code,performance.now())
    return super.add(code)
  }
  paddle(code,now){
    const time=this.taps.get(code)
    this.taps.delete(code)
    return this.has(code)||now-time<=120
  }
  clear(){
    this.taps.clear()
    super.clear()
  }
}
export const keys=new DrivingKeys()
const prefix=key=>key.startsWith('pad.')?'apex5.':'apex6.'
export function read(key,fallback){try{return JSON.parse(localStorage.getItem(prefix(key)+key))??fallback}catch{return fallback}}
export function save(key,value){try{localStorage.setItem(prefix(key)+key,JSON.stringify(value));return true}catch{return false}}
const defaults={steer:'a0',turnLeft:'-',turnRight:'-',throttle:'b7',brake:'b6',hand:'b0',cam:'b3',reset:'b2',pause:'b9',heat:'-',drs:'-',shiftUp:'-',shiftDown:'-',dead:0.07,expo:1.35,wheelSteer:false,wheelTravel:0,center:0,steerLow:-1,steerHigh:1,rumble:true,strength:0.75,steeringGain:1,reversePull:false,leftTriggerGain:1,rightTriggerGain:1,throttleMotor:'auto',brakeMotor:'auto',throttleDead:0,brakeDead:0,throttleExpo:1,brakeExpo:1,analogHand:false,handDead:0,debounce:0}
const gripChannels=[['strongGain','握把强通道比例',0.1,1],['weakGain','握把弱通道比例',0.1,1]]
for(const [field] of gripChannels)defaults[field]=1
const motorRoutes={auto:'按标准映射 B6 和 B7 分配',left:'左扳机',right:'右扳机',off:'仅握把'}
export const hardwareTravel=Object.freeze([0,180,240,270,360,450,480,540,600,720,810,900,1080,1440,1800,2160])
const travelFields=['throttle','brake','hand']
const usesHandAxis=profile=>profile.analogHand&&/^[pnfr]/.test(profile.hand)
let config={...defaults},device='',profileKey='',pad,activeIndex,previous={},selected='',learning=null
let feedbackState={},lastFeedback='',motorSequence=0
let activeEffect='',motorHistory={},lastMotorCommand=null
let devices=[],suspended=false,disconnected=false,activeMotor=null,refreshCalibration=null,dirtyList=false,scanNote=''
let diagnostics=null,sensorMeters=[],sensorSnapshot=null,activeLayout=null,layoutNotice=''
let deviceSearch=null
let pedalSource=null
const profiles=new Map(),ports=new Map(),releaseRequired=new Set(),beforeReplace=new Map()
const primaryLayouts=new Map()
const labels={steer:'转向',turnLeft:'按键左转',turnRight:'按键右转',throttle:'油门',brake:'刹车',hand:'手刹',cam:'切换视角',reset:'赛道复位',pause:'开始 / 暂停',heat:'胎温与磨耗',drs:'按住 DRS',shiftUp:'升挡拨片',shiftDown:'降挡拨片'}
const turnButtons=['turnLeft','turnRight']
const menuButtons={prev:14,next:15,trackPrev:4,trackNext:5,mode:1}
const shortcutPriority=['pause','cam','heat','reset']
const edgeInputs=[...shortcutPriority,...Object.keys(menuButtons),'shiftUp','shiftDown']
const shortcuts={14:'上一辆车',15:'下一辆车',4:'上一条赛道',5:'下一条赛道',1:'切换比赛模式'}
const valid=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max
const minimumTravel=0.1-1e-7
function loadProfile(key){
  if(profiles.has(key))return profiles.get(key)
  const profile=normalizeProfile(read(key,{}))
  profiles.set(key,profile)
  return profile
}
function keyForLayout(device,controller){
  if(!primaryLayouts.has(device)){
    const recorded=read(device,{}).layout
    const known=recorded&&Number.isInteger(recorded.axes)&&Number.isInteger(recorded.buttons)&&typeof recorded.mapping==='string'
    primaryLayouts.set(device,known?recorded:padLayout(controller))
  }
  if(matchesLayout(primaryLayouts.get(device),controller))return device
  return `pad.layout.${JSON.stringify([device,controller.axes.length,controller.buttons.length,controller.mapping||''])}`
}
function storeProfile(){
  profiles.set(profileKey,config)
  if(device!==profileKey&&!read(device,{}).layout){
    const original=profiles.get(device)||normalizeProfile(read(device,{}))
    if(!save(device,{...original,layout:primaryLayouts.get(device)}))return false
  }
  return save(profileKey,{...config,layout:activeLayout})
}
function mappingCode(field,code){
  if(code==='-')return code
  const pattern=field==='steer'?/^[ai]\d+$/:turnButtons.includes(field)?/^b\d+$/:/^[bpnfr]\d+$/
  if(typeof code!=='string'||!pattern.test(code))return null
  const index=Number(code.slice(1))
  return Number.isSafeInteger(index)?code[0]+index:null
}
function normalizeProfile(saved){
  const profile={...defaults}
  for(const field of Object.keys(labels))profile[field]=mappingCode(field,saved[field])??defaults[field]
  for(const [field,min,max] of [['dead',0,0.4],['expo',0.55,2.5],['strength',0,1],['steeringGain',0,1],['leftTriggerGain',0,1],['rightTriggerGain',0,1],['throttleExpo',1,2.5],['brakeExpo',1,2.5]]){
    if(valid(saved[field],min,max))profile[field]=saved[field]
  }
  if(typeof saved.rumble==='boolean')profile.rumble=saved.rumble
  for(const [field,,min,max] of gripChannels)if(valid(saved[field],min,max))profile[field]=saved[field]
  if(typeof saved.reversePull==='boolean')profile.reversePull=saved.reversePull
  for(const field of pedalFields){
    const key=field+'Motor'
    if(typeof saved[key]==='string'&&Object.hasOwn(motorRoutes,saved[key]))profile[key]=saved[key]
  }
  if(typeof saved.wheelSteer==='boolean')profile.wheelSteer=saved.wheelSteer
  if(hardwareTravel.includes(saved.wheelTravel))profile.wheelTravel=saved.wheelTravel
  if(typeof saved.analogHand==='boolean')profile.analogHand=saved.analogHand
  if(Number.isInteger(saved.debounce)&&valid(saved.debounce,0,200))profile.debounce=saved.debounce
  if(mappingCode('steer',saved.steer)){
    if(valid(saved.center,-0.65,0.65))profile.center=saved.center
    if(valid(saved.steerLow,-1,profile.center-minimumTravel))profile.steerLow=saved.steerLow
    if(valid(saved.steerHigh,profile.center+minimumTravel,1))profile.steerHigh=saved.steerHigh
  }
  for(const field of travelFields){
    const range=saved[field+'Range']
    if(valid(saved[field+'Dead'],0,0.2))profile[field+'Dead']=saved[field+'Dead']
    if(mappingCode(field,saved[field])&&valid(range?.rest,0,1)&&valid(range?.full,0,1)&&Math.abs(range.full-range.rest)>=minimumTravel)profile[field+'Range']={rest:range.rest,full:range.full}
  }
  return profile
}
const backupFormat='apex6-pad-profile'
function padLayout(controller){
  return {axes:controller.axes.length,buttons:controller.buttons.length,mapping:controller.mapping||''}
}
function matchesLayout(layout,controller){
  return layout?.axes===controller.axes.length&&layout.buttons===controller.buttons.length&&layout.mapping===(controller.mapping||'')
}
function missingInput(code,layout){
  return code!=='-'&&Number(code.slice(1))>=(code[0]==='b'?layout.buttons:layout.axes)
}
function layoutName(layout){
  const type=layout.mapping==='standard'?'标准映射':layout.mapping||'原始映射'
  return `${layout.axes} 轴、${layout.buttons} 键、${type}`
}
export function comparePadLayout(layout,controller,profile){
  const live=padLayout(controller)
  const same=matchesLayout(layout,controller)
  const missing=Object.keys(labels).filter(field=>missingInput(profile[field],live))
  const lines=[`当前手柄 ${layoutName(live)}`]
  if(!layout)lines.push('备份没有记录手柄布局，请逐项核对输入编号。')
  else if(!same)lines.push(`原布局为 ${layoutName(layout)}。驱动或固件变化可能改变输入编号。`)
  if(missing.length)lines.push(`当前设备缺少${missing.map(field=>labels[field]).join('、')}对应的输入，请导入后重新分配。`)
  return {lines,requiresReview:!same||missing.length>0}
}
export function parsePadBackup(data,deviceId){
  const record=value=>value&&typeof value==='object'&&!Array.isArray(value)
  if(!record(data))throw new Error('文件缺少手柄配置。')
  const legacy=!('format' in data)&&!('version' in data)&&!('profile' in data)
  if(!legacy){
    if(data.format!==backupFormat||data.version!==1)throw new Error('不支持此配置格式或版本。')
    if(data.deviceId!==deviceId)throw new Error('备份的手柄型号与当前设备不符。')
    if('layout' in data){
      const layout=data.layout
      if(!record(layout)||![layout.axes,layout.buttons].every(value=>Number.isInteger(value)&&value>=0)||typeof layout.mapping!=='string'||layout.mapping.length>64)throw new Error('手柄布局字段无效。')
    }
  }
  const source=legacy?data:data.profile
  if(!record(source)||!['steer','throttle','brake'].every(field=>field in source))throw new Error('缺少转向、油门或刹车映射。')
  const profile=normalizeProfile(source)
  for(const field of Object.keys(defaults)){
    if(gripChannels.some(([channel])=>channel===field)&&!(field in source))continue
    if((legacy||turnButtons.includes(field)||['debounce','drs','heat','wheelSteer','wheelTravel','shiftUp','shiftDown','analogHand','handDead','throttleExpo','brakeExpo','leftTriggerGain','rightTriggerGain','throttleMotor','brakeMotor','reversePull','steeringGain'].includes(field))&&!(field in source))continue
    const value=labels[field]?mappingCode(field,source[field]):source[field]
    if(value!==profile[field])throw new Error(`${labels[field]||field} 配置缺失或超出范围。`)
  }
  for(const field of travelFields){
    const key=field+'Range'
    if(key in source&&!profile[key])throw new Error(`${labels[field]}行程无效。`)
  }
  return {profile,legacy}
}
function downloadJSON(data,filename){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url;link.download=filename
  try{link.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
function backupControls(){
  const fileInput=get('importProfile'),note=get('profileNote'),preview=get('profilePreview')
  const target=profileKey,slot=devices.find(item=>item.key===device)?.slot
  const name=pad&&`${pad.id} · 接口 ${activeIndex+1} · 配置 ${slot}`
  let revision=0
  const current=()=>fileInput.isConnected&&get('dialog').open&&profileKey===target&&activeDeviceReady()
  function discard(){
    revision++
    preview.hidden=true
    get('confirmTarget').checked=false
    get('applyProfile').onclick=null
    note.textContent=''
  }
  const undo=get('undoProfile')
  undo.hidden=!beforeReplace.has(target)
  get('exportPad').disabled=get('importPad').disabled=get('defaultPad').disabled=!pad
  get('exportPad').onclick=()=>{
    if(!current())return
    const exportedAt=new Date().toISOString()
    const backup={format:backupFormat,version:1,deviceId:pad.id,slot,layout:padLayout(pad),profile:config,exportedAt}
    try{
      downloadJSON(backup,`apex6-pad-${slot}-${exportedAt.replace(/[:.]/g,'-')}.json`)
      note.textContent=`已请求下载 ${name} 的映射与校准。`
    }catch{note.textContent='浏览器无法保存配置，请检查文件下载权限。'}
  }
  function replace(profile,message,restoring=false){
    if(!current())return
    if(restoring)beforeReplace.delete(target)
    else beforeReplace.set(target,config)
    releaseInput()
    config=profile
    const stored=storeProfile()
    padSettings()
    const result=get('profileNote')
    result.textContent=`${name} ${message}。${stored?'':'浏览器未允许保存，刷新后改动会丢失。'}`
    result.focus()
  }
  get('defaultPad').onclick=()=>replace({...defaults},'已恢复默认配置，可撤销')
  undo.onclick=()=>{if(beforeReplace.has(target))replace(beforeReplace.get(target),'已恢复上次覆盖前的设置',true)}
  get('cancelProfile').onclick=()=>{discard();get('importPad').focus()}
  get('importPad').onclick=()=>{discard();fileInput.click()}
  fileInput.onchange=async()=>{
    discard()
    const file=fileInput.files?.[0],request=revision
    fileInput.value=''
    if(!file||!current())return
    if(file.size>128*1024){note.textContent='配置文件超过 128 KB，未导入。';return}
    let data
    try{data=JSON.parse(await file.text())}catch{
      if(current()&&revision===request)note.textContent='无法读取 JSON 配置，请检查文件。'
      return
    }
    if(!current()||revision!==request)return
    let backup
    try{backup=parsePadBackup(data,pad.id)}catch(error){note.textContent=error.message+'未修改当前设置。';return}
    const {profile,legacy}=backup
    const slotMatches=!legacy&&Number.isInteger(data.slot)&&data.slot===slot
    const layout=comparePadLayout(legacy?null:data.layout,pad,profile)
    const requiresReview=!slotMatches||layout.requiresReview
    const lines=[`目标 ${name}`,legacy?'旧版配置不含型号，确认设备兼容后再覆盖。':`备份配置编号 ${Number.isInteger(data.slot)?data.slot:'未知'}，请核对同型号手柄。`]
    lines.push(...layout.lines)
    for(const [field,title] of Object.entries(labels)){
      const code=profile[field],missing=missingInput(code,activeLayout)
      lines.push(`${title} ${config[field]} → ${code}${missing?'（当前设备不可用）':''}`)
    }
    const inverted=profile.steer[0]==='i'
    const left=inverted?profile.steerHigh:profile.steerLow,right=inverted?profile.steerLow:profile.steerHigh
    lines.push(`转向${inverted?'（反向）':''} 左 ${left.toFixed(3)} / 中 ${profile.center.toFixed(3)} / 右 ${right.toFixed(3)}，死区 ${Math.round(profile.dead*100)}%，指数 ${profile.expo}`)
    lines.push(profile.wheelSteer?'方向盘固定转角，高速仍可打满':'转角随车速减小')
    if(profile.wheelSteer)lines.push(profile.wheelTravel?`实体方向盘总行程 ${profile.wheelTravel}°`:'使用完整转向轴')
    lines.push(usesHandAxis(profile)?'模拟手刹按行程制动':'手刹按开关处理')
    for(const field of travelFields){
      if(field==='hand'&&!usesHandAxis(profile))continue
      const range=profile[field+'Range']
      const curve=profile[field+'Expo']
      lines.push(`${labels[field]} ${range?range.rest+' → '+range.full:'默认行程'}，死区 ${Math.round(profile[field+'Dead']*100)}%${curve?'，指数 '+curve.toFixed(2):''}`)
    }
    lines.push(`按键防抖 ${profile.debounce} 毫秒，路感振动 ${profile.rumble?Math.round(profile.strength*100)+'%':'关闭'}`)
    lines.push(`回正振动比例 ${Math.round(profile.steeringGain*100)}%，跑偏方向提示 ${profile.reversePull?'交换左右':'默认'}`)
    lines.push(`握把通道比例　强 ${Math.round(profile.strongGain*100)}%，弱 ${Math.round(profile.weakGain*100)}%`)
    lines.push(`扳机振动比例　左 ${Math.round(profile.leftTriggerGain*100)}%，右 ${Math.round(profile.rightTriggerGain*100)}%`)
    lines.push(`油门反馈 ${motorRoutes[profile.throttleMotor]}，刹车反馈 ${motorRoutes[profile.brakeMotor]}`)
    lines.push(...mappingWarnings(profile,pad))
    get('profileDiff').textContent=lines.join('\n')
    const checkbox=get('confirmTarget'),apply=get('applyProfile')
    get('confirmTargetRow').hidden=!requiresReview
    checkbox.checked=false
    apply.disabled=requiresReview
    checkbox.onchange=()=>{apply.disabled=!checkbox.checked}
    preview.hidden=false
    apply.onclick=()=>{if(!requiresReview||checkbox.checked)replace(profile,'已导入配置，可撤销')}
    get('cancelProfile').focus()
  }
  return discard
}
function scanDevices(){
  let pads=[]
  scanNote=''
  if(typeof navigator.getGamepads!=='function')scanNote='当前页面无法使用 Gamepad API。请使用支持手柄的浏览器打开游戏。'
  else try{
    const connected=Array.from(navigator.getGamepads()).filter(item=>item&&item.connected!==false)
    pads=connected.filter(item=>item.axes.length||item.buttons.length)
    if(!pads.length&&connected.length)scanNote='设备已连接，正在等待驱动提供按键或轴。'
  }catch(error){
    scanNote=error.name==='SecurityError'?'浏览器限制了手柄访问，请在独立窗口打开游戏。':'读取手柄失败，请检查连接或重新激活页面。'
  }
  if(pads.length===devices.length&&pads.every((item,index)=>item.index===devices[index].index&&item.id===devices[index].id)){
    for(const [index,item] of pads.entries())devices[index].pad=item
    return false
  }
  const next=pads.map(item=>devices.find(entry=>entry.index===item.index&&entry.id===item.id))
  const arrivals=pads.filter((item,index)=>!next[index])
  for(const [index,item] of pads.entries()){
    if(!next[index]){
      const known=ports.get(item.id)||[]
      const available=slot=>!next.some(entry=>entry?.id===item.id&&entry.slot===slot)
      const lastSlot=known.indexOf(item.index)+1
      let slot=lastSlot&&available(lastSlot)?lastSlot:1
      while(!available(slot)||arrivals.some(other=>other.id===item.id&&other.index!==item.index&&other.index===known[slot-1]))slot++
      const key=slot===1?'pad.'+item.id:`pad.slot${slot}.${item.id}`
      next[index]={id:item.id,index:item.index,key,slot}
      known[slot-1]=item.index;ports.set(item.id,known)
    }
    next[index].pad=item
  }
  devices=next
  return true
}
function activeDeviceReady(){
  if(!pad||pad.connected===false||disconnected||dirtyList||pad.index!==activeIndex||!matchesLayout(activeLayout,pad))return false
  return devices.some(entry=>entry.key===device&&entry.id===pad.id&&entry.index===activeIndex)
}
async function stopMotor(clearFeedback=true){
  const motor=activeMotor,effect=activeEffect
  motorSequence++
  if(clearFeedback)feedbackState={impact:feedbackState.impact}
  activeMotor=null
  if(!motor)return
  if(motor.reset){
    try{
      const result=await motor.reset()
      if(result!==false&&result!=='not-supported')return
    }catch{}
    if(activeMotor===motor)return
  }
  try{
    if(effect==='pulse')await motor.pulse(0,0)
    else await motor.playEffect(effect,{duration:0,strongMagnitude:0,weakMagnitude:0,leftTrigger:0,rightTrigger:0,startDelay:0})
  }catch{}
}
function releaseInput(){
  keys.clear();previous={};stopMotor()
  if(deviceSearch)endDeviceSearch('已停止查找手柄。')
  resetDiagnostics()
  for(const field of gatedInputs)releaseRequired.add(field)
  for(const field of edgeInputs)releaseRequired.add('edge:'+field)
  learning?.finish(null,'识别已取消，原分配已保留。')
  if(get('live'))refreshCalibration?.(true)
}
function pauseFeedback(){
  if(feedbackState.lastFrame===undefined)return
  stopMotor()
}
if(typeof window!=='undefined'){
  let blurred=false,pageHidden=false
  const syncFocus=()=>{
    const inactive=blurred||pageHidden||document.hidden
    if(suspended===inactive)return
    suspended=inactive
    if(inactive){rememberSensors('失焦前');releaseInput()}
    else keys.clear()
  }
  window.addEventListener('blur',()=>{blurred=true;syncFocus()})
  window.addEventListener('pagehide',()=>{pageHidden=true;syncFocus()})
  window.addEventListener('focus',()=>{blurred=false;syncFocus()})
  window.addEventListener('pageshow',()=>{pageHidden=false;syncFocus()})
  document.addEventListener('visibilitychange',syncFocus)
  window.addEventListener('gamepaddisconnected',event=>{
    devices=devices.filter(entry=>entry.index!==event.gamepad.index);dirtyList=true
    if(pedalSource?.index===event.gamepad.index)pedalSource.disconnected=true
    if(activeIndex===event.gamepad.index){rememberSensors('断开前');releaseInput();disconnected=true}
  })
}
function rawInput(code,controller=pad){
  if(!controller||code==='-')return undefined
  const index=Number(code.slice(1)),button=code[0]==='b'
  const value=button?controller.buttons[index]?.value:controller.axes[index]
  return valid(value,button?0:-1,1)?value:undefined
}
const monitored=['steer','throttle','brake']
const monitoredWithHand=[...monitored,'hand']
const sensorFields=profile=>usesHandAxis(profile)?monitoredWithHand:monitored
const pedalFields=['throttle','brake']
const gatedInputs=['throttle','brake','hand','drs','shiftUp','shiftDown',...turnButtons]
const windowSize=2048
const sampleGap=250
function stableCenter(reading){
  const offset=reading.mean-config.center
  const travel=offset<0?config.center-config.steerLow:config.steerHigh-config.center
  return reading.ready&&!reading.invalid&&reading.spread<0.025&&Math.abs(offset)<=Math.min(0.25,travel*0.25)&&Math.abs(reading.mean)<=0.65&&fitsSteeringRange(reading.mean)
}
function fitsSteeringRange(center){
  return center-config.steerLow>=minimumTravel&&config.steerHigh-center>=minimumTravel
}
function steeringOvertravel(reading,profile){
  if(!reading.ready||reading.invalid||reading.spread>0.1)return null
  const low=reading.mean<profile.center
  const distance=low?profile.steerLow-reading.maximum:reading.minimum-profile.steerHigh
  const travel=low?profile.center-profile.steerLow:profile.steerHigh-profile.center
  if(distance<=Math.max(0.008,travel*0.05))return null
  const left=low!==(profile.steer[0]==='i')
  return `${left?'左':'右'}转读数超过已校准行程 ${(100*distance/travel).toFixed(1)}%，转向已提前达到 100%。如需用完整行程，请重新记录${left?'最左':'最右'}。`
}
export function steeringNoise(reading,profile){
  if(reading.invalid||reading.count<24||reading.span<1500||reading.spread>=0.025)return null
  const left=profile.center-profile.steerLow,right=profile.steerHigh-profile.center
  if(!valid(left,minimumTravel,2)||!valid(right,minimumTravel,2))return null
  const negative=Math.max(0,(profile.center-reading.minimum)/left)
  const positive=Math.max(0,(reading.maximum-profile.center)/right)
  const peak=Math.max(negative,positive)
  if(!Number.isFinite(peak)||peak>0.12)return null
  const dead=peak>0?Math.ceil((peak+0.005)*100-1e-10)/100:0
  return {peak,dead}
}
export function pedalNoise(reading,profile,field){
  const result=pedalNoiseAssessment(reading,profile,field)
  return result?.advice??null
}
function pedalNoiseAssessment(reading,profile,field){
  if(reading.invalid||reading.count<24||reading.span<1500||reading.spread>0.1)return null
  const mode=profile[field][0],range=profile[field+'Range'],dead=profile[field+'Dead']
  if(mode==='-')return null
  const low=axisValue(mode,reading.minimum),high=axisValue(mode,reading.maximum)
  if(range){
    const travel=range.full-range.rest
    const excess=Math.min((low-range.full)/travel,(high-range.full)/travel)
    if(excess>0.05&&excess*Math.abs(travel)>0.008)return {advice:`读数超过已校准满行程 ${(excess*100).toFixed(1)}%，${labels[field]}已提前达到 100%。如需用完整行程，请重新校准。`}
  }
  const first=pedalPosition(low,range)
  const second=pedalPosition(high,range)
  const peak=Math.max(first,second),floor=Math.min(first,second)
  const control=field==='hand'?'手刹':'踏板'
  if(floor>0.08)return {advice:`若${control}已松开，请重新校准行程。`}
  if(peak-floor>0.05)return {advice:`静置时行程波动超过 5%，请检查${control}信号。`}
  if(peak<=dead)return {advice:''}
  if(floor>0.02)return {advice:'静置后若仍有输出，请先重设松开位置。'}
  const suggested=Math.ceil((peak+0.005)*100-1e-10)
  return {dead:suggested/100,advice:`若已松开，${labels[field]}死区可尝试 ${suggested}%。`}
}
export function recordSteeringTravel(travel,value,now){
  if(!valid(value,-1,1)||now-travel.start>30000)return false
  const tolerance=Math.min(0.04,0.1*Math.min(travel.center-travel.low,travel.high-travel.center))
  const centered=tolerance>0&&Math.abs(value-travel.center)<=tolerance
  if(!travel.samples||now-travel.last>sampleGap||centered!==travel.centered||Math.max(travel.maximum,value)-Math.min(travel.minimum,value)>0.02){
    travel.minimum=value;travel.maximum=value;travel.since=now;travel.sum=0;travel.samples=0
  }
  travel.centered=centered
  travel.minimum=Math.min(travel.minimum,value)
  travel.maximum=Math.max(travel.maximum,value)
  travel.last=now;travel.sum+=value;travel.samples++
  travel.ready=false
  if(travel.samples<4||now-travel.since<180)return true
  const average=clamp(travel.sum/travel.samples,travel.minimum,travel.maximum),offset=average-travel.center
  if(offset<=-minimumTravel)travel.low=Math.min(travel.low,average)
  if(offset>=minimumTravel)travel.high=Math.max(travel.high,average)
  travel.ready=centered
  return true
}
export function samplePedalTravel(capture,value,now){
  const offset=value-capture.rest
  const previous=now-capture.last<=sampleGap?capture.previous:0
  const peak=Math.abs((capture.full??capture.rest)-capture.rest)
  const atRest=peak>=minimumTravel&&Math.abs(offset)<=Math.min(0.03,peak*0.07)
  if(!capture.samples||now-capture.last>sampleGap||atRest!==capture.atRest||Math.max(value,capture.high)-Math.min(value,capture.low)>0.016){
    capture.low=value;capture.high=value;capture.since=now;capture.sum=0;capture.samples=0
  }
  capture.low=Math.min(value,capture.low);capture.high=Math.max(value,capture.high)
  capture.sum+=value;capture.samples++
  capture.previous=offset;capture.last=now
  capture.returned=false;capture.held=false;capture.atRest=atRest
  if(capture.samples>=4&&now-capture.since>=220){
    const average=clamp(capture.sum/capture.samples,capture.low,capture.high),distance=Math.abs(average-capture.rest)
    if(distance>=minimumTravel&&distance>peak)capture.full=average
    capture.returned=atRest
    capture.held=distance>=minimumTravel&&distance>=Math.max(peak,capture.positive||0,capture.negative||0)*0.85
  }
  if(previous*offset<=0)return
  const observed=Math.min(Math.abs(offset),Math.abs(previous))
  if(observed<minimumTravel)return
  const field=offset>0?'positive':'negative'
  capture[field]=Math.max(capture[field]||0,observed)
}
export function returnedPedal(capture,value,now){
  if(!capture.returned||now-capture.last>sampleGap||now>capture.deadline||capture.positive&&capture.negative)return null
  const {rest,full}=capture,distance=Math.abs(full-rest)
  if(!valid(value,0,1)||Math.abs(value-rest)>Math.min(0.03,distance*0.07))return null
  if(distance<Math.max(capture.positive||0,capture.negative||0)*0.85)return null
  return {rest,full}
}
const pedalDirectionConflict='踏板向两个方向移动，请取消后重新记录松开位置，或检查共用轴的方向。'
export function pedalTravelIssue(capture,value,now){
  const offset=value-capture.rest,distance=Math.abs(offset)
  if(capture.positive&&capture.negative)return pedalDirectionConflict
  if(distance<minimumTravel)return '行程变化不足 10%，请按到底再确认，或检查轴和按键分配。'
  const peak=offset>0?capture.positive:capture.negative
  if(peak&&distance<peak*0.85)return '本次读数低于刚才踩到的行程。请重新按到底再确认，或取消后重新记录。'
  if(!peak||now-capture.last>sampleGap||Math.abs(offset-capture.previous)>Math.max(0.02,distance*0.08)||peak<distance*0.85)return '行程尚未稳定，请保持踩到底再确认。'
  return ''
}
function resetDiagnostics(){
  diagnostics=null
  if(get('exportSensors'))get('exportSensors').disabled=true
  if(get('reportNote'))get('reportNote').textContent=''
  if(get('reportIdentity'))get('reportIdentity').checked=false
  if(get('sensorMeters'))get('sensorMeters').hidden=true
  if(get('deadNote'))get('deadNote').textContent=''
  const node=get('diagnostics')
  if(node)node.textContent=pad?'正在采样，请回正并松开踏板。':'连接手柄后开始采样。'
  if(get('captureSensors'))get('captureSensors').disabled=true
  if(get('useDiagnosticCenter'))get('useDiagnosticCenter').disabled=true
  if(get('applyDead'))get('applyDead').disabled=true
  for(const field of pedalFields){
    const button=get('applyDead'+field)
    if(button)button.hidden=true
  }
}
function showSnapshot(){
  const snapshot=get('sensorSnapshot')
  snapshot.textContent=sensorSnapshot?.text||''
  snapshot.hidden=!sensorSnapshot
  get('clearSnapshot').hidden=!sensorSnapshot
  get('exportSnapshot').hidden=!sensorSnapshot
}
function rememberSensors(reason){
  if(!diagnostics||!get('dialog').open||!get('sensorSnapshot'))return
  const report=controllerReport(diagnostics,config,pad)
  let text=`${reason} · ${diagnostics.name} · 接口 ${activeIndex+1}\n${diagnosticSummary(diagnostics).summary}`
  if(report.pedals)text+=`\n分体踏板　${pedalFields.map(field=>{
    const value=report.pedals.output[field].at(-1)
    return `${labels[field]} ${Number.isFinite(value)?Math.round(value*100)+'%':'无读数'}`
  }).join('　')}`
  report.captureReason=reason
  sensorSnapshot={text,report}
  showSnapshot()
}
export function windowStats(values,times,now){
  let count=0,minimum=Infinity,maximum=-Infinity,sum=0,oldest=now,newest=0,invalid=0
  for(let index=0;index<times.length;index++){
    if(!times[index]||now-times[index]>2000)continue
    newest=Math.max(newest,times[index])
    const value=values[index]
    if(!Number.isFinite(value)){invalid++;continue}
    count++;sum+=value;oldest=Math.min(oldest,times[index])
    minimum=Math.min(minimum,value);maximum=Math.max(maximum,value)
  }
  const span=now-newest>sampleGap?0:Math.max(0,newest-oldest)
  return {count,invalid,mean:count?sum/count:0,minimum,maximum,span,spread:count?maximum-minimum:0,ready:count>=8&&span>=950}
}
const shortSwitchMs=35
export function buttonSample(events,index,value,now){
  const event=events[index]??={down:null,presses:0,releases:0,invalid:0,peak:0,started:0,lastHold:0,shortPresses:0,shortGaps:0}
  if(!valid(value,0,1)){event.invalid++;event.down=null;event.started=0;return event}
  const down=value>=0.5
  event.peak=Math.max(event.peak,value)
  if(event.down===null){event.down=down;event.started=down?now:0;event.edgeAt=null;return event}
  if(down!==event.down){
    const elapsed=now-event.edgeAt
    if(event.edgeAt!==null&&elapsed>0&&elapsed<shortSwitchMs){
      if(down)event.shortGaps++
      else event.shortPresses++
      event.lastShort={down:event.down,spanMs:elapsed}
    }
    event.edgeAt=now
  }
  if(down&&!event.down){event.presses++;event.started=now}
  if(!down&&event.down){event.releases++;event.lastHold=Math.max(0,now-event.started);event.started=0}
  event.down=down
  return event
}
export function axisSample(ranges,index,value,now){
  let range=ranges[index]
  if(!valid(value,-1,1)){
    if(range)range.previous=undefined
    return false
  }
  if(!range)range=ranges[index]={min:value,max:value,largestStep:0,spikes:0}
  range.min=Math.min(range.min,value)
  range.max=Math.max(range.max,value)
  if(now-range.last<=sampleGap&&Number.isFinite(range.previous)){
    const step=Math.abs(value-range.previous)
    range.largestStep=Math.max(range.largestStep,step)
    if(step>=0.25&&now-range.beforeTime<=80&&Math.abs(value-range.before)<=0.025&&Math.abs(range.previous-range.before)>=0.25){
      range.spikes++
      range.lastSpike={from:range.before,peak:range.previous,to:value,spanMs:now-range.beforeTime}
    }
    range.before=range.previous;range.beforeTime=range.last
  }else range.beforeTime=undefined
  range.previous=value;range.last=now
  return true
}
function recentSamples(stats){
  const samples=[]
  for(let offset=0;offset<stats.times.length;offset++){
    const index=((stats.cursor??0)+offset)%stats.times.length
    if(stats.times[index]>0&&stats.now-stats.times[index]<=2000)samples.push(index)
  }
  if(stats.cursor===undefined)samples.sort((first,second)=>stats.times[first]-stats.times[second])
  return samples
}
function reportTiming(stats,samples){
  const times=samples.map(sample=>stats.times[sample])
  const intervals=times.slice(1).map((time,index)=>time-times[index]).sort((first,second)=>first-second)
  const percentile=ratio=>intervals.length?intervals[Math.ceil(intervals.length*ratio)-1]:null
  return {source:'browser',windowMs:2000,samples:times.length,medianMs:percentile(0.5),p95Ms:percentile(0.95),maximumMs:percentile(1),interruptions:stats.interruptions,interruptionThresholdMs:sampleGap}
}
function reportCapabilities(controller){
  const primary=controller.vibrationActuator,motors=new Set([primary,...(controller.hapticActuators||[])])
  const vibration={triggerRumble:false,dualRumble:false,pulse:false,reset:false}
  for(const motor of motors){
    vibration.triggerRumble||=typeof motor?.playEffect==='function'&&!!motor.effects?.includes('trigger-rumble')
    vibration.dualRumble||=typeof motor?.playEffect==='function'&&(!motor.effects?.length||motor.effects.includes('dual-rumble'))
    vibration.pulse||=typeof motor?.pulse==='function'
    vibration.reset||=typeof motor?.reset==='function'
  }
  const layout=padLayout(controller)
  if(!['standard','xr-standard',''].includes(layout.mapping))layout.mapping='custom'
  return {layout,vibration}
}
function pedalDiagnostics(profile,field,values,times,now,current,layout){
  const code=profile[field],range=profile[field+'Range']
  const absent=code==='-'?'unassigned':layout&&missingInput(code,layout)?'unavailable':null
  if(absent)return {status:absent,raw:null,output:0,samples:0,invalid:0}
  const reading=windowStats(values,times,now)
  const validSample=Number.isFinite(current)
  const status=!validSample?'invalid':reading.invalid?'recovering':reading.ready?'ready':'sampling'
  return {status,raw:validSample?current:null,output:calibratedInput(profile,field,current),samples:reading.count,invalid:reading.invalid,spanMs:reading.span,spread:reading.count?reading.spread:null,rest:range?.rest??0,full:range?.full??1,dead:profile[field+'Dead'],expo:profile[field+'Expo']??1,advice:status==='ready'?pedalNoise(reading,profile,field):null}
}
export function controllerReport(stats,profile,controller,includeIdentity=false){
  const {layout,vibration:capabilities}=stats.capabilities??reportCapabilities(controller)
  const vibration={...capabilities,enabled:profile.rumble,strength:profile.strength,leftTriggerGain:profile.leftTriggerGain,rightTriggerGain:profile.rightTriggerGain,throttleMotor:profile.throttleMotor,brakeMotor:profile.brakeMotor}
  vibration.reversePull=!!profile.reversePull
  vibration.steeringGain=profile.steeringGain??1
  for(const [field] of gripChannels)vibration[field]=profile[field]??1
  vibration.driveTriggers={}
  for(const field of pedalFields){
    const side=motorSide(profile,field,layout)
    const enabled=vibration.enabled&&vibration.strength&&vibration.triggerRumble&&!stats.pedals
    vibration.driveTriggers[field]=enabled&&profile[side+'TriggerGain']?side:'off'
  }
  if(stats.motorHistory)vibration.responses=Object.fromEntries(Object.entries(stats.motorHistory).map(([type,counts])=>[type,{...counts}]))
  if(stats.lastMotorCommand)vibration.lastCommand={...stats.lastMotorCommand}
  const samples=recentSamples(stats)
  const trace={offsetMs:samples.map(index=>stats.times[index]-stats.now),raw:{},output:{}}
  const report={format:'apex6-pad-diagnostics',version:1,layout,timing:reportTiming(stats,samples),vibration,trace}
  if(includeIdentity)report.deviceId=stats.name??controller.id
  report.bindings=Object.fromEntries(Object.keys(labels).map(field=>[field,profile[field]]))
  report.debounceMs=profile.debounce
  if(stats.turnKeys){
    const keys=report.turnKeys={}
    for(const field of turnButtons){
      keys[field]=samples.map(sample=>{
        const value=stats.turnKeys[field][sample]
        return Number.isFinite(value)?value:null
      })
    }
    keys.simultaneous=samples.reduce((total,unused,index)=>total+Number(keys.turnLeft[index]>0.5&&keys.turnRight[index]>0.5),0)
  }
  if(stats.pedals){
    const {profile:source,values,layout:pedalLayout}=stats.pedals
    const pedals=report.pedals={bindings:{},raw:{},output:{},inputs:{}}
    for(const field of pedalFields){
      pedals.bindings[field]=source[field]
      pedals.raw[field]=samples.map(sample=>Number.isFinite(values[field][sample])?values[field][sample]:null)
      pedals.output[field]=pedals.raw[field].map(value=>value===null?null:calibratedInput(source,field,value))
      pedals.inputs[field]=pedalDiagnostics(source,field,values[field],stats.times,stats.now,pedals.raw[field].at(-1),pedalLayout)
    }
  }
  report.axes=stats.axes.map((value,index)=>{
    const range=stats.ranges[index]
    return {axis:index,current:valid(value,-1,1)?value:null,minimum:range?.min??null,maximum:range?.max??null,invalid:stats.axisInvalid[index]||0,largestStep:range?.largestStep??0,spikes:range?.spikes??0,lastSpike:range?.lastSpike??null}
  })
  report.buttons=stats.buttons.map(({presses,releases,invalid,peak,down,lastHold,started,shortPresses,shortGaps,lastShort},index)=>({
    button:index,presses,releases,invalid,peak,down,holdMs:down?stats.now-started:lastHold,
    shortPresses,shortGaps,lastShort:lastShort?{...lastShort}:null
  }))
  report.inputs={}
  for(const [index,field] of sensorFields(profile).entries()){
    const code=profile[field]
    const absent=code==='-'?'unassigned':missingInput(code,layout)?'unavailable':null
    if(absent){report.inputs[field]={status:absent,raw:null,output:0,samples:0,invalid:0};continue}
    trace.raw[field]=samples.map(sample=>{
      const value=stats.values[index][sample]
      return Number.isFinite(value)?value:null
    })
    trace.output[field]=trace.raw[field].map(value=>value===null?null:calibratedInput(profile,field,value))
    if(field!=='steer'){
      report.inputs[field]=pedalDiagnostics(profile,field,stats.values[index],stats.times,stats.now,stats.raw[index],layout)
      continue
    }
    const reading=windowStats(stats.values[index],stats.times,stats.now)
    const current=stats.raw[index],signal=Number.isFinite(current)
    const ready=signal&&reading.ready&&!reading.invalid
    const status=!signal?'invalid':reading.invalid?'recovering':ready?'ready':'sampling'
    const input=report.inputs[field]={status,raw:signal?current:null,output:calibratedInput(profile,field,current),samples:reading.count,invalid:reading.invalid,spanMs:reading.span,spread:reading.count?reading.spread:null}
    const noise=ready?steeringNoise(reading,profile):null
    input.advice=steeringOvertravel(reading,profile)
    Object.assign(input,{low:profile.steerLow,center:profile.center,high:profile.steerHigh,dead:profile.dead,expo:profile.expo,wheelSteer:profile.wheelSteer,wheelTravel:profile.wheelTravel,meanOffset:ready?reading.mean-profile.center:null,restPeakRatio:noise?.peak??null,suggestedDead:noise?.dead??null})
    if(profile.wheelSteer&&profile.wheelTravel&&stats.car){
      input.vehicleTravel=steeringTravel(stats.car)
      trace.targetDegrees=trace.output.steer.map(value=>value===null?null:wheelTarget(profile,stats.car,value)*input.vehicleTravel/2)
    }
  }
  return report
}
function buildSensorMeters(){
  const panel=get('sensorMeters')
  const heading=document.createElement('small')
  heading.id='meterSource'
  const legend=document.createElement('small')
  legend.id='wheelTraceLegend';legend.hidden=true
  panel.replaceChildren(heading,legend)
  return sensorFields(config).map(field=>{
    const row=document.createElement('div'),steer=field==='steer'
    row.style.cssText='display:grid;grid-template-columns:3em 1fr 5em;gap:10px;align-items:center'
    row.innerHTML=`<span>${labels[field]}</span><div style="min-width:0"><div style="position:relative;height:7px;background:var(--ice);border-radius:3px;overflow:hidden" aria-hidden="true"><div style="position:absolute;inset:0;background:var(--accent);transform-origin:${steer?'center':'left'}"></div>${steer?'<div style="position:absolute;inset:0 50% 0 auto;width:1px;background:var(--ink)"></div>':''}</div>
      <svg aria-hidden="true" viewBox="0 0 400 36" preserveAspectRatio="none" style="display:block;width:100%;height:36px;margin:4px 0 10px;background:var(--ice)">
      <path stroke="var(--line)" vector-effect="non-scaling-stroke" d="M100 0V36M200 0V36M300 0V36M0 ${steer?18:34}H400"/>
      <path id="trace${field}" stroke="var(--accent)" stroke-linejoin="round" vector-effect="non-scaling-stroke" stroke-width="1.7" fill="none"/>
      ${steer?'<path id="traceWheelTarget" stroke="var(--ink)" stroke-dasharray="4 4" stroke-linejoin="round" vector-effect="non-scaling-stroke" stroke-width="1.5" fill="none"/>':''}</svg></div><span id="meter${field}" style="text-align:right;font-variant-numeric:tabular-nums"></span>`
    panel.append(row)
    const bar=row.children[1].firstElementChild.firstElementChild,readout=row.lastElementChild
    return (raw,profile,layout)=>{
      const value=calibratedInput(profile,field,raw)
      const percent=Math.round(value*100)
      const text=!layout?'断开':profile[field]==='-'?'未分配':missingInput(profile[field],layout)?'不可用':!Number.isFinite(raw)?'异常':steer&&percent?`${percent<0?'左':'右'} ${Math.abs(percent)}%`:`${percent}%`
      if(readout.textContent===text)return
      readout.textContent=text
      bar.style.transform=steer?`translateX(${percent/4}%) scaleX(${Math.abs(percent)/200})`:`scaleX(${percent/100})`
    }
  })
}
export function sensorTrace(stats,profile,index,values=stats.values[index],car){
  const {times,cursor,now}=stats,field=monitoredWithHand[index]
  if(profile[field]==='-')return ''
  let drawing=false,trace=''
  for(let offset=0;offset<times.length;offset++){
    const sample=(cursor+offset)%times.length,age=now-times[sample]
    if(!times[sample]||age>2000)continue
    const raw=values[sample]
    if(!Number.isFinite(raw)){drawing=false;continue}
    const value=calibratedInput(profile,field,raw)
    const height=field==='steer'?18-wheelTarget(profile,car,value)*16:34-value*32
    trace+=`${drawing?'L':'M'}${(400-age/5).toFixed(1)} ${height.toFixed(1)}`
    drawing=true
  }
  return trace
}
export function recordSensorFrame(stats,now){
  if(now-stats.now>sampleGap){
    stats.times.fill(0)
    stats.paint=0
    stats.trace=0
    stats.interrupted=now
    stats.interruptions++
    for(const event of stats.buttons)event.down=null
  }
  stats.now=now
  stats.times[stats.cursor]=now
  for(let index=0;index<stats.values.length;index++)stats.values[index][stats.cursor]=stats.raw[index]
  stats.cursor=(stats.cursor+1)%stats.times.length
}
function sampleDiagnostics(car){
  if(!pad)return
  const now=performance.now()
  const fields=sensorFields(config)
  const stats=diagnostics??={name:pad.id,motorHistory,axes:[],ranges:[],axisInvalid:[],buttons:[],raw:[],times:new Float64Array(windowSize),values:fields.map(()=>new Float64Array(windowSize)),cursor:0,paint:0,interruptions:0}
  stats.lastMotorCommand=lastMotorCommand
  stats.car=car
  if(turnButtons.some(field=>config[field]!=='-')){
    const turnKeys=stats.turnKeys??={turnLeft:new Float64Array(windowSize),turnRight:new Float64Array(windowSize)}
    for(const field of turnButtons)turnKeys[field][stats.cursor]=rawInput(config[field])
  }
  for(const [index,field] of fields.entries()){
    stats.raw[index]=rawInput(config[field])
    if(pedalSource&&pedalFields.includes(field)){
      const {profile,pad:controller,layout}=pedalSource
      const value=rawInput(profile[field],controller)
      if(controller){
        const pedals=stats.pedals??={profile,layout,values:{throttle:new Float64Array(windowSize),brake:new Float64Array(windowSize)}}
        pedals.values[field][stats.cursor]=value
      }
      sensorMeters[index](value,profile,controller&&layout)
    }else sensorMeters[index](stats.raw[index],config,activeLayout)
  }
  recordSensorFrame(stats,now)
  stats.axes.length=pad.axes.length
  for(let index=0;index<pad.axes.length;index++){
    const value=pad.axes[index]
    stats.axes[index]=value
    if(!axisSample(stats.ranges,index,value,now))stats.axisInvalid[index]=(stats.axisInvalid[index]||0)+1
  }
  for(const [index,button] of pad.buttons.entries())buttonSample(stats.buttons,index,button?.value,now)
  if(get('sensorMeters').hidden){
    const source=pedalSource?`主设备转向${usesHandAxis(config)?'和手刹':''}，${pedalSource.pad?'接口 '+(pedalSource.index+1)+' 分体油刹':'分体踏板已断开'}`:'校准后输入'
    get('meterSource').textContent=`${source}　·　最近 2 秒，竖线间隔 0.5 秒`
    get('sensorMeters').hidden=false
  }
  if(!stats.trace||now>=stats.trace){
    stats.trace=now+80
    const legend=get('wheelTraceLegend')
    const enabled=config.wheelSteer&&config.wheelTravel&&car&&config.steer!=='-'&&!missingInput(config.steer,activeLayout)
    legend.hidden=!enabled
    if(enabled){
      const message=`　·　转向实线为设备行程，虚线为座舱目标，上下各 ${steeringTravel(car)/2}°`
      if(legend.textContent!==message)legend.textContent=message
    }
    get('traceWheelTarget').setAttribute('d',enabled?sensorTrace(stats,config,0,stats.values[0],car):'')
    for(const [index,field] of fields.entries()){
      const paired=pedalSource&&pedalFields.includes(field)
      const path=paired&&!stats.pedals?'':sensorTrace(stats,paired?stats.pedals.profile:config,index,paired?stats.pedals.values[field]:stats.values[index])
      get('trace'+field).setAttribute('d',path)
    }
  }
  if(now<stats.paint)return
  stats.paint=now+200
  stats.capabilities=reportCapabilities(pad)
  const node=get('diagnostics'),{summary,stable,noise,pedalDead}=diagnosticSummary(stats)
  if(node.textContent!==summary)node.textContent=summary
  get('useDiagnosticCenter').disabled=!stable
  const apply=get('applyDead')
  apply.disabled=!noise||noise.dead<=config.dead
  apply.dataset.value=noise?.dead??''
  for(const field of pedalFields){
    const button=get('applyDead'+field),value=pedalDead[field]
    button.hidden=!!pedalSource||!value
    if(!button.hidden){
      const title=`采用${labels[field]}死区 ${Math.round(value*100)}%`
      if(button.textContent!==title)button.textContent=title
      button.dataset.value=value
    }
  }
  get('captureSensors').disabled=false
  get('exportSensors').disabled=false
}
function diagnosticSummary(stats){
  const now=stats.now
  const pedalDead={}
  let stable=false,noise=null
  const lines=[Array.from(stats.axes,(value,index)=>{
    const range=stats.ranges[index]
    return `A${index} ${range?range.min.toFixed(3)+'…'+range.max.toFixed(3):'无有效值'} · 当前 ${valid(value,-1,1)?value.toFixed(3):'异常'}`
  }).join('　')||'此设备未提供轴']
  for(const [index,range] of stats.ranges.entries()){
    if(!range?.spikes)continue
    const {from,peak,to,spanMs}=range.lastSpike
    lines.push(`A${index} 单帧跳变 ${range.spikes} 次，最近 ${from.toFixed(3)} → ${peak.toFixed(3)} → ${to.toFixed(3)}，用时 ${Math.round(spanMs)} ms。快速操作也会出现此读数，请静置后重新采样。`)
  }
  if(now-stats.interrupted<1500)lines.push('浏览器采样中断，已重新开始静置测量。')
  const timing=reportTiming(stats,recentSamples(stats))
  if(timing.samples>=2)lines.push(`近 2 秒浏览器采样 ${timing.samples} 次，间隔中位数 ${timing.medianMs.toFixed(1)} 毫秒，最长 ${timing.maximumMs.toFixed(1)} 毫秒。`)
  const command=stats.lastMotorCommand
  if(command){
    const percent=value=>`${Math.round(value*100)}%`
    const motor=command.type==='pulse'?`单马达 ${percent(command.strength)}`:`握把强 ${percent(command.strongMagnitude)}、弱 ${percent(command.weakMagnitude)}`
    const triggers=command.type==='trigger-rumble'?`，扳机左 ${percent(command.leftTrigger)}、右 ${percent(command.rightTrigger)}`:''
    lines.push(`最近完成的振动请求为${command.source}，${command.duration} 毫秒，${command.recovered?'回退至':''}${motor}${triggers}。`)
  }
  if(stats.pedals){
    const {profile,layout,values}=stats.pedals
    for(const field of pedalFields){
      const current=values[field][(stats.cursor+stats.times.length-1)%stats.times.length]
      const input=pedalDiagnostics(profile,field,values[field],stats.times,now,current,layout)
      const title=`分体${labels[field]} ${profile[field].toUpperCase()}　`
      const warning={unassigned:'未分配',unavailable:'当前布局缺少该输入',invalid:'信号异常，输出已归零'}[input.status]
      if(warning){lines.push(title+warning);continue}
      const summary=input.status==='recovering'?`近 2 秒无效读数 ${input.invalid} 次`:input.status==='sampling'?'采样中':`峰峰值 ${input.spread.toFixed(3)}`
      lines.push(`${title}原始 ${input.raw.toFixed(3)}　校准后 ${(input.output*100).toFixed(1)}%　${summary}${input.advice?'　'+input.advice:''}`)
    }
    lines.push('主设备读数')
  }
  for(const [index,field] of sensorFields(config).entries()){
    const code=config[field],title=labels[field]
    if(code==='-'){lines.push(`${title} 未分配`);continue}
    if(missingInput(code,stats.capabilities.layout)){lines.push(`${title} 当前布局缺少该输入，请重新分配。`);continue}
    const reading=windowStats(stats.values[index],stats.times,now)
    const sensor=(code[0]==='b'?'B':'A')+code.slice(1)
    const prefix=`${title} ${sensor}　`
    const current=stats.raw[index]
    if(!Number.isFinite(current)){
      lines.push(prefix+'信号异常，输出已归零。请检查接口或重新分配。');continue
    }
    if(reading.invalid){
      lines.push(prefix+`信号已恢复，近 2 秒无效读数 ${reading.invalid} 次。请静置至重新采样完成。`);continue
    }
    if(!reading.ready){lines.push(prefix+'采样中');continue}
    const movement=reading.spread>0.1
    if(movement){lines.push(prefix+'输入变化较大，松开后静置 2 秒');continue}
    const fluctuation=`峰峰值 ${reading.spread.toFixed(3)}`
    if(field==='steer'){
      const drift=reading.mean-config.center
      const advice=steeringOvertravel(reading,config)
      if(advice){lines.push(prefix+advice);continue}
      if(Math.abs(drift)>0.25){lines.push(prefix+'请回正后再测中点');continue}
      const travel=drift<0?config.center-config.steerLow:config.steerHigh-config.center
      stable=stableCenter(reading)
      if(Math.abs(drift)>travel*0.25){lines.push(prefix+'请回正后再测中点');continue}
      const suggestion=!fitsSteeringRange(reading.mean)?'　距离端点不足 0.1，请核对左右行程。':stable&&Math.abs(drift)>0.02?'　回正后可采用诊断中点':reading.spread*0.5>config.dead*travel?'　可增大死区':''
      lines.push(prefix+`中点偏差 ${drift.toFixed(3)}　${fluctuation}　当前偏差 ${(current-config.center).toFixed(3)}${suggestion}`)
      noise=steeringNoise(reading,config)
      if(noise){
        const result=noise.dead>config.dead?`建议将中心死区从 ${Math.round(config.dead*100)}% 调至 ${Math.round(noise.dead*100)}%`:'当前中心死区足够'
        lines.push(`静置最大偏移占单侧行程 ${(noise.peak*100).toFixed(1)}%，${result}。`)
      }else if(reading.span>=1500)lines.push(reading.count<24?'有效样本不足 24 次，暂不建议调整死区。':'请先回正并保持静止，偏移过大时重新校准中点。')
    }else{
      const assessment=pedalNoiseAssessment(reading,config,field)
      if(assessment?.dead)pedalDead[field]=assessment.dead
      const suggestion=assessment?.advice??(reading.spread>0.025?'请静置复测并检查输入。':'')
      lines.push(prefix+fluctuation+`　原始 ${current.toFixed(3)}　校准后 ${(calibratedInput(config,field,current)*100).toFixed(1)}%`+(suggestion?'　'+suggestion:''))
    }
  }
  const activity=stats.buttons.flatMap((event,index)=>event&&(event.presses||event.releases||event.invalid||event.down)?[
    `B${index} 按下 ${event.presses} 次 / 松开 ${event.releases} 次 · 峰值 ${event.peak.toFixed(2)} · 最近按住 ${Math.round(event.down?now-event.started:event.lastHold)} ms${event.invalid?` · 异常 ${event.invalid} 次`:''}`+
    (event.lastShort?` · 短于 ${shortSwitchMs} ms 的按下 ${event.shortPresses} 次 / 松开 ${event.shortGaps} 次`:'')
  ]:[])
  lines.push(activity.length?`按键采样：${activity.join('；')}`:'按键采样：尚无按键操作。')
  return {summary:lines.join('\n'),stable,noise,pedalDead}
}
function axisValue(mode,raw){
  if(mode==='b')return clamp(raw)
  return clamp(({p:raw,n:-raw,f:(1+raw)/2,r:(1-raw)/2})[mode]||0)
}
function pedalPosition(value,range){
  return range?clamp((value-range.rest)/(range.full-range.rest)):value
}
export function combinedPedals(index,rest,throttle,brake){
  if(!Number.isSafeInteger(index)||index<0||![rest,throttle,brake].every(value=>valid(value,-1,1)))return null
  if((throttle-rest)*(brake-rest)>=0)return null
  const result={}
  for(const [field,end] of [['throttle',throttle],['brake',brake]]){
    const mode=end>rest?'f':'r'
    const range={rest:axisValue(mode,rest),full:axisValue(mode,end)}
    if(range.full-range.rest<minimumTravel)return null
    result[field]=mode+index
    result[field+'Range']=range
  }
  return result
}
export function sharesFullAxis(profile){
  const {throttle,brake}=profile
  return /^[rf]\d+$/.test(throttle)&&/^[rf]\d+$/.test(brake)&&throttle.slice(1)===brake.slice(1)&&!!(profile.throttleRange||profile.brakeRange)
}
export function stablePedalPoint(state,value,now){
  if(!valid(value,-1,1)){
    state.count=0
    return false
  }
  if(!state.count||now-state.last>sampleGap||Math.max(value,state.high)-Math.min(value,state.low)>0.02){
    state.low=value;state.high=value;state.since=now;state.count=0
  }
  state.low=Math.min(state.low,value);state.high=Math.max(state.high,value)
  state.last=now;state.count++
  return state.count>=4&&now-state.since>=220
}
function mappedPedal(field){
  const code=config[field]
  return axisValue(code[0],rawInput(code))
}
function calibratedInput(profile,field,raw,linear=false){
  const mode=profile[field][0]
  if(!Number.isFinite(raw)||mode==='-')return 0
  if(field==='steer'){
    const travel=raw<profile.center?profile.center-profile.steerLow:profile.steerHigh-profile.center
    const corrected=(raw-profile.center)/Math.max(minimumTravel,travel)
    if(Math.abs(corrected)<=profile.dead)return 0
    return (mode==='i'?-1:1)*Math.sign(corrected)*clamp((Math.abs(corrected)-profile.dead)/(1-profile.dead))**profile.expo
  }
  const value=axisValue(mode,raw)
  if(!pedalFields.includes(field)&&!(field==='hand'&&usesHandAxis(profile)))return value
  const normalized=pedalPosition(value,profile[field+'Range'])
  const dead=profile[field+'Dead']
  const position=clamp((normalized-dead)/(1-dead))
  return linear?position:position**(profile[field+'Expo']??1)
}
function binding(field){
  return calibratedInput(config,field,rawInput(config[field]))
}
export function axisCandidates(field,axes,values){
  const candidates=[]
  const pedal=field==='throttle'||field==='brake'
  for(let index=0;index<values.length;index++){
    const start=axes[index],value=values[index]
    if(!valid(value,-1,1)){axes[index]=undefined;continue}
    if(!valid(start,-1,1)){axes[index]=value;continue}
    const delta=value-start
    const short=Math.abs(delta)<0.38-1e-7
    if(short&&(!monitored.includes(field)||Math.abs(delta)<0.16-1e-7))continue
    let mode
    if(field==='steer'){
      if(Math.abs(start)>0.65)continue
      mode=delta>0?'a':'i'
    }else if(pedal){
      const half=delta>0?'p':'n'
      const halfTravel=axisValue(half,value)-axisValue(half,start)
      const clipped=halfTravel<Math.abs(delta)-0.025
      mode=clipped&&Math.abs(delta)/2>=minimumTravel?(delta>0?'f':'r'):half
    }else if(start<-0.6)mode='f'
    else if(start>0.6)mode='r'
    else mode=delta>0?'p':'n'
    if(pedal&&Math.abs(axisValue(mode,value)-axisValue(mode,start))<minimumTravel)continue
    const travel=1-Math.sign(delta)*start
    candidates.push({code:mode+index,index,score:Math.abs(delta)/travel,short})
  }
  return candidates.sort((first,second)=>second.score-first.score)
}
function returnedToRest(sample,value,now,tolerance=0.03){
  if(Math.abs(value-sample.rest)>tolerance){sample.releasedAt=null;return false}
  sample.releasedAt??=now
  return now-sample.releasedAt>=35
}
function identifyShortTrigger(state,controller,now,partial){
  const {buttons,note,finish}=state
  state.last='';state.pendingButton=null
  const previous=state.shortButton
  state.shortButton=null
  if(partial.length>1){
    const hint=`${partial.map(index=>'B'+index).join('、')} 同时变化，请仅操作目标扳机。`
    if(note.textContent!==hint)note.textContent=hint
    return true
  }
  const index=partial[0]??previous?.index
  const value=controller.buttons[index]?.value
  if(!valid(value,0,1))return false
  let sample=previous?.index===index&&now-previous.last<=sampleGap?previous:null
  if(sample?.ready){
    sample.last=now;state.shortButton=sample
    if(returnedToRest(sample,value,now))finish('b'+index)
    return true
  }
  if(!partial.length)return false
  if(!sample||Math.abs(value-sample.value)>0.025)sample={index,value,rest:buttons[index],since:now,count:0}
  sample.last=now;sample.count++
  sample.ready=sample.count>=4&&now-sample.since>=320
  state.shortButton=sample
  const hint=sample.ready?`检测到短行程 B${index}，请完全松开扳机以确认。`:`检测到短行程 B${index}，请按到底并保持半秒。`
  if(note.textContent!==hint)note.textContent=hint
  return true
}
export function identifyBinding(state,controller,now){
  if(state.combined){state.sample(controller,now);return}
  const {axes,buttons,finish,deadline,note}=state
  const field=state.field==='hand'&&state.analogHand?'brake':state.field
  if(now>deadline){finish(null,'识别超时，已保留原分配。');return}
  const candidates=turnButtons.includes(field)?[]:axisCandidates(field,axes,controller.axes)
  const pedal=field==='throttle'||field==='brake'
  const pressed=[],partial=[]
  if(field!=='steer'&&!state.detectAxis){
    for(const [index,button] of controller.buttons.entries()){
      if(!valid(button?.value,0,1)){buttons[index]=undefined;continue}
      if(button.value<=0.2&&(!valid(buttons[index],0,0.2)||button.value<buttons[index]))buttons[index]=button.value
      if(!valid(buttons[index],0,0.2))continue
      if(button.value>=0.6)pressed.push('b'+index)
      else if(pedal&&state.field!=='hand'&&button.value-buttons[index]>=0.16-1e-7)partial.push(index)
    }
  }
  if(!candidates.length&&pressed.length&&partial.length){
    state.last='';state.pendingButton=null;state.shortButton=null
    const names=[...pressed.map(code=>code.toUpperCase()),...partial.map(index=>'B'+index)]
    const hint=`${names.join('、')} 同时变化，请仅保留目标按键或扳机。若始终联动，请手动分配。`
    if(note.textContent!==hint)note.textContent=hint
    return
  }
  if(!candidates.length&&!pressed.length&&(partial.length||state.shortButton)&&identifyShortTrigger(state,controller,now,partial))return
  state.shortButton=null
  if(pedal&&pressed.length===1&&!candidates.length){
    if(state.pendingButton!==pressed[0]||now-state.lastButtonFrame>sampleGap){
      state.pendingButton=pressed[0];state.buttonSince=now
    }
    state.lastButtonFrame=now
    state.last=''
    if(now-state.buttonSince<120)return
  }else state.pendingButton=null
  if(pressed.length&&(!candidates.length||!monitored.includes(field))){
    if(pressed.length===1){finish(pressed[0]);return}
    state.last=''
    const hint=`${pressed.join('、').toUpperCase()} 同时按下，请仅保留目标按键。若按键始终联动，请手动分配。`
    if(note.textContent!==hint)note.textContent=hint
    return
  }
  const [leader,second]=candidates
  if(second&&second.score>=leader.score*0.8){
    state.last=''
    const names=candidates.filter(item=>item.score>=leader.score*0.8).map(item=>'A'+item.index).join('、')
    const hint=`${names} 同时变化，请仅操作目标轴。若各轴始终联动，请手动分配。`
    if(note.textContent!==hint)note.textContent=hint
    return
  }
  if(!leader&&note.textContent!==state.prompt)note.textContent=state.prompt
  const continuing=leader&&leader.code===state.last&&now-state.lastAxisFrame<=sampleGap
  state.last=leader?.code;state.lastAxisFrame=now
  if(leader?.short){
    const value=controller.axes[leader.index]
    if(!continuing||!state.shortAxis||Math.abs(value-state.shortAxis.value)>0.025)state.shortAxis={value,since:now,count:0}
    const sample=state.shortAxis
    sample.count++
    const hint=`检测到 A${leader.index} 短行程，请推到底并保持半秒。`
    if(note.textContent!==hint)note.textContent=hint
    if(sample.count>=4&&now-sample.since>=320)finish(leader.code)
  }else{
    if(continuing&&!state.shortAxis)finish(leader.code)
    state.shortAxis=null
  }
}
function pairReleased(fields,profile,first,second){
  const [left,right]=fields
  if(Number.isFinite(first)&&Number.isFinite(second)){
    if(!releaseRequired.has(left)&&!releaseRequired.has(right))return true
    if(calibratedInput(profile,left,first,true)<0.1&&calibratedInput(profile,right,second,true)<0.1){
      releaseRequired.delete(left);releaseRequired.delete(right)
      return false
    }
  }
  releaseRequired.add(left);releaseRequired.add(right)
  return false
}
function sharedPedalsReady(){
  const profile=pedalSource?.profile??config
  const {throttle,brake}=profile
  if(throttle==='-'||brake==='-'||throttle[0]==='b'||brake[0]==='b'||throttle.slice(1)!==brake.slice(1))return true
  const raw=rawInput(throttle,pedalSource?pedalSource.pad:pad)
  return pairReleased(pedalFields,profile,raw,raw)
}
function drivingValue(field){
  const source=field==='throttle'||field==='brake'?pedalSource:null
  const profile=source?.profile??config
  const raw=rawInput(profile[field],source?source.pad:pad)
  if(!Number.isFinite(raw)){releaseRequired.add(field);return 0}
  if(!releaseRequired.has(field))return calibratedInput(profile,field,raw)
  const value=calibratedInput(profile,field,raw,true)
  if(value<0.1)releaseRequired.delete(field)
  return 0
}
function awaitingRelease(field,profile=config,raw=rawInput(profile[field])){
  return releaseRequired.has(field)&&calibratedInput(profile,field,raw,true)>=0.1
}
function heldControl(field){
  const value=drivingValue(field)
  previous[field]=value>(previous[field]?0.4:0.5)
  return previous[field]
}
function turnKeysReady(){
  if(config.turnLeft==='-'||config.turnRight==='-')return true
  if(pairReleased(turnButtons,config,rawInput(config.turnLeft),rawInput(config.turnRight)))return true
  previous.turnLeft=false;previous.turnRight=false
  return false
}
function resetSteeringGuard(){
  previous.steerReady=false;previous.steerSince=undefined
}
function steeringReady(raw,now,car){
  if(!Number.isFinite(previous.steerFrame)||now-previous.steerFrame>sampleGap)resetSteeringGuard()
  previous.steerFrame=now
  if(previous.steerReady&&Number.isFinite(raw))return true
  previous.steerReady=false
  const travel=raw<config.center?config.center-config.steerLow:config.steerHigh-config.center
  const centered=Number.isFinite(raw)&&Math.abs(raw-config.center)<=travel*Math.max(0.03,config.dead)&&Math.abs(wheelTarget(config,car,calibratedInput(config,'steer',raw)))<0.1
  if(!centered||now-previous.steerLast>sampleGap)previous.steerSince=undefined
  if(!centered)return false
  previous.steerLast=now
  previous.steerSince??=now
  previous.steerReady=now-previous.steerSince>=35
  return previous.steerReady
}
function showReconnectStatus(axisReady,connectionLost){
  const resume=get('resume')
  if(!resume)return
  let status=get('reconnectStatus')
  if(!status&&!connectionLost)return
  if(!status){
    status=document.createElement('p')
    status.id='reconnectStatus';status.setAttribute('role','status')
    resume.parentElement.before(status)
  }
  const title=!pad?'手柄已断开':pedalSource&&!pedalSource.pad?'分体踏板已断开':'手柄已连接'
  if(get('title').textContent!==title)get('title').textContent=title
  const issues=[]
  if(!pad)issues.push('可重新连接手柄，或用键盘继续驾驶。')
  else{
    if(config.steer!=='-'&&!axisReady&&(!missingInput(config.steer,activeLayout)||config.turnLeft==='-'&&config.turnRight==='-'))issues.push(Number.isFinite(rawInput(config.steer))?'请先将转向轴回正。':'转向轴读数不可用。')
    if(pedalSource&&!pedalSource.pad)issues.push('分体踏板已断开，请返回车库重新配对。')
    const waiting=gatedInputs.filter(field=>{
      const source=pedalFields.includes(field)?pedalSource:null
      const profile=source?.profile??config
      return awaitingRelease(field,profile,rawInput(profile[field],source?source.pad:pad))
    })
    if(waiting.length)issues.push(`请先松开${waiting.map(field=>labels[field]).join('、')}。`)
  }
  const message=issues.join('')||'请核对当前手柄，确认后继续驾驶。'
  if(status.textContent!==message)status.textContent=message
}
function offlineMessage(){
  return scanNote||(selected?'等待所选手柄重连。也可在输入设备中改选其他手柄。':'连接手柄后按任意键激活。未被浏览器识别时可用键盘。')
}
function announceInput(){
  const status=get('readingSummary')
  if(!pad){status.textContent=offlineMessage();return}
  const readings=Object.entries(labels).filter(([field])=>!pedalSource||!pedalFields.includes(field)).map(([field,label])=>{
    const code=config[field],raw=rawInput(code)
    if(code==='-')return `${label}未分配`
    if(missingInput(code,activeLayout))return `${label}当前布局缺少该输入`
    if(!Number.isFinite(raw))return `${label}信号异常`
    const value=Math.round(binding(field)*100)
    if(field==='steer'){
      const direction=value?`转向向${value<0?'左':'右'} ${Math.abs(value)}%`:'转向回正'
      return previous.steerReady?direction:direction+'，请先回正并稍作停留'
    }
    if(awaitingRelease(field,config,raw))return `${label} ${value}%，需先松开`
    return `${label} ${value}%`
  })
  status.textContent=`接口 ${pad.index+1}，${readings.join('，')}。${pedalSource?get('pedalReading').textContent:''}`
}
function showDevices(){
  const select=get('deviceList')
  const paired=!!(pedalSource&&pad)
  const automatic=new Option(paired?'自动选择（请先解除踏板配对）':'自动选择',-1)
  automatic.disabled=paired
  select.replaceChildren(automatic)
  for(const item of devices)select.add(new Option(`${item.id} · 接口 ${item.index+1} · 配置 ${item.slot}`,item.index))
  if(selected&&!pad)select.add(new Option('等待所选手柄重连',-2))
  select.value=selected?pad?.index??-2:-1
  const active=devices.find(entry=>entry.key===device)
  const label=active?`当前接口 ${active.index+1}，配置 ${active.slot}，${layoutName(activeLayout)}`:offlineMessage()
  select.setAttribute('aria-description',label)
  get('findPad').disabled=!devices.length
  get('padOptions').inert=!!deviceSearch
  showPedalSource()
}
function showPedalSource(){
  const select=get('pedalSource')
  if(!select)return
  get('pedalPairing').hidden=!pad||(!pedalSource&&devices.length<2)
  select.replaceChildren(new Option('使用主设备',-1))
  for(const item of devices){
    if(item.key===device)continue
    select.add(new Option(`${item.id} · 接口 ${item.index+1} · 配置 ${item.slot}`,item.index))
  }
  if(pedalSource&&!pedalSource.pad)select.add(new Option('配对已中断，请重新选择',-2))
  select.value=pedalSource?.pad?pedalSource.index:pedalSource?-2:-1
  const scope=get('pedalScope')
  if(scope)scope.hidden=!pedalSource
  showPedalReading()
  showTriggerMapping()
}
function showTriggerMapping(){
  const hint=get('triggerMapping')
  if(!hint)return
  for(const field of pedalFields)get('adjust'+field+'Motor').disabled=!!pedalSource
  if(!config.rumble||!config.strength){
    hint.textContent='当前驾驶振动已关闭。请开启路感振动并将驾驶振动强度调至 0% 以上。'
    return
  }
  if(pedalSource){
    hint.textContent='使用分体踏板时，主设备仅接收握把路感。可用单侧试振单独检查扳机马达。'
    return
  }
  const mapping=side=>{
    if(!config[side+'TriggerGain'])return '振动比例为 0%'
    const sources=pedalFields.filter(field=>motorSide(config,field,activeLayout)===side).map(field=>labels[field])
    return sources.length?'接收'+sources.join('和'):'无驾驶反馈'
  }
  const guidance=activeLayout?.mapping==='standard'?'使用自定义按键或轴时可手动指定左右马达。':'非标准布局不会自动按 B6、B7 分配扳机，请手动指定左右马达。'
  hint.textContent=`左扳机${mapping('left')}，右扳机${mapping('right')}。${guidance}单侧试振使用驾驶强度和该侧比例。`
}
function showPedalReading(){
  const output=get('pedalReading')
  if(!output)return
  const describe=field=>{
    const {profile,pad:controller}=pedalSource,code=profile[field]
    const raw=rawInput(code,controller)
    const value=calibratedInput(profile,field,raw)
    const status=code==='-'?'未分配':!Number.isFinite(raw)?'不可用':awaitingRelease(field,profile,raw)?'需先松开':`${Math.round(value*100)}%`
    return `${labels[field]} ${code} ${status}`
  }
  const message=!pedalSource?'':!pedalSource.pad?'主设备或踏板的连接或布局已变化。油门和刹车已归零，请重新选择。':`驾驶使用接口 ${pedalSource.index+1} 的${describe('throttle')}、${describe('brake')}。硬件诊断可查看分体踏板的波动，重新校准前请先将踏板选为主设备。${pedalSource.warning}`
  if(output.textContent!==message)output.textContent=message
}
export function pairPedals(index){
  const entry=devices.find(item=>item.index===index)
  if(!activeDeviceReady()||deviceSearch||suspended||document.hidden)return false
  if(index!==-1&&(!entry||device===entry.key))return false
  if(entry){
    const {key,pad:controller}=entry
    const profile=loadProfile(keyForLayout(key,controller))
    const warning=pedalWarnings(profile,controller)
    pedalSource={primary:device,key,index,pad:controller,layout:padLayout(controller),profile,warning}
    selected=device
  }else pedalSource=null
  if(learning?.combined||learning?.detectAxis)learning.finish(null,'踏板设备已切换，共轴采集已取消。原分配和行程不变。')
  if(diagnostics)resetDiagnostics()
  releaseRequired.add('throttle');releaseRequired.add('brake')
  if(get('deviceList'))showDevices()
  return true
}
function checkPedals(){
  if(!pedalSource?.pad)return
  const {key,index,layout,disconnected}=pedalSource
  const connected=devices.find(entry=>entry.key===key&&entry.index===index)
  if(!disconnected&&connected&&matchesLayout(layout,connected.pad)){
    pedalSource.pad=connected.pad
    return
  }
  rememberSensors('踏板断开前')
  pedalSource.pad=null
  releaseInput();showPedalSource()
  return true
}
export function searchByControl(entries,now,announce){
  const deadline=now+12000
  const pads=entries.map(({key,index,pad})=>({key,index,layout:padLayout(pad),rest:Array.from(pad.buttons,button=>valid(button?.value,0,0.2)?button.value:undefined),axes:Array.from(pad.axes)}))
  let lastControl,lastTime,returning
  return (current,time)=>{
    if(time>=deadline)return {message:'查找超时，未更改所选手柄。'}
    if(current.length!==pads.length||current.some(({key,index,pad},position)=>{
      const saved=pads[position]
      return saved.key!==key||saved.index!==index||!matchesLayout(saved.layout,pad)
    }))return {message:'设备或布局已变化，请重新查找。'}
    if(time-lastTime>sampleGap){
      if(returning)announce?.('采样中断，请重新操作目标手柄。')
      lastControl=null;returning=null
    }
    const conflict={message:'多只手柄同时响应，请松开按键并回正后重新查找。'}
    let candidate,control
    for(const [position,entry] of current.entries()){
      const {rest,axes}=pads[position]
      for(const [index,button] of entry.pad.buttons.entries()){
        const value=button?.value
        if(!valid(value,0,1)){
          rest[index]=undefined
          if(returning?.trigger&&returning.position===position&&returning.index===index)return {message:'扳机信号异常，请松开后重新查找。'}
          continue
        }
        if(value<=0.2)rest[index]=Math.min(rest[index]??1,value)
        if(rest[index]===undefined||value-rest[index]<0.16-1e-7)continue
        if(candidate&&candidate!==entry)return conflict
        candidate=entry
        if(value>=0.7)control='B'+index
        else if(!control)control={position,index,trigger:true,rest:rest[index],value}
      }
      for(const [index,start] of axes.entries()){
        const value=entry.pad.axes[index]
        if(!valid(value,-1,1)||!valid(start,-1,1)){
          axes[index]=value
          if(!returning?.trigger&&returning?.position===position&&returning.index===index)return {message:'轴信号异常，请回正后重新查找。'}
          continue
        }
        const movement=value-start
        if(Math.abs(movement)<0.16||candidate===entry&&typeof control==='string')continue
        if(candidate&&candidate!==entry)return conflict
        candidate=entry
        control={position,index,direction:Math.sign(movement),rest:start}
      }
    }
    lastTime=time
    if(returning){
      const {position,index}=returning,entry=current[position]
      if(candidate&&candidate!==entry)return conflict
      if(returning.trigger){
        if(returnedToRest(returning,entry.pad.buttons[index].value,time))return {candidate:entry,message:`已选中接口 ${entry.index+1} · 配置 ${entry.slot}，B${index} 已松开。`}
        return
      }
      if(returnedToRest(returning,entry.pad.axes[index],time,0.04))return {candidate:entry,message:`已选中接口 ${entry.index+1} · 配置 ${entry.slot}，A${index} 已回正。`}
      return
    }
    if(!candidate){lastControl=null;return}
    const button=typeof control==='string'
    const name=button?control:control.trigger?'T'+control.index:`A${control.index}:${control.direction}`
    const key=`${candidate.index}:${name}`
    if(lastControl?.key!==key||control.trigger&&Math.abs(lastControl.value-control.value)>0.025)lastControl={key,since:time,count:0,value:control.value}
    lastControl.count++
    if(button&&lastControl.count>=2)return {candidate,message:`已选中接口 ${candidate.index+1} · 配置 ${candidate.slot}，请松开 ${control}。`}
    if(!button&&lastControl.count>=4&&time-lastControl.since>=(control.trigger?320:160)){
      returning=control
      const action=control.trigger?`请完全松开 B${control.index} 扳机。`:`请将 A${control.index} 轴回到起始位置。`
      announce?.(`检测到接口 ${candidate.index+1}，${action}`)
    }
  }
}
function endDeviceSearch(message){
  deviceSearch=null
  const find=get('findPad')
  if(!find)return
  find.textContent='操作选择手柄';find.setAttribute('aria-pressed','false')
  get('padOptions').inert=false
  get('findNote').textContent=message
}
function pedalOverlap(profile,fields=pedalFields){
  let minimum=-1,maximum=1
  for(const field of fields){
    const mode=profile[field][0]
    const {rest,full}=profile[field+'Range']??{rest:0,full:1}
    const dead=profile[field+'Dead']??0
    const onset=0.01**(1/(profile[field+'Expo']??1))
    const threshold=rest+(full-rest)*(dead+onset*(1-dead))
    const axis=mode==='p'?threshold:mode==='n'?-threshold:mode==='f'?2*threshold-1:1-2*threshold
    if((full>rest)===(mode==='p'||mode==='f'))minimum=Math.max(minimum,axis)
    else maximum=Math.min(maximum,axis)
  }
  if(maximum<=minimum)return null
  const value=(maximum+minimum)/2
  const output=field=>Math.round(calibratedInput({...profile,[field+'Dead']:profile[field+'Dead']??0},field,value)*100)
  return `读数 ${value.toFixed(3)} 时${fields.map(field=>`${labels[field]} ${output(field)}%`).join('、')} 同时生效，请核对半轴方向与校准行程。`
}
export function pedalWarnings(profile,controller){
  const layout=padLayout(controller)
  const missing=pedalFields.filter(field=>profile[field]==='-'||missingInput(profile[field],layout))
  if(missing.length)return `请先在「输入设备」中选中踏板并分配${missing.map(field=>labels[field]).join('、')}。`
  const {throttle,brake}=profile
  if(throttle[0]==='b'||brake[0]==='b')return throttle===brake?'油门和刹车分配到同一按键，请检查踏板设置。':''
  if(throttle.slice(1)!==brake.slice(1))return ''
  return pedalOverlap(profile)||''
}
export function mappingWarnings(profile,controller){
  const warnings=[],sources=new Map()
  for(const [field,title] of Object.entries(labels)){
    const code=profile[field]
    if(!code||code==='-')continue
    const button=code[0]==='b',index=Number(code.slice(1)),name=(button?'B':'A')+index
    if(index>=(button?controller.buttons:controller.axes).length){warnings.push(`${title}的 ${name} 当前不可用。`);continue}
    if(button&&shortcuts[index])warnings.push(`${title}使用 ${name}，已停用「${shortcuts[index]}」快捷键。`)
    if(!sources.has(name))sources.set(name,[])
    sources.get(name).push({mode:code[0],title,field})
  }
  for(const [name,bindings] of sources){
    if(bindings.length<2)continue
    const modes=bindings.map(item=>item.mode).sort().join('')
    if(name[0]==='A'){
      const analog=bindings.filter(item=>pedalFields.includes(item.field)||item.field==='hand'&&usesHandAxis(profile))
      for(let first=0;first<analog.length;first++)for(let second=first+1;second<analog.length;second++){
        const pair=[analog[first].field,analog[second].field]
        const conflict=pedalOverlap(profile,pair)
        if(conflict)warnings.push(`${name} 同时控制${pair.map(field=>labels[field]).join('、')}。${conflict}`)
      }
      if(bindings.length===analog.length)continue
    }
    if(modes==='np')continue
    for(const mode of new Set(modes)){
      const duplicate=shortcutPriority.filter(field=>bindings.some(item=>item.mode===mode&&item.field===field))
      if(duplicate.length<2)continue
      warnings.push(`${name} 重复分配给${duplicate.map(field=>labels[field]).join('、')}，同时触发时仅执行${labels[duplicate[0]]}。`)
    }
    if(new Set(modes).size===1&&bindings.every(item=>shortcutPriority.includes(item.field)))continue
    warnings.push(`${name} 同时控制${bindings.map(item=>item.title).join('、')}，请确认是否需要联动。`)
  }
  return warnings
}
export function shortcutEdge(state,field,down,now,delay){
  const wasDown=state[field]
  state[field]=down
  if(!down||wasDown!==false)return false
  if(!delay)return true
  const key=field+'Next'
  if(now<state[key])return false
  state[key]=now+delay
  return true
}
function blockUntilReleased(field,down){
  const key='edge:'+field
  if(!releaseRequired.has(key))return false
  if(!down)releaseRequired.delete(key)
  previous[field]=down
  return true
}
function paddleRequest(now){
  const keyUp=keys.paddle('KeyE',now),keyDown=keys.paddle('KeyQ',now)
  const up=config.shiftUp!=='-'&&heldControl('shiftUp')||keyUp
  const down=config.shiftDown!=='-'&&heldControl('shiftDown')||keyDown
  const upBlocked=blockUntilReleased('shiftUp',up),downBlocked=blockUntilReleased('shiftDown',down)
  const rise=!upBlocked&&shortcutEdge(previous,'upEdge',up,now,config.debounce)
  const fall=!downBlocked&&shortcutEdge(previous,'downEdge',down,now,config.debounce)
  if(get('dialog').open||previous.pause||previous.reset||up&&down){
    previous.paddle=null
    return
  }
  if(rise||fall){
    previous.paddle={direction:rise?1:-1}
    previous.paddleUntil=now+120
  }
  if(now>=previous.paddleUntil)previous.paddle=null
  return previous.paddle
}
export function wheelTarget(profile,car,position){
  if(!car||!profile.wheelSteer||!profile.wheelTravel)return position
  return clamp(position*Math.max(1,profile.wheelTravel/steeringTravel(car)),-1,1)
}
function showWheelTravel(car){
  const note=get('wheelTravelNote')
  if(!note)return
  const enabled=config.wheelSteer&&config.wheelTravel&&car
  note.hidden=!enabled
  if(!enabled)return
  const travel=steeringTravel(car),available=config.wheelTravel
  const scale=Math.min(1,travel/available)
  const limit=(config.dead+(1-config.dead)*scale**(1/config.expo))*available/2
  const raw=rawInput(config.steer)
  const target=Math.round(wheelTarget(config,car,calibratedInput(config,'steer',raw))*travel/2)
  const reading=config.steer==='-'?'请先分配转向轴。':!Number.isFinite(raw)?'转向信号异常，当前目标不可用。':`当前目标 ${target}°。`
  const tip=available<travel?'硬件行程较短，整个轴对应车型全行程。':config.dead||config.expo!==1?'死区 0%、曲线指数 1.00 时转角可直接对齐。':''
  const text=`${car.name} 估算总转角 ${travel}°，实体盘从中点左右各转约 ${Math.round(limit)}° 打满。${reading}${available>travel&&config.rumble&&config.strength?'驾驶时打满会请求短振一次。':''}${tip}`
  if(note.textContent!==text)note.textContent=text
}
export function poll(action,car){
  const changed=scanDevices()
  let result
  if(deviceSearch){
    if(!get('dialog').open||!get('live')||suspended||document.hidden)endDeviceSearch('')
    else{
      result=changed||dirtyList?{message:'设备已变化，请重新查找。'}:deviceSearch(devices,performance.now())
      if(result){
        endDeviceSearch(result.message)
        if(result.candidate){
          selected=result.candidate.key;dirtyList=true
          for(const field of gatedInputs)releaseRequired.add(field)
        }
      }
    }
  }
  const entry=devices.find(item=>item.key===(selected||device))??(selected?undefined:devices[0])
  const key=entry?.key||''
  const layoutChanged=entry&&device===key&&activeIndex===entry.index&&!matchesLayout(activeLayout,entry.pad)
  let connectionLost=false
  if(disconnected||device!==key||activeIndex!==entry?.index||layoutChanged){
    if(pad){rememberSensors(layoutChanged?'布局变更前':devices.some(item=>item.key===device)?'切换前':'断开前');releaseInput();connectionLost=true}
    else if(entry){for(const field of gatedInputs)releaseRequired.add(field);for(const field of edgeInputs)releaseRequired.add('edge:'+field)}
    if(pedalSource&&selected===pedalSource.primary)pedalSource.pad=null
    else pedalSource=null
    device=key;previous={};disconnected=false;pad=entry?.pad;activeIndex=entry?.index;lastFeedback='';motorHistory={};lastMotorCommand=null
    layoutNotice=layoutChanged?`输入布局已从 ${layoutName(activeLayout)} 改为 ${layoutName(padLayout(pad))}。请重新核对按键与踏板。`:''
    activeLayout=pad?padLayout(pad):null
    profileKey=pad?keyForLayout(device,pad):''
    config=profileKey?loadProfile(profileKey):{...defaults}
    get('device').textContent=pad?'手柄已连接':'手柄设置'
    if(get('dialog').open&&get('live')){
      const restoreFocus=get('contents').contains(document.activeElement)
      padSettings()
      if(restoreFocus&&!result?.candidate)get('deviceList').focus()
    }
  }else{
    pad=entry?.pad
    if((changed||dirtyList)&&get('deviceList'))showDevices()
  }
  dirtyList=false
  if(checkPedals())connectionLost=true
  if(connectionLost){
    action('lost')
    if(get('dialog').open)showReconnectStatus(false,true)
  }
  if(suspended||document.hidden)return {steer:0,throttle:0,brake:0,hand:false}
  const now=performance.now(),steeringRaw=rawInput(config.steer)
  const axisReady=steeringReady(steeringRaw,now,car)
  if(get('dialog').open&&!connectionLost)showReconnectStatus(axisReady,false)
  const configuring=get('dialog').open&&get('live')
  if(configuring){
    if(result){
      get('findNote').textContent=result.message
      if(result.candidate)get('findPad').focus({preventScroll:true})
    }
    if(learning&&pad)identifyBinding(learning,pad,performance.now())
    if(get('sensorPanel')?.open)sampleDiagnostics(car)
    refreshCalibration?.(false)
    const live=get('live')
    const raw=pad?`接口 ${pad.index+1}　轴 ${Array.from(pad.axes,(value,index)=>`A${index} ${valid(value,-1,1)?value.toFixed(2):'异常'}`).join('  ')||'—'}\n按键 ${pad.buttons.map((button,index)=>valid(button?.value,0,1)&&button.value>0.015?`B${index} ${button.value.toFixed(2)}`:'').filter(Boolean).join('  ')||'—'}`:offlineMessage()
    if(live.textContent!==raw)live.textContent=raw
    for(const field of Object.keys(labels)){
      const output=get('out'+field),text=Math.round(binding(field)*100)+'%'
      if(output.textContent!==text)output.textContent=text
    }
    if(pedalSource)showPedalReading()
    showWheelTravel(car)
    const waiting=gatedInputs.filter(field=>!(pedalSource&&pedalFields.includes(field))&&awaitingRelease(field))
    const steeringHint=!axisReady&&Number.isFinite(steeringRaw)?'请将转向轴回正并稍作停留，恢复前可用键盘转向。':''
    const recovery=get('inputRecovery'),message=steeringHint+(waiting.length?`请先松开${waiting.map(field=>labels[field]).join('、')}，曲线处理前的行程低于 10% 后恢复驾驶输入。`:'')
    if(recovery.textContent!==message){recovery.textContent=message;recovery.hidden=!message}
  }else{learning=null;diagnostics=null}
  for(const field of shortcutPriority){
    if(!Number.isFinite(rawInput(config[field]))){previous[field]=undefined;continue}
    const down=binding(field)>(previous[field]===true?0.35:0.6)
    if(blockUntilReleased(field,down))continue
    if(!shortcutEdge(previous,field,down,now,configuring?0:config.debounce)||configuring)continue
    if(field==='heat'&&(get('dialog').open||get('hud')?.hidden!==false))continue
    if((field!=='pause'&&previous.pause)||shortcutPriority.find(other=>config[other]===config[field])!==field)continue
    action(field)
  }
  for(const [field,index] of Object.entries(menuButtons)){
    const button=pad?.buttons[index]
    if(!valid(button?.value,0,1)){previous[field]=undefined;continue}
    const down=button.pressed
    if(blockUntilReleased(field,down))continue
    if(shortcutEdge(previous,field,down,now,configuring?0:config.debounce)&&!configuring&&!previous.pause&&!Object.keys(labels).some(control=>config[control]==='b'+index))action(field)
  }
  const held=(...codes)=>Number(codes.some(code=>keys.has(code)))
  if(get('dialog').open)pauseFeedback()
  const ready=sharedPedalsReady()
  const throttle=ready?drivingValue('throttle'):0,brake=ready?drivingValue('brake'):0,analog=usesHandAxis(config)
  const hand=analog?drivingValue('hand'):heldControl('hand')
  const keySteer=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')
  const turnsReady=turnKeysReady()
  const left=turnsReady&&heldControl('turnLeft'),right=turnsReady&&heldControl('turnRight')
  const steer=keySteer||(left||right?Number(right)-Number(left):axisReady?calibratedInput(config,'steer',steeringRaw):0)
  const input={steer,throttle:held('KeyW','ArrowUp')||throttle,brake:held('KeyS','ArrowDown')||brake,hand:keys.has('Space')||(!analog&&hand)}
  if(analog&&!input.hand)input.handTravel=hand
  if(config.wheelSteer&&!keySteer&&!left&&!right&&axisReady){
    input.wheelSteer=true
    input.steer=wheelTarget(config,car,input.steer)
  }
  feedbackState.wheelTarget=input.wheelSteer&&car&&config.wheelTravel>steeringTravel(car)?input.steer:null
  if(config.drs!=='-')input.drs=heldControl('drs')
  const paddle=paddleRequest(now)
  if(paddle)input.paddle=paddle
  return input
}
export function padSettings(){
  learning=null;deviceSearch=null
  const expanded=get('sensorPanel')?.open||false
  const node=get('contents')
  node.innerHTML=`<style>
    #bindings .mappingRow{display:grid;grid-template-columns:minmax(5em,1fr) minmax(0,1.75fr) auto 3em;gap:6px}
    @media(max-width:459px){
      #bindings .mappingRow{grid-template-columns:minmax(0,1fr) auto}
      #bindings .mappingRow output{grid-area:1/2;justify-self:end}
      #bindings .mappingRow select,#bindings .mappingRow button{min-height:44px}
    }
  </style><p id="layoutHint" style="overflow-wrap:anywhere"></p>
    <div class="row"><label for="deviceList">输入设备</label><select id="deviceList" aria-label="输入设备"></select></div><div class="raw" id="live" style="white-space:pre-wrap" aria-live="off"></div><p id="inputRecovery" role="status" hidden></p>
    <div class="buttons"><button id="findPad" aria-pressed="false" aria-controls="deviceList" aria-describedby="findNote">操作选择手柄</button><button id="readInputs" aria-controls="readingSummary">读取当前输入</button></div><p id="findNote" role="status"></p><p id="readingSummary" role="status" aria-atomic="true"></p>
    <div id="padOptions"><div id="pedalPairing" hidden><div class="row"><label for="pedalSource">分体踏板</label><select id="pedalSource" aria-describedby="pedalHelp"></select></div>
    <p id="pedalHelp">先在「输入设备」中选中踏板，分配并校准油门和刹车。再将方向盘设为主设备，在这里选用踏板。配对仅在本页有效，期间固定主设备。</p><p id="pedalReading" aria-live="off"></p></div>
    <details id="sensorPanel"><summary style="cursor:pointer">硬件诊断 · 轴行程与静置波动</summary><p>转动各轴观察累计范围。回正、松开踏板并静置 2 秒，查看原始读数的偏差与峰峰值。浏览器采样无法测出硬件轮询率。</p>
    <div id="sensorMeters" aria-label="校准后输入" role="group" hidden></div>
    <div class="raw" id="diagnostics" style="white-space:pre-wrap"></div><div class="buttons"><button id="resetDiagnostics">重新采样</button><button id="useDiagnosticCenter" disabled>使用稳定诊断中点</button><button id="applyDead" disabled>采用建议死区</button><button id="captureSensors" disabled>记录快照</button><button id="clearSnapshot" hidden>清除快照</button></div>
    <div class="buttons"><button id="applyDeadthrottle" hidden></button><button id="applyDeadbrake" hidden></button></div><p id="deadNote" role="status"></p>
    <p id="reportHint">保存本轮轴行程、按键统计、近两秒原始与校准后曲线、浏览器采样间隔、映射与振动能力。若已配对分体踏板，还会保存其油刹曲线。文件仅下载到本机，默认省略设备标识。</p>
    <label class="row"><input type="checkbox" id="reportIdentity" autocomplete="off">本次附上设备标识（可能包含序列号）</label>
    <div class="buttons"><button id="exportSensors" aria-describedby="reportHint" disabled>保存诊断报告</button></div><p id="reportNote" role="status"></p>
    <div class="raw" id="sensorSnapshot" style="white-space:pre-wrap" hidden></div><div class="buttons"><button id="exportSnapshot" hidden>保存快照报告（不含设备标识）</button></div></details><p id="saveNote" role="status" hidden></p>
    <p>先回正并松开按键与踏板，点击「识别」后操作对应控件。手动选择或识别的按键优先于菜单快捷键。</p><p id="mappingWarnings" role="status" style="white-space:pre-wrap"></p>
    <p id="pedalScope" hidden>当前使用分体踏板。下方映射、校准、死区和曲线只影响主设备。要调整分体踏板，请先在「输入设备」中选中踏板。</p><div id="bindings"></div>
    <p>先回正并设定转向中点，再分别向左、向右打满并记录。重新分配输入会清除对应校准。</p>
    <div class="buttons"><button id="zero">设为转向中点</button><button id="steerLeft">记录最左</button><button id="steerRight">记录最右</button><button id="clearSteer">清除转向校准</button></div><p id="steerNote" role="status"></p>
    <div class="buttons"><button id="startTravel" aria-pressed="false">往返采集左右行程</button><button id="applyTravel" hidden>保存两侧行程</button></div><p id="travelNote" role="status"></p>
    <p>松开扳机、踏板或手刹后点击校准。踩到底并保持半秒，再松开半秒，即可核对并保存行程。也可以保持踩到底直接确认。</p>
    <div class="buttons"><button id="calibrateThrottle">校准油门</button><button id="calibrateBrake">校准刹车</button><button id="calibrateHand">校准手刹</button><button id="cancelPedal" hidden>取消本次校准</button><button id="clearRanges">清除踏板和手刹校准</button></div><p id="rangeNote" role="status"></p>
    <details id="combinedPedals" hidden><summary style="cursor:pointer">油门与刹车共用一根轴</summary>
    <p>仅适用于踩油门和刹车时同一轴向相反方向移动的设备。分别踩到底，两侧与松开位置的原始差值都要达到 0.20。保存后将覆盖主设备的油门和刹车分配及行程。</p>
    <label class="row">共用轴<select id="combinedAxis"></select></label><output id="combinedReading" aria-live="off"></output>
    <div id="combinedPreview" hidden><label class="row">油门预览<meter min="0" max="1" id="combinedThrottle"></meter><output id="previewThrottle" aria-live="off"></output></label>
    <label class="row">刹车预览<meter min="0" max="1" id="combinedBrake"></meter><output id="previewBrake" aria-live="off"></output></label></div>
    <div class="buttons"><button id="combinedDetect" aria-pressed="false">识别共用轴</button><button id="combinedStep">开始共轴校准</button><button id="combinedCancel" hidden>取消共轴校准</button></div><p id="combinedNote" role="status"></p></details>
    <p id="motorInfo"></p><div class="row"><label for="pulseType">模拟路感</label><select id="pulseType"></select><div class="buttons"><button id="pulsePreview">体验</button></div></div>
    <div class="buttons"><button id="vibrate">试振</button><button id="defaultPad">恢复默认</button><button id="exportPad">导出当前配置</button><button id="importPad">导入配置</button><button id="undoProfile">撤销覆盖</button><input id="importProfile" type="file" accept="application/json,.json" hidden></div><p id="padNote" role="status"></p>
    <p id="profileNote" role="status" tabindex="-1" style="overflow-wrap:anywhere"></p><div id="profilePreview" hidden><div id="profileDiff" class="raw" style="white-space:pre-wrap"></div>
    <label id="confirmTargetRow" class="row" hidden><input id="confirmTarget" type="checkbox">我已核对目标手柄的配置编号与输入布局。</label>
    <div class="buttons"><button id="cancelProfile" aria-describedby="profileDiff">取消导入</button><button id="applyProfile" aria-describedby="profileDiff">确认覆盖当前配置</button></div></div></div>`
  const layoutHint=get('layoutHint')
  if(!pad)layoutHint.textContent='浏览器识别到按键或轴后即可分配操作。'
  else{
    let help='请逐项识别转向、油门和刹车，核对轴与按键编号后再校准行程。'
    if(!activeLayout.axes)help='此设备仅提供按键。请分配「按键左转」与「按键右转」，或使用键盘 A 和 D。'
    else if(!activeLayout.buttons)help='此设备仅提供轴。若是独立踏板，请先分配并校准油门和刹车，再切回方向盘配对分体踏板。'
    else if(activeLayout.mapping==='standard')help='默认左摇杆转向，RT 加速，LT 刹车，A 手刹，Y 视角，X 复位，Start 开始或暂停。'
    layoutHint.textContent=`${layoutName(activeLayout)}。${help}设置按设备和布局单独保存。`
  }
  const discardPreview=backupControls()
  sensorMeters=buildSensorMeters()
  function showWarnings(){
    const warnings=get('mappingWarnings')
    warnings.textContent=pad?[layoutNotice,...mappingWarnings(config,pad)].filter(Boolean).join('\n'):''
    warnings.hidden=!warnings.textContent
  }
  showWarnings()
  get('readInputs').onclick=announceInput
  const find=get('findPad')
  find.onclick=()=>{
    if(deviceSearch){endDeviceSearch('查找已取消，未更改所选手柄。');return}
    if(suspended||document.hidden||dirtyList||disconnected)return
    learning?.finish(null);refreshCalibration?.(true);discardPreview()
    deviceSearch=searchByControl(devices,performance.now(),message=>{get('findNote').textContent=message})
    find.textContent='取消查找';find.setAttribute('aria-pressed','true')
    get('padOptions').inert=true
    get('findNote').textContent='请在 12 秒内，松开再按住目标手柄上的任意按键。也可转动方向盘、踩下踏板或按住短行程扳机，保持半秒再回到起始位置。'
  }
  showDevices()
  get('pedalSource').onchange=event=>{
    const index=Number(event.target.value)
    if(!pairPedals(index)){showPedalSource();return}
    learning?.finish(null);refreshCalibration?.(true);discardPreview()
  }
  resetDiagnostics()
  const panel=get('sensorPanel')
  panel.open=expanded
  panel.ontoggle=()=>{
    if(!panel.isConnected)return
    if(!panel.open)resetDiagnostics()
  }
  showSnapshot()
  const sampling=()=>diagnostics&&panel.open&&!suspended&&!document.hidden&&activeDeviceReady()&&performance.now()-diagnostics.now<=sampleGap
  get('captureSensors').onclick=()=>{
    if(sampling())rememberSensors('手动记录')
    else get('reportNote').textContent='采样已中断，请等待新读数后再记录。'
  }
  get('exportSensors').onclick=()=>{
    const note=get('reportNote'),identity=get('reportIdentity'),includeIdentity=identity.checked
    identity.checked=false
    if(!sampling()){
      note.textContent='采样已中断，请等待新读数后再保存。';return
    }
    const report=controllerReport(diagnostics,config,pad,includeIdentity)
    try{
      downloadJSON(report,`apex6-pad-diagnostics-${new Date().toISOString().replace(/[:.]/g,'-')}.json`)
      note.textContent=`已请求下载诊断报告，${includeIdentity?'本次包含':'未包含'}设备标识。`
    }catch{note.textContent='浏览器无法保存报告，请检查文件下载权限。'}
  }
  get('exportSnapshot').onclick=()=>{
    if(!sensorSnapshot)return
    const note=get('reportNote')
    get('reportIdentity').checked=false
    try{
      downloadJSON(sensorSnapshot.report,`apex6-pad-snapshot-${new Date().toISOString().replace(/[:.]/g,'-')}.json`)
      note.textContent='已请求下载快照报告，未包含设备标识。'
    }catch{note.textContent='浏览器无法保存报告，请检查文件下载权限。'}
  }
  get('clearSnapshot').onclick=()=>{sensorSnapshot=null;showSnapshot()}
  get('resetDiagnostics').onclick=resetDiagnostics
  for(const field of pedalFields){
    const button=get('applyDead'+field)
    button.onclick=()=>{
      if(!sampling()||pedalSource||button.hidden)return
      const reading=windowStats(diagnostics.values[monitored.indexOf(field)],diagnostics.times,performance.now())
      const recommendation=pedalNoiseAssessment(reading,config,field)?.dead
      const current=rawInput(config[field]),note=get('deadNote')
      if(!recommendation||recommendation!==Number(button.dataset.value)||!Number.isFinite(current)||current<reading.minimum||current>reading.maximum){
        note.textContent=`${labels[field]}读数有变化，未修改死区。请松开后静置复测。`
        return
      }
      const slider=get('adjust'+field+'Dead'),old=config[field+'Dead']
      slider.value=recommendation
      slider.dispatchEvent(new Event('input'))
      button.hidden=true
      note.textContent=`${labels[field]}死区已从 ${Math.round(old*100)}% 调至 ${Math.round(recommendation*100)}%。`
    }
  }
  get('applyDead').onclick=()=>{
    if(!sampling())return
    const reading=windowStats(diagnostics.values[monitored.indexOf('steer')],diagnostics.times,performance.now())
    const noise=steeringNoise(reading,config),current=rawInput(config.steer),note=get('deadNote')
    const withinNoise=valid(current,-1,1)&&Math.abs(current-config.center)<=noise?.dead*(current<config.center?config.center-config.steerLow:config.steerHigh-config.center)
    if(!noise||noise.dead<=config.dead||noise.dead!==Number(get('applyDead').dataset.value)||!withinNoise){
      note.textContent='当前读数发生变化，未修改死区。请回正后静置复测。'
      return
    }
    const slider=get('adjustdead'),old=config.dead
    slider.value=noise.dead
    slider.dispatchEvent(new Event('input'))
    get('applyDead').disabled=true
    note.textContent=`中心死区已从 ${Math.round(old*100)}% 调至 ${Math.round(config.dead*100)}%。可用下方中心死区滑块微调。`
  }
  get('useDiagnosticCenter').onclick=()=>{
    if(!sampling())return
    const index=monitored.indexOf('steer'),reading=windowStats(diagnostics.values[index],diagnostics.times,performance.now())
    const current=rawInput(config.steer)
    if(!stableCenter(reading)||!Number.isFinite(current)||Math.abs(current-reading.mean)>0.025)return
    endTravel()
    config.center=reading.mean;resetSteeringGuard();persist();showSteering();resetDiagnostics()
    get('steerNote').textContent='已采用诊断中点 '+config.center.toFixed(3)+'。方向盘端点若不对称，请重新记录左右满行程。'
  }
  get('deviceList').onchange=event=>{
    endDeviceSearch('')
    if(event.target.value==='-2')return
    if(event.target.value==='-1'&&pedalSource&&pad){showDevices();return}
    learning?.finish(null);refreshCalibration?.(true);discardPreview()
    get('padOptions').inert=true
    find.disabled=true
    selected=devices.find(item=>item.index===+event.target.value)?.key||''
    dirtyList=true
  }
  const persist=()=>{
    if(!device)return
    showWarnings()
    discardPreview()
    const note=get('saveNote')
    note.hidden=storeProfile()
    if(!note.hidden)note.textContent='浏览器未允许保存，本次设置仅在当前页面生效。'
  }
  const calibrationReady=()=>!suspended&&!document.hidden&&activeDeviceReady()
  const steeringAxis=()=>calibrationReady()?rawInput(config.steer):undefined
  let previousSteering,lastSteering,previousTime,lastTime
  function stableSteering(value){
    if(performance.now()-previousTime<=sampleGap&&Math.max(previousSteering,lastSteering,value)-Math.min(previousSteering,lastSteering,value)<=0.02)return true
    get('steerNote').textContent='转向读数还不稳定。请保持当前位置，稍后再记录。'
    return false
  }
  const reversed=()=>config.steer[0]==='i'
  const startTravel=get('startTravel'),applyTravel=get('applyTravel'),travelNote=get('travelNote')
  let travel=null
  function endTravel(message=''){
    travel=null
    startTravel.setAttribute('aria-pressed','false')
    startTravel.textContent='往返采集左右行程'
    applyTravel.hidden=true
    travelNote.textContent=message
  }
  function updateTravel(){
    const value=steeringAxis()
    if(!recordSteeringTravel(travel,value,performance.now())){
      endTravel('采集超时或信号异常，仍保留原行程。');return
    }
    const left=reversed()?travel.high:travel.low,right=reversed()?travel.low:travel.high
    const recorded=endpoint=>endpoint===travel.center?'待采集':endpoint.toFixed(3)
    let status='向两边打满，各停留半秒。'
    if(left!==travel.center&&right!==travel.center)status=travel.ready?'回正稳定，请核对后保存。':'请回正并静置半秒。'
    else if(left!==travel.center)status='请向右打满并停留半秒。'
    else if(right!==travel.center)status='请向左打满并停留半秒。'
    const text=`左 ${recorded(left)}　右 ${recorded(right)}　${status}`
    if(text!==travelNote.textContent)travelNote.textContent=text
    applyTravel.disabled=!travel.ready
  }
  startTravel.onclick=()=>{
    if(travel){endTravel('已取消采集，原行程不变。');return}
    const center=config.center
    const tolerance=Math.min(0.04,0.1*(center-config.steerLow),0.1*(config.steerHigh-center))
    if(!valid(steeringAxis(),center-tolerance,center+tolerance)){
      travelNote.textContent='请先回正并确认转向中点。';return
    }
    learning?.finish(null);showRanges()
    travel={center,low:center,high:center,start:performance.now()}
    startTravel.textContent='取消采集';startTravel.setAttribute('aria-pressed','true')
    applyTravel.hidden=false
    updateTravel()
  }
  applyTravel.onclick=()=>{
    if(!travel)return
    updateTravel()
    if(!travel?.ready)return
    config.steerLow=travel.low;config.steerHigh=travel.high
    endTravel('已采用新行程。请左右转动，核对输出能否达到 100%。')
    persist();showSteering();resetDiagnostics();startTravel.focus()
  }
  function showSteering(){
    const available=Number.isFinite(steeringAxis())
    startTravel.disabled=!available
    for(const id of ['zero','steerLeft','steerRight'])get(id).disabled=!available
    const left=reversed()?config.steerHigh:config.steerLow,right=reversed()?config.steerLow:config.steerHigh
    get('steerNote').textContent=available?`左 ${left.toFixed(3)}　中 ${config.center.toFixed(3)}　右 ${right.toFixed(3)}`:'请连接手柄并分配转向轴。'
  }
  function clearSteering(){
    endTravel()
    resetSteeringGuard()
    config.center=0;config.steerLow=-1;config.steerHigh=1
    showSteering()
  }
  get('clearSteer').onclick=()=>{clearSteering();persist()}
  get('zero').onclick=()=>{
    endTravel()
    const center=steeringAxis()
    if(!Number.isFinite(center)||Math.abs(center)>0.65){get('steerNote').textContent='请将转向轴回正后再记录中点。';return}
    if(!stableSteering(center))return
    const resetLow=center-config.steerLow<minimumTravel,resetHigh=config.steerHigh-center<minimumTravel
    if(resetLow)config.steerLow=-1
    if(resetHigh)config.steerHigh=1
    config.center=center;resetSteeringGuard();persist();showSteering();resetDiagnostics()
    if(resetLow||resetHigh)get('steerNote').textContent+=`　新中点距原端点不足 0.1，请重新记录${resetLow!==reversed()?'最左':'最右'}。`
  }
  for(const [id,side] of [['steerLeft',-1],['steerRight',1]])get(id).onclick=()=>{
    endTravel()
    const value=steeringAxis(),direction=reversed()?-side:side
    if(!Number.isFinite(value)){showSteering();return}
    if((value-config.center)*direction<minimumTravel){
      get('steerNote').textContent=`请向${side<0?'左':'右'}打满后再记录。方向不符时，请切换转向轴的正常或反向模式。`
      return
    }
    if(!stableSteering(value))return
    config[direction<0?'steerLow':'steerHigh']=value
    persist();showSteering()
  }
  showSteering()
  const pedals={throttle:get('calibrateThrottle'),brake:get('calibrateBrake'),hand:get('calibrateHand')}
  const canCalibrate=field=>calibrationReady()&&(field!=='hand'||usesHandAxis(config))&&Number.isFinite(rawInput(config[field]))
  function refreshHandControls(){
    get('adjusthandDead').disabled=!usesHandAxis(config)
    sensorMeters=buildSensorMeters()
    resetDiagnostics()
  }
  let capture=null
  const cancelPedal=get('cancelPedal')
  function showRanges(){
    capture=null
    cancelPedal.hidden=true
    get('clearRanges').textContent=sharesFullAxis(config)?'清除行程并解除共轴油刹绑定':'清除踏板和手刹校准'
    const notes=[]
    for(const [field,button] of Object.entries(pedals)){
      const range=config[field+'Range']
      button.disabled=!canCalibrate(field)
      button.textContent='校准'+labels[field]
      if(field==='hand'&&!usesHandAxis(config))continue
      if(range)notes.push(`${labels[field]} ${Math.round(range.rest*100)}% → ${Math.round(range.full*100)}%`)
    }
    get('rangeNote').textContent=notes.join('　')
  }
  function discardPedal(reason){
    const field=capture.field
    showRanges()
    get('rangeNote').textContent=`${labels[field]}校准${reason}，仍保留原行程。`
    return field
  }
  cancelPedal.onclick=()=>{
    if(!capture)return
    const field=discardPedal('已取消')
    pedals[field].focus()
  }
  for(const [field,button] of Object.entries(pedals))button.onclick=()=>{
    if(travel)endTravel()
    learning?.finish(null)
    if(!canCalibrate(field)){
      if(capture)discardPedal('已中止')
      else showRanges()
      return
    }
    const value=mappedPedal(field),note=get('rangeNote')
    if(capture&&performance.now()>capture.deadline){discardPedal('已超时');return}
    if(capture?.field!==field){
      showRanges()
      capture={field,rest:value,deadline:performance.now()+30000}
      cancelPedal.hidden=false
      button.textContent='确认'+labels[field]+'满行程'
      note.textContent=`已记录松开位置 ${Math.round(value*100)}%。请在 30 秒内将${labels[field]}按到底，保持半秒后松开，或直接确认。`
    }else{
      const now=performance.now(),range=returnedPedal(capture,value,now)
      const issue=range?'':pedalTravelIssue(capture,value,now)
      if(issue){note.textContent=issue;return}
      config[field+'Range']=range??{rest:capture.rest,full:value}
      releaseRequired.add(field)
      persist();showRanges()
    }
  }
  get('clearRanges').onclick=()=>{
    cancelCombined()
    const unpair=sharesFullAxis(config)
    if(unpair){
      for(const field of pedalFields){
        config[field]='-';get('map'+field).value='-';releaseRequired.add(field)
      }
      showTriggerMapping()
    }
    for(const field of Object.keys(pedals)){
      if(config[field+'Range'])releaseRequired.add(field)
      delete config[field+'Range']
    }
    persist();showRanges();resetDiagnostics()
    if(unpair){
      get('combinedNote').textContent=''
      get('rangeNote').textContent='已解除共轴油刹绑定，避免松开时两侧同时生效。请重新分配油门和刹车。'
    }
  }
  showRanges()
  const combined=get('combinedPedals'),axis=get('combinedAxis'),step=get('combinedStep'),cancel=get('combinedCancel')
  const detect=get('combinedDetect'),combinedNote=get('combinedNote'),combinedReading=get('combinedReading')
  if(pad?.axes.length){
    combined.hidden=false
    for(let index=0;index<pad.axes.length;index++)axis.add(new Option('A'+index,index))
    const prior=config.throttle
    if(/^[pnfr]/.test(prior)&&Number(prior.slice(1))<pad.axes.length)axis.value=prior.slice(1)
  }
  function cancelCombined(){if(learning?.combined||learning?.detectAxis)learning.finish(null)}
  cancel.onclick=cancelCombined
  combined.ontoggle=()=>{if(combined.isConnected&&!combined.open)cancelCombined()}
  axis.onchange=()=>{cancelCombined();combinedNote.textContent=''}
  detect.onclick=()=>{
    if(learning?.detectAxis){cancelCombined();return}
    if(!calibrationReady())return
    learning?.finish(null)
    if(travel)endTravel()
    showRanges()
    const prompt='只踩油门到底并保持半秒。这里只选择轴号，尚未更改油刹绑定。'
    detect.textContent='取消识别';detect.setAttribute('aria-pressed','true')
    combinedNote.textContent=prompt
    learning={detectAxis:true,field:'throttle',axes:Array.from(pad.axes),buttons:[],note:combinedNote,prompt,deadline:performance.now()+12000,finish(code,message){
      learning=null
      detect.textContent='识别共用轴';detect.setAttribute('aria-pressed','false')
      if(code)axis.value=code.slice(1)
      combinedNote.textContent=message||(code?`已选中 A${axis.value}。请松开油门，确认刹车令读数向相反方向移动，再松开两侧开始校准。`:'已取消识别，原分配不变。')
    }}
  }
  step.onclick=()=>{
    if(!calibrationReady())return
    if(learning?.combined){learning.advance();return}
    learning?.finish(null)
    if(travel)endTravel()
    showRanges()
    const index=Number(axis.value),source='A'+index
    const replacesSteering=config.steer!=='-'&&config.steer.slice(1)===axis.value
    let point={},rest,throttle,brake,preview,deadline=performance.now()+30000
    function finish(code,message='共轴校准已取消，原分配和行程不变。'){
      learning=null
      get('combinedPreview').hidden=true
      axis.disabled=false;detect.disabled=false;cancel.hidden=true;step.disabled=false
      step.textContent='开始共轴校准';combinedNote.textContent=message
    }
    function sample(controller,now){
      const value=controller.axes[index]
      if(now>deadline||!valid(value,-1,1)){
        finish(null,'采集超时或轴信号异常，原分配和行程不变。');return false
      }
      const steady=stablePedalPoint(point,value,now)
      const released=!preview||Math.abs(value-rest)<=Math.min(0.025,Math.abs(throttle-rest)*0.08,Math.abs(brake-rest)*0.08)
      if(preview){
        for(const field of pedalFields){
          const label=field==='throttle'?'Throttle':'Brake'
          preview[field+'Dead']=config[field+'Dead'];preview[field+'Expo']=config[field+'Expo']
          const level=calibratedInput(preview,field,value)
          const meter=get('combined'+label),output=get('preview'+label)
          if(meter.value!==level)meter.value=level
          const percentage=Math.round(level*100)+'%'
          if(output.textContent!==percentage)output.textContent=percentage
        }
      }
      step.disabled=!steady||!released
      return !step.disabled
    }
    function advance(){
      if(!sample(pad,performance.now()))return
      const value=(point.low+point.high)/2
      if(rest===undefined){
        if(Math.abs(value)>1-2*minimumTravel){combinedNote.textContent='松开位置离轴端太近，请检查是否选中了共用轴。';return}
        rest=value
        step.textContent='记录满油门';combinedNote.textContent=`${source} 松开 ${rest.toFixed(3)}。只将油门踩到底并保持半秒。`
      }else if(throttle===undefined){
        if(Math.abs(value-rest)<2*minimumTravel){combinedNote.textContent='油门与松开位置相差不足 0.20，请踩到底。';return}
        throttle=value
        step.textContent='记录满刹车';combinedNote.textContent=`${source} 油门 ${throttle.toFixed(3)}。松开油门，只将刹车踩到底并保持半秒。`
      }else if(!preview){
        brake=value
        const mapping=combinedPedals(index,rest,throttle,brake)
        if(!mapping){combinedNote.textContent='刹车需向油门的反方向移动，与松开位置相差至少 0.20。请只踩刹车。';return}
        preview={...config,...mapping}
        get('combinedPreview').hidden=false
        step.textContent=replacesSteering?'解除此轴转向并保存共轴校准':'保存共轴校准'
        const warning=replacesSteering?`${source} 已用于转向。保存时会解除这根轴的转向绑定，避免踩踏板时车辆转弯。按键转向仍保留。`:''
        combinedNote.textContent=`${source} 松开 ${rest.toFixed(3)}，油门 ${throttle.toFixed(3)}，刹车 ${brake.toFixed(3)}。${warning}可重新踩踏预览，确认后完全松开再保存。`
      }else{
        if(replacesSteering){
          config.steer='-';get('mapsteer').value='-'
          clearSteering()
        }
        for(const field of pedalFields){
          config[field]=preview[field];config[field+'Range']=preview[field+'Range']
          get('map'+field).value=config[field];releaseRequired.add(field)
        }
        persist();showRanges();showTriggerMapping();resetDiagnostics()
        finish(null,`已采用 ${source} 的共轴行程。请核对松开时油门和刹车均为 0%，分别踩到底时达到 100%。`)
        return
      }
      point={};step.disabled=true;deadline=performance.now()+30000
    }
    learning={combined:true,advance,sample,finish}
    axis.disabled=true;detect.disabled=true;cancel.hidden=false;step.disabled=true
    step.textContent='记录松开位置'
    combinedNote.textContent=`请完全松开 ${source} 上的油门和刹车。每一步静置半秒，30 秒内点击记录。`
  }
  refreshCalibration=reset=>{
    if(combined.open){
      const value=pad?.axes[Number(axis.value)]
      const reading=valid(value,-1,1)?`A${axis.value} 原始读数 ${value.toFixed(3)}`:'当前轴读数不可用'
      if(combinedReading.textContent!==reading)combinedReading.textContent=reading
    }
    previousSteering=lastSteering;previousTime=lastTime
    lastSteering=reset?undefined:steeringAxis();lastTime=performance.now()
    if(travel){
      if(reset)endTravel('采集已中止，仍保留原行程。')
      else updateTravel()
    }
    if(get('zero').disabled===Number.isFinite(steeringAxis()))showSteering()
    if(capture){
      if(reset||!Number.isFinite(rawInput(config[capture.field])))discardPedal('已中止')
      else if(performance.now()>capture.deadline)discardPedal('已超时')
      else{
        const {field}=capture,now=performance.now(),value=mappedPedal(field)
        samplePedalTravel(capture,value,now)
        const range=returnedPedal(capture,value,now)
        const conflict=capture.positive&&capture.negative
        const stage=conflict?'conflict':range?'preview':capture.returned?'retry':capture.held?'held':capture.full!==undefined?'return':undefined
        if(stage!==capture.stage){
          capture.stage=stage
          pedals[field].textContent=range?`保存${labels[field]}行程`:`确认${labels[field]}满行程`
          const note=get('rangeNote')
          if(conflict)note.textContent=pedalDirectionConflict
          else if(range)note.textContent=`${labels[field]}松开 ${(range.rest*100).toFixed(1)}%，按到底 ${(range.full*100).toFixed(1)}%。请核对行程并保存。`
          else if(capture.returned)note.textContent=`${labels[field]}已松开，但稳定读数不足本次最大行程的 85%。请再次踩到底并保持半秒，再松开。`
          else if(capture.held)note.textContent=`已采到${labels[field]} ${(capture.full*100).toFixed(1)}%。若已按到底，请松开并保持半秒，或直接确认。`
          else note.textContent=`请完全松开${labels[field]}并保持半秒。`
        }
      }
    }
    for(const [field,button] of Object.entries(pedals)){
      const unavailable=!canCalibrate(field)
      if(unavailable!==button.disabled)button.disabled=unavailable
    }
  }
  for(const [field,label] of Object.entries(labels)){
    const row=document.createElement('div');row.className='row mappingRow'
    row.innerHTML=`<label for="map${field}">${label}</label><select id="map${field}" aria-label="${label}"></select><button type="button" id="learn${field}" aria-label="识别${label}" aria-pressed="false" style="padding:8px 12px;border-radius:5px;background:var(--ice)">识别</button><output id="out${field}" aria-label="${label}输出" aria-live="off" for="map${field}"></output>`
    const learn=row.querySelector('button'),note=document.createElement('p')
    note.setAttribute('role','status');note.hidden=true
    learn.disabled=!pad||field==='steer'&&!pad.axes.length||turnButtons.includes(field)&&!pad.buttons.length
    const choice=row.querySelector('select');choice.style.maxWidth='100%';choice.add(new Option(field==='drs'?'自动减阻':'未分配','-'))
    const modes=field==='steer'?{a:'正常',i:'反向'}:turnButtons.includes(field)?{}:{p:'正半轴',n:'负半轴',f:'全轴 −1 → 1',r:'全轴 1 → −1'}
    for(let index=0;index<(pad?.axes.length??0);index++)for(const [mode,title] of Object.entries(modes))choice.add(new Option(`A${index} ${title}`,mode+index))
    if(field!=='steer')for(let index=0;index<(pad?.buttons.length??0);index++)choice.add(new Option('B'+index,'b'+index))
    function assign(code){
      if(config[field]===code)return
      const sameSteerAxis=field==='steer'&&config.steer.slice(1)===code.slice(1)
      if(field==='steer'){
        lastSteering=undefined
        resetSteeringGuard()
      }
      config[field]=code;choice.value=code
      if(gatedInputs.includes(field))releaseRequired.add(field)
      if(monitored.includes(field)||turnButtons.includes(field))resetDiagnostics()
      if(sameSteerAxis){endTravel();showSteering()}
      else if(field==='steer')clearSteering()
      if(pedals[field]){delete config[field+'Range'];showRanges()}
      if(pedalFields.includes(field))showTriggerMapping()
      if(field==='hand')refreshHandControls()
      persist()
    }
    choice.value=config[field]
    if(choice.selectedIndex<0){
      const code=config[field],input=(code[0]==='b'?'B':'A')+code.slice(1)
      const missing=new Option(`${input} · 当前不可用`,code)
      missing.disabled=true;choice.add(missing);choice.value=code
    }
    choice.disabled=!pad
    choice.onchange=()=>{learning?.finish(null);note.hidden=true;assign(choice.value)}
    learn.onclick=()=>{
      const cancel=learning?.field===field
      learning?.finish(null)
      if(cancel||!pad)return
      if(travel)endTravel()
      showRanges()
      const axes=Array.from(pad.axes),buttons=pad.buttons.map(button=>button?.value)
      learn.textContent='取消';learn.setAttribute('aria-pressed','true')
      note.hidden=false
      note.textContent=field==='steer'?'请向右转动方向盘或摇杆并保持。':turnButtons.includes(field)?'请按下转向按键。':'请按下目标按键或将对应轴推到底并保持。'
      learning={field,axes,buttons,note,analogHand:config.analogHand,prompt:note.textContent,deadline:performance.now()+12000,finish(code,message){
        learning=null
        learn.textContent='识别';learn.setAttribute('aria-pressed','false')
        if(code){
          assign(code)
          const conflicts=Object.keys(labels).filter(other=>other!==field&&config[other]===code).map(other=>labels[other])
          message=`${label}已分配到 ${choice.selectedOptions[0]?.text||code}。`
          if(pedals[field]&&canCalibrate(field)&&(code[0]!=='b'||pedalFields.includes(field)))message+=`请松开后校准${label}行程，核对松开为 0%、满行程为 100%。`
          if(conflicts.length)message+=`该输入也用于${conflicts.join('、')}，可手动修改。`
          if(code[0]==='b'&&Object.values(menuButtons).includes(+code.slice(1)))message+='该按键原有的菜单快捷操作已停用。'
        }
        note.hidden=!message;note.textContent=message||''
      }}
    }
    get('bindings').append(row,note)
    if(field==='turnRight'){
      const tip=document.createElement('small')
      tip.textContent='可选。转向按键按住时优先于摇杆和方向盘，同时按下左右键则回正。松开后恢复轴转向。'
      get('bindings').append(tip)
    }
    if(field==='drs'){
      const tip=document.createElement('p')
      tip.id='drsTip';tip.textContent='默认自动减阻。分配后按住请求开启，就绪时握把短振一次。需干地、抓地稳定且不制动。911 GT3 RS 需直线车速超过 100 km/h、油门至少 86%。支持 DRS 的方程式赛车需进入减阻区，超过 140.4 km/h、油门至少 80%。比赛中从第二圈起还需在检测线与前车相隔不足一秒。'
      choice.setAttribute('aria-describedby',tip.id);get('bindings').append(tip)
    }
    if(field==='shiftDown'){
      const tip=document.createElement('p')
      tip.id='paddleTip';tip.textContent='多挡车型可用拨片或键盘 E 升挡、Q 降挡。每按一次请求换一挡。成功后保持 2.5 秒，仍有转速保护。'
      get('mapshiftUp').setAttribute('aria-describedby',tip.id)
      choice.setAttribute('aria-describedby',tip.id);get('bindings').append(tip)
    }
  }
  const vibration=pad&&reportCapabilities(pad).vibration
  const adjustments=[['dead','中心死区',0,0.4],['expo','转向曲线指数',0.55,2.5],['wheelSteer','方向盘固定转角'],['throttleDead','油门死区',0,0.2],['throttleExpo','油门曲线指数',1,2.5,0.05],['brakeDead','刹车死区',0,0.2],['brakeExpo','刹车曲线指数',1,2.5,0.05],['analogHand','模拟手刹'],['handDead','手刹死区',0,0.2],['debounce','快捷键防抖',0,200,1],['rumble','路感振动'],['strength','驾驶振动强度',0,1]]
  if(vibration?.triggerRumble||vibration?.dualRumble||vibration?.pulse)adjustments.push(['steeringGain','回正振动比例',0,1])
  if(vibration?.dualRumble||vibration?.triggerRumble)adjustments.push(...gripChannels)
  if(vibration?.triggerRumble)adjustments.push(['leftTriggerGain','左扳机振动比例',0,1],['rightTriggerGain','右扳机振动比例',0,1])
  if(vibration?.dualRumble||vibration?.triggerRumble)adjustments.push(['reversePull','交换跑偏振动方向'])
  for(const [field,label,min,max,step=0.01] of adjustments){
    const row=document.createElement('div');row.className='row';row.innerHTML=`<label for="adjust${field}">${label}</label><input id="adjust${field}" aria-label="${label}" type="${max?'range':'checkbox'}" ${max?`min="${min}" max="${max}" step="${step}"`:''}><output aria-live="off" for="adjust${field}"></output>`
    const input=row.querySelector('input'),output=row.querySelector('output');input.value=config[field];input.checked=config[field]
    const displayValue=()=>{
      if(!max)return
      const text=field==='debounce'?`${config[field]}ms`:field==='expo'||field.endsWith('Expo')?config[field].toFixed(2):Math.round(config[field]*100)+'%'
      output.textContent=text
      input.setAttribute('aria-valuetext',text)
    }
    input.oninput=()=>{
      config[field]=max?+input.value:input.checked
      if(field==='analogHand'){
        learning?.finish(null);delete previous.hand;releaseRequired.add('hand')
        refreshHandControls()
        showRanges()
      }
      if(field==='wheelSteer')get('adjustwheelTravel').disabled=!config.wheelSteer
      if(field==='rumble'&&!input.checked||field==='strength'&&!config.strength||field.endsWith('TriggerGain')&&!config[field])stopMotor()
      if(field==='rumble'||field==='strength'||field.endsWith('TriggerGain'))showTriggerMapping()
      displayValue();persist()
    }
    displayValue()
    get('bindings').append(row)
    if(field==='weakGain'){
      const hint=document.createElement('small')
      hint.id='gripHint'
      hint.textContent='强、弱是浏览器的两个握把振动通道，实际位置取决于硬件。可分别调至 10% 至 100%，用模拟路感比较。扳机强度和固定试振不受影响。'
      for(const [key] of gripChannels)get('adjust'+key).setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='reversePull'){
      const hint=document.createElement('small')
      hint.id='pullHint'
      hint.textContent='在模拟路感中分别体验向左、向右跑偏。握把振动方向与预期相反时可开启。其他路感和扳机保持原分配。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='brakeExpo'){
      const hint=document.createElement('small')
      hint.id='pedalCurveHint'
      hint.textContent='1.00 为线性。短行程扳机可适当调高指数，让轻踩时更容易控制。指数 2.00 时，过死区后踩到一半输出 25%，踩到底仍为 100%。'
      get('adjustthrottleExpo').setAttribute('aria-describedby',hint.id)
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='handDead')input.disabled=!usesHandAxis(config)
    if(field==='analogHand'){
      const hint=document.createElement('small')
      hint.id='analogHandHint'
      hint.textContent='开启后将手刹分配到主设备的轴，校准松开和拉满位置。拉得越深，后轮制动力越大。按键和空格仍直接拉满。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='wheelSteer'){
      const hint=document.createElement('small')
      hint.id='wheelSteerHint'
      hint.textContent='适合实体方向盘。开启后高速仍可打满，建议先将转向曲线指数调至 1.00。键盘保持随速转向。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
      const travelRow=document.createElement('div')
      travelRow.className='row'
      travelRow.innerHTML='<label for="adjustwheelTravel">实体方向盘总行程</label><select id="adjustwheelTravel" aria-describedby="wheelTravelNote"></select>'
      const selector=travelRow.querySelector('select')
      for(const degrees of hardwareTravel)selector.add(new Option(degrees?degrees+'°':'使用完整转向轴',degrees))
      selector.value=config.wheelTravel
      selector.disabled=!config.wheelSteer
      selector.onchange=()=>{config.wheelTravel=Number(selector.value);persist()}
      const note=document.createElement('small')
      note.id='wheelTravelNote';note.hidden=true
      get('bindings').append(travelRow,note)
    }
  }
  const capability=vibration?.triggerRumble?'支持扳机振动':vibration?.dualRumble?'双马达接口':vibration?.pulse?'单马达接口':'未检测到振动接口'
  const pulseHint=vibration?.pulse?'单马达跑偏提示为左短振、右长振。':''
  get('motorInfo').textContent=`${capability}。模拟路感和赛道反馈使用当前强度，试振使用固定强度。${pulseHint}${lastFeedback}`
  const samples={'路肩':{road:'curb',bumpVelocity:0.8},'草地':{road:'grass',bumpVelocity:0.35},'缓冲区':{road:'runoff',bumpVelocity:0.35},'换挡':{},'轮圈受损':{rimDamage:0.8,rimSpeed:30,radius:0.35},'悬架触底':{compression:0.04,stop:0.9,bumpVelocity:0.5,velocity:0.3},'ABS':{abs:true},'牵引力控制':{tc:true},'抱死':{slipRatio:-0.98},'滑移':{slip:0.8},'水膜':{hydro:0.36},'擦墙':{},'碰撞':{}}
  samples['胎面磨平']={flatSpot:0.7,flatAngle:0,rimSpeed:24,spin:0.5}
  samples['胎面泥沙']={road:'asphalt',dirt:0.81,rimSpeed:30}
  samples['轮胎失压']={leakRate:0.036,pressureLoss:0.65,rimSpeed:24,radius:0.35}
  samples['轮圈冲击']={rimStrikePeak:0.68}
  samples['倒车牵引力控制']={tc:true,tcRelease:0.6}
  samples['坡底增载']={normalGravity:16.5}
  samples['坡顶卸载']={normalGravity:4.7}
  samples['转向回正']={steeringTorque:-12}
  samples['向左跑偏']={steeringPull:-0.42}
  samples['向右跑偏']={steeringPull:0.42}
  samples['DRS 就绪']={}
  samples['方向盘打满']={}
  samples['植草砖']={paverShare:1}
  samples['前轮侧滑']={front:true,slip:0.8,slipAngle:0.24}
  samples['后轮侧滑']={front:false,slip:0.8,slipAngle:0.24}
  const types=get('pulseType'),preview=get('pulsePreview'),test=get('vibrate'),message=get('padNote')
  const testButtons=[preview,test]
  if(vibration?.dualRumble||vibration?.triggerRumble){
    const buttons=document.createElement('div')
    buttons.className='buttons'
    for(const [motor,title] of [['strong','握把强通道'],['weak','握把弱通道']]){
      const button=document.createElement('button')
      button.id='test'+motor;button.textContent=title+'试振'
      button.setAttribute('aria-describedby','gripHint')
      button.onclick=()=>{
        const level=0.4*config.strength*config[motor+'Gain']
        if(!config.rumble||!level){message.textContent='请先开启路感振动，并将驾驶振动强度调至 0% 以上。';return}
        const source=title+'试振'
        tryPulse({source,strong:motor==='strong'?level:0,weak:motor==='weak'?level:0,duration:160,gripOnly:true},`${source}请求已完成，强度 ${Math.round(level*100)}%，持续 160 毫秒。`)
      }
      buttons.append(button);testButtons.push(button)
    }
    get('bindings').append(buttons)
  }
  if(vibration?.triggerRumble){
    const hint=document.createElement('small'),buttons=document.createElement('div')
    hint.id='triggerMapping';buttons.className='buttons'
    for(const field of pedalFields){
      const row=document.createElement('div'),key=field+'Motor'
      row.className='row'
      row.innerHTML=`<label for="adjust${key}">${labels[field]}振动分配</label><select id="adjust${key}" aria-describedby="triggerMapping"></select>`
      const selector=row.querySelector('select')
      for(const [route,title] of Object.entries(motorRoutes))selector.add(new Option(title,route))
      selector.value=config[key]
      selector.onchange=()=>{config[key]=selector.value;showTriggerMapping();persist()}
      get('bindings').append(row)
    }
    for(const [motor,title] of [['leftTrigger','左扳机'],['rightTrigger','右扳机']]){
      const button=document.createElement('button'),field=motor+'Gain'
      button.id='test'+motor;button.textContent=title+'单侧试振'
      button.setAttribute('aria-describedby',hint.id)
      get('adjust'+field).setAttribute('aria-describedby',hint.id)
      button.onclick=()=>{
        const level=0.4*config.strength*config[field]
        if(!config.rumble||!level){message.textContent=`请开启路感振动，并将驾驶振动强度和${title}振动比例调至 0% 以上。`;return}
        tryPulse({strong:0,weak:0,duration:160,leftTrigger:0,rightTrigger:0,[motor]:level,triggerOnly:true},`${title}单侧试振请求已完成，强度 ${Math.round(level*100)}%，持续 160 毫秒。`)
      }
      buttons.append(button);testButtons.push(button)
    }
    get('bindings').append(hint,buttons)
    showTriggerMapping()
  }
  for(const source of Object.keys(samples))types.add(new Option(source,source))
  preview.disabled=!pad
  async function tryPulse(pulse,success){
    if(!actuator()){message.textContent='浏览器或设备未提供可用的振动支持。';return}
    for(const button of testButtons)button.disabled=true
    message.textContent='正在等待设备响应。'
    const pending=vibrate(pulse),sequence=motorSequence
    const response=await pending
    if(!message.isConnected)return
    for(const button of testButtons)button.disabled=false
    message.textContent=response?(success??`模拟${describePulse(pulse,response.duration)}`)+describeMotor(response):sequence!==motorSequence?'试振已停止。':'设备未完成此次振动，请检查浏览器或手柄连接。'
  }
  preview.onclick=()=>{
    if(!config.rumble||!config.strength){message.textContent='请先开启路感振动，并将驾驶振动强度调至 0% 以上。';return}
    if(types.value==='转向回正'&&!config.steeringGain){message.textContent='回正振动比例为 0%，调高后即可体验。';return}
    const wheel={load:3000,staticLoad:3000,...samples[types.value]}
    const demo={speed:30,curb:0.72,brake:types.value==='抱死'?1:0,impact:types.value==='碰撞'?0.85:0,wheels:[wheel]}
    if(types.value==='倒车牵引力控制')Object.assign(demo,{speed:-8,reverseTime:1})
    if(wheel.normalGravity)demo.normalGravity=wheel.normalGravity
    if(wheel.slipAngle)demo.wheels.push({front:!wheel.front,load:3000,staticLoad:3000,slipAngle:0.04})
    if(types.value==='换挡')Object.assign(demo,{gear:3,throttle:1,setup:{shiftTorque:0.48,shiftTime:0.083}})
    if(types.value==='DRS 就绪')Object.assign(demo,{drsReady:true,drsRequest:false,trim:0})
    const state={gear:2,lastFrame:0,drsReady:false}
    if(types.value==='方向盘打满')Object.assign(state,{wheelTarget:1,steeringLimit:0})
    if(wheel.flatSpot){drivingPulse(demo,state,0,config.strength);wheel.spin=-0.5}
    if(wheel.steeringTorque||wheel.steeringPull)Object.assign(demo,{steeringTorque:wheel.steeringTorque,steeringPull:wheel.steeringPull})
    const pulse=types.value==='擦墙'?mixPulse({擦墙:0.8},{},0,30,config.strength):drivingPulse(demo,state,16,config.strength,config.steeringGain)
    if(pulse)tryPulse(tuneGrip(pulse,config))
  }
  test.onclick=()=>tryPulse({strong:0.48,weak:0.6,duration:250,leftTrigger:0.25,rightTrigger:0.25},'设备已确认试振请求。')
}
function actuator(){
  const primary=pad?.vibrationActuator
  if(primary?.playEffect||primary?.pulse)return primary
  return pad?.hapticActuators?.find(item=>item?.playEffect||item?.pulse)
}
async function vibrate(pulse){
  if(!activeDeviceReady()||suspended||document.hidden)return false
  const sequence=++motorSequence
  let timer
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{
    if(sequence===motorSequence){
      if(motorHistory[activeEffect])motorHistory[activeEffect].timeout++
      stopMotor(false)
    }
    resolve(false)
  },900)})
  try{return await Promise.race([sendPulse(pulse,sequence),timeout])}
  catch{return false}
  finally{clearTimeout(timer)}
}
function motorSide(profile,field,layout){
  const code=profile[field],route=profile[field+'Motor']??'auto'
  if(!code||code==='-'||layout&&missingInput(code,layout))return 'off'
  if(route!=='auto')return route
  if(layout&&layout.mapping!=='standard')return 'off'
  return code==='b6'?'left':code==='b7'?'right':'off'
}
export function triggerLevels(pulse,profile,layout){
  const brake=motorSide(profile,'brake',layout),throttle=motorSide(profile,'throttle',layout)
  const level=side=>Math.max(brake===side?pulse.brakePulse||0:0,throttle===side?pulse.throttlePulse||0:0)
  return {leftTrigger:clamp(pulse.leftTrigger??level('left')*(profile.leftTriggerGain??1)),rightTrigger:clamp(pulse.rightTrigger??level('right')*(profile.rightTriggerGain??1))}
}
function describeMotor(response){
  const {type,leftTrigger,rightTrigger,triggerFallback}=response
  if(type==='trigger-rumble')return `扳机接口已响应，左 ${Math.round(leftTrigger*100)}%，右 ${Math.round(rightTrigger*100)}%。`
  const device=type==='dual-rumble'?'握把双马达':'单马达'
  return triggerFallback?`扳机请求未完成，已改用${device}。`:`${device}接口已响应。`
}
function tuneGrip(pulse,profile){
  if(profile.reversePull&&(pulse.source==='向左跑偏'||pulse.source==='向右跑偏')){
    const strong=pulse.strong
    pulse.strong=pulse.weak; pulse.weak=strong
  }
  pulse.strong*=profile.strongGain
  pulse.weak*=profile.weakGain
  return pulse
}
async function sendPulse(pulse,sequence){
  const {strong:strongMagnitude,weak:weakMagnitude,duration}=pulse
  const settings={duration,strongMagnitude:clamp(strongMagnitude),weakMagnitude:clamp(weakMagnitude),startDelay:0}
  const motors=new Set([pad.vibrationActuator,...(pad.hapticActuators||[])])
  const triggers=triggerLevels(pulse,pedalSource?{}:config,activeLayout)
  const triggerPulse=triggers.leftTrigger||triggers.rightTrigger
  const types=pulse.triggerOnly?['trigger-rumble']:triggerPulse?['trigger-rumble','dual-rumble','pulse']:['dual-rumble','trigger-rumble','pulse']
  let retry=false
  for(const type of types)for(const motor of motors){
    const simple=type==='pulse'
    if(simple){if(pulse.gripOnly||!motor?.pulse)continue}
    else if(!motor?.playEffect||!(motor.effects?.length?motor.effects.includes(type):type==='dual-rumble'))continue
    activeMotor=motor;activeEffect=type
    const counts=motorHistory[type]??={complete:0,rejected:0,preempted:0,timeout:0,recovered:0}
    try{
      const sentDuration=simple&&pulse.source==='向左跑偏'?20:simple&&pulse.source==='向右跑偏'?50:duration
      const result=simple?await motor.pulse(Math.max(settings.strongMagnitude,settings.weakMagnitude),sentDuration):await motor.playEffect(type,type==='trigger-rumble'?{...settings,...triggers}:settings)
      if(sequence!==motorSequence)return false
      if(simple?result===true:result==='complete'){
        counts.complete++
        if(retry)counts.recovered++
        const source=pulse.source??(pulse.triggerOnly?triggers.leftTrigger?'左扳机单侧试振':'右扳机单侧试振':'试振')
        lastMotorCommand={type,source,duration:sentDuration,recovered:retry}
        if(simple)lastMotorCommand.strength=Math.max(settings.strongMagnitude,settings.weakMagnitude)
        else{
          Object.assign(lastMotorCommand,settings)
          if(type==='trigger-rumble')Object.assign(lastMotorCommand,triggers)
        }
        if(diagnostics)diagnostics.lastMotorCommand=lastMotorCommand
        return {type,duration:sentDuration,...triggers,triggerFallback:!!triggerPulse&&type!=='trigger-rumble'&&[...motors].some(item=>item?.effects?.includes('trigger-rumble'))}
      }
      if(result==='preempted'){counts.preempted++;return false}
    }catch{
      if(sequence!==motorSequence)return false
    }
    counts.rejected++;retry=true
  }
  return false
}
const feedbackPatterns=[
  {source:'转向回正',strong:0.15,weak:0.12,duration:32,gap:45},
  {source:'向左跑偏',strong:0.33,weak:0.06,duration:39,gap:51},
  {source:'向右跑偏',strong:0.06,weak:0.33,duration:39,gap:51},
  {source:'DRS 就绪',strong:0.06,weak:0.38,duration:33,gap:65},
  {source:'方向盘打满',strong:0.46,weak:0.12,duration:41,gap:72},
  {source:'悬架触底',strong:0.73,weak:0.21,duration:52,gap:98},
  {source:'坡底增载',strong:0.38,weak:0.095,duration:86,gap:105},
  {source:'坡顶卸载',strong:0.035,weak:0.27,duration:42,gap:65},
  {source:'轮圈冲击',strong:0.94,weak:0.51,duration:34,gap:76},
  {source:'轮圈受损',strong:0.32,weak:0.14,duration:36,gap:65},
  {source:'轮胎失压',strong:0.46,weak:0.09,duration:58,gap:94},
  {source:'胎面磨平',strong:0.23,weak:0.37,duration:28,gap:54},
  {source:'胎面泥沙',strong:0.055,weak:0.18,duration:24,gap:162,shorten:70},
  {source:'换挡',strong:0.47,weak:0.14,duration:42,gap:84},
  {source:'ABS',strong:0.48,weak:0.27,duration:45,gap:100},
  {source:'抱死',strong:0.77,weak:0.43,duration:85,gap:135},
  {source:'路肩',strong:0.52,weak:0.79,duration:54,gap:135,shorten:50},
  {source:'擦墙',strong:0.42,weak:0.71,duration:61,gap:135,shorten:50},
  {source:'草地',strong:0.52,weak:0.38,duration:72,gap:170,shorten:70},
  {source:'植草砖',strong:0.19,weak:0.51,duration:32,gap:55},
  {source:'缓冲区',strong:0.13,weak:0.28,duration:48,gap:160,shorten:55},
  {source:'牵引力控制',strong:0.12,weak:0.36,duration:38,gap:112},
  {source:'水膜',strong:0.34,weak:0.17,duration:94,gap:190},
  {source:'前轮侧滑',strong:0.11,weak:0.5,duration:55,gap:96},
  {source:'后轮侧滑',strong:0.5,weak:0.19,duration:76,gap:125},
  {source:'滑移',strong:0.13,weak:0.49,duration:85,gap:135}
]
function elevationPulse(sim,state,now,fresh){
  const gravity=sim.normalGravity/9.81
  const direction=gravity>=1.35?1:gravity<=0.62?-1:0
  if(fresh||!Number.isFinite(gravity)||Math.abs(sim.speed)<10||sim.path?.track?.oval||now<state.retryAt){
    state.elevation=direction;state.elevationLevel=0;state.elevationUntil=0
    return
  }
  if(state.elevation===1&&gravity<=1.12||state.elevation===-1&&gravity>=0.87){
    state.elevation=0;state.elevationLevel=0
  }
  if(direction&&!state.elevation){
    state.elevation=direction;state.elevationUntil=now+125
  }
  if(now>state.elevationUntil)state.elevationLevel=0
  else if(direction&&state.elevationUntil){
    const load=direction>0?(gravity-1.2)/0.8:(0.76-gravity)/0.58
    state.elevationLevel=Math.max(state.elevationLevel||0,Math.sqrt(clamp(load)))
  }
}
function suspensionPulse(sim,state,now){
  let stop=0,loaded
  for(const wheel of sim.wheels||[]){
    if(wheel.compression>0&&wheel.load>0&&wheel.stop>stop){stop=wheel.stop;loaded=wheel}
  }
  const fresh=!(now-state.lastFrame<=sampleGap)
  elevationPulse(sim,state,now,fresh)
  if(stop<0.16||fresh)state.bottomed=false
  if(fresh||now>state.stopUntil||Math.abs(sim.speed)<=4)state.stopLevel=0
  if(stop<=0.56||state.bottomed)return
  state.bottomed=true
  if(fresh||Math.abs(sim.speed)<=4||now<state.nextStop||now<state.retryAt)return
  state.stopLevel=clamp(0.42*stop+Math.abs(loaded.bumpVelocity||0)*0.48+Math.abs(loaded.velocity||0)*0.64)
  state.stopUntil=now+90;state.nextStop=now+160
}
function flatSpotPulse(sim,state,now){
  if(sim.settings?.wear===false||!(now-state.lastFrame<=sampleGap))state.flatSpins=null
  if(sim.settings?.wear===false)return 0
  let peak=0
  for(const wheel of sim.wheels||[]){
    if(!(wheel.flatSpot>0))continue
    state.flatSpins??=new WeakMap()
    const before=state.flatSpins.get(wheel)
    state.flatSpins.set(wheel,wheel.spin)
    if(before===undefined||!wheel.rimSpeed||!(wheel.load>0))continue
    const turns=wheel.rimSpeed>0?Math.ceil:Math.floor
    if(turns((before-wheel.flatAngle)/(2*Math.PI))===turns((wheel.spin-wheel.flatAngle)/(2*Math.PI)))continue
    const contact=clamp(wheel.load/Math.max(wheel.staticLoad,1))*(1-clamp(wheel.hydro||0))
    peak=Math.max(peak,clamp(wheel.flatSpot)*contact*clamp(Math.abs(wheel.rimSpeed)/12))
  }
  return peak
}
function takeRoadPeaks(sim,state,now){
  let curb=0,strike=0
  for(const wheel of sim.wheels||[]){
    if(wheel.curbPeak>0){curb=Math.max(curb,wheel.curbPeak);wheel.curbPeak=0}
    if(wheel.rimStrikePeak>0){strike=Math.max(strike,wheel.rimStrikePeak);wheel.rimStrikePeak=0}
  }
  if(!state)return
  const moving=Math.abs(sim.speed)>1&&!(now<state.retryAt)
  if(!moving||now>state.curbUntil)state.curbLevel=0
  if(moving&&curb>0&&curb>=(state.curbLevel||0)){
    state.curbLevel=clamp(curb);state.curbUntil=now+65
  }
  const loaded=moving&&Math.abs(sim.speed)>4&&sim.settings?.damage!==false
  if(!loaded||now>state.strikeUntil)state.strikeLevel=0
  if(loaded&&strike>0.08&&strike>=(state.strikeLevel||0)){
    state.strikeLevel=clamp(strike);state.strikeUntil=now+65
  }
}
function rimPulseReady(sim,state,now){
  const wheel=state.rimWheel
  if(!wheel||!Number.isFinite(state.rimSpin)||!Number.isFinite(wheel.spin))return !(now<state.nextRim)
  if(!sim.wheels?.includes(wheel)||!wheel.rimSpeed||!wheel.load||sim.settings?.damage===false){
    state.rimWheel=null;state.rimSpin=null
    return true
  }
  return Math.abs(wheel.spin-state.rimSpin)>=2*Math.PI
}
function steeringPulse(sim,state,now,speed,strength,steeringGain){
  if(speed<4)return null
  const pull=Number.isFinite(sim.steeringPull)?sim.steeringPull:0
  const torque=Number.isFinite(sim.steeringTorque)?Math.abs(sim.steeringTorque):0
  if(Math.abs(pull)>=0.14&&torque<4&&Math.abs(sim.steer||0)<0.06){
    if(now<state.nextPull&&Math.sign(pull)===state.pullDirection)return null
    const level=clamp((Math.abs(pull)-0.08)/0.48)
    const pulse=mixPulse({[pull<0?'向左跑偏':'向右跑偏']:Math.sqrt(level)},state,now,speed,strength)
    if(pulse){state.nextPull=now+480-level*180;state.pullDirection=Math.sign(pull)}
    return pulse
  }
  if(torque<4||now<state.nextTorque||!valid(steeringGain,0,1)||!steeringGain)return null
  const level=Math.sqrt(clamp((torque-2)/18))
  const pulse=mixPulse({'转向回正':level},state,now,speed,strength*steeringGain)
  if(pulse)state.nextTorque=now+270-120*level
  return pulse
}
export function drivingPulse(sim,state,now,strength,steeringGain=1){
  if(now-state.lastFrame>sampleGap)state.queuedImpact=0
  takeRoadPeaks(sim,state,now)
  if(!valid(strength,0,1)||strength===0){state.curbLevel=0;state.strikeLevel=0;return null}
  suspensionPulse(sim,state,now)
  const flat=flatSpotPulse(sim,state,now)
  const target=state.wheelTarget
  if(!Number.isFinite(target)||Math.abs(sim.speed)<=1||now<state.retryAt){
    state.steeringLimit=null;state.limitUntil=0
  }else if(Math.abs(target)<0.94){
    state.steeringLimit=0;state.limitUntil=0
  }else if(Math.abs(target)>=1&&state.steeringLimit!==target){
    if(state.steeringLimit!=null&&now-state.lastFrame<=sampleGap&&!(now<state.nextLimit)){
      state.limitUntil=now+100;state.nextLimit=now+250
    }
    state.steeringLimit=target
  }
  if(!sim.drsReady||sim.drsRequest!==false||sim.trim>0.1||now<state.retryAt)state.drsUntil=0
  else if(state.drsReady===false&&now-state.lastFrame<=sampleGap&&!(now<state.nextDrs)){
    state.drsUntil=now+140;state.nextDrs=now+1500
  }
  state.drsReady=sim.drsReady
  const gear=sim.gear,previous=state.gear
  const shift=Number.isInteger(gear)&&Number.isInteger(previous)&&Math.abs(gear-previous)===1&&now-state.lastFrame<=sampleGap
  state.gear=gear;state.lastFrame=now
  if(shift&&sim.speed>4&&sim.setup?.shiftTime>0){
    const load=gear>previous?clamp(sim.throttle||0):0.34+0.36*clamp(sim.brake||0)
    state.shiftLevel=load*(1-clamp(sim.setup.shiftTorque))
    state.shiftUntil=now+90
  }
  if(now>state.shiftUntil||sim.speed<=4)state.shiftLevel=0
  const impact=clamp(sim.impact||0)
  const strike=impact>0.08&&impact-(state.impact||0)>0.06
  state.impact=impact
  if(now<state.retryAt){state.shiftLevel=0;return null}
  if(now>state.impactUntil)state.queuedImpact=0
  if(state.pending){
    if(strike){
      state.queuedImpact=Math.max(state.queuedImpact||0,impact)
      state.impactUntil=now+300
    }
    return null
  }
  if((strike||state.queuedImpact)&&now>=(state.nextImpact||0)){
    const peak=Math.max(state.queuedImpact||0,strike?impact:0)
    state.queuedImpact=0;state.shiftLevel=0;state.stopLevel=0;state.curbLevel=0;state.strikeLevel=0;state.drsUntil=0;state.limitUntil=0
    state.nextImpact=now+260;state.nextPulse=now+155
    return {source:'碰撞',strong:peak*strength,weak:peak*0.53*strength,duration:110}
  }
  if(now<(state.nextPulse||0))return null
  const speed=Math.abs(sim.speed||0)
  if(speed<=1)return null
  const rimReady=rimPulseReady(sim,state,now)
  let rimWheel
  let curb=(state.curbLevel||0)*0.69,lock=0,slip=0,hydro=0,abs=0,traction=0,grass=0,runoff=0,paving=0,rim=0,rimRate=0,deflation=0
  state.curbLevel=0
  let frontLoad=0,rearLoad=0,frontAngle=0,rearAngle=0,frontSlide=0,rearSlide=0,dirt=0
  for(const wheel of sim.wheels||[]){
    const contact=clamp(wheel.load/Math.max(wheel.staticLoad,1))
    if(!contact)continue
    const radius=wheel.rollingRadius??wheel.radius
    if(rimReady&&(wheel.rimDamage>0.12||wheel.pressureLoss>0.12)&&sim.settings?.damage!==false&&radius>0){
      const rate=Math.abs(wheel.rimSpeed||0)/(2*Math.PI*radius)
      const damage=clamp(((wheel.rimDamage||0)-0.12)/0.73)
      const loss=wheel.leakRate>0?clamp((wheel.pressureLoss-0.12)/0.72):0
      const support=contact*(1-0.45*clamp(wheel.hydro||0))
      const knock=damage*support*clamp((rate-1.7)/7.4)*(1-loss*0.62)
      const flex=loss*support*clamp((rate-0.7)/4.5)
      if(Math.max(knock*0.32,flex*0.46)>Math.max(rim*0.32,deflation*0.46)){
        rimRate=rate;rimWheel=wheel
      }
      rim=Math.max(rim,knock);deflation=Math.max(deflation,flex)
    }
    const curbShare=wheel.curbShare??Number(wheel.road==='curb')
    const paver=paverContact(wheel)
    if(paver>0)paving+=contact*paver*(1-clamp(wheel.hydro||0))
    const abrasive=wheel.runoffShare||0
    const looseShare=wheel.looseShare??Number(wheel.road==='grass'||(!abrasive&&wheel.road==='runoff'))
    if(wheel.dirt>0.12&&wheel.road==='asphalt'&&!looseShare){
      const rolling=clamp((Math.abs(wheel.rimSpeed||0)-2)/13)
      dirt=Math.max(dirt,wheel.dirt*contact*rolling*(1-clamp(wheel.hydro||0)))
    }
    if(curbShare>0){
      const profile=wheel.curb??(sim.curb||0)*curbShare
      curb=Math.max(curb,(profile*0.69+0.31*curbShare*clamp(Math.abs(wheel.bumpVelocity||0)/1.4))*contact)
    }
    if(looseShare>0||abrasive>0){
      const roughness=contact*(0.22+0.33*clamp(speed/40)+0.45*clamp(Math.abs(wheel.bumpVelocity||0)/0.5))
      if(wheel.road==='runoff'||sim.path?.track?.city)runoff+=roughness*looseShare
      else grass+=roughness*looseShare
      if(abrasive>0)runoff+=roughness*(runoffDrag.blue*abrasive+runoffDrag.redExtra*(wheel.redZoneShare||0))/runoffDrag.city
    }
    const locking=wheel.rimSpeed===0&&Math.abs(wheel.hubSpeed)>2?1:clamp((-(wheel.slipRatio||0)*Math.sign(wheel.hubSpeed||sim.speed)-0.28)/0.62)
    lock=Math.max(lock,locking*contact)
    if(wheel.abs){
      const intervention=Math.sqrt(clamp((wheel.absRelease??1)*2))
      abs=Math.max(abs,contact*(0.22+0.78*intervention))
    }
    if(wheel.tc){
      const intervention=Number.isFinite(wheel.tcRelease)?Math.sqrt(clamp(wheel.tcRelease)):clamp((Math.abs(wheel.slipRatio??0.127)-0.04)/0.087)
      traction=Math.max(traction,contact*(0.25+0.75*intervention))
    }
    slip=Math.max(slip,(wheel.slip||0)*contact*(1-locking))
    if(speed>6&&typeof wheel.front==='boolean'&&Number.isFinite(wheel.slipAngle)){
      const angle=Math.abs(wheel.slipAngle)
      const sideSlip=Math.min(wheel.slip||0,clamp((angle-0.083)*5.5))*contact*(1-locking)
      if(wheel.front){
        frontLoad+=wheel.load;frontAngle+=angle*wheel.load;frontSlide=Math.max(frontSlide,sideSlip)
      }else{
        rearLoad+=wheel.load;rearAngle+=angle*wheel.load;rearSlide=Math.max(rearSlide,sideSlip)
      }
    }
    hydro=Math.max(hydro,clamp(((wheel.hydro||0)-0.025)/0.42)*contact)
  }
  grass=Math.sqrt(clamp(grass/4))
  runoff=Math.sqrt(clamp(runoff/4))
  const balance=frontLoad&&rearLoad?frontAngle/frontLoad-rearAngle/rearLoad:0
  if(balance<0.055||frontSlide<slip*0.8)frontSlide=0
  if(balance> -0.055||rearSlide<slip*0.8)rearSlide=0
  if(frontSlide||rearSlide)slip=0
  const hit=sim.road&&Math.abs(sim.side)>sim.road.width?scrapeContact(sim):null
  const scrape=hit&&Math.abs(hit.sliding)>=1.2?hit.pressure*Math.sqrt(clamp(Math.abs(hit.sliding)/47))*(sim.settings?.wet?0.64:1):0
  const {shiftLevel,stopLevel,strikeLevel}=state
  state.shiftLevel=0;state.stopLevel=0;state.strikeLevel=0
  const pavers=Math.sqrt(clamp(paving/4))*clamp((speed-2)/17)
  const pulse=mixPulse({'轮圈冲击':Math.sqrt(strikeLevel||0),'悬架触底':stopLevel,'轮圈受损':rim,'轮胎失压':deflation,'胎面磨平':flat,'换挡':shiftLevel,ABS:abs,'抱死':lock,'方向盘打满':Number(now<state.limitUntil),'路肩':curb,'草地':grass,'植草砖':pavers,'缓冲区':runoff,'牵引力控制':traction,'水膜':hydro,'前轮侧滑':frontSlide,'后轮侧滑':rearSlide,'滑移':slip,'擦墙':scrape},state,now,speed,strength)
  if(pulse?.source==='植草砖')state.nextPulse=now+clamp(1000*(4.12/16)*7/speed,55,145)
  state.limitUntil=0
  if(!pulse&&now<state.drsUntil){
    state.drsUntil=0
    return mixPulse({'DRS 就绪':1},state,now,speed,strength)
  }
  if(!pulse&&state.elevationLevel){
    const level=state.elevationLevel
    state.elevationLevel=0;state.elevationUntil=0
    return mixPulse({[state.elevation>0?'坡底增载':'坡顶卸载']:level},state,now,speed,strength)
  }
  if(!pulse){
    const steering=steeringPulse(sim,state,now,speed,strength,steeringGain)
    if(steering||!dirt||now<state.nextDirt)return steering
    const shedding=mixPulse({'胎面泥沙':Math.sqrt(dirt)},state,now,speed,strength)
    if(shedding){state.nextDirt=state.nextPulse;state.nextPulse=now+shedding.duration}
    return shedding
  }
  if(pulse){
    const brakeLock=sim.brake>0?lock:0
    const gain=strength*clamp((speed-1)/6)
    const reverse=sim.reverseTime>0.42
    if(reverse&&pulse.source==='牵引力控制')pulse.source='倒车牵引力控制'
    pulse.brakePulse=Math.max(abs*0.56,brakeLock*0.75,reverse?traction*0.44:0)*gain
    pulse.throttlePulse=reverse?0:traction*0.44*gain
  }
  if(pulse&&rimWheel){
    const turn=2*Math.PI
    const remainder=state.rimWheel===rimWheel&&Number.isFinite(state.rimSpin)?(rimWheel.spin-state.rimSpin)%turn:0
    state.rimWheel=rimWheel;state.rimSpin=rimWheel.spin-remainder;state.nextRim=now+1000/rimRate
  }
  return pulse
}
function mixPulse(levels,state,now,speed,strength){
  const moving=clamp((speed-1)/6)
  let strong=0,weak=0,dominant=null
  for(const pattern of feedbackPatterns){
    const level=levels[pattern.source]
    if(!level)continue
    const heavy=pattern.strong*level,light=pattern.weak*level
    if(Math.max(heavy,light)>Math.max(strong,weak))dominant=pattern
    strong=Math.max(strong,heavy);weak=Math.max(weak,light)
  }
  if(!dominant||Math.max(strong,weak)*moving<0.045)return null
  const {source,duration,gap,shorten=0}=dominant
  state.nextPulse=now+gap-shorten*clamp(speed/50)
  const gain=moving*strength
  return {source,strong:strong*gain,weak:weak*gain,duration}
}
function describePulse(pulse,duration=pulse.duration){
  return `${pulse.source}，握把峰值 ${Math.round(Math.max(pulse.strong,pulse.weak)*100)}%，持续 ${duration} 毫秒。`
}
export function feedback(sim){
  if(!config.rumble||!config.strength||!pad||suspended||document.hidden||get('dialog').open||!actuator()){
    pauseFeedback()
    takeRoadPeaks(sim)
    return
  }
  const state=feedbackState,pulse=drivingPulse(sim,state,performance.now(),config.strength,config.steeringGain)
  if(!pulse)return
  tuneGrip(pulse,config)
  lastFeedback=`上次驾驶信号为${describePulse(pulse)}`
  state.pending=true
  const pending=vibrate(pulse)
  pending.then(response=>{
    if(state!==feedbackState)return
    state.pending=false
    if(response){
      state.failures=0
      lastFeedback=`上次驾驶信号为${describePulse(pulse,response.duration)}${describeMotor(response)}`
      return
    }
    state.queuedImpact=0
    state.failures=Math.min(4,(state.failures||0)+1)
    const delay=750*2**(state.failures-1)
    state.retryAt=performance.now()+delay
    lastFeedback=`驾驶振动请求未完成，将在 ${delay/1000} 秒后允许重试。`
  })
}
export {soundOn,sound} from './audio.js'
