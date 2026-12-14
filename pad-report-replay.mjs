import {readFile,stat} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {steeringTravel} from './steering.js'

const usage=`node pad-report-replay.mjs <诊断报告.json | --demo> [--detail] [--advice]
按原采样间隔在内存中重放转向轴、油刹和模拟手刹，使用当前 controls.js。
zeroed 统计校准值非零但回放输出为零的帧，mismatches 统计其余差异。
--detail 包含每帧相对报告时刻的毫秒数、校准目标和回放结果。
--advice 给出各通道第一次归零的时间和重新采样建议。先回正方向并完全松开踏板，再操作目标输入并立即导出报告。
每次从新连接开始，首段可能需要回中或松开。缺少录制窗口前的状态，无法还原原比赛。
不包含键盘、转向按键、振动或比赛物理。输出省略设备标识与文件路径。`

const fields=['steer','throttle','brake','hand']
const within=(value,low,high)=>Number.isFinite(value)&&value>=low&&value<=high
const blank=()=>({steer:'-',throttle:'-',brake:'-',hand:'-',pause:'-',reset:'-',cam:'-',rumble:false})

function requireData(condition,message){
  if(!condition)throw new Error(message)
}

function device(index){
  return {index,id:`Replay ${index}`,connected:true,mapping:'',axes:[],buttons:[],profile:blank(),sources:new Map()}
}

function bind(pad,field,code,raw){
  const button=code[0]==='b'
  const key=(button?'b':'a')+Number(code.slice(1))
  const existing=pad.sources.get(key)
  if(existing){
    requireData(raw.every((value,index)=>value===existing.raw[index]),'共用输入的原始曲线不一致。')
    return code[0]+existing.index
  }
  const index=button?pad.buttons.push({value:0,pressed:false})-1:pad.axes.push(0)-1
  pad.sources.set(key,{button,index,raw})
  return code[0]+index
}

function decode(report){
  requireData(report?.format==='apex6-pad-diagnostics'&&report.version===1,'请提供 APEX v1 硬件诊断报告。')
  const times=report.trace?.offsetMs
  requireData(Array.isArray(times)&&times.length>0&&times.length<=2048,'无有效采样时间。')
  for(const [sample,time] of times.entries())requireData(within(time,-2000,0)&&(!sample||time>=times[sample-1]),'采样时间超出两秒窗口或顺序颠倒。')
  const primary=device(0),pedals=report.pedals==null?null:device(1),channels=[]
  const pedalsDisconnected=report.pedalsDisconnected===true
  let car
  for(const field of fields){
    const pedal=field==='throttle'||field==='brake'
    if(pedal&&pedalsDisconnected)continue
    const paired=!!pedals&&pedal
    const source=paired?report.pedals:report,trace=paired?source:source.trace
    const input=source.inputs?.[field],code=source.bindings?.[field]
    if(!input||['unassigned','unavailable'].includes(input.status))continue
    const steer=field==='steer',hand=field==='hand'
    const pattern=steer?/^[ai]\d{1,16}$/:hand?/^[pnfr]\d{1,16}$/:/^[bpnfr]\d{1,16}$/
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
      if(profile.wheelSteer&&profile.wheelTravel){
        car=['F','P','G','R','C','H','S','D','E','U','B','X'].map(type=>({type})).find(candidate=>steeringTravel(candidate)===input.vehicleTravel)
        requireData(car,'无法确定报告中的车型总转角。')
      }
    }else{
      profile[field+'Range']={rest:input.rest,full:input.full}
      profile[field+'Dead']=input.dead
      if(hand)profile.analogHand=true
      else profile[field+'Expo']=input.expo??1
    }
    channels.push({field,output})
  }
  requireData(channels.length,pedalsDisconnected?'分体踏板已断开，没有其他可重放曲线。请重新配对后导出报告。':'报告没有可重放的模拟驾驶曲线。')
  if(!primary.sources.size)primary.axes.push(0)
  const pads=pedals?.sources.size?[primary,pedals]:[primary]
  return {times,channels,car,pads,pedalsDisconnected}
}

function setSample(pads,sample){
  for(const pad of pads)for(const {raw,button,index} of pad.sources.values()){
    const value=raw[sample]??NaN
    if(button)Object.assign(pad.buttons[index],{value,pressed:value>=0.5})
    else pad.axes[index]=value
  }
}

async function run({times,channels,car,pads,pedalsDisconnected},detail){
  const controls=await import(`./controls.js?replay=${++generation}`)
  const storage=new Map()
  for(const pad of pads){
    const {profile}=controls.parsePadBackup(pad.profile)
    storage.set('apex5.pad.'+pad.id,JSON.stringify(profile))
  }
  let now=0
  const nodes={device:{},dialog:{open:false}}
  const environment={document:{hidden:false,getElementById:id=>nodes[id]??null},performance:{now:()=>now},navigator:{getGamepads:()=>pads},localStorage:{getItem:key=>storage.get(key)??null}}
  const originals=new Map()
  const summary={start:'fresh-connection',frames:times.length,spanMs:times.at(-1)-times[0],splitPedals:pads.length===2,channels:{}}
  if(pedalsDisconnected)summary.pedalsDisconnected=true
  if(detail)summary.timeline=[]
  for(const {field} of channels)summary.channels[field]={invalid:0,zeroed:0,mismatches:0,peak:0,firstNonzeroMs:null}
  try{
    for(const [key,value] of Object.entries(environment)){
      originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key))
      Object.defineProperty(globalThis,key,{configurable:true,value})
    }
    const poll=()=>controls.poll(()=>{},car)
    for(const [sample,time] of times.entries()){
      now=time-times[0]
      setSample(pads,sample)
      if(!sample&&pads.length===2){
        poll()
        requireData(controls.pairPedals(1),'无法配对合成踏板。')
      }
      const result=poll(),row={offsetMs:time}
      for(const {field,output} of channels){
        const channel=summary.channels[field],recorded=output[sample]
        const expected=field==='steer'&&recorded!==null?controls.wheelTarget(pads[0].profile,car,recorded):recorded
        const actual=result[field==='hand'?'handTravel':field]
        requireData(within(actual,field==='steer'?-1:0,1),'回放产生无效驾驶量。')
        if(expected===null)channel.invalid++
        if(expected!==null&&Math.abs(expected)>1e-7&&actual===0)channel.zeroed++
        else if(Math.abs((expected??0)-actual)>1e-7)channel.mismatches++
        channel.peak=Math.max(channel.peak,Math.abs(actual))
        if(actual!==0)channel.firstNonzeroMs??=time
        if(detail)row[field]={expected,actual}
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
function playerAdvice(summary){
  const names={steer:'转向',throttle:'油门',brake:'刹车',hand:'手刹'}
  const tips=[]
  if(summary.pedalsDisconnected)tips.push('分体踏板已断开，未重放主手柄上的油门和刹车。请重新配对后再采样。')
  for(const [field,counts] of Object.entries(summary.channels)){
    const name=names[field]
    if(counts.invalid)tips.push(`${name}有 ${counts.invalid} 帧缺少有效读数。请查看硬件诊断中的原始曲线，确认连接稳定后再试。`)
    if(counts.zeroed){
      const row=summary.timeline.find(frame=>Math.abs(frame[field].expected)>1e-7&&frame[field].actual===0)
      const when=row.offsetMs===0?'最后一帧':`报告时刻前 ${Number((-row.offsetMs).toFixed(2))} 毫秒`
      const action=field==='steer'?'将方向盘或摇杆回正并保持至少 35 毫秒，再转向':`完全松开${name}，确认读数归零后再操作`
      tips.push(`${name}在${when}首次出现校准值非零、回放输出为零。回放从新连接开始，请${action}，在两秒内导出新报告。`)
    }
    if(counts.mismatches)tips.push(`${name}另有 ${counts.mismatches} 帧与目标值不符。请用 --detail 对照逐帧结果，并核对游戏版本和标定设置。`)
  }
  if(!tips.length)tips.push('本次回放与报告中的目标值一致。如仍有异常，请在出现问题后两秒内导出新报告。')
  return tips
}

export async function replayReport(report,{detail=false,advice=false}={}){
  const summary=await run(decode(report),detail||advice)
  if(advice)summary.advice=playerAdvice(summary)
  if(!detail)delete summary.timeline
  return summary
}

function example(){
  const throttle=[0.9,0,0.6,null,0.8,0,1]
  return {format:'apex6-pad-diagnostics',version:1,bindings:{throttle:'b7'},inputs:{throttle:{rest:0,full:1,dead:0,expo:1,status:'recovering'}},trace:{offsetMs:[-120,-100,-80,-60,-40,-20,0],raw:{throttle},output:{throttle}}}
}

async function main(){
  const args=process.argv.slice(2),files=args.filter(arg=>arg!=='--detail'&&arg!=='--advice')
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
  console.log(JSON.stringify(await replayReport(report,{detail:args.includes('--detail'),advice:args.includes('--advice')}),null,2))
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main().catch(error=>{console.error(error.code?'无法读取文件或载入游戏模块。':error.message);process.exitCode=1})
}
