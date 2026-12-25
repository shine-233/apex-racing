// The marshal feed lists ordered, non-overlapping sectors. Read it on the
// physics step, before onLap opens results or a render recycles the feed.
const reviews=new WeakMap()
const limit=80/3.6
const fresh=()=>({seconds:0,over:0,peak:0,peakAt:null,entries:0})

function aboveLimit(v0,v1){
  if(v0===v1)return Math.abs(v0)>limit?1:0
  const low=Math.min(v0,v1),high=Math.max(v0,v1)
  const legal=Math.max(0,Math.min(high,limit)-Math.max(low,-limit))
  return Math.max(0,Math.min(1,1-legal/(high-low)))
}

function include(row,seconds,over,peak,peakAt,entry){
  row.seconds+=seconds
  row.over+=over
  if(row.peakAt===null||peak>row.peak){row.peak=peak;row.peakAt=peakAt}
  if(entry)row.entries++
}

export function recordSlowZoneStep(sim,start,dt,initialSpeed,initialClock){
  if(!sim.started||!sim.settings?.race||!(dt>0)||!Number.isFinite(dt))return
  const zones=sim.slowZoneDistance?.zones
  const length=sim.path?.track?.length,end=sim.progress
  if(!zones?.length||!(length>0)||!Number.isFinite(length)||!Number.isFinite(start)||
      !Number.isFinite(end)||!Number.isFinite(initialSpeed)||!Number.isFinite(sim.speed)||
      !Number.isFinite(initialClock)||!Number.isFinite(sim.clock)||sim.clock<=initialClock)return
  const delta=end-start
  if(delta<0||delta>=length||!Number.isSafeInteger(sim.lap)||sim.lap<1||sim.lap>30)return
  const duration=Math.min(dt,sim.clock-initialClock)
  let record=reviews.get(sim)
  if(record&&(record.path!==sim.path||record.clock>sim.clock)){
    reviews.delete(sim);record=null
  }
  if(record?.clock===sim.clock&&record.serial===sim.resetSerial)return
  // A negative starting grid position and a return across a line that
  // already counted both belong to the current official lap.
  const line=sim.lap*length
  const first=Math.floor(start/length),last=Math.floor(end/length)
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last))return
  for(let pass=first;pass<=last;pass++){
    const offset=pass*length
    const lap=sim.lap+(offset>=line?1:0)
    if(lap>sim.raceLaps)break
    for(const zone of zones){
      if(!(zone.start>=0&&zone.stop<=length&&zone.start<zone.stop))continue
      const from=offset+zone.start,to=offset+zone.stop
      if(start>=to||end<from)continue
      const enter=delta>0?Math.max(0,(from-start)/delta):0
      let leave=delta>0?Math.min(1,(to-start)/delta):1
      if(Number.isFinite(zone.until))leave=Math.min(leave,(zone.until-initialClock)/dt)
      leave=Math.min(leave,duration/dt)
      if(!(leave>enter))continue
      if(!record){
        record={path:sim.path,clock:-Infinity,until:-Infinity,serial:sim.resetSerial,rows:[],total:fresh()}
        reviews.set(sim,record)
      }
      const entry=record.serial!==sim.resetSerial||Math.abs(initialClock+enter*dt-record.until)>1e-7||
        Math.abs(start+enter*delta-record.end)>1e-5
      const v0=initialSpeed+(sim.speed-initialSpeed)*enter,v1=initialSpeed+(sim.speed-initialSpeed)*leave
      const seconds=(leave-enter)*dt,over=seconds*aboveLimit(v0,v1),peak=Math.max(Math.abs(v0),Math.abs(v1))*3.6
      const peakTime=Math.abs(v0)>=Math.abs(v1)?enter:leave
      const peakAt=Math.min(zone.stop,Math.max(zone.start,start+peakTime*delta-offset))
      const row=record.rows[lap-1]??=fresh()
      include(row,seconds,over,peak,peakAt,entry)
      include(record.total,seconds,over,peak,peakAt,entry)
      record.until=initialClock+leave*dt;record.end=start+leave*delta
      record.serial=sim.resetSerial;record.clock=sim.clock
    }
  }
}

export function slowZoneReviewData(sim){
  const record=reviews.get(sim)
  if(!sim.settings?.race||!record||sim.path!==record.path||record.clock>sim.clock)return null
  return {total:{...record.total},rows:record.rows.map(row=>({...row}))}
}

const seconds=value=>value>0&&value<.01?'不足 0.01 秒':value.toFixed(2)+' 秒'
const compliance=row=>row.over>0?'超速 '+seconds(row.over):'无超速记录'

export function slowZoneReview(sim){
  const data=slowZoneReviewData(sim)
  if(!data)return null
  const details=document.createElement('details'),summary=document.createElement('summary')
  details.id='raceSlowReview'
  summary.textContent='慢行区 · '+data.total.entries+' 次 · '+compliance(data.total)
  details.append(summary)
  const append=text=>{
    const p=document.createElement('p')
    p.textContent=text;details.append(p)
  }
  append('限速 80 km/h · 累计 '+seconds(data.total.seconds)+' · 仅统计赛程向前或静止时的表现，不影响成绩。')
  for(let i=data.rows.length-1;i>=0;i--){
    const row=data.rows[i]
    if(row)append('第 '+(i+1)+' 圈 · 区内 '+seconds(row.seconds)+' · 峰值 '+row.peak.toFixed(1)+' km/h（约 '+Math.round(row.peakAt)+' 米处） · '+compliance(row))
  }
  return details
}
