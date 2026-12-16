import * as T from 'three'
import {texture} from './models.js'
import {generator} from './materials.js'
import {glenTurnIn,railInset,roadHeight} from './surface.js'
import {serviceClearance,toeMeadow} from './terrain.js'
import {outerLoopCamp} from './waterfront.js'

const tau=2*Math.PI
export const innerLoopSite=1863
export const outerLoopSite=2220
export const corkscrewOaks=[
  {station:2516,offset:43,height:16.8,kind:4,spread:1.06},
  {station:2531,offset:32,height:19.6,kind:5,spread:.92},
  {station:2552,offset:31,height:22.8,kind:6,spread:.97}
]
export const raineyOaks=[
  [2627,-21.1,11.7,1.05],[2627,-28.5,7.8,1.14],[2642,-31.5,13.1,1.23],
  [2669,-18.5,9.3,1.02],[2693,-18.1,8.9,1.14],[2705,-22.6,6.3,1.2],
  [2702,-37.2,12.9,1.15],[2729,-44.4,11.4,1.27],[2783,-44,10.5,1.11],
  [2801,-47.8,7.6,1.34],[2819,-43.7,5.5,1.3],[2822,-57.7,10.6,1.21],
  [2846,-57.3,13.4,1.26],[2867,-59.3,6.9,1.23],[2840,-67.7,14.4,1.21],
  [2852,-79.6,9.3,1.08],[2783,-59.5,13.6,1.2],[2678,-50.2,11.1,1.38],
  [2657,33.4,9.6,1.18],[2672,36.8,8.2,1.23],[2705,60.6,10.9,1.34],
  [2702,54.4,6.7,1.13],[2714,101.3,13.9,1.22],[2717,111.1,10.5,1.17],
  [2714,119.3,12.3,1.21],[2720,121.8,8.6,1.25],[2720,135.6,9.5,1.3],
  [2720,149.8,7.7,1.24]
].map(([station,offset,height,spread],index)=>({station,offset,height,spread,kind:4+index%3}))
export const tenthOak={station:2894,offset:36.2,height:7.4,spread:1.16,kind:5}
const crestCrowns=[
  [492,830,27],[490,770,28],[494,685,24],[489,669,22],[522,599,30],
  [539,562,31],[552,527,32],[570,480,29],[590,418,31],[591,372,35],
  [602,330,31],[635,290,39],[628,246,34],[625,202,40],[578,677,39],
  [561,774,43],[575,579,36],[605,504,38],[629,409,36],[650,343,44],
  [137,801,35],[269,799,27],[186,766,37],[278,671,18],[337,678,20],
  [330,651,26],[335,618,17],[283,612,30],[224,604,32],[212,582,25],
  [245,565,29],[292,550,34],
  [371,270,26],[397,292,34],[418,311,33],[447,293,29],[424,272,35],
  [460,262,27],[481,250,29],[452,226,32],[427,215,33],[391,225,18],
  [375,203,18],[491,206,32],[519,223,37],[537,240,32],[553,220,32],
  [527,174,32],[498,161,40],[467,151,35],[436,128,26],[414,112,26],
  [383,119,17],[410,86,23],[462,101,39]
]
const crestClearing=[[80,891],[412,891],[405,670],[452,475],[136,475]]
const bowlClearing=[[326,55],[471,55],[560,164],[567,275],[530,379],[397,392],[315,350]]
const eleventhClearing=[[16,217],[258,119],[373,69],[590,59],[844,166],[852,693],[701,848],[240,834],[13,654]]
const eleventhCrowns=[
  [53,350,33],[109,342,35],[149,355,36],[167,329,35],[208,327,29],
  [237,310,23],[252,276,26],[272,257,34],[260,238,27],[312,243,29],
  [331,227,31],[348,202,32],[288,195,34],[371,240,22],[415,242,35],
  [451,240,30],[470,247,29],[504,234,32],[519,251,30],[561,229,39],
  [594,237,29],[615,220,20],[568,193,32],[533,174,31],[515,201,36],
  [496,177,33],[480,204,30],[439,213,38],[420,186,31],[392,197,32],
  [396,157,36],[453,166,36],[441,132,33],[477,134,25],[386,114,25],
  [548,92,18],[647,192,19],[704,271,17],[750,268,16],[818,290,16],
  [568,418,18],[584,399,17],[508,366,21],[162,552,29],[176,581,25],
  [198,523,27],[132,571,23],[73,622,29]
]
const paddockClearing=[[205,10],[843,12],[873,584],[531,670],[485,921],[213,921],[78,771],[40,522],[102,306]]
const andrettiClearing=[[7,15],[835,11],[881,430],[799,884],[453,882],[10,623]]
const andrettiCrowns=[
  [15,123,29],[36,156,36],[39,362,33],[79,374,17],[118,435,16],
  [160,478,25],[43,490,22],[70,514,24],[185,553,20],[194,591,20],
  [223,569,31],[322,542,26],[478,662,18],[567,790,32],[594,780,34],
  [603,806,36],[644,835,32],[658,861,34],[664,577,21],[646,292,16],
  [717,356,24],[771,371,17],[794,193,15],[761,100,18],[414,133,19]
]
const lakeClearing=[[33,173],[611,123],[855,345],[844,899],[80,899]]
const fourthExitClearing=[[24,111],[796,96],[870,669],[609,723],[54,677]]
const paddockCrowns=[
  [350,76,29],[281,55,37],[272,100,21],[252,130,19],[217,208,27],
  [244,207,34],[226,238,21],[145,425,34],[136,475,25],[99,459,26],
  [61,583,31],[93,610,39],[108,659,28],[151,599,17]
]
const lakeCrowns=[[393,480,15],[438,583,13],[443,626,14],[431,670,13],[418,733,13]]
const fourthExitCrowns=[[354,565,16],[97,437,18],[55,410,13],[829,649,38]]
const fifthClearing=[[10,12],[886,12],[886,754],[647,795],[319,767],[70,670],[12,440]]
const southPerimeterClearing=[[330,12],[747,12],[859,338],[832,549],[687,813],[298,815],[225,432]]
const southPerimeterCrowns=[
  [368,608,23],[395,599,27],[416,612,26],[324,672,40],[358,679,39],
  [379,671,36],[405,731,43],[350,747,44],[381,718,40],[324,700,42],
  [320,735,38],[333,779,36],[375,778,39],[443,677,31],[423,678,29],
  [487,714,32],[506,774,37],[533,742,29],[547,768,33],[559,781,29],
  [588,756,30],[597,732,29],[579,701,24],[632,701,39],[649,686,35],
  [679,470,29],[711,457,32],[767,450,28],[621,505,28],[584,377,20],
  [632,249,19],[754,317,19],[461,164,25],[489,47,25],[466,79,30],
  [503,95,33],[567,59,21],[574,103,37],[615,128,23]
]
const fifthCrowns=[
  [425,43,29],[404,76,15],[264,151,17],[114,43,35],[165,361,16],
  [138,345,16],[65,298,16],[171,444,21],[192,461,18],[135,425,32],
  [94,427,23],[63,407,38],[131,482,22],[155,504,35],[168,548,34],
  [156,581,31],[119,577,40],[129,656,36],[149,652,31],[251,564,29],
  [310,460,21],[352,556,19],[374,614,17],[350,623,23],[330,651,24],
  [357,715,24],[389,702,19],[421,700,16],[465,687,27],[462,721,36],
  [502,735,24],[616,572,27],[696,573,23],[732,568,31],[748,568,31],
  [769,578,25],[806,596,15],[839,604,20],[871,596,35],[523,612,19],
  [538,635,28],[614,671,40],[559,665,25],[583,695,20],[659,693,39],
  [660,651,34],[720,635,30],[760,662,33],[795,655,31],[823,674,34],
  [750,719,26],[780,706,34],[798,743,30]
]
const sixthClearing=[[72,24],[340,0],[586,0],[576,206],[455,441],[196,471],[112,362],[60,196]]
const sixthServiceRoad=[[220,516],[552,458],[635,258],[649,12],[774,10],[794,246],[734,468],[595,685],[436,746],[242,730],[221,611]]
const rahalClearing=[[18,188],[356,183],[411,223],[432,662],[172,638],[38,540]]
const rahalRidge=[[475,154],[728,154],[730,251],[704,488],[663,595],[515,604],[462,491]]
const rahalCrowns=[
  [350,597,23],[352,532,28],[327,535,18],[294,524,25],[283,493,22],
  [254,487,23],[234,511,32],[262,557,34],[245,583,27],[235,608,24],
  [207,571,37],[205,536,32],[185,517,31],[160,514,38],[145,554,27],
  [176,571,23],[138,590,22],[90,475,18],[114,480,23],[64,457,18],
  [389,371,20],[389,319,16],[293,211,19],
  [531,465,26],[550,500,23],[562,534,29],[579,572,32],[621,571,36],
  [659,538,38],[556,290,33],[538,232,32],[563,177,32]
]
const sixthCrowns=[
  [363,349,25],[384,311,31],[340,390,32],[275,412,18],[255,382,23],
  [226,363,30],[248,351,25],[260,306,35],[295,300,29],[238,276,30],
  [282,270,18],[283,230,24],[271,174,28],[229,239,24],[193,218,21],
  [182,271,24],[159,296,22],[140,324,29],[199,301,21],[170,157,32],
  [204,194,23],[297,91,22],[345,95,30],[399,58,29],[429,190,38],
  [410,197,25],[454,168,28],[473,145,28],[455,106,18],[413,33,26],
  [349,48,27],[313,112,21],[260,41,22],[250,72,23],[204,119,25],
  [245,586,32],[297,534,31],[350,515,20],[328,565,22],[382,570,22],
  [415,543,18],[424,585,22],[307,590,19],[285,640,22],[297,666,21],
  [340,681,19],[355,704,19],[307,710,26],[389,720,26],[394,673,19],
  [401,661,14],[372,640,20],[350,595,18],[440,621,19],[473,633,26],
  [499,626,30],[532,618,25],[552,598,26],[583,612,30],[589,588,25],
  [451,563,18],[507,555,27],[526,548,27],[555,559,30],[580,554,26],
  [604,550,33],[617,542,24],[614,479,18],[672,478,30],[671,423,34],
  [713,401,32],[701,372,31],[708,333,32],[729,300,30],[740,272,34],
  [751,242,28],[752,211,37],[772,197,36],[752,163,36],[697,155,32],
  [683,110,31],[680,66,33],[707,34,38]
]
function aerialProjection(path,station){
  const origin=path.get(Math.round(station/path.step)),angle=216.326221*Math.PI/180
  const cosine=Math.cos(angle),sine=Math.sin(angle)
  return (column,row)=>[
    origin.x+((column-448)*cosine+(row-448)*sine)/2.5,
    origin.z+((row-448)*cosine-(column-448)*sine)/2.5
  ]
}
export function crestOaks(path){
  return aerialOaks(path,crestCrowns,2465,2290,2660)
}
export function infieldOaks(path){
  return aerialOaks(path,paddockCrowns,790,0,450).concat(
    aerialOaks(path,andrettiCrowns,490,170,745),aerialOaks(path,lakeCrowns,1052,920,1270),
    aerialOaks(path,fourthExitCrowns,1280,1130,1420))
}
export function fifthOaks(path){
  return aerialOaks(path,fifthCrowns,1550,1330,1760).concat(aerialOaks(path,southPerimeterCrowns,1770,1640,1940))
}
export function sixthOaks(path){
  return aerialOaks(path,sixthCrowns,1950,1730,2210)
}
export function rahalOaks(path){
  return aerialOaks(path,rahalCrowns,2210,2050,2390)
}
export function eleventhOaks(path){
  return aerialOaks(path,eleventhCrowns,3288,3070,3510)
}
function aerialOaks(path,crowns,center,start,end){
  const project=aerialProjection(path,center)
  return crowns.map(([column,row,pixels],index)=>{
    const [east,south]=project(column,row)
    let nearest=Infinity,station,offset,point
    for(let sample=Math.round(start/path.step);sample<=Math.round(end/path.step);sample++){
      const section=path.get(sample),across=east-section.x,along=south-section.z
      const distance=across*across+along*along
      if(distance>=nearest)continue
      nearest=distance;station=Math.round(sample*path.step)
      offset=across*section.rx+along*section.rz
      point={...section,x:east-offset*section.rx,z:south-offset*section.rz}
    }
    const diameter=pixels/2.5,height=diameter*(.67+.14*Math.sin(index*4.31))
    return {east,south,point,station,offset,diameter,height,kind:4+index%3}
  })
}
const tenthClearing=[[-365,231],[-357,301],[-332,362],[-206,358],[-102,309],[-83,223],[-99,97],[-318,102],[-350,155]]
function aerialClearing(path,station,outline){
  const project=aerialProjection(path,station)
  const boundary=outline.map(([column,row])=>project(column,row))
  const across=boundary.map(([east])=>east),along=boundary.map(([,south])=>south)
  const left=Math.min(...across)-32,right=Math.max(...across)+32
  const top=Math.min(...along)-32,bottom=Math.max(...along)+32
  return (east,south)=>east>left&&east<right&&south>top&&south<bottom?clearingGap(boundary,east,south):Infinity
}
function clearingGap(boundary,east,south){
  let inside=false,distance=Infinity
  for(let index=0;index<boundary.length;index++){
    const [start,top]=boundary[index],[end,bottom]=boundary[(index+1)%boundary.length]
    const across=end-start,along=bottom-top
    if((top>south)!==(bottom>south)&&east<start+(south-top)*across/along)inside=!inside
    const ratio=T.MathUtils.clamp(((east-start)*across+(south-top)*along)/(across**2+along**2),0,1)
    distance=Math.min(distance,Math.hypot(east-start-ratio*across,south-top-ratio*along))
  }
  return inside?-distance:distance
}
let atlas
let atlasUsers=0

export function innerLoopScreen(path){
  const tower=path.get(Math.round(innerLoopSite/path.step)),driver=path.get(Math.round(1764/path.step))
  const across=35.6+tower.width-path.track.width
  const east=tower.x+tower.rx*across-tower.rz*.9,south=tower.z+tower.rz*across+tower.rx*.9
  const yaw=Math.atan2(east-driver.x,driver.z-south)
  return {x:east,y:tower.y,z:south,rx:Math.cos(yaw),rz:Math.sin(yaw),yaw,grade:0,bank:0}
}

export function woodlandClearance(path){
  const {track,points}=path
  const park=track.id==='IT'||track.id==='BE'
  if(track.id!=='US5'&&track.id!=='US9'&&!park)return null
  const cells=new Map(),key=(east,south)=>Math.floor(east/32)*65536+Math.floor(south/32)
  const clearings=park?new Map():null
  function reserve(point,side,length,depth){
    const offset=side*((point.width??track.width)+4+depth/2)
    const east=point.x+point.rx*offset,south=point.z+point.rz*offset
    const extent=Math.hypot(length,depth/2)+32
    const zone={east,south,rx:point.rx,rz:point.rz,length,half:depth/2}
    for(let column=Math.floor((east-extent)/32);column<=Math.floor((east+extent)/32);column++){
      for(let row=Math.floor((south-extent)/32);row<=Math.floor((south+extent)/32);row++){
        const cell=column*65536+row
        if(!clearings.has(cell))clearings.set(cell,[])
        clearings.get(cell).push(zone)
      }
    }
  }
  const heel=[]
  if(track.id==='US5')for(let station=3750;station<=4130;station+=10){
    const point=path.get(Math.round(station/path.step))
    const bend=T.MathUtils.smoothstep(station,3860,3960)*(1-T.MathUtils.smoothstep(station,4050,4130))
    heel.push({east:point.x,south:point.z,radius:39+8*bend+2.6*Math.sin(station*.052)})
  }
  if(track.id==='US5')for(let station=3981;station<=4032;station+=3){
    const row=path.get(Math.round(station/path.step))
    const edge=row.width+5.52-railInset(row,-1)
    heel.push({east:row.x-row.rx*edge*.7,south:row.z-row.rz*edge*.7,radius:edge*.3+14})
  }
  const first=[],innerLoop=[],outerLoop=[],ninth=[],tenth=[],eleventh=[]
  if(track.id==='US5')for(const [area,start,end,side] of [[first,330,444,-1],[innerLoop,1944,2112,1],[outerLoop,2220,2364,-1],[ninth,4284,4374,1],[tenth,4716,4908,1],[eleventh,4992,5088,-1]])for(let station=start;station<=end;station+=6){
    const row=path.get(Math.round(station/path.step))
    const edge=row.width+5.52-railInset(row,side)
    area.push({east:row.x+side*row.rx*edge*.5,south:row.z+side*row.rz*edge*.5,radius:edge*.5+12})
  }
  const tower=heel.length?path.get(Math.round(innerLoopSite/path.step)):null
  const scaffold=heel.length?path.get(Math.round(outerLoopSite/path.step)):null
  const turnIn=heel.length?path.get(Math.round(glenTurnIn.station/path.step)):null
  const turnOffset=turnIn?turnIn.width+5.52-railInset(turnIn,1)+glenTurnIn.edge:0
  let oakView=false,tenthView=false
  const aerialViews=[]
  function meadow(east,south){
    if(oakView){
      let gap=tenthView&&east> -440&&east< -8&&south>22&&south<437?clearingGap(tenthClearing,east,south):Infinity
      for(const view of aerialViews)gap=Math.min(gap,view(east,south))
      if(east> -691&&east< -487&&south>147&&south<307){
        const north=Math.max(193,252-.87*(east+654))
        return Math.min(gap,Math.max(-656-east,east+537,north-south,south-264))
      }
      return gap
    }
    if(park){
      const zones=clearings.get(key(east,south))
      if(!zones)return Infinity
      let gap=Infinity
      for(const zone of zones){
        const offset=east-zone.east,shift=south-zone.south
        const across=Math.abs(offset*zone.rx+shift*zone.rz)-zone.half
        const along=Math.abs(offset*zone.rz-shift*zone.rx)-zone.length
        gap=Math.min(gap,Math.max(across,along))
      }
      return gap
    }
    if(!tower)return Infinity
    const nearTurn=(east-turnIn.x)*turnIn.rz-(south-turnIn.z)*turnIn.rx
    if(Math.abs(nearTurn)<66){
      const fromRoad=(east-turnIn.x)*turnIn.rx+(south-turnIn.z)*turnIn.rz
      if(Math.abs(fromRoad-turnOffset)<32){
        const boundary=Math.max(5-fromRoad,fromRoad-turnOffset-glenTurnIn.width/2-.6,-47-nearTurn,nearTurn-6)
        return boundary
      }
    }
    if(south>1040&&east>575){
      const gap=Math.max(Math.abs(east-outerLoopCamp.east)-60,Math.abs(south-outerLoopCamp.south)-26)
      const offset=east-scaffold.x+scaffold.rx*29,depth=south-scaffold.z+scaffold.rz*29
      return Math.min(gap,Math.sqrt(offset*offset+depth*depth)-10,zoneDistance(outerLoop,east,south))
    }
    const across=(east-tower.x)*tower.rx+(south-tower.z)*tower.rz
    const along=(east-tower.x)*tower.rz-(south-tower.z)*tower.rx
    if(along> -205&&along<45&&Math.abs(across-27)<50){
      const base=Math.max(Math.abs(across-27)-18,Math.abs(along+12)-25)
      const approach=Math.max(7-across,.97*(across-44-along*.21),-185-along,along+22)
      if(along> -55)return Math.min(base,approach)
      return Math.min(base,approach,zoneDistance(innerLoop,east,south))
    }
    if(south>1080)return toeMeadow(east,south)
    if(south>750&&south<1040&&east>590&&east<805)return zoneDistance(innerLoop,east,south)
    if(south>295&&south<465&&east> -60&&east<120)return zoneDistance(eleventh,east,south)
    const clearing=south> -460&&south< -280&&east> -80&&east<155?first:south>320&&south<480&&east>100&&east<390?tenth:south>720&&south<895&&east>338&&east<510?ninth:null
    if(clearing)return zoneDistance(clearing,east,south)
    if(east<0||east>330||south<620)return Infinity
    let gap=Infinity
    for(const sample of heel)gap=Math.min(gap,Math.sqrt((east-sample.east)**2+(south-sample.south)**2)-sample.radius)
    return gap
  }
  function zoneDistance(regions,east,south){
    let distance=Infinity
    for(const region of regions)distance=Math.min(distance,Math.hypot(east-region.east,south-region.south)-region.radius)
    return distance
  }
  for(const side of [-1,1]){
    const rails=points.map(point=>{
      const offset=side*((point.width??track.width)+Math.max(.04,5.52-railInset(point,side)))
      return [point.x+point.rx*offset,point.z+point.rz*offset]
    })
    for(const [index,[east,south]] of rails.entries()){
      const [end,bottom]=rails[(index+1)%rails.length],across=end-east,along=bottom-south
      const rail={east,south,across,along,inverse:1/Math.max(1e-8,across*across+along*along)}
      for(let column=Math.floor(Math.min(east,end)/32);column<=Math.floor(Math.max(east,end)/32);column++){
        for(let row=Math.floor(Math.min(south,bottom)/32);row<=Math.floor(Math.max(south,bottom)/32);row++){
          const cell=column*65536+row
          if(!cells.has(cell))cells.set(cell,[])
          cells.get(cell).push(rail)
        }
      }
    }
  }
  function clearance(east,south){
    let nearest=32**2
    const center=key(east,south)
    for(let column=-1;column<=1;column++)for(let row=-1;row<=1;row++){
      const rails=cells.get(center+column*65536+row)
      if(!rails)continue
      for(const rail of rails){
        const offset=east-rail.east,shift=south-rail.south
        const ratio=T.MathUtils.clamp((offset*rail.across+shift*rail.along)*rail.inverse,0,1)
        nearest=Math.min(nearest,(offset-rail.across*ratio)**2+(shift-rail.along*ratio)**2)
      }
    }
    return Math.min(Math.sqrt(nearest)-.46,serviceClearance(track.id,east,south),meadow(east,south))
  }
  if(heel.length||park)clearance.meadow=meadow
  if(track.id==='US9'){
    clearance.meadow=meadow
    clearance.reserveOaks=()=>{oakView=true}
    clearance.reserveGroves=()=>{
      aerialViews.push(aerialClearing(path,490,andrettiClearing),aerialClearing(path,790,paddockClearing),aerialClearing(path,1052,lakeClearing),
        aerialClearing(path,1280,fourthExitClearing),aerialClearing(path,1550,fifthClearing),aerialClearing(path,1770,southPerimeterClearing),
        aerialClearing(path,1950,sixthClearing),aerialClearing(path,1950,sixthServiceRoad),
        aerialClearing(path,2210,rahalClearing),aerialClearing(path,2210,rahalRidge),
        aerialClearing(path,2465,crestClearing),aerialClearing(path,2465,bowlClearing),
        aerialClearing(path,3288,eleventhClearing))
    }
    clearance.reserveTenth=()=>{tenthView=true}
  }
  if(park)clearance.reserve=reserve
  return clearance
}

export function parkDensity(station,side){
  const band=(start,end)=>T.MathUtils.smoothstep(station,start-64,start+32)*(1-T.MathUtils.smoothstep(station,end-32,end+64))
  const woods=.57*band(766,1530)+.72*band(1800,3290)+.38*band(3970,4480)+.49*band(4870,5200)
  const edge=.18*Math.sin(station*.041+side*1.6)+.11*Math.sin(station*.086-side*.72)
  return T.MathUtils.clamp(.22+woods+edge,.04,1)
}

export function crownRadius(geometry){
  if(geometry.userData.crownRadius!==undefined)return geometry.userData.crownRadius
  const vertices=geometry.attributes.position
  let radius=0
  for(let index=0;index<vertices.count;index++)radius=Math.max(radius,vertices.getX(index)**2+vertices.getZ(index)**2)
  return geometry.userData.crownRadius=Math.sqrt(radius)
}

export function* pineWhorls(levels,base,top){
  const random=generator(7837+levels*231)
  const phase=random()*tau
  for(let tier=0;tier<levels;tier++){
    const fraction=tier/(levels-1),heading=phase+tier*2.4
    const altitude=base+(top-base)*(fraction+.021*Math.sin(tier*2.81))
    const radius=(.19-.157*fraction**1.19)*(.9+random()*.18)
    const count=tier===levels-1?3:tier%2?5:4
    for(let index=0;index<count;index++){
      const angle=heading+tau*(index+random()*.28)/count
      const length=radius*(.81+random()*.32)
      const sag=.015*(1-fraction)**2+random()*.008
      const lift=.011+fraction**2*.033+random()*.013
      const level=altitude+(random()-.5)*.034
      const light=(.69+.68*fraction)*(.87+random()*.31)
      yield {angle,length,level,sag,lift,light,fraction}
    }
  }
}

function woodlandAtlas(){
  const random=generator(116513)
  const map=texture(2048,1024,ctx=>{
    function tile(index,paint){
      ctx.save();ctx.translate(index%4*512,index<4?0:512)
      ctx.beginPath();ctx.rect(5,5,502,502);ctx.clip();paint();ctx.restore()
    }
    function stroke(east,down,across,vertical,width,color){
      ctx.beginPath();ctx.moveTo(east,down);ctx.lineTo(east+across,down+vertical)
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
    }
    tile(0,()=>{
      ctx.fillStyle='#675d4e';ctx.fillRect(0,0,512,512)
      for(let flake=0;flake<5700;flake++){
        const east=random()*512,down=random()*512,lean=0.8*Math.sin(down*0.055+east*0.027)+random()-0.5
        const tint=Math.round(random()*48+47)
        stroke(east,down,lean*4,3+random()*28,1+random()*5,`hsl(${30+random()*18},11%,${tint*0.45}%)`)
      }
      for(let groove=0;groove<176;groove++){
        let east=random()*512,down=random()*533-28
        for(let segment=0;segment<13;segment++){
          const across=random()*7-3.5,depth=2+random()*9
          stroke(east,down,across,depth,1.5+random()*2,'#261f1cb3')
          stroke(east+2.6,down,across,depth,1.25,'#ecdcb975')
          east+=across;down+=depth
        }
      }
      for(let patch=0;patch<47;patch++){
        let east=random()*512,down=random()*512
        for(let spot=0;spot<71;spot++){
          east+=random()*5-2.5;down+=random()*6-3
          ctx.fillStyle=spot%3?'#b5b18c55':'#51533196';ctx.fillRect(east,down,1+random()*3,2)
        }
      }
    })
    for(const index of [1,2,3])tile(index,()=>{
      const fir=index===3
      const colors=Array.from({length:72},(_,value)=>{
        const ratio=value/72
        return fir?`rgb(${33+ratio*99},${57+ratio*109},${42+ratio*53})`:
          `rgb(${42+ratio*(index===1?146:122)},${65+ratio*132},${33+ratio*54})`
      })
      const sprays=[]
      for(let shoot=0;shoot<11;shoot++){
        const incline=(shoot-5)*0.173+random()*0.151-0.08
        const length=(379-189*Math.abs(incline))*(0.67+random()*0.33)
        let east=256,down=493
        for(let joint=0;joint<9;joint++){
          const angle=incline*(1-joint*0.043)+random()*0.34-0.17
          const across=Math.sin(angle)*length/9,depth=-Math.cos(angle)*length/9
          stroke(east,down,across,depth,5.5-joint*0.52,'#4a402d')
          east+=across;down+=depth
          if(joint<1)continue
          for(const sign of [-1,1]){
            const direction=angle+sign*(0.46+random()*0.81),reach=19+random()*32
            const lead=Math.sin(direction)*reach,rise=-Math.cos(direction)*reach
            stroke(east,down,lead,rise,1.6,'#4f5127')
            sprays.push({east:east+lead,down:down+rise,direction,light:random()*0.41+0.16-down*0.00085})
          }
        }
      }
      sprays.sort((first,second)=>second.down-first.down)
      for(const spray of sprays){
        for(let leaf=0;leaf<(fir?106:64);leaf++){
          const direction=spray.direction+random()*4.6-2.3,reach=Math.sqrt(random())*(fir?37:46)
          const across=Math.sin(direction)*reach,depth=-Math.cos(direction)*reach
          const east=spray.east+across,down=spray.down+depth
          const intensity=0.22+spray.light+random()*0.4+across*0.002-depth*0.0048
          const color=colors[Math.max(0,Math.min(71,Math.floor(intensity*72)))]
          if(fir)stroke(east,down,Math.sin(direction)*17,-Math.cos(direction)*19,1.7+random()*2.1,color)
          else{
            const length=4+random()*8
            ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(east,down,length,length*(0.33+random()*0.36),direction-Math.PI/2,0,tau);ctx.fill()
            if(leaf%8===1)stroke(east,down,Math.sin(direction)*length,-Math.cos(direction)*length,1,'#dce58170')
          }
        }
      }
      ctx.globalCompositeOperation='destination-in'
      for(const axis of [0,1]){
        const fade=ctx.createLinearGradient(0,0,512*axis,512*(1-axis))
        for(const [stop,color] of [[0,'#0000'],[0.083,'#000'],[0.917,'#000'],[1,'#0000']])fade.addColorStop(stop,color)
        ctx.fillStyle=fade;ctx.fillRect(0,0,512,512)
      }
    })
    for(const kind of [0,1,2,3])tile(4+kind,()=>{
      const fir=kind===2,bush=kind===3,lean=(random()-0.5)*0.068
      const center=down=>256+(495-down)*lean+Math.sin(down*0.023)*3
      for(let down=510;down>61;down-=7){
        const reach=down*0.025+1
        stroke(center(down),down,center(down-7)-center(down),-8,reach,'#473f35')
        stroke(center(down)+reach*0.31,down,center(down-7)-center(down),-8,reach*0.23,'#776956')
      }
      if(fir){
        const sprays=[]
        for(const {angle,length,level,sag,lift,fraction,light} of pineWhorls(8,.153,.881)){
          const projected=Math.sin(angle)*length*791
          const down=499-450*level,across=center(down),drop=sag*450
          const elbow=across+projected*.57
          stroke(across,down,projected*.57,drop,4-fraction*2,'#493c2b')
          stroke(elbow,down+drop,projected*.43,-lift*450,2.8-fraction*2,'#584931')
          for(const sign of [-1,1]){
            const direction=Math.sin(angle+sign*.49),rise=1.37-.79*fraction
            sprays.push({across:elbow,down:down+drop,heading:direction*rise,size:104-56*fraction,depth:Math.cos(angle),light})
          }
        }
        sprays.push({across:center(88),down:88,heading:0,size:76,depth:1,light:1.48})
        sprays.sort((first,second)=>first.depth-second.depth)
        for(const {across,down,heading,size,light} of sprays){
          ctx.save();ctx.translate(across,down);ctx.rotate(heading)
          ctx.globalAlpha=Math.min(1,.74+.21*light)
          ctx.drawImage(ctx.canvas,1536,0,512,512,-.62*size,-size,size*1.24,size)
          ctx.restore()
        }
      }else for(let tier=0;tier<62;tier++){
        const portion=tier/62,sign=tier%2?1:-1
        const down=(bush?499:kind===0?385:412)*(1-portion)+136*portion
        const width=Math.sin((0.27+portion*0.68)*Math.PI)*(bush?173:149)
        const horizontal=sign*(0.11+0.95*random())*width,rise=random()*71+15
        stroke(center(down),down,horizontal,-rise,1.5+3*(1-portion),'#514532')
        ctx.save();ctx.translate(center(down)+horizontal*0.74,down-rise*0.72)
        ctx.rotate(sign*(0.17+random()*1.02)*(1-portion**5))
        const height=110*(0.89+random()*0.51)*(1-0.26*portion)
        ctx.drawImage(ctx.canvas,(tier%2+1)*512,0,512,512,-height*0.59,-height,height*1.18,height)
        ctx.restore()
      }
      ctx.globalCompositeOperation='source-atop'
      const tint=ctx.createLinearGradient(0,13,0,510)
      tint.addColorStop(0,'#d9db8f18');tint.addColorStop(0.47,'#15272265');tint.addColorStop(1,'#0d191ac2')
      ctx.fillStyle=tint;ctx.fillRect(0,0,512,512)
    })
  })
  map.anisotropy=2
  return map
}

function specimen(kind,detail){
  let random=generator(3872+kind*6581)
  const fir=kind===2,bush=kind===3
  const positions=[],colors=[],normals=[],uv=[],indices=[]
  function vertex(point,normal,shade,tile,east,up){
    positions.push(...point);normals.push(...normal);colors.push(shade,shade,shade)
    const pad=tile===0?0.038:0.013
    uv.push((tile%4+pad+east*(1-2*pad))/4,((tile<4?1:0)+pad+up*(1-2*pad))/2)
    return positions.length/3-1
  }
  function stem(points,radii,sides){
    let tangent
    for(let row=0;row<points.length;row++){
      const axis=points[Math.min(points.length-1,row+1)].clone().sub(points[Math.max(0,row-1)]).normalize()
      if(!tangent)tangent=new T.Vector3(0,0,1).cross(axis).normalize()
      tangent.addScaledVector(axis,-axis.dot(tangent)).normalize()
      const center=points[row],ratio=row/(points.length-1)
      for(let side=0;side<=sides;side++){
        const normal=tangent.clone().applyAxisAngle(axis,side/sides*tau)
        const position=center.clone().addScaledVector(normal,radii[row]*(1+Math.sin(side/sides*6*tau)*0.089))
        const shade=(row===0?0.49:0.85+Math.sin(side*3.2)*0.114)*(0.82+0.27*ratio)
        const corner=vertex(position,normal,shade,0,side/sides,ratio)
        if(row&&side)indices.push(corner-sides-2,corner-sides-1,corner,corner-sides-2,corner,corner-1)
      }
    }
  }
  function branch(base,yaw,pitch,width,height,tile,light){
    const east=new T.Vector3(Math.cos(yaw),0,Math.sin(yaw)).multiplyScalar(width/2)
    const rise=new T.Vector3(-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),Math.cos(yaw)*Math.sin(pitch)).multiplyScalar(height)
    const tip=base.clone().add(rise),normal=rise.clone().normalize()
    normal.y=Math.max(0.6,normal.y);normal.normalize()
    const left=normal.clone().addScaledVector(east,-0.49/width).normalize(),right=normal.clone().addScaledVector(east,0.49/width).normalize()
    const baseShade=tile>=4?light*0.65:light*0.36
    const start=vertex(base.clone().sub(east),normal,baseShade,tile,0,0)
    vertex(base.clone().add(east),normal,baseShade,tile,1,0)
    if(tile<4){
      const middle=base.clone().lerp(tip,0.56).addScaledVector(east,random()*0.28-0.14)
      middle.y-=height*(0.07+random()*0.18)
      const midLight=light*(0.63+random()*0.15)
      vertex(middle.clone().sub(east).addScaledVector(rise,random()*0.12),left,midLight,tile,0,0.56)
      vertex(middle.clone().add(east).addScaledVector(rise,random()*0.12),right,midLight,tile,1,0.56)
      vertex(tip.clone().sub(east).addScaledVector(rise,random()*0.21-0.105),left,light,tile,0,1)
      vertex(tip.clone().add(east).addScaledVector(rise,random()*0.21-0.105),right,light,tile,1,1)
      indices.push(start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4,start+3,start+5,start+4)
    }else{
      vertex(tip.clone().add(east),right,light,tile,1,1)
      vertex(tip.clone().sub(east),left,light,tile,0,1)
      indices.push(start,start+1,start+2,start,start+2,start+3)
    }
  }
  if(kind>=4){
    const form=generator(6721*kind+43),phase=form()*tau
    const lean=(kind-5)*.063,base=new T.Vector3(lean*.4,.173,.019)
    stem([new T.Vector3(0,-.061,0),new T.Vector3(),new T.Vector3(.006,.084,.007),base],
      [.052,.043,.031,.028],detail?11:5)
    if(detail)for(let root=0;root<7;root++){
      const angle=root*tau/7+phase,end=new T.Vector3(Math.cos(angle)*.11,-.038,Math.sin(angle)*.11)
      stem([new T.Vector3(0,.08,0),end.clone().multiplyScalar(.54).setY(.016),end],[.022,.012,.003],5)
    }
    for(let limb=0;limb<11;limb++){
      const angle=phase+limb*2.4+form()*.44,outer=limb<7
      const direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const across=new T.Vector3(direction.z,0,-direction.x)
      const reach=outer?.295+form()*.09:.065+form()*.114
      const tip=direction.clone().multiplyScalar(reach).setY(outer?.46+form()*.2:.729+form()*.053)
      tip.x+=lean
      const elbow=base.clone().lerp(tip,.52).addScaledVector(across,form()*.12-.06)
      elbow.y+=outer?.081:-.056
      const bend=elbow.clone().lerp(tip,.62).addScaledVector(direction,.018)
      bend.y-=.064
      stem([base,elbow,bend,tip],[.017,.013,.008,.003],detail?6:3)
      for(const side of [-1,0,1]){
        const start=side===0?tip:bend.clone().lerp(tip,form()*.28)
        const fork=start.clone().addScaledVector(across,side*(.085+form()*.058))
        fork.y+=side===0?0:.039+form()*.061
        if(side&&detail)stem([start,fork],[.006,.002],4)
        const length=.201+form()*.057,light=.44+fork.y*1.06+form()*.18
        const heading=-angle+side*1.33,tilt=outer?.54:.31
        random=generator(345671*kind+limb*167+side*37)
        branch(fork,heading,tilt,length*1.31,length,1+limb%2,light)
        branch(fork,heading+1.8,.7,length*1.11,length*.87,2-limb%2,light*.88)
        if(detail){
          branch(fork,heading-1.8,1.4,length,length*.76,1+limb%2,light*.69)
          branch(start,heading+.79,1.73,length*.94,length*.72,2-limb%2,light*.56)
          branch(fork,heading+2.95,.22,length*.82,length*.88,1+limb%2,light*.95)
        }
      }
    }
  }else if(detail&&bush){
    const foot=new T.Vector3(0,-.23,0)
    for(let shoot=0;shoot<15;shoot++){
      const angle=shoot*2.39996+random()*.36,outer=shoot<10
      const reach=outer?.26+random()*.12:.075+random()*.12
      const direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const tip=direction.clone().multiplyScalar(reach).setY(outer?.18+random()*.18:.46+random()*.16)
      const elbow=foot.clone().lerp(tip,.57).addScaledVector(direction,.043)
      stem([foot,elbow,tip],[.025,.017,.006],3)
      for(const side of [-1,1]){
        const joint=elbow.clone().lerp(tip,random()*.82)
        const light=.84+joint.y*.97+random()*.19
        branch(joint,-angle+side*.84,outer?.55+random()*.4:.23,.45,.42+random()*.16,side<0?1:2,light)
      }
      branch(tip,-angle,.23,.42,.33+random()*.16,1+shoot%2,outer?1.2:1.44)
    }
  }else if(detail){
    const trunk=[],radii=[],lean=(fir?0.015:0.086)*(random()-0.5),phase=random()*tau
    const rise=fir?0.955:0.753
    const center=up=>new T.Vector3(lean*up+Math.sin(up*11)*0.006,up,(Math.sin(phase+up*8)-Math.sin(phase))*0.008)
    for(const up of [-0.06,0.002,0.047,0.15,0.29,0.42,0.55,0.67,rise]){
      trunk.push(center(up))
      radii.push((fir?0.015:0.018)*(1-up/rise*0.915)*(up<0.01?1.75:1))
    }
    stem(trunk,radii,10)
    function attachment(height){
      const index=trunk.findIndex(point=>point.y>=height)
      if(index<0)return trunk.at(-1).clone()
      const lower=trunk[index-1],upper=trunk[index]
      return lower.clone().lerp(upper,(height-lower.y)/(upper.y-lower.y))
    }
    for(let root=0;root<6;root++){
      const angle=root*tau/6+random()*0.54
      const tip=new T.Vector3(Math.sin(angle)*0.054,-0.019,Math.cos(angle)*0.054)
      stem([center(0.046),tip.clone().multiplyScalar(0.54).setY(0.008),tip],[0.013,0.009,0.003],4)
    }
    if(fir)for(const {angle,length,level,sag,lift,light,fraction} of pineWhorls(8,.153,.881)){
      const base=attachment(level),direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const elbow=base.clone().addScaledVector(direction,length*.57);elbow.y-=sag
      const tip=base.clone().addScaledVector(direction,length);tip.y+=lift-sag
      const girth=.0056*(1-.73*fraction)
      stem([base,elbow,tip],[girth,girth*.63,.00086],3)
      const plume=.153-.077*fraction
      for(const side of [-1,1]){
        const pitch=1.38-.74*fraction+random()*.23
        const joint=elbow.clone().lerp(tip,random()*.47)
        branch(joint,-angle+side*.56,pitch,plume*1.12,plume,3,light)
      }
      branch(base.lerp(elbow,.43),-angle,1.16-.79*fraction,plume*1.42,plume*1.32,3,light*.78)
    }
    const total=17
    if(!fir)for(let limb=0;limb<total;limb++){
      const ratio=limb/total,angle=limb*2.4+random()*0.54
      const base=attachment((kind===1?0.244:0.173)*(1-ratio)+rise*ratio)
      const width=.236*Math.sin((0.28+ratio*0.69)*Math.PI)*(0.69+random()*0.46)
      const direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const across=new T.Vector3(direction.z,0,-direction.x)
      const tip=base.clone().addScaledVector(direction,width);tip.y+=.107+random()*0.084
      const elbow=base.clone().lerp(tip,0.54).addScaledVector(across,random()*0.04-0.02)
      elbow.y+=random()*0.082-0.041
      const girth=.0098*(1-ratio*0.68)
      stem([base,elbow,tip],[girth,girth*0.67,0.001],4)
      const length=(.268-.081*ratio)*(0.89+0.31*random())
      const brightness=0.62+ratio*0.72+random()*0.27
      for(const sign of [-1,1]){
        const joint=elbow.clone().lerp(tip,random()*0.45)
        const fork=joint.clone().addScaledVector(across,sign*(0.041+random()*0.061));fork.y+=0.039+random()*0.057
        stem([joint,fork],[girth*0.46,0.0012],3)
        branch(joint,-angle+sign*0.92,0.47+random()*0.67,length*1.46,length,sign===1?1:2,brightness)
        branch(fork,-angle+sign*1.7,random()*0.68,length*0.97,length*0.79,sign===1?2:1,brightness*1.08)
      }
      branch(tip,-angle,0.54+random()*0.84,length*1.24,length,1+limb%2,brightness)
    }
    branch(center(rise),phase,0.06,fir?0.105:0.29,fir?0.093:0.257,fir?3:2,1.4)
  }else{
    for(const yaw of [0,Math.PI/2])branch(new T.Vector3(0,bush?-0.24:-0.046,0),yaw,0,fir?0.54:bush?1.36:0.88,bush?1.26:1.06,kind+4,1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices);geometry.computeBoundingSphere()
  return geometry
}

export function woodland(track,wall,piece,clear){
  const lit=new T.MeshLambertMaterial({alphaTest:0.34,vertexColors:true,side:T.DoubleSide})
  lit.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      if(vMapUv.x>0.25) normal*=faceDirection;`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      if(vMapUv.x>0.25) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.075,0.105,0.155);`)
  }
  const flat=new T.MeshBasicMaterial({alphaTest:0.39,vertexColors:true,side:T.DoubleSide})
  const samples=new Map()
  function model(kind){
    if(samples.has(kind))return samples.get(kind)
    if(!samples.size){
      atlas??=woodlandAtlas()
      atlasUsers++
      lit.map=flat.map=atlas
    }
    const sample=specimen(kind,false)
    sample.userData.woodland=true
    sample.userData.drawDistance=kind===3?194:758
    sample.userData.near=specimen(kind,true)
    if(kind>=4){
      sample.userData.detailDistance=178
      sample.userData.exitMargin=24
      sample.userData.canopyShade=true
    }
    if(track.id==='US5'||track.id==='US9'||monza||track.id==='BE'){
      sample.userData.crownRadius=Math.max(crownRadius(sample),crownRadius(sample.userData.near))
    }
    samples.set(kind,sample)
    return sample
  }
  const forestRandom=generator(27449+track.index*311)
  const monza=track.id==='IT',alpine=track.region==='hill',coast=track.region==='coast'
  const firRate=alpine?0.76:monza?0.068:coast?0.29:0.172
  const mappedOaks=[]
  function plant(point,side,dist,specimen,density=.65){
    const edge=side*dist,margin=dist-wall
    if(!clear(point,edge,wall+4.4))return
    const random=specimen?generator(specimen.offset<0?specimen.station*1000+Math.round(-specimen.offset*10):specimen.station):forestRandom
    const kind=specimen?.kind??(random()<firRate?2:random()<0.45?1:0)
    const height=specimen?.height??((monza?9.2+4.6*density+Math.min(3,margin*.07):alpine?11.9:7.8)+random()*(alpine?11.6:8.9))
    const yaw=random()*tau,span=specimen?.diameter?specimen.diameter/(2*model(kind).userData.crownRadius):height*(specimen?.spread??(kind===1?0.69:0.88)*(0.88+random()*0.34))
    const shade=new T.Color().setRGB(0.52+0.43*random(),0.68+0.31*random(),0.82+0.53*random())
    if(kind>=4){
      shade.setRGB(.91,.81,.69)
      if(specimen.station>2600||specimen.diameter)shade.multiplyScalar(.65+.32*random())
    }
    const inset=railInset(point,side),width=point.width??track.width
    if(margin+inset<.5)return
    const lateral=side*(width+5.52-inset),outer=side*(width+44-track.width)
    const innerHeight=roadHeight(point,lateral,wall)-.069,outerHeight=roadHeight(point,outer,wall)-3.82
    const descent=T.MathUtils.lerp(innerHeight,outerHeight,(margin+inset)/(44-wall+inset))-roadHeight(point,side*(width+dist-track.width),wall)
    let masked=false
    if(track.id==='US9'){
      const east=point.x+point.rx*side*(width+dist-track.width),south=point.z+point.rz*side*(width+dist-track.width)
      if(kind>=4&&(specimen.station>2600||specimen.diameter))mappedOaks.push({east,south,radius:specimen.diameter?specimen.diameter*.5:.46*span})
      else if(!specimen&&south>45&&south<560&&east> -810&&east< -364){
        masked=mappedOaks.some(oak=>(oak.east-east)**2+(oak.south-south)**2<(oak.radius+.27*span)**2)
      }
    }
    if(!masked)piece(model(kind),flat,point,edge,descent,0,span,height,span,shade,yaw,0,0,margin<17)
    if(!specimen&&margin<20&&random()<(monza?.23+.62*density:.52)){
      const width=2.2+random()*4.72,up=1.14+random()*2.36
      const offset=random()*3-1.5
      if(!masked)piece(model(3),flat,point,edge-side*1.72,descent+0.13,offset,width,up,width,shade,yaw+0.63)
    }
  }
  let disposed=false
  function dispose(){
    if(disposed)return
    disposed=true
    lit.dispose();flat.dispose()
    for(const sample of samples.values()){sample.userData.near?.dispose();sample.dispose()}
    if(samples.size&&--atlasUsers===0){atlas.dispose();atlas=undefined}
    samples.clear()
  }
  return {plant,lit,flat,dispose}
}
