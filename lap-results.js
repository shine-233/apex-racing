const raceLaps=new WeakMap()
const timedLaps=new WeakMap()
const currentSplits=new WeakMap()
const practiceGoals=new WeakMap()
const practiceRuns=new WeakMap()
const practiceHistory=new Map()
const nearbyCars=new WeakMap()
const finalCorners=new WeakMap()

export function vehicleDirection(game,east,south){
  if(!Number.isFinite(game.yaw))return '近车'
  const sine=Math.sin(game.yaw),cosine=Math.cos(game.yaw)
  const forward=east*sine-south*cosine,right=east*cosine+south*sine
  const side=Math.abs(right)<(game.car?.width??2)/2?'':right<0?'左':'右'
  if(Math.abs(forward)<(game.car?.length??5)/2)return side?side+'侧':'近车'
  if(forward>0)return side?side+'前':'前方'
  return side?side+'后':'后方'
}

export function recordNearby(game,rival,direction){
  let state=nearbyCars.get(rival)
  if(!state){state={};nearbyCars.set(rival,state)}
  state.game=game;state.clock=game.clock;state.serial=game.resetSerial;state.direction=direction
}

function nearDriver(game,rival){
  const state=nearbyCars.get(rival)
  if(state?.game!==game||state.clock!==game.clock||state.serial!==game.resetSerial||!game.clock)return ''
  return state.direction==='近车'?'紧邻你的车':'相对车头 · '+state.direction
}

export function drivingBackwards(game,heading=game.yaw-game.road?.yaw){
  const forward=game.speed*Math.cos(heading)-(game.lat??0)*Math.sin(heading)
  return game.reversing||game.speed< -0.5||forward< -0.5||Math.cos(heading)<-0.38
}

export function practiceGoal(game,length=game?.path?.track?.length){
  if(!game?.path||game.settings?.race||!Number.isFinite(game.practiceTarget)||!Number.isFinite(game.progress)||!Number.isFinite(length)||length<=0){
    practiceGoals.delete(game)
    return null
  }
  let goal=practiceGoals.get(game)
  if(!goal||goal.target!==game.practiceTarget||goal.path!==game.path||goal.length!==length){
    const target=game.practiceTarget
    const launchIndex=Math.round((target-180)/game.path.step)
    const lapOffset=Number.isFinite(launchIndex)?Number(launchIndex<0):Math.ceil((game.progress-target)/length)
    goal={target,path:game.path,length,distance:target+lapOffset*length,passed:false}
    practiceGoals.set(game,goal)
  }
  if(game.resetSerial!==goal.resetSerial){
    goal.passed=false
    practiceRuns.delete(goal)
  }
  if(game.progress>=goal.distance)goal.passed=true
  goal.resetSerial=game.resetSerial
  return goal
}

function practiceWindow(goal){
  const turn=goal.path.track?.landmarks?.find(mark=>mark.distance===goal.target)
  const before=(goal.target-turn?.entry+goal.length)%goal.length
  const after=(turn?.exit-goal.target+goal.length)%goal.length
  const entry=before>0&&before<=150
  const exit=after>0&&after<goal.length/2
  const lead=entry?before:Math.min(50,goal.length/8)
  return {start:goal.distance-lead,end:goal.distance+(exit?after:0),entry,exit,lead,minimum:Infinity}
}

function practiceConditions(settings){
  return (settings.wet?1:0)+(settings.assist?2:0)+(settings.stability?4:0)+(settings.damage?8:0)+(settings.wear?16:0)
}

function practiceKey(sim,goal,run){
  const track=goal.path.track
  if(!run.exit||sim.car?.id==null||track?.id==null||typeof sim.settings.wet!=='boolean')return null
  return JSON.stringify([track.id,track.recordId,goal.length,goal.target,run.start,run.end,sim.car.id,practiceConditions(sim.settings)])
}

function rememberPractice(sim,goal,run){
  if(!run.key||run.key!==practiceKey(sim,goal,run)||run.invalid||!run.complete)return
  if(run.resetSerial!==sim.resetSerial||sim.practiceStartSerial!=null&&run.resetSerial!==sim.practiceStartSerial)return
  if(![run.apex,run.exitSpeed,run.minimum,run.duration].every(value=>Number.isFinite(value)&&value>0))return
  run.previous=practiceHistory.get(run.key)
  const {apex,exitSpeed,duration}=run
  practiceHistory.set(run.key,{apex,exitSpeed,duration})
}

function practiceIssue(sim){
  const angle=sim.yaw-sim.road?.yaw
  const width=sim.road?.width??sim.path.track?.width
  const along=sim.speed*Math.cos(angle)-(sim.lat??0)*Math.sin(angle)
  if(!Number.isFinite(along)||!Number.isFinite(width)||!Number.isFinite(sim.side))return '采样不完整'
  if(Math.abs(sim.side)>width+1.3)return '车辆偏出赛道'
  if(sim.lap===2&&sim.valid!==true)return '过线后本圈无效'
  if(sim.reversing||sim.speed<=0||along<=0||Math.cos(angle)<=0)return '未连续正向通过'
  return ''
}

function recordPracticeSpeed(sim){
  const goal=practiceGoal(sim)
  if(!goal)return
  let run=practiceRuns.get(goal)
  if(!run){
    run=practiceWindow(goal)
    practiceRuns.set(goal,run)
    run.key=practiceKey(sim,goal,run)
    run.conditions=practiceConditions(sim.settings)
    run.carId=sim.car?.id
    run.resetSerial=sim.resetSerial
    if(sim.practiceStartSerial!=null&&sim.practiceStartSerial!==sim.resetSerial)run.invalid='车辆已复位'
  }
  const {clock,progress,speed}=sim
  if(run.invalid)return
  if(run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings)){
    run.invalid='练习条件已改变'
    return
  }
  if(run.clock===clock&&run.progress===progress&&run.speed===speed)return
  const issue=practiceIssue(sim)
  if(!run.complete&&issue&&issue!=='未连续正向通过'){
    run.invalid=issue
    return
  }
  const elapsed=clock-run.clock,travel=progress-run.progress
  const velocity=Math.hypot(speed,sim.lat??0)
  const limit=Math.max(run.velocity,velocity)*elapsed*2+.1
  if(!Number.isFinite(clock)||!Number.isFinite(velocity)||run.clock!==undefined&&(!Number.isFinite(limit)||Math.abs(elapsed-1/120)>=1e-7||Math.abs(travel)>limit)){
    run.invalid='采样中断'
    return
  }
  if(run.complete){
    if(progress<goal.distance)run.invalid='已退回弯心前'
  }else if(progress>=run.start||run.progress>=run.start){
    if(!(travel>0)||issue||run.issue){
      run.invalid=issue||run.issue||(travel<=0?'未连续正向通过':'采样中断')
      return
    }
    const speedAt=position=>run.speed+(speed-run.speed)*((position-run.progress)/travel)
    const timeAt=position=>run.clock+elapsed*((position-run.progress)/travel)
    const start=Math.max(run.progress,run.start),end=Math.min(progress,run.end)
    const from=speedAt(start),to=speedAt(end)
    if(run.progress<run.start){
      run.startTime=timeAt(run.start)
      if(run.entry)run.entrySpeed=from
    }
    if(from<run.minimum){run.minimum=from;run.lowPoint=start}
    if(to<run.minimum){run.minimum=to;run.lowPoint=end}
    if(run.progress<goal.distance&&progress>=goal.distance){
      run.apex=speedAt(goal.distance)
      run.passedAt=clock
    }
    if(progress>=run.end){
      run.complete=true
      run.finishedAt=clock
      if(run.exit){
        run.exitSpeed=to
        run.duration=timeAt(run.end)-run.startTime
        rememberPractice(sim,goal,run)
      }
    }
  }
  run.progress=progress;run.speed=speed;run.velocity=velocity;run.clock=clock;run.issue=issue
}

export function practiceSpeeds(sim,goal){
  const run=practiceRuns.get(goal)
  if(!run||run.invalid||!goal.passed||goal.resetSerial!==sim.resetSerial||run.clock!==sim.clock||run.progress!==sim.progress||run.speed!==sim.speed)return null
  if(run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings))return null
  if(!Number.isFinite(run.apex)||!Number.isFinite(run.minimum)||run.minimum<=0)return null
  return run
}

function practiceKmh(value){
  return (Math.round(value*36)/10).toFixed(1)
}

function practiceDelta(value,reference){
  const difference=Math.round(value*36)-Math.round(reference*36)
  if(!difference)return '持平'
  return (difference>0?'高 ':'低 ')+(Math.abs(difference)/10).toFixed(1)+' km/h'
}

function practiceComparison(run){
  if(!run.complete||!run.exit||!Number.isFinite(run.duration))return ''
  const time=`本段用时 <b>${formatRaceTime(run.duration)}</b>`
  const {previous}=run
  if(!previous)return `<span style="flex-basis:100%">${time}${run.key?' · 已记录本次成绩，供下次同条件练习对比。':''}</span>`
  const rows=[['弯心',run.apex,previous.apex],['出弯',run.exitSpeed,previous.exitSpeed]].map(([label,current,last])=>
    `<tr><th scope="row">${label}</th><td>${practiceKmh(current)}</td><td>${practiceKmh(last)}</td><td>${practiceDelta(current,last)}</td></tr>`
  ).join('')
  return `<table style="flex-basis:100%;width:100%;text-align:center;line-height:1.6">
    <caption style="text-align:left;color:var(--muted)">与上次同条件完整通过对比（km/h）</caption>
    <thead><tr><th scope="col">位置</th><th scope="col">本次</th><th scope="col">上次</th><th scope="col">速度差</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <span>${time} · 上次 ${formatRaceTime(previous.duration)} · ${segmentChange(run.duration,previous.duration)}</span>`
}

function practiceSpeedReview(sim){
  const goal=practiceGoal(sim)
  if(!goal||sim.lap>2)return ''
  const run=practiceSpeeds(sim,goal)
  if(!run){
    const reset=sim.practiceStartSerial!=null&&sim.practiceStartSerial!==sim.resetSerial
    const reason=reset?'车辆已复位':practiceRuns.get(goal)?.invalid
    if(!goal.passed&&!reason||!sim.started)return ''
    return `<div style="font-size:13px;margin-bottom:8px">${reason||'采样不完整'}，本次未记录弯速。请从弯前重新起步并沿赛道连续正向通过。</div>`
  }
  const offset=run.lowPoint-goal.distance
  const point=Math.abs(offset)<.5?'弯心':`弯心${offset<0?'前':'后'} ${Math.round(Math.abs(offset))} m`
  const start=run.entry?'入弯点':`弯心前 ${Math.round(run.lead)} m`
  const end=!run.complete?'当前位置':run.exit?'出弯点':'弯心'
  const speed=value=>practiceKmh(value)+' km/h'
  const entry=run.entry?`<span>入弯 <b>${speed(run.entrySpeed)}</b></span>`:''
  const apex=run.previous?'':`<span>练习弯心 <b>${speed(run.apex)}</b></span>`
  const exit=run.complete&&run.exit&&!run.previous?`<span>出弯 <b>${speed(run.exitSpeed)}</b></span>`:''
  const minimum=run.complete?'最低':'截至目前最低'
  return `<div style="display:flex;flex-wrap:wrap;gap:3px 14px;margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums">
    ${entry}${apex}${exit}
    <span>${minimum} <b>${speed(run.minimum)}</b>（${point}）</span>
    <span style="flex-basis:100%;color:var(--muted)">统计范围为${start}至${end}。</span>${practiceComparison(run)}</div>`
}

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
  return laps?.splitBest??null
}

function cumulativeChange(current,best){
  const count=current.segments.length
  if(!best||!count)return ''
  const elapsed=best.segments.slice(0,count).reduce((total,seconds)=>total+seconds,0)
  const delta=splitDifference(current.elapsed,elapsed)
  return delta===0?'累计持平':(delta<0?'累计领先 ':'累计落后 ')+gapTime(Math.abs(delta))
}

function splitStation(lap,length,segment){
  return segment===3?lap*length:(lap-1)*length+length*segment/3
}

export function timedSplitDistance(sim,length,segment){
  if(!timingActive(sim)||!Number.isInteger(segment)||segment<1||segment>3||!Number.isFinite(length)||length<=0)return Infinity
  return splitStation(sim.lap,length,segment)-sim.progress
}

export function repeatedTimingLine(sim,length,next){
  if(!next||!Number.isFinite(length)||length<=0)return false
  return sim.progress<splitStation(sim.lap,length,next-1)
}

function advanceSplits(current,length,progress,time){
  if(time<=current.time||current.segments.length>=2)return
  while(current.segments.length<2){
    const boundary=splitStation(current.number,length,current.segments.length+1)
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
  if(sim.practiceTarget!=null&&lap<=2)recordPracticeSpeed(sim)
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
  const laps=timedLaps.get(sim),best=splitReference(laps)
  if(!best)return `分段参考 ${index+1}/3 · ${formatRaceTime(seconds)}`
  const benchmark=best===laps.best?'最佳':'参考'
  const segment=index===1?` · 单段${formatChange(splitDifference(seconds,best.segments[index]))}`:''
  return `第 ${index+1} 段 ${formatRaceTime(seconds)}${segment} · 较${benchmark}第 ${best.number} 圈${cumulativeChange(current,best)}`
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
    laps.latest.comparedToBest=reference===laps.best
    laps.latest.changes=segments.map((seconds,index)=>splitDifference(seconds,reference.segments[index]))
    laps.latest.totalChange=timeDifference(sim.last,reference.time)
  }
  if(segments){
    laps.lastComplete=laps.latest
    if(!reference||sim.last<reference.time)laps.splitBest=laps.latest
  }
  if(!laps.best||sim.last<laps.best.time||sim.last===laps.best.time&&segments&&!laps.best.segments)laps.best=laps.latest
  laps.invalid=0
  laps.resets=0
}

function completedLapNumber(sim){
  return sim.finished?3:sim.lap-1
}

export function raceFinishPosition(sim){
  return raceLaps.get(sim)?.[2]?.position??sim.racePosition
}

export function raceFinishDistance(sim,index){
  return raceLaps.get(sim)?.[2]?.distances?.[index]??sim.rivals[index].distance
}

function finalCorner(track){
  if(!track?.landmarks?.length)return null
  if(finalCorners.has(track))return finalCorners.get(track)
  let last=null
  for(const turn of track.landmarks){
    if(turn.distance>0&&turn.distance<track.length&&(!last||turn.distance>last.distance))last=turn
  }
  finalCorners.set(track,last)
  return last
}

export function finalCornerGuide(sim,track=sim.path?.track){
  if(!sim.settings?.race||sim.finished||sim.lap!==3||!track||sim.progress<2*track.length||drivingBackwards(sim))return ''
  const turn=finalCorner(track)
  if(!turn||!Number.isFinite(turn.entry)||turn.entry>turn.distance||turn.direction!=='L'&&turn.direction!=='R')return ''
  const station=sim.progress-2*track.length
  if(station>=turn.distance||turn.entry-station>300)return ''
  const side=turn.direction==='L'?'左':'右'
  if(station>=turn.entry)return `末弯向${side} · 弯心 ${Math.ceil(turn.distance-station)} m`
  for(const other of track.landmarks){
    if(other===turn)continue
    if(other.entry>=station&&other.entry<turn.entry||other.distance>=station&&other.distance<turn.entry)return ''
  }
  return `末弯向${side} ${Math.ceil(turn.entry-station)} m`
}

export function raceRunIn(sim,track=sim.path?.track){
  if(!sim.settings?.race||sim.finished||sim.lap!==3||!track)return Infinity
  const remaining=3*track.length-sim.progress
  if(!(remaining>0)||remaining>track.length)return Infinity
  if(remaining<=100)return remaining
  const corner=finalCorner(track)
  return corner&&sim.progress>=2*track.length+corner.distance?remaining:Infinity
}

export function recordRaceLap(sim,remaining,dt){
  if(!sim?.settings||!Number.isFinite(sim.last)||sim.last<=0||typeof sim.lastValid!=='boolean')return
  const number=completedLapNumber(sim)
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
    const status=!valid?'无效':time===best?'本场最佳':'较本场最佳'+segmentChange(time,best)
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
  const number=completedLapNumber(sim)
  const completed=`第 ${number} 圈${sim.finished?'（末圈）':''}`
  if(sim.practiceTarget!=null&&sim.lap===2&&!sim.settings.race){
    const prefix=laps?.practiceReset?'起步段复位不影响本圈 · ':''
    const goal=practiceGoal(sim)
    const target=goal&&!goal.passed?` · 目标在起点后 ${Math.ceil(goal.distance-goal.length)} m`:''
    return prefix+'已过起点，开始完整圈计时（第 2 圈）'+target
  }
  if(!sim.lastValid){
    if(sim.settings.race)return `${completed}无效，仍计入总用时`
    const status=laps?.invalid&&laps.completed===number?invalidStreak(laps):completed+'无效'
    const current=Number.isSafeInteger(sim.lap)?`第 ${sim.lap} 圈`:''
    const reference=splitReference(laps)
    return `${status}，${current}已重新计时`+(reference?` · 分段参考第 ${reference.number} 圈`:'')
  }
  const result=completed+'　'+(personalBest?'个人最佳　':'')+formatRaceTime(sim.last)
  if(sim.settings.race)return result
  const comparison=laps?.previous&&laps.latest.number===number?' · '+timedComparison(laps):''
  const last=laps?.latest
  if(last?.segments&&last.number===number){
    const change=formatChange(last.changes?.[2])
    const detail=last.reference?`较当时${last.comparedToBest?'最佳':'参考'}第 ${last.reference} 圈${change}`:formatRaceTime(last.segments[2])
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
  const current=currentTiming(sim),best=splitReference(laps),last=laps?.lastComplete
  const active=current?.segments.length>0
  const next=nextTimedSplit(sim)
  const distance=timedSplitDistance(sim,sim.path?.track?.length,next)
  const repeated=repeatedTimingLine(sim,sim.path?.track?.length,next)
  const retreat=repeated?` · 再次通过${next===1?'起点不会换圈':`分段 ${next-1} 不会重复计时`}`:''
  const ahead=retreat+(next&&distance>0&&Number.isFinite(distance)&&!drivingBackwards(sim)?` · 距${next===3?'计时线':`分段 ${next}`} ${Math.ceil(distance)} m`:'')
  const waiting=next===1&&(sim.started||best)
  const progress=waiting?`<span style="flex-basis:100%">第 ${sim.lap} 圈首段尚未完成${best?` · 参考第 ${best.number} 圈`:''}${ahead}</span>`:''
  const lap=active?current:last
  if(!lap?.segments)return progress
  const reference=active?best?.number:last.reference
  const baseline=active?best===laps?.best?'本场最佳':'分段参考':last.comparedToBest?'当时最佳':'当时参考'
  const comparison=reference?` · 对比${baseline}第 ${reference} 圈`:''
  const changes=active?(best?lap.segments.map((seconds,index)=>splitDifference(seconds,best.segments[index])):[]):last.changes??[]
  const total=!active&&reference&&(!sim.valid||last!==laps.latest||laps.invalid||reference!==laps.previous?.number)?' · 整圈'+formatChange(last.totalChange):''
  const cumulative=active?cumulativeChange(current,best):''
  const through=active&&lap.segments.length===2?`<span style="flex-basis:100%">前两段用时 ${formatRaceTime(current.elapsed)}${cumulative?` · <b>${cumulative}</b>`:''}</span>`:''
  const milliseconds=changes.map(delta=>Math.abs(delta)<.001?0:Math.sign(delta)*Math.round(Math.abs(delta)*1000))
  const entries=lap.segments.map((seconds,index)=>{
    const change=active&&lap.segments.length===1?cumulative:changes[index]==null?'':'单段'+formatChange(changes[index])
    const highlight=splitHighlight(milliseconds,index)
    const note=highlight?`<strong style="display:block;color:var(--accent)">${highlight}</strong>`:''
    return `<span style="flex:1 1 7em;min-width:0;overflow-wrap:anywhere">第 ${index+1} 段<b style="display:block;font-variant-numeric:tabular-nums">${formatRaceTime(seconds)}</b>${change}${note}</span>`
  }).join('')
  const number=`第 ${lap.number} 圈`
  const previous=sim.valid&&last?.number===sim.lap-1
  const source=active?`${number} · 截至分段 ${lap.segments.length}${ahead}`:`${previous?'上圈分段':'历史有效分段'} · ${number}`
  return `${progress}<div style="flex-basis:100%;font-size:12px;color:var(--muted)">${source}${comparison}${total} · 三等分参考，非官方计时点</div>${through}<div style="display:flex;flex-wrap:wrap;flex-basis:100%;min-width:0;gap:4px;font-size:12px;text-align:center;text-wrap:balance">${entries}</div>`
}

function timingDistance(sim){
  const remaining=sim.lap*sim.path?.track?.length-sim.progress
  if(!Number.isFinite(remaining)||remaining<=0)return ''
  return remaining>sim.path.track.length?`再次通过眼前的起点不会换圈，距下次计时 ${Math.ceil(remaining)} m。`:`距计时起点 ${Math.ceil(remaining)} m。`
}

function practiceContext(sim){
  if(sim.practiceTarget==null)return ''
  const track=sim.path?.track
  const corner=track?.landmarks?.find(mark=>mark.distance===sim.practiceTarget)
  const name=corner?.name||sim.practiceLabel
  const turn=corner?.turn?'T'+corner.turn:''
  const context=[turn,name!==turn?name:''].filter(Boolean).join(' ')
  if(!context)return ''
  const text=context.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  return `<div style="max-width:100%;margin-bottom:6px;font-size:13px;overflow-wrap:anywhere;text-wrap:balance;color:var(--muted)">${text}</div>`
}

function timedReview(sim){
  const laps=timedLaps.get(sim)
  const splits=splitReview(sim,laps)
  const goal=practiceGoal(sim)
  const ahead=goal&&!goal.passed
  const crossing=ahead&&sim.progress<goal.length&&goal.distance>=goal.length
  const reverse=ahead&&drivingBackwards(sim)
  const target=ahead?`${reverse?'沿赛道正向，':''}距${crossing?'跨线':''}练习目标 ${Math.ceil(goal.distance-sim.progress)} m。`:''
  if(practiceStart(sim)){
    const reset=resetThisLap(sim,laps)?'起步段已复位。':''
    const timing=crossing&&goal.distance-goal.length<1?(goal.distance===goal.length?'目标位于计时起点。':'目标紧邻计时起点。'):timingDistance(sim)
    return `<div style="margin-bottom:10px;font-size:13px">${reset}${target}${timing}弯道练习起步段不计成绩，首次过线后开始完整圈计时（第 2 圈）。</div>`
  }
  const invalid=sim.valid===false
  const establishing=(sim.practiceTarget!=null||sim.started)&&!laps?.best&&!invalid
  if(!laps?.latest&&!laps?.invalid&&!splits&&!invalid&&!establishing&&!target)return ''
  const current=Number.isSafeInteger(sim.lap)?`第 ${sim.lap} 圈`:'本圈'
  const reset=invalid&&resetThisLap(sim,laps)?'已复位，成绩无效':'无效'
  const pending=establishing?'完成首个有效圈后建立本场分段参考。':''
  const reference=splitReference(laps)
  const restart=reference?`下圈恢复计时，分段参考第 ${reference.number} 圈。`:'下圈恢复分段计时。'
  const message=target+(invalid?`${current}${reset}，已停止分段计时。${timingDistance(sim)}${restart}`:pending)
  const notice=message?`<span style="flex-basis:100%">${message}</span>`:''
  const skipped=laps?.latest?.skipped
  const resetLaps=laps?.latest?.resetLaps
  const interval=skipped?`${laps.previous?'两次有效圈之间':'首次有效圈前'}跳过 ${skipped} 个无效圈`+(resetLaps?`（其中 ${resetLaps} 圈曾复位）`:''):''
  const status=laps?.invalid?invalidStreak(laps):invalid?'':interval
  const history=status?`<span style="flex-basis:100%">${status}</span>`:''
  const latest=laps?.latest,best=laps?.best
  const comparison=laps?.previous&&!laps.invalid&&!invalid?` · 整圈${timedComparison(laps)}`:''
  const summary=latest?`<span>最近有效圈 · 第 ${latest.number} 圈 <b>${formatRaceTime(latest.time)}</b>${latest===best?' · 本场最佳':''}${comparison}</span>`:''
  const benchmark=best&&best!==latest?`<span>本场最佳 · 第 ${best.number} 圈 <b>${formatRaceTime(best.time)}</b></span>`:''
  const incomplete=latest&&!latest.segments
  const absent=best&&!best.segments?incomplete&&latest!==best?'最近有效圈和本场最佳圈':'本场最佳圈':incomplete?'最近有效圈':''
  const missing=absent?`<span>${absent}缺少完整分段，${reference?`分段参考第 ${reference.number} 圈`:'暂无法对比分段用时'}。</span>`:''
  return `<div style="display:flex;flex-wrap:wrap;gap:2px 12px;margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums">${notice}${history}${summary}${benchmark}${missing}${splits}</div>`
}

function finishGap(seconds){
  if(seconds===0)return '同时冲线 · 你排在前'
  return (seconds<0?'早 ':'晚 ')+gapTime(Math.abs(seconds))
}

function lapDistance(gap,length){
  const laps=Math.round(gap/length)
  const distance=laps*length
  return laps&&Math.abs(gap-distance)<=Number.EPSILON*length*8?distance:gap
}

function fullLaps(meters,length){
  const nearest=Math.round(meters/length)
  return nearest*length<=meters?nearest:nearest-1
}

function distanceGap(meters,length){
  meters=lapDistance(meters,length)
  const laps=fullLaps(meters,length)
  const rest=meters-laps*length
  if(!rest&&laps)return laps+' 圈'
  if(length-rest<0.5)return '近 '+(laps+1)+' 圈'
  const distance=rest<0.1?'不足 0.1 米':(rest<9.95?rest.toFixed(1):Math.round(rest))+' 米'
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

export function blueFlagGap(lead,speed,length,remaining=Infinity){
  lead=lapDistance(lead,length)
  const laps=Math.round(lead/length)
  const gap=laps*length-lead
  const beforeFinish=remaining-gap>Number.EPSILON*length*8
  return laps>0&&speed>=5&&gap>0&&beforeFinish&&gap<=Math.max(8,speed*1.2)?gap:Infinity
}

function nearbyLapGap(gap,speed,length,remaining){
  const laps=Math.round(gap/length)
  if(!laps)return
  const along=gap-laps*length
  if(Math.abs(along)<=13||Number.isFinite(blueFlagGap(Math.abs(gap),speed,length,remaining)))return along
}

export function mapRivalMarker(sim,index,length){
  const rival=sim.rivals[index]
  if(!sim.finished){
    const gap=lapDistance(rival.distance-sim.progress,length)
    const remaining=3*length-Math.max(rival.distance,sim.progress)
    const lapping=Math.abs(gap)<length&&nearbyLapGap(gap,gap>0?rival.speed:sim.speed,length,remaining)!==undefined
    return rivalMarker(rival.finished,gap,length,lapping)
  }
  const last=raceLaps.get(sim)?.[2]
  const recorded=last?.finishers?.find(entry=>entry.driver===index+1)
  if(recorded)return rivalMarker(recorded.finished,recorded.gap,length,recorded.along!==undefined)
  const distance=raceFinishDistance(sim,index)
  const gap=lapDistance(distance-length*3,length)
  return rivalMarker(rival.finished,gap,length,nearbyLapGap(gap,sim.speed,length,0)!==undefined)
}

function comparison(entry,player,length,ahead){
  if(!entry.driver)return player.finished?'已冲线 · '+formatRaceTime(player.time):player.time>0?'已用时 '+formatRaceTime(player.time):'等待起步'
  if(entry.finished){
    const time=formatRaceTime(entry.time)
    const difference=timeDifference(entry.time,player.time)
    const gap=player.finished?finishGap(difference):difference<0?`冲线已过 ${gapTime(-difference)}`:'刚刚冲线'
    const status=`<span class="finish-time">${time}</span> <span>${gap}</span>`
    const nearby=entry.near?`<small class="finish-detail">${entry.near}</small>`:''
    if(!ahead?.finished||!ahead.driver||formatRaceTime(ahead.time)!==time)return status+nearby
    const detail=entry.time===ahead.time?'与前车同时冲线':'比前车晚不足 1 毫秒'
    return `${status}${nearby}<small class="finish-detail">${detail}</small>`
  }
  const gap=entry.gap
  if(player.finished&&gap>=0)return '尚未冲线'
  const distance=distanceGap(Math.abs(gap),length)
  const status=gap===0?'进度相同':(player.finished?'未冲线 · 剩 ':gap>0?'领先 ':'落后 ')+distance
  const details=[]
  if(ahead?.driver&&!ahead.finished&&Math.sign(ahead.gap)===Math.sign(gap)&&distanceGap(Math.abs(ahead.gap),length)===distance){
    const interval=ahead.distance-entry.distance
    details.push(interval===0?'与前车进度相同':'落后前车 '+distanceGap(interval,length))
  }
  const along=entry.along
  if(!player.finished&&along!==undefined){
    details.push(along===0?'赛道里程点相同':(along>0?'赛道前方 ':'赛道后方 ')+distanceGap(Math.abs(along),length))
  }
  if(entry.near)details.push(entry.near)
  return details.length?`${status}<small class="finish-detail">${details.join(' · ')}</small>`:status
}

function rankedDrivers(sim,distances){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length)return
  const {clock}=sim,length=sim.path?.track?.length
  if(!Number.isFinite(clock)||clock<0||(sim.finished&&clock===0)||!Number.isFinite(length)||length<=0||!Number.isFinite(length*3))return
  if(!sim.finished&&(!sim.settings?.race||!Number.isFinite(sim.progress)))return
  const entries=[{driver:0,finished:!!sim.finished,time:clock,distance:sim.finished?length*3:sim.progress}]
  for(const [index,rival] of sim.rivals.entries()){
    if(!rival)return
    const near=!sim.finished&&nearDriver(sim,rival)
    if(rival.finished===true){
      if(!Number.isFinite(rival.finishTime)||rival.finishTime<=0)return
      entries.push({driver:index+1,finished:true,time:rival.finishTime,near})
    }else{
      if(rival.finished!==false||!Number.isFinite(rival.distance))return
      const distance=distances?.[index]??rival.distance
      const gap=lapDistance(distance-entries[0].distance,length)
      const remaining=3*length-Math.max(distance,entries[0].distance)
      const along=nearbyLapGap(gap,gap>0?rival.speed:sim.speed,length,remaining)
      entries.push({driver:index+1,finished:false,distance,gap,along,near})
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
    const gap=entry.gap??0
    const marker=rivalMarker(finished,gap,length,entry.along!==undefined)
    const laps=finished?0:fullLaps(Math.abs(gap),length)
    const margin=laps*length===Math.abs(gap)?`${laps} 整圈`:`至少 ${laps} 圈`
    const relationText=laps?`${gap>0?'领先':'落后'} ${margin}`:marker===raceMarkers.catching||marker===raceMarkers.caught?marker.label:''
    const relation=relationText?`<small class="finish-detail">${relationText}</small>`:''
    const label=driver?`<span class="race-marker ${marker.shape}" style="color:${marker.color}" role="img" aria-label="${marker.label}" title="${marker.label}"></span>对手 ${driver}${relation}`:'你'
    const result=comparison(entry,player,length,entries[index-1])
    return `<tr${driver?'':' class="player"'}><td>${rank}</td><th scope="row">${label}</th><td>${result}</td></tr>`
  }).join('')
  const heading=sim.finished?'用时与相对你的时差 / 剩余距离':'用时 / 与你的距离差'
  const later=player.finished&&entries.some(entry=>entry.finished&&entry.time>player.time)
  const pending=player.finished&&entries.some(entry=>!entry.finished)
  const timing=later?'同一计时步内稍晚冲线的对手也计入完赛排名。':''
  const remaining=pending?'未冲线车手的暂列名次和剩余距离按你冲线时的位置计算。':''
  const tied=entries.some((entry,index)=>{
    const ahead=entries[index-1]
    return ahead?.finished===entry.finished&&(entry.finished?ahead.time===entry.time:ahead.distance===entry.distance)
  })
  const order=tied?'同时冲线或进度相同时，你排在前面，对手按编号升序排列。':''
  const caption=timing||remaining||order?`<caption>${timing}${remaining}${order}</caption>`:''
  const table=`<table class="finish-results" aria-label="${sim.finished?'冲线结算排名':'当前排名'}">${caption}
    <thead><tr><th scope="col">名次</th><th scope="col">车手</th><th scope="col">${heading}</th></tr></thead>
    <tbody>${rows}</tbody></table>`
  if(sim.finished)return table
  const index=entries.indexOf(player)
  if(player.time===0)return `<details class="race-order"><summary>发车位置 · 第 ${index+1} 名</summary>${table}</details>`
  const ahead=entries[index-1],behind=entries[index+1]
  const runIn=raceRunIn(sim)
  const guide=Number.isFinite(runIn)?`距终点 ${Math.ceil(runIn)} m`:finalCornerGuide(sim)
  if(ahead?.finished&&!behind){
    const remaining=length*3-sim.progress
    const status=guide||(remaining>0?'距终点 '+distanceGap(remaining,length):'即将冲线')
    return `<details class="race-order"><summary>当前第 ${index+1} 名 · ${status}</summary>${table}</details>`
  }
  const frontGap=ahead&&!ahead.finished?ahead.distance-sim.progress:Infinity
  const backGap=behind?sim.progress-behind.distance:Infinity
  const gap=Math.min(frontGap,backGap)
  const nearest=!Number.isFinite(gap)?'查看排名':gap===0?'进度相同':(frontGap<=backGap?'落后前一名 ':'领先后一名 ')+distanceGap(gap,length)
  const finish=guide?' · '+guide:''
  return `<details class="race-order"><summary>当前第 ${index+1} 名${finish} · ${nearest}</summary>${table}</details>`
}

export function finishResults(sim){
  return sim?.finished?raceReview(sim):''
}

export function raceReview(sim){
  if(!sim)return ''
  if(sim.settings?.race===false)return practiceContext(sim)+practiceSpeedReview(sim)+timedReview(sim)
  const invalidCurrent=sim.settings?.race&&!sim.finished&&sim.valid===false
  const laps=raceLaps.get(sim)
  const invalid=laps?.flatMap((lap,index)=>lap.valid?[]:[index+1])??[]
  if(invalidCurrent)invalid.push(sim.lap)
  if(sim.finished&&!laps?.[2]&&sim.lastValid===false)invalid.push(3)
  const notice=invalid.length?`<div class="lap-notice">第 ${invalid.join('、')} 圈无效，计入比赛总用时，不参与最佳圈评选。</div>`:''
  const results=notice+lapReview(sim)+standings(sim)
  if(!results)return ''
  return `<style>
    .lap-notice{font-size:13px;margin:0 0 10px;color:var(--ink)}
    .race-laps{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 10px;padding:0;list-style:none;text-align:center;font-size:12px;line-height:1.4}
    .race-laps li{flex:1 1 7em;min-width:0;overflow-wrap:anywhere;padding:5px 0;background:var(--ice);border-radius:5px;color:var(--muted)}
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
    .finish-results th .finish-detail{white-space:normal;max-width:9em;overflow-wrap:anywhere}
  </style>${results}`
}
