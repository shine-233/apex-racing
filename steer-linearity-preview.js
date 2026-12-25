import {steeringFraction,validSteeringPoints,steeringReturnSummary} from './steering.js'

// One transaction belongs to a physical steering axis, its exact endpoint
// calibration and its six marks. Keep snapshots as ending travel capture
// can clear marks in place. Nothing here is serialized into the profile.
export function steeringPointHistory(){
  let last
  function available(profile){
    return !!last&&last.owner===profile&&last.axis===profile.steer&&
      last.center===profile.center&&last.low===profile.steerLow&&last.high===profile.steerHigh&&
      last.applied===profile.steerPoints&&(!last.snapshot||last.snapshot.every((v,i)=>v===profile.steerPoints[i]))
  }
  function assign(profile,points){
    if(points)profile.steerPoints=points.slice()
    else delete profile.steerPoints
  }
  return {
    available,
    reset(){last=undefined},
    apply(profile,points){
      const next=points?.some(Number.isFinite)?points:undefined
      if(next&&!validSteeringPoints(profile,next))return false
      if(next?next.every((v,i)=>v===profile.steerPoints?.[i]):!profile.steerPoints)return false
      const previous=profile.steerPoints?.slice()
      assign(profile,next)
      last={owner:profile,axis:profile.steer,low:profile.steerLow,high:profile.steerHigh,
        center:profile.center,previous,applied:profile.steerPoints,snapshot:next?.slice()}
      return true
    },
    undo(profile){
      if(!available(profile))return false
      assign(profile,last.previous)
      last=undefined
      return true
    }
  }
}

// Use one acceptance rule for a preview sample and the actual button press.
export function steeringPointProposal(profile,index,current,mean,point){
  if(!Number.isFinite(current)||!Number.isFinite(mean)||!Number.isFinite(point?.low)||!Number.isFinite(point?.high))return {error:'请保持在所选位置半秒，等待读数稳定。'}
  const knots=profile.steerPoints?.slice()??Array(6).fill(null)
  knots[index]=mean
  if((mean-profile.center)*(index<3?-1:1)<=0)return {error:'当前方向和选择不符，请核对转向轴方向与中点。原校准不变。'}
  if(!validSteeringPoints(profile,knots))return {error:'读数超出端点、顺序颠倒或间距过小。请核对实体位置和已记录的相邻点。原校准不变。'}
  const proposed={...profile,steerPoints:knots}
  const high=Math.max(current,point.high),low=Math.min(current,point.low)
  if(steeringFraction(proposed,high)-steeringFraction(proposed,low)>0.025)return {error:'修正后读数波动超过单侧行程的 2.5%，请保持刻度稳定后重试。原校准不变。'}
  return {knots,proposed}
}

// Each half has its own mechanical travel. Invert both coordinates for
// reversed devices so physical left is always on the left of the plot.
export function steeringPlotPoint(profile,raw){
  const direction=profile.steer[0]==='i'?-1:1
  const span=raw<profile.center?profile.center-profile.steerLow:profile.steerHigh-profile.center
  const clamp=value=>Math.max(-1,Math.min(1,value))
  return [125+112*clamp(direction*(raw-profile.center)/span),58-50*clamp(direction*steeringFraction(profile,raw))]
}
export function steeringPlotPath(profile){
  const marks=profile.steerPoints??[]
  const raw=[profile.steerLow,marks[2],marks[1],marks[0],profile.center,marks[3],marks[4],marks[5],profile.steerHigh]
  if(profile.steer[0]==='i')raw.reverse()
  return 'M'+raw.filter(Number.isFinite).map(value=>steeringPlotPoint(profile,value).map(n=>n.toFixed(2)).join(' ')).join('L')
}
// The selected calibration mark and the return-test target are independent.
// Display a measured pair only at its own physical mark, including inversion.
export function steeringPlotMarkers(profile,target,pair){
  const empty={guide:'',marks:'',left:'',right:''}
  if(profile.steer==='-'||![-.75,-.5,-.25,.25,.5,.75].includes(target))return empty
  const marks=[]
  for(const raw of profile.steerPoints??[]){
    if(!Number.isFinite(raw))continue
    const [x,y]=steeringPlotPoint(profile,raw)
    marks.push('M'+(x-2.5).toFixed(2)+' '+(y-2.5).toFixed(2)+'h5v5h-5Z')
  }
  const result=pair?.target===target?steeringReturnSummary(profile,pair):null
  const tip=(side,direction)=>{
    if(!result)return ''
    const [x,y]=steeringPlotPoint(profile,result[side].mean)
    return 'M'+x.toFixed(2)+' '+y.toFixed(2)+'l'+direction*6+' -3.6v7.2Z'
  }
  return {guide:'M125 '+(58-50*target)+'H'+(target<0?13:237),marks:marks.join(''),left:tip('left',-1),right:tip('right',1)}
}
export function bindSteeringPreview(live){
  const plot=document.createElement('figure')
  plot.style.margin='8px 0'
  plot.innerHTML=    '<svg role="img" viewBox="0 0 250 124" aria-label="方向盘校准曲线，横轴为传感器行程，纵轴为修正行程。左端向左打满，右端向右打满。" style="display:block;width:100%;max-width:380px;margin:auto">'+
    '<g fill="none" stroke="currentColor"><path opacity=".25" d="M13 8H237V108H13ZM13 33H237M13 83H237M69 8V108M181 8V108"/><path opacity=".55" d="M13 58H237M125 8V108M13 108L237 8"/>'+
    '<path class="current" stroke="#47d9cf" stroke-width="2"/><path class="candidate" stroke="#ffc468" stroke-dasharray="5 3" stroke-width="2"/></g>'+
    '<g fill="currentColor" font-size="9"><text x="13" y="121">左</text><text x="125" y="121" text-anchor="middle">回正</text><text x="237" y="121" text-anchor="end">右</text></g>'+
    '<path class="guide" fill="none" stroke="currentColor" opacity=".58" stroke-dasharray="1 3"/>'+
    '<g stroke="#10252c" stroke-width=".65"><path class="marks" fill="#47d9cf"/><path class="fromLeft" fill="#ffc468"/><path class="fromRight" fill="#92bbff"/></g>'+
    '<circle r="3.5" fill="currentColor" stroke="#10252c" visibility="hidden"/></svg>'+
    '<figcaption>横轴为传感器行程，纵轴为修正行程（应用死区和指数前）。实线为当前设置，虚线为记录后的预览。方块为已存刻度，水平点线为所选行程。选中与往返测量相同的刻度后，左右三角尖分别标出从两侧靠近的读数。</figcaption><output aria-live="off"></output>'
  live.before(plot)
  const curve=plot.querySelector('.current'),next=plot.querySelector('.candidate'),marker=plot.querySelector('circle'),info=plot.querySelector('output')
  const set=(node,name,value)=>{if(node.getAttribute(name)!==value)node.setAttribute(name,value)}
  const guide=plot.querySelector('.guide'),marks=plot.querySelector('.marks')
  const left=plot.querySelector('.fromLeft'),right=plot.querySelector('.fromRight')
  let previousTarget,previousCurve,previousLeft,previousRight,previousMark
  return (profile,raw,proposal,command,target,pair)=>{
    const current=profile.steer==='-'?'':steeringPlotPath(profile)
    if(previousTarget!==target||previousCurve!==current||previousLeft!==pair?.left||previousRight!==pair?.right||previousMark!==pair?.target){
      const paths=steeringPlotMarkers(profile,target,pair)
      set(guide,'d',paths.guide);set(marks,'d',paths.marks)
      set(left,'d',paths.left);set(right,'d',paths.right)
      previousTarget=target;previousCurve=current;previousLeft=pair?.left;previousRight=pair?.right;previousMark=pair?.target
    }
    const valid=Number.isFinite(raw)
    set(curve,'d',current)
    set(next,'d',proposal?.proposed?steeringPlotPath(proposal.proposed):'')
    set(marker,'visibility',valid?'visible':'hidden')
    if(valid){
      const [x,y]=steeringPlotPoint(profile,raw)
      set(marker,'cx',x.toFixed(2));set(marker,'cy',y.toFixed(2))
    }
    const text=proposal?.proposed?'记录后，当前位置的曲线输出为 '+(command*100).toFixed(1)+'%。':proposal?.error??''
    if(info.textContent!==text)info.textContent=text
  }
}
