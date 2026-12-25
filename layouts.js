import {Vector3,CatmullRomCurve3} from 'three'
import {monza,trace,traceTurns,profile,gradedProfile,easeBends,spa,leMans,monteCarlo,silverstone,spielberg,austin,interlagos,sakhir,baku,montreal,budapest,sepang,catalunya,yasMarina,melbourne,marinaBay,rodriguez,suzuka,shanghai} from './monza.js'
import {nordschleife} from './geometry.js'
import {venues} from './grandprix.js'
import {lagunaSeca} from './laguna.js'

const layouts=`A01|潮汐湾|Tidal Bay|4860|coast|300 500 670 500 796 463 840 390 797 331 663 334 541 383 473 366 457 310 498 272 668 237 773 140 738 73 631 61 460 127 307 106 224 56 108 91 58 179 75 240 197 272 266 314 232 375 128 400 116 471 160 500
A02|云脊山口|Alpine Crest|6210|hill|184 506 461 506 591 466 625 393 774 355 855 241 813 191 647 265 584 243 654 171 867 112 856 51 702 42 491 118 436 273 372 325 324 308 283 183 135 88 50 145 76 214 174 242 198 325 73 407 80 486
A03|赤砂测试场|Red Dunes|3180|desert|220 380 642 380 733 303 728 198 643 134 491 179 330 123 201 60 99 76 56 158 101 215 211 219 281 274 181 308 98 288 68 349 136 380
IT|蒙扎|Monza|5793|park|
CN|上海国际赛车场|Shanghai|5451|park|
BE|斯帕·弗朗科尔尚|Spa|7004|hill|
JP|铃鹿国际赛车场|Suzuka|5807|park|
GB|银石|Silverstone|5891|park|
AT|红牛环|Spielberg|4318|hill|
MC|摩纳哥·蒙特卡洛|Monte Carlo|3337|city|
DE|纽博格林 GP|Nürburg|5148|hill|
DE2|纽博格林北环|Nordschleife|20832|hill|
FR|勒芒·萨尔特|Le Mans|13626|park|
IT2|伊莫拉|Imola|4909|park|
BR|英特拉格斯|São Paulo|4309|hill|
AU|阿尔伯特公园|Melbourne|5278|park|
US|美洲赛道|Austin|5514|hill|
BH|巴林·萨基尔|Sakhir|5412|desert|
MY|雪邦|Sepang|5543|park|
NL|赞德沃特|Zandvoort|4259|coast|
PT|波尔蒂芒|Portimão|4653|hill|
ES|巴塞罗那|Catalunya|4655|park|
CA|维伦纽夫|Montréal|4361|coast|
FR2|保罗·里卡尔|Le Castellet|5842|park|
DE3|霍根海姆|Hockenheim|4574|park|
HU|匈牙利环|Budapest|4381|hill|
SG|新加坡滨海湾|Singapore|4928|city|
RU|索契|Sochi|5848|city|
MX|墨西哥城|Mexico City|4304|park|
AE|亚斯码头|Yas Marina|5281|desert|
IT3|穆杰罗|Mugello|5245|hill|
TR|伊斯坦布尔公园|Istanbul|5338|hill|
FR3|马尼库尔|Magny-Cours|4411|park|
PT2|埃斯托里尔|Estoril|4182.72|coast|
BR2|雅卡雷帕瓜|Jacarepaguá|5031|park|
SA|吉达滨海|Jeddah|6175|coast|
US2|迈阿密|Miami|5412|city|
QA|卢赛尔|Lusail|5380|desert|
ES2|马德里|Madrid|5414|city|
AZ|巴库街道|Baku|6003|city|
US3|拉斯维加斯大道|Las Vegas|6201|city|
US4|印第安纳波利斯 GP|Indianapolis|4192|park|
AR|布宜诺斯艾利斯|Buenos Aires|4322|park|
ZA|卡拉米|Kyalami|4529|hill|
US5|沃特金斯格伦|Watkins Glen|5430|hill|
US6|印第安纳波利斯椭圆|Indianapolis 500 Oval|4023.36|park|
US7|代托纳国际赛道|Daytona International Speedway|4023.36|park|
US8|马丁斯维尔短椭圆|Martinsville Speedway|846.514944|park|
US9|拉古纳塞卡|Laguna Seca|3602|hill|
A04|青岚环道|Mistwood Park|2110|hill|-22 -44 2 -42 26 -35 46 -22 54 -5 50 12 37 21 20 20 5 16 -8 18 -19 30 -34 39 -50 34 -61 20 -65 8 -62 0 -58 -24 -45 -39`

function startingGrid(knots){
  const start=knots[0].clone().lerp(knots[1],0.41)
  const stations=[0.41,0.65,0.82,1].map(fraction=>knots[0].clone().lerp(knots[1],fraction))
  const lead=[0,0.14,0.28].map(fraction=>knots[0].clone().lerp(knots[1],fraction))
  return [...stations,...knots.slice(2),...lead].map(point=>point.sub(start))
}

function geometricCorners(points,length){
  const distances=[0],candidates=[]
  for(let index=1;index<points.length;index++)distances.push(distances.at(-1)+points[index].distanceTo(points[index-1]))
  const scale=length/distances.at(-1)
  for(let index=1;index<points.length-1;index++){
    const entry=points[index-1],center=points[index],exit=points[index+1]
    const cross=(center.x-entry.x)*(exit.z-center.z)-(center.z-entry.z)*(exit.x-center.x)
    const curve=2*cross/(entry.distanceTo(center)*exit.distanceTo(center)*entry.distanceTo(exit)*scale)
    if(Math.abs(curve)<0.0036)continue
    const radius=1/Math.abs(curve)
    const name=radius<48?'急弯':radius<110?'中速弯':'高速弯'
    candidates.push({name,distance:distances[index]*scale,radius,direction:curve>0?'R':'L',turn:0})
  }
  const selected=[]
  for(const candidate of candidates.sort((first,second)=>first.radius-second.radius)){
    if(selected.some(mark=>Math.abs(mark.distance-candidate.distance)<(candidate.direction===mark.direction?170:56)))continue
    selected.push(candidate)
  }
  return selected.sort((first,second)=>first.distance-second.distance)
}

function eifelLoop(length){
  const course=nordschleife(length)
  const position=name=>course.landmarks.find(mark=>mark.name===name).distance
  const node=(name,height,grade)=>[position(name),height,grade]
  const crest=(position('Galgenkopf')+position('Antoniusbuche'))*.5
  const descent=position('Fuchsröhre')-position('Aremberg')
  const transition=(descent*.11-70)/(.11-.038/2)
  course.heightAt=gradedProfile([
    [0,0,-.018],node('Nordkehre',-6,-.049),node('Hatzenbach',-38,-.074),node('Hocheichen',-80,0),
    node('Quiddelbacher Höhe',-54,.046),node('Flugplatz',-43,0),node('Schwedenkreuz',-51,-.016),
    node('Aremberg',-62,-.038),[position('Aremberg')+transition,-62-.074*transition,-.11],
    [position('Fuchsröhre')-transition,-132+.055*transition,-.11],node('Fuchsröhre',-132,0),node('Adenauer Forst',-97,0),
    node('Metzgesfeld',-122,-.046),node('Kallenhard',-166,-.057),node('Wehrseifen',-227,-.084),
    node('Breidscheid',-259,0),node('Ex-Mühle',-232,.056),node('Lauda-Links',-221,.018),
    node('Bergwerk',-211,.036),node('Kesselchen',-137,.078),node('Mutkurve',-111,.079),
    node('Klostertal',-44,.052),node('Karussell',-15,.062),
    [position('Hohe Acht')-300,4,.018],[position('Hohe Acht')-190,15.8,.18],
    [position('Hohe Acht')-100,32,.18],node('Hohe Acht',41,0),
    node('Hedwigshöhe',26,-.044),node('Wippermann',10,-.038),node('Eschbach',-13,-.048),
    node('Brünnchen',-34,0),node('Eiskurve',-23,0),node('Pflanzgarten I',-54,-.055),
    node('Pflanzgarten II',-67,0),node('Schwalbenschwanz',-48,.018),node('Kleines Karussell',-43,.025),
    node('Galgenkopf',-34,.021),[crest,15,0],node('Antoniusbuche',-6,-.044),
    node('Tiergarten',-21,0),node('Hohenrain',1.7,.012),[length,0,-.018]
  ])
  const bowl=position('Karussell'),smallBowl=position('Kleines Karussell')
  course.bankAt=bankProfile([[bowl-116,bowl-26,bowl+27,bowl+110,-17],[smallBowl-97,smallBowl-17,smallBowl+18,smallBowl+85,-10]],length)
  return course
}

function hillsideCourse(course,first,last,stations){
  easeBends(course.points,course.landmarks[first-1].entry-45,course.landmarks[last-1].exit+45)
  course.heightAt=gradedProfile(stations)
  return course
}

function brickyard(length){
  const mile=1609.344,straight=mile*5/8,chute=mile/8,radius=mile/(2*Math.PI)
  const approach=[straight/2,chute,straight,chute]
  const {points,landmarks}=traceTurns(approach.map((run,index)=>[run,radius,-90,['Southwest','Southeast','Northeast','Northwest'][index]]),straight/2)
  const narrow=50*0.3048/2,wide=60*0.3048/2
  const widths=[[0,narrow]],ramps=[]
  for(const {entry,exit} of landmarks){
    widths.push([(entry-75)/length,narrow],[(entry+35)/length,wide],[(exit-35)/length,wide],[(exit+75)/length,narrow])
    ramps.push([entry-86,entry+68,exit-68,exit+86,-9.2])
  }
  widths.push([1,narrow])
  const bank=bankProfile(ramps,length)
  return {points,landmarks,oval:true,heightAt:()=>0,width:narrow,widthAt:profile(widths),bankAt:fraction=>bank(fraction,0)??0}
}

function daytona(length){
  const front=3800*.3048,back=3000*.3048,bend=(length-front-back)/2
  const crown=250,chute=front/2-crown
  let lower=.2,upper=.5
  for(let iteration=0;iteration<48;iteration++){
    const angle=(lower+upper)/2
    const projected=(crown/angle-bend/(Math.PI-angle))*Math.sin(angle)+chute*Math.cos(angle)
    if(projected>back/2)lower=angle
    else upper=angle
  }
  const sweep=lower*180/Math.PI,radius=bend/(Math.PI-lower),quarter=(sweep-180)/2
  const {points,landmarks}=trace([
    [crown/lower,-sweep],[chute],[radius,quarter,1,'West Banking'],[radius,quarter,2,'Backstretch Entry'],
    [back],[radius,quarter,3,'East Banking'],[radius,quarter,4,'Tri-Oval Approach'],[chute],[crown/lower,-sweep],[0]
  ])
  const bank=profile([[0,18],[180/length,18],[450/length,4],[680/length,31],[1430/length,31],[1680/length,3],[1,3]])
  const bankAt=fraction=>-Math.tan(bank(Math.abs(fraction-Math.round(fraction)))*Math.PI/180)
  const width=20*.3048
  return {points,landmarks,oval:true,width,widthAt:()=>width,bankAt,heightAt:fraction=>-width*(bankAt(fraction)-bankAt(0))}
}

function martinsville(length){
  const straight=800*.3048,radius=(length-2*straight)/(2*Math.PI)
  const width=27.5*.3048
  const {points,landmarks}=trace([
    [straight/2],[radius,-90,1,'Turn 1'],[radius,-90,2,'Backstretch Entry'],
    [straight],[radius,-90,3,'Turn 3'],[radius,-90,4,'Frontstretch Entry'],[straight/2]
  ])
  const ramp=profile([[0,0],[(straight/2-34)/length,0],[(straight/2+32)/length,12],[1,12]])
  const bankAt=fraction=>-Math.tan(ramp(Math.abs(fraction-Math.round(fraction*2)/2))*Math.PI/180)
  return {points,landmarks,oval:true,width,widthAt:()=>width,straight,bankAt,heightAt:fraction=>-width*bankAt(fraction)}
}

const custom={
  ...venues,
  US9:lagunaSeca,
  US8:martinsville,
  US6:brickyard,
  US7:daytona,
  DE3:length=>{
    const course=venues.DE3()
    hillsideCourse(course,14,17,[
      [0,0,.001],[330,.58,.002],[590,.87,0],[860,-.34,-.007],[1100,-1.2,0],
      [1490,-.19,.004],[1740,1.05,.005],[course.landmarks[5].distance,1.8,0],[2140,.24,-.012],
      [2470,-2.5,0],[2780,-1.88,.003],[3190,-.75,.002],[3670,.3,0],
      [3900,-.21,-.003],[4210,-.9,0],[4400,-.41,.003],[4574,0,.001]
    ])
    const widths=[8.6,8.2,8.2,8.4,8.8,6,7.5,7.4,7.3,7.4,7.5,7,6.5,7.4,7.7,7.6,9]
    const bends=course.landmarks.map((mark,index)=>[mark.distance/length,widths[index]])
    course.widthAt=profile([[0,9],...bends,[1,9]])
    course.width=9
    return course
  },
  DE:()=>hillsideCourse(venues.DE(),8,9,[
    [0,0,-.024],[290,-6.5,-.018],[510,-8.6,0],[900,-2.1,0],[1230,-8.1,-.032],
    [1580,-20.1,-.038],[1850,-32.1,-.051],[2070,-40,0],[2330,-33.6,.04],
    [2630,-21.3,.036],[3060,-11,.027],[3370,-3.1,.03],[3770,6.3,0],
    [4070,1.5,-.023],[4300,-1.8,0],[4610,6,.027],[4770,9,0],[5148,0,-.024]
  ]),
  IT2:()=>hillsideCourse(venues.IT2(),11,13,[
    [0,0,-.003],[405,-2.6,-.008],[746,-4.2,0],[1110,-3.1,.006],[1490,-.13,.006],
    [1700,1.6,.023],[1870,10.6,.065],[2080,23.1,.046],[2200,26.1,0],[2460,22.6,-.035],
    [2770,8.4,-.043],[2980,2.4,0],[3130,6,.049],[3350,19.1,.05],[3520,23.2,0],
    [3750,20.1,-.033],[4060,5,-.052],[4300,-2.6,0],[4650,-.64,.006],[4909,0,-.003]
  ]),
  IT:monza,JP:suzuka,CN:shanghai,BE:spa,FR:leMans,DE2:eifelLoop,MC:monteCarlo,GB:silverstone,AT:spielberg,US:austin,BR:interlagos,BH:sakhir,
  AZ:baku,CA:montreal,HU:budapest,MY:sepang,ES:catalunya,AE:yasMarina,AU:melbourne,SG:marinaBay,MX:rodriguez
}

const banking={
  CN:[[2990,3120,3240,3370,10]],
  US4:[[3300,3480,3750,3920,9.2]],
  US5:[[3297,3354,3432,3480,0],[4206,4257,4383,4434,0]],
  ES2:[[2520,2760,3090,3280,Math.atan(0.24)*180/Math.PI]],
  SA:[[2570,2700,2800,2930,-12]],
  AE:[[3060,3210,3360,3490,-5]]
}

const originals={
  // The Drive Sim outline starts on its long northern tangent here.
  A04:{
    heightAt:profile([[0,0],[.06,.3],[.17,4.6],[.26,7.2],[.39,2.8],[.51,-2.4],[.61,-.9],[.69,1.6],[.81,-3.6],[.93,-.5],[1,0]]),
    widthAt:profile([[0,7.4],[.105,7.4],[.24,6.3],[.33,6.55],[.46,5.95],[.59,6.25],[.73,6.13],[.9,6.8],[1,7.4]])
  },
  A01:{
    heightAt:profile([[0,0],[.093,-1.71],[.151,.45],[.249,1.81],[.349,6.91],[.421,1.04],[.55,4.6],[.719,-1.8],[.84,.94],[1,0]]),
    widthAt:profile([[0,7.61],[.072,7.42],[.143,7.83],[.28,6.28],[.324,6.53],[.432,7.19],[.551,6.06],[.701,6.62],[.802,7.71],[.889,6.47],[1,7.61]])
  },
  A02:{
    heightAt:profile([[0,0],[.111,14],[.214,5.6],[.32,36.5],[.396,46.3],[.51,19.2],[.639,-4.2],[.775,-27.8],[.849,-13.3],[1,0]]),
    widthAt:profile([[0,7.23],[.094,6.21],[.204,5.49],[.311,6.87],[.435,5.41],[.531,5.7],[.654,6.23],[.738,5.24],[.85,6.18],[.941,6.53],[1,7.23]])
  },
  A03:{
    heightAt:profile([[0,0],[.162,2.29],[.29,1.18],[.373,5.01],[.573,-.88],[.69,1.4],[.794,-1.17],[1,0]]),
    widthAt:profile([[0,8.24],[.146,7.53],[.341,6.4],[.468,7.01],[.598,7.59],[.725,7.31],[.768,6.78],[.838,7.65],[1,8.24]])
  }
}

function bankProfile(ranges,length){
  return (fraction,curve=0)=>{
    const station=fraction*length
    for(const [start,entry,exit,end,angle] of ranges){
      if(station<start||station>end)continue
      const ramp=Math.min(1,(station-start)/(entry-start),(end-station)/(end-exit))
      const weight=(1-Math.cos(Math.PI*ramp))*.5
      const base=Math.max(-.095,Math.min(.095,curve*1.6))
      return base+(Math.tan(angle*Math.PI/180)-base)*weight
    }
  }
}

function makeTrack(line,index){
  const [id,title,name,meters,region,coords]=line.split('|')
  const length=Number(meters),city=region==='city',desert=region==='desert'
  const bankAt=banking[id]?bankProfile(banking[id],length):undefined
  if(custom[id]){
    const course=custom[id](length)
    if(id==='NL'){
      const hairpin=course.landmarks[2],final=course.landmarks[13]
      course.bankAt=bankProfile([
        [hairpin.entry-90,hairpin.entry+24,hairpin.exit-22,hairpin.exit+90,-18],
        [final.entry-78,final.entry+55,final.exit-48,final.exit+90,18]
      ],length)
    }
    return {id,index,title,name,region,city,desert,length,original:false,bankAt,...course}
  }
  const raw=coords.split(' ').map(Number),knots=[]
  for(let offset=0;offset<raw.length;offset+=2)knots.push(new Vector3(raw[offset]-raw[0],0,raw[offset+1]-raw[1]))
  const nodes=startingGrid(knots)
  const path=new CatmullRomCurve3(nodes,true)
  const points=path.getPoints(nodes.length*10)
  return {id,index,title,name,region,city,desert,length,points,original:true,width:7.1,...originals[id],landmarks:geometricCorners(points,length)}
}

// Opening the garage needs one course. Keep stable indices and cache each
// finished course directly in the array so driving reads ordinary objects.
const trackIndices=new Map()
export const tracks=[]
for(const [index,line] of layouts.split('\n').entries()){
  trackIndices.set(line.slice(0,line.indexOf('|')),index)
  function store(value){
    Object.defineProperty(tracks,index,{value,writable:true,enumerable:true,configurable:true})
    return value
  }
  Object.defineProperty(tracks,index,{
    enumerable:true,configurable:true,
    get(){return store(makeTrack(line,index))},set:store
  })
}
export function trackById(id){
  const index=trackIndices.get(id)
  return index===undefined?undefined:tracks[index]
}
