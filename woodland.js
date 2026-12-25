import * as T from 'three'
import {texture} from './models.js'
import {generator,prepareTexture} from './materials.js'
import {glenTurnIn,railInset,roadHeight} from './surface.js'
import {serviceClearance,toeMeadow} from './terrain.js'
import {outerLoopCamp} from './waterfront.js'
import {plantMatrix,plantTemplate,canopyFlex,canopyFlexGLSL} from './terrain-plants.js'
import {offsetView} from './venue-visibility.js'
import {groveClimate,landmarkGrowth,mistwoodCover,standMixture,treeForm} from './terrain-ecology.js'
export {plantMatrix}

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
  const first=Math.round(start/path.step),last=Math.round(end/path.step)
  return crowns.map(([column,row,pixels],index)=>{
    const [east,south]=project(column,row)
    let nearest=Infinity,closest=first
    for(let sample=first;sample<=last;sample++){
      const section=path.get(sample),across=east-section.x,along=south-section.z
      const distance=across*across+along*along
      if(distance>=nearest)continue
      nearest=distance;closest=sample
    }
    const section=path.get(closest),station=Math.round(closest*path.step)
    const offset=(east-section.x)*section.rx+(south-section.z)*section.rz
    const point={...section,x:east-offset*section.rx,z:south-offset*section.rz}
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
  let inside=false,nearest=Infinity
  for(let index=0;index<boundary.length;index++){
    const [start,top]=boundary[index],[end,bottom]=boundary[(index+1)%boundary.length]
    const across=end-start,along=bottom-top
    if((top>south)!==(bottom>south)&&east<start+(south-top)*across/along)inside=!inside
    const ratio=T.MathUtils.clamp(((east-start)*across+(south-top)*along)/(across**2+along**2),0,1)
    nearest=Math.min(nearest,(east-start-ratio*across)**2+(south-top-ratio*along)**2)
  }
  const distance=Math.sqrt(nearest)
  return inside?-distance:distance
}
// The standalone build minifies module bindings. Pass only the painter and
// its explicit arguments to the worker, keeping Three.js on the main thread.
export function plantAtlas(width,height,paint,options,maxHelpers=0){
  let map,job,users=0
  function create(draw){
    map=texture(width,height,draw)
    map.anisotropy=2
  }
  function warm(background){
    if(map)return true
    if(typeof Worker!=='function'||typeof OffscreenCanvas!=='function')return false
    if(!job){
      const script=`self.onmessage=({data:{options,channels,port}})=>{
        const draw=${paint.toString()}
        const generator=${generator.toString()}
        if(port){
          port.onmessage=({data})=>{
            const tile=draw(null,generator,null,null,data)
            const bitmap=tile.transferToImageBitmap()
            port.postMessage(bitmap,[bitmap])
            port.close()
          }
          return
        }
        const canvas=new OffscreenCanvas(${width},${height})
        Promise.resolve(draw(canvas.getContext('2d'),generator,options,channels)).then(()=>{
          const bitmap=canvas.transferToImageBitmap()
          self.postMessage({bitmap},[bitmap])
        }).catch(()=>self.postMessage(null))
      }`
      const pending=prepareTexture(script,options?.(),({bitmap})=>{
        if(map||bitmap.width!==width||bitmap.height!==height)return false
        create(ctx=>ctx.drawImage(bitmap,0,0))
        return true
      },background,background?0:maxHelpers)
      if(!pending)return false
      job=pending
      pending.promise.then(()=>{if(job===pending)job=null})
    }
    if(!background)job.prioritize()
    return job.promise
  }
  function acquire(){
    job?.cancel()
    job=null
    if(!map)create(ctx=>paint(ctx,generator,options?.()))
    users++
    return map
  }
  function release(){
    if(--users)return
    map.dispose()
    map.image.width=0
    map=undefined
  }
  return {warm,acquire,release}
}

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
  // The same segment can cross several cells. Store its coordinates only once.
  const segments=new Float64Array(points.length*2*5)
  let cursor=0
  for(const side of points.length?[-1,1]:[]){
    const first=points[0]
    const start=side*((first.width??track.width)+Math.max(.04,5.52-railInset(first,side)))
    let east=first.x+first.rx*start,south=first.z+first.rz*start
    for(let index=1;index<=points.length;index++){
      const point=points[index%points.length]
      const offset=side*((point.width??track.width)+Math.max(.04,5.52-railInset(point,side)))
      const end=point.x+point.rx*offset,bottom=point.z+point.rz*offset
      const across=end-east,along=bottom-south
      segments[cursor]=east;segments[cursor+1]=south
      segments[cursor+2]=across;segments[cursor+3]=along
      segments[cursor+4]=1/Math.max(1e-8,across*across+along*along)
      for(let column=Math.floor(Math.min(east,end)/32);column<=Math.floor(Math.max(east,end)/32);column++){
        for(let row=Math.floor(Math.min(south,bottom)/32);row<=Math.floor(Math.max(south,bottom)/32);row++){
          const cell=column*65536+row
          if(!cells.has(cell))cells.set(cell,[])
          cells.get(cell).push(cursor)
        }
      }
      east=end;south=bottom;cursor+=5
    }
  }
  for(const [id,offsets] of cells)cells.set(id,new Uint32Array(offsets))
  function clearance(east,south){
    let nearest=32**2
    const center=key(east,south)
    for(let column=-1;column<=1;column++)for(let row=-1;row<=1;row++){
      const rails=cells.get(center+column*65536+row)
      if(!rails)continue
      for(let index=0;index<rails.length;index++){
        const start=rails[index]
        const offset=east-segments[start],shift=south-segments[start+1]
        const across=segments[start+2],along=segments[start+3]
        const ratio=T.MathUtils.clamp((offset*across+shift*along)*segments[start+4],0,1)
        nearest=Math.min(nearest,(offset-across*ratio)**2+(shift-along*ratio)**2)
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
    const altitude=base+(top-base)*(fraction+.036*Math.sin(Math.PI*fraction)+.019*Math.sin(tier*2.81))
    const radius=(.197-.153*fraction**1.42)*(.86+random()*.26)
    const count=tier===levels-1?3:tier%2?5:4
    for(let index=0;index<count;index++){
      const angle=heading+tau*(index+random()*.28)/count
      const length=radius*(.81+random()*.32)
      const sag=.021*(1-fraction)**2+random()*.013
      const lift=.011+fraction**2*.033+random()*.013
      const level=altitude+(random()-.5)*(.108-.055*fraction)
      const light=(.73+.55*fraction)*(.87+random()*.31)
      yield {angle,length,level,sag,lift,light,fraction}
    }
  }
}

const broadleafLimbs=17
// Give the spreading and upright crowns different scaffold heights and
// outlines. The same scaffold feeds the full geometry and all atlas views.
const limbLevel=(kind,ratio)=>kind===1?.245+.508*ratio:.159+.54*ratio
const limbReach=(kind,ratio,seed,phase)=>{
  const profile=kind===1?.198*Math.sin((.22+ratio*.74)*Math.PI):.264*Math.sin((.26+ratio*.56)*Math.PI)
  return profile*(.73+seed*.34+.085*Math.cos(phase))
}
const limbRise=(kind,ratio,seed,phase)=>.074+seed*.125+(kind===1?.09*(1-ratio):-.036*ratio)+.043*Math.sin(phase)

function crownFrame(kind){
  return {width:kind===2?.54:kind===3?1.36:.88,height:kind===3?1.38:1.16,base:kind===3?-.24:-.064}
}

let projections
function projectedBranches(){
  // The worker pool receives the same immutable stems on every circuit.
  // A signed tile identifies the two halves of a folded spray. For bark
  // the final vector stores the two radii instead of a cross-section.
  return projections??=[0,1,2,3].map(kind=>{
    const branches=[]
    specimen(kind,true,branches)
    return {...crownFrame(kind),branches:new Float32Array(branches)}
  })
}

function paintWoodland(ctx,generator,frames,channels=[],singleTile){
  const tau=2*Math.PI
  // Starting states of the original continuous stream for bark, the two
  // broadleaf sprays and the fir. Tile order is independent of core count.
  const seeds=[116513,104061116,945255679,2127182731]
  function projectCrown(sprays,{width,height,base,branches}){
    const stride=10,order=new Uint16Array(branches.length/stride)
    const depth=new Float32Array(order.length)
    const sx=244/width,sy=244/height
    for(let index=0;index<order.length;index++)order[index]=index
    for(let view=0;view<4;view++){
      const angle=view*tau/8,cos=Math.cos(angle),sin=Math.sin(angle)
      const across=at=>(branches[at]*cos-branches[at+2]*sin)*sx
      ctx.save();ctx.translate(view%2*256,view<2?0:256)
      ctx.beginPath();ctx.rect(6,6,244,244);ctx.clip()
      for(let i=0,at=0;i<order.length;i++,at+=stride){
        depth[i]=(branches[at]+branches[at+3])*sin+(branches[at+2]+branches[at+5])*cos
      }
      order.sort((a,b)=>depth[a]-depth[b])
      // Paint through three depth planes. A twig hidden behind the heart of
      // the tree receives less sky than its counterpart on the outer rim.
      // Composite only on existing pixels, keeping the gaps and mip alpha.
      const shelter=ctx.createRadialGradient(128,130,16,128,130,116)
      shelter.addColorStop(0,'#142c283a');shelter.addColorStop(.55,'#16302725');shelter.addColorStop(1,'#24352e00')
      let plane=-.21
      for(const index of order){
        const at=index*stride,tile=Math.abs(branches[at+9]),upper=branches[at+9]<0
        const x=128+across(at),y=250-(branches[at+1]-base)*sy
        const toX=128+across(at+3),toY=250-(branches[at+4]-base)*sy
        while(plane<.38&&depth[index]>plane*width){
          ctx.globalCompositeOperation='source-atop'
          ctx.fillStyle=shelter;ctx.fillRect(6,6,244,244)
          ctx.globalCompositeOperation='source-over'
          plane+=.27
        }
        if(!tile){
          const dx=toX-x,dy=toY-y,length=Math.hypot(dx,dy)
          if(length<.001)continue
          const nx=dy/length,ny=-dx/length
          const startWidth=Math.max(.61,branches[at+6]*sx),tipWidth=Math.max(.5,branches[at+7]*sx)
          ctx.beginPath()
          ctx.moveTo(x+nx*startWidth,y+ny*startWidth)
          ctx.lineTo(x-nx*startWidth,y-ny*startWidth)
          ctx.lineTo(toX-nx*tipWidth,toY-ny*tipWidth)
          ctx.lineTo(toX+nx*tipWidth,toY+ny*tipWidth)
          ctx.fillStyle='#665746';ctx.fill()
        }else{
          const side=across(at+6),roll=-branches[at+7]*sy
          ctx.save();ctx.translate(x,y)
          ctx.transform(side,roll,x-toX,y-toY,0,0)
          // Both strips meet at the same bent spine as the lit mesh (v = .56).
          const split=249*.44
          // Overlap the fold by a source texel so bilinear filtering cannot
          // open a transparent seam when the projection is minified.
          const rows=upper?split:249-split
          const overlap=1/rows
          ctx.drawImage(sprays,(tile-1)*256+3.5,upper?3.5:2.5+split,249,rows+1,
            -1,upper?-1:-1-overlap,2,1+overlap)
          ctx.restore()
        }
      }
      ctx.globalCompositeOperation='source-atop'
      const tint=ctx.createLinearGradient(0,6,0,250)
      tint.addColorStop(0,'#a9bc701e');tint.addColorStop(.49,'#3247350d');tint.addColorStop(1,'#1d242d57')
      ctx.fillStyle=tint;ctx.fillRect(0,0,256,256);ctx.restore()
    }
  }

  function tile(index,paint){
    ctx.save();ctx.translate(index%4*512,index<4?0:512)
    ctx.beginPath();ctx.rect(5,5,502,502);ctx.clip();paint();ctx.restore()
  }
  function brush(context){
    return (east,down,across,vertical,width,color)=>{
      context.beginPath();context.moveTo(east,down);context.lineTo(east+across,down+vertical)
      context.lineWidth=width;context.strokeStyle=color;context.stroke()
    }
  }
  function barkTile(){
    const stroke=brush(ctx)
    const random=generator(seeds[0])
    ctx.fillStyle='#675d4e';ctx.fillRect(0,0,512,512)
    const bark=Array.from({length:49},(_,tone)=>Array.from({length:10},(_,hue)=>
      `hsl(${30+2*hue},11%,${(47+tone)*.45}%)`))
    for(let flake=0;flake<5700;flake++){
      const east=random()*512,down=random()*512,lean=0.8*Math.sin(down*0.055+east*0.027)+random()-0.5
      const tint=bark[Math.round(random()*48)]
      stroke(east,down,lean*4,3+random()*28,1+random()*5,tint[Math.round(random()*9)])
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
  }
  // Draw in tile-local coordinates on every path to keep subpixel coverage
  // independent of which worker draws each spray.
  function sprayTile(index){
    const sheet=typeof OffscreenCanvas==='function'?new OffscreenCanvas(512,512):document.createElement('canvas')
    if(sheet.width!==512||sheet.height!==512)sheet.width=sheet.height=512
    const ctx=sheet.getContext('2d',{willReadFrequently:true})
    ctx.beginPath();ctx.rect(5,5,502,502);ctx.clip()
    const stroke=brush(ctx)
    const random=generator(seeds[index])
    const fir=index===3
    const colors=Array.from({length:72},(_,value)=>{
      const ratio=value/72
      return fir?`rgb(${49+ratio*89},${80+ratio*92},${52+ratio*45})`:
        `rgb(${57+ratio*(index===1?118:102)},${84+ratio*108},${43+ratio*50})`
    })
    const sprays=[]
    for(let shoot=0;shoot<11;shoot++){
      const incline=(shoot-5)*0.173+random()*0.151-0.08
      const length=(379-189*Math.abs(incline))*(0.67+random()*0.33)*(fir?1:.97+.11*Math.sin(shoot*2.4+index*3))
      let east=256,down=505
      for(let joint=0;joint<9;joint++){
        const angle=incline*(1-joint*0.043)+random()*0.34-0.17
        const across=Math.sin(angle)*length/9,depth=-Math.cos(angle)*length/9
        stroke(east,down,across,depth,6.4-joint*.54,'#5e5238')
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
      const size=fir?37:41+12*Math.sin(spray.east*.093+spray.down*.047)
      for(let shoot=-2;shoot<=2;shoot++){
        const heading=spray.direction+shoot*.92
        stroke(spray.east,spray.down,Math.sin(heading)*size*.85,-Math.cos(heading)*size*.85,1.6,fir?'#405935':'#64713d')
      }
      for(let leaf=0;leaf<(fir?106:36);leaf++){
        const shoot=spray.direction+(leaf%5-2)*.92,jitter=random()-.5
        const fraction=fir?(Math.floor(leaf/5)+random())/(leaf%5?21:22):Math.sqrt(random())
        const reach=fraction*size*(fir?.85:1)
        const direction=shoot+(fir?(leaf%2?1:-1)*(.96-.51*fraction)+jitter*.56:jitter*.71)
        const dx=Math.sin(direction),dy=-Math.cos(direction)
        const across=(fir?Math.sin(shoot):dx)*reach,depth=(fir?-Math.cos(shoot):dy)*reach
        const east=spray.east+across,down=spray.down+depth
        const intensity=.26+spray.light+random()*.39+across*.002-depth*.0048+(fir?.17*fraction-.1:0)
        const color=colors[Math.max(0,Math.min(71,Math.floor(intensity*72)))]
        if(fir){
          // Alternate needles along the five shoots. New growth hugs the
          // leader while the older pairs spread further apart at the base.
          const width=(1.9+random()*2.1)*(1-.54*fraction*fraction)
          const length=18.5+3.5*jitter-3*fraction
          stroke(east,down,dx*length,dy*length,width,color)
        }else{
          const length=3.5+random()*6.8,span=length*(.33+random()*.36)
          ctx.fillStyle=color;ctx.beginPath()
          if(leaf%4===1){
            // A pointed outer leaf with a darker folded half. Both the lit
            // geometry and camera-facing projections read this same tile.
            const baseX=east-dx*length,baseY=down-dy*length
            const tipX=east+dx*length,tipY=down+dy*length
            const offsetX=dy*span*1.8,offsetY=-dx*span*1.8
            ctx.moveTo(baseX,baseY)
            ctx.quadraticCurveTo(east+offsetX,down+offsetY,tipX,tipY)
            ctx.quadraticCurveTo(east-offsetX,down-offsetY,baseX,baseY);ctx.fill()
            ctx.fillStyle='#22322552';ctx.beginPath();ctx.moveTo(baseX,baseY)
            ctx.quadraticCurveTo(east+offsetX,down+offsetY,tipX,tipY);ctx.fill()
            if(leaf%8===1)stroke(baseX,baseY,dx*length*1.75,dy*length*1.75,.84,'#dce58180')
          }else{
            ctx.ellipse(east,down,length,span,direction-Math.PI/2,0,tau);ctx.fill()
          }
        }
      }
    }
    ctx.globalCompositeOperation='destination-in'
    for(const axis of [0,1]){
      const fade=ctx.createLinearGradient(0,0,512*axis,512*(1-axis))
      // Preserve the woody base at the bottom of a spray. A fade on this
      // edge leaves a visible air gap where the spray joins its branch.
      fade.addColorStop(0,'#0000');fade.addColorStop(.083,'#000')
      if(axis){fade.addColorStop(.917,'#000');fade.addColorStop(1,'#0000')}
      ctx.fillStyle=fade;ctx.fillRect(0,0,512,512)
    }
    return sheet
  }
  if(singleTile)return sprayTile(singleTile)
  // A fir needs one tile. The other species need both broadleaf tiles. Start
  // projecting each group as soon as its own source is ready while the other
  // helpers are still painting. The two groups write disjoint atlas regions.
  let broadleaves=0
  function receive(index,sheet){
    ctx.drawImage(sheet,index*512,0)
    if(sheet.close)sheet.close()
    else sheet.width=0
    const fir=index===3
    if(!fir&&++broadleaves<2)return
    // Prefilter once before reducing thousands of tilted sprays to a few
    // dozen pixels. Retain the full 512 px source for near geometry.
    const sprays=typeof document==='undefined'?new OffscreenCanvas(768,256):document.createElement('canvas')
    sprays.width=768;sprays.height=256
    const start=fir?1024:0,width=fir?512:1024
    sprays.getContext('2d').drawImage(ctx.canvas,512+start,0,width,512,start/2,0,width/2,256)
    for(const kind of fir?[2]:[0,1,3])tile(4+kind,()=>projectCrown(sprays,frames[kind]))
    sprays.width=0
  }
  // Give the costliest needle layer to the first available helper.
  const pending=channels.map((port,helper)=>new Promise((resolve,reject)=>{
    const index=3-helper
    port.onmessageerror=reject
    port.onmessage=({data})=>{
      port.close()
      self.postMessage({releaseHelper:helper})
      receive(index,data)
      resolve()
    }
    port.postMessage(index)
  }))
  tile(0,barkTile)
  for(let index=1;index<=3-channels.length;index++)receive(index,sprayTile(index))
  if(pending.length)return Promise.all(pending)
}

const woodlandAtlas=plantAtlas(2048,1024,paintWoodland,projectedBranches,3)
export const prewarmWoodland=woodlandAtlas.warm

// The finite set of tree forms is independent of circuit and weather. Share
// neither scene data nor GPU bindings between two simultaneously loaded laps.
const treeTemplates=[]
function sceneTree(kind,detail){
  const slot=kind*2+Number(detail)
  if(!treeTemplates[slot]){
    const model=specimen(kind,detail),middle=model.userData.grove
    treeTemplates[slot]=plantTemplate(middle?[model,middle]:[model])
    return model
  }
  const [model,middle]=treeTemplates[slot]()
  if(middle)model.userData.grove=middle
  return model
}

function specimen(kind,detail,branches){
  let random=generator(3872+kind*6581)
  const fir=kind===2,bush=kind===3
  const positions=[],colors=[],normals=[],uv=[],indices=[]
  // Reuse the full tree's vertices through the transition to the projected
  // atlas. Branch endpoints, needle sprays, their tints and the fading card
  // remain registered even when the thinner wood falls below a pixel.
  const middle=detail&&kind<4&&!branches?[]:null
  // Share one vertex slot between the projection flag and the offset to
  // the coarser mesh. Retained vertices have a zero offset in both LODs.
  const projection=detail&&!branches?[]:null
  function collapse(index,from,to,ratio){
    for(let axis=0;axis<3;axis++){
      const a=positions[from*3+axis],b=positions[to*3+axis]
      projection[index*4+1+axis]=a+(b-a)*ratio-positions[index*3+axis]
    }
  }
  function vertex(point,normal,shade,tile,east,up){
    positions.push(...point);normals.push(...normal)
    if(projection)projection.push(kind<4?1:0,0,0,0)
    // The heart of each crown sees less of the sky than its outer sprays.
    // Apply this to the shared folded vertices so reducing the index count
    // on approach cannot change the hue of a branch. Bark is left alone.
    if(tile>0&&tile<4){
      const reach=fir?4.5:bush?1.7:kind>=4?1.9:3.15
      const gap=Math.hypot(point.x,point.z)*reach+point.y*(fir?.78:.67)
      const shadeDepth=1-T.MathUtils.smoothstep(gap,.24,1.12)
      colors.push(shade*(1-.28*shadeDepth),shade*(1-.19*shadeDepth),shade*(1-.07*shadeDepth))
    }else colors.push(shade,shade,shade)
    const pad=tile===0?0.038:0.013
    uv.push((tile%4+pad+east*(1-2*pad))/4,((tile<4?1:0)+pad+up*(1-2*pad))/2)
    return positions.length/3-1
  }
  function stem(points,radii,sides,mid=true){
    if(branches){
      for(let row=1;row<points.length;row++){
        const start=points[row-1],end=points[row]
        branches.push(start.x,start.y,start.z,end.x,end.y,end.z,radii[row-1],radii[row],0,0)
      }
      return
    }
    const first=positions.length/3,stride=sides+1,last=(points.length-1)*stride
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
        if(middle&&mid&&row&&side){
          // Five radial segments keep the trunk round. For a twig only
          // join its two end rings, leaving its tip at the original point.
          if(sides===10){
            const start=corner-sides-1
            if(side%2===0)middle.push(start-2,start,corner,start-2,corner,corner-2)
          }else if(row===points.length-1){
            const start=corner-row*(sides+1)
            middle.push(start-1,start,corner,start-1,corner,corner-1)
          }
        }
      }
    }
    if(!middle)return
    // Match the surviving rings before the CPU changes the index buffer.
    // Fine roots and secondary twigs close into a line at their attachment.
    for(let row=0;row<points.length;row++)for(let side=0;side<stride;side++){
      const i=first+row*stride+side
      if(!mid)collapse(i,i-side,i-side,0)
      else if(sides===10){
        if(side%2)collapse(i,i-1,i+1,.5)
      }else if(row&&row<points.length-1)collapse(i,first+side,first+last+side,row/(points.length-1))
    }
  }
  function branch(base,yaw,pitch,width,height,tile,light){
    const east=new T.Vector3(Math.cos(yaw),0,Math.sin(yaw)).multiplyScalar(width/2)
    const rise=new T.Vector3(-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),Math.cos(yaw)*Math.sin(pitch)).multiplyScalar(height)
    const grove=kind<2&&tile<4
    if(grove){
      const roll=Math.sin(yaw*3.2+base.y*19)
      east.y=height*roll*.16
      rise.y+=height*(.14*Math.sin(yaw*2.4+base.y*39)+.16*Math.sin(pitch)**3)
    }else if(fir&&tile===3){
      east.y=height*.16*Math.sin(yaw*3.34+base.y*41)
      rise.y+=height*.12*Math.sin(yaw+base.y*29)
    }
    const tip=base.clone().add(rise)
    let fold,midLight,midLeft,midRight,tipLeft,tipRight
    if(tile<4&&(detail||kind>=4)){
      fold=base.clone().lerp(tip,0.56).addScaledVector(east,random()*0.28-0.14)
      fold.y+=height*((grove?.13:-.07)-random()*.18)
      midLight=light*(.72+random()*.13)
      midLeft=random()*.12;midRight=random()*.12
      tipLeft=random()*.21-.105;tipRight=random()*.21-.105
      if(branches){
        fold.addScaledVector(rise,(midLeft+midRight)/2)
        tip.addScaledVector(rise,(tipLeft+tipRight)/2)
        branches.push(base.x,base.y,base.z,fold.x,fold.y,fold.z,east.x,east.y,east.z,tile,
          fold.x,fold.y,fold.z,tip.x,tip.y,tip.z,east.x,east.y,east.z,-tile)
        return
      }
    }
    const normal=rise.clone().normalize()
    normal.y=Math.max(0.6,normal.y);normal.normalize()
    const left=normal.clone().addScaledVector(east,-0.49/width).normalize(),right=normal.clone().addScaledVector(east,0.49/width).normalize()
    const baseShade=tile>=4?light*.73:light*.59
    const start=vertex(base.clone().sub(east),normal,baseShade,tile,0,0)
    vertex(base.clone().add(east),normal,baseShade,tile,1,0)
    if(tile<4&&detail){
      vertex(fold.clone().sub(east).addScaledVector(rise,midLeft),left,midLight,tile,0,0.56)
      vertex(fold.clone().add(east).addScaledVector(rise,midRight),right,midLight,tile,1,0.56)
      vertex(tip.clone().sub(east).addScaledVector(rise,tipLeft),left,light,tile,0,1)
      vertex(tip.clone().add(east).addScaledVector(rise,tipRight),right,light,tile,1,1)
      indices.push(start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4,start+3,start+5,start+4)
      if(middle){
        collapse(start+2,start,start+4,.56)
        collapse(start+3,start+1,start+5,.56)
        middle.push(start,start+1,start+4,start+1,start+5,start+4)
      }
    }else{
      // A simplified oak spray skips the middle fold but retains both
      // bent endpoints and advances the same per-branch random stream.
      vertex(tip.clone().add(east).addScaledVector(rise,tipRight??0),right,light,tile,1,1)
      vertex(tip.clone().sub(east).addScaledVector(rise,tipLeft??0),left,light,tile,0,1)
      indices.push(start,start+1,start+2,start,start+2,start+3)
      if(middle)middle.push(start,start+1,start+2,start,start+2,start+3)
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
        // Keep the low trailing spray in both levels so the silhouette stays
        // continuous below the crown. The overlapping top spray is near-only.
        branch(fork,heading-1.8,1.4,length,length*.76,1+limb%2,light*.69)
        branch(start,heading+.79,1.73,length*.94,length*.72,2-limb%2,light*.56)
        if(detail)branch(fork,heading+2.95,.22,length*.82,length*.88,1+limb%2,light*.95)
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
    for(const up of [-.06,.002,.027,.15,.29,.42,.55,.67,rise]){
      trunk.push(center(up))
      radii.push((fir?.015:.018)*(1-up/rise*.915)*(up<.01?1.43:1))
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
      const length=.049+.019*Math.sin(angle*3.7+phase)
      const tip=new T.Vector3(Math.sin(angle)*length,-.014,Math.cos(angle)*length)
      const foot=tip.clone().multiplyScalar(.53).setY(.005+.003*Math.sin(angle*2))
      stem([center(.028+.015*Math.cos(phase+angle)),foot,tip],[.011,.007,.002],4,false)
    }
    if(fir)for(const {angle,length,level,sag,lift,light,fraction} of pineWhorls(8,.153,.881)){
      const base=attachment(level),direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const elbow=base.clone().addScaledVector(direction,length*.57);elbow.y-=sag
      const tip=base.clone().addScaledVector(direction,length);tip.y+=lift-sag
      const girth=.0056*(1-.73*fraction)
      stem([base,elbow,tip],[girth,girth*.63,.00086],3)
      const plume=(.153-.077*fraction)*(1+.135*Math.sin(angle*3.6+level*35))
      for(const side of [-1,1]){
        const pitch=1.38-.74*fraction+random()*.23+.14*Math.sin(angle*2.8+level*17)
        const joint=elbow.clone().lerp(tip,random()*.47)
        branch(joint,-angle+side*.56,pitch,plume*1.12,plume,3,light)
      }
      branch(base.lerp(elbow,.43),-angle,1.16-.79*fraction,plume*1.42,plume*1.32,3,light*.78)
    }
    if(!fir)for(let limb=0;limb<broadleafLimbs;limb++){
      const ratio=limb/broadleafLimbs,angle=limb*2.4+random()*.54
      const base=attachment(limbLevel(kind,ratio))
      const width=limbReach(kind,ratio,random(),phase+angle)
      const direction=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
      const across=new T.Vector3(direction.z,0,-direction.x)
      const tip=base.clone().addScaledVector(direction,width)
      tip.y+=limbRise(kind,ratio,random(),phase+angle)
      const elbow=base.clone().lerp(tip,0.54).addScaledVector(across,random()*0.04-0.02)
      elbow.y+=random()*0.082-0.041
      const girth=.0098*(1-ratio*0.68)
      stem([base,elbow,tip],[girth,girth*0.67,0.001],4)
      const length=(.268-.081*ratio)*(.89+.31*random())
      const brightness=.73+ratio*.52+random()*.28+.09*Math.sin(angle+phase)
      for(const sign of [-1,1]){
        const joint=elbow.clone().lerp(tip,random()*0.45)
        const fork=joint.clone().addScaledVector(across,sign*(0.041+random()*0.061));fork.y+=0.039+random()*0.057
        stem([joint,fork],[girth*0.46,0.0012],3,false)
        branch(joint,-angle+sign*0.92,0.39+random()*0.61,length*1.46,length,sign===1?1:2,brightness)
        branch(fork,-angle+sign*1.7,random()*0.68,length*0.97,length*0.79,sign===1?2:1,brightness*1.08)
      }
      branch(tip,-angle,0.47+random()*0.56,length*1.24,length,1+limb%2,brightness)
    }
    branch(center(rise),phase,0.06,fir?0.105:0.29,fir?0.093:0.257,fir?3:2,1.4)
  }
  if(branches)return
  if(kind<4){
    const {width,height,base}=crownFrame(kind)
    branch(new T.Vector3(0,base,0),0,0,width,height,kind+4,kind<2?.93:1)
    // Collapse the card in the depth pass. The color shader restores its
    // horizontal offset from the otherwise unused card normal.
    if(detail)for(let index=positions.length-12;index<positions.length;index+=3){
      normals[index]=positions[index]
      positions[index]=0
    }
  }
  const geometry=new T.BufferGeometry()
  if(detail)geometry.setAttribute('hasProjection',new T.Float32BufferAttribute(projection,4))
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.computeBoundingSphere()
  if(middle){
    const grove=new T.BufferGeometry()
    for(const [key,buffer] of Object.entries(geometry.attributes))grove.setAttribute(key,buffer)
    grove.setIndex(middle)
    grove.boundingSphere=geometry.boundingSphere.clone()
    geometry.userData.grove=grove
    const packed=new grove.index.array.constructor(indices.length+middle.length)
    packed.set(indices);packed.set(middle,indices.length)
    geometry.setIndex(new T.BufferAttribute(packed,1))
  }else geometry.setIndex(indices)
  return geometry
}

// A long row can straddle both LOD transitions in one camera. The full
// geometry carries its ordinary index, the existing middle index and a
// common final billboard. Draw contiguous runs of each without sorting
// the trees or changing the shadow, canopy or ray-query instance arrays.
export function groveWindows(scene,probe){
  // Two disjoint camera intervals can intersect at most six LOD runs.
  // Store first instance, instance count, first index, index count.
  const data=new Uint32Array(6*4),ranges={data,length:0}
  let drawing,shape,originalCount,rendererCount,first,tail,matrix,color
  let before,after
  function append(low,high,index,amount){
    if(high<=low)return
    const offset=ranges.length
    data[offset]=low;data[offset+1]=high-low
    data[offset+2]=index;data[offset+3]=amount
    ranges.length+=4
  }
  function interval(row,from,to,full){
    const {begin,end,near,last,branches}=row
    const middle=full?row.leaves:0
    const quad=middle+branches-6
    append(from,Math.min(begin,to),quad,6)
    const start=Math.max(from,begin),stop=Math.min(to,end)
    if(full){
      append(start,Math.min(stop,near),middle,branches)
      append(Math.max(start,near),Math.min(stop,last),0,row.leaves)
      append(Math.max(start,last),stop,middle,branches)
    }else append(start,stop,0,branches)
    append(Math.max(end,from),to,quad,6)
  }
  function selectWebGL(at){
    const start=data[at],row=drawing.layers.grove
    const original=matrix.data??matrix,palette=color.data??color
    drawing.instanceMatrix=start?(row.transform=offsetView(original,start,row.transform)):original
    drawing.instanceColor=start?(row.tint=offsetView(palette,start,row.tint)):palette
    drawing.count=data[at+1]
    shape.setDrawRange(data[at+2],data[at+3])
  }
  function restore(){
    const layers=drawing.layers
    layers.firstInstance=first
    layers.tailCount=tail
    layers.indexedRanges=null
    drawing.instanceMatrix=matrix;drawing.instanceColor=color
    drawing.count=rendererCount
    shape.setDrawRange(0,originalCount)
    drawing=shape=matrix=color=null
    probe.interrupt=null
  }
  function trim(renderer,world,camera,geometry,material,group){
    before.call(this,renderer,world,camera,geometry,material,group)
    const layers=this.layers,row=layers.grove,full=geometry===row?.full
    if(!row||!full&&geometry!==row.middle||!this.count||world!==scene||probe.camera!==camera||
      group||world.overrideMaterial||!material||material.wireframe||geometry.indirect||geometry.drawRange.start||
      !this.frustumCulled||!this.matrixWorld.equals(probe.identity)||!this.instanceColor||
      !(renderer.backend?.indexedInstanceRanges||renderer.isWebGLRenderer&&renderer.renderBufferDirect))return
    // The 12 m reserve in groveDetail belongs to the driver. An independent
    // photo or replay camera can move further away between simulation steps.
    const driver=scene.userData.woodlandViewer??camera.position
    if((driver.x-row.x)**2+(driver.z-row.z)**2>144||
       (this.instanceMatrix.data??this.instanceMatrix)!==row.instances||row.revision!==row.instances.version)return
    const count=full?row.leaves:row.branches
    if(geometry.drawRange.count!==(full?count:Infinity))return
    first=layers.firstInstance;tail=layers.tailCount
    const base=first+(this.instanceMatrix.offset??0)/16
    ranges.length=0
    interval(row,base,base+this.count,full)
    if(tail)interval(row,layers.tailStart,layers.tailStart+tail,full)
    let saved=0
    for(let i=0;i<ranges.length;i+=4)saved+=data[i+1]*(count-data[i+3])
    const extra=ranges.length/4-(tail?2:1)
    if(!saved||saved<extra*(renderer.isWebGLRenderer?2400:1200))return
    drawing=this;shape=geometry;originalCount=geometry.drawRange.count
    rendererCount=this.count;matrix=this.instanceMatrix;color=this.instanceColor
    probe.interrupt=restore
    if(renderer.isWebGLRenderer)selectWebGL(0)
    else{
      layers.indexedRanges=ranges
      layers.firstInstance=data[0];layers.tailCount=0
      this.count=data[1]
      shape.setDrawRange(data[2],data[3])
    }
  }
  function finish(renderer,world,camera,geometry,material,group){
    try{
      if(drawing===this&&renderer.isWebGLRenderer)for(let i=4;i<ranges.length;i+=4){
        selectWebGL(i)
        renderer.renderBufferDirect(camera,world,shape,material,this,group)
      }
    }finally{
      if(drawing===this)restore()
      after.call(this,renderer,world,camera,geometry,material,group)
    }
  }
  return (mesh,full,middle)=>{
    // Venue visibility owns one shared pair of callbacks for all rows.
    before??=mesh.onBeforeRender;after??=mesh.onAfterRender
    if(before!==mesh.onBeforeRender||after!==mesh.onAfterRender)return
    mesh.layers.grove={full,middle,instances:mesh.instanceMatrix,revision:-1,
      leaves:full.drawRange.count,branches:middle.index.count}
    mesh.onBeforeRender=trim;mesh.onAfterRender=finish
  }
}

// The scene has one directional sun. Reuse its shadowed radiance, which
// Three has already computed for this fragment, on the reverse of each leaf.
export const leafTransmission=`
  vec3 leafFill=vec3(.102,.132,.135);
  #if NUM_DIR_LIGHTS > 0
    float backlight=max(0.,-dot(normal,directLight.direction));
    float towardSun=max(0.,-dot(geometryViewDir,directLight.direction));
    leafFill+=directLight.color*RECIPROCAL_PI*vec3(.32,.39,.16)*
      (backlight+.24*towardSun*towardSun);
  #endif
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*leafFill;
`

// Extend Three's Lambert response after shadow filtering. Lighting, fog and
// instance colors stay in the normal node material pipeline.
export function nativeLeafLight(material,tsl,leaf,twoSided){
  const {normalView,faceDirection,positionViewDirection,diffuseColor,vec3,transformedNormalView}=tsl
  material.normalNode=normalView.mul(twoSided.select(faceDirection,1))
  const setup=material.setupLightingModel.bind(material)
  material.setupLightingModel=builder=>{
    const model=setup(builder)
    const direct=model.direct.bind(model)
    model.direct=inputs=>{
      direct(inputs)
      const {lightDirection,lightColor,reflectedLight}=inputs
      const back=transformedNormalView.dot(lightDirection).negate().max(0)
      const toward=positionViewDirection.dot(lightDirection).negate().max(0)
      const scatter=back.add(toward.mul(toward).mul(.24)).mul(1/Math.PI)
      const tint=vec3(.32,.39,.16).mul(scatter).mul(diffuseColor.rgb).mul(lightColor)
      reflectedLight.directDiffuse.addAssign(leaf.select(tint,vec3(0)))
    }
    return model
  }
  material.emissiveNode=leaf.select(diffuseColor.rgb.mul(vec3(.102,.132,.135)),vec3(0))
}

// A projected tree no longer has the leaf normals used for transmission.
// Interpolate one backlight factor and reconstruct the crown's open rim from
// the existing atlas lookup. Both ends of a mirror pair have the same radial
// distance. No extra texture sample or screen-space derivative is needed.
function crownTransmission(native){
  const f=native?'let':'float',v=native?'vec3f':'vec3'
  return `
    if(card&&backlight>0.){
      ${f} lateral=abs(cell.x*2.-1.);
      ${f} upper=smoothstep(.16,.79,cell.y);
      ${f} edge=smoothstep(.37,.94,lateral+.39*upper);
      ${f} canopy=smoothstep(.001,.049,rgb.g-rgb.b);
      ${f} light=backlight*canopy*(.24+.76*upper)*(.16+.71*edge+.84*(1.-alpha));
      rgb*=${v}(1.)+light*${v}(.46,.36,.107);
    }`
}

function nativeWoodland({source,renderer,tsl},viewer,sunlight,motion){
  const material=renderer.library.fromMaterial(source)
  const {Fn,attribute,cameraPosition,diffuseColor,float,mix,normalGeometry,positionGeometry,positionLocal,
    screenCoordinate,texture,uniform,uv,varyingProperty,vec3,vec4,wgslFn}=tsl
  const detail=!!source.isMeshLambertMaterial
  const eye=uniform(viewer),sun=uniform(sunlight),map=texture(source.map)
  const canopy=canopyFlex(tsl),wind=uniform(motion)
  const frames=varyingProperty('vec4','treeFrames')
  const fades=varyingProperty('vec4','treeFades')
  const tint=varyingProperty('vec4','treeLight')
  const treeUV=uv()
  const projected=treeUV.y.lessThan(.5)
  const coverage=wgslFn(`fn treeCoverage(root:vec2f,viewer:vec2f,coord:vec2f,projected:f32)->vec4f{
    let range=distance(root,viewer);
    let shift=fract(dot(root,vec2f(.1618,.3819)))*10.;
    let near=select(1.,smoothstep(80.+shift,105.+shift,range),projected>.5);
    let end=select(744.,180.,coord.y<.5&&coord.x>.75);
    let distant=smoothstep(end-38.,end,range);
    let oak=select(smoothstep(135.,165.,range),0.,projected>.5);
    let prune=smoothstep(26.+shift,41.+shift,range);
    return vec4f(near,distant,oak,prune);
  }`)
  const billboard=wgslFn(`fn treeBillboard(basis:mat4x4f,point:vec3f,coord:vec2f,offset:f32,eye:vec3f,
      fade:vec3f,hasCard:f32)->vec4f{
    let root=basis[3].xyz;
    let delta=eye.xz-root.xz;
    let forward=select(vec2f(0.,1.),normalize(delta),dot(delta,delta)>.0001);
    let hidden=fade.y>=1.||(hasCard>.5&&select(fade.x>=1.,fade.x<=0.,coord.y<.5));
    if(hidden){return vec4f(0.);}
    if(coord.y>=.5){return vec4f(point,0.);}
    let axis=normalize(vec2f(dot(forward,basis[0].xz),dot(forward,basis[2].xz)));
    let angle=atan2(axis.x,axis.y)*1.273239545+8.;
    // Distant views keep an exact cell longer. The eased centre of the
    // angular interval still spans several degrees at the fade limit.
    let edge=.04+.24*smoothstep(148.,455.,length(delta));
    let phase=floor(angle)+smoothstep(edge,1.-edge,fract(angle));
    return vec4f(axis.y*offset,point.y,-axis.x*offset,phase);
  }`)
  const views=wgslFn(`fn treeViews(coord:vec2f,phase:f32)->vec4f{
    if(coord.y>=.5){return coord.xyxy;}
    let corner=step(vec2f(.5),fract(coord*vec2f(4.,2.)));
    let species=floor(coord.x*4.);
    let frame=floor(phase)+vec2f(0.,1.);
    let reverse=step(vec2f(4.),frame%vec2f(8.));
    let edge=mix(vec2f(corner.x),vec2f(1.-corner.x),reverse);
    let x=(frame%vec2f(2.)+vec2f(species*2.))*256.+6.+edge*244.;
    let y=(vec2f(1.)-floor(frame*.5)%vec2f(2.))*256.+6.+corner.y*244.;
    return vec4f(x.x,y.x,x.y,y.y)/vec4f(2048.,1024.,2048.,1024.);
  }`)
  const lighting=wgslFn(`fn treeLighting(basis:mat4x4f,norm:vec3f,coord:vec2f,eye:vec3f,sun:vec4f,
      oak:f32)->vec4f{
    if(coord.y<.5){
      let delta=eye.xz-basis[3].xz;
      let observer=select(vec2f(0.,1.),normalize(delta),dot(delta,delta)>.0001);
      let horizontal=sun.xz*inverseSqrt(max(.0001,dot(sun.xz,sun.xz)));
      let facing=dot(observer,horizontal);
      let gain=select(select(.97+.17*facing,.79+.16*facing,coord.x<.75),.91+.21*facing,coord.x<.5)+.05*max(0.,-facing);
      let overcast=select(select(.69,.59,coord.x<.75),.68,coord.x<.5);
      let across=observer.y*horizontal.x-observer.x*horizontal.y;
      let side=step(.5,fract(coord.x*4.))*2.-1.;
      var color=mix(vec3f(.91,1.,1.08),vec3f(1.03,1.,.94),sun.w);
      if(coord.x>.75){color*=vec3f(1.12,1.16,1.10);}
      let upper=step(.5,fract(coord.y*2.));
      let openSky=mix(vec3f(.78,.86,.96),vec3f(1.09,1.085,1.065),upper);
      let backlight=max(0.,-dot(observer,sun.xz))*sun.w;
      return vec4f(color*openSky*mix(overcast,gain*(1.+.22*side*across),sun.w),backlight);
    }
    if(oak<=0.){return vec4f(1.,1.,1.,0.);}
    let b=mat3x3f(basis[0].xyz,basis[1].xyz,basis[2].xyz);
    let scale=vec3f(dot(b[0],b[0]),dot(b[1],b[1]),dot(b[2],b[2]));
    let n=normalize(b*(norm/max(scale,vec3f(.0001))));
    let sky=mix(vec3f(.34,.38,.46),vec3f(.26,.30,.36),sun.w);
    let ground=mix(vec3f(.16,.20,.23),vec3f(.19,.17,.14),sun.w);
    let direct=mix(vec3f(.11,.12,.13),vec3f(.81,.69,.51),sun.w);
    var fill=mix(ground,sky,.5+.5*n.y);
    if(coord.x>.25){fill+=vec3f(.102,.132,.135)+direct*vec3f(.32,.39,.16)*max(0.,-dot(n,sun.xyz));}
    return vec4f(.94*(fill+direct*max(0.,dot(n,sun.xyz))),0.);
  }`)
  material.positionNode=Fn(builder=>{
    if(builder.material.isShadowNodeMaterial)return positionLocal
    const basis=plantMatrix(builder)
    const projection=detail?attribute('hasProjection','vec4'):null
    const hasCard=detail?projection.x:float(0)
    const distanceFade=coverage(basis[3].xz,eye,treeUV,hasCard).toVar()
    const offset=detail?normalGeometry.x:positionGeometry.x
    const pose=detail?positionLocal.add(projection.yzw.mul(distanceFade.w)):positionLocal
    const point=billboard(basis,pose,treeUV,offset,cameraPosition,distanceFade.xyz,hasCard).toVar()
    frames.assign(views(treeUV,point.w))
    fades.assign(vec4(distanceFade.xyz,point.w.fract()))
    tint.assign(lighting(basis,normalGeometry,treeUV,cameraPosition,sun,detail?distanceFade.z:float(1)))
    // Projected cards retain the model's fixed silhouette. Transition to the
    // still pose before switching meshes to avoid doubling the moving crown.
    if(!detail)return point.xyz
    const flex=canopy(basis,point.xyz,wind.zw,wind.y,basis[3].xz.sub(eye).length())
    return projected.select(point.xyz,point.xyz.add(flex.mul(distanceFade.x.mul(hasCard).oneMinus())))
  })()
  const sample=wgslFn(`fn treeSample(atlas:texture_2d<f32>,filtering:sampler,frames:vec4f,blend:f32,
      fade:vec3f,pixel:vec2f,detailed:f32,backlight:f32)->vec4f{
    let coord=frames.xy;
    let card=coord.y<.5;
    let footprint=fwidth(coord.x)*8.;
    let dx=dpdx(frames.zw);
    let dy=dpdy(frames.zw);
    let first=textureSample(atlas,filtering,coord);
    var rgb=first.rgb;
    var alpha=first.a;
    if(card||coord.x>.25){rgb/=max(.5,mix(1.,alpha,.88));}
    if(blend>0.){
      let second=textureSampleGrad(atlas,filtering,frames.zw,dx,dy);
      let adjacent=second.rgb/max(.5,mix(1.,second.a,.88));
      let weights=vec2f(alpha*(1.-blend),second.a*blend);
      alpha=weights.x+weights.y;
      rgb=(rgb*weights.x+adjacent*weights.y)/max(alpha,.0001);
    }
    let cell=fract(coord*vec2f(8.,4.));
    ${crownTransmission(true)}
    if(card&&coord.x<.75&&cell.y<.29&&footprint>.035){
      let width=min(.145,.52*footprint)*(1.-smoothstep(.18,.29,cell.y)*.16);
      let trunk=step(abs(cell.x-.5),width)*smoothstep(.035,.085,footprint);
      rgb=mix(rgb,vec3f(.067,.047,.031),trunk*(1.-alpha));
      alpha=max(alpha,trunk);
    }
    let cutoff=select(mix(.225,.34,detailed),.39,card)+select(0.,.085,card&&coord.x>.5&&coord.x<.75);
    let threshold=fract(52.982*fract(dot(pixel,vec2f(.06711056,.00583715))));
    let transition=fade.x>0.&&fade.x<1.&&(threshold<fade.x)!=card;
    let visible=alpha>=cutoff&&threshold>=fade.y&&!transition;
    return vec4f(rgb,select(0.,1.,visible));
  }`)
  const texel=sample(map,map,frames,fades.w,fades.xyz,screenCoordinate.xy,float(detail?1:0),tint.w)
  material.colorNode=detail?texel:vec4(texel.rgb.mul(tint.rgb),texel.a)
  if(detail){
    const leaf=treeUV.y.greaterThan(.5).and(treeUV.x.greaterThan(.25))
    nativeLeafLight(material,tsl,leaf,leaf)
    const setup=material.setupLighting.bind(material)
    material.setupLighting=builder=>{
      const near=setup(builder),far=diffuseColor.rgb.mul(tint.rgb)
      return projected.select(far,mix(near,far.mul(.94),fades.z))
    }
  }
  return material
}

export function woodland(track,wall,piece,clear,wet=false,path){
  const lit=new T.MeshLambertMaterial({alphaTest:0.34,vertexColors:true,side:T.DoubleSide})
  lit.defines={...lit.defines,GROVE_DETAIL:1}
  const flat=new T.MeshBasicMaterial({alphaTest:0.39,vertexColors:true,side:T.DoubleSide})
  const sunlight=new T.Vector4(0,1,0,0)
  const viewer=new T.Vector2()
  const motion=new T.Vector4(1,0,0,0)
  lit.createNativeMaterial=flat.createNativeMaterial=params=>nativeWoodland(params,viewer,sunlight,motion)
  const lastDirection=new T.Vector3()
  let solarPower
  lit.onBeforeRender=flat.onBeforeRender=(_renderer,scene,camera)=>{
    const driver=scene.userData.woodlandViewer??camera.position
    viewer.set(driver.x,driver.z)
    if(scene.userData.woodlandMotion)motion.copy(scene.userData.woodlandMotion)
    else motion.set(1,0,0,0)
    const {sun,sunOffset}=scene.userData
    if(!sun||!sunOffset||solarPower===sun.intensity&&lastDirection.equals(sunOffset))return
    lastDirection.copy(sunOffset);solarPower=sun.intensity
    const length=Math.max(.0001,Math.hypot(sunOffset.x,sunOffset.y,sunOffset.z))
    sunlight.set(sunOffset.x/length,sunOffset.y/length,sunOffset.z/length,T.MathUtils.smoothstep(solarPower,.5,2.5))
  }
  lit.onBeforeCompile=flat.onBeforeCompile=shader=>{
    shader.uniforms.groveViewer={value:viewer}
    shader.uniforms.groveSun={value:sunlight}
    shader.uniforms.groveMotion={value:motion}
    const varying=`varying vec3 crownBlend; varying vec2 groveFade; varying float backlight;
      #ifdef GROVE_DETAIL
        varying vec4 oakLight;
      #endif
    `
    shader.vertexShader=varying+`uniform vec4 groveSun;
      uniform vec2 groveViewer;
      #ifdef GROVE_DETAIL
        attribute vec4 hasProjection;
        uniform vec4 groveMotion;
        ${canopyFlexGLSL}
      #endif
      vec2 crownView(float frame,vec2 corner,float species){
        float reverse=step(4.,mod(frame,8.));
        corner.x=mix(corner.x,1.-corner.x,reverse);
        vec2 cell=vec2(mod(frame,2.)+species*2.,1.-mod(floor(frame*.5),2.));
        return (cell*256.+6.+corner*244.)/vec2(2048.,1024.);
      }
    `+shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
      #ifdef USE_INSTANCING
        vec2 local=vec2(0.,1.);
        crownBlend=vec3(vMapUv,0.);
        groveFade=vec2(0.);
        backlight=0.;
        vec2 root=instanceMatrix[3].xz;
        float range=distance(root,groveViewer);
        // Finish the handoff before even the closest tree in the batch
        // reaches the 128 m CPU boundary, including the 12 m refresh step.
        #ifdef GROVE_DETAIL
          oakLight=vec4(0.);
          float prune=0.;
          if(hasProjection.x>.5){
            float shift=fract(dot(root,vec2(.1618,.3819)))*10.;
            // The earliest switch is 64 m minus the 12 m refresh step.
            prune=smoothstep(26.+shift,41.+shift,range);
            groveFade.x=smoothstep(80.+shift,105.+shift,range);
            if(uv.y<.5?groveFade.x<=0.:groveFade.x>=1.){
              gl_Position=vec4(2.,2.,2.,1.);
              return;
            }
          }else{
            // Match the far lighting before the surveyed oaks swap meshes at 178 m.
            oakLight.a=smoothstep(135.,165.,range);
          }
        #endif
        float horizon=uv.y<.5&&uv.x>.75?180.:744.;
        groveFade.y=smoothstep(horizon-38.,horizon,range);
        if(groveFade.y>=1.){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        if(uv.y<.5){
          vec2 observer=cameraPosition.xz-instanceMatrix[3].xz;
          observer=dot(observer,observer)>.0001?normalize(observer):vec2(0.,1.);
          vec2 horizontal=groveSun.xz*inversesqrt(max(.0001,dot(groveSun.xz,groveSun.xz)));
          float facing=dot(observer,horizontal);
          float gain=uv.x<.5?.91+.21*facing:uv.x<.75?.79+.16*facing:.97+.17*facing;
          // Backlit edges scatter sunlight even when the face is in shade.
          gain+=.05*max(0.,-facing);
          backlight=max(0.,-dot(observer,groveSun.xz))*groveSun.w;
          float overcast=uv.x<.5?.68:uv.x<.75?.59:.69;
          float across=observer.y*horizontal.x-observer.x*horizontal.y;
          float side=step(.5,fract(uv.x*4.))*2.-1.;
          vec3 tint=mix(vec3(.91,1.,1.08),vec3(1.03,1.,.94),groveSun.w);
          if(uv.x>.75)tint*=vec3(1.12,1.16,1.10);
          float upper=step(.5,fract(uv.y*2.));
          vec3 openSky=mix(vec3(.78,.86,.96),vec3(1.09,1.085,1.065),upper);
          vColor.rgb*=tint*openSky*mix(overcast,gain*(1.+.22*side*across),groveSun.w);
          local=normalize(vec2(dot(observer,instanceMatrix[0].xz),dot(observer,instanceMatrix[2].xz)));
          float phase=atan(local.x,local.y)*1.273239545+8.;
          float edge=.04+.24*smoothstep(148.,455.,distance(cameraPosition.xz,root));
          phase=floor(phase)+smoothstep(edge,1.-edge,fract(phase));
          vec2 corner=step(vec2(.5),fract(uv*vec2(4.,2.)));
          float species=floor(uv.x*4.);
          vMapUv=crownView(floor(phase),corner,species);
          crownBlend=vec3(crownView(floor(phase)+1.,corner,species),fract(phase));
        }
        #ifdef GROVE_DETAIL
        else if(oakLight.a>0.){
        #else
        else{
        #endif
          // The distant surveyed oaks still have solid branches and leaf normals.
          mat3 basis=mat3(instanceMatrix);
          vec3 scale2=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
          vec3 n=normalize(basis*(normal/max(scale2,vec3(.0001))));
          vec3 sky=mix(vec3(.34,.38,.46),vec3(.26,.30,.36),groveSun.w);
          vec3 ground=mix(vec3(.16,.20,.23),vec3(.19,.17,.14),groveSun.w);
          vec3 sun=mix(vec3(.11,.12,.13),vec3(.81,.69,.51),groveSun.w);
          vec3 fill=mix(ground,sky,.5+.5*n.y);
          if(uv.x>.25){
            fill+=vec3(.102,.132,.135);
            fill+=sun*vec3(.32,.39,.16)*max(0.,-dot(n,groveSun.xyz));
          }
          vec3 lighting=.94*(fill+sun*max(0.,dot(n,groveSun.xyz)));
          #ifdef GROVE_DETAIL
            // The detailed crown has an additional overlapping spray per fork.
            oakLight.rgb=lighting*.94;
          #else
            vColor.rgb*=lighting;
          #endif
        }
      #endif`).replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef USE_INSTANCING
        #ifdef GROVE_DETAIL
          float offset=normal.x;
        #else
          float offset=position.x;
        #endif
        if(uv.y<.5)transformed.xz=vec2(local.y,-local.x)*offset;
        #ifdef GROVE_DETAIL
          else{
            transformed+=hasProjection.yzw*prune;
            transformed+=canopyOffset(instanceMatrix,transformed,groveMotion.zw,groveMotion.y,range)*(1.-groveFade.x);
          }
        #endif
      #endif`)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 crown=texture2D(map,vMapUv);
      // Correct for transparent texels at each mip level before crossfading.
      // A solid leaf must keep its color if the adjacent view is empty.
      if(vMapUv.y<.5||vMapUv.x>.25)crown.rgb/=max(.5,mix(1.,crown.a,.88));
      vec2 crownDx=dFdx(crownBlend.xy),crownDy=dFdy(crownBlend.xy);
      if(crownBlend.z>0.){
        vec4 adjacent=textureGrad(map,crownBlend.xy,crownDx,crownDy);
        adjacent.rgb/=max(.5,mix(1.,adjacent.a,.88));
        vec2 weights=vec2(crown.a*(1.-crownBlend.z),adjacent.a*crownBlend.z);
        crown.a=weights.x+weights.y;
        crown.rgb=(crown.rgb*weights.x+adjacent.rgb*weights.y)/max(crown.a,.0001);
      }
      // At mirror resolution a trunk may be narrower than one pixel. Preserve
      // its centerline only in the lower part of the projected tree tile.
      vec2 cell=fract(vMapUv*vec2(8.,4.));
      float footprint=fwidth(vMapUv.x)*8.;
      {
        bool card=vMapUv.y<.5;
        vec3 rgb=crown.rgb;
        float alpha=crown.a;
        ${crownTransmission(false)}
        crown.rgb=rgb;
      }
      if(vMapUv.y<.5&&vMapUv.x<.75&&cell.y<.29&&footprint>.035){
        float halfStem=min(.145,.52*footprint)*(1.-smoothstep(.18,.29,cell.y)*.16);
        float stem=step(abs(cell.x-.5),halfStem)*smoothstep(.035,.085,footprint);
        crown.rgb=mix(crown.rgb,vec3(.067,.047,.031),stem*(1.-crown.a));
        crown.a=max(crown.a,stem);
      }
      diffuseColor*=crown;`).replace('#include <alphatest_fragment>',`
      // Fir sprays have sparse needles. Prevent their overlapping projections
      // from closing every gap in the crown at small screen sizes.
      #ifdef GROVE_DETAIL
        float cutoff=vMapUv.y>.5?alphaTest:.39;
      #else
        float cutoff=vMapUv.y>.5?.225:alphaTest;
      #endif
      if(vMapUv.y<.5&&vMapUv.x>.5&&vMapUv.x<.75)cutoff+=.085;
      if(diffuseColor.a<cutoff)discard;
      // Complementary coverage keeps one depth sample at overlapping pixels.
      if(groveFade.y>0.||groveFade.x>0.&&groveFade.x<1.){
        float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(threshold<groveFade.y)discard;
        if(groveFade.x>0.&&groveFade.x<1.&&(threshold<groveFade.x)!=(vMapUv.y<.5))discard;
      }`).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      if(vMapUv.y>.5&&vMapUv.x>.25)normal*=faceDirection;`)
      .replace('#include <lights_fragment_begin>',`
      // Skip shadow filtering on already lit projections in mixed LOD batches.
      if(vMapUv.y>.5&&oakLight.a<1.){
        #include <lights_fragment_begin>`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        if(vMapUv.x>.25){${leafTransmission}}
      }`)
      .replace('#include <opaque_fragment>',`#ifdef GROVE_DETAIL
        if(vMapUv.y<.5)outgoingLight=diffuseColor.rgb;
        else if(oakLight.a>0.)outgoingLight=mix(outgoingLight,diffuseColor.rgb*oakLight.rgb,oakLight.a);
      #endif
      #include <opaque_fragment>`)
  }
  let atlas
  const samples=new Map()
  // Context recovery traverses only the active LOD. Both geometries can own
  // vertex buffers, so retire the inactive one with the shared atlas too.
  function releaseModels(){
    for(const sample of samples.values()){
      sample.userData.near.userData.grove?.dispose()
      sample.userData.near.dispose()
      sample.dispose()
    }
  }
  function model(kind){
    if(samples.has(kind))return samples.get(kind)
    if(!samples.size){
      atlas=woodlandAtlas.acquire()
      atlas.addEventListener('dispose',releaseModels)
      lit.map=flat.map=atlas
    }
    const sample=sceneTree(kind,false)
    sample.userData.woodland=true
    sample.userData.drawDistance=kind===3?194:758
    sample.userData.near=sceneTree(kind,true)
    // Keep the ray-query classification stable as the draw geometry changes.
    const near=sample.userData.near
    sample.userData.woodlandKind=near.userData.woodlandKind=kind
    if(near.userData.grove){
      const middle=near.userData.grove
      middle.userData.woodlandKind=kind
      // Keep shadow and ordinary draws on the original full index range.
      // The camera can select the middle index with the same vertex
      // bindings. Both ranges end in the identical six billboard indices.
      near.setDrawRange(0,near.index.count-middle.index.count)
    }
    sample.userData.exitMargin=kind>=4?24:8
    // Probe culling uses a box fixed in object space. The billboard can turn
    // through the full horizontal circle while its source quad lies in XY.
    if(kind<4){
      sample.computeBoundingBox()
      sample.boundingBox.min.z=sample.boundingBox.min.x
      sample.boundingBox.max.z=sample.boundingBox.max.x
    }
    sample.boundingSphere.union(sample.userData.near.boundingSphere)
    if(kind>=4){
      sample.userData.detailDistance=178
      sample.userData.canopyShade=true
    }
    if(track.id==='US5'||track.id==='US9'||monza||track.id==='BE'){
      sample.userData.crownRadius=Math.max(crownRadius(sample),crownRadius(sample.userData.near))
    }
    samples.set(kind,sample)
    return sample
  }
  const forestRandom=generator(27449+track.index*311),shade=new T.Color()
  const view=landmarkGrowth(path)
  const climate=groveClimate(track,wet)
  const form=treeForm(track)
  const monza=track.id==='IT',alpine=track.region==='hill',coast=track.region==='coast'
  const firRate=alpine?0.76:monza?0.068:coast?0.29:0.172
  const mixture=standMixture(track,firRate)
  const mappedOaks=[]
  function plant(point,side,dist,specimen,density=.65){
    const edge=side*dist,margin=dist-wall
    if(!clear(point,edge,wall+4.4))return
    const random=specimen?generator(specimen.offset<0?specimen.station*1000+Math.round(-specimen.offset*10):specimen.station):forestRandom
    const width=point.width??track.width
    const across=side*(width+dist-track.width)
    const east=point.x+point.rx*across,south=point.z+point.rz*across
    let kind=specimen?.kind,narrow=kind===1
    if(kind==null){
      // Consume the old broadleaf draw only at its original sites. Changing
      // the mixture must not move the next tree or its understorey.
      const roll=random(),shape=roll<firRate?roll/firRate:random()
      // Reserve the original planting width independently of the local
      // species mix. Translating a stand may change growth, never spacing.
      narrow=roll>=firRate&&shape<.45
      kind=mixture(east,south,roll,shape)
    }
    const height=specimen?.height??((monza?9.2+4.6*density+Math.min(3,margin*.07):alpine?11.9:7.8)+random()*(alpine?11.6:8.9))
    const yaw=random()*tau
    const span=specimen?.diameter?specimen.diameter/(2*crownRadius(model(kind))):
      height*(specimen?.spread??(narrow?.69:.88)*(.81+random()*.45))*(specimen?1:form.spread)
    // Correlate hue and exposure so shaded trees retain a believable
    // green/blue ratio. Keep the existing three seed advances per tree.
    const warm=random(),exposure=.85+.24*random(),cool=random()
    shade.setRGB(.72+.28*warm,.86+.1*cool,.86+.31*cool-.16*warm).multiplyScalar(exposure)
    // Adjacent trees share soil and exposure. Vary age in patches without
    // changing surveyed dimensions or advancing the placement generator.
    let growth=1
    if(monza&&!specimen){
      const patch=.62*Math.sin(.058*point.x+.021*point.z+side)+.38*Math.sin(.09*point.z-.038*point.x)
      growth=.965+.18*patch+.09*(cool-.5)
      shade.r*=1+.11*patch
      shade.b*=1-.14*patch
    }else if(!specimen){
      // Break up uniform skylines in runs of mature and younger trees.
      // Use the root position, so adjacent rows share a patch even at bends.
      // Keep crown clearance, the survey and all subsequent RNG draws intact.
      const patch=.60*Math.sin(.047*east+.031*south)+.40*Math.sin(.083*south-.061*east)
      const slope=Math.min(1,Math.abs(point.grade??0)*9)
      const fir=kind===2
      growth=form.height*(.99+(fir?.105:.135)*patch-.04*slope+.045*(warm-cool))
      // Denser conifers stay cooler. Under cloud, reduce the sunlit contrast
      // already present in both the branch and distant projection shaders.
      const warmth=(fir?.091:.146)*patch-.035*slope
      const light=(wet?.054:.092)*patch-(fir?.046:0)
      shade.r*=1+light+warmth
      shade.g*=1+light
      shade.b*=1+light-.78*warmth
    }
    if(kind>=4){
      shade.setRGB(.91,.81,.69)
      if(specimen.station>2600||specimen.diameter)shade.multiplyScalar(.65+.32*random())
    }else if(!specimen){
      const dry=climate(east,south)
      // Evergreen needles keep their deeper, bluer tint through dry stretches.
      const warmth=kind===2?dry*.46-.25:dry
      shade.r*=1+.19*warmth
      shade.g*=1-.047*warmth
      shade.b*=1-.21*warmth
    }
    const inset=railInset(point,side)
    if(margin+inset<.5)return
    const lateral=side*(width+5.52-inset),outer=side*(width+44-track.width)
    const innerHeight=roadHeight(point,lateral,wall)-.069,outerHeight=roadHeight(point,outer,wall)-3.82
    function bankLevel(distance){
      const ratio=(distance-wall+inset)/(44-wall+inset)
      return T.MathUtils.lerp(innerHeight,outerHeight,ratio)-roadHeight(point,side*(width+distance-track.width),wall)
    }
    let masked=false
    if(track.id==='A04'&&!specimen){
      const cover=mistwoodCover(east,south)
      // Use an existing independent sample to thin the forest margin. Keep
      // the same seed advances for the entire row, including hidden shrubs.
      masked=warm>cover
      growth*=.63+.37*cover
    }
    if(track.id==='US9'){
      if(kind>=4&&(specimen.station>2600||specimen.diameter))mappedOaks.push({east,south,radius:specimen.diameter?specimen.diameter*.5:.46*span})
      else if(!specimen&&south>45&&south<560&&east> -810&&east< -364){
        masked=mappedOaks.some(oak=>(oak.east-east)**2+(oak.south-south)**2<(oak.radius+.27*span)**2)
      }
    }
    if(!masked){
      const base=bankLevel(dist),rise=height*growth
      const scale=view&&!specimen?view(east,roadHeight(point,across,wall)+base,south,rise,span):1
      const breadth=span*(.15+.85*scale)
      piece(model(kind),flat,point,edge,base,0,breadth,rise*scale,breadth,shade,yaw,0,0,margin<17)
    }
    if(!specimen&&margin<20&&random()<(monza?.23+.62*density:.52)){
      const spread=2.2+random()*4.72,up=1.14+random()*2.36
      const offset=random()*3-1.5,shrubDistance=dist-1.72
      if(!masked)piece(model(3),flat,point,side*shrubDistance,bankLevel(shrubDistance),offset,spread,up,spread,shade,yaw+0.63)
    }
  }
  let disposed=false
  function dispose(){
    if(disposed)return
    disposed=true
    lit.dispose();flat.dispose()
    if(samples.size)atlas.removeEventListener('dispose',releaseModels)
    releaseModels()
    if(samples.size)woodlandAtlas.release()
    atlas=undefined
    lit.map=flat.map=null
    mappedOaks.length=0
    samples.clear()
  }
  return {plant,lit,flat,dispose}
}
