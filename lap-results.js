import {recordSectorBest,sectorBestSummary} from './timed-sector-best.js'
import {eventLaps} from './race-format.js'
import {gridLaunchRecord,gridLaunchSummary} from './grid-start.js'
import {recordRaceIntervals,raceInterval,raceIntervalText} from './race-intervals.js'
const raceLaps=new WeakMap()
const raceDepartures=new WeakMap()
const raceLeaders=new WeakMap()
const finishApproaches=new WeakMap()
const startingPositions=new WeakMap()
const rivalCrossings=new WeakMap()
const timedLaps=new WeakMap()
const timedSessions=new WeakMap()
const missingTimedLaps=new WeakMap()
const currentSplits=new WeakMap()
const practiceGoals=new WeakMap()
const practiceRuns=new WeakMap()
let practiceGeneration=0
let practiceStorePresent=false
const practiceHistory=new Map()
const practiceAttempts=new Map()
const practiceStorageKey='apex.practice-history.v1'
const practiceConflictStorageKey='apex.practice-history-conflicts.v1'
const practiceSnapshots=new Map()
const practiceOtherMain=new Map()
const practicePending=new Map()
const practiceWritten=new Map()
const practiceProgressChanged=new WeakSet()
let practiceConflicts=[]
const practiceWriter=globalThis.crypto?.randomUUID?.()??`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
let practiceReadFailed=false
const nearbyCars=new WeakMap()
const finalCorners=new WeakMap()

function validPracticeSample(record,incomplete=false){
  if(!record||!Number.isSafeInteger(record.attempt)||record.attempt<1)return false
  const text=value=>typeof value==='string'&&!/[<>]/.test(value)
  if(incomplete)return record.duration==null&&text(record.stage)&&record.stage.length>0&&(record.reason==null||text(record.reason))&&(record.partial==null||text(record.partial))&&(record.skipped==null||Number.isSafeInteger(record.skipped))
  for(const focus of [record.focus,record.bestFocus]){
    if(!focus)continue
    if(!Number.isSafeInteger(focus.source)||!Number.isSafeInteger(focus.index)||focus.index<0||focus.index>3||![focus.short,focus.segment,focus.change,focus.detail].every(text)||focus.streak!=null&&!Number.isSafeInteger(focus.streak))return false
  }
  if(record.timeLabel!==formatRaceTime(record.duration))return false
  return Number.isFinite(record.duration)&&record.duration>0&&Number.isFinite(record.apex)&&record.apex>0&&Number.isFinite(record.exitSpeed)&&record.exitSpeed>0&&Number.isFinite(record.minimum)&&record.minimum>0&&Number.isFinite(record.approachTime)&&record.approachTime>0&&Number.isFinite(record.departureTime)&&record.departureTime>0&&typeof record.timeLabel==='string'
}

function validPracticeHistory(history){
  if(!history||!Number.isSafeInteger(history.attempts)||history.attempts<0||!Number.isSafeInteger(history.valid)||history.valid<0||history.valid>history.attempts||!Array.isArray(history.recent)||history.recent.length>6)return false
  if(history.latest&&!validPracticeSample(history.latest))return false
  if(history.best&&!validPracticeSample(history.best))return false
  if(history.recent.some(record=>!validPracticeSample(record,!(record?.duration>0))))return false
  if(history.unfinished&&!validPracticeSample(history.unfinished,true))return false
  return !!history.latest===!!history.best&&!!history.latest===(history.valid>0)&&(!history.latest||history.latest.attempt<=history.attempts&&history.best.attempt<=history.latest.attempt&&splitDifference(history.latest.duration,history.best.duration)>=0)&&!history.recent.some(record=>record.duration&&!history.best)
}

function practiceSnapshot(history){
  const {attempts,valid,latest,best,unfinished,recent}=history
  return JSON.stringify({attempts,valid,latest,best,unfinished,recent})
}

function forgetPracticeHistory(){
  practiceGeneration++
  practiceStorePresent=false
  practiceReadFailed=false
  practiceHistory.clear()
  practiceAttempts.clear()
  practiceSnapshots.clear()
  practiceOtherMain.clear()
  practicePending.clear()
  practiceWritten.clear()
  practiceConflicts=[]
}

function readPracticeHistory(){
  practiceReadFailed=true
  try{
    const raw=globalThis.localStorage.getItem(practiceStorageKey)
    if(raw===null){
      if(practiceStorePresent)forgetPracticeHistory()
      if(globalThis.localStorage.getItem(practiceConflictStorageKey)!==null)globalThis.localStorage.removeItem(practiceConflictStorageKey)
    }
    practiceStorePresent=raw!==null
    const entries=JSON.parse(raw??'[]')
    if(!Array.isArray(entries))return
    const stored=new Map()
    for(const entry of entries){
      if(!Array.isArray(entry)||entry.length!==3)return
      const [key,complete,history]=entry
      if(typeof key!=='string'||stored.has(key)||!validPracticeHistory(history)||complete!==Number(!!history.latest))return
      if(history.latest&&history.latest.attempt===history.best.attempt)history.best=history.latest
      delete history.pattern
      stored.set(key,history)
    }
    practiceReadFailed=false
    return stored
  }catch{}
}

function readPracticeConflicts(){
  try{
    const entries=JSON.parse(globalThis.localStorage.getItem(practiceConflictStorageKey)??'[]')
    if(!Array.isArray(entries))return false
    const records=[],writers=new Set(),snapshots=new Set()
    let readable=true
    for(const entry of entries.reverse()){
      if(!Array.isArray(entry)||entry.length!==3||typeof entry[0]!=='string'||typeof entry[1]!=='string'||!validPracticeHistory(entry[2])){readable=false;continue}
      const [key,writer,history]=entry
      const identity=JSON.stringify([key,writer])
      if(writers.has(identity))continue
      writers.add(identity)
      if(history.latest&&history.latest.attempt===history.best.attempt)history.best=history.latest
      delete history.pattern
      const signature=JSON.stringify([key,practiceSnapshot(history)])
      if(snapshots.has(signature))continue
      snapshots.add(signature)
      records.push(entry)
      if(records.length===64)break
    }
    practiceConflicts=records.reverse()
    return readable
  }catch{return false}
}

function restorePracticeHistory(){
  const stored=readPracticeHistory()
  if(!stored||!practiceStorePresent)return stored
  const readable=readPracticeConflicts()
  if(readable){
    const separateKeys=new Set(practiceConflicts.map(([key])=>key))
    for(const records of [practiceHistory,practiceAttempts]){
      for(const key of records.keys()){
        if(stored.has(key)||separateKeys.has(key)||practiceWritten.has(key)||practicePending.has(key))continue
        records.delete(key)
        practiceSnapshots.delete(key)
      }
    }
  }
  practiceOtherMain.clear()
  for(const key of practiceWritten.keys()){
    const history=stored.get(key)
    if((history&&practiceSnapshot(history))!==practiceSnapshots.get(key))practiceOtherMain.set(key,history)
  }
  for(const [key,history] of stored){
    if(practiceWritten.has(key))continue
    practiceSnapshots.set(key,practiceSnapshot(history))
    retainPractice(key,history)
  }
  for(const [key,,history] of practiceConflicts){
    if(stored?.has(key)||practiceWritten.has(key)||practicePending.has(key))continue
    practiceSnapshots.delete(key)
    retainPractice(key,{...history,recent:history.recent.slice()})
  }
  return stored
}

function persistPracticeConflict(key,history){
  if(!readPracticeConflicts())return
  const snapshot=practiceSnapshot(history)
  const conflicts=practiceConflicts.filter(([condition,writer,record])=>condition!==key||writer!==practiceWriter&&practiceSnapshot(record)!==snapshot)
  conflicts.push([key,practiceWriter,JSON.parse(snapshot)])
  if(conflicts.length>64)conflicts.shift()
  try{
    globalThis.localStorage.setItem(practiceConflictStorageKey,JSON.stringify(conflicts))
    practiceConflicts=conflicts
    practiceWritten.set(key,'separate')
    practicePending.delete(key)
  }catch{}
}

function persistPracticeHistory(key,history){
  const generation=practiceGeneration
  const stored=readPracticeHistory()
  if(generation!==practiceGeneration)return
  practiceProgressChanged.delete(history)
  if(!practiceWritten.has(key))practiceWritten.set(key,'main')
  practicePending.set(key,'暂存')
  if(!stored||!validPracticeHistory(history))return
  const previous=stored.get(key)
  practiceOtherMain.delete(key)
  if((previous&&practiceSnapshot(previous))!==practiceSnapshots.get(key)){
    practiceOtherMain.set(key,previous)
    persistPracticeConflict(key,history)
    return
  }
  const snapshot=practiceSnapshot(history)
  stored.delete(key)
  stored.set(key,JSON.parse(snapshot))
  const complete=[],unfinished=[]
  for(const [entryKey,record] of stored){
    const entries=record.latest?complete:unfinished
    entries.push([entryKey,Number(!!record.latest),record])
  }
  try{
    globalThis.localStorage.setItem(practiceStorageKey,JSON.stringify([...complete.slice(-128),...unfinished.slice(-32)]))
    practiceStorePresent=true
    practiceSnapshots.set(key,snapshot)
    practiceWritten.set(key,'main')
    practicePending.delete(key)
  }catch{}
}

export function practiceTemporary(key){
  if(practicePending.has(key))return true
  if(practiceWritten.get(key)==='separate')return !practiceConflicts.some(([condition,writer])=>condition===key&&writer===practiceWriter)
  return practiceOtherMain.has(key)
}

function practiceStorageFeedback(key,context='',goal){
  if(!key)return {label:'',details:''}
  const history=practiceHistory.get(key)??practiceAttempts.get(key)
  const local=history&&practiceSnapshot(history)
  const separate=practiceWritten.get(key)==='separate'
  const temporary=practiceTemporary(key)
  const label=temporary?'本页暂存':practiceWritten.has(key)?separate?'已另存':'已保存':history?'已读取历史':''
  const note=temporary?`练习历史暂存在此页，关闭或刷新后可能丢失。${practiceReadFailed?'本地存档无法读取，未覆盖旧历史。':''}`:practiceReadFailed?'本地练习历史暂不可读。':''
  const main=practiceOtherMain.get(key)
  const mainSnapshot=main&&practiceSnapshot(main)
  const records=practiceConflicts.filter(([condition,writer,record])=>{
    if(condition!==key||writer===practiceWriter&&practiceWritten.has(key))return false
    const snapshot=practiceSnapshot(record)
    return snapshot!==local&&snapshot!==mainSnapshot
  })
  const showMain=main&&mainSnapshot!==local
  if(showMain)records.push([key,null,main])
  let details=note?`<div style="font-size:12px;color:var(--muted)">${note}</div>`:''
  if(records.length){
    const rows=records.reverse().map(([,writer,record],index)=>{
      const latest=record.latest?`最近有效 · 第 ${record.latest.attempt} 次 ${record.latest.timeLabel}${practiceHistoryLine(record.latest,goal)}`:'暂无有效成绩'
      const best=!record.best?'':record.best.attempt===record.latest.attempt?' · 整段最佳':` · 最佳第 ${record.best.attempt} 次 ${record.best.timeLabel}${practiceHistoryLine(record.best,goal)}`
      const stop=record.unfinished?`<br>第 ${record.unfinished.attempt} 次 · ${practiceStopDetail(record.unfinished)}`:''
      const recent=record.recent.filter(sample=>sample.attempt!==record.latest?.attempt&&sample.attempt!==record.best?.attempt&&sample.attempt!==record.unfinished?.attempt)
        .map(sample=>`<br>第 ${sample.attempt} 次 · ${sample.duration?sample.timeLabel+practiceHistoryLine(sample,goal):practiceStopDetail(sample)}`).join('')
      const title=writer===null?'主存档':`另存记录 ${showMain?index:index+1}`
      return `<div class="practice-conflict-record">${title} · ${record.attempts} 次练习，${record.valid} 次有效<br>${latest}${best}${stop}${recent}</div>`
    }).join('')
    details+=`<details id="practice-conflicts" class="race-order practice-conflicts"><summary>查看同条件${showMain?'其他':'另存'}记录 · ${records.length} 份</summary><div class="practice-conflict-list">各标签页可能共享较早的练习，次数分开统计。${context}${rows}</div></details>`
  }
  return {label,details}
}

if(typeof globalThis.addEventListener==='function')globalThis.addEventListener('storage',event=>{
  if(event.key!==null&&event.key!==practiceStorageKey&&event.key!==practiceConflictStorageKey)return
  if(event.storageArea){
    try{if(event.storageArea!==globalThis.localStorage)return}catch{return}
  }
  if(event.key===null||event.key===practiceStorageKey&&event.newValue===null){
    forgetPracticeHistory()
    restorePracticeHistory()
    return
  }
  const stored=restorePracticeHistory()
  if(event.key===practiceConflictStorageKey)return
  if(!stored)return
  for(const [key,location] of practiceWritten){
    if(location==='separate')continue
    const local=practiceHistory.get(key)??practiceAttempts.get(key)
    const remote=stored.get(key)
    if(local&&remote&&practiceOtherMain.has(key)){
      practicePending.set(key,'暂存')
      persistPracticeConflict(key,local)
    }
  }
})

restorePracticeHistory()
if(typeof globalThis.addEventListener==='function')globalThis.addEventListener('pageshow',event=>{
  if(event.persisted)restorePracticeHistory()
})
if(typeof globalThis.addEventListener==='function')globalThis.addEventListener('pagehide',()=>{
  for(const key of practiceWritten.keys()){
    const history=practiceHistory.get(key)??practiceAttempts.get(key)
    if(history&&(practicePending.has(key)||practiceProgressChanged.has(history)))persistPracticeHistory(key,history)
  }
})

export function vehicleDirection(game,east,south,rival,previous){
  if(!Number.isFinite(game.yaw)||!Number.isFinite(east)||!Number.isFinite(south))return '近车'
  const sine=Math.sin(game.yaw),cosine=Math.cos(game.yaw)
  const forward=east*sine-south*cosine,right=east*cosine+south*sine
  const width=game.car?.width??2,length=game.car?.length??5
  const side=Math.abs(right)<width/2?'':right<0?'左':'右'
  if(side&&rival){
    const roadYaw=rival.road?.yaw??Math.atan2(rival.road?.rz,rival.road?.rx)
    const turn=roadYaw+(rival.heading??0)-game.yaw
    const aligned=Math.cos(turn),lateral=Math.sin(turn)
    const cross=Math.abs(lateral)
    const otherLength=rival.car?.length??length,otherWidth=rival.car?.width??width
    const overlap=(length+otherLength*aligned+otherWidth*cross)/2-Math.abs(forward)
    const front=forward*aligned+right*lateral,across=right*aligned-forward*lateral
    const otherOverlap=(otherLength+length*aligned+width*cross)/2-Math.abs(front)
    const clearance=Math.abs(right)-(width+otherWidth*aligned+otherLength*cross)/2
    const otherClearance=Math.abs(across)-(otherWidth+width*aligned+length*cross)/2
    const adjacent=previous===side+'侧并排'
    if(aligned>.8&&right*across>0&&Math.min(overlap,otherOverlap)>(adjacent?0:.1)&&Math.max(clearance,otherClearance)<width*(adjacent?1.1:1))return side+'侧并排'
  }
  if(Math.abs(forward)<length/2)return side?side+'侧':'近车'
  if(forward>0)return side?side+'前':'前方'
  return side?side+'后':'后方'
}

export function recordNearby(game,rival,direction){
  let state=nearbyCars.get(rival)
  if(!direction){
    if(state?.game===game)nearbyCars.delete(rival)
    return
  }
  if(!state){state={};nearbyCars.set(rival,state)}
  state.game=game;state.clock=game.clock;state.serial=game.resetSerial;state.direction=direction
}

export function liveTraffic(game,rival,length,location={},priorDirection){
  location.valid=false
  location.direction=''
  if(!rival)return
  const {road,side,distance}=rival
  if(!road||!Number.isFinite(distance)||!Number.isFinite(side)||!Number.isFinite(game.progress))return
  const east=road.x+road.rx*side,south=road.z+road.rz*side
  if(!Number.isFinite(east)||!Number.isFinite(south))return
  const deltaX=east-game.x,deltaZ=south-game.z
  const range=deltaX*deltaX+deltaZ*deltaZ
  const gap=lapDistance(distance-game.progress,length),along=gap-Math.round(gap/length)*length
  const direction=game.road&&Number.isFinite(range)?trafficDirection(game,rival,along,east,south,range,priorDirection):''
  location.valid=true
  location.east=east;location.south=south;location.range=range
  location.gap=gap;location.along=along;location.direction=direction
  return location
}

export function trafficDirection(game,rival,along,east,south,range,priorDirection){
  if(!(range<nearbyExit)){
    const distant=(along*.55)**2>=nearbyExit
    if(!overlappingRoads(game.road,rival.road,distant?range:undefined))return ''
    if(separateDecks(game,rival,east,south,along))return null
    return distant&&acrossBarrier(game.road,east,south)&&acrossBarrier(rival.road,game.x,game.z)?null:''
  }
  if(separateRoads(game,rival,along,east,south))return null
  const state=nearbyCars.get(rival)
  // Independent consumers such as the spotter can supply their own history.
  // An explicit empty string starts fresh even if the map saw this car earlier.
  const previous=priorDirection??(state?.game===game&&state.serial===game.resetSerial&&game.clock>=state.clock&&game.clock-state.clock<=.25?state.direction:'')
  const limit=previous?nearbyExit:nearbyRange
  if(range>=limit||!(laneDistance(game,rival,along)<limit))return ''
  return vehicleDirection(game,east-game.x,south-game.z,rival,previous)
}

export function nearDistanceLabel(meters,compact=false){
  if(meters<(compact?1:.1))return compact?'不足 1 m':'不足 0.1 m'
  return (compact?`约 ${Math.round(meters)}`:meters.toFixed(1))+' m'
}

function nearDescription(entry){
  const side=entry.near==='近车'?'紧邻你的车':'相对你的车头 · '+entry.near
  return `${side} · 车心相距 ${nearDistanceLabel(entry.nearDistance)}`
}

function nearbySummary(entries,length,player,uncertain,reported){
  let nearest=null,count=0,left=0,right=0,finished=0,lapping=0,lapped=0,unknown=0
  let leftCar,rightCar
  for(const entry of entries){
    if(!entry.near)continue
    count++
    if(entry.finished||entry.reportedFinish)finished++
    else if(entry.unconfirmed)unknown++
    else if(entry.gap>=length)lapping++
    else if(entry.gap<=-length)lapped++
    if(entry.near==='左侧并排'){left++;leftCar=entry}
    if(entry.near==='右侧并排'){right++;rightCar=entry}
    if(!nearest||entry.nearDistance<nearest.nearDistance||entry.nearDistance===nearest.nearDistance&&entry.driver<nearest.driver)nearest=entry
  }
  if(!nearest)return ''
  if(count===2&&left===1&&right===1){
    const describe=entry=>{
      const rank=uncertain?0:entries.indexOf(entry)+1+reported
      const status=flankStatus(entry.finished||entry.reportedFinish,entry.gap,length,rank,entry.driver,entry.unconfirmed)
      return `${status}，车心相距 ${nearDistanceLabel(entry.nearDistance)}`
    }
    return ` · 两侧并排 · 左侧 ${describe(leftCar)} · 右侧 ${describe(rightCar)}`
  }
  const sides=sideTraffic(left,right)
  const group=count>1&&count>left+right?` · 近车 ${count} 辆`:''
  const roles=nearbyRoles(count,finished,lapping,lapped,unknown)
  const side=sides?` · ${sides}`:''
  const rank=uncertain?0:entries.indexOf(nearest)+1+reported
  const relation=nearest.unconfirmed?nearest.issue||'记录待确认':nearest.finished?'已冲线':nearbyRaceRelation(nearest.gap,length,rank,player)
  const position=count===1&&sides?'':nearest.near==='近车'?' 紧邻你的车':` 在你的${nearest.near}`
  const label=relation?`（${relation}）`:''
  return `${group}${side}${roles?' · '+roles:''} · ${count>1?'最近的':''}对手 ${nearest.driver}${label}${position}，车心相距 ${nearDistanceLabel(nearest.nearDistance)}`
}

export function flankStatus(finished,gap,length,rank,driver,unconfirmed=false){
  if(finished&&unconfirmed)return '对手 '+driver+' 已冲线，用时待确认'
  if(unconfirmed)return `对手 ${driver} 待确认`
  if(finished)return `对手 ${driver} 已冲线`
  const label=rank?`P${rank}`:`对手 ${driver}`
  if(gap===0)return `${label} 同进度`
  if(gap>=length)return `${label} 领先${fullLaps(gap,length)}圈以上`
  if(gap<=-length)return `${label} 落后${fullLaps(-gap,length)}圈以上`
  if(Math.abs(gap)>=length/2)return `${label} ${gap>0?'领先':'落后'}未套圈`
  return label
}

export function nearbyRoles(count,finished,lapping,lapped,unknown=0){
  if(count<2||!(finished||lapping||lapped||unknown))return ''
  const roles=[]
  if(finished)roles.push(`已冲线 ${finished} 辆`)
  if(lapping)roles.push(`领先你至少一圈 ${lapping} 辆`)
  if(lapped)roles.push(`被你套圈 ${lapped} 辆`)
  if(unknown)roles.push(`记录待确认 ${unknown} 辆`)
  return roles.join('，')
}

export function sideTraffic(left,right){
  if(!left&&!right)return ''
  if(left&&right)return `并排 · 左 ${left} 右 ${right}`
  const count=left+right
  return (left?'左':'右')+'侧并排'+(count>1?` ${count} 辆`:'')
}

export const nearbyRange=12**2,nearbyExit=13**2

export function overlappingRoads(first,second,vehicleRange){
  if(!first||!second)return false
  const east=second.x-first.x,south=second.z-first.z
  const centers=east*east+south*south
  if(centers<(first.width+second.width)**2)return true
  if(vehicleRange===undefined)return false
  const reach=barrierDistance(first,east*first.rx+south*first.rz)+barrierDistance(second,-east*second.rx-south*second.rz)
  return Math.min(centers,vehicleRange)<reach*reach
}

function laneScale(vehicle){
  return Math.max(.55,Math.min(1.45,1-(vehicle.road?.curve??0)*(vehicle.side??0)))
}

function barrierDistance(road,side){
  const inset=side<0?road.wallInsetLeft:road.wallInsetRight
  return road.width+5.48-(inset??0)
}

export function acrossBarrier(road,east,south){
  const side=(east-road.x)*road.rx+(south-road.z)*road.rz
  return Math.abs(side)>barrierDistance(road,side)
}

function roadRise(road,east,south){
  const grade=road.grade??0
  if(!grade&&!road.bank)return 0
  const along=east*road.rz-south*road.rx
  const across=east*road.rx+south*road.rz
  return along*grade/Math.sqrt(Math.max(1e-8,1-grade*grade))-across*(road.bank??0)
}

export function separateDecks(game,rival,east,south,along){
  const {road,side}=rival
  if(!game.road)return false
  const playerHeight=game.y??game.road.y-(game.road.bank??0)*(game.side??0)
  const rise=road.y-(road.bank??0)*side-playerHeight
  const clearance=rise>0?(game.car?.height??rival.car?.height):(rival.car?.height??game.car?.height)
  if(!(clearance>0&&Math.abs(rise)>=clearance))return false
  const deltaX=east-game.x,deltaZ=south-game.z
  const local=Math.abs(along)*(laneScale(game)+laneScale(rival))*.5<Math.sqrt(nearbyExit)
  const bankChange=local?((game.road.bank??0)-(road.bank??0)):0
  const playerRise=roadRise(game.road,deltaX,deltaZ)+bankChange*side
  const rivalRise=roadRise(road,deltaX,deltaZ)+bankChange*(game.side??0)
  return rise>0?rise>=Math.max(playerRise,rivalRise)+clearance:rise<=Math.min(playerRise,rivalRise)-clearance
}

function laneDistance(game,rival,along){
  const scale=(laneScale(game)+laneScale(rival))*.5
  const across=rival.side-(game.side??0)
  return (along*scale)**2+across**2
}

export function nearbyLane(game,rival,along,limit,east,south){
  return laneDistance(game,rival,along)<limit&&!separateRoads(game,rival,along,east,south,limit)
}

export function separateRoads(game,rival,along,east,south,limit=nearbyExit){
  if(!game.road||!rival.road)return false
  if(separateDecks(game,rival,east,south,along))return true
  const {road}=rival
  const turn=(road.yaw??Math.atan2(road.rz,road.rx))-(game.road.yaw??Math.atan2(game.road.rz,game.road.rx))
  if(Math.cos(turn)<=0)return true
  if(acrossBarrier(game.road,east,south)&&acrossBarrier(road,game.x,game.z))return true
  if((along*.55)**2>=limit)return true
  const path=game.path
  if(!path?.get||!(path.step>0))return false
  const first=game.progress/path.step,last=first+along/path.step
  for(let index=Math.floor(Math.min(first,last))+1;index<Math.max(first,last);index++){
    const fraction=(index-first)/(last-first)
    const left=game.x+(east-game.x)*fraction,top=game.z+(south-game.z)*fraction
    const sample=path.get(index)
    if(sample&&acrossBarrier(sample,left,top))return true
  }
  return false
}

export function reverseMotion(game,heading=game.yaw-game.road?.yaw){
  const forward=game.speed*Math.cos(heading)-(game.lat??0)*Math.sin(heading)
  if(Math.cos(heading)<-.38)return forward>.5?'车头反向，沿赛道正向移动':forward<-.5?'逆向行驶':'车头反向'
  if(game.speed<-.5)return game.reversing||game.reverseCoast?'正在倒车':'车辆后溜'
  if(forward<-.5)return '沿赛道反向移动'
  return game.reversing?'已挂倒挡':''
}

export function drivingBackwards(game,heading=game.yaw-game.road?.yaw){
  const forward=game.speed*Math.cos(heading)-(game.lat??0)*Math.sin(heading)
  return Number.isFinite(forward)&&forward<-.5
}

export function practiceLaunch(target,length,step,progress=0){
  const launchIndex=Math.round((target-180)/step)
  const lapOffset=Number.isFinite(launchIndex)?Number(launchIndex<0):Math.ceil((progress-target)/length)
  const launch=launchIndex*step+lapOffset*length
  return {launchIndex,launch,distance:target+lapOffset*length}
}

export function practiceGoal(game,length=game?.path?.track?.length){
  if(!game?.path||game.settings?.race||!Number.isFinite(game.practiceTarget)||!Number.isFinite(game.progress)||!Number.isFinite(length)||length<=0){
    practiceGoals.delete(game)
    return null
  }
  let goal=practiceGoals.get(game)
  if(!goal||goal.target!==game.practiceTarget||goal.path!==game.path||goal.length!==length){
    const target=game.practiceTarget
    const {launch,distance}=practiceLaunch(target,length,game.path.step,game.progress)
    const corner=practiceCorner(game.path.track?.landmarks,target,length)
    goal={target,path:game.path,length,distance,launch,passed:false,corner,generation:practiceGeneration}
    goal.window=practiceWindow(goal)
    practiceGoals.set(game,goal)
  }
  if(goal.generation!==practiceGeneration){
    goal.generation=practiceGeneration
    const run=practiceRuns.get(goal)
    if(run||goal.key)goal.historyCleared=true
    for(const field of ['key','attempt','reference','priorBest','previousStop','brakeReference','lookup'])delete goal[field]
    if(run){
      for(const field of ['key','attempt','reference','priorBest','history','previous','approachChange','approachBest','priority','priorityResult','bestDifference','focus'])delete run[field]
      run.recorded=false
      run.historyCleared=true
    }
  }
  if(game.resetSerial!==goal.resetSerial){
    if(!goal.retired&&!goal.interrupted&&(goal.resetSerial!=null||game.practiceStartSerial!=null&&game.resetSerial!==game.practiceStartSerial)){
      const run=practiceRuns.get(goal)
      if(run?.complete)goal.afterExit=true
      else if(!run&&(!game.started||game.clock<=1/120+1e-7))goal.beforeStart=true
      goal.interrupted='车辆已复位'
      goal.interruptedAt=game.clock
      goal.pendingLine=null
    }
    if(!goal.afterExit&&!goal.retired){
      const run=practiceRuns.get(goal)
      if(run&&!goal.stoppedAt){
        goal.stoppedAt=practiceStage(run)
        goal.lastSample=practiceLastSample(run)
        goal.partial=practicePartial(run)
      }
      if(run)notePracticeStop(run,goal.interrupted)
      practiceRuns.delete(goal)
    }
  }
  if(goal.interrupted||game.progress>=goal.distance||game.lap>2)goal.passed=true
  goal.resetSerial=game.resetSerial
  return goal
}

export function practiceCorner(marks,target,length){
  if(!Array.isArray(marks))return
  const onLine=target===0||target===length
  let fallback
  for(const mark of marks){
    if(mark?.distance!==target&&!(onLine&&(mark?.distance===0||mark?.distance===length)))continue
    if(mark.direction==='L'||mark.direction==='R'||Number.isFinite(mark.entry)||Number.isFinite(mark.exit))return mark
    fallback??=mark
  }
  return fallback
}

export function practiceWindow(goal){
  const turn=goal.corner
  const valid=station=>Number.isFinite(station)&&station>=0&&station<=goal.length
  const before=valid(turn?.entry)?goal.target-turn.entry+(turn.entry>goal.target?goal.length:0):0
  const after=valid(turn?.exit)?turn.exit-goal.target+(turn.exit<goal.target?goal.length:0):0
  const entry=before>0&&before<=150
  const exit=after>0&&after<goal.length/2
  const lead=entry?before:Math.min(50,goal.length/8)
  const onLine=station=>Math.abs(station-goal.length)<=Number.EPSILON*goal.length*8?goal.length:station
  return {start:onLine(goal.distance-lead),end:onLine(goal.distance+(exit?after:0)),entry,exit,lead}
}

function practiceSampling(window,progress){
  const remaining=Math.ceil(window.start-progress)
  if(remaining>0)return `距练习采样起点 ${remaining} m`
  return window.exit?'练习段采样中':'弯速采样中'
}

export function practiceTargetInfo(sim,goal){
  if(!goal||goal.retired||goal.interrupted||goal.pendingLine||sim.lap>2)return null
  const exit=goal.passed
  if(exit&&(!goal.window.exit||sim.progress>=goal.window.end||!practiceSpeeds(sim,goal)))return null
  const distance=exit?goal.window.end:goal.distance
  const remaining=Math.ceil(distance-sim.progress)
  if(!(remaining>0))return null
  const crossing=sim.progress<goal.length&&distance>=goal.length
  const point=exit?'出弯点':'练习弯心'
  const line=crossing&&distance-goal.length<1?`${point}${distance===goal.length?'位于':'紧邻'}计时线`:''
  const afterLine=sim.lap===2&&goal.launch<goal.length&&sim.progress>=goal.length
  const sampleStart=afterLine&&!exit&&goal.window.start>=goal.length
  const sampling=sampleStart?practiceSampling(goal.window,sim.progress):''
  return {exit,station:exit?distance%goal.length:goal.target,remaining,crossing,point,line,afterLine,sampling}
}

export function practiceOutcome(goal){
  if(!goal?.interrupted)return ''
  if(goal.beforeStart)return '未计入练习次数'
  if(!goal.afterExit)return '练习中断，未计成绩'
  const run=practiceRuns.get(goal)
  if(run?.historyCleared&&run.exit)return '练习历史已清空，本次未保存'
  if(run?.recorded&&practiceTemporary(run.key))return '练习成绩仅暂存在本页'
  return run?.recorded?'练习成绩已保留':run?.exit?'数据不足，未计入对比':'弯心速度已保留'
}

function practiceStage(run){
  if(run.crossingPending)return '通过计时线时'
  if(!Number.isFinite(run.progress))return '首次采样时'
  const stage=Number.isFinite(run.passedAt)?'弯心至出弯点之间':Number.isFinite(run.startTime)?'采样起点至弯心之间':'到达采样起点前'
  const prefix=run.crossesLine?(Number.isFinite(run.crossing)?'第 2 圈':'起步段'):''
  return `${prefix}${stage}`
}

function practiceLastSample(run){
  const exit=Number.isFinite(run.passedAt)
  return practiceSampleLabel(exit,practiceRemaining(run,exit))
}

function practiceRemaining(run,exit){
  if(!Number.isFinite(run.progress))return
  return (exit?run.end:run.start+run.lead)-run.progress
}

function practiceSampleLabel(exit,remaining){
  return Number.isFinite(remaining)&&remaining>0?`最后一次连续采样时距${exit?'出弯点':'弯心'} ${Math.ceil(remaining)} m`:''
}

function practicePartial(run){
  if(run.complete||!run.exit)return ''
  const points=[]
  if(Number.isFinite(run.apex)&&run.apex>0&&Number.isFinite(run.approachTime)&&run.approachTime>0){
    points.push(`至弯心 ${practiceInterval(run.approachTime)}，弯心 ${practiceKmh(run.apex)} km/h`)
  }
  const before=run.crossing-run.startTime
  if(run.crossing!==run.passedAt&&Number.isFinite(before)&&before>0&&Number.isFinite(run.lineSpeed)&&run.lineSpeed>0){
    const passage=`至计时线 ${practiceInterval(before)}，过线 ${practiceKmh(run.lineSpeed)} km/h`
    if(run.crossing<run.passedAt)points.unshift(passage)
    else points.push(passage)
  }
  return points.length?`中断前采样（从采样起点算起） · ${points.join(' · ')}`:''
}

function notePracticeStop(run,reason){
  if(run.generation!==practiceGeneration||!run.history||run.history.attempts!==run.attempt||run.recorded)return
  const last=run.history.unfinished
  if(last?.attempt===run.attempt&&last.reason)return
  const exit=Number.isFinite(run.passedAt)
  const remaining=run.complete?undefined:practiceRemaining(run,exit)
  run.history.unfinished={attempt:run.attempt,stage:practiceStage(run),exit,remaining,partial:practicePartial(run),reason,skipped:run.skipped+1}
  persistPracticeHistory(run.key,run.history)
}

export function practiceConditions(settings,fuel,car){
  return (settings.wet?1:0)+(settings.assist?2:0)+(settings.stability?4:0)+(settings.damage!==false?8:0)+(settings.wear!==false?16:0)+(fuel?.enabled===true?32:0)+(car?.cyl&&settings.engineThermalSimulation===true?64:0)
}

function practiceKey(sim,goal,run){
  const track=goal.path.track
  if(!run.exit||sim.car?.id==null||track?.id==null||typeof sim.settings.wet!=='boolean')return null
  return JSON.stringify([track.id,track.recordId,goal.length,goal.target,goal.launch,run.entry,run.start,run.end,sim.car.id,practiceConditions(sim.settings,sim.fuel,sim.car)])
}

function practiceCount(history,goal){
  const {unfinished,attempts}=history
  const active=!!unfinished&&goal?.attempt===unfinished.attempt&&!unfinished.reason&&practiceRuns.get(goal)?.history===history
  const records=unfinished&&!active?[unfinished,...history.recent.slice(0,5)]:history.recent
  return {active,count:active?attempts-1:attempts,records}
}

function practiceStops(records){
  const stages=new Map()
  for(const record of records){
    if(record.duration||record.reason==='完整数据不足')continue
    stages.set(record.stage,(stages.get(record.stage)??0)+1)
  }
  return [...stages].filter(([,count])=>count>=2).sort((first,second)=>second[1]-first[1])
}

function practiceInProgress(sim,current,target){
  const run=practiceRuns.get(current)
  if(!run||run.invalid||run.complete||current.interrupted||current.retired||run.resetSerial!==sim.resetSerial)return ''
  const same=current.target===target
  const label=current.corner?.turn?`T${current.corner.turn}`:`${Math.round(current.target)} m 处`
  const cleared=run.historyCleared||run.generation!==practiceGeneration
  const attempt=run.attempt&&!cleared?`第 ${run.attempt} 次`:'练习'
  const exit=Number.isFinite(run.passedAt)
  const remaining=practiceRemaining(run,exit)
  const stage=run.crossesLine?`，${practiceStage(run)}`:''
  const progress=Number.isFinite(remaining)&&remaining>0?`，距${exit?'出弯点':'弯心'} ${Math.ceil(remaining)} m`:''
  const storage=cleared&&run.exit?'，历史已清空，本次不会保存':''
  return `${same?'':label+' '}${attempt}进行中${stage}${progress}${storage}，${same?'重新起步':'改练此弯'}将结束本次采样`
}

export function practicePreviewHistory({track,car,settings,step,corner,sim}){
  const length=track?.length
  if(!settings||settings.race||!Number.isFinite(corner?.distance)||!Number.isFinite(length)||!Number.isFinite(step)||length<=0||step<=0)return ''
  const target=corner.distance%length
  const {launch,distance}=practiceLaunch(target,length,step)
  const goal={path:{track},corner,length,target,launch,distance}
  goal.window=practiceWindow(goal)
  const key=practiceKey({car,settings},goal,goal.window)
  const history=practiceHistory.get(key)??practiceAttempts.get(key)
  const current=practiceGoals.get(sim)
  const progress=practiceInProgress(sim,current,target)
  if(!history)return progress
  const {count,records}=practiceCount(history,current?.key===key?current:null)
  const parts=[]
  if(count)parts.push(`同条件 ${count} 次，${history.valid} 次有效`)
  if(history.best){
    const {latest,best}=history
    parts.push(`${latest===best?'上次有效兼':''}最佳 ${best.timeLabel}（第 ${best.attempt} 次）`)
    parts.push(`该次弯心 ${practiceKmh(best.apex)}、出弯 ${practiceKmh(best.exitSpeed)} km/h（同条件参考）`)
    if(latest!==best)parts.push(`上次有效 ${latest.timeLabel}（第 ${latest.attempt} 次，较最佳${practiceTimeChange(latest.duration,best.duration)}）`)
    if(count>latest.attempt)parts.push(`其后 ${count-latest.attempt} 次未计成绩`)
    const pattern=practicePattern(history,goal,records)
    if(pattern)parts.push(`优先练${pattern.segment}，参考 ${practiceInterval(pattern.baseline)}，近期 ${pattern.count} 次可比记录中有 ${pattern.slower} 次更慢`)
  }else if(count>=2){
    const [frequent]=practiceStops(records)
    if(frequent)parts.push(`最近 ${records.length} 次中有 ${frequent[1]} 次在${frequent[0]}停止采样`)
  }
  const stop=records[0]
  if(stop&&!stop.duration){
    const remaining=Number.isFinite(stop.remaining)&&stop.remaining>0?`，距${stop.exit?'出弯点':'弯心'} ${Math.ceil(stop.remaining)} m`:''
    parts.push(`上次${stop.reason||'未完成'}${remaining}`)
  }
  if(progress)parts.push(progress)
  return parts.join(' · ')
}

function retainPractice(key,history){
  const records=history.latest?practiceHistory:practiceAttempts
  const other=history.latest?practiceAttempts:practiceHistory
  const limit=history.latest?128:32
  const existed=records.has(key)
  while(records.size>limit||!existed&&records.size>=limit){
    let oldest
    for(const [candidate,record] of records){
      if(candidate===key)continue
      if(practicePending.has(candidate)||practiceProgressChanged.has(record))continue
      if(practiceWritten.has(candidate)&&record.unfinished&&!record.unfinished.reason)continue
      oldest=candidate
      break
    }
    if(oldest===undefined)break
    records.delete(oldest)
    practicePending.delete(oldest)
    practiceSnapshots.delete(oldest)
    practiceOtherMain.delete(oldest)
    practiceWritten.delete(oldest)
  }
  other.delete(key)
  records.delete(key)
  records.set(key,history)
}

function archivePractice(history,record){
  history.recent.unshift(record)
  if(history.recent.length>6)history.recent.pop()
}

function practiceReference(sim,goal){
  if(goal.historyCleared)return
  const conditions=practiceConditions(sim.settings,sim.fuel,sim.car),car=sim.car?.id
  const track=goal.path.track
  if(typeof sim.settings.wet!=='boolean'||track?.id==null||car==null)return
  let lookup=goal.lookup
  if(!lookup||lookup.conditions!==conditions||lookup.car!==car||lookup.track!==track.id||lookup.record!==track.recordId){
    const key=practiceKey(sim,goal,goal.window)
    lookup=goal.lookup={conditions,car,track:track.id,record:track.recordId,key}
    const history=practiceHistory.get(key)??practiceAttempts.get(key)
    if(history)retainPractice(key,history)
  }
  return practiceHistory.get(lookup.key)??practiceAttempts.get(lookup.key)
}

export function practiceReferenceLabel(sim,goal,compact=false){
  const history=practiceReference(sim,goal)
  if(!history)return ''
  const {count,records}=practiceCount(history,goal)
  if(!count)return ''
  if(!history.latest){
    const stop=records[0]
    const attempts=`${count} 次未计成绩`
    const sample=stop&&practiceSampleLabel(stop.exit,stop.remaining)
    const reason=stop?.reason==='完整数据不足'?'出弯后数据不足':stop?.reason
    if(compact)return sample?`上次采样距${stop.exit?'出弯':'弯心'}${Math.ceil(stop.remaining)}m`:reason?`上次${reason}`:attempts
    const last=reason?` · 上次${reason}${sample?'，'+sample:''}`:sample?` · 上次${sample}`:''
    return `${attempts}${last} · 完整通过出弯点后建立最佳`
  }
  const {latest,best}=history
  const skipped=count-latest.attempt
  const source=skipped>0?`上次有效第 ${latest.attempt} 次`:'上次有效'
  const label=`${source} ${latest.timeLabel}`
  const gap=skipped>0?` · 其后 ${skipped} 次未计成绩`:''
  const brakePoint=practiceBrakePoint(goal,latest)
  const crossing=goal.launch<goal.length&&goal.distance>=goal.length
  const showSource=Number.isFinite(brakePoint)&&(latest!==best||skipped>0||crossing)
  const phase=crossing?(brakePoint<goal.length?'过线前':'过线后'):''
  const brakeSource=showSource?` · ${phase}手动刹车参考第 ${latest.attempt} 次`:''
  const pattern=practicePattern(history,goal,records)
  if(pattern){
    const segment=pattern.short.replace('弯心前·','入弯').replace('半段','半')
    if(compact&&showSource)return `练${segment} · ${phase}刹车参考第${latest.attempt}次`
    if(compact)return `练${segment} · ${pattern.slower}/${pattern.count}次偏慢`
    return `优先练${pattern.short} · ${pattern.count} 次中有 ${pattern.slower} 次较整段最佳慢 · 该段参考 ${practiceInterval(pattern.baseline)}${brakeSource}${skipped>0?` · 最近 ${skipped} 次未计成绩`:''}`
  }
  const focus=latest.bestFocus
  if(compact){
    if(showSource)return `${phase}刹车参考第${latest.attempt}次 · ${latest.timeLabel}`
    if(!focus?.loss)return `最佳 ${best.timeLabel}`
    const segment=focus.short.replace('弯心前·','入弯').replace('半段','半')
    return `${segment}较最佳${focus.change.replaceAll(' ','')}`
  }
  if(best===latest)return `${label} · 整段最佳${gap}${brakeSource}`
  const close=latest.timeLabel===best.timeLabel?` · 较最佳${practiceTimeChange(latest.duration,best.duration)}`:''
  const retry=close||(focus?.loss?` · ${focus.short}较最佳${focus.change}`:'')
  return `${label}${gap} · 最佳第 ${best.attempt} 次 ${best.timeLabel}${retry}${brakeSource}`
}

function rememberPractice(sim,goal,run){
  if(!run.key||run.key!==practiceKey(sim,goal,run)||run.invalid||!run.complete)return
  if(run.resetSerial!==sim.resetSerial||sim.practiceStartSerial!=null&&run.resetSerial!==sim.practiceStartSerial)return
  if(![run.apex,run.exitSpeed,run.minimum,run.duration,run.approachTime,run.departureTime].every(value=>Number.isFinite(value)&&value>0))return
  if(run.entry&&!(Number.isFinite(run.entrySpeed)&&run.entrySpeed>0))return
  if(run.start<goal.length&&run.end>goal.length&&![run.beforeLine,run.afterLine,run.lineSpeed].every(value=>Number.isFinite(value)&&value>0))return
  const history=practiceHistory.get(run.key)??practiceAttempts.get(run.key)
  if(!history||history!==run.history||history.attempts!==run.attempt)return
  run.recorded=true
  run.previous=run.reference
  run.focus=practiceFocus(run,goal)
  const intervals=practiceIntervals(run)
  if(intervals&&run.priority){
    const {index,baseline,median}=run.priority
    const elapsed=intervals[index]
    run.priorityResult={elapsed,change:practiceTimeChange(elapsed,baseline),recent:practiceTimeChange(elapsed,baseline+median)}
  }
  const {attempt,entrySpeed,apex,exitSpeed,minimum,lowPoint,duration,approachTime,departureTime,braking,lineSpeed,beforeLine,afterLine,approachMid,departureMid,focus}=run
  history.latest={attempt,entrySpeed,apex,exitSpeed,minimum,lowPoint,duration,approachTime,departureTime,braking,lineSpeed,beforeLine,afterLine,approachMid,departureMid,focus,timeLabel:formatRaceTime(duration)}
  if(run.priorBest)run.bestDifference=splitDifference(duration,run.priorBest.duration)
  if(!run.priorBest||run.bestDifference<0)history.best=history.latest
  if(run.bestDifference>0){
    const loss=run.priorBest===run.previous?focus:practiceFocus(run,goal,run.priorBest)
    if(loss?.loss){
      const prior=run.previous.bestFocus
      const repeated=prior?.source===loss.source&&prior.index===loss.index
      history.latest.bestFocus={...loss,streak:repeated?prior.streak+1:1}
    }
  }
  history.valid++
  archivePractice(history,{attempt,duration,timeLabel:history.latest.timeLabel,entrySpeed,apex,exitSpeed,minimum,lowPoint,approachTime,departureTime,beforeLine,afterLine,lineSpeed,intervals})
  history.unfinished=null
  practiceAttempts.delete(run.key)
  retainPractice(run.key,history)
  persistPracticeHistory(run.key,history)
}

function offCourseWheel(wheel){
  return wheel.road==='grass'||wheel.road==='gravel'||wheel.road==='runoff'
}

function drivingIssue(sim){
  if(sim.reversing||sim.reverseCoast||sim.speed<-.5)return '车辆倒行'
  const angle=sim.yaw-sim.road?.yaw
  if(Number.isFinite(angle)&&(Math.cos(angle)<=0||drivingBackwards(sim,angle)))return '车辆掉头或逆行'
  const width=sim.road?.width??sim.path?.track?.width
  if(Number.isFinite(width)&&Math.abs(sim.side)>width+1.3)return '车辆偏出赛道'
  if(Array.isArray(sim.wheels)&&sim.wheels.length>=4&&sim.wheels.every(offCourseWheel))return '四轮驶出赛道'
  return ''
}

function practiceIssue(sim){
  const width=sim.road?.width??sim.path.track?.width
  if(!Number.isFinite(sim.yaw-sim.road?.yaw)||!Number.isFinite(width)||!Number.isFinite(sim.side)||!Number.isFinite(sim.lat??0)||!Number.isFinite(sim.speed))return '采样不完整'
  const reason=drivingIssue(sim)
  if(reason)return reason
  const heading=sim.yaw-sim.road.yaw
  const along=sim.speed*Math.cos(heading)-(sim.lat??0)*Math.sin(heading)
  if(sim.speed<-.035||along<-.035)return '车辆倒行'
  if(sim.lap===2&&sim.valid!==true)return '过线后本圈无效'
  if(sim.lap===2){
    const issue=currentTiming(sim)?.issue
    if(issue)return issue
  }
  return ''
}

function brakeSignal(value){
  return Number.isFinite(value)&&value>=0&&value<=1
}

const brakeLaunchMargin=5

function sampleBrake(channel,value,position,speed){
  channel.active=value>.025
  if(channel.held){
    if(value<=.025){
      channel.lifted=true
      if(!channel.release){
        channel.releaseStart=position
        channel.releaseSpeed=speed
      }
      if(++channel.release>=6){
        channel.held=false
        if(channel.first!=null&&channel.released==null){
          channel.released=channel.releaseStart
          channel.firstReleaseSpeed=channel.releaseSpeed
        }
      }
    }else if(value>.045){
      if(channel.first!=null&&channel.lifted&&channel.resumed==null)channel.resumed=position
      channel.lifted=false
      channel.release=0
    }else channel.release=0
    return
  }
  if(value<=.045){
    if(channel.steps){
      if(channel.start<channel.launchEnd)channel.launchTap=true
      else if(channel.first==null&&channel.tap==null)channel.tap=channel.start
      else if(channel.first!=null&&channel.laterTap==null)channel.laterTap=channel.start
    }
    channel.steps=0
    return
  }
  if(!channel.steps){
    channel.start=position
    channel.startSpeed=speed
  }
  if(++channel.steps<3)return
  if(channel.start<channel.launchEnd)channel.launch=true
  else if(channel.first==null){
    channel.first=channel.start
    channel.firstSpeed=channel.startSpeed
  }
  else if(channel.second==null)channel.second=channel.start
  channel.held=true
  channel.lifted=false
  channel.release=0
  channel.steps=0
}

function recordPracticeBrake(sim,goal,run,pedal,forward){
  if(run.braking||run.progress>=goal.distance)return
  const assist=sim.settings.assist===false?0:sim.assistBrake
  const hand=sim.handTravel??0
  const {manual,automatic,parking}=run.brakeSamples
  const moving=forward&&run.forward&&run.speed>.3&&sim.progress>run.progress
  if(!brakeSignal(pedal)||!brakeSignal(assist)||!brakeSignal(hand)||sim.reverseCoast||sim.reversing||sim.speed<0||
    sim.progress<run.progress||run.clock===undefined&&(sim.clock>1/120+1e-7||!Number.isFinite(goal.launch)||Math.abs(sim.progress-goal.launch)>1)){
    run.braking={source:'unknown'}
    return
  }
  const position=run.progress??goal.launch
  const launching=position-goal.launch<brakeLaunchMargin
  if(!launching&&!moving){
    run.braking={source:'unknown'}
    return
  }
  sampleBrake(manual,pedal,position,run.speed)
  sampleBrake(automatic,assist,position,run.speed)
  sampleBrake(parking,hand,position,run.speed)
  if(manual.active&&pedal<=.045&&!manual.held&&manual.first==null){
    if(launching)manual.launchTap=true
    else manual.light=true
  }
  if(!manual.active&&manual.light&&manual.first==null)manual.lightTap=true
  if(parking.active&&hand<=.045&&!parking.held&&parking.first==null&&parking.light==null){
    if(launching)parking.launchTap=true
    else parking.light=position
  }
  if(position<run.start&&sim.progress>=run.start&&(manual.active||assist>0||parking.active))run.brakeSamples.activeAtStart=true
  if(assist>0&&assist<=.045&&!automatic.held&&automatic.first==null){
    if(launching)automatic.launchTap=true
    else automatic.light=true
  }
  if(sim.progress<goal.distance)return
  const first=Math.min(manual.first??Infinity,automatic.first??Infinity)
  const launch=manual.launch||automatic.launch||parking.launch||manual.launchTap||automatic.launchTap||parking.launchTap
  const handStart=parking.tap??parking.first??parking.light??(parking.steps&&parking.start>=parking.launchEnd?parking.start:undefined)
  const handDistance=handStart!=null?goal.distance-handStart:undefined
  const tapDistance=manual.tap!=null?goal.distance-manual.tap:undefined
  const pending=manual.first==null&&manual.steps>0&&manual.start>=manual.launchEnd
  const briefAssist=automatic.tap!=null||automatic.first==null&&automatic.steps>0&&automatic.start>=automatic.launchEnd
  const lightAssist=automatic.light&&!briefAssist&&automatic.first==null
  const activeAtStart=run.brakeSamples.activeAtStart
  if(!Number.isFinite(first)){
    const source=pending?'pending':tapDistance!=null?'tap':manual.light?'lightPedal':briefAssist?'briefAssist':lightAssist?'lightAssist':launching||manual.steps||automatic.steps?'unknown':launch?'launch':'none'
    run.braking={source,handDistance,tapDistance,briefAssist,lightAssist,activeAtStart}
    return
  }
  const source=manual.first===automatic.first?'both':manual.first===first?'manual':'assist'
  const braking={source,distance:goal.distance-first,handDistance,tapDistance,launch,pending,briefAssist,lightAssist,activeAtStart}
  if(source==='manual')braking.firstSpeed=manual.firstSpeed
  if(manual.lightTap||manual.light&&manual.first==null)braking.lightPedal=true
  if(manual.resumed!=null)braking.resumed=goal.distance-manual.resumed
  if(manual.released!=null){
    braking.releaseDistance=goal.distance-manual.released
    braking.releaseSpeed=manual.firstReleaseSpeed
  }
  else if(manual.first!=null)braking.pedalAtApex=pedal>.045?'held':'uncertain'
  if(manual.laterTap!=null)braking.laterTap=goal.distance-manual.laterTap
  if(manual.first!=null&&manual.steps>0)braking.pendingAgain=goal.distance-manual.start
  if(source==='manual'&&automatic.first!=null)braking.assistDistance=goal.distance-automatic.first
  if(source==='assist'&&manual.first!=null)braking.manualDistance=goal.distance-manual.first
  if(manual.second!=null)braking.pedalAgain=goal.distance-manual.second
  run.braking=braking
}

function practiceBrakePoint(goal,reference){
  const braking=reference?.braking
  if(!manualReference(braking))return Infinity
  const point=goal.distance-braking.distance
  if(!Number.isFinite(point)||point-goal.launch<brakeLaunchMargin||point>=goal.distance)return Infinity
  if(goal.launch<goal.length&&goal.distance>=goal.length&&Math.abs(point-goal.length)<1)return Infinity
  return point
}

export function previousBrakeDistance(sim,goal){
  if(!goal||goal.passed||goal.interrupted||goal.pendingLine||goal.retired||goal.historyCleared)return Infinity
  if(practiceGoals.get(sim)!==goal||goal.target!==sim.practiceTarget||goal.path!==sim.path||sim.settings?.race)return Infinity
  const run=practiceRuns.get(goal)
  const point=practiceBrakePoint(goal,run?.reference)
  if(!Number.isFinite(point)||run.generation!==practiceGeneration||run.invalid||run.braking||!run.forward||practiceIssue(sim))return Infinity
  if(goal.launch<goal.length&&sim.progress>=goal.length&&!Number.isFinite(run.crossing))return Infinity
  const {manual,automatic,parking}=run.brakeSamples
  if(manual.active||manual.light||parking.active||parking.light!=null||automatic.light||manual.launchTap||automatic.launchTap||parking.launchTap)return Infinity
  if(manual.first!=null||automatic.first!=null||parking.first!=null||manual.tap!=null||automatic.tap!=null||parking.tap!=null||manual.steps||automatic.steps||parking.steps||manual.launch||automatic.launch||parking.launch)return Infinity
  if(run.resetSerial!==sim.resetSerial||run.progress!==sim.progress||run.clock!==sim.clock||run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings,sim.fuel,sim.car))return Infinity
  return point-sim.progress
}

export function practiceBrakeCueText(distance,turnDistance,attempt,lineDistance=Infinity){
  if(!(Number.isFinite(distance)&&Number.isFinite(turnDistance)&&distance>0&&distance<=100&&distance<turnDistance&&distance<lineDistance))return ''
  const source=Number.isSafeInteger(attempt)&&attempt>0?` #${attempt}`:''
  return ` · 上次有效${source}刹车 ${Math.ceil(distance)} m`
}

function recordPracticeSpeed(sim,pedal){
  const goal=practiceGoal(sim)
  if(!goal||goal.interrupted)return
  const previous=practiceRuns.get(goal)
  if(previous?.complete){
    if(goal.retired||sim.clock-previous.finishedAt>4.5){
      goal.retired=true
      return
    }
    const reason=completedPracticeIssue(sim,previous)
    if(reason){
      goal.interrupted=reason
      goal.interruptedAt=sim.clock
      goal.afterExit=true
    }else{
      previous.furthest=Math.max(previous.furthest,sim.progress)
    }
    return
  }
  samplePracticeSpeed(sim,goal,pedal)
  const run=practiceRuns.get(goal)
  if(run?.invalid){
    goal.pendingLine=null
    goal.interrupted=run.invalid
    goal.interruptedAt=sim.clock
    goal.stoppedAt=practiceStage(run)
    goal.lastSample=practiceLastSample(run)
    goal.partial=practicePartial(run)
    notePracticeStop(run,run.invalid)
    goal.passed=true
  }
}

function completedPracticeIssue(sim,run){
  if(run.resetSerial!==sim.resetSerial)return '车辆已复位'
  if(run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings,sim.fuel,sim.car))return '练习条件已改变'
  if(!Number.isFinite(sim.progress)||!Number.isFinite(sim.clock)||sim.clock<run.finishedAt)return '采样中断'
  return practiceIssue(sim)||(sim.progress<run.end||run.furthest-sim.progress>.1?'车辆倒行':'')
}

function practiceCrossing(sim,goal,run,elapsed,travel){
  const pending=goal.pendingLine
  goal.pendingLine=null
  if(sim.lap!==2||run.progress>=goal.length||sim.progress<goal.length||!(travel>0))return false
  const fraction=(goal.length-run.progress)/travel
  const interpolated=run.clock+elapsed*fraction
  if(!Number.isFinite(interpolated))return false
  if(pending){
    if(pending.serial!==sim.resetSerial||pending.clock!==sim.clock||pending.progress!==sim.progress)return false
    if(pending.start!=null&&(!Number.isFinite(pending.start)||Math.abs(pending.start-run.progress)>1e-6))return false
    if(pending.dt!=null&&(!Number.isFinite(pending.dt)||Math.abs(pending.dt-elapsed)>1e-7))return false
    if(pending.timed&&(!Number.isFinite(pending.time)||Math.abs(pending.time-interpolated)>1e-7))return false
    if(pending.timed&&(!Number.isFinite(sim.time)||Math.abs(sim.clock-sim.time-pending.time)>1e-7))return false
  }
  run.crossing=pending?.time??interpolated
  run.lineSpeed=run.speed+(sim.speed-run.speed)*fraction
  run.crossingPending=false
  return true
}

function samplePracticeSpeed(sim,goal,pedal){
  let run=practiceRuns.get(goal)
  if(!run){
    run={...goal.window,minimum:Infinity,crossesLine:goal.launch<goal.length&&goal.window.end>=goal.length,generation:practiceGeneration}
    practiceRuns.set(goal,run)
    run.key=practiceKey(sim,goal,run)
    if(run.key){
      const history=practiceHistory.get(run.key)??practiceAttempts.get(run.key)??{attempts:0,valid:0,recent:[]}
      run.priority=practicePattern(history,goal)
      if(history.unfinished)archivePractice(history,history.unfinished)
      run.history=history
      run.attempt=++history.attempts
      run.reference=history.latest
      run.priorBest=history.best
      run.skipped=run.attempt-(run.reference?.attempt??0)-1
      goal.attempt=run.attempt
      goal.reference=run.reference
      goal.priorBest=run.priorBest
      goal.key=run.key
      goal.previousStop=history.unfinished
      goal.brakeReference=run.skipped||run.reference!==run.priorBest?run.reference?.attempt:undefined
      if(run.generation===practiceGeneration)retainPractice(run.key,history)
    }
    const channel=()=>({steps:0,launchEnd:goal.launch+brakeLaunchMargin})
    run.brakeSamples={manual:channel(),automatic:channel(),parking:channel()}
    run.conditions=practiceConditions(sim.settings,sim.fuel,sim.car)
    goal.conditions=run.conditions
    run.carId=sim.car?.id
    goal.practiceCar={id:run.carId,name:sim.car?.name}
    run.resetSerial=sim.resetSerial
    if(sim.practiceStartSerial!=null&&sim.practiceStartSerial!==sim.resetSerial)run.invalid='车辆已复位'
    else if(sim.practiceStartSerial!=null&&(sim.clock>1/120+1e-7||Math.abs(sim.progress-goal.launch)>goal.path.step+1))run.invalid='未从练习起点连续采样'
  }
  const {clock,progress,speed}=sim
  if(run.invalid)return
  let checkpoint=!!goal.pendingLine||run.progress<goal.length&&progress>=goal.length
  if(checkpoint)run.crossingPending=true
  if(run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings,sim.fuel,sim.car)){
    run.invalid='练习条件已改变'
    return
  }
  if(run.crossing==null&&sim.lap===2&&goal.launch<goal.length&&!(run.progress<goal.length&&sim.progress>=goal.length)){
    run.invalid='过线采样中断'
    return
  }
  const invalid=practiceIssue(sim)
  if(invalid){
    run.invalid=invalid
    return
  }
  if(run.clock===clock&&run.progress===progress&&run.speed===speed)return
  const angle=sim.yaw-sim.road?.yaw
  const along=speed*Math.cos(angle)-(sim.lat??0)*Math.sin(angle)
  const forward=!sim.reversing&&speed>0&&along>0&&Math.cos(angle)>0
  const elapsed=clock-run.clock,travel=progress-run.progress
  const velocity=Math.hypot(speed,sim.lat??0)
  const limit=Math.max(run.velocity,velocity)*elapsed*2+.1
  run.furthest=Math.max(run.furthest??progress,progress)
  if(travel<-.01||run.furthest-progress>.1){
    run.invalid='未连续正向通过'
    return
  }
  if(!Number.isFinite(clock)||!Number.isFinite(velocity)||run.clock!==undefined&&(!Number.isFinite(limit)||Math.abs(elapsed-1/120)>=1e-7||Math.abs(travel)>limit)){
    run.invalid='采样中断'
    return
  }
  const sampling=progress>=run.start||run.progress>=run.start
  if(sampling&&(!(travel>0)||!forward||!run.forward)){
    run.invalid=run.clock===undefined?'采样中断':'未连续正向通过'
    return
  }
  if(checkpoint&&!practiceCrossing(sim,goal,run,elapsed,travel)){
    run.invalid='过线采样中断'
    return
  }
  recordPracticeBrake(sim,goal,run,pedal,forward)
  if(sampling){
    const speedAt=position=>run.speed+(speed-run.speed)*((position-run.progress)/travel)
    const timeAt=position=>position===goal.length&&run.crossing!=null?run.crossing:run.clock+elapsed*((position-run.progress)/travel)
    const start=Math.max(run.progress,run.start),end=Math.min(progress,run.end)
    const from=speedAt(start),to=speedAt(end)
    if(run.progress<run.start){
      run.startTime=timeAt(run.start)
      checkpoint=true
      if(run.entry)run.entrySpeed=from
    }
    const approachMid=(run.start+goal.distance)/2
    if(run.progress<approachMid&&progress>=approachMid){
      run.approachMid={time:timeAt(approachMid)-run.startTime,speed:speedAt(approachMid)}
    }
    if(from<run.minimum){run.minimum=from;run.lowPoint=start}
    if(to<run.minimum){run.minimum=to;run.lowPoint=end}
    if(run.progress<goal.distance&&progress>=goal.distance){
      run.apex=speedAt(goal.distance)
      run.passedAt=timeAt(goal.distance)
      run.approachTime=run.passedAt-run.startTime
      checkpoint=true
      run.approachChange=practiceTimeChange(run.approachTime,run.reference?.approachTime)
      run.approachBest=practiceTimeChange(run.approachTime,run.priorBest?.approachTime)
    }
    const departureMid=(goal.distance+run.end)/2
    if(run.exit&&run.progress<departureMid&&progress>=departureMid){
      run.departureMid={time:timeAt(departureMid)-run.passedAt,speed:speedAt(departureMid)}
    }
    if(progress>=run.end){
      run.complete=true
      run.finishedAt=timeAt(run.end)
      run.exitLap=run.end>goal.length?2:1
      if(run.exit){
        run.exitSpeed=to
        run.duration=run.finishedAt-run.startTime
        run.departureTime=run.finishedAt-run.passedAt
        if(run.start<goal.length&&run.end>goal.length&&Number.isFinite(run.crossing)){
          run.beforeLine=run.crossing-run.startTime
          run.afterLine=run.finishedAt-run.crossing
        }
        rememberPractice(sim,goal,run)
        if(!run.recorded)notePracticeStop(run,'完整数据不足')
      }
    }
  }
  const firstSample=run.progress===undefined
  run.progress=progress;run.speed=speed;run.velocity=velocity;run.clock=clock;run.forward=forward
  if((firstSample||checkpoint)&&!run.complete)notePracticeStop(run)
  const pending=run.history?.unfinished
  if(!run.complete&&pending&&pending.attempt===run.attempt&&!pending.reason){
    const exit=Number.isFinite(run.passedAt)
    const remaining=(exit?run.end:goal.distance)-progress
    if(pending.exit!==exit||pending.remaining!==remaining){
      pending.exit=exit
      pending.remaining=remaining
      practiceProgressChanged.add(run.history)
    }
  }
}

export function practiceSpeeds(sim,goal){
  const run=practiceRuns.get(goal)
  if(!run||run.invalid||goal.interrupted||goal.pendingLine||!goal.passed||goal.resetSerial!==sim.resetSerial)return null
  if(run.complete&&sim.lap===2&&run.end<goal.length&&sim.clock-run.finishedAt>4.5)return null
  if(run.complete?completedPracticeIssue(sim,run):practiceIssue(sim))return null
  if(!run.complete&&(run.clock!==sim.clock||run.progress!==sim.progress||run.speed!==sim.speed))return null
  if(run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings,sim.fuel,sim.car))return null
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

export function practiceTimeChange(current,previous){
  if(!(Number.isFinite(current)&&current>0&&Number.isFinite(previous)&&previous>0))return ''
  return formatChange(splitDifference(current,previous))
}

function brakeLocation(distance,goal){
  const location=distance<1?'弯心前不足 1 m':`弯心前 ${Math.round(distance)} m`
  if(goal.launch>=goal.length||goal.distance<goal.length)return location
  const offset=goal.distance-goal.length-distance
  const side=Math.abs(offset)<=Number.EPSILON*goal.length*8?'计时线上':offset<0?'过线前':'过线后'
  return `${location}（${side}）`
}

function brakeEvents(braking,goal){
  const hand=Number.isFinite(braking?.handDistance)?`，手刹在${brakeLocation(braking.handDistance,goal)}`:''
  const brief=braking?.briefAssist?'，辅助制动短暂介入':braking?.lightAssist?'，有轻微辅助制动':''
  const tap=Number.isFinite(braking?.tapDistance)?`脚刹短按 · ${brakeLocation(braking.tapDistance,goal)}`:''
  if(braking?.source==='pending')return (tap?tap+'，':'')+'过弯心时刚踩下脚刹，弯心前持续时间不足'+brief+hand
  if(braking?.source==='tap')return tap+'，未达到持续制动时长'+brief+hand
  if(braking?.source==='lightPedal')return '轻踩脚刹，未达到持续制动阈值'+brief+hand
  if(braking?.source==='briefAssist')return '辅助制动短暂介入，未达到持续制动时长'+hand
  if(braking?.source==='lightAssist')return '仅有轻微辅助制动'+hand
  if(braking?.source==='launch')return `起步 ${brakeLaunchMargin} m 内已制动，未检测到后续脚刹或辅助制动${hand}`
  if(braking?.source==='none')return '弯心前未检测到有效脚刹或辅助制动'+hand
  if(!Number.isFinite(braking?.distance))return '脚刹或辅助制动数据不足'+hand
  const launch=braking.launch?'已略去起步制动，':''
  const source=braking.source==='manual'?'手动':braking.source==='assist'?'辅助':'手动与辅助同时'
  const later=Number.isFinite(braking.manualDistance)?`，持续踩刹在${brakeLocation(braking.manualDistance,goal)}`:braking.pending?'，过弯心时刚踩下脚刹':''
  const assist=Number.isFinite(braking.assistDistance)?`，辅助制动介入在${brakeLocation(braking.assistDistance,goal)}`:''
  const again=Number.isFinite(braking.pedalAgain)?`，再次踩刹在${brakeLocation(braking.pedalAgain,goal)}`:''
  const resumed=Number.isFinite(braking.resumed)?`，短暂松刹后在${brakeLocation(braking.resumed,goal)}重新踩下`:''
  const laterTap=Number.isFinite(braking.laterTap)?`，再次短按在${brakeLocation(braking.laterTap,goal)}`:''
  const pendingAgain=Number.isFinite(braking.pendingAgain)?`，在${brakeLocation(braking.pendingAgain,goal)}再次踩刹，过弯心时仍未松开`:''
  const earlier=tap&&braking.tapDistance>braking.distance
  return `${launch}${earlier?tap+'，':''}${source}制动 · ${brakeLocation(braking.distance,goal)}${tap&&!earlier?'，'+tap:''}${later}${assist}${resumed}${again}${laterTap}${pendingAgain}${brief}${hand}`
}

function brakeLabel(braking,goal){
  const events=brakeEvents(braking,goal)
  if(!braking)return events
  const start=braking.activeAtStart?'，进入采样段时已在制动':''
  const light=braking.lightPedal?'，另有轻踩脚刹':''
  const release=Number.isFinite(braking.releaseDistance)?`，首次松开脚刹在${brakeLocation(braking.releaseDistance,goal)}`:
    braking.pedalAtApex==='held'?'，过弯心时仍踩着脚刹':braking.pedalAtApex==='uncertain'?'，弯心前松刹点未确认':''
  return events+light+start+release
}

function comparableBraking(braking){
  if(!Number.isFinite(braking?.distance)||braking.source==='both'||braking.assistDistance!=null||braking.manualDistance!=null)return false
  if(braking.launch||braking.pending||braking.briefAssist||braking.lightAssist||braking.lightPedal||braking.pedalAtApex==='uncertain')return false
  return braking.handDistance==null&&braking.tapDistance==null&&braking.pedalAgain==null&&braking.resumed==null&&braking.laterTap==null&&braking.pendingAgain==null
}

function manualReference(braking){
  return braking?.source==='manual'&&comparableBraking(braking)
}

export function practiceBrakeFeedback(braking){
  if(Number.isFinite(braking?.handDistance))return '入弯使用了手刹'
  if(!Number.isFinite(braking?.distance))return ''
  if(braking.source==='both'||braking.assistDistance!=null||braking.manualDistance!=null||braking.source==='manual'&&(braking.briefAssist||braking.lightAssist))return '脚刹与辅助制动'
  if(braking.pedalAgain!=null||braking.laterTap!=null||braking.resumed!=null||braking.pendingAgain!=null)return '弯心前再次踩刹'
  if(!comparableBraking(braking))return ''
  const source=braking.source==='manual'?'手动制动':'辅助制动'
  const distance=braking.distance<1?'不足1':Math.round(braking.distance)
  return `${source} 弯心前${distance}m`
}

function practiceIntervals(record){
  const {approachTime,departureTime,approachMid,departureMid}=record
  if(!approachMid||!departureMid)return
  const times=[approachMid.time,approachTime-approachMid.time,departureMid.time,departureTime-departureMid.time]
  if(times.every(time=>Number.isFinite(time)&&time>0))return times
}

function practiceSection(run,goal,index){
  const before=Math.round(run.lead/2),after=Math.round((run.end-goal.distance)/2)
  if(index<2?!before:!after)return
  const start=run.entry?'入弯点':'采样起点'
  const locations=[start,`弯心前 ${before} m`,'弯心',`弯心后 ${after} m`,'出弯点']
  const points=[run.start,(run.start+goal.distance)/2,goal.distance,(goal.distance+run.end)/2,run.end]
  const crosses=points[index]<goal.length&&points[index+1]>goal.length
  const short=['弯心前·前半','弯心前·后半','出弯前半段','出弯后半段'][index]
  const segment=`${locations[index]}至${locations[index+1]}${crosses?'（跨计时线）':''}`
  return {locations,points,short,segment}
}

function practicePattern(history,goal,records=practiceCount(history,goal).records){
  const {best,pattern}=history
  if(!best||records.length<3)return
  if(pattern?.first===records[0]&&pattern.best===best)return pattern.focus
  const cache=history.pattern={first:records[0],best}
  const baseline=practiceIntervals(best)
  const runs=records.filter(record=>record.intervals&&record.attempt!==best.attempt)
  if(!baseline||runs.length<3)return
  const count=runs.length,middle=Math.floor(count/2)
  const differences=baseline.map((time,index)=>runs.map(record=>splitDifference(record.intervals[index],time)).sort((first,second)=>first-second))
  const medians=differences.map(values=>(values[middle]+values[Math.floor((count-1)/2)])/2)
  const milliseconds=medians.map(changeMilliseconds)
  const largest=Math.max(...milliseconds),index=milliseconds.indexOf(largest)
  if(largest<=0||index!==milliseconds.lastIndexOf(largest))return
  const slower=differences[index].filter(value=>value>0).length
  if(slower<=count/2)return
  const section=practiceSection(goal.window,goal,index)
  if(!section)return
  cache.focus={index,source:best.attempt,baseline:baseline[index],short:section.short,segment:section.segment,count,slower,median:medians[index]}
  return cache.focus
}

function practiceFocus(run,goal,previous=run.previous){
  if(!previous)return
  const times=practiceIntervals(run),prior=practiceIntervals(previous)
  if(!times||!prior)return
  const changes=times.map((time,index)=>splitDifference(time,prior[index]))
  const milliseconds=changes.map(changeMilliseconds)
  const slowest=Math.max(...milliseconds)
  const extreme=slowest>0?slowest:Math.min(...milliseconds)
  const index=milliseconds.indexOf(extreme)
  if(!extreme||index!==milliseconds.lastIndexOf(extreme))return
  const section=practiceSection(run,goal,index)
  if(!section)return
  const {locations,points,segment,short}=section
  const speeds=record=>[record.entrySpeed,record.approachMid.speed,record.apex,record.departureMid.speed,record.exitSpeed]
  const current=speeds(run),last=speeds(previous)
  const details=[]
  for(const point of [index,index+1]){
    if(!Number.isFinite(current[point])||!Number.isFinite(last[point]))continue
    const delta=practiceDelta(current[point],last[point])
    if(delta!=='持平')details.push(`${locations[point]}车速${delta}`)
  }
  const brake=run.braking,reference=previous.braking
  if(index<2&&manualReference(brake)&&manualReference(reference)&&goal.distance-Math.max(brake.distance,reference.distance)<points[index+1]){
    const difference=brakeShift(brake.distance,reference.distance)
    if(difference)details.unshift('手动制动'+difference)
  }
  return {index,source:previous.attempt,baseline:prior[index],segment,short,change:formatChange(changes[index]),loss:extreme>0,detail:details.join('，')}
}

function practiceRetry(current,prior,previous,priority){
  const focus=previous.bestFocus??previous.focus
  if(!focus?.loss||!Number.isFinite(focus.baseline))return ''
  if(priority?.index===focus.index&&priority.source===focus.source)return ''
  const elapsed=current[focus.index],last=prior[focus.index]
  const change=splitDifference(elapsed,last)
  const difference=splitDifference(elapsed,focus.baseline)
  const status=difference<=0?'已追回全部失时':change<0?'追回 '+gapTime(-change):`较第 ${previous.attempt} 次${formatChange(change)}`
  const reference=`${focus===previous.bestFocus?'当时的整段最佳':''}第 ${focus.source} 次`
  const baseline=difference===0?`追平${reference}`:`较${reference}${formatChange(difference)}`
  return `<div>第 ${previous.attempt} 次失时最多的路段 · ${focus.segment} · 本次${status}，${baseline}。</div>`
}

function practiceIntervalRows(run,goal,previous,focus){
  const current=practiceIntervals(run),prior=practiceIntervals(previous)
  if(!current||!prior)return ''
  const points=[run.start,(run.start+goal.distance)/2,goal.distance,(run.end+goal.distance)/2,run.end]
  const labels=['弯心前 · 前半','弯心前 · 后半','弯心后 · 前半','弯心后 · 后半']
  return labels.map((label,index)=>{
    const emphasis=index===focus?.index?' style="color:var(--accent);font-weight:700"':''
    const period=run.beforeLine>0&&run.afterLine>0?points[index+1]<=goal.length?'起步段':points[index]>=goal.length?'第 2 圈':'跨计时线':''
    return `<tr${emphasis}><th scope="row">${label}${period?`<br>${period}`:''}</th><td>${practiceInterval(current[index])}</td><td>${practiceInterval(prior[index])}</td><td>${practiceTimeChange(current[index],prior[index])}</td></tr>`
  }).join('')
}

function practiceTable(label,contents){
  return `<div role="region" aria-label="${label}" tabindex="0" style="flex-basis:100%;width:100%;min-width:0;overflow-x:auto"><table style="width:100%;min-width:26em;text-align:center;line-height:1.6">${contents}</table></div>`
}

function practiceFocusReview(run,goal){
  const {focus,previous}=run
  if(!previous)return ''
  const rows=practiceIntervalRows(run,goal,previous,focus)
  if(!rows)return ''
  const title=focus?.loss?'失时最多':'用时缩短最多'
  const summary=focus?`<b>${title}</b> · ${focus.segment} · 较第 ${focus.source} 次${focus.change}`:'查看弯心前后各两段用时'
  const detail=focus?.detail?`<div>${focus.detail}。</div>`:''
  const retry=practiceRetry(practiceIntervals(run),practiceIntervals(previous),previous,run.priority)
  const table=practiceTable('弯心前后分段用时对比',`<thead><tr><th scope="col">按距离等分</th><th scope="col">本次</th><th scope="col">第 ${previous.attempt} 次</th><th scope="col">时间差</th></tr></thead><tbody>${rows}</tbody>`)
  return `<details class="race-order" style="flex-basis:100%;min-width:0;font-size:12px;line-height:1.6"><summary>${summary}</summary>${detail}${retry}${table}</details>`
}

function brakeShift(current,previous){
  const change=current-previous
  if(Math.abs(change)<1e-7)return ''
  const distance=Math.abs(change)<1?'不足 1 m':`${Math.round(Math.abs(change))} m`
  return `${change>0?'提前':'推迟'} ${distance}`
}

function brakeChange(current,previous,label){
  if(!Number.isFinite(current)||!Number.isFinite(previous))return ''
  return ` · ${label}${brakeShift(current,previous)||'位置相同'}`
}

function practiceBrakeReview(run,goal){
  const current=run.braking,last=run.previous?.braking
  let comparison=''
  if(last){
    comparison=`<br>上次有效（第 ${run.previous.attempt} 次） · ${brakeLabel(last,goal)}`
    if(current?.source===last.source&&comparableBraking(current)&&comparableBraking(last)){
      comparison+=brakeChange(current.distance,last.distance,current.source==='assist'?'本次辅助制动':'本次首次制动')
      if(manualReference(current)&&manualReference(last)){
        comparison+=brakeChange(current.releaseDistance,last.releaseDistance,'本次松刹')
        if(current.pedalAtApex==='held'&&Number.isFinite(last.releaseDistance))comparison+=' · 该次在弯心前已松刹'
        if(last.pedalAtApex==='held'&&Number.isFinite(current.releaseDistance))comparison+=' · 该次过弯心时仍在踩刹'
      }
    }else if(Number.isFinite(current?.distance)||Number.isFinite(last.distance))comparison+=' · 本组制动记录未参与刹车点对比'
  }
  return `<span class="practice-braking" style="flex-basis:100%">入弯制动 · <b>${brakeLabel(current,goal)}</b>${comparison}</span>`
}

function practiceStopDetail(stop){
  if(stop.reason==='完整数据不足')return '出弯后数据不足'
  const reason=stop.reason?`（${stop.reason}）`:''
  const last=practiceSampleLabel(stop.exit,stop.remaining)
  const status=stop.reason?`在${stop.stage}停止采样${reason}`:`未完成，最后采样阶段为${stop.stage}`
  return `${status}${last?'，'+last:''}${stop.partial?'。'+stop.partial:''}`
}

function previousStop(stop){
  if(!stop)return ''
  const skipped=stop.skipped>1?`连续 ${stop.skipped} 次未计入对比`:'未计入对比'
  return `<div style="margin-bottom:6px;font-size:13px;color:var(--muted)">上次同条件练习（第 ${stop.attempt} 次）${practiceStopDetail(stop)}，${skipped}。</div>`
}

function practiceConsistency(records,best){
  const valid=records.filter(record=>record.duration>0)
  const lines=[]
  if(sameDisplay([best?.duration,...valid.map(record=>record.duration)],true))lines.push('整段用时显示到毫秒，快慢按舍入前的用时判定。')
  if(valid.length>=3){
    const ordered=valid.slice().sort((first,second)=>first.duration-second.duration)
    const middle=Math.floor(ordered.length/2)
    const low=ordered[middle-Number(ordered.length%2===0)],high=ordered[middle]
    const median=(low.duration+high.duration)/2
    const source=low===high?`第 ${low.attempt} 次`:`第 ${low.attempt}、${high.attempt} 次的平均值`
    lines.push(`最近列表的整段中位用时 ${practiceInterval(median)}（${source}）`)
    const spread=field=>{
      const times=valid.map(record=>record[field])
      const difference=splitDifference(Math.max(...times),Math.min(...times))
      return difference?gapTime(difference):'持平'
    }
    lines.push(`列表内 ${valid.length} 次有效成绩的最快与最慢之差 · 整段 ${spread('duration')} · 弯心前 ${spread('approachTime')} · 弯心后 ${spread('departureTime')}`)
  }
  for(const [stage,count] of practiceStops(records))lines.push(`列表内有 ${count} 次在${stage}停止采样`)
  return lines.length?`<div style="margin:4px 0 6px">${lines.join('<br>')}</div>`:''
}

function practiceLowPoint(record,goal){
  const point=record.lowPoint
  if(!Number.isFinite(point)||point<goal.window.start||point>goal.window.end)return ''
  const offset=point-goal.distance
  if(Math.abs(offset)<.5)return '弯心附近'
  return `弯心${offset<0?'前':'后'} ${Math.round(Math.abs(offset))} m`
}

function practiceRetries(sim,goal){
  if(goal.key&&goal.key!==practiceKey(sim,goal,goal.window))return ''
  const history=practiceReference(sim,goal)
  if(!history||goal.attempt&&goal.attempt!==history.attempts)return ''
  const {best,valid}=history
  const {count,records}=practiceCount(history,goal)
  if(count<2)return ''
  const pattern=practicePattern(history,goal,records)
  const title=goal.attempt&&goal.attempt===history.latest?.attempt?'下次优先练':'练习重点'
  const priority=pattern?`<div style="margin-bottom:6px;font-size:13px;line-height:1.6"><b>${title} · ${pattern.segment}</b><br>参考整段最佳（第 ${pattern.source} 次）的该段用时 ${practiceInterval(pattern.baseline)}。近期另有 ${pattern.count} 次可比，其中 ${pattern.slower} 次较慢，时差中位数为慢 ${gapTime(pattern.median)}。</div>`:''
  const rows=records.map(record=>{
    const label=`第 ${record.attempt} 次`
    if(!record.duration)return `<div>${label} · 未计成绩 · ${practiceStopDetail(record)}</div>`
    const reference=record.attempt===best.attempt
    const gap=reference?'整段最佳':`较最佳${practiceTimeChange(record.duration,best.duration)}`
    let section=''
    if(pattern){
      const elapsed=record.intervals?.[pattern.index]
      const change=reference?'参考用时':`较第 ${pattern.source} 次${practiceTimeChange(elapsed,pattern.baseline)}`
      section=`<br>${pattern.short} · ${elapsed?`${practiceInterval(elapsed)}（${change}）`:'缺少分段数据，未参与比较'}`
    }
    const entry=goal.window.entry&&Number.isFinite(record.entrySpeed)?`入弯 ${practiceKmh(record.entrySpeed)} / `:''
    const point=practiceLowPoint(record,goal)
    const minimum=point?` · 最低 ${practiceKmh(record.minimum)} km/h（${point}）`:''
    const crossing=reference?best:record.attempt===history.latest.attempt?history.latest:record
    return `<div>${label} · <b>${record.timeLabel}</b> · ${gap}${section}<br>弯心前 ${practiceInterval(record.approachTime)} / 弯心后 ${practiceInterval(record.departureTime)}${practiceHistoryLine(crossing,goal)}<br>${entry}弯心 ${practiceKmh(record.apex)} / 出弯 ${practiceKmh(record.exitSpeed)} km/h${minimum}</div>`
  }).join('')
  const reference=best?`第 ${best.attempt} 次 · 整段最佳 ${best.timeLabel}`:'尚无完整成绩'
  return `${priority}<details class="race-order" style="margin-bottom:8px;font-size:13px;line-height:1.6;font-variant-numeric:tabular-nums;overflow-wrap:anywhere"><summary>同条件已结束 ${count} 次 · 有效 ${valid} 次 · 查看最近 ${records.length} 次</summary><div style="color:var(--muted)">${reference}</div>${practiceConsistency(records,best)}${rows}</details>`
}

function practiceHistoryLine(record,goal){
  if(goal.window.end===goal.length)return '<br>出弯点与计时线重合，整段位于起步段'
  if(goal.window.start===goal.length)return '<br>采样起点与计时线重合，整段位于第 2 圈'
  if(goal.window.start>goal.length)return '<br>整段位于第 2 圈'
  if(![record.beforeLine,record.afterLine].every(seconds=>Number.isFinite(seconds)&&seconds>0))return ''
  const location=goal.distance===goal.length?'弯心在计时线上':goal.distance<goal.length?'弯心在过线前':'弯心在过线后'
  const speed=Number.isFinite(record.lineSpeed)&&record.lineSpeed>0&&goal.distance!==goal.length?` · 过线 ${practiceKmh(record.lineSpeed)} km/h`:''
  return `<br>${location} · 起步段过线前 ${practiceInterval(record.beforeLine)} · 第 2 圈过线后 ${practiceInterval(record.afterLine)}${speed}`
}

function previousPractice(sim,goal,fold=false){
  const history=goal.key?null:practiceReference(sim,goal)
  if(goal.key&&goal.key!==practiceKey(sim,goal,goal.window))return ''
  const previous=goal.key?goal.reference:history?.latest
  const stop=goal.key?goal.previousStop:history?.unfinished
  const last=previousStop(stop)
  if(!previous)return last
  const best=goal.key?goal.priorBest:history.best
  const skipped=(goal.attempt!=null?goal.attempt-1:history.attempts)-previous.attempt
  const interval=skipped>0&&!stop?`，其后 ${skipped} 次未计入对比`:''
  const source=`上次有效${best===previous?'兼整段最佳':''}（第 ${previous.attempt} 次${interval}）`
  const bestTime=best===previous?'':`<br>同条件整段最佳（第 ${best.attempt} 次） · ${best.timeLabel}${practiceHistoryLine(best,goal)}`
  const focus=previous.bestFocus??previous.focus
  const sourceLabel=focus?.source===best.attempt?'最佳':''
  const loss=focus?.streak>1?`连续 ${focus.streak} 次有效练习在此失时最多 · 最近一次`:`第 ${previous.attempt} 次失时最多`
  const retry=focus?.loss?`<br>${loss} · ${focus.segment} · 较${sourceLabel}第 ${focus.source} 次${focus.change}${focus.detail?' · '+focus.detail:''}`:''
  const details=`<div class="practice-history" style="margin-bottom:8px;font-size:13px;font-variant-numeric:tabular-nums;color:var(--muted)">${source} · 弯心 ${practiceKmh(previous.apex)} km/h · 出弯 ${practiceKmh(previous.exitSpeed)} km/h · 用时 ${previous.timeLabel}${practiceHistoryLine(previous,goal)}<br>第 ${previous.attempt} 次入弯制动 · ${brakeLabel(previous.braking,goal)}${retry}${bestTime}</div>`
  if(!fold)return last+details
  return `${last}<details class="race-order"><summary>上次有效（第 ${previous.attempt} 次） · ${previous.timeLabel} · 查看记录</summary>${details}</details>`
}

function practiceComparison(run,goal){
  if(!run.complete){
    if(!run.exit||!(Number.isFinite(run.approachTime)&&run.approachTime>0))return ''
    const delta=run.approachChange&&run.reference!==run.priorBest?` · 较第 ${run.reference.attempt} 次${run.approachChange}`:''
    const best=run.approachBest?` · 较整段最佳（第 ${run.priorBest.attempt} 次）同段${run.approachBest}`:''
    return `<span style="flex-basis:100%">采样起点至弯心 <b>${formatRaceTime(run.approachTime)}</b>${best}${delta}</span>`
  }
  if(!run.exit)return '<span style="flex-basis:100%">此弯缺少出弯点，仅统计至弯心，不比较整段用时。</span>'
  if(!Number.isFinite(run.duration)||run.duration<=0)return '<span style="flex-basis:100%">本段计时不完整，未纳入对比。</span>'
  const time=`本段用时 <b>${formatRaceTime(run.duration)}</b>`
  const {previous}=run
  if(run.historyCleared)return `<span style="flex-basis:100%">${time} · 历史已清空，重新练习后再记录成绩。</span>`
  if(!run.recorded)return `<span style="flex-basis:100%">${time} · 缺少完整的对比数据，未更新练习记录。</span>`
  if(!previous)return `<span style="flex-basis:100%">${time} · 首次同条件完整通过${run.skipped?`（第 ${run.attempt} 次尝试）`:''}，已记为整段最佳。</span>
    <span>弯心前 ${formatRaceTime(run.approachTime)}</span><span>弯心后 ${formatRaceTime(run.departureTime)}</span>`
  const skipped=run.skipped?`，中间 ${run.skipped} 次未计入对比`:''
  const best=run.priorBest
  const source=run.bestDifference<0?'原整段最佳':'整段最佳'
  const result=run.bestDifference<0?'刷新整段最佳':run.bestDifference===0?'追平整段最佳':''
  const caption=`本次（第 ${run.attempt} 次）与上次有效${best===previous?`（${source}）`:''}对比${skipped}`
  const latest=practiceComparisonTable(run,goal,previous,caption)
  const status=result?`<b>${result}</b>`:''
  const {priority,priorityResult}=run
  const outcome=priorityResult?`<span style="flex-basis:100%"><b>本次重点 · ${priority.segment}</b> 用时 ${practiceInterval(priorityResult.elapsed)}，较起步前 ${priority.count} 次可比记录的中位用时${priorityResult.recent}，较第 ${priority.source} 次同段${priorityResult.change}。</span>`:''
  const review=outcome+practiceFocusReview(run,goal)+latest
  if(best===previous)return status+review
  const label=`${source}（第 ${best.attempt} 次）`
  const summary=`${status?status+' · ':''}较${label}${formatChange(run.bestDifference)}`
  const braking=manualReference(run.braking)&&manualReference(best.braking)?brakeChange(run.braking.distance,best.braking.distance,'本次手动制动')+brakeChange(run.braking.releaseDistance,best.braking.releaseDistance,'本次松刹'):''
  const detail=practiceComparisonTable(run,goal,best,`本次与${label}对比`)
  return `${review}<details class="race-order" style="flex-basis:100%;min-width:0;line-height:1.6"><summary>${summary}</summary>第 ${best.attempt} 次入弯制动 · ${brakeLabel(best.braking,goal)}${braking}${detail}</details>`
}

function practiceTimeBalance(run,previous){
  const approach=splitDifference(run.approachTime,previous.approachTime)
  const departure=splitDifference(run.departureTime,previous.departureTime)
  if(changeMilliseconds(approach)*changeMilliseconds(departure)>=0)return ''
  const total=splitDifference(run.duration,previous.duration)
  if(!total)return '弯心前后的时间得失正好抵消。'
  if(approach<0)return total<0?'弯心前取得优势，弯心后丢掉部分时间。':'弯心前取得优势，弯心后失时更多。'
  return total<0?'弯心前落后，弯心后追回失时并反超。':'弯心前落后，弯心后追回部分失时。'
}

function practiceComparisonTable(run,goal,previous,caption){
  const points=[['弯心',run.apex,previous.apex],['出弯',run.exitSpeed,previous.exitSpeed],['最低',run.minimum,previous.minimum]]
  const compareLine=goal.distance!==goal.length&&run.beforeLine>0&&run.afterLine>0&&previous.beforeLine>0&&previous.afterLine>0
  if(compareLine)points.splice(goal.distance<goal.length?1:0,0,['过线',run.lineSpeed,previous.lineSpeed])
  if(run.entry&&Number.isFinite(previous.entrySpeed))points.unshift(['入弯',run.entrySpeed,previous.entrySpeed])
  if(manualReference(run.braking)&&manualReference(previous.braking)){
    for(const [label,key] of [['踩刹时','firstSpeed'],['松刹时','releaseSpeed']]){
      const current=run.braking[key],last=previous.braking[key]
      if(Number.isFinite(current)&&Number.isFinite(last))points.push([label,current,last])
    }
  }
  const rows=points.map(([label,current,last])=>
    `<tr><th scope="row">${label}</th><td>${practiceKmh(current)}</td><td>${practiceKmh(last)}</td><td>${practiceDelta(current,last)}</td></tr>`
  ).join('')
  const durations=[['弯心前',run.approachTime,previous.approachTime],['弯心后',run.departureTime,previous.departureTime],['整段',run.duration,previous.duration]]
  const timeRow=([label,current,last])=>`<tr><th scope="row">${label}</th><td>${practiceInterval(current)}</td><td>${practiceInterval(last)}</td><td>${practiceTimeChange(current,last)}</td></tr>`
  const times=durations.map(timeRow).join('')
  const line=compareLine?`<tbody><tr><th colspan="4">同一练习段按计时线划分</th></tr>${timeRow(['起步段过线前',run.beforeLine,previous.beforeLine])}${timeRow(['第 2 圈过线后',run.afterLine,previous.afterLine])}</tbody>`:''
  const intervals=previous===run.previous?'':practiceIntervalRows(run,goal,previous)
  const breakdown=intervals?`<tbody><tr><th colspan="4">弯心前后各按距离等分</th></tr>${intervals}</tbody>`:''
  const currentPoint=practiceLowPoint(run,goal),priorPoint=practiceLowPoint(previous,goal)
  const shift=previous.lowPoint-run.lowPoint
  const pointChange=shift===0?'相同':Math.abs(shift)<1?'相差不足 1 m':`${shift>0?'提前':'推后'} ${Math.round(Math.abs(shift))} m`
  const location=currentPoint&&priorPoint?`<tbody><tr><th scope="col">位置</th><th scope="col">本次</th><th scope="col">第 ${previous.attempt} 次</th><th scope="col">位置差</th></tr><tr><th scope="row">最低速点</th><td>${currentPoint}</td><td>${priorPoint}</td><td>${pointChange}</td></tr></tbody>`:''
  const balance=practiceTimeBalance(run,previous)
  return practiceTable(`与第 ${previous.attempt} 次练习的用时及速度对比`, `
    <caption style="text-align:left;color:var(--muted)">${caption}${balance?`<br>${balance}`:''}</caption>
    <thead><tr><th scope="col">用时</th><th scope="col">本次</th><th scope="col">第 ${previous.attempt} 次</th><th scope="col">时间差</th></tr></thead>
    <tbody>${times}</tbody>${line}${breakdown}
    <tbody><tr><th scope="col">km/h</th><th scope="col">本次</th><th scope="col">第 ${previous.attempt} 次</th><th scope="col">速度差</th></tr>${rows}</tbody>${location}`)
}

function practiceReviewVisible(sim,goal){
  if(!goal||sim.lap>2)return false
  if(sim.lap===1||goal.window.end>=goal.length)return true
  const event=goal.interruptedAt??practiceRuns.get(goal)?.finishedAt
  return Number.isFinite(event)&&sim.clock>=event&&sim.clock-event<=4.5
}

function practiceLineReview(goal,run){
  if(run.end<goal.length)return run.complete&&run.exit?'出弯点位于起步段，练习用时独立统计。':''
  const end=run.exit?'出弯点':'弯心'
  const activity=run.exit?'练习计时':'弯速采样'
  if(!Number.isFinite(run.crossing))return `${end}在计时线${run.end===goal.length?'上':'后'}，${activity}将持续到${end}。`
  if(run.end===goal.length)return `${end}与计时线重合，${activity}在第 2 圈开始时结束。`
  if(run.start>=goal.length){
    const aligned=run.start===goal.length
    if(!run.complete)return `${aligned?'采样起点与计时线重合':'已进入第 2 圈'}，${practiceSampling(run,run.progress)}。`
    if(aligned)return `采样起点与计时线重合，${activity}从第 2 圈起点开始。`
    return run.exit?'练习采样区间位于第 2 圈，练习段用时单独统计。':'弯速采样区间位于第 2 圈，采样至弯心结束。'
  }
  if(!run.exit)return run.complete?'弯速采样跨过计时线，在第 2 圈弯心结束。':'第 2 圈已开始，弯速采样继续至弯心。'
  if(goal.distance===goal.length)return '弯心位于计时线上。弯心前属于起步段，弯心后用时从第 2 圈起点算起。'
  if(run.previous?.beforeLine>0&&run.previous.afterLine>0)return '过线前属于起步段，过线后从第 2 圈起点计至出弯点。'
  if(!Number.isFinite(run.startTime)||!(run.crossing>run.startTime))return '第 2 圈已开始，练习计时继续。'
  const elapsed=run.crossing-run.startTime
  const before=practiceInterval(elapsed)
  const speed=practiceKmh(run.lineSpeed)
  const previous=run.reference,best=run.priorBest
  const comparisons=[]
  if(!run.complete&&previous?.beforeLine>0){
    const source=previous===best?'上次有效兼整段最佳':'上次有效'
    comparisons.push(`较${source}（第 ${previous.attempt} 次）同段${practiceTimeChange(elapsed,previous.beforeLine)}`)
    if(previous!==best&&best?.beforeLine>0)comparisons.push(`较整段最佳（第 ${best.attempt} 次）同段${practiceTimeChange(elapsed,best.beforeLine)}`)
  }
  const delta=comparisons.length?'，'+comparisons.join('，'):''
  const after=run.complete?`第 2 圈起点至${end} ${practiceInterval(run.finishedAt-run.crossing)}。`:'第 2 圈已开始，练习计时继续。'
  return `起步段采样起点至计时线 ${before}${delta}，过线速度 ${speed} km/h。${after}`
}

function practiceInterval(seconds){
  return seconds>0&&seconds<.001?'不足 0.001 秒':formatRaceTime(seconds)
}

function practiceSpeedReview(sim,goal,run){
  const point=practiceLowPoint(run,goal)
  const start=run.entry?'入弯点':`弯心前 ${Math.round(run.lead)} m`
  const end=!run.complete?'当前位置':run.exit?'出弯点':'弯心'
  const speed=value=>practiceKmh(value)+' km/h'
  const entry=run.entry&&!run.previous&&Number.isFinite(run.entrySpeed)?`<span>入弯 <b>${speed(run.entrySpeed)}</b></span>`:''
  const apex=run.previous?'':`<span>练习弯心 <b>${speed(run.apex)}</b></span>`
  const exit=run.complete&&run.exit&&!run.previous&&Number.isFinite(run.exitSpeed)?`<span>出弯 <b>${speed(run.exitSpeed)}</b></span>`:''
  const minimum=run.previous?'':`<span>${run.complete?'最低':'截至目前最低'} <b>${speed(run.minimum)}</b>${point?`（${point}）`:''}</span>`
  const crossing=practiceLineReview(goal,run)
  const target=!run.complete&&practiceTargetInfo(sim,goal)
  const afterExit=run.historyCleared?'历史已清空，本次不会保存':run.reference?`出弯后与第 ${run.reference.attempt} 次练习对比`:run.key?'完整通过后建立整段参考':'出弯后结束采样'
  const progress=target?.exit?`距${target.crossing&&!target.line?'跨线':''}出弯点 ${target.remaining} m，${afterExit}。`:''
  return `<div class="practice-review" style="display:flex;flex-wrap:wrap;gap:3px 14px;margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums">
    ${entry}${apex}${exit}
    ${minimum}
    <span style="flex-basis:100%;color:var(--muted)">弯速统计范围为${start}至${end}。${crossing}${progress}</span>${practiceBrakeReview(run,goal)}${practiceComparison(run,goal)}</div>${run.recorded?'':previousPractice(sim,goal,!run.complete)}`
}

function displayMilliseconds(seconds){
  const scaled=seconds*1000
  const midpoint=Math.floor(scaled)+.5
  return Math.abs(scaled-midpoint)<=Number.EPSILON*scaled*8?Math.ceil(midpoint):Math.round(scaled)
}

function changeMilliseconds(change){
  return Math.abs(change)<.001?0:Math.sign(change)*displayMilliseconds(Math.abs(change))
}

function timeDifference(seconds,reference,split=false){
  const difference=seconds-reference
  const tolerance=Number.EPSILON*Math.max(1,seconds,reference)*8
  const magnitude=Math.abs(difference)
  const boundary=Math.round(magnitude*2000)/2000
  if(Math.abs(magnitude-boundary)>tolerance)return difference
  if(boundary===0)return split?0:difference
  return Math.sign(difference)*boundary
}

export function segmentChange(seconds,reference){
  if(reference==null)return ''
  return formatChange(timeDifference(seconds,reference))
}

function splitDifference(seconds,reference){
  return timeDifference(seconds,reference,true)
}

function formatChange(difference,earlier='快',later='慢',equal='持平'){
  if(!Number.isFinite(difference))return ''
  return difference===0?equal:(difference<0?earlier:later)+' '+gapTime(Math.abs(difference))
}

function practiceStart(sim){
  return sim.practiceTarget!=null&&sim.lap===1
}

function timingActive(sim){
  return sim?.settings?.race===false&&sim.started!==false&&sim.valid===true&&!sim.finished&&!practiceStart(sim)
}

function timedDeparture(sim){
  return Math.abs(sim.side)>sim.road?.width+1.3
}

function lastTimedStation(current){
  if(!current||current.changed||!(current.time>0))return ''
  const length=current.profile?.length
  const station=current.progress-(current.number-1)*length
  if(!(station>=0&&station<length))return ''
  return `最后连续采样在起点后约 ${Math.round(station)} m`
}

function currentTiming(sim){
  const current=currentSplits.get(sim)
  if(sim.valid===false&&!practiceStart(sim)&&sim.started!==false&&!sim.finished){
    const active=current?.number===sim.lap?current:null
    if(active?.profile&&!active.changed&&!sameTimingProfile(sim,active.profile))active.changed=timingChanges(active.profile,timingProfile(sim))
    if(!active?.stopped){
      const stopReason=active?.issue||(!active||active.resetSerial===sim.resetSerial?drivingIssue(sim):'')
      const stopped=active?.interruptedAt??(active?.segments.length??0)+1
      const partial=active?.partial??active?.segments
      currentSplits.set(sim,{number:sim.lap,stopped,stopReason,partial,outside:timedDeparture(sim),profile:active?.profile??timingProfile(sim),changed:active?.changed,station:lastTimedStation(active)})
    }else if(timedDeparture(sim))active.outside=true
    return
  }
  if(!current)return
  if(!current.stopped&&current.number===sim.lap&&current.resetSerial===sim.resetSerial&&timingActive(sim))return current
  currentSplits.delete(sim)
}

function splitReference(laps){
  return laps?.splitBest??null
}

function timingProfile(sim){
  const track=sim.path?.track
  return {track:track?.id,version:track?.recordId,length:track?.length,car:sim.car?.id,conditions:practiceConditions(sim.settings,sim.fuel,sim.car)}
}

function sameTimingProfile(sim,profile){
  const track=sim.path?.track
  return profile.track===track?.id&&profile.version===track?.recordId&&profile.length===track?.length&&profile.car===sim.car?.id&&profile.conditions===practiceConditions(sim.settings,sim.fuel,sim.car)
}

function timingChanges(before,after){
  const changes=[]
  if(before.track!==after.track||before.version!==after.version||before.length!==after.length)changes.push('赛道更换')
  if(before.car!==after.car)changes.push('车辆更换')
  const start=drivingConditions(before.conditions&31)
  drivingConditions(after.conditions&31).forEach((label,index)=>{
    if(label!==start[index])changes.push(`${start[index]}→${label}`)
  })
  if((before.conditions^after.conditions)&32)changes.push(after.conditions&32?'燃油消耗开':'燃油消耗关')
  if((before.conditions^after.conditions)&64)changes.push(after.conditions&64?'发动机冷却开':'发动机冷却关')
  return changes.join('、')||'计时条件变化'
}

function timingView(sim){
  const current=currentTiming(sim)
  if(!current||!current.changed&&sameTimingProfile(sim,current.profile))return current
  const changed=current.changed||timingChanges(current.profile,timingProfile(sim))
  if(current.issue)return current.changed?current:{...current,changed}
  return {...current,changed,issue:'计时条件已改变',interruptedAt:current.segments.length+1,partial:current.segments,segments:[]}
}

function timingHistoryFor(sim){
  const laps=timedLaps.get(sim)
  if(!laps||sameTimingProfile(sim,laps.profile))return laps
  return laps.profiles.find(record=>sameTimingProfile(sim,record.profile))
}

export function beginTimedSession(sim,personalBest){
  if(sim?.settings?.race!==false)return
  const time=Number.isFinite(personalBest)&&personalBest>0?personalBest:undefined
  timedSessions.set(sim,{profile:timingProfile(sim),time})
}

export function openingBest(sim){
  const opening=timedSessions.get(sim)
  if(opening&&sameTimingProfile(sim,opening.profile))return opening.time
}

export function changedSinceOpening(sim){
  const opening=timedSessions.get(sim)
  return !!opening&&!sameTimingProfile(sim,opening.profile)
}

export function restoredOpening(sim){
  if(!timedSessions.has(sim)||changedSinceOpening(sim))return false
  return returnedToOpening(sim)
}

function returnedToOpening(sim){
  const current=currentSplits.get(sim)
  if(current?.number===sim.lap&&(current.changed||current.profile&&!sameTimingProfile(sim,current.profile)))return true
  const prior=timedLaps.get(sim)
  return prior?.completed===sim.lap-1&&(!!prior.mixed||!sameTimingProfile(sim,prior.profile))
}

function personalReview(sim,laps){
  const opening=openingBest(sim)
  if(!opening)return ''
  const record=`出发前个人最佳 ${formatRaceTime(opening)}`
  const best=laps?.best,reference=splitReference(laps)
  const comparison=best?` · 本场最快有效圈（第 ${best.number} 圈）${best.time===opening?'追平该成绩':segmentChange(best.time,opening)}`:''
  const source=reference?`分段采用本场第 ${reference.number} 圈`:'完整有效圈后建立分段参考'
  const latest=laps?.latest
  const recent=latest&&best!==latest?`第 ${latest.number} 圈较出发前个人最佳${segmentChange(latest.time,opening)}。`:''
  return `<span style="flex-basis:100%">${record}${comparison}。${recent}存档仅含整圈用时，${source}。</span>`
}

function splitRestart(reference){
  return reference?`下圈沿用第 ${reference.number} 圈分段参考。`:'下圈重新采集三段用时。'
}

export function timedReferenceNumber(sim){
  return splitReference(timingHistoryFor(sim))?.number
}

export function timedFocusEntry(sim,next,includeCurrent=false){
  if(!next||!timingActive(sim))return 0
  return focusEntryFor(timingHistoryFor(sim)?.focus,next,includeCurrent)
}

function focusEntryFor(focus,next,includeCurrent){
  if(includeCurrent&&focus?.index===next-1)return next
  return focus?.index===next?next+1:0
}

export function timedMapInfo(sim){
  const active=timingActive(sim)
  const current=active?timingView(sim):null
  const next=active?nextSplitFor(current):0
  const interrupted=next?'':active?interruptionFor(current):timedInterruption(sim)
  const session=timedSessions.get(sim)
  const different=!!session&&!sameTimingProfile(sim,session.profile)
  const restored=!!session&&!different&&returnedToOpening(sim)
  const opening=different?undefined:session?.time
  const history=next||interrupted?timingHistoryFor(sim):null
  const reference=splitReference(history)?.number
  const focusEntry=next?focusEntryFor(history?.focus,next,true):0
  const checkpoint=next>1?current.checkpoint||'':''
  const result={next,interrupted,opening,different,restored,reference,focusEntry,checkpoint,stopDescription:'',returnPoint:0}
  if(interrupted){
    const stopped=current??timingView(sim)??currentSplits.get(sim)
    result.returnPoint=returnPointFor(sim,stopped,true)
    result.stopDescription=stopDescriptionFor(sim,interrupted,true,stopped,result.returnPoint)
  }
  return result
}

export function timedCheckpoint(sim){
  const current=currentSplits.get(sim)
  if(!current?.checkpoint||current.stopped||current.issue||current.changed||current.number!==sim.lap||current.resetSerial!==sim.resetSerial||!timingActive(sim)||!sameTimingProfile(sim,current.profile))return ''
  return current.checkpoint
}

export function timedInterruption(sim){
  if(sim?.settings?.race!==false||sim.finished||practiceStart(sim))return ''
  if(sim.valid===false)return resetThisLap(sim,timedLaps.get(sim))?'已复位':'本圈无效'
  return interruptionFor(timingView(sim))
}

function interruptionFor(current){
  if(current?.changed||current?.issue==='计时条件已改变')return '计时条件已改变'
  return current?.issue?'分段中断':''
}

function stoppedSample(sim,current){
  if(current?.number!==sim.lap||!(current?.issue||current?.stopped)||!current.profile||current.changed||!sameTimingProfile(sim,current.profile))return
  return {station:current.station??lastTimedStation(current),partial:current.partial}
}

export function timedStopDescription(sim,interruption=timedInterruption(sim),includeSample=false){
  if(!interruption)return ''
  const current=timingView(sim)??currentSplits.get(sim)
  return stopDescriptionFor(sim,interruption,includeSample,current,returnPointFor(sim,current,true))
}

function stopDescriptionFor(sim,interruption,includeSample,current,returned){
  const segment=current?.stopped??current?.interruptedAt
  const reason=current?.stopReason||current?.issue
  const stage=segment?`第 ${segment} 段`:''
  const changed=interruption==='计时条件已改变'
  const detail=current?.changed?`，首次变化为${current.changed}`:''
  const cause=reason?`（${reason}${reason==='计时条件已改变'?detail:''}）`:''
  const laterChange=detail&&reason!=='计时条件已改变'?`此后计时条件已改变${detail}，`:''
  const outside=current?.outside&&reason!=='车辆偏出赛道'?'偏出赛道，':''
  const resets=interruption==='已复位'?timedResetCount(sim,timedLaps.get(sim)):0
  const reset=resets>1?`已复位 ${resets} 次，`:resets?'已复位，':''
  const restored=changed&&restoredOpening(sim)?'已恢复发车条件，':''
  const status=sim.valid===false?`${outside}${reset}本圈无效`:changed?`${restored}整圈计时继续，本圈不参与同条件对比`:'整圈计时继续'
  const reminder=returned?`，再过分段 ${returned} 不恢复采样`:''
  const sample=includeSample&&stoppedSample(sim,current)
  const position=sample?.station?`，${sample.station}`:''
  const times=sample?.partial?.length?`，${partialTimes(sample.partial)}，仅供复盘`:''
  return `${stage}停止分段对比${cause}，${laterChange}${status}${reminder}${position}${times}`
}

function cumulativeChange(current,best){
  const count=current.segments.length
  if(!best||!count)return ''
  const elapsed=best.segments.slice(0,count).reduce((total,seconds)=>total+seconds,0)
  return '累计'+formatChange(splitDifference(current.elapsed,elapsed),'领先','落后')
}

function splitStation(lap,length,segment){
  return segment===3?lap*length:(lap-1)*length+length*segment/3
}

function focusCutoff(sim,laps){
  const latest=laps.lastComplete.number
  return latest<sim.lap-1?`截至第 ${latest} 圈，`:''
}

export function timedPracticeSection(sim){
  if(sim?.settings?.race!==false)return null
  const laps=timingHistoryFor(sim),focus=laps?.focus,length=sim.path?.track?.length
  if(!focus||!Number.isFinite(length)||length<=0)return null
  const segment=focus.index+1
  const cutoff=focusCutoff(sim,laps)
  const reason=`第 ${segment} 段 · ${cutoff}同条件下最近 ${focus.count} 个可比圈较第 ${focus.reference} 圈该段慢 ${gapTime(focus.median/1000)}（中位数）`
  return {segment,start:splitStation(1,length,segment-1),end:splitStation(1,length,segment),reason}
}

export function timedReturnPoint(sim,includeFollowing=false){
  const current=timingView(sim)??currentSplits.get(sim)
  return returnPointFor(sim,current,includeFollowing)
}

function returnPointFor(sim,current,includeFollowing){
  const length=sim.path?.track?.length
  if(current?.number!==sim.lap||!(length>0)||!Number.isFinite(sim.progress)||repeatedStarts(sim,length))return 0
  const stopped=current.stopped??current.interruptedAt??current.segments.length+1
  for(let segment=1;segment<stopped;segment++){
    if(sim.progress<splitStation(sim.lap,length,segment))return includeFollowing&&segment===1&&stopped===3?'1、2':segment
  }
  return 0
}

export function timedSplitDistance(sim,length,segment){
  if(!timingActive(sim)||!Number.isInteger(segment)||segment<1||segment>3||!Number.isFinite(length)||length<=0)return Infinity
  return splitStation(sim.lap,length,segment)-sim.progress
}

export function repeatedTimingLine(sim,length,next){
  if(!next||!Number.isFinite(length)||length<=0)return false
  if(next===1)return repeatedStarts(sim,length)>0
  return sim.progress<splitStation(sim.lap,length,next-1)
}

export function repeatedStarts(sim,length=sim?.path?.track?.length){
  if(sim?.finished||sim?.started===false||!Number.isSafeInteger(sim?.lap)||sim.lap<1||!Number.isFinite(length)||length<=0||!Number.isFinite(sim.progress))return 0
  const behind=(sim.lap-1)*length-sim.progress
  const tolerance=Number.EPSILON*length*Math.max(sim.lap,8)
  return behind>tolerance?Math.ceil((behind-tolerance)/length):0
}

export function returnLineNotice(count){
  return count>1?`接下来 ${count} 次通过起点均不换圈`:count?'再次通过起点不会换圈':''
}

function advanceSplits(current,length,progress,time){
  if(time<=current.time)return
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
  return nextSplitFor(timingView(sim))
}

function nextSplitFor(current){
  if(current?.issue)return 0
  return current?current.segments.length+1:1
}

function splitIssue(sim,current,progress,time){
  if(current.changed)return '计时条件已改变'
  const reason=drivingIssue(sim)
  if(reason)return reason
  const elapsed=time-current.time
  const travel=progress-current.progress
  if(!Number.isFinite(elapsed)||!Number.isFinite(travel)||elapsed<0||!elapsed&&Math.abs(travel)>1e-6)return '计时采样中断'
  current.furthest=Math.max(current.furthest??current.progress,progress)
  if(travel<-.01||current.furthest-progress>.1)return '车辆倒行'
  const velocity=Math.hypot(sim.speed,sim.lat??0)
  if(Number.isFinite(velocity)&&Number.isFinite(sim.clock)){
    if(elapsed>1/120+1e-7||travel>Math.max(velocity,current.velocity??velocity)*elapsed*2+.1)return '计时采样中断'
    current.velocity=velocity
  }
  return ''
}

function startSplits(sim,length){
  const number=sim.lap
  const current={number,profile:timingProfile(sim),resetSerial:sim.resetSerial,progress:(number-1)*length,time:0,elapsed:0,segments:[]}
  const laps=missingTimedLaps.get(sim)??timedLaps.get(sim)
  if(number===1&&sim.started===true&&Number.isFinite(sim.clock))current.clock=0
  if(laps?.completed===number-1){
    current.clock=laps.crossing
    current.velocity=laps.velocity
    if(laps.resetSerial!==sim.resetSerial)current.issue='车辆已复位'
  }
  currentSplits.set(sim,current)
  return current
}

export function recordTimeSplit(sim,pedal){
  if(sim?.settings?.race!==false)return ''
  const {lap,progress,time}=sim
  const practice=sim.started!==false&&!sim.finished&&sim.practiceTarget!=null&&lap<=2
  if(!timingActive(sim)){
    currentTiming(sim)
    if(practice)recordPracticeSpeed(sim,pedal)
    return ''
  }
  const length=sim.path?.track?.length
  if(!Number.isFinite(length)||length<=0||!Number.isSafeInteger(lap)||lap<1)return ''
  const active=currentTiming(sim)
  const current=active??startSplits(sim,length)
  const newlyChanged=!current.changed&&!sameTimingProfile(sim,current.profile)
  if(newlyChanged)current.changed=timingChanges(current.profile,timingProfile(sim))
  if(active?.issue){
    if(practice)recordPracticeSpeed(sim,pedal)
    return newlyChanged?'分段停采后计时条件已改变，本圈不参与同条件对比':''
  }
  const clockGap=sim.clock-current.clock-(time-current.time)
  const discontinuity=current.clock!=null&&(!Number.isFinite(clockGap)||Math.abs(clockGap)>1e-7)
  const issue=current.issue||(discontinuity?'计时采样中断':splitIssue(sim,current,progress,time))
  if(issue){
    current.issue=issue
    current.interruptedAt=current.segments.length+1
    current.partial=current.segments
    current.segments=[]
    if(practice)recordPracticeSpeed(sim,pedal)
    return `第 ${current.interruptedAt} 段${issue}，停止分段对比，整圈计时继续${current.changed?'，本圈不参与同条件对比':''}`
  }
  if(practice)recordPracticeSpeed(sim,pedal)
  const before=current.segments.length
  advanceSplits(current,length,progress,time)
  if(Number.isFinite(sim.clock))current.clock=sim.clock
  if(before===current.segments.length)return ''
  const index=current.segments.length-1,seconds=current.segments[index]
  const history=timingHistoryFor(sim)
  const best=splitReference(history)
  const result=`第 ${index+1} 段 ${formatRaceTime(seconds)}`
  if(!best){
    current.checkpoint=index===1?`前两段用时 ${formatRaceTime(current.elapsed)}`:result
    if(index===1&&(history?.best||openingBest(sim)))return result+finalSplitTarget(sim,history,current.elapsed)
    return `${result} · ${openingBest(sim)?'历史最佳仅含整圈用时，完整有效圈后建立分段参考':'三段齐全且整圈有效后建立参考'}`
  }
  const focus=history.focus
  const guidance=focus?.index===index?focusResult(focus,seconds):focus?.index===index+1?focusTarget(focus):''
  const segment=index===1?` · 单段${formatChange(splitDifference(seconds,best.segments[index]))}`:''
  const cumulative=cumulativeChange(current,best)
  current.checkpoint=`过分段 ${index+1} 时${cumulative}`
  const target=index===1&&!guidance?finalSplitTarget(sim,history,current.elapsed):''
  return `${result}${segment} · 较分段参考第 ${best.number} 圈${cumulative}${guidance}${target}`
}

function completeSplits(sim,number,remaining,dt){
  const current=currentSplits.get(sim)
  if(!current||current.number>number)return {}
  currentSplits.delete(sim)
  if(!sim.lastValid||current.number!==number)return {}
  if(current.stopped)return {issue:current.stopReason||'计时采样中断'}
  if(current.issue)return {issue:current.issue}
  if(current.resetSerial!==sim.resetSerial)return {issue:'车辆已复位'}
  if(!sameTimingProfile(sim,current.profile))return {issue:'计时条件已改变'}
  const length=sim.path?.track?.length
  if(!Number.isFinite(length)||length<=0)return {issue:'计时采样中断'}
  const issue=splitIssue(sim,current,number*length,sim.last)
  if(issue)return {issue}
  const lastStep=dt-remaining
  if(dt!=null||remaining!=null){
    if(!Number.isFinite(lastStep)||!Number.isFinite(remaining)||remaining<0||lastStep<=0||Math.abs(sim.last-current.time-lastStep)>=1e-7)return {issue:'计时采样中断'}
    const clockGap=sim.clock-current.clock-dt
    if(current.clock!=null&&(!Number.isFinite(clockGap)||Math.abs(clockGap)>1e-7))return {issue:'计时采样中断'}
    advanceSplits(current,length,number*length,sim.last)
  }
  if(current.segments.length!==2||sim.last<=current.elapsed)return {issue:'计时采样中断'}
  return {segments:[...current.segments,sim.last-current.elapsed]}
}

function crossingDistances(sim,remaining,dt,line){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length||!Number.isFinite(remaining)||remaining<0)return
  if(remaining>0&&(!Number.isFinite(dt)||dt<=0||remaining>dt))return
  const fraction=remaining?remaining/dt:0
  return sim.rivals.map(rival=>{
    if(!rival||!Number.isFinite(rival.distance))return
    const {distance,previousDistance}=rival
    if(!Number.isFinite(previousDistance))return fraction?undefined:distance
    if(previousDistance<line&&distance>=line&&rivalCrossingTime(rival,line,dt,sim.clock)===sim.clock-remaining)return line
    if(!fraction)return distance
    return distance+(previousDistance-distance)*fraction
  })
}

export function recordRaceLeader(sim,startProgress,dt){
  if(!sim?.settings?.race||sim.started===false||!Array.isArray(sim.rivals))return
  if(sim.valid===false&&Math.abs(sim.side)>sim.road?.width+1.3)raceDepartures.set(sim,sim.lap)
  if(sim.lap===eventLaps(sim)&&sim.progress>=eventLaps(sim)*sim.path?.track?.length-35&&!sim.finished){
    let approach=finishApproaches.get(sim)
    if(!approach){
      approach={sides:[]}
      finishApproaches.set(sim,approach)
    }
    approach.serial=sim.resetSerial
    approach.clock=sim.clock
    approach.side=sim.side
    approach.yaw=sim.yaw
    for(let index=0;index<sim.rivals.length;index++)approach.sides[index]=sim.rivals[index]?.side
  }
  if(sim.clock>0&&sim.clock<=dt+1e-9&&Number.isFinite(startProgress)&&sim.rivals.length)startingOrder(sim,startProgress)
  recordRaceIntervals(sim,startProgress,dt)
  recordRivalCrossings(sim,dt,sim.clock)
  if(raceLeaders.has(sim))return
  for(const rival of sim.rivals){
    if(rival?.finished)return captureRaceLeader(sim,startProgress,dt,0)
  }
}

function startingOrder(sim,progress){
  const grid=startingPositions.get(sim)
  if(grid?.position||!grid&&!Number.isFinite(progress))return grid
  if(grid&&(sim.clock!==grid.clock||sim.resetSerial!==grid.serial||grid.slots.length!==sim.rivals?.length))return grid
  const slots=grid?.slots??Array.from(sim.rivals,rival=>({rival,distance:rival?.distance}))
  const line=grid?.line??progress
  const ahead=[]
  let unknown=0
  for(const [index,slot] of slots.entries()){
    const rival=sim.rivals[index]
    if(slot.rival&&slot.rival!==rival)return grid
    if(!Number.isFinite(slot.start)&&Number.isFinite(rival?.previousDistance)&&sameFinishStep(rival,slot)){
      slot.rival=rival
      slot.start=rival.previousDistance
    }
    if(!Number.isFinite(slot.start))unknown++
    else if(slot.start>line)ahead.push(index+1)
  }
  const order=unknown?{slots,line,clock:sim.clock,serial:sim.resetSerial,estimate:possibleRank(ahead.length+1,unknown,slots.length+1,true)}:{position:ahead.length+1,ahead}
  startingPositions.set(sim,order)
  return order
}

function rivalCrossingTime(rival,line,dt,clock){
  return clock-dt*((rival.distance-line)/(rival.distance-rival.previousDistance))
}

function recordRivalCrossings(sim,dt,clock,updates){
  const length=sim.path?.track?.length
  if(!(length>0&&dt>0&&clock>=dt)||!Number.isFinite(length)||!Number.isFinite(clock)||!Array.isArray(sim.rivals))return
  for(const rival of updates?.keys()??sim.rivals){
    if(!Number.isFinite(rival?.previousDistance)||!Number.isFinite(rival.distance)||rival.distance<=rival.previousDistance||rival.distance<length||rival.distance>=eventLaps(sim)*length)continue
    const number=Math.floor(rival.distance/length)
    if(number<1||number>=eventLaps(sim)||!Number.isInteger(number))continue
    const line=number*length
    if(rival.previousDistance>=line||rival.previousDistance<(number-1)*length)continue
    const elapsed=rivalCrossingTime(rival,line,dt,clock)
    if(!(elapsed>0&&elapsed<=clock))continue
    const driver=updates?.get(rival)??rival
    let records=rivalCrossings.get(driver)
    if(records?.sim!==sim){
      records={sim,times:[],steps:[],repeated:[]}
      rivalCrossings.set(driver,records)
    }
    const slot=number-1
    if(records.times[slot]==null){
      records.times[slot]=elapsed
      records.steps[slot]=clock
    }else if(clock>records.steps[slot]&&elapsed>records.times[slot])records.repeated[slot]??=elapsed
  }
}

function captureRaceLeader(sim,startProgress,dt,remaining,snapshot){
  const length=sim.path?.track?.length,end=sim.clock+remaining
  const rivals=snapshot?.paths??sim.rivals
  const progress=snapshot?.progress??sim.progress
  if(!(length>0)||!Number.isFinite(length*eventLaps(sim))||!Number.isFinite(end)||!(dt>0)||!Number.isFinite(dt)||remaining<0||remaining>dt)return
  let time=sim.finished?sim.clock:Infinity,driver=0
  for(let index=0;index<rivals.length;index++){
    const rival=rivals[index]
    if(typeof rival?.finished!=='boolean')return
    if(!rival.finished)continue
    if(!finishTimeKnown(rival,end))return
    if(rival.finishTime<time){time=rival.finishTime;driver=index+1}
  }
  const elapsed=end-time
  if(!Number.isFinite(elapsed)||elapsed<0||elapsed>dt+Number.EPSILON*end*8)return
  const offset=Math.min(dt,elapsed)
  const distances=crossingDistances({rivals},offset,dt)
  if(!distances)return
  const line=eventLaps(sim)*length
  const player=sim.finished&&sim.clock===time?line:offset===0?progress:progress+(startProgress-progress)*offset/dt
  const gaps=[player,...distances].map((distance,index)=>{
    if(index===driver||index&&rivals[index-1].finished&&rivals[index-1].finishTime===time)return 0
    if(Number.isFinite(distance)&&distance<line)return lapDistance(line-distance,length)
  })
  const previous=raceLeaders.get(sim)
  if(!previous)raceLeaders.set(sim,{driver,time,gaps})
  else if(previous.driver===driver&&previous.time===time)gaps.forEach((gap,index)=>previous.gaps[index]??=gap)
}

function aheadAtLine(rival,line,remaining,dt,clock){
  if(rival.finished)return true
  const {distance,previousDistance}=rival
  if(!Number.isFinite(previousDistance)||previousDistance===distance)return distance>line
  if(previousDistance<=line&&distance<=line)return false
  if(previousDistance>line&&distance>line)return true
  if(previousDistance<line&&distance>=line&&Number.isFinite(clock))return rivalCrossingTime(rival,line,dt,clock)<clock-remaining
  const afterCrossing=dt*((distance-line)/(distance-previousDistance))
  return distance>previousDistance?afterCrossing>remaining:afterCrossing<remaining
}

function positionAtLine(sim,line,remaining,dt,ahead){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length)return {position:null}
  const interpolate=Number.isFinite(line)&&line>0&&Number.isFinite(dt)&&dt>0&&Number.isFinite(remaining)&&remaining>=0&&remaining<=dt
  const missingDrivers=[]
  for(const [index,rival] of sim.rivals.entries()){
    const incomplete=typeof rival?.finished!=='boolean'
    if(incomplete||!rival.finished&&(!Number.isFinite(rival.distance)||interpolate&&remaining>0&&!Number.isFinite(rival.previousDistance))){
      missingDrivers.push(index+1)
      continue
    }
    if(interpolate&&aheadAtLine(rival,line,remaining,dt,sim.clock))ahead.push(index+1)
  }
  if(missingDrivers.length)return {position:null,missingDrivers,estimate:interpolate?possibleRank(ahead.length+1,missingDrivers.length,sim.rivals.length+1,true):''}
  if(interpolate)return {position:ahead.length+1}
  const current=sim.racePosition
  return {position:Number.isSafeInteger(current)&&current>=1&&current<=sim.rivals.length+1?current:null}
}

function finishersAtLine(sim,crossing){
  if(sim.finished||!(crossing>0)||!Number.isFinite(crossing)||!Array.isArray(sim.rivals))return
  let count=0,first=Infinity,unknown=0
  const leaders=[]
  const missingTimes=[]
  for(const [index,rival] of sim.rivals.entries()){
    if(rival?.finished===false)continue
    if(rival?.finished!==true||!finishTimeKnown(rival,sim.clock)){
      if(rival?.finished===true)missingTimes.push(index+1)
      else unknown++
      continue
    }
    if(rival.finishTime>crossing)continue
    count++
    if(rival.finishTime<first){first=rival.finishTime;leaders.length=0}
    if(rival.finishTime===first)leaders.push(index+1)
  }
  if(count||missingTimes.length)return {count,elapsed:count?timeDifference(crossing,first):null,leaders,uncertain:unknown>0||missingTimes.length>0,missingTimes}
}

function crossingSnapshot(rival,prior){
  if(!rival)return
  const finished=typeof prior?.finished==='boolean'?prior.finished:rival.finished
  const finishTime=finished===true?rival.finishTime:undefined
  const distance=Number.isFinite(prior?.distance)?prior.distance:rival.distance
  const previousDistance=Number.isFinite(prior?.previousDistance)?prior.previousDistance:rival.previousDistance
  return {finished,finishTime,distance,previousDistance}
}

function confirmCrossingOrder(sim,lap){
  const pending=lap?.pendingOrder
  if(!pending||sim.finished||pending.lap!==sim.lap||pending.clock!==sim.clock||lap.serial!==sim.resetSerial||pending.length!==sim.path?.track?.length)return
  if(sim.rivals?.length!==pending.drivers.length||pending.drivers.some((rival,index)=>rival&&rival!==sim.rivals[index]))return
  const {remaining,dt,line,rivals}=pending
  const missingTimes=lap.leaderFinished?.missingTimes??[]
  let timingUpdated=false
  for(const driver of missingTimes){
    const rival=sim.rivals[driver-1]
    if(rival?.finished!==true||!finishTimeKnown(rival,sim.clock))continue
    rivals[driver-1].finishTime=rival.finishTime
    timingUpdated=true
  }
  if(timingUpdated)lap.leaderFinished=finishersAtLine({rivals,clock:sim.clock},lap.crossing)
  if(!lap.missingDrivers){
    if(!lap.leaderFinished?.missingTimes.length)delete lap.pendingOrder
    return
  }
  const ahead=[]
  for(const driver of lap.missingDrivers){
    const index=driver-1
    const rival=sim.rivals[index]
    if(!rival||!sameFinishStep(rival,rivals[index]))continue
    pending.drivers[index]=rival
    rivals[index]=crossingSnapshot(rival,rivals[index])
  }
  const snapshot={rivals,clock:sim.clock}
  const {position,estimate,missingDrivers}=positionAtLine(snapshot,line,remaining,dt,ahead)
  if(missingDrivers?.length===lap.missingDrivers.length){
    lap.leaderFinished=finishersAtLine(snapshot,lap.crossing)
    return
  }
  const distances=crossingDistances(snapshot,remaining,dt,line)
  const updated=new Map()
  for(const driver of lap.missingDrivers){
    if(missingDrivers?.includes(driver))continue
    lap.distances[driver-1]=distances[driver-1]
    updated.set(rivals[driver-1],sim.rivals[driver-1])
  }
  lap.missingDrivers=missingDrivers
  lap.estimate=estimate
  lap.leaderFinished=finishersAtLine(snapshot,lap.crossing)
  recordRivalCrossings(sim,dt,sim.clock,updated)
  if(!position)return
  lap.position=position
  lap.ahead=ahead
  lap.net=positionDelta(lap.prior,position)
  lap.exchange=pending.previous?positionExchange(pending.previous,ahead):''
  if(!lap.leaderFinished?.missingTimes.length)delete lap.pendingOrder
}

function timedResetCount(sim,laps,number=sim.lap){
  const known=sim.driverResetLap===number?1:0
  const missing=missingTimedLaps.get(sim)
  if(missing?.completed===number-1)laps=missing
  if(number!==(laps?.completed??0)+1)return known
  const serial=laps?.resetSerial??(sim.practiceTarget!=null?sim.practiceStartSerial:1)
  return Number.isSafeInteger(serial)&&Number.isSafeInteger(sim.resetSerial)?Math.max(known,sim.resetSerial-serial):known
}

function resetThisLap(sim,laps){
  return timedResetCount(sim,laps)>0
}

function recordSplitOmission(laps,status,stopped,reason,partial,time){
  const omissions=laps.omissions??=[]
  const entry={number:laps.completed,status,stopped,reason,partial,time,station:laps.station}
  omissions.unshift(entry)
  if(omissions.length>5)omissions.pop()
  return entry
}

function rememberMissingLap(sim,number,remaining,dt){
  const previous=missingTimedLaps.get(sim)
  if(timedLaps.get(sim)?.completed>=number||previous?.completed>=number)return
  const current=currentSplits.get(sim)
  const sampled=current?.number===number&&current.profile
  const changed=sampled&&(current.changed||!sameTimingProfile(sim,current.profile)&&timingChanges(current.profile,timingProfile(sim)))
  const stopped=sampled?current.stopped??current.interruptedAt??current.segments.length+1:undefined
  const partial=sampled&&!changed?current.partial??current.segments:undefined
  const station=sampled&&!changed?current.station??lastTimedStation(current):''
  const reason=sampled?current.stopReason||current.issue:''
  const entry={number,status:'缺少完整圈速记录',stopped,partial,station,reason,firstChange:changed}
  const crossing=Number.isFinite(remaining)&&remaining>=0&&remaining<=dt?sim.clock-remaining:undefined
  const history=previous&&sameTimingProfile(sim,previous.profile)?[previous.entry,...previous.history].slice(0,4):[]
  missingTimedLaps.set(sim,{completed:number,entry,history,crossing,profile:timingProfile(sim),resetSerial:sim.resetSerial})
}

function recordTimedLap(sim,number,remaining,dt,startProgress){
  const prior=timedLaps.get(sim)
  const missing=missingTimedLaps.get(sim)
  if(missing?.completed>number)return
  const pending=missing?.completed===number?missing:null
  if(pending&&(!sameTimingProfile(sim,pending.profile)||pending.crossing!=null&&pending.crossing!==sim.clock-remaining))return
  if(prior?.completed>=number){
    const last=prior.omissions?.[0]
    if(prior.completed===number&&prior.invalid&&last?.number===number&&last.time==null&&sim.lastValid===false&&completeLapRecord(sim)&&prior.crossing===sim.clock-remaining)last.time=sim.last
    return
  }
  let laps=timingHistoryFor(sim)
  if(laps!==prior||!laps){
    if(!laps){
      const profiles=prior?.profiles??[]
      laps={completed:0,profile:timingProfile(sim),profiles,invalidSinceValid:0,resetsSinceValid:0}
      profiles.push(laps)
    }
    laps.invalid=0
    laps.resets=0
    timedLaps.set(sim,laps)
  }
  const previousNumber=prior?.completed??(sim.practiceTarget!=null?1:0)
  if((!prior||laps===prior)&&number>previousNumber+1){
    const start=Math.max(previousNumber+1,number-5)
    const omissions=laps.omissions??=[]
    const entries=missing&&sameTimingProfile(sim,missing.profile)?[missing.entry,...missing.history]:[]
    for(let skipped=start;skipped<number;skipped++)omissions.unshift(entries.find(entry=>entry.number===skipped)??{number:skipped,status:'缺少完整圈速记录'})
    if(omissions.length>5)omissions.length=5
    laps.invalid=0
    laps.resets=0
  }
  const resetCount=timedResetCount(sim,prior,number)
  if(missing?.completed<=number)missingTimedLaps.delete(sim)
  const reset=resetCount>0
  const returning=!!laps.latest&&(prior!==laps||!!laps.awaitingReturn)
  if(returning)laps.awaitingReturn=true
  laps.completed=number
  laps.resetSerial=sim.resetSerial
  laps.crossing=Number.isFinite(sim.clock)&&Number.isFinite(remaining)&&remaining>=0&&remaining<=dt?sim.clock-remaining:undefined
  const velocity=Math.hypot(sim.speed,sim.lat??0)
  laps.velocity=Number.isFinite(velocity)?velocity:undefined
  if(sim.practiceTarget!=null&&number===1){
    laps.practiceResets=resetCount
    const goal=practiceGoal(sim)
    const run=goal&&practiceRuns.get(goal)
    if(run&&!goal.interrupted&&!run.complete&&run.crossing==null){
      run.crossingPending=true
      notePracticeStop(run)
      goal.pendingLine={serial:sim.resetSerial,clock:sim.clock,progress:sim.progress,start:startProgress,dt,time:laps.crossing,timed:dt!=null||remaining!=null}
    }
    return
  }
  const current=currentSplits.get(sim)
  const saved=current?.number!==number?pending?.entry:null
  const {segments,issue}=saved?{issue:saved.reason||'计时采样中断'}:completeSplits(sim,number,remaining,dt)
  const stopped=current?.number===number?current.stopped??current.interruptedAt??current.segments.length+1:saved?.stopped
  const sampled=current?.number===number&&current.profile
  const changed=saved?.firstChange||sampled&&(current.changed||!sameTimingProfile(sim,current.profile)&&timingChanges(current.profile,timingProfile(sim)))
  const partial=!segments&&!changed&&stopped>1?saved?saved.partial:current.partial??current.segments:undefined
  laps.station=stopped&&!segments&&!changed?saved?saved.station:current.station??lastTimedStation(current):''
  laps.mixed=sim.lastValid&&changed?recordSplitOmission(laps,'计时条件已改变',stopped,issue==='计时条件已改变'?'':issue,undefined,sim.last):null
  if(laps.mixed){
    laps.mixed.firstChange=changed
    laps.awaitingReturn=!!laps.latest
    laps.invalid=0
    laps.resets=0
    laps.partial=partial
    return
  }
  if(!sim.lastValid){
    laps.invalid++
    laps.invalidSinceValid++
    if(reset){
      laps.resets++
      laps.resetsSinceValid++
    }
    laps.stopped=stopped
    laps.partial=partial
    const earlier=current?.number===number?current.stopReason??current.issue:saved?.reason
    laps.stopReason=earlier||(!reset?drivingIssue(sim):'')
    laps.outside=timedDeparture(sim)||current?.number===number&&current.outside
    laps.lastReset=reset
    laps.resetCount=resetCount
    const causes=[reset&&laps.stopReason==='车辆已复位'?'':laps.stopReason,resetCount>1?`车辆复位 ${resetCount} 次`:reset&&'车辆已复位',laps.outside&&'车辆偏出赛道'].filter(Boolean)
    const invalid=recordSplitOmission(laps,'整圈无效',stopped,[...new Set(causes)].join('、'),partial,completeLapRecord(sim)?sim.last:undefined)
    if(changed)invalid.firstChange=changed
    return
  }
  const reference=splitReference(laps)
  laps.previous=laps.latest
  const recoveredTime=number>previousNumber+1&&(!prior||prior===laps)
  laps.latest={number,time:sim.last,returning,recoveredTime,skipped:laps.invalidSinceValid,resetLaps:laps.resetsSinceValid,segments,issue,partial,station:laps.station,stopped:issue?stopped:undefined}
  laps.awaitingReturn=false
  laps.invalidSinceValid=0
  laps.resetsSinceValid=0
  if(!segments)recordSplitOmission(laps,'整圈有效，分段不全',stopped,issue,partial,sim.last)
  if(laps.best)laps.latest.priorBest={number:laps.best.number,change:timeDifference(sim.last,laps.best.time)}
  if(segments&&reference){
    laps.latest.reference=reference.number
    laps.latest.referenceTimes=reference.segments
    laps.latest.changes=segments.map((seconds,index)=>splitDifference(seconds,reference.segments[index]))
    laps.latest.totalChange=timeDifference(sim.last,reference.time)
  }
  if(segments){
    laps.latest.focus=laps.focus
    const recent=laps.recent??=[]
    recent.unshift({number,time:sim.last,segments,focus:laps.focus})
    if(recent.length>5)recent.pop()
    const last=laps.lastComplete
    if(last&&last.number<number-1){
      laps.latest.recoveredFrom=last.number
      if(last!==reference)laps.latest.recoveredChanges=segments.map((seconds,index)=>splitDifference(seconds,last.segments[index]))
    }
    laps.lastComplete=laps.latest
    laps.rollingSectorBest=recordSectorBest(laps.rollingSectorBest,laps.latest)
    if(!reference||sim.last<reference.time)laps.splitBest=laps.latest
    laps.focus=repeatedSplitLoss(recent,laps.splitBest)
    laps.fastest=segments.map((seconds,index)=>{
      const prior=laps.fastest?.[index]
      return prior&&splitDifference(seconds,prior.seconds)>=0?prior:{number,seconds}
    })
  }
  if(!laps.best||sim.last<laps.best.time||sim.last===laps.best.time&&segments&&!laps.best.segments)laps.best=laps.latest
  laps.invalid=0
  laps.resets=0
  laps.stopped=undefined
  laps.partial=undefined
  laps.outside=false
  laps.lastReset=false
  laps.stopReason=undefined
}

export function completeLapRecord(sim){
  return Number.isFinite(sim.last)&&sim.last>0&&typeof sim.lastValid==='boolean'
}

export function timedLapComparable(sim){
  if(sim?.settings?.race!==false||!completeLapRecord(sim)||!sim.lastValid)return false
  if(changedSinceOpening(sim))return false
  const laps=timedLaps.get(sim)
  return !!laps&&laps.completed===completedLapNumber(sim)&&laps.latest?.number===laps.completed&&laps.latest.time===sim.last&&sameTimingProfile(sim,laps.profile)
}

function completedLapNumber(sim){
  return sim.finished?eventLaps(sim):sim.lap-1
}

function finishRoadPose(road){
  if(road&&[road.x,road.z,road.rx,road.rz].every(Number.isFinite))return {x:road.x,z:road.z,rx:road.rx,rz:road.rz}
}

function finishPoses(sim,line,remaining,dt){
  const approach=finishApproaches.get(sim)
  finishApproaches.delete(sim)
  const stepStart=sim.clock+remaining-dt
  const continuous=approach&&approach.serial===sim.resetSerial&&dt>0&&remaining>0&&remaining<=dt&&
    Math.abs(sim.clock-approach.clock-(dt-remaining))<=Number.EPSILON*Math.max(1,sim.clock)*8
  const fraction=continuous?remaining/dt:0
  return [sim,...(sim.rivals??[])].map((vehicle,index)=>{
    const {side,speed,yaw,previousDistance,distance,road}=vehicle??{}
    const from=index?approach?.sides[index-1]:approach?.side
    const interpolate=fraction&&Number.isFinite(from)
    const lateral=interpolate&&Number.isFinite(side)?side+(from-side)*fraction:side
    const turn=!index&&fraction&&Number.isFinite(approach.yaw)?approach.yaw-yaw:0
    const heading=turn?yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*fraction:yaw
    const roadPose=finishRoadPose(road)
    const crossedLine=previousDistance<line&&distance>=line
    const crossing=crossedLine&&(vehicle.finishTime===sim.clock||vehicle.finishTime>stepStart)
    const pose={side:lateral,speed,yaw:heading,road:roadPose,crossing,crossedLine}
    if(interpolate&&!Number.isFinite(side))pose.fromSide=from
    return pose
  })
}

export function raceFinishPosition(sim){
  if(!sim.finished){
    if(!sim.settings?.race||!Array.isArray(sim.rivals))return sim.racePosition
    if(!Number.isFinite(sim.progress))return null
    let position=1
    for(const rival of sim.rivals){
      if(rival?.finished!==true&&!liveRankKnown(rival,sim.clock))return null
      if(rival.finished||rival.distance>sim.progress)position++
    }
    return position
  }
  const last=finishRecord(sim)
  return last?.finishers?last.position:raceFinishStatus(sim).position
}

export function raceFieldSize(sim){
  const last=sim.finished?raceLaps.get(sim)?.[eventLaps(sim)-1]:null
  return last?.finishers?.length??last?.poses?.length??(sim.rivals?.length??0)+1
}

function pendingSummary(entries){
  let pending=0,lapped=0,missing=0,unknown=0,reported=0
  let closest
  for(const entry of entries){
    if(entry.unconfirmed){
      unknown++
      if(entry.reportedFinish)reported++
      continue
    }
    if(!entry.driver||entry.finished)continue
    pending++
    if(entry.lapsBehind==null)missing++
    else{
      if(entry.lapsBehind)lapped++
      if(!closest)closest=entry
    }
  }
  const chasing=pending-lapped-missing
  const groups=[]
  if(chasing)groups.push(`同圈追赶 ${chasing} 人`)
  if(lapped)groups.push(`已被套圈 ${lapped} 人`)
  if(missing)groups.push(`余程未知 ${missing} 人`)
  const completed=entries.length-pending-unknown
  const waiting=unknown-reported
  const field=unknown?['共 '+entries.length+' 人','含你在内 '+(completed+reported)+' 人已冲线',reported&&'其中 '+reported+' 人用时待确认',pending+' 人未冲线',waiting&&waiting+' 人冲线状态待确认'].filter(Boolean).join('，'):''
  return {pending,missing,closest,groups:groups.join('，'),unknown,reported,completed,field,lapped}
}

function laterFinishers(entries,player){
  if(!player.finished)return {}
  const later=entries.filter(entry=>entry.finished&&entry.time>player.time)
  if(!later.length)return {}
  const difference=timeDifference(later[0].time,player.time)
  const laterLabel=`随后冲线 ${later.length} 人`
  if(timeDifference(later[later.length-1].time,player.time)<.001){
    return {later:`${later.length} 名对手在你之后不足 1 毫秒内冲线`,laterLabel,coveredByDecision:true}
  }
  const drivers=later.map(entry=>entry.driver).join('、')
  const gap=`，${later.length>1?'最早一辆':''}比你晚 ${gapTime(difference)}`
  return {later:`对手 ${drivers} 在你之后冲线${gap}`,laterLabel}
}

function adjacentFinishGap(entries,index){
  const player=entries[index],ahead=entries[index-1],behind=entries[index+1]
  if(!player?.finished||!ahead?.finished)return {}
  const front=timeDifference(player.time,ahead.time)
  const back=behind?.finished?timeDifference(behind.time,player.time):Infinity
  if(Math.min(front,back)<.001)return {}
  if(front===back)return {adjacent:`与前后两名各差 ${gapTime(front)}`}
  if(back<front)return {adjacent:`领先 P${index+2} ${gapTime(back)}`}
  return index>1?{adjacent:`落后 P${index} ${gapTime(front)}`}:{}
}

export function possibleRank(first,unknown,fieldSize,compact=false){
  if(!unknown||unknown>=fieldSize-1||!first)return ''
  return compact?`可能 P${first}–P${first+unknown}`:`按已确认记录，你可能排第 ${first} 至 ${first+unknown} 名`
}

export function raceFinishStatus(sim){
  const last=finishRecord(sim)
  if(sim.finished&&last?.status)return last.status
  const entries=last?last.finishers:rankedDrivers(sim)
  if(!entries)return {position:null,pending:last?0:Array.isArray(sim.rivals)?sim.rivals.filter(rival=>rival?.finished===false).length:0,uncertain:true,decision:''}
  const index=entries.findIndex(entry=>!entry.driver)
  if(!sim.finished){
    const {reported,unknown:unconfirmed,completed,knownPending}=liveSummary(entries)
    const unknown=unconfirmed-reported
    const uncertain=unknown>0
    const position=uncertain?null:index+1+reported
    const rankRange=possibleRank(index+1+reported,unknown,entries.length)
    const compactRange=possibleRank(index+1+reported,unknown,entries.length,true)
    const pending=entries.length-1-completed-unconfirmed+knownPending
    const first=entries[0].finished&&unconfirmed===knownPending?leaderSummary(entries,entries[index],sim.path.track.length,sim):''
    return {position,pending,groups:'',pursuit:'',uncertain,unknown,reported,rankRange,compactRange,decision:'',first}
  }
  const {pending,groups,closest,missing,unknown,reported,field}=pendingSummary(entries)
  const uncertain=unknown>0
  const rankRange=possibleRank(index+1,unknown,entries.length)
  const compactRange=possibleRank(index+1,unknown,entries.length,true)
  const position=uncertain?null:index+1
  const {decision='',compactDecision='',closeFinish='',confirmedGap=''}=finishDecision(entries,index,uncertain)
  const gap=position>1?timeDifference(entries[index].time,entries[0].time):0
  const first=position>1&&(position!==2||gap>=.001)?`落后首车 ${gapTime(gap)}`:
    position===1&&entries[1]?.finished&&!decision?`领先第二名 ${gapTime(timeDifference(entries[1].time,entries[0].time))}`:''
  const stage=closest?pendingStage(closest,sim.path.track.length):''
  const lapped=closest?.lapsBehind?`被你套 ${closest.lapsBehind} 圈，尚有 ${closest.unfinished} 圈未完成，`:''
  const firstPending=closest?entries.indexOf(closest)+1+reported:0
  const unresolved=missing+unknown-reported
  const provisional=unresolved?0:firstPending
  const range=firstPending&&!provisional?possibleRank(firstPending,unresolved,entries.length,true):''
  const remaining=closest?'约剩 '+distanceGap(-closest.gap,sim.path.track.length):''
  const label=provisional?'暂列 P'+provisional+' 的对手 '+closest.driver:closest?'对手 '+closest.driver+'（'+range+'）':''
  const pursuit=closest?label+' '+lapped+(stage?stage+'，':'')+remaining:''
  const compactPursuit=closest?(provisional?'暂 P'+provisional:'对手 '+closest.driver)+' '+remaining:''
  const lapPursuit=provisional&&closest.lapsBehind?`暂 P${provisional} 被套${closest.lapsBehind}圈 · ${closest.unfinished}圈未完`:''
  const movement=gridChange(sim,position)
  const {adjacent=''}=uncertain?{}:adjacentFinishGap(entries,index)
  const keyLaps=positionHighlights(raceLaps.get(sim),eventLaps(sim))?.text
  const lastExchange=last?.exchange?`末圈${netPositionLabel(last.net)}，${last.exchange}`:''
  const finalMove=last?.exchange?`末圈${last.net?netPositionLabel(last.net):'有换位，名次不变'}`:''
  const sharedLine=closest?rivalLineGap(sim,closest.driver,true):''
  const pursuitLine=sharedLine?`与对手 ${closest.driver} 最近一次共同过线，${sharedLine}`:''
  const {later='',laterLabel='',coveredByDecision}=laterFinishers(entries,entries[index])
  const margin=position===1&&provisional===2?`冲线时领先约 ${distanceGap(-closest.gap,sim.path.track.length)}`:''
  const status={position,pending,groups,pursuit,compactPursuit,lapPursuit,pursuitLine,uncertain,unknown,reported,rankRange,compactRange,field,decision,compactDecision,closeFinish,confirmedGap,first,adjacent,movement,keyLaps,lastExchange,finalMove,later,laterLabel,coveredByDecision,margin}
  if(last?.finishers)last.status=Object.freeze(status)
  return status
}

function finishDecision(entries,index,uncertain){
  const player=entries[index],ahead=entries[index-1],behind=entries[index+1]
  const early=ahead?.finished&&timeDifference(player.time,ahead.time)<.001
  const late=behind?.finished&&timeDifference(behind.time,player.time)<.001
  if(!early&&!late)return {}
  const details=[]
  const earlier=[],tied=[],later=[]
  for(const entry of entries){
    if(!entry.driver||!entry.finished)continue
    const gap=timeDifference(entry.time,player.time)
    if(Math.abs(gap)>=.001)continue
    if(gap<0)earlier.push(entry.driver)
    else if(gap>0)later.push(entry.driver)
    else tied.push(entry.driver)
  }
  if(earlier.length)details.push(`你比对手 ${earlier.join('、')} 晚不足 1 毫秒冲线`)
  if(tied.length)details.push(`你与对手 ${tied.join('、')} 同时冲线，你排在前`)
  if(later.length)details.push(`你比对手 ${later.join('、')} 早不足 1 毫秒冲线`)
  if(uncertain){
    const confirmedGap=tied.length?`与对手 ${tied.join('、')} 同时冲线，你优先`:
      early&&late?'与已确认对手前后差均<1ms':early?`比对手 ${ahead.driver} 晚<1ms`:`比对手 ${behind.driver} 早<1ms`
    return {closeFinish:`在已确认的成绩中，${details.join('，')}`,confirmedGap}
  }
  if(tied.length){
    const group=tied.length>1?`与 ${tied.length} 名对手同时冲线`:'与后车同时冲线'
    const decision=(early?'落后前车不足 1 毫秒，':'')+group+'，你排在前'
    const simultaneous=`${tied.length+1}人同刻你优先`
    const compactDecision=early?`落后<1ms · ${simultaneous}`:simultaneous
    return {decision,compactDecision,closeFinish:details.join('，'),early}
  }
  const compactDecision=early&&late?'前后差均<1ms':early?'落后前车<1ms':'领先后车<1ms'
  const decision=early&&late?'与前后车均相差不足 1 毫秒':early?'落后前车不足 1 毫秒':'领先后车不足 1 毫秒'
  return {decision,compactDecision,closeFinish:details.join('，'),early}
}

export function raceFinishDistance(sim,index){
  return finishDistanceFor(sim,index,finishRecord(sim,index))
}

function finishDistanceFor(sim,index,last){
  const entry=last?.byDriver?.[index+1]
  if(entry?.simultaneous)return entry.distance
  if(entry&&!entry.finished&&!entry.reportedFinish&&entry.lapsBehind==null)return
  if(last?.finishers&&!entry)return
  const time=entry?entry.time:finishTimeFor(sim,index,last)
  if(!entry&&sim.finished&&time==null)return
  if(sim.finished&&time!=null&&Math.abs(time-(last?.crossing??sim.clock))<=1e-9){
    const line=eventLaps(sim)*sim.path?.track?.length
    if(Number.isFinite(line)&&line>0)return line
  }
  const distance=last?last.distances?.[index]:sim.finished?undefined:sim.rivals?.[index]?.distance
  if(Number.isFinite(distance))return distance
}

export function raceFinishPose(sim,index){
  return finishPoseFor(sim,index,finishRecord(sim,index))
}

function finishPoseFor(sim,index,last){
  if(last)return last.poses?.[index+1]
  if(sim.finished&&index>=0)return
  return index<0?sim:sim.rivals?.[index]
}

export function raceFinishTime(sim,index){
  return finishTimeFor(sim,index,finishRecord(sim,index))
}

function finishTimeFor(sim,index,last){
  if(last)return index===-1?last.crossing:last.byDriver?.[index+1]?.time
  if(index===-1&&sim.finished)return sim.clock
  const rival=sim.rivals?.[index]
  if(rival?.finished&&finishTimeKnown(rival,sim.clock))return rival.finishTime
}

export function finishMapDriver(sim,index,driver={}){
  const last=finishRecord(sim,index)
  driver.pose=finishPoseFor(sim,index,last)
  driver.time=finishTimeFor(sim,index,last)
  if(index>=0){
    driver.marker=finishMarkerFor(sim,index,last)
    driver.distance=finishDistanceFor(sim,index,last)
  }
  return driver
}

function finalCorner(track){
  const marks=track?.landmarks,length=track?.length
  if(!Array.isArray(marks)||!marks.length||!Number.isFinite(length)||length<=0)return null
  const cached=finalCorners.get(track)
  if(cached?.marks===marks&&cached.length===length&&cached.count===marks.length)return cached.last
  let last=null,prior=-Infinity
  for(const turn of marks){
    if(!Number.isFinite(turn?.distance)||turn.distance<0||turn.distance>length)continue
    const directed=turn.direction==='L'||turn.direction==='R'
    if(!directed&&!turn.turn&&!Number.isFinite(turn.entry))continue
    const apex=turn.distance===0?length:turn.distance
    if(last&&apex<last.apex){prior=Math.max(prior,apex);continue}
    if(last&&apex===last.apex&&(last.directed||!directed))continue
    if(last&&last.apex<apex)prior=last.apex
    let entry=turn.entry
    if(!Number.isFinite(entry)||entry<0||entry>length)entry=undefined
    else if(entry>apex)entry-=length
    if(entry>=apex||apex-entry>length/2)entry=undefined
    last={turn,apex,entry,directed,atFinish:apex===length}
  }
  if(last)last.prior=prior
  finalCorners.set(track,{marks,length,count:marks.length,last})
  return last
}

export function finalCornerApproach(sim,track=sim.path?.track){
  if(!sim.settings?.race||sim.finished||sim.lap!==eventLaps(sim)||!track||!Number.isFinite(sim.progress)||sim.progress<(eventLaps(sim)-1)*track.length||sim.progress>=eventLaps(sim)*track.length||reverseMotion(sim))return null
  const corner=finalCorner(track)
  if(!corner?.directed)return null
  const start=(eventLaps(sim)-1)*track.length
  const point=corner.atFinish?eventLaps(sim)*track.length:start+corner.apex
  if(sim.progress>=point||sim.progress<start+corner.prior)return null
  const apex=corner.entry==null||sim.progress>=start+corner.entry
  const distance=(apex?point:start+corner.entry)-sim.progress
  if(!(distance>0)||distance>300&&(!apex||corner.entry==null))return null
  return {turn:corner.turn,apex,distance:Math.ceil(distance),atFinish:corner.atFinish}
}

export function finalCornerGuide(sim,track=sim.path?.track){
  const approach=finalCornerApproach(sim,track)
  if(!approach)return ''
  const side=approach.turn.direction==='L'?'左':'右'
  const target=approach.apex?approach.atFinish?'弯心即终点':'弯心':'入口'
  return `末弯向${side} · ${target} ${approach.distance} m`
}

export function raceRunIn(sim,track=sim.path?.track){
  if(!sim.settings?.race||sim.finished||sim.lap!==eventLaps(sim)||!Number.isFinite(track?.length)||track.length<=0||!Number.isFinite(sim.progress)||sim.progress<(eventLaps(sim)-1)*track.length)return Infinity
  const remaining=eventLaps(sim)*track.length-sim.progress
  if(!(remaining>0))return Infinity
  const corner=finalCorner(track)
  if(corner&&!corner.atFinish&&sim.progress>=(eventLaps(sim)-1)*track.length+corner.apex)return remaining
  if(remaining>100||corner?.directed)return Infinity
  return remaining
}

export function raceLapIssue(sim,number=sim.lap){
  if(!sim.settings?.race||!Number.isSafeInteger(number)||number<1||number>eventLaps(sim))return ''
  const laps=raceLaps.get(sim)
  const recorded=laps?.[number-1]
  if(recorded?.valid!=null)return recorded.valid?'':recorded.issue||''
  const current=number===sim.lap&&!sim.finished
  const latest=sim.finished?sim.lap:sim.lap-1
  if(!current&&number!==latest)return ''
  if((current?sim.valid:sim.lastValid)!==false)return ''
  const serial=number===1?1:laps?.[number-2]?.serial
  const count=Number.isSafeInteger(serial)&&Number.isSafeInteger(sim.resetSerial)?sim.resetSerial-serial:0
  const reset=count>1?`复位 ${count} 次`:count===1||sim.driverResetLap===number?'曾复位':''
  const outside=raceDepartures.get(sim)===number||Math.abs(sim.side)>sim.road?.width+1.3
  return outside?(reset?`偏出赛道、${reset}`:'偏出赛道'):reset
}

function raceLapValidity(lap){
  return lap.issue?`无效（${lap.issue}）`:'无效'
}

function finishRecord(sim,index){
  const laps=raceLaps.get(sim)
  const recorded=laps?.[eventLaps(sim)-1]
  if(recorded?.pendingFinish&&(index==null||needsFinishRecord(recorded,recorded.byDriver[index+1])))confirmFinishRecords(sim,laps,recorded,index)
  return recorded
}

function needsFinishRecord(recorded,entry){
  if(!entry?.driver)return false
  if(entry.unconfirmed||!Number.isFinite(recorded.poses[entry.driver]?.side))return true
  return recorded.distances&&!entry.simultaneous&&entry.time!==recorded.crossing&&!Number.isFinite(recorded.distances[entry.driver-1])
}

function completedCrossings(times,crossing,finish){
  if(!times)return []
  return times.map(time=>time>0&&time<=crossing&&(finish==null||time<finish)?time:undefined)
}

function repeatedCrossings(sim,finish,index){
  if(finish)return finish.repeated?.[index]
  const records=rivalCrossings.get(sim.rivals?.[index])
  if(records?.sim===sim)return records.repeated
}

function sameFinishStep(rival,prior){
  if(!prior)return true
  return (!Number.isFinite(prior.distance)||prior.distance===rival.distance)&&
    (!Number.isFinite(prior.previousDistance)||prior.previousDistance===rival.previousDistance)
}

function confirmFinishRecords(sim,laps,recorded,index){
  const pending=recorded.pendingFinish
  if(!pending||!sim.finished||sim.clock!==recorded.crossing||sim.resetSerial!==recorded.serial||sim.path?.track?.length!==pending.length)return
  if(!Array.isArray(sim.rivals)||sim.rivals.length!==pending.drivers.length)return
  const available=entry=>{
    if(!needsFinishRecord(recorded,entry))return false
    const rival=sim.rivals[entry.driver-1]
    if(entry.unconfirmed&&!entry.reportedFinish)return typeof rival?.finished==='boolean'
    if(rival?.finished!==(entry.finished||!!entry.reportedFinish)||entry.finished&&rival.finishTime!==entry.time)return false
    if(entry.reportedFinish&&finishTimeKnown(rival,recorded.crossing+pending.remaining))return true
    const path=pending.paths[entry.driver-1]
    if(!sameFinishStep(rival,path))return false
    if(!Number.isFinite(recorded.poses[entry.driver]?.side)&&Number.isFinite(rival.side))return true
    if(!recorded.distances||Number.isFinite(recorded.distances[entry.driver-1]))return false
    return !Number.isFinite(path?.distance)&&Number.isFinite(rival.distance)||
      pending.remaining>0&&!Number.isFinite(path?.previousDistance)&&Number.isFinite(rival.previousDistance)
  }
  if(index==null?!recorded.finishers.some(available):!available(recorded.byDriver[index+1]))return
  if(pending.drivers.some((rival,slot)=>rival!=null&&rival!==sim.rivals[slot]))return
  const end=recorded.crossing+pending.remaining
  for(const entry of recorded.finishers){
    if(!available(entry))continue
    const {driver}=entry,rival=sim.rivals[driver-1]
    pending.drivers[driver-1]=rival
    const initial=pending.paths[driver-1]
    const sameStep=sameFinishStep(rival,initial)
    const path=sameStep?crossingSnapshot(rival,initial):initial
    if(sameStep)pending.paths[driver-1]=path
    const saved=recorded.crossings[driver-1]??=[]
    const awaiting=rival.finished&&!finishTimeKnown(rival,end)
    if(sameStep&&recorded.distances&&!Number.isFinite(recorded.distances[driver-1])){
      const distances=crossingDistances({rivals:[path],clock:end},pending.remaining,pending.dt)
      if(Number.isFinite(distances?.[0]))recorded.distances[driver-1]=distances[0]
    }
    if(sameStep&&recorded.distances&&Number.isFinite(pending.dt)&&pending.dt>0){
      recordRivalCrossings(sim,pending.dt,end,new Map([[path,rival]]))
      const finish=rival.finished&&!awaiting?rival.finishTime:undefined
      const added=completedCrossings(rivalLapTimes(sim,null,driver-1),recorded.crossing,finish)
      added.forEach((time,slot)=>{
        if(time>pending.stepStart)saved[slot]??=time
      })
      const repeated=recorded.repeated[driver-1]??=[]
      const repeats=completedCrossings(repeatedCrossings(sim,null,driver-1),recorded.crossing,finish)
      repeats.forEach((time,slot)=>{
        if(time>pending.stepStart&&time>saved[slot])repeated[slot]??=time
      })
    }
    const pose=recorded.poses[driver]??={}
    if(sameStep){
      if(!Number.isFinite(pose.side)&&Number.isFinite(rival.side)){
        pose.side=Number.isFinite(pose.fromSide)?rival.side+(pose.fromSide-rival.side)*pending.remaining/pending.dt:rival.side
        delete pose.fromSide
      }
      for(const field of ['speed','yaw']){
        if(!Number.isFinite(pose[field])&&Number.isFinite(rival[field]))pose[field]=rival[field]
      }
      pose.road??=finishRoadPose(rival.road)
    }
    pose.crossedLine||=path.previousDistance<eventLaps(sim)*pending.length&&path.distance>=eventLaps(sim)*pending.length
    if(awaiting){
      recorded.byDriver[driver]={driver,finished:false,unconfirmed:true,reportedFinish:true,issue:'已冲线，用时待确认'}
      continue
    }
    pose.crossing=pose.crossedLine&&rival.finished&&(rival.finishTime===recorded.crossing||rival.finishTime>pending.stepStart)
    if(rival.finished){
      recorded.crossings[driver-1]=completedCrossings(saved,recorded.crossing,rival.finishTime)
      recorded.repeated[driver-1]=completedCrossings(recorded.repeated[driver-1],recorded.crossing,rival.finishTime)
    }
    recorded.byDriver[driver]=rival.finished?{driver,finished:true,time:rival.finishTime}:
      pendingAtFinish(driver,recorded.distances?.[driver-1],pending.length,recorded.crossing,recorded.crossings?.[driver-1],eventLaps(sim))
  }
  recorded.finishers=recorded.byDriver.slice().sort(compareDrivers)
  delete recorded.status
  if(pending.paths.every(path=>typeof path?.finished==='boolean'))captureRaceLeader(sim,pending.startProgress,pending.dt,pending.remaining,pending)
  if(!recorded.finishers.some(entry=>needsFinishRecord(recorded,entry)))delete recorded.pendingFinish
  if(recorded.position!=null||recorded.finishers.some(entry=>entry.unconfirmed))return
  recorded.ahead=recorded.finishers.filter(entry=>entry.finished&&entry.time<recorded.crossing).map(entry=>entry.driver)
  recorded.position=recorded.ahead.length+1
  recorded.net=positionDelta(recorded.prior,recorded.position)
  const prior=eventLaps(sim)===1?startingOrder(sim):laps[eventLaps(sim)-2]
  recorded.exchange=prior?.ahead?positionExchange(prior.ahead,recorded.ahead):''
}

export function recordRaceLap(sim,remaining,dt,startProgress){
  if(!sim?.settings)return
  const complete=completeLapRecord(sim)
  const number=completedLapNumber(sim)
  if(!Number.isSafeInteger(number)||number<1)return
  if(!complete){
    if(!Number.isFinite(sim.clock)||sim.clock<=0)return
    if(!sim.settings.race&&sim.lastValid!==false)return rememberMissingLap(sim,number,remaining,dt)
  }
  if(!sim.settings.race)return recordTimedLap(sim,number,remaining,dt,startProgress)
  if(number>eventLaps(sim))return
  let laps=raceLaps.get(sim)
  if(!laps){
    laps=[]
    raceLaps.set(sim,laps)
  }
  const recorded=laps[number-1]
  if(recorded){
    if(recorded.pendingOrder)confirmCrossingOrder(sim,recorded)
    if(recorded.pendingFinish)confirmFinishRecords(sim,laps,recorded)
    const missing=recorded.valid==null||recorded.valid===false&&sim.lastValid===false&&!(Number.isFinite(recorded.time)&&recorded.time>0)
    if(missing&&complete&&recorded.crossing===(sim.finished?sim.clock:sim.clock-remaining)){
      recorded.time=sim.last
      recorded.issue=recorded.issue||raceLapIssue(sim,number)
      recorded.valid=sim.lastValid
      if(laps[eventLaps(sim)-1]?.status)delete laps[eventLaps(sim)-1].status
    }
    return
  }
  const line=number*sim.path?.track?.length
  const distances=crossingDistances(sim,remaining,dt,sim.finished?undefined:line)
  if(distances)recordRivalCrossings(sim,dt,sim.finished?sim.clock+remaining:sim.clock)
  const finishers=sim.finished?rankedDrivers(sim,distances,distances?remaining:0):undefined
  const byDriver=finishers?[]:undefined
  if(finishers)for(const entry of finishers)byDriver[entry.driver]=entry
  const poses=sim.finished?finishPoses(sim,line,remaining,dt):undefined
  if(finishers&&!raceLeaders.has(sim))captureRaceLeader(sim,startProgress,dt,remaining)
  const ahead=finishers?finishers.filter(entry=>entry.finished&&entry.time<sim.clock).map(entry=>entry.driver):[]
  const {position,estimate,missingDrivers}=sim.finished?
    {position:finishers&&!finishers.some(entry=>entry.unconfirmed)?finishers.findIndex(entry=>!entry.driver)+1:null}:
    positionAtLine(sim,line,remaining,dt,ahead)
  const previous=number===1?startingOrder(sim):laps[number-2]
  const prior=previous?.position
  const net=positionDelta(prior,position)
  const crossing=sim.finished?sim.clock:distances?sim.clock-remaining:undefined
  const order=position===ahead.length+1&&Number.isFinite(crossing)&&(finishers||Number.isFinite(line)&&line>0&&Number.isFinite(dt)&&dt>0)?ahead:undefined
  const exchange=order&&previous?.ahead?positionExchange(previous.ahead,order):''
  const leaderFinished=finishersAtLine(sim,crossing)
  const valid=complete||sim.lastValid===false?sim.lastValid:null
  const issue=valid===false?raceLapIssue(sim,number):''
  const crossings=finishers?sim.rivals.map((rival,index)=>completedCrossings(rivalLapTimes(sim,null,index),crossing,byDriver[index+1].time)):undefined
  const repeated=finishers?sim.rivals.map((rival,index)=>completedCrossings(repeatedCrossings(sim,null,index),crossing,byDriver[index+1].time)):undefined
  laps[number-1]={isFinal:!!sim.finished,time:sim.last,valid,issue,position,estimate,missingDrivers,prior,net,ahead:order,exchange,crossing,leaderFinished,distances,finishers,byDriver,poses,crossings,repeated,serial:sim.resetSerial}
  if((missingDrivers||leaderFinished?.missingTimes.length)&&distances&&Number.isFinite(crossing)&&Number.isFinite(line)&&line>0&&dt>0&&Number.isFinite(dt)){
    laps[number-1].pendingOrder={lap:sim.lap,clock:sim.clock,length:sim.path.track.length,line,remaining,dt,drivers:sim.rivals.slice(),rivals:sim.rivals.map(rival=>crossingSnapshot(rival)),previous:previous?.ahead}
  }
  if(finishers&&finishers.some(entry=>needsFinishRecord(laps[number-1],entry))){
    laps[number-1].pendingFinish={
      drivers:sim.rivals.slice(),paths:sim.rivals.map(rival=>crossingSnapshot(rival)),length:sim.path.track.length,
      progress:sim.progress,startProgress,dt,remaining:distances?remaining:0,stepStart:sim.clock+remaining-dt
    }
  }
}

function positionExchange(previous,current){
  const gained=previous.filter(driver=>!current.includes(driver))
  const lost=current.filter(driver=>!previous.includes(driver))
  return [gained.length?`排到对手 ${gained.join('、')} 前面`:'',lost.length?`落到对手 ${lost.join('、')} 后面`:''].filter(Boolean).join('，')
}

function positionDelta(prior,position){
  if(!Number.isSafeInteger(prior)||!Number.isSafeInteger(position)||position<1||prior<1)return null
  return prior-position
}

function netPositionLabel(change){
  return change===0?'名次不变':`${change>0?'净升':'净降'} ${Math.abs(change)} 位`
}

function crossingEstimate(lap){
  if(!lap.pendingFinish)return lap.estimate||''
  const first=lap.finishers.findIndex(entry=>!entry.driver)+1
  const unknown=lap.finishers.filter(entry=>entry.unconfirmed).length
  return possibleRank(first,unknown,lap.finishers.length,true)
}

function crossingPosition(lap,number){
  const {position,net}=lap??{}
  if(!Number.isSafeInteger(position)||position<1){
    if(!lap)return ''
    const estimate=crossingEstimate(lap)
    return ' · 名次待确认'+(estimate?' · '+estimate:'')
  }
  const place=lap?.isFinal?'冲线':'过线'
  const start=number===1?'发车':'上圈过线'
  const change=net==null?'':net===0?' · 名次不变':` · 较${start}${netPositionLabel(net)}`
  return ` · ${place} P${position}${change}`
}

function positionHighlights(laps,total){
  if(!laps?.length||laps.length!==total||Array.from(laps).some(lap=>lap?.net==null))return
  const largest=Math.max(...laps.map(lap=>Math.abs(lap.net)))
  if(!largest)return
  const numbers=laps.flatMap((lap,index)=>Math.abs(lap.net)===largest?[index+1]:[])
  const changes=numbers.map(number=>`第 ${number} 圈${netPositionLabel(laps[number-1].net)}`)
  return {numbers,text:`${numbers.length>1?'并列':''}关键圈，${changes.join('，')}，单圈名次净变化最大`}
}

function gridChange(sim,position){
  const grid=startingOrder(sim)
  if(grid?.estimate&&position)return `发车名次待确认，${grid.estimate}`
  const start=grid?.position
  const net=positionDelta(start,position)
  if(net==null)return ''
  if(net)return `较发车 P${start} ${netPositionLabel(net)}`
  const laps=raceLaps.get(sim)
  if(laps?.some(lap=>lap.position&&lap.position!==start))return `回到发车名次 P${start}`
  if(sim.finished&&laps?.length===eventLaps(sim)&&Array.from(laps).every(lap=>lap?.net===0))return (eventLaps(sim)===3?'三圈':eventLaps(sim)+' 圈')+'过线均为发车名次 P'+start
  return sim.finished?`与发车名次 P${start} 相同`:''
}

export function formatRaceTime(seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return '–:––.–––'
  return raceClock(displayMilliseconds(seconds))
}

function raceClock(milliseconds){
  const minutes=Math.floor(milliseconds/60000)
  const whole=String(Math.floor(milliseconds/1000)%60).padStart(2,'0')
  return `${minutes}:${whole}.${String(milliseconds%1000).padStart(3,'0')}`
}

function lapLeader(lap,index,length,sim){
  if(index>=eventLaps(sim)-1)return ''
  if(lap.leaderFinished){
    const {count,elapsed,leaders,uncertain,missingTimes}=lap.leaderFinished
    const timing=missingTimes.length?'对手 '+missingTimes.join('、')+' 已冲线，用时待确认':''
    if(!count)return timing+' · 你还剩 '+(eventLaps(sim)-1-index)+' 圈'
    const source=`对手 ${leaders.join('、')}`
    const since=elapsed===0?`${source} 恰好冲线`:`${source} ${uncertain?'在已确认的车手中':''}最早冲线，已过 ${gapTime(elapsed)}`
    return ['当时'+(uncertain?'至少':'')+' '+count+' 名对手已冲线，'+since,timing,'你还剩 '+(eventLaps(sim)-1-index)+' 圈'].filter(Boolean).join(' · ')
  }
  if(!lap.distances?.length||!Number.isSafeInteger(lap.position)||!(length>0))return ''
  const line=(index+1)*length
  const first=Math.max(...lap.distances)
  if(!Number.isFinite(first))return ''
  const tolerance=Math.max(1e-6,Math.abs(line)*1e-9)
  const drivers=lap.distances.flatMap((distance,slot)=>distance===first?[slot+1]:[]).join('、')
  if(lap.position>1)return first>line?`过线时距领跑车 ${drivers} ${distanceGap(first-line,length)}`:''
  if(first>line+tolerance)return ''
  if(Math.abs(first-line)<=tolerance)return `过线时与对手 ${drivers} 进度相同`
  return `过线时领先对手 ${drivers} ${distanceGap(line-first,length)}`
}

function returnedBeforeLine(lap,driver,line){
  return lap.distances?.[driver-1]<line-Number.EPSILON*line*8
}

function simultaneousCrossing(sim,lap,index){
  if(index>=eventLaps(sim)-1||!(lap.crossing>0)||!Number.isFinite(lap.crossing)||!lap.distances?.length)return ''
  const finish=sim.finished?raceLaps.get(sim)?.[eventLaps(sim)-1]:null
  const line=(index+1)*sim.path?.track?.length
  if(!Number.isFinite(line)||line<=0)return ''
  const tied=[]
  const tolerance=Math.max(1e-6,Math.abs(line)*1e-9)
  for(let slot=0;slot<lap.distances.length;slot++){
    const crossing=rivalLapTimes(sim,finish,slot)?.[index]
    if(!Number.isFinite(lap.distances[slot])||Math.abs(lap.distances[slot]-line)>tolerance||!Number.isFinite(crossing)||Math.abs(crossing-lap.crossing)>1e-9)continue
    tied.push(slot+1)
  }
  return tied.length?`与对手 ${tied.join('、')} 同时过线，按规则你排在这些对手前面`:''
}

function lapLeaderTime(sim,lap,index){
  if(index>=eventLaps(sim)-1||!Number.isFinite(lap.crossing)||!lap.position||!lap.distances?.length||lap.distances.length!==raceFieldSize(sim)-1)return ''
  const finish=sim.finished?raceLaps.get(sim)?.[eventLaps(sim)-1]:null
  const cutoff=finish?.crossing??sim.clock
  const line=(index+1)*sim.path?.track?.length
  if(!(line>0))return ''
  let first=Infinity
  const drivers=[]
  for(let rivalIndex=0;rivalIndex<lap.distances.length;rivalIndex++){
    const distance=lap.distances[rivalIndex]
    const rival=sim.rivals?.[rivalIndex]
    const time=rivalLapTimes(sim,finish,rivalIndex)?.[index]
    if(!Number.isFinite(distance))return ''
    if(!Number.isFinite(time)||time>cutoff){
      const current=finish?.crossings?finish.distances?.[rivalIndex]:rival?.distance
      if(distance>=line||!Number.isFinite(current)||current>=line)return ''
      continue
    }
    if(time<first){first=time;drivers.length=0}
    if(time===first)drivers.push(rivalIndex+1)
  }
  if(!drivers.length||lap.position>1&&first>=lap.crossing&&Math.abs(first-lap.crossing)>1e-9)return ''
  const fastest=drivers.join('、')
  if(Math.abs(first-lap.crossing)<=1e-9)return ''
  const change=formatChange(timeDifference(lap.crossing,first),'早','晚')
  if(first<lap.crossing){
    const behind=drivers.filter(driver=>returnedBeforeLine(lap,driver,line))
    if(behind.length)return `首次过线比对手 ${fastest} ${change}，你过线时对手 ${behind.join('、')} 已退回线前`
    if(lap.position===1)return ''
  }
  return `比最早过线的对手 ${fastest} ${change}`
}

function raceLapChange(laps,number){
  const lap=laps?.[number-1]
  if(!lap?.valid)return ''
  for(let prior=number-1;prior>0;prior--){
    const previous=laps[prior-1]
    if(!previous?.valid)continue
    const source=prior===number-1?'上圈':`上次有效圈（第 ${prior} 圈）`
    return ` · 较${source}${segmentChange(lap.time,previous.time)}`
  }
  return ''
}

function lapReview(sim){
  const laps=raceLaps.get(sim)
  if(!laps)return ''
  const highlights=sim.finished?positionHighlights(laps,eventLaps(sim)):null
  const best=laps.reduce((fastest,lap)=>lap.valid?Math.min(fastest,lap.time):fastest,Infinity)
  const firstBest=laps.findIndex(lap=>lap?.valid&&lap.time===best)
  const completed=sim.finished?eventLaps(sim):laps.length
  const incomplete=laps.filter(lap=>lap.valid!=null).length<completed
  const bestLabel=incomplete?'已确认有效圈中最快':'你的本场最佳'
  const items=Array.from({length:completed},(_,index)=>{
    const lap=laps[index]
    if(!lap)return `<li>第 ${index+1} 圈<b>${formatRaceTime()}</b>过线记录缺失</li>`
    const {time,valid,position,prior,net}=lap
    const status=valid==null?'圈速记录不完整':!valid?raceLapValidity(lap):index===firstBest?bestLabel:time===best?`追平第 ${firstBest+1} 圈最佳`:`较第 ${firstBest+1} 圈${segmentChange(time,best)}`
    const place=net!=null?`P${prior} → P${position}`:Number.isSafeInteger(position)&&position>0?'P'+position:'名次待确认'
    const key=highlights?.numbers.includes(index+1)
    const badge=key?`<strong>${highlights.numbers.length>1?'并列':''}关键圈 · 净变化最大</strong>`:''
    const movement=net!=null?netPositionLabel(net):position?`${index?'上圈过线':'发车'}名次未知`:crossingEstimate(lap)
    const tied=simultaneousCrossing(sim,lap,index)
    const interval=tied&&position===1?'':lapLeader(lap,index,sim.path?.track?.length,sim)
    const crossing=lapLeaderTime(sim,lap,index)
    const missing=lap.missingDrivers?`过线时对手 ${lap.missingDrivers.join('、')} 的记录不全`:''
    const clock=position&&!Number.isFinite(lap.crossing)?'过线名次已确认，过线时刻缺失':''
    const relation=[movement,missing,clock,lap.exchange,badge,interval,crossing,tied].filter(Boolean).map(text=>'<span>'+text+'</span>').join('')
    return `<li${time===best&&valid?' class="fastest"':''}>第 ${index+1} 圈 <span class="rank-line">${place}</span><b>${formatRaceTime(time)}</b>${status}${relation}</li>`
  }).join('')
  const precision=sameDisplay(laps.filter(lap=>lap.valid).map(lap=>lap.time))?'<div class="lap-notice">圈速显示到毫秒，最佳圈按未舍入的用时确定。</div>':''
  return `<ol class="race-laps" aria-label="你的单圈成绩及过线名次${highlights?'，'+highlights.text:''}">${items}</ol>${precision}`
}

function gapTime(seconds){
  if(seconds<.001)return '不足 1 毫秒'
  const milliseconds=displayMilliseconds(seconds)
  if(milliseconds>=60000)return raceClock(milliseconds)
  return (milliseconds/1000).toFixed(3)+' 秒'
}

function timedReference({latest,previous}){
  const number=`第 ${previous.number} 圈`
  if(latest.returning)return `上次同条件有效圈（${number}）`
  return latest.number>previous.number+1?`上次有效圈（${number}）`:number
}

function splitRecovery(lap){
  if(lap?.returning)return ' · 恢复同条件对比'
  if(lap?.recoveredTime)return lap.segments?' · 已恢复整圈及分段计时':' · 已恢复整圈计时'
  return lap?.recoveredFrom?' · 恢复完整分段':''
}

function timedBestLabel(latest,laps){
  if(latest.priorBest?.change===0)return ` · 追平第 ${latest.priorBest.number} 圈的本场整圈最佳`
  return latest===laps.best?' · 本场整圈最佳':''
}

function personalMilestone(last,opening){
  if(!opening||last.time>opening)return ''
  if(last.time===opening)return ' · 追平出发前个人最佳'
  return ` · 较出发前个人最佳${segmentChange(last.time,opening)}`
}

function timedComparison(laps,showPrevious=true){
  if(!showPrevious)return ''
  const {latest,previous}=laps
  const best=latest.priorBest
  const same=best?.number===previous?.number
  const prior=previous&&!(same&&best?.change===0)?` · 整圈较${timedReference(laps)}${segmentChange(latest.time,previous.time)}`:''
  if(!best||same||best.change===0)return prior
  const source=latest===laps.best?'原最佳':'本场最佳'
  return `${prior} · 较${source}第 ${best.number} 圈${formatChange(best.change)}`
}

function incompleteNotice(lap){
  if(!lap||lap.segments)return ''
  const reason=lap.stopped?`第 ${lap.stopped} 段停止采样（${lap.issue}）`:lap.issue||'分段不全'
  return ` · ${reason}，不计入分段最佳和失时统计`
}

function referenceNotice(laps){
  const {latest}=laps,reference=splitReference(laps)
  if(!latest.segments)return reference?`沿用第 ${reference.number} 圈分段参考`:'分段参考待建立'
  if(reference===latest)return `第 ${latest.number} 圈${latest.reference?'更新':'建立'}分段参考`
  return `分段参考第 ${reference.number} 圈`
}

function splitSourceReview(laps,showPrevious){
  const {latest,best}=laps
  const reference=splitReference(laps)
  if(!latest.segments&&(!reference||reference===best))return ''
  const time=reference&&reference!==latest&&reference!==best?` <b>${formatRaceTime(reference.time)}</b>`:''
  const compared=showPrevious&&reference===latest&&latest.priorBest?.number===best.number
  const difference=reference&&reference!==best&&!compared?` · 参考圈较整圈最佳${segmentChange(reference.time,best.time)}`:''
  if(!showPrevious)return `<span>${reference?`分段参考第 ${reference.number} 圈${time}${difference}`:'尚无完整分段参考'}</span>`
  return `<span>${referenceNotice(laps)}${time}${difference}</span>`
}

function invalidStreak(laps){
  const {completed,invalid,resets}=laps
  const range=invalid===1?`第 ${completed} 圈无效`:`第 ${completed-invalid+1} 至 ${completed} 圈连续无效`
  const reason=laps.stopReason&&!(laps.lastReset&&laps.stopReason==='车辆已复位')?`（${laps.stopReason}）`:''
  const stopped=laps.stopped?` · ${invalid===1?'':'最近一圈'}第 ${laps.stopped} 段停止采样${reason}`:''
  const reset=resets&&invalid>1?`（其中 ${resets} 圈曾复位）`:''
  const causes=[laps.outside&&(!stopped||laps.stopReason!=='车辆偏出赛道')?'偏出赛道':'',laps.resetCount>1?`复位 ${laps.resetCount} 次`:laps.lastReset?'曾复位':''].filter(Boolean).join('、')
  const detail=causes?`${stopped?'，':' · '}${invalid>1&&!stopped?'最近一圈':''}${causes}`:''
  const last=laps.omissions?.[0]
  const conditions=last?.number===completed?firstChange(last):''
  const time=last?.number===completed?(last.time?formatRaceTime(last.time):'用时未记录'):''
  const timing=time?` · ${invalid>1&&!stopped?'最近一圈':''}${time}`:''
  return range+reset+stopped+detail+timing+conditions
}

export function lapFeedback(sim,personalBest){
  const laps=timedLaps.get(sim)
  const number=completedLapNumber(sim)
  const completed=`第 ${number} 圈${sim.finished?'（末圈）':''}`
  if(sim.practiceTarget!=null&&sim.lap===2&&!sim.settings.race){
    const resets=laps?.practiceResets
    const prefix=resets>1?`起步段复位 ${resets} 次，不影响本圈 · `:resets?'起步段复位不影响本圈 · ':'起步段不计圈速 · '
    const goal=practiceGoal(sim)
    const run=goal&&!goal.interrupted?practiceRuns.get(goal):null
    let target=''
    if(goal&&!goal.interrupted){
      if(goal.distance===goal.length)target=' · 弯心与计时线重合'
      else if(!goal.passed&&goal.window.start===goal.length)target=goal.window.exit?' · 练习段从计时线开始':' · 弯速采样从计时线开始'
      else if(!goal.passed&&goal.window.start>sim.progress)target=` · ${practiceSampling(goal.window,sim.progress)}`
      else if(!goal.passed)target=` · 弯心在起点后 ${Math.ceil(goal.distance-goal.length)} m`
      else if(run?.exit&&!run.complete&&run.end===goal.length)target=' · 出弯点与计时线重合'
      else if(run?.exit&&!run.complete&&run.end>sim.progress)target=` · 出弯点在起点后 ${Math.ceil(run.end-goal.length)} m`
      if(goal.pendingLine&&!target)target=' · 正在采集跨线练习数据'
    }
    return prefix+'第 2 圈开始整圈计时和分段采样'+target
  }
  if(!sim.settings.race&&sim.lastValid!==false&&!completeLapRecord(sim))return `${completed}圈速记录不完整，未计入最佳圈`
  if(sim.lastValid===false&&!sim.settings.race){
    const status=laps?.invalid&&laps.completed===number?invalidStreak(laps):completed+'无效'
    const current=Number.isSafeInteger(sim.lap)?`第 ${sim.lap} 圈`:''
    const reference=splitReference(laps)
    const focus=laps?.focus?.index===0?focusTarget(laps.focus):''
    return `${status}，${current}已重新计时`+(reference?` · 分段参考第 ${reference.number} 圈${focus}`:' · 重新采集三段用时')
  }
  const result=completed+'　'+(personalBest?'个人最佳　':'')+formatRaceTime(sim.last)
  if(sim.settings.race){
    const recorded=raceLaps.get(sim)
    const rank=crossingPosition(recorded?.[number-1],number)
    if(sim.lastValid===false)return `${completed}${raceLapValidity(recorded?.[number-1]??{issue:raceLapIssue(sim,number)})}，仍计入总用时${rank}`
    if(!completeLapRecord(sim))return `${completed}圈速记录不完整${rank}`
    return result+rank+raceLapChange(recorded,number)
  }
  const last=laps?.latest
  if(laps?.mixed&&laps.completed===number){
    const restart=restoredOpening(sim)?` · 已恢复发车条件，第 ${sim.lap} 圈重新参与对比`:''
    return `${completed}　${formatRaceTime(sim.last)} · 计时条件已改变，本圈不参与同条件对比${restart}`
  }
  if(last?.number!==number)return result
  const best=personalBest?'':timedBestLabel(last,laps)
  const restored=splitRecovery(last)
  const opening=openingBest(sim)
  const benchmark=personalMilestone(last,opening)||(!last.priorBest&&opening?` · 较出发前个人最佳${segmentChange(last.time,opening)}`:'')
  const nextTarget=laps.focus?.index===0?focusTarget(laps.focus):''
  const focus=!nextTarget&&last.focus?.index===2?focusResult(last.focus,last.segments[2]):''
  const comparison=nextTarget||focus||benchmark?'':timedComparison(laps)
  const scope=changedSinceOpening(sim)?' · 仅本场同条件对比':''
  const summary=result+scope+best+comparison+benchmark+restored
  const updated=last===splitReference(laps)
  const separate=updated&&last!==laps.best&&laps.best===laps.previous?` · 整圈最佳第 ${laps.best.number} 圈`:''
  const notice=updated?` · ${last.reference?'已更新':'已建立'}分段参考${separate}`:' · '+referenceNotice(laps)
  if(!last.segments)return summary+' · 整圈有效'+incompleteNotice(last)+notice+nextTarget
  if(!last.reference)return summary+` · 末段 ${formatRaceTime(last.segments[2])}`+notice
  const change=formatChange(last.changes[2])
  const basis=updated?`第 ${last.reference} 圈`:`分段参考第 ${last.reference} 圈`
  return `${summary} · 末段较${basis}${change}${focus}${updated?notice:''}${nextTarget}`
}

function splitHighlight(milliseconds,index){
  if(milliseconds.length<2)return ''
  const value=milliseconds[index]
  if(!value)return ''
  const extreme=value<0?Math.min(...milliseconds):Math.max(...milliseconds)
  if(value!==extreme||milliseconds.indexOf(value)!==milliseconds.lastIndexOf(value))return ''
  return value<0?'提速最多':'失时最多'
}

function partialTimes(segments){
  return segments.map((seconds,index)=>`第 ${index+1} 段 ${formatRaceTime(seconds)}`).join(' · ')
}

function partialReview(number,segments,station){
  if(!segments?.length&&!station)return ''
  const measured=segments?.length?`${partialTimes(segments)}。仅供复盘。`:''
  return `<span style="flex-basis:100%">第 ${number} 圈停采前 · ${station?station+'。':''}${measured}</span>`
}

function splitProgressReview(last){
  if(!last.reference)return ''
  const halfway=splitDifference(last.segments[0]+last.segments[1],last.referenceTimes[0]+last.referenceTimes[1])
  const changes=[last.changes[0],halfway,last.totalChange]
  const labels=['第 1 段后','第 2 段后','冲线时']
  const progression=changes.map((change,index)=>{
    const preceding=changeMilliseconds(changes[index-1]??0)
    const current=changeMilliseconds(change)
    const ahead=preceding>0&&current<0?'转为领先':'领先'
    const behind=preceding<0&&current>0?'转为落后':'落后'
    return `${labels[index]}${formatChange(change,ahead,behind)}`
  })
  return `<div>第 ${last.number} 圈对第 ${last.reference} 圈的累计差距 · ${progression.join(' · ')}</div>`
}

function splitLocation(track,index){
  const length=track?.length
  if(!Number.isFinite(length)||length<=0)return ''
  const start=splitStation(1,length,index),end=splitStation(1,length,index+1)
  const range=`约 ${Math.round(start)}–${Math.round(end)} m`
  if(!Array.isArray(track.landmarks))return range
  const corners=new Map()
  for(const landmark of track.landmarks){
    const apex=landmark?.distance===0?length:landmark?.distance
    if(!Number.isFinite(apex)||apex<=start||apex>end||corners.has(apex))continue
    const mark=practiceCorner(track.landmarks,apex,length)
    const turn=String(mark.turn??'')
    if(/^[1-9][0-9]*[A-Z]?$/.test(turn))corners.set(apex,'T'+turn)
    else if(typeof mark.name==='string'&&mark.name&&(mark.direction==='L'||mark.direction==='R'))corners.set(apex,practiceName({},mark))
  }
  if(!corners.size)return range
  const stations=[...corners.keys()].sort((first,second)=>first-second)
  const turns=stations.length>1?`${corners.get(stations[0])} 至 ${corners.get(stations.at(-1))}`:corners.get(stations[0])
  return `${range} · 弯心 ${turns}`
}

function sectorBestReview(group){
  const summary=sectorBestSummary(group)
  if(!summary)return ''
  const {time,gain,best,sectors,count}=summary
  const source=sectors.map(({number,seconds},index)=>
    '第 '+(index+1)+' 段 '+formatRaceTime(seconds)+'（第 '+number+' 圈）').join(' · ')
  const difference=gain>1e-7?'比实际最快第 '+best.number+' 圈快 '+gapTime(gain):'实际最快第 '+best.number+' 圈已达到这一用时'
  return '<p style="margin:4px 0 6px"><b>滚动圈理论最快 '+formatRaceTime(time)+'</b> · '+difference+
    '<br>本场同条件 '+count+' 个完整有效滚动圈 · '+source+'<br>各段用时相加，仅供练习参考。</p>'
}

function completeSplitReview(laps,track){
  const {lastComplete:last,fastest,splitBest:best}=laps
  const common=best.segments.every((seconds,index)=>splitDifference(seconds,fastest[index].seconds)===0)
  const note=common?`最快完整圈（第 ${best.number} 圈）同时达到本场各段最佳。`:`最快完整圈为第 ${best.number} 圈。各段最佳取自不同圈次，仅作单段对照。`
  const target=last.reference?`<th scope="col">${last===best?'原':''}最快完整圈<br>第 ${last.reference} 圈</th>`:''
  const rows=fastest.map(({number,seconds},index)=>{
    const measured=last.segments[index]
    const versusBest=last.reference?`<br>${formatChange(last.changes[index])}`:''
    const reference=last.reference?`<td>${formatRaceTime(last.referenceTimes[index])}</td>`:''
    const mark=number===last.number&&last.reference?' · 新最佳':''
    const location=splitLocation(track,index)
    return `<tr><th scope="row">${index+1}${location?`<br><small>${location}</small>`:''}</th><td>${formatRaceTime(measured)}${versusBest}</td>${reference}<td>${formatRaceTime(seconds)}<br>第 ${number} 圈${mark}</td></tr>`
  }).join('')
  const caption=last.reference?'各段快慢以该圈开始前的最快完整圈为准':'首次建立完整分段参考'
  const title=last===best&&last.reference?'新最快完整圈':'最近完整圈'
  return `<div role="region" aria-label="分段成绩对照表" tabindex="0" style="width:100%;min-width:0;overflow-x:auto"><table style="width:100%;min-width:26em;text-align:center;font-size:12px;overflow-wrap:anywhere"><caption>${caption}</caption><thead><tr><th scope="col" style="width:25%">段</th><th scope="col">${title}<br>第 ${last.number} 圈</th>${target}<th scope="col">本场各段最佳</th></tr></thead><tbody>${rows}</tbody></table></div>${splitProgressReview(last)}<span>${note}仅统计同条件下三段齐全的有效圈。实时差值按同一完整参考圈计算。</span>`
}

function repeatedSplitLoss(recent,reference){
  const sample=recent.filter(lap=>lap.number!==reference.number)
  if(sample.length<3)return
  const losses=reference.segments.map((seconds,index)=>{
    const changes=sample.map(lap=>splitDifference(lap.segments[index],seconds))
    const slower=sample.filter((lap,position)=>changeMilliseconds(changes[position])>0)
    changes.sort((first,second)=>first-second)
    const middle=Math.floor(changes.length/2)
    const median=(changes[middle]+changes[Math.floor((changes.length-1)/2)])/2
    return {index,slower,median:changeMilliseconds(median),typical:seconds+median}
  })
  losses.sort((first,second)=>second.median-first.median)
  const {index,slower,median,typical}=losses[0]
  if(median<=0||median===losses[1].median||slower.length<=sample.length/2)return
  const lapNumbers=records=>records.map(lap=>lap.number).reverse().join('、')
  return {index,numbers:lapNumbers(slower),sample:lapNumbers(sample),median,typical,count:sample.length,reference:reference.number,seconds:reference.segments[index]}
}

function focusTarget(focus){
  return ` · 重点第 ${focus.index+1} 段，参考 ${formatRaceTime(focus.seconds)}`
}

function focusResult(focus,seconds){
  return ` · 重点段较近期中位数${formatChange(splitDifference(seconds,focus.typical))}`
}

function focusReview(sim,laps){
  if(!timingActive(sim))return ''
  const current=timingView(sim)
  const focus=laps?.focus
  if(!focus||current?.issue)return ''
  const completed=current?.segments.length??0
  const stage=completed>focus.index?'已通过':completed===focus.index?'当前':'稍后'
  const result=completed>focus.index?focusResult(focus,current.segments[focus.index]):''
  const scope=focusCutoff(sim,laps)
  const evidence=`${scope}近 ${focus.count} 个可比圈的中位数慢 ${gapTime(focus.median/1000)}`
  return `<span style="flex-basis:100%"><b>${stage}重点段 · 第 ${focus.index+1} 段</b> · ${evidence} · 第 ${focus.reference} 圈参考 ${formatRaceTime(focus.seconds)}${result}</span>`
}

function splitLossReview(focus,track){
  if(!focus)return ''
  const {index,numbers,sample,median,count,reference}=focus
  const location=splitLocation(track,index)
  const section=`第 ${index+1} 段${location?`（${location}）`:''}`
  const slower=numbers===sample?'全部':`其中第 ${numbers} 圈`
  return `<div><b>反复失时 · ${section}</b><br>以最快完整圈（第 ${reference} 圈）为参考，统计最近 ${count} 个可比圈（第 ${sample} 圈）。${slower}在这一段较慢，失时中位数为 ${gapTime(median/1000)}，三段中最大。</div>`
}

function recentSplitReview({recent,focus:priority,splitBest},track){
  if(!recent||recent.length<3)return ''
  const rangeOf=(times,split=false)=>timeDifference(Math.max(...times),Math.min(...times),split)
  const ranges=recent[0].segments.map((seconds,index)=>rangeOf(recent.map(lap=>lap.segments[index]),true))
  const spread=ranges.map(changeMilliseconds)
  const largest=Math.max(...spread)
  const segments=spread.flatMap((value,index)=>value===largest?[index+1]:[])
  const focus=largest?`第 ${segments.join('、')} 段${segments.length>1?'并列':''}波动最大，最快和最慢相差 ${gapTime(largest/1000)}。`:'各段最快和最慢的差距均不足 1 毫秒。'
  const referenceInTable=recent.some(lap=>lap.number===splitBest.number)
  const rows=recent.map(lap=>{
    const cells=[...lap.segments,lap.time].map((seconds,index)=>{
      const target=lap.focus
      const time=formatRaceTime(seconds)
      if(target?.index!==index)return `<td>${time}</td>`
      const delta=formatChange(splitDifference(seconds,target.typical))
      return `<td><b>${time}</b><br><small>重点段${delta}<br>此前 ${target.count} 个可比圈<br>中位数 ${formatRaceTime(target.typical)}</small></td>`
    }).join('')
    const source=lap.number===splitBest.number?'<br><small>参考圈</small>':''
    return `<tr><th scope="row">${lap.number}${source}</th>${cells}</tr>`
  }).join('')
  const range=rangeOf(recent.map(lap=>lap.time))
  const footer=[...ranges,range].map(seconds=>`<td>${seconds?gapTime(seconds):'持平'}</td>`).join('')
  const loss=splitLossReview(priority,track)
  const exclusion=priority&&referenceInTable?'极差包含参考圈，失时统计不含参考圈。':''
  return `<div role="region" aria-label="近期完整圈对照表" tabindex="0" style="width:100%;min-width:0;overflow-x:auto"><table style="width:100%;table-layout:auto;text-align:center;font-size:12px;white-space:nowrap"><caption style="white-space:normal">同条件下最近 ${recent.length} 个完整有效圈 · ${focus}${exclusion}</caption><thead><tr><th scope="col">圈次</th><th scope="col">第 1 段</th><th scope="col">第 2 段</th><th scope="col">第 3 段</th><th scope="col">整圈</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">极差</th>${footer}</tr></tfoot></table></div>${loss}`
}

function sameDisplay(times,split=false){
  const shown=new Map()
  for(const seconds of times){
    if(!Number.isFinite(seconds))continue
    const milliseconds=displayMilliseconds(seconds)
    if(shown.has(milliseconds)&&timeDifference(seconds,shown.get(milliseconds),split)!==0)return true
    shown.set(milliseconds,seconds)
  }
  return false
}

function timingPrecision({recent=[],latest,previous,best,splitBest,lastComplete,fastest}){
  if(sameDisplay([latest?.time,previous?.time,best?.time,splitBest?.time,...recent.map(lap=>lap.time)]))return true
  return fastest?.some(({seconds},index)=>sameDisplay([seconds,lastComplete.referenceTimes?.[index],splitBest.segments[index],...recent.map(lap=>lap.segments[index])],true))
}

function stopStage({stopped,reason}){
  const stage=stopped?` · 第 ${stopped} 段停采`:''
  return stage+(reason?`（${reason}）`:'')
}

function firstChange(lap){
  return lap.firstChange?` · 首次变化为${lap.firstChange}`:''
}

function mixedLapReview(lap){
  return `第 ${lap.number} 圈 ${formatRaceTime(lap.time)} · 计时条件已改变${firstChange(lap)}${stopStage(lap)}，该圈不参与同条件对比。`
}

function splitOmissionReview(laps,pending=[]){
  if(!laps?.omissions?.length&&!pending.length)return ''
  const earliest=laps?.recent?.length===5?laps.recent.at(-1).number:0
  const records=pending.length?[...pending,...laps?.omissions??[]].slice(0,5):laps.omissions
  const recent=records.filter(entry=>entry.number>earliest)
  const omitted=recent.filter(entry=>entry.number!==laps?.completed&&entry.number!==laps?.latest?.number)
  if(!omitted.length)return ''
  const repeated=[]
  for(const entry of recent){
    if(!entry.stopped||!entry.reason||entry.status==='计时条件已改变')continue
    const matching=repeated.find(group=>group.stopped===entry.stopped&&group.reason===entry.reason)
    if(matching)matching.numbers.unshift(entry.number)
    else repeated.push({stopped:entry.stopped,reason:entry.reason,numbers:[entry.number]})
  }
  const pattern=repeated.filter(group=>group.numbers.length>1).map(({stopped,reason,numbers})=>
    `<div>第 ${numbers.join('、')} 圈均在第 ${stopped} 段停采（${reason}）。</div>`
  ).join('')
  const rows=omitted.map(entry=>{
    const {number,status,partial,time,station}=entry
    const result=Number.isFinite(time)&&number!==laps?.best?.number?` ${formatRaceTime(time)}`:''
    const details=[station,partial?.length&&partialTimes(partial)].filter(Boolean).join(' · ')
    const sampled=details?`<br>停采前 · ${details}`:''
    return `<li>第 ${number} 圈${result} · ${status}${firstChange(entry)}${stopStage(entry)}${sampled}</li>`
  }).join('')
  return `<div style="flex-basis:100%">${pattern}此前未计入分段对比的圈次（最近 ${omitted.length} 条）<ul style="margin:4px 0;padding-inline-start:1.3em">${rows}</ul></div>`
}

function timingHistory(laps,history,track,pending){
  const fastest=laps?.fastest
  const omissions=splitOmissionReview(laps,pending)
  if(!fastest&&!history&&!omissions)return ''
  const title=fastest?'圈速历史与各段最佳':'圈速历史'
  const precision=laps&&timingPrecision(laps)?'<span>用时显示到毫秒，快慢按舍入前的用时判定。</span>':''
  const record=fastest?completeSplitReview(laps,track)+sectorBestReview(laps.rollingSectorBest)+recentSplitReview(laps,track):''
  return `<details class="race-order" style="flex-basis:100%;min-width:0;font-size:13px"><summary>${title}</summary><div style="display:flex;flex-wrap:wrap;gap:5px 12px">${history}${precision}${record}${omissions}</div></details>`
}

function finalSplitTarget(sim,laps,elapsed,review=false){
  const opening=openingBest(sim),best=laps?.best
  if(!opening&&!best)return ''
  const saved=opening&&(!best||opening<best.time)
  const time=saved?opening:best.time
  const source=saved?'出发前个人最佳':`本场第 ${best.number} 圈的整圈最佳`
  if(sim.time>=time){
    const over=timeDifference(sim.time,time)
    return over>0?` · 本圈用时已超过${source} ${gapTime(over)}`:` · 本圈用时已达到${source}`
  }
  const target=timeDifference(time,elapsed)
  const remaining=review&&sim.time-elapsed>=.001?`，末段已用 ${gapTime(timeDifference(sim.time,elapsed))}，还剩 ${gapTime(timeDifference(time,sim.time))}`:''
  return ` · 追平${source}需末段总用时${target<.001?'不足 1 毫秒':`约 ${formatRaceTime(target)}`}${remaining}`
}

function splitReview(sim,laps){
  const current=timingView(sim),best=splitReference(laps),last=laps?.lastComplete
  const active=current?.segments.length>0
  const next=timingActive(sim)?nextSplitFor(current):0
  const distance=timedSplitDistance(sim,sim.path?.track?.length,next)
  const repeated=repeatedTimingLine(sim,sim.path?.track?.length,next)
  const repeats=repeatedStarts(sim)
  const crossed=repeated&&!repeats?returnPointFor(sim,current,true):0
  const retreat=repeats?' · '+returnLineNotice(repeats):crossed?` · 再次通过分段 ${crossed} 不会重复计时`:''
  const ahead=retreat+(next&&distance>0&&Number.isFinite(distance)&&!drivingBackwards(sim)?` · 距${next===3?'计时线':`分段 ${next}`} ${Math.ceil(distance)} m`:'')
  const waiting=next===1&&(sim.started||best)
  const progress=current?.issue?`<span style="flex-basis:100%"><b>第 ${sim.lap} 圈${timedStopDescription(sim)}。</b>${timingDistance(sim)}${splitRestart(best)}</span>`:waiting?`<span style="flex-basis:100%">第 ${sim.lap} 圈首段尚未完成${ahead}</span>`:''
  const lap=active?current:last
  if(!lap?.segments)return {live:progress,history:''}
  const reference=active?best?.number:last.reference
  const comparison=reference?` · 对比${active?'':'当时'}分段参考第 ${reference} 圈`:''
  const previous=sim.valid&&last?.number===sim.lap-1
  const recovered=!active&&last.recoveredFrom&&previous
  const recovery=recovered&&last.recoveredChanges?`<span style="flex-basis:100%">较上次${last.returning?'同条件':''}完整记录第 ${last.recoveredFrom} 圈${last.recoveredChanges.map((delta,index)=>` · 第 ${index+1} 段${formatChange(delta)}`).join('')}</span>`:''
  const changes=active?(best?lap.segments.map((seconds,index)=>splitDifference(seconds,best.segments[index])):[]):last.changes??[]
  const compared=!active&&reference&&previous&&(reference===laps.previous?.number||reference===last.priorBest?.number)
  const total=!active&&reference&&!compared?' · 整圈'+formatChange(last.totalChange):''
  const cumulative=active?cumulativeChange(current,best):''
  const through=active&&lap.segments.length===2?`<span style="flex-basis:100%">前两段用时 ${formatRaceTime(current.elapsed)}${cumulative?` · <b>${cumulative}</b>`:''}${finalSplitTarget(sim,laps,current.elapsed,true)}</span>`:''
  const milliseconds=changes.map(changeMilliseconds)
  const entries=lap.segments.map((seconds,index)=>{
    const change=active&&lap.segments.length===1?cumulative:changes[index]==null?'':'单段'+formatChange(changes[index])
    const highlight=splitHighlight(milliseconds,index)
    const note=highlight?`<strong style="display:block;color:var(--accent)">${highlight}</strong>`:''
    return `<span style="flex:1 1 7em;min-width:0;overflow-wrap:anywhere">第 ${index+1} 段<b style="display:block;font-variant-numeric:tabular-nums">${formatRaceTime(seconds)}</b>${change}${note}</span>`
  }).join('')
  const number=`第 ${lap.number} 圈`
  const source=active?`${number} · 截至分段 ${lap.segments.length}${ahead}`:`${previous?'上圈分段':'历史有效分段'} · ${number}`
  const rows=`<div style="flex-basis:100%;font-size:12px;color:var(--muted)">${source}${comparison}${total} · 三等分参考，非官方计时点</div>${through}<div style="display:flex;flex-wrap:wrap;flex-basis:100%;min-width:0;gap:4px;font-size:12px;text-align:center;text-wrap:balance">${entries}</div>${recovery}`
  return active?{live:progress+rows,history:''}:{live:progress,history:rows}
}

function timingDistance(sim){
  const remaining=sim.lap*sim.path?.track?.length-sim.progress
  if(!Number.isFinite(remaining)||remaining<=0)return ''
  const direction=drivingBackwards(sim)?'沿赛道正向，':''
  const note=returnLineNotice(repeatedStarts(sim))
  const point=practiceStart(sim)&&!note?'计时起点':'下一圈'
  return `${note?`${note}，沿赛道正向`:direction}距${point} ${Math.ceil(remaining)} m。`
}

function practiceName(sim,corner){
  const name=corner?.name||sim.practiceLabel
  const turn=corner?.turn?'T'+corner.turn:''
  const context=[turn,name!==turn?name:''].filter(Boolean).join(' ')
  return context.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}

function drivingConditions(conditions){
  return [conditions&1?'湿地':'干地',conditions&2?'辅助制动':'自主制动',conditions&4?'稳定辅助开':'稳定辅助关',conditions&8?'车损开':'车损关',conditions&16?'胎耗开':'胎耗关',...(conditions&32?['燃油消耗开']:[]),...(conditions&64?['发动机冷却开']:[])]
}

function otherTimedConditions(sim,prior,laps){
  if(!prior||prior===laps&&prior.profiles.length===1)return ''
  const current=timingProfile(sim)
  const records=prior.profiles.filter(record=>record!==laps&&(record.best||record.omissions?.length))
  if(!records.length)return ''
  records.sort((first,second)=>second.completed-first.completed)
  const rows=records.map(record=>{
    const {best,latest,profile}=record
    const reference=splitReference(record)
    const source=reference&&reference===best?'兼分段参考':reference?`分段参考第 ${reference.number} 圈`:'未建立分段参考'
    const result=best?`整圈最佳第 ${best.number} 圈 <b>${formatRaceTime(best.time)}</b>${best!==latest&&!best.segments?'（分段不全）':''} · ${source}`:'尚无同条件有效圈'
    const recent=latest===best?'':` · 最近有效第 ${latest.number} 圈 ${formatRaceTime(latest.time)}`
    const incomplete=incompleteNotice(latest)
    const last=record===prior?'':record.mixed?mixedLapReview(record.mixed):record.invalid?invalidStreak(record):''
    const samples=(record.invalid?partialReview(record.completed,record.partial,record.station):'')+partialReview(latest?.number,latest?.partial,latest?.station)
    const omitted=splitOmissionReview(record)
    return `<li>${timingChanges(current,profile)}<br>${result}${recent}${incomplete}${last?`<br>${last}`:''}${samples?`<div style="display:grid">${samples}</div>`:''}${omitted}</li>`
  }).join('')
  return `<details class="race-order" style="flex-basis:100%;min-width:0;font-size:13px"><summary>其他条件下的本场记录（${records.length} 组）</summary>仅列出相对当前设置的变化，各组独立计时。中途更改条件的圈次按过线时的设置归组。<ul style="margin:4px 0;padding-inline-start:1.3em">${rows}</ul></details>`
}

function practiceContext(name,conditions){
  const settings=drivingConditions(conditions)
  if(name)settings.unshift(name)
  return `<div style="max-width:100%;margin-bottom:6px;font-size:13px;overflow-wrap:anywhere;text-wrap:balance;color:var(--muted)">${settings.join(' · ')}</div>`
}

function practiceArchiveContext(sim,goal,key){
  let identity
  try{identity=JSON.parse(key)}catch{}
  if(!Array.isArray(identity)||identity.length!==10)return {conditions:goal.conditions??practiceConditions(sim.settings,sim.fuel,sim.car),details:''}
  const track=sim.path?.track
  const car=goal.practiceCar??sim.car
  const trackId=identity[0],recordId=identity[1],length=identity[2]
  const start=identity[6],end=identity[7],carId=identity[8],conditions=identity[9]
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const point=value=>{
    const station=((value%length)+length)%length
    return Math.round(station)
  }
  const trackName=track?.id===trackId&&(track.recordId??null)===recordId?track.title||track.id:trackId
  const carName=car?.id===carId?car.name||car.id:carId
  const phase=start===length?'从计时线起':end===length?'至计时线止':start>length?'第 2 圈':start<length&&end>length?'跨计时线':''
  const sample=Number.isFinite(start)&&Number.isFinite(end)&&Number.isFinite(length)&&length>0
    ?` · 采样 ${point(start)}→${point(end)} m${phase?`（${phase}）`:''}`:''
  const labels=[trackName!=null&&`赛道 ${escape(trackName)}`,carName!=null&&`车辆 ${escape(carName)}`].filter(Boolean).join(' · ')
  const details=labels||sample?`<div style="font-size:12px;color:var(--muted);margin-bottom:6px">${labels}${sample}</div>`:''
  return {conditions:Number.isSafeInteger(conditions)?conditions:goal.conditions??practiceConditions(sim.settings,sim.fuel,sim.car),details}
}

function practiceReview(sim){
  const goal=practiceGoal(sim)
  if(!goal)return ''
  const sample=practiceRuns.get(goal)
  if(goal.pendingLine&&!goal.interrupted)return '<div style="margin-bottom:8px;font-size:13px">已过计时线，正在采集跨线练习数据。</div>'
  const complete=sample?.complete
  const visible=practiceReviewVisible(sim,goal)
  if(!visible&&!complete&&!goal.interrupted)return ''
  const run=complete?sample:practiceSpeeds(sim,goal)
  const reset=sim.practiceStartSerial!=null&&sim.practiceStartSerial!==sim.resetSerial
  const reason=goal.interrupted||sample?.invalid||(!complete&&reset?'车辆已复位':!complete&&sample?practiceIssue(sim):'')
  const attempt=goal.attempt?`第 ${goal.attempt} 次练习`:'弯道练习'
  const archive=!visible||complete||reason||goal.passed&&!run&&sim.started
  const name=practiceName(sim,goal.corner)
  const storageKey=goal.historyCleared?null:goal.key??sample?.key??practiceKey(sim,goal,goal.window)
  const archiveContext=practiceArchiveContext(sim,goal,storageKey)
  const storageFeedback=practiceStorageFeedback(storageKey,archiveContext.details,goal)
  let details=practiceContext(archive?'':name,archiveContext.conditions)
  let summary=name?`${name} · ${attempt}`:attempt
  if(storageFeedback.label)summary+=' · '+storageFeedback.label
  if(run){
    if(complete){
      summary+=run.historyCleared&&run.exit?` · 练习段 <b>${formatRaceTime(run.duration)}</b> · 历史已清空，本次未保存`:run.recorded?` · 练习段 <b>${formatRaceTime(run.duration)}</b>`:run.exit?' · 数据不足，未计入对比':` · 弯心 ${practiceKmh(run.apex)} km/h`
      if(run.previous){
        const same=run.previous===run.priorBest
        const previous=same?`上次有效兼${run.bestDifference<0?'原':''}整段最佳`:'上次有效'
        summary+=` · 较${previous}（第 ${run.previous.attempt} 次）${practiceTimeChange(run.duration,run.previous.duration)}`
        if(run.bestDifference===0)summary+=' · 追平整段最佳'
        else if(run.bestDifference<0)summary+=` · 刷新整段最佳${same?'':`（较第 ${run.priorBest.attempt} 次${formatChange(run.bestDifference)}）`}`
        else if(!same)summary+=` · 较整段最佳（第 ${run.priorBest.attempt} 次）${formatChange(run.bestDifference)}`
      }else if(run.recorded)summary+=' · 首次有效，已记为整段最佳'
      if(reason){
        const outcome=practiceOutcome(goal)
        summary+=` · 通过后${reason}${run.recorded||!run.exit?'，'+outcome:''}`
        details+=`<div style="margin-bottom:6px">通过练习段后${reason}。${outcome}。</div>`
      }
    }
    details+=practiceSpeedReview(sim,goal,run)
    if(run.recorded)details+=previousStop(goal.previousStop)
  }else{
    if(!reason&&!goal.passed&&Number.isFinite(sample?.crossing)){
      details+=`<div style="font-size:13px;margin-bottom:8px">${practiceLineReview(goal,sample)}</div>`
    }
    if(goal.beforeStart){
      summary+=' · 起步前已复位'
      details+='<div style="font-size:13px;margin-bottom:8px">起步前已复位，未计入练习次数。请从弯前重新起步。</div>'
    }else if(reason||goal.passed&&sim.started){
      const stage=goal.stoppedAt?`在${goal.stoppedAt}`:''
      summary+=` · ${stage}中断（${reason||'采样不完整'}）`
      const lastSample=goal.lastSample?`${goal.lastSample}。`:''
      const partial=goal.partial?`<br>${goal.partial}（仅供复盘）。`:''
      details+=`<div style="font-size:13px;margin-bottom:8px">${attempt}${stage}中断（${reason||'采样不完整'}），未更新参考记录。${lastSample}请从弯前重新起步。${partial}</div>`
    }
    details+=previousPractice(sim,goal,!archive)
  }
  details+=storageFeedback.details
  details+=practiceRetries(sim,goal)
  if(!archive)return details
  return `<details class="race-order" style="margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere"><summary>${summary} · 查看复盘</summary>${details}</details>`
}

function timedReview(sim){
  const prior=timedLaps.get(sim)
  const laps=timingHistoryFor(sim)
  const splits=splitReview(sim,laps)
  const goal=practiceGoal(sim)
  const point=practiceTargetInfo(sim,goal)
  const target=point&&!point.exit?`${drivingBackwards(sim)?'沿赛道正向，':''}距${point.crossing&&!point.line?'跨线':''}${point.point} ${point.remaining} m。`:''
  if(practiceStart(sim)){
    const count=timedResetCount(sim,prior)
    const reset=count>1?`起步段已复位 ${count} 次。`:count?'起步段已复位。':''
    const timing=point?.line?`${point.line}。`:timingDistance(sim)
    const start=repeatedStarts(sim)?'进入第 2 圈后开始完整圈计时':'首次过线后开始完整圈计时（第 2 圈）'
    const practice=goal?.window.exit&&!goal.interrupted?'练习段用时单独统计。':''
    return `<div style="margin-bottom:10px;font-size:13px">${reset}${target}${timing}起步段不计圈速，${start}。${practice}</div>`
  }
  const invalid=sim.valid===false
  const reference=splitReference(laps)
  const personal=personalReview(sim,laps)
  const changed=changedSinceOpening(sim)
  const resumed=restoredOpening(sim)
  const switched=changed||resumed||prior!==laps||laps?.profiles.length>1
  const storage=changed?'与发车条件不同，完整有效圈只在本场同条件下比较，不更新发车时的个人最佳。':'仅对比同条件圈速。'
  const conditionTitle=resumed&&timedInterruption(sim)!=='计时条件已改变'?'已恢复发车条件':'当前条件'
  const conditions=switched?`<span style="flex-basis:100%">${conditionTitle} · ${drivingConditions(practiceConditions(sim.settings,sim.fuel,sim.car)).join(' · ')}。${storage}</span>`:''
  if(sim.started===false&&!invalid&&!laps?.completed)return `<div style="margin-bottom:10px;font-size:13px">等待起步，起步后开始整圈计时并采集三段用时。${conditions}${personal}</div>`
  const establishing=timingActive(sim)&&!reference&&!timingView(sim)?.issue
  const lastNumber=sim.lap-1
  const lost=missingTimedLaps.get(sim)
  const entry=lost?.completed===lastNumber&&sameTimingProfile(sim,lost.profile)?lost.entry:null
  const missing=lastNumber>(prior?.completed??(sim.practiceTarget!=null?1:0))&&Number.isSafeInteger(lastNumber)&&!completeLapRecord(sim)?
    sim.lastValid===false?`第 ${lastNumber} 圈无效，用时未记录。`:`第 ${lastNumber} 圈缺少完整圈速记录${entry?firstChange(entry)+stopStage(entry):''}，未计入最佳圈。`:''
  if(!conditions&&!laps?.latest&&!laps?.omissions?.length&&!prior?.invalid&&!prior?.mixed&&!splits.live&&!invalid&&!establishing&&!target&&!missing)return ''
  const current=Number.isSafeInteger(sim.lap)?`第 ${sim.lap} 圈`:'本圈'
  const pending=establishing&&!personal?'三段齐全且整圈有效后建立分段参考。':''
  const restart=splitRestart(reference)
  const message=missing+target+(invalid?`<b>${current}${timedStopDescription(sim)}。</b>${timingDistance(sim)}${restart}`:pending)
  const notice=message?`<span style="flex-basis:100%">${message}</span>`:''
  const skipped=laps?.latest?.skipped
  const resetLaps=laps?.latest?.resetLaps
  const interval=skipped?`${switched?'同条件下，':''}${laps.previous?'两次有效圈之间':'首次有效圈前'}跳过 ${skipped} 个无效圈`+(resetLaps?`（其中 ${resetLaps} 圈曾复位）`:''):''
  const mixed=prior?.mixed?mixedLapReview(prior.mixed):''
  const invalidHistory=prior?.invalid?(prior===laps?'':`此前条件（${drivingConditions(prior.profile.conditions).join(' · ')}）下，`)+invalidStreak(prior):''
  const status=mixed||invalidHistory?`<span style="flex-basis:100%">${mixed||invalidHistory}</span>`:''
  const stopped=stoppedSample(sim,timingView(sim)??currentSplits.get(sim))
  const partial=stopped?partialReview(sim.lap,stopped.partial,stopped.station):''
  const skippedHistory=interval?`<span style="flex-basis:100%">${interval}</span>`:''
  const latest=laps?.latest,best=laps?.best
  const showPrevious=latest?.number===sim.lap-1&&!invalid
  const comparison=latest?timedComparison(laps,showPrevious):''
  const incomplete=latest&&!latest.segments?`${incompleteNotice(latest)} · ${referenceNotice(laps)}`:''
  const restored=showPrevious?splitRecovery(latest):''
  const record=latest?timedBestLabel(latest,laps)+(latest===best?personalMilestone(latest,openingBest(sim)):''):''
  const scope=switched?'同条件下':''
  const summary=latest?`<span>${scope}最近有效圈 · 第 ${latest.number} 圈 <b>${formatRaceTime(latest.time)}</b>${record}${restored}${incomplete}</span>`:''
  const change=comparison?`<span>第 ${latest.number} 圈${comparison}</span>`:''
  const benchmark=best&&best!==latest?`<span>${scope}本场整圈最佳 · 第 ${best.number} 圈 <b>${formatRaceTime(best.time)}</b>${best.segments?'':'（分段不全）'}</span>`:''
  const source=latest?splitSourceReview(laps,showPrevious):''
  const lastIssue=laps?.mixed?mixedLapReview(laps.mixed):laps?.invalid?invalidStreak(laps):''
  const earlier=prior!==laps&&lastIssue?`<span style="flex-basis:100%">上次使用当前条件时，${lastIssue}</span>`:''
  const lostSample=missing&&entry?partialReview(lastNumber,entry.partial,entry.station):''
  const sampled=lostSample+earlier+(laps?.invalid?partialReview(laps.completed,laps.partial,laps.station):'')+partialReview(latest?.number,latest?.partial,latest?.station)
  const history=timingHistory(laps,(reference?personal:'')+skippedHistory+change+benchmark+source+sampled+splits.history,sim.path?.track,entry?lost.history:undefined)
  const others=otherTimedConditions(sim,prior,laps)
  return `<div style="display:flex;flex-wrap:wrap;gap:2px 12px;margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums">${notice}${conditions}${splits.live}${focusReview(sim,laps)}${partial}${status}${summary}${reference?'':personal}${history}${others}</div>`
}

function finishGap(seconds){
  return formatChange(seconds,'比你早','比你晚','同时冲线 · 你排在前')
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
  if(length-rest<=0.5)return '近 '+(laps+1)+' 圈'
  const distance=rest<0.1?'不足 0.1 米':(rest<9.95?rest.toFixed(1):Math.round(rest))+' 米'
  return laps?laps+' 圈 '+distance:distance
}

function leaderComparison(entry,leader,player,length,gaps){
  if(!leader||entry.unconfirmed)return ''
  if(entry.driver===leader.driver)return '首位冲线'
  if(entry.finished&&entry.time===leader.time)return player===leader?'':'与首车同时冲线'
  const gap=gaps?.[entry.driver]
  const details=[]
  if(entry.finished&&player!==leader&&entry!==player)details.push('落后首车 '+gapTime(timeDifference(entry.time,leader.time)))
  if(gap>0&&player!==leader){
    const snapshot=entry.finished?'首车冲线时落后约 ':'首车冲线时约剩 '
    details.push(snapshot+distanceGap(gap,length))
  }
  return details.join(' · ')
}

function leaderSummary(entries,player,length,sim){
  const leader=entries[0]
  if(leader.finished){
    const tied=entries.filter(entry=>entry.finished&&entry.time===leader.time)
    const same=tied.length>1
    const names=tied.map(entry=>entry.driver?'对手 '+entry.driver:'你').join('、')
    if(!player.finished){
      const elapsed=timeDifference(player.time,leader.time)
      const since=elapsed>0?`，距今 ${gapTime(elapsed)}`:''
      const remaining=length*eventLaps(sim)-player.distance
      const distance=player.lap===eventLaps(sim)||remaining<=length?`${Math.ceil(remaining)} m`:distanceGap(remaining,length)
      return `${names}${same?'同时':''}率先冲线${since}，你当前还剩 ${distance}`
    }
    if(leader===player){
      const second=entries[1]
      if(!second?.finished){
        if(!second||entries.some(entry=>entry.lapsBehind==null&&!entry.finished))return ''
        return `你率先冲线，当时领先暂列第二名的对手 ${second.driver} 约 ${distanceGap(-second.gap,length)}`
      }
      if(timeDifference(second.time,player.time)<.001)return ''
      return `你率先冲线，领先第二名对手 ${second.driver} ${gapTime(timeDifference(second.time,player.time))}`
    }
    const gap=timeDifference(player.time,leader.time)
    return (same?`${names} 同时率先冲线，你晚 `:`你比首位冲线的${names} 晚 `)+gapTime(gap)
  }
  if(leader===player||!player.time)return ''
  const gap=lapDistance(leader.distance-player.distance,length)
  return gap>0?`落后领跑的对手 ${leader.driver} ${distanceGap(gap,length)}`:''
}

export function raceDistanceLeft(sim){
  const length=sim.path?.track?.length
  const remaining=eventLaps(sim)*length-sim.progress
  if(!sim.settings?.race||sim.finished||!(length>0)||!Number.isFinite(remaining)||remaining<=0)return ''
  const distance=sim.lap===eventLaps(sim)?`${Math.ceil(remaining)} m`:distanceGap(remaining,length)
  return (reverseMotion(sim)?'沿赛道正向还剩 ':'你还剩 ')+distance
}

const raceMarkers={
  reported:{color:'#ffdc57',label:'已冲线，用时待确认',layer:0,shape:'ring',uncertain:true,reported:true},
  uncertain:{color:'#aebac9',label:'成绩待确认',layer:0,shape:'dot',uncertain:true},
  finished:{color:'#aebac9',label:'已冲线',layer:0,shape:'ring'},
  chasing:{color:'#ff9a44',label:'未冲线，同圈追赶',layer:2,shape:'dot'},
  lapped:{color:'#4fcaff',label:'未冲线，已被你套圈',layer:1,shape:'down'},
  missing:{color:'#aebac9',label:'未冲线，余程未知',layer:0,shape:'dot',uncertain:true},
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

function finishMarker(entry){
  if(entry.reportedFinish)return raceMarkers.reported
  if(entry.reportedPending)return raceMarkers.missing
  if(entry.unconfirmed)return raceMarkers.uncertain
  if(entry.finished)return raceMarkers.finished
  if(entry.lapsBehind==null)return raceMarkers.missing
  return entry.lapsBehind?raceMarkers.lapped:raceMarkers.chasing
}

function raceRelation(entry,length){
  if(entry.finished||!entry.driver||entry.unconfirmed)return ''
  if(entry.lapsBehind!=null)return entry.lapsBehind?`被你套 ${entry.lapsBehind} 圈`:'同圈追赶'
  if(!Number.isFinite(entry.gap))return ''
  const meters=Math.abs(entry.gap)
  const laps=fullLaps(meters,length)
  const side=entry.gap>0?'领先':'落后'
  if(laps){
    if(laps*length===meters)return `${side}整整 ${laps} 圈`
    if(entry.along!==undefined){
      return meters-laps*length<length/2?`${side} ${laps} 圈多`:`${side}近 ${laps+1} 圈`
    }
    return `${side}至少 ${laps} 圈`
  }
  if(entry.along!==undefined)return `${side}近一圈，未套圈`
  return ''
}

export function nearbyRaceRelation(gap,length,rank=0,player=0){
  if(!Number.isFinite(gap)||!Number.isFinite(length)||!(length>0))return '记录待确认'
  if(gap===0)return rank?`P${rank}，进度相同`:'进度相同'
  const distance=Math.abs(lapDistance(gap,length))
  const laps=fullLaps(distance,length)
  if(laps)return gap>0?`已套你 ${laps} 圈`:`被你套 ${laps} 圈`
  if(distance>=length/2){
    const margin=length-distance
    const distanceText=margin<=Math.min(60,length/4)?'近一圈':'至少半圈'
    return `${gap>0?'领先你':'落后你'}${distanceText}，未套圈`
  }
  if(!rank||!player)return '未套圈'
  if(rank===player-1)return `前一名 P${rank}`
  if(rank===player+1)return `后一名 P${rank}`
  return `同圈 P${rank}`
}

export function blueFlagGap(lead,speed,length,remaining=Infinity){
  lead=lapDistance(lead,length)
  const laps=Math.round(lead/length)
  const gap=laps*length-lead
  const beforeFinish=remaining-gap>Number.EPSILON*length*8
  return laps>0&&speed>=5&&gap>0&&beforeFinish&&gap<=Math.max(8,speed*1.2)?gap:Infinity
}

export function nearbyLapGap(gap,speed,length,remaining){
  const laps=Math.round(gap/length)
  if(!laps)return
  const along=gap-laps*length
  if(Math.abs(along)<=Math.min(60,length/4)||Number.isFinite(blueFlagGap(Math.abs(gap),speed,length,remaining)))return along
}

export function mapRivalMarker(sim,index,length,location){
  const rival=sim.rivals?.[index]
  if(!sim.finished){
    if(location)location.lapGap=undefined
    if(!liveRankKnown(rival,sim.clock))return rival?.finished===true?raceMarkers.reported:rival?.finished===false?raceMarkers.missing:raceMarkers.uncertain
    if(rival.finished)return raceMarkers.finished
    const gap=location?.gap??lapDistance(rival.distance-sim.progress,length)
    if(Math.abs(gap)<length/2)return raceMarkers.racing
    const remaining=eventLaps(sim)*length-Math.max(rival.distance,sim.progress)
    const lapGap=nearbyLapGap(gap,gap>0?rival.speed:sim.speed,length,remaining)
    if(location)location.lapGap=lapGap
    return rivalMarker(false,gap,length,lapGap!==undefined)
  }
  return finishMarkerFor(sim,index,finishRecord(sim,index))
}

function finishMarkerFor(sim,index,last){
  const recorded=last?.byDriver?.[index+1]
  if(recorded)return finishMarker(recorded)
  if(last)return raceMarkers.uncertain
  const rival=sim.rivals?.[index]
  if(typeof rival?.finished!=='boolean')return raceMarkers.uncertain
  if(rival.finished&&!finishTimeKnown(rival,sim.clock))return raceMarkers.reported
  return rival.finished?raceMarkers.finished:raceMarkers.missing
}

function pendingStage(entry,length){
  if(!Number.isInteger(entry.unfinished)||entry.unfinished<1||entry.unfinished>entry.total||!Number.isFinite(entry.distance))return ''
  if(entry.simultaneous)return '你冲线时恰好完成第 '+entry.simultaneous+' 圈'
  const number=entry.total+1-entry.unfinished
  if(entry.returned){
    const repeated=Math.ceil(lapDistance(entry.returnDistance,length)/length)
    return `第 ${number} 圈，已退回本圈起点前 ${Math.ceil(entry.returnDistance)} m，${returnLineNotice(repeated)}`
  }
  if(entry.distance<0)return `距离首圈起点 ${Math.ceil(-entry.distance)} m`
  const progress=entry.distance/length-(number-1)
  if(progress<=Number.EPSILON*8)return `第 ${number} 圈起点`
  const percent=progress<.01?'不足 1%':progress>=.995?'超过 99%':`约 ${Math.round(progress*100)}%`
  return `第 ${number} 圈已跑${percent}`
}

function comparison(entry,player,length,ahead,leader,distance,aheadDistance){
  if(!entry.driver){
    const time=`<span class="player-time">${formatRaceTime(player.time)}</span>`
    if(!player.finished)return player.time>0?'已用时 '+time:'等待起步'
    const result='已冲线 · '+time
    if(!leader||!ahead?.finished||leader===ahead)return result
    const interval=timeDifference(player.time,ahead.time)
    return interval<.001?result:`${result}<small class="finish-detail">落后前一名对手 ${ahead.driver} ${gapTime(interval)}</small>`
  }
  if(entry.finished){
    const time=formatRaceTime(entry.time)
    const difference=timeDifference(entry.time,player.time)
    const gap=player.finished?finishGap(difference):difference<0?`冲线已过 ${gapTime(-difference)}`:'刚刚冲线'
    const status=`<span class="finish-time">${time}</span> <span>${gap}</span>`
    const nearby=entry.near?`<small class="finish-detail">冲线后 · ${nearDescription(entry)}</small>`:''
    if(!ahead?.finished||!ahead.driver)return status+nearby
    const interval=timeDifference(entry.time,ahead.time)
    if(interval>=.001&&(!leader||leader===ahead))return status+nearby
    const detail=interval===0?'与前车同时冲线':interval<.001?'比前车晚不足 1 毫秒':`比前一名对手 ${ahead.driver} 晚 ${gapTime(interval)}`
    return `${status}${nearby}<small class="finish-detail">${detail}</small>`
  }
  const gap=entry.gap
  if(entry.unconfirmed)return (entry.issue||'冲线记录待确认')+(entry.near?'<small class="finish-detail">'+nearDescription(entry)+'</small>':'')
  if(player.finished&&entry.lapsBehind==null)return '未冲线 · 余程未知'
  if(player.finished){
    const stage=pendingStage(entry,length)
    const complete=entry.lapsBehind&&!entry.simultaneous?`已完成 ${entry.total-entry.unfinished} 圈，尚有 ${entry.unfinished} 圈未完成`:''
    const laps=`<small class="finish-detail">${[stage,complete].filter(Boolean).join(' · ')}</small>`
    const status='未冲线 · 约剩 '+distance+laps
    if(ahead?.lapsBehind==null)return status
    const interval=lapDistance(ahead.distance-entry.distance,length)
    if(interval>=1&&aheadDistance!==distance)return status
    const separation=interval===0?'与前一名进度相同':'落后前一名 '+distanceGap(interval,length)
    return `${status}<small class="finish-detail">${separation}</small>`
  }
  const status=gap===0?'进度相同':(gap>0?'领先 ':'落后 ')+distance
  const details=[]
  if(ahead?.driver&&!ahead.finished&&!ahead.unconfirmed&&Math.sign(ahead.gap)===Math.sign(gap)&&aheadDistance===distance){
    const interval=ahead.distance-entry.distance
    details.push(interval===0?'与前一名进度相同':'落后前一名 '+distanceGap(interval,length))
  }
  const along=entry.along
  if(!player.finished&&!entry.separate&&along!==undefined&&!entry.near?.endsWith('并排')){
    details.push(along===0?'赛道里程点相同':(along>0?'赛道前方 ':'赛道后方 ')+distanceGap(Math.abs(along),length))
  }
  if(entry.near)details.push(nearDescription(entry))
  return details.length?`${status}<small class="finish-detail">${details.join(' · ')}</small>`:status
}

function finishTimeKnown(rival,latest){
  return Number.isFinite(rival.finishTime)&&rival.finishTime>0&&rival.finishTime<=latest+Number.EPSILON*latest*8
}

function liveRankKnown(rival,clock){
  return rival?.finished===true?finishTimeKnown(rival,clock):rival?.finished===false&&Number.isFinite(rival.distance)
}

function pendingAtFinish(driver,distance,length,clock,times,total){
  // Reversing past a previously crossed line does not forfeit a completed lap.
  let simultaneous=0,recorded=0
  for(let i=0;i<Math.min(total-1,times?.length??0);i++){
    if(times[i]>0&&times[i]<=clock)recorded=i+1
    if(clock>0&&times[i]===clock)simultaneous=i+1
  }
  if(simultaneous)distance=simultaneous*length
  if(!Number.isFinite(distance)||distance>=total*length)return {driver,finished:false}
  const gap=lapDistance(distance-total*length,length)
  const lapsBehind=fullLaps(-gap,length)
  const remainingLaps=Math.min(total,lapsBehind+(-gap>lapsBehind*length?1:0))
  const unfinished=Math.min(remainingLaps,total-recorded)
  const returned=unfinished<remainingLaps
  const returnDistance=returned?Math.max(0,(total-unfinished)*length-distance):0
  return {driver,total,finished:false,distance,gap,lapsBehind,unfinished,returned,returnDistance,simultaneous}
}
function rankedDrivers(sim,distances,remaining=0){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length)return
  const {clock}=sim,length=sim.path?.track?.length
  if(!Number.isFinite(clock)||clock<0||(sim.finished&&clock===0)||!Number.isFinite(length)||length<=0||!Number.isFinite(length*eventLaps(sim)))return
  if(!sim.finished&&(!sim.settings?.race||!Number.isFinite(sim.progress)))return
  const latest=sim.finished&&Number.isFinite(remaining)&&remaining>0?clock+remaining:clock
  const entries=[{driver:0,lap:sim.lap,finished:!!sim.finished,time:clock,distance:sim.finished?length*eventLaps(sim):sim.progress}]
  const location={}
  for(let index=0;index<sim.rivals.length;index++){
    const rival=sim.rivals[index]
    const traffic=sim.finished||!rival?null:liveTraffic(sim,rival,length,location)
    const near=clock&&traffic?.direction||''
    const nearDistance=near?Math.sqrt(traffic.range):undefined
    if(typeof rival?.finished!=='boolean'||rival.finished&&!finishTimeKnown(rival,latest)){
      const issue=rival?.finished===true?'已冲线，用时待确认':'冲线状态待确认'
      entries.push({driver:index+1,finished:false,unconfirmed:true,reportedFinish:rival?.finished===true,issue,near,nearDistance})
      continue
    }
    if(rival.finished){
      entries.push({driver:index+1,finished:true,time:rival.finishTime,near,nearDistance})
    }else{
      if(sim.finished){
        entries.push(pendingAtFinish(index+1,distances?.[index],length,clock,rivalLapTimes(sim,null,index),eventLaps(sim)))
        continue
      }
      const atLine=Number.isFinite(distances?.[index])
      const distance=atLine?distances[index]:rival.distance
      if(!Number.isFinite(distance)){
        entries.push({driver:index+1,finished:false,unconfirmed:true,reportedPending:true,issue:'未冲线，累计里程待确认'})
        continue
      }
      const gap=!atLine&&traffic?traffic.gap:lapDistance(distance-entries[0].distance,length)
      const remaining=eventLaps(sim)*length-Math.max(distance,entries[0].distance)
      const along=nearbyLapGap(gap,gap>0?rival.speed:sim.speed,length,remaining)
      entries.push({driver:index+1,finished:false,distance,gap,along,near,nearDistance,separate:traffic?.direction===null})
    }
  }
  return entries.sort(compareDrivers)
}

function compareDrivers(first,second){
  if(first.finished!==second.finished)return first.finished?-1:1
  if(!!first.unconfirmed!==!!second.unconfirmed)return first.unconfirmed?1:-1
  if(!first.finished&&Number.isFinite(first.distance)!==Number.isFinite(second.distance))return Number.isFinite(first.distance)?-1:1
  const gap=first.finished?first.time-second.time:second.distance-first.distance
  return gap||first.driver-second.driver
}

export function chaseChange(sim,entry,length,compact=false){
  if(!entry?.driver||entry.finished||entry.unconfirmed||!Number.isFinite(entry.gap)||sim.finished||sim.lap<2||sim.valid===false||drivingBackwards(sim))return ''
  const previous=raceLaps.get(sim)?.[sim.lap-2]
  const distance=previous?.distances?.[entry.driver-1]
  if(!previous?.valid||previous.serial!==sim.resetSerial||!Number.isFinite(distance)||sim.progress<(sim.lap-1)*length)return ''
  const line=(sim.lap-1)*length
  const current=sim.rivals?.[entry.driver-1]?.distance
  if(current<line-Number.EPSILON*line*8){
    const time=rivalLapTimes(sim,null,entry.driver-1)?.[sim.lap-2]
    if(time>0&&time<=sim.clock)return compact?'对手已退回线前':`对手已完成第 ${sim.lap-1} 圈，现已退回该圈计时线前 ${distanceGap(line-current,length)}`
  }
  const before=lapDistance(distance-line,length)
  const now=entry.gap
  if(!before&&!now)return ''
  if(!now)return compact?'本圈追平里程':`上次过线时你${before>0?'落后':'领先'} ${distanceGap(Math.abs(before),length)}，现已追平里程`
  if(!before)return '上次过线时双方累计里程相同'
  if(Math.sign(before)!==Math.sign(now)){
    if(entry.near?.endsWith('并排'))return ''
    if(compact)return before>0?'本圈转为领先':'本圈转为落后'
    return before>0?'上次过线时你落后，现已领先':'上次过线时你领先，现已落后'
  }
  const change=Math.abs(now)-Math.abs(before)
  if(Math.abs(change)<1)return ''
  if(compact){
    const gained=before-now>0
    const direction=now>0?gained?'追回':'多落后':gained?'多领先':'优势减少'
    return `本圈${direction} ${distanceGap(Math.abs(change),length)}`
  }
  return `你的${now>0?'落后':'领先'}距离较上次过线${change<0?'缩小':'扩大'}约 ${distanceGap(Math.abs(change),length)}`
}

function comparableRaceLaps(lap,previous){
  return lap?.valid&&previous?.valid&&previous.serial===lap.serial&&previous.crossing>0&&lap.crossing>previous.crossing
}

function crossingTrend(lap,time,previousLap,previousTime,finish=false,number=2){
  if(!comparableRaceLaps(lap,previousLap)||!(previousTime>0&&time>previousTime))return ''
  const previous=timeDifference(previousLap.crossing,previousTime)
  const current=timeDifference(lap.crossing,time)
  const stage=finish?'末圈':'第 '+number+' 圈'
  if(previous*current<0){
    const gained=gapTime(Math.abs(timeDifference(current,previous)))
    return ` · ${stage}${current<0?`你追回 ${gained}，转为先过线`:`对手追回 ${gained}，转为先过线`}`
  }
  if(!current)return previous?` · ${stage}${previous>0?'你追平对手':'对手追平你'}`:''
  if(!previous)return ` · ${stage}${current<0?'你取得领先':'对手取得领先'}`
  const delta=Math.abs(current)-Math.abs(previous)
  const tolerance=Number.EPSILON*Math.max(lap.crossing,time)*8
  const change=Math.abs(delta)<=tolerance?0:splitDifference(Math.abs(current),Math.abs(previous))
  return ` · ${finish?'末圈':number===2?'较首圈':'较上圈'}时差${formatChange(change,'缩小','扩大')}`
}

function rivalLapTimes(sim,finish,index){
  if(finish)return finish.crossings?.[index]
  const records=rivalCrossings.get(sim.rivals?.[index])
  if(records?.sim===sim)return records.times
}

function crossingValidity(lap){
  if(lap?.valid==null)return '（你的圈速记录不完整）'
  return lap.valid?'':`（你的圈速无效${lap.issue?'，'+lap.issue:''}）`
}

function sharedCrossing(sim,laps,driver,times,index){
  const lap=laps[index],time=times?.[index]
  const deadline=sim.finished?laps[eventLaps(sim)-1]?.crossing:sim.clock
  if(!(time>0&&lap?.crossing>0&&time<=deadline&&lap.crossing<=deadline&&Number.isFinite(deadline)))return
  const difference=timeDifference(lap.crossing,time)
  const line=(index+1)*sim.path?.track?.length
  const returned=difference>0&&returnedBeforeLine(lap,driver,line)
  const secondPass=repeatedCrossings(sim,sim.finished?laps[eventLaps(sim)-1]:null,driver-1)?.[index]
  const repeated=secondPass>time&&secondPass<=deadline
  const change=formatChange(difference,'早','晚','同时过线')
  const detail=!difference?(repeated?'首次':'')+'与你同时过线':returned||repeated?'首次过线你'+change:'你'+change+'过线'
  const validity=crossingValidity(lap)
  const retreat=returned?'，你过线时对手已退回线前':''
  const status=retreat+(repeated?'，对手退回线前并在首次过线 '+gapTime(timeDifference(secondPass,time))+' 后再次通过，仍按首次计时':'')
  const text=`第 ${index+1} 圈${validity} · ${detail}${status}`
  const tag=lap.valid==null?' · 圈速缺失':lap.valid?'':' · 圈速无效'
  const compact='第 '+(index+1)+' 圈'+(returned||repeated?'首次':'')+(difference===0?'同时过线':'过线你'+change)+tag
  return {text,compact,time}
}

export function rivalLineGap(sim,driver,compact=false){
  const laps=raceLaps.get(sim)
  if(!laps)return ''
  if(!sim.finished)confirmCrossingOrder(sim,laps[sim.lap-2])
  const finish=sim.finished?finishRecord(sim,driver-1):null
  const times=rivalLapTimes(sim,finish,driver-1)
  if(!times)return ''
  const entry=finish?.byDriver?.[driver]
  if(entry?.unconfirmed)return ''
  for(let index=Math.min(eventLaps(sim)-2,laps.length-1);index>=0;index--){
    const shared=sharedCrossing(sim,laps,driver,times,index)
    if(!shared)continue
    if(compact)return shared.compact
    const lap=laps[index],time=shared.time
    const finishTime=index===eventLaps(sim)-2?entry?.time:undefined
    const trend=Number.isFinite(finishTime)&&Number.isFinite(laps[eventLaps(sim)-1]?.crossing)?
      crossingTrend(laps[eventLaps(sim)-1],finishTime,lap,time,true):index>0?crossingTrend(lap,time,laps[index-1],times[index-1],false,index+1):''
    return shared.text+trend
  }
  return ''
}

function pendingProgress(sim,entry,laps){
  if(entry.finished||entry.lapsBehind==null||!comparableRaceLaps(laps[eventLaps(sim)-1],laps[eventLaps(sim)-2]))return ''
  if(entry.returned)return ''
  const length=sim.path.track.length
  const distance=laps[eventLaps(sim)-2]?.distances?.[entry.driver-1]
  if(!Number.isFinite(distance))return ''
  const before=lapDistance((eventLaps(sim)-1)*length-distance,length)
  const change=-entry.gap-before
  if(before<0)return `你进入末圈时落后 ${distanceGap(-before,length)}，冲线时已领先`
  if(!before)return '你进入末圈时双方累计里程相同'
  if(Math.abs(change)<1)return '末圈累计里程差变化不足 1 米'
  return `从你进入末圈到冲线，领先距离${change>0?'扩大':'缩小'}约 ${distanceGap(Math.abs(change),length)}`
}

function duelSnapshot(sim,laps,entry,index){
  const lap=laps[index],length=sim.path.track.length
  if(!(lap?.crossing>0&&lap.crossing<laps[eventLaps(sim)-1].crossing))return ''
  if(entry.finished&&entry.time<=lap.crossing){
    const elapsed=timeDifference(lap.crossing,entry.time)
    return elapsed?`你过线时对手已冲线 ${gapTime(elapsed)}`:'你过线时对手恰好冲线'
  }
  const times=rivalLapTimes(sim,laps[eventLaps(sim)-1],entry.driver-1)
  const simultaneous=times?.findIndex(time=>Number.isFinite(time)&&Math.abs(time-lap.crossing)<=1e-9)
  if(simultaneous>=0&&simultaneous!==index)return `你过线时对手恰好完成第 ${simultaneous+1} 圈`
  const distance=lap.distances?.[entry.driver-1]
  if(!Number.isFinite(distance))return ''
  const gap=lapDistance((index+1)*length-distance,length)
  const relation=gap===0?'双方累计里程相同':`你${gap>0?'领先':'落后'}约 ${distanceGap(Math.abs(gap),length)}`
  return `你过线时${relation}`
}

function rivalPace(time,previous){
  if(!Number.isFinite(time)||!Number.isFinite(previous)||time<=previous)return ''
  return `对手本圈 ${formatRaceTime(time-previous)}`
}

function duelLap(shared,snapshot,entry,index,trend,pace,crossed,total){
  if(shared)return [shared.text+trend,pace,snapshot].filter(Boolean).join(' · ')
  const pending=!crossed&&entry.unfinished>=total-index
  const missing=pending?'你冲线时对手还未跑完此圈':crossed?'缺少你的过线记录，时差未知':'共同过线时差未知'
  return [`第 ${index+1} 圈`,missing,pace,snapshot].filter(Boolean).join(' · ')
}

function duelReview(sim,entry,adjacent){
  const laps=raceLaps.get(sim),total=eventLaps(sim),finishLap=laps?.[total-1]
  if(!entry.driver||entry.unconfirmed||!finishLap)return ''
  const times=rivalLapTimes(sim,finishLap,entry.driver-1)
  let latest=null,prior=null,lastTrend='',evidence=!!entry.finished
  const rows=[]
  for(let i=0;i<total-1;i++){
    const shared=sharedCrossing(sim,laps,entry.driver,times,i)
    const snapshot=duelSnapshot(sim,laps,entry,i)
    const pace=rivalPace(times?.[i],i?times?.[i-1]:0)
    const trend=shared&&prior?crossingTrend(laps[i],shared.time,laps[i-1],prior.time,false,i+1):''
    if(shared||snapshot||times?.[i])evidence=true
    if(shared){latest=shared;lastTrend=trend}
    rows.push(duelLap(shared,snapshot,entry,i,trend,pace,times?.[i],total))
    prior=shared
  }
  const reason=!times?.some(Boolean)&&entry.unfinished===total?'对手尚未完成首圈':'共同过线时差未知'
  if(!evidence&&total>1)return adjacent?'<small class="finish-detail">'+reason+'</small>':''
  const final=prior&&entry.finished?crossingTrend(finishLap,entry.time,laps[total-2],prior.time,true,total):''
  const progress=total>1?pendingProgress(sim,entry,laps):''
  const finish='终点'+crossingValidity(finishLap)
  const finalGap=entry.finished?finishGap(timeDifference(entry.time,finishLap.crossing)):'你冲线时对手未冲线，暂无完赛时差'
  rows.push([finish,finalGap+final,entry.finished?rivalPace(entry.time,total===1?0:times?.[total-2]):progress].filter(Boolean).join(' · '))
  const summary=total===1?'终点 · '+finalGap:!latest?(times?.some(Boolean)?'对手过线记录':'逐圈里程差')+' · '+reason:adjacent?latest.text+(entry.finished?final:lastTrend):'逐圈对比 · '+latest.compact
  const label=(latest&&adjacent&&!entry.finished?'共同过线记录 · ':'')+summary
  return '<details class="race-duel"><summary aria-label="与对手 '+entry.driver+' 的逐圈对比，'+label+'"><span class="duel-driver" aria-hidden="true">对手 '+entry.driver+' · </span>'+label+'</summary>'+rows.map(text=>'<small class="finish-detail">'+text+'</small>').join('')+'</details>'
}
function pendingGroups(rows,entries){
  const groups=new Map()
  entries.forEach((entry,index)=>{
    if(!entry.unconfirmed)return
    const title=entry.reportedFinish?'已冲线 · 用时待确认':entry.reportedPending?'未冲线 · 里程待确认':'冲线状态待确认'
    if(!groups.has(title))groups.set(title,[])
    groups.get(title).push(rows[index])
  })
  return [...groups].map(([title,items])=>'<tbody><tr class="race-group"><th scope="rowgroup" colspan="3">'+title+' · '+items.length+' 人</th></tr>'+items.join('')+'</tbody>').join('')
}

function standingsBody(rows,entries,completed,unknown,pending){
  if(!pending&&!unknown)return `<tbody>${rows.join('')}</tbody>`
  const section=(title,start,end)=>end>start?`<tbody><tr class="race-group"><th scope="rowgroup" colspan="3">${title} · ${end-start} 人</th></tr>${rows.slice(start,end).join('')}</tbody>`:''
  const confirmed=pending==null?'冲线用时已确认':unknown?'冲线用时已确认（含你）':'已冲线（含你）'
  const waiting=pending==null?'未冲线（含你）':'未冲线 · 你冲线时的余程'
  return section(confirmed,0,completed)+section(waiting,completed,rows.length-unknown)+(unknown?pendingGroups(rows,entries):'')
}

function adjacentRaceSummary(entries,index,length,sim){
  const ahead=entries[index-1],behind=entries[index+1]
  const front=ahead&&!ahead.finished?ahead.gap:Infinity
  const back=behind?-behind.gap:Infinity
  const gap=Math.min(front,back)
  if(!Number.isFinite(gap))return '查看排名'
  const closest=front<=back?ahead:behind
  const place=front<=back?index:index+2
  const rank=`P${place}`
  const distance=distanceGap(gap,length)
  const measured=raceIntervalText(raceInterval(sim,sim.rivals[closest.driver-1]))
  const interval=measured?`与 ${rank} 计时点差 ${measured}`:gap===0?`与 ${rank} 进度相同`:`${front<=back?'落后':'领先'} ${rank} ${distance}`
  const side=closest.separate||closest.near?undefined:closest.along
  if(side===undefined)return interval
  const location=side===0?'与你处于赛道同一里程点':`在赛道${side>0?'前':'后'}方 ${distanceGap(Math.abs(side),length)}`
  return `累计${interval} · 对手 ${closest.driver} ${location}`
}

function currentMovement(sim,entries,index){
  if(sim.finished||sim.lap<2||!(sim.progress>=(sim.lap-1)*sim.path.track.length))return ''
  const prior=raceLaps.get(sim)?.[sim.lap-2]
  if(!prior?.ahead)return ''
  const ahead=entries.slice(0,index).map(entry=>entry.driver)
  const exchange=positionExchange(prior.ahead,ahead)
  if(!exchange)return ''
  const change=netPositionLabel(positionDelta(prior.position,index+1))
  return `较上次过线 P${prior.position} ${change}，${exchange}`
}

function finishLocationNote(last,entry){
  const tied=entry.finished&&Number.isFinite(entry.time)&&Number.isFinite(last.crossing)&&Math.abs(entry.time-last.crossing)<=1e-9
  const known=Number.isFinite(last.poses?.[entry.driver]?.side)
  if(tied){
    const playerSide=last.poses?.[0]?.side
    if(!known||!Number.isFinite(playerSide))return '横向间距未知，合并在你的赛道图标记外圈'
    const offset=last.poses[entry.driver].side-playerSide
    if(offset===0)return '横向位置相同，合并在你的赛道图标记外圈'
    return '按赛道正向看，在你'+(offset<0?'左':'右')+'侧 '+nearDistanceLabel(Math.abs(offset))
  }
  if(!entry.simultaneous&&!Number.isFinite(last.distances?.[entry.driver-1]))return '缺少你冲线时的里程记录'
  return known?'':'缺少你冲线时的横向位置'
}

function standingsRank(first,last,total,confirmed=false){
  if(first===last)return confirmed?first:'暂 '+first
  return first===1&&last===total?'待定':'可能 '+first+'–'+last
}

function liveSummary(entries){
  let unknown=0,reported=0,completed=0,knownPending=0
  for(const entry of entries){
    if(entry.finished)completed++
    if(entry.unconfirmed)unknown++
    if(entry.reportedFinish)reported++
    if(entry.reportedPending)knownPending++
  }
  return {unknown,reported,completed,knownPending}
}

const positiveRaceTime=value=>Number.isFinite(value)&&value>0?value:0
function recordedRivalDuration(entry,times,slot,total){
  if(entry.unconfirmed)return 0
  const finish=entry.finished?positiveRaceTime(entry.time):0
  const crossing=slot===total-1?finish:positiveRaceTime(times?.[slot])
  const prior=slot===0?0:positiveRaceTime(times?.[slot-1])
  return (slot===0||prior>0)&&crossing>prior?crossing-prior:0
}

function fastestRecordedRaceLap(sim,entries,last){
  const total=eventLaps(sim),laps=raceLaps.get(sim)
  let best=Infinity,winners=[]
  for(const entry of entries){
    const {driver}=entry
    const times=driver&&!entry.unconfirmed?rivalLapTimes(sim,last,driver-1):undefined
    for(let slot=0;slot<total;slot++){
      const lap=laps?.[slot]
      const seconds=driver?recordedRivalDuration(entry,times,slot,total):lap?.valid===true?positiveRaceTime(lap.time):0
      if(!seconds)continue
      const milliseconds=displayMilliseconds(seconds)
      if(milliseconds>best)continue
      if(milliseconds<best){best=milliseconds;winners=[]}
      winners.push({driver,number:slot+1})
    }
  }
  if(!winners.length)return ''
  const describe=({driver,number})=>(driver?'对手 '+driver:'你')+' 第 '+number+' 圈'
  const names=winners.slice(0,3).map(describe).join('、')
  const more=winners.length>3?' 等 '+winners.length+' 圈':''
  return `<div class="lap-notice">全场最快已记录圈 · ${raceClock(best)} · ${names}${more}</div>`
}

// Keep the downloaded sheet in the exact order and rank ranges shown on screen.
// This is the finish snapshot. A car still on track has no predicted finish time.
function finishDownload(sim,entries,ranks,last){
  const total=eventLaps(sim),laps=raceLaps.get(sim)
  const track=sim.path.track,car=sim.car,grid=startingOrder(sim),settings=sim.settings
  const trackName=track.title||track.name||track.id||''
  const carName=[car?.brand,car?.name].filter(Boolean).join(' ')||car?.id||''
  const surface=settings.wet===true?'湿地':settings.wet===false?'干地':''
  const settingLabel=value=>value===true?'开':value===false?'关':''
  const launch=gridLaunchRecord(sim)
  const launchKind={held:'灯灭时已预踩',response:'灯灭后踩下',missed:'5 秒内未踩下',interrupted:'油门反应计时中断'}[launch?.kind]??''
  const context=[trackName,carName,surface,settingLabel(settings.assist),settingLabel(settings.stability),
    settingLabel(settings.damage),settingLabel(settings.wear),settingLabel(sim.fuel?.enabled)]
  // A partially restored result can briefly omit the player row while rival
  // records are already available. Keep the download usable and leave player
  // dependent fields blank until the next result snapshot supplies it.
  const player=entries.find(entry=>!entry.driver)??{time:NaN}
  const header=['车手','名次或暂列范围','冲线状态','完赛用时 (s)','较玩家晚 (s)','玩家冲线时余程 (m)','被玩家套圈数','比赛圈数']
  for(let index=1;index<=total;index++)header.push('第 '+index+' 圈用时 (s)','第 '+index+' 圈记录')
  header.push('赛道','玩家车辆','路面','玩家辅助制动','玩家稳定辅助','车损','胎耗','玩家燃油消耗','玩家发车名次或范围','玩家发动机冷却')
  header.push('玩家发车油门状态','玩家发车油门反应 (s)')
  header.push('玩家灯灭至 60 km/h (s)','玩家灯灭至 100 km/h (s)')
  header.push('玩家灯灭至 60 km/h 空转 (s)','玩家灯灭至 60 km/h 牵引力控制介入 (s)')
  header.push('玩家灯灭至松刹车 (s)','玩家灯灭至 1 km/h (s)','玩家灯灭至首次升挡 (s)','玩家首次升挡车速 (km/h)')
  header.push('竞速风况')
  const cooling=car?.cyl>0?settingLabel(settings.engineThermalSimulation):''
  const rows=[header]
  const positive=value=>Number.isFinite(value)&&value>0?value:''
  entries.forEach((entry,index)=>{
    const {driver,finished,unconfirmed}=entry
    const status=unconfirmed?entry.issue||'冲线状态待确认':finished?'已冲线':entry.lapsBehind==null?'未冲线，余程未知':'未冲线'
    const time=finished?positive(entry.time):''
    const measured=!finished&&!unconfirmed&&entry.lapsBehind!=null&&Number.isFinite(entry.gap)
    const playerTime=positive(player.time)
    const row=[driver?'对手 '+driver:'你',ranks[index],status,time,
      time!==''&&playerTime!==''?time-player.time:'',measured?-entry.gap:'',measured?entry.lapsBehind:'',total]
    // Derive a rival's lap only from two consecutive confirmed crossings.
    // An absent crossing must not turn two laps into a single long one.
    const times=driver&&!unconfirmed?rivalLapTimes(sim,last,driver-1):undefined
    for(let slot=0;slot<total;slot++){
      if(!driver){
        const lap=laps?.[slot]
        row.push(positive(lap?.time),!lap?'过线记录缺失':lap.valid==null?'圈速记录不完整':lap.valid?'有效':raceLapValidity(lap))
        continue
      }
      const crossing=slot===total-1?time:positive(times?.[slot])
      const duration=recordedRivalDuration(entry,times,slot,total)||''
      const pending=!finished&&entry.unfinished>=total-slot&&crossing===''
      row.push(duration,unconfirmed?'待确认':duration!==''?'已计时':pending?'尚未完成':'过线记录缺失')
    }
    rows.push([...row,...context,grid?.position??grid?.estimate??'',cooling,
      launchKind,launch?.kind==='response'?launch.seconds.toFixed(3):'',
      launch?.to60?.toFixed(3)??'',launch?.to100?.toFixed(3)??'',
      launch?.spin60?.toFixed(3)??'',launch?.tc60?.toFixed(3)??'',
      launch?.brakeRelease?.toFixed(3)??'',launch?.to1?.toFixed(3)??'',
      launch?.upshift?.toFixed(3)??'',launch?.upshiftSpeed?.toFixed(1)??'',sim.wind?.label??''])
  })
  const cell=value=>typeof value==='string'&&/[",\r\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value
  const csv=rows.map(row=>row.map(cell).join(',')).join('\r\n')
  // This small, bounded table (at most 30 laps) needs no object URL lifetime.
  const href='data:text/csv;charset=utf-8,'+encodeURIComponent('\uFEFF'+csv)
  return '<div class="race-download"><a download="apex-results-'+total+'-laps.csv" href="'+href+'">保存比赛成绩 CSV</a><small>包含所有车手的逐圈用时。未确认的数值留空，时差为正表示比你晚冲线。</small></div>'
}

function standings(sim,history=''){
  const last=sim.finished?raceLaps.get(sim)?.[eventLaps(sim)-1]:null
  const entries=last?last.finishers:rankedDrivers(sim)
  if(!entries){
    const missing=sim.finished?'已冲线，车手成绩数据不完整，名次待确认。':sim.rivals?.length?'当前比赛记录不完整，名次待确认。':''
    return history+(missing?`<div class="lap-notice">${missing}</div>`:'')
  }
  const length=sim.path.track.length
  const playerIndex=entries.findIndex(entry=>!entry.driver)
  const player=entries[playerIndex]
  const {pending,missing,groups,field,unknown,reported,completed,knownPending=0,lapped}=player.finished?pendingSummary(entries):liveSummary(entries)
  const uncertain=unknown>0
  const pendingOrderUnknown=player.finished&&(missing>0||unknown>reported)
  const uncertainFinish=unknown-knownPending
  const firstPending=completed+reported+1
  const playerFirst=playerIndex+1+(player.finished?0:reported)
  const unsettled=player.finished?unknown:unknown-reported
  const rankRange=possibleRank(playerFirst,unsettled,entries.length)
  const progress=unsettled?'':gridChange(sim,playerFirst)
  const movement=uncertain?'':currentMovement(sim,entries,playerIndex)
  const leader=!uncertainFinish&&entries[0].finished?entries[0]:null
  const snapshot=raceLeaders.get(sim)
  const gaps=leader&&snapshot?.driver===leader.driver&&snapshot.time===leader.time?snapshot.gaps:null
  const summary=uncertain&&!leader?'':leaderSummary(entries,player,length,sim)
  let previousDistance,close=false,timeTie=false,progressTie=false,traffic=false
  const ranks=sim.finished?[]:null
  const rows=entries.map((entry,index)=>{
    const {driver,finished}=entry
    const ahead=entries[index-1]
    if(finished&&ahead?.finished){
      if(ahead.time===entry.time)timeTie=true
      else if(!close&&displayMilliseconds(entry.time)===displayMilliseconds(ahead.time))close=true
    }
    if(!finished&&!entry.unconfirmed&&Number.isFinite(entry.distance)&&!ahead?.finished&&ahead?.distance===entry.distance)progressTie=true
    if(entry.along!==undefined||entry.near)traffic=true
    const unresolved=entry.unconfirmed||!finished&&pendingOrderUnknown||!driver&&uncertain
    let rank='待定'
    if(finished)rank=standingsRank(index+1,index+1+uncertainFinish,entries.length,true)
    else if(entry.reportedFinish)rank=standingsRank(1,completed+uncertainFinish,entries.length)
    else if(entry.reportedPending||player.finished&&!entry.unconfirmed&&entry.lapsBehind==null)rank=standingsRank(firstPending,entries.length,entries.length)
    else if(!entry.unconfirmed){
      const first=index+1+reported
      rank=standingsRank(first,first+(missing??0)+unknown-reported,entries.length)
    }
    if(ranks)ranks.push(rank)
    const gap=entry.gap??0
    const marker=player.finished||entry.unconfirmed?finishMarker(entry):rivalMarker(finished,gap,length,entry.along!==undefined)
    const adjacent=!uncertain&&!unresolved&&Math.abs(playerIndex-index)===1
    const active=adjacent&&!player.finished&&!finished&&player.time>0
    const relationText=active&&Math.abs(gap)<length/2?(index<playerIndex?'前一名':'后一名'):raceRelation(entry,length)
    const relation=relationText?`<small class="finish-detail">${relationText}</small>`:''
    const label=driver?`<span class="race-marker ${marker.shape}" style="color:${marker.color}" role="img" aria-label="${marker.label}" title="${marker.label}"></span>对手 ${driver}${relation}`:'你'
    const distance=driver&&!finished&&!entry.unconfirmed&&(!player.finished||entry.lapsBehind!=null)?distanceGap(Math.abs(gap),length):undefined
    const result=comparison(entry,player,length,unresolved||uncertain?null:ahead,leader,distance,previousDistance)
    previousDistance=distance
    const change=adjacent?chaseChange(sim,entry,length):''
    const shared=adjacent&&!player.finished?rivalLineGap(sim,entry.driver):''
    const crossing=shared?`共同过线记录 · ${shared}`:''
    const duel=player.finished?duelReview(sim,entry,adjacent):''
    const first=leaderComparison(entry,leader,player,length,gaps)
    const location=last&&driver&&(finished||entry.reportedFinish||entry.lapsBehind!=null)?finishLocationNote(last,entry):''
    const detail=[first,change,crossing,location,driver?'':movement,driver?'':progress].filter(Boolean).join(' · ')
    const trend=detail?`<small class="finish-detail">${detail}</small>`:''
    return `<tr${driver?'':' class="player"'}><td>${rank}</td><th scope="row">${label}</th><td>${result}${trend}${duel}</td></tr>`
  })
  const body=standingsBody(rows,entries,completed,unknown,pending)
  const heading=sim.finished?'完赛用时及与你的时差'+(pending?' / 余程':''):completed?'完赛用时及冲线后经过时间 / 与你的累计里程差':'用时 / 与你的累计里程差'
  const {closeFinish:decision,early}=player.finished?finishDecision(entries,playerIndex,uncertain):{}
  const leaderIncluded=playerIndex===1&&early
  const precision=close?'用时显示到毫秒，名次按未舍入的冲线时间确定。':''
  const {later,coveredByDecision}=laterFinishers(entries,player)
  const timing=later?(coveredByDecision?'':`${later}，已按实际用时${uncertain?'暂列名次':'排名'}。`)+'地图上的位置取自你冲线的一刻。':''
  const incomplete=lapped?'被套圈数按落后的完整圈距计算，未完成圈数包含正在跑的这一圈。':''
  const rangeNote=pendingOrderUnknown&&completed+reported+1<entries.length?'缺少余程或冲线记录时，列出未冲线车手可能的名次范围。':''
  const remaining=pending?groups+'。未冲线车手按你冲线时的累计里程暂列名次。'+rangeNote+'余程为估算值，未冲线车手没有完赛时差。'+incomplete:''
  const tieRule=[timeTie&&'冲线时间完全相同',progressTie&&'累计进度相同'].filter(Boolean).join('或')
  const precedence=timeTie&&player.finished||progressTie&&!player.finished?'玩家优先，':''
  const order=tieRule?`${tieRule}时，${precedence}对手按编号升序排列。${progressTie&&!player.finished?'并排提示按车身位置判断。':''}`:''
  const missingStatus=unsettled-knownPending
  const waiting=[reported&&reported+' 人已冲线，用时待确认',knownPending&&knownPending+' 人未冲线，里程待确认',missingStatus&&missingStatus+' 人冲线状态待确认'].filter(Boolean).join('，')
  const provisional=field?`你的名次待定${completed>1?'，其他已冲线车手按已确认的用时暂列':''}。`:waiting?waiting+'。':''
  const elapsed=!player.finished&&completed?'“冲线已过”表示从该车手冲线到暂停经过的时间。你冲线后再计算完赛时差。':''
  const lapping=!player.finished&&traffic?'领先和落后按累计里程计算，赛道前后方以赛道正向为准，近车方位以你的车头为准。':''
  const historyNote=player.finished&&last?.distances&&history?'逐圈对比中，时差取双方首次过线时间，里程差取你过线时的车位。换位仅比较相邻两次排名，不统计圈内反复超车。':''
  const explanation=provisional+(rankRange?rankRange+'。':'')+precision+timing+remaining+elapsed+order+lapping+historyNote
  const caption=explanation?`<caption>${explanation}</caption>`:''
  const title=sim.finished?pending?'冲线成绩与未完赛车手':'冲线结算排名':player.time===0?'发车顺序':'当前排名'
  const table=history+`<div class="race-ranking" role="region" aria-label="${title}与车手详情" tabindex="0"><table class="finish-results" aria-label="${title}">${caption}
    <thead><tr><th scope="col">名次</th><th scope="col">车手</th><th scope="col">${heading}</th></tr></thead>
    ${body}</table></div>`
  const lead=summary&&!leaderIncluded?`<div class="lap-notice">${summary}</div>`:''
  if(sim.finished)return lead+(decision?`<div class="lap-notice">${decision}</div>`:'')+fastestRecordedRaceLap(sim,entries,last)+table+finishDownload(sim,entries,ranks,last)
  const index=playerIndex
  const estimate=possibleRank(playerFirst,unsettled,entries.length,true)
  const possible=estimate?' · '+estimate:''
  if(player.time===0)return `<details class="race-order"><summary>发车位置 · ${uncertain?'待确认'+possible:`第 ${index+1} 名`}</summary>${table}</details>`
  const ahead=entries[index-1],behind=entries[index+1]?.unconfirmed?null:entries[index+1]
  const lateral=nearbySummary(entries,length,playerFirst,unsettled>0,reported)
  const retreat=sim.lap===eventLaps(sim)&&repeatedStarts(sim,length)>0
  const runIn=raceRunIn(sim)
  const finishLabel=reverseMotion(sim)?'沿赛道正向距终点':'距终点'
  const guide=Number.isFinite(runIn)?`${finishLabel} ${Math.ceil(runIn)} m`:finalCornerGuide(sim)
  const finish=guide?' · '+guide:''
  const leaders=completed+reported?' · '+(completed+reported)+' 名对手已冲线'+(reported?'（其中 '+reported+' 人用时待确认）':''):''
  if(uncertain){
    const place=unsettled?unsettled+' 人记录待确认'+possible:'当前第 '+playerFirst+' 名'
    return '<details class="race-order"><summary>'+place+leaders+lateral+finish+' · 查看排名</summary>'+lead+table+'</details>'
  }
  if(ahead?.finished&&!behind){
    const remaining=length*eventLaps(sim)-sim.progress
    const status=retreat?'查看排名':guide||(remaining>0?raceDistanceLeft(sim):'即将冲线')
    return `<details class="race-order"><summary>当前第 ${index+1} 名${leaders}${lateral} · ${status}</summary>${lead}${table}</details>`
  }
  const nearest=adjacentRaceSummary(entries,index,length,sim)
  const distanceLeft=completed&&!finish&&!retreat?raceDistanceLeft(sim):''
  const distance=distanceLeft?' · '+distanceLeft:''
  return `<details class="race-order"><summary>当前第 ${index+1} 名${leaders}${lateral}${finish}${distance} · ${nearest}</summary>${lead}${table}</details>`
}

function launchReview(sim){
  const launch=gridLaunchRecord(sim)
  if(!launch)return ''
  if(launch.to1===undefined)return '<div class="lap-notice">发车 · '+gridLaunchSummary(sim)+'</div>'
  const rows=[]
  const add=(label,value)=>rows.push('<div><dt>'+label+'</dt><dd>'+value+'</dd></div>')
  const seconds=value=>value.toFixed(3)+' 秒'
  add('油门',launch.kind==='response'?seconds(launch.seconds):launch.kind==='held'?'灯灭时已预踩':
    launch.kind==='interrupted'?'反应计时中断':'5 秒内未踩下')
  if(launch.brakeRelease!==undefined)add('松刹车',seconds(launch.brakeRelease))
  add('达到 1 km/h',seconds(launch.to1))
  if(launch.to60!==undefined)add('达到 60 km/h',seconds(launch.to60))
  if(launch.to100!==undefined)add('达到 100 km/h',seconds(launch.to100))
  if(launch.upshift!==undefined)add('首次升挡',seconds(launch.upshift)+' · '+launch.upshiftSpeed.toFixed(1)+' km/h')
  // Keep segment durations separate from timestamps measured at lights out.
  const timing='<dl>'+rows.join('')+'</dl>'
  rows.length=0
  if(launch.to60!==undefined)add('1 至 60 km/h',seconds(launch.to60-launch.to1))
  if(launch.to60!==undefined&&launch.to100!==undefined)add('60 至 100 km/h',seconds(launch.to100-launch.to60))
  if(launch.spin60!==undefined){
    add('灯灭至 60 km/h 空转',seconds(launch.spin60))
    add('灯灭至 60 km/h 牵引力控制介入',seconds(launch.tc60))
  }
  const speed=launch.to100!==undefined?100:launch.to60!==undefined?60:1
  const time=launch.to100??launch.to60??launch.to1
  return '<details class="lap-notice launch-review"><summary>发车 · 灯灭至 '+speed+' km/h 用时 '+seconds(time)+'</summary>'+
    '<strong>从灯灭开始计时</strong>'+timing+(rows.length?'<strong>分段与持续时间</strong><dl>'+rows.join('')+'</dl>':'')+'</details>'
}

export function finishResults(sim){
  if(!sim?.finished)return ''
  return (sim.settings?.race?launchReview(sim):'')+raceReview(sim)
}

export function raceReview(sim){
  if(!sim)return ''
  if(sim.settings?.race===false)return practiceReview(sim)+timedReview(sim)
  if(sim.finished)finishRecord(sim)
  const invalidCurrent=sim.settings?.race&&!sim.finished&&sim.valid===false
  const laps=raceLaps.get(sim)
  if(!sim.finished)confirmCrossingOrder(sim,laps?.[sim.lap-2])
  const invalid=laps?.flatMap((lap,index)=>lap.valid===false?[index+1]:[])??[]
  if(invalidCurrent)invalid.push(sim.lap)
  if(sim.finished&&laps?.[eventLaps(sim)-1]?.valid==null&&sim.lastValid===false)invalid.push(eventLaps(sim))
  const cause=invalidCurrent?raceLapIssue(sim):''
  const reason=cause?`本圈${cause}。`:''
  const notice=invalid.length?`<div class="lap-notice">${reason}第 ${invalid.join('、')} 圈无效，计入比赛总用时，不参与最佳圈评选。</div>`:''
  const latest=!sim.finished&&laps?.[sim.lap-2]
  const validity=latest?.valid==null?'（圈速记录不完整）':latest.valid?'':` · ${raceLapValidity(latest)}`
  const lastTime=latest?`<div class="lap-notice">上圈 · 第 ${sim.lap-1} 圈 <b>${formatRaceTime(latest.time)}</b>${validity}${crossingPosition(latest,sim.lap-1)}${raceLapChange(laps,sim.lap-1)}</div>`:''
  const repeats=returnLineNotice(repeatedStarts(sim))
  const retreat=repeats?`已退回本圈起点之前，${repeats}。沿赛道正向再跑 ${Math.ceil(sim.lap*sim.path.track.length-sim.progress)} m ${sim.lap===eventLaps(sim)?'才会完赛':'才会进入下一圈'}。`:''
  const motion=!sim.finished&&sim.started?reverseMotion(sim):''
  const reverseNote=sim.settings?.race&&drivingBackwards(sim)?'反向移动不会减少已完成圈数，比赛计时仍继续。':''
  const direction=motion||retreat?`<div class="lap-notice">${motion?motion+'。':''}${reverseNote}${retreat}</div>`:''
  const results=direction+notice+lastTime+standings(sim,lapReview(sim))
  if(!results)return ''
  return `<style>
    .lap-notice{font-size:13px;margin:0 0 10px;color:var(--ink)}
    .race-laps{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 10px;padding:0;list-style:none;text-align:center;font-size:12px;line-height:1.4}
    .race-laps li{flex:1 1 7em;min-width:0;overflow-wrap:anywhere;padding:5px 2px;background:var(--ice);border-radius:5px;color:var(--muted);text-wrap:pretty}
    .race-laps li>span{display:block;color:var(--muted);font-weight:400}
    .race-laps li>span.rank-line{display:inline-block;color:inherit;white-space:nowrap;font-variant-numeric:tabular-nums}
    .race-laps strong{color:var(--ink);text-wrap:balance}
    .race-laps b{display:block;font-variant-numeric:tabular-nums;font-size:clamp(12px,3.4vw,16px);color:var(--ink)}
    .race-laps .fastest,.race-laps .fastest b{color:var(--accent);font-weight:700}
    .race-order{margin:0 0 12px}
    .race-order summary{cursor:pointer;color:var(--accent);font-size:clamp(12px,3.4vw,14px);padding:5px 0;text-wrap:balance}
    .race-ranking{max-width:100%;overflow-x:auto;container-type:inline-size}
    .race-download{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px;margin:0 0 12px;font-size:13px}
    .race-download a{display:inline-flex;align-items:center;min-height:36px;color:var(--accent);font-weight:700;text-underline-offset:3px}
    .race-download small{flex:1 1 16em;font-size:12px;color:var(--muted)}
    .finish-results{width:100%;min-width:16em;border-collapse:collapse;margin:0 0 16px;font-size:clamp(12px,2.4vw,14px);line-height:1.45;font-variant-numeric:tabular-nums}
    .finish-results caption{caption-side:bottom;text-align:left;color:var(--muted);padding-top:6px;font-size:12px}
    .finish-results :is(.finish-time,.player-time){display:inline-block;white-space:nowrap}
    .finish-results .finish-time{margin-right:.5em;color:var(--muted)}
    .finish-results .finish-time+span{display:inline-block}
    .finish-results .finish-detail{display:block;color:var(--muted);font-size:12px}
    .race-duel summary{color:var(--accent);cursor:pointer;padding:4px 0;font-size:12px}
    .race-duel .duel-driver{display:none}
    @container (max-width:16rem){.race-duel .duel-driver{display:inline}}
    .finish-results tr:focus-within>th{box-shadow:inset 3px 0 var(--accent);color:var(--accent)}
    .race-duel[open] .finish-detail{margin-top:3px;padding:3px 5px;background:var(--ice);text-align:left}
    .finish-results .race-marker{display:inline-block;width:.7em;height:.7em;margin-right:.35em;background:currentColor}
    .finish-results .dot,.finish-results .ring{border-radius:50%}
    .finish-results .ring{box-sizing:border-box;background:transparent;border:2px solid}
    .finish-results .up,.finish-results .down{clip-path:polygon(50% 0,100% 100%,0 100%)}
    .finish-results .down{transform:rotate(180deg)}
    .finish-results :is(th,td){padding:5px clamp(2px,1vw,9px);border-bottom:1px solid var(--line);text-align:left}
    .finish-results :is(th,td):last-child{text-align:right;overflow-wrap:anywhere}
    .finish-results .race-group th:last-child{text-align:left;padding-top:10px;color:var(--ink);font-size:12px}
    .finish-results thead,.finish-results td:first-child{color:var(--muted)}
    .finish-results tr.player,.finish-results tr.player td{background:var(--ice);color:var(--accent);font-weight:700}
    .finish-results tr>:not(:last-child){white-space:nowrap}
    .finish-results th .finish-detail{white-space:normal;max-width:9em;overflow-wrap:anywhere}
  </style>${results}`
}
