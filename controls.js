import {pedalReturnSummary} from './pad-linearity.js'
import {describePedalReturn} from './pedal-return.js'
import {bindSteeringPreview,steeringPointProposal,steeringPointHistory} from './steer-linearity-preview.js'
import {powertrainGains,powertrainDefaults,powertrainPreset,powertrainGain,powertrainSamples,powertrainDemo,powertrainPulse,textureExpired} from './pad-powertrain.js'
import {upshiftLight,shiftCaption,shiftTarget} from './dashboard.js'
import {cars,clamp} from './catalog.js'
import {scrapeContact} from './scrape.js'
import {runoffDrag} from './tyres.js'
import {brakeCapacity,brakeSystem} from './brakes.js'
import {steeringTravel,compareRackResponse,validSteeringPoints,steeringFraction,steeringSensor,stickReference,describeStickReference,trackSteeringApproach,steeringReturnSample,steeringReturnSummary,describeSteeringReturn} from './steering.js'
import {paverContact,sampleKerb,unpaved} from './weather-cover.js'
import {paddedBarrier} from './surface.js'
import {frontDrive,rearCoupling} from './transmission.js'
import {reserveActive} from './drive-reserve.js'
import {sampleSlowZoneCue,slowZoneCue,takeSlowZoneCue} from './slow-zone-haptic.js'
import {recordMotorTiming,motorTimingSummary,motorTimingLines} from './pad-timing.js'
import {wheelBit,drivingVehicle,rememberDriveSignals,copyMotorCommand,copyDriveSignals,driveSignalLines,expectedMotorCommand,motorPlanComparison,discCueGains} from './pad-feedback.js'
import {PadFeedbackHud,feedbackStatus} from './pad-feedback-hud.js'
import {pedalHandoff,describePedalHandoff} from './pad-pedals.js'
import {sampleMenuAxes} from './menu-pad-input.js'
import {pedalFraction,pedalSensor,validPedalPoints,pedalPointList,bindPedalLinearity} from './pad-linearity.js'
import {dampSteering,dampingTrace,describeDamping,dampingReference,describeDampingReference} from './steering.js'
export const get=id=>document.getElementById(id)
const tapWindow=120
const drivingKeys={
  throttle:['KeyW','ArrowUp','TouchKeyW'],brake:['KeyS','ArrowDown','TouchKeyS'],
  turnLeft:['KeyA','ArrowLeft','TouchKeyA'],turnRight:['KeyD','ArrowRight','TouchKeyD'],hand:['Space','TouchSpace']
}
const keyField=new Map(Object.entries(drivingKeys).flatMap(([field,codes])=>codes.map(code=>[code,field])))
const paddleKeys={shiftUp:['KeyE','TouchKeyE'],shiftDown:['KeyQ','TouchKeyQ']}
const paddleField=new Map(Object.entries(paddleKeys).flatMap(([field,codes])=>codes.map(code=>[code,field])))
const oppositeField={throttle:'brake',brake:'throttle',turnLeft:'turnRight',turnRight:'turnLeft'}
const tapGroup={throttle:'pedalTap',brake:'pedalTap',turnLeft:'turnTap',turnRight:'turnTap',hand:'handTap'}
function acceptsDrivingTap(){
  return !suspended&&!document.hidden&&!get('dialog')?.open&&get('photo')?.hidden!==false&&get('hud')?.hidden===false
}
function activePedal(throttle,brake){
  return brake>=travelRestLimit?'brake':throttle>=travelRestLimit?'throttle':null
}
function steeringDirection(target,raw,car){
  const magnitude=Math.abs(target)
  if(magnitude>=travelRestLimit-steeringTolerance)return Math.sign(target)
  return magnitude>0&&raw===steeringBoundary(config,car,target,travelRestLimit)?Math.sign(target):0
}
function drivingEventTime(timeStamp){
  if(!Number.isFinite(timeStamp)||timeStamp<=0)return undefined
  const time=timeStamp>=performance.timeOrigin?timeStamp-performance.timeOrigin:timeStamp
  return time>=0&&time<=performance.now()?time:undefined
}
class DrivingKeys extends Set{
  paddles=[]
  pointers=new Map()
  pressedAt=new Map()
  acceptFrom=0
  held(field){
    return drivingKeys[field].some(code=>this.has(code))
  }
  acceptsDrivingEvent(timeStamp){
    const time=drivingEventTime(timeStamp)
    return !suspended&&!document.hidden&&(time===undefined||time>=this.acceptFrom)
  }
  startTap(field,code,timeStamp){
    const group=tapGroup[field],opposite=oppositeField[field]
    if(group==='pedalTap'){
      if(this.has('KeyR')||previous.resetActive||previous.pauseActive||!acceptsDrivingTap())return
      if(field==='throttle'&&this.held('brake'))return
      const tap=this.pedalTap??={presses:new Map(),spans:[]}
      const start=timeStamp??performance.now()
      tap.spans=tap.spans.filter(span=>start-span.start<tapWindow)
      tap.presses.set(code,{field,start})
      return
    }
    if(group==='turnTap')this.axisTap=null
    const pending=this[group],start=timeStamp??performance.now()
    if(this.held(field)){
      if(pending?.field===field&&pending.presses){
        pending.presses.set(code,start)
        pending.start=start
        pending.spans=pending.spans.filter(span=>start-span.start<tapWindow)
      }
      return
    }
    this[group]=null
    if(opposite&&(this.has('KeyR')||previous.resetActive||previous.pauseActive||!acceptsDrivingTap()))return
    if(opposite&&this.held(opposite)){
      this[group]={conflict:true,start}
      if(group==='turnTap'&&pending?.presses)this.turnTap.before=pending
      return
    }
    const merge=pending?.field===field&&pending.spans&&!pending.applied
    const spans=merge?pending.spans.filter(span=>start-span.start<tapWindow):[]
    this[group]={field,opposite,start,presses:new Map([[code,start]]),spans}
    if(group==='turnTap'&&pending?.released&&!pending.physical){
      if(merge){
        this.turnTap.earlier=pending.earlier
        this.turnTap.centerSteps=pending.centerSteps
        this.turnTap.centerStart=pending.centerStart
      }else this.turnTap.earlier=this.turnSequence(pending,start)
    }
  }
  releaseTap(field,code,cancelled,timeStamp){
    const group=tapGroup[field],pending=this[group]
    if(group==='pedalTap'){
      const press=pending?.presses.get(code)
      if(!press)return
      pending.presses.delete(code)
      if(!cancelled)pending.spans.push({...press,end:Math.max(press.start,timeStamp??performance.now())})
      if(!pending.presses.size&&!pending.spans.length)this.pedalTap=null
      return
    }
    if(pending?.conflict&&!this.held(field)){
      const remaining=oppositeField[field],start=timeStamp??performance.now()
      const presses=new Map()
      for(const key of drivingKeys[remaining]){
        if(!this.has(key))continue
        const pointers=this.pointers.get(key)
        if(pointers)for(const pointer of pointers.keys())presses.set(pointer,start)
        else presses.set(key,start)
      }
      if(group==='turnTap'&&cancelled&&pending.before?.field===remaining&&!pending.applied){
        const before=pending.before
        for(const owner of presses.keys())presses.set(owner,before.presses.get(owner)??start)
        before.presses=presses
        this.turnTap=before
        return
      }
      this[group]=presses.size?{field:remaining,opposite:field,start,presses,spans:[],resumed:true}:null
      if(group==='turnTap'&&presses.size&&pending.before&&!pending.applied){
        this.turnTap.earlier=this.beforeCenter(pending,start,cancelled?code:undefined)
      }
      if(group==='turnTap'&&presses.size&&!cancelled&&!pending.applied&&start-pending.start<tapWindow){
        this[group].centerStart=pending.start
        this[group].centerSteps=Math.max(1,Math.round((start-pending.start)*120/1000))
      }
      return
    }
    if(!pending?.presses?.has(code))return
    const start=pending.presses.get(code)
    pending.presses.delete(code)
    if(!cancelled)pending.spans.push({start,end:Math.max(start,timeStamp??performance.now())})
    if(pending.presses.size)return
    if(!pending.spans.length){
      this[group]=group==='turnTap'&&pending.earlier?.length?{released:true,start:pending.start,sequence:pending.earlier}:null
      return
    }
    pending.spans.sort((first,second)=>first.start-second.start)
    pending.start=pending.spans[pending.spans.length-1].start
    pending.released=true
  }
  tapDuration(tap,now){
    if(tap.physical)return 0
    let duration=0,until=0
    for(const span of tap.spans){
      if(now-span.start>=tapWindow)continue
      duration+=Math.max(0,span.end-Math.max(span.start,until))
      until=Math.max(until,span.end)
    }
    return duration
  }
  add(code,pointer,timeStamp){
    const field=keyField.get(code)
    const paddle=paddleField.get(code)
    const timed=field||paddle||code==='KeyR'
    if(timed)this.beginControllerSample(performance.now())
    if(timed&&!this.acceptsDrivingEvent(timeStamp))return this
    if(field==='hand'&&!acceptsDrivingTap())return this
    timeStamp=drivingEventTime(timeStamp)
    if(code==='KeyR')this.resetDriving()
    if((field||paddle)&&pointer!==undefined){
      for(const [owner,active] of this.pointers){
        if(!active.has(pointer))continue
        const previousTime=active.get(pointer)
        if(timeStamp<previousTime||owner===code&&!(timeStamp>previousTime))return this
        this.delete(owner,true,pointer,timeStamp)
        break
      }
      if(!this.pointers.has(code))this.pointers.set(code,new Map())
      const pointers=this.pointers.get(code)
      pointers.set(pointer,timeStamp)
      if(field)this.startTap(field,pointer,timeStamp)
    }else if(field&&!this.has(code)){
      this.startTap(field,code,timeStamp)
    }
    if(timed&&pointer===undefined&&!this.has(code))this.pressedAt.set(code,timeStamp)
    if(paddle&&!this.has(code))this.paddleKey(code,false,timeStamp)
    return super.add(code)
  }
  paddleKey(code,released,timeStamp){
    if(this.has('KeyR')||!acceptsDrivingTap())return
    const controller=paddleSnapshot()
    if(previous.resetActive||previous.pauseActive){
      if(controller)syncShortcutRelease(controller)
      if(previous.resetActive||previous.pauseActive)return
    }
    samplePaddles(controller,timeStamp??performance.now(),code,released)
  }
  paddleConflict(){
    return !!previous.paddleConflict
  }
  queuePaddle(field,time,physical,source=physical?null:paddleKeys[field][0]){
    const next=field+'Next'
    if(time<(previous[next]??0))return
    previous[next]=time+config.debounce
    const direction=field==='shiftUp'?1:-1
    this.paddles.push({time,physical:physical?field:null,heldKey:source,paddle:{direction},contacts:this.pointers.get(source)})
    while(this.paddles.length>Math.ceil(tapWindow*120/1000))this.paddles.shift()
  }
  nextPaddle(now){
    for(let index=this.paddles.length-1;index>=0;index--){
      const pending=this.paddles[index]
      if(now-pending.time>=tapWindow){
        if(pending.heldKey&&this.has(pending.heldKey))pending.time=now
        else this.paddles.splice(index,1)
      }
      pending.heldKey=null
    }
    return this.paddles[0]?.paddle
  }
  delete(code,cancelled=false,pointer,timeStamp){
    const field=keyField.get(code)
    const paddle=paddleField.get(code)
    if(field||paddle||code==='KeyR')this.beginControllerSample(performance.now())
    timeStamp=drivingEventTime(timeStamp)
    if((field||paddle)&&pointer!==undefined){
      const pointers=this.pointers.get(code)
      if(timeStamp<pointers?.get(pointer))return false
      if(!pointers?.delete(pointer))return false
      if(paddle&&!cancelled){
        for(const entry of this.paddles)if(entry.contacts===pointers){
          entry.contacts=null;entry.physical=null
        }
      }
      if(!pointers.size){
        this.pointers.delete(code)
        super.delete(code)
        if(paddle){
          this.paddleKey(code,true,timeStamp)
          if(cancelled)this.paddles=this.paddles.filter(entry=>{
            if(entry.contacts!==pointers)return true
            entry.contacts=null
            return !!entry.physical
          })
        }
      }
      if(field)this.releaseTap(field,pointer,cancelled,timeStamp)
      return true
    }
    if(timeStamp<this.pressedAt.get(code)||!super.delete(code))return false
    this.pressedAt.delete(code)
    if(paddle)this.paddleKey(code,true,timeStamp)
    if(field)this.releaseTap(field,code,cancelled,timeStamp)
    return true
  }
  sampleButton(group,pressed,wasHeld,now,blocked){
    const pending=this[group]
    if(pending&&!pending.physical){
      if(group==='turnTap'||!pressed||!pending.released)return
      this[group]=null
    }
    if(blocked||this.has('KeyR')||previous.resetActive||previous.pauseActive){
      this[group]=null
      return
    }
    if(pressed){
      if(wasHeld)return
      const neutral=pressed==='turnNeutral'
      const buttons=neutral?turnButtons.every(field=>config[field].startsWith('b')):config[pressed].startsWith('b')
      this[group]=buttons?{field:pressed,physical:true,start:now,centerSteps:neutral?1:0}:null
    }else if(pending){
      const fields=pending.field==='turnNeutral'?turnButtons:[pending.field]
      if(fields.some(field=>releaseRequired.has(field)||!Number.isFinite(rawInput(config[field]))))this[group]=null
      else pending.released=true
    }
  }
  beginControllerSample(now){
    if(now<this.lastControllerSample){
      if(this.axisTap)this.axisDirection=0
      if(this.handSample)this.handActive=false
      if(this.pedalSample)this.pedalActive=null
      this.axisTap=this.handSample=this.pedalSample=null
      this.pedalTap=this.handTap=null
      if(this.turnTap?.physical)previous.turnLeft=previous.turnRight=false
      this.turnTap=null
      this.cancelPaddles()
      this.acceptFrom=Math.min(this.acceptFrom,now)
      for(const code of this.pressedAt.keys())this.pressedAt.set(code,now)
      for(const pointers of this.pointers.values())for(const pointer of pointers.keys())pointers.set(pointer,now)
      for(const field of ['shiftUp','shiftDown',...shortcutPriority,...menuFields])previous[field+'Next']=undefined
      for(const field of menuFields)if(previous[field+'OrbitRepeat']!==undefined)previous[field+'OrbitRepeat']=now+360
    }
    this.lastControllerSample=now
  }
  sampleSteering(input,now,enabled,raw,car){
    if(!enabled||this.turnTap||this.has('KeyR')||previous.resetActive||previous.pauseActive||!acceptsDrivingTap()){
      this.axisTap=null
      this.axisDirection=0
      return
    }
    const direction=steeringDirection(input.steer,raw,car)
    if(this.axisTap&&now-this.axisTap.start>=tapWindow)this.axisTap=null
    const tap=this.axisTap
    if(direction){
      if(tap&&direction===Math.sign(tap.steer)){
        if(Math.abs(input.steer)>Math.abs(tap.steer))tap.steer=input.steer
      }else if(direction!==this.axisDirection)this.axisTap={start:now,steer:input.steer}
      this.axisDirection=direction
      return
    }
    this.axisDirection=0
    if(input.steer||!tap)return
    tap.input=input
    input.steer=tap.steer
  }
  turnSequence(tap,now){
    const remaining=tap.applied||!tap.spans?tap.sequence:null
    const sequence=(remaining??tap.earlier??[]).filter(part=>now-part.start<tapWindow)
    if(remaining||now-tap.start>=tapWindow)return sequence
    const start=tap.start
    if(tap.centerSteps&&now-(tap.centerStart??start)<tapWindow)sequence.push({start:tap.centerStart??start,steer:0,steps:tap.centerSteps})
    const steps=Math.round(this.tapDuration(tap,now)*120/1000)
    if(steps||!tap.centerSteps&&!tap.resumed)sequence.push({start,steer:tap.field==='turnLeft'?-1:1,steps:Math.max(1,steps)})
    return sequence.slice(-Math.ceil(tapWindow*120/1000))
  }
  beforeCenter(tap,now,cancelled){
    const before=tap.before,spans=before.spans.slice()
    for(const [owner,down] of before.presses){
      if(owner!==cancelled)spans.push({start:down,end:tap.start})
    }
    spans.sort((first,second)=>first.start-second.start)
    return this.turnSequence({...before,spans,resumed:true},now)
  }
  beforeHeldTurn(tap,now,availableSteps){
    if(availableSteps<2||tap.applied||now-tap.start>=tapWindow)return []
    const earlier=tap.before?this.beforeCenter(tap,now):this.turnSequence({...tap,resumed:true},now)
    let budget=availableSteps-1
    const sequence=earlier.slice(-budget)
    return sequence.map((part,index)=>{
      const steps=Math.min(part.steps,budget-(sequence.length-index-1))
      budget-=steps
      return {...part,steps}
    })
  }
  setTurn(input,part){
    input.steer=part.steer
    if(part.steer)delete input.steerNeutral
    else input.steerNeutral=true
  }
  pedalSequence(tap,now,input,availableSteps){
    const spans=tap.spans.filter(span=>now-span.start<tapWindow).sort((first,second)=>first.start-second.start||Number(second.field==='brake')-Number(first.field==='brake'))
    const parts=[]
    for(const span of spans){
      if(span.field==='throttle'&&(input.brake>=travelRestLimit||this.held('throttle')))continue
      const last=parts[parts.length-1]
      if(last?.field===span.field&&last.end>=span.start){
        last.end=Math.max(last.end,span.end)
        continue
      }
      if(last?.field==='brake'&&(last.end>span.start||last.start===span.start))continue
      if(last?.field==='throttle'&&last.end>span.start){
        last.end=span.start
        if(last.end<=last.start)parts.pop()
      }
      parts.push({...span})
    }
    let budget=availableSteps||Math.ceil(tapWindow*120/1000)
    if(budget>1&&input.throttle>=travelRestLimit)budget--
    const selected=parts.sort((first,second)=>Number(second.field==='brake')-Number(first.field==='brake')||second.start-first.start).slice(0,budget)
    for(const part of selected){
      const desired=Math.max(1,Math.round((part.end-part.start)*120/1000))
      part.steps=Math.min(desired,budget)
      budget-=part.steps
    }
    return selected.filter(part=>part.steps>0).sort((first,second)=>first.start-second.start)
  }
  setPedal(input,tap){
    tap.field=tap.sequence[0].field
    input.throttle=tap.field==='throttle'?1:0
    input.brake=tap.field==='brake'?1:0
  }
  samplePedalPress(input,now,availableSteps,enabled,blocked){
    const source=pedalSource??config
    const active=activePedal(input.throttle,input.brake)
    const previousField=this.pedalActive
    this.pedalActive=active
    const field=active??this.pedalSample?.field
    const conflict=input.brake>=travelRestLimit&&input.throttle>=travelRestLimit
    if(conflict)this.pedalConflict=true
    else if(!active)this.pedalConflict=false
    const sharedHand=field&&!pedalSource&&(input.handTravel>=travelRestLimit||input.hand)&&inputChannel(config.hand)===inputChannel(config[field])
    if(!enabled||this.pedalTap||this.held('throttle')||this.held('brake')||this.has('KeyR')||
      blocked?.includes(field)||sharedHand||previous.resetActive||previous.pauseActive||!acceptsDrivingTap()){
      this.pedalSample=null
      return
    }
    let sample=this.pedalSample
    if(sample&&(sample.source!==source||now-sample.start>=tapWindow||
      releaseRequired.has(sample.field)||active&&active!==sample.field))sample=this.pedalSample=null
    if(active){
      if(availableSteps||active===previousField&&!sample)return
      if(this.pedalConflict&&active!=='brake')return
      if(!sample||sample.field!==active)this.pedalSample={field:active,start:now,value:input[active],source}
      else sample.value=Math.max(sample.value,input[active])
    }else if(sample&&availableSteps){
      sample.input=input
      sample.fallback=input[sample.field]
      input[sample.field]=sample.value
    }
  }
  applyPedals(input,now,availableSteps,brake){
    const tap=this.pedalTap
    if(!tap)return
    if(tap.applied||!acceptsDrivingTap()){this.pedalTap=null;return}
    if(brake>=travelRestLimit){
      tap.spans=tap.spans.filter(span=>span.field==='brake')
      for(const [owner,press] of tap.presses)if(press.field==='throttle')tap.presses.delete(owner)
    }
    tap.input=input
    tap.throttle=input.throttle
    tap.brake=input.brake
    tap.sequence=this.held('brake')?[]:this.pedalSequence(tap,now,input,availableSteps)
    if(tap.sequence.length)this.setPedal(input,tap)
  }
  consumePedals(input){
    const tap=this.pedalTap
    if(!tap||tap.input!==input)return
    if(!tap.sequence.length){this.pedalTap=null;return}
    tap.applied=true
    if(--tap.sequence[0].steps>0)return
    tap.sequence.shift()
    if(tap.sequence.length)return this.setPedal(input,tap)
    input.throttle=tap.throttle
    input.brake=tap.brake
    this.pedalTap=null
  }
  applyTap(group,input,now,availableSteps=0){
    const tap=this[group]
    if(!tap)return
    const turning=group==='turnTap'
    if(tap.conflict&&!turning)return
    if(tap.applied&&!turning||now-tap.start>=tapWindow||!acceptsDrivingTap()){
      this[group]=null
      return
    }
    if(!tap.released&&(!turning||tap.physical||!tap.earlier?.length&&!tap.before&&!tap.centerSteps))return
    if(tap.opposite&&!turning&&input[tap.opposite]>0){
      this[group]=null
      return
    }
    tap.input=input
    tap.target=turning?'steer':tap.field
    tap.fallback=input[tap.target]
    if(turning){
      tap.sequence=tap.released?this.turnSequence(tap,now):this.beforeHeldTurn(tap,now,availableSteps)
      if(!tap.sequence.length){
        if(tap.released)this.turnTap=null
        else delete tap.sequence
        return
      }
      tap.wheel=input.wheelSteer
      tap.fastWheel=input.fastWheel
      tap.fastStick=input.fastStick
      delete input.fastWheel
      delete input.fastStick
      tap.neutral=input.steerNeutral
      delete input.wheelSteer
      this.setTurn(input,tap.sequence[0])
      return
    }
    const steps=Math.round(this.tapDuration(tap,now)*120/1000)
    if(tap.resumed&&!steps){this[group]=null;return}
    tap.steps=Math.max(1,steps)
    if(tap.field==='hand'){
      tap.travel=input.handTravel
      input.hand=true
      delete input.handTravel
      return
    }
    input[tap.target]=1
  }
  consumeTap(group,input){
    const tap=this[group]
    if(!tap)return
    if(!tap.sequence){
      if(tap.conflict){tap.applied=true;return}
      if(!tap.released){this[group]=null;return}
    }
    if(tap.input!==input)return
    tap.applied=true
    if(tap.sequence){
      if(--tap.sequence[0].steps>0)return
      tap.sequence.shift()
      if(tap.sequence.length)return this.setTurn(input,tap.sequence[0])
    }else if(--tap.steps>0)return
    input[tap.target]=tap.fallback
    if(tap.wheel)input.wheelSteer=true
    if(tap.fastWheel)input.fastWheel=true
    if(tap.fastStick)input.fastStick=true
    if(tap.neutral)input.steerNeutral=true
    else if(group==='turnTap')delete input.steerNeutral
    if(tap.travel!==undefined)input.handTravel=tap.travel
    if(tap.conflict)delete tap.sequence
    else this[group]=null
  }
  sampleHandbrake(hand,analog,now,blocked){
    if(blocked||releaseRequired.has('hand')||this.has('KeyR')||previous.resetActive||previous.pauseActive||!acceptsDrivingTap()){
      this.handSample=null
      this.handActive=false
      return
    }
    const active=analog?hand>=travelRestLimit:!!hand
    if(active){
      if(!this.handActive)this.handSample={start:now,analog,value:hand}
      else if(this.handSample){
        if(now-this.handSample.start>=tapWindow)this.handSample=null
        else if(analog)this.handSample.value=hand
      }
    }else if(this.handSample){
      if(this.handSample.analog!==analog||now-this.handSample.start>=tapWindow)this.handSample=null
      else this.handSample.released=true
    }
    this.handActive=active
  }
  applyHandbrake(input,now){
    const held=this.held('hand')
    if(!held)this.applyTap('handTap',input,now)
    const sample=this.handSample
    if(sample?.released&&!held&&!this.handTap){
      sample.input=input
      sample.fallback=input.handTravel
      if(sample.analog)input.handTravel=sample.value
      else input.hand=true
    }
    if(!held)return
    if(!acceptsDrivingTap()){
      this.handTap=null
      for(const code of drivingKeys.hand){
        this.pointers.delete(code)
        super.delete(code)
      }
      return
    }
    input.hand=true
    delete input.handTravel
  }
  consumeHandbrake(input,lastPaddle){
    if(lastPaddle&&input.paddle===lastPaddle){
      delete input.paddle
      if(this.paddles[0]?.paddle===lastPaddle){
        this.paddles.shift()
        if(this.paddles.length)input.paddle=this.paddles[0].paddle
      }
    }
    if(this.handSample?.input===input){
      if(this.handSample.analog)input.handTravel=this.handSample.fallback
      else input.hand=false
    }
    if(previous.driving){
      previous.driving.steeringCovered=this.turnTap?.input===input
      previous.driving.pedalsCovered=this.pedalTap?.input===input&&this.pedalTap.sequence.length>0
      previous.driving.handCovered=this.held('hand')||this.handTap?.input===input
      previous.driving.hand=Number(input.handTravel??input.hand)
    }
    this.handSample=null
    if(this.axisTap?.input===input)input.steer=0
    this.axisTap=null
    if(this.pedalSample?.input===input)input[this.pedalSample.field]=this.pedalSample.fallback
    this.pedalSample=null
    this.consumePedals(input)
    this.consumeTap('turnTap',input)
    this.consumeTap('handTap',input)
  }
  cancelPaddles(){
    this.paddles.length=0
  }
  clearPaddles(){
    this.cancelPaddles()
    previous.paddleConflict=false
    previous.shiftUpNext=previous.shiftDownNext=undefined
  }
  resetDriving(){
    stopFrameSampling()
    this.acceptFrom=performance.now()
    this.lastControllerSample=undefined
    this.clearPaddles()
    this.pedalTap=null
    this.pedalSample=null
    this.pedalActive=null
    this.pedalConflict=false
    this.turnTap=null
    this.axisTap=null
    this.axisDirection=0
    this.handTap=null
    this.handSample=null
    this.handActive=false
    if(!pad)return
    for(const field of ['shiftUp','shiftDown','drs'])if(config[field]!=='-')releaseRequired.add(field)
  }
  clear(){
    this.resetDriving()
    this.pressedAt.clear()
    this.pointers.clear()
    super.clear()
  }
  clearForPause(){
    if(roadHud.run)roadHud.clear()
    pauseFeedback()
    if(pad)previous.pauseReleased??=releasedBeforePause()
    this.clear()
    previous.resumeSampled=false
    previous.guardShortcuts=true
  }
  pauseChangedThisFrame(){
    return !!previous.pauseChanged
  }
  resumeDriving(car){
    this.acceptFrom=performance.now()
    previous.guardShortcuts=true
    this.clearPaddles()
    if(previous.pollingPause||previous.takeover||suspended||!pad)return
    const reported=controllerSnapshot()
    const primary=activeDeviceReady(true)&&matchingSnapshot(reported,device,activeIndex,pad,activeLayout)
    if(!primary){
      resetSteeringGuard()
      for(const field of gatedInputs)releaseRequired.add(field)
      beginControllerTakeover()
      return
    }
    const pedals=pedalSource?.primary===device&&!pedalSource.disconnected?matchingSnapshot(reported,pedalSource.key,pedalSource.index,pedalSource.pad,pedalSource.layout):null
    const steeringRaw=rawInput(config.steer,primary)
    guardPausedInputs(car,recoveringInputs,steeringRaw,{primary,pedals})
    const ready=steeringReady(steeringRaw,this.acceptFrom,car)
    this.axisDirection=ready?steeringDirection(wheelTarget(config,car,calibratedInput(config,'steer',steeringRaw)),steeringRaw,car):0
    const hand=calibratedInput(config,'hand',rawInput(config.hand,primary))
    this.handActive=!releaseRequired.has('hand')&&(usesHandAxis(config)?hand>=travelRestLimit:!!previous.hand)
    const profile=pedalSource?.profile??config
    const pressure=field=>releaseRequired.has(field)?0:calibratedInput(profile,field,rawInput(profile[field],pedalSource?pedals:primary))
    this.pedalActive=activePedal(pressure('throttle'),pressure('brake'))
    syncShortcutRelease(primary)
    previous.resumeSampled=true
    previous.shiftUp=previous.shiftDown=false
    previous.pauseReleased=null
    recoveringInputs=false
  }
}
export const keys=new DrivingKeys()
const prefix=key=>key.startsWith('pad.')?'apex5.':'apex6.'
export function read(key,fallback,unavailable=fallback){
  let raw
  try{raw=localStorage.getItem(prefix(key)+key)}catch{return unavailable}
  try{return JSON.parse(raw)??fallback}catch{return fallback}
}
export function save(key,value){try{localStorage.setItem(prefix(key)+key,JSON.stringify(value));return true}catch{return false}}
const roadHud=new PadFeedbackHud(read('padFeedbackHud',false))
const defaults={steer:'a0',turnLeft:'-',turnRight:'-',throttle:'b7',brake:'b6',hand:'b0',cam:'b3',reset:'b2',pause:'b9',heat:'-',drs:'-',shiftUp:'-',shiftDown:'-',dead:0.07,expo:1.35,wheelSteer:false,wheelTravel:0,center:0,steerLow:-1,steerHigh:1,rumble:true,strength:0.75,steeringGain:1,reversePull:false,leftTriggerGain:1,rightTriggerGain:1,throttleMotor:'auto',brakeMotor:'auto',throttleDead:0,brakeDead:0,throttleExpo:1,brakeExpo:1,analogHand:false,handDead:0,debounce:0}
const gripDirections=[['reversePull','交换跑偏振动方向'],['reverseRoad','交换路面与碰撞振动方向']]
defaults.reverseRoad=false
defaults.fastWheel=false
defaults.fastStick=false
const drivingOptions={betweenFrames:'帧间采样',axleFeedback:'分离前后轴侧滑振动',pedalRecovery:'暂停时恢复原分体踏板',holdManualGear:'拨片换挡后保持手动模式'}
for(const field of Object.keys(drivingOptions))defaults[field]=false
defaults.steerDamping=0
defaults.reserveGain=0.75
defaults.gripBoost=0
const maxGripBoost=0.35
const signalGains=[...powertrainGains,['absGain','ABS 振动比例',0,1],['curbGain','路肩振动比例',0,1],['impactGain','碰撞振动比例',0,1],['tractionGain','牵引力与空转振动比例',0,1],
  ...Object.entries(discCueGains).map(([cue,key])=>[key,cue+'振动比例',0,1]),['slideGain','侧滑振动比例',0,1]]
function gainForCue(cue){
  if(cue==='ABS')return 'absGain'
  if(cue.endsWith('路肩'))return 'curbGain'
  if(cue.endsWith('碰撞'))return 'impactGain'
  if(cue.endsWith('牵引力控制')||cue.endsWith('空转'))return 'tractionGain'
  if(cue.endsWith('侧滑')||cue==='滑移')return 'slideGain'
  return discCueGains[cue]??powertrainGain(cue)
}
for(const [field] of signalGains)defaults[field]=powertrainDefaults[field]??1
function signalGain(state,key){return valid(state[key],0,1)?state[key]:1}
const gripChannels=[['strongGain','握把强通道比例',0.1,1],['weakGain','握把弱通道比例',0.1,1]]
for(const [field] of gripChannels)defaults[field]=1
const motorRoutes={auto:'按标准映射 B6 和 B7 分配',left:'左扳机',right:'右扳机',off:'仅握把'}
const wheelPresets=[0,180,240,270,360,450,480,540,600,720,810,900,1080,1440,1800,2160]
export const hardwareTravel=Object.freeze([...new Set([...wheelPresets,...cars.map(steeringTravel)])].sort((left,right)=>left-right))
const validWheelTravel=value=>value===0||Number.isInteger(value)&&value>=1&&value<=2160
const travelFields=['throttle','brake','hand']
// Existing profiles using analogHand with a button still expect a switch.
// A second, explicit opt-in enables continuous readings on pressure buttons.
const usesHandAxis=profile=>profile.analogHand&&(/^[pnfr]/.test(profile.hand)||profile.pressureHand===true&&profile.hand?.startsWith('b'))
let config={...defaults},device='',profileKey='',pad,activeIndex,activeSlot,activeId,previous={},selected='',learning=null
let feedbackState={},lastFeedback='',motorSequence=0,cancelVibration=null
let feedbackRun=new WeakSet()
let activeEffect='',motorHistory={},motorTimings={},lastMotorCommand=null,lastMotorTiming=null
let driveSignals={}
let previewOwner=null,previewMotor=null
const motorRequests=new WeakMap()
let motorRetries=new WeakMap()
let lastMotorClock
const polledDisconnects=new WeakSet()
const unpluggedPorts=new Map()
let devices=[],suspended=false,disconnected=false,activeMotor=null,refreshCalibration=null,dirtyList=false,scanNote=''
let diagnostics=null,sensorMeters=[],sensorSnapshot=null,activeLayout=null,layoutNotice=''
const lastActiveLayouts=new Map()
let deviceSearch=null
let pedalSource=null
let pendingDevice=null
let manualDrsDevice=''
let recoveringInputs=false
let polledDevices=false
// One Gamepad API read is shared by all consumers during a main input poll.
// The old path queried navigator.getGamepads() from scanDevices(), shortcut
// sampling, calibration and feedback independently, which could return a
// mixture of controller objects when a device changed between reads.
let activeInputPoll=null
const profiles=new Map(),ports=new Map(),releaseRequired=new Set(),beforeReplace=new Map()
const primaryLayouts=new Map()
const unsavedProfiles=new Map()
const labels={steer:'转向',turnLeft:'按键左转',turnRight:'按键右转',throttle:'油门',brake:'刹车',hand:'手刹',cam:'切换视角',reset:'赛道复位',pause:'开始 / 暂停',heat:'胎温与磨耗',drs:'按住 DRS',shiftUp:'升挡拨片',shiftDown:'降挡拨片'}
const turnButtons=['turnLeft','turnRight']
const holdPress=0.5,holdRelease=0.4,buttonRestLimit=0.1,travelRestLimit=0.03
const steeringTolerance=1e-12
const menuButtons={conditions:8,mode:1,prev:14,next:15,trackPrev:4,trackNext:5,pickCar:12,pickTrack:13}
const menuFields=Object.keys(menuButtons),menuEntries=Object.entries(menuButtons)
const bindingFields=Object.keys(labels)
const shortcutPriority=['pause','cam','heat','reset']
const shortcuts={14:'上一辆车',15:'下一辆车',4:'上一条赛道',5:'下一条赛道',1:'切换比赛模式',8:'路况与辅助',12:'选择车辆',13:'选择赛道'}
const valid=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max
const minimumTravel=0.1-1e-7
function loadProfile(key){
  if(profiles.has(key))return profiles.get(key)
  const profile=normalizeProfile(read(key,{}))
  profiles.set(key,profile)
  return profile
}
function alternateLayoutKey(device,controller){
  return `pad.layout.${JSON.stringify([device,controller.axes.length,controller.buttons.length,controller.mapping||''])}`
}
function keyForLayout(device,controller){
  if(!primaryLayouts.has(device)){
    const recorded=read(device,{}).layout
    primaryLayouts.set(device,validLayout(recorded)?recorded:padLayout(controller))
  }
  if(matchesLayout(primaryLayouts.get(device),controller))return device
  return alternateLayoutKey(device,controller)
}
export function storeProfile(){
  if(!profileKey)return false
  profiles.set(profileKey,config)
  unsavedProfiles.set(profileKey,{deviceId:pad.id,slot:activeSlot,layout:activeLayout,profile:config})
  if(suspended||document.hidden||!activeDeviceReady())return false
  const primary=device!==profileKey?read(device,{}):null
  if(device!==profileKey&&!validLayout(primary.layout)){
    const original=normalizeProfile(primary)
    if(!save(device,{...original,layout:primaryLayouts.get(device)}))return false
  }
  if(!save(profileKey,{...config,layout:activeLayout}))return false
  unsavedProfiles.delete(profileKey)
  return true
}
function mappingCode(field,code){
  if(code==='-')return code
  const pattern=field==='steer'?/^[ai]\d+$/:turnButtons.includes(field)?/^b\d+$/:/^[bpnfr]\d+$/
  if(typeof code!=='string'||!pattern.test(code))return null
  const index=Number(code.slice(1))
  return Number.isSafeInteger(index)?code[0]+index:null
}
function normalizeProfile(saved){
  const profile={...defaults}
  const assigned=new Set()
  for(const field of bindingFields){
    const code=mappingCode(field,saved[field])
    profile[field]=code
    if(code?.startsWith('b'))assigned.add(code)
  }
  for(const field of bindingFields)profile[field]??=assigned.has(defaults[field])?'-':defaults[field]
  for(const [field,min,max] of [['dead',0,0.4],['expo',0.55,2.5],['strength',0,1],['steeringGain',0,1],['leftTriggerGain',0,1],['rightTriggerGain',0,1],['throttleExpo',1,2.5],['brakeExpo',1,2.5]]){
    if(valid(saved[field],min,max))profile[field]=saved[field]
  }
  if(typeof saved.rumble==='boolean')profile.rumble=saved.rumble
  for(const [field,,min,max] of gripChannels)if(valid(saved[field],min,max))profile[field]=saved[field]
  for(const [field] of signalGains)if(valid(saved[field],0,1))profile[field]=saved[field]
  for(const [field] of gripDirections)if(typeof saved[field]==='boolean')profile[field]=saved[field]
  for(const field of pedalFields){
    const key=field+'Motor'
    if(typeof saved[key]==='string'&&Object.hasOwn(motorRoutes,saved[key]))profile[key]=saved[key]
  }
  if(typeof saved.wheelSteer==='boolean')profile.wheelSteer=saved.wheelSteer
  if(typeof saved.fastWheel==='boolean')profile.fastWheel=saved.fastWheel
  if(typeof saved.fastStick==='boolean')profile.fastStick=saved.fastStick
  for(const field of Object.keys(drivingOptions))if(typeof saved[field]==='boolean')profile[field]=saved[field]
  if(valid(saved.steerDamping,0,0.02))profile.steerDamping=saved.steerDamping
  if(valid(saved.reserveGain,0,1))profile.reserveGain=saved.reserveGain
  if(valid(saved.gripBoost,0,maxGripBoost))profile.gripBoost=saved.gripBoost
  if(validWheelTravel(saved.wheelTravel))profile.wheelTravel=saved.wheelTravel
  if(typeof saved.analogHand==='boolean')profile.analogHand=saved.analogHand
  if(typeof saved.pressureHand==='boolean')profile.pressureHand=saved.pressureHand
  if(Number.isInteger(saved.debounce)&&valid(saved.debounce,0,200))profile.debounce=saved.debounce
  if(mappingCode('steer',saved.steer)){
    if(valid(saved.center,-0.65,0.65))profile.center=saved.center
    if(valid(saved.steerLow,-1,profile.center-minimumTravel))profile.steerLow=saved.steerLow
    if(valid(saved.steerHigh,profile.center+minimumTravel,1))profile.steerHigh=saved.steerHigh
    if(validSteeringPoints(profile,saved.steerPoints))profile.steerPoints=saved.steerPoints.slice()
  }
  for(const field of travelFields){
    const range=saved[field+'Range']
    if(valid(saved[field+'Dead'],0,0.2))profile[field+'Dead']=saved[field+'Dead']
    if(mappingCode(field,saved[field])&&valid(range?.rest,0,1)&&valid(range?.full,0,1)&&Math.abs(range.full-range.rest)>=minimumTravel){
      const calibration=profile[field+'Range']={rest:range.rest,full:range.full}
      if(profile[field]!=='-'&&validPedalPoints(range))calibration.points=range.points.slice()
    }
  }
  return profile
}
const backupFormat='apex6-pad-profile'
function padLayout(controller){
  return {axes:controller.axes.length,buttons:controller.buttons.length,mapping:controller.mapping||''}
}
function readyLayout(controller){
  const axes=controller.axes?.length,buttons=controller.buttons?.length
  return Number.isSafeInteger(axes)&&axes>=0&&Number.isSafeInteger(buttons)&&buttons>=0&&(axes>0||buttons>0)
}
function matchesLayout(layout,controller){
  return !!layout&&layout.axes===controller.axes?.length&&layout.buttons===controller.buttons?.length&&layout.mapping===(controller.mapping||'')
}
function missingInput(code,layout){
  return code!=='-'&&Number(code.slice(1))>=(code[0]==='b'?layout.buttons:layout.axes)
}
function signalIssue(code,layout,raw){
  if(code==='-')return '未分配'
  if(layout&&missingInput(code,layout))return '缺失'
  return Number.isFinite(raw)?'':'异常'
}
function layoutName(layout){
  const type=layout.mapping==='standard'?'标准映射':layout.mapping||'原始映射'
  return `${layout.axes} 轴、${layout.buttons} 键、${type}`
}
export function comparePadLayout(layout,controller,profile){
  const live=padLayout(controller)
  const same=matchesLayout(layout,controller)
  const missing=bindingFields.filter(field=>missingInput(profile[field],live))
  const lines=[`当前手柄 ${layoutName(live)}`]
  if(!layout)lines.push('备份没有记录手柄布局，请逐项核对输入编号。')
  else if(!same)lines.push(`原布局为 ${layoutName(layout)}。驱动或固件变化可能改变输入编号。`)
  if(missing.length)lines.push(`当前布局缺少${missing.map(field=>labels[field]).join('、')}对应的输入，请导入后重新分配。`)
  return {lines,requiresReview:!same||missing.length>0}
}
export function parsePadBackup(data,deviceId){
  const record=value=>value&&typeof value==='object'&&!Array.isArray(value)
  if(!record(data))throw new Error('文件缺少手柄配置。')
  const legacy=!('format' in data)&&!('version' in data)&&!('profile' in data)
  if(!legacy&&(data.format!==backupFormat||data.version!==1))throw new Error('不支持此配置格式或版本。')
  if((!legacy||'deviceId' in data)&&data.deviceId!==deviceId)throw new Error('备份的手柄型号与当前设备不符。')
  if('layout' in data&&!validLayout(data.layout))throw new Error('手柄布局字段无效。')
  const source=legacy?data:data.profile
  if(!record(source)||!['steer','throttle','brake'].every(field=>field in source))throw new Error('缺少转向、油门或刹车映射。')
  const profile=normalizeProfile(source)
  if('steerPoints' in source&&!profile.steerPoints)throw new Error('转向中间点无效，检查顺序、间距和转向端点。')
  if('pressureHand' in source&&typeof source.pressureHand!=='boolean')throw new Error('手刹按键行程设置无效。')
  for(const field of Object.keys(defaults)){
    if(Object.hasOwn(drivingOptions,field)&&!(field in source))continue
    if(!(field in source)&&signalGains.some(([key])=>key===field))continue
    if((field==='fastWheel'||field==='fastStick'||field==='reserveGain'||field==='gripBoost'||field==='steerDamping')&&!(field in source))continue
    if(!(field in source)&&(gripChannels.some(([channel])=>channel===field)||gripDirections.some(([direction])=>direction===field)))continue
    if((legacy||turnButtons.includes(field)||['debounce','drs','heat','wheelSteer','wheelTravel','shiftUp','shiftDown','analogHand','handDead','throttleExpo','brakeExpo','leftTriggerGain','rightTriggerGain','throttleMotor','brakeMotor','reversePull','steeringGain'].includes(field))&&!(field in source))continue
    const value=labels[field]?mappingCode(field,source[field]):source[field]
    if(value!==profile[field])throw new Error(`${labels[field]||field} 配置缺失或超出范围。`)
  }
  for(const field of travelFields){
    const key=field+'Range'
    if(key in source&&profile[key]&&'points' in source[key]&&!profile[key].points)throw new Error(labels[field]+'中间点无效，请检查顺序和间距。')
    if(key in source&&!profile[key])throw new Error(labels[field]+'行程无效。')
  }
  return {profile,legacy}
}
function validLayout(layout){
  return layout&&!Array.isArray(layout)&&[layout.axes,layout.buttons].every(value=>Number.isSafeInteger(value)&&value>=0)&&typeof layout.mapping==='string'&&layout.mapping.length<=64
}
function downloadJSON(data,filename){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url;link.download=filename
  try{link.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
function downloadProfile(data){
  const exportedAt=new Date().toISOString()
  const backup={format:backupFormat,version:1,...data,exportedAt}
  downloadJSON(backup,`apex6-pad-${data.slot??'backup'}-${exportedAt.replace(/[:.]/g,'-')}.json`)
}
function showPendingProfiles(){
  const section=get('pendingProfiles'),select=get('pendingProfileList')
  const entries=Array.from(unsavedProfiles).filter(([key])=>key!==profileKey)
  section.hidden=!entries.length
  if(!entries.length)return
  for(const [,data] of entries){
    const {deviceId,slot,layout}=data
    select.add(new Option(`${deviceId||'未命名手柄'} · 配置 ${slot??'未知'} · ${layoutName(layout)}`,select.length))
  }
  get('exportPendingProfile').onclick=()=>{
    const [key,data]=entries[select.selectedIndex]??[]
    if(!section.isConnected||!get('dialog').open||!data||unsavedProfiles.get(key)!==data)return
    const note=get('pendingProfileNote')
    try{
      downloadProfile(data)
      note.textContent=`已请求下载 ${data.deviceId||'未命名手柄'} 的备份。请确认文件已保存再刷新页面。`
    }catch{note.textContent='备份下载失败，请检查浏览器下载权限。暂存的配置仍可用。'}
  }
}
function backupControls(){
  showPendingProfiles()
  const fileInput=get('importProfile'),note=get('profileNote'),preview=get('profilePreview')
  const target=profileKey,slot=activeSlot,port=activeIndex
  const name=pad&&`${pad.id||'未命名手柄'} · 接口 ${port+1} · 配置 ${slot}`
  let revision=0
  const current=()=>fileInput.isConnected&&get('dialog').open&&profileKey===target&&activeIndex===port&&activeDeviceReady()
  function discard(){
    revision++
    if(!fileInput.isConnected)return
    preview.hidden=true
    get('confirmTarget').checked=false
    get('applyProfile').onclick=null
    note.textContent=''
  }
  const undo=get('undoProfile')
  undo.hidden=!beforeReplace.has(target)
  get('exportPad').disabled=get('importPad').disabled=get('defaultPad').disabled=!pad
  get('exportPad').onclick=()=>{
    if(!current())return
    try{
      downloadProfile({deviceId:pad.id,slot,layout:padLayout(pad),profile:config})
      note.textContent=`已请求下载 ${name} 的映射与校准。`
    }catch{note.textContent='浏览器无法保存配置，请检查文件下载权限。'}
  }
  function replace(profile,message,restoring=false){
    if(!current())return
    if(restoring)beforeReplace.delete(target)
    else beforeReplace.set(target,config)
    releaseInput()
    config=profile
    storeProfile()
    padSettings()
    const result=get('profileNote')
    result.textContent=`${name} ${message}。`
    result.focus()
  }
  get('defaultPad').onclick=()=>replace({...defaults},'已恢复默认配置，可撤销')
  undo.onclick=()=>{if(beforeReplace.has(target))replace(beforeReplace.get(target),'已恢复上次覆盖前的设置',true)}
  get('cancelProfile').onclick=()=>{if(current()){discard();get('importPad').focus()}}
  get('importPad').onclick=()=>{if(current()){discard();fileInput.click()}}
  fileInput.onchange=async()=>{
    if(!current())return
    discard()
    const file=fileInput.files?.[0],request=revision
    fileInput.value=''
    if(!file)return
    if(file.size>128*1024){note.textContent='配置文件超过 128 KB，未导入。';return}
    let data
    try{data=JSON.parse(await file.text())}catch{
      if(current()&&revision===request)note.textContent='无法读取 JSON 配置，请检查文件。'
      return
    }
    if(!current()||revision!==request)return
    let backup
    try{backup=parsePadBackup(data,pad.id)}catch(error){note.textContent=error.message+'未修改当前设置。';return}
    const {profile,legacy}=backup
    const slotMatches=!legacy&&Number.isInteger(data.slot)&&data.slot===slot
    const layout=comparePadLayout(data.layout,pad,profile)
    const requiresReview=!slotMatches||layout.requiresReview
    const legacyNote='deviceId' in data?'旧版配置的型号匹配，请确认设备和按键编号。':'旧版配置不含型号，确认设备兼容后再覆盖。'
    const lines=[`目标 ${name}`,legacy?legacyNote:`备份配置编号 ${Number.isInteger(data.slot)?data.slot:'未知'}，请核对同型号手柄。`]
    lines.push(...layout.lines)
    for(const [field,title] of Object.entries(labels)){
      const code=profile[field],missing=missingInput(code,activeLayout)
      lines.push(`${title} ${config[field]} → ${code}${missing?'（当前布局缺少该输入）':''}`)
    }
    const inverted=profile.steer[0]==='i'
    for(const [field,label] of Object.entries(drivingOptions))lines.push(label+(profile[field]?'开启':'关闭'))
    const left=inverted?profile.steerHigh:profile.steerLow,right=inverted?profile.steerLow:profile.steerHigh
    lines.push(`转向${inverted?'（反向）':''} 左 ${left.toFixed(3)} / 中 ${profile.center.toFixed(3)} / 右 ${right.toFixed(3)}，死区 ${Math.round(profile.dead*100)}%，指数 ${profile.expo}`)
    if(profile.steerPoints)lines.push(steeringPointsSummary(profile))
    if(profile.steerDamping)lines.push(`转向中段抑抖 ${(100*profile.steerDamping).toFixed(1)}%`)
    lines.push(profile.wheelSteer?'方向盘固定转角，高速仍可打满':'转角随车速减小')
    if(profile.wheelSteer)lines.push(profile.wheelTravel?`实体方向盘总行程 ${profile.wheelTravel}°`:'使用完整转向轴')
    if(profile.wheelSteer)lines.push(profile.fastWheel?'方向盘快速跟随开启':'方向盘平滑跟随')
    else lines.push(profile.fastStick?'摇杆快速响应开启':'摇杆平滑响应')
    lines.push(`抓地余量提示 ${Math.round(profile.reserveGain*100)}%`)
    lines.push(usesHandAxis(profile)?(profile.hand[0]==='b'?'压敏按键手刹按行程制动':'模拟手刹按行程制动'):'手刹按开关处理')
    for(const field of travelFields){
      if(field==='hand'&&!usesHandAxis(profile))continue
      const range=profile[field+'Range']
      const curve=profile[field+'Expo']
      if(range?.points)lines.push(labels[field]+'中间点 '+pedalPointList(range).map(p=>p.travel*100+'% 对应 '+p.reading.toFixed(4)).join('、'))
      lines.push(`${labels[field]} ${range?range.rest+' → '+range.full:'默认行程'}，死区 ${Math.round(profile[field+'Dead']*100)}%${curve?'，指数 '+curve.toFixed(2):''}`)
    }
    lines.push(`按键防抖 ${profile.debounce} 毫秒，路感振动 ${profile.rumble?Math.round(profile.strength*100)+'%':'关闭'}`)
    lines.push(`回正振动比例 ${Math.round(profile.steeringGain*100)}%，跑偏方向提示 ${profile.reversePull?'交换左右':'默认'}，路面与碰撞 ${profile.reverseRoad?'交换左右':'默认'}`)
    lines.push(`握把通道比例　强 ${Math.round(profile.strongGain*100)}%，弱 ${Math.round(profile.weakGain*100)}%`)
    lines.push(`握把起振补偿 ${Math.round(profile.gripBoost*100)}%`)
    lines.push(signalGains.map(([key,label])=>label+' '+Math.round(profile[key]*100)+'%').join('，'))
    lines.push(`扳机振动比例　左 ${Math.round(profile.leftTriggerGain*100)}%，右 ${Math.round(profile.rightTriggerGain*100)}%`)
    lines.push(`油门反馈 ${motorRoutes[profile.throttleMotor]}，刹车反馈 ${motorRoutes[profile.brakeMotor]}`)
    lines.push(...releaseWarnings(profile),...mappingWarnings(profile,pad))
    get('profileDiff').textContent=lines.join('\n')
    const checkbox=get('confirmTarget'),apply=get('applyProfile')
    get('confirmTargetRow').hidden=!requiresReview
    checkbox.checked=false
    apply.disabled=requiresReview
    checkbox.onchange=()=>{apply.disabled=!checkbox.checked}
    preview.hidden=false
    apply.onclick=()=>{if(revision===request&&(!requiresReview||checkbox.checked))replace(profile,'已导入配置，可撤销')}
    get('cancelProfile').focus()
  }
  return discard
}
function padProfileKey(id,slot){
  id=String(id??'')
  if(slot!==1)return `pad.slot${slot}.${id}`
  if(/^(?:slot\d+\.|layout\.\[|id\.\[)/.test(id))return 'pad.id.'+JSON.stringify([id])
  return 'pad.'+id
}
function samePort(entry,item){
  return entry.index===item.index&&entry.id===item.id&&entry.pad.index===entry.index&&entry.pad.id===entry.id&&entry.pad.connected!==false&&matchesLayout(entry.layout,item)
}
function restoreLayoutSlots(arrivals){
  const counts=new Map()
  for(const {id} of arrivals)if(!ports.has(id))counts.set(id,(counts.get(id)||0)+1)
  for(const [id,count] of counts){
    const known=[]
    for(let slot=1;slot<=Math.max(4,count);slot++){
      const {layout}=read(padProfileKey(id,slot),{})
      known.push(validLayout(layout)?{index:null,layout}:null)
    }
    if(known.slice(1).some(Boolean)||count>1&&known[0])ports.set(id,known)
  }
}
function knownLayout(port,item,slot){
  if(matchesLayout(port.layout,item))return true
  if(port.index!==null)return false
  const alternate=alternateLayoutKey(padProfileKey(item.id,slot),item)
  return matchesLayout(read(alternate,{}).layout,item)
}
function scanDevices(){
  let pads=[]
  scanNote=''
  const pending=pendingDevice
  pendingDevice=null
  if(typeof navigator==='undefined'||typeof navigator.getGamepads!=='function')scanNote='当前页面无法使用 Gamepad API。请使用支持手柄的浏览器打开游戏。'
  else try{
    const reported=controllerSnapshot('scan')
    for(const [index,removed] of unpluggedPorts){
      if(removed.connected===false||!reported.includes(removed))unpluggedPorts.delete(index)
    }
    const connected=reported.filter(item=>item&&item.connected!==false&&unpluggedPorts.get(item.index)!==item)
    pads=connected.filter(readyLayout)
    if(pending&&unpluggedPorts.has(pending.index)&&!connected.some(item=>item.index===pending.index))pendingDevice=pending
    if(connected.length!==pads.length){
      const waiting=pending??devices.find(entry=>entry.key===device&&entry.index===activeIndex)
      if(waiting&&connected.some(item=>item.id===waiting.id&&item.index===waiting.index&&!readyLayout(item)))pendingDevice=waiting
    }
    if(pendingDevice||!pads.length&&connected.length)scanNote='设备已连接，正在等待驱动提供按键或轴。'
  }catch(error){
    pendingDevice=pending??devices.find(entry=>entry.key===device&&entry.index===activeIndex)
    scanNote=error?.name==='SecurityError'?'浏览器限制了手柄访问，请在独立窗口打开游戏。':'读取手柄失败，请检查连接或重新激活页面。'
  }
  if(pads.length===devices.length&&pads.every((item,index)=>samePort(devices[index],item))){
    for(const [index,item] of pads.entries())devices[index].pad=item
    return false
  }
  const next=pads.map(item=>devices.find(entry=>samePort(entry,item)))
  for(const entry of devices){
    if(!next.includes(entry)&&!pads.includes(entry.pad))polledDisconnects.add(entry.pad)
  }
  const arrivals=pads.filter((item,index)=>!next[index])
  restoreLayoutSlots(arrivals)
  const reserved=new Map()
  const restored=pending&&arrivals.find(item=>item.id===pending.id&&item.index===pending.index&&(!pending.replacement&&item===pending.pad||matchesLayout(pending.layout,item)))
  if(restored)reserved.set(restored,pending.slot)
  const occupied=(item,slot)=>{
    if(pendingDevice&&pendingDevice.id===item.id&&pendingDevice.slot===slot)return true
    if(next.some(entry=>entry&&entry.id===item.id&&entry.slot===slot))return true
    if(selected&&padProfileKey(item.id,slot)===selected){
      const port=ports.get(item.id)?.[slot-1]
      if(port?.index!=null&&port.index!==item.index&&!matchesLayout(port.layout,item))return true
    }
    return arrivals.some(other=>other!==item&&other.id===item.id&&reserved.get(other)===slot)
  }
  for(const item of arrivals){
    const current=devices.find(entry=>entry.pad===item&&entry.id===item.id)
    if(current&&!reserved.has(item)&&!occupied(item,current.slot))reserved.set(item,current.slot)
  }
  const candidates=new Map()
  for(const item of arrivals){
    if(reserved.has(item))continue
    const known=ports.get(item.id)
    if(!known||known.length<2)continue
    const layout=padLayout(item)
    if(arrivals.some(other=>other!==item&&other.id===item.id&&matchesLayout(layout,other)))continue
    const matches=[]
    for(const [position,port] of known.entries()){
      if(!port||occupied(item,position+1))continue
      if(knownLayout(port,item,position+1))matches.push(position+1)
    }
    if(matches.length)candidates.set(item,matches)
  }
  while(candidates.size){
    const unique=[]
    for(const [item,matches] of candidates){
      const available=matches.filter(slot=>!occupied(item,slot))
      if(available.length===1)unique.push({item,slot:available[0]})
    }
    const previousSize=candidates.size
    for(const {item,slot} of unique){
      if(unique.some(other=>other.item!==item&&other.item.id===item.id&&other.slot===slot))continue
      reserved.set(item,slot)
      candidates.delete(item)
    }
    if(candidates.size===previousSize)break
  }
  for(const [index,item] of pads.entries()){
    if(!next[index]){
      const known=ports.get(item.id)||[]
      const available=slot=>!occupied(item,slot)
      const lastSlot=known.findIndex(port=>port?.index===item.index)+1
      let slot=reserved.get(item)??(lastSlot&&available(lastSlot)?lastSlot:1)
      if(!reserved.has(item))while(!available(slot)||arrivals.some(other=>other.id===item.id&&other!==item&&!reserved.has(other)&&other.index===known[slot-1]?.index))slot++
      const key=padProfileKey(item.id,slot)
      const layout=padLayout(item)
      next[index]={id:item.id,index:item.index,key,slot,layout,ambiguousProfile:candidates.has(item)}
      for(const port of known)if(port?.index===item.index)port.index=null
      known[slot-1]={index:item.index,layout};ports.set(item.id,known)
    }
    next[index].pad=item
  }
  devices=next
  return true
}
function activeDeviceReady(drivingFeedback=false){
  if(dirtyList&&(!drivingFeedback||selected&&selected!==device))return false
  if(!pad||pad.connected===false||disconnected||pad.index!==activeIndex||!matchesLayout(activeLayout,pad))return false
  return devices.some(entry=>entry.key===device&&entry.id===pad.id&&entry.index===activeIndex)
}
function disconnectedSincePoll(controller){
  if(controller?.connected!==false)return false
  polledDisconnects.add(controller)
  return true
}
async function stopMotor(clearFeedback=true){
  const acknowledged=performance.now()<feedbackState.motorUntil?feedbackState.motor:null
  const preview=performance.now()<previewMotor?.until?previewMotor:null
  const motor=activeMotor??preview?.motor??acknowledged,effect=activeMotor?activeEffect:preview?.type??feedbackState.effect
  previewMotor=null
  const sequence=motorRequests.get(motor)
  motorSequence++
  previewOwner=null
  cancelVibration?.();cancelVibration=null
  if(clearFeedback){
    roadHud.acknowledged=null
    const {impact,resetSerial,mirror,physicsClock}=feedbackState
    if(mirror)mirror.until=0
    feedbackState={impact,resetSerial,mirror,physicsClock}
  }
  activeMotor=null
  if(!motor)return
  let reset
  try{reset=motor.reset}catch{}
  if(typeof reset==='function'){
    let timer
    try{
      const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(false),80)})
      const result=await Promise.race([reset.call(motor),timeout])
      if(result!==false&&result!=='not-supported')return
    }catch{}
    finally{clearTimeout(timer)}
    if(sequence!==motorRequests.get(motor))return
  }
  try{
    if(effect==='pulse')await motor.pulse(0,0)
    else await motor.playEffect(effect,{duration:0,strongMagnitude:0,weakMagnitude:0,leftTrigger:0,rightTrigger:0,startDelay:0})
  }catch{}
}
function releaseInput(){
  if(roadHud.run)roadHud.clear()
  keys.clear();previous={};stopMotor()
  if(deviceSearch)endDeviceSearch('已停止查找手柄。')
  resetDiagnostics()
  for(const field of gatedInputs)releaseRequired.add(field)
  if(learning?.combined)interruptCalibration('共轴油刹')
  learning?.finish(null,learning.combined?'共轴校准已中止，本次采集未保存。原分配和行程不变。':'识别已取消，原分配已保留。')
  if(get('live'))refreshCalibration?.(true)
}
function pauseFeedback(){
  if(feedbackState.lastFrame===undefined&&feedbackState.roadSample===undefined)return
  const {impact,resetSerial,retryAt,failures,wetBrakeSent,physicsClock,mirror}=feedbackState
  if(mirror)mirror.until=0
  stopMotor(false)
  feedbackState={impact,resetSerial,retryAt,failures,wetBrakeSent,physicsClock,mirror}
}
let blurred=false,pageHidden=false
function pauseLiveReadings(){
  const live=get('live')
  if(!live)return
  live.textContent='手柄采样已暂停，返回游戏窗口后将恢复实时读数。'
  for(const field of bindingFields){
    const output=get('out'+field)
    if(output)output.textContent='—'
  }
  for(const id of ['readingSummary','pedalReading','wheelTravelNote']){
    const note=get(id)
    if(note)note.textContent=''
  }
  const recovery=get('inputRecovery')
  if(recovery){recovery.textContent='';recovery.hidden=true}
}
function syncFocus(){
  const inactive=blurred||pageHidden||!!document.hidden
  if(suspended===inactive)return
  suspended=inactive
  if(inactive){recoveringInputs=!!pad;rememberSensors('失焦前');releaseInput();pauseLiveReadings()}
  else{
    keys.clear()
    beginControllerTakeover()
  }
}
if(typeof window!=='undefined'){
  window.addEventListener('blur',()=>{blurred=true;syncFocus()})
  window.addEventListener('pagehide',()=>{pageHidden=true;syncFocus()})
  window.addEventListener('focus',()=>{blurred=false;syncFocus()})
  const restoreFocus=()=>{
    if(blurred&&!document.hidden&&document.hasFocus?.())blurred=false
    syncFocus()
  }
  window.addEventListener('pageshow',()=>{pageHidden=false;restoreFocus()})
  document.addEventListener('visibilitychange',restoreFocus)
  const portEntry=index=>devices.find(entry=>entry.index===index)??(pendingDevice?.index===index?pendingDevice:null)
  const detachDevice=(current,removed)=>{
    polledDisconnects.add(removed)
    polledDisconnects.add(current.pad)
    unpluggedPorts.set(current.index,current.pad)
    if(current===pendingDevice)pendingDevice=null
    devices=devices.filter(entry=>entry!==current);dirtyList=true
    if(pedalSource?.pad&&pedalSource.index===current.index&&pedalSource.key===current.key){
      pedalSource.disconnected=true
      stopMotor()
    }
    if(activeIndex===current.index&&device===current.key){rememberSensors('断开前');releaseInput();disconnected=true}
  }
  window.addEventListener('gamepadconnected',event=>{
    const connected=event.gamepad,current=portEntry(connected.index)
    if(connected.id===undefined||unpluggedPorts.get(connected.index)===connected)unpluggedPorts.delete(connected.index)
    polledDisconnects.delete(connected)
    if(!current||current===pendingDevice||current.pad===connected||connected.connected===false||!connected.axes||!connected.buttons)return
    detachDevice(current,current.pad)
    if(current.index===activeIndex&&current.key===device&&current.id===connected.id)pendingDevice={...current,pad:connected,replacement:true}
  })
  window.addEventListener('gamepaddisconnected',event=>{
    const removed=event.gamepad,current=portEntry(removed.index)
    if(!current||removed.id!==undefined&&current.id!==removed.id)return
    if(current.pad!==removed&&(polledDisconnects.has(removed)||removed.axes&&removed.buttons&&!matchesLayout(current.layout,removed)))return
    detachDevice(current,removed)
  })
}
function buttonValue(button){
  if(typeof button==='number')return button
  if(button?.value===undefined&&typeof button?.pressed==='boolean')return Number(button.pressed)
  return button?.value
}
function liveButton(button,index){
  const value=buttonValue(button)
  if(!valid(value,0,1))return `B${index} 异常`
  if(button?.pressed&&value<=0.015)return `B${index} ${value.toFixed(2)}（按下）`
  return value>0.015?`B${index} ${value.toFixed(2)}`:''
}
function rawInput(code,controller=pad){
  if(!controller||code==='-')return undefined
  const index=Number(code.slice(1)),button=code[0]==='b'
  const value=button?buttonValue(controller.buttons?.[index]):controller.axes?.[index]
  return valid(value,button?0:-1,1)?value:undefined
}
const monitored=['steer','throttle','brake']
const monitoredWithHand=[...monitored,'hand']
const sensorFields=profile=>usesHandAxis(profile)?monitoredWithHand:monitored
const pedalFields=['throttle','brake']
const switchFields=['shiftUp','shiftDown','hand']
const gatedInputs=['throttle','brake','hand','drs','shiftUp','shiftDown',...turnButtons]
const windowSize=2048
const sampleGap=250
const roadRetryWindow=120
// Compare in sensor space. On a short, asymmetric linkage one float32 step
// may span much more than a fixed tolerance after the curve is applied.
function withinSteeringBand(profile,raw,fraction){
  if(!Number.isFinite(raw))return false
  const side=raw<profile.center?-1:1
  const boundary=steeringSensor(profile,side*fraction)
  return side*(raw-boundary)<=2*Number.EPSILON||raw===Math.fround(boundary)
}
function stableCenter(reading){
  const offset=reading.mean-config.center
  return reading.ready&&!reading.invalid&&reading.spread<0.025&&Math.abs(offset)<=0.25&&withinSteeringBand(config,reading.mean,0.25)&&Math.abs(reading.mean)<=0.65&&fitsSteeringRange(reading.mean)
}
function fitsSteeringRange(center){
  return center-config.steerLow>=minimumTravel&&config.steerHigh-center>=minimumTravel
}
function steeringPointIndex(profile,target){
  const rawDirection=target*(profile.steer[0]==='i'?-1:1)
  return (rawDirection<0?0:3)+Math.abs(target)-1
}
function steeringPointsSummary(profile){
  const points=[]
  for(const target of [-1,-2,-3,1,2,3]){
    const raw=profile.steerPoints?.[steeringPointIndex(profile,target)]
    if(Number.isFinite(raw))points.push(`${target<0?'左':'右'} ${Math.abs(target)*25}% 读数 ${raw.toFixed(3)}`)
  }
  return points.length?'转向中间点　'+points.join('　'):'未使用中间点修正。'
}
export function steeringOvertravel(reading,profile){
  if(!reading.ready||reading.invalid||reading.spread>0.1)return null
  const low=reading.mean<profile.center
  const distance=low?profile.steerLow-reading.maximum:reading.minimum-profile.steerHigh
  const travel=low?profile.center-profile.steerLow:profile.steerHigh-profile.center
  if(distance<=Math.max(0.008,travel*0.05))return null
  const left=low!==(profile.steer[0]==='i')
  return `${left?'左':'右'}转读数超过已校准行程 ${(100*distance/travel).toFixed(1)}%，转向已提前达到 100%。如需用完整行程，请重新记录${left?'最左':'最右'}。`
}
export function steeringNoise(reading,profile){
  if(reading.invalid||reading.count<24||reading.span<1500||reading.spread>=0.025)return null
  const left=profile.center-profile.steerLow,right=profile.steerHigh-profile.center
  if(!valid(left,minimumTravel,2)||!valid(right,minimumTravel,2))return null
  const negative=withinSteeringBand(profile,reading.minimum,0)?0:Math.max(0,-steeringFraction(profile,reading.minimum))
  const positive=withinSteeringBand(profile,reading.maximum,0)?0:Math.max(0,steeringFraction(profile,reading.maximum))
  const peak=Math.max(negative,positive)
  if(!Number.isFinite(peak)||peak>0.12)return null
  const dead=peak>0?Math.ceil((peak+0.005)*100-1e-10)/100:0
  return {peak,dead}
}
export function pedalNoise(reading,profile,field){
  const result=pedalNoiseAssessment(reading,profile,field)
  return result?.advice??null
}
export function pedalNoiseAssessment(reading,profile,field){
  if(reading.invalid||reading.count<24||reading.span<1500||reading.spread>0.1)return null
  const mode=profile[field][0],range=profile[field+'Range'],dead=profile[field+'Dead']
  if(mode==='-')return null
  const low=axisValue(mode,reading.minimum),high=axisValue(mode,reading.maximum)
  if(range){
    const travel=range.full-range.rest
    const excess=Math.min((low-range.full)/travel,(high-range.full)/travel)
    if(excess>0.05&&excess*Math.abs(travel)>0.008)return {overtravel:true,advice:`读数超过已校准满行程 ${(excess*100).toFixed(1)}%，${labels[field]}已提前达到 100%。如需用完整行程，请重新校准。`}
  }
  const first=pedalPosition(low,range)
  const second=pedalPosition(high,range)
  const peak=Math.max(first,second),floor=Math.min(first,second)
  const control=field==='hand'?'手刹':'踏板'
  if(floor>0.08)return {advice:`若${control}已松开，请重新校准行程。`}
  if(peak-floor>0.05)return {advice:`静置时行程波动超过 5%，请检查${control}信号。`}
  if(peak<=dead)return {advice:''}
  if(floor>0.02)return {advice:'静置后若仍有输出，请先重设松开位置。'}
  const suggested=Math.ceil((peak+0.005)*100-1e-10)
  return {dead:suggested/100,advice:`若已松开，${labels[field]}死区可尝试 ${suggested}%。`}
}
// Move only the rest stop. Keep the physical endpoint and measured knots.
export function pairedRestRanges(profile,readings){
  if(inputChannel(profile.throttle)===inputChannel(profile.brake))return null
  const result={}
  for(const field of pedalFields){
    const mode=profile[field]?.[0],range=profile[field+'Range'],reading=readings[field]
    if(!range||!['b','f','r','p','n'].includes(mode)||!reading||reading.invalid||reading.count<24||reading.span<1500)return null
    const travel=range.full-range.rest
    if(!Number.isFinite(travel)||Math.abs(travel)<minimumTravel)return null
    const low=axisValue(mode,reading.minimum),high=axisValue(mode,reading.maximum)
    if(!valid(reading.minimum,-1,1)||!valid(reading.maximum,-1,1)||!valid(reading.mean,reading.minimum,reading.maximum)||
       reading.spread>0.03||Math.abs(low-high)>Math.abs(travel)*0.02||
       Math.max(Math.abs(low-range.rest),Math.abs(high-range.rest))>Math.abs(travel)*0.08)return null
    if((mode==='p'||mode==='n')&&Math.abs(reading.mean)>0.1&&axisValue(mode,reading.mean)===0)return null
    const next={...range,rest:axisValue(mode,reading.mean)}
    if(Math.abs(next.full-next.rest)<minimumTravel||next.points&&!validPedalPoints(next))return null
    result[field+'Range']=next
  }
  return result
}
function shortSteeringTravel(travel,side){
  const distance=Math.abs(travel[side]-travel.center)
  return distance>0&&distance+1e-7<(travel[side+'Peak']??0)*0.85
}
export function recordSteeringTravel(travel,value,now){
  if(!valid(value,-1,1)||!Number.isFinite(now)||now<travel.start||now-travel.start>30000){travel.ready=false;travel.samples=0;return false}
  if(travel.samples&&now===travel.last&&value===travel.lastValue)return true
  // A pause on the way to full lock can look like an endpoint. Require two
  // consecutive readings beyond it so a single sensor spike cannot veto it.
  if(travel.samples&&now>travel.last&&now-travel.last<=sampleGap){
    const previous=travel.lastValue-travel.center,current=value-travel.center
    if(previous*current>0){
      const peak=current<0?'lowPeak':'highPeak'
      travel[peak]=Math.max(travel[peak]??0,Math.min(Math.abs(previous),Math.abs(current)))
    }
  }
  travel.lastValue=value
  const tolerance=Math.min(0.04,0.1*Math.min(travel.center-travel.low,travel.high-travel.center))
  const centered=tolerance>0&&Math.abs(value-travel.center)<=tolerance
  if(!travel.samples||now<=travel.last||now-travel.last>sampleGap||centered!==travel.centered||Math.max(travel.maximum,value)-Math.min(travel.minimum,value)>0.02){
    travel.minimum=value;travel.maximum=value;travel.since=now;travel.sum=0;travel.samples=0
  }
  travel.centered=centered
  travel.minimum=Math.min(travel.minimum,value)
  travel.maximum=Math.max(travel.maximum,value)
  travel.last=now;travel.sum+=value;travel.samples++
  travel.ready=false
  if(travel.samples<4||now-travel.since<180)return true
  const average=clamp(travel.sum/travel.samples,travel.minimum,travel.maximum),offset=average-travel.center
  if(offset<=-minimumTravel)travel.low=Math.min(travel.low,average)
  if(offset>=minimumTravel)travel.high=Math.max(travel.high,average)
  travel.ready=centered&&!shortSteeringTravel(travel,'low')&&!shortSteeringTravel(travel,'high')
  return true
}
export function steeringTravelStatus(travel,reversed=false){
  const left=reversed?'high':'low',right=reversed?'low':'high'
  const shortLeft=shortSteeringTravel(travel,left),shortRight=shortSteeringTravel(travel,right)
  const recorded=(side,short)=>travel[side]===travel.center?'待采集':travel[side].toFixed(3)+(short?'（行程不足）':'')
  let status='向两边打满，各停留半秒。'
  if(shortLeft||shortRight){
    const retry=shortLeft&&shortRight?'向两边打满，各':shortLeft?'向左打满并':'向右打满并'
    status=`稳定行程不足本侧峰值的 85%。请${retry}保持半秒。`
  }else if(travel[left]!==travel.center&&travel[right]!==travel.center)status=travel.ready?'回正稳定，请核对后保存。':'请回正并静置半秒。'
  else if(travel[left]!==travel.center)status='请向右打满并停留半秒。'
  else if(travel[right]!==travel.center)status='请向左打满并停留半秒。'
  return `左 ${recorded(left,shortLeft)}　右 ${recorded(right,shortRight)}　${status}`
}
export function samplePedalTravel(capture,value,now){
  if(!valid(value,0,1)||!Number.isFinite(now)){
    capture.samples=0;capture.held=false;capture.returned=false
    return
  }
  const offset=value-capture.rest
  if(capture.samples&&now===capture.last&&offset===capture.previous)return
  const continuous=capture.samples&&now>capture.last&&now-capture.last<=sampleGap
  const previous=continuous?capture.previous:0
  const peak=Math.abs((capture.full??capture.rest)-capture.rest)
  const atRest=peak>=minimumTravel&&Math.abs(offset)<=Math.min(0.03,peak*0.07)
  if(!continuous||atRest!==capture.atRest||Math.max(value,capture.high)-Math.min(value,capture.low)>0.016){
    capture.low=value;capture.high=value;capture.since=now;capture.sum=0;capture.samples=0
  }
  capture.low=Math.min(value,capture.low);capture.high=Math.max(value,capture.high)
  capture.sum+=value;capture.samples++
  capture.previous=offset;capture.last=now
  capture.returned=false;capture.held=false;capture.atRest=atRest
  if(capture.samples>=4&&now-capture.since>=220){
    const average=clamp(capture.sum/capture.samples,capture.low,capture.high),distance=Math.abs(average-capture.rest)
    if(distance>=minimumTravel&&distance>peak)capture.full=average
    capture.returned=atRest
    capture.held=distance>=minimumTravel&&distance>=Math.max(peak,capture.positive||0,capture.negative||0)*0.85
    if(capture.held)capture.heldValue=average
  }
  if(previous*offset<=0)return
  const observed=Math.min(Math.abs(offset),Math.abs(previous))
  if(observed<minimumTravel)return
  const field=offset>0?'positive':'negative'
  capture[field]=Math.max(capture[field]||0,observed)
}
export function returnedPedal(capture,value,now){
  if(!capture.returned||!Number.isFinite(now)||now<capture.last||now-capture.last>sampleGap||now>capture.deadline||capture.positive&&capture.negative)return null
  const {rest,full}=capture,distance=Math.abs(full-rest)
  if(!valid(rest,0,1)||!valid(full,0,1)||distance<minimumTravel)return null
  if(!valid(value,0,1)||Math.abs(value-rest)>Math.min(0.03,distance*0.07))return null
  if(Math.max(value,capture.high)-Math.min(value,capture.low)>0.016)return null
  if(distance<Math.max(capture.positive||0,capture.negative||0)*0.85)return null
  return {rest,full}
}
const pedalDirectionConflict='踏板向两个方向移动，请取消后重新记录松开位置，或检查共用轴的方向。'
export function pedalTravelIssue(capture,value,now){
  const offset=value-capture.rest,distance=Math.abs(offset)
  if(capture.positive&&capture.negative)return pedalDirectionConflict
  if(distance<minimumTravel)return '行程变化不足 10%，请按到底再确认，或检查轴和按键分配。'
  const peak=offset>0?capture.positive:capture.negative
  if(peak&&distance<peak*0.85)return '本次读数低于刚才踩到的行程。请重新按到底再确认，或取消后重新记录。'
  if(!capture.held||!peak||!valid(value,0,1)||!Number.isFinite(now)||now<capture.last||now-capture.last>sampleGap||now>capture.deadline||Math.max(value,capture.high)-Math.min(value,capture.low)>0.016||peak<distance*0.85)return '行程尚未稳定，请保持踩到底再确认。'
  return ''
}
function resetDiagnostics(){
  diagnostics=null
  if(get('clearMotorTiming'))get('clearMotorTiming').disabled=true
  if(get('applyDamping'))get('applyDamping').hidden=true
  if(get('exportSensors'))get('exportSensors').disabled=true
  if(get('reportNote'))get('reportNote').textContent=''
  if(get('reportIdentity'))get('reportIdentity').checked=false
  if(get('sensorMeters'))get('sensorMeters').hidden=true
  if(get('deadNote'))get('deadNote').textContent=''
  const node=get('diagnostics')
  if(node)node.textContent=pad?'正在采样，请回正并松开踏板。':'连接手柄后开始采样。'
  if(get('captureSensors'))get('captureSensors').disabled=true
  if(get('useDiagnosticCenter'))get('useDiagnosticCenter').disabled=true
  if(get('applyDead'))get('applyDead').disabled=true
  for(const field of pedalFields){
    const button=get('applyDead'+field)
    if(button)button.hidden=true
  }
}
function showSnapshot(){
  const snapshot=get('sensorSnapshot')
  snapshot.textContent=sensorSnapshot?.text||''
  snapshot.hidden=!sensorSnapshot
  get('clearSnapshot').hidden=!sensorSnapshot
  get('exportSnapshot').hidden=!sensorSnapshot
}
function rememberSensors(reason){
  if(!diagnostics||!get('dialog').open||!get('sensorSnapshot'))return
  const report=controllerReport(diagnostics,config,pad)
  let text=`${reason} · ${diagnostics.name} · 接口 ${activeIndex+1}\n${diagnosticSummary(diagnostics).summary}`
  if(report.pedals)text+=`\n分体踏板　${pedalFields.map(field=>{
    const {status,output}=report.pedals.inputs[field]
    const reason={unassigned:'未分配',unavailable:'当前布局缺少该输入',invalid:'信号异常，输出已归零'}[status]
    return `${labels[field]} ${reason||Math.round(output*100)+'%'}`
  }).join('　')}`
  report.captureReason=reason
  sensorSnapshot={text,report}
  showSnapshot()
}
export function windowStats(values,times,now){
  let count=0,minimum=Infinity,maximum=-Infinity,sum=0,oldest=now,newest=0,invalid=0
  for(let index=0;index<times.length;index++){
    if(!times[index]||now-times[index]>2000)continue
    newest=Math.max(newest,times[index])
    const value=values[index]
    if(!Number.isFinite(value)){invalid++;continue}
    count++;sum+=value;oldest=Math.min(oldest,times[index])
    minimum=Math.min(minimum,value);maximum=Math.max(maximum,value)
  }
  const span=now-newest>sampleGap?0:Math.max(0,newest-oldest)
  // Summing the same decimal repeatedly may move the average a few ulps
  // outside even a perfectly still sensor's [minimum, maximum] interval.
  return {count,invalid,mean:count?clamp(sum/count,minimum,maximum):0,minimum,maximum,span,spread:count?maximum-minimum:0,ready:count>=8&&span>=950}
}
const shortSwitchMs=35
export function buttonSample(events,index,value,now){
  const event=events[index]??={down:null,presses:0,releases:0,invalid:0,peak:0,started:0,lastHold:0,shortPresses:0,shortGaps:0}
  if(!valid(value,0,1)){event.invalid++;event.down=null;event.started=0;return event}
  const down=value>=0.5
  event.peak=Math.max(event.peak,value)
  if(event.down===null){event.down=down;event.started=down?now:0;event.edgeAt=null;return event}
  if(down!==event.down){
    if(!down)event.lastHoldPartial=event.edgeAt===null
    const elapsed=now-event.edgeAt
    if(event.edgeAt!==null&&elapsed>0&&elapsed<shortSwitchMs){
      if(down)event.shortGaps++
      else event.shortPresses++
      event.lastShort={down:event.down,spanMs:elapsed}
    }
    event.edgeAt=now
  }
  if(down&&!event.down){event.presses++;event.started=now}
  if(!down&&event.down){event.releases++;event.lastHold=Math.max(0,now-event.started);event.started=0}
  event.down=down
  return event
}
function buttonHold(event,now){
  const holdMs=event.down?Math.max(0,now-event.started):event.lastHold
  const holdPartial=event.down?event.edgeAt===null:!!event.lastHoldPartial
  return {holdMs,holdPartial}
}
export function axisSample(ranges,index,value,now){
  let range=ranges[index]
  if(!valid(value,-1,1)){
    if(range)range.previous=undefined
    return false
  }
  if(!range)range=ranges[index]={min:value,max:value,largestStep:0,spikes:0}
  range.min=Math.min(range.min,value)
  range.max=Math.max(range.max,value)
  if(now>=range.last&&now-range.last<=sampleGap&&Number.isFinite(range.previous)){
    const step=Math.abs(value-range.previous)
    range.largestStep=Math.max(range.largestStep,step)
    if(step>=0.25&&now-range.beforeTime<=80&&Math.abs(value-range.before)<=0.025&&Math.abs(range.previous-range.before)>=0.25){
      range.spikes++
      range.lastSpike={from:range.before,peak:range.previous,to:value,spanMs:now-range.beforeTime}
    }
    range.before=range.previous;range.beforeTime=range.last
  }else range.beforeTime=undefined
  range.previous=value;range.last=now
  return true
}
function recentSamples(stats){
  const samples=[]
  for(let offset=0;offset<stats.times.length;offset++){
    const index=((stats.cursor??0)+offset)%stats.times.length
    if(stats.times[index]>0&&stats.now-stats.times[index]<=2000)samples.push(index)
  }
  if(stats.cursor===undefined)samples.sort((first,second)=>stats.times[first]-stats.times[second])
  return samples
}
function timestampSummary(stats,samples,stamps){
  const ages=[]
  let previous,invalid=0,backwards=0,stale=0
  for(const index of samples){
    const stamp=stamps?.[index],time=stats.times[index]
    if(!Number.isFinite(stamp)||stamp<=0||stamp>time){invalid++;previous=undefined;continue}
    if(stamp<previous)backwards++
    if(stamp>previous){
      if(time-stamp>2000)stale++
      else ages.push(time-stamp)
    }
    previous=stamp
  }
  const span=samples.length>1?stats.times[samples.at(-1)]-stats.times[samples[0]]:0
  const status=backwards?'nonmonotonic':invalid?'unavailable':stale?'stale':span<500?'collecting':ages.length<3?'sparse':'ready'
  ages.sort((first,second)=>first-second)
  const percentile=ratio=>status==='ready'?ages[Math.ceil(ages.length*ratio)-1]:null
  return {source:'Gamepad.timestamp',status,changes:ages.length+stale,invalid,backwards,stale,observedHz:status==='ready'?ages.length*1000/span:null,medianAgeMs:percentile(0.5),p95AgeMs:percentile(0.95)}
}
function reportTiming(stats,samples){
  const times=samples.map(sample=>stats.times[sample])
  const intervals=times.slice(1).map((time,index)=>time-times[index]).sort((first,second)=>first-second)
  const percentile=ratio=>intervals.length?intervals[Math.ceil(intervals.length*ratio)-1]:null
  const spanMs=times.length>1?times.at(-1)-times[0]:0
  const duplicates=intervals.filter(interval=>interval===0).length
  const observedHz=spanMs>=500&&!duplicates?intervals.length*1000/spanMs:null
  const timestamp=timestampSummary(stats,samples,stats.stamps)
  return {source:'browser',windowMs:2000,spanMs,observedHz,timestamp,samples:times.length,duplicates,medianMs:percentile(0.5),p95Ms:percentile(0.95),maximumMs:percentile(1),interruptions:stats.interruptions,interruptionThresholdMs:sampleGap}
}
function clockReliable(timestamp){
  return timestamp.status!=='nonmonotonic'&&timestamp.status!=='stale'
}
function timestampText(title,summary){
  if(summary.status==='ready')return `${title}时间戳更新 ${summary.changes} 次，浏览器观察到约 ${summary.observedHz.toFixed(1)} Hz。首次读到更新时距时间戳中位数 ${summary.medianAgeMs.toFixed(1)} 毫秒，95% 在 ${summary.p95AgeMs.toFixed(1)} 毫秒以内。`
  const details={collecting:'正在采样',sparse:'更新次数不足，请连续转动摇杆或踩放踏板',nonmonotonic:'出现倒退，暂不估算间隔',unavailable:'不可用或与页面计时不一致',stale:'更新时距采样超过两秒，请重新操作并核对浏览器支持情况'}
  return `${title}时间戳${details[summary.status]}。${clockReliable(summary)?'':'已暂停该设备的静置校准建议。'}`
}
function supportsMotor(motor,type){
  try{
    if(type==='pulse')return typeof motor?.pulse==='function'
    if(typeof motor?.playEffect!=='function')return false
    const effects=motor.effects
    return effects?.length?Array.prototype.includes.call(effects,type):type==='dual-rumble'
  }catch{return false}
}
// Some drivers revoke just one of the optional actuator interfaces before
// gamepaddisconnected. Preserve the other interface and normal input polling.
function primaryMotor(controller){try{return controller?.vibrationActuator}catch{return null}}
function secondaryMotors(controller){try{return controller?.hapticActuators}catch{return null}}
function motorList(controller){
  const motors=new Set(),primary=primaryMotor(controller),secondary=secondaryMotors(controller)
  if(primary)motors.add(primary)
  try{
    for(let index=0;index<secondary?.length;index++){
      const motor=secondary[index]
      if(motor)motors.add(motor)
    }
  }catch{}
  return motors
}
function attachedMotor(controller,motor){
  if(!motor||controller?.connected===false)return false
  if(primaryMotor(controller)===motor)return true
  try{return Array.prototype.includes.call(secondaryMotors(controller)??[],motor)}catch{return false}
}
function motorCapabilities(motors){
  const vibration={triggerRumble:false,dualRumble:false,pulse:false,reset:false}
  for(const motor of motors){
    vibration.triggerRumble||=supportsMotor(motor,'trigger-rumble')
    vibration.dualRumble||=supportsMotor(motor,'dual-rumble')
    vibration.pulse||=supportsMotor(motor,'pulse')
    try{vibration.reset||=typeof motor?.reset==='function'}catch{}
  }
  return vibration
}
function reportCapabilities(controller){
  const vibration=motorCapabilities(motorList(controller))
  const layout=padLayout(controller)
  if(!['standard','xr-standard',''].includes(layout.mapping))layout.mapping='custom'
  return {layout,vibration}
}
function measuredHandoff(stats,profile,samples){
  if(stats.pedalsDisconnected)return null
  const source=stats.pedals?.profile??profile
  const layout=stats.pedals?.layout??stats.capabilities?.layout
  if(pedalFields.some(field=>absentInput(source[field],layout)))return null
  const values=field=>{
    const readings=stats.pedals?stats.pedals.values[field]:stats.values[monitored.indexOf(field)]
    if(!readings)return null
    return samples.map(i=>Number.isFinite(readings[i])?calibratedInput(source,field,readings[i]):null)
  }
  return pedalHandoff(samples.map(i=>stats.times[i]),values('throttle'),values('brake'),!!stats.pedals)
}
function combinedBrakeSamples(stats,profile,samples,layout=stats.capabilities?.layout){
  if(!usesHandAxis(profile)||stats.pedalsDisconnected)return null
  const source=stats.pedals?.profile??profile
  if(absentInput(profile.hand,layout)||absentInput(source.brake,stats.pedals?stats.pedals.layout:layout))return null
  const hand=stats.values[monitoredWithHand.indexOf('hand')]
  const brake=stats.pedals?stats.pedals.values.brake:stats.values[monitored.indexOf('brake')]
  if(!hand||!brake)return null
  const result={samples:0,simultaneous:0,latest:null,split:!!stats.pedals}
  for(const index of samples){
    if(!Number.isFinite(hand[index])||!Number.isFinite(brake[index]))continue
    result.samples++
    const handTravel=calibratedInput(profile,'hand',hand[index])
    const pressure=calibratedInput(source,'brake',brake[index])
    if(handTravel<0.03||pressure<0.03)continue
    result.simultaneous++
    result.latest={offsetMs:stats.times[index]-stats.now,brake:pressure,handTravel}
  }
  return result.samples?result:null
}
function absentInput(code,layout){
  if(code!=='-'&&(!layout||!missingInput(code,layout)))return null
  return {status:code==='-'?'unassigned':'unavailable',raw:null,output:null,samples:0,invalid:0}
}
function pedalDiagnostics(profile,field,values,times,now,current,layout,reliable){
  const absent=absentInput(profile[field],layout)
  if(absent)return absent
  const range=profile[field+'Range']
  const reading=windowStats(values,times,now)
  const validSample=Number.isFinite(current)
  const status=!validSample?'invalid':reading.invalid?'recovering':reading.ready?'ready':'sampling'
  return {status,raw:validSample?current:null,output:validSample?calibratedInput(profile,field,current):null,samples:reading.count,invalid:reading.invalid,spanMs:reading.span,spread:reading.count?reading.spread:null,rest:range?.rest??0,full:range?.full??1,...(range?.points?{points:range.points.slice()}:{}),...(field==='hand'&&profile.hand[0]==='b'&&profile.pressureHand?{pressureHand:true}:{}),dead:profile[field+'Dead'],expo:profile[field+'Expo']??1,advice:status==='ready'&&reliable?pedalNoise(reading,profile,field):null}
}
function exportPressed(report,stats,samples){
  if(!stats.pressed)return
  report.pressed={}
  for(const [code,states] of Object.entries(stats.pressed))report.pressed[code]=samples.map(index=>!!states[index])
}
export function controllerReport(stats,profile,controller,includeIdentity=false){
  const {layout,vibration:capabilities}=stats.capabilities??reportCapabilities(controller)
  const vibration={...capabilities,enabled:profile.rumble,strength:profile.strength,leftTriggerGain:profile.leftTriggerGain,rightTriggerGain:profile.rightTriggerGain,throttleMotor:profile.throttleMotor,brakeMotor:profile.brakeMotor}
  for(const [field] of gripDirections)vibration[field]=!!profile[field]
  vibration.steeringGain=profile.steeringGain??1
  vibration.reserveGain=profile.reserveGain??defaults.reserveGain
  vibration.gripBoost=profile.gripBoost??defaults.gripBoost
  for(const [field] of signalGains)vibration[field]=profile[field]??defaults[field]
  for(const [field] of gripChannels)vibration[field]=profile[field]??1
  vibration.driveTriggers={}
  for(const field of pedalFields){
    const side=motorSide(profile,field,layout)
    const enabled=vibration.enabled&&vibration.strength&&vibration.triggerRumble&&!stats.pedals&&!stats.pedalsDisconnected
    vibration.driveTriggers[field]=enabled&&profile[side+'TriggerGain']?side:'off'
  }
  if(stats.motorHistory)vibration.responses=Object.fromEntries(Object.entries(stats.motorHistory).map(([type,counts])=>[type,{...counts}]))
  if(stats.lastMotorCommand)vibration.lastCommand=copyMotorCommand(stats.lastMotorCommand)
  const signals=copyDriveSignals(stats.driveSignals)
  if(signals)vibration.driveSignals=signals
  if(stats.lastMotorTiming)vibration.lastTiming={...stats.lastMotorTiming}
  if(stats.motorTimings&&Object.keys(stats.motorTimings).length)vibration.timingSummary=motorTimingSummary(stats.motorTimings)
  const samples=recentSamples(stats)
  const trace={offsetMs:samples.map(index=>stats.times[index]-stats.now),raw:{},output:{}}
  const report={format:'apex6-pad-diagnostics',version:1,layout,timing:reportTiming(stats,samples),vibration,trace}
  const reliable=!report.timing.duplicates&&clockReliable(report.timing.timestamp)
  const combined=combinedBrakeSamples(stats,profile,samples,layout)
  if(combined)report.combinedBraking=combined
  if(stats.pedalsDisconnected)report.pedalsDisconnected=true
  if(includeIdentity)report.deviceId=stats.name??controller.id
  report.bindings=Object.fromEntries(bindingFields.map(field=>[field,profile[field]]))
  report.debounceMs=profile.debounce
  report.fastWheel=!!(profile.wheelSteer&&profile.fastWheel)
  report.fastStick=!!(!profile.wheelSteer&&profile.fastStick&&profile.steer!=='-')
  exportPressed(report,stats,samples)
  for(const field of switchFields){
    const source=stats.switches?.[field]
    if(!source||profile[field]==='-'||field==='hand'&&usesHandAxis(profile))continue
    const switches=report.switches??={}
    switches[field]=samples.map(index=>Number.isFinite(source[index])?source[index]:null)
  }
  if(stats.drs){
    report.drs={pressAbove:holdPress,releaseAtOrBelow:holdRelease,values:samples.map(index=>Number.isFinite(stats.drs[index])?stats.drs[index]:null)}
  }
  if(stats.turnKeys){
    const keys=report.turnKeys={}
    for(const field of turnButtons){
      keys[field]=samples.map(sample=>{
        const value=stats.turnKeys[field][sample]
        return Number.isFinite(value)?value:null
      })
    }
    keys.simultaneous=samples.reduce((total,unused,index)=>total+Number(keys.turnLeft[index]>0.5&&keys.turnRight[index]>0.5),0)
  }
  if(stats.pedals){
    const {profile:source,values,layout:pedalLayout}=stats.pedals
    const pedals=report.pedals={bindings:{},raw:{},output:{},inputs:{},timestamp:timestampSummary(stats,samples,stats.pedals.stamps)}
    exportPressed(pedals,stats.pedals,samples)
    for(const field of pedalFields){
      pedals.bindings[field]=source[field]
      const current=values[field]?.[samples.at(-1)]
      const input=pedals.inputs[field]=pedalDiagnostics(source,field,values[field],stats.times,stats.now,current,pedalLayout,!report.timing.duplicates&&clockReliable(pedals.timestamp))
      if(input.status==='unassigned'||input.status==='unavailable')continue
      pedals.raw[field]=samples.map(sample=>Number.isFinite(values[field][sample])?values[field][sample]:null)
      pedals.output[field]=pedals.raw[field].map(value=>value===null?null:calibratedInput(source,field,value))
    }
  }
  report.axes=stats.axes.map((value,index)=>{
    const range=stats.ranges[index]
    return {axis:index,current:valid(value,-1,1)?value:null,minimum:range?.min??null,maximum:range?.max??null,invalid:stats.axisInvalid[index]||0,largestStep:range?.largestStep??0,spikes:range?.spikes??0,lastSpike:range?.lastSpike??null}
  })
  report.buttons=stats.buttons.map((event,index)=>{
    const {presses,releases,invalid,peak,down,shortPresses,shortGaps,lastShort}=event
    return {button:index,presses,releases,invalid,peak,down,...buttonHold(event,stats.now),shortPresses,shortGaps,lastShort:lastShort?{...lastShort}:null}
  })
  report.inputs={}
  const pedalRepeat=pedalReturnSummary(profile,stats.pedalReturn)
  if(pedalRepeat&&sensorFields(profile).includes(pedalRepeat.field)&&!absentInput(profile[pedalRepeat.field],layout))report.pedalReturn={...pedalRepeat,source:'primary'}
  for(const [index,field] of sensorFields(profile).entries()){
    const absent=absentInput(profile[field],layout)
    if(absent){report.inputs[field]=absent;continue}
    trace.raw[field]=samples.map(sample=>{
      const value=stats.values[index][sample]
      return Number.isFinite(value)?value:null
    })
    trace.output[field]=trace.raw[field].map(value=>value===null?null:calibratedInput(profile,field,value))
    if(field!=='steer'){
      report.inputs[field]=pedalDiagnostics(profile,field,stats.values[index],stats.times,stats.now,stats.raw[index],layout,reliable)
      continue
    }
    const reading=windowStats(stats.values[index],stats.times,stats.now)
    const current=stats.raw[index],signal=Number.isFinite(current)
    const ready=signal&&reading.ready&&!reading.invalid
    const status=!signal?'invalid':reading.invalid?'recovering':ready?'ready':'sampling'
    const input=report.inputs[field]={status,raw:signal?current:null,output:signal?calibratedInput(profile,field,current):null,samples:reading.count,invalid:reading.invalid,spanMs:reading.span,spread:reading.count?reading.spread:null}
    const noise=ready&&reliable?steeringNoise(reading,profile):null
    input.advice=reliable?steeringOvertravel(reading,profile):null
    Object.assign(input,{low:profile.steerLow,center:profile.center,high:profile.steerHigh,dead:profile.dead,expo:profile.expo,wheelSteer:profile.wheelSteer,wheelTravel:profile.wheelTravel,meanOffset:ready?reading.mean-profile.center:null,restPeakRatio:noise?.peak??null,suggestedDead:noise?.dead??null})
    if(profile.steerPoints)input.steerPoints=profile.steerPoints.slice()
    const commands=trace.output.steer.map(value=>value===null?null:wheelTarget(profile,stats.car,value))
    const reference=reliable?dampingReference(commands,trace.offsetMs):null
    if(reference&&reference.band>(profile.steerDamping||0))report.dampingReference=reference
    const damping=profile.steerDamping?dampingTrace(commands,trace.offsetMs,profile.steerDamping):null
    if(damping){
      input.steerDamping=profile.steerDamping
      trace.dampedSteer=damping.trace
      report.steeringDamping=damping.summary
    }
    const repeat=steeringReturnSummary(profile,stats.steeringReturn)
    if(repeat)report.steeringReturn=repeat
    if(!profile.wheelSteer&&stats.car?.id!==undefined){
      input.vehicleId=stats.car.id
      report.stickReference=stickReference(stats.car)
    }
    if(profile.wheelSteer&&stats.car){
      input.vehicleTravel=steeringTravel(stats.car)
      input.vehicleId=stats.car.id
      trace.targetDegrees=(damping?.trace??commands).map(value=>value===null?null:value*input.vehicleTravel/2)
      const {model:response,comparison}=compareRackResponse(stats.car,trace.targetDegrees,samples.map(i=>stats.times[i]),profile.fastWheel,sampleGap)
      report.steeringComparison=comparison
      trace.rackDegrees=response.trace
      report.steeringResponse={mode:profile.fastWheel?'fast':'smooth',source:'simulation',rmsDegrees:response.rmsDegrees,peakDegrees:response.peakDegrees,steps:response.steps,elapsedMs:response.elapsedMs,limited:response.limited}
    }
  }
  const pedalOutput=(report.pedals??trace).output
  const handoff=!stats.pedalsDisconnected&&pedalHandoff(trace.offsetMs,pedalOutput.throttle,pedalOutput.brake,!!report.pedals)
  if(handoff)report.pedalHandoff=handoff
  return report
}
function buildSensorMeters(){
  const panel=get('sensorMeters')
  const heading=document.createElement('small')
  heading.id='meterSource'
  const legend=document.createElement('small')
  legend.id='wheelTraceLegend';legend.hidden=true
  panel.replaceChildren(heading,legend)
  return sensorFields(config).map(field=>{
    const row=document.createElement('div'),steer=field==='steer'
    row.style.cssText='display:grid;grid-template-columns:3em 1fr 5em;gap:10px;align-items:center'
    row.innerHTML=`<span>${labels[field]}</span><div style="min-width:0"><div style="position:relative;height:7px;background:var(--ice);border-radius:3px;overflow:hidden" aria-hidden="true"><div style="position:absolute;inset:0;background:var(--accent);transform-origin:${steer?'center':'left'}"></div>${steer?'<div style="position:absolute;inset:0 50% 0 auto;width:1px;background:var(--ink)"></div>':''}</div>
      <svg aria-hidden="true" viewBox="0 0 400 36" preserveAspectRatio="none" style="display:block;width:100%;height:36px;margin:4px 0 10px;background:var(--ice)">
      <path stroke="var(--line)" vector-effect="non-scaling-stroke" d="M100 0V36M200 0V36M300 0V36M0 ${steer?18:34}H400"/>
      <path id="trace${field}" stroke="var(--accent)" stroke-linejoin="round" vector-effect="non-scaling-stroke" stroke-width="1.7" fill="none"/>
      ${steer?'<path id="traceWheelTarget" stroke="var(--ink)" stroke-dasharray="4 4" stroke-linejoin="round" vector-effect="non-scaling-stroke" stroke-width="1.5" fill="none"/><path id="traceWheelResponse" stroke="var(--hot)" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-width="1.1" fill="none"/>':''}</svg></div><span id="meter${field}" style="text-align:right;font-variant-numeric:tabular-nums"></span>`
    panel.append(row)
    const bar=row.children[1].firstElementChild.firstElementChild,readout=row.lastElementChild
    return (raw,profile,layout)=>{
      const value=calibratedInput(profile,field,raw)
      const percent=Math.round(value*100)
      const text=!layout?'断开':signalIssue(profile[field],layout,raw)||(steer&&percent?`${percent<0?'左':'右'} ${Math.abs(percent)}%`:`${percent}%`)
      if(readout.textContent===text)return
      readout.textContent=text
      bar.style.transform=steer?`translateX(${percent/4}%) scaleX(${Math.abs(percent)/200})`:`scaleX(${percent/100})`
    }
  })
}
export function sensorTrace(stats,profile,index,values=stats.values[index],car){
  const {times,cursor,now}=stats,field=monitoredWithHand[index]
  if(profile[field]==='-')return ''
  let drawing=false,trace='',damping={}
  for(let offset=0;offset<times.length;offset++){
    const sample=(cursor+offset)%times.length,age=now-times[sample]
    if(!times[sample]||age>2000)continue
    const raw=values[sample]
    if(!Number.isFinite(raw)){drawing=false;damping={};continue}
    const value=calibratedInput(profile,field,raw)
    let position=field==='steer'?wheelTarget(profile,car,value):value
    if(field==='steer'&&car&&profile.steerDamping)position=dampSteering(damping,position,times[sample],profile.steerDamping)
    const height=field==='steer'?18-position*16:34-position*32
    trace+=`${drawing?'L':'M'}${(400-age/5).toFixed(1)} ${height.toFixed(1)}`
    drawing=true
  }
  return trace
}
export function recordSensorFrame(stats,now){
  if(now<stats.now||now-stats.now>sampleGap){
    stats.times.fill(0)
    stats.paint=0
    stats.trace=0
    stats.interrupted=now
    stats.interruptions=(stats.interruptions??0)+1
    for(const event of stats.buttons)event.down=null
  }
  stats.now=now
  stats.times[stats.cursor]=now
  for(let index=0;index<stats.values.length;index++)stats.values[index][stats.cursor]=stats.raw[index]
  stats.cursor=(stats.cursor+1)%stats.times.length
}
function wheelResponseTrace(stats,profile,car){
  const samples=recentSamples(stats),travel=steeringTravel(car)
  const times=samples.map(i=>stats.times[i])
  const targets=samples.map(i=>{
    const raw=stats.values[0][i]
    return Number.isFinite(raw)?wheelTarget(profile,car,calibratedInput(profile,'steer',raw)):null
  })
  const steering=profile.steerDamping?dampingTrace(targets,times,profile.steerDamping).trace:targets
  const degrees=steering.map(target=>target===null?null:target*travel/2)
  const {model,comparison}=compareRackResponse(car,degrees,times,profile.fastWheel,sampleGap)
  let path='',drawing=false
  for(const [i,value] of model.trace.entries()){
    if(value===null){drawing=false;continue}
    const x=400-(stats.now-times[i])/5,y=18-32*value/travel
    path+=(drawing?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)
    drawing=true
  }
  return {path,model,comparison}
}
function samplePressed(stats,controller,code,cursor){
  if(code[0]!=='b')return
  const signals=stats.pressed??={}
  const states=signals[code]??=new Uint8Array(windowSize)
  states[cursor]=buttonPressed(code,controller)
}
export function recordControllerSignals(stats,profile,controller){
  stats.stamps??=new Float64Array(windowSize)
  stats.stamps[stats.cursor]=controller.timestamp
  for(const field of gatedInputs)samplePressed(stats,controller,profile[field],stats.cursor)
  for(const field of switchFields){
    const code=profile[field]
    if(code==='-'||field==='hand'&&usesHandAxis(profile))continue
    const switches=stats.switches??={}
    const source=switches[field]??=new Float64Array(windowSize)
    source[stats.cursor]=rawInput(code,controller)
  }
  if(profile.drs!=='-'){
    stats.drs??=new Float64Array(windowSize)
    const raw=rawInput(profile.drs,controller)
    stats.drs[stats.cursor]=Number.isFinite(raw)?calibratedInput(profile,'drs',raw):NaN
  }
  if(turnButtons.some(field=>profile[field]!=='-')){
    const turnKeys=stats.turnKeys??={turnLeft:new Float64Array(windowSize),turnRight:new Float64Array(windowSize)}
    for(const field of turnButtons)turnKeys[field][stats.cursor]=rawInput(profile[field],controller)
  }
}
function sampleDiagnostics(car){
  if(!pad)return
  const now=performance.now()
  const fields=sensorFields(config)
  const stats=diagnostics??={name:pad.id,motorHistory,motorTimings,axes:[],ranges:[],axisInvalid:[],buttons:[],raw:[],times:new Float64Array(windowSize),values:fields.map(()=>new Float64Array(windowSize)),cursor:0,paint:0,interruptions:0}
  stats.lastMotorCommand=lastMotorCommand
  stats.driveSignals=driveSignals
  stats.lastMotorTiming=lastMotorTiming
  stats.pedalsDisconnected=!!pedalSource&&!pedalSource.pad
  stats.car=car
  recordControllerSignals(stats,config,pad)
  for(const [index,field] of fields.entries()){
    stats.raw[index]=rawInput(config[field])
    if(pedalSource&&pedalFields.includes(field)){
      const {profile,pad:controller,layout}=pedalSource
      const value=rawInput(profile[field],controller)
      if(controller){
        const pedals=stats.pedals??={profile,layout,stamps:new Float64Array(windowSize),values:{throttle:new Float64Array(windowSize),brake:new Float64Array(windowSize)}}
        if(field==='throttle')pedals.stamps[stats.cursor]=controller.timestamp
        samplePressed(pedals,controller,profile[field],stats.cursor)
        pedals.values[field][stats.cursor]=value
      }
      sensorMeters[index](value,profile,controller&&layout)
    }else sensorMeters[index](stats.raw[index],config,activeLayout)
  }
  recordSensorFrame(stats,now)
  stats.axes.length=pad.axes.length
  for(let index=0;index<pad.axes.length;index++){
    const value=pad.axes[index]
    stats.axes[index]=value
    if(!axisSample(stats.ranges,index,value,now))stats.axisInvalid[index]=(stats.axisInvalid[index]||0)+1
  }
  for(let index=0;index<pad.buttons.length;index++)buttonSample(stats.buttons,index,buttonValue(pad.buttons[index]),now)
  if(get('sensorMeters').hidden){
    const source=pedalSource?`主设备转向${usesHandAxis(config)?'和手刹':''}，${pedalSource.pad?'接口 '+(pedalSource.index+1)+' 分体油刹':'分体踏板已断开'}`:'校准后输入'
    get('meterSource').textContent=`${source}　·　最近 2 秒，竖线间隔 0.5 秒`
    get('sensorMeters').hidden=false
  }
  if(!stats.trace||now>=stats.trace){
    stats.trace=now+80
    const legend=get('wheelTraceLegend')
    const enabled=config.wheelSteer&&car&&config.steer!=='-'&&!missingInput(config.steer,activeLayout)
    legend.hidden=!enabled
    if(enabled){
      const {path,model,comparison}=wheelResponseTrace(stats,config,car)
      get('traceWheelResponse').setAttribute('d',path)
      const mode=config.fastWheel?'快速':'平滑'
      const error=model.steps>=8?`当前误差峰值 ${model.peakDegrees.toFixed(1)}°。同一段输入的跟随误差均方根为平滑 ${comparison.smoothRmsDegrees.toFixed(1)}°、快速 ${comparison.fastRmsDegrees.toFixed(1)}°${comparison.fastLimited?'，快速模式受转速限制 '+comparison.fastLimited+' 次':''}。`:''
      const message=`　·　转向实线为设备行程，虚线为${config.steerDamping?'抑抖后':''}座舱目标，上下各 ${steeringTravel(car)/2}°。橙线为模拟转角（${mode}）。${error}不含硬件和显示延迟。`
      if(legend.textContent!==message)legend.textContent=message
    }else get('traceWheelResponse').setAttribute('d','')
    get('traceWheelTarget').setAttribute('d',enabled?sensorTrace(stats,config,0,stats.values[0],car):'')
    for(const [index,field] of fields.entries()){
      const paired=pedalSource&&pedalFields.includes(field)
      const path=paired&&!stats.pedals?'':sensorTrace(stats,paired?stats.pedals.profile:config,index,paired?stats.pedals.values[field]:stats.values[index])
      get('trace'+field).setAttribute('d',path)
    }
  }
  if(now<stats.paint)return
  stats.paint=now+200
  stats.capabilities=reportCapabilities(pad)
  const node=get('diagnostics'),{summary,stable,noise,pedalDead,damping}=diagnosticSummary(stats)
  const damp=get('applyDamping')
  damp.hidden=!damping
  if(damping){
    const title=`采用中段抑抖 ${(100*damping.band).toFixed(1)}%`
    if(damp.textContent!==title)damp.textContent=title
    damp.dataset.value=damping.band
  }
  if(node.textContent!==summary)node.textContent=summary
  get('useDiagnosticCenter').disabled=!stable
  const apply=get('applyDead')
  apply.disabled=!noise||noise.dead<=config.dead
  apply.dataset.value=noise?.dead??''
  for(const field of pedalFields){
    const button=get('applyDead'+field),value=pedalDead[field]
    button.hidden=!!pedalSource||!value
    if(!button.hidden){
      const title=`采用${labels[field]}死区 ${Math.round(value*100)}%`
      if(button.textContent!==title)button.textContent=title
      button.dataset.value=value
    }
  }
  get('captureSensors').disabled=false
  get('exportSensors').disabled=false
  get('clearMotorTiming').disabled=!Object.keys(motorTimings).length
}
export function releaseSignalWarning(profile,field,raw,pressed){
  const code=profile[field]
  if(!pressed||!code?.startsWith('b')||!valid(raw,0,1))return ''
  if(!releasedInput(profile,field,raw,false)||releasedInput(profile,field,raw,true))return ''
  return `${labels[field]} ${code.toUpperCase()} 行程已低于松开阈值，设备仍报告按下。请检查按键松开信号。`
}
function diagnosticSummary(stats){
  const now=stats.now
  const pedalDead={}
  let stable=false,noise=null,damping=null
  const lines=[Array.from(stats.axes,(value,index)=>{
    const range=stats.ranges[index]
    const invalid=stats.axisInvalid[index]
    return `A${index} ${range?range.min.toFixed(3)+'…'+range.max.toFixed(3):'无有效值'} · 当前 ${valid(value,-1,1)?value.toFixed(3):'异常'}${invalid?` · 异常 ${invalid} 次`:''}`
  }).join('　')||'此设备未提供轴']
  for(const [index,range] of stats.ranges.entries()){
    if(!range?.spikes)continue
    const {from,peak,to,spanMs}=range.lastSpike
    lines.push(`A${index} 单帧跳变 ${range.spikes} 次，最近 ${from.toFixed(3)} → ${peak.toFixed(3)} → ${to.toFixed(3)}，用时 ${Math.round(spanMs)} ms。快速操作也会出现此读数，请静置后重新采样。`)
  }
  if(now-stats.interrupted<1500)lines.push('浏览器采样中断，已重新开始静置测量。')
  const samples=recentSamples(stats),timing=reportTiming(stats,samples)
  if(config.steer!=='-'&&!missingInput(config.steer,stats.capabilities.layout)){
    const targets=samples.map(index=>{
      const raw=stats.values[0][index]
      return Number.isFinite(raw)?wheelTarget(config,stats.car,calibratedInput(config,'steer',raw)):null
    })
    const times=samples.map(index=>stats.times[index])
    if(config.steerDamping){
      const {summary}=dampingTrace(targets,times,config.steerDamping)
      if(summary.samples)lines.push(describeDamping(summary))
    }
    const reference=clockReliable(timing.timestamp)?dampingReference(targets,times):null
    if(reference?.band>config.steerDamping){damping=reference;lines.push(describeDampingReference(reference))}
  }
  const pedalTimestamp=stats.pedals&&timestampSummary(stats,samples,stats.pedals.stamps)
  for(const field of [...gatedInputs,...shortcutPriority]){
    const paired=stats.pedals&&pedalFields.includes(field)
    if(stats.pedalsDisconnected&&pedalFields.includes(field))continue
    const profile=paired?stats.pedals.profile:config,controller=paired?pedalSource?.pad:pad
    const code=profile[field]
    if(!controller||code[0]!=='b')continue
    const warning=releaseSignalWarning(profile,field,rawInput(code,controller),buttonPressed(code,controller))
    if(warning)lines.push((paired?'分体':'')+warning)
  }
  if(stats.drs){
    const level=stats.drs[samples.at(-1)]
    const reading=Number.isFinite(level)?`${(level*100).toFixed(1)}%`:'不可用'
    lines.push(`手动 DRS 当前读数 ${reading}，超过 ${holdPress*100}% 按下，回到 ${holdRelease*100}% 或以下松开。`)
  }
  const handoff=measuredHandoff(stats,config,samples)
  if(handoff)lines.push(describePedalHandoff(handoff))
  const combined=combinedBrakeSamples(stats,config,samples)
  if(combined){
    const {latest,simultaneous}=combined
    const pressure=latest?`，最近一次脚刹 ${Math.round(latest.brake*100)}%、手刹 ${Math.round(latest.handTravel*100)}%`:''
    lines.push(`近 2 秒${combined.split?'分体':''}脚刹与模拟手刹校准读数同时达到 3% 的采样有 ${simultaneous} 帧${pressure}。`)
  }
  if(timing.samples>=2){
    const rate=timing.observedHz===null?'':`，约 ${timing.observedHz.toFixed(1)} Hz`
    lines.push(`近 2 秒浏览器采样 ${timing.samples} 次${rate}，间隔中位数 ${timing.medianMs.toFixed(1)} 毫秒，95% 在 ${timing.p95Ms.toFixed(1)} 毫秒以内，最长 ${timing.maximumMs.toFixed(1)} 毫秒。`)
    if(timing.duplicates)lines.push(`其中 ${timing.duplicates} 帧与上一帧的时间相同，已暂停静置校准建议。`)
    lines.push(timestampText('主设备',timing.timestamp))
    if(stats.pedals)lines.push(timestampText('分体踏板',pedalTimestamp))
    lines.push('浏览器可能漏掉帧间更新。上述读数无法测量硬件轮询率或按键到画面的实际延迟。')
  }
  lines.push(...motorTimingLines(motorTimingSummary(stats.motorTimings)))
  lines.push(...driveSignalLines(stats.driveSignals))
  const repeat=steeringReturnSummary(config,stats.steeringReturn)
  if(repeat)lines.push(describeSteeringReturn(repeat))
  const pedalRepeat=pedalReturnSummary(config,stats.pedalReturn)
  if(pedalRepeat)lines.push('主设备'+describePedalReturn(pedalRepeat))
  const command=stats.lastMotorCommand
  if(command){
    const motor=command.type==='pulse'?`单马达 ${motorPercent(command.strength)}`:`握把强 ${motorPercent(command.strongMagnitude)}、弱 ${motorPercent(command.weakMagnitude)}`
    const triggers=command.type==='trigger-rumble'?`，扳机左 ${motorPercent(command.leftTrigger)}、右 ${motorPercent(command.rightTrigger)}`:''
    lines.push(`最近完成的振动请求为${command.source}，${command.duration} 毫秒，${command.recovered?'回退至':''}${motor}${triggers}。`)
    const elapsed=stats.lastMotorTiming
    const difference=motorPlanComparison(command)
    if(difference&&!command.vehicle)lines.push(difference)
    if(elapsed){
      const waiting=command.recovered?`，其中回退前等待 ${elapsed.fallbackWaitMs} 毫秒`:''
      lines.push(`浏览器接口完成耗时 ${elapsed.totalMs} 毫秒${waiting}。耗时可能包含振动时长，无法测量马达启动延迟。`)
    }
  }
  if(stats.pedals){
    const {profile,layout,values}=stats.pedals
    for(const field of pedalFields){
      const current=values[field][(stats.cursor+stats.times.length-1)%stats.times.length]
      const input=pedalDiagnostics(profile,field,values[field],stats.times,now,current,layout,!timing.duplicates&&clockReliable(pedalTimestamp))
      const title=`分体${labels[field]} ${profile[field].toUpperCase()}　`
      const warning={unassigned:'未分配',unavailable:'当前布局缺少该输入',invalid:'信号异常，输出已归零'}[input.status]
      if(warning){lines.push(title+warning);continue}
      const summary=input.status==='recovering'?`近 2 秒无效读数 ${input.invalid} 次`:input.status==='sampling'?'采样中':`峰峰值 ${input.spread.toFixed(3)}`
      lines.push(`${title}原始 ${input.raw.toFixed(3)}　校准后 ${(input.output*100).toFixed(1)}%　${summary}${input.advice?'　'+input.advice:''}`)
    }
    lines.push('主设备读数')
  }
  for(const [index,field] of sensorFields(config).entries()){
    const code=config[field],title=labels[field]
    if(code==='-'){lines.push(`${title} 未分配`);continue}
    if(missingInput(code,stats.capabilities.layout)){lines.push(`${title} 当前布局缺少该输入，请重新分配。`);continue}
    const reading=windowStats(stats.values[index],stats.times,now)
    const sensor=(code[0]==='b'?'B':'A')+code.slice(1)
    const prefix=`${title} ${sensor}　`
    const current=stats.raw[index]
    if(!Number.isFinite(current)){
      lines.push(prefix+'信号异常，输出已归零。请检查接口或重新分配。');continue
    }
    if(reading.invalid){
      lines.push(prefix+`信号已恢复，近 2 秒无效读数 ${reading.invalid} 次。请静置至重新采样完成。`);continue
    }
    if(!reading.ready){lines.push(prefix+'采样中');continue}
    const movement=reading.spread>0.1
    if(movement){lines.push(prefix+'输入变化较大，松开后静置 2 秒');continue}
    const fluctuation=`峰峰值 ${reading.spread.toFixed(3)}`
    if(timing.duplicates||!clockReliable(timing.timestamp)){
      lines.push(`${prefix}原始 ${current.toFixed(3)}　${fluctuation}`)
      continue
    }
    if(field==='steer'){
      const drift=reading.mean-config.center
      const advice=steeringOvertravel(reading,config)
      if(advice){lines.push(prefix+advice);continue}
      if(Math.abs(drift)>0.25||!withinSteeringBand(config,reading.mean,0.25)){lines.push(prefix+'请回正后再测中点');continue}
      stable=stableCenter(reading)
      const outside=!withinSteeringBand(config,reading.minimum,config.dead)||!withinSteeringBand(config,reading.maximum,config.dead)
      const suggestion=!fitsSteeringRange(reading.mean)?'　距离端点不足 0.1，请核对左右行程。':stable&&Math.abs(drift)>0.02?'　回正后可采用诊断中点':outside?'　可增大死区':''
      lines.push(prefix+`中点偏差 ${drift.toFixed(3)}　${fluctuation}　当前偏差 ${(current-config.center).toFixed(3)}${suggestion}`)
      noise=steeringNoise(reading,config)
      if(noise){
        const result=noise.dead>config.dead?`建议将中心死区从 ${Math.round(config.dead*100)}% 调至 ${Math.round(noise.dead*100)}%`:'当前中心死区足够'
        lines.push(`静置最大偏移占单侧行程 ${(noise.peak*100).toFixed(1)}%，${result}。`)
      }else if(reading.span>=1500)lines.push(reading.count<24?'有效样本不足 24 次，暂不建议调整死区。':'请先回正并保持静止，偏移过大时重新校准中点。')
    }else{
      const assessment=pedalNoiseAssessment(reading,config,field)
      if(assessment?.dead)pedalDead[field]=assessment.dead
      const suggestion=assessment?.advice??(reading.spread>0.025?'请静置复测并检查输入。':'')
      lines.push(prefix+fluctuation+`　原始 ${current.toFixed(3)}　校准后 ${(calibratedInput(config,field,current)*100).toFixed(1)}%`+(suggestion?'　'+suggestion:''))
    }
  }
  const activity=[]
  for(const [index,event] of stats.buttons.entries()){
    if(!event||!(event.presses||event.releases||event.invalid||event.down||event.peak>0.015))continue
    let text=`B${index} 按下 ${event.presses} 次 / 松开 ${event.releases} 次 · 峰值 ${event.peak.toFixed(3)}`
    if(event.down||event.releases){
      const {holdMs,holdPartial}=buttonHold(event,now)
      text+=` · ${event.down?'已按住':'最近按住'}${holdPartial?'至少':''} ${Math.round(holdMs)} ms`
    }else if(event.peak>0.015&&event.peak<0.5)text+=' · 未达到 50% 采样阈值'
    if(event.invalid)text+=` · 异常 ${event.invalid} 次`
    if(event.lastShort)text+=` · 短于 ${shortSwitchMs} ms 的按下 ${event.shortPresses} 次 / 松开 ${event.shortGaps} 次`
    activity.push(text)
  }
  lines.push(activity.length?`按键采样：${activity.join('；')}`:'按键采样：尚无按键操作。')
  return {summary:lines.join('\n'),stable,noise,pedalDead,damping}
}
function axisValue(mode,raw){
  if(mode==='b')return clamp(raw)
  return clamp(({p:raw,n:-raw,f:(1+raw)/2,r:(1-raw)/2})[mode]||0)
}
export function axisRaw(mode,position){
  return mode==='n'?-position:mode==='f'?2*position-1:mode==='r'?1-2*position:position
}
function axisThreshold(mode,position){
  return Math.fround(axisRaw(mode,position))
}
function switchPosition(mode,raw){
  if(raw===axisThreshold(mode,buttonRestLimit)||raw===axisRaw(mode,buttonRestLimit))return buttonRestLimit
  if(raw===axisThreshold(mode,holdRelease))return holdRelease
  return axisValue(mode,raw)
}
function axisAtRest(mode,value){
  if(!valid(value,-1,1))return false
  return (mode==='p'||mode==='n'?Math.abs(value):switchPosition(mode,value))<buttonRestLimit
}
function pedalPosition(value,range){
  return range?stableTravel(pedalFraction(value,range)):value
}
function stableTravel(value){
  const tolerance=16*Number.EPSILON
  if(value<=tolerance)return 0
  return Math.abs(value-travelRestLimit)<=tolerance?travelRestLimit:value
}
function pedalThreshold(profile,field,raw,value,exponent){
  if(Math.abs(value-travelRestLimit)>0.00001||raw!==Math.fround(raw))return value
  const dead=profile[field+'Dead'],range=profile[field+'Range']
  const normalized=dead+(1-dead)*travelRestLimit**(1/exponent)
  const position=pedalSensor(normalized,range)
  return raw===axisThreshold(profile[field][0],position)?travelRestLimit:value
}
export function combinedPedals(index,rest,throttle,brake){
  if(!Number.isSafeInteger(index)||index<0||![rest,throttle,brake].every(value=>valid(value,-1,1)))return null
  if((throttle-rest)*(brake-rest)>=0)return null
  const result={}
  for(const [field,end] of [['throttle',throttle],['brake',brake]]){
    const mode=end>rest?'f':'r'
    const range={rest:axisValue(mode,rest),full:axisValue(mode,end)}
    if(range.full-range.rest<minimumTravel)return null
    result[field]=mode+index
    result[field+'Range']=range
  }
  return result
}
export function sharesFullAxis(profile){
  const {throttle,brake}=profile
  return /^[rf]\d+$/.test(throttle)&&/^[rf]\d+$/.test(brake)&&throttle.slice(1)===brake.slice(1)&&!!(profile.throttleRange||profile.brakeRange)
}
export function stablePedalPoint(state,value,now){
  if(!valid(value,-1,1)||!Number.isFinite(now)){
    state.count=0;state.ready=false
    return false
  }
  if(state.count&&now===state.last){
    if(value===state.lastValue)return state.ready
    state.count=0
  }
  state.lastValue=value
  const times=state.times??=[],values=state.values??=[]
  if(!state.count||now<state.last||now-state.last>sampleGap||Math.max(value,state.high)-Math.min(value,state.low)>0.02){
    state.low=value;state.high=value;state.sum=0
    times.length=0;values.length=0
  }
  times.push(now);values.push(value)
  let refreshBounds=false
  while(times.length>4&&now-times[1]>=220){
    times.shift()
    const removed=values.shift()
    state.sum-=removed
    if(removed!==value&&(removed===state.low||removed===state.high))refreshBounds=true
  }
  if(refreshBounds){state.low=Math.min(...values);state.high=Math.max(...values)}
  state.low=Math.min(state.low,value);state.high=Math.max(state.high,value)
  state.last=now;state.count=times.length;state.since=times[0];state.sum+=value
  state.ready=state.count>=4&&now-state.since>=220
  return state.ready
}
function confirmedPoint(state,value,now){
  if(!state.ready||!valid(value,-1,1)||!Number.isFinite(now)||now<state.last||now-state.last>sampleGap||Math.max(value,state.high)-Math.min(value,state.low)>0.02)return null
  return clamp(state.sum/state.count,state.low,state.high)
}
function mappedPedal(field){
  const code=config[field]
  return axisValue(code[0],rawInput(code))
}
const standardButtons=['A','B','X','Y','LB','RB','LT','RT','Back','Start','LS','RS','十字键上','十字键下','十字键左','十字键右']
const axisDirections={a:'',i:'反向',p:'正半轴',n:'负半轴',f:'正向全轴',r:'反向全轴'}
function inputName(controller,code){
  const index=code.slice(1)
  if(code==='a0'&&controller.mapping==='standard')return '左摇杆'
  if(code[0]!=='b')return `A${index}${axisDirections[code[0]]}`
  return controller.mapping==='standard'&&standardButtons[index]||`B${index}`
}
function shortcutAvailable(field){
  const code=config[field]
  return !!pad&&pad.connected!==false&&Number.isFinite(rawInput(code))&&shortcutPriority.find(other=>config[other]===code)===field
}
function shortcutName(field){
  return shortcutAvailable(field)&&!shortcutHeldOnRecovery(field)?inputName(pad,config[field]):null
}
export function resetHint(){
  const reset=hasDrivingPad()&&shortcutName('reset')
  return reset?`R 或 ${reset} 复位`:'R 复位'
}
function garageShortcut(field='mode'){
  const code='b'+menuButtons[field]
  if(Number.isFinite(rawInput(code))&&!bindingFields.some(field=>config[field]===code))return inputName(pad,code)
  const axis=field==='prev'||field==='next'?6:field==='trackPrev'||field==='trackNext'?7:null
  if(axis===null||pad?.mapping==='standard'||!Number.isFinite(pad?.axes?.[axis])||menuAxisAssigned(axis))return null
  const direction=field==='prev'||field==='trackPrev'?'−':'+'
  return `${inputName(pad,'a'+axis)}${direction}`
}
// Mappings can change in place. Compare only the bound controls, never the
// calibration arrays or feedback settings, and rebuild only on a changed code.
const lastBindings=[],occupiedAxes=new Set()
function menuAxisBindings(){
  for(let i=0;i<bindingFields.length;i++){
    if(lastBindings[i]===config[bindingFields[i]])continue
    occupiedAxes.clear()
    for(let j=0;j<bindingFields.length;j++){
      const code=lastBindings[j]=config[bindingFields[j]]
      if(code!=='-'&&code[0]!=='b')occupiedAxes.add(code.slice(1))
    }
    break
  }
  return occupiedAxes
}
function menuAxisAssigned(index){return menuAxisBindings().has(String(index))}
export function menuPadLabels(){
  const connected=hasDrivingPad()
  const names={pause:connected?shortcutName('pause'):null}
  for(const field of menuFields)names[field]=connected?garageShortcut(field):null
  return names
}
export function menuPadHeld(field){
  if(!hasDrivingPad()||!garageShortcut(field))return null
  return previous.menuHeld?.[field]??null
}
function menuHint(actions){
  if(!hasDrivingPad())return ''
  const hints=[]
  for(const [field,label] of actions){
    const name=field in menuButtons?garageShortcut(field):shortcutName(field)
    if(name)hints.push(`${name} ${label}`)
  }
  return hints.join(' · ')
}
export function garagePickerHint(open){
  return menuHint(open?[['prev','上一项'],['next','下一项'],['trackPrev','向前六项'],['trackNext','向后六项'],['pause','确认'],['mode','取消']]:[['pickCar','选车'],['pickTrack','选赛道']])
}
export function orbitPadHint(photographing){
  const actions=[['prev','左转'],['next','右转'],['pickCar','抬高'],['pickTrack','降低'],['trackPrev','缩小'],['trackNext','放大'],['pause','返回'],['mode','返回']]
  if(!photographing)actions.push(['cam','退出细看'])
  return menuHint(actions)
}
export function hasDrivingPad(){
  return !!pad&&pad.connected!==false&&!disconnected&&!suspended
}
export function splitPedalsMissing(){
  return !!pedalSource&&(!pedalSource.pad||pedalSource.pad.connected===false||!!pedalSource.disconnected)
}
export function pauseHint(finished){
  if(!hasDrivingPad())return ''
  const pause=shortcutName('pause'),back=garageShortcut()
  const actions=[]
  if(pause)actions.push(`${pause} ${finished?'重新开始':'继续驾驶'}`)
  if(back)actions.push(`${back} 返回车库`)
  return actions.length?`手柄　${actions.join('　·　')}`:''
}
export function drivingHint(){
  if(!hasDrivingPad())return 'A / D 转向　·　Esc 暂停'
  const pause=shortcutName('pause')??'Esc'
  let steering='A / D 转向'
  if(Number.isFinite(rawInput(config.steer))&&previous.steerReady){
    steering=inputName(pad,config.steer)+'转向'
  }else if(config.turnLeft!==config.turnRight&&turnButtons.every(field=>Number.isFinite(rawInput(config[field]))&&!releaseRequired.has(field))){
    steering=`${inputName(pad,config.turnLeft)} / ${inputName(pad,config.turnRight)} 转向`
  }else if(Number.isFinite(rawInput(config.steer))){
    steering='转向轴请先回正'
  }
  return `${steering}　·　${pause} 暂停`
}
export function padInstructions(detailed=false){
  if(!pad||disconnected||pad.connected===false){
    if(detailed)return (scanNote||'主手柄已断开。')+(pedalSource?'主设备恢复后，请返回车库重新配对分体踏板。':'重新连接后，请核对按键和踏板分配。')
    if(pedalSource)return '主手柄不可用，分体踏板配对已中断。请返回车库重新配对，或使用键盘驾驶。'
    if(selected||pendingDevice||scanNote)return offlineMessage()
    return '标准手柄默认用左摇杆转向，RT 油门，LT 刹车，Start 开始或暂停，暂停时 B 返回车库。'
  }
  const bindings=[]
  const pedals=[]
  let needsMapping=false
  const lostPedals=pedalSource&&(!pedalSource.pad||pedalSource.disconnected||pedalSource.pad.connected===false)
  for(const field of ['steer',...turnButtons,...pedalFields,'hand','cam','reset','pause','heat','shiftUp','shiftDown','drs']){
    const pedal=pedalFields.includes(field)
    const separate=pedal&&pedalSource
    if(!detailed&&pedal&&lostPedals)continue
    const controller=separate?pedalSource.pad:pad
    const code=(separate?pedalSource.profile:config)[field]
    if(detailed&&pedal){
      const layout=separate?pedalSource.layout:activeLayout
      const issue=lostPedals?'':signalIssue(code,layout,rawInput(code,controller))
      let assignment
      if(code==='-')assignment='未分配'
      else if(lostPedals)assignment='不可用'
      else assignment=inputName(controller,code)+(issue==='缺失'?'（设备缺少该输入）':issue?'（读数异常）':'')
      if(code==='-'||issue==='缺失')needsMapping=true
      pedals.push(`${labels[field]} ${assignment}`)
      continue
    }
    if(controller?.connected===false||!Number.isFinite(rawInput(code,controller)))continue
    if(shortcutPriority.includes(field)&&!shortcutAvailable(field))continue
    bindings.push(`${labels[field]} ${separate?'踏板 ':''}${inputName(controller,code)}`)
  }
  const back=garageShortcut()
  if(back)bindings.push(`暂停时返回车库 ${back}`)
  const conditions=garageShortcut('conditions')
  if(conditions)bindings.push(`车库中打开路况与辅助 ${conditions}（计时挑战可选弯道练习）`)
  if(detailed){
    const primary=Number.isInteger(activeIndex)?`主设备（接口 ${activeIndex+1}）`:'主设备'
    const source=!pedalSource?`油门和刹车使用${primary}，未配对分体踏板`:lostPedals?'分体踏板已断开，请返回车库重新配对':`分体踏板（接口 ${pedalSource.index+1}）`
    const buttons=bindings.length?`${pedalSource?primary:'其他按键与轴'}分配为${bindings.join('，')}。`:`${primary}没有其他可用的按键或轴。`
    let help=''
    if(!lostPedals){
      const {throttle,brake}=pedalSource?.profile??config
      if(needsMapping)help=pedalSource?.warning||'请回车库，在手柄设置中选择对应设备并重新分配。'
      else if(inputChannel(throttle)===inputChannel(brake)){
        if(throttle[0]==='b')help='油门和刹车分配到同一按键，请检查踏板设置。'
        else help='油门和刹车共用一根轴。'+(pedalSource?.warning||'')
      }
    }
    return [layoutNotice,`${source}。`,`${pedals.join('，')}。`,help,buttons].filter(Boolean).join('\n')
  }
  const summary=bindings.length?`当前手柄分配为${bindings.join('，')}。`:'当前手柄无可用按键或轴，请在手柄设置中分配。'
  return lostPedals?`分体踏板已断开，请重新配对。${summary}`:summary
}
export function launchHint(){
  if(suspended||disconnected||pad?.connected===false||pedalSource?.disconnected)return '按 W 起步'
  if(!pad)return selected||pendingDevice||scanNote?'按 W 起步':'按 W 或 RT 起步'
  const controller=pedalSource?pedalSource.pad:pad
  const profile=pedalSource?.profile??config
  const code=profile.throttle
  if(!controller||controller.connected===false)return '按 W 起步'
  const raw=rawInput(code,controller)
  if(!Number.isFinite(raw))return '按 W 起步'
  if(releaseRequired.has('throttle')){
    const shared=sharedTravelFields()
    if(shared?.includes('throttle')){
      if(!canReleaseTogether(profile,shared))return '共用输入需重新校准，可按 W 起步'
      if(shared.some(field=>awaitingRelease(field,profile,raw)))return '先松开共用输入，再加油起步'
    }else if(awaitingRelease('throttle',profile,raw))return '先松开油门，再加油起步'
  }
  const name=inputName(controller,code)
  if(code[0]==='b')return `按 W 或 ${pedalSource?'踏板 ':''}${name} 起步`
  return `按 W 或踩油门（${name}）起步`
}
export function calibratedInput(profile,field,raw,linear=false){
  const mode=profile[field][0]
  if(!Number.isFinite(raw)||mode==='-')return 0
  if(field==='steer'){
    if(withinSteeringBand(profile,raw,profile.dead))return 0
    const corrected=steeringFraction(profile,raw)
    return (mode==='i'?-1:1)*Math.sign(corrected)*clamp((Math.abs(corrected)-profile.dead)/(1-profile.dead))**profile.expo
  }
  if(!pedalFields.includes(field)&&!(field==='hand'&&usesHandAxis(profile))){
    if(shortcutPriority.includes(field)){
      if(raw===axisThreshold(mode,0.6))return 0.6
      if(raw===axisThreshold(mode,0.35))return 0.35
    }
    return switchPosition(mode,raw)
  }
  const normalized=pedalPosition(axisValue(mode,raw),profile[field+'Range'])
  const dead=profile[field+'Dead']
  const position=pedalThreshold(profile,field,raw,stableTravel(clamp((normalized-dead)/(1-dead))),1)
  const exponent=profile[field+'Expo']??1
  return linear||exponent===1?position:pedalThreshold(profile,field,raw,stableTravel(position**exponent),exponent)
}
function binding(field){
  return calibratedInput(config,field,rawInput(config[field]))
}
export function axisCandidates(field,axes,values,recovery,now){
  const candidates=[]
  const pedal=field==='throttle'||field==='brake'
  for(let index=0;index<values.length;index++){
    const start=axes[index],value=values[index]
    if(recovery){
      const sample=recovery.get(index)
      if(sample?.baseline){
        if(!valid(start,-1,1)||Math.abs(value-start)>0.04){
          sample.baseline.count=0;sample.baseline.ready=false
          continue
        }
        if(stablePedalPoint(sample.baseline,value,now)){
          axes[index]=confirmedPoint(sample.baseline,value,now)
          recovery.delete(index)
        }
        continue
      }
      if(!valid(start,-1,1)||!valid(value,-1,1)){
        recovery.set(index,{rest:start,tolerance:sample?.tolerance,releaseMode:sample?.releaseMode})
        continue
      }
      if(sample){
        if(now<sample.last||now-sample.last>sampleGap)sample.releasedAt=null
        sample.last=now
        if(sample.releaseMode){
          if(!axisAtRest(sample.releaseMode,value))sample.releasedAt=null
          else{
            sample.releasedAt??=now
            if(now-sample.releasedAt>=35){axes[index]=value;recovery.delete(index)}
          }
        }else if(returnedToRest(sample,value,now,sample.tolerance??0.04))recovery.delete(index)
        continue
      }
    }
    if(!valid(value,-1,1)){axes[index]=undefined;continue}
    if(!valid(start,-1,1)){axes[index]=value;continue}
    const delta=value-start
    const short=Math.abs(delta)<0.38-1e-7
    if(short&&(!monitored.includes(field)||Math.abs(delta)<0.16-1e-7))continue
    let mode
    if(field==='steer'){
      if(Math.abs(start)>0.65)continue
      mode=delta>0?'a':'i'
    }else if(pedal){
      const half=delta>0?'p':'n'
      const halfTravel=axisValue(half,value)-axisValue(half,start)
      const clipped=halfTravel<Math.abs(delta)-0.025
      mode=clipped&&Math.abs(delta)/2>=minimumTravel?(delta>0?'f':'r'):half
    }else if(start<-0.6)mode='f'
    else if(start>0.6)mode='r'
    else mode=delta>0?'p':'n'
    if(field==='drs'&&(!axisAtRest(mode,start)||axisValue(mode,value)<=holdPress))continue
    if(pedal&&Math.abs(axisValue(mode,value)-axisValue(mode,start))<minimumTravel)continue
    const travel=Math.max(0.38,1-Math.sign(delta)*start)
    candidates.push({code:mode+index,index,score:Math.abs(delta)/travel,short})
  }
  return candidates.sort((first,second)=>second.score-first.score)
}
function returnedToRest(sample,value,now,tolerance=0.03){
  if(!Number.isFinite(sample.rest)||!Number.isFinite(value)||Math.abs(value-sample.rest)>tolerance){sample.releasedAt=null;return false}
  sample.releasedAt??=now
  return now-sample.releasedAt>=35
}
function reverseTrigger(state,controller,now){
  const {reversePoints,saveReverse,note,deadline,field}=state
  state.buttons??=Array.from(controller.buttons,buttonValue)
  const candidates=[]
  let earlyPress=false,otherButton=false
  for(const [index,point] of reversePoints.entries()){
    const value=buttonValue(controller.buttons[index])
    if(!valid(value,0,1)){
      if(state.reverseCapture?.index===index){state.finish(null,'扳机信号异常，已保留原分配。');return}
      point.count=0;delete point.rest
      continue
    }
    if(!valid(state.buttons[index],0,1)){
      state.buttons[index]=value
      point.count=0;point.ready=false
      continue
    }
    if(value-state.buttons[index]>=0.16-1e-7)otherButton=true
    if(!state.reverseCapture&&value-state.buttons[index]>0.04&&state.buttons[index]>0.04){
      state.buttons[index]=value
      point.count=0;point.ready=false;delete point.rest
    }
    if(point.rest===undefined){
      const start=state.buttons[index]
      if(!valid(start,0,1)||Math.abs(value-start)>0.04){
        if(start-value>=0.16-1e-7)earlyPress=true
        point.count=0;point.ready=false
        continue
      }
      if(stablePedalPoint(point,value,now))point.rest=confirmedPoint(point,value,now)
    }
    if(point.rest-value>=0.16-1e-7)candidates.push(index)
  }
  const label=labels[field]
  let hint=reversePoints.some(point=>point.rest>=0.16)?`请只将${label}扳机按到底，保持半秒。`:'请松开扳机，等待读数稳定。反向扳机松开时应至少达到 16%。'
  let capture=state.reverseCapture
  if(otherButton&&(capture||candidates.length)){
    state.finish(null,'识别反向扳机时检测到其他按键，请松开后重试。原分配和行程不变。');return
  }
  if(earlyPress){
    state.reverseCapture=null;saveReverse.hidden=true
    note.textContent='扳机在松开位置稳定前已移动。请完全松开并保持半秒，再按到底。'
    return
  }
  if(candidates.some(index=>index!==(capture?.index??candidates[0]))){
    state.finish(null,'多个扳机同时变化，请松开后重新识别。原分配不变。');return
  }
  if(!capture&&candidates.length){
    const index=candidates[0]
    capture=state.reverseCapture={index,rest:reversePoints[index].rest,deadline}
  }
  if(capture){
    const {index,rest}=capture,value=buttonValue(controller.buttons[index])
    if(value>rest+0.04){
      state.finish(null,'扳机已超过起始松开位置，请完全松开后重新识别。原分配和行程不变。')
      return
    }
    samplePedalTravel(capture,value,now)
    const range=returnedPedal(capture,value,now)
    if(capture.positive||now>deadline){state.finish(null,'扳机方向异常或采集超时，原分配不变。');return}
    if(range&&rest-range.full>=0.16-1e-7){
      hint=`反向${label} B${index}，松开 ${(rest*100).toFixed(1)}%，按到底 ${(range.full*100).toFixed(1)}%。请保持松开，核对后保存。`
      saveReverse.hidden=false
    }else{
      saveReverse.hidden=true
      if(capture.held&&rest-capture.heldValue>=0.16-1e-7)hint=`已采到反向${label} B${index}，请完全松开并保持半秒。`
      else if(!candidates.length&&Math.abs(value-rest)<=0.03&&capture.full===undefined)state.reverseCapture=null
      else if(capture.full!==undefined&&!capture.returned&&!candidates.length)hint=`请完全松开 B${index} 并保持半秒。`
      else hint=`请将 B${index} 按到底并保持半秒，读数应比松开时低至少 16 个百分点。`
    }
  }
  if(note.textContent!==hint)note.textContent=hint
}
function identifyShortTrigger(state,controller,now,partial){
  const {buttons,note,finish}=state
  state.pendingButton=null
  const previous=state.shortButton
  state.shortButton=null
  const index=partial[0]??previous?.index
  const value=buttonValue(controller.buttons[index])
  if(!valid(value,0,1))return false
  let sample=previous?.index===index&&now-previous.last<=sampleGap?previous:null
  if(sample?.ready){
    sample.last=now;state.shortButton=sample
    if(returnedToRest(sample,value,now))finish('b'+index)
    return true
  }
  if(!partial.length)return false
  if(!sample||Math.max(sample.high,value)-Math.min(sample.low,value)>0.025)sample={index,value,low:value,high:value,rest:buttons[index],since:now,count:0}
  sample.low=Math.min(sample.low,value);sample.high=Math.max(sample.high,value)
  sample.last=now;sample.count++
  sample.ready=sample.count>=4&&now-sample.since>=320
  state.shortButton=sample
  const hint=sample.ready?`检测到短行程 B${index}，请完全松开扳机以确认。`:`检测到短行程 B${index}，请按到底并保持半秒。`
  if(note.textContent!==hint)note.textContent=hint
  return true
}
export function identifyBinding(state,controller,now){
  if(!Number.isFinite(now)){state.lastSample=NaN;return}
  if(now===state.lastSample)return
  if(state.combined){state.sample(controller,now);return}
  const {axes,buttons,finish,deadline,note}=state
  const field=state.field==='hand'&&state.analogHand?'brake':state.field
  if(now>deadline){finish(null,'识别超时，已保留原分配。');return}
  const interrupted=Number.isNaN(state.lastSample)||now-state.lastSample>sampleGap||now<state.lastSample
  state.lastSample=now
  if(interrupted){
    if(state.reversePoints){
      if(state.reverseCapture){finish(null,'反向扳机采集中断，请松开后重新识别。原分配和行程不变。');return}
      state.reversePoints=state.reversePoints.map(()=>({}))
      reverseTrigger(state,controller,now)
      return
    }
    state.axisHold=null;state.pendingButton=null;state.shortButton=null;state.mixedRestAt=null
    for(const sample of state.axisRecovery?.values()??[]){
      sample.releasedAt=null
      if(sample.baseline)sample.baseline={}
    }
    const mixed=state.mixedInputs??=new Map()
    for(const [index,rest] of axes.entries()){
      if(!turnButtons.includes(field)&&valid(rest,-1,1)&&Math.abs(controller.axes[index]-rest)>0.06)mixed.set('a'+index,rest)
    }
    for(const [index,rest] of buttons.entries()){
      if(field!=='steer'&&valid(rest,0,0.2)&&buttonValue(controller.buttons[index])-rest>0.06)mixed.set('b'+index,rest)
    }
    state.interrupted=true
  }
  if(state.reversePoints){reverseTrigger(state,controller,now);return}
  const recovery=state.axisRecovery??=new Map()
  const candidates=turnButtons.includes(field)?[]:axisCandidates(field,axes,controller.axes,recovery,now)
  const previousAxis=state.axisHold
  state.axisHold=null
  const pedal=field==='throttle'||field==='brake'
  const pressed=[],partial=[]
  if(field!=='steer'&&!state.detectAxis){
    if(pedal)state.buttonRest??=buttons.slice()
    for(let index=0;index<controller.buttons.length;index++){
      const value=buttonValue(controller.buttons[index])
      if(!valid(value,0,1)){
        if(state.shortButton?.index===index||state.pendingButton==='b'+index){
          state.mixedInputs??=new Map()
          state.mixedInputs.set('b'+index,buttons[index])
          state.interrupted=true;state.mixedRestAt=null
        }
        buttons[index]=undefined
        continue
      }
      if(pedal&&!valid(state.buttonRest[index],0,1)){
        if(value>0.2)continue
        state.buttonRest[index]=value
        buttons[index]=value
        continue
      }
      if(pedal&&state.buttonRest[index]-value>=0.16-1e-7){
        state.reverseSuspects??=new Set()
        state.reverseSuspects.add(index)
      }
      if(state.reverseSuspects?.has(index))continue
      if(value<=0.2&&(!valid(buttons[index],0,0.2)||value<buttons[index]))buttons[index]=value
      if(!valid(buttons[index],0,0.2))continue
      const short=state.shortButton
      const holdingShort=short?.index===index&&now-short.last<=sampleGap&&Math.abs(value-short.value)<=0.025
      const pressedNow=field==='drs'?buttons[index]<buttonRestLimit&&value>holdPress:value>=0.6
      if(pressedNow&&!holdingShort)pressed.push('b'+index)
      else if(pedal&&(state.field!=='hand'||state.pressureHand&&state.analogHand)&&value-buttons[index]>=0.16-1e-7)partial.push(index)
    }
  }
  const [leader,second]=candidates
  const buttonCount=pressed.length+partial.length
  if(pedal&&(buttonCount||leader)){
    for(const index of recovery.keys()){
      const rest=axes[index],value=controller.axes[index]
      if(!valid(rest,-1,1)||!valid(value,-1,1)||Math.abs(value-rest)<0.16-1e-7)continue
      state.mixedInputs??=new Map()
      state.mixedInputs.set('a'+index,rest)
    }
  }
  const short=state.shortButton
  const switching=short?.ready&&!leader&&(pressed.some(code=>code!=='b'+short.index)||partial.some(index=>index!==short.index))
  if(state.mixedInputs||switching){
    state.pendingButton=null;state.shortButton=null
    const mixed=state.mixedInputs??=new Map()
    if(switching)mixed.set('b'+short.index,short.rest)
    for(const candidate of candidates)mixed.set('a'+candidate.index,axes[candidate.index])
    for(const code of pressed)mixed.set(code,buttons[Number(code.slice(1))])
    for(const index of partial)mixed.set('b'+index,buttons[index])
    let released=true
    for(const [code,rest] of mixed){
      const value=rawInput(code,controller)
      const distance=code[0]==='b'?value-rest:Math.abs(value-rest)
      if(!Number.isFinite(value)||distance>0.06)released=false
    }
    if(!released)state.mixedRestAt=null
    else{
      state.mixedRestAt??=now
      if(!mixed.size||now-state.mixedRestAt>=35){
        state.mixedInputs=null;state.interrupted=false;state.mixedRestAt=null;note.textContent=state.prompt
      }
      return
    }
    const names=Array.from(mixed.keys(),code=>code.toUpperCase())
    const hint=state.interrupted?`采样中断，请先松开 ${names.join('、')} 后再操作。`:`${names.join('、')} 同时变化，请先全部松开，再单独操作目标输入。若始终联动，请手动分配。`
    if(note.textContent!==hint)note.textContent=hint
    return
  }
  if(buttonCount>1||second&&second.score>=leader.score*0.8){
    state.pendingButton=null;state.shortButton=null
    const names=buttonCount>1
      ?pressed.map(code=>Number(code.slice(1))).concat(partial).sort((first,next)=>first-next).map(index=>'B'+index)
      :candidates.filter(candidate=>candidate.score>=leader.score*0.8).map(candidate=>'A'+candidate.index)
    const instruction=buttonCount<2?'同时变化，请仅操作目标轴':pedal?'同时变化，请仅保留目标按键或扳机':'同时按下，请仅保留目标按键'
    const hint=`${names.join('、')} ${instruction}。若始终联动，请手动分配。`
    if(note.textContent!==hint)note.textContent=hint
    return
  }
  if(!candidates.length&&!pressed.length&&(partial.length||state.shortButton)&&identifyShortTrigger(state,controller,now,partial))return
  state.shortButton=null
  if(pedal&&pressed.length===1&&!candidates.length){
    if(state.pendingButton!==pressed[0]||now-state.lastButtonFrame>sampleGap){
      state.pendingButton=pressed[0];state.buttonSince=now;state.buttonFrames=0
    }
    state.lastButtonFrame=now
    state.buttonFrames++
    if(state.buttonFrames<3||now-state.buttonSince<120)return
  }else state.pendingButton=null
  if(pressed.length&&(!leader||!pedal)){finish(pressed[0]);return}
  if(!leader){
    let hint=state.prompt
    if(state.reverseSuspects?.size){
      const names=Array.from(state.reverseSuspects,index=>'B'+index).join('、')
      hint=`${names} 读数下降，已暂停识别这些按键。请完全松开后重新识别。反向扳机请先开启反向识别。`
    }else if(recovery?.size){
      const paused=Array.from(recovery.keys(),index=>'A'+index).join('、')
      const invalidStart=Array.from(recovery.keys()).some(index=>!valid(axes[index],-1,1))
      const unstable=Array.from(recovery.keys()).some(index=>!valid(controller.axes[index],-1,1))
      if(invalidStart)hint=`${paused} 中有轴在开始识别时信号异常。请恢复信号后重新识别该轴。其余轴仍可操作。`
      else if(field==='steer'){
        const rest=recovery.size===1?`至 ${axes[recovery.keys().next().value].toFixed(3)}`:''
        hint=`${paused} ${unstable?'信号异常':'尚未回正或信号不稳定'}。请先回正${rest}并稍作停留，再向右转动。其余轴仍可操作。`
      }
      else hint=`${paused} ${unstable?'信号异常':'尚未稳定'}。请回到开始识别时的位置并保持半秒。其余轴仍可操作。`
    }
    if(note.textContent!==hint)note.textContent=hint
    return
  }
  const {code,index}=leader,value=controller.axes[index]
  const steady=previousAxis?.code===code&&now-previousAxis.last<=sampleGap&&(!monitored.includes(field)||Math.max(previousAxis.high,value)-Math.min(previousAxis.low,value)<=0.025)
  const shortAxis=leader.short||steady&&previousAxis.short
  const continuing=steady&&previousAxis.short===shortAxis
  const sample=continuing?previousAxis:{code,short:shortAxis,low:value,high:value,since:now,count:0}
  sample.low=Math.min(sample.low,value);sample.high=Math.max(sample.high,value)
  sample.count++;sample.last=now;state.axisHold=sample
  const hint=shortAxis?`检测到 A${index} 短行程，请推到底并保持半秒。`:`检测到 A${index}，请保持当前位置。`
  if(note.textContent!==hint)note.textContent=hint
  if(!monitored.includes(field)){
    if(continuing)finish(code)
  }else if(sample.count>=4&&now-sample.since>=(shortAxis?320:120))finish(code)
}
function buttonPressed(code,controller=pad){
  return code[0]==='b'&&controller?.buttons[Number(code.slice(1))]?.pressed===true
}
function travelReleased(profile,field,position){
  return position<travelRestLimit&&position**(profile[field+'Expo']??1)<travelRestLimit
}
function allowsPressedRest(range){
  return !!range&&(range.rest>=buttonRestLimit||range.rest>range.full)
}
function releasedInput(profile,field,raw,pressed){
  if(!Number.isFinite(raw))return false
  const pedal=pedalFields.includes(field),analog=pedal||field==='hand'&&usesHandAxis(profile)
  if(pressed??buttonPressed(profile[field],pedal&&pedalSource?pedalSource.pad:pad)){
    if(!analog||!allowsPressedRest(profile[field+'Range']))return false
  }
  const value=calibratedInput(profile,field,raw,true)
  return analog?travelReleased(profile,field,value):value<buttonRestLimit
}
function pairReleased(fields,profile,first,second){
  const [left,right]=fields
  if(Number.isFinite(first)&&Number.isFinite(second)){
    if(!releaseRequired.has(left)&&!releaseRequired.has(right))return true
    if(releasedInput(profile,left,first)&&releasedInput(profile,right,second)){
      releaseRequired.delete(left);releaseRequired.delete(right)
      return false
    }
  }
  releaseRequired.add(left);releaseRequired.add(right)
  return false
}
const throttleHand=['throttle','hand'],brakeHand=['brake','hand']
function inputChannel(code){
  if(code==='-')return null
  return code[0]==='b'?code:code.slice(1)
}
function sharedTravelFields(){
  const profile=pedalSource?.profile??config
  const throttle=inputChannel(profile.throttle),brake=inputChannel(profile.brake)
  const hand=pedalSource?null:inputChannel(config.hand)
  if(throttle&&throttle===brake)return hand===throttle?travelFields:pedalFields
  if(hand&&hand===throttle)return throttleHand
  if(hand&&hand===brake)return brakeHand
  return null
}
function sharedTravelGuard(){
  const fields=sharedTravelFields()
  if(!fields)return null
  const profile=pedalSource?.profile??config
  const raw=rawInput(profile[fields[0]],pedalSource?pedalSource.pad:pad)
  if(Number.isFinite(raw)&&!fields.some(field=>releaseRequired.has(field)))return null
  const released=fields.every(field=>releasedInput(profile,field,raw))
  if(fields.includes('hand'))previous.hand=false
  for(const field of fields){
    if(released)releaseRequired.delete(field)
    else releaseRequired.add(field)
  }
  return fields
}
function drivingValue(field,travel){
  const source=field==='throttle'||field==='brake'?pedalSource:null
  const profile=source?.profile??config
  const raw=rawInput(profile[field],source?source.pad:pad)
  if(!Number.isFinite(raw)){releaseRequired.add(field);return 0}
  if(releaseRequired.has(field)){
    if(releasedInput(profile,field,raw))releaseRequired.delete(field)
    return 0
  }
  if(!travel)return calibratedInput(profile,field,raw)
  travel[field]=calibratedInput(profile,field,raw,true)
  const exponent=profile[field+'Expo']
  return exponent===1?travel[field]:pedalThreshold(profile,field,raw,stableTravel(travel[field]**exponent),exponent)
}
function awaitingRelease(field,profile,raw){
  return releaseRequired.has(field)&&Number.isFinite(raw)&&!releasedInput(profile,field,raw)
}
function guardPrimaryInput(field){
  if(!pedalSource||!pedalFields.includes(field))releaseRequired.add(field)
}
function shortcutHeldOnRecovery(field,value=binding(field)){
  if(previous[field]!==undefined)return false
  const code=config[field]
  return value>=buttonRestLimit||buttonPressed(code)
}
function shortcutRecoveryStatus(waiting,warnings){
  for(const field of shortcutPriority){
    if(!shortcutHeldOnRecovery(field))continue
    const code=config[field],warning=releaseSignalWarning(config,field,rawInput(code),buttonPressed(code))
    if(warning)warnings.push(warning)
    else waiting.push(field)
  }
}
function heldControl(field){
  const value=drivingValue(field)
  previous[field]=value>(previous[field]?holdRelease:holdPress)
  return previous[field]
}
function turnKeysReady(){
  if(config.turnLeft==='-'||config.turnRight==='-')return true
  if(pairReleased(turnButtons,config,rawInput(config.turnLeft),rawInput(config.turnRight)))return true
  previous.turnLeft=false;previous.turnRight=false
  return false
}
function resetSteeringGuard(){
  previous.steerReady=false;previous.steerSince=undefined
  previous.damping=undefined
}
function beginControllerTakeover(){
  if(!pad||get('hud')?.hidden!==false&&!get('resume')&&get('photo')?.hidden!==false)return
  previous.takeover={}
}
function settlingController(now){
  const takeover=previous.takeover
  if(!takeover)return false
  if(takeover.last===undefined||now<takeover.last||now-takeover.last>sampleGap)takeover.start=now
  takeover.last=now
  for(const field of gatedInputs)releaseRequired.add(field)
  if(now-takeover.start<35)return true
  previous.takeover=null
  return false
}
function steeringCentered(raw,car,target=wheelTarget(config,car,calibratedInput(config,'steer',raw))){
  const margin=Math.max(travelRestLimit,config.dead)
  if(!withinSteeringBand(config,raw,margin)||Math.abs(target)>=0.1-steeringTolerance)return false
  return !target||raw!==steeringBoundary(config,car,target,0.1)
}
function steeringReady(raw,now,car){
  if(previous.steerReady&&Number.isFinite(raw))return true
  previous.steerReady=false
  const centered=steeringCentered(raw,car)
  if(!centered||now<previous.steerLast||now-previous.steerLast>sampleGap)previous.steerSince=undefined
  if(!centered)return false
  previous.steerLast=now
  previous.steerSince??=now
  previous.steerReady=now-previous.steerSince>=35
  return previous.steerReady
}
function pausedSteeringHint(axisReady,raw,centered){
  if(axisReady||config.steer==='-')return ''
  if(missingInput(config.steer,activeLayout)){
    if(config.turnLeft!=='-'&&config.turnRight!=='-'&&!missingInput(config.turnLeft,activeLayout)&&!missingInput(config.turnRight,activeLayout))return ''
    return '当前手柄缺少转向轴，请重新分配转向输入或用键盘转向。'
  }
  if(!Number.isFinite(raw))return '转向轴读数不可用，信号恢复后请先回正。'
  return centered?'请保持转向轴回正，等待信号稳定。':'请先将转向轴回正。'
}
function releasedBeforePause(){
  const released=new Set(),state=previous.driving
  if(!state)return new Set(['steer',...gatedInputs])
  const steeringCovered=state.steeringCovered||keys.held('turnLeft')||keys.held('turnRight')||keys.turnTap?.applied
  if(steeringCovered||keys.axisTap||state.steer===0)released.add('steer')
  if(steeringCovered||keys.turnTap?.physical||!state.turnLeft)released.add('turnLeft')
  if(steeringCovered||keys.turnTap?.physical||!state.turnRight)released.add('turnRight')
  const profile=pedalSource?.profile??config
  for(const field of pedalFields){
    const covered=state.pedalsCovered||state[field+'Covered']||keys.held(field)
    if(covered||keys.pedalSample?.field===field||travelReleased(profile,field,state[field]))released.add(field)
  }
  if(state.handCovered||keys.held('hand')||keys.handTap?.applied||state.hand<travelRestLimit)released.add('hand')
  return released
}
function pausedInputStatus(reconnecting){
  const waiting=[],messages=[]
  const pairedTurns=config.turnLeft!=='-'&&config.turnRight!=='-'
  const duplicateTurns=pairedTurns&&config.turnLeft===config.turnRight
  if(duplicateTurns)messages.push(`左右转向都分配给了 ${config.turnLeft.toUpperCase()}，按下时会回正。请为左右转向分配不同的按键。`)
  else if(pairedTurns&&turnButtons.some(field=>!Number.isFinite(rawInput(config[field]))))messages.push('一侧转向按键不可用，左右按键转向均已暂停。可用键盘转向。')
  const shared=sharedTravelFields()
  const conflict=shared&&shared.some(field=>releaseRequired.has(field))&&!canReleaseTogether(pedalSource?.profile??config,shared)
  if(conflict&&(!pedalSource||pedalSource.pad)){
    const fields=shared.map(field=>labels[field]).join('、')
    messages.push(`${pedalSource?'分体踏板':'手柄'}的${fields}共用同一输入，当前配置无法同时松开。请重新校准松开位置或分配到独立输入。`)
  }
  for(const source of pedalSource?.pad?[null,pedalSource]:[null]){
    const name=source?'分体踏板':'手柄',profile=source?.profile??config
    const controller=source?.pad??pad,layout=source?.layout??activeLayout
    const missing=[],unavailable=[],stuck=[]
    for(const field of source?pedalFields:gatedInputs){
      if(!source&&pedalSource&&pedalFields.includes(field))continue
      if(duplicateTurns&&turnButtons.includes(field))continue
      const code=profile[field]
      if(code==='-')continue
      if(missingInput(code,layout)){
        if(reconnecting||source||pairedTurns&&turnButtons.includes(field))missing.push(labels[field])
        continue
      }
      const raw=rawInput(code,controller)
      if(!Number.isFinite(raw))unavailable.push(labels[field])
      else if(conflict&&shared.includes(field))continue
      else if(releaseSignalWarning(profile,field,raw,buttonPressed(code,controller)))stuck.push(labels[field])
      else if(awaitingRelease(field,profile,raw))waiting.push(field)
    }
    if(missing.length)messages.push(`${name}缺少${missing.join('、')}对应的输入，请在手柄设置中重新分配。`)
    if(unavailable.length)messages.push(`${name}的${unavailable.join('、')}读数不可用，信号恢复后请先松开。`)
    if(stuck.length)messages.push(`${stuck.join('、')}行程已低于松开阈值，${name}仍报告按下，请检查按键松开信号。`)
  }
  return {waiting,warning:messages.join('')}
}
function guardPausedInputs(car,recovering,steeringRaw,snapshot){
  const released=previous.pauseReleased??=releasedBeforePause()
  const confirmed=snapshot?new Set():null
  const minimum=previous.driving??={}
  const target=wheelTarget(config,car,calibratedInput(config,'steer',steeringRaw))
  const centered=steeringCentered(steeringRaw,car,target)
  if(Number.isFinite(steeringRaw)){
    minimum.steer??=target
    if(centered||target*minimum.steer<0||Math.abs(target)>Math.abs(minimum.steer)+0.1)released.add('steer')
    if(Math.abs(target)<Math.abs(minimum.steer))minimum.steer=target
  }else if(config.steer!=='-')resetSteeringGuard()
  const recenter=Number.isFinite(steeringRaw)&&!centered&&(recovering||released.has('steer')||!previous.steerReady)
  if(recenter)resetSteeringGuard()
  for(const field of gatedInputs){
    const source=pedalFields.includes(field)?pedalSource:null
    const profile=source?.profile??config
    const controller=snapshot?(source?snapshot.pedals:snapshot.primary):(source?source.pad:pad)
    const raw=rawInput(profile[field],controller)
    if(!Number.isFinite(raw)){
      if(profile[field]!=='-')releaseRequired.add(field)
      continue
    }
    const position=calibratedInput(profile,field,raw,true)
    if(pedalFields.includes(field)||field==='hand'&&usesHandAxis(profile)){
      minimum[field]=Math.min(minimum[field]??position,position)
      if(position>minimum[field]+travelRestLimit)releaseRequired.add(field)
    }else if((field==='hand'||turnButtons.includes(field))&&position<=holdRelease){
      released.add(field)
    }
    if(releasedInput(profile,field,raw,buttonPressed(profile[field],controller))){
      released.add(field)
      confirmed?.add(field)
    }
    else{
      if(recovering||released.has(field)||field==='drs'||field==='shiftUp'||field==='shiftDown')releaseRequired.add(field)
    }
  }
  if(confirmed){
    const pairedTurns=config.turnLeft!=='-'&&config.turnRight!=='-'?turnButtons:null
    for(const group of [pairedTurns,sharedTravelFields()]){
      if(!group||group.every(field=>confirmed.has(field)))continue
      for(const field of group)confirmed.delete(field)
    }
    for(const field of confirmed){
      releaseRequired.delete(field)
      if(!pedalFields.includes(field))previous[field]=false
    }
    return
  }
  const resume=get('resume')
  let note=get('pausedInputNotice')
  if(recovering||!resume||get('reconnectStatus')){note?.remove();return}
  const {warning,waiting}=pausedInputStatus(false)
  const steering=pausedSteeringHint(previous.steerReady,steeringRaw,centered)
  if(!steering&&!waiting.length&&!warning){note?.remove();return}
  if(!note){
    note=document.createElement('p');note.id='pausedInputNotice';note.setAttribute('role','status')
    resume.parentElement.before(note)
  }
  const text=steering+warning+(waiting.length?`请先松开${waiting.map(field=>labels[field]).join('、')}，继续驾驶后再操作。`:'')
  if(note.textContent!==text)note.textContent=text
}
function showReconnectStatus(axisReady,connectionLost,car){
  const resume=get('resume')
  if(!resume)return
  let status=get('reconnectStatus')
  if(!status&&!connectionLost&&!recoveringInputs)return
  get('pausedInputNotice')?.remove()
  if(!status){
    status=document.createElement('p')
    status.id='reconnectStatus';status.setAttribute('role','status')
    resume.parentElement.before(status)
  }
  const missing=!pad||disconnected||pad.connected===false
  const title=missing?(pendingDevice||scanNote?'等待手柄输入':'手柄已断开'):pedalSource&&!pedalSource.pad?'分体踏板已断开':'手柄已连接'
  if(connectionLost)status.dataset.disconnect='true'
  if(status.dataset.disconnect&&get('title').textContent!==title)get('title').textContent=title
  const issues=[]
  if(missing){
    if(pendingDevice)issues.push(`接口 ${pendingDevice.index+1}。`)
    issues.push(scanNote?`${scanNote}可用键盘继续驾驶。`:'可重新连接手柄，或用键盘继续驾驶。')
    if(pedalSource)issues.push('主手柄重连后，请返回车库重新配对分体踏板。')
  }
  else if(suspended){
    if(pedalSource&&!pedalSource.pad)issues.push('分体踏板已断开，请返回车库重新配对。')
    issues.push('手柄采样已暂停，请返回游戏窗口确认转向和踏板状态。')
  }
  else{
    const active=devices.find(entry=>entry.key===device&&entry.index===activeIndex)
    if(active)issues.push(`${selected?'当前使用':'自动选择了'} ${active.id||'未命名手柄'}（接口 ${active.index+1}，配置 ${active.slot}）。`)
    if(layoutNotice)issues.push(layoutNotice)
    if(active?.ambiguousProfile)issues.push('无法唯一匹配已保存的配置。请在手柄设置里核对接口、配置编号和实时读数。')
    else if(active&&sameModelConnected(active))issues.push('有多台同名同布局设备，接口可能已交换。请在手柄设置里用「操作选择手柄」确认。')
    const raw=rawInput(config.steer)
    const steering=pausedSteeringHint(axisReady,raw,steeringCentered(raw,car))
    if(steering)issues.push(steering)
    if(pedalSource&&!pedalSource.pad)issues.push(pedalSource.recoveryHint||'分体踏板已断开，请返回车库重新配对。')
    if(pedalSource?.restored)issues.push('原分体踏板已恢复。请确认设备和踏板后继续。')
    const {warning,waiting}=pausedInputStatus(true)
    if(warning)issues.push(warning)
    shortcutRecoveryStatus(waiting,issues)
    if(waiting.length)issues.push(`请先松开${waiting.map(field=>labels[field]).join('、')}。`)
    if(active&&issues.length===1)issues.push('请核对当前手柄，确认后继续驾驶。')
  }
  const message=issues.join('')||'请核对当前手柄，确认后继续驾驶。'
  if(status.textContent!==message)status.textContent=message
}
function offlineMessage(){
  return scanNote||(selected?'等待所选手柄重连。也可在输入设备中改选其他手柄。':'连接手柄后按任意键激活。未被浏览器识别时可用键盘。')
}
function announceInput(){
  const status=get('readingSummary')
  if(suspended||document.hidden){status.textContent='手柄采样已暂停，请返回游戏窗口后再读取。';return}
  if(!pad){status.textContent=offlineMessage();return}
  if(!activeDeviceReady()){status.textContent='设备或布局已变化，请等待实时读数恢复后再读取。';return}
  if(pedalSource)showPedalReading()
  const readings=Object.entries(labels).filter(([field])=>!pedalSource||!pedalFields.includes(field)).map(([field,label])=>{
    const code=config[field],raw=rawInput(code)
    if(code==='-')return field==='drs'?'DRS 自动减阻':`${label}未分配`
    if(missingInput(code,activeLayout))return `${label}当前布局缺少该输入`
    if(!Number.isFinite(raw))return `${label}信号异常`
    const value=Math.round(binding(field)*100)
    if(field==='steer'){
      const direction=value?`转向向${value<0?'左':'右'} ${Math.abs(value)}%`:'转向回正'
      return previous.steerReady?direction:direction+'，请先回正并稍作停留'
    }
    const warning=releaseSignalWarning(config,field,raw,buttonPressed(code))
    if(warning)return warning
    if(awaitingRelease(field,config,raw)||shortcutPriority.includes(field)&&shortcutHeldOnRecovery(field))return `${label} ${value}%，需先松开`
    return `${label} ${value}%`
  })
  status.textContent=`接口 ${pad.index+1}，${readings.join('，')}。${pedalSource?get('pedalReading').textContent:''}`
}
function sameModelConnected(deviceEntry){
  return devices.some(other=>other!==deviceEntry&&other.id===deviceEntry.id&&matchesLayout(deviceEntry.layout,other.pad))
}
function deviceLabel(item){
  const details=devices.some(other=>other!==item&&other.id===item.id)?` · ${layoutName(item.layout)}`:''
  return `${item.id||'未命名手柄'} · 接口 ${item.index+1} · 配置 ${item.slot}${details}`
}
function addWaitingOption(select,message){
  const option=new Option(message,-2)
  option.disabled=true
  select.add(option)
}
function showDevices(){
  const select=get('deviceList')
  const paired=!!(pedalSource&&pad)
  const automatic=new Option(paired?'自动选择（请先解除踏板配对）':'自动选择',-1)
  automatic.disabled=paired
  select.replaceChildren(automatic)
  for(const item of devices)select.add(new Option(deviceLabel(item),item.index))
  if(selected&&!pad)addWaitingOption(select,pendingDevice?'等待所选手柄输入':'等待所选手柄重连')
  select.value=selected?pad?.index??-2:-1
  const active=devices.find(entry=>entry.key===device)
  const label=active?`当前接口 ${active.index+1}，配置 ${active.slot}，${layoutName(activeLayout)}`:offlineMessage()
  select.setAttribute('aria-description',label)
  const hint=get('sameModelHint')
  const uncertain=devices.filter(item=>item.ambiguousProfile).map(item=>item.index+1)
  hint.hidden=!uncertain.length&&!devices.some(sameModelConnected)
  hint.textContent=uncertain.length?`接口 ${uncertain.join('、')} 无法唯一匹配已保存的配置。请核对配置编号和实时读数，必要时导入对应的校准备份。`:'有多台同名同布局设备，浏览器只能按接口区分。重新连接后，请点「操作选择手柄」并操作目标设备，确认配置对应。'
  get('findPad').setAttribute('aria-describedby',hint.hidden?'findNote':'sameModelHint findNote')
  get('findPad').disabled=!devices.length
  get('padOptions').inert=!!deviceSearch
  showPedalSource()
}
function showPedalSource(){
  const select=get('pedalSource')
  if(!select)return
  const note=get('pedalPairingNote')
  if(note){note.textContent='';note.hidden=true}
  get('pedalPairing').hidden=!pad||(!pedalSource&&devices.length<2)
  select.replaceChildren(new Option('使用主设备',-1))
  for(const item of devices){
    if(item.key===device)continue
    select.add(new Option(deviceLabel(item),item.index))
  }
  if(pedalSource&&!pedalSource.pad)addWaitingOption(select,'配对已中断，请重新选择')
  select.value=pedalSource?.pad?pedalSource.index:pedalSource?-2:-1
  const scope=get('pedalScope')
  if(scope){
    scope.hidden=!pedalSource
    let message=''
    if(pedalSource?.pad)message='当前使用分体踏板。下方映射、校准、死区和曲线只影响主设备。要调整分体踏板，请先在「输入设备」中选中踏板。'
    else if(pedalSource&&!pad)message=`${offlineMessage()}请先确认主设备，再重新配对分体踏板。`
    else if(pedalSource){
      const reconnect=devices.length<2?'请先连接踏板并踩放一次，再':'请'
      message=`分体踏板配对已中断。${reconnect}在「分体踏板」中重新选择踏板，或选择「使用主设备」切回主设备油刹。`
    }
    if(scope.textContent!==message)scope.textContent=message
  }
  showPedalReading()
  showTriggerMapping()
}
function showTriggerMapping(){
  get('pulseRequest')?.refresh?.()
  const hint=get('triggerMapping')
  if(!hint)return
  for(const field of pedalFields)get('adjust'+field+'Motor').disabled=!!pedalSource
  if(!config.rumble||!config.strength){
    hint.textContent='当前驾驶振动已关闭。请开启路感振动并将驾驶振动强度调至 0% 以上。'
    return
  }
  if(pedalSource){
    if(!pad)hint.textContent='请先重新连接主设备，再调整扳机反馈。'
    else if(!pedalSource.pad)hint.textContent='分体踏板配对已中断。选择「使用主设备」后可调整油刹扳机反馈。'
    else hint.textContent='使用分体踏板时，主设备仅接收握把路感。可用单侧试振单独检查扳机马达。'
    return
  }
  const mapping=side=>{
    if(!config[side+'TriggerGain'])return '振动比例为 0%'
    const sources=pedalFields.filter(field=>motorSide(config,field,activeLayout)===side).map(field=>labels[field])
    return sources.length?'接收'+sources.join('和'):'无驾驶反馈'
  }
  const guidance=activeLayout?.mapping==='standard'?'使用自定义按键或轴时可手动指定左右马达。':'非标准布局不会自动按 B6、B7 分配扳机，请手动指定左右马达。'
  hint.textContent=`左扳机${mapping('left')}，右扳机${mapping('right')}。${guidance}单侧试振使用驾驶强度和该侧比例。`
}
function showPedalReading(){
  const output=get('pedalReading')
  if(!output)return
  const describe=field=>{
    const {profile,pad:controller}=pedalSource,code=profile[field]
    const raw=rawInput(code,controller)
    const issue=signalIssue(code,pedalSource.layout,raw)
    if(issue)return `${labels[field]} ${code} ${issue}`
    const value=calibratedInput(profile,field,raw)
    const warning=releaseSignalWarning(profile,field,raw,buttonPressed(code,controller))
    const status=warning?'行程已低于松开阈值，但设备仍报告按下':awaitingRelease(field,profile,raw)?'需先松开':`${Math.round(value*100)}%`
    return `${labels[field]} ${code} ${status}`
  }
  const message=!pedalSource?'':!pedalSource.pad?'主设备或踏板的连接或布局已变化。油门和刹车已归零，请重新选择。':`驾驶使用接口 ${pedalSource.index+1} 的${describe('throttle')}、${describe('brake')}。硬件诊断可查看分体踏板的波动，重新校准前请先将踏板选为主设备。${pedalSource.warning}`
  if(output.textContent!==message)output.textContent=message
}
function invalidateInputReading(){
  const summary=get('readingSummary')
  if(summary?.textContent)summary.textContent='设备或踏板来源已变化，请重新点击「读取当前输入」。'
}
export function pairPedals(index){
  const entry=devices.find(item=>item.index===index)
  if(!activeDeviceReady()||deviceSearch||suspended||document.hidden)return false
  const reported=controllerSnapshot()
  if(!matchingSnapshot(reported,device,activeIndex,pad,activeLayout))return false
  if(index!==-1&&(!entry||device===entry.key||!matchingSnapshot(reported,entry.key,index,entry.pad,entry.layout)))return false
  stopMotor()
  if(entry){
    const {key,pad:controller}=entry
    const profile=loadProfile(keyForLayout(key,controller))
    const warning=pedalWarnings(profile,controller)
    pedalSource={primary:device,key,index,id:entry.id,pad:controller,layout:padLayout(controller),profile,warning}
    pedalSource.allowRestore=!!entry.id&&!entry.ambiguousProfile&&!devices.some(other=>other!==entry&&other.id===entry.id)
    pedalSource.primaryPort=activeIndex
    pedalSource.primaryLayout=activeLayout
    selected=device
  }else pedalSource=null
  if(learning?.combined)interruptCalibration('共轴油刹')
  if(learning?.combined||learning?.detectAxis)learning.finish(null,'踏板设备已切换，共轴采集已取消。原分配和行程不变。')
  if(diagnostics)resetDiagnostics()
  keys.pedalSample=null
  keys.pedalActive=null
  keys.pedalConflict=false
  releaseRequired.add('throttle');releaseRequired.add('brake')
  invalidateInputReading()
  if(get('deviceList'))showDevices()
  return true
}
function restorePausedPedals(now){
  const source=pedalSource
  if(!source||source.pad)return
  const {id,index,key,layout,profile}=source
  const cancel=hint=>{source.restSince=undefined;source.recoveryHint=hint}
  if(!config.pedalRecovery||!source.allowRestore||!get('resume')||!get('dialog')?.open||
     !activeDeviceReady()||source.primary!==device||source.primaryPort!==activeIndex||!matchesLayout(source.primaryLayout,pad))return cancel()
  const entry=devices.find(item=>item.index===index&&item.id===id)
  if(entry&&!matchesLayout(layout,entry.pad))return cancel('原接口的分体踏板输入布局已变化，请回车库核对分配和校准，并手动配对。')
  if(!entry||entry.key!==key)return cancel('请将原分体踏板接回接口 '+(index+1)+'，或回车库手动配对。')
  if(entry.ambiguousProfile||devices.some(other=>other!==entry&&other.id===id)){
    source.allowRestore=false
    return cancel('检测到同名设备，请回车库手动配对。')
  }
  const released=pedalFields.every(field=>releasedInput(profile,field,rawInput(profile[field],entry.pad),buttonPressed(profile[field],entry.pad)))
  if(!released)return cancel('已检测到原接口的踏板，请同时松开油门和刹车并保持半秒。')
  if(now<source.restLast||now-source.restLast>100)source.restSince=undefined
  source.restLast=now;source.restSince??=now
  source.recoveryHint='正在确认双踏板松开，请保持半秒。'
  if(now-source.restSince<500)return
  if(pairPedals(index))pedalSource.restored=true
  else cancel()
}
function checkPedals(){
  if(!pedalSource?.pad)return
  const {key,index,layout,disconnected}=pedalSource
  const connected=devices.find(entry=>entry.key===key&&entry.index===index)
  if(!disconnected&&!disconnectedSincePoll(pedalSource.pad)&&connected&&samePort(connected,pedalSource.pad)&&matchesLayout(layout,connected.pad)){
    pedalSource.pad=connected.pad
    return
  }
  rememberSensors('踏板断开前')
  pedalSource.restored=false
  pedalSource.restSince=undefined
  pedalSource.pad=null
  invalidateInputReading()
  releaseInput();showPedalSource()
  return true
}
function searchTravelRange(profile,field){
  return profile[field+'Range']??(profile[field+'Dead']>0?{rest:0,full:1}:null)
}
function deviceSearchAxes(profile){
  const calibration=new Map()
  for(const field of travelFields){
    const code=profile[field],range=searchTravelRange(profile,field)
    if(!range||!code||!/[pnfr]/.test(code[0])||field==='hand'&&!usesHandAxis(profile))continue
    const index=Number(code.slice(1)),mode=code[0]
    const rest=axisRaw(mode,range.rest),travel=axisRaw(mode,range.full)-rest,span=Math.abs(travel)
    if(!(span>=minimumTravel))continue
    const previous=calibration.get(index)
    if(previous===null||previous&&Math.abs(previous.rest-rest)>1e-6){
      calibration.set(index,null)
      continue
    }
    const axis=previous??{rest,tolerance:0.04,profile,fields:[]}
    axis.fields.push(field)
    axis[Math.sign(travel)]=Math.min(0.16,span*0.7)
    axis.tolerance=Math.min(axis.tolerance,span*0.08)
    calibration.set(index,axis)
  }
  return calibration
}
function searchAxisOrigin(axis,value){
  if(!axis)return value
  if(!valid(value,-1,1))return
  if(!axis[Math.sign(value-axis.rest)]&&Math.abs(value-axis.rest)>axis.tolerance)return
  if(axis.fields.every(field=>calibratedInput(axis.profile,field,value,true)<travelRestLimit))return axis.rest
}
function searchAxisReleased(sample,axis,value,time){
  const origin=searchAxisOrigin(axis,value)
  return returnedToRest(sample,origin,time,axis?.tolerance??0.04)
}
function searchTriggerHeld(button,range,value){
  return !!range&&(!(value<travelRestLimit)||button?.pressed===true&&!allowsPressedRest(range))
}
function mirrorsSearchTrigger(start,value,buttons,origins){
  return origins.some((origin,index)=>{
    const current=buttonValue(buttons[index])
    if(!valid(current,0,1)||Math.abs(current-origin)<0.075)return false
    return ['p','n','f','r'].some(mode=>Math.abs(axisRaw(mode,origin)-start)<=0.004&&Math.abs(axisRaw(mode,current)-value)<=0.004)
  })
}
export function searchByControl(entries,now,announce,profileFor){
  const deadline=now+12000
  const pads=entries.map(({key,index,pad})=>{
    const profile={brakeDead:0,throttleDead:0,handDead:0,...profileFor?.(key,pad)},ranges=[],fields=[]
    for(const field of usesHandAxis(profile)?travelFields:pedalFields){
      const range=searchTravelRange(profile,field)
      if(!range||profile[field]?.[0]!=='b')continue
      const button=Number(profile[field].slice(1))
      if(fields[button])continue
      ranges[button]=range
      fields[button]=field
    }
    const readButton=(button,index)=>{
      const value=buttonValue(button)
      if(!valid(value,0,1))return
      const field=fields[index]
      return field?calibratedInput(profile,field,value,true):value
    }
    const heldTriggers=new Map()
    const rest=Array.from(pad.buttons,(button,index)=>{
      const value=readButton(button,index)
      if(searchTriggerHeld(button,ranges[index],value))heldTriggers.set(index,{rest:0})
      return value<=0.2?value:undefined
    })
    const calibration=deviceSearchAxes(profile)
    const recoveringAxes=new Map()
    const axes=Array.from(pad.axes,(value,index)=>{
      const axis=calibration.get(index)
      const origin=searchAxisOrigin(axis,value)
      if(axis&&origin===undefined){
        recoveringAxes.set(index,{rest:axis.rest})
        return axis.rest
      }
      return origin
    })
    const origins=ranges.map((range,index)=>buttonValue(pad.buttons[index]))
    return {key,index,layout:padLayout(pad),rest,readButton,ranges,axes,calibration,origins,heldTriggers,recoveringAxes}
  })
  let lastControl,lastTime,returning,releaseHint
  return (current,time)=>{
    if(!Number.isFinite(time)){lastControl=null;returning=null;lastTime=undefined;return}
    if(time>=deadline)return {message:'查找超时，未更改所选手柄。'}
    if(current.length!==pads.length||current.some(({key,index,pad},position)=>{
      const saved=pads[position]
      return saved.key!==key||saved.index!==index||!matchesLayout(saved.layout,pad)
    }))return {message:'设备或布局已变化，请重新查找。'}
    if(time===lastTime)return
    if(time<lastTime||time-lastTime>sampleGap){
      if(returning)announce?.('采样中断，请重新操作目标手柄。')
      lastControl=null;returning=null
    }
    const conflict={message:'多只手柄同时响应，请松开按键并回正后重新查找。'}
    let candidate,control,waitingFor
    for(const [position,entry] of current.entries()){
      const {rest,axes,readButton,ranges,calibration,origins,heldTriggers,recoveringAxes}=pads[position]
      let waiting=heldTriggers.size>0
      for(let index=0;index<entry.pad.buttons.length;index++){
        const button=entry.pad.buttons[index],value=readButton(button,index)
        if(value===undefined){
          if(returning?.trigger&&returning.position===position&&returning.index===index)return {message:'扳机信号异常，请松开后重新查找。'}
          rest[index]=undefined
          if(!ranges[index])continue
          heldTriggers.set(index,{rest:0})
          waiting=true
        }
        const held=heldTriggers.get(index)
        if(held){
          if(!(time>=lastTime&&time-lastTime<=sampleGap))held.releasedAt=null
          const active=searchTriggerHeld(button,ranges[index],value)
          if(returnedToRest(held,active?undefined:value,time,travelRestLimit)){
            heldTriggers.delete(index)
            origins[index]=buttonValue(button)
          }
          else{
            if(value===undefined)waitingFor??=`接口 ${entry.index+1} 的 B${index} 扳机信号异常，请检查连接。`
            else if(active&&value<travelRestLimit)waitingFor??=`接口 ${entry.index+1} 的 B${index} 扳机行程已归零，但设备仍报告按下。请检查松开信号。`
            else if(value>=travelRestLimit)waitingFor??=`接口 ${entry.index+1} 的 B${index} 扳机尚未松开。请先完全松开，再操作目标设备。`
            else waitingFor??=releaseHint
            continue
          }
        }
        if(value<=0.2)rest[index]=Math.min(rest[index]??1,value)
        if(rest[index]===undefined||value-rest[index]<0.16-1e-7)continue
        if(candidate&&candidate!==entry)return conflict
        candidate=entry
        if(value>=0.7&&!ranges[index])control='B'+index
        else if(!control)control={position,index,trigger:true,rest:ranges[index]?0:rest[index],value}
      }
      for(const [index,start] of axes.entries()){
        const value=entry.pad.axes[index],axis=calibration.get(index)
        if(waiting&&!axis){axes[index]=value;continue}
        if(!valid(value,-1,1)){
          if(!returning?.trigger&&returning?.position===position&&returning.index===index)return {message:'轴信号异常，请回正后重新查找。'}
          if(valid(start,-1,1))recoveringAxes.set(index,{rest:start})
          continue
        }
        if(!valid(start,-1,1)){
          axes[index]=searchAxisOrigin(axis,value)
          continue
        }
        const recovery=recoveringAxes.get(index)
        if(recovery){
          if(!(time>=lastTime&&time-lastTime<=sampleGap))recovery.releasedAt=null
          if(searchAxisReleased(recovery,axis,value,time))recoveringAxes.delete(index)
          continue
        }
        const movement=value-start,direction=Math.sign(movement)
        if(Math.abs(movement)<(axis?.[direction]??0.16)||candidate===entry&&(typeof control==='string'||control.trigger))continue
        if(axis?.[direction]&&!axis.fields.some(field=>calibratedInput(axis.profile,field,value,true)>=0.16-1e-7))continue
        if(!axis&&mirrorsSearchTrigger(start,value,entry.pad.buttons,origins))continue
        if(candidate&&candidate!==entry)return conflict
        candidate=entry
        control={position,index,direction,rest:start}
      }
    }
    lastTime=time
    if(returning){
      const {position,index}=returning,entry=current[position]
      if(candidate&&candidate!==entry)return conflict
      if(returning.trigger){
        const button=entry.pad.buttons[index],value=pads[position].readButton(button,index)
        const held=searchTriggerHeld(button,pads[position].ranges[index],value)
        if(returnedToRest(returning,held?undefined:value,time))return {candidate:entry,message:`已选中接口 ${entry.index+1} · 配置 ${entry.slot}，B${index} 已松开。`}
        return
      }
      if(searchAxisReleased(returning,pads[position].calibration.get(index),entry.pad.axes[index],time))return {candidate:entry,message:`已选中接口 ${entry.index+1} · 配置 ${entry.slot}，A${index} 已回正。`}
      return
    }
    if(!candidate){
      if(waitingFor!==releaseHint){
        releaseHint=waitingFor
        announce?.(waitingFor??'扳机已松开。请操作目标手柄。')
      }
      lastControl=null
      return
    }
    const button=typeof control==='string'
    const name=button?control:control.trigger?'T'+control.index:`A${control.index}:${control.direction}`
    const key=`${candidate.index}:${name}`
    if(lastControl?.key!==key||control.trigger&&Math.abs(lastControl.value-control.value)>0.025)lastControl={key,since:time,count:0,value:control.value}
    lastControl.count++
    if(button&&lastControl.count>=2)return {candidate,message:`已选中接口 ${candidate.index+1} · 配置 ${candidate.slot}，请松开 ${control}。`}
    if(!button&&lastControl.count>=4&&time-lastControl.since>=(control.trigger?320:160)){
      returning=control
      const action=control.trigger?`请完全松开 B${control.index} 扳机。`:`请将 A${control.index} 轴回到起始位置。`
      announce?.(`检测到接口 ${candidate.index+1}，${action}`)
    }
  }
}
function endDeviceSearch(message){
  deviceSearch=null
  const find=get('findPad')
  if(!find)return
  find.textContent='操作选择手柄';find.setAttribute('aria-pressed','false')
  get('padOptions').inert=false
  get('findNote').textContent=message
}
function learnedAxisConflict(profile,field,code,range){
  if(profile[field]===code&&!range)return ''
  const button=code[0]==='b'
  const shared=other=>profile[other]!=='-'&&(profile[other][0]==='b')===button&&profile[other].slice(1)===code.slice(1)
  const candidate={...profile,[field]:code,[field+'Range']:range}
  const analog=usesHandAxis(candidate)
  if(field==='drs'&&shared('steer'))return '该轴已用于转向。'
  if(field==='steer'&&shared('drs'))return '该轴已用于按住 DRS。'
  for(const action of ['pause','reset',...turnButtons]){
    if(field!=='drs'&&field!==action)continue
    const other=field==='drs'?action:'drs'
    if(!shared(other))continue
    if(button)return `该按键已用于${labels[other]}。`
    const overlap=pedalOverlap(candidate,[field,other])
    if(overlap)return overlap
  }
  if(field==='steer'){
    const pedal=(analog?travelFields:pedalFields).find(other=>(!pedalSource||!pedalFields.includes(other))&&shared(other))
    return pedal?`该轴已用于${labels[pedal]}。`:''
  }
  if(field!=='drs'&&!travelFields.includes(field))return ''
  if(shared('steer')&&(pedalFields.includes(field)||field==='hand'&&analog))return '该轴已用于转向。'
  for(const other of [...travelFields,'drs']){
    if(field===other||!shared(other))continue
    if(pedalSource&&pedalFields.includes(field)!==pedalFields.includes(other))continue
    if(button)return `该按键已用于${labels[other]}。`
    const overlap=pedalOverlap(candidate,[field,other])
    if(overlap)return overlap
  }
  return ''
}
function travelInterval(profile,fields,released){
  let minimum=profile[fields[0]][0]==='b'?0:-1,maximum=1
  for(const field of fields){
    const mode=profile[field][0]
    const digital=!pedalFields.includes(field)&&!(field==='hand'&&usesHandAxis(profile))
    const range=digital?undefined:profile[field+'Range']
    const {rest,full}=range??{rest:0,full:1}
    const dead=digital?0:profile[field+'Dead']??0
    const active=digital?(shortcutPriority.includes(field)?0.35:holdRelease):0.01**(1/(profile[field+'Expo']??1))
    const onset=released?(digital?buttonRestLimit:travelRestLimit):active
    const threshold=pedalSensor(dead+onset*(1-dead),range)
    const axis=mode==='b'||mode==='p'?threshold:mode==='n'?-threshold:mode==='f'?2*threshold-1:1-2*threshold
    const increasing=(full>rest)===(mode==='b'||mode==='p'||mode==='f')
    if(increasing!==released)minimum=Math.max(minimum,axis)
    else maximum=Math.min(maximum,axis)
  }
  return maximum>minimum?(maximum+minimum)/2:null
}
export function canReleaseTogether(profile,fields){
  const candidate=travelInterval(profile,fields,true)
  if(candidate===null)return false
  const calibration={throttleDead:0,brakeDead:0,handDead:0,...profile}
  return fields.every(field=>releasedInput(calibration,field,candidate,false))
}
export function releaseWarnings(profile,splitPedals=false){
  if(splitPedals)return []
  const groups=new Map()
  for(const field of travelFields){
    const code=profile[field]
    if(!code||code==='-')continue
    const key=inputChannel(code)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(field)
  }
  for(const [key,fields] of groups){
    if(fields.length<2||canReleaseTogether(profile,fields))continue
    const channel=key.startsWith('b')?key.toUpperCase():'A'+key
    return [`${channel} 上的${fields.map(field=>labels[field]).join('、')}无法同时松开，连接后会一直锁定。请核对方向，重新校准松开位置或分配到独立输入。`]
  }
  return []
}
function pedalOverlap(profile,fields=pedalFields){
  const value=travelInterval(profile,fields,false)
  if(value===null)return null
  const output=field=>Math.round(calibratedInput({...profile,[field+'Dead']:profile[field+'Dead']??0},field,value)*100)
  return `读数 ${value.toFixed(3)} 时${fields.map(field=>`${labels[field]} ${output(field)}%`).join('、')} 同时生效，请核对半轴方向与校准行程。`
}
function auxiliaryOverlap(profile,field){
  if(!/^[pnfr]/.test(profile[field]))return ''
  const warnings=[]
  for(const other of [...travelFields,'drs']){
    if(field===other||pedalFields.includes(field)&&pedalFields.includes(other))continue
    if(pedalSource&&pedalFields.includes(field)!==pedalFields.includes(other))continue
    if(!/^[pnfr]/.test(profile[other])||profile[other].slice(1)!==profile[field].slice(1))continue
    const conflict=pedalOverlap(profile,[field,other])
    if(conflict)warnings.push(conflict)
  }
  return warnings.join(' ')
}
export function pedalWarnings(profile,controller){
  const layout=padLayout(controller)
  const missing=pedalFields.filter(field=>profile[field]==='-'||missingInput(profile[field],layout))
  if(missing.length)return `请先在「输入设备」中选中踏板并分配${missing.map(field=>labels[field]).join('、')}。`
  const {throttle,brake}=profile
  if(inputChannel(throttle)!==inputChannel(brake))return ''
  const conflict=throttle[0]==='b'?'油门和刹车分配到同一按键，请检查踏板设置。':pedalOverlap(profile)||''
  return releaseWarnings({...profile,hand:'-'}).join('')+conflict
}
export function paddleWarning(profile){
  const up=mappingCode('shiftUp',profile.shiftUp),down=mappingCode('shiftDown',profile.shiftDown)
  if(!up||!down||up==='-'||inputChannel(up)!==inputChannel(down))return ''
  const name=(up[0]==='b'?'B':'A')+up.slice(1)
  if(up===down)return `升挡和降挡拨片都分配到 ${name} 的同一输入，按下时换挡请求会互相取消。请分开分配。`
  if(!canReleaseTogether(profile,['shiftUp','shiftDown']))return `升挡和降挡拨片共用 ${name} 且无法同时松开。请改用独立输入或回中式轴的正、负半轴。`
  return ''
}
export function mappingWarnings(profile,controller,splitPedals=false){
  const warnings=[],sources=new Map()
  for(const [field,title] of Object.entries(labels)){
    const code=profile[field]
    if(!code||code==='-')continue
    const button=code[0]==='b',index=Number(code.slice(1)),name=(button?'B':'A')+index
    if(splitPedals&&pedalFields.includes(field)){
      if(button&&shortcuts[index])warnings.push(`主设备的${title}分配仍占用 ${name}，已停用「${shortcuts[index]}」快捷键。`)
      continue
    }
    if(index>=(button?controller.buttons:controller.axes).length){warnings.push(`${title}的 ${name} 当前不可用。`);continue}
    if(button&&shortcuts[index])warnings.push(`${title}使用 ${name}，已停用「${shortcuts[index]}」快捷键。`)
    if(!sources.has(name))sources.set(name,[])
    sources.get(name).push({mode:code[0],title,field})
  }
  for(const [name,bindings] of sources){
    if(bindings.length<2)continue
    if(bindings.some(item=>item.field==='shiftUp')&&bindings.some(item=>item.field==='shiftDown')){
      const warning=paddleWarning(profile)
      if(warning){
        warnings.push(warning)
        if(bindings.length===2)continue
      }
    }
    const modes=bindings.map(item=>item.mode).sort().join('')
    if(name[0]==='B'){
      const analog=usesHandAxis(profile)?travelFields:pedalFields
      const reversed=bindings.find(({field})=>{
        const range=profile[field+'Range']
        return analog.includes(field)&&range&&range.rest>range.full
      })
      const digital=bindings.filter(({field})=>!analog.includes(field))
      if(reversed&&digital.length){
        const actions=digital.map(item=>item.title).join('、')
        warnings.push(`${name} 的反向${reversed.title}松开时读数较高。${actions}按原始按键值响应，可能在松开时触发或一直等待松开，请分配到其他按键。`)
      }
    }
    if(name[0]==='A'){
      const travel=bindings.filter(item=>travelFields.includes(item.field)||item.field==='drs')
      for(let first=0;first<travel.length;first++)for(let second=first+1;second<travel.length;second++){
        const pair=[travel[first].field,travel[second].field]
        const conflict=pedalOverlap(profile,pair)
        if(conflict)warnings.push(`${name} 同时控制${pair.map(field=>labels[field]).join('、')}。${conflict}`)
      }
      if(bindings.length===travel.length)continue
    }
    if(modes==='np')continue
    for(const mode of new Set(modes)){
      const duplicate=shortcutPriority.filter(field=>bindings.some(item=>item.mode===mode&&item.field===field))
      if(duplicate.length<2)continue
      warnings.push(`${name} 重复分配给${duplicate.map(field=>labels[field]).join('、')}，同时触发时仅执行${labels[duplicate[0]]}。`)
    }
    if(new Set(modes).size===1&&bindings.every(item=>shortcutPriority.includes(item.field)))continue
    warnings.push(`${name} 同时控制${bindings.map(item=>item.title).join('、')}，请确认是否需要联动。`)
  }
  return warnings
}
export function shortcutEdge(state,field,down,now,delay){
  const wasDown=state[field]
  state[field]=down
  if(!down||wasDown!==false)return false
  if(!delay)return true
  const key=field+'Next'
  if(now<state[key])return false
  state[key]=now+delay
  return true
}
function controllerSnapshot(mode='shared'){
  if(mode==='shared'&&activeInputPoll?.pads)return activeInputPoll.pads
  let pads
  try{
    const list=globalThis.navigator?.getGamepads?.()
    pads=Array.isArray(list)?list:Array.from(list||[])
  }catch(error){
    // Only the main scan owns device recovery and the access-error message.
    pads=[]
    if(mode==='scan')throw error
  }finally{
    if(activeInputPoll)activeInputPoll.pads=pads
  }
  return pads
}
function matchingSnapshot(reported,key,index,current,layout){
  if(!current||current.connected===false||current.index!==index||!matchesLayout(layout,current))return null
  const entry=devices.find(item=>item.key===key&&item.index===index)
  if(!entry||entry.id!==current.id)return null
  const controller=reported.find(item=>item?.index===index)
  if(!controller||controller.connected===false||controller.id!==entry.id||unpluggedPorts.get(index)===controller)return null
  return matchesLayout(layout,controller)?controller:null
}
function syncShortcutRelease(controller){
  for(const field of ['pause','reset']){
    const code=config[field]
    if(code!=='-'&&!releasedInput(config,field,rawInput(code,controller),buttonPressed(code,controller)))continue
    previous[field]=false
    previous[field+'Active']=false
    if(field==='pause')previous.pauseRecovering=false
  }
}
function paddleSnapshot(){
  if(config.shiftUp==='-'&&config.shiftDown==='-'&&!previous.pauseActive&&!previous.resetActive)return null
  if(recoveringInputs||previous.takeover||!activeDeviceReady())return null
  return matchingSnapshot(controllerSnapshot(),device,activeIndex,pad,activeLayout)
}
function samplePaddle(field,controller){
  if(config[field]==='-'){
    previous[field]=false
    return false
  }
  const raw=rawInput(config[field],controller)
  if(!Number.isFinite(raw)){
    previous[field]=false
    releaseRequired.add(field)
    if(keys.paddles.length)keys.paddles=keys.paddles.filter(entry=>{
      if(entry.physical!==field)return true
      entry.physical=null
      return !!entry.contacts
    })
    return false
  }
  if(releaseRequired.has(field)||previous[field]){
    const released=releasedInput(config,field,raw,buttonPressed(config[field],controller))
    if(released)releaseRequired.delete(field)
    previous[field]=!released&&!releaseRequired.has(field)
    return previous[field]||!!previous.paddleConflict&&!released
  }
  previous[field]=calibratedInput(config,field,raw)>holdPress
  return previous[field]
}
function samplePaddles(controller,time,code,released){
  const wasUp=previous.shiftUp,wasDown=previous.shiftDown
  const physicalUp=samplePaddle('shiftUp',controller),physicalDown=samplePaddle('shiftDown',controller)
  const keyUp=paddleKeys.shiftUp.some(key=>keys.has(key)),keyDown=paddleKeys.shiftDown.some(key=>keys.has(key))
  const eventUp=paddleField.get(code)==='shiftUp',eventDown=paddleField.get(code)==='shiftDown'
  const latest=keys.paddles.at(-1)
  if(latest?.contacts){
    if(latest.paddle.direction===1&&physicalUp)latest.physical='shiftUp'
    if(latest.paddle.direction===-1&&physicalDown)latest.physical='shiftDown'
  }
  if(released){
    const pending=keys.paddles.at(-1)
    if(pending?.heldKey===code)pending.heldKey=null
  }
  const overlap=(physicalUp||keyUp||eventUp)&&(physicalDown||keyDown||eventDown)
  if(overlap||previous.paddleConflict){
    if(!overlap&&!physicalUp&&!physicalDown&&!keyUp&&!keyDown){
      previous.paddleConflict=false
      if(!code||released)return
    }else{
      previous.paddleConflict=true
      keys.cancelPaddles()
      if(physicalUp)releaseRequired.add('shiftUp')
      if(physicalDown)releaseRequired.add('shiftDown')
      return
    }
  }
  if(released)return
  if(eventUp&&keyUp||eventDown&&keyDown){
    const pending=keys.paddles.at(-1)
    if(pending?.contacts&&pending.paddle.direction===(eventUp?1:-1)){
      pending.contacts=null;pending.physical=null
      pending.heldKey=code
    }
  }
  if(eventUp&&physicalUp&&wasUp||eventDown&&physicalDown&&wasDown){
    const pending=keys.paddles.at(-1)
    if(pending?.physical===(eventUp?'shiftUp':'shiftDown')){
      const contacts=keys.pointers.get(code)
      if(contacts)pending.contacts=contacts
      else pending.physical=null
    }
    return
  }
  if(!keyUp&&(eventUp||previous.shiftUp&&!wasUp))keys.queuePaddle('shiftUp',time,!eventUp,eventUp?code:null)
  if(!keyDown&&(eventDown||previous.shiftDown&&!wasDown))keys.queuePaddle('shiftDown',time,!eventDown,eventDown?code:null)
}
function paddleRequest(now,blocked,recovering){
  if(recovering||blocked||get('dialog').open||get('hud')?.hidden||previous.pauseActive||previous.resetActive||keys.has('KeyR')){
    previous.paddleConflict=false
    keys.cancelPaddles()
    for(const field of ['shiftUp','shiftDown']){
      previous[field]=false
      if(config[field]==='-')continue
      const raw=rawInput(config[field])
      if(!releasedInput(config,field,raw))releaseRequired.add(field)
      else releaseRequired.delete(field)
    }
    return
  }
  samplePaddles(pad,now)
  return keys.nextPaddle(now)
}
function steeringBoundary(profile,car,target,limit){
  const scale=car&&profile.wheelSteer?Math.max(1,profile.wheelTravel/steeringTravel(car)):1
  const direction=Math.sign(target)*(profile.steer[0]==='i'?-1:1)
  const fraction=profile.dead+(1-profile.dead)*(limit/scale)**(1/profile.expo)
  return Math.fround(steeringSensor(profile,direction*fraction))
}
export function steeringClipped(profile,car,position){
  if(!car||!profile.wheelSteer||Math.abs(position)*profile.wheelTravel<=steeringTravel(car)+1e-7)return false
  return calibratedInput(profile,'steer',steeringBoundary(profile,car,position,1))!==position
}
export function wheelTarget(profile,car,position){
  if(!car||!profile.wheelSteer||!profile.wheelTravel)return position
  const scale=Math.max(1,profile.wheelTravel/steeringTravel(car))
  const target=position*scale
  const magnitude=Math.abs(target)
  if(magnitude>=1-steeringTolerance)return Math.sign(target)
  if(Math.abs(magnitude-0.94)<steeringTolerance)return Math.sign(target)*0.94
  if(profile.steer&&magnitude>0.9){
    const limit=magnitude>0.97?1:0.94
    const raw=steeringBoundary(profile,car,target,limit)
    if(calibratedInput(profile,'steer',raw)===position)return Math.sign(target)*limit
  }
  return target
}
// The horizontal scale is measured travel after endpoint / linkage
// calibration. Reconstruct a sensor reading so the plot shares the driving
// code's deadzone, curve, reversed-axis and model-specific stop rules.
export function previewCurve(profile,field,travel,car){
  const mode=profile[field]?.[0]
  if(!mode||mode==='-'||!Number.isFinite(travel))return null
  if(field==='steer'){
    if(Math.abs(travel)>1)return null
    const raw=steeringSensor(profile,(mode==='i'?-1:1)*travel)
    const command=wheelTarget(profile,car,calibratedInput(profile,field,raw))
    return {raw,command,degrees:profile.wheelSteer&&car?command*steeringTravel(car)/2:null}
  }
  if(!(pedalFields.includes(field)||field==='hand'&&usesHandAxis(profile))||travel<0||travel>1)return null
  const raw=axisRaw(mode,pedalSensor(travel,profile[field+'Range']))
  return {raw,command:calibratedInput(profile,field,raw),degrees:null}
}
function addCurvePreview(steering,split=false){
  const panel=document.createElement('details')
  panel.id=steering?'steerCurve':split?'splitPedalCurves':'pedalCurves'
  panel.className='padCurve'
  panel.hidden=split
  const fields=steering?['steer']:pedalFields
  const title=steering?'转向':split?'分体踏板':'油门与刹车'
  const tip=steering?'不含抑抖、随速限制和转向跟随。':split?'请先将踏板选作输入设备再调整。':'只预览主设备。普通开关按键只能到达两端。'
  panel.innerHTML=`<summary>${title}曲线预览</summary><small>横轴为校准后的${steering?'单侧':''}行程，纵轴为输出。虚线代表线性 1∶1，圆点表示当前输入。${tip}</small><div class="padCurvePlots"></div>`
  const heading=panel.querySelector('summary')
  const plots=panel.querySelector('.padCurvePlots')
  const graphs=fields.map(field=>{
    const graph=document.createElement('div')
    graph.innerHTML=`<strong>${labels[field]}</strong>
      <svg viewBox="-4 -4 208 108" aria-hidden="true" fill="none" stroke="currentColor">
        <path d="M0 0V100H200M0 50H200M100 0V100" opacity=".22"/>
        <path d="M0 100L200 0" stroke-dasharray="4 4" opacity=".7"/>
        <polyline stroke="var(--accent)" stroke-width="2.5"/>
        <circle r="3.5" fill="currentColor" stroke="var(--ice)"/>
      </svg><output aria-live="off"></output>`
    plots.append(graph)
    return {field,graph,line:graph.querySelector('polyline'),dot:graph.querySelector('circle'),output:graph.querySelector('output')}
  })
  const table=document.createElement('table')
  table.setAttribute('aria-label',steering?'单侧转向输出':split?'分体踏板油刹输出':'主设备油刹输出')
  panel.append(table)
  let last=''
  panel.refresh=car=>{
    if(!steering){
      if(split&&!pedalSource?.pad){
        if(!panel.hidden){panel.hidden=true;panel.open=false;last=''}
        return
      }
      if(panel.hidden)panel.hidden=false
      const route=split?`（驾驶使用接口 ${pedalSource.index+1}）`:pedalSource?.pad?'（主设备，驾驶未使用）':pedalSource?'（分体连接中断，驾驶油刹已归零）':''
      const summary=title+'曲线预览'+route
      if(heading.textContent!==summary)heading.textContent=summary
    }
    if(!panel.open)return
    const profile=split?pedalSource.profile:config,layout=split?pedalSource.layout:activeLayout
    const next=steering?[profile.steer,profile.dead,profile.expo,profile.wheelSteer,profile.wheelTravel,car&&steeringTravel(car)]:[profile.throttle,profile.throttleDead,profile.throttleExpo,profile.brake,profile.brakeDead,profile.brakeExpo]
    next.push(layout?.axes,layout?.buttons)
    const signature=next.join('|')
    if(last!==signature){
      last=signature
      const points=[0.25,0.5,0.75]
      let rows='<thead><tr><th scope="col">行程</th><th scope="col">25%</th><th scope="col">50%</th><th scope="col">75%</th></tr></thead><tbody>'
      const row=(name,values)=>`<tr><th scope="row">${name}</th>${values.map(value=>`<td>${value}</td>`).join('')}</tr>`
      for(const {field,line,graph} of graphs){
        const code=profile[field]
        const absent=code==='-'||!layout||missingInput(code,layout)
        graph.hidden=absent
        if(absent){rows+=`<tr><th scope="row">${labels[field]}</th><td colspan="3">${code==='-'?'未分配':'当前设备缺少该输入'}</td></tr>`;continue}
        const sample=travel=>previewCurve(profile,field,travel,car)
        line.setAttribute('points',Array.from({length:101},(_,index)=>`${index*2},${(100-100*sample(index/100).command).toFixed(3)}`).join(' '))
        const values=points.map(sample)
        rows+=row(labels[field],values.map(value=>(100*value.command).toFixed(1)+'%'))
        if(values[0].degrees!==null)rows+=row('目标角',values.map(value=>value.degrees.toFixed(1)+'°'))
      }
      table.innerHTML=rows+'</tbody>'
    }
    for(const {field,graph,dot,output} of graphs){
      if(graph.hidden)continue
      const code=profile[field],raw=rawInput(code,split?pedalSource.pad:pad)
      let text='信号异常'
      if(Number.isFinite(raw)){
        const fraction=steering?Math.abs(steeringFraction(profile,raw)):pedalPosition(axisValue(code[0],raw),profile[field+'Range'])
        const travel=clamp(fraction)
        const calibrated=calibratedInput(profile,field,raw)
        const command=steering?Math.abs(wheelTarget(profile,car,calibrated)):calibrated
        const x=(travel*200).toFixed(2),y=(100-command*100).toFixed(2)
        if(dot.getAttribute('cx')!==x)dot.setAttribute('cx',x)
        if(dot.getAttribute('cy')!==y)dot.setAttribute('cy',y)
        text=`${(100*travel).toFixed(1)}% → ${(100*command).toFixed(1)}%`
      }
      const visible=Number.isFinite(raw)?'visible':'hidden'
      if(dot.getAttribute('visibility')!==visible)dot.setAttribute('visibility',visible)
      if(output.textContent!==text)output.textContent=text
    }
  }
  get('bindings').append(panel)
}
function showWheelTravel(car){
  get('steerCurve')?.refresh?.(car)
  get('pedalCurves')?.refresh?.(car)
  get('splitPedalCurves')?.refresh?.(car)
  const reference=get('stickReference')
  if(reference){
    reference.hidden=!car||!activeLayout||config.wheelSteer||config.steer==='-'||missingInput(config.steer,activeLayout)
    if(!reference.hidden&&reference.vehicle!==car){
      reference.vehicle=car
      reference.textContent=describeStickReference(stickReference(car))
    }
  }
  const note=get('wheelTravelNote')
  if(!note)return
  const enabled=config.wheelSteer&&config.wheelTravel&&car
  note.hidden=!enabled
  if(!enabled)return
  const travel=steeringTravel(car),available=config.wheelTravel
  const scale=Math.min(1,travel/available)
  const limit=(config.dead+(1-config.dead)*scale**(1/config.expo))*available/2
  const raw=rawInput(config.steer)
  const target=Math.round(wheelTarget(config,car,calibratedInput(config,'steer',raw))*travel/2)
  const reading=config.steer==='-'?'请先分配转向轴。':!Number.isFinite(raw)?'转向信号异常，当前目标不可用。':`当前目标 ${target}°。`
  const tip=available<travel?'硬件行程较短，整个轴对应车型全行程。':config.dead||config.expo!==1?'死区 0%、曲线指数 1.00 时转角可直接对齐。':''
  const text=`${car.name} 估算总转角 ${travel}°，实体盘从中点左右各转约 ${Math.round(limit)}° 打满。${reading}${available>travel&&config.rumble&&config.strength?'驾驶时打满会请求短振一次。':''}${tip}`
  if(note.textContent!==text)note.textContent=text
}
// Extra reads use the existing one-step buffers and never dispatch shortcuts.
let frameTimer,frameCar,lastFrameRead
function stopFrameSampling(){
  if(frameTimer!==undefined)clearInterval(frameTimer)
  frameTimer=frameCar=undefined
}
function readBetweenFrames(){
  const now=performance.now()
  if(!acceptsDrivingTap()||!activeDeviceReady()||previous.takeover||recoveringInputs||
    now<lastFrameRead||now-lastFrameRead>=tapWindow){stopFrameSampling();return}
  if(now-keys.lastControllerSample<4)return
  // This timer runs between main poll calls, so request a fresh hardware
  // snapshot instead of reusing the last simulation-frame cache.
  const snapshot=controllerSnapshot('fresh')
  const current=matchingSnapshot(snapshot,device,activeIndex,pad,activeLayout)
  const source=pedalSource
  const pedals=source?matchingSnapshot(snapshot,source.key,source.index,source.pad,source.layout):current
  if(!current||!pedals||source?.disconnected){stopFrameSampling();return}
  if(keys.has('KeyR')||previous.pauseActive||previous.resetActive)return
  for(const field of ['pause','reset'])if(calibratedInput(config,field,rawInput(config[field],current))>0.6)return
  keys.beginControllerSample(now)
  samplePaddles(current,now)
  const raw=rawInput(config.steer,current)
  if(!Number.isFinite(raw))resetSteeringGuard()
  const steer=wheelTarget(config,frameCar,calibratedInput(config,'steer',raw))
  const turning=turnButtons.some(field=>keys.held(field)||calibratedInput(config,field,rawInput(config[field],current))>holdRelease)
  keys.sampleSteering({steer},now,previous.steerReady&&!turning,raw,frameCar)
  const profile=source?.profile??config
  const input={}
  for(const field of travelFields){
    const hand=field==='hand',settings=hand?config:profile
    const value=rawInput(settings[field],hand?current:pedals)
    if(!Number.isFinite(value))releaseRequired.add(field)
    input[field]=releaseRequired.has(field)?0:calibratedInput(settings,field,value)
  }
  const shared=sharedTravelFields()
  const analog=usesHandAxis(config)
  if(!shared?.includes('hand'))keys.sampleHandbrake(analog?input.hand:input.hand>(keys.handActive?holdRelease:holdPress),analog,now,false)
  keys.samplePedalPress(input,now,0,true,shared?.includes('hand')?shared:null)
}
export function poll(action,car,availableSteps=0){
  // Share one read only during the synchronous poll. A disconnect between
  // frames must be observed by resume, pairing and motor callbacks.
  const outer=activeInputPoll
  activeInputPoll={pads:null}
  try{return pollDriving(action,car,availableSteps)}
  finally{activeInputPoll=outer}
}
function pollDriving(action,car,availableSteps){
  previous.pauseChanged=false
  syncFocus()
  if(previewMotor&&performance.now()>=previewMotor.until)previewMotor=null
  const previewTarget=previewOwner??previewMotor?.owner
  if(previewTarget&&(!previewTarget.isConnected||!get('dialog').open))stopMotor(false)
  if(suspended){
    const lostPedals=(pedalSource?.disconnected||pedalSource?.pad?.connected===false)&&checkPedals()
    if(pad?.connected===false)disconnected=true
    if(lostPedals||disconnected&&get('resume')&&!get('reconnectStatus')?.dataset.disconnect){
      recoveringInputs=true
      action('lost')
    }
    if(get('resume')&&(recoveringInputs||get('reconnectStatus')))showReconnectStatus(false,!!lostPedals||disconnected,car)
    const neutral={steer:0,throttle:0,brake:0,hand:false}
    if(config.drs!=='-'||manualDrsDevice)neutral.drs=false
    return neutral
  }
  const waitingKey=pendingDevice?.key,previousNote=scanNote
  const initialScan=!polledDevices
  polledDevices=true
  const changed=scanDevices()
  const scanStatusChanged=previousNote!==scanNote||waitingKey!==pendingDevice?.key
  let result
  if(deviceSearch){
    if(!get('dialog').open||!get('live'))endDeviceSearch('')
    else{
      result=changed||dirtyList?{message:'设备已变化，请重新查找。'}:deviceSearch(devices,performance.now())
      if(result){
        endDeviceSearch(result.message)
        if(result.candidate){
          selected=result.candidate.key;dirtyList=true
          for(const field of gatedInputs)guardPrimaryInput(field)
        }
      }
    }
  }
  const requested=selected||device||waitingKey
  const entry=devices.find(item=>item.key===requested)??(selected||pendingDevice?undefined:devices[0])
  const key=entry?.key||''
  const layoutChanged=entry&&device===key&&activeIndex===entry.index&&!matchesLayout(activeLayout,entry.pad)
  let connectionLost=false
  const moved=pad&&(pad.index!==activeIndex||pad.id!==activeId)
  if(disconnected||disconnectedSincePoll(pad)||moved||device!==key||activeIndex!==entry?.index||layoutChanged){
    invalidateInputReading()
    if(pad&&!entry&&config.drs!=='-')manualDrsDevice=device
    if(pad){rememberSensors(layoutChanged?'布局变更前':devices.some(item=>item.key===device)?'切换前':'断开前');releaseInput();connectionLost=true}
    else if(entry)for(const field of gatedInputs)releaseRequired.add(field)
    if(pedalSource&&selected===pedalSource.primary)pedalSource.pad=null
    else pedalSource=null
    device=key;previous={};disconnected=false;pad=entry?.pad;activeIndex=entry?.index;activeSlot=entry?.slot;lastFeedback='';motorHistory={};motorTimings={};lastMotorCommand=null;lastMotorTiming=null;driveSignals={}
    activeId=entry?.id
    motorRetries=new WeakMap()
    const lastLayout=lastActiveLayouts.get(key)
    activeLayout=entry?.layout??null
    layoutNotice=pad&&lastLayout&&!matchesLayout(lastLayout,pad)?`输入布局已从 ${layoutName(lastLayout)} 改为 ${layoutName(activeLayout)}。请重新核对按键与踏板。`:''
    if(activeLayout)lastActiveLayouts.set(key,activeLayout)
    profileKey=pad?keyForLayout(device,pad):''
    config=profileKey?loadProfile(profileKey):{...defaults}
    if(!initialScan)beginControllerTakeover()
    get('device').textContent=pad?'手柄已连接':'手柄设置'
    if(get('dialog').open&&get('live')){
      const restoreFocus=get('contents').contains(document.activeElement)
      const interrupted=get('calibrationInterrupted')?.dataset.label
      padSettings()
      if(interrupted)interruptCalibration(interrupted)
      if(restoreFocus&&!result?.candidate)get('deviceList').focus()
    }
  }else{
    pad=entry?.pad
    if((changed||dirtyList||scanStatusChanged)&&get('deviceList')){
      if(!pad&&get('readingSummary')?.textContent)get('readingSummary').textContent=offlineMessage()
      showDevices()
    }
  }
  dirtyList=false
  if(manualDrsDevice){
    const racing=get('hud')?.hidden===false||get('photo')?.hidden===false
    if(entry||!racing&&manualDrsDevice!==(selected||pendingDevice?.key))manualDrsDevice=''
  }
  if(entry)pendingDevice=null
  if(checkPedals())connectionLost=true
  if(connectionLost){
    recoveringInputs=true
    action('lost')
    if(get('resume'))showReconnectStatus(false,true,car)
  }
  const now=performance.now(),steeringRaw=rawInput(config.steer)
  restorePausedPedals(now)
  syncMotorClock(now)
  const runningMotor=activeMotor??previewMotor?.motor??(now<feedbackState.motorUntil?feedbackState.motor:null)
  if(runningMotor&&!attachedMotor(pad,runningMotor))stopMotor()
  keys.beginControllerSample(now)
  const settling=settlingController(now)
  const recovering=recoveringInputs
  const inDialog=get('dialog').open
  const photographing=get('photo')?.hidden===false
  if(roadHud.run&&(inDialog||photographing||get('hud')?.hidden))roadHud.clear()
  const inPauseTool=photographing||!!get('seatPanel')
  const garageOpen=!inDialog&&get('garage')?.hidden===false
  const loading=get('loading')?.hidden===false
  if(garageOpen||loading){
    previous.pauseReleased=null
    previous.driving=null
  }
  const starting=previous.loading&&!loading&&get('hud')?.hidden===false
  const guardShortcuts=loading||previous.loading||previous.guardShortcuts||!!previous.inPauseTool!==inPauseTool||garageOpen&&previous.garageOpen===false
  if((loading||starting)&&pad&&!steeringCentered(steeringRaw,car))resetSteeringGuard()
  if(starting&&pad){
    for(const field of ['hand','drs','shiftUp','shiftDown',...turnButtons]){
      if(config[field]!=='-'&&!releasedInput(config,field,rawInput(config[field])))releaseRequired.add(field)
    }
  }
  const paused=(inDialog||photographing)&&!!get('resume')
  const leavingPause=!paused&&!!previous.pauseReleased
  if(pad&&(paused||recovering||leavingPause))guardPausedInputs(car,recovering,steeringRaw)
  if(!paused)previous.pauseReleased=null
  recoveringInputs=recovering&&paused
  const axisReady=steeringReady(steeringRaw,now,car)
  if(get('dialog').open&&!connectionLost)showReconnectStatus(axisReady,false,car)
  const configuring=inDialog&&get('live')
  if(configuring){
    if(result){
      get('findNote').textContent=result.message
      if(result.candidate)get('findPad').focus({preventScroll:true})
    }
    if(learning&&pad){
      for(const field of travelFields)if(config[field]!=='-')guardPrimaryInput(field)
      identifyBinding(learning,pad,performance.now())
    }
    if(get('sensorPanel')?.open)sampleDiagnostics(car)
    refreshCalibration?.(false)
    const live=get('live')
    const raw=pad?`接口 ${pad.index+1}　轴 ${Array.from(pad.axes,(value,index)=>`A${index} ${valid(value,-1,1)?value.toFixed(2):'异常'}`).join('  ')||'—'}\n按键 ${Array.from(pad.buttons,liveButton).filter(Boolean).join('  ')||'—'}`:offlineMessage()
    if(live.textContent!==raw)live.textContent=raw
    for(const field of bindingFields){
      const output=get('out'+field),code=config[field],value=rawInput(code)
      const text=code==='-'||!pad?'—':signalIssue(code,activeLayout,value)||Math.round(calibratedInput(config,field,value)*100)+'%'
      if(output.textContent!==text)output.textContent=text
    }
    if(pedalSource)showPedalReading()
    showWheelTravel(car)
    const waiting=[],warnings=[]
    for(const field of gatedInputs){
      if(pedalSource&&pedalFields.includes(field))continue
      const code=config[field],value=rawInput(code)
      if(!awaitingRelease(field,config,value))continue
      const warning=releaseSignalWarning(config,field,value,buttonPressed(code))
      if(warning)warnings.push(warning)
      else waiting.push(field)
    }
    shortcutRecoveryStatus(waiting,warnings)
    const steeringHint=!axisReady&&Number.isFinite(steeringRaw)?'请将转向轴回正并稍作停留，恢复前可用键盘转向。':''
    const recovery=get('inputRecovery'),message=steeringHint+warnings.join('')+(waiting.length?`请先松开${waiting.map(field=>labels[field]).join('、')}。踏板和模拟手刹的行程与曲线输出均低于 3%、按键低于 10% 后恢复输入。`:'')
    if(recovery.textContent!==message){recovery.textContent=message;recovery.hidden=!message}
  }else{learning=null;diagnostics=null}
  for(const field of shortcutPriority){
    if(settling){previous[field]=undefined;continue}
    const raw=rawInput(config[field])
    if(!Number.isFinite(raw)){
      if(field==='pause')previous.pauseRecovering=config.pause!=='-'&&(previous.pause||previous.pauseRecovering)
      previous[field]=undefined
      continue
    }
    if(guardShortcuts||field!=='pause'&&(inDialog||photographing||leavingPause||recovering||get('dialog').open||previous.pause||previous.pauseRecovering)){
      previous[field]=releasedInput(config,field,raw)?false:undefined
      if(field==='pause')previous.pauseRecovering=previous[field]===undefined
      continue
    }
    const value=calibratedInput(config,field,raw)
    const waiting=shortcutHeldOnRecovery(field,value)
    if(field==='pause')previous.pauseRecovering=waiting
    if(waiting)continue
    const down=previous[field]===true?value>0.35||buttonPressed(config[field]):value>0.6
    if(!shortcutEdge(previous,field,down,now,configuring?0:config.debounce)||configuring)continue
    if(field==='reset'&&get('hud')?.hidden)continue
    if(field==='heat'&&(get('dialog').open||get('hud')?.hidden!==false))continue
    if(shortcutPriority.find(other=>config[other]===config[field])!==field)continue
    if(field==='pause'||field==='reset'){
      previous[field+'Active']=true
      const channel=inputChannel(config[field])
      for(const control of gatedInputs){
        if(inputChannel(config[control])===channel)guardPrimaryInput(control)
      }
    }
    if(field==='pause'){
      previous.pollingPause=true
      try{action(field)}finally{previous.pollingPause=false}
    }else action(field)
  }
  if(previous.pause===false||config.pause==='-')previous.pauseActive=false
  if(previous.reset===false||config.reset==='-')previous.resetActive=false
  const menuActive=inDialog&&get('dialog').open&&get('garage')?.hidden===false
  const optionsActive=menuActive&&!!get('toggles')
  const pickerActive=menuActive&&!!get('list')&&!!get('lapFilter')
  const pauseMenu=inDialog&&get('dialog').open&&!inPauseTool&&!!get('pauseShortcuts')
  const orbitActive=!inDialog&&!get('dialog').open&&(photographing||get('viewer')?.hidden===false)
  const seatActive=inDialog&&get('dialog').open&&!!get('seatPanel')
  const directional=optionsActive||pickerActive||pauseMenu||orbitActive||seatActive
  const garageReady=garageOpen&&!get('dialog').open&&get('garage')?.hidden===false
  const menuHeld=previous.menuHeld??={}
  let menuHandled=false
  for(const [field,index] of menuEntries){
    const button=pad?.buttons[index]
    const value=buttonValue(button)
    const repeatKey=field+'OrbitRepeat'
    const repeat=orbitActive&&field!=='mode'?previous[repeatKey]:undefined
    previous[repeatKey]=undefined
    const wasHeld=menuHeld[field]===true
    menuHeld[field]=null
    if(settling||!valid(value,0,1)){previous[field]=undefined;continue}
    const down=previous[field]===true?button.pressed===true||value>=buttonRestLimit:button.pressed??value>=0.5
    if(previous[field]===undefined&&(down||value>=buttonRestLimit))continue
    const openPicker=field==='pickCar'||field==='pickTrack'
    const garageOnly=field==='conditions'||openPicker&&!directional
    const navigationBlocked=garageOnly?!garageReady:!directional&&field!=='mode'&&(inDialog||get('dialog').open||photographing)
    const changingPage=orbitActive&&field!=='mode'&&menuHeld.mode===true
    if(guardShortcuts||menuHandled||changingPage||navigationBlocked||configuring||previous.pause||previous.pauseRecovering||(down||wasHeld)&&bindingFields.some(control=>config[control]==='b'+index)){
      previous[field]=down||value>=buttonRestLimit
      continue
    }
    if(shortcutEdge(previous,field,down,now,config.debounce)){
      if(orbitActive&&field!=='mode')previous[repeatKey]=now+360
      menuHeld[field]=true
      menuHandled=!orbitActive||field==='mode'
      action(field)
    }else if(wasHeld){
      menuHeld[field]=down
      if(down&&repeat!==undefined){
        previous[repeatKey]=now<repeat?repeat:now+75
        if(now>=repeat)action(field)
      }
    }
  }
  const menuAxisBlocked=settling||guardShortcuts||menuHandled||configuring||previous.pause||previous.pauseRecovering
  const previousMenuAxisX=previous.menuAxisX??0,previousMenuAxisY=previous.menuAxisY??0
  const menuAxes=sampleMenuAxes(pad,previous,menuAxisBlocked,menuAxisBindings())
  for(const field of menuFields)if(menuAxes.held[field])menuHeld[field]=true
  if(previousMenuAxisX&&previous.menuAxisX===0)menuHeld[previousMenuAxisX<0?'prev':'next']=false
  if(previousMenuAxisY&&previous.menuAxisY===0)menuHeld[previousMenuAxisY<0?'trackPrev':'trackNext']=false
  if(!menuAxisBlocked){
    for(const field of menuAxes.actions){
      if(menuHandled)break
      const navigationBlocked=!directional&&field!=='mode'&&(inDialog||get('dialog').open||photographing)
      if(navigationBlocked)continue
      menuHeld[field]=true
      menuHandled=!orbitActive
      action(field)
    }
  }
  previous.guardShortcuts=false
  previous.loading=get('loading')?.hidden===false
  // The final loading sample arms only released pedals. A fresh press on the
  // first driving frame is valid, even when the session uses split pedals.
  if(previous.loading&&pad)for(const field of pedalFields)releaseRequired.add(field)
  previous.inPauseTool=get('photo')?.hidden===false||!!get('seatPanel')
  previous.pauseChanged=get('dialog').open!==inDialog||previous.inPauseTool!==inPauseTool
  previous.garageOpen=!get('dialog').open&&get('garage')?.hidden===false
  if(inDialog&&previous.garageOpen){
    const raw=rawInput(config.pause)
    if(Number.isFinite(raw)&&!releasedInput(config,'pause',raw)){
      previous.pause=undefined
      previous.pauseRecovering=true
    }
  }
  if(pad&&!paused&&!inDialog&&get('dialog').open&&get('resume'))guardPausedInputs(car,recovering,steeringRaw)
  const resumedByPad=paused&&inDialog&&!get('dialog').open&&!get('hud')?.hidden
  if(resumedByPad){
    previous.pauseReleased=null
    recoveringInputs=false
  }
  if(get('dialog').open)pauseFeedback()
  const driving=pad&&(resumedByPad||!inDialog&&!photographing&&!get('dialog').open&&!get('hud')?.hidden)
  const sampleDriving=driving&&!recovering&&!leavingPause&&(!guardShortcuts||previous.resumeSampled&&!resumedByPad)
  if(sampleDriving&&config.betweenFrames&&!settling&&!previous.pauseChanged){
    lastFrameRead=now;frameCar=car
    frameTimer??=setInterval(readBetweenFrames,8)
  }else stopFrameSampling()
  previous.resumeSampled=false
  const travel=driving?(previous.driving??={}):null
  if(travel)travel.throttle=travel.brake=0
  else if(!paused&&!get('resume'))previous.driving=null
  const analog=usesHandAxis(config),blocked=sharedTravelGuard()
  const throttle=blocked?.includes('throttle')?0:drivingValue('throttle',travel)
  const brake=blocked?.includes('brake')?0:drivingValue('brake',travel)
  const hand=blocked?.includes('hand')?0:analog?drivingValue('hand'):heldControl('hand')
  const keyLeft=keys.held('turnLeft'),keyRight=keys.held('turnRight')
  const keySteering=keyLeft||keyRight
  const lastLeft=previous.turnLeft,lastRight=previous.turnRight
  const turnsReady=turnKeysReady()
  const left=turnsReady&&heldControl('turnLeft'),right=turnsReady&&heldControl('turnRight')
  if(pad){
    const blockedButtons=!sampleDriving
    const pressedTurn=left&&right?'turnNeutral':left?'turnLeft':right?'turnRight':null
    const heldTurn=left===lastLeft&&right===lastRight
    keys.sampleButton('turnTap',pressedTurn,heldTurn,now,blockedButtons||keySteering||!turnsReady)
    const channel=pedalSource?null:inputChannel(config.hand)
    const sharedPedal=channel&&(throttle>=travelRestLimit&&channel===inputChannel(config.throttle)||brake>=travelRestLimit&&channel===inputChannel(config.brake))
    keys.sampleHandbrake(hand,analog,now,blockedButtons||blocked?.includes('hand')||sharedPedal)
  }
  const axisSteering=axisReady&&!keySteering&&!left&&!right
  const axisPosition=axisSteering?calibratedInput(config,'steer',steeringRaw):0
  const keyThrottle=keys.held('throttle'),keyBrake=keys.held('brake')
  if(travel){
    travel.steer=wheelTarget(config,car,axisPosition)
    if(steeringCentered(steeringRaw,car,travel.steer))travel.steer=0
    travel.turnLeft=!keySteering&&left&&!right
    travel.turnRight=!keySteering&&right&&!left
    travel.throttleCovered=keyThrottle
    travel.brakeCovered=keyBrake
    if(keys.held('hand'))travel.handCovered=true
    travel.hand=Math.min(travel.hand??0,Number(hand))
  }
  const steer=keySteering?keyRight-keyLeft:left||right?Number(right)-Number(left):axisPosition
  const input={steer,throttle:keyThrottle?1:throttle,brake:keyBrake?1:brake,hand:!analog&&hand}
  if(analog)input.handTravel=hand
  keys.samplePedalPress(input,now,availableSteps,sampleDriving,blocked)
  keys.applyPedals(input,now,availableSteps,brake)
  if(!steer&&(keySteering||left||right))input.steerNeutral=true
  keys.applyHandbrake(input,now)
  if(config.wheelSteer&&axisSteering){
    input.wheelSteer=true
    if(config.fastWheel)input.fastWheel=true
    input.steer=wheelTarget(config,car,input.steer)
  }else if(axisSteering&&config.fastStick&&config.steer!=='-')input.fastStick=true
  const physicalTarget=input.steer
  if(axisSteering&&driving&&config.steerDamping&&config.steer!=='-'){
    input.steer=dampSteering(previous.damping??={},physicalTarget,now,config.steerDamping)
  }else previous.damping=undefined
  keys.sampleSteering(input,now,axisSteering&&sampleDriving,steeringRaw,car)
  keys.applyTap('turnTap',input,now,availableSteps)
  feedbackState.wheelTarget=input.wheelSteer&&car&&config.wheelTravel>steeringTravel(car)?physicalTarget:null
  releaseWheelStop(feedbackState)
  const {pedalRoute:route,pendingPulse:pending,reversePulse}=feedbackState
  if(route){
    const handover=route.coasting&&route.stopping!==throttleStopsReverse(input.throttle,input.brake,throttle,brake)
    const brakeLost=handover||!brake||brake<input.brake
    const throttleLost=handover||!throttle||throttle<input.throttle
    if(route.stopping?throttleLost:brakeLost)route.pressure=0
    if(reversePulse?brakeLost:throttleLost)route.drive=0
    if(pending){
      if(brakeLost)pending.brakePulse=0
      if(throttleLost)pending.throttlePulse=0
      limitAssistedPulse(pending,route,route.stopping?throttle:brake)
    }
  }
  feedbackState.brakeInput=brake;feedbackState.throttleInput=throttle
  feedbackState.brakeDemand=input.brake;feedbackState.throttleDemand=input.throttle
  if(config.drs!=='-'){
    if(inDialog||get('dialog').open||get('hud')?.hidden||recovering||leavingPause||previous.pauseActive||previous.resetActive||keys.has('KeyR'))releaseRequired.add('drs')
    input.drs=heldControl('drs')
  }else if(manualDrsDevice)input.drs=false
  const paddle=paddleRequest(now,inDialog||leavingPause,recovering&&!paused)
  if(paddle)input.paddle=paddle
  if(config.holdManualGear)input.holdManualGear=true
  return input
}
function interruptCalibration(label){
  const notice=get('calibrationInterrupted')
  if(!notice)return
  notice.dataset.label=label
  notice.hidden=false
  notice.textContent=`${label}校准已中止，本次采集未保存。请确认设备并重新开始校准。`
}
function bindPadSections(){
  const picker=get('padSections'),go=get('goPadSection')
  const headings=new Map()
  const entries=[
    ['sensor','硬件诊断',get('sensorPanel')],
    ['mapping','按键和轴分配',get('mappingHelp')],
    ['response','转向响应与角度',get('adjustdead').closest('.row')],
    ['pedal','油刹与手刹设置',get('adjustthrottleDead').closest('.row')],
    ['feedback','振动设置',get('adjustrumble').closest('.row')],
    ['steering','转向校准与往返差',get('steeringHelp')],
    ['travel','踏板和手刹校准',get('pedalTravelHelp')],
    ['preview','模拟路感与试振',get('motorInfo')],
    ['profile','配置导入与备份',get('profileActions')]
  ]
  function reveal(target){
    target.focus({preventScroll:true})
    const dialog=get('dialog'),bar=dialog.querySelector('.bar')
    const top=getComputedStyle(bar).position==='sticky'?bar.getBoundingClientRect().bottom:dialog.getBoundingClientRect().top
    dialog.scrollTop+=target.getBoundingClientRect().top-top-10
  }
  for(const [key,title,start] of entries){
    const row=document.createElement('div'),heading=document.createElement('h3'),back=document.createElement('button')
    row.className='padSectionTitle'
    heading.id='padSection-'+key;heading.tabIndex=-1;heading.textContent=title
    back.type='button';back.textContent='返回目录';back.setAttribute('aria-label',`从${title}返回目录`)
    back.onclick=()=>{picker.value=key;reveal(picker)}
    row.append(heading,back);start.before(row)
    picker.add(new Option(title,key));headings.set(key,heading)
  }
  go.onclick=()=>{
    if(!go.isConnected||!get('dialog').open||get('padOptions').inert)return
    if(picker.value==='sensor')get('sensorPanel').open=true
    reveal(headings.get(picker.value))
  }
}
export function gamepadConnectionSnapshot(){
  const pads=controllerSnapshot('fresh')
  return pads.flatMap((pad,index)=>{
    if(!pad||pad.connected===false)return []
    const buttons=Number.isSafeInteger(pad.buttons?.length)&&pad.buttons.length>=0?pad.buttons.length:0
    const axes=Number.isSafeInteger(pad.axes?.length)&&pad.axes.length>=0?pad.axes.length:0
    return [{index,id:typeof pad.id==='string'?pad.id:'',connected:true,mapping:pad.mapping==='standard'?'standard':'unknown',buttons,axes,vibration:!!(pad.vibrationActuator||pad.hapticActuators?.length),timestamp:Number.isFinite(pad.timestamp)?pad.timestamp:0}]
  })
}
export function padSettings(){
  learning=null;deviceSearch=null
  const expanded=get('sensorPanel')?.open||false
  const selectedPulse=get('pulseType')?.value
  const node=get('contents')
  node.innerHTML=`<style>
    dialog:has(#padSections){scroll-padding:5.75rem 0 10px;overscroll-behavior:contain}
    dialog:has(#padSections) .bar{padding-block:12px;border-bottom:1px solid var(--line)}
    dialog:has(#padSections) #close{min-width:44px;min-height:44px}
    #padIndex,.padSectionTitle{display:flex;gap:8px;align-items:center;justify-content:space-between}
    #padIndex{padding:6px 8px;background:var(--ice);border-radius:6px}
    #padIndex label{font-size:.9rem;font-weight:600}
    #padSections{flex:1;min-width:0;min-height:44px;text-overflow:ellipsis}
    #goPadSection,.padSectionTitle button{min-height:44px;flex:none;padding-inline:10px;font-size:.9rem;border-radius:5px}
    #goPadSection{background:var(--ink);color:white}
    .padSectionTitle{margin-top:16px;border-top:1px solid var(--line);padding-top:5px}
    .padSectionTitle h3{font-size:1rem;line-height:1.5;margin:0;overflow-wrap:anywhere}
    .padSectionTitle button{background:transparent;color:var(--muted);text-decoration:underline;text-underline-offset:3px}
    #padOptions summary{cursor:pointer;min-height:44px;padding-block:8px;touch-action:manipulation}
    #padOptions :is(button,select,input,h3,summary):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    #padOptions .buttons button{min-height:44px;max-width:100%;white-space:normal;overflow-wrap:anywhere}
    #padOptions .row>input[type=checkbox]{flex:none}
    #padOptions .row>label:has(+input[type=checkbox]){display:flex;align-items:center;min-height:44px;cursor:pointer}
    #padOptions input[type=range]{min-height:44px;margin:0;padding-inline:0;touch-action:pan-y}
    #padOptions :is(#returnLive,#steerPointLive,#probeRequest){display:block;font-variant-numeric:tabular-nums;line-height:1.6;margin-block:6px 10px}
    #padOptions :is(#returnLive,#steerPointLive){min-height:3.2em}
    #padOptions :is(#padNote,#probeNote):not(:empty){padding:8px 10px;border-inline-start:3px solid var(--accent);background:var(--ice);color:var(--ink)}
    #padOptions .row output{flex-shrink:0;font-variant-numeric:tabular-nums}
    #padOptions :is(small,p){overflow-wrap:anywhere}
    #padOptions small{display:block;line-height:1.6;margin-block:4px 8px}
    #padOptions .padCurve{font-variant-numeric:tabular-nums}
    #padOptions .padCurvePlots{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,155px),1fr));gap:10px}
    #padOptions .padCurvePlots>div{padding:8px;background:var(--ice);border-radius:6px;text-align:center}
    #padOptions .padCurvePlots svg{display:block;width:100%;max-width:295px;margin:3px auto}
    #padOptions .padCurvePlots output{font-size:.91rem;overflow-wrap:anywhere}
    #padOptions .padCurve table{width:100%;border-collapse:collapse;font-size:clamp(.8rem,3.5vw,.93rem);margin:6px 0 12px}
    #padOptions .padCurve :is(td,th){padding:6px 2px;text-align:right;border-bottom:1px solid var(--line)}
    #padOptions .padCurve th:first-child{text-align:left}
    #padOptions :is(#gripLocationPick,#gripOrientation,.padCurvePlots>div)[hidden]{display:none}
    @media(max-height:380px){dialog:has(#padSections) .bar{position:static}dialog:has(#padSections){scroll-padding-top:10px}}
    @media(forced-colors:active){#padOptions :is(button,select,input,h3,summary):focus-visible{outline-color:Highlight}#goPadSection{border:1px solid ButtonText}}
    #bindings .mappingRow{display:grid;grid-template-columns:minmax(5em,1fr) minmax(0,1.75fr) auto 3em;gap:6px}
    #pulseType,#pulsePreview{min-height:44px;touch-action:manipulation}
    #pulseRequest{font-variant-numeric:tabular-nums;padding:8px 10px;background:var(--ice);border-radius:6px;overflow-wrap:anywhere}
    #pulseRequest[hidden]{display:none}
    #pulseRequest>p{font-size:.9rem;margin:0;line-height:1.6}
    #pulseRequest>div{display:grid;grid-template-columns:minmax(5em,auto) minmax(0,1fr) 4.5em;gap:8px;align-items:center;font-size:.9rem;line-height:1.8}
    #pulseRequest meter{display:block;width:100%;height:1.2em}
    #pulseRequest output{text-align:right;white-space:nowrap}
    @media(max-width:459px){
      #padOptions .row:has(>input[type=range]){display:grid;grid-template-columns:minmax(0,1fr) 4.5em;gap:0 8px;padding-block:6px}
      #padOptions .row:has(>input[type=range]) input{grid-column:1/-1;width:100%}
      #padOptions .row:has(>input[type=range]) output{grid-area:1/2;width:100%}
      #padOptions .row:has(>select):not(.mappingRow,.pulseRow){flex-wrap:wrap;gap:4px}
      #padOptions .row:has(>select):not(.mappingRow,.pulseRow) select{flex:1 0 100%;max-width:100%;min-height:44px}
      #padOptions :is(#returnLive,#steerPointLive){min-height:4.8em}
      #padIndex{gap:6px;padding-inline:5px}
      #padSections{font-size:16px;padding-inline:5px}
      #goPadSection{padding-inline:7px;min-width:44px}
      #padOptions .pulseRow{display:grid;grid-template-columns:minmax(0,1fr) auto}
      .pulseRow label{grid-column:1/-1}
      .pulseRow #pulseType{max-width:100%;width:100%}
      #bindings .mappingRow{grid-template-columns:minmax(0,1fr) auto}
      #bindings .mappingRow output{grid-area:1/2;justify-self:end}
      #bindings .mappingRow select,#bindings .mappingRow button{min-height:44px}
    }
  </style><p id="layoutHint" style="overflow-wrap:anywhere"></p>
    <div class="row"><label for="deviceList">输入设备</label><select id="deviceList" aria-label="输入设备"></select></div><div class="raw" id="live" style="white-space:pre-wrap" aria-live="off"></div><p id="inputRecovery" role="status" hidden></p>
    <p id="sameModelHint" hidden></p><p id="calibrationInterrupted" role="status" hidden></p>
    <div id="pendingProfiles" hidden><p>其他配置尚未保存，刷新后会丢失。备份包含设备标识。</p>
    <div class="row"><label for="pendingProfileList">暂存配置</label><select id="pendingProfileList"></select></div>
    <button id="exportPendingProfile">导出暂存配置</button><p id="pendingProfileNote" role="status"></p></div>
    <div class="buttons"><button id="findPad" aria-pressed="false" aria-controls="deviceList" aria-describedby="sameModelHint findNote">操作选择手柄</button><button id="readInputs" aria-controls="readingSummary">读取当前输入</button></div><p id="findNote" role="status"></p><p id="readingSummary" role="status" aria-atomic="true"></p>
    <div id="padOptions"><nav id="padIndex" aria-label="手柄设置目录"><label for="padSections">目录</label><select id="padSections"></select><button type="button" id="goPadSection">前往</button></nav>
    <div id="pedalPairing" hidden><div class="row"><label for="pedalSource">分体踏板</label><select id="pedalSource" aria-describedby="pedalHelp pedalPairingNote"></select></div>
    <p id="pedalPairingNote" role="status" hidden></p>
    <p id="pedalHelp">先在「输入设备」中选中踏板，分配并校准油门和刹车。再将方向盘设为主设备，在这里选用踏板。配对仅在本页有效，期间固定主设备。</p><p id="pedalReading" aria-live="off"></p></div>
    <details id="sensorPanel"><summary style="cursor:pointer">硬件诊断 · 轴行程与静置波动</summary><p>转动各轴观察累计范围。回正、松开踏板并静置 2 秒，查看原始读数的偏差与峰峰值。浏览器采样无法测出硬件轮询率。</p>
    <label class="row" style="min-height:44px">驾驶时显示六类信号<input type="checkbox" id="padFeedbackHudToggle" autocomplete="off" aria-describedby="padFeedbackHudHelp"></label>
    <small id="padFeedbackHudHelp">显示转向、ABS、路肩、碰撞、牵引力与空转、侧滑的车况峰值，短促信号保留约四分之一秒。振动比例不影响读数。接口响应只表示浏览器完成了请求。未接手柄或关闭振动时仍可查看。</small>
    <small id="padFeedbackHudNote" role="status" hidden></small>
    <div id="sensorMeters" aria-label="校准后输入" role="group" hidden></div>
    <div class="raw" id="diagnostics" style="white-space:pre-wrap"></div><div class="buttons"><button id="resetDiagnostics">重新采样</button><button id="useDiagnosticCenter" disabled>使用稳定诊断中点</button><button id="applyDead" disabled>采用建议死区</button><button id="captureSensors" disabled>记录快照</button><button id="clearSnapshot" hidden>清除快照</button></div>
    <div class="buttons"><button id="pairedPedalRest" type="button" hidden>校正双踏板松开位置</button><button id="applyDeadthrottle" hidden></button><button id="applyDeadbrake" hidden></button><button id="applyDamping" hidden></button></div><p id="deadNote" role="status"></p>
    <p id="reportHint">保存本轮轴行程、按键统计、近两秒原始与校准后曲线、浏览器采样间隔、映射与振动能力。若已配对分体踏板，还会保存其油刹曲线。文件仅下载到本机，默认省略设备标识。</p>
    <label class="row"><input type="checkbox" id="reportIdentity" autocomplete="off">本次附上设备标识（可能包含序列号）</label>
    <div class="buttons"><button id="exportSensors" aria-describedby="reportHint" disabled>保存诊断报告</button><button id="clearMotorTiming" disabled>清空振动耗时统计</button></div><p id="reportNote" role="status"></p>
    <div class="raw" id="sensorSnapshot" style="white-space:pre-wrap" hidden></div><div class="buttons"><button id="exportSnapshot" hidden>保存快照报告（不含设备标识）</button></div></details>
    <p id="saveNote" role="status" tabindex="-1" hidden></p><button id="retryPadSave" aria-describedby="saveNote" hidden>重新保存当前配置</button>
    <p id="mappingHelp">先回正并松开按键与踏板，点击「识别」后操作对应控件。手动选择或识别的按键优先于菜单快捷键。</p><p id="mappingWarnings" role="status" style="white-space:pre-wrap"></p>
    <p id="pedalScope" role="status" hidden></p>
    <label class="row" id="reverseLearnRow">按下时读数变小的扳机（油刹或压敏手刹识别）<input id="reverseLearn" type="checkbox"></label><div id="bindings"></div>
    <p id="steeringHelp">先回正并设定转向中点，再分别向左、向右打满并记录。每次保持半秒，等按钮亮起后再点。重新分配输入会清除对应校准。</p>
    <div class="buttons"><button id="zero">设为转向中点</button><button id="steerLeft">记录最左</button><button id="steerRight">记录最右</button><button id="clearSteer">清除转向校准</button></div><p id="steerNote" role="status"></p>
    <div class="buttons"><button id="startTravel" aria-pressed="false">往返采集左右行程</button><button id="applyTravel" aria-describedby="travelNote travelProgress" hidden>保存两侧行程</button></div><p id="travelNote" role="status"></p><output id="travelProgress" aria-live="off" hidden></output>
    <details id="steerLinearity"><summary style="cursor:pointer">自制转向轴中间点校准（可选）</summary>
    <p id="steerPointHelp">适用于电位器或连杆行程不均匀的设备。先记录中点和两端。选择单侧行程比例，按实体刻度转到对应位置并保持半秒，再记录读数。可只记录部分点。记录后从两个方向回到同一刻度，比较偏差。重新设定中点会清除全部中间点，重设端点会清除该侧的中间点。</p>
    <label class="row">实体位置<select id="steerPointTarget" aria-describedby="steerPointHelp"></select></label>
    <output id="steerPointLive" aria-live="off"></output>
    <div class="buttons"><button id="recordSteerPoint">记录当前位置</button><button id="removeSteerPoint">删除所选点</button><button id="clearSteerPoints">清除中间点</button><button type="button" id="undoSteerPoint" disabled>撤销上次修改</button></div>
    <p id="steerPointSummary"></p><p id="steerPointNote" role="status"></p></details>
    <details id="steerReturn"><summary style="cursor:pointer">测量转向往返差（可选）</summary>
    <p>选择一个实体刻度。先转到刻度左边，再向右靠近刻度，保持半秒后记录。再从右边靠近同一刻度，保持半秒后记录。两次都要从距刻度至少单侧行程的 12.5% 处出发。请按实体标记对齐，不要按屏幕读数对齐。</p>
    <label class="row">测量刻度<select id="returnTarget"></select></label>
    <output id="returnLive" aria-live="off"></output>
    <div class="buttons"><button id="recordReturn" disabled>记录靠近方向和读数</button><button id="resetReturn">重新测量</button></div>
    <p id="returnResult" role="status"></p><small>测量不会修改校准。两侧记录齐全后，保存诊断报告可带上本次测量。结果包含手动对齐误差，无法单独测出机械间隙。</small></details>
    <p id="pedalTravelHelp">松开扳机、踏板或手刹半秒后点击校准。踩到底并保持半秒，再松开半秒，即可核对并保存行程。也可以看到「已采到」后保持踩到底并确认。</p>
    <p id="rangeHint" hidden></p>
    <div class="buttons"><button id="calibrateThrottle">校准油门</button><button id="calibrateBrake">校准刹车</button><button id="calibrateHand">校准手刹</button><button id="cancelPedal" hidden>取消本次校准</button><button id="clearRanges">清除踏板和手刹校准</button></div><p id="rangeNote" role="status"></p><output id="rangeProgress" aria-live="off" hidden></output>
    <details id="combinedPedals" hidden><summary style="cursor:pointer">油门与刹车共用一根轴</summary>
    <p>仅适用于踩油门和刹车时同一轴向相反方向移动的设备。分别踩到底，两侧与松开位置的原始差值都要达到 0.20。保存后将覆盖主设备的油门和刹车分配及行程。</p>
    <label class="row">共用轴<select id="combinedAxis"></select></label><output id="combinedReading" aria-live="off"></output>
    <div id="combinedPreview" hidden><label class="row">油门预览<meter min="0" max="1" id="combinedThrottle"></meter><output id="previewThrottle" aria-live="off"></output></label>
    <label class="row">刹车预览<meter min="0" max="1" id="combinedBrake"></meter><output id="previewBrake" aria-live="off"></output></label></div>
    <div class="buttons"><button id="combinedDetect" aria-pressed="false">识别共用轴</button><button id="combinedStep" aria-describedby="combinedNote combinedProgress">开始共轴校准</button><button id="combinedCancel" hidden>取消共轴校准</button></div><p id="combinedNote" role="status"></p><output id="combinedProgress" aria-live="off" hidden></output></details>
    <p id="motorInfo"></p><div class="row pulseRow"><label for="pulseType">模拟路感</label><select id="pulseType" aria-describedby="pulseRequest"></select><div class="buttons"><button id="pulsePreview" aria-describedby="pulseRequest">体验</button></div></div>
    <div id="pulseRequest" role="group" aria-label="模拟振动请求预览" aria-live="off" hidden></div>
    <div class="buttons"><button id="vibrate">试振</button></div><p id="padNote" role="status"></p>
    <div class="buttons" id="profileActions"><button id="defaultPad">恢复默认</button><button id="exportPad">导出当前配置</button><button id="importPad">导入配置</button><button id="undoProfile">撤销覆盖</button><input id="importProfile" type="file" accept="application/json,.json" hidden></div>
    <p id="profileNote" role="status" tabindex="-1" style="overflow-wrap:anywhere"></p><div id="profilePreview" hidden><div id="profileDiff" class="raw" style="white-space:pre-wrap"></div>
    <label id="confirmTargetRow" class="row" hidden><input id="confirmTarget" type="checkbox">我已核对目标手柄的配置编号与输入布局。</label>
    <div class="buttons"><button id="cancelProfile" aria-describedby="profileDiff">取消导入</button><button id="applyProfile" aria-describedby="profileDiff">确认覆盖当前配置</button></div></div></div>`
  const layoutHint=get('layoutHint')
  if(!pad)layoutHint.textContent='浏览器识别到按键或轴后即可分配操作。'
  else{
    let help='请逐项识别转向、油门和刹车，核对轴与按键编号后再校准行程。'
    if(!activeLayout.axes)help='此设备仅提供按键。请分配「按键左转」与「按键右转」，或使用键盘 A 和 D。'
    else if(!activeLayout.buttons)help='此设备仅提供轴。若是独立踏板，请先把「转向」设为「未分配」，再分配并校准油门和刹车，最后切回方向盘配对分体踏板。'
    else if(activeLayout.mapping==='standard')help='默认左摇杆转向，RT 加速，LT 刹车，A 手刹，Y 视角，X 复位，Start 开始或暂停。'
    layoutHint.textContent=`${layoutName(activeLayout)}。${help}设置按设备和布局单独保存。`
  }
  const discardPreview=backupControls()
  const bindingNotes={}
  const saveTarget=profileKey,calibrationPort=activeIndex,saveNote=get('saveNote'),retrySave=get('retryPadSave')
  const currentPanel=()=>saveNote.isConnected&&get('dialog').open&&saveTarget===profileKey&&calibrationPort===activeIndex
  const calibrationReady=()=>currentPanel()&&!deviceSearch&&!suspended&&!document.hidden&&activeDeviceReady()
  const clearCalibrationNotice=steering=>{
    const notice=get('calibrationInterrupted')
    if(steering!==undefined&&steering!==(notice.dataset.label==='转向行程'))return
    delete notice.dataset.label
    notice.hidden=true;notice.textContent=''
  }
  const beginCalibration=()=>{
    clearCalibrationNotice()
    discardPreview()
  }
  const resetForDeviceChange=()=>{
    if(learning?.combined)interruptCalibration('共轴油刹')
    learning?.finish(null);refreshCalibration?.(true);discardPreview()
  }
  sensorMeters=buildSensorMeters()
  function showWarnings(){
    for(const note of Object.values(bindingNotes)){
      if(!note.dataset.conflict||note===learning?.note)continue
      note.hidden=true;note.textContent='';delete note.dataset.conflict
    }
    const warnings=get('mappingWarnings')
    warnings.textContent=pad?[layoutNotice,...releaseWarnings(config,!!pedalSource),...mappingWarnings(config,pad,!!pedalSource)].filter(Boolean).join('\n'):''
    warnings.hidden=!warnings.textContent
  }
  showWarnings()
  get('readInputs').onclick=()=>{if(currentPanel())announceInput()}
  const find=get('findPad')
  find.onclick=()=>{
    if(!currentPanel())return
    if(deviceSearch){endDeviceSearch('查找已取消，未更改所选手柄。');return}
    if(suspended||document.hidden||dirtyList||disconnected)return
    resetForDeviceChange()
    deviceSearch=searchByControl(devices,performance.now(),message=>{get('findNote').textContent=message},(key,pad)=>loadProfile(keyForLayout(key,pad)))
    find.textContent='取消查找';find.setAttribute('aria-pressed','true')
    get('padOptions').inert=true
    get('findNote').textContent='请在 12 秒内，松开再按住目标手柄上的任意按键。也可转动方向盘、踩下踏板或按住短行程扳机，保持半秒再回到起始位置。'
  }
  showDevices()
  get('pedalSource').onchange=event=>{
    if(!currentPanel())return
    if(!event.target.value){showPedalSource();return}
    const index=Number(event.target.value)
    if(!pairPedals(index)){
      showPedalSource()
      const note=get('pedalPairingNote')
      note.hidden=false
      note.textContent=suspended||document.hidden?'未切换踏板来源。请返回游戏窗口后重试。':deviceSearch?'请先结束手柄查找，再选择踏板来源。':'未切换踏板来源。请确认设备连接，等待读数恢复后重新选择。'
      return
    }
    updateRestButton()
    showWarnings()
    resetForDeviceChange()
  }
  resetDiagnostics()
  const panel=get('sensorPanel')
  const hudToggle=get('padFeedbackHudToggle')
  hudToggle.checked=roadHud.enabled
  hudToggle.onchange=()=>{
    if(!currentPanel())return
    roadHud.enabled=hudToggle.checked
    roadHud.clear()
    const note=get('padFeedbackHudNote')
    note.hidden=save('padFeedbackHud',roadHud.enabled)
    note.textContent=note.hidden?'':'未能保存显示选项，本次游戏中仍会生效。'
  }
  panel.open=expanded
  panel.ontoggle=()=>{
    if(!panel.isConnected)return
    if(!panel.open)resetDiagnostics()
  }
  showSnapshot()
  const sampling=()=>diagnostics&&panel.open&&calibrationReady()&&valid(performance.now()-diagnostics.now,0,sampleGap)
  get('clearMotorTiming').onclick=()=>{
    if(!currentPanel()||!sampling())return
    // A still-pending request belongs to the previous run, even if it finishes later.
    diagnostics.motorTimings=motorTimings={}
    diagnostics.paint=0
    get('clearMotorTiming').disabled=true
    get('reportNote').textContent='已清空振动耗时统计，保留本次连接的接口计数、最近请求和已记录的快照。'
  }
  get('captureSensors').onclick=()=>{
    if(!currentPanel())return
    if(sampling())rememberSensors('手动记录')
    else get('reportNote').textContent='采样已中断，请等待新读数后再记录。'
  }
  get('exportSensors').onclick=()=>{
    if(!currentPanel())return
    const note=get('reportNote'),identity=get('reportIdentity'),includeIdentity=identity.checked
    identity.checked=false
    if(!sampling()){
      note.textContent='采样已中断，请等待新读数后再保存。';return
    }
    const report=controllerReport(diagnostics,config,pad,includeIdentity)
    try{
      downloadJSON(report,`apex6-pad-diagnostics-${new Date().toISOString().replace(/[:.]/g,'-')}.json`)
      note.textContent=`已请求下载诊断报告，${includeIdentity?'本次包含':'未包含'}设备标识。`
    }catch{note.textContent='浏览器无法保存报告，请检查文件下载权限。'}
  }
  get('exportSnapshot').onclick=()=>{
    if(!currentPanel()||!sensorSnapshot)return
    const note=get('reportNote')
    get('reportIdentity').checked=false
    try{
      downloadJSON(sensorSnapshot.report,`apex6-pad-snapshot-${new Date().toISOString().replace(/[:.]/g,'-')}.json`)
      note.textContent='已请求下载快照报告，未包含设备标识。'
    }catch{note.textContent='浏览器无法保存报告，请检查文件下载权限。'}
  }
  get('clearSnapshot').onclick=()=>{
    if(!currentPanel())return
    sensorSnapshot=null;showSnapshot()
  }
  get('resetDiagnostics').onclick=()=>{if(currentPanel())resetDiagnostics()}
  const restButton=get('pairedPedalRest')
  function updateRestButton(){
    restButton.hidden=!!pedalSource||!config.throttleRange||!config.brakeRange||!!sharedTravelFields()
  }
  const readyForSuggestion=()=>{
    if(!sampling())return false
    const timing=reportTiming(diagnostics,recentSamples(diagnostics))
    if(!timing.duplicates&&clockReliable(timing.timestamp))return true
    get('deadNote').textContent='当前设备的时间戳异常，未更改设置。请重新操作后静置两秒再试。'
    return false
  }
  restButton.onclick=()=>{
    if(!readyForSuggestion()||pedalSource||sharedTravelFields()||learning||capture||travel)return
    const note=get('deadNote'),now=performance.now(),readings={}
    const current=matchingSnapshot(controllerSnapshot(),device,activeIndex,pad,activeLayout)
    for(const field of pedalFields){
      const code=config[field],raw=rawInput(code,current)
      const reading=windowStats(diagnostics.values[monitored.indexOf(field)],diagnostics.times,now)
      if(!valid(raw,reading.minimum,reading.maximum)||buttonPressed(code,current)&&!allowsPressedRest(config[field+'Range']))break
      readings[field]=reading
    }
    const ranges=pairedRestRanges(config,readings)
    if(!ranges){
      note.textContent='未修改行程。请松开两只独立踏板并静置两秒。若偏差超过原行程的 8%，请分别重新校准。'
      return
    }
    beginCalibration()
    Object.assign(config,ranges)
    for(const field of pedalFields)releaseRequired.add(field)
    showRanges();persist();resetDiagnostics()
    note.textContent='已校正油门和刹车的松开位置，保留满行程和中间点。请再踩放一次核对输出。'
  }
  for(const field of pedalFields){
    const button=get('applyDead'+field)
    button.onclick=()=>{
      if(!readyForSuggestion()||pedalSource||button.hidden)return
      const reading=windowStats(diagnostics.values[monitored.indexOf(field)],diagnostics.times,performance.now())
      const recommendation=pedalNoiseAssessment(reading,config,field)?.dead
      const current=rawInput(config[field]),note=get('deadNote')
      if(!recommendation||recommendation!==Number(button.dataset.value)||!Number.isFinite(current)||current<reading.minimum||current>reading.maximum){
        note.textContent=`${labels[field]}读数有变化，未修改死区。请松开后静置复测。`
        return
      }
      const slider=get('adjust'+field+'Dead'),old=config[field+'Dead']
      slider.value=recommendation
      slider.dispatchEvent(new Event('input'))
      button.hidden=true
      note.textContent=`${labels[field]}死区已从 ${Math.round(old*100)}% 调至 ${Math.round(recommendation*100)}%。`
    }
  }
  get('applyDamping').onclick=()=>{
    const button=get('applyDamping')
    if(!readyForSuggestion()||button.hidden)return
    const {damping}=diagnosticSummary(diagnostics),raw=rawInput(config.steer)
    const current=wheelTarget(config,diagnostics.car,calibratedInput(config,'steer',raw))
    const note=get('deadNote')
    if(!damping||damping.band!==Number(button.dataset.value)||!Number.isFinite(raw)||!valid(current,damping.minimum,damping.maximum)){
      note.textContent='当前转向读数发生变化，未调整中段抑抖。请保持固定转角两秒后重试。';return
    }
    const slider=get('adjuststeerDamping')
    slider.value=damping.band;slider.dispatchEvent(new Event('input'))
    button.hidden=true;diagnostics.paint=0
    note.textContent=`已采用 ${(100*config.steerDamping).toFixed(1)}% 转向中段抑抖。若细微修正跟随较慢，可在「转向响应与角度」中调低或关闭。`
  }
  get('applyDead').onclick=()=>{
    if(!readyForSuggestion())return
    const reading=windowStats(diagnostics.values[monitored.indexOf('steer')],diagnostics.times,performance.now())
    const noise=steeringNoise(reading,config),current=rawInput(config.steer),note=get('deadNote')
    const withinNoise=noise&&valid(current,-1,1)&&withinSteeringBand(config,current,noise.dead)
    if(!noise||noise.dead<=config.dead||noise.dead!==Number(get('applyDead').dataset.value)||!withinNoise){
      note.textContent='当前读数发生变化，未修改死区。请回正后静置复测。'
      return
    }
    const slider=get('adjustdead'),old=config.dead
    slider.value=noise.dead
    slider.dispatchEvent(new Event('input'))
    get('applyDead').disabled=true
    note.textContent=`中心死区已从 ${Math.round(old*100)}% 调至 ${Math.round(config.dead*100)}%。可用下方中心死区滑块微调。`
  }
  get('useDiagnosticCenter').onclick=()=>{
    if(!readyForSuggestion())return
    const index=monitored.indexOf('steer'),reading=windowStats(diagnostics.values[index],diagnostics.times,performance.now())
    const current=rawInput(config.steer)
    if(!stableCenter(reading)||!Number.isFinite(current)||Math.abs(current-reading.mean)>0.025)return
    learning?.finish(null)
    clearCalibrationNotice(true)
    endTravel()
    pointHistory.reset()
    config.center=reading.mean;delete config.steerPoints
    resetSteeringGuard();persist();showSteering();resetDiagnostics()
    get('steerNote').textContent='已采用诊断中点 '+config.center.toFixed(3)+'。方向盘端点若不对称，请重新记录左右满行程。'
  }
  get('deviceList').onchange=event=>{
    if(!currentPanel())return
    endDeviceSearch('')
    if(!event.target.value){showDevices();return}
    if(event.target.value==='-2')return
    if(event.target.value==='-1'&&pedalSource&&pad){showDevices();return}
    const target=devices.find(item=>item.index===+event.target.value)
    if(event.target.value!=='-1'&&(!target||target.pad.connected===false)){
      showDevices()
      get('findNote').textContent='所选接口已断开，保留原选择。请重新选择设备。'
      return
    }
    resetForDeviceChange()
    get('padOptions').inert=true
    find.disabled=true
    selected=target?.key||''
    if(!target){pendingDevice=null;pedalSource=null}
    dirtyList=true
  }
  function showSaveStatus(retried=false){
    const pending=unsavedProfiles.has(saveTarget)
    retrySave.hidden=!pending
    saveNote.hidden=!pending&&!retried
    saveNote.textContent=pending?`${retried?'重新保存失败。':''}当前布局的配置仅在本页生效，刷新后会丢失。请允许浏览器存储后重新保存，或导出配置备份。`:retried?'已保存当前布局的映射和校准。':''
  }
  showSaveStatus()
  retrySave.onclick=()=>{
    if(!currentPanel()||!unsavedProfiles.has(saveTarget))return
    const saved=storeProfile()
    showSaveStatus(true)
    if(saved)saveNote.focus()
  }
  const persist=()=>{
    if(!device)return
    showWarnings()
    discardPreview()
    storeProfile()
    showSaveStatus()
  }
  const steeringAxis=()=>calibrationReady()?rawInput(config.steer):undefined
  const points={steer:{},throttle:{},brake:{},hand:{}}
  let latestPedalReturn=null
  const refreshPedalLinearity=bindPedalLinearity({profile:config,labels,canEdit:field=>!capture&&!travel&&!learning&&canCalibrate(field),
    onReturn(record){
      latestPedalReturn=record
      if(diagnostics){diagnostics.pedalReturn=record;diagnostics.paint=0}
    },
    read(field,range){
      const point=points[field],value=mappedPedal(field)
      const stable=point.code===config[field]&&Math.max(point.high,value)-Math.min(point.low,value)<=Math.min(.02,Math.abs(range.full-range.rest)*.025)
      return {value,low:point.low,high:point.high,mean:stable?confirmedPoint(point,value,performance.now()):null,output:calibratedInput(config,field,rawInput(config[field]))}
    },
    save(field,range){
      const proposed={...config,[field+'Range']:range}
      const conflict=releaseWarnings(proposed,!!pedalSource)[0]||auxiliaryOverlap(proposed,field)||
        (pedalFields.includes(field)&&inputChannel(config.throttle)===inputChannel(config.brake)&&pedalOverlap(proposed))
      if(conflict)return conflict
      beginCalibration();config[field+'Range']=range
      guardPrimaryInput(field);clearBindingNote(field);persist();showRanges();resetDiagnostics()
    }})
  const axisPoints=[]
  function axisBaseline(field){
    const axes=Array.from(pad.axes),axisRecovery=new Map()
    const now=performance.now()
    for(const [index,value] of axes.entries()){
      const point=axisPoints[index]
      if(!point?.ready||now-point.last>sampleGap){
        if(point&&now-point.stableAt<=sampleGap)axes[index]=point.stableValue
        axisRecovery.set(index,{baseline:{}})
        continue
      }
      const rest=clamp(point.sum/point.count,point.low,point.high)
      axes[index]=rest
      if(!valid(value,-1,1)||Math.abs(value-rest)>0.04)axisRecovery.set(index,{rest})
    }
    if(field==='drs'&&/^[pnfr]/.test(config.drs)){
      const index=Number(config.drs.slice(1)),mode=config.drs[0]
      if(index<axes.length&&!axisAtRest(mode,axes[index])){
        const rest=mode==='f'?-1:mode==='r'?1:0
        axes[index]=rest
        axisRecovery.set(index,{rest,releaseMode:mode})
      }
    }
    if(field==='steer'&&config.steer!=='-'){
      const index=Number(config.steer.slice(1)),rest=config.center
      const tolerance=Math.min(0.04,0.1*(rest-config.steerLow),0.1*(config.steerHigh-rest))
      if(index<axes.length){
        const current=confirmedPoint(points.steer,axes[index],performance.now())
        axes[index]=rest
        if(current===null||Math.abs(current-rest)>tolerance||Math.abs(pad.axes[index]-rest)>tolerance)axisRecovery.set(index,{rest,tolerance})
        else axisRecovery.delete(index)
      }
    }
    return {axes,axisRecovery}
  }
  function stableSteering(){
    const value=confirmedPoint(points.steer,steeringAxis(),performance.now())
    if(value===null)get('steerNote').textContent='转向读数还不稳定。请保持当前位置，稍后再记录。'
    return value
  }
  const reversed=()=>config.steer[0]==='i'
  const returnPanel=get('steerReturn'),returnTarget=get('returnTarget'),recordReturn=get('recordReturn')
  let approach={},returnPair={}
  function resetReturn(){
    approach={};returnPair={target:+returnTarget.value}
    recordReturn.disabled=true
    get('returnLive').textContent=''
    get('returnResult').textContent=''
    if(diagnostics){delete diagnostics.steeringReturn;diagnostics.paint=0}
  }
  function returnLabels(){
    const selected=returnTarget.value||'0'
    returnTarget.replaceChildren()
    for(const target of [0,-0.25,-0.5,-0.75,0.25,0.5,0.75]){
      const degrees=config.wheelTravel?`（${Math.abs(target)*config.wheelTravel/2}°）`:''
      const title=target===0?'中点':`${target<0?'向左':'向右'} ${Math.abs(target)*100}%${degrees}`
      returnTarget.add(new Option(title,target))
    }
    returnTarget.value=selected;resetReturn()
  }
  returnTarget.onchange=resetReturn
  get('resetReturn').onclick=resetReturn
  returnPanel.ontoggle=()=>{approach={};recordReturn.disabled=true}
  function updateReturn(raw,now){
    const fraction=Number.isFinite(raw)?steeringFraction(config,raw)*(reversed()?-1:1):NaN
    const ready=trackSteeringApproach(approach,fraction-returnPair.target,now)
    const mean=ready?confirmedPoint(points.steer,raw,now):null
    const side=approach.direction<0?'left':'right',title=side==='left'?'左':'右'
    const point=Number.isFinite(mean)?{low:Math.min(raw,points.steer.low),mean,high:Math.max(raw,points.steer.high)}:null
    const enabled=!!point&&!!steeringReturnSample(config,returnPair.target,point)
    const prompt=approach.direction?`从${title}侧靠近，${enabled?'可记录。':point?'请对准实体刻度并减小晃动。':'回到实体刻度并保持半秒。'}`:'先向刻度任一侧转动至少单侧行程的 12.5%。'
    const display=Number.isFinite(fraction)?`修正行程 ${(100*fraction).toFixed(1)}%　${prompt}`:'当前转向读数不可用。'
    if(get('returnLive').textContent!==display)get('returnLive').textContent=display
    if(recordReturn.disabled===enabled)recordReturn.disabled=!enabled
    if(enabled)return {side,title,point}
  }
  recordReturn.onclick=()=>{
    if(!returnPanel.open||!calibrationReady())return
    const capture=updateReturn(steeringAxis(),performance.now())
    if(!capture)return
    returnPair[capture.side]=capture.point
    approach={};recordReturn.disabled=true
    const result=steeringReturnSummary(config,returnPair)
    get('returnResult').textContent=result?describeSteeringReturn(result):`已记录从${capture.title}侧靠近的读数 ${capture.point.mean.toFixed(5)}。请从${capture.side==='left'?'右':'左'}侧靠近同一刻度。`
    if(diagnostics){diagnostics.steeringReturn=result?returnPair:undefined;diagnostics.paint=0}
  }
  function calibrationCountdown(output){
    let lastState='',lastSeconds=0
    return (remaining,state='')=>{
      const seconds=remaining===undefined?0:Math.max(1,Math.ceil(remaining/1000))
      if(seconds===lastSeconds&&state===lastState)return
      lastSeconds=seconds;lastState=state
      output.textContent=seconds?`${state}本步剩余 ${seconds} 秒。`:''
      output.hidden=!seconds
    }
  }
  const travelCountdown=calibrationCountdown(get('travelProgress')),rangeCountdown=calibrationCountdown(get('rangeProgress'))
  const startTravel=get('startTravel'),applyTravel=get('applyTravel'),travelNote=get('travelNote')
  let travel=null
  function endTravel(message=''){
    travel=null
    travelCountdown()
    startTravel.setAttribute('aria-pressed','false')
    startTravel.textContent='往返采集左右行程'
    applyTravel.disabled=true;applyTravel.hidden=true
    travelNote.textContent=message
  }
  function updateTravel(){
    const value=steeringAxis(),now=performance.now(),remaining=travel.start+30000-now
    if(!recordSteeringTravel(travel,value,now)){
      endTravel(remaining<0?'转向采集已超时，仍保留原行程。':'转向信号异常，仍保留原行程。');return
    }
    travelCountdown(remaining)
    const text=steeringTravelStatus(travel,reversed())
    if(text!==travelNote.textContent)travelNote.textContent=text
    applyTravel.disabled=!travel.ready
  }
  startTravel.onclick=()=>{
    if(!currentPanel())return
    if(travel){endTravel('已取消采集，原行程不变。');return}
    const center=config.center
    const tolerance=Math.min(0.04,0.1*(center-config.steerLow),0.1*(config.steerHigh-center))
    const current=steeringAxis(),point=points.steer
    if(confirmedPoint(point,current,performance.now())===null||Math.min(current,point.low)<center-tolerance||Math.max(current,point.high)>center+tolerance){
      travelNote.textContent='请先回正并保持半秒。若方向盘已回正，请先记录中点。';return
    }
    learning?.finish(null);showRanges();beginCalibration()
    travel={center,low:center,high:center,start:performance.now()}
    startTravel.textContent='取消采集';startTravel.setAttribute('aria-pressed','true')
    applyTravel.hidden=false
    updateTravel()
  }
  applyTravel.onclick=()=>{
    if(!travel)return
    updateTravel()
    if(!travel?.ready)return
    pointHistory.reset()
    config.steerLow=travel.low;config.steerHigh=travel.high
    delete config.steerPoints
    resetSteeringGuard()
    endTravel('已采用新行程。请左右转动，核对输出能否达到 100%。')
    persist();showSteering();resetDiagnostics();startTravel.focus()
  }
  function enableSteeringPoints(enabled){
    for(const id of ['zero','steerLeft','steerRight','recordSteerPoint'])get(id).disabled=!enabled
  }
  const pointPanel=get('steerLinearity'),pointSelect=get('steerPointTarget')
  const pointNote=get('steerPointNote'),pointLive=get('steerPointLive')
  const previewSteer=bindSteeringPreview(pointLive)
  const pointHistory=steeringPointHistory(),undoPoint=get('undoSteerPoint')
  const canUndoPoint=()=>pointHistory.available(config)&&calibrationReady()&&!learning&&!travel&&!capture&&Number.isFinite(steeringAxis())
  const selectedPoint=()=>steeringPointIndex(config,Number(pointSelect.value))
  function markDifference(fraction){
    const difference=fraction-Number(pointSelect.value)/4
    const unit=config.wheelTravel?'°':'%'
    const size=Math.abs(difference)*(config.wheelTravel?config.wheelTravel/2:100)
    if(size<0.05)return '与所选刻度相差小于 0.05'+unit
    return `相对所选刻度偏${difference<0?'左':'右'} ${size.toFixed(1)}${unit}`
  }
  function updatePointLabels(){
    const selected=pointSelect.value||'-2'
    pointSelect.replaceChildren()
    for(const target of [-1,-2,-3,1,2,3]){
      const angle=config.wheelTravel?`（${Math.abs(target)*config.wheelTravel/8}°）`:''
      pointSelect.add(new Option(`${target<0?'向左':'向右'} ${Math.abs(target)*25}%${angle}`,target))
    }
    pointSelect.value=selected
    returnLabels()
  }
  function pointSummary(message=''){
    get('steerPointSummary').textContent=steeringPointsSummary(config)
    get('removeSteerPoint').disabled=!Number.isFinite(config.steerPoints?.[selectedPoint()])
    get('clearSteerPoints').disabled=!config.steerPoints
    undoPoint.disabled=!canUndoPoint()
    pointNote.textContent=message
  }
  function commitSteerPoints(message){
    resetSteeringGuard();persist();resetDiagnostics();pointSummary(message);resetReturn()
  }
  function savePoints(knots,message){
    if(!pointHistory.apply(config,knots)){pointSummary('中间点未改变。');return}
    commitSteerPoints(message)
  }
  undoPoint.onclick=()=>{
    if(!canUndoPoint()||!pointHistory.undo(config))return
    commitSteerPoints('已恢复上次修改前的转向中间点。请回正方向盘后再驾驶。')
  }
  updatePointLabels()
  pointSelect.onchange=()=>pointSummary()
  get('recordSteerPoint').onclick=()=>{
    if(!calibrationReady())return
    const current=steeringAxis(),value=confirmedPoint(points.steer,current,performance.now())
    const {knots,error}=steeringPointProposal(config,selectedPoint(),current,value,points.steer)
    if(error){pointNote.textContent=error;return}
    learning?.finish(null);endTravel();clearCalibrationNotice(true)
    savePoints(knots,'已记录'+pointSelect.selectedOptions[0].text+'。死区和曲线指数仍会影响最终输出。')
  }
  get('removeSteerPoint').onclick=()=>{
    if(!calibrationReady()||!config.steerPoints)return
    const knots=config.steerPoints.slice()
    knots[selectedPoint()]=null
    savePoints(knots,'已删除所选中间点。')
  }
  get('clearSteerPoints').onclick=()=>{
    if(calibrationReady())savePoints(null,'已清除中间点，保留转向中点和两端。')
  }
  function showSteering(available=Number.isFinite(steeringAxis())){
    resetReturn()
    startTravel.disabled=!available
    pointSummary()
    enableSteeringPoints(available&&points.steer.ready)
    const left=reversed()?config.steerHigh:config.steerLow,right=reversed()?config.steerLow:config.steerHigh
    get('steerNote').textContent=available?`左 ${left.toFixed(3)}　中 ${config.center.toFixed(3)}　右 ${right.toFixed(3)}`:pad&&config.steer!=='-'?'转向读数暂不可用，请等待信号恢复。':'请连接手柄并分配转向轴。'
  }
  function clearSteering(){
    clearCalibrationNotice(true)
    endTravel()
    resetSteeringGuard()
    pointHistory.reset()
    config.center=0;config.steerLow=-1;config.steerHigh=1
    delete config.steerPoints
    showSteering()
  }
  const clearSteer=get('clearSteer'),clearRanges=get('clearRanges')
  clearSteer.disabled=clearRanges.disabled=!calibrationReady()
  clearSteer.onclick=()=>{
    if(!calibrationReady())return
    if(learning?.field==='steer')learning.finish(null)
    clearSteering();persist();resetDiagnostics()
  }
  get('zero').onclick=()=>{
    if(!calibrationReady()){showSteering(false);return}
    learning?.finish(null)
    endTravel()
    const center=stableSteering()
    if(center===null)return
    if(Math.abs(center)>0.65){get('steerNote').textContent='请将转向轴回正后再记录中点。';return}
    if(!fitsSteeringRange(center)){
      get('steerNote').textContent='新中点距已记录端点不足 0.1，原中点和行程已保留。请先回正，或清除旧校准后重新记录。';return
    }
    clearCalibrationNotice(true)
    pointHistory.reset()
    config.center=center;delete config.steerPoints
    resetSteeringGuard();persist();showSteering();resetDiagnostics()
  }
  for(const [id,side] of [['steerLeft',-1],['steerRight',1]])get(id).onclick=()=>{
    if(!calibrationReady()){showSteering(false);return}
    learning?.finish(null)
    endTravel()
    if(!Number.isFinite(steeringAxis())){showSteering();return}
    const value=stableSteering(),direction=reversed()?-side:side
    if(value===null)return
    if((value-config.center)*direction<minimumTravel){
      get('steerNote').textContent=`请向${side<0?'左':'右'}打满后再记录。方向不符时，请切换转向轴的正常或反向模式。`
      return
    }
    clearCalibrationNotice(true)
    pointHistory.reset()
    config[direction<0?'steerLow':'steerHigh']=value
    if(config.steerPoints){
      const first=direction<0?0:3
      config.steerPoints.fill(null,first,first+3)
      if(!config.steerPoints.some(Number.isFinite))delete config.steerPoints
    }
    resetSteeringGuard();persist();showSteering();resetDiagnostics()
  }
  const pedals={throttle:get('calibrateThrottle'),brake:get('calibrateBrake'),hand:get('calibrateHand')}
  function clearBindingNote(field){
    const note=bindingNotes[field]
    delete note.dataset.conflict
    note.hidden=true;note.textContent=''
    if(pedalFields.includes(field))combinedNote.textContent=''
  }
  const canCalibrate=field=>calibrationReady()&&(field!=='hand'||usesHandAxis(config))&&Number.isFinite(rawInput(config[field]))
  function refreshHandControls(){
    get('adjustpressureHand').disabled=!config.analogHand
    get('adjusthandDead').disabled=!usesHandAxis(config)
    sensorMeters=buildSensorMeters()
    resetDiagnostics()
  }
  let capture=null
  showSteering()
  const cancelPedal=get('cancelPedal')
  const rangeHint=get('rangeHint')
  let rangeHintReady
  function showRangeHint(ready=calibrationReady()){
    rangeHintReady=ready
    const hints=[]
    if(!ready)hints.push('请先连接手柄，等待读数恢复。')
    else for(const field of Object.keys(pedals)){
      if(config[field]==='-')hints.push(`${labels[field]}尚未分配。`)
      else if(field==='hand'&&!usesHandAxis(config))hints.push('手刹按开关处理。请开启「模拟手刹」并分配轴，压敏按键还需开启「按键式扳机连续手刹」。')
      else if(!Number.isFinite(rawInput(config[field])))hints.push(`${labels[field]}读数异常，请核对分配。`)
    }
    rangeHint.textContent=hints.join('')
    rangeHint.hidden=!hints.length
  }
  function showRanges(changedField){
    updateRestButton()
    const keepCapture=changedField&&capture&&capture.field!==changedField
    const interrupted=changedField&&capture&&!keepCapture
    if(!keepCapture){
      capture=null
      rangeCountdown()
      cancelPedal.hidden=true
    }
    showRangeHint()
    clearRanges.textContent=sharesFullAxis(config)?'清除行程并解除共轴油刹绑定':'清除踏板和手刹校准'
    const notes=[]
    for(const [field,button] of Object.entries(pedals)){
      if(keepCapture&&field!==changedField)continue
      const range=config[field+'Range']
      button.setAttribute('aria-describedby','rangeHint rangeNote rangeProgress')
      button.disabled=!canCalibrate(field)||!points[field].ready
      button.textContent='校准'+labels[field]
      if(field==='hand'&&!usesHandAxis(config))continue
      if(range)notes.push(`${labels[field]} ${Math.round(range.rest*100)}% → ${Math.round(range.full*100)}%${range.points?'，已校准 '+pedalPointList(range).length+' 个中间点':''}`)
    }
    if(interrupted)notes.unshift(`${labels[changedField]}已重新分配，本次采集已取消。`)
    if(!keepCapture)get('rangeNote').textContent=notes.join('　')
  }
  function discardPedal(reason){
    const field=capture.field
    showRanges()
    get('rangeNote').textContent=`${labels[field]}校准${reason}，仍保留原行程。`
    return field
  }
  cancelPedal.onclick=()=>{
    if(!capture||!currentPanel())return
    const field=discardPedal('已取消')
    pedals[field].focus()
  }
  for(const [field,button] of Object.entries(pedals))button.onclick=()=>{
    if(!currentPanel())return
    if(travel)endTravel()
    learning?.finish(null)
    if(!canCalibrate(field)){
      if(capture)discardPedal('已中止')
      else showRanges()
      return
    }
    const value=mappedPedal(field),note=get('rangeNote')
    if(capture&&performance.now()>capture.deadline){discardPedal('已超时');return}
    if(capture?.field!==field){
      const rest=confirmedPoint(points[field],value,performance.now())
      if(rest===null){note.textContent=`${labels[field]}读数还不稳定。请完全松开并保持半秒，再点击校准。`;return}
      showRanges();beginCalibration()
      capture={field,rest,deadline:performance.now()+30000}
      rangeCountdown(30000)
      cancelPedal.hidden=false
      button.textContent='确认'+labels[field]+'满行程'
      note.textContent=`已记录松开位置 ${Math.round(rest*100)}%。请在 30 秒内将${labels[field]}按到底，保持半秒后松开，或直接确认。`
    }else{
      const now=performance.now(),range=returnedPedal(capture,value,now)
      const issue=range?'':pedalTravelIssue(capture,value,now)
      if(issue){note.textContent=issue;return}
      const proposed=range??{rest:capture.rest,full:capture.heldValue}
      const saved=config[field+'Range']
      if(saved&&(saved.full-saved.rest)*(proposed.full-proposed.rest)<0&&pedalPosition(proposed.rest,saved)>0.85&&pedalPosition(proposed.full,saved)<0.15){
        if(!range){note.textContent=`${labels[field]}方向与原行程相反，请完全松开后核对。`;return}
        if(capture.confirmReverse!==range.full){
          capture.confirmReverse=range.full
          button.textContent=`确认反转${labels[field]}行程`
          note.textContent=`${labels[field]}与原校准方向相反。松开 ${(range.rest*100).toFixed(1)}%，按到底 ${(range.full*100).toFixed(1)}%。请核对后再次确认，取消可保留原行程。`
          return
        }
      }
      if(pedalFields.includes(field)&&/^[pnfr]/.test(config.throttle)&&/^[pnfr]/.test(config.brake)&&config.throttle.slice(1)===config.brake.slice(1)){
        const conflict=pedalOverlap({...config,[field+'Range']:proposed})
        if(conflict){
          discardPedal('未保存')
          note.textContent=conflict+'原行程已保留。'
          return
        }
      }
      config[field+'Range']=proposed
      clearBindingNote(field)
      guardPrimaryInput(field)
      persist();showRanges()
      const warning=auxiliaryOverlap(config,field)
      if(warning)note.textContent+=' '+warning
    }
  }
  clearRanges.onclick=()=>{
    if(!calibrationReady())return
    clearCalibrationNotice(false)
    cancelCombined()
    if(pedals[learning?.field])learning.finish(null)
    const unpair=sharesFullAxis(config)
    if(unpair){
      for(const field of pedalFields){
        config[field]='-';get('map'+field).value='-';guardPrimaryInput(field)
      }
      showTriggerMapping()
    }
    for(const field of Object.keys(pedals)){
      clearBindingNote(field)
      if(config[field+'Range'])guardPrimaryInput(field)
      delete config[field+'Range']
    }
    persist();showRanges();resetDiagnostics()
    if(unpair){
      get('combinedNote').textContent=''
      get('rangeNote').textContent='已解除共轴油刹绑定，避免松开时两侧同时生效。请重新分配油门和刹车。'
    }
  }
  showRanges()
  const combined=get('combinedPedals'),axis=get('combinedAxis'),step=get('combinedStep'),cancel=get('combinedCancel')
  const detect=get('combinedDetect'),combinedNote=get('combinedNote'),combinedReading=get('combinedReading')
  const combinedCountdown=calibrationCountdown(get('combinedProgress'))
  if(pad?.axes.length){
    combined.hidden=false
    for(let index=0;index<pad.axes.length;index++)axis.add(new Option('A'+index,index))
    const prior=config.throttle
    if(/^[pnfr]/.test(prior)&&Number(prior.slice(1))<pad.axes.length)axis.value=prior.slice(1)
  }
  function cancelCombined(){if(currentPanel()&&(learning?.combined||learning?.detectAxis))learning.finish(null)}
  cancel.onclick=()=>{
    cancelCombined()
    step.focus()
  }
  combined.ontoggle=()=>{if(combined.isConnected&&!combined.open)cancelCombined()}
  axis.onchange=()=>{cancelCombined();combinedNote.textContent=''}
  detect.onclick=()=>{
    if(learning?.detectAxis){cancelCombined();return}
    if(!calibrationReady())return
    learning?.finish(null)
    if(travel)endTravel()
    showRanges();discardPreview()
    const prompt='只踩油门到底并保持半秒。这里只选择轴号，尚未更改油刹绑定。'
    detect.textContent='取消识别';detect.setAttribute('aria-pressed','true')
    combinedNote.textContent=prompt
    const started=performance.now()
    combinedCountdown(12000)
    learning={detectAxis:true,field:'throttle',...axisBaseline(),buttons:[],note:combinedNote,prompt,lastSample:started,deadline:started+12000,countdown:combinedCountdown,finish(code,message){
      learning=null
      combinedCountdown()
      detect.textContent='识别共用轴';detect.setAttribute('aria-pressed','false')
      if(code)axis.value=code.slice(1)
      combinedNote.textContent=message||(code?`已选中 A${axis.value}。请松开油门，确认刹车令读数向相反方向移动，再松开两侧开始校准。`:'已取消识别，原分配不变。')
    }}
  }
  step.onclick=()=>{
    if(!calibrationReady())return
    if(learning?.combined){learning.advance();return}
    learning?.finish(null)
    if(travel)endTravel()
    showRanges();beginCalibration()
    const index=Number(axis.value),source='A'+index
    const replacesSteering=config.steer!=='-'&&config.steer.slice(1)===axis.value
    const countdown=combinedCountdown
    let point={},rest,throttle,brake,preview,deadline=performance.now()+30000
    function finish(code,message='共轴校准已取消，原分配和行程不变。'){
      learning=null
      countdown()
      get('combinedPreview').hidden=true
      axis.disabled=false;detect.disabled=false;cancel.hidden=true;step.disabled=false
      step.textContent='开始共轴校准';combinedNote.textContent=message
    }
    function showCombinedPreview(value){
      for(const field of pedalFields){
        const label=field==='throttle'?'Throttle':'Brake'
        preview[field+'Dead']=config[field+'Dead'];preview[field+'Expo']=config[field+'Expo']
        const level=calibratedInput(preview,field,value)
        const meter=get('combined'+label),output=get('preview'+label)
        if(meter.value!==level)meter.value=level
        const percentage=Math.round(level*100)+'%'
        if(output.textContent!==percentage)output.textContent=percentage
      }
    }
    function sample(controller,now){
      const value=controller.axes[index]
      if(now>deadline){
        finish(null,`${step.textContent}已超时。请重新开始校准，原分配和行程不变。`);return false
      }
      if(now-point.last>sampleGap){
        finish(null,'共轴校准采样中断，请松开后重新开始。原分配和行程不变。');return false
      }
      if(!valid(value,-1,1)){
        finish(null,`${source} 轴信号异常，请核对设备。原分配和行程不变。`);return false
      }
      const steady=stablePedalPoint(point,value,now)
      const released=!preview||Math.abs(value-rest)<=Math.min(0.025,Math.abs(throttle-rest)*0.08,Math.abs(brake-rest)*0.08)
      if(preview)showCombinedPreview(value)
      const disabled=!steady||!released
      if(step.disabled!==disabled)step.disabled=disabled
      const state=!released?'请完全松开油门和刹车':!steady?'等待读数稳定':'读数已稳定'
      countdown(deadline-now,state+'，')
      return !step.disabled
    }
    function advance(){
      if(!sample(pad,performance.now()))return
      const value=(point.low+point.high)/2
      if(rest===undefined){
        if(Math.abs(value)>1-2*minimumTravel){combinedNote.textContent='松开位置离轴端太近，请检查是否选中了共用轴。';return}
        rest=value
        step.textContent='记录满油门';combinedNote.textContent=`${source} 松开 ${rest.toFixed(3)}。只将油门踩到底并保持半秒。`
      }else if(throttle===undefined){
        if(Math.abs(value-rest)<2*minimumTravel){combinedNote.textContent='油门与松开位置相差不足 0.20，请踩到底。';return}
        throttle=value
        step.textContent='记录满刹车';combinedNote.textContent=`${source} 油门 ${throttle.toFixed(3)}。松开油门，只将刹车踩到底并保持半秒。`
      }else if(!preview){
        brake=value
        const mapping=combinedPedals(index,rest,throttle,brake)
        if(!mapping){combinedNote.textContent='刹车需向油门的反方向移动，与松开位置相差至少 0.20。请只踩刹车。';return}
        preview={...config,...mapping}
        showCombinedPreview(pad.axes[index])
        get('combinedPreview').hidden=false
        step.textContent=replacesSteering?'解除此轴转向并保存共轴校准':'保存共轴校准'
        const warning=replacesSteering?`${source} 已用于转向。保存时会解除这根轴的转向绑定，避免踩踏板时车辆转弯。按键转向仍保留。`:''
        const overlap=pedalFields.map(field=>auxiliaryOverlap(preview,field)).join('')
        combinedNote.textContent=`${source} 松开 ${rest.toFixed(3)}，油门 ${throttle.toFixed(3)}，刹车 ${brake.toFixed(3)}。${warning}${overlap}可重新踩踏预览，确认后完全松开再保存。`
      }else{
        if(replacesSteering){
          config.steer='-';get('mapsteer').value='-'
          clearBindingNote('steer')
          clearSteering()
        }
        for(const field of pedalFields){
          clearBindingNote(field)
          config[field]=preview[field];config[field+'Range']=preview[field+'Range']
          get('map'+field).value=config[field];guardPrimaryInput(field)
        }
        persist();showRanges();showTriggerMapping();resetDiagnostics()
        finish(null,`已采用 ${source} 的共轴行程。请核对松开时油门和刹车均为 0%，分别踩到底时达到 100%。`)
        return
      }
      point={};step.disabled=true;deadline=performance.now()+30000;countdown(30000)
    }
    learning={combined:true,advance,sample,finish}
    countdown(30000)
    axis.disabled=true;detect.disabled=true;cancel.hidden=false;step.disabled=true
    step.textContent='记录松开位置'
    combinedNote.textContent=`请完全松开 ${source} 上的油门和刹车。每一步静置半秒，30 秒内点击记录。`
  }
  refreshCalibration=reset=>{
    const available=!reset&&calibrationReady()
    if(clearSteer.disabled===available)clearSteer.disabled=clearRanges.disabled=!available
    if(!learning?.combined&&(step.disabled===available||detect.disabled===available))step.disabled=detect.disabled=!available
    if(combined.open){
      const value=available?pad.axes[Number(axis.value)]:undefined
      const reading=valid(value,-1,1)?`A${axis.value} 原始读数 ${value.toFixed(3)}`:'当前轴读数不可用'
      if(combinedReading.textContent!==reading)combinedReading.textContent=reading
    }
    const now=performance.now(),steering=reset?undefined:steeringAxis()
    if(learning?.countdown)learning.countdown(learning.deadline-now)
    if(reset||!pad)axisPoints.length=0
    else for(let index=0;index<pad.axes.length;index++){
      const value=pad.axes[index]
      const point=axisPoints[index]??={}
      if(stablePedalPoint(point,value,now)){
        point.stableAt=now;point.stableValue=confirmedPoint(point,value,now)
      }
    }
    stablePedalPoint(points.steer,steering,now)
    if(reset)resetReturn()
    else if(returnPanel.open)updateReturn(steering,now)
    if(diagnostics&&returnPair.left&&returnPair.right)diagnostics.steeringReturn=returnPair
    if(reset)pointHistory.reset()
    if(pointPanel.open){
      const enabled=canUndoPoint()
      if(undoPoint.disabled===enabled)undoPoint.disabled=!enabled
      let reading='当前转向读数不可用。'
      if(Number.isFinite(steering)){
        const fraction=steeringFraction(config,steering)*(reversed()?-1:1)
        const output=calibratedInput(config,'steer',steering)
        reading=`原始 ${steering.toFixed(5)}　修正行程 ${(100*fraction).toFixed(1)}%　曲线输出 ${(100*output).toFixed(1)}%　${markDifference(fraction)}`
      }
      const mean=Number.isFinite(steering)?confirmedPoint(points.steer,steering,now):null
      const proposal=Number.isFinite(steering)?steeringPointProposal(config,selectedPoint(),steering,mean,points.steer):null
      previewSteer(config,steering,proposal,proposal?.proposed?calibratedInput(proposal.proposed,'steer',steering):0,Number(pointSelect.value)/4,returnPair)
      if(pointLive.textContent!==reading)pointLive.textContent=reading
    }
    if(travel){
      if(reset){interruptCalibration('转向行程');endTravel('采集已中止，仍保留原行程。')}
      else updateTravel()
    }
    if(startTravel.disabled===Number.isFinite(steering))showSteering(Number.isFinite(steering))
    else if(get('zero').disabled===points.steer.ready)enableSteeringPoints(points.steer.ready)
    if(capture){
      guardPrimaryInput(capture.field)
      if(reset)interruptCalibration(labels[capture.field])
      if(reset||!Number.isFinite(rawInput(config[capture.field])))discardPedal('已中止')
      else if(performance.now()>capture.deadline)discardPedal('已超时')
      else if(now-capture.last>sampleGap)discardPedal('采样中断')
      else{
        const {field}=capture,now=performance.now(),value=mappedPedal(field)
        rangeCountdown(capture.deadline-now)
        samplePedalTravel(capture,value,now)
        const range=returnedPedal(capture,value,now)
        const conflict=capture.positive&&capture.negative
        const stage=conflict?'conflict':range?'preview':capture.returned?'retry':capture.held?'held':capture.full!==undefined?'return':undefined
        if(stage!==capture.stage){
          delete capture.confirmReverse
          capture.stage=stage
          pedals[field].textContent=range?`保存${labels[field]}行程`:`确认${labels[field]}满行程`
          const note=get('rangeNote')
          if(conflict)note.textContent=pedalDirectionConflict
          else if(range)note.textContent=`${labels[field]}松开 ${(range.rest*100).toFixed(1)}%，按到底 ${(range.full*100).toFixed(1)}%。请核对行程并保存。`
          else if(capture.returned)note.textContent=`${labels[field]}已松开，但稳定读数不足本次最大行程的 85%。请再次踩到底并保持半秒，再松开。`
          else if(capture.held)note.textContent=`已采到${labels[field]} ${(capture.heldValue*100).toFixed(1)}%。若已按到底，请松开并保持半秒，或直接确认。`
          else note.textContent=`请完全松开${labels[field]}并保持半秒。`
        }
      }
    }
    let rangeHintChanged=rangeHintReady!==available
    for(const [field,button] of Object.entries(pedals)){
      const available=!reset&&canCalibrate(field)
      const point=points[field]
      if(point.available!==available){point.available=available;rangeHintChanged=true}
      if(point.code!==config[field]){point.code=config[field];point.count=0}
      const steady=stablePedalPoint(point,available?mappedPedal(field):undefined,now)
      const unavailable=!available||capture?.field!==field&&!steady
      if(unavailable!==button.disabled)button.disabled=unavailable
    }
    if(rangeHintChanged)showRangeHint(available)
    refreshPedalLinearity(reset)
    if(diagnostics&&latestPedalReturn)diagnostics.pedalReturn=latestPedalReturn
  }
  const reverseLearn=get('reverseLearn')
  get('reverseLearnRow').hidden=!pad?.buttons.length
  reverseLearn.onchange=()=>{if(currentPanel()&&learning?.saveReverse)learning.finish(null)}
  for(const [field,label] of Object.entries(labels)){
    const row=document.createElement('div');row.className='row mappingRow'
    row.innerHTML=`<label for="map${field}">${label}</label><select id="map${field}" aria-label="${label}"></select><button type="button" id="learn${field}" aria-label="识别${label}" aria-pressed="false" style="padding:8px 12px;border-radius:5px;background:var(--ice)">识别</button><output id="out${field}" aria-label="${label}输出" aria-live="off" for="map${field}"></output>`
    const learn=row.querySelector('button'),note=document.createElement('p')
    bindingNotes[field]=note
    note.setAttribute('role','status');note.hidden=true
    const progress=document.createElement('output')
    progress.hidden=true;progress.setAttribute('aria-live','off')
    note.id='learnNote'+field;progress.id='learnProgress'+field
    learn.setAttribute('aria-describedby',`${note.id} ${progress.id}`)
    const countdown=calibrationCountdown(progress)
    learn.disabled=!pad||field==='steer'&&!pad.axes.length||turnButtons.includes(field)&&!pad.buttons.length
    const choice=row.querySelector('select');choice.style.maxWidth='100%';choice.add(new Option(field==='drs'?'自动减阻':'未分配','-'))
    const modes=field==='steer'?{a:'正常',i:'反向'}:turnButtons.includes(field)?{}:{p:'正半轴',n:'负半轴',f:'全轴 −1 → 1',r:'全轴 1 → −1'}
    for(let index=0;index<(pad?.axes.length??0);index++)for(const [mode,title] of Object.entries(modes))choice.add(new Option(`A${index} ${title}`,mode+index))
    if(field!=='steer')for(let index=0;index<(pad?.buttons.length??0);index++)choice.add(new Option('B'+index,'b'+index))
    let saveReverse
    if(travelFields.includes(field)){
      saveReverse=document.createElement('button')
      saveReverse.type='button';saveReverse.hidden=true;saveReverse.id='saveReverse'+field
      saveReverse.textContent=`保存反向${label}分配和行程`
      saveReverse.onclick=()=>{
        if(!calibrationReady()||learning?.field!==field||!learning.reverseCapture)return
        const now=performance.now()
        identifyBinding(learning,pad,now)
        if(!learning||saveReverse.hidden){learn.focus();return}
        const capture=learning.reverseCapture,code='b'+capture.index
        const range=returnedPedal(capture,rawInput(code),now)
        if(range&&range.rest-range.full>=0.16-1e-7)learning.finish(code,null,range)
        else saveReverse.hidden=true
        learn.focus()
      }
    }
    function assign(code,range){
      if(config[field]===code&&!range)return
      clearBindingNote(field)
      const sameSteerAxis=field==='steer'&&config.steer.slice(1)===code.slice(1)
      if(field==='steer'){
        points.steer={}
        resetSteeringGuard()
      }
      config[field]=code;choice.value=code
      if(gatedInputs.includes(field))guardPrimaryInput(field)
      if(field==='steer'||field!=='hand'&&gatedInputs.includes(field))resetDiagnostics()
      if(sameSteerAxis){pointHistory.reset();endTravel();showSteering()}
      else if(field==='steer')clearSteering()
      if(pedals[field]){
        points[field]={}
        if(range)config[field+'Range']=range
        else delete config[field+'Range']
        showRanges(field)
      }
      if(pedalFields.includes(field))showTriggerMapping()
      if(field==='hand')refreshHandControls()
      persist()
    }
    choice.value=config[field]
    if(choice.selectedIndex<0){
      const code=config[field],input=(code[0]==='b'?'B':'A')+code.slice(1)
      const missing=new Option(`${input} · 当前不可用`,code)
      missing.disabled=true;choice.add(missing);choice.value=code
    }
    choice.disabled=!pad
    choice.onchange=()=>{
      if(!currentPanel())return
      learning?.finish(null);note.hidden=true;assign(choice.value)
    }
    learn.onclick=()=>{
      if(!currentPanel())return
      const cancel=learning?.note===note
      learning?.finish(null)
      if(cancel||!calibrationReady())return
      if(travel)endTravel()
      showRanges();discardPreview()
      const baseline=monitored.includes(field)||field==='drs'||field==='hand'&&config.analogHand?axisBaseline(field):{axes:Array.from(pad.axes)}
      const buttons=Array.from(pad.buttons,buttonValue)
      learn.textContent='取消';learn.setAttribute('aria-pressed','true');learn.setAttribute('aria-label','取消识别'+label)
      delete note.dataset.conflict
      note.hidden=false
      note.textContent=field==='steer'?'请向右转动方向盘或摇杆并保持。':turnButtons.includes(field)?'请按下转向按键。':'请按下目标按键或将对应轴推到底并保持。'
      if(field==='drs')note.textContent=`先松开至低于 ${buttonRestLimit*100}%，再按下按键或推动轴超过 ${holdPress*100}% 并保持。`
      const reverse=reverseLearn.checked&&(pedalFields.includes(field)||field==='hand'&&config.analogHand&&config.pressureHand)
      if(reverse)note.textContent=`请先完全松开${label}扳机，等待读数稳定。`
      const started=performance.now(),duration=reverse?30000:12000
      countdown(duration)
      learning={field,...baseline,buttons,note,reversePoints:reverse?buttons.map(()=>({})):null,saveReverse,analogHand:config.analogHand,pressureHand:config.pressureHand,prompt:note.textContent,lastSample:started,deadline:started+duration,countdown,finish(code,message,range){
        learning=null
        countdown()
        const returnFocus=saveReverse&&document.activeElement===saveReverse
        if(saveReverse)saveReverse.hidden=true
        learn.textContent='识别';learn.setAttribute('aria-pressed','false');learn.setAttribute('aria-label','识别'+label)
        if(returnFocus&&calibrationReady())learn.focus({preventScroll:true})
        if(code&&(!calibrationReady()||!Number.isFinite(rawInput(code)))){
          code=null
          message='识别完成前输入信号已变化，请确认设备后重试。原分配和行程不变。'
        }
        let steeringConflict=false
        if(code){
          const conflict=learnedAxisConflict(config,field,code,range)
          if(conflict){
            note.dataset.conflict='true'
            steeringConflict=pedalFields.includes(field)&&inputChannel(code)===inputChannel(config.steer)
            message=steeringConflict?`A${code.slice(1)} 已用于转向。原分配和行程不变。若此接口仅用于踏板，请将「转向」改为「未分配」，再重新识别${label}。`:conflict+'原分配和行程不变。请核对输入后手动分配。'
            code=null
          }
        }
        if(code){
          assign(code,range)
          const conflicts=bindingFields.filter(other=>other!==field&&config[other]===code&&(!pedalSource||pedalFields.includes(field)===pedalFields.includes(other))).map(other=>labels[other])
          message=`${label}已分配到 ${choice.selectedOptions[0]?.text||code}。`
          if(range)message+='已采用反向行程。请核对松开为 0%、满行程为 100%。'
          else if(pedals[field]&&canCalibrate(field))message+=`请松开后校准${label}行程，核对松开为 0%、满行程为 100%。`
          if(conflicts.length){
            note.dataset.conflict='true'
            message+=`该输入也用于${conflicts.join('、')}，可手动修改。`
          }
          if(code[0]==='b'&&Object.values(menuButtons).includes(+code.slice(1)))message+='该按键原有的菜单快捷操作已停用。'
        }
        note.hidden=!message;note.textContent=message||''
        if(steeringConflict){
          const edit=document.createElement('button')
          edit.type='button';edit.textContent='查看转向分配'
          edit.onclick=()=>{if(currentPanel())get('mapsteer').focus()}
          note.append(edit)
        }
      }}
    }
    get('bindings').append(row,note,progress)
    if(saveReverse)get('bindings').append(saveReverse)
    if(field==='turnRight'){
      const tip=document.createElement('small')
      tip.textContent='可选。转向按键按住时优先于摇杆和方向盘，同时按下左右键则回正。松开后恢复轴转向。'
      get('bindings').append(tip)
    }
    if(field==='drs'){
      const tip=document.createElement('p')
      tip.id='drsTip';tip.textContent='默认自动减阻。分配后按住请求开启，就绪时握把短振一次。需干地、抓地稳定且不制动。911 GT3 RS 需直线车速超过 100 km/h、油门至少 86%。支持 DRS 的方程式赛车需进入减阻区，超过 140.4 km/h、油门至少 80%。比赛中从第二圈起还需在检测线与前车相隔不足一秒。'
      choice.setAttribute('aria-describedby',tip.id);get('bindings').append(tip)
    }
    if(field==='shiftDown'){
      const tip=document.createElement('p')
      tip.id='paddleTip';tip.textContent='多挡车型可用拨片或键盘 E 升挡、Q 降挡。每按一次请求换一挡。成功后保持 2.5 秒，仍有转速保护。'
      get('mapshiftUp').setAttribute('aria-describedby',tip.id)
      choice.setAttribute('aria-describedby',tip.id);get('bindings').append(tip)
    }
  }
  const vibration=pad&&reportCapabilities(pad).vibration
  const adjustments=[['dead','中心死区',0,0.4],['expo','转向曲线指数',0.55,2.5],['wheelSteer','方向盘固定转角'],['throttleDead','油门死区',0,0.2],['throttleExpo','油门曲线指数',1,2.5,0.05],['brakeDead','刹车死区',0,0.2],['brakeExpo','刹车曲线指数',1,2.5,0.05],['analogHand','模拟手刹'],['pressureHand','按键式扳机连续手刹'],['handDead','手刹死区',0,0.2],['debounce','快捷键防抖',0,200,1],['rumble','路感振动'],['strength','驾驶振动强度',0,1]]
  adjustments.splice(2,0,['fastStick','摇杆快速响应'])
  adjustments.splice(4,0,['fastWheel','方向盘快速跟随'])
  adjustments.splice(2,0,['steerDamping','转向中段抑抖',0,0.02,0.001])
  adjustments.splice(3,0,['betweenFrames',drivingOptions.betweenFrames],['pedalRecovery',drivingOptions.pedalRecovery],['holdManualGear',drivingOptions.holdManualGear])
  if(vibration?.triggerRumble||vibration?.dualRumble)adjustments.push(['axleFeedback',drivingOptions.axleFeedback])
  if(vibration?.triggerRumble||vibration?.dualRumble||vibration?.pulse)adjustments.push(['gripBoost','握把起振补偿',0,maxGripBoost],['steeringGain','回正振动比例',0,1],['reserveGain','抓地余量提示',0,1],...signalGains)
  if(vibration?.dualRumble||vibration?.triggerRumble)adjustments.push(...gripChannels)
  if(vibration?.triggerRumble)adjustments.push(['leftTriggerGain','左扳机振动比例',0,1],['rightTriggerGain','右扳机振动比例',0,1])
  if(vibration?.dualRumble||vibration?.triggerRumble)adjustments.push(...gripDirections)
  for(const [field,label,min,max,step=0.01] of adjustments){
    const row=document.createElement('div');row.className='row';row.innerHTML=`<label for="adjust${field}">${label}</label><input id="adjust${field}" aria-label="${label}" type="${max?'range':'checkbox'}" ${max?`min="${min}" max="${max}" step="${step}"`:''}><output aria-live="off" for="adjust${field}"></output>`
    const input=row.querySelector('input'),output=row.querySelector('output');input.value=config[field];input.checked=!!config[field]
    const displayValue=()=>{
      if(!max)return
      const text=field==='debounce'?`${config[field]}ms`:field==='expo'||field.endsWith('Expo')?config[field].toFixed(2):field==='steerDamping'?(config[field]*100).toFixed(1)+'%':Math.round(config[field]*100)+'%'
      output.textContent=text
      input.setAttribute('aria-valuetext',text)
    }
    input.oninput=()=>{
      if(!currentPanel())return
      config[field]=max?+input.value:input.checked
      if(field==='analogHand'||field==='pressureHand'){
        if(learning?.field==='hand')learning.finish(null)
        clearBindingNote('hand')
        delete previous.hand;releaseRequired.add('hand')
        refreshHandControls()
        if(capture?.field==='hand')discardPedal('因手刹模式切换已中止')
        else showRanges('hand')
      }
      if(field==='wheelSteer'){
        get('adjustfastStick').disabled=config.wheelSteer
        get('adjustwheelTravel').disabled=!config.wheelSteer
        get('adjustfastWheel').disabled=!config.wheelSteer
        get('customTravel').disabled=get('saveTravel').disabled=!config.wheelSteer
      }
      if((field==='reserveGain'||field==='steeringGain'||signalGains.some(([key])=>field===key))&&!config[field])stopMotor()
      if(field==='rumble'&&!input.checked||field==='strength'&&!config.strength||field.endsWith('TriggerGain')&&!config[field])stopMotor()
      if(field==='rumble'||field==='strength'||field.endsWith('TriggerGain'))showTriggerMapping()
      displayValue();persist()
    }
    displayValue()
    get('bindings').append(row)
    if(Object.hasOwn(drivingOptions,field)){
      const hint=document.createElement('small')
      hint.id=field+'Hint'
      hint.textContent={
        betweenFrames:'驾驶时每约 8 毫秒额外读取一次拨片、转向轴、油刹和手刹，减少低帧率时的短按漏读。实际更新速度受浏览器和设备限制。',
        pedalRecovery:'只在断线暂停期间恢复同接口、同型号、同布局的原配对。请先同时松开油门和刹车并保持半秒。有同名设备时需手动配对。',
        holdManualGear:'多挡车型首次成功换挡后保持 M 挡，转速过高或过低时仍保护换挡。倒车或重新起步复位后恢复自动，关闭本项后恢复 2.5 秒倒计时。键盘 Q、E 也可换挡。',
        axleFeedback:'前轮侧滑偏向弱马达，后轮侧滑偏向强马达。四轮同时滑动时保留两个通道，刹车、牵引力和碰撞仍可叠加或优先。'
      }[field]
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='steerDamping'){
      const hint=document.createElement('small')
      hint.id='steerDampingHint'
      hint.textContent='默认关闭。若弯中保持同一位置时转角抖动，可从 0.3% 开始。仅缓和 10% 到 94% 转角之间的小变化，细微修正会稍晚跟上。快速反打、回正和打满仍使用原指令。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='fastStick'){
      input.disabled=config.wheelSteer
      const hint=document.createElement('small')
      hint.id='fastStickHint'
      hint.textContent='加快摇杆转向。后轮明显外滑时，主动反打会更快跟手。高速仍缩小转角，细微修正保留平滑过渡。仅用于模拟转向轴，启用方向盘固定转角后暂停生效。'
      const reference=document.createElement('small')
      reference.id='stickReference';reference.hidden=true
      input.setAttribute('aria-describedby',hint.id+' '+reference.id)
      get('bindings').append(hint,reference)
    }
    if(field==='fastWheel'){
      input.disabled=!config.wheelSteer
      const hint=document.createElement('small')
      hint.id='fastWheelHint'
      hint.textContent='减少实体盘小幅修正和反打的延迟。大角度转向仍限速。若转向轴有抖动，建议保持关闭。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
      addCurvePreview(true)
    }
    if(field==='gripBoost'){
      const hint=document.createElement('small')
      hint.id='gripBoostHint'
      hint.textContent='能感到碰撞却感觉不到轻微路感时，可从 5% 开始调高，再模拟「转向回正」比较。只抬高握把的弱信号，保留强弱通道比例。扳机和单独试振不受影响。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='reserveGain'){
      const hint=document.createElement('small')
      hint.id='reserveHint'
      hint.textContent='过弯时，前轴先接近极限会短振，后轴先接近极限会长振，两轴相近会中等时长振动。滑移和制动提示优先。调至 0% 可关闭。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='slideGain'){
      const hint=document.createElement('small')
      hint.id='signalGainHint'
      hint.textContent='各项可单独关闭。ABS、抱死、制动盘状态和牵引力同时调节握把和对应扳机。路肩保留左右轮差异。引擎、路噪与压感默认关闭，仅在主要驾驶信号间隙振动。压感使用短振提示油刹负载，无法改变扳机的实体阻力。无独立扳机接口时使用握把。'
      for(const [key] of signalGains)get('adjust'+key).setAttribute('aria-describedby',key==='shiftCueGain'?'shiftCueHint '+hint.id:hint.id)
      get('bindings').append(hint)
    }
    if(field==='pressureGain'){
      const buttons=document.createElement('div')
      buttons.className='buttons'
      for(const [text,enable] of [['启用轻量引擎、路噪和压感',true],['关闭持续提示',false]]){
        const button=document.createElement('button')
        button.type='button';button.textContent=text;button.id=enable?'enableTextures':'disableTextures'
        button.onclick=()=>{
          if(!currentPanel())return
          stopMotor()
          for(const [name,value] of Object.entries(powertrainPreset)){
            const slider=get('adjust'+name);slider.value=enable?value:0
            slider.dispatchEvent(new Event('input'))
          }
        }
        buttons.append(button)
      }
      get('bindings').append(buttons)
    }
    if(field==='shiftCueGain'){
      const hint=document.createElement('small')
      hint.id='shiftCueHint'
      hint.textContent='在仪表允许升挡且你正在踩油门加速时短振。松油门、制动、离地和其他主要反馈会抑制或中断提示。振动只提示时机，不会替你换挡。'
      get('adjust'+field).setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='weakGain'){
      const hint=document.createElement('small')
      hint.id='gripHint'
      hint.textContent='强、弱是浏览器的两个握把振动通道，实际位置取决于硬件。可分别调至 10% 至 100%，用模拟路感比较。扳机强度和固定试振不受影响。'
      for(const [key] of gripChannels)get('adjust'+key).setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='reversePull'){
      const hint=document.createElement('small')
      hint.id='pullHint'
      hint.textContent='在模拟路感中分别体验向左、向右跑偏。握把振动方向与预期相反时可开启。其他路感和扳机保持原分配。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='reverseRoad'){
      const hint=document.createElement('small')
      hint.id='roadDirectionHint'
      hint.textContent='分别体验左路肩和右路肩。若位置相反，勾选后可交换车轮、擦墙和碰撞的左右振动。跑偏提示单独设置。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='brakeExpo'){
      const hint=document.createElement('small')
      hint.id='pedalCurveHint'
      hint.textContent='1.00 为线性。短行程扳机可适当调高指数，让轻踩时更容易控制。指数 2.00 时，过死区后踩到一半输出 25%，踩到底仍为 100%。'
      get('adjustthrottleExpo').setAttribute('aria-describedby',hint.id)
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
      addCurvePreview(false)
      addCurvePreview(false,true)
    }
    if(field==='pressureHand')input.disabled=!config.analogHand
    if(field==='handDead')input.disabled=!usesHandAxis(config)
    if(field==='analogHand'){
      const hint=document.createElement('small')
      hint.id='analogHandHint'
      hint.textContent='手刹可分配到主设备的轴。若扳机通过 B 键上报连续压力，请同时开启「按键式扳机连续手刹」，再校准松开和拉满位置。普通按键无需开启，空格仍直接拉满。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
    }
    if(field==='wheelSteer'){
      const hint=document.createElement('small')
      hint.id='wheelSteerHint'
      hint.textContent='适合实体方向盘。开启后高速仍可打满，建议先将转向曲线指数调至 1.00。键盘保持随速转向。'
      input.setAttribute('aria-describedby',hint.id)
      get('bindings').append(hint)
      const travelRow=document.createElement('div')
      travelRow.className='row'
      travelRow.innerHTML='<label for="adjustwheelTravel">实体方向盘总行程</label><select id="adjustwheelTravel" aria-describedby="wheelTravelNote"></select>'
      const selector=travelRow.querySelector('select')
      for(const degrees of hardwareTravel)selector.add(new Option(degrees?degrees+'°':'使用完整转向轴',degrees))
      selector.add(new Option('自定义角度','custom'))
      const custom=document.createElement('div')
      custom.innerHTML='<label class="row">实测总行程（度）<input id="customTravel" type="number" min="1" max="2160" step="1" inputmode="numeric" aria-describedby="customTravelNote" style="width:7em;max-width:100%"></label><div class="buttons"><button type="button" id="saveTravel">采用行程</button></div><small id="customTravelNote" role="status"></small>'
      const degrees=custom.querySelector('input'),saveDegrees=custom.querySelector('button'),customNote=custom.querySelector('small')
      degrees.disabled=saveDegrees.disabled=!config.wheelSteer
      selector.value=hardwareTravel.includes(config.wheelTravel)?config.wheelTravel:'custom'
      const showCustom=()=>{
        custom.hidden=selector.value!=='custom'
        degrees.value=config.wheelTravel||''
        customNote.textContent='从最左到最右测量总角度，输入 1 至 2160 的整数。采用后生效。'
      }
      showCustom()
      const applyDegrees=value=>{
        config.wheelTravel=value
        updatePointLabels();persist()
      }
      saveDegrees.onclick=()=>{
        if(!currentPanel()||!config.wheelSteer||selector.value!=='custom')return
        const value=degrees.valueAsNumber
        if(!value||!validWheelTravel(value)){
          customNote.textContent='请输入 1 至 2160 的整数。当前设置未更改。'
          return
        }
        applyDegrees(value)
        customNote.textContent=`已采用 ${value}°，单侧行程 ${value/2}°。`
      }
      degrees.oninput=()=>{customNote.textContent='点击「采用行程」保存。当前设置暂未更改。'}
      degrees.onkeydown=event=>{
        if(event.key!=='Enter'||event.isComposing)return
        event.preventDefault();event.stopPropagation();saveDegrees.click()
      }
      selector.disabled=!config.wheelSteer
      selector.onchange=()=>{
        if(!currentPanel())return
        if(selector.value!=='custom')applyDegrees(Number(selector.value))
        showCustom()
      }
      const note=document.createElement('small')
      note.id='wheelTravelNote';note.hidden=true
      get('bindings').append(travelRow,custom,note)
    }
  }
  const capability=vibration?.triggerRumble?'支持扳机振动':vibration?.dualRumble?'双马达接口':vibration?.pulse?'单马达接口':'未检测到振动接口'
  const pulseHint=vibration?.pulse?'单马达跑偏提示为左短振、右长振。侧滑时，前轮推头振动短，后轮甩尾振动长。':''
  get('motorInfo').textContent=`${capability}。模拟路感、单通道试振和赛道反馈使用当前驾驶强度，下方「试振」使用固定强度。${pulseHint}${lastFeedback}`
  const types=get('pulseType'),preview=get('pulsePreview'),test=get('vibrate'),message=get('padNote')
  function placeMotorNote(button){
    const buttons=button.closest('.buttons')
    if(buttons.nextElementSibling!==message)buttons.after(message)
  }
  const samples={}
  const sides=(name,values)=>({[name]:values,['左'+name]:{...values,side:-1},['右'+name]:{...values,side:1}})
  function addSamples(label,group){
    const section=document.createElement('optgroup')
    section.label=label
    for(const source of Object.keys(group))section.append(new Option(source,source))
    types.append(section)
    Object.assign(samples,group)
  }
  addSamples('路面',{
    ...sides('路肩',{road:'curb',bumpVelocity:0.8}),...sides('草地',{road:'grass',bumpVelocity:0.35}),
    ...sides('植草砖',{paverShare:1}),...sides('砂石',{road:'gravel',gravelShare:1,bumpVelocity:0.46}),
    ...sides('缓冲区',{road:'runoff',bumpVelocity:0.35}),水膜:{hydro:0.36}
  })
  addSamples('转向与悬架',{
    转向回正:{steeringTorque:-12},方向盘打满:{},向左跑偏:{steeringPull:-0.42},向右跑偏:{steeringPull:0.42},
    悬架触底:{compression:0.04,stop:0.9,bumpVelocity:0.5,velocity:0.3},车轮落地:{landingSlip:8,velocity:0.62},
    坡底增载:{normalGravity:16.5},坡顶卸载:{normalGravity:4.7}
  })
  addSamples('加速与制动',{
    换挡:{},'DRS 就绪':{},起步空转:{overspeed:10,rimSpeed:11},驱动轮空转:{front:false,overspeed:5.8,rimSpeed:18,hubSpeed:12},
    牵引力控制:{tc:true},倒车牵引力控制:{tc:true,tcRelease:0.6},
    ABS:{abs:true},抱死:{slipRatio:-0.98},稳定辅助减压:{stabilityRelease:0.39},
    制动盘水膜:{brakeEfficiency:0.92,rotorFilm:0.5},制动盘低温:{brakeTemp:45,rotorFilm:0},制动热衰减:{brakeEfficiency:0.72,rotorFilm:0}
  })
  addSamples('抓地与侧滑',{
    前轴抓地余量低:{reserveAxle:1},后轴抓地余量低:{reserveAxle:2},两轴抓地余量低:{reserveAxle:3},
    滑移:{slip:0.8},前轮侧滑:{front:true,slip:0.8,slipAngle:0.24},后轮侧滑:{front:false,slip:0.8,slipAngle:0.24},
    恢复抓地:{overspeed:8,rimSpeed:32},胎面泥沙:{road:'asphalt',dirt:0.81,rimSpeed:30}
  })
  addSamples('轮胎与轮圈',{
    ...sides('轮圈冲击',{rimStrikePeak:0.68}),...sides('轮圈受损',{rimDamage:0.8,rimSpeed:30,radius:0.35}),
    ...sides('轮胎失压',{leakRate:0.036,pressureLoss:0.65,rimSpeed:24,radius:0.35}),
    ...sides('胎面磨平',{flatSpot:0.7,flatAngle:0,rimSpeed:24,spin:0.5})
  })
  addSamples('擦碰与撞击',{擦墙:{},左后视镜擦碰:{mirrorSide:-1},右后视镜擦碰:{mirrorSide:1},碰撞:{},左侧碰撞:{impactSide:-1},右侧碰撞:{impactSide:1},缓冲墙碰撞:{}})
  addSamples('引擎、升挡、路噪与油刹压感',powertrainSamples)
  if(Object.hasOwn(samples,selectedPulse))types.value=selectedPulse
  const testButtons=[preview,test]
  const stopPreview=document.createElement('button')
  stopPreview.type='button';stopPreview.id='stopPadPreview';stopPreview.textContent='停止试振'
  stopPreview.hidden=true
  let previewToken=0,hideStopTimer
  stopPreview.onclick=()=>{
    if(!currentPanel())return
    clearTimeout(hideStopTimer);stopPreview.hidden=true
    stopMotor(false)
    message.textContent='试振已停止。'
  }
  let orientation
  if(get('gripBoostHint'))bindGripProbe(vibration,testButtons,tryPulse,currentPanel)
  if(vibration?.dualRumble||vibration?.triggerRumble){
    const buttons=document.createElement('div')
    buttons.className='buttons'
    for(const [motor,title] of [['strong','握把强通道'],['weak','握把弱通道']]){
      const button=document.createElement('button')
      button.id='test'+motor;button.textContent=title+'试振'
      button.setAttribute('aria-describedby','gripHint gripOrientationHint')
      button.onclick=async()=>{
        placeMotorNote(button)
        const level=0.4*config.strength*config[motor+'Gain']
        if(!config.rumble||!level){message.textContent='请先开启路感振动，并将驾驶振动强度调至 0% 以上。';return}
        const source=title+'试振'
        const response=await tryPulse({source,strong:motor==='strong'?level:0,weak:motor==='weak'?level:0,duration:160,gripOnly:true},`${source}请求已完成，强度 ${motorPercent(level)}，持续 160 毫秒。`)
        if(currentPanel())orientation.receive(motor,response)
      }
      buttons.append(button);testButtons.push(button)
    }
    get('bindings').append(buttons)
    orientation=bindGripOrientation(currentPanel,persist)
  }
  if(vibration?.triggerRumble){
    const hint=document.createElement('small'),buttons=document.createElement('div')
    hint.id='triggerMapping';buttons.className='buttons'
    for(const field of pedalFields){
      const row=document.createElement('div'),key=field+'Motor'
      row.className='row'
      row.innerHTML=`<label for="adjust${key}">${labels[field]}振动分配</label><select id="adjust${key}" aria-describedby="triggerMapping"></select>`
      const selector=row.querySelector('select')
      for(const [route,title] of Object.entries(motorRoutes))selector.add(new Option(title,route))
      selector.value=config[key]
      selector.onchange=()=>{
        if(!currentPanel())return
        config[key]=selector.value;showTriggerMapping();persist()
      }
      get('bindings').append(row)
    }
    for(const [motor,title] of [['leftTrigger','左扳机'],['rightTrigger','右扳机']]){
      const button=document.createElement('button'),field=motor+'Gain'
      button.id='test'+motor;button.textContent=title+'单侧试振'
      button.setAttribute('aria-describedby',hint.id)
      get('adjust'+field).setAttribute('aria-describedby',hint.id)
      button.onclick=()=>{
        placeMotorNote(button)
        const level=0.4*config.strength*config[field]
        if(!config.rumble||!level){message.textContent=`请开启路感振动，并将驾驶振动强度和${title}振动比例调至 0% 以上。`;return}
        tryPulse({strong:0,weak:0,duration:160,leftTrigger:0,rightTrigger:0,[motor]:level,triggerOnly:true},`${title}单侧试振请求已完成，强度 ${motorPercent(level)}，持续 160 毫秒。`)
      }
      buttons.append(button);testButtons.push(button)
    }
    get('bindings').append(hint,buttons)
    showTriggerMapping()
  }
  bindPadSections()
  preview.disabled=!pad
  async function tryPulse(pulse,success,output=message){
    orientation?.dismiss()
    if(suspended||document.hidden){output.textContent='请将游戏窗口切回前台再试振。';return}
    const current=activeDeviceReady()&&matchingSnapshot(controllerSnapshot(),device,activeIndex,pad,activeLayout)
    if(!current){output.textContent='手柄尚未就绪，请确认连接后再试振。';return}
    if(!actuator(current)){output.textContent='浏览器或设备未提供可用的振动支持。';return}
    const initiator=testButtons.includes(document.activeElement)?document.activeElement:null
    const token=++previewToken
    clearTimeout(hideStopTimer)
    if(previewMotor&&previewMotor.until>performance.now())stopMotor(false)
    previewMotor=null
    const row=initiator?.closest('.buttons')??output.closest('.buttons')
    if(row)row.append(stopPreview)
    else output.before(stopPreview)
    stopPreview.hidden=false
    for(const button of testButtons)button.disabled=true
    output.textContent='正在等待设备响应。'
    const status={owner:output,current},pending=vibrate(pulse,status),sequence=motorSequence
    const response=await pending
    if(!output.isConnected||token!==previewToken)return
    if(response&&sequence===motorSequence&&response.until>performance.now()){
      previewMotor={...response,owner:output}
      hideStopTimer=setTimeout(()=>{
        if(token!==previewToken)return
        if(previewMotor?.owner===output)previewMotor=null
        stopPreview.hidden=true
      },Math.ceil(response.until-performance.now()))
    }else stopPreview.hidden=true
    for(const button of testButtons)button.disabled=false
    if(initiator&&document.activeElement===document.body&&document.hasFocus()&&currentPanel())initiator.focus({preventScroll:true})
    if(status.timeout)output.textContent='设备在 900 毫秒内没有响应，已停止试振。请检查手柄连接。'
    else if(sequence!==motorSequence)output.textContent='试振已停止。'
    else if(!activeDeviceReady())output.textContent='手柄连接已变化，请确认当前设备后重新试振。'
    else if(response){
      output.textContent=(success??`模拟${describePulse(pulse,response.duration)}`)+describeMotor(response)
      return response
    }
    else if(status.preempted)output.textContent='试振被其他振动请求中断，请稍后重试。'
    else if(status.rejected)output.textContent='振动接口未接受此次请求，请检查浏览器权限或手柄连接。'
    else output.textContent='设备未完成此次振动，请检查浏览器或手柄连接。'
  }
  function simulatedRequest(){
    if(!config.rumble||!config.strength)return '请先开启路感振动，并将驾驶振动强度调至 0% 以上。'
    if(types.value==='转向回正'&&!config.steeringGain)return '回正振动比例为 0%，调高后即可体验。'
    const gain=gainForCue(types.value)
    if(gain&&!config[gain])return signalGains.find(([key])=>key===gain)[1]+'为 0%，调高后即可体验。'
    if(types.value==='缓冲墙碰撞')return tuneGrip(impactPulse(0.85*config.strength*config.impactGain,{bias:0,padded:true}),config)
    if(Object.hasOwn(powertrainSamples,types.value)){
      const state={[gain]:config[gain]}
      const demo=powertrainDemo(types.value)
      state.pedalRoute=pedalRoute(demo,state,false)
      const pulse=powertrainPulse(demo,state,0,config.strength,upshiftCueReady(demo))
      return pulse?tuneGrip(pulse,config):'请稍微调高该项振动强度。'
    }
    const wheel={load:3000,staticLoad:3000,...samples[types.value]}
    if(wheel.reserveAxle&&!config.reserveGain)return '抓地余量提示为 0%，调高后即可体验。'
    const demo={speed:30,curb:0.72,brake:types.value==='抱死'?1:0,impact:types.value==='碰撞'?0.85:0,wheels:[wheel]}
    if(wheel.reserveAxle)Object.assign(demo,{clock:0,cornerReserve:{serial:1,axle:wheel.reserveAxle,level:1,until:0.095}})
    if(wheel.mirrorSide)Object.assign(demo,{clock:0,damage:{mirrorStrikes:{[wheel.mirrorSide]:{clock:0,pulse:0.81}}}})
    if(wheel.impactSide)Object.assign(demo,{clock:0,impact:0.85,car:{width:2},damage:{contact:{wall:true,clock:0,speed:8.5,right:wheel.impactSide}}})
    if(wheel.abs)demo.brake=0.92
    if(wheel.tc)demo.throttle=0.85
    if(wheel.stabilityRelease)Object.assign(demo,{brake:0.78,settings:{stability:true}})
    if(types.value==='起步空转')Object.assign(demo,{speed:0.9,throttle:0.87})
    if(types.value==='驱动轮空转')Object.assign(demo,{speed:12,throttle:0.87,settings:{stability:false},car:cars[33],setup:{drivenFront:0},wheels:[{front:true},{front:true},wheel,{front:false}]})
    if(types.value==='水膜')demo.brake=0.5
    if(types.value==='制动盘低温'){
      demo.setup={brakes:brakeSystem(cars[1])}
      wheel.brakeEfficiency=brakeCapacity(demo.setup.brakes,wheel)
    }
    if(wheel.brakeEfficiency)demo.brake=0.58
    if(types.value==='倒车牵引力控制')Object.assign(demo,{speed:-8,reverseTime:1})
    if(wheel.normalGravity)demo.normalGravity=wheel.normalGravity
    if(wheel.slipAngle)demo.wheels.push({front:!wheel.front,load:3000,staticLoad:3000,slipAngle:0.04})
    if(types.value==='换挡')Object.assign(demo,{gear:3,throttle:1,setup:{shiftTorque:0.48,shiftTime:0.083}})
    if(types.value==='DRS 就绪')Object.assign(demo,{drsReady:true,drsRequest:false,trim:0})
    const state={gear:2,lastFrame:0,drsReady:false,reverseRoad:config.reverseRoad,reserveGain:config.reserveGain}
    for(const [key] of signalGains)state[key]=config[key]
    if(types.value==='悬架触底'){
      const stop=wheel.stop
      wheel.stop=0
      drivingPulse(demo,state,0,config.strength)
      wheel.stop=stop
    }
    if(types.value==='恢复抓地'){
      drivingPulse(demo,state,0,config.strength)
      Object.assign(wheel,{overspeed:2,spinHeat:10000})
    }
    if(types.value==='车轮落地'){
      demo.clock=0
      drivingPulse(demo,state,0,config.strength)
      wheel.airborne=true;demo.clock=0.016
      drivingPulse(demo,state,8,config.strength)
      wheel.airborne=false;demo.clock=0.136
    }
    if(types.value==='方向盘打满')Object.assign(state,{wheelTarget:1,steeringLimit:0})
    if(wheel.flatSpot){drivingPulse(demo,state,0,config.strength);wheel.spin=-0.5}
    if(wheel.steeringTorque||wheel.steeringPull)Object.assign(demo,{steeringTorque:wheel.steeringTorque,steeringPull:wheel.steeringPull})
    const pulse=types.value==='擦墙'?mixPulse({擦墙:0.8},{},0,30,config.strength):drivingPulse(demo,state,16,config.strength,config.steeringGain)
    if(pulse&&wheel.side)pulse.source=types.value
    return pulse?tuneGrip(pulse,config):'该模拟路感未产生振动信号。'
  }
  const request=get('pulseRequest')
  function showRequest(current=pad){
    const sample=simulatedRequest()
    const capabilities=current&&reportCapabilities(current).vibration
    const plan=typeof sample==='string'?null:previewMotorRequest(sample,pedalSource?{}:config,activeLayout,capabilities)
    request.hidden=!current
    request.replaceChildren()
    if(!current)return sample
    const title=document.createElement('p')
    title.textContent=typeof sample==='string'?sample:plan?`预计${plan.title}，持续 ${plan.duration} 毫秒。点击「体验」才会试振。`:'当前未检测到振动接口。'
    request.append(title)
    if(plan)for(const {label,level} of plan.channels){
      const row=document.createElement('div'),caption=document.createElement('span'),bar=document.createElement('meter'),output=document.createElement('output')
      caption.textContent=label;bar.value=level;bar.setAttribute('aria-label',label)
      output.textContent=motorPercent(level);output.setAttribute('aria-live','off')
      row.append(caption,bar,output);request.append(row)
    }
    return sample
  }
  request.refresh=()=>showRequest()
  for(const [field] of adjustments)if(['rumble','strength','gripBoost',...gripDirections.map(([key])=>key)].includes(field)||field.endsWith('Gain'))get('adjust'+field).addEventListener('input',request.refresh)
  types.addEventListener('change',request.refresh)
  request.refresh()
  preview.onclick=()=>{
    if(!currentPanel())return
    placeMotorNote(test)
    const sample=showRequest()
    if(typeof sample==='string'){message.textContent=sample;return}
    return tryPulse(sample)
  }
  test.onclick=()=>{
    placeMotorNote(test)
    return tryPulse({strong:0.48,weak:0.6,duration:160,leftTrigger:0.25,rightTrigger:0.25},'设备已确认试振请求。')
  }
}
function bindGripOrientation(currentPanel,persist){
  const container=document.createElement('div')
  container.innerHTML=`<small id="gripOrientationHint">可选。用上方两个按钮分别试振，按实际握把位置记录左右。两次振感能区分时，可同时调整路面、碰撞和跑偏提示。不影响扳机。</small>
    <div id="gripOrientation" hidden>
      <p id="gripLocationNote" role="status"></p>
      <div class="buttons" id="gripLocationPick" role="group" aria-labelledby="gripLocationNote">
        <button type="button" id="gripAtLeft">左握把</button><button type="button" id="gripAtRight">右握把</button>
      </div>
      <div class="buttons"><button type="button" id="applyGripLocation" disabled>采用左右位置</button><button type="button" id="clearGripLocation">清空位置记录</button></div>
    </div>`
  get('bindings').append(container)
  const panel=get('gripOrientation'),note=get('gripLocationNote'),choices=get('gripLocationPick')
  const apply=get('applyGripLocation'),clear=get('clearGripLocation')
  const names={strong:'强通道',weak:'弱通道'}
  let motor,channel='',locations={}
  const ready=()=>locations.strong&&locations.weak&&locations.strong!==locations.weak
  const available=()=>{
    if(!currentPanel()||!activeDeviceReady()||suspended||document.hidden)return false
    const current=matchingSnapshot(controllerSnapshot(),device,activeIndex,pad,activeLayout)
    return !!current&&attachedMotor(current,motor)
  }
  const reset=(message='')=>{
    motor=null;channel='';locations={}
    panel.hidden=!message;choices.hidden=true;apply.disabled=true;note.textContent=message
    clear.textContent=message?'关闭提示':'清空位置记录'
  }
  const display=()=>{
    panel.hidden=false;choices.hidden=!channel;apply.disabled=!!channel||!ready()
    clear.textContent='清空位置记录'
    const recorded=`强通道 ${locations.strong||'未记录'}，弱通道 ${locations.weak||'未记录'}。`
    if(channel)note.textContent=recorded+`刚才的${names[channel]}试振在哪一侧？分不清时请清空位置记录。`
    else if(ready())note.textContent=recorded+`采用后将${locations.strong==='右'?'交换左右':'恢复默认'}，用于路面、碰撞和跑偏提示。`
    else if(locations.strong&&locations.weak)note.textContent=recorded+'两次位置相同。请分别重新试振，无法区分时保留原设置。'
    else note.textContent=recorded+`请点击上方的握把${locations.strong?'弱':'强'}通道试振。`
  }
  function record(side){
    if(!channel)return
    if(!available()){reset('当前设备或振动接口已变化，请重新试振。');return}
    locations[channel]=side;channel='';display()
    if(ready())apply.focus({preventScroll:true})
    else get(locations.strong&&!locations.weak?'testweak':'teststrong').focus({preventScroll:true})
  }
  get('gripAtLeft').onclick=()=>record('左')
  get('gripAtRight').onclick=()=>record('右')
  clear.onclick=()=>{reset();get('teststrong').focus({preventScroll:true})}
  apply.onclick=()=>{
    if(channel||!ready())return
    if(!available()){reset('当前设备或振动接口已变化，请重新试振。');return}
    const swapped=locations.strong==='右'
    for(const [key] of gripDirections)get('adjust'+key).checked=config[key]=swapped
    get('pulseRequest')?.refresh?.()
    persist()
    reset(`路面、碰撞和跑偏提示已${swapped?'交换左右':'恢复默认'}。可模拟左路肩与向左跑偏确认振感。`)
    clear.focus({preventScroll:true})
  }
  for(const key of ['adjustreverseRoad','adjustreversePull','adjustrumble'])get(key).addEventListener('input',()=>reset())
  return {
    dismiss(){
      if(ready()){reset();return}
      if(channel){channel='';if(locations.strong||locations.weak)display();else reset()}
    },
    receive(key,response){
      if(!response?.motor||!['trigger-rumble','dual-rumble'].includes(response.type)){
        reset();return
      }
      if(motor!==response.motor)locations={}
      motor=response.motor;channel=key;delete locations[key]
      display()
    }
  }
}
export function gripProbe(profile,side,percent,duration){
  if(!profile.rumble||!profile.strength||!['strong','weak','mono'].includes(side))return null
  if(!Number.isInteger(percent)||percent<1||percent>maxGripBoost*100||![32,60,160].includes(duration))return null
  const scale=percent/100*profile.strength
  const title=side==='strong'?'握把强通道':side==='weak'?'握把弱通道':'单马达'
  // A nearly silent non-zero signal approaches gripBoost * strength. Drive a
  // single channel at that reference level without applying the boost twice.
  return {source:title+'起振试验',duration,gripOnly:side!=='mono',simpleOnly:side==='mono',
    strong:side==='weak'?0:scale*profile.strongGain,weak:side==='strong'?0:scale*profile.weakGain}
}
function bindGripProbe(vibration,testButtons,tryPulse,currentPanel){
  const panel=document.createElement('details')
  panel.id='gripProbe'
  panel.innerHTML=`<summary style="cursor:pointer">低强度试振（可选）</summary>
    <p id="gripProbeHint">从 5% 开始，调到刚能感觉到的强度。每次只试振一次，使用驾驶强度和通道比例，忽略现有起振补偿。短振和长振的感觉可能不同。</p>
    <div class="row"><label for="probeChannel">试验通道</label><select id="probeChannel"></select></div>
    <div class="row"><label for="probeDuration">试验时长</label><select id="probeDuration"><option value="32">32 毫秒</option><option value="60" selected>60 毫秒</option><option value="160">160 毫秒</option></select></div>
    <div class="row"><label for="probeLevel">试验比例</label><input id="probeLevel" type="range" min="1" max="${maxGripBoost*100}" step="1" value="5" aria-describedby="gripProbeHint probeRequest"><output for="probeLevel" id="probePercent" aria-live="off"></output></div>
    <small id="probeRequest"></small><div class="buttons"><button id="probeOnce">单次试振</button><button id="applyProbe" disabled>采用此起振补偿</button></div><p id="probeNote" role="status"></p>`
  get('gripBoostHint').after(panel)
  const channel=get('probeChannel'),duration=get('probeDuration'),level=get('probeLevel'),note=get('probeNote')
  const test=get('probeOnce'),apply=get('applyProbe')
  if(vibration.dualRumble||vibration.triggerRumble){
    channel.add(new Option('握把强通道','strong'));channel.add(new Option('握把弱通道','weak'))
  }
  if(vibration.pulse)channel.add(new Option('单马达','mono'))
  testButtons.push(test)
  let revision=0,confirmed=-1
  const sample=()=>gripProbe(config,channel.value,+level.value,+duration.value)
  const describe=pulse=>`${pulse.source}，请求强度 ${motorPercent(Math.max(pulse.strong,pulse.weak))}，持续 ${pulse.duration} 毫秒。`
  const refresh=()=>{
    revision++;apply.disabled=true;note.textContent=''
    const pulse=sample(),text=level.value+'%'
    get('probePercent').textContent=text;level.setAttribute('aria-valuetext',text)
    get('probeRequest').textContent=pulse?describe(pulse):'请先开启路感振动，并将驾驶振动强度调至 0% 以上。'
  }
  for(const input of [level,channel,duration,...['rumble','strength','strongGain','weakGain','gripBoost'].map(field=>get('adjust'+field))])input?.addEventListener('input',refresh)
  refresh()
  test.onclick=async()=>{
    if(!currentPanel())return
    const pulse=sample(),started=revision
    confirmed=-1;apply.disabled=true
    if(!pulse){note.textContent=get('probeRequest').textContent;return}
    const response=await tryPulse(pulse,describe(pulse),note)
    if(!currentPanel()||!response)return
    if(started!==revision){note.textContent='设置已经改变，请按当前参数重新试振。';return}
    confirmed=revision;apply.disabled=false
    note.textContent+='若能感觉到振动，可采用当前比例，两路握把共用此补偿。'
  }
  apply.onclick=()=>{
    if(!currentPanel()||confirmed!==revision||!sample())return
    const input=get('adjustgripBoost')
    input.value=+level.value/100;input.dispatchEvent(new Event('input',{bubbles:true}))
    note.textContent=`已采用 ${level.value}% 握把起振补偿。可用「模拟路感」中的「转向回正」比较。`
  }
}
function usableMotor(motor){
  return supportsMotor(motor,'dual-rumble')||supportsMotor(motor,'trigger-rumble')||supportsMotor(motor,'pulse')
}
function actuator(controller=pad){
  const primary=primaryMotor(controller)
  if(usableMotor(primary))return primary
  const secondary=secondaryMotors(controller)
  try{if(secondary)return Array.prototype.find.call(secondary,usableMotor)}catch{}
}
async function vibrate(pulse,status){
  if(!activeDeviceReady()||suspended||document.hidden)return false
  cancelVibration?.()
  const sequence=++motorSequence
  previewOwner=status?.owner??null
  let timer
  const cancelled=new Promise(resolve=>{
    cancelVibration=()=>resolve(false)
    timer=setTimeout(()=>{
      if(sequence!==motorSequence)return
      if(status?.sim&&!suspended&&!document.hidden&&!feedbackDevicesReady(controllerSnapshot())){
        if(sequence===motorSequence)stopMotor()
        return
      }
      if(status)status.timeout=true
      if(motorHistory[activeEffect])motorHistory[activeEffect].timeout++
      stopMotor(false)
    },900)
  })
  try{return await Promise.race([sendPulse(pulse,sequence,status),cancelled])}
  catch{return false}
  finally{
    clearTimeout(timer)
    if(sequence===motorSequence){
      cancelVibration=null;previewOwner=null;activeMotor=null;activeEffect=''
    }
  }
}
function motorSide(profile,field,layout){
  const code=profile[field],route=profile[field+'Motor']??'auto'
  if(!code||code==='-'||layout&&missingInput(code,layout))return 'off'
  if(route!=='auto')return route
  if(layout&&layout.mapping!=='standard')return 'off'
  return code==='b6'?'left':code==='b7'?'right':'off'
}
export function triggerLevels(pulse,profile,layout){
  const brake=motorSide(profile,'brake',layout),throttle=motorSide(profile,'throttle',layout)
  const level=side=>Math.max(brake===side?pulse.brakePulse||0:0,throttle===side?pulse.throttlePulse||0:0)
  return {leftTrigger:clamp(pulse.leftTrigger??level('left')*(profile.leftTriggerGain??1)),rightTrigger:clamp(pulse.rightTrigger??level('right')*(profile.rightTriggerGain??1))}
}
function motorOrder(pulse,triggers){
  if(pulse.triggerOnly)return ['trigger-rumble']
  return triggers.leftTrigger||triggers.rightTrigger?['trigger-rumble','dual-rumble','pulse']:['dual-rumble','trigger-rumble','pulse']
}
export function previewMotorRequest(pulse,profile,layout,capabilities){
  if(!capabilities||!pulse)return null
  const triggers=triggerLevels(pulse,profile,layout)
  const routes={'trigger-rumble':'triggerRumble','dual-rumble':'dualRumble',pulse:'pulse'}
  const type=motorOrder(pulse,triggers).find(route=>capabilities[routes[route]]&&(route==='pulse'?!pulse.gripOnly:!pulse.simpleOnly))
  if(!type)return null
  if(type==='pulse')return {type,title:'单马达',duration:pulse.simpleDuration??pulse.duration,channels:[{label:'单马达',level:clamp(Math.max(pulse.strong,pulse.weak))}]}
  const channels=[{label:'握把强通道',level:clamp(pulse.strong)},{label:'握把弱通道',level:clamp(pulse.weak)}]
  if(type==='trigger-rumble')channels.push({label:'左扳机',level:triggers.leftTrigger},{label:'右扳机',level:triggers.rightTrigger})
  return {type,title:type==='trigger-rumble'?'握把与扳机':'握把双马达',duration:pulse.duration,channels}
}
function motorPercent(level){
  return level>0&&level<0.01?'不足 1%':`${Math.round(level*100)}%`
}
function describeMotor(response){
  const {type,leftTrigger,rightTrigger,triggerFallback}=response
  if(type==='trigger-rumble')return `扳机接口已响应，左 ${motorPercent(leftTrigger)}，右 ${motorPercent(rightTrigger)}。`
  const device=type==='dual-rumble'?'握把双马达':'单马达'
  return triggerFallback?`扳机请求未完成，已改用${device}。`:`${device}接口已响应。`
}
function tuneGrip(pulse,profile){
  const swapPull=profile.reversePull&&(pulse.source==='向左跑偏'||pulse.source==='向右跑偏')
  if(swapPull){
    const strong=pulse.strong
    pulse.strong=pulse.weak; pulse.weak=strong
  }
  // A cheap eccentric motor may not start at low duty. Lift the dominant
  // channel toward the driver's chosen ceiling, applying the same factor to
  // both sides so the directional balance survives. A silent side stays off.
  if(profile.gripBoost&&!pulse.texture){
    const peak=Math.max(pulse.strong,pulse.weak)
    if(peak>0&&peak<profile.strength){
      const factor=1+profile.gripBoost*(profile.strength-peak)/peak
      pulse.strong*=factor
      pulse.weak*=factor
    }
  }
  pulse.strong*=profile.strongGain
  pulse.weak*=profile.weakGain
  return pulse
}
function feedbackDevicesReady(reported){
  if(!pad||disconnected||pedalSource?.disconnected&&pedalSource.pad)return false
  const current=reported?matchingSnapshot(reported,device,activeIndex,pad,activeLayout):pad
  if(!current||pad.connected===false||pad.index!==activeIndex||pad.id!==activeId||!matchesLayout(activeLayout,pad)){
    disconnected=true
    stopMotor()
    return false
  }
  if(pedalSource?.pad&&(!samePort(pedalSource,pedalSource.pad)||
    reported&&!matchingSnapshot(reported,pedalSource.key,pedalSource.index,pedalSource.pad,pedalSource.layout))){
    pedalSource.disconnected=true
    stopMotor()
    return false
  }
  if(activeMotor&&!attachedMotor(current,activeMotor)){
    stopMotor()
    return false
  }
  return current
}
function syncMotorClock(now){
  const reversed=now<lastMotorClock
  lastMotorClock=now
  if(reversed){
    motorRetries=new WeakMap()
    stopMotor()
  }
}
function motorRequestCurrent(sequence,status){
  if(sequence===motorSequence&&status?.sim)syncMotorClock(performance.now())
  if(sequence!==motorSequence||suspended||document.hidden)return false
  if(status?.sim){
    const current=feedbackDevicesReady(controllerSnapshot())
    if(!current)return false
    status.current=current
  }
  if(!activeDeviceReady(!!status?.sim))return false
  if(status?.owner){
    status.current=matchingSnapshot(controllerSnapshot(),device,activeIndex,pad,activeLayout)
    if(!status.current||activeMotor&&!attachedMotor(status.current,activeMotor)){
      stopMotor(false)
      return false
    }
    return status.owner.isConnected&&get('dialog').open
  }
  if(status?.sim)return status.sim.resetSerial===status.resetSerial&&!get('dialog').open
  return true
}
async function sendPulse(pulse,sequence,status){
  const startedAt=performance.now(),timings=motorTimings
  const {strong:strongMagnitude,weak:weakMagnitude,duration}=pulse
  const initial={duration,strongMagnitude:clamp(strongMagnitude),weakMagnitude:clamp(weakMagnitude),startDelay:0}
  const motors=motorList(status?.current??pad)
  const expected=status?.sim?expectedMotorCommand(previewMotorRequest(pulse,pedalSource?{}:config,activeLayout,motorCapabilities(motors))):null
  let triggers=triggerLevels(pulse,pedalSource?{}:config,activeLayout)
  const triggerPulse=triggers.leftTrigger||triggers.rightTrigger
  const types=motorOrder(pulse,triggers)
  let retry=false
  for(const type of types)for(const motor of motors){
    const simple=type==='pulse'
    if(simple&&pulse.gripOnly||!simple&&pulse.simpleOnly||!supportsMotor(motor,type))continue
    const routes=motorRetries.get(motor),prior=routes?.get(type)
    if(status?.sim&&performance.now()<prior?.retryAt)continue
    if(retry&&!motorRequestCurrent(sequence,status))return false
    if(retry&&status?.current&&!attachedMotor(status.current,motor))continue
    if(retry&&status?.sim&&pulse.superseded)return false
    if(retry&&status?.sim&&staleDriverCue(status.sim,pulse,performance.now())){
      status.expired=true
      return false
    }
    if(retry&&pulse.steeringCue&&(pulse.steeringExpired||steeringCue(status.sim)!==pulse.steeringCue)){
      status.expired=true;pulse.steeringExpired=true
      return false
    }
    if(retry&&pulse.flatContacts&&(pulse.flatExpired||!flatContactsCurrent(status.sim,pulse.flatContacts,performance.now()))){
      status.expired=true
      return false
    }
    if(retry&&pulse.rimContacts&&(pulse.rimExpired||!rimContactsCurrent(status.sim,pulse))){
      status.expired=true
      return false
    }
    if(retry&&status?.sim&&performance.now()>(pulse.expiresAt??startedAt+roadRetryWindow)){
      status.expired=true
      return false
    }
    const scale=retry?pulse.peakScale??1:1
    const settings=scale===1?initial:{...initial,strongMagnitude:initial.strongMagnitude*scale,weakMagnitude:initial.weakMagnitude*scale}
    if(retry&&status?.sim&&triggerPulse&&type==='trigger-rumble'){
      checkPedalContacts(status.sim,pulse)
      triggers=triggerLevels(pulse,pedalSource?{}:config,activeLayout)
    }
    motorRequests.set(motor,sequence)
    activeMotor=motor;activeEffect=type
    const counts=motorHistory[type]??={complete:0,rejected:0,preempted:0,timeout:0,recovered:0}
    try{
      const sentDuration=simple?(pulse.simpleDuration??duration):duration
      const attemptAt=retry?performance.now():startedAt
      const result=simple?await motor.pulse(Math.max(settings.strongMagnitude,settings.weakMagnitude),sentDuration):await motor.playEffect(type,type==='trigger-rumble'?{...settings,...triggers}:settings)
      const finishedAt=performance.now()
      if(!motorRequestCurrent(sequence,status))return false
      if(simple?result===true:result==='complete'){
        routes?.delete(type)
        counts.complete++
        if(retry)counts.recovered++
        const source=pulse.source??(pulse.triggerOnly?triggers.leftTrigger?'左扳机单侧试振':'右扳机单侧试振':'试振')
        lastMotorCommand={type,source,duration:sentDuration,recovered:retry}
        if(expected)lastMotorCommand.expected=expected
        if(simple)lastMotorCommand.strength=Math.max(settings.strongMagnitude,settings.weakMagnitude)
        else{
          Object.assign(lastMotorCommand,settings)
          if(status?.owner&&/^([左右]后视镜擦碰|[左右]侧碰撞)$/.test(source))lastMotorCommand.preview=true
          if(pulse.reverseRoad)lastMotorCommand.reverseRoad=true
          if(type==='trigger-rumble')Object.assign(lastMotorCommand,triggers)
        }
        if(status?.sim&&pulse.vehicle){
          lastMotorCommand.vehicle=pulse.vehicle
          rememberDriveSignals(driveSignals,lastMotorCommand)
        }
        lastMotorTiming=recordMotorTiming(timings,status?.sim?'drive':'preview',type,startedAt,attemptAt,finishedAt,sentDuration,retry)
        if(diagnostics)Object.assign(diagnostics,{lastMotorCommand,lastMotorTiming})
        return {type,motor,duration:sentDuration,peak:Math.max(settings.strongMagnitude,settings.weakMagnitude),until:attemptAt+sentDuration,...triggers,triggerFallback:!!triggerPulse&&type!=='trigger-rumble'&&[...motors].some(item=>supportsMotor(item,'trigger-rumble'))}
      }
      if(result==='preempted'){
        if(status)status.preempted=true
        counts.preempted++;return false
      }
    }catch{
      if(!motorRequestCurrent(sequence,status))return false
    }
    if(status?.sim){
      const failures=Math.min(5,(prior?.failures||0)+1)
      const delay=failures<2?0:750*2**(failures-2)
      const failed=routes??new Map()
      failed.set(type,{failures,retryAt:performance.now()+delay})
      if(!routes)motorRetries.set(motor,failed)
    }
    if(status)status.rejected=true
    counts.rejected++;retry=true
  }
  return false
}
const minimumFeedback=0.045
const wetBrakePattern={source:'制动盘水膜',strong:0.05,weak:0.22,duration:37,gap:50}
const coldBrakePattern={source:'制动盘低温',strong:0.12,weak:0.17,duration:63,gap:85}
const hotBrakePattern={source:'制动热衰减',strong:0.29,weak:0.08,duration:91,gap:105}
const brakePatterns=new Map([[wetBrakePattern.source,wetBrakePattern],[coldBrakePattern.source,coldBrakePattern],[hotBrakePattern.source,hotBrakePattern]])
const rimPattern={source:'轮圈受损',strong:0.32,weak:0.14,duration:36,gap:65,bias:'rimBias',durationBias:10}
const flexPattern={source:'轮胎失压',strong:0.46,weak:0.09,duration:58,gap:94,bias:'flexBias',durationBias:12}
const flatPattern={source:'胎面磨平',strong:0.23,weak:0.37,duration:28,gap:54,bias:'flatBias',durationBias:8}
const feedbackPatterns=[
  {source:'转向回正',strong:0.15,weak:0.12,duration:32,gap:45},
  {source:'向左跑偏',strong:0.33,weak:0.06,duration:39,simpleDuration:20,gap:51},
  {source:'向右跑偏',strong:0.06,weak:0.33,duration:39,simpleDuration:50,gap:51},
  {source:'DRS 就绪',strong:0.06,weak:0.38,duration:33,gap:65},
  {source:'方向盘打满',strong:0.46,weak:0.12,duration:41,gap:72},
  {source:'悬架触底',strong:0.73,weak:0.21,duration:52,gap:98},
  {source:'车轮落地',strong:0.68,weak:0.24,duration:46,gap:96},
  {source:'坡底增载',strong:0.38,weak:0.095,duration:86,gap:105},
  {source:'坡顶卸载',strong:0.035,weak:0.27,duration:42,gap:65},
  {source:'轮圈冲击',strong:0.94,weak:0.51,duration:34,gap:76,bias:'strikeBias',durationBias:12,opposite:0.28},
  rimPattern,flexPattern,
  flatPattern,
  {source:'胎面泥沙',strong:0.055,weak:0.18,duration:24,gap:162,shorten:70},
  {source:'换挡',strong:0.47,weak:0.14,duration:42,gap:84},
  {source:'ABS',strong:0.48,weak:0.27,duration:45,gap:100},
  {source:'稳定辅助减压',strong:0.18,weak:0.26,duration:30,gap:150},
  ...brakePatterns.values(),
  {source:'抱死',strong:0.77,weak:0.43,duration:85,gap:135},
  {source:'路肩',strong:0.52,weak:0.79,duration:54,gap:135,shorten:50,bias:'curbBias',durationBias:19,opposite:0.31},
  {source:'擦墙',strong:0.42,weak:0.71,duration:61,gap:135,shorten:50},
  {source:'草地',strong:0.52,weak:0.38,duration:72,gap:170,shorten:70,bias:'grassBias',durationBias:15},
  {source:'砂石',strong:0.43,weak:0.61,duration:38,gap:113,shorten:47,bias:'gravelBias',durationBias:10},
  {source:'植草砖',strong:0.19,weak:0.51,duration:32,gap:55,bias:'paverBias',durationBias:8},
  {source:'缓冲区',strong:0.13,weak:0.28,duration:48,gap:160,shorten:55,bias:'runoffBias',durationBias:12},
  {source:'牵引力控制',strong:0.12,weak:0.36,duration:38,gap:112},
  {source:'起步空转',strong:0.16,weak:0.44,duration:52,gap:96},
  {source:'驱动轮空转',strong:0.13,weak:0.28,duration:35,gap:82},
  {source:'恢复抓地',strong:0.57,weak:0.16,duration:34,gap:96},
  {source:'水膜',strong:0.34,weak:0.17,duration:94,gap:190},
  {source:'前轴抓地余量低',strong:0.045,weak:0.24,duration:19,gap:26},
  {source:'后轴抓地余量低',strong:0.24,weak:0.045,duration:44,gap:51},
  {source:'两轴抓地余量低',strong:0.18,weak:0.18,duration:31,gap:38},
  {source:'前轮侧滑',strong:0.11,weak:0.5,duration:55,simpleDuration:36,gap:96},
  {source:'后轮侧滑',strong:0.5,weak:0.19,duration:76,simpleDuration:96,gap:125},
  {source:'滑移',strong:0.13,weak:0.49,duration:85,simpleDuration:62,gap:135}
]
for(const pattern of feedbackPatterns)pattern.gain=gainForCue(pattern.source)
function elevationPulse(sim,state,now,fresh){
  const gravity=sim.normalGravity/9.81
  const direction=gravity>=1.35?1:gravity<=0.62?-1:0
  if(fresh||state.airborne||!Number.isFinite(gravity)||Math.abs(sim.speed)<10||sim.path?.track?.oval||now<state.retryAt){
    state.elevation=direction;state.elevationLevel=0;state.elevationUntil=0
    return
  }
  if(state.elevation===1&&gravity<=1.12||state.elevation===-1&&gravity>=0.87){
    state.elevation=0;state.elevationLevel=0
  }
  if(direction&&!state.elevation){
    state.elevation=direction;state.elevationUntil=now+125
  }
  if(now>state.elevationUntil)state.elevationLevel=0
  else if(direction&&state.elevationUntil){
    const load=direction>0?(gravity-1.2)/0.8:(0.76-gravity)/0.58
    state.elevationLevel=Math.max(state.elevationLevel||0,Math.sqrt(clamp(load)))
  }
}
function suspensionPeak(wheel,peaks,other,contact,now,speed,continuous){
  const stop=wheel.compression>0?wheel.stop||0:0
  if(stop<0.16)peaks.bottomed=false
  if(speed<=4||now>peaks.stopUntil)peaks.stop=0
  if(stop>0.56){
    if(!peaks.bottomed&&continuous&&speed>4&&!(now<peaks.nextStop)){
      const paired=other?.strikeAt<now&&now-other.strikeAt<=50
      if(!paired){
        peaks.strikeAt=now
        peaks.stopUntil=now+90;peaks.nextStop=now+160
      }
    }
    peaks.bottomed=true
    if(now<=peaks.stopUntil&&speed>4){
      const level=clamp(0.42*stop+Math.abs(wheel.bumpVelocity||0)*0.48+Math.abs(wheel.velocity||0)*0.64)
      peaks.stop=Math.max(peaks.stop||0,contact*level)
    }
  }
  return peaks.stop||0
}
function flatContact(wheel){
  return roadContact(wheel)*(1-clamp(wheel.hydro||0))
}
function flatContactsCurrent(sim,contacts,now){
  if(sim.settings?.wear===false||!(Math.abs(sim.speed)>1))return false
  return contacts.every(({wheel,angle,direction,until,spin})=>{
    if(now>until||!sim.wheels?.includes(wheel)||!flatContact(wheel)||!(wheel.flatSpot>0))return false
    if(angle!==wheel.flatAngle||direction!==Math.sign(wheel.rimSpeed))return false
    const phase=(spin-wheel.spin)*direction
    return phase>=0&&phase<=Math.PI/2
  })
}
function flatSpotPulse(sim,state,now){
  const pending=state.pendingPulse
  if(pending?.flatContacts&&!pending.flatExpired&&!flatContactsCurrent(sim,pending.flatContacts,now))pending.flatExpired=true
  const moving=sim.settings?.wear!==false&&Math.abs(sim.speed)>1&&!(now<state.retryAt)
  if(!moving||!(now>=state.lastFrame&&now-state.lastFrame<=sampleGap)){
    state.flatSpins=null;state.flatLevel=0
  }
  if(!moving)return 0
  let peak=0,left=0,right=0
  for(const wheel of sim.wheels||[]){
    if(!(wheel.flatSpot>0)||!Number.isFinite(wheel.spin)||!Number.isFinite(wheel.flatAngle)){
      state.flatSpins?.delete(wheel)
      continue
    }
    state.flatSpins??=new WeakMap()
    const mark=state.flatSpins.get(wheel)
    if(!mark||mark.angle!==wheel.flatAngle){
      state.flatSpins.set(wheel,{spin:wheel.spin,angle:wheel.flatAngle,level:0})
      continue
    }
    const before=mark.spin,direction=Math.sign(wheel.rimSpeed)
    mark.spin=wheel.spin
    const contact=flatContact(wheel)
    if(!direction||!contact){mark.level=0;continue}
    const turn=2*Math.PI
    const angle=(mark.angle-mark.spin)*direction
    const turns=Math.floor(angle/turn)
    if(!state.flatLevel||now>mark.until||mark.direction!==direction||angle-turns*turn>Math.PI/2)mark.level=0
    if(turns>Math.floor((mark.angle-before)*direction/turn)){
      mark.level=clamp(wheel.flatSpot)*contact*clamp(Math.abs(wheel.rimSpeed)/12)*(1-0.65*unpaved(wheel))
      mark.until=now+28;mark.direction=direction;mark.contactSpin=mark.angle-direction*turns*turn
    }
    peak=Math.max(peak,mark.level)
    if(wheel.side<0)left=Math.max(left,mark.level)
    if(wheel.side>0)right=Math.max(right,mark.level)
  }
  state.flatBias=left||right?(right-left)/peak:undefined
  state.flatLevel=peak
  return peak
}
function roadContact(wheel){
  if(wheel.airborne)return 0
  if(wheel.load===undefined&&wheel.staticLoad===undefined)return 1
  if(!Number.isFinite(wheel.load)||!(wheel.load>0))return 0
  return Number.isFinite(wheel.staticLoad)?clamp(wheel.load/Math.max(wheel.staticLoad,1)):1
}
function groundSpeed(sim){
  return Math.hypot(sim.speed||0,sim.lat||0)
}
function pavingSpeed(sim,wheel,speed){
  const heading=sim.yaw-sim.road?.yaw
  if(!Number.isFinite(heading))return speed
  const yawRate=sim.yawRate||0
  const forward=sim.speed-(wheel.offset||0)*yawRate
  const lateral=(sim.lat||0)+(wheel.arm||0)*yawRate
  return Math.abs(forward*Math.cos(heading)-lateral*Math.sin(heading))
}
function holdRoadPeak(peaks,field,level,now,duration,angle=NaN){
  if(!level&&!peaks[field])return 0
  const queue=peaks[field+'Samples']??=[]
  if(!peaks[field]||level>=peaks[field])queue.length=0
  let expired=0
  while(expired<queue.length&&now>queue[expired+1])expired+=3
  if(expired){
    queue.copyWithin(0,expired)
    queue.length-=expired
  }
  if(level>0){
    while(queue.length&&level>=queue[queue.length-3])queue.length-=3
    if(!queue.length||queue[queue.length-2]<now+duration)queue.push(level,now+duration,angle)
  }
  if(field==='slip')peaks.angle=queue[2]
  peaks[field]=queue[0]||0
  return peaks[field]
}
function landingLevel(wheel,peaks,contact,now){
  if(peaks.lifted!==undefined){
    peaks.flight=Math.max(0,now-peaks.lifted)
    peaks.lifted=undefined;peaks.touchdown=now
  }
  if(!(now-peaks.touchdown<=48))return 0
  const mismatch=clamp(Math.abs(wheel.landingSlip||0)/10)
  const work=clamp(Math.max(0,wheel.landingHeat||0)/Math.max(1,wheel.staticLoad*5))
  const compression=clamp(Math.max(0,wheel.velocity||0)/0.8)
  const impact=clamp(peaks.flight/100)*0.55+compression*0.45
  return contact*Math.max(impact,Math.sqrt(work),mismatch)
}
function wheelLock(wheel,speed){
  const rolling=wheel.hubSpeed??speed
  if(Math.abs(rolling)<=2)return 0
  if(wheel.brakeLocked===true&&!wheel.abs)return 1
  if(wheel.rimSpeed===0&&wheel.relaxedRatio==null&&Number.isFinite(wheel.hubSpeed))return 1
  const ratio=wheel.relaxedRatio??wheel.slipRatio??0
  return clamp((-ratio*Math.sign(rolling)-0.28)/0.62)
}
function spinRecovery(wheel,peaks,contact,now){
  const excess=Math.abs(wheel.overspeed||0)
  const previous=peaks.excess||0
  peaks.excess=excess
  if(peaks.landing||wheel.landingSlip||wheel.landingHeat>0){
    peaks.grip=0;peaks.recovered=true
    return 0
  }
  if(excess>previous){peaks.recovered=false;peaks.grip=0}
  if(!peaks.recovered&&previous>1&&excess<previous&&wheel.spinHeat>0){
    const work=clamp(wheel.spinHeat/Math.max(1,wheel.staticLoad*4))
    peaks.grip=contact*Math.sqrt(work)*clamp(previous/6)
    peaks.gripUntil=now+90;peaks.recovered=true
  }
  return now<=peaks.gripUntil?peaks.grip:0
}
function throttleStopsReverse(throttleDemand,brakeDemand,throttle,brake){
  return throttleDemand>brakeDemand||throttleDemand===brakeDemand&&throttle>brake
}
function pedalRoute(sim,state,reverse){
  const brake=state.brakeInput??(reverse?sim.throttle:sim.brake)??1
  const throttle=state.throttleInput??sim.throttle??1
  const brakeDemand=state.brakeDemand??brake,throttleDemand=state.throttleDemand??throttle
  const coasting=!!sim.reverseCoast&&!reverse
  const stopping=coasting&&throttleStopsReverse(throttleDemand,brakeDemand,throttle,brake)
  const appliedBrake=brake>=brakeDemand?brake:0,appliedThrottle=throttle>=throttleDemand?throttle:0
  return {coasting,stopping,assistBrake:sim.assistBrake,pressure:stopping?appliedThrottle:appliedBrake,drive:reverse?appliedBrake:appliedThrottle}
}
function impactLocation(sim,impact,previous){
  if(!(sim.car?.width>0)||!Number.isFinite(sim.clock)||!sim.damage?.contact)return
  const {contact,priorContacts}=sim.damage
  const intensity=hit=>hit?.clock===sim.clock&&Number.isFinite(hit.right)&&Number.isFinite(hit.speed)?hit.speed/(hit.wall?10:15):0
  let hit=contact,peak=intensity(hit)
  for(const entry of priorContacts??[]){
    const level=intensity(entry.contact)
    if(level>peak){peak=level;hit=entry.contact}
  }
  const level=clamp(peak)
  if(level<=0.08||level>impact)return
  const bias=clamp(2*hit.right/sim.car.width,-1,1)
  const opposite=previous&&previous.clock<sim.clock&&sim.clock-previous.clock<=0.3&&Math.abs(previous.bias)>0.5&&Math.abs(bias)>0.5&&previous.bias*bias<0
  if(level!==impact&&!opposite)return
  const padded=hit.wall&&paddedBarrier(sim.path,hit.pose?.wallStation,hit.pose?.side)
  return {bias,padded,level,peak,clock:sim.clock,opposite,contactSpeed:hit.speed}
}
function impactPulse(level,{bias=0,padded=false}={},expiresAt,reverseRoad=false){
  if(padded)level*=0.68
  const pulse={source:padded?'缓冲墙碰撞':'碰撞',strong:level,weak:level*0.53,duration:padded?146:110,expiresAt}
  if(!bias)return pulse
  const blend=Math.abs(bias)
  if(blend>0.5)pulse.source=(bias<0?'左侧':'右侧')+pulse.source
  pulse.strong=level*(1-blend)+(bias<0?level:level*0.28)*blend
  pulse.weak=pulse.weak*(1-blend)+(bias<0?level*0.28:level)*blend
  if(reverseRoad){
    const strong=pulse.strong
    pulse.strong=pulse.weak;pulse.weak=strong;pulse.reverseRoad=true
  }
  pulse.simpleDuration=Math.round(pulse.duration+26*bias)
  return pulse
}
const sampledWheelPeaks=new WeakMap()
function mirrorFeedback(sim,state,now){
  const strikes=sim.damage?.mirrorStrikes
  if(!strikes||sim.settings?.damage===false||!Number.isFinite(sim.clock)){
    state.mirror=null
    return null
  }
  let cue=state.mirror
  for(const side of [-1,1]){
    const strike=strikes[side]
    if(!strike||!valid(strike.pulse,0,1)||!strike.pulse)continue
    if(strike.clock===sim.clock&&cue?.clock!==strike.clock){
      cue=state.mirror={clock:strike.clock,until:now+90,left:0,right:0}
    }
    if(cue&&cue.clock===strike.clock&&cue.until){
      const channel=side<0?'left':'right'
      cue[channel]=Math.max(cue[channel],strike.pulse)
    }
  }
  if(!cue||!cue.until)return null
  if(now>cue.until||sim.clock<cue.clock||sim.clock-cue.clock>0.09000001||now<state.retryAt){
    cue.until=0
    return null
  }
  return cue
}
function mirrorPulse(cue,state,now,strength){
  const {left,right,until}=cue
  cue.until=0;state.nextPulse=now+52
  const peak=Math.max(left,right),bias=(right-left)/peak
  const source=(bias<0?'左':bias>0?'右':'')+'后视镜擦碰'
  const gain=0.42*Math.sqrt(peak)*strength
  const direction=state.reverseRoad?-bias:bias
  const strong=gain*(1-0.74*Math.max(0,direction)),weak=gain*(1+0.74*Math.min(0,direction))
  const pulse={source,strong,weak,duration:29,simpleDuration:Math.round(29+10*bias),cueUntil:until,mirrorClock:cue.clock}
  if(bias&&state.reverseRoad)pulse.reverseRoad=true
  return pulse
}
function drsReminderAvailable(sim){
  return sim.drsReady&&sim.drsRequest===false&&valid(sim.trim??0,0,0.1)&&!sim.brake&&!sim.handTravel&&!sim.settings?.wet
}
function movingForward(sim){
  return sim.speed>4&&!(sim.reversing??(sim.reverseTime>0.42))
}
function sampleDriverCues(sim,state,now){
  const continuous=now-state.lastFrame<=sampleGap&&!(now<state.retryAt)
  // Observe the release threshold on fixed physics steps too, so a brief
  // drop between render frames can arm the next genuine acceleration.
  if(!state.shiftCueGain||state.shiftCueGear!==sim.gear||sim.rev<.92){
    state.shiftCueArmed=true
    state.shiftCueGear=sim.gear
  }
  if(!continuous||!drsReminderAvailable(sim))state.drsUntil=0
  else if(state.drsReady===false&&!(now<state.nextDrs))state.drsUntil=now+200
  state.drsReady=sim.drsReady
  const previous=state.gear,gear=sim.gear
  state.gear=gear
  if(!continuous||!movingForward(sim)||now>state.shiftUntil||gear!==previous)state.shiftLevel=0
  if(!continuous||gear===previous||!Number.isInteger(gear)||!Number.isInteger(previous)||!movingForward(sim)||!(sim.setup?.shiftTime>0))return
  const kickdown=(sim.setup.gearbox==='auto8'||sim.setup.gearbox==='jesko')&&sim.shift>0&&previous-gear>1&&gear>0
  if(Math.abs(gear-previous)!==1&&!kickdown)return
  const load=gear>previous?clamp(sim.throttle||0):0.34+0.36*clamp((kickdown?sim.throttle:sim.brake)||0)
  state.shiftLevel=load*(1-clamp(sim.setup.shiftTorque));state.shiftUntil=now+90
}
function releaseWheelStop(state){
  const {wheelTarget,steeringLimit,pendingPulse}=state
  if(steeringLimit&&Number.isFinite(wheelTarget)&&Math.abs(wheelTarget)<0.94)state.steeringLimit=0
  if(state.limitUntil&&!(wheelTarget*steeringLimit>=0.94))state.limitUntil=0
  if(pendingPulse?.wheelStop&&!(wheelTarget*pendingPulse.wheelStop>=0.94))pendingPulse.cueUntil=0
}
function waterLiftAvailable(sim,wheel){
  return sim.settings?.wet!==false&&Number.isFinite(wheel.hydro)&&(wheel.looseShare!==1||sim.path?.track?.city)
}
function poweredAxles(sim){
  const front=sim.energy?.frontSplit??frontDrive(sim)
  return (front>0?1:0)|(front<1&&rearCoupling(sim.setup,sim.handTravel)>0?2:0)
}
function spinningAxles(sim){
  if(!(sim.speed>7&&sim.throttle>0.1)||sim.settings?.stability!==false||sim.reversing||sim.reverseCoast||sim.hillHold>0)return 0
  if(!sim.setup||!sim.car||sim.wheels?.length!==4)return 0
  return poweredAxles(sim)
}
function drivenContact(wheel,axles){
  return !!(axles&(wheel.front?1:2))&&roadContact(wheel)>0&&wheel.hubSpeed>2&&!wheel.handLocked&&!wheel.abs&&!wheel.tc&&!(wheel.spinHeat>0||wheel.spinBrakeHeat>0||wheel.landingSlip)
}
// The HUD reads the same contact levels as the motor mixer. Keeping these
// functions pure lets a pad without haptics display them without starting a
// second feedback run or consuming audio's curb and rim-strike samples.
function driveSpinLevel(sim,wheel,contact){
  const excess=Math.min(wheel.overspeed,wheel.rimSpeed-wheel.hubSpeed)
  return clamp((excess-0.42)/5.2)*clamp((sim.throttle-0.1)/0.52)*contact
}
function wheelSlipLevel(sim,wheel,contact,locking){
  const sideways=clamp((Math.abs(sim.lat||0)-3)/7)*clamp((Math.abs(wheel.slipAngle||0)-0.083)*5.5)
  return Math.max(sideways,wheel.slip||0)*contact*(1-locking)
}
function curbSignalLevel(sim,wheel,contact,crest){
  const share=wheel.curbShare??Number(wheel.road==='curb')
  const profile=wheel.curb??(sim.curb||0)*share
  const bump=share*clamp(Math.abs(wheel.bumpVelocity||0)/1.4)
  return Math.max(0.69*crest,share>0?(profile*0.69+0.31*bump)*contact:0)
}
function absSignalLevel(wheel,contact){
  if(!wheel.abs)return 0
  return contact*(0.22+0.78*Math.sqrt(clamp((wheel.absRelease??1)*2)))
}
function tractionSignalLevel(sim,wheel,contact){
  if(!wheel.tc||sim.settings?.stability===false)return 0
  const intervention=Number.isFinite(wheel.tcRelease)?Math.sqrt(clamp(wheel.tcRelease)):clamp((Math.abs(wheel.slipRatio??0.127)-0.04)/0.087)
  return contact*(0.25+0.75*intervention)
}
function upshiftCueReady(sim){
  return sim.started&&!sim.gridHeld&&sim.speed>1&&!sim.reverseCoast&&sim.throttle>.04&&!(sim.brake>.04||sim.handTravel>.04)&&sim.wheels?.some(roadContact)&&upshiftLight(sim)
}
function staleDriverCue(sim,pulse,now){
  if(pulse.cueUntil===undefined)return false
  if(!pulse.cueUntil||now>pulse.cueUntil)return true
  if(pulse.slowNotice)return slowZoneCue(sim)!==pulse.source
  if(pulse.shiftCue)return sim.gear!==pulse.cueGear||!upshiftCueReady(sim)
  if(pulse.texture)return textureExpired(sim,pulse)
  if(pulse.reserveSerial!==undefined)return !reserveActive(sim,pulse.reserveSerial)
  if(pulse.launch){
    const {reverse,level,contacts,pressure}=pulse.launch
    if(reverse!==(sim.reversing??(sim.reverseTime>0.42)))return true
    const remaining=launchSpin(sim,groundSpeed(sim),contacts)
    pulse.peakScale=Math.min(pulse.peakScale??1,remaining/level)
    const field=reverse?'brakePulse':'throttlePulse'
    pulse[field]=Math.min(pulse[field],pressure*pulse.peakScale)
    return remaining*0.44<minimumFeedback
  }
  if(pulse.peakContacts){
    const water=pulse.peakSignal==='hydro',stability=pulse.peakSignal==='stability'
    const spin=pulse.peakSignal==='powerSpin',axles=spin&&spinningAxles(sim)
    const service=pulse.peakSignal==='serviceLock',lock=service||pulse.peakSignal==='rearLock'
    if(water&&groundSpeed(sim)<=1||(service||stability)&&!(sim.brake>0))return true
    if(stability&&(!sim.settings?.stability||!movingForward(sim)))return true
    if(lock&&pulse.lockReverse!==(sim.reversing??(sim.reverseTime>0.42)))return true
    let remaining=0
    for(const [wheel,contact] of pulse.peakContacts){
      const stopped=lock&&(wheel.abs||!((wheel.hubSpeed??sim.speed)*contact.direction>2)||service&&(wheel.handLocked||wheel.front===false&&sim.handTravel>0))
      contact.level=Math.min(contact.level,roadContact(wheel))
      if(stopped||now>contact.until||!sim.wheels?.includes(wheel)||!contact.level||water&&!waterLiftAvailable(sim,wheel)||spin&&!drivenContact(wheel,axles))pulse.peakContacts.delete(wheel)
      else remaining=Math.max(remaining,contact.level)
    }
    pulse.peakScale=remaining/pulse.peakLevel
    if(pulse.peakPedal)pulse[pulse.peakPedal]=Math.min(pulse[pulse.peakPedal],pulse.peakPressure*pulse.peakScale)
    return !pulse.peakContacts.size||stability&&sim.wheels.some(wheel=>roadContact(wheel)&&(wheel.abs||wheelLock(wheel,sim.speed)))
  }
  const brakePattern=brakePatterns.get(pulse.source)
  if(brakePattern){
    const speed=groundSpeed(sim),levels=discFeedback(sim,speed,true)
    if(!levels)return true
    return levels[pulse.source]*Math.max(brakePattern.strong,brakePattern.weak)*clamp((speed-1)/6)<minimumFeedback
  }
  if(pulse.mirrorClock!==undefined){
    const strikes=sim.damage?.mirrorStrikes
    const latest=Math.max(strikes?.[-1]?.clock??-Infinity,strikes?.[1]?.clock??-Infinity)
    return sim.settings?.damage===false||latest!==pulse.mirrorClock||!valid(sim.clock-latest,0,0.09000001)
  }
  if(pulse.wheelStop)return !(Math.abs(sim.speed)>1)
  return pulse.source==='换挡'?sim.gear!==pulse.cueGear||!movingForward(sim):!drsReminderAvailable(sim)
}
function takeRoadPeaks(sim,state,now,speed,intermediate=false){
  const moving=state&&speed>1&&!(now<state.retryAt)
  if(state&&!(sim.brake>=0.08))state.wetBrakeSent=false
  const pending=state?.pendingPulse
  if(pending)checkPedalContacts(sim,pending,now)
  if(pending&&staleDriverCue(sim,pending,now))pending.cueUntil=0
  if(state?.limitUntil&&!(Math.abs(sim.speed)>1))state.limitUntil=0
  if(state)sampleDriverCues(sim,state,now)
  if(state&&intermediate&&sim.damage?.mirrorStrikes)mirrorFeedback(sim,state,now)
  if(pending?.steeringCue&&!pending.steeringExpired&&steeringCue(sim)!==pending.steeringCue)pending.steeringExpired=true
  if(pending?.rimContacts&&!pending.rimExpired&&!rimContactsCurrent(sim,pending))pending.rimExpired=true
  const reverse=sim.reversing??(sim.reverseTime>0.42)
  const route=state&&pedalRoute(sim,state,reverse)
  if(pending&&(reverse!==state.reversePulse||route.stopping!==state.pedalRoute?.stopping)){
    pending.brakePulse=0
    pending.throttlePulse=0
  }else if(pending){
    limitAssistedPulse(pending,route,route.pressure)
    if(sim.throttle===0&&!route.stopping){
      if(reverse)pending.brakePulse=0
      else pending.throttlePulse=0
    }
  }
  const clock=Number.isFinite(sim.clock)?sim.clock*1000:now
  if(state&&(!moving||sim.settings?.damage===false))state.rimPhases=null
  const previous=state?.roadSample??state?.lastFrame
  const uninterrupted=state&&now>=previous&&now-previous<=sampleGap&&clock>=state.roadClock&&clock-state.roadClock<=sampleGap
  const continuous=moving&&reverse===state.reversePulse&&uninterrupted
  if(state&&!continuous){state.roadPeaks=null;state.suspensionPeaks=null;state.scrape=null}
  if(moving)sampleScrape(sim,state,now)
  const axles=moving&&!reverse&&spinningAxles(sim)
  if(moving&&state.suspensionPeaks?.length!==sim.wheels?.length)state.suspensionPeaks=sim.wheels?.map(()=>({}))
  let curb=0,left=0,right=0,strike=0,leftHit=0,rightHit=0,abs=0,traction=0,landing=0,stop=0,grip=0,grounded=false
  let absMask=0,curbMask=0,tractionMask=0
  for(const [index,wheel] of (sim.wheels||[]).entries()){
    const rawCurb=wheel.curbPeak||0,rawHit=wheel.rimStrikePeak||0
    const sampled=sampledWheelPeaks.get(wheel)
    const crest=rawCurb>0&&rawCurb!==sampled?.curb?rawCurb:0
    const hit=rawHit>0&&rawHit===sampled?.strike?wheel.rimStrike||0:rawHit
    if(!intermediate){
      // Audio follows pad feedback and can be sampled again on the same tick.
      if(rawCurb>0){
        sampleKerb(wheel,sim.clock)
        wheel.curbPeak=0
      }
      // Stamp every wheel so a quiet wheel reports zero for this tick instead of an older strike.
      const sameTick=wheel.rimSoundClock===sim.clock&&wheel.rimSoundReset===sim.resetSerial
      wheel.rimSoundPeak=sameTick?Math.max(wheel.rimSoundPeak||0,rawHit):rawHit
      wheel.rimSoundClock=sim.clock
      wheel.rimSoundReset=sim.resetSerial
      if(rawHit>0)wheel.rimStrikePeak=0
    }
    if(sampled||intermediate&&(rawCurb||rawHit)){
      const frame=sampled||{}
      if(!sampled)sampledWheelPeaks.set(wheel,frame)
      frame.curb=intermediate?rawCurb:0
      frame.strike=intermediate?rawHit:0
    }
    if(!moving)continue
    const contact=roadContact(wheel)
    if(sim.settings?.damage!==false)sampleRimPhase(state,wheel,index,clock,contact)
    state.roadPeaks??=new WeakMap()
    let peaks=state.roadPeaks.get(wheel)
    if(!contact){
      state.suspensionPeaks[index]={}
      if(peaks&&peaks.lifted===undefined){
        if(crest>0&&continuous&&!state.pending&&!(now<state.nextPulse)){
          const edge=clamp(crest)*0.69
          curbMask|=wheelBit(wheel)
          curb=Math.max(curb,edge)
          if(wheel.side<0)left=Math.max(left,edge)
          if(wheel.side>0)right=Math.max(right,edge)
        }
        if(wheel.airborne)state.roadPeaks.set(wheel,{lifted:clock})
        else state.roadPeaks.delete(wheel)
      }
      continue
    }
    grounded=true
    if(!peaks){peaks={};state.roadPeaks.set(wheel,peaks)}
    if(peaks.cycle!==state.roadCycle){
      peaks.cycle=state.roadCycle
      peaks.curb=0;peaks.strike=0;peaks.abs=0;peaks.traction=0;peaks.slip=0
      peaks.grip=0;peaks.hydro=0;peaks.rearLock=0;peaks.serviceLock=0;peaks.stability=0
      peaks.powerSpin=0;peaks.brakeWater=0
      if(peaks.landing){peaks.touchdown=undefined;peaks.landing=0}
    }
    if(speed>4)landing=Math.max(landing,holdRoadPeak(peaks,'landing',landingLevel(wheel,peaks,contact,clock),now,100))
    else {peaks.lifted=undefined;peaks.touchdown=undefined;peaks.landing=0}
    const suspension=state.suspensionPeaks[index]
    if(suspension.cycle!==state.roadCycle){
      suspension.cycle=state.roadCycle;suspension.stop=0;suspension.stopUntil=undefined
    }
    stop=Math.max(stop,suspensionPeak(wheel,suspension,state.suspensionPeaks[index^1],contact,now,speed,continuous))
    grip=Math.max(grip,spinRecovery(wheel,peaks,contact,now))
    if(!waterLiftAvailable(sim,wheel)){peaks.hydro=0;peaks.brakeWater=0}
    else{
      const water=clamp((wheel.hydro-0.025)/0.42)*contact
      holdRoadPeak(peaks,'hydro',water,now,60)
      if(!(sim.brake>0)||!route.pressure||reverse||state.pedalRoute?.stopping!==route.stopping)peaks.brakeWater=0
      if(sim.brake>0&&route.pressure&&!reverse)holdRoadPeak(peaks,'brakeWater',water,now,60)
    }
    if(!drivenContact(wheel,axles))peaks.powerSpin=0
    else if(peaks.powerSpin||wheel.overspeed>0.42){
      holdRoadPeak(peaks,'powerSpin',driveSpinLevel(sim,wheel,contact),now,55)
    }
    const locking=wheelLock(wheel,sim.speed)
    const rolling=wheel.hubSpeed??sim.speed
    if(peaks.lockDirection!==Math.sign(rolling)||!(Math.abs(rolling)>2)){
      peaks.rearLock=0;peaks.serviceLock=0;peaks.handLock=false
      peaks.lockDirection=Math.sign(rolling)
    }
    peaks.handLock=wheel.front===false&&locking>0&&(wheel.handLocked||sim.handTravel>0||peaks.handLock===true)
    if(wheel.front===false){
      if(wheel.abs)peaks.rearLock=0
      else holdRoadPeak(peaks,'rearLock',wheel.handLocked?locking*contact:0,now,50)
    }
    if(peaks.handLock&&!wheel.abs)peaks.abs=0
    const slip=wheelSlipLevel(sim,wheel,contact,locking)
    holdRoadPeak(peaks,'slip',slip,now,60,wheel.slipAngle)
    const level=curbSignalLevel(sim,wheel,contact,crest)
    const edge=holdRoadPeak(peaks,'curb',level,now,65)
    if(edge)curbMask|=wheelBit(wheel)
    curb=Math.max(curb,edge)
    if(wheel.side<0)left=Math.max(left,edge)
    if(wheel.side>0)right=Math.max(right,edge)
    if(speed<=4||sim.settings?.damage===false)peaks.strike=0
    else{
      const impact=holdRoadPeak(peaks,'strike',hit>0.08?clamp(hit)*contact:0,now,65)
      strike=Math.max(strike,impact)
      if(wheel.side<0)leftHit=Math.max(leftHit,impact)
      if(wheel.side>0)rightHit=Math.max(rightHit,impact)
    }
    const braking=absSignalLevel(wheel,contact),driving=tractionSignalLevel(sim,wheel,contact)
    if(!(sim.brake>0)||!route.pressure||!state.pedalRoute?.pressure||state.pedalRoute.stopping!==route.stopping||Math.abs(wheel.hubSpeed)<=2){
      peaks.abs=0;peaks.stability=0;peaks.serviceLock=0
    }
    if(peaks.handLock||wheel.handLocked||wheel.abs||!(sim.brake>0))peaks.serviceLock=0
    else if(peaks.serviceLock||locking)holdRoadPeak(peaks,'serviceLock',locking*contact,now,50)
    if(!sim.settings?.stability||!(sim.brake>0)||!movingForward(sim)||wheel.abs||locking)peaks.stability=0
    else if(peaks.stability||wheel.stabilityRelease>0.035){
      const release=clamp(((wheel.stabilityRelease||0)-0.035)/0.45)
      holdRoadPeak(peaks,'stability',contact*Math.sqrt(release*clamp(sim.brake)),now,55)
    }
    if(!(sim.throttle>0)||!route.drive||!state.pedalRoute?.drive||sim.settings?.stability===false)peaks.traction=0
    abs=Math.max(abs,holdRoadPeak(peaks,'abs',braking,now,55))
    if(peaks.abs)absMask|=wheelBit(wheel)
    traction=Math.max(traction,holdRoadPeak(peaks,'traction',driving,now,55))
    if(peaks.traction)tractionMask|=wheelBit(wheel)
  }
  if(!state)return
  const impact=clamp(sim.impact||0)
  if(impact>0.08&&!(now<state.retryAt)){
    const location=impactLocation(sim,impact,uninterrupted&&state.impactLocation)
    const level=location?.level??impact
    const previousPeak=state.impactPeak&&(state.impactLocation?.peak??state.impactPeak)
    if((impact-(state.impact||0)>0.06||location?.opposite)&&(location?.peak??level)>=(previousPeak||0)){
      state.impactPeak=level
      state.impactSpeed=speed
      state.impactAt=now
      state.impactLocation=location
    }
  }
  state.impact=impact
  state.roadSample=now
  state.roadClock=clock
  state.airborne=!!(moving&&sim.wheels?.length&&!grounded)
  state.reversePulse=reverse
  state.pedalRoute=route
  state.absLevel=abs;state.tractionLevel=traction
  state.absMask=absMask;state.curbMask=curbMask;state.tractionMask=tractionMask
  state.curbLevel=clamp(curb);state.curbBias=left||right?(right-left)/curb:undefined
  state.strikeBias=leftHit||rightHit?(rightHit-leftHit)/strike:undefined
  state.strikeLevel=strike;state.landingLevel=landing;state.stopLevel=stop;state.gripLevel=grip
}
function rimRotation(wheel){
  if(Number.isFinite(wheel.rotationRate))return wheel.rotationRate
  const radius=wheel.rollingRadius??wheel.radius
  return radius>0&&Number.isFinite(wheel.rimSpeed)?wheel.rimSpeed/radius:0
}
function rimTravel(phase,wheel,rate,elapsed){
  if(Number.isFinite(wheel.spin)&&Number.isFinite(phase.spin))return phase.spin-wheel.spin
  return (phase.rate+rate)*elapsed/2000
}
function sampleRimPhase(state,wheel,index,clock,contact){
  const slot=wheel.corner??(wheel.side?(wheel.front===false?2:0)+Number(wheel.side>0):index)
  if(!(wheel.rimDamage>0.12||wheel.pressureLoss>0.12&&wheel.leakRate>0)){
    if(state.rimPhases)state.rimPhases[slot]=null
    return
  }
  const phases=state.rimPhases??=[]
  const rate=rimRotation(wheel)
  const phase=phases[slot]??={angle:0,anchor:null,clock,rate,spin:wheel.spin}
  const elapsed=clock-phase.clock
  if(elapsed<0||elapsed>sampleGap)phase.anchor=null
  else phase.angle+=rimTravel(phase,wheel,rate,elapsed)
  phase.clock=clock;phase.rate=rate;phase.spin=wheel.spin
  const turn=2*Math.PI,delta=phase.angle-phase.anchor
  phase.ready=phase.anchor===null||Math.abs(delta)>=turn-1e-9
  if(!contact&&phase.anchor!==null&&phase.ready)advanceRimSpin(phase)
  const samples=state.rimSamples??=new WeakMap()
  samples.set(wheel,phase)
}
function rimLevels(wheel,contact){
  const rate=Math.abs(rimRotation(wheel))/(2*Math.PI)
  const damage=clamp(((wheel.rimDamage||0)-0.12)/0.73)
  const loss=wheel.leakRate>0?clamp(((wheel.pressureLoss||0)-0.12)/0.72):0
  const support=contact*(1-0.45*clamp(wheel.hydro||0))
  const knock=damage*support*clamp((rate-1.7)/7.4)*(1-loss*0.62)
  const sag=wheel.loadedRadius>0&&wheel.radius>0?clamp((wheel.radius-wheel.loadedRadius)/(0.1*wheel.radius)):1
  const flex=loss*support*clamp((rate-0.7)/4.5)*(1-0.65*unpaved(wheel))*(0.65+0.35*sag)
  return {knock,flex}
}
function rimContactsCurrent(sim,pulse){
  const speed=groundSpeed(sim)
  if(sim.settings?.damage===false||speed<=1)return false
  const pattern=pulse.source==='轮圈受损'?rimPattern:flexPattern
  let peak=0,left=0,right=0
  for(const {wheel,direction,phase,angle} of pulse.rimContacts){
    const contact=roadContact(wheel),radius=wheel.rollingRadius??wheel.radius
    const rate=rimRotation(wheel)
    if(!sim.wheels?.includes(wheel)||!contact||!(radius>0)||direction!==Math.sign(rate))return false
    const elapsed=Number.isFinite(sim.clock)?sim.clock*1000-phase.clock:0
    if(elapsed<0||elapsed>sampleGap||Math.abs(phase.angle-angle+rimTravel(phase,wheel,rate,elapsed))>=2*Math.PI-1e-9)return false
    const {knock,flex}=rimLevels(wheel,contact)
    const level=pattern===rimPattern?knock:flex
    if(!level)return false
    peak=Math.max(peak,level)
    if(wheel.side<0)left=Math.max(left,level)
    if(wheel.side>0)right=Math.max(right,level)
  }
  if(pulse.rimBias*(right-left)<0)return false
  return peak*Math.max(pattern.strong,pattern.weak)*clamp((speed-1)/6)>=minimumFeedback
}
function advanceRimSpin(phase){
  const previous=phase.anchor??phase.angle
  const turn=2*Math.PI
  const delta=phase.angle-previous
  const turns=Math.floor((Math.abs(delta)+1e-9)/turn)
  phase.anchor=previous+Math.sign(delta)*turns*turn
  phase.ready=false
}
function steeringCue(sim){
  if(!Number.isFinite(sim.speed)||Math.abs(sim.speed)<4||sim.finished)return 0
  const torque=Number.isFinite(sim.steeringTorque)?Math.abs(sim.steeringTorque):0
  const pull=Number.isFinite(sim.steeringPull)?sim.steeringPull:0
  if(torque<4&&(sim.speed<0||sim.reversing||sim.reverseCoast||Math.abs(pull)<0.14||Math.abs(sim.steer??0)>=0.06))return 0
  if(sim.wheels?.length&&!sim.wheels.some(wheel=>wheel.front!==false&&roadContact(wheel)))return 0
  if(torque>=4)return sim.steeringTorque<0?'negativeTorque':'positiveTorque'
  return pull<0?'向左跑偏':'向右跑偏'
}
function pullLevel(pull){return clamp((Math.abs(pull)-0.08)/0.48)}
function torqueLevel(torque){return Math.sqrt(clamp((Math.abs(torque)-2)/18))}
function steeringPulse(sim,state,now,speed,strength,steeringGain){
  const cue=steeringCue(sim)
  if(!cue)return null
  if(cue==='向左跑偏'||cue==='向右跑偏'){
    const pull=sim.steeringPull
    if(now<state.nextPull&&Math.sign(pull)===state.pullDirection)return null
    const level=pullLevel(pull)
    const pulse=mixPulse({[cue]:Math.sqrt(level)},state,now,speed,strength)
    if(pulse){state.nextPull=now+480-level*180;state.pullDirection=Math.sign(pull)}
    return pulse
  }
  if(now<state.nextTorque||!valid(steeringGain,0,1)||!steeringGain)return null
  const level=torqueLevel(sim.steeringTorque)
  const pulse=mixPulse({'转向回正':level},state,now,speed,strength*steeringGain)
  if(pulse)state.nextTorque=now+270-120*level
  return pulse
}
function scrapeMotorLevel(speed){
  return speed>1.2?clamp((speed-1.2)/1.2)*Math.sqrt(clamp(speed/47)):0
}
function sampleScrape(sim,state,now){
  if(!sim.road||!sim.car||!(sim.path?.step>0)||typeof sim.path.get!=='function'){
    state.scrape=null
    return
  }
  const hit=scrapeContact(sim)
  let level=0
  if(hit){
    const {frontSurfaceSpeed,rearSurfaceSpeed,surfaceSpeed,sliding}=hit
    const friction=frontSurfaceSpeed!==undefined&&rearSurfaceSpeed!==undefined
      ? Math.hypot(scrapeMotorLevel(frontSurfaceSpeed),scrapeMotorLevel(rearSurfaceSpeed))*Math.SQRT1_2
      : scrapeMotorLevel(frontSurfaceSpeed??rearSurfaceSpeed??surfaceSpeed??Math.abs(sliding||0))
    level=hit.pressure*friction
  }
  if(!level&&!state.scrape)return
  if(hit&&state.scrape?.side!==hit.sign)state.scrape={side:hit.sign}
  const scrape=state.scrape
  const padded=level&&paddedBarrier(sim.path,hit.wallStation,hit.sign)
  const target=level*(sim.settings?.wet?0.64:1)*(padded?0.68:1)
  if(!level||!scrape.level)scrape.level=target
  else scrape.level+=(target-scrape.level)*(1-Math.exp((state.roadSample-now)/32))
  const bias=level?clamp(hit.pan/0.87,-1,1):0
  if(scrape.cycle!==state.roadCycle){
    scrape.cycle=state.roadCycle
    scrape.peak=0
  }
  if(holdRoadPeak(scrape,'peak',scrape.level,now,50,bias))state.scrapeBias=scrape.peakSamples[2]
  else state.scrape=null
}
function newFeedbackRun(sim,state){
  const {wheelTarget,brakeInput,throttleInput,brakeDemand,throttleDemand,retryAt,failures,reverseRoad,reserveGain}=state
  const next={wheelTarget,brakeInput,throttleInput,brakeDemand,throttleDemand,retryAt,failures,reverseRoad,reserveGain,steeringGain:state.steeringGain,resetSerial:sim.resetSerial}
  next.axleFeedback=state.axleFeedback
  for(const [key] of signalGains)next[key]=state[key]
  return next
}
function serviceShare(pressure,brake){
  return brake===undefined?1:pressure>0&&brake>0?clamp(pressure/brake):0
}
function checkPedalContacts(sim,pulse,now=performance.now()){
  if(!pulse.pedalContacts)return
  for(const {wheels,field,scale,signal} of pulse.pedalContacts){
    if(!pulse[field])continue
    if(signal==='traction'&&sim.settings?.stability===false){pulse[field]=0;continue}
    const water=signal==='brakeWater',spin=signal==='powerSpin',axles=spin&&spinningAxles(sim)
    let remaining=0
    for(const contact of wheels){
      const wheel=contact.wheel
      const rolling=signal!=='abs'||Math.abs(wheel.hubSpeed??sim.speed)>2
      if(now>contact.until||water&&(!(sim.brake>0)||!waterLiftAvailable(sim,wheel))||spin&&!drivenContact(wheel,axles))contact.level=0
      contact.level=rolling&&sim.wheels?.includes(wheel)?Math.min(contact.level,roadContact(wheel)):0
      remaining=Math.max(remaining,contact.level)
    }
    pulse[field]=Math.min(pulse[field],remaining*scale)
  }
}
function limitAssistedPulse(pulse,route,pressure){
  if(!pulse.servicePulse||!(route.assistBrake>0))return
  const field=route.stopping?'throttlePulse':'brakePulse'
  pulse[field]=Math.min(pulse[field],pulse.servicePulse*serviceShare(pressure,route.assistBrake))
}
function pedalFeedback(pulse,sim,state,braking,traction){
  const {stopping,pressure,drive}=state.pedalRoute
  const service=braking*serviceShare(pressure,sim.brake)
  if(service&&!state.reversePulse)pulse.servicePulse=braking
  const power=sim.throttle===undefined?traction:drive>0&&sim.throttle>0?traction*clamp(drive/sim.throttle):0
  pulse.brakePulse=state.reversePulse?power:stopping?0:service
  pulse.throttlePulse=state.reversePulse?0:stopping?service:power
}
function launchSpin(sim,speed,contacts,capture=false){
  if(speed>=7||!(sim.throttle>0.03)||sim.settings?.stability||sim.hillHold>0||sim.finished)return 0
  const direction=(sim.reversing??(sim.reverseTime>0.42))?-1:1
  if(sim.reverseCoast&&direction>0)return 0
  const axles=sim.setup&&sim.car&&sim.wheels?.length===4?poweredAxles(sim):3
  let spin=0
  for(const [index,wheel] of (sim.wheels||[]).entries()){
    if(contacts&&!capture&&!contacts.has(wheel))continue
    if(!(axles&(wheel.front?1:2))||wheel.handLocked||wheel.abs||wheel.tc||wheel.spinHeat>0||wheel.spinBrakeHeat>0||wheel.landingSlip)continue
    const force=sim.energy?.traction?.[index]
    if(force!==undefined&&!(direction*force>0))continue
    const excess=Math.min(direction*(wheel.overspeed||0),direction*(wheel.rimSpeed-(wheel.hubSpeed??sim.speed)))
    if(!(excess>2&&direction*wheel.rimSpeed>0))continue
    const level=roadContact(wheel)*clamp((excess-2)/10)
    if(capture&&level>spin)contacts.clear()
    if(capture&&level&&level>=spin)contacts.add(wheel)
    spin=Math.max(spin,level)
  }
  return spin*clamp((7-speed)/3)
}
function discFeedback(sim,speed,retry=false){
  if(!(sim.brake>=0.16&&speed>4))return null
  let wetLoss=0,coldLoss=0,thermalLoss=0,support=0
  const system=sim.setup?.brakes
  for(const wheel of sim.wheels||[]){
    if(!roadContact(wheel))continue
    if(retry&&(wheel.abs||wheel.tc||wheelLock(wheel,sim.speed)))return null
    const weight=wheel.capacity??wheel.load
    if(!(weight>0)||!valid(wheel.brakeEfficiency,0,1))continue
    const loss=1-wheel.brakeEfficiency
    let dryLoss=loss
    if(wheel.rotorFilm>0){
      const dry=system&&Number.isFinite(wheel.brakeTemp)
        ?brakeCapacity(system,{brakeTemp:wheel.brakeTemp,retainedFade:wheel.retainedFade}):1
      dryLoss=valid(dry,0,1)?Math.min(1-dry,loss):loss
    }
    wetLoss+=weight*(loss-dryLoss)
    if(wheel.brakeTemp<system?.warmup?.minimum)coldLoss+=weight*dryLoss
    else thermalLoss+=weight*dryLoss
    support+=weight
  }
  if(!support)return null
  const pressure=Math.sqrt(clamp(sim.brake))
  const wet=wetLoss/support,cold=coldLoss/support,hot=thermalLoss/support
  return {
    losses:retry?null:{制动盘水膜:wet,制动盘低温:cold,制动热衰减:hot},
    制动盘水膜:pressure*clamp((wet-0.015)/0.055),
    制动盘低温:pressure*clamp((cold-0.03)/0.09),
    制动热衰减:pressure*clamp((hot-0.055)/0.18)
  }
}
const reserveLabels=['','前轴抓地余量低','后轴抓地余量低','两轴抓地余量低']
function reservePulse(sim,state,now,strength){
  const r=sim.cornerReserve
  if(!r||state.reserveSerial===r.serial||!reserveActive(sim,r.serial))return null
  state.reserveSerial=r.serial
  const gain=state.reserveGain??defaults.reserveGain
  if(!valid(gain,0,1)||!gain)return null
  const pulse=mixPulse({[reserveLabels[r.axle]]:r.level},state,now,sim.speed,strength*gain)
  if(pulse){
    pulse.reserveSerial=r.serial
    pulse.cueUntil=now+Math.max(0,1000*(r.until-sim.clock))
  }
  return pulse
}
export function drivingPulse(sim,state,now,strength,steeringGain=1){
  const discontinuity=state.lastFrame!==undefined&&(now<state.lastFrame||now-state.lastFrame>sampleGap)
  if((state.resetSerial!==undefined&&state.resetSerial!==sim.resetSerial)||discontinuity){
    const next=newFeedbackRun(sim,state)
    if(now<state.lastFrame){next.retryAt=undefined;next.failures=0}
    if(discontinuity&&state.resetSerial===sim.resetSerial){
      if(now>=state.lastFrame){next.pending=state.pending;next.pendingPulse=state.pendingPulse}
      // A dropped frame cannot by itself make the same gear eligible again.
      if(now>=state.lastFrame&&state.shiftCueGain){
        next.shiftCueArmed=state.shiftCueArmed
        next.shiftCueGear=state.shiftCueGear
        next.nextShiftCue=state.nextShiftCue
      }
      next.impact=state.impact;next.physicsClock=state.physicsClock
      next.wetBrakeSent=state.wetBrakeSent
      if(now>=state.lastFrame&&state.slowNotice){
        next.slowNotice=state.slowNotice;next.slowClock=state.slowClock
        next.slowPath=state.slowPath;next.slowReset=state.slowReset
      }
      if(now>=state.lastFrame&&now<state.motorUntil){
        next.motorUntil=state.motorUntil;next.motor=state.motor;next.effect=state.effect
      }
      if(now>=state.lastFrame)next.nextThermal=state.nextThermal
    }
    for(const field of Object.keys(state))delete state[field]
    Object.assign(state,next)
  }
  state.resetSerial=sim.resetSerial
  const speed=groundSpeed(sim)
  state.absTrigger=null;state.tractionTrigger=null;state.peakSignal=null
  state.mixedAbs=0;state.mixedCurb=0;state.mixedTraction=0;state.mixedSlide=0;state.mixedLock=0;state.mixedShift=0;state.selectedLevel=0
  state.steeringGain=steeringGain
  state.brakeWaterTrigger=null;state.powerSpinTrigger=null
  takeRoadPeaks(sim,state,now,speed)
  const mirror=sim.damage?.mirrorStrikes&&mirrorFeedback(sim,state,now)
  const impactGain=signalGain(state,'impactGain')
  if(!impactGain)state.queuedImpact=0
  const strike=impactGain?state.impactPeak||0:0
  state.impactPeak=0
  if(!valid(strength,0,1)||strength===0){
    state.curbLevel=0;state.strikeLevel=0;state.scrape=null;state.flatLevel=0;state.flatSpins=null
    state.absLevel=0;state.tractionLevel=0;state.roadPeaks=null
    return null
  }
  const scrape=state.scrape?.peak||0
  elevationPulse(sim,state,now,!(now-state.lastFrame<=sampleGap))
  const flat=flatSpotPulse(sim,state,now)
  const target=state.wheelTarget
  if(state.limitUntil)releaseWheelStop(state)
  if(!Number.isFinite(target)||Math.abs(sim.speed)<=1||now<state.retryAt){
    state.steeringLimit=null;state.limitUntil=0
  }else if(Math.abs(target)<0.94){
    state.steeringLimit=0;state.limitUntil=0
  }else if(Math.abs(target)>=1&&state.steeringLimit!==target){
    if(state.steeringLimit!=null&&now-state.lastFrame<=sampleGap&&!(now<state.nextLimit)){
      state.limitUntil=now+100;state.nextLimit=now+250
    }
    state.steeringLimit=target
  }
  state.lastFrame=now
  if(now<state.retryAt){state.shiftLevel=0;return null}
  sampleSlowZoneCue(sim,state,now)
  if(now>state.impactUntil)state.queuedImpact=0
  const cooling=now<state.nextImpact
  if(mirror&&(strike||state.queuedImpact))mirror.until=0
  const queuedPeak=state.queuedImpact&&(state.queuedLocation?.peak??state.queuedImpact)
  if(strike&&(state.impactLocation?.peak??strike)>=(queuedPeak||0)&&(!cooling||state.pending||state.impactLocation)){
    if(state.pendingPulse&&!state.pendingPulse.expiresAt)state.pendingPulse.superseded=true
    state.queuedImpact=strike
    state.queuedSpeed=state.impactSpeed
    state.queuedLocation=state.impactLocation
    state.impactUntil=state.impactAt+300
  }
  if(state.pending)return null
  if(state.queuedImpact&&!cooling){
    const peak=state.queuedImpact
    state.selectedLevel=peak
    state.queuedImpact=0;state.shiftLevel=0;state.stopLevel=0;state.curbLevel=0;state.strikeLevel=0;state.drsUntil=0;state.limitUntil=0
    state.nextImpact=now+260;state.nextPulse=now+155;state.scrape=null;state.flatLevel=0
    state.absLevel=0;state.tractionLevel=0;state.roadPeaks=null
    return impactPulse(peak*strength*impactGain,state.queuedLocation,state.impactUntil,state.reverseRoad)
  }
  if(now<(state.nextPulse||0)||now<state.motorUntil)return null
  if(mirror?.until)return mirrorPulse(mirror,state,now,strength)
  const launch=launchSpin(sim,speed)
  if(speed<=1){
    if(!launch)return powertrainPulse(sim,state,now,strength)
    const pulse=mixPulse({'起步空转':launch},state,now,speed,strength)
    if(pulse)pedalFeedback(pulse,sim,state,0,launch*0.32*strength*signalGain(state,'tractionGain'))
    return pulse
  }
  let rimWheels
  let leftRim=0,rightRim=0,leftFlex=0,rightFlex=0
  let lock=0,serviceLock=0,slip=0,hydro=0,grass=0,gravel=0,runoff=0,paving=0,pavingTravel=0,rim=0,deflation=0
  let grassSide=0,gravelSide=0,runoffSide=0,pavingSide=0
  let sidedRoad=false
  const abs=state.absLevel,traction=state.tractionLevel,curb=state.curbLevel
  state.roadCycle=(state.roadCycle||0)+1
  state.curbLevel=0;state.flatLevel=0;state.absLevel=0;state.tractionLevel=0
  let frontLoad=0,rearLoad=0,frontAngle=0,rearAngle=0,frontSlide=0,rearSlide=0,dirt=0
  let stability=0,powerSpin=0,brakeWater=0
  for(const wheel of sim.wheels||[]){
    const contact=roadContact(wheel)
    if(!contact)continue
    const radius=wheel.rollingRadius??wheel.radius
    if((wheel.rimDamage>0.12||wheel.pressureLoss>0.12)&&sim.settings?.damage!==false&&radius>0){
      const {knock,flex}=rimLevels(wheel,contact)
      const phase=state.rimSamples?.get(wheel)
      if((knock||flex)&&phase?.ready){
        if(wheel.side<0){leftRim=Math.max(leftRim,knock);leftFlex=Math.max(leftFlex,flex)}
        if(wheel.side>0){rightRim=Math.max(rightRim,knock);rightFlex=Math.max(rightFlex,flex)}
        rimWheels??=[]
        rimWheels.push({wheel,knock,flex,phase})
        rim=Math.max(rim,knock);deflation=Math.max(deflation,flex)
      }
    }
    const paver=paverContact(wheel)
    const side=Math.sign(wheel.side||0)
    if(side)sidedRoad=true
    if(paver>0){
      const coverage=contact*paver*(1-clamp(wheel.hydro||0))
      paving+=coverage
      pavingSide+=side*coverage
      pavingTravel+=coverage*pavingSpeed(sim,wheel,speed)
    }
    const abrasive=wheel.runoffShare||0
    const stones=wheel.gravelShare??Number(wheel.road==='gravel')
    const looseShare=wheel.looseShare??(stones||Number(wheel.road==='grass'||(!abrasive&&wheel.road==='runoff')))
    if(wheel.dirt>0.12&&wheel.road==='asphalt'&&!looseShare){
      const rolling=clamp((Math.abs(wheel.rimSpeed||0)-2)/13)
      dirt=Math.max(dirt,wheel.dirt*contact*rolling*(1-clamp(wheel.hydro||0)))
    }
    if(looseShare>0||abrasive>0){
      const roughness=contact*(0.22+0.33*clamp(speed/40)+0.45*clamp(Math.abs(wheel.bumpVelocity||0)/0.5))
      const loose=roughness*Math.max(0,looseShare-stones)
      const stoneLevel=roughness*stones
      const paved=wheel.road==='runoff'||sim.path?.track?.city
      const paint=abrasive>0?roughness*(runoffDrag.blue*abrasive+runoffDrag.redExtra*(wheel.redZoneShare||0))/runoffDrag.city:0
      const runoffLevel=paint+(paved?loose:0)
      gravel+=stoneLevel;gravelSide+=side*stoneLevel
      runoff+=runoffLevel;runoffSide+=side*runoffLevel
      if(!paved){grass+=loose;grassSide+=side*loose}
    }
    const locking=wheelLock(wheel,sim.speed)
    const peaks=state.roadPeaks.get(wheel)
    const sliding=Math.min(peaks.slip||0,contact*(1-locking))
    powerSpin=Math.max(powerSpin,Math.min(peaks.powerSpin||0,contact))
    brakeWater=Math.max(brakeWater,Math.min(peaks.brakeWater||0,contact))
    stability=Math.max(stability,Math.min(peaks.stability||0,contact))
    lock=Math.max(lock,locking*contact,Math.min(peaks.rearLock||0,contact))
    if(sim.brake>0&&!peaks.handLock)serviceLock=Math.max(serviceLock,locking*contact,Math.min(peaks.serviceLock||0,contact))
    slip=Math.max(slip,sliding)
    if(speed>6&&typeof wheel.front==='boolean'&&Number.isFinite(wheel.slipAngle)){
      const angle=Math.abs(sliding&&Number.isFinite(peaks.angle)?peaks.angle:wheel.slipAngle)
      const sideSlip=Math.min(sliding,clamp((angle-0.083)*5.5)*contact*(1-locking))
      if(wheel.front){
        frontLoad+=wheel.load;frontAngle+=angle*wheel.load;frontSlide=Math.max(frontSlide,sideSlip)
      }else{
        rearLoad+=wheel.load;rearAngle+=angle*wheel.load;rearSlide=Math.max(rearSlide,sideSlip)
      }
    }
    hydro=Math.max(hydro,Math.min(peaks.hydro||0,contact))
  }
  state.grassBias=sidedRoad&&grass?grassSide/grass:undefined
  state.gravelBias=sidedRoad&&gravel?gravelSide/gravel:undefined
  state.runoffBias=sidedRoad&&runoff?runoffSide/runoff:undefined
  state.paverBias=sidedRoad&&paving?pavingSide/paving:undefined
  grass=Math.sqrt(clamp(grass/4))
  gravel=Math.sqrt(clamp(gravel/4))
  runoff=Math.sqrt(clamp(runoff/4))
  const balance=frontLoad&&rearLoad?frontAngle/frontLoad-rearAngle/rearLoad:0
  const separated=state.axleFeedback&&frontLoad>0&&rearLoad>0&&Math.max(frontSlide,rearSlide)>=0.7*slip&&slip>0
  if(!separated){
    if(balance>0)rearSlide=0
    else frontSlide=0
  }
  const slide=frontSlide||rearSlide
  const slideBlend=separated?1:slip?clamp((Math.abs(balance)-0.035)/0.04)*clamp((slide/slip-0.7)/0.2):0
  const {shiftLevel,stopLevel,strikeLevel}=state
  state.shiftLevel=0;state.stopLevel=0;state.strikeLevel=0
  const crossing=paving?pavingTravel/paving:0
  const pavers=Math.sqrt(clamp(paving/4))*clamp((crossing-2)/17)
  state.rimBias=leftRim||rightRim?(rightRim-leftRim)/rim:undefined
  state.flexBias=leftFlex||rightFlex?(rightFlex-leftFlex)/deflation:undefined
  lock=Math.max(lock,serviceLock)
  if(abs||lock)stability=0
  const pulse=mixPulse({
    '轮圈冲击':Math.sqrt(strikeLevel||0),'悬架触底':stopLevel,'车轮落地':state.landingLevel,
    '轮圈受损':rim,'轮胎失压':deflation,'胎面磨平':flat,'换挡':shiftLevel,
    ABS:abs,'稳定辅助减压':stability,'抱死':lock,'方向盘打满':Number(now<state.limitUntil),
    '路肩':curb,'草地':grass,'砂石':gravel,'植草砖':pavers,'缓冲区':runoff,
    '牵引力控制':traction,'起步空转':launch,'驱动轮空转':powerSpin,'恢复抓地':state.gripLevel,'水膜':hydro,'前轮侧滑':frontSlide,'后轮侧滑':rearSlide,'滑移':slip,'擦墙':scrape
  },state,now,speed,strength,slideBlend)
  if(pulse?.source==='植草砖')state.nextPulse=now+clamp(1000*(4.12/16)*7/crossing,55,145)
  if(pulse?.source==='水膜'){state.peakSignal='hydro';state.peakLevel=hydro}
  if(pulse?.source==='驱动轮空转'){state.peakSignal='powerSpin';state.peakLevel=powerSpin}
  if(pulse?.source==='稳定辅助减压'){state.peakSignal='stability';state.peakLevel=stability}
  if(pulse?.source==='抱死'){state.peakSignal=serviceLock===lock?'serviceLock':'rearLock';state.peakLevel=lock}
  if(pulse?.source==='方向盘打满'){pulse.cueUntil=state.limitUntil;pulse.wheelStop=state.steeringLimit}
  state.limitUntil=0
  const faintRoad=pulse&&Math.max(pulse.weak,pulse.strong)<0.26*strength&&['路肩','植草砖','滑移'].includes(pulse.source)
  if(now<state.drsUntil&&!powerSpin&&!launch&&(!pulse||faintRoad&&!abs&&!lock&&!stability&&!traction&&!shiftLevel&&!rim&&!deflation)){
    const reminder=mixPulse({'DRS 就绪':1},state,now,speed,strength)
    if(reminder)reminder.cueUntil=state.drsUntil
    state.drsUntil=0
    state.nextDrs=now+1500
    return reminder
  }
  if(!pulse&&state.elevationLevel){
    const level=state.elevationLevel
    state.elevationLevel=0;state.elevationUntil=0
    return mixPulse({[state.elevation>0?'坡底增载':'坡顶卸载']:level},state,now,speed,strength)
  }
  const disc=!pulse&&!abs&&!lock&&!traction&&discFeedback(sim,speed)
  if(disc){
    if(state.wetBrakeSent)disc.制动盘水膜=0
    if(now<state.nextThermal){
      disc.制动盘低温=0
      disc.制动热衰减=0
    }
    const wet=disc.制动盘水膜*signalGain(state,discCueGains.制动盘水膜)
    const cold=disc.制动盘低温*signalGain(state,discCueGains.制动盘低温)
    const hot=disc.制动热衰减*signalGain(state,discCueGains.制动热衰减)
    if(wet||cold||hot){
      const fade=mixPulse(disc,state,now,speed,strength)
      if(fade){
        fade.cueUntil=now+roadRetryWindow
        fade.discLoss=disc.losses[fade.source]
        if(fade.source==='制动盘水膜')state.wetBrakeSent=true
        else state.nextThermal=now+600
        pedalFeedback(fade,sim,state,Math.max(wet*0.23,cold*0.19,hot*0.34)*strength*clamp((speed-1)/6),0)
        return fade
      }
    }
  }
  if(!pulse){
    const reserve=reservePulse(sim,state,now,strength)
    if(reserve)return reserve
    // Keep intervention cues first. Residual tyre slip below the mixer's
    // threshold must not silence a marshal warning.
    if(now<state.slowUntil&&!powerSpin&&!launch&&!abs&&!lock&&!stability&&!traction&&!shiftLevel&&!rim&&!deflation&&!brakeWater){
      const reminder=takeSlowZoneCue(state,now,strength)
      if(reminder)return reminder
    }
    const steering=steeringPulse(sim,state,now,speed,strength,steeringGain)
    if(steering)return steering
    if(!dirt||now<state.nextDirt){
      const texture=powertrainPulse(sim,state,now,strength,!!state.shiftCueGain&&upshiftCueReady(sim))
      if(texture?.shiftCue)texture.cueGear=sim.gear
      return texture
    }
    const shedding=mixPulse({'胎面泥沙':Math.sqrt(dirt)},state,now,speed,strength)
    if(shedding){state.nextDirt=state.nextPulse;state.nextPulse=now+shedding.duration}
    return shedding
  }
  if(pulse){
    const gain=strength*clamp((speed-1)/6)
    const reverse=state.reversePulse
    if(reverse&&pulse.source==='牵引力控制')pulse.source='倒车牵引力控制'
    const absBrake=abs*0.56*signalGain(state,'absGain')
    const braking=Math.max(absBrake,stability*0.19,serviceLock*0.75*signalGain(state,'lockGain'),brakeWater*0.34)
    const rawPower=Math.max(launch*0.32*strength,traction*0.44*gain,powerSpin*0.52*strength)
    const power=rawPower*signalGain(state,'tractionGain')
    pedalFeedback(pulse,sim,state,braking*gain,sim.throttle===0?0:power)
    if(!reverse&&braking){
      const field=state.pedalRoute.stopping?'throttlePulse':'brakePulse'
      if(absBrake===braking)state.absTrigger=field
      else if(brakeWater*0.34===braking)state.brakeWaterTrigger=field
    }
    if(power&&!state.pedalRoute.stopping){
      if(traction*0.44*gain===rawPower)state.tractionTrigger=reverse?'brakePulse':'throttlePulse'
      else if(powerSpin*0.52*strength===rawPower)state.powerSpinTrigger='throttlePulse'
    }
  }
  if(rimWheels){
    for(const {phase} of rimWheels)advanceRimSpin(phase)
    if(pulse.source==='轮圈受损'||pulse.source==='轮胎失压'){
      state.rimContacts=rimWheels.filter(({knock,flex})=>pulse.source==='轮圈受损'?knock:flex)
    }
  }
  return pulse
}
const slipPattern=feedbackPatterns.find(pattern=>pattern.source==='滑移')
function mixPulse(levels,state,now,speed,strength,slideBlend=0){
  const moving=clamp((speed-1)/6)
  let strong=0,weak=0,dominant=null,reversed=false,aboveThreshold=false
  let tractionPeak=0,tractionCue,slideCue
  for(const pattern of feedbackPatterns){
    const level=levels[pattern.source]
    if(!level)continue
    const gain=pattern.gain?signalGain(state,pattern.gain):1
    if(!gain)continue
    if(slideBlend&&pattern===slipPattern)continue
    const slide=pattern.source==='前轮侧滑'||pattern.source==='后轮侧滑'
    if(slide&&!slideBlend)continue
    let heavy=pattern.strong*level,light=pattern.weak*level
    const bias=pattern.bias&&state[pattern.bias]
    if(bias!==undefined){
      const peak=Math.max(heavy,light)
      const difference=pattern.opposite===undefined?Math.abs(heavy-light):peak-pattern.opposite*level
      light=peak+difference*Math.min(0,bias)
      heavy=peak-difference*Math.max(0,bias)
    }
    if(pattern.source==='擦墙'&&state.scrapeBias!==undefined){
      const transfer=(light-heavy)*(1-state.scrapeBias)*0.5
      heavy+=transfer;light-=transfer
    }
    if(state.reverseRoad&&(bias||pattern.source==='擦墙'&&state.scrapeBias)){
      const saved=heavy
      heavy=light;light=saved;reversed=true
    }
    const blending=slide&&slideBlend<1
    if(blending){
      const base=levels['滑移']*(1-slideBlend)
      heavy=heavy*slideBlend+slipPattern.strong*base
      light=light*slideBlend+slipPattern.weak*base
    }
    if(pattern.source!=='起步空转'){heavy*=moving;light*=moving}
    // Low gain must not suppress an otherwise audible event. Apply gains to
    // individual signals before picking a dominant pattern and mixing channels.
    if(gain!==1){
      if(Math.max(heavy,light)>=minimumFeedback)aboveThreshold=true
      heavy*=gain;light*=gain
    }
    if(pattern.source==='驱动轮空转'&&dominant?.bias&&state[dominant.bias]&&Math.max(heavy,light)<=Math.max(strong,weak))continue
    if(pattern.gain==='tractionGain'&&Math.max(heavy,light)>tractionPeak){
      tractionPeak=Math.max(heavy,light);tractionCue=pattern.source
    }
    if(pattern.gain==='slideGain'&&(!slideCue||level>levels[slideCue]))slideCue=blending&&slideBlend<0.5?slipPattern.source:pattern.source
    if(Math.max(heavy,light)>Math.max(strong,weak)){
      dominant=blending?{
        source:slideBlend>=0.5?pattern.source:slipPattern.source,
        duration:Math.round(slipPattern.duration+(pattern.duration-slipPattern.duration)*slideBlend),
        simpleDuration:Math.round(slipPattern.simpleDuration+(pattern.simpleDuration-slipPattern.simpleDuration)*slideBlend),
        gap:slipPattern.gap+(pattern.gap-slipPattern.gap)*slideBlend
      }:pattern
    }
    strong=Math.max(strong,heavy);weak=Math.max(weak,light)
  }
  if(!dominant||!aboveThreshold&&Math.max(strong,weak)<minimumFeedback)return null
  const {source,duration,gap,shorten=0}=dominant
  state.selectedLevel=levels[source]
  state.mixedAbs=state.absGain===0?0:levels.ABS||0
  state.mixedCurb=state.curbGain===0?0:levels.路肩||0
  state.mixedLock=state.lockGain===0?0:levels.抱死||0
  state.mixedShift=state.shiftGain===0?0:levels.换挡||0
  state.mixedTraction=tractionCue?levels[tractionCue]:0
  state.tractionCue=state.reversePulse&&tractionCue==='牵引力控制'?'倒车牵引力控制':tractionCue
  state.mixedSlide=slideCue?levels[slideCue]:0
  state.slideCue=slideCue
  state.nextPulse=now+gap-shorten*clamp(speed/50)
  const pulse={source,strong:strong*strength,weak:weak*strength,duration}
  if(reversed)pulse.reverseRoad=true
  const bias=source==='擦墙'?state.scrapeBias:dominant.bias&&state[dominant.bias]
  if(bias)pulse.simpleDuration=Math.round(duration+(source==='擦墙'?18:dominant.durationBias)*bias)
  if(dominant.simpleDuration)pulse.simpleDuration=dominant.simpleDuration
  return pulse
}
function describePulse(pulse,duration=pulse.duration,peak=Math.max(pulse.strong,pulse.weak)){
  return `${pulse.source}，握把峰值 ${motorPercent(peak)}，持续 ${duration} 毫秒。`
}
function activeFeedback(sim){
  syncMotorClock(performance.now())
  if(!feedbackRun.has(sim)||feedbackState.resetSerial!==sim.resetSerial){
    const state=feedbackState
    if(state.pending||state.motorUntil>performance.now())stopMotor(false)
    feedbackState=newFeedbackRun(sim,state)
    feedbackRun=new WeakSet([sim])
    lastFeedback=''
  }
  return config.rumble&&config.strength&&!suspended&&!document.hidden&&!get('dialog').open&&feedbackDevicesReady()&&actuator()
}
function roadHudStatus(acknowledged){
  if(!activeDeviceReady(true))return feedbackStatus(null)
  const capabilities=motorCapabilities(motorList(pad))
  const unavailable=feedbackState.failures>0||performance.now()<feedbackState.retryAt
  return feedbackStatus(activeLayout.axes,capabilities,config.rumble&&config.strength,unavailable,acknowledged,splitPedalsMissing())
}
function sampleRoadHud(sim,paint){
  const hud=get('hud')
  if(!hud||hud.hidden||suspended||document.hidden||get('dialog')?.open||get('photo')?.hidden===false){
    if(roadHud.run)roadHud.clear()
    return
  }
  roadHud.begin(sim,performance.now())
  roadHud.notice()
  if(sim.started&&!sim.finished){
    const speed=groundSpeed(sim),cue=steeringCue(sim)
    // Visual cues are independent of actuator availability and gain. Keep the
    // shift light live, so a gear change or pedal release clears it immediately.
    if(shiftCaption(sim)==='HIGH'&&shiftTarget(sim)<sim.gear)roadHud.notice('降挡转速保护')
    else if(upshiftCueReady(sim))roadHud.notice('升挡提示')
    else if(!sim.gridHeld){
      const disc=discFeedback(sim,speed)
      if(disc){
        let peak=0
        for(const [source,pattern] of brakePatterns){
          const amplitude=disc[source]*Math.max(pattern.strong,pattern.weak)*clamp((speed-1)/6)
          if(amplitude>=minimumFeedback&&amplitude>peak){
            roadHud.notice(source,disc.losses[source]);peak=amplitude
          }
        }
      }
    }
    if(cue)roadHud.sample('steering',cue==='向左跑偏'||cue==='向右跑偏'?Math.sqrt(pullLevel(sim.steeringPull)):torqueLevel(sim.steeringTorque))
    if(Math.abs(sim.speed)>1&&Math.abs(feedbackState.wheelTarget)>=1)roadHud.sample('steering',1)
    if(sim.impact>0.08)roadHud.sample('impact',sim.impact)
    roadHud.sample('traction',launchSpin(sim,speed))
    if(speed>1){
      const axles=spinningAxles(sim)
      for(const wheel of sim.wheels||[]){
        const contact=roadContact(wheel)
        roadHud.sample('curb',curbSignalLevel(sim,wheel,contact,wheel.curbPeak||0))
        if(!contact)continue
        roadHud.sample('abs',absSignalLevel(wheel,contact))
        roadHud.sample('traction',tractionSignalLevel(sim,wheel,contact))
        if(wheel.overspeed>0.42&&drivenContact(wheel,axles))roadHud.sample('traction',driveSpinLevel(sim,wheel,contact))
        roadHud.sample('slide',wheelSlipLevel(sim,wheel,contact,wheelLock(wheel,sim.speed)))
      }
    }
  }
  if(paint)roadHud.paint(hud,roadHudStatus)
}
export function sampleRoadFeedback(sim,remainingSeconds){
  if(!sim.started||!Number.isFinite(sim.clock))return
  if(roadHud.enabled)sampleRoadHud(sim,false)
  if(!activeFeedback(sim))return
  const state=feedbackState
  if(state.physicsClock===sim.clock||state.roadClock===sim.clock*1000)return
  const now=performance.now()
  if(state.lastFrame!==undefined&&(now<state.lastFrame||now-state.lastFrame>sampleGap))return
  const time=Math.max(state.roadSample??0,now-1000*remainingSeconds)
  takeRoadPeaks(sim,state,time,groundSpeed(sim),true)
  flatSpotPulse(sim,state,time)
}
export function feedback(sim){
  if(roadHud.enabled)sampleRoadHud(sim,true)
  if(!activeFeedback(sim)){
    pauseFeedback()
    feedbackState.impact=clamp(sim.impact||0)
    takeRoadPeaks(sim)
    return
  }
  const state=feedbackState
  if(state.wasOnGrid&&!sim.gridHeld){
    if(state.pendingPulse?.texture||state.textureUntil>performance.now())stopMotor(false)
    state.nextTexture=0;state.textureUntil=0
  }
  state.wasOnGrid=!!sim.gridHeld
  if(sim.started&&Number.isFinite(sim.clock)&&state.physicsClock===sim.clock){
    takeRoadPeaks(sim)
    return
  }
  state.physicsClock=sim.clock
  state.reverseRoad=config.reverseRoad
  state.reserveGain=config.reserveGain
  state.axleFeedback=config.axleFeedback
  for(const [key] of signalGains)state[key]=config[key]
  const pulse=drivingPulse(sim,state,performance.now(),config.strength,config.steeringGain)
  if(!pulse)return
  pulse.vehicle=drivingVehicle(sim,state,pulse)
  tuneGrip(pulse,config)
  lastFeedback=`上次驾驶信号为${describePulse(pulse)}`
  state.pending=true;state.pendingPulse=pulse
  const status={sim,resetSerial:sim.resetSerial}
  if(state.absTrigger||state.tractionTrigger||state.brakeWaterTrigger||state.powerSpinTrigger){
    for(const signal of ['abs','traction','brakeWater','powerSpin']){
      const field=state[signal+'Trigger']
      if(!field||!pulse[field])continue
      const wheels=[]
      let peak=0
      for(const wheel of sim.wheels){
        const peaks=state.roadPeaks.get(wheel)
        const timed=signal==='brakeWater'||signal==='powerSpin'
        const level=timed?Math.min(peaks?.[signal]||0,roadContact(wheel)):peaks?.[signal]
        if(!level)continue
        wheels.push({wheel,level,until:timed?peaks[signal+'Samples'][1]:undefined})
        peak=Math.max(peak,level)
      }
      if(peak)(pulse.pedalContacts??=[]).push({wheels,field,signal,scale:pulse[field]/peak})
    }
  }
  if(pulse.source==='换挡'){pulse.cueUntil=state.shiftUntil;pulse.cueGear=sim.gear}
  if(pulse.source==='起步空转'){
    const reverse=state.reversePulse,contacts=new Set()
    const level=launchSpin(sim,groundSpeed(sim),contacts,true)
    pulse.launch={level,contacts,reverse,pressure:reverse?pulse.brakePulse:pulse.throttlePulse}
    pulse.cueUntil=performance.now()+roadRetryWindow
  }
  if(state.peakSignal){
    const signal=state.peakSignal,contacts=new Map()
    let deadline=0
    for(const wheel of sim.wheels){
      const peaks=state.roadPeaks.get(wheel)
      if(Math.min(peaks?.[signal]||0,roadContact(wheel))!==state.peakLevel)continue
      const until=peaks[signal+'Samples'][1]
      contacts.set(wheel,{until,direction:peaks.lockDirection,level:state.peakLevel})
      deadline=Math.max(deadline,until)
    }
    if(contacts.size){
      pulse.peakContacts=contacts;pulse.cueUntil=deadline;pulse.peakSignal=signal;pulse.peakLevel=state.peakLevel
      if((signal==='serviceLock'||signal==='stability')&&pulse.servicePulse&&!state.absTrigger&&!state.brakeWaterTrigger){
        pulse.peakPedal=state.pedalRoute.stopping?'throttlePulse':'brakePulse'
        pulse.peakPressure=pulse[pulse.peakPedal]
      }
      if(pulse.source==='抱死')pulse.lockReverse=state.reversePulse
    }
  }
  if(pulse.source==='转向回正'||pulse.source==='向左跑偏'||pulse.source==='向右跑偏')pulse.steeringCue=steeringCue(sim)
  if(pulse.source==='轮圈受损'||pulse.source==='轮胎失压'){
    pulse.rimBias=pulse.source==='轮圈受损'?state.rimBias:state.flexBias
    pulse.rimContacts=state.rimContacts.map(({wheel,phase})=>({wheel,direction:Math.sign(rimRotation(wheel)),phase,angle:phase.angle}))
  }
  if(pulse.source==='胎面磨平'){
    pulse.flatContacts=[]
    for(const wheel of sim.wheels){
      const mark=state.flatSpins.get(wheel)
      if(mark?.level)pulse.flatContacts.push({wheel,angle:mark.angle,direction:mark.direction,until:mark.until,spin:mark.contactSpin})
    }
  }
  const pending=vibrate(pulse,status)
  pending.then(response=>{
    if(state!==feedbackState||state.resetSerial!==sim.resetSerial)return
    state.pending=false;state.pendingPulse=null
    if(suspended||document.hidden||get('dialog').open||!activeDeviceReady(true))return
    if(response){
      state.failures=0
      state.motorUntil=response.until;state.motor=response.motor;state.effect=response.type
      state.textureUntil=pulse.texture?response.until:0
      if(roadHud.enabled)roadHud.acknowledge(sim,lastMotorCommand)
      lastFeedback=`上次驾驶信号为${describePulse(pulse,response.duration,response.peak)}${describeMotor(response)}`
      return
    }
    if(pulse.superseded&&status.rejected&&!status.timeout&&!status.preempted){
      lastFeedback='新的碰撞信号正在等待发送，已取消上次路感的备用马达请求。'
      return
    }
    if(status.expired){
      if(pulse.cueUntil!==undefined){
        if(pulse.peakContacts)state.nextPulse=0
        lastFeedback=`${pulse.source}提示已失效，已取消备用马达请求。`
        return
      }
      if(pulse.rimContacts){
        lastFeedback='车轮损伤或接触信号已失效，已取消备用马达请求。'
        return
      }
      if(pulse.steeringExpired){
        lastFeedback='转向负荷已改变，已取消备用马达请求。'
        return
      }
      lastFeedback=pulse.flatContacts?'胎面磨平处的接触信号已失效，已取消备用马达请求。':pulse.expiresAt?'碰撞反馈已超过 300 毫秒，已取消备用马达请求。':`路感反馈已超过 ${roadRetryWindow} 毫秒，已取消备用马达请求。`
      return
    }
    state.queuedImpact=0
    if(status.preempted){
      state.retryAt=performance.now()+150
      lastFeedback='驾驶振动被其他请求中断，稍后恢复。'
      return
    }
    state.failures=Math.min(4,(state.failures||0)+1)
    const delay=750*2**(state.failures-1)
    state.retryAt=performance.now()+delay
    lastFeedback=`驾驶振动请求${status.timeout?'超时':'未完成'}，将在 ${delay/1000} 秒后允许重试。`
  })
}
export {soundOn,warmSound,sound} from './audio.js'
