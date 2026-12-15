import * as T from 'three'
import {cars,tracks,route,wrap,clamp} from './catalog.js'
import {Drive} from './drive.js'
import {positionSun} from './sun-shadow.js'
import {roadFrame,fitWheelbase,wheelDeckOffsets,mountedCamera,driverPitch} from './road-frame.js'
import {chaseLimit,chaseDistance,chaseYaw,chaseAim,chaseFraming,chaseRatio,leaveChase,photoClearance} from './chase-camera.js'
import {completeLapRecord,reverseMotion,practiceTargetInfo,finalCornerApproach,raceRunIn,raceFieldSize,raceFinishPosition,raceFinishTime,recordRaceLap,recordRaceLeader,recordTimeSplit,nextTimedSplit,raceReview,lapFeedback,formatRaceTime as format} from './lap-results.js'
import {configureEnvironment,configureShowroomMirror,releaseContextResources} from './graphics-recovery.js'
import {drawMap,practiceGoal} from './race-map.js'
import {deformation} from './crumple.js'
import {rainReflections,paintProbe} from './reflections.js'
import {effects} from './effects.js'
import {cockpit} from './cockpit.js'
import {assistedBraking,batteryTemperature,brakeBlend,brakeHeatLevel,brakeRequest,brakeTemperature,chargeText,driveRequest,drivingAlerts,drsStatus,gearProgress,hydroLevel,hydroText,indicatedGear,manualGear,netBatteryPower,pedalStatus,powerText,pressureBar,previewPedals,releasePedals,rememberPedals,reverseRequested,shiftCaption,speedReading,throttleLimited} from './dashboard.js'
import {brakeCapacity} from './brakes.js'
import {vehicle,dispose} from './models.js'
import {hasSpecialBody} from './sculpt.js'
import {showroom,racetrack} from './world.js'
import {get,read,save,keys,poll,hasDrivingPad,launchHint,drivingHint,resetHint,pauseHint,sampleRoadFeedback,feedback,padInstructions,padSettings,soundOn,sound} from './controls.js'

const icons={pad:'M6 6h12q3 0 4 10t-6 0H8q-7 10-6 0T6 6M6 11h4M8 9v4M15 12h.2M18 10h.2',sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8M19 5q7 7 0 14',mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',orbit:'M19 8q4 1 4 4t-11 4T1 12q0-3 7-4m-3-3 3 3-3 3',reset:'M4 11a8 8 0 1 1 2 7M4 5v6h6',pause:'M8 5v14M16 5v14',cam:'M3 7h5l2-3h4l2 3h5v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'}
const svg=name=>`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.9"><path d="${icons[name]}"/></svg>`
document.querySelectorAll('[data-icon]').forEach(node=>node.insertAdjacentHTML('afterbegin',svg(node.dataset.icon)))
const canvas=get('render'),dialog=get('dialog'),view=new T.PerspectiveCamera(32,1,0.06,2600),studio=showroom()
const cabinView=new T.PerspectiveCamera(65,1,0.01,4),cabinScene=new T.Scene()
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')
const touchScreen=window.matchMedia('(pointer:coarse)')
const touchButtons=document.querySelectorAll('#hud .touch [data-key]')
const touchBrake=document.querySelector('#hud [data-key="KeyS"]'),touchGas=document.querySelector('#hud [data-key="KeyW"]')
const touchContacts=new Map()
let touchConflict='',touchConflictSince=0
function syncTouchButtons(){
  for(const button of touchButtons){
    const pressed=String(keys.has('Touch'+button.dataset.key))
    if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed)
  }
  if(!touchContacts.size)touchConflict=''
}
function touchPedal(button,label,description){
  if(button.textContent!==label)button.textContent=label
  if(button.getAttribute('aria-label')!==description)button.setAttribute('aria-label',description)
}
function preferTouchHints(){
  return touchScreen.matches&&(touchContacts.size>0||!hasDrivingPad())
}
function touchConflictHint(){
  if(!touchContacts.size)return ''
  const pedals=keys.has('TouchKeyW')&&keys.held('brake')||keys.has('TouchKeyS')&&keys.held('throttle')
  const steering=keys.has('TouchKeyA')&&keys.held('turnRight')||keys.has('TouchKeyD')&&keys.held('turnLeft')
  const conflict=pedals?'两个踏板同时按下　·　请松开一个':steering?'左右转向相互抵消　·　请松开一侧':''
  if(conflict!==touchConflict){
    touchConflict=conflict
    touchConflictSince=performance.now()
  }
  return conflict&&performance.now()-touchConflictSince>=250?conflict:''
}
function syncTouchPedals(){
  const backing=(sim.reversing||sim.reverseCoast)&&sim.speed<0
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
  for(const [pointer,{button,code}] of touchContacts){
    if(pointerId!==undefined&&pointerId!==pointer)continue
    touchContacts.delete(pointer)
    if(code)keys.delete(code,true,pointer)
    if(button.hasPointerCapture(pointer))button.releasePointerCapture(pointer)
  }
  syncTouchButtons()
}
function bindTouchControls(){
  syncTouchButtons()
  touchScreen.addEventListener?.('change',()=>{
    if(!touchScreen.matches&&touchContacts.size)clearTouchControls()
  })
  const driving=()=>sim&&!paused&&!loading&&!graphicsLost&&!document.hidden
  const pedals=button=>button===touchGas||button===touchBrake
  const hit=(event,button)=>{
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('#hud .touch [data-key]')
    if(!target||pedals(button)!==pedals(target))return null
    return target
  }
  const cancelGesture=()=>{
    if(touchContacts.size)clearTouchControls()
  }
  if(window.screen?.orientation?.addEventListener)window.screen.orientation.addEventListener('change',cancelGesture)
  else window.addEventListener('orientationchange',cancelGesture)
  const layoutChanged=()=>{
    for(const [pointer,contact] of touchContacts){
      if(hit(contact,contact.button)!==contact.target)clearTouchControls(pointer)
    }
  }
  window.addEventListener('resize',layoutChanged)
  window.visualViewport?.addEventListener('resize',layoutChanged)
  window.visualViewport?.addEventListener('scroll',cancelGesture)
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(layoutChanged)
    for(const button of touchButtons)observer.observe(button)
  }
  const releaseContact=event=>{
    const {pointerId,timeStamp}=event
    const contact=touchContacts.get(pointerId)
    if(!contact||timeStamp<contact.start)return
    if(event.type==='lostpointercapture'&&contact.button.hasPointerCapture(pointerId))return
    if(event.type!=='pointerup'||!driving()||!keys.acceptsDrivingEvent(contact.start)||timeStamp<contact.time){
      clearTouchControls(pointerId)
      return
    }
    touchContacts.delete(pointerId)
    if(!contact.code)return
    const outside=contact.touch&&hit(event,contact.button)!==contact.target
    keys.delete(contact.code,outside,pointerId,timeStamp)
    if(!keys.has(contact.code))syncTouchButtons()
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,releaseContact,true)
  for(const button of touchButtons){
    const code='Touch'+button.dataset.key
    if(!pedals(button))button.setAttribute('aria-label',code==='TouchKeyA'?'左转':'右转')
    button.oncontextmenu=event=>{
      if(!driving()||event.pointerType==='mouse')return
      for(const contact of touchContacts.values()){
        if(contact.touch&&(contact.button===button||contact.code===code)){
          event.preventDefault()
          return
        }
      }
    }
    button.onpointerdown=event=>{
      const {pointerId,timeStamp}=event
      if(!driving()||event.button!==0||!keys.acceptsDrivingEvent(timeStamp))return
      const previous=touchContacts.get(pointerId)
      if(previous&&timeStamp<=previous.time)return
      if(previous)clearTouchControls(pointerId)
      try{button.setPointerCapture(pointerId)}catch{return}
      if(!button.hasPointerCapture(pointerId))return
      const alreadyHeld=keys.has(code)
      touchContacts.set(pointerId,{button,target:button,code,touch:event.pointerType==='touch',start:timeStamp,time:timeStamp,clientX:event.clientX,clientY:event.clientY})
      keys.add(code,pointerId,timeStamp)
      if(!alreadyHeld)syncTouchButtons()
    }
    button.onpointermove=event=>{
      const {pointerId,timeStamp}=event
      const contact=touchContacts.get(pointerId)
      if(contact?.button!==button||timeStamp<contact.time)return
      if(!driving()||!keys.acceptsDrivingEvent(contact.start)||!button.hasPointerCapture(pointerId)||!(event.buttons&1)){
        clearTouchControls(pointerId)
        return
      }
      const since=contact.time
      contact.time=timeStamp
      contact.clientX=event.clientX
      contact.clientY=event.clientY
      if(!contact.touch)return
      const target=hit(event,button)
      if(target===contact.target){
        if(!target)return
        const history=event.getCoalescedEvents?.()
        if(!history||history.length<2)return
        const bounds=target.getBoundingClientRect()
        const exit=history.find(sample=>sample.timeStamp>=since&&sample.timeStamp<=timeStamp&&
          (sample.clientX<bounds.left||sample.clientX>=bounds.right||sample.clientY<bounds.top||sample.clientY>=bounds.bottom))
        if(!exit)return
        keys.delete(contact.code,true,pointerId,exit.timeStamp)
        keys.add(contact.code,pointerId,timeStamp)
        return
      }
      const next=target?'Touch'+target.dataset.key:null
      if(next)keys.add(next,pointerId,timeStamp)
      else keys.delete(contact.code,true,pointerId,timeStamp)
      contact.target=target
      contact.code=next
      syncTouchButtons()
    }
  }
}
let cabin,reflections,damageModel,particles,probe
const settings={race:false,assist:true,stability:true,line:true,wet:false,sound:true,cam:0,quality:1.35,heat:false,damage:true,wear:true,reflections:true,measured:false,screenHeight:34,eyeDistance:65,...read('settings',{})}
const planView=new T.OrthographicCamera(-1,1,1,-1,0.01,100)
let inspecting=false,orthographic=false,photographing=false
let graphicsLost=false
let seat,adjusting=false,pauseScroll=0
const seatAxes=[['lift','座椅升高',-4,9,'cm'],['reach','座椅后移',-6,12,'cm'],['tilt','视线上仰',-5,5,'°']]
const signalLabels={nextSlow:'前方慢行区　准备减速',slow80:'慢行区　限速 80 km/h',doubleYellow:'双黄旗　减速，准备停车',yellow:'黄旗　减速，禁止超车',green:'绿旗　赛道恢复畅通',blue:'蓝旗　留意接近的快车',chequered:'方格旗　冲线'}
function displaySignal(signal){
  const panel=get('signal')
  let label=signalLabels[signal]||''
  if(signal==='nextSlow'){
    const distance=sim.slowZoneDistance?.(sim.progress)
    if(Number.isFinite(distance)&&distance>0)label=`距慢行区 ${Math.ceil(distance/10)*10} m　准备减速`
  }else if(signal==='slow80'&&Math.abs(sim.speed)*3.6>80){
    label='慢行区超速　请降至 80 km/h'
  }
  if(panel.dataset.flag!==signal)panel.dataset.flag=signal
  if(panel.textContent!==label)panel.textContent=label
}
let wingView=false,wingPosition=0,wingTarget=0
const fidelity=car=>hasSpecialBody(car.id)?'专属曲面拟合':[1,2,4].includes(car.id)?'现代方程式共用车身':car.type==='X'?'原创概念车':'同级参数车身'
const store=()=>save('settings',settings)
let renderer,car=cars[read('car',33)]||cars[33],track=tracks[read('track',3)]||tracks[3]
const orbitPointers=new Map()
let rig,sim,scene,opponents=[],best=0,paused=false,loading=false,dirty=true,angle=-0.94,elevation=0.23,zoom=1,lag=0,alertUntil=0,cameraYaw=0,disconnected=false
reducedMotion?.addEventListener?.('change',()=>{dirty=true})
const text=(id,value)=>{if(get(id).textContent!==String(value))get(id).textContent=value}
const click=(id,handler)=>get(id).onclick=handler
const recordKey=()=>[track.recordId??track.id,car.id,+settings.wet,+settings.assist,+settings.stability,+settings.race,+settings.damage,+settings.wear].join('.')
function showCar(index){
  if(rig)dispose(rig.root)
  car=cars[wrap(index,cars.length)];save('car',car.id)
  const position=read('seat.'+car.id,{})
  seat=Object.fromEntries(seatAxes.map(([axis,,min,max])=>[axis,clamp(Number(position?.[axis])||0,min,max)]))
  const color=read('color.'+car.id,car.color)
  rig=vehicle(car,color);studio.add(rig.root);angle=-0.94;elevation=0.23;zoom=1;dirty=true
  const {flap,formulaWing}=rig.body.userData
  get('wing').hidden=!(flap||formulaWing)
  get('aeroModes').querySelector('[data-trim="-1"]').hidden=!flap
  if(inspecting)preset('-0.94')
  text('maker',car.brand);text('kind',hasSpecialBody(car.id)?'专属车身':car.category);text('model',car.name);text('hp',car.hp);text('mass',car.mass);text('drive',car.drive)
  text('carCount',`${String(car.id+1).padStart(2,'0')} / ${cars.length}`)
  text('detail',`${fidelity(car)} · ${rig.triangles.toLocaleString()} 三角面`)
  text('inspectTitle',`${car.brand} ${car.name}`)
  text('measure',`${fidelity(car)}　·　设计尺寸 ${Math.round(car.length*1000)} × ${Math.round(car.width*1000)} × ${Math.round(car.height*1000)} mm　·　轴距 ${Math.round(car.base*1000)} mm`)
  const swatches=get('swatches');swatches.replaceChildren()
  for(const value of new Set([car.color,'#1646e5','#ffc127',car.id===33?'#e51322':'#e9edf2','#414854','#161821'])){
    const button=document.createElement('button');button.style.background=value;button.title='车漆 '+value;button.setAttribute('aria-pressed',value===color)
    button.onclick=()=>{for(const other of swatches.children)other.setAttribute('aria-pressed',other===button);rig.paint(value);save('color.'+car.id,value);dirty=true}
    swatches.append(button)
  }
  resize()
}
function resize(){
  const width=Math.max(1,innerWidth),height=Math.max(1,innerHeight)
  renderer.setPixelRatio(settings.quality);renderer.setSize(width,height,false)
  view.aspect=width/height
  view.near=.06*Math.min(1,4/view.aspect)
  view.updateProjectionMatrix();dirty=true
  const title=get('model');title.style.fontSize=''
  const limit=width*(view.aspect<=1?0.56:0.325)
  const measure=document.createElement('canvas').getContext('2d');measure.font=getComputedStyle(title).font||`700 ${getComputedStyle(title).fontSize} Race`
  const factor=limit/measure.measureText(car.name.toUpperCase()).width
  if(factor<1)title.style.fontSize=parseFloat(getComputedStyle(title).fontSize)*factor+'px'
}
function showTrack(index){
  track=tracks[index];save('track',index);drawMap(get('outline'),track,true)
  text('trackCount',`选择赛道　${String(index+1).padStart(2,'0')} / ${tracks.length}`);text('circuit',track.title)
  text('location',`${track.id==='IT'?'MONZA':track.original?'原创':'演绎'}　/　${(track.length/1000).toFixed(3)} KM`)
}
function refresh(){
  document.querySelector('#mode b').textContent=settings.race?'三圈竞速':'计时挑战'
  document.querySelector('#conditions b').textContent=(settings.wet?'湿地':'干地')+' · '+(settings.assist?'辅助制动':'自主制动')
  get('mute').innerHTML=svg(settings.sound?'sound':'mute');store()
}
function open(title,html,locked=false){
  text('title',title);get('contents').innerHTML=html;get('close').hidden=locked
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function picker(isCar){
  const items=isCar?cars:tracks
  open(isCar?'选择车辆':'选择赛道',`<div class="buttons"><input type="search" placeholder="${isCar?'搜索品牌或型号':'搜索中文名或城市'}" id="search"><select id="filter"><option value="">${isCar?'全部车型':'全部赛道'}</option></select></div><div class="list" id="list"></div>`)
  const type=item=>isCar?item.category:item.oval?'椭圆':item.city?'街道':item.desert?'沙漠':'常规'
  for(const group of new Set(items.map(type)))get('filter').add(new Option(group,group))
  function fill(){
    const list=get('list');list.replaceChildren()
    items.forEach((item,index)=>{
      if(get('filter').value&&type(item)!==get('filter').value)return
      if(![item.title,item.name,item.brand,item.category,item.id].join(' ').toLowerCase().includes(get('search').value.trim().toLowerCase()))return
      const button=document.createElement('button'),active=item===(isCar?car:track)
      button.className='choice'+(active?' active':'')
      if(isCar)button.innerHTML=`<small>${item.category}　·　${fidelity(item)}</small><b>${item.brand} ${item.name}</b><small>${item.hp} PS　${item.mass} KG　${item.drive}</small>`
      else{
        button.innerHTML=`<span>${item.title}</span><small>${item.original?'原创':'演绎'} · ${item.name} · ${item.length} m</small><canvas width="240" height="150"></canvas>`
        drawMap(button.querySelector('canvas'),item,active)
      }
      button.onclick=()=>{dialog.close();isCar?showCar(index):showTrack(index)};list.append(button)
    })
    if(!list.childElementCount)list.textContent='没有匹配项，请更换关键词。'
  }
  get('search').oninput=fill;get('filter').onchange=fill;fill()
}
function measuredFov(height,distance){
  const angle=2*Math.atan(height/(2*distance))*180/Math.PI
  return Number.isFinite(angle)&&angle>=10&&angle<=110?angle:0
}
function setupView(){
  const section=document.createElement('section')
  section.innerHTML=`<label class="row">驾驶舱视野<select id="projection"><option value="auto">随车速变化</option><option value="measured">按实际观看距离</option></select></label>
    <div id="monitor" hidden><label class="row">游戏画面高度（厘米）<input id="screenHeight" type="number" min="5" max="400" step="any" required></label>
    <label class="row">眼睛到屏幕距离（厘米）<input id="eyeDistance" type="number" min="10" max="600" step="any" required></label>
    <strong id="lens" aria-live="polite"></strong><p>请量取游戏画面的实际高度，切换全屏后请重新测量。此模式固定视野，视角较窄时会保留车速显示。</p></div>`
  get('pixels').parentElement.after(section)
  get('projection').value=settings.measured?'measured':'auto'
  const height=get('screenHeight'),distance=get('eyeDistance')
  height.value=settings.screenHeight;distance.value=settings.eyeDistance
  function update(){
    const enabled=get('projection').value==='measured'
    get('monitor').hidden=!enabled
    const angle=measuredFov(height.valueAsNumber,distance.valueAsNumber)
    const valid=height.validity.valid&&distance.validity.valid&&angle>0
    text('lens',valid?`垂直视野 ${angle.toFixed(1)}°`:'请核对尺寸，垂直视野须在 10° 至 110° 之间。')
    get('ok').disabled=enabled&&!valid
    if(enabled&&!valid)return
    settings.measured=enabled
    if(enabled){settings.screenHeight=height.valueAsNumber;settings.eyeDistance=distance.valueAsNumber}
    store()
  }
  section.oninput=update;update()
}
function practiceMenu(parent){
  if(settings.race||!track.landmarks.length)return
  const section=document.createElement('div')
  section.innerHTML='<label class="row">弯道练习<select id="practiceCorner"></select></label><div class="buttons"><button id="practiceStart">从弯前起步</button></div><p>重新开始计时挑战，车辆状态重置。首次过线后开始记录完整圈速。</p>'
  const select=section.querySelector('select')
  for(const mark of track.landmarks){
    const label=mark.turn?`T${mark.turn}　`:''
    select.add(new Option(`${label}${mark.name}　${Math.round(mark.distance)} m`,mark.distance))
  }
  const preferred=sim?.practiceTarget??({US9:2465,US5:1911})[track.id]
  if(preferred!=null&&track.landmarks.some(mark=>mark.distance===preferred))select.value=String(preferred)
  if(sim?.practiceTarget!=null){
    text('restart','从起点重开')
    const updateLabel=()=>section.querySelector('button').textContent=Number(select.value)===sim.practiceTarget?'再练这个弯':'从弯前起步'
    select.onchange=updateLabel
    updateLabel()
  }
  section.querySelector('button').onclick=()=>{
    const target=track.landmarks[select.selectedIndex]?.distance
    if(!Number.isFinite(target))return
    if(sim)garage()
    else dialog.close()
    start(target)
  }
  parent.after(section)
}
function options(){
  open('路况与驾驶辅助','<div id="toggles"></div><div class="row">渲染像素比<select id="pixels"><option value="0.8">流畅 · 0.8</option><option value="1.35">均衡 · 1.35</option><option value="2">精细 · 2.0</option></select></div><p>精细模式会定期更新车漆和玻璃的环境反射。辅助制动会在入弯前自动减速，方向由你控制。不同辅助设置的成绩分开记录。</p><button id="ok" class="primary">完成</button>')
  for(const [field,label] of [['wet','潮湿路面 · 降低轮胎抓地力'],['reflections','湿地反射 · 屏幕空间光线追踪'],['damage','碰撞车损 · 重新开赛修复'],['wear','轮胎磨损 · 影响极限抓地力'],['assist','辅助制动'],['stability','车身稳定辅助'],['line','显示参考线 · 红色提示制动'],['sound','发动机与轮胎声音']]){
    const row=document.createElement('label');row.className='row';row.innerHTML=label+'<input type="checkbox">'
    const input=row.querySelector('input');input.checked=settings[field];input.onchange=()=>{settings[field]=input.checked;refresh()};get('toggles').append(row)
  }
  get('pixels').value=settings.quality;get('pixels').onchange=()=>{settings.quality=+get('pixels').value;resize();store()};click('ok',()=>dialog.close())
  setupView()
  practiceMenu(get('toggles'))
}
function garage(){
  endAdjustment()
  dialog.close();sound(null,false);keys.clear();rig.root.removeFromParent()
  damageModel?.restore();particles?.dispose();reflections?.dispose();damageModel=particles=reflections=null
  probe?.dispose();probe=null
  scene?.userData.sun?.shadow.dispose()
  if(cabin){dispose(cabin.root);cabin.dispose();cabin=null}
  document.querySelector('.speed').hidden=false;rig.root.visible=true
  if(scene){scene.userData.dispose?.();scene.traverse(item=>{if(item.isInstancedMesh)item.dispose()});dispose(scene)}
  sim=null;scene=null;opponents=[];paused=false;get('garage').hidden=false;get('hud').hidden=true
  studio.add(rig.root);rig.root.position.set(0,0,0);rig.root.rotation.set(0,0,0);rig.body.rotation.set(0,0,0);rig.body.position.y=0;rig.animate(0,0,false)
  dirty=true;view.clearViewOffset();resize()
}
function position(){return sim.finished?raceFinishPosition(sim):sim.racePosition}
function resetCamera(){
  sim.cameraSerial=(sim.cameraSerial??0)+1
  cameraYaw=sim.yaw;chaseBack=Infinity
}
function endAdjustment(){
  if(!adjusting)return
  adjusting=false;dialog.classList.remove('fit');get('hud').hidden=false
  get('seatPanel').remove();get('pausePanel').replaceWith(...get('pausePanel').children)
  dialog.scrollTop=pauseScroll
  get('seat').focus({preventScroll:true})
  get('seat').scrollIntoView({block:'nearest'})
}
function adjustSeat(){
  pauseScroll=dialog.scrollTop
  adjusting=true;settings.cam=1;resetCamera();store();get('hud').hidden=true
  const previous=document.createElement('div'),panel=document.createElement('div')
  previous.id='pausePanel';previous.hidden=true;previous.append(...get('contents').children)
  panel.id='seatPanel';dialog.classList.add('fit')
  panel.innerHTML=seatAxes.map(([axis,label,min,max])=>`<label class="row">${label}<input type="range" id="${axis}" min="${min}" max="${max}" step="${axis==='tilt'?0.5:1}"><output id="${axis}Value" for="${axis}"></output></label>`).join('')+`<div class="buttons"><button id="seatReset">恢复默认</button><button id="seatDone" class="primary">完成</button></div>`
  get('contents').append(previous,panel)
  function preview(){
    for(const [axis,,,,unit] of seatAxes){
      get(axis).value=seat[axis];text(axis+'Value',seat[axis]+unit)
      get(axis).setAttribute('aria-valuetext',seat[axis]+(unit==='cm'?' 厘米':' 度'))
    }
    save('seat.'+car.id,seat);dirty=true
  }
  panel.oninput=event=>{seat[event.target.id]=event.target.valueAsNumber;preview()}
  click('seatReset',()=>{for(const [axis] of seatAxes)seat[axis]=0;preview()})
  click('seatDone',endAdjustment);preview();dialog.scrollTop=0;get('lift').focus()
}
function lapClock(){
  if(sim.finished)return format(completeLapRecord(sim)?sim.last:null)
  return sim.time===0?'0:00.000':format(sim.time)
}
function pause(finish=false){
  if(!sim||paused)return
  paused=true;clearTouchControls();keys.clearForPause();releasePedals(sim);dirty=true;sound(null,false)
  const instructions=touchScreen.matches?'左手滑动转向，右手在两个踏板间滑动。切换手柄和触屏前先松开原来的踏板。停稳后松开油门和手刹，长按刹车倒车。坡上刹停后需松开刹车再长按。倒车时滑到右侧制动键，停稳就松开，继续按住则前进。恢复驾驶后请重新按键。':'W / S 加速与刹车，按住刹车可倒车。A / D 转向，空格手刹，E 升挡，Q 降挡，C 切换视角，R 复位，Esc 暂停。'
  const timeLabel=sim.practiceTarget!=null&&sim.lap===1?'起步段':'本圈'
  const retained=[settings.damage&&'车损',settings.wear&&'胎耗'].filter(Boolean).join('与')
  const rank=finish?position():null
  const title=finish?(rank==null?'已冲线 · 名次待确认':`冲线 · 第 ${rank} 名`):disconnected?'手柄已断开':'比赛暂停'
  const timing=finish?'总用时 '+format(raceFinishTime(sim,-1)):timeLabel+' '+lapClock()
  open(title,`<p>${track.title}　/　${car.brand} ${car.name}</p><p>${timing}　 最佳 ${format(best)}</p><div class="buttons">${finish?'':'<button id="resume" class="primary">继续驾驶</button>'}<button id="snapshot">绕车拍照</button><button id="restart">重新开始</button><button id="back">返回车库</button><button id="volume">${settings.sound?'关闭':'开启'}声音</button></div><p>${instructions}${retained?`复位保留${retained}，重新开赛后清零。`:''}</p>`,true)
  const shortcuts=document.createElement('p')
  shortcuts.id='pauseShortcuts';shortcuts.hidden=true
  get('restart').parentElement.after(shortcuts)
  click('snapshot',()=>photoMode(true))
  const faults=wheelReview()
  if(faults)get('restart').parentElement.after(faults)
  if(recentSplit?.missed&&splitCurrent()){
    const summary=document.createElement('p')
    summary.id='recentSplit';summary.textContent=recentSplit.message
    get('restart').parentElement.before(summary)
    recentSplit.missed=false
  }
  get('restart').parentElement.insertAdjacentHTML('beforebegin',raceReview(sim))
  if(!finish){
    click('resume',resume)
    const button=document.createElement('button');button.id='seat';button.textContent='调整驾驶坐姿';button.onclick=adjustSeat
    get('snapshot').before(button)
    practiceMenu(get('restart').parentElement)
  }
  if(dialog.contains(document.activeElement)&&document.activeElement.matches(':focus-visible'))document.activeElement.scrollIntoView({block:'nearest'})
  click('restart',()=>{garage();start()});click('back',garage)
  click('volume',()=>{
    settings.sound=!settings.sound
    if(!settings.sound)sound(sim,false)
    refresh();text('volume',settings.sound?'关闭声音':'开启声音')
  })
}
function photoMode(active){
  photographing=active;get('hud').hidden=active;get('photo').hidden=!active;orbitPointers.clear()
  if(active){
    angle=sim.damage.right>sim.damage.left?0.94:-0.94
    if(sim.damage.rear>sim.damage.front)angle=Math.sign(angle)*(Math.PI-Math.abs(angle))
    elevation=0.185;zoom=1;dirty=true;dialog.close()
    probe??=paintProbe(renderer,rig,2,opponents);probe.update(scene,true,sim)
    text('photoInfo',`拖动旋转　${touchScreen.matches?'双指':'滚轮'}缩放　·　车损 ${Math.ceil(sim.damage.total*100)}%`)
  }else{
    if(settings.quality<2){probe?.dispose();probe=null}
    angle=-0.94;elevation=0.23;zoom=1;drawRace(0);dialog.showModal()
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
  if(reflections)reflections.render(scene,view,sim.clock,sim.progress,sim.speed,sim)
  else renderer.render(scene,view)
}
function resume(){
  if(!sim||!paused||sim.finished||graphicsLost||document.hidden)return
  last=performance.now()
  keys.resumeDriving(sim.car??car)
  endAdjustment();paused=false;disconnected=false;dialog.close();lag=0
  if(settings.sound)soundOn()
}
let recentSplit=null
function splitCurrent(){
  return recentSplit&&recentSplit.lap===sim.lap&&recentSplit.serial===sim.resetSerial&&nextTimedSplit(sim)>1
}
function toast(message,duration=2200){
  if(recentSplit&&recentSplit.message!==message&&get('toast').textContent===recentSplit.message&&performance.now()<alertUntil)recentSplit.missed=true
  text('toast',message);get('toast').scrollTop=0;alertUntil=performance.now()+duration
}
function announceSplit(message){
  if(!nextTimedSplit(sim)){
    recentSplit=null
    toast(message)
    return
  }
  recentSplit={message,lap:sim.lap,serial:sim.resetSerial,missed:false,measureAt:0,until:performance.now()+6500}
  toast(message)
}
function updateToast(){
  const now=performance.now(),panel=get('toast')
  if(!panel.textContent)return
  if(recentSplit&&!splitCurrent()){
    if(panel.textContent===recentSplit.message)panel.textContent=''
    recentSplit=null
  }
  if(recentSplit&&panel.textContent===recentSplit.message&&now>=recentSplit.measureAt&&now<recentSplit.until){
    recentSplit.measureAt=now+200
    const height=panel.clientHeight
    if(!height||panel.scrollHeight>height+1){
      recentSplit.missed=true
      alertUntil=recentSplit.until
    }else if(recentSplit.missed){
      alertUntil=now+2200
      recentSplit.missed=false
    }
  }
  if(now>alertUntil)panel.textContent=''
}
function start(practiceTarget){
  if(loading||sim||graphicsLost)return
  orbitPointers.clear()
  if(inspecting)inspect(false)
  if(settings.sound)soundOn()
  recentSplit=null
  loading=true;get('go').disabled=true;text('hint','');text('toast','');text('loadingText','正在准备赛道…');get('loading').hidden=false
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    try{
      if(graphicsLost)return
      const path=route(track);sim=new Drive(path,car,settings)
      if(Number.isFinite(practiceTarget)&&!settings.race){
        sim.practiceTarget=practiceTarget
        const mark=track.landmarks.find(corner=>corner.distance===practiceTarget)
        sim.practiceLabel=mark.turn?`T${mark.turn}`:mark.name
        sim.totalIndex=wrap(Math.round((practiceTarget-180)/path.step),path.count)
        sim.reset(true);sim.valid=false
        sim.practiceStartSerial=sim.resetSerial
      }
      resetCamera()
      sim.player.paintColor=rig.finish[1].color.getHex()
      renderer.shadowMap.enabled=settings.quality>0.8
      scene=racetrack(path,{...settings,speeds:sim.limits});scene.add(rig.root)
      configureEnvironment(renderer,scene)
      damageModel=deformation(rig.body,car,sim)
      cabin=cockpit({...car,color:'#'+rig.finish[1].color.getHexString()},rig.body.userData.bonnet);cabinScene.environment=scene.environment;cabinScene.add(cabin.root)
      sim.eyeOffset=cabin.eyeOffset
      sim.seat=seat
      sim.wiperBlades=cabin.wiperBlades
      opponents=sim.rivals.map((rival,index)=>{
        const model=vehicle(car,['#ffaf17','#2672df','#c72a19','#dedfed','#39ad82'][index],true)
        rival.paintColor=model.finish[1].color.getHex()
        scene.add(model.root);model.damage=deformation(model.body,car);return model
      })
      particles=effects(scene,path,settings,rig,opponents)
      if(settings.wet)reflections=rainReflections(renderer,[rig,...opponents],path,settings.reflections)
      best=read(recordKey(),0);text('best',format(best));text('raceName',track.title)
      sim.onLap=(remaining,dt)=>{
        recordRaceLap(sim,remaining,dt,stepStartProgress)
        const personalBest=completeLapRecord(sim)&&sim.lastValid&&(!Number.isFinite(best)||best<=0||sim.last<best)
        if(personalBest){best=sim.last;save(recordKey(),best);text('best',format(best))}
        toast(lapFeedback(sim,personalBest),personalBest?3800:3000)
        if(sim.finished)pause(true)
      }
      view.clearViewOffset();lag=0;paused=false;disconnected=false;get('garage').hidden=true;get('hud').hidden=false;drawRace(0)
    }catch(error){console.error(error);garage();open('赛道载入失败','<p>请尝试降低渲染像素比或重新打开游戏。</p>')}
    finally{loading=false;get('go').disabled=false;get('loading').hidden=true}
  }))
}
function action(type){
  if(loading)return
  if(type==='lost'){
    if(sim&&!sim.finished){
      disconnected=true;pause()
    }
    return
  }
  if(photographing){if(type==='pause'||type==='mode')photoMode(false);return}
  if(adjusting&&(type==='pause'||type==='mode')){endAdjustment();return}
  if(type==='mode'&&paused){garage();return}
  if(type==='pause'&&sim?.finished){garage();start();return}
  if(type==='cam'&&!sim&&!dialog.open){inspect(!inspecting);return}
  if(type==='heat'){settings.heat=!settings.heat;dirty=true;store();return}
  if(type==='pause'){if(dialog.open&&!sim)return;if(!sim)start();else if(paused)resume();else pause();return}
  if(!sim&&!dialog.open){
    if(type==='prev'||type==='next')showCar(car.id+(type==='prev'?-1:1))
    if(type==='trackPrev'||type==='trackNext')showTrack(wrap(tracks.indexOf(track)+(type==='trackPrev'?-1:1),tracks.length))
    if(type==='mode'){settings.race=!settings.race;refresh()}
  }
  if(!sim||paused)return
  if(type==='reset'){
    clearTouchControls();keys.resetDriving();sound(null,false);sim.reset();sim.driverResetLap=sim.lap;particles?.reset(sim)
    scene.userData.resetTrackSignal?.(sim);displaySignal('');resetCamera()
    toast(sim.practiceTarget!=null&&sim.lap===1?'起步段已复位 · 第 2 圈开始整圈计时':'车辆复位 · 本圈无效')
  }
  if(type==='cam'){settings.cam=(settings.cam+1)%5;resetCamera();store();toast(['追尾视角','驾驶舱','高位视角','引擎盖视角','前保险杠视角'][settings.cam],1000)}
}
function inspect(enabled){
  inspecting=enabled;get('viewer').hidden=!enabled;get('garage').hidden=enabled;get('watermark').hidden=enabled
  preset('-0.94')
}
function selectWing(position){
  wingTarget=position
  for(const button of document.querySelectorAll('[data-trim]'))button.classList.toggle('active',+button.dataset.trim===position)
}
function preset(value){
  orbitPointers.clear()
  wingView=value==='wing';get('aeroModes').hidden=!wingView
  wingPosition=0;selectWing(0);rig.animate(0,0,false)
  orthographic=!wingView&&value!=='-0.94';zoom=1;dirty=true
  angle=wingView?-1.02:value==='top'?-Math.PI/2:+value;elevation=wingView?0.36:value==='top'?Math.PI/2-0.00001:orthographic?0:0.23
  for(const button of document.querySelectorAll('[data-angle]'))button.classList.toggle('active',button.dataset.angle===value)
}
function drawGarage(){
  if(!dirty)return
  dirty=false
  const width=Math.max(1,innerWidth),height=Math.max(1,innerHeight)
  const portrait=width<=height,aspect=width/height
  renderer.shadowMap.enabled=settings.quality>0.8
  studio.userData.mirror.visible=!orthographic&&settings.quality>0.8&&elevation<0.95
  if(wingView){
    studio.userData.mirror.visible=false
    const {flap,formulaWing}=rig.body.userData
    const pivot=(flap||formulaWing.hinge).getWorldPosition(new T.Vector3())
    pivot.x=formulaWing?0:-0.358;pivot.z-=0.045
    const radius=Math.max(1.13,1.31/aspect)*zoom*(formulaWing?1.35:1)
    view.clearViewOffset();view.fov=28;view.aspect=aspect;view.updateProjectionMatrix()
    view.position.set(Math.sin(angle)*Math.cos(elevation),Math.sin(elevation),-Math.cos(angle)*Math.cos(elevation)).multiplyScalar(radius).add(pivot)
    view.lookAt(pivot);renderer.render(studio,view);return
  }
  const middle=car.height*0.46
  if(inspecting&&orthographic){
    const top=elevation>1.54,side=Math.abs(Math.sin(angle))>0.5
    const size=Math.max((side?car.length:car.width)/(1.68*aspect),(top?car.width:car.height)/1.2)*zoom
    Object.assign(planView,{left:-size*aspect,right:size*aspect,top:size,bottom:-size});planView.updateProjectionMatrix()
    planView.position.set(Math.sin(angle)*10*Math.cos(elevation),middle+10*Math.sin(elevation),-Math.cos(angle)*10*Math.cos(elevation))
    planView.lookAt(0,middle,0);renderer.render(studio,planView);return
  }
  view.clearViewOffset();view.fov=28;view.aspect=aspect;view.updateProjectionMatrix()
  const distance=(inspecting?Math.max(car.length/(0.394*aspect),car.length*1.18):Math.max(car.length/(0.4986*aspect*(portrait?0.88:0.563)),car.length*0.81/(portrait?0.39:0.61)))*zoom
  view.position.set(Math.sin(angle)*distance*Math.cos(elevation),middle+distance*Math.sin(elevation),-Math.cos(angle)*distance*Math.cos(elevation));view.lookAt(0,middle,0)
  if(!inspecting)view.setViewOffset(width,height,portrait?0:-width*0.145,height*(portrait?0.04:0.118),width,height)
  renderer.render(studio,view)
}
const target=new T.Vector3()
const wheelNames=['左前','右前','左后','右后']
const brakeClasses=['','brakeWarm','brakeHot']
const brakeWarnings=['','制动开始热衰减','制动热衰减加重']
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
  if(assistedBraking(sim))return '辅助制动中'
  if(throttleLimited(sim))return sim.throttle?'辅助限油':'辅助收油'
  return '辅助已开'
}
function affectedWheels(corners){
  const front=corners[0]&&corners[1],rear=corners[2]&&corners[3]
  if(front&&rear)return '四轮'
  if(!front&&!rear){
    if(corners[0]&&corners[2])return '左侧两轮'
    if(corners[1]&&corners[3])return '右侧两轮'
  }
  const names=[]
  if(front)names.push('前轮')
  else if(corners[0]||corners[1])names.push(wheelNames[corners[0]?0:1])
  if(rear)names.push('后轮')
  else if(corners[2]||corners[3])names.push(wheelNames[corners[2]?2:3])
  return names.join('、')
}
function pressureWarning(alerts,corner){
  return alerts.find(alert=>(alert.word==='LOSS'||alert.word==='LEAK')&&alert.corners[corner])
}
function wheelReview(){
  if(!sim.wheels?.length)return
  const alerts=drivingAlerts(sim,false)
  const lowPressure=alerts.find(alert=>alert.word==='TP')
  const rim=alerts.find(alert=>alert.word==='RIM')
  const severeCorners=[]
  const details=document.createElement('details'),summary=document.createElement('summary')
  details.append(summary)
  let count=0
  for(const [corner,name] of wheelNames.entries()){
    const wheel=sim.wheels.find((wheel,index)=>{
      if(wheel.corner!=null)return wheel.corner===corner
      if(wheel.front==null||wheel.side==null)return index===corner
      return (wheel.front?0:2)+(wheel.side<0?0:1)===corner
    })
    if(!wheel)continue
    const pressure=pressureWarning(alerts,corner),level=brakeHeatLevel(sim,wheel.brakeTemp)
    const urgent=[],readings=[]
    const withPressure=reason=>Number.isFinite(wheel.pressureKPa)?`${reason} ${pressureBar(wheel)} bar`:reason
    if(pressure?.word==='LOSS')urgent.push(withPressure(wheel.leakRate>0?'失压且仍在漏气':'失压'))
    if(level){
      const efficiency=brakeCapacity(sim.setup.brakes,wheel)
      const remaining=efficiency>=.995?'<100':Math.round(efficiency*100)
      const faults=level===2?urgent:readings
      faults.push(`${brakeWarnings[level]} ${brakeTemperature(sim,wheel.brakeTemp)} °C　本轮制动效能 ${remaining}%`)
    }
    if(pressure?.word==='LEAK'){
      if(pressure.severe&&pressure.corners[corner]===pressure.tint)urgent.push(withPressure('漏气且胎压偏低'))
      else readings.push(withPressure('漏气'))
    }
    if(rim?.corners[corner]){
      if(rim.severe&&rim.corners[corner]===rim.tint)urgent.push('轮圈严重受损')
      else readings.push('轮圈受损')
    }
    if(lowPressure?.corners[corner])readings.push(withPressure('胎压监测提示低压'))
    const water=hydroLevel(sim,wheel)
    if(water)readings.push(`${water===2?'明显水滑':'水滑'}　湿地抓地力额外下降 ${hydroText(wheel)}`)
    if(!urgent.length&&!readings.length)continue
    if(urgent.length)severeCorners[corner]=true
    const row=document.createElement('p')
    row.textContent=name+'　'+urgent.concat(readings).join('　·　')
    details.append(row);count++
  }
  summary.textContent=`轮胎、轮圈与制动告警　${count} 个车轮`
  if(severeCorners.length)summary.textContent+=`　严重告警：${affectedWheels(severeCorners)}`
  if(!count)return
  if(settings.damage&&sim.damage?.total){
    const parts=[['front','车头'],['rear','车尾'],['left','左侧'],['right','右侧']]
      .filter(([field])=>sim.damage[field]>0)
      .map(([field,name])=>`${name} ${Math.round(sim.damage[field]*100)||'<1'}%`)
    if(parts.length){
      const body=document.createElement('p')
      body.textContent='车身分区损伤　'+parts.join('　·　')
      details.append(body)
    }
  }
  const legend=document.createElement('p')
  legend.textContent='胎压下划线表示低压，制动温度下划线表示热衰减，轮位「!」表示轮圈受损。「+N 项」表示还有 N 项告警，「严重 +N」只计算未显示的严重告警。同类同级告警合并计数，此处按车轮列出。'
  details.append(legend)
  return details
}
function telemetry(motion){
  const damage=settings.damage&&sim.damage
  const alerts=drivingAlerts(sim)
  const warnings=[],secondary=[]
  const issues=[]
  const addWarning=(list,corners,issue)=>{
    const wheels=affectedWheels(corners)
    if(!wheels)return
    list.push(wheels+issue)
    if(settings.heat)corners.forEach((active,corner)=>{
      if(!active)return
      issues[corner]??=[]
      issues[corner].push(issue)
    })
  }
  for(const {word,corners,severe,tint} of alerts){
    if(severe){
      const urgent=corners.map(color=>color===tint)
      if(word==='LOSS')addWarning(warnings,urgent,'失压')
      if(word==='LEAK')addWarning(warnings,urgent,'漏气且低压')
      if(word==='RIM')addWarning(warnings,urgent,'轮圈严重受损')
      if(word==='FADE')addWarning(warnings,urgent,'制动热衰减加重')
    }
    const mild=severe?corners.map(color=>color&&color!==tint):corners
    if(word==='LEAK')addWarning(secondary,mild,'漏气')
    if(word==='RIM')addWarning(secondary,mild,'轮圈受损')
    if(word==='FADE')addWarning(secondary,mild,'制动热衰减')
    if(word==='TP')addWarning(secondary,mild,'胎压偏低')
    if(word==='AQUA')addWarning(secondary,mild,'水滑')
  }
  const severeCount=warnings.length
  warnings.push(...secondary)
  const total=damage?.total?`车损 ${Math.ceil(damage.total*100)}%`:''
  const parts=total?[['front','前'],['rear','后'],['left','左'],['right','右']].filter(([field])=>damage[field]>0).map(([field,name])=>name+(Math.round(damage[field]*100)||'<1')).join('　'):''
  const body=[total,parts].filter(Boolean).join('　')
  const lines=warnings.slice(0,2)
  if(lines.length===2){
    if(total)lines[0]+='　'+total
    if(severeCount>2)lines[1]+=`　严重 +${severeCount-2}`
    else if(warnings.length>2)lines[1]+=`　+${warnings.length-2} 项`
  }else if(body)lines.push(body)
  text('damage',lines.join('\n'))
  const damagePanel=get('damage'),detail=[...warnings,body].filter(Boolean).join('\n')
  if(damagePanel.title!==detail)damagePanel.title=detail
  if(!damagePanel.hasAttribute('role'))damagePanel.setAttribute('role','note')
  const hiddenParts=warnings.length>=2&&parts?'车身分区损伤 '+parts:''
  const hiddenAlerts=warnings.length>2?'另有'+(warnings.length-2)+'项告警，'+warnings.slice(2).join('、')+'。暂停后可展开逐轮告警。':''
  const accessible=hiddenAlerts+hiddenParts
  if(accessible){
    if(damagePanel.getAttribute('aria-description')!==accessible)damagePanel.setAttribute('aria-description',accessible)
  }else if(damagePanel.hasAttribute('aria-description'))damagePanel.removeAttribute('aria-description')
  const heat=get('heat')
  const lowPressure=alerts.find(alert=>alert.word==='TP'),rim=alerts.find(alert=>alert.word==='RIM')
  const heatName='胎压与温度，包括胎温、制动温度'+(settings.wear?'与磨耗':'')
  const expanded=String(!!settings.heat)
  if(heat.getAttribute('aria-label')!==heatName)heat.setAttribute('aria-label',heatName)
  if(heat.getAttribute('aria-expanded')!==expanded)heat.setAttribute('aria-expanded',expanded)
  const heatHelp=settings.heat?'胎压下划线表示低压，制动温度下划线表示热衰减，轮位叹号表示轮圈受损。暂停后可按轮查看告警。':'展开后按轮查看数值。'
  const heatTitle=heatName+(touchScreen.matches?'':'　T')+'。'+heatHelp
  if(heat.title!==heatTitle)heat.title=heatTitle
  const readingsByWheel=[]
  if(settings.heat){
    if(!heat.children.length){
      heat.innerHTML='<span></span>'+wheelNames.map(name=>`<b>${name} <strong></strong><small>— / <em></em> </small></b>`).join('')
    }
    const heading='胎压 bar　·　胎温 / 刹车 °C'+(settings.wear?'　·　磨耗':'')
    if(heat.firstElementChild.textContent!==heading)heat.firstElementChild.textContent=heading
    sim.wheels.forEach((wheel,index)=>{
      const corner=wheel.corner??(wheel.front==null||wheel.side==null?index:(wheel.front?0:2)+(wheel.side<0?0:1))
      const node=heat.children[corner+1],delta=wheel.temperature-sim.setup.optimum
      const pressure=pressureBar(wheel)
      const readings=node.lastElementChild,brake=readings.firstElementChild
      const tyreTemp=Math.round(wheel.temperature),brakeText=brakeTemperature(sim,wheel.brakeTemp)
      const tyreText=`${tyreTemp} / `,wearText=settings.wear?`　${((wheel.wear??0)*100).toFixed(1)}%`:''
      const level=brakeHeatLevel(sim,wheel.brakeTemp)
      if(node.firstElementChild.textContent!==pressure)node.firstElementChild.textContent=pressure
      if(readings.firstChild.data!==tyreText)readings.firstChild.data=tyreText
      if(brake.textContent!==brakeText)brake.textContent=brakeText
      if(brake.className!==brakeClasses[level]){
        brake.className=brakeClasses[level]
        brake.title=brakeWarnings[level]
      }
      if(readings.lastChild.data!==wearText)readings.lastChild.data=wearText
      const fault=pressureWarning(alerts,corner)
      const low=lowPressure?.corners[corner]||fault?.word==='LEAK'&&fault.severe&&fault.corners[corner]===fault.tint
      const rimTint=rim?.corners[corner]
      const label=wheelNames[corner]+(rimTint?'!':' ')
      if(node.firstChild.data!==label)node.firstChild.data=label
      const title=issues[corner]?wheelNames[corner]+'　'+issues[corner].join('　·　'):''
      if(node.title!==title)node.title=title
      readingsByWheel[corner]=`${title||wheelNames[corner]}，胎压 ${pressure} bar，胎温 ${tyreTemp} °C，制动温度 ${brakeText} °C${wearText?'，磨耗'+wearText:''}`
      node.classList.toggle('leak',!!fault)
      const pressureStyle=node.firstElementChild.style
      if(low&&!pressureStyle.textDecoration)pressureStyle.textDecoration='underline #ffbe41'
      else if(!low&&pressureStyle.textDecoration)pressureStyle.textDecoration=''
      node.style.borderColor=delta>18?'#ff603c':delta< -10?'#66c6ff':'#50eba5'
    })
  }else text('heat',touchScreen.matches?'胎压与温度':'胎压与温度　T')
  const accessibleHeat=heatHelp+readingsByWheel.filter(Boolean).join('。')
  if(heat.getAttribute('aria-description')!==accessibleHeat)heat.setAttribute('aria-description',accessibleHeat)
  const station=wrap(sim.progress,track.length),marks=track.landmarks
  if(sim.finished||motion||sim.reverseCoast&&sim.speed<-.035){text('corner','');return}
  const next=marks?.find(mark=>mark.distance>station)??marks?.[0]
  const distance=next?wrap(next.distance-station,track.length):Infinity
  const approach=settings.race&&finalCornerApproach(sim,track)
  if(approach&&(approach.turn===next||approach.atFinish&&sim.progress+distance>=3*track.length)){
    const label=approach.apex?(approach.atFinish?'终点弯心':'末弯弯心'):'末弯入口'
    const direction=approach.turn.direction==='R'?'↱':'↰'
    text('corner',`${label}　${direction}　${approach.distance} m`)
    return
  }
  if(!next||settings.race&&sim.progress+distance>=3*track.length){
    const remaining=raceRunIn(sim,track)
    text('corner',Number.isFinite(remaining)?`终点　${Math.ceil(remaining)} m`:'')
    return
  }
  const arrow=next.direction==='R'?'↱　':next.direction==='L'?'↰　':''
  const point=sim.practiceTarget!=null&&practiceTargetInfo(sim,practiceGoal(sim,track.length))
  const prefix=point?.crossing?'跨线':''
  if(point?.exit&&point.remaining<=Math.ceil(distance)){
    text('corner',`${point.line||prefix+point.point}　${point.remaining} m`)
    return
  }
  const target=point&&!point.exit&&next.distance===point.station&&point.remaining===Math.ceil(distance)
  text('corner',`${target?prefix+'目标　':''}${next.turn?'T'+next.turn+'　':''}${next.name}　${arrow}${Math.ceil(distance)} m`)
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
function drawRace(elapsed){
  dirty=false
  const {path,index,x,y,z,yaw,speed,rev}=sim,point=sim.road??path.get(index),cam=[0,4,1,2,3][settings.cam]
  rig.root.visible=cam<3;rig.root.position.set(x,y+0.008,z);alignVehicle(rig,point,yaw,index,car)
  rig.body.rotation.x=sim.pitch;rig.body.rotation.z=sim.roll;rig.body.position.y=sim.heave
  rig.animate(sim.spin,sim.steer,sim.brake>0.08,sim.wheels,sim.trim,sim.airbrake,sim.speed,sim.rev,sim.clock,cabin.updateWipers(sim,cam===4),sim)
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
  const back=[6.85,10.5,-1.18,-car.length/2-0.1,-0.24][cam],high=[2.42,4.98,car.height*0.68+0.33,0.59,car.height*0.801][cam]
  const measured=cam===4&&settings.measured?measuredFov(settings.screenHeight,settings.eyeDistance):0
  view.fov=measured||((cam===1?59:64)+(reducedMotion?.matches?0:clamp(speed/82)*9));view.updateProjectionMatrix()
  const east=Math.sin(cameraYaw),south=-Math.cos(cameraYaw)
  if(cam>=2){
    leaveChase(sim);chaseBack=Infinity
    mountedCamera(view,rig.root,cam===4?null:rig.body,high,back,cam===4?null:particles,index,!!reducedMotion?.matches)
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
    const tilt=seat.tilt*Math.PI/180+(measured||reducedMotion?.matches?0:driverPitch(sim,rig.root.rotation.x,rig.root.rotation.z,view))
    view.translateX(cabin.eyeOffset)
    view.translateY(seat.lift/100);view.translateZ(seat.reach/100);view.rotateX(tilt)
    cabinView.position.set(0,seat.lift/100,seat.reach/100);cabinView.rotation.x=tilt
    cabinView.aspect=view.aspect;cabinView.fov=measured||cabin.fov(view.aspect,seat);cabinView.updateProjectionMatrix()
  }
  scene.userData.update?.(sim)
  displaySignal(sim.finished?'':sim.trackSignal||'')
  particles.update(sim,view,elapsed)
  positionSun(scene,x+east*15,y,z+south*15)
  if(cam===4)cabin.renderMirror?.(renderer,scene,view,rig.root,performance.now(),cabinView.position,cabinView,sim,paused||photographing)
  if(cam<3&&settings.quality>=2){
    probe??=paintProbe(renderer,rig,settings.quality,opponents)
    probe.update(scene,false,sim)
  }else if(settings.quality<2&&probe){probe.dispose();probe=null}
  if(reflections)reflections.render(scene,view,sim.clock,sim.progress,sim.speed,sim)
  else renderer.render(scene,view)
  const hideSpeed=cam===4&&sim.car.id!==12&&(!measured||measured>=60)
  document.querySelector('.speed').hidden=hideSpeed
  get('hud').classList.toggle('in-cabin',cam===4)
  if(cam===4){
    cabin.update(sim,opponents,paused||photographing)
    renderer.autoClear=false;renderer.clearDepth();renderer.render(cabinScene,cabinView);renderer.autoClear=true
  }
  const lapValid=sim.finished?sim.lastValid:sim.valid
  const lapStatus=lapValid===false?' 无效':sim.finished&&!completeLapRecord(sim)?' 圈速未记录':''
  const launching=sim.practiceTarget!=null&&sim.lap===1
  const timerLabel=get('timer').previousElementSibling
  const label=sim.finished?'末圈时间':launching?'起步段用时':'本圈时间'
  if(timerLabel.textContent!==label)timerLabel.textContent=label
  text('timer',lapClock())
  const rank=settings.race?position():null
  const standing=rank==null?'名次待确认':`P${rank}/${raceFieldSize(sim)}`
  text('lap',launching?'弯道练习':(settings.race?`${standing}　${sim.lap}/3`:`第 ${sim.lap} 圈`)+lapStatus)
  text('velocity',speedReading(sim))
  const gearLabel=indicatedGear(sim,car.cyl||sim.setup.gears.length>1?sim.gear:'D')
  const gear=get('gear')
  const progress=manualGear(sim)?gearProgress(sim):null
  text('gear',progress!==null&&gearLabel===`M${sim.gear}`?sim.gear:gearLabel)
  gear.classList.toggle('manual',progress!==null)
  if(progress!==null)gear.style.setProperty('--hold',progress*100+'%')
  const drs=sim.setup.gt3||sim.setup.formula&&sim.setup.active?drsLabels[drsStatus(sim)]:''
  const shift=shiftLabels[shiftCaption(sim)]
  const hint=pedalHint()
  const condition=shift||(settings.wet?'湿地':'干地')
  text('revs',`${Math.round(rev*car.rpm)} RPM　/　${condition}${hint?'　'+hint:''}${sim.setup.formula&&drs?'　'+drs:''}`)
  const energy=sim.energy
  const netKW=energy?netBatteryPower(sim):null
  const wing=sim.setup.gt3?`${sim.airbrake>0.1?'空气制动':drs||'下压力'}　${Math.round((sim.downforce||0)/9.81)} kgf`:''
  text('energy',energy?`${energy.type}　${chargeText(energy.soc,energy)}　${batteryTemperature(energy)}°C　${netKW<0?'回收 ':''}${powerText(netKW===null?null:Math.abs(netKW))}`:wing)
  const tach=get('tach').firstElementChild;tach.style.width=rev*100+'%';tach.style.background=rev>0.91?'#ff552b':'#4ee7ff'
  const brakeMeter=get('brake'),blend=brakeBlend(sim)
  brakeMeter.style.width=brakeRequest(sim)*49+'%'
  brakeMeter.classList.toggle('blended',blend!==null)
  if(blend!==null)brakeMeter.style.setProperty('--recovery',Math.round(blend*100)+'%')
  get('gas').style.width=driveRequest(sim)*49+'%'
  if(touchScreen.matches)syncTouchPedals()
  const heading=yaw-point.yaw
  const motion=sim.finished?'':reverseMotion(sim,heading)
  const conflict=touchConflictHint()
  if(!sim.started){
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
  }else if(sim.slopeBrake&&sim.speed===0&&sim.hillHold>0&&sim.handTravel<0.045&&!sim.throttle&&keys.has('TouchKeyS')&&!keys.has('TouchKeyW')){
    text('hint','坡上已刹停　·　要倒车请松开刹车再长按')
  }else text('hint',hideSpeed&&shift?`未换挡 · ${shift}`:'')
  telemetry(motion);drawMap(get('map'),track,true,sim)
  updateToast()
}
let last=performance.now(),stepStartProgress
function frame(now){
  const elapsed=paused?0:clamp((now-last)/1000,0,0.15);last=now
  if(graphicsLost||renderer.getContext().isContextLost()){requestAnimationFrame(frame);return}
  const availableSteps=sim&&!paused&&!loading&&!photographing?Math.floor((lag+elapsed+1e-10)*120):0
  const input=poll(action,sim?.car??car,availableSteps)
  if(paused&&dialog.open&&!adjusting){
    const shortcuts=get('pauseShortcuts')
    if(shortcuts){
      const hint=pauseHint(sim.finished)
      if(shortcuts.textContent!==hint){shortcuts.textContent=hint;shortcuts.hidden=!hint}
    }
  }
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
      if(lag+1e-10<1/120)previewPedals(sim,input)
      while(!paused&&lag+1e-10>=1/120){
        stepStartProgress=sim.progress
        rememberPedals(sim,input,1/120)
        sim.tick(1/120,input)
        if(settings.race&&!sim.finished)recordRaceLeader(sim,stepStartProgress,1/120)
        if(lag+1e-10>=2/120)sampleRoadFeedback(sim,lag-1/120)
        if(!settings.race&&sim.started){
          const split=recordTimeSplit(sim,input.brake)
          if(split)announceSplit(split)
        }
        keys.consumeHandbrake(input,sim.lastPaddle)
        sim.path.deposit?.(sim);lag=Math.max(0,lag-1/120)
      }
      drawRace(elapsed)
      if(!paused){feedback(sim);sound(sim,settings.sound&&sim.started)}
    }
  }
  requestAnimationFrame(frame)
}
function graphicsRecovery(){
  const notice=get('graphicsNotice').content.firstElementChild
  notice.oncancel=event=>event.preventDefault()
  notice.querySelector('#reload').onclick=()=>location.reload()
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    graphicsLost=true;keys.clear();orbitPointers.clear();lag=0
    if(sim&&!paused)pause()
    document.body.append(notice);notice.showModal()
    releaseContextResources(renderer,studio,scene,cabinScene)
  })
  canvas.addEventListener('webglcontextrestored',()=>requestAnimationFrame(()=>{
    if(renderer.getContext().isContextLost())return
    configureShowroomMirror(renderer,studio)
    configureEnvironment(renderer,studio)
    configureEnvironment(renderer,scene)
    if(scene)cabinScene.environment=scene.environment
    graphicsLost=false;dirty=true;last=performance.now()
    probe?.dispose();probe=null
    resize()
    if(photographing){
      probe=paintProbe(renderer,rig,2,opponents);probe.update(scene,true,sim)
      drawPhoto()
    }else if(sim)drawRace(0)
    notice.close();notice.remove()
  }))
}
function bindOrbitControls(){
  const available=()=>!loading&&!graphicsLost&&!dialog.open&&(!sim||photographing)
  const setZoom=value=>{zoom=clamp(value,inspecting?0.4:0.6,1.65);dirty=true}
  canvas.onpointerdown=event=>{
    if(!available()||orbitPointers.size>=2)return
    const first=orbitPointers.values().next().value
    if(first&&(first.type!=='touch'||event.pointerType!=='touch'))return
    canvas.setPointerCapture(event.pointerId)
    orbitPointers.set(event.pointerId,{type:event.pointerType,x:event.clientX,y:event.clientY})
  }
  canvas.onpointermove=event=>{
    const current=orbitPointers.get(event.pointerId)
    if(!current)return
    if(!available()){orbitPointers.clear();return}
    if(orbitPointers.size===2){
      const [first,second]=orbitPointers.values()
      const other=current===first?second:first
      const before=Math.hypot(current.x-other.x,current.y-other.y)
      const after=Math.hypot(event.clientX-other.x,event.clientY-other.y)
      if(before>=8&&after>=8)setZoom(zoom*before/after)
    }else{
      orthographic=false
      angle+=(event.clientX-current.x)*0.009
      elevation=clamp(elevation+(event.clientY-current.y)*0.005,0.04,1.54)
      dirty=true
    }
    current.x=event.clientX;current.y=event.clientY
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=event=>orbitPointers.delete(event.pointerId)
  canvas.onwheel=event=>{if(available()&&!event.ctrlKey)setZoom(zoom+event.deltaY*0.001)}
}
function events(){
  click('photoExit',()=>photoMode(false))
  get('photoLens').onchange=()=>{dirty=true}
  click('photoSave',()=>{
    drawPhoto()
    canvas.toBlob(blob=>{
      if(!blob)return
      const anchor=document.createElement('a');anchor.href=URL.createObjectURL(blob);anchor.download=`APEX-${track.id}-${car.id}-${Date.now()}.png`;anchor.click()
      setTimeout(()=>URL.revokeObjectURL(anchor.href),2000)
    })
  })
  click('inspect',()=>inspect(true));click('leave',()=>inspect(false));click('heat',()=>action('heat'))
  for(const button of document.querySelectorAll('[data-angle]'))button.onclick=()=>preset(button.dataset.angle)
  for(const button of document.querySelectorAll('[data-trim]'))button.onclick=()=>selectWing(+button.dataset.trim)
  click('closer',()=>{zoom=Math.max(0.4,zoom/1.2);dirty=true});click('further',()=>{zoom=Math.min(1.65,zoom*1.2);dirty=true})
  click('pickCar',()=>picker(true));click('pickTrack',()=>picker(false));click('mode',()=>{settings.race=!settings.race;refresh()});click('conditions',options)
  click('go',start);click('prev',()=>showCar(car.id-1));click('next',()=>showCar(car.id+1));click('close',()=>dialog.close())
  click('control',()=>{open('手柄设置','');padSettings()});click('mute',()=>{settings.sound=!settings.sound;refresh()})
  click('full',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())
  click('pause',()=>action('pause'));click('camera',()=>action('cam'));click('reset',()=>action('reset'))
  click('about',()=>open('操作与数据说明',`<b>键盘与手柄</b><p>方向键或 WASD 驾驶，按住刹车倒车。空格手刹，C 切换镜头，R 复位，T 查看胎耗和温度，Esc 暂停。暂停菜单可进入绕车拍照。</p><p>${padInstructions()}</p>
    ${touchScreen.matches?'<b>触屏驾驶</b><p>左右手可同时按住方向和踏板，滑到相邻按键即可切换。停稳后长按刹车倒车，滑到制动键可停车，继续按住即可前进。暂停或复位后请重新按键。</p>':''}
    <p>多挡车型按 E 升挡、Q 降挡，也可在手柄设置中绑定拨片。换挡成功后保持手动控制 2.5 秒，期间仍有转速保护。</p>
    <b>驾驶仪表</b><p>车速下方的左右两条分别表示制动和驱动请求。开启辅助制动后，仪表会提示何时限油或介入制动。按 T 展开四轮数据，刹车温度出现黄色单线表示开始热衰减，红底双线表示衰减加重。</p>
    <p>支持 DRS 的车型满足条件时会自动开启减阻。手柄绑定“按住 DRS”后，看到“DRS 就绪”时按住对应键即可开启，松开即关闭。</p>
    <b>成绩规则</b><p>起步开始计时。复位或超出路面 1.3 米会使本圈失效，下一圈恢复。三圈竞速按冲线名次结算，参考线红色段提示制动。最佳成绩保存在本浏览器。</p>
    <b>计时挑战</b><p>赛道按里程等分为三段，以本场分段齐全的最快有效圈为参考。倒车、掉头或四轮驶出赛道会中断本圈分段对比，整圈成绩按成绩规则判定。暂停后可查看分段用时和差距。</p>
    <b>弯道练习</b><p>从目标前约 180 米起步，首次通过起点后才记录完整圈速。暂停后可再练同一个弯。连续完成有出弯记录的练习时，可与本次打开游戏后同车、同弯、相同驾驶条件的上次表现对比。</p>
    <b>竞速小地图</b><p>蓝色箭头代表你，周围的短弧指示近车方位。蓝旗时，蓝边标出从后方接近的快车。黄旗或慢行警示期间，黄边标出赛道上停住或缓慢移动的车辆。</p><p>橙色实点表示同圈争位的对手。接近套圈或已套圈时，紫色上三角表示对手领先，浅蓝下三角表示对手落后。灰色空心环表示对手已冲线。暂停排名表会标明具体圈差。</p>
    <b>建模依据</b><p>${cars.filter(item=>hasSpecialBody(item.id)).length} 台车采用专属曲面，其余按类别共用车身。尺寸为建模输入，三角面数只表示网格密度。蒙扎按 5,793 米圈长和若干公开弯道半径设计。车身与赛道均未经实测点云校准。</p>
    <p>拉古纳塞卡与沃特金斯格伦地面高程来自 USGS 3DEP。地图数据 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" style="color:inherit">© OpenStreetMap contributors</a>，衍生数据按 ODbL 随源码开放。</p>
    <b>驾驶模型</b><p>每秒计算 120 次四轮接地力。路面积胶在干地提高抓地力，湿地会变滑。GT3 RS 尾翼自动减阻或辅助重刹。碰撞可能导致变形、动力与抓地力下降。动力、摩擦和声音未经实车标定。</p><p>使用 Three.js 渲染，许可随单文件内嵌。湿地反射采用屏幕空间光线追踪，精细档通过简化几何求交补充部分画面外的车辆倒影。未使用全场景硬件光追。</p>`))
  dialog.oncancel=event=>{if(sim){event.preventDefault();if(adjusting)endAdjustment();else resume()}}
  bindOrbitControls()
  bindTouchControls()
  window.addEventListener('keydown',event=>{
    if((event.code==='Escape'||event.code==='KeyP')&&keys.pauseChangedThisFrame()){event.preventDefault();return}
    if(event.repeat&&(event.code==='Escape'||event.code==='Enter')){event.preventDefault();return}
    if(dialog.open||loading||graphicsLost)return
    const code=event.code
    if(photographing){if(code==='Escape'){event.preventDefault();photoMode(false)}return}
    if(inspecting&&code==='Escape'){inspect(false);return}
    if(sim||code.startsWith('Arrow'))event.preventDefault()
    if(event.repeat)return
    if(!sim){if(code==='ArrowLeft')showCar(car.id-1);if(code==='ArrowRight')showCar(car.id+1);if(code==='Enter'&&event.target===document.body)start();return}
    if(!keys.acceptsDrivingEvent(event.timeStamp))return
    if(code==='KeyT')action('heat')
    keys.add(code,undefined,event.timeStamp)
    if(code==='Escape'||code==='KeyP')action('pause');if(code==='KeyR')action('reset');if(code==='KeyC')action('cam')
  })
  window.addEventListener('keyup',event=>keys.delete(event.code,false,undefined,event.timeStamp))
  const pauseDriving=()=>{orbitPointers.clear();keys.clear();if(sim)pause()}
  window.addEventListener('blur',pauseDriving)
  window.addEventListener('pagehide',pauseDriving)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseDriving()})
  window.addEventListener('resize',resize)
}
async function init(){
  get('loading').lastElementChild.id='loadingText'
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
  configureShowroomMirror(renderer,studio)
  configureEnvironment(renderer,studio)
  graphicsRecovery()
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.09
  renderer.shadowMap.type=T.PCFSoftShadowMap
  await document.fonts.ready;showCar(car.id);showTrack(tracks.indexOf(track));refresh();events();drawGarage();get('loading').hidden=true;requestAnimationFrame(frame)
}
init().catch(error=>{console.error(error);text('loadingText','载入失败。请使用支持 WebGL 2 的 Chrome 或 Edge，并开启硬件加速。')})
