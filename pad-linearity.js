import {readPedalReturn} from './pedal-return.js'
import {pedalReturnMarks,pedalReturnReview} from './pedal-return-review.js'

// Extra mechanical marks live on the endpoint object. Rebinding or redoing
// either endpoint automatically removes the old linkage calibration.
const percent=value=>(100*value).toFixed(1)+'%'
const clamp01=value=>Math.max(0,Math.min(1,value))
const linearMarks=pedalReturnMarks

export function validPedalPoints(range,points=range?.points){
  if(!Array.isArray(points)||points.length!==3||!points.some(Number.isFinite))return false
  const {rest,full}=range??{}
  if(!Number.isFinite(rest)||!Number.isFinite(full)||rest<0||rest>1||full<0||full>1||Math.abs(full-rest)<0.1-1e-7)return false
  let previous=0,previousMark=0
  // Do not allow a near-vertical transfer function to amplify ADC noise.
  // Require each occupied interval to span >= 16% of its nominal width.
  for(let i=0;i<=3;i++){
    const reading=i===3?full:points[i]
    if(reading===null)continue
    if(!Number.isFinite(reading))return false
    const fraction=(reading-rest)/(full-rest),mark=(i+1)/4
    if(fraction-previous<0.16*(mark-previousMark)-1e-9)return false
    previous=fraction;previousMark=mark
  }
  return true
}

// Both directions share the same knots; no spline overshoot near zero or
// discontinuities when one or two marks are absent. No allocation per sample.
export function pedalFraction(reading,range){
  if(!range)return reading
  const {rest,full,points}=range
  if(!points)return clamp01((reading-rest)/(full-rest))
  const forward=full>rest
  if(forward?reading<=rest:reading>=rest)return 0
  if(forward?reading>=full:reading<=full)return 1
  let left=rest,from=0
  for(let i=0;i<=3;i++){
    const right=i===3?full:points[i]
    if(right===null)continue
    const to=(i+1)/4
    if(forward?reading<=right:reading>=right)return from+(to-from)*(reading-left)/(right-left)
    left=right;from=to
  }
  return 1
}

export function pedalSensor(position,range){
  if(!range)return position
  const {rest,full,points}=range
  if(!points)return rest+(full-rest)*position
  if(position<=0)return rest
  if(position>=1)return full
  let left=rest,from=0
  for(let i=0;i<=3;i++){
    const right=i===3?full:points[i]
    if(right===null)continue
    const to=(i+1)/4
    if(position<=to)return left+(right-left)*(position-from)/(to-from)
    left=right;from=to
  }
  return full
}

// A reading may be stable in ADC units yet too noisy after a steep segment
// is fitted. Measure both sides of the new knot over the full held sample.
export function pedalPointProposal(range,index,sample){
  if(!range||!Number.isInteger(index)||index<0||index>=linearMarks.length||
     !Number.isFinite(sample?.mean)||!Number.isFinite(sample.value))return {error:'等待稳定'}
  const {mean,value,low=value,high=value}=sample
  if(!Number.isFinite(low)||!Number.isFinite(high)||high<low)return {error:'等待稳定'}
  const points=range.points?.slice()??[null,null,null]
  if(points[index]===mean)return {error:'与已记录读数相同'}
  points[index]=mean
  if(!validPedalPoints(range,points))return {error:'位置过近或顺序错误'}
  const proposed={...range,points}
  const spread=Math.abs(pedalFraction(Math.max(high,value,mean),proposed)-pedalFraction(Math.min(low,value,mean),proposed))
  if(spread>.025+1e-9)return {error:'修正后波动 '+percent(spread)+'，超过 2.5%，请保持刻度稳定'}
  return {proposed,spread}
}

export function pedalPointList(range){
  if(!range?.points)return []
  const result=[]
  for(const [i,reading] of range.points.entries()){
    if(!Number.isFinite(reading))continue
    const travel=linearMarks[i],linear=(reading-range.rest)/(range.full-range.rest)
    result.push({reading,travel,change:travel-linear})
  }
  return result
}


// Plot sensor travel from released to fully pressed. This keeps the comparison
// left-to-right even when the device reports a decreasing voltage.
// Use the same coordinate transform for saved, live and measured points. A
// reversed sensor still moves left-to-right when pedal pressure increases.
export function pedalPlotPoint(range,reading){
  if(!range||!Number.isFinite(reading)||!Number.isFinite(range.rest)||!Number.isFinite(range.full)||range.rest===range.full)return null
  const x=30+225*clamp01((reading-range.rest)/(range.full-range.rest))
  const y=108-100*pedalFraction(reading,range)
  return Number.isFinite(y)?[x,y]:null
}
export function pedalPlotMarkers(range,index,pair){
  const marks=linearMarks.map((_,i)=>pedalPlotPoint(range,range?.points?.[i]))
  const guide=range&&Number.isFinite(linearMarks[index])?'M30 '+(108-100*linearMarks[index])+'H255':''
  const marker=(side,sign)=>{
    const p=pedalPlotPoint(range,pair?.[side]?.mean)
    if(!p||pair.target!==linearMarks[index])return ''
    const [x,y]=p.map(value=>value.toFixed(2))
    // Opposite triangles share a tip when the two observations coincide.
    return 'M'+x+' '+y+'l-3.6 '+sign*6+'h7.2Z'
  }
  return {marks,guide,press:marker('press',-1),release:marker('release',1)}
}

export function pedalCurvePath(range){
  if(!range||!Number.isFinite(range.rest)||!Number.isFinite(range.full)||range.rest===range.full)return ''
  const knots=pedalPointList(range).map(({travel,reading})=>{
    const x=100*(reading-range.rest)/(range.full-range.rest)
    return 'L'+x.toFixed(2)+' '+(100-travel*100)
  })
  return 'M0 100'+knots.join('')+'L100 0'
}

// Run the same conflict and release guards as recording. Keep the exact range
// identity so a device/profile change cannot undo a different calibration.
export function pedalHistory(save){
  let previous
  return {
    reset(){previous=undefined},
    available(field,range){return !!previous&&previous.field===field&&previous.next===range},
    apply(field,range,next){
      const issue=save(field,next)
      if(!issue)previous={field,range,next}
      return issue
    },
    undo(field,range){
      if(!this.available(field,range))return '当前校准已更改，无法撤销。'
      const issue=save(field,previous.range)
      if(!issue)previous=undefined
      return issue
    }
  }
}

export function pedalReturnSummary(profile,record){
  if(!['throttle','brake','hand'].includes(record?.field))return null
  const range=profile?.[record.field+'Range']
  if(!range||!Number.isFinite(range.rest)||!Number.isFinite(range.full)||range.rest<0||range.full<0||range.rest>1||range.full>1||Math.abs(range.full-range.rest)<.1-1e-7)return null
  if(range.points&&!validPedalPoints(range))return null
  return readPedalReturn(range,record,pedalFraction)
}

export function bindPedalLinearity({profile,labels,canEdit,read,save,onReturn}){
  const panel=document.createElement('details')
  panel.id='pedalLinearity'
  panel.innerHTML=`<summary style="cursor:pointer">踏板和手刹中间点校准（可选）</summary>
    <p>只修改当前主设备。分体踏板请先选为主设备。先校准松开和到底，再按实体行程或压力刻度保持半秒。可只记录一个点。重设端点会清除对应中间点。</p>
    <label class="row">目标输入<select id="pedalLinearityField"><option value="throttle">油门</option><option value="brake">刹车</option><option value="hand">手刹</option></select></label>
    <label class="row">实体刻度<select id="pedalLinearityTarget"><option value="0">25%</option><option value="1" selected>50%</option><option value="2">75%</option></select></label>
    <figure style="margin:8px 0">
      <svg viewBox="0 0 264 124" role="img" aria-label="横轴为传感器从松开到踩到底的行程，纵轴为校准后的实体行程。灰线为线性参考，实线为当前曲线，虚线为记录后的预览。" style="display:block;width:100%;max-width:380px;margin:auto">
        <g transform="translate(30 8) scale(2.25 1)" fill="none" stroke="currentColor">
          <path opacity=".23" stroke-width=".6" d="M0 0H100V100H0ZM0 25H100M0 50H100M0 75H100M25 0V100M50 0V100M75 0V100"/>
          <path opacity=".4" d="M0 100L100 0"/>
          <path id="pedalCurrentCurve" stroke="#47d9cf" stroke-width="2" vector-effect="non-scaling-stroke"/>
          <path id="pedalNextCurve" stroke="#ffc468" stroke-dasharray="5 3" stroke-width="2" vector-effect="non-scaling-stroke"/>
        </g>
        <g fill="currentColor" font-size="9"><text x="0" y="11">100%</text><text x="6" y="61">50%</text><text x="12" y="108">0%</text><text x="30" y="121">松开</text><text x="255" y="121" text-anchor="end">到底</text></g>
        <path id="pedalTargetGuide" fill="none" stroke="currentColor" opacity=".58" stroke-dasharray="1 3"/>
        <g fill="#47d9cf" stroke="#10252c" stroke-width=".8">
          <rect id="pedalStored0" width="5" height="5" visibility="hidden"/>
          <rect id="pedalStored1" width="5" height="5" visibility="hidden"/>
          <rect id="pedalStored2" width="5" height="5" visibility="hidden"/>
        </g>
        <path id="pedalPressMark" fill="#ffc468" stroke="#10252c" stroke-width=".65"/>
        <path id="pedalReleaseMark" fill="#92bbff" stroke="#10252c" stroke-width=".65"/>
        <circle id="pedalCurveMarker" r="3.5" fill="currentColor" stroke="#10252c" visibility="hidden"/>
      </svg>
      <figcaption>横轴为传感器行程，纵轴为修正行程（应用死区和指数前）。实线为当前设置，虚线为记录后的预览。方块为已保存点，水平点线为目标刻度，圆点为当前读数。</figcaption>
    </figure>
    <output id="pedalLinearityPreview" aria-live="off" style="display:block"></output>
    <output id="pedalLinearityLive" aria-live="off"></output>
    <div class="buttons"><button type="button" id="recordPedalLinearity" disabled>记录当前位置</button><button type="button" id="removePedalLinearity" disabled>删除所选点</button><button type="button" id="clearPedalLinearity" disabled>清除此输入的中间点</button><button type="button" id="undoPedalLinearity" disabled>撤销上次修改</button></div>
    <p id="pedalLinearityNote" role="status"></p><p id="pedalLinearitySummary"></p>
    <details id="pedalApproach"><summary style="cursor:pointer">测量所选刻度的往返差</summary>
      <p>先松开，再踩到所选实体刻度，保持半秒后记录。接着踩到底，再松到同一刻度，保持半秒后再次记录。手刹按相同方式增加和减小拉力。完成两次测量后，图中向下和向上的三角尖端分别对应踩下和松开时的位置。</p>
      <output id="pedalApproachLive" aria-live="off" style="display:block"></output>
      <div class="buttons"><button type="button" id="pedalApproachRecord" disabled>记录本次读数</button><button type="button" id="pedalApproachClear">清除所选刻度读数</button></div>
      <p id="pedalApproachResult" role="status"></p>
      <table style="width:100%;text-align:left;margin:8px 0">
        <caption>当前输入的三个刻度</caption>
        <thead><tr><th scope="col">刻度</th><th scope="col">往返差</th><th scope="col">读数范围</th></tr></thead>
        <tbody>
          <tr><th scope="row">25%</th><td id="pedalApproachDifference0">未完成</td><td id="pedalApproachOverlap0">—</td></tr>
          <tr><th scope="row">50%</th><td id="pedalApproachDifference1">未完成</td><td id="pedalApproachOverlap1">—</td></tr>
          <tr><th scope="row">75%</th><td id="pedalApproachDifference2">未完成</td><td id="pedalApproachOverlap2">—</td></tr>
        </tbody>
      </table>
      <small>结果包含人工对齐误差。切换刻度可保留读数，报告只导出所选刻度的完整结果。切换输入、更改校准或结束当前设备会话后会清空。测量不会更改校准。</small>
    </details>`
  document.getElementById('rangeProgress').after(panel)
  const get=name=>panel.querySelector('#'+name)
  const fieldSelect=get('pedalLinearityField'),target=get('pedalLinearityTarget'),live=get('pedalLinearityLive')
  const note=get('pedalLinearityNote'),summary=get('pedalLinearitySummary')
  const record=get('recordPedalLinearity'),remove=get('removePedalLinearity'),clear=get('clearPedalLinearity')
  const undo=get('undoPedalLinearity'),history=pedalHistory(save)
  const currentCurve=get('pedalCurrentCurve'),nextCurve=get('pedalNextCurve')
  const marker=get('pedalCurveMarker'),preview=get('pedalLinearityPreview')
  function attribute(node,key,value){
    if(node.getAttribute(key)!==value)node.setAttribute(key,value)
  }
  const approach=get('pedalApproach'),review=pedalReturnReview(pedalFraction)
  const measure=get('pedalApproachRecord'),prompt=get('pedalApproachLive'),result=get('pedalApproachResult')
  const guide=get('pedalTargetGuide'),stored=linearMarks.map((_,i)=>get('pedalStored'+i))
  const pressMark=get('pedalPressMark'),releaseMark=get('pedalReleaseMark')
  let paintedRange,paintedIndex,paintedPair
  function drawMarkers(range,index,pair){
    if(range===paintedRange&&index===paintedIndex&&pair===paintedPair)return
    paintedRange=range;paintedIndex=index;paintedPair=pair
    const markers=pedalPlotMarkers(range,index,pair)
    attribute(guide,'d',markers.guide)
    attribute(pressMark,'d',markers.press);attribute(releaseMark,'d',markers.release)
    for(const [i,p] of markers.marks.entries()){
      attribute(stored[i],'visibility',p?'visible':'hidden')
      if(!p)continue
      attribute(stored[i],'x',(p[0]-2.5).toFixed(2));attribute(stored[i],'y',(p[1]-2.5).toFixed(2))
    }
  }
  const comparisonCells=linearMarks.map((_,i)=>[get('pedalApproachDifference'+i),get('pedalApproachOverlap'+i)])
  function setText(node,value){
    if(node.textContent!==value)node.textContent=value
  }
  function publishApproach(){
    onReturn?.(review.current())
    setText(result,review.summary())
    for(const [{measurement},[difference,overlap]] of review.comparisons().map((entry,i)=>[entry,comparisonCells[i]])){
      setText(difference,measurement?percent(measurement.difference):'未完成')
      setText(overlap,measurement?(measurement.overlap?'重叠':'未重叠'):'—')
    }
  }
  function updateApproach(sample,record){
    if(!approach.open){review.disarm();measure.disabled=true;return}
    const next=review.update(sample,performance.now(),record)
    if(next.saved)publishApproach()
    measure.disabled=!next.point
    setText(prompt,next.prompt)
  }
  let previousRange
  function update(reset=false,action=''){
    if(reset){note.textContent='';history.reset();review.reset()}
    const field=fieldSelect.value,index=Number(target.value),range=profile[field+'Range']
    if(range!==previousRange){previousRange=range;note.textContent=''}
    if(review.select(field,range,index)||reset){
      measure.disabled=true;setText(prompt,'');publishApproach()
    }
    drawMarkers(range,index,review.current())
    if(!panel.open)return
    const available=!reset&&!!range&&canEdit(field)
    const reading=available?read(field,range):null
    const sample=Number.isFinite(reading?.value)&&Number.isFinite(reading.output)?reading:null
    updateApproach(sample,action==='measure'&&available)
    drawMarkers(range,index,review.current())
    if(action==='measure')return
    undo.disabled=!available||!history.available(field,range)
    let text=!range?'请先完成'+labels[field]+'端点校准。':'请等待输入恢复或结束其他采集。'
    const points=range?.points?.slice()??[null,null,null]
    remove.disabled=!available||points[index]===null
    clear.disabled=!available||!range?.points
    const proposal=pedalPointProposal(range,index,sample)
    if(sample){
      const linear=clamp01((sample.value-range.rest)/(range.full-range.rest))
      text='映射值 '+sample.value.toFixed(5)+'　线性 '+percent(linear)+'　修正 '+percent(pedalFraction(sample.value,range))+'　输出 '+percent(sample.output)
      if(proposal.error)text+='　'+proposal.error
    }
    record.disabled=!proposal.proposed
    attribute(currentCurve,'d',pedalCurvePath(range))
    attribute(marker,'visibility',sample?'visible':'hidden')
    if(sample){
      const [x,y]=pedalPlotPoint(range,sample.value)
      attribute(marker,'cx',x.toFixed(2));attribute(marker,'cy',y.toFixed(2))
    }
    let prediction='',path=''
    if(!record.disabled){
      path=pedalCurvePath(proposal.proposed)
      const before=pedalFraction(sample.mean,range)
      prediction='记录后，此位置的修正行程将从 '+percent(before)+' 变为 '+percent(linearMarks[index])+'。修正后波动 '+percent(proposal.spread)+'。'
    }
    attribute(nextCurve,'d',path)
    if(preview.textContent!==prediction)preview.textContent=prediction
    if(live.textContent!==text)live.textContent=text
    const lines=pedalPointList(range).map(p=>Math.round(p.travel*100)+'% ← '+p.reading.toFixed(4)+'（修正 '+(100*p.change).toFixed(1)+' 个百分点）')
    const info=lines.join('　')||'尚未记录中间点。'
    if(summary.textContent!==info)summary.textContent=info
    if(!action||!available)return
    if(action==='undo'){
      if(undo.disabled)return
      const conflict=history.undo(field,range)
      update()
      note.textContent=conflict||labels[field]+'已恢复到上次修改前的设置。'
      return
    }
    if(action==='remove'&&!remove.disabled)points[index]=null
    else if(action==='clear'&&!clear.disabled)points.fill(null)
    else if(action==='record'&&proposal.proposed)points[index]=proposal.proposed.points[index]
    else return
    const next={...range}
    if(points.some(Number.isFinite))next.points=points
    else delete next.points
    const conflict=history.apply(field,range,next)
    update()
    note.textContent=conflict||labels[field]+(action==='clear'?'中间点已清除。':(action==='remove'?'已删除':'已记录')+linearMarks[index]*100+'% 刻度。')
  }
  undo.onclick=()=>update(false,'undo')
  record.onclick=()=>update(false,'record')
  remove.onclick=()=>update(false,'remove')
  clear.onclick=()=>update(false,'clear')
  measure.onclick=()=>update(false,'measure')
  get('pedalApproachClear').onclick=()=>{review.clear();publishApproach();update()}
  approach.ontoggle=panel.ontoggle=()=>{review.disarm();measure.disabled=true;update()}
  fieldSelect.onchange=target.onchange=()=>{note.textContent='';update()}
  return update
}
