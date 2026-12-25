export {tracks} from './layouts.js'
import {Vector3} from 'three'
import {dimensions} from './dimensions.js'
import {fitWheels} from './wheelFitment.js'
import {corkscrewPaint,lagunaAprons,markLagunaLips} from './laguna.js'


const specs={
 X:['概念车',1.29,0.69,0.68,2.8,4.9,2.23,1.31],F:['方程式',1.76,1.32,4.8,3.57,5.52,2,0.98],
 P:['耐力原型',1.62,1.04,3.24,3.1,5.02,2,1.07],G:['GT 赛车',1.54,0.96,2.24,2.68,4.66,2.02,1.22],
 H:['超级跑车',1.36,0.71,1.25,2.77,4.76,2.02,1.14],S:['运动跑车',1.16,0.69,0.42,2.62,4.52,1.91,1.29],
 R:['拉力赛车',1.32,0.87,0.91,2.55,4.13,1.86,1.46],D:['运动轿车',1.08,0.68,0.11,2.91,4.89,1.93,1.44],
 E:['电动车',1.15,0.58,0.3,2.94,4.94,1.98,1.41],U:['高性能 SUV',1.01,0.94,0.1,3.0,5.02,2.02,1.69],
 C:['经典赛车',1.12,0.8,0.65,2.4,4.32,1.86,1.1],B:['公路小车',0.96,0.67,0.02,2.55,4.12,1.77,1.48]
}
const data=`Apex|VOLT R|X 620 1420 328 RWD 8 8500 ee351b
Red Bull|RB19|F 1030 798 350 RWD 6 12500 173985
Ferrari|SF-24|F 1010 801 347 RWD 6 12300 df1820
McLaren|MP4/4|F 685 540 333 RWD 6 12300 ef5539
Mercedes-AMG|W11|F 1020 746 351 RWD 6 12400 16bbab
Lotus|Type 79|F 475 575 305 RWD 8 10600 202228
Ferrari|499P|P 680 1030 340 AWD 6 8100 ed2314
Porsche|963|P 680 1045 339 RWD 8 8000 edeff2
Toyota|GR010 Hybrid|P 680 1040 335 AWD 6 7800 df2623
Peugeot|9X8|P 680 1050 332 AWD 6 8200 565f68
Audi|R18 e-tron|P 789 875 336 AWD 6 5500 acb3bc
Mazda|787B|P 700 830 342 RWD 4 9000 ff580d
Porsche|917 K|C 600 805 355 RWD 12 8400 79d5e9
Ford|GT40 Mk II|C 492 1217 330 RWD 8 6500 2064b3
Ferrari|330 P4|C 456 792 320 RWD 12 8200 c51b13
Porsche|911 GT3 R|G 565 1250 296 RWD 6 9250 dfedde
Mercedes-AMG|GT3 Evo|G 550 1285 300 RWD 8 7600 a3acb6
BMW|M4 GT3|G 590 1300 305 RWD 6 7350 1436c8
Ferrari|296 GT3|G 600 1250 300 RWD 6 7500 de1c12
Lamborghini|Huracán GT3|G 580 1270 304 RWD 10 8500 75ce13
Nissan|GT-R GT3|G 551 1285 300 RWD 6 7200 ece6dc
Chevrolet|Corvette Z06 GT3|G 550 1260 299 RWD 8 8400 f7bd07
Ford|Mustang GT3|G 575 1310 297 RWD 8 7850 1156ae
Aston Martin|Valkyrie|H 1055 1270 355 RWD 12 11100 096452
Mercedes-AMG|ONE|H 1063 1695 352 AWD 6 11000 9aa9bd
McLaren|Senna|H 800 1374 335 RWD 8 8500 ec7612
Koenigsegg|Jesko Absolut|H 1622 1390 480 RWD 8 8500 869298
Bugatti|Chiron Super Sport|H 1600 1995 440 AWD 16 7100 1253cf
Ferrari|LaFerrari|H 963 1585 350 RWD 12 9250 f42817
Porsche|918 Spyder|H 887 1674 345 AWD 8 9150 bac5ce
Pagani|Huayra BC|H 764 1218 370 RWD 12 6800 355167
McLaren|F1|H 627 1138 386 RWD 12 7500 bbc1cb
Rimac|Nevera|H 1914 2150 412 AWD 0 18000 135ba4
Porsche|911 GT3 RS|S 525 1450 296 RWD 6 9000 d6e5ed
Ferrari|458 Italia|S 570 1485 325 RWD 8 9000 f12312
Lamborghini|Revuelto|H 1015 2000 350 AWD 12 9500 f07905
Nissan|GT-R Nismo|S 600 1720 315 AWD 6 7100 ecf2ee
Toyota|GR Supra|S 387 1542 250 RWD 6 7000 d33024
Honda|NSX-R|S 280 1270 280 RWD 6 8450 faf9ee
Mazda|MX-5|S 184 1074 219 RWD 4 7500 b72429
Toyota|GR Yaris Rally1|R 500 1260 201 AWD 4 8500 ebebee
Subaru|Impreza WRC|R 305 1230 214 AWD 4 7900 0b42be
Audi|Quattro S1|R 510 1090 227 AWD 5 8500 fdc123
Lancia|Delta Integrale|R 334 1100 220 AWD 4 7800 f7f3ee
BMW|M3 Competition|D 510 1730 290 RWD 6 7200 247a46
Audi|RS 6 Avant|D 630 2090 305 AWD 8 6800 424a53
Cadillac|CT5-V Blackwing|D 668 1880 322 RWD 8 6600 145bbd
Xiaomi|SU7 Ultra|E 1548 2360 350 AWD 0 27200 f0da19
Porsche|Taycan Turbo GT|E 1034 2290 305 AWD 0 16000 7d669b
Tesla|Model S Plaid|E 1020 2162 322 AWD 0 20000 cb2334
NIO|EP9|H 1360 1735 313 AWD 0 16000 1e66cf
Hyundai|IONIQ 5 N|E 650 2235 260 AWD 0 21000 88c4e5
Lamborghini|Urus|U 650 2200 305 AWD 8 6800 ffc51f
Porsche|Cayenne Turbo GT|U 659 2245 305 AWD 8 6800 728595
Range Rover|Sport SV|U 635 2560 290 AWD 8 7200 525856
Honda|Civic Type R|B 330 1430 275 FWD 4 7000 ebedeb
Volkswagen|Golf GTI|B 245 1440 250 FWD 4 6700 ce2025
MINI|Cooper S|B 204 1335 242 FWD 4 6500 12624b
Honda|Fit|B 130 1080 190 FWD 4 6800 f7aa31
Toyota|Corolla|D 141 1350 185 FWD 4 6200 e4e8ec
Porsche|911 GT3 Touring|S 510 1435 318 RWD 6 9000 476a80
Porsche|911 GT3 PDK|S 510 1435 318 RWD 6 9000 168acf`
export const cars=data.split('\n').map((row,id)=>{
  const [brand,name,params]=row.split('|')
  const [type,hp,mass,limit,drive,cyl,rpm,color]=params.split(' ')
  const [category,grip,drag,down,base,length,width,height]=specs[type]
  const classic=id===3||id===5
  const profile={id,brand,name,type,hp:+hp,mass:+mass,limit:+limit,drive,cyl:+cyl,rpm:+rpm,color:'#'+color,category,grip:classic?1.45:grip,drag,down:classic?2:down,base,length,width,height}
  if(id===33)Object.assign(profile,{base:2.457,length:4.572,width:1.90,height:1.322,grip:1.38,drag:0.87,down:2.12,turnRadius:5.25,rearSteer:[-0.052,0.026],color:'#e7eaef',wheels:[[1.58,0.275,0.35025],[1.534,0.335,0.3672]]})
  if(id===34)Object.assign(profile,{base:2.65,length:4.527,width:1.937,height:1.213,down:140*9.81/(0.612*(200/3.6)**2),aeroFront:0.41,wheels:[[1.672,0.235,0.336],[1.606,0.295,0.357]]})
  dimensions(profile)
  if(id===4)profile.wheelRadius=0.335
  if(id===23)profile.wheels=[[1.656,0.265,0.34675],[1.582,0.325,0.3642]]
  if(id===24)Object.assign(profile,{drag:0.965,wheels:[[1.675,0.285,0.34105],[1.625,0.335,0.3545]]})
  if(id===25)Object.assign(profile,{down:800*9.81/(0.612*(250/3.6)**2),aeroFront:0.415,drag:1.025,wheels:[[1.663,0.245,0.33975],[1.593,0.315,0.3485]]})
  if(id===26)Object.assign(profile,{turnRadius:(11-0.265)/2,drag:0.278*1.88,down:40*9.81/(0.612*(250/3.6)**2),wheels:[[1.721,0.265,0.34675],[1.666,0.325,0.3642]]})
  if(id===27)profile.wheels=[[1.749,0.285,0.3395],[1.661,0.355,0.35545]]
  if(id===28)Object.assign(profile,{drag:0.8,wheels:[[1.677,0.265,0.3208],[1.597,0.345,0.3575]]})
  if(id===29)Object.assign(profile,{drag:0.82,turnRadius:(41.7*0.3048-0.265)/2,rearSteer:[1-2.73/2.48,1-2.73/3.23],rearLock:Math.PI/60,wheels:[[1.664,0.265,0.34675],[1.612,0.325,0.3642]]})
  if(id===30)profile.wheels=[[1.731,0.255,0.3305],[1.631,0.355,0.35545]]
  if(id===31)profile.wheels=[[1.535,0.235,0.32165],[1.455,0.315,0.35765]]
  if(id===32)profile.wheels=[[1.661,0.275,0.35025],[1.621,0.315,0.36425]]
  if(id===35)Object.assign(profile,{drag:0.875,wheels:[[1.72,0.265,0.34675],[1.701,0.345,0.3702]]})
  if(id===36)Object.assign(profile,{turnRadius:5.7,wheels:[[1.6,0.255,0.356],[1.6,0.285,0.354]]})
  if(id===37)Object.assign(profile,{turnRadius:(34.1*0.3048-0.255)/2,wheels:[[1.594,0.255,0.331],[1.589,0.275,0.337]]})
  if(id===38){
    const dragArea=0.547,frontalArea=dragArea/0.32
    Object.assign(profile,{drag:dragArea,down:frontalArea*0.1,aeroFront:0.04/0.1,turnRadius:5.8,wheels:[[1.51,0.215,0.299],[1.54,0.255,0.318]]})
  }
  if(id===39)Object.assign(profile,{turnRadius:15.4*0.3048-0.205/2,wheels:[[1.496,0.205,0.308],[1.503,0.205,0.308]]})
  if(id===44)Object.assign(profile,{turnRadius:(40*0.3048-0.275)/2,wheels:[[1.578,0.275,0.33755],[1.568,0.285,0.3395]]})
  if(id===45)Object.assign(profile,{turnRadius:(40*0.3048-0.285)/2,rearSteer:[-0.125718,0.051891],wheels:[[1.616,0.285,0.3649],[1.616,0.285,0.3649]]})
  if(id===46)Object.assign(profile,{turnRadius:(42.6*0.3048-0.275)/2,wheels:[[1.60782,0.275,0.33755],[1.58242,0.305,0.3328]]})
  if(id===47)profile.wheels=[[1.689,0.265,0.359],[1.682,0.305,0.359]]
  if(id===48)profile.wheels=[[1.683,0.265,0.35945],[1.643,0.305,0.3582]]
  if(id===49)profile.wheels=[[1.672,0.265,0.35945],[1.642,0.295,0.3552]]
  if(id===50)Object.assign(profile,{drag:1.22,down:24019/(0.612*(313/3.6)**2),finalDrive:4.283,wheelTorque:6334,wheels:[[1.860,0.320,0.3525],[1.825,0.320,0.3525]]})
  if(id===51)Object.assign(profile,{turnRadius:(40.7*0.3048-0.275)/2,wheels:[[1.66624,0.275,0.36295],[1.67132,0.275,0.36295]]})
  if(id===52)Object.assign(profile,{turnRadius:(38.7*0.3048-0.285)/2,rearSteer:[-0.1,0.046],rearLock:Math.PI/60})
  if(id===55)profile.wheels=[[1.625,0.265,0.3208],[1.615,0.265,0.3208]]
  if(id===56)profile.wheels=[[1.504,0.235,0.32355],[1.504,0.235,0.32355]]
  if(id===57)profile.wheels=[[1.479,0.215,0.3146],[1.479,0.215,0.3146]]
  if(id===58)profile.turnRadius=(35.1*0.3048-0.185)/2
  if(id===59)profile.turnRadius=(35.6*0.3048-0.225)/2
  if(id===60||id===61)Object.assign(profile,{base:2.457,length:4.573,width:1.852,height:1.279,grip:1.29,drag:id===61?0.715:0.71,down:id===61?0.708:0.48,wheels:[[1.601,0.255,0.34325],[1.553,0.315,0.3612]]})
  fitWheels(profile)
  return profile
})
export const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value))
export const wrap=(index,count)=>(index%count+count)%count
function segmentDistance(firstStart,firstEnd,secondStart,secondEnd){
  const firstEast=firstEnd.x-firstStart.x,firstSouth=firstEnd.z-firstStart.z
  const secondEast=secondEnd.x-secondStart.x,secondSouth=secondEnd.z-secondStart.z
  const offsetEast=firstStart.x-secondStart.x,offsetSouth=firstStart.z-secondStart.z
  const firstLength=firstEast*firstEast+firstSouth*firstSouth
  const secondLength=secondEast*secondEast+secondSouth*secondSouth
  const mixed=firstEast*secondEast+firstSouth*secondSouth
  const firstOffset=firstEast*offsetEast+firstSouth*offsetSouth
  const secondOffset=secondEast*offsetEast+secondSouth*offsetSouth
  if(firstLength<1e-12||secondLength<1e-12)return null
  const denominator=firstLength*secondLength-mixed*mixed
  let alongFirst=denominator>1e-12?clamp((mixed*secondOffset-firstOffset*secondLength)/denominator):clamp(-firstOffset/firstLength)
  let alongSecond=(mixed*alongFirst+secondOffset)/secondLength
  if(alongSecond<0){alongSecond=0;alongFirst=clamp(-firstOffset/firstLength)}
  else if(alongSecond>1){alongSecond=1;alongFirst=clamp((mixed-firstOffset)/firstLength)}
  const east=offsetEast+alongFirst*firstEast-alongSecond*secondEast
  const south=offsetSouth+alongFirst*firstSouth-alongSecond*secondSouth
  return {distance:Math.hypot(east,south),alongFirst,alongSecond}
}
function separateCrossings(points,get){
  // Group adjacent segments, including the closing segment. Only heights
  // change during separation, so these horizontal bounds stay valid.
  const count=points.length,span=32,blocks=[]
  for(let start=0;start<count;start+=span){
    const end=Math.min(start+span,count)
    let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity
    for(let index=start;index<=end;index++){
      const {x,z}=get(index)
      left=Math.min(left,x);right=Math.max(right,x)
      near=Math.min(near,z);far=Math.max(far,z)
    }
    blocks.push({start,end,left,right,near,far})
  }
  // Keep the original pair order because overlapping ramps affect one another.
  const candidates=[]
  for(let first=0;first<count-35;first++){
    // Cull disjoint runs once for all 32 segments in the current block.
    if(first%span===0){
      const block=first/span,here=blocks[block]
      candidates.length=0
      for(let next=block+1;next<blocks.length;next++){
        const other=blocks[next]
        if(other.left<=here.right+2&&other.right+2>=here.left&&other.near<=here.far+2&&other.far+2>=here.near)candidates.push(other)
      }
    }
    if(!candidates.length)continue
    const one=points[first],nextOne=points[first+1]
    const left=Math.min(one.x,nextOne.x),right=Math.max(one.x,nextOne.x)+2
    const near=Math.min(one.z,nextOne.z),far=Math.max(one.z,nextOne.z)+2
    const limit=Math.min(count,count+first-35)
    for(const bounds of candidates){
      if(bounds.left>right||bounds.right+2<left||bounds.near>far||bounds.far+2<near)continue
      const end=Math.min(bounds.end,limit)
      for(let second=Math.max(first+35,bounds.start);second<end;second++){
        const two=points[second],nextTwo=get(second+1)
        if(Math.min(two.x,nextTwo.x)>right||Math.max(two.x,nextTwo.x)+2<left||
          Math.min(two.z,nextTwo.z)>far||Math.max(two.z,nextTwo.z)+2<near)continue
        const closest=segmentDistance(one,nextOne,two,nextTwo)
        if(!closest||closest.distance>2)continue
        const firstHeight=one.y+(nextOne.y-one.y)*closest.alongFirst
        const secondHeight=two.y+(nextTwo.y-two.y)*closest.alongSecond
        if(Math.abs(firstHeight-secondHeight)>8)continue
        const offset=8.5-Math.abs(firstHeight-secondHeight)
        const higher=Math.round(firstHeight>secondHeight?first+closest.alongFirst:second+closest.alongSecond)
        for(let shift=-48;shift<=48;shift++)get(higher+shift).y+=offset*(1+Math.cos(Math.PI*shift/48))/2
      }
    }
  }
}
// The arc-length table and the final samples revisit each cubic many times.
// Store one set of coefficients per segment, in the same arithmetic order as
// Three's closed centripetal CatmullRomCurve3 (including coincident knots).
function closedSpline(nodes){
  const count=nodes.length,knots=new Float64Array(count),coefficients=new Float64Array(count*12)
  for(let i=0;i<count;i++)knots[i]=Math.pow(nodes[i].distanceToSquared(nodes[(i+1)%count]),.25)
  function axis(offset,a,b,c,d,left,span,right){
    const slope=(c-b)/span
    const start=((b-a)/left-(c-a)/(left+span)+slope)*span
    const end=(slope-(d-b)/(span+right)+(d-c)/right)*span
    coefficients[offset]=b
    coefficients[offset+1]=start
    coefficients[offset+2]=-3*b+3*c-2*start-end
    coefficients[offset+3]=2*b-2*c+start+end
  }
  for(let i=0;i<count;i++){
    const previous=i===0?count-1:i-1,next=(i+1)%count
    const a=nodes[previous],b=nodes[i],c=nodes[next],d=nodes[(i+2)%count]
    const span=knots[i]<1e-4?1:knots[i]
    const left=knots[previous]<1e-4?span:knots[previous],right=knots[next]<1e-4?span:knots[next]
    axis(i*12,a.x,b.x,c.x,d.x,left,span,right)
    axis(i*12+4,a.y,b.y,c.y,d.y,left,span,right)
    axis(i*12+8,a.z,b.z,c.z,d.z,left,span,right)
  }
  function value(offset,t,square,cube){
    return coefficients[offset]+coefficients[offset+1]*t+coefficients[offset+2]*square+coefficients[offset+3]*cube
  }
  return (fraction,point)=>{
    const station=count*fraction,index=Math.floor(station),offset=index===count?0:index*12
    const t=station-index,square=t*t,cube=square*t
    return point.set(value(offset,t,square,cube),value(offset+4,t,square,cube),value(offset+8,t,square,cube))
  }
}

// Walk the arc-length table once. No mutable route state is shared by races.
function sampleRoute(nodes,count,length){
  const sample=closedSpline(nodes),divisions=count*6
  const lengths=new Float64Array(divisions+1),previous=sample(0,new Vector3()),current=new Vector3()
  for(let i=1;i<=divisions;i++){
    sample(i/divisions,current)
    lengths[i]=lengths[i-1]+current.distanceTo(previous)
    previous.copy(current)
  }
  const total=lengths[divisions],scale=length/total,points=new Array(count)
  let segment=0
  for(let i=0;i<count;i++){
    const distance=i/count*total
    while(lengths[segment+1]<=distance)segment++
    const fraction=(distance-lengths[segment])/(lengths[segment+1]-lengths[segment])
    points[i]=sample((segment+fraction)/divisions,new Vector3()).multiplyScalar(scale)
  }
  return points
}
export function route(track){
  const nodes=[]
  for(const point of track.points)if(!nodes.length||point.distanceTo(nodes.at(-1))>1.5)nodes.push(point)
  while(nodes.at(-1).distanceTo(nodes[0])<2)nodes.pop()
  const dense=[]
  nodes.forEach((point,index)=>{
    const next=nodes[(index+1)%nodes.length],steps=Math.ceil(point.distanceTo(next)/20)
    for(let step=0;step<steps;step++)dense.push(point.clone().lerp(next,step/steps))
  })
  const count=Math.round(track.length/3),step=track.length/count
  const points=sampleRoute(dense,count,track.length)
  // Most suspension and steering samples stay within the current lap.
  const get=index=>points[index>=0&&index<count?index:wrap(index,count)]
  const hills=({BE:28,AT:22,JP:16,DE:14,DE2:109,US:14,BR:13,PT:16,IT:1.5,A02:37})[track.id]??(track.city?1.2:5)
  points.forEach((point,index)=>{
    const phase=2*Math.PI*index/count
    point.y=track.heightAt?.(index/count)??hills*(0.72*Math.sin(phase*2)+0.24*Math.cos(phase*4)+0.14*Math.sin(phase*7))
    point.width=track.widthAt?.(index/count)??track.width
  })
  separateCrossings(points,get)
  const delta=new Vector3()
  points.forEach((point,index)=>{
    delta.subVectors(get(index+2),get(index-2)).normalize()
    point.yaw=Math.atan2(delta.x,-delta.z)
    point.rx=Math.cos(point.yaw);point.rz=Math.sin(point.yaw);point.grade=delta.y
  })
  points.forEach((point,index)=>{
    const turn=get(index+1).yaw-get(index-1).yaw
    point.curve=Math.atan2(Math.sin(turn),Math.cos(turn))/(2*step)
    point.bank=track.bankAt?.(index/count,point.curve)??clamp(point.curve*1.6,-0.095,0.095)
  })
  function railProfile(side,profile,distance=0){
    for(let key=1;key<profile.length;key++){
      const [begin,startWidth]=profile[key-1],[finish,endWidth]=profile[key]
      for(let index=Math.ceil((distance+begin)/step);index*step<distance+finish;index++){
        const point=get(index),phase=(index*step-distance-begin)/(finish-begin)
        const inset=5.52-startWidth-(endWidth-startWidth)*phase*phase*(3-2*phase)
        if(side<0)point.wallInsetLeft=point.railInsetLeft=inset
        else point.wallInsetRight=point.railInsetRight=inset
      }
    }
  }
  function markSections(field,mask,sections){
    for(const [begin,end] of sections){
      for(let index=Math.round(begin/step);index<Math.round(end/step);index++)get(index)[field]|=mask
    }
  }
  if(track.id==='JP'){
    for(let index=0;index<count;index++){
      const point=get(index),station=index*step
      point.gravelSide=station>=2474&&station<2580?-1:Math.abs(point.curve)>.004?-Math.sign(point.curve):0
    }
  }
  if(track.id==='NL'){
    const [tarzan,,hugenholtz,,slotemaker,,,masters,ninth,,hans,,,arie]=track.landmarks
    markSections('apronMask',1,[[tarzan.entry-58,tarzan.exit+20],[masters.exit-28,ninth.entry+12],[hans.entry-18,hans.distance+12],[arie.entry,arie.exit]])
    markSections('apronMask',2,[[hugenholtz.entry-22,hugenholtz.exit+18],[slotemaker.distance+12,slotemaker.distance+60]])
  }
  if(track.id==='US5'||track.id==='US9'){
    for(const point of points){
      point.kerbMask=0
      point.wallInsetLeft=point.railInsetLeft=0
      point.wallInsetRight=point.railInsetRight=0
    }
  }
  if(track.id==='US5'){
    markSections('kerbMask',1,[[387,610],[883,1064],[1932,1967],[2019,2038],[2465,2514],[2692,2899],[4256,4391],[4677,4776],[5095,5154]])
    markSections('kerbMask',2,[[321,377],[639,841],[1108,1310],[1952,2111],[2159,2531],[2902,2965],[3196,3417],[3948,4069],[4377,4452],[4752,4871],[4979,5100]])
    markSections('kerbMask',8,[[1873,1911]])
    markSections('kerbMask',4,[[4024,4135]])
    for(let index=Math.round(321/step);index<Math.round(377/step);index++)get(index).lowKerb=true
    for(const [begin,end,side] of [[306,525,-1],[552,807,-1],[810,1065,-1],[1116,1365,1],[1932,2055,1],[2202,2352,-1],[2652,2910,1],
      [3198,3351,-1],[3948,4158,-1],[4275,4386,1],[4692,4920,1],[4992,5088,-1]]){
      for(let index=Math.round(begin/step);index<Math.round(end/step);index++)get(index).projectWall=side
    }
    markSections('apronMask',1,[[312,612],[1886,1934],[2038,2481],[3931,4135],[4981,5154]])
    markSections('apronMask',2,[[1873,1911],[1936,2055],[2478,2545],[4284,4412],[4673,4902]])
    railProfile(-1,[[312,5.52],[318,6],[324,9.2],[330,9.9],[336,12],[342,16.2],[348,22.5],[354,31.8],
      [357,37.8],[360,44.2],[363,47.1],[366,46.2],[372,41.4],[378,37.6],[384,35],[390,33.2],[396,31.6],
      [402,29.8],[408,28.3],[414,27],[420,25.1],[426,23],[432,21],[438,18.9],[444,17.2],[450,16.2],
      [456,15.2],[462,14.2],[468,13.1],[474,12.1],[480,11.1],[486,10.1],[492,9.1],[498,8.2],[525,5.52]])
    railProfile(-1,[[525,5.52],[552,7.3],[564,5.5],[576,5.5],[588,7.1],[600,5.5],[612,4],[624,2.8],[636,2.1],[684,2.1],
      [720,2.2],[744,2.5],[768,2.5],[780,3.2],[804,2.9],[828,3.5],[840,4.9],[852,6.6],[864,8.3],[876,9.8],[888,11.1],
      [900,12],[912,13],[924,13.9],[936,14.1],[948,14.5],[960,14.5],[972,14.2],[984,14.3],[996,13.8],[1008,12.8],
      [1020,11.3],[1032,9.1],[1044,6.7],[1056,3.4],[1068,2.3],[1140,2.2],[1176,2.4],[1212,2.2],[1296,2.1],[1368,2.6],[1452,5.52]])
    railProfile(1,[[525,5.52],[552,2.8],[576,3],[582,5.6],[588,7.8],[600,8.5],[612,6.4],[624,4.8],[636,3.6],[648,2.2],[672,1.9],
      [768,1.9],[792,2.1],[804,2.7],[816,3.5],[828,2.6],[840,2.3],[846,4.4],[852,7.2],[864,8.4],[876,7.2],[888,5.4],[900,3.4],
      [912,2],[924,1.9],[1092,1.9],[1116,2.4],[1128,3.2],[1140,3.4],[1152,3.8],[1176,4.1],[1188,4.5],[1212,4.8],[1224,4.6],
      [1236,4.1],[1248,4.4],[1260,4.2],[1272,3.8],[1284,3.3],[1296,3],[1308,2.8],[1332,2.5],[1344,5.8],[1356,4.7],[1368,3.9],[1452,5.52]])
    railProfile(-1,[[1790,5.52],[1827,2.5],[1886,3],[1943,13.5],[2044,13.5],[2089,11],[2143,6.3],[2166,5.7],[2202,7],
      [2220,8],[2226,11.4],[2232,15.4],[2238,20],[2244,25.2],[2250,31],[2256,37.3],[2262,42.1],[2268,45.6],
      [2274,40.8],[2280,36.5],[2286,32.6],[2292,29.3],[2298,26.5],[2304,23.5],[2310,20.1],[2316,17.6],[2322,15.6],
      [2328,14],[2334,12.8],[2340,11.7],[2346,10.4],[2352,9.4],[2358,8.3],[2364,7.3],[2376,6.6],[2382,6],[2404,5.2],[2434,6.4],[2465,4.6],[2486,4.2],[2515,1.9],[2607,1.9],[2654,2.8],[2700,4.2],
      [2736,2.2],[2780,2.6],[2815,5.2],[2841,4.7],[2879,2.3],[2929,4.1],[2973,3.4],[3006,3.7],[3102,2.4],[3160,5.52]])
    railProfile(1,[[1880,5.52],[1904,3.8],[1923,4.1],[1938,3.5],[1941,4.5],[1944,9.3],[1947,16.7],[1950,28.8],
      [1953,39.2],[1956,37.3],[1959,36.3],[1962,35.8],[1968,35.2],[1974,34.8],[1980,34.6],[1989,34.4],[1998,34.2],
      [2004,34.1],[2010,34.2],[2016,34.5],[2019,34.9],[2022,35.2],[2025,34.9],[2028,33.7],[2031,32],[2034,30.7],
      [2037,29.8],[2040,29.4],[2046,28.8],[2052,28.1],[2058,27.6],[2064,27.2],[2070,26.7],[2076,25.7],[2082,24],
      [2088,21.4],[2094,18.6],[2100,16.2],[2106,14],[2112,11.7],[2124,7.8],[2146,3.6],[2163,3.1],
      [2184,2.6],[2218,4.7],[2250,4],[2270,4.4],[2305,5.52]])
    railProfile(-1,[[3204,5.52],[3225,7.1],[3237,9.2],[3246,12.2],[3252,15.8],[3255,18.4],[3258,21],[3261,23.7],
      [3264,27],[3267,30.1],[3270,33],[3273,35.5],[3276,37.6],[3279,39],[3282,39.3],[3285,38.2],[3288,35.9],[3291,32.8],
      [3294,29.2],[3297,25],[3300,20.5],[3303,16],[3306,11.7],[3309,9.1],[3315,7.1],[3333,5.9],[3350,5.52]])
    railProfile(1,[[2622,5.52],[2652,4.4],[2658,4],[2670,4.5],[2682,5],[2694,5],[2706,5.6],[2712,5.5],[2724,4.7],
      [2736,6.1],[2748,5.1],[2760,5.7],[2772,6.4],[2778,7],[2790,7.1],[2802,6.8],[2808,5.1],[2814,4],[2820,3.1],
      [2835,2.9],[2844,3],[2850,3.5],[2856,3.8],[2862,4.5],[2868,4.6],[2874,3.9],[2880,4.5],[2886,3.2],[2892,2.9],[2910,2.9],[3000,4.1],[3102,5.52],
      [3150,4],[3180,4],[3204,3.6],[3228,2.9],[3252,3.2],[3276,3.3],[3300,2.9],[3324,2.8],
      [3348,3.2],[3372,3.2],[3396,3],[3420,3.1],[3444,3.6],[3462,3.6],[3510,5.52]])
    railProfile(-1,[[3910,5.52],[3948,4],[3960,4.8],[3966,8],[3972,13.1],[3975,16.6],[3978,21],[3981,26.2],[3984,32.5],
      [3987,39.8],[3990,48.4],[3993,56.5],[3996,62.3],[3999,61.4],[4002,59.1],[4005,56.7],[4008,54.7],[4011,52.4],[4014,50.3],
      [4017,48.5],[4020,45.6],[4023,42.8],[4026,38.8],[4029,35.5],[4032,32.6],[4035,30.1],[4038,28],[4041,25.9],[4044,24],
      [4047,22.3],[4050,20.7],[4053,19.4],[4059,17.5],[4068,15.8],[4080,14.3],[4095,12.5],[4116,9.7],[4131,8],[4161,5.52]])
    railProfile(1,[[4260,5.52],[4278,3.2],[4284,3.8],[4287,4.5],[4290,5.8],[4293,7.1],[4296,8.8],[4299,10.7],
      [4302,13],[4305,15.5],[4308,18.6],[4311,22.1],[4314,25.9],[4317,29.1],[4320,32.8],[4323,36.9],[4326,41.7],
      [4329,46.4],[4332,46.8],[4335,45.9],[4338,44.6],[4341,41.5],[4344,36.2],[4347,30.9],[4350,26.1],
      [4353,21.9],[4356,18.3],[4359,15.1],[4362,12.3],[4365,9.9],[4368,7.7],[4371,5.8],[4374,4.2],[4377,3.1],
      [4383,2.5],[4392,2.4],[4449,2.7],[4485,5.52]])
    railProfile(1,[[4645,5.52],[4680,3.2],[4692,3.2],[4698,3.9],[4704,5.8],[4710,8.4],[4716,11.7],[4722,15.6],
      [4728,20.4],[4734,25.8],[4740,32.2],[4746,38],[4752,42.8],[4758,47.3],[4764,52.1],[4770,52.9],[4776,52.2],[4782,51.8],
      [4794,51.6],[4830,52.4],[4836,52.5],[4842,49.9],[4848,46.2],[4854,42.6],[4860,38.9],[4866,35.2],[4872,31.5],
      [4878,27.8],[4884,24.1],[4890,20.4],[4896,16.7],[4902,13],[4908,9.5],[4917,6.2],[4923,5.3]])
    railProfile(-1,[[4530,5.52],[4581,1.9],[4664,1.9],[4718,2.5],[4779,2.9],[4824,3.2],[4847,2.7],[4924,2.7],[4956,1.9],[4995,1.9],
      [4998,2.7],[5001,3.8],[5004,5.4],[5007,10],[5010,14.4],[5013,14.8],[5019,14.7],[5025,14.8],[5034,14.7],[5040,13.9],
      [5046,13],[5052,11.8],[5058,10.1],[5064,7.9],[5070,5.8],[5076,4.1],[5082,2.9],[5088,2.6],[5106,2.6],[5130,3.8],[5154,5.52]])
    railProfile(1,[[4923,5.3],[4956,2.8],[4977,2.9],[4994,3.7],[5031,3.5],[5075,4.5],[5098,3.7],[5144,5.52]])
    const loopVerge=[[2220,8],[2226,5],[2232,4.2],[2238,4.9],[2244,6],[2250,7.4],[2256,9.1],[2262,9.6],
      [2268,10],[2274,10.7],[2280,11.6],[2286,12.7],[2292,12.2],[2298,12],[2304,12.1],[2310,11.7],
      [2316,10.5],[2322,9.8],[2328,9.4],[2334,8.5],[2340,7.9],[2346,7.6],[2352,7.3],[2358,7.2],[2364,7.3]]
    for(let index=1;index<loopVerge.length;index++){
      const [start,near]=loopVerge[index-1],[end,far]=loopVerge[index]
      for(let station=start;station<=end;station+=step)get(station/step).grassEdge=near+(far-near)*(station-start)/(end-start)
    }
    const loopAccess=[[2262,42.1,42.1],[2265,41.6,43.85],[2268,38.9,42.9],[2274,34,37.8],[2280,29.5,33.2],
      [2286,25.6,29.2],[2292,22.1,25.7],[2298,19.2,22.7],[2304,16.8,20.2],[2310,14.8,18.2],[2316,13.5,16.8],
      [2322,12.6,15.6],[2328,12.1,14],[2334,12.8,12.8]]
    for(let index=1;index<loopAccess.length;index++){
      const [start,inner,outer]=loopAccess[index-1],[end,nextInner,nextOuter]=loopAccess[index]
      for(let station=start;station<=end;station+=step){
        const row=get(station/step),ratio=(station-start)/(end-start)
        row.accessEdge=inner+(nextInner-inner)*ratio
        row.accessOuter=Math.min(5.52-row.railInsetLeft,outer+(nextOuter-outer)*ratio)
      }
    }
    const gravelProfiles=[
      [-1,[[3984,0],[3987,.29],[3990,.4],[3993,.53],[3996,.61],[4008,.64],[4014,.65],[4023,.63],
        [4032,.57],[4044,.56],[4053,.53],[4062,.44],[4068,.28],[4080,.11],[4089,0]]],
      [1,[[4716,11.7,11.7],[4722,10.8,10.8],[4728,12.1,14.3],[4734,16.1,20],[4740,20,26.5],[4746,22.5,31.6],[4752,23.2,37.1],
        [4758,23.4,41.6],[4764,22.7,45.5],[4770,21.5,45.8],[4776,20.8,46],[4782,20.3,46],[4794,20,45.8],
        [4812,19.9,46],[4836,19.9,46.3],[4842,19.7,43.5],[4860,18.7,32.8],[4872,18,25.6],[4878,16.6,22.1],
        [4884,12.9,18.5],[4890,9.5,14.7],[4896,7.1,10.9],[4899,6.5,6.5],[4902,13,13]]]
    ]
    for(const [side,profile] of gravelProfiles){
      const start=Math.round(profile[0][0]/step),stop=Math.round(profile.at(-1)[0]/step)
      let segment=1
      for(let index=start;index<=stop;index++){
        const point=get(index),rail=5.52-(side<0?point.railInsetLeft:point.railInsetRight)
        const station=index*step
        while(segment<profile.length-1&&station>profile[segment][0])segment++
        const [from,near,firstOuter]=profile[segment-1],[to,far,lastOuter]=profile[segment]
        const fraction=clamp((station-from)/(to-from))
        point.gravelSide=side
        const boundary=near+(far-near)*fraction
        point.gravelEdge=firstOuter===undefined?rail-(rail-1.56)*boundary:boundary
        point.gravelOuter=firstOuter===undefined?rail:firstOuter+(lastOuter-firstOuter)*fraction
        point.gravelHeight=.006-.002*clamp(point.gravelOuter-point.gravelEdge)
      }
    }
  }
  if(track.id==='US9'){
    markLagunaLips(get,step)
    for(const apron of lagunaAprons)for(let key=1;key<apron.length;key++){
      const [start,near]=apron[key-1],[end,far]=apron[key]
      const first=Math.round(start/step),last=Math.round(end/step)
      for(let index=first;index<=last;index++){
        get(index).apronEdge=near+(far-near)*(index-first)/(last-first)
        if(apron===corkscrewPaint)get(index).greenApron=true
      }
    }
    railProfile(1,[[204,5.52],[240,11.5],[288,22.1],[318,25.3],[339,31.4],[363,37.9],[381,39.5],[408,36.7],
      [426,30.4],[444,25.2],[453,26.8],[462,33.3],[471,41.5],[480,49.4],[486,58.4],[492,62.2],[498,57.6],
      [504,45.3],[510,32.7],[516,23.2],[525,20.2],[537,18.3],[555,20.5],[579,23.7],[603,24.6],[624,23.7],
      [651,20.3],[678,17.4],[711,11.5],[747,5.52]])
    railProfile(-1,[[564,5.52],[606,9.2],[624,10.9],[642,12.3],[660,15],[678,16.5],[696,18.5],[714,20.2],
      [732,19.5],[750,19.2],[759,19.8],[768,21.8],[777,27.1],[786,31.5],[795,35.9],[804,42.7],[810,44.5],
      [816,42.6],[822,37.2],[831,33.6],[840,31.1],[858,27.5],[876,24.1],[894,18.6],[912,13.3],[930,8.6],
      [939,10.3],[963,11.8],[1002,12.5],[1020,13.2],[1029,14.5],[1038,17.1],[1047,21.5],[1056,28.8],
      [1065,40.6],[1071,46.5],[1077,43.2],[1083,38.3],[1092,32.7],[1101,29.2],[1110,26.8],[1128,23],
      [1146,20.8],[1164,19],[1200,17.7],[1218,17.3],[1236,17.9],[1296,5.52]])
    railProfile(1,[[1419,5.52],[1443,12.9],[1461,13.1],[1488,12.1],[1500,11.6],[1515,13],[1524,16.1],
      [1533,20.2],[1542,26.6],[1551,28.6],[1560,27.4],[1569,23.9],[1578,18.9],[1587,15.6],[1605,13],
      [1623,13.7],[1641,14.4],[1659,15.9],[1686,19],[1713,21.4],[1731,19.2],[1785,5.52]])
    railProfile(1,[[1932,5.52],[1944,6.1],[1950,8.2],[1956,15],[1962,24.1],[1968,31.5],[1977,29.9],
      [1995,28.1],[2013,26.5],[2040,24.6],[2067,21.4],[2085,17.3],[2103,14.2],[2121,12.3],[2139,10.9],[2178,5.52]])
    railProfile(1,[[2616,5.52],[2625,11.2],[2643,16],[2661,16.9],[2679,20.1],[2688,23.1],[2697,27.8],
      [2706,34.5],[2715,43.6],[2724,55.9],[2733,70.1],[2742,75.7],[2751,65.8],[2760,51.7],[2769,42.8],
      [2778,38.3],[2796,33.1],[2814,28.8],[2832,24.7],[2850,20.8],[2877,21.6],[2904,23.5],[2952,5.52]])
    railProfile(-1,[[2877,5.52],[2910,14.7],[2940,17.3],[2958,17.7],[2967,21.7],[2976,27],[2985,36.8],
      [2994,39.1],[3003,37.5],[3012,45],[3021,48.5],[3030,43],[3039,39.9],[3057,36.4],[3075,33.6],
      [3102,29.1],[3129,24.4],[3156,19.7],[3174,16.5],[3210,5.52]])
    const turns=new Map(track.landmarks.map(bend=>[bend.turn,bend]))
    const left=[[422,483],[504,556],[671,751],[823,1004],[1096,1196],[1498,1578],[1930,1976],[2234,2311],[2440,2521],[2738,2780],[2898,2951],[3260,3314]]
    const right=[[273,331],[556,635],[764,826],[1030,1086],[1227,1487],[1632,1925],[1968,2080],[2356,2444],[2452,2542],[2619,2698],[2800,2846],[2966,3036],[3163,3273]]
    for(const [mask,sections] of [[1,left],[2,right],[4,[[47,239],[2536,2587],[3028,3121]]],[8,[[405,510],[3300,3387]]]]){
      markSections('kerbMask',mask,sections)
    }
    for(const [number,side,profile] of [
      [8,1,[[-139,5.52],[-105,8.5],[-90,9.2],[-71,7.8],[-53,7.5],[-26,6.4],[-17,6.5],[-11,7.3],
        [-8,8.3],[-5,10.1],[-2,13],[1,17.8],[4,25.7],[7,34.6],[10,37.1],[13,30.3],[16,24.1],[19,22.8],
        [22,21.9],[25,20.1],[28,17.4],[31,14.5],[34,11.8],[37,9.4],[40,7.4],[43,6.1],[46,5.52]]],
      ['8A',-1,[[-25,5.52],[-8,5.8],[0,6.3],[6,7.7],[9,10.4],[12,12.8],[15,14.5],[27,14.6],
        [36,13],[45,11.7],[54,9.2],[63,7],[75,5.52]]],
      [11,1,[[-177,5.52],[-108,13.7],[-78,15.3],[-48,16.5],[-27,16.5],[-15,17.7],[-9,20.2],[-6,23.6],
        [-3,30],[0,39.9],[3,40.8],[6,44.5],[12,42.9],[18,41.6],[24,42.7],[33,39.5],[42,36.9],
        [48,29.7],[57,18.7],[66,14],[75,9],[81,5.52]]]
    ]){
      railProfile(side,profile,turns.get(number).distance)
    }
  }
  if(track.id==='AZ'){
    const entry=track.landmarks[7].entry,exit=track.landmarks[11].exit
    points.forEach((point,index)=>{
      const phase=clamp(1+Math.min(index*step-entry,exit-index*step)/60)
      const inset=5.2*phase*phase*(3-2*phase)
      point.wallInsetLeft=point.railInsetLeft=inset
      point.wallInsetRight=point.railInsetRight=inset
    })
  }
  if(track.id==='CA'){
    const turns=track.landmarks
    const taper=value=>clamp(value)**2*(3-2*clamp(value))
    const inset=(station,turn,hold=78,finish=130)=>{
      const {distance,exit}=turns[turn-1]
      const approach=taper((station-distance+12)/(exit-distance+12))
      const departure=taper((exit+finish-station)/(finish-hold))
      return (5.52+.034-1.8)*approach*departure
    }
    const flare=(station,turn,extent,start,finish)=>{
      const {distance,exit}=turns[turn-1]
      return extent*taper((station-distance-start)/24)*taper((exit+finish-station)/29)
    }
    points.forEach((point,index)=>{
      const station=step*index
      const left=flare(station,9,4.8,-15,32)+flare(station,14,4.8,-15,69)
      const right=flare(station,1,8.4,-22,52)
      point.wallInsetLeft=point.railInsetLeft=inset(station,8,6,turns[8].entry-turns[7].exit)-left
      point.wallInsetRight=point.railInsetRight=inset(station,4)+inset(station,14)-right
    })
    for(const number of [2,8,10,13]){
      const apex=Math.round(turns[number-1].distance/step)
      for(const shift of [-2,0,2])get(apex+shift).rightDrain=.072
    }
  }
  if(track.id==='DE2'){
    for(const point of points){point.gravelSide=0;point.paverSide=0}
    for(const [name,field,start,end,side] of [
      ['Aremberg','gravelSide',-48,69,-1],['Brünnchen','paverSide',-48,97,-1],['Adenauer Forst','paverSide',-43,67,1]
    ]){
      const center=track.landmarks.find(mark=>mark.name===name)?.distance
      if(center==null)continue
      for(let row=Math.round((center+start)/step);row<Math.round((center+end)/step);row++)get(row)[field]=side
    }
  }
  track.fitMonzaEdges?.(points,step,track)
  return {track,points,step,count,get}
}
export function speeds(path,car,wet=false){
  const {points,count,step}=path,grip=car.grip*(wet?0.73:1)
  const usable=grip*8.1/9.81,downforce=grip*car.down*0.5/car.mass,top=car.limit/3.6
  const limits=new Array(count),speeds=new Array(count)
  for(let index=0;index<count;index++){
    const point=points[index]
    const curve=Math.abs(point.curve)
    const bank=path.track.oval?point.bank*Math.sign(point.curve):0
    const cosine=1/Math.sqrt(1+bank*bank)
    const support=Math.max(1,9.81*cosine*(usable+bank))
    const demand=curve*cosine*(1-usable*bank)-downforce
    limits[index]=Math.min(top,Math.sqrt(support/Math.max(0.0002,demand)))
    const grade=((point.grade??0)+(points[(index+1)%count].grade??0))/2
    const deceleration=Math.max(1,6.4*grip*Math.sqrt(Math.max(0,1-grade*grade))+9.81*grade)
    // Both backward passes use the same braking term. Reuse the output buffer.
    speeds[index]=2*step*deceleration
  }
  let ahead=limits[0]
  for(let lap=0;lap<2;lap++)for(let index=count-1;index>=0;index--){
    ahead=limits[index]=Math.min(limits[index],Math.sqrt(ahead**2+speeds[index]))
  }
  for(let index=0;index<count;index++){
    speeds[index]=Math.min(limits[index],limits[index>=2?index-2:wrap(index-2,count)],limits[index>=4?index-4:wrap(index-4,count)],limits[(index+2)%count])
  }
  return speeds
}
