import {replayTrafficAt,type ReplayTraffic} from './lap-traffic.ts'
import {gridColors} from './race-format.js'
interface Station {x:number,z:number,rx:number,rz:number,width:number}
export interface CoachPath {step:number,get:(index:number)=>Station}
interface Reading {time:number,side:number,brake:number}
interface Run {points:(Reading|undefined)[],reference?:Run,traffic?:ReplayTraffic,number?:number}
interface Vertex {x:number,y:number}
interface Sample extends Vertex {index:number,time:number,brake:number}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const valid=(p:Reading|undefined):p is Reading=>!!p&&Number.isFinite(p.time)&&Number.isFinite(p.side)

// Locations are reconstructed from the immutable circuit samples. No world
// coordinates are copied into the 120 Hz telemetry or retained across sessions.
export function routeWindow(path:CoachPath,run:Run,range:[number,number],step:number,width:number,height:number){
  const [start,end]=range
  if(!(path.step>0&&step>0&&end>start))return
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  const rows:{a:Vertex,b:Vertex,current?:Sample,reference?:Sample}[]=[]
  const current:Sample[]=[],reference:Sample[]=[]
  for(let index=start;index<=end;index++){
    const station=index*step/path.step,k=Math.floor(station),t=station-k
    const p=path.get(k),q=path.get(k+1)
    const x=mix(p.x,q.x,t),y=mix(p.z,q.z,t),half=mix(p.width,q.width,t)
    const dx=mix(p.rx,q.rx,t),dy=mix(p.rz,q.rz,t),norm=Math.hypot(dx,dy)
    if(!(norm>0&&half>0&&Number.isFinite(x+y+half)))return
    const across=(side:number)=>{
      const u=x+dx*side/norm,v=y+dy*side/norm
      left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v)
      return {x:u,y:v}
    }
    const loc=(reading:Reading|undefined,list:Sample[])=>{
      if(!valid(reading))return
      const sample={...across(reading.side),index,time:reading.time,brake:reading.brake}
      list.push(sample)
      return sample
    }
    rows.push({a:across(-half),b:across(half),current:loc(run.points[index],current),reference:loc(run.reference?.points[index],reference)})
  }
  if(current.length<2)return
  const scale=Math.min((width-68)/Math.max(.1,right-left),(height-96)/Math.max(.1,bottom-top))
  const screen=(p:Vertex)=>{p.x=width*.5+(p.x-(left+right)*.5)*scale;p.y=height*.5+(p.y-(top+bottom)*.5)*scale}
  for(const row of rows){screen(row.a);screen(row.b);if(row.current)screen(row.current);if(row.reference)screen(row.reference)}
  function nearest(x:number,y:number,preferred:number){
    let near=Infinity,index=preferred
    for(const p of current){
      const d=(x-p.x)**2+(y-p.y)**2
      if(d<near-.01||Math.abs(d-near)<=.01&&Math.abs(p.index-preferred)<Math.abs(index-preferred)){near=d;index=p.index}
    }
    return index
  }
  function position(time:number,list=current){
    if(!list.length||!Number.isFinite(time)||time<list[0].time||time>list[list.length-1].time)return
    let a=0,b=list.length-1
    while(b-a>1){const mid=(a+b)>>>1;if(list[mid].time<=time)a=mid;else b=mid}
    const p=list[a],q=list[b]
    if(time===p.time)return p
    if(time===q.time)return q
    if(q.index!==p.index+1||q.time<=p.time)return
    const t=(time-p.time)/(q.time-p.time)
    return {x:mix(p.x,q.x,t),y:mix(p.y,q.y,t),time,index:mix(p.index,q.index,t),brake:mix(p.brake,q.brake,t)}
  }
  const first=current[0],last=current[current.length-1]
  const length=step*(run.points.length-1)
  function opponents(time:number,selection=-1){
    if(!run.traffic||selection===-2||length<=0)return []
    const cars=[]
    for(const driver of replayTrafficAt(run.traffic,time)){
      if(selection>=0&&selection!==driver.index)continue
      const distance=((driver.distance%length)+length)%length
      if(distance<start*step||distance>end*step)continue
      const k=Math.floor(distance/path.step),t=distance/path.step-k
      const p=path.get(k),q=path.get(k+1)
      const dx=mix(p.rx,q.rx,t),dy=mix(p.rz,q.rz,t),norm=Math.hypot(dx,dy)
      if(!(norm>0))continue
      const car={...driver,x:mix(p.x,q.x,t)+dx*driver.side/norm,y:mix(p.z,q.z,t)+dy*driver.side/norm}
      screen(car)
      cars.push(car)
    }
    return cars
  }
  function timing(time:number,selection=-1){
    const point=position(time),other=position(time,reference),cars=opponents(time,selection)
    const rival=selection>=0?cars[0]:undefined
    return {point,other,cars,gap:point&&other?(point.index-other.index)*step:undefined,
      rivalGap:point&&rival?rival.distance-((run.number??1)-1)*length-point.index*step:undefined,rival}
  }
  function buildBackground(){
    const background=document.createElement('canvas')
    background.width=width;background.height=height
    const ctx=background.getContext('2d')
    if(!ctx)return
    ctx.fillStyle='#f8fbff';ctx.fillRect(0,0,width,height)
    ctx.lineCap='round';ctx.lineJoin='round'
    const polyline=(select:(row:typeof rows[number])=>Vertex|undefined,color:string,size:number,dash:number[]=[])=>{
      ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=size;ctx.setLineDash(dash)
      let pen=false
      for(const row of rows){
        const v=select(row)
        if(!v){pen=false;continue}
        if(pen)ctx.lineTo(v.x,v.y);else ctx.moveTo(v.x,v.y)
        pen=true
      }
      ctx.stroke();ctx.setLineDash([])
    }
    ctx.fillStyle='#dae5ef';ctx.beginPath()
    for(const row of rows)ctx.lineTo(row.a.x,row.a.y)
    for(let i=rows.length-1;i>=0;i--)ctx.lineTo(rows[i].b.x,rows[i].b.y)
    ctx.closePath();ctx.fill('evenodd')
    polyline(row=>row.a,'#8295a6',1.4);polyline(row=>row.b,'#8295a6',1.4)
    polyline(row=>row.current,'#2154df',3.7)
    polyline(row=>row.current&&row.current.brake>.12?row.current:undefined,'#c53919',4.5)
    polyline(row=>row.reference,'#ac4c00',2.5,[7,5])
    ctx.font='bold 17px system-ui';ctx.fillStyle='#2154df';ctx.fillText('本圈走线',20,24)
    ctx.fillStyle='#c53919';ctx.fillText('制动段',130,24)
    if(reference.length){ctx.fillStyle='#ac4c00';ctx.fillText('参考走线 · 同用时位置',235,24)}
    const bar=Math.pow(10,Math.floor(Math.log10(110/scale)))
    const meters=bar*(bar*5*scale<=110?5:bar*2*scale<=110?2:1)
    ctx.strokeStyle='#193957';ctx.lineWidth=2;ctx.beginPath()
    ctx.moveTo(19,height-21);ctx.lineTo(19,height-15);ctx.lineTo(19+meters*scale,height-15);ctx.lineTo(19+meters*scale,height-21);ctx.stroke()
    ctx.fillStyle='#193957';ctx.font='15px system-ui';ctx.fillText(meters.toFixed(meters<1?1:0)+' m',27+meters*scale,height-11)
    return background
  }
  let background:HTMLCanvasElement|undefined
  function draw(target:CanvasRenderingContext2D,time:number|undefined,selection=-1){
    background??=buildBackground()
    if(!background)return
    target.drawImage(background,0,0)
    if(time===undefined)return
    const dot=(v:Vertex|undefined,radius:number,color:string,hollow:boolean)=>{
      if(!v)return
      target.beginPath();target.arc(v.x,v.y,radius,0,Math.PI*2)
      target.lineWidth=hollow?7:3;target.strokeStyle='#fff';target.stroke()
      if(hollow){target.lineWidth=4;target.strokeStyle=color;target.stroke()}
      else{target.fillStyle=color;target.fill()}
    }
    const {point,other,cars,gap,rivalGap,rival}=timing(time,selection)
    for(const car of cars){
      dot(car,8,car.finished?'#687b8a':gridColors[car.index],car.finished)
      const offset=car.y<height*.5?17:-17
      target.font='bold 15px system-ui';target.textAlign='center';target.lineWidth=3;target.strokeStyle='#fff'
      target.strokeText(String(car.index+1),car.x,car.y+offset+5)
      target.fillStyle='#152c42';target.fillText(String(car.index+1),car.x,car.y+offset+5)
    }
    dot(other,11,'#ac4c00',true);dot(point,7,'#2154df',false)
    target.fillStyle='#193957';target.textAlign='right';target.font='bold 17px system-ui'
    target.fillText(time.toFixed(2)+' s',width-20,24)
    if(rival&&rivalGap!==undefined){
      target.textAlign='center'
      const relation=rival.finished?'已冲线':Math.abs(rivalGap)<.05?'并行':(rivalGap>0?'领先 ':'落后 ')+Math.abs(rivalGap).toFixed(1)+' m'
      target.fillText('对手 '+(rival.index+1)+' · '+relation,width*.5,height-12)
      target.textAlign='right'
    }
    if(gap!==undefined){
      target.fillText(Math.abs(gap)<.05?'并行':(gap>0?'领先 ':'落后 ')+Math.abs(gap).toFixed(1)+' m',width-20,height-12)
    }
    target.textAlign='left'
  }
  return {first,last,position,nearest,draw,reference,opponents,timing}
}
