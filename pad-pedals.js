// These are browser observations of calibrated pedals. An edge falls
// somewhere between samples. Keep the uncertainty around both edges and
// never infer which pedal moved first across a single sampling interval.
const threshold=0.03
const gapLimitMs=150
const level=value=>Number.isFinite(value)&&value>=0&&value<=1

export function pedalHandoff(times,throttle,brake,split=false){
  if(!times?.length||times.length!==throttle?.length||times.length!==brake?.length)return null
  let prior,origin,phase,entry,first,last
  let simultaneous=0,peak=0,transitions=0,latest=null
  for(let i=0;i<times.length;i++){
    const time=times[i],gas=throttle[i],pressure=brake[i]
    const valid=Number.isFinite(time)&&level(gas)&&level(pressure)
    const repeated=time<=prior
    if(!valid||repeated||time-prior>gapLimitMs){
      prior=origin=phase=undefined
      if(!valid||repeated)continue
    }
    const a=gas>=threshold,b=pressure>=threshold
    if(a&&b){simultaneous++;peak=Math.max(peak,Math.min(gas,pressure))}
    if(a!==b){
      const destination=a?'throttle':'brake'
      if(origin&&origin!==destination){
        transitions++
        latest=phase?
          {from:origin,to:destination,phase,observedMs:time-first,minimumMs:last-first,maximumMs:time-entry}:
          {from:origin,to:destination,phase:'unresolved',intervalMs:time-prior}
      }
      origin=destination;phase=undefined
    }else if(origin){
      const state=a?'overlap':'neutral'
      if(!phase){phase=state;entry=prior;first=time}
      // Both -> neither (or the reverse) is ambiguous. Wait for another
      // exclusive press before measuring a new transfer.
      if(phase!==state)origin=phase=undefined
      last=time
    }
    prior=time
  }
  if(!transitions&&!simultaneous)return null
  return {split:!!split,threshold,gapLimitMs,simultaneous,peak,transitions,latest}
}

export function describePedalHandoff({split,simultaneous,peak,latest}){
  const format=value=>Number(value.toFixed(1))
  const source=split?'分体踏板':'主设备油刹'
  const text=[`近 2 秒${source}（校准输出达到 3% 计入）。`]
  if(simultaneous)text.push(`两侧同时有输入 ${simultaneous} 帧，较小一路最高达到 ${format(100*peak)}%。`)
  if(latest){
    const from=latest.from==='throttle'?'油门转刹车':'刹车转油门'
    if(latest.phase==='unresolved')text.push(`最近${from}发生在相邻两帧之间，间隔 ${format(latest.intervalMs)} 毫秒，无法判断先后。`)
    else{
      const state=latest.phase==='overlap'?'两侧重叠':'两侧都松开'
      text.push(`最近${from}，${state}约 ${format(latest.observedMs)} 毫秒。按相邻采样估计为 ${format(latest.minimumMs)} 至 ${format(latest.maximumMs)} 毫秒。`)
    }
  }
  return text.join('')
}
