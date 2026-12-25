import {beginPedals,samplePedals,pedalSummary,describePedals} from './corner-pedals.js'

import {startGateLap,interruptGates,recordGate,measureGates,describeGateTime} from './corner-gate-timing.js'

import {copyTimeTrace,renderTimeTrace} from './corner-time-trace.js'

import {cornerReviewCsv} from './corner-review-csv.js'

// Axle use is relative to lateral capacity left after drive and brake demand.
// Report simultaneous measurements. A peak alone cannot diagnose understeer.
const runs=new WeakMap()
const limit=6
const threshold=.75
const minimumDuration=.15
// Sample speed only at fixed two-metre gates, never inside a missing span.
// This keeps the comparison bounded and independent of frame cadence.
const gateSpacing=2
const pedalValid=value=>Number.isFinite(value)&&value>=0&&value<=1
function writeGate(run,index,speed,brake,throttle){
  run.gates[index]=speed
  // Store integer percentages in a separate pair of byte arrays. Reserve zero
  // for an unknown pedal, including a gap in either interpolation endpoint.
  if(pedalValid(brake))run.brakes[index]=Math.round(brake*100)+1
  if(pedalValid(throttle))run.throttles[index]=Math.round(throttle*100)+1
}
function interpolatePedal(from,to,t){
  return pedalValid(from)&&pedalValid(to)?from+(to-from)*t:undefined
}
function observeSpeed(run,lap,station,speed,length,clock,dt,brake,throttle){
  const count=Math.ceil(length/gateSpacing)
  if(count>50000)return
  if(lap!==run.lap){
    run.previous=run.lap===lap-1?run.gates:null
    run.previousBrakes=run.previous?run.brakes:null
    run.previousThrottles=run.previous?run.throttles:null
    run.brakes=new Uint8Array(count);run.throttles=new Uint8Array(count)
    startGateLap(run,count,!!run.previous)
    run.gates=new Float32Array(count)
    run.lap=lap;run.station=undefined;run.furthest=-Infinity
  }
  // A return towards the start line can wrap station while the race lap
  // remains unchanged. Gate eligibility follows unwrapped forward travel.
  if(run.station!==undefined&&(station<=run.station||station-run.station>Math.max(2,4*dt*speed)||clock-run.sampleClock>dt+1e-6))interruptGates(run)
  const start=run.station
  const beyond=run.progress>run.furthest
  if(beyond&&start!==undefined&&station>start){
    for(let i=Math.floor(start/gateSpacing)+1;i*gateSpacing<=station&&i<count;i++){
      const fraction=(i*gateSpacing-start)/(station-start)
      if(run.progress-(station-i*gateSpacing)>run.furthest&&!run.gates[i]){
        recordGate(run,i,run.sampleClock+fraction*(clock-run.sampleClock))
        writeGate(run,i,run.speed+fraction*(speed-run.speed),interpolatePedal(run.brake,brake,fraction),interpolatePedal(run.throttle,throttle,fraction))
      }
    }
  }else if(beyond&&station%gateSpacing===0&&!run.gates[station/gateSpacing]){
    recordGate(run,station/gateSpacing,clock)
    writeGate(run,station/gateSpacing,speed,brake,throttle)
  }
  run.brake=brake;run.throttle=throttle
  run.furthest=Math.max(run.furthest,run.progress)
  run.station=station;run.speed=speed;run.sampleClock=clock
}

function compareGate(run,segment,station){
  // Prefer the closest already crossed gate, at most two metres before peak.
  const index=Math.floor(station/gateSpacing)
  const reference=run.previous?.[index],current=run.gates?.[index]
  const pair=segment.comparison=run.progress>=run.furthest&&reference>0&&current>0&&run.timing.span[index]===run.timing.serial?{station:index*gateSpacing,current,reference}:null
  if(!pair)return
  if(run.previousThrottles[index]&&run.throttles[index]){
    pair.previousThrottle=run.previousThrottles[index]-1;pair.throttle=run.throttles[index]-1
  }
  if(run.previousBrakes[index]&&run.brakes[index]){
    pair.previousBrake=run.previousBrakes[index]-1;pair.brake=run.brakes[index]-1
  }
}
function archive(run){
  const sector=run.open
  run.open=null
  if(!sector||sector.seconds+1e-9<minimumDuration)return
  if(run.recent.length===limit)run.recent.shift()
  run.recent.push(sector)
}

export function observeCornerLoad(sim,dt,front,rear,brake=sim.brake){
  const key=sim.cornerReserve
  let run=runs.get(key)
  const clock=sim.clock,length=sim.path?.track?.length,progress=sim.progress
  if(!Number.isFinite(clock)||!Number.isFinite(dt)||dt<=0||dt>.1||!Number.isFinite(length)||length<=0||
      !Number.isFinite(progress)||progress<0||!sim.started||sim.gridHeld||sim.reversing||sim.reverseCoast){
    if(run?.open)archive(run)
    if(run)interruptGates(run)
    return
  }
  if(run&&(clock<run.clock||sim.resetSerial!==run.serial||sim.path!==run.path)){
    runs.delete(key);run=null
  }
  if(run&&run.clock===clock)return
  if(run){
    if(run.open&&(clock-run.clock>dt+1e-6||progress<run.progress||progress-run.progress>Math.max(2,4*dt*sim.speed)))archive(run)
    run.clock=clock;run.progress=progress
  }
  const lap=Number.isSafeInteger(sim.lap)&&sim.lap>0?sim.lap:Math.floor(progress/length)+1
  const station=progress%length
  if(!run){
    run={clock,serial:sim.resetSerial,path:sim.path,progress,open:null,recent:[]}
    runs.set(key,run)
  }
  if(!(sim.speed>0)||!Number.isFinite(sim.speed)||progress<(lap-1)*length||progress>=lap*length){
    interruptGates(run)
    if(run.open)archive(run)
    return
  }
  run.dt=dt
  const forward=lap!==run.lap||progress>run.furthest
  observeSpeed(run,lap,station,sim.speed,length,clock,dt,brake,sim.throttle)
  if(!forward){
    if(run.open)archive(run)
    return
  }
  const peak=Math.max(Math.abs(front),Math.abs(rear))
  const direction=Math.sign(Math.abs(front)>=Math.abs(rear)?front:rear)
  if(!Number.isFinite(peak)||peak>1||front*rear<0||!direction||!(sim.speed>8)||!Number.isFinite(sim.speed)){
    if(run?.open)archive(run)
    return
  }
  if(run.open&&(run.open.direction!==direction||lap!==run.open.lap||peak<.68))archive(run)
  if(!run.open&&peak<threshold)return
  const segment=run.open??={lap,direction,seconds:0,peak:0,minSpeed:Infinity,pedals:beginPedals(),
    frontTime:0,rearTime:0,bothTime:0,frontPeak:0,rearPeak:0}
  const f=Math.abs(front),r=Math.abs(rear)
  segment.frontPeak=Math.max(segment.frontPeak,f)
  segment.rearPeak=Math.max(segment.rearPeak,r)
  if(f>=.9)segment.frontTime+=dt
  if(r>=.9)segment.rearTime+=dt
  if(f>=.9&&r>=.9)segment.bothTime+=dt
  samplePedals(segment.pedals,sim,station,dt,brake)
  measureGates(run,segment,station,gateSpacing)
  segment.seconds+=dt
  segment.minSpeed=Math.min(segment.minSpeed,sim.speed)
  if(peak>segment.peak){
    segment.peak=peak;segment.front=Math.abs(front);segment.rear=Math.abs(rear)
    segment.station=station
    compareGate(run,segment,station)
    segment.speed=sim.speed
  }
}

export function cornerLoads(sim){
  const run=runs.get(sim.cornerReserve)
  if(!run||run.path!==sim.path||run.serial!==sim.resetSerial||!Number.isFinite(sim.clock))return []
  // Drive.tick trims the final clock to the finish-line crossing after
  // sampling. Only a finished run can be shorter by up to its last step.
  if(sim.clock<run.clock&&!(sim.finished&&run.clock-sim.clock<=run.dt+1e-9))return []
  const records=run.recent.slice()
  if(run.open&&run.open.seconds+1e-9>=minimumDuration)records.push(run.open)
  return records.slice(-limit).reverse().map(record=>({...record,trace:copyTimeTrace(record),pedals:pedalSummary(record.pedals),interval:record.interval&&{...record.interval},comparison:record.comparison&&{...record.comparison}}))
}

export function cornerLoadReview(sim){
  const rows=cornerLoads(sim)
  if(!rows.length)return
  const panel=document.createElement('details'),heading=document.createElement('summary')
  heading.textContent='过弯抓地复盘　最近 '+rows.length+' 个高负荷区段'
  panel.append(heading)
  for(const row of rows){
    const entry=document.createElement('section'),title=document.createElement('strong')
    entry.style.cssText='border-top:1px solid #9bb2cf40;padding:.6em 0;font-variant-numeric:tabular-nums'
    title.textContent='第 '+row.lap+' 圈　'+Math.floor(row.startStation)+'–'+Math.ceil(row.endStation)+' m　'+row.seconds.toFixed(2)+' s'
    entry.append(title)
    function line(text){
      const detail=document.createElement('div')
      detail.textContent=text;entry.append(detail)
      return detail
    }
    if(row.interval)line(describeGateTime(row.interval))
    line('峰值位置 '+Math.floor(row.station)+' m　前轴 '+Math.round(row.front*100)+'%　后轴 '+Math.round(row.rear*100)+'%'+
      '　峰值时车速 '+Math.round(3.6*row.speed)+' km/h　段内最低 '+Math.round(3.6*row.minSpeed)+' km/h')
    if(row.frontTime||row.rearTime){
      const seconds=value=>value>0&&value<.01?'不足 0.01 s':value.toFixed(2)+' s'
      line('横向利用率达到 90%　前轴 '+seconds(row.frontTime)+'　后轴 '+seconds(row.rearTime)+'　同时 '+seconds(row.bothTime))
    }
    if(row.comparison){
      const {station,current,reference,previousThrottle,throttle,previousBrake,brake}=row.comparison
      const delta=(Math.round(current*36)-Math.round(reference*36))/10
      const comparison=line('同点 '+station+' m　上一圈 '+(Math.round(36*reference)/10).toFixed(1)+' km/h　此圈 '+(Math.round(36*current)/10).toFixed(1)+' km/h（'+(delta>0?'+':'')+delta.toFixed(1)+' km/h）')
      if(throttle!==undefined)comparison.textContent+='　油门 '+previousThrottle+'% → '+throttle+'%'
      if(brake!==undefined)comparison.textContent+='　制动 '+previousBrake+'% → '+brake+'%'
    }
    const pedals=describePedals(row.pedals)
    if(pedals)line(pedals)
    const trace=renderTimeTrace(row.trace,document)
    if(trace)entry.append(trace)
    panel.append(entry)
  }
  const info=document.createElement('p')
  info.textContent='以起终点线为起点。前后轴取自同一峰值时刻，表示扣除驱动与制动需求后的横向抓地利用率。任一轴达到 75% 开始记录，两轴均低于 68% 时结束。只保留持续至少 0.15 秒的区段，离地、水滑或辅助系统介入等不可靠样本会中断记录。'
  if(rows.some(row=>row.frontTime||row.rearTime))info.textContent+=' 各轴分别累计达到 90% 的时间，另列两轴同时达到的时间。该比例用于驾驶参考，不能单独判断转向不足或过度。'
  if(rows.some(row=>row.comparison))info.textContent+=' 同点取峰值位置前最近的两米刻度，按相邻物理步插值比较两圈首次经过时的车速和踏板输入。箭头左侧是上一圈，右侧是当前记录所在圈。'
  if(rows.some(row=>describePedals(row.pedals)))info.textContent+=' 踏板采用车辆实际输入，含辅助制动。区段内制动达到 8% 后降到 5% 以下记为松刹，油门低于 8% 后升至 20% 且制动低于 5% 记为重新给油。动作须稳定 0.05 秒，油刹均低于 5% 计为滑行。'
  if(rows.some(row=>row.interval))info.textContent+=' 同段计时采用本次区段内首尾两个完整里程刻度，前后两圈均连续通过时显示用时差。'
  if(rows.some(row=>row.trace))info.textContent+=' 时差曲线横向表示行驶里程，以上一圈同段为基准，曲线上升表示本圈正在追回时间。前后段按接近中点的已记录刻度划分。'
  const download=document.createElement('a')
  download.download='apex-corners-lap-'+rows[0].lap+'.csv'
  download.href='data:text/csv;charset=utf-8,'+encodeURIComponent(cornerReviewCsv(rows))
  download.textContent='保存过弯复盘 CSV'
  panel.append(download)
  panel.append(info)
  return panel
}
