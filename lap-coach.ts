import {containedCanvasPoint,mountPedalComparison} from './lap-coach-pedals.ts'
import {routeWindow,type CoachPath} from './lap-route.ts'
import {recordReplayTraffic,type ReplayTraffic,type RaceRivalSource} from './lap-traffic.ts'

export interface CoachCorner {name?: string, distance: number, direction?: string, turn?: number|string}
interface DriveSample {
  progress: number
  time: number
  speed: number
  brake: number
  throttle: number
  steer: number
  side?: number
  road?: {width?: number}
  path?: CoachPath
  rivals?: readonly RaceRivalSource[]
  lap: number
  resetSerial?: number
  started: boolean
  finished: boolean
  valid?: boolean
  last: number
  lastValid: boolean
  practiceTarget?: number
}
interface Point {distance: number, time: number, speed: number, brake: number, throttle: number, steer: number, side: number, halfWidth: number}
interface Lap {
  number: number
  seconds: number
  valid: boolean
  comparable: boolean
  standing: boolean
  points: (Point|undefined)[]
  braking: Point[]
  reference?: Lap
  traffic?: ReplayTraffic
}
const unit = (value: number) => Math.max(0,Math.min(1,value||0))
const finite = (value: number) => Number.isFinite(value) ? value : 0
const signed = (value: number,n = 2) => {
  const magnitude = Math.abs(value).toFixed(n)
  return (Number(magnitude)===0 ? '' : value>0 ? '+' : '−')+magnitude
}
const STANDSTILL = 6

// Accumulate the first forward crossing of equally spaced track stations. Laps
// align by distance even if the vehicle slows, stops or rolls back. Never
// interpolate across a respawn or a discontinuous progress jump.
export function createLapCoach(length: number, landmarks: readonly CoachCorner[]) {
  if (!(Number.isFinite(length)&&length>0)) return
  const bins = Math.max(1,Math.min(4096,Math.ceil(length/5))), step = length/bins
  function station(distance: number) { return (distance%length+length)%length }
  const corners = Array.from(new Map(landmarks.filter(c => Number.isFinite(c.distance)).map(c => [station(c.distance),c])).values())
    .sort((a,b) => station(a.distance)-station(b.distance))
  // Divide close turns at a shared station so the same time loss cannot be
  // credited to both. A section never wraps onto another timed lap.
  const sections = corners.map((corner,index) => {
    const at = station(corner.distance)
    const previous = index ? station(corners[index-1].distance) : undefined
    const next = index+1<corners.length ? station(corners[index+1].distance) : undefined
    const start = Math.max(Math.floor((at-130)/step),previous===undefined?0:Math.round((previous+at)/(step*2)))
    const end = Math.min(Math.ceil((at+105)/step),next===undefined?bins:Math.round((next+at)/(step*2)))
    return {index,start,end}
  })
  function cornerDeltas(item: Lap) {
    const reference = item.reference
    return sections.map(({index,start,end}) => {
      if (!reference || end<=start) return
      for (let i=start;i<=end;i++) {
        if (!Number.isFinite(item.points[i]?.time) || !Number.isFinite(reference.points[i]?.time)) return
      }
      const seconds = item.points[end]!.time-item.points[start]!.time
      const baseline = reference.points[end]!.time-reference.points[start]!.time
      if (seconds<=0 || baseline<=0) return
      return {index,start,end,seconds,baseline,delta:seconds-baseline}
    })
  }
  const history: Lap[] = []
  // Selection only affects the activity being reviewed. Racing HUD, ranking,
  // and ghost playback continue to use the original reference objects.
  function reviewChoices(item:Lap){
    if(!item.comparable)return []
    return history.filter(other=>other!==item&&other.comparable&&other.standing===item.standing&&other.number!==item.reference?.number)
  }
  function review(item:Lap,number?:number){
    if(number===undefined)return item
    const reference=reviewChoices(item).find(other=>other.number===number)
    return reference?{...item,reference}:item
  }
  let path:CoachPath|undefined
  const references: {standing?: Lap, rolling?: Lap} = {}
  let lap = 1, points = new Array<Point | undefined>(bins+1), braking: Point[] = []
  let traffic:ReturnType<typeof recordReplayTraffic>|undefined
  let next = 0, serial: number|undefined, previous: Point|undefined, spare: Point|undefined
  let passedBrake = false, standing = true, skipped = 0, liveReliable = true

  function reset(number: number, resetSerial: number|undefined, opening?: Point) {
    lap = number
    serial = resetSerial
    points = new Array<Point|undefined>(bins+1)
    traffic=undefined
    braking = []
    next = skipped = 0
    previous = spare = undefined
    passedBrake = !!opening && opening.brake>.07
    standing = !opening || opening.speed <= STANDSTILL
    liveReliable = true
    if (opening) append(opening)
  }
  function invalidateLiveLap() {
    points = new Array<Point|undefined>(bins+1)
    traffic = undefined
    braking = []
    next = skipped = 0
    previous = spare = undefined
    passedBrake = false
    liveReliable = false
  }
  function interpolate(a: Point,b: Point,distance: number) {
    const t = Math.min(1,Math.max(0,(distance-a.distance)/Math.max(1e-8,b.distance-a.distance)))
    const mix = (p:number,q:number) => p+(q-p)*t
    return {distance,time:mix(a.time,b.time),speed:mix(a.speed,b.speed),brake:mix(a.brake,b.brake),
      throttle:mix(a.throttle,b.throttle),steer:mix(a.steer,b.steer),side:mix(a.side,b.side),halfWidth:mix(a.halfWidth,b.halfWidth)}
  }
  function append(point: Point) {
    const a = previous, segment = a ? point.distance-a.distance : 0
    const continuous = !!a && point.time >= a.time && segment > 0 && segment <= Math.max(step*2,16)
    if (point.distance >= -step && point.distance < length && point.brake > .12 && !passedBrake && braking.length<512) {
      if (!a || segment>=0) {
        const onset = a && continuous && a.brake <= .12
          ? interpolate(a,point,a.distance+segment*(.12-a.brake)/Math.max(1e-9,point.brake-a.brake))
          : {...point}
        onset.brake=.12
        braking.push(onset)
      }
      passedBrake = true
    } else if (point.brake < .07) passedBrake = false
    while (next<=bins && point.distance >= next*step-1e-7) {
      const distance = next*step
      if (continuous && a.distance <= distance) points[next] = interpolate(a,point,distance)
      else if (Math.abs(point.distance-distance)<Math.min(step*.25,.6) || next===0&&point.time<.05) {
        points[next] = {...point,distance,time:next===0&&point.time<.05 ? 0 : point.time}
      } else skipped++
      next++
    }
    previous = point
    spare = a
  }
  function snapshot(drive: DriveSample,distance: number, time: number) {
    const p = spare ?? {distance:0,time:0,speed:0,brake:0,throttle:0,steer:0,side:NaN,halfWidth:NaN}
    p.distance = distance
    p.time = time
    p.speed = Math.abs(finite(drive.speed))
    p.brake = unit(drive.brake)
    p.throttle = unit(drive.throttle)
    p.steer = finite(drive.steer)
    p.side = Number.isFinite(drive.side) ? drive.side! : NaN
    const width = drive.road?.width
    p.halfWidth = Number.isFinite(width) && width!>0 ? width! : NaN
    return p
  }
  function observe(drive: DriveSample) {
    if (!drive.started || drive.finished) return
    if (drive.lap!==lap) reset(drive.lap,drive.resetSerial)
    if (drive.resetSerial!==serial) {
      const changed=serial!==undefined
      serial = drive.resetSerial
      if(changed)invalidateLiveLap()
      else {previous = spare = undefined;passedBrake = false}
    }
    const distance=drive.progress-(lap-1)*length
    if(!Number.isFinite(drive.progress)||!Number.isFinite(drive.time)||drive.time<0||
      !Number.isFinite(distance)||distance< -step||distance>length+step){
      invalidateLiveLap()
      return
    }
    if(previous&&Number.isFinite(previous.time)&&drive.time<previous.time){
      invalidateLiveLap()
      return
    }
    path??=drive.path
    if(drive.rivals?.length){
      traffic??=recordReplayTraffic(drive.rivals.length)
      traffic.add(traffic.traffic.frames.length?drive.time:0,drive.rivals)
    }
    append(snapshot(drive,distance,drive.time))
  }
  function liveKind(drive: DriveSample) {
    if (!drive.started || drive.finished || drive.valid===false || !liveReliable || drive.lap!==lap ||
      (serial!==undefined && drive.resetSerial!==serial) || !Number.isFinite(drive.progress) || !Number.isFinite(drive.time)) return
    return standing?'standing':'rolling'
  }
  function liveReference(drive: DriveSample) {
    const kind=liveKind(drive)
    return kind?references[kind]:undefined
  }
  function liveDelta(drive: DriveSample) {
    const reference=liveReference(drive)
    if (!reference) return
    const distance=drive.progress-(drive.lap-1)*length
    if (distance<0 || distance>length) return
    const position=Math.min(bins,distance/step), lower=Math.floor(position), upper=Math.ceil(position)
    const a=reference.points[lower], b=reference.points[upper]
    if (!a || !b) return
    const fraction=upper===lower?0:position-lower
    return drive.time-(a.time+(b.time-a.time)*fraction)
  }
  function finish(drive: DriveSample, official: boolean) {
    if (!Number.isFinite(drive.last) || drive.last <= 0) return
    const exit = snapshot(drive,length,drive.last)
    const entry: Point = {...exit,distance:0,time:0}
    append(exit)
    const slots = standing ? 'standing' : 'rolling'
    const valid = official && drive.lastValid
    const comparable = valid && liveReliable && !!points[0] && !!points[bins] && skipped<=Math.ceil(bins*.025)
    const practiceOpening = drive.practiceTarget != null && lap===1
    if(drive.rivals?.length)traffic?.add(drive.last,drive.rivals,true)
    const completed: Lap = {number:lap,seconds:drive.last,valid,comparable,standing,points,braking,traffic:traffic?.traffic,
      reference: comparable&&!practiceOpening ? references[slots] : undefined}
    if (!practiceOpening) {
      history.push(completed)
      if (history.length>8) history.shift()
    }
    let improved: Lap|undefined
    if (comparable&&!practiceOpening && (!references[slots] || completed.seconds < references[slots]!.seconds)) {
      improved = references[slots] = {...completed,reference:undefined,traffic:undefined}
    }
    reset(drive.lap,drive.resetSerial,entry)
    return improved
  }
  return {observe,finish,liveDelta,liveReference,liveKind,history,corners,station,step,bins,length,sections,cornerDeltas,reviewChoices,review,get path(){return path}}
}
type Coach = NonNullable<ReturnType<typeof createLapCoach>>
const theme = {now:'#2154df',reference:'#ac4c00',brake:'#c53919',white:'#f8fbff',grid:'#cbdbea',ink:'#193957'}

export function lapTelemetryCsv(item: Lap) {
  const csv = ['distance_m,time_s,speed_kmh,brake,throttle,steering_rad,reference_s,delta_s,side_m,track_width_m,reference_side_m']
  item.points.forEach((p,i) => {
    if(!p) return
    const r = item.reference?.points[i]
    csv.push([p.distance,p.time,p.speed*3.6,p.brake,p.throttle,p.steer,r?.time ?? '',r ? p.time-r.time : '',
      Number.isFinite(p.side)?p.side:'',Number.isFinite(p.halfWidth)?2*p.halfWidth:'',r&&Number.isFinite(r.side)?r.side:''].join(','))
  })
  return csv.join('\r\n')
}

export function mountLapCoach(anchor: HTMLElement, coach: Coach) {
  if (!coach.history.length) return
  const panel = document.createElement('details')
  panel.className = 'race-order'
  panel.innerHTML = `<summary>圈速复盘 · 速度、刹车与走线</summary>
    <div style="padding:8px 0">
      <label class="row" style="margin-bottom:5px;flex-wrap:wrap">已完成的圈<select data-lap style="min-width:0;max-width:100%"></select></label>
      <label class="row" data-reference-row style="margin-bottom:5px;flex-wrap:wrap" hidden>复盘参考圈<select data-reference style="min-width:0;max-width:100%"></select></label>
      <p data-information style="font-size:13px;margin:7px 0"></p>
      <button data-worst type="button" hidden style="max-width:100%;white-space:normal;margin-bottom:5px"></button>
      <label class="row" style="margin-bottom:5px;flex-wrap:wrap">跳到弯道<select data-corners style="min-width:0;max-width:100%"></select></label>
      <p data-section style="font-size:13px;margin:4px 0;font-variant-numeric:tabular-nums" hidden></p>
      <label class="row" style="margin-bottom:5px;flex-wrap:wrap">图表<select data-chart style="min-width:0;max-width:100%"><option value="speed">速度与刹车</option><option value="line">走线与赛道边界</option><option value="map">俯视轨迹回放</option></select></label>
      <div data-playback hidden><div class="buttons" style="flex-wrap:wrap"><button type="button" data-play>播放</button><select data-rate aria-label="轨迹回放速度"><option value="0.25">0.25 倍速</option><option value="0.5">0.5 倍速</option><option value="1" selected>正常速度</option><option value="2">2 倍速</option><option value="4">4 倍速</option></select><button type="button" data-skip="-2" aria-label="后退 2 秒">−2 秒</button><button type="button" data-skip="2" aria-label="前进 2 秒">+2 秒</button></div><p style="font-size:12px;margin:4px 0">蓝点为本圈，橙圈为相同用时的参考位置。可点选路线，或拖动下方里程条。弯道视图仅显示该段内的位置。</p></div>
      <p data-replay-reading role="status" hidden style="font-size:13px;margin:4px 0;font-variant-numeric:tabular-nums"></p>
      <label data-traffic-row class="row" style="flex-wrap:wrap" hidden>显示对手<select data-traffic><option value="-1">全部对手</option><option value="-2">隐藏</option></select></label>
      <canvas width="780" height="320" role="img" aria-label="按赛道距离绘制的速度、刹车和圈速差曲线" style="display:block;width:100%;height:auto;max-height:34dvh;object-fit:contain;touch-action:pan-y;cursor:crosshair;border-radius:6px"></canvas>
      <label for="lapCoachCursor" style="font-size:13px">沿赛道查看</label>
      <input id="lapCoachCursor" type="range" min="0" step="1" value="0" style="width:100%">
      <p data-reading role="status" style="font-size:13px;margin:4px 0;font-variant-numeric:tabular-nums"></p>
      <p data-braking style="font-size:12px;margin:5px 0"></p>
      <button type="button" id="lapCoachCsv">保存本圈 CSV</button>
    </div>`
  const get = <E extends Element>(key:string) => panel.querySelector<E>(key)!
  const list = get<HTMLSelectElement>('[data-lap]'), corners = get<HTMLSelectElement>('[data-corners]')
  const referenceList=get<HTMLSelectElement>('[data-reference]'),referenceRow=get<HTMLElement>('[data-reference-row]')
  const canvas = get<HTMLCanvasElement>('canvas'), cursor = get<HTMLInputElement>('input'), ctx = canvas.getContext('2d')
  const information = get<HTMLElement>('[data-information]'), reading = get<HTMLElement>('[data-reading]')
  const braking = get<HTMLElement>('[data-braking]')
  const section = get<HTMLElement>('[data-section]'), worst = get<HTMLButtonElement>('[data-worst]')
  const chart = get<HTMLSelectElement>('[data-chart]')
  const playback=get<HTMLElement>('[data-playback]'), play=get<HTMLButtonElement>('[data-play]'),rate=get<HTMLSelectElement>('[data-rate]')
  const replayReading=get<HTMLElement>('[data-replay-reading]')
  let lastReplayReading=-Infinity
  const lineOption=chart.querySelector<HTMLOptionElement>('option[value="line"]')!
  const mapOption=chart.querySelector<HTMLOptionElement>('option[value="map"]')!
  const trafficRow=get<HTMLElement>('[data-traffic-row]'),trafficField=get<HTMLSelectElement>('[data-traffic]')
  let map:ReturnType<typeof routeWindow>, frame=0, clock:number|undefined, lastUpdate=0
  const lineMode = () => chart.value==='line' && !lineOption.disabled
  let deltas: ReturnType<Coach['cornerDeltas']> = []
  const distance = (i:number) => Math.round(i*coach.step)+' m'
  cursor.max = String(coach.bins)
  let selected = coach.history.length-1, cursorIndex = 0, url = '', revoke = 0
  let range: [number,number] = [0,coach.bins]
  let maxSpeed = 1, maxDelta = .5, maxAcross = 1
  const X = 57,Y = 33, W = 703,H = 150, Z = 214,D = 54
  const label = (c: CoachCorner) => [c.turn ? 'T'+c.turn : '',c.name,Math.round(coach.station(c.distance))+' m'].filter(Boolean).join(' · ')
  corners.add(new Option('整圈',''))
  coach.corners.forEach((c,i) => corners.add(new Option(label(c),String(i))))
  coach.history.forEach((lap,i) => list.add(new Option('第 '+lap.number+' 圈 · '+lap.seconds.toFixed(3)+' s'+(lap.valid?'':' · 无效'),String(i))))
  list.value = String(selected)
  let activeLap=coach.history[selected]
  const lap = () => activeLap
  function draw() {
    if (!ctx) return
    if (map) {map.draw(ctx,clock??lap().points[cursorIndex]?.time,Number(trafficField.value));return}
    const item = lap(), reference = item.reference, n = Math.max(1,range[1]-range[0])
    const at = (i:number) => X+(i-range[0])*W/n
    const across = (meters:number) => Y+H*.5*(1+meters/maxAcross)
    const line = lineMode()
    {
      ctx.fillStyle = theme.white;ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.strokeStyle = theme.grid;ctx.fillStyle = theme.ink;ctx.font = '12px system-ui'
      for (let i=0;i<=4;i++) {
        const x = X+i*W/4, y = Y+i*H/4
        ctx.beginPath();ctx.moveTo(x,Y);ctx.lineTo(x,Y+H);ctx.moveTo(x,Z);ctx.lineTo(x,Z+D);ctx.stroke()
        ctx.beginPath();ctx.moveTo(X,y);ctx.lineTo(X+W,y);ctx.stroke()
        ctx.fillText(line ? (i===2?'中线':(i<2?'左 ':'右 ')+(maxAcross*Math.abs(i-2)/2).toFixed(1)) : Math.round(maxSpeed*(1-i/4)*3.6)+'',line?4:18,y+4)
        ctx.textAlign = i===0?'left':i===4?'right':'center'
        ctx.fillText(distance(range[0]+n*i/4),x,295)
        ctx.textAlign = 'left'
      }
      ctx.fillText(line?'横向 m':'km/h',line?4:17,17)
      ctx.fillStyle = theme.now;ctx.fillText(line?'本圈走线':'本圈速度',X,17)
      ctx.fillStyle = theme.reference;if(reference) ctx.fillText(line?'参考圈走线':'参考圈速度',X+91,17)
      ctx.fillStyle = theme.brake;ctx.fillText('红条为本圈刹车量',X+(reference?193:91),17)
      if (line) {
        ctx.fillStyle = theme.ink;ctx.fillText('灰线为路缘 · 上方为赛道左侧',X+355,17)
      }
      for (let i=range[0];i<range[1];i++) {
        const p = item.points[i]
        if (!p || p.brake<.02) continue
        ctx.fillStyle = 'rgba(203,71,27,'+(p.brake*.47)+')'
        ctx.fillRect(at(i),Y,Math.max(1,W/n),H)
      }
    }
    const graph = (color:string,dash:number[], line:(i:number)=>number|undefined) => {
      ctx.strokeStyle = color;ctx.lineWidth = 2;ctx.setLineDash(dash);ctx.beginPath()
      let pen = false
      for(let i=range[0];i<=range[1];i++) {
        const y = line(i)
        if (y===undefined || !Number.isFinite(y)) { pen = false; continue }
        if (pen) ctx.lineTo(at(i),y)
        else ctx.moveTo(at(i),y)
        pen = true
      }
      ctx.stroke();ctx.setLineDash([]);ctx.lineWidth=1
    }
    if (line) {
      graph('#8295a6',[],i => item.points[i] ? across(-item.points[i]!.halfWidth) : undefined)
      graph('#8295a6',[],i => item.points[i] ? across(item.points[i]!.halfWidth) : undefined)
      graph('#7899ae',[3,4],() => across(0))
    }
    const ordinate = (p: Point|undefined) => !p ? undefined : line ? across(p.side) : Y+H*(1-p.speed/maxSpeed)
    graph(theme.now,[],i => ordinate(item.points[i]))
    if (reference) {
      graph(theme.reference,[5,3],i => ordinate(reference.points[i]))
      ctx.fillStyle = theme.ink;ctx.fillText('时差 s',10,Z-6)
      ctx.fillText('+'+maxDelta.toFixed(1),18,Z+5);ctx.fillText('−'+maxDelta.toFixed(1),18,Z+D+3)
      ctx.strokeStyle = theme.grid;ctx.beginPath();ctx.moveTo(X,Z+D/2);ctx.lineTo(X+W,Z+D/2);ctx.stroke()
      graph(theme.now,[],i => item.points[i]&&reference.points[i] ? Z+D/2-(item.points[i]!.time-reference.points[i]!.time)*D/(2*maxDelta) : undefined)
    } else {
      ctx.fillStyle = theme.ink;ctx.fillText('同类型有效圈完成后，这里显示和此前最佳圈的累计时差。',X,Z+25)
    }
    const mark = at(cursorIndex)
    ctx.strokeStyle = theme.ink;ctx.beginPath();ctx.moveTo(mark,Y);ctx.lineTo(mark,Z+D);ctx.stroke()
  }
  function read() {
    const item = lap(), p = item.points[cursorIndex], r = item.reference?.points[cursorIndex]
    cursor.setAttribute('aria-valuetext',distance(cursorIndex))
    reading.textContent = distance(cursorIndex) + (p ? ' · '+Math.round(p.speed*3.6)+' km/h · 刹车 '+Math.round(p.brake*100)+'% · 油门 '+Math.round(p.throttle*100)+'%' : ' · 此处没有连续采样') +
      (p&&r ? ' · 较参考 '+signed(p.time-r.time,3)+' s · 速度差 '+signed((p.speed-r.speed)*3.6,1)+' km/h' : '')
    if (lineMode() && p) {
      const sideLabel = (v: number) => Math.abs(v)<.005 ? '居中' : (v<0?'偏左 ':'偏右 ')+Math.abs(v).toFixed(2)+' m'
      reading.textContent += Number.isFinite(p.side) ? ' · 本圈'+sideLabel(p.side) : ' · 走线未采样'
      if (r && Number.isFinite(r.side)) reading.textContent += ' · 参考圈'+sideLabel(r.side)
      if (Number.isFinite(p.halfWidth)) reading.textContent += ' · 路宽 '+(2*p.halfWidth).toFixed(1)+' m'
    }
    canvas.setAttribute('aria-label',map?'赛道俯视走线和同用时参考位置':lineMode()?'按里程展开的车身中心走线、道路边界、刹车和累计时差':'按赛道距离绘制的速度、刹车和圈速差曲线')
    updateReplayReading(performance.now())
    draw()
  }
  function updateReplayReading(now:number, force=false) {
    if(!map||(!force&&frame&&now-lastReplayReading<160))return
    const time=clock??lap().points[cursorIndex]?.time
    const position=time===undefined?undefined:map.timing(time,Number(trafficField.value))
    const relation=(meters:number)=>Math.abs(meters)<.05?'并行':(meters>0?'领先 ':'落后 ')+Math.abs(meters).toFixed(1)+' m'
    let message=time===undefined?'此处没有连续采样':'本圈 '+time.toFixed(2)+' 秒'
    if(position?.gap!==undefined)message+=' · 相对参考 '+relation(position.gap)
    if(position?.rivalGap!==undefined&&position.rival){
      message+=' · 对手 '+(position.rival.index+1)+' '+(position.rival.finished?'已冲线':relation(position.rivalGap))
    }
    replayReading.textContent=message
    lastReplayReading=now
  }
  function stop(keepTime=false){
    cancelAnimationFrame(frame);frame=0
    if(!keepTime)clock=undefined
    play.textContent='播放';reading.setAttribute('aria-live','polite');replayReading.setAttribute('aria-live','polite')
  }
  function switchChart(){
    stop();map=undefined
    if (chart.value==='map' && coach.path && !mapOption.disabled) {
      map=routeWindow(coach.path,lap(),range,coach.step,canvas.width,460)
      if (!map)chart.value='speed'
    }
    playback.hidden=!map
    replayReading.hidden=!map
    trafficRow.hidden=!map||!lap().traffic?.frames.length
    const height=map?460:320
    if(canvas.height!==height)canvas.height=height
    read()
  }
  function advance(now:number){
    if(!map||clock===undefined||!panel.open||!panel.isConnected||document.hidden||!panel.closest('dialog[open]')){stop(true);return}
    clock=Math.min(map.last.time,clock+Math.max(0,now-lastUpdate)*Number(rate.value)/1000)
    lastUpdate=now
    const position=map.position(clock)
    if(!position){stop();read();reading.textContent+=' · 采样中断，回放已暂停。';return}
    const index=Math.round(position.index)
    if(cursorIndex!==index){cursorIndex=index;cursor.value=String(index);read()}
    else {updateReplayReading(now);draw()}
    if(clock>=map.last.time){stop();read();return}
    frame=requestAnimationFrame(advance)
  }
  play.onclick=()=>{
    if(!map)return
    if(frame){stop(true);return}
    clock??=lap().points[cursorIndex]?.time
    if(clock===undefined||clock>=map.last.time)clock=map.first.time
    lastUpdate=performance.now();play.textContent='暂停回放';reading.setAttribute('aria-live','off');replayReading.setAttribute('aria-live','off')
    frame=requestAnimationFrame(advance)
  }
  for(const button of panel.querySelectorAll<HTMLButtonElement>('[data-skip]')){
    button.onclick=()=>{
      if(!map)return
      stop(true)
      const from=clock??lap().points[cursorIndex]?.time??map.first.time
      const target=Math.max(map.first.time,Math.min(map.last.time,from+Number(button.dataset.skip)))
      const position=map.position(target)
      if(!position){replayReading.textContent='目标时间缺少连续采样。可拖动里程条跳过缺测区。';return}
      clock=target;cursorIndex=Math.round(position.index);cursor.value=String(cursorIndex);read()
    }
  }
  const pedalComparison=mountPedalComparison(panel,()=>{
    const item=lap(),corner=corners.value?coach.corners[Number(corners.value)]:undefined
    const interval=corner?coach.sections[Number(corners.value)]:undefined
    return {points:item.points,reference:item.reference?.points,range,step:coach.step,marker:corner?coach.station(corner.distance):undefined,end:interval?.end,cursor:cursorIndex}
  },index=>{stop();cursorIndex=index;cursor.value=String(index);read();pedalComparison.refresh()})
  panel.addEventListener('toggle',()=>{if(!panel.open)stop(true)})
  function chooseCorner() {
    const corner = corners.value ? coach.corners[Number(corners.value)] : undefined
    const meter = corner ? coach.station(corner.distance) : undefined
    const interval = corner ? coach.sections[Number(corners.value)] : undefined
    range = interval && interval.end>interval.start ? [interval.start,interval.end] : [0,coach.bins]
    cursor.min = String(range[0]);cursor.max = String(range[1])
    cursorIndex = meter===undefined ? range[0] : Math.round(meter/coach.step)
    cursor.value = String(cursorIndex)
    pedalComparison.refresh()
    const item = lap()
    section.hidden = !corner || !item.reference
    const comparison = interval && deltas[interval.index]
    section.textContent = comparison ? distance(comparison.start)+' 至 '+distance(comparison.end)+' · 本圈 '+comparison.seconds.toFixed(3)+' s · 参考 '+comparison.baseline.toFixed(3)+' s · 弯段用时差 '+signed(comparison.delta,3)+' s' : '该弯段采样不足，无法计算用时差。'
    if (meter!==undefined) {
      const start = (i:Lap|undefined) => i?.braking.find(p => p.distance<meter && meter-p.distance<=120)
      const p = start(item), r = start(item.reference)
      const notes = p ? '本圈在弯前 '+Math.round(meter-p.distance)+' m 开始刹车（'+Math.round(p.speed*3.6)+' km/h）' : '本圈未在弯前 120 m 内记录到新的刹车动作'
      braking.textContent = notes+(p&&r?'。起点比参考圈'+(p.distance<=r.distance?'早':'晚')+' '+Math.round(Math.abs(p.distance-r.distance))+' m':'')+'。'
    } else braking.textContent = '选择弯道可查看弯前刹车位置。红条显示制动比例。'
    maxSpeed = 1;maxDelta=.5;maxAcross=1
    for (let i=range[0];i<=range[1];i++) {
      const p=item.points[i], r=item.reference?.points[i]
      maxSpeed=Math.max(maxSpeed,p?.speed??0,r?.speed??0)
      if (p) maxAcross=Math.max(maxAcross,Math.abs(finite(p.side)),finite(p.halfWidth))
      if (r) maxAcross=Math.max(maxAcross,Math.abs(finite(r.side)))
      if (p&&r) maxDelta=Math.max(maxDelta,Math.abs(p.time-r.time))
    }
    maxAcross = Math.ceil(maxAcross+.25)
    switchChart()
  }
  function applyReference(keepPosition=false) {
    const position=cursorIndex
    const chosen=referenceList.value?Number(referenceList.value):undefined
    activeLap=coach.review(coach.history[selected],chosen)
    const item = lap()
    deltas = coach.cornerDeltas(item)
    lineOption.disabled = !item.points.some(p => p && Number.isFinite(p.side))
    mapOption.disabled=lineOption.disabled||!coach.path
    if(chart.value==='line'&&lineOption.disabled||chart.value==='map'&&mapOption.disabled)chart.value='speed'
    let loss: typeof deltas[number]
    for (const [index,value] of deltas.entries()) {
      corners.options[index+1].text = label(coach.corners[index])+(value ? ' · '+signed(value.delta,3)+' s' : '')
      if (value && value.delta>=.0005 && (!loss || value.delta>loss.delta)) loss = value
    }
    worst.hidden = !loss
    if (loss) {
      const top = loss
      worst.textContent = '失时最多 · '+label(coach.corners[top.index])+' · '+signed(top.delta,3)+' s'
      worst.onclick = () => { corners.value=String(top.index); chooseCorner(); corners.focus() }
    } else worst.onclick = null
    const status = item.valid ? item.comparable?'有效全圈':'有效圈 · 采样不完整':'圈速不参与比较'
    const description=item.reference?' · '+(chosen===undefined?'此前最佳':'手选参考')+'第 '+item.reference.number+' 圈 · 整圈差 '+signed(item.seconds-item.reference.seconds,3)+' s':' · 未选择参考圈'
    information.textContent = status+' · '+(item.standing?'静止起步':'滚动起步')+description+'。每 '+coach.step.toFixed(1)+' m 采样。'
    chooseCorner()
    pedalComparison.refresh()
    if(keepPosition&&position>=range[0]&&position<=range[1]){cursorIndex=position;cursor.value=String(position);read()}
  }
  function select(){
    selected=Number(list.value)
    const item=coach.history[selected],alternatives=coach.reviewChoices(item)
    const count=item.traffic?.size??0
    if(trafficField.options.length!==count+2){
      trafficField.options.length=2
      for(let index=0;index<count;index++)trafficField.add(new Option('对手 '+(index+1),String(index)))
      trafficField.value='-1'
    }
    const automatic=item.reference
    referenceList.replaceChildren(new Option(automatic?'此前最佳 · 第 '+automatic.number+' 圈 · '+automatic.seconds.toFixed(3)+' s':'仅看本圈',''))
    for(const candidate of alternatives){
      referenceList.add(new Option('第 '+candidate.number+' 圈 · '+candidate.seconds.toFixed(3)+' s',String(candidate.number)))
    }
    referenceRow.hidden=!alternatives.length
    applyReference()
  }
  cursor.oninput = () => {stop();cursorIndex=cursor.valueAsNumber;read();pedalComparison.refresh()}
  list.onchange=select; corners.onchange=()=>{chooseCorner();pedalComparison.refresh()}
  referenceList.onchange=()=>applyReference(true)
  chart.onchange=switchChart
  trafficField.onchange=()=>{updateReplayReading(performance.now(),true);draw()}
  canvas.addEventListener('click', event => {
    const box = canvas.getBoundingClientRect()
    const point=containedCanvasPoint(event.clientX-box.left,event.clientY-box.top,box,canvas)
    if(!point)return
    stop()
    const {x,y}=point
    const t = Math.max(0,Math.min(1,(x-X)/W))
    cursorIndex = map?map.nearest(x,y,cursorIndex):Math.round(range[0]+t*(range[1]-range[0]))
    cursor.value = String(cursorIndex);read()
  })
  function release() { clearTimeout(revoke); if(url) URL.revokeObjectURL(url);url='' }
  get<HTMLButtonElement>('#lapCoachCsv').onclick = () => {
    release()
    const item = lap()
    url = URL.createObjectURL(new Blob([lapTelemetryCsv(item)],{type:'text/csv;charset=utf-8'}))
    const compared=item.reference?'-vs-'+item.reference.number:''
    const link = document.createElement('a');link.href=url;link.download='lap-'+item.number+compared+'-telemetry.csv';link.click()
    revoke = window.setTimeout(release,15000)
  }
  anchor.after(panel)
  panel.closest('dialog')?.addEventListener('close',()=>{stop();release()},{once:true})
  select()
  return panel
}
