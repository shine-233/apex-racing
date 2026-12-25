import {finishRendererStartup} from './renderer-startup.js'
import {trackById} from './layouts.js'
import {advanceDriveLight,releaseDriveLight} from './ray-drive-light.js'
import {routeCache} from './route-cache.js'
import {prewarmPavementHistory} from './pavement-wear.js'
import {raceWindRecordParts,raceWindReadout,raceWindLabel,mountRaceWind,normalizeRaceWind} from './race-wind.js'
import {draftReview} from './race-draft-review.js'
import {slowZoneReview} from './slow-zone-review.js'
import {nearbyRaceIntervals} from './race-intervals.js'
import {startingPercent,startingFuelLabel,mountStartingFuel} from './race-fuel-start.js'
import {observeRaceFuel,raceFuelHint,raceFuelReview,cabinFuelHint} from './race-fuel-range.js'
import {isFinalRaceLap,showFinalLapNotice} from './race-final-lap.js'
import {trackSignalMessages} from './track-signal-announcement.js'
import { GridStart } from './grid-start.js'
import { gridTone } from './audio.js'
import { mountRaceTuning, raceTuningLimits, clampRaceTuningValue } from './race-tuning.js'
import { raceOptics } from './race-optics.js'
import { applyDriverLook } from './driver-look.ts'
import {applyDriverDisplay, bindDriverDisplayCalibration, planDriverDisplay} from './driver-display.ts'
import {createLapCoach, mountLapCoach} from './lap-coach.ts'
import {createLapPacer} from './lap-ghost-car.ts'
import {eventLaps,gridColors} from './race-format.js'
import {RaceQuality,delivery} from './runtime.ts'
import {updateRaceFinish} from './vehicle-finish.js'
import {featureReport,consumed} from './gpu-features.ts'
import {testFeatures} from './feature-lab.ts'
import {installGpuDrivenRacing} from './gpu-driven-racing.ts'
import {installGpuTrackParticles} from './gpu-track-particles.ts'
import {photoFinish} from './photo-finish.js'
import {bindStudioEnvironment} from './studio-environment.ts'
import {bindVehicleInspector} from './vehicle-inspector.ts'
import {photoTrace,photoTraceFrame,photoTraceStatus} from './ray-photo.js'
import * as T from 'three'
import {cars,tracks,route,wrap,clamp} from './catalog.js'
import {Drive} from './drive.js'
import {powerStorage} from './energy.js'
import {transmission} from './transmission.js'
import {positionSun} from './sun-shadow.js'
import {bodyOcclusion} from './body-occlusion.js'
import {warmBodyGPU} from './body-occlusion-gpu.js'
import {createWebGPUDevice,rendererComputeDevice} from './webgpu-device.js'
import {roadFrame,fitWheelbase,wheelDeckOffsets,mountedCamera,driverPitch} from './road-frame.js'
import {hasOnboardCamera,onboardIndex,onboardView} from './formula-onboard-view.js'
import {chaseLimit,chaseDistance,chaseYaw,chaseAim,chaseFraming,chaseRatio,chaseSpeedFov,leaveChase,photoClearance} from './chase-camera.js'
import {beginTimedSession,changedSinceOpening,timedPracticeSection,completeLapRecord,timedLapComparable,reverseMotion,practiceCorner,practiceWindow,practiceLaunch,practicePreviewHistory,practiceTargetInfo,practiceOutcome,previousBrakeDistance,practiceBrakeCueText,finalCornerApproach,raceRunIn,raceFieldSize,raceLapIssue,raceFinishPosition,raceFinishTime,recordRaceLap,recordRaceLeader,recordTimeSplit,nextTimedSplit,raceReview,lapFeedback,formatRaceTime as format} from './lap-results.js'
import {configureEnvironment,configureShowroomMirror,releaseContextResources,releaseEnvironment,releaseShowroom} from './graphics-recovery.js'
import {compileWorld,finishShaders,finishWarmFrame,warmRoad} from './shader-warmup.js'
import {warmRaceTextures,waitForRaceTextures} from './race-texture-warmup.js'
import {clearRaceMap,drawMap,practiceGoal} from './race-map.js'
import {mountCornerProfile} from './practice-profile.js'
import {deformation,damageDrawables,releaseDamageDrawables,warmImpact} from './crumple.js'
import {preparePanelMaps} from './panel-maps.js'
import {rainReflections,paintProbe} from './reflections.js'
import {effects} from './effects.js'
import {cockpit} from './cockpit.js'
import {assistedBraking,batteryTemperature,brakeBlend,brakeRequest,chargeText,driveRequest,drsStatus,fuelGaugeState,gearProgress,indicatedGear,manualGear,netBatteryPower,pedalStatus,powerText,previewPedals,releasePedals,rememberPedals,reverseRequested,shiftCaption,speedReading,steeringCue,throttleLimited} from './dashboard.js'
import {wheelReview,wheelTelemetry} from './wheel-telemetry.js'
import {cornerLoadReview} from './corner-load-review.js'
import {vehicle,dispose} from './models.js'
import {hasSpecialBody} from './sculpt.js'
import {showroom,racetrack,prewarmSky} from './world.js'
import {prewarmCanopy,prewarmSurvey} from './terrain.js'
import {get,read,save,keys,poll,hasDrivingPad,splitPedalsMissing,menuPadLabels,menuPadHeld,garagePickerHint,orbitPadHint,launchHint,drivingHint,resetHint,pauseHint,sampleRoadFeedback,feedback,padInstructions,padSettings,soundOn,warmSound,sound} from './controls.js'

const icons={pad:'M6 6h12q3 0 4 10t-6 0H8q-7 10-6 0T6 6M6 11h4M8 9v4M15 12h.2M18 10h.2',sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8M19 5q7 7 0 14',mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',orbit:'M19 8q4 1 4 4t-11 4T1 12q0-3 7-4m-3-3 3 3-3 3',reset:'M4 11a8 8 0 1 1 2 7M4 5v6h6',pause:'M8 5v14M16 5v14',cam:'M3 7h5l2-3h4l2 3h5v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'}
const svg=name=>`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.9"><path d="${icons[name]}"/></svg>`
document.querySelectorAll('[data-icon]').forEach(node=>node.insertAdjacentHTML('afterbegin',svg(node.dataset.icon)))
let canvas=get('render')
const dialog=get('dialog'),view=new T.PerspectiveCamera(32,1,0.06,2600)
let studio,studioEnvironment
// The optional feature lab exercises every supported WebGPU extension on an
// isolated device. It is opt-in so ordinary races never allocate a second GPU.
;(globalThis as any).APEX_FEATURE_LAB={run:(report:(key:string,state:string,description:string)=>void)=>testFeatures(report)}
const titleMeasure=document.createElement('canvas').getContext('2d')
const cabinView=new T.PerspectiveCamera(65,1,0.01,4)
let cabinScene=null
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')
const touchScreen=window.matchMedia('(pointer:coarse)')
const touchAvailable=window.matchMedia('(any-pointer:coarse)')
const touchRow=document.querySelector('#hud .touch')
const touchChoices=['auto','show','hide']
const unsavedTouchOptions=new Set()
let touchChoice=read('touchMode','auto')
let touchSwapped=read('touchSwapped',false)===true
let touchExtras=read('touchExtras','auto')
const touchExtraSpace=window.matchMedia('(min-width:540px) and (min-height:380px), (min-height:560px)')
if(!touchChoices.includes(touchExtras))touchExtras='auto'
if(!touchChoices.includes(touchChoice))touchChoice='auto'
function touchVisible(){
  return touchChoice==='show'||touchChoice==='auto'&&touchScreen.matches
}
function touchHands(){
  return touchSwapped?'左手控制踏板，右手转向':'左手转向，右手控制踏板'
}
function fitsTouchExtras(){
  const viewport=window.visualViewport
  return touchExtraSpace.matches&&(!viewport||viewport.height>=560||viewport.height>=380&&viewport.width>=540)
}
function showTouchExtras(){
  return touchVisible()&&(touchExtras==='show'||touchExtras==='auto'&&fitsTouchExtras())
}
function touchCanShift(){
  return sim?.setup.gears.length>1&&!sim.setup.variator&&sim.setup.gearbox!=='cvt'
}
function saveTouchOptions(key){
  if(key)unsavedTouchOptions.add(key)
  const options={touchMode:touchChoice,touchSwapped,touchExtras}
  const labels={touchMode:'屏幕驾驶键',touchSwapped:'触屏布局',touchExtras:'附加驾驶键'}
  for(const name of unsavedTouchOptions){
    if(save(name,options[name]))unsavedTouchOptions.delete(name)
  }
  const names=Array.from(unsavedTouchOptions,name=>labels[name])
  get('retryTouchSave').hidden=!names.length
  text('touchSaveStatus',names.length?`${names.join('和')}未能保存，仅在本次游戏中生效。`:'')
}
function touchHelp(){
  const gears=touchCanShift()
  const extra=showTouchExtras()?`上排按住手刹，松开即释放。${gears?'轻点升挡或降挡，一次换一挡。':''}`:`将「附加驾驶键」设为始终显示可使用手刹${gears?'与升降挡':''}。`
  return `触屏　${touchHands()}。可同时按转向和踏板。手指或触控笔在转向或踏板组内滑动可切换，滑出按键区即松开。中间上行显示前轮转角，下行显示踏板请求或挂挡进度。倒车时滑到制动键可刹停。${extra}也可用 Tab 选中触屏键，按住回车操作。切换焦点会结束这次回车操作，新按键需重新按下回车。`
}
function setTouchHands(){
  if(touchContacts.size)clearTouchControls()
  if(touchRow.contains(drivingFocus))drivingFocus=null
  const [left,right,brake,gas]=touchButtons
  const center=touchRow.querySelector('.push')
  if(touchSwapped)touchRow.replaceChildren(brake,gas,center,left,right)
  else touchRow.replaceChildren(left,right,center,brake,gas)
  touchRow.append(touchExtraRow)
  if(get('pauseTouchHelp'))text('pauseTouchHelp',touchHelp())
}
function setTouchVisibility(){
  const visible=touchVisible(),extras=showTouchExtras(),hud=get('hud')
  const changed=visible!==(touchRow.style.display==='flex')||extras!==(touchExtraRow.style.display==='flex')
  if(!extras){
    for(const [pointer,contact] of touchContacts)if(touchExtraRow.contains(contact.button))clearTouchControls(pointer)
    touchHandReleased=0
    touchShiftBlocked=false
    touchShiftRetry=null
    touchShiftRequest=null
    if(touchExtraRow.contains(document.activeElement))get('pause').focus({preventScroll:true})
    if(touchExtraRow.contains(drivingFocus))drivingFocus=null
  }
  if(!visible){
    clearTouchControls()
    if(touchRow.contains(document.activeElement))get('pause').focus({preventScroll:true})
    if(touchRow.contains(drivingFocus))drivingFocus=null
  }
  touchRow.style.display=visible?'flex':'none'
  touchExtraRow.style.display=extras?'flex':'none'
  hud.style.setProperty('--controls',!visible?'0px':extras?'calc(var(--key-height) + 44px + 2 * var(--gap))':'calc(var(--key-height) + var(--gap))')
  hud.style.setProperty('--key-height','max(var(--pedal),2.25rem)')
  const help=get('pauseTouchHelp')
  if(help){
    help.hidden=!visible
    if(visible)text('pauseTouchHelp',touchHelp())
  }
  const layout=get('pauseTouchLayout')
  const extra=get('pauseTouchExtras')
  const select=get('pauseTouchMode')
  if(!visible&&select&&(document.activeElement===layout||document.activeElement===extra))restoreMenuField(select)
  if(layout)layout.parentElement.hidden=!visible
  if(extra){
    extra.parentElement.hidden=!visible
    extra.options[0].textContent=fitsTouchExtras()?'自动（显示）':'自动（收起）'
  }
  if(select)select.options[0].textContent=touchScreen.matches?'自动（显示）':'自动（隐藏）'
  if(changed&&select&&!unsavedTouchOptions.size)text('touchSaveStatus','')
}
const touchButtons=Array.from(document.querySelectorAll('#hud .touch [data-key]'))
const touchExtraRow=document.createElement('div')
touchExtraRow.setAttribute('role','group')
touchExtraRow.setAttribute('aria-label','附加驾驶键')
touchExtraRow.style.cssText='position:absolute;bottom:calc(100% + var(--gap));left:0;right:0;justify-content:space-between;gap:var(--gap)'
for(const [key,label,shortcut] of [['KeyQ','降挡','Q'],['Space','手刹','Space'],['KeyE','升挡','E']]){
  const button=document.createElement('button')
  button.dataset.key=key
  button.textContent=label
  button.setAttribute('aria-label',key==='Space'?'按住拉手刹，松开释放':label)
  button.setAttribute('aria-keyshortcuts',`Enter ${shortcut}`)
  button.style.cssText='width:clamp(48px,20%,74px);height:44px;padding:2px;font-size:14px;--press:#174987;--edge-light:0 -4px #8fc6ff'
  if(key==='Space'){
    button.style.marginInline='auto'
    button.style.setProperty('--press','#a13818')
    button.style.setProperty('--edge-light','0 -4px #ffb58c')
  }
  touchExtraRow.append(button)
  touchButtons.push(button)
}
const touchBrake=document.querySelector('#hud [data-key="KeyS"]'),touchGas=document.querySelector('#hud [data-key="KeyW"]')
const touchHand=touchExtraRow.querySelector('[data-key="Space"]')
const touchDownshift=touchExtraRow.querySelector('[data-key="KeyQ"]'),touchUpshift=touchExtraRow.querySelector('[data-key="KeyE"]')
const touchContacts=new Map()
let cancelledTouchLayout=null
const hudPresses=new Map()
const cancelledDrivePointers=new Map()
function cancelDrivePointer(pointer,start){
  cancelledDrivePointers.set(pointer,Math.max(start,cancelledDrivePointers.get(pointer)??0))
  if(cancelledDrivePointers.size>32)cancelledDrivePointers.delete(cancelledDrivePointers.keys().next().value)
}
function cancelHudPresses(){
  for(const [pointer,press] of hudPresses)cancelDrivePointer(pointer,press.start)
  hudPresses.clear()
}
const touchTurn={codes:['TouchKeyA','TouchKeyD'],name:'转向'},touchDrive={codes:['TouchKeyS','TouchKeyW'],name:'踏板'}
const touchGroups=[touchTurn,touchDrive]
const resumeInputs=new WeakMap()
const resumeKeys=new Map([['KeyW','W'],['KeyS','S'],['KeyA','A'],['KeyD','D'],['ArrowUp','↑'],['ArrowDown','↓'],['ArrowLeft','←'],['ArrowRight','→'],['Space','空格'],['KeyQ','Q'],['KeyE','E']])
const drivingShortcuts={TouchKeyA:['KeyA','ArrowLeft'],TouchKeyD:['KeyD','ArrowRight'],TouchKeyS:['KeyS','ArrowDown'],TouchKeyW:['KeyW','ArrowUp'],TouchSpace:['Space']}
const physicalDrivingKeys=new Map()
let lastKeyboardDrive=0,lastScreenDrive=0
let touchConflict='',touchConflictSince=0
let touchHandOwners=0,touchHandSource='',touchHandReleased=0,touchShiftBlocked=false
let touchShiftHeld=false,touchShiftRetry=null
let touchShiftRequest=null
function pressDrivingKey(code,owner,timeStamp){
  const shift=code==='KeyQ'||code==='KeyE'||code==='TouchKeyQ'||code==='TouchKeyE'
  const previous=shift&&keys.paddles.at(-1)
  keys.add(code,owner,timeStamp)
  if(!shift||!touchCanShift()||!showTouchExtras())return
  if(keys.paddleConflict()){
    touchShiftBlocked=true
    touchShiftRequest=null
    return
  }
  const queued=keys.paddles.at(-1)
  if(queued===previous||queued?.heldKey!==code)return
  if(owner!==undefined&&queued.contacts!==keys.pointers.get(code))return
  touchShiftRequest={paddle:queued.paddle,waiting:!sim.started,serial:sim.resetSerial,until:performance.now()+850}
}
function pendingTouchShift(input,dt){
  if(!input.paddle||input.paddle===sim.lastPaddle)return null
  touchShiftBlocked=false
  touchShiftRetry=null
  const request=touchShiftRequest
  if(!request||input.paddle!==request.paddle)return null
  if(request.serial!==sim.resetSerial||sim.finished||request.waiting&&sim.started){
    touchShiftRequest=null
    return null
  }
  request.stationary=sim.speed<=0||sim.reversing
  request.target=sim.gear+request.paddle.direction
  request.remainingHold=Math.max(0,sim.manualHold-dt)
  return request
}
function recordTouchShift(request){
  if(request.paddle!==sim.lastPaddle)return
  if(sim.gear===request.target&&sim.manualHold>request.remainingHold)request.acceptedGear=sim.gear
}
function clearLaunchShifts(input){
  if(input.paddle){
    delete input.paddle
    keys.cancelPaddles()
  }
  if(!keys.paddleConflict())touchShiftBlocked=false
  touchShiftRequest=null
  touchShiftRetry=null
}
function touchShiftHint(){
  const request=touchShiftRequest
  if(!request)return ''
  const applied=request.paddle===sim.lastPaddle
  const waiting=request.waiting&&!sim.started&&!keys.paddleConflict()
  const launched=request.waiting&&sim.started||applied&&request.stationary&&sim.speed>0&&!sim.reversing
  if(paused||sim.finished||launched||request.serial!==sim.resetSerial||performance.now()>=request.until||!showTouchExtras()||!applied&&!waiting&&!keys.paddles.some(entry=>entry.paddle===request.paddle)){
    touchShiftRequest=null
    return ''
  }
  if(waiting)return '向前行驶后再换挡'
  if(!applied)return ''
  if(sim.speed<=0||sim.reversing)return request.stationary?forwardShiftHint():''
  const caption=shiftCaption(sim),direction=request.paddle.direction>0?'升挡':'降挡'
  if(caption==='RETRY'){
    const code=request.paddle.direction>0?'KeyE':'KeyQ'
    if(keys.has(code)||keys.has('Touch'+code))return `松开后重新${direction}`
    return `可以重新${direction}至 ${request.target} 挡`
  }
  if(shiftLabels[caption])return `${direction}失败 · ${shiftLabels[caption]}`
  if(request.acceptedGear&&manualGear(sim)){
    if(sim.gear!==request.acceptedGear)return `转速保护 · 当前 ${sim.gear} 挡`
    return `手动 ${sim.gear} 挡`
  }
  return ''
}
function collectScreenInputs(pending,activeOnly=false){
  for(const [pointer,contact] of touchContacts){
    if(contact.released||activeOnly&&!contact.code)continue
    if(typeof pointer==='number')pending.fingers.set(pointer,contact.pointerType)
    else if(typeof pointer==='string')pending.held.add(pointer)
  }
}
function rememberScreenInputs(){
  const pending=resumeInputs.get(sim)??{held:new Set(),fingers:new Map()}
  collectScreenInputs(pending)
  resumeInputs.set(sim,pending)
  return pending
}
function rememberPausedInputs(){
  const pending=rememberScreenInputs()
  for(const code of resumeKeys.keys())if(keys.has(code)||physicalDrivingKeys.has(code))pending.held.add(code)
  pending.interrupted=disconnected||pending.reconnect
  pending.touchVisible=touchVisible()
  pending.touchSwapped=touchSwapped
  pending.touchExtras=showTouchExtras()
}
function pausedLayoutChange(pending){
  if(pending.touchVisible!==touchVisible())return touchVisible()?'已显示屏幕驾驶键':'已隐藏屏幕驾驶键'
  if(!pending.touchVisible)return pending.layout||''
  if(pending.touchSwapped!==touchSwapped)return '左右手布局已切换'
  if(pending.touchExtras!==showTouchExtras())return showTouchExtras()?'已显示附加驾驶键':'已收起附加驾驶键'
  return pending.layout||''
}
function heldKeyName(code){
  return resumeKeys.get(code)??(code==='NumpadEnter'?'小键盘回车':'回车')
}
function pendingRelease(pending){
  if(!pending.held.size&&!pending.fingers.size)return ''
  const names=Array.from(pending.held,heldKeyName)
  const counts=new Map()
  for(const type of pending.fingers.values())counts.set(type,(counts.get(type)??0)+1)
  for(const [type,count] of counts){
    if(type==='mouse')names.push('鼠标左键')
    else if(type==='pen')names.push('触控笔')
    else names.push(count>1?`屏幕上的 ${count} 根手指`:'屏幕上的手指')
  }
  return names.join('、')
}
function brakingWithThrottle(){
  return sim.speed<0&&(sim.reversing||sim.reverseCoast)
}
function reverseStopHint(){
  return touchVisible()?'按屏幕制动键或 W 刹停':'按 W 刹停'
}
function forwardShiftHint(){
  if(brakingWithThrottle())return `${reverseStopHint()}，向前行驶后再换挡`
  if(sim.speed<0)return touchVisible()?'按屏幕刹车键或 S 刹停，向前行驶后再换挡':'按 S 刹停，向前行驶后再换挡'
  return '向前行驶后再换挡'
}
function reconnectRelease(){
  if(!physicalDrivingKeys.size&&!touchContacts.size)return ''
  const current={held:new Set(physicalDrivingKeys.keys()),fingers:new Map()}
  collectScreenInputs(current,true)
  return pendingRelease(current)
}
function resumeInputHint(feedback){
  const pending=resumeInputs.get(sim)
  if(!pending||paused||sim.finished)return ''
  if(pending.serial!==sim.resetSerial){
    pending.serial=sim.resetSerial
    pending.held.clear()
    pending.fingers.clear()
    pending.until=0
    pending.connectedUntil=0
  }
  const now=performance.now()
  if(pending.reconnect&&hasDrivingPad()&&!splitPedalsMissing()){
    pending.reconnect=false
    pending.connectedUntil=now+4800
  }
  if(now<pending.until){
    const release=pendingRelease(pending)
    if(release)return `请先松开${release}，再重新操作`
  }else if(pending.held.size||pending.fingers.size){
    pending.held.clear()
    pending.fingers.clear()
  }
  if(now<pending.connectedUntil&&hasDrivingPad()&&!splitPedalsMissing()){
    const release=reconnectRelease()
    if(release)return `手柄已连接　·　切换前请先松开${release}`
    if(feedback)return feedback
    if(pending.connectedUntil-now>2200)return '手柄已连接　·　请回正转向，松开踏板后再操作'
    return sim.started?`手柄已连接　·　${drivingHint()}`:launchHint()
  }
  if(pending.reconnect&&now<pending.until){
    if(touchContacts.size||physicalDrivingKeys.size)pending.until=0
    else if(brakingWithThrottle())return `倒车中　·　${reverseStopHint()}`
    else if(hasDrivingPad()&&splitPedalsMissing())return touchVisible()?'可用屏幕踏板　·　分体踏板需回车库重新配对':'W / S 加速和刹车　·　分体踏板需回车库重新配对'
    else return touchVisible()?'可用触屏继续　·　'+touchHands():'可用键盘继续　·　A / D 转向，W / S 加速和刹车'
  }
  if(!pending.reconnect&&!pending.fingers.size)resumeInputs.delete(sim)
  return ''
}
function touchEnterCode(event){
  if(event.code==='NumpadEnter')return 'NumpadEnter'
  if(event.key!=='Enter'&&event.code!=='Enter')return ''
  return event.location===3?'NumpadEnter':'Enter'
}
function bindResumeInputs(releaseKey){
  const releasedTouches=new Map()
  let inputAfter=0
  const stale=(event,pressedAt=0)=>{
    if(event.timeStamp>=inputAfter&&event.timeStamp>=pressedAt)return false
    event.preventDefault()
    event.stopImmediatePropagation()
    return true
  }
  window.addEventListener('keydown',event=>{
    if(stale(event,physicalDrivingKeys.get(event.code)))return
    const pending=resumeInputs.get(sim)
    if(!sim||sim.finished||document.hidden||!document.hasFocus()||!resumeKeys.has(event.code)||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return
    if(!paused&&!dialog.open&&!loading&&!graphicsLost&&!event.repeat&&keys.acceptsDrivingEvent(event.timeStamp)){
      physicalDrivingKeys.set(event.code,event.timeStamp)
      if(event.code==='Space'&&!touchHandOwners)touchHandReleased=0
      lastKeyboardDrive=performance.now()
    }
    if(!pending)return
    if(paused&&dialog.open&&!adjusting&&!photographing&&event.target.tagName!=='SELECT'&&!(event.code==='Space'&&event.target.closest?.('button,summary')))pending.held.add(event.code)
    else if(!event.repeat)pending.held.delete(event.code)
  },true)
  window.addEventListener('keyup',event=>{
    const owner=touchEnterCode(event)
    if(stale(event,owner?touchContacts.get(owner)?.start:physicalDrivingKeys.get(event.code)))return
    physicalDrivingKeys.delete(event.code)
    resumeInputs.get(sim)?.held.delete(owner||event.code||event.key)
    if(owner)releaseKey(event,owner)
  },true)
  for(const type of ['pointerup','pointercancel','pointerdown'])window.addEventListener(type,event=>{
    if(stale(event))return
    const pending=resumeInputs.get(sim)
    const cancelled=cancelledDrivePointers.get(event.pointerId)
    const held=hudPresses.get(event.pointerId)
    const contact=touchContacts.get(event.pointerId)
    if(type!=='pointerdown'&&event.pointerType){
      const expected=contact?.pointerType??pending?.fingers.get(event.pointerId)
      if(expected&&expected!==event.pointerType)return
    }
    if(event.timeStamp<cancelled||event.timeStamp<releasedTouches.get(event.pointerId)?.time||event.timeStamp<held?.start||event.timeStamp<contact?.time){
      if(type==='pointerdown'&&event.target.closest?.('#hud .touch [data-key]')){
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      return
    }
    if(type==='pointerdown'&&(event.timeStamp===cancelled||event.timeStamp===contact?.time))return
    if(type==='pointerdown'){
      if(contact&&event.timeStamp>contact.time)clearTouchControls(event.pointerId)
      hudPresses.delete(event.pointerId)
      const button=event.target.closest?.('#hud #pause,#hud #reset,#hud #camera,#hud #heat')
      if(event.button===0&&button){
        hudPresses.set(event.pointerId,{start:event.timeStamp,button,viewport:touchViewport(),bounds:touchLayoutBounds(button)})
      }
    }else if(held){
      const {pointerId}=event
      if(type==='pointercancel'){
        hudPresses.delete(pointerId)
        cancelDrivePointer(pointerId,event.timeStamp)
        setTimeout(()=>{if(cancelledDrivePointers.get(pointerId)===event.timeStamp)cancelledDrivePointers.delete(pointerId)},600)
      }
      else setTimeout(()=>{if(hudPresses.get(pointerId)===held)hudPresses.delete(pointerId)},600)
    }
    if(type!=='pointercancel')cancelledDrivePointers.delete(event.pointerId)
    if(type==='pointerdown')releasedTouches.delete(event.pointerId)
    if(!pending?.fingers.delete(event.pointerId)&&cancelled===undefined)return
    if(type==='pointerup'){
      const {pointerId}=event,released={time:event.timeStamp,until:performance.now()+600}
      releasedTouches.set(pointerId,released)
      setTimeout(()=>{
        if(releasedTouches.get(pointerId)===released)releasedTouches.delete(pointerId)
      },600)
    }
  },true)
  window.addEventListener('click',event=>{
    if(stale(event))return
    const held=hudPresses.get(event.pointerId)
    const released=releasedTouches.get(event.pointerId)
    const cancelled=cancelledDrivePointers.get(event.pointerId)
    if(event.timeStamp<held?.start||event.timeStamp<released?.time||event.timeStamp<cancelled){
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if(held){
      hudPresses.delete(event.pointerId)
      if(hudPressMoved(held,touchViewport())||!held.button.contains(event.target))cancelDrivePointer(event.pointerId,held.start)
    }
    if(!released&&!cancelledDrivePointers.has(event.pointerId))return
    cancelledDrivePointers.delete(event.pointerId)
    releasedTouches.delete(event.pointerId)
    if(released&&performance.now()>released.until||!event.target.closest?.('#dialog,#hud'))return
    event.preventDefault()
    event.stopImmediatePropagation()
  },true)
  const forget=event=>{
    inputAfter=Math.max(inputAfter,event.timeStamp)
    physicalDrivingKeys.clear()
    const pending=resumeInputs.get(sim)
    pending?.held.clear()
    pending?.fingers.clear()
  }
  window.addEventListener('blur',forget)
  window.addEventListener('pagehide',forget)
  window.addEventListener('pageshow',event=>{if(event.persisted)forget(event)})
  document.addEventListener('freeze',forget)
  document.addEventListener('visibilitychange',forget)
}
function bindTouchReadout(){
  const center=document.querySelector('#hud .touch .push')
  center.style.cssText='flex:1 0 min(68px,max(54px,100% - 176px));min-width:0;display:grid;grid-template:19px 19px / minmax(0,1fr);justify-items:center;gap:2px;pointer-events:none;user-select:none;container-type:inline-size'
  for(const group of touchGroups){
    const line=document.createElement('span')
    line.id=group===touchTurn?'touchSteering':'touchPedals'
    line.style.cssText='max-width:100%;width:92px;overflow:hidden;white-space:nowrap;text-align:center;font:700 11px/19px system-ui,sans-serif;font-variant-numeric:tabular-nums;background:#091526eb;border-radius:4px'
    line.style.gridRow=group===touchTurn?'1':'2'
    line.style.fontSize='clamp(10px,17cqi,13px)'
    line.hidden=true
    center.append(line)
    group.line=line
    for(const button of touchButtons){
      if(group.codes.includes('Touch'+button.dataset.key))button.setAttribute('aria-describedby',line.id)
    }
  }
}
function touchReading(group,label='',color='#ffffff'){
  if(!group.line||group.label===label&&group.color===color)return
  group.label=label
  group.color=color
  group.line.hidden=!label
  group.line.textContent=label
  group.line.style.color=color
}
const takeoverThreshold=0.03
const reverseHandoffs=new WeakMap()
function heldPedals(input){
  const tap=keys.pedalTap
  if(!input)return input
  if(tap?.input===input&&tap.sequence?.length)return tap
  const sample=keys.pedalSample
  if(sample?.input===input)return {...input,[sample.field]:sample.fallback}
  return input
}
function reverseInput(input){
  const current=heldPedals(input)
  const pedalTap=current&&current===keys.pedalTap?current.sequence[0]:null
  const brake=keys.held('brake')?1:current?.brake??0
  const throttle=keys.held('throttle')?1:current?.throttle??0
  const requested=reverseRequested(sim)
  const reversing=sim.reversing&&requested
  const hand=keys.held('hand')||handbrakeStillHeld(input)
  const handTap=!hand&&(input?.hand||input?.handTravel>=0.045)
  const settled=Math.abs(sim.speed)<0.035&&Math.abs(sim.lat)+Math.abs(sim.yawRate)*sim.wallReach<0.45
  const handoff=reverseHandoffs.get(sim)
  const sameDrive=handoff&&handoff.serial===sim.resetSerial&&handoff.since===keys.acceptFrom
  const continuing=brake>0.015&&throttle<takeoverThreshold
  const interrupted=sameDrive&&continuing&&!requested
  if(reversing&&continuing){
    if(!sameDrive)reverseHandoffs.set(sim,{serial:sim.resetSerial,since:keys.acceptFrom})
  }else if(handoff&&!interrupted)reverseHandoffs.delete(sim)
  const engaging=brake>0.35&&settled&&!reversing
  const handBlocked=(engaging||interrupted&&settled)&&!throttle&&hand
  const braking=reversing||interrupted?brake>0.015:brake>=takeoverThreshold
  let label='',hint=''
  if(handTap&&settled&&(engaging||interrupted)){
    label='点按手刹'
  }else if((engaging||interrupted&&settled)&&throttle>0&&throttle<takeoverThreshold){
    label='油门未归零'
    hint='要倒车请先完全松开油门'
  }else if(handBlocked){
    label='先松手刹'
    hint='要倒车请先松开手刹'
  }else if(engaging&&!throttle&&sim.slopeBrake){
    label='坡停重按'
    hint='坡道倒车　·　请松开刹车再长按'
  }else if(interrupted&&settled&&brake<=0.35){
    label='加深刹车'
    hint='重新倒车　·　请踩下刹车超过 35% 并保持'
  }else if(sim.reversing&&!requested&&(hand||handTap)){
    label=hand?'手刹按住':'点按手刹'
  }
  return {brake,throttle,braking,hand,handBlocked,label,hint,pedalTap}
}
function touchRelease(group,input,now,reverse,cameraChanged){
  const steering=group===touchTurn
  const first=keys.held(steering?'turnLeft':'brake'),second=keys.held(steering?'turnRight':'throttle')
  const keyboard=first||second
  const holding=!steering&&sim.hillHold>0&&sim.speed===0
  const leavingHold=!steering&&(holding||now<group.holdWatchUntil)
  let takeover='',pedal='',blockedTap=false,steer=0,direct=false,assisted=false
  if(steering){
    const live=heldSteering(input)
    steer=live.steer
    direct=live.wheelSteer
    if(live.steerNeutral||first&&second&&!steer)takeover='转向抵消'
    else if(Math.abs(steer)>=takeoverThreshold)takeover=steer<0?'左转接管':'右转接管'
    else if(first||second)takeover=first?'左转接管':'右转接管'
    if(group.tap&&now-group.released<280){
      const replay=keys.turnTap?.input===input&&Math.sign(input.steer)!==Math.sign(steer)
      if(replay&&!takeover)return touchReading(group,input.steer?'点按'+(input.steer<0?'左转':'右转'):'左右抵消','#d3e0f8')
      const previous=group.tapCode===group.codes[0]?-1:1
      blockedTap=!!takeover&&(replay||Math.sign(steer)!==previous)
    }
    assisted=steeringAssisted(live)
  }else{
    const braking=reverse.braking
    const accelerating=reverse.throttle>=takeoverThreshold
    blockedTap=now-group.released<280&&(group.tapCode==='TouchKeyW'&&braking||group.tapCode==='TouchKeyS'&&accelerating)
    if(braking!==accelerating)pedal=braking?'brake':'throttle'
    if(braking||accelerating)takeover=pedal?(braking?touchBrake:touchGas).textContent+'接管':'双踏板接管'
  }
  if(takeover){
    const source=steering&&steer?'steer':pedal||takeover
    if(!group.takeover)group.takeoverVisible=false
    if(steering)group.centerSince=0
    if(cameraChanged||group.takeover!==source){
      group.takeoverSince=now
      group.liveReadout=cameraChanged
    }
    group.takeover=source
    const elapsed=now-group.takeoverSince
    const showDemand=group.liveReadout||elapsed>=360
    const reverseActive=pedal&&(reverseRequested(sim)||brakingWithThrottle()||reverse.label||sim.speed<-.035)
    const conflict=steering?!steer:!pedal
    if(group.takeoverVisible||cameraChanged||keyboard||direct||conflict||blockedTap||reverseActive||leavingHold||elapsed>=40){
      group.takeoverVisible=true
      group.tap=''
      group.tapCode=null
      group.holdWatchUntil=0
      if(steering&&steer&&(direct||showDemand||steer*sim.steer<0||assisted)){
        return showSteeringAngle(steer,assisted)
      }
      if(pedal&&(showDemand||reverseActive))return showPedalDemand(pedal==='throttle',reverse)
      return touchReading(group,takeover,'#ffd79d')
    }
    if(!group.outside&&now-group.released>=520)return touchReading(group,group.name+'松开','#d3e0f8')
  }else if(group.takeover){
    if(steering&&group.takeover==='steer'&&group.takeoverVisible&&!group.outside&&!assisted){
      if(!group.centerSince)group.centerSince=now
      if(now-group.centerSince<40)return showSteeringAngle(direct?steer:0,assisted)
    }
    if(group.takeoverVisible){
      group.released=now
      group.tap=''
      group.tapCode=null
      group.cancelled=false
      group.bothReleased=false
    }
    group.takeover=''
  }
  if(group.outside)return touchReading(group,group.name+'滑出','#ffd79d')
  if(group.cancelled&&now-group.released<520)return touchReading(group,group.name+'中断','#ffd79d')
  if(group.bothReleased&&now-group.released<280)return touchReading(group,group===touchTurn?'左右松开':'双踏板松开','#d3e0f8')
  if(group.tap&&now-group.released<280)return touchReading(group,'点按'+group.tap,'#d3e0f8')
  if(group===touchTurn&&steeringDegrees()&&now-group.released<750){
    return showSteeringAngle(direct?steer:0,assisted)
  }
  if(group===touchDrive&&(now-group.released<750||leavingHold)){
    if(assistedBraking(sim))return touchReading(group,'辅助制动','#ffd79d')
    if(sim.speed<0){
      if(brakeRequest(sim)>0)return touchReading(group,sim.reverseCoast?'倒车制动':'后溜制动','#ffb6a8')
      if(reverse.hand)return touchReading(group,'手刹制动','#ffb6a8')
      if(sim.reverseCoast&&!reverseRequested(sim))return touchReading(group,'倒车滑行','#d3e0f8')
      if(!sim.reversing&&sim.speed<-.035)return touchReading(group,'车辆后溜','#ffd79d')
    }
    if(holding){
      group.holdWatchUntil=now+750
      if(reverse.hand)return touchReading(group,'手刹按住','#d3e0f8')
      if(sim.hillHold>=1.25&&pedalStatus(sim)!=='GAS')return touchReading(group,'坡道保持','#d3e0f8')
      const tenths=Math.floor(sim.hillHold*10+1e-8)
      const remaining=tenths?(tenths/10).toFixed(1):'<0.1'
      return touchReading(group,`保持${remaining}s`,tenths<4?'#ffd79d':'#d3e0f8')
    }
    if(now<group.holdWatchUntil)return touchReading(group,reverse.hand?'手刹按住':'保持结束','#d3e0f8')
  }
  if(now-group.released<520)return touchReading(group,group.name+'松开','#d3e0f8')
  group.released=0
  touchReading(group)
}
function touchHandover(group,resume,now){
  group.resume=resume
  group.handover=now+(resume==='恢复'?180:360)
}
function touchOwnerLabel(group){
  return group.owners>1?`${group.pressedLabel}×${group.owners}`:group.resume+group.pressedLabel
}
function heldSteering(input){
  const tap=keys.turnTap
  if(tap?.input===input&&tap.sequence?.length)return {...input,steer:tap.fallback,wheelSteer:tap.wheel,steerNeutral:tap.neutral}
  if(keys.axisTap?.input===input)return {...input,steer:0}
  return input
}
function steeringAssisted(input){
  return !!sim.steerAssist&&!input.wheelSteer&&!input.steerNeutral&&Math.abs(input.steer)<=0.04&&!input.hand&&
    !(input.handTravel>=0.045)&&steeringCue(sim).includes('AST')
}
function steeringDegrees(){
  return Math.round(Math.abs(sim.steer)*1800/Math.PI)/10
}
function showSteeringAngle(steer,assisted){
  const angle=steeringDegrees()
  const side=sim.steer<0?'左':'右'
  const target=assisted?sim.steerTarget:steer
  if(!angle)touchReading(touchTurn,assisted?'辅助转向':steer?'前轮居中':'已回正',assisted?'#a9d9ff':'#d3e0f8')
  else if(sim.steer*target<=0)touchReading(touchTurn,`${side}${angle}°回正`,'#d3e0f8')
  else if(assisted&&sim.steer*sim.steerAssist>0)touchReading(touchTurn,`辅助 ${side}${angle}°`,'#a9d9ff')
  else touchReading(touchTurn,side+'转 '+angle+'°','#a9d9ff')
}
function showPedalDemand(gas,reverse,handover=false){
  const status=pedalStatus(sim)
  const braking=gas?brakingWithThrottle():!sim.reversing||!reverseRequested(sim)
  const pressure=braking?brakeRequest(sim):driveRequest(sim)
  const demand=pressure>0&&pressure<0.01?'<1%':pressure>0.99&&pressure<1?'>99%':Math.round(pressure*100)+'%'
  const label=braking?'制动':sim.reversing?'倒车':'油门'
  if(reverse.label)touchReading(touchDrive,reverse.label,'#ffd79d')
  else if(!gas&&status==='R…')touchReading(touchDrive,'挂挡 '+Math.min(99,Math.floor(sim.reverseTime*100/0.42))+'%')
  else if(!braking&&status==='0%')touchReading(touchDrive,'电量耗尽','#ffd79d')
  else if(status==='RMAX'||status==='RLIM')touchReading(touchDrive,status==='RMAX'?'已达限速':'倒车限速','#ffd79d')
  else if(status==='BAS')touchReading(touchDrive,'辅助制动','#ffd79d')
  else if(status==='BWD'&&!pressure)touchReading(touchDrive,reverse.hand?'手刹制动':'倒车滑行',reverse.hand?'#ffb6a8':'#d3e0f8')
  else if(status==='ROLL')touchReading(touchDrive,braking&&pressure>0?'后溜制动':'车辆后溜','#ffd79d')
  else if(gas&&status==='CUT')touchReading(touchDrive,'油门切断','#ffd79d')
  else if(gas&&status==='LIM')touchReading(touchDrive,'限油 '+demand,'#ffd79d')
  else if(handover)touchReading(touchDrive,touchOwnerLabel(touchDrive),'#ffd79d')
  else touchReading(touchDrive,label+' '+demand,braking?'#ffb6a8':'#79ffda')
}
let readoutCamera
let previousPedalTap,carriedPedalTap
function syncTouchReadout(input,pedals,steering,reverse,cameraChanged){
  if(!touchVisible()){
    previousPedalTap=carriedPedalTap=null
    for(const group of touchGroups)touchReading(group)
    return
  }
  const now=performance.now()
  const tap=reverse.pedalTap
  const continuing=tap&&tap.field===previousPedalTap?.field&&tap.start===previousPedalTap.start
  carriedPedalTap=continuing&&(cameraChanged||carriedPedalTap)
  previousPedalTap=tap
  for(const group of touchGroups){
    const conflict=group===touchTurn?steering:pedals
    if(cameraChanged){
      group.tap=''
      group.tapCode=null
      group.bothReleased=false
      group.handover=0
    }else if(group.active&&group.conflict&&!conflict)touchHandover(group,'接管',now)
    group.conflict=conflict
  }
  if(touchTurn.held){
    touchTurn.sampled=true
    const live=heldSteering(input)
    if(steering)touchReading(touchTurn,'左右抵消','#ffd79d')
    else if(now<touchTurn.handover&&live.steer*sim.steer>=0)touchReading(touchTurn,touchOwnerLabel(touchTurn),'#ffd79d')
    else showSteeringAngle(live.steer,steeringAssisted(live))
  }else if(touchTurn.released)touchRelease(touchTurn,input,now,reverse,cameraChanged)
  if(tap&&!pedals&&reverse.throttle>=takeoverThreshold&&(touchDrive.held||touchDrive.released)){
    if(touchDrive.held)touchDrive.sampled=true
    const gas=tap.field==='throttle'
    const braking=gas?brakingWithThrottle():!sim.reversing||!reverseRequested(sim)
    if(!carriedPedalTap)touchReading(touchDrive,gas?'点按油门':'点按刹车','#d3e0f8')
    else if((braking?brakeRequest(sim):driveRequest(sim))>0||reverse.label)showPedalDemand(gas,reverse)
    else touchReading(touchDrive)
  }else if(touchDrive.held){
    touchDrive.sampled=true
    const gas=keys.has('TouchKeyW')
    if(touchDrive.active)touchDrive.pressedLabel=(gas?touchGas:touchBrake).textContent
    if(pedals)touchReading(touchDrive,'双踏板','#ffd79d')
    else showPedalDemand(gas,reverse,now<touchDrive.handover)
  }else if(touchDrive.released)touchRelease(touchDrive,input,now,reverse,cameraChanged)
}
function syncTouchButtons(cancelled=false){
  const now=performance.now()
  if(touchContacts.size&&!cancelled)lastScreenDrive=now
  let owners=0,source=''
  for(const [owner,contact] of touchContacts){
    if(contact.code!=='TouchSpace')continue
    owners++
    if(typeof owner==='string')source=heldKeyName(owner)+'键'
    else source=contact.pointerType==='mouse'?'鼠标左键':contact.pointerType==='pen'?'触控笔':'屏幕手刹'
  }
  if(owners)touchHandReleased=0
  else if(touchHandOwners)touchHandReleased=now
  touchHandOwners=owners
  touchHandSource=owners>1?'多处手刹':source
  const handSize=owners>=10?'10px':owners>1?'11px':'14px'
  if(touchHand.style.fontSize!==handSize)touchHand.style.fontSize=handSize
  if(owners>1)touchPedal(touchHand,`手刹×${owners}`,`${owners} 处按住手刹，全部松开后释放`)
  else touchPedal(touchHand,'手刹','按住拉手刹，松开释放')
  const down=keys.has('TouchKeyQ'),up=keys.has('TouchKeyE')
  if((down||up||touchShiftHeld)&&keys.paddleConflict()){
    touchShiftBlocked=true
    touchShiftRequest=null
  }else if(cancelled&&touchShiftRequest&&touchShiftRequest.paddle!==sim?.lastPaddle&&!keys.paddles.some(entry=>entry.paddle===touchShiftRequest.paddle)){
    touchShiftRequest=null
  }
  touchShiftHeld=down||up
  for(const button of touchButtons){
    const pressed=String(keys.has('Touch'+button.dataset.key))
    if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed)
  }
  for(const group of touchGroups){
    const first=keys.has(group.codes[0]),second=keys.has(group.codes[1])
    const held=first||second,active=first===second?null:group.codes[first?0:1]
    let outside=false,owners=0
    for(const contact of touchContacts.values()){
      if(group.codes.includes(contact.code))owners++
      else if(!contact.code&&group.codes.includes('Touch'+contact.button.dataset.key))outside=true
    }
    const leftOutside=group.outside&&!outside&&!group.takeover
    if(!held&&(group.held||leftOutside)){
      group.released=now
      group.holdWatchUntil=0
      group.takeover=''
      group.cancelled=cancelled&&group.held
      group.bothReleased=!cancelled&&group.held&&!outside&&now<group.bothUntil
      group.tap=group.held&&!group.sampled&&!outside&&!cancelled&&now-group.started<120?group.pressedLabel:''
      group.tapCode=group.tap?group.active:null
    }
    if(!active)group.handover=0
    else if(group.held&&!group.active)touchHandover(group,'接管',now)
    else if(group.active&&active!==group.active)touchHandover(group,'切为',now)
    else if(!group.held&&group.outside)touchHandover(group,'恢复',now)
    else if(owners<group.owners)touchHandover(group,'仍按',now)
    else if(owners>1&&owners>group.owners)touchHandover(group,'仍按',now)
    else if(owners>group.owners)group.handover=0
    if(held){
      group.released=0
      group.takeover=''
      if(!group.held){
        group.started=now
        group.sampled=false
        group.bothUntil=0
      }else if(!active||active!==group.active)group.sampled=true
      if(!group.active&&group.held&&active)group.bothUntil=cancelled||outside?0:now+40
      group.pressedLabel=!active?'':group===touchTurn?(first?'左转':'右转'):(first?touchBrake:touchGas).textContent
    }else group.conflict=false
    group.active=active
    group.held=held
    group.outside=outside
    group.owners=owners
  }
  if(!touchContacts.size)touchConflict=''
}
function touchPedal(button,label,description){
  if(button.textContent!==label)button.textContent=label
  if(button.getAttribute('aria-label')!==description)button.setAttribute('aria-label',description)
}
function preferTouchHints(){
  if(!touchVisible())return false
  if(touchContacts.size)return true
  for(const code of physicalDrivingKeys.keys())if(keys.has(code))return false
  const recent=Math.max(lastKeyboardDrive,lastScreenDrive)
  if(recent&&recent>=keys.acceptFrom){
    const now=performance.now()
    if(now-recent<4000)return lastScreenDrive>=lastKeyboardDrive
  }
  return !hasDrivingPad()||!sim.started&&splitPedalsMissing()
}
function handbrakeStillHeld(input){
  if(!input)return false
  const tap=keys.handTap
  if(tap?.input===input)return tap.fallback||tap.travel>=0.045
  if(keys.handSample?.input===input)return false
  return input.hand||input.handTravel>=0.045
}
function conflictingKeyHint(code){
  const names=drivingShortcuts[code].filter(key=>keys.has(key)).map(key=>resumeKeys.get(key))
  return names.length?`请先松开 ${names.join(' 和 ')} 键`:''
}
function opposingTouchHint(group,fallback){
  for(const [owner,contact] of touchContacts){
    if(typeof owner!=='string'||!group.codes.includes(contact.code))continue
    if(keys.pointers.get(contact.code)?.size!==1||drivingShortcuts[contact.code].some(key=>keys.has(key)))continue
    return `请松开${heldKeyName(owner)}键或另一侧`
  }
  return fallback
}
function shiftConflictHint(){
  const held=new Set()
  if(keys.has('KeyQ'))held.add('Q 键')
  if(keys.has('KeyE'))held.add('E 键')
  for(const [owner,contact] of touchContacts){
    if(contact.code!=='TouchKeyQ'&&contact.code!=='TouchKeyE')continue
    if(typeof owner==='string')held.add(heldKeyName(owner)+'键')
    else held.add(contact.code==='TouchKeyQ'?'屏幕降挡键':'屏幕升挡键')
  }
  if(held.size&&held.size<=2)return `升降挡冲突　·　请先松开 ${Array.from(held).join(' 和 ')}`
  if(!held.size&&hasDrivingPad())return '升降挡冲突　·　请松开手柄换挡键后重试'
  return '升降挡冲突　·　请松开全部换挡键后重试'
}
function retryShiftHint(){
  if(sim.speed<=0||sim.reversing)return forwardShiftHint()
  if(sim.shift>0)return '换挡中　·　完成后可重新换挡'
  return '换挡键已松开　·　可重新换挡'
}
function touchConflictHint(input){
  if(!input||paused||sim.finished){
    reverseHandoffs.delete(sim)
    readoutCamera=undefined
    previousPedalTap=carriedPedalTap=null
    touchConflict=''
    for(const group of touchGroups)touchReading(group)
    return ''
  }
  if(!keys.paddleConflict()){
    if(touchShiftBlocked)touchShiftRetry={until:performance.now()+650,paddle:sim.lastPaddle,serial:sim.resetSerial,started:sim.started}
    touchShiftBlocked=false
  }
  else if(touchCanShift()&&!paused&&!sim.finished){
    touchShiftBlocked=true
    touchShiftRequest=null
  }
  if(touchShiftRetry){
    const retry=touchShiftRetry
    const shifting=touchShiftHeld||keys.has('KeyQ')||keys.has('KeyE')||keys.paddles.length||sim.lastPaddle!==retry.paddle
    if(shifting||paused||sim.finished||!touchCanShift()||sim.started!==retry.started||sim.resetSerial!==retry.serial||performance.now()>=retry.until)touchShiftRetry=null
  }
  const shift=touchShiftRetry?retryShiftHint():touchShiftHint()
  const spaceHeld=keys.has('Space')
  const reverse=reverseInput(input)
  const touchHandoff=touchHandReleased>0&&reverse.hand
  const handHeld=touchHandOwners>0||touchHandoff
  if(!handHeld)touchHandReleased=0
  const feedback=reverse.hint||shift
  const hint=resumeInputHint(feedback)||feedback
  const cameraChanged=readoutCamera!==undefined&&readoutCamera!==settings.cam
  readoutCamera=settings.cam
  if(!touchContacts.size&&!touchTurn.released&&!touchDrive.released&&!touchShiftBlocked&&!handHeld){
    previousPedalTap=carriedPedalTap=null
    touchConflict=''
    return hint
  }
  const gas=keys.has('TouchKeyW'),brake=keys.has('TouchKeyS')
  const pedals=reverse.brake>=takeoverThreshold&&reverse.throttle>=takeoverThreshold&&(gas||brake||touchDrive.released>0)
  const steering=(touchTurn.held||touchTurn.released>0)&&keys.held('turnLeft')&&keys.held('turnRight')
  syncTouchReadout(input,pedals,steering,reverse,cameraChanged)
  if(touchShiftBlocked)return shiftConflictHint()
  let conflict=''
  if(pedals){
    if(gas&&brake)conflict='两个踏板同时按下　·　'+opposingTouchHint(touchDrive,'请松开一个')
    else if(!gas&&!brake){
      const throttleKey=conflictingKeyHint('TouchKeyW'),brakeKey=conflictingKeyHint('TouchKeyS')
      const release=throttleKey&&brakeKey?'请松开一侧按键':throttleKey||brakeKey||'请松开一个踏板'
      conflict=`油门和刹车同时生效　·　${release}`
    }
    else if(gas)conflict=conflictingKeyHint('TouchKeyS')||'请先松开另一设备的刹车'
    else conflict=conflictingKeyHint('TouchKeyW')||'请先松开另一设备的油门'
  }else if(reverse.handBlocked){
    if(touchHandOwners+Number(spaceHeld)>1)conflict='多处按住手刹　·　请全部松开再倒车'
    else conflict='要倒车请先松开'+(spaceHeld?'空格键':touchHandSource||'手刹')
  }
  else if(steering){
    const left=keys.has('TouchKeyA'),right=keys.has('TouchKeyD')
    const release=left&&right?opposingTouchHint(touchTurn,'请松开一侧'):left||right?conflictingKeyHint(left?'TouchKeyD':'TouchKeyA'):'请松开一侧转向键'
    conflict=`左右转向相互抵消　·　${release}`
  }
  else if(handHeld){
    if(touchHandOwners+Number(spaceHeld)>1)conflict='多处按住手刹　·　全部松开可释放手刹'
    else if(touchHandOwners)conflict=`${touchHandSource}仍按住　·　松开可释放手刹`
    else conflict=spaceHeld?'空格仍按住　·　松开可释放手刹':'另一设备的手刹仍在生效'
  }
  if(conflict!==touchConflict){
    touchConflict=conflict
    touchConflictSince=performance.now()
  }
  if(conflict)return performance.now()-touchConflictSince>=250?conflict:''
  return hint
}
function syncTouchPedals(){
  const singleGear=!touchCanShift()
  if(touchDownshift.hidden!==singleGear){
    if(singleGear){
      for(const [pointer,contact] of touchContacts){
        if(contact.code==='TouchKeyQ'||contact.code==='TouchKeyE')clearTouchControls(pointer)
      }
      touchShiftRequest=null
      touchShiftBlocked=false
      touchShiftRetry=null
    }
    for(const button of [touchDownshift,touchUpshift]){
      if(singleGear&&drivingFocus===button)drivingFocus=null
      if(singleGear&&document.activeElement===button)get('pause').focus({preventScroll:true})
      button.hidden=singleGear
    }
  }
  if(!singleGear&&showTouchExtras()){
    const current=`当前${manualGear(sim)?'手动':'自动'} ${sim.gear} 挡`
    const wait=sim.speed<=0||sim.reversing?forwardShiftHint():sim.shift>0?`${current}，换挡中，请稍候`:''
    const down=sim.gear===1?'已是最低挡':`目标 ${sim.gear-1} 挡`
    const up=sim.gear===sim.setup.gears.length?'已是最高挡':`目标 ${sim.gear+1} 挡`
    touchPedal(touchDownshift,'降挡',`降挡，${wait||`${current}，${down}`}`)
    touchPedal(touchUpshift,'升挡',`升挡，${wait||`${current}，${up}`}`)
  }
  const backing=brakingWithThrottle()
  if(reverseRequested(sim)){
    if(sim.reversing)touchPedal(touchBrake,'倒车','倒车，松开停止加力，车辆仍可能滑行')
    else touchPedal(touchBrake,'挂挡','挂挡中，继续按住倒车，松开取消')
  }else if(sim.slopeBrake){
    touchPedal(touchBrake,'刹车','刹车，坡上停稳后松开再长按可倒车')
  }else if(backing){
    touchPedal(touchBrake,'刹车','刹车，停稳后继续按住可重新倒车')
  }else touchPedal(touchBrake,'刹车','刹车，松开油门和手刹，停稳后长按可倒车')
  if(backing)touchPedal(touchGas,'制动','制动，松开倒车踏板后按住，停稳时松开，继续按住可前进')
  else touchPedal(touchGas,'油门','油门，松开刹车后按住前进')
}
function clearTouchControls(pointerId){
  for(const [pointer,{button,code,start,time}] of touchContacts){
    if(pointerId!==undefined&&pointerId!==pointer)continue
    touchContacts.delete(pointer)
    if(code)keys.delete(code,true,pointer)
    if(typeof pointer==='number'){
      cancelDrivePointer(pointer,time??start)
      if(button.hasPointerCapture(pointer))button.releasePointerCapture(pointer)
    }
  }
  syncTouchButtons(true)
  if(pointerId===undefined){
    cancelledTouchLayout=null
    touchHandReleased=0
    touchShiftBlocked=false
    touchShiftRetry=null
    touchShiftRequest=null
    for(const group of touchGroups){
      group.released=0
      group.handover=0
      group.takeover=''
      group.tap=''
      group.cancelled=false
      touchReading(group)
    }
  }
}
function touchViewport(){
  const viewport=window.visualViewport
  return {
    width:Math.round(viewport?.width??window.innerWidth),height:Math.round(viewport?.height??window.innerHeight),
    left:Math.round(viewport?.offsetLeft??0),top:Math.round(viewport?.offsetTop??0),scale:viewport?.scale??1,
    angle:window.screen?.orientation?.angle??window.orientation
  }
}
function touchLayoutBounds(button){
  const row=button.parentElement.getBoundingClientRect()
  return {left:row.left+button.offsetLeft,top:row.top+button.offsetTop,width:button.offsetWidth,height:button.offsetHeight}
}
function viewportMoved(previous,viewport){
  return Object.keys(viewport).some(key=>viewport[key]!==previous[key])
}
function buttonMoved(bounds,original){
  return Math.abs(bounds.left-original.left)>=1||Math.abs(bounds.top-original.top)>=1||bounds.width!==original.width||bounds.height!==original.height
}
function hudPressMoved(held,viewport){
  return !held.button.isConnected||viewportMoved(held.viewport,viewport)||buttonMoved(touchLayoutBounds(held.button),held.bounds)
}
function touchLayoutShift(contact,viewport){
  const previous=contact.viewport
  if(!previous)return ''
  if(previous.angle!==viewport.angle)return '屏幕方向已改变'
  if(previous.width!==viewport.width||previous.height!==viewport.height)return '窗口大小已改变'
  if(previous.left!==viewport.left||previous.top!==viewport.top||previous.scale!==viewport.scale)return '屏幕可见区域已改变'
  if(!contact.button.isConnected||contact.target&&!contact.target.isConnected)return '屏幕驾驶键已收起'
  const bounds=touchLayoutBounds(contact.button)
  if(!touchVisible()||touchExtraRow.contains(contact.button)&&!showTouchExtras()||!bounds.width||!bounds.height)return '屏幕驾驶键已收起'
  if(buttonMoved(bounds,contact.bounds))return '屏幕驾驶键的位置已改变'
  if(contact.targetBounds&&buttonMoved(touchLayoutBounds(contact.target),contact.targetBounds))return '屏幕驾驶键的位置已改变'
  return ''
}
function rememberCancelledLayout(contact){
  if(!contact.touch||!sim||paused||sim.finished)return
  const snapshot={contact,serial:sim.resetSerial,until:performance.now()+600}
  cancelledTouchLayout=snapshot
  setTimeout(()=>{if(cancelledTouchLayout===snapshot)cancelledTouchLayout=null},600)
}
function pauseForTouchLayout(reason='',releasedPointer){
  if(!touchContacts.size&&!cancelledTouchLayout||!sim||paused||sim.finished||loading||graphicsLost)return false
  const viewport=touchViewport()
  const recent=cancelledTouchLayout
  const cancelled=recent&&performance.now()<recent.until&&recent.serial===sim.resetSerial
  let change=cancelled?reason||touchLayoutShift(recent.contact,viewport):''
  for(const [pointer,contact] of touchContacts){
    if(typeof pointer!=='number')continue
    change=reason||change||touchLayoutShift(contact,viewport)
    if(change)break
  }
  if(!change)return false
  const released=touchContacts.get(releasedPointer)
  if(released)released.released=true
  const pending=rememberScreenInputs()
  if(released)pending.fingers.delete(releasedPointer)
  pending.layout=change
  pause(false,true)
  if(dialog.open)focusPauseTitle()
  return true
}
function activeDrivingContact(pointer,contact){
  if(!keys.acceptsDrivingEvent(contact.start))return false
  if(contact.code&&!keys.pointers.get(contact.code)?.has(pointer))return false
  return typeof pointer==='number'?contact.button.hasPointerCapture(pointer):contact.button===document.activeElement
}
function pauseInterruptedTouch(pointer,contact,released){
  const shortcuts=drivingShortcuts[contact.code]
  if(!contact.touch||!shortcuts)return false
  if(shortcuts.some(code=>physicalDrivingKeys.has(code)&&keys.has(code)))return false
  for(const [owner,other] of touchContacts){
    if(owner!==pointer&&other.code===contact.code&&activeDrivingContact(owner,other))return false
  }
  return pauseForTouchLayout('触屏操作已中断',released?pointer:undefined)
}
function loseDrivingContact(pointer,contact,released){
  if(pauseInterruptedTouch(pointer,contact,released))return true
  rememberCancelledLayout(contact)
  clearTouchControls(pointer)
  return false
}
function releaseLostContacts(){
  if(pauseForTouchLayout())return
  for(const [pointer,contact] of touchContacts){
    if(activeDrivingContact(pointer,contact))continue
    if(typeof pointer==='number'&&!contact.button.hasPointerCapture(pointer)){
      if(loseDrivingContact(pointer,contact,false))return
    }else clearTouchControls(pointer)
  }
}
function interruptDriving(){
  for(const [pointer,tap] of menuTaps)cancelDrivePointer(pointer,tap.start)
  releaseMenuInputs()
  if(loading)launchInterrupted=true
  else if(sim){
    pause(false,true)
    const pending=resumeInputs.get(sim)
    pending?.held.clear()
    pending?.fingers.clear()
  }
  physicalDrivingKeys.clear()
  lastScreenDrive=lastKeyboardDrive=0
  if(touchContacts.size||cancelledTouchLayout||touchTurn.released||touchDrive.released)clearTouchControls()
  keys.clear()
}
function bindTouchControls(){
  bindResumeInputs(releaseKey)
  bindTouchReadout()
  setTouchHands()
  syncTouchButtons()
  for(const [id,label,shortcut] of [['reset','复位车辆','R'],['camera','切换视角','C'],['pause','暂停驾驶','Escape P']]){
    const button=get(id)
    button.setAttribute('aria-label',label)
    button.setAttribute('aria-keyshortcuts',shortcut)
  }
  get('heat').setAttribute('aria-keyshortcuts','T')
  setTouchVisibility()
  const visibleRowsChanged=()=>{
    pauseForTouchLayout()
    setTouchVisibility()
    releaseMovedKeys()
  }
  touchScreen.addEventListener?.('change',visibleRowsChanged)
  touchExtraSpace.addEventListener?.('change',visibleRowsChanged)
  const driving=()=>sim&&!sim.finished&&!paused&&!loading&&!graphicsLost&&!document.hidden&&document.hasFocus()&&!dialog.open
  const releaseMovedKeys=(rotated=false)=>{
    if(!touchContacts.size)return
    const viewport=touchViewport()
    for(const [owner,contact] of touchContacts){
      if(typeof owner==='string'&&(rotated||touchLayoutShift(contact,viewport)))clearTouchControls(owner)
    }
  }
  const pedals=button=>button===touchGas||button===touchBrake
  const hit=(event,button)=>{
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('#hud .touch [data-key]')
    if(touchExtraRow.contains(button)||touchExtraRow.contains(target))return target===button?target:null
    if(!target||pedals(button)!==pedals(target))return null
    return target
  }
  const layoutChanged=()=>{
    const viewport=touchViewport()
    for(const [pointer,held] of hudPresses){
      if(!hudPressMoved(held,viewport))continue
      cancelDrivePointer(pointer,held.start)
      hudPresses.delete(pointer)
    }
    if(paused&&dialog.open){
      for(const [pointer,tap] of menuTaps){
        if(!tap.viewport)continue
        if(viewportMoved(tap.viewport,viewport)){
          tap.blocked=true
          cancelDrivePointer(pointer,tap.start)
        }
      }
    }
    pauseForTouchLayout()
    const autoExtra=get('pauseTouchExtras')?.options[0]
    if(touchExtras==='auto'&&showTouchExtras()!==(touchExtraRow.style.display==='flex'))setTouchVisibility()
    else if(autoExtra){
      const label=fitsTouchExtras()?'自动（显示）':'自动（收起）'
      if(autoExtra.textContent!==label)autoExtra.textContent=label
    }
    releaseMovedKeys()
    for(const [pointer,contact] of touchContacts){
      if(!contact.touch)continue
      if(hit(contact,contact.button)!==contact.target){
        if(!pauseForTouchLayout('屏幕驾驶键的位置已改变'))clearTouchControls(pointer)
        break
      }
    }
  }
  const rotate=()=>{
    pauseForTouchLayout('屏幕方向已改变')
    releaseMovedKeys(true)
    layoutChanged()
  }
  if(window.screen?.orientation?.addEventListener)window.screen.orientation.addEventListener('change',rotate)
  else window.addEventListener('orientationchange',rotate)
  window.addEventListener('resize',layoutChanged)
  window.visualViewport?.addEventListener('resize',layoutChanged)
  window.visualViewport?.addEventListener('scroll',layoutChanged)
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(layoutChanged)
    observer.observe(get('hud'))
    observer.observe(touchRow)
    for(const button of touchButtons)observer.observe(button)
  }
  const releaseInactivePointer=event=>{
    const {pointerId,pointerType,timeStamp}=event
    if(event.buttons&1)return
    if(pointerType!=='pen'&&pointerType!=='mouse'&&!(pointerType==='touch'&&event.type==='pointermove'&&event.buttons===0))return
    if(touchContacts.has(pointerId)||!(timeStamp>=cancelledDrivePointers.get(pointerId)))return
    const fingers=resumeInputs.get(sim)?.fingers
    if(fingers?.get(pointerId)===pointerType)fingers.delete(pointerId)
  }
  window.addEventListener('pointermove',event=>{
    const {pointerId,pointerType,timeStamp}=event
    const contact=touchContacts.get(pointerId)
    if(!contact)return releaseInactivePointer(event)
    if(pointerType!==contact.pointerType||timeStamp<contact.time||contact.button.hasPointerCapture(pointerId))return
    contact.time=timeStamp
    const released=!(event.buttons&1)
    if(pauseForTouchLayout('',released?pointerId:undefined))return
    if(driving())loseDrivingContact(pointerId,contact,released)
    else clearTouchControls(pointerId)
  },true)
  const releaseContact=event=>{
    const {pointerId,timeStamp}=event
    const contact=touchContacts.get(pointerId)
    const lost=event.type==='lostpointercapture'
    if(!contact){
      if(lost)releaseInactivePointer(event)
      return
    }
    if(timeStamp<contact.time||event.pointerType&&event.pointerType!==contact.pointerType)return
    if(lost&&contact.button.hasPointerCapture(pointerId))return
    const source=event.target.closest?.('#hud .touch [data-key]')
    if(source&&source!==contact.button&&contact.button.hasPointerCapture(pointerId))return
    contact.time=timeStamp
    const released=!lost||(contact.pointerType==='pen'||contact.pointerType==='mouse')&&!(event.buttons&1)
    if(pauseForTouchLayout('',released?pointerId:undefined))return
    const interrupted=lost||event.type==='pointercancel'
    if(interrupted||!driving()||!keys.acceptsDrivingEvent(contact.start)){
      if(interrupted&&driving())loseDrivingContact(pointerId,contact,released)
      else clearTouchControls(pointerId)
      return
    }
    touchContacts.delete(pointerId)
    if(event.type==='pointermove'&&contact.button.hasPointerCapture(pointerId))contact.button.releasePointerCapture(pointerId)
    if(!contact.code){syncTouchButtons();return}
    const shift=contact.code==='TouchKeyQ'||contact.code==='TouchKeyE'
    const outside=(contact.touch||shift)&&hit(event,contact.button)!==contact.target
    keys.delete(contact.code,outside,pointerId,timeStamp)
    syncTouchButtons(outside)
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,releaseContact,true)
  function releaseKey(event,owner){
    const contact=touchContacts.get(owner)
    if(!contact||event.timeStamp<contact.start)return
    touchContacts.delete(owner)
    const moved=typeof owner==='string'&&contact.button!==document.activeElement
    const cancelled=moved||!driving()||!!touchLayoutShift(contact,touchViewport())
    keys.delete(contact.code,cancelled,owner,event.timeStamp)
    syncTouchButtons(cancelled)
  }
  for(const button of touchButtons){
    const code='Touch'+button.dataset.key
    const extra=touchExtraRow.contains(button),shift=extra&&code!=='TouchSpace'
    if(!extra&&!pedals(button))button.setAttribute('aria-label',code==='TouchKeyA'?'左转':'右转')
    if(!extra)button.setAttribute('aria-keyshortcuts',`Enter ${drivingShortcuts[code].map(key=>key.replace(/^Key/,'')).join(' ')}`)
    const available=()=>driving()&&touchVisible()&&!button.hidden&&(!extra||showTouchExtras())&&(!shift||touchCanShift())
    const press=(event,owner)=>{
      if(!available()||!keys.acceptsDrivingEvent(event.timeStamp)||touchContacts.has(owner))return
      if(typeof owner==='string')resumeInputs.get(sim)?.held.delete(owner)
      touchContacts.set(owner,{button,code,start:event.timeStamp,viewport:touchViewport(),bounds:touchLayoutBounds(button)})
      pressDrivingKey(code,owner,event.timeStamp)
      syncTouchButtons()
    }
    button.onkeydown=event=>{
      if(event.key!=='Enter'||event.isComposing||!driving())return
      event.preventDefault()
      if(event.altKey||event.ctrlKey||event.metaKey)return
      event.stopPropagation()
      if(!event.repeat&&document.activeElement===button)press(event,touchEnterCode(event))
    }
    button.onblur=()=>{
      for(const [owner,contact] of touchContacts){
        if(typeof owner==='string'&&contact.button===button)clearTouchControls(owner)
      }
    }
    button.onclick=event=>{
      if(event.detail!==0||event.pointerType||keys.has(code))return
      press(event,button)
      releaseKey(event,button)
    }
    button.oncontextmenu=event=>{
      if(!driving())return
      for(const [owner,contact] of touchContacts){
        if(contact.button!==button&&contact.code!==code)continue
        const keyboardHeld=typeof owner==='string'&&contact.button===button&&document.activeElement===button
        if(event.pointerType&&event.pointerType!==contact.pointerType&&!keyboardHeld)continue
        if(!contact.touch&&!keyboardHeld&&!(contact.pointerType==='mouse'&&(event.buttons&1)))continue
        event.preventDefault()
        return
      }
    }
    const beginContact=event=>{
      const {pointerId,timeStamp}=event
      const previous=touchContacts.get(pointerId)
      if(previous&&timeStamp<=previous.time)return
      if(timeStamp<=cancelledDrivePointers.get(pointerId)||!driving()||event.button!==0||!keys.acceptsDrivingEvent(timeStamp))return
      if(pauseForTouchLayout()){
        if(event.cancelable)event.preventDefault()
        cancelDrivePointer(pointerId,timeStamp)
        resumeInputs.get(sim)?.fingers.set(pointerId,event.pointerType)
        return
      }
      if(!available())return
      if(previous)clearTouchControls(pointerId)
      if(hit(event,button)!==button){
        event.preventDefault()
        cancelDrivePointer(pointerId,timeStamp)
        return
      }
      cancelledTouchLayout=null
      try{button.setPointerCapture(pointerId)}catch{return}
      if(!button.hasPointerCapture(pointerId))return
      cancelledDrivePointers.delete(pointerId)
      if(event.type==='pointermove'){
        const fingers=resumeInputs.get(sim)?.fingers
        if(fingers?.get(pointerId)===event.pointerType)fingers.delete(pointerId)
      }
      if(event.cancelable&&(touchContacts.has('Enter')||touchContacts.has('NumpadEnter')))event.preventDefault()
      const touch=event.pointerType==='touch'||event.pointerType==='pen'
      const viewport=touchViewport(),bounds=touchLayoutBounds(button)
      touchContacts.set(pointerId,{button,target:button,code,touch,pointerType:event.pointerType,start:timeStamp,time:timeStamp,clientX:event.clientX,clientY:event.clientY,viewport,bounds})
      pressDrivingKey(code,pointerId,timeStamp)
      syncTouchButtons()
    }
    button.onpointerdown=beginContact
    button.onpointermove=event=>{
      const {pointerId,timeStamp}=event
      const contact=touchContacts.get(pointerId)
      const primaryChange=(event.pointerType==='mouse'||event.pointerType==='pen')&&event.button===0
      if(!contact&&primaryChange&&(event.buttons&1)&&(event.buttons&~1)){
        beginContact(event)
        return
      }
      if(contact?.button!==button||timeStamp<contact.time||event.pointerType!==contact.pointerType)return
      if(primaryChange&&!(event.buttons&1)&&activeDrivingContact(pointerId,contact)){
        releaseContact(event)
        return
      }
      const since=contact.time
      contact.time=timeStamp
      if(pauseForTouchLayout('',event.buttons&1?undefined:pointerId))return
      if(!driving()){
        clearTouchControls(pointerId)
        return
      }
      if(!activeDrivingContact(pointerId,contact)||!(event.buttons&1)){
        loseDrivingContact(pointerId,contact,!(event.buttons&1))
        return
      }
      contact.clientX=event.clientX
      contact.clientY=event.clientY
      if(!contact.touch&&!shift)return
      const history=event.getCoalescedEvents?.()
      if(contact.touch&&history?.some(sample=>sample.timeStamp>since&&sample.timeStamp<=timeStamp&&sample.buttons!==undefined&&!(sample.buttons&1))){
        loseDrivingContact(pointerId,contact,false)
        return
      }
      const target=hit(event,button)
      if(shift&&target!==button){clearTouchControls(pointerId);return}
      let entered=timeStamp,exited
      if(target&&history?.length){
        const bounds=target.getBoundingClientRect()
        for(const sample of history){
          if(sample.timeStamp<=since||sample.timeStamp>timeStamp)continue
          if(sample.clientX<bounds.left||sample.clientX>=bounds.right||sample.clientY<bounds.top||sample.clientY>=bounds.bottom){
            exited??=sample.timeStamp
            entered=timeStamp
          }else entered=Math.min(entered,sample.timeStamp)
        }
      }
      if(target===contact.target){
        if(exited===undefined)return
        if(shift){clearTouchControls(pointerId);return}
        keys.delete(contact.code,true,pointerId,exited)
        keys.add(contact.code,pointerId,entered)
        const group=touchGroups.find(group=>group.codes.includes(contact.code))
        if(group?.active===contact.code&&group.owners===1){
          group.started=performance.now()
          group.sampled=false
          group.bothUntil=0
          touchHandover(group,'恢复',group.started)
        }
        return
      }
      const next=target?'Touch'+target.dataset.key:null
      if(next)keys.add(next,pointerId,entered)
      else keys.delete(contact.code,true,pointerId,timeStamp)
      contact.target=target
      contact.targetBounds=target&&target!==button?touchLayoutBounds(target):null
      contact.code=next
      syncTouchButtons()
    }
  }
}
let cabin,reflections,damageModel,particles,probe
const savedSettings=read('settings',null)
const settings={adaptive:true,race:!savedSettings,raceOptics:!savedSettings&&!touchScreen.matches?{mode:(navigator.hardwareConcurrency||0)>=8&&((navigator as Navigator & {deviceMemory?:number}).deviceMemory??4)>=8?'realism':'natural'}:undefined,stability:true,line:true,wet:false,sound:true,spotterAudio:false,cam:0,heat:false,damage:true,wear:true,fuelSimulation:false,startFuelPercent:100,engineThermalSimulation:false,reflections:true,bodyShade:true,measured:false,screenHeight:34,eyeDistance:65,fastReflections:false,photoTrace:false,...savedSettings}
// Older profiles can omit individual options or store the select's string
// value. Preserve an explicit automatic resolution (0) and custom quality.
const savedNumber=value=>typeof value==='string'&&value.trim()?Number(value):value
const resolutionPreset=savedNumber(settings.resolution),qualityPreset=savedNumber(settings.quality)
settings.resolution=[0,1920,2560,3840].includes(resolutionPreset)?resolutionPreset:0
settings.quality=Number.isFinite(qualityPreset)&&qualityPreset>0?qualityPreset:touchScreen.matches?1.35:2
settings.assist=[true,1,'true','1'].includes(settings.assist)
settings.fuelSimulation=[true,1,'true','1'].includes(settings.fuelSimulation)
settings.raceWind=normalizeRaceWind(settings.raceWind)
settings.startFuelPercent=startingPercent(settings.startFuelPercent)
settings.spotterAudio=[true,1,'true','1'].includes(settings.spotterAudio)
settings.engineThermalSimulation=[true,1,'true','1'].includes(settings.engineThermalSimulation)
for(const key of Object.keys(raceTuningLimits)){
  const n=clampRaceTuningValue(key,settings[key])
  settings[key]=key==='abs'?!!n:n
}
let gridStart:GridStart|null=null
const cameraChoices=['追尾视角','驾驶舱','高位视角','引擎盖视角','前保险杠视角','车顶转播视角']
function cameraCount(){return hasOnboardCamera(car)?cameraChoices.length:onboardIndex}
if(!Number.isInteger(settings.cam)||settings.cam<0||settings.cam>=cameraChoices.length)settings.cam=0
prewarmSky(settings.wet)
const planView=new T.OrthographicCamera(-1,1,1,-1,0.01,100)
let inspecting=false,orthographic=false,photographing=false
let graphicsLost=false
let seat,adjusting=false,pauseScroll=0,seatEntryCamera=1
let seatComparison=null
let drivingFocus=null
let adjustmentInterrupted=false
let seatPending=false
let updateStoredSeat=null
const temporarySeats=new WeakMap()
function showSeatSaveStatus(message=''){
  const retry=get('seatRetry')
  if(!retry)return
  const temporary=temporarySeats.has(car)
  const canRetry=temporary&&identifiableCar(car)
  const conflict=vehicleDrafts.seat.get(car)?.conflict
  if(conflict)message='本机坐姿已变化。当前坐姿仅在本页暂存，可载入本机坐姿或确认覆盖。'
  if(!message&&temporary)message=canRetry?'浏览器未能保存坐姿。本次游戏换车后仍会保留，刷新页面会丢失。':'无法唯一识别车型，坐姿仅在本页暂存。'
  text('seatStorage',message)
  text('seatDone',temporary?'仅本次使用':'完成')
  const done=get('seatDone')
  retry.setAttribute('aria-describedby','seatStorage')
  done.setAttribute('aria-describedby','seatStorage')
  if(document.activeElement===retry&&(!canRetry||conflict&&retry.dataset.conflict!==conflict)){
    if(pausePadFocus?.field===retry)clearPausePadFocus()
    restoreMenuField(canRetry?get('lift'):done)
  }
  retry.hidden=!canRetry
  retry.dataset.conflict=conflict??''
  retry.textContent=conflict?'用当前坐姿覆盖本机':'重试保存'
}
function commitSeat(overwrite=false){
  if(!seatPending)return
  const retry=temporarySeats.has(car)
  const saved=saveVehiclePreference('seat',car,seat,overwrite===true)
  if(saved)temporarySeats.delete(car)
  else temporarySeats.set(car,{...seat})
  seatPending=false
  showSeatSaveStatus(saved&&retry?'已保存这辆车的坐姿。':'')
  updateStoredSeat?.()
}
const seatAxes=[
  {axis:'lift',label:'座椅高度',min:-4,max:9,step:1,unit:'cm',less:'降低',more:'升高'},
  {axis:'reach',label:'座椅前后',min:-6,max:12,step:1,unit:'cm',less:'前移',more:'后移'},
  {axis:'tilt',label:'视线俯仰',min:-5,max:5,step:0.5,unit:'°',less:'下俯',more:'上仰'}
]
function seatValue(value,{min,max,step}){
  const number=Number(value)
  return Number.isFinite(number)?Math.round(clamp(number,min,max)/step)*step:0
}
function seatDescription({unit,less,more},value){
  if(!value)return '默认位置'
  return `${value<0?less:more} ${Math.abs(value)} ${unit==='cm'?'厘米':'度'}`
}
function describeSeat(button){
  const changes=seatAxes.filter(({axis})=>seat[axis]).map(field=>field.label+seatDescription(field,seat[field.axis]))
  const summary=(changes.length?changes.join('，'):'当前使用默认坐姿')+(temporarySeats.has(car)?'。'+seatDraftNotice():'')
  button.title=summary
  button.setAttribute('aria-description',summary)
}
function seatDraftNotice(){
  if(!temporarySeats.has(car))return ''
  if(!identifiableCar(car))return '无法唯一识别车型，坐姿仅本页暂存。'
  return vehicleDrafts.seat.get(car)?.conflict?'本机坐姿已变化，本页坐姿仅暂存。可在暂停菜单调整坐姿时选择载入或覆盖。':'坐姿仅本页暂存。可在暂停菜单调整坐姿时重试保存。'
}
function updateGarageSeat(){
  const status=get('garageSeatStatus')
  if(!status)return
  const message=seatDraftNotice()
  status.hidden=!message
  status.textContent=message
}
function displaySignal(signal,wrongWay=false,finalLap=false){
  const panel=get('signal')
  const status=get('signalAnnouncement')
  const {label,announcement}=trackSignalMessages(sim,signal,wrongWay,finalLap)
  if(panel.dataset.flag!==signal)panel.dataset.flag=signal
  if(panel.textContent!==label)panel.textContent=label
  if(status.textContent!==announcement)status.textContent=announcement
}
let wingView=false,wingPosition=0,wingTarget=0
const fidelity=car=>hasSpecialBody(car.id)?'专属曲面拟合':[1,2,4].includes(car.id)?'现代方程式共用车身':car.type==='X'?'原创概念车':'同级参数车身'
const store=()=>save('settings',settings)
const savedTrack=read('track',3)
const restoredTrack=typeof savedTrack==='number'?tracks[savedTrack]:trackById(savedTrack)
const legacyCarKeys=[
  'Apex|VOLT R','Red Bull|RB19','Ferrari|SF-24','McLaren|MP4/4','Mercedes-AMG|W11','Lotus|Type 79','Ferrari|499P','Porsche|963','Toyota|GR010 Hybrid','Peugeot|9X8',
  'Audi|R18 e-tron','Mazda|787B','Porsche|917 K','Ford|GT40 Mk II','Ferrari|330 P4','Porsche|911 GT3 R','Mercedes-AMG|GT3 Evo','BMW|M4 GT3','Ferrari|296 GT3','Lamborghini|Huracán GT3',
  'Nissan|GT-R GT3','Chevrolet|Corvette Z06 GT3','Ford|Mustang GT3','Aston Martin|Valkyrie','Mercedes-AMG|ONE','McLaren|Senna','Koenigsegg|Jesko Absolut','Bugatti|Chiron Super Sport','Ferrari|LaFerrari','Porsche|918 Spyder',
  'Pagani|Huayra BC','McLaren|F1','Rimac|Nevera','Porsche|911 GT3 RS','Ferrari|458 Italia','Lamborghini|Revuelto','Nissan|GT-R Nismo','Toyota|GR Supra','Honda|NSX-R','Mazda|MX-5',
  'Toyota|GR Yaris Rally1','Subaru|Impreza WRC','Audi|Quattro S1','Lancia|Delta Integrale','BMW|M3 Competition','Audi|RS 6 Avant','Cadillac|CT5-V Blackwing','Xiaomi|SU7 Ultra','Porsche|Taycan Turbo GT','Tesla|Model S Plaid',
  'NIO|EP9','Hyundai|IONIQ 5 N','Lamborghini|Urus','Porsche|Cayenne Turbo GT','Range Rover|Sport SV','Honda|Civic Type R','Volkswagen|Golf GTI','MINI|Cooper S','Honda|Fit','Toyota|Corolla','Porsche|911 GT3 Touring','Porsche|911 GT3 PDK'
]
const legacyCarIds=new Map(legacyCarKeys.map((key,index)=>[key,index]))
const garageBrandNames={
  'Red Bull':'红牛',Ferrari:'法拉利',McLaren:'迈凯伦','Mercedes-AMG':'梅赛德斯奔驰AMG',Lotus:'路特斯',Porsche:'保时捷',Toyota:'丰田',Peugeot:'标致',
  Audi:'奥迪',Mazda:'马自达',Ford:'福特',BMW:'宝马',Lamborghini:'兰博基尼',Nissan:'日产',Chevrolet:'雪佛兰','Aston Martin':'阿斯顿马丁',
  Koenigsegg:'科尼赛克',Bugatti:'布加迪',Pagani:'帕加尼',Rimac:'里马克',Honda:'本田',Subaru:'斯巴鲁',Lancia:'蓝旗亚',Cadillac:'凯迪拉克',
  Xiaomi:'小米',Tesla:'特斯拉',NIO:'蔚来',Hyundai:'现代','Range Rover':'路虎揽胜',Volkswagen:'大众',MINI:'迷你'
}
const carKeys=new Map(),carsByIdentity=new Map(),modelCounts=new Map()
const modelKey=vehicle=>`${vehicle.brand}|${vehicle.name}`
for(const vehicle of cars){
  const model=modelKey(vehicle)
  modelCounts.set(model,(modelCounts.get(model)??0)+1)
}
for(const vehicle of cars){
  const model=modelKey(vehicle)
  const duplicate=modelCounts.get(model)>1
  const key=duplicate?[model,vehicle.type,vehicle.drive,vehicle.hp,vehicle.mass,vehicle.cyl,vehicle.rpm].join('|'):model
  carKeys.set(vehicle,key)
  carsByIdentity.set(key,carsByIdentity.has(key)?null:vehicle)
}
const carIdentity=vehicle=>carKeys.get(vehicle)
function resolveSavedCar(value){
  return carsByIdentity.get(Number.isInteger(value)?legacyCarKeys[value]:value)
}
function identifiableCar(item){
  return resolveSavedCar(carIdentity(item))===item
}
const lastVehiclePreferences={seat:new WeakMap(),color:new WeakMap()}
function readVehiclePreference(field,item,fallback,unavailable){
  if(!identifiableCar(item))return unavailable===undefined?fallback:unavailable
  const identity=carIdentity(item)
  let stored=read(`${field}.${identity}`,null,unavailableCarPreference)
  const legacyId=legacyCarIds.get(identity)
  if(stored===null&&legacyId!==undefined)stored=read(`${field}.${legacyId}`,null,unavailableCarPreference)
  const cache=lastVehiclePreferences[field]
  if(stored===unavailableCarPreference)return unavailable===undefined?cache.get(item)??fallback:unavailable
  cache.set(item,stored??fallback)
  return stored??fallback
}
const vehicleDrafts={seat:new WeakMap(),color:new WeakMap()}
function preferenceSnapshot(field,item,value){
  if(value===null)return null
  if(field==='seat')return JSON.stringify(seatPosition(value))
  return typeof value==='string'&&paintPalette(item).has(value.toLowerCase())?value.toLowerCase():item.color.toLowerCase()
}
function saveVehiclePreference(field,item,value,overwrite=false,displayed=null){
  if(!identifiableCar(item))return false
  const drafts=vehicleDrafts[field]
  const fallback=field==='seat'?{}:item.color
  const latest=preferenceSnapshot(field,item,readVehiclePreference(field,item,fallback,null))
  const draft=drafts.get(item)??{baseline:displayed??latest??preferenceSnapshot(field,item,lastVehiclePreferences[field].get(item)??null),conflict:null}
  drafts.set(item,draft)
  if(latest===null){
    draft.conflict=null
    return false
  }
  if(latest===preferenceSnapshot(field,item,value)){
    drafts.delete(item)
    return true
  }
  if(latest!==draft.baseline&&(!overwrite||draft.conflict!==latest)){
    draft.conflict=latest
    return false
  }
  draft.conflict=null
  if(!save(`${field}.${carIdentity(item)}`,value))return false
  drafts.delete(item)
  lastVehiclePreferences[field].set(item,field==='seat'?{...value}:value)
  return true
}
function reconcileVehicleDraft(field,item,pending){
  const draft=vehicleDrafts[field].get(item)
  const stored=readVehiclePreference(field,item,field==='seat'?{}:item.color,null)
  const latest=preferenceSnapshot(field,item,stored)
  if(latest!==null&&latest===preferenceSnapshot(field,item,pending.get(item))){
    pending.delete(item)
    vehicleDrafts[field].delete(item)
  }else if(draft)draft.conflict=latest===draft.baseline?null:latest
  return latest
}
function normalizeDrivenCar(value){
  if(typeof value==='string'&&value.trim())return value
  if(Number.isInteger(value)&&value>=0)return legacyCarKeys[value]??value
  return null
}
const unavailableCarPreference=Symbol('unavailable car preference')
const savedCarPreference=read('car',null,unavailableCarPreference)
const restoredCar=resolveSavedCar(savedCarPreference)
function selectionStatus(preference){
  if(preference===unavailableCarPreference)return 'unavailable'
  if(preference!==null&&!resolveSavedCar(preference))return 'unresolved'
  return 'ready'
}
let carPreferenceStatus=selectionStatus(savedCarPreference)
let changedCarPreference=null
let pendingCarBaseline=null
let lastCarPreference=savedCarPreference
let renderer,car=restoredCar||resolveSavedCar(33)||cars[0],track=restoredTrack||tracks[3],unsavedTrackSelection=false
const orbitPointers=new Map()
let photoPreviewHeld=false,photoPreviewTimer=null
let photoToolbarFocus=null
function previewPhoto(duration){
  clearTimeout(photoPreviewTimer)
  photoPreviewHeld=true
  hidePhotoControls()
  get('photoGrid').style.visibility='hidden'
  if(duration)photoPreviewTimer=setTimeout(showPhotoControls,duration)
}
function hidePhotoControls(){
  const toolbar=get('photo')
  if(!toolbar.inert&&toolbar.contains(document.activeElement))photoToolbarFocus=document.activeElement
  toolbar.inert=true
  toolbar.style.opacity='0'
  toolbar.style.pointerEvents='none'
}
function restorePhotoFocus(){
  if(!photographing||!document.hasFocus())return
  const target=photoToolbarFocus
  if(target?.isConnected&&!target.hidden&&!target.disabled){
    photoToolbarFocus=null
    target.focus({preventScroll:true})
  }else if(!get('photo').contains(document.activeElement)){
    photoToolbarFocus=null
    get('photoExit').focus({preventScroll:true})
  }
}
function showPhotoControls(){
  clearTimeout(photoPreviewTimer)
  photoPreviewTimer=null
  photoPreviewHeld=false
  get('photoGrid')?.style.removeProperty('visibility')
  const toolbar=get('photo')
  toolbar.inert=false
  toolbar.style.removeProperty('opacity')
  toolbar.style.removeProperty('pointer-events')
  restorePhotoFocus()
}
function cancelOrbitDrag(){
  for(const pointerId of orbitPointers.keys()){
    if(canvas.hasPointerCapture(pointerId))canvas.releasePointerCapture(pointerId)
  }
  orbitPointers.clear()
  showPhotoControls()
}
let rig,sim,scene,opponents=[],best=0,bestUnavailable=false,paused=false,loading=false,dirty=true,angle=-0.94,elevation=0.23,zoom=1,lag=0,alertUntil=0,cameraYaw=0,disconnected=false
let cabinLookYaw=0,cabinLookPitch=0
const pendingLaps=new Map()
const unreadableLap=Symbol('unreadableLap')
let lapKey=null
reducedMotion?.addEventListener?.('change',()=>{dirty=true})
const text=(id,value)=>{
  const node=get(id)
  if(node.textContent!==String(value))node.textContent=value
}
const click=(id,handler)=>get(id).onclick=handler
const recordKey=(selectedTrack=track,selectedCar=car)=>[selectedTrack.recordId??selectedTrack.id,selectedCar.id,+settings.wet,+settings.assist,+settings.stability,+settings.race,+settings.damage,+settings.wear,...(selectedCar.cyl&&settings.fuelSimulation?['fuel']:[]),...(selectedCar.cyl&&settings.engineThermalSimulation?['engineThermal']:[]),...raceWindRecordParts(settings)].join('.')
function showRaceBest(){
  text('best',format(best))
  const pending=pendingLaps.has(lapKey)
  get('best').previousElementSibling.textContent=bestUnavailable?pending?'本页最佳 · 暂存（旧纪录不可读）':'个人最佳 · 暂不可读':pending?'最佳 · 暂存':'最佳单圈'
}
function updateRaceBest(seconds){
  const {lap,unavailable}=knownLap(lapKey)
  bestUnavailable=unavailable
  if(lap!==null&&(!best||lap<best))best=lap
  const improved=seconds>0&&(!best||seconds<best)
  if(improved)best=seconds
  if(improved||pendingLaps.has(lapKey)){
    if(!unavailable&&save(lapKey,best))pendingLaps.delete(lapKey)
    else pendingLaps.set(lapKey,best)
  }
  showRaceBest()
  return improved&&!unavailable
}
const garagePositions=new WeakMap(),temporaryPaint=new WeakMap()
function paintPalette(item){
  const factory=item.color.toLowerCase()
  const palette=new Map([[factory,'原厂'],['#1646e5','蓝色'],['#ffc127','金黄'],item===resolveSavedCar(33)?['#e51322','红色']:['#e9edf2','银白'],['#414854','灰色'],['#161821','黑色']])
  palette.set(factory,'原厂')
  return palette
}
function carPaint(item,retainOnFailure=false){
  const factory=item.color.toLowerCase(),palette=paintPalette(item)
  const stored=temporaryPaint.get(item)??readVehiclePreference('color',item,factory,null)
  if(stored===null&&retainOnFailure)return null
  const saved=stored??lastVehiclePreferences.color.get(item)??factory
  const color=typeof saved==='string'&&palette.has(saved.toLowerCase())?saved.toLowerCase():factory
  return {palette,color,name:palette.get(color),custom:color!==factory,unreadable:stored===null&&identifiableCar(item)}
}
function updatePaintLabel(retrying=false){
  const selected=get('swatches').querySelector('[aria-pressed="true"]')
  const status=temporaryPaint.has(car)?' · 本页暂存':''
  const canRetry=!!status&&identifiableCar(car)
  const conflict=vehicleDrafts.color.get(car)?.conflict
  get('swatches').setAttribute('aria-label',`车漆，当前${selected.dataset.name}${status}，方向键换色，Home 恢复原厂`)
  const pending=get('paintPending')
  if(pending){
    pending.hidden=!status&&!retrying
    let notice=retrying?'已保存当前车漆。':''
    if(status)notice='无法唯一识别车型，车漆仅在本页暂存。'
    if(canRetry)notice=retrying?'重试失败，车漆仍仅本页暂存':'车漆仅本页暂存，再选可重试保存'
    if(conflict)notice=`本机车漆已改为 ${conflict}，本页暂存未覆盖它。进入车辆细看可选择覆盖或载入。`
    text('paintPending',notice)
    for(const swatch of get('swatches').children){
      if(swatch===selected&&!pending.hidden)swatch.setAttribute('aria-describedby',pending.id)
      else swatch.removeAttribute('aria-describedby')
    }
  }
  const button=get('viewerPaint')
  if(button){
    const retry=get('retryPaint')
    button.textContent=`车漆 · ${selected.dataset.name}${status}`
    button.title=`${selected.title}${status}，按 P 换色，Shift + P 上一色`
    if(status)get('leave').setAttribute('aria-description',conflict?'本机车漆已变化，可选择载入或覆盖。本页暂存将在刷新或关闭页面后丢失。':canRetry?'车漆仍在本页暂存，刷新或关闭页面会丢失。可先重试保存车漆。':'无法唯一识别车型，刷新或关闭页面会丢失车漆。')
    else get('leave').removeAttribute('aria-description')
    if(document.activeElement===retry&&(!canRetry||conflict&&retry.dataset.conflict!==conflict))button.focus({preventScroll:true})
    retry.hidden=!canRetry
    retry.dataset.conflict=conflict??''
    text('retryPaint',conflict?`用${selected.dataset.name}覆盖本机${paintPalette(car).get(conflict)}`:status&&retrying?'车漆未保存，再次重试':'重试保存车漆')
    const load=get('loadPaint')
    if(load){
      if(document.activeElement===load&&(!conflict||load.dataset.conflict!==conflict))button.focus({preventScroll:true})
      load.dataset.conflict=conflict??''
      load.hidden=!conflict
      if(conflict)load.textContent=`载入本机车漆 · ${paintPalette(car).get(conflict)}`
    }
    if(inspecting&&document.activeElement===button)button.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  nextOrbitHint=0
}
function cyclePaint(step){
  const colors=[...get('swatches').children]
  const active=colors.findIndex(button=>button.getAttribute('aria-pressed')==='true')
  colors[wrap(active+step,colors.length)].click()
}
let paintPressSession=0
function cancelPaintPress(){paintPressSession++}
window.addEventListener('blur',cancelPaintPress)
document.addEventListener('visibilitychange',cancelPaintPress)
function paintPressState(){
  const color=get('swatches').querySelector('[aria-pressed="true"]')?.dataset.color
  return {session:paintPressSession,item:car,color,draft:temporaryPaint.get(car),conflict:vehicleDrafts.color.get(car)?.conflict}
}
function samePaintPress(original){
  if(original.session!==paintPressSession)return false
  const current=paintPressState()
  return original.item===current.item&&original.color===current.color&&original.draft===current.draft&&original.conflict===current.conflict
}
function guardPaintPress(button){
  let pointer=null,keyboard=null
  button.onpointerdown=event=>{
    if(event.isPrimary&&event.button===0)pointer={...paintPressState(),id:event.pointerId,started:event.timeStamp}
  }
  button.onpointercancel=event=>{if(pointer?.id===event.pointerId&&event.timeStamp>=pointer.started)pointer=null}
  button.addEventListener('keydown',event=>{
    if(event.key!=='Enter'&&event.key!==' ')return
    if(event.repeat){event.preventDefault();return}
    keyboard=paintPressState()
  })
  button.addEventListener('click',event=>{
    if(!event.isTrusted)return
    const pointing=!!event.pointerType||event.detail>0
    const original=pointing?pointer:keyboard
    if(pointing){
      if(!pointer||event.timeStamp<pointer.started||event.pointerType&&event.pointerId!==pointer.id){event.stopImmediatePropagation();return}
      pointer=null
    }else keyboard=null
    if(original&&!samePaintPress(original))event.stopImmediatePropagation()
  },true)
}
function markPaint(swatches,button){
  cancelPaintPress()
  for(const other of swatches.children){
    other.setAttribute('aria-pressed',other===button)
    other.tabIndex=other===button?0:-1
  }
  if(swatches.contains(document.activeElement))button.focus({preventScroll:true})
}
function syncGaragePreference(field){
  if(!rig||sim||loading||graphicsLost)return
  if(field==='seat'&&!temporarySeats.has(car)&&!seatPending){
    const position=readVehiclePreference('seat',car,{},null)
    if(position!==null)seat=seatPosition(position)
  }
  if(field!=='color'||temporaryPaint.has(car))return
  const paint=carPaint(car,true)
  if(paint)applyGaragePaint(paint.color)
}
function applyGaragePaint(color){
  const swatches=get('swatches')
  const button=Array.from(swatches.children).find(option=>option.dataset.color===color)
  if(!button||button.getAttribute('aria-pressed')==='true')return
  markPaint(swatches,button)
  rig.paint(color)
  updatePaintLabel()
  dirty=true
}
function preferenceChanged(key,field,item){
  if(key===null)return true
  const identity=carIdentity(item)
  if(key.endsWith(`.${field}.${identity}`))return true
  const index=legacyCarIds.get(identity)
  return index!==undefined&&key.endsWith(`.${field}.${index}`)
}
function refreshVehiclePreferences(key){
  for(const field of ['seat','color']){
    if(key!==null&&!key.includes(`.${field}.`))continue
    const pending=field==='seat'?temporarySeats:temporaryPaint
    for(const item of cars){
      if(!pending.has(item)||!preferenceChanged(key,field,item))continue
      reconcileVehicleDraft(field,item,pending)
      if(field==='seat')garagePicker?.updateSeat?.(item)
      if(item!==car)continue
      if(field==='color')updatePaintLabel()
      else if(adjusting)showSeatSaveStatus(pending.has(item)?'':'本机已保存相同的坐姿。')
      else if(sim&&get('seat'))describeSeat(get('seat'))
      else updateGarageSeat()
    }
    if(!preferenceChanged(key,field,car))continue
    syncGaragePreference(field)
    if(field==='seat')updateStoredSeat?.()
  }
}
window.addEventListener('storage',event=>refreshVehiclePreferences(event.key))
window.addEventListener('pageshow',event=>{
  if(!event.persisted||!rig)return
  refreshVehiclePreferences(null)
  const selection=read('car',null,unavailableCarPreference)
  if(selection!==lastCarPreference)receiveCarSelection(selection)
})
function seatPosition(position){
  return Object.fromEntries(seatAxes.map(field=>[field.axis,seatValue(position?.[field.axis],field)]))
}
function updateCarSelection(persist,baseline=undefined){
  if(persist){
    const key=carIdentity(car)
    const previous=baseline===undefined?read('car',null,unavailableCarPreference):baseline
    carPreferenceStatus=!identifiableCar(car)?'unresolved':save('car',key)?'ready':'pending'
    pendingCarBaseline=carPreferenceStatus==='pending'?previous:null
    lastCarPreference=carPreferenceStatus==='ready'?key:previous
    changedCarPreference=null
  }
  const number=cars.indexOf(car)+1
  text('carCount',`${String(number).padStart(2,'0')} / ${cars.length}`)
  const notice=carPreferenceNotice()
  get('pickCar').title=notice
  get('pickCar').setAttribute('aria-label',`选择车辆，当前 ${car.brand} ${car.name}，第 ${number} 辆，共 ${cars.length} 辆${notice?'，'+notice:''}`)
  garagePicker?.updateStoredCar?.(notice)
}
function receiveCarSelection(preference){
  if(preference===unavailableCarPreference)return
  lastCarPreference=preference
  const stored=resolveSavedCar(preference)
  if(carPreferenceStatus==='pending'&&stored!==car&&preference===pendingCarBaseline)return
  carPreferenceStatus=selectionStatus(preference)
  if(carPreferenceStatus==='ready'&&stored!==car)carPreferenceStatus=stored?'changed':'cleared'
  pendingCarBaseline=null
  changedCarPreference=stored
  updateCarSelection(false)
}
window.addEventListener('storage',event=>{
  if(event.key!==null&&!event.key.endsWith('.car'))return
  const selection=read('car',null,unavailableCarPreference)
  if(selection!==lastCarPreference)receiveCarSelection(selection)
})
function carPreferenceNotice(){
  if(carPreferenceStatus==='unresolved')return '本机存档无法匹配唯一车型，已保留原存档。选择车辆可更新存档。'
  if(carPreferenceStatus==='cleared')return '其他页面已清除选车存档。本页仍使用当前车辆，选定车辆可保存。'
  if(carPreferenceStatus==='changed'){
    const number=cars.indexOf(changedCarPreference)+1
    return `其他页面已选择 ${changedCarPreference.brand} ${changedCarPreference.name}，搜索 #${number} 可找到它。本页仍使用当前车辆，重新选定可更新存档。`
  }
  if(carPreferenceStatus==='unavailable')return '无法读取本机选车存档，暂用默认车辆。再次打开选车可重读，选定车辆会更新存档。'
  if(carPreferenceStatus==='pending')return '当前车辆仅在本页生效，再次打开选车可重试保存。'
  return ''
}
function retryCarPreference(){
  if(carPreferenceStatus!=='pending'&&carPreferenceStatus!=='unavailable')return
  const preference=read('car',null,unavailableCarPreference)
  if(preference===unavailableCarPreference)return
  if(carPreferenceStatus==='pending'){
    if(resolveSavedCar(preference)===car||preference!==pendingCarBaseline)return receiveCarSelection(preference)
    return updateCarSelection(true,preference)
  }
  carPreferenceStatus=selectionStatus(preference)
  lastCarPreference=preference
  const previous=resolveSavedCar(preference)
  if(previous&&previous!==car)showCar(cars.indexOf(previous),Number.isInteger(preference))
  else updateCarSelection(!!previous&&Number.isInteger(preference))
}
let bodyLighting
const graphicsQuery=new URLSearchParams(location.search)
const gpuMode=graphicsQuery.get('webgpu')
const rendererOverride=graphicsQuery.get('renderer')
const rendererPreview=rendererOverride==='webgl2'||rendererOverride==='webgpu'
const autoRenderer=gpuMode!=='0'&&navigator.gpu?'webgpu':'webgl2'
const preferredRenderer=settings.renderer==='webgpu'||settings.renderer==='webgl2'?settings.renderer:'auto'
const requestedRenderer=rendererPreview?rendererOverride:preferredRenderer==='auto'?autoRenderer:preferredRenderer
const hd=delivery(()=>{dirty=true})
const adaptive=new RaceQuality(settings,hd,()=>{
  if(!graphicsLost)resizeDrawingBuffer(Math.max(1,innerWidth),Math.max(1,innerHeight))
  canvas.dataset.scale=String(adaptive.pixel)
})
const computeOptions={allowFallback:gpuMode==='1'}
const gpuDevice=gpuMode==='0'?null:createWebGPUDevice(computeOptions)
const nativeCompute=gpuMode==='0'?null:rendererComputeDevice(()=>renderer,computeOptions)
function warmBodyDevice(manager){
  if(settings.bodyShade&&typeof Worker!=='undefined')manager?.acquire().then(warmBodyGPU)
}
window.addEventListener('pagehide',event=>{
  if(event.persisted)return
  photoTrace(false)
  studioEnvironment?.dispose()
  prewarmCanopy(null)
  prewarmSurvey(null)
  prewarmPavementHistory(null)
  bodyLighting?.dispose()
  hd.clear()
  gpuDevice?.dispose()
  if(renderer?.isWebGPURenderer)renderer.dispose()
})
function syncBodyLighting(){
  bodyLighting.enable(settings.bodyShade,settings.quality>=2)
  canvas.dataset.aoBackend=bodyLighting.backend
}
function showCar(index,persistPreference=true){
  if(orbitPointers.size)cancelOrbitDrag()
  const swatches=get('swatches'),hadPaintFocus=swatches.contains(document.activeElement)
  const previous=inspecting&&get('viewer').querySelector('[data-angle].active')?.dataset.angle
  const hadWingFocus=inspecting&&(document.activeElement===get('wing')||get('aeroModes').contains(document.activeElement))
  if(rig&&!inspecting)garagePositions.set(car,{angle,elevation,zoom})
  bodyLighting?.dispose()
  if(rig){
    hd.clear(true)
    if(renderer.isWebGPURenderer)renderer.releaseScene(rig.root)
    dispose(rig.root)
  }
  car=cars[wrap(index,cars.length)]
  const position=temporarySeats.get(car)??readVehiclePreference('seat',car,{})
  seat=seatPosition(position)
  updateGarageSeat()
  const {color,palette}=carPaint(car)
  const savedView=garagePositions.get(car)
  rig=vehicle(car,color);studio.add(rig.root)
  hd.sync({carId:car.id,body:rig.body,renderer})
  bodyLighting=bodyOcclusion(rig.body,()=>{
    canvas.dataset.aoBackend=bodyLighting.backend
    dirty=true
  },settings.quality>=2,renderer.isWebGPURenderer?nativeCompute:gpuDevice)
  syncBodyLighting()
  angle=savedView?.angle??-0.94;elevation=savedView?.elevation??0.23;zoom=savedView?.zoom??1;dirty=true
  const {flap,formulaWing}=rig.body.userData
  get('wing').hidden=!(flap||formulaWing)
  get('aeroModes').querySelector('[data-trim="-1"]').hidden=!flap
  if(inspecting){
    const keepWing=previous==='wing'&&!get('wing').hidden
    preset(keepWing?'wing':previous&&previous!=='wing'?previous:'-0.94')
    if(hadWingFocus)get('viewer').querySelector('[data-angle].active').focus()
  }
  text('maker',car.brand);text('kind',hasSpecialBody(car.id)?'专属车身':car.category);text('model',car.name);text('hp',car.hp);text('mass',car.mass);text('drive',car.drive)
  updateCarSelection(persistPreference)
  text('detail',`${fidelity(car)} · ${rig.triangles.toLocaleString()} 三角面`)
  text('inspectTitle',`${car.brand} ${car.name}`)
  text('measure',`${fidelity(car)}　·　设计尺寸 ${Math.round(car.length*1000)} × ${Math.round(car.width*1000)} × ${Math.round(car.height*1000)} mm　·　轴距 ${Math.round(car.base*1000)} mm`)
  swatches.replaceChildren()
  swatches.setAttribute('role','group')
  for(const [value,name] of palette){
    const button=document.createElement('button')
    button.dataset.name=name;button.dataset.color=value;button.style.background=value;button.title=`${name}车漆 ${value}`
    button.setAttribute('aria-pressed',value===color)
    button.tabIndex=value===color?0:-1
    button.setAttribute('aria-label',button.title)
    guardPaintPress(button)
    button.onclick=()=>{
      if(sim||graphicsLost||loading||dialog.open||!swatches.contains(button))return
      const displayed=swatches.querySelector('[aria-pressed="true"]').dataset.color
      markPaint(swatches,button)
      rig.paint(value)
      const retrying=temporaryPaint.get(car)===value
      if(saveVehiclePreference('color',car,value,false,displayed))temporaryPaint.delete(car)
      else temporaryPaint.set(car,value)
      updatePaintLabel(retrying)
      dirty=true
    }
    swatches.append(button)
  }
  swatches.onkeydown=event=>{
    if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return
    const step={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[event.key]
    if(!step&&event.key!=='Home'&&event.key!=='End')return
    event.stopPropagation();event.preventDefault()
    if(event.repeat)return
    if(step)cyclePaint(step)
    else (event.key==='Home'?swatches.firstElementChild:swatches.lastElementChild).click()
  }
  updatePaintLabel()
  if(hadPaintFocus)swatches.querySelector('[aria-pressed="true"]').focus({preventScroll:true})
  updateGarageLap()
  resize()
}
let bufferLimit=0,bufferWidth=0,bufferHeight=0,bufferRatio=0
let frameStart=0,frameCount=0
function updateFrameRate(now){
  if(!frameStart){frameStart=now;frameCount=0;return}
  frameCount++
  const duration=now-frameStart
  if(duration<750)return
  const fps=1000*frameCount/duration
  get('frameRate').title=(renderer.isWebGPURenderer?'WebGPU':'WebGL 2')+' · '+(duration/frameCount).toFixed(1)+' ms / 帧 · 渲染比例 '+Math.round(adaptive.pixel*100)+'%'
  const gpu=Number.isFinite(renderer.passMs)?'  ·  GPU '+renderer.passMs.toFixed(1)+' ms':''
  text('frameRate',(fps<1?'<1':Math.round(fps))+' FPS  ·  '+canvas.width+'×'+canvas.height+gpu)
  frameStart=now;frameCount=0
}
function displayResolution(){
  const context=renderer.isWebGPURenderer?null:renderer.getContext()
  const dimensions=context?context.drawingBufferWidth+' × '+context.drawingBufferHeight:canvas.width+' × '+canvas.height
  const readout=get('renderSize')
  if(readout)readout.textContent='实际渲染 '+dimensions+' 像素'
  get('frameRate').title=dimensions
  frameStart=0
}
function resizeDrawingBuffer(width,height){
  if(renderer.isWebGPURenderer)bufferLimit=renderer.maxTextureSize
  if(!bufferLimit){
    const context=renderer.getContext()
    bufferLimit=Math.min(renderer.capabilities.maxTextureSize,context.getParameter(context.MAX_RENDERBUFFER_SIZE),...context.getParameter(context.MAX_VIEWPORT_DIMS))
  }
  const {quality,resolution}=settings
  const longEdge=Math.max(width,height)
  const budget=(resolution||quality>=2)?12_582_912:quality>1?3840*2160:2560*1440
  // Fixed presets scale both axes together, including in portrait and split screen.
  // Choose a sampling density before adaptive quality starts trimming world
  // detail. At 720p, forcing 3840×2160 consumed nine times the visible pixels.
  // Fixed settings still use the selected edge even on small displays.
  const fine=quality>=2&&!touchScreen.matches
  const density=Math.max(1,Math.min(2,window.devicePixelRatio||1))
  const automatic=fine?Math.min(3840/longEdge,photographing?Infinity:Math.max(1.35,density)):Math.min(quality,2)
  const requested=resolution?resolution/longEdge:automatic
  let ratio=Math.min(requested,Math.sqrt(budget/(width*height)),bufferLimit/longEdge)*adaptive.pixel
  // Three floors the product, so roundoff at an exact preset can lose a pixel.
  if(ratio===requested)ratio+=ratio*Number.EPSILON
  const scaledWidth=Math.max(1,Math.floor(width*ratio)),scaledHeight=Math.max(1,Math.floor(height*ratio))
  if(canvas.width===scaledWidth&&canvas.height===scaledHeight&&bufferWidth===width&&bufferHeight===height&&bufferRatio===ratio)return
  const minimumLogicalSize=(pixels,scaled)=>scaled>pixels*ratio?(scaled+Number.EPSILON*4)/ratio:pixels
  renderer.setDrawingBufferSize(minimumLogicalSize(width,scaledWidth),minimumLogicalSize(height,scaledHeight),ratio)
  bufferWidth=width;bufferHeight=height;bufferRatio=ratio
  displayResolution()
}
function resize(){
  if(orbitPointers.size||photoPreviewHeld)cancelOrbitDrag()
  const width=Math.max(1,innerWidth),height=Math.max(1,innerHeight)
  if(!graphicsLost)resizeDrawingBuffer(width,height)
  view.aspect=width/height
  view.near=.06*Math.min(1,4/view.aspect)
  view.updateProjectionMatrix();dirty=true
  const title=get('model');title.style.fontSize=''
  const limit=width*(view.aspect<=1?0.56:0.325)
  titleMeasure.font=getComputedStyle(title).font||`700 ${getComputedStyle(title).fontSize} Race`
  const factor=limit/titleMeasure.measureText(car.name.toUpperCase()).width
  if(factor<1)title.style.fontSize=parseFloat(getComputedStyle(title).fontSize)*factor+'px'
}
function trackType(item){
  if(item.oval)return '椭圆'
  return {hill:'山地',coast:'滨海',city:'街道',desert:'沙漠',park:'常规'}[item.region]||'常规'
}
function trackDistance(item){
  return `${(item.length/1000).toFixed(3)} km`
}
function trackPracticeInfo(item){
  const corners=practiceMarks(item).map(corner=>{
    const target=corner.distance%item.length
    const timed=practiceWindow({corner,target,length:item.length,distance:target}).exit
    return {mark:corner,left:corner.direction==='L',right:corner.direction==='R',timed,all:true}
  })
  return {corners,all:corners.length,left:corners.filter(corner=>corner.left).length,
    right:corners.filter(corner=>corner.right).length,timed:corners.filter(corner=>corner.timed).length}
}
function knownLap(key){
  const seconds=read(key,null,unreadableLap),pending=pendingLaps.get(key)??null
  if(seconds===unreadableLap)return {lap:pending,unavailable:true}
  const valid=Number.isFinite(seconds)&&seconds>=.001&&Number.isSafeInteger(Math.round(seconds*1000))
  if(!valid||pending!==null&&pending<seconds)return {lap:pending,unavailable:false}
  pendingLaps.delete(key)
  return {lap:seconds,unavailable:false}
}
function lapConditions(){
  return [settings.race?settings.raceLaps+' 圈竞速 · '+settings.rivalsCount+' 对手':'计时挑战',settings.wet?'湿地':'干地',...(settings.race&&raceWindLabel(settings)!=='静风'?[raceWindLabel(settings)]:[]),settings.assist?'辅助制动':'自主制动',settings.stability?'稳定辅助开':'稳定辅助关',settings.damage?'车损开':'车损关',settings.wear?'胎耗开':'胎耗关',...(car.cyl&&settings.fuelSimulation?[startingFuelLabel(car,settings)]:[]),...(car.cyl&&settings.engineThermalSimulation?['发动机冷却开']:[])].join(' · ')
}
// A race adds rubber and tyre deposits to its path. Prepare only the current
// selection in the garage and hand it off to exactly one driving session.
const sessionRoute=routeCache(route)
let preparedRoute=null,routeIdle=null
let wetProgram=null,wetTimer=null
function releaseWetProgram(){
  clearTimeout(wetTimer)
  wetTimer=null
  wetProgram?.pass.dispose()
  wetProgram=null
}
function prepareWetProgram(path){
  if(wetProgram||!settings.wet||!settings.reflections||graphicsLost)return
  if(!renderer.isWebGPURenderer&&!renderer.extensions.has('KHR_parallel_shader_compile'))return
  const {quality,race,fastReflections}=settings
  // Keep only the linker reference for the selected track. The real pass
  // acquires the same program before we release this temporary material.
  try{
    const pass=rainReflections(renderer,[],path,true,fastReflections,settings,race?settings.rivalsCount+1:1)
    wetProgram={track:path.track,quality,race,rivalsCount:settings.rivalsCount,fastReflections,optics:settings.raceOptics?.mode,pass}
    pass.compile()
    // Native compileWorld owns its promises until finishShaders at launch.
    // Awaiting here could let the race reuse a still-pending cached pipeline.
    if(renderer.isWebGLRenderer)renderer.getContext().flush()
  }catch(error){
    releaseWetProgram()
    console.warn('湿地反射预热失败，将在开赛时重试。',error)
  }
}
function queueWetProgram(){
  if(sim||loading)return
  const enabled=settings.wet&&settings.reflections&&!graphicsLost&&renderer
  if(enabled&&wetProgram?.track===track&&wetProgram.quality===settings.quality&&
    wetProgram.race===settings.race&&wetProgram.rivalsCount===settings.rivalsCount&&wetProgram.fastReflections===settings.fastReflections&&
    wetProgram.optics===settings.raceOptics?.mode)return
  releaseWetProgram()
  if(!enabled||preparedRoute?.track!==track||!get('loading').hidden)return
  // Let rapid track or weather selections settle before submitting long
  // driver jobs. The garage can still orbit and change cars during linking.
  wetTimer=setTimeout(()=>{
    wetTimer=null
    if(loading||sim||graphicsLost||document.hidden||preparedRoute?.track!==track)return
    prepareWetProgram(preparedRoute)
  },350)
}
function prepareSelectedRoute(){
  if(preparedRoute?.track!==track){
    preparedRoute=sessionRoute(track)
    prewarmSurvey(preparedRoute,settings)
    prewarmPavementHistory(preparedRoute,settings)
    queueWetProgram()
  }
  return preparedRoute
}
function prepareRoute(){
  queueWetProgram()
  if(preparedRoute?.track===track)return
  preparedRoute=null
  prewarmSurvey(null)
  prewarmPavementHistory(null)
  if(routeIdle!==null)return
  const build=()=>{
    routeIdle=null
    if(loading||sim||graphicsLost||document.hidden)return
    prepareSelectedRoute()
  }
  routeIdle=typeof requestIdleCallback==='function'?requestIdleCallback(build):setTimeout(build,350)
}
function takeRoute(){
  const path=preparedRoute
  preparedRoute=null
  return path?.track===track?path:sessionRoute(track)
}
function showTrack(index){
  if(track!==tracks[index])pickedPractice=null
  renderer?.gpuDrivenRacing?.trim?.()
  track=tracks[index];unsavedTrackSelection=!save('track',track.id);drawMap(get('outline'),track,true)
  prewarmCanopy(track,true,settings.quality,settings.wet)
  text('trackCount',`选择赛道　${String(index+1).padStart(2,'0')} / ${tracks.length}`);text('circuit',track.title)
  const title=get('circuit')
  title.parentElement.style.minWidth='0'
  title.style.overflow='hidden';title.style.textOverflow='ellipsis'
  updateGarageLap()
  prepareRoute()
}
function updateGarageLap(){
  const key=recordKey(),{lap,unavailable}=knownLap(key),opener=get('pickTrack')
  const pending=pendingLaps.has(key)
  const type=`${track.original?'原创':'演绎'} · ${trackType(track)}`,distance=trackDistance(track)
  const result=unavailable?`本地纪录暂时无法读取${pending?'，本页最佳 '+format(lap)+'（刷新或关闭页面会丢失）':''}`:
    lap===null?'暂无同条件本地纪录':`个人最佳 ${format(lap)}${pending?'（暂存，刷新或关闭页面会丢失）':''}`
  text('location',`${lap===null?type:(pending?'暂存 ':'最佳 ')+format(lap)} / ${distance}`)
  const location=get('location')
  location.style.fontSize=lap===null?'':'clamp(12px,1.15vw,16px)'
  location.style.letterSpacing=lap===null?'':'normal'
  opener.title=`${track.title} · ${track.name} · ${type} · ${distance}\n${car.brand} ${car.name} · ${result}\n${lapConditions()}${unsavedTrackSelection?'\n当前赛道选择仅在本页生效，在列表中重新确认当前赛道可重试保存':''}`
  opener.setAttribute('aria-label',`选择赛道，当前 ${opener.title}，第 ${track.index+1} 条，共 ${tracks.length} 条`)
}
function refresh(){
  if(preparedRoute&&!sim&&!loading){prewarmSurvey(preparedRoute,settings);prewarmPavementHistory(preparedRoute,settings)}
  queueWetProgram()
  document.querySelector('#mode b').textContent=settings.race?settings.raceLaps+' 圈竞速':'计时挑战'
  text('goLabel',settings.race?'开始比赛':'开始计时')
  text('goDetails',settings.race?(settings.rivalsCount+1)+' 车 · '+settings.raceLaps+' 圈':'单车 · 自由练习')
  document.querySelector('#conditions b').textContent=(settings.wet?'湿地':'干地')+' · '+(settings.assist?'辅助制动':'自主制动')
  if(!sim)updateGarageLap()
  get('mute').innerHTML=svg(settings.sound?'sound':'mute');return store()
}
function open(title,html,locked=false){
  orbitPointers.clear()
  text('title',title);get('contents').innerHTML=html;get('close').hidden=locked
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
let garagePicker=null,pickerHandled=false,garageHint=null,nextGarageHint=0,garageModePress=null
const pickerMoves=['prev','next','pickCar','pickTrack','trackPrev','trackNext']
function cancelGarageModePress(){
  garageModePress?.events.abort()
  garageModePress=null
  nextGarageHint=0
}
function pickerEntrances(labels){
  const shortcuts={}
  const vehicle=labels.pickCar?'pickCar':labels.prev?'prev':labels.next?'next':null
  const circuit=labels.pickTrack?'pickTrack':labels.trackPrev?'trackPrev':labels.trackNext?'trackNext':null
  if(vehicle)shortcuts[vehicle]=true
  if(circuit)shortcuts[circuit]=false
  if(!vehicle&&!circuit)return shortcuts
  if(!vehicle&&labels.trackNext&&circuit!=='trackNext')shortcuts.trackNext=true
  if(!circuit&&labels.next&&vehicle!=='next')shortcuts.next=false
  return shortcuts
}
function pickerBindings(labels){
  const moves=pickerMoves.filter(code=>labels[code])
  if(!moves.length&&labels.mode)moves.push('mode')
  let confirm=labels.pause?'pause':null
  if(!confirm&&moves.length>1)confirm=moves.pop()
  const cancel=labels.mode&&!moves.includes('mode')?'mode':null
  const previous=moves.find(code=>code==='prev'||code==='pickCar'||code==='trackPrev')
  const next=moves.find(code=>code==='next'||code==='pickTrack'||code==='trackNext')
  const backward=previous||moves.find(code=>code!==next)
  const forward=next||moves.find(code=>code!==previous)
  const step=forward||backward
  const back=step===backward?null:backward
  const single=!!step&&!confirm
  if(single)confirm='hold'
  const remaining=moves.filter(code=>code!==step&&code!==back)
  const tools=remaining.filter(code=>code==='pickCar'||code==='pickTrack')
  if(!tools.length&&remaining.length)tools.push(remaining[0])
  const pages=remaining.filter(code=>!tools.includes(code))
  const hints=[]
  if(single)hints.push(`${labels[step]} 短按移动，按住至进度满后松开确认或调整，包括定位当前`)
  else if(step)hints.push(`${back?labels[back]+'、':''}${labels[step]} 移动`)
  if(tools.length)hints.push(`${tools.map(code=>labels[code]).join('、')} 筛选与列表，列表中按 ${labels[tools.at(-1)]} 前往定位当前`)
  else if(step&&!single)hints.push('无筛选快捷键，按移动键在筛选、定位按钮与列表间移动')
  if(pages.length)hints.push(`${pages.map(code=>labels[code]).join('、')} 翻页`)
  if(confirm&&!single)hints.push(`${labels[confirm]} 确认或调整`)
  if(cancel)hints.push(`${labels[cancel]} 取消`)
  else if(step&&confirm)hints.push('选中 × 取消')
  if(!step||!confirm)hints.push('按键不足，可用键盘或触屏继续。')
  return {step,back,tools,pages,confirm,cancel,single,hint:hints.join(' · ')}
}
function garagePickerAction(type){
  if(garageModePress)cancelGarageModePress()
  if(pickerHandled)return true
  if(!dialog.open){
    if(type!=='mode'&&!pickerMoves.includes(type))return false
    const labels=menuPadLabels(),shortcuts=pickerEntrances(labels)
    const modeOnly=type==='mode'&&labels.mode&&!Object.keys(shortcuts).length
    if(!modeOnly&&!(type in shortcuts))return false
    if(!inspecting&&!graphicsLost&&!loading&&!get('garage').hidden&&hasDrivingPad()&&document.hasFocus()&&!document.hidden){
      pickerHandled=true
      if(modeOnly){
        const events=new AbortController()
        garageModePress={started:performance.now(),events}
        for(const event of ['keydown','pointerdown','blur','visibilitychange'])window.addEventListener(event,cancelGarageModePress,{capture:true,signal:events.signal})
        nextGarageHint=0
        return true
      }
      picker(shortcuts[type],true)
    }
    return true
  }
  if(!garagePicker?.list.isConnected)return false
  if(type==='lost'){garagePicker.status(false);return true}
  if(type!=='pause'&&type!=='mode'&&!pickerMoves.includes(type))return false
  if(!hasDrivingPad()||document.hidden||!document.hasFocus()||graphicsLost)return true
  pickerHandled=true
  garagePicker.action(type)
  return true
}
function garagePickerStatus(){
  pickerHandled=false
  const now=performance.now()
  if(garageModePress){
    const down=menuPadHeld('mode')
    if(down==null||inspecting||dialog.open||loading||graphicsLost||document.hidden||!document.hasFocus()||get('garage').hidden)cancelGarageModePress()
    else if(now-garageModePress.started>=650){
      cancelGarageModePress()
      picker(true,true)
      return
    }else if(!down){
      cancelGarageModePress()
      get('mode').click()
    }
  }
  if(garagePicker&&!garagePicker.list.isConnected)garagePicker.dispose()
  if(garagePicker&&!dialog.open)return
  if(dialog.open&&now>=nextGarageHint&&(get('fullGuide')||get('guidePanel')?.hidden===false)){
    nextGarageHint=now+250
    updateGuideBindings()
  }
  if(!garagePicker&&(dialog.open||inspecting||loading||graphicsLost))return
  if(garagePicker?.held(now))return
  if(now<nextGarageHint)return
  nextGarageHint=now+250
  if(garagePicker){garagePicker.status(hasDrivingPad());return}
  const labels=menuPadLabels()
  const shortcuts=Object.entries(pickerEntrances(labels))
  const conditionsLabel=pendingLaps.size?'辅助与圈速暂存':'路况与辅助'
  text('conditionsLabel',labels.conditions?`${conditionsLabel} · ${labels.conditions}`:conditionsLabel)
  let message=labels.pickCar&&labels.pickTrack?garagePickerHint(false):shortcuts.map(([code,isCar])=>`${labels[code]} ${isCar?'选车':'选赛道'}`).join(' · ')
  if(shortcuts.length===1)message+=' · 窗内可切换'
  if(!shortcuts.length&&labels.mode)message=garageModePress?'继续按住打开选车和赛道':'短按 '+labels.mode+' 切换模式 · 长按选车和赛道'
  if(!garageHint){
    if(!message)return
    garageHint=document.createElement('span')
    garageHint.style.cssText='display:block;width:0;min-width:100%;text-align:center;font-size:clamp(10px,1vw,12px);line-height:1.4;max-height:2.8em;overflow:hidden;text-wrap:balance'
  }
  const host=document.querySelector(innerHeight<=580&&innerWidth>=innerHeight?'#garage header .push':'#garage footer .push')
  if(garageHint.parentElement!==host)host.append(garageHint)
  if(message!==garageHint.textContent){
    garageHint.textContent=message
    garageHint.title=message
    garageHint.hidden=!message
  }
}
let unsavedDrives=null,lastDrivenHistory=null,driveWrite=null,drivenRevision=0
const drivenHistoryKey='apex6.recentDrives'
window.addEventListener('storage',event=>{
  if(event.key!==null&&event.key!==drivenHistoryKey)return
  try{if(event.storageArea&&event.storageArea!==localStorage)return}catch{return}
  if(event.newValue===null){
    lastDrivenHistory=null
    unsavedDrives=null
    drivenRevision++
    driveWrite?.controller.abort()
    driveWrite=null
  }
  garagePicker?.reloadDrives()
})
function drivenHistory(){
  const saved=read('recentDrives',{},null)
  if(saved!==null)lastDrivenHistory=saved
  const ids=(key,normalize)=>{
    const stored=lastDrivenHistory?.[key]
    const values=new Set()
    for(const source of [unsavedDrives?.[key],stored]){
      if(!Array.isArray(source))continue
      for(const savedId of source){
        if(values.size>=12)break
        const id=normalize(savedId)
        if(id!=null)values.add(id)
      }
    }
    return [...values]
  }
  const vehicles=ids('cars',normalizeDrivenCar)
  const circuits=ids('tracks',value=>trackById(value)?.id)
  return {cars:vehicles,tracks:circuits,unavailable:saved===null}
}
function storeDrivenHistory(){
  const history=drivenHistory()
  if(unsavedDrives&&!history.unavailable){
    const merged={cars:history.cars,tracks:history.tracks}
    if(save('recentDrives',merged)){
      lastDrivenHistory=merged
      unsavedDrives=null
      return {...history,unavailable:false}
    }
  }
  return history
}
async function writeDrivenHistory(signal){
  try{
    if(navigator.locks?.request)return await navigator.locks.request(drivenHistoryKey,{signal},()=>signal.aborted?null:storeDrivenHistory())
  }catch{}
  return signal.aborted?null:storeDrivenHistory()
}
function retryDrivenHistory(){
  if(!unsavedDrives)return Promise.resolve(drivenHistory())
  if(driveWrite){
    const active=driveWrite
    return active.promise.then(data=>unsavedDrives&&drivenRevision!==active.revision?retryDrivenHistory():data)
  }
  const request={controller:new AbortController(),revision:drivenRevision}
  request.promise=writeDrivenHistory(request.controller.signal).finally(()=>{
    if(driveWrite===request)driveWrite=null
  })
  driveWrite=request
  return request.promise
}
function rememberDriven(vehicle,circuit){
  const recent=(values=[],id)=>[id,...values.filter(value=>value!==id)].slice(0,12)
  const pickerAtRequest=garagePicker
  drivenRevision++
  unsavedDrives={cars:recent(unsavedDrives?.cars,carIdentity(vehicle)),tracks:recent(unsavedDrives?.tracks,circuit.id)}
  retryDrivenHistory().then(()=>{
    if(pickerAtRequest&&garagePicker===pickerAtRequest&&pickerAtRequest.list.isConnected)pickerAtRequest.reloadDrives()
  })
}
function picker(isCar,fromPad=false,session={}){
  garagePicker?.dispose()
  if(isCar)retryCarPreference()
  const items=isCar?cars:tracks,selected=isCar?car:track,choose=isCar?showCar:showTrack
  const kind=isCar?'车辆':'赛道',unit=isCar?'辆':'条',key=isCar?'Car':'Track'
  const fields=isCar?'中英文品牌、型号、类别、驱动方式、动力、挡位、功率、质量、功率质量比、车漆和最近驾驶':'中外文名称、代号、类型、原创或演绎、弯名、弯号如 T1、圈长'
  get('pick'+key).focus({preventScroll:true})
  open('选择'+kind,`<div class="buttons">
    <input type="search" id="search" placeholder="${isCar?'品牌、型号、动力':'名称、代号、弯名'}或 #编号" aria-label="搜索${fields}或 #编号" aria-controls="list" aria-description="用上下方向键浏览结果，只有一项时按回车直接选择。">
    <select id="filter" aria-label="${kind}类别" aria-controls="list"><option value="">全部${isCar?'车型':'赛道'}</option></select>
    <select id="${isCar?'driveFilter':'practiceFilter'}" aria-label="${isCar?'驱动形式':'弯道练习'}" aria-controls="list"></select>
    <select id="${isCar?'carOrder':'trackOrder'}" aria-label="${kind}排序" aria-description="最近实际驾驶按起步时间从近到远；筛选后没有近期记录时按编号显示。"><option value="0">按编号</option><option value="recent">最近实际驾驶优先</option>${isCar?'<option value="similar">功率质量比接近当前车</option>':'<option value="1">短圈优先</option><option value="-1">长圈优先</option><option value="corners">可练弯道多优先</option>'}</select>
    <select id="lapFilter" aria-label="同条件圈速纪录"><option value="">不限纪录</option><option value="recorded">有纪录</option><option value="unrecorded">无纪录</option></select>
    </div><small>个人最佳单圈 · ${isCar?track.title:car.brand+' '+car.name} · ${lapConditions()}<span id="pickerPendingLaps"></span></small>
    <div class="buttons" style="margin-top:10px">
    <button id="current${key}">定位当前${kind}</button><button id="clear${key}s">恢复全部</button><button id="retryDrives" aria-describedby="driveStatus" hidden></button><small id="driveStatus" role="status" hidden></small><button id="switchPicker">${isCar?'选赛道':'选车'}</button><small role="status" id="${key.toLowerCase()}Results"></small>
    </div><div class="list" id="list"></div>`)
  const search=get('search'),filter=get('filter'),list=get('list'),order=get(isCar?'carOrder':'trackOrder')
  const examples=isCar?'可组合搜索，例如「保时捷911」「最近驾驶 后驱」「上次驾驶」「≥500PS <1500kg」「≥300PS/吨」「混动 7挡」或「自选车漆」。':'可组合搜索，例如「街道 <5km」「≥3000米 T1」「最近驾驶 街道」「上次驾驶」或「#1 T2」。'
  search.title=examples
  search.setAttribute('aria-description',`${examples}用上下方向键浏览结果，只有一项时按回车直接选择。Esc 先清空关键词，搜索框为空时关闭列表。`)
  list.style.gridTemplateColumns='repeat(auto-fill,minmax(min(100%,max(17rem,48%)),1fr))'
  const lapFilter=get('lapFilter')
  const detailFilter=get(isCar?'driveFilter':'practiceFilter')
  const detailName=isCar?'驱动':'练习'
  const detailLabels=new Map([['',`不限${detailName}`]])
  const driveNames={RWD:'后驱',FWD:'前驱',AWD:'四驱'}
  const driveLabel=drive=>driveNames[drive]?`${driveNames[drive]} ${drive}`:drive
  const driveSearchTerms={RWD:'后轮驱动',FWD:'前轮驱动',AWD:'四轮驱动 全轮驱动'}
  const powerFilter=isCar?document.createElement('select'):null
  const powerLabels={'':'不限动力与换挡',燃油:'燃油',混动:'混动',纯电:'纯电',shift:'可手动换挡',fixed:'单速或无级变速'}
  if(isCar){
    order.add(new Option('功率高优先','power'))
    order.add(new Option('车重轻优先','mass'))
    powerFilter.id='powerFilter'
    powerFilter.setAttribute('aria-label','动力或换挡方式')
    powerFilter.setAttribute('aria-controls','list')
    for(const [value,label] of Object.entries(powerLabels))powerFilter.add(new Option(label,value))
    detailFilter.after(powerFilter)
    for(const drive of new Set(items.map(item=>item.drive).filter(Boolean))){
      detailLabels.set(drive,driveLabel(drive))
    }
  }else{
    detailLabels.set('all','有弯道练习')
    detailLabels.set('left','可练左弯')
    detailLabels.set('right','可练右弯')
    detailLabels.set('timed','可计时弯段')
    order.add(new Option('圈长接近当前赛道','length'))
  }
  for(const [value,label] of detailLabels)detailFilter.add(new Option(label,value))
  const current=get('current'+key),reset=get('clear'+key+'s'),results=get(key.toLowerCase()+'Results')
  const other=get('switchPicker'),close=get('close')
  const storedCar=isCar?document.createElement('button'):null
  const storedTrack=isCar?null:document.createElement('button')
  const locateNotice=document.createElement('small')
  locateNotice.setAttribute('role','status')
  locateNotice.hidden=true
  results.after(locateNotice)
  let locatedButton=null
  function describeResult(button,index,count){
    const notice=button===locatedButton?locateNotice.textContent:''
    button.setAttribute('aria-description',`筛选结果第 ${index+1} 项，共 ${count} 项。${notice}`)
  }
  function clearLocation(){
    if(!locatedButton)return
    const button=locatedButton
    locatedButton=null
    describeResult(button,Array.prototype.indexOf.call(list.children,button),list.childElementCount)
    locateNotice.hidden=true
  }
  function storedSelectionChanged(message){
    const button=list.contains(document.activeElement)?document.activeElement:locatedButton??(list.childElementCount===1?list.firstElementChild:null)
    clearLocation()
    cancelPickerPress()
    clearPending()
    if(!button)return
    markReplacement(button,message)
    if(list.childElementCount===1&&document.activeElement!==button){
      reviewResult=entries.find(entry=>entry.button===button)
      updateReview()
    }
  }
  list.addEventListener('focusin',event=>{if(event.target!==locatedButton)clearLocation()})
  const trackNotice=isCar?null:document.createElement('small')
  const unreadableTrack=Symbol()
  let savedCircuit=null,savedTrackId
  function preserveListScroll(){
    const focused=document.activeElement
    const anchor=list.contains(focused)?list:current.parentElement.contains(focused)?focused:null
    if(!anchor)return
    const bar=dialog.querySelector('.bar')
    const position=()=>anchor.getBoundingClientRect().top-bar.getBoundingClientRect().bottom
    const before=position()
    if(before>=dialog.getBoundingClientRect().bottom-bar.getBoundingClientRect().bottom)return
    return ()=>{
      if(document.activeElement!==focused||focused.hidden)return
      const shift=position()-before
      if(shift)dialog.scrollTop+=shift
    }
  }
  function updateStoredCar(notice){
    if(!storedCar||!dialog.open||!list.isConnected)return
    const restoreScroll=preserveListScroll()
    if(notice!==undefined){
      const status=get('carPreferenceStatus')
      if(status.textContent===notice)return
      storedSelectionChanged('本机选车已变化，请先查看，再确认。')
      status.hidden=!notice
      status.textContent=notice
    }
    const selected=carPreferenceStatus==='changed'?changedCarPreference:null
    if(document.activeElement===storedCar)current.focus({preventScroll:true})
    storedCar.hidden=!selected
    storedCar.textContent=selected?`定位本机选车 · ${selected.brand} ${selected.name}`:''
    restoreScroll?.()
  }
  function syncCarSelection(){
    const saved=read('car',null,unavailableCarPreference)
    if(saved===unavailableCarPreference||saved===lastCarPreference)return false
    if(saved&&typeof saved==='object'&&lastCarPreference&&typeof lastCarPreference==='object')return false
    const previous=carPreferenceNotice()
    receiveCarSelection(saved)
    return previous!==carPreferenceNotice()
  }
  function locateStored(item){
    const target=entries.find(entry=>entry.item===item)
    if(!target)return
    let relaxed=''
    if(!list.contains(target.button)){
      const conflicts=conflictsFor(target)
      rememberFilters('locate')
      for(const [field,,replacement=''] of conflicts)field.value=replacement
      fill()
      relaxed=`已解除${conflicts.map(([,name])=>name).join('、')}限制，`
    }
    showLocation(target.button,relaxed)
    navigation.restore(target.button,null)
  }
  function showLocation(button,relaxed=''){
    clearLocation()
    locatedButton=button
    locateNotice.hidden=false
    const shortcut=relaxed&&!undo.hidden?'按 Ctrl+Z 或 ⌘+Z 返回原筛选。':''
    locateNotice.textContent=`${relaxed}已定位本机${kind}，确认后才切换。${shortcut}`
    describeResult(locatedButton,Array.prototype.indexOf.call(list.children,locatedButton),list.childElementCount)
  }
  function updateStoredTrack(){
    if(!storedTrack)return
    const value=read('track',null,unreadableTrack)
    const saved=value===unreadableTrack||typeof value==='string'||Number.isInteger(value)?value:null
    if(savedTrackId===saved)return false
    const changed=savedTrackId!==undefined
    savedTrackId=saved
    const circuit=Number.isInteger(saved)?tracks[saved]:trackById(saved)
    const restoreScroll=preserveListScroll()
    if(document.activeElement===storedTrack&&savedCircuit!==circuit)current.focus({preventScroll:true})
    savedCircuit=circuit
    storedTrack.hidden=!circuit||circuit===track
    storedTrack.textContent=storedTrack.hidden?'':`定位本机赛道 · ${circuit.title}`
    const status=saved===unreadableTrack?'暂时无法读取本机赛道':!circuit?'本机暂无可用赛道记录':circuit!==track?`本机已选择「${circuit.title}」`:''
    trackNotice.hidden=!status&&!unsavedTrackSelection
    trackNotice.textContent=trackNotice.hidden?'':`${status||'当前赛道尚未保存'}。本页仍使用「${track.title}」，确认赛道后保存选择。`
    if(changed)storedSelectionChanged(`${status||'本机赛道已变化'}，请先查看，再确认。`)
    restoreScroll?.()
    return changed
  }
  if(storedTrack){
    storedTrack.id='storedTrack'
    storedTrack.type='button'
    storedTrack.setAttribute('aria-controls','list')
    storedTrack.title='定位本机保存的赛道，确认该赛道后才切换。'
    storedTrack.onclick=()=>{if(activePicker()&&!updateStoredTrack()&&!storedTrack.hidden)locateStored(savedCircuit)}
    trackNotice.setAttribute('role','status')
    get('pickerPendingLaps').parentElement.after(trackNotice)
    current.after(storedTrack)
    updateStoredTrack()
  }
  if(storedCar){
    storedCar.id='storedCar'
    storedCar.type='button'
    storedCar.setAttribute('aria-controls','list')
    storedCar.title='定位其他页面已选择的车辆，确认该车后才切换。'
    storedCar.onclick=()=>{
      if(!activePicker()||syncCarSelection()||carPreferenceStatus!=='changed')return
      locateStored(changedCarPreference)
    }
    current.after(storedCar)
    updateStoredCar()
  }
  const previewPaint=isCar?document.createElement('button'):null
  const pendingPaint=isCar?document.createElement('button'):null
  const retryPaintBatch=isCar?document.createElement('button'):null
  if(previewPaint){
    previewPaint.id='previewPaint'
    previewPaint.type='button'
    previewPaint.textContent='当前车换色'
    previewPaint.title=`细看并换色 · ${car.brand} ${car.name}`
    previewPaint.onclick=()=>{
      if(loading||graphicsLost||sim||!activePicker())return
      lastField=previewPaint
      rememberPicker()
      session[key].paintPreview={item:car,color:get('swatches').querySelector('[aria-pressed="true"]').dataset.color,pending:temporaryPaint.has(car),visible:list.contains(activeEntry.button)}
      dialog.close()
      inspect(true,session)
      const button=get('viewerPaint')
      button.focus({preventScroll:true})
      button.scrollIntoView({block:'nearest',inline:'nearest'})
      const layout=orbitPadLayout()
      if(layout){
        orbitPage=layout.paintPage
        suspendOrbitButtons()
      }
    }
    current.after(previewPaint)
    pendingPaint.id='pendingPaint'
    pendingPaint.type='button'
    pendingPaint.setAttribute('aria-controls','list')
    pendingPaint.title='查看所有仅在本页暂存车漆的车辆，可返回原筛选。'
    retryPaintBatch.id='retryPaintBatch'
    retryPaintBatch.type='button'
    retryPaintBatch.setAttribute('aria-controls','list')
    retryPaintBatch.title='只重试保存本机车漆未变化的车辆，冲突时保留本页暂存。'
    retryPaintBatch.onclick=event=>{
      if(event.detail>1||retryPaintBatch.hidden||!activePicker())return
      let saved=0,conflicts=0,failed=0
      for(const item of cars){
        if(!temporaryPaint.has(item))continue
        if(saveVehiclePreference('color',item,temporaryPaint.get(item))){
          temporaryPaint.delete(item)
          saved++
        }else if(vehicleDrafts.color.get(item)?.conflict)conflicts++
        else failed++
      }
      updatePaintLabel()
      rememberPicker()
      session[key].paintBatch={saved,conflicts,failed}
      picker(true,false,session)
    }
    pendingPaint.onclick=()=>{
      if(pendingPaint.hidden||!activePicker())return
      rememberFilters('paint')
      search.value='暂存车漆'
      for(const field of [filter,detailFilter,powerFilter,lapFilter])field.value=''
      remembered=null
      fill()
      navigation.restore(list.querySelector('[tabindex="0"]')??emptyTarget,null)
    }
    previewPaint.after(pendingPaint)
    reset.after(retryPaintBatch)
  }
  const relax=document.createElement('button')
  relax.type='button'
  relax.setAttribute('aria-controls','list')
  const undo=document.createElement('button')
  undo.type='button'
  undo.setAttribute('aria-controls','list')
  undo.setAttribute('aria-keyshortcuts','Control+Z Meta+Z')
  const undoHelp='列表、操作按钮或收起的筛选框上按 Ctrl+Z 或 ⌘+Z 返回上一层筛选。'
  undo.textContent='返回原筛选'
  current.before(relax)
  reset.before(undo)
  const compareLaps=isCar?document.createElement('button'):null
  const recentOnly=document.createElement('button')
  recentOnly.id='recentOnly'
  recentOnly.type='button'
  recentOnly.setAttribute('aria-controls','list')
  recentOnly.title=`只看符合当前筛选条件的近期驾驶${kind}，可返回原筛选。`
  recentOnly.onclick=()=>{
    if(recentOnly.hidden||!activePicker())return
    rememberFilters()
    search.value=['最近驾驶',search.value.trim()].filter(Boolean).join(' ')
    remembered=null
    fill()
    navigation.restore(list.querySelector('[tabindex="0"]')??emptyTarget,null)
  }
  undo.before(recentOnly)
  if(compareLaps){
    compareLaps.id='compareLaps'
    compareLaps.type='button'
    compareLaps.setAttribute('aria-controls','list')
    compareLaps.title='仅显示当前筛选中有同条件圈速的车辆，可用「返回原筛选」恢复'
    undo.before(compareLaps)
  }
  function showRecorded(count){
    rememberFilters('laps')
    lapFilter.value='recorded'
    if(count>=2&&!lapOrder())order.value='best'
    remembered=null
    fill()
    const target=list.querySelector('[tabindex="0"]')??emptyTarget
    target.focus({preventScroll:true})
    navigation.reveal(target)
  }
  const lastPractice=!isCar&&pickedPractice?.track===selected?pickedPractice:null
  let resumedQuery=session[key]?.resumedQuery??null
  const resume=lastPractice?document.createElement('button'):null
  if(resume){
    resume.type='button'
    resume.textContent='恢复练习筛选'
    resume.title=lastPractice.criteria
    resume.setAttribute('aria-label',`恢复练习筛选 ${lastPractice.criteria}`)
    resume.setAttribute('aria-controls','list')
    current.after(resume)
    resume.onclick=()=>{
      if(!activePicker()||resume.hidden)return
      rememberFilters()
      search.value=lastPractice.query
      detailFilter.value=lastPractice.detail
      remembered=activeEntry.button
      fill()
      const conflicts=locateConflicts.filter(([field,name])=>field===filter||field===lapFilter||name==='驾驶记录'||name==='上次驾驶')
      if(conflicts.length){
        for(const [field,,replacement=''] of conflicts)field.value=replacement
        resumedQuery=search.value.normalize('NFKC').trim()
        fill()
        results.textContent+=` · 已解除${conflicts.map(([,name])=>name).join('、')}限制，以恢复原练习赛道。`
      }
      navigation.restore(list.querySelector('.active')??list.querySelector('[tabindex="0"]')??emptyTarget,null)
    }
  }
  const retryDrives=get('retryDrives'),driveStatus=get('driveStatus')
  const refreshLaps=document.createElement('button')
  refreshLaps.id='refreshLaps'
  refreshLaps.type='button'
  refreshLaps.hidden=true
  refreshLaps.setAttribute('aria-controls','list')
  const lapNotice=document.createElement('small')
  lapNotice.id='lapNotice'
  lapNotice.setAttribute('role','status')
  lapNotice.hidden=true
  refreshLaps.setAttribute('aria-describedby',lapNotice.id)
  results.after(lapNotice)
  retryDrives.before(refreshLaps)
  refreshLaps.onclick=()=>{
    if(refreshLaps.hidden||!activePicker())return
    rememberPicker()
    session[key].refresh={...resultPosition(),paint:paintChanged||paintUnavailable,laps:lapsChanged||lapsUnavailable}
    session[key].lapContext=lapConditions()
    picker(isCar,false,session)
  }
  let history=null,recentRanks=null,driveQuery=false,historyDeferred=false,deferredRetry=null
  const needsHistory=()=>order.value==='recent'||driveQuery
  const historyKey=isCar?'cars':'tracks'
  const recentKey=isCar?carIdentity:item=>item.id
  function showDrives(data){
    history=data
    recentRanks=new Map(history[historyKey].map((id,index)=>[id,index]))
    if(isCar)for(const id of history.cars){
      if(!resolveSavedCar(id))recentRanks.delete(id)
    }
  }
  function driveNotice(retried=false){
    if(retryDrives.hasAttribute('aria-busy'))return
    if(driveWrite){
      retryDrives.hidden=true
      driveStatus.hidden=false
      driveStatus.textContent='正在保存驾驶记录…'
      return
    }
    const unreadable=history?.unavailable&&needsHistory()
    retryDrives.hidden=!unsavedDrives&&!unreadable
    driveStatus.hidden=retryDrives.hidden&&!retried
    if(driveStatus.hidden)return
    retryDrives.textContent=unsavedDrives?'重试保存驾驶记录':'重读驾驶记录'
    if(unsavedDrives){
      driveStatus.textContent=(retried?'重试未成功。':'')+'最新驾驶记录仅在本页暂存，刷新或关闭会丢失。请允许浏览器存储或腾出空间后重试。'
    }else if(unreadable)driveStatus.textContent='无法读取本机驾驶记录，请允许浏览器访问存储后重试。'
    else driveStatus.textContent='已更新本机驾驶记录。'
  }
  retryDrives.onclick=async()=>{
    if(!activePicker()||retryDrives.hidden||retryDrives.hasAttribute('aria-busy'))return
    retryDrives.setAttribute('aria-busy','true')
    driveStatus.textContent=unsavedDrives?'正在保存驾驶记录…':'正在重读驾驶记录…'
    let data
    try{data=await retryDrivenHistory()}
    finally{retryDrives.removeAttribute('aria-busy')}
    reloadDrives(data)
  }
  const pickerFields=[search,filter,detailFilter,powerFilter,order,lapFilter].filter(Boolean)
  const pickerActions=[relax,current,previewPaint,pendingPaint,storedCar,storedTrack,resume,recentOnly,compareLaps,undo,reset,retryPaintBatch,refreshLaps,retryDrives].filter(Boolean)
  let remembered=null,lastField=null,returnToResult=false
  let lastFilter,lastSelect
  function restoreFilterFocus(snapshot){
    lastFilter=pickerFields.find(field=>field.id===snapshot?.lastFilter)??search
    lastSelect=pickerFields.find(field=>field!==search&&field.id===snapshot?.lastSelect)??filter
  }
  restoreFilterFocus(session[key])
  let resultOffset=null,locateConflicts=[],conflictsFor,confirmLocate=false,missingResult=null
  let previousFilters=session[key]?.previousFilters??null
  let undoTarget=null
  let appliedFilters=null
  let editingQuery=false,querySelection=null
  function resultPosition(){
    const selectedButton=list.querySelector('[tabindex="0"]')
    if(!selectedButton&&missingResult)return {...missingResult,count:0}
    const focused=selectedButton&&selectedButton===document.activeElement
    return {
      position:entries.findIndex(entry=>entry.button===selectedButton),
      rank:Array.prototype.indexOf.call(list.children,selectedButton),
      count:list.childElementCount,review:!!reviewResult,
      located:!!selectedButton&&locatedButton===selectedButton,
      replacement:!!selectedButton&&replacementNotice.parentElement===selectedButton,
      offset:focused?selectedButton.getBoundingClientRect().top-dialog.querySelector('.bar').getBoundingClientRect().bottom:selectedButton===remembered?resultOffset:null
    }
  }
  function restoreResult(snapshot){
    const original=entries[snapshot.position]?.button
    const retained=original&&list.contains(original)
    const fallback=list.children[Math.min(snapshot.rank,list.childElementCount-1)]??list.querySelector('[tabindex="0"]')??emptyTarget
    const target=retained?original:fallback
    navigation.restore(target,list.contains(target)?snapshot.offset:null)
    if(retained||!original||!snapshot.count)return ''
    if(missingResult)return '当前没有匹配的驾驶记录，已记住原选项。'
    return list.contains(target)?`原选项已不在结果中，已定位到第 ${Array.prototype.indexOf.call(list.children,target)+1} 项。`:'原选项已不在结果中。'
  }
  function searchSelection(){
    return search.value?[search.selectionStart,search.selectionEnd,search.selectionDirection]:null
  }
  function availableValue(field,value){
    if(field===order&&!sortValues.has(value))return sortFallback
    if(field===lapFilter&&value==='unavailable'&&!lapFilter.options[3])return ''
    return value
  }
  function filterSummary(snapshot){
    const filters=[]
    pickerFields.forEach((field,index)=>{
      const value=snapshot.values[index]
      if(!value||field===order&&value==='0')return
      if(field===search){
        filters.push('「'+(value.length>36?value.slice(0,36)+'…':value)+'」')
        return
      }
      const option=Array.from(field.options).find(item=>item.value===value)
      if(option)filters.push(option.textContent.replace(/（\d+）$/,''))
      else if(field===order)filters.push(isCar&&recorded>=2?'原排序已不可用，改按最快圈速':'原排序已不可用，改按编号')
      else if(field===lapFilter)filters.push('原纪录条件已不可用，改为不限纪录')
    })
    return filters.join('、')||allCategories
  }
  function rememberFilters(reason='',position=resultPosition(),values=pickerFields.map(field=>field.value),selection=searchSelection()){
    editingQuery=false
    const prior=undoTarget
    previousFilters={values,...position,prior,reason,resumedQuery,selection,lastFilter:lastFilter.id,lastSelect:lastSelect.id}
    let oldest=previousFilters
    for(let depth=1;depth<20&&oldest.prior;depth++)oldest=oldest.prior
    oldest.prior=null
  }
  undo.onclick=event=>{
    const snapshot=undoTarget
    if(!snapshot||undo.hidden||!activePicker()||composing||editingPicker())return
    const resumeEditing=snapshot.reason==='search'&&(keyboardNavigation||event.isTrusted&&!touchScreen.matches)
    const select=keyboardNavigation&&document.activeElement.tagName==='SELECT'&&pickerFields.includes(document.activeElement)?document.activeElement:null
    const destination=undo.textContent.split('（')[0]
    editingQuery=false
    previousFilters=snapshot.prior
    resumedQuery=snapshot.resumedQuery??null
    restoreFilterFocus(snapshot)
    const invalid=pickerFields.find((field,index)=>availableValue(field,snapshot.values[index])!==snapshot.values[index])
    pickerFields.forEach((field,index)=>{field.value=snapshot.values[index]})
    if(snapshot.selection)search.setSelectionRange(...snapshot.selection)
    remembered=entries[snapshot.position]?.button??null
    fill(snapshot)
    results.textContent+=` · 已${destination}。`
    if(resumeEditing){
      navigation.restore(search,null)
      return
    }
    if(select||invalid){
      navigation.restore(select||invalid,null)
      return
    }
    const message=restoreResult(snapshot)
    if(message)results.textContent+=message
  }
  for(const field of pickerFields){
    const rememberField=()=>{
      lastField=field
      returnToResult=true
      if(!list.childElementCount)describeEmptyTarget()
    }
    field.addEventListener('focus',rememberField)
    field.addEventListener('blur',()=>{
      if(pendingSelect===field)commitSelect()
      if(recoveryField===field)recoveryField=null
      if(deferredField===field)deferredField=null
    })
  }
  for(const field of pickerActions)field.addEventListener('focus',()=>{lastField=field})
  relax.id='relaxFilters'
  undo.id='undoFilters'
  if(resume)resume.id='restorePracticeFilters'
  list.addEventListener('focusin',event=>{remembered=event.target;lastField=null;returnToResult=false})
  list.addEventListener('focusout',event=>{
    resultOffset=event.target.getBoundingClientRect().top-dialog.querySelector('.bar').getBoundingClientRect().bottom
  })
  function rememberPicker(){
    session.keyboardNavigation=keyboardNavigation
    const anchor=lastField??remembered
    const offset=anchor?.isConnected?anchor.getBoundingClientRect().top-dialog.querySelector('.bar').getBoundingClientRect().bottom:null
    const result=resultPosition()
    session[key]={query:search.value,category:filter.value,detail:detailFilter.value,power:powerFilter?.value,sort:order.value,lap:lapFilter.value,
      ...result,field:lastField?.id,lastFilter:lastFilter.id,lastSelect:lastSelect.id,offset,resultOffset:result.offset,previousFilters,resumedQuery,
      storedItem:lastField===(storedCar??storedTrack)?(isCar?changedCarPreference:savedCircuit):null,
      recovery:lastField===relax?relax.textContent:null,
      selection:searchSelection()}
  }
  function switchPicker(usingPad=false){
    rememberPicker()
    picker(!isCar,usingPad,session)
  }
  other.onclick=()=>switchPicker()
  const type=isCar?item=>item.category:trackType
  const allCategories=filter.options[0].textContent
  for(const group of new Set(items.map(type)))filter.add(new Option(group,group))
  const compact=value=>value.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  const codes=isCar?null:new Set(tracks.map(item=>item.id.toLowerCase()))
  const powerPerTon=item=>1000*item.hp/item.mass
  const referencePower=isCar?powerPerTon(selected):0
  const carComparisons=['similar','power','mass']
  function compareCar(item){
    const power=powerPerTon(item)
    const [label,value,reference,unit,digits]=order.value==='mass'?['车重',item.mass,selected.mass,'kg',0]:
      order.value==='power'?['功率',item.hp,selected.hp,'PS',0]:['功率质量比',power,referencePower,'PS/吨',1]
    const delta=+(value-reference).toFixed(digits)
    const direction=order.value==='mass'?(delta>0?'重':'轻'):(delta>0?'高':'低')
    const difference=item===selected?'当前车':value===reference?`${label}与当前车相同`:delta===0?'相差不足 0.1 PS/吨':`比当前车${direction} ${Math.abs(delta).toFixed(digits)} ${unit}`
    return `${power.toFixed(1)} PS/吨 · ${difference}`
  }
  function carSpecs(item){
    const energy=powerStorage(item,track.id),box=transmission(item)
    const power=energy?.type==='EV'?'纯电':energy?.type==='ERS'?'混动':'燃油'
    const aspiration=({natural:'自然吸气',turbo:'涡轮增压',supercharged:'机械增压'})[box.aspiration]
    const aspirationTerms=({natural:'自然吸气 自吸 NA Naturally aspirated',turbo:'涡轮增压 Turbo',supercharged:'机械增压 Supercharger Supercharged'})[box.aspiration]
    const variable=box.variator||box.gearbox==='cvt'
    const shiftable=!variable&&box.gears.length>1
    const gears=variable?'CVT':shiftable?`${box.gears.length} 挡`:'单速'
    const summary=[power,aspiration,gears].filter(Boolean).join(' · ')
    const powerTerms=energy?.type==='EV'?'纯电 电动 纯电动':energy?.type==='ERS'?'混动 混合动力 油电混合':'燃油'
    const labels=[powerTerms,aspirationTerms,gears,variable?'无级变速 CVT':shiftable?'手动换挡 手动挡 手动档 拨片换挡 拨片':'单挡 单速'].filter(Boolean)
    return {power,shiftable,summary,labels,energy:energy?.type,gearCount:variable?null:box.gears.length}
  }
  const pickerSeatMarks=new Map()
  function updateSeat(item){
    const mark=pickerSeatMarks.get(item)
    if(!mark)return
    mark.textContent=!temporarySeats.has(item)?'':vehicleDrafts.seat.get(item)?.conflict?' · 坐姿暂存，本机已变化':' · 坐姿暂存'
  }
  const entries=items.map((item,index)=>{
    const button=document.createElement('button'),active=item===selected
    const entryKey=isCar?recordKey(track,item):recordKey(item,car)
    const {lap,unavailable}=knownLap(entryKey)
    const pending=pendingLaps.has(entryKey)
    const lapSource=unavailable?'本页最佳':pending?'暂存最佳':'个人最佳'
    const source=item.original?'原创':'演绎',category=type(item)
    const practice=isCar?null:trackPracticeInfo(item)
    const specs=isCar?carSpecs(item):null
    const labels=isCar?[item.brand+item.name,category,item.drive,driveNames[item.drive]??'',driveSearchTerms[item.drive]??'',...specs.labels]:[item.title,item.name,item.id,category,source,trackDistance(item),`${Math.round(item.length)} m`]
    if(isCar&&garageBrandNames[item.brand])labels.push(garageBrandNames[item.brand]+item.name)
    const cornerNames=practice?.corners.map(corner=>({...corner,label:compact(corner.mark.name??''),turn:compact(`T${corner.mark.turn??''}`)}))
    let matchedCorner=null
    const prefix=`#${String(index+1).padStart(2,'0')} ${active?'当前 · ':''}`
    button.className='choice'+(active?' active':'')
    button.style.overflowWrap='anywhere'
    if(active)button.setAttribute('aria-current','true')
    if(isCar)button.innerHTML=`<small>${prefix}${category}　·　${fidelity(item)}</small><b>${item.brand} ${item.name}</b><small>${item.hp} PS　${item.mass} KG　${item.drive}</small><small>${specs.summary}</small>`
    else{
      button.style.gridTemplateColumns='minmax(0,1fr) min(86px,36%)'
      button.innerHTML=`<span>${prefix}${item.title}</span><small>${item.name} · ${item.id}<br>${source} · ${category} · ${trackDistance(item)}</small><canvas aria-hidden="true" width="240" height="150"></canvas>`
      if(practice.all){
        const summary=document.createElement('small')
        const directions=[practice.left&&`左 ${practice.left}`,practice.right&&`右 ${practice.right}`].filter(Boolean)
        if(practice.timed)directions.push(`可计时 ${practice.timed}`)
        else directions.push('仅测弯心速度')
        summary.textContent=[`可练 ${practice.all} 处`,...directions].join(' · ')
        summary.style.gridColumn='1 / -1'
        button.append(summary)
      }
      matchedCorner=document.createElement('small')
      matchedCorner.style.gridColumn='1 / -1'
      button.append(matchedCorner)
      const preview=button.querySelector('canvas')
      preview.style.maxWidth='100%';preview.style.alignSelf='center'
      drawMap(preview,item,active)
    }
    let comparison=null,powerGap=0,paintUnreadable=false,paintColor=null,paintConflict=null,paintPending=false
    if(isCar){
      const {name,color,custom,unreadable}=carPaint(item)
      paintUnreadable=unreadable
      paintColor=color
      const temporary=temporaryPaint.has(item)
      paintPending=temporary
      paintConflict=vehicleDrafts.color.get(item)?.conflict??null
      const paint=document.createElement('span')
      paint.style.cssText=`display:inline-block;width:.85em;height:.85em;border-radius:50%;box-shadow:inset 0 0 0 1px #0003,0 0 0 1px #fff6;margin-right:.45em;background:${color}`
      paint.title=`${name}车漆 ${color}${unreadable?'（暂时无法读取本机车漆）':''}`
      paint.setAttribute('role','img')
      paint.setAttribute('aria-label',paint.title)
      button.querySelector('b').prepend(paint)
      if(custom||temporary)button.firstElementChild.append(` · ${name}${paintConflict?'（暂存，本机为'+paintPalette(item).get(paintConflict)+'）':temporary?'（暂存）':''}`)
      labels.push(`${name}车漆`,color,custom?'自选车漆':'原厂车漆')
      if(temporary)labels.push('暂存车漆')
      if(paintConflict)labels.push('车漆冲突')
      if(temporarySeats.has(item)){
        const mark=document.createElement('span')
        pickerSeatMarks.set(item,mark)
        updateSeat(item)
        button.firstElementChild.append(mark)
      }
      powerGap=Math.abs(powerPerTon(item)-referencePower)
      comparison=document.createElement('small')
      comparison.style.fontVariantNumeric='tabular-nums'
      button.append(comparison)
    }
    if(lap!==null||unavailable){
      const time=document.createElement('small')
      time.style.fontVariantNumeric='tabular-nums'
      time.style.gridColumn='1 / -1'
      time.textContent=lap===null?'本地纪录暂时无法读取':`${lapSource} ${format(lap)}${unavailable&&pending?' · 页面暂存':''}`
      button.append(time)
    }
    button.onclick=event=>{
      if(!activePicker()||!list.contains(button))return
      if(isCar?syncCarSelection():updateStoredTrack()){
        button.focus({preventScroll:true})
        markReplacement(button,`本机${kind}已变化，请重新确认选择。`)
        replacementNotice.dataset.reviewed='true'
        navigation.reveal(button)
        return
      }
      if(!event.pointerType&&reviewReplacement(button))return
      dialog.close()
      if(!active||!isCar&&(unsavedTrackSelection||savedCircuit!==track))choose(index)
      else if(isCar&&carPreferenceStatus!=='ready')updateCarSelection(true)
      if(practice)pickedPractice=practice.suggestion??(active?lastPractice:null)
    }
    return {button,item,category,lap,entryKey,unavailable,paintUnreadable,paintColor,paintConflict,paintPending,lapSource,pending,comparison,powerGap,practice,specs,cornerNames,matchedCorner,label:labels.map(compact).join(' '),number:index+1}
  })
  if(isCar){
    const notice=document.createElement('small')
    notice.id='carPreferenceStatus'
    notice.setAttribute('role','status')
    notice.textContent=carPreferenceNotice()
    notice.hidden=!notice.textContent
    get('pickerPendingLaps').parentElement.after(notice)
  }
  if(entries.some(entry=>entry.pending))get('pickerPendingLaps').textContent=' · 暂存成绩参与比较，与已读取的本地成绩取较快值。刷新或关闭前，可在车库的「辅助与圈速暂存」中重试保存。'
  const paintUnavailable=entries.some(entry=>entry.paintUnreadable),lapsUnavailable=entries.some(entry=>entry.unavailable)
  const refreshSubject=(paint,laps)=>paint?laps?'车漆和圈速纪录':'车漆':'圈速纪录'
  if(paintUnavailable||lapsUnavailable){
    refreshLaps.hidden=false
    refreshLaps.textContent='重读'+refreshSubject(paintUnavailable,lapsUnavailable)
    lapNotice.hidden=false
    lapNotice.textContent=paintUnavailable?'部分车漆无法读取，暂按上次读取的颜色或原厂色显示和筛选。请允许浏览器访问存储后重试。':'本地纪录读取不完整，请允许浏览器访问存储后重试。'
    if(entries.some(entry=>entry.unavailable&&entry.lap===null))lapFilter.add(new Option('读取失败','unavailable'))
  }
  const activeEntry=entries.find(entry=>entry.item===selected)
  const pendingPaintCount=entries.filter(entry=>entry.paintPending).length
  let pendingPaintOutdated=false
  if(pendingPaint){
    pendingPaint.textContent=`查看暂存车漆（${pendingPaintCount} 辆）`
    retryPaintBatch.textContent=`重试保存暂存车漆（${pendingPaintCount} 辆）`
  }
  const referenceLap=activeEntry.lap
  function gapLabel(seconds,reference){
    const gap=Math.abs(seconds-reference)
    const tolerance=Number.EPSILON*Math.max(1,seconds,reference)*8
    const boundary=Math.round(gap*2000)/2000
    const difference=Math.abs(gap-boundary)<=tolerance?boundary:gap
    if(difference<.001)return '不足 0.001 秒'
    const clock=format(difference)
    return clock.startsWith('0:')?`${clock.slice(2).replace(/^0(?=\d)/,'')} 秒`:clock
  }
  function relativeLap(seconds,reference,label){
    const gap=seconds-reference
    return gap===0?`与${label}持平`:`比${label}${gap>0?'慢':'快'} ${gapLabel(seconds,reference)}`
  }
  const recorded=entries.filter(entry=>entry.lap!==null).length
  if(isCar&&recorded>=2){
    order.add(new Option('最快圈速优先','best'))
    if(referenceLap!==null)order.add(new Option('最快优先 · 与当前车比圈速','currentLap'))
  }
  order.setAttribute('aria-description',isCar?
    '可按编号、最近实际驾驶、功率质量比、功率、车重或同条件最佳圈速排序。与当前车比圈速时，同条件个人最佳作为基准；条件由上方显示。':
    '可按编号、最近实际驾驶、短圈、长圈、可练弯道数或接近当前赛道的圈长排序。')
  const lapOrder=()=>order.value==='best'||order.value==='currentLap'
  const sortValues=new Set(Array.from(order.options,option=>option.value))
  const sortFallback=isCar&&recorded>=2?'best':'0'
  const saved=session[key]
  if(saved){
    search.value=saved.query
    if(saved.selection)search.setSelectionRange(...saved.selection)
    filter.value=saved.category
    detailFilter.value=saved.detail??''
    if(powerFilter)powerFilter.value=saved.power??''
    order.value=saved.sort
    lapFilter.value=saved.lap
    remembered=entries[saved.position]?.button??null
  }
  let emptyTarget=reset,recoveryField=null,composing=false,lastQuery='',hint=null
  let keyboardNavigation=!fromPad&&session.keyboardNavigation===true
  const fallbackFilter=()=>lastFilter===search&&!keyboardNavigation?lastSelect:lastFilter
  const recoveryActions=[reset,relax,undo]
  function describeEmptyTarget(){
    const destination=lastFilter===search?'搜索框':lastFilter.getAttribute('aria-label')
    for(const button of recoveryActions){
      if(button.hidden)continue
      const preview=button===undo?undo.title:''
      button.setAttribute('aria-description',preview+'没有匹配项，按上方向键返回'+destination+'。')
    }
  }
  current.parentElement.addEventListener('keydown',event=>{
    if(list.childElementCount||!recoveryActions.includes(event.target)||event.key!=='ArrowUp'||event.defaultPrevented||composing||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!activePicker())return
    event.preventDefault()
    if(event.repeat)return
    navigation.restore(lastFilter,null)
  })
  function matchesPower(entry,value=powerFilter?.value){
    if(!value)return true
    if(value==='shift'||value==='fixed')return entry.specs.shiftable===(value==='shift')
    return entry.specs.power===value
  }
  function numericTerm(term){
    const match=term.match(/^(<=|>=|<|>|=|≤|≥)?(\d+(?:\.\d+)?)(ps|马力|kg|千克|挡|档|km|公里|m|米|(?:ps|马力)\/(?:吨|t))$/i)
    if(!match)return null
    const [,operator,amount,unit]=match
    const field=unit.toLowerCase()
    const ratio=field.includes('/')
    const carField=ratio||['ps','马力','kg','千克','挡','档'].includes(field)
    if(carField!==isCar)return null
    const expected=['km','公里'].includes(field)?Number((Number(amount)*1000).toFixed(6)):Number(amount)
    if(!Number.isFinite(expected))return ()=>false
    return entry=>{
      const value=!isCar?Math.round(entry.item.length):ratio?Number(powerPerTon(entry.item).toFixed(1)):['ps','马力'].includes(field)?entry.item.hp:
        ['kg','千克'].includes(field)?entry.item.mass:entry.specs.gearCount
      if(value===null)return false
      if(operator==='<'||operator==='>')return operator==='<'?value<expected:value>expected
      if(operator==='<='||operator==='≤')return value<=expected
      if(operator==='>='||operator==='≥')return value>=expected
      return value===expected
    }
  }
  function offerRecovery(queryEntries,matchesLap,matchesDetail,withoutHistory,lastDrivenOnly,matchesHistory){
    const querySet=new Set(queryEntries)
    const remainingQuery=driveQuery?withoutDriveTerms():''
    const keepQuery=remainingQuery?new Set(withoutHistory):null
    const clearKeywords=8,clearHistory=32,showRecent=64
    const conditions=[
      [lapFilter,'纪录'],[detailFilter,detailName],[filter,'类别'],[search,'关键词'],
      [powerFilter,['shift','fixed'].includes(powerFilter?.value)?'换挡':'动力'],[search,'驾驶记录']
    ]
    const options=new Map()
    for(const entry of entries){
      const base=(matchesLap(entry)?0:1)|(filter.value&&entry.category!==filter.value?4:0)|(matchesPower(entry)?0:16)
      const add=mask=>options.set(mask,(options.get(mask)??0)+1)
      const retaining=base|(matchesDetail(entry,detailFilter.value)?0:2)
      const ignoring=base|(matchesDetail(entry,detailFilter.value,true)?0:2)
      if(querySet.has(entry))add(retaining)
      if(keepQuery?.has(entry))add(retaining|clearHistory)
      if(keepQuery&&matchesHistory(entry))add(ignoring|clearKeywords)
      if(lastDrivenOnly&&recentRanks.has(recentKey(entry.item))){
        if(!keepQuery||keepQuery.has(entry))add(retaining|showRecent)
        if(keepQuery)add(ignoring|showRecent|clearKeywords)
      }
      if(search.value)add(ignoring|(driveQuery?clearHistory:0)|(!driveQuery||keepQuery?clearKeywords:0))
    }
    const weight=mask=>conditions.reduce((count,field,index)=>count+((mask>>index)&1),mask&showRecent?1:0)
    const priority=mask=>(mask&clearKeywords?4:0)+(mask&clearHistory?2:mask&showRecent?1:0)
    const [mask]=[...options.keys()].sort((first,second)=>weight(first)-weight(second)||priority(first)-priority(second)||first-second)
    if(!mask)return
    const affected=conditions.filter((condition,index)=>mask&(1<<index))
    const removed=affected.map(([,name])=>name)
    const action=[removed.length?'取消'+removed.join('、'):'',mask&showRecent?'改看最近驾驶':''].filter(Boolean).join('，')
    relax.textContent=`${action}（${options.get(mask)} ${unit}）`
    emptyTarget=relax
    relax.onclick=()=>{
      if(!activePicker()||relax.hidden)return
      rememberFilters()
      for(const [field] of affected)if(field!==search)field.value=''
      if(mask&(clearKeywords|clearHistory|showRecent)){
        const historyTerm=!driveQuery||mask&clearHistory?'':lastDrivenOnly&&!(mask&showRecent)?'上次驾驶':'最近驾驶'
        search.value=[historyTerm,mask&clearKeywords?'':remainingQuery].filter(Boolean).join(' ')
      }
      fill()
      results.textContent+=' · 已'+action+'。可返回原筛选。'
      const target=list.querySelector('[tabindex="0"]')??emptyTarget
      navigation.restore(target,null)
    }
  }
  const driveTerm=term=>term==='最近驾驶'||term==='上次驾驶'
  function withoutDriveTerms(){
    const remaining=search.value.trim().split(/\s+/).filter(word=>!driveTerm(compact(word))).join(' ')
    return compact(remaining)?remaining:''
  }
  let pickerPress=null,reviewResult=null,movingKey=null
  const reviewNotice=document.createElement('small')
  reviewNotice.setAttribute('role','status')
  reviewNotice.hidden=true
  reviewNotice.textContent='唯一匹配项已变化，按回车先查看，再确认。'
  results.after(reviewNotice)
  const replacementNotice=document.createElement('small')
  replacementNotice.setAttribute('role','status')
  replacementNotice.style.gridColumn='1 / -1'
  function markReplacement(button,message='当前选项已变化，请先查看，再确认。'){
    delete replacementNotice.dataset.reviewed
    replacementNotice.textContent=message
    if(replacementNotice.parentElement!==button)button.append(replacementNotice)
  }
  function reviewReplacement(button){
    if(replacementNotice.parentElement!==button)return false
    if(document.activeElement!==button)button.focus({preventScroll:true})
    if(replacementNotice.dataset.reviewed)return false
    replacementNotice.dataset.reviewed='true'
    replacementNotice.textContent=`再次确认选择这${isCar?'辆车':'条赛道'}。`
    navigation.reveal(button)
    return true
  }
  function resetReplacement(){
    if(replacementNotice.parentElement&&replacementNotice.dataset.reviewed)markReplacement(replacementNotice.parentElement)
  }
  list.addEventListener('focusout',resetReplacement)
  list.addEventListener('focusin',event=>{
    if(replacementNotice.parentElement!==event.target)replacementNotice.remove()
  })
  const searchHelp=search.getAttribute('aria-description')
  function updateReview(){
    if(reviewResult)reviewNotice.textContent=replacementNotice.parentElement===reviewResult.button?'选项或本机选择已变化，按回车先查看，再确认。':'唯一匹配项已变化，按回车先查看，再确认。'
    reviewNotice.hidden=!reviewResult||document.activeElement!==search
    search.setAttribute('aria-description',reviewResult?`${examples}${reviewNotice.textContent}`:searchHelp)
  }
  search.addEventListener('focus',updateReview)
  search.addEventListener('blur',()=>{reviewNotice.hidden=true})
  function fill(snapshot=null){
    pickerPress=null
    if(snapshot)movingKey=null
    replacementNotice.remove()
    clearLocation()
    const missingSort=order.selectedIndex<0
    if(missingSort)order.value=sortFallback
    const restoredRead=lapFilter.selectedIndex<0
    if(restoredRead)lapFilter.value=''
    lastQuery=search.value
    const query=search.value.normalize('NFKC').trim()
    const joined=isCar?query.replace(/#\s+(?=[a-f\d]{6}(?:\s|$))/gi,'#'):
      query.replace(/(^|\s)t\s*0*([1-9]\d*[a-z]?)(?=\s|$)/gi,'$1T$2')
    const words=joined.replace(/([<>])\s+=/g,'$1=').replace(/([#<>≤≥=])\s+(?=\d)/g,'$1')
      .replace(/(ps|马力)\s*\/\s*(吨|t)(?=\s|$)/gi,'$1/$2')
      .replace(/(\d)\s+(?=(?:ps|马力|kg|千克|挡|档|km|公里|m|米)(?:\/|\s|$))/gi,'$1').split(/\s+/)
    const terms=[],constraints=[]
    driveQuery=false
    let lastDrivenOnly=false,ratioQuery=false
    for(const word of words){
      const condition=numericTerm(word),term=compact(word)
      if(isCar&&/^#[a-f\d]{6}$/i.test(word))constraints.push(entry=>entry.paintColor===word.toLowerCase())
      else if(/^#\d+$/.test(word))constraints.push(entry=>entry.number===Number(word.slice(1)))
      else if(condition){
        constraints.push(condition)
        if(word.includes('/'))ratioQuery=true
      }
      else if(driveTerm(term)){
        driveQuery=true
        lastDrivenOnly||=term==='上次驾驶'
      }
      else if(isCar&&(term==='ev'||term==='ers'))constraints.push(entry=>entry.specs.energy===term.toUpperCase())
      else if(term)terms.push(term)
    }
    if(needsHistory()&&!recentRanks)showDrives(drivenHistory())
    const turnNumber=term=>!isCar&&/^t[1-9]\d*[a-z]?$/.test(term)
    const withoutHistory=entries.filter(entry=>{
      entry.named=null
      if(!query)return true
      if(!driveQuery&&!terms.length&&!constraints.length||!constraints.every(condition=>condition(entry)))return false
      const missing=[]
      for(const term of terms){
        if(codes?.has(term)){
          if(entry.item.id.toLowerCase()!==term)return false
        }else if(turnNumber(term)||!entry.label.includes(term))missing.push(term)
      }
      if(!missing.length)return true
      entry.named=entry.cornerNames?.filter(candidate=>missing.every(term=>turnNumber(term)?candidate.turn===term:candidate.label.includes(term)))
      return !!entry.named?.length
    })
    const matchesHistory=entry=>lastDrivenOnly?recentRanks.get(recentKey(entry.item))===0:recentRanks.has(recentKey(entry.item))
    const queryEntries=driveQuery?withoutHistory.filter(matchesHistory):withoutHistory
    const candidates=queryEntries.filter(entry=>!filter.value||entry.category===filter.value)
    const matchesLap=entry=>{
      if(!lapFilter.value)return true
      if(lapFilter.value==='recorded')return entry.lap!==null
      return entry.lap===null&&entry.unavailable===(lapFilter.value==='unavailable')
    }
    const matchesDetail=(entry,value,ignoreQuery=false)=>{
      if(!value)return true
      if(isCar)return entry.item.drive===value
      return !ignoreQuery&&entry.named?entry.named.some(corner=>corner[value]):entry.practice[value]>0
    }
    conflictsFor=entry=>{
      const missingQuery=!queryEntries.includes(entry)
      const missingKeywords=!withoutHistory.includes(entry)
      const conflicts=[]
      if(missingQuery&&lastDrivenOnly&&recentRanks.has(recentKey(entry.item))&&!matchesHistory(entry)){
        const relaxed=missingKeywords?'最近驾驶':['最近驾驶',withoutDriveTerms()].filter(Boolean).join(' ')
        conflicts.push([search,missingKeywords?'上次驾驶、关键词':'上次驾驶',relaxed])
      }
      else if(missingQuery&&!missingKeywords)conflicts.push([search,'驾驶记录',withoutDriveTerms()])
      else if(missingQuery&&driveQuery&&matchesHistory(entry))conflicts.push([search,'关键词',lastDrivenOnly?'上次驾驶':'最近驾驶'])
      else if(missingQuery)conflicts.push([search,driveQuery?'驾驶记录、关键词':'关键词'])
      if(filter.value&&entry.category!==filter.value)conflicts.push([filter,'类别'])
      if(!matchesDetail(entry,detailFilter.value,missingKeywords))conflicts.push([detailFilter,detailName])
      if(!matchesPower(entry))conflicts.push([powerFilter,'动力或换挡'])
      if(!matchesLap(entry))conflicts.push([lapFilter,'圈速纪录'])
      return conflicts
    }
    locateConflicts=conflictsFor(activeEntry)
    resetLocate()
    const categories=new Map([['',0]])
    for(const entry of queryEntries){
      if(!matchesLap(entry)||!matchesPower(entry)||!matchesDetail(entry,detailFilter.value))continue
      categories.set('',categories.get('')+1)
      categories.set(entry.category,(categories.get(entry.category)??0)+1)
    }
    for(const option of filter.options)option.textContent=`${option.value||allCategories}（${categories.get(option.value)??0}）`
    const compatible=candidates.filter(entry=>matchesPower(entry))
    if(powerFilter){
      const choices=candidates.filter(entry=>matchesLap(entry)&&matchesDetail(entry,detailFilter.value))
      for(const option of powerFilter.options){
        const count=choices.filter(entry=>matchesPower(entry,option.value)).length
        option.textContent=`${powerLabels[option.value]}（${count}）`
      }
    }
    const eligible=compatible.filter(matchesLap)
    const unrestricted=eligible.length
    for(const option of detailFilter.options){
      const count=eligible.filter(entry=>matchesDetail(entry,option.value)).length
      option.textContent=`${detailLabels.get(option.value)}（${count}）`
    }
    const available=compatible.filter(entry=>matchesDetail(entry,detailFilter.value))
    const withLap=available.filter(entry=>entry.lap!==null).length
    const unreadable=available.filter(entry=>entry.unavailable&&entry.lap===null).length
    lapFilter.options[1].textContent=`有纪录（${withLap}）`
    lapFilter.options[2].textContent=`无纪录（${available.length-withLap-unreadable}）`
    if(lapFilter.options[3])lapFilter.options[3].textContent=`读取失败（${unreadable}）`
    const matches=lapFilter.value?available.filter(matchesLap):available
    if(matches.length||!snapshot)recoveryField=null
    if(compareLaps){
      const canCompare=withLap>=2&&!lapOrder()
      compareLaps.hidden=!withLap||!['','recorded'].includes(lapFilter.value)||!canCompare&&matches.length===withLap
      compareLaps.textContent=`${withLap>=2?'对比最佳圈速':'只看有纪录'}（${withLap} 辆）`
      compareLaps.onclick=()=>showRecorded(withLap)
    }
    driveNotice()
    if(!isCar)for(const entry of matches){
      const corners=entry.named??entry.practice.corners
      entry.matchingCorners=corners.filter(corner=>corner[detailFilter.value||'all'])
    }
    for(const button of recoveryActions)button.removeAttribute('aria-description')
    emptyTarget=reset
    if(!matches.length)offerRecovery(queryEntries,matchesLap,matchesDetail,withoutHistory,lastDrivenOnly,matchesHistory)
    relax.hidden=emptyTarget!==relax
    if(relax.hidden)relax.onclick=null
    if(!isCar)order.querySelector('[value="corners"]').textContent=({left:'可练左弯多优先',right:'可练右弯多优先',timed:'计时弯段多优先'})[detailFilter.value]||'可练弯道多优先'
    if(lapOrder())matches.sort((first,second)=>(first.lap??Infinity)-(second.lap??Infinity)||first.number-second.number)
    else if(order.value==='recent'){
      matches.sort((first,second)=>(recentRanks.get(recentKey(first.item))??Infinity)-(recentRanks.get(recentKey(second.item))??Infinity)||first.number-second.number)
    }
    else if(order.value==='similar')matches.sort((first,second)=>first.powerGap-second.powerGap||Number(second.item===selected)-Number(first.item===selected)||first.number-second.number)
    else if(order.value==='power')matches.sort((first,second)=>second.item.hp-first.item.hp||first.item.mass-second.item.mass)
    else if(order.value==='mass')matches.sort((first,second)=>first.item.mass-second.item.mass||second.item.hp-first.item.hp)
    else if(order.value==='length')matches.sort((first,second)=>Math.abs(first.item.length-selected.length)-Math.abs(second.item.length-selected.length)||first.number-second.number)
    else if(order.value==='corners')matches.sort((first,second)=>second.matchingCorners.length-first.matchingCorners.length||first.item.length-second.item.length||first.number-second.number)
    else if(+order.value)matches.sort((first,second)=>+order.value*(first.item.length-second.item.length))
    const alternative=order.value==='similar'||order.value==='length'?matches.find(entry=>entry.item!==selected):null
    const previous=entries[snapshot?.position]
    const nearest=snapshot?.rank>=0?matches[Math.min(snapshot.rank,matches.length-1)]:null
    const target=matches.find(entry=>entry.button===(previous?.button??remembered))??nearest??alternative??matches[0]
    reviewResult=matches.length===1&&snapshot&&(snapshot.review||snapshot.count!==1||previous!==target)?target:null
    if(target&&previous&&(snapshot.replacement||previous!==target))markReplacement(target.button)
    missingResult=!target&&previous&&driveQuery?{position:snapshot.position,rank:snapshot.rank,offset:snapshot.field?snapshot.resultOffset:snapshot.offset}:null
    if(previous){
      remembered=target?.button??null
      resultOffset=previous===target?(snapshot.field?snapshot.resultOffset:snapshot.offset):null
    }
    const leader=lapOrder()&&withLap>=2&&matches[0]?.lap!=null?matches[0]:null
    const againstCurrent=order.value==='currentLap'
    const tied=leader?matches.filter(entry=>entry.lap===leader.lap).length:0
    list.replaceChildren(...matches.map((entry,index)=>{
      entry.button.tabIndex=entry===target?0:-1
      describeResult(entry.button,index,matches.length)
      const lastDrive=needsHistory()?recentRanks.get(recentKey(entry.item)):undefined
      const recentLabel=lastDrive===undefined?'':lastDrive===0?'上次驾驶':`最近驾驶 · 第 ${lastDrive+1} ${unit}`
      if(entry.comparison){
        const compareTime=(leader||againstCurrent)&&entry.lap!==null
        const comparingCar=carComparisons.includes(order.value)
        const details=[]
        if(ratioQuery&&!comparingCar)details.push(`${powerPerTon(entry.item).toFixed(1)} PS/吨`)
        if(compareTime&&againstCurrent){
          details.push(entry===activeEntry?'当前车 · 圈速基准':relativeLap(entry.lap,referenceLap,'当前车'))
        }else if(compareTime){
          const gap=entry.lap-leader.lap
          details.push(gap===0?(tied>1?'筛选内并列最快':'筛选内最快'):`距最快 ${gapLabel(entry.lap,leader.lap)}`)
        }else if(comparingCar)details.push(compareCar(entry.item))
        if(recentLabel)details.push(recentLabel)
        entry.comparison.hidden=!details.length
        entry.comparison.textContent=details.join(' · ')
      }
      if(entry.matchedCorner){
        const matched=entry.named||detailFilter.value?entry.matchingCorners:[]
        const distances=matched.map(corner=>corner.mark.distance%entry.item.length)
        const previousPick=lastPractice?.track===entry.item?lastPractice:null
        const previous=previousPick?distances.indexOf(previousPick.lastMatch):-1
        const first=previous<0?0:previous
        const named=matched[first]
        const criteria=[entry.named&&query,detailFilter.value&&detailLabels.get(detailFilter.value)].filter(Boolean).join(' · ')
        const sameGroup=previous>=0&&previousPick.distances.length===distances.length&&distances.every((distance,index)=>distance===previousPick.distances[index])
        const selectedDistance=sameGroup?previousPick.selected:distances[first]
        entry.practice.suggestion=named?{track:entry.item,distances,selected:selectedDistance,lastMatch:distances[first],criteria,query,detail:detailFilter.value}:null
        const details=recentLabel?[recentLabel]:[]
        if(previousPick&&(!named||sameGroup&&selectedDistance!==distances[first])){
          const manual=entry.practice.corners.find(corner=>corner.mark.distance%entry.item.length===previousPick.selected)
          details.push('保留练习目标')
          if(manual?.mark.turn)details.push(`T${manual.mark.turn}`)
          if(manual?.mark.name)details.push(manual.mark.name)
          details.push(`${Math.round(previousPick.selected)} m`)
          if(named)details.push('组外手选，可返回匹配弯道')
        }else if(named){
          const {mark}=named
          details.push(matched.length>1?`练习预选 ${first+1} / ${matched.length}`:'练习预选')
          if(mark.turn)details.push(`T${mark.turn}`)
          if(mark.name)details.push(mark.name)
          details.push(`${Math.round(distances[first])} m`)
          if(named.left||named.right)details.push(named.left?'左弯':'右弯')
          details.push(named.timed?'可计时':'测弯心速度')
        }
        if(order.value==='length'&&entry.item!==selected){
          const difference=entry.item.length-selected.length
          details.push(difference===0?'与当前赛道等长':`比当前赛道${difference>0?'长':'短'} ${Math.round(Math.abs(difference))} m`)
        }
        entry.matchedCorner.hidden=!details.length
        entry.matchedCorner.textContent=details.join(' · ')
      }
      return entry.button
    }))
    const missingDrives=isCar&&needsHistory()?history.cars.length-recentRanks.size:0
    if(matches.length){
      results.textContent=`显示 ${matches.length} / ${items.length} ${unit}`
      if(order.value==='recent'){
        const recentMatches=matches.filter(entry=>recentRanks.has(recentKey(entry.item))).length
        recentOnly.hidden=driveQuery||!recentMatches||recentMatches===matches.length
        recentOnly.textContent=`只看最近驾驶（${recentMatches} ${unit}）`
        if(recentMatches)results.textContent+=` · 前 ${recentMatches} 项按最近实际起步排序`
        else if(history.unavailable)results.textContent+=' · 暂按编号显示'
        else if(recentRanks.size)results.textContent+=' · 当前条件下没有近期驾驶记录，按编号显示'
        else results.textContent+=missingDrives?' · 暂按编号显示':' · 起步后会记录最近驾驶，暂按编号显示'
      }
    }
    else if(isCar&&query==='暂存车漆'&&!pendingPaintCount)results.textContent='当前没有仅在本页暂存车漆的车辆。'
    else if(driveQuery&&history.unavailable&&!recentRanks.size)results.textContent='暂时无法读取驾驶记录，请重试。'
    else if(driveQuery&&!history[historyKey].length)results.textContent=`本机还没有${kind}驾驶记录，实际起步后即可按最近驾驶筛选。`
    else if(isCar&&lastDrivenOnly&&!recentRanks.has(history.cars[0])&&recentRanks.size)results.textContent='上次驾驶的车型暂时无法匹配，已保留记录。搜索「最近驾驶」可查看其他记录。'
    else if(driveQuery&&!recentRanks.size)results.textContent=`近期驾驶的${kind}暂时无法匹配，已保留记录。`
    else if(!candidates.length)results.textContent=`没有匹配的${kind}，请更换关键词或调整类别。${query?examples:''}`
    else if(powerFilter?.value&&!compatible.length)results.textContent=`没有同时符合「${powerLabels[powerFilter.value]}」和其他条件的车辆。`
    else{
      const suggestions=[]
      if(available.length)suggestions.push(`不限纪录可显示 ${available.length} ${unit}`)
      if(unrestricted)suggestions.push(`不限${detailName}可显示 ${unrestricted} ${unit}`)
      results.textContent=suggestions.length?suggestions.join('，或改为')+'。':`同时取消${detailName}和纪录筛选可显示 ${compatible.length} ${unit}。`
    }
    if(missingDrives&&!lastDrivenOnly&&(matches.length||recentRanks.size))results.textContent+=` · ${missingDrives} 辆暂时无法匹配，已保留记录`
    if(!matches.length||order.value!=='recent')recentOnly.hidden=true
    if(pendingPaint){
      const retry=query==='暂存车漆'&&!filter.value&&!detailFilter.value&&!powerFilter.value&&!lapFilter.value
      pendingPaint.hidden=pendingPaintOutdated||!pendingPaintCount||retry
      retryPaintBatch.hidden=pendingPaintOutdated||!pendingPaintCount||!retry
    }
    if(leader){
      const fastest=tied>1?`${tied} 辆并列最快`:`最快 ${leader.item.brand} ${leader.item.name}`
      const temporary=matches.some(entry=>entry.lap===leader.lap&&entry.pending)
      results.textContent+=` · ${withLap} 辆参与比较，${fastest} ${format(leader.lap)}${temporary?'（含暂存）':''}`
    }
    if(missingSort)results.textContent+=lapOrder()?' · 当前车的圈速已不可用，已改为最快圈速优先。':' · 可用成绩不足两条，已恢复按编号排序。'
    if(restoredRead)results.textContent+=' · 读取失败的项目已恢复，改为不限纪录。'
    const comparing=isCar&&(lapFilter.value==='recorded'||!lapFilter.value&&lapOrder())
    const benchmark=leader??(comparing&&withLap===1&&matches[0]?.lap!=null?matches[0]:null)
    if(comparing&&!benchmark&&!withLap)results.textContent+=' · 当前条件下没有可用圈速。'
    if(benchmark&&!leader)results.textContent+=` · 筛选内仅 ${benchmark.item.brand} ${benchmark.item.name} 有同条件成绩，${benchmark.lapSource} ${format(benchmark.lap)}`
    if(againstCurrent&&benchmark&&(leader||benchmark!==activeEntry)){
      const faster=matches.filter(entry=>entry.lap!==null&&entry.lap<referenceLap).length
      const currentLabel=matches.includes(activeEntry)?'当前车':'筛选外当前车'
      results.textContent+=` · 以${currentLabel} ${selected.brand} ${selected.name} ${activeEntry.lapSource} ${format(referenceLap)} 为准，${faster} 辆更快`
    }else if(benchmark&&referenceLap===null){
      const reason=activeEntry.unavailable?'当前车的本地纪录无法读取':'当前车没有同条件成绩'
      results.textContent+=` · ${reason}，${leader?'差距以筛选内最快为准':'暂无可比较的圈速差'}`
    }else if(benchmark&&!matches.includes(activeEntry)){
      const other=leader?'筛选内最快':'候选车'
      const difference=relativeLap(referenceLap,benchmark.lap,other)
      results.textContent+=` · 筛选外当前车 ${selected.brand} ${selected.name} ${activeEntry.lapSource} ${format(referenceLap)}，${difference}`
    }else if(leader){
      const difference=leader.lap===referenceLap?tied>1?'并列最快':'最快':`距最快 ${gapLabel(referenceLap,leader.lap)}`
      results.textContent+=` · 当前车 ${activeEntry.lapSource} ${format(referenceLap)}，${difference}`
    }
    if(unreadable)results.textContent+=` · ${unreadable} ${unit}本地纪录无法读取，未计入有无纪录筛选`
    if(carComparisons.includes(order.value)&&matches.length&&!matches.some(entry=>entry.item===selected)){
      const baseline=order.value==='mass'?`${selected.mass} kg`:order.value==='power'?`${selected.hp} PS`:`${referencePower.toFixed(1)} PS/吨`
      results.textContent+=` · 当前车 ${selected.brand} ${selected.name} ${baseline}`
    }
    if(order.value==='length'&&matches.length)results.textContent+=` · 当前赛道 ${selected.title} ${trackDistance(selected)}`
    if(!isCar&&matches.length&&(detailFilter.value||order.value==='corners'||matches.some(entry=>entry.named))){
      results.textContent+=settings.race?' · 关闭比赛模式后可进入弯道练习':' · 在「路况与驾驶辅助」中选择弯道练习'
    }
    reset.hidden=!search.value&&!filter.value&&!detailFilter.value&&!powerFilter?.value&&!lapFilter.value&&order.value==='0'
    appliedFilters=pickerFields.map(field=>field.value)
    undoTarget=previousFilters
    while(undoTarget&&pickerFields.every((field,index)=>field.value===availableValue(field,undoTarget.values[index]))){
      if(undoTarget.reason&&entries[undoTarget.position]?.button!==target?.button)break
      undoTarget=undoTarget.prior
    }
    undo.hidden=!undoTarget
    if(undoTarget){
      undo.title='将恢复'+filterSummary(undoTarget)+'。'+undoHelp
      undo.setAttribute('aria-description',undo.title)
    }
    const priorReason=undoTarget?.prior?.reason
    const returnLabel={paint:'返回暂存车漆',laps:'返回圈速对比',locate:'返回定位结果'}
    undo.textContent=undoTarget?.reason==='search'?'恢复搜索词':returnLabel[priorReason]??(undoTarget?.reason==='laps'?'返回原筛选（退出圈速对比）':'返回原筛选')
    if(snapshot?.located&&target&&previous===target){
      if(target.item===(isCar?changedCarPreference:savedCircuit))showLocation(target.button)
      else{
        markReplacement(target.button,`本机${kind}选择已变化，请重新定位或确认此项。`)
        if(matches.length===1)reviewResult=target
      }
    }
    updateReview()
    if(!matches.length&&undoTarget?.reason)emptyTarget=undo
    if(!matches.length)describeEmptyTarget()
    if(resume){
      if(query!==resumedQuery||detailFilter.value!==lastPractice.detail)resumedQuery=null
      resume.hidden=(query===lastPractice.query||query===resumedQuery)&&detailFilter.value===lastPractice.detail&&list.contains(activeEntry.button)
    }
    if(!dialog.contains(document.activeElement))dialog.scrollTop=0
    else if(document.activeElement===search)navigation.reveal(search)
    if(hint)status(hasDrivingPad())
  }
  const currentName=isCar?`${car.brand} ${car.name}`:track.title
  current.setAttribute('aria-keyshortcuts','Control+Enter')
  current.setAttribute('aria-controls','list')
  function resetLocate(){
    confirmLocate=false
    current.textContent=`定位当前${kind}`
    current.title=`${current.textContent} ${currentName}（Ctrl + Enter）`
    current.setAttribute('aria-label',current.title)
  }
  current.addEventListener('blur',()=>{if(confirmLocate)resetLocate()})
  const clear=()=>{
    rememberFilters()
    search.value='';filter.value='';lapFilter.value='';lastField=null
    detailFilter.value=''
    if(powerFilter)powerFilter.value=''
    order.value='0'
    fill()
  }
  reset.title=`清空搜索、类别、${detailName}${isCar?'、动力或换挡':''}和纪录筛选，恢复按编号排序`
  reset.onclick=()=>{clear();navigation.restore(keyboardNavigation||!touchScreen.matches?search:current,null)}
  current.onclick=()=>{
    if(locateConflicts.length){
      if(!confirmLocate){
        confirmLocate=resultPosition()
        current.textContent=`当前${kind}「${currentName}」被${locateConflicts.map(([,name])=>name).join('、')}筛选隐藏，再次确认解除？`
        current.title='再次确认后可用「返回原筛选」、Ctrl+Z 或 ⌘+Z 恢复。'
        current.setAttribute('aria-label',current.textContent+current.title)
        current.focus({preventScroll:true})
        navigation.reveal(current)
        return
      }
      rememberFilters('locate',confirmLocate)
      for(const [field,,replacement=''] of locateConflicts)field.value=replacement
      fill()
    }
    activeEntry.button.focus({preventScroll:true})
    navigation.reveal(activeEntry.button)
  }
  const activePicker=()=>garagePicker?.list===list&&dialog.open&&list.isConnected
  let finishingInput=false,inputTimer=0,escapeHeld=false
  function finishInput(){
    clearTimeout(inputTimer)
    finishingInput=false
  }
  search.addEventListener('beforeinput',()=>{
    if(!composing&&!editingQuery)querySelection=searchSelection()
  })
  let clearSelection=null
  search.addEventListener('pointerdown',event=>{
    if(event.isPrimary&&event.button===0&&!composing)clearSelection=searchSelection()
  })
  search.addEventListener('pointercancel',()=>{clearSelection=null})
  search.addEventListener('click',()=>{clearSelection=null})
  search.oncompositionstart=()=>{
    finishInput()
    clearSelection=null
    if(!editingQuery)querySelection=searchSelection()
    composing=true
    movingKey=null
    clearPending()
    cancelPickerPress()
  }
  function applyQuery(retried=false,cleared=false){
    if(!editingQuery||cleared){
      rememberFilters(cleared?'search':'',resultPosition(),appliedFilters,querySelection)
      editingQuery=!cleared
    }
    lastFilter=search
    querySelection=null
    if(document.activeElement!==search){
      refreshResults(retried)
      return
    }
    fill()
    if(retried)driveNotice(true)
  }
  function completeInput(){
    composing=false
    if(!activePicker())return
    finishInput()
    finishingInput=true
    inputTimer=setTimeout(finishInput,0)
    if(search.value!==lastQuery){
      applyQuery(takeDeferredHistory())
    }else if(historyDeferred)reloadDrives()
  }
  search.oncompositionend=completeInput
  search.addEventListener('blur',()=>{
    escapeHeld=false
    queueMicrotask(()=>{
      if(composing&&document.activeElement!==search)completeInput()
      if(document.activeElement!==search){
        editingQuery=false
        querySelection=null
        clearSelection=null
      }
    })
  })
  search.oninput=event=>{
    if(event.isComposing||composing||!activePicker()||search.value===lastQuery)return
    const cleared=!search.value&&!finishingInput&&!!clearSelection
    if(cleared)querySelection=clearSelection
    clearSelection=null
    applyQuery(false,cleared)
  }
  let deferredField=null,pendingSelect=null
  function takeDeferredHistory(){
    if(!historyDeferred)return false
    const retried=!!deferredRetry
    deferredRetry=null
    historyDeferred=false
    recentRanks=null
    return retried
  }
  function commitSelect(){
    const field=pendingSelect
    pendingSelect=null
    if(!field||!activePicker())return
    if(field.value!==appliedFilters[pickerFields.indexOf(field)])changeField(field)
  }
  function changeField(field){
    const keyPress=movingKey?.owner===field?movingKey:null
    if(!keyPress?.saved&&field.value!==appliedFilters[pickerFields.indexOf(field)]){
      rememberFilters('',resultPosition(),appliedFilters)
      if(keyPress)keyPress.saved=true
    }
    lastField=field
    if(field!==order)lastFilter=lastSelect=field
    returnToResult=true
    if(field===order&&order.value!=='0')remembered=null
    const retried=takeDeferredHistory()
    fill()
    if(retried)driveNotice(true)
    deferredField=null
    if(document.activeElement!==field)return
    if(editingPicker())deferredField=field
    else navigation.reveal(field)
  }
  for(const field of pickerFields)if(field!==search)field.onchange=()=>{
    pendingSelect=field
    if(document.activeElement!==field||!selectOpen())commitSelect()
  }
  const navigation=pickerNavigation(search,list,()=>emptyTarget,()=>activePicker()&&!composing,()=>!reviewResult||replacementNotice.parentElement===reviewResult.button,field=>{
    if(field!==document.activeElement||!selectOpen())return false
    deferredField=field
    return true
  })
  fill(saved)
  list.addEventListener('focusin',()=>{if(reviewResult){reviewResult=null;updateReview()}})
  hint=document.createElement('small')
  hint.setAttribute('role','status')
  hint.style.cssText='display:block;font:normal clamp(11px,1.5vw,12px)/1.45 sans-serif;margin-top:4px;text-wrap:balance;overflow-wrap:anywhere'
  get('title').append(hint)
  const holding=document.createElement('small'),meter=document.createElement('progress'),instruction=document.createElement('span')
  holding.style.cssText='display:block;font-size:12px;line-height:1.4;overflow-wrap:anywhere'
  holding.hidden=true
  meter.max=650;meter.setAttribute('aria-label','长按确认进度')
  meter.style.cssText='width:min(25vw,120px);margin-right:8px;accent-color:var(--accent)'
  holding.append(meter,instruction)
  hint.after(holding)
  let pending=null,noticeTimer=0,filterShortcut=false
  instruction.setAttribute('role','status')
  function clearPending(){
    clearTimeout(noticeTimer)
    pending=null
    holding.hidden=true
    hint.hidden=!hint.textContent
  }
  function selectOpen(){
    return canDetectMenuPicker&&document.activeElement?.matches('select:open')
  }
  function editingPicker(){
    return composing&&document.activeElement===search||selectOpen()
  }
  function held(now){
    if(pendingSelect&&!selectOpen())commitSelect()
    if(historyDeferred&&!editingPicker())reloadDrives()
    if(deferredField&&!editingPicker()){
      if(document.activeElement===deferredField)navigation.reveal(deferredField)
      deferredField=null
    }
    if(!pending)return false
    const {code,started,target,single,label}=pending
    const down=menuPadHeld(code)
    if(down==null||target!==document.activeElement||graphicsLost||document.hidden||!document.hasFocus()||editingPicker()){
      clearPending()
      return false
    }
    const duration=now-started
    if(single){
      if(duration>=2200){
        clearPending()
        close.focus({preventScroll:true})
        dialog.scrollTop=0
        filterShortcut=true
        meter.hidden=true
        instruction.textContent='已取消操作。短按前往筛选，长按确认关闭。'
        hint.hidden=true
        holding.hidden=false
        noticeTimer=setTimeout(clearPending,1800)
        return false
      }
      if(!down){
        clearPending()
        const labels=menuPadLabels(),bindings=pickerBindings(labels)
        if(labels[code]===label&&bindings.single&&bindings.step===code)action(duration>=meter.max?'hold':code,true,labels)
        return true
      }
      meter.hidden=false
      const ready=duration>=meter.max
      meter.value=ready?meter.max*(2200-duration)/(2200-meter.max):duration
      const message=ready?'松开确认，按住至进度清空可取消并转到关闭按钮':filterShortcut?'松开前往筛选，按住确认关闭':'松开移动，按住确认'
      meter.setAttribute('aria-valuetext',ready?'松开可确认，进度清空时取消':'按住至进度满可确认')
      if(instruction.textContent!==message)instruction.textContent=message
      hint.hidden=true
      holding.hidden=false
    }else if(!down)clearPending()
    else if(now>=pending.next){
      const labels=menuPadLabels()
      const {step,back,pages,single}=pickerBindings(labels)
      const direction=code===step?1:code===back?-1:pages.includes(code)?pages.length>1&&code===pages[0]?-1:1:0
      if(single||labels[code]!==label||!direction||!list.contains(target)||!(direction>0?target.nextElementSibling:target.previousElementSibling)){
        clearPending()
        return false
      }
      pending.next=now+(duration>1450?85:155)
      action(code,true,labels)
      if(pending)pending.target=document.activeElement
    }
    return false
  }
  const gestures=new AbortController()
  const capturePress={capture:true,signal:gestures.signal}
  const cancelPickerPress=()=>{pickerPress=null}
  dialog.addEventListener('cancel',event=>{
    if(activePicker()&&(selectOpen()||document.activeElement===search&&(composing||finishingInput||escapeHeld)))event.preventDefault()
  },{signal:gestures.signal})
  search.addEventListener('keydown',event=>{
    clearSelection=null
    if(event.defaultPrevented||!activePicker())return
    if(event.key==='Escape'&&!event.repeat)escapeHeld=composing||event.isComposing||event.keyCode===229||finishingInput
    if(composing||event.isComposing||event.keyCode===229)return
    if(event.key==='Escape'&&escapeHeld){
      event.preventDefault()
      return
    }
    if(finishingInput&&['Enter','ArrowUp','ArrowDown'].includes(event.key)){
      event.preventDefault()
      return
    }
    if(event.key!=='Escape'||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||!search.value)return
    event.preventDefault()
    if(event.repeat)return
    escapeHeld=true
    rememberFilters('search')
    search.value=''
    fill()
  },capturePress)
  search.addEventListener('keyup',event=>{
    if(event.key==='Escape')escapeHeld=false
    finishInput()
  },capturePress)
  const navigationKeys=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown','Enter',' '])
  const undoKey=event=>event.key.toLowerCase()==='z'&&event.ctrlKey!==event.metaKey&&!event.altKey&&!event.shiftKey
  const pressMatches=button=>pickerPress?.button===button&&!button.hidden&&pickerPress.label===button.textContent
  dialog.addEventListener('pointerdown',event=>{
    keyboardNavigation=false
    movingKey=null
    const button=event.target.closest('button')
    pickerPress=button&&event.isPrimary&&event.button===0?{button,id:event.pointerId,started:event.timeStamp,label:button.textContent}:null
  },capturePress)
  window.addEventListener('blur',cancelPickerPress,{signal:gestures.signal})
  for(const type of ['visibilitychange','wheel'])window.addEventListener(type,cancelPickerPress,capturePress)
  window.addEventListener('keydown',event=>{
    if(!event.repeat){
      keyboardNavigation=true
      cancelPickerPress()
      clearPending()
      movingKey=null
    }
    if(!activePicker()||event.isComposing||event.keyCode===229||selectOpen())return
    if(pendingSelect)commitSelect()
    if(!event.repeat&&event.target===search&&!list.childElementCount&&['ArrowDown','ArrowUp','Enter'].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey){
      lastFilter=search
      describeEmptyTarget()
    }
    if(event.repeat&&event.target!==search&&(event.key==='Enter'||event.key===' ')){
      event.preventDefault()
      return
    }
    if(!navigationKeys.has(event.key)&&!undoKey(event))return
    const owner=list.contains(event.target)?list:event.target
    if(!event.repeat)movingKey={key:event.key,owner}
    else if(movingKey?.key!==event.key||movingKey.owner!==owner)event.preventDefault()
  },capturePress)
  window.addEventListener('keyup',event=>{if(event.key===movingKey?.key)movingKey=null},capturePress)
  dialog.addEventListener('keyup',event=>{
    if(!activePicker()||event.key!==' '||event.target.tagName!=='BUTTON'||event.isComposing)return
    if(pickerPress?.key!==' '||!pressMatches(event.target))event.preventDefault()
    if(pickerPress?.key===' ')cancelPickerPress()
  },capturePress)
  dialog.addEventListener('pointercancel',event=>{
    if(pickerPress?.id===event.pointerId&&event.timeStamp>=pickerPress.started)cancelPickerPress()
  },capturePress)
  dialog.addEventListener('click',event=>{
    if(!activePicker()||!event.isTrusted||!event.pointerType)return
    const button=event.target.closest('button')
    if(!button)return
    const press=pickerPress
    if(press?.id===event.pointerId&&event.timeStamp>=press.started){
      const matches=pressMatches(button)
      cancelPickerPress()
      if(matches)return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  },capturePress)
  let paintChanged=false,lapsChanged=false
  function announcePickerChanges(paint,laps){
    if(!activePicker()||!paint&&!laps)return
    paintChanged||=paint
    lapsChanged||=laps
    const changed=refreshSubject(paintChanged,lapsChanged)
    const focused=document.activeElement
    const restoreScroll=preserveListScroll()
    clearPending()
    refreshLaps.hidden=false
    refreshLaps.textContent='更新'+refreshSubject(paintChanged||paintUnavailable,lapsChanged||lapsUnavailable)
    lapNotice.hidden=false
    lapNotice.textContent=`其他页面已更改${changed}，更新后将按当前条件重新排列。`
    if(paint&&pendingPaintCount&&entries.some(entry=>entry.paintPending!==temporaryPaint.has(entry.item)))pendingPaintOutdated=true
    if(pendingPaintOutdated){
      lapNotice.textContent+='暂存车漆数量已变化，请先更新列表。'
      pendingPaint.hidden=retryPaintBatch.hidden=true
      if(focused===pendingPaint||focused===retryPaintBatch)navigation.restore(refreshLaps,null)
    }
    restoreScroll?.()
  }
  function changedPaint(entry){
    if(entry.paintPending!==temporaryPaint.has(entry.item))return true
    if(entry.paintConflict!==(vehicleDrafts.color.get(entry.item)?.conflict??null))return true
    const paint=carPaint(entry.item)
    return paint.color!==entry.paintColor||paint.unreadable!==entry.paintUnreadable
  }
  window.addEventListener('storage',event=>{
    if(!isCar&&(event.key===null||event.key==='apex6.track'))updateStoredTrack()
    const paint=isCar&&entries.some(entry=>preferenceChanged(event.key,'color',entry.item)&&changedPaint(entry))
    const laps=event.key===null||entries.some(entry=>event.key.endsWith('.'+entry.entryKey))
    announcePickerChanges(paint,laps)
  },{signal:gestures.signal})
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return
    if(isCar)announcePickerChanges(entries.some(changedPaint),false)
    else updateStoredTrack()
    reloadDrives()
  },{signal:gestures.signal})
  dialog.addEventListener('keydown',event=>{
    if(!activePicker()||event.defaultPrevented)return
    const onAction=event.target.tagName==='BUTTON'&&event.target!==close
    const onFilter=event.target.tagName==='SELECT'&&pickerFields.includes(event.target)
    if((onAction||onFilter)&&undoKey(event)){
      if(composing||finishingInput||editingPicker()||event.isComposing||event.keyCode===229||undo.hidden)return
      event.preventDefault()
      if(!event.repeat)undo.click()
      return
    }
    if((event.key==='Enter'||event.key===' ')&&event.target.tagName==='BUTTON'&&!event.ctrlKey&&!event.altKey&&!event.metaKey){
      if(composing||event.isComposing||event.keyCode===229)return
      if(event.repeat||event.target!==close&&navigation.revealIfHidden(event.target))event.preventDefault()
      else if(event.key===' ')pickerPress={key:' ',button:event.target,label:event.target.textContent}
      return
    }
    if(event.key!=='Enter'||!event.ctrlKey||event.shiftKey||event.altKey||event.metaKey||composing||finishingInput||selectOpen()||event.isComposing||event.keyCode===229)return
    event.preventDefault()
    if(!event.repeat)current.click()
  },{signal:gestures.signal})
  function reloadDrives(retryResult=null){
    if(!activePicker())return
    if(pendingSelect&&!selectOpen())commitSelect()
    const focused=document.activeElement
    historyDeferred=!!pendingSelect||editingPicker()
    if(historyDeferred){
      deferredRetry=retryResult??deferredRetry
      return
    }
    retryResult??=deferredRetry
    deferredRetry=null
    const previous=history?.[historyKey]
    const fresh=needsHistory()?drivenHistory():null
    const unchanged=fresh&&recentRanks&&history.unavailable===fresh.unavailable&&
      previous.length===fresh[historyKey].length&&previous.every((id,index)=>id===fresh[historyKey][index])
    if(!fresh||unchanged){
      history=fresh??retryResult
      if(!fresh)recentRanks=null
      const restoreScroll=preserveListScroll()
      if(focused===retryDrives)clearPending()
      driveNotice(!!retryResult)
      if(focused===retryDrives&&retryDrives.hidden)navigation.restore(fallbackFilter(),null)
      else restoreScroll?.()
      return
    }
    showDrives(fresh)
    refreshResults(!!retryResult)
  }
  function refreshResults(retried){
    const focused=document.activeElement
    clearPending()
    const result=list.contains(focused)
    const restoreScroll=result?null:preserveListScroll()
    const recovery=focused===relax?relax.textContent:null
    const snapshot=resultPosition()
    fill(snapshot)
    if(retried)driveNotice(true)
    if(result){
      const message=restoreResult(snapshot)
      if(message)results.textContent+=' · '+message
    }else if(focused===relax&&relax.hidden&&list.childElementCount){
      restoreResult(snapshot)
    }else if(focused.tagName==='SELECT'&&pickerFields.includes(focused)){
      navigation.reveal(focused)
    }else if(pickerActions.includes(focused)&&focused.hidden||focused===relax&&recovery!==relax.textContent)navigation.restore(fallbackFilter(),null)
    else restoreScroll?.()
    const restored=document.activeElement
    if(list.contains(restored)&&focused!==restored&&replacementNotice.parentElement!==restored){
      markReplacement(restored)
      navigation.reveal(restored)
    }
  }
  const shortWindow=window.matchMedia('(max-height:420px)')
  const titleBar=dialog.querySelector('.bar')
  const originalPadding=titleBar.style.paddingBlock
  function placeHints(){
    titleBar.style.paddingBlock=shortWindow.matches?'6px':originalPadding
    if(shortWindow.matches)search.parentElement.before(hint)
    else holding.before(hint)
  }
  placeHints()
  shortWindow.addEventListener('change',placeHints,{signal:gestures.signal})
  close.addEventListener('blur',()=>{filterShortcut=false},{signal:gestures.signal})
  for(const event of ['pointerdown','wheel','visibilitychange'])window.addEventListener(event,clearPending,{capture:true,signal:gestures.signal})
  for(const event of ['input','change'])dialog.addEventListener(event,clearPending,{capture:true,signal:gestures.signal})
  function resetConfirmation(){
    movingKey=null
    escapeHeld=false
    recoveryField=null
    deferredField=null
    clearPending()
    resetLocate()
    resetReplacement()
  }
  window.addEventListener('blur',resetConfirmation,{signal:gestures.signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)resetConfirmation()},{signal:gestures.signal})
  let hadPad=false,padConnected=false
  function pickerShortcut(){
    if(!list.childElementCount)return emptyTarget
    const returning=reset.hidden||undoTarget?.reason||undoTarget?.prior?.reason
    return !undo.hidden&&returning?undo:current
  }
  function status(connected){
    if(padConnected&&!connected)resetConfirmation()
    padConnected=connected
    if(connected)hadPad=true
    else{filterShortcut=false;clearPending()}
    const labels=connected?menuPadLabels():null
    const bindings=labels?pickerBindings(labels):null
    if(!bindings?.single)filterShortcut=false
    const shortcut=pickerShortcut()
    let padHint=bindings?.hint
    if(bindings?.confirm&&undoTarget&&document.activeElement===undo){
      const confirm=bindings.single?'长按至进度满后松开':labels[bindings.confirm]
      padHint=confirm+' 恢复'+filterSummary(undoTarget)+'。'
    }else if(bindings?.tools.length&&shortcut!==current){
      if(list.childElementCount)padHint=padHint.replace('前往定位当前',`前往「${shortcut.textContent}」`)
      else padHint=padHint.replace(/列表中按 .*? 前往定位当前/,`无匹配项，可选「${shortcut.textContent}」`)
    }
    const message=filterShortcut?'短按前往筛选，长按确认关闭。':connected?padHint:hadPad?'手柄已断开，可用键盘或触屏继续。':''
    if(hint.textContent!==message){
      hint.textContent=message
      hint.hidden=!message||!holding.hidden
    }
  }
  function action(type,repeated=false,labels=menuPadLabels()){
    cancelPickerPress()
    movingKey=null
    const {step,back,tools,pages,confirm,cancel,single}=pickerBindings(labels)
    if(!repeated)clearPending()
    if(finishingInput||editingPicker())return
    if(pendingSelect)commitSelect()
    keyboardNavigation=false
    if(type===cancel){dialog.close();return}
    const buttons=list.children,focused=document.activeElement
    const target=list.querySelector('[tabindex="0"]')||buttons[0]
    const fields=[...pickerFields,...pickerActions,other,close].filter(field=>field!==search&&!field.hidden&&!field.disabled)
    const selected=Array.prototype.indexOf.call(buttons,focused)
    const focus=element=>{
      element?.focus({preventScroll:true})
      if(element===close)dialog.scrollTop=0
    }
    const moving=type===step||type===back||pages.includes(type)
    if(!repeated&&moving){
      const started=performance.now()
      if(single){
        pending={code:type,label:labels[type],started,target:focused,single:true}
        return
      }
      action(type,true,labels)
      const backward=type===back||pages.length>1&&type===pages[0]
      const crossedEdge=selected===(backward?0:buttons.length-1)
      if(selected>=0&&!crossedEdge&&list.contains(document.activeElement)&&focused!==document.activeElement){
        pending={code:type,label:labels[type],started,target:document.activeElement,next:started+430}
      }
      return
    }
    const adjust=direction=>{
      focused.selectedIndex=wrap(focused.selectedIndex+direction,focused.options.length)
      changeField(focused)
      if(single&&!buttons.length)recoveryField=focused
    }
    if(type===confirm){
      if((selected>=0||fields.includes(focused)&&focused!==close)&&navigation.revealIfHidden(focused))return
      if(focused===other){switchPicker(true);return}
      if(focused===reset){clear();focus(list.querySelector('[tabindex="0"]'));return}
      if(focused.tagName==='SELECT'&&fields.includes(focused)){adjust(1);return}
      if(selected>=0||pickerActions.includes(focused)||focused===close){focused.click();return}
      focus(target||emptyTarget)
      return
    }
    if(tools.includes(type)){
      const direction=tools.length>1&&type===tools[0]?-1:1
      const shortcut=pickerShortcut()
      const choices=[shortcut,...fields.filter(field=>field!==shortcut)]
      if(target)choices.push(target)
      const at=choices.indexOf(focused)
      const next=at<0?(direction>0?0:choices.length-1):wrap(at+direction,choices.length)
      focus(choices[next])
      return
    }
    if(pages.includes(type)){
      if(selected<0){focus(target||emptyTarget);return}
      const direction=pages.length>1&&type===pages[0]?-1:1
      const edge=direction<0?0:buttons.length-1
      focus(selected===edge?buttons[buttons.length-1-edge]:navigation.page(selected,direction))
      return
    }
    if(type!==step&&type!==back)return
    const direction=type===step?1:-1
    if(!buttons.length&&recoveryActions.includes(focused)&&direction<0&&(tools.length||focused===emptyTarget)){
      focus(fallbackFilter())
      return
    }
    if(!tools.length){
      if(single&&filterShortcut&&focused===close){focus(filter);return}
      if(!buttons.length&&(focused===search||single&&focused===recoveryField)){
        recoveryField=null
        focus(emptyTarget)
        return
      }
      const at=selected>=0?fields.length+selected:fields.indexOf(focused)
      const next=at<0?0:wrap(at+direction,fields.length+buttons.length)
      if(next<fields.length)focus(fields[next])
      else if(returnToResult&&direction>0&&selected<0&&target)focus(target)
      else focus(buttons[next-fields.length])
    }else if(focused.tagName==='SELECT'&&fields.includes(focused))adjust(direction)
    else if(selected>=0)focus(buttons[wrap(selected+direction,buttons.length)])
    else focus(target||emptyTarget)
  }
  garagePicker={list,action,status,dispose,held,reloadDrives,updateSeat,updateStoredCar}
  if(driveWrite)driveWrite.promise.then(data=>{if(data)reloadDrives()})
  hint.hidden=true
  status(hasDrivingPad())
  const restored=[...pickerFields,...pickerActions].find(field=>field.id===saved?.field&&!field.hidden&&!field.disabled)
  const paintPreview=saved?.paintPreview
  if(saved?.paintBatch){
    const {saved:count,conflicts,failed}=saved.paintBatch
    delete saved.paintBatch
    const messages=[`已保存 ${count} 辆车的车漆`]
    if(conflicts)messages.push(`${conflicts} 辆的本机车漆已变化，保留本页暂存。选车后进入细看可载入或覆盖`)
    if(failed)messages.push(`${failed} 辆仍未保存`)
    results.textContent+=` · ${messages.join('。')}。`
    navigation.restore(list.querySelector('[tabindex="0"]')??emptyTarget,null)
  }else if(paintPreview){
    delete saved.paintPreview
    const swatch=get('swatches').querySelector('[aria-pressed="true"]')
    const changed=paintPreview.item!==car||paintPreview.color!==swatch.dataset.color
    const pending=temporaryPaint.has(car)
    const filtered=paintPreview.visible&&!list.contains(activeEntry.button)
    lastField=filtered?emptyTarget===undo?undo:current:previewPaint
    if(changed||filtered||pending!==paintPreview.pending){
      const status=pending?'（本页暂存）':paintPreview.pending&&!changed?'（已保存到本机）':''
      results.textContent+=` · 当前车 ${currentName} · ${swatch.dataset.name}车漆${status}`
      if(filtered)results.textContent+=`，已不符合原筛选。可选择「${lastField.textContent}」。`
    }
    navigation.restore(lastField,filtered?null:saved.offset)
  }else if(saved?.refresh){
    const message=restoreResult(saved.refresh)
    const subject=refreshSubject(saved.refresh.paint,saved.refresh.laps)
    delete saved.refresh
    const update=paintUnavailable||lapsUnavailable?`已重读${subject}，部分${refreshSubject(paintUnavailable,lapsUnavailable)}仍无法读取。`:`已更新${subject}。`
    const action=emptyTarget===undo?'可返回原筛选。':''
    const condition=saved.lapContext===lapConditions()?'':`纪录条件已变为${lapConditions()}。`
    results.textContent+=` · ${update}${condition}${message}${action}`
  }else if(saved?.storedItem&&saved.storedItem!==(isCar?changedCarPreference:savedCircuit)){
    navigation.restore(current,null)
    results.textContent+=` · 本机${kind}选择已变化，请重新定位。`
  }else if(saved?.field===relax.id&&relax.hidden&&list.childElementCount){
    restoreResult({...saved,offset:saved.resultOffset})
  }else if(saved?.field===relax.id&&(relax.hidden||saved.recovery!==relax.textContent)){
    navigation.restore(fallbackFilter(),null)
  }else if(restored&&(restored!==search||!fromPad&&(keyboardNavigation||!touchScreen.matches))){
    lastField=restored
    returnToResult=pickerFields.includes(restored)
    navigation.restore(restored,saved.offset)
  }
  else if(saved&&remembered){
    const message=restoreResult({...saved,offset:saved.field?saved.resultOffset:saved.offset})
    if(message)results.textContent+=' · '+message
  }
  else if(fromPad&&saved)(list.querySelector('[tabindex="0"]')||emptyTarget).focus({preventScroll:true})
  else if(fromPad)current.click()
  else if(touchScreen.matches&&!keyboardNavigation)current.focus({preventScroll:true})
  else search.focus({preventScroll:true})
  function dispose(){
    dialog.removeEventListener('close',finishPicker)
    finishInput()
    gestures.abort()
    titleBar.style.paddingBlock=originalPadding
    clearPending()
    navigation.dispose()
    hint.remove();holding.remove()
    nextGarageHint=0
    if(garagePicker?.list===list)garagePicker=null
  }
  function finishPicker(){
    if(dialog.open&&list.isConnected&&garagePicker?.list===list)return
    dispose()
    if(!dialog.open&&!sim&&!loading&&!graphicsLost&&!inspecting&&(document.activeElement===document.body||document.activeElement===get('pickCar')||document.activeElement===get('pickTrack')))get('pick'+key).focus({preventScroll:true})
  }
  dialog.addEventListener('close',finishPicker)
}
function pickerNavigation(search,list,emptyTarget,canNavigate,canChoose,deferReveal){
  const plainKey=event=>!event.defaultPrevented&&!event.isComposing&&event.keyCode!==229&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey
  const buttons=list.children
  const counter=document.createElement('small')
  counter.style.cssText='margin-left:12px;font-size:14px;font-variant-numeric:tabular-nums'
  counter.setAttribute('aria-hidden','true')
  get('title').append(counter)
  search.onkeydown=event=>{
    if(!canNavigate()||!plainKey(event)||!['ArrowDown','ArrowUp','Enter'].includes(event.key))return
    event.preventDefault()
    if(event.repeat)return
    if(!buttons.length){emptyTarget().focus({preventScroll:true});return}
    if(event.key==='Enter'&&buttons.length===1&&canChoose())buttons[0].click()
    else if(event.key==='ArrowUp')list.lastElementChild.focus({preventScroll:true})
    else (list.querySelector('[tabindex="0"]')??buttons[0]).focus({preventScroll:true})
  }
  const bar=dialog.querySelector('.bar')
  const columnCount=()=>buttons.length>1&&buttons[0].offsetTop===buttons[1].offsetTop?2:1
  function page(index,direction){
    const step=direction*columnCount()
    const height=dialog.getBoundingClientRect().bottom-bar.getBoundingClientRect().bottom-8
    const origin=buttons[index].offsetTop
    let next=index
    while(buttons[next+step]){
      const distance=Math.abs(buttons[next+step].offsetTop-origin)
      if(distance>height&&next!==index)return buttons[next]
      next+=step
      if(distance>=height)return buttons[next]
    }
    if(next!==index)return buttons[next]
    return buttons[direction>0?buttons.length-1:0]
  }
  const revealIfHidden=field=>{
    const bounds=field.getBoundingClientRect()
    const top=bar.getBoundingClientRect().bottom,bottom=dialog.getBoundingClientRect().bottom
    if(bounds.top>=top&&bounds.bottom<=bottom)return false
    if(bottom>top&&bounds.top<=top+5&&bounds.bottom>=bottom-5)return false
    reveal(field)
    return true
  }
  const reveal=button=>{
    if(deferReveal(button))return
    const bounds=button.getBoundingClientRect()
    const top=bar.getBoundingClientRect().bottom+4,bottom=dialog.getBoundingClientRect().bottom-4
    if(bounds.top<top||bounds.height>bottom-top)dialog.scrollTop+=bounds.top-top
    else if(bounds.bottom>bottom)dialog.scrollTop+=bounds.bottom-bottom
  }
  const restore=(field,offset)=>{
    const focused=field===document.activeElement
    field.focus({preventScroll:true})
    if(Number.isFinite(offset)&&offset>=0){
      dialog.scrollTop+=field.getBoundingClientRect().top-bar.getBoundingClientRect().bottom-offset
      reveal(field)
    }else if(focused)reveal(field)
  }
  const rows=[search.parentElement,list.previousElementSibling]
  for(const row of rows)row.addEventListener('focusin',event=>reveal(event.target))
  list.addEventListener('focusin',event=>{
    const button=event.target
    counter.textContent=`${Array.prototype.indexOf.call(buttons,button)+1} / ${buttons.length}`
    list.querySelector('[tabindex="0"]').tabIndex=-1
    button.tabIndex=0
    button.style.outline='3px solid var(--accent)'
    button.style.outlineOffset='1px'
    reveal(button)
  })
  list.addEventListener('focusout',event=>{
    counter.textContent=''
    event.target.style.outline='';event.target.style.outlineOffset=''
  })
  list.onkeydown=event=>{
    if(!canNavigate()||!plainKey(event)||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(event.key))return
    event.preventDefault()
    const index=Array.prototype.indexOf.call(buttons,event.target)
    const columns=columnCount()
    if(event.key==='ArrowUp'&&index<columns){restore(search,null);return}
    if(event.key==='PageUp'||event.key==='PageDown'){
      page(index,event.key==='PageUp'?-1:1).focus({preventScroll:true})
      return
    }
    const next={ArrowUp:index-columns,ArrowDown:index+columns,ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:buttons.length-1}
    buttons[clamp(next[event.key],0,buttons.length-1)].focus({preventScroll:true})
  }
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{
    if(dialog.open&&(list.contains(document.activeElement)||rows.some(row=>row.contains(document.activeElement))))reveal(document.activeElement)
  })
  observer?.observe(bar);observer?.observe(dialog)
  return {reveal,revealIfHidden,restore,page,dispose:()=>observer?.disconnect()}
}
function measuredFov(height,distance){
  if(!Number.isFinite(height)||height<5||height>400||!Number.isFinite(distance)||distance<10||distance>600)return 0
  const angle=2*Math.atan(height/(2*distance))*180/Math.PI
  return angle>=10-1e-12&&angle<=110+1e-12?clamp(angle,10,110):0
}
function setupView(persist){
  const section=document.createElement('section')
  section.innerHTML=`<label class="row">驾驶舱视野<select id="projection" aria-controls="monitor"><option value="auto">随车速变化</option><option value="measured">按实际观看距离</option></select></label>
    <div id="monitor" hidden><label class="row" id="dimensionStepRow" hidden>手柄和方向键每次调整<select id="dimensionStep"><option value="0.1">0.1 厘米</option><option value="1" selected>1 厘米</option><option value="10">10 厘米</option></select></label>
    <label class="row">游戏画面高度（厘米）<input id="screenHeight" type="number" min="5" max="400" step="any" inputmode="decimal" enterkeyhint="next" aria-describedby="lens" required></label>
    <label class="row">眼睛到屏幕距离（厘米）<input id="eyeDistance" type="number" min="10" max="600" step="any" inputmode="decimal" enterkeyhint="done" aria-describedby="lens" required></label>
    <strong id="lens" role="status"></strong><p>用 ↑ ↓ 调整数值，回车从高度移到距离，再按回车完成。请量取游戏画面的实际高度，切换全屏后请重新测量。此模式固定视野，视角较窄时会保留车速显示。</p>
    <button id="correctView" type="button" hidden></button><button id="restoreView" type="button">恢复打开设置时的尺寸</button></div>`
  get('displaySettings').after(section)
  const projection=get('projection'),height=get('screenHeight'),distance=get('eyeDistance')
  const validDimensions=measuredFov(settings.screenHeight,settings.eyeDistance)
  const original=validDimensions?[settings.screenHeight,settings.eyeDistance]:[34,65]
  projection.value=settings.measured&&validDimensions?'measured':'auto'
  const restoreButton=get('restoreView'),done=get('ok')
  let lastDimension=height,beforeRestore=null
  function updateRestoreButton(){
    const target=beforeRestore||original
    const action=beforeRestore?'撤销尺寸恢复':'恢复打开设置时的尺寸'
    text('restoreView',`${action}（高 ${target[0]} 厘米，距离 ${target[1]} 厘米）`)
    restoreButton.disabled=height.valueAsNumber===target[0]&&distance.valueAsNumber===target[1]
  }
  function ratioBounds(field){
    const narrow=2*Math.tan(5*Math.PI/180),wide=2*Math.tan(55*Math.PI/180)
    const changingHeight=field===height
    const lower=changingHeight?distance.valueAsNumber*narrow:height.valueAsNumber/wide
    const upper=changingHeight?distance.valueAsNumber*wide:height.valueAsNumber/narrow
    const minimum=Math.max(Number(field.min),Math.ceil(lower*10)/10)
    const maximum=Math.min(Number(field.max),Math.floor(upper*10)/10)
    return {minimum,maximum}
  }
  function suggestDimension(field){
    const other=field===height?distance:height
    const {minimum,maximum}=other.validity.valid?ratioBounds(field):{minimum:Number(field.min),maximum:Number(field.max)}
    const current=field.valueAsNumber
    const fallback=field===height?original[0]:original[1]
    const value=clamp(Number.isFinite(current)?current:fallback,minimum,maximum)
    const label=field===height?'画面高度':'观看距离'
    const correct=get('correctView')
    text('correctView',`将${label}调至 ${value} 厘米`)
    correct.onclick=()=>{
      field.value=value
      field.dispatchEvent(new Event('input',{bubbles:true}))
      field.dispatchEvent(new Event('change',{bubbles:true}))
      const remaining=section.querySelector('input[aria-invalid="true"]')
      restoreMenuField(remaining||field)
      if(remaining)remaining.select()
    }
    return `垂直视野须在 10° 至 110° 之间。请将${label}调至 ${minimum} 至 ${maximum} 厘米。`
  }
  function preview(){
    const enabled=projection.value==='measured'
    if(!enabled&&get('monitor').contains(document.activeElement))restoreMenuField(projection)
    get('monitor').hidden=!enabled
    height.disabled=distance.disabled=!enabled
    const angle=measuredFov(height.valueAsNumber,distance.valueAsNumber)
    const badHeight=!height.validity.valid,badDistance=!distance.validity.valid
    const badRatio=enabled&&!badHeight&&!badDistance&&!angle
    height.setAttribute('aria-invalid',String(enabled&&(badHeight||badRatio)))
    distance.setAttribute('aria-invalid',String(enabled&&(badDistance||badRatio)))
    const invalid=badHeight?height:badDistance?distance:badRatio?lastDimension:null
    done.disabled=enabled&&!!invalid
    get('correctView').hidden=!enabled||!invalid
    if(!enabled)return null
    updateRestoreButton()
    const suggestion=invalid?suggestDimension(invalid):''
    const changed=!settings.measured||height.valueAsNumber!==settings.screenHeight||distance.valueAsNumber!==settings.eyeDistance
    const message=badHeight?'画面高度须为 5 至 400 厘米。':badDistance?'观看距离须为 10 至 600 厘米。':badRatio?suggestion:`${changed?'预览 · ':''}垂直视野 ${angle.toFixed(1)}°`
    text('lens',message)
    return invalid
  }
  function commit(focusError=false){
    const invalid=preview()
    if(invalid){
      if(focusError){
        restoreMenuField(invalid)
        invalid.select()
      }
      return false
    }
    const enabled=projection.value==='measured'
    if(enabled===settings.measured&&(!enabled||height.valueAsNumber===settings.screenHeight&&distance.valueAsNumber===settings.eyeDistance))return true
    settings.measured=enabled
    if(enabled){settings.screenHeight=height.valueAsNumber;settings.eyeDistance=distance.valueAsNumber}
    persist()
    preview()
    return true
  }
  function restore(dimensions){
    height.value=dimensions[0];distance.value=dimensions[1]
    preview()
  }
  restore(original)
  const calibration = bindDriverDisplayCalibration(get('monitor'),settings,persist)
  section.oninput=event=>{
    if(event.target===get('dimensionStep'))return
    if(event.target===height||event.target===distance){
      lastDimension=event.target
      beforeRestore=null
    }
    if(get('retryOptions').hidden)text('optionsSave','')
    preview()
  }
  section.onchange=event=>{if(event.target!==get('dimensionStep'))commit()}
  click('restoreView',()=>{
    const target=beforeRestore||original
    const current=[height.valueAsNumber,distance.valueAsNumber]
    beforeRestore=!beforeRestore&&height.validity.valid&&distance.validity.valid&&measuredFov(...current)?current:null
    restore(target)
    commit()
    restoreMenuField(lastDimension)
    lastDimension.select()
  })
  function finish(){
    if(done.disabled)commit(true)
    else done.click()
  }
  section.onkeydown=event=>{
    if(event.isComposing||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return
    if(event.target!==height&&event.target!==distance)return
    if(event.key==='ArrowUp'||event.key==='ArrowDown'){
      event.preventDefault()
      stepMenuField(event.target,event.key==='ArrowUp'?1:-1)
      return
    }
    if(event.key!=='Enter')return
    event.preventDefault()
    if(event.repeat)return
    if(event.target===height&&height.validity.valid){restoreMenuField(distance);distance.select()}
    else finish()
  }
  function discard(){
    const valid=measuredFov(settings.screenHeight,settings.eyeDistance)
    projection.value=settings.measured&&valid?'measured':'auto'
    height.value=valid?settings.screenHeight:original[0]
    distance.value=valid?settings.eyeDistance:original[1]
    preview()
    calibration.refresh()
  }
  return {commit,discard,finish}
}
let cornerList,pickedPractice=null
function practiceMarks({landmarks,length}){
  const stations=new Set()
  for(const mark of landmarks??[]){
    if(Number.isFinite(mark?.distance)&&mark.distance>=0&&mark.distance<=length)stations.add(mark.distance===length?0:mark.distance)
  }
  return [...stations].sort((first,second)=>first-second).map(distance=>practiceCorner(landmarks,distance,length))
}
function trackCorners(){
  const {landmarks,length}=track
  if(cornerList?.track===track&&cornerList.source===landmarks&&cornerList.length===length)return cornerList.marks
  const marks=practiceMarks(track)
  cornerList={track,source:landmarks,length,marks}
  return marks
}
function practicePreview(corner){
  const length=track.length,target=corner.distance%length
  const step=sim?.path.step??length/Math.round(length/3)
  const {distance,launch,launchIndex}=practiceLaunch(target,length,step)
  const segment=practiceWindow({corner,length,target,distance})
  const history=practicePreviewHistory({track,car,settings,step,corner,sim})
  const direction=corner.direction==='L'?'左弯':corner.direction==='R'?'右弯':''
  const start=segment.entry?'入弯点':`弯心前 ${Math.round(segment.lead)} m`
  const scope=segment.exit?`${start}至出弯点计时，约 ${Math.round(segment.end-segment.start)} m`:'仅记录弯心速度'
  let line=''
  if(target===0)line='弯心在计时线上'
  else if(segment.exit&&segment.end===length)line='出弯点在计时线上'
  else if(segment.exit&&(segment.start===length||segment.start===0))line='练习段从计时线开始'
  else if(segment.exit&&segment.start<length&&segment.end>length)line='练习段跨计时线'
  else if(launchIndex<0)line='起步后先过计时线'
  const approach=`沿赛道正向约 ${Math.round(distance-launch)} m 到弯心`
  return [direction,approach,scope,line,history].filter(Boolean).join(' · ')
}
function practiceMenu(parent,prepareStart){
  if(settings.race)return
  const marks=trackCorners()
  if(!marks.length)return
  const section=document.createElement('div')
  section.innerHTML='<label class="row">弯道练习<select id="practiceCorner" aria-describedby="practicePreview"></select></label><p id="practicePreview" aria-live="polite"></p><div class="buttons"><button id="practiceStart">从弯前起步</button></div><p>练习会重置车辆状态。首次过线后开始记录完整圈速。</p>'
  const select=section.querySelector('select')
  const focus=timedPracticeSection(sim),candidates=[]
  const byDistance=new Map(),turns=new Set(),repeated=new Set()
  for(const mark of marks){
    const label=mark.turn?`T${mark.turn}`:''
    const distance=mark.distance%track.length
    byDistance.set(distance,mark)
    if(label&&turns.has(label))repeated.add(label)
    if(label)turns.add(label)
    const station=distance||track.length
    const isCorner=/^[1-9][0-9]*[A-Z]?$/.test(mark.turn??'')||mark.name&&['L','R'].includes(mark.direction)
    const inSection=focus&&isCorner&&station>focus.start&&station<=focus.end
    if(inSection)candidates.push(distance)
    const prefix=inSection?`第 ${focus.segment} 段 · `:''
    select.add(new Option(`${prefix}${label?label+'　':''}${mark.name||'弯道'}　${Math.round(distance)} m`,distance))
  }
  function cornerLabel(distance){
    const mark=byDistance.get(distance)
    const label=mark?.turn?`T${mark.turn}`:''
    if(label&&!repeated.has(label))return label
    return `${label?label+'　':''}${Math.round(distance)} m`
  }
  let picked=pickedPractice?.track===track?pickedPractice:null
  if(sim&&picked)picked={...picked}
  const preferred=sim?.practiceTarget??picked?.selected??({US9:2465,US5:1911})[track.id]
  if(preferred!=null&&byDistance.has(preferred%track.length))select.value=String(preferred%track.length)
  if(sim?.practiceTarget!=null)text('restart','从起点重开')
  const button=section.querySelector('button'),preview=section.querySelector('#practicePreview')
  const updateProfile=mountCornerProfile(preview,sim?.path??prepareSelectedRoute())
  const startLabel=button.firstChild
  button.setAttribute('aria-describedby',preview.id)
  function chooseCorner(distance){
    if(Number(select.value)===distance)return
    select.value=String(distance)
    select.dispatchEvent(new Event('input',{bubbles:true}))
    select.dispatchEvent(new Event('change',{bubbles:true}))
  }
  let updateMatches
  if(picked){
    const status=document.createElement('small'),actions=document.createElement('div')
    status.id='practiceMatches'
    status.setAttribute('role','status')
    status.style.overflowWrap='anywhere'
    select.setAttribute('aria-describedby','practiceMatches practicePreview')
    actions.className='buttons'
    actions.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr));align-items:stretch;margin-block:6px'
    const targets=picked.distances
    const moves=new Map()
    function destination(direction){
      if(!direction)return picked.lastMatch
      const current=Number(select.value)
      const insertion=targets.findIndex(distance=>distance>=current)
      const position=insertion<0?targets.length:insertion
      const offset=direction<0?-1:Number(targets[position]===current)
      return targets[wrap(position+offset,targets.length)]
    }
    function jump(direction){
      const move=moves.get(direction),top=move.getBoundingClientRect().top
      chooseCorner(destination(direction))
      if(!direction)restoreMenuField(select)
      else{
        dialog.scrollTop+=move.getBoundingClientRect().top-top
        revealMenuField(move)
      }
    }
    for(const direction of targets.length>1?[-1,1,0]:[0]){
      const move=document.createElement('button')
      move.type='button'
      moves.set(direction,move)
      move.setAttribute('aria-describedby',status.id)
      move.onclick=()=>jump(direction)
      actions.append(move)
    }
    const clearMatches=document.createElement('button')
    clearMatches.type='button'
    clearMatches.textContent='清除练习筛选'
    clearMatches.onclick=()=>{
      pickedPractice=null
      picked=null
      updateMatches=null
      status.remove()
      actions.remove()
      select.setAttribute('aria-describedby','practicePreview')
      restoreMenuField(select)
    }
    actions.append(clearMatches)
    for(const action of actions.children)action.style.cssText='min-width:0;min-height:48px;line-height:1.4;padding:8px;overflow-wrap:anywhere;text-wrap:balance'
    preview.before(status,actions)
    updateMatches=()=>{
      const position=targets.indexOf(Number(select.value))
      const label=position<0?`当前弯道不在 ${targets.length} 个匹配项内`:`匹配 ${position+1} / ${targets.length}`
      status.textContent=`${picked.criteria} · ${label} · ${select.selectedOptions[0]?.textContent??''}`
      for(const [direction,move] of moves){
        const distance=destination(direction)
        const target=byDistance.get(distance)
        const name=cornerLabel(distance)
        const action=!direction?'回到上次匹配弯道':direction<0?'上一个匹配弯道':'下一个匹配弯道'
        move.textContent=`${action} · ${name}`
        const gap=wrap((distance-Number(select.value))*(direction||1),track.length)
        move.title=[target?.name,direction&&`沿赛道${direction<0?'向后':'向前'}约 ${Math.round(gap)} m`].filter(Boolean).join(' · ')
      }
      moves.get(0).hidden=position>=0
    }
  }
  let updateJump
  if(candidates.length){
    if(candidates[0]===0)candidates.push(candidates.shift())
    const jump=document.createElement('button')
    jump.type='button'
    const explanation=document.createElement('small')
    explanation.id='practiceReason'
    explanation.textContent=`${focus.reason}。本段有 ${candidates.length} 个可练弯道，分段计时无法确定具体失时点。`
    jump.setAttribute('aria-describedby',explanation.id)
    const nextCorner=()=>candidates[(candidates.indexOf(Number(select.value))+1)%candidates.length]
    updateJump=()=>{
      const distance=nextCorner()
      const target=byDistance.get(distance)
      const label=target?.turn?cornerLabel(distance):target?.name||cornerLabel(distance)
      jump.textContent=`第 ${focus.segment} 段 · ${Number(select.value)===distance?'当前弯道':'查看'} ${label}（${candidates.indexOf(distance)+1}/${candidates.length}）`
    }
    jump.onclick=()=>{
      chooseCorner(nextCorner())
      restoreMenuField(select)
    }
    section.prepend(explanation,jump)
  }
  const updateLabel=()=>{
    const corner=marks[select.selectedIndex]
    updateMatches?.()
    updateJump?.()
    preview.textContent=corner?practicePreview(corner):''
    updateProfile(corner)
    const repeat=sim?.practiceTarget!=null&&Number(select.value)===sim.practiceTarget%track.length
    const target=corner?cornerLabel(Number(select.value)):''
    startLabel.data=`${repeat?'再练这个弯':'从弯前起步'} · ${target}`
  }
  function rememberSelection(){
    if(!picked)return
    picked.selected=Number(select.value)
    if(picked.distances.includes(picked.selected))picked.lastMatch=picked.selected
  }
  select.onchange=()=>{
    rememberSelection()
    updateLabel()
  }
  if(parent.id==='toggles')parent.addEventListener('change',updateLabel)
  rememberSelection()
  updateLabel()
  button.onclick=()=>{
    if(select.selectedIndex<0||prepareStart&&!prepareStart())return
    const target=Number(select.value)
    if(picked)pickedPractice=picked
    if(sim)garage('restart')
    else dialog.close()
    start(target)
  }
  parent.after(section)
}
let optionsInput=null
const optionPadActions=new Set(['pause','mode','lost','prev','next','pickCar','pickTrack','trackPrev','trackNext'])
const menuHoldDuration=650
let menuPress=null,menuPressLatch=null,menuRepeat=null,lastMenuTick=0
function revealMenuField(field){
  if(!field||!dialog.open||!dialog.contains(field))return
  if(adjusting){
    const row=field.closest('.row')
    if(row&&row.offsetHeight+20<=dialog.clientHeight)row.scrollIntoView({block:'nearest'})
  }
  field.scrollIntoView({block:'nearest'})
  const top=dialog.querySelector('.bar').getBoundingClientRect().bottom+6
  const bounds=field.getBoundingClientRect()
  if(bounds.top<top)dialog.scrollTop+=bounds.top-top
}
function restoreMenuField(field){
  if(!field||!dialog.open||!dialog.contains(field)||field.disabled||field.closest('[hidden]'))return
  field.focus({preventScroll:true})
  if(document.activeElement===field)revealMenuField(field.closest('label.row')||field)
}
const guardedMenuActions=new Set(['restart','back','practiceStart','practiceContinue','practiceFix'])
const menuConfirmDelay=6000
let menuPadTarget=null,clearMenuPrompt=null
const menuPointers=new Set(),menuKeys=new Set()
const menuTaps=new Map()
const menuReleaseKeys=new Set(),menuReleasePointers=new Set()
let menuLostFocusTarget=null
const canDetectMenuPicker=globalThis.CSS?.supports?.('selector(select:open)')
function releaseMenuInputs(){
  for(const code of menuKeys)menuReleaseKeys.add(code)
  for(const pointer of menuPointers)menuReleasePointers.add(pointer)
  for(const [pointer,tap] of menuTaps){tap.blocked=true;menuReleasePointers.add(pointer)}
  menuPointers.clear()
  menuKeys.clear()
  for(const [pointer,tap] of menuTaps)setTimeout(()=>{if(menuTaps.get(pointer)===tap)menuTaps.delete(pointer)},650)
  clearMenuPrompt?.()
  cancelMenuPress()
}
function menuInputBusy(){
  return menuPointers.size>0||menuKeys.size>0||canDetectMenuPicker&&document.activeElement?.matches('select:open')
}
function menuTapControl(target){
  const control=target.closest('button,summary,label')
  return control?.tagName==='LABEL'&&control.control?.type!=='checkbox'?null:control
}
dialog.addEventListener('pointerdown',event=>{
  if(!get('pauseShortcuts')&&!get('toggles')||event.target.closest('select'))return
  if(event.button!==0)return
  if(!document.hidden&&document.hasFocus())menuReleasePointers.delete(event.pointerId)
  menuPointers.add(event.pointerId)
  const button=menuTapControl(event.target)
  const blocked=menuPointers.size>1||event.pointerType==='touch'&&!event.isPrimary||menuKeys.size>0
  if(blocked)for(const tap of menuTaps.values())tap.blocked=true
  if(button)menuTaps.set(event.pointerId,{button,blocked,start:event.timeStamp,viewport:paused?touchViewport():null})
  else menuTaps.delete(event.pointerId)
},true)
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,event=>{
  const {pointerId}=event
  const tap=menuTaps.get(pointerId)
  if(event.timeStamp<tap?.start)return
  menuPointers.delete(pointerId)
  if(menuReleasePointers.has(pointerId)){
    if(tap){
      tap.blocked=true
      if(type==='pointercancel')menuTaps.delete(pointerId)
      else setTimeout(()=>{if(menuTaps.get(pointerId)===tap)menuTaps.delete(pointerId)},650)
    }
    return
  }
  if(!tap)return
  if(type==='pointercancel'||!tap.button.contains(document.elementFromPoint(event.clientX,event.clientY)))tap.blocked=true
  if(tap.blocked&&document.activeElement===tap.button)menuPadTarget=tap.button
  if(type==='pointercancel'){menuTaps.delete(pointerId);return}
  setTimeout(()=>{if(menuTaps.get(pointerId)===tap)menuTaps.delete(pointerId)},600)
},true)
dialog.addEventListener('click',event=>{
  if(menuReleasePointers.has(event.pointerId)){
    menuReleasePointers.delete(event.pointerId)
    menuTaps.delete(event.pointerId)
    event.preventDefault()
    event.stopImmediatePropagation()
    return
  }
  const tap=menuTaps.get(event.pointerId)
  if(!tap||!event.pointerType)return
  if(event.timeStamp<tap.start){
    event.preventDefault()
    event.stopImmediatePropagation()
    return
  }
  menuTaps.delete(event.pointerId)
  if(tap.viewport&&viewportMoved(tap.viewport,touchViewport()))tap.blocked=true
  if(!tap.blocked&&tap.button===menuTapControl(event.target))return
  if(document.activeElement===tap.button)menuPadTarget=tap.button
  event.preventDefault()
  event.stopImmediatePropagation()
},true)
window.addEventListener('pointermove',event=>{
  if(menuPointers.size&&!event.buttons)menuPointers.delete(event.pointerId)
},true)
window.addEventListener('keyup',event=>{
  menuKeys.delete(event.code)
  if(menuReleaseKeys.delete(event.code)&&event.code==='Space'&&dialog.open&&dialog.contains(event.target))event.preventDefault()
},true)
window.addEventListener('pointercancel',event=>menuReleasePointers.delete(event.pointerId),true)
window.addEventListener('keydown',event=>{
  if(!menuReleaseKeys.has(event.code)||!dialog.open||!get('pauseShortcuts')&&!get('toggles'))return
  event.preventDefault()
  event.stopImmediatePropagation()
},true)
dialog.addEventListener('focusin',event=>{
  if(!menuKeys.has('Tab')||!get('pauseShortcuts')&&!get('toggles'))return
  const field=event.target
  if(!get('contents').contains(field))return
  requestAnimationFrame(()=>{
    if(document.activeElement===field)revealMenuField(field.closest('label.row')||field)
  })
})
dialog.addEventListener('focusout',event=>{
  if(dialog.open&&!event.relatedTarget&&dialog.contains(event.target)&&event.target!==dialog)menuLostFocusTarget=event.target
})
window.addEventListener('blur',()=>{
  const active=document.activeElement
  if(dialog.open&&dialog.contains(active)&&active!==dialog)menuLostFocusTarget=active
  releaseMenuInputs()
})
function restoreMenuFocus(){
  const field=menuLostFocusTarget
  menuLostFocusTarget=null
  if(document.hidden||!dialog.open||!field?.isConnected||field.disabled||field.closest('[hidden]'))return
  requestAnimationFrame(()=>{
    if(document.hidden||!document.hasFocus()||document.activeElement!==document.body&&document.activeElement!==dialog)return
    field.focus({preventScroll:true})
    if(document.activeElement===field&&get('pauseShortcuts'))revealPauseTarget(field)
  })
}
window.addEventListener('focus',restoreMenuFocus)
window.addEventListener('pageshow',restoreMenuFocus)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)restoreMenuFocus()})
document.addEventListener('visibilitychange',releaseMenuInputs)
dialog.addEventListener('close',releaseMenuInputs)
function guardMenuKeyboard(event){
  if(!dialog.open||!get('pauseShortcuts')&&!get('toggles'))return
  const target=event.target
  if(event.isComposing||event.altKey||event.metaKey||event.ctrlKey)return
  const activate=event.key==='Enter'||event.code==='Space'
  if(event.key==='Tab'||target.tagName!=='SELECT'&&(activate||event.key.startsWith('Arrow')))menuKeys.add(event.code)
  if(activate&&menuPointers.size)for(const tap of menuTaps.values())tap.blocked=true
  if(activate&&(event.repeat||menuPointers.size)&&target.matches('button,summary,input[type="checkbox"]')){
    event.preventDefault()
    return
  }
  if(!activate||!target.matches('button,summary,input[type="checkbox"]')||!get('contents').contains(target))return
  const bounds=target.getBoundingClientRect()
  const top=get('pauseShortcuts')?pauseReadingTop():dialog.querySelector('.bar').getBoundingClientRect().bottom
  const hidden=bounds.bottom<=top||bounds.top>=dialog.getBoundingClientRect().bottom
  const switching=menuPadTarget===target
  menuPadTarget=null
  if(!hidden&&(!switching||!guardedMenuActions.has(target.id)))return
  event.preventDefault()
  revealMenuField(target.closest('label.row')||target)
  if(!guardedMenuActions.has(target.id))return
  const hint=document.createElement('span')
  hint.setAttribute('role','status')
  hint.textContent=`${menuConfirmDelay/1000} 秒内再按一次确认 · `
  target.prepend(hint)
  if(get('pauseShortcuts'))revealPauseTarget(target)
  const expiry=setTimeout(()=>{
    clearMenuPrompt?.()
    if(document.activeElement===target)menuPadTarget=target
  },menuConfirmDelay)
  clearMenuPrompt=()=>{
    clearTimeout(expiry)
    hint.remove()
    clearMenuPrompt=null
  }
}
dialog.addEventListener('wheel',()=>{
  if(clearMenuPrompt){
    menuPadTarget=document.activeElement
    clearMenuPrompt()
  }
  if(pausePadFocus?.warning)clearPausePadFocus()
  cancelMenuPress()
},{passive:true})
dialog.addEventListener('keydown',event=>{if(!event.repeat)clearMenuPrompt?.()},true)
dialog.addEventListener('keydown',guardMenuKeyboard,true)
for(const type of ['pointerdown','focusout','close'])dialog.addEventListener(type,()=>{
  clearMenuPrompt?.()
  menuPadTarget=null
},true)
function cancelMenuPress(){
  menuPress?.progress.remove()
  menuPress=null
  menuRepeat=null
}
for(const event of ['focusout','close','pointerdown','keydown'])dialog.addEventListener(event,cancelMenuPress,true)
window.addEventListener('blur',cancelMenuPress)
document.addEventListener('visibilitychange',cancelMenuPress)
function startMenuPress(controls){
  if(menuPressLatch||document.hidden||!document.hasFocus())return
  lastMenuTick=performance.now()
  const focus=document.activeElement
  if(get('contents').contains(focus)){
    if(sim)focusPadField(focus)
    else revealMenuField(focus.closest('label.row')||focus)
  }
  const progress=document.createElement('progress')
  progress.max=menuHoldDuration
  progress.value=0
  const target=focus.getAttribute('aria-label')||focus.labels?.[0]?.firstChild?.textContent||focus.textContent
  const reading=pausePadFocus?.reading&&pausePadFocus.field===focus
  const action=reading?'长按翻页，到底后长按收起':focus.matches(reviewTableSelector)?'长按切换表格列':`长按确认${target}`
  progress.setAttribute('aria-label',get('contents').contains(focus)?action:'长按选择首项')
  progress.style.cssText='position:absolute;left:0;bottom:0;width:100%;height:4px;pointer-events:none'
  const bar=dialog.querySelector('.bar')
  if(paused&&(adjusting||getComputedStyle(bar).position==='static')){
    progress.style.top=`${dialog.scrollTop+dialog.clientHeight-5}px`
    progress.style.zIndex='3'
    dialog.append(progress)
  }else bar.append(progress)
  menuPressLatch=controls.single
  menuPress={code:controls.single,label:controls.increase,focus,start:performance.now(),progress}
}
function readMenuPress(){
  const now=performance.now()
  if(lastMenuTick&&now-lastMenuTick>400){
    cancelMenuPress()
    if(pausePadFocus?.warning)clearPausePadFocus()
  }
  lastMenuTick=now
  if(menuRepeat){
    const {code,focus,field,direction,label,at}=menuRepeat
    if(menuPadHeld(code)!==true||focus!==document.activeElement||!field.isConnected||field.disabled||!dialog.open||document.hidden||!document.hasFocus()||graphicsLost||loading||menuPadLabels()[code]!==label)menuRepeat=null
    else if(now>=at){
      const previous=field.value
      menuRepeat.at=now+140
      stepMenuField(field,direction)
      if(field.value===previous)menuRepeat=null
    }
  }
  if(!menuPressLatch)return
  const held=menuPadHeld(menuPressLatch)
  if(!held)menuPressLatch=null
  if(!menuPress)return
  const {code,label,focus,start,progress}=menuPress,controls=menuDirections()
  if(held==null||controls.single!==code||label!==controls.increase||focus!==document.activeElement||focus.disabled||!dialog.open||document.hidden||!document.hasFocus()||graphicsLost||loading){
    cancelMenuPress()
    return
  }
  const elapsed=now-start
  if(held&&elapsed<menuHoldDuration){progress.value=Math.max(0,elapsed);return}
  cancelMenuPress()
  return held?'next':'pickTrack'
}
function repeatMenuStep(controls,code,action){
  menuRepeat=null
  if(action!=='next'&&action!=='prev')return
  const focus=document.activeElement
  const field=focus.dataset.decrease?get(focus.dataset.decrease):focus
  if(field.type!=='range'&&field.type!=='number'||focus!==field&&action==='prev')return
  const direction=action==='prev'||focus!==field?-1:1
  lastMenuTick=performance.now()
  menuRepeat={code,label:controls.labels[code],focus,field,direction,at:lastMenuTick+440}
}
function menuDirections(){
  const labels=menuPadLabels()
  const moves=['pickCar','pickTrack','trackPrev','trackNext'].filter(code=>labels[code])
  let confirm=labels.next?'next':null,minus=labels.prev?'prev':null
  if(!confirm&&moves.length>1)confirm=moves.pop()
  if(!confirm&&minus&&moves.length){confirm=minus;minus=null}
  if(!moves.length&&(minus||confirm)){
    moves.push(minus||confirm)
    if(!minus)confirm=null
    minus=null
  }
  if(!minus&&moves.length>1)minus=moves.pop()
  const choose=moves.map(code=>labels[code]).filter(Boolean).join('、')
  const single=!confirm&&moves.length===1?moves[0]:null
  const select=single?`短按${choose}切换项目。`:choose?`${choose}切换项目。`:''
  const increase=single?`长按${choose} ${menuHoldDuration/1000} 秒`:confirm&&labels[confirm],decrease=minus&&labels[minus]
  const hint=!increase?`${select}请用键盘或触屏操作。`:decrease?`${select}${decrease}、${increase}调整，${increase}确认。`:`${select}${increase}调整或确认。`
  function action(code){
    if(!labels[code])return null
    if(code===confirm)return 'next'
    if(code===minus)return 'prev'
    if(!moves.includes(code))return null
    return moves.length>1&&(code==='pickCar'||code==='trackPrev')?'pickCar':'pickTrack'
  }
  return {labels,increase,decrease,select,hint,action,single}
}
function updatePadSteps(panel,enabled){
  if(!panel||panel.hasAttribute('data-pad-steps')===enabled)return
  panel.toggleAttribute('data-pad-steps',enabled)
  if(!enabled){
    for(const button of panel.querySelectorAll('[data-decrease]')){
      if(document.activeElement===button)restoreMenuField(get(button.dataset.decrease))
      button.remove()
    }
    return
  }
  for(const field of panel.querySelectorAll('input[type="number"],input[type="range"]')){
    const button=document.createElement('button')
    button.type='button'
    button.dataset.decrease=field.id
    const axis=seatAxes.find(item=>item.axis===field.id)
    button.textContent=axis?axis.less+axis.label:'减小'+field.labels[0].textContent.split('（')[0].trim()
    button.setAttribute('aria-controls',field.id)
    button.onclick=()=>stepMenuField(field,-1)
    field.closest('.row').after(button)
  }
}
function stepMenuField(current,direction){
  if(current.type==='range'){
    const previous=current.value
    if(direction<0)current.stepDown()
    else current.stepUp()
    if(previous===current.value)return
  }else if(current.tagName==='SELECT'){
    const choices=Array.from(current.options).filter(option=>!option.disabled)
    if(choices.length<2)return
    const selected=choices.indexOf(current.selectedOptions[0])
    current.selectedIndex=choices[wrap(selected+direction,choices.length)].index
  }else if(current.type==='number'){
    const value=current.valueAsNumber
    const step=get('dimensionStepRow').hidden?1:Number(get('dimensionStep').value)
    const next=Number.isFinite(value)?Number((value+direction*step).toFixed(6)):Number(settings[current.id])||Number(current.min)
    current.value=Math.min(Number(current.max),Math.max(Number(current.min),next))
    if(value===current.valueAsNumber)return
  }else return
  current.dispatchEvent(new Event('input',{bubbles:true}))
  current.dispatchEvent(new Event('change',{bubbles:true}))
}
function navigateOptions(type,oneWay=false){
  const fields=Array.from(get('contents').querySelectorAll('input,select,button')).filter(field=>!field.disabled&&!field.closest('[hidden]'))
  if(!fields.length)return
  const current=document.activeElement,index=fields.indexOf(current)
  const backwards=type==='pickCar'||type==='trackPrev'
  if(index<0||backwards||type==='pickTrack'||type==='trackNext'){
    const target=index<0?(backwards?fields.length-1:0):wrap(index+(backwards?-1:1),fields.length)
    fields[target].focus({preventScroll:true})
    return
  }
  const direction=type==='prev'?-1:1
  if(current.tagName==='BUTTON'){
    if(direction>0)current.click()
    return
  }
  if(current.type==='checkbox'){
    if(oneWay||current.checked!==(direction>0))current.click()
    return
  }
  stepMenuField(current,direction)
}
function retryGarageLaps(){
  const total=pendingLaps.size
  for(const [key,seconds] of pendingLaps){
    const {unavailable}=knownLap(key)
    if(!unavailable&&pendingLaps.has(key)&&save(key,seconds))pendingLaps.delete(key)
  }
  updateGarageLap()
  showGarageLapResult(total)
}
function showGarageLapResult(total){
  const status=get('pendingLapStatus'),retry=get('retryGarageLaps')
  if(!dialog.open||!status||!retry)return
  if(pendingLaps.size){
    status.textContent=`已保留 ${total-pendingLaps.size} 条，仍有 ${pendingLaps.size} 条仅在页面暂存。请允许浏览器存储数据或腾出空间后重试。`
    return
  }
  status.textContent='全部圈速已保存在本浏览器，同条件只保留更快的成绩。'
  if(document.activeElement===retry){
    status.tabIndex=-1
    restoreMenuField(status)
  }
  retry.hidden=true
}
function offerLapRetry(){
  if(!pendingLaps.size)return
  const status=document.createElement('p'),retry=document.createElement('button')
  status.id='pendingLapStatus'
  status.setAttribute('role','status')
  status.textContent=`有 ${pendingLaps.size} 条最佳圈速暂存在当前页面，刷新或关闭后会丢失。`
  retry.type='button'
  retry.id='retryGarageLaps'
  retry.textContent='重试保存全部圈速'
  retry.setAttribute('aria-describedby',status.id)
  retry.onclick=retryGarageLaps
  get('toggles').before(status,retry)
}
function addDrivingGuide(){
  const opener=document.createElement('button'),panel=document.createElement('section')
  opener.type='button'
  opener.textContent='操作与数据说明'
  panel.id='guidePanel'
  panel.hidden=true
  opener.setAttribute('aria-controls',panel.id)
  opener.setAttribute('aria-expanded','false')
  panel.innerHTML='<label class="row">说明主题<select id="guideTopic"></select></label><div id="guideText" role="region" aria-live="polite" style="max-height:32dvh;overflow:auto"></div><div class="buttons"><button type="button" id="guideRead"></button><button type="button" id="guideBack">返回设置</button></div>'
  get('toggles').before(opener,panel)
  const topic=get('guideTopic'),body=get('guideText'),more=get('guideRead'),topics=[]
  function updateRead(){
    const overflow=body.scrollHeight-body.clientHeight-body.scrollTop>1
    more.textContent=overflow?'继续阅读':topic.selectedIndex===topics.length-1?'回到首个主题':'下一主题'
  }
  function showTopic(){
    body.replaceChildren(...topics[topic.selectedIndex])
    body.setAttribute('aria-label',topic.selectedOptions[0].textContent)
    updateGuideBindings()
    body.scrollTop=0
    updateRead()
  }
  function toggle(){
    panel.hidden=!panel.hidden
    opener.setAttribute('aria-expanded',String(!panel.hidden))
    opener.textContent=panel.hidden?'操作与数据说明':'收起说明'
    if(panel.hidden){restoreMenuField(opener);return}
    if(!topics.length){
      const source=document.createElement('template')
      source.innerHTML=drivingGuide()
      for(const entry of source.content.children){
        if(entry.tagName==='B'){
          topic.add(new Option(entry.textContent))
          topics.push([])
        }else topics[topics.length-1].push(entry)
      }
      showTopic()
    }
    restoreMenuField(topic)
    revealMenuField(panel)
  }
  opener.onclick=get('guideBack').onclick=toggle
  topic.onchange=showTopic
  body.onscroll=updateRead
  more.onclick=()=>{
    if(body.scrollHeight-body.clientHeight-body.scrollTop>1){
      body.scrollTop+=Math.max(1,body.clientHeight-24)
      updateRead()
    }else stepMenuField(topic,1)
  }
}
function options(){
  open('路况与驾驶辅助',`<div id="toggles"></div>
    <section id="displaySettings">
      <div id="rendererChoice" hidden>
        <label class="row">图形后端<select id="rendererMode" aria-describedby="rendererStatus">
          <option value="auto">自动 · 优先 WebGPU</option><option value="webgl2">WebGL 2</option><option value="webgpu">WebGPU</option>
        </select></label>
        <div class="buttons"><small id="rendererStatus" role="status"></small><button id="rendererApply" hidden>重新载入并应用</button></div>
      </div>
      <details id="gpuReport"></details>
      <div class="buttons"><small id="hdStatus" role="status"></small><button id="hdRetry" hidden>重试高清资源</button></div>
      <label class="row">动态画质<input id="adaptive" type="checkbox"></label>
      <small>驾驶中按实际帧率调节分辨率、阴影、反射与模型细节。拍照时恢复所选上限。桌面精细模式自动匹配屏幕，拍照时长边最高 3840 像素。</small>
      <label class="row">渲染分辨率<select id="resolution" aria-describedby="renderSize">
        <option value="0">自动 · 根据屏幕与画质</option><option value="1920">1080p · 长边 1920</option>
        <option value="2560">1440p · 长边 2560</option><option value="3840">4K · 长边 3840</option>
      </select></label>
      <small id="renderSize" role="status"></small>
      <label class="row">画质<select id="pixels"><option value="0.8">流畅</option><option value="1.35">均衡</option><option value="2">精细</option></select></label>
      <label class="row">湿地倒影采样<select id="reflectionRate"><option value="full">完整分辨率</option><option value="fast">帧率优先 · 降低倒影采样</option></select></label>
      <label class="row">比赛中显示 FPS<input id="showFps" type="checkbox"></label>
    </section>
    <p>精细模式会定期更新车漆和玻璃的环境反射。关闭辅助制动后，请在参考线变红时自行刹车。不同辅助设置的成绩分开记录。</p><p id="optionsSave" role="status"></p><div class="buttons"><button id="retryOptions" hidden>重试保存</button><button id="ok" class="primary">完成</button></div>`)
  const retry=get('retryOptions'),done=get('ok')
  offerLapRetry()
  const {commit:commitView,discard:discardView,finish:finishView}=setupView(persist)
  const close=get('close')
  const practiceDecision=document.createElement('div')
  function dismissDecision(){
    const restoreFocus=!practiceDecision.hidden&&practiceDecision.contains(document.activeElement)
    practiceDecision.hidden=true
    if(restoreFocus)restoreMenuField(get('practiceStart'))
  }
  let savingFailed=false,warnedOnPress=false
  const rememberWarning=()=>{warnedOnPress=savingFailed}
  done.onpointerdown=rememberWarning
  close.addEventListener('pointerdown',rememberWarning)
  function saveOnHide(){
    if(document.hidden&&dialog.open&&done.isConnected)commitView()
  }
  document.addEventListener('visibilitychange',saveOnHide)
  function leaving(event){
    if(!done.isConnected)return
    const warned=event.detail>0?warnedOnPress:savingFailed
    if(!commitView()||warned||!savingFailed)return
    event.preventDefault()
    event.stopImmediatePropagation()
    restoreMenuField(retry)
  }
  dialog.addEventListener('cancel',leaving)
  close.addEventListener('click',leaving,true)
  const hint=document.createElement('p')
  hint.id='optionsPadHelp'
  hint.setAttribute('role','status')
  get('toggles').before(hint)
  addDrivingGuide()
  get('toggles').setAttribute('role','group')
  get('toggles').setAttribute('aria-label','驾驶辅助选项')
  get('toggles').setAttribute('aria-describedby',hint.id)
  let hadPad=hasDrivingPad(),lostPad=false,handledPad=false,highlight=null
  function clearHighlight(){
    if(!highlight)return
    highlight.element.style.outline=highlight.outline
    highlight.element.style.outlineOffset=highlight.offset
    highlight=null
  }
  function highlightOption(){
    clearHighlight()
    clearMenuPrompt?.()
    const current=document.activeElement
    if(!dialog.open||!dialog.contains(current)||current===dialog)return
    menuPadTarget=current
    const element=current.closest('label.row')||current
    highlight={element,outline:element.style.outline,offset:element.style.outlineOffset}
    element.style.outline='2px solid currentColor'
    element.style.outlineOffset='3px'
    revealMenuField(element)
  }
  dialog.addEventListener('pointerdown',clearHighlight,true)
  dialog.addEventListener('keydown',clearHighlight,true)
  dialog.addEventListener('focusout',clearHighlight)
  optionsInput=type=>{
    if(!type)handledPad=false
    if(type==='pause'||type==='mode'||type==='lost')cancelMenuPress()
    if(!dialog.open||!hint.isConnected)return
    if(document.hidden||!document.hasFocus()){
      clearHighlight()
      const message='请先返回游戏窗口，再操作驾驶设置。'
      if(hint.textContent!==message)hint.textContent=message
      return
    }
    const connected=hasDrivingPad()
    const changed=type==='lost'||connected!==hadPad
    if(changed){
      cancelMenuPress()
      clearHighlight()
      if(guardedMenuActions.has(document.activeElement?.id)){
        const cancel=get('practiceCancel')
        restoreMenuField(cancel&&!cancel.closest('[hidden]')?cancel:get('practiceCorner'))
      }
    }
    const step=get('dimensionStep')
    if(!connected&&document.activeElement===step)restoreMenuField(get('projection'))
    if(step.parentElement.hidden===connected)step.parentElement.hidden=!connected
    if(type==='lost'||hadPad&&!connected)lostPad=true
    if(connected)lostPad=false
    hadPad=connected
    const controls=menuDirections(),{pause,mode}=controls.labels
    updatePadSteps(get('monitor'),!!controls.increase&&!controls.decrease)
    if(!connected)clearHighlight()
    const shortcuts=(pause?`${pause}完成。`:'')+(mode?`${mode}退出。`:'')
    const reduce=controls.increase&&!get('monitor').hidden?(!controls.decrease?'选中尺寸按确认增加，选下方的“减小”按钮可减少。':'')+'按住可连续调整尺寸。':''
    const pad=connected?`手柄　${controls.hint}${reduce}${shortcuts}`:lostPad?'手柄已断开，可继续使用键盘或触屏。':''
    const message=pad+'Tab 切换，空格勾选，Esc 返回车库。退出时保留上次有效的尺寸。'
    if(hint.textContent!==message)hint.textContent=message
    if(!connected||changed||menuInputBusy())return
    const resolved=!type&&readMenuPress()
    if(resolved)type=resolved
    if(!type||handledPad)return
    handledPad=!resolved
    if(type==='pause')finishView()
    else if(type==='mode')close.click()
    else if(!resolved&&type===controls.single){highlightOption();startMenuPress(controls);return}
    else{
      const action=resolved?type:controls.action(type)
      if(!action)return
      const field=document.activeElement
      if(action==='next'&&field.tagName==='BUTTON'&&highlight?.element!==field){highlightOption();return}
      repeatMenuStep(controls,resolved?controls.single:type,action)
      navigateOptions(action,!controls.decrease)
    }
    highlightOption()
  }
  const activeInput=optionsInput
  dialog.addEventListener('close',()=>{
    clearHighlight()
    dialog.removeEventListener('pointerdown',clearHighlight,true)
    dialog.removeEventListener('keydown',clearHighlight,true)
    dialog.removeEventListener('focusout',clearHighlight)
    get('contents').removeEventListener('input',dismissDecision)
    document.removeEventListener('visibilitychange',saveOnHide)
    dialog.removeEventListener('cancel',leaving)
    close.removeEventListener('pointerdown',rememberWarning)
    close.removeEventListener('click',leaving,true)
    if(optionsInput!==activeInput)return
    optionsInput=null
    if(!loading&&!dialog.open&&!sim)get('conditions').focus({preventScroll:true})
  },{once:true})
  optionsInput()
  function persist(updateGarage=false){
    const saved=updateGarage?refresh():store()
    if(saved)dismissDecision()
    savingFailed=!saved
    const invalid=get('monitor').querySelector('[aria-invalid="true"]')
    if(saved&&document.activeElement===retry)restoreMenuField(invalid||done)
    retry.hidden=saved
    text('optionsSave',saved?(invalid?'其他设置已保存，请更正视野尺寸。':'设置已保存。'):'浏览器未能保存设置。改动在本次游戏中有效，可重试保存或仅本次使用。')
    done.textContent=saved?'完成':'仅本次使用'
    return saved
  }
  retry.onclick=()=>{
    if(!persist())text('optionsSave','重试失败。请确认浏览器允许本站使用本地存储，或选择仅本次使用。')
  }
  for(const [field,label] of [['wet','潮湿路面 · 降低轮胎抓地力'],['reflections','湿地反射 · 屏幕空间光线追踪'],['damage','碰撞车损 · 重新开赛修复'],['wear','轮胎磨损 · 影响极限抓地力'],['fuelSimulation','燃油消耗 · 汽油车和混动车，油尽后发动机停止输出'],['engineThermalSimulation','发动机冷却 · 过热时限制内燃机输出'],['assist','辅助制动 · 弯前自动收油和刹车'],['stability','车身稳定辅助'],['line','显示参考线 · 红色提示制动'],['sound','发动机与轮胎声音'],['spotterAudio','竞速并排提示音 · 左侧低音、右侧高音、双侧交替'],['bodyShade','车身环境遮蔽 · 后台光线追踪']]){
    const row=document.createElement('label');row.className='row';row.innerHTML=label+'<input type="checkbox">'
    const input=row.querySelector('input')
    input.checked=settings[field]
    input.onchange=()=>{
      settings[field]=input.checked
      if(field==='wet')prewarmSky(settings.wet)
      if(field==='bodyShade')syncBodyLighting()
      persist(true)
    }
    get('toggles').append(row)
    if(field==='fuelSimulation')mountRaceWind(get('toggles'),settings,()=>persist(true))
    if(field==='fuelSimulation')mountStartingFuel(get('toggles'),input,car,settings,()=>persist(true),track)
  }
  const tuning=mountRaceTuning(get('toggles'),settings,()=>persist(true),car.id)
  dialog.addEventListener('close',()=>tuning.destroy(),{once:true})
  raceOptics.bind(get('displaySettings'),settings,persist)
  const resolution=get('resolution'),quality=get('pixels'),rate=get('reflectionRate'),fps=get('showFps')
  const backend=get('rendererMode'),applyBackend=get('rendererApply')
  const actualBackend=canvas.dataset.renderer
  const fallback=actualBackend!==requestedRenderer
  const savedBackend=preferredRenderer
  hd.options()
  featureReport(get('gpuReport'),renderer,gpuDevice?.device)
  const autoQuality=get('adaptive')
  autoQuality.checked=settings.adaptive!==false
  autoQuality.onchange=()=>{settings.adaptive=autoQuality.checked;persist()}
  get('rendererChoice').hidden=!navigator.gpu&&!rendererPreview&&requestedRenderer==='webgl2'
  text('rendererStatus',fallback?'WebGPU 初始化失败，当前使用 WebGL 2':actualBackend==='webgpu'?'当前使用 WebGPU':'当前使用 WebGL 2')
  backend.value=rendererPreview?actualBackend:savedBackend
  backend.onchange=()=>{
    applyBackend.hidden=backend.value===savedBackend&&!fallback&&!rendererPreview
    applyBackend.textContent=fallback&&backend.value==='webgpu'?'重新尝试 WebGPU':'重新载入并应用'
  }
  backend.onchange()
  applyBackend.onclick=()=>{
    if(!commitView(true))return
    const previous=settings.renderer
    settings.renderer=backend.value
    if(!persist()){
      settings.renderer=previous
      text('optionsSave','无法保存图形后端，请再次点击“重新载入并应用”重试。')
      return
    }
    const next=new URL(location.href)
    if(rendererPreview)next.searchParams.delete('renderer')
    if(next.href===location.href)location.reload()
    else location.replace(next.href)
  }
  displayResolution()
  resolution.value=settings.resolution
  if(![.8,1.35,2].includes(settings.quality))quality.add(new Option('自定义 · '+settings.quality,settings.quality))
  quality.value=settings.quality
  resolution.onchange=quality.onchange=()=>{
    settings.resolution=Number(resolution.value)
    settings.quality=Number(quality.value)
    if(preparedRoute&&!sim&&!loading){prewarmSurvey(preparedRoute,settings);prewarmPavementHistory(preparedRoute,settings)}
    queueWetProgram()
    syncBodyLighting()
    resize();persist()
  }
  rate.value=settings.fastReflections?'fast':'full'
  rate.onchange=()=>{settings.fastReflections=rate.value==='fast';queueWetProgram();persist()}
  fps.checked=!!settings.showFps
  fps.onchange=()=>{settings.showFps=fps.checked;persist()}
  done.onclick=event=>{
    const warned=event.detail>0?warnedOnPress:savingFailed
    if(!commitView(true))return
    if(!warned&&savingFailed){restoreMenuField(retry);return}
    dialog.close()
  }
  practiceDecision.hidden=true
  practiceDecision.innerHTML='<p id="practiceWarning" role="status"></p><div class="buttons"><button id="practiceFix" aria-describedby="practiceWarning"></button><button id="practiceContinue" aria-describedby="practiceWarning"></button><button id="practiceCancel">取消启动</button></div>'
  let allowTemporary=false
  function prepareStart(){
    if(!dialog.open||!done.isConnected||loading||sim)return false
    const invalid=!commitView()
    if(!invalid&&(!savingFailed||allowTemporary))return true
    practiceDecision.hidden=false
    text('practiceWarning',invalid?'视野尺寸无效。请修改尺寸，或放弃这次输入，沿用上次有效的视野。':'设置未能写入浏览器。可以重试保存，或只在本次游戏中使用这些设置。')
    const fix=get('practiceFix'),proceed=get('practiceContinue')
    fix.textContent=invalid?'修改尺寸':'重试保存并开始练习'
    proceed.textContent=invalid?'放弃错误尺寸并继续':'仅本次使用并开始练习'
    fix.onclick=()=>{
      if(invalid){
        commitView(true)
        dismissDecision()
      }else if(persist())practiceStart.click()
      else{
        text('practiceWarning','重试失败。请确认浏览器允许本站使用本地存储，或仅本次使用并开始练习。')
      }
    }
    proceed.onclick=()=>{
      if(invalid)discardView()
      allowTemporary=!invalid
      try{practiceStart.click()}finally{allowTemporary=false}
    }
    restoreMenuField(fix)
    return false
  }
  practiceMenu(get('toggles'),prepareStart)
  const practiceStart=get('practiceStart')
  if(practiceStart){
    practiceStart.parentElement.after(practiceDecision)
    click('practiceCancel',()=>{dismissDecision();restoreMenuField(practiceStart)})
    get('contents').addEventListener('input',dismissDecision)
  }
  get('toggles').querySelector('input').focus({preventScroll:true})
}
function restoreGaragePreferences(){
  if(sim||loading||graphicsLost||!rig)return
  if(bodyLighting)syncBodyLighting()
  syncGaragePreference('color')
  syncGaragePreference('seat')
  updateGarageSeat()
}
function garage(destination:'garage'|'restart'='garage'){
  const restarting=destination==='restart'&&!loading&&!graphicsLost
  lapPacer=undefined
  gridStart?.dispose();gridStart=null
  raceOptics.release()
  hd.cockpit(false,renderer)
  adaptive.reset()
  delete canvas.dataset.scale
  nativeFrames=null
  delete canvas.frameStats
  endAdjustment()
  clearRaceMap(get('map'))
  releaseWetProgram()
  releaseDamageDrawables(scene)
  releaseDamageDrawables(cabinScene)
  dialog.close();sound(null,false);keys.clear()
  // Release the player's native material bindings while it is still part of
  // the race scene. The garage takes ownership of the CPU geometry below.
  if(renderer.isWebGPURenderer)renderer.releaseScene(rig.root,rig.root)
  rig.root.removeFromParent()
  // Keep the driver's CPU mesh for the next race. Three uploads it again
  // when the driver becomes visible, so the showroom needs no crew buffers.
  rig.body.userData.driver?.traverse(part=>part.geometry?.dispose())
  damageModel?.restore();particles?.dispose();reflections?.dispose();damageModel=particles=reflections=null
  probe?.dispose();probe=null;releaseDriveLight(rig)
  hd.sync({carId:car.id,body:rig.body,renderer})
  if(renderer.isWebGPURenderer){
    if(scene)renderer.releaseScene(scene)
    renderer.gpuDrivenRacing?.trim?.();renderer.gpuTrackParticles?.releaseStreams?.()
    if(cabinScene)renderer.releaseScene(cabinScene)
  }
  scene?.userData.sun?.shadow.dispose()
  if(cabin){
    dispose(cabin.root)
    cabin.dispose()
    cabin=null
  }
  cabinScene=null
  if(!renderer.isWebGPURenderer){
    releaseEnvironment(scene)
    renderer.renderLists.dispose()
  }
  speedPanel.hidden=false;rig.root.visible=true
  if(scene){
    scene.userData.dispose?.()
    dispose(scene)
  }
  sim=null;scene=null;opponents=[];paused=false;get('garage').hidden=false;get('hud').hidden=true
  // A restart has no garage frame. The error handler re-enters the regular garage.
  if(!restarting&&!graphicsLost)prepareEnvironment(studio)
  studio.add(rig.root);rig.root.position.set(0,0,0);rig.root.rotation.set(0,0,0);rig.body.rotation.set(0,0,0);rig.body.position.y=0;rig.animate(0,0,false)
  updateRaceFinish(rig,null)
  restoreGaragePreferences()
  updateGarageLap()
  if(!restarting)prepareRoute()
  dirty=true;view.clearViewOffset();resize()
}
function position(){return raceFinishPosition(sim)}
function resetCamera(){
  dirty=true
  sim.cameraSerial=(sim.cameraSerial??0)+1
  soundPending=true
  cameraYaw=sim.yaw;chaseBack=Infinity
  cabinLookYaw=0;cabinLookPitch=0
}
function pauseDrivingOptions(){
  const panel=document.createElement('section')
  panel.innerHTML='<label class="row">驾驶视角<select id="pauseCamera"></select></label><label class="row">四轮胎压与温度<select id="pauseHeat"><option value="0">收起</option><option value="1">展开</option></select></label><small id="pauseDrivingSave" role="status"></small>'
  get('restart').parentElement.after(panel)
  const camera=get('pauseCamera'),heat=get('pauseHeat')
  const touchSetting=document.createElement('label')
  touchSetting.className='row'
  touchSetting.innerHTML='屏幕驾驶键<select id="pauseTouchMode"><option value="auto">自动</option><option value="show">始终显示</option><option value="hide">隐藏</option></select>'
  get('pauseDrivingSave').before(touchSetting)
  const touchMode=get('pauseTouchMode')
  touchMode.value=touchChoice
  touchMode.options[0].textContent=touchScreen.matches?'自动（显示）':'自动（隐藏）'
  const layoutSetting=document.createElement('label')
  layoutSetting.className='row'
  layoutSetting.hidden=!touchVisible()
  layoutSetting.innerHTML='触屏布局<select id="pauseTouchLayout"><option value="0">左手转向</option><option value="1">右手转向</option></select>'
  touchSetting.after(layoutSetting)
  const layout=get('pauseTouchLayout')
  layout.value=String(+touchSwapped)
  const extraSetting=document.createElement('label')
  extraSetting.className='row'
  extraSetting.hidden=!touchVisible()
  extraSetting.innerHTML='<span>附加驾驶键<small>手刹'+(touchCanShift()?'、升降挡':'')+'</small></span><select id="pauseTouchExtras"><option value="auto">自动</option><option value="show">始终显示</option><option value="hide">收起</option></select>'
  layoutSetting.after(extraSetting)
  const extra=get('pauseTouchExtras')
  extra.value=touchExtras
  extra.options[0].textContent=fitsTouchExtras()?'自动（显示）':'自动（收起）'
  const touchSave=document.createElement('div')
  touchSave.innerHTML='<small id="touchSaveStatus" role="status"></small><button id="retryTouchSave" hidden>重试保存触屏设置</button>'
  extraSetting.after(touchSave)
  if(unsavedTouchOptions.size)saveTouchOptions()
  click('retryTouchSave',()=>{
    saveTouchOptions()
    if(!unsavedTouchOptions.size){
      text('touchSaveStatus','触屏设置已保存。')
      restoreMenuField(touchMode)
    }
  })
  cameraChoices.slice(0,cameraCount()).forEach((label,index)=>camera.add(new Option(label,index)))
  camera.value=String(settings.cam)
  heat.value=String(+settings.heat)
  panel.onchange=event=>{
    if(event.target===extra){
      touchExtras=extra.value
      setTouchVisibility()
      saveTouchOptions('touchExtras')
      if(!unsavedTouchOptions.size)text('touchSaveStatus',showTouchExtras()?'附加驾驶键已显示。':'附加驾驶键已收起。')
      dirty=true
      return
    }
    if(event.target===layout){
      touchSwapped=layout.value==='1'
      setTouchHands()
      saveTouchOptions('touchSwapped')
      if(!unsavedTouchOptions.size)text('touchSaveStatus',touchHands()+'。')
      dirty=true
      return
    }
    if(event.target===touchMode){
      touchChoice=touchMode.value
      setTouchVisibility()
      saveTouchOptions('touchMode')
      const hint=touchVisible()?'屏幕驾驶键已显示。':'屏幕驾驶键已隐藏，暂停后可重新显示。'
      if(!unsavedTouchOptions.size)text('touchSaveStatus',hint)
      dirty=true
      return
    }
    if(event.target===camera){settings.cam=+camera.value;resetCamera()}
    else if(event.target===heat)settings.heat=heat.value==='1'
    else return
    dirty=true
    text('pauseDrivingSave',store()?'':'浏览器未能保存。当前游戏会沿用这次调整。')
  }
}
function endAdjustment(returnToMenu=true){
  if(!adjusting)return
  const fromPad=!!pausePadFocus
  if(seatComparison){seatComparison=null;dirty=true}
  cancelMenuPress()
  clearPausePadFocus()
  updateStoredSeat=null
  commitSeat()
  if(settings.cam!==seatEntryCamera){
    settings.cam=seatEntryCamera
    resetCamera()
    dirty=true
  }
  adjusting=false;dialog.classList.remove('fit');get('hud').hidden=false
  get('seatPanel').remove();get('pausePanel').replaceWith(...get('pausePanel').children)
  if(!returnToMenu)return
  describeSeat(get('seat'))
  dialog.scrollTop=pauseScroll
  if(fromPad&&hasDrivingPad())focusPadField(get('seat'))
  else restoreMenuField(get('seat'))
}
function adjustSeat(){
  const fromPad=pausePadFocus?.field===get('seat')
  adjustmentInterrupted=false
  cancelMenuPress()
  clearPausePadFocus()
  const openingSeat={...seat}
  pauseScroll=dialog.scrollTop
  seatEntryCamera=settings.cam
  adjusting=true;settings.cam=1;resetCamera();get('hud').hidden=true
  const previous=document.createElement('div'),panel=document.createElement('div')
  previous.id='pausePanel';previous.hidden=true;previous.append(...get('contents').children)
  panel.id='seatPanel';dialog.classList.add('fit')
  panel.setAttribute('role','group')
  panel.setAttribute('aria-label','调整驾驶坐姿')
  panel.setAttribute('aria-describedby','seatPadHint seatStorage')
  panel.style.overflowWrap='anywhere'
  panel.innerHTML=seatAxes.map(({axis,label,min,max,step,less,more,unit})=>{
    const help=`向左${less}，向右${more}，每格 ${step}${unit==='cm'?'厘米':'度'}。按 0 恢复此项默认值。`
    return `<div class="row"><label for="${axis}">${label} <small>${unit}</small></label><input type="range" id="${axis}" min="${min}" max="${max}" step="${step}" aria-keyshortcuts="0" title="${help}"><output for="${axis}" aria-live="off"><button id="${axis}Value" type="button" aria-keyshortcuts="0" title="仅恢复${label}" style="min-width:3.4rem;padding-inline:2px;font-size:13px"></button></output></div>`
  }).join('')+`<div class="buttons"><button id="seatReset">恢复默认</button><button id="seatRestore">恢复打开时坐姿</button><button id="seatRetry" hidden>重试保存</button><button id="seatCancel" title="恢复进入面板时的坐姿并返回暂停菜单">取消调整</button><button id="seatDone" class="primary">完成</button></div><div id="seatStorage" role="status"></div><small id="seatPadHint" role="status"></small>`
  get('contents').append(previous,panel)
  const compare=document.createElement('button')
  compare.type='button'
  compare.id='seatCompare'
  compare.setAttribute('aria-keyshortcuts','V')
  compare.title='按 V 切换打开时与当前坐姿。对比只改变预览。'
  get('seatRestore').before(compare)
  const comparisonStatus=document.createElement('small')
  comparisonStatus.id='seatComparisonStatus'
  comparisonStatus.hidden=true
  comparisonStatus.style.gridColumn='1 / -1'
  compare.setAttribute('aria-describedby',comparisonStatus.id)
  function describeBaseline(){
    comparisonStatus.textContent=`${panel.dataset.loaded?'载入时':'打开时'}的坐姿 · `+seatAxes.map(field=>field.label+seatDescription(field,openingSeat[field.axis])).join('，')+'。对比时滑杆保留当前设置。'
  }
  describeBaseline()
  panel.prepend(comparisonStatus)
  const actions=panel.querySelector('.buttons')
  actions.style.gridColumn='1 / -1'
  actions.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,6.25rem),1fr))'
  for(const id of ['seatPadHint','seatStorage'])get(id).style.gridColumn='1 / -1'
  for(const field of seatAxes){
    const slider=get(field.axis)
    const steps=document.createElement('div')
    steps.hidden=true
    steps.style.cssText='grid-column:1 / -1;gap:6px'
    steps.dataset.seatSteps=field.axis
    for(const direction of [-1,1]){
      const button=document.createElement('button')
      const action=direction<0?field.less:field.more
      button.type='button'
      button.textContent=`${action} ${field.step} ${field.unit}`
      button.setAttribute('aria-controls',field.axis)
      button.setAttribute('aria-keyshortcuts','0')
      button.setAttribute('aria-label',`${field.label}${action} ${field.step} ${field.unit==='cm'?'厘米':'度'}`)
      button.style.flex='1'
      if(direction<0)button.dataset.decrease=field.axis
      button.onclick=()=>{
        if(button.getAttribute('aria-disabled')==='true')return
        stepMenuField(slider,direction)
        if(button.getAttribute('aria-disabled')==='true'&&document.activeElement===button)restoreMenuField(slider)
      }
      steps.append(button)
    }
    slider.closest('.row').append(steps)
  }
  if(seatEntryCamera!==1){
    const cameraHint=document.createElement('small')
    cameraHint.style.gridColumn='1 / -1'
    cameraHint.textContent=`完成后恢复${cameraChoices[seatEntryCamera]}。如需保留驾驶舱，请在暂停页切换驾驶视角。`
    get('seatStorage').after(cameraHint)
  }
  const announcement=document.createElement('span')
  announcement.setAttribute('role','status')
  announcement.setAttribute('aria-atomic','true')
  announcement.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)'
  panel.append(announcement)
  const resets=[]
  let returningAfterSave=false
  let baselineName='打开时'
  const undo=document.createElement('button')
  undo.type='button'
  undo.id='seatUndo'
  undo.setAttribute('aria-keyshortcuts','Control+Z Meta+Z')
  get('seatReset').after(undo)
  function rememberReset(target){
    const changes=seatAxes.filter(({axis})=>axis in target&&target[axis]!==seat[axis])
    resets.push(Object.fromEntries(changes.map(({axis})=>[axis,seat[axis]])))
    if(resets.length>12)resets.shift()
  }
  function compareSeat(enabled){
    seatComparison=enabled?openingSeat:null
    comparisonStatus.hidden=!enabled
    text('seatCompare',enabled?'看当前坐姿':'对比原坐姿')
    compare.setAttribute('aria-pressed',String(enabled))
    dirty=true
  }
  compare.onclick=()=>{
    compareSeat(!seatComparison)
    announcement.textContent=seatComparison?'正在预览原坐姿，继续调整或完成会返回当前坐姿。':'已返回当前坐姿。'
    if(panel.contains(document.activeElement))revealMenuField(document.activeElement)
  }
  function preview(){
    returningAfterSave=false
    compareSeat(false)
    for(const field of seatAxes){
      const {axis,less,more}=field
      const slider=get(axis),value=seat[axis]
      if(slider.valueAsNumber!==value)slider.value=value
      const resetAxis=get(axis+'Value')
      const current=value?`${value<0?less:more}${Math.abs(value)}`:'默认'
      if(resetAxis.textContent!==current){
        resetAxis.textContent=current
        resetAxis.setAttribute('aria-label',`${field.label}${seatDescription(field,value)}${value?'，恢复此项默认值':''}`)
        resetAxis.setAttribute('aria-disabled',String(!value))
        resetAxis.tabIndex=value?0:-1
        resetAxis.title=value?`恢复${field.label}默认值`:`${field.label}已在默认位置`
      }
      const description=seatDescription(field,value)
      if(slider.getAttribute('aria-valuetext')!==description)slider.setAttribute('aria-valuetext',description)
      const steps=panel.querySelector(`[data-seat-steps="${axis}"]`)
      const reduce=steps.firstElementChild,increase=steps.lastElementChild
      for(const button of [reduce,increase]){
        const limit=button===reduce?value===field.min:value===field.max
        button.setAttribute('aria-label',`${field.label}${button.textContent}，当前${description}`)
        button.setAttribute('aria-disabled',String(limit))
        button.tabIndex=limit?-1:0
        button.style.opacity=limit?'.6':''
      }
    }
    const reset=get('seatReset')
    reset.title='将高度、前后和俯仰全部恢复默认'
    reset.disabled=seatAxes.every(({axis})=>!seat[axis])
    undo.hidden=!resets.length
    if(resets.length){
      const last=resets.at(-1)
      const fields=seatAxes.filter(({axis})=>axis in last)
      const changes=fields.map(field=>field.label+seatDescription(field,last[field.axis])).join('，')
      undo.textContent=fields.length===1?`撤销${fields[0].label}重置`:'撤销重置'
      undo.title=`恢复为${changes}。Ctrl / ⌘ + Z，可撤销 ${resets.length} 次`
      undo.setAttribute('aria-description',undo.title)
    }
    const restore=get('seatRestore')
    restore.disabled=seatAxes.every(({axis})=>seat[axis]===openingSeat[axis])
    compare.disabled=restore.disabled
    get('seatCancel').disabled=restore.disabled
    restore.title=seatAxes.map(field=>field.label+seatDescription(field,openingSeat[field.axis])).join('，')
    dirty=true
  }
  panel.oninput=event=>{
    const field=seatAxes.find(item=>item.axis===event.target.id)
    if(!field)return
    const value=seatValue(event.target.valueAsNumber,field)
    if(seat[field.axis]===value)return
    for(let index=resets.length-1;index>=0;index--){
      delete resets[index][field.axis]
      if(!Object.keys(resets[index]).length)resets.splice(index,1)
    }
    announcement.textContent=''
    seat[field.axis]=value;seatPending=true;preview()
  }
  panel.onchange=commitSeat
  function focusedSeatAxis(target){
    const slider=target.closest('.row')?.querySelector('input[type="range"]')
    return seatAxes.find(field=>field.axis===slider?.id)
  }
  function resetOne(field){
    if(!seat[field.axis])return
    rememberReset({[field.axis]:0})
    seat[field.axis]=0
    seatPending=true;commitSeat();preview()
    announcement.textContent=field.label+'已恢复默认。可撤销重置。'
    if(document.activeElement!==get(field.axis))restoreMenuField(get(field.axis))
  }
  for(const field of seatAxes)click(field.axis+'Value',()=>resetOne(field))
  function restoreOpeningSeat(){
    rememberReset(openingSeat)
    Object.assign(seat,openingSeat)
    seatPending=true;commitSeat();preview()
  }
  const cancelSeat=get('seatCancel')
  const loadSeat=document.createElement('button')
  loadSeat.id='loadSeat'
  loadSeat.type='button'
  loadSeat.textContent='载入本机坐姿'
  const storedHint=document.createElement('small')
  storedHint.id='storedSeatHint'
  storedHint.setAttribute('role','status')
  storedHint.style.gridColumn='1 / -1'
  loadSeat.setAttribute('aria-describedby',storedHint.id)
  cancelSeat.before(loadSeat)
  actions.after(storedHint)
  let offeredSeat=null
  updateStoredSeat=()=>{
    const conflict=vehicleDrafts.seat.get(car)?.conflict
    const saved=temporarySeats.has(car)&&!conflict||seatPending?null:readVehiclePreference('seat',car,{},null)
    const latest=saved===null?null:seatPosition(saved)
    const changed=latest&&seatAxes.some(({axis})=>latest[axis]!==seat[axis])
    const offer=changed?JSON.stringify(latest):null
    if(offer!==offeredSeat&&document.activeElement===loadSeat){
      if(pausePadFocus?.field===loadSeat){
        adjustmentInterrupted=true
        focusPadField(get('lift'))
      }else restoreMenuField(get('lift'))
    }
    offeredSeat=offer
    loadSeat.hidden=storedHint.hidden=!changed
    loadSeat.title=changed?seatAxes.map(field=>field.label+seatDescription(field,latest[field.axis])).join('，'):''
    storedHint.textContent=changed?`本机坐姿为${loadSeat.title}。${conflict?'载入将放弃本页暂存。':'载入后以新坐姿为调整起点，直接调整将覆盖本机设置。'}`:''
    return changed?latest:null
  }
  loadSeat.onclick=()=>{
    const offered=offeredSeat
    const latest=updateStoredSeat()
    if(!latest)return
    if(offered!==offeredSeat){
      storedHint.textContent+='本机坐姿又有变化，请确认后重新载入。'
      return
    }
    resets.length=0
    temporarySeats.delete(car)
    vehicleDrafts.seat.delete(car)
    showSeatSaveStatus('已载入本机坐姿。')
    Object.assign(seat,latest)
    Object.assign(openingSeat,latest)
    baselineName='载入时'
    panel.dataset.loaded='true'
    describeBaseline()
    text('seatRestore','恢复载入时坐姿')
    cancelSeat.title='恢复刚载入的坐姿并返回暂停菜单（Shift + Esc）'
    compare.title='按 V 切换载入时与当前坐姿。对比只改变预览。'
    preview()
    updateStoredSeat()
    announcement.textContent='已载入本机坐姿，取消后会恢复刚载入的坐姿。'
  }
  updateStoredSeat()
  cancelSeat.setAttribute('aria-keyshortcuts','Shift+Escape')
  cancelSeat.title='恢复进入面板时的坐姿并返回暂停菜单（Shift + Esc）'
  click('seatCancel',()=>{
    const fromPad=pausePadFocus?.field===cancelSeat
    restoreOpeningSeat()
    if(temporarySeats.has(car)&&identifiableCar(car)){
      returningAfterSave=true
      showSeatSaveStatus(`已恢复${baselineName}的坐姿，但未能写入浏览器。请重试保存或选择仅本次使用。`)
      restoreMenuField(get('seatRetry'))
      return
    }
    endAdjustment()
    if(fromPad&&hasDrivingPad())focusPadField(get('seat'))
  })
  click('seatRestore',()=>{
    restoreOpeningSeat()
    announcement.textContent='已恢复原坐姿。可撤销重置。'
    restoreMenuField(undo)
  })
  click('seatReset',()=>{
    const defaults=seatPosition({})
    rememberReset(defaults)
    Object.assign(seat,defaults)
    announcement.textContent='坐姿已恢复默认。可撤销重置。'
    seatPending=true;commitSeat();preview()
    restoreMenuField(undo)
  })
  undo.onclick=()=>{
    const last=resets.pop()
    if(!last)return
    const focus=document.activeElement
    const fields=seatAxes.filter(({axis})=>axis in last)
    Object.assign(seat,last)
    announcement.textContent='已撤销重置。'+fields.map(field=>field.label+seatDescription(field,last[field.axis])).join('，')
    seatPending=true;commitSeat();preview()
    if(panel.contains(focus)&&!focus.closest('[hidden]')&&!focus.disabled&&focus.getAttribute('aria-disabled')!=='true')revealMenuField(focus)
    else restoreMenuField(get(focusedSeatAxis(focus)?.axis||fields[0].axis))
  }
  panel.onkeydown=event=>{
    if(event.repeat&&(event.target===loadSeat||event.target===get('seatRetry'))&&['Enter',' '].includes(event.key)){
      event.preventDefault()
      return
    }
    if(event.key==='Escape'&&event.shiftKey&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.isComposing){
      event.preventDefault()
      if(event.repeat)return
      if(cancelSeat.disabled)endAdjustment()
      else cancelSeat.click()
      return
    }
    if(event.isComposing||event.altKey||event.shiftKey)return
    if(event.code==='KeyV'&&!event.ctrlKey&&!event.metaKey){
      event.preventDefault()
      if(!event.repeat&&!compare.disabled)compare.click()
      return
    }
    if(event.key==='Enter'&&event.target.type==='range'&&!event.ctrlKey&&!event.metaKey){
      event.preventDefault()
      if(event.repeat)return
      const index=seatAxes.findIndex(field=>field.axis===event.target.id)
      restoreMenuField(get(seatAxes[index+1]?.axis||'seatDone'))
      return
    }
    if(event.key==='0'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.isComposing){
      const field=focusedSeatAxis(event.target)
      if(!field)return
      event.preventDefault()
      if(!event.repeat)resetOne(field)
      return
    }
    if(!resets.length||event.code!=='KeyZ'||!(event.ctrlKey||event.metaKey)||event.altKey||event.shiftKey||event.isComposing)return
    event.preventDefault()
    if(!event.repeat)undo.click()
  }
  click('seatRetry',()=>{
    const fromPad=pausePadFocus?.field===get('seatRetry')
    seatPending=true
    commitSeat(!!vehicleDrafts.seat.get(car)?.conflict)
    if(temporarySeats.has(car))showSeatSaveStatus('重试失败。请允许浏览器存储数据，或选择仅本次使用。')
    else if(returningAfterSave){
      endAdjustment()
      if(fromPad&&hasDrivingPad())focusPadField(get('seat'))
    }else restoreMenuField(get('seatDone'))
  })
  showSeatSaveStatus()
  click('seatDone',()=>endAdjustment());preview();updateSeatSteps(panel,menuDirections());dialog.scrollTop=0;get('lift').focus({preventScroll:true})
  if(fromPad&&hasDrivingPad())focusPadField(get('lift'))
}
function updateSeatSteps(panel,controls){
  const mode=controls.decrease?'pad':controls.increase?'single':'manual'
  if(panel.dataset.stepMode===mode||panel.dataset.stepMode&&menuInputBusy())return
  cancelMenuPress()
  if(panel.dataset.stepMode){
    clearPausePadFocus()
    adjustmentInterrupted=true
  }
  panel.dataset.stepMode=mode
  for(const group of panel.querySelectorAll('[data-seat-steps]')){
    const current=document.activeElement
    if(group.contains(current)&&(mode==='pad'||mode==='single'&&current===group.lastElementChild))restoreMenuField(get(group.dataset.seatSteps))
    group.hidden=mode==='pad'
    group.style.display=group.hidden?'none':'flex'
    group.lastElementChild.hidden=mode!=='manual'
  }
  if(panel.contains(document.activeElement))revealMenuField(document.activeElement)
}
function retainSeatFocus(){
  const current=document.activeElement
  if(current.getAttribute('aria-disabled')!=='true'||!current.dataset.decrease)return
  const slider=get(current.dataset.decrease)
  if(pausePadFocus?.field===current)focusPadField(slider)
  else restoreMenuField(slider)
}
function seatPadAction(type,backwards){
  const panel=get('seatPanel')
  const fields=[...panel.querySelectorAll('input[type="range"],button:not(:disabled):not([aria-disabled="true"])')].filter(field=>!field.closest('[hidden]'))
  const current=document.activeElement,index=fields.indexOf(current)
  if(index<0||type!=='prev'&&type!=='next'){
    const target=index<0?(backwards?fields.length-1:0):wrap(index+(backwards?-1:1),fields.length)
    focusPadField(fields[target])
    return
  }
  const bounds=current.getBoundingClientRect(),windowBounds=dialog.getBoundingClientRect()
  if(bounds.bottom<=windowBounds.top||bounds.top>=windowBounds.bottom){
    cancelMenuPress()
    focusPadField(current)
    return
  }
  if(backwards&&current.type!=='range'){focusPadField(fields[wrap(index-1,fields.length)]);return}
  if(pausePadFocus?.field!==current){
    cancelMenuPress()
    focusPadField(current)
    return
  }
  if(current.type==='range'){
    focusPadField(current)
    stepMenuField(current,backwards?-1:1)
    return
  }
  current.click()
  if(adjusting&&panel.contains(document.activeElement))focusPadField(document.activeElement)
}
function seatPadHint(connected,controls){
  if(document.hidden||!document.hasFocus())return '返回游戏后请松开手柄按键，再继续调整。'
  if(connected&&adjustmentInterrupted)return '请先松开手柄按键，再继续调整坐姿。'
  const {increase,decrease,select,hint,labels}=controls
  const exit=[labels.pause,labels.mode].filter(Boolean).join('或')
  const baseline=get('seatPanel').dataset.loaded?'载入时':'打开时'
  const finish=get('seatDone').textContent
  const done=exit?`${exit}${finish}。`:`选择「${finish}」退出。`
  const current=pausePadFocus?.field
  if(seatComparison){
    const preview=`正在预览${baseline}的坐姿。`
    if(!connected||!increase)return preview+'选「看当前坐姿」或按 V 返回。继续调整或完成也会返回。'
    if(!current)return preview+`${select}选「看当前坐姿」，${increase}返回。`
    if(current.id==='seatCompare')return preview+`${increase}返回当前坐姿。${select}`
    if(current.type!=='range'&&!current.dataset.decrease){
      const axis=seatAxes.find(item=>item.axis+'Value'===current.id)
      const action=axis?`恢复${axis.label}默认值`:`确认「${current.textContent}」`
      return preview+`${increase}${action}。${select}${done}`
    }
  }
  if(!connected||!increase){
    const undo=get('seatUndo').hidden?'':'Ctrl / ⌘ + Z 撤销重置。'
    const compare=get('seatCompare').disabled?'':'V 对比原坐姿。'
    const device=connected?`手柄缺少调节按键，请点按滑杆下方的按钮或使用键盘。${exit?done:''}`:adjustmentInterrupted?'手柄未连接。':''
    return device+`← → 调整，回车切换下一项，0 恢复当前项。${compare}${undo}Esc 完成，Shift + Esc 取消。`
  }
  if(!current){
    const focus=get('seatPanel').contains(document.activeElement)&&!controls.single?'首次按调节键仅定位。':''
    return '手柄　'+focus+hint+done
  }
  const field=seatAxes.find(item=>item.axis===(current.dataset.decrease||current.id))
  if(field){
    const value=seat[field.axis]
    const position=(seatComparison?`正在预览${baseline}的坐姿。继续调整将从当前设置开始。`:'')+field.label+seatDescription(field,value)+'。'
    const limit=value===field.min?'已到下限。':value===field.max?'已到上限。':''
    if(current.dataset.decrease)return `${position}${limit}${value===field.min?'':increase+field.less+'。'}${select}${done}`
    const reduce=decrease?`${decrease}${field.less}`:`选“${field.less} ${field.step} ${field.unit}”`
    const moves=[value>field.min&&reduce,value<field.max&&`${increase}${field.more}`].filter(Boolean).join('，')
    const hold=controls.single?'继续按住可连调。':'按住可连续调整。'
    return `${position}${limit}${moves}，每格 ${field.step}${field.unit==='cm'?' 厘米':'°'}。${hold}${select}${done}`
  }
  const axis=seatAxes.find(item=>item.axis+'Value'===current.id)
  if(current.id==='seatDone')return `${select}${increase}确认「${current.textContent}」并返回暂停菜单。`
  if(current.id==='loadSeat')return `${select}${increase}载入本机坐姿（${current.title}）。${temporarySeats.has(car)?'载入会放弃本页暂存。':''}`
  if(current.id==='seatCancel')return `${select}${increase}恢复${baseline}的坐姿并退出。`
  if(current.id==='seatRestore')return `${select}${increase}恢复${baseline}的坐姿，留在面板内继续调整。`
  if(current.id==='seatUndo')return `${select}${increase}撤销重置。${current.title}`
  return select+(axis?`${increase}恢复${axis.label}默认值。`:`${increase}确认“${current.textContent}”。`)+done
}
function lapClock(){
  if(sim.finished)return format(completeLapRecord(sim)?sim.last:null)
  return sim.time===0?'0:00.000':format(sim.time)
}
function focusPauseTitle(){
  const title=get('title')
  if(dialog.open&&title.getBoundingClientRect().top<dialog.getBoundingClientRect().top)dialog.scrollTop=0
  if(document.activeElement===title)return
  title.tabIndex=-1
  title.focus({preventScroll:true})
  if(document.activeElement===title)title.addEventListener('blur',()=>title.removeAttribute('tabindex'),{once:true})
  else title.removeAttribute('tabindex')
}
let pausePadFocus=null,pausePadHandled=false,pausePadConnected=null
const reviewTableSelector='.race-order [role="region"][tabindex="0"]'
function pauseMenuFields(){
  const positions=[]
  for(const field of get('contents').querySelectorAll(`button,select,summary,${reviewTableSelector}`)){
    if(field.disabled||field.closest('[hidden]')||!field.getClientRects().length)continue
    if(field.matches(reviewTableSelector)&&field.scrollWidth<=field.clientWidth+1)continue
    const {top,left}=field.getBoundingClientRect()
    positions.push({field,top:Math.round(top),left})
  }
  positions.sort((first,second)=>first.top-second.top||first.left-second.left)
  return positions.map(item=>item.field)
}
function prepareReviewTables(){
  for(const summary of get('contents').querySelectorAll('details.race-order > summary,details.race-duel > summary,#raceDraftReview > summary,#raceSlowReview > summary,#pauseBindings > summary')){
    summary.setAttribute('aria-description','展开后按 Page Up、Page Down 翻页，Home 回到本节标题，End 查看本节末尾。')
  }
  for(const region of get('contents').querySelectorAll(reviewTableSelector)){
    region.style.background=`linear-gradient(to right,white 40%,transparent) left center / 32px 100% no-repeat local,
      linear-gradient(to left,white 40%,transparent) right center / 32px 100% no-repeat local,
      linear-gradient(to right,#10294a32,transparent) left center / 12px 100% no-repeat scroll,
      linear-gradient(to left,#10294a32,transparent) right center / 12px 100% no-repeat scroll`
    region.style.overscrollBehaviorX='contain'
    region.setAttribute('aria-description','表格较宽时可左右滑动或按左右方向键，Home 和 End 跳到首列和末列。')
  }
}
function pauseReadingTop(){
  return Math.max(dialog.getBoundingClientRect().top,dialog.querySelector('.bar').getBoundingClientRect().bottom)+6
}
function revealPauseTarget(field){
  const bounds=field.getBoundingClientRect()
  const top=pauseReadingTop(),bottom=dialog.getBoundingClientRect().bottom-6
  if(bounds.top>=top-1&&bounds.bottom<=bottom+1)return false
  if(bounds.height>=bottom-top&&bounds.top<=top+1&&bounds.bottom>=bottom-1)return false
  const offscreen=bounds.top>=bottom||bounds.bottom<=top
  revealMenuField(field)
  return offscreen
}
function visiblePauseReview(field){
  if(!field.matches('details[open] > summary'))return false
  const top=pauseReadingTop()
  return field.getBoundingClientRect().bottom<=top&&field.parentElement.getBoundingClientRect().bottom>top+1
}
function resizePauseMenu(){
  if(!paused||!dialog.open||!get('pauseShortcuts'))return
  const field=document.activeElement
  cancelMenuPress()
  if(adjusting){
    if(get('seatPanel').contains(field))revealMenuField(field)
    return
  }
  if(clearMenuPrompt){
    clearMenuPrompt()
    menuPadTarget=field
  }
  if(pausePadFocus?.warning)clearPausePadFocus()
  if(pausePadFocus?.hint){
    const controls=menuDirections()
    if(pausePadFocus.reading){
      const atEnd=field.parentElement.getBoundingClientRect().bottom<=dialog.getBoundingClientRect().bottom-9
      showPauseReadingHint(controls,atEnd)
    }else if(field.matches(reviewTableSelector))showPausePadHint(reviewTableHint(field,controls))
    else if(field.parentElement?.id==='pauseBindings')focusPauseBindings(field,controls)
  }
  if(field.matches(reviewTableSelector)&&field.scrollWidth<=field.clientWidth+1){
    const heading=field.closest('details[open]')?.querySelector(':scope > summary')
    if(heading){
      const fromPad=pausePadFocus?.field===field
      heading.focus({preventScroll:true})
      if(fromPad)focusPadField(heading)
      else if(!visiblePauseReview(heading))revealPauseTarget(heading)
      return
    }
  }
  if(visiblePauseReview(field))return
  if(pausePadFocus?.reading&&field.matches('details[open] > summary')){
    const section=field.parentElement.getBoundingClientRect()
    if(section.top<pauseReadingTop()&&section.bottom>pauseReadingTop())return
  }
  if(field===get('title'))focusPauseTitle()
  else if(get('contents').contains(field))revealPauseTarget(field)
}
window.addEventListener('resize',resizePauseMenu)
window.visualViewport?.addEventListener('resize',resizePauseMenu)
dialog.addEventListener('toggle',event=>{
  const section=event.target
  if(!paused||!dialog.open||!section.matches('details')||section.open)return
  const summary=section.querySelector(':scope > summary')
  if(summary&&document.activeElement===summary)revealPauseTarget(summary)
},true)
const lapCoachSessions = new WeakMap()
let lapPacer: ReturnType<typeof createLapPacer>|undefined
function placePauseReview(actions,finish){
  const coach=lapCoachSessions.get(sim)
  if(coach)mountLapCoach(actions,coach)
  lapPacer?.mount(actions)
  const review=raceReview(sim)
  if(!review)return
  if(!finish){
    actions.insertAdjacentHTML('afterend',review)
  }else{
    const section=document.createElement('details')
    section.className='race-order'
    section.open=true
    section.innerHTML=`<summary>逐圈成绩与车手排名</summary>${review}`
    actions.after(section)
  }
  actions.after(get('pauseShortcuts'))
}
function reviewPageDistance(section,top,step,distance,upward){
  const page=Math.min(step,distance)
  if(page===distance||!section.matches('.practice-conflicts'))return page
  let aligned=0
  for(const record of section.querySelectorAll('.practice-conflict-record')){
    const offset=(record.getBoundingClientRect().top-top)*(upward?-1:1)
    if(offset>=page*.5&&offset<=page)aligned=Math.max(aligned,offset)
  }
  return aligned||page
}
dialog.addEventListener('keydown',event=>{
  if(!paused||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.isComposing)return
  if(event.target.matches('details.race-order[open] > summary,details.race-duel[open] > summary,#raceSlowReview[open] > summary,#raceDraftReview[open] > summary,#pauseBindings[open] > summary')){
    if(!['Home','End','PageUp','PageDown'].includes(event.key))return
    const bounds=event.target.parentElement.getBoundingClientRect()
    const top=pauseReadingTop(),bottom=dialog.getBoundingClientRect().bottom-10
    const step=Math.max(1,Math.floor((bottom-top)*.8))
    const upward=event.key==='Home'||event.key==='PageUp'
    const distance=upward?top-bounds.top:bounds.bottom-bottom
    event.preventDefault()
    if(distance<=1)return
    if(event.key==='PageDown'&&bounds.top>top+1){
      dialog.scrollTop+=Math.min(distance,bounds.top-top)
      return
    }
    const move=event.key.startsWith('Page')?reviewPageDistance(event.target.parentElement,top,step,distance,upward):distance
    dialog.scrollTop+=(upward?-1:1)*move
    return
  }
  if(!event.target.matches(reviewTableSelector))return
  if(event.key!=='Home'&&event.key!=='End')return
  const table=event.target
  if(table.scrollWidth<=table.clientWidth+1)return
  event.preventDefault()
  table.scrollLeft=event.key==='Home'?0:table.scrollWidth
})
function clearPausePadFocus(){
  if(!pausePadFocus)return
  const {field,outline,offset,warning,hint,barPosition}=pausePadFocus
  clearTimeout(pausePadFocus.expiry)
  field.style.outline=outline
  field.style.outlineOffset=offset
  if(barPosition!==undefined)dialog.querySelector('.bar').style.position=barPosition
  warning?.remove()
  hint?.remove()
  pausePadFocus=null
}
dialog.addEventListener('focusout',clearPausePadFocus)
dialog.addEventListener('pointerdown',clearPausePadFocus,true)
dialog.addEventListener('keydown',clearPausePadFocus,true)
dialog.addEventListener('close',clearPausePadFocus)
window.addEventListener('blur',clearPausePadFocus)
document.addEventListener('visibilitychange',clearPausePadFocus)
function photoReturnHint(labels){
  const directions=Object.keys(orbitDirections).filter(code=>labels[code])
  const back=labels.pause||(directions.length&&labels.mode)||(directions.length>1&&labels[directions.at(-1)])
  if(back)return `进入取景后按${back}返回。`
  const single=labels[directions[0]]||labels.mode
  return single?`进入后先松开，再按住${single} ${orbitExitDuration/1000} 秒，松开返回。`:'按 Esc 或点屏幕返回。'
}
function reviewTableHint(field,controls){
  const edge=field.scrollWidth-field.clientWidth
  const position=field.scrollLeft<=1?'首列':field.scrollLeft>=edge-1?'末列':'中间列'
  const turn=controls.decrease?`${controls.decrease} 向左，${controls.increase} 向右。`:`${controls.increase}${position==='末列'?'回首列':'向右'}。`
  return `${position} · ${turn}${compactPauseHint()?'':controls.select}`
}
function compactPauseHint(){return dialog.clientWidth<460||dialog.clientHeight<300}
function showPausePadHint(message){
  if(!pausePadFocus.hint){
    const hint=document.createElement('span')
    hint.setAttribute('role','status')
    hint.style.cssText='max-width:60%;font-size:.8rem;font-weight:400;line-height:1.4;color:var(--muted)'
    get('close').before(hint)
    pausePadFocus.hint=hint
  }
  if(pausePadFocus.hint.textContent!==message)pausePadFocus.hint.textContent=message
  const bar=dialog.querySelector('.bar')
  if(getComputedStyle(bar).position==='static'&&bar.offsetHeight<dialog.clientHeight*.35){
    pausePadFocus.barPosition=bar.style.position
    bar.style.position='sticky'
  }else if(pausePadFocus.barPosition!==undefined&&bar.offsetHeight>=dialog.clientHeight*.35){
    bar.style.position=pausePadFocus.barPosition
    delete pausePadFocus.barPosition
  }
}
function readPauseReview(summary,controls,direction){
  const section=summary.parentElement
  const bottom=dialog.getBoundingClientRect().bottom-10
  const bounds=section.getBoundingClientRect()
  if(bounds.height<=bottom-pauseReadingTop()){
    if(!direction)revealMenuField(section)
    return false
  }
  const atEnd=()=>section.getBoundingClientRect().bottom<=bottom+1||dialog.scrollTop+dialog.clientHeight>=dialog.scrollHeight-1
  if(direction>0&&atEnd())return false
  if(direction<0&&bounds.top>=pauseReadingTop()-1)return false
  showPauseReadingHint(controls,false)
  const top=pauseReadingTop(),step=Math.max(1,Math.floor((bottom-top)*.8))
  const sectionBounds=section.getBoundingClientRect()
  if(!direction||direction>0&&sectionBounds.top>top+1)dialog.scrollTop+=sectionBounds.top-top
  else if(direction<0)dialog.scrollTop-=reviewPageDistance(section,top,step,top-sectionBounds.top,true)
  else dialog.scrollTop+=reviewPageDistance(section,top,step,sectionBounds.bottom-bottom,false)
  if(atEnd())showPauseReadingHint(controls,true)
  return true
}
function showPauseReadingHint(controls,atEnd){
  const section=pausePadFocus.field.parentElement
  const nested=section.matches('.practice-conflicts')
  const atStart=section.getBoundingClientRect().top>=pauseReadingTop()-1
  const previous=controls.decrease?`${controls.decrease} ${atStart?(nested?'返回上层':'返回上一项'):'上翻'}，`:''
  const action=atEnd?(nested?'收起并返回':'收起'):'下翻'
  pausePadFocus.reading=true
  if(controls.single&&section.id==='pauseBindings'){
    showPausePadHint(`${controls.labels[controls.single]} 短按切换，长按 ${menuHoldDuration/1000} 秒${action}。`)
    return
  }
  const select=compactPauseHint()?'':controls.select
  const entry=section.querySelector(':scope .practice-conflicts > summary')
  const forward=entry&&Object.keys(controls.labels).find(code=>controls.labels[code]&&controls.action(code)==='pickTrack')
  const guide=forward?`${controls.single?'短按':''}${controls.labels[forward]} 选另存记录。`:select
  showPausePadHint(`${atEnd?'已到底。':''}${previous}${controls.increase} ${action}。${guide}`)
}
function focusPauseBindings(summary,controls){
  pausePadFocus.bindingControls=controls.hint
  if(!controls.increase){
    pausePadFocus.reading=false
    showPausePadHint(controls.hint)
    return
  }
  if(visiblePauseReview(summary)){
    const atEnd=summary.parentElement.getBoundingClientRect().bottom<=dialog.getBoundingClientRect().bottom-9
    showPauseReadingHint(controls,atEnd)
  }else if(summary.parentElement.open){
    if(!readPauseReview(summary,controls,0))showPauseReadingHint(controls,true)
  }else{
    const select=compactPauseHint()&&!controls.single?'':controls.select
    showPausePadHint(`${controls.increase}查看分配。${select}`)
  }
}
function leavePauseReview(fields,summary,backwards){
  const section=summary.parentElement
  const top=pauseReadingTop()
  const start=fields.indexOf(summary)
  if(backwards)return fields[wrap(start-1,fields.length)]
  const entry=section.querySelector(':scope .practice-conflicts > summary')
  if(entry&&fields.includes(entry))return entry
  let last=start
  for(let index=start+1;index<fields.length&&section.contains(fields[index]);index++){
    const field=fields[index],bounds=field.getBoundingClientRect()
    if(bounds.bottom>top)return field
    last=index
  }
  return fields[wrap(last+1,fields.length)]
}
function focusPadField(field){
  clearMenuPrompt?.()
  if(pausePadFocus?.field!==field){
    clearPausePadFocus()
    field.focus({preventScroll:true})
    if(document.activeElement!==field)return
    menuPadTarget=field
    pausePadFocus={field,outline:field.style.outline,offset:field.style.outlineOffset}
    field.style.outline='2px solid currentColor'
    field.style.outlineOffset='3px'
  }
  if(field.id==='snapshot')showPausePadHint(photoReturnHint(menuPadLabels()))
  if(field.matches(reviewTableSelector))showPausePadHint(reviewTableHint(field,menuDirections()))
  if(field.parentElement.id==='pauseBindings'&&!pausePadFocus.reading)focusPauseBindings(field,menuDirections())
  if(field.matches('.practice-conflicts > summary')){
    const controls=menuDirections()
    const confirm=controls.single?controls.increase:controls.labels.next||controls.increase
    const skip=controls.single?`短按${controls.labels[controls.single]}跳过。`:controls.labels.pickTrack?`${controls.labels.pickTrack} 定位下一项。`:''
    if(confirm)showPausePadHint(`${confirm}展开另存记录。${skip}`)
  }
  if(!pausePadFocus.reading&&visiblePauseReview(field)){
    const atEnd=field.parentElement.getBoundingClientRect().bottom<=dialog.getBoundingClientRect().bottom-9
    showPauseReadingHint(menuDirections(),atEnd)
  }
  if(!pausePadFocus.reading)revealMenuField(field)
}
function pausePadAction(type,resolved=false){
  if(!sim||!paused||photographing||!dialog.open||!get('pauseShortcuts'))return false
  if(type==='pause'||type==='mode'||type==='lost')cancelMenuPress()
  if(type==='lost'){
    if(pausePadFocus?.field.parentElement?.id==='pauseBindings')pausePadFocus.field.parentElement.dataset.restoreFocus=''
    clearPausePadFocus()
    return false
  }
  if(adjusting&&adjustmentInterrupted&&optionPadActions.has(type))return true
  if(optionPadActions.has(type)&&pausePadConnected!==hasDrivingPad())return true
  if(optionPadActions.has(type)&&menuInputBusy())return true
  if(type==='pause'||type==='mode'||!optionPadActions.has(type))return false
  if(pausePadFocus?.warning&&performance.now()-lastMenuTick>400)clearPausePadFocus()
  const controls=menuDirections()
  if(pausePadFocus?.warning&&pausePadFocus.warning.dataset.confirm!==controls.increase){
    clearPausePadFocus()
    return true
  }
  if(pausePadHandled&&!resolved||document.hidden||!document.hasFocus()||!hasDrivingPad()||keys.pauseChangedThisFrame())return true
  if(!resolved&&type===controls.single){startMenuPress(controls);return true}
  const code=resolved?controls.single:type
  if(!resolved)type=controls.action(type)
  if(!type)return true
  const backwards=type==='prev'||type==='pickCar'
  pausePadHandled=true
  if(adjusting){
    repeatMenuStep(controls,code,type)
    seatPadAction(type,backwards)
    return true
  }
  const fields=pauseMenuFields()
  if(!fields.length)return true
  const current=document.activeElement,index=fields.indexOf(current)
  if(index<0&&!backwards){
    focusPadField(get('resume')??get('restart'))
    return true
  }
  if(index>=0&&type==='next'&&current.matches('button')&&revealPauseTarget(current)){
    if(pausePadFocus?.warning)clearPausePadFocus()
    focusPadField(current)
    return true
  }
  if(index>=0&&pausePadFocus?.field!==current&&visiblePauseReview(current))focusPadField(current)
  if(index>=0&&pausePadFocus?.field===current&&current.matches('details[open] > summary')&&(type==='prev'||type==='next')){
    if(readPauseReview(current,controls,backwards?-1:1))return true
  }
  if(pausePadFocus?.reading&&current===pausePadFocus.field&&current.matches('details[open] > summary')&&(type==='pickCar'||type==='pickTrack')){
    focusPadField(leavePauseReview(fields,current,backwards))
    return true
  }
  if(index>=0&&current.matches(reviewTableSelector)&&(type==='prev'||type==='next')){
    const edge=current.scrollWidth-current.clientWidth
    const step=Math.max(1,Math.floor(current.clientWidth*.75))
    current.scrollLeft=!controls.decrease&&current.scrollLeft>=edge-1?0:current.scrollLeft+(backwards?-step:step)
    focusPadField(current)
    return true
  }
  if(index>=0&&current.tagName==='SELECT'&&(type==='prev'||type==='next')){
    focusPadField(current)
    stepMenuField(current,type==='prev'?-1:1)
    current.scrollIntoView({block:'nearest'})
    return true
  }
  if(type==='next'&&index>=0&&pausePadFocus?.field!==current){
    focusPadField(current)
    if(!resolved||pausePadFocus?.field!==current)return true
  }
  if(type==='next'&&index>=0&&pausePadFocus?.field===current){
    if(resolved)focusPadField(current)
    if(guardedMenuActions.has(current.id)&&!pausePadFocus.warning){
      const warning=document.createElement('span')
      warning.setAttribute('role','status')
      warning.dataset.confirm=controls.increase
      current.prepend(warning)
      const confirm=controls.single?`松开后再${controls.increase}确认`:`再按${controls.increase}确认`
      warning.textContent=`${menuConfirmDelay/1000} 秒内${confirm} · `
      pausePadFocus.warning=warning
      pausePadFocus.expiry=setTimeout(()=>{
        if(pausePadFocus?.warning!==warning)return
        warning.remove()
        pausePadFocus.warning=null
      },menuConfirmDelay)
      revealMenuField(current)
    }else{
      if(pausePadFocus.warning)clearPausePadFocus()
      current.click()
      if(pausePadFocus?.field===current&&current.matches('details > summary')){
        if(current.parentElement.open){
          if(current.parentElement.id==='pauseBindings'){
            text('pauseBindingText',padInstructions(true))
            focusPauseBindings(current,controls)
            return true
          }
          const reading=readPauseReview(current,controls,0)
          if(!reading&&(current.matches('.practice-conflicts > summary')||current.parentElement.querySelector('.practice-conflicts'))){
            showPauseReadingHint(controls,true)
          }
        }
        else{
          clearPausePadFocus()
          const parent=current.closest('.practice-conflicts')?.parentElement.closest('details[open]')
          const heading=parent?.querySelector(':scope > summary')??current
          revealPauseTarget(heading)
          focusPadField(heading)
        }
      }
    }
    return true
  }
  const target=index<0?(backwards?fields.length-1:0):wrap(index+(backwards?-1:1),fields.length)
  focusPadField(fields[target])
  return true
}
function refreshPauseBindings(){
  pausePadHandled=false
  const panel=get('pauseBindings')
  if(!panel)return
  const connected=hasDrivingPad()
  if(pausePadConnected!==connected){
    const interrupted=pausePadConnected!==null
    pausePadConnected=connected
    if(adjusting&&interrupted)adjustmentInterrupted=true
    if(interrupted)releaseMenuInputs()
    else cancelMenuPress()
    const focused=document.activeElement?.id
    const moveFocus=interrupted&&(focused==='resume'||guardedMenuActions.has(focused))
    clearPausePadFocus()
    menuPadTarget=null
    if(moveFocus&&!adjusting)focusPauseTitle()
  }
  const resolved=readMenuPress()
  if(resolved){
    pausePadAction(resolved,true)
    pausePadHandled=false
    return
  }
  const controls=menuDirections()
  if(!connected||document.hidden||!document.hasFocus())clearPausePadFocus()
  if(pausePadFocus?.warning&&pausePadFocus.warning.dataset.confirm!==controls.increase)clearPausePadFocus()
  if(adjusting){
    if(adjustmentInterrupted&&connected&&!document.hidden&&document.hasFocus()&&!Object.keys(controls.labels).some(code=>code!=='pause'&&controls.labels[code]&&menuPadHeld(code)===true))adjustmentInterrupted=false
    updateSeatSteps(get('seatPanel'),controls)
    retainSeatFocus()
    text('seatPadHint',seatPadHint(connected,controls))
    return
  }
  const camera=get('pauseCamera'),heat=get('pauseHeat')
  if(camera&&camera.value!==String(settings.cam))camera.value=String(settings.cam)
  if(heat&&heat.value!==String(+settings.heat))heat.value=String(+settings.heat)
  const readingBindings=panel.contains(document.activeElement)
  if(!readingBindings&&panel.hasAttribute('data-restore-focus'))delete panel.dataset.restoreFocus
  const hideBindings=!connected&&!readingBindings
  if(panel.hidden!==hideBindings)panel.hidden=hideBindings
  if(document.hidden||!document.hasFocus()){
    text('pauseShortcuts','请先返回游戏窗口，再操作菜单。')
    return
  }
  if(!sim.finished)refreshResumeInputs(connected)
  const keyboard=sim.finished?'键盘　Tab 选择操作，回车确认':'键盘　Esc 继续驾驶　·　Tab 选择操作，回车确认'
  const {pause,mode}=controls.labels
  const resume=pause?`${pause}${sim.finished?'重新开始':'继续驾驶'}。`:''
  const garage=mode?`${mode}返回车库。`:''
  const shortcuts=connected?`手柄　${controls.hint}${resume}${garage}`:''
  text('pauseShortcuts',shortcuts?`${shortcuts}　 /　 ${keyboard}`:keyboard)
  if(panel.hidden)return
  if(!connected){
    if(!panel.hasAttribute('data-disconnected')){
      const summary=panel.querySelector('summary')
      panel.dataset.disconnected=summary.textContent
      summary.textContent='手柄已断开，等待重新连接'
      text('pauseBindingText','手柄已断开。重新连接后会在这里显示当前分配。')
      revealPauseTarget(summary)
    }
    return
  }
  if(panel.hasAttribute('data-disconnected')){
    panel.querySelector('summary').textContent=panel.dataset.disconnected
    delete panel.dataset.disconnected
  }
  if(panel.open)text('pauseBindingText',padInstructions(true))
  if(readingBindings&&panel.hasAttribute('data-restore-focus')){
    delete panel.dataset.restoreFocus
    focusPadField(document.activeElement)
  }else if(readingBindings&&pausePadFocus&&pausePadFocus.bindingControls!==controls.hint){
    cancelMenuPress()
    focusPauseBindings(document.activeElement,controls)
  }
}
function offerResumeTouch(pending,connected,missingPedals){
  return (missingPedals||!connected&&(disconnected||pending.interrupted))&&!touchVisible()&&touchAvailable.matches
}
function refreshResumeInputs(connected){
  const pending=resumeInputs.get(sim),button=get('resume')
  if(!pending||!button)return
  const release=pendingRelease(pending)
  const layoutChange=pausedLayoutChange(pending)
  const missingPedals=splitPedalsMissing()
  const handoff=disconnected||pending.interrupted||missingPedals
  const offerTouch=offerResumeTouch(pending,connected,missingPedals)
  const shortcut=get('resumeTouchControls')
  if(offerTouch&&!shortcut){
    const show=document.createElement('button')
    show.id='resumeTouchControls'
    show.textContent='显示屏幕驾驶键'
    show.onclick=()=>{
      const select=get('pauseTouchMode')
      if(!select||!paused||!dialog.open||!show.isConnected||resumeInputs.get(sim)!==pending)return
      const connectedNow=hasDrivingPad()
      if(!offerResumeTouch(pending,connectedNow,splitPedalsMissing())){
        refreshResumeInputs(connectedNow)
        return
      }
      const fromPad=pausePadFocus?.field===show
      select.value='show'
      select.dispatchEvent(new Event('change',{bubbles:true}))
      if(document.activeElement===show){
        if(fromPad)focusPadField(button)
        else restoreMenuField(button)
      }
      refreshResumeInputs(connectedNow)
    }
    button.after(show)
  }else if(!offerTouch&&shortcut){
    if(document.activeElement===shortcut)focusPauseTitle()
    shortcut.remove()
  }
  let advice=''
  if(release)advice=`请松开${release}，恢复驾驶后再重新按下。`
  else if(handoff&&!connected){
    if(touchVisible())advice=layoutChange?'点「继续驾驶」即可使用触屏，也可按 Esc 后用 WASD 驾驶。':`点「继续驾驶」后，${touchHands()}。也可按 Esc 后用 WASD 驾驶。`
    else if(offerTouch)advice='点「显示屏幕驾驶键」可启用触屏操作，也可按 Esc 后用 WASD 驾驶。'
    else advice=brakingWithThrottle()?'按 Esc 继续，A / D 转向。':'按 Esc 继续，W / S 控制踏板，A / D 转向。'
  }
  else if(missingPedals){
    advice='请先回正转向。'
    if(!brakingWithThrottle())advice+=touchVisible()?'可用屏幕踏板或 W / S 控制油门和刹车。':'可用 W / S 控制油门和刹车。'
    if(offerTouch)advice+='点「显示屏幕驾驶键」可启用触屏操作。'
  }else if(handoff&&connected)advice='切回手柄前请松开键盘和触屏，回正转向并松开踏板。下方可查看手柄分配。'
  const reverseBrake=brakingWithThrottle()
  const rollingBack=sim.speed<=-0.035&&!reverseBrake
  if((handoff||layoutChange)&&(sim.speed>=0.14||rollingBack||reverseBrake)){
    const velocity=Math.round(Math.abs(sim.speed)*3.6)
    const direction=rollingBack?'后溜':reverseBrake?'倒车':'前进'
    const brake=reverseBrake?reverseStopHint():touchVisible()?'按屏幕刹车键或 S 减速':'按 S 减速'
    let stop=`恢复后可${brake}。`
    if(connected&&!missingPedals&&!layoutChange){
      stop=reverseBrake?'恢复后可踩油门刹停。':rollingBack?'恢复后可踩刹车减速。':''
    }
    const motion=velocity?`暂停时正以 ${velocity} km/h ${direction}。`:`暂停时车辆仍在缓慢${direction}。`
    advice=motion+(release?advice+stop:stop+advice)
  }
  if(layoutChange){
    const layout=touchVisible()?`${touchHands()}。`:pending.layout?'当前屏幕驾驶键已隐藏，可在下方重新显示。':'可在下方重新显示。'
    const fallback=touchVisible()?'确认按键位置后再继续驾驶。':'可用键盘继续驾驶。'
    advice=`${layoutChange}，已暂停驾驶。${layout}${advice||fallback}`
  }
  let note=get('resumeAdvice')
  if(!advice)note?.remove()
  else if(!note){
    note=document.createElement('p')
    note.id='resumeAdvice'
    note.setAttribute('role','status')
    button.parentElement.before(note)
  }
  if(advice&&note.textContent!==advice)note.textContent=advice
  const deviceNote=get('reconnectStatus')??get('pausedInputNotice')
  const description=advice?(deviceNote?`${note.id} ${deviceNote.id}`:note.id):deviceNote?.id
  if(description){
    if(button.getAttribute('aria-describedby')!==description)button.setAttribute('aria-describedby',description)
  }else button.removeAttribute('aria-describedby')
}
function pauseDrivingHelp(){
  const shift=touchCanShift()?'E 升挡，Q 降挡。':''
  const retained=[settings.damage&&'车损',settings.wear&&'胎耗'].filter(Boolean).join('与')
  return `<p id="pauseTouchHelp"${touchVisible()?'':' hidden'}>${touchHelp()}</p>
    <p>驾驶时键盘　W / S 或 ↑ / ↓ 加速与刹车，A / D 或 ← / → 转向，空格拉手刹。${shift}C 切换视角，T 切换轮胎信息，R 复位，P 或 Esc 暂停。</p>
    <p>倒车　停稳后完全松开油门和手刹，深踩刹车并保持。坡上刹停后先松开刹车再踩深。倒车时松开刹车，按油门（W）刹停，继续按住则前进。未挂倒挡时若车辆后溜，请踩刹车（S）减速。</p>
    <p>切换设备前先松开原来的踏板，恢复驾驶后请重新按键。${retained?`复位保留${retained}，重新开赛后清零。`:''}</p>`
}
function pauseBestText(){
  if(!bestUnavailable)return format(best)
  return best?`${format(best)}（本页成绩，旧纪录暂不可读）`:'旧纪录暂不可读'
}
function showLapSaveResult(pending){
  const retry=get('retryLap')
  if(!dialog.open||!retry)return
  text('pauseBest',pauseBestText())
  if(pendingLaps.has(lapKey)){
    text('saveLapMessage',bestUnavailable?'无法读取旧纪录，已保留本页成绩。请允许浏览器访问存储，在刷新或关闭页面前重试。':'仍未保存。请允许浏览器存储数据或腾出空间，在刷新或关闭页面前重试。')
    return
  }
  text('saveLapMessage',best<pending?'本地已有更快的同条件纪录，已保留。':'最佳圈速已保存在本浏览器。')
  if(document.activeElement===retry)focusPauseTitle()
  retry.hidden=true
}
function retryRaceLap(){
  const pending=best
  updateRaceBest()
  showLapSaveResult(pending)
}
window.addEventListener('storage',event=>{
  if(loading||!car||!track||!event.key||event.newValue===null)return
  const key=sim?lapKey:recordKey(),total=pendingLaps.size
  if(!key||!event.key.endsWith('.'+key)){
    for(const pending of pendingLaps.keys()){
      if(!event.key.endsWith('.'+pending))continue
      knownLap(pending)
      if(!sim&&pendingLaps.size<total)showGarageLapResult(total)
      break
    }
    return
  }
  if(!sim){
    updateGarageLap()
    if(pendingLaps.size<total)showGarageLapResult(total)
    return
  }
  const previous=best,wasPending=pendingLaps.has(key)
  const {lap,unavailable}=knownLap(key)
  bestUnavailable=unavailable
  if(lap!==null&&(!best||lap<best))best=lap
  showRaceBest()
  if(!paused||!dialog.open||!get('pauseBest'))return
  if(wasPending&&!pendingLaps.has(key))showLapSaveResult(previous)
  else text('pauseBest',pauseBestText())
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden||loading||!pendingLaps.size)return
  if(sim){
    if(pendingLaps.has(lapKey))retryRaceLap()
  }else if(!garagePicker)retryGarageLaps()
})
function pause(finish=false,interrupted=false){
  if(!sim)return
  if(paused){
    if(interrupted&&dialog.open){
      cancelMenuPress()
      clearPausePadFocus()
      if(adjusting){
        if(seatComparison)get('seatCompare').click()
        commitSeat()
        adjustmentInterrupted=true
      }
      else if(document.activeElement?.id==='resume'||guardedMenuActions.has(document.activeElement?.id))focusPauseTitle()
    }
    return
  }
  drivingFocus=finish?null:document.activeElement?.closest('#hud button')
  cancelHudPresses()
  if(!finish)rememberPausedInputs()
  paused=true;clearTouchControls();keys.clearForPause();releasePedals(sim);dirty=true;sound(null,false,finish&&settings.race&&settings.sound)
  pausePadConnected=null
  const timeLabel=sim.practiceTarget!=null&&sim.lap===1?'起步段':'本圈'
  const rank=finish?position():null
  const title=finish?(rank==null?'已冲线 · 名次待确认':`冲线 · 第 ${rank} 名`):disconnected?'手柄已断开':'比赛暂停'
  const timing=finish?'总用时 '+format(raceFinishTime(sim,-1)):timeLabel+' '+lapClock()
  const guidance=finish?'':pauseDrivingHelp()
  const bestLabel=changedSinceOpening(sim)?'发车条件下的最佳':'最佳'
  const unsaved=pendingLaps.has(lapKey)?`<p id="saveLapMessage" role="status">${bestLabel}圈速暂存在当前页面，刷新或关闭会丢失。${finish?'':'完成与发车条件相同的有效整圈后会重试保存。'}</p><button id="retryLap" aria-describedby="saveLapMessage">重试保存圈速</button>`:''
  open(title,`<p>${track.title}　/　${car.brand} ${car.name}</p><p>${timing}　 ${bestLabel} <span id="pauseBest">${pauseBestText()}</span></p>${unsaved}<div class="buttons">${finish?'':'<button id="resume" class="primary">继续驾驶</button>'}<button id="snapshot">绕车拍照</button><button id="restart">重新开始</button><button id="back">返回车库</button><button id="volume">${settings.sound?'关闭':'开启'}声音</button></div><p id="pauseShortcuts" role="status"></p><details id="pauseBindings" hidden><summary>查看驾驶时的手柄与踏板分配</summary><p id="pauseBindingText"></p></details>${guidance}`,true)
  if(unsaved)click('retryLap',retryRaceLap)
  get('pauseBindingText').style.whiteSpace='pre-line'
  refreshPauseBindings()
  click('snapshot',()=>photoMode(true))
  if(finish&&sim.fuel)observeRaceFuel(sim)
  if(sim.wind){
    const windLine=document.createElement('p')
    windLine.id='raceWindReview'
    windLine.textContent=finish?'本场风况 · '+sim.wind.label:'当前风况 · '+raceWindReadout(sim)+'。赛道图的风速箭头指向下风侧，数字单位为 km/h。'
    get('restart').parentElement.after(windLine)
  }
  const slowReview=slowZoneReview(sim)
  if(slowReview)get('restart').parentElement.after(slowReview)
  const slipstream=draftReview(sim)
  if(slipstream)get('restart').parentElement.after(slipstream)
  const fuelReview=raceFuelReview(sim)
  if(fuelReview){
    const details=document.createElement('p')
    details.id='raceFuelReview';details.textContent=fuelReview
    get('restart').parentElement.after(details)
  }
  const faults=wheelReview(sim,settings)
  if(faults)get('restart').parentElement.after(faults)
  const loadReview=cornerLoadReview(sim)
  if(loadReview)(faults??get('restart').parentElement).after(loadReview)
  const actions=get('restart').parentElement
  if(finish){
    const restart=get('restart')
    restart.classList.add('primary')
    actions.prepend(restart)
  }
  if(settings.race){
    for(const button of actions.children)if(button.id!=='resume')button.style.order='0'
  }
  if(!finish&&splitCurrent()&&(recentSplit.missed||get('toast').textContent===recentSplit.message&&performance.now()<alertUntil)){
    const summary=document.createElement('p')
    summary.id='recentSplit';summary.textContent=recentSplit.message
    get('pauseShortcuts').before(summary)
    if(get('toast').textContent===recentSplit.message)text('toast','')
    recentSplit=null
  }
  if(!finish){
    click('resume',resume)
    const button=document.createElement('button');button.id='seat';button.textContent='调整驾驶坐姿';button.onclick=adjustSeat
    if(settings.race)button.style.order='0'
    describeSeat(button)
    get('snapshot').before(button)
    practiceMenu(get('restart').parentElement)
    pauseDrivingOptions()
  }
  placePauseReview(actions,finish)
  prepareReviewTables()
  if(finish||interrupted)focusPauseTitle()
  else if(dialog.contains(document.activeElement)&&document.activeElement.matches(':focus-visible'))document.activeElement.scrollIntoView({block:'nearest'})
  click('restart',()=>{garage('restart');start()});click('back',()=>garage())
  click('volume',()=>{
    settings.sound=!settings.sound
    if(!settings.sound)sound(sim,false)
    refresh();text('volume',settings.sound?'关闭声音':'开启声音')
  })
}
const pausePhotoViews=new WeakMap()
const lastSessionPhotos=new WeakMap()
let photoSession=0,photoBeforeReset=null,cancelPhotoExport=null
function rememberPhotoReset(view){
  photoBeforeReset=view
  const button=get('photoReset')
  button.textContent=view?'撤销':'复位'
  button.title=view?'撤销构图复位（0）':'恢复默认构图，保留焦距（0）'
  button.setAttribute('aria-label',button.title)
  nextOrbitHint=0
}
function togglePhotoReset(){
  if(!photographing||orbitPointers.size)return
  if(photoBeforeReset){
    const view=photoBeforeReset
    rememberPhotoReset(null)
    angle=view.angle;elevation=view.elevation
    setOrbitZoom(view.zoom)
    return
  }
  const previous={angle,elevation,zoom}
  resetPhotoView()
  if(previous.angle!==angle||previous.elevation!==elevation||previous.zoom!==zoom)rememberPhotoReset(previous)
}
function resetPhotoView(){
  const {right,left,rear,front}=sim.damage
  angle=(right>left?1:-1)*(rear>front?Math.PI-.94:.94)
  elevation=.185
  setOrbitZoom(1)
}
function photoMode(active){
  if(photographing===active)return
  cancelPhotoExport?.()
  photoSession++
  clearPhotoDownload()
  photoExportState(false)
  if(!active)pausePhotoViews.set(sim,{angle,elevation,zoom,undo:photoBeforeReset})
  if(photoBeforeReset)rememberPhotoReset(null)
  if(active)hd.cockpit(false,renderer)
  photographing=active;photoTrace(active&&settings.photoTrace);adaptive.photo(active);get('hud').hidden=active;get('photo').hidden=!active;cancelOrbitDrag()
  photoFinish.active(active)
  const traceToggle=get('photoTraceToggle')
  traceToggle.setAttribute('aria-pressed',String(!!settings.photoTrace))
  traceToggle.textContent='静态车漆光追　'+(settings.photoTrace?'开':'关')
  get('photoGrid').hidden=!active||get('photoGridToggle').getAttribute('aria-pressed')!=='true'
  if(active){
    pauseScroll=dialog.scrollTop
    garagePositions.set(car,{angle,elevation,zoom})
    const photo=lastSessionPhotos.get(sim)
    if(photo){
      try{offerPhotoDownload(photo,'下载上一张 PNG')}
      catch{photoExportState(false,'无法恢复，请重新拍摄')}
    }
    const saved=pausePhotoViews.get(sim)
    if(saved){
      angle=saved.angle;elevation=saved.elevation
      setOrbitZoom(saved.zoom)
      if(saved.undo)rememberPhotoReset(saved.undo)
    }else resetPhotoView()
    dialog.close()
    photoToolbarFocus=null
    get('photoExit').focus({preventScroll:true})
    probe??=paintProbe(renderer,rig,2,opponents);probe.update(scene,true,sim)
    text('photoInfo',`拖动或方向键旋转　Shift + 方向键微调　${touchScreen.matches?'双指':'滚轮'}或 + / − 缩放　1–3 焦距　0 复位　按住画面或 H 预览　F 保存　·　车损 ${Math.ceil(sim.damage.total*100)}%`)
  }else{
    if(settings.quality<2){probe?.dispose();probe=null}
    const saved=garagePositions.get(car)
    angle=saved.angle;elevation=saved.elevation;zoom=saved.zoom
    drawRace(0);dialog.showModal()
    dialog.scrollTop=pauseScroll
    get('snapshot').focus({preventScroll:true})
    get('snapshot').scrollIntoView({block:'nearest'})
  }
}
function drawPhoto(){
  dirty=false;rig.root.visible=true
  const focal=Number(get('photoLens').value),flat=Math.cos(elevation)
  const filmHeight=36/Math.max(1,view.aspect)
  const halfSpan=Math.max(car.length*.35,car.length*.58/view.aspect)
  const arm=halfSpan*2*focal/filmHeight*zoom+car.length*.15
  const center=new T.Vector3(0,car.height*.47,0).applyQuaternion(rig.root.quaternion).add(rig.root.position)
  view.fov=2*Math.atan(filmHeight/(2*focal))*180/Math.PI
  view.position.set(Math.sin(angle)*flat,Math.sin(elevation),-Math.cos(angle)*flat).applyQuaternion(rig.root.quaternion).multiplyScalar(arm).add(center)
  photoClearance(sim,view,center,particles,opponents,rig,zoom)
  view.updateProjectionMatrix()
  view.lookAt(center)
  positionSun(scene,center.x,center.y,center.z,true)
  photoTraceFrame(renderer,scene,view,rig,()=>{dirty=true})
  const trace=photoTraceStatus()
  const traceState={off:'关闭',waiting:'等待静止',tracing:'累积中',ready:'采样完成',unavailable:'当前设备不可用'}[trace.phase]??'准备中'
  text('photoTraceStatus',settings.photoTrace?'车漆光追 '+traceState+(trace.pass?' · '+trace.pass+' 轮 · '+(trace.rays/1000000).toFixed(2)+' M 射线 · '+trace.triangles.toLocaleString('zh-CN')+' 个三角面':''):'')
  photoFinish.render({renderer,scene,camera:view,center,rig,reflections,draw:()=>{
    if(reflections)reflections.render(scene,view,sim.clock,sim.progress,sim.speed,sim)
    else renderer.render(scene,view)
  }})
}
function resume(){
  if(!sim||!paused||sim.finished||graphicsLost||document.hidden||!document.hasFocus())return
  last=performance.now()
  const pending=resumeInputs.get(sim)
  if(pending){
    const missingPedals=splitPedalsMissing()
    const handoff=pending.interrupted||disconnected||missingPedals
    pending.layout=''
    if(handoff)lastScreenDrive=lastKeyboardDrive=0
    pending.serial=sim.resetSerial
    pending.reconnect=handoff&&(!hasDrivingPad()||missingPedals)
    pending.connectedUntil=handoff&&!pending.reconnect?last+3200:0
    pending.until=last+4000
    pending.interrupted=false
  }
  cancelMenuPress()
  clearPausePadFocus()
  keys.resumeDriving(sim.car??car)
  endAdjustment(false);paused=false;disconnected=false;dialog.close();lag=0
  soundPending=true
  const button=drivingFocus
  drivingFocus=null
  if(pending?.reconnect||pending?.connectedUntil||button&&!button.getClientRects().length){
    const active=document.activeElement
    if(active?.closest?.('#hud button'))active.blur()
  }else if(button?.isConnected&&!button.disabled&&document.activeElement!==button&&button.getClientRects().length)button.focus({preventScroll:true})
  if(settings.sound)soundOn()
}
let recentSplit=null
function splitCurrent(){
  return recentSplit&&sim&&!sim.finished&&recentSplit.lap===sim.lap&&recentSplit.serial===sim.resetSerial&&
    (recentSplit.completed||nextTimedSplit(sim)>1)
}
function toast(message,duration=2200,notice=false){
  const now=performance.now(),panel=get('toast')
  if(notice&&panel.textContent&&now<alertUntil)return
  if(recentSplit&&recentSplit.message!==message&&panel.textContent===recentSplit.message&&now<alertUntil)recentSplit.missed=true
  text('toast',message);panel.scrollTop=0;alertUntil=now+duration
}
function announceSplit(message,duration=2200,completed=false){
  const keep=!sim.finished&&(completed||nextTimedSplit(sim)>1)
  recentSplit=keep?{message,duration,completed,lap:sim.lap,serial:sim.resetSerial,missed:false,measureAt:0,until:performance.now()+6500}:null
  toast(message,duration)
}
function updateToast(){
  const now=performance.now(),panel=get('toast')
  if(recentSplit&&!splitCurrent()){
    if(panel.textContent===recentSplit.message)panel.textContent=''
    recentSplit=null
  }
  if(!panel.textContent)return
  if(recentSplit&&panel.textContent===recentSplit.message&&now>=recentSplit.measureAt&&now<recentSplit.until){
    recentSplit.measureAt=now+200
    const height=panel.clientHeight
    if(!height||panel.scrollHeight>height+1||panel.scrollWidth>panel.clientWidth+1){
      recentSplit.missed=true
      alertUntil=recentSplit.until
    }else if(recentSplit.missed){
      alertUntil=Math.min(recentSplit.until,now+recentSplit.duration)
      recentSplit.missed=false
    }
  }
  if(now>alertUntil)panel.textContent=''
}
let launchInterrupted=false
function compileGarage(){
  const camera=frameGarage()
  const mirror=studio.userData.mirror
  compileWorld(renderer,studio,camera,true,mirror.visible?mirror.getRenderTarget():null)
}
function compileCabin(){
  const display=renderer.isWebGPURenderer?cabin.prepareMarshalDisplay():null
  const visible=display?.visible
  try{
    if(display)display.visible=true
    compileWorld(renderer,cabinScene,cabinView,true,null,settings.damage!==false,null,settings)
  }finally{
    if(display)display.visible=visible
  }
}
function compileRace(){
  if(renderer.isWebGPURenderer)beginNativeFrames()
  if(settings.quality>=2){
    probe??=paintProbe(renderer,rig,settings.quality,opponents)
    probe.prepare(settings)
  }
  reflections?.compile?.()
  releaseWetProgram()
  compileWorld(renderer,scene,view,!(settings.wet&&settings.reflections),null,settings.damage!==false,rig.root,settings,adaptive.pixel)
}
function start(practiceTarget){
  if(loading||sim||graphicsLost)return
  orbitPointers.clear()
  if(inspecting)inspect(false)
  if(settings.sound)soundOn()
  recentSplit=null
  launchInterrupted=false
  const texturesReady=warmRaceTextures([
    ()=>prewarmSky(settings.wet),
    ()=>prewarmCanopy(track,false)
  ])
  const textureDeadline=performance.now()+250
  const brief=get('gridBrief')
  const stage=(step:number,message:string)=>{
    text('loadingText',message)
    for(const [i,bar] of [...get('gridStages').children].entries())bar.classList.toggle('active',i<step)
  }
  text('gridVenue',track.title)
  text('gridSummary',[car.brand+' '+car.name,settings.wet?'湿地':'干地',get('goDetails').textContent].join('　/　'))
  text('gridTip',settings.race?'踩下油门或刹车点亮发车灯，红灯全灭后起步。':'驶过计时线开始计圈。按 R 可重置车辆。')
  brief.hidden=false
  stage(1,'正在准备赛道…')
  loading=true;get('go').disabled=true;text('hint','');text('toast','');get('loading').hidden=false
  requestAnimationFrame(()=>requestAnimationFrame(async()=>{
    let cancelPanelMaps
    try{
      if(graphicsLost)return
      // Build the route while the texture workers finish. Keep the
      // path local until all awaits preceding scene setup have completed.
      const path=takeRoute()
      // Share one deadline across the sky, paving and vegetation workers.
      // Racetrack can build any missing textures synchronously.
      const remaining=textureDeadline-performance.now()
      if(remaining>0)await waitForRaceTextures(texturesReady,remaining)
      if(graphicsLost)return
      bodyLighting.beforeDamage(true)
      if(renderer.isWebGPURenderer){
        renderer.releaseShowroom(studio,rig.root)
        // Only the showroom planes stay behind. The car keeps its buffers
        // for the road, while the floor texture can be uploaded on return.
        for(const plane of studio.children){
          if(!plane.isMesh||plane===rig.root)continue
          plane.material.map?.dispose()
          plane.geometry.dispose()
        }
      }else releaseShowroom(studio)
      sim=new Drive(path,car,settings)
      gridStart=settings.race?new GridStart(sim,gridTone):null
      driveRemembered=false
      if(Number.isFinite(practiceTarget)&&!settings.race){
        sim.practiceTarget=practiceTarget
        const mark=practiceCorner(trackCorners(),practiceTarget,track.length)
        sim.practiceLabel=mark?.turn?`T${mark.turn}`:mark?.name||'弯道'
        sim.totalIndex=wrap(practiceLaunch(practiceTarget,track.length,path.step).launchIndex,path.count)
        sim.reset(true);sim.valid=false
        sim.practiceStartSerial=sim.resetSerial
      }
      if(settings.cam>=cameraCount())settings.cam=0
      resetCamera()
      sim.player.paintColor=rig.finish[1].color.getHex()
      renderer.shadowMap.enabled=settings.quality>0.8
      const worldSettings={...settings,detailScale:1,speeds:sim.limits,carWidth:car.width}
      stage(2,'正在生成赛道与周边景观…')
      scene=racetrack(path,worldSettings);scene.add(rig.root)
      adaptive.attach(scene.userData.sun,worldSettings)
      prewarmCanopy(null)
      prepareEnvironment(scene)
      // The native race pass queues its own pipeline below. A second, late
      // compile-only pass would allocate targets just to discard them again.
      if(!renderer.isWebGPURenderer)prepareWetProgram(path)
      damageModel=deformation(rig.body,car,sim)
      cabin=cockpit({...car,color:'#'+rig.finish[1].color.getHexString()},rig.body.userData.bonnet,renderer)
      cameraBack=[6.85,10.5,-1.18,-car.length/2-0.1,cabin.eyeDepth??-0.24]
      cameraHeight=[2.42,4.98,car.height*0.68+0.33,0.59,cabin.eyeHeight??car.height*0.801]
      cabinScene=new T.Scene()
      cabinScene.environment=scene.environment
      if(renderer.isWebGPURenderer)renderer.configureEnvironment(cabinScene)
      cabinScene.add(cabin.root)
      hd.sync({carId:car.id,body:rig.body,trackId:track.id,path:sim.path,scene,cabin:cabin.root,
        inside:cameraTypes[settings.cam]===4,bodyVisible:cameraTypes[settings.cam]<3,sim,renderer})
      // Start shader compilation while the CPU builds the other cars.
      compileCabin()
      if(settings.sound)warmSound(sim)
      sim.eyeOffset=cabin.eyeOffset
      sim.seat=seat
      sim.wiperBlades=cabin.wiperBlades
      opponents=sim.rivals.map((rival,index)=>{
        const model=vehicle(car,gridColors[index],true,sim.rivals)
        rival.paintColor=model.finish[1].color.getHex()
        scene.add(model.root);model.damage=deformation(model.body,car);return model
      })
      if(settings.damage!==false){
        const bodies=[rig.body,...opponents.map(model=>model.body)]
        if(cabin.hood)bodies.push(cabin.hood)
        cancelPanelMaps=preparePanelMaps(bodies,car)
        // Dispatch the panel worker and the cabin's first pipeline jobs
        // before the synchronous road shader graph occupies this thread.
        if(cancelPanelMaps)await Promise.resolve()
        if(graphicsLost||rendererLost())return
      }
      particles=effects(scene,path,settings,rig,opponents,renderer)
      if(settings.wet)reflections=rainReflections(renderer,[rig,...opponents],path,settings.reflections,settings.fastReflections,settings)
      compileRace()
      get('frameRate').hidden=!settings.showFps
      text('frameRate','… FPS')
      frameStart=0
      lapKey=recordKey()
      const record=knownLap(lapKey)
      best=record.lap??0;bestUnavailable=record.unavailable;showRaceBest();text('raceName',track.title)
      beginTimedSession(sim,best)
      const coach=createLapCoach(track.length,trackCorners())
      if(coach)lapCoachSessions.set(sim,coach)
      lapPacer=coach&&!settings.race?createLapPacer(sim,coach,scene,alignVehicle):undefined
      sim.onLap=(remaining,dt)=>{
        recordRaceLap(sim,remaining,dt,stepStartProgress)
        const valid=sim.settings.race?completeLapRecord(sim)&&sim.lastValid:timedLapComparable(sim)
        const improved=coach?.finish(sim,valid&&!changedSinceOpening(sim))
        lapPacer?.finish(sim,improved)
        const wasPending=pendingLaps.has(lapKey)
        const personalBest=valid&&updateRaceBest(sim.last)
        const result=!valid?'':pendingLaps.has(lapKey)?' · 页面暂存':wasPending?' · 圈速已保留':''
        announceSplit(lapFeedback(sim,personalBest)+result,personalBest||wasPending&&valid?3800:3000,valid&&!(sim.practiceTarget!=null&&sim.lap===2))
        if(sim.finished)pause(true)
      }
      view.clearViewOffset();lag=0;paused=false;disconnected=false;get('garage').hidden=true
      stage(3,'正在准备光照与反射…')
      if(settings.damage!==false){
        // Let the queued GPU work begin before warming the CPU contact path.
        await Promise.resolve()
        if(graphicsLost||rendererLost())return
        warmImpact(rig.body,car)
      }
      const ready=await finishShaders(renderer)
      if(!ready||graphicsLost)return
      stage(4,settings.race?'正在布置发车位…':'正在就位…')
      // Warm mirror targets, dashboard textures and VAOs under the loading cover.
      drawRace(0,undefined,settings.cam===1?0:1,true)
      // Give Three a fresh node frame while the GPU finishes the first view.
      // WebGPU queues both views in order and the final fence covers both.
      if(renderer.isWebGPURenderer){
        await new Promise(requestAnimationFrame)
        if(graphicsLost||rendererLost())return
      }else if(!await finishWarmFrame(renderer)||graphicsLost)return
      if(settings.cam===4){
        drawRace(0,undefined,0)
        if(!await finishWarmFrame(renderer)||graphicsLost)return
      }
      drawRace(0)
      if(!await finishWarmFrame(renderer)||graphicsLost)return
      keys.clear()
      last=0
    }catch(error){
      // A lost device may reject its queue fence. The recovery handler owns
      // this session until it can restore the paused scene on the new device.
      if(graphicsLost||rendererLost())return
      console.error(error)
      garage();open('赛道载入失败','<p>请尝试降低渲染分辨率或重新打开游戏。</p>')
      if(renderer.isWebGPURenderer)offerWebGL(get('contents'))
    }
    finally{
      cancelPanelMaps?.()
      loading=false;get('go').disabled=false;get('loading').hidden=true;brief.hidden=true
      // Showing the HUD signals that driving input can be accepted. A lost
      // context may have paused the race during any of the warm-up frames.
      if(sim)raceHud.hidden=false
      if(!sim)restoreGaragePreferences()
      else if(launchInterrupted||document.hidden||!document.hasFocus()||graphicsLost||rendererLost())interruptDriving()
    }
  }))
}
function updateGuideBindings(){
  if(get('guideBindings'))text('guideBindings',padInstructions())
  const hint=get('guideKeys')
  if(!hint)return
  const labels=menuPadLabels(),back=labels.pause||labels.mode||labels.conditions
  const pages=pickerMoves.filter(code=>labels[code]).map(code=>labels[code])
  text('guideKeys',(pages.length?`${pages.join('、')} 翻页。`:'')+(back?`${back} 返回车库。`:''))
  hint.hidden=!hint.textContent
}
function guideAction(type){
  if(sim||!dialog.open||!get('fullGuide'))return false
  if(document.hidden||!document.hasFocus()||graphicsLost||pickerHandled)return true
  if(type==='pause'||type==='mode'||type==='conditions'){
    pickerHandled=true
    dialog.close()
  }else if(pickerMoves.includes(type)){
    pickerHandled=true
    const previous=type==='prev'||type==='pickCar'||type==='trackPrev'
    const page=Math.max(40,dialog.clientHeight-dialog.querySelector('.bar').offsetHeight-32)
    if(!previous&&dialog.scrollTop+dialog.clientHeight>=dialog.scrollHeight-1)dialog.scrollTop=0
    else if(previous&&dialog.scrollTop<=0)dialog.scrollTop=dialog.scrollHeight
    else dialog.scrollTop+=previous?-page:page
  }
  return true
}
function action(type){
  if(loading)return
  if(guideAction(type))return
  if(orbitPadAction(type)||pausePadAction(type))return
  if(!sim&&garagePickerAction(type))return
  if(type==='conditions'){
    if(!sim&&!dialog.open&&!inspecting&&!graphicsLost&&!get('garage').hidden&&document.hasFocus())options()
    return
  }
  if(!sim&&dialog.open&&optionsInput&&get('toggles')&&optionPadActions.has(type)){
    optionsInput(type)
    return
  }
  if(type==='lost'){
    if(sim&&!sim.finished){
      disconnected=true
      releaseMenuInputs()
      pause(false,true)
      if(touchContacts.size)clearTouchControls()
    }
    return
  }
  if(photographing){if(type==='pause'||type==='mode')photoMode(false);return}
  if(sim&&(document.hidden||!document.hasFocus()||graphicsLost)){
    if(!paused)interruptDriving()
    return
  }
  if(adjusting&&(type==='pause'||type==='mode')){endAdjustment();return}
  if(type==='mode'&&paused){garage();return}
  if(type==='pause'&&sim?.finished){garage('restart');start();return}
  if(type==='cam'&&!sim&&!dialog.open){inspect(!inspecting);return}
  if(type==='heat'){settings.heat=!settings.heat;dirty=true;store();return}
  if(type==='pause'){if(dialog.open&&!sim)return;if(!sim)start();else if(paused)resume();else pause();return}
  if(!sim&&!dialog.open){
    if(type==='prev'||type==='next')showCar(cars.indexOf(car)+(type==='prev'?-1:1))
    if(type==='trackPrev'||type==='trackNext')showTrack(wrap(track.index+(type==='trackPrev'?-1:1),tracks.length))
    if(type==='mode'){settings.race=!settings.race;refresh()}
  }
  if(!sim||paused)return
  if(type==='reset'){
    const firstPracticeReset=sim.practiceStartSerial===sim.resetSerial&&sim.practiceTarget!=null
    cancelHudPresses()
    const pending=touchContacts.size?rememberScreenInputs():resumeInputs.get(sim)
    clearTouchControls();keys.resetDriving();sound(null,false);sim.reset();sim.driverResetLap=sim.lap;particles?.reset(sim)
    if(pending){
      pending.serial=sim.resetSerial
      pending.connectedUntil=0
      pending.until=pending.fingers.size||pending.held.size?performance.now()+4000:0
    }
    scene.userData.resetTrackSignal?.(sim);displaySignal('');resetCamera()
    const goal=firstPracticeReset?practiceGoal(sim,track.length):null
    const outcome=goal?.interrupted==='车辆已复位'?practiceOutcome(goal):''
    const timing=sim.practiceTarget!=null&&sim.lap===1?'起步段已复位 · 第 2 圈开始整圈计时':'车辆复位 · 本圈无效'
    if(outcome)toast(`${timing} · ${outcome}`,3800)
    else toast(timing)
  }
  if(type==='cam'){settings.cam=(settings.cam+1)%cameraCount();resetCamera();store();toast(cameraChoices[settings.cam],1000,true)}
}
let garageView=null
const viewerPositions=new WeakMap()
function inspect(enabled,pickerSession=null){
  cancelPaintPress()
  if(inspecting===enabled)return
  cancelOrbitDrag()
  if(enabled){
    const focus=get('garage').contains(document.activeElement)?document.activeElement:get('inspect')
    garageView={id:car.id,angle,elevation,zoom,focus,pickerSession}
    text('leave',pickerSession?'返回选车　×':'返回车库　×')
    suspendOrbitButtons()
  }else{
    const mode=get('viewer').querySelector('[data-angle].active')?.dataset.angle??'-0.94'
    viewerPositions.set(car,{angle,elevation,zoom,mode,wingTarget,wingPosition})
  }
  inspecting=enabled;get('viewer').hidden=!enabled;get('garage').hidden=enabled;get('watermark').hidden=enabled
  if(!enabled)studioEnvironment?.reset()
  if(enabled){
    const saved=viewerPositions.get(car)
    if(saved&&(saved.mode!=='wing'||!get('wing').hidden)){
      preset(saved.mode)
      angle=saved.angle;elevation=saved.elevation
      setOrbitZoom(saved.zoom)
      if(wingView){
        selectWing(saved.wingTarget)
        wingPosition=saved.wingPosition
        rig.animate(0,0,false,null,Math.max(0,wingPosition),Math.max(0,-wingPosition))
      }
    }else preset('-0.94')
    const active=get('viewer').querySelector('[data-angle].active')
    active.focus({preventScroll:true})
    active.scrollIntoView({block:'nearest',inline:'nearest'})
  }else{
    preset('-0.94')
    if(garageView?.id===car.id){angle=garageView.angle;elevation=garageView.elevation;setOrbitZoom(garageView.zoom)}
    const original=garageView?.focus
    const target=get('swatches').contains(original)?get('swatches').querySelector('[aria-pressed="true"]'):original
    if(target?.isConnected&&!target.disabled)target.focus({preventScroll:true})
    if(!get('garage').contains(document.activeElement))get('inspect').focus({preventScroll:true})
    const session=garageView?.pickerSession
    garageView=null
    resize()
    if(session&&!loading&&!graphicsLost&&!sim&&!dialog.open)picker(true,hasDrivingPad(),session)
  }
}
function selectWing(position){
  wingTarget=position
  for(const button of document.querySelectorAll('[data-trim]')){
    const active=+button.dataset.trim===position
    button.classList.toggle('active',active)
    button.setAttribute('aria-pressed',String(active))
  }
}
function markPreset(value){
  for(const button of get('viewer').querySelectorAll('[data-angle]')){
    const active=button.dataset.angle===value
    button.classList.toggle('active',active)
    button.setAttribute('aria-pressed',String(active))
  }
}
function setOrbitZoom(value){
  const closest=inspecting?0.4:0.6
  const next=clamp(value,closest,1.65)
  if(photoBeforeReset&&zoom!==next)rememberPhotoReset(null)
  if(zoom!==next&&(next===closest||next===1.65||zoom===closest||zoom===1.65))nextOrbitHint=0
  zoom=next;dirty=true
  if(!inspecting&&!photographing)return
  const limit=zoom===closest?'（最大）':zoom===1.65?'（最小）':''
  text(inspecting?'viewerZoom':'photoZoom',`缩放 ${Math.round(100/zoom)}%${limit}`)
  const controls=inspecting?['closer','further']:['photoCloser','photoFurther']
  for(const id of controls){
    const button=get(id),blocked=id===controls[0]?zoom===closest:zoom===1.65
    button.setAttribute('aria-disabled',String(blocked))
    button.style.opacity=blocked?'.5':''
  }
}
function preset(value){
  if(value==='wing'&&get('wing').hidden)return
  if(orbitPointers.size)cancelOrbitDrag()
  wingView=value==='wing';get('aeroModes').hidden=!wingView
  wingPosition=0;selectWing(0);rig.animate(0,0,false)
  orthographic=!wingView&&value!=='-0.94';setOrbitZoom(1)
  angle=wingView?-1.02:value==='top'?-Math.PI/2:+value;elevation=wingView?0.36:value==='top'?Math.PI/2-0.00001:orthographic?0:0.23
  markPreset(value)
}
function showroomSpace(width,height){
  let left=0,right=width,top=0,bottom=height
  if(inspecting){
    const viewer=get('viewer')
    top=Math.max(viewer.firstElementChild.getBoundingClientRect().bottom,get('leave').getBoundingClientRect().bottom)
    bottom=(wingView?get('aeroModes'):viewer.querySelector('nav')).getBoundingClientRect().top
  }else{
    const stage=get('stage')
    const info=stage.querySelector('.info').getBoundingClientRect()
    top=stage.getBoundingClientRect().top
    bottom=stage.querySelector('.orbit').getBoundingClientRect().top
    if(width<=height)top=Math.max(top,info.bottom,get('swatches').getBoundingClientRect().bottom)
    else{
      left=Math.max(info.right,get('swatches').lastElementChild.getBoundingClientRect().right)
      right=stage.getBoundingClientRect().right
    }
  }
  const span=Math.max(width*.25,right-left),rise=Math.max(height*.14,bottom-top)
  return {width:span*.94,height:rise*.92,
    offsetX:width*.5-clamp((left+right)*.5,span*.5,width-span*.5),
    offsetY:height*.5-clamp((top+bottom)*.5,rise*.5,height-rise*.5)}
}
function showroomBounds(){
  if(rig.showroomBounds)return rig.showroomBounds
  const bounds=new T.Box3(),part=new T.Box3()
  rig.root.updateMatrixWorld(true)
  rig.body.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.isInstancedMesh)return
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
    bounds.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld))
  })
  for(const wheel of rig.wheels)bounds.expandByObject(wheel.pivot)
  rig.showroomBounds=bounds
  return bounds
}
function wingBounds(){
  if(rig.wingBounds)return rig.wingBounds
  const {flap,formulaWing}=rig.body.userData
  const hinge=flap??formulaWing.hinge
  hinge.updateWorldMatrix(true,true)
  const pivot=hinge.getWorldPosition(new T.Vector3())
  const bounds=new T.Box3(),part=new T.Box3(),matrix=new T.Matrix4()
  for(const mesh of hinge.children){
    if(!mesh.isMesh)continue
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
    for(const tilt of flap?[-.48,0,.35]:[0,.316]){
      matrix.makeRotationX(tilt).setPosition(pivot).multiply(mesh.matrix)
      bounds.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(matrix))
    }
  }
  if(flap){
    rig.wingSpan=[bounds.min.x,bounds.max.x]
    bounds.min.x=pivot.x-.58;bounds.max.x=pivot.x-.136
    bounds.expandByPoint(pivot.add(new T.Vector3(-.358,.04,-.149)))
  }else{
    bounds.expandByObject(formulaWing.ram)
    bounds.expandByObject(formulaWing.socket)
  }
  rig.wingBounds=bounds.expandByScalar(.025)
  return rig.wingBounds
}
function drawGarage(){
  if(!dirty)return
  dirty=false
  const camera=frameGarage()
  if(studioEnvironment?.render)studioEnvironment.render(camera)
  else renderer.render(studio,studioEnvironment?.cameraFor?.(camera)??camera)
}
function frameGarage(){
  const width=Math.max(1,innerWidth),height=Math.max(1,innerHeight)
  const aspect=width/height,space=showroomSpace(width,height)
  renderer.shadowMap.enabled=settings.quality>0.8
  studio.userData.mirror.visible=!wingView&&!orthographic&&settings.quality>0.8&&elevation<0.95
  const bounds=wingView?wingBounds():showroomBounds()
  const center=bounds.getCenter(new T.Vector3()),extent=bounds.getSize(new T.Vector3())
  const east=Math.sin(angle),south=-Math.cos(angle),flat=Math.cos(elevation),rise=Math.sin(elevation)
  if(inspecting&&orthographic){
    const top=elevation>1.54,side=Math.abs(east)>0.5
    const span=side?extent.z:extent.x,tall=top?extent.x:extent.y
    const size=Math.max(span*height/(1.8*space.width),tall*height/(1.72*space.height),tall/1.2)*zoom
    Object.assign(planView,{left:-size*aspect,right:size*aspect,top:size,bottom:-size});planView.updateProjectionMatrix()
    planView.setViewOffset(width,height,space.offsetX,space.offsetY,width,height)
    planView.position.set(east*flat,rise,south*flat).multiplyScalar(10).add(center)
    planView.lookAt(center);return planView
  }
  view.fov=28
  const tangent=Math.tan(view.fov*Math.PI/360)/height
  let distance=wingView?(rig.body.userData.flap?1.13:1.5255):car.length*(inspecting?1.18:.81)
  let nearest=0
  for(const lateral of [-extent.x*.5,extent.x*.5])for(const vertical of [-extent.y*.5,extent.y*.5])for(const length of [-extent.z*.5,extent.z*.5]){
    const along=lateral*east+length*south
    const across=Math.abs(lateral*south-length*east)
    const up=Math.abs(vertical*flat-along*rise)
    const depth=along*flat+vertical*rise
    nearest=Math.max(nearest,depth)
    distance=Math.max(distance,depth+Math.max(across/space.width,up/space.height)/tangent)
  }
  const requested=distance*zoom
  if(wingView&&rig.wingSpan){
    const edge=east<0?bounds.min.x-rig.wingSpan[0]:rig.wingSpan[1]-bounds.max.x
    nearest+=Math.max(0,edge)*Math.abs(east)*flat
  }
  const arm=Math.max(requested,nearest+view.near+.08)
  if(arm>requested)view.fov=Math.atan(tangent*height*requested/arm)*360/Math.PI
  view.position.set(east*flat,rise,south*flat).multiplyScalar(arm).add(center);view.lookAt(center)
  view.setViewOffset(width,height,space.offsetX,space.offsetY,width,height)
  return view
}
const target=new T.Vector3()
// The T-camera shares the full-car rendering path with the bonnet camera.
const cameraTypes=[0,4,1,2,3,2]
let cameraBack,cameraHeight
const raceHud=get('hud'),speedPanel=raceHud.querySelector('.speed')
const compactGap=document.createElement('small')
compactGap.id='compactRaceGap'
compactGap.setAttribute('aria-hidden','true')
get('raceName').after(compactGap)
const timerCaption=document.createElement('span'),timerGaps=document.createElement('span')
timerGaps.id='timerGaps'
get('timer').previousElementSibling.replaceChildren(timerCaption,timerGaps)
const tachBar=get('tach').firstElementChild,brakeBar=get('brake'),gasBar=get('gas')
let lastRev=-1,lastBrake=-1,lastGas=-1
const drsLabels={'DRS OPEN':'DRS 已开启',OPENING:'DRS 开启中',CLOSING:'DRS 关闭中','DRS READY':'DRS 就绪'}
const shiftLabels={WAIT:'换挡请求过快',RETRY:'可重新拨片',MIN:'已是最低挡',MAX:'已是最高挡',HIGH:'目标转速过高',LOW:'目标转速过低',RPM:'转速保护'}
function pedalHint(){
  if(sim.finished||disconnected)return ''
  if(reverseRequested(sim)){
    if(!sim.reversing)return '挂倒挡中'
    const status=pedalStatus(sim)
    if(status==='0%')return '倒挡无动力 · 电量耗尽'
    if(status==='RMAX'||status==='RLIM')return '倒车限速'
    if(sim.speed>=-.035)return driveRequest(sim)>0?'倒车起步':'已挂倒挡'
    return '倒车中'
  }
  if(sim.reversing)return sim.speed<-.035?'倒车滑行':'已挂倒挡'
  if(sim.reverseCoast&&sim.speed<0)return brakeRequest(sim)>0?'倒车制动':'倒车滑行'
  if(!settings.assist)return ''
  if(assistedBraking(sim))return '辅助制动中 · 自动刹车'
  if(throttleLimited(sim))return sim.throttle?'辅助制动 · 自动限油':'辅助制动 · 自动收油'
  return '辅助已开'
}
function telemetry(motion){
  wheelTelemetry(sim,settings,touchScreen.matches)
  const station=wrap(sim.progress,track.length),marks=trackCorners()
  if(sim.finished||motion||sim.reverseCoast&&sim.speed<-.035){text('corner','');return}
  const next=marks.find(mark=>mark.distance%track.length>station)??marks[0]
  const distance=next?wrap(next.distance-station,track.length)||track.length:Infinity
  const approach=settings.race&&finalCornerApproach(sim,track)
  if(approach&&(approach.turn===next||approach.atFinish&&sim.progress+distance>=eventLaps(sim)*track.length)){
    const label=approach.apex?(approach.atFinish?'终点弯心':'末弯弯心'):'末弯入口'
    const direction=approach.turn.direction==='R'?'↱':'↰'
    text('corner',`${label}　${direction}　${approach.distance} m`)
    return
  }
  if(!next||settings.race&&sim.progress+distance>=eventLaps(sim)*track.length){
    const remaining=raceRunIn(sim,track)
    text('corner',Number.isFinite(remaining)?`终点　${Math.ceil(remaining)} m`:'')
    return
  }
  const arrow=next.direction==='R'?'↱　':next.direction==='L'?'↰　':''
  const goal=sim.practiceTarget!=null?practiceGoal(sim,track.length):null
  const point=goal&&practiceTargetInfo(sim,goal)
  const prefix=point?.crossing?'跨线':''
  if(point?.exit&&point.remaining<=Math.ceil(distance)){
    text('corner',`${point.line||prefix+point.point}　${point.remaining} m`)
    return
  }
  const target=point&&!point.exit&&next.distance%track.length===point.station%track.length&&point.remaining===Math.ceil(distance)
  const brake=target&&goal&&!settings.race&&brakeRequest(sim)<=0.025&&(sim.handTravel??0)<=0.025&&!(settings.assist&&sim.assistBrake>0.045)?previousBrakeDistance(sim,goal):Infinity
  const brakeCue=target&&goal?practiceBrakeCueText(brake,distance,goal.brakeReference,point.crossing?track.length-sim.progress:Infinity):''
  const cornerName=brakeCue&&next.turn?'T'+next.turn:`${next.turn?'T'+next.turn+'　':''}${next.name||'弯道'}`
  text('corner',`${target?prefix+'目标　':''}${cornerName}　${arrow}${Math.ceil(distance)} m${brakeCue}`)
}
const slopeFrame={}
let chaseBack=Infinity
function alignVehicle(model,point,yaw,index,vehicleCar){
  const {root,wheels,deckOffsets}=model
  roadFrame(point,yaw,slopeFrame)
  fitWheelbase(slopeFrame,particles,index,root.position,yaw,vehicleCar)
  root.rotation.set(slopeFrame.pitch,-yaw,slopeFrame.roll,'YXZ')
  wheelDeckOffsets(root,particles,index,wheels,deckOffsets)
}
function renderRoad(cam){
  // Mirrors and probe faces share the road pose with the main view. Keep
  // camera matrices, frustum selection and lighting live for every pass.
  const shareWorld=scene.matrixWorldAutoUpdate&&(cam===4||cam<3&&settings.quality>=2)
  if(!shareWorld)return renderRoadViews(cam)
  scene.updateMatrixWorld()
  scene.matrixWorldAutoUpdate=false
  try{
    return renderRoadViews(cam)
  }finally{
    scene.matrixWorldAutoUpdate=true
  }
}
function renderRoadViews(cam){
  if(cam===4)cabin.renderMirror?.(renderer,scene,view,rig.root,performance.now(),cabinView.position,cabinView,sim,paused||photographing,opponents)
  if(cam<3&&settings.quality>=2){
    probe??=paintProbe(renderer,rig,settings.quality,opponents)
    probe.update(scene,false,sim)
  }else if(settings.quality<2&&probe){probe.dispose();probe=null}
  advanceDriveLight(scene,sim,rig,opponents)
  if(raceOptics.render({renderer,scene,camera:view,sim,settings,cam,rig,opponents,reflections,scale:adaptive.effects,reducedMotion:!!reducedMotion?.matches}))return
  if(reflections)return reflections.render(scene,view,sim.clock,sim.progress,sim.speed,sim,cam===4?cabinScene:undefined)
  if(cam===4&&renderer.isWebGPURenderer){
    // Three r170 normally resolves the linear target to the screen after
    // each render and clearDepth(). Keep the road in HDR until the cabin
    // pass loads its color and performs the single final output transform.
    const target=renderer._getFrameBufferTarget()
    if(target){
      renderer.setRenderTarget(target)
      try{renderer.render(scene,view)}finally{renderer.setRenderTarget(null)}
      return
    }
  }
  renderer.render(scene,view)
}
function renderCabin(backdrop){
  const {autoClear,autoClearColor}=renderer
  try{
    cabin.update(sim,opponents,paused||photographing)
    // With a deferred road pass, cockpit geometry fills depth before SSR.
    // Other modes have already drawn the road and need to preserve its color.
    if(renderer.isWebGPURenderer){
      renderer.autoClear=true
      renderer.autoClearColor=!!backdrop
    }else{
      renderer.autoClear=!!backdrop
      if(!backdrop)renderer.clearDepth()
    }
    raceOptics.renderCabin(renderer,()=>renderer.render(cabinScene,cabinView))
  }finally{
    if(backdrop){backdrop.releaseWetFrame?.();backdrop.visible=false}
    renderer.autoClear=autoClear
    if(renderer.isWebGPURenderer)renderer.autoClearColor=autoClearColor
  }
}
function drawRace(elapsed,input,cameraIndex=settings.cam,prewarm=false){
  dirty=false
  const {path,index,x,y,z,yaw,speed,rev}=sim,point=sim.road??path.get(index),cam=cameraTypes[cameraIndex]
  if(!prewarm&&cameraIndex===settings.cam)hd.cockpit(cam===4,renderer,cam<3)
  rig.root.visible=cam<3;rig.root.position.set(x,y+0.008,z);alignVehicle(rig,point,yaw,index,car)
  rig.body.rotation.x=sim.pitch;rig.body.rotation.z=sim.roll;rig.body.position.y=sim.heave
  rig.animate(sim.spin,sim.steer,sim.brake>0.08,sim.wheels,sim.trim,sim.airbrake,sim.speed,sim.rev,sim.clock,cabin.updateWipers(sim,cam===4),sim)
  updateRaceFinish(rig,sim)
  damageModel.dent(sim.damage,sim)
  opponents.forEach((model,index)=>{
    const rival=sim.rivals[index],here=rival.road
    model.damage.dent(rival.damage,sim,rival)
    model.root.position.copy(here).add(target.set(here.rx*rival.side,0.008-here.bank*rival.side,here.rz*rival.side))
    alignVehicle(model,here,here.yaw+rival.heading,Math.floor(rival.distance/path.step),rival.car??car)
    model.body.rotation.x=rival.pitch;model.body.rotation.z=rival.roll;model.body.position.y=rival.heave
    model.animate(0,rival.steer,rival.braking,rival.wheels,rival.trim,rival.airbrake??0,rival.speed,0,sim.clock)
  })
  cameraYaw=cam>=2?yaw:chaseYaw(cameraYaw,sim,elapsed,!!reducedMotion?.matches)
  const back=cameraBack[cam],high=cameraHeight[cam]
  const displayPlan=cam===4&&settings.measured?planDriverDisplay(settings.screenHeight,settings.eyeDistance,
    settings.driverDisplay,innerWidth,innerHeight,devicePixelRatio):undefined
  const measured=displayPlan?.fov??0
  const speedFov=reducedMotion?.matches?0:cam<2?chaseSpeedFov(speed):clamp(speed/82)*9
  view.fov=measured||((cam===1?59:64)+speedFov);applyDriverDisplay(view,displayPlan)
  const east=Math.sin(cameraYaw),south=-Math.cos(cameraYaw)
  if(cam>=2){
    leaveChase(sim);chaseBack=Infinity
    if(cameraIndex===onboardIndex&&hasOnboardCamera(car))onboardView(view,rig.root,rig.body,!!reducedMotion?.matches)
    else mountedCamera(view,rig.root,cam===4?null:rig.body,high,back,cam===4?null:particles,index,!!reducedMotion?.matches)
  }else{
    roadFrame(point,cameraYaw,slopeFrame)
    const limit=chaseLimit(path,index,sim,east,south,back,view)
    const distance=chaseDistance(chaseBack,limit,elapsed,sim,view,back)
    if(elapsed>0)chaseBack=distance
    const ratio=chaseRatio(distance,back)
    const ahead=chaseAim(cam===0?7:9,sim,elapsed)*ratio**3+.05*(1-ratio)
    chaseFraming(sim,view,slopeFrame,back,distance,high,ahead,east,south,elapsed,rig.body,opponents,particles)
  }
  if(cam===4){
    const position=adjusting&&seatComparison?seatComparison:seat
    const tilt=position.tilt*Math.PI/180+(measured||reducedMotion?.matches?0:driverPitch(sim,rig.root.rotation.x,rig.root.rotation.z,view,position))
    const lookStep=elapsed>0?Math.min(elapsed*3.8,0.16):0
    const lookYawTarget=(keys.has('KeyJ')?1:0)-(keys.has('KeyL')?1:0)
    const lookPitchTarget=(keys.has('KeyI')?1:0)-(keys.has('KeyK')?1:0)
    cabinLookYaw+=(lookYawTarget*0.62-cabinLookYaw)*Math.min(1,lookStep*7)
    cabinLookPitch+=(lookPitchTarget*0.24-cabinLookPitch)*Math.min(1,lookStep*7)
    view.translateX(cabin.eyeOffset)
    view.translateY(position.lift/100);view.translateZ(position.reach/100);view.rotateX(tilt)
    cabinView.position.set(0,position.lift/100,position.reach/100)
    cabinView.position.add(cabin.headOffset?.(cabinLookYaw,cabinLookPitch)??new T.Vector3())
    // The cabin scene is mounted on the car root, so its camera uses local
    // head pitch only. Copying the chase camera's world yaw/roll here would
    // rotate the dashboard twice after a corner or body roll.
    applyDriverLook(view,cabinView,tilt,cabinLookYaw,cabinLookPitch,position.lift/100,position.reach/100)
    cabinView.aspect=view.aspect;cabinView.fov=measured||cabin.fov(view.aspect,position);applyDriverDisplay(cabinView,displayPlan)
  }else if(elapsed>0){
    const settle=Math.max(0,1-elapsed*8)
    cabinLookYaw*=settle;cabinLookPitch*=settle
  }
  if(!prewarm)hd.scenery?.(view.position)
  scene.userData.update?.(sim)
  particles.update(sim,view,elapsed)
  positionSun(scene,x+east*15,y,z+south*15)
  const changedTiming=changedSinceOpening(sim)
  lapPacer?.present(prewarm||changedTiming)
  let backdrop
  try{backdrop=prewarm?warmRoad(renderer,scene,()=>renderRoad(cam)):renderRoad(cam)}
  finally{lapPacer?.hide()}
  if(cam===4)renderCabin(backdrop)
  // Loading renders the alternate cameras only to populate GPU resources.
  // Leave the HUD, telemetry and track map to the selected driving view.
  if(loading&&cameraIndex!==settings.cam)return
  displaySignal(sim.finished?'':sim.trackSignal||'',!sim.finished&&sim.wrongWay.active,showFinalLapNotice(sim))
  const hideSpeed=cam===4&&sim.car.id!==12&&(!measured||measured>=60)
  if(speedPanel.hidden!==hideSpeed)speedPanel.hidden=hideSpeed
  raceHud.classList.toggle('in-cabin',cam===4)
  const lapValid=sim.finished?sim.lastValid:sim.valid
  const lapIssue=settings.race&&lapValid===false?raceLapIssue(sim):''
  const lapStatus=lapValid===false?' 无效'+(lapIssue?'（'+lapIssue+'）':''):sim.finished&&!completeLapRecord(sim)?' 圈速未记录':''
  const launching=sim.practiceTarget!=null&&sim.lap===1
  const label=sim.finished?'末圈时间':launching?'起步段用时':'本圈时间'
  const delta=sim.finished||launching||changedTiming?undefined:lapCoachSessions.get(sim)?.liveDelta(sim)
  const timerHeading=label+(delta!==undefined?' · 时差 '+(delta>=.005?'+':delta<=-.005?'−':'')+Math.abs(delta).toFixed(2)+' s':'')
  if(timerCaption.textContent!==timerHeading)timerCaption.textContent=timerHeading
  const gaps=nearbyRaceIntervals(sim,true)
  if(timerGaps.textContent!==gaps)timerGaps.textContent=gaps
  const nearestGap=gaps?nearbyRaceIntervals(sim,true,true):''
  if(compactGap.textContent!==nearestGap)compactGap.textContent=nearestGap
  text('timer',lapClock())
  const rank=settings.race?position():null
  const standing=rank==null?'名次待确认':`P${rank}/${raceFieldSize(sim)}`
  const finalLapLabel=isFinalRaceLap(sim)?'　最后一圈':''
  text('lap',launching?'弯道练习':(settings.race?`${standing}　${sim.lap}/${eventLaps(sim)}${finalLapLabel}`:`第 ${sim.lap} 圈`)+lapStatus)
  text('velocity',speedReading(sim))
  const gearLabel=indicatedGear(sim,car.cyl||sim.setup.gears.length>1?sim.gear:'D')
  const gear=get('gear')
  const manual=manualGear(sim)
  text('gear',manual?sim.gear:gearLabel)
  gear.classList.toggle('manual',manual)
  if(manual)gear.style.setProperty('--hold',(gearProgress(sim)??0)*100+'%')
  const drs=sim.setup.gt3||sim.setup.formula&&sim.setup.active?drsLabels[drsStatus(sim)]:''
  const shift=shiftLabels[shiftCaption(sim)]
  const hint=pedalHint()
  const condition=shift||(settings.wet?'湿地':'干地')
  text('revs',`${Math.round(rev*car.rpm)} RPM　/　${condition}${hint?'　'+hint:''}${sim.setup.formula&&drs?'　'+drs:''}`)
  const energy=sim.energy
  const netKW=energy?netBatteryPower(sim):null
  const wing=sim.setup.gt3?`${sim.airbrake>0.1?'空气制动':drs||'下压力'}　${Math.round((sim.downforce||0)/9.81)} kgf`:''
  const tank=fuelGaugeState(sim)
  const fuel=raceFuelHint(sim,tank)
  const vehicleEnergy=energy?`${energy.type}　${chargeText(energy.soc,energy)}　${batteryTemperature(energy)}°C　${netKW<0?'回收 ':''}${powerText(netKW===null?null:Math.abs(netKW))}`:wing
  const coolant=settings.engineThermalSimulation&&sim.engineThermal
  const engineThermal=coolant?'冷却液 '+Math.round(coolant.temperature)+'°C'+(coolant.powerScale<1?' · 限扭 '+Math.min(99,Math.round(coolant.powerScale*100))+'%':''):''
  text('energy',[vehicleEnergy,fuel,engineThermal].filter(Boolean).join('　/　'))
  if(lastRev!==rev){
    tachBar.style.width=rev*100+'%'
    if(lastRev<0||(lastRev>0.91)!==(rev>0.91))tachBar.style.background=rev>0.91?'#ff552b':'#4ee7ff'
    lastRev=rev
  }
  const brake=brakeRequest(sim),gas=driveRequest(sim),blend=brakeBlend(sim)
  if(lastBrake!==brake){brakeBar.style.width=brake*49+'%';lastBrake=brake}
  if(lastGas!==gas){gasBar.style.width=gas*49+'%';lastGas=gas}
  brakeBar.classList.toggle('blended',blend!==null)
  if(blend!==null)brakeBar.style.setProperty('--recovery',Math.round(blend*100)+'%')
  if(touchVisible())syncTouchPedals()
  const heading=yaw-point.yaw
  const motion=sim.finished?'':reverseMotion(sim,heading)
  const conflict=touchConflictHint(input)
  if(gridStart&&!gridStart.released){
    text('hint',conflict||(gridStart.armed?'可预踩油门 · 红灯全灭后起步':'踩油门或制动准备发车'))
  }else if(!sim.started){
    const goal=practiceGoal(sim,track.length)
    const point=practiceTargetInfo(sim,goal)
    let target=''
    if(point){
      const label=point.line||(point.crossing?'跨线目标':'目标')
      target=`${label} ${sim.practiceLabel} · ${point.remaining} m`
    }else if(launching&&goal?.beforeStart&&sim.progress<track.length){
      target=`练习已复位 · 距计时起点 ${Math.ceil(track.length-sim.progress)} m`
    }
    const touch=preferTouchHints()
    const launch=conflict||(touch?'按住油门起步':launchHint())
    text('hint',target?`${target}　·　${launch}`:conflict||`${launch}　·　${touch?'长按刹车倒车':drivingHint()}`)
  }else if(motion&&Math.cos(heading)<-0.38){
    text('hint',`${motion}　·　${preferTouchHints()?'点右上角复位':resetHint()}`)
  }else if(conflict){
    text('hint',conflict)
  }else if(assistedBraking(sim)||throttleLimited(sim))text('hint',hint)
  else text('hint',hideSpeed&&shift?`未换挡 · ${shift}`:hideSpeed&&!sim.trackSignal?cabinFuelHint(sim,tank):'')
  telemetry(motion);drawMap(get('map'),track,true,sim)
  updateToast()
}
let last=performance.now(),stepStartProgress,driveRemembered=false
let soundPending=false,gameReady=false
let nativeFrames=null
function beginNativeFrames(){
  adaptive.useTimer(renderer.passTimer?.stats)
  const device=renderer.backend.device
  const stats={submitted:0,completed:0,skipped:0,queueDepth:0,physicsSteps:0}
  let deferred=0
  function completed(){
    stats.queueDepth--
    stats.completed++
    if(canvas.frameStats===stats&&settings.showFps&&!paused&&!loading&&!graphicsLost)updateFrameRate(performance.now())
  }
  function failed(error){
    stats.queueDepth--
    if(canvas.frameStats!==stats||graphicsLost||rendererLost())return
    stopNativeFrames(error)
  }
  canvas.frameStats=stats
  nativeFrames={stats,draw(elapsed,input){
    // Bound the render queue only. Input, audio and 120 Hz driving continue
    // while the two earlier frames are still being processed by the GPU.
    if(stats.queueDepth>=2){
      stats.skipped++
      deferred+=elapsed
      return
    }
    adaptive.frame(performance.now())
    renderer.passTimer?.begin()
    try{drawRace(Math.min(.15,deferred+elapsed),input)}finally{renderer.passTimer?.end();adaptive.drawn(performance.now())}
    deferred=0
    stats.submitted++
    stats.queueDepth++
    device.queue.onSubmittedWorkDone().then(completed,failed)
  }}
}
function stopNativeFrames(error){
  adaptive.useTimer(undefined)
  renderer.setAnimationLoop(null)
  graphicsLost=true
  interruptDriving()
  showGraphicsFailure(error,'WebGPU 绘制失败，可切换至 WebGL 2 重新载入游戏。')
}
function startFrameLoop(){
  // Three's native renderer already drives a rAF for node updates. Reuse it
  // so input, simulation and rendering all see the same node frame id.
  if(renderer.isWebGLRenderer){requestAnimationFrame(frame);return}
  renderer.setAnimationLoop(now=>{
    try{frame(now)}catch(error){
      // A material first seen mid-race can fail after startup. Stop the
      // native animation callback before it resubmits the same failing draw.
      if(graphicsLost||rendererLost())return
      stopNativeFrames(error)
    }
  })
}
function frame(now){
  if(paused||loading||graphicsLost){frameStart=0;adaptive.interrupt()}
  const elapsed=paused||!last?0:clamp((now-last)/1000,0,0.15);last=now
  if(sim&&!paused&&!loading&&!photographing){
    if(document.hidden||!document.hasFocus()||graphicsLost)interruptDriving()
    else if(touchContacts.size)releaseLostContacts()
  }
  if(graphicsLost||rendererLost()){
    if(renderer.isWebGLRenderer)requestAnimationFrame(frame)
    return
  }
  const availableSteps=sim&&!paused&&!loading&&!photographing?Math.floor((lag+elapsed+1e-10)*120):0
  const input=poll(action,sim?.car??car,availableSteps)
  orbitPadStatus()
  if(!sim)garagePickerStatus()
  if(!sim&&dialog.open&&optionsInput)optionsInput()
  if(paused&&dialog.open)refreshPauseBindings()
  if(!loading){
    if(photographing){if(dirty)drawPhoto()}
    else if(!sim){
      if(wingView&&wingPosition!==wingTarget){
        const gap=wingTarget-wingPosition
        wingPosition=Math.abs(gap)<elapsed*1.8?wingTarget:wingPosition+Math.sign(gap)*elapsed*1.8
        rig.animate(0,0,false,null,Math.max(0,wingPosition),Math.max(0,-wingPosition));dirty=true
      }
      drawGarage()
    }
    else if(paused&&dirty)drawRace(0)
    else if(!paused){
      lag+=elapsed
      const stepping=lag+1e-10>=1/120
      const coach=lapCoachSessions.get(sim)
      if(!stepping)previewPedals(sim,input)
      while(!paused&&lag+1e-10>=1/120){
        stepStartProgress=sim.progress
        const stepStartUsed=sim.fuel?.used
        const step=1/120
        rememberPedals(sim,input,step)
        const waitingForLaunch=!sim.started&&sim.speed<=0
        const shiftRequest=pendingTouchShift(input,step)
        if(gridStart){
          if(!gridStart.step(input,step)){
            if(nativeFrames)nativeFrames.stats.physicsSteps++
            lag=Math.max(0,lag-step)
            continue
          }
        }else sim.tick(step,input)
        if(sim.fuel&&settings.race)observeRaceFuel(sim,stepStartProgress,stepStartUsed)
        coach?.observe(sim)
        lapPacer?.observe(sim)
        if(nativeFrames)nativeFrames.stats.physicsSteps++
        if(waitingForLaunch&&sim.started)clearLaunchShifts(input)
        else if(shiftRequest)recordTouchShift(shiftRequest)
        if(settings.race&&!sim.finished)recordRaceLeader(sim,stepStartProgress,1/120)
        if(lag+1e-10>=2/120)sampleRoadFeedback(sim,lag-1/120)
        if(!settings.race&&sim.started){
          const split=recordTimeSplit(sim,input.brake)
          if(split)announceSplit(split)
        }
        keys.consumeHandbrake(input,sim.lastPaddle)
        sim.path.deposit?.(sim);lag=Math.max(0,lag-1/120)
      }
      if(sim.started&&!driveRemembered){
        driveRemembered=true
        rememberDriven(car,track)
      }
      // Only skip presentation. Input polling, stepping and feedback continue on every tick.
      const still=!sim.started&&!gridStart?.armed&&!dirty&&!settings.wet&&!settings.showFps&&cameraTypes[settings.cam]!==4&&
        !input.steer&&!sim.steer&&!input.throttle&&!input.brake&&!input.hand
      if(!adaptive.idle(now,still)){
        if(nativeFrames)nativeFrames.draw(elapsed,input)
        else{
          adaptive.frame(now)
          try{drawRace(elapsed,input)}finally{adaptive.drawn(performance.now())}
          if(settings.showFps)updateFrameRate(now)
        }
      }
      if(!paused){
        feedback(sim)
        // Above 120 Hz, retain input previews but avoid scheduling identical
        // audio ramps twice for the same physics state.
        if(stepping||soundPending){
          soundPending=false
          sound(sim,settings.sound&&(sim.started||!!gridStart?.armed))
        }
      }
    }
  }
  if(renderer.isWebGLRenderer)requestAnimationFrame(frame)
}
function rendererLost(){
  return renderer.isWebGPURenderer?renderer.isLost():renderer.getContext().isContextLost()
}
function prepareEnvironment(world){
  if(renderer.isWebGPURenderer)renderer.configureEnvironment(world,true)
  else configureEnvironment(renderer,world,true)
}
function prepareRenderer(){
  if(renderer.isWebGPURenderer){
    renderer.configureShowroomMirror(studio)
    installGpuDrivenRacing(renderer)
    installGpuTrackParticles(renderer)
  }
  else{
    renderer.getPixelRatio=()=>settings.quality
    configureShowroomMirror(renderer,studio)
    renderer.shadowMap.type=T.PCFSoftShadowMap
  }
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.09
  renderer.shadowMap.enabled=settings.quality>0.8
  prepareEnvironment(scene??studio)
}
function reloadWithWebGL(){
  const next=new URL(location.href)
  next.searchParams.set('renderer','webgl2')
  location.replace(next.href)
}
function offerWebGL(container){
  const retry=document.createElement('button')
  retry.textContent='使用 WebGL 2 重新载入'
  retry.onclick=reloadWithWebGL
  container.append(retry)
}
const graphicsNotice=get('graphicsNotice').content.firstElementChild
function showGraphicsFailure(error,message){
  console.error(error)
  graphicsNotice.querySelector('p').textContent=message
  const reload=graphicsNotice.querySelector('#reload')
  reload.textContent='使用 WebGL 2 重新载入'
  reload.onclick=reloadWithWebGL
  if(!graphicsNotice.open){document.body.append(graphicsNotice);graphicsNotice.showModal()}
}
function graphicsRecovery(surface){
  const notice=graphicsNotice
  let generation=0
  notice.oncancel=event=>event.preventDefault()
  notice.querySelector('#reload').onclick=()=>location.reload()
  function onLost(event,deviceRenderer){
    event?.preventDefault?.()
    if(!renderer||surface!==canvas||deviceRenderer&&deviceRenderer!==renderer)return false
    // Before the first frame init() owns fallback and the untouched GL canvas.
    // Don't start an asynchronous second renderer on the failed canvas.
    if(deviceRenderer&&!gameReady)return false
    const recovering=graphicsLost
    generation++
    graphicsLost=true;keys.clear();cancelOrbitDrag();lag=0
    raceOptics.release()
    // Keep textures transcoded for a lost adapter out of the recovery compile.
    hd.cockpit(false,renderer,false)
    photoFinish.release()
    // Never compile with the failed device's textures or consume late worker results.
    photoTrace(false)
    studioEnvironment?.reset()
    releaseWetProgram()
    if(inspecting||photographing)suspendOrbitButtons()
    if(photographing&&get('photoSave').hasAttribute('aria-busy')){
      cancelPhotoExport?.()
      photoSession++
      photoExportState(false,'保存中断，点此重试')
    }
    if(sim&&!paused)pause()
    if(!notice.open){document.body.append(notice);notice.showModal()}
    if(renderer.isWebGPURenderer){
      // Both effects capture their renderer at construction. A recovered
      // WebGPU device comes with a new renderer and a new pipeline cache.
      nativeFrames=null
      delete canvas.frameStats
      probe?.dispose();probe=null;releaseDriveLight(rig)
      reflections?.dispose();reflections=null
      // Damage previews live outside their parent scenes until the next race.
      // Release their old device buffers with the live geometry.
      const previews=scene&&cabinScene&&settings.damage!==false?[damageDrawables(scene,true),damageDrawables(cabinScene,true)]:[]
      renderer.releaseContextResources(studio,scene,cabinScene,...previews)
      // A replacement must finish its first frame before it can recover a
      // later loss. Repeating the same allocation on failure can loop forever.
      if(recovering){
        onRestoreFailed(new Error(event?.message||'WebGPU device lost during recovery'))
        return false
      }
    }else releaseContextResources(renderer,studio,scene,cabinScene)
  }
  function onRestored(replacement){
    if(surface!==canvas||!graphicsLost){
      if(replacement?.isWebGPURenderer)replacement.dispose()
      return
    }
    if(replacement?.isWebGPURenderer)renderer=replacement
    const current=generation
    requestAnimationFrame(()=>restoreGraphics(current).catch(error=>{
      if(current===generation)onRestoreFailed(error)
    }))
  }
  function onRestoreFailed(error){
    if(!gameReady&&renderer?.isWebGPURenderer)return
    if(surface!==canvas)return
    graphicsLost=true
    if(renderer.isWebGPURenderer)showGraphicsFailure(error,'WebGPU 设备恢复失败，可切换至 WebGL 2 重新载入游戏。')
    else console.error(error)
  }
  async function restoreGraphics(current){
    if(current!==generation||rendererLost())return
    bufferLimit=0;bufferWidth=bufferHeight=bufferRatio=0
    resizeDrawingBuffer(Math.max(1,innerWidth),Math.max(1,innerHeight))
    prepareRenderer()
    if(renderer.isWebGPURenderer&&sim&&settings.wet){
      reflections=rainReflections(renderer,[rig,...opponents],sim.path,settings.reflections,settings.fastReflections,settings)
    }
    if(cabinScene){
      cabinScene.environment=scene.environment
      if(renderer.isWebGPURenderer)renderer.configureEnvironment(cabinScene)
    }
    // The probe invalidates its targets on context loss. Keep its compile
    // hooks alive for both the current paint and the cached damage variants.
    if(sim){
      compileCabin()
      compileRace()
    }else if(rig)compileGarage()
    if(!await finishShaders(renderer)||current!==generation||surface!==canvas)return
    // Keep input suspended until the replacement device has drawn a frame.
    // The window can have changed size during asynchronous compilation.
    resizeDrawingBuffer(Math.max(1,innerWidth),Math.max(1,innerHeight))
    resize()
    if(photographing){
      photoTrace(!!settings.photoTrace)
      probe??=paintProbe(renderer,rig,2,opponents);probe.update(scene,true,sim)
      drawPhoto()
    }else if(sim)drawRace(0)
    else if(rig)drawGarage()
    if(!await finishWarmFrame(renderer)||current!==generation||surface!==canvas||rendererLost())return
    graphicsLost=false;last=performance.now()
    restoreGaragePreferences()
    resizeDrawingBuffer(Math.max(1,innerWidth),Math.max(1,innerHeight))
    if(!sim&&rig)prepareRoute()
    notice.close();notice.remove()
    if(gameReady&&renderer.isWebGPURenderer)startFrameLoop()
  }
  return {onLost,onRestored,onRestoreFailed}
}
function rotateOrbit(horizontal,vertical){
  if(!horizontal&&!vertical)return
  const nextElevation=clamp(elevation+vertical,0.04,1.54)
  if(!horizontal&&nextElevation===elevation&&!orthographic)return
  if(photoBeforeReset)rememberPhotoReset(null)
  if(inspecting&&orthographic){
    const active=get('viewer').querySelector('[data-angle].active')
    markPreset('-0.94')
    if(active===document.activeElement&&!orbitPointers.size)get('viewer').querySelector('[data-angle].active').focus()
  }
  orthographic=false
  if(horizontal){
    angle+=horizontal
    if(Math.abs(angle)>Math.PI)angle=wrap(angle+Math.PI,2*Math.PI)-Math.PI
  }
  elevation=nextElevation
  dirty=true
}
const orbitDirections={prev:'左转',next:'右转',pickCar:'抬高',pickTrack:'降低',trackPrev:'缩小',trackNext:'放大'}
const orbitPhotoTools={shutter:'保存照片',lens:'切换焦距',grid:'切换网格',resetView:'复位构图',preview:'预览 3 秒',download:'下载上一张 PNG'}
const orbitViewerTools={viewNext:'下一视角',viewPrev:'上一视角',wingTrim:'尾翼模式',viewReset:'恢复透视',paint:'切换车漆',retryPaint:'重试保存车漆',overwritePaint:'用当前车漆覆盖本机',loadPaint:'载入本机车漆'}
const orbitPressed=new Set()
const orbitExitDuration=2200
let orbitPadLeaving=false,orbitPage=0,orbitHold=null
function orbitPadLayout(){
  const labels=menuPadLabels(),directions=Object.keys(orbitDirections)
  const available=directions.filter(field=>labels[field])
  const modeOnly=!available.length&&!!labels.mode
  if(modeOnly)available.push('mode')
  if(!available.length){
    orbitPage=0
    return null
  }
  const back=labels.pause?'pause':labels.mode&&!modeOnly?'mode':available.length>1?available.pop():null
  const single=available.length===1&&(modeOnly||!labels.pause||!labels.mode)
  const page=single?available[0]:labels.pause&&labels.mode?'mode':available.pop()
  const firstPage=modeOnly?['prev']:available
  const missing=directions.filter(field=>!firstPage.includes(field))
  if(photographing){
    if(single){
      missing.unshift('shutter')
      if(!get('photoDownload').hidden)missing.splice(1,0,'download')
    }
    for(const operation of Object.keys(orbitPhotoTools)){
      if(operation==='download'&&get('photoDownload').hidden)continue
      if(!missing.includes(operation))missing.push(operation)
    }
  }
  else{
    missing.push('viewNext','paint')
    if(available.length>1)missing.push('viewPrev')
    if(!get('wing').hidden)missing.push('wingTrim')
    missing.push('viewReset')
    if(vehicleDrafts.color.get(car)?.conflict)missing.push('loadPaint','overwritePaint')
    else if(temporaryPaint.has(car)&&identifiableCar(car))missing.push('retryPaint')
  }
  const pages=1+Math.ceil(missing.length/available.length)
  orbitPage%=pages
  const actions=orbitPage?missing.slice((orbitPage-1)*available.length,orbitPage*available.length):firstPage
  const upcoming=single?missing[orbitPage]??firstPage[0]:null
  const paintPage=1+Math.floor(missing.indexOf('paint')/available.length)
  return {labels,pages,page,back,single,upcoming,paintPage,mapping:Object.fromEntries(actions.map((field,index)=>[available[index],field]))}
}
function advanceOrbitPage(layout){
  orbitPage=(orbitPage+1)%layout.pages
  nextOrbitHint=0
}
function suspendOrbitButtons(){
  orbitHold=null
  for(const field of Object.keys(orbitDirections))if(menuPadHeld(field))orbitPressed.add(field)
  if(menuPadHeld('mode'))orbitPressed.add('mode')
  nextOrbitHint=0
}
function orbitPadAction(type){
  if(photoPreviewHeld){
    showPhotoControls()
    if(type!=='lost'&&type!=='pause'&&type!=='mode'){
      suspendOrbitButtons()
      return true
    }
  }
  if(type==='lost'){orbitHold=null;orbitPressed.clear();orbitPage=0;nextOrbitHint=0;return false}
  if(orbitPadLeaving)return true
  if(!photographing&&!inspecting)return false
  if(loading||graphicsLost||dialog.open||document.hidden||!document.hasFocus())return true
  const layout=orbitPadLayout()
  if(orbitPressed.has(type))return true
  if(type===layout?.page){
    orbitPressed.add(type)
    if(orbitPointers.size)return true
    if(layout.single){
      const operation=layout.mapping[type]
      const paintPress=['paint','retryPaint','loadPaint','overwritePaint'].includes(operation)?paintPressState():null
      orbitHold={field:type,operation,started:performance.now(),exporting:cancelPhotoExport,paintDecision:shownPaintDecision,paintPress}
      nextOrbitHint=0
      return true
    }
    suspendOrbitButtons()
    advanceOrbitPage(layout)
    return true
  }
  if(type==='pause'||type==='mode'||type===layout?.back||type==='cam'&&inspecting){
    orbitPadLeaving=true
    if(photographing)photoMode(false)
    else inspect(false)
    return true
  }
  if(orbitPointers.size||layout&&(menuPadHeld(layout.page)||orbitPressed.has(layout.page))){
    if(type in orbitDirections)orbitPressed.add(type)
    return true
  }
  const operation=layout?layout.mapping[type]:type
  if(Object.hasOwn(orbitPhotoTools,operation)||Object.hasOwn(orbitViewerTools,operation))orbitPressed.add(type)
  applyOrbitOperation(operation)
  return true
}
function activateViewerButton(button){
  button.click()
  button.focus({preventScroll:true})
  button.scrollIntoView({block:'nearest',inline:'nearest'})
  nextOrbitHint=0
}
function cycleViewerControl(selector,step){
  const buttons=[...get('viewer').querySelectorAll(selector)].filter(button=>!button.hidden&&!button.disabled)
  if(!buttons.length)return
  const active=buttons.findIndex(button=>button.classList.contains('active'))
  activateViewerButton(buttons[wrap(active+step,buttons.length)])
}
function applyOrbitOperation(operation){
  if(inspecting&&Object.hasOwn(orbitViewerTools,operation)){
    if((operation==='loadPaint'||operation==='overwritePaint')&&(!shownPaintDecision||shownPaintDecision!==vehicleDrafts.color.get(car)?.conflict))return
    if(operation==='viewReset')activateViewerButton(get('viewer').querySelector('[data-angle]'))
    else if(operation==='paint')activateViewerButton(get('viewerPaint'))
    else if(operation==='retryPaint'||operation==='overwritePaint'){
      if((operation==='overwritePaint')===!!vehicleDrafts.color.get(car)?.conflict)get('retryPaint').click()
    }else if(operation==='loadPaint')get('loadPaint').click()
    else if(operation==='wingTrim'){
      if(get('wing').hidden)return
      if(!wingView)activateViewerButton(get('wing'))
      else cycleViewerControl('[data-trim]',1)
    }else cycleViewerControl('[data-angle]',operation==='viewNext'?1:-1)
    return
  }
  if(Object.hasOwn(orbitPhotoTools,operation)){
    if(operation==='lens'){
      const lens=get('photoLens')
      lens.selectedIndex=(lens.selectedIndex+1)%lens.options.length
      lens.dispatchEvent(new Event('change'))
    }else if(operation==='grid')get('photoGridToggle').click()
    else if(operation==='shutter')savePhoto()
    else if(operation==='preview')previewPhoto(3000)
    else if(operation==='download')downloadLastPhoto()
    else togglePhotoReset()
    nextOrbitHint=0
    return
  }
  switch(operation){
    case 'prev':rotateOrbit(-.09,0);break
    case 'next':rotateOrbit(.09,0);break
    case 'pickCar':rotateOrbit(0,.045);break
    case 'pickTrack':rotateOrbit(0,-.045);break
    case 'trackPrev':setOrbitZoom(zoom*1.08);break
    case 'trackNext':setOrbitZoom(zoom/1.08);break
  }
}
let orbitHintMode='',nextOrbitHint=0,shownPaintDecision=null
function orbitOperationLabel(operation){
  if(operation==='trackNext'&&zoom===(inspecting?0.4:0.6))return '已放至最大'
  if(operation==='trackPrev'&&zoom===1.65)return '已缩至最小'
  if(operation==='shutter'){
    const button=get('photoSave')
    if(button.hasAttribute('aria-busy'))return button.hasAttribute('aria-disabled')?'正在生成照片':'取消生成，保留构图'
    return button.dataset.retry||orbitPhotoTools.shutter
  }
  if(operation==='resetView'&&photoBeforeReset)return '撤销构图复位'
  if(operation==='lens')return `切换焦距（${get('photoLens').value} mm）`
  if(operation==='grid')return get('photoGrid').hidden?'显示网格':'隐藏网格'
  if(operation==='paint')return `换色（${get('swatches').querySelector('[aria-pressed="true"]').dataset.name}）`
  if(operation==='loadPaint')return get('loadPaint').textContent
  if(operation==='overwritePaint')return get('retryPaint').textContent
  if(operation==='wingTrim'){
    if(!wingView)return '尾翼特写'
    return `尾翼模式（${get('aeroModes').querySelector('.active').textContent}）`
  }
  return orbitDirections[operation]??orbitPhotoTools[operation]??orbitViewerTools[operation]
}
function orbitPadStatus(){
  orbitPadLeaving=false
  const mode=photographing?'photo':inspecting?'viewer':''
  if(!mode){orbitHold=null;orbitPressed.clear();orbitHintMode='';orbitPage=0;shownPaintDecision=null;return}
  for(const field of orbitPressed)if(!menuPadHeld(field))orbitPressed.delete(field)
  const now=performance.now()
  if(orbitHold){
    const {field,operation,started,exporting,paintDecision,paintPress}=orbitHold,held=menuPadHeld(field)
    if(held!==true){
      orbitHold=null
      nextOrbitHint=0
      if(held===false&&!loading&&!graphicsLost&&!dialog.open&&!orbitPointers.size&&!document.hidden&&document.hasFocus()){
        const layout=orbitPadLayout()
        if(layout?.single&&layout.page===field&&layout.mapping[field]===operation){
          if(!layout.back&&now-started>=orbitExitDuration){
            if(photographing)photoMode(false)
            else inspect(false)
            orbitPage=0;orbitHintMode=''
            return
          }
          if(now-started>=menuHoldDuration)advanceOrbitPage(layout)
          else if(paintPress){
            const confirm=operation==='loadPaint'||operation==='overwritePaint'
            if(samePaintPress(paintPress)&&(!confirm||paintDecision===shownPaintDecision))applyOrbitOperation(operation)
          }else if(operation!=='shutter'||exporting===cancelPhotoExport)applyOrbitOperation(operation)
        }
      }
    }
  }
  if(mode===orbitHintMode&&now<nextOrbitHint)return
  orbitHintMode=mode;nextOrbitHint=now+250
  const hint=get(`${mode}PadHint`)
  const layout=orbitPadLayout()
  shownPaintDecision=inspecting&&layout&&Object.values(layout.mapping).some(operation=>operation==='loadPaint'||operation==='overwritePaint')?vehicleDrafts.color.get(car)?.conflict:null
  let bindings=''
  if(layout){
    const {labels,pages,mapping,page,back,single}=layout
    const hints=Object.entries(mapping).map(([field,operation])=>`${labels[field]} ${single?'短按 ':''}${orbitOperationLabel(operation)}`)
    if(single){
      const ready=orbitHold&&now-orbitHold.started>=menuHoldDuration
      const leaving=!back&&orbitHold&&now-orbitHold.started>=orbitExitDuration
      if(!leaving)hints.push(ready?`松开切换为「${orbitOperationLabel(layout.upcoming)}」`:`长按 ${menuHoldDuration/1000} 秒松开换页 ${orbitPage+1}/${pages}`)
      if(!back)hints.push(leaving?'松开即可返回':`按住 ${orbitExitDuration/1000} 秒松开返回`)
      if(orbitHold&&!ready)nextOrbitHint=Math.min(nextOrbitHint,orbitHold.started+menuHoldDuration)
      if(orbitHold&&!back&&!leaving)nextOrbitHint=Math.min(nextOrbitHint,orbitHold.started+orbitExitDuration)
    }else if(page)hints.push(`${labels[page]} 换页 ${orbitPage+1}/${pages}`)
    if(back)hints.push(`${labels[back]} 返回`)
    bindings=hints.join(' · ')
  }else if(hasDrivingPad())bindings=orbitPadHint(photographing)
  const label=bindings?`手柄　${bindings}`:''
  if(hint.textContent===label)return
  hint.textContent=label;hint.hidden=!label
  if(inspecting)dirty=true
}
function bindOrbitControls(){
  const available=()=>!loading&&!graphicsLost&&!dialog.open&&(!sim||photographing)
  const resetGarageView=()=>{
    if(!available()||inspecting||sim||orbitPointers.size)return
    garagePositions.delete(car)
    angle=-0.94;elevation=0.23;setOrbitZoom(1)
  }
  get('inspect').title='拖动旋转，滚轮缩放，双击车身或按 0 恢复车库视角'
  canvas.addEventListener('dblclick',event=>{
    if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey)resetGarageView()
  })
  let pinchDistance=0,pinchZoom=1
  const toolbar=get('photo')
  toolbar.tabIndex=-1
  toolbar.setAttribute('aria-label','取景控制')
  toolbar.style.flexWrap='wrap'
  toolbar.style.justifyContent='center'
  toolbar.style.bottom='max(4%,env(safe-area-inset-bottom))'
  get('photoInfo').style.flex='1 1 20em'
  get('photoInfo').style.textAlign='center'
  const compact=window.matchMedia('(max-width: 520px), (max-height: 480px)')
  function sizePhotoControls(){
    updatePhotoExit()
    updatePhotoTools()
    get('photoInfo').hidden=compact.matches
    toolbar.style.gap=compact.matches?'6px':''
    toolbar.style.padding=compact.matches?'4px':''
    for(const button of toolbar.querySelectorAll('button,select')){
      button.style.minHeight=compact.matches?'42px':''
      button.style.flex=compact.matches?'1 0 auto':''
      button.style.paddingInline=compact.matches?'7px':''
    }
  }
  const cancelOrbitHold=()=>{if(inspecting||photographing)suspendOrbitButtons()}
  const interruptOrbit=()=>{
    if(orbitPointers.size||photoPreviewHeld)cancelOrbitDrag()
    cancelOrbitHold()
  }
  window.addEventListener('resize',interruptOrbit,{capture:true})
  window.visualViewport?.addEventListener('resize',interruptOrbit)
  for(const type of ['keydown','pointerdown','wheel','visibilitychange'])window.addEventListener(type,cancelOrbitHold,true)
  window.addEventListener('keyup',event=>{
    if(photoPreviewHeld&&(event.code==='KeyH'||event.key.toLowerCase()==='h'))showPhotoControls()
  })
  window.addEventListener('blur',cancelOrbitHold)
  window.addEventListener('focus',restorePhotoFocus)
  canvas.addEventListener('webglcontextlost',cancelOrbitHold)
  for(const mode of ['viewer','photo']){
    const indicator=document.createElement('output'),hint=document.createElement('small')
    indicator.id=`${mode}Zoom`;hint.id=`${mode}PadHint`
    indicator.setAttribute('aria-atomic','true')
    hint.hidden=true
    if(mode==='viewer'){
      hint.style.cssText='display:block;max-width:min(60vw,42em);color:#46556a;overflow-wrap:anywhere;font-size:clamp(11px,1.1vw,14px)'
      get('measure').after(indicator,hint)
    }else{
      const status=document.createElement('div')
      status.style.cssText='position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);width:max-content;max-width:94vw;padding:5px 10px;border-radius:5px;background:#101b2ede;text-align:center;pointer-events:none'
      hint.style.cssText='display:block;font-size:12px;overflow-wrap:anywhere'
      status.append(indicator,hint)
      const touchZoom=window.matchMedia('(any-pointer: coarse)')
      for(const [id,label,glyph] of [['photoFurther','缩小','−'],['photoCloser','放大','＋']]){
        const button=document.createElement('button')
        button.id=id;button.type='button';button.textContent=glyph
        button.setAttribute('aria-label',label)
        button.style.cssText='margin-inline:6px;min-width:42px;pointer-events:auto;touch-action:manipulation'
        button.hidden=!touchZoom.matches
        touchZoom.addEventListener('change',()=>{button.hidden=!touchZoom.matches})
        button.onclick=()=>{
          if(!photographing||!available()||orbitPointers.size||button.getAttribute('aria-disabled')==='true')return
          setOrbitZoom(id==='photoCloser'?zoom/1.08:zoom*1.08)
        }
        if(id==='photoCloser')indicator.after(button)
        else indicator.before(button)
      }
      get('photo').append(status)
    }
  }
  const lens=get('photoLens'),reset=document.createElement('button')
  reset.type='button';reset.id='photoReset';reset.textContent='复位'
  reset.title='恢复默认构图，保留焦距（0）'
  reset.setAttribute('aria-label',reset.title)
  reset.setAttribute('aria-keyshortcuts','0')
  reset.onclick=()=>{if(available())togglePhotoReset()}
  lens.after(reset)
  const grid=document.createElement('div'),toggle=document.createElement('button')
  grid.id='photoGrid';grid.hidden=true
  grid.setAttribute('aria-hidden','true')
  grid.style.cssText='position:fixed;inset:0;pointer-events:none;filter:drop-shadow(0 1px 1px #0009)'
  for(const position of ['33.3333%','66.6667%']){
    const horizontal=document.createElement('div'),vertical=document.createElement('div')
    horizontal.style.cssText=`position:absolute;top:${position};width:100%;border-top:1px solid #ffffff80`
    vertical.style.cssText=`position:absolute;left:${position};height:100%;border-left:1px solid #ffffff80`
    grid.append(horizontal,vertical)
  }
  canvas.after(grid)
  toggle.id='photoGridToggle';toggle.type='button';toggle.textContent='网格'
  toggle.title='切换三分线，照片中不会显示（G）'
  toggle.setAttribute('aria-keyshortcuts','G')
  toggle.setAttribute('aria-pressed','false')
  toggle.onclick=()=>{
    if(!photographing||!available())return
    grid.hidden=!grid.hidden
    toggle.setAttribute('aria-pressed',String(!grid.hidden))
    toggle.style.backgroundColor=grid.hidden?'':'#214cfa'
  }
  reset.after(toggle)
  const expand=document.createElement('button')
  expand.id='photoTools';expand.type='button'
  expand.setAttribute('aria-controls','photoLens photoReset photoGridToggle')
  lens.before(expand)
  let expanded=false
  function updatePhotoTools(){
    const tools=[lens,reset,toggle]
    const visible=!compact.matches||expanded||tools.includes(document.activeElement)
    if(!compact.matches&&document.activeElement===expand)get('photoSave').focus({preventScroll:true})
    expand.hidden=!compact.matches
    expand.setAttribute('aria-expanded',String(visible))
    expand.textContent=visible?'收起工具':`工具 ${lens.value} mm`
    for(const tool of tools)tool.hidden=!visible
  }
  expand.onclick=()=>{
    expanded=expand.getAttribute('aria-expanded')!=='true'
    expand.focus({preventScroll:true})
    updatePhotoTools()
  }
  sizePhotoControls()
  compact.addEventListener('change',sizePhotoControls)
  lens.title='按 1、2、3 切换焦距，焦距菜单内使用方向键选择，按 Tab 返回构图操作'
  lens.setAttribute('aria-keyshortcuts','1 2 3')
  lens.onchange=()=>{updatePhotoTools();dirty=true;nextOrbitHint=0}
  const shutter=get('photoSave')
  let shutterPress=null
  const rememberShutterPress=()=>{shutterPress={request:photoSession,busy:!!cancelPhotoExport,disabled:shutter.hasAttribute('aria-disabled')}}
  shutter.addEventListener('pointerdown',rememberShutterPress)
  shutter.addEventListener('pointercancel',()=>{shutterPress=null})
  shutter.addEventListener('keydown',event=>{
    if(!event.repeat&&['Enter',' '].includes(event.key))rememberShutterPress()
  })
  shutter.addEventListener('blur',()=>{shutterPress=null})
  shutter.onclick=()=>{
    const pressed=shutterPress
    shutterPress=null
    if(pressed&&(pressed.disabled||pressed.request!==photoSession||pressed.busy!==!!cancelPhotoExport))return
    savePhoto()
  }
  const download=document.createElement('a')
  download.id='photoDownload'
  download.hidden=true
  download.setAttribute('aria-live','polite')
  download.textContent='重新下载上一张'
  download.style.cssText='color:white;padding:8px;white-space:nowrap;text-underline-offset:3px'
  shutter.after(download)
  shutter.title='保存当前构图为 PNG（F）'
  shutter.setAttribute('aria-keyshortcuts','F')
  shutter.setAttribute('aria-live','polite')
  const viewer=get('viewer'),modes=get('aeroModes')
  const pending=document.createElement('small')
  pending.id='paintPending'
  pending.setAttribute('role','status')
  get('swatches').after(pending)
  const seatStatus=document.createElement('small')
  seatStatus.id='garageSeatStatus'
  seatStatus.setAttribute('role','status')
  pending.after(seatStatus)
  updateGarageSeat()
  const paint=document.createElement('button')
  paint.id='viewerPaint';paint.type='button'
  paint.setAttribute('aria-keyshortcuts','P Shift+P')
  paint.setAttribute('aria-live','polite')
  paint.onclick=()=>{if(inspecting&&available())cyclePaint(1)}
  const retry=document.createElement('button')
  retry.id='retryPaint';retry.type='button';retry.textContent='重试保存车漆'
  retry.setAttribute('aria-live','polite')
  const load=document.createElement('button')
  load.id='loadPaint';load.type='button';load.hidden=true
  for(const button of [paint,retry,load])guardPaintPress(button)
  retry.onclick=()=>{
    if(!inspecting||!available()||!temporaryPaint.has(car))return
    cancelPaintPress()
    if(saveVehiclePreference('color',car,temporaryPaint.get(car),!!vehicleDrafts.color.get(car)?.conflict))temporaryPaint.delete(car)
    updatePaintLabel(true)
  }
  load.onclick=()=>{
    const offered=vehicleDrafts.color.get(car)?.conflict
    if(!offered||!inspecting||!available()||!temporaryPaint.has(car))return
    cancelPaintPress()
    const latest=reconcileVehicleDraft('color',car,temporaryPaint)
    if(latest===offered){
      temporaryPaint.delete(car)
      vehicleDrafts.color.delete(car)
      applyGaragePaint(latest)
    }
    updatePaintLabel()
  }
  get('further').after(paint,retry,load)
  updatePaintLabel()
  const navigation=viewer.querySelector('nav')
  navigation.setAttribute('aria-label','观察视角、缩放和车漆')
  navigation.addEventListener('focusin',event=>event.target.scrollIntoView({block:'nearest',inline:'nearest'}))
  viewer.firstElementChild.style.minWidth='0'
  get('inspectTitle').style.overflowWrap='anywhere'
  modes.style.maxWidth='100%'
  modes.style.overflowX='auto'
  modes.style.pointerEvents='auto'
  modes.setAttribute('role','group')
  modes.setAttribute('aria-label','尾翼状态')
  for(const button of modes.querySelectorAll('[data-trim]')){
    button.style.flexShrink='0'
    button.title=`${button.textContent}（W 循环切换）`
  }
  const presets=[...viewer.querySelectorAll('[data-angle]')]
  for(const [index,button] of presets.entries()){
    button.title=index?`${button.textContent}（${index+1}）`:'透视（1）　方向键旋转　Shift + 方向键微调　0 复位'
    button.setAttribute('aria-keyshortcuts',index?String(index+1):'1 0')
  }
  for(const [id,label,key] of [['closer','放大','='],['further','缩小','-']]){
    const button=get(id)
    button.title=`${label}（${key}）`
    button.setAttribute('aria-label',label)
    button.setAttribute('aria-keyshortcuts',key)
    button.onclick=()=>{
      if(inspecting&&available()&&button.getAttribute('aria-disabled')!=='true')setOrbitZoom(id==='closer'?zoom/1.2:zoom*1.2)
    }
  }
  window.addEventListener('keydown',event=>{
    if(photoPreviewHeld&&event.key.toLowerCase()!=='h')showPhotoControls()
    if(event.key==='0'&&!inspecting&&!sim&&!event.repeat&&!event.defaultPrevented&&!event.isComposing&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey&&!event.target.isContentEditable&&!event.target.closest?.('input,select,textarea')){
      resetGarageView()
      return
    }
    if(photographing&&event.repeat&&(event.target===shutter||event.target===download)&&['Enter',' '].includes(event.key)){
      event.preventDefault()
      return
    }
    if(photographing&&orbitPointers.size&&['Tab','Enter',' '].includes(event.key)){
      cancelOrbitDrag()
      toolbar.focus({preventScroll:true})
      if(event.key!=='Tab'){
        event.preventDefault()
        return
      }
    }
    if(!(photographing||inspecting)||!available()||orbitPointers.size||event.defaultPrevented||event.isComposing)return
    if(inspecting&&event.key.toLowerCase()==='p'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
      event.preventDefault()
      if(!event.repeat){
        cyclePaint(event.shiftKey?-1:1)
        paint.scrollIntoView({block:'nearest',inline:'nearest'})
      }
      return
    }
    if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey&&event.key!=='+'&&!event.key.startsWith('Arrow'))return
    if(event.target.isContentEditable||event.target.closest?.('select, input, textarea, dialog'))return
    if(photographing&&event.key.toLowerCase()==='h'){
      event.preventDefault()
      if(!event.repeat)previewPhoto()
      return
    }
    if(photographing&&event.key.toLowerCase()==='g'){
      event.preventDefault()
      if(!event.repeat)toggle.click()
      return
    }
    if(photographing&&event.key.toLowerCase()==='f'){
      event.preventDefault()
      if(!event.repeat)savePhoto()
      return
    }
    if(photographing&&/^[1-3]$/.test(event.key)){
      event.preventDefault()
      const index=Number(event.key)-1
      if(!event.repeat&&index<lens.options.length&&lens.selectedIndex!==index){
        lens.selectedIndex=index
        lens.dispatchEvent(new Event('change'))
      }
      return
    }
    if(inspecting&&/^[0-6]$/.test(event.key)){
      const button=presets[Math.max(0,Number(event.key)-1)]
      if(!button||button.hidden||button.disabled)return
      event.preventDefault()
      if(event.repeat)return
      activateViewerButton(button)
      return
    }
    if(inspecting&&wingView&&event.key.toLowerCase()==='w'){
      event.preventDefault()
      if(!event.repeat)cycleViewerControl('[data-trim]',1)
      return
    }
    const step=event.shiftKey?0.2:1
    switch(event.key){
      case 'ArrowLeft':rotateOrbit(-.06*step,0);break
      case 'ArrowRight':rotateOrbit(.06*step,0);break
      case 'ArrowUp':rotateOrbit(0,.035*step);break
      case 'ArrowDown':rotateOrbit(0,-.035*step);break
      case '=':case '+':setOrbitZoom(zoom/(inspecting?1.2:1.06));break
      case '-':setOrbitZoom(zoom*(inspecting?1.2:1.06));break
      case '0':if(!event.repeat)togglePhotoReset();break
      default:return
    }
    event.preventDefault()
  })
  canvas.onpointerdown=event=>{
    if(!available()||event.button!==0||orbitPointers.size>=2)return
    const first=orbitPointers.values().next().value
    if(first&&(first.type!=='touch'||event.pointerType!=='touch'))return
    if(photographing&&document.activeElement===lens)photoToolbarFocus=lens
    if(photographing&&document.activeElement===lens)lens.blur()
    canvas.setPointerCapture(event.pointerId)
    orbitPointers.set(event.pointerId,{type:event.pointerType,x:event.clientX,y:event.clientY})
    if(first){
      pinchDistance=Math.hypot(first.x-event.clientX,first.y-event.clientY)
      pinchZoom=zoom
    }
    if(photographing){
      if(photoPreviewHeld)showPhotoControls()
      hidePhotoControls()
      clearTimeout(photoPreviewTimer)
      if(!first)photoPreviewTimer=setTimeout(()=>{grid.style.visibility='hidden'},450)
      else grid.style.removeProperty('visibility')
    }
  }
  canvas.onpointermove=event=>{
    const current=orbitPointers.get(event.pointerId)
    if(!current)return
    if(!available()||!(event.buttons&1)){cancelOrbitDrag();return}
    if(photographing&&photoPreviewTimer&&Math.hypot(event.clientX-current.x,event.clientY-current.y)>=2){
      clearTimeout(photoPreviewTimer)
      photoPreviewTimer=null
      grid.style.removeProperty('visibility')
    }
    if(orbitPointers.size===2){
      const [first,second]=orbitPointers.values()
      const other=current===first?second:first
      const distance=Math.hypot(event.clientX-other.x,event.clientY-other.y)
      if(distance<8||pinchDistance<8){
        pinchDistance=distance;pinchZoom=zoom
      }else if(Math.abs(distance-pinchDistance)>=2||pinchZoom!==zoom){
        const requested=pinchZoom*pinchDistance/distance
        setOrbitZoom(requested)
        if(zoom!==requested){pinchDistance=distance;pinchZoom=zoom}
      }
    }else{
      const horizontal=event.clientX-current.x,vertical=event.clientY-current.y
      if((orthographic||current.afterPinch)&&Math.hypot(horizontal,vertical)<(current.type==='touch'?6:2))return
      if(current.afterPinch)current.afterPinch=false
      else rotateOrbit(horizontal*0.009,vertical*0.005)
    }
    current.x=event.clientX;current.y=event.clientY
  }
  canvas.onpointerup=event=>{
    if(!orbitPointers.delete(event.pointerId))return
    if(!orbitPointers.size)showPhotoControls()
    for(const pointer of orbitPointers.values())pointer.afterPinch=true
  }
  canvas.onpointercancel=canvas.onlostpointercapture=event=>{
    if(orbitPointers.has(event.pointerId))cancelOrbitDrag()
  }
  canvas.onwheel=event=>{
    if(!available()||orbitPointers.size||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return
    const scale=event.deltaMode===1?16:event.deltaMode===2?120:1
    const delta=event.deltaY*scale
    if(!Number.isFinite(delta)||!delta||Math.abs(event.deltaX*scale)>Math.abs(delta))return
    if(event.cancelable)event.preventDefault()
    setOrbitZoom(zoom*Math.exp(clamp(delta,-180,180)*.001))
  }
}
function updatePhotoExit(){
  const exit=get('photoExit'),busy=get('photoSave').hasAttribute('aria-busy')
  const compact=window.matchMedia('(max-width: 520px), (max-height: 480px)').matches
  exit.setAttribute('aria-label',busy?'取消生成，返回暂停菜单':'返回暂停菜单')
  exit.textContent=busy?(compact?'取消并返回':'取消生成并返回　×'):(compact?'返回':'返回暂停菜单　×')
  const download=get('photoDownload')
  if(download&&!download.hidden){
    const label=download.dataset.label
    download.textContent=compact?(label==='下载上一张 PNG'?'上一张 PNG':'下载 PNG'):label
    download.setAttribute('aria-label',`${label}，${download.title}`)
  }
}
function photoExportState(busy,label=busy?'生成照片…':'保存照片　↓'){
  const button=get('photoSave')
  button.dataset.retry=busy||label==='保存照片　↓'?'':label.replace('点此重试','重试保存')
  if(busy){
    button.setAttribute('aria-busy','true')
    button.setAttribute('aria-disabled','true')
    const download=get('photoDownload')
    if(!download.hidden)download.dataset.label='下载上一张 PNG'
  }else{
    button.removeAttribute('aria-busy')
    button.removeAttribute('aria-disabled')
  }
  button.title=busy?'正在生成 PNG':'保存当前构图为 PNG（F）'
  text('photoSave',label)
  updatePhotoExit()
  nextOrbitHint=0
}
function clearPhotoDownload(){
  const download=get('photoDownload')
  if(!download.hasAttribute('href'))return
  const url=download.href
  download.hidden=true
  download.removeAttribute('href')
  download.removeAttribute('download')
  download.removeAttribute('title')
  download.removeAttribute('aria-label')
  delete download.dataset.label
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function downloadLastPhoto(){
  const anchor=get('photoDownload')
  if(anchor.hidden||!anchor.hasAttribute('href'))return
  try{
    anchor.click()
  }catch{
    if(anchor.hidden||!anchor.isConnected)return
    if(anchor.dataset.label!=='下载上一张 PNG')anchor.dataset.label='请点此下载 PNG'
    updatePhotoExit()
    anchor.focus({preventScroll:true})
  }
}
function offerPhotoDownload({blob,filename,resolution},label){
  const previous=get('photoDownload'),anchor=previous.cloneNode(false)
  const layout=previous.hidden?orbitPadLayout():null
  const focused=document.activeElement===previous
  const size=blob.size>=1048576?`${(blob.size/1048576).toFixed(1)} MB`:`${Math.ceil(blob.size/1024)} KB`
  anchor.href=URL.createObjectURL(blob);anchor.download=filename
  anchor.dataset.label=label
  anchor.title=`${filename} · ${resolution} · ${size}`
  anchor.hidden=false
  clearPhotoDownload()
  previous.replaceWith(anchor)
  if(photoToolbarFocus===previous)photoToolbarFocus=anchor
  if(layout?.single&&orbitPage>=2)orbitPage++
  updatePhotoExit()
  if(focused)anchor.focus({preventScroll:true})
}
async function savePhoto(){
  if(!photographing||graphicsLost||orbitPointers.size||rendererLost())return
  const button=get('photoSave')
  if(button.disabled||button.hasAttribute('aria-disabled'))return
  if(cancelPhotoExport){
    cancelPhotoExport()
    photoExportState(false,'已取消，重新保存')
    return
  }
  const session=sim,request=++photoSession
  const current=()=>request===photoSession&&photographing&&session===sim&&!graphicsLost
  const filename=`APEX-${track.id}-${car.id}-${get('photoLens').value}mm-${Date.now()}.png`
  const resolution=`${canvas.width} × ${canvas.height}`
  photoExportState(true)
  const foreground=new AbortController()
  const deferDownload=()=>foreground.abort()
  for(const type of ['blur','pagehide','visibilitychange'])window.addEventListener(type,deferDownload,{signal:foreground.signal})
  let timeout,enableCancel,timedOut=false
  try{
    drawPhoto()
    const blob=await new Promise((resolve,reject)=>{
      cancelPhotoExport=()=>{
        photoSession++
        cancelPhotoExport=null
        resolve(null)
      }
      enableCancel=setTimeout(()=>{
        if(!current())return
        button.removeAttribute('aria-disabled')
        button.title='取消生成，保留构图（F）'
        text('photoSave','取消生成')
        nextOrbitHint=0
      },600)
      timeout=setTimeout(()=>{
        timedOut=true
        reject(new Error('生成照片超时'))
      },30000)
      canvas.toBlob(resolve,'image/png')
    })
    if(!current())return
    if(!blob?.size||rendererLost())throw new Error('未能生成照片')
    const automatic=!foreground.signal.aborted&&!document.hidden&&document.hasFocus()
    const photo={blob,filename,resolution}
    offerPhotoDownload(photo,automatic?'未下载？点此保存 PNG':'下载已生成的照片')
    lastSessionPhotos.set(session,photo)
    if(current())photoExportState(false)
    if(automatic&&current())downloadLastPhoto()
  }catch(error){
    if(!current())return
    console.error(error)
    photoExportState(false,timedOut?'生成超时，点此重试':'生成失败，点此重试')
  }finally{
    foreground.abort()
    if(request===photoSession)cancelPhotoExport=null
    clearTimeout(timeout)
    clearTimeout(enableCancel)
  }
}
function drivingGuide(){
  return `<b>键盘与手柄</b><p>方向键或 WASD 驾驶，停稳后按住刹车倒车。空格手刹，C 切换镜头，R 复位，T 查看胎耗和温度，Esc 或 P 暂停。</p><p id="guideBindings"></p>
    ${touchVisible()||touchAvailable.matches?`<b>触屏驾驶</b><p>暂停后可显示或隐藏屏幕驾驶键，交换左右手分工。当前布局为${touchHands()}。滑到同组相邻按键即可切换。滑出即松开，滑回即可重新按下。多指同时按同一个键时，最后一指离开才会松开。</p><p>按键中间上行显示前轮转角，下行显示驱动或制动请求。松手后出现“接管”时，键盘或手柄仍在输入。左右同时按下会抵消转向，两个踏板同按时请松开一个。</p><p>停稳后长按刹车，挂挡完成即可倒车。坡上若提示重按，先松开再长按。倒车时滑到制动键可停车，继续按住即可前进。暂停或复位后请重新按键。</p>`:''}
    <b>手动换挡</b><p>多挡车型按 E 升挡、Q 降挡，也可在手柄设置中绑定拨片。换挡成功后保持手动控制 2.5 秒，期间仍有转速保护。触屏可在暂停菜单调整「附加驾驶键」，按住手刹，松开释放，轻点升挡或降挡换一挡。</p>
    <b>看车与拍照</b><p>车库中按左右键切换车型。进入“细看车身”后，按 1 至 6 选择可用视角，按 0 回到透视。尾翼特写中按 W 循环查看可用模式。手柄换页后可选择视角和尾翼模式。暂停菜单可进入“绕车拍照”，按 1、2、3 选择 24、35、55 mm 焦距。点“复位”或按 0 恢复默认构图并保留焦距。</p>
    <p>看车和拍照时，拖动或按方向键旋转，按住 Shift 配合方向键微调，双指、滚轮或 + / − 键缩放。按屏幕上的手柄提示换页，可切换焦距、网格或复位构图。只剩一个调整键时，短按执行当前操作，长按 ${menuHoldDuration/1000} 秒松开换页。没有单独的返回键时，按住 ${orbitExitDuration/1000} 秒松开返回。</p>
    <p>复位后，移动或缩放镜头前可再次按 0 或点“撤销”恢复原构图。同一场驾驶中重新进入拍照会保留取景角度和缩放。车库中每辆车的观赏角度单独保留到本页关闭或刷新。</p>
    <p>细看车身时按 P 或 Shift+P 切换车漆。拍照时按 G 切换三分线。要隐藏控件看构图，可按住 H、长按取景画面，或用手柄选择“预览 3 秒”。</p>
    <p>按 F、点保存按钮或用手柄选择“保存照片”，即可导出不含网格的 PNG。生成较慢时可再按快门取消，保留当前构图和上一张照片。按 Esc 返回，仍在生成的照片会被取消。</p>
    <p>若浏览器未自动下载，请点下载链接保存。同一场驾驶中再次进入拍照，可取回最近成功生成的一张照片。请在拍下一张、重新开赛或返回车库前下载。</p>
    <b>手柄菜单</b><p>暂停、驾驶设置和坐姿面板会根据当前按键分配显示操作提示。如果只剩一个方向键或肩键可用，短按切换项目，长按 ${menuHoldDuration/1000} 秒确认。按住尺寸或坐姿的调整键可以连续改变数值。选择重开、返回车库或重新练习时，请松开后再次确认。切换项目可取消确认。</p>
    <b>驾驶坐姿</b><p>暂停后选择“调整驾驶坐姿”。按 V 对比打开面板时的坐姿，再按一次返回当前预览。点按某项数值，或选中滑块后按 0，可将该项归零。按 Ctrl+Z 或 ⌘+Z 撤销重置。</p>
    <p>选择“取消调整”或按 Shift+Esc 恢复打开时的坐姿并退出。每辆车单独保存坐姿，保存失败时可重试或仅本次使用。</p>
    <b>驾驶仪表</b><p>车速下方的左右两条分别表示制动和驱动请求。开启辅助制动后，仪表会提示何时限油或介入制动。按 T 展开四轮数据，刹车温度下方的黄色单线表示制动热衰减，红底双线表示衰减严重。制动盘降温后，制动力可能仍需一段时间才能恢复。暂停后可展开逐轮告警查看制动效能。</p>
    <p>支持 DRS 的车型满足条件时会自动开启减阻。手柄绑定“按住 DRS”后，看到“DRS 就绪”时按住对应键即可开启，松开即关闭。</p>
    <p>驾驶 RB19、SF-24 或 W11 时，按切换视角键可从前保险杠切到车顶转播视角，也可以在暂停菜单的驾驶视角中直接选择。镜头位于车顶右侧，开启系统的减弱动态效果可减少车身晃动。</p>
    <b>选车与赛道搜索</b><p>用空格组合条件。例如「后驱 ≥500PS &lt;1500kg」可找出至少 500 马力、车重低于 1500 公斤的后驱车。「混动 7挡」可筛选七挡混动车。找短街道赛时，输入「街道 &lt;5km」。</p>
    <p>想找刚开过的车或赛道，可按最近驾驶排序。每局实际起步后才会记录，浏览车库和暂停后继续驾驶都不会改变顺序。</p>
    <p>按 Ctrl+Enter 或用手柄选择“定位当前”，即可找到正在使用的车辆或赛道。如果它被筛选条件隐藏，先看按钮列出的冲突项，再次确认只会解除这些条件。选择“返回原筛选”可回到先前的列表位置。</p>
    <b>车库圈速对比</b><p>在选车窗口选择“对比最佳圈速”，查看同赛道、同条件下各车的最佳用时和差距。只有一辆车有成绩时，选择“只看有纪录”。选择“返回原筛选”可退出对比。</p>
    <p>暂存成绩只在本页可用。读取失败的纪录不参与排名，可以重试读取。其他标签页更新了成绩时，按列表中的更新按钮重新比较。</p>
    <b>成绩规则</b><p>计时挑战起步开始计时。正赛按油门或制动准备发车，五盏红灯全灭后开始计时。复位或超出路面 1.3 米会使本圈失效，下一圈恢复。正赛按冲线名次结算，参考线红色段提示制动。</p>
    <p>本浏览器按车辆、赛道和驾驶条件分别保存最佳圈速。读写失败时，成绩会暂存在本页。完成与发车条件相同的有效整圈或切回比赛时会自动重试，并保留同条件下更快的成绩。刷新或关闭页面前，请在暂停或结算页重试，也可在车库「辅助与圈速暂存」一次重试全部。未保存的成绩会随页面关闭或刷新而丢失。</p>
    <b>计时挑战</b><p>赛道按里程等分为三段，以本场分段齐全的最快有效圈为参考。倒车、掉头或四轮驶出赛道会中断本圈分段对比，整圈成绩按成绩规则判定。暂停后可查看分段用时和差距。</p>
    <b>弯道练习</b><p>在赛道列表按左弯、右弯或可计时弯段筛选，也可输入弯名或弯号。确认赛道后，到车库驾驶辅助面板确认目标，再手动开始练习。练习从目标前约 180 米起步，首次通过起点后才计完整圈速。</p>
    <p>暂停时可重复练习，或切到同组上一个、下一个匹配弯道。仅浏览后继续驾驶会保留原目标，重新起步才更换目标。遇到相同弯号时可按里程区分。</p>
    <p>同车、同弯、同条件下完成多次练习后，回顾会对照上次有效记录和最佳记录。最低速点提前或推后表示车辆达到最低速度的位置变化，是否更快要结合全段用时判断。</p>
    <p>如果同时在多个标签页练习，暂停后可在回顾中展开“查看同条件另存记录”，按车辆、赛道和采样距离区分主存档与另存记录。标为“本页暂存”的成绩可能在关闭页面后丢失。</p>
    <b>竞速小地图</b><p>蓝色箭头代表你，周围的短弧指示近车方位。蓝旗时，蓝边标出从后方接近的快车。黄旗或慢行警示期间，黄边标出赛道上停住或缓慢移动的车辆。</p><p>橙色实点表示同圈争位的对手。接近套圈或已套圈时，紫色上三角表示对手领先，浅蓝下三角表示对手落后。灰色空心环表示对手已冲线。暂停排名表会标明具体圈差。</p>
    <b>建模依据</b><p>${cars.filter(item=>hasSpecialBody(item.id)).length} 台车采用专属曲面，其余按类别共用车身。尺寸为建模输入，三角面数只表示网格密度。蒙扎按 5,793 米圈长和若干公开弯道半径设计。车身与赛道均未经实测点云校准。</p>
    <p>拉古纳塞卡与沃特金斯格伦地面高程来自 USGS 3DEP。地图数据 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" style="color:inherit">© OpenStreetMap contributors</a>，衍生数据按 ODbL 随源码开放。</p>
    <b>驾驶模型</b><p>每秒计算 120 次四轮接地力。路面积胶在干地提高抓地力，湿地会变滑。GT3 RS 尾翼自动减阻或辅助重刹。碰撞可能导致变形、动力与抓地力下降。动力、摩擦和声音未经实车标定。</p><p>使用 Three.js 渲染，许可随单文件内嵌。湿地反射采用屏幕空间光线追踪，精细档通过简化几何求交补充部分画面外的车辆倒影。未使用全场景硬件光追。</p>`
}
function events(){
  click('photoExit',()=>photoMode(false))
  click('photoTraceToggle',()=>{
    settings.photoTrace=!settings.photoTrace
    store()
    photoTrace(photographing&&settings.photoTrace)
    get('photoTraceToggle').setAttribute('aria-pressed',String(settings.photoTrace))
    get('photoTraceToggle').textContent='静态车漆光追　'+(settings.photoTrace?'开':'关')
    dirty=true
  })
  click('inspect',()=>inspect(true));click('leave',()=>inspect(false));click('heat',()=>action('heat'))
  for(const button of document.querySelectorAll('[data-angle]'))button.onclick=()=>preset(button.dataset.angle)
  for(const button of document.querySelectorAll('[data-trim]'))button.onclick=()=>selectWing(+button.dataset.trim)
  click('pickCar',()=>picker(true))
  click('pickTrack',()=>picker(false));click('mode',()=>{settings.race=!settings.race;refresh()});click('conditions',options)
  click('go',start);click('prev',()=>showCar(cars.indexOf(car)-1));click('next',()=>showCar(cars.indexOf(car)+1));click('close',()=>dialog.close())
  click('control',()=>{open('手柄设置','');padSettings()})
  click('mute',()=>{
    settings.sound=!settings.sound
    if(sim&&!paused){
      soundPending=true
      if(settings.sound)soundOn()
      else sound(sim,false)
    }
    refresh()
  })
  click('full',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())
  click('pause',()=>action('pause'));click('camera',()=>action('cam'));click('reset',()=>action('reset'))
  click('about',()=>{
    open('操作与数据说明',`<div id="fullGuide"><p id="guideKeys" hidden></p>${drivingGuide()}</div>`)
    updateGuideBindings()
  })
  dialog.oncancel=event=>{if(sim){event.preventDefault();if(adjusting)endAdjustment();else resume()}}
  bindOrbitControls()
  photoFinish.bind(()=>{dirty=true})
  bindVehicleInspector({open,current:()=>inspecting&&!sim&&!loading&&!graphicsLost&&!dialog.open?{root:rig.root,car}:null})
  studioEnvironment=bindStudioEnvironment({studio,renderer:()=>renderer,vehicle:()=>({root:rig.root,car}),invalidate:()=>{dirty=true},available:()=>inspecting&&!sim&&!loading&&!graphicsLost&&!dialog.open})
  bindTouchControls()
  window.addEventListener('keydown',event=>{
    if((event.code==='Escape'||event.code==='KeyP')&&keys.pauseChangedThisFrame()){event.preventDefault();return}
    if(!sim&&!dialog.open&&event.target===get('conditions')&&(event.key==='Enter'||event.code==='Space')&&keys.pauseChangedThisFrame()){event.preventDefault();return}
    if(paused&&dialog.open&&!adjusting&&(event.key==='Enter'||event.code==='Space')&&keys.pauseChangedThisFrame()){event.preventDefault();return}
    if(sim&&!photographing&&event.repeat&&(event.code==='NumpadEnter'||event.code==='Space')){event.preventDefault();return}
    if(event.repeat&&(event.code==='Escape'||event.code==='Enter'||photographing&&event.key==='Enter')){event.preventDefault();return}
    if(dialog.open||loading||graphicsLost)return
    const code=event.code
    if(photographing){
      if(code==='Escape'&&!event.defaultPrevented&&!event.isComposing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.shiftKey){event.preventDefault();photoMode(false)}
      return
    }
    if(inspecting){
      if(code==='Escape'&&!event.isComposing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.shiftKey){event.preventDefault();inspect(false)}
      return
    }
    if(sim&&!paused&&(code==='Tab'||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||document.hidden||!document.hasFocus()))return
    if(sim&&!paused&&event.key==='Enter'&&event.target.closest?.('#hud button')){
      if(event.repeat||!keys.acceptsDrivingEvent(event.timeStamp))event.preventDefault()
      return
    }
    if(sim||code.startsWith('Arrow'))event.preventDefault()
    if(event.repeat)return
    if(!sim){if(code==='ArrowLeft')showCar(cars.indexOf(car)-1);if(code==='ArrowRight')showCar(cars.indexOf(car)+1);if(code==='Enter'&&event.target===document.body)start();return}
    if(!keys.acceptsDrivingEvent(event.timeStamp))return
    if(code==='KeyT')action('heat')
    pressDrivingKey(code,undefined,event.timeStamp)
    if(code==='Escape'||code==='KeyP')action('pause');if(code==='KeyR')action('reset');if(code==='KeyC')action('cam')
  })
  window.addEventListener('keyup',event=>keys.delete(event.code,false,undefined,event.timeStamp))
  const pauseDriving=()=>{
    cancelOrbitDrag()
    interruptDriving()
  }
  window.addEventListener('blur',pauseDriving)
  window.addEventListener('pagehide',pauseDriving)
  document.addEventListener('freeze',pauseDriving)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)pauseDriving()
    else if(!sim&&!loading&&!graphicsLost)prepareRoute()
  })
  window.addEventListener('resize',resize)
}
function createWebGLRenderer(){
  const {onLost,onRestored}=graphicsRecovery(canvas)
  const gl=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
  canvas.addEventListener('webglcontextlost',onLost)
  canvas.addEventListener('webglcontextrestored',onRestored)
  canvas.dataset.renderer='webgl2'
  warmBodyDevice(gpuDevice)
  return gl
}
async function createRenderer(){
  if(requestedRenderer==='webgpu'){
    // A canvas can acquire only one context type. Keep the original canvas
    // available for GL until a hardware WebGPU backend has initialized.
    const candidate=canvas.cloneNode(false)
    let native
    try{
      const {createNativeRenderer}=await import('./native-renderer.js')
      native=await createNativeRenderer({canvas:candidate,settings,allowSoftware:gpuMode==='1'||rendererPreview,...graphicsRecovery(candidate)})
      if(!native.isWebGPURenderer||!native.backend?.isWebGPUBackend||native.isLost()){
        throw new Error('WebGPU 设备未就绪')
      }
      canvas.replaceWith(candidate)
      canvas=candidate
      canvas.dataset.renderer='webgpu'
      return native
    }catch(error){
      native?.dispose()
      console.warn('WebGPU 初始化失败，已切换至 WebGL 2。',error)
    }
  }
  return createWebGLRenderer()
}
async function loadGarage(firstLayout=Promise.resolve()){
  if(renderer.isWebGPURenderer)warmBodyDevice(nativeCompute)
  prepareRenderer()
  await firstLayout
  if(rendererLost())return false
  text('loadingText','正在载入车辆…')
  const migrateCar=!!restoredCar&&Number.isInteger(savedCarPreference)&&read('car',null)===savedCarPreference
  showCar(cars.indexOf(car),migrateCar)
  if(!graphicsLost)compileGarage()
  showTrack(track.index);refresh()
  const ready=!graphicsLost&&await finishShaders(renderer)
  if(ready&&!graphicsLost){
    drawGarage()
    if(renderer.isWebGPURenderer){
      if(!await finishWarmFrame(renderer)||graphicsLost||rendererLost()){
        throw new Error('WebGPU 车库首帧未能完成')
      }
      consumed(renderer.backend.device,'core-features-and-limits','原生三维渲染')
    }
  }
  return ready&&!graphicsLost&&!rendererLost()
}
async function init(){
  // Let the loading screen paint while the browser acquires a graphics context.
  const firstLayout=(document.currentScript as (HTMLScriptElement & {apexLayout?:Promise<void>}) | null)?.apexLayout ?? new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())).then(()=>document.fonts.ready).then(()=>{})
  const original=canvas
  const initializing=createRenderer()
  studio=showroom(settings.wet)
  renderer=await initializing
  await finishRendererStartup(renderer,{
    warm:()=>loadGarage(firstLayout),
    fallback:(failed,error)=>{
      console.warn('WebGPU 首帧载入失败，已切换至 WebGL 2。',error)
      canvas.replaceWith(original)
      canvas=original
      // A device-loss notification already disposes the renderer. Releasing
      // GPU bindings a second time can touch the discarded device.
      if(!failed.isLost()){
        try{failed.releaseShowroom(studio)}finally{failed.dispose()}
      }
      rig?.root.removeFromParent()
      dispose(studio)
      studio=showroom(settings.wet)
      view.coordinateSystem=T.WebGLCoordinateSystem
      bufferLimit=0;bufferWidth=bufferHeight=bufferRatio=0
      renderer=createWebGLRenderer()
      return renderer
    }
  })
  events()
  get('loading').hidden=true;queueWetProgram()
  gameReady=true
  if(!graphicsLost||renderer.isWebGLRenderer)startFrameLoop()
}
init().catch(error=>{
  console.error(error)
  if(renderer?.isWebGPURenderer){
    text('loadingText','WebGPU 载入失败。')
    offerWebGL(get('loading'))
  }else text('loadingText','载入失败。请使用支持 WebGL 2 的 Chrome 或 Edge，并开启硬件加速。')
})
