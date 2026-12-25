// Race-only data. This is work removed from the longitudinal air resistance
// term by the existing slipstream model, not fuel or battery consumption.
// A detached session does not retain the player's car or its path.
const records=new WeakMap()
const empty=()=>({seconds:0,following:0,distance:0,joules:0,peakWatts:0,longest:0})
function include(row,time,meters,watts,run,start,end,lap,endLap){
  row.seconds+=time
  row.joules+=watts*time
  if(watts>row.peakWatts){
    row.peakWatts=watts
    row.peakPosition=start;row.peakLap=lap
  }
  if(run>0){
    row.following+=time
    row.distance+=meters
    if(run===time){row.runStart=start;row.runLap=lap}
    if(run>row.longest){
      row.longest=run
      row.bestStart=row.runStart;row.bestLap=row.runLap
      row.bestEnd=end;row.bestEndLap=endLap
    }
  }
}

// The area already includes air density and active aero. Count only forward
// work against resisting air, even when a gust overtakes a slow-moving car.
export function draftPower(speed,pressure,area,draft,damageDrag){
  if(!(speed>0&&pressure>0&&area>0&&draft>0))return 0
  const reduction=.28*Math.min(1,draft)
  const saved=pressure*area*reduction+Math.max(0,damageDrag||0)*reduction/(1-reduction)
  return Number.isFinite(saved*speed)?saved*speed:0
}

export function recordDraftStep(sim,start,dt,initialSpeed,initialClock,lapNumber,remaining){
  if(!sim.settings?.race||!sim.started||!(dt>0)||!Number.isFinite(sim.clock))return
  if(!Number.isFinite(dt)||!Number.isFinite(initialClock)||sim.clock<=initialClock)return
  const time=Math.min(dt,sim.clock-initialClock)
  const length=sim.path?.track?.length
  if(!(time>0&&length>0&&Number.isFinite(start)&&Number.isFinite(sim.progress)&&Number.isSafeInteger(lapNumber)&&lapNumber>=1))return
  let record=records.get(sim)
  if(record&&record.clock===sim.clock&&record.initialClock===initialClock&&record.reset===sim.resetSerial)return
  if(!record||record.clock>initialClock+1e-5||initialClock===0&&record.clock>0){
    record={clock:initialClock,reset:sim.resetSerial,rows:[],total:empty(),run:0,lapRun:0,lastIndex:-1,stints:[],dropped:0}
    records.set(sim,record)
  }
  if(record.reset!==sim.resetSerial||Math.abs(record.clock-initialClock)>1e-5){
    record.run=record.lapRun=0
    record.reset=sim.resetSerial
  }
  record.initialClock=initialClock
  record.clock=sim.clock
  const sample=sim.draftSample
  const watts=initialSpeed>0&&Number.isFinite(initialSpeed)&&sample?.watts>0&&Number.isFinite(sample.watts)?sample.watts:0
  // Ignore an exponentially fading draft tail for the duration statistic.
  // Work still includes its small residual contribution.
  const speed=Number.isFinite(initialSpeed)?Math.max(0,initialSpeed):0
  const following=watts>0&&speed>0&&sample.draft>=.05
  const meters=following?speed*time:0
  record.run=following?record.run+time:0
  const count=Math.max(1,Math.min(30,Math.floor(sim.raceLaps||1)))
  // Use the accepted lap and timing-line interpolation, including the case
  // where a car reverses over the previously completed lap's line.
  const lap=Math.max(0,Math.min(count-1,lapNumber-1))
  const crosses=!sim.finished&&lap+1<count&&Number.isFinite(remaining)&&remaining>0
  const fraction=crosses?Math.max(0,1-remaining/dt):1
  const finishLine=(lap+1)*length
  const end=sim.finished?finishLine:sim.progress
  include(record.total,time,meters,watts,record.run,start,end,lap+1,crosses?lap+2:lap+1)
  if(following){
    if(record.run===time){
      // Bound memory even when two cars repeatedly enter and leave the wake.
      if(record.stints.length===1000){record.stints.shift();record.dropped++}
      record.stints.push({...empty(),begin:initialClock})
    }
    const stint=record.stints[record.stints.length-1]
    include(stint,time,meters,watts,record.run,start,end,lap+1,crosses?lap+2:lap+1)
    stint.until=sim.clock
  }
  for(let part=0;part<(crosses?2:1);part++){
    const share=part?1-fraction:fraction
    if(!(share>0))continue
    const index=lap+part,row=record.rows[index]??=empty()
    if(record.lastIndex!==index)record.lapRun=0
    record.lastIndex=index
    record.lapRun=following?record.lapRun+time*share:0
    include(row,time*share,meters*share,watts,record.lapRun,part?finishLine:start,
      crosses&&!part?finishLine:end,index+1,index+1)
  }
}

export function draftReviewData(sim){
  const record=records.get(sim)
  if(!record?.total.seconds)return null
  return {total:{...record.total},rows:record.rows.map(row=>({...row}))}
}

function value(metric){
  return metric>0&&metric<.01?'<0.01':metric.toFixed(2)
}
function location(distance,lap,length,withLap){
  const progress=distance-(lap-1)*length
  const label=progress<0?'计时线前 '+Math.round(-progress)+' 米':progress>=length?'计时线':Math.round(progress)+' 米'
  return (withLap?'第 '+lap+' 圈 ':'')+label
}
function describe(row,length,withLap=false){
  const share=Math.round(100*row.following/row.seconds)
  const best=row.longest>0?'（'+location(row.bestStart,row.bestLap,length,withLap)+' → '+location(row.bestEnd,row.bestEndLap,length,withLap&&row.bestEndLap!==row.bestLap)+'）':''
  const peak=row.peakWatts>0?'（'+location(row.peakPosition,row.peakLap,length,withLap)+'）':''
  return '有效跟车 '+value(row.following)+' 秒（'+share+'%） · '+Math.round(row.distance)+' 米 · 最长连续 '+value(row.longest)+' 秒'+best+' · 估算减少风阻功 '+value(row.joules/1000)+' kJ · 峰值 '+value(row.peakWatts/1000)+' kW'+peak
}
export function draftCsv(sim,data=draftReviewData(sim)){
  if(!data||!sim.settings?.race)return ''
  const rows=[['圈次','行驶时间 (s)','有效跟车 (s)','跟车占比 (%)','跟车距离 (m)','最长连续 (s)','估算减少风阻功 (kJ)','估算峰值 (kW)','风况']]
  const append=(label,row)=>rows.push([label,row.seconds.toFixed(4),row.following.toFixed(4),
    (100*row.following/row.seconds).toFixed(2),row.distance.toFixed(2),row.longest.toFixed(4),
    (row.joules/1000).toFixed(3),(row.peakWatts/1000).toFixed(3),sim.wind?.label??'静风'])
  data.rows.forEach((row,index)=>{
    if(row.seconds>0)append('第 '+(index+1)+' 圈'+(!sim.finished&&index+1===sim.lap?'（进行中）':''),row)
  })
  append(sim.finished?'全场':'截至暂停',data.total)
  return csvRows(rows)
}
function csvRows(rows){
  const cell=value=>/[",\n\r]/.test(value)?'"'+value.replaceAll('"','""')+'"':value
  return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')
}

export function draftStintCsv(sim){
  const record=records.get(sim)
  if(!sim.settings?.race||!record?.stints.length)return ''
  const length=sim.path.track.length
  const station=(distance,lap)=>(distance-(lap-1)*length).toFixed(2)
  const rows=[['序号','开始时间 (s)','结束时间 (s)','起始圈','起点 (m)','结束圈','终点 (m)','跟车时长 (s)','跟车距离 (m)','估算减少风阻功 (kJ)','估算峰值 (kW)','峰值圈','峰值里程 (m)','风况','状态']]
  record.stints.forEach((row,index)=>{
    const ongoing=!sim.finished&&record.reset===sim.resetSerial&&record.run>0&&index===record.stints.length-1
    rows.push([String(index+1+record.dropped),row.begin.toFixed(4),row.until.toFixed(4),String(row.bestLap),
      station(row.bestStart,row.bestLap),String(row.bestEndLap),station(row.bestEnd,row.bestEndLap),
      row.following.toFixed(4),row.distance.toFixed(2),(row.joules/1000).toFixed(3),
      (row.peakWatts/1000).toFixed(3),String(row.peakLap),station(row.peakPosition,row.peakLap),
      sim.wind?.label??'静风',ongoing?'进行中':'已结束'])
  })
  return csvRows(rows)
}

function csvButton(id,label,file,data){
  const download=document.createElement('button')
  download.type='button';download.id=id
  download.textContent=label
  download.onclick=()=>{
    const link=document.createElement('a')
    link.download=file
    link.href='data:text/csv;charset=utf-8,'+encodeURIComponent(data)
    link.click()
  }
  return download
}

export function draftReview(sim){
  if(!sim.settings?.race)return null
  const data=draftReviewData(sim)
  if(!data)return null
  const {total,rows}=data,length=sim.path.track.length
  const exportName=sim.finished?'apex-draft-finish.csv':'apex-draft-partial.csv'
  const exportData=draftCsv(sim,data)
  const details=document.createElement('details'),summary=document.createElement('summary')
  details.id='raceDraftReview'
  summary.textContent='尾流 · '+(total.following?'有效跟车 '+value(total.following)+' 秒，约 '+Math.round(total.distance)+' 米':'尚无有效跟车')
  details.append(summary)
  const paragraph=text=>{
    const p=document.createElement('p')
    p.textContent=text;details.append(p)
  }
  paragraph((sim.finished?'全场':'截至暂停')+' · '+describe(total,length,true))
  for(let index=rows.length-1;index>=0;index--){
    const row=rows[index]
    if(row?.seconds>0)paragraph('第 '+(index+1)+' 圈'+(!sim.finished&&index+1===sim.lap?'（进行中）':'')+' · '+describe(row,length))
  }
  if(total.peakWatts>0)paragraph('括号内的里程从本圈计时线起算。箭头标示最长连续跟车的起止点，峰值旁标示首次达到该功率的位置。')
  paragraph('尾流强度达到 5% 且正向行驶时计入有效跟车，百分比按驾驶时间计算。风阻功按同车速下不跟车时的阻力差估算，包含衰减中的微弱尾流。油耗和电耗还取决于油门、制动与动力系统。')
  const download=csvButton('draftDownload','导出逐圈尾流数据（CSV）',exportName,exportData)
  summary.after(download)
  const record=records.get(sim)
  if(record.stints.length){
    const name=sim.finished?'apex-draft-stints-finish.csv':'apex-draft-stints-partial.csv'
    const label='导出'+(record.dropped?'最近 ':' ')+record.stints.length+' 段有效跟车（CSV）'
    download.after(csvButton('draftStintsDownload',label,name,draftStintCsv(sim)))
    if(record.dropped)paragraph('区间明细保留最近 1000 段，较早的 '+record.dropped+' 段仍计入逐圈及全场统计。')
  }
  return details
}
