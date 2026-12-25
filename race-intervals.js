// Forward crossings at identical race distances, independent of rank and frame rate.
const sessions=new WeakMap()
const slots=128
function timing(){
  const ids=new Float64Array(slots);ids.fill(-Infinity)
  return {ids,times:new Float64Array(slots),highest:-Infinity,previous:undefined,furthest:-Infinity}
}
function record(car,before,after,end,dt,spacing){
  const prior=car.previous
  car.previous=Number.isFinite(after)?after:undefined
  // A recovery can jump across a single timing line. Counting the crossed
  // lines alone would allow such a move to become a plausible live interval.
  // Allow for fast cars, route projection and small collision corrections.
  if(!Number.isFinite(before)||!Number.isFinite(after)||Math.abs(after-before)>220*dt+1||
      prior!==undefined&&Math.abs(before-prior)>1){
    car.ids.fill(-Infinity)
    // A jump supplies no trustworthy crossing. Do not reissue any marker
    // already reached at either endpoint of the interrupted segment.
    if(Number.isFinite(before))car.highest=Math.max(car.highest,Math.floor(before/spacing))
    if(Number.isFinite(after))car.highest=Math.max(car.highest,Math.floor(after/spacing))
    car.furthest=car.previous??-Infinity
    return
  }
  car.furthest=Math.max(car.furthest,before,after)
  if(after<car.furthest-0.05){
    car.ids.fill(-Infinity)
    car.highest=Math.max(car.highest,Math.floor(car.furthest/spacing))
    car.furthest=after
    return
  }
  if(after<=before)return
  const first=Math.max(0,Math.floor(before/spacing)+1)
  const last=Math.floor(after/spacing)
  if(last-first>=4)return
  for(let point=Math.max(first,car.highest+1);point<=last;point++){
    const time=end-dt*((after-point*spacing)/(after-before))
    if(time<0||time>end)continue
    const slot=point%slots
    car.ids[slot]=point;car.times[slot]=time;car.highest=point
  }
}
function activeRace(sim){return sim.settings?.race&&sim.started&&!sim.finished}

export function recordRaceIntervals(sim,before,dt){
  const track=sim.path?.track,length=track?.length,clock=sim.clock
  if(!activeRace(sim)||!(length>0)||!Number.isFinite(length)||!Number.isFinite(clock)||!sim.rivals?.length){
    sessions.delete(sim)
    return
  }
  if(!(dt>0&&dt<=.05)||clock<dt-1e-8)return
  let session=sessions.get(sim)
  if(!session||session.track!==track||session.length!==length||clock<session.clock){
    const divisions=Math.max(8,Math.round(length/80))
    session={track,length,spacing:length/divisions,player:timing(),rivals:new WeakMap(),serial:sim.resetSerial,clock:clock-dt}
    sessions.set(sim,session)
  }
  if(clock===session.clock)return
  const {spacing}=session
  const continuous=Math.abs(clock-session.clock-dt)<1e-7
  if(!continuous||session.serial!==sim.resetSerial){
    const highest=Math.max(session.player.highest,
      Number.isFinite(before)?Math.floor(before/spacing):-Infinity,
      Number.isFinite(sim.progress)?Math.floor(sim.progress/spacing):-Infinity)
    session.player=timing();session.player.highest=highest
    session.serial=sim.resetSerial
    if(!continuous)session.rivals=new WeakMap()
  }else record(session.player,before,sim.progress,clock,dt,spacing)
  session.clock=clock
  for(const rival of sim.rivals){
    if(!rival||rival.finished)continue
    let car=session.rivals.get(rival)
    // A returning rival must not inherit split times sampled before a gap.
    if(!car||Math.abs(clock-car.observedAt-dt)>1e-7){
      car=timing()
      car.orderSince=0
      session.rivals.set(rival,car)
    }
    car.observedAt=clock
    // A pass and a pass back may occur entirely between two markers.
    // Ignore centimetre-scale corrections when the cars are side by side.
    const separation=rival.distance-sim.progress
    if(Math.abs(separation)>.05){
      const order=Math.sign(separation)
      if(car.order!==undefined&&order!==car.order)car.orderSince=clock
      car.order=order
    }
    record(car,rival.previousDistance,rival.distance,clock,dt,spacing)
  }
}
// Positive means the player crossed later. Hide outdated and inverted intervals.
export function raceInterval(sim,rival){
  return readInterval(sim,rival,false,false)
}
function readInterval(sim,rival,formatted,compact){
  const session=sessions.get(sim)
  const track=sim.path?.track
  // The HUD can render before the first physics step of a new race or after
  // a step that could not be sampled. Keep those frames free of old gaps.
  if(!session||!activeRace(sim)||session.track!==track||session.length!==track?.length||
      session.serial!==sim.resetSerial||session.clock!==sim.clock||sim.reversing||!rival||rival.finished)return
  const {player,rivals,spacing}=session
  const other=rivals.get(rival)
  if(!other||other.observedAt!==sim.clock||!Number.isFinite(sim.progress)||!Number.isFinite(rival.distance))return
  const last=Math.floor(Math.min(sim.progress,rival.distance)/spacing)
  for(let point=Math.min(last,player.highest,other.highest);point>=0&&point>last-4;point--){
    const slot=point%slots
    if(player.ids[slot]!==point||other.ids[slot]!==point)continue
    const p=player.times[slot],r=other.times[slot]
    if(sim.clock-Math.min(p,r)>18||Math.min(p,r)<other.orderSince)return
    const seconds=p-r,distance=rival.distance-sim.progress
    if(distance>0&&seconds<0||distance<0&&seconds>0)return
    if(!formatted)return seconds
    const text=raceIntervalText(seconds)
    if(!distance||Math.abs(seconds)<.05)return text
    const trend=gapTrend(player,other,point,seconds,sim.clock)
    if(!trend)return text
    return text+(compact?(trend<0?'↓':'↑'):(trend<0?'（时差缩小）':'（时差扩大）'))
  }
}
// Compare the magnitude on both sides of the player. A rear interval is
// negative, so simply subtracting signed intervals would reverse its cue.
function gapTrend(player,other,point,seconds,clock){
  if(point<2)return 0
  const current=Math.abs(seconds)
  let next=current,direction=0
  for(let id=point-1;id>=point-2;id--){
    const slot=id%slots
    if(player.ids[slot]!==id||other.ids[slot]!==id)return 0
    const p=player.times[slot],r=other.times[slot],first=Math.min(p,r)
    if(first<other.orderSince||clock-first>18||(p-r)*seconds<=0)return 0
    const previous=Math.abs(p-r),change=next-previous
    if(Math.abs(change)<.05||direction*change<0)return 0
    direction=Math.sign(change)
    next=previous
  }
  return Math.abs(current-next)>=.15?direction:0
}
export function nearestRaceInterval(sim){
  if(!activeRace(sim)||!Number.isFinite(sim.progress))return
  let nearest, gap=Infinity
  for(const rival of sim.rivals??[]){
    if(!rival||rival.finished||!Number.isFinite(rival.distance))continue
    const distance=Math.abs(rival.distance-sim.progress)
    if(distance<gap){gap=distance;nearest=rival}
  }
  return raceInterval(sim,nearest)
}
export function raceIntervalText(seconds){
  if(!Number.isFinite(seconds))return ''
  const magnitude=Math.abs(seconds)
  if(magnitude<.05)return '0.0 s'
  return (seconds<0?'−':'+')+magnitude.toFixed(1)+' s'
}
export function nearbyRaceIntervals(sim,compact=false,nearestOnly=false){
  if(!activeRace(sim)||sim.reversing||!Number.isFinite(sim.progress))return ''
  let ahead,behind,alongside,aheadGap=Infinity,behindGap=Infinity
  for(const rival of sim.rivals??[]){
    if(!rival||rival.finished||!Number.isFinite(rival.distance))continue
    const gap=rival.distance-sim.progress
    if(gap>0&&gap<aheadGap){ahead=rival;aheadGap=gap}
    else if(gap<0&&-gap<behindGap){behind=rival;behindGap=-gap}
    else if(gap===0&&!alongside)alongside=rival
  }
  if(nearestOnly){
    const rival=alongside||(aheadGap<=behindGap?ahead:behind)
    const gap=readInterval(sim,rival,true,true)
    if(!gap)return ''
    return (rival===alongside?'并排':rival===ahead?'前':'后')+' '+gap.replace(' s','s')
  }
  const front=readInterval(sim,ahead,true,compact)
  const rear=readInterval(sim,behind,true,compact)
  const level=raceIntervalText(raceInterval(sim,alongside))
  return (front?' · 前车 '+front:'')+(rear?' · 后车 '+rear:'')+(level?' · 并排 '+level:'')
}
