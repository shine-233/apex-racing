import {blueFlagGap,mapRivalMarker,nextTimedSplit} from './lap-results.js'

const layouts=new WeakMap()
const practiceGoals=new WeakMap()
const displaySizes=new WeakMap()
const resize=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
  for(const {target,contentRect} of entries){
    if(contentRect.width&&contentRect.height)displaySizes.set(target,contentRect)
    else displaySizes.delete(target)
  }
}):null
function mapDisplay(canvas){
  if(canvas.nodeType!==1)return canvas
  const cached=displaySizes.get(canvas)
  if(cached)return cached
  const bounds=canvas.getBoundingClientRect()
  if(resize){
    resize.observe(canvas)
    if(bounds.width&&bounds.height)displaySizes.set(canvas,bounds)
  }
  return bounds.width&&bounds.height?bounds:canvas
}
const playerRadius=15,startRadius=9,trafficRadius=18,rivalRadius=9,minRivalRadius=4
const arcStep=8,nearbyRange=12**2,nearbyExit=13**2
const goalRadius=12,goalWeight=1.6,goalTip=7,goalStroke=3,goalRing=5,goalOutline=9
const highlightedMarkers=new WeakMap()
const blueFlag='#46adff',yellowFlag='#ffdc37'
const offsets=Array.from({length:12},(_,index)=>{
  const angle=Math.ceil(index/2)*(index%2?1:-1)*Math.PI/6
  return [Math.cos(angle),Math.sin(angle)]
})
let arrow
export function practiceGoal(game,length){
  if(!game?.path||game.settings?.race||!Number.isFinite(game.practiceTarget)||!Number.isFinite(game.progress))return null
  let goal=practiceGoals.get(game)
  if(!goal||goal.target!==game.practiceTarget||goal.path!==game.path){
    const target=game.practiceTarget
    const launchIndex=Math.round((target-180)/game.path.step)
    const lapOffset=Number.isFinite(launchIndex)?Number(launchIndex<0):Math.ceil((game.progress-target)/length)
    goal={target,path:game.path,distance:target+lapOffset*length,passed:false}
    practiceGoals.set(game,goal)
  }
  if(game.resetSerial!==goal.resetSerial)goal.passed=false
  if(game.progress>=goal.distance)goal.passed=true
  goal.resetSerial=game.resetSerial
  return goal
}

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

function layout(canvas,track,path,zones,target,timed,inset){
  const {width,height}=canvas
  const cached=layouts.get(canvas)
  if(cached?.track===track&&cached.path===path&&cached.width===width&&cached.height===height&&cached.zones===zones&&cached.target===target&&cached.timed===timed&&cached.inset===inset)return cached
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
  const margin=Math.max(goalMargin,trafficRadius+arcStep*(timed?0.5:1.5),playerRadius+2*(timed?minRivalRadius:rivalRadius))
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
    const first=start/path.step,last=(end>start?end:end+track.length)/path.step
    const append=station=>{
      const index=Math.floor(station),fraction=station-index
      const from=path.get(index),to=path.get(index+1)
      const east=mapX(from.x+(to.x-from.x)*fraction),south=mapY(from.z+(to.z-from.z)*fraction)
      line.lineTo(east,south)
      if(hidden&&hidden.size<splits.length){
        for(const split of splits){
          const dx=east-split.x,dy=south-split.y
          const along=dx*split.forwardX+dy*split.forwardY
          const across=Math.max(0,Math.abs(dx*split.forwardY-dy*split.forwardX)-10)
          if(along**2+across**2<12**2)hidden.add(split)
        }
      }
    }
    append(first)
    for(let index=Math.floor(first)+1;index<last;index++)append(index)
    append(last)
    return line
  }
  const sections=zones?.map(zone=>{
    const crossesLine=zone.start>zone.end&&zone.end>0
    return {zone,line:sectionLine(zone.start,zone.end),
      beforeFinish:crossesLine?sectionLine(zone.start,0):null,
      afterFinish:crossesLine?sectionLine(0,zone.end):null}
  })
  function marker(distance){
    const station=distance/path.step,index=Math.floor(station),fraction=station-index
    const from=path.get(index),to=path.get(index+1)
    const east=to.x-from.x,south=to.z-from.z
    return {x:mapX(from.x+east*fraction),y:mapY(from.z+south*fraction),east,south}
  }
  const goal=target!=null?marker(target):null
  if(goal){
    const norm=Math.hypot(goal.east,goal.south)||1
    goal.forwardX=goal.east/norm
    goal.forwardY=goal.south/norm
  }
  const startX=mapX(points[0].x),startY=mapY(points[0].z)
  const startAngle=points.length>1?Math.atan2(points[1].z-points[0].z,points[1].x-points[0].x):0
  const flag={shape:'flag',sine:Math.sin(startAngle),cosine:Math.cos(startAngle)}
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
      if(splits.some(split=>(split.x-x)**2+(split.y-y)**2<28**2))continue
      const deltaX=-south*10/norm,deltaY=east*10/norm
      const line=new Path2D()
      line.moveTo(x-deltaX,y-deltaY);line.lineTo(x+deltaX,y+deltaY)
      splits.push({x,y,line,distance,third,forwardX:east/norm,forwardY:south/norm,stroke:0})
    }
  }
  let slow
  function slowOverlay(active){
    if(!active?.length)return null
    const count=active.length
    if(slow?.zones.length===count&&slow.zones.every((zone,index)=>zone===active[index]))return slow
    const lines=[],edges=[],approaches=[],hidden=new Set(),spans=[]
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
      lines.push(course)
      spans.push({start:0,stop:track.length,full:true})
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
        lines.push(sectionLine(start,stop,hidden))
        spans.push({start,stop})
        edges.push(marker(start),marker(stop))
        reserve(start,stop)
        start=next
      }
    }
    for(const split of splits)if(nearEdge(edges,split.x,split.y))hidden.add(split)
    slow={zones:active.slice(),spans,lines,approaches,finish:wraps||nearEdge(edges,startX,startY),hidden}
    return slow
  }
  const entry={track,path,width,height,inset,zones,sections,course,deck,mapX,mapY,startX,startY,startAngle,flag,traffic:[[],[],[],[]],placed:[],nearby:[],target,goal,timed,splits,slowOverlay,drsAtFinish,frame:0,crossings:new WeakMap(),closeVehicles:new WeakMap()}
  layouts.set(canvas,entry)
  return entry
}

function mark(ctx,east,south,color,radius){
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(east,south,radius,0,Math.PI*2);ctx.fill()
}

function finishLine(ctx,east,south,angle,cell){
  ctx.save();ctx.translate(east,south);ctx.rotate(angle)
  ctx.fillStyle='#101b2a';ctx.fillRect(-cell-2,-2*cell-2,2*cell+4,4*cell+4)
  ctx.fillStyle='#fff'
  for(let row=0;row<4;row++)ctx.fillRect((row%2-1)*cell,(row-2)*cell,cell,cell)
  ctx.restore()
}

function blocksGoalArrow(goal,east,south,size){
  const {forwardX,forwardY,base,reach,halfWidth,weight}=goal
  const deltaX=east-goal.x,deltaY=south-goal.y
  const along=deltaX*forwardX+deltaY*forwardY
  const across=Math.abs(deltaY*forwardX-deltaX*forwardY)
  const clearance=size+goalStroke*weight/2
  return Math.max(0,base-along,along-reach)**2+Math.max(0,across-halfWidth)**2<clearance**2
}

function prepareGoal(goal,playerX,playerY,displayScale){
  const weight=Math.min(goalWeight,Math.max(1,.3/displayScale))
  const gap=Math.hypot(goal.x-playerX,goal.y-playerY)
  goal.weight=weight
  goal.radius=Math.max(goalRadius,playerRadius+1+goalRing*weight/2-gap*.5)
  goal.base=goal.radius+1
  goal.reach=goal.radius+goalTip*weight
  goal.halfWidth=6*weight
  goal.arrow=!!(goal.forwardX||goal.forwardY)&&!blocksGoalArrow(goal,playerX,playerY,playerRadius)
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

function passingDirection(game,east,south){
  if(!Number.isFinite(game.yaw))return '快车'
  const sine=Math.sin(game.yaw),cosine=Math.cos(game.yaw)
  const forward=east*sine-south*cosine,right=east*cosine+south*sine
  const side=Math.abs(right)<(game.car?.width??2)/2?'':right<0?'左':'右'
  if(Math.abs(forward)<(game.car?.length??5)/2)return side?side+'侧':'近车'
  if(forward>0)return side?side+'前':'前方'
  return side?side+'后':'后方'
}

function drawRival(ctx,east,south,marker,radius,displayScale){
  const small=radius*displayScale<3
  const color=small&&marker.outline||marker.color
  if(small){
    mark(ctx,east,south,'#101b2a',radius)
    radius*=.8
  }else if(marker.outline){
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

function blockingMarker(placed,east,south,radius){
  for(let index=0;index<placed.length;index+=4){
    const deltaX=east-placed[index],deltaY=south-placed[index+1]
    const marker=placed[index+2],size=placed[index+3]
    if(marker?.shape==='flag'){
      const along=Math.max(0,Math.abs(deltaX*marker.cosine+deltaY*marker.sine)-size-2)
      const across=Math.max(0,Math.abs(deltaY*marker.cosine-deltaX*marker.sine)-size*2-2)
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
  const {placed,width,height,inset}=map
  if(blockingMarker(placed,east,south,radius)>=0){
    const size=Math.min(6,radius)
    const obstacle=blockingMarker(placed,east,south,size)
    if(obstacle<0){
      placed.push(east,south,marker,size)
      return
    }
    const arc=placed[obstacle+2]===null
    let deltaX=east-(arc?playerX:placed[obstacle]),deltaY=south-(arc?playerY:placed[obstacle+1])
    if(deltaX*deltaX+deltaY*deltaY<1e-10){deltaX=east-playerX;deltaY=south-playerY}
    const distance=Math.hypot(deltaX,deltaY)||1
    const unitX=deltaX/distance,unitY=deltaY/distance
    const sine=Math.sin(yaw),cosine=Math.cos(yaw)
    const forward=(east-playerX)*sine-(south-playerY)*cosine
    const right=(east-playerX)*cosine+(south-playerY)*sine
    for(let pass=0;pass<2;pass++){
      const candidate=pass?minRivalRadius:size
      const limit=pass?32:20
      for(let shift=pass&&candidate===size?24:4;shift<=limit;shift+=4){
        for(const [dx,dy] of offsets){
          const left=east+shift*(dx*unitX-dy*unitY),top=south+shift*(dy*unitX+dx*unitY)
          if(left<candidate||left>width-candidate||top<inset+candidate||top>height-candidate)continue
          if((left-playerX)**2+(top-playerY)**2<(playerRadius+candidate)**2)continue
          if(forward*((left-playerX)*sine-(top-playerY)*cosine)<0)continue
          if(right*((left-playerX)*cosine+(top-playerY)*sine)<0)continue
          if(blockingMarker(placed,left,top,candidate)>=0)continue
          if(shift>candidate){
            ctx.beginPath();ctx.moveTo(east,south);ctx.lineTo(left,top)
            ctx.lineWidth=3;ctx.strokeStyle='#101b2a';ctx.stroke()
          }
          placed.push(left,top,marker,candidate)
          return
        }
      }
    }
    radius=minRivalRadius
  }
  placed.push(east,south,marker,radius)
}

function laneScale(vehicle){
  return Math.max(.55,Math.min(1.45,1-(vehicle.road?.curve??0)*(vehicle.side??0)))
}

function acrossBarrier(road,east,south){
  const side=(east-road.x)*road.rx+(south-road.z)*road.rz
  const inset=side<0?road.wallInsetLeft:road.wallInsetRight
  return Math.abs(side)>road.width+5.48-(inset??0)
}

function roadRise(road,east,south){
  const grade=road.grade??0
  if(!grade&&!road.bank)return 0
  const along=east*road.rz-south*road.rx
  const across=east*road.rx+south*road.rz
  return along*grade/Math.sqrt(Math.max(1e-8,1-grade*grade))-across*(road.bank??0)
}

function separateDecks(game,rival,east,south,along){
  const {road,side}=rival
  if(!game.road)return false
  const playerHeight=game.y??game.road.y-(game.road.bank??0)*(game.side??0)
  const rise=road.y-(road.bank??0)*side-playerHeight
  const clearance=rise>0?game.car?.height:(rival.car?.height??game.car?.height)
  if(!(clearance>0&&Math.abs(rise)>=clearance))return false
  const deltaX=east-game.x,deltaZ=south-game.z
  const local=Math.abs(along)*(laneScale(game)+laneScale(rival))*.5<Math.sqrt(nearbyExit)
  const bankChange=local?((game.road.bank??0)-(road.bank??0)):0
  const playerRise=roadRise(game.road,deltaX,deltaZ)+bankChange*side
  const rivalRise=roadRise(road,deltaX,deltaZ)+bankChange*(game.side??0)
  return rise>0?rise>=Math.max(playerRise,rivalRise)+clearance:rise<=Math.min(playerRise,rivalRise)-clearance
}

function nearbyLane(game,rival,along,limit,east,south){
  const scale=(laneScale(game)+laneScale(rival))*.5
  const across=rival.side-(game.side??0)
  const distance=(along*scale)**2+across**2
  if(!Number.isFinite(distance)||distance>=limit)return false
  const contactReach=(game.car?.length??5)**2+(game.car?.width??2)**2+1
  if(distance<=contactReach)return true
  const turn=rival.road.yaw-game.road?.yaw
  const path=game.path
  if(!path?.get||!(path.step>0)||!Number.isFinite(turn))return !Number.isFinite(turn)||Math.cos(turn)>0
  const first=game.progress/path.step,last=first+along/path.step
  for(let index=Math.floor(Math.min(first,last))+1;index<Math.max(first,last);index++){
    const fraction=(index-first)/(last-first)
    const left=game.x+(east-game.x)*fraction,top=game.z+(south-game.z)*fraction
    if(acrossBarrier(path.get(index),left,top))return false
  }
  return true
}

function overlappingRoad(game,rival,along,range,east,south){
  if(!game.road)return false
  const {road}=rival
  if(range<nearbyExit&&along**2>nearbyExit&&acrossBarrier(game.road,east,south)&&acrossBarrier(road,game.x,game.z))return true
  if(!(Math.abs(along)>=35*game.path?.step))return false
  const centerGap=(road.x-game.road.x)**2+(road.z-game.road.z)**2
  return centerGap<(road.width+game.road.width)**2
}

function finishBearing(game,rival,east,south,range,crossing){
  const forward=(game.road?.yaw??game.yaw??0)-Math.PI/2
  if(crossing){
    const ahead=(game.clock-rival.finishTime)*rival.speed
    const across=rival.side-game.side
    if(game.clock===rival.finishTime&&across===0)return null
    if(ahead||across)return forward+Math.atan2(across,ahead)
  }
  if(range>=.01)return Math.atan2(south-game.z,east-game.x)
  if(!rival.finished||rival.finishTime>game.clock)return forward+Math.PI
  if(rival.finishTime<game.clock)return forward
  if(rival.side===game.side)return null
  return forward+(rival.side<game.side?-Math.PI/2:Math.PI/2)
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

function gridOffset(actual,target,blend){
  const sign=Math.sign(actual),size=Math.abs(actual)
  const projected=sign*Math.max(size*.5,Math.min(size*5,sign*target))
  return actual+(projected-actual)*blend
}

function gridMarker(layer,game,rival,marker,playerX,playerY,deltaX,deltaY,gap,blend){
  const side=rival.side-game.side
  const forward=Math.min(43,18+gap*.6)
  const across=Math.max(-10,Math.min(10,side*5))
  const sine=Math.sin(game.road.yaw),cosine=Math.cos(game.road.yaw)
  const east=forward*sine+across*cosine,south=-forward*cosine+across*sine
  const pixels=Math.hypot(deltaX,deltaY)
  const radius=Math.max(minRivalRadius,Math.min(rivalRadius,pixels-playerRadius))
  const scale=Math.max(1,(playerRadius+radius)/(pixels||1))
  const heading=game.yaw??game.road.yaw
  const headX=Math.sin(heading),headY=-Math.cos(heading)
  const ahead=gridOffset((deltaX*headX+deltaY*headY)*scale,east*headX+south*headY,blend)
  const right=gridOffset((deltaY*headX-deltaX*headY)*scale,south*headX-east*headY,blend)
  const size=radius+(5-radius)*blend
  const clearance=Math.max(1,(playerRadius+size)/(Math.hypot(ahead,right)||1))
  const left=playerX+(ahead*headX-right*headY)*clearance
  const top=playerY+(ahead*headY+right*headX)*clearance
  queueRival(layer,left,top,marker,size,gap)
}

function queueNearby(nearby,count,range,marker,direction){
  const vehicle=nearby[count]??{}
  vehicle.range=range;vehicle.marker=marker;vehicle.direction=direction
  let slot=count
  while(slot>0){
    const previous=nearby[slot-1]
    if(previous.range>range||previous.range===range&&previous.marker.layer<=marker.layer)break
    nearby[slot]=previous
    slot--
  }
  nearby[slot]=vehicle
}

function angleGap(first,second){
  if(first===null||second===null)return 0
  const offset=Math.abs(first-second)
  return Math.min(offset,Math.PI*2-offset)
}

function reserveNearby(map,playerX,playerY,count,room,displayScale){
  const {placed,nearby,width,height,inset}=map
  const spacing=Math.max(7,Math.min(15,3+2.5/displayScale))
  const spread=Math.max(.32,Math.min(.5,2/(trafficRadius*displayScale)))
  let outer=0
  for(let index=count-1;index>=0;index--){
    const vehicle=nearby[index]
    let occupied=0
    for(let neighbor=index+1;neighbor<count;neighbor++){
      const other=nearby[neighbor]
      if(angleGap(vehicle.direction,other.direction)*trafficRadius<spacing)occupied|=1<<other.ring
    }
    let ring=0
    while(occupied&(1<<ring))ring++
    vehicle.ring=ring
    outer=Math.max(outer,ring)
    vehicle.spread=vehicle.direction===null?Math.PI:spread
    for(let neighbor=index+1;neighbor<count;neighbor++){
      const other=nearby[neighbor]
      if(other.ring!==ring)continue
      const gap=angleGap(vehicle.direction,other.direction)
      const limit=gap*.5-1.5/trafficRadius
      vehicle.spread=Math.min(vehicle.spread,limit)
      other.spread=Math.min(other.spread,limit)
    }
  }
  let step=arcStep
  if(outer&&room<trafficRadius+(outer+.5)*arcStep){
    for(let index=0;index<count;index++){
      const {direction,spread,ring}=nearby[index]
      if(!ring)continue
      for(let edge=0;edge<4;edge++){
        const angle=(edge-1)*Math.PI/2
        const projection=Math.cos(Math.max(0,angleGap(direction,angle)-spread))
        if(projection<=0)continue
        const space=edge===0?playerY-inset:edge===1?width-playerX:edge===2?height-playerY:playerX
        step=Math.min(step,(space-trafficRadius*projection)/(ring*projection+.5))
      }
    }
    step=Math.max(2,step)
  }
  for(let index=0;index<count;index++){
    const {direction,spread,ring}=nearby[index]
    const radius=trafficRadius+ring*step
    const samples=Math.ceil(2*spread*radius/6)
    for(let sample=0;sample<=samples;sample++){
      const angle=(direction??0)-spread+2*spread*sample/samples
      placed.push(playerX+Math.cos(angle)*radius,playerY+Math.sin(angle)*radius,null,step*.5)
    }
  }
  return step
}

function drawNearby(ctx,playerX,playerY,nearby,count,step,displayScale){
  for(let index=0;index<count;index++){
    const {direction,spread,marker,ring}=nearby[index]
    const radius=trafficRadius+ring*step
    const angle=direction??0
    ctx.lineCap=count>1?'butt':'round'
    ctx.beginPath();ctx.arc(playerX,playerY,radius,angle-spread,angle+spread)
    ctx.lineWidth=step;ctx.strokeStyle='#101b2a';ctx.stroke()
    const detailed=marker.outline&&step*displayScale>=3
    if(detailed){
      ctx.lineWidth=step*(count>1?0.8:1);ctx.strokeStyle=marker.outline;ctx.stroke()
      ctx.lineWidth=step*.55;ctx.strokeStyle='#101b2a';ctx.stroke()
    }
    ctx.lineWidth=step*(detailed?0.4:0.625);ctx.strokeStyle=detailed?marker.color:marker.outline||marker.color;ctx.stroke()
  }
  ctx.lineCap='round'
}

function slowExit(game,spans,length,reverse){
  const station=game.progress-Math.floor(game.progress/length)*length
  for(const {start,stop,full} of spans){
    const inside=start<stop?station>=start&&station<stop:station>=start||station<stop
    if(!inside)continue
    if(reverse)return '慢行 80 km/h'
    const remaining=stop-station+(station>=stop?length:0)
    if(game.settings.race&&game.lap===3&&(full||remaining>=3*length-game.progress))return '限速 80 至终点'
    if(full)return '全圈慢行 80 km/h'
    return `慢行还剩 ${Math.ceil(remaining)} m`
  }
  return ''
}

function mapLabel(ctx,left,width,text,color,rowHeight,top=0){
  if(width<100)return
  ctx.font=`bold ${rowHeight-14}px Arial, sans-serif`
  ctx.textBaseline='middle'
  ctx.fillStyle='#101b2ae6';ctx.fillRect(left,top,width,rowHeight)
  ctx.fillStyle=color;ctx.fillText(text,left+9,top+rowHeight/2,width-18)
}

function finishLabel(ctx,game,width,rowHeight){
  const rank=game.racePosition
  const status=Number.isSafeInteger(rank)&&rank>0&&rank<=game.rivals.length+1?`完赛 P${rank} / ${game.rivals.length+1}`:'已完赛'
  const cell=Math.floor((rowHeight-8)/4)
  const left=cell*4+12
  ctx.fillStyle='#101b2ae6';ctx.fillRect(0,0,left,rowHeight)
  finishLine(ctx,left/2,rowHeight/2,Math.PI/2,cell)
  mapLabel(ctx,left,width-left,status,'#fff',rowHeight)
}

function courseDirection(ctx,yaw,rowHeight){
  const center=rowHeight/2,size=rowHeight*.34
  ctx.fillStyle='#101b2ae6';ctx.fillRect(0,0,rowHeight,rowHeight)
  ctx.save();ctx.translate(center,center);ctx.rotate(yaw)
  ctx.strokeStyle='#ffb47d';ctx.lineWidth=rowHeight*.09
  ctx.beginPath();ctx.moveTo(0,size);ctx.lineTo(0,-size)
  ctx.moveTo(-size*.72,0);ctx.lineTo(0,-size);ctx.lineTo(size*.72,0)
  ctx.stroke();ctx.restore()
}

function practiceDistance(ctx,map,corner,remaining,crossLine,width,fontSize){
  const prefix=crossLine?'跨线':''
  const suffix=` ${remaining} m`
  if(!corner||!ctx.measureText||/^T\d{1,3}[a-z]?$/i.test(corner))return prefix+(corner||'目标')+suffix
  const digits=Math.max(3,String(remaining).length)
  const cached=map.cornerName
  if(cached&&cached.corner===corner&&cached.width===width&&cached.prefix===prefix&&cached.digits===digits&&cached.fontSize===fontSize)return prefix+cached.label+suffix
  ctx.font=`bold ${fontSize}px Arial, sans-serif`
  const available=width-18-ctx.measureText(prefix+' '+'0'.repeat(digits)+' m').width
  let label=corner
  if(ctx.measureText(label).width>available){
    const letters=Array.from(corner)
    while(letters.length>1&&ctx.measureText(letters.join('')+'…').width>available)letters.pop()
    label=letters.length>1?letters.join('').trimEnd()+'…':'目标'
  }
  map.cornerName={corner,width,prefix,digits,fontSize,label}
  return prefix+label+suffix
}

function drawDrs(ctx,game,sections,length,reverse,width,rowHeight,manualWing,caution,occupied){
  const {progress,settings,player}=game
  const station=progress-Math.floor(progress/length)*length
  const firstLap=!manualWing&&settings.race&&progress<length
  const disabled=settings.wet||firstLap||game.finished
  const braking=game.brake>0||game.handTravel>0
  const ready=game.drsReady&&!braking
  const waitingForPress=game.drsRequest===false
  const opening=ready&&!waitingForPress
  const open=game.trim>0.1
  const activeColor=opening&&open?'#80ff50':ready&&waitingForPress&&!open?'#ffdf74':'#54f5d7'
  let nearest=Infinity,nextDenied=false,inside=manualWing,eligible=manualWing,pending=false,remaining=0
  ctx.lineWidth=10;ctx.lineCap='butt'
  for(const {zone,line,beforeFinish,afterFinish} of sections??[]){
    const {start,end,sensor}=zone
    const active=start<end?station>=start&&station<end:station>=start||station<end
    const distance=start-station+(start<station?length:0)
    const upcoming=!settings.race||progress+distance<length*3
    let allowed=active&&!disabled&&!reverse
    let denied=false,nextSensor=Infinity
    if(settings.race&&!settings.wet&&!game.finished&&!reverse&&(active||upcoming)){
      const record=zone.drivers?.get(player)
      const crossing=Math.floor((progress-sensor)/length)
      const waiting=!record||record.crossing<crossing
      const qualified=record?.crossing===crossing&&record.eligible===true
      pending||=active&&waiting
      allowed=active&&qualified&&!firstLap
      nextSensor=sensor+(Math.max(crossing,record?.crossing??crossing)+1)*length
      denied=!waiting&&!qualified&&(active||nextSensor>progress+distance)
    }
    if(upcoming&&distance<nearest){
      nearest=distance
      nextDenied=denied
    }
    inside||=active
    eligible||=allowed
    if(allowed){
      const toExit=end-station+(station>=end?length:0)
      remaining=Math.max(remaining,settings.race?Math.min(toExit,3*length-progress):toExit)
    }
    const muted=caution||disabled||reverse||denied||(!active&&!upcoming)
    const color=muted?'#98a9bf':allowed?activeColor:'#00dcb5'
    if(beforeFinish&&settings.race&&!caution&&!settings.wet&&!game.finished&&!reverse){
      const carrying=station<end
      const crossingLine=(Math.floor(progress/length)+1)*length
      const laterDenied=denied&&nextSensor>progress+distance
      ctx.strokeStyle=carrying&&!firstLap&&upcoming&&!laterDenied?'#00dcb5':color
      ctx.stroke(beforeFinish)
      if(carrying)ctx.strokeStyle=color
      else if(crossingLine<length||crossingLine>=3*length||denied&&nextSensor>crossingLine)ctx.strokeStyle='#98a9bf'
      else ctx.strokeStyle=allowed?activeColor:'#00dcb5'
      ctx.stroke(afterFinish)
    }else{
      ctx.strokeStyle=color;ctx.stroke(line)
    }
  }
  ctx.lineCap='round'
  if(game.finished||caution||occupied||reverse&&!settings.wet)return
  const unavailable=disabled||(inside?!eligible&&!pending:nextDenied||!Number.isFinite(nearest))
  const color=unavailable?'#98a9bf':eligible?activeColor:'#54f5d7'
  const narrow=width<(rowHeight-14)*9+18
  let status
  if(settings.wet)status='雨天禁用'
  else if(firstLap)status=game.lap>1?'未过线':'首圈禁用'
  else if(open&&(!inside||!opening))status=braking?'制动收翼':'关闭中'
  else if(!inside&&nextDenied)status='下区无资格'
  else if(!inside)status=Number.isFinite(nearest)?(narrow?'距':'距区 ')+Math.ceil(nearest)+' m':'无后续区'
  else if(!eligible)status=pending?'资格待定':'未获资格'
  else if(braking)status='制动关闭'
  else if(!ready)status=game.drsRequest===true?'已按·未开':manualWing?'待命':'区内待命'
  else if(waitingForPress)status='就绪·按住'
  else if(!open)status='开启中'
  else status=Math.round(game.trim*100)+'%'+(!narrow&&remaining>0?' 余'+Math.ceil(remaining)+'m':'')
  mapLabel(ctx,0,width,'DRS '+status,color,rowHeight)
}

export function drawMap(canvas,track,light=false,game=null){
  const ctx=canvas.getContext('2d')
  const practice=practiceGoal(game,track.length)
  const timed=game?.settings?.race===false
  const gt3=game?.setup?.gt3===true
  const manualWing=gt3&&typeof game.drsRequest==='boolean'
  const display=game?.path?mapDisplay(canvas):canvas
  const compact=display.width<140||display.height<100
  const displayScale=Math.min(display.width/canvas.width,display.height/canvas.height)
  const fontSize=Math.max(24,Math.min(56,Math.round(11/displayScale)))
  const wingBar=game?.drsZones?.length||gt3
  const slowZones=!game?.finished&&game?.slowZoneDistance?.zones
  const statusBar=timed||game?.path&&game.settings?.race||slowZones?.length
  const compactBar=canvas.width<fontSize*15.5+36
  const stacked=timed&&compactBar&&(wingBar||practice)
  const rowHeight=fontSize+14
  const inset=stacked?rowHeight*2:wingBar||statusBar?rowHeight:0
  const map=layout(canvas,track,game?.path,game?.drsZones,practice?.target,timed,inset)
  const {width,height,course,sections,mapX,mapY,startX,startY,startAngle,traffic,placed,nearby,goal,splits,slowOverlay,drsAtFinish}=map
  ctx.clearRect(0,0,width,height);ctx.lineCap=ctx.lineJoin='round'
  if(game){ctx.lineWidth=17;ctx.strokeStyle='#101b2acf';ctx.stroke(course)}
  ctx.strokeStyle=light?'#f5f9ff':'#244de0';ctx.lineWidth=game?8:6;ctx.stroke(course)
  if(map.deck){
    ctx.save();ctx.lineCap='butt';ctx.lineWidth=game?17:13
    if(game)ctx.strokeStyle='#101b2a'
    else ctx.globalCompositeOperation='destination-out'
    ctx.stroke(map.deck);ctx.restore()
    ctx.stroke(map.deck)
  }
  if(!game)return mark(ctx,startX,startY,'#ff6033',10)
  const showGoal=goal&&!practice.passed
  const crossLineGoal=showGoal&&game.progress<track.length&&practice.distance>=track.length
  const heading=game.yaw-game.road?.yaw
  const alongSpeed=game.speed*Math.cos(heading)-(game.lat??0)*Math.sin(heading)
  const wrongWay=Math.cos(heading)<-0.38
  const reverse=game.reversing||game.speed< -0.5||alongSpeed< -0.5||wrongWay
  const toStart=timed&&!showGoal&&(practice&&game.lap===1||game.valid===false)&&game.progress<game.lap*track.length
  const slow=slowOverlay(slowZones)
  const exit=slow&&slowExit(game,slow.spans,track.length,reverse)
  const signal=game.finished?'':game.trackSignal
  const yellow=signal==='yellow'||signal==='doubleYellow'
  const finishDistance=3*track.length-game.progress
  const preview=slow&&!exit&&typeof game.slowZoneDistance==='function'&&game.slowZoneDistance(game.progress,true)===0
  const slowDistance=preview?game.slowZoneDistance(game.progress):Infinity
  const approaching=slowDistance>0&&Number.isFinite(slowDistance)&&(!game.settings.race||slowDistance<finishDistance)
  const fallbackSlow=game.slowZoneDistance===undefined&&(signal==='nextSlow'||signal==='slow80')
  const caution=yellow||approaching||fallbackSlow||!!exit
  const lastStraight=game.settings.race&&!game.finished&&game.lap===3&&finishDistance>0&&finishDistance<=100
  const chequered=lastStraight&&!reverse&&!caution
  const passing=signal==='blue'&&game.settings.race&&!lastStraight&&!reverse&&!caution
  const timingRoom=!reverse&&(!caution||stacked||!compactBar)
  const showDistance=timingRoom&&(showGoal||toStart)
  const next=nextTimedSplit(game)
  const splitDistance=(game.lap-1)*track.length+track.length*next/3-game.progress
  const playerX=mapX(game.x),playerY=mapY(game.z)
  const separation=(playerX-startX)**2+(playerY-startY)**2
  if(showGoal)prepareGoal(goal,playerX,playerY,displayScale)
  let covered=next===3?separation<(playerRadius+startRadius)**2:!!next
  if(next){
    for(const split of splits){
      split.stroke=0
      const upcoming=split.third===next
      if(split.third<next||compact&&!upcoming)continue
      if(slow&&slow.hidden.has(split))continue
      const {x,y}=split
      if((x-playerX)**2+(y-playerY)**2<30**2)continue
      if(showGoal&&overlapsGoal(goal,x,y,15))continue
      split.stroke=compact?6:upcoming?5:3
      if(upcoming)covered=false
    }
  }
  const showSplit=next&&timingRoom&&!showDistance&&splitDistance>0&&splitDistance<=(covered?800:180)
  const wingWidth=fontSize*9+18
  const statusWidth=(wingBar||caution)&&!compactBar?width-wingWidth:width
  const targetWidth=showDistance&&showGoal?statusWidth:showDistance||showSplit?Math.min(statusWidth,Math.ceil(fontSize*7.5)+18):0
  const warningWidth=stacked?width:width-targetWidth
  const shareFlag=wingBar&&game.settings.race&&width>=wingWidth+fontSize*8.5+18
  const flagLeft=shareFlag?wingWidth:0
  const arrowWidth=wrongWay&&inset&&!game.finished&&warningWidth>=rowHeight+100?rowHeight:0
  if(arrowWidth)courseDirection(ctx,game.road.yaw,rowHeight)
  if(game.finished&&game.settings.race){
    finishLabel(ctx,game,width,rowHeight)
  }else if(exit){
    const speeding=Math.abs(game.speed)*3.6>80
    const flag=signal==='doubleYellow'?'双黄旗':yellow?'黄旗':''
    const notice=flag?`${flag} 限速 80`:speeding?'超速 限速 80 km/h':exit
    mapLabel(ctx,arrowWidth,warningWidth-arrowWidth,notice,speeding?'#ff8661':'#ffcc56',rowHeight)
  }else if(caution&&inset){
    const advance=approaching&&!reverse?`慢行区 ${Math.ceil(slowDistance/10)*10} m`:reverse?'慢行区预告':'前方慢行区'
    const warning=signal==='doubleYellow'?'双黄旗 准备停车':signal==='yellow'?'黄旗 禁止超车':fallbackSlow&&signal==='slow80'?'慢行 80 km/h':advance
    mapLabel(ctx,arrowWidth,warningWidth-arrowWidth,warning,yellowFlag,rowHeight)
  }else if(arrowWidth){
    mapLabel(ctx,arrowWidth,width-arrowWidth,'赛道正向','#ffb47d',rowHeight)
  }else if(chequered&&inset){
    mapLabel(ctx,flagLeft,width-flagLeft,`终点 ${Math.ceil(finishDistance)} m`,'#fff',rowHeight)
  }
  if(showDistance){
    const remaining=Math.ceil((toStart?game.lap*track.length:practice.distance)-game.progress)
    const startLabel=!practice||game.lap>1||remaining>track.length?'距计时':'起点'
    const label=toStart?`${startLabel} ${remaining} m`:practiceDistance(ctx,map,game.practiceLabel,remaining,crossLineGoal,targetWidth,fontSize)
    mapLabel(ctx,stacked?0:width-targetWidth,targetWidth,label,'#ffdc57',rowHeight,stacked?rowHeight:0)
  }else if(showSplit){
    const label=next===3?'终点 ':`分段 ${next} `
    mapLabel(ctx,stacked?0:width-targetWidth,targetWidth,label+Math.ceil(splitDistance)+' m','#92d8ff',rowHeight,stacked?rowHeight:0)
  }
  for(const layer of traffic)layer.length=0
  map.frame++
  let nearCount=0,passingGap=Infinity,passingLabel='快车'
  const room=Math.min(playerX,width-playerX,playerY-inset,height-playerY)
  const gridBlend=game.settings.race&&game.lap===1&&game.resetSerial===1&&!reverse?
    Math.max(0,1-game.clock/2)*Math.max(0,Math.min(1,(room-33)/17))*Math.max(0,Math.cos(heading)):0
  for(let index=0;index<game.rivals.length;index++){
    const rival=game.rivals[index]
    const {road,side}=rival
    const east=road.x+road.rx*side,south=road.z+road.rz*side
    const rivalX=mapX(east),rivalY=mapY(south)
    const deltaX=rivalX-playerX,deltaY=rivalY-playerY
    const separation=deltaX*deltaX+deltaY*deltaY
    const range=(east-game.x)**2+(south-game.z)**2
    const gap=rival.distance-game.progress
    const along=gap-Math.round(gap/track.length)*track.length
    const otherDeck=range<nearbyExit&&separateDecks(game,rival,east,south,along)
    const previous=map.closeVehicles.get(rival)
    const persistent=previous?.frame===map.frame-1&&previous.serial===game.resetSerial&&!(game.clock<previous.time)
    const limit=persistent?nearbyExit:nearbyRange
    const close=game.settings.race&&!game.finished&&!otherDeck&&range<limit&&nearbyLane(game,rival,along,limit,east,south)
    if(close){
      const state=previous??{}
      state.serial=game.resetSerial;state.frame=map.frame;state.time=game.clock
      if(!previous)map.closeVehicles.set(rival,state)
    }
    const onGrid=!otherDeck&&gridBlend>0&&gap>0&&gap<50&&separation<45**2
    const separate=otherDeck||(!close&&!onGrid&&separation<(playerRadius+minRivalRadius)**2&&overlappingRoad(game,rival,along,range,east,south))
    const displaced=separate&&separation<(playerRadius+minRivalRadius)**2
    let marker=mapRivalMarker(game,index,track.length)
    if(!separate&&passing&&!rival.finished&&gap>0){
      const distance=blueFlagGap(gap,rival.speed,track.length)
      if(Number.isFinite(distance))marker=highlighted(marker,blueFlag)
      if(distance<passingGap){
        passingGap=distance
        passingLabel=close?passingDirection(game,east-game.x,south-game.z):'快车'
      }
    }else if(!separate&&caution&&!rival.finished&&Math.abs(side)<(road.width??6)+.72&&Math.hypot(rival.speed,rival.sideSpeed??0)<=1.6){
      marker=highlighted(marker,yellowFlag)
    }
    const crossing=game.finished&&marker.shape==='ring'&&rival.previousDistance<3*track.length&&rival.distance>=3*track.length
    const layer=traffic[crossing?3:marker.layer]
    const priorityGap=rival.finished?Math.abs(game.clock-rival.finishTime):Math.abs(along)
    if(close){
      queueNearby(nearby,nearCount++,range,marker,range<0.01?null:Math.atan2(south-game.z,east-game.x))
    }else if(onGrid){
      const blend=gridBlend*Math.min(1,(50-gap)/8,(45-Math.sqrt(separation))/8)
      gridMarker(layer,game,rival,marker,playerX,playerY,deltaX,deltaY,gap,blend)
    }else if(separation>=(playerRadius+rivalRadius)**2){
      queueRival(layer,rivalX,rivalY,marker,rivalRadius,priorityGap)
    }else if(displaced){
      crossingMarker(map,layer,game,rival,marker,playerX,playerY,deltaX,deltaY,Math.sqrt(separation),priorityGap)
    }else if(game.finished){
      const angle=finishBearing(game,rival,east,south,range,crossing)
      if(angle===null){
        queueNearby(nearby,nearCount++,range,marker,null)
        continue
      }
      const reach=playerRadius+rivalRadius
      queueRival(layer,playerX+Math.cos(angle)*reach,playerY+Math.sin(angle)*reach,marker,rivalRadius,priorityGap)
    }else{
      if(separation<.01)continue
      const pixels=Math.sqrt(separation)
      const radius=Math.max(minRivalRadius,pixels-playerRadius)
      const scale=(playerRadius+radius)/pixels
      queueRival(layer,playerX+deltaX*scale,playerY+deltaY*scale,marker,radius,priorityGap)
    }
  }
  if(!game.finished&&(sections?.length||manualWing)){
    const drsWidth=Math.min(warningWidth,wingWidth)
    drawDrs(ctx,game,sections,track.length,reverse,drsWidth,rowHeight,manualWing,caution,wrongWay||!shareFlag&&(chequered||Number.isFinite(passingGap)))
  }
  if(slow){
    ctx.lineCap='butt'
    if(slow.approaches.length){
      ctx.lineWidth=10;ctx.strokeStyle='#ffe078';ctx.setLineDash([6,4])
      for(const {line,start,lastLap} of slow.approaches){
        if(!game.settings.race||game.progress<2*track.length)ctx.stroke(line)
        else if(lastLap&&game.progress<2*track.length+start)ctx.stroke(lastLap)
      }
      ctx.setLineDash([])
    }
    ctx.lineWidth=14;ctx.strokeStyle='#ffb21e'
    for(const line of slow.lines)ctx.stroke(line)
    ctx.lineCap='round'
  }
  if(next){
    for(const {line,stroke,third} of splits){
      if(!stroke)continue
      ctx.lineWidth=stroke+4;ctx.strokeStyle='#101b2a';ctx.stroke(line)
      ctx.lineWidth=stroke;ctx.strokeStyle=third===next?'#92d8ff':'#98a9bf';ctx.stroke(line)
    }
  }
  const constrained=slow?.finish||drsAtFinish
  const cell=constrained?4:7
  const showFinish=game.settings.race&&!game.finished
  placed.length=0
  if(showFinish){
    placed.push(startX,startY,map.flag,cell)
  }else if(timed&&separation>playerRadius**2){
    const radius=Math.min(constrained?6:startRadius,Math.sqrt(separation)-playerRadius)
    if(!showGoal||!overlapsGoal(goal,startX,startY,radius)){
      if(constrained)mark(ctx,startX,startY,'#101b2a',radius)
      mark(ctx,startX,startY,toStart||crossLineGoal?'#ffdc57':'#ff6033',constrained?radius*.7:radius)
    }
  }
  if(showGoal)drawGoal(ctx,goal)
  if(inset&&Number.isFinite(passingGap)){
    const distance=passingGap<.1?'<0.1':passingGap<10?passingGap.toFixed(1):Math.ceil(passingGap)
    mapLabel(ctx,flagLeft,width-flagLeft,`蓝旗 ${passingLabel} ${distance} m`,'#81caff',rowHeight)
  }
  const step=nearCount&&reserveNearby(map,playerX,playerY,nearCount,room,displayScale)
  const reserved=placed.length
  for(let priority=traffic.length-1;priority>=0;priority--){
    const layer=traffic[priority]
    for(let index=0;index<layer.length;index+=5){
      placeRival(ctx,map,layer[index],layer[index+1],layer[index+2],layer[index+3],playerX,playerY,game.yaw)
    }
  }
  if(showFinish)finishLine(ctx,startX,startY,startAngle,cell)
  for(let index=placed.length-4;index>=reserved;index-=4){
    drawRival(ctx,placed[index],placed[index+1],placed[index+2],placed[index+3],displayScale)
  }
  if(nearCount)drawNearby(ctx,playerX,playerY,nearby,nearCount,step,displayScale)
  const outline=caution?yellowFlag:'white'
  if(Number.isFinite(game.yaw)){
    if(!arrow){
      arrow=new Path2D()
      arrow.moveTo(0,-12.5);arrow.lineTo(10,7.5);arrow.lineTo(0,4);arrow.lineTo(-10,7.5);arrow.closePath()
    }
    ctx.save()
    ctx.translate(playerX,playerY);ctx.rotate(game.yaw)
    ctx.lineWidth=5;ctx.strokeStyle=outline;ctx.stroke(arrow)
    ctx.fillStyle='#1d53ed';ctx.fill(arrow);ctx.restore()
  }else{
    mark(ctx,playerX,playerY,outline,playerRadius);mark(ctx,playerX,playerY,'#1d53ed',11)
  }
}
