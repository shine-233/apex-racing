import {eventLaps} from './race-format.js'
import {drawWindBadge,windMapDescription} from './race-wind-map.js'
import {marshalSectors,marshalRange,sectorSignal} from './marshal-sector-map.js'
import {isFinalRaceLap} from './race-final-lap.js'
import {displayedTrackSignal} from './race-caution.js'
import {nearbyRaceIntervals} from './race-intervals.js'
import {playerBlueFlagGap} from './lapping-flags.js'
import {chaseChange,finalCornerGuide,flankStatus,formatRaceTime,liveTraffic,mapRivalMarker,nearbyLapGap,nearbyRaceRelation,nearbyRoles,nearDistanceLabel,overlappingRoads,possibleRank,practiceBrakeFeedback,practiceGoal,practiceOutcome,practiceReferenceLabel,practiceSpeeds,practiceTargetInfo,practiceTemporary,practiceTimeChange,previousBrakeDistance,raceDistanceLeft,raceFieldSize,finishMapDriver,raceFinishStatus,raceFinishTime,raceLapIssue,raceRunIn,recordNearby,repeatedStarts,repeatedTimingLine,returnLineNotice,reverseMotion,rivalLineGap,sideTraffic,timedMapInfo,timedReturnPoint,timedSplitDistance} from './lap-results.js'

export {practiceGoal}

const layouts=new WeakMap()
const displaySizes=new WeakMap()
const activeMaps=new WeakMap()
const mapBuffers=new WeakMap()
const labelMetrics=new WeakMap()
const lineBounds=new WeakMap()
function clearMapLayout(canvas){
  layouts.delete(canvas)
  canvas.removeAttribute?.('aria-label')
  canvas.removeAttribute?.('title')
}

const resize=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
  for(const {target,contentRect} of entries){
    const active=activeMaps.get(target)
    if(!active)continue
    if(!contentRect.width||!contentRect.height){
      displaySizes.set(target,null)
      clearMapLayout(target)
      continue
    }
    const previous=displaySizes.get(target)
    displaySizes.set(target,contentRect)
    if(previous?.width===contentRect.width&&previous.height===contentRect.height)continue
    const game=active.session.deref()
    if(game)drawMap(target,active.track,active.light,game)
  }
}):null

export function clearRaceMap(canvas){
  if(!canvas)return
  if(activeMaps.delete(canvas))resize?.unobserve(canvas)
  displaySizes.delete(canvas)
  clearMapLayout(canvas)
  const buffer=mapBuffers.get(canvas)
  if(buffer){
    mapBuffers.delete(canvas)
    if(buffer.density>1){
      canvas.width=buffer.width
      canvas.height=buffer.height
    }
  }
  const ctx=canvas.getContext?.('2d')
  if(ctx){
    labelMetrics.delete(ctx)
    ctx.clearRect(0,0,canvas.width,canvas.height)
  }
}

// Keep labels and marker spacing in the original map coordinates. Integer
// backing scales also keep cropped DRS and caution layers on pixel boundaries.
function mapBuffer(canvas,ctx,display){
  if(canvas.nodeType!==1||!ctx.setTransform||!canvas.width||!canvas.height)return canvas
  let buffer=mapBuffers.get(canvas)
  if(!buffer||canvas.width!==buffer.width*buffer.density||canvas.height!==buffer.height*buffer.density){
    buffer={width:canvas.width,height:canvas.height,density:1}
    mapBuffers.set(canvas,buffer)
  }
  const fit=Math.min(display.width/buffer.width,display.height/buffer.height)
  const density=Math.min(3,Math.max(1,Math.ceil(fit*(globalThis.devicePixelRatio||1))))
  if(density!==buffer.density){
    buffer.density=density
    canvas.width=buffer.width*density
    canvas.height=buffer.height*density
  }
  if(density>1)ctx.setTransform(density,0,0,density,0,0)
  return buffer
}

function mapDisplay(canvas,game,track,light){
  if(canvas.nodeType!==1)return canvas
  if(resize){
    const active=activeMaps.get(canvas)
    if(active?.session.deref()!==game||active.track!==track||active.light!==light){
      const session=typeof WeakRef==='function'?new WeakRef(game):{deref:()=>game}
      activeMaps.set(canvas,{session,track,light})
      displaySizes.delete(canvas)
      if(active)clearMapLayout(canvas)
    }
  }
  const cached=displaySizes.get(canvas)
  if(cached!==undefined)return cached
  const bounds=canvas.getBoundingClientRect()
  if(resize){
    resize.observe(canvas)
    displaySizes.set(canvas,bounds.width&&bounds.height?bounds:null)
  }
  return bounds.width&&bounds.height?bounds:resize?null:canvas
}

const trackSignalDescriptions={
  nextSlow:'前方慢行区，准备减速',
  slow80:'慢行区，限速 80 km/h',
  doubleYellow:'双黄旗，减速，准备停车',
  yellow:'黄旗，减速，禁止超车',
  fullCourse:'全场黄旗，减速，禁止超车',
  green:'绿旗，赛道恢复畅通',
  blue:'蓝旗，留意接近的快车',
  chequered:'方格旗，冲线'
}

function mapTrackSignalDescription(game,signal){
  if(game.finished||!Object.hasOwn(trackSignalDescriptions,signal))return ''
  if(signal==='nextSlow'){
    const distance=game.slowZoneDistance?.(game.progress)
    if(Number.isFinite(distance)&&distance>0)return `距慢行区 ${Math.ceil(distance/10)*10} m，准备减速`
  }else if(signal==='slow80'&&Math.abs(game.speed)*3.6>80){
    return '慢行区超速，请降至 80 km/h'
  }
  return trackSignalDescriptions[signal]
}

function mapDescription(canvas,map,game,finishStatus,timingInfo,near,leaders,traffic,checkpoint,focusEntry,trackSignal){
  if(!game||!canvas.setAttribute)return
  const {next,reference,stopDescription:interrupted,opening}=timingInfo
  const title=map.track.title||map.track.name||''
  const corner=map.goal?map.goal.description||game.practiceLabel||'':''
  const signal=mapTrackSignalDescription(game,trackSignal)
  const wrongWay=!game.finished&&game.wrongWay?.active===true
  const finalLap=isFinalRaceLap(game)
  const intervals=nearbyRaceIntervals(game)
  const {position,pending,groups,pursuit,pursuitLine,uncertain,field,first,adjacent,movement,keyLaps,lastExchange}=finishStatus??{}
  const later=finishStatus?.coveredByDecision&&finishStatus.closeFinish?'':finishStatus?.later
  const liveRace=game.settings?.race&&!game.finished&&game.rivals?.length>0
  const liveRank=liveRace?map.playerRank:undefined
  const grid=liveRace&&(game.started===false||game.clock===0)
  const fieldSize=finishStatus||liveRace?raceFieldSize(game):0
  const decision=finishStatus?.closeFinish||finishStatus?.decision
  const waiting=game.settings?.race===false&&game.started===false
  const practiceStart=game.settings?.race===false&&game.practiceTarget!=null&&game.lap===1
  const timedLap=(next||interrupted)&&Number.isSafeInteger(game.lap)?game.lap:0
  if(map.title===title&&map.corner===corner&&map.signalDescription===signal&&map.wrongWay===wrongWay&&map.finalLap===finalLap&&map.intervals===intervals&&map.position===position&&map.liveRank===liveRank&&map.grid===grid&&map.fieldSize===fieldSize&&map.movement===movement&&map.pending===pending&&map.groups===groups&&map.pursuit===pursuit&&map.uncertain===uncertain&&map.field===field&&map.decision===decision&&map.firstGap===first&&map.later===later&&
    map.adjacent===adjacent&&map.keyLaps===keyLaps&&map.lastExchange===lastExchange&&map.pursuitLine===pursuitLine&&map.next===next&&map.timedLap===timedLap&&map.opening===opening&&map.reference===reference&&map.checkpoint===checkpoint&&map.interrupted===interrupted&&map.near===near&&map.waiting===waiting&&map.practiceStart===practiceStart&&map.leaders===leaders&&map.trafficText===traffic&&map.focusEntry===focusEntry)return
  map.signalDescription=signal
  map.wrongWay=wrongWay
  map.finalLap=finalLap
  map.intervals=intervals
  map.timedLap=timedLap
  map.opening=opening
  map.focusEntry=focusEntry
  map.checkpoint=checkpoint
  map.title=title;map.corner=corner;map.position=position;map.pending=pending;map.groups=groups;map.uncertain=uncertain;map.decision=decision
  map.next=next;map.reference=reference;map.interrupted=interrupted;map.near=near;map.waiting=waiting;map.leaders=leaders
  map.trafficText=traffic
  map.practiceStart=practiceStart
  map.pursuit=pursuit
  map.pursuitLine=pursuitLine
  map.lastExchange=lastExchange
  map.firstGap=first
  map.adjacent=adjacent
  map.later=later
  map.movement=movement
  map.keyLaps=keyLaps
  map.field=field
  map.fieldSize=fieldSize
  map.liveRank=liveRank
  map.grid=grid
  const livePlace=liveRace?`，${grid?'发车':'当前'}${liveRank?`第 ${liveRank} 名`:'名次待确认'}，共 ${fieldSize} 辆车`:''
  const rank=uncertain?'，已完赛，名次待确认':position?`，完赛第 ${position} 名，共 ${fieldSize} 辆车`:livePlace
  const counts=field?'，'+field:pending?`，${pending} 名对手未冲线`:''
  const result=rank+(movement?'，'+movement:'')+(keyLaps?'，'+keyLaps:'')+(lastExchange?'，'+lastExchange:'')+(first?'，'+first:'')+(adjacent?'，冲线时'+adjacent:'')+(decision?`，${decision}`:'')+counts+(groups?'，'+groups:'')+(leaders?'，'+leaders:'')
  const basis=reference?`本场分段参考第 ${reference} 圈`:'正在采集分段用时，整圈有效且三段齐全后建立参考'
  const sampling=checkpoint?`${basis}，${checkpoint}`:basis
  const benchmark=opening&&!practiceStart?`，出发前个人最佳 ${formatRaceTime(opening)}，仅供整圈对比`:''
  const restart=reference?`下圈沿用第 ${reference} 圈分段参考`:'下圈重新采集三段用时'
  const launch=waiting?(practiceStart&&map.goal?'，等待练习起步':interrupted||practiceStart?'，等待起步':'，等待起步计时'):timedLap?`，第 ${timedLap} 圈`:''
  const focus=focusEntry?`，${focusEntry===next?'当前为':'通过后进入'}重点第 ${focusEntry} 段`:''
  const timing=launch+(practiceStart?'，练习起步段，进入第 2 圈后开始整圈计时':interrupted?`，${interrupted}，${restart}`:next?`，${sampling}，下一计时点为${next===3?'计时线':`分段 ${next}`}${focus}`:'')
  const frozen=finishStatus?'，位置取自你冲线的一刻':''
  const description=(title?`${title} · `:'')+'赛道图'+(signal?'，'+signal:'')+(wrongWay?'，逆向行驶，请安全掉头':'')+(finalLap?'，最后一圈':'')+(corner?`，练习弯道 ${corner}`:'')+result+(intervals?'，计时点差'+intervals:'')+(pursuit?'，你冲线时'+pursuit:'')+(pursuitLine?'，'+pursuitLine:'')+(later?'，'+later:'')+frozen+timing+benchmark+(near?'，相对你的车头，'+near:'')+(traffic?'，'+traffic:'')
  canvas.setAttribute('aria-label',description)
  canvas.setAttribute('title',description)
}
const playerRadius=16,startRadius=9,trafficRadius=21,rivalRadius=9,minRivalRadius=4
const arcStep=8
const goalRadius=12,goalWeight=1.6,goalTip=7,goalStroke=3,goalRing=5,goalOutline=9
const highlightedMarkers=new WeakMap()
const directMarkers=new WeakMap()
const playerSpace={shape:'player'}
const blueFlag='#46adff',yellowFlag='#ffdc37',nearHazard='#ff926a'
const offsets=Array.from({length:12},(_,index)=>{
  const angle=Math.ceil(index/2)*(index%2?1:-1)*Math.PI/6
  return [Math.cos(angle),Math.sin(angle)]
})
let arrow

function suzukaDeck(points,step,mapX,mapY,scale){
  if(!scale)return null
  const line=new Path2D()
  const reach=Math.min(100,Math.max(53,12/scale))
  let station=0
  for(let index=1;index<points.length;index++){
    const from=points[index-1],to=points[index]
    station+=step||Math.hypot(to.x-from.x,to.z-from.z)
    if(station<4691-reach)continue
    line.lineTo(mapX(from.x),mapY(from.z))
    if(station>=4691+reach){
      line.lineTo(mapX(to.x),mapY(to.z))
      break
    }
  }
  return line
}

function layout(canvas,track,path,zones,target,timed,inset,corner,buffer){
  const {width,height,density=1}=buffer
  const cached=layouts.get(canvas)
  if(cached?.track===track&&cached.path===path&&cached.width===width&&cached.height===height&&cached.density===density&&cached.zones===zones&&cached.target===target&&cached.targetCorner===corner&&cached.timed===timed&&cached.inset===inset)return cached
  const points=path?.points??track.points
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,shoulder=0
  for(const point of points){
    left=Math.min(left,point.x);right=Math.max(right,point.x)
    top=Math.min(top,point.z);bottom=Math.max(bottom,point.z)
    if(path)shoulder=Math.max(shoulder,(point.width??track.width??0)+5.48-Math.min(0,point.wallInsetLeft??0,point.wallInsetRight??0))
  }
  const spanX=right-left||1,spanY=bottom-top||1
  const fit=Math.min(width/spanX,(height-inset)/spanY)*0.84
  const goalMargin=target==null?0:Math.ceil(playerRadius+1+(goalRing/2+goalTip+goalStroke/2)*goalWeight)
  const margin=Math.min(Math.max(goalMargin,trafficRadius+arcStep*(timed?0.5:1.5),playerRadius+2*(timed?minRivalRadius:rivalRadius)),Math.min(width,height-inset)*.32)
  const safeWidth=(width-2*margin)/(spanX+2*shoulder)
  const safeHeight=(height-inset-2*margin)/(spanY+2*shoulder)
  const scale=path?Math.max(0,Math.min(fit,safeWidth,safeHeight)):fit
  const offsetX=(width-(left+right)*scale)/2,offsetY=(height+inset-(top+bottom)*scale)/2
  const mapX=east=>east*scale+offsetX
  const mapY=south=>south*scale+offsetY
  const course=new Path2D()
  for(const point of points)course.lineTo(mapX(point.x),mapY(point.z))
  course.closePath()
  const deck=track.id==='JP'?suzukaDeck(points,path?.step,mapX,mapY,scale):null
  const splits=[]
  function sectionLine(start,end,hidden){
    const line=new Path2D()
    const bounds={left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity}
    const finish=end>start?end:end+track.length
    const first=start/path.step,last=finish/path.step
    const append=(east,south)=>{
      line.lineTo(east,south)
      bounds.left=Math.min(bounds.left,east)
      bounds.top=Math.min(bounds.top,south)
      bounds.right=Math.max(bounds.right,east)
      bounds.bottom=Math.max(bounds.bottom,south)
      if(hidden&&hidden.size<splits.length){
        for(const split of splits){
          const dx=east-split.x,dy=south-split.y
          const along=dx*split.forwardX+dy*split.forwardY
          const across=Math.max(0,Math.abs(dx*split.forwardY-dy*split.forwardX)-10)
          if(along**2+across**2<12**2)hidden.add(split)
        }
      }
    }
    const from=marker(start),to=marker(finish)
    append(from.x,from.y)
    for(let index=Math.floor(first)+1;index<last;index++){
      const point=path.get(index)
      append(mapX(point.x),mapY(point.z))
    }
    append(to.x,to.y)
    lineBounds.set(line,bounds)
    return line
  }
  function sectionPaths(start,end,hidden){
    const crossesLine=start>end&&end>0
    return {line:sectionLine(start,end,hidden),
      beforeFinish:crossesLine?sectionLine(start,0):null,
      afterFinish:crossesLine?sectionLine(0,end):null}
  }
  const sections=zones?.map(zone=>({zone,...sectionPaths(zone.start,zone.end)}))
  function marker(distance){
    const station=distance/path.step,index=Math.floor(station),fraction=station-index
    const from=path.get(index),to=path.get(index+1)
    const east=to.x-from.x,south=to.z-from.z
    return {x:mapX(from.x+east*fraction),y:mapY(from.z+south*fraction),east,south}
  }
  const goal=target!=null?marker(target):null
  if(goal){
    goal.shape='goal'
    goal.name=corner?.name
    goal.turn=corner?.direction==='L'?'左弯':corner?.direction==='R'?'右弯':''
    const number=corner?.turn?`T${corner.turn}`:''
    goal.description=[number,goal.name!==number&&goal.name,goal.turn].filter(Boolean).join(' ')
    const norm=Math.hypot(goal.east,goal.south)||1
    goal.forwardX=goal.east/norm
    goal.forwardY=goal.south/norm
  }
  const startX=mapX(points[0].x),startY=mapY(points[0].z)
  const startAngle=points.length>1?Math.atan2(points[1].z-points[0].z,points[1].x-points[0].x):0
  const flag={shape:'flag',sine:Math.sin(startAngle),cosine:Math.cos(startAngle),wings:[],blocked:[]}
  flag.extent=Math.abs(flag.sine)+Math.abs(flag.cosine)
  const drsEdges=zones?.flatMap(zone=>[marker(zone.start),marker(zone.end)])
  const nearEdge=(edges,x,y)=>edges?.some(edge=>(edge.x-x)**2+(edge.y-y)**2<19**2)
  const drsAtFinish=nearEdge(drsEdges,startX,startY)
  if(timed&&width>=240&&height>=160&&path?.get&&path.step>0){
    for(const third of [1,2]){
      const distance=track.length*third/3
      const {x,y,east,south}=marker(distance)
      const norm=Math.hypot(east,south)
      if(!norm||(x-startX)**2+(y-startY)**2<24**2)continue
      if(nearEdge(drsEdges,x,y))continue
      const overlap=splits.find(split=>(split.x-x)**2+(split.y-y)**2<28**2)
      const deltaX=-south*10/norm,deltaY=east*10/norm
      const line=new Path2D()
      line.moveTo(x-deltaX,y-deltaY);line.lineTo(x+deltaX,y+deltaY)
      splits.push({x,y,line,distance,third,overlap,forwardX:east/norm,forwardY:south/norm,stroke:0})
    }
  }
  let slow
  function slowOverlay(active){
    if(!active?.length){
      if(slow){
        slow=null
        entry.slowLines=null
      }
      return null
    }
    const count=active.length
    if(slow?.zones.length===count&&slow.zones.every((zone,index)=>zone===active[index]))return slow
    const edges=[],approaches=[],hidden=new Set(),spans=[]
    function reserve(start,stop){
      for(const split of splits){
        const inside=start<stop?split.distance>=start&&split.distance<stop:split.distance>=start||split.distance<stop
        if(inside)hidden.add(split)
      }
    }
    const wraps=active[0].start===0&&active[count-1].stop===track.length
    let first=0
    if(wraps){
      while(first+1<count&&active[first].stop===active[first+1].start)first++
      first++
    }
    if(first===count){
      spans.push({start:0,stop:track.length,full:true,line:course})
      reserve(0,track.length)
    }
    else{
      let start=active[first].start
      for(let index=first;index<first+count;index++){
        const zone=active[index%count],{stop}=zone,next=active[(index+1)%count].start
        if(zone.start===start&&Number.isFinite(zone.advance?.position)){
          const advance=zone.advance.position
          if(advance!==start&&!active.some(item=>advance>=item.start&&advance<item.stop)){
            const line=sectionLine(advance,start,hidden)
            const lastLap=advance<start?line:start>0?sectionLine(0,start):null
            approaches.push({line,start,lastLap})
            edges.push(marker(advance))
            reserve(advance,start)
          }
        }
        if(stop===next||stop===track.length&&next===0)continue
        spans.push({start,stop,...sectionPaths(start,stop,hidden)})
        edges.push(marker(start),marker(stop))
        reserve(start,stop)
        start=next
      }
    }
    for(const split of splits)if(nearEdge(edges,split.x,split.y))hidden.add(split)
    slow={zones:active.slice(),spans,approaches,finish:wraps||nearEdge(edges,startX,startY),hidden}
    return slow
  }
  const entry={track,path,width,height,density,inset,zones,sections,course,deck,mapX,mapY,startX,startY,startAngle,flag,traffic:[[],[],[],[],[],[]],locations:[],placed:[],nearby:[],target,targetCorner:corner,goal,timed,splits,slowOverlay,drsAtFinish,frame:0,crossings:new WeakMap(),directions:new Float64Array(offsets.length*2),sectionPaths}
  layouts.set(canvas,entry)
  return entry
}

function mark(ctx,east,south,color,radius){
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(east,south,radius,0,Math.PI*2);ctx.fill()
}

function finishLine(ctx,east,south,angle,cell,repeat=false,rows=4){
  ctx.save();ctx.translate(east,south);ctx.rotate(angle)
  const top=-rows*cell/2
  ctx.fillStyle='#101b2a';ctx.fillRect(-cell-2,top-2,2*cell+4,rows*cell+4)
  ctx.fillStyle=repeat?yellowFlag:'#fff'
  if(repeat)ctx.fillRect(-cell/2,top,cell,rows*cell)
  else for(let row=0;row<rows;row++)ctx.fillRect((row%2-1)*cell,top+row*cell,cell,cell)
  ctx.restore()
}

const finishClearance={4:Math.hypot(6,10),7:Math.hypot(9,16)}

function reserveFinish(map,cell,split=false){
  const {flag,startX,startY,placed,width,height,inset}=map
  const {sine,cosine,wings,blocked}=flag
  wings.length=0
  flag.rows=4
  if(!split&&blockingMarker(placed,startX,startY,finishClearance[cell])<0){
    wings.push(startX,startY)
    placed.push(startX,startY,flag,cell)
    return cell
  }
  const size=Math.min(cell,5)
  const margin=(size+2)*flag.extent
  blocked.length=0
  for(let index=0;index<placed.length;index+=4){
    const east=placed[index]-startX,south=placed[index+1]-startY
    const marker=placed[index+2]
    const radius=marker?.shape==='goal'?marker.clearance:placed[index+3]+(marker===null?3:1)
    const along=Math.max(0,Math.abs(east*cosine+south*sine)-size-2)
    if(along>=radius)continue
    const across=south*cosine-east*sine
    const reach=Math.sqrt(radius*radius-along*along)+2
    if(Math.abs(across)-reach<=38+2*size)blocked.push(across,reach)
  }
  for(let side=-1;side<=1;side+=2){
    let offset=2
    for(let pass=0;pass<blocked.length;pass+=2){
      const previous=offset
      for(let index=0;index<blocked.length;index+=2){
        const across=side*blocked[index],reach=blocked[index+1]
        if(across-reach>offset+2*size)continue
        offset=Math.max(offset,across+reach)
      }
      if(previous===offset||offset>38)break
    }
    if(offset>38)continue
    const center=side*(offset+size)
    const left=startX-center*sine,top=startY+center*cosine
    if(left<margin||left>width-margin||top<inset+margin||top>height-margin)continue
    wings.push(left,top)
  }
  if(wings.length)flag.rows=2
  else{
    const compact=Math.min(size,4)
    const margin=Math.SQRT2*(compact+2)
    for(let extent=margin+2;extent<=46;extent+=4){
      for(const [forward,across] of offsets){
        const left=startX+extent*(across*cosine-forward*sine)
        const top=startY+extent*(across*sine+forward*cosine)
        if(left<margin||left>width-margin||top<inset+margin||top>height-margin)continue
        if(blockingMarker(placed,left,top,margin)>=0)continue
        wings.push(left,top)
        flag.rows=2
        placed.push(left,top,flag,compact)
        return compact
      }
    }
    if(!split&&blockingMarker(placed,startX,startY,margin)<0){
      wings.push(startX,startY)
      flag.rows=2
      placed.push(startX,startY,flag,compact)
      return compact
    }
  }
  const radius=flag.rows===4?cell:size
  for(let index=0;index<wings.length;index+=2)placed.push(wings[index],wings[index+1],flag,radius)
  return radius
}

function flagLeader(ctx,map,color){
  const {startX,startY,flag:{wings}}=map
  if(wings.length===2&&wings[0]===startX&&wings[1]===startY)return
  let linked=false
  for(let index=0;index<wings.length;index+=2){
    const east=wings[index],south=wings[index+1]
    if((east-startX)**2+(south-startY)**2<10**2)continue
    if(!linked)ctx.beginPath()
    linked=true
    ctx.moveTo(startX,startY);ctx.lineTo(east,south)
  }
  if(!linked)return
  ctx.lineWidth=5;ctx.strokeStyle='#101b2a';ctx.stroke()
  ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke()
}

function drawTimingLine(ctx,map,highlight,constrained){
  const {startX,startY,startAngle,placed,flag}=map
  const radius=constrained?6:startRadius
  const color=highlight?'#ffdc57':'#ff6033'
  if(blockingMarker(placed,startX,startY,radius)<0){
    mark(ctx,startX,startY,'#101b2a',radius+1)
    mark(ctx,startX,startY,color,radius*.8)
    return
  }
  const size=reserveFinish(map,constrained?4:5,true)
  flagLeader(ctx,map,color)
  for(let index=0;index<flag.wings.length;index+=2){
    ctx.save();ctx.translate(flag.wings[index],flag.wings[index+1]);ctx.rotate(startAngle)
    ctx.fillStyle='#101b2a';ctx.fillRect(-size,-size-2,2*size,2*size+4)
    ctx.fillStyle=color;ctx.fillRect(-size/2,-size,size,2*size)
    ctx.restore()
  }
}

function blocksGoalArrow(goal,east,south,size){
  const {forwardX,forwardY,base,reach,halfWidth,weight}=goal
  const deltaX=east-goal.x,deltaY=south-goal.y
  const along=deltaX*forwardX+deltaY*forwardY
  const across=Math.abs(deltaY*forwardX-deltaX*forwardY)
  const clearance=size+goalStroke*weight/2
  return Math.max(0,base-along,along-reach)**2+Math.max(0,across-halfWidth)**2<clearance**2
}

function prepareGoal(map,playerX,playerY,displayScale){
  const {goal,width,height,inset}=map
  const weight=Math.min(goalWeight,Math.max(1,.3/displayScale))
  const gap=Math.hypot(goal.x-playerX,goal.y-playerY)
  goal.weight=weight
  goal.radius=Math.max(goalRadius,playerRadius+1+goalRing*weight/2-gap*.5)
  goal.base=goal.radius+1
  goal.reach=goal.radius+goalTip*weight
  goal.halfWidth=6*weight
  const room=Math.min(goal.x,width-goal.x,goal.y-inset,height-goal.y)
  const reach=Math.max(Math.hypot(goal.base,goal.halfWidth),goal.reach)+goalStroke*weight/2
  goal.arrow=room>=reach&&!!(goal.forwardX||goal.forwardY)&&!blocksGoalArrow(goal,playerX,playerY,playerRadius+1)
  goal.clearance=Math.max(goal.radius+goalOutline*weight/2,goal.arrow?reach:0)+1
}

function overlapsGoal(goal,east,south,size){
  return (east-goal.x)**2+(south-goal.y)**2<(goal.radius+goalOutline*goal.weight/2+size+1)**2||
    goal.arrow&&blocksGoalArrow(goal,east,south,size+1)
}

function drawGoal(ctx,goal){
  const {forwardX,forwardY,base,reach,halfWidth,weight}=goal
  ctx.beginPath();ctx.arc(goal.x,goal.y,goal.radius,0,Math.PI*2)
  ctx.lineWidth=goalOutline*weight;ctx.strokeStyle='#101b2a';ctx.stroke()
  ctx.lineWidth=goalRing*weight;ctx.strokeStyle='#ffdc57';ctx.stroke()
  if(!goal.arrow)return
  const tipX=goal.x+forwardX*reach,tipY=goal.y+forwardY*reach
  const baseX=goal.x+forwardX*base,baseY=goal.y+forwardY*base
  ctx.beginPath();ctx.moveTo(tipX,tipY)
  ctx.lineTo(baseX-forwardY*halfWidth,baseY+forwardX*halfWidth)
  ctx.lineTo(baseX+forwardY*halfWidth,baseY-forwardX*halfWidth)
  ctx.closePath();ctx.lineWidth=goalStroke*weight;ctx.strokeStyle='#101b2a';ctx.stroke()
  ctx.fillStyle='#ffdc57';ctx.fill()
}

function highlighted(marker,outline){
  let variants=highlightedMarkers.get(marker)
  if(!variants){variants=new Map();highlightedMarkers.set(marker,variants)}
  if(!variants.has(outline))variants.set(outline,{...marker,layer:3,outline})
  return variants.get(outline)
}

function directOpponents(map,game,length){
  map.ahead=null
  map.behind=null
  map.playerRank=0
  map.reported=0
  map.missingProgress=0
  map.rankRange=''
  map.compactRange=''
  if(!game.settings.race||game.finished||!game.rivals?.length)return 0
  const validProgress=Number.isFinite(game.progress)
  map.playerRank=validProgress?1:0
  let forward=length/2,backward=-forward,unknown=0
  for(let index=0;index<game.rivals.length;index++){
    const rival=game.rivals[index]
    const slot=map.locations[index]??={}
    const location=liveTraffic(game,rival,length,slot)
    slot.marker=mapRivalMarker(game,index,length,location)
    if(slot.marker.uncertain){
      if(rival?.finished===true){
        map.reported++
        if(validProgress)map.playerRank++
      }else{
        if(rival?.finished===false)map.missingProgress++
        unknown++
      }
    }
    if(!rival)continue
    recordNearby(game,rival,location?.direction)
    if(!validProgress||slot.marker.uncertain)continue
    if(rival.finished||rival.distance>game.progress)map.playerRank++
    if(unknown)continue
    if(rival.finished!==false||!Number.isFinite(rival.distance))continue
    const gap=rival.distance-game.progress
    const visible=location&&location.direction!==null
    if(gap>0&&gap<=forward&&gap<length/2){
      forward=gap
      map.ahead=visible?rival:null
    }else if(gap<=0&&gap>backward){
      backward=gap
      map.behind=visible?rival:null
    }
  }
  if(unknown){
    map.ahead=null
    map.behind=null
    if(validProgress){
      map.rankRange=possibleRank(map.playerRank,unknown,game.rivals.length+1)
      map.compactRange=possibleRank(map.playerRank,unknown,game.rivals.length+1,true)
    }
    map.playerRank=0
  }
  return unknown
}

function nearbyRank(game,driver){
  const distance=game.rivals[driver-1].distance
  let rank=game.progress>=distance?2:1
  for(let index=0;index<game.rivals.length;index++){
    const rival=game.rivals[index]
    if(rival.finished||rival.distance>distance||rival.distance===distance&&index+1<driver)rank++
  }
  return rank
}

function flankLabel(game,map,driver,length,unconfirmed){
  const rival=game.rivals[driver-1]
  const {gap,marker}=map.locations[driver-1]
  const rank=unconfirmed||!map.playerRank||rival.finished?0:nearbyRank(game,driver)
  return flankStatus(rival.finished,gap,length,rank,driver,marker.uncertain)
}

function directMarker(marker){
  let direct=directMarkers.get(marker)
  if(!direct){
    direct={...marker,direct:true}
    directMarkers.set(marker,direct)
  }
  return direct
}

function pairDistance(map,game){
  if(!map.ahead||!map.behind)return ''
  const front=map.ahead.distance-game.progress,rear=game.progress-map.behind.distance
  if(front<1||rear<1||Math.max(front,rear)>120)return ''
  return `距 P${map.playerRank-1} ${Math.round(front)} m · 领先 P${map.playerRank+1} ${Math.round(rear)} m`
}

function duelDistance(gap,driver,playerRank,short=false,current=false){
  const distance=Math.abs(gap)
  const relation=gap>0?'落后':'领先'
  const rank=gap>0?playerRank-1:playerRank+1
  const status=distance===0?`与 P${rank} 进度相同`:`${relation} P${rank} ${nearDistanceLabel(distance,true)}`
  return short?status:`对手 ${driver} · 你${current?'当前':''}${status}`
}

function closingSpeed(game,rival,east,south,range){
  if(range<.01)return 0
  const {road,speed,sideSpeed=0}=rival
  const yaw=game.yaw??game.road?.yaw,lat=game.lat??0
  const sine=Math.sin(yaw),cosine=Math.cos(yaw)
  const relativeX=game.speed*sine+lat*cosine-speed*road.rz-sideSpeed*road.rx
  const relativeZ=-game.speed*cosine+lat*sine+speed*road.rx-sideSpeed*road.rz
  return (relativeX*east+relativeZ*south)/Math.sqrt(range)
}

function drawRival(ctx,east,south,marker,radius,displayScale,contrast=false){
  const small=radius*displayScale<3
  const color=small&&marker.outline||marker.color
  if(marker.direct&&!marker.outline){
    mark(ctx,east,south,'#101b2a',radius+1)
    if(!small){
      mark(ctx,east,south,'#fff',radius*.88)
      radius*=.65
    }else radius*=.9
  }else if(contrast||small||!marker.outline){
    // Give the lighter blue, grey and orange markers a dark keyline even
    // where the course folds back on itself and both edges are white.
    mark(ctx,east,south,'#101b2a',radius)
    radius*=contrast||small?.8:.84
  }
  if(!small&&marker.outline){
    mark(ctx,east,south,marker.outline,radius)
    mark(ctx,east,south,'#101b2a',radius*.74)
    radius*=.56
  }
  if(marker.shape==='dot')return mark(ctx,east,south,color,radius)
  ctx.beginPath()
  if(marker.shape==='ring'){
    ctx.arc(east,south,radius*.75,0,Math.PI*2)
    ctx.fillStyle='#101b2a';ctx.fill()
    ctx.lineWidth=radius*.5;ctx.strokeStyle=color;ctx.stroke()
    return
  }
  const offset=marker.shape==='up'?radius:-radius
  ctx.moveTo(east,south-offset)
  ctx.lineTo(east-radius*.8,south+offset*.6)
  ctx.lineTo(east+radius*.8,south+offset*.6)
  ctx.closePath();ctx.fillStyle=color;ctx.fill()
}

function drawTiedRivals(ctx,east,south,marker,count,displayScale){
  if(count===1)return drawRival(ctx,east,south,marker,playerRadius+6,displayScale)
  const turn=Math.PI*2/count
  ctx.lineCap='butt'
  ctx.beginPath();ctx.arc(east,south,playerRadius+4,0,Math.PI*2)
  ctx.lineWidth=8;ctx.strokeStyle='#101b2a';ctx.stroke()
  ctx.beginPath()
  for(let index=0;index<count;index++){
    const start=index*turn-Math.PI/2+.14,radius=playerRadius+4
    ctx.moveTo(east+Math.cos(start)*radius,south+Math.sin(start)*radius)
    ctx.arc(east,south,radius,start,start+turn-.28)
  }
  ctx.lineWidth=5;ctx.strokeStyle=marker.color;ctx.stroke()
  ctx.lineCap='round'
}

function blockingMarker(placed,east,south,radius,start=0){
  for(let index=start;index<placed.length;index+=4){
    const deltaX=east-placed[index],deltaY=south-placed[index+1]
    const marker=placed[index+2],size=placed[index+3]
    if(marker?.shape==='player'){
      if(deltaX**2+deltaY**2<(radius+size)**2-1e-7)return index
    }else if(marker?.shape==='goal'){
      if(overlapsGoal(marker,east,south,radius))return index
    }else if(marker?.shape==='flag'){
      const along=Math.max(0,Math.abs(deltaX*marker.cosine+deltaY*marker.sine)-size-2)
      const across=Math.max(0,Math.abs(deltaY*marker.cosine-deltaX*marker.sine)-size*marker.rows/2-2)
      if(along**2+across**2<(radius+1)**2)return index
    }else if(deltaX**2+deltaY**2<(radius+size+1)**2)return index
  }
  return -1
}

function queueRival(layer,east,south,marker,radius,gap){
  let slot=layer.length
  while(slot>0&&layer[slot-1]>gap){
    for(let field=0;field<5;field++)layer[slot+field]=layer[slot-5+field]
    slot-=5
  }
  layer[slot]=east;layer[slot+1]=south;layer[slot+2]=marker
  layer[slot+3]=radius;layer[slot+4]=gap
}

function placeRival(ctx,map,east,south,marker,radius,playerX,playerY,yaw){
  const {placed,width,height,inset,directions}=map
  const room=Math.min(east,width-east,south-inset,height-south)
  const blocked=room>=radius?blockingMarker(placed,east,south,radius):undefined
  if(room<radius||blocked>=0){
    const size=Math.min(6,radius)
    const obstacle=size===radius&&blocked!==undefined?blocked:blockingMarker(placed,east,south,size)
    if(obstacle<0&&room>=size){
      placed.push(east,south,marker,size)
      return
    }
    const arc=obstacle<0||placed[obstacle+2]===null
    let deltaX=east-(arc?playerX:placed[obstacle]),deltaY=south-(arc?playerY:placed[obstacle+1])
    if(deltaX*deltaX+deltaY*deltaY<1e-10){deltaX=east-playerX;deltaY=south-playerY}
    const distance=Math.hypot(deltaX,deltaY)
    const unitX=distance?deltaX/distance:1,unitY=distance?deltaY/distance:0
    if(map.placementYaw!==yaw||map.placementSine===undefined){
      map.placementYaw=yaw
      map.placementSine=Math.sin(yaw)
      map.placementCosine=Math.cos(yaw)
    }
    const {placementSine:sine,placementCosine:cosine}=map
    const forward=(east-playerX)*sine-(south-playerY)*cosine
    const right=(east-playerX)*cosine+(south-playerY)*sine
    const afterPlayer=placed[2]===playerSpace?4:0
    let computed=0
    for(let pass=0;pass<3;pass++){
      const candidate=pass?minRivalRadius:size
      const clearance=(playerRadius+candidate)**2
      const limit=pass===2?48:pass?32:20
      const first=pass===2?36:pass&&candidate===size?24:4
      for(let shift=first;shift<=limit;shift+=4){
        for(let index=0;index<offsets.length;index++){
          if(index===computed){
            const [dx,dy]=offsets[index]
            directions[2*index]=dx*unitX-dy*unitY
            directions[2*index+1]=dy*unitX+dx*unitY
            computed++
          }
          const left=east+shift*directions[2*index],top=south+shift*directions[2*index+1]
          if(left<candidate||left>width-candidate||top<inset+candidate||top>height-candidate)continue
          const relativeX=left-playerX,relativeY=top-playerY
          if(relativeX**2+relativeY**2<clearance)continue
          const ahead=relativeX*sine-relativeY*cosine
          const across=relativeX*cosine+relativeY*sine
          if(forward*ahead<0||right*across<0)continue
          if(blockingMarker(placed,left,top,candidate,afterPlayer)>=0)continue
          if(shift>candidate){
            ctx.beginPath();ctx.moveTo(east,south);ctx.lineTo(left,top)
            ctx.lineWidth=3;ctx.strokeStyle='#101b2a';ctx.stroke()
          }
          placed.push(left,top,marker,candidate)
          return
        }
      }
    }
    if(room<minRivalRadius||size===minRivalRadius||blockingMarker(placed,east,south,minRivalRadius)>=0)return
    radius=minRivalRadius
  }
  placed.push(east,south,marker,radius)
}

function finishRoad(path,distance,road){
  if(!path?.get||!(path.step>0)||!Number.isFinite(distance))return road
  const station=distance/path.step,index=Math.floor(station),fraction=station-index
  const start=path.get(index),end=path.get(index+1)
  if(!start||!end)return road
  const east=end.x-start.x,south=end.z-start.z
  const acrossX=start.rx+(end.rx-start.rx)*fraction,acrossZ=start.rz+(end.rz-start.rz)*fraction
  const across=Math.hypot(acrossX,acrossZ)
  const x=start.x+east*fraction,z=start.z+south*fraction
  if(!Number.isFinite(x)||!Number.isFinite(z))return road
  if(Number.isFinite(across)&&across>1e-6)return {x,z,rx:acrossX/across,rz:acrossZ/across}
  const norm=Math.hypot(east,south)
  if(!norm)return road
  return {x,z,rx:-south/norm,rz:east/norm}
}

function finishBearing(game,player,rival,east,south,crossing,time,finish,along,clock){
  const forward=finish?Math.atan2(-finish.rx,finish.rz):(game.road?.yaw??player.yaw??0)-Math.PI/2
  const across=rival.side-player.side
  if(time===clock&&time!=null)return across===0?null:forward+Math.sign(across)*Math.PI/2
  if(crossing){
    const elapsed=clock-time
    const ahead=elapsed*along>0?along:elapsed*rival.speed
    if(ahead||across)return forward+Math.atan2(across,ahead)
  }
  if(east*east+south*south>=.01)return Math.atan2(south,east)
  if(along||across)return forward+Math.atan2(across,along)
  if(time==null||time>clock)return forward+Math.PI
  if(time<clock)return forward
  return null
}

function crossingMarker(map,layer,game,rival,marker,playerX,playerY,deltaX,deltaY,pixels,gap){
  let state=map.crossings.get(rival)
  if(!state||state.frame!==map.frame-1||state.serial!==game.resetSerial||game.clock<state.time){
    const forward=(rival.road.yaw??Math.atan2(rival.road.rz,rival.road.rx))-Math.PI/2
    state={serial:game.resetSerial,angle:Number.isFinite(forward)?forward:0}
    map.crossings.set(rival,state)
  }
  const clearance=playerRadius+minRivalRadius
  if(pixels>.1){
    const direction=Math.atan2(deltaY,deltaX)
    const turn=Math.atan2(Math.sin(direction-state.angle),Math.cos(direction-state.angle))
    const elapsed=game.clock-state.time
    const limit=Number.isFinite(elapsed)?Math.max(0,elapsed)*Math.PI*6:Math.PI
    state.angle+=Math.max(-limit,Math.min(limit,turn))
  }
  state.time=game.clock
  state.frame=map.frame
  const left=playerX+Math.cos(state.angle)*clearance
  const top=playerY+Math.sin(state.angle)*clearance
  queueRival(layer,left,top,marker,minRivalRadius,gap)
}

function gridReach(map,playerX,playerY,yaw){
  const sine=Math.sin(yaw),cosine=Math.cos(yaw)
  const horizontal=(sine>0?map.width-playerX:playerX)-Math.abs(cosine)*11-7
  const vertical=(cosine>0?playerY-map.inset:map.height-playerY)-Math.abs(sine)*11-7
  return Math.min(50,horizontal/Math.max(.001,Math.abs(sine)),vertical/Math.max(.001,Math.abs(cosine)))
}

function gridMarker(layer,game,rival,marker,playerX,playerY,deltaX,deltaY,gap,blend,reach){
  const side=rival.side-game.side
  const forward=21+Math.max(0,Math.min(1,(gap-9)/32))*(reach-21)
  const across=Math.max(-11,Math.min(11,side*5.5))
  const sine=Math.sin(game.road.yaw),cosine=Math.cos(game.road.yaw)
  const east=forward*sine+across*cosine,south=-forward*cosine+across*sine
  const pixels=Math.hypot(deltaX,deltaY)
  const radius=Math.max(minRivalRadius,Math.min(rivalRadius,pixels-playerRadius))
  const scale=Math.max(1,(playerRadius+radius)/(pixels||1))
  const offsetX=deltaX*scale*(1-blend)+east*blend
  const offsetY=deltaY*scale*(1-blend)+south*blend
  const targetSize=Math.max(minRivalRadius,Math.min(6,(reach-25)/4))
  const size=radius+(targetSize-radius)*blend
  const clearance=Math.max(1,(playerRadius+size+1)/(Math.hypot(offsetX,offsetY)||1))
  const left=playerX+offsetX*clearance
  const top=playerY+offsetY*clearance
  queueRival(layer,left,top,marker,size,gap)
}

function queueNearby(nearby,count,range,marker,direction,direct){
  const vehicle=nearby[count]??={}
  vehicle.range=range;vehicle.marker=marker;vehicle.direction=direction
  vehicle.direct=direct
  return vehicle
}

function prioritizeNearby(nearby,count){
  for(let index=0;index<count;index++){
    const vehicle=nearby[index]
    vehicle.priority=vehicle.marker.outline?2:vehicle.direct?1:0
    let slot=index
    while(slot>0){
      const previous=nearby[slot-1]
      if(previous.priority<vehicle.priority||previous.priority===vehicle.priority&&(previous.range>vehicle.range||previous.range===vehicle.range&&previous.marker.layer<=vehicle.marker.layer))break
      nearby[slot]=previous
      slot--
    }
    nearby[slot]=vehicle
  }
}

function angleGap(first,second){
  if(first===null||second===null)return 0
  const offset=Math.abs(first-second)
  return Math.min(offset,Math.PI*2-offset)
}

function arcRadius(ring,step){
  return trafficRadius+ring*step+Math.max(0,step-arcStep)*.5
}

function reserveNearby(map,playerX,playerY,count,room,displayScale){
  const {placed,nearby,width,height,inset}=map
  prioritizeNearby(nearby,count)
  const spacing=Math.max(7,Math.min(15,3+2.5/displayScale))
  const spread=Math.max(.32,Math.min(.5,2/(trafficRadius*displayScale)))
  let outer=0
  for(let index=count-1;index>=0;index--){
    const vehicle=nearby[index]
    let occupied=0
    for(let neighbor=index+1;neighbor<count;neighbor++){
      const other=nearby[neighbor]
      other.angleGap=angleGap(vehicle.direction,other.direction)
      if(other.angleGap*trafficRadius<spacing)occupied|=1<<other.ring
    }
    let ring=0
    while(occupied&(1<<ring))ring++
    vehicle.ring=ring
    outer=Math.max(outer,ring)
    vehicle.spread=vehicle.direction===null?Math.PI:spread
    for(let neighbor=index+1;neighbor<count;neighbor++){
      const other=nearby[neighbor]
      if(other.ring!==ring)continue
      const limit=other.angleGap*.5-1.5/trafficRadius
      vehicle.spread=Math.min(vehicle.spread,limit)
      other.spread=Math.min(other.spread,limit)
    }
  }
  let step=Math.max(arcStep,Math.min(14,1.8/displayScale))
  if(room<arcRadius(outer,step)+step*.5){
    for(let index=0;index<count;index++){
      const {direction,spread,ring}=nearby[index]
      for(let edge=0;edge<4;edge++){
        const angle=(edge-1)*Math.PI/2
        const projection=Math.cos(Math.max(0,angleGap(direction,angle)-spread))
        if(projection<=0)continue
        const space=edge===0?playerY-inset:edge===1?width-playerX:edge===2?height-playerY:playerX
        const clearance=space-trafficRadius*projection
        const fit=clearance/(ring*projection+.5)
        step=Math.min(step,fit<=arcStep?fit:(clearance+arcStep*.5*projection)/((ring+.5)*projection+.5))
      }
    }
    step=Math.max(2,step)
  }
  if(outer&&step*displayScale<2){
    const arcWidth=Math.min(.55,3/(trafficRadius*displayScale))
    for(let index=0;index<count;index++){
      const vehicle=nearby[index]
      if(!vehicle.ring||vehicle.direction===null)continue
      vehicle.spread=Math.min(vehicle.spread,arcWidth*trafficRadius/arcRadius(vehicle.ring,step))
    }
  }
  for(let index=0;index<count;index++){
    const vehicle=nearby[index]
    const {direction,spread,ring}=vehicle
    const radius=vehicle.radius=arcRadius(ring,step)
    const samples=Math.max(1,Math.ceil(2*spread*radius/6))
    for(let sample=0;sample<=samples;sample++){
      const angle=(direction??0)-spread+2*spread*sample/samples
      placed.push(playerX+Math.cos(angle)*radius,playerY+Math.sin(angle)*radius,null,step*.5)
    }
  }
  return step
}

function drawNearby(ctx,playerX,playerY,nearby,count,step,displayScale,contrast){
  const outline=contrast&&count===1?step+3:step
  const highlight=step*(count>1?0.8:1)
  const detailedSize=step*displayScale>=3
  ctx.lineCap=count>1?'butt':'round'
  for(let index=0;index<count;index++){
    const {direction,spread,marker,radius}=nearby[index]
    const angle=direction??0
    ctx.beginPath();ctx.arc(playerX,playerY,radius,angle-spread,angle+spread)
    ctx.lineWidth=outline;ctx.strokeStyle='#101b2a';ctx.stroke()
    const accent=marker.outline||(marker.direct&&count>1?'#fff':'')
    const detailed=accent&&detailedSize
    if(detailed){
      ctx.lineWidth=highlight;ctx.strokeStyle=accent;ctx.stroke()
      ctx.lineWidth=step*.55;ctx.strokeStyle='#101b2a';ctx.stroke()
    }
    const preserve=marker.outline===nearHazard&&marker.shape!=='dot'
    ctx.lineWidth=step*(detailed?0.4:0.625);ctx.strokeStyle=detailed||preserve?marker.color:marker.outline||marker.color;ctx.stroke()
  }
  ctx.lineCap='round'
}

function slowExit(game,spans,length,reverse){
  const station=game.progress-Math.floor(game.progress/length)*length
  for(const {start,stop,full} of spans){
    const inside=start<stop?station>=start&&station<stop:station>=start||station<stop
    if(!inside)continue
    if(reverse)return full?{label:'全圈慢行 80 km/h',full:true}:{label:'慢行 80 km/h'}
    const remaining=stop-station+(station>=stop?length:0)
    if(game.settings.race&&game.lap===eventLaps(game)&&(full||remaining>=eventLaps(game)*length-game.progress-Number.EPSILON*length*8))return {label:'限速 80 至终点',distance:'至终点'}
    if(full)return {label:'全圈慢行 80 km/h',full:true}
    const distance=Math.ceil(remaining)+' m'
    return {label:`限速 80 · 余 ${distance}`,distance:'余 '+distance}
  }
  return ''
}

function entryDistance(track,progress,race,game){
  const {landmarks,length}=track
  if(!Array.isArray(landmarks)||!Number.isFinite(progress))return ''
  const station=progress-Math.floor(progress/length)*length
  const limit=race?eventLaps(game)*length-progress:Infinity
  let nearest=Infinity,corner=null
  for(const turn of landmarks){
    if(!turn)continue
    const {entry,direction}=turn
    if(!Number.isFinite(entry)||entry<0||entry>length||direction!=='L'&&direction!=='R')continue
    const distance=entry-station+(entry<station?length:0)
    if(distance<=0||distance>=limit-Number.EPSILON*length*8||distance>=nearest)continue
    nearest=distance
    corner=turn
  }
  if(!corner||nearest>300)return ''
  const side=corner.direction==='L'?'左':'右'
  return `${side}弯入口 ${Math.ceil(nearest)} m`
}

function labelFits(ctx,text,width,rowHeight){
  if(text.length*(rowHeight-14)<=width-18||!ctx.measureText)return true
  let metrics=labelMetrics.get(ctx)
  if(metrics?.rowHeight!==rowHeight){
    metrics={rowHeight,widths:new Map()}
    labelMetrics.set(ctx,metrics)
  }
  const cached=metrics.widths.get(text)
  if(cached!==undefined)return cached<=width-18
  ctx.font=`bold ${rowHeight-14}px Arial, sans-serif`
  const measured=ctx.measureText(text).width
  if(metrics.widths.size>=64)metrics.widths.clear()
  metrics.widths.set(text,measured)
  return measured<=width-18
}

function timingRange(distance,point){
  if(!Number.isFinite(distance)||distance<=0)return ''
  const step=distance>100?50:distance>20?10:1
  const meters=step===1?Math.ceil(distance):Math.round(distance/step)*step
  return `沿赛道正向距${point}${step===1?'':'约'} ${meters} m`
}

function lapTraffic(driver,gap,along,length,range,near){
  const laps=Math.round(Math.abs(gap)/length)
  const interval=Math.abs(along)
  const exact=interval<=Number.EPSILON*length*8
  const side=gap>0?'领先你':'落后你'
  const count=exact?`${laps} 圈`:Math.abs(gap)<laps*length?`近 ${laps} 圈`:`${laps} 圈多`
  const relation=Math.abs(gap)<length?nearbyRaceRelation(gap,length):side+count
  const short=Math.abs(gap)<length?`${gap>0?'你':'对手'}尚未被套圈`:`对手 ${driver} ${relation}`
  if(near?.endsWith('并排'))return {driver,relation,text:`对手 ${driver} ${relativePosition(near)}，${relation}`,compact:`${near} · ${relation}`,short,gap,along,range}
  const direction=exact?'同一里程点':along>0?'赛道前方':'赛道后方'
  const distance=exact?'':interval<1?'不足 1 m':`${Math.round(interval)} m`
  const location=exact?direction:`${direction} ${distance}`
  const compact=`${direction}${distance} · ${relation}`
  return {driver,relation,text:`对手 ${driver} 在${location}，${relation}`,compact,short,gap,along,range}
}

function relativePosition(direction){
  return direction==='近车'?'紧邻你的车':`在你的${direction}`
}

function compactNearbyRoles(count,finished,lapping,lapped,unknown){
  const roles=[]
  const add=(number,label)=>{
    if(number)roles.push(count>1?`${label}×${number}`:label)
  }
  add(lapping,'你被套圈')
  add(lapped,'被你套圈')
  add(finished,'已冲线')
  add(unknown,'待确认')
  return roles.join(' · ')
}

function mapLabel(ctx,left,width,text,color,rowHeight,top=0,short=''){
  if(width<60)return
  ctx.font=`bold ${rowHeight-14}px Arial, sans-serif`
  if(short&&!labelFits(ctx,text,width,rowHeight))text=short
  ctx.textBaseline='middle'
  ctx.fillStyle='#101b2ae6';ctx.fillRect(left,top,width,rowHeight)
  ctx.fillStyle=color;ctx.fillText(text,left+9,top+rowHeight/2,width-18)
}

function flagLabel(ctx,left,width,status,rowHeight,top=0){
  const cell=Math.floor((rowHeight-8)/4)
  const flagWidth=cell*4+12
  if(width-flagWidth<100||!labelFits(ctx,status,width-flagWidth,rowHeight))return mapLabel(ctx,left,width,status,'#fff',rowHeight,top)
  ctx.fillStyle='#101b2ae6';ctx.fillRect(left,top,flagWidth,rowHeight)
  finishLine(ctx,left+flagWidth/2,top+rowHeight/2,Math.PI/2,cell)
  mapLabel(ctx,left+flagWidth,width-flagWidth,status,'#fff',rowHeight,top)
}

const screenDirections=['上','右上','右','右下','下','左下','左','左上']
function courseDirection(ctx,yaw,rowHeight){
  const center=rowHeight/2,size=rowHeight*.34
  ctx.fillStyle='#101b2ae6';ctx.fillRect(0,0,rowHeight,rowHeight)
  ctx.save();ctx.translate(center,center);ctx.rotate(yaw)
  ctx.strokeStyle='#ffb47d';ctx.lineWidth=rowHeight*.09
  ctx.beginPath();ctx.moveTo(0,size);ctx.lineTo(0,-size)
  ctx.moveTo(-size*.72,0);ctx.lineTo(0,-size);ctx.lineTo(size*.72,0)
  ctx.stroke();ctx.restore()
}

function practiceApproach(game,practice,goal,point){
  const line=point.crossing&&game.lap===1?practice.length-game.progress:Infinity
  const window=practice.window
  const entry=window.start-game.progress
  const entrance=window.lead>=1&&entry>0&&entry<=300&&entry<line
  const entryName=window.entry?(goal.turn||'弯道')+'入口':'弯速采样起点'
  const brake=previousBrakeDistance(game,practice)
  if(brake>0&&brake<=100&&brake<line&&(!entrance||Math.ceil(brake)<=Math.ceil(entry))){
    const sample=practice.brakeReference?`第 ${practice.brakeReference} 次`:'上次有效'
    const meters=Math.ceil(brake)
    const shared=entrance&&meters===Math.ceil(entry)?` · ${entryName}`:''
    return {label:`距${sample}手动刹车点${shared} ${meters} m`,short:`${sample}刹车 ${meters} m`,brake:meters}
  }
  if(entrance)return {label:`${entryName} ${Math.ceil(entry)} m`,short:`${window.entry?'入口':'采样起点'} ${Math.ceil(entry)}m`}
  if(point.sampling)return {label:point.sampling,short:point.sampling.replace('距练习采样起点','采样起点').replace('练习段采样中','采样中')}
  if(Number.isFinite(line))return {label:point.line||`计时线 ${Math.ceil(line)} m`}
}

function briefPracticeChange(change){
  return change.replace('不足 1 毫秒','<1ms').replaceAll(' ','')
}

function practiceComparison(run){
  if(run.priorityResult){
    const {source,short}=run.priority
    const {change}=run.priorityResult
    const brief=short.replace('弯心前·','入弯').replace('半段','半')
    return {label:`本次重点 · ${short}较第 ${source} 次${change}`,short:`${brief}较参考${briefPracticeChange(change)}`}
  }
  const {source,short,change}=run.focus
  const reference=run.skipped?`较第 ${source} 次`:'较上次'
  const brief=short.replace('弯心前·','入弯').replace('半段','半')
  return {label:short+reference+change,short:brief+reference.replaceAll(' ','')+briefPracticeChange(change)}
}

function practiceBestFeedback(run){
  if(!run.priorBest)return {label:`第 ${run.attempt} 次 · 首次有效，已记为整段最佳`,short:'首次有效 · 整段最佳'}
  const change=practiceTimeChange(run.duration,run.priorBest.duration)
  const delta=briefPracticeChange(change)
  const faster=run.bestDifference<0
  const short=run.bestDifference===0?'追平整段最佳':`${faster?'新最佳':'较最佳'}${delta}`
  const result=run.bestDifference===0?`追平第 ${run.priorBest.attempt} 次最佳`:`${faster?'新最佳 · 较原最佳':'较最佳'}（第 ${run.priorBest.attempt} 次）${change}`
  const previous=run.previous===run.priorBest?'':` · 较第 ${run.previous.attempt} 次${practiceTimeChange(run.duration,run.previous.duration)}`
  return {label:result+previous,short}
}

function practiceFeedback(game,practice){
  if(practice.retired||practice.interrupted||game.lap>2||game.lap===2&&game.valid===false)return ''
  if(practice.pendingLine)return {label:'已过计时线，正在采集跨线练习数据',short:'正在采集跨线数据'}
  const run=practiceSpeeds(game,practice)
  if(!run)return ''
  const elapsed=game.clock-(run.finishedAt??run.passedAt)
  if(elapsed<0||run.complete&&elapsed>4.5)return ''
  if(!run.complete&&run.crossing>run.passedAt&&game.clock-run.crossing<1.25&&run.lineSpeed>0){
    const speed=Math.round(run.lineSpeed*3.6)
    const gap=practiceTimeChange(run.crossing-run.startTime,run.priorBest?.beforeLine)
    const comparison=gap?` · 过线前较整段最佳${gap}`:''
    return {label:`过线 ${speed} km/h${comparison}`,short:`过线 ${speed} km/h`}
  }
  if(run.complete&&run.recorded&&(run.priorityResult||run.focus)&&elapsed>=1.5&&elapsed<3){
    return practiceComparison(run)
  }
  if(game.lap===2&&run.exit&&run.recorded){
    if(elapsed<1.5){
      const point=run.exitLap===2?'出弯':run.end===practice.length?'过线':'过线前出弯'
      return `${point} ${Math.round(run.exitSpeed*3.6)} km/h`
    }
    if(elapsed<3)return `练习段 ${formatRaceTime(run.duration)}`
  }
  if(run.complete&&elapsed>=3){
    if(!run.exit)return '仅记录至弯心'
    if(run.historyCleared)return {label:'练习历史已清空，本次未保存',short:'历史已清空 · 未保存'}
    if(!run.recorded)return '本段未纳入对比'
    const result=practiceBestFeedback(run)
    if(practiceTemporary(run.key))return {label:`${result.label} · 成绩仅暂存在本页`,short:`${result.short} · 本页暂存`}
    return result
  }
  const sinceApex=game.clock-run.passedAt
  if(sinceApex>=1.25&&sinceApex<2.5&&elapsed<2){
    const braking=practiceBrakeFeedback(run.braking)
    if(braking)return braking
  }
  if(!run.complete&&sinceApex>=1.25){
    if(sinceApex<3.25&&run.approachBest){
      const delta=briefPracticeChange(run.approachBest)
      return {label:`弯心前较整段最佳（第 ${run.priorBest.attempt} 次）${run.approachBest}`,short:`入弯较最佳${delta}`}
    }
    return `最低 ${Math.round(run.minimum*3.6)} km/h`
  }
  if(run.complete&&sinceApex>=1.5)return `最低 ${Math.round(run.minimum*3.6)} km/h`
  return `弯心 ${Math.round(run.apex*3.6)} km/h`
}

function practiceNotice(game,practice){
  if(!practice?.interrupted||game.lap>2||!Number.isFinite(practice.interruptedAt))return ''
  const elapsed=game.clock-practice.interruptedAt
  if(elapsed<0||elapsed>4.5)return ''
  return practiceOutcome(practice)
}

function practiceNoticeLabel(ctx,practice,status,width,rowHeight,compact=false){
  const reason=practice.interrupted
  const detail=`${practice.afterExit?'通过后':''}${reason} · ${status}`
  if(!compact&&practice.lastSample&&!practice.afterExit&&!practice.beforeStart){
    const sample=`${detail} · ${practice.lastSample.replace('最后一次连续采样时','末次采样')}`
    if(labelFits(ctx,sample,width,rowHeight))return sample
  }
  if(!compact&&labelFits(ctx,detail,width,rowHeight))return detail
  if(practice.beforeStart)return '复位未计次数'
  const shortReason=reason.replace('车辆已复位','复位').replace('车辆倒行','倒行').replace('车辆掉头或逆行','逆行').replace('车辆偏出赛道','偏出赛道')
  const result=practice.afterExit?status.replace('练习成绩','成绩').replace('数据不足，未计入对比','未计入对比'):'练习中断'
  if(compact)return practice.afterExit?result.replace('成绩仅暂存在本页','成绩暂存').replace('练习历史已清空，本次未保存','历史已清空'):shortReason.length<=4?`${shortReason}中断`:result
  const short=`${shortReason} · ${result}`
  return labelFits(ctx,short,width,rowHeight)?short:practice.afterExit?result:shortReason
}

function practiceDistance(ctx,map,corner,point,afterLine,width,fontSize){
  const prefix=point.line?(point.station===0||point.station===map.track.length?'计时线上 · ':'紧邻计时线 · '):point.crossing?'跨线':afterLine?'已过线 · ':''
  const target=point.exit?'出弯点':'弯心'
  const suffix=`${target} ${point.remaining} m`
  if(!ctx.measureText)return prefix+suffix
  const digits=Math.max(3,String(point.remaining).length)
  const cached=map.cornerName
  if(cached&&cached.corner===corner&&cached.width===width&&cached.prefix===prefix&&cached.digits===digits&&cached.fontSize===fontSize&&cached.target===target)return cached.label+suffix
  ctx.font=`bold ${fontSize}px Arial, sans-serif`
  const available=width-18-ctx.measureText(`${target} ${'0'.repeat(digits)} m`).width
  const name=corner&&corner!=='弯心'&&corner!=='弯道'?corner+' ':''
  const direction=map.goal.turn
  const choices=[prefix+name+direction,prefix+name,prefix+direction,prefix,afterLine?'过线 · ':'']
  const label=choices.find(value=>ctx.measureText(value).width<=available)??''
  map.cornerName={corner,width,prefix,digits,fontSize,target,label}
  return label+suffix
}

function practiceDistanceFeedback(ctx,distance,reference,width,rowHeight){
  if(!reference)return ''
  const combined=`${distance} · ${reference}`
  if(labelFits(ctx,combined,width,rowHeight))return combined
  const compact=`${distance}·${reference}`.replaceAll(' ','')
  if(labelFits(ctx,compact,width,rowHeight))return compact
  if(!/^(弯心|出弯|过线|最低) \d+ km\/h$/.test(reference))return ''
  return labelFits(ctx,compact,width+(width-18)*.2,rowHeight)?compact:''
}

function wingHoldReason(game,gt3){
  if(gt3?game.speed*3.6<=100:game.speed<=39)return '车速不足'
  if(gt3&&(Math.abs(game.steer)>=.017||Math.abs(game.yawRate)>=.086||Math.abs(game.lateral)>=3.9))return '等待直行'
  if(game.slip>=(gt3?0.12:0.35))return '轮胎打滑'
  if(game.throttle<(gt3?0.86:0.8))return '油门不足'
  return '已按·未开'
}

function createMapLayer(ctx,area,owner,density){
  const canvas=ctx.canvas.ownerDocument.createElement('canvas')
  canvas.width=area.width*density;canvas.height=area.height*density
  const layer=canvas.getContext('2d')
  if(!layer)return null
  if(density>1)layer.setTransform(density,0,0,density,0,0)
  layer.lineJoin='round'
  canvas.addEventListener('contextlost',()=>{
    if(owner.layer===layer)owner.layer=null
  },{once:true})
  owner.layer=layer
  return layer
}

function lineOverlay(lineWidth,dash){
  return {paths:[],colors:[],count:0,dirty:true,layer:null,lineWidth,dash}
}

function addLine(overlay,index,path,color){
  if(overlay.paths[index]===path&&overlay.colors[index]===color)return
  if(overlay.paths[index]!==path)overlay.area=null
  overlay.dirty=true
  overlay.paths[index]=path
  overlay.colors[index]=color
}

function overlayArea(map,overlay){
  let left=map.width,top=map.height,right=0,bottom=0
  const margin=overlay.lineWidth/2+2
  for(const path of overlay.paths){
    const bounds=lineBounds.get(path)
    if(!bounds)return {left:0,top:0,width:map.width,height:map.height}
    left=Math.min(left,Math.floor(bounds.left-margin))
    top=Math.min(top,Math.floor(bounds.top-margin))
    right=Math.max(right,Math.ceil(bounds.right+margin))
    bottom=Math.max(bottom,Math.ceil(bounds.bottom+margin))
  }
  left=Math.max(0,left)
  top=Math.max(0,top)
  return {left,top,width:Math.min(map.width,right)-left,height:Math.min(map.height,bottom)-top}
}

function drawLines(ctx,map,overlay,count){
  if(overlay.count!==count){
    overlay.paths.length=count
    overlay.colors.length=count
    overlay.area=null
    overlay.dirty=true
  }
  overlay.count=count
  if(!count){
    overlay.layer=null
    return
  }
  if(!overlay.area){
    overlay.area=overlayArea(map,overlay)
    overlay.layer=null
  }
  const area=overlay.area
  if(!overlay.layer&&map.layer&&map.width>=240&&map.height>=160&&area.width>0&&area.height>0){
    createMapLayer(ctx,area,overlay,map.density)
    overlay.layer?.translate(-area.left,-area.top)
    overlay.dirty=true
  }
  const layer=ctx.drawImage&&overlay.layer||ctx
  if(layer===ctx||overlay.dirty){
    if(layer!==ctx)layer.clearRect(area.left,area.top,area.width,area.height)
    layer.lineWidth=overlay.lineWidth;layer.lineCap='butt'
    if(overlay.dash)layer.setLineDash(overlay.dash)
    for(let index=0;index<count;index++){
      layer.strokeStyle=overlay.colors[index]
      layer.stroke(overlay.paths[index])
    }
    if(overlay.dash)layer.setLineDash([])
    layer.lineCap='round'
    overlay.dirty=layer===ctx
  }
  if(layer!==ctx)ctx.drawImage(layer.canvas,area.left,area.top,area.width,area.height)
}

// Marshal sectors are geographical. Unlike the driver's flag they do not
// include the pre-warning distance, which varies with the player's speed.
function activeMarshalSectors(map,game){
  const panels=game.cautionAt?.panels
  if(!panels?.length||map.fullCourse||game.finished||!(map.path?.step>0)||!map.path.get)return null
  if(map.panelSource!==panels||map.panelCount!==panels.length){
    map.panelSource=panels
    map.panelCount=panels.length
    map.marshalSectors=marshalSectors(panels,map.track.length)
    map.marshalLines=lineOverlay(13)
    map.blockedLines=lineOverlay(5,[6,4])
  }
  return map.marshalSectors
}

function drawMarshalSectors(ctx,map,game,sectors){
  if(!sectors)return
  const overlay=map.marshalLines,stripes=map.blockedLines
  const finalLap=game.settings.race?(eventLaps(game)-1)*map.track.length:Infinity
  let count=0,striped=0
  for(const sector of sectors){
    const signal=sectorSignal(sector,game.clock)
    if(!signal)continue
    const {start,stop}=sector
    let line
    if(start===stop)line=map.course
    else{
      if(start<stop&&game.progress>=finalLap+stop)continue
      const paths=sector.paths??=map.sectionPaths(start,stop)
      line=paths.beforeFinish&&game.progress>=finalLap+stop?paths.beforeFinish:paths.line
    }
    const blocked=signal==='doubleYellow'
    addLine(overlay,count++,line,blocked?'#ff8439':yellowFlag)
    if(blocked)addLine(stripes,striped++,line,'#101b2a')
  }
  drawLines(ctx,map,overlay,count)
  drawLines(ctx,map,stripes,striped)
}

function drawSlowLines(ctx,map,slow,game){
  const overlay=map.slowLines??=lineOverlay(14)
  const finalLap=(eventLaps(game)-1)*map.track.length
  const full=!game.settings.race||game.progress<finalLap
  if(slow.approaches.length){
    const warning=slow.warning??=lineOverlay(10,[6,4])
    let count=0
    for(const {line,start,lastLap} of slow.approaches){
      if(full)addLine(warning,count++,line,'#ffe078')
      else if(lastLap&&game.progress<finalLap+start)addLine(warning,count++,lastLap,'#ffe078')
    }
    drawLines(ctx,map,warning,count)
  }
  let count=0
  for(const {line,stop,beforeFinish,afterFinish} of slow.spans){
    if(full)addLine(overlay,count++,line,'#ffb21e')
    else if(beforeFinish){
      addLine(overlay,count++,beforeFinish,'#ffb21e')
      if(game.progress<finalLap+stop)addLine(overlay,count++,afterFinish,'#ffb21e')
    }else if(stop===0||game.progress<finalLap+stop)addLine(overlay,count++,line,'#ffb21e')
  }
  drawLines(ctx,map,overlay,count)
}

function drawDrs(ctx,game,map,length,reverse,width,rowHeight,gt3,caution,occupied,runIn){
  // Leave the entire yellow course visible. The inactive grey DRS overlay
  // is wider than the course line and would conceal the flag on straights.
  // Slow-zone boundaries are drawn separately and remain visible.
  if(map.fullCourse)return
  const {sections}=map
  const drs=map.drs??=lineOverlay(10)
  let count=0
  const {progress,settings,player}=game
  const station=progress-Math.floor(progress/length)*length
  const firstLap=!gt3&&settings.race&&progress<length
  const finalLap=settings.race&&progress>=(eventLaps(game)-1)*length
  const finish=settings.race?eventLaps(game)*length-progress:Infinity
  const disabled=settings.wet||firstLap||game.finished
  const braking=game.brake>0||game.handTravel>0
  const ready=game.drsReady&&!braking&&!disabled
  const waitingForPress=game.drsRequest===false
  const opening=ready&&!waitingForPress
  const open=game.trim>1e-6
  const activeColor=opening&&open?'#80ff50':ready&&waitingForPress&&!open?'#ffdf74':'#54f5d7'
  let nearest=Infinity,nextDenied=false,inside=gt3,eligible=gt3,pending=false,remaining=0,approaches=0
  let detection=Infinity,nextQualified=false
  let openingZone=Infinity,secondLap=''
  for(const {zone,line,beforeFinish,afterFinish} of sections??[]){
    const {start,end,sensor}=zone
    const active=start<end?station>=start&&station<end:station>=start||station<end
    const distance=start-station+(start<station?length:0)
    const upcoming=distance<finish-Number.EPSILON*length*8
    if(finalLap&&!active&&!upcoming)continue
    let allowed=active&&!disabled&&!reverse
    let denied=false,nextSensor=Infinity,qualified=false
    if(settings.race&&!settings.wet&&!game.finished&&!reverse&&(active||upcoming)){
      const record=zone.drivers?.get(player)
      const crossing=Math.floor((progress-sensor)/length)
      const waiting=!record||record.crossing<crossing
      qualified=record?.crossing===crossing&&record.eligible===true
      pending||=active&&waiting
      allowed=active&&qualified&&!firstLap
      nextSensor=sensor+(Math.max(crossing,record?.crossing??crossing)+1)*length
      denied=!waiting&&!qualified&&(active||nextSensor>progress+distance)
      const firstStation=beforeFinish?0:start
      if(firstLap&&game.lap===1&&progress>=0&&firstStation<openingZone){
        openingZone=firstStation
        secondLap=''
        if(sensor>firstStation){
          if(progress<sensor&&sensor-progress<=300&&!(record?.crossing>=0))secondLap=`次圈检测 ${Math.ceil(sensor-progress)} m`
          else if(progress>=sensor&&record?.crossing===0)secondLap=qualified?'次圈首区获准':'次圈首区未获准'
        }
      }
    }
    if(upcoming&&distance<nearest){
      nearest=distance
      nextDenied=denied
      nextQualified=qualified&&nextSensor>progress+distance
      detection=nextSensor<=progress+distance?nextSensor-progress:Infinity
    }
    if(upcoming&&!active)approaches++
    inside||=active
    eligible||=allowed
    if(allowed){
      const toExit=end-station+(station>=end?length:0)
      remaining=Math.max(remaining,Math.min(toExit,finish))
    }
    const muted=caution||disabled||reverse||denied||(!active&&!upcoming)
    const color=muted?'#98a9bf':allowed?activeColor:'#00dcb5'
    if(beforeFinish&&settings.race){
      const carrying=station<end
      const crossingLine=(Math.floor(progress/length)+1)*length
      const laterDenied=denied&&nextSensor>progress+distance
      const restricted=caution||settings.wet||game.finished||reverse
      addLine(drs,count++,beforeFinish,carrying&&!restricted&&!firstLap&&upcoming?(laterDenied?'#98a9bf':'#00dcb5'):color)
      if(finalLap&&!carrying)continue
      if(carrying||restricted)addLine(drs,count++,afterFinish,color)
      else if(crossingLine<length||crossingLine>=eventLaps(game)*length||denied&&nextSensor>crossingLine)addLine(drs,count++,afterFinish,'#98a9bf')
      else addLine(drs,count++,afterFinish,allowed?activeColor:'#00dcb5')
    }else{
      addLine(drs,count++,line,color)
    }
  }
  drawLines(ctx,map,drs,count)
  if(game.finished||caution||occupied||reverse&&!settings.wet)return
  if(runIn&&!inside&&!open&&!Number.isFinite(nearest))return
  const unavailable=disabled||(inside?!eligible&&!pending:nextDenied||!Number.isFinite(nearest))
  const color=unavailable?'#98a9bf':eligible?activeColor:'#54f5d7'
  const narrow=width<(rowHeight-14)*9+18
  const lastZone=finalLap&&approaches===1
  let status
  if(settings.wet)status='雨天禁用'
  else if(firstLap)status=secondLap||(game.lap>1?'未过线':'首圈禁用')
  else if(open&&(!inside||!opening))status=braking?'制动收翼':'关闭中'
  else if(!inside&&nextDenied)status=lastZone?'末区无资格':'下区无资格'
  else if(!inside&&detection>0&&detection<=300)status=`距检测点 ${Math.ceil(detection)} m`
  else if(!inside&&nextQualified)status=`获准·距区 ${Math.ceil(nearest)} m`
  else if(!inside)status=Number.isFinite(nearest)?(lastZone?'末区 ':narrow?'距':'距区 ')+Math.ceil(nearest)+' m':'无后续区'
  else if(!eligible)status=pending?'资格待定':'未获资格'
  else if(braking)status='制动关闭'
  else if(!ready)status=game.drsRequest===true?wingHoldReason(game,gt3):gt3?game.drsRequest==null?'自动待命':'待命':'区内待命'
  else if(waitingForPress)status='就绪·按住'
  else if(game.trim<.1)status='开启中'
  else status=Math.round(game.trim*100)+'%'+(!gt3&&remaining>=finish-Number.EPSILON*length*8?' 至终点':!narrow&&remaining>0?' 余'+Math.ceil(remaining)+'m':'')
  const compactStatus=status.replace(' 至终点','').replace(/ 余\d+m$/,'').replace('末区 ','距').replace('获准·距区 ','获准·距').replace('距检测点 ','检测 ').replace('次圈检测 ','次圈检测')
  mapLabel(ctx,0,width,'DRS '+status,color,rowHeight,0,'DRS '+compactStatus)
  return `DRS ${status}`
}

function strokeCourse(ctx,{course,deck,detailed,fullCourse},light,game){
  // A narrower bright stripe keeps the gap between switchbacks visible on
  // large maps. Use the same stroke on the upper deck of the Suzuka crossing.
  const stripe=game?(detailed?6.5:8):6
  const border=game?(detailed?15:17):13
  if(game){ctx.lineWidth=border;ctx.strokeStyle='#101b2ae6';ctx.stroke(course)}
  ctx.strokeStyle=fullCourse?yellowFlag:light?'#f5f9ff':'#244de0';ctx.lineWidth=stripe;ctx.stroke(course)
  if(deck){
    ctx.save();ctx.lineCap='butt';ctx.lineWidth=border
    if(game)ctx.strokeStyle='#101b2a'
    else ctx.globalCompositeOperation='destination-out'
    ctx.stroke(deck);ctx.restore()
    ctx.stroke(deck)
  }
}

function drawCourse(ctx,map,light,game,displayScale,fullCourse){
  ctx.clearRect(0,0,map.width,map.height);ctx.lineCap=ctx.lineJoin='round'
  const detailed=displayScale>=.5
  if(map.detailed!==detailed||map.fullCourse!==fullCourse){
    map.detailed=detailed;map.fullCourse=fullCourse;map.layer=null
  }
  if(!game||!ctx.canvas?.ownerDocument||!ctx.drawImage||!map.width||!map.height)return strokeCourse(ctx,map,light,game)
  if(!map.layer||map.baseLight!==light){
    const layer=createMapLayer(ctx,map,map,map.density)
    if(!layer)return strokeCourse(ctx,map,light,game)
    layer.lineCap='round'
    strokeCourse(layer,map,light,game)
    map.baseLight=light
  }
  ctx.drawImage(map.layer.canvas,0,0,map.width,map.height)
}

const noTiming={next:0,interrupted:'',stopDescription:'',focusEntry:0,checkpoint:''}

export function drawMap(canvas,track,light=false,game=null){
  if(!game?.path&&(activeMaps.has(canvas)||layouts.get(canvas)?.path)){
    clearRaceMap(canvas)
  }
  const display=game?.path?mapDisplay(canvas,game,track,light):canvas
  const practice=practiceGoal(game,track.length)
  if(!display)return
  const ctx=canvas.getContext('2d')
  const buffer=game?.path?mapBuffer(canvas,ctx,display):canvas
  const practiceStatus=practiceNotice(game,practice)
  const point=practiceTargetInfo(game,practice)
  const activeTarget=point?.station
  const practiceResult=practiceStatus||(practice&&(practice.passed||practice.pendingLine)?practiceFeedback(game,practice):'')
  const timed=game?.settings?.race===false
  const gt3=game?.setup?.gt3===true
  const displayScale=Math.min(display.width/buffer.width,display.height/buffer.height)
  const compact=buffer.width*displayScale<140||buffer.height*displayScale<100
  const fontSize=Math.min(Math.max(24,Math.min(56,Math.round(11/displayScale))),Math.max(12,Math.floor(buffer.height*.4)-14))
  const wingBar=game?.drsZones?.length||gt3
  const slowZones=!game?.finished&&game?.slowZoneDistance?.zones
  const statusBar=timed||game?.path&&game.settings?.race||slowZones?.length
  const compactBar=buffer.width<fontSize*15.5+36
  const wingWidth=fontSize*9+18
  const raceBar=game?.settings?.race&&buffer.width<wingWidth+fontSize*8.5+18
  const wetEntries=game?.settings?.wet&&track.id==='FR'&&track.landmarks?.length
  const rowHeight=fontSize+14
  const stacked=buffer.height>=Math.max(4*rowHeight,2*rowHeight+80)&&(raceBar||compactBar&&(wetEntries||timed&&(wingBar||activeTarget!=null||practiceResult)))
  const inset=stacked?rowHeight*2:wingBar||statusBar?rowHeight:0
  const map=layout(canvas,track,game?.path,game?.drsZones,activeTarget,timed,inset,practice?.corner,buffer)
  const finishStatus=game?.finished&&game.settings.race?raceFinishStatus(game):null
  const timing=timed?timedMapInfo(game):noTiming
  const {next,interrupted,different,restored,stopDescription,reference}=timing
  const {width,height,sections,mapX,mapY,startX,startY,startAngle,traffic,placed,nearby,goal,splits,slowOverlay,drsAtFinish}=map
  const signal=displayedTrackSignal(game)
  const fullCourse=signal==='fullCourse'
  drawCourse(ctx,map,light,game,displayScale,fullCourse)
  if(!game)return mark(ctx,startX,startY,'#ff6033',10)
  const showGoal=!!goal
  const crossLineGoal=point?.crossing
  const heading=game.yaw-game.road?.yaw
  const motion=game.finished?'':reverseMotion(game,heading)
  const reverse=!!motion
  const retreat=repeatedStarts(game,track.length)
  const reminder=retreat>1?`过线 ${retreat} 次不换圈`:'过起点不换圈'
  const toStart=timed&&!showGoal&&(game.practiceTarget!=null&&game.lap===1||interrupted)&&game.progress<game.lap*track.length
  const slow=slowOverlay(slowZones)
  const exit=slow&&slowExit(game,slow.spans,track.length,reverse)
  const flagName=fullCourse?'全场黄旗':signal==='doubleYellow'?'双黄旗':signal==='yellow'?'黄旗':''
  const yellow=!!flagName
  const sectors=activeMarshalSectors(map,game)
  const finishDistance=eventLaps(game)*track.length-game.progress
  const marshalNotice=yellow&&sectors&&!reverse&&!retreat&&!exit?marshalRange(sectors,track.length,game.progress,game.speed,game.clock,signal,game.settings.race?finishDistance:Infinity):''
  const preview=slow&&!exit&&!reverse&&typeof game.slowZoneDistance==='function'&&game.slowZoneDistance(game.progress,true)===0
  const slowDistance=preview?game.slowZoneDistance(game.progress):Infinity
  const approaching=slowDistance>0&&Number.isFinite(slowDistance)&&(!game.settings.race||slowDistance<finishDistance-Number.EPSILON*track.length*8)
  const fallbackSlow=!exit&&!approaching&&!slowZones&&(signal==='slow80'||!reverse&&signal==='nextSlow')
  const caution=yellow||approaching||fallbackSlow||!!exit
  const lastStraight=Number.isFinite(raceRunIn(game,track))
  const chequered=lastStraight&&!reverse&&(!caution||!raceBar||stacked)
  const blueSignal=signal==='blue'&&game.settings.race&&!game.finished&&!lastStraight&&!reverse&&!caution
  const stopped=game.settings.race&&!game.finished&&game.clock>0&&Math.hypot(game.speed,game.lat??0)<=1.6
  const timingRoom=!reverse&&(!caution||stacked||!compactBar)
  const showDistance=timingRoom&&!retreat&&(showGoal||toStart)
  const approachingGoal=showDistance&&showGoal&&!caution
  const previousTime=approachingGoal&&game.started===false?practiceReferenceLabel(game,practice):''
  const cue=!previousTime&&approachingGoal&&(!point.exit||point.crossing)?practiceApproach(game,practice,goal,point):null
  const approach=previousTime||cue?.label||''
  const review=!reverse&&!caution&&!approach?practiceResult:''
  const feedback=review.label??review
  const splitDistance=timedSplitDistance(game,track.length,next)
  const speeds=practiceStatus||!interrupted?feedback:''
  const finished=game.finished&&game.settings.race
  const invalidLap=game.settings.race&&(finished?game.lastValid:game.valid)===false
  const lapIssue=invalidLap?raceLapIssue(game):''
  const lapNotice=invalidLap?`${finished?'末圈':'本圈'}无效${lapIssue?'（'+lapIssue+'）':''}，仍计入比赛总用时`:''
  const playerFinish=finished?finishMapDriver(game,-1):null
  const clock=finished?playerFinish.time:game.clock
  const fieldSize=raceFieldSize(game)
  const playerPose=finished?playerFinish.pose??{}:game
  const finish=finished?finishRoad(game.path,eventLaps(game)*track.length,playerPose.road):null
  const playerSide=Number.isFinite(playerPose.side)?playerPose.side:0
  const playerEast=finish?finish.x+finish.rx*playerSide:game.x
  const playerSouth=finish?finish.z+finish.rz*playerSide:game.z
  const playerX=mapX(playerEast),playerY=mapY(playerSouth)
  const separation=(playerX-startX)**2+(playerY-startY)**2
  if(showGoal)prepareGoal(map,playerX,playerY,displayScale)
  let covered=next===3?separation<(playerRadius+startRadius)**2:!!next
  if(next){
    for(const split of splits){
      split.stroke=0
      const upcoming=split.third===next
      if(split.third<next||!upcoming&&(compact||split.overlap?.third===next))continue
      if(slow&&slow.hidden.has(split))continue
      const {x,y}=split
      if((x-playerX)**2+(y-playerY)**2<30**2)continue
      if(showGoal&&overlapsGoal(goal,x,y,15))continue
      split.stroke=compact?6:upcoming?5:3
      if(upcoming)covered=false
    }
  }
  const repeated=repeatedTimingLine(game,track.length,next)
  const crossed=repeated&&!retreat?timedReturnPoint(game,true):0
  const showTiming=!repeated&&!retreat&&!reverse&&!caution
  const checkpoint=showTiming?timing.checkpoint:''
  const showSplit=next&&timingRoom&&!retreat&&!showDistance&&splitDistance>0&&(repeated||splitDistance<=(covered?800:180))
  const focusEntry=showTiming?timing.focusEntry:0
  const showFeedback=speeds&&(!compactBar||stacked||!showDistance&&!showSplit)
  const inlineFeedback=!showFeedback&&speeds?(practiceStatus?practiceNoticeLabel(ctx,practice,practiceStatus,width,rowHeight,true):review.short||speeds):''
  const statusWidth=!stacked&&(wingBar||caution||approach||showFeedback)&&!compactBar?width-wingWidth:width
  const detailRoom=!caution&&!showFeedback&&(showSplit||toStart&&interrupted)
  const labelWidth=Math.ceil(fontSize*(detailRoom?toStart?18:checkpoint?28:focusEntry?18:14:7.5))+18
  const targetWidth=showDistance&&showGoal||inlineFeedback?statusWidth:stacked?width:Math.min(statusWidth,labelWidth)
  const shareFlag=game.settings.race&&!raceBar&&(wingBar||stopped||chequered)
  const flagLeft=shareFlag||chequered&&caution&&!stacked?wingWidth:0
  const afterLine=showGoal&&point.afterLine
  const phase=crossLineGoal?(point.line?`${point.line}，`:'目标在计时线后，'):afterLine?'已过计时线，':''
  const sampling=showGoal&&point.sampling&&!approach?`${point.sampling}，`:''
  const targetDescription=showGoal?`${phase}${sampling}${reverse||retreat?'沿赛道正向':''}距${point.point} ${point.remaining} m`:''
  let lineDescription=next&&!showSplit?timingRange(splitDistance,'下一计时点'):toStart&&!showDistance?timingRange(game.lap*track.length-game.progress,interrupted?'下一圈':'计时起点'):''
  if(showDistance){
    const remaining=toStart?Math.ceil(game.lap*track.length-game.progress):point.remaining
    if(toStart)lineDescription=`距${interrupted?'下一圈':'计时起点'} ${remaining} m`
    else if(crossLineGoal&&!point.line)lineDescription=`距计时线 ${Math.ceil(track.length-game.progress)} m`
    const startLabel=interrupted?'距下圈':remaining>track.length?'距计时':'起点'
    const distance=`${startLabel} ${remaining} m`
    const returnPoint=timing.returnPoint
    const restart=returnPoint?`分段 ${returnPoint} 不重计`:reference?`沿用第 ${reference} 圈`:'下圈重采'
    const changed=interrupted==='计时条件已改变'
    const status=changed?restored?'条件已恢复，下圈对比':'条件已变，本圈不对比':interrupted==='分段中断'?'分段中断，整圈继续':interrupted==='已复位'?'复位，本圈无效':interrupted
    const detail=`${status} · ${distance} · ${restart}`
    const compactStatus=changed&&restored?'下圈恢复对比':interrupted
    const short=toStart&&interrupted?`${compactStatus} · ${distance}`:distance
    const withStatus=`${status} · ${distance}`
    const recovery=interrupted&&labelFits(ctx,detail,targetWidth,rowHeight)?detail:interrupted&&labelFits(ctx,withStatus,targetWidth,rowHeight)?withStatus:short
    let label=toStart?recovery:practiceDistance(ctx,map,game.practiceLabel||goal.name,point,afterLine,targetWidth,fontSize)
    if(!stacked&&width-targetWidth<60&&showGoal&&!point.line){
      const stage=crossLineGoal?'跨线':afterLine?'已过线 · ':''
      const name=point.exit?'出弯':'弯心'
      const reference=previousTime?practiceReferenceLabel(game,practice,true):cue?.short||approach||inlineFeedback
      const combined=practiceDistanceFeedback(ctx,`${stage}${name} ${remaining}m`,reference,targetWidth,rowHeight)
      if(combined)label=combined
      else if(afterLine||cue?.brake){
        const hint=cue?.brake?`参考刹车 ${cue.brake}m`:reference
        label=practiceDistanceFeedback(ctx,`${crossLineGoal?'跨线':''}${name} ${remaining}m`,hint,targetWidth,rowHeight)||label
      }
    }else if(toStart&&inlineFeedback){
      const timing=interrupted?`${status} · ${distance}`:distance
      label=practiceDistanceFeedback(ctx,timing,inlineFeedback,targetWidth,rowHeight)||label
    }
    const fallback=toStart&&interrupted?changed?restored?compactStatus:'条件变，本圈不对比':game.valid===true?'分段停，整圈继续':interrupted:toStart?distance:''
    mapLabel(ctx,stacked?0:width-targetWidth,targetWidth,label,'#ffdc57',rowHeight,stacked?rowHeight:0,fallback)
  }else if(showSplit){
    const source=crossed?`分段 ${crossed} 不重计`:reference?`${different?'同条件':''}分段参考第 ${reference} 圈`:different?'仅本场对比':restored?'恢复采样':game.lap===1?'首圈采样':'采样中'
    const point=next===3?'计时线':`分段 ${next}`
    const label=`${point} ${Math.ceil(splitDistance)} m`
    lineDescription=`距下一计时点 ${Math.ceil(splitDistance)} m`
    const focus=focusEntry?`${label} · ${focusEntry===next?'当前':'进入'}重点第 ${focusEntry} 段`:''
    const target=focus&&labelFits(ctx,focus,targetWidth,rowHeight)?focus:label
    const detail=checkpoint?`${checkpoint} · ${target}`:''
    const comparison=detail&&reference?`较分段参考第 ${reference} 圈 · ${detail}`:''
    const shortComparison=detail&&reference?`较第 ${reference} 圈 · ${detail}`:''
    const practiceNote=inlineFeedback&&!repeated&&practiceDistanceFeedback(ctx,target,inlineFeedback,targetWidth,rowHeight)
    const message=practiceNote||[comparison,shortComparison,detail].find(text=>text&&labelFits(ctx,text,targetWidth,rowHeight))||`${source} · ${target}`
    const shortSource=reference?`参考${reference}圈 · ${target}`:''
    const fallback=crossed?`${crossed}不重计 · ${label.replaceAll(' ','')}`:shortSource&&labelFits(ctx,shortSource,targetWidth,rowHeight)?shortSource:target
    mapLabel(ctx,stacked?0:width-targetWidth,targetWidth,message,'#92d8ff',rowHeight,stacked?rowHeight:0,fallback)
  }
  for(const layer of traffic)layer.length=0
  map.frame++
  let nearCount=0,passingGap=Infinity,passingLabel='快车',passingRange=Infinity,tiedMarker=null
  let chaseGap=Infinity,chaseDriver=0,completed=0,firstFinish=Infinity
  let lapped=null,leadingNear=null,trailingNear=null,passingDriver=0
  let closestFinisher=0,finisherRange=Infinity,finisherDirection=''
  let nearFinished=0,nearLapping=0,nearLapped=0,nearUnknown=0
  let hazard=null,urgency=Infinity,hazardLabel=''
  let closingFront=false,closingRear=false
  let leftCount=0,rightCount=0,leftDriver=0,rightDriver=0,sideCar=null,nearestDirection='',nearestRange=Infinity,nearestDriver=0
  const room=Math.min(playerX,width-playerX,playerY-inset,height-playerY)
  const launching=game.settings.race&&!finished&&game.lap===1&&game.resetSerial===1&&!reverse&&game.clock<2
  const reach=launching?gridReach(map,playerX,playerY,game.road.yaw):0
  const gridBlend=launching?Math.min(1,2-game.clock)*Math.max(0,Math.min(1,(reach-28)/13))*Math.max(0,Math.cos(heading)):0
  const unconfirmed=directOpponents(map,game,track.length)
  const unavailable=finished?[]:null
  const merged=finished?[]:null
  const missingSide=finished?[]:null
  const alongsideFinish=finished?[]:null
  for(let index=0;index<fieldSize-1;index++){
    const rival=finished?null:game.rivals?.[index]
    const location=!game.finished&&game.settings.race?map.locations[index]:null
    const finishDriver=finished?finishMapDriver(game,index,map.locations[index]??={}):null
    let marker=finishDriver?.marker??location?.marker??mapRivalMarker(game,index,track.length)
    if(location&&marker.shape==='ring'&&!marker.reported){
      completed++
      firstFinish=Math.min(firstFinish,rival.finishTime)
    }
    const pose=finished?finishDriver.pose:rival
    const time=marker.shape==='ring'?(finished?finishDriver.time:raceFinishTime(game,index)):undefined
    if(finished&&time!=null&&time===clock&&(!Number.isFinite(pose?.side)||!Number.isFinite(playerPose.side)||pose.side===playerPose.side)){
      tiedMarker=marker
      merged.push(index+1)
      if(!Number.isFinite(pose?.side)||!Number.isFinite(playerPose.side))missingSide.push(index+1)
      continue
    }
    if(finished)unavailable.push(index+1)
    if(!Number.isFinite(pose?.side))continue
    const {road,side}=pose
    const simultaneous=finished&&time!=null&&time===clock
    if(simultaneous)alongsideFinish.push({driver:index+1,offset:side-playerPose.side})
    if(location&&!location.valid)continue
    const distance=finished?finishDriver.distance:rival.distance
    if(!Number.isFinite(distance))continue
    const atLine=finished?finishRoad(game.path,distance,road):road
    if(!atLine)continue
    const east=location?.east??atLine.x+atLine.rx*side,south=location?.south??atLine.z+atLine.rz*side
    if(!Number.isFinite(east)||!Number.isFinite(south))continue
    if(finished)unavailable.pop()
    const rivalX=mapX(east),rivalY=mapY(south)
    const deltaX=rivalX-playerX,deltaY=rivalY-playerY
    const separation=deltaX*deltaX+deltaY*deltaY
    const range=location?.range??(east-playerEast)**2+(south-playerSouth)**2
    const gap=location?.gap??distance-(finished?eventLaps(game)*track.length:game.progress)
    const along=location?.along??gap-Math.round(gap/track.length)*track.length
    const direction=location?location.direction:''
    const close=!!direction
    const separate=direction===null
    const direct=!finished&&(rival===map.ahead||rival===map.behind)
    const onGrid=!separate&&gridBlend>0&&gap>0&&gap<50&&separation<45**2
    const displaced=!finished&&!close&&!onGrid&&separation<(playerRadius+minRivalRadius)**2&&(separate||Math.abs(along)>=35*game.path?.step&&overlappingRoads(game.road,road))
    const stalled=(close||caution)&&!finished&&!rival.finished&&Math.abs(side)<(road.width??6)+.72&&Math.hypot(rival.speed,rival.sideSpeed??0)<=1.6
    let lapGap
    if(!finished&&!separate&&!marker.uncertain&&!rival.finished&&Math.abs(gap)>track.length/2){
      lapGap=location?location.lapGap:nearbyLapGap(gap,gap>0?rival.speed:game.speed,track.length,eventLaps(game)*track.length-Math.max(distance,game.progress))
    }
    const localRange=close?range:Infinity
    if(lapGap!==undefined){
      const leading=close&&gap>0&&(!leadingNear||range<leadingNear.range)
      const trailing=close&&gap<0&&(!trailingNear||range<trailingNear.range)
      const closest=!lapped||localRange<lapped.range||localRange===lapped.range&&Math.abs(lapGap)<Math.abs(lapped.along)
      if(leading||trailing||closest){
        const candidate=lapTraffic(index+1,gap,lapGap,track.length,localRange,direction)
        if(leading)leadingNear=candidate
        if(trailing)trailingNear=candidate
        if(closest)lapped=candidate
      }
    }
    if(direct&&!marker.uncertain&&marker.shape==='dot'&&(Math.abs(gap)<Math.abs(chaseGap)||gap>0&&gap===-chaseGap)){
      chaseGap=gap
      chaseDriver=index+1
    }
    if(!separate&&blueSignal&&!marker.uncertain&&!rival.finished&&gap>0){
      const distance=playerBlueFlagGap(game,index,track.length)
      if(Number.isFinite(distance))marker=highlighted(marker,blueFlag)
      if(distance<passingGap){
        passingGap=distance
        passingDriver=index+1
        passingLabel=direction||'快车'
        passingRange=localRange
      }
    }else if(!separate&&caution&&stalled&&!marker.uncertain){
      marker=highlighted(marker,yellowFlag)
    }
    const crossing=finished&&time!=null&&(pose.crossing??(pose.previousDistance<eventLaps(game)*track.length&&pose.distance>=eventLaps(game)*track.length))
    if(direct&&!marker.outline)marker=directMarker(marker)
    const atStripe=!finished&&!separate&&game.settings.race&&rival.finished===false&&Math.abs(distance-Math.round(distance/track.length)*track.length)<50&&
      (rivalX-startX)**2+(rivalY-startY)**2<36**2
    const layer=traffic[simultaneous||crossing||marker.outline?5:direct?4:onGrid||atStripe?3:separate?0:marker.layer]
    const priorityGap=simultaneous?-1/(1+Math.abs(side-playerPose.side)):time!=null?Math.abs(clock-time):Math.abs(direct?gap:along)
    if(close){
      const dx=east-game.x,dz=south-game.z
      if(marker.shape==='ring')nearFinished++
      else if(marker.uncertain)nearUnknown++
      else if(gap>=track.length)nearLapping++
      else if(gap<=-track.length)nearLapped++
      if(range<nearestRange){nearestRange=range;nearestDirection=direction;nearestDriver=index+1}
      if(marker.shape==='ring'&&range<finisherRange){
        closestFinisher=index+1
        finisherRange=range
        finisherDirection=direction
      }
      const vehicle=queueNearby(nearby,nearCount++,range,marker,range<0.01?null:Math.atan2(dz,dx),direct)
      if(game.clock>0&&direction.endsWith('并排')){
        if(direction==='左侧并排'){leftCount++;leftDriver=index+1}
        else{rightCount++;rightDriver=index+1}
        if(!sideCar||sideCar.range>range)sideCar=vehicle
        if(!marker.outline&&!rival.finished&&!marker.uncertain)vehicle.marker=highlighted(marker,nearHazard)
      }else if(reverse||stopped||stalled&&game.clock>0){
        const closing=closingSpeed(game,rival,dx,dz,range)
        const priority=range/(1+Math.max(0,closing||0))
        const grid=!reverse&&game.lap===1&&game.resetSerial===1&&game.clock<1.1&&!(closing>1.6)
        if(closing>1.6&&!stalled&&!rival.finished&&!marker.uncertain){
          closingFront||=direction.includes('前')
          closingRear||=direction.includes('后')
          if(!marker.outline)vehicle.marker=highlighted(marker,caution?yellowFlag:nearHazard)
        }
        if(!grid&&priority<urgency){
          urgency=priority
          hazard=vehicle
          hazardLabel=direction==='近车'?direction:direction+(stalled?'慢车':closing>1.6?'来车':'近车')
        }
      }
    }else if(onGrid){
      const blend=gridBlend*Math.min(1,(50-gap)/8,(45-Math.sqrt(separation))/8)
      gridMarker(layer,game,rival,marker,playerX,playerY,deltaX,deltaY,gap,blend,reach)
    }else if(separation>=(playerRadius+rivalRadius)**2){
      queueRival(layer,rivalX,rivalY,marker,rivalRadius,priorityGap)
    }else if(displaced){
      crossingMarker(map,layer,game,rival,marker,playerX,playerY,deltaX,deltaY,Math.sqrt(separation),priorityGap)
    }else if(game.finished){
      const angle=finishBearing(game,playerPose,pose,east-playerEast,south-playerSouth,crossing,time,finish,along,clock)
      if(angle===null){
        tiedMarker=marker
        merged.push(index+1)
        continue
      }
      const reach=playerRadius+rivalRadius
      queueRival(layer,playerX+Math.cos(angle)*reach,playerY+Math.sin(angle)*reach,marker,rivalRadius,priorityGap)
    }else{
      if(separation<.01){
        crossingMarker(map,layer,game,rival,marker,playerX,playerY,deltaX,deltaY,Math.sqrt(separation),priorityGap)
        continue
      }
      const pixels=Math.sqrt(separation)
      const radius=Math.max(minRivalRadius,pixels-playerRadius)
      const scale=(playerRadius+radius)/pixels
      queueRival(layer,playerX+deltaX*scale,playerY+deltaY*scale,marker,radius,priorityGap)
    }
  }
  if(hazard&&!hazard.marker.outline&&!hazard.marker.uncertain&&hazard.marker.shape!=='ring')hazard.marker=highlighted(hazard.marker,caution?yellowFlag:nearHazard)
  const bothEnds=closingFront&&closingRear
  if(bothEnds)hazardLabel='前后均有来车'
  let shortHazard=hazardLabel
  if(sideCar){
    shortHazard=leftCount&&rightCount?`左${leftCount}右${rightCount}并排`:(leftCount?'左':'右')+'侧并排'+(leftCount+rightCount>1?`×${leftCount+rightCount}`:'')
    if(bothEnds)shortHazard=(leftCount&&rightCount?'两侧':leftCount?'左侧':'右侧')+'并排·前后来车'
    const lateral=sideTraffic(leftCount,rightCount)
    hazardLabel=hazard?`${lateral} · ${hazardLabel}`:lateral
    hazard=sideCar
  }
  const urgentSide=leftCount&&rightCount?'两侧并排':leftCount?'左侧并排':rightCount?'右侧并排':shortHazard
  const crowded=nearCount>1&&game.clock>0&&!finished
  const cluster=crowded?`近车 ${nearCount} 辆`:''
  const roles=crowded?nearbyRoles(nearCount,nearFinished,nearLapping,nearLapped,nearUnknown):''
  const paired=leftCount===1&&rightCount===1&&nearCount===2
  if(paired){
    const left=flankLabel(game,map,leftDriver,track.length,unconfirmed)
    const right=flankLabel(game,map,rightDriver,track.length,unconfirmed)
    hazardLabel=`并排 · 左 ${left} · 右 ${right}`
    const compact=`并排 · 左对手 ${leftDriver} · 右对手 ${rightDriver}`
    if(labelFits(ctx,hazardLabel,width,rowHeight))shortHazard=hazardLabel
    else if(labelFits(ctx,compact,width,rowHeight))shortHazard=compact
  }
  const nearbyLabel=cluster+(cluster&&nearestDirection!=='近车'?` · 最近在${nearestDirection}`:'')
  const nearestFinished=nearestDriver&&nearestDriver===closestFinisher
  const nearLocation=nearestDriver&&game.clock>0?map.locations[nearestDriver-1]:null
  const nearRank=nearLocation&&!nearestFinished&&!unconfirmed&&map.playerRank?nearbyRank(game,nearestDriver):0
  const nearestUnknown=nearLocation?.marker?.uncertain
  const nearRelation=!nearLocation?'':nearLocation.marker.reported?nearLocation.marker.label:nearestFinished?'已冲线':nearestUnknown?'记录待确认':nearbyRaceRelation(nearLocation.gap,track.length,nearRank,map.playerRank)
  const nearest=nearLocation?`对手 ${nearestDriver}（${nearRelation}）${relativePosition(nearestDirection)}，车心相距 ${nearDistanceLabel(Math.sqrt(nearestRange),true)}`:''
  const nearDuel=nearRank&&Math.abs(nearLocation.gap)<track.length/2&&game.clock>=3&&!reverse&&!retreat&&!stopped&&!caution&&!passingDriver
  const identity=nearestFinished||nearestUnknown||nearDuel||nearLocation&&Math.abs(nearLocation.gap)>=track.length/2?nearRelation:
    unconfirmed&&nearLocation?`对手 ${nearestDriver}`:''
  if(cluster&&nearCount>leftCount+rightCount)hazardLabel=hazardLabel?`${hazardLabel} · ${cluster}`:cluster
  const nearSummary=roles&&!paired?`${hazardLabel||cluster}，${roles}`:hazardLabel
  const compactRole=roles||sideCar&&nearCount===1&&identity?compactNearbyRoles(nearCount,nearFinished,nearLapping,nearLapped,nearUnknown):''
  if(sideCar&&nearCount===1&&identity){
    hazardLabel+=` · ${identity}`
    const compact=`${shortHazard} · ${compactRole||(nearDuel?`P${nearRank}`:unconfirmed?`对手 ${nearestDriver}`:'未套圈')}`
    if(labelFits(ctx,compact,width,rowHeight))shortHazard=compact
  }
  if(hazard&&roles&&!paired){
    const compact=`${shortHazard} · ${compactRole}`
    if(labelFits(ctx,compact,width,rowHeight))shortHazard=compact
    hazardLabel+=` · ${roles}`
  }
  const nearbyShort=cluster&&nearestDirection!=='近车'?`${nearCount} 辆 · 最近${nearestDirection}`:cluster
  const compactGroup=roles?`${nearbyShort} · ${compactRole}`:''
  const counts=roles?`${cluster} · ${compactRole}`:''
  const groupSummary=roles?`${nearbyLabel} · ${roles}`:''
  const groupLeft=wingBar&&!stacked&&!raceBar?wingWidth:0
  const groupWidth=width-groupLeft
  let nearbyDetail=cluster&&identity?`${nearbyLabel} · ${identity}`:nearbyLabel
  if(roles){
    if(labelFits(ctx,groupSummary,groupWidth,rowHeight))nearbyDetail=groupSummary
    else if(labelFits(ctx,compactGroup,groupWidth,rowHeight))nearbyDetail=compactGroup
    else nearbyDetail=labelFits(ctx,counts,groupWidth,rowHeight)?counts:nearbyShort
  }
  const unknownFinish=unconfirmed-map.missingProgress
  const awaiting=unconfirmed?[map.missingProgress&&map.missingProgress+' 人未冲线，里程待确认',unknownFinish&&unknownFinish+' 人冲线状态待确认'].filter(Boolean).join(' · '):''
  const finishCount=completed+map.reported
  const timingNote=map.reported?'（其中 '+map.reported+' 人用时待确认）':''
  const leaders=finishCount?finishCount+' 名对手已冲线'+timingNote+(awaiting?' · '+awaiting:''):awaiting
  const remainingRace=(finishCount||lastStraight||retreat&&game.lap===eventLaps(game))&&!finished?raceDistanceLeft(game):''
  const progressLabel=leaders&&remainingRace?`${leaders} · ${remainingRace}`:leaders||remainingRace
  const sinceFirst=completed&&!unknownFinish&&!map.reported?Math.max(0,Math.floor(clock-firstFinish)):null
  const elapsed=sinceFirst==null?'':sinceFirst?`首车冲线已过 ${sinceFirst} 秒`:'首车刚冲线'
  const raceProgress=progressLabel+(elapsed?' · '+elapsed:'')+(map.rankRange?' · '+map.rankRange:'')
  const passing=passingDriver>0
  const finalApproach=game.settings.race&&game.lap===eventLaps(game)&&game.progress>=(eventLaps(game)-1)*track.length&&track.landmarks?.length
  const lastCorner=finalApproach&&!lastStraight&&!retreat?finalCornerGuide(game,track):''
  const entryLabel=(wetEntries||finalApproach)&&(!caution||stacked||!compactBar)&&!game.finished&&!reverse&&!retreat&&!showDistance&&!showSplit&&!showFeedback&&!passing&&!lastStraight&&!hazard&&!cluster?
    lastCorner||(wetEntries?entryDistance(track,game.progress,game.settings.race,game):''):''
  const reservedWidth=showDistance||showSplit||entryLabel?targetWidth:0
  const trafficBesideFlag=stacked&&chequered||shareFlag&&(chequered||passing)
  const warningWidth=stacked?width:chequered&&caution?wingWidth:width-reservedWidth
  const forwardYaw=reverse&&Number.isFinite(game.road?.yaw)?game.road.yaw:null
  const arrowWidth=forwardYaw!=null&&inset&&warningWidth>=rowHeight+100?rowHeight:0
  const passingDistance=passing?(Number.isFinite(passingRange)?`车心相距 ${nearDistanceLabel(Math.sqrt(passingRange))}`:`赛道后方 ${Math.ceil(passingGap)} m`):''
  const bluePosition=passingLabel==='快车'?`在${passingDistance}`:relativePosition(passingLabel)+(passingDriver!==nearestDriver?`，${passingDistance}`:'')
  const blueLeader=passingDriver===leadingNear?.driver
  const blue=passingDriver?`蓝旗，对手 ${passingDriver} ${bluePosition}`+(blueLeader?`，${leadingNear.relation}`:''):''
  const nearbyTime=closestFinisher&&map.locations[closestFinisher-1]?.marker.reported?'，用时待确认':''
  const finisher=closestFinisher?'对手 '+closestFinisher+' 已冲线'+nearbyTime+' · '+finisherDirection:''
  const referencePoint=previousTime?`同条件参考，${previousTime}`:approach===point?.line||approach===lineDescription||`距${approach}`===lineDescription?'':approach
  const practiceDetail=referencePoint||feedback
  const resetExplained=practiceStatus&&practice.interrupted==='车辆已复位'&&stopDescription.includes('已复位')
  const lastSample=practiceStatus&&!practice.beforeStart&&!practice.afterExit&&practice.lastSample
  const practiceMessage=practiceStatus?`${practice.afterExit?'通过后':''}${resetExplained?'':practice.interrupted+'，'}${practiceStatus}${lastSample?'，'+lastSample:''}`:practiceDetail
  const yellowMessage=marshalNotice?marshalNotice.replace('距区间 ','距警戒区入口 ').replace('区内余 ','警戒区内剩余 '):''
  const activeLimit=exit||fallbackSlow&&signal==='slow80'
  const limitRange=exit?.full?'，全圈慢行':exit?.distance?`，${exit.distance}`:''
  const slowMessage=activeLimit?`慢行区，${Math.abs(game.speed)*3.6>80?'当前超速，':''}限速 80 km/h${limitRange}`:
    approaching?`距慢行区 ${Math.ceil(slowDistance)} m，区内限速 80 km/h`:fallbackSlow?'前方慢行区':''
  const duel=game.settings.race&&!reverse&&!retreat&&!stopped&&!nearCount&&!caution&&!passing&&!unconfirmed&&game.clock>=3&&chaseDriver&&Math.abs(chaseGap)<=120
  const pair=duel?pairDistance(map,game):''
  const chase=duel?duelDistance(chaseGap,chaseDriver,map.playerRank):''
  const sharedLine=duel&&game.lap>1?rivalLineGap(game,chaseDriver,true):''
  const chaseTrend=duel&&game.lap>1?chaseChange(game,{driver:chaseDriver,gap:chaseGap},track.length,true):''
  const withLine=sharedLine?`${duelDistance(chaseGap,chaseDriver,map.playerRank,false,true)} · ${sharedLine}`:''
  const withTrend=chaseTrend?`${chase} · ${chaseTrend}`:''
  const duelTrend=sharedLine&&chaseTrend?`${sharedLine}，${chaseTrend}`:sharedLine||chaseTrend
  const liveDistance=pair&&duelTrend?`当前${pair}，与对手 ${chaseDriver} 相比，${duelTrend}`:pair||(withLine&&chaseTrend?`${withLine}，${chaseTrend}`:withLine||withTrend||chase)
  const lapPriority=lapped&&(Number.isFinite(lapped.range)||Math.abs(lapped.along)<Math.abs(chaseGap))
  const nearbyFinisher=finisher&&!nearestFinished?'已冲线的对手 '+closestFinisher+' '+relativePosition(finisherDirection)+'，车心相距 '+nearDistanceLabel(Math.sqrt(finisherRange),true)+nearbyTime:''
  const trafficMessage=blue||nearbyFinisher||leadingNear||trailingNear?
    [blue,nearbyFinisher,!blueLeader&&leadingNear?.text,trailingNear?.text].filter(Boolean).join('，'):lapPriority&&lapped.text||practiceMessage||liveDistance||lapped?.text
  const proximity=nearest?`${nearSummary?nearSummary+'，':''}${crowded?'最近的是':''}${nearest}`:nearSummary
  const crossingNote=retreat?`已退回本圈起点之前，${game.settings.race?'黄线标记起点，':''}${returnLineNotice(retreat)}`:crossed?`再次通过分段 ${crossed} 不会重复计时`:''
  const directionNotice=forwardYaw!=null?`${motion}，赛道正向指向地图${screenDirections[Math.round(forwardYaw*4/Math.PI)&7]}方`:motion
  const description=caution||retreat||motion||lineDescription?[yellowMessage,slowMessage,directionNotice,crossingNote,trafficMessage,lineDescription].filter(Boolean).join('，'):trafficMessage
  if(chequered&&inset){
    const top=stacked?rowHeight:0
    const distance=`终点 ${Math.ceil(finishDistance)} m`
    const warning=(!trafficBesideFlag||caution)?shortHazard||cluster:''
    const room=width-flagLeft-(finishDistance<=100?Math.floor((rowHeight-8)/4)*4+12:0)
    const detail=nearCount===1&&identity?`${nearestDirection} · ${identity}`:pair||chase||leaders
    const full=warning||detail?`${distance} · ${warning||detail}`:''
    const compact=duel?`${distance} · ${duelDistance(chaseGap,chaseDriver,map.playerRank,true)}`:''
    const alert=warning?`${urgentSide||cluster} · 终点${Math.ceil(finishDistance)}m`:''
    const fallback=compact&&labelFits(ctx,compact,room,rowHeight)?compact:distance
    const combined=duel&&leaders?`${full} · ${leaders}`:''
    const label=combined&&labelFits(ctx,combined,room,rowHeight)?combined:full&&labelFits(ctx,full,room,rowHeight)?full:alert||fallback
    if(finishDistance<=100)flagLabel(ctx,flagLeft,width-flagLeft,label,rowHeight,top)
    else mapLabel(ctx,flagLeft,width-flagLeft,label,'#fff',rowHeight,top)
  }
  const roundedSlow=slowDistance<=50?Math.ceil(slowDistance):Math.ceil(slowDistance/10)*10
  const advanceDistance=game.settings.race&&roundedSlow>=finishDistance?Math.ceil(slowDistance):roundedSlow
  const atFinish=game.settings.race&&Math.ceil(slowDistance)===Math.ceil(finishDistance)
  const advance=approaching?atFinish?'终点前慢行区':`慢行区 ${advanceDistance} m`:'前方慢行区'
  const spareRow=stacked&&!chequered&&!showDistance&&!showSplit
  const slowRow=spareRow&&!hazard&&(exit?.distance&&(yellow||Math.abs(game.speed)*3.6>80||!labelFits(ctx,exit.label,width,rowHeight))||yellow&&approaching)
  const hazardRow=(hazard||cluster)&&stacked&&!slowRow&&!chequered&&(caution||reverse||passing)
  if(slowRow){
    mapLabel(ctx,0,width,exit?'慢行 '+exit.distance:advance,'#ffcc56',rowHeight,rowHeight)
  }else if(hazardRow){
    mapLabel(ctx,0,width,hazard?hazardLabel:nearbyDetail,caution?yellowFlag:nearHazard,rowHeight,rowHeight,shortHazard||nearbyShort)
  }else if(retreat&&spareRow&&(caution||passing||hazard||cluster)){
    mapLabel(ctx,0,width,reminder,'#ffdc57',rowHeight,rowHeight)
  }else if(entryLabel){
    const secondRow=stacked&&(caution||wingBar)
    const short=entryLabel.replace('末弯向','末弯').replace('弯入口','弯').replace(' · 弯心即终点','·终点').replace(' · 弯心','弯心').replace(' · 入口','入口')
    mapLabel(ctx,stacked?0:width-targetWidth,stacked?width:targetWidth,entryLabel,'#bce8ff',rowHeight,secondRow?rowHeight:0,short)
  }
  const warningSpace=(hazard&&!stacked&&!chequered?width:warningWidth)-arrowWidth
  const extra=hazard&&!hazardRow&&!chequered?' · '+urgentSide:''
  const sideWarning=extra&&sideCar?leftCount&&rightCount?'双侧并排':leftCount?'左并排':'右并排':''
  if(arrowWidth)courseDirection(ctx,forwardYaw,rowHeight)
  const tiedCount=merged?.length??0
  const mergedLabel=tiedCount?'外圈标记对手 '+merged.join('、'):''
  const mergedShort=tiedCount?'外圈 '+tiedCount+' 车':''
  if(game.finished&&game.settings.race){
    const {position:rank,pending,groups,pursuit,pursuitLine,compactPursuit,lapPursuit,uncertain,unknown,reported,decision,compactDecision,confirmedGap,compactRange,first,adjacent,movement,finalMove,margin,laterLabel}=finishStatus
    const incompleteTiming=reported?reported+' 人已冲线，用时待确认':''
    const incompleteStatus=unknown>reported?(unknown-reported)+' 人冲线状态待确认':''
    const waiting=[incompleteTiming,incompleteStatus].filter(Boolean).join(' · ')
    const status=uncertain?'已完赛 · 名次待确认':Number.isSafeInteger(rank)&&rank>0&&rank<=fieldSize?`完赛 P${rank} / ${fieldSize}`:'已完赛'
    const remaining=pending?` · ${pending} 名对手未冲线`:''
    const room=width-rowHeight-12
    const interval=decision||adjacent||compactRange
    const combinedGap=interval&&first?`${interval} · ${first}`:''
    const comparison=confirmedGap?[compactRange,confirmedGap].filter(Boolean).join(' · '):combinedGap
    const extra=comparison&&labelFits(ctx,stacked?comparison:status+' · '+comparison,stacked?width:room,rowHeight)?comparison:interval||first||margin||movement||waiting
    const detail=extra?' · '+extra:''
    const combine=detail&&!stacked&&labelFits(ctx,status+detail,room,rowHeight)
    const compactRank=rank&&compactDecision&&!stacked&&!combine?`P${rank} · ${compactDecision}`:''
    const range=uncertain&&compactRange&&!stacked&&!combine?compactRange:''
    const result=compactRank||range||status+(combine?detail:'')
    const briefCount=pending?` · ${pending}人未冲线`:''
    const count=remaining&&labelFits(ctx,result+remaining,room,rowHeight)?remaining:
      pending&&labelFits(ctx,result+briefCount,width,rowHeight)?briefCount:''
    const breakdown=groups?.replaceAll('，',' · ')??''
    const traffic=pending===1&&pursuit&&!margin?`你冲线时${pursuit}`:breakdown
    const heading=result+count
    let line=heading
    if(pending&&!count&&rank&&!compactDecision&&!combine){
      const brief=`P${rank}/${fieldSize}${briefCount}`
      if(labelFits(ctx,brief,width,rowHeight))line=brief
    }
    if(!stacked&&mergedLabel){
      const legend=labelFits(ctx,line+' · '+mergedLabel,room,rowHeight)?mergedLabel:mergedShort
      if(labelFits(ctx,line+' · '+legend,room,rowHeight))line+=' · '+legend
    }
    if(!stacked&&!mergedLabel&&count&&traffic){
      const expanded=heading+' · '+traffic
      const laps=lapPursuit?heading+' · '+lapPursuit:''
      const compact=compactPursuit?heading+' · '+compactPursuit:''
      if(labelFits(ctx,expanded,room,rowHeight))line=expanded
      else if(laps&&labelFits(ctx,laps,room,rowHeight))line=laps
      else if(compact&&labelFits(ctx,compact,room,rowHeight))line=compact
    }
    if(!stacked&&waiting&&!(combine&&extra===waiting)&&labelFits(ctx,line+' · '+waiting,room,rowHeight))line+=' · '+waiting
    if(!stacked&&laterLabel&&(!pending||count)&&labelFits(ctx,line+' · '+laterLabel,room,rowHeight))line+=' · '+laterLabel
    if(!stacked&&finalMove&&(!pending||count)&&labelFits(ctx,line+' · '+finalMove,room,rowHeight))line+=' · '+finalMove
    if(!stacked&&count&&pursuitLine&&labelFits(ctx,line+' · '+pursuitLine,room,rowHeight))line+=' · '+pursuitLine
    if(compactRank&&!labelFits(ctx,line,width,rowHeight)){
      const place=`P${rank}`
      ctx.font=`bold ${fontSize}px Arial, sans-serif`
      const rankWidth=Math.max(60,Math.ceil(ctx.measureText?.(place).width??fontSize*1.5)+18)
      if(width-rankWidth>=60){
        mapLabel(ctx,0,rankWidth,place,'#fff',rowHeight)
        mapLabel(ctx,rankWidth,width-rankWidth,compactDecision,'#fff',rowHeight)
      }else mapLabel(ctx,0,width,place,'#fff',rowHeight)
    }else flagLabel(ctx,0,width,line,rowHeight)
    if(stacked&&(extra||pending&&!count||breakdown||mergedLabel)){
      const missingCount=pending&&!count&&line===heading
      const summary=extra||(missingCount?`${pending} 名对手未冲线`:'')
      let detail=[summary,mergedLabel,waiting!==summary&&waiting,unknown&&missingCount&&`${pending} 名对手未冲线`,traffic,pending>1&&pursuit&&!margin&&`你冲线时${pursuit}`].filter(Boolean).join(' · ')
      if(laterLabel&&labelFits(ctx,detail+' · '+laterLabel,width,rowHeight))detail+=' · '+laterLabel
      if(finalMove&&labelFits(ctx,detail+' · '+finalMove,width,rowHeight))detail+=' · '+finalMove
      if(pursuitLine&&labelFits(ctx,detail+' · '+pursuitLine,width,rowHeight))detail+=' · '+pursuitLine
      const concise=labelFits(ctx,summary,width,rowHeight)?summary:compactDecision||compactRange||(unknown?unknown+' 人记录待确认':summary)
      const laps=lapPursuit&&concise?`${concise} · ${lapPursuit}`:lapPursuit
      const gap=compactPursuit&&concise?`${concise} · ${compactPursuit}`:compactPursuit
      const counted=missingCount&&extra?concise+briefCount:''
      const short=counted&&labelFits(ctx,counted,width,rowHeight)?counted:laps&&labelFits(ctx,laps,width,rowHeight)?laps:gap&&labelFits(ctx,gap,width,rowHeight)?gap:concise||breakdown||`${pending} 名对手未冲线`
      const legend=mergedShort&&[compactDecision||compactRange||concise,mergedShort].filter(Boolean).join(' · ')
      mapLabel(ctx,0,width,detail,'#fff',rowHeight,rowHeight,legend&&labelFits(ctx,legend,width,rowHeight)?legend:short)
    }
  }else if(exit){
    const speeding=Math.abs(game.speed)*3.6>80
    const flag=flagName
    const base=flag?`${flag} ${speeding?'超速 ':''}限速 80`:speeding?'超速 限速 80':slowRow?'限速 80 km/h':exit.label
    const distance=exit.distance&&!slowRow&&(flag||speeding)?' · '+exit.distance:''
    const notice=base+distance
    const untilFinish=exit.distance==='至终点'&&!slowRow
    const short=flag&&speeding?`${flag} 超速 限80`:untilFinish?`${flag||(speeding?'超速':'')}80 至终点`:flag?`${flag} 限 80`:speeding?'超速 限 80':exit.distance&&!slowRow?'限 80 '+exit.distance:base
    const compact=extra&&labelFits(ctx,short+extra,warningSpace,rowHeight)?short+extra:notice
    const warning=extra&&labelFits(ctx,notice+extra,warningSpace,rowHeight)?notice+extra:compact
    const sideLimit=sideWarning?`${flag}${speeding?'超速·':''}限80·${sideWarning}`:''
    const combined=sideLimit&&(!warning.endsWith(extra)||!labelFits(ctx,warning,warningSpace,rowHeight))?sideLimit:warning
    mapLabel(ctx,arrowWidth,warningSpace,combined,speeding?'#ff8661':'#ffcc56',rowHeight,0,sideLimit||short)
  }else if(caution&&inset){
    const warning=signal==='doubleYellow'?'双黄旗 准备停车':yellow?`${flagName} 禁止超车`:fallbackSlow&&signal==='slow80'?Math.abs(game.speed)*3.6>80?'超速 限速 80':'慢行 80 km/h':advance
    const short=fullCourse?'全场黄旗禁超':yellow?warning.replace(' ',''):warning.replace('慢行区 ','慢行 ')
    const range=!extra&&(!approaching||slowRow)?marshalNotice:''
    const detail=extra||(yellow&&approaching&&!slowRow?' · '+advance:range?' · '+range:'')
    const meters=range&&range.replace('距区间 ','距').replace('区内余 ','余').replace(' m','m')
    const brief=meters&&short+'·'+meters
    const compact=brief&&labelFits(ctx,brief,warningSpace,rowHeight)?brief:extra&&labelFits(ctx,short+extra,warningSpace,rowHeight)?short+extra:warning
    const label=detail&&labelFits(ctx,warning+detail,warningSpace,rowHeight)?warning+detail:compact
    const flag=signal==='doubleYellow'?'双黄旗准备停车':yellow?`${flagName}禁超`:signal==='slow80'?Math.abs(game.speed)*3.6>80?'超速·限80':'限80':'前方慢行'
    const sideFlag=sideWarning?`${flag}·${sideWarning}`:''
    const combined=sideFlag&&(!label.endsWith(extra)||!labelFits(ctx,label,warningSpace,rowHeight))?sideFlag:label
    mapLabel(ctx,arrowWidth,warningSpace,combined,yellowFlag,rowHeight,0,sideFlag||short)
  }else if(reverse){
    const direction=motion.startsWith('车头反向，')?'车头反向·正向移动':motion
    const secondRow=spareRow&&!hazardRow
    const note=hazard&&!hazardRow?urgentSide:retreat&&!secondRow?reminder:direction
    const label=arrowWidth?'赛道正向 · '+note:note===direction?direction:`${direction} · ${note}`
    const short=note!==direction||!arrowWidth||!secondRow||retreat||practiceStatus?note:'赛道正向'
    mapLabel(ctx,arrowWidth,warningSpace,label,'#ffb47d',rowHeight,0,short)
    if(secondRow&&retreat)mapLabel(ctx,0,width,reminder,'#ffdc57',rowHeight,rowHeight)
    else if(secondRow&&practiceStatus)mapLabel(ctx,0,width,practiceStatus,'#ffcc56',rowHeight,rowHeight)
    else if(secondRow&&arrowWidth&&!labelFits(ctx,label,warningSpace,rowHeight))mapLabel(ctx,0,width,direction,'#ffb47d',rowHeight,rowHeight)
  }else if((hazard||cluster)&&trafficBesideFlag){
    mapLabel(ctx,0,stacked?width:flagLeft,hazard?hazardLabel:nearbyDetail,nearHazard,rowHeight,0,shortHazard||nearbyShort)
  }else if(hazard&&!chequered&&!passing){
    mapLabel(ctx,0,width,hazardLabel,nearHazard,rowHeight,0,shortHazard)
  }else if(cluster&&!chequered&&!passing){
    const secondRow=stacked&&wingBar&&!retreat
    mapLabel(ctx,groupLeft,groupWidth,nearbyDetail,nearHazard,rowHeight,secondRow?rowHeight:0,nearbyShort)
  }else if(retreat&&!passing){
    const point=!timed&&game.lap===eventLaps(game)?'终点':'下圈'
    const remaining=Math.ceil(game.lap*track.length-game.progress)
    const distance=`正向距${point} ${remaining} m`
    const interruption=restored&&interrupted==='计时条件已改变'?'下圈恢复对比':interrupted
    const message=interruption?`${interruption} · ${reminder}`:reminder
    const full=message+' · '+distance
    mapLabel(ctx,0,width,stacked?message:full,'#ffdc57',rowHeight,0,reminder)
    if(stacked)mapLabel(ctx,0,width,distance,'#ffdc57',rowHeight,rowHeight)
  }else if(approach){
    const short=previousTime?practiceReferenceLabel(game,practice,true):cue.short||approach.replace('弯速采样起点','采样起点').replace('弯入口','弯口')
    mapLabel(ctx,0,warningWidth,approach,'#bce8ff',rowHeight,0,short)
  }else if(showFeedback){
    const detail=practiceStatus?practiceNoticeLabel(ctx,practice,practiceStatus,warningWidth,rowHeight):speeds
    mapLabel(ctx,0,warningWidth,detail,practiceStatus?'#ffcc56':'#92d8ff',rowHeight,0,review.short)
  }else if((finisher||nearestUnknown)&&!reverse&&!entryLabel&&(!wingBar||stacked||!raceBar)&&!chequered&&!passing&&nearCount===1){
    const left=wingBar&&!stacked?wingWidth:0
    const label=finisher||`对手 ${nearestDriver} 记录待确认 · ${nearestDirection}`
    const short=finisher?`${finisherDirection} · 已冲线`:`${nearestDirection} · 待确认`
    mapLabel(ctx,left,width-left,label,'#d1dbe6',rowHeight,wingBar&&stacked?rowHeight:0,short)
  }else if(lapPriority&&!reverse&&!entryLabel&&(!wingBar||stacked||!raceBar)&&!chequered&&!passing){
    const left=wingBar&&!stacked?wingWidth:0
    const detail=labelFits(ctx,lapped.text,width-left,rowHeight)?lapped.text:lapped.compact
    mapLabel(ctx,left,width-left,detail,lapped.gap>0?'#c397ff':'#4fcaff',rowHeight,wingBar&&stacked?rowHeight:0,lapped.short)
  }else if(nearDuel&&nearCount===1&&!entryLabel&&(!wingBar||stacked||!raceBar)&&!chequered){
    const left=wingBar&&!stacked?wingWidth:0
    const short=`${nearestDirection} · P${nearRank}`
    const detail=`${nearestDirection} · ${nearRelation} · 车心${nearDistanceLabel(Math.sqrt(nearestRange),true)}`
    mapLabel(ctx,left,width-left,detail,'#ffce93',rowHeight,wingBar&&stacked?rowHeight:0,short)
  }else if(chase&&!entryLabel&&(!wingBar||stacked||!raceBar)&&!chequered){
    const left=wingBar&&!stacked?wingWidth:0
    const both=withLine&&chaseTrend?`${withLine} · ${chaseTrend}`:''
    const pairLine=pair&&sharedLine?`${pair} · 对手 ${chaseDriver} · ${sharedLine}`:''
    const label=[pairLine,pair,both,withLine,withTrend].find(text=>text&&labelFits(ctx,text,width-left,rowHeight))||chase
    mapLabel(ctx,left,width-left,label,'#ffce93',rowHeight,wingBar&&stacked?rowHeight:0,duelDistance(chaseGap,chaseDriver,map.playerRank,true))
  }else if(lapIssue&&!reverse&&!nearCount&&!entryLabel&&!leaders&&(!wingBar||stacked||!raceBar)&&!chequered&&!passing){
    const left=wingBar&&!stacked?wingWidth:0
    mapLabel(ctx,left,width-left,`${lapIssue} · 本圈无效`,'#ffcc56',rowHeight,wingBar&&stacked?rowHeight:0,'本圈无效')
  }else if(leaders&&!reverse&&!nearCount&&!entryLabel&&(!wingBar||stacked||!raceBar)&&!chequered&&!passing){
    const left=wingBar&&!stacked?wingWidth:0
    const pending=unconfirmed?unconfirmed+' 人记录待确认':''
    const compact=map.compactRange?pending+' · '+map.compactRange:labelFits(ctx,progressLabel,width-left,rowHeight)?progressLabel:pending||leaders
    const estimate=map.compactRange?`${leaders} · ${map.compactRange}`:''
    mapLabel(ctx,left,width-left,estimate||raceProgress,'#d1dbe6',rowHeight,wingBar&&stacked?rowHeight:0,compact)
  }
  let wingStatus
  if(!game.finished&&(sections?.length||gt3)){
    const drsWidth=stacked?width:Math.min(warningWidth,wingWidth)
    const occupied=reverse||retreat||hazard||cluster&&(trafficBesideFlag||!stacked&&raceBar)||approach||showFeedback||!shareFlag&&(!stacked&&chequered||passing)||!stacked&&reservedWidth&&warningWidth<60
    wingStatus=drawDrs(ctx,game,map,track.length,reverse,drsWidth,rowHeight,gt3,caution,occupied,chequered)
  }
  const descriptionWithWing=wingStatus&&description?`${description}，${wingStatus}`:wingStatus||description
  const conditions=different?'与发车条件不同，不更新个人最佳':restored&&next?'已恢复发车条件，本圈重新参与同条件对比':restored&&interrupted!=='计时条件已改变'?'已恢复发车条件':''
  const context=[entryLabel||lastCorner,targetDescription,lapNotice,conditions].filter(Boolean).join('，')
  const summary=context&&descriptionWithWing?`${descriptionWithWing}，${context}`:context||descriptionWithWing
  drawMarshalSectors(ctx,map,game,sectors)
  if(slow)drawSlowLines(ctx,map,slow,game)
  if(next){
    for(const {line,stroke,third} of splits){
      if(!stroke)continue
      ctx.lineWidth=stroke+4;ctx.strokeStyle='#101b2a';ctx.stroke(line)
      ctx.lineWidth=stroke;ctx.strokeStyle=third===next?(focusEntry?'#bcd4ff':'#92d8ff'):'#98a9bf';ctx.stroke(line)
    }
  }
  const constrained=slow?.finish||drsAtFinish||nearCount>0&&separation<(trafficRadius+arcStep+19)**2
  const cell=constrained?4:7
  const showFinish=game.settings.race&&!game.finished
  placed.length=0
  if(tiedMarker)placed.push(playerX,playerY,tiedMarker,playerRadius+(tiedCount>1?8:6))
  else placed.push(playerX,playerY,playerSpace,playerRadius)
  if(showGoal)placed.push(goal.x,goal.y,goal,goal.radius)
  if(timed)drawTimingLine(ctx,map,!retreat&&!reverse&&!caution&&(toStart||crossLineGoal),constrained)
  if(inset&&passing){
    const alongside=passingLabel.endsWith('并排')
    const combineTraffic=!shareFlag&&!stacked&&(!alongside||leftCount+rightCount>1||nearCount>1)
    const notice=combineTraffic&&(shortHazard||cluster)
    const detail=alongside?`快车在${passingLabel.slice(0,2)}`:passingLabel==='快车'?passingDistance:`${passingLabel} ${passingDistance}`
    const short=alongside?passingLabel.slice(0,2):passingLabel==='快车'?`后方 ${Math.ceil(passingGap)} m`:passingLabel
    const full=`蓝旗 · 对手 ${passingDriver} · ${detail}`+(notice?` · ${notice}`:'')
    const combined=`蓝旗 ${short} · ${notice}`
    const compact=notice?combined:`蓝旗 ${detail}`
    const label=labelFits(ctx,full,width-flagLeft,rowHeight)?full:compact
    const fallback=notice&&urgentSide?`蓝旗 · ${urgentSide}`:`蓝旗 ${short}`
    mapLabel(ctx,flagLeft,width-flagLeft,label,'#81caff',rowHeight,0,fallback)
  }
  const step=nearCount&&reserveNearby(map,playerX,playerY,nearCount,room,displayScale)
  const reserved=placed.length
  let flagSize=0,queued=0
  for(let priority=traffic.length-1;priority>=0;priority--){
    if(showFinish&&priority===2)flagSize=reserveFinish(map,cell)
    const layer=traffic[priority]
    queued+=layer.length/5
    for(let index=0;index<layer.length;index+=5){
      placeRival(ctx,map,layer[index],layer[index+1],layer[index+2],layer[index+3],playerX,playerY,playerPose.yaw)
    }
  }
  let mapSummary=summary
  if(game.settings.race){
    if(alongsideFinish?.length){
      alongsideFinish.sort((first,second)=>Math.abs(first.offset)-Math.abs(second.offset))
      const positions=alongsideFinish.map(({driver,offset})=>'对手 '+driver+' 在你'+(offset<0?'左':'右')+'侧 '+nearDistanceLabel(Math.abs(offset)))
      mapSummary=[mapSummary,'按赛道正向看，同时冲线时'+positions.join('，')].filter(Boolean).join('，')
    }
    if(mergedLabel){
      const segments=tiedCount===1?'外圈':'外圈分成 '+tiedCount+' 段，每段'
      const reason=missingSide.length?'，对手 '+missingSide.join('、')+' 与你的横向间距未知':''
      const legend='对手 '+merged.join('、')+' 与你的标记合并，'+segments+'代表一名同时冲线的对手'+reason
      mapSummary=[mapSummary,legend].filter(Boolean).join('，')
    }
    const missing=fieldSize-1-tiedCount-nearCount-queued
    const flags=showFinish?map.flag.wings.length/2:0
    const hidden=queued+flags-(placed.length-reserved)/4
    if(missing>0||hidden>0){
      const position=finished?'冲线时的位置':'当前位置'
      const drivers=unavailable?.length===missing?'对手 '+unavailable.join('、'):missing+' 名对手'
      const coverage=[missing>0&&drivers+' 缺少'+position,hidden>0&&hidden+' 名对手因地图空间不足未显示'].filter(Boolean).join('，')
      const list=finished?'结算表':'暂停排名表'
      mapSummary=[mapSummary,`${coverage}，完整名单见${list}`].filter(Boolean).join('，')
    }
  }
  if(game.wind&&game.settings.race&&!game.finished){
    drawWindBadge(ctx,map,game,inset,displayScale)
    mapSummary=[mapSummary,windMapDescription(game)].filter(Boolean).join('，')
  }
  mapDescription(canvas,map,game,finishStatus,timing,proximity,finished?finishStatus.rankRange||'':raceProgress,mapSummary,checkpoint,focusEntry,signal)
  if(showFinish){
    const {wings,rows}=map.flag
    flagLeader(ctx,map,retreat>0?yellowFlag:'#d1dbe6')
    for(let index=0;index<wings.length;index+=2)finishLine(ctx,wings[index],wings[index+1],startAngle,flagSize,retreat>0,rows)
  }
  for(let index=placed.length-4;index>=reserved;index-=4){
    if(placed[index+2]===map.flag)continue
    drawRival(ctx,placed[index],placed[index+1],placed[index+2],placed[index+3],displayScale,slow||caution)
  }
  if(showGoal)drawGoal(ctx,goal)
  if(nearCount)drawNearby(ctx,playerX,playerY,nearby,nearCount,step,displayScale,slow||caution)
  if(tiedMarker)drawTiedRivals(ctx,playerX,playerY,tiedMarker,tiedCount,displayScale)
  const outline=caution?yellowFlag:'white'
  if(Number.isFinite(playerPose.yaw)){
    if(!arrow){
      arrow=new Path2D()
      arrow.moveTo(0,-12.5);arrow.lineTo(10,7.5);arrow.lineTo(0,4);arrow.lineTo(-10,7.5);arrow.closePath()
    }
    ctx.save()
    ctx.translate(playerX,playerY);ctx.rotate(playerPose.yaw)
    ctx.lineWidth=8;ctx.strokeStyle='#101b2a';ctx.stroke(arrow)
    ctx.lineWidth=5;ctx.strokeStyle=outline;ctx.stroke(arrow)
    ctx.fillStyle='#1d53ed';ctx.fill(arrow);ctx.restore()
  }else{
    mark(ctx,playerX,playerY,'#101b2a',playerRadius+1);mark(ctx,playerX,playerY,outline,playerRadius-1);mark(ctx,playerX,playerY,'#1d53ed',11)
  }
}
