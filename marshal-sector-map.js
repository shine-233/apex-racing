// Only station positions are static. Read flags live so a stopped car can
// promote an existing yellow sector and marshals can release it in place.
export function marshalSectors(panels,length){
  if(!Number.isFinite(length)||length<=0)return []
  const ordered=[],stations=new Set()
  for(const panel of panels){
    if(!Number.isFinite(panel?.position))continue
    const start=((panel.position%length)+length)%length
    if(stations.has(start))continue
    stations.add(start)
    ordered.push({panel,start})
  }
  ordered.sort((a,b)=>a.start-b.start)
  for(let i=0;i<ordered.length;i++){
    const sector=ordered[i]
    const next=ordered[(i+1)%ordered.length].start
    const span=next>sector.start?next-sector.start:length-sector.start+next
    // Keep the same range limit as race-caution.panelSignal for unlit posts.
    sector.span=sector.panel.lenses?span:Math.min(750,span)
    sector.stop=sector.span===span?next:(sector.start+sector.span)%length
  }
  return ordered
}

export function sectorSignal({panel},time){
  if(!(time<panel.clear)||panel.slow)return ''
  if(time<panel.blockedUntil)return 'doubleYellow'
  return panel.caution?'yellow':''
}

// A distance is measured to a signal transition, never to the incident car.
// Keep adjacent stations under the same flag together, including across zero.
export function marshalRange(sectors,length,progress,speed,time,flag,remaining=Infinity){
  if(!sectors.length||!(remaining>0)||!Number.isFinite(length)||length<=0||!Number.isFinite(time)||!Number.isFinite(progress)||!Number.isFinite(speed)||speed<0||
    (flag!=='yellow'&&flag!=='doubleYellow'))return ''
  const station=((progress%length)+length)%length
  const tolerance=Number.EPSILON*length*8,pace=Math.max(.5,speed)
  const preview=Math.min(remaining,Math.max(42,Math.min(175,speed*1.65)))
  let active=-1,entry=Infinity,exit=0
  for(let i=0;i<sectors.length;i++){
    const sector=sectors[i]
    const passed=(station-sector.start+length)%length
    if(passed<sector.span){
      if(sectorSignal(sector,time)===flag){active=i;exit=sector.span-passed}
      continue
    }
    const ahead=length-passed
    if(ahead>preview||ahead>=remaining-tolerance||ahead>=entry)continue
    // Mirror the referee's time-of-arrival gate. The sector may clear or
    // switch from double to single yellow before the driver gets there.
    if(sector.panel.caution&&sectorSignal(sector,time+ahead/pace)===flag)entry=ahead
  }
  if(active<0)return Number.isFinite(entry)?'距区间 '+Math.ceil(entry)+' m':''
  for(let step=1;step<=sectors.length;step++){
    if(exit>=remaining-tolerance)return '至终点'
    const next=(active+1)%sectors.length
    // Preserve the current post until its transition. Only merge the next
    // post if the same caution will still apply when this car reaches it.
    if(sectors[active].stop!==sectors[next].start||sectorSignal(sectors[next],time+exit/pace)!==flag)break
    if(step===sectors.length)return remaining<=length+tolerance?'至终点':'全圈警戒'
    exit+=sectors[next].span
    active=next
  }
  return '区内余 '+Math.ceil(exit-tolerance)+' m'
}
