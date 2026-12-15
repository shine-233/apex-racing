export {tracks} from './layouts.js'
import {Vector3,CatmullRomCurve3} from 'three'
import {dimensions} from './dimensions.js'
import {fitWheels} from './wheelFitment.js'
import {markLagunaLips} from './laguna.js'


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
Audi|R18 e-tron|P 850 875 336 AWD 6 5500 acb3bc
Mazda|787B|P 700 830 342 RWD 4 9000 ff580d
Porsche|917 K|C 600 805 355 RWD 12 8400 79d5e9
Ford|GT40 Mk II|C 485 1217 330 RWD 8 6500 2064b3
Ferrari|330 P4|C 450 792 320 RWD 12 8200 c51b13
Porsche|911 GT3 R|G 565 1250 296 RWD 6 9250 dfedde
Mercedes-AMG|GT3 Evo|G 550 1285 300 RWD 8 7600 a3acb6
BMW|M4 GT3|G 590 1300 305 RWD 6 7350 1436c8
Ferrari|296 GT3|G 600 1250 300 RWD 6 7500 de1c12
Lamborghini|Huracán GT3|G 580 1270 304 RWD 10 8500 75ce13
Nissan|GT-R GT3|G 550 1290 300 RWD 6 7200 ece6dc
Chevrolet|Corvette Z06 GT3|G 550 1260 299 RWD 8 8400 f7bd07
Ford|Mustang GT3|G 575 1310 297 RWD 8 7850 1156ae
Aston Martin|Valkyrie|H 1055 1270 355 RWD 12 11100 096452
Mercedes-AMG|ONE|H 1063 1695 352 AWD 6 11000 9aa9bd
McLaren|Senna|H 800 1374 335 RWD 8 8500 ec7612
Koenigsegg|Jesko Absolut|H 1600 1390 480 RWD 8 8500 869298
Bugatti|Chiron Super Sport|H 1600 1995 440 AWD 16 7100 1253cf
Ferrari|LaFerrari|H 963 1585 350 RWD 12 9250 f42817
Porsche|918 Spyder|H 887 1674 345 AWD 8 9150 bac5ce
Pagani|Huayra BC|H 800 1320 370 RWD 12 6800 355167
McLaren|F1|H 627 1138 386 RWD 12 7500 bbc1cb
Rimac|Nevera|H 1914 2150 412 AWD 0 18000 135ba4
Porsche|911 GT3 RS|S 525 1450 296 RWD 6 9000 d6e5ed
Ferrari|458 Italia|S 570 1485 325 RWD 8 9000 f12312
Lamborghini|Revuelto|H 1015 1850 350 AWD 12 9500 f07905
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
Range Rover|Sport SV|U 635 2560 290 AWD 8 6700 525856
Honda|Civic Type R|B 330 1430 275 FWD 4 7000 ebedeb
Volkswagen|Golf GTI|B 245 1440 250 FWD 4 6700 ce2025
MINI|Cooper S|B 204 1335 242 FWD 4 6500 12624b
Honda|Fit|B 131 1080 190 FWD 4 6800 f7aa31
Toyota|Corolla|D 140 1350 185 FWD 4 6200 e4e8ec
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
  if(id===24)profile.wheels=[[1.675,0.285,0.34105],[1.625,0.335,0.3545]]
  if(id===25)profile.wheels=[[1.663,0.245,0.33975],[1.593,0.315,0.3485]]
  if(id===26)profile.wheels=[[1.721,0.265,0.34675],[1.666,0.325,0.3642]]
  if(id===27)profile.wheels=[[1.749,0.285,0.3395],[1.661,0.355,0.35545]]
  if(id===28)profile.wheels=[[1.677,0.265,0.3208],[1.597,0.345,0.3575]]
  if(id===29)profile.wheels=[[1.625,0.265,0.34675],[1.565,0.325,0.3642]]
  if(id===30)profile.wheels=[[1.731,0.255,0.34325],[1.631,0.355,0.35545]]
  if(id===31)profile.wheels=[[1.535,0.235,0.32165],[1.455,0.315,0.35765]]
  if(id===32)profile.wheels=[[1.661,0.275,0.35025],[1.621,0.315,0.36425]]
  if(id===35)profile.wheels=[[1.72,0.265,0.347],[1.67,0.345,0.37]]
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
  if(id===55)profile.wheels=[[1.625,0.265,0.3208],[1.615,0.265,0.3208]]
  if(id===56)profile.wheels=[[1.504,0.235,0.32355],[1.504,0.235,0.32355]]
  if(id===57)profile.wheels=[[1.479,0.215,0.3146],[1.479,0.215,0.3146]]
  if(id===60||id===61)Object.assign(profile,{base:2.457,length:4.573,width:1.852,height:1.279,grip:1.29,drag:id===61?0.715:0.71,down:id===61?0.708:0.48,wheels:[[1.601,0.255,0.34325],[1.553,0.315,0.3612]]})
  fitWheels(profile)
  return profile
})
export const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value))
export const wrap=(index,count)=>(index%count+count)%count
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
  const curve=new CatmullRomCurve3(dense,true)
  curve.arcLengthDivisions=count*6
  const scale=track.length/curve.getLength()
  const points=curve.getSpacedPoints(count).slice(0,-1).map(point=>point.multiplyScalar(scale))
  const get=index=>points[wrap(index,count)]
  const hills=({BE:28,AT:22,JP:16,DE:14,DE2:109,US:14,BR:13,PT:16,IT:1.5,A02:37})[track.id]??(track.city?1.2:5)
  points.forEach((point,index)=>{
    const phase=2*Math.PI*index/count
    point.y=track.heightAt?.(index/count)??hills*(0.72*Math.sin(phase*2)+0.24*Math.cos(phase*4)+0.14*Math.sin(phase*7))
    point.width=track.widthAt?.(index/count)??track.width
  })
  for(let first=0;first<count;first++)for(let second=first+35;second<count+first-35&&second<count;second++){
    const one=get(first),two=get(second)
    if(Math.abs(one.x-two.x)>2||Math.abs(one.z-two.z)>2||Math.abs(one.y-two.y)>8)continue
    const offset=8.5-Math.abs(one.y-two.y),higher=one.y>two.y?first:second
    for(let shift=-48;shift<=48;shift++)get(higher+shift).y+=offset*(1+Math.cos(Math.PI*shift/48))/2
  }
  points.forEach((point,index)=>{
    const delta=get(index+2).clone().sub(get(index-2)).normalize()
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
    markSections('apronMask',1,[[312,612],[1886,1934],[2038,2481],[3931,4135],[4981,5154]])
    markSections('apronMask',2,[[1873,1911],[1936,2055],[2478,2545],[4284,4412],[4673,4898]])
    railProfile(-1,[[280,5.52],[337,13.5],[440,13.5],[574,5.52]])
    railProfile(-1,[[1790,5.52],[1827,2.5],[1886,3],[1943,13.5],[2044,13.5],[2089,11],[2143,6.3],[2166,5.7],[2202,7],[2254,13.5],
      [2345,13.5],[2360,10.7],[2382,9.4],[2404,7.5],[2434,6.4],[2465,4.6],[2486,4.2],[2515,1.9],[2607,1.9],[2654,2.8],[2700,4.2],
      [2736,2.2],[2780,2.6],[2815,5.2],[2841,4.7],[2879,2.3],[2929,4.1],[2973,3.4],[3006,3.7],[3102,2.4],[3160,5.52]])
    railProfile(1,[[1880,5.52],[1904,3.8],[1944,13.5],[2032,13.5],[2110,9.5],[2146,3.6],[2163,3.1],[2184,2.6],[2218,4.7],[2250,4],[2270,4.4],[2305,5.52]])
    railProfile(-1,[[3204,5.52],[3225,7.1],[3237,9.2],[3246,12.2],[3252,15.8],[3255,18.4],[3258,21],[3261,23.7],
      [3264,27],[3267,30.1],[3270,33],[3273,35.5],[3276,37.6],[3279,39],[3282,39.3],[3285,38.2],[3288,35.9],[3291,32.8],
      [3294,29.2],[3297,25],[3300,20.5],[3303,16],[3306,11.7],[3309,9.1],[3315,7.1],[3333,5.9],[3350,5.52]])
    railProfile(1,[[3102,5.52],[3150,4],[3180,4],[3204,3.6],[3228,2.9],[3252,3.2],[3276,3.3],[3300,2.9],[3324,2.8],
      [3348,3.2],[3372,3.2],[3396,3],[3420,3.1],[3444,3.6],[3462,3.6],[3510,5.52]])
    railProfile(-1,[[3910,5.52],[3948,4],[3960,4.8],[3966,8],[3972,13.1],[3975,16.6],[3978,21],[3981,26.2],[3984,32.5],
      [3987,39.8],[3990,48.4],[3993,56.5],[3996,62.3],[3999,61.4],[4002,59.1],[4005,56.7],[4008,54.7],[4011,52.4],[4014,50.3],
      [4017,48.5],[4020,45.6],[4023,42.8],[4026,38.8],[4029,35.5],[4032,32.6],[4035,30.1],[4038,28],[4041,25.9],[4044,24],
      [4047,22.3],[4050,20.7],[4053,19.4],[4059,17.5],[4068,15.8],[4080,14.3],[4095,12.5],[4116,9.7],[4131,8],[4161,5.52]])
    railProfile(1,[[4260,5.52],[4278,7.1],[4290,11.3],[4302,13.5],[4347,13.5],[4359,8.4],[4374,3.8],[4392,2.4],[4449,2.7],[4485,5.52]])
    railProfile(1,[[4645,5.52],[4716,13.5],[4854,13.5],[4903,5.52]])
    railProfile(-1,[[4530,5.52],[4581,1.9],[4664,1.9],[4718,2.5],[4779,2.9],[4824,3.2],[4847,2.7],[4924,2.7],[4956,1.9],[4981,1.9],[5013,5.52]])
    railProfile(1,[[4916,5.52],[4956,2.8],[4977,2.9],[4994,3.7],[5031,3.5],[5075,4.5],[5098,3.7],[5144,5.52]])
    const gravelProfiles=[
      [-1,[[3984,0],[3987,.29],[3990,.4],[3993,.53],[3996,.61],[4008,.64],[4014,.65],[4023,.63],
        [4032,.57],[4044,.56],[4053,.53],[4062,.44],[4068,.28],[4080,.11],[4089,0]]],
      [1,[[4692,0],[4716,.12],[4740,.39],[4761,.47],[4782,.55],[4842,.55],[4860,.42],[4875,0]]]
    ]
    for(const [side,profile] of gravelProfiles){
      const start=Math.round(profile[0][0]/step),stop=Math.round(profile.at(-1)[0]/step)
      let segment=1
      for(let index=start;index<=stop;index++){
        const point=get(index),rail=5.52-(side<0?point.railInsetLeft:point.railInsetRight)
        const station=index*step
        while(segment<profile.length-1&&station>profile[segment][0])segment++
        const [from,near]=profile[segment-1],[to,far]=profile[segment]
        const fraction=clamp((station-from)/(to-from))
        point.gravelSide=side
        point.gravelEdge=rail-(rail-1.56)*(near+(far-near)*fraction)
      }
    }
  }
  if(track.id==='US9'){
    markLagunaLips(get,step)
    const turns=new Map(track.landmarks.map(bend=>[bend.turn,bend]))
    const left=[[422,483],[504,556],[671,751],[823,1004],[1096,1196],[1498,1578],[1930,1976],[2234,2311],[2440,2521],[2738,2780],[2898,2951],[3260,3314]]
    const right=[[273,331],[556,635],[764,826],[1030,1086],[1227,1487],[1632,1925],[1968,2080],[2356,2444],[2452,2542],[2619,2698],[2800,2846],[2966,3036],[3163,3273],[3300,3412]]
    for(const [mask,sections] of [[1,left],[2,right],[4,[[47,239],[2536,2587],[3028,3121]]]]){
      markSections('kerbMask',mask,sections)
    }
    for(const [number,side,profile] of [
      [8,1,[[-139,5.52],[-105,8.9],[-75,8.5],[-36,9.3],[-20,9.1],[-8,11.8],[6,15.5],[17,13.6],[30,8.7],[47,5.52]]],
      ['8A',-1,[[-25,5.52],[-8,5.8],[0,7.6],[15,13.7],[31,12.6],[44,13.1],[62,10.4],[75,9.2],[91,5.52]]],
      [11,1,[[-177,5.52],[-102,17.5],[-55,17],[-18,16.8],[7,19.1],[31,18.3],[54,16.5],[78,13.4],[105,5.52]]]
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
  return {track,points,step,count,get}
}
export function speeds(path,car,wet=false){
  const grip=car.grip*(wet?0.73:1)
  const limits=path.points.map(point=>{
    const curve=Math.abs(point.curve)
    const bank=path.track.oval?point.bank*Math.sign(point.curve):0
    const cosine=1/Math.sqrt(1+bank*bank)
    const usable=grip*8.1/9.81
    const support=Math.max(1,9.81*cosine*(usable+bank))
    const demand=curve*cosine*(1-usable*bank)-grip*car.down*0.5/car.mass
    return Math.min(car.limit/3.6,Math.sqrt(support/Math.max(0.0002,demand)))
  })
  for(let index=2*path.count-1;index>=0;index--){
    const here=index%path.count,ahead=(index+1)%path.count
    const grade=((path.points[here].grade??0)+(path.points[ahead].grade??0))/2
    const deceleration=Math.max(1,6.4*grip*Math.sqrt(Math.max(0,1-grade*grade))+9.81*grade)
    limits[here]=Math.min(limits[here],Math.sqrt(limits[ahead]**2+2*path.step*deceleration))
  }
  return limits.map((speed,index)=>Math.min(speed,limits[wrap(index-2,path.count)],limits[wrap(index-4,path.count)],limits[(index+2)%path.count]))
}
