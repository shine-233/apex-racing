import {describePedalReturn} from './pedal-return.js'
import {pedalPointList,pedalReturnSummary} from './pad-linearity.js'
import {readFile,stat} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {Worker,parentPort,workerData} from 'node:worker_threads'
import {cars} from './catalog.js'
import {motorTimingLines} from './pad-timing.js'
import {driveSignalLines,motorPlanComparison,discCueGains} from './pad-feedback.js'
import {pedalHandoff,describePedalHandoff} from './pad-pedals.js'
import {dampingTrace,describeDamping,dampingReference,describeDampingReference} from './steering.js'
import {steeringTravel,compareRackResponse,steeringFraction,stickReference,describeStickReference,steeringReturnSummary,describeSteeringReturn} from './steering.js'
import {axisRaw,calibratedInput,canReleaseTogether,paddleWarning,pedalNoiseAssessment,previewCurve,releaseSignalWarning,steeringNoise,steeringOvertravel,windowStats} from './controls.js'

const usage=`node pad-report-replay.mjs <诊断报告.json | --demo> [--detail] [--advice] [--steps] [--curves]
按原采样间隔在内存中重放转向轴、左右转向按键、油刹、手刹、换挡拨片和手动 DRS 请求，使用当前 controls.js。
zeroed 统计校准值非零但回放输出为零的帧，mismatches 统计其余差异。
--detail 包含每帧相对报告时刻的毫秒数、校准目标和回放结果。指定方向盘行程后同时列出车型转向角度。
--advice 说明归零时间、共用输入、曲线前的残余输入和中间点修正。含车型和模拟转角的报告会用同一段采样比较平滑与快速跟随。先回正方向并完全松开踏板，再操作目标输入并立即导出报告。
--steps 按 120 Hz 固定步长重放驾驶输入，起始余量为零。配合 --detail 查看每帧各步的输入，不模拟车辆运动。
--curves 列出转向、油门、刹车及压敏或多点校准手刹的理论曲线刻度。travel 为校准后的行程比例，raw 为对应原始值，command 为计入死区、曲线和车型限位后的指令，degrees 为固定转角模式的座舱目标角。左转为负。
每次从新连接开始，首段可能需要回中或松开。缺少录制窗口前的状态，无法还原原比赛。
转向按键与转向轴分别重放。混合设备的 drivingSteer 还表示按键优先后的转向输入。--advice 可同时解释报告中的马达响应记录。回放不触发振动，不包含键盘或比赛物理。输出省略设备标识与文件路径。`

const fields=['steer','throttle','brake','hand']
const within=(value,low,high)=>Number.isFinite(value)&&value>=low&&value<=high
const blank=()=>({steer:'-',throttle:'-',brake:'-',hand:'-',pause:'-',reset:'-',cam:'-',rumble:false})

function requireData(condition,message){
  if(!condition)throw new Error(message)
}

function device(index){
  return {index,id:`Replay ${index}`,connected:true,mapping:'',axes:[],buttons:[],profile:blank(),sources:new Map()}
}

function sourceKey(code){
  return (code[0]==='b'?'b':'a')+Number(code.slice(1))
}

function bind(pad,field,code,raw){
  const button=code[0]==='b'
  const key=sourceKey(code)
  const existing=pad.sources.get(key)
  if(existing){
    requireData(raw.every((value,index)=>value===existing.raw[index]),'共用输入的原始曲线不一致。')
    return code[0]+existing.index
  }
  const index=button?pad.buttons.push({value:0,pressed:false})-1:pad.axes.push(0)-1
  const pressed=button?pad.pressed?.[key]:undefined
  if(pressed!==undefined)requireData(Array.isArray(pressed)&&pressed.length===raw.length&&pressed.every(value=>typeof value==='boolean'),`${field} 按下状态无效。`)
  pad.sources.set(key,{button,index,raw,pressed})
  return code[0]+index
}

function decodeSwitches(report,times,primary){
  if(!report.switches)return {}
  const readings={}
  for(const field of ['shiftUp','shiftDown','hand']){
    const code=report.bindings?.[field],trace=report.switches[field]
    if(!trace&&(!code||code==='-'||field==='hand'&&report.inputs?.hand))continue
    const name=field==='hand'?'开关手刹':'拨片'
    requireData(field!=='hand'||!report.inputs?.hand,'同一手刹不能同时记录开关和模拟曲线。')
    requireData(typeof code==='string'&&/^[bpnfr]\d{1,16}$/.test(code)&&Number.isSafeInteger(Number(code.slice(1))),`${name}映射无效。`)
    const button=code[0]==='b',raw=trace
    requireData(Array.isArray(raw)&&raw.length===times.length&&raw.every(value=>value===null||within(value,button?0:-1,1)),`${name}曲线无效。`)
    primary.profile[field]=bind(primary,field,code,raw)
    readings[field]=raw
  }
  if(readings.shiftUp||readings.shiftDown){
    requireData(Number.isInteger(report.debounceMs)&&within(report.debounceMs,0,200),'拨片防抖时间无效。')
    primary.profile.debounce=report.debounceMs
  }
  return {paddles:readings.shiftUp||readings.shiftDown?readings:null,handSwitch:readings.hand}
}

function decodeTurnKeys(report,times,primary){
  if(!report.turnKeys)return null
  const buttons=device(0),turns={}
  buttons.pressed=primary.pressed
  for(const field of ['turnLeft','turnRight']){
    const code=report.bindings?.[field]
    if(!code||code==='-')continue
    requireData(typeof code==='string'&&/^b\d{1,16}$/.test(code)&&Number.isSafeInteger(Number(code.slice(1))),'转向按键映射无效。')
    const raw=report.turnKeys[field]
    requireData(Array.isArray(raw)&&raw.length===times.length&&raw.every(value=>value===null||within(value,0,1)),'转向按键曲线无效。')
    const pedal=primary.sources.get(sourceKey(code))
    if(pedal)requireData(raw.every((value,index)=>value===pedal.raw[index]),'转向按键与踏板共用输入的原始曲线不一致。')
    buttons.profile[field]=bind(buttons,field,code,raw)
    turns[field]=raw
  }
  return buttons.sources.size?{buttons,turns}:null
}

function decodeDrs(report,times,primary,turnKeys){
  if(!report.drs)return null
  const code=report.bindings?.drs
  requireData(typeof code==='string'&&/^[bpnfr]\d{1,16}$/.test(code)&&Number.isSafeInteger(Number(code.slice(1))),'DRS 映射无效。')
  const {values,pressAbove,releaseAtOrBelow}=report.drs
  requireData(Array.isArray(values)&&values.length===times.length&&values.every(value=>value===null||within(value,0,1)),'DRS 曲线无效。')
  requireData(pressAbove===0.5&&releaseAtOrBelow===0.4,'DRS 按下或松开阈值与当前版本不一致。')
  const key=sourceKey(code),mode=code[0]
  const shared=primary.sources.get(key)??turnKeys?.buttons.sources.get(key)
  const raw=shared?.raw??values.map(value=>value===null?null:axisRaw(mode,value))
  primary.profile.drs=bind(primary,'drs',code,raw)
  const projected=raw.map(value=>value===null?null:calibratedInput(primary.profile,'drs',value))
  if(shared)requireData(projected.every((value,index)=>value===null?values[index]===null:values[index]!==null&&Math.abs(value-values[index])<1e-7),'DRS 与共用输入的原始曲线不一致。')
  return projected
}

function decode(report){
  requireData(report?.format==='apex6-pad-diagnostics'&&report.version===1,'请提供 APEX v1 硬件诊断报告。')
  const times=report.trace?.offsetMs
  requireData(Array.isArray(times)&&times.length>0&&times.length<=2048,'无有效采样时间。')
  for(const [sample,time] of times.entries())requireData(within(time,-2000,0)&&(!sample||time>=times[sample-1]),'采样时间超出两秒窗口或顺序颠倒。')
  const primary=device(0),pedals=report.pedals==null?null:device(1),channels=[],absent=[]
  primary.pressed=report.pressed
  if(pedals)pedals.pressed=report.pedals.pressed
  for(const [pad,timestamp] of [[primary,report.timing?.timestamp],[pedals,report.pedals?.timestamp]]){
    if(pad&&timestamp?.source==='Gamepad.timestamp'&&['nonmonotonic','stale'].includes(timestamp.status))pad.clockIssue=timestamp.status
  }
  const pedalsDisconnected=report.pedalsDisconnected===true
  let car
  for(const field of fields){
    const pedal=field==='throttle'||field==='brake'
    if(pedal&&pedalsDisconnected)continue
    const paired=!!pedals&&pedal
    const source=paired?report.pedals:report,trace=paired?source:source.trace
    const input=source.inputs?.[field],code=source.bindings?.[field]
    if(!input)continue
    if(['unassigned','unavailable'].includes(input.status)){
      absent.push({field,paired,status:input.status})
      continue
    }
    const steer=field==='steer',hand=field==='hand'
    const pattern=steer?/^[ai]\d{1,16}$/:hand&&input.pressureHand!==true?/^[pnfr]\d{1,16}$/:/^[bpnfr]\d{1,16}$/
    requireData(typeof code==='string'&&pattern.test(code)&&Number.isSafeInteger(Number(code.slice(1))),`${field} 映射无效。`)
    const raw=trace.raw?.[field],output=trace.output?.[field]
    requireData([raw,output].every(values=>Array.isArray(values)&&values.length===times.length),`${field} 曲线长度不匹配。`)
    for(const [index,value] of raw.entries()){
      const valid=value===null?output[index]===null:within(value,code[0]==='b'?0:-1,1)&&within(output[index],steer?-1:0,1)
      requireData(valid,`${field} 第 ${index+1} 帧格式无效。`)
    }
    const pad=paired?pedals:primary,profile=pad.profile
    profile[field]=bind(pad,field,code,raw)
    if(steer){
      Object.assign(profile,{center:input.center,steerLow:input.low,steerHigh:input.high,dead:input.dead,expo:input.expo,wheelSteer:input.wheelSteer??false,wheelTravel:input.wheelTravel??0})
      if(input.steerPoints!==undefined)profile.steerPoints=input.steerPoints
      if(input.steerDamping!==undefined)profile.steerDamping=input.steerDamping
      if(trace.dampedSteer!==undefined){
        requireData(Array.isArray(trace.dampedSteer)&&trace.dampedSteer.length===times.length&&trace.dampedSteer.every((value,index)=>
          output[index]===null?value===null:within(value,-1,1)),'转向抑抖曲线无效。')
      }
      if(report.fastWheel!==undefined)profile.fastWheel=report.fastWheel
      if(report.fastStick!==undefined)profile.fastStick=report.fastStick
      if(profile.wheelSteer&&(profile.wheelTravel||input.vehicleTravel!==undefined)){
        car=cars.find(candidate=>steeringTravel(candidate)===input.vehicleTravel&&(input.vehicleId===undefined||input.vehicleId===candidate.id))
        requireData(car,'无法确定报告中的车型总转角。')
        if(trace.targetDegrees!==undefined){
          const angles=trace.targetDegrees
          requireData(Array.isArray(angles)&&angles.length===times.length&&angles.every((angle,index)=>
            output[index]===null?angle===null:within(angle,-1080,1080)),'座舱目标角度曲线无效。')
        }
        if(trace.rackDegrees!==undefined){
          requireData(Array.isArray(trace.rackDegrees)&&trace.rackDegrees.length===times.length&&trace.rackDegrees.every((angle,index)=>
            output[index]===null?angle===null:within(angle,-1080,1080)),'模拟跟随角度曲线无效。')
        }
      }
    }else{
      profile[field+'Range']={rest:input.rest,full:input.full}
      if('points' in input)profile[field+'Range'].points=input.points
      if(hand&&'pressureHand' in input)profile.pressureHand=input.pressureHand
      profile[field+'Dead']=input.dead
      if(hand)profile.analogHand=true
      else profile[field+'Expo']=input.expo??1
    }
    const stickCar=steer&&!profile.wheelSteer&&input.vehicleId!==undefined?cars.find(candidate=>candidate.id===input.vehicleId):undefined
    channels.push({field,raw,output,profile,stickCar,damped:steer?trace.dampedSteer:undefined,angles:steer?trace.targetDegrees:undefined,rack:steer&&input.vehicleId!==undefined?trace.rackDegrees:undefined})
  }
  const hand=report.bindings?.hand
  if(!report.inputs?.hand&&typeof hand==='string'&&/^[bpnfr]\d{1,16}$/.test(hand)){
    const key=sourceKey(hand)
    const shared=['throttle','brake'].some(field=>primary.profile[field]!=='-'&&sourceKey(report.bindings[field])===key)
    if(shared)primary.profile.hand=hand[0]+primary.sources.get(key).index
  }
  const {paddles,handSwitch}=decodeSwitches(report,times,primary)
  const turnKeys=decodeTurnKeys(report,times,primary)
  const drs=decodeDrs(report,times,primary,turnKeys)
  requireData(channels.length||turnKeys||drs||paddles||handSwitch,pedalsDisconnected?'分体踏板已断开，没有其他可重放曲线。请重新配对后导出报告。':'报告没有可重放的驾驶曲线。')
  if(!primary.sources.size)primary.axes.push(0)
  const pads=pedals?.sources.size?[primary,pedals]:[primary]
  return {times,channels,absent,car,pads,pedalsDisconnected,turnKeys,drs,paddles,handSwitch,paddleIssue:paddles&&paddleWarning(report.bindings)}
}

function setSample(pads,sample){
  for(const pad of pads)for(const {raw,button,index,pressed} of pad.sources.values()){
    const value=raw[sample]??NaN
    if(button)Object.assign(pad.buttons[index],{value,pressed:pressed?.[sample]??value>=0.5})
    else pad.axes[index]=value
  }
}

async function run({times,channels,car,pads,pedalsDisconnected,turns,drs,paddles,handSwitch,steps},detail){
  const controls=await import(`./controls.js?replay=${++generation}`)
  const storage=new Map()
  for(const pad of pads){
    const {profile}=controls.parsePadBackup(pad.profile)
    storage.set('apex5.pad.'+pad.id,JSON.stringify(profile))
  }
  let now=0,lag=0,lastPaddle,lastDelivered
  const nodes={device:{},dialog:{open:false}}
  if(steps)nodes.hud={hidden:false}
  const environment={document:{hidden:false,getElementById:id=>nodes[id]??null},performance:{now:()=>now},navigator:{getGamepads:()=>pads},localStorage:{getItem:key=>storage.get(key)??null}}
  const originals=new Map()
  const summary={start:'fresh-connection',frames:times.length,spanMs:times.at(-1)-times[0],channels:{}}
  if(car)summary.steering={wheelTravel:pads[0].profile.wheelTravel,vehicleTravel:steeringTravel(car),clippedFrames:0}
  const steering=channels.find(channel=>channel.field==='steer')
  const commands=steering?.output.map(value=>value===null?null:controls.wheelTarget(steering.profile,car,value))
  if(commands&&!pads[0].clockIssue){
    const reference=dampingReference(commands,times)
    const {profile,raw,output}=steering
    if(reference&&reference.band>(profile.steerDamping||0)&&raw.every((value,i)=>value!==null&&Math.abs(calibratedInput(profile,'steer',value)-output[i])<=1e-7))summary.dampingReference=reference
  }
  const damping=steering?.profile.steerDamping?dampingTrace(commands,times,steering.profile.steerDamping):null
  if(damping){
    summary.steeringDamping=damping.summary
    if(steering.damped)for(const [index,value] of damping.trace.entries()){
      if(value===null)continue
      const difference=Math.abs(value-steering.damped[index])
      if(difference<=1e-7)continue
      const mismatch=summary.steeringDamping.mismatch??={frames:0,maximum:0,firstMs:times[index]}
      mismatch.frames++;mismatch.maximum=Math.max(mismatch.maximum,difference)
    }
  }
  if(steering?.stickCar)summary.stickReference={...stickReference(steering.stickCar),mode:steering.profile.fastStick?'fast':'smooth'}
  if(steering?.profile.steerPoints){
    const {profile}=steering
    const linear={...profile,steerPoints:undefined}
    const points=[]
    for(const raw of profile.steerPoints){
      if(raw===null)continue
      const sign=profile.steer[0]==='i'?-1:1
      const fraction=sign*steeringFraction(profile,raw)
      const change=fraction-sign*steeringFraction(linear,raw)
      points.push({side:fraction<0?'left':'right',percent:Math.round(100*Math.abs(fraction)),
        changePercent:100*change,changeDegrees:profile.wheelTravel?change*profile.wheelTravel/2:null})
    }
    summary.steeringCalibration={points}
  }
  let rack
  if(car&&steering?.rack){
    const {profile,raw}=steering
    const unfiltered=raw.map(value=>value===null?null:controls.wheelTarget(profile,car,calibratedInput(profile,'steer',value)))
    const commands=profile.steerDamping?dampingTrace(unfiltered,times,profile.steerDamping).trace:unfiltered
    const targets=commands.map(value=>value===null?null:value*steeringTravel(car)/2)
    const {model,comparison}=compareRackResponse(car,targets,times,profile.fastWheel,250)
    rack=model
    summary.steeringResponse={mode:profile.fastWheel?'fast':'smooth',steps:rack.steps,peakDegrees:rack.peakDegrees,rmsDegrees:rack.rmsDegrees,elapsedMs:rack.elapsedMs,limited:rack.limited}
    summary.steeringComparison=comparison
  }
  if(turns)summary.turnKeys={left:0,right:0,simultaneous:0,invalid:0,blocked:0}
  if(drs)summary.drs={requested:0,blocked:0,invalid:0,held:0}
  if(paddles)summary.paddles={up:0,down:0,invalid:0,debounceMs:pads[0].profile.debounce}
  if(handSwitch)summary.handSwitch={active:0,invalid:0}
  if(steps)summary.steps={hz:120,count:0,withoutStep:0,clamped:0,left:0,right:0,turnTaps:0,drs:0}
  if(steps&&pads[0].profile.steer!=='-')summary.steps.axisTaps=0
  if(steps&&paddles)summary.steps.paddles={up:0,down:0}
  if(steps&&handSwitch)summary.steps.handSwitch={active:0,taps:0}
  if(steps&&pads[0].profile.analogHand)summary.steps.handTravel={active:0,taps:0,peak:0}
  if(steps&&summary.steps.handTravel&&pads.at(-1).profile.brake!=='-')summary.steps.combinedBraking=0
  if(pedalsDisconnected)summary.pedalsDisconnected=true
  if(detail)summary.timeline=[]
  for(const {field} of channels)summary.channels[field]={invalid:0,zeroed:0,mismatches:0,peak:0,firstNonzeroMs:null}
  try{
    for(const [key,value] of Object.entries(environment)){
      originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key))
      Object.defineProperty(globalThis,key,{configurable:true,value})
    }
    const poll=availableSteps=>controls.poll(()=>{},car,availableSteps)
    for(const [sample,time] of times.entries()){
      now=time-times[0]
      setSample(pads,sample)
      if(!sample&&pads.length===2){
        poll()
        requireData(controls.pairPedals(1),'无法配对合成踏板。')
      }
      const elapsed=sample?time-times[sample-1]:0
      if(steps)lag+=Math.min(elapsed/1000,0.15)
      const result=poll(steps?Math.floor((lag+1e-10)*120):0),row={offsetMs:time}
      if(handSwitch){
        const raw=handSwitch[sample]
        if(raw===null)summary.handSwitch.invalid++
        if(result.hand)summary.handSwitch.active++
        if(detail)row.handSwitch={raw,active:!!result.hand}
      }
      if(paddles){
        const up=paddles.shiftUp?.[sample],down=paddles.shiftDown?.[sample]
        if(up===null||down===null)summary.paddles.invalid++
        const request=result.paddle&&result.paddle!==lastPaddle?result.paddle.direction:0
        if(request)summary.paddles[request>0?'up':'down']++
        lastPaddle=result.paddle
        if(detail)row.paddles={up,down,request}
        if(!steps&&lastPaddle)controls.keys.consumeHandbrake(result,lastPaddle)
      }
      if(steps){
        const totals=summary.steps
        if(elapsed>150)totals.clamped++
        if(sample&&lag+1e-10<1/120)totals.withoutStep++
        if(detail)row.steps=[]
        while(lag+1e-10>=1/120){
          totals.count++
          if(result.steer<0)totals.left++
          if(result.steer>0)totals.right++
          if(result.drs)totals.drs++
          const {steer,steerNeutral,hand}=result
          const axisTap=controls.keys.axisTap?.input===result
          const pedal=controls.keys.pedalSample
          if(pedal?.input===result){
            const taps=totals.pedalTaps??={throttle:0,brake:0}
            taps[pedal.field]++
          }
          if(handSwitch&&hand)totals.handSwitch.active++
          if(totals.handTravel&&result.handTravel>0){
            totals.handTravel.active++
            if(result.handTravel>=0.03&&result.brake>=0.03)totals.combinedBraking++
            if(controls.keys.handSample?.input===result)totals.handTravel.taps++
            totals.handTravel.peak=Math.max(totals.handTravel.peak,result.handTravel)
          }
          const request=result.paddle&&result.paddle!==lastDelivered?result.paddle.direction:0
          if(request){
            totals.paddles[request>0?'up':'down']++
            lastDelivered=result.paddle
          }
          if(detail){
            const snapshot={...result}
            if(!request)delete snapshot.paddle
            row.steps.push(snapshot)
          }
          controls.keys.consumeHandbrake(result,lastDelivered)
          if(axisTap)totals.axisTaps++
          else if(result.steer!==steer||result.steerNeutral!==steerNeutral)totals.turnTaps++
          if(handSwitch&&hand&&!result.hand)totals.handSwitch.taps++
          lag=Math.max(0,lag-1/120)
        }
      }
      if(drs){
        const value=drs[sample],requested=result.drs===true
        if(value===null)summary.drs.invalid++
        else if(requested){
          summary.drs.requested++
          if(value<=0.5)summary.drs.held++
        }else if(value>0.5)summary.drs.blocked++
        if(detail)row.drs={value,requested}
      }
      if(turns){
        const left=turns.turnLeft?.[sample],right=turns.turnRight?.[sample]
        const stats=summary.turnKeys
        if(left===null||right===null)stats.invalid++
        else if(left>0.5&&right>0.5)stats.simultaneous++
        else if((left>0.5||right>0.5)&&!result.steer&&!result.steerNeutral)stats.blocked++
        if(result.steer<0)stats.left++
        if(result.steer>0)stats.right++
        if(detail)row.turnKeys={left,right,actual:result.steer,neutral:!!result.steerNeutral}
      }
      for(const {field,output,angles} of channels){
        const channel=summary.channels[field],recorded=output[sample]
        const before=field==='steer'&&recorded!==null?controls.wheelTarget(pads[0].profile,car,recorded):recorded
        const expected=field==='steer'&&damping?damping.trace[sample]:before
        const actual=result[field==='hand'?'handTravel':field]
        requireData(within(actual,field==='steer'?-1:0,1),'回放产生无效驾驶量。')
        if(expected===null)channel.invalid++
        if(expected!==null&&Math.abs(expected)>1e-7&&actual===0)channel.zeroed++
        else if(Math.abs((expected??0)-actual)>1e-7)channel.mismatches++
        channel.peak=Math.max(channel.peak,Math.abs(actual))
        if(actual!==0)channel.firstNonzeroMs??=time
        if(detail)row[field]={expected,actual}
        if(detail&&field==='steer'&&damping)row.steer.unfiltered=before
        if(field==='steer'&&summary.steering){
          const {vehicleTravel}=summary.steering
          const target=expected===null?null:expected*vehicleTravel/2
          if(angles&&target!==null){
            const difference=Math.abs(angles[sample]-target)
            if(difference>1e-6){
              const mismatch=summary.steering.targetMismatch??={frames:0,maximumDegrees:0,firstMs:time}
              mismatch.frames++
              mismatch.maximumDegrees=Math.max(mismatch.maximumDegrees,difference)
            }
          }
          if(recorded!==null&&controls.steeringClipped(pads[0].profile,car,recorded))summary.steering.clippedFrames++
          if(rack&&target!==null){
            const difference=Math.abs(steering.rack[sample]-rack.trace[sample])
            if(difference>1e-6){
              const mismatch=summary.steeringResponse.mismatch??={frames:0,maximumDegrees:0,firstMs:time}
              mismatch.frames++
              mismatch.maximumDegrees=Math.max(mismatch.maximumDegrees,difference)
            }
          }
          if(detail){
            if(angles)row.steer.recordedDegrees=angles[sample]
            if(rack){row.steer.rackDegrees=rack.trace[sample];row.steer.recordedRackDegrees=steering.rack[sample]}
            row.steer.targetDegrees=target
            row.steer.appliedDegrees=actual*vehicleTravel/2
          }
        }
      }
      if(detail)summary.timeline.push(row)
    }
    return summary
  }finally{
    for(const [key,original] of originals){
      if(original)Object.defineProperty(globalThis,key,original)
      else delete globalThis[key]
    }
  }
}

let generation=0
function vibrationAdvice(vibration){
  if(!vibration)return []
  const tips=motorTimingLines(vibration.timingSummary)
  if(tips.length)tips.push('浏览器接口完成耗时可能包含振动时长，无法测量实体马达启动延迟。比较通道时请使用相同的试振时长。')
  const signals=driveSignalLines(vibration.driveSignals)
  if(signals.length)tips.push(...signals,'车况取自驾驶信号生成时，马达数值为浏览器已完成的请求。同一请求可能包含多种信号，无法据此测量实际振幅。')
  if(vibration.enabled===false)tips.push('路感振动已关闭。如需体验赛道反馈，请在手柄设置中开启。')
  else if(vibration.strength===0)tips.push('驾驶振动强度为 0%。请调高强度后再体验模拟路感。')
  else if(vibration.dualRumble===false&&vibration.triggerRumble===false&&vibration.pulse===false){
    tips.push('浏览器未报告可用的振动接口。请核对当前手柄、驱动和浏览器支持。')
  }else{
    const disabled=['steeringGain','absGain','curbGain','impactGain','tractionGain','slideGain'].map((key,index)=>vibration[key]===0?['回正','ABS','路肩','碰撞','牵引力与空转','侧滑'][index]:'').filter(Boolean)
    for(const [name,key] of Object.entries(discCueGains))if(vibration[key]===0)disabled.push(name)
    if(disabled.length)tips.push(`当前${disabled.join('、')}振动比例为 0%。如需这些提示，请单独调高对应比例。`)
  }
  const labels={'trigger-rumble':'扳机接口','dual-rumble':'握把双马达',pulse:'单马达'}
  const comparison=motorPlanComparison(vibration.lastCommand)
  if(comparison&&!vibration.lastCommand.vehicle)tips.push('最近一次驾驶振动由'+labels[vibration.lastCommand.type]+'完成。'+comparison)
  const {source,type,strongMagnitude,weakMagnitude,preview}=vibration.lastCommand??{}
  const directional=typeof source==='string'&&(/^[左右](路肩|草地|植草砖|砂石|缓冲区|轮圈冲击|轮圈受损|轮胎失压|胎面磨平)$/.test(source)||preview===true&&/^[左右](后视镜擦碰|侧碰撞)$/.test(source))
  if((type==='dual-rumble'||type==='trigger-rumble')&&directional&&within(strongMagnitude,0,1)&&within(weakMagnitude,0,1)){
    const expectStrong=(source[0]==='左')!==(vibration.lastCommand.reverseRoad===true)
    if(expectStrong?strongMagnitude<=weakMagnitude:weakMagnitude<=strongMagnitude){
      tips.push(`最近一次「${source}」试振中，握把${expectStrong?'强':'弱'}通道请求的振幅没有高于另一侧。请核对两路握把通道比例，分别试振后再比较实体手感。`)
    }
  }
  const {totalMs,routeMs,fallbackWaitMs}=vibration.lastTiming??{}
  if(vibration.lastCommand?.recovered===true&&[totalMs,routeMs,fallbackWaitMs].every(value=>Number.isSafeInteger(value)&&value>=0)&&totalMs===routeMs+fallbackWaitMs&&fallbackWaitMs>=50){
    tips.push(`最近一次振动请求在回退前等待了 ${fallbackWaitMs} 毫秒。请分别试振各个接口，检查哪一路返回较慢。浏览器接口耗时无法测量实体马达启动延迟。`)
  }
  for(const [type,name] of Object.entries(labels)){
    const counts=vibration.responses?.[type]
    if(!counts)continue
    const count=field=>Number.isSafeInteger(counts[field])&&counts[field]>0?counts[field]:0
    const failures=[]
    for(const [field,title] of [['rejected','拒绝'],['timeout','超时'],['preempted','被中断']]){
      if(count(field))failures.push(`${count(field)} 次${title}`)
    }
    if(failures.length){
      const action=type==='trigger-rumble'?'请分别检查左右扳机的单侧试振。':'请保持游戏在前台，再试振并检查连接。'
      tips.push(`${name}在本次连接中记录了 ${failures.join('、')}。${action}`)
    }
    const recovered=count('recovered')
    if(recovered&&recovered<=count('complete'))tips.push(`${name}有 ${recovered} 次成功接替其他接口。这只表示驱动已响应，实际振感需要在手柄上确认。`)
  }
  return tips
}
function calibrationAdvice({times,channels,pads},interrupted){
  const tips=[]
  const samples=times.map(time=>time+2001)
  const excluded=new Set()
  for(const pad of pads){
    if(!pad.clockIssue)continue
    const reason=pad.clockIssue==='nonmonotonic'?'出现倒退':'更新时已超过两秒'
    const analog=channels.some(channel=>channel.profile===pad.profile)
    const message=analog?'已跳过该设备的静置死区建议。请重新操作后静置两秒，再导出报告。':'请重新操作按键，再导出报告。'
    tips.push(`${pad.index?'分体踏板':'主手柄'}时间戳${reason}。${message}`)
    excluded.add(pad.profile)
  }
  if(interrupted)return tips
  for(const {field,raw,profile,output} of channels){
    if(excluded.has(profile))continue
    const reading=windowStats(raw,samples,2001)
    if(raw.some((value,index)=>value!==null&&Math.abs(calibratedInput(profile,field,value)-output[index])>1e-7))continue
    if(field==='steer'){
      const overtravel=steeringOvertravel(reading,profile)
      if(overtravel)tips.push(overtravel)
      const noise=steeringNoise(reading,profile)
      if(noise&&noise.peak>profile.dead)tips.push(`若方向盘或摇杆已回正，最大偏移占单侧行程 ${(noise.peak*100).toFixed(1)}%。请先复测中点，再考虑将中心死区调至 ${Math.round(noise.dead*100)}%。`)
    }else{
      const assessment=pedalNoiseAssessment(reading,profile,field)
      if(assessment?.overtravel||assessment?.dead&&reading.spread<0.025)tips.push(assessment.advice)
    }
  }
  return tips
}
function playerAdvice(summary,decoded,vibration){
  const {pads,turnKeys}=decoded
  const names={steer:'转向',throttle:'油门',brake:'刹车',hand:'手刹'}
  const tips=[]
  if(summary.steeringReturn)tips.push(describeSteeringReturn(summary.steeringReturn)+'结果也包含人工对齐误差。')
  if(summary.pedalReturn)tips.push('主设备'+describePedalReturn(summary.pedalReturn)+'结果也包含人工对齐误差。')
  if(summary.pedalHandoff)tips.push(describePedalHandoff(summary.pedalHandoff))
  if(summary.dampingReference)tips.push(describeDampingReference(summary.dampingReference))
  if(summary.steeringDamping){
    tips.push(describeDamping(summary.steeringDamping))
    const mismatch=summary.steeringDamping.mismatch
    if(mismatch)tips.push(`有 ${mismatch.frames} 帧抑抖后的转向指令与记录不同，请核对报告中的抑抖比例和手柄校准。`)
  }
  for(const {field,paired,status} of decoded.absent){
    if(field==='steer'&&turnKeys&&status==='unassigned')continue
    const source=paired?'分体踏板':'主手柄'
    const reason=status==='unassigned'?'未分配，请在手柄设置中选择输入。':'通道缺失，请核对当前设备的按键和轴编号。'
    tips.push(`${source}的${names[field]}${reason}`)
  }
  const signalWarnings=new Set()
  for(const pad of turnKeys?[...pads,turnKeys.buttons]:pads){
    for(const [original,source] of pad.sources){
      if(!source.pressed)continue
      for(const [field,code] of Object.entries(pad.profile)){
        if(code!=='b'+source.index)continue
        const profile={...pad.profile,[field]:original}
        const mismatch=source.raw.findIndex((raw,index)=>releaseSignalWarning(profile,field,raw,source.pressed[index]))
        if(mismatch<0)continue
        const warning=releaseSignalWarning(profile,field,source.raw[mismatch],true)
        signalWarnings.add((pad.index?'分体':'')+warning)
      }
    }
  }
  tips.push(...signalWarnings)
  const {duplicates,longGaps,maximumMs,interruptions}=summary.timing
  tips.push(...calibrationAdvice(decoded,duplicates||longGaps))
  if(summary.steps?.turnTaps)tips.push(`按 120 Hz 重放时，有 ${summary.steps.turnTaps} 次转向短按在松开后补入一次更新。可用 --steps --detail 对照按键与每步转向。`)
  if(summary.steps?.axisTaps)tips.push(`按 120 Hz 重放时，转向轴有 ${summary.steps.axisTaps} 次短暂偏转在回正后补入一次更新。可用 --steps --detail 对照轴读数与每步转向。`)
  for(const field of ['throttle','brake']){
    const taps=summary.steps?.pedalTaps?.[field]
    if(taps)tips.push(`按 120 Hz 重放时，${names[field]}有 ${taps} 次短踩在松开后补入一次更新。`)
  }
  if(duplicates)tips.push(`有 ${duplicates} 帧与上一帧的采样时间相同，回放会保留读数，这些帧不会增加转向回正的稳定时间。`)
  if(longGaps)tips.push(`采样窗口内有 ${longGaps} 次间隔超过 250 毫秒，最长 ${Number(maximumMs.toFixed(2))} 毫秒。等待转向回正时，稳定时间会重新计算。`)
  else if(interruptions)tips.push(`本轮诊断曾有 ${interruptions} 次采样中断。当前曲线只包含中断后的窗口，无法据此判断手柄是否掉线。`)
  if(summary.pedalsDisconnected)tips.push('分体踏板已断开，未重放主手柄上的油门和刹车。请重新配对后再采样。')
  if(decoded.paddleIssue)tips.push(decoded.paddleIssue)
  else if(decoded.paddles?.shiftUp&&decoded.paddles.shiftDown){
    const profile=pads[0].profile
    const simultaneous=summary.timeline.filter(({paddles})=>calibratedInput(profile,'shiftUp',paddles.up)>0.5&&calibratedInput(profile,'shiftDown',paddles.down)>0.5).length
    if(simultaneous)tips.push(`升挡和降挡拨片有 ${simultaneous} 帧同时超过 50%。同时按下会取消换挡请求，请松开两侧再换挡。`)
  }
  if(summary.paddles?.invalid)tips.push(`拨片有 ${summary.paddles.invalid} 帧缺少有效读数。恢复信号后请先松开，再按下。`)
  if(summary.handSwitch?.invalid)tips.push(`开关手刹有 ${summary.handSwitch.invalid} 帧缺少有效读数。恢复信号后请先松开，再拉起。`)
  if(summary.steps?.handSwitch?.taps)tips.push(`按 120 Hz 重放时，有 ${summary.steps.handSwitch.taps} 次手刹短按在松开后补入一次更新。`)
  if(summary.steps?.handTravel?.taps)tips.push(`按 120 Hz 重放时，模拟手刹有 ${summary.steps.handTravel.taps} 次短拉在松开后补入一次更新。可用 --steps --detail 对照每步的 handTravel 行程。`)
  if(summary.combinedBraking?.simultaneous||summary.steps?.combinedBraking){
    const {split,simultaneous}=summary.combinedBraking??{split:summary.splitPedals,simultaneous:0}
    const steps=summary.steps?`按 120 Hz 重放时两路同时达到阈值的有 ${summary.steps.combinedBraking} 步。`:''
    tips.push(`${split?'分体':''}脚刹与模拟手刹的校准行程同时达到 3% 的采样有 ${simultaneous} 帧。${steps}若未主动同时制动，请检查松开位置和轴映射。`)
  }
  if(summary.steps?.paddles){
    const missed=summary.paddles.up+summary.paddles.down-summary.steps.paddles.up-summary.steps.paddles.down
    if(missed>0)tips.push(`有 ${missed} 次换挡请求在送达前取消、过期或超出采样窗口。请用 --steps --detail 对照拨片记录。`)
  }
  if(summary.drs?.invalid)tips.push(`DRS 有 ${summary.drs.invalid} 帧缺少有效读数。请检查按键或轴信号。`)
  if(summary.drs?.blocked)tips.push(`DRS 有 ${summary.drs.blocked} 帧超过按下阈值但没有发出请求。连接或信号恢复后请先松开至 10% 以下，再按到 50% 以上。`)
  if(summary.drs?.held)tips.push(`DRS 有 ${summary.drs.held} 帧已降至 50% 或以下但仍维持请求。降至 40% 或以下后才解除。`)
  if(summary.turnKeys?.invalid)tips.push(`转向按键有 ${summary.turnKeys.invalid} 帧缺少有效读数。请检查连接和按键编号。`)
  if(summary.turnKeys?.blocked){
    const {turnLeft,turnRight}=turnKeys.turns
    const release=turnLeft&&turnRight?'同时松开左右转向按键':turnLeft?'松开左转按键':'松开右转按键'
    tips.push(`有 ${summary.turnKeys.blocked} 帧单侧转向按键按下但转向归零。连接或信号恢复后，请先${release}。`)
  }
  if(summary.turnKeys?.simultaneous)tips.push(`左右转向按键有 ${summary.turnKeys.simultaneous} 帧同时超过 50%。若只按了一侧，请核对按键映射并检查串扰。`)
  if(summary.turnKeys){
    const retained=summary.timeline.filter(row=>{
      const {left,right,neutral}=row.turnKeys
      return neutral&&(left<=0.5||right<=0.5)
    }).length
    if(retained)tips.push(`有 ${retained} 帧按键读数已经回落，游戏仍按双键回正处理。转向按键超过 50% 激活，降至 40% 或以下才松开。请核对松开时的读数。`)
  }
  if(summary.drivingSteer?.overridden)tips.push(`有 ${summary.drivingSteer.overridden} 帧转向按键改变了转向轴的非零输出。按键优先，左右同时按下时回正，全部松开后再使用转向轴。`)
  if(summary.steering?.targetMismatch){
    const {frames,maximumDegrees}=summary.steering.targetMismatch
    const display=maximumDegrees<0.01?'不足 0.01':Number(maximumDegrees.toFixed(2))
    tips.push(`报告中有 ${frames} 帧座舱目标角度与当前算法重算结果不符，最大偏差 ${display}°。请核对方向盘总行程、车型行程和游戏版本。`)
  }
  if(summary.steeringResponse?.mismatch){
    const {frames,maximumDegrees}=summary.steeringResponse.mismatch
    tips.push(`模拟转角有 ${frames} 帧与当前模型不同，最大偏差 ${maximumDegrees.toFixed(3)}°。请核对车型、中间点校准、方向盘行程和快速跟随设置。`)
  }
  const points=summary.steeringCalibration?.points
  if(points?.length){
    const largest=points.reduce((a,b)=>Math.abs(a.changePercent)>=Math.abs(b.changePercent)?a:b)
    const mark=(largest.side==='left'?'向左':'向右')+largest.percent+'%'
    const correction=largest.changeDegrees===null?Math.abs(largest.changePercent).toFixed(2)+'% 单侧行程':Math.abs(largest.changeDegrees).toFixed(2)+'°'
    tips.push(`已设 ${points.length} 个转向中间点。相对只用中点和端点的线性映射，修正量最大的位置是${mark}，修正了 ${correction}。这是已应用的校准量，实际偏差请从左右两个方向回到同一实体刻度复测。`)
  }
  if(summary.stickReference){
    const mode=summary.stickReference.mode==='fast'?'快速':'平滑'
    tips.push(`摇杆当前使用${mode}响应。`+describeStickReference(summary.stickReference))
  }
  const comparison=summary.steeringComparison,response=summary.steeringResponse
  if(comparison&&response.steps>=3&&response.peakDegrees>0.05&&!summary.steering.targetMismatch&&!response.mismatch){
    const {smoothRmsDegrees:smooth,fastRmsDegrees:fast,fastLimited:limited}=comparison
    const active=response.mode==='fast'?'快速':'平滑'
    const cap=limited?`快速模式有 ${limited} 个采样间隔达到转速限制，未能跟上目标。`:''
    const hint=response.mode==='smooth'&&fast+0.25<smooth?'若实体盘静置稳定，可试用「方向盘快速跟随」。':''
    tips.push(`当前使用${active}跟随。同一段输入的模拟转角均方根误差为平滑 ${smooth.toFixed(2)}°、快速 ${fast.toFixed(2)}°。${cap}${hint}这里比较游戏内跟随效果，无法测量硬件或显示延迟。`)
  }
  if(summary.steering?.clippedFrames){
    const {clippedFrames,wheelTravel,vehicleTravel}=summary.steering
    tips.push(`实体方向盘设置为 ${wheelTravel}°，车型总行程为 ${vehicleTravel}°。${clippedFrames} 帧转向目标超出车型行程，已限制在左右各 ${vehicleTravel/2}°。如需用完整转向轴，可在手柄设置中更改实体方向盘总行程。`)
  }else if(summary.steering?.wheelTravel&&summary.steering.wheelTravel<summary.steering.vehicleTravel){
    const {wheelTravel,vehicleTravel}=summary.steering
    tips.push(`实体方向盘设置为 ${wheelTravel}°，车型总行程为 ${vehicleTravel}°。实体盘单侧 ${wheelTravel/2}° 的行程对应游戏中的 ${vehicleTravel/2}°。请核对驱动中的方向盘总行程。`)
  }
  const incompatible=new Set()
  for(const {profile} of pads){
    const inputs=new Map()
    for(const field of ['throttle','brake','hand']){
      const code=profile[field]
      if(code==='-')continue
      const key=sourceKey(code),group=inputs.get(key)??[]
      group.push(field)
      inputs.set(key,group)
      const expo=profile[field+'Expo']
      if(!(expo>1)||!summary.channels[field].zeroed)continue
      const channel=decoded.channels.find(entry=>entry.profile===profile&&entry.field===field)
      if(!channel)continue
      const residual=channel.raw.find((raw,index)=>{
        const {expected,actual}=summary.timeline[index][field]
        return actual===0&&expected>1e-7&&expected<0.03&&calibratedInput(profile,field,raw,true)>=0.03&&
          Math.abs(calibratedInput(profile,field,raw)-expected)<=1e-7
      })
      if(residual===undefined)continue
      const linear=Number((100*calibratedInput(profile,field,residual,true)).toFixed(2))
      tips.push(`${names[field]}曲线输出低于 3% 时，按原始读数和校准范围计算的曲线前行程仍有 ${linear}%。请校准松开位置，确认曲线前后的行程均低于 3%。`)
    }
    for(const [key,group] of inputs){
      if(group.length<2||!group.some(field=>summary.channels[field]?.zeroed))continue
      const button=key[0]==='b'
      const shared=`${group.map(field=>names[field]).join('、')}共用${button?'同一个按键':'同一根轴'}。`
      if(!canReleaseTogether(profile,group)){
        for(const field of group)incompatible.add(field)
        tips.push(shared+'当前校准下没有能让这些输入同时松开的读数。请核对方向并重新校准松开位置，或分配到独立输入。')
      }
      else tips.push(shared+'连接或信号中断后，需同时松开这些输入。请在校准的松开位置停留，让游戏采到全部松开的读数。')
    }
  }
  for(const [field,counts] of Object.entries(summary.channels)){
    const name=names[field]
    const marks=pedalPointList(decoded.channels.find(item=>item.field===field)?.profile[field+'Range'])
    if(marks.length)tips.push(name+'使用 '+marks.length+' 个实体中间点，最大修正 '+(100*Math.max(...marks.map(p=>Math.abs(p.change)))).toFixed(1)+' 个百分点。')
    if(counts.invalid)tips.push(`${name}有 ${counts.invalid} 帧缺少有效读数。请查看硬件诊断中的原始曲线，确认连接稳定后再试。`)
    if(counts.zeroed){
      const row=summary.timeline.find(frame=>Math.abs(frame[field].expected)>1e-7&&frame[field].actual===0)
      const when=row.offsetMs===0?'最后一帧':`报告时刻前 ${Number((-row.offsetMs).toFixed(2))} 毫秒`
      const action=field==='steer'?'将方向盘或摇杆回正并保持至少 35 毫秒，再转向':`完全松开${name}，确认读数归零后再操作`
      const advice=incompatible.has(field)?'':`回放从新连接开始，请${action}，在两秒内导出新报告。`
      tips.push(`${name}在${when}首次出现校准值非零、回放输出为零。${advice}`)
    }
    if(counts.mismatches)tips.push(`${name}另有 ${counts.mismatches} 帧与目标值不符。请用 --detail 对照逐帧结果，并核对游戏版本和标定设置。`)
  }
  tips.push(...vibrationAdvice(vibration))
  if(!tips.length)tips.push('本次回放未检测到输入异常。如仍有异常，请在出现问题后两秒内导出新报告。')
  return tips
}

function curvePreview({channels,car}){
  const curves={}
  for(const {field,profile} of channels){
    if(field==='hand'&&!profile.handRange?.points&&!profile.pressureHand)continue
    const marks=field==='steer'?[-1,-0.75,-0.5,-0.25,0,0.25,0.5,0.75,1]:[0,0.25,0.5,0.75,1]
    curves[field]=marks.map(travel=>({travel,...previewCurve(profile,field,travel,car)}))
  }
  return curves
}

// Driving traces may come from paired pedals, while the optional stationary
// measurement is always taken on the primary device in its calibration panel.
function primaryPedalReturn(report){
  const record=report.pedalReturn,field=record?.field
  if(!['brake','throttle','hand'].includes(field)||record.source!=='primary')return null
  const input=report.inputs?.[field],binding=report.bindings?.[field]
  if(!input||typeof binding!=='string'||!(/^[bpnfr][0-9]{1,16}$/).test(binding)||
     !Number.isSafeInteger(Number(binding.slice(1)))||['unassigned','unavailable'].includes(input.status))return null
  if(field==='hand'&&binding[0]==='b'&&input.pressureHand!==true)return null
  const pair=pedalReturnSummary({[field+'Range']:input},record)
  return pair?{...pair,source:'primary'}:null
}

async function replay(report,{detail=false,advice=false,steps=false,curves=false}={}){
  const decoded=decode(report)
  const {turnKeys,times,channels,pedalsDisconnected}=decoded
  const mixed=!!turnKeys&&channels.some(({field})=>field==='steer')
  const digital=turnKeys&&await run({times,channels:[],pads:[turnKeys.buttons],turns:turnKeys.turns,pedalsDisconnected},detail||advice||mixed)
  const summary=channels.length||decoded.drs||decoded.paddles||decoded.handSwitch?await run(decoded,detail||advice||mixed):digital
  const pair=steeringReturnSummary(decoded.pads[0].profile,report.steeringReturn)
  if(pair)summary.steeringReturn=pair
  const pedalPair=primaryPedalReturn(report)
  if(pedalPair)summary.pedalReturn=pedalPair
  summary.splitPedals=!pedalsDisconnected&&(decoded.pads.length===2||decoded.absent.some(input=>input.paired))
  const brake=channels.find(channel=>channel.field==='brake')?.output
  const throttle=channels.find(channel=>channel.field==='throttle')?.output
  const transfer=pedalHandoff(times,throttle,brake,summary.splitPedals)
  if(transfer)summary.pedalHandoff=transfer
  const hand=channels.find(channel=>channel.field==='hand')?.output
  if(brake&&hand){
    const combined={samples:0,simultaneous:0,latest:null,split:summary.splitPedals}
    for(const [index,offsetMs] of times.entries()){
      if(brake[index]===null||hand[index]===null)continue
      combined.samples++
      if(brake[index]<0.03||hand[index]<0.03)continue
      combined.simultaneous++
      combined.latest={offsetMs,brake:brake[index],handTravel:hand[index]}
    }
    if(combined.samples)summary.combinedBraking=combined
  }
  const intervals=times.slice(1).map((time,index)=>time-times[index])
  const interruptions=report.timing?.interruptions
  summary.timing={duplicates:intervals.filter(interval=>interval===0).length,longGaps:intervals.filter(interval=>interval>250).length,
    maximumMs:intervals.length?Math.max(...intervals):null,interruptions:Number.isSafeInteger(interruptions)&&interruptions>=0?interruptions:null}
  if(digital&&summary!==digital){
    summary.turnKeys=digital.turnKeys
    if(mixed)summary.drivingSteer={buttons:0,neutral:0,axis:0,overridden:0}
    if(detail||advice||mixed)for(const [index,row] of summary.timeline.entries()){
      const keys=row.turnKeys=digital.timeline[index].turnKeys
      if(!mixed)continue
      const source=keys.neutral?'neutral':keys.actual?'buttons':'axis'
      const actual=source==='axis'?row.steer.actual:keys.actual
      summary.drivingSteer[source]++
      if(row.steer.actual&&row.steer.actual!==actual)summary.drivingSteer.overridden++
      if(detail)row.drivingSteer={source,actual}
    }
  }
  if(steps){
    const primary=decoded.pads[0]
    for(const [field,raw] of Object.entries(turnKeys?.turns??{})){
      primary.profile[field]=bind(primary,field,report.bindings[field],raw)
    }
    const driving=await run({...decoded,channels:[],steps:true},detail)
    summary.steps=driving.steps
    if(detail)for(const [index,row] of summary.timeline.entries())row.steps=driving.timeline[index].steps
  }
  if(advice)summary.advice=playerAdvice(summary,decoded,report.vibration)
  if(curves)summary.curvePreview=curvePreview(decoded)
  if(!detail)delete summary.timeline
  return summary
}

function replayWorker(report,detail,advice,steps,curves){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{
      workerData:{entry:import.meta.url,report,detail,advice,steps,curves},execArgv:[]
    })
    let summary,failure
    worker.once('message',result=>{summary=result})
    worker.once('error',error=>{failure=error})
    worker.once('exit',code=>{
      if(failure)reject(failure)
      else if(code===0&&summary)resolve(summary)
      else reject(new Error('回放线程未能完成采样，请检查报告格式。'))
    })
  })
}

const pendingReplays=[]
let activeReplays=0
export async function replayReport(report,{detail=false,advice=false,steps=false,curves=false}={}){
  if(activeReplays>=2){
    report=structuredClone(report)
    await new Promise(resolve=>pendingReplays.push(resolve))
  }else activeReplays++
  try{return await replayWorker(report,detail,advice,steps,curves)}
  finally{
    const next=pendingReplays.shift()
    if(next)next()
    else activeReplays--
  }
}

function example(){
  const throttle=[0.9,0,0.6,null,0.8,0,1]
  return {format:'apex6-pad-diagnostics',version:1,bindings:{throttle:'b7'},inputs:{throttle:{rest:0,full:1,dead:0,expo:1,status:'recovering'}},trace:{offsetMs:[-120,-100,-80,-60,-40,-20,0],raw:{throttle},output:{throttle}}}
}

async function main(){
  const args=process.argv.slice(2),files=args.filter(arg=>!['--detail','--advice','--steps','--curves'].includes(arg))
  if(args.includes('--help'))return console.log(usage)
  requireData(files.length===1,usage)
  let report
  if(files[0]==='--demo')report=example()
  else{
    const info=await stat(files[0])
    requireData(info.isFile()&&info.size<=8*1024*1024,'请选择不超过 8 MiB 的普通 JSON 文件。')
    try{report=JSON.parse((await readFile(files[0],'utf8')).replace(/^\uFEFF/,''))}
    catch{throw new Error('无法解析诊断 JSON 文件。')}
  }
  console.log(JSON.stringify(await replay(report,{detail:args.includes('--detail'),advice:args.includes('--advice'),steps:args.includes('--steps'),curves:args.includes('--curves')}),null,2))
}

if(parentPort&&workerData?.entry===import.meta.url){
  parentPort.postMessage(await replay(workerData.report,workerData))
}else if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main().catch(error=>{console.error(error.code?'无法读取文件或载入游戏模块。':error.message);process.exitCode=1})
}
