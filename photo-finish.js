import {ACESFilmicToneMapping,AgXToneMapping,Matrix4,NeutralToneMapping,Raycaster,Vector2,Vector3} from 'three'
import {createPhotoPipeline} from './photo-pipeline.js'
import {photoTraceStatus} from './ray-photo.js'

const mapping={aces:ACESFilmicToneMapping,agx:AgXToneMapping,neutral:NeutralToneMapping}
const defaults={tone:'aces',ev:0,grain:0,bloom:0,threshold:1.1,radius:1,aperture:0,focus:0,ssaa:1,vignette:0,warmth:0}
const profiles={
  original:defaults,
  clean:{...defaults,tone:'neutral',ev:.2,bloom:.13,threshold:1.15,ssaa:2},
  film:{...defaults,tone:'agx',ev:.35,grain:.24,bloom:.23,threshold:.94,radius:1.25,aperture:2.8,warmth:.18,vignette:.25},
  dusk:{...defaults,tone:'aces',ev:-.35,grain:.12,bloom:.42,threshold:.8,radius:1.6,warmth:-.2,vignette:.38},
  portrait:{...defaults,tone:'neutral',ev:.15,bloom:.12,aperture:1.4,ssaa:2,vignette:.15}
}
const options={...defaults}
let enabled=false,comparing=false,panel,trigger,status,refresh=()=>{},pipeline=null,failed=false
let point=null,picking=false,focusButton,focusMarker,view=null,settleTimer=0,interactiveUntil=0
let meter,scope,readout,meterChoice='off',focusGuide,scopePainter,sampleChart,chartContext
const bins=[new Uint32Array(128),new Uint32Array(128),new Uint32Array(128)]
const channels=['#fa8885','#73e3af','#84aaff']
function measureFrame(canvas,draft=false){
  if(!meter||panel.hidden||!enabled||meterChoice==='off'||draft||picking||!chartContext||!scopePainter)return
  // Read a small display-referred copy immediately after presentation. The
  // main canvas need not preserve its drawing buffer across animation frames.
  try{
    const width=256,height=Math.max(48,Math.min(256,Math.round(width*canvas.height/canvas.width)))
    if(sampleChart.width!==width||sampleChart.height!==height){sampleChart.width=width;sampleChart.height=height}
    chartContext.drawImage(canvas,0,0,width,height)
    const data=chartContext.getImageData(0,0,width,height).data
    let black=0,white=0,average=0,max=1
    for(const array of bins)array.fill(0)
    for(let i=0;i<data.length;i+=4){
      const r=data[i],g=data[i+1],b=data[i+2]
      const y=.2126*r+.7152*g+.0722*b
      if(y<=5)black++
      if(Math.max(r,g,b)>=252)white++
      average+=y
      if(meterChoice==='rgb')max=Math.max(max,++bins[0][r>>1],++bins[1][g>>1],++bins[2][b>>1])
      else max=Math.max(max,++bins[0][Math.min(127,Math.floor(y/2))])
    }
    const count=width*height,ctx=scopePainter
    ctx.clearRect(0,0,scope.width,scope.height)
    ctx.fillStyle='#0a1424'
    ctx.fillRect(0,0,scope.width,scope.height)
    ctx.fillStyle='#344359'
    for(let i=1;i<4;i++)ctx.fillRect(i*scope.width/4,0,1,scope.height)
    ctx.save()
    ctx.globalCompositeOperation='lighter'
    for(let channel=0;channel<(meterChoice==='rgb'?3:1);channel++){
      ctx.fillStyle=meterChoice==='rgb'?channels[channel]:'#bcd5ff'
      ctx.globalAlpha=meterChoice==='rgb'?.62:.92
      for(let i=0;i<128;i++){
        const h=Math.sqrt(bins[channel][i]/max)*(scope.height-4)
        ctx.fillRect(4*i,scope.height-h,4,h)
      }
    }
    ctx.restore()
    const pct=value=>(100*value/count).toFixed(1)+'%'
    const result='暗部 '+pct(black)+' · 平均亮度 '+Math.round(100*average/(count*255))+'% · 近饱和 '+pct(white)
    readout.textContent=result
    scope.setAttribute('aria-label',(meterChoice==='rgb'?'RGB':'亮度')+'直方图。'+result)
  }catch{
    readout.textContent='设备无法读取亮度，照片仍可按原方式保存。'
  }
}
const sampleRay=new Raycaster(),pointer=new Vector2(),worldPoint=new Vector3()
const lastView=new Matrix4(),lastProjection=new Matrix4(),lastBody=new Matrix4()
let lastFrame=null,sceneDirty=true
const samplingControls=['aperture','focus','ssaa']
const number=(value,digits=2)=>Number(value).toFixed(digits).replace(/\.?0+$/,'')||'0'
const ranges=[
  ['ev','曝光补偿',-3,3,.05,v=>(v>0?'+':'')+number(v)+' EV'],
  ['warmth','冷暖',-1,1,.01,v=>(v>0?'+':'')+Math.round(v*100)],
  ['bloom','辉光',0,1.5,.01,v=>Math.round(v*100)+'%'],
  ['threshold','高光阈值',.3,3,.05,v=>number(v)],
  ['radius','辉光半径',.5,3,.05,v=>number(v)+'×'],
  ['grain','胶片颗粒',0,1,.01,v=>Math.round(v*100)+'%'],
  ['vignette','暗角',0,1,.01,v=>Math.round(v*100)+'%'],
  ['focus','焦平面偏移',-10,10,.05,v=>(v>0?'+':'')+number(v)+' m']
]
const choices=[
  ['tone','色调映射',[['aces','ACES Filmic'],['agx','AgX'],['neutral','Neutral']]],
  ['aperture','镜头光圈',[[0,'全景深'],[1,'f/1.0'],[1.4,'f/1.4'],[2,'f/2'],[2.8,'f/2.8'],[4,'f/4'],[5.6,'f/5.6'],[8,'f/8']]],
  ['ssaa','超采样',[[1,'关'],[2,'2× SSAA'],[4,'4× SSAA'],[8,'8× SSAA']]]
]
function element(tag,className,text){
  const node=document.createElement(tag)
  if(className)node.className=className
  if(text)node.textContent=text
  return node
}
function setPanel(open){
  if(!panel)return
  if(!open){armFocus(false);if(focusMarker)focusMarker.hidden=true}
  panel.hidden=!open
  trigger.setAttribute('aria-expanded',String(open))
  if(open)panel.querySelector('select')?.focus({preventScroll:true})
  else if(panel.contains(document.activeElement))trigger.focus({preventScroll:true})
}
function release(){
  const previous=pipeline
  pipeline=null
  lastFrame=null
  sceneDirty=true
  if(picking)armFocus(false)
  if(focusMarker)focusMarker.hidden=true
  failed=false
  clearTimeout(settleTimer)
  interactiveUntil=0
  view=null
  if(previous)previous.dispose()
}
function armFocus(value){
  picking=value
  if(focusButton){
    focusButton.setAttribute('aria-pressed',String(value))
    focusButton.textContent=value?'取消选点':'点车身对焦'
  }
  if(view?.canvas)view.canvas.style.cursor=value?'crosshair':view.cursor
  if(panel)panel.classList.toggle('pf-picking',value)
  if(focusGuide){
    focusGuide.hidden=!value
    if(value)focusGuide.textContent='点选车身对焦 · 取消选点'
  }
  if(value&&status)status.textContent='点选车身、车轮或尾翼，对焦点会跟随构图。'
}
function pickFocus(event){
  if(!enabled||!picking||!view||event.target!==view.canvas||event.button!==0||!event.isPrimary)return
  event.preventDefault()
  event.stopImmediatePropagation()
  const {canvas,camera,root}=view,rect=canvas.getBoundingClientRect()
  pointer.set((event.clientX-rect.left)*2/rect.width-1,1-(event.clientY-rect.top)*2/rect.height)
  camera.updateMatrixWorld(true)
  root.updateWorldMatrix(true,true)
  sampleRay.setFromCamera(pointer,camera)
  const parts=[]
  root.traverseVisible(object=>{
    if(!object.isMesh||object.name==='wheel-contact'||object.name==='underbody-occlusion')return
    const materials=Array.isArray(object.material)?object.material:[object.material]
    if(materials.some(m=>m?.visible&&(!m.transparent||m.opacity>.08)))parts.push(object)
  })
  const hit=sampleRay.intersectObjects(parts,false)[0]
  if(!hit){
    status.textContent='这里没有选中车辆，请重新点选车身表面。'
    focusGuide.textContent='请点选车身表面 · 取消选点'
    return
  }
  point=root.worldToLocal(hit.point.clone())
  options.focus=0
  if(!options.aperture)options.aperture=2
  armFocus(false)
  change()
}
function updateFocus(frame){
  const {renderer,camera,center,rig}=frame
  const canvas=renderer.domElement
  if(view?.canvas!==canvas)view={canvas,camera,root:rig.root,cursor:canvas.style.cursor}
  else{view.camera=camera;view.root=rig.root}
  const centerDepth=camera.position.distanceTo(center)
  let depth=centerDepth
  if(focusMarker)focusMarker.hidden=true
  if(point&&options.aperture){
    camera.updateMatrixWorld(true)
    worldPoint.copy(point).applyMatrix4(rig.root.matrixWorld)
    depth=-worldPoint.clone().applyMatrix4(camera.matrixWorldInverse).z
    if(focusMarker&&!panel.hidden&&!comparing&&depth>camera.near){
      const rect=canvas.getBoundingClientRect()
      worldPoint.project(camera)
      if(Math.abs(worldPoint.x)<1&&Math.abs(worldPoint.y)<1){
        focusMarker.style.left=rect.left+(worldPoint.x+1)*rect.width/2+'px'
        focusMarker.style.top=rect.top+(1-worldPoint.y)*rect.height/2+'px'
        focusMarker.hidden=false
      }
    }
  }
  return Math.max(.15,Math.min(camera.far-.01,depth+options.focus))
}
function adjusting(){
  if(!enabled||!(options.aperture||options.ssaa>1))return
  interactiveUntil=performance.now()+150
  clearTimeout(settleTimer)
  settleTimer=setTimeout(()=>{interactiveUntil=0;if(enabled)refresh()},165)
}
function updateControls(){
  if(!panel)return
  for(const input of panel.querySelectorAll('[data-pf]')){
    const id=input.dataset.pf
    input.value=String(options[id])
    input.disabled=(id==='threshold'||id==='radius')&&!options.bloom||id==='focus'&&!options.aperture
    if(input.type==='range'){
      const format=ranges.find(row=>row[0]===id)[5]
      const value=format(options[id])
      input.parentElement.querySelector('output').value=value
      input.setAttribute('aria-valuetext',value)
    }
  }
  const compare=panel.querySelector('[data-compare]')
  compare.setAttribute('aria-pressed',String(comparing))
  compare.textContent=comparing?'返回调色':'查看原图'
  trigger.textContent=comparing?'原图对比':changed()?'后期 · 已调':'摄影后期'
  const selected=!point&&Object.entries(profiles).find(([,profile])=>Object.keys(defaults).every(key=>options[key]===profile[key]))
  panel.querySelector('[data-profile]').value=selected?.[0]??'custom'
}
function change(resample=true){
  if(resample)sceneDirty=true
  comparing=false
  failed=false
  updateControls()
  refresh()
}
function setProfile(profile){
  const resample=!!point||samplingControls.some(id=>options[id]!==profile[id])
  point=null
  armFocus(false)
  Object.assign(options,profile)
  change(resample)
}
function changed(){
  return options.tone!==defaults.tone||!!(options.ev||options.grain||options.warmth||options.vignette||options.bloom||options.aperture||options.ssaa>1)
}
function bind(invalidate){
  refresh=invalidate
  if(panel)return
  const bar=document.getElementById('photo')
  if(!bar)return
  const style=element('style')
  style.textContent=[
    '#photoFinishToggle{flex:0 0 auto;white-space:nowrap}',
    '#photoFinishToggle[aria-expanded=true]{background:#2456fa;color:white}',
    '#photoFinish.pf-picking{visibility:hidden!important}',
    '#photoFocusGuide{position:fixed;z-index:10;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:#152c50ef;border:1px solid #9fbaff;border-radius:7px;color:#fff;font:600 14px/1.45 system-ui;padding:9px 16px;white-space:nowrap;cursor:pointer}',
    '#photoFocusGuide[hidden],#photoFinish .pf-meter[hidden]{display:none!important}',
    '#photoFinish .pf-meter canvas{width:100%;height:70px;position:static;display:block;pointer-events:none;border-radius:4px;margin-top:6px}',
    '#photoFocusPoint{position:fixed;pointer-events:none;transform:translate(-50%,-50%);border:2px solid white;outline:2px solid #2550d4;box-shadow:0 0 0 4px #0004;border-radius:50%;width:24px;height:24px;z-index:5}',
    '#photoFocusPoint[hidden]{display:none!important}',
    '#photoFinish{position:fixed;top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));z-index:8;width:min(340px,calc(100vw - 24px));max-height:calc(100dvh - var(--pf-bottom,134px) - 24px);background:rgba(14,25,44,.95);border:1px solid #ffffff24;border-radius:12px;padding:13px 15px;color:#fff;box-shadow:0 16px 40px #06101f38;overflow:auto;overscroll-behavior:contain;font:500 13px/1.45 system-ui,sans-serif;text-align:left;letter-spacing:normal;touch-action:pan-y;color-scheme:dark}',
    '#photoFinish[hidden],#photoFinishToggle[hidden]{display:none!important}',
    '#photoFinish *{box-sizing:border-box}',
    '#photoFinish .pf-head,#photoFinish .pf-foot{display:flex;align-items:center;gap:7px;justify-content:space-between}',
    '#photoFinish .pf-head strong{font-size:16px;letter-spacing:1px}',
    '#photoFinish .pf-row{display:grid;grid-template-columns:78px minmax(60px,1fr) 65px;gap:5px;align-items:center;min-height:35px;line-height:1.25}',
    '#photoFinish .pf-row:has(:disabled){color:#9aaabe}',
    '#photoFinish .pf-row select{grid-column:2/4;width:100%}',
    '#photoFinish select,#photoFinish button{font:600 13px/1.35 system-ui,sans-serif;min-height:34px;padding:5px 9px;border:1px solid #526680;border-radius:6px;background:#263958;color:#fff;cursor:pointer;white-space:nowrap;transform:none}',
    '#photoFinish button:hover,#photoFinish button[aria-pressed=true]{background:#2456fa}',
    '#photoFinish button:focus-visible,#photoFinish select:focus-visible,#photoFinish input:focus-visible{outline:2px solid #9cc1ff;outline-offset:2px}',
    '#photoFinish input[type=range]{width:100%;height:26px;min-width:0;padding:0;accent-color:#729cff;cursor:pointer;margin:0;touch-action:none}',
    '#photoFinish output{font-size:12px;font-variant-numeric:tabular-nums;text-align:right;color:#daebff}',
    '#photoFinish .pf-block{border-top:1px solid #ffffff26;padding:6px 0;margin-top:6px}',
    '#photoFinish .pf-note{color:#c3d4eb;font-size:12px;line-height:1.45;margin:6px 0;overflow-wrap:anywhere}',
    '#photoFinish .pf-foot button{flex:1 1 0}',
    '@media(max-height:520px){#photoFinish{top:6px;width:min(319px,85vw);padding:9px 12px;max-height:calc(100dvh - var(--pf-bottom,94px) - 12px)}#photoFinish .pf-row{min-height:32px}}'
  ].join('\n')
  document.head.append(style)
  trigger=element('button','','摄影后期')
  trigger.type='button'
  trigger.id='photoFinishToggle'
  trigger.setAttribute('aria-expanded','false')
  trigger.setAttribute('aria-controls','photoFinish')
  const save=document.getElementById('photoSave')
  if(save?.parentElement===bar)save.before(trigger)
  else bar.append(trigger)
  panel=element('section')
  panel.id='photoFinish'
  panel.hidden=true
  panel.setAttribute('aria-label','摄影后期')
  const makeButton=(text,action)=>{
    const button=element('button','',text)
    button.type='button'
    button.addEventListener('click',action)
    return button
  }
  const head=element('div','pf-head')
  head.append(element('strong','','摄影后期'),makeButton('收起 ×',()=>setPanel(false)))
  panel.append(head)
  const selectField=(name,items)=>{
    const label=element('label','pf-row',name)
    const field=element('select')
    for(const [value,text] of items)field.add(new Option(text,String(value)))
    label.append(field)
    return {label,field}
  }
  const profile=selectField('预设',[['original','原始画面'],['clean','清晰实拍'],['film','暖调胶片'],['dusk','冷调暮色'],['portrait','浅景深'],['custom','自定义']])
  profile.field.dataset.profile=''
  profile.field.lastElementChild.disabled=true
  profile.field.onchange=()=>setProfile(profiles[profile.field.value])
  panel.append(profile.label)
  function block(ids){
    const section=element('div','pf-block')
    for(const id of ids){
      const choice=choices.find(row=>row[0]===id)
      let field,label
      if(choice){
        ;({field,label}=selectField(choice[1],choice[2]))
      }else{
        const [,title,min,max,step]=ranges.find(row=>row[0]===id)
        field=element('input')
        Object.assign(field,{type:'range',min,max,step})
        label=element('label','pf-row',title)
        label.append(field,element('output'))
      }
      field.dataset.pf=id
      field.addEventListener(choice?'change':'input',()=>{
        options[id]=id==='tone'?field.value:Number(field.value)
        if(id==='focus')adjusting()
        if(id==='aperture'&&!options.aperture){armFocus(false);point=null;options.focus=0}
        change(samplingControls.includes(id))
      })
      section.append(label)
    }
    panel.append(section)
  }
  block(['tone','ev','warmth'])
  block(['bloom','threshold','radius','grain','vignette'])
  block(['aperture','focus','ssaa'])
  const focusTools=element('div','pf-foot')
  focusButton=makeButton('点车身对焦',()=>armFocus(!picking))
  focusButton.setAttribute('aria-pressed','false')
  focusTools.append(focusButton,makeButton('对焦车心',()=>{armFocus(false);point=null;options.focus=0;change()}))
  focusMarker=element('div')
  focusMarker.id='photoFocusPoint'
  focusMarker.hidden=true
  focusMarker.setAttribute('aria-hidden','true')
  document.body.append(focusMarker)
  focusGuide=makeButton('点选车身对焦 · 取消选点',()=>armFocus(false))
  focusGuide.id='photoFocusGuide'
  focusGuide.hidden=true
  document.body.append(focusGuide)
  window.addEventListener('pointerdown',pickFocus,true)
  window.addEventListener('keydown',event=>{
    if(!picking||event.key!=='Escape')return
    event.preventDefault()
    event.stopImmediatePropagation()
    armFocus(false)
    focusButton.focus({preventScroll:true})
  },true)
  status=element('div','pf-note')
  status.setAttribute('role','status')
  const foot=element('div','pf-foot')
  const compare=makeButton('查看原图',()=>{comparing=!comparing;updateControls();refresh()})
  compare.dataset.compare=''
  foot.append(compare,makeButton('复位',()=>setProfile(defaults)),makeButton('保存 PNG',()=>save?.click()))
  const meterType=selectField('直方图',[['off','关闭'],['luma','亮度'],['rgb','RGB 三通道']])
  meter=element('div','pf-meter')
  meter.hidden=true
  scope=element('canvas')
  scope.width=512;scope.height=128
  scope.setAttribute('role','img')
  scopePainter=scope.getContext('2d')
  sampleChart=element('canvas')
  chartContext=sampleChart.getContext('2d',{willReadFrequently:true})
  readout=element('div','pf-note')
  meter.append(scope,readout)
  meterType.field.onchange=()=>{
    meterChoice=meterType.field.value
    meter.hidden=meterChoice==='off'
    refresh()
  }
  panel.append(focusTools,meterType.label,meter,status,foot)
  document.body.append(panel)
  const fit=()=>{
    if(!enabled)return
    const rect=bar.getBoundingClientRect()
    panel.style.setProperty('--pf-bottom',Math.max(0,Math.ceil(innerHeight-rect.top))+'px')
    const hide=bar.hidden||bar.inert||bar.style.visibility==='hidden'
    for(const item of [panel,focusMarker,focusGuide]){
      if(hide)item.style.visibility='hidden'
      else item.style.removeProperty('visibility')
    }
  }
  new MutationObserver(fit).observe(bar,{attributes:true,attributeFilter:['hidden','inert','style']})
  if(typeof ResizeObserver==='function')new ResizeObserver(fit).observe(bar)
  window.addEventListener('resize',fit)
  window.addEventListener('pagehide',release)
  trigger.onclick=()=>{fit();setPanel(panel.hidden);refresh()}
  for(const type of ['keydown','keyup'])panel.addEventListener(type,event=>{
    if(type==='keydown'&&event.key==='Escape'){event.preventDefault();setPanel(false)}
    else if(type==='keydown'&&event.code==='KeyF'&&!event.repeat)save?.click()
    event.stopPropagation()
  })
  panel.addEventListener('wheel',event=>event.stopPropagation(),{passive:true})
  updateControls()
}

function active(value){
  enabled=value
  comparing=false
  failed=false
  sceneDirty=true
  if(!value){setPanel(false);release();point=null;if(focusMarker)focusMarker.hidden=true}
  updateControls()
}

function render(frame){
  const focus=enabled?updateFocus(frame):0
  if(!enabled||comparing||!changed()||failed){
    if(!changed()&&pipeline){release();if(enabled)updateFocus(frame)}
    if(status&&!failed)status.textContent=comparing?'正在查看原图，保存也会使用原图。':'使用原始画面。调节后按 F 或点保存 PNG。'
    frame.draw()
    measureFrame(frame.renderer.domElement)
    return
  }
  const {renderer,camera,scene,rig,reflections}=frame
  try{
    if(pipeline?.renderer!==renderer){
      if(pipeline){release();updateFocus(frame)}
      pipeline=createPhotoPipeline(renderer)
    }
    camera.updateWorldMatrix(true,false)
    rig.root.updateWorldMatrix(true,false)
    if(lastFrame&&(!camera.matrixWorld.equals(lastView)||!camera.projectionMatrix.equals(lastProjection))){
      sceneDirty=true
      adjusting()
    }
    // A stationary camera can receive another reflection pass or a detailed
    // replacement body. Both change the source pixels under the same grade.
    const trace=photoTraceStatus(),children=rig.body?.children.length
    const capture=document.getElementById('photoSave')?.hasAttribute('aria-busy')
    const tracing=trace.phase==='tracing'&&!!(options.aperture||options.ssaa>1)
    const draft=!capture&&(performance.now()<interactiveUntil||tracing)
    const focal=Number(document.getElementById('photoLens')?.value)||35
    if(capture||!lastFrame||lastFrame.camera!==camera||lastFrame.scene!==scene||lastFrame.rig!==rig||
       lastFrame.reflections!==reflections||lastFrame.children!==children||!rig.root.matrixWorld.equals(lastBody)||
       lastFrame.pass!==trace.pass||lastFrame.draft!==draft)sceneDirty=true
    const count=pipeline.render(frame,{...options,mapping:mapping[options.tone],focus,focal,draft,reuse:!sceneDirty})
    lastView.copy(camera.matrixWorld)
    lastProjection.copy(camera.projectionMatrix)
    lastBody.copy(rig.root.matrixWorld)
    lastFrame={camera,scene,rig,reflections,children,pass:trace.pass,draft}
    sceneDirty=false
    measureFrame(renderer.domElement,draft)
    const description=options.aperture?'对焦 '+focus.toFixed(2)+' m · f/'+options.aperture:'全景深'
    if(status&&!picking)status.textContent=description+(draft?(tracing?' · 光追完成后精细渲染':' · 调整中，停止后精细渲染'):' · '+count+' 次采样 · 保存与预览一致')
  }catch(error){
    console.warn('Photo processing unavailable',error)
    release()
    failed=true
    if(status)status.textContent='当前设备未能处理效果，已恢复原图。调整参数可重试。'
    frame.draw()
  }
}

export const photoFinish={bind,active,render,release}
