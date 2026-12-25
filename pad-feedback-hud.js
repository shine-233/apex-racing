import {reserveActive,reserveReadingsAvailable} from './drive-reserve.js'

// Raw vehicle signals and browser acknowledgements are deliberately separate.
// This display never sends a request or consumes a wheel's transient samples.
const channels=[
  ['steering','转向','#83c4ff'],['abs','ABS','#ffc077'],['curb','路肩','#7bebeb'],
  ['impact','碰撞','#ff907d'],['traction','牵引','#7aebac'],['slide','侧滑','#dbc0ff']
]
const motorNames={'trigger-rumble':'握把与扳机','dual-rumble':'双马达',pulse:'单马达'}
const discLabels={'制动盘水膜':'盘湿','制动盘低温':'盘冷','制动热衰减':'热衰'}
const noticeRepeatDelay=2000
// The physical cue lasts 95 ms. Keep its label readable without prolonging motor work.
const axleNotices=[null,
  {label:'前轴余量低',detail:'前轴横向抓地余量低',color:'#ffc077'},
  {label:'后轴余量低',detail:'后轴横向抓地余量低',color:'#dbc0ff'},
  {label:'两轴余量低',detail:'前后轴横向抓地余量低',color:'#ffc077'}]
export function drivingNotice(cue,loss){
  if(cue==='升挡提示')return {label:'建议升挡',detail:'当前挡位达到仪表升挡提示转速',color:'#8affc8'}
  if(cue==='降挡转速保护')return {label:'降挡转速过高',detail:'降挡后转速将达到保护阈值，已保留当前挡位',color:'#ffc077'}
  if(!Object.hasOwn(discLabels,cue)||!Number.isFinite(loss)||loss<=0||loss>1)return null
  const percent=Math.round(loss*100)+'%'
  return {label:discLabels[cue]+' −'+percent,detail:cue+'，模型制动效率损失 '+percent,color:'#ffd29a'}
}
const css=`
  #padFeedbackHud{position:absolute;left:calc(clamp(148px,19vw,320px) + var(--gap));right:calc(min(46%,326px) + var(--gap));bottom:var(--controls);margin-inline:auto;width:auto;max-width:340px;pointer-events:none;user-select:none;font:600 12px/1.35 'Microsoft YaHei UI',sans-serif;font-variant-numeric:tabular-nums;color:#f2f7ff;background:#0d192fea;border-radius:5px;padding:7px 10px;box-shadow:inset 0 0 0 1px #d8e9ff2b,0 4px 12px #02071142;overflow:hidden}
  #padFeedbackHud .signalAnnouncement{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
  #padFeedbackHud .signalState{display:flex;align-items:center;justify-content:space-between;gap:5px;font-size:11px;color:#c9d8ec;margin-bottom:5px;white-space:nowrap}
  #padFeedbackHud .signalState b{color:#fff}
  #padFeedbackHud .signalState span{overflow:hidden;text-overflow:ellipsis}
  #padFeedbackHud .signalLevels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px 12px}
  #padFeedbackHud .signalLevels span{display:flex;justify-content:space-between;align-items:baseline;position:relative;padding-bottom:5px;white-space:nowrap}
  #padFeedbackHud .signalLevels span:before,#padFeedbackHud .signalLevels i{position:absolute;inset:auto 0 0;height:3px;border-radius:2px}
  #padFeedbackHud .signalLevels span:before{content:'';background:#ffffff30}
  #padFeedbackHud .signalLevels i{background:var(--signal);transform-origin:left;transform:scaleX(0)}
  #padFeedbackHud .signalLevels em{font-style:normal;color:var(--signal)}
  #padFeedbackHud .gripUsage{display:flex;gap:8px;align-items:center;margin-top:6px;font-size:11px;color:#d8e8fe}
  #padFeedbackHud .gripUsage[hidden]{display:none}
  #padFeedbackHud .gripUsage span{flex:1;display:grid;grid-template-columns:auto 1fr 4ch;gap:4px;align-items:center}
  #padFeedbackHud .gripUsage b{text-align:right;color:var(--gripColor)}
  #padFeedbackHud .gripUsage i{background:#ffffff30;height:4px;border-radius:2px;overflow:hidden}
  #padFeedbackHud .gripUsage i:after{content:'';display:block;height:100%;transform-origin:left;transform:scaleX(var(--usage));background:var(--gripColor)}
  @media(max-height:430px){#padFeedbackHud .gripUsage{margin-top:2px;font-size:10px}}
  @media(max-width:920px),(max-height:580px){
    #padFeedbackHud{font-size:11px;padding:5px 7px}
    #padFeedbackHud .signalLevels{gap:3px 7px}
    #padFeedbackHud .signalState{margin-bottom:3px}
  }
  @media(max-width:780px),(max-height:580px){
    #hud #padFeedbackHud{position:static;order:2;flex:0 1 auto;min-height:0;width:min(100%,310px);margin-top:auto}
    #hud:has(#padFeedbackHud:not([hidden])) .speed{margin-top:0}
  }
  @media(max-height:580px) and (orientation:landscape){
    #hud #padFeedbackHud{align-self:flex-end;margin-inline:0;width:min(var(--remaining,70%),480px)}
    #padFeedbackHud .signalState{justify-content:flex-start;gap:10px}
  }
  @media(max-height:580px) and (min-width:720px){
    #padFeedbackHud .signalLevels{grid-template-columns:repeat(6,minmax(0,1fr))}
  }
  @media(forced-colors:active){
    #padFeedbackHud{background:Canvas;color:CanvasText;outline:1px solid CanvasText}
    #padFeedbackHud .signalLevels i{background:Highlight;forced-color-adjust:none}
    #padFeedbackHud .signalLevels span:before,#padFeedbackHud .gripUsage i{background:GrayText;forced-color-adjust:none}
    #padFeedbackHud .gripUsage i:after{background:Highlight;forced-color-adjust:none}
  }
`

function makeDisplay(hud){
  const panel=document.createElement('div'),style=document.createElement('style')
  panel.id='padFeedbackHud'
  panel.setAttribute('role','group')
  panel.setAttribute('aria-label','驾驶信号诊断，显示振动比例调整前的车况峰值')
  panel.setAttribute('aria-live','off')
  style.textContent=css
  const header=document.createElement('div'),title=document.createElement('b'),status=document.createElement('span')
  header.className='signalState';title.textContent='车况峰值'
  header.append(title,status)
  const levels=document.createElement('div')
  levels.className='signalLevels'
  const meters=channels.map(([key,label,color])=>{
    const row=document.createElement('span'),value=document.createElement('em'),bar=document.createElement('i')
    row.dataset.signal=key;row.style.setProperty('--signal',color)
    row.append(label,value,bar);levels.append(row)
    return {key,value,bar,shown:-1}
  })
  const usage=document.createElement('div')
  usage.className='gripUsage';usage.hidden=true
  usage.setAttribute('role','group');usage.setAttribute('aria-label','前后轴横向抓地利用率')
  usage.append('横向抓地')
  const axles=['前轴','后轴'].map(label=>{
    const row=document.createElement('span'),bar=document.createElement('i'),value=document.createElement('b')
    bar.setAttribute('aria-hidden','true');row.append(label,bar,value);usage.append(row)
    return {row,value,shown:undefined}
  })
  const announcement=document.createElement('div')
  announcement.className='signalAnnouncement'
  announcement.setAttribute('aria-live','polite')
  announcement.setAttribute('aria-atomic','true')
  panel.append(style,header,levels,usage,announcement);hud.append(panel)
  return {panel,title,status,meters,usage,axles,announcement}
}

export function feedbackStatus(axes,capabilities,enabled,failed,acknowledged,pedalLost){
  if(!Number.isSafeInteger(axes)||axes<0)return '未连接手柄 · 仅显示车况'
  const input=pedalLost?'踏板断开':axes===0?'按键':axes===1?'输入单轴':axes===2?'输入双轴':'输入 '+axes+' 轴'
  const type=capabilities?.triggerRumble?'trigger-rumble':capabilities?.dualRumble?'dual-rumble':capabilities?.pulse?'pulse':''
  if(!type)return input+' · 无振动接口'
  if(!enabled)return input+' · 振动已关'
  if(failed)return input+' · 振动暂不可用'
  const supported=acknowledged?.type==='trigger-rumble'?capabilities.triggerRumble:acknowledged?.type==='dual-rumble'?capabilities.dualRumble:acknowledged?.type==='pulse'&&capabilities.pulse
  const received=supported&&motorNames[acknowledged.type]
  if(received)return input+' · '+(acknowledged.recovered?'回退至':'')+received+'已响应'
  return input+' · '+motorNames[type]+'待命'
}

export class PadFeedbackHud{
  constructor(enabled=false){
    this.enabled=enabled===true
    this.peaks=Object.create(null)
    this.until=Object.create(null)
    this.clear()
  }
  clear(){
    this.run=null;this.lastSample=undefined;this.nextPaint=0;this.acknowledged=null
    this.noticeCue='';this.noticeLoss=0
    this.reserveSerial=undefined;this.reserveAxle=0;this.reserveUntil=0
    this.showGrip=false;this.gripValid=false
    this.announcedCue='';this.announcedAt=new Map()
    for(const [key] of channels){this.peaks[key]=0;this.until[key]=0}
    if(this.display){
      this.display.announcement.textContent=''
      this.display.panel.hidden=true
    }
  }
  begin(sim,now){
    if(!this.run?.has(sim)||this.serial!==sim.resetSerial||now<this.lastSample||now-this.lastSample>500){
      this.clear();this.run=new WeakSet([sim]);this.serial=sim.resetSerial
    }
    this.lastSample=now
    const reserve=sim.cornerReserve
    this.showGrip=!!(sim.started&&!sim.gridHeld&&!sim.finished&&reserve)
    this.gripValid=this.showGrip&&reserveReadingsAvailable(sim)
    if(this.gripValid){this.frontUse=reserve.front;this.rearUse=reserve.rear}
    if(!sim.started||sim.finished||sim.gridHeld||!reserve||!(sim.speed>8)||sim.reversing||sim.reverseCoast||
        sim.handTravel>0.03||sim.impact>0||sim.slip>0.085||sim.abs||sim.tc||reserve.direction!==this.reserveDirection||
        reserve.axle!==this.reserveAxle||now>=this.reserveUntil)this.reserveAxle=0
    if(sim.started&&!sim.gridHeld&&reserve&&Number.isInteger(reserve.axle)&&reserve.axle>=1&&reserve.axle<=3&&
        this.reserveSerial!==reserve.serial&&reserveActive(sim,reserve.serial)){
      this.reserveSerial=reserve.serial
      this.reserveAxle=reserve.axle
      this.reserveDirection=reserve.direction
      this.reserveUntil=now+600
    }
  }
  sample(key,level){
    if(!Number.isFinite(level)||level<=0)return
    const value=Math.min(1,level)
    if(value<this.peaks[key]&&this.lastSample<this.until[key])return
    this.peaks[key]=value;this.until[key]=this.lastSample+250
  }
  notice(cue='',loss=0){
    this.noticeCue=cue;this.noticeLoss=loss
  }
  acknowledge(sim,command){
    if(this.run?.has(sim)&&this.serial===sim.resetSerial&&command){
      this.acknowledged={type:command.type,recovered:command.recovered===true}
    }
  }
  paint(hud,status){
    if(this.lastSample<this.nextPaint)return
    this.nextPaint=this.lastSample+80
    if(!this.display||this.display.panel.parentElement!==hud)this.display=makeDisplay(hud)
    const view=this.display
    const label=status(this.acknowledged)
    if(view.status.textContent!==label)view.status.textContent=label
    const primary=drivingNotice(this.noticeCue,this.noticeLoss)
    const notice=primary??axleNotices[this.reserveAxle]
    const title=notice?.label??'车况峰值'
    if(view.title.textContent!==title){
      view.title.textContent=title
      view.title.style.color=notice?.color??''
      view.title.setAttribute('aria-label',notice?.detail??title)
    }
    for(const meter of view.meters){
      const {key}=meter
      const percent=this.lastSample<this.until[key]?Math.round(this.peaks[key]*100):0
      if(percent===meter.shown)continue
      meter.shown=percent
      meter.value.textContent=percent+'%'
      meter.bar.style.transform='scaleX('+(percent/100)+')'
    }
    if(view.usage){
      if(view.usage.hidden===this.showGrip)view.usage.hidden=!this.showGrip
      if(this.showGrip)for(let index=0;index<2;index++){
        const meter=view.axles[index]
        const percent=this.gripValid?Math.round(100*(index===0?this.frontUse:this.rearUse)):null
        if(percent===meter.shown)continue
        meter.shown=percent
        meter.value.textContent=percent===null?'—':percent+'%'
        meter.row.style.setProperty('--usage',String((percent??0)/100))
        meter.row.style.setProperty('--gripColor',percent===null?'#b5c1cc':percent>=90?'#ff907d':percent>=75?'#ffc077':'#7aebac')
      }
    }
    if(view.panel.hidden)view.panel.hidden=false
    const cue=primary?this.noticeCue:notice?.detail??''
    if(!cue){
      this.announcedCue=''
      if(view.announcement.textContent)view.announcement.textContent=''
    }else if(cue!==this.announcedCue&&this.lastSample-(this.announcedAt.get(cue)??-Infinity)>=noticeRepeatDelay){
      this.announcedCue=cue
      this.announcedAt.set(cue,this.lastSample)
      view.announcement.textContent=Object.hasOwn(discLabels,cue)?cue:notice.detail
    }
  }
}
