const raceLaps=new WeakMap()
const raceDepartures=new WeakMap()
const raceLeaders=new WeakMap()
const finishApproaches=new WeakMap()
const startingPositions=new WeakMap()
const rivalCrossings=new WeakMap()
const timedLaps=new WeakMap()
const currentSplits=new WeakMap()
const practiceGoals=new WeakMap()
const practiceRuns=new WeakMap()
const practiceHistory=new Map()
const practiceAttempts=new Map()
const nearbyCars=new WeakMap()
const finalCorners=new WeakMap()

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

export function liveTraffic(game,rival,length,location={}){
  const {road,side,distance}=rival
  location.valid=false
  if(!road||!Number.isFinite(distance)||!Number.isFinite(side))return
  const east=road.x+road.rx*side,south=road.z+road.rz*side
  if(!Number.isFinite(east)||!Number.isFinite(south))return
  const deltaX=east-game.x,deltaZ=south-game.z
  const range=deltaX*deltaX+deltaZ*deltaZ
  const gap=lapDistance(distance-game.progress,length),along=gap-Math.round(gap/length)*length
  const direction=game.road?trafficDirection(game,rival,along,east,south,range):''
  location.valid=true
  location.east=east;location.south=south;location.range=range
  location.gap=gap;location.along=along;location.direction=direction
  return location
}

export function trafficDirection(game,rival,along,east,south,range){
  if(!(range<nearbyExit)){
    const distant=(along*.55)**2>=nearbyExit
    if(!overlappingRoads(game.road,rival.road,distant?range:undefined))return ''
    if(separateDecks(game,rival,east,south,along))return null
    return distant&&acrossBarrier(game.road,east,south)&&acrossBarrier(rival.road,game.x,game.z)?null:''
  }
  if(separateRoads(game,rival,along,east,south))return null
  const state=nearbyCars.get(rival)
  const previous=state?.game===game&&state.serial===game.resetSerial&&game.clock>=state.clock&&game.clock-state.clock<=.25?state.direction:''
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

function nearbySummary(entries,length){
  let nearest=null,count=0,left=0,right=0
  for(const entry of entries){
    if(!entry.near)continue
    count++
    if(entry.near==='左侧并排')left++
    if(entry.near==='右侧并排')right++
    if(!nearest||entry.nearDistance<nearest.nearDistance||entry.nearDistance===nearest.nearDistance&&entry.driver<nearest.driver)nearest=entry
  }
  if(!nearest)return ''
  const sides=sideTraffic(left,right)
  const group=count>1&&count>left+right?` · 近车 ${count} 辆`:''
  const side=sides?` · ${sides}`:''
  const relation=nearest.finished?'已冲线':raceRelation(nearest,length)
  const position=count===1&&sides?'':nearest.near==='近车'?' 紧邻你的车':` 在你的${nearest.near}`
  const label=relation?`（${relation}）`:''
  return `${group}${side} · ${count>1?'最近的':''}对手 ${nearest.driver}${label}${position}，车心相距 ${nearDistanceLabel(nearest.nearDistance)}`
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
    const launch=launchIndex*game.path.step+lapOffset*length
    goal={target,path:game.path,length,distance:target+lapOffset*length,launch,passed:false}
    goal.window=practiceWindow(goal)
    practiceGoals.set(game,goal)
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
      }
      if(run)notePracticeStop(run,goal.interrupted)
      practiceRuns.delete(goal)
    }
  }
  if(goal.interrupted||game.progress>=goal.distance||game.lap>2)goal.passed=true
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
  return {start:goal.distance-lead,end:goal.distance+(exit?after:0),entry,exit,lead}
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
  return {exit,station:exit?distance%goal.length:goal.target,remaining,crossing,point,line}
}

export function practiceOutcome(goal){
  if(!goal?.interrupted)return ''
  if(goal.beforeStart)return '未计入练习次数'
  if(!goal.afterExit)return '练习中断，未计成绩'
  const run=practiceRuns.get(goal)
  return run?.recorded?'练习成绩已保留':run?.exit?'数据不足，未计入对比':'弯心速度已保留'
}

function practiceStage(run){
  if(run.crossingPending)return '通过计时线时'
  const stage=Number.isFinite(run.passedAt)?'弯心至出弯点之间':Number.isFinite(run.startTime)?'采样起点至弯心之间':'到达采样起点前'
  const prefix=run.crossesLine?(Number.isFinite(run.crossing)?'第 2 圈':'起步段'):''
  return `${prefix}${stage}`
}

function practiceLastSample(run){
  const exit=Number.isFinite(run.passedAt)
  const remaining=(exit?run.end:run.start+run.lead)-run.progress
  return practiceSampleLabel(exit,remaining)
}

function practiceSampleLabel(exit,remaining){
  return Number.isFinite(remaining)&&remaining>0?`最后一次连续采样时距${exit?'出弯点':'弯心'} ${Math.ceil(remaining)} m`:''
}

function notePracticeStop(run,reason){
  if(!run.history||run.history.attempts!==run.attempt||run.recorded)return
  const last=run.history.unfinished
  if(last?.attempt===run.attempt&&last.reason)return
  run.history.unfinished={attempt:run.attempt,stage:practiceStage(run),lastSample:reason?practiceLastSample(run):'',reason,skipped:run.skipped+1}
}

function practiceConditions(settings){
  return (settings.wet?1:0)+(settings.assist?2:0)+(settings.stability?4:0)+(settings.damage!==false?8:0)+(settings.wear!==false?16:0)
}

function practiceKey(sim,goal,run){
  const track=goal.path.track
  if(!run.exit||sim.car?.id==null||track?.id==null||typeof sim.settings.wet!=='boolean')return null
  return JSON.stringify([track.id,track.recordId,goal.length,goal.target,goal.launch,run.entry,run.start,run.end,sim.car.id,practiceConditions(sim.settings)])
}

function retainPractice(key,history){
  const records=history.latest?practiceHistory:practiceAttempts
  const limit=history.latest?128:32
  records.delete(key)
  records.set(key,history)
  if(records.size>limit)records.delete(records.keys().next().value)
}

function practiceReference(sim,goal){
  const conditions=practiceConditions(sim.settings),car=sim.car?.id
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

export function practiceReferenceLabel(sim,goal){
  const history=practiceReference(sim,goal)
  if(!history?.latest)return ''
  const {latest,best}=history
  const source=history.attempts===latest.attempt?'上次有效':`第 ${latest.attempt} 次`
  const label=`${source} ${latest.timeLabel}`
  return best===latest?`${label} · 整段最佳`:`${label} · 最佳第 ${best.attempt} 次 ${best.timeLabel}`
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
  const {attempt,entrySpeed,apex,exitSpeed,minimum,duration,approachTime,departureTime,braking,lineSpeed,beforeLine,afterLine,approachMid,departureMid,focus}=run
  history.latest={attempt,entrySpeed,apex,exitSpeed,minimum,duration,approachTime,departureTime,braking,lineSpeed,beforeLine,afterLine,approachMid,departureMid,focus,timeLabel:formatRaceTime(duration)}
  if(run.priorBest)run.bestDifference=splitDifference(duration,run.priorBest.duration)
  if(!run.priorBest||run.bestDifference<0)history.best=history.latest
  history.unfinished=null
  practiceAttempts.delete(run.key)
  retainPractice(run.key,history)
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

export function previousBrakeDistance(sim,goal){
  const run=practiceRuns.get(goal)
  const braking=run?.reference?.braking
  if(!manualReference(braking)||run.invalid||run.braking||!run.forward||goal.passed||practiceIssue(sim))return Infinity
  const {manual,automatic,parking}=run.brakeSamples
  if(manual.active||manual.light||parking.active||parking.light!=null||automatic.light||manual.launchTap||automatic.launchTap||parking.launchTap)return Infinity
  if(manual.first!=null||automatic.first!=null||parking.first!=null||manual.tap!=null||automatic.tap!=null||parking.tap!=null||manual.steps||automatic.steps||parking.steps||manual.launch||automatic.launch||parking.launch)return Infinity
  if(run.resetSerial!==sim.resetSerial||run.progress!==sim.progress||run.clock!==sim.clock||run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings))return Infinity
  const point=goal.distance-braking.distance
  if(!Number.isFinite(point)||point-goal.launch<brakeLaunchMargin||point>=goal.distance)return Infinity
  if(goal.launch<goal.length&&goal.distance>=goal.length&&Math.abs(point-goal.length)<1)return Infinity
  return point-sim.progress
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
    notePracticeStop(run,run.invalid)
    goal.passed=true
  }
}

function completedPracticeIssue(sim,run){
  if(run.resetSerial!==sim.resetSerial)return '车辆已复位'
  if(run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings))return '练习条件已改变'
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
  notePracticeStop(run)
  return true
}

function samplePracticeSpeed(sim,goal,pedal){
  let run=practiceRuns.get(goal)
  if(!run){
    run={...goal.window,minimum:Infinity,crossesLine:goal.launch<goal.length&&goal.window.end>=goal.length}
    practiceRuns.set(goal,run)
    run.key=practiceKey(sim,goal,run)
    if(run.key){
      const history=practiceHistory.get(run.key)??practiceAttempts.get(run.key)??{attempts:0}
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
      notePracticeStop(run)
      goal.brakeReference=run.skipped?run.reference?.attempt:undefined
      retainPractice(run.key,history)
    }
    const channel=()=>({steps:0,launchEnd:goal.launch+brakeLaunchMargin})
    run.brakeSamples={manual:channel(),automatic:channel(),parking:channel()}
    run.conditions=practiceConditions(sim.settings)
    run.carId=sim.car?.id
    run.resetSerial=sim.resetSerial
    if(sim.practiceStartSerial!=null&&sim.practiceStartSerial!==sim.resetSerial)run.invalid='车辆已复位'
    else if(sim.practiceStartSerial!=null&&(sim.clock>1/120+1e-7||Math.abs(sim.progress-goal.launch)>goal.path.step+1))run.invalid='未从练习起点连续采样'
  }
  const {clock,progress,speed}=sim
  if(run.invalid)return
  if(run.carId!==sim.car?.id||run.conditions!==practiceConditions(sim.settings)){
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
  if((goal.pendingLine||run.progress<goal.length&&progress>=goal.length)&&!practiceCrossing(sim,goal,run,elapsed,travel)){
    run.invalid='过线采样中断'
    return
  }
  recordPracticeBrake(sim,goal,run,pedal,forward)
  if(progress>=run.start||run.progress>=run.start){
    if(!(travel>0)||!forward||!run.forward){
      run.invalid=run.clock===undefined?'采样中断':'未连续正向通过'
      return
    }
    const speedAt=position=>run.speed+(speed-run.speed)*((position-run.progress)/travel)
    const timeAt=position=>position===goal.length&&run.crossing!=null?run.crossing:run.clock+elapsed*((position-run.progress)/travel)
    const start=Math.max(run.progress,run.start),end=Math.min(progress,run.end)
    const from=speedAt(start),to=speedAt(end)
    if(run.progress<run.start){
      run.startTime=timeAt(run.start)
      notePracticeStop(run)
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
      notePracticeStop(run)
      run.approachTime=run.passedAt-run.startTime
      run.approachChange=practiceTimeChange(run.approachTime,run.reference?.approachTime)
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
  run.progress=progress;run.speed=speed;run.velocity=velocity;run.clock=clock;run.forward=forward
  const pending=run.history?.unfinished
  if(!run.complete&&pending&&pending.attempt===run.attempt&&!pending.reason){
    pending.exit=Number.isFinite(run.passedAt)
    pending.remaining=(pending.exit?run.end:goal.distance)-progress
  }
}

export function practiceSpeeds(sim,goal){
  const run=practiceRuns.get(goal)
  if(!run||run.invalid||goal.interrupted||goal.pendingLine||!goal.passed||goal.resetSerial!==sim.resetSerial)return null
  if(run.complete&&sim.lap===2&&run.end<goal.length&&sim.clock-run.finishedAt>4.5)return null
  if(run.complete?completedPracticeIssue(sim,run):practiceIssue(sim))return null
  if(!run.complete&&(run.clock!==sim.clock||run.progress!==sim.progress||run.speed!==sim.speed))return null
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

function practiceFocus(run,goal){
  const {previous}=run
  if(!previous)return
  const times=practiceIntervals(run),prior=practiceIntervals(previous)
  if(!times||!prior)return
  const changes=times.map((time,index)=>splitDifference(time,prior[index]))
  const milliseconds=changes.map(changeMilliseconds)
  const slowest=Math.max(...milliseconds)
  const extreme=slowest>0?slowest:Math.min(...milliseconds)
  const index=milliseconds.indexOf(extreme)
  if(!extreme||index!==milliseconds.lastIndexOf(extreme))return
  const before=Math.round(run.lead/2),after=Math.round((run.end-goal.distance)/2)
  if(index<2?!before:!after)return
  const start=run.entry?'入弯点':'采样起点'
  const locations=[start,`弯心前 ${before} m`,'弯心',`弯心后 ${after} m`,'出弯点']
  const points=[run.start,(run.start+goal.distance)/2,goal.distance,(goal.distance+run.end)/2,run.end]
  const crosses=points[index]<goal.length&&points[index+1]>goal.length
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
  const short=['弯心前·前半','弯心前·后半','出弯前半段','出弯后半段'][index]
  const segment=`${locations[index]}至${locations[index+1]}${crosses?'（跨计时线）':''}`
  return {index,source:previous.attempt,baseline:prior[index],segment,short,change:formatChange(changes[index]),loss:extreme>0,detail:details.join('，')}
}

function practiceRetry(current,prior,previous){
  const focus=previous.focus
  if(!focus?.loss||!Number.isFinite(focus.baseline))return ''
  const elapsed=current[focus.index],last=prior[focus.index]
  const change=splitDifference(elapsed,last)
  const difference=splitDifference(elapsed,focus.baseline)
  const status=difference<=0?'已追回全部失时':change<0?'追回 '+gapTime(-change):`较第 ${previous.attempt} 次${formatChange(change)}`
  const baseline=difference===0?`追平第 ${focus.source} 次`:`较第 ${focus.source} 次${formatChange(difference)}`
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

function practiceFocusReview(run,goal){
  const {focus,previous}=run
  if(!previous)return ''
  const rows=practiceIntervalRows(run,goal,previous,focus)
  if(!rows)return ''
  const title=focus?.loss?'失时最多':'用时缩短最多'
  const summary=focus?`<b>${title}</b> · ${focus.segment} · 较第 ${focus.source} 次${focus.change}`:'查看弯心前后各两段用时'
  const detail=focus?.detail?`<div>${focus.detail}。</div>`:''
  const retry=practiceRetry(practiceIntervals(run),practiceIntervals(previous),previous)
  return `<details class="race-order" style="flex-basis:100%;min-width:0;font-size:12px;line-height:1.6"><summary>${summary}</summary>${detail}${retry}<table style="width:100%;text-align:center"><thead><tr><th scope="col">按距离等分</th><th scope="col">本次</th><th scope="col">第 ${previous.attempt} 次</th><th scope="col">时间差</th></tr></thead><tbody>${rows}</tbody></table></details>`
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

function previousStop(stop){
  if(!stop)return ''
  const reason=stop.reason?`（${stop.reason}）`:''
  const stage=stop.reason==='完整数据不足'?'出弯后数据不足':`在${stop.stage}停止采样${reason}`
  const last=stop.lastSample||practiceSampleLabel(stop.exit,stop.remaining)
  const sample=last&&stop.reason!=='完整数据不足'?`${last}。`:''
  const skipped=stop.skipped>1?`连续 ${stop.skipped} 次未计入对比`:'未计入对比'
  return `<div style="margin-bottom:6px;font-size:13px;color:var(--muted)">上次同条件练习（第 ${stop.attempt} 次）${stage}，${skipped}。${sample}</div>`
}

function practiceHistoryLine(record,goal){
  if(!(record.beforeLine>0&&record.afterLine>0))return ''
  const location=goal.distance===goal.length?'弯心在计时线上':goal.distance<goal.length?'弯心在过线前':'弯心在过线后'
  return `<br>${location} · 起步段过线前 ${practiceInterval(record.beforeLine)} · 第 2 圈过线后 ${practiceInterval(record.afterLine)}`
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
  const focus=previous.focus
  const retry=focus?.loss?`<br>第 ${previous.attempt} 次失时最多 · ${focus.segment} · 较第 ${focus.source} 次${focus.change}`:''
  const details=`<div class="practice-history" style="margin-bottom:8px;font-size:13px;font-variant-numeric:tabular-nums;color:var(--muted)">${source} · 弯心 ${practiceKmh(previous.apex)} km/h · 出弯 ${practiceKmh(previous.exitSpeed)} km/h · 用时 ${previous.timeLabel}${practiceHistoryLine(previous,goal)}<br>第 ${previous.attempt} 次入弯制动 · ${brakeLabel(previous.braking,goal)}${retry}${bestTime}</div>`
  if(!fold)return last+details
  return `${last}<details class="race-order"><summary>上次有效（第 ${previous.attempt} 次） · ${previous.timeLabel} · 查看记录</summary>${details}</details>`
}

function practiceComparison(run,goal){
  if(!run.complete){
    if(!run.exit||!(Number.isFinite(run.approachTime)&&run.approachTime>0))return ''
    const delta=run.approachChange?` · 较第 ${run.reference.attempt} 次${run.approachChange}`:''
    return `<span style="flex-basis:100%">采样起点至弯心 <b>${formatRaceTime(run.approachTime)}</b>${delta}</span>`
  }
  if(!run.exit)return '<span style="flex-basis:100%">此弯缺少出弯点，仅统计至弯心，不比较整段用时。</span>'
  if(!Number.isFinite(run.duration)||run.duration<=0)return '<span style="flex-basis:100%">本段计时不完整，未纳入对比。</span>'
  const time=`本段用时 <b>${formatRaceTime(run.duration)}</b>`
  const {previous}=run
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
  const review=practiceFocusReview(run,goal)+latest
  if(best===previous)return status+review
  const label=`${source}（第 ${best.attempt} 次）`
  const summary=`${status?status+' · ':''}较${label}${formatChange(run.bestDifference)}`
  const braking=manualReference(run.braking)&&manualReference(best.braking)?brakeChange(run.braking.distance,best.braking.distance,'本次手动制动')+brakeChange(run.braking.releaseDistance,best.braking.releaseDistance,'本次松刹'):''
  const detail=practiceComparisonTable(run,goal,best,`本次与${label}对比`)
  return `${review}<details class="race-order" style="flex-basis:100%;min-width:0;line-height:1.6"><summary>${summary}</summary>第 ${best.attempt} 次入弯制动 · ${brakeLabel(best.braking,goal)}${braking}${detail}</details>`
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
  return `<table style="flex-basis:100%;width:100%;text-align:center;line-height:1.6">
    <caption style="text-align:left;color:var(--muted)">${caption}</caption>
    <thead><tr><th scope="col">用时</th><th scope="col">本次</th><th scope="col">第 ${previous.attempt} 次</th><th scope="col">时间差</th></tr></thead>
    <tbody>${times}</tbody>${line}${breakdown}
    <tbody><tr><th scope="col">km/h</th><th scope="col">本次</th><th scope="col">第 ${previous.attempt} 次</th><th scope="col">速度差</th></tr>${rows}</tbody></table>`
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
  if(!Number.isFinite(run.crossing))return `${end}在计时线${run.end===goal.length?'上':'后'}，练习计时将持续到${end}。`
  if(run.end===goal.length)return `${end}与计时线重合，练习段在第 2 圈开始时结束。`
  if(run.start===goal.length)return '采样起点与计时线重合，练习段从第 2 圈起点开始。'
  if(run.start>goal.length)return '练习采样区间位于第 2 圈，练习段用时单独统计。'
  if(goal.distance===goal.length)return '弯心位于计时线上。弯心前属于起步段，弯心后用时从第 2 圈起点算起。'
  if(run.previous?.beforeLine>0&&run.previous.afterLine>0)return '过线前属于起步段，过线后从第 2 圈起点计至出弯点。'
  const before=practiceInterval(run.crossing-run.startTime)
  const speed=practiceKmh(run.lineSpeed)
  const after=run.complete?`第 2 圈起点至${end} ${practiceInterval(run.finishedAt-run.crossing)}。`:'第 2 圈已开始，练习计时继续。'
  return `起步段采样起点至计时线 ${before}，过线速度 ${speed} km/h。${after}`
}

function practiceInterval(seconds){
  return seconds>0&&seconds<.001?'不足 0.001 秒':formatRaceTime(seconds)
}

function practiceSpeedReview(sim,goal,run){
  const offset=run.lowPoint-goal.distance
  const point=Math.abs(offset)<.5?'弯心':`弯心${offset<0?'前':'后'} ${Math.round(Math.abs(offset))} m`
  const start=run.entry?'入弯点':`弯心前 ${Math.round(run.lead)} m`
  const end=!run.complete?'当前位置':run.exit?'出弯点':'弯心'
  const speed=value=>practiceKmh(value)+' km/h'
  const entry=run.entry&&!run.previous&&Number.isFinite(run.entrySpeed)?`<span>入弯 <b>${speed(run.entrySpeed)}</b></span>`:''
  const apex=run.previous?'':`<span>练习弯心 <b>${speed(run.apex)}</b></span>`
  const exit=run.complete&&run.exit&&!run.previous&&Number.isFinite(run.exitSpeed)?`<span>出弯 <b>${speed(run.exitSpeed)}</b></span>`:''
  const minimum=run.previous?`本次最低点在${point}`:`${run.complete?'最低':'截至目前最低'} <b>${speed(run.minimum)}</b>（${point}）`
  const crossing=practiceLineReview(goal,run)
  const target=!run.complete&&practiceTargetInfo(sim,goal)
  const progress=target?.exit?`距${target.crossing&&!target.line?'跨线':''}出弯点 ${target.remaining} m，出弯后再比较本段用时。`:''
  return `<div class="practice-review" style="display:flex;flex-wrap:wrap;gap:3px 14px;margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums">
    ${entry}${apex}${exit}
    <span>${minimum}</span>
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

function currentTiming(sim){
  const current=currentSplits.get(sim)
  if(sim.valid===false&&!practiceStart(sim)&&sim.started!==false&&!sim.finished){
    const active=current?.number===sim.lap?current:null
    if(!active?.stopped){
      const stopReason=active?.issue||(!active||active.resetSerial===sim.resetSerial?drivingIssue(sim):'')
      const stopped=active?.interruptedAt??(active?.segments.length??0)+1
      currentSplits.set(sim,{number:sim.lap,stopped,stopReason})
    }
    return
  }
  if(!current)return
  if(!current.stopped&&current.number===sim.lap&&current.resetSerial===sim.resetSerial&&timingActive(sim))return current
  currentSplits.delete(sim)
}

function splitReference(laps){
  return laps?.splitBest??null
}

function splitRestart(reference){
  return reference?`下圈沿用第 ${reference.number} 圈分段参考。`:'下圈重新采集三段用时。'
}

export function timedReferenceNumber(sim){
  return splitReference(timedLaps.get(sim))?.number
}

export function timedInterruption(sim){
  if(sim?.settings?.race!==false||sim.finished||practiceStart(sim))return ''
  if(sim.valid===false)return resetThisLap(sim,timedLaps.get(sim))?'已复位':'本圈无效'
  return currentTiming(sim)?.issue?'分段中断':''
}

export function timedStopDescription(sim,interruption=timedInterruption(sim)){
  if(!interruption)return ''
  currentTiming(sim)
  const current=currentSplits.get(sim)
  const segment=current?.stopped??current?.interruptedAt
  const reason=current?.stopReason||current?.issue
  const stage=segment?`第 ${segment} 段`:''
  const cause=reason?`（${reason}）`:''
  const status=sim.valid===false?`${interruption==='已复位'?'已复位，':''}本圈无效`:'整圈计时继续'
  const returnPoint=timedReturnPoint(sim)
  const reminder=returnPoint?`，再过分段 ${returnPoint} 不恢复采样`:''
  return `${stage}停止分段对比${cause}，${status}${reminder}`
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

export function timedReturnPoint(sim){
  const current=currentSplits.get(sim)
  const length=sim.path?.track?.length
  if(current?.number!==sim.lap||!(length>0)||!Number.isFinite(sim.progress)||repeatedStarts(sim,length))return 0
  const stopped=current?.stopped??current?.interruptedAt
  for(let segment=1;segment<stopped;segment++){
    if(sim.progress<splitStation(sim.lap,length,segment))return segment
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
  const current=currentTiming(sim)
  if(current?.issue)return 0
  return current?current.segments.length+1:1
}

function splitIssue(sim,current,progress,time){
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
  const current={number,resetSerial:sim.resetSerial,progress:(number-1)*length,time:0,elapsed:0,segments:[]}
  const laps=timedLaps.get(sim)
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
  if(active?.issue){
    if(practice)recordPracticeSpeed(sim,pedal)
    return ''
  }
  const clockGap=sim.clock-current.clock-(time-current.time)
  const discontinuity=current.clock!=null&&(!Number.isFinite(clockGap)||Math.abs(clockGap)>1e-7)
  const issue=current.issue||(discontinuity?'计时采样中断':splitIssue(sim,current,progress,time))
  if(issue){
    current.issue=issue
    current.interruptedAt=current.segments.length+1
    current.segments.length=0
    if(practice)recordPracticeSpeed(sim,pedal)
    return `第 ${current.interruptedAt} 段${issue}，停止分段对比，整圈计时继续`
  }
  if(practice)recordPracticeSpeed(sim,pedal)
  const before=current.segments.length
  advanceSplits(current,length,progress,time)
  if(Number.isFinite(sim.clock))current.clock=sim.clock
  if(before===current.segments.length)return ''
  const index=current.segments.length-1,seconds=current.segments[index]
  const best=splitReference(timedLaps.get(sim))
  const result=`第 ${index+1} 段 ${formatRaceTime(seconds)}`
  if(!best)return `${result} · 三段齐全且整圈有效后建立参考`
  const segment=index===1?` · 单段${formatChange(splitDifference(seconds,best.segments[index]))}`:''
  return `${result}${segment} · 较分段参考第 ${best.number} 圈${cumulativeChange(current,best)}`
}

function completeSplits(sim,number,remaining,dt){
  const current=currentSplits.get(sim)
  if(!current||current.number>number)return {}
  currentSplits.delete(sim)
  if(!sim.lastValid||current.stopped||current.number!==number||current.resetSerial!==sim.resetSerial)return {}
  if(current.issue)return {issue:current.issue}
  const length=sim.path?.track?.length
  if(!Number.isFinite(length)||length<=0)return {}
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

function crossingDistances(sim,remaining,dt){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length||!Number.isFinite(remaining)||remaining<0)return
  if(remaining>0&&(!Number.isFinite(dt)||dt<=0||remaining>dt))return
  const fraction=remaining?remaining/dt:0
  return sim.rivals.map(rival=>{
    if(!rival||!Number.isFinite(rival.distance))return
    const {distance,previousDistance}=rival
    if(!fraction)return distance
    if(!Number.isFinite(previousDistance))return
    return distance+(previousDistance-distance)*fraction
  })
}

export function recordRaceLeader(sim,startProgress,dt){
  if(!sim?.settings?.race||sim.started===false||!Array.isArray(sim.rivals))return
  if(sim.valid===false&&Math.abs(sim.side)>sim.road?.width+1.3)raceDepartures.set(sim,sim.lap)
  if(sim.lap===3&&sim.progress>=3*sim.path?.track?.length-35&&!sim.finished){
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
  if(sim.clock>0&&sim.clock<=dt+1e-9&&!startingPositions.has(sim)&&Number.isFinite(startProgress)&&sim.rivals.length&&sim.rivals.every(rival=>Number.isFinite(rival?.previousDistance))){
    const ahead=sim.rivals.filter(rival=>rival.previousDistance>startProgress)
    startingPositions.set(sim,ahead.length+1)
  }
  recordRivalCrossings(sim,dt,sim.clock)
  if(raceLeaders.has(sim))return
  for(const rival of sim.rivals){
    if(rival?.finished)return captureRaceLeader(sim,startProgress,dt,0)
  }
}

function recordRivalCrossings(sim,dt,clock){
  const length=sim.path?.track?.length
  if(!(length>0&&dt>0&&clock>=dt)||!Number.isFinite(length)||!Number.isFinite(clock)||!Array.isArray(sim.rivals))return
  for(const rival of sim.rivals){
    if(!rival||!(rival.distance>rival.previousDistance)||rival.distance<length||rival.distance>=3*length)continue
    const number=Math.floor(rival.distance/length)
    if(number<1||number>2||!Number.isInteger(number))continue
    const line=number*length
    if(rival.previousDistance>=line||rival.previousDistance<(number-1)*length)continue
    const elapsed=clock-dt*((rival.distance-line)/(rival.distance-rival.previousDistance))
    if(!(elapsed>0&&elapsed<=clock))continue
    let records=rivalCrossings.get(rival)
    if(records?.sim!==sim){
      records={sim,times:[]}
      rivalCrossings.set(rival,records)
    }
    records.times[number-1]??=elapsed
  }
}

function captureRaceLeader(sim,startProgress,dt,remaining){
  const length=sim.path?.track?.length,end=sim.clock+remaining
  if(!(length>0)||!Number.isFinite(length*3)||!Number.isFinite(end)||!(dt>0)||!Number.isFinite(dt)||remaining<0||remaining>dt)return
  let time=sim.finished?sim.clock:Infinity,driver=0
  for(let index=0;index<sim.rivals.length;index++){
    const rival=sim.rivals[index]
    if(typeof rival?.finished!=='boolean')return
    if(!rival.finished)continue
    if(!finishTimeKnown(rival,end))return
    if(rival.finishTime<time){time=rival.finishTime;driver=index+1}
  }
  const elapsed=end-time
  if(!Number.isFinite(elapsed)||elapsed<0||elapsed>dt+Number.EPSILON*end*8)return
  const offset=Math.min(dt,elapsed)
  const distances=crossingDistances(sim,offset,dt)
  if(!distances)return
  const line=3*length
  const player=sim.finished&&sim.clock===time?line:offset===0?sim.progress:sim.progress+(startProgress-sim.progress)*offset/dt
  const gaps=[player,...distances].map((distance,index)=>{
    if(index===driver||index&&sim.rivals[index-1].finished&&sim.rivals[index-1].finishTime===time)return 0
    if(Number.isFinite(distance)&&distance<line)return lapDistance(line-distance,length)
  })
  raceLeaders.set(sim,{driver,time,gaps})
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

function positionAtLine(sim,line,remaining,dt){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length)return null
  const interpolate=Number.isFinite(line)&&line>0&&Number.isFinite(dt)&&dt>0&&Number.isFinite(remaining)&&remaining>=0&&remaining<=dt
  let position=1
  for(const rival of sim.rivals){
    if(typeof rival?.finished!=='boolean')return null
    if(!rival.finished&&(!Number.isFinite(rival.distance)||interpolate&&remaining>0&&!Number.isFinite(rival.previousDistance)))return null
    if(interpolate&&aheadAtLine(rival,line,remaining,dt))position++
  }
  if(interpolate)return position
  const current=sim.racePosition
  return Number.isSafeInteger(current)&&current>=1&&current<=sim.rivals.length+1?current:null
}

function resetThisLap(sim,laps){
  const serial=laps?.resetSerial??(sim.practiceTarget!=null?sim.practiceStartSerial:1)
  return Number.isSafeInteger(serial)&&Number.isSafeInteger(sim.resetSerial)&&sim.resetSerial>serial
}

function recordTimedLap(sim,number,remaining,dt,startProgress){
  let laps=timedLaps.get(sim)
  if(!laps){
    laps={completed:0,invalid:0,resets:0}
    timedLaps.set(sim,laps)
  }
  if(laps.completed>=number)return
  const reset=resetThisLap(sim,laps)
  laps.completed=number
  laps.resetSerial=sim.resetSerial
  laps.crossing=Number.isFinite(sim.clock)&&Number.isFinite(remaining)&&remaining>=0&&remaining<=dt?sim.clock-remaining:undefined
  const velocity=Math.hypot(sim.speed,sim.lat??0)
  laps.velocity=Number.isFinite(velocity)?velocity:undefined
  if(sim.practiceTarget!=null&&number===1){
    laps.practiceReset=reset
    const goal=practiceGoal(sim)
    const run=goal&&practiceRuns.get(goal)
    if(run&&!goal.interrupted&&!run.complete&&run.crossing==null){
      run.crossingPending=true
      goal.pendingLine={serial:sim.resetSerial,clock:sim.clock,progress:sim.progress,start:startProgress,dt,time:laps.crossing,timed:dt!=null||remaining!=null}
    }
    return
  }
  const current=currentSplits.get(sim)
  const {segments,issue}=completeSplits(sim,number,remaining,dt)
  const stopped=current?.number===number?current.stopped??current.interruptedAt??current.segments.length+1:undefined
  if(!sim.lastValid){
    laps.invalid++
    if(reset)laps.resets++
    laps.stopped=stopped
    const earlier=current?.number===number?current.stopReason??current.issue:undefined
    laps.stopReason=earlier||(!reset?drivingIssue(sim):'')
    return
  }
  const reference=splitReference(laps)
  laps.previous=laps.latest
  laps.latest={number,time:sim.last,skipped:laps.invalid,resetLaps:laps.resets,segments,issue,stopped:issue?stopped:undefined}
  if(laps.best)laps.latest.priorBest={number:laps.best.number,change:timeDifference(sim.last,laps.best.time)}
  if(segments&&reference){
    laps.latest.reference=reference.number
    laps.latest.changes=segments.map((seconds,index)=>splitDifference(seconds,reference.segments[index]))
    laps.latest.totalChange=timeDifference(sim.last,reference.time)
  }
  if(segments){
    const last=laps.lastComplete
    if(last&&last.number<number-1){
      laps.latest.recoveredFrom=last.number
      if(last!==reference)laps.latest.recoveredChanges=segments.map((seconds,index)=>splitDifference(seconds,last.segments[index]))
    }
    laps.lastComplete=laps.latest
    if(!reference||sim.last<reference.time)laps.splitBest=laps.latest
    laps.fastest=segments.map((seconds,index)=>{
      const prior=laps.fastest?.[index]
      return prior&&splitDifference(seconds,prior.seconds)>=0?prior:{number,seconds}
    })
  }
  if(!laps.best||sim.last<laps.best.time||sim.last===laps.best.time&&segments&&!laps.best.segments)laps.best=laps.latest
  laps.invalid=0
  laps.resets=0
  laps.stopped=undefined
  laps.stopReason=undefined
}

export function completeLapRecord(sim){
  return Number.isFinite(sim.last)&&sim.last>0&&typeof sim.lastValid==='boolean'
}

function completedLapNumber(sim){
  return sim.finished?3:sim.lap-1
}

function finishPoses(sim,line,remaining,dt){
  const approach=finishApproaches.get(sim)
  finishApproaches.delete(sim)
  const stepStart=sim.clock+remaining-dt
  const continuous=approach&&approach.serial===sim.resetSerial&&dt>0&&remaining>0&&remaining<=dt&&
    Math.abs(sim.clock-approach.clock-(dt-remaining))<=Number.EPSILON*Math.max(1,sim.clock)*8
  const fraction=continuous?remaining/dt:0
  return [sim,...sim.rivals].map((vehicle,index)=>{
    if(!vehicle)return
    const {side,speed,yaw,previousDistance,distance,road}=vehicle
    const from=index?approach?.sides[index-1]:approach?.side
    const lateral=fraction&&Number.isFinite(from)?side+(from-side)*fraction:side
    const turn=!index&&fraction&&Number.isFinite(approach.yaw)?approach.yaw-yaw:0
    const heading=turn?yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*fraction:yaw
    const roadPose=road&&[road.x,road.z,road.rx,road.rz].every(Number.isFinite)?{x:road.x,z:road.z,rx:road.rx,rz:road.rz}:undefined
    const crossing=previousDistance<line&&distance>=line&&(vehicle.finishTime===sim.clock||vehicle.finishTime>stepStart)
    return {side:lateral,speed,yaw:heading,road:roadPose,crossing}
  })
}

export function raceFinishPosition(sim){
  if(!sim.finished)return sim.racePosition
  const last=raceLaps.get(sim)?.[2]
  return last?.finishers?last.position:raceFinishStatus(sim).position
}

export function raceFieldSize(sim){
  const finishers=sim.finished?raceLaps.get(sim)?.[2]?.finishers:null
  return finishers?.length??(sim.rivals?.length??0)+1
}

function pendingSummary(entries){
  let pending=0,lapped=0,missing=0,unknown=0
  let closest
  for(const entry of entries){
    if(entry.unconfirmed){unknown++;continue}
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
  const field=unknown?`共 ${entries.length} 人，含你在内 ${completed} 人已确认冲线，${pending} 人未冲线，${unknown} 人记录待确认`:''
  return {pending,missing,closest,groups:groups.join('，'),unknown,completed,field}
}

function laterFinishers(entries,player,uncertain){
  if(!player.finished)return ''
  const later=entries.filter(entry=>entry.finished&&entry.time>player.time)
  if(!later.length)return ''
  const difference=timeDifference(later[0].time,player.time)
  const reported=!uncertain&&(difference<.001||player===entries[0]&&entries[1]===later[0])
  if(reported&&timeDifference(later[later.length-1].time,player.time)<.001)return `同一计时步内还有 ${later.length} 名对手在你之后冲线`
  const drivers=later.map(entry=>entry.driver).join('、')
  const gap=reported?'':`，${later.length>1?'最早一辆':''}比你晚 ${gapTime(difference)}`
  return `同一计时步内，对手 ${drivers} 在你之后冲线${gap}`
}

export function raceFinishStatus(sim){
  const last=raceLaps.get(sim)?.[2]
  if(sim.finished&&last?.status)return last.status
  const entries=last?.finishers??rankedDrivers(sim,last?.distances)
  if(!entries)return {position:null,pending:Array.isArray(sim.rivals)?sim.rivals.filter(rival=>rival?.finished===false).length:0,uncertain:true,decision:''}
  const index=entries.findIndex(entry=>!entry.driver)
  if(!sim.finished){
    const uncertain=entries.some(entry=>entry.unconfirmed)
    const position=uncertain?null:index+1
    const pending=entries.filter(entry=>entry.driver&&!entry.finished&&!entry.unconfirmed).length
    const first=!uncertain&&entries[0].finished?leaderSummary(entries,entries[index],sim.path.track.length):''
    return {position,pending,groups:'',pursuit:'',uncertain,decision:'',first}
  }
  const {pending,groups,closest,missing,unknown,field}=pendingSummary(entries)
  const uncertain=unknown>0
  const position=uncertain?null:index+1
  const {decision='',compactDecision='',closeFinish=''}=uncertain?{}:finishDecision(entries,index)
  const gap=position>1?timeDifference(entries[index].time,entries[0].time):0
  const first=position>1&&(position!==2||gap>=.001)?`落后首车 ${gapTime(gap)}`:
    position===1&&entries[1]?.finished&&!decision?`领先第二名 ${gapTime(timeDifference(entries[1].time,entries[0].time))}`:''
  const lapped=closest?.lapsBehind?`被你套 ${closest.lapsBehind} 圈，尚有 ${closest.unfinished} 圈未完成，`:''
  const provisional=closest&&!missing&&!uncertain?entries.indexOf(closest)+1:0
  const remaining=provisional?`约剩 ${distanceGap(-closest.gap,sim.path.track.length)}`:''
  const pursuit=provisional?`暂列 P${provisional} 的对手 ${closest.driver} ${lapped}${remaining}`:''
  const compactPursuit=provisional?`暂 P${provisional} ${remaining}`:''
  const lapPursuit=provisional&&closest.lapsBehind?`暂 P${provisional} 被套${closest.lapsBehind}圈 · ${closest.unfinished}圈未完`:''
  const movement=gridChange(sim,position)
  const later=laterFinishers(entries,entries[index],uncertain)
  const margin=position===1&&provisional===2?`冲线时领先约 ${distanceGap(-closest.gap,sim.path.track.length)}`:''
  const status={position,pending,groups,pursuit,compactPursuit,lapPursuit,uncertain,unknown,field,decision,compactDecision,closeFinish,first,movement,later,margin}
  if(last?.finishers)last.status=Object.freeze(status)
  return status
}

function finishDecision(entries,index){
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
  if(tied.length){
    const group=tied.length>1?`与 ${tied.length} 名对手同时冲线`:'与后车同时冲线'
    const decision=(early?'落后前车不足 1 毫秒，':'')+group+'，你排在前'
    const simultaneous=tied.length>1?`${tied.length+1}人同刻你优先`:'同时冲线优先'
    const compactDecision=early?`落后<1ms · ${simultaneous}`:simultaneous
    return {decision,compactDecision,closeFinish:details.join('，'),early}
  }
  const compactDecision=early&&late?'前后差均<1ms':early?'落后前车<1ms':'领先后车<1ms'
  const decision=early&&late?'与前后车均相差不足 1 毫秒':early?'落后前车不足 1 毫秒':'领先后车不足 1 毫秒'
  return {decision,compactDecision,closeFinish:details.join('，'),early}
}

export function raceFinishDistance(sim,index){
  const last=raceLaps.get(sim)?.[2]
  const entry=last?.byDriver?.[index+1]
  if(entry&&!entry.finished&&entry.lapsBehind==null)return
  if(last?.finishers&&!entry)return
  const time=entry?entry.time:raceFinishTime(sim,index)
  if(!entry&&sim.finished&&time==null)return
  if(sim.finished&&time!=null&&time===(last?.crossing??sim.clock)){
    const line=3*sim.path?.track?.length
    if(Number.isFinite(line)&&line>0)return line
  }
  const distance=last?last.distances?.[index]:sim.finished?undefined:sim.rivals?.[index]?.distance
  if(Number.isFinite(distance))return distance
}

export function raceFinishPose(sim,index){
  const poses=raceLaps.get(sim)?.[2]?.poses
  if(poses)return poses[index+1]
  return index<0?sim:sim.rivals?.[index]
}

export function raceFinishTime(sim,index){
  const byDriver=raceLaps.get(sim)?.[2]?.byDriver
  if(byDriver)return byDriver[index+1]?.time
  if(index===-1&&sim.finished)return sim.clock
  const rival=sim.rivals?.[index]
  if(rival?.finished&&finishTimeKnown(rival,sim.clock))return rival.finishTime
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

export function finalCornerApproach(sim,track=sim.path?.track){
  if(!sim.settings?.race||sim.finished||sim.lap!==3||!track||!Number.isFinite(sim.progress)||sim.progress<2*track.length||reverseMotion(sim))return null
  const turn=finalCorner(track)
  if(!turn||!Number.isFinite(turn.entry)||turn.entry>turn.distance||turn.direction!=='L'&&turn.direction!=='R')return null
  const station=sim.progress-2*track.length
  if(station>=turn.distance||turn.entry-station>300)return null
  if(station>=turn.entry)return {turn,apex:true,distance:Math.ceil(turn.distance-station)}
  for(const other of track.landmarks){
    if(other===turn)continue
    if(other.entry>=station&&other.entry<turn.entry||other.distance>=station&&other.distance<turn.entry)return null
  }
  return {turn,apex:false,distance:Math.ceil(turn.entry-station)}
}

export function finalCornerGuide(sim,track=sim.path?.track){
  const approach=finalCornerApproach(sim,track)
  if(!approach)return ''
  const side=approach.turn.direction==='L'?'左':'右'
  return `末弯向${side}${approach.apex?' · 弯心':''} ${approach.distance} m`
}

export function raceRunIn(sim,track=sim.path?.track){
  if(!sim.settings?.race||sim.finished||sim.lap!==3||!track)return Infinity
  const remaining=3*track.length-sim.progress
  if(!(remaining>0)||remaining>track.length)return Infinity
  if(remaining<=100)return remaining
  const corner=finalCorner(track)
  return corner&&sim.progress>=2*track.length+corner.distance?remaining:Infinity
}

export function raceLapIssue(sim,number=sim.lap){
  if(!sim.settings?.race||!Number.isSafeInteger(number)||number<1||number>3)return ''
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

export function recordRaceLap(sim,remaining,dt,startProgress){
  if(!sim?.settings)return
  const complete=completeLapRecord(sim)
  if(!complete&&!(sim.settings.race&&Number.isFinite(sim.clock)&&sim.clock>0))return
  const number=completedLapNumber(sim)
  if(!Number.isSafeInteger(number)||number<1)return
  if(!sim.settings.race)return recordTimedLap(sim,number,remaining,dt,startProgress)
  if(number>3)return
  let laps=raceLaps.get(sim)
  if(!laps){
    laps=[]
    raceLaps.set(sim,laps)
  }
  const recorded=laps[number-1]
  if(recorded){
    if(recorded.valid==null&&complete&&recorded.crossing===(sim.finished?sim.clock:sim.clock-remaining)){
      recorded.time=sim.last
      recorded.issue=raceLapIssue(sim,number)
      recorded.valid=sim.lastValid
    }
    return
  }
  const distances=crossingDistances(sim,remaining,dt)
  const line=number*sim.path?.track?.length
  if(distances)recordRivalCrossings(sim,dt,sim.finished?sim.clock+remaining:sim.clock)
  const finishers=sim.finished?rankedDrivers(sim,distances,distances?remaining:0):undefined
  const byDriver=finishers?[]:undefined
  if(finishers)for(const entry of finishers)byDriver[entry.driver]=entry
  const poses=finishers?finishPoses(sim,line,remaining,dt):undefined
  if(finishers&&!raceLeaders.has(sim))captureRaceLeader(sim,startProgress,dt,remaining)
  const position=sim.finished?
    finishers&&!finishers.some(entry=>entry.unconfirmed)?finishers.findIndex(entry=>!entry.driver)+1:null:
    positionAtLine(sim,line,remaining,dt)
  const prior=number===1?startingPositions.get(sim):laps[number-2]?.position
  const movement=positionChange(prior,position,number===1?'发车':'上圈过线')
  const crossing=sim.finished?sim.clock:distances?sim.clock-remaining:undefined
  const leaderFinished=!sim.finished&&Number.isFinite(crossing)&&sim.rivals?.some(rival=>rival?.finished&&rival.finishTime>0&&rival.finishTime<=crossing)
  const valid=complete||sim.lastValid===false?sim.lastValid:null
  const issue=valid===false?raceLapIssue(sim,number):''
  const crossings=finishers?sim.rivals.map(rival=>{
    const records=rivalCrossings.get(rival)
    return records?.sim===sim?records.times.slice():[]
  }):undefined
  laps[number-1]={time:sim.last,valid,issue,position,movement,crossing,leaderFinished,distances,finishers,byDriver,poses,crossings,serial:sim.resetSerial}
}

function positionChange(prior,position,source){
  if(!Number.isSafeInteger(prior)||!Number.isSafeInteger(position)||position<1||prior<1||prior===position)return ''
  const change=prior-position
  return `较${source}${change>0?'上升':'下降'} ${Math.abs(change)} 位`
}

function gridChange(sim,position){
  const start=startingPositions.get(sim)
  if(!start||!position)return ''
  if(start!==position)return positionChange(start,position,`发车 P${start} `)
  if(raceLaps.get(sim)?.some(lap=>lap.position&&lap.position!==start))return `回到发车名次 P${start}`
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

function lapLeader(lap,index,length){
  if(index>=2||!lap.distances?.length||!Number.isSafeInteger(lap.position)||!(length>0))return ''
  if(lap.leaderFinished)return `当时首车已冲线 · 你还剩 ${2-index} 圈`
  const line=(index+1)*length
  const first=Math.max(...lap.distances)
  if(!Number.isFinite(first))return ''
  const drivers=lap.distances.flatMap((distance,slot)=>distance===first?[slot+1]:[]).join('、')
  if(lap.position>1)return first>line?`过线时距领跑车 ${drivers} ${distanceGap(first-line,length)}`:''
  if(first>line)return ''
  if(first===line)return `过线时与对手 ${drivers} 进度相同`
  return `过线时领先对手 ${drivers} ${distanceGap(line-first,length)}`
}

function lapLeaderTime(sim,lap,index){
  if(index>=2||!Number.isFinite(lap.crossing)||!lap.position||!lap.distances?.length||lap.distances.length!==raceFieldSize(sim)-1)return ''
  const finish=sim.finished?raceLaps.get(sim)?.[2]:null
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
  if(!drivers.length||lap.position===1&&first<lap.crossing||lap.position>1&&first>=lap.crossing)return ''
  const fastest=drivers.join('、')
  if(first===lap.crossing)return `与对手 ${fastest} 同时过线`
  const change=formatChange(timeDifference(lap.crossing,first),'早','晚')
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
  const best=laps.reduce((fastest,lap)=>lap.valid?Math.min(fastest,lap.time):fastest,Infinity)
  const firstBest=laps.findIndex(lap=>lap?.valid&&lap.time===best)
  const items=laps.map((lap,index)=>{
    const {time,valid,position,movement}=lap
    const status=valid==null?'圈速记录不完整':!valid?raceLapValidity(lap):index===firstBest?'你的本场最佳':time===best?`追平第 ${firstBest+1} 圈最佳`:'较个人本场最佳'+segmentChange(time,best)
    const place=Number.isSafeInteger(position)&&position>0?' · P'+position:position===null?' · 名次待确认':''
    const interval=lapLeader(lap,index,sim.path?.track?.length)
    const crossing=lapLeaderTime(sim,lap,index)
    const relation=[movement,interval,crossing].filter(Boolean).map(text=>`<span style="display:block;color:var(--muted)">${text}</span>`).join('')
    return `<li${time===best&&valid?' class="fastest"':''}>第 ${index+1} 圈${place}<b>${formatRaceTime(time)}</b>${status}${relation}</li>`
  }).join('')
  return `<ol class="race-laps" aria-label="你的单圈成绩及过线名次">${items}</ol>`
}

function gapTime(seconds){
  if(seconds<.001)return '不足 1 毫秒'
  const milliseconds=displayMilliseconds(seconds)
  if(milliseconds>=60000)return raceClock(milliseconds)
  return (milliseconds/1000).toFixed(3)+' 秒'
}

function timedReference({latest,previous}){
  const number=`第 ${previous.number} 圈`
  return latest.skipped?`上次有效圈（${number}）`:number
}

function timedBestLabel(latest,laps){
  if(latest.priorBest?.change===0)return ` · 追平第 ${latest.priorBest.number} 圈的本场整圈最佳`
  return latest===laps.best?' · 本场整圈最佳':''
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

function splitInterruption(lap){
  return lap.stopped?`第 ${lap.stopped} 段停止采样（${lap.issue}）`:lap.issue||'分段不全'
}

function referenceNotice(laps){
  const {latest}=laps,reference=splitReference(laps)
  if(!latest.segments){
    const reason=splitInterruption(latest)
    return reason+(reference?`，沿用第 ${reference.number} 圈分段参考`:'，分段参考待建立')
  }
  if(reference===latest)return `第 ${latest.number} 圈${latest.reference?'更新':'建立'}分段参考`
  return `分段参考第 ${reference.number} 圈`
}

function splitSourceReview(laps,showPrevious){
  const {latest,best}=laps
  const reference=splitReference(laps)
  const reason=latest.segments?'':`第 ${latest.number} 圈`
  const time=reference&&reference!==latest&&reference!==best?` <b>${formatRaceTime(reference.time)}</b>`:''
  const compared=showPrevious&&reference===latest&&latest.priorBest?.number===best.number
  const difference=reference&&reference!==best&&!compared?` · 参考圈较整圈最佳${segmentChange(reference.time,best.time)}`:''
  if(!showPrevious)return `<span>${reference?`分段参考第 ${reference.number} 圈${time}${difference}`:'尚无完整分段参考'}</span>`
  return `<span>${reason}${referenceNotice(laps)}${time}${difference}</span>`
}

function invalidStreak(laps){
  const {completed,invalid,resets}=laps
  const range=invalid===1?`第 ${completed} 圈无效`:`第 ${completed-invalid+1} 至 ${completed} 圈连续无效`
  const reason=laps.stopReason?`（${laps.stopReason}）`:''
  const stopped=laps.stopped?` · ${invalid===1?'':'最近一圈'}第 ${laps.stopped} 段停止采样${reason}`:''
  return range+(resets?invalid===1?'（曾复位）':`（其中 ${resets} 圈曾复位）`:'')+stopped
}

export function lapFeedback(sim,personalBest){
  const laps=timedLaps.get(sim)
  const number=completedLapNumber(sim)
  const completed=`第 ${number} 圈${sim.finished?'（末圈）':''}`
  if(sim.practiceTarget!=null&&sim.lap===2&&!sim.settings.race){
    const prefix=laps?.practiceReset?'起步段复位不影响本圈 · ':'起步段不计圈速 · '
    const goal=practiceGoal(sim)
    const run=goal&&!goal.interrupted?practiceRuns.get(goal):null
    let target=''
    if(goal&&!goal.interrupted){
      if(goal.distance===goal.length)target=' · 弯心与计时线重合'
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
    return `${status}，${current}已重新计时`+(reference?` · 分段参考第 ${reference.number} 圈`:' · 重新采集三段用时')
  }
  const result=completed+'　'+(personalBest?'个人最佳　':'')+formatRaceTime(sim.last)
  if(sim.settings.race){
    const recorded=raceLaps.get(sim)
    const {position,movement}=recorded?.[number-1]??{}
    const rank=Number.isSafeInteger(position)&&position>0?` · 过线 P${position}${movement?' · '+movement:''}`:position===null?' · 名次待确认':''
    if(sim.lastValid===false)return `${completed}${raceLapValidity(recorded?.[number-1]??{issue:raceLapIssue(sim,number)})}，仍计入总用时${rank}`
    if(!completeLapRecord(sim))return `${completed}圈速记录不完整${rank}`
    return result+rank+raceLapChange(recorded,number)
  }
  const last=laps?.latest
  if(last?.number!==number)return result
  const best=personalBest?'':timedBestLabel(last,laps)
  const restored=last.recoveredFrom?' · 恢复完整分段':''
  const summary=result+best+timedComparison(laps)+restored
  const updated=last===splitReference(laps)
  const separate=updated&&last!==laps.best&&laps.best===laps.previous?` · 整圈最佳第 ${laps.best.number} 圈`:''
  const notice=updated?` · ${last.reference?'已更新':'已建立'}分段参考${separate}`:' · '+referenceNotice(laps)
  if(!last.segments)return summary+notice
  if(!last.reference)return summary+` · 末段 ${formatRaceTime(last.segments[2])}`+notice
  const change=formatChange(last.changes[2])
  if(last.reference===(last.priorBest?.number??laps.previous?.number)){
    return `${summary}，末段${change}${notice}`
  }
  if(!updated)return `${summary} · 末段较分段参考第 ${last.reference} 圈${change}`
  return `${summary} · 末段较第 ${last.reference} 圈${change}${notice}`
}

function splitHighlight(milliseconds,index){
  if(milliseconds.length<2)return ''
  const value=milliseconds[index]
  if(!value)return ''
  const extreme=value<0?Math.min(...milliseconds):Math.max(...milliseconds)
  if(value!==extreme||milliseconds.indexOf(value)!==milliseconds.lastIndexOf(value))return ''
  return value<0?'提速最多':'失时最多'
}

function timingHistory(laps,history){
  const fastest=laps?.fastest
  if(!fastest&&!history)return ''
  const common=fastest?.every(entry=>entry.number===fastest[0].number)
  const source=common?`（第 ${fastest[0].number} 圈）`:''
  const segments=fastest?.map(({number,seconds},index)=>{
    const lap=common?'':`（第 ${number} 圈）`
    return `<span>第 ${index+1} 段 <b>${formatRaceTime(seconds)}</b>${lap}</span>`
  }).join('')
  const title=fastest?'圈速历史与各段最佳':'圈速历史'
  const record=fastest?`<b style="flex-basis:100%">本场各段最佳${source}</b>${segments}<span>仅统计三段齐全的有效圈。实时差值按同一完整参考圈计算。</span>`:''
  return `<details class="race-order" style="flex-basis:100%;min-width:0;font-size:13px"><summary>${title}</summary><div style="display:flex;flex-wrap:wrap;gap:5px 12px">${history}${record}</div></details>`
}

function splitReview(sim,laps){
  const current=currentTiming(sim),best=splitReference(laps),last=laps?.lastComplete
  const active=current?.segments.length>0
  const next=nextTimedSplit(sim)
  const distance=timedSplitDistance(sim,sim.path?.track?.length,next)
  const repeated=repeatedTimingLine(sim,sim.path?.track?.length,next)
  const repeats=repeatedStarts(sim)
  const retreat=repeats?' · '+returnLineNotice(repeats):repeated?` · 再次通过${next===1?'起点不会换圈':`分段 ${next-1} 不会重复计时`}`:''
  const ahead=retreat+(next&&distance>0&&Number.isFinite(distance)&&!drivingBackwards(sim)?` · 距${next===3?'计时线':`分段 ${next}`} ${Math.ceil(distance)} m`:'')
  const waiting=next===1&&(sim.started||best)
  const progress=current?.issue?`<span style="flex-basis:100%"><b>第 ${sim.lap} 圈${timedStopDescription(sim)}。</b>${timingDistance(sim)}${splitRestart(best)}</span>`:waiting?`<span style="flex-basis:100%">第 ${sim.lap} 圈首段尚未完成${ahead}</span>`:''
  const lap=active?current:last
  if(!lap?.segments)return {live:progress,history:''}
  const reference=active?best?.number:last.reference
  const comparison=reference?` · 对比${active?'':'当时'}分段参考第 ${reference} 圈`:''
  const recovered=!active&&last.recoveredFrom&&last===laps.latest&&!laps.invalid&&sim.valid
  const recovery=recovered&&last.recoveredChanges?`<span style="flex-basis:100%">恢复完整分段 · 较上次完整记录第 ${last.recoveredFrom} 圈${last.recoveredChanges.map((delta,index)=>` · 第 ${index+1} 段${formatChange(delta)}`).join('')}</span>`:''
  const changes=active?(best?lap.segments.map((seconds,index)=>splitDifference(seconds,best.segments[index])):[]):last.changes??[]
  const compared=!active&&reference&&sim.valid&&last===laps.latest&&!laps.invalid&&(reference===laps.previous?.number||reference===last.priorBest?.number)
  const total=!active&&reference&&!compared?' · 整圈'+formatChange(last.totalChange):''
  const cumulative=active?cumulativeChange(current,best):''
  const through=active&&lap.segments.length===2?`<span style="flex-basis:100%">前两段用时 ${formatRaceTime(current.elapsed)}${cumulative?` · <b>${cumulative}</b>`:''}</span>`:''
  const milliseconds=changes.map(changeMilliseconds)
  const entries=lap.segments.map((seconds,index)=>{
    const change=active&&lap.segments.length===1?cumulative:changes[index]==null?'':'单段'+formatChange(changes[index])
    const highlight=splitHighlight(milliseconds,index)
    const note=highlight?`<strong style="display:block;color:var(--accent)">${highlight}</strong>`:''
    return `<span style="flex:1 1 7em;min-width:0;overflow-wrap:anywhere">第 ${index+1} 段<b style="display:block;font-variant-numeric:tabular-nums">${formatRaceTime(seconds)}</b>${change}${note}</span>`
  }).join('')
  const number=`第 ${lap.number} 圈`
  const previous=sim.valid&&last?.number===sim.lap-1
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

function practiceName(sim){
  const track=sim.path?.track
  const corner=track?.landmarks?.find(mark=>mark.distance===sim.practiceTarget)
  const name=corner?.name||sim.practiceLabel
  const turn=corner?.turn?'T'+corner.turn:''
  const context=[turn,name!==turn?name:''].filter(Boolean).join(' ')
  return context.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}

function practiceContext(name,conditions){
  const settings=[conditions&1?'湿地':'干地',conditions&2?'辅助制动':'自主制动',conditions&4?'稳定辅助开':'稳定辅助关',conditions&8?'车损开':'车损关',conditions&16?'胎耗开':'胎耗关']
  if(name)settings.unshift(name)
  return `<div style="max-width:100%;margin-bottom:6px;font-size:13px;overflow-wrap:anywhere;text-wrap:balance;color:var(--muted)">${settings.join(' · ')}</div>`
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
  const name=practiceName(sim)
  let details=practiceContext(archive?'':name,sample?.conditions??practiceConditions(sim.settings))
  let summary=name?`${name} · ${attempt}`:attempt
  if(run){
    if(complete){
      summary+=run.recorded?` · 练习段 <b>${formatRaceTime(run.duration)}</b>`:run.exit?' · 数据不足，未计入对比':` · 弯心 ${practiceKmh(run.apex)} km/h`
      if(run.previous){
        summary+=` · 较上次有效（第 ${run.previous.attempt} 次）${practiceTimeChange(run.duration,run.previous.duration)}`
        if(run.bestDifference<=0)summary+=run.bestDifference===0?' · 追平整段最佳':' · 刷新整段最佳'
      }
      if(reason){
        const outcome=practiceOutcome(goal)
        summary+=` · 通过后${reason}${run.recorded||!run.exit?'，'+outcome:''}`
        details+=`<div style="margin-bottom:6px">通过练习段后${reason}。${outcome}。</div>`
      }
    }
    details+=practiceSpeedReview(sim,goal,run)
    if(run.recorded)details+=previousStop(goal.previousStop)
  }else{
    if(goal.beforeStart){
      summary+=' · 起步前已复位'
      details+='<div style="font-size:13px;margin-bottom:8px">起步前已复位，未计入练习次数。请从弯前重新起步。</div>'
    }else if(reason||goal.passed&&sim.started){
      const stage=goal.stoppedAt?`在${goal.stoppedAt}`:''
      summary+=` · ${stage}中断（${reason||'采样不完整'}）`
      const lastSample=goal.lastSample?`${goal.lastSample}。`:''
      details+=`<div style="font-size:13px;margin-bottom:8px">${attempt}${stage}中断（${reason||'采样不完整'}），未更新参考记录。${lastSample}请从弯前重新起步。</div>`
    }
    details+=previousPractice(sim,goal,!archive)
  }
  if(!archive)return details
  return `<details class="race-order" style="margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere"><summary>${summary} · 查看复盘</summary>${details}</details>`
}

function timedReview(sim){
  const laps=timedLaps.get(sim)
  const splits=splitReview(sim,laps)
  const goal=practiceGoal(sim)
  const point=practiceTargetInfo(sim,goal)
  const target=point&&!point.exit?`${drivingBackwards(sim)?'沿赛道正向，':''}距${point.crossing&&!point.line?'跨线':''}${point.point} ${point.remaining} m。`:''
  if(practiceStart(sim)){
    const reset=resetThisLap(sim,laps)?'起步段已复位。':''
    const timing=point?.line?`${point.line}。`:timingDistance(sim)
    const start=repeatedStarts(sim)?'进入第 2 圈后开始完整圈计时':'首次过线后开始完整圈计时（第 2 圈）'
    return `<div style="margin-bottom:10px;font-size:13px">${reset}${target}${timing}弯道练习起步段不计成绩，${start}。</div>`
  }
  const invalid=sim.valid===false
  const reference=splitReference(laps)
  if(sim.started===false&&!invalid&&!laps?.completed)return '<div style="margin-bottom:10px;font-size:13px">等待起步，起步后开始整圈计时并采集三段用时。</div>'
  const establishing=timingActive(sim)&&!reference&&!currentTiming(sim)?.issue
  if(!laps?.latest&&!laps?.invalid&&!splits.live&&!invalid&&!establishing&&!target)return ''
  const current=Number.isSafeInteger(sim.lap)?`第 ${sim.lap} 圈`:'本圈'
  const pending=establishing?'三段齐全且整圈有效后建立分段参考。':''
  const restart=splitRestart(reference)
  const message=target+(invalid?`<b>${current}${timedStopDescription(sim)}。</b>${timingDistance(sim)}${restart}`:pending)
  const notice=message?`<span style="flex-basis:100%">${message}</span>`:''
  const skipped=laps?.latest?.skipped
  const resetLaps=laps?.latest?.resetLaps
  const interval=skipped?`${laps.previous?'两次有效圈之间':'首次有效圈前'}跳过 ${skipped} 个无效圈`+(resetLaps?`（其中 ${resetLaps} 圈曾复位）`:''):''
  const status=laps?.invalid?`<span style="flex-basis:100%">${invalidStreak(laps)}</span>`:''
  const skippedHistory=interval?`<span style="flex-basis:100%">${interval}</span>`:''
  const latest=laps?.latest,best=laps?.best
  const showPrevious=!laps?.invalid&&!invalid
  const comparison=latest?timedComparison(laps,showPrevious):''
  const incomplete=latest&&!latest.segments?` · ${splitInterruption(latest)}`:''
  const restored=latest?.recoveredFrom&&showPrevious?' · 恢复完整分段':''
  const record=latest?timedBestLabel(latest,laps):''
  const summary=latest?`<span>最近有效圈 · 第 ${latest.number} 圈 <b>${formatRaceTime(latest.time)}</b>${incomplete}${record}${restored}</span>`:''
  const change=comparison?`<span>第 ${latest.number} 圈${comparison}</span>`:''
  const benchmark=best&&best!==latest?`<span>本场整圈最佳 · 第 ${best.number} 圈 <b>${formatRaceTime(best.time)}</b>${best.segments?'':'（分段不全）'}</span>`:''
  const source=latest?splitSourceReview(laps,showPrevious):''
  const history=timingHistory(laps,skippedHistory+change+benchmark+source+splits.history)
  return `<div style="display:flex;flex-wrap:wrap;gap:2px 12px;margin-bottom:10px;font-size:13px;font-variant-numeric:tabular-nums">${notice}${splits.live}${status}${summary}${history}</div>`
}

function finishGap(seconds){
  return formatChange(seconds,'早','晚','同时冲线 · 你排在前')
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

function leaderSummary(entries,player,length){
  const leader=entries[0]
  if(leader.finished){
    const tied=entries.filter(entry=>entry.finished&&entry.time===leader.time)
    const same=tied.length>1
    const names=tied.map(entry=>entry.driver?'对手 '+entry.driver:'你').join('、')
    if(!player.finished){
      const elapsed=timeDifference(player.time,leader.time)
      const since=elapsed>0?`，距今 ${gapTime(elapsed)}`:''
      return `${names}${same?'同时':''}率先冲线${since}，你当前还剩 ${distanceGap(length*3-player.distance,length)}`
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
  const remaining=3*length-sim.progress
  if(!sim.settings?.race||sim.finished||!(length>0)||!Number.isFinite(remaining)||remaining<=0)return ''
  return (reverseMotion(sim)?'沿赛道正向还剩 ':'你还剩 ')+distanceGap(remaining,length)
}

const raceMarkers={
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

export function mapRivalMarker(sim,index,length){
  const rival=sim.rivals?.[index]
  if(!sim.finished){
    if(typeof rival?.finished!=='boolean'||rival.finished&&!finishTimeKnown(rival,sim.clock)||!rival.finished&&!Number.isFinite(rival.distance))return raceMarkers.uncertain
    const gap=lapDistance(rival.distance-sim.progress,length)
    const remaining=3*length-Math.max(rival.distance,sim.progress)
    const lapping=Math.abs(gap)<length&&nearbyLapGap(gap,gap>0?rival.speed:sim.speed,length,remaining)!==undefined
    return rivalMarker(rival.finished,gap,length,lapping)
  }
  const last=raceLaps.get(sim)?.[2]
  const recorded=last?.byDriver?.[index+1]
  if(recorded)return finishMarker(recorded)
  if(typeof rival?.finished!=='boolean'||rival.finished&&!finishTimeKnown(rival,sim.clock))return raceMarkers.uncertain
  return rival.finished?raceMarkers.finished:raceMarkers.missing
}

function comparison(entry,player,length,ahead,leader){
  if(!entry.driver){
    if(!player.finished)return player.time>0?'已用时 '+formatRaceTime(player.time):'等待起步'
    const result='已冲线 · '+formatRaceTime(player.time)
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
  if(entry.unconfirmed)return '冲线记录待确认'
  if(player.finished&&entry.lapsBehind==null)return '未冲线 · 余程未知'
  const distance=distanceGap(Math.abs(gap),length)
  if(player.finished){
    const retreat=entry.returned?'，已退回本圈起点之前':''
    const laps=entry.lapsBehind?`<small class="finish-detail">已完成 ${3-entry.unfinished} 圈${retreat}，尚有 ${entry.unfinished} 圈未完成</small>`:''
    const status='未冲线 · 约剩 '+distance+laps
    if(ahead?.lapsBehind==null)return status
    const interval=lapDistance(ahead.distance-entry.distance,length)
    if(interval>=1&&distanceGap(Math.abs(ahead.gap),length)!==distance)return status
    const separation=interval===0?'与前一名进度相同':'落后前一名 '+distanceGap(interval,length)
    return `${status}<small class="finish-detail">${separation}</small>`
  }
  const status=gap===0?'进度相同':(gap>0?'领先 ':'落后 ')+distance
  const details=[]
  if(ahead?.driver&&!ahead.finished&&!ahead.unconfirmed&&Math.sign(ahead.gap)===Math.sign(gap)&&distanceGap(Math.abs(ahead.gap),length)===distance){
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

function rankedDrivers(sim,distances,remaining=0){
  if(!Array.isArray(sim.rivals)||!sim.rivals.length)return
  const {clock}=sim,length=sim.path?.track?.length
  if(!Number.isFinite(clock)||clock<0||(sim.finished&&clock===0)||!Number.isFinite(length)||length<=0||!Number.isFinite(length*3))return
  if(!sim.finished&&(!sim.settings?.race||!Number.isFinite(sim.progress)))return
  const latest=sim.finished&&Number.isFinite(remaining)&&remaining>0?clock+remaining:clock
  const entries=[{driver:0,finished:!!sim.finished,time:clock,distance:sim.finished?length*3:sim.progress}]
  for(const [index,rival] of sim.rivals.entries()){
    if(typeof rival?.finished!=='boolean'||rival.finished&&!finishTimeKnown(rival,latest)){
      entries.push({driver:index+1,finished:false,unconfirmed:true})
      continue
    }
    const traffic=sim.finished?null:liveTraffic(sim,rival,length)
    const near=clock&&traffic?.direction||''
    const nearDistance=near?Math.sqrt(traffic.range):undefined
    if(rival.finished){
      entries.push({driver:index+1,finished:true,time:rival.finishTime,near,nearDistance})
    }else{
      const atLine=Number.isFinite(distances?.[index])
      const distance=atLine?distances[index]:rival.distance
      if(!Number.isFinite(distance)||sim.finished&&(!atLine||distance>=3*length)){
        entries.push({driver:index+1,finished:false,unconfirmed:!sim.finished})
        continue
      }
      const gap=!atLine&&traffic?traffic.gap:lapDistance(distance-entries[0].distance,length)
      const remaining=3*length-Math.max(distance,entries[0].distance)
      const lapsBehind=sim.finished?fullLaps(-gap,length):undefined
      const remainingLaps=sim.finished?Math.min(3,lapsBehind+(-gap>lapsBehind*length?1:0)):undefined
      const times=sim.finished&&remainingLaps>1?rivalLapTimes(sim,null,index):undefined
      const recorded=times?.[1]<=clock?2:times?.[0]<=clock?1:0
      const unfinished=sim.finished?Math.min(remainingLaps,3-recorded):undefined
      const returned=unfinished<remainingLaps
      const along=sim.finished?undefined:nearbyLapGap(gap,gap>0?rival.speed:sim.speed,length,remaining)
      entries.push({driver:index+1,finished:false,distance,gap,along,near,nearDistance,lapsBehind,unfinished,returned,separate:traffic?.direction===null})
    }
  }
  return entries.sort((first,second)=>{
    if(first.finished!==second.finished)return first.finished?-1:1
    if(!!first.unconfirmed!==!!second.unconfirmed)return first.unconfirmed?1:-1
    if(!first.finished&&Number.isFinite(first.distance)!==Number.isFinite(second.distance))return Number.isFinite(first.distance)?-1:1
    const gap=first.finished?first.time-second.time:second.distance-first.distance
    return gap||first.driver-second.driver
  })
}

function chaseChange(sim,entry,length){
  if(!entry?.driver||entry.finished||entry.unconfirmed||sim.finished||sim.lap<2||sim.valid===false||drivingBackwards(sim))return ''
  const previous=raceLaps.get(sim)?.[sim.lap-2]
  const distance=previous?.distances?.[entry.driver-1]
  if(!previous?.valid||previous.serial!==sim.resetSerial||!Number.isFinite(distance)||sim.progress<(sim.lap-1)*length)return ''
  const before=lapDistance(distance-(sim.lap-1)*length,length)
  const now=entry.gap
  if(!before||!now)return ''
  if(Math.sign(before)!==Math.sign(now))return entry.near?.endsWith('并排')?'':before>0?'上次过线后你已反超':'上次过线后对手已反超'
  const change=Math.abs(now)-Math.abs(before)
  if(Math.abs(change)<1)return ''
  return `较上次过线${change<0?'缩小':'扩大'}约 ${distanceGap(Math.abs(change),length)}`
}

function crossingTrend(lap,time,previousLap,previousTime,finish=false){
  if(!Number.isFinite(previousTime)||!Number.isFinite(previousLap?.crossing)||!(time>previousTime&&lap.crossing>previousLap.crossing))return ''
  const previous=timeDifference(previousLap.crossing,previousTime)
  const current=timeDifference(lap.crossing,time)
  const stage=finish?'末圈':'第 2 圈'
  if(previous*current<0)return ` · ${stage}${current<0?'由后过线变为先过线':'由先过线变为后过线'}`
  if(!current)return previous?` · ${stage}${previous>0?'你追平对手':'对手追平你'}`:''
  if(!previous)return ` · ${stage}${current<0?'你取得领先':'对手取得领先'}`
  const delta=Math.abs(current)-Math.abs(previous)
  const tolerance=Number.EPSILON*Math.max(lap.crossing,time)*8
  const change=Math.abs(delta)<=tolerance?0:splitDifference(Math.abs(current),Math.abs(previous))
  return ` · ${finish?'末圈':'较首圈'}时差${formatChange(change,'缩小','扩大')}`
}

function rivalLapTimes(sim,finish,index){
  if(finish?.crossings)return finish.crossings[index]
  const records=rivalCrossings.get(sim.rivals?.[index])
  if(records?.sim===sim)return records.times
}

export function rivalLineGap(sim,driver,compact=false){
  const laps=raceLaps.get(sim)
  if(!laps)return ''
  const times=rivalLapTimes(sim,sim.finished?laps[2]:null,driver-1)
  if(!times)return ''
  const entry=sim.finished?laps[2]?.byDriver?.[driver]:undefined
  if(entry?.unconfirmed)return ''
  const deadline=sim.finished?laps[2]?.crossing:sim.clock
  if(!Number.isFinite(deadline))return ''
  for(let index=1;index>=0;index--){
    const lap=laps[index],time=times[index]
    if(!Number.isFinite(lap?.crossing)||!Number.isFinite(time)||time>deadline||lap.crossing>deadline)continue
    const difference=timeDifference(lap.crossing,time)
    const change=formatChange(difference,'早','晚','同时过线')
    if(compact)return `第 ${index+1} 圈${difference===0?change:`你${change}过线`}`
    const validity=lap.valid==null?'（你的圈速记录不完整）':lap.valid?'':'（你的圈速无效）'
    const finishTime=index===1?entry?.time:undefined
    const trend=index!==1?'':Number.isFinite(finishTime)&&Number.isFinite(laps[2]?.crossing)?
      crossingTrend(laps[2],finishTime,lap,time,true):crossingTrend(lap,time,laps[0],times[0])
    return `第 ${index+1} 圈${validity} · ${difference===0?'与你同时过线':`你${change}过线`}${trend}`
  }
  return ''
}

function standings(sim,history=''){
  const last=sim.finished?raceLaps.get(sim)?.[2]:null
  const entries=last?.finishers??rankedDrivers(sim,last?.distances)
  if(!entries)return history+(sim.finished?'<div class="lap-notice">已冲线，车手成绩数据不完整，名次待确认。</div>':'')
  const length=sim.path.track.length
  const player=entries.find(entry=>!entry.driver)
  const playerIndex=entries.indexOf(player)
  const {pending,missing,groups,field,unknown,completed}=player.finished?pendingSummary(entries):{
    completed:entries.filter(entry=>entry.finished).length,unknown:entries.filter(entry=>entry.unconfirmed).length
  }
  const uncertain=unknown>0
  const pendingOrderUnknown=player.finished&&(missing>0||uncertain)
  const progress=uncertain?'':gridChange(sim,playerIndex+1)
  const leader=!uncertain&&entries[0].finished?entries[0]:null
  const snapshot=raceLeaders.get(sim)
  const gaps=leader&&snapshot?.driver===leader.driver&&snapshot.time===leader.time?snapshot.gaps:null
  const summary=uncertain?'':leaderSummary(entries,player,length)
  const rows=entries.map((entry,index)=>{
    const {driver,finished}=entry
    const unresolved=entry.unconfirmed||!finished&&pendingOrderUnknown||!driver&&uncertain
    const rank=unresolved?'待定':finished&&!uncertain?index+1:'暂 '+(index+1)
    const gap=entry.gap??0
    const marker=player.finished?finishMarker(entry):entry.unconfirmed?raceMarkers.uncertain:rivalMarker(finished,gap,length,entry.along!==undefined)
    const relationText=raceRelation(entry,length)
    const relation=relationText?`<small class="finish-detail">${relationText}</small>`:''
    const label=driver?`<span class="race-marker ${marker.shape}" style="color:${marker.color}" role="img" aria-label="${marker.label}" title="${marker.label}"></span>对手 ${driver}${relation}`:'你'
    const result=comparison(entry,player,length,unresolved||uncertain?null:entries[index-1],leader)
    const adjacent=!uncertain&&!unresolved&&Math.abs(playerIndex-index)===1
    const change=adjacent?chaseChange(sim,entry,length):''
    let crossing=adjacent?rivalLineGap(sim,entry.driver):''
    if(adjacent&&player.finished&&!finished){
      if(crossing)crossing=`共同过线记录 · ${crossing}`
      else crossing=entry.unfinished===3?'对手尚未完成首圈':'共同过线时差未知'
    }
    const first=leaderComparison(entry,leader,player,length,gaps)
    const detail=[first,change,crossing,driver?'':progress].filter(Boolean).join(' · ')
    const trend=detail?`<small class="finish-detail">${detail}</small>`:''
    return `<tr${driver?'':' class="player"'}><td>${rank}</td><th scope="row">${label}</th><td>${result}${trend}</td></tr>`
  }).join('')
  const heading=sim.finished?'完赛用时及与你的时差'+(pending?' / 你冲线时的余程':''):completed?'完赛用时及冲线后经过时间 / 与你的累计里程差':'用时 / 与你的累计里程差'
  const {closeFinish:decision,early}=player.finished&&!uncertain?finishDecision(entries,playerIndex):{}
  const leaderIncluded=playerIndex===1&&early
  const close=entries.some((entry,index)=>{
    const ahead=entries[index-1]
    return entry.finished&&ahead?.finished&&entry.time!==ahead.time&&displayMilliseconds(entry.time)===displayMilliseconds(ahead.time)
  })
  const precision=close?'用时显示到毫秒，名次按未舍入的冲线时间确定。':''
  const later=laterFinishers(entries,player,uncertain)
  const timing=later?`${later}，已按实际用时${uncertain?'暂列名次':'排名'}。地图上的位置取自你冲线的一刻。`:''
  const incomplete=pending&&entries.some(entry=>entry.lapsBehind)?'被套圈数按落后的完整圈距计算，未完成圈数包含正在跑的这一圈。':''
  const waiting=field?'未冲线车手中，':`比赛暂停时仍有 ${pending} 名车手未冲线，`
  const remaining=pending?`${waiting}${groups}。${pendingOrderUnknown?'记录不全，未冲线车手的名次待定。':'未冲线车手按你冲线时的累计里程暂列名次。'}余程按你冲线时的位置估算，未冲线车手没有完赛时差。${incomplete}`:''
  const tied=entries.some((entry,index)=>{
    const ahead=entries[index-1]
    return !entry.unconfirmed&&!ahead?.unconfirmed&&ahead?.finished===entry.finished&&(entry.finished?ahead.time===entry.time:!missing&&ahead.distance===entry.distance)
  })
  const order=tied?'冲线时间完全相同或进度相同时，玩家优先，对手按编号升序排列。':''
  const provisional=field?`${field}。你的名次待定${completed>1?'，其他已冲线车手按已确认的用时暂列':''}。`:uncertain?`${unknown} 名车手的记录待确认，排名仅供参考。`:''
  const elapsed=!player.finished&&completed?'“冲线已过”表示从该车手冲线到暂停经过的时间。你冲线后再计算完赛时差。':''
  const lapping=!player.finished&&entries.some(entry=>entry.along!==undefined||entry.near)?'领先和落后按累计里程计算，赛道前后方以赛道正向为准，近车方位以你的车头为准。':''
  const explanation=provisional+precision+timing+remaining+elapsed+order+lapping
  const caption=explanation?`<caption>${explanation}</caption>`:''
  const table=history+`<table class="finish-results" aria-label="${sim.finished?pending?'冲线成绩与未完赛车手':'冲线结算排名':'当前排名'}">${caption}
    <thead><tr><th scope="col">名次</th><th scope="col">车手</th><th scope="col">${heading}</th></tr></thead>
    <tbody>${rows}</tbody></table>`
  const lead=summary&&!leaderIncluded?`<div class="lap-notice">${summary}</div>`:''
  if(sim.finished)return lead+(decision?`<div class="lap-notice">${decision}</div>`:'')+table
  const index=playerIndex
  if(player.time===0)return `<details class="race-order"><summary>发车位置 · ${uncertain?'待确认':`第 ${index+1} 名`}</summary>${table}</details>`
  const ahead=entries[index-1],behind=entries[index+1]?.unconfirmed?null:entries[index+1]
  const lateral=nearbySummary(entries,length)
  const runIn=raceRunIn(sim)
  const finishLabel=reverseMotion(sim)?'沿赛道正向距终点':'距终点'
  const guide=Number.isFinite(runIn)?`${finishLabel} ${Math.ceil(runIn)} m`:finalCornerGuide(sim)
  const finish=guide?' · '+guide:''
  const leaders=completed?` · ${completed} 名对手已冲线`:''
  if(uncertain)return `<details class="race-order"><summary>部分冲线记录待确认${leaders}${lateral}${finish} · 查看排名</summary>${table}</details>`
  if(ahead?.finished&&!behind){
    const remaining=length*3-sim.progress
    const status=guide||(remaining>0?finishLabel+' '+distanceGap(remaining,length):'即将冲线')
    return `<details class="race-order"><summary>当前第 ${index+1} 名${leaders}${lateral} · ${status}</summary>${lead}${table}</details>`
  }
  const frontGap=ahead&&!ahead.finished?ahead.gap:Infinity
  const backGap=behind?-behind.gap:Infinity
  const gap=Math.min(frontGap,backGap)
  const nearest=!Number.isFinite(gap)?'查看排名':gap===0?'进度相同':(frontGap<=backGap?'落后前一名 ':'领先后一名 ')+distanceGap(gap,length)
  const closest=frontGap<=backGap?ahead:behind
  const side=closest?.separate||closest?.near?.endsWith('并排')?undefined:closest?.along
  const proximity=side===undefined?'':side===0?` · 与对手 ${closest.driver} 赛道里程点相同`:` · 对手 ${closest.driver} 在赛道${side>0?'前':'后'}方 ${distanceGap(Math.abs(side),length)}`
  const distanceLeft=completed&&!finish?raceDistanceLeft(sim):''
  const distance=distanceLeft?' · '+distanceLeft:''
  return `<details class="race-order"><summary>当前第 ${index+1} 名${leaders}${lateral}${finish}${distance} · ${nearest}${proximity}</summary>${lead}${table}</details>`
}

export function finishResults(sim){
  return sim?.finished?raceReview(sim):''
}

export function raceReview(sim){
  if(!sim)return ''
  if(sim.settings?.race===false)return practiceReview(sim)+timedReview(sim)
  const invalidCurrent=sim.settings?.race&&!sim.finished&&sim.valid===false
  const laps=raceLaps.get(sim)
  const invalid=laps?.flatMap((lap,index)=>lap.valid===false?[index+1]:[])??[]
  if(invalidCurrent)invalid.push(sim.lap)
  if(sim.finished&&laps?.[2]?.valid==null&&sim.lastValid===false)invalid.push(3)
  const cause=invalidCurrent?raceLapIssue(sim):''
  const reason=cause?`本圈${cause}。`:''
  const notice=invalid.length?`<div class="lap-notice">${reason}第 ${invalid.join('、')} 圈无效，计入比赛总用时，不参与最佳圈评选。</div>`:''
  const latest=!sim.finished&&laps?.[sim.lap-2]
  const validity=latest?.valid==null?'（圈速记录不完整）':latest.valid?'':` · ${raceLapValidity(latest)}`
  const lastTime=latest?`<div class="lap-notice">上圈 · 第 ${sim.lap-1} 圈 <b>${formatRaceTime(latest.time)}</b>${validity}${latest.position?` · 过线 P${latest.position}`:''}${raceLapChange(laps,sim.lap-1)}</div>`:''
  const repeats=returnLineNotice(repeatedStarts(sim))
  const retreat=repeats?`已退回本圈起点之前，${repeats}。沿赛道正向再跑 ${Math.ceil(sim.lap*sim.path.track.length-sim.progress)} m ${sim.lap===3?'才会完赛':'才会进入下一圈'}。`:''
  const motion=!sim.finished&&sim.started?reverseMotion(sim):''
  const reverseNote=sim.settings?.race&&drivingBackwards(sim)?'反向移动不会减少已完成圈数，比赛计时仍继续。':''
  const direction=motion||retreat?`<div class="lap-notice">${motion?motion+'。':''}${reverseNote}${retreat}</div>`:''
  const results=direction+notice+lastTime+standings(sim,lapReview(sim))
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
