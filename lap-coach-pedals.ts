interface PedalSample {distance: number, throttle: number, brake: number}
type Samples = readonly (PedalSample|undefined)[]
const chartLeft=57, chartSpan=703

// Two consecutive stations prevent a rev match or one-sample spike from
// being classified as a return to sustained acceleration. A missing sample
// makes the first opening uncertain. Never infer one across a reset.
export function exitThrottle(points: Samples, start: number, end: number) {
  let previous: PedalSample|undefined,before: PedalSample|undefined
  for(let i=start;i<=end;i++) {
    const p=points[i]
    if (!p || !Number.isFinite(p.brake) || !Number.isFinite(p.throttle)) return
    if (p.throttle>=.85 && p.brake<.07) {
      if (previous) {
        if(!before||!Number.isFinite(before.distance)||!Number.isFinite(previous.distance)||previous.distance<=before.distance)return previous.distance
        let fraction=0
        if(before.throttle<.85&&previous.throttle>=.85){
          fraction=Math.max(fraction,(.85-before.throttle)/(previous.throttle-before.throttle))
        }
        if(before.brake>=.07&&previous.brake<.07){
          fraction=Math.max(fraction,(before.brake-.07)/(before.brake-previous.brake))
        }
        return before.distance+(previous.distance-before.distance)*Math.max(0,Math.min(1,fraction))
      }
      previous=p
    } else {before=p;previous=undefined}
  }
}

export function exitThrottleNotes(points: Samples, reference: Samples|undefined, marker: number, step: number, end: number) {
  const start=Math.ceil(marker/step)
  if (start>=end) return ''
  function describe(label:string, value:number|undefined) {
    if (value===undefined) return label+'未确认持续大油门'
    return label+(value<=marker+1e-6?'在弯标处已达标':'在弯标后约 '+Math.round(value-marker)+' m 达标')
  }
  const here=exitThrottle(points,start,end)
  const parts=[describe('本圈',here)]
  if (reference) {
    const there=exitThrottle(reference,start,end)
    parts.push(describe('参考圈',there))
    if (here!==undefined && there!==undefined && here>start*step && there>start*step) {
      const gap=Math.round(Math.abs(here-there))
      parts.push(gap?'本圈'+(here<there?'早 ':'晚 ')+gap+' m':'两圈在同一采样点达标')
    }
  }
  return parts.join('，')+'。需连续两点确认，起点按 85% 油门和 7% 刹车阈值插值。'
}

export function pedalCursorForKey(key:string,cursor:number,range:readonly [number,number]):number|undefined {
  const [first,last]=range
  if(key==='Home')return first
  if(key==='End')return last
  const amount=key==='PageUp'?10:key==='PageDown'?-10:key==='ArrowRight'||key==='ArrowUp'?1:key==='ArrowLeft'||key==='ArrowDown'?-1:undefined
  if(amount===undefined)return
  return Math.max(first,Math.min(last,cursor+amount))
}

export function containedCanvasPoint(x:number,y:number,box:Pick<DOMRect,'width'|'height'>,
  bitmap:Pick<HTMLCanvasElement,'width'|'height'>) {
  // The canvas uses centered object-fit:contain. Clicks in the letterbox
  // should neither shift the scale nor select an endpoint.
  const scale=Math.min(box.width/bitmap.width,box.height/bitmap.height)
  if(!Number.isFinite(scale)||scale<=0)return
  const u=(x-(box.width-bitmap.width*scale)/2)/scale
  const v=(y-(box.height-bitmap.height*scale)/2)/scale
  if(!Number.isFinite(u)||!Number.isFinite(v)||u<0||u>bitmap.width||v<0||v>bitmap.height)return
  return {x:u,y:v}
}

export function pedalCursorForPoint(x:number,y:number,box:Pick<DOMRect,'width'|'height'>,
  bitmap:Pick<HTMLCanvasElement,'width'|'height'>,range:readonly [number,number]) {
  const point=containedCanvasPoint(x,y,box,bitmap)
  if(!point)return
  const ratio=Math.max(0,Math.min(1,(point.x-chartLeft)/chartSpan))
  const [first,last]=range
  return Math.round(first+ratio*(last-first))
}

export function drawPedalTraces(ctx:CanvasRenderingContext2D, points:Samples, reference:Samples|undefined,
  range:readonly [number,number], at:(i:number)=>number, step:number,
  theme:{now:string,reference:string,white:string,ink:string,grid:string},cursor?:number) {
  const [first,last]=range
  const left=at(first),right=at(last),height=61
  const rows=[{name:'刹车',key:'brake',top:33},{name:'油门',key:'throttle',top:122}] as const
  ctx.save()
  ctx.fillStyle=theme.white;ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
  ctx.font='13px system-ui';ctx.textAlign='left';ctx.fillStyle=theme.now
  ctx.fillText('本圈 · 实线',left,17)
  if(reference) {ctx.fillStyle=theme.reference;ctx.fillText('参考圈 · 虚线',left+105,17)}
  ctx.strokeStyle=theme.grid;ctx.fillStyle=theme.ink
  for(let i=0;i<5;i++) {
    const station=first+(last-first)*i/4,x=at(station)
    ctx.beginPath();ctx.moveTo(x,33);ctx.lineTo(x,94);ctx.moveTo(x,122);ctx.lineTo(x,183)
    ctx.moveTo(x,214);ctx.lineTo(x,268);ctx.stroke()
    ctx.textAlign=i===0?'left':i===4?'right':'center'
    ctx.fillText(Math.round(station*step)+' m',x,295)
  }
  ctx.textAlign='left'
  for (const {name,key,top} of rows) {
    ctx.fillStyle=theme.ink;ctx.fillText(name,8,top+height/2+4)
    ctx.fillText('100%',8,top+4);ctx.fillText('0%',16,top+height+4)
    ctx.strokeStyle=theme.grid;ctx.lineWidth=1
    for (const level of [0,.5,1]) {
      const y=top+level*height
      ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke()
    }
    function trace(samples:Samples, color:string, dash:number[]) {
      ctx.strokeStyle=color;ctx.setLineDash(dash);ctx.lineWidth=2.2;ctx.beginPath()
      let connected=false
      for (let i=first;i<=last;i++) {
        const value=samples[i]?.[key]
        if (value===undefined || !Number.isFinite(value)) {connected=false;continue}
        const normalized=Math.max(0,Math.min(1,value)); const y=top+(1-normalized)*height
        if (connected)ctx.lineTo(at(i),y)
        else ctx.moveTo(at(i),y)
        connected=true
      }
      ctx.stroke();ctx.setLineDash([])
    }
    trace(points,theme.now,[])
    if (reference)trace(reference,theme.reference,[6,4])
  }
  if(cursor!==undefined) {
    const x=at(Math.max(first,Math.min(last,cursor)))
    ctx.strokeStyle=theme.ink;ctx.lineWidth=1.5;ctx.setLineDash([]);ctx.beginPath()
    ctx.moveTo(x,26);ctx.lineTo(x,272);ctx.stroke()
  }
  ctx.restore()
}

export function mountPedalComparison(anchor:HTMLElement,
  getData:()=>{points:Samples,reference:Samples|undefined,range:readonly [number,number],step:number,marker:number|undefined,end:number|undefined,cursor:number}|undefined,
  onCursor:(index:number)=>void){
  const row=document.createElement('section')
  row.setAttribute('data-pedal-comparison','')
  row.innerHTML='<label class="row" style="margin-bottom:5px;flex-wrap:wrap">图表<select data-pedal-chart><option value="speed">速度与刹车</option><option value="pedals">刹车与油门对照</option></select></label><canvas width="780" height="320" role="slider" tabindex="0" aria-orientation="horizontal" aria-label="踏板图采样位置" style="display:block;width:100%;height:auto;max-height:34dvh;object-fit:contain;touch-action:pan-y;cursor:crosshair;border-radius:6px"></canvas><p data-pedal-position style="font-size:13px;margin:4px 0"></p><p data-pedal-exit style="font-size:12px;margin:5px 0"></p>'
  anchor.append(row)
  const chart=row.querySelector<HTMLSelectElement>('[data-pedal-chart]')!
  const canvas=row.querySelector<HTMLCanvasElement>('canvas')!,ctx=canvas.getContext('2d')
  const position=row.querySelector<HTMLElement>('[data-pedal-position]')!
  const exit=row.querySelector<HTMLElement>('[data-pedal-exit]')!
  const theme={now:'#2154df',reference:'#ac4c00',white:'#f8fbff',ink:'#193957',grid:'#cbdbea'}
  function render(){
    const data=getData()
    if(!data){chart.disabled=true;canvas.hidden=true;position.textContent='';exit.textContent='';return}
    chart.disabled=false
    const [first,last]=data.range
    const cursor=Math.max(first,Math.min(last,data.cursor))
    canvas.setAttribute('aria-valuemin',String(Math.round(first*data.step)))
    canvas.setAttribute('aria-valuemax',String(Math.round(last*data.step)))
    canvas.setAttribute('aria-valuenow',String(Math.round(cursor*data.step)))
    canvas.setAttribute('aria-valuetext',Math.round(cursor*data.step)+' m，使用方向键移动，Page Up 或 Page Down 跳过 10 个采样点')
    canvas.hidden=chart.value!=='pedals'
    position.hidden=chart.value!=='pedals'
    if(chart.value!=='pedals'){
      exit.hidden=true
      return
    }
    const at=(index:number)=>chartLeft+(index-first)*chartSpan/Math.max(1,last-first)
    if(ctx)drawPedalTraces(ctx,data.points,data.reference,data.range,at,data.step,theme,cursor)
    const current=data.points[cursor],baseline=data.reference?.[cursor]
    position.textContent=Math.round(cursor*data.step)+' m'+(current?' · 本圈刹车 '+Math.round(current.brake*100)+'% · 油门 '+Math.round(current.throttle*100)+'%':' · 此处采样缺失')+
      (current&&baseline?' · 参考圈刹车 '+Math.round(baseline.brake*100)+'% · 油门 '+Math.round(baseline.throttle*100)+'%':'')
    exit.textContent=data.marker!==undefined&&data.end!==undefined?exitThrottleNotes(data.points,data.reference,data.marker,data.step,data.end):'选择弯道可比较弯前刹车与出弯持续油门。'
    exit.hidden=false
    canvas.setAttribute('aria-label',data.reference?'刹车与油门踏板输入，本圈蓝色实线，参考圈橙色虚线':'本圈刹车与油门踏板输入')
  }
  chart.onchange=render
  const keydown=(event:KeyboardEvent)=>{
    const data=getData()
    if(!data)return
    const next=pedalCursorForKey(event.key,data.cursor,data.range)
    if(next===undefined)return
    event.preventDefault();onCursor(next)
  }
  canvas.addEventListener('keydown',keydown)
  const click=(event:MouseEvent)=>{
    const data=getData()
    if(!data||canvas.hidden)return
    const box=canvas.getBoundingClientRect()
    const index=pedalCursorForPoint(event.clientX-box.left,event.clientY-box.top,box,canvas,data.range)
    if(index!==undefined)onCursor(index)
  }
  canvas.addEventListener('click',click)
  const scrub=(event:PointerEvent)=>{
    const data=getData(); if(!data||canvas.hidden)return
    const box=canvas.getBoundingClientRect()
    const index=pedalCursorForPoint(event.clientX-box.left,event.clientY-box.top,box,canvas,data.range)
    if(index!==undefined)onCursor(index)
  }
  const pointerdown=(event:PointerEvent)=>{ if(canvas.hidden)return; canvas.setPointerCapture?.(event.pointerId); scrub(event) }
  const pointermove=(event:PointerEvent)=>{ if(event.buttons!==0)scrub(event) }
  canvas.addEventListener('pointerdown',pointerdown)
  canvas.addEventListener('pointermove',pointermove)
  render()
  return {refresh:render,destroy(){
    chart.onchange=null
    canvas.removeEventListener('keydown',keydown)
    canvas.removeEventListener('click',click)
    canvas.removeEventListener('pointerdown',pointerdown)
    canvas.removeEventListener('pointermove',pointermove)
    row.remove()
  }}
}

