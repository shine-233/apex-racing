import {clamp,wrap} from './catalog.js'
import {wheelRubberTransfer} from './rubber-transfer.js'

export const garagePlans={
  QA:{count:49,gaps:[4,22,40,42],offices:['FOM','FOM','FIA','FIA','FIA','FIA'],rear:['FIA VIP','F1 VIP','F1 VIP','F1 VIP','SERVICE','SERVICE','SERVICE','SERVICE'],ends:[10,13,17,20,24,27,31,34,38,41],pitch:6,depth:15,accent:0x761d45},
  GB:{count:41,gaps:[15,25,33],offices:['FOM','FOM','FIA','FIA','FIA','FIA'],special:{16:'FIA',32:'TYRES',33:'TYRES'},rear:['FOM','FOM'],ends:[9,12,15,19,22,25,28,31,36,39],pitch:360/44,accent:0x1c3658},
  JP:{count:54,gaps:[4,12,20,26,27,35,43],offices:['FOM','FOM','FOM','FOM'],special:{25:'FOM',26:'FOM',27:'FIA VIP'},rear:['FOM','FOM','FIA','FIA','FIA','FIA','FIA'],ends:[8,12,16,20,24,31,35,39,43,47],reverse:true,pitch:4.72,center:12,accent:0x173957},
  CN:{count:36,gaps:[3,9,15,21,27,33],offices:['FIA','FIA','FIA','FOM'],rear:['FOM','FIA VIP','STORAGE'],ends:[7,10,13,16,19,22,25,28,31,33],pitch:7.2,center:8,accent:0xb42029},
  NL:{count:34,gaps:[28],passages:[8.5],pitch:6.25,depth:20,offices:['FIA','FIA','FIA'],special:{16:'FOM'},ends:[6,9,12,15,19,22,25,28,31,34],accent:0xf47214},
  BH:{count:39,gaps:[3,9,15,21,27,33],passages:[12.8,6.4,6.4,6.4,6.4,6.4],offices:['FIA','FIA','FOM'],rear:['STORAGE'],ends:[7,10,14,17,21,25,28,32,35,38],accent:0x9d2036},
  ES:{count:48,gaps:[23],offices:['FOM','FIA','FIA','FIA','FIA'],rear:['FOM'],ends:[10,15,19,23,27,31,35,39,43,47],pitch:5.2,accent:0xc12329},
  IT3:{count:20,gaps:[],offices:['FOM'],rear:['FIA','FIA'],ends:[2,4,5,7,8,10,12,14,16,18],pitch:10.8,accent:0xb5362b,left:true},
  RU:{count:33,gaps:[5,11,17,23,29],offices:['FIA','FIA','FIA','FIA','FOM'],ends:[8,11,14,17,20,23,26,28,31,33],accent:0x32689b},
  DE:{count:33,gaps:[3,9,15,21,27],passages:[19.5,8.6,7.8,7.8,8.3],offices:['FOM','FIA','FIA'],accent:0xbc2836,pitch:6.7,depth:18.5},
  DE3:{count:47,gaps:[25],passages:[6.1],offices:['FOM','FOM','FIA','FIA','FIA'],rear:['HOT LAPS','HOT LAPS','HOT LAPS','RESERVE'],accent:0x205787,ends:[9,13,17,21,25,29,33,36,40,43],pitch:4,depth:17.4,
    widths:Array.from({length:47},(_,index)=>{
      const door=index<13?index:index+1
      if(door<3)return [3.7,3.8,3.7][door]
      if(door===25||door===26)return 3.5
      if(door>=46)return 3.8
      return (door<13?door+1:door)%3===0?3.9:4
    })},
  HU:{count:36,gaps:[6,12,18,24,30],offices:['FIA VIP','FIA','FIA','FIA','FOM','FOM'],accent:0xa82434},
  AT:{count:32,gaps:[4,18],offices:['FIA','FIA','FIA','FOM'],accent:0xc92535,ends:[7,10,13,16,19,22,24,27,30,32]},
  US:{count:34,gaps:[6,12,18,24,30],offices:['FIA','FIA','FOM'],rear:['FOM'],accent:0xd04b2f,pitch:6.72,center:-72,left:true},
  US3:{count:43,gaps:[22],offices:['FOM','LVGP','LVGP','LVGP','FIA','FIA','FIA'],rear:['TYRES','LVGP','LVGP','LVGP','LVGP','LVGP'],accent:0xd33768,pitch:6.9,center:-42,left:true},
  SG:{count:41,gaps:[5,14,23,32],offices:['FOM','FIA','FIA','FIA','FOM'],accent:0x94244e,ends:[9,13,16,20,24,27,30,34,38,41],center:-12,left:true},
  BR:{count:24,gaps:[11],offices:['FIA'],rear:['TYRES','TYRES','TYRES'],accent:0x1f9351,pitch:8.2,center:-16,left:true,ends:[3,5,7,9,11,13,15,17,19,21]},
  AU:{count:41,gaps:[5,14,23,32],offices:[],rear:['FIA','FIA','FIA','FIA','FIA'],accent:0x16765c,reverse:true,ends:[3,7,11,14,17,21,25,29,32,36],annex:{count:2,width:9.3,gap:6.4}},
  MX:{count:33,gaps:[3,9,15,21,27],offices:['FIA','FIA','FOM'],accent:0x197150},
  AZ:{count:44,gaps:[20],offices:['FIA','FIA','FIA','FIA','FOM','FOM'],rear:['TYRES','TYRES','TYRES'],accent:0x087997,ends:[10,13,17,20,24,27,31,34,38,41],center:-56,left:true},
  AE:{count:40,gaps:[22],offices:['FIA','FIA','FIA','FIA','FOM','FOM'],rear:['STORAGE','F1 VIP','F1 VIP'],accent:0x028786,ends:[9,13,16,19,22,25,28,31,34,37]},
  IT2:{count:35,gaps:[11,14,17,23,29],offices:['FIA','FIA','FIA','FOM','FOM'],accent:0xb13222,pitch:6.1},
  BE:{count:42,gaps:[2,8,14,21,27,33,39],offices:['FOM','FIA/FOM','FIA','FIA','FIA'],rear:['FOM'],ends:[9,12,16,20,24,27,31,34,38,41],accent:0xe1b323,center:-44},
  SA:{count:45,gaps:[21],offices:['FIA','FIA','FIA','FIA','FOM'],accent:0x166c6a,ends:[9,13,17,21,25,29,33,37,41,45],left:true}
}

export const pitBounds={
  US8:[286,286],US9:[271,57],
  AR:[129.6,129.6],BR2:[151.2,151.2],
  US4:[285,285],US6:[285,285],PT:[126,126],
  US5:[230.05,230.05],ES2:[126,126],
  IT:[150,218],CA:[148,104],MY:[153.5,189.5],US7:[258,258],MC:[83,126.5],
  TR:[169,169],US2:[122.1,122.1],PT2:[120.6,100.5],FR2:[75,75],FR3:[86.4,86.4],ZA:[100,100],DE2:[86,94],FR:[176.7,176.7]
}

for(const [id,plan] of Object.entries(garagePlans)){
  plan.pitch??=6.4
  plan.center??=0
  const garageLength=plan.widths?.reduce((sum,width)=>sum+width,0)??plan.count*plan.pitch
  const passageLength=plan.passages?.reduce((sum,width)=>sum+width,0)??plan.gaps.length*plan.pitch
  plan.half=(garageLength+passageLength)/2+5
  pitBounds[id]=[plan.half-plan.center,plan.half+plan.center]
}
pitBounds.NL[1]+=22.8
const melbourne=garagePlans.AU.annex
pitBounds.AU[1]+=melbourne.count*melbourne.width+melbourne.gap

export const concreteWall=id=>id==='CA'||id==='AZ'||id==='US9'
export const speedwayWall=id=>id==='US7'||id==='US8'

export function guardrailPaint(id,side,station){
  if(id==='JP')return side>0&&Math.abs(station-2568)<1.501?0xff6d0e:0xe6e8e5
  return id==='US5'?0x669fd1:0x87949a
}

export function glenBootClearance(station){
  return station>=3750&&station<=4485
}

export const glenTurnIn={station:4257,edge:6.5,width:8.4}
export const glenTies=Array.from({length:6},(_,index)=>1.1+index*.48)

const crownRadius=(.41**2+.77**2)/.82
const crownArc=2*Math.atan2(.41,.77)
export const glenCrown=Array.from({length:5},(_,index)=>{
  const angle=index*crownArc/4
  return {height:3.75+crownRadius*Math.sin(angle),inset:crownRadius*(1-Math.cos(angle)),length:crownRadius*angle}
})

export function glenPost(path,index,side){
  const {get,step,track}=path
  const before=hasCatchFence(track.id,(index-.5)*step,side),after=hasCatchFence(track.id,(index+.5)*step,side)
  if(!before&&!after)return null
  const point=get(index),from=before?get(index-1):point,to=after?get(index+1):point
  const margin=row=>side*(row.width+5.52-railInset(row,side))
  const edge=margin(point),start=margin(from),end=margin(to)
  const east=to.x+to.rx*end-from.x-from.rx*start,south=to.z+to.rz*end-from.z-from.rz*start
  const heading=-Math.atan2(east,-south)-side*Math.PI/2
  return {east:point.x+edge*point.rx,south:point.z+edge*point.rz,up:roadHeight(point,edge,track.width+5.52),heading,before,after}
}

export const glenPaint={
  origin:1979,slope:.259,inner:6.8,outer:25.9,
  bands:[[0,7.35],[8.4,11.93],[13.07,16.55],[17.7,20.69],[21.71,24.7]],
  branch:{start:4326,end:4359,east:452.49,south:829.14,eastSpan:-15.96,southSpan:-54.1,halfWidth:.078}
}

export function hasCatchFence(id,station,side){
  if(speedwayWall(id))return side>0
  if(id==='US5'){
    if(side>0&&station>=294&&station<408)return false
    if(station>=(side<0?1296:1362)&&station<(side<0?1908:1920))return false
    if(station>=3126&&station<3420)return false
    if(station>=3780&&station<(side<0?4278:4410))return false
    if(side>0&&station>=4938&&station<5085)return false
  }
  return id!=='JP'||station<=(side<0?2550:2502)||station>=2651
}

export function railInset(point,side){
  return (side<0?point.railInsetLeft:point.railInsetRight)??0
}

export function paddedSpan(first,second,ratio,side){
  const field=side<0?'wallInsetLeft':'wallInsetRight'
  const start=(first[field]??railInset(first,side))-railInset(first,side)
  const end=(second[field]??railInset(second,side))-railInset(second,side)
  return start+(end-start)*ratio>.33
}

export function paddedBarrier(path,station,side){
  if(!path?.get||!(path.step>0)||!Number.isFinite(station)||!side)return false
  const phase=station/path.step,index=Math.floor(phase)
  return paddedSpan(path.get(index),path.get(index+1),phase-index,side)
}

export function lagunaGravel(path,index,side){
  const station=wrap(index,path.count)
  if(pitShoulder(path.track,station*path.step,side))return false
  const row=path.get(station)
  return side>0&&row.greenApron&&path.get(station+1).greenApron||row.curve*side<-.004||railInset(row,side)<0||railInset(path.get(station+1),side)<0
}

export function kerbDivisions(track,quality){
  return quality>.8||track.id==='US5'||track.id==='US9'?4:1
}

export const kerbProfile=[[0,-.008],[0,.012],[.81,.078],[1.05,.014],[1.05,-.008]]
export const shoulderLevel=-.006

export function roadHeight(point,lateral,wall){
  const limit=point.railInsetLeft===undefined?wall:point.width+5.52-Math.min(0,railInset(point,lateral))
  return point.y-clamp(lateral,-limit,limit)*point.bank
}

export function pitSide(id){
  return id==='US6'||id==='US2'||id==='US7'||id==='US8'||id==='US9'||id==='DE2'||garagePlans[id]?.left?-1:1
}

export function pitShoulder(track,distance,side){
  const bounds=pitBounds[track.id]
  return !!bounds&&side===pitSide(track.id)&&(distance<bounds[1]||distance>=track.length-bounds[0])
}

const grooveColumns=64
const preparedGrooves=new WeakMap()

// Build the initial tyre field in bounded strips. Race launch can consume
// a partially prepared field and immediately finish the remaining rows.
function* groovePattern(path,dryWear){
  const {count,get,step,track}=path,columns=grooveColumns,rows=count+1
  const data=new Uint8Array(columns*rows),trail=new Float32Array(count)
  // Interpolate distance to the swept line in metres across the road quad,
  // including both copies of a station where adjacent quads meet.
  const wear=dryWear?new Float32Array(count*8):null
  const span=index=>get(index).width??track.width
  const turns=new Float64Array(count),lead=Math.round(43/step)
  for(let index=0;index<count;index++)turns[index]=Math.tanh(get(index).curve*70)
  const turn=index=>turns[index]??turns[wrap(index,count)]
  for(let index=0;index<count;index++){
    const apex=turns[index]-0.58*(turn(index+lead)+turn(index-lead))
    trail[index]=clamp(apex,-1,1)*0.63*span(index)
  }
  for(let index=0;index<count;index++){
    let center=0,row=index<8?wrap(index-8,count):index-8
    for(let shift=-8;shift<=8;shift++){
      center+=trail[row]*(9-Math.abs(shift))/81
      if(++row===count)row=0
    }
    const stress=Math.min(1,Math.abs(turns[index])+0.65*Math.abs(turn(index+10)))
    const width=span(index),intensity=31+stress*84,base=index*columns
    if(wear){
      const start=index*8,previous=start===0?wear.length-4:start-4
      wear[start]=wear[previous]=-width-center
      wear[start+2]=wear[previous+2]=width-center
      wear[start+1]=wear[start+3]=wear[previous+1]=wear[previous+3]=stress
    }
    for(let column=0;column<columns;column++){
      const across=((column+0.5)/columns*2-1)*width-center
      // At 6 m even the peak intensity (115) gives less than 0.063 of
      // one byte. Both terms decrease beyond that point and round to zero.
      if(Math.abs(across)>=6)continue
      const distance=Math.abs(across)-0.81
      const groove=Math.exp(-distance*distance*1.46)+Math.exp(-across*across*0.19)*0.51
      data[base+column]=Math.round(intensity*groove)
    }
    if((index&127)===127)yield
  }
  data.copyWithin(count*columns,0,columns)
  return {data,wear}
}

export function* prepareGrooves(path){
  let task=preparedGrooves.get(path)
  if(!task){
    task={pattern:groovePattern(path,true)}
    preparedGrooves.set(path,task)
  }
  while(!task.seed){
    task.seed=task.pattern.next().value
    if(!task.seed)yield
  }
  return task.seed
}

export function runningSurface(path,dryWear=false){
  const {count,get,step,track}=path,columns=grooveColumns,rows=count+1
  const pattern=dryWear?prepareGrooves(path):groovePattern(path,false)
  let initial
  do{initial=pattern.next()}while(!initial.done)
  // Only the race owns this mutable texture. Future sessions on the same
  // path start with fresh rubber, including both copies of the lap seam.
  if(dryWear)preparedGrooves.delete(path)
  const {data,wear}=initial.value
  const span=index=>get(index).width??track.width
  function lane(width,across){return (across/width+1)*columns/2-0.5}
  function rubber(index,across,wet,width=span(index)){
    if(Math.abs(across)>width)return 1
    const at=clamp(lane(width,across),0,columns-1),left=Math.floor(at),base=index*columns+left
    const first=data[base],amount=left===columns-1?first:first+(data[base+1]-first)*(at-left)
    return 1+amount/255*(wet?-0.068:0.029)
  }
  rubber.widthAt=span
  // Sample in the same interpolated road coordinates as the running-surface
  // texture. A wheel can straddle the seam while its axle is on the last row.
  function groove(station,across){
    const row=station/step,floor=Math.floor(row),mix=row-floor
    const first=floor>=0&&floor<count?floor:wrap(floor,count)
    const next=first+1===count?0:first+1
    const width=span(first)*(1-mix)+span(next)*mix
    if(Math.abs(across)>width)return 0
    const at=clamp(lane(width,across),0,columns-1),column=Math.floor(at),part=at-column
    const index=first*columns+column,adjacent=column===columns-1?index:index+1
    const front=data[index]*(1-part)+data[adjacent]*part
    const back=data[index+columns]*(1-part)+data[adjacent+columns]*part
    return front+(back-front)*mix
  }
  rubber.contact=(station,across,wet,wheel,heading=0)=>{
    const angle=heading+(wheel.steer??0),sine=Math.sin(angle),cosine=Math.cos(angle)
    // Two quadrature points span the tread. Their relative loads follow the
    // same inner-shoulder convention as the heating and transfer models.
    const radius=(wheel.treadWidth??.26)/Math.sqrt(12)
    const shoulder=clamp((wheel.shoulderBias??0)*(wheel.side??Math.sign(wheel.offset??0)),-1,1)
    const left=groove(station+radius*sine,across-radius*cosine)
    const right=groove(station-radius*sine,across+radius*cosine)
    const amount=(left+right+shoulder*(left-right))*.5
    return 1+amount/255*(wet?-.068:.029)
  }
  const previous=new WeakMap()
  // Drivers spread around the lap can touch distant rows in a single frame.
  // Keep only changed rows, including the duplicate at the finish line.
  const dirty=[],marked=new Uint8Array(rows)
  function mark(index){
    if(marked[index])return
    marked[index]=1
    dirty.push(index)
  }
  const transfer=wheelRubberTransfer(path)
  function depositPatch(row,across,radius,amount){
    const width=span(row),pitch=2*width/columns
    if(Math.abs(across)>=width+radius)return
    const center=lane(width,across),reach=.5+radius/pitch,base=row*columns
    const first=Math.max(0,Math.ceil(center-reach)),last=Math.min(columns-1,Math.floor(center+reach))
    let changed=false
    for(let column=first;column<=last;column++){
      const increment=Math.round(amount*clamp(1-Math.abs(column-center)/reach))
      if(!increment)continue
      const slot=base+column,level=Math.min(255,data[slot]+increment)
      if(level===data[slot])continue
      data[slot]=level;changed=true
    }
    if(!changed)return
    mark(row)
    if(!row){data.copyWithin(count*columns,0,columns);mark(count)}
  }
  function pass(driver,index,amount){
    if(previous.get(driver)===index)return
    previous.set(driver,index)
    if(Math.abs(driver.speed)<4)return
    if(amount===undefined)amount=6+Math.round(19*clamp(driver.slip||0)+4*driver.brake)
    const width=span(index),shoulder=Math.round(amount*0.33),centerAmount=Math.round(amount)
    const base=index*columns
    let deposited=false
    for(let side=-1;side<=1;side+=2){
      const center=Math.round(lane(width,driver.side+side*0.8))
      for(let offset=-1;offset<=1;offset++){
        const column=center+offset
        if(column<0||column>=columns)continue
        const slot=base+column
        const value=clamp(data[slot]+(offset?shoulder:centerAmount),0,255)
        if(value===data[slot])continue
        data[slot]=value
        deposited=true
      }
    }
    if(!deposited)return
    mark(index)
    if(!index){
      data.copyWithin(count*columns,0,columns)
      mark(count)
    }
  }
  function deposit(sim){
    if(!sim.started||sim.finished||sim.settings.wet)return
    if(sim.wheels?.length&&Number.isFinite(sim.progress))transfer(sim,sim.progress,sim.yaw-(sim.road?.yaw??sim.yaw),sim.resetSerial,depositPatch)
    else pass(sim,sim.index)
    for(const rival of sim.rivals){
      if(rival.wheels?.length)transfer(rival,rival.distance,rival.heading,sim.resetSerial,depositPatch)
      else pass(rival,wrap(Math.floor(rival.distance/step),count),rival.braking?9:5)
    }
  }
  function flush(upload){
    if(!dirty.length)return false
    if(upload){
      // Merge ranges when the extra bytes fit within one 4 KiB page.
      if(dirty.length>1)dirty.sort((a,b)=>a-b)
      let first=dirty[0],end=first+1
      for(let i=1;i<dirty.length;i++){
        const row=dirty[i]
        if(row-end>4096/columns){
          upload(first,end)
          first=row
        }
        end=row+1
      }
      upload(first,end)
    }
    for(const row of dirty)marked[row]=0
    dirty.length=0
    return true
  }
  return {data,columns,rows,rubber,deposit,flush,wear}
}
