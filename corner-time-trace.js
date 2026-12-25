// Preserve the two endpoints and both extrema per distance bucket. Compact
// only when full. Buckets double along the same grid, so later passes never
// need an extremum discarded by an earlier pass. On flat stretches retain
// the earliest minimum and latest maximum to preserve the span.
const capacity=65
function compact(trace,spacing){
  const {points}=trace,origin=points[0].station
  const distance=points.at(-1).station-origin
  let width=trace.width
  while(distance>16*width)width*=2
  trace.width=width
  let write=1,read=1
  // The old endpoint becomes interior when the incoming gate is appended.
  while(read<points.length){
    let minimum=points[read],maximum=minimum
    const bucket=Math.floor((minimum.station-origin-spacing)/width)
    read++
    while(read<points.length&&Math.floor((points[read].station-origin-spacing)/width)===bucket){
      const point=points[read++]
      if(point.seconds<minimum.seconds)minimum=point
      if(point.seconds>=maximum.seconds)maximum=point
    }
    points[write++]=minimum.station<maximum.station?minimum:maximum
    if(minimum!==maximum)points[write++]=minimum.station<maximum.station?maximum:minimum
  }
  points.length=write
}
export function appendTimeTrace(segment,station,seconds,spacing,deltaMs){
  if(!Number.isFinite(station)||!Number.isFinite(seconds)||!(spacing>0&&Number.isFinite(spacing)))return
  const trace=segment.trace??={points:[],width:spacing},points=trace.points
  if(points.length&&station<=points.at(-1).station)return
  if(points.length>=capacity)compact(trace,spacing)
  const point={station,seconds}
  if(Number.isSafeInteger(deltaMs))point.deltaMs=deltaMs
  points.push(point)
}
export function copyTimeTrace(segment){
  const points=segment.trace?.points
  if(!segment.interval||segment.timingInvalid||!points||points.length<3||
     points[0].station!==segment.interval.start||points.at(-1).station!==segment.interval.end)return null
  return points.map(point=>({...point}))
}
const splitText=delta=>delta===0?'持平':(delta<0?'快 ':'慢 ')+(Math.abs(delta)/1000).toFixed(3)+' s'
export function timeTraceSummary(points){
  if(!points||points.length<3)return ''
  const middle=(points[0].station+points.at(-1).station)/2
  let split=points[1]
  for(let i=2;i<points.length-1;i++)if(Math.abs(points[i].station-middle)<Math.abs(split.station-middle))split=points[i]
  const first=split.deltaMs??Math.round(split.seconds*1000)
  const total=points.at(-1).deltaMs??Math.round(points.at(-1).seconds*1000)
  return '以 '+split.station+' m 为界　前段'+splitText(first)+'　后段'+splitText(total-first)
}
export function renderTimeTrace(points,document){
  const summary=timeTraceSummary(points)
  if(!summary||!document?.createElementNS)return
  const svg=(tag,attrs)=>{
    const element=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [name,value] of Object.entries(attrs))element.setAttribute(name,String(value))
    return element
  }
  const panel=document.createElement('div')
  const title=document.createElement('div')
  title.textContent=summary
  const path=svg('svg',{viewBox:'0 0 380 62',role:'img','aria-label':'相对上一圈的累计时差，曲线上升代表本圈用时更少。'+summary})
  path.style.cssText='display:block;width:100%;max-width:520px;margin:.25em 0'
  const start=points[0].station,end=points.at(-1).station
  const scale=Math.max(.01,...points.map(p=>Math.abs(p.seconds)))
  const x=station=>42+332*(station-start)/(end-start)
  const y=seconds=>31+24*seconds/scale
  path.append(svg('path',{d:'M42 7H374V55H42Z',fill:'currentColor',opacity:.05}))
  path.append(svg('path',{d:'M42 31H374',stroke:'currentColor',opacity:.6,'stroke-dasharray':'4 3'}))
  for(const [text,pos] of [['快',14],['持平',35],['慢',55]]){
    const label=svg('text',{x:34,y:pos,'text-anchor':'end',fill:'currentColor','font-size':12})
    label.textContent=text;path.append(label)
  }
  const coords=points.map(p=>x(p.station).toFixed(2)+','+y(p.seconds).toFixed(2))
  path.append(svg('polyline',{points:coords.join(' '),stroke:'currentColor',fill:'none','stroke-width':2,'stroke-linejoin':'round'}))
  const endPoint=points.at(-1)
  path.append(svg('circle',{cx:x(endPoint.station),cy:y(endPoint.seconds),r:3,fill:'currentColor'}))
  panel.append(title,path)
  return panel
}
