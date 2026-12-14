const raceLaps=new WeakMap()
const timedLaps=new WeakMap()
const currentSplits=new WeakMap()

function timeDifference(seconds,reference,split=false){
  const difference=seconds-reference
  const tolerance=Number.EPSILON*Math.max(1,seconds,reference)*8
  const rounded=Math.round(difference*1000)/1000
  return (rounded!==0||split)&&Math.abs(difference-rounded)<=tolerance?rounded:difference
}

function segmentChange(seconds,reference){
  if(reference==null)return ''
  return formatChange(timeDifference(seconds,reference))
}

function splitDifference(seconds,reference){
  return timeDifference(seconds,reference,true)
}

function formatChange(difference){
  if(difference==null)return ''
  return difference===0?'持平':(difference<0?'快 ':'慢 ')+gapTime(Math.abs(difference))
}

function practiceStart(sim){
  return sim.practiceTarget!=null&&sim.lap===1
}

function timingActive(sim){
  return sim?.settings?.race===false&&sim.valid&&!sim.finished&&!practiceStart(sim)
}

function currentTiming(sim){
  const current=currentSplits.get(sim)
  if(!current)return
  if(current.number===sim.lap&&current.resetSerial===sim.resetSerial&&timingActive(sim))return current
  currentSplits.delete(sim)
}

function splitReference(laps){
  return laps?.best?.segments?.length===3?laps.best:null
}

function firstTwoChange(current,best){
  return formatChange(splitDifference(current.elapsed,best.segments[0]+best.segments[1]))
}

function advanceSplits(current,length,progress,time){
  if(time<=current.time||current.segments.length>=2)return
  while(current.segments.length<2){
    const boundary=(current.number-1)*length+length*(current.segments.length+1)/3
    if(current.progress>=boundary||progress<boundary)break
    const fraction=(boundary-current.progress)/(progress-current.progress)
    const elapsed=current.time+(time-current.time)*fraction
    if(elapsed<=current.elapsed)break
    current.segments.push(elapsed-current.elapsed)
    current.elapsed=elapsed
  }
  current.progress=progress
  current.time=time
}

export function nextTimedSplit(sim){
  if(!timingActive(sim))return 0
  const current=currentTiming(sim)
  return current?current.segments.length+1:1
}

export function recordTimeSplit(sim){
  if(sim?.settings?.race!==false)return ''
  const {lap,progress,time}=sim
  if(!timingActive(sim)){
    currentSplits.delete(sim)
    return ''
  }
  const length=sim.path?.track?.length
  if(!Number.isFinite(length)||length<=0||!Number.isFinite(progress)||!Number.isFinite(time)||time<0||!Number.isSafeInteger(lap)||lap<1)return ''
  let current=currentTiming(sim)
  if(!current){
    current={number:lap,resetSerial:sim.resetSerial,progress:(lap-1)*length,time:0,elapsed:0,segments:[]}
    currentSplits.set(sim,current)
  }
  const before=current.segments.length
  advanceSplits(current,length,progress,time)
  if(before===current.segments.length)return ''
  const index=current.segments.length-1,seconds=current.segments[index]
  const best=splitReference(timedLaps.get(sim))
  const change=best?formatChange(splitDifference(seconds,best.segments[index])):''
  if(index===1&&best)return `第 2 段 ${formatRaceTime(seconds)} · 较最佳第 ${best.number} 圈${change} · 累计${firstTwoChange(current,best)}`
  return `分段参考 ${index+1}/3 · ${formatRaceTime(seconds)}`+(change?` · 较本场最佳圈（第 ${best.number} 圈）${change}`:'')
}

function completeSplits(sim,number,remaining,dt){
  const current=currentSplits.get(sim)
  if(!current||current.number>number)return
  currentSplits.delete(sim)
  if(!sim.lastValid||current.number!==number||current.resetSerial!==sim.resetSerial)return
  const length=sim.path?.track?.length
  const lastStep=dt-remaining
  if(Number.isFinite(length)&&length>0&&
    Number.isFinite(lastStep)&&remaining>=0&&lastStep>0&&Math.abs(sim.last-current.time-lastStep)<1e-7){
    advanceSplits(current,length,number*length,sim.last)
  }
  if(current.segments.length!==2||sim.last<=current.elapsed)return
  return [...current.segments,sim.last-current.elapsed]
}

function crossingDistances(sim,remaining,dt){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length||!Number.isFinite(dt)||dt<=0||!Number.isFinite(remaining)||remaining<0||remaining>dt)return
  const fraction=remaining/dt
  return sim.rivals.map(rival=>{
    if(!rival||rival.finished||!Number.isFinite(rival.distance))return
    const {distance,previousDistance}=rival
    if(!Number.isFinite(previousDistance)||!fraction)return distance
    return distance+(previousDistance-distance)*fraction
  })
}

function aheadAtLine(rival,line,remaining,dt){
  if(rival.finished)return true
  const {distance,previousDistance}=rival
  if(!Number.isFinite(previousDistance)||remaining===0||previousDistance===distance)return distance>line
  if(previousDistance<=line&&distance<=line)return false
  if(previousDistance>line&&distance>line)return true
  const afterCrossing=dt*((distance-line)/(distance-previousDistance))
  return distance>previousDistance?afterCrossing>remaining:afterCrossing<remaining
}

function resetThisLap(sim,laps){
  const serial=laps?.resetSerial??(sim.practiceTarget!=null?sim.practiceStartSerial:1)
  return Number.isSafeInteger(serial)&&Number.isSafeInteger(sim.resetSerial)&&sim.resetSerial>serial
}

function recordTimedLap(sim,number,remaining,dt){
  let laps=timedLaps.get(sim)
  if(!laps){
    laps={completed:0,invalid:0,resets:0}
    timedLaps.set(sim,laps)
  }
  if(laps.completed>=number)return
  const reset=resetThisLap(sim,laps)
  laps.completed=number
  laps.resetSerial=sim.resetSerial
  if(sim.practiceTarget!=null&&number===1){
    laps.practiceReset=reset
    return
  }
  const segments=completeSplits(sim,number,remaining,dt)
  if(!sim.lastValid){
    laps.invalid++
    if(reset)laps.resets++
    return
  }
  const reference=splitReference(laps)
  laps.previous=laps.latest
  laps.latest={number,time:sim.last,skipped:laps.invalid,resetLaps:laps.resets,segments}
  if(segments&&reference){
    laps.latest.reference=reference.number
    laps.latest.changes=segments.map((seconds,index)=>splitDifference(seconds,reference.segments[index]))
    laps.latest.totalChange=timeDifference(sim.last,reference.time)
  }
  if(!laps.best||sim.last<laps.best.time||sim.last===laps.best.time&&segments&&!reference)laps.best=laps.latest
  laps.invalid=0
  laps.resets=0
}

export function recordRaceLap(sim,remaining,dt){
  if(!sim?.settings||!Number.isFinite(sim.last)||sim.last<=0||typeof sim.lastValid!=='boolean')return
  const number=sim.finished?3:sim.lap-1
  if(!Number.isSafeInteger(number)||number<1)return
  if(!sim.settings.race)return recordTimedLap(sim,number,remaining,dt)
  if(number>3)return
  let laps=raceLaps.get(sim)
  if(!laps){
    laps=[]
    raceLaps.set(sim,laps)
  }
  if(laps[number-1])return
  const distances=sim.finished?crossingDistances(sim,remaining,dt):undefined
  const line=number*sim.path?.track?.length
  const finishers=sim.finished?rankedDrivers(sim,distances):undefined
  let position=sim.racePosition
  if(finishers){
    position=finishers.findIndex(entry=>!entry.driver)+1
  }else if(!sim.finished&&sim.rivals?.length&&Number.isFinite(line)&&line>0&&Number.isFinite(dt)&&dt>0&&remaining>=0&&remaining<=dt){
    position=1+sim.rivals.filter(rival=>rival&&aheadAtLine(rival,line,remaining,dt)).length
  }
  laps[number-1]={time:sim.last,valid:sim.lastValid,position,distances,finishers}
}

export function formatRaceTime(seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return '–:––.–––'
  const milliseconds=Math.round(seconds*1000)
  const minutes=Math.floor(milliseconds/60000)
  const whole=String(Math.floor(milliseconds/1000)%60).padStart(2,'0')
  return `${minutes}:${whole}.${String(milliseconds%1000).padStart(3,'0')}`
}

function lapReview(sim){
  const laps=raceLaps.get(sim)
  if(!laps)return ''
  const best=laps.reduce((fastest,lap)=>lap.valid?Math.min(fastest,lap.time):fastest,Infinity)
  const items=laps.map(({time,valid,position},index)=>{
    const status=!valid?'无效':time===best?'本场最佳':segmentChange(time,best)
    const place=Number.isSafeInteger(position)&&position>0?' · P'+position:''
    return `<li${time===best&&valid?' class="fastest"':''}>第 ${index+1} 圈${place}<b>${formatRaceTime(time)}</b>${status}</li>`
  }).join('')
  return `<ol class="race-laps" aria-label="本场单圈成绩">${items}</ol>`
}

function gapTime(seconds){
  if(seconds<.001)return '不足 1 毫秒'
  const milliseconds=Math.round(seconds*1000)
  if(milliseconds>=60000)return formatRaceTime(seconds)
  return (milliseconds/1000).toFixed(3)+' 秒'
}

function timedReference({latest,previous}){
  const number=`第 ${previous.number} 圈`
  return latest.skipped?`上次有效圈（${number}）`:number
}

function timedComparison(laps){
  return `较${timedReference(laps)}${segmentChange(laps.latest.time,laps.previous.time)}`
}

function invalidStreak(laps){
  const {completed,invalid,resets}=laps
  const range=invalid===1?`第 ${completed} 圈无效`:`第 ${completed-invalid+1} 至 ${completed} 圈连续无效`
  return range+(resets?invalid===1?'（曾复位）':`（其中 ${resets} 圈曾复位）`:'')
}

export function lapFeedback(sim,personalBest){
  const laps=timedLaps.get(sim)
  if(sim.practiceTarget!=null&&sim.lap===2&&!sim.settings.race){
    const prefix=laps?.practiceReset?'起步段复位不影响本圈 · ':''
    return prefix+'已过起点，开始完整圈计时（第 2 圈）'
  }
  if(!sim.lastValid){
    if(sim.settings.race)return '单圈无效，仍计入总用时'
    const status=laps?.invalid?invalidStreak(laps):'上圈无效'
    const current=Number.isSafeInteger(sim.lap)?`第 ${sim.lap} 圈`:''
    const reference=splitReference(laps)
    return `${status}，${current}已重新计时`+(reference?` · 分段参考第 ${reference.number} 圈`:'')
  }
  const completed=sim.practiceTarget!=null&&!sim.settings.race?`第 ${sim.lap-1} 圈　`:''
  const result=completed+(personalBest?'个人最佳　':completed?'':'单圈　')+formatRaceTime(sim.last)
  const comparison=laps?.previous&&laps.latest.number===sim.lap-1?' · '+timedComparison(laps):''
  const last=laps?.latest
  if(last?.segments&&last.number===sim.lap-1){
    const change=formatChange(last.changes?.[2])
    const detail=last.reference?`较当时最佳第 ${last.reference} 圈${change}`:formatRaceTime(last.segments[2])
    if(last.reference&&last.reference===laps?.previous?.number){
      return `${result} · 较${timedReference(laps)}，整圈${segmentChange(sim.last,laps.previous.time)}，末段参考${change}`
    }
    return `${result}${comparison} · 末段参考 ${detail}`
  }
  return result+comparison
}

function splitHighlight(milliseconds,index){
  if(milliseconds.length<2)return ''
  const value=milliseconds[index]
  if(!value)return ''
  const extreme=value<0?Math.min(...milliseconds):Math.max(...milliseconds)
  if(value!==extreme||milliseconds.indexOf(value)!==milliseconds.lastIndexOf(value))return ''
  return value<0?'提速最多':'失时最多'
}

function splitReview(sim,laps){
  if(!timingActive(sim)){
    currentSplits.delete(sim)
    return ''
  }
  const current=currentTiming(sim),best=splitReference(laps),last=laps?.latest
  const active=current?.segments.length>0
  const recovering=!active&&laps?.invalid>0&&laps.completed===sim.lap-1
  const lap=active?current:recovering?best:last
  if(!lap?.segments||(!active&&!recovering&&lap.number!==sim.lap-1))return ''
  const reference=active?best?.number:recovering?null:last.reference
  const baseline=active?'本场最佳':'当时最佳'
  const comparison=reference?` · 对比${baseline}第 ${reference} 圈`:''
  const updated=!active&&!recovering&&best===last&&reference?` · 本圈改用第 ${best.number} 圈作参考`:''
  const label=comparison+updated
  const changes=active?(best?lap.segments.map((seconds,index)=>splitDifference(seconds,best.segments[index])):[]):recovering?[]:last.changes??[]
  let total=''
  if(active&&changes.length===2){
    total=' · 前两段合计'+firstTwoChange(current,best)
  }else if(!active&&reference&&reference!==laps.previous?.number){
    total=' · 整圈'+formatChange(last.totalChange)
  }
  const milliseconds=changes.map(delta=>Math.abs(delta)<.001?0:Math.sign(delta)*Math.round(Math.abs(delta)*1000))
  const entries=lap.segments.map((seconds,index)=>{
    const change=formatChange(changes[index])
    const highlight=splitHighlight(milliseconds,index)
    const note=highlight?`<strong style="display:block;color:var(--accent)">${highlight}</strong>`:''
    return `<span>第 ${index+1} 段<b style="display:block">${formatRaceTime(seconds)}</b>${change}${note}</span>`
  }).join('')
  const source=active?'本圈':recovering?'本场最佳圈的分段用时':'上圈'
  return `<div style="flex-basis:100%;font-size:12px;color:var(--muted)">${source}（第 ${lap.number} 圈）${label}${total} · 三等分参考，非官方计时点</div><div style="display:grid;grid-template-columns:repeat(${lap.segments.length},minmax(0,1fr));flex-basis:100%;gap:4px;font-size:12px;text-align:center;text-wrap:balance">${entries}</div>`
}

function timingDistance(sim){
  const remaining=sim.lap*sim.path?.track?.length-sim.progress
  return Number.isFinite(remaining)&&remaining>0?`距计时起点 ${Math.ceil(remaining)} m。`:''
}

function timedReview(sim){
  const laps=timedLaps.get(sim)
  const splits=splitReview(sim,laps)
  if(practiceStart(sim)){
    const reset=resetThisLap(sim,laps)?'起步段已复位。':''
    return `<div style="margin-bottom:10px;font-size:13px">${reset}${timingDistance(sim)}弯道练习起步段不计成绩，首次过线后开始完整圈计时（第 2 圈）。</div>`
  }
  const invalid=sim.valid===false
  const establishing=sim.practiceTarget!=null&&!laps?.best&&!invalid
  if(!laps?.latest&&!laps?.invalid&&!splits&&!invalid&&!establishing)return ''
  const current=Number.isSafeInteger(sim.lap)?`第 ${sim.lap} 圈`:'本圈'
  const reset=invalid&&resetThisLap(sim,laps)?'已复位，成绩无效':'无效'
  const pending=establishing?`第 ${sim.lap} 圈计时中，完成首个有效圈后建立本场分段参考。`:''
  const message=invalid?`${current}${reset}，下圈恢复分段计时。${timingDistance(sim)}`:pending
  const notice=message?`<span style="flex-basis:100%">${message}</span>`:''
  const skipped=laps?.latest?.skipped
  const resetLaps=laps?.latest?.resetLaps
  const interval=skipped?`${laps.previous?'两次有效圈之间':'首次有效圈前'}跳过 ${skipped} 个无效圈`+(resetLaps?`（其中 ${resetLaps} 圈曾复位）`:''):''
  const status=laps?.invalid?invalidStreak(laps):interval
  const history=status?`<span style="flex-basis:100%">${status}</span>`:''
  const latest=laps?.latest,best=laps?.best
  const summary=latest?`<span>最近有效圈 · 第 ${latest.number} 圈 <b>${formatRaceTime(latest.time)}</b>${latest===best?' · 本场最佳':''}</span>`:''
  const benchmark=best&&best!==latest?`<span>本场最佳 · 第 ${best.number} 圈 <b>${formatRaceTime(best.time)}</b></span>`:''
  const missing=best&&!splitReference(laps)?'<span>本场最佳圈缺少完整分段，暂无法对比分段用时。</span>':''
  const comparison=laps?.previous&&!laps.invalid?`<span>${timedComparison(laps)}</span>`:''
  return `<div style="display:flex;flex-wrap:wrap;gap:2px 12px;margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums">${notice}${history}${summary}${comparison}${benchmark}${missing}${splits}</div>`
}

function finishGap(seconds){
  if(seconds===0)return '同时冲线 · 你排在前'
  return (seconds<0?'早 ':'晚 ')+gapTime(Math.abs(seconds))
}

function distanceGap(meters,length){
  const laps=Math.floor(meters/length)
  const rest=meters-laps*length
  if(!rest&&laps)return laps+' 圈'
  if(length-rest<0.5)return '近 '+(laps+1)+' 圈'
  const distance=rest<0.1?'不足 0.1 米':(rest<10?rest.toFixed(1):Math.round(rest))+' 米'
  return laps?laps+' 圈 '+distance:distance
}

const raceMarkers={
  finished:{color:'#aebac9',label:'已冲线',layer:0,shape:'ring'},
  ahead:{color:'#c397ff',label:'领先你至少一圈',layer:1,shape:'up'},
  behind:{color:'#4fcaff',label:'落后你至少一圈',layer:1,shape:'down'},
  catching:{color:'#c397ff',label:'领先近一圈',layer:1,shape:'up'},
  caught:{color:'#4fcaff',label:'落后近一圈',layer:1,shape:'down'},
  racing:{color:'#ff9a44',label:'与你相差不到一圈',layer:2,shape:'dot'}
}

function rivalMarker(finished,gap,length,lapping=false){
  if(finished)return raceMarkers.finished
  if(gap>=length)return raceMarkers.ahead
  if(gap<=-length)return raceMarkers.behind
  if(lapping)return gap>0?raceMarkers.catching:raceMarkers.caught
  return raceMarkers.racing
}

export function blueFlagGap(lead,speed,length){
  const laps=Math.round(lead/length)
  const gap=laps*length-lead
  return laps>0&&speed>=5&&gap>0&&gap<=Math.max(8,speed*1.2)?gap:Infinity
}

function nearbyLapGap(gap,speed,length){
  const laps=Math.round(gap/length)
  if(!laps)return
  const along=gap-laps*length
  if(Math.abs(along)<=13||Number.isFinite(blueFlagGap(Math.abs(gap),speed,length)))return along
}

export function mapRivalMarker(sim,index,length){
  const rival=sim.rivals[index]
  if(!sim.finished){
    const gap=rival.distance-sim.progress
    const lapping=Math.abs(gap)<length&&nearbyLapGap(gap,gap>0?rival.speed:sim.speed,length)!==undefined
    return rivalMarker(rival.finished,gap,length,lapping)
  }
  const last=raceLaps.get(sim)?.[2]
  const recorded=last?.finishers?.find(entry=>entry.driver===index+1)
  if(recorded)return rivalMarker(recorded.finished,recorded.distance-length*3,length,recorded.along!==undefined)
  const distance=last?.distances?.[index]??rival.distance
  return rivalMarker(rival.finished,distance-length*3,length,nearbyLapGap(distance-length*3,sim.speed,length)!==undefined)
}

function comparison(entry,player,length,ahead){
  if(!entry.driver)return player.finished?'已冲线 · '+formatRaceTime(player.time):player.time>0?'已用时 '+formatRaceTime(player.time):'等待起步'
  if(entry.finished){
    const time=formatRaceTime(entry.time)
    const gap=player.finished?finishGap(timeDifference(entry.time,player.time)):''
    const status=player.finished?`<span class="finish-time">${time}</span> <span>${gap}</span>`:'已冲线 · '+time
    if(!ahead?.finished||!ahead.driver||formatRaceTime(ahead.time)!==time)return status
    if(player.finished&&finishGap(timeDifference(ahead.time,player.time))!==gap)return status
    const detail=entry.time===ahead.time?'与前车同时冲线':'比前车晚不足 1 毫秒'
    return `${status}<small class="finish-detail">${detail}</small>`
  }
  if(player.finished){
    const remaining=length*3-entry.distance
    if(remaining<=0)return '尚未冲线'
    const distance=distanceGap(remaining,length)
    const status='未冲线 · 剩 '+distance
    if(!ahead||ahead.finished||distanceGap(length*3-ahead.distance,length)!==distance)return status
    const gap=ahead.distance-entry.distance
    const detail=gap===0?'与前车进度相同':'落后前车 '+distanceGap(gap,length)
    return `${status}<small class="finish-detail">${detail}</small>`
  }
  const gap=entry.distance-player.distance
  if(gap===0)return '进度相同'
  const status=(gap>0?'领先 ':'落后 ')+distanceGap(Math.abs(gap),length)
  const along=entry.along
  if(along===undefined)return status
  const detail=along===0?'赛道里程点相同':(along>0?'赛道前方 ':'赛道后方 ')+distanceGap(Math.abs(along),length)
  return `${status}<small class="finish-detail">${detail}</small>`
}

function rankedDrivers(sim,distances){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length)return
  const {clock}=sim,length=sim.path?.track?.length
  if(!Number.isFinite(clock)||clock<0||(sim.finished&&clock===0)||!Number.isFinite(length)||length<=0||!Number.isFinite(length*3))return
  if(!sim.finished&&(!sim.settings?.race||!Number.isFinite(sim.progress)))return
  const entries=[{driver:0,finished:!!sim.finished,time:clock,distance:sim.finished?length*3:sim.progress}]
  for(const [index,rival] of sim.rivals.entries()){
    if(!rival)return
    if(rival.finished===true){
      if(!Number.isFinite(rival.finishTime)||rival.finishTime<=0)return
      entries.push({driver:index+1,finished:true,time:rival.finishTime})
    }else{
      if(rival.finished!==false||!Number.isFinite(rival.distance))return
      const distance=distances?.[index]??rival.distance
      const gap=distance-entries[0].distance
      const along=nearbyLapGap(gap,gap>0?rival.speed:sim.speed,length)
      entries.push({driver:index+1,finished:false,distance,along})
    }
  }
  return entries.sort((first,second)=>{
    if(first.finished!==second.finished)return first.finished?-1:1
    const gap=first.finished?first.time-second.time:second.distance-first.distance
    return gap||first.driver-second.driver
  })
}

function standings(sim){
  const last=sim.finished?raceLaps.get(sim)?.[2]:null
  const entries=last?.finishers??rankedDrivers(sim,last?.distances)
  if(!entries)return ''
  const length=sim.path.track.length
  const player=entries.find(entry=>!entry.driver)
  const rows=entries.map((entry,index)=>{
    const {driver,finished}=entry
    const rank=(finished?'':'暂 ')+(index+1)
    const gap=entry.distance-player.distance
    const marker=rivalMarker(finished,gap,length,entry.along!==undefined)
    const laps=finished?0:Math.floor(Math.abs(gap)/length)
    const relationText=laps?`${gap>0?'领先':'落后'} ${laps} 整圈`:marker===raceMarkers.catching||marker===raceMarkers.caught?marker.label:''
    const relation=relationText?`<small class="finish-detail">${relationText}</small>`:''
    const label=driver?`<span class="race-marker ${marker.shape}" style="color:${marker.color}" role="img" aria-label="${marker.label}" title="${marker.label}"></span>对手 ${driver}${relation}`:'你'
    const result=comparison(entry,player,length,entries[index-1])
    return `<tr${driver?'':' class="player"'}><td>${rank}</td><th scope="row">${label}</th><td>${result}</td></tr>`
  }).join('')
  const heading=sim.finished?'完赛用时与时差 / 剩余距离':'用时 / 与你的距离差'
  const later=player.finished&&entries.some(entry=>entry.finished&&entry.time>player.time)
  const pending=player.finished&&entries.some(entry=>!entry.finished)
  const timing=later?'同一计时步内稍晚冲线的对手也计入完赛排名。':''
  const remaining=pending?'未冲线车手的暂列名次和剩余距离按你冲线时的位置计算。':''
  const caption=timing||remaining?`<caption>${timing}${remaining}</caption>`:''
  const table=`<table class="finish-results" aria-label="${sim.finished?'冲线结算排名':'当前排名'}">${caption}
    <thead><tr><th scope="col">名次</th><th scope="col">车手</th><th scope="col">${heading}</th></tr></thead>
    <tbody>${rows}</tbody></table>`
  if(sim.finished)return table
  const index=entries.indexOf(player)
  if(player.time===0)return `<details class="race-order"><summary>发车位置 · 第 ${index+1} 名</summary>${table}</details>`
  const ahead=entries[index-1],behind=entries[index+1]
  if(ahead?.finished&&!behind){
    const remaining=length*3-sim.progress
    const status=remaining>0?'距终点 '+distanceGap(remaining,length):'即将冲线'
    return `<details class="race-order"><summary>当前第 ${index+1} 名 · ${status}</summary>${table}</details>`
  }
  const frontGap=ahead&&!ahead.finished?ahead.distance-sim.progress:Infinity
  const backGap=behind?sim.progress-behind.distance:Infinity
  const gap=Math.min(frontGap,backGap)
  const nearest=!Number.isFinite(gap)?'查看排名':gap===0?'进度相同':(frontGap<=backGap?'落后前一名 ':'领先后一名 ')+distanceGap(gap,length)
  return `<details class="race-order"><summary>当前第 ${index+1} 名 · ${nearest}</summary>${table}</details>`
}

export function finishResults(sim){
  return sim?.finished?raceReview(sim):''
}

export function raceReview(sim){
  if(!sim)return ''
  if(sim.settings?.race===false)return timedReview(sim)
  const invalidCurrent=sim.settings?.race&&!sim.finished&&sim.valid===false
  const invalidPast=raceLaps.get(sim)?.some(lap=>!lap.valid)
  const notice=invalidCurrent||invalidPast?`<div class="lap-notice">${invalidCurrent?'本圈无效。':''}无效圈计入比赛总用时，不参与最佳圈评选。</div>`:''
  const results=notice+lapReview(sim)+standings(sim)
  if(!results)return ''
  return `<style>
    .lap-notice{font-size:13px;margin:0 0 10px;color:var(--ink)}
    .race-laps{display:flex;gap:4px;margin:0 0 10px;padding:0;list-style:none;text-align:center;font-size:12px;line-height:1.4}
    .race-laps li{flex:1;padding:5px 0;background:var(--ice);border-radius:5px;color:var(--muted)}
    .race-laps b{display:block;font-variant-numeric:tabular-nums;font-size:clamp(12px,3.4vw,16px);color:var(--ink)}
    .race-laps .fastest,.race-laps .fastest b{color:var(--accent);font-weight:700}
    .race-order{margin:0 0 12px}
    .race-order summary{cursor:pointer;color:var(--accent);font-size:clamp(12px,3.4vw,14px);padding:5px 0;text-wrap:balance}
    .finish-results{width:100%;border-collapse:collapse;margin:0 0 16px;font-size:clamp(12px,2.4vw,14px);line-height:1.45;font-variant-numeric:tabular-nums}
    .finish-results caption{caption-side:bottom;text-align:left;color:var(--muted);padding-top:6px;font-size:12px}
    .finish-results .finish-time{display:inline-block;margin-right:.5em;color:var(--muted);white-space:nowrap}
    .finish-results .finish-time+span{display:inline-block}
    .finish-results .finish-detail{display:block;color:var(--muted);font-size:12px}
    .finish-results .race-marker{display:inline-block;width:.7em;height:.7em;margin-right:.35em;background:currentColor}
    .finish-results .dot,.finish-results .ring{border-radius:50%}
    .finish-results .ring{box-sizing:border-box;background:transparent;border:2px solid}
    .finish-results .up,.finish-results .down{clip-path:polygon(50% 0,100% 100%,0 100%)}
    .finish-results .down{transform:rotate(180deg)}
    .finish-results :is(th,td){padding:5px clamp(2px,1vw,9px);border-bottom:1px solid var(--line);text-align:left}
    .finish-results :is(th,td):last-child{text-align:right;overflow-wrap:anywhere}
    .finish-results thead,.finish-results td:first-child{color:var(--muted)}
    .finish-results tr.player,.finish-results tr.player td{background:var(--ice);color:var(--accent);font-weight:700}
    .finish-results tr>:not(:last-child){white-space:nowrap}
  </style>${results}`
}
