import {raceWindReadout,windVector} from './race-wind.js'

// The map uses east right, south down, even when the car turns. Keep the
// legend anchored to a single free corner. Route scanning runs on layout
// changes only, not at the vehicle physics rate.
const slots=new WeakMap()
const descriptions=new WeakMap()

// Wind is useful on demand. Give the live race description a steady value
// while allowing flag and traffic descriptions to change immediately.
export function windMapDescription(game){
  if(!game.wind||!game.settings?.race||game.finished)return ''
  const time=Number.isFinite(game.clock)?game.clock:0
  const current=descriptions.get(game)
  if(current?.wind===game.wind&&current.reset===game.resetSerial&&time>=current.time&&time-current.time<1)return current.label
  const label='风况 '+raceWindReadout(game)
  descriptions.set(game,{wind:game.wind,reset:game.resetSerial,time,label})
  return label
}

function courseClearance(points,map,x,y){
  let distance=Infinity
  let a=points[points.length-1],ax=map.mapX(a.x),ay=map.mapY(a.z)
  for(const b of points){
    const bx=map.mapX(b.x),by=map.mapY(b.z)
    const dx=bx-ax,dy=by-ay
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)))
    const squared=(x-ax-t*dx)**2+(y-ay-t*dy)**2
    distance=Math.min(distance,squared)
    ax=bx;ay=by
  }
  return Math.sqrt(distance)
}

export function windBadgeSlot(map,points,inset,displayScale){
  if(!points?.length||!(displayScale>0))return null
  const radius=Math.max(29,Math.ceil(13/displayScale))
  const margin=radius+3
  const {width,height}=map
  if(radius>48||width<5*radius||height-inset<3.5*radius)return null
  const previous=slots.get(map)
  if(previous?.radius===radius&&previous.inset===inset&&previous.points===points)return previous.slot
  let slot=null,clearance=radius+22
  for(const y of [height-margin,inset+margin])for(const x of [margin,width-margin]){
    const space=courseClearance(points,map,x,y)
    if(space>clearance){clearance=space;slot={x,y,radius}}
  }
  slots.set(map,{points,inset,radius,slot})
  return slot
}

// Let the traffic layer, nearby rings and offset chequered flag win. Do not
// move a disappearing badge to another corner as cars approach.
export function windBadgeFree({x,y,radius},placed,flag){
  for(let i=0;i<placed.length;i+=4){
    const pad=placed[i+2]===flag?3*placed[i+3]:placed[i+3]+4
    if((placed[i]-x)**2+(placed[i+1]-y)**2<(radius+pad)**2)return false
  }
  return true
}

export function windBadgeSpeed(game,vector){
  const air=game.windLoad
  const local=Number.isFinite(air?.along)&&Number.isFinite(air?.across)
  return Math.round(3.6*(local?Math.hypot(air.along,air.across):Math.hypot(vector.x,vector.z)))
}

export function drawWindBadge(ctx,map,game,inset,displayScale){
  if(!game.wind||!game.settings?.race||game.finished)return
  const slot=windBadgeSlot(map,game.path?.points,inset,displayScale)
  if(!slot||!windBadgeFree(slot,map.placed,map.flag))return
  const vector=windVector(game.wind,game.clock)
  if(!vector)return
  const speed=windBadgeSpeed(game,vector)
  if(!Number.isFinite(speed))return
  const {x,y,radius:r}=slot
  ctx.save()
  ctx.translate(x,y)
  ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI)
  ctx.fillStyle='#101b2aed';ctx.fill()
  ctx.lineWidth=2;ctx.strokeStyle='#91e5d5';ctx.stroke()
  if(speed){
    ctx.save()
    ctx.translate(0,-r*.33);ctx.rotate(Math.atan2(vector.z,vector.x))
    ctx.beginPath();ctx.moveTo(-r*.43,0);ctx.lineTo(r*.4,0)
    ctx.moveTo(r*.1,-r*.25);ctx.lineTo(r*.4,0);ctx.lineTo(r*.1,r*.25)
    ctx.lineWidth=r*.12;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();ctx.restore()
  }
  ctx.font='bold '+Math.round(.69*r)+'px Arial, sans-serif'
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#e8fff9'
  ctx.fillText(speed?String(speed):'静风',0,speed?r*.4:0,r*1.4)
  ctx.restore()
}
