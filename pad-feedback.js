// Capture only numbers from the simulation before any asynchronous motor calls.
// A request may mix several signals. Its two motor levels belong to the mix.
const cues=['转向回正','向左跑偏','向右跑偏','方向盘打满']
const impact=/^(左侧|右侧)?(缓冲墙)?碰撞$/
export const discCueGains=Object.freeze({'制动盘水膜':'discWetGain','制动盘低温':'discColdGain','制动热衰减':'discHotGain'})
const discChannels=Object.fromEntries(Object.entries(discCueGains).map(([cue,gain])=>[gain.slice(0,-4),cue]))
// Only the dominant pattern is available for these cues. Bind names to fixed
// report fields so imported diagnostics never supply a display label.
const driverCues={
  slowZone:['慢行区制动提示','慢行区超速'],
  drsReady:['DRS 就绪'],reserve:['前轴抓地余量低','后轴抓地余量低','两轴抓地余量低'],
  hydro:['水膜'],gripRecovery:['恢复抓地'],stability:['稳定辅助减压'],
  suspension:['悬架触底','车轮落地'],elevation:['坡底增载','坡顶卸载'],
  rimStrike:['轮圈冲击'],rimDamage:['轮圈受损'],deflation:['轮胎失压'],
  flatSpot:['胎面磨平'],debris:['胎面泥沙'],scrape:['擦墙'],
  mirror:['左后视镜擦碰','右后视镜擦碰','后视镜擦碰'],
  offTrack:['草地','砂石','植草砖','缓冲区']
}
const driverFields=new Map(Object.entries(driverCues).flatMap(([field,names])=>names.map(name=>[name,field])))
const biasKeys=new Map([['轮圈冲击','strikeBias'],['轮圈受损','rimBias'],['轮胎失压','flexBias'],
  ['胎面磨平','flatBias'],['擦墙','scrapeBias'],['草地','grassBias'],['砂石','gravelBias'],
  ['植草砖','paverBias'],['缓冲区','runoffBias']])
const channels=['steering','abs','curb','impact','traction','slide','lock','shift','shiftCue','engine','road','pressure',...Object.keys(discChannels),...Object.keys(driverCues)]
const tractionCues=['牵引力控制','倒车牵引力控制','起步空转','驱动轮空转']
const slideCues=['前轮侧滑','后轮侧滑','滑移']
const finite=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max
const unit=value=>finite(value,0,1)
const signed=value=>finite(value,-1,1)
const pct=value=>value>0&&value<0.01?'不足 1%':Math.round(value*100)+'%'
const fixed=value=>Math.round(value*10)/10
const wheelNames=['左前','右前','左后','右后']
export function wheelBit(wheel){
  if(typeof wheel.front!=='boolean'||!Number.isFinite(wheel.side)||!wheel.side)return 0
  return 1<<((wheel.front?0:2)+(wheel.side>0?1:0))
}
export function drivingVehicle(sim,state,pulse){
  if(!pulse)return null
  const steering=cues.includes(pulse.source),hit=impact.test(pulse.source)
  const disc=discCueGains[pulse.source]?.slice(0,-4)
  const driver=driverFields.get(pulse.source)
  if(!driver&&!steering&&!hit&&!disc&&!state.mixedAbs&&!state.mixedCurb&&!state.mixedTraction&&!state.mixedSlide&&!state.mixedLock&&!state.mixedShift&&!pulse.texture)return null
  const speed=hit&&Number.isFinite(state.queuedSpeed)?state.queuedSpeed:Math.hypot(sim.speed||0,sim.lat||0)
  const vehicle={speedKmh:fixed(speed*3.6),beforeStrong:pulse.strong,beforeWeak:pulse.weak}
  if(driver==='mirror'){
    const mirror=state.mirror
    if(mirror&&mirror.clock===pulse.mirrorClock&&unit(mirror.left)&&unit(mirror.right)){
      vehicle.mirrorLevel=Math.max(mirror.left,mirror.right)
      vehicle.driverCue=pulse.source
    }
  }else if(driver&&unit(state.selectedLevel)&&state.selectedLevel>0){
    vehicle.driverCue=pulse.source
    vehicle[driver+'Level']=state.selectedLevel
    const biasKey=biasKeys.get(pulse.source)
    if(biasKey&&signed(state[biasKey]))vehicle.driverBias=state[biasKey]
    if(driver==='reserve'){
      const load=sim.cornerReserve
      if(load&&load.serial===pulse.reserveSerial&&unit(load.front)&&unit(load.rear)){
        vehicle.frontUse=load.front;vehicle.rearUse=load.rear
      }
    }else if(driver==='drsReady'){
      if(Number.isInteger(sim.gear))vehicle.gear=sim.gear
      if(unit(sim.throttle))vehicle.throttle=sim.throttle
    }else if(driver==='hydro'||driver==='stability'||driver==='slowZone'){
      if(unit(sim.brake))vehicle.brake=sim.brake
    }
  }
  if(steering){
    vehicle.steeringLevel=state.selectedLevel
    vehicle.steeringCue=pulse.source
    if(Number.isFinite(sim.steeringTorque))vehicle.torqueNm=fixed(sim.steeringTorque)
    if(signed(sim.steeringPull))vehicle.pull=sim.steeringPull
    if(signed(state.wheelTarget))vehicle.target=state.wheelTarget
  }
  if(state.mixedLock){
    vehicle.lockLevel=state.mixedLock
    vehicle.lockWheels=sim.wheels?.reduce((mask,wheel)=>wheel.brakeLocked?mask|wheelBit(wheel):mask,0)??0
    vehicle.serviceLocked=!!(sim.brakeLocked||vehicle.lockWheels)
    if(unit(sim.brake))vehicle.brake=sim.brake
  }
  if(state.mixedShift){
    vehicle.shiftLevel=state.mixedShift
    if(Number.isInteger(sim.gear))vehicle.gear=sim.gear
  }
  if(disc){
    vehicle[disc+'Level']=state.selectedLevel
    if(unit(pulse.discLoss))vehicle.discLoss=pulse.discLoss
    if(unit(sim.brake))vehicle.brake=sim.brake
  }
  if(pulse.texture){
    vehicle.textureCue=pulse.source
    const key=pulse.shiftCue?'shiftCue':pulse.source==='滚动路噪'?'road':pulse.source.endsWith('压感')?'pressure':'engine'
    vehicle[key+'Level']=pulse.textureLevel
    if(pulse.shiftCue&&Number.isInteger(sim.gear))vehicle.gear=sim.gear
    if(unit(sim.rev))vehicle.rev=sim.rev
    if(unit(sim.throttle))vehicle.throttle=sim.throttle
    if(unit(sim.brake))vehicle.brake=sim.brake
    vehicle.gridHeld=!!sim.gridHeld
  }
  if(state.mixedAbs){
    vehicle.absLevel=state.mixedAbs
    vehicle.absWheels=state.absMask
    if(unit(sim.brake))vehicle.brake=sim.brake
  }
  if(state.mixedCurb){
    vehicle.curbLevel=state.mixedCurb
    vehicle.curbWheels=state.curbMask
    if(signed(state.curbBias))vehicle.curbBias=state.curbBias
  }
  if(state.mixedTraction){
    vehicle.tractionLevel=state.mixedTraction
    vehicle.tractionCue=state.tractionCue
    if(state.tractionCue?.endsWith('牵引力控制'))vehicle.tractionWheels=state.tractionMask
    if(unit(sim.throttle))vehicle.throttle=sim.throttle
  }
  if(state.mixedSlide){
    vehicle.slideLevel=state.mixedSlide
    vehicle.slideCue=state.slideCue
    if(Number.isFinite(sim.lat))vehicle.lateralKmh=fixed(sim.lat*3.6)
  }
  if(hit){
    vehicle.impactLevel=state.selectedLevel
    const location=state.queuedLocation
    if(location){
      vehicle.impactBias=location.bias
      vehicle.padded=!!location.padded
      if(Number.isFinite(location.contactSpeed))vehicle.contactKmh=fixed(location.contactSpeed*3.6)
    }
  }
  for(const field of channels){
    if(!vehicle[field+'Level']||field==='steering'&&pulse.source!=='转向回正')continue
    if(Object.hasOwn(driverCues,field)&&field!=='reserve')continue
    const key=field+'Gain'
    if(field==='reserve'&&!unit(state[key]))continue
    vehicle[key]=unit(state[key])?state[key]:1
  }
  return vehicle
}
export function rememberDriveSignals(signals,command){
  for(const field of channels)if(command.vehicle?.[field+'Level']>0){
    const prior=signals[field]
    signals[field]={...command,completed:(prior?.completed||0)+1,fallbacks:(prior?.fallbacks||0)+Number(command.recovered===true)}
  }
}
export function expectedMotorCommand(plan){
  if(!plan)return null
  const {type,duration,channels}=plan
  if(type==='pulse')return {type,duration,strength:channels[0].level}
  const expected={type,duration,strongMagnitude:channels[0].level,weakMagnitude:channels[1].level}
  if(type==='trigger-rumble')Object.assign(expected,{leftTrigger:channels[2].level,rightTrigger:channels[3].level})
  return expected
}
export function copyMotorCommand(command){
  const result={...command}
  if(command.vehicle)result.vehicle={...command.vehicle}
  if(command.expected)result.expected={...command.expected}
  return result
}
export function copyDriveSignals(signals){
  if(!signals)return
  const copy={}
  for(const field of channels)if(signals[field])copy[field]=copyMotorCommand(signals[field])
  if(Object.keys(copy).length)return copy
}
function wheels(mask){
  if(!Number.isInteger(mask)||mask<1||mask>15)return ''
  return '（'+wheelNames.filter((_,index)=>mask&(1<<index)).join('、')+'轮）'
}
function side(bias){
  return signed(bias)?(bias<0?'偏左':bias>0?'偏右':'居中')+(bias?pct(Math.abs(bias)):''):''
}
function motorOutput(command){
  const {type,strength,strongMagnitude:strong,weakMagnitude:weak,leftTrigger:left,rightTrigger:right}=command
  if(type==='pulse')return unit(strength)?'单马达 '+pct(strength):''
  if(!unit(strong)||!unit(weak))return ''
  const grip=`握把强 ${pct(strong)}、弱 ${pct(weak)}`
  if(type==='dual-rumble')return grip
  if(type==='trigger-rumble'&&unit(left)&&unit(right))return grip+`，扳机左 ${pct(left)}、右 ${pct(right)}`
  return ''
}
export function motorPlanComparison(command){
  const expected=command?.expected
  if(!expected||!Number.isInteger(expected.duration)||!finite(expected.duration,1,1000))return ''
  const before=motorOutput(expected),after=motorOutput(command)
  if(!before||!after||!Number.isInteger(command.duration)||!finite(command.duration,1,1000))return ''
  if(command.type===expected.type&&command.duration===expected.duration&&before===after)return ''
  return '原预计'+before+'，持续 '+expected.duration+' 毫秒。'
}
// Offline reports are supplied by a user. Do not echo arbitrary field values.
export function driveSignalLines(signals){
  const lines=[]
  for(const field of channels){
    const command=signals?.[field],v=command?.vehicle
    if(!v||!finite(v.speedKmh,0,2000)||!unit(v.beforeStrong)||!unit(v.beforeWeak))continue
    const level=v[field+'Level'],output=motorOutput(command)
    if(!unit(level)||!level||!output||!Number.isInteger(command.duration)||!finite(command.duration,1,1000))continue
    let label,extra=''
    if(field==='steering'){
      if(!cues.includes(v.steeringCue))continue
      label=v.steeringCue
      if(finite(v.torqueNm,-10000,10000))extra+=`，转向扭矩 ${fixed(v.torqueNm)} N·m`
      if(signed(v.pull)&&v.steeringCue.includes('跑偏'))extra+=`，跑偏量 ${pct(Math.abs(v.pull))}`
      if(signed(v.target))extra+=`，转向目标 ${Math.round(v.target*100)}%`
    }else if(field==='lock'){
      label=v.serviceLocked===true?'制动抱死'+wheels(v.lockWheels):'车轮抱死'
      if(unit(v.brake))extra+='，制动输入 '+pct(v.brake)
    }else if(field==='shift'){
      label='换挡'
      if(Number.isInteger(v.gear)&&finite(v.gear,1,12))extra+='，进入 '+v.gear+' 挡'
    }else if(field==='shiftCue'){
      label='升挡提示'
      if(Number.isInteger(v.gear)&&finite(v.gear,1,12))extra+='，当前 '+v.gear+' 挡'
      if(unit(v.rev))extra+='，转速比例 '+pct(v.rev)
    }else if(Object.hasOwn(discChannels,field)){
      label=discChannels[field]
      if(unit(v.brake))extra+='，制动输入 '+pct(v.brake)
      if(unit(v.discLoss))extra+='，该项模型制动效率损失 '+pct(v.discLoss)
    }else if(Object.hasOwn(driverCues,field)){
      if(!driverCues[field].includes(v.driverCue))continue
      label=v.driverCue
      if(field==='reserve'&&unit(v.frontUse)&&unit(v.rearUse))extra+='，横向抓地利用率前轴 '+pct(v.frontUse)+'、后轴 '+pct(v.rearUse)
      if(field==='drsReady'){
        if(Number.isInteger(v.gear)&&finite(v.gear,1,12))extra+='，当前 '+v.gear+' 挡'
        if(unit(v.throttle))extra+='，油门输入 '+pct(v.throttle)
      }
      if(field==='slowZone')extra+='，限速 80 km/h'
      if((field==='hydro'||field==='stability'||field==='slowZone')&&unit(v.brake))extra+='，制动输入 '+pct(v.brake)
      if(biasKeys.has(v.driverCue)&&signed(v.driverBias))extra+='，信号'+side(v.driverBias)
    }else if(field==='engine'||field==='road'||field==='pressure'){
      const names={engine:['发车预转','引擎转速'],road:['滚动路噪'],pressure:['刹车压感','油门压感']}
      if(!names[field].includes(v.textureCue))continue
      label=v.textureCue
      if(field==='engine'&&unit(v.rev))extra+='，转速比例 '+pct(v.rev)
      if(field==='pressure'&&unit(v.throttle)&&unit(v.brake))extra+='，油门 '+pct(v.throttle)+'、刹车 '+pct(v.brake)
    }else if(field==='abs'){
      label='ABS'+wheels(v.absWheels)
      if(unit(v.brake))extra+=`，制动输入 ${pct(v.brake)}`
    }else if(field==='curb'){
      label='路肩'+wheels(v.curbWheels)
      if(signed(v.curbBias))extra+='，路肩信号'+side(v.curbBias)
    }else if(field==='traction'){
      if(!tractionCues.includes(v.tractionCue))continue
      label=v.tractionCue+wheels(v.tractionWheels)
      if(unit(v.throttle))extra+='，油门输入 '+pct(v.throttle)
    }else if(field==='slide'){
      if(!slideCues.includes(v.slideCue))continue
      label=v.slideCue
      if(finite(v.lateralKmh,-2000,2000))extra+='，横向车速 '+fixed(v.lateralKmh)+' km/h'
    }else{
      label=v.padded===true?'缓冲墙碰撞':'碰撞'
      if(signed(v.impactBias))extra+='，接触点'+side(v.impactBias)
      if(finite(v.contactKmh,0,2000))extra+=`，碰撞相对速度 ${fixed(v.contactKmh)} km/h`
    }
    const mixed=channels.filter(key=>unit(v[key+'Level'])&&v[key+'Level']).length>1?'混合请求':'请求'
    const peak=pct(Math.max(v.beforeStrong,v.beforeWeak))
    if(unit(v[field+'Gain']))extra+=`，当时振动比例 ${pct(v[field+'Gain'])}`
    if(Number.isSafeInteger(command.completed)&&command.completed>0&&Number.isSafeInteger(command.fallbacks)&&finite(command.fallbacks,0,command.completed))extra+='，本次连接完成 '+command.completed+' 次，其中回退 '+command.fallbacks+' 次'
    lines.push(`最近驾驶${label}，车速 ${fixed(v.speedKmh)} km/h，信号 ${pct(level)}${extra}。握把校准前峰值 ${peak}，${command.recovered===true?'回退后':''}${mixed}${output}，持续 ${command.duration} 毫秒。`+motorPlanComparison(command))
  }
  return lines
}
