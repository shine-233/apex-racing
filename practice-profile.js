import {practiceLaunch,practiceWindow} from './lap-results.js'

// All stations use the same wrapped grid as the tyre contacts. Interpolate
// yaw-independent quantities so a bridge samples the correct deck.
export function practiceSurface(path,station){
  const t=station/path.step,i=Math.floor(t),f=t-i
  const a=path.get(i),b=path.get(i+1)
  const y=a.y+(b.y-a.y)*f,grade=a.grade+(b.grade-a.grade)*f,bank=a.bank+(b.bank-a.bank)*f
  if(![y,grade,bank].every(Number.isFinite)||Math.abs(grade)>=1)return null
  // grade is the normalized tangent Y. Positive bank lowers the right edge.
  return {y,slope:100*grade/Math.sqrt(1-grade*grade),bank:Math.atan(bank)*180/Math.PI}
}

export function practiceProfile(path,corner){
  const length=path?.track?.length,step=path?.step
  if(!Number.isFinite(corner?.distance)||!(length>0)||!(step>0))return null
  const target=corner.distance%length
  const {launch,distance}=practiceLaunch(target,length,step)
  const window=practiceWindow({corner,length,target,distance})
  const end=window.exit?window.end:distance+60
  const apex=practiceSurface(path,distance),start=practiceSurface(path,launch)
  if(!apex||!start||!(end>distance&&distance>launch))return null
  const points=[]
  // Keep every road vertex, including the crest just before a blind corner.
  const stations=[launch,distance,end]
  for(let i=Math.floor(launch/step)+1;i*step<end;i++)stations.push(i*step)
  for(const s of stations.sort((a,b)=>a-b)){
    const p=practiceSurface(path,s)
    if(!p)return null
    points.push({x:(s-launch)/(end-launch),y:p.y-start.y})
  }
  return {points,apex,delta:apex.y-start.y,apexX:(distance-launch)/(end-launch),
    toApex:distance-launch,after:end-distance,exit:window.exit}
}

const round=v=>Math.abs(v)<.05?'0.0':v.toFixed(1)
const signed=v=>(v>=.05?'+':'')+round(v)
export function mountCornerProfile(preview,path){
  const fig=document.createElement('figure')
  fig.className='corner-profile'
  fig.innerHTML='<figcaption><strong>赛道起伏</strong><span></span></figcaption><div><svg aria-hidden="true" viewBox="0 0 480 60" preserveAspectRatio="none"><path fill="currentColor" opacity=".09"/><path stroke="currentColor" fill="none" stroke-width="2.4" vector-effect="non-scaling-stroke"/><path stroke="#c34219" stroke-width="2" vector-effect="non-scaling-stroke" stroke-dasharray="4 2"/></svg><b>弯心</b></div><footer><span></span><span></span></footer>'
  preview.after(fig)
  const lines=fig.querySelectorAll('path'),marker=fig.querySelector('b')
  const labels=fig.querySelectorAll('span')
  let previous
  return corner=>{
    if(corner===previous&&corner)return
    previous=corner
    const data=practiceProfile(path,corner)
    fig.hidden=!data
    if(!data)return
    const {points,apex,delta,apexX,toApex,after,exit}=data
    const min=Math.min(...points.map(p=>p.y)),max=Math.max(...points.map(p=>p.y))
    const scale=48/Math.max(5,max-min),mid=(min+max)*.5
    const line=points.map(({x,y},i)=>(i?'L':'M')+(480*x).toFixed(2)+' '+(30-scale*(y-mid)).toFixed(2)).join('')
    lines[0].setAttribute('d',line+'L480 60H0Z')
    lines[1].setAttribute('d',line)
    lines[2].setAttribute('d','M'+(480*apexX).toFixed(2)+' 0V60')
    marker.style.left=(apexX*100)+'%'
    const bank=Math.abs(apex.bank)<.05?'横向水平':(apex.bank>0?'右低 ':'左低 ')+round(Math.abs(apex.bank))+'°'
    labels[0].textContent='弯心纵坡 '+signed(apex.slope)+'% · '+bank
    labels[1].textContent='起步至弯心 '+Math.round(toApex)+' m · 高差 '+signed(delta)+' m'
    labels[2].textContent=exit?'出弯 +'+Math.round(after)+' m':'弯后 '+Math.round(after)+' m'
    fig.title='赛道模型中心线，纵向放大显示。正坡为上坡，高差从练习起步点算到弯心。'
  }
}
