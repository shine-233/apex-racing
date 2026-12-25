import {bindWindsock} from './race-windsock.js'
import {mooringLoad,fountainMotion,fountainSpeeds,fountainRadii,fountainInflow,landingRadii,flightSteps} from './waterfront-wind.js'
import {nativeFountainSpray,nativeFountainPool} from './waterfront-fountain.js'
import {mooredSlope} from './harbor-wave.js'
import * as T from 'three'
import {texture} from './models.js'
import {generator,spectators} from './materials.js'
import {rainfallWind} from './weather-cover.js'
import {roadHeight} from './surface.js'
import {harborFlow,quayStart,quayEnd,quaySpan,marinaStart,marinaEnd,flyerEnd,marinaWall,marinaBay,yasStart,yasEnd,yasWall,yasBasin} from './harbor-wave.js'

const smooth=(start,end,value)=>T.MathUtils.smoothstep(value,start,end)
export function siteSeed(east,south,zone=0){
  return Math.abs(Math.imul(Math.round(east*8),73856093)^Math.imul(Math.round(south*8),19349663)^zone)
}
const lakeAxes=[
  [[500,756,92],[468,552,125],[449,348,140],[422,114,135],[435,-122,151],[530,-326,143]],
  [[530,-326,143],[542,-440,131],[701,-558,139],[822,-658,81]],
  [[530,-326,143],[408,-510,91],[368,-682,83],[325,-770,35]]
].flatMap(route=>route.slice(1).map(([east,south,radius],index)=>{
  const [start,depth,width]=route[index],across=east-start,along=south-depth
  return {start,depth,width,across,along,slope:radius-width,inverse:1/(across**2+along**2)}
}))
function albertLake(east,south,side,rough){
  if(east<212||east>950||south<-825||south>875||side<0)return 0
  let inside=-Infinity
  for(const {start,depth,width,across,along,slope,inverse} of lakeAxes){
    const offset=east-start,position=south-depth
    const fraction=T.MathUtils.clamp((offset*across+position*along)*inverse,0,1)
    inside=Math.max(inside,width+fraction*slope-Math.hypot(offset-fraction*across,position-fraction*along))
  }
  const gunn=Math.hypot((east-669)*0.74,south+536)-53
  const mud=Math.hypot(east-389,(south+634)*0.77)-28
  return smooth(-22,21,Math.min(inside,gunn,mud)+14*(rough-0.5))
}
const corniche=[[-2600,-1240],[-2240,-1186],[-1940,-1095],[-1740,-1037],[-1560,-1086],[-1370,-1089],[-1150,-999],[-945,-844],[-699,-693],[-569,-557],[-486,-348],[-302,-306],[-127,-240],[123,-178],[280,-221],[450,-315]]
function cornicheEdge(south){
  const segment=corniche.findIndex(([depth])=>depth>south)
  const first=segment<0?corniche.length-1:Math.max(0,segment-1)
  const [start,left]=corniche[first],[end,right]=corniche[segment>0?segment:first]
  return start===end?left:T.MathUtils.lerp(left,right,(south-start)/(end-start))
}
export const rahmah={east:cornicheEdge(-1310)-91,south:-1310}
function redSea(east,south,side,rough){
  const coast=smooth(-22,24,cornicheEdge(south)-east+14*(rough-0.5))
  const port=smooth(341,414,south)*smooth(-132,0,-east)
  return Math.max(coast,port)
}
function jeddahBerth(east,south){
  if(south>401&&east>-267)return Math.PI
  const offshore=cornicheEdge(south)-east
  if(offshore<28||offshore>103||south<-2070||south>-1690&&south<-764)return null
  return Math.atan2(cornicheEdge(south+20)-cornicheEdge(south-20),40)+Math.PI/2
}
function corals(east,south){
  const offshore=cornicheEdge(south)-east
  const terrace=51+17*Math.sin(south*0.036)+23*Math.sin(south*0.011+0.86)
  const scallop=0.66+0.18*Math.sin(east*0.071+south*0.042)+0.15*Math.sin(south*0.115)
  return (1-smooth(8,terrace+36,offshore))*scallop*smooth(-2450,-2240,south)*(1-smooth(165,348,south))
}
const caspianEdge=south=>85.5+64*smooth(432,1460,south)
export const caspianTower={east:caspianEdge(1748)-12,south:1748,base:.39}
export const crescentSite={east:264,south:-365,angle:-.23}
const northSeaEdge=south=>-454+.019*south+4*Math.sin(south*.011)
function northSeaShallows(east,south){
  const offshore=northSeaEdge(south)-east
  return .59*(1-smooth(0,75,offshore))+.24*Math.exp(-(((offshore-86+9*Math.sin(south*.023))/18)**2))
}
export const herculesDocks=[
  ...[[-261,141],[-168,102],[-79,164],[24,123],[113,165]].map(([south,length])=>({east:205,south,length,angle:Math.PI/2,slips:true})),
  {east:432,south:181,length:178,angle:Math.PI,slips:false},
  {east:410,south:-380,length:126,angle:.56,slips:false}
]
function clubSite(path){
  const axis=path.get(Math.round(1958/path.step)),{rx,rz}=axis
  const origin=axis.width+5.5+quaySpan(1958)+4.32+14.9
  const center=new T.Vector4(axis.x-origin*rx,axis.z-origin*rz,rx,rz)
  const tiers=[new T.Vector4(0,0,15.2,46.3)]
  for(let floor=0;floor<4;floor++){
    const span=114-floor*12,depth=24.8-floor*2.34
    tiers.push(new T.Vector4(-floor*.94,-floor*3,depth*.5,(span-depth)*.5))
  }
  return {center,tiers,heading:-axis.yaw}
}

function fittedDocks(path){
  const edge=[]
  for(let index=Math.floor(quayStart/path.step);index<=Math.floor(quayEnd/path.step);index++){
    const sample=path.get(index)
    const width=(sample.width??path.track.width)+5.5+quaySpan(index*path.step)+4.32
    edge.push([sample.x-sample.rx*width,sample.z-sample.rz*width])
  }
  function shoreline(south,limit){
    let shore=-Infinity
    for(let index=1;index<edge.length;index++){
      const [east,depth]=edge[index-1],[next,other]=edge[index]
      if((depth>south)===(other>south))continue
      const crossing=T.MathUtils.lerp(east,next,(south-depth)/(other-depth))
      if(crossing<limit)shore=Math.max(shore,crossing)
    }
    return shore
  }
  return herculesDocks.map(dock=>{
    if(!dock.slips)return dock
    const west=Math.min(...[-2.25,0,2.25].map(offset=>shoreline(dock.south+offset,dock.east)))
    if(!Number.isFinite(west))return dock
    const east=west-.18,access=dock.east-east
    return {...dock,east,access,length:dock.length+access}
  })
}
const rowingAxis=south=>-184-.066*south
function notreDame(east,south,side,rough){
  const axis=rowingAxis(south),extent=Math.abs(south-628)
  const basin=smooth(-12,11,Math.min(61-Math.abs(east-axis),1102-extent))
  const channel=smooth(112,177,axis-east+32*rough)
  const river=smooth(32,99,-side+15*(rough-.5))*smooth(86,153,east-axis)
  return Math.max(basin,channel,river)
}
const jiadingPools=[
  [[-604,-160,-159],[-585,-168,-142],[-550,-183,-142],[-526,-144,-141]],
  [[-382,-142,-139],[-348,-193,-138],[-311,-175,-138],[-286,-166,-137],[-252,-160,-137]],
  [[-203,-160,-137],[-180,-163,-137],[-150,-171,-136],[-102,-186,-135],[-73,-139,-135]],
  [[72,-139,-133],[108,-192,-133],[138,-183,-132],[173,-170,-132],[213,-149,-131],[234,-135,-133]]
]
function jiadingBank(east,south){
  if(south> -79||south< -240||east< -658||east>289)return 1000
  const zone=east< -493?0:east< -228?1:east<0?2:3
  return sectionBank(jiadingPools[zone],south,east)
}
function jiadingLake(east,south,side,rough){
  if(south<0)return smooth(-9,8,-jiadingBank(east,south)+3*(rough-.5))
  const border=Math.hypot(Math.max(0,Math.abs(east+10)-190),Math.max(0,Math.abs(south-141)-19))
  return 1-smooth(39,61,border+9*(rough-.5))
}
function sectionBank(sections,across,depth){
  const reach=Math.max(sections[0][0]-depth,depth-sections.at(-1)[0])
  if(reach>54)return reach
  const upper=sections.findIndex(([edge])=>depth<=edge)
  const index=upper===-1?sections.length-1:Math.max(1,upper)
  const [from,left,right]=sections[index-1],[to,otherLeft,otherRight]=sections[index]
  const blend=T.MathUtils.clamp((depth-from)/(to-from),0,1)
  return Math.max(reach,T.MathUtils.lerp(left,otherLeft,blend)-across,across-T.MathUtils.lerp(right,otherRight,blend))
}

function interlagosLake(track,path){
  const entry=track.landmarks[3].entry
  const axis=path.get(Math.round((entry-13)/path.step))
  const east=axis.x+axis.rz*250-axis.rx*134,south=axis.z-axis.rx*250-axis.rz*134
  const sections=[[-150,-51,-19],[-143,-53,12],[-126,-54,16],[-111,-54,34],[-86,-60,33],
    [-65,-60,37],[-43,-56,42],[-14,-52,52],[23,-42,59],[46,-42,63],[77,-39,69],
    [115,-27,76],[124,-23,72],[140,-6,71],[149,9,56]]
  function bank(across,depth){
    const horizontal=across-east,vertical=depth-south
    if(Math.abs(horizontal)>228||Math.abs(vertical)>228)return 1000
    const along=horizontal*axis.rz-vertical*axis.rx
    const side=horizontal*axis.rx+vertical*axis.rz
    return sectionBank(sections,side,along)
  }
  return {
    tint:0x407267,shelf:59,site:{east,south},bank,
    basin:(across,depth,side,rough)=>smooth(-13,12,-bank(across,depth)+7*(rough-.5)),
    reserved:(across,depth)=>bank(across,depth)<27
  }
}
function regatasBank(east,south){
  const along=-south-575
  const axis=565-.245*along+29*Math.sin(along*.0061)
  const radius=77+67*smooth(170,716,along)-13*Math.cos(along*.012)
  return Math.hypot(east-axis,Math.max(0,11-along,along-1020))-radius
}
function jacarepaguaBank(east,south){
  const shore=851+.39*south+90*smooth(-170,331,south)+49*Math.sin(.009*south)
  const cove=129+173*smooth(-645,-284,south)+41*Math.cos(south*.007)
  const bar=40+65*smooth(-249,310,south)
  const edge=Math.max(shore-east,east-shore-cove,-928-south,south-609)
  const island=Math.hypot((east-1180)*.66,south-50)-bar
  return Math.max(edge,-island)
}
function suzukaBank(east,south){
  const along=south+277,across=east-94
  const infield=Math.hypot((across+.33*along)*1.49,along*.79)-40
  const outer=Math.hypot((east-176)*.8,(south+814)*1.24)-59
  const nishinomiya=Math.hypot(east+130-.58*(south+923),(south+923)*.73)-38
  return Math.min(infield,outer,nishinomiya)
}
function brickyardCrossing(track,path){
  const segment=track.oval?1:6,side=track.oval?1:-1
  const station=(track.landmarks[segment].exit+track.landmarks[segment+1].entry)*.5
  const axis=path.get(Math.round(station/path.step))
  const across=-side*axis.rx,along=-side*axis.rz
  const inset=(east,south)=>(east-axis.x)*across+(south-axis.z)*along
  const offset=(east,south)=>(south-axis.z)*across-(east-axis.x)*along
  const site={axis,across,along,greens:[[205,-228],[249,177],[149,-11],[106,-212]]}
  function park(east,south){
    const width=inset(east,south),depth=offset(east,south)
    return smooth(28,83,width)*(1-smooth(307,358,width))*(1-smooth(366,430,Math.abs(depth)))
  }
  function basin(east,south,side,rough){
    const width=inset(east,south),depth=offset(east,south)
    if(width<75||width>330||Math.abs(depth)>365)return 0
    const lake=30-Math.hypot(width-144,(depth+303)*.82)
    const creek=21-Math.hypot(width-286-5*Math.sin(depth*.051),Math.max(0,Math.abs(depth-41)-152))
    return smooth(-14,10,Math.max(lake,creek)+7*(rough-.5))
  }
  return {site,park,basin,tint:0x4a6a61,shelf:62,waterHeight:-2.35,reserved:(east,south)=>park(east,south)>.56}
}
const jiadingAxis=140
export const jiadingPlots=Array.from({length:5},(_,wing)=>[-1,1].map(side=>({
  east:-170+wing*80+side*6,south:jiadingAxis+side*(33+5*Math.cos(wing*2.43)),width:36+2*(wing%2),side,wing
}))).flat()
function santernoAxis(south){
  const offset=south+608
  return 12+offset*.16-.71*Math.max(0,-offset-185)+11*Math.sin(offset*.009)+23*Math.sin(offset*.004)
}
function santernoBank(east,south){
  const width=23+5*Math.cos(south*.012)+7*smooth(800,1230,-south)
  return Math.abs(east-santernoAxis(south))-width
}
function sepangPonds(){
  const upper=[[-696,117,122],[-682,106,143],[-651,96,182],[-625,87,187],[-590,91,190],[-564,97,163],[-546,105,136],[-530,111,119]]
  const east=[[-521,568,579],[-493,536,591],[-453,534,607],[-431,532,621],[-411,531,610],[-374,528,575],[-357,526,554],[-314,524,531]]
  const west=[[-508,-384,-376],[-482,-415,-308],[-456,-431,-290],[-434,-449,-295],[-391,-465,-339],[-350,-477,-383],[-327,-490,-401],[-304,-467,-417],[-262,-463,-459]]
  const bank=(across,depth)=>{
    if(depth>840&&depth<1050)return Math.hypot((across-100)*.86,depth-955-(across-100)*.69)-22
    if(depth< -765||depth> -197)return 1000
    if(across< -216)return sectionBank(west,across,depth)
    if(across>440)return sectionBank(east,across,depth)
    return sectionBank(upper,across,depth)
  }
  const areas=[[-522,-548,-244,-216],[50,-735,227,-490],[487,-553,655,-272],[49,901,152,1016]]
  return {site:{areas},tint:0x486d50,shelf:66,waterHeight:-12.9,bank,
    basin:(across,depth,side,rough)=>smooth(-11,11,-bank(across,depth)+7*(rough-.5)),
    reserved:(across,depth)=>bank(across,depth)<18}
}

function watkinsPonds(wet){
  const upper=[[-336,426,429],[-329,414,439],[-323,412,442],[-318,414,443],[-315,425,444],[-311,436,446],[-305,440,443]]
  const lower=[[-416,404,405],[-411,400,410],[-406,401,414],[-400,403,418],[-392,403,418],[-385,407,419],[-382,414,416]]
  const bank=(east,south)=>{
    if(east<335||east>510||south< -475||south> -246)return 1000
    return Math.min(sectionBank(upper,east,south),sectionBank(lower,east,south))
  }
  const levelAt=(east,south)=>-35.8+smooth(-378,-348,south)*3.9+(wet?.62:0)
  const setback=wet?0:3
  return {site:{bounds:[380,-438,467,-286],levelAt},tint:wet?0x68734b:0x605d3a,shelf:63,waterHeight:-35.8,
    bank:(east,south)=>bank(east,south)+setback,
    basin:(east,south,side,rough)=>smooth(-5,5,-bank(east,south)-setback+2*(rough-.5)),
    reserved:(east,south)=>bank(east,south)<10}
}

function lagunaPonds(wet){
  const main=[[-204,-262,-254],[-191,-308,-175],[-170,-300,-188],[-141,-288,-202],[-120,-276,-216],[-116,-250,-240]]
  const west=[[-285,-354,-299],[-257,-356,-304],[-241,-334,-304],[-223,-324,-287],[-201,-319,-274],[-186,-305,-260]]
  const east=[[-242,-207,-192],[-233,-217,-186],[-212,-210,-172],[-202,-214,-168],[-188,-236,-177]]
  const north=[[-302,-267,-247],[-294,-286,-237],[-286,-299,-229],[-273,-248,-215],[-260,-239,-208],[-248,-224,-215]]
  const spur=[[-161,-374,-348],[-150,-386,-345],[-122,-372,-330],[-101,-361,-322],[-90,-350,-315],[-73,-337,-297],[-67,-324,-317]]
  const south=[[-107,-278,-270],[-97,-284,-245],[-89,-304,-263],[-79,-317,-284],[-71,-330,-305]]
  const bank=(across,depth)=>{
    if(across< -451||across> -100||depth< -365||depth>47)return 1000
    const pocket=Math.hypot((across+244)*.64,depth+32+(across+244)*.29)-13
    return Math.min(pocket,sectionBank(main,across,depth),sectionBank(west,across,depth),sectionBank(east,across,depth),
      sectionBank(north,across,depth),sectionBank(spur,across,depth),sectionBank(south,across,depth))
  }
  const setback=wet?0:11
  return {site:{bounds:[-410,-330,-140,2],summerMargin:setback},tint:wet?0x657452:0x806e47,shelf:65,waterHeight:wet?-8.8:-9.6,
    bank:(across,depth)=>bank(across,depth)+setback,
    basin:(across,depth,side,rough)=>smooth(-8,8,-bank(across,depth)-setback+5*(rough-.5)),
    reserved:(across,depth)=>bank(across,depth)<21}
}

function austinPonds(){
  const west=[[325,-934,-920],[361,-958,-865],[411,-940,-829],[456,-913,-791],
    [505,-931,-778],[552,-929,-774],[586,-947,-778],[596,-922,-861]]
  const east=[[607,-378,-333],[620,-389,-216],[638,-482,-249],[660,-478,-304],
    [687,-421,-332],[715,-392,-367]]
  const bank=(across,depth)=>{
    if(across< -1015||across> -135||depth<253||depth>795)return 1000
    const pocket=Math.hypot((across+430)*1.31,depth-350)-23
    return Math.min(pocket,sectionBank(west,across,depth),sectionBank(east,across,depth))
  }
  const areas=[[-992,286,-713,633],[-537,565,-178,751],[-489,292,-377,410]]
  return {site:{areas},tint:0x556753,shelf:64,waterHeight:-10.1,bank,
    basin:(across,depth,side,rough)=>smooth(-10,12,-bank(across,depth)+(rough-.5)*8),
    reserved:(across,depth)=>bank(across,depth)<22}
}

function lakeLloyd(track,path){
  const axis=path.get(Math.round(track.length*.5/path.step))
  const across=(east,south)=>(axis.x-east)*axis.rx+(axis.z-south)*axis.rz
  const along=(east,south)=>(east-axis.x)*axis.rz-(south-axis.z)*axis.rx
  const bank=(east,south)=>{
    const station=along(east,south),depth=across(east,south)
    const edge=Math.abs(depth-170-.004*station)-45
    const tip=Math.abs(station+36)-430
    return Math.hypot(Math.max(0,edge),Math.max(0,tip))-36
  }
  const point=(station,depth)=>[axis.x+station*axis.rz-depth*axis.rx,axis.z-station*axis.rx-depth*axis.rz]
  const [east,south]=point(-36,170)
  const front=path.get(0),outside=across(front.x,front.z)+120
  const apron={station:397,depth:392,span:552,width:361}
  const site={axis,point,across,along,east,south,apron,bounds:[east-112,south-484,east+112,south+484]}
  return {site,bank,shelf:66,waterHeight:axis.y-2.52,tint:0x376762,
    basin:(east,south,side,rough)=>smooth(-10,9,-bank(east,south)+3*(rough-.5)),
    reserved:(east,south)=>{
      const depth=across(east,south),station=along(east,south)
      return (depth>42&&depth<outside&&Math.abs(station)<666)||(depth<0&&station> -545&&station<716)
    }}
}

function woodlandStream(site){
  const {apex,across,along,course,level,start,end}=site
  function valley(east,south){
    const horizontal=east-apex.x,vertical=south-apex.z
    const distance=horizontal*across+vertical*along
    if(distance<start-57||distance>end+54)return
    const margin=Math.abs(horizontal*along-vertical*across-course(distance))
    if(margin>93)return
    const offset=Math.max(start-distance,distance-end,0)
    const bank=Math.hypot(margin,offset)
    if(bank>93)return
    return {bank,height:level(distance)}
  }
  return {basin:()=>0,site,valley,reserved:(east,south)=>valley(east,south)?.bank<site.clearance}
}

function lambroValley(track,path){
  const turn=path.get(Math.round(track.landmarks[6].entry/path.step))
  const across=Math.sin(.096),along=Math.cos(.096)
  const apex={x:turn.x+199*along,z:turn.z-199*across,y:turn.y}
  const course=distance=>27*Math.sin(distance*.021-2.1)+9*Math.sin(distance*.041)-76*smooth(232,526,distance)+57*(1-smooth(-326,-215,distance))
  const level=distance=>apex.y-5.17-distance*.0045
  const width=distance=>6.2+.68*Math.sin(distance*.037)+.46*Math.cos(distance*.093)
  return woodlandStream({apex,across,along,course,level,width,start:-477,end:521,clearance:15})
}

function rougeValley(track,path){
  const station=track.landmarks[1].distance,apex=path.get(Math.round(station/path.step))
  const heading=Math.atan2(apex.rz,apex.rx)-.32
  const across=Math.cos(heading),along=Math.sin(heading)
  const course=distance=>.24*distance+.00071*distance*distance+13*Math.sin(distance*.022)+6*Math.sin(distance*.046)
  const level=distance=>apex.y-1.67-distance*.0035
  const width=distance=>3.1+.42*Math.cos(distance*.073)+.69*Math.sin(distance*.027)
  return woodlandStream({apex,across,along,course,level,width,start:-348,end:318,clearance:11,culvert:true})
}

function maisonBlanche(track,path){
  const corner=name=>path.get(Math.round(track.landmarks.find(mark=>mark.name===name).distance/path.step))
  const bend=corner('Pont'),lake=corner('Karting')
  const site={east:bend.x-111*bend.rx,south:bend.z-111*bend.rz,angle:-bend.yaw}
  const east=lake.x-114*lake.rx-44*lake.rz,south=lake.z-114*lake.rz+44*lake.rx
  function camp(across,along){
    const width=(across-site.east)*bend.rx+(along-site.south)*bend.rz
    const depth=(across-site.east)*bend.rz-(along-site.south)*bend.rx
    return (1-smooth(58,92,Math.abs(width)))*(1-smooth(86,115,Math.abs(depth)))
  }
  function basin(across,along,side,rough){
    const width=(across-east)*lake.rx+(along-south)*lake.rz
    const depth=(across-east)*lake.rz-(along-south)*lake.rx
    return 1-smooth(12,33,Math.hypot(width,depth*1.32)+7*(rough-.5))
  }
  const reserved=(across,along)=>camp(across,along)>.17||Math.hypot(across-east,along-south)<42
  return {site,camp,basin,reserved,waterHeight:lake.y-3.67,tint:0x4a7264,shelf:61}
}
const districts={
  JP:{tint:0x466c5b,shelf:63,bank:suzukaBank,site:{areas:[[-222,-999,-43,-833],[76,-897,271,-729],[23,-356,166,-187]]},waterHeight:-14.1,
    basin:(east,south,side,rough)=>smooth(-14,12,-suzukaBank(east,south)+9*(rough-.5)),reserved:(east,south)=>suzukaBank(east,south)<10},
  AR:{tint:0x46726a,shelf:79,bank:regatasBank,site:{bounds:[195,-1330,780,-459]},
    basin:(east,south,side,rough)=>smooth(-18,15,-regatasBank(east,south)+15*(rough-.5)),reserved:(east,south)=>regatasBank(east,south)<16},
  BR2:{tint:0x416c62,shelf:84,bank:jacarepaguaBank,site:{bounds:[370,-953,1520,627]},
    basin:(east,south,side,rough)=>smooth(-21,17,-jacarepaguaBank(east,south)+21*(rough-.5)),reserved:(east,south)=>jacarepaguaBank(east,south)<24},
  IT2:{tint:0x4b776f,shelf:62,bank:santernoBank,river:santernoAxis,site:{bounds:[-811,-1670,338,934],river:santernoAxis},
    basin:(east,south,side,rough)=>smooth(-18,13,-santernoBank(east,south)+9*(rough-.5)),reserved:(east,south)=>santernoBank(east,south)<23},
  NL:{tint:0x446b78,edge:northSeaEdge,shoals:northSeaShallows,basin:(east,south,side,rough)=>smooth(-25,21,northSeaEdge(south)-east+8*(rough-.5))},
  MC:{marina:true,tint:0x14578b,basin:(east,south,side)=>smooth(59,97,east)*smooth(-350,-285,east*0.67+south)*smooth(-246,-170,-south)*smooth(0,10,-side),reserved:(east,south)=>east>102&&south<264&&east*0.67+south>-339},
  AZ:{shelf:87,tint:0x357783,edge:caspianEdge,basin:(east,south)=>smooth(-25.5,25.5,east-caspianEdge(south)),
    reserved:(east,south)=>Math.hypot(east+300,south-2580)<144||south>25&&south<2075&&east>caspianEdge(south)-55&&east<caspianEdge(south)+25||Math.hypot(east-crescentSite.east,south-crescentSite.south)<149||east>61&&east<230&&Math.abs(south-crescentSite.south)<32},
  SG:{marina:true,shelf:70,tint:0x246e75,basin:marinaBay,
    reserved:(east,south)=>east>-795&&east<44&&south>427&&south<745},
  AU:{shelf:76,tint:0x486c6b,basin:albertLake,reserved:(east,south)=>Math.abs(east-791)<120&&Math.abs(south+722)<113},
  AE:{marina:true,shelf:72,tint:0x258893,basin:yasBasin,reserved:(east,south)=>Math.hypot(east+429,south-546)<100||(east>-851&&east<-476&&south>487&&south<809)},
  US2:{basin:()=>0,reserved:(east,south)=>east>775&&east<994&&south>-654&&south< -510||Math.abs(east+183)<135&&Math.abs(south-25)<159},
  US3:{basin:()=>0,reserved:(east,south)=>Math.hypot(east+1024,south+773)<116},
  CN:{basin:jiadingLake,shelf:64,tint:0x45756c,waterHeight:-1.92,bank:jiadingBank,
    site:{bounds:[-640,-227,270,-105]},reserved:(east,south)=>jiadingBank(east,south)<24||Math.abs(east+890)<151&&Math.abs(south+476)<99||Math.abs(east+10)<271&&Math.abs(south-141)<109||east> -628&&east<315&&south> -238&&south< -53||Math.abs(east+224)<36&&south> -331&&south< -231},
  CA:{tint:0x356c7c,shelf:92,basin:notreDame,heading:(east,south)=>east<rowingAxis(south)+96?null:0.21,
    rowing:(east,south)=>Math.abs(east-rowingAxis(south))<63&&Math.abs(south-628)<1102},
  SA:{tint:0x217a89,marina:true,shelf:63,basin:redSea,heading:jeddahBerth,shoals:corals,
    reserved:(east,south)=>east<rahmah.east+146&&Math.abs(south-rahmah.south)<55}
}

function portFrontage(path){
  const sites=[[1848,6,6,0xf4e6c9,0x356577],[1885,7,8,0xeac5a1,0x98462d],
    [1925,6,5,0xffefd4,0x577459],[1960,5,7,0xe6d8bf,0x305369],
    [2868,5,4,0xf2d8bd,0x894034],[2905,6,5,0xffedcc,0x34726c]]
  const buildings=sites.map(([station,bays,floors,tone,fabric])=>{
    const point=path.get(Math.round(station/path.step)),cross=26,span=bays*4.48
    const east=point.x+cross*point.rx,south=point.z+cross*point.rz
    return {point,east,south,span,bays,floors,tone,fabric}
  })
  const overlaps=(east,south,margin=16)=>buildings.some(site=>{
    const across=east-site.east,along=south-site.south,{rx,rz}=site.point
    const lateral=Math.max(0,Math.abs(across*rx+along*rz)-9.25)
    const depth=Math.max(0,Math.abs(across*rz-along*rx)-site.span*.5-.55)
    return lateral*lateral+depth*depth<margin*margin
  })
  return {buildings,overlaps,club:clubSite(path)}
}

export function waterfront(track,path,wet=false){
  if(track.id==='MC'&&path){
    const site=portFrontage(path)
    return {...districts.MC,docks:fittedDocks(path),site,
      reserved:(east,south)=>districts.MC.reserved(east,south)||site.overlaps(east,south)}
  }
  if(track.id==='US5')return watkinsPonds(wet)
  if(track.id==='US9')return lagunaPonds(wet)
  if(track.id==='MY')return sepangPonds()
  if(track.id==='US')return austinPonds()
  if(track.id==='US7'&&path)return lakeLloyd(track,path)
  if(track.id==='IT'&&path)return lambroValley(track,path)
  if(track.id==='BE'&&path)return rougeValley(track,path)
  if(track.id==='FR'&&path)return maisonBlanche(track,path)
  if((track.id==='US4'||track.id==='US6')&&path)return brickyardCrossing(track,path)
  if(track.id==='BR'&&path)return interlagosLake(track,path)
  if(track.id==='RU'&&path){
    const arc=track.landmarks[2],sample=path.get(Math.round(arc.distance/path.step))
    const east=sample.x-sample.rx*arc.radius,south=sample.z-sample.rz*arc.radius
    const corner=path.get(Math.round(track.landmarks[5].distance/path.step))
    const arena={east:corner.x+corner.rx*164,south:corner.z+corner.rz*164,angle:-corner.yaw,base:corner.y+0.84}
    const stadium={east:east-351,south:south+188,angle:-1.08,base:sample.y+.37}
    const bank=(across,depth)=>across-east+666+.19*(depth-south)+8*Math.sin(depth*.017)
    const reserved=(across,depth)=>bank(across,depth)<48||Math.hypot(across-east,depth-south)<arc.radius+38||Math.hypot(across-arena.east,depth-arena.south)<173||Math.hypot(across-stadium.east,depth-stadium.south)<165
    const basin=(across,depth,side,rough)=>smooth(-21,17,-bank(across,depth)+7*(rough-.5))
    const shoals=(across,depth)=>.5*(1-smooth(0,73,-bank(across,depth)))
    return {basin,tint:0x246487,bank,shoals,site:{east,south,angle:-sample.yaw,base:sample.y-0.24,arena,stadium},reserved}
  }
  if(track.id==='CA'&&path){
    const station=track.landmarks[12].entry-205
    const anchor=path.get(Math.round(station/path.step))
    const east=anchor.x+anchor.rx*161,south=anchor.z+anchor.rz*161
    return {...districts.CA,site:{east,south,angle:-anchor.yaw},reserved:(across,depth)=>Math.abs(across-east)<88&&Math.abs(depth-south)<124||Math.abs(across-rowingAxis(depth))<81&&Math.abs(depth-628)<1122}
  }
  if(districts[track.id]?.basin)return districts[track.id]
  if(track.id==='A01')return {shelf:84,tint:0x477d8d,basin:(east,south,side,rough)=>smooth(34,102,side+27*(rough-0.5))}
}

const facades=new Map()
export function waterfrontMaps(){
  return [...facades.values(),hullShade,rushes,visitors,limestone,pavingGrain,leaves,bayGlass]
}

function skin(warm){
  if(facades.has(warm))return facades.get(warm)
  const random=generator(34173),decor=generator(436824)
  const map=texture(512,512,ctx=>{
    const gradient=ctx.createLinearGradient(0,0,0,512)
    gradient.addColorStop(0,warm?'#fff9e9':'#daeaf5');gradient.addColorStop(1,warm?'#9f988f':'#4e687d')
    ctx.fillStyle=gradient;ctx.fillRect(0,0,512,512)
    for(let row=0;row<16;row++){
      const top=row*32
      ctx.fillStyle='#11203468';ctx.fillRect(0,top,512,8)
      for(let col=0;col<12;col++){
        const left=Math.round(col*512/12)
        ctx.fillStyle=random()<0.6?'#132c44ba':'#32455868'
        if(warm){
          ctx.fillRect(left+9,top+5,25,25)
          ctx.fillStyle='#0c141f70';ctx.fillRect(left+9,top+5,25,3);ctx.fillRect(left+9,top+5,2,23)
          ctx.fillStyle='#c3cdc7a6';ctx.fillRect(left+21,top+5,2,24)
          if(random()<0.4){ctx.fillStyle='#f4dac7c4';ctx.fillRect(left+9,top+5,25,4+random()*17)}
          if(decor()<.31){
            const shade=decor()<.62?'#445849':'#47606b'
            for(const side of [2,34]){
              ctx.fillStyle=shade;ctx.fillRect(left+side,top+5,7,24)
              ctx.fillStyle='#cadbbe55'
              for(let step=7;step<29;step+=3)ctx.fillRect(left+side+1,top+step,5,1)
            }
          }
          if(random()<0.18){
            const width=7+random()*12
            ctx.fillStyle='#674637';ctx.fillRect(left+4,top+25,width,4)
            for(let plant=0;plant<11;plant++){
              ctx.fillStyle=decor()<.51?'#445838':'#597344'
              ctx.beginPath();ctx.arc(left+4+decor()*width,top+21+decor()*3,1.3+decor()*2.55,0,Math.PI*2);ctx.fill()
            }
          }
        }else{
          ctx.fillRect(left+1,top+1,40,29)
          // Bake the reveal, interior partitions and roller shades into the
          // existing mipmapped facade so distant panes share a single sample.
          ctx.fillStyle='#122e4666';ctx.fillRect(left+1,top+1,40,3)
          if(decor()<.45){
            const drop=4+Math.floor(decor()*16)
            ctx.fillStyle=decor()<.34?'#f3e5c24e':'#b1d5e341'
            ctx.fillRect(left+2,top+3,38,drop)
            ctx.fillStyle='#1a384857';ctx.fillRect(left+2,top+3+drop,38,1)
          }
          ctx.fillStyle='#17354c7d';ctx.fillRect(left+20,top+2,2,27)
          ctx.fillStyle='#d9eff765';ctx.fillRect(left+22,top+2,1,27)
          ctx.fillRect(left+2,top+28,38,1)
        }
      }
      ctx.fillStyle=warm?'#dce1ed91':'#8cb5d341';ctx.fillRect(0,top+22,512,9)
      ctx.fillStyle='#f3f3ee';ctx.fillRect(0,top+30,512,warm?2:1)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  facades.set(warm,map);return map
}

function curtainWall(detailed){
  const glass=new T.MeshStandardMaterial({map:skin(false),vertexColors:true,metalness:.39,roughness:.19,side:T.DoubleSide})
  if(!detailed)return glass
  glass.customProgramCacheKey=()=>'tower-glazing'
  glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 panelCoordinate=vMapUv*vec2(12.,16.);
      vec2 cell=fract(panelCoordinate),pixel=fwidth(panelCoordinate);
      vec2 mullion=1.-smoothstep(vec2(.018,.036),vec2(.042,.075)+pixel*.4,min(cell,1.-cell));
      vec2 fade=1.-smoothstep(vec2(.21),vec2(.69),pixel);
      float frame=max(mullion.x*fade.x,mullion.y*fade.y);
      float shade=fract(sin(dot(floor(panelCoordinate),vec2(5.47,12.961)))*2512.13);
      diffuseColor.rgb*=1.+(shade-.5)*.24*fade.x*fade.y;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.37,.44,.48),.65*frame);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor+=.24*frame+shade*.07*fade.x*fade.y;`)
  }
  return glass
}

function towers(scene,flame,land,block,settings){
  const coords=[],uv=[],indices=[],shades=[],seams=[],detailed=settings.quality>.8
  function column(east,base,south,width,height,bend,tint,heading=0,floors=height/3.69){
    const start=coords.length/3,steps=flame?64:40,faces=(flame?48:24)*(detailed?2:1)
    const cosine=Math.cos(heading),sine=Math.sin(heading)
    const color=new T.Color(tint)
    for(let level=0;level<=steps;level++){
      const ratio=level/steps
      const scale=flame?0.039+Math.pow(1-ratio,0.51)*(0.94+ratio*0.8):1-ratio*0.43
      const offset=flame?bend*(Math.sin(ratio*Math.PI)*0.45-ratio**3):0
      const first=coords.length/3
      seams.push([first,first+faces])
      for(let side=0;side<=faces;side++){
        const phase=side/faces*Math.PI*2,angle=phase+(flame?0:ratio*1.87)
        const thickness=flame?1:0.91+0.096*Math.cos(3*phase)
        const radius=width*scale*thickness
        const across=offset+Math.cos(angle)*radius,depth=Math.sin(angle)*radius*(flame?0.59:1)
        coords.push(east+across*cosine+depth*sine,base+ratio*height,south+depth*cosine-across*sine)
        uv.push(side/faces*6,ratio*floors/16)
        const value=flame&&side%(faces/2)===0?1.6:0.8+0.19*Math.cos(phase)+ratio*0.26
        shades.push(color.r*value,color.g*value,color.b*value)
        if(level&&side){
          const index=start+level*(faces+1)+side
          indices.push(index,index-1,index-faces-1,index-1,index-faces-2,index-faces-1)
        }
      }
    }
    const top=start+steps*(faces+1),cap=coords.length/3
    for(let side=0;side<faces;side++){
      const index=(top+side)*3
      coords.push(coords[index],coords[index+1],coords[index+2]);uv.push(.5,.5)
      shades.push(.45,.51,.55)
      if(side>=2)indices.push(cap,cap+side,cap+side-1)
    }
  }
  if(flame){
    const sites=[[-386,2558,31,165,25,0x92b4c7,-0.57,34],[-294,2615,32,182,29,0x87aabe,0.21,33],[-220,2524,29,161,24,0xa4c1ca,1.27,32]]
    for(const [east,south,width,height,bend,tone,angle,floors] of sites){
      const base=land.groundAt(east,south)+2.2
      const foot=land.footing(east,south,width*2.25,width*1.39,angle)
      block(east,(base+foot)/2,south,width*2.25,base-foot,width*1.39,0xb5aa94,angle,'stone')
      block(east,base-0.44,south,width*2.3,0.9,width*1.43,0xf0eada,angle)
      column(east,base,south,width,height,bend,tone,angle,floors)
    }
  }else column(-889,-7,-479,29,138,0,0xb8d0e3)
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(coords,3));shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setAttribute('color',new T.Float32BufferAttribute(shades,3));shape.setIndex(indices);shape.computeVertexNormals()
  const normals=shape.attributes.normal,first=new T.Vector3(),last=new T.Vector3()
  for(const [start,end] of seams){
    first.fromBufferAttribute(normals,start).add(last.fromBufferAttribute(normals,end)).normalize()
    normals.setXYZ(start,first.x,first.y,first.z);normals.setXYZ(end,first.x,first.y,first.z)
  }
  scene.add(new T.Mesh(shape,curtainWall(detailed)))
}

function terraceRails(scene,rows,settings){
  if(!rows.length)return
  const positions=[],colors=[],normals=[],indices=[],detail=[]
  const color=new T.Color()
  function strip(first,last,normal,shade,inside,target){
    color.setHex(shade)
    for(let side=0;side<4;side++){
      const start=positions.length/3,angle=side*Math.PI*.5
      const outward=inside?-1:1
      const east=normal?0:Math.round(Math.sin(angle))*outward,south=normal?0:Math.round(Math.cos(angle))*outward
      for(const end of [-1,1])for(const [rise,width,depth] of [first,last]){
        const across=side%2?1:end,along=side%2?end:1
        const sign=side<2?1:-1
        positions.push(sign*across*(.5-width/40),rise,sign*along*(.5-depth/34))
        normals.push(east,normal,south);colors.push(color.r,color.g,color.b)
      }
      const emit=side%2===0?outward:-outward
      if(emit>0)target.push(start,start+2,start+1,start+2,start+3,start+1)
      else target.push(start,start+1,start+2,start+2,start+1,start+3)
    }
  }
  strip([.17,0,0],[1.09,0,0],0,0xdad4c6,false,indices)
  strip([1.09,-.05,-.05],[1.21,-.05,-.05],0,0x645f55,false,indices)
  strip([1.21,-.05,-.05],[1.21,.37,.37],1,0x645f55,false,indices)
  strip([1.09,-.05,-.05],[1.09,0,0],-1,0x645f55,true,detail)
  strip([1.09,.32,.32],[1.09,.37,.37],-1,0x645f55,true,detail)
  strip([.17,.32,.32],[1.09,.32,.32],0,0xdad4c6,true,detail)
  strip([1.09,.37,.37],[1.21,.37,.37],0,0x645f55,true,detail)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.Int8BufferAttribute(normals,3))
  geometry.setAttribute('color',new T.Uint8BufferAttribute(colors.map(value=>Math.round(value*255)),3,true))
  geometry.setIndex(indices.concat(detail))
  const coating=new T.MeshStandardMaterial({vertexColors:true})
  coating.onBeforeCompile=shader=>{
    shader.uniforms.balconyRain={value:Number(settings.wet)}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec4 balustrade;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      bool sidePanel=abs(normal.x)>.5;
      float width=sidePanel?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz);
      float panels=floor(width/2.45+.5);
      float along=sidePanel?position.z:position.x;
      float seed=fract(dot(instanceMatrix[3].xyz,vec3(.0281,.141,.0749)));
      balustrade=vec4((along+.5)*panels,width/panels,position.y,seed);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float balconyRain;
      varying vec4 balustrade;`).replace('#include <color_fragment>',`#include <color_fragment>
      float coping=1.-step(.35,vColor.r);
      float drop=1.09-balustrade.z;
      float span=balustrade.x*balustrade.y;
      float pixel=max(.001,max(fwidth(span),fwidth(drop)));
      float detail=1.-smoothstep(.059,.31,pixel);
      float seam=abs(fract(balustrade.x+.5)-.5)*balustrade.y;
      float groove=(1.-smoothstep(.004,.016+.52*pixel,seam))*detail;
      float batchTint=fract(floor(balustrade.x)*.371+balustrade.w);
      float runoff=(1.-smoothstep(.02,.12+pixel,seam))*(1.-smoothstep(.07,.96,drop))*detail;
      float shade=(1.-smoothstep(.008,.18,drop))+.57*smoothstep(.73,.92,drop);
      float damp=balconyRain*(.092+.14*runoff);
      float finish=1.-.23*shade-.29*groove-.11*runoff-damp+.072*(batchTint-.5)*detail;
      diffuseColor.rgb*=mix(finish,1.-.083*groove,coping);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(.84-1.53*damp,.46-.21*balconyRain,coping);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=mix(.016,.58,coping);`)
  }
  const mesh=new T.InstancedMesh(geometry,coating,rows.length)
  const matrix=new T.Object3D()
  rows.forEach(([east,up,south,width,depth,angle],index)=>{
    matrix.rotation.y=angle;matrix.position.set(east,up,south);matrix.scale.set(width,1,depth);matrix.updateMatrix()
    mesh.setMatrixAt(index,matrix.matrix)
  })
  mesh.name='monaco-balconies';mesh.receiveShadow=true
  geometry.setDrawRange(0,indices.length)
  scene.add(mesh)
  const interior=geometry.clone().setIndex(detail)
  interior.setDrawRange(0,detail.length)
  const lining=new T.InstancedMesh(interior,coating,rows.length)
  lining.name='monaco-balcony-lining';lining.receiveShadow=true
  lining.instanceMatrix.array.set(mesh.instanceMatrix.array)
  nearbyInstances(scene,lining,1,settings.quality>=2?135:81)
}

function balconyFlowers(scene,rows,wet,timer){
  const mounts=[]
  for(const [east,level,south,width,depth,angle] of rows){
    const random=generator(1+siteSeed(east+level,south-level)%2147483646)
    const sine=Math.sin(angle),cosine=Math.cos(angle)
    for(const side of [-1,1]){
      if(random()>.41)continue
      const along=side*(depth*.5-.075),across=(random()-.5)*(width-2.7)
      const mount=new T.Matrix4().makeRotationY(angle+(side<0?Math.PI:0))
      mount.scale(new T.Vector3(.78+random()*.56,1,1))
      mounts.push(mount.setPosition(east+across*cosine+along*sine,level+1.21,south+along*cosine-across*sine))
    }
  }
  if(!mounts.length)return
  const positions=[],colors=[],indices=[],detail=[],shade=new T.Color(),random=generator(338902)
  const vertex=(across,up,along,tint)=>{
    shade.setHex(tint)
    colors.push(shade.r,shade.g,shade.b)
    positions.push(across,up,along)
    return positions.length/3-1
  }
  const corners=[[-1,-1],[-1,1],[1,1],[1,-1]]
  const profile=[[.64,0,.099,0x7b422e],[.69,.223,.146,0xbd6c4c],[.724,.224,.169,0x894635],
    [.724,.28,.169,0xd58863],[.66,.28,.127,0x995039],[.66,.25,.127,0x392c20]]
  for(const [row,[span,high,depth,tint]] of profile.entries()){
    const start=positions.length/3
    for(const [index,[across,along]] of corners.entries()){
      const point=vertex(across*span,high,along*depth,tint),next=start+(index+1)%4
      if(row)indices.push(point-4,next-4,point,point,next-4,next)
    }
  }
  indices.push(0,2,1,0,3,2,20,21,22,20,22,23)
  for(let clump=0;clump<6;clump++){
    const base=-.565+clump*.226,reach=.47+random()*.116
    const root=vertex(base,.245,0,0x415b32),bud=vertex(base,reach,.081,0xe0ab59)
    const flower=clump%3===0?0xffe7da:0xcb2541
    for(let blade=0;blade<8;blade++){
      const yaw=blade*2.39996+clump*.63,cosine=Math.cos(yaw),sine=Math.sin(yaw)
      const tip=vertex(base+.21*cosine,.43+random()*.165,.216*sine,blade%2?0x7da343:0x5f8136)
      const left=vertex(base+.11*cosine-.086*sine,.39,.13*sine+.086*cosine,0x516f32)
      const right=vertex(base+.11*cosine+.086*sine,.39,.13*sine-.086*cosine,0x394d22)
      indices.push(root,left,tip,root,tip,right)
      if(blade<5){
        const turn=blade*2*Math.PI/5+clump,side=.076*Math.cos(turn),rise=.076*Math.sin(turn)
        const first=vertex(base+side-.61*rise,reach+rise*.76-.46*side,.102-rise*.57,flower)
        const last=vertex(base+side+.61*rise,reach+rise*.76+.46*side,.102-rise*.57,flower)
        detail.push(bud,first,last)
      }
    }
    if(clump%2===0){
      let stem=vertex(base,.36,.092,0x4e7631)
      for(let leaf=0;leaf<7;leaf++){
        const depth=leaf===0?.223:.25+.036*Math.sin(leaf+clump)
        const tip=vertex(base+.076*Math.sin(leaf*1.8+clump),.323-.086*leaf,depth,0x557534)
        const edge=vertex(base+(leaf%2?.119:-.119),.373-.086*leaf,depth+.038,0x719342)
        detail.push(stem,tip,edge)
        stem=tip
      }
    }
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.Uint8BufferAttribute(colors.map(value=>Math.round(value*255)),3,true))
  shape.setIndex(indices.concat(detail));packHarborNormals(shape)
  const finish=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  finish.onBeforeCompile=shader=>{
    shader.uniforms.flowerClock=timer
    shader.uniforms.flowerWind={value:new T.Vector2(rainfallWind.east,rainfallWind.south).normalize().multiplyScalar(wet?.047:.031)}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float flowerClock;
      uniform vec2 flowerWind;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      float shoot=smoothstep(.28,.53,position.y);
      float vine=smoothstep(.18,.22,position.z)*(1.-smoothstep(-.23,.33,position.y));
      float gust=.59+.22*sin(flowerClock*1.75)+.19*sin(flowerClock*.64);
      float bend=sin(dot(instanceMatrix[3].xyz,vec3(.081,.31,-.072))+position.x*4.71+flowerClock*3.84);
      vec2 drift=flowerWind*gust*(shoot+vine*1.6)*(.67+.34*bend);
      vec2 lateral=instanceMatrix[0].xz;
      transformed.x+=dot(drift,lateral)/dot(lateral,lateral);
      transformed.z+=dot(drift,instanceMatrix[2].xz);`)
  }
  const mesh=new T.InstancedMesh(shape,finish,mounts.length)
  for(const [index,mount] of mounts.entries())mesh.setMatrixAt(index,mount)
  mesh.name='monaco-balcony-flowers';mesh.receiveShadow=true
  nearbyInstances(scene,mesh,1,wet?82:119,distance=>shape.setDrawRange(0,distance<(wet?42:59)**2?shape.index.count:indices.length))
}

function awningBraces(scene,anchors,wet){
  if(!anchors.length)return
  const shape=new T.BufferGeometry(),positions=[],indices=[]
  const bar=(across,up,along,width,height,depth,angle=0)=>{
    const beam=new T.BoxGeometry(width,height,depth).rotateX(angle).translate(across,up,along)
    const start=positions.length/3
    positions.push(...beam.attributes.position.array)
    for(const slot of beam.index.array)indices.push(start+slot)
    beam.dispose()
  }
  bar(0,-.49,1.242,4.88,.07,.07)
  for(const across of [-2.21,2.21]){
    bar(across,-.687,.615,.044,.044,Math.hypot(.394,1.254),-Math.atan2(.394,1.254))
    bar(across,-.477,.012,.074,.814,.074)
  }
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setIndex(indices);packHarborNormals(shape)
  const material=new T.MeshStandardMaterial({color:0xb3b2a7,metalness:.46,roughness:wet?.27:.55})
  const mesh=new T.InstancedMesh(shape,material,anchors.length)
  for(const [index,anchor] of anchors.entries())mesh.setMatrixAt(index,anchor)
  mesh.name='monaco-awning-braces';mesh.receiveShadow=true
  nearbyInstances(scene,mesh,1,wet?52:79)
}

function terraces(scene,{plots,footing,site},block,settings,contact){
  const palette=[0xf8ecd7,0xffd3a5,0xf6ece7,0xcdbda8,0xf6dbcb,0xfff5d7]
  const roofs=[],roofColors=[],roofUv=[],footprints=[],balconies=[],anchors=[]
  const shades=[0x698076,0xd4b681,0x9d543d,0x5a7580]
  const fabric=new T.Color()
  for(const [east,level,south,distance] of plots){
    if(site.overlaps(east,south,18))continue
    const seed=siteSeed(east,south)
    const random=generator(1+seed%2147483646),detail=generator(1+(seed+13268)%2147483646)
    const angle=0.67+(random()-0.5)*0.6,width=14+random()*10,depth=12+random()*6
    const oldTown=south>218&&east>115
    const floors=oldTown?2+Math.floor(random()*4)+(seed%11===0?2:0):4+Math.floor(random()*random()*13),height=floors*3.06
    const tone=palette[Math.floor(random()*palette.length)]
    const slab=(up,across,tall,along,color,finish)=>block(east,level+up,south,across,tall,along,color,angle,finish)
    const span=width+1.4,length=depth+1.5
    footprints.push([east,south,Math.cos(angle),Math.sin(angle),(width+1.7)*0.5,(depth+2.65)*0.5])
    const foundation=level+3.1-footing(east,south,span,length,angle)
    slab(3.1-foundation/2,span,foundation,length,0xe6dac8,'stone')
    if(foundation>9&&distance<260)slab(-2.6,span+0.53,0.38,length+0.53,0xb9ad94)
    slab(height/2+2.8,width,height,depth,tone,'residence')
    slab(height+3.1,width+1.3,0.58,depth+1.4,random()<0.37||oldTown?0xb46443:0xe5dcd1)
    if(oldTown){
      const layout=generator(Math.abs(Math.round(east*6137+south*1783))+1)
      const halfWidth=width/2+0.67,halfDepth=depth/2+0.72,ridge=halfWidth-halfDepth*(.44+layout()*.42)
      const peak=halfDepth*(.29+layout()*.25)
      const shape=[[-halfWidth,-halfDepth,0],[halfWidth,-halfDepth,0],[halfWidth,halfDepth,0],[-halfWidth,halfDepth,0],[-ridge,0,peak],[ridge,0,peak]]
      const tile=new T.Color([0xc4714b,0xbb664c,0xc48a65,0xac573c][Math.abs(Math.round(east+south))%4])
      const facets=[[0,4,1,4,5,1],[1,5,2],[2,5,3,5,4,3],[3,4,0]]
      for(const [face,corners] of facets.entries()){
        const end=face%2===1,slope=Math.hypot(peak,end?halfWidth-ridge:halfDepth)
        for(const index of corners){
          const [across,along,rise]=shape[index]
          roofs.push(east+across*Math.cos(angle)+along*Math.sin(angle),level+height+3.39+rise,south+along*Math.cos(angle)-across*Math.sin(angle))
          roofColors.push(tile.r,tile.g,tile.b)
          roofUv.push(end?along:across,rise===0?slope:0)
        }
      }
      slab(height+3.38+peak,2*ridge+.29,.24,.32,0xb76142)
      if(layout()<.81){
        const aside=(layout()-.5)*ridge*1.82,shift=(layout()-.5)*halfDepth
        const anchor=east+aside*Math.cos(angle)+shift*Math.sin(angle),depth=south+shift*Math.cos(angle)-aside*Math.sin(angle)
        const cap=level+height+4.92+peak*(1-Math.abs(shift)/halfDepth)
        block(anchor,cap-1.29,depth,.87,2.58,.79,0xe6c6a8,angle)
        block(anchor,cap,depth,1.03,.21,.96,0x795e4b,angle)
      }
      continue
    }
    slab(height+4.5,width*0.58,2.9,depth*0.64,tone)
    if(distance>245)continue
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const awningColor=shades[Math.floor(detail()*shades.length)]
    for(let floor=1;floor<floors;floor+=2){
      const base=2.8+floor*3.06
      slab(base,width+1.7,0.36,depth+2.65,tone)
      if(distance>145||settings.quality<=0.8)continue
      balconies.push([east,level+base,south,width+1.6,depth+2.6,angle])
      for(const side of [-1,1]){
        if(detail()>0.45)continue
        const columns=Math.round(width/2.45),column=Math.floor(detail()*(columns-1))
        const bay=width/columns,center=(column+1)*bay-width*.5,half=bay-.05
        const mountEast=Math.fround(east+center*cosine+side*depth*.5*sine)
        const mountSouth=Math.fround(south+side*depth*.5*cosine-center*sine)
        const mountHeight=Math.fround(level+base+2.93)
        if(settings.quality>=2)anchors.push(new T.Matrix4().makeRotationY(angle+(side<0?Math.PI:0))
          .scale(new T.Vector3(half/2.44,1,1)).setPosition(mountEast,mountHeight,mountSouth))
        fabric.setHex(awningColor)
        const drape=[[0,0],[.64,.294],[1.27,.46],[1.28,.674]]
        for(let strip=0;strip<drape.length-1;strip++){
          for(const index of [0,2,1,1,2,3]){
            const edge=index%2,row=strip+(index>=2?1:0)
            const across=(edge*2-1)*half
            const [projection,drop]=drape[row]
            const along=side*projection
            roofs.push(mountEast+across*cosine+along*sine,mountHeight-drop,mountSouth+along*cosine-across*sine)
            roofColors.push(fabric.r,fabric.g,fabric.b)
            roofUv.push(edge*8,-1-row)
          }
        }
      }
    }
    if(random()<0.36)slab(height+7.8,0.16,7.6,0.16,0x737b87)
  }
  terraceRails(scene,balconies,settings)
  if(settings.quality>=2)balconyFlowers(scene,balconies,settings.wet,contact.timer)
  awningBraces(scene,anchors,settings.wet)
  if(roofs.length){
    const shape=new T.BufferGeometry()
    shape.setAttribute('position',new T.Float32BufferAttribute(roofs,3));shape.setAttribute('color',new T.Float32BufferAttribute(roofColors,3));shape.computeVertexNormals()
    shape.setAttribute('roofTile',new T.Float32BufferAttribute(roofUv,2))
    const clay=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    if(settings.quality>0.8)clay.onBeforeCompile=shader=>{
      shader.uniforms.tileRain={value:Number(settings.wet)}
      shader.uniforms.awningTime=contact.timer
      shader.uniforms.awningWind={value:new T.Vector2(rainfallWind.east,rainfallWind.south).normalize().multiplyScalar(settings.wet?.081:.053)}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute vec2 roofTile;
        uniform float awningTime;
        uniform vec2 awningWind;
        varying vec2 tileCoord;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        tileCoord=roofTile;
        if(roofTile.y< -1.){
          float motion=sin(awningTime*3.31+dot(position,vec3(.416,.21,.853)));
          float flex=roofTile.y< -3.5?1.:roofTile.y< -2.5?0.:.19;
          transformed.xz+=awningWind*flex*(.63+.37*motion);
          transformed.y+=.021*flex*motion;
        }`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        uniform float tileRain;
        varying vec2 tileCoord;`).replace('#include <color_fragment>',`#include <color_fragment>
        vec2 tilePoint=tileCoord*vec2(3.74,2.65);
        float clarity=1.-smoothstep(.12,.61,length(fwidth(tilePoint)));
        float stripePixel=max(fwidth(tileCoord.x),.001);
        if(tileCoord.y>=0.){
          float groove=sin(tilePoint.x*6.28318)*.134;
          float overlap=.19*(1.-smoothstep(.01,.16,abs(fract(tilePoint.y)-.5)));
          float firing=fract(dot(floor(tilePoint),vec2(.35177,.7035)))-.5;
          float water=tileRain*(.18+.081*clarity*cos(tilePoint.x*6.28318));
          float cap=1.-smoothstep(.01,.28,tileCoord.y);
          diffuseColor.rgb*=(1.+(groove-overlap+.12*firing)*clarity)*(1.-water)*(1.-.27*cap);
        }else{
          float coverage=1.-smoothstep(.23,1.4,stripePixel);
          float distanceToStripe=abs(mod(tileCoord.x+.5,2.)-1.);
          float stripe=1.-smoothstep(.5-.45*stripePixel,.5+.45*stripePixel,distanceToStripe);
          float border=abs(fract(tileCoord.x+.5)-.5);
          float hem=1.-smoothstep(.007,.024+stripePixel*.51,border);
          float shadow=.79+.21*smoothstep(-1.,.2,-tileCoord.y-2.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.799,.738,.584),mix(.5,stripe,coverage));
          diffuseColor.rgb*=shadow*(1.-.23*hem*coverage)*(1.-.16*tileRain);
        }`)
    }
    const roof=new T.Mesh(shape,clay)
    roof.name='monaco-terrace-roofs'
    scene.add(roof)
  }
  return footprints
}

function palaceCypresses(scene,land,settings,contact){
  if(settings.quality<=.8)return
  const wind=new T.Vector2(rainfallWind.east,rainfallWind.south).normalize().multiplyScalar(settings.wet?.16:.081)
  const breeze={timer:contact.timer,wind}
  const {groundAt,clearance,waterAt,footprints}=land
  const trees=[],high=settings.quality>=2
  const palette=[0x88a578,0x637e65,0x739465,0x617752,0x618276]
  for(const [east,south,cosine,sine,width,depth] of footprints){
    if(east<115||south<218||east>675||south>568)continue
    const random=generator(1+siteSeed(east,south,43)%2147483646)
    if(random()>.32)continue
    for(const flank of [-1,1]){
      const cross=(width+2.83+random()*1.48)*flank,center=(random()-.5)*depth
      const spacing=3.71+random()*.92,count=2+Math.floor(random()*3)
      for(let index=0;index<count;index++){
        const along=center+(index-(count-1)*.5)*spacing
        const horizontal=east+cross*cosine+along*sine,vertical=south+along*cosine-cross*sine
        const level=groundAt(horizontal,vertical),height=7.32+random()*7.3
        const radius=height*(.079+.043*random()),rotation=random()*Math.PI*2
        const tone=palette[Math.floor(random()*palette.length)]
        if(level<16||waterAt(horizontal,vertical)>.025||clearance(horizontal,vertical)<45**2)continue
        const slope=Math.hypot(groundAt(horizontal+1,vertical)-groundAt(horizontal-1,vertical),groundAt(horizontal,vertical+1)-groundAt(horizontal,vertical-1))*.5
        if(slope>.84)continue
        const overlap=footprints.some(([anchor,depth,cos,sin,wide,long])=>{
          const across=horizontal-anchor,along=vertical-depth
          return Math.abs(across*cos-along*sin)<wide+radius+.45&&Math.abs(across*sin+along*cos)<long+radius+.45
        })
        if(overlap||trees.some(tree=>Math.hypot(tree.east-horizontal,tree.south-vertical)<tree.radius+radius+.37))continue
        if(land.groves.some(([anchor,,depth])=>Math.hypot(horizontal-anchor,vertical-depth)<3.85))continue
        trees.push({east:horizontal,south:vertical,level,radius,height,rotation,tone})
      }
    }
  }
  rockPines(scene,land,trees,high,breeze)
  if(!trees.length)return
  const positions=[],indices=[],colors=[],sides=high?8:6,random=generator(4813)
  const profile=[[.115,-.085],[.082,.121],[.59,.126],[.83,.19],[.99,.37],[.92,.54],[.81,.74],[.48,.88],[.2,.97],[.01,1]]
  for(const [row,[span,up]] of profile.entries())for(let sector=0;sector<sides;sector++){
    const angle=(sector+row%2*.26)*Math.PI*2/sides,radius=span*(.78+.22*random())
    const site=positions.length/3,peer=sector+1===sides?site+1-sides:site+1
    positions.push(Math.cos(angle)*radius,up+(row>1&&row<9?(random()-.5)*.06:0),Math.sin(angle)*radius)
    const light=.28+.37*up+.26*random()
    if(row<2)colors.push(.42,.21,.13)
    else colors.push(light*.46,light*.71,light*.4)
    if(row)indices.push(site-sides,site,peer-sides,peer-sides,site,peer)
  }
  rockGrove(scene,land,trees,{positions,colors,indices,sides,rows:[0,1,3,5,7,9],radiusScale:.92,breeze,
    reach:high?227:163,name:'monaco-palace-cypresses'})
}

function rockPines(scene,land,cypresses,high,breeze){
  const random=generator(493157),trees=[]
  const {groundAt,waterAt,clearance,footprints,groves}=land
  for(let attempt=0;attempt<840;attempt++){
    const east=151+random()*451,south=226+random()*109
    const level=groundAt(east,south)
    if(level<6||waterAt(east,south)>.018||clearance(east,south)<46**2)continue
    const slope=Math.hypot(groundAt(east+2,south)-groundAt(east-2,south),groundAt(east,south+2)-groundAt(east,south-2))*.25
    if(slope>.96||slope<.14)continue
    const radius=3.14+random()*2.34,height=radius*(1.84+.68*random())
    if(cypresses.some(tree=>Math.hypot(tree.east-east,tree.south-south)<tree.radius+radius))continue
    if(trees.some(tree=>Math.hypot(tree.east-east,tree.south-south)<.91*(tree.radius+radius)))continue
    if(groves.some(([anchor,,depth])=>Math.hypot(anchor-east,depth-south)<radius+2.45))continue
    if(footprints.some(([anchor,depth,cos,sin,wide,long])=>{
      const across=east-anchor,along=south-depth
      return Math.abs(across*cos-along*sin)<wide+radius+.42&&Math.abs(across*sin+along*cos)<long+radius+.42
    }))continue
    const rotation=random()*Math.PI*2,tone=new T.Color(0x466858).lerp(new T.Color(0x899862),random()).getHex()
    trees.push({east,south,level,radius,height,rotation,tone})
  }
  if(!trees.length)return
  const positions=[],colors=[],indices=[],sides=high?10:8
  const profile=[[.074,-.14],[.042,.427],[.218,.522],[.68,.596],[.88,.673],[.97,.814],[.82,.933],[.58,.98],[.06,1]]
  for(const [row,[span,rise]] of profile.entries())for(let sector=0;sector<sides;sector++){
    const angle=(sector+row%2*.32)*Math.PI*2/sides
    const distance=span*(.89+.11*random()),height=rise+(row>1&&row<8?(random()-.5)*.079:0)
    const offset=positions.length/3,next=sector===sides-1?offset-sides+1:offset+1
    const light=.26+.57*rise+.16*random()
    positions.push(distance*Math.cos(angle)+.039*Math.sin(4*height),height,distance*Math.sin(angle))
    if(row<3)colors.push(.34,.19,.09)
    else colors.push(light*.55,light*.84,light*.44)
    if(row)indices.push(offset-sides,offset,next-sides,next-sides,offset,next)
  }
  rockGrove(scene,land,trees,{positions,colors,indices,sides,rows:[0,2,5,6,8],radiusScale:.81,breeze,
    reach:high?214:146,name:'monaco-rock-pines'})
}

function rockGrove(scene,land,trees,{positions,colors,indices,sides,rows,radiusScale,reach,name,breeze}){
  const full=indices.length
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.Uint8BufferAttribute(colors.map(value=>Math.round(value*255)),3,true))
  shape.setIndex(indices);packHarborNormals(shape)
  for(let row=1;row<rows.length;row++)for(let sector=0;sector<sides;sector+=2){
    const next=(sector+2)%sides,base=sides*rows[row-1],top=sides*rows[row]
    indices.push(base+sector,top+sector,base+next,base+next,top+sector,top+next)
  }
  shape.setIndex(indices);shape.setDrawRange(0,full)
  const mesh=new T.InstancedMesh(shape,new T.MeshLambertMaterial({vertexColors:true}),trees.length)
  mesh.material.customProgramCacheKey=()=>'hercules-grove'
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.groveTime=breeze.timer
    shader.uniforms.groveWind={value:breeze.wind}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float groveTime;
      uniform vec2 groveWind;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 foot=instanceMatrix[3].xz;
      float reach=smoothstep(.11,1.,position.y);
      float gust=.59+.22*sin(groveTime*1.75)+.19*sin(groveTime*.64);
      float phase=dot(foot,vec2(.057,-.089))+instanceMatrix[1].y*.12;
      float sway=sin(phase-groveTime*2.29)+.42*cos(phase*2.63-groveTime*3.74+position.y);
      vec2 drift=groveWind*reach*reach*gust*(.73+.36*sway);
      vec2 lateral=instanceMatrix[0].xz,longitudinal=instanceMatrix[2].xz;
      transformed.x+=dot(drift,lateral)/dot(lateral,lateral);
      transformed.z+=dot(drift,longitudinal)/dot(longitudinal,longitudinal);`)
  }
  const matrix=new T.Object3D(),shade=new T.Color(),limit=reach*reach
  let west=Infinity,eastern=-Infinity,north=Infinity,southern=-Infinity
  trees.forEach(({east,south,level,radius,height,rotation,tone},index)=>{
    west=Math.min(west,east);eastern=Math.max(eastern,east)
    north=Math.min(north,south);southern=Math.max(southern,south)
    matrix.position.set(east,level,south);matrix.rotation.y=rotation;matrix.scale.set(radius,height,radius*radiusScale)
    matrix.updateMatrix();mesh.setMatrixAt(index,matrix.matrix)
    mesh.setColorAt(index,shade.setHex(tone))
    land.shadeGrove(east,south,radius*2,height,shade)
  })
  mesh.name=name;mesh.receiveShadow=true
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    const view=camera.matrixWorld.elements,east=view[12],south=view[14]
    const across=Math.max(west-east,east-eastern,0),along=Math.max(north-south,south-southern,0)
    let near=false
    if(across*across+along*along<limit){
      const poses=mesh.instanceMatrix.array
      for(let slot=12;slot<poses.length;slot+=16){
        if((poses[slot]-east)**2+(poses[slot+2]-south)**2<limit){near=true;break}
      }
    }
    shape.setDrawRange(near?0:full,near?full:shape.index.count-full)
  }
  scene.add(mesh)
}

function packHarborNormals(shape,scratch){
  if(scratch){
    const length=shape.attributes.position.array.length
    if(!scratch.normals||scratch.normals.length<length)scratch.normals=new Float32Array(length)
    shape.setAttribute('normal',new T.BufferAttribute(scratch.normals.subarray(0,length),3))
  }
  shape.computeVertexNormals()
  const source=shape.attributes.normal.array,values=new Int16Array(source.length)
  for(let index=0;index<source.length;index++)values[index]=Math.round(source[index]*32767)
  shape.setAttribute('normal',new T.BufferAttribute(values,3,true))
}

function harborStone(positions,colors,uv,indices){
  const shape=new T.BufferGeometry(),tones=new Uint8ClampedArray(colors.length)
  for(let index=0;index<tones.length;index++)tones[index]=colors[index]*204
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.BufferAttribute(new Uint8Array(tones.buffer),3,true))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setIndex(indices);packHarborNormals(shape)
  return shape
}

function harborGlass(settings,shop=false){
  const surface={vertexColors:true,side:T.DoubleSide}
  if(settings.quality<=.8)return new T.MeshLambertMaterial(surface)
  const finish=new T.MeshStandardMaterial({...surface,roughness:settings.wet?.57:.78,metalness:.04})
  if(settings.quality>=2)finish.defines.PORT_INTERIOR=1
  finish.customProgramCacheKey=()=>'monaco-glazing'
  finish.onBeforeCompile=shader=>{
    shader.uniforms.interiorLight={value:settings.wet?.71:.43}
    if(settings.quality>=2)shader.uniforms.paneScale={value:shop?new T.Vector2(1/.99,1/2.17):new T.Vector2(1/2.18,1/2.93)}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float glazing;
      attribute float blind;
      varying vec3 room;
      #ifdef PORT_INTERIOR
        uniform vec2 paneScale;
        varying vec3 paneRay;
      #endif
      varying float windowPanel;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      float corner=mod(blind,4.);
      room=vec3(step(.5,corner)-step(2.5,corner),step(1.5,corner),floor(blind*.25)/63.);
      #ifdef PORT_INTERIOR
        vec3 paneAxis=vec3(normal.z,0.,-normal.x);
        paneAxis/=max(.001,length(paneAxis));
        vec3 fromEye=position-cameraPosition;
        paneRay=vec3(dot(fromEye,paneAxis)*paneScale.x,dot(fromEye,cross(normal,paneAxis))*paneScale.y,abs(dot(fromEye,normal)));
      #endif
      windowPanel=glazing;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 room;
      uniform float interiorLight;
      #ifdef PORT_INTERIOR
        varying vec3 paneRay;
      #endif
      varying float windowPanel;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.29*roughnessFactor,windowPanel);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,.36,windowPanel);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      vec2 pixel=max(fwidth(room.xy),vec2(.001));
      if(room.z>0.){
        float edge=min(room.x,1.-room.x);
        float frame=1.-smoothstep(.009,.018+pixel.x*.42,edge);
        frame*=1.-smoothstep(.021,.16,pixel.x);
        float shadeLine=.19+.85*fract(14.37*room.z);
        float screen=smoothstep(shadeLine-pixel.y*.39,shadeLine+pixel.y*.39,room.y);
        float stripe=cos(room.y*169.65)*(1.-smoothstep(.009,.055,pixel.y));
        vec3 shades=vec3(.27,.242,.186)*(.79+.2*stripe);
        float transom=1.-smoothstep(.008,.012+pixel.y*.58,abs(room.y-.77));
        float lamp=smoothstep(.69,.82,room.z)*smoothstep(.59,.83,room.y)*(1.-smoothstep(.83,.98,room.y));
        float interior=(1.-smoothstep(.15,.6,pixel.y))*(1.-frame);
        #ifdef PORT_INTERIOR
          float clarity=(1.-smoothstep(.032,.14,max(pixel.x,pixel.y)))*(1.-screen);
          if(clarity>.001){
            float depth=.85+1.26*fract(room.z*5.7);
            vec2 slope=paneRay.xy/max(.001,paneRay.z);
            vec2 distanceToWall=mix(room.xy,1.-room.xy,step(vec2(0.),slope))/max(abs(slope),vec2(.00001));
            float travel=min(depth,min(distanceToWall.x,distanceToWall.y));
            vec2 hit=room.xy+travel*slope;
            float back=smoothstep(.91,1.,travel/depth);
            float overhead=smoothstep(.97,1.,hit.y);
            float shelf=1.-smoothstep(.009,.021+pixel.y,abs(hit.y-.34));
            float ceilingLight=(1.-smoothstep(.16,.19+pixel.x,abs(hit.x-.5)))*(1.-smoothstep(.08,.13+pixel.y,abs(travel/depth-.53)));
            vec3 walls=mix(vec3(.064,.075,.079),vec3(.21,.158,.109),back);
            walls+=vec3(.17,.11,.052)*shelf+vec3(.63,.51,.34)*ceilingLight*overhead;
            totalEmissiveRadiance+=interiorLight*clarity*interior*walls*(.36+.64*room.z);
            lamp*=1.-clarity;
          }
        #endif
        totalEmissiveRadiance+=interiorLight*interior*(screen*shades*.49+vec3(.59,.37,.16)*lamp);
        totalEmissiveRadiance+=vec3(.056,.081,.097)*(.57+.41*room.z)*(1.-.52*screen);
        totalEmissiveRadiance+=vec3(.21,.24,.25)*max(frame,transom*(1.-smoothstep(.04,.18,pixel.y)));
      }`)
  }
  return finish
}

function glassMask(shape,glazing){
  const points=shape.attributes.position,mask=new Uint8Array(points.count),blinds=new Uint8Array(points.count)
  for(const start of glazing){
    mask.fill(255,start,start+4)
    if(points.getY(start+2)-points.getY(start)<2)continue
    const shade=4+4*(siteSeed(points.getX(start),points.getZ(start),Math.round(points.getY(start)*8))%63)
    blinds.set([shade,shade+1,shade+2,shade+3],start)
  }
  shape.setAttribute('glazing',new T.BufferAttribute(mask,1,true))
  shape.setAttribute('blind',new T.BufferAttribute(blinds,1))
}

function harborResidences(land,block,settings){
  const detail=settings.quality>.8,high=settings.quality>=2
  const material=harborGlass(settings,true)
  const shade=new T.Color(),sections=new Map()
  const balconyTints=[0x55727d,0x66838b,0x425f69,0x76939a,0x4e6470,0x6e8184]
  const shopTints=[0x325363,0x496873,0x314349,0x414d54]
  for(const {point,east,south,bays,span,floors,tone,fabric} of land.site.buildings){
    const {rx,rz}=point,angle=-point.yaw,rise=3.06,front=-6.84
    const level=roadHeight(point,point.width+5.52,point.width+5.52)-.22
    const footing=land.footing(east,south,17.8,span+.96,angle),base=Math.min(footing,level-1.15)
    const zone=land.group(east,south)
    if(!sections.has(zone))sections.set(zone,{positions:[],colors:[],indices:[],fine:[],glazing:[]})
    const {positions,colors,indices,fine,glazing}=sections.get(zone)
    const slab=(cross,along,up,depth,length,height,tint,finish)=>{
      block(east+rx*cross+rz*along,level+up,south+rz*cross-rx*along,depth,height,length,tint,angle,finish)
    }
    function panel(target,color,...corners){
      const start=positions.length/3
      shade.setHex(color)
      for(const [cross,along,up] of corners){
        positions.push(east+rx*cross+rz*along,level+up,south+rz*cross-rx*along)
        colors.push(shade.r,shade.g,shade.b)
      }
      target.push(start,start+1,start+2,start,start+2,start+3)
    }
    function face(target,color,cross,left,right,bottom,top){
      panel(target,color,[cross,left,bottom],[cross,right,bottom],[cross,right,top],[cross,left,top])
    }
    function glaze(bottomShade){
      glazing.push(positions.length/3-4)
      for(let index=colors.length-12;index<colors.length-6;index++)colors[index]*=bottomShade
    }
    land.footprints.push([east,south,rx,-rz,9.25,span/2+.55])
    slab(0,0,(base-level)*.5,17.8,span+.96,level-base,0xdac6a1,'stone')
    slab(0,0,.03,18.1,span+1.01,.16,0xece4d5)
    slab(.28,0,2.29,13.39,span,4.47,0x48616b)
    const half=span/2,bay=span/bays,archSteps=high?14:detail?10:6
    for(let index=0;index<=bays;index++){
      const edge=bay*index-half
      slab(-7.55,edge,2.17,1.12,.52,4.34,tone)
      slab(-7.55,edge,.36,1.36,.74,.59,0xbba684)
      slab(-7.55,edge,2.58,1.31,.69,.22,0xffefd8)
      if(index===bays)break
      const center=edge+.5*bay,spring=2.65
      const end=(part,depth,rim=0)=>{
        const phase=part*Math.PI/archSteps
        return [depth,center-(bay/2-.256+rim)*Math.cos(phase),spring+(1.48+rim)*Math.sin(phase)]
      }
      for(let slice=0;slice<archSteps;slice++){
        const left=end(slice,-8.11),right=end(slice+1,-8.11)
        panel(indices,tone,left,right,[-8.11,right[1],4.47],[-8.11,left[1],4.47])
        panel(indices,0xbba78b,left,end(slice,-6.4),end(slice+1,-6.4),right)
        if(!detail)continue
        panel(fine,slice%2?0xdbc7ac:0xf0ddc1,end(slice,-8.14),end(slice+1,-8.14),end(slice+1,-8.14,.18),end(slice,-8.14,.18))
        if(!slice||slice%2===0)continue
        const [depth,along,up]=end(slice,-6.49),normal=(along-center)*.014,offset=(up-spring)*.014
        panel(fine,0xd9c8ab,[depth,center-offset,spring+normal],[depth,center+offset,spring-normal],
          [depth,along+offset,up-normal],[depth,along-offset,up+normal])
      }
      if(!detail)continue
      for(let pane=0;pane<4;pane++){
        const left=center-1.98+pane*.99
        face(fine,shopTints[(pane+index+floors)%4],-6.432,left,left+.99,.45,2.62)
        glaze(.39)
      }
      for(const shift of [-.99,0,.99])face(fine,0xd2baa0,-6.47,center+shift-.04,center+shift+.04,.12,2.63)
      face(fine,0xd2baa0,-6.51,edge,edge+bay,2.59,2.68)
      face(fine,0x26373c,-6.48,edge,edge+bay,.11,.47)
      if(high)for(const side of [-1,1])face(fine,0xe4b256,-6.5,center+side*.17-.024,center+side*.17+.024,.99,1.61)
    }
    const top=4.56+rise*floors
    slab(0,0,4.55,17.06,span+.88,.36,0xf9efdc)
    slab(0,0,4.56+rise*floors*.5,-2*front,span,rise*floors,tone,'residence')
    slab(0,0,top+.08,16.2,span+.94,.35,0xead8c3)
    slab(.42,0,top+1.53,10.15,span*.74,2.89,tone,'residence')
    slab(.42,0,top+3.02,10.97,span*.78,.27,0xd9b394)
    slab(.92,-half*.31,top+3.61,3.7,5.16,1.05,0xafa99d)
    if(high){
      const start=-half*.63,finish=half*.63
      for(const shift of [start,0,finish])slab(-7.48,shift,top+1.52,.11,.11,2.56,0xf9edce)
      slab(-7.48,0,top+2.79,.14,finish-start+.29,.21,0xe5d5b9)
      for(let rib=0;rib<=bays*5;rib++){
        const along=start+(finish-start)*rib/(bays*5)
        panel(fine,0xede1cf,[-7.73,along,top+2.92],[-4.6,along,top+2.92],
          [-4.6,along+.23,top+2.82],[-7.73,along+.23,top+2.82])
      }
    }
    for(let floor=0;floor<floors;floor++){
      const up=4.56+floor*rise,balcony=front-1.67+(floor%3===2?.28:0)
      if(floor)slab((front+balcony)/2,0,up,front-balcony+.19,span+.26,.21,tone)
      if(detail){
        const panes=bays*(high?2:1),width=span/panes
        for(let pane=0;pane<panes;pane++){
          const start=pane*width-half,tint=balconyTints[(pane*7+floor*17+bays+Math.floor(pane/3))%balconyTints.length]
          face(indices,tint,balcony,start,start+width,up+.09,up+.94)
          glaze(.53)
        }
      }else face(indices,0x728e94,balcony,-half,half,up+.09,up+.94)
      face(indices,0xf5e6d1,balcony-.026,-half-.08,half+.08,up+.94,up+1.03)
      for(const end of [-half,half]){
        panel(indices,0x597381,[balcony,end,up+.09],[front,end,up+.09],[front,end,up+.94],[balcony,end,up+.94])
        if(detail)glaze(.56)
        panel(indices,0xf5e6d1,[balcony-.026,end,up+.94],[front,end,up+.94],[front,end,up+1.03],[balcony-.026,end,up+1.03])
        if(detail)panel(fine,0xeee2c7,[balcony-.026,end-.052,up+1.03],[front,end-.052,up+1.03],
          [front,end+.052,up+1.03],[balcony-.026,end+.052,up+1.03])
      }
      if(!detail)continue
      for(let unit=0;unit<bays;unit++){
        const left=unit*bay-half,right=left+bay
        face(fine,0xdfd6c4,balcony-.048,left-.062,left+.062,up+.09,up+1.03)
        if(high)face(fine,0x394c52,balcony-.035,left+bay*.5-.024,left+bay*.5+.024,up+.09,up+.94)
        if((floor+unit*3+bays)%5>=2)continue
        const stripes=high?10:4
        for(let stripe=0;stripe<stripes;stripe++){
          const start=left+.14+stripe*(bay-.28)/stripes,end=left+.14+(stripe+1)*(bay-.28)/stripes
          const tint=stripe%2?0xf8ecd5:fabric
          panel(fine,tint,[front-.02,start,up+2.86],[front-.02,end,up+2.86],[balcony-.24,end,up+2.36],[balcony-.24,start,up+2.36])
          face(fine,tint,balcony-.24,start,end,up+2.18,up+2.36)
        }
        if(!high)continue
        face(fine,0xa0583e,balcony-.09,left+.63,right-.63,up+.67,up+.96)
        for(let bunch=0;bunch<8;bunch++){
          const start=left+.64+bunch*.39
          const tip=up+1.12+.106*Math.cos(bunch+unit),drift=.11*Math.sin(bunch*4+floor)
          panel(fine,bunch%2?0x517241:0x687e49,[balcony-.12,start,up+.94],[balcony-.12,start+.38,up+.94],
            [balcony-.21,start+.28+drift,tip-.028],[balcony-.23,start+.092+drift,tip])
        }
      }
    }
  }
  for(const [zone,{positions,colors,indices,fine,glazing}] of sections){
    const shape=new T.BufferGeometry(),regular=indices.length
    shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    shape.setAttribute('color',new T.BufferAttribute(Uint8Array.from(colors,value=>Math.round(value*255)),3,true))
    shape.setIndex(indices.concat(fine));packHarborNormals(shape);shape.computeBoundingSphere()
    if(detail)glassMask(shape,glazing)
    const mesh=new T.Mesh(shape,material)
    mesh.name='monaco-port-arcades';mesh.receiveShadow=true
    const {center,radius}=shape.boundingSphere,range=(high?160:97)+radius
    if(detail)mesh.onBeforeRender=(_renderer,_scene,camera)=>{
      const view=camera.matrixWorld.elements
      const squared=(view[12]-center.x)**2+(view[13]-center.y)**2+(view[14]-center.z)**2
      shape.setDrawRange(0,squared>range*range?regular:shape.index.count)
    }
    zone.add(mesh)
  }
}

let limestone
function masonry(){
  if(limestone)return limestone
  limestone=texture(1024,1024,ctx=>{
    const random=generator(51633)
    ctx.fillStyle='#675f54';ctx.fillRect(0,0,1024,1024)
    for(let row=0;row<24;row++){
      const top=Math.floor(row*1024/24),height=Math.floor((row+1)*1024/24)-top
      const count=10+Math.floor(4*random()),offset=Math.floor(85*random())
      for(let column=0,from=0;column<count;column++){
        const end=column===count-1?1024:Math.round((column+1)*1024/count+(random()-.5)*33)
        const width=end-from,left=from-offset
        const light=58+random()*15
        const fill=(start,up,across,high)=>{
          ctx.fillRect(start,up,across,high)
          if(start<0)ctx.fillRect(start+1024,up,across,high)
        }
        ctx.fillStyle=`hsl(${28+random()*15},${6+8*random()}%,${light}%)`
        fill(left+1,top+2,width-2,height-2)
        ctx.fillStyle='#28252447';fill(left+1,top+1,width-3,3)
        ctx.fillStyle='#fff8da47';fill(left+3,top+height-3,width-5,2)
        for(let mark=0;mark<29;mark++){
          ctx.fillStyle=random()<0.64?'#27282723':'#eee2cd50'
          fill(left+random()*(width-16),top+random()*(height-4),2+random()*14,1+random()*3)
        }
        from=end
      }
    }
    for(let streak=0;streak<93;streak++){
      const length=24+random()*275,across=random()*1011,top=random()*(1024-length)
      const trail=ctx.createLinearGradient(across,top,across,top+length)
      trail.addColorStop(0,'#1c251d47');trail.addColorStop(1,'#26302300')
      ctx.fillStyle=trail;ctx.fillRect(across,top,1+random()*12,length)
    }
  })
  limestone.wrapS=limestone.wrapT=T.RepeatWrapping;limestone.anisotropy=4
  return limestone
}

function buttressFinish(settings){
  const finish=new T.MeshStandardMaterial({map:quayAggregate(),roughness:settings.wet?.54:.87})
  finish.customProgramCacheKey=()=>'monaco-buttress'
  finish.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vec3 scale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec2 panel=abs(normal.x)>.5?scale.zy:abs(normal.y)>.5?scale.xz:scale.xy;
      vMapUv=vMapUv*panel+instanceMatrix[3].xz;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      float grain=texture2D(map,vMapUv/2.43).r-.5;
      float age=texture2D(map,vMapUv*vec2(.061,.022)).r-.5;
      float leak=texture2D(map,vMapUv*vec2(.233,.013)).r-.5;
      diffuseColor.rgb*=1.+.47*grain+.72*age+.61*leak;`)
  }
  return finish
}

function terraceFooting(shape,batch,land){
  const heights=new T.InstancedBufferAttribute(new Float32Array(batch.length/2),4)
  for(let start=0;start<batch.length;start+=8){
    const cosine=Math.cos(batch[start+6]),sine=Math.sin(batch[start+6])
    for(let corner=0;corner<4;corner++){
      const across=(corner%2-.5)*batch[start+3],along=(corner<2?-.5:.5)*batch[start+5]
      const east=batch[start]+across*cosine+along*sine,south=batch[start+2]+along*cosine-across*sine
      heights.array[start/2+corner]=land.groundAt(east,south)
    }
  }
  shape.setAttribute('groundCorners',heights)
}

function terraceFinish(settings){
  const stone=masonry(),material=new T.MeshStandardMaterial({map:stone,bumpMap:stone,bumpScale:.068,roughness:.84})
  material.customProgramCacheKey=()=>'monaco-terrace-foundation'
  material.onBeforeCompile=shader=>{
    shader.uniforms.foundationRain={value:Number(settings.wet)}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 groundCorners;
      varying vec3 foundationBays;
      varying vec3 weatherSite;`).replace('#include <uv_vertex>',`#include <uv_vertex>
      vec3 dimensions=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec2 span=abs(normal.x)>.5?dimensions.zy:abs(normal.y)>.5?dimensions.xz:dimensions.xy;
      vec2 origin=instanceMatrix[3].xz;
      vec2 phase=fract(origin*vec2(.077,.147));
      float bays=max(1.,floor(span.x/(4.2+phase.x*1.46)));
      foundationBays=vec3(vMapUv.x*bays,span.x/bays,1.08+phase.y*.49);
      vMapUv=vMapUv*span/vec2(13.,11.)+vec2(phase.x,floor(phase.y*24.)/24.);
      vBumpMapUv=vMapUv;
      vec2 line=mix(groundCorners.xy,groundCorners.zw,position.z+.5);
      float height=instanceMatrix[3].y+position.y*dimensions.y;
      float floorLevel=mix(line.x,line.y,position.x+.5);
      weatherSite=vec3(height-floorLevel,(.5-position.y)*dimensions.y,1.-abs(normal.y));`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float foundationRain;
      varying vec3 foundationBays;
      varying vec3 weatherSite;`).replace('#include <map_fragment>',`#include <map_fragment>
      float stain=texture2D(map,vMapUv*vec2(2.4,.17)).r;
      float dampFoot=1.-smoothstep(.03,1.14+foundationRain*.85,weatherSite.x+.72*stain);
      float overhang=weatherSite.z*(1.-smoothstep(.02,.71,weatherSite.y));
      float trickle=(1.-smoothstep(.09,.32,stain))*(1.-smoothstep(.5,5.2,weatherSite.y));
      float soaked=clamp(dampFoot+trickle*(.24+.54*foundationRain),0.,1.);
      diffuseColor.rgb*=mix(vec3(.92,.93,.91),vec3(.47,.52,.43),soaked)*(1.-.37*overhang);
      vec2 footprint=fwidth(vec2(foundationBays.x*foundationBays.y,weatherSite.y));
      float pixel=max(.002,max(footprint.x,footprint.y));
      float clearance=weatherSite.x+weatherSite.y-foundationBays.z;
      float detail=weatherSite.z*smoothstep(.87,1.23,clearance)*(1.-smoothstep(.14,.38,pixel));
      float grille=0.;
      if(detail>.001){
        vec2 opening=vec2((fract(foundationBays.x)-.5)*foundationBays.y,weatherSite.y-foundationBays.z);
        vec2 edge=abs(opening)-vec2(.66,.34);
        float distanceToEdge=max(edge.x,edge.y);
        float trim=1.-smoothstep(.038,.071+pixel*.6,abs(distanceToEdge-.062));
        grille=detail*(1.-smoothstep(-pixel*.5,pixel*.5,distanceToEdge));
        float louver=sin(opening.y*60.)*(1.-smoothstep(.031,.09,footprint.y));
        float upright=1.-smoothstep(.017,.044+.5*pixel,abs(opening.x));
        vec3 recess=vec3(.044,.055,.058)*(1.+.48*louver+.69*upright);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.396,.32),detail*trim);
        diffuseColor.rgb=mix(diffuseColor.rgb,recess,grille);
      }`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor-.18*foundationRain,.43-.18*foundationRain,soaked);
      roughnessFactor=mix(roughnessFactor,.39-.16*foundationRain,grille);`)
  }
  return material
}

function terraceGlazing(shader,settings){
  shader.uniforms.plasterRain={value:Number(settings.wet)}
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    varying vec3 recessRay;`).replace('#include <begin_vertex>',`#include <begin_vertex>
    vec3 faceNormal=normalize(mat3(instanceMatrix)*normal);
    vec3 outward=(instanceMatrix*vec4(position,1.)).xyz-cameraPosition;
    vec3 alongFace=vec3(faceNormal.z,0.,-faceNormal.x);
    recessRay=vec3(dot(outward,alongFace),outward.y,-dot(outward,faceNormal)*(1.-abs(normal.y)));`)
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform float plasterRain;
    varying vec3 recessRay;`).replace('#include <map_fragment>',`#include <map_fragment>
    vec2 facadeSite=vMapUv*vec2(12.,16.);
    vec2 panelPixel=fwidth(facadeSite);
    float clarity=(1.-smoothstep(.14,.48,max(panelPixel.x,panelPixel.y)))*step(.001,recessRay.z);
    float glazing=0.;
    if(clarity>.001){
      vec2 panel=fract(facadeSite)-vec2(.504,.453);
      vec2 panelSize=vec2(.293,.39);
      vec2 margin=panelSize-abs(panel);
      vec2 through=panel+recessRay.xy*vec2(.053,.042)/max(.05,recessRay.z);
      vec2 behind=panelSize-abs(through);
      vec2 opening=smoothstep(-.47*panelPixel,.47*panelPixel+vec2(.002),margin);
      vec2 inset=smoothstep(-.47*panelPixel,.47*panelPixel+vec2(.002),behind);
      float jamb=opening.x*opening.y*(1.-inset.x*inset.y);
      float mullion=smoothstep(.015,.032+panelPixel.x*.38,abs(panel.x));
      float pane=opening.x*opening.y*inset.x*inset.y*mullion;
      float shade=smoothstep(.19,.52,diffuseColor.r);
      float box=smoothstep(.025,.064,diffuseColor.r-diffuseColor.b)*(1.-smoothstep(-.23,-.12,panel.y));
      float grazing=1.-clamp(recessRay.z/max(.05,length(recessRay)),0.,1.);
      glazing=pane*clarity*(1.-.71*shade)*(1.-box);
      diffuseColor.rgb*=1.-.47*jamb*clarity;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.107,.161,.21),glazing*(.24+.54*grazing*grazing));
    }`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.81-.22*plasterRain,.19-.061*plasterRain,glazing);`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=mix(.013,.29,glazing);`)
}

function retainingWall(scene,path,block,{shoreline:level,groundAt},settings){
  const positions=[],colors=[],uv=[],indices=[]
  const weathering=[]
  const start=Math.floor(347/path.step),end=Math.floor(917/path.step)
  const wall=path.track.width+5.52
  const ends=[]
  let hillside=0,seaside=0
  for(let index=start;index<=end;index++){
    const point=path.get(index),edge=(point.width??path.track.width)+5.52
    const upper=point.y-Math.min(wall,edge)*point.bank-0.13
    const east=point.x+edge*point.rx,south=point.z+edge*point.rz
    if(index>start)hillside+=Math.hypot(east-positions.at(-18),south-positions.at(-16))
    let clearance=Infinity,roadBase=level
    for(let lower=Math.round(1370/path.step);lower<Math.round(2490/path.step);lower++){
      const sample=path.get(lower)
      const gap=Math.hypot(sample.x-east,sample.z-south)-(sample.width??path.track.width)-5.52
      if(gap>=clearance)continue
      clearance=gap;roadBase=sample.y
    }
    const stretch=smooth(3,22,clearance),span=0.64+stretch*3.61
    const base=level-1.23
    const bands=[[0,upper,0.32],[0.81,upper-0.68,0.86],[0.86,upper-1.06,0.43],[0.72,upper-1.22,0.51],[span,base+3.2,0.87],[span+0.45,base,0.32]]
    if(index===start||index===end)ends.push({point,east,south,bands:[...bands,[0,base,.28]]})
    const toe=groundAt(east+point.rx*span,south+point.rz*span)
    const exposure=Math.min(upper-2,Math.max(toe,T.MathUtils.lerp(roadBase,level,smooth(7,54,clearance))))
    const variation=.95+Math.sin(hillside*.117)*.086+Math.cos(hillside*.351)*.037
    const warm=.064*Math.sin(hillside*.19)+.032*Math.cos(hillside*.051)
    bands.forEach(([offset,up,light],band)=>{
      const site=positions.length/3
      positions.push(east+offset*point.rx,up,south+offset*point.rz)
      colors.push(light*(variation+warm),light*variation,light*(variation-warm))
      if(settings.quality>.8)weathering.push(Math.round((upper-up)*256),Math.round((up-exposure)*256),index)
      uv.push(hillside/10,up/9)
      if(index>start&&band)indices.push(site,site-1,site-bands.length,site-1,site-bands.length-1,site-bands.length)
    })
    if(index%5===0){
      const support=(offset,up,width,height,depth,tone,finish)=>block(east+point.rx*offset,up,south+point.rz*offset,width,height,depth,tone,-point.yaw,finish)
      const rise=upper-base
      const finish=settings.quality>.8?'buttress':'solid'
      const stone=[0x988f7d,0xa39989,0x96938b,0x958c7d,0xa49e90,0x928a80,0xa59f93][index/5%7]
      support(span*0.5+0.55,base+rise/2-0.65,span+0.85,rise-1.32,0.98,stone,finish)
      support(span*0.5+0.55,upper-1.4,span+1.21,0.5,1.32,0xc8beab)
      if(settings.quality>.8&&upper-exposure>5&&clearance>span+2){
        const plinth=1.72+.42*Math.sin(index*.39)
        support(span+.56,exposure+plinth*.5-.43,1.11,plinth+.86,1.45,0x716e63,finish)
        support(span+.59,exposure+plinth+.11,1.16,.23,1.55,0xaca28c)
        support(span+.55,upper-1.81,1.02,.23,1.22,0x797467)
        for(let height=upper-4.26;height>exposure+plinth+.42;height-=3.46){
          support(span+.58,height,.84,.077,1.015,0x605d54)
          support(span+.58,height+.088,.86,.105,1.04,0xb8ad9d)
        }
      }
      if(index%15===0){
        const detailed=settings.quality>.8&&clearance>span+2
        const pipe=detailed?'downpipe':'solid',out=span+(detailed?1.31:1.13)
        support(out,base+rise/2-1,0.17,rise-1.8,0.17,0x524e47,pipe)
        if(detailed)support(span+1.17,upper-1.93,.51,.22,.25,0x464941)
        for(let up=base+3.6;up<upper-2.2;up+=3.6){
          support(out,up,0.25,0.1,0.25,0x807766,pipe)
          if(detailed)support(span+1.084,up,.41,.084,.11,0x504d46)
        }
      }
    }
  }
  for(const [endIndex,{point,east,south,bands}] of ends.entries()){
    const first=positions.length/3
    const contour=bands.map(([offset,up,light])=>{
      positions.push(east+offset*point.rx,up,south+offset*point.rz)
      colors.push(light,light,light)
      uv.push(offset/10,up/9)
      return new T.Vector2(offset,up)
    })
    for(const [firstCorner,middle,lastCorner] of T.ShapeUtils.triangulateShape(contour,[])){
      if(endIndex)indices.push(first+firstCorner,first+middle,first+lastCorner)
      else indices.push(first+lastCorner,first+middle,first+firstCorner)
    }
  }
  for(const [side,from,to] of [[-1,240,1540],[1,240,347],[1,917,2074],[-1,2950,3260]]){
    const first=Math.floor(from/path.step),last=Math.floor(to/path.step)
    const begin=first===end?first-1:first,finish=last===start?last+1:last
    let distance=0,previousEast,previousSouth
    for(let index=begin;index<=finish;index++){
      const station=Math.max(first,Math.min(last,index)),turn=index-station
      const point=path.get(station),reach=turn ? .32 : 3.5,edge=side*(point.width+5.52+reach)
      const upper=roadHeight(point,edge,wall)-T.MathUtils.lerp(.069,3.82,reach/3.5)
      const east=point.x+edge*point.rx,south=point.z+edge*point.rz
      const across=turn ? turn*point.rz : side*point.rx,along=turn ? -turn*point.rx : side*point.rz
      if(index>begin)distance+=Math.hypot(east-previousEast,south-previousSouth)
      previousEast=east;previousSouth=south
      const bed=groundAt(east+across*.18,south+along*.18)
      const base=Math.min(upper-.42,bed-.9)
      const bands=[[0,upper,.72],[.12,upper-.09,.91],[.12,upper-.22,.65],[.18,base,.28]]
      const variation=.98+.056*Math.cos(index*.69)+.033*Math.sin(index*.18)
      for(const [band,[offset,up,light]] of bands.entries()){
        const site=positions.length/3,shade=light*variation
        positions.push(east+across*offset,up,south+along*offset)
        colors.push(shade,shade,shade)
        uv.push(distance/10,up/9)
        if(index===begin||!band)continue
        const prior=site-bands.length
        if(side>0)indices.push(site,site-1,prior,site-1,prior-1,prior)
        else indices.push(site,prior,site-1,site-1,prior,prior-1)
      }
    }
  }
  const approach=Math.floor(1540/path.step),harbor=Math.floor(1880/path.step)
  for(let index=approach;index<=harbor;index++){
    const point=path.get(index),edge=-(point.width+5.52+3.5)
    const upper=roadHeight(point,edge,wall)-3.82
    const east=point.x+edge*point.rx,south=point.z+edge*point.rz
    const base=Math.min(level-1.23,groundAt(east-point.rx*.6,south-point.rz*.6)-1.04)
    if(index>approach)seaside+=Math.hypot(east-positions.at(-21),south-positions.at(-19))
    const bands=[[0,upper,.87],[.23,upper-.12,.98],[.23,upper-.46,.61],[.12,upper-.55,.44],
      [.35,level+1.12,.83],[.48,level+.34,.56],[.6,base,.31]]
    const variation=.95+.045*Math.cos(index*.69)+.032*Math.sin(index*.18)
    for(const [band,[offset,up,light]] of bands.entries()){
      const site=positions.length/3,shade=light*variation
      positions.push(east-point.rx*offset,up,south-point.rz*offset)
      colors.push(shade,shade,shade*(band>4?1.09:1))
      uv.push(seaside/10,up/9)
      if(index>approach&&band)indices.push(site,site-bands.length,site-1,site-1,site-bands.length,site-bands.length-1)
    }
  }
  const shape=harborStone(positions,colors,uv,indices),stone=masonry()
  const material=new T.MeshStandardMaterial({map:stone,bumpMap:stone,bumpScale:0.077,roughness:settings.wet?.59:.86,vertexColors:true,side:T.DoubleSide})
  material.color.multiplyScalar(1.25)
  if(settings.quality>.8){
    const local=new Int16Array(positions.length)
    local.set(weathering)
    shape.setAttribute('wallSite',new T.BufferAttribute(local,3))
    material.customProgramCacheKey=()=>'monaco-wall-stains'
    material.onBeforeCompile=shader=>{
      shader.uniforms.wallTide={value:level}
      shader.uniforms.wallRain={value:settings.wet?1:0}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute vec3 wallSite;
        varying vec3 weathering;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        weathering=wallSite/vec3(256.,256.,5.);`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        uniform float wallTide;
        uniform float wallRain;
        varying vec3 weathering;`).replace('#include <map_fragment>',`
        float ledgeHeight=vMapUv.y*9.-wallTide;
        float run=vMapUv.x*10.;
        vec2 stoneDx=dFdx(vMapUv),stoneDy=dFdy(vMapUv);
        float bay=floor(weathering.z);
        vec2 stagger=fract(vec2(bay*.61803399,bay*.377683));
        vec2 pattern=vec2(weathering.z>0. ? .86+.28*stagger.x : 1.,1.);
        vec2 stoneUv=vMapUv*pattern+vec2(stagger.x,floor(stagger.y*24.)/24.);
        vec3 blockColor=textureGrad(map,stoneUv,stoneDx*pattern,stoneDy*pattern).rgb;
        diffuseColor.rgb*=blockColor;
        float grain=sin(run*.73)+.31*sin(run*3.73)+.18*sin(run*6.72);
        float wetBand=1.-smoothstep(.29,1.36,ledgeHeight+.25*grain);
        float deposits=1.-smoothstep(.08,.36,abs(ledgeHeight-.92+.17*grain));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.53,.64,.63),wetBand);
        diffuseColor.rgb+=vec3(.037,.039,.029)*deposits;
        if(weathering.z>0.){
          float crest=weathering.x;
          float ground=weathering.y;
          float support=abs(fract(weathering.z+.5)-.5)*15.;
          float joint=1.-smoothstep(.44,2.19,support);
          float footing=1.-smoothstep(-.31,3.7,ground+.42*grain);
          float lip=1.-smoothstep(1.05,2.86,crest);
          float drift=.18*sin(crest*.57+run*.49)+.061*sin(crest*1.43);
          float runnel=sin(run*2.46+drift)+.66*sin(run*4.53+drift)+.41*sin(run*8.29);
          float stain=smoothstep(.36,1.79,runnel)*(.26+.74*smoothstep(-1.3,.9,grain));
          float runoff=stain*(1.-smoothstep(3.,22.,crest))+.46*joint;
          float soot=.31*joint+.31*lip+.36*footing;
          diffuseColor.rgb*=1.-min(.71,soot+(.18+.18*wallRain)*runoff);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.73,.81,.67),footing*smoothstep(-1.3,.6,grain));
          wetBand=max(wetBand,min(.82,footing*.62+wallRain*runoff));
        }`).replace('#include <normal_fragment_maps>',`
        float stoneX=textureGrad(map,stoneUv+stoneDx*pattern,stoneDx*pattern,stoneDy*pattern).r;
        float stoneY=textureGrad(map,stoneUv+stoneDy*pattern,stoneDx*pattern,stoneDy*pattern).r;
        vec2 gradient=bumpScale*(vec2(stoneX,stoneY)-blockColor.r);
        normal=perturbNormalArb(-vViewPosition,normal,gradient,faceDirection);`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.32,wetBand);`)
    }
  }
  const surface=new T.Mesh(shape,material)
  surface.name='monaco-retaining-wall'
  surface.receiveShadow=true;scene.add(surface)
}

// Hulls, handrails and ropes are ordered by vessel. Some details such as
// flybridges form a second run at the end, switchable by distance.
function vesselSections(mesh,margin,vesselId=mesh.geometry.attributes.vesselId){
  const shape=mesh.geometry,{position}=shape.attributes
  const index=shape.index?.array,stride=vesselId?.meshPerAttribute??1,parts=[]
  const count=mesh.isInstancedMesh?mesh.count:index?.length??position.count
  const point=new T.Vector3(),pose=new T.Matrix4(),box=new T.Box3()
  if(mesh.isInstancedMesh&&!shape.boundingBox)shape.computeBoundingBox()
  let previous=-1,part
  for(let corner=0;corner<count;corner++){
    const vertex=mesh.isInstancedMesh?Math.floor(corner/stride):index?index[corner]:corner
    const boat=vesselId?vesselId.array[vertex]:vertex
    if(previous!==boat){
      part={start:corner,end:corner,bounds:new T.Box3()}
      parts.push(part)
      previous=boat
    }
    if(mesh.isInstancedMesh){
      mesh.getMatrixAt(corner,pose)
      part.bounds.union(box.copy(shape.boundingBox).applyMatrix4(pose))
    }else part.bounds.expandByPoint(point.fromBufferAttribute(position,vertex))
    part.end=corner+1
  }
  for(const part of parts)part.bounds.expandByScalar(margin)
  return parts
}

// Three builds the render list before object.onBeforeRender. Reject empty
// batches and long rows of boats whose bounding sphere overlaps the camera
// but whose occupied space is outside the view.
class HarborLayers extends T.Layers{
  constructor(mesh,view,margin,strips,shiftInstances){
    super()
    this.mask=mesh.layers.mask
    this.mesh=mesh
    this.view=view
    if(mesh.onBeforeRender!==T.Object3D.prototype.onBeforeRender)this.prepare=mesh.onBeforeRender
    if(mesh.frustumCulled&&margin!==null){
      const parts=strips??vesselSections(mesh,margin)
      this.bounds=new T.Box3()
      for(const part of parts)this.bounds.union(part.bounds)
      if(strips||parts.length>1){
        this.parts=parts
        this.staticInstances=!!shiftInstances
        this.limitRange(shiftInstances)
      }
    }
  }
  limitRange(shiftInstances){
    const {mesh,view}=this,shape=mesh.geometry
    const detail=mesh.onBeforeRender,range=mesh.isInstancedMesh?mesh:shape.drawRange
    let originalCount,originalStart
    mesh.onBeforeRender=(renderer,scene,camera)=>{
      if(view.camera!==camera||this.pass!==view.pass){
        detail.call(mesh,renderer,scene,camera)
        return
      }
      if(!this.trim)return
      originalCount=range.count
      if(shiftInstances)shiftInstances(this.start)
      else if(!mesh.isInstancedMesh){
        originalStart=range.start
        range.start=this.start
      }
      range.count=this.end-this.start
    }
    this.restore=mesh.onAfterRender=()=>{
      if(originalCount===undefined)return
      if(shiftInstances)shiftInstances(0)
      else if(!mesh.isInstancedMesh)range.start=originalStart
      range.count=originalCount
      originalCount=undefined
    }
  }
  instanceEnd(){
    const {mesh,parts,view}=this,ids=mesh.geometry.attributes.vesselId
    const stride=ids?.meshPerAttribute??1
    // Nearby capstans keep one compacted vessel ID per three instances.
    if(stride>1){
      for(let slot=mesh.count/stride-1;slot>=0;slot--){
        if(view.frustum.intersectsBox(parts[ids.array[slot]-1].bounds))return (slot+1)*stride
      }
    }else{
      for(let index=parts.length-1;index>=0;index--){
        if(view.frustum.intersectsBox(parts[index].bounds))return parts[index].end
      }
    }
    return 0
  }
  visiblePart(part){
    const {eye,frustum}=this.view
    return (!part.reach||part.bounds.distanceToPoint(eye)<part.reach)&&frustum.intersectsBox(part.bounds)
  }
  test(layers){
    if(!super.test(layers))return false
    const {camera,pass}=this.view
    if(!camera||camera.layers!==layers)return true
    // WebGLRenderer checks the same layers when queueing and drawing.
    if(this.pass!==pass){
      this.visible=this.inView(camera)
      this.pass=pass
    }
    return this.visible
  }
  inView(camera){
    const {frustum,clipBounds,identity,box}=this.view
    const mesh=this.mesh
    // A context loss can skip the previous pass's onAfterRender callback.
    this.restore?.()
    this.trim=false
    this.prepare?.(null,null,camera)
    if(mesh.count===0||mesh.geometry.drawRange.count===0)return false
    if(this.reflections&&clipBounds&&camera.isPerspectiveCamera)return this.reflections(this.view)
    if(!clipBounds||!this.bounds||!mesh.frustumCulled)return true
    const world=mesh.matrixWorld
    if(!world.equals(identity))return frustum.intersectsBox(box.copy(this.bounds).applyMatrix4(world))
    if(!frustum.intersectsBox(this.bounds))return false
    if(!this.parts)return true
    if(mesh.isInstancedMesh&&!this.staticInstances){
      this.start=0
      this.end=this.instanceEnd()
      this.trim=this.end>0
      return this.trim
    }
    // Trim only the invisible prefix and suffix to retain a single draw.
    const parts=this.parts,range=mesh.geometry.drawRange
    const start=this.staticInstances?0:range.start,count=this.staticInstances?mesh.count:start+range.count
    let first=0,last=parts.length-1
    while(last>=0&&parts[last].start>=count)last--
    while(first<=last&&(parts[first].end<=start||!this.visiblePart(parts[first])))first++
    if(first>last)return false
    while(last>first&&!this.visiblePart(parts[last]))last--
    this.start=Math.max(start,parts[first].start)
    this.end=Math.min(count,parts[last].end)
    this.trim=true
    return true
  }
}

const harborViews=new WeakMap()
function harborView(scene){
  if(harborViews.has(scene))return harborViews.get(scene)
  const view={camera:null,pass:0,frustum:new T.Frustum(),identity:new T.Matrix4(),box:new T.Box3(),eye:new T.Vector3()}
  harborViews.set(scene,view)
  const projection=new T.Matrix4(),before=scene.onBeforeRender,after=scene.onAfterRender
  scene.onBeforeRender=function(renderer,world,camera,target){
    before.call(this,renderer,world,camera,target)
    view.pass++
    view.camera=camera.isArrayCamera||renderer?.xr?.isPresenting?null:camera
    view.clipBounds=view.camera&&renderer?.isWebGLRenderer&&(camera.isPerspectiveCamera||camera.isOrthographicCamera)
    if(view.clipBounds){
      view.eye.setFromMatrixPosition(camera.matrixWorld)
      view.frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    }
  }
  scene.onAfterRender=function(renderer,world,camera){
    view.camera=null
    after.call(this,renderer,world,camera)
  }
  return view
}

function harborLimits(scene){
  const view=harborView(scene)
  return function limit(mesh,margin=1,parts){
    mesh.layers=new HarborLayers(mesh,view,margin,parts)
  }
}

// Each span is contiguous. WebGL has no base-instance draw, so bind views
// into the same immutable buffers, with the first visible instance as origin.
function coastalSpans(scene,mesh,ends){
  const shape=mesh.geometry,parts=[],point=new T.Vector3(),pose=new T.Matrix4(),box=new T.Box3()
  const instanced=mesh.isInstancedMesh
  if(instanced&&!shape.boundingBox)shape.computeBoundingBox()
  let start=0
  for(const end of ends){
    if(end===start)continue
    const bounds=new T.Box3()
    for(let index=start;index<end;index++){
      if(instanced){
        mesh.getMatrixAt(index,pose)
        bounds.union(box.copy(shape.boundingBox).applyMatrix4(pose))
      }else bounds.expandByPoint(point.fromBufferAttribute(shape.attributes.position,shape.index.array[index]))
    }
    parts.push({start,end,bounds:bounds.expandByScalar(.02)})
    start=end
  }
  if(!instanced){
    harborLimits(scene)(mesh,0,parts)
    return
  }
  const buffers=[]
  function bind(target,name){
    const attribute=target[name],stride=attribute.itemSize
    const data=new T.InstancedInterleavedBuffer(attribute.array,stride)
    const views=new Map()
    for(const {start} of parts)views.set(start,new T.InterleavedBufferAttribute(data,stride,start*stride,attribute.normalized))
    target[name]=views.get(0)
    buffers.push({target,name,views})
  }
  bind(mesh,'instanceMatrix')
  if(mesh.instanceColor)bind(mesh,'instanceColor')
  if(shape.attributes.litStation)bind(shape.attributes,'litStation')
  mesh.layers=new HarborLayers(mesh,harborView(scene),0,parts,offset=>{
    for(const {target,name,views} of buffers)target[name]=views.get(offset)
  })
}

function coastalRows(scene,mesh,stride){
  const count=mesh.isInstancedMesh?mesh.count:mesh.geometry.index.count
  const ends=[]
  for(let end=stride;end<count;end+=stride)ends.push(end)
  ends.push(count)
  coastalSpans(scene,mesh,ends)
}

function harborContact(scene,land,settings,name='hercules-water-contact'){
  const batches=new Map(),level=land.shoreline+.072,timer={value:0}
  const limit=harborLimits(scene)
  const reach=settings.wet?137:205
  const material=new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.waveTime=timer
    shader.uniforms.washReach={value:reach}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 washSite;
      varying vec2 washProfile;
      varying float washFade;
      uniform float washReach;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      washSite=transformed.xz;
      washProfile=uv;
      vec3 separation=position-cameraPosition;
      float extent=washReach*(.71+.29*uv.y);
      washFade=1.-smoothstep(.21*extent*extent,extent*extent,dot(separation,separation));`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 washSite;
      varying vec2 washProfile;
      varying float washFade;
      uniform float waveTime;`).replace('#include <color_fragment>',`
      vec2 samplePos=washSite;
      ${harborFlow}
      float surge=sin(wavePhase)*(1.-smoothstep(1.2,4.7,fwidth(wavePhase)));
      float ripple=dot(localFlow,vec2(6.83,-16.5))+waveTime*1.79+surge*1.05;
      float glint=sin(ripple)*(1.-smoothstep(1.2,4.3,fwidth(ripple)));
      float swell=.5+.5*sin(crest+surge*.62)*(1.-smoothstep(1.2,4.7,fwidth(crest)));
      float band=washProfile.x;
      float width=max(.032,.66*fwidth(band));
      float foamLine=.19+.15*swell+.088*surge+.031*glint;
      float lace=1.-smoothstep(.02,.083+width,abs(band-foamLine));
      float shade=1.-smoothstep(.036,.78,band+.046*surge-.055*swell);
      float edge=1.-smoothstep(.023,.185+width,band);
      float flecks=smoothstep(.24,.92,swell+.22*glint+.19*surge);
      float froth=lace*flecks*(1.-smoothstep(.12,.65,width));
      diffuseColor.rgb=mix(vec3(.012,.055,.064),vec3(.57,.76,.71),froth);
      diffuseColor.a=washFade*washProfile.y*(.26*shade+.24*edge+.41*froth)*(1.-smoothstep(.64,1.,band));`)
    shorelineClip(shader,land.coastMask,'washSite')
  }
  const bankPoint=new T.Vector3()
  function strip(points,intensity,loop=false,boat=0){
    const [east,south]=points[0],zone=land.group(east,south)
    if(!batches.has(zone))batches.set(zone,{positions:[],uv:[],indices:[],slides:[],strips:[]})
    const {positions,uv,indices,slides,strips}=batches.get(zone),first=positions.length/3
    const start=indices.length,bounds=new T.Box3()
    for(const [east,south,across,along,slopeEast=0,slopeSouth=0] of points){
      const site=positions.length/3
      positions.push(east,level,south,east+across,level,south+along)
      bounds.expandByPoint(bankPoint.set(east,level,south))
      bounds.expandByPoint(bankPoint.set(east+across,level,south+along))
      uv.push(0,intensity,255,intensity)
      if(boat){
        while(slides.length<site*3)slides.push(0)
        slides.push(boat,slopeEast,slopeSouth,boat,slopeEast,slopeSouth)
      }
      if(site!==first)indices.push(site-2,site-1,site,site,site-1,site+1)
    }
    const last=positions.length/3-2
    if(loop)indices.push(last,last+1,first,first,last+1,first+1)
    // Leave headroom for the hull intersection to slide and for float rounding.
    bounds.expandByScalar(boat?1:.01)
    strips.push({start,end:indices.length,bounds,reach:reach*(.71+.29*intensity/255)+.01})
  }
  function pier(east,south,length,angle,slips){
    const sine=Math.sin(angle),cosine=Math.cos(angle),half=slips?2.1:4.5,reach=slips?.68:1.14
    const steps=Math.ceil(length/9),points=[]
    for(const side of [-1,1])for(let index=0;index<=steps;index++){
      const station=length*(side<0?index/steps:1-index/steps)
      const width=side*half,cap=index===0?side:index===steps?-side:0
      points.push([east+station*sine+width*cosine,south+station*cosine-width*sine,
        reach*(cap*sine+side*cosine),reach*(cap*cosine-side*sine)])
    }
    strip(points,slips?184:255,true)
  }
  function vessel(positions,base,sections,scale,boat){
    const rim=[]
    function intersection(low,high){
      const depth=positions[high+1]-positions[low+1]
      const ratio=(level-positions[low+1])/depth
      rim.push([T.MathUtils.lerp(positions[low],positions[high],ratio),T.MathUtils.lerp(positions[low+2],positions[high+2],ratio),0,0,
        (positions[low]-positions[high])/depth,(positions[low+2]-positions[high+2])/depth])
    }
    for(let station=0;station<sections;station++){
      const low=base+station*6,next=base+(station+1)%sections*6
      intersection(low,low+3)
      intersection(next,low+3)
    }
    const reach=.32+.16*scale
    for(let station=0;station<rim.length;station++){
      const before=rim.at(station-1),after=rim[(station+1)%rim.length]
      const across=after[1]-before[1],along=before[0]-after[0]
      const width=reach/Math.hypot(across,along)
      rim[station][2]=across*width
      rim[station][3]=along*width
    }
    strip(rim,143,true,boat)
  }
  function draw(){
    let floating
    for(const [zone,{positions,uv,indices,slides,strips}] of batches){
      const shape=new T.BufferGeometry()
      shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      shape.setAttribute('uv',new T.BufferAttribute(new Uint8Array(uv),2,true))
      shape.setIndex(indices)
      shape.computeBoundingSphere()
      const {center,radius}=shape.boundingSphere
      if(slides.length){
        const data=new Float32Array(positions.length)
        data.set(slides)
        shape.setAttribute('hullSlide',new T.BufferAttribute(data,3))
        if(!floating){
          floating=material.clone()
          floating.customProgramCacheKey=()=>`water-contact-floating-${timer.boatRise.value.length}`
          floating.onBeforeCompile=shader=>{
            material.onBeforeCompile(shader)
            shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
              attribute vec3 hullSlide;
              ${vesselMotion(shader,timer.boatRise)}`).replace('#include <begin_vertex>',`#include <begin_vertex>
              int vessel=int(hullSlide.x);
              vec3 edge=vec3(-hullSlide.y,1.,-hullSlide.z);
              vec3 offset=vesselShift(position,vessel);
              vec3 rotated=edge+tiltShift(edge,boatTilt[vessel].zw);
              transformed.xz+=offset.xz-rotated.xz*(offset.y/rotated.y);`)
          }
        }
      }
      const mesh=new T.Mesh(shape,slides.length?floating:material)
      mesh.name=name;mesh.renderOrder=-1
      mesh.onBeforeRender=(_renderer,_scene,camera)=>{
        const view=camera.matrixWorld.elements
        const squared=(view[12]-center.x)**2+(view[13]-center.y)**2+(view[14]-center.z)**2
        shape.setDrawRange(0,squared>(reach+radius)**2?0:shape.index.count)
      }
      limit(mesh,0,strips)
      zone.add(mesh)
    }
    batches.clear()
    const update=scene.userData.update
    scene.userData.update=sim=>{update?.(sim);timer.value=sim.clock??0}
  }
  return {strip,pier,vessel,draw,timer,limit}
}

function harborEnsign(anchor,timer,wet,boatScale=0){
  const width=2.88,height=width/1.25,columns=timer?boatScale?9:16:5,rows=timer?boatScale?4:6:2
  const positions=[],colors=[],indices=[],shade=new T.Color()
  for(let band=0;band<2;band++){
    shade.setHex(band?0xf9f8ec:0xce2334)
    for(let row=0;row<=rows/2;row++)for(let column=0;column<=columns;column++){
      const site=positions.length/3
      positions.push(width*column/columns,-height*(band/2+row/rows),0)
      colors.push(shade.r,shade.g,shade.b)
      if(row&&column)indices.push(site-columns-2,site-1,site,site-columns-2,site,site-columns-1)
    }
  }
  const shape=new T.BufferGeometry(),cloth=new T.Float32BufferAttribute(positions,3)
  shape.setAttribute('position',cloth)
  shape.setAttribute('color',new T.BufferAttribute(Uint8Array.from(colors,value=>Math.round(value*255)),3,true))
  shape.setIndex(indices);shape.boundingSphere=new T.Sphere(new T.Vector3(0,0,0),width+height)
  const mesh=new T.Mesh(shape,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.name=boatScale?'hercules-sail-ensign':'hercules-club-ensign'
  if(boatScale)mesh.scale.setScalar(boatScale*.62)
  mesh.position.fromArray(anchor);mesh.rotation.y=-Math.atan2(rainfallWind.south,rainfallWind.east)
  const phaseShift=boatScale?anchor[0]*.031+anchor[2]*.009:0
  const gustSlope=new Float64Array(columns)
  let last=-1
  function wind(time){
    if(time>=last&&time-last<1/24)return
    last=time
    time+=phaseShift
    const gust=.59+.22*Math.sin(time*1.75)+.19*Math.sin(time*.64)
    const travel=time*(wet?5.56:6.7)-.58*Math.cos(time*1.75),sag=(wet?.71:.57)-.5*gust
    for(let step=1;step<=columns;step++)gustSlope[step-1]=.16*Math.sin(time*2.84-(step-.5)/columns*5.5)
    for(let first=0;first<cloth.count;first+=columns+1){
      // Both colour bands share the same moving seam, with separate normals.
      if(first===cloth.count/2){
        cloth.array.copyWithin(3*first,3*(first-columns-1),3*first)
        continue
      }
      let along=0,up=positions[3*first+1],across=0
      for(let step=1;step<=columns;step++){
        const ratio=(step-.5)/columns,phase=ratio*11.75-travel+positions[3*first+1]*.61
        const ripple=(.25+.75*ratio)*(.48+.46*gust)*Math.cos(phase)
        const slope=-sag*(.63+.74*ratio)+ratio*(.12*Math.sin(phase)+gustSlope[step-1])
        const advance=width/columns/Math.hypot(1,ripple,slope)
        along+=advance;up+=advance*slope;across+=advance*ripple
        cloth.setXYZ(first+step,along,up,across)
      }
    }
    cloth.needsUpdate=true;shape.computeVertexNormals()
  }
  wind(0)
  if(timer){
    cloth.setUsage(T.DynamicDrawUsage);shape.attributes.normal.setUsage(T.DynamicDrawUsage)
    if(boatScale)mesh.userData.wind=wind
    mesh.onBeforeRender=()=>wind(timer.value)
  }
  return mesh
}

function yachtClub(land,block,settings,contact){
  const detail=settings.quality>.8,high=settings.quality>=2,level=land.shoreline+1.824
  const {center:site,tiers,heading}=land.site.club
  const {x:east,y:south,z:rx,w:rz}=site
  const positions=[],indices=[],colors=[],fine=[],cladding=[],glazing=[],shade=new T.Color()
  const toWorld=(out,along,up)=>[east-rx*out+rz*along,level+up,south-rz*out-rx*along]
  function beam(out,along,up,width,length,height,color){
    block(...toWorld(out,along,up),width,height,length,color,heading)
  }
  function panel(target,tint,...points){
    const first=positions.length/3
    shade.setHex(tint)
    for(const corner of points){
      positions.push(...toWorld(...corner))
      colors.push(shade.r,shade.g,shade.b)
    }
    target.push(first,first+1,first+2,first,first+2,first+3)
  }
  function shadeLintel(){
    const dim=settings.wet?.74:.56
    for(let index=colors.length-6;index<colors.length;index++)colors[index]*=dim
  }
  function shell(out,along,depth,span,rows){
    const arc=high?18:detail?12:6,straight=Math.ceil((span-depth)/(detail?2.5:5))
    const path=[],radius=depth*.5,run=span-depth
    for(const sign of [1,-1]){
      for(let step=0;step<straight;step++)path.push([sign*radius,sign*run*(step/straight-.5)])
      for(let step=0;step<arc;step++){
        const phase=Math.PI*step/arc
        path.push([sign*radius*Math.cos(phase),sign*(run*.5+radius*Math.sin(phase))])
      }
    }
    const point=([cross,depth],height,inset=0)=>[out+cross*(1-inset/radius),along+depth*(1-2*inset/span),height]
    for(let index=0;index<path.length;index++){
      const left=path[index],right=path[(index+1)%path.length]
      for(let row=1;row<rows.length;row++){
        const [bottom,start]=rows[row-1],[top,end,tint]=rows[row]
        const glass=Array.isArray(tint),tone=glass?tint[(index*7+Math.floor(top))%tint.length]:tint
        if(glass&&detail)glazing.push(positions.length/3)
        panel(indices,tone,point(left,bottom,start),point(right,bottom,start),point(right,top,end),point(left,top,end))
        if(!glass)continue
        shadeLintel()
        if(!detail)continue
        const across=right[0]-left[0],depth=right[1]-left[1],width=.103/Math.hypot(across,depth)
        const side=[left[0]+across*width,left[1]+depth*width]
        panel(fine,0xdde6e4,point(left,bottom,start-.05),point(side,bottom,start-.05),point(side,top,end-.05),point(left,top,end-.05))
        shadeLintel()
      }
    }
    const [height,inset,finish]=rows.at(-1)
    if(inset!==0||Array.isArray(finish))return
    const cap=(up,offset,tone)=>{
      const center=positions.length/3
      shade.setHex(tone)
      positions.push(...toWorld(out,along,up));colors.push(shade.r,shade.g,shade.b)
      for(const corner of path){
        positions.push(...toWorld(...point(corner,up,offset)));colors.push(shade.r,shade.g,shade.b)
      }
      for(let index=0;index<path.length;index++)indices.push(center,center+index+1,center+(index+1)%path.length+1)
    }
    cap(height,0,height>0?0xb69871:finish)
    if(height<=0){
      if(!contact)return
      const lip=rows[0][1],points=path.map(corner=>toWorld(...point(corner,0,lip)))
      const strip=[]
      for(let index=2*straight+arc+1;index<path.length+straight+arc;index++){
        const slot=index%path.length,[east,,south]=points[slot]
        const [prevEast,,prevSouth]=points.at(slot-1),[nextEast,,nextSouth]=points[(slot+1)%path.length]
        const across=nextSouth-prevSouth,along=prevEast-nextEast
        const reach=T.MathUtils.clamp((point(path[slot],0,lip)[0]+14.9)*.8,.26,1.03)/Math.hypot(across,along)
        strip.push([east,south,across*reach,along*reach])
      }
      contact.strip(strip,229)
      return
    }
    cap(rows[0][0],rows[0][1],0xc4c8bf)
    if(!detail)return
    for(const start of [0,straight+arc]){
      for(let section=start;section<start+straight+arc;){
        const end=section<start+straight?Math.min(start+straight,section+2):section+1
        const left=path[section],right=path[end%path.length]
        const reveal=(top,bottom,tint)=>panel(cladding,tint,point(left,bottom,-.026),point(right,bottom,-.026),
          point(right,top,-.026),point(left,top,-.026))
        reveal(height-.063,height-.138,0x475259)
        if(high)reveal(height+.009,height-.05,0xa68058)
        if(high&&section<start+straight){
          const seam=[left[0],left[1]+Math.sign(left[0])*.023]
          panel(cladding,0x888f92,point(left,height-.337,-.012),point(seam,height-.337,-.012),
            point(seam,height-.141,-.012),point(left,height-.141,-.012))
        }
        section=end
      }
    }
    for(const base of [straight,2*straight+arc])for(let side=base;side<base+arc;side++){
      const left=path[side],right=path[(side+1)%path.length]
      for(const rise of [.58,1.07])panel(fine,0xe8e8da,point(left,height+rise-.034),point(right,height+rise-.034),
        point(right,height+rise+.034),point(left,height+rise+.034))
      if(side>base&&(side-base)%2===0)beam(out+left[0],along+left[1],height+.54,.071,.071,1.08,0xf7f8eb)
    }
  }
  const glass=[0x365561,0x4e6c73,0x335064,0x364b58,0x637782],trim=0xeff1ec
  const {z:radius,w:straight}=tiers[0],length=2*(radius+straight)
  const base=Math.min(-4.6,land.footing(east,south,2*radius,length,heading)-level)
  shell(0,0,2*radius,length,[[base,.3],[-1.7,.3,0x46585c],[-.39,.3,0x93958e],[-.26,0,0xd8d5c7],[0,0,0xc8c1ae]])
  for(let floor=0;floor<tiers.length-1;floor++){
    const {x:out,y:along,z:extent,w:halfRun}=tiers[floor+1]
    const up=floor*4.1,depth=2*extent,span=2*(halfRun+extent)
    shell(out,along,depth-3.9,span-9,[[up,0],[up+.39,0,0x566268],[up+3.32,-.36,glass],[up+3.62,-.36,0x243946]])
    shell(out,along,depth,span,[[up+3.55,.78],[up+3.76,0,0xd2d9d9],[up+4.1,0,trim]])
    if(!detail)continue
    for(const sign of [-1,1]){
      const edge=out+sign*depth*.5,run=span-depth
      for(const height of [.58,1.07])beam(edge,along,up+4.1+height,.071,run,.068,0xe8e8da)
      const posts=Math.ceil(run/3.8)
      for(let post=0;post<=posts;post++)beam(edge,along+run*(post/posts-.5),up+4.64,.071,.071,1.08,0xf7f8eb)
    }
  }
  for(const entry of [-31,14]){
    beam(-12.79,entry,3.29,4.28,10.62,.24,trim)
    beam(-12.79,entry,3.138,4.05,10.38,.081,0xad815c)
    for(const side of [-1,1]){
      beam(-14.37,entry+side*4.39,1.56,.23,.24,3.12,0x859092)
      beam(-14.37,entry+side*4.39,.18,.42,.42,.36,0x52595b)
      beam(-10.88,entry+side*2.17,1.51,.24,.23,3.02,trim)
      if(!detail)continue
      const left=entry+Math.min(0,side*2.09),right=entry+Math.max(0,side*2.09)
      glazing.push(positions.length/3)
      panel(fine,0x254352,[-10.92,left,.012],[-10.92,right,.012],[-10.92,right,2.94],[-10.92,left,2.94])
      shadeLintel()
      beam(-10.99,entry+side*.21,1.34,.073,.065,.98,0xe2d4ad)
      beam(-13.14,entry+side*3.67,3.082,2.75,.13,.039,0xfbf4dc)
    }
    beam(-10.91,entry,3.045,.28,4.56,.21,0xc7c9bf)
    if(detail){
      beam(-10.94,entry,1.47,.091,.085,2.94,0x94a3a9)
      beam(-11.69,entry,.022,1.42,4.27,.043,0x3c4a52)
    }
  }
  for(const sign of [-1,1]){
    const bank=-2.84+sign*2.04
    beam(bank,-11,16.64,4,20,.25,0x304152)
    for(const along of [-20.61,-11,-1.39])beam(bank,along,16.46,3.84,.12,.14,0x616e77)
    if(high){
      for(let line=0;line<=10;line++){
        const along=-21+line*2
        panel(cladding,0x8d9ea6,[bank-2,along-.0315,16.79],[bank+2,along-.0315,16.79],
          [bank+2,along+.0315,16.79],[bank-2,along+.0315,16.79])
      }
      for(const offset of [-1.97,-1,0,1,1.97]){
        const column=bank+offset
        panel(cladding,0xb1bcc0,[column-.022,-21,16.781],[column+.022,-21,16.781],
          [column+.022,-1,16.781],[column-.022,-1,16.781])
      }
    }
  }
  beam(-2.82,10,23.33,.38,.43,14.07,0xe9efeb)
  beam(-2.82,10,26.8,8.82,.21,.13,0xc2cbd2)
  if(detail){
    const sides=high?5:4
    function stay(start,end,tensioner){
      const stem=new T.Vector3().fromArray(start),delta=new T.Vector3().fromArray(end).sub(stem)
      const normal=new T.Vector3(-delta.y,delta.x,0).normalize()
      const tangent=normal.clone().cross(delta).normalize()
      const wire=high?.029:.034
      const rows=tensioner?[[0,.073],[.49,.073,0x909fa2],[.61,wire,0xc0ced1],[delta.length(),wire,0x64747a]]:
        [[0,wire],[delta.length(),wire,0x758387]]
      delta.normalize()
      let previous
      for(const [distance,radius,color] of rows){
        const center=stem.clone().addScaledVector(delta,distance),ring=[]
        for(let side=0;side<sides;side++){
          const phase=side*Math.PI*2/sides
          ring.push(center.clone().addScaledVector(normal,Math.cos(phase)*radius).addScaledVector(tangent,Math.sin(phase)*radius).toArray())
        }
        if(previous)for(let side=0;side<sides;side++){
          const next=(side+1)%sides
          panel(fine,color,previous[side],ring[side],ring[next],previous[next])
        }
        previous=ring
      }
    }
    for(const sign of [-1,1]){
      const end=[-2.82+sign*4.27,10,26.8]
      stay([-2.82,10,23.67],end,false)
      for(const along of [1.19,18.81]){
        const out=-2.82+sign*6.36
        beam(out,along,16.49,.52,.63,.18,0x67777c)
        beam(out,along,16.67,.24,.31,.24,0xbec8cb)
        stay([out,along,16.71],end,true)
      }
    }
  }
  const flag=harborEnsign(toWorld(-2.82,10,30.21),contact?.timer,settings.wet)
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.BufferAttribute(Uint8Array.from(colors,value=>Math.round(value*255)),3,true))
  shape.setIndex(indices.concat(fine,cladding));packHarborNormals(shape);shape.computeBoundingSphere()
  if(detail)shape.userData.claddingStart=indices.length+fine.length
  if(detail)glassMask(shape,glazing)
  const mesh=new T.Mesh(shape,harborGlass(settings))
  mesh.name='hercules-yacht-club';mesh.receiveShadow=true;mesh.castShadow=high
  const {center}=shape.boundingSphere,range=high?285:195,main=indices.length
  if(detail)mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    const view=camera.matrixWorld.elements
    const squared=(view[12]-center.x)**2+(view[13]-center.y)**2+(view[14]-center.z)**2
    shape.setDrawRange(0,squared>range*range?main:shape.index.count)
  }
  land.group(east,south).add(mesh,flag)
  return (across,depth)=>{
    const lateral=(across-east)*rx+(depth-south)*rz
    const along=(across-east)*rz-(depth-south)*rx
    return Math.hypot(lateral,Math.max(0,Math.abs(along)-straight))-radius
  }
}

function promenadeLamps(scene,lamps,settings){
  const detail=settings.quality>.8
  const dark=0x293938,bronze=0x937241,light=0xfcefc9
  const profile=detail?[[.22,0],[.22,.14,dark],[.17,.19,bronze],[.136,.64,dark],[.143,.67,bronze],
    [.093,.78,dark],[.066,4.54,dark],[.135,4.62,bronze],[.135,4.68,dark],[.207,4.83,dark],
    [.214,4.89,bronze],[.301,5.39,light],[.35,5.4,dark],[.35,5.46,bronze],[.127,5.68,dark],
    [.049,5.69,bronze],[.043,5.83,dark],[.006,5.91,bronze]]:
    [[.18,0],[.15,.59,dark],[.094,.73,dark],[.069,4.63,dark],[.203,4.9,dark],[.31,5.42,light],[.01,5.74,dark]]
  const positions=[],colors=[],indices=[],shade=new T.Color(),steps=detail?10:6
  for(let row=1;row<profile.length;row++){
    const first=positions.length/3
    shade.setHex(profile[row][2])
    for(let segment=0;segment<steps;segment++){
      const phase=2*Math.PI*segment/steps,current=first+segment*2,next=first+(segment+1)%steps*2
      if(detail&&profile[row][2]===light)shade.setHex([0xfff8db,0xf3ddab,0xe4ded0,0xc9d1d5,0xdce1df][segment%5])
      for(const [radius,up] of [profile[row-1],profile[row]]){
        positions.push(radius*Math.cos(phase),up,radius*Math.sin(phase))
        colors.push(shade.r,shade.g,shade.b)
      }
      indices.push(current,current+1,next,current+1,next+1,next)
    }
  }
  const plain=indices.length
  if(detail){
    shade.setHex(dark)
    for(let segment=0;segment<steps;segment++){
      const phase=2*Math.PI*segment/steps,start=positions.length/3
      for(const [radius,up] of [[.215,4.88],[.303,5.397]])for(const edge of [-.014,.014]){
        positions.push(radius*Math.cos(phase)-edge*Math.sin(phase),up,radius*Math.sin(phase)+edge*Math.cos(phase))
        colors.push(shade.r,shade.g,shade.b)
      }
      indices.push(start,start+2,start+1,start+1,start+2,start+3)
    }
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.BufferAttribute(Uint8Array.from(colors,value=>Math.round(value*255)),3,true))
  shape.setIndex(indices);shape.computeVertexNormals()
  const finish=detail?new T.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:settings.wet?.28:.51}):new T.MeshLambertMaterial({vertexColors:true})
  if(detail){
    finish.customProgramCacheKey=()=>'hercules-promenade-lantern'
    finish.onBeforeCompile=shader=>{
      shader.uniforms.bulbColor={value:new T.Color(settings.wet?0xffc66a:0xffeba9).multiplyScalar(settings.wet?.46:.14)}
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        uniform vec3 bulbColor;`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=bulbColor*smoothstep(.26,.58,diffuseColor.g);`)
    }
  }
  const fixtures=new T.InstancedMesh(shape,finish,lamps.length)
  fixtures.name='hercules-promenade-lamps'
  lamps.forEach((anchor,index)=>fixtures.setMatrixAt(index,new T.Matrix4().makeTranslation(...anchor)))
  if(detail)fixtures.onBeforeRender=(_renderer,_scene,camera)=>{
    const view=camera.matrixWorld.elements
    const close=lamps.some(([east,up,south])=>(east-view[12])**2+(up+5-view[13])**2+(south-view[14])**2<86**2)
    shape.setDrawRange(0,close?shape.index.count:plain)
  }
  scene.add(fixtures)
}

let pavingGrain
function quayAggregate(){
  if(pavingGrain)return pavingGrain
  const size=256,random=generator(61345),values=new Uint8Array(size*size)
  const layer=new Float32Array(size*size)
  for(const [period,weight] of [[8,.26],[32,.32],[128,.42]]){
    const nodes=Float32Array.from({length:period*period},random)
    for(let row=0;row<size;row++){
      const depth=row*period/size,top=Math.floor(depth),next=(top+1)%period
      for(let column=0;column<size;column++){
        const width=column*period/size,left=Math.floor(width),right=(left+1)%period
        const upper=T.MathUtils.lerp(nodes[top*period+left],nodes[top*period+right],width-left)
        const lower=T.MathUtils.lerp(nodes[next*period+left],nodes[next*period+right],width-left)
        layer[row*size+column]+=weight*T.MathUtils.lerp(upper,lower,depth-top)
      }
    }
  }
  for(let index=0;index<values.length;index++)values[index]=Math.round(255*(.69*layer[index]+.31*random()))
  pavingGrain=new T.DataTexture(values,size,size,T.RedFormat)
  pavingGrain.generateMipmaps=true
  pavingGrain.minFilter=T.LinearMipmapLinearFilter;pavingGrain.magFilter=T.LinearFilter
  pavingGrain.wrapS=pavingGrain.wrapT=T.RepeatWrapping
  pavingGrain.anisotropy=4;pavingGrain.needsUpdate=true
  return pavingGrain
}

function quayFinish(settings,contact){
  const surface={map:masonry(),vertexColors:true,side:T.DoubleSide}
  if(!contact)return new T.MeshLambertMaterial(surface)
  const finish=new T.MeshStandardMaterial({...surface,bumpMap:quayAggregate(),bumpScale:.11,roughness:settings.wet?.51:.84})
  finish.customProgramCacheKey=()=>'hercules-quay-stone'
  finish.onBeforeCompile=shader=>{
    shader.uniforms.washClock=contact.timer
    shader.uniforms.pavingRain={value:Number(!!settings.wet)}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec3 quaySite;
      attribute vec3 furnitureSite;
      varying vec2 stoneLocation;
      varying vec3 paving;
      varying vec3 fixture;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      paving=quaySite;
      stoneLocation=position.xz;
      fixture=furnitureSite/512.;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 stoneLocation;
      varying vec3 paving;
      varying vec3 fixture;
      uniform float washClock;
      uniform float pavingRain;`).replace('#include <map_fragment>',`
      vec2 slab=paving.xy/vec2(1.2,.6);
      vec2 pixel=max(fwidth(slab),vec2(.0001));
      float stoneGrain=texture2D(bumpMap,paving.xy/2.43).r-.5;
      float isWalk=step(-.001,paving.y);
      vec3 blocks=texture2D(map,vMapUv).rgb;
      slab.x+=.5*mod(floor(slab.y),2.);
      vec2 seam=abs(fract(slab+.5)-.5);
      vec2 coverage=(1.-smoothstep(vec2(.002),vec2(.008)+pixel*.58,seam))*(1.-smoothstep(.018,.19,pixel));
      float joint=max(coverage.x,coverage.y);
      float faceTint=fract(dot(floor(slab),vec2(.3183,.6857)))-.5;
      float pavingFade=1.-smoothstep(.11,.61,max(pixel.x,pixel.y));
      vec3 aggregate=vec3(.49,.45,.39)*(1.+pavingFade*(.16*faceTint-.52*joint+.78*stoneGrain));
      diffuseColor.rgb*=mix(blocks,aggregate,isWalk);
      float wash=paving.z;
      vec2 wallPixel=fwidth(stoneLocation);
      if(wash<.95){
        vec2 samplePos=stoneLocation;
        float waveTime=washClock;
        ${harborFlow}
        float surge=sin(wavePhase)*(1.-smoothstep(1.2,4.7,dot(wallPixel,vec2(2.17,4.13))));
        float swell=sin(crest+surge*.62)*(1.-smoothstep(1.2,4.7,dot(wallPixel,vec2(.74,.81))));
        wash-=(.86+.30*pavingRain)*(.034*surge+.066*swell);
        float lace=1.-smoothstep(.012,.056,abs(wash-.17+.057*stoneGrain));
        diffuseColor.rgb+=vec3(.065,.08,.078)*lace*smoothstep(-.3,.92,surge+swell*.53);
      }
      float pool=sin(paving.x*.48+paving.y*.63)+.57*cos(paving.x*1.39-paving.y*1.67);
      float soaked=pavingRain*isWalk*(.36+.57*smoothstep(.16,1.33,pool-.64*stoneGrain)+.37*joint);
      float damp=max(1.-smoothstep(.16,.72,wash),min(1.,soaked));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.64,.68),damp);
      if(abs(fixture.z)>.5){
        float shade;
        if(fixture.z<0.){
          shade=.64*(1.-smoothstep(.165,.49,length(fixture.xy)));
        }else{
          vec2 foot=max(abs(vec2(fixture.x,abs(fixture.y)-.74))-vec2(.245,.055),vec2(0.));
          vec2 seat=max(abs(fixture.xy)-vec2(.2,.89),vec2(0.));
          vec2 bin=max(abs(fixture.xy-vec2(-.03,1.74))-vec2(.215),vec2(0.));
          shade=.41*(1.-smoothstep(0.,.145,length(foot)))+.24*(1.-smoothstep(0.,.33,length(seat)));
          shade+=.58*(1.-smoothstep(0.,.193,length(bin)));
        }
        diffuseColor.rgb*=1.-shade*(.62+.38*pavingFade);
      }`)
      .replace('#include <normal_fragment_maps>',`
      vec2 direction=sign(fract(slab+.5)-.5);
      vec2 bevel=direction*coverage*(1.-coverage)*3.76;
      vec2 slabSlope=vec2(dot(bevel,dFdx(paving.xy)/vec2(1.2,.6)),dot(bevel,dFdy(paving.xy)/vec2(1.2,.6)));
      vec2 grainSlope=vec2(dFdx(stoneGrain),dFdy(stoneGrain));
      vec2 wallSlope=vec2(dFdx(blocks.r),dFdy(blocks.r));
      vec2 slope=mix(.44*wallSlope,(.39*grainSlope+slabSlope*12.)*pavingFade,isWalk)*bumpScale*(1.-.53*damp);
      normal=perturbNormalArb(-vViewPosition,normal,slope,faceDirection);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.29,damp);`)
  }
  return finish
}

function lifeRings(scene,rings,settings){
  const high=settings.quality>=2,positions=[],colors=[],indices=[],shade=new T.Color()
  function strip(start,arc,sections,sides,tone,path){
    shade.setHex(tone)
    for(let step=0;step<=sections;step++){
      const fraction=step/sections,angle=start+arc*fraction
      const [distance,radius]=path(fraction),base=positions.length/3
      for(let corner=0;corner<sides;corner++){
        const phase=corner*Math.PI*2/sides,reach=distance+radius*Math.cos(phase)
        positions.push(reach*Math.cos(angle),reach*Math.sin(angle),radius*Math.sin(phase))
        colors.push(shade.r,shade.g,shade.b)
        if(!step)continue
        const current=base+corner,next=base+(corner+1)%sides
        indices.push(current-sides,current,next,next,next-sides,current-sides)
      }
    }
  }
  for(let side=0;side<4;side++){
    const phase=side*Math.PI/2
    strip(phase-.156,.312,high?3:2,high?10:8,0xfff9ec,fraction=>[.27,.071+.005*Math.sin(Math.PI*fraction)])
    strip(phase+.156,Math.PI/2-.312,high?9:6,high?10:8,0xf65d21,()=>[.27,.071])
    strip(phase,Math.PI/2,high?12:8,high?5:4,0xe1c69a,fraction=>[.343+.054*Math.sin(Math.PI*fraction),.009])
  }
  const nearby=indices.length
  for(let side=0;side<4;side++){
    const phase=side*Math.PI/2
    strip(phase-Math.PI/16,Math.PI/8,1,5,0xfff9ec,()=>[.27,.071])
    strip(phase+Math.PI/16,Math.PI*3/8,3,5,0xf65d21,()=>[.27,.071])
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.BufferAttribute(Uint8Array.from(colors,value=>Math.round(value*255)),3,true))
  shape.setIndex(indices);packHarborNormals(shape);shape.setDrawRange(0,nearby)
  const buoys=new T.InstancedMesh(shape,new T.MeshLambertMaterial({vertexColors:true}),rings.length)
  buoys.name='hercules-quay-life-rings'
  rings.forEach((matrix,index)=>buoys.setMatrixAt(index,matrix))
  const range=settings.wet?45:69
  buoys.onBeforeRender=(_renderer,_scene,camera)=>{
    const view=camera.matrixWorld.elements
    const close=rings.some(({elements:pose})=>(pose[12]-view[12])**2+(pose[13]-view[13])**2+(pose[14]-view[14])**2<range*range)
    shape.setDrawRange(close?0:nearby,close?nearby:shape.index.count-nearby)
  }
  scene.add(buoys)
}

function furnitureShadows(shape,fixtures){
  const {position,quaySite}=shape.attributes
  const local=new Int16Array(position.count*3)
  let nearest=0
  for(let start=8;start<position.count-24;start+=32){
    const first=quaySite.getX(start),last=quaySite.getX(start+1)
    while(nearest<fixtures.length&&fixtures[nearest].station<first-2.8)nearest++
    const anchor=fixtures[nearest]
    if(!anchor||anchor.station>last+2.8)continue
    const {east,south,across,along,bench}=anchor
    for(let vertex=start;vertex<start+4;vertex++){
      const horizontal=position.getX(vertex)-east,depth=position.getZ(vertex)-south
      local[3*vertex]=Math.round((-across*horizontal-along*depth)*512)
      local[3*vertex+1]=Math.round((-along*horizontal+across*depth)*512)
      local[3*vertex+2]=bench?512:-512
    }
  }
  shape.setAttribute('furnitureSite',new T.BufferAttribute(local,3))
}

function quay(scene,path,block,{shoreline:level,groundAt,docks},settings,contact,clubGap){
  const positions=[],colors=[],indices=[],uv=[]
  const rings=[],lamps=[],sites=[],fixtures=[]
  const palette=[0xaaa998,0xe3e2d2,0xfbf8ed,0xf6f2dc,0xcdc9bc,0xb8b4ac,0x8b887a,0x565e53].map(color=>new T.Color(color))
  const start=Math.floor(quayStart/path.step),end=Math.floor(quayEnd/path.step)
  function section(station){
    const sample=path.get(station),span=quaySpan(station*path.step)
    const edge=(sample.width??path.track.width)+5.5
    const upper=roadHeight(sample,-edge,path.track.width+5.52)-.35,walk=level+1.8
    const outer=edge+span+4.32
    const east=sample.x-sample.rx*outer,south=sample.z-sample.rz*outer,bed=groundAt(east,south)
    const curb=walk+.18*smooth(.15,2.71,clubGap(east,south))
    const base=Math.min(level-1.4,bed-.9)
    const nearestEnd=Math.min(station-start,end-station)*path.step
    const ledge=T.MathUtils.lerp(3.52,2,smooth(0,24,nearestEnd))
    const points=[[edge,upper],[edge+ledge,upper],[edge+span,walk],[edge+span+3.6,walk],
      [outer-.32,curb],[outer,curb],[outer,walk-.51],[outer,level+.26],[outer,base]]
    return points.map(([offset,height])=>[sample.x-sample.rx*offset,height,sample.z-sample.rz*offset])
  }
  function cap(row){
    const first=positions.length/3,base=row.at(-1)[1]
    for(let index=0;index<=5;index++){
      const [east,up,south]=row[index]
      const across=Math.hypot(east-row[0][0],south-row[0][2])
      positions.push(east,up,south,east,base,south)
      if(contact)sites.push(across,-1,up-level,across,-1,base-level)
      colors.push(.78,.76,.71,.19,.23,.22)
      uv.push(across/10,up/9,across/10,base/9)
      const next=first+index*2
      if(index)indices.push(next-2,next-1,next,next,next-1,next+1)
    }
  }
  const initial=section(start),lengths=new Float64Array(8),shore=[]
  const separation=([east,up,south],[next,high,far])=>Math.hypot(east-next,up-high,south-far)
  let from=initial,station=6,furniture=8
  for(let index=start;index<end;index++){
    const point=path.get(index),to=section(index+1)
    const frontage=Math.hypot(to[5][0]-from[5][0],to[5][2]-from[5][2])
    if(contact){
      const [east,,south]=from[5]
      const reach=Math.min(.84,.23+frontage*.34)
      shore.push([east,south,-point.rx*reach,-point.rz*reach])
      if(index===end-1){
        const next=path.get(index+1)
        shore.push([to[5][0],to[5][2],-next.rx*.84,-next.rz*.84])
        contact.strip(shore,210)
      }else if(shore.length===34){
        contact.strip(shore,210)
        shore.splice(0,33)
      }
    }
    for(let strip=0;strip<palette.length;strip++){
      const startIndex=positions.length/3,tint=palette[strip].clone().multiplyScalar(1.12+0.064*Math.sin(index*1.621))
      positions.push(...from[strip],...to[strip],...from[strip+1],...to[strip+1])
      const length=strip>=5?frontage:separation(from[strip],to[strip])
      for(let corner=0;corner<4;corner++){
        colors.push(tint.r,tint.g,tint.b)
        const row=corner%2?to:from,[east,up,south]=row[strip+Math.floor(corner/2)]
        const along=lengths[strip]+length*(corner%2)
        if(contact)sites.push(along,strip===2?(corner<2?0:3.6):-1,up-level)
        if(strip>=5)uv.push(along/10,up/9)
        else if(strip===1||strip===3)uv.push(along/10,corner<2?0:separation(row[strip],row[strip+1])/9)
        else uv.push(east/10,south/9)
      }
      lengths[strip]+=length
      indices.push(startIndex,startIndex+1,startIndex+2,startIndex+1,startIndex+3,startIndex+2)
    }
    for(;station<lengths[5];station+=12){
      const [next,high,far]=to[5],up=T.MathUtils.lerp(high,from[5][1],(lengths[5]-station)/frontage)
      const across=(from[5][2]-far)/frontage,along=(next-from[5][0])/frontage,yaw=Math.atan2(along,across)
      const east=next-along*(lengths[5]-station),south=far+across*(lengths[5]-station)
      if(clubGap(east,south)<2.74)continue
      if(docks.some(dock=>dock.slips&&Math.abs(east-dock.east)<8&&Math.abs(south-dock.south)<4))continue
      const rung=(out,shift,high,width,tall,long,tone)=>block(east-across*out-along*shift,up+high,south-along*out+across*shift,width,tall,long,tone,-yaw)
      if(station%72!==30){
        rung(-.2,0,.041,.33,.082,.47,0x313839)
        rung(-.2,0,.28,.19,.56,.33,0x252e32)
        rung(-.2,0,.6,.24,.12,.59,0xcd9d40)
        continue
      }
      for(const side of [-0.29,0.29]){
        rung(0.18,side,-0.76,0.065,3.13,0.065,0xe6a242)
        rung(-0.06,side,0.79,0.54,0.071,0.074,0xf2b44d)
        rung(-0.3,side,0.4,0.065,0.81,0.065,0xe6a242)
      }
      for(let step=0;step<7;step++)rung(0.18,0,-0.18-0.31*step,0.092,0.068,0.57,0x9ba7a8)
      if(settings.quality>0.8){
        rung(-0.2,1.12,0.035,0.26,0.07,0.27,0x444b4e)
        rung(-0.2,1.12,0.73,0.09,1.46,0.09,0xb3b9b5)
        rung(-0.29,1.12,1.31,0.25,0.061,0.078,0x51575a)
        const ring=new T.Object3D()
        ring.position.set(east+across*0.34-along*1.12,up+1.04,south+along*0.34+across*1.12)
        ring.rotation.y=Math.PI/2-yaw;ring.updateMatrix();rings.push(ring.matrix)
      }
    }
    for(;furniture<lengths[2];furniture+=8){
      const span=separation(from[2],to[2]),fraction=1-(lengths[2]-furniture)/span
      const sample=(row,axis)=>T.MathUtils.lerp(from[row][axis],to[row][axis],fraction)
      const east=sample(2,0),up=from[2][1],south=sample(2,2)
      const yaw=Math.atan2(south-sample(3,2),east-sample(3,0)),across=Math.cos(yaw),along=Math.sin(yaw)
      if(docks.some(dock=>dock.slips&&Math.abs(east-dock.east)<9&&Math.abs(south-dock.south)<5))continue
      if(furniture%32===8){
        lamps.push([east-across*.47,up,south-along*.47])
        if(contact)fixtures.push({station:furniture,east:east-across*.47,south:south-along*.47,across,along,bench:false})
        continue
      }
      if(settings.quality<=.8||Math.abs(point.curve)>=.012)continue
      const fixture=(out,shift,high,width,tall,long,tone)=>block(east-across*out-along*shift,up+high,south-along*out+across*shift,width,tall,long,tone,-yaw)
      if(furniture%32===24){
        if(contact)fixtures.push({station:furniture,east:east-across*.52,south:south-along*.52,across,along,bench:true})
        for(const side of [-0.74,0.74]){
          fixture(0.52,side,0.23,0.49,0.46,0.11,0x434c49)
          fixture(0.27,side,0.69,0.055,0.55,0.075,0x434c49)
          if(settings.quality>=2){
            fixture(.74,side,.62,.046,.21,.046,0x394748)
            fixture(.52,side,.74,.49,.046,.075,0x555f61)
          }
        }
        for(let slat=0;slat<4;slat++)fixture(0.31+slat*0.137,0,0.49,0.12,0.065,2.04,0x93613c)
        for(let slat=0;slat<3;slat++)fixture(0.32,0,0.65+slat*0.139,0.058,0.121,2.04,0xac764d)
        fixture(.49,1.74,.383,.43,.766,.43,0x425253)
        fixture(.49,1.74,.79,.474,.067,.474,0x81908c)
        fixture(.49,1.74,.881,.38,.129,.38,0x242928)
        fixture(.49,1.74,.983,.475,.083,.475,0x465556)
      }
      if(furniture%32===0){
        fixture(3.21,0,0.01,0.39,0.024,0.75,0x394044)
        for(let rib=-3;rib<=3;rib++)fixture(3.21,rib*0.092,0.026,0.37,0.017,0.036,0x828580)
      }
    }
    from=to
  }
  cap(initial);cap(from)
  promenadeLamps(scene,lamps,settings)
  const shape=harborStone(positions,colors,uv,indices)
  if(contact){
    shape.setAttribute('quaySite',new T.Float32BufferAttribute(sites,3))
    furnitureShadows(shape,fixtures)
  }
  const paved=new T.Mesh(shape,quayFinish(settings,contact))
  paved.material.color.multiplyScalar(1.25)
  paved.name='hercules-quay'
  paved.receiveShadow=true;scene.add(paved)
  if(rings.length)lifeRings(scene,rings,settings)
}

function tidalStone(scene,level,swell=1,harborClock){
  const material=new T.MeshStandardMaterial({roughness:.83,flatShading:true})
  const tide={value:level},clock=harborClock??{value:0},update=scene.userData.update
  if(!harborClock)scene.userData.update=sim=>{update?.(sim);clock.value=sim.clock??0}
  else material.defines={HARBOR_STONE:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.washClock=clock
    shader.uniforms.stoneTide=tide
    shader.uniforms.waveStrength={value:swell}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 revetmentPosition;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      revetmentPosition=(instanceMatrix*vec4(transformed,1.)).xyz;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 revetmentPosition;
      uniform float washClock;
      uniform float waveStrength;
      uniform float stoneTide;`).replace('#include <color_fragment>',`#include <color_fragment>
      #ifdef HARBOR_STONE
      vec2 samplePos=revetmentPosition.xz;
      float waveTime=washClock;
      ${harborFlow}
      float surge=sin(wavePhase)*(1.-smoothstep(1.2,4.7,fwidth(wavePhase)));
      float ripple=.54*sin(crest+surge*.62)*(1.-smoothstep(1.2,4.7,fwidth(crest)))+.28*surge;
      #else
      float surge=dot(revetmentPosition.xz,vec2(.93,1.56));
      float ripple=sin(surge+washClock*1.12)+.36*sin(surge*2.66-washClock*.76);
      #endif
      float above=revetmentPosition.y-stoneTide;
      float stain=above-.123*ripple*waveStrength;
      float damp=1.-smoothstep(.13,.78,stain);
      float lace=1.-smoothstep(.02,.113,abs(stain-.09));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.44,.57,.54),damp);
      diffuseColor.rgb+=vec3(.2,.24,.22)*lace*smoothstep(.09,.69,ripple)*waveStrength;
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.28,damp);`)
  }
  return material
}

export const harborSignal=`
  vec3 harborSignal(float time,float side){
    vec3 hue=side<0.?vec3(1.,.038,.011):vec3(.014,.83,.285);
    float phase=cos(time*2.0943951+side*1.57);
    return hue*(.06+1.73*smoothstep(.61,.97,phase));
  }
  float lanternLens(float radius,float distanceToEye){
    float focus=1.-smoothstep(23.,141.,distanceToEye);
    float center=1.-smoothstep(.12,.38,radius);
    float bloom=1./(1.+radius*radius*4.9);
    return mix(.92,.072+1.9*center+1.14*bloom,focus);
  }`

function hercules(scene,block,level,random,settings,docks,contact){
  const berths=[],revetment=[],stone=generator(63567),matrix=new T.Object3D()
  const positions=[],colors=[],indices=[],signals=[],services=[]
  const redCenter=new T.Vector3(),greenCenter=new T.Vector3()
  function beacon(east,south,angle,light){
    const steps=settings.quality>=2?24:12,shade=new T.Color()
    const side=Math.sign(Math.cos(angle))
    const center=side<0?redCenter:greenCenter
    center.set(east,level+9.51,south)
    const profile=[[1.66,2.87],[2.25,2.87,0x8c918a],[2.46,2.4,0xc9c5b7],[3.33,2.34,0xd6ceb9],
      [3.51,2.08,0xf2eee0],[5.43,1.78,0xf9f6ec],[6.33,1.64,light],[7.68,1.43,0xf9f6ec],
      [7.97,2.11,0x959997],[8.19,2.11,0xede9df],[8.2,1.19,0xd4cfc2],[8.86,1.19,light],
      [10.16,1.19,0x668590],[10.23,1.47,light],[10.41,1.47,light],[11.03,0.27,light],[11.31,0,0x3d4e52]]
    for(let step=0;step<steps;step++){
      const phase=angle+Math.PI*2*step/steps,nextPhase=angle+Math.PI*2*(step+1)/steps
      for(let band=1;band<profile.length;band++){
        const start=positions.length/3
        shade.setHex(profile[band][2])
        const tip=profile[band][1]===0
        for(const direction of [phase,nextPhase])for(const [up,radius] of [profile[band-1],profile[band]]){
          if(direction===nextPhase&&!radius)continue
          positions.push(east+radius*Math.sin(direction),level+up,south+radius*Math.cos(direction))
          colors.push(shade.r,shade.g,shade.b)
          if(contact)signals.push(band===12?side:0)
        }
        indices.push(start,start+2,start+1)
        if(!tip)indices.push(start+1,start+2,start+3)
      }
      if(!contact||step%(steps/12))continue
      const post=(radius,height,width,span,depth,tint,direction=phase)=>block(east+Math.sin(direction)*radius,level+height,south+Math.cos(direction)*radius,width,span,depth,tint,direction)
      post(1.19,9.51,0.078,1.35,0.091,0x333f45)
      post(2.01,8.68,0.065,1.05,0.075,0x576168)
      post(1.94,9.17,1.07,0.079,0.075,0xe6e8e3,phase+Math.PI/12)
      if(settings.quality>=2){
        post(1.94,8.71,1.07,.046,.055,0x98a2a7,phase+Math.PI/12)
        post(1.18,9.64,.634,.052,.066,0x364046,phase+Math.PI/12)
      }
    }
    block(east,level+11.75,south,0.08,1.42,0.08,0x475354)
  }
  function pier({east,south,length,angle,slips,access=0}){
    const cos=Math.cos(angle),sin=Math.sin(angle)
    contact?.pier(east,south,length,angle,slips)
    const edge=(along,side)=>[east+along*sin+side*cos,south+along*cos-side*sin]
    const [center,offset]=edge(length/2,0)
    block(center,level+0.4,offset,slips?4.2:9,2.28,length,0x71777f,angle)
    block(center,level+1.62,offset,slips?4.5:9.36,0.28,length,0xc5c0b2,angle)
    if(slips){
      for(const side of [-1,1]){
        const [across,depth]=edge(length/2,side*2.12)
        block(across,level+0.64,depth,0.16,0.35,length,0x424f50,angle)
        block(across,level+1.39,depth,0.19,0.22,length,0x343e43,angle)
      }
      const [endEast,endSouth]=edge(length,0)
      block(endEast,level+1.35,endSouth,4.41,0.31,0.22,0x303b40,angle)
      if(settings.quality>0.8)for(let station=13+access;station<length-1;station+=28){
        const [across,depth]=edge(station,0)
        services.push([across,level+1.76,depth,angle+Math.PI/2])
      }
      if(settings.quality>.8&&access>6)for(const side of [-1,1]){
        const sections=Math.ceil((access-4)/4.2),span=(access-4)/sections
        for(let index=0;index<=sections;index++){
          const [across,depth]=edge(3+index*span,side*2.08)
          block(across,level+2.28,depth,.065,1.08,.065,0x53626b,angle)
        }
        for(const height of [2.28,2.82]){
          const [across,depth]=edge(1+access*.5,side*2.08)
          block(across,level+height,depth,.064,.068,access-4,0xe6e5dc,angle)
        }
      }
    }else{
      const seaward=cos<0?-1:1
      const [lightEast,lightSouth]=edge(length-3.68,0)
      beacon(lightEast,lightSouth,angle,cos<0?0xb7332b:0x387c59)
      for(let station=0;station<length;station+=8){
        const segment=Math.min(8,length-station)
        const [across,depth]=edge(station+segment/2,4.07*seaward)
        block(across,level+2.04,depth,0.84,0.62,segment-0.052,station%24?0xb7b19f:0xa39d90,angle)
      }
      if(settings.quality>0.8)for(let row=0;row<3;row++){
        for(let station=0;station<length;station+=1.24+stone()*0.66){
          const [across,depth]=edge(station,(4.55+row*1.14+stone()*0.52)*seaward)
          matrix.position.set(across,level+0.65-row*0.48+stone()*0.33,depth)
          matrix.rotation.set(stone()*1.8,stone()*Math.PI,stone()*2.3)
          matrix.scale.set(0.96+stone()*0.62,0.88+stone()*0.55,1.08+stone()*0.62)
          matrix.updateMatrix()
          const shade=new T.Color(0xa49c89).multiplyScalar((0.62+stone()*0.46)*(1-row*0.18))
          revetment.push([matrix.matrix.clone(),shade])
        }
      }
    }
    for(let station=6+access;station<length;station+=14){
      for(const side of [-1,1]){
        const [postEast,postSouth]=edge(station,side*(slips?1.89:4.1))
        block(postEast,level+2.27,postSouth,0.25,1.34,0.26,0x354048,angle)
        if(!slips||random()<0.16)continue
        const scale=0.61+random()*0.59
        const [across,depth]=edge(station,side*(4.91+13.32*scale))
        berths.push([across,level,depth,angle-side*Math.PI/2+0.06*(random()-0.5),scale,postEast,postSouth])
      }
    }
  }
  for(const dock of docks)pier(dock)
  if(services.length)shorePower(scene,'hercules-shore-power',services,settings,quayLighting(settings))
  if(revetment.length){
    const rocks=new T.InstancedMesh(new T.DodecahedronGeometry(1),tidalStone(scene,level,settings.wet?1.16:.86,contact?.timer),revetment.length)
    rocks.name='hercules-breakwater-stone'
    revetment.forEach(([transform,shade],index)=>{rocks.setMatrixAt(index,transform);rocks.setColorAt(index,shade)})
    scene.add(rocks)
  }
  const lights=new T.BufferGeometry()
  lights.setAttribute('position',new T.Float32BufferAttribute(positions,3));lights.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  lights.setIndex(indices);packHarborNormals(lights)
  const finish=new T.MeshLambertMaterial({vertexColors:true})
  if(contact){
    lights.setAttribute('signalSide',new T.BufferAttribute(new Int8Array(signals),1))
    finish.customProgramCacheKey=()=>'hercules-lanterns'
    finish.onBeforeCompile=shader=>{
      shader.uniforms.signalTime=contact.timer
      shader.uniforms.redCenter={value:redCenter}
      shader.uniforms.greenCenter={value:greenCenter}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute float signalSide;
        varying vec3 lantern;
        varying vec3 lightOffset;
        uniform vec3 redCenter,greenCenter;
        uniform float signalTime;
        ${harborSignal}`).replace('#include <begin_vertex>',`#include <begin_vertex>
        lightOffset=abs(signalSide)*(position-(signalSide<0.?redCenter:greenCenter));
        lantern=abs(signalSide)*harborSignal(signalTime,signalSide);`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 lantern;
        varying vec3 lightOffset;
        ${harborSignal}`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float ringWidth=fwidth(lightOffset.y);
        if(lantern.g>0.){
          vec3 ray=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
          float radius=length(cross(ray,lightOffset));
          float rings=cos(lightOffset.y*83.)*(1.-smoothstep(.012,.047,ringWidth));
          float lens=lanternLens(radius,length(vViewPosition));
          diffuseColor.rgb*=.92+.08*rings;
          totalEmissiveRadiance+=lantern*lens*(1.+.13*rings);
        }`)
    }
  }
  const lanterns=new T.Mesh(lights,finish)
  lanterns.name='hercules-lanterns';scene.add(lanterns)
  return berths
}

function vesselMotion(shader,rise){
  shader.uniforms.boatRise=rise
  shader.uniforms.boatTilt=rise.tilt
  shader.uniforms.boatLevel=rise.level
  return `
    uniform float boatRise[${rise.value.length}];
    uniform vec4 boatTilt[${rise.value.length}];
    uniform float boatLevel;
    vec3 tiltShift(vec3 delta,vec2 slope){
      float cosine=sqrt(1.-dot(slope,slope));
      float lift=dot(slope,delta.xz);
      vec2 slide=-slope*(delta.y+lift/(1.+cosine));
      return vec3(slide.x,lift+(cosine-1.)*delta.y,slide.y);
    }
    vec3 vesselShift(vec3 point,int vessel){
      vec4 attitude=boatTilt[vessel];
      vec3 pivot=vec3(attitude.x,boatLevel,attitude.y);
      return tiltShift(point-pivot,attitude.zw)+vec3(0.,boatRise[vessel],0.);
    }`
}

function floatMaterial(material,rise,mode='mesh',vessel=0){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  const matrix=mode==='instance'?'instanceMatrix':mode==='flag'?'modelMatrix':null
  const selector=mode==='flag'?'ensignVessel':'int(vesselId)'
  material.customProgramCacheKey=()=>`${key}-float-${mode}-${rise.value.length}`
  material.onBeforeCompile=shader=>{
    compile.call(material,shader)
    if(mode==='flag')shader.uniforms.ensignVessel={value:vessel}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      ${vesselMotion(shader,rise)}
      ${mode==='flag'?'uniform int ensignVessel;':'attribute float vesselId;'}
      ${mode==='rig'?'attribute float lineWeight;\n      attribute float tetherCurve;\n      attribute vec3 tetherAxis;':''}`).replace('#include <defaultnormal_vertex>',`#include <defaultnormal_vertex>
      vec3 worldNormal=transpose(mat3(viewMatrix))*transformedNormal;
      transformedNormal+=mat3(viewMatrix)*tiltShift(worldNormal,boatTilt[${selector}].zw);`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      ${matrix?`mat3 basis=mat3(${matrix});
      vec3 movement=vesselShift(basis*transformed+${matrix}[3].xyz,${selector});
      transformed+=(movement*basis)/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));`
      :mode==='rig'?`vec3 cableMove=vesselShift(transformed,${selector})*lineWeight;
      transformed+=cableMove;
      float axialMotion=dot(cableMove,tetherAxis);
      float tension=clamp(-4.2*axialMotion,-.11,.11);
      transformed.y+=tetherCurve*tension;`
      :`transformed+=vesselShift(transformed,${selector});`}`)
  }
}

function vesselWaves(scene,shadows,rise,wet){
  const tilt=rise.tilt.value
  // Factor the fixed mooring coordinates and response delay out of quayWave.
  // Every probe then shares the same two time-dependent drift rotations.
  const taps=5,probeCount=5,phases=new Float64Array(shadows.length*taps*probeCount*6)
  let cursor=0
  function probe(east,south,lag){
    const lateral=south*.65+lag*.31,longitudinal=east*.28-lag*.14
    phases[cursor++]=Math.sin(lateral)
    phases[cursor++]=Math.cos(lateral)
    phases[cursor++]=Math.sin(longitudinal)
    phases[cursor++]=Math.cos(longitudinal)
    phases[cursor++]=east*2.17+south*4.13-lag*1.1
    phases[cursor++]=east*.74-south*.81+lag*.92
  }
  const samples=shadows.map(([east,,south,angle,scale,,,beamFactor],index)=>{
    const cos=Math.cos(angle),sin=Math.sin(angle),beam=3.7*beamFactor*scale
    const bow=14.8*scale,stern=12.9*scale
    tilt[4*index+4]=east;tilt[4*index+5]=south
    const length=bow+stern
    const tau=T.MathUtils.clamp(.46+length*.018,.58,1.12)
    const step=tau*.23,weights=new Float64Array(taps)
    let total=0
    for(let sample=0;sample<weights.length;sample++){
      const lag=(sample+1)*step
      weights[sample]=lag*Math.exp(-lag/tau)
      total+=weights[sample]
      probe(east,south,lag)
      probe(east+beam*cos,south-beam*sin,lag)
      probe(east-beam*cos,south+beam*sin,lag)
      probe(east+stern*sin,south+stern*cos,lag)
      probe(east-bow*sin,south-bow*cos,lag)
    }
    for(let sample=0;sample<weights.length;sample++)weights[sample]/=total
    return {cos,sin,beam,bow,stern,gain:(wet?1.16:.86)/(scale*.46+.59),floor:.072-.229*scale,weights}
  })
  const heights=new Float64Array(taps*probeCount)
  const update=scene.userData.update
  const savedRise=rise.value.slice(),savedTilt=tilt.slice()
  const windLoad=mooringLoad()
  scene.userData.update=sim=>{
    update?.(sim)
    const time=Number.isFinite(sim.clock)?sim.clock:0
    const load=windLoad(sim,time)
    if(!load){
      // Replay and reflection passes may have temporarily overridden the uniforms.
      rise.value.set(savedRise)
      tilt.set(savedTilt)
      return
    }
    const acrossSin=Math.sin(time*.31),acrossCos=Math.cos(time*.31)
    const alongSin=Math.sin(time*.14),alongCos=Math.cos(time*.14)
    let phase=0
    for(let index=0;index<samples.length;index++){
      const {beam,bow,stern,gain,floor,weights}=samples[index]
      for(let site=0;site<heights.length;site++,phase+=6){
        const x=.38*(phases[phase]*acrossCos-phases[phase+1]*acrossSin)
        const z=.38*(phases[phase+2]*alongCos+phases[phase+3]*alongSin)
        const surge=Math.sin(phases[phase+4]+x*2.17+z*4.13+time*1.1)
        const swell=Math.sin(phases[phase+5]+x*.74-z*.81-time*.92+surge*.62)
        heights[site]=.034*surge+.066*swell
      }
      let waveHeight=0,across=0,along=0
      for(let sample=0;sample<weights.length;sample++){
        const base=sample*probeCount,weight=weights[sample]
        waveHeight+=weight*heights[base]
        across+=weight*(heights[base+1]-heights[base+2])
        along+=weight*(heights[base+3]-heights[base+4])
      }
      const height=Math.max(floor,.48*gain*waveHeight)
      const roll=.32*gain*across/(2*beam)
      const pitch=.29*gain*along/(bow+stern)
      rise.value[index+1]=height
      mooredSlope(tilt,4*index+6,samples[index],load,roll,pitch,height)
    }
    savedRise.set(rise.value)
    savedTilt.set(tilt)
  }
}

function yachtBasins(scene,land,berths,settings,contact){
  if(!berths.length)return
  const basins=new Map(),shadows=[]
  const shape=new T.BoxGeometry(),paint=new T.MeshLambertMaterial()
  const matrix=new T.Object3D(),color=new T.Color()
  const fender=settings.quality>=2&&berths.some(berth=>berth[5]!==undefined)?berthFender():null
  const timer=contact?.timer??{value:0}
  const rise=settings.quality>.8?{value:new Float32Array(berths.length+1),
    tilt:{value:new Float32Array(4*(berths.length+1))},level:{value:land.shoreline}}:null
  timer.boatRise=rise
  const finish=yachtFinish(settings,land.shoreline,timer)
  const limit=contact?.limit??harborLimits(scene)
  const fleet={finish,lines:{},fender,rise,limit,indices:new HullIndices(),stations:[]}
  if(rise){
    floatMaterial(finish,rise)
    floatMaterial(paint,rise,'instance')
    if(fender)floatMaterial(fender.paint,rise,'instance')
  }
  for(const berth of berths){
    const region=land.group(berth[0],berth[2])
    if(!basins.has(region))basins.set(region,[])
    basins.get(region).push(berth)
  }
  // Scratch storage is shared only while building the harbor. Each cell
  // receives compact, independent attributes once its hulls are complete.
  let largest=0
  for(const boats of basins.values())largest=Math.max(largest,boats.length)
  const vertices=largest*(rise?fineHull.sections*34:coarseHull.sections*32)
  fleet.coordinates=new Float32Array(vertices*3)
  fleet.colors=new Uint16Array(vertices*3)
  fleet.coating=finish.isMeshStandardMaterial?new Uint8Array(vertices):null
  for(const [region,boats] of basins){
    const transforms=[]
    function fitting(east,up,south,width,height,depth,tint,angle,boat){
      transforms.push([east,up,south,width,height,depth,angle,tint,boat])
    }
    const batch=yachts(region,boats,fitting,settings,land.coastMask,contact,fleet,shadows.length)
    shadows.push(...batch)
    const details=new T.InstancedMesh(rise?shape.clone():shape,paint,transforms.length)
    const vesselId=new T.InstancedBufferAttribute(Uint8Array.from(transforms,row=>row[8]),1)
    if(rise)details.geometry.setAttribute('vesselId',vesselId)
    details.name='yacht-fittings'
    transforms.forEach(([east,up,south,width,height,depth,angle,tint],index)=>{
      matrix.position.set(east,up,south);matrix.rotation.y=angle;matrix.scale.set(width,height,depth);matrix.updateMatrix()
      details.setMatrixAt(index,matrix.matrix);details.setColorAt(index,color.setHex(tint))
    })
    limit(details,1,vesselSections(details,rise?1:0,vesselId))
    region.add(details)
  }
  if(fleet.helm)for(const shape of Object.values(fleet.helm))shape.dispose()
  const masts=shadows.map(shadow=>shadow[8]).filter(Boolean)
  if(rise)vesselWaves(scene,shadows,rise,settings.wet)
  if(masts.length&&settings.quality>.8){
    const pole=new T.CylinderGeometry(.26,.5,1,settings.quality>=2?16:10)
    pole.setAttribute('vesselId',new T.InstancedBufferAttribute(Uint8Array.from(masts,mast=>mast[8]),1))
    const surface=new T.MeshStandardMaterial({color:0x36404b,roughness:settings.wet?.21:.39,metalness:.42})
    floatMaterial(surface,rise,'instance')
    const columns=new T.InstancedMesh(pole,surface,masts.length)
    masts.forEach(([east,level,south,foot,tip,scale,angle],index)=>{
      const flag=masts[index][7],vessel=masts[index][8]
      floatMaterial(flag.material,rise,'flag',vessel)
      matrix.position.set(east,level-.065+(foot+tip)*.5,south)
      matrix.rotation.y=angle;matrix.scale.set(.29*scale,tip-foot,.45*scale)
      matrix.updateMatrix();columns.setMatrixAt(index,matrix.matrix)
    })
    columns.name='sailboat-masts'
    limit(columns)
    scene.add(columns)
  }
  if(settings.quality>=2)bowHardware(scene,shadows,settings.wet,rise,limit)
  if(settings.quality>0.8&&settings.reflections!==false)waterReflection(scene,shadows,settings.wet,land.coastMask,timer,masts,limit)
}

export function linerSite(docks,level,groundAt,waterAt,settings){
  const quay=docks.find(dock=>!dock.slips&&Math.cos(dock.angle)<0)
  const east=quay.east-15.78,south=quay.south-91
  for(let along=-60;along<=60;along+=10)for(const side of [-10,0,10]){
    if(waterAt(east+side,south+along)<.91||groundAt(east+side,south+along)>level-3.3)return null
  }
  return {outline:new T.Vector4(east,south,9.13,57.09),range:settings.wet?345:settings.quality>=2?531:466}
}

function portLiner(scene,land,settings,contact){
  const detailed=settings.quality>.8,high=settings.quality>=2
  if(!land.site.liner)return
  const {outline,range}=land.site.liner
  const {x:east,y:south,z:beam,w:reach}=outline,level=land.shoreline
  const positions=[],colors=[],indices=[],fine=[],hue=new T.Color()
  function vertex(across,along,rise,tone,shade=1){
    const slot=positions.length/3
    hue.setHex(tone).multiplyScalar(shade)
    positions.push(east+across,level+rise,south+along)
    colors.push(hue.r,hue.g,hue.b)
    return slot
  }
  function layer(outline,rows,offset=0,target=indices){
    const count=outline.length
    for(let row=0;row<rows.length;row++){
      const [rise,width,length,tone,sheer=0]=rows[row]
      for(let index=0;index<count;index++){
        const [across,along]=outline[index]
        const site=vertex(across*width,offset+along*length,rise+sheer*Math.max(0,-along)**4,tone)
        if(!row)continue
        const next=index===count-1?site-count+1:site+1
        target.push(site-count,next-count,site,site,next-count,next)
      }
    }
    const top=positions.length/3-count,cap=vertex(0,offset,rows.at(-1)[0],rows.at(-1)[3])
    for(let index=0;index<count;index++)target.push(cap,top+index,top+(index+1)%count)
  }
  const bow=[[0,-1],[.22,-.954],[.57,-.87],[.88,-.74],[1,-.56],[1,.62],[.94,.87],[.78,.98],[.52,1]]
  const decks=[[0,-1],[.52,-.968],[.87,-.895],[1,-.81],[1,.88],[.95,.966],[.81,1]]
  const mirror=outline=>outline.concat(outline.slice(1).reverse().map(([across,along])=>[-across,along]))
  const hull=mirror(bow),cabin=mirror(decks)
  layer(hull,[[-3.12,8.46,54,0x482a24],[0,9.1,57,0x443534],[.27,9.21,57.34,0x1a2733],
    [5.22,9.62,59.19,0x22394b,1.05],[5.34,9.65,59.31,0xc29867,1.09],
    [5.52,9.68,59.44,0xe3e0ce,1.13],[7.3,9.72,60,0xe1dfd2,1.78],[7.46,9.76,60,0xc2a988,1.79]])
  if(contact){
    const rim=hull.map(([across,along])=>[east+across*beam,south+along*reach])
    for(let index=0;index<rim.length;index++){
      const before=rim.at(index-1),after=rim[(index+1)%rim.length]
      const sideways=after[1]-before[1],forward=before[0]-after[0],scale=1.17/Math.hypot(sideways,forward)
      rim[index].push(sideways*scale,forward*scale)
    }
    contact.strip(rim,201,true)
  }
  for(let deck=0;deck<5;deck++){
    const height=7.44+deck*2.78,width=deck===4?8.83:8.52-deck*.16
    const length=52-deck*2.74,offset=1.1-deck*1.84
    layer(cabin,[[height,width,length,0xbab8aa],[height+.69,width,length,0xdcd9cc],
      [height+.76,width,length,0x203749],[height+2.19,width+.13,length+.31,deck===4?0x283f4a:0x435762],
      [height+2.25,width+.17,length+.33,0xeee9d8],[height+2.78,width+.17,length+.33,0xe5dbbe]],offset)
    if(!detailed)continue
    for(const side of [-1,1])for(let along=-length*.79;along<length*.87;along+=high?2.72:5.44){
      const lower=height+.72,upper=height+2.21,station=offset+along
      const start=vertex(side*(width+.04),station,lower,0xc7c9c5)
      vertex(side*(width+.04),station+.21,lower,0xc7c9c5)
      vertex(side*(width+.18),station+.21,upper,0xfffaed)
      vertex(side*(width+.18),station,upper,0xfffaed)
      fine.push(start,start+1,start+2,start,start+2,start+3)
    }
  }
  layer(cabin,[[21.34,6.73,25,0xe0d8c2],[21.99,6.73,25,0x50636a],[23.64,6.64,24,0x2a4956],[23.94,6.8,24.3,0xf1e8da]],-16)
  layer(cabin,[[21.34,3.43,6.9,0x445059],[25.9,3.16,5.62,0x276177],[26.34,3.16,5.57,0xf0ece0],[28.67,3.15,5.21,0x293138]],15)
  for(const station of [-31,-19]){
    layer(cabin,[[23.94,.41,.5,0x76858a],[25.86,.43,.48,0xd1cbbf],[26.24,1.44,1.53,0xc0c5c1],
      [27.83,1.64,1.62,0xeeede3],[28.77,.87,.87,0xfff9ed],[28.94,.31,.31,0xf8f4ed]],station)
  }
  if(detailed){
    const mast=-24.86,tip=34.31
    layer(cabin,[[23.94,.54,.69,0x93978d],[28.62,.36,.4,0xecede5],[29.09,.36,.4,0xd5d6ce],
      [32.63,.163,.18,0xd2dbdc],[tip,.14,.16,0xe3e5de]],mast)
    for(const height of [27.26,29.72]){
      const width=height<29?4.1:2.43
      layer(cabin,[[height,width,.21,0x7b8e91],[height+.22,width,.22,0xe9e8e0]],mast)
      for(const side of [-1,1]){
        const first=positions.length
        layer(cabin,[[height+.19,.115,.115,0x647173],[height+.6,.083,.083,0xb7b8b3],
          [height+1.96,.056,.056,0xf2f1ec]],mast)
        for(let site=first;site<positions.length;site+=3)positions[site]+=side*(width-.28)
      }
    }
    const flag=harborEnsign([east,level+tip-.26,south+mast],contact.timer,settings.wet,2.41)
    flag.name='hercules-passenger-ensign'
    scene.add(flag)
  }
  if(detailed)for(const side of [-1,1])for(let boat=0;boat<5;boat++){
    const first=positions.length
    layer(cabin,[[8.64,.63,3.02,0x784639],[9.43,1.01,3.84,0xc75b27],[9.58,1,3.88,0xfacb93],
      [10.18,.83,3.47,0xdc5820],[10.63,.54,2.68,0xf89238]],boat*9.82-16,fine)
    for(let site=first;site<positions.length;site+=3)positions[site]+=side*9.19
  }
  const shape=new T.BufferGeometry(),baseCount=indices.length
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.BufferAttribute(Uint8Array.from(colors,value=>Math.round(value*255)),3,true))
  shape.setIndex(indices.concat(fine));packHarborNormals(shape)
  const mesh=new T.Mesh(shape,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.name='hercules-passenger-ship'
  if(detailed)mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    const view=camera.matrixWorld.elements
    shape.setDrawRange(0,(view[12]-east)**2+(view[14]-south)**2>range*range?baseCount:shape.index.count)
  }
  scene.add(mesh)
}

function offshoreBoats(land,berths){
  const anchorage=[[767,-676,.77,1.16],[722,-630,.58,.98],[698,-571,.82,1.22],[628,-499,.65,1.07]]
  for(const [east,south,angle,scale] of anchorage){
    const forward=Math.sin(angle),along=Math.cos(angle)
    let clear=true
    for(const offset of [-16,0,16])for(const side of [-5,5]){
      const across=east+(offset*forward+side*along)*scale,depth=south+(offset*along-side*forward)*scale
      if(land.waterAt(across,depth)<.9||land.groundAt(across,depth)>land.shoreline-2.6)clear=false
    }
    if(clear)berths.push([east,land.shoreline,south,angle,scale,undefined,undefined,true])
  }
}

function berthFender(){
  const bands=[[.012,0],[.074,.04],[.078,.117],[.192,.188],[.192,1.032],[.078,1.119],[.074,1.194],[.012,1.234]]
  const shape=new T.LatheGeometry(bands.map(pair=>new T.Vector2(...pair)),8)
  const stripe=new T.Color(0x263957),body=new T.Color(0xf9f3df),colors=[]
  for(let vertex=0;vertex<shape.attributes.position.count;vertex++){
    const band=vertex%bands.length
    const color=band<3||band>=5?stripe:body
    colors.push(color.r,color.g,color.b)
  }
  shape.setAttribute('color',new T.BufferAttribute(Uint8Array.from(colors,value=>Math.round(value*255)),3,true))
  return {shape,paint:new T.MeshLambertMaterial({vertexColors:true})}
}

function yachtOutlines(sections){
  const standard=Array.from({length:sections},(_,station)=>{
    const phase=station/sections*2*Math.PI,forward=Math.cos(phase)
    const taper=.99-.26*forward+.073*Math.cos(2*phase)
    return [Math.sin(phase)*taper,(1-forward)*.5]
  })
  const cruiser=standard.map((_,station)=>{
    const side=station>sections/2?-1:1,step=Math.min(station,sections-station),corner=sections/2-2
    if(step>=corner)return [side*.405*(sections/2-step),1]
    const progress=step/corner
    return [side*(.96*(1-(1-progress)**3.4)-.15*progress**4),progress]
  })
  return {sections,standard,cruiser}
}
const fineHull=yachtOutlines(32),coarseHull=yachtOutlines(20)
const sheer=along=>.62*((12.9-along)/27.7)**5

function deckHeight(outline,across,along){
  const lateral=Math.abs(across)
  for(let station=0;station<outline.length/2;station++){
    const [left,near]=outline[station],[right,far]=outline[station+1]
    const forward=1.02*(-14.8+27.7*near),aft=1.02*(-14.8+27.7*far)
    const port=left*3.7*1.02,starboard=right*3.7*1.02
    const area=port*aft-starboard*forward
    const first=(lateral*aft-starboard*along)/area,second=(port*along-lateral*forward)/area
    if(first<-.000001||second<-.000001||first+second>1.000001)continue
    return 1.83+sheer(0)*(1-first-second)+sheer(forward)*first+sheer(aft)*second
  }
}

function furledMainsail(point,positions,indices,shade,top,seed){
  const steps=96,sides=12,first=positions.length/3
  for(let row=0;row<=steps;row++){
    const along=-1.96+10.62*row/steps
    const left=1-smooth(0,5,row),right=smooth(89,96,row)
    const taper=(1-left*.46)*(1-right*.52)*(1-.39*row/steps)
    const fastener=Math.min(row%16,16-row%16),cinch=1-.12*(1-smooth(0,3,fastener))
    const fold=.018*Math.sin(.58*row+seed)+.014*Math.cos(1.26*row)
    const rise=taper*(.31+fold)*cinch,width=taper*(.321-fold)*cinch
    const center=top+.89+rise
    for(let side=0;side<sides;side++){
      const phase=side*Math.PI*2/sides,cosine=Math.cos(phase),sine=Math.sin(phase)
      const pleat=1+.031*Math.sin(phase*5+row*.16+seed)
      const index=first+row*sides+side,next=first+row*sides+(side+1)%sides
      const binding=fastener===0||side===0||side===6
      shade.setHex(binding?0xb2c1cb:0x354967).multiplyScalar(.89+.13*sine+.044*Math.sin(row*.72+side))
      point(positions,cosine*width*pleat,center+sine*rise*pleat-sheer(along),along)
      if(row)indices.push(index-sides,next-sides,index,next-sides,next,index)
    }
  }
  for(const end of [0,steps]){
    const base=first+end*sides
    for(let side=1;side<sides-1;side++){
      if(end)indices.push(base,base+side,base+side+1)
      else indices.push(base,base+side+1,base+side)
    }
  }
}

function sailingHelms(point,part,positions,indices,shade,beam,deck,fleet){
  const {wheel,spoke,hub}=fleet.helm??={
    wheel:new T.TorusGeometry(.51,.029,6,24),
    spoke:new T.CylinderGeometry(.013,.022,.445,6,1,true),
    hub:new T.CylinderGeometry(.086,.113,.217,12).rotateX(Math.PI*.5)
  }
  const vertex=new T.Vector3()
  for(const side of [-1,1]){
    const axis=side*1.23*beam
    function append(shape,tone,angle=0,offset=0){
      const start=positions.length/3,{position}=shape.attributes
      const cosine=Math.cos(angle),sine=Math.sin(angle)
      shade.setHex(tone)
      for(let index=0;index<position.count;index++){
        vertex.fromBufferAttribute(position,index)
        const across=vertex.x*cosine-(vertex.y+offset)*sine
        const up=vertex.x*sine+(vertex.y+offset)*cosine
        const along=10.58+.16*up+.987*vertex.z
        point(positions,axis+across,2.73+.987*up-.16*vertex.z-sheer(along),along)
      }
      const triangles=shape.index.array
      for(let index=0;index<triangles.length;index+=3){
        indices.push(start+triangles[index],start+triangles[index+1],start+triangles[index+2])
      }
    }
    part(axis,2.24,10.24,.32,.86,.38,deck)
    part(axis,2.69,10.28,.44,.28,.45,0x334052)
    part(axis,2.88,10.22,.55,.12,.42,deck)
    part(axis,2.958,10.22,.46,.043,.32,0x173241)
    part(side*.86*beam,2.019,11.65,.93*beam,.415,.68,deck)
    part(side*.86*beam,2.30,11.65,.96*beam,.15,.69,0xc8ae82)
    part(side*.86*beam,2.48,11.94,.96*beam,.34,.14,0xdfd5be)
    append(wheel,0x29343d)
    append(hub,0x8a969e)
    for(let arm=0;arm<6;arm++)append(spoke,0xc6cdd2,arm*Math.PI/3,.29)
  }
}

function bowHardware(scene,shadows,wet,rise,limit){
  const positions=[],colors=[],indices=[],shade=new T.Color()
  const profile=[[-.035,.275,0x39434b],[.036,.275,0x65727b],[.052,.236,0xe9edf1],
    [.096,.221,0xc3cbd2],[.12,.151,0x617583],[.273,.143,0x98a8ac],[.318,.193,0xbfc8cf],
    [.345,.193,0x71828e],[.362,.167,0xe9edf1],[.367,.045,0x74828b],[.39,.041,0x1d3140]]
  const segments=12
  for(const [ring,[height,radius,tone]] of profile.entries()){
    shade.setHex(tone)
    for(let section=0;section<segments;section++){
      const angle=section*2*Math.PI/segments,slot=ring*segments+section,next=ring*segments+(section+1)%segments
      positions.push(radius*Math.cos(angle),height,radius*Math.sin(angle))
      colors.push(shade.r,shade.g,shade.b)
      if(ring)indices.push(slot-segments,slot,next-segments,next-segments,slot,next)
    }
  }
  const center=positions.length/3
  positions.push(0,.39,0);colors.push(shade.r,shade.g,shade.b)
  for(let section=0;section<segments;section++)indices.push(center,center-segments+(section+1)%segments,center-segments+section)
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.Uint8BufferAttribute(colors.map(value=>Math.round(value*255)),3,true))
  shape.setIndex(indices);packHarborNormals(shape)
  const full=indices.length,rows=[0,2,4,5,8]
  for(let section=0;section<segments;section+=2){
    const next=(section+2)%segments
    for(let ring=1;ring<rows.length;ring++){
      const lower=rows[ring-1]*segments,upper=rows[ring]*segments
      indices.push(lower+section,upper+section,lower+next,lower+next,upper+section,upper+next)
    }
    const cap=rows.at(-1)*segments
    indices.push(center,cap+next,cap+section)
  }
  shape.setIndex(indices);shape.setDrawRange(0,full)
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.66,roughness:wet?.21:.33})
  floatMaterial(material,rise,'instance')
  shape.setAttribute('vesselId',new T.InstancedBufferAttribute(Uint8Array.from(shadows,(_,index)=>index+1),1,false,3).setUsage(T.DynamicDrawUsage))
  const mesh=new T.InstancedMesh(shape,material,shadows.length*3),matrix=new T.Matrix4()
  let count=0
  for(const [east,level,south,angle,scale,,,beam,,cabin] of shadows){
    const outline=cabin[3]?fineHull.cruiser:fineHull.standard,cosine=Math.cos(angle),sine=Math.sin(angle)
    for(const side of [-1,0,1]){
      const across=side*.92,along=side?-10.32:-12.15
      const height=deckHeight(outline,across,along),size=scale*(side?.69:1.16)
      matrix.makeScale(size,size,size).setPosition(east+scale*(across*beam*cosine+along*sine),
        level-.042+height*scale,south+scale*(along*cosine-across*beam*sine))
      mesh.setMatrixAt(count++,matrix)
    }
  }
  const near=(wet?29:43)**2
  mesh.name='yacht-capstans';mesh.receiveShadow=true
  limit(mesh)
  nearbyInstances(scene,mesh,3,wet?72:112,distance=>{
    if(distance<near)shape.setDrawRange(0,full)
    else shape.setDrawRange(full,indices.length-full)
  })
}

function nearbyInstances(scene,mesh,groupSize,radius,updateDetail){
  const range=radius*radius,stride=groupSize*16,center=12+16*Math.floor(groupSize/2)
  mesh.computeBoundingSphere()
  const original=mesh.instanceMatrix.array.slice(),lastEye=new T.Vector3(Infinity,0,0)
  const selected=new Int32Array(original.length/stride).fill(-1)
  const upload={start:0,count:0}
  const boat=mesh.geometry.attributes.vesselId
  const pass=harborView(scene),nearby=new Int32Array(selected.length)
  const sphere=new T.Sphere()
  let nearbyCount=0
  // The compacted slots change with the camera. Test their source poses
  // instead of caching bounds on a slot that may hold a different fixture.
  let bounds
  if(!boat){
    mesh.layers=new HarborLayers(mesh,pass,null)
    // The source transforms are immutable. The visible subset changes for
    // each mirror and main camera, but each fixture's world sphere is fixed.
    const pose=new T.Matrix4()
    bounds=new Float64Array(selected.length*4)
    for(let index=0;index<selected.length;index++){
      sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(pose.fromArray(original,index*stride))
      sphere.center.toArray(bounds,index*4)
      bounds[index*4+3]=sphere.radius+.2 // wind displacement of flowers and hanging vines
    }
  }
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const before=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,world,camera,target){
    before.call(this,renderer,world,camera,target)
    const view=camera.matrixWorld.elements
    const moved=(view[12]-lastEye.x)**2+(view[13]-lastEye.y)**2+(view[14]-lastEye.z)**2>=4
    if(moved){
      lastEye.set(view[12],view[13],view[14])
      nearbyCount=0
      let distance=Infinity
      for(let start=0;start<original.length;start+=stride){
        const slot=start+center
        const squared=(view[12]-original[slot])**2+(view[13]-original[slot+1])**2+(view[14]-original[slot+2])**2
        if(squared>=range)continue
        distance=Math.min(distance,squared)
        nearby[nearbyCount++]=start
      }
      updateDetail?.(distance)
    }else if(boat||!nearbyCount)return
    const clip=!boat&&pass.clipBounds&&mesh.matrixWorld.equals(pass.identity)
    const poses=mesh.instanceMatrix.array
    let active=0,firstChange=Infinity,lastChange=0
    for(let index=0;index<nearbyCount;index++){
      const start=nearby[index]
      if(clip){
        const slot=4*(start/stride)
        sphere.center.fromArray(bounds,slot)
        sphere.radius=bounds[slot+3]
        if(!pass.frustum.intersectsSphere(sphere))continue
      }
      if(selected[active]!==start){
        selected[active]=start
        if(boat)boat.setX(active,start/stride+1)
        const base=active*stride
        for(let offset=0;offset<stride;offset++)poses[base+offset]=original[start+offset]
        firstChange=Math.min(firstChange,base)
        lastChange=base+stride
      }
      active++
    }
    const previous=mesh.count/groupSize
    if(previous>active)selected.fill(-1,active,previous)
    mesh.count=active*groupSize
    if(lastChange){
      if(boat)boat.needsUpdate=true
      // A culled pass may have left dirty slots pending on the CPU.
      const pending=mesh.instanceMatrix.updateRanges
      if(pending.length){
        firstChange=Math.min(firstChange,upload.start)
        lastChange=Math.max(lastChange,upload.start+upload.count)
      }else pending.push(upload)
      upload.start=firstChange
      upload.count=lastChange-firstChange
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  scene.add(mesh)
}

function yachtFinish(settings,level,timer){
  const surface={vertexColors:true,side:T.DoubleSide}
  if(settings.quality<2)return new T.MeshLambertMaterial(surface)
  const finish=new T.MeshStandardMaterial({...surface,roughness:settings.wet?.22:.34,metalness:.09})
  finish.customProgramCacheKey=()=>settings.wet?'yacht-hull-coatings-wet':'yacht-hull-coatings'
  finish.onBeforeCompile=shader=>{
    shader.uniforms.hullLevel={value:level}
    shader.uniforms.waveTime=timer
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float coating;
      attribute float cabinStation;
      uniform float hullLevel;
      varying vec3 splashSite;
      varying vec3 yachtSurface;
      varying vec2 cabinPhase;
      varying vec2 teakBoards;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      splashSite=vec3(transformed.xz,transformed.y-hullLevel);
      float portlight=step(251.5,coating);
      float deck=step(2.5,coating)-portlight;
      yachtSurface=vec3(1.-step(.5,coating)+step(1.5,coating)-deck,deck,portlight);
      cabinPhase=vec2(0.);
      teakBoards=vec2(0.);
      if(deck>.5){
        float heading=(coating-3.)*(3.14159265/248.);
        vec2 lateral=vec2(cos(heading),-sin(heading));
        teakBoards=vec2(dot(position.xz,lateral),dot(position.xz,vec2(-lateral.y,lateral.x)))/vec2(.132,2.46);
      }else if(portlight>.5){
        teakBoards=vec2(step(253.5,coating),mod(coating,2.));
      }else if(yachtSurface.x>.5){
        vec3 ray=reflect(normalize(transformed-cameraPosition),normalize(normal+tiltShift(normal,boatTilt[int(vesselId)].zw)));
        teakBoards=vec2(ray.y,coating*.5);
        if(coating>1.5&&cabinStation>254.5)teakBoards.y=2.;
        float phase=cabinStation*(6.28318531/256.);
        cabinPhase=vec2(cos(phase),sin(phase));
      }`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float waveTime;
      varying vec3 splashSite;
      varying vec3 yachtSurface;
      varying vec2 cabinPhase;
      varying vec2 teakBoards;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 boardWidth=fwidth(teakBoards);
      float waterPixel=fwidth(splashSite.z);
      vec2 hullPixel=fwidth(splashSite.xy);
      float splash=0.;
      if(splashSite.z<.6&&waterPixel<.42){
        vec2 samplePos=splashSite.xy;
        ${harborFlow}
        float surge=sin(wavePhase)*(1.-smoothstep(1.2,4.7,dot(hullPixel,vec2(2.17,4.13))));
        float swell=sin(crest+surge*.62)*(1.-smoothstep(1.2,4.7,dot(hullPixel,vec2(.74,.81))));
        float contact=splashSite.z-.18-${settings.wet?'1.16':'.86'}*(.034*surge+.066*swell);
        float coverage=1.-smoothstep(.12,.42,waterPixel);
        splash=coverage*(1.-smoothstep(-.056,.17+waterPixel*.31,contact));
        float salt=coverage*(1.-smoothstep(.008,.033+.56*waterPixel,abs(contact-.092)));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.57,.72,.74),splash);
        diffuseColor.rgb+=vec3(.057,.071,.068)*salt;
        float washLine=1.-smoothstep(.018,.055+waterPixel,abs(contact+.103));
        float sparkle=smoothstep(.24,.94,.56*swell+.61*surge);
        diffuseColor.rgb+=vec3(.15,.21,.23)*washLine*coverage*sparkle;
      }
      float portTrim=0.;
      float glassCoverage=0.;
      vec3 harborReflection=vec3(0.);
      vec3 glassEye=vec3(0.),glassNormal=vec3(0.);
      bool cabinView=false;
      if(yachtSurface.y>.5&&max(boardWidth.x,boardWidth.y)<.94){
        vec2 board=teakBoards+vec2(0.,.31*mod(floor(teakBoards.x),3.));
        vec2 seam=abs(fract(board+.5)-.5);
        vec2 caulk=1.-smoothstep(vec2(.004,.001),vec2(.045,.004)+boardWidth*.63,seam);
        float variation=fract(dot(floor(board),vec2(.463,.338)))-.5;
        float fade=1.-smoothstep(.18,.94,max(boardWidth.x,boardWidth.y));
        diffuseColor.rgb*=1.+fade*(variation*.22-.64*max(caulk.x,caulk.y));
      }else if(yachtSurface.z>.5){
        vec2 corner=abs(teakBoards-.5)*vec2(5.6,1.)-vec2(2.57,.27);
        float rimDistance=length(max(corner,vec2(0.)))+min(max(corner.x,corner.y),0.)-.23;
        float blur=clamp(.36*length(boardWidth*vec2(5.6,1.)),.006,.27);
        float clarity=1.-smoothstep(.08,.29,blur);
        if(rimDistance>.01&&clarity>.68)discard;
        portTrim=clarity*(1.-smoothstep(.019,.032+blur,abs(rimDistance+.042)));
        float seal=1.-smoothstep(.018,.044+blur,abs(rimDistance+.114));
        glassCoverage=clarity*(1.-smoothstep(-.16,-.11+blur,rimDistance));
        diffuseColor.rgb*=1.-clarity*(.38*seal+.29*smoothstep(.63,.91,teakBoards.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.54,.56),portTrim);
      }else if(yachtSurface.x>.5&&boardWidth.y<.37){
        bool windscreen=teakBoards.y>1.5;
        float border=windscreen?.5:min(teakBoards.y,1.-teakBoards.y);
        float pixel=max(.003,boardWidth.y);
        float clarity=1.-smoothstep(.08,.37,pixel);
        float rim=1.-smoothstep(.011,.026+pixel*.41,abs(border-.028));
        float seal=1.-smoothstep(.052,.091+pixel*.49,border);
        glassCoverage=clarity*(1.-seal);
        float skyline=smoothstep(.11-boardWidth.x,.22+boardWidth.x,teakBoards.x);
        float cloud=smoothstep(.32,.83,teakBoards.x);
        vec3 exterior=mix(vec3(.011,.029,.041),vec3(.115,.198,.267),skyline);
        exterior+=cloud*vec3(.068,.104,.146);
        cabinView=!windscreen&&border>.022&&clarity>.02;
        if(cabinView){
          vec3 cabinEye=inverseTransformDirection(vViewPosition,viewMatrix);
          vec3 cabinNormal=inverseTransformDirection(vNormal,viewMatrix);
          glassEye=cabinEye;
          glassNormal=cabinNormal;
          float incidence=abs(dot(cabinEye,cabinNormal));
          vec3 offset=-cabinEye*(.57/max(.32,incidence));
          vec2 along=normalize(vec2(-cabinNormal.z,cabinNormal.x));
          float station=atan(cabinPhase.y,cabinPhase.x)*(12./6.28318531)+dot(offset.xz,along)*.36;
          float post=abs(fract(station+.5)-.5);
          float divider=1.-smoothstep(.011,.029+pixel*.43,post);
          float shadeHeight=teakBoards.y+offset.y;
          float curtain=.53+.17*cos((floor(station)+.5)*2.61799388);
          float blind=smoothstep(curtain,curtain+.04+pixel,shadeHeight);
          float slat=pixel<.076?sin(shadeHeight*64.)*(1.-smoothstep(.023,.076,pixel)):0.;
          vec3 cabin=mix(vec3(.019,.032,.038),vec3(.146,.111,.079),blind*(.69+.26*slat));
          cabin*=1.-.76*divider;
          float reveal=clarity*smoothstep(.23,.96,incidence)*smoothstep(.022,.13,border);
          exterior=mix(exterior,cabin,.68*reveal);
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,exterior,.52*clarity);
        diffuseColor.rgb*=1.-clarity*(.34*seal+.27*smoothstep(.71,.98,teakBoards.y));
        portTrim=clarity*rim;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.231,.287,.321),portTrim);
      }
      if(glassCoverage>.01){
        if(!cabinView){
          glassEye=inverseTransformDirection(vViewPosition,viewMatrix);
          glassNormal=inverseTransformDirection(vNormal,viewMatrix);
        }
        vec3 specularRay=reflect(-glassEye,glassNormal);
        float grazing=1.-abs(dot(glassEye,glassNormal));
        float fresnel=.044+.956*grazing*grazing*grazing*grazing*grazing;
        float sea=1.-smoothstep(-.28,-.036,specularRay.y);
        vec3 skyLight=mix(vec3(.35,.48,.56),vec3(.13,.28,.47),smoothstep(.08,.79,specularRay.y));
        vec3 seaLight=vec3(.041,.141,.174);
        float reach=splashSite.z/max(.045,-specularRay.y);
        float blur=length(hullPixel)+waterPixel;
        if(sea>.01&&blur<.14&&reach<19.){
          vec2 samplePos=splashSite.xy+specularRay.xz*reach;
          ${harborFlow}
          float surge=sin(wavePhase);
          float swell=sin(crest+surge*.62);
          float sharpness=(1.-smoothstep(.032,.14,blur))*(1.-smoothstep(4.,19.,reach));
          float glitter=smoothstep(.57,1.19,swell+.31*surge);
          seaLight+=sharpness*(vec3(.24,.31,.32)*glitter+vec3(.021,.058,.067)*swell);
        }
        vec3 harborLight=mix(skyLight,seaLight,sea);
        ${settings.wet?'harborLight=mix(harborLight,vec3(.27,.31,.33),.23);':''}
        float reflection=glassCoverage*(.11+.78*fresnel);
        diffuseColor.rgb*=1.-reflection;
        harborReflection=harborLight*reflection*.53;
      }`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=harborReflection;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.156,yachtSurface.x);
      roughnessFactor=mix(roughnessFactor,.12,splash);
      roughnessFactor=mix(roughnessFactor,.27,portTrim);
      roughnessFactor=mix(roughnessFactor,.47+roughnessFactor*.64,yachtSurface.y);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,.41,yachtSurface.x)*(1.-yachtSurface.y);
      metalnessFactor=mix(metalnessFactor,.79,portTrim);`)
  }
  return finish
}

// Reuse construction storage across harbor cells. Each finished hull owns
// only its populated index range, with 16-bit indices where possible.
class HullIndices{
  constructor(){
    this.data=new Uint32Array(8192)
    this.length=0
  }
  push(a,b,c,d,e,f){
    const size=d===undefined?3:6
    if(this.length+size>this.data.length){
      const next=new Uint32Array(this.data.length*2)
      next.set(this.data)
      this.data=next
    }
    this.data[this.length++]=a
    this.data[this.length++]=b
    this.data[this.length++]=c
    if(size===6){
      this.data[this.length++]=d
      this.data[this.length++]=e
      this.data[this.length++]=f
    }
  }
  finish(vertexCount,extra){
    const IndexArray=vertexCount>65535?Uint32Array:Uint16Array
    const result=new IndexArray(this.length+(extra?.length??0))
    result.set(this.data.subarray(0,this.length))
    if(extra)result.set(extra,this.length)
    this.length=0
    return new T.BufferAttribute(result,1)
  }
}

function yachts(scene,berths,block,settings,coastMask,contact,fleet,firstBoat){
  const {fender,finish,rise,indices,lines:lineMaterials,limit}=fleet
  const flybridge=coastMask?.monaco&&settings.quality>.8?[]:null
  const shadows=[],ropes=[],rails=[],lifelines=[],fenders=[],ties=[],shade=new T.Color()
  const cleat=new T.Vector3(),postAnchor=new T.Vector3(),knot=new T.Vector3()
  const {sections,standard,cruiser}=settings.quality>.8?fineHull:coarseHull
  let {coordinates,colors,coating}=fleet
  const {stations}=fleet,perimeter=new Float32Array(sections)
  let finishIndex=1
  stations.length=0
  const positions={length:0,push(east,up,south){
    const start=this.length
    if(start===coordinates.length){
      const larger=new Float32Array(start*2),tints=new Uint16Array(start*2)
      larger.set(coordinates);tints.set(colors)
      fleet.coordinates=coordinates=larger
      fleet.colors=colors=tints
      if(coating){
        const expanded=new Uint8Array(start*2/3)
        expanded.set(coating)
        fleet.coating=coating=expanded
      }
    }
    coordinates[start]=east;coordinates[start+1]=up;coordinates[start+2]=south
    colors[start]=Math.round(shade.r*65535);colors[start+1]=Math.round(shade.g*65535);colors[start+2]=Math.round(shade.b*65535)
    if(coating)coating[start/3]=finishIndex
    this.length+=3
  }}
  const paint=[0x2b4051,0x455567,0x65777b,0xd3d6d3,0xe8e6dc,0xe3e9e8]
  const ranges=[],lineWeights=[]
  for(const [east,level,south,direction,size,postEast,postSouth,sailing,postHeight=2.43] of berths){
    const boat=firstBoat+shadows.length+1
    if(rise)ranges.push([positions.length/3,rails.length/3,lifelines.length/3,ropes.length/3,ties.length/3,fenders.length/4])
    else ranges.push({start:indices.length,vertex:positions.length/3,bounds:new T.Box3()})
    const seed=siteSeed(east,south)
    const random=generator(1+seed%2147483646),styles=generator(1+(seed+924412)%2147483646)
    const angle=direction??(east>200?0.71:1.13)+(random()-0.5)*1.21,scale=size??0.53+random()*0.77
    const trim=paint[Math.floor(random()*paint.length)],deck=styles()<0.48?0xf4f3ee:0xe1e4e6,glass=styles()<0.6?0x20394c:0x34454b
    const sport=sailing||scale<0.86&&styles()<0.52,layers=sport?1:scale>0.87&&random()<0.76?3:2
    const express=sport&&!sailing,outline=express?cruiser:standard
    const beamFactor=0.9+styles()*0.16,cos=Math.cos(angle),sin=Math.sin(angle)
    const deckAxis=3+Math.round((angle/Math.PI-Math.floor(angle/Math.PI))*248)
    const design=generator(1+Math.abs(Math.round(east*7357+south*15233)))
    const coupe=sport||design()<0.31,windshield=coupe?0.83:0.91+design()*0.067
    const cabinLength=0.91+design()*0.12,setback=3.23+design()*1.17
    const overhang=coupe?0.98:1.035+design()*0.062
    const mullions=design()<0.64?deck:0x52616a
    const cabinSpan=(express?6.7:sport?13.2:16.2)*cabinLength
    const cabinBeam=(express?2.79:5.9*.53)*beamFactor
    const stepBack=(layers-1)*setback
    const reflection=[east,level+0.042,south,angle,scale,layers,trim,beamFactor,null,
      [cabinSpan*(express?-.07:.085),cabinSpan*(express?.93:.585),cabinBeam,express?1:0],
      [.085*stepBack,.585*stepBack,.6*.53*beamFactor*(layers-1),express?.71:windshield]]
    shadows.push(reflection)
    if(postEast!==undefined&&settings.quality>0.8){
      postAnchor.set(postEast,level+postHeight,postSouth)
      for(const side of [-1,1]){
        const across=side*(express?1.91:1.56)*beamFactor,along=express?12.26:11.79
        part(across,1.99,along,.129,.34,.14,0x455056)
        part(across,2.15,along,.39,.077,.15,0xb9c3cc)
        cleat.set(east+scale*(across*cos+along*sin),level+2.135*scale,south+scale*(along*cos-across*sin))
        knot.copy(cleat)
        for(let segment=1;segment<=5;segment++){
          lineWeights.push(ropes.length/3,6-segment,5-segment)
          knot.toArray(ropes,ropes.length)
          knot.lerpVectors(cleat,postAnchor,segment/5)
          knot.y-=Math.sin(Math.PI*segment/5)*.14
          knot.toArray(ropes,ropes.length)
        }
      }
    }
    function part(side,up,along,width,height,length,color,turn=0){
      block(east+(side*cos+along*sin)*scale,level+scale*up,south+scale*(along*cos-side*sin),width*scale,height*scale,length*scale,color,angle+turn,boat)
    }
    function point(target,side,up,along){
      target.push(east+(side*cos+along*sin)*scale,level+scale*(up+sheer(along)),south+scale*(along*cos-side*sin))
    }
    function ring(start,end,beam,profile){
      if(coating&&profile[0][0]>1.7){
        let run=0
        for(let station=0;station<sections;station++){
          const [side,ratio]=outline[station],[across,next]=outline[(station+1)%sections]
          perimeter[station]=run
          run+=Math.hypot((across-side)*beam,(next-ratio)*(end-start))
        }
        for(let station=0;station<sections;station++)perimeter[station]=Math.round(perimeter[station]*256/run)%256
      }
      for(let row=1;row<profile.length;row++){
        const [bottom,base]=profile[row-1],[top,radius,tone]=profile[row]
        const first=positions.length/3
        shade.setHex(tone);finishIndex=tone===glass?2:tone===0xb9a583?deckAxis:1
        if(!radius)point(positions,0,top,0)
        for(let station=0;station<sections;station++){
          const [lateral,ratio]=outline[station],side=beam*lateral,along=start+(end-start)*ratio
          const current=positions.length/3
          const next=station+1===sections?first+(radius?0:1):current+(radius?2:1)
          if(tone===glass&&bottom>=2.4){
            finishIndex=0
            if(coating)stations.push(current,perimeter[station])
          }
          point(positions,side*base,bottom,along*base)
          if(finishIndex===0)finishIndex=2
          if(!radius){indices.push(current,first,next);continue}
          point(positions,side*radius,top,along*radius)
          indices.push(current,current+1,next,current+1,next+1,next)
        }
      }
    }
    const waterline=positions.length
    ring(-14.8,12.9,3.7*beamFactor,[[-1,0.79],[0.23,0.92,0x1c333d],[1.3,1,trim],[1.46,1.01,glass],[1.83,1.02,deck],[1.83,0,0xb9a583]])
    contact?.vessel(coordinates,waterline,sections,scale,boat)
    if(settings.quality>0.8)for(let station=0;station<sections;station++){
      const [lateral,ratio]=outline[station],[nextLateral,nextRatio]=outline[(station+1)%sections]
      const side=3.7*beamFactor*lateral,along=-14.8+27.7*ratio
      const forward=3.7*beamFactor*nextLateral,nextAlong=-14.8+27.7*nextRatio
      if(ratio>0.19&&ratio<0.84&&nextRatio>0.19&&nextRatio<0.84){
        const first=positions.length/3
        shade.setHex(glass);finishIndex=252
        for(const fraction of [0.11,0.89]){
          const across=side+(forward-side)*fraction,depth=along+(nextAlong-along)*fraction
          for(const up of [0.81,1.12]){
            const extent=0.929+0.08*(up-0.23)/1.07
            point(positions,across*extent,up,depth*extent)
            finishIndex++
          }
        }
        finishIndex=2
        indices.push(first,first+1,first+2,first+1,first+3,first+2)
      }
      if(ratio>0.94&&nextRatio>0.94)continue
      const height=express?2.39:2.64
      point(rails,side*1.02,height,along*1.02);point(rails,forward*1.02,height,nextAlong*1.02)
      if(station%2===0||ratio>.94){
        point(rails,side*1.02,1.83,along*1.02);point(rails,side*1.02,height,along*1.02)
      }
      if(nextRatio>.94){
        point(rails,forward*1.02,1.83,nextAlong*1.02);point(rails,forward*1.02,height,nextAlong*1.02)
      }
      if(settings.quality>=2){
        const middle=(height+1.83)*.5
        point(lifelines,side*1.02,middle,along*1.02);point(lifelines,forward*1.02,middle,nextAlong*1.02)
      }
      if(fender&&postEast!==undefined&&Math.abs(station%16-8)===2){
        const offset=side*1.02+Math.sign(side)*.215
        point(fenders,offset,.41,along*1.02);fenders.push(scale)
        point(ties,side*1.02,height,along*1.02);point(ties,offset,1.644,along*1.02)
      }
    }
    if(express){
      const span=cabinSpan,beam=cabinBeam
      ring(-span,span*.86,beam,[[1.76,1.04],[2.43,1,deck],[3.53,.71,glass],[3.68,.81,deck],[3.68,0,deck]])
      for(const side of [-1,1]){
        shade.setHex(mullions);finishIndex=1
        for(const post of [0,Math.round(sections*.16),sections/2-2]){
          if(!post&&side<0)continue
          const [width,ratio]=outline[post],across=side*width*beam,along=span*(1.86*ratio-1)
          const first=positions.length/3
          for(const shift of [-.062,.062])for(const [up,factor] of [[2.43,1.015],[3.53,.725]]){
            point(positions,across*factor+(post?0:shift),up,along*factor+(post?shift:0))
          }
          indices.push(first,first+1,first+2,first+1,first+3,first+2)
        }
        part(side*1.66,2.03,7.4,.74,.41,3.12,deck)
        if(settings.quality>.8){
          part(side*1.66,2.31,7.4,.72,.16,2.97,0xc5ae8c)
          part(side*.86,2.47,9.16,1.61,.24,.65,0xe9dfc6)
          part(side*.86,2.28,10.24,1.61,.31,1.38,0xd1c3ac)
        }
      }
      part(0,1.98,9.92,3.54,.32,2.33,deck)
      part(0,3.72,.25,2.17,.09,2.65,glass)
      part(0,3.94,2.43,.34,.61,.39,deck)
      part(0,4.32,2.43,1.75,.19,.37,glass)
      part(0,1.46,13.27,4.43,.25,.91,deck)
      if(settings.quality>.8){
        part(0,1.61,13.45,4.16,.058,.48,0xab845e)
        part(0,1.88,12.71,2.86,.11,.63,0xbd976e)
        part(0,2.01,12.12,2.86,.36,.6,deck)
      }
      continue
    }
    for(let layer=0;layer<layers;layer++){
      const height=layer*2.04,span=cabinSpan-layer*setback,width=(5.9-layer*0.6)*beamFactor
      ring(-span*0.5,span*0.67,width*0.53,[[1.76+height,1.02],[2.56+height,1,deck],[3.52+height,windshield,glass],[3.81+height,overhang,deck],[3.81+height,0,deck]])
      shade.setHex(mullions);finishIndex=1
      for(let post=0;post<8;post++){
        const [lateral,ratio]=outline[Math.round(post*sections/8)]
        const side=lateral*width*0.53,along=(-0.5+1.17*ratio)*span
        const first=positions.length/3
        for(const direction of [-1,1]){
          const across=direction*(0.5-ratio)*0.17,depth=direction*lateral*0.085
          point(positions,side*1.013+across,2.56+height,along*1.013+depth)
          point(positions,side*(windshield+0.013)+across,3.52+height,along*(windshield+0.013)+depth)
        }
        indices.push(first,first+1,first+2,first+1,first+3,first+2)
      }
    }
    const top=layers*2.04+1.77
    if(sailing){
      const height=30+design()*3.1,mast=-2.16,carbon=0x36404b
      const deckAnchor=(side,along)=>[side*beamFactor,deckHeight(outline,side,along)-sheer(along),along]
      reflection[8]=[east+sin*mast*scale,level+.065,south+cos*mast*scale,scale*top,scale*height,scale,angle]
      if(settings.quality<=.8)part(0,(top+height)*.5,mast,.29,height-top,.45,carbon)
      part(0,top+.79,3.23,.28,.38,11.14,0x88939a)
      if(settings.quality>=2){
        sailingHelms(point,part,positions,indices,shade,beamFactor,deck,fleet)
        furledMainsail(point,positions,indices,shade,top,seed%37)
        for(const ratio of [.21,.48,.75,1]){
          const along=-1.94+10.62*ratio
          part(0,top+.78,along,.32,.43,.092,carbon)
          if(ratio===1){
            point(ropes,0,top+.78-sheer(along),along)
            point(ropes,0,height-.52-sheer(mast),mast)
          }
        }
        for(const side of [-1,1]){
          point(ropes,side*.135,top+.72,.44)
          point(ropes,side*.135,top+.05,mast)
          point(ropes,side*.135,top+.79,6.64)
          point(ropes,...deckAnchor(side*1.42,9.8))
        }
      }else part(0,top+1.14,3.23,.49,.46,10.77,0x354967)
      for(const ratio of [.42,.68,.84]){
        const rise=height*ratio,reach=3.64-ratio*2.1
        part(0,rise,mast,reach*2,.116,.19,0xd4d7d7)
      }
      if(settings.quality>.8){
        for(const side of [-1,1]){
          let previous=deckAnchor(side*3.1,mast)
          for(const ratio of [.42,.68,.84,1]){
            const tip=[ratio===1?0:side*(3.64-ratio*2.1),height*ratio-sheer(mast),mast]
            point(ropes,...previous);point(ropes,...tip)
            previous=tip
          }
        }
        for(const anchor of [-14.3,12.15]){
          point(ropes,...deckAnchor(0,anchor));point(ropes,0,height-sheer(mast),mast)
        }
        part(0,height-.33,mast,1.03,.14,.18,0xd4d7d7)
        part(0,height+.15,mast,.104,.69,.12,0x63717b)
        const anchor=[east+sin*mast*scale,level+(height-.64)*scale,south+cos*mast*scale]
        const ensign=harborEnsign(anchor,contact?.timer,settings.wet,scale)
        reflection[8][7]=ensign
        reflection[8][8]=boat
        scene.add(ensign)
      }
      continue
    }
    const mast=0.62+design()*1.7,bridge=1.84+design()*0.65,dome=0.37+design()*0.18
    const reach=coupe?1.37:1.58,high=settings.quality>0.8
    if(flybridge&&postSouth< -150&&scale>=.85){
      const roof=top+bridge-.01,beam=2.19*beamFactor,front=mast-3.84
      const facet=(color,...corners)=>{
        const first=positions.length/3
        shade.setHex(color);finishIndex=color===glass?2:1
        for(const [across,up,along] of corners){
          if(coating&&color===glass)stations.push(positions.length/3,255)
          point(positions,across,up-sheer(along),along)
        }
        flybridge.push(first,first+1,first+2,first+2,first+1,first+3)
      }
      const canopy=[[front,.64,-.08],[front+.69,.95,.01],[mast,1,.05],[mast+2.06,.91,-.035]]
      for(let section=1;section<canopy.length;section++){
        const [start,width,rise]=canopy[section-1],[end,nextWidth,nextRise]=canopy[section]
        for(const side of [-1,1]){
          const edge=side*width*beam,next=side*nextWidth*beam
          facet(deck,[0,roof+rise+.09,start],[edge,roof+rise,start],[0,roof+nextRise+.09,end],[next,roof+nextRise,end])
          facet(0x394751,[edge,roof+rise,start],[edge,roof+rise-.16,start],[next,roof+nextRise,end],[next,roof+nextRise-.16,end])
        }
        facet(0x988974,[-width*beam,roof+rise-.16,start],[width*beam,roof+rise-.16,start],
          [-nextWidth*beam,roof+nextRise-.16,end],[nextWidth*beam,roof+nextRise-.16,end])
      }
      for(const [along,width,rise] of [canopy[0],canopy.at(-1)]){
        for(const side of [-1,1])facet(deck,[0,roof+rise+.09,along],[side*width*beam,roof+rise,along],
          [0,roof+rise-.16,along],[side*width*beam,roof+rise-.16,along])
      }
      for(const side of [-1,1]){
        const outside=side*beam*.72
        const pillar=[outside-side*.065,outside+side*.065].map(across=>[
          [across,top-.04,front+1.31],[across,top-.04,front+1.61],
          [across,roof-.1,front+.41],[across,roof-.1,front+.66]
        ])
        for(const face of pillar)facet(deck,...face)
        for(const end of [0,1])facet(deck,pillar[0][end],pillar[1][end],pillar[0][end+2],pillar[1][end+2])
        const foot=[outside,top-.035,front+1.34],head=[outside,top+.86,front+.93]
        facet(glass,[0,top-.035,front+.24],foot,[0,top+.86,front+.69],head)
        facet(0x85949e,[0,top+.86,front+.69],head,[0,top+.93,front+.69],[outside,top+.93,front+.93])
      }
    }
    part(0,top+bridge,mast,3.67,0.23,0.72,deck)
    part(0,top+bridge+0.69,mast,0.34,1.4,0.41,deck)
    part(0,top+bridge+2.43,mast,0.088,2.96,0.094,glass)
    for(const side of [-1,1]){
      const first=positions.length/3
      shade.setHex(deck)
      for(const raised of [false,true])for(const across of [-1,1])for(const along of [-1,1]){
        const lateral=raised?1.06:reach,depth=raised?mast:mast-1.45
        point(positions,side*lateral+across*0.13,top+(raised?bridge:-0.06),depth+along*(raised?0.23:0.59))
      }
      for(const [left,right] of [[0,1],[1,3],[3,2],[2,0]]){
        indices.push(first+left,first+right,first+left+4,first+right,first+right+4,first+left+4)
      }
      if(!high){part(side*1.29,top+bridge+0.39,mast,0.69,0.62,0.71,deck);continue}
      const base=positions.length/3,steps=10
      for(const [band,[radius,height]] of [[0.68,0],[1,0.37],[1,1],[0.78,1.62],[0.43,1.9],[0,2]].entries()){
        if(!radius){
          const pole=positions.length/3
          point(positions,side*1.29,top+bridge+0.1+height*dome,mast)
          for(let section=0;section<steps;section++)indices.push(pole-steps+section,pole,pole-steps+(section+1)%steps)
          continue
        }
        for(let section=0;section<steps;section++){
          const phase=section*2*Math.PI/steps
          point(positions,side*1.29+Math.cos(phase)*radius*dome,top+bridge+0.1+height*dome,mast+Math.sin(phase)*radius*dome)
          if(!band)continue
          const current=base+band*steps+section,next=base+band*steps+(section+1)%steps
          indices.push(current-steps,current,next-steps,current,next,next-steps)
        }
      }
    }
  }
  function assignBoats(shape,slot,total,extra=0){
    if(!rise)return
    const ids=new Uint8Array(total+extra)
    for(let index=0;index<ranges.length;index++){
      const boat=firstBoat+index+1,next=ranges[index+1]
      ids.fill(boat,ranges[index][slot],next?.[slot]??total)
      if(extra)ids.fill(boat,total+ranges[index][slot+1],total+(next?.[slot+1]??extra))
    }
    shape.setAttribute('vesselId',slot===5?new T.InstancedBufferAttribute(ids,1):new T.BufferAttribute(ids,1))
  }
  const hull=new T.BufferGeometry()
  assignBoats(hull,0,positions.length/3)
  hull.setAttribute('position',new T.BufferAttribute(coordinates.slice(0,positions.length),3))
  hull.setAttribute('color',new T.BufferAttribute(colors.slice(0,positions.length),3,true))
  if(coating){
    const cabinStation=new Uint8Array(positions.length/3)
    for(let site=0;site<stations.length;site+=2)cabinStation[stations[site]]=cabinStation[stations[site]+1]=stations[site+1]
    hull.setAttribute('cabinStation',new T.BufferAttribute(cabinStation,1))
    hull.setAttribute('coating',new T.BufferAttribute(coating.slice(0,positions.length/3),1))
  }
  if(flybridge?.length)hull.userData.flybridgeStart=indices.length
  hull.setIndex(indices.finish(positions.length/3,flybridge));packHarborNormals(hull,fleet)
  const vessels=new T.Mesh(hull,finish)
  vessels.name='yacht-hulls'
  if(flybridge?.length){
    const range=settings.wet?206:285
    vessels.onBeforeRender=(_renderer,_scene,camera)=>{
      const view=camera.matrixWorld.elements
      const distance=Math.hypot(Math.max(0,Math.abs(view[12]-278)-78),Math.max(0,Math.abs(view[14]+215)-72))
      hull.setDrawRange(0,distance<range?hull.index.count:hull.userData.flybridgeStart)
    }
  }
  if(!rise){
    // Static hulls have no vesselId buffer. Their indices are already ordered by berth.
    const point=new T.Vector3(),position=hull.attributes.position
    for(let index=0;index<ranges.length;index++){
      const part=ranges[index],next=ranges[index+1]
      part.end=next?.start??hull.index.count
      const end=next?.vertex??position.count
      for(let vertex=part.vertex;vertex<end;vertex++)part.bounds.expandByPoint(point.fromBufferAttribute(position,vertex))
    }
  }
  limit(vessels,1,rise?undefined:ranges)
  scene.add(vessels)
  let showFenders
  if(fenders.length){
    const amount=fenders.length/4,fixtures=new T.InstancedMesh(fender.shape.clone(),fender.paint,amount),matrix=new T.Matrix4()
    assignBoats(fixtures.geometry,5,amount)
    for(let index=0;index<amount;index++){
      const base=index*4,size=fenders[base+3]
      matrix.makeScale(size,size,size).setPosition(fenders[base],fenders[base+1],fenders[base+2])
      fixtures.setMatrixAt(index,matrix)
    }
    fixtures.name='yacht-fenders'
    fixtures.computeBoundingSphere()
    const {center,radius}=fixtures.boundingSphere,range=radius+114
    showFenders=camera=>{
      const view=camera.matrixWorld.elements
      const squared=(view[12]-center.x)**2+(view[13]-center.y)**2+(view[14]-center.z)**2
      return squared<=range*range
    }
    fixtures.onBeforeRender=(_renderer,_scene,camera)=>{fixtures.count=showFenders(camera)?amount:0}
    limit(fixtures)
    scene.add(fixtures)
  }
  if(rails.length){
    const railings=new T.BufferGeometry()
    const vertices=new Float32Array(rails.length+lifelines.length)
    vertices.set(rails);vertices.set(lifelines,rails.length)
    railings.setAttribute('position',new T.BufferAttribute(vertices,3))
    if(!lineMaterials.rails){
      lineMaterials.rails=new T.LineBasicMaterial({color:0xc6cbca,transparent:true,opacity:0.55,depthWrite:false})
      floatMaterial(lineMaterials.rails,rise)
    }
    const mesh=new T.LineSegments(railings,lineMaterials.rails)
    assignBoats(railings,1,rails.length/3,lifelines.length/3)
    mesh.name='yacht-rails'
    railings.computeBoundingSphere()
    const {center,radius}=railings.boundingSphere,near=rails.length/3,all=railings.attributes.position.count
    mesh.onBeforeRender=(_renderer,_scene,camera)=>{
      const view=camera.matrixWorld.elements
      const squared=(view[12]-center.x)**2+(view[13]-center.y)**2+(view[14]-center.z)**2
      railings.setDrawRange(0,squared>(radius+255)**2?0:squared>(radius+94)**2?near:all)
    }
    limit(mesh)
    scene.add(mesh)
  }
  if(ropes.length){
    const lines=new T.BufferGeometry()
    const vertices=new Float32Array(ropes.length+ties.length)
    vertices.set(ropes);vertices.set(ties,ropes.length)
    lines.setAttribute('position',new T.BufferAttribute(vertices,3))
    if(!lineMaterials.rigging){
      lineMaterials.rigging=new T.LineBasicMaterial({color:0x5f5a4a,transparent:true,opacity:0.48,depthWrite:false})
      floatMaterial(lineMaterials.rigging,rise,'rig')
    }
    const rigging=new T.LineSegments(lines,lineMaterials.rigging)
    assignBoats(lines,3,ropes.length/3,ties.length/3)
    const weights=new Uint8Array(lines.attributes.position.count).fill(255)
    const curve=new Float32Array(lines.attributes.position.count),axis=new Float32Array(lines.attributes.position.count*3)
    for(let index=0;index<lineWeights.length;index+=3){
      const start=lineWeights[index]
      weights[start]=lineWeights[index+1]*51;weights[start+1]=lineWeights[index+2]*51
      const position=lines.attributes.position,dx=position.getX(start+1)-position.getX(start)
      const dy=position.getY(start+1)-position.getY(start),dz=position.getZ(start+1)-position.getZ(start)
      const distance=Math.hypot(dx,dy,dz)||1
      for(const vertex of [start,start+1]){
        curve[vertex]=Math.sin(Math.PI*(vertex===start?lineWeights[index+1]:lineWeights[index+2])/5)
        axis[vertex*3]=dx/distance;axis[vertex*3+1]=dy/distance;axis[vertex*3+2]=dz/distance
      }
    }
    lines.setAttribute('lineWeight',new T.BufferAttribute(weights,1,true))
    lines.setAttribute('tetherCurve',new T.BufferAttribute(curve,1))
    lines.setAttribute('tetherAxis',new T.BufferAttribute(axis,3))
    if(showFenders){
      const permanent=ropes.length/3,all=lines.attributes.position.count
      rigging.onBeforeRender=(_renderer,_scene,camera)=>lines.setDrawRange(0,showFenders(camera)?all:permanent)
    }
    rigging.name='yacht-rigging'
    limit(rigging)
    scene.add(rigging)
  }
  const shadeMesh=waterShadows(scene,shadows,coastMask,rise,firstBoat)
  limit(shadeMesh,2)
  return shadows
}

function shorelineClip(shader,coastMask,position,skipOpenWater=false){
  if(!coastMask)return
  shader.uniforms.coastMask={value:coastMask.mask}
  shader.uniforms.coastBounds={value:coastMask.bounds}
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform sampler2D coastMask;
    uniform vec3 coastBounds;`).replace('#include <opaque_fragment>',`
    ${skipOpenWater?'if(openWater<.5){':''}
    vec2 cell=(${position}-coastBounds.xy)*coastBounds.z;
    ivec2 corner=ivec2(floor(cell));
    vec2 part=fract(cell);
    bool lower=part.x+part.y>1.;
    ivec2 origin=corner+(lower?ivec2(1):ivec2(0));
    ivec2 extent=textureSize(coastMask,0)-ivec2(1);
    if(any(lessThan(corner,ivec2(0)))||any(greaterThanEqual(corner,extent)))discard;
    float base=texelFetch(coastMask,origin,0).r;
    int stride=lower?-1:1;
    vec2 delta=vec2(texelFetch(coastMask,origin+ivec2(stride,0),0).r,texelFetch(coastMask,origin+ivec2(0,stride),0).r)-base;
    float coverage=base+dot(delta,lower?1.-part:part);
    diffuseColor.a*=smoothstep(.581,.615,coverage);
    ${skipOpenWater?'}':''}
    #include <opaque_fragment>`)
}

const reflectionRipples=`
  ${harborFlow}
  float glintPhase=dot(localFlow,vec2(6.83,-16.5))+waveTime*1.79+1.05*sin(wavePhase);
  float crossPhase=dot(localFlow,vec2(11.19,7.45))-waveTime*2.35+1.51*sin(crest);
  float wave=sin(wavePhase)*(1.-smoothstep(1.4,4.7,fwidth(wavePhase)));
  float glint=sin(glintPhase)*(1.-smoothstep(1.2,4.3,fwidth(glintPhase)));
  float crossWave=sin(crossPhase)*(1.-smoothstep(1.1,4.3,fwidth(crossPhase)));`

// A reflection and the corresponding point below the water project to the
// same screen position. Ignore the far plane since the mirror point can be
// beyond it while the projected water surface remains visible.
function limitReflections(mesh,reach,limit,mast=false){
  const poses=mesh.instanceMatrix.array,sources=[],mirror=new T.Frustum()
  const radiusSquared=(reach+.01)**2
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity
  for(let offset=12;offset<poses.length;offset+=16){
    const x=poses[offset],y=poses[offset+1],z=poses[offset+2]
    west=Math.min(west,x);east=Math.max(east,x)
    north=Math.min(north,z);south=Math.max(south,z)
    const beam=Math.hypot(poses[offset-12],poses[offset-10])
    const scale=Math.hypot(poses[offset-4],poses[offset-2]),height=poses[offset-7]
    // Half the shader's projected strip width, including roll and pitch.
    const width=(mast?3.3*scale:1.275*1.02*Math.hypot(14.8*scale,3.7*beam))+1
    const bounds=new T.Box3(new T.Vector3(x-width,y-height-2,z-width),new T.Vector3(x+width,y+1,z+width))
    sources.push({x,y,z,bounds})
  }
  mesh.frustumCulled=false
  const count=mesh.geometry.index.count
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    const view=camera.matrixWorld.elements
    const across=Math.max(0,west-view[12],view[12]-east)
    const along=Math.max(0,north-view[14],view[14]-south)
    mesh.geometry.setDrawRange(0,across*across+along*along>radiusSquared?0:count)
  }
  limit(mesh)
  const layers=mesh.layers
  layers.limitRange()
  layers.reflections=({frustum,eye})=>{
    mirror.copy(frustum)
    mirror.planes[4].constant=Infinity
    // Preserve the original instance indices used for boatTilt and boatRise.
    // Skip the off-screen tail for this pass only, including in the mirrors.
    for(let index=sources.length-1;index>=0;index--){
      const source=sources[index]
      if(eye.y-source.y<.119)continue
      if((source.x-eye.x)**2+(source.z-eye.z)**2>radiusSquared)continue
      if(!mirror.intersectsBox(source.bounds))continue
      layers.start=0
      layers.end=index+1
      layers.trim=true
      return true
    }
    return false
  }
}

function mastReflections(scene,masts,timer,wet,coastMask,limit){
  const reach=wet?218:329
  const material=new T.MeshBasicMaterial({color:0x283a48,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  material.customProgramCacheKey=()=>`mast-reflection-${timer.boatRise.value.length}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.waveTime=timer
    shader.uniforms.mastReach={value:reach}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float mastReach;
      ${vesselMotion(shader,timer.boatRise)}
      attribute float vesselId;
      attribute vec3 pennantTip;
      varying vec3 ensignReach;
      varying vec2 mastPoint;
      varying vec3 mastUv;
      varying vec3 mastView;
      varying float mastFade;`).replace('#include <project_vertex>',`
      vec3 origin=instanceMatrix[3].xyz;
      vec2 ray=origin.xz-cameraPosition.xz;
      float range=length(ray);
      float above=cameraPosition.y-origin.y;
      if(range>=mastReach||above<=.12){gl_Position=vec4(2.,2.,2.,1.);return;}
      mastFade=(1.-smoothstep(mastReach*.42,mastReach,range))*smoothstep(.12,1.,above);
      float mirror=mix(length(instanceMatrix[0].xz),instanceMatrix[1].y,uv.y);
      vec3 offset=vesselShift(origin+vec3(0.,mirror-.065,0.),int(vesselId));
      float ratio=max(.1,above)/(max(.1,above)+mirror+offset.y);
      vec2 right=vec2(ray.y,-ray.x)/max(range,.01);
      float scale=length(instanceMatrix[2].xz);
      vec3 tip=pennantTip+tiltShift(pennantTip,boatTilt[int(vesselId)].zw);
      ensignReach=vec3(dot(right,tip.xz),tip.y,-.64-.065/scale);
      mastView=vec3(dot(normalize(instanceMatrix[0].xz),right),dot(instanceMatrix[2].xz,right)/scale,instanceMatrix[1].y/scale);
      mastPoint=cameraPosition.xz+(ray+offset.xz+right*position.x*scale*6.6)*ratio;
      mastUv=vec3(position.x*6.6,mirror/scale,1.)*ratio;
      vec4 mvPosition=viewMatrix*vec4(mastPoint.x,origin.y,mastPoint.y,1.);
      gl_Position=projectionMatrix*mvPosition;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float waveTime;
      varying vec3 ensignReach;
      varying vec2 mastPoint;
      varying vec3 mastUv;
      varying vec3 mastView;
      varying float mastFade;`).replace('#include <color_fragment>',`
      vec2 shape=mastUv.xy/max(.001,mastUv.z);
      vec2 samplePos=mastPoint;
      ${reflectionRipples}
      vec2 blur=max(vec2(.025),.62*fwidth(shape));
      vec2 shifted=shape+vec2(.29*wave+.15*glint+.096*crossWave,.24*glint+.13*wave+.107*crossWave);
      float taper=1.-.48*clamp((shifted.y-3.81)/(mastView.z-3.81),0.,1.);
      float width=length(vec2(.145,.225)*mastView.xy)*taper;
      float stroke=(1.-smoothstep(width-blur.x,width+blur.x,abs(shifted.x)))*min(1.,width/blur.x);
      vec3 braces=vec3(.42,.68,.84);
      vec3 halfSpan=(3.64-2.1*braces)*abs(mastView.x)+.095*abs(mastView.y);
      vec3 spans=1.-smoothstep(halfSpan-blur.x,halfSpan+blur.x,vec3(abs(shifted.x)));
      vec3 bars=1.-smoothstep(.058-blur.y,.058+blur.y,abs(shifted.y-mastView.z*braces));
      float brace=clamp(dot(spans,bars)*min(1.,.058/blur.y),0.,1.);
      float flagWidth=abs(ensignReach.x);
      float fraction=clamp(shifted.x*sign(ensignReach.x)/max(.03,flagWidth),0.,1.);
      float flagHeight=shifted.y-mastView.z-ensignReach.z-mix(-.71424,ensignReach.y,fraction);
      vec2 flagSize=vec2(.5*flagWidth+.047,.71424);
      vec2 flag=1.-smoothstep(flagSize-blur,flagSize+blur,abs(vec2(shifted.x-.5*ensignReach.x,flagHeight)));
      float pennant=flag.x*flag.y*min(1.,flagSize.x/blur.x)*min(1.,flagSize.y/blur.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.55,.56),brace);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.81,.83,.78),vec3(.54,.042,.028),smoothstep(-blur.y,blur.y,flagHeight)),pennant);
      stroke=max(stroke,max(brace,pennant));
      diffuseColor.a=.51*mastFade*stroke*(.73+.21*glint)*(1.-smoothstep(mastView.z-.7,mastView.z,shape.y));
      if(diffuseColor.a==0.)discard;`)
    shorelineClip(shader,coastMask,'mastPoint')
  }
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,masts.length)
  mesh.geometry.setAttribute('vesselId',new T.InstancedBufferAttribute(Uint8Array.from(masts,mast=>mast[8]),1))
  const tips=new T.InstancedBufferAttribute(new Float32Array(3*masts.length),3).setUsage(T.DynamicDrawUsage)
  mesh.geometry.setAttribute('pennantTip',tips)
  const tip=new T.Vector3(),versions=[]
  function syncPennants(clock){
    let changed=false
    for(let index=0;index<masts.length;index++){
      const flag=masts[index][7],cloth=flag.geometry.attributes.position
      flag.userData.wind(clock)
      if(versions[index]===cloth.version)continue
      versions[index]=cloth.version
      tip.fromBufferAttribute(cloth,cloth.count/2-1).applyQuaternion(flag.quaternion).multiplyScalar(flag.scale.x/masts[index][5])
      tips.setXYZ(index,tip.x,tip.y,tip.z)
      changed=true
    }
    if(changed)tips.needsUpdate=true
  }
  syncPennants(timer.value)
  const update=scene.userData.update
  scene.userData.update=sim=>{update?.(sim);syncPennants(sim.clock??0)}
  const matrix=new T.Matrix4()
  const size=new T.Vector3()
  masts.forEach(([east,up,south,foot,tip,scale,angle],index)=>{
    matrix.makeRotationY(angle).scale(size.set(foot,tip,scale)).setPosition(east,up,south)
    mesh.setMatrixAt(index,matrix)
  })
  limitReflections(mesh,reach,limit,true)
  mesh.name='sailboat-mast-reflections';mesh.renderOrder=-2;scene.add(mesh)
}

function reflectionSections(outline){
  return outline.slice(0,fineHull.sections/2+1).map(([across,ratio])=>{
    const along=-14.8+27.7*ratio
    const bottom=-1+sheer(.79*along),top=.23+sheer(.92*along),slope=.13/(top-bottom)
    return new T.Vector4(3.7*across,along,.79-bottom*slope,slope)
  })
}

function waterReflection(scene,shadows,wet,coastMask,timer,masts,limit){
  const reach=wet?218:329
  const material=new T.MeshBasicMaterial({color:0xc4d9db,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1})
  material.customProgramCacheKey=()=>`yacht-reflection-${timer.boatRise.value.length}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.waveTime=timer
    shader.uniforms.harborReach={value:reach}
    shader.uniforms.yachtStations={value:reflectionSections(fineHull.standard)}
    shader.uniforms.cruiserStations={value:reflectionSections(fineHull.cruiser)}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 cabinProfile;
      attribute vec4 cabinReduction;
      ${vesselMotion(shader,timer.boatRise)}
      varying float keelOffset;
      uniform vec4 yachtStations[17];
      uniform vec4 cruiserStations[17];
      varying vec2 waterlineEnds;
      varying vec4 hullContour;
      varying vec4 upperContour;
      varying vec2 windshieldRake;
      varying vec2 reflectionUv;
      varying vec3 harborPosition;
      varying float hullVisibility;
      uniform float harborReach;
      varying float vesselHeight;
      varying float boatHeight;`).replace('#include <project_vertex>',`
      vec3 origin=instanceMatrix[3].xyz;
      vec2 offsetFromCamera=origin.xz-cameraPosition.xz;
      float hullDistance=length(offsetFromCamera);
      if(hullDistance>=harborReach||cameraPosition.y-origin.y<=.12){gl_Position=vec4(2.,2.,2.,1.);return;}
      hullVisibility=(1.-smoothstep(harborReach*.42,harborReach,hullDistance))*smoothstep(.12,1.,cameraPosition.y-origin.y);
      vec2 direction=offsetFromCamera/max(0.01,hullDistance);
      vec2 right=vec2(direction.y,-direction.x);
      vec2 longitudinal=instanceMatrix[2].xz;
      float longitudinalReach=dot(longitudinal,right);
      float transverseReach=abs(dot(instanceMatrix[0].xz,right));
      float cabinReach=transverseReach/max(.01,length(instanceMatrix[0].xz))*length(longitudinal);
      int vessel=gl_InstanceID+1;
      float waterHeight=(.065-boatRise[vessel])/length(longitudinal);
      float tiltAlong=dot(boatTilt[vessel].zw,right)/length(longitudinal);
      vec2 rail=vec2(0.),line=vec2(0.),cabin=vec2(0.);
      vec2 middle=vec2(0.),upper=vec2(0.);
      float tiers=clamp((instanceMatrix[1].y/length(longitudinal)-4.54)/2.04,0.,2.);
      float secondStep=1./max(1.,tiers);
      windshieldRake=vec2(cabinReduction.w,cabinProfile.w);
      for(int station=0;station<17;station++){
        vec4 section=mix(yachtStations[station],cruiserStations[station],cabinProfile.w);
        vec2 width=section.x*transverseReach+vec2(-1.,1.)*section.y*longitudinalReach;
        vec2 localHeight=waterHeight-vec2(-1.,1.)*width*tiltAlong;
        line=max(line,width*(section.z+localHeight*section.w));
        rail=max(rail,width*1.02);
        vec2 directionAlong=vec2(-1.,1.)*longitudinalReach;
        float lateral=section.x*cabinReach/3.7;
        vec2 stationDepth=vec2(1.,(section.y+.95)/13.85);
        vec2 sill=lateral*cabinProfile.z+directionAlong*dot(stationDepth,cabinProfile.xy);
        vec2 setback=lateral*cabinReduction.z+directionAlong*dot(stationDepth,cabinReduction.xy);
        cabin=max(cabin,sill);
        middle=max(middle,sill-secondStep*setback);
        upper=max(upper,sill-setback);
      }
      float beam=max(.01,max(rail.x,rail.y));
      vec2 axis=vec2(-1.,1.)/(2.55*beam);
      waterlineEnds=line*axis;
      hullContour=vec4(rail*axis,cabin*axis);
      upperContour=vec4(middle*axis,upper*axis);
      float above=max(0.1,cameraPosition.y-origin.y);
      vec2 samplePoint=origin.xz+right*position.x*beam*2.55;
      vec3 offset=vesselShift(vec3(samplePoint.x,origin.y+uv.y*instanceMatrix[1].y,samplePoint.y),vessel);
      keelOffset=offset.y/length(longitudinal);
      boatHeight=instanceMatrix[1].y+offset.y;
      vesselHeight=boatHeight/max(.01,length(longitudinal));
      float mirrored=uv.y*boatHeight*step(.001,hullVisibility);
      float ratio=above/(above+mirrored);
      vec2 projected=mix(cameraPosition.xz,samplePoint+offset.xz,ratio);
      harborPosition=vec3(projected.x,origin.y,projected.y);
      reflectionUv=vec2(uv.x,uv.y)*ratio;
      vec4 mvPosition=viewMatrix*vec4(harborPosition,1.);
      gl_Position=projectionMatrix*mvPosition;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float waveTime;
      varying vec2 waterlineEnds;
      varying vec4 hullContour;
      varying vec4 upperContour;
      varying vec2 windshieldRake;
      varying float keelOffset;
      varying vec2 reflectionUv;
      varying vec3 harborPosition;
      varying float hullVisibility;
      varying float vesselHeight;
      varying float boatHeight;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 samplePos=harborPosition.xz;
      ${reflectionRipples}
      float above=max(0.1,cameraPosition.y-harborPosition.y);
      float ratio=max(0.001,1.-reflectionUv.y*boatHeight/above);
      vec2 shape=reflectionUv/ratio;
      vec2 footprint=fwidth(shape);
      float pixelHeight=footprint.y;
      float ripple=sin(shape.x*42.3+waveTime*.49)*(1.-smoothstep(1.1,4.6,footprint.x*42.3));
      float swell=sin(shape.x*22.8+shape.y*44.3+waveTime*1.7+ripple);
      float variation=swell*(1.-smoothstep(1.1,4.6,dot(footprint,vec2(22.8,44.3))));
      shape.y+=.026*wave+.026*glint+.024*crossWave+.016*variation;
      float level=shape.y*vesselHeight-keelOffset;
      float cabinLevel=smoothstep(1.51,2.13,level);
      vec2 hull=mix(waterlineEnds,hullContour.xy,smoothstep(0.,1.41,level));
      vec2 contour=mix(hull,hullContour.zw,cabinLevel);
      contour=mix(contour,upperContour.xy,smoothstep(3.52,4.16,level));
      contour=mix(contour,upperContour.zw,smoothstep(5.56,6.2,level));
      float floorHeight=mod(max(0.,level-1.76),2.04)+1.76;
      float rake=smoothstep(mix(2.56,2.43,windshieldRake.y),3.52,floorHeight);
      contour*=mix(1.,windshieldRake.x,rake*(1.-smoothstep(3.52,3.8,floorHeight)));
      float side=shape.x-.5+glint*.012+wave*.011+crossWave*.011+variation*.009;
      float inset=min(side-contour.x,contour.y-side);
      float penumbra=max(0.,.5*footprint.x-.023);
      float body=smoothstep(-.018-penumbra,.028+penumbra,inset);
      float phase=(level-1.83)*3.08;
      float contrast=1.-smoothstep(1.1,4.6,pixelHeight*vesselHeight*3.08);
      if(body<.001||shape.y>=.92)discard;
      float decks=mix(.51,smoothstep(-.46,.4,cos(phase-.54)),contrast);
      vec3 cabin=mix(vec3(0.017,0.045,0.075),vec3(.71,.76,.82),decks);
      diffuseColor.rgb=mix(diffuseColor.rgb,cabin,smoothstep(1.25,1.84,level));
      float waterline=smoothstep(.01,.07,level)*(1.-smoothstep(.14,.29+pixelHeight*vesselHeight,level));
      float flicker=smoothstep(.24,.96,.55*glint+.63*crossWave);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41,.55,.57),waterline*flicker*contrast);
      diffuseColor.a=.31*body*(1.-smoothstep(.08,.92,shape.y))*(.74+.11*crossWave+.081*glint+.069*variation);
      diffuseColor.a*=hullVisibility;`)
    shorelineClip(shader,coastMask,'harborPosition.xz')
  }
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,shadows.length),matrix=new T.Object3D()
  const profiles=new T.InstancedBufferAttribute(new Float32Array(shadows.length*4),4),shade=new T.Color()
  const reductions=new T.InstancedBufferAttribute(new Float32Array(shadows.length*4),4)
  mesh.geometry.setAttribute('cabinProfile',profiles)
  mesh.geometry.setAttribute('cabinReduction',reductions)
  shadows.forEach(([east,up,south,angle,scale,layers,trim,beamFactor,,profile,reduction],index)=>{
    profiles.setXYZW(index,...profile)
    reductions.setXYZW(index,...reduction)
    matrix.position.set(east,up+0.023,south);matrix.rotation.y=angle;matrix.scale.set(scale*beamFactor,scale*(profile[3]?4.415:2.04*layers+2.5),scale)
    matrix.updateMatrix();mesh.setMatrixAt(index,matrix.matrix);mesh.setColorAt(index,shade.setHex(trim))
  })
  mesh.name='yacht-reflections'
  limitReflections(mesh,reach,limit)
  mesh.renderOrder=-2;scene.add(mesh)
  if(masts.length)mastReflections(scene,masts,timer,wet,coastMask,limit)
}

function unmaskedShadow(matrix,{mask,bounds}){
  const {data,width,height}=mask.image
  const east=matrix.elements[12],south=matrix.elements[14]
  const halfWidth=.5*(Math.abs(matrix.elements[0])+Math.abs(matrix.elements[4]))+.001
  const halfDepth=.5*(Math.abs(matrix.elements[2])+Math.abs(matrix.elements[6]))+.001
  const first=Math.floor((east-halfWidth-bounds.x)*bounds.z),last=Math.ceil((east+halfWidth-bounds.x)*bounds.z)
  const top=Math.floor((south-halfDepth-bounds.y)*bounds.z),bottom=Math.ceil((south+halfDepth-bounds.y)*bounds.z)
  if(first<0||top<0||last>=width||bottom>=height)return false
  for(let row=top;row<=bottom;row++){
    for(let column=first;column<=last;column++)if(data[row*width+column]<157)return false
  }
  return true
}

function keelShade(){
  const width=64,height=128,alpha=new Uint8Array(width*height)
  for(let row=0;row<height;row++){
    const depth=1-(row+.5)*2/height
    for(let col=0;col<width;col++){
      const across=(col+.5)*2/width
      const radius=Math.hypot((across-1)*(1.59-depth*.38),depth*1.33)
      const contact=.44*(1-smooth(.45,.81,radius))
      const penumbra=.21*(1-smooth(.57,1.18,radius))
      alpha[row*width+col]=Math.round((contact+penumbra)*255)
    }
  }
  const map=new T.DataTexture(alpha,width,height,T.RedFormat)
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

let hullShade
export function waterShadows(scene,shadows,coastMask,rise,firstBoat=0){
  hullShade??=keelShade()
  const material=new T.MeshBasicMaterial({map:hullShade,color:0x0c202d,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
  const open=coastMask?.monaco?new Uint8Array(shadows.length):null
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,shadows.length),matrix=new T.Object3D()
  shadows.forEach(([east,up,south,angle,scale,,,beamFactor=1],index)=>{
    matrix.position.set(east,up,south);matrix.rotation.set(-Math.PI/2,angle,0,'YXZ');matrix.scale.set(scale*beamFactor*16,scale*43,1)
    matrix.updateMatrix();mesh.setMatrixAt(index,matrix.matrix)
    if(open)open[index]=Number(unmaskedShadow(matrix.matrix,coastMask))
  })
  const masked=!!coastMask&&!open?.every(Boolean)
  if(masked&&open)mesh.geometry.setAttribute('waterOnly',new T.InstancedBufferAttribute(open,1))
  material.customProgramCacheKey=()=>`hull-shadow-${masked}-${!!open}-${rise?.value.length??0}`
  material.onBeforeCompile=shader=>{
    if(rise){
      shader.uniforms.firstVessel={value:firstBoat+1}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        ${vesselMotion(shader,rise)}
        uniform int firstVessel;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        float heave=vesselShift((instanceMatrix*vec4(position,1.)).xyz,firstVessel+gl_InstanceID).y;
        float scale=length(instanceMatrix[1].xz)/43.;
        transformed.xy*=1.-.12*heave/max(.2,scale);`)
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`diffuseColor.a*=texture2D(map,vMapUv).r;`)
    if(masked){
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        ${open?'attribute float waterOnly; varying float openWater;':''}
        varying vec2 hullPoint;`).replace('#include <project_vertex>',`#include <project_vertex>
        ${open?'openWater=waterOnly;':''}
        hullPoint=(instanceMatrix*vec4(transformed,1.)).xz;`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        ${open?'varying float openWater;':''}
        varying vec2 hullPoint;`)
      shorelineClip(shader,coastMask,'hullPoint',!!open)
    }
  }
  mesh.name='boat-shadows'
  mesh.renderOrder=-3;scene.add(mesh)
  return mesh
}

const fittingRange=settings=>settings.quality>=2?135:95
const walkwayLampRange=settings=>settings.quality>=2?245:185

function quayProfiles(){
  const positions=[],colors=[],indices=[],tone=new T.Color()
  function turn(profile,steps,across=0,along=0,stretch=1,axisHeight=null){
    let last
    for(const [height,radius,tint] of profile){
      const start=positions.length/3
      tone.setHex(tint)
      for(let index=0;index<steps;index++){
        const phase=index*Math.PI*2/steps
        const radial=Math.cos(phase)*radius
        if(axisHeight===null)positions.push(across+radial,height,along+Math.sin(phase)*radius*stretch)
        else positions.push(across+height,axisHeight-radial,along+Math.sin(phase)*radius*stretch)
        colors.push(tone.r,tone.g,tone.b)
        if(last!==undefined){
          const next=(index+1)%steps
          indices.push(last+index,start+index,start+next,last+index,start+next,last+next)
        }
      }
      last=start
    }
  }
  function place(scene,name,fixtures,material,radius,plain=indices.length){
    const shape=new T.BufferGeometry()
    shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    shape.setIndex(indices);packHarborNormals(shape)
    const fittings=new T.InstancedMesh(shape,material,fixtures.length),pivot=new T.Object3D()
    fittings.name=name;fittings.receiveShadow=true
    fixtures.forEach(([east,height,south,yaw],index)=>{
      pivot.position.set(east,height,south);pivot.rotation.y=yaw
      pivot.updateMatrix();fittings.setMatrixAt(index,pivot.matrix)
    })
    const full=shape.index.count
    nearbyInstances(scene,fittings,1,radius,plain<full?distance=>shape.setDrawRange(0,distance<56**2?full:plain):null)
  }
  return {turn,place,indices}
}

function quayFittings(scene,fixtures,settings){
  if(!fixtures.length)return
  const rubber=0x1d272e,edge=0x33404a,steel=0x889598,paint=0x273843
  const {turn,place}=quayProfiles()
  const fine=settings.quality>=2
  turn([[-.012,.27,0x161d21],[.034,.27,paint],[.058,.251,edge],[.059,.175,edge],
    [.1,.138,paint],[.287,.129,paint],[.364,.164,paint],[.387,.219,paint],[.45,.221,edge],
    [.485,.197,steel],[.5,.146,steel],[.504,0,steel]],fine?20:12,-.56,0,1.14)
  if(fine)for(let index=0;index<6;index++){
    const phase=index*Math.PI/3
    turn([[.053,.026,edge],[.079,.026,steel],[.084,0,steel]],6,-.56+.216*Math.cos(phase),.244*Math.sin(phase))
  }
  const sleeve=[[-1.48,.036,edge],[-1.45,.16,rubber],[-1.4,.194,edge]]
  if(fine)for(let rib=0;rib<6;rib++){
    const height=-1.36+.17*rib
    sleeve.push([height,.194,rubber],[height+.027,.204,edge],[height+.059,.204,edge],[height+.08,.194,rubber])
  }
  sleeve.push([-.37,.194,rubber],[-.31,.174,edge],[-.27,.067,rubber],[-.27,.042,steel])
  const reach=.218
  turn(sleeve,fine?16:10,reach)
  turn([[-.283,.048,steel],[-.254,.048,steel],[-.25,.032,edge],[-.188,.032,steel],[-.18,0,edge]],8,reach)
  turn([[-.03,.12,paint],[.022,.12,edge],[.032,.107,steel],[.032,.074,paint],
    [.065,.049,paint],[reach+.017,.049,edge],[reach+.04,.031,steel],[reach+.042,0,steel]],fine?16:8,0,0,1.33,-.184)
  if(fine)for(const side of [-1,1]){
    turn([[.029,.023,edge],[.053,.023,steel],[.058,0,steel]],6,0,.115*side,1,-.184)
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.14,roughness:settings.wet?.34:.71})
  material.customProgramCacheKey=()=>'promenade-fittings'
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      float bareSteel=smoothstep(.058,.258,diffuseColor.g);
      roughnessFactor*=1.-.49*bareSteel;`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,.77,bareSteel);`)
  }
  place(scene,'promenade-fittings',fixtures,material,fittingRange(settings))
}

function quayLighting(settings){
  const finish=new T.MeshStandardMaterial({vertexColors:true,metalness:.27,roughness:settings.wet?.32:.56})
  finish.customProgramCacheKey=()=>'quay-lighting'
  finish.onBeforeCompile=shader=>{
    shader.uniforms.lampPower={value:settings.wet?1.26:.45}
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float lampPower;`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=lampPower*vec3(1.,.91,.73)*smoothstep(.76,.92,diffuseColor.g);`)
  }
  return finish
}

function yasServices(scene,lamps,services,settings){
  if(!lamps.length)return
  const pole=quayProfiles(),fine=settings.quality>=2
  const trim=0x596a70,alloy=0x9ca5a5,top=0xded7c7,seal=0x233640,lens=0xfff9dd
  const finish=quayLighting(settings)
  pole.turn([[-.025,.206,trim],[.039,.206,trim],[.062,.172,alloy],[.076,.125,trim],[.53,.1,alloy],
    [.55,.104,trim],[.57,.087,alloy],[4.57,.062,alloy],[4.6,.137,trim],[4.75,.145,trim]],fine?16:10)
  pole.turn([[4.635,.12,seal],[4.638,.157,trim],[4.596,.248,lens],[4.596,.527,lens],[4.63,.628,seal],
    [4.67,.66,trim],[4.716,.667,alloy],[4.79,.596,top],[4.842,.362,top],[4.87,0,alloy]],fine?24:12,0,0,.42)
  const basePole=pole.indices.length
  if(fine)for(const side of [-1,1]){
    pole.turn([[.09,.036,trim],[.137,.036,alloy],[.147,0,alloy]],8,0,0,1.7,.34+side*.093)
    for(const along of [-.105,.105])pole.turn([[.043,.022,trim],[.077,.022,alloy],[.081,0,alloy]],6,.123*side,along)
  }
  pole.place(scene,'yas-promenade-lights',lamps,finish,walkwayLampRange(settings),basePole)
  shorePower(scene,'yas-quay-services',services,settings,finish)
}

function shorePower(scene,name,services,settings,finish){
  const cabinet=quayProfiles(),fine=settings.quality>=2
  const trim=0x596a70,alloy=0x9ca5a5,top=0xded7c7,teal=0x116374,seal=0x233640,lens=0xfff9dd
  cabinet.turn([[-.014,.226,seal],[.082,.226,trim],[.108,.211,alloy],[.116,.201,trim],[.15,.202,top],
    [.735,.202,top],[.751,.208,seal],[.766,.217,teal],[.998,.217,teal],[1.016,.208,seal],
    [1.052,.208,top],[1.116,.208,top],[1.127,.211,trim],[1.13,.221,lens],[1.18,.221,lens],
    [1.191,.226,seal],[1.228,.226,top],[1.252,.189,top],[1.26,0,top]],fine?24:12,0,0,1.38)
  const baseCabinet=cabinet.indices.length
  for(const side of [-1,1]){
    const cap=side===1?0x2a608e:0xae4934
    cabinet.turn([[.154,.083,seal],[.221,.083,seal],[.227,.079,alloy],[.23,.067,teal],
      [.247,.069,cap],[.261,.061,cap],[.266,0,cap]],fine?16:8,0,.111*side,1,.882)
    if(fine){
      cabinet.turn([[.198,.016,trim],[.235,.016,alloy],[.236,0,trim]],8,0,.111*side,2.1,.954)
      cabinet.turn([[.219,.014,seal],[.269,.014,cap],[.272,0,cap]],8,0,.111*side,1.83,.819)
    }
  }
  if(fine)for(let louver=0;louver<6;louver++){
    const height=.252+.041*louver
    cabinet.turn([[.175,.012,trim],[.211,.012,trim],[.213,0,seal]],12,0,0,10,height)
  }
  cabinet.place(scene,name,services,finish,fittingRange(settings),baseCabinet)
}

const promenadeWash=sampler=>`
  vec2 foamUv=samplePos+vec2(.09,-.055)*waveTime;
  float foamPatch=texture2D(${sampler},foamUv*.72).r-.5;
  float scatter=texture2D(${sampler},foamUv*.21+vec2(.086,-.043)*waveTime).r-.5;
  float breakup=smoothstep(.14,.86,.53*swell+.2*glint+.28*wave+1.5*scatter-.7*foamPatch);`

function promenadeReflection(scene,land,wall,settings,clock){
  const {position,uv,mooringDelta,waterContact}=wall.attributes
  const sites=[],coordinates=[],moorings=[],directions=[],indices=[]
  const shoreline=land.shoreline+.025
  for(const first of wall.userData.strips){
    const outer=first+5*4
    if(waterContact.getX(outer)<.28&&waterContact.getX(outer+2)<.28)continue
    const start=sites.length/3
    for(const side of [0,2]){
      const index=outer+side
      const east=position.getX(index),south=position.getZ(index)
      const lateral=east-position.getX(first+side),depth=south-position.getZ(first+side)
      const width=Math.hypot(lateral,depth),rise=position.getY(index)-shoreline
      for(const height of [0,rise]){
        sites.push(east,shoreline,south)
        directions.push(lateral/width,depth/width)
        coordinates.push(uv.getX(index),uv.getY(index)+rise-height,height,rise)
        moorings.push(mooringDelta.getZ(index),mooringDelta.getY(index)+height-rise)
      }
    }
    indices.push(start,start+1,start+2,start+1,start+3,start+2)
  }
  const plazaOffset=indices.length
  for(let first=wall.userData.plazaStart??position.count;first<position.count;first+=4){
    if(waterContact.getX(first)<.28&&waterContact.getX(first+2)<.28)continue
    const start=sites.length/3
    for(const index of [first,first+2]){
      const east=position.getX(index),south=position.getZ(index)
      const across=position.getX(index+1)-east,along=position.getZ(index+1)-south
      const width=Math.hypot(across,along),rise=position.getY(index)-shoreline
      const fraction=rise/(position.getY(index)-position.getY(index+1))
      for(const offset of [fraction,0]){
        sites.push(east+across*offset,shoreline,south+along*offset)
        directions.push(across/width,along/width)
        coordinates.push(uv.getX(index),uv.getY(index+1)*offset,offset?0:rise,rise)
        moorings.push(8,0)
      }
    }
    indices.push(start,start+1,start+2,start+1,start+3,start+2)
  }
  const shape=new T.BufferGeometry()
  shape.userData.plazaOffset=plazaOffset
  shape.setAttribute('position',new T.Float32BufferAttribute(sites,3))
  shape.setAttribute('quayPlane',new T.Float32BufferAttribute(directions,2))
  shape.setAttribute('quayTile',new T.Float32BufferAttribute(coordinates,4))
  shape.setAttribute('quayMooring',new T.Float32BufferAttribute(moorings,2))
  shape.setIndex(indices)
  const material=new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  material.customProgramCacheKey=()=>`promenade-reflection-${!!settings.wet}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.waveTime=clock
    shader.uniforms.mooringRange={value:fittingRange(settings)}
    shader.uniforms.foamGrain={value:quayAggregate()}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 quayTile;
      attribute vec2 quayMooring;
      attribute vec2 quayPlane;
      varying vec2 reflectionPoint;
      varying vec4 pavingSite;
      varying vec4 mooringSite;
      uniform float mooringRange;
      varying float fixtureFade;`).replace('#include <project_vertex>',`
      vec3 relative=cameraPosition-position;
      float above=max(.02,relative.y);
      float scale=above/(above+max(.0,quayTile.z));
      float span=length(relative.xz);
      fixtureFade=1.-smoothstep(mooringRange-34.,mooringRange-4.,length(relative));
      float visible=smoothstep(.15,1.1,relative.y)*smoothstep(.1,1.3,dot(relative.xz,quayPlane));
      visible*=1.-smoothstep(72.,174.,span);
      reflectionPoint=position.xz+(1.-scale)*relative.xz;
      pavingSite=quayTile*scale;
      mooringSite=vec4(quayMooring,1.,visible)*scale;
      vec4 mvPosition=viewMatrix*vec4(reflectionPoint.x,position.y,reflectionPoint.y,1.);
      gl_Position=projectionMatrix*mvPosition;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 reflectionPoint;
      varying vec4 pavingSite;
      varying vec4 mooringSite;
      varying float fixtureFade;
      uniform sampler2D foamGrain;
      uniform float waveTime;`).replace('#include <color_fragment>',`
      if(mooringSite.w<=0.)discard;
      float scale=max(.0001,mooringSite.z);
      vec4 tile=pavingSite/scale;
      vec2 fitting=mooringSite.xy/scale;
      vec2 samplePos=reflectionPoint;
      ${reflectionRipples}
      float swell=sin(crest+.62*wave)*(1.-smoothstep(1.2,4.7,fwidth(crest)));
      vec2 shift=vec2(.055*swell+.073*glint,.16*wave+.13*crossWave+.17*swell)*(.4+tile.z*.38);
      vec2 slab=(tile.xy+shift)/vec2(1.2,.6);
      vec2 pixel=max(fwidth(slab),vec2(.001));
      slab.x+=.5*mod(floor(slab.y),2.);
      vec2 seam=abs(fract(slab+.5)-.5);
      vec2 edge=(1.-smoothstep(vec2(.009),vec2(.029)+pixel*.53,seam))*(1.-smoothstep(.06,.31,pixel));
      float grout=max(edge.x,edge.y);
      float height=tile.z-shift.y;
      float face=smoothstep(.09,.64,height);
      float coping=smoothstep(tile.w-.38,tile.w-.18,height);
      vec3 tint=mix(vec3(.009,.036,.044),vec3(.105,.15,.15),face);
      tint=mix(tint,vec3(.39,.38,.33),coping);
      fitting+=vec2(shift.x,-shift.y);
      float sleeve=length(vec2(fitting.x,max(abs(fitting.y+.89)-.44,0.)));
      float rubber=1.-smoothstep(.135,.25+fwidth(sleeve),sleeve);
      tint=mix(tint,vec3(.016,.027,.035),rubber*fixtureFade);
      diffuseColor.rgb=tint*(1.-.39*grout+.15*glint);
      float fade=(1.-smoothstep(tile.w*.67,tile.w,height))*(1.-smoothstep(tile.w*.83,tile.w,tile.z));
      ${promenadeWash('foamGrain')}
      float wash=tile.z-.079*swell-.052*wave-.038*crossWave-.083*foamPatch;
      float width=max(.012,.65*fwidth(wash));
      float lace=1.-smoothstep(.013,.046+width,abs(wash-.088));
      float foam=lace*breakup*(1.-smoothstep(.032,.125,width));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.74,.7),foam);
      diffuseColor.a=mooringSite.w/scale*fade*(${settings.wet?'.34':'.46'}*(.88+.12*wave)+foam*.24);`)
    shorelineClip(shader,land.coastMask,'reflectionPoint')
  }
  const mesh=new T.Mesh(shape,material)
  // The shader projects the reflected wall onto the water. Test its virtual
  // vertices below the surface, including the sloped base of the Flyer plaza.
  const spans=[],mirror=new T.Frustum(),point=new T.Vector3()
  const {position:base,quayTile:tile,quayPlane:plane}=shape.attributes
  for(let start=0;start<indices.length;start+=48){
    const bounds=new T.Box3(),end=Math.min(start+48,indices.length)
    for(let vertex=start/6*4;vertex<end/6*4;vertex++){
      point.fromBufferAttribute(base,vertex)
      point.y-=tile.getZ(vertex)
      bounds.expandByPoint(point)
    }
    spans.push({start,end,bounds:bounds.expandByScalar(.02)})
  }
  function facesEye(span,eye){
    for(let vertex=span.start/6*4;vertex<span.end/6*4;vertex++){
      const dx=eye.x-base.getX(vertex),dz=eye.z-base.getZ(vertex)
      if(dx*plane.getX(vertex)+dz*plane.getY(vertex)>.099&&dx*dx+dz*dz<174.01**2)return true
    }
    return false
  }
  mesh.frustumCulled=false
  harborLimits(scene)(mesh)
  const layers=mesh.layers
  layers.limitRange()
  layers.reflections=({frustum,eye})=>{
    if(eye.y<=shoreline+.149)return false
    mirror.copy(frustum)
    mirror.planes[4].constant=Infinity
    const {start,count}=shape.drawRange
    let first=Infinity,last=0
    for(const span of spans){
      if(span.start>=start+count)break
      if(span.end<=start)continue
      const {min,max}=span.bounds
      const dx=Math.max(0,min.x-eye.x,eye.x-max.x),dz=Math.max(0,min.z-eye.z,eye.z-max.z)
      if(dx*dx+dz*dz>174.01**2||!mirror.intersectsBox(span.bounds)||!facesEye(span,eye))continue
      first=Math.min(first,span.start)
      last=span.end
    }
    if(!last)return false
    layers.start=Math.max(start,first)
    layers.end=Math.min(start+count,last)
    layers.trim=true
    return true
  }
  mesh.name='promenade-reflection';mesh.renderOrder=-4;scene.add(mesh)
}

function marinaMasonry(scene,land,wall,settings,paving,fixtures,lamps=[],services=[]){
  const surfaceOptions={vertexColors:true,side:T.DoubleSide}
  const material=settings.quality>.8?new T.MeshStandardMaterial({...surfaceOptions,bumpMap:quayAggregate(),bumpScale:.038,roughness:.86}):new T.MeshLambertMaterial(surfaceOptions)
  const surface=new T.Mesh(wall,material)
  surface.name='marina-promenade'
  coastalRows(scene,surface,384)
  scene.add(surface)
  if(settings.quality<=.8)return surface
  wall.setAttribute('uv',new T.Float32BufferAttribute(paving,2))
  const {position}=wall.attributes,exposure=new Float32Array(position.count)
  const fixturesAt=new Float32Array(position.count*3)
  const bases=lamps.concat(services),basesAt=bases.length?new Float32Array(position.count*4):null
  const endSize=wall.userData.capSize
  function localFrame(first,count,sites,output,stride){
    const east=(position.getX(first)+position.getX(first+count-1))*.5
    const south=(position.getZ(first)+position.getZ(first+count-1))*.5
    let closest=Infinity,nearest=0
    for(let index=0;index<sites.length;index++){
      const item=sites[index]
      const range=(east-item[0])**2+(south-item[2])**2
      if(range<closest){closest=range;nearest=index}
    }
    const [across,height,depth,yaw]=sites[nearest]
    const sine=Math.sin(yaw),cosine=Math.cos(yaw)
    for(let index=first;index<first+count;index++){
      const deltaEast=position.getX(index)-across,deltaSouth=position.getZ(index)-depth
      output[index*stride]=deltaEast*cosine-deltaSouth*sine
      output[index*stride+1]=position.getY(index)-height
      output[index*stride+2]=deltaEast*sine+deltaSouth*cosine
      if(stride===4)output[index*stride+3]=Number(nearest>=lamps.length)
    }
  }
  for(let index=0;index<position.count;index++)exposure[index]=land.waterAt(position.getX(index),position.getZ(index))
  for(let first=0;first<position.count;){
    const count=first===0||first===position.count-endSize?endSize:4
    localFrame(first,count,fixtures,fixturesAt,3)
    if(basesAt)localFrame(first,count,bases,basesAt,4)
    first+=count
  }
  if(basesAt)wall.setAttribute('serviceDelta',new T.BufferAttribute(basesAt,4))
  wall.setAttribute('waterContact',new T.BufferAttribute(exposure,1))
  wall.setAttribute('mooringDelta',new T.BufferAttribute(fixturesAt,3))
  const update=scene.userData.update,clock={value:0}
  scene.userData.update=sim=>{update?.(sim);clock.value=sim.clock??0}
  const bridge=scene.getObjectByName('flyer-footbridge')
  bridge?.updateMatrix()
  if(settings.reflections!==false)promenadeReflection(scene,land,wall,settings,clock)
  material.customProgramCacheKey=()=>`marina-masonry-${!!settings.wet}-${!!basesAt}-${!!bridge}`
  material.onBeforeCompile=shader=>{
    if(bridge)shader.uniforms.bridgeSpace={value:bridge.matrix.clone().invert()}
    shader.uniforms.wallClock=clock
    shader.uniforms.wallLevel={value:land.shoreline}
    shader.uniforms.mooringRange={value:fittingRange(settings)}
    if(basesAt)shader.uniforms.walkwayRange={value:walkwayLampRange(settings)}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      ${basesAt?'attribute vec4 serviceDelta; varying vec4 serviceSite;':''}
      attribute float waterContact;
      attribute vec3 mooringDelta;
      varying vec3 berthSite;
      varying vec4 wallSite;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      berthSite=mooringDelta;
      ${basesAt?'serviceSite=serviceDelta;':''}
      wallSite=vec4(position,waterContact);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float wallClock;
      uniform float wallLevel;
      uniform float mooringRange;
      ${bridge?'uniform mat4 bridgeSpace;':''}
      ${basesAt?'uniform float walkwayRange; varying vec4 serviceSite;':''}
      varying vec3 berthSite;
      varying vec4 wallSite;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 samplePos=wallSite.xz;
      vec2 slab=vBumpMapUv/vec2(1.2,.6);
      vec2 pixel=max(fwidth(slab),vec2(.0001));
      slab.x+=.5*mod(floor(slab.y),2.);
      vec2 seam=abs(fract(slab+.5)-.5);
      vec2 edge=(1.-smoothstep(vec2(.002),vec2(.009)+pixel*.59,seam))*(1.-smoothstep(.018,.19,pixel));
      float joint=max(edge.x,edge.y);
      float slabTone=fract(dot(floor(slab),vec2(.3183,.6857)))-.5;
      float grain=texture2D(bumpMap,vBumpMapUv).r-.5;
      float pavingFade=1.-smoothstep(.11,.61,max(pixel.x,pixel.y));
      diffuseColor.rgb*=1.+pavingFade*(.16*slabTone-.52*joint+.63*grain);
      float waveTime=wallClock;
      ${reflectionRipples}
      float swell=sin(crest+.62*wave)*(1.-smoothstep(1.2,4.7,fwidth(crest)));
      ${promenadeWash('bumpMap')}
      float height=wallSite.y-wallLevel;
      float wetEdge=height-(.034*wave+.066*swell)*${settings.wet?'1.16':'.86'};
      float coast=smoothstep(.58,.7,wallSite.w);
      float damp=coast*(1.-smoothstep(.08,.57,wetEdge-.065*grain));
      ${settings.wet?`float rain=sin(slab.x*.61+slab.y*.37)+.53*cos(slab.y*.64-slab.x*.85);
      damp=max(damp,clamp(.29+.52*smoothstep(.16,1.33,rain-.64*grain)+.31*joint,0.,1.));`:''}
      float width=max(.013,fwidth(wetEdge));
      float froth=abs(wetEdge-.033-.071*foamPatch-.029*glint-.052*grain);
      float foam=coast*(1.-smoothstep(.012,.049+width,froth))*breakup;
      float tide=height+.12*grain-.047*slabTone-.052*joint;
      float growth=coast*(1.-smoothstep(.095,.39,tide))*smoothstep(-.22,.21,.08+grain+.11*joint);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.66,.42),growth);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.43,.57,.55),damp);
      diffuseColor.rgb+=vec3(.29,.36,.37)*foam*(1.-smoothstep(.065,.22,width));
      float base=length(vec3(berthSite.x+.56,berthSite.y*2.,berthSite.z*.88));
      float rubber=length(vec3(berthSite.x, max(abs(berthSite.y+.88)-.48,0.),berthSite.z));
      float contact=.62*(1.-smoothstep(.19,.51,base))+.48*(1.-smoothstep(.085,.39,rubber));
      float detail=1.-smoothstep(mooringRange-34.,mooringRange-4.,length(vViewPosition));
      diffuseColor.rgb*=1.-detail*contact*(1.-smoothstep(.18,.57,fwidth(berthSite.z)));
      ${bridge?`vec3 bridgePoint=(bridgeSpace*vec4(wallSite.xyz,1.)).xyz;
      vec3 distanceToDeck=max(abs(bridgePoint)-vec3(6.7,.225,4.07),vec3(0.));
      float seamDistance=length(distanceToDeck);
      float seamShadow=.48*(1.-smoothstep(.012,.24,seamDistance));
      float shelter=.24*(1.-smoothstep(.13,1.85,seamDistance))*smoothstep(-.19,.51,-bridgePoint.y);
      diffuseColor.rgb*=1.-seamShadow-shelter;`:''}
      ${basesAt?`float reach=mix(walkwayRange,mooringRange,serviceSite.w);
      float radius=mix(.206,.226,serviceSite.w);
      float footprint=length(serviceSite.xyz*vec3(1.,2.,mix(1.,.725,serviceSite.w)));
      float baseFade=(1.-smoothstep(reach-34.,reach-4.,length(vViewPosition)))*(1.-smoothstep(.18,.57,fwidth(footprint)));
      float occlusion=.42*(1.-smoothstep(radius-.02,radius+.072,footprint))+.29*(1.-smoothstep(radius,radius+.24,footprint));
      diffuseColor.rgb*=1.-baseFade*occlusion;`:''}`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.32,damp);`)
  }
  return surface
}

function promenadeStrip(paving,from,to,station,next){
  let distance=0,following=0
  for(let strip=0;strip<from.length-1;strip++){
    const span=section=>{
      const start=section[strip],end=section[strip+1]
      return Math.hypot(start[0]-end[0],start[1]-end[1],start[2]-end[2])
    }
    const reach=distance+span(from),far=following+span(to)
    paving.push(station,distance,station,reach,next,following,next,far)
    distance=reach;following=far
  }
}

function yasWalk(scene,land,path,block,settings){
  const positions=[],indices=[],colors=[],paint=new T.Color(),paving=[],fixtures=[],strips=[],lamps=[],services=[]
  const first=Math.round(yasStart/path.step),last=Math.round(yasEnd/path.step),water=land.shoreline
  const tiles=[0xada08c,0xbeb599,0xddd1b8,0xdac8ab,0xd5cabc,0xc4bbb4,0x859599,0x404f56]
  let previous,distance=0
  for(let index=first;index<=last;index++){
    const point=path.get(index),edge=(point.width??path.track.width)+5.52,up=point.y-point.bank*edge
    const deck=Math.max(water+1.455,up-1.69)
    const coordinates=(offset,height)=>[point.x+offset*point.rx,height,point.z+offset*point.rz]
    const frame=[coordinates(edge,-0.048+up),coordinates(18,up-0.28),coordinates(22,up-0.32),coordinates(32,deck+.45),
      coordinates(32.42,deck),coordinates(yasWall,deck),coordinates(yasWall,deck-.26),coordinates(yasWall,water+.24),coordinates(yasWall,water-1.6)]
    if(previous&&settings.quality>.8){
      strips.push(positions.length/3)
      const next=distance+Math.hypot(frame[5][0]-previous[5][0],frame[5][2]-previous[5][2])
      promenadeStrip(paving,previous,frame,distance,next)
      distance=next
    }
    if(previous)for(let strip=0;strip<tiles.length;strip++){
      const start=positions.length/3
      paint.setHex(tiles[strip])
      if(strip===4&&index%3===0)paint.multiplyScalar(.93)
      for(const position of [previous[strip],previous[strip+1],frame[strip],frame[strip+1]]){
        positions.push(...position);colors.push(paint.r,paint.g,paint.b)
      }
      indices.push(start,start+1,start+2,start+1,start+3,start+2)
    }
    if(index===first||index===last){
      const start=positions.length/3
      paint.setHex(0x978e7e)
      for(const position of [...frame,coordinates(edge,water-1.6)]){
        if(settings.quality>.8)paving.push(Math.hypot(position[0]-point.x,position[2]-point.z),position[1]-water)
        positions.push(...position);colors.push(paint.r,paint.g,paint.b)
      }
      for(let edge=0;edge<8;edge++)indices.push(start+9,start+edge,start+edge+1)
    }
    previous=frame
    const fixture=(offset,height,width,rise,span,tint)=>block(...coordinates(offset,height),width,rise,span,tint,-point.yaw)
    if(index%4===0&&settings.quality>.8)fixtures.push([...coordinates(yasWall,deck),-point.yaw])
    else if(index%4===0){
      fixture(37.78,deck-.67,.81,1.34,.52,0x344455)
      fixture(37.32,deck+.24,.39,.48,.45,0x35464e)
      fixture(37.32,deck+.51,.56,.13,.57,0xbebcb1)
    }
    if(index%7===0&&settings.quality>.8)lamps.push([...coordinates(19.3,up-.293),-point.yaw])
    else if(index%7===0){
      fixture(19.3,up+2.04,.14,4.79,.15,0x838988)
      fixture(19.3,up+4.52,1.33,.15,.47,0xd5d3c3)
      fixture(19.3,up+4.41,1.29,.13,.43,0x445361)
    }
    if(settings.quality>0.8&&(index-first)%4===1&&index<last)services.push([...coordinates(32.76,deck),-point.yaw])
    if(index<last){
      const next=path.get(index+1),nextUp=next.y-next.bank*((next.width??path.track.width)+5.52)
      const from=coordinates(22.28,up+.76),to=[next.x+next.rx*22.28,nextUp+.76,next.z+next.rz*22.28]
      const deltaEast=to[0]-from[0],deltaSouth=to[2]-from[2]
      fixture(22.28,up+.22,.088,1.14,.088,0x727c7c)
      block((from[0]+to[0])/2,(from[1]+to[1])/2,(from[2]+to[2])/2,.106,.102,Math.hypot(deltaEast,deltaSouth)+.06,0xc6cecb,Math.atan2(deltaEast,deltaSouth))
    }
  }
  const wall=new T.BufferGeometry()
  wall.setAttribute('position',new T.Float32BufferAttribute(positions,3));wall.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  wall.setIndex(indices);wall.computeVertexNormals()
  wall.userData.capSize=10
  wall.userData.strips=strips
  marinaMasonry(scene,land,wall,settings,paving,fixtures,lamps,services).receiveShadow=true
  quayFittings(scene,fixtures,settings)
  yasServices(scene,lamps,services,settings)
}

function yasSlips(land,block,settings){
  const level=land.shoreline,random=generator(6324)
  const edge=-795,start=617,end=765
  block(edge,level+0.54,(start+end)*0.5,4.3,1.36,end-start+4,0x838582)
  block(edge,level+1.33,(start+end)*0.5,4.66,0.25,end-start+4,0xd5d1be)
  block(edge-22,level+1.14,start,44,0.62,3.87,0xbab7a1)
  for(let step=0;step<6;step++){
    const height=0.16*(6-step)
    block(edge-37.7+step*.39,level+1.46+height/2,start,0.4,height,3.52,0xd7d0bc)
  }
  for(const [south,length] of [[start,172],[691,213],[end,154]]){
    const center=edge+length*0.5
    block(center,level+0.69,south,length,1.14,3.24,0x7e8789)
    block(center,level+1.36,south,length,0.19,3.45,0xded9c4)
    for(const side of [-1,1]){
      block(center,level+0.68,south+1.61*side,length,0.22,0.24,0x414852)
      for(let offset=12;offset<length-3;offset+=14){
        const east=edge+offset
        const postSouth=south+side*1.36
        block(east,level+1.71,postSouth,0.31,0.84,0.33,0x354653)
        if(settings.quality>0.8)block(east,level+2.13,postSouth,0.46,0.12,0.45,0xbec5c3)
        if(random()<0.17)continue
        const scale=0.63+random()*0.48
        const berth=south+side*(4.61+scale*13.24)
        let afloat=true
        for(const across of [-4.4,4.4])for(const along of [-15.5,0,15.5]){
          const horizontal=east+across*scale,depth=berth+along*scale
          if(land.waterAt(horizontal,depth)<0.61||land.groundAt(horizontal,depth)>level-0.6)afloat=false
        }
        if(afloat)land.berths.push([east,level,berth,side>0?Math.PI:0,scale,east,postSouth,false,2.064])
      }
    }
  }
}

function cornicheStone(scene,land,settings,block){
  const random=generator(132491),transform=new T.Object3D(),tone=new T.Color()
  const sections=new Map(),high=settings.quality>0.8
  const entrance=rahmah.east+107,depth=rahmah.south
  const bottom=land.footing(entrance,depth,20,16,0)
  block(entrance,(bottom-0.04)/2,depth,20,-0.04-bottom,16,0xb4aa96,0,'stone')
  block(entrance,0.1,depth,20,0.28,16,0xdfd7c8)
  for(const side of [-1,1]){
    block(entrance,0.45,depth+side*7.38,20,0.42,1.24,0xc9b49c)
    block(entrance,0.85,depth+side*7.38,19.6,0.42,1.02,0x677253)
    for(const across of [entrance-8,entrance,entrance+8]){
      block(across,1.79,depth+side*6.41,0.12,3.1,0.12,0x6f796d)
      block(across,3.39,depth+side*6.41,0.39,0.22,0.36,0xdbd9c2)
    }
  }
  for(let south=-2300;south<270;south+=(high?1.71:2.58)+random()*0.87){
    if(Math.abs(south-depth)<9.74)continue
    const estimate=cornicheEdge(south)
    let wet=estimate-50,dry=estimate+26
    if(land.waterAt(wet,south)<0.58||land.waterAt(dry,south)>0.58)continue
    for(let step=0;step<7;step++){
      const center=(wet+dry)*0.5
      if(land.waterAt(center,south)<0.58)dry=center
      else wet=center
    }
    const key=Math.floor(south/390)
    if(!sections.has(key))sections.set(key,[])
    for(let row=0;row<(high?2:1);row++){
      const across=wet+1.44-row*2.36+random()*0.84
      const floor=land.groundAt(across,south)
      const lift=Math.max(land.shoreline+0.33-row*0.68,floor+0.25)
      const radius=1.19+random()*0.77
      transform.position.set(across,lift,south)
      transform.rotation.set(random(),Math.PI*random(),random())
      transform.scale.set(radius,1+random()*0.73,high?radius*1.13:radius*1.57)
      transform.updateMatrix()
      tone.setHex(row?0x817a67:0xb4a58e).multiplyScalar(0.73+random()*0.44)
      sections.get(key).push([transform.matrix.clone(),tone.clone()])
    }
  }
  const geometry=new T.DodecahedronGeometry(1),material=high?tidalStone(scene,land.shoreline):new T.MeshLambertMaterial()
  for(const rocks of sections.values()){
    const mesh=new T.InstancedMesh(geometry,material,rocks.length)
    rocks.forEach(([matrix,shade],index)=>{mesh.setMatrixAt(index,matrix);mesh.setColorAt(index,shade)})
    scene.add(mesh)
  }
}

let rushes
function lakeFringe(scene,land,settings,site){
  const layout=new Map(),tone=new T.Color(),matrix=new T.Object3D(),stones=new Map()
  const {waterAt,groundAt}=land
  const detailed=settings.quality>.8
  const areas=site?.areas??[site?.bounds??(site?[site.east-225,site.south-200,site.east+225,site.south+200]:[234,-786,934,865])]
  for(const [west,north,limit,bottom] of areas)for(let south=north;south<bottom;south+=4.8){
    const axis=site?.river?.(south)
    const left=axis===undefined?west:Math.max(west,axis-45),right=axis===undefined?limit:Math.min(limit,axis+45)
    for(let east=left;east<right;east+=5.4){
      if(!site&&Math.abs(east-808)<42&&south< -668)continue
      const depth=waterAt(east,south)
      if(depth<.31||depth>.76)continue
      const ground=groundAt(east,south),shoreline=site?.levelAt?.(east,south)??land.shoreline
      if(ground>shoreline+.29||depth<.58&&ground<shoreline-.44)continue
      const random=generator(1+siteSeed(east,south,532180)%2147483646)
      const density=(axis===undefined?.56:.39)+.29*Math.cos(east*.105+south*.061)+.15*Math.sin(south*.17)
      if(random()>density*(detailed?1:.58)){
        if(!detailed||depth>.65||random()>(axis===undefined?.53:.88)||land.clearance(east,south)>240**2)continue
        const region=land.group(east,south)
        for(let pebble=0;pebble<5;pebble++){
          const center=east+random()*3.9-1.95,station=south+random()*3.2-1.6
          const level=groundAt(center,station),radius=.17+random()**2*.49
          if(level<shoreline-radius*.82||level>shoreline+.42)continue
          matrix.position.set(center,level+.09*radius,station)
          matrix.scale.set(radius,.54*radius,radius*.81)
          matrix.rotation.set(.51*random(),Math.PI*random(),.54*random());matrix.updateMatrix()
          if(!stones.has(shoreline))stones.set(shoreline,new Map())
          const coast=stones.get(shoreline)
          if(!coast.has(region))coast.set(region,[])
          coast.get(region).push([matrix.matrix.clone(),tone.setHex(0x918e7b).multiplyScalar(.68+.6*random()).clone()])
        }
        continue
      }
      const group=land.group(east,south)
      if(!layout.has(group))layout.set(group,[])
      const across=waterAt(east+2,south)-waterAt(east-2,south)
      const along=waterAt(east,south+2)-waterAt(east,south-2)
      const direction=Math.atan2(across,along)
      const height=.88+density*.86+random()*.5
      for(let layer=0;layer<2;layer++){
        const local=site?.levelAt||site?.summerMargin!==undefined
        const center=east+random()-.5,station=south+random()-.5
        const width=4.8+random()*3.3,rise=height*(1+random()*.15)
        const angle=direction+(layer-.5)*(local?.48:.91)+random()*.31
        const deltaEast=Math.cos(angle)*width*.5,deltaSouth=-Math.sin(angle)*width*.5
        const start=local?groundAt(center-deltaEast,station-deltaSouth):0
        const end=local?groundAt(center+deltaEast,station+deltaSouth):0
        const base=local?Math.max(shoreline-.28,(start+end)*.5):depth<.58?ground:shoreline
        matrix.position.set(center,base+height*(local?.39:.24),station)
        matrix.scale.set(width,rise,1)
        matrix.rotation.set(0,angle,0)
        matrix.updateMatrix()
        if(local)matrix.matrix.elements[1]=T.MathUtils.clamp(end-start,-rise*.43,rise*.43)
        layout.get(group).push([matrix.matrix.clone(),tone.setHex(layer?0xd1d99a:0xe2d9be).multiplyScalar(.7+random()*.39).clone()])
      }
    }
  }
  if(stones.size){
    const geometry=land.stoneShape??=new T.DodecahedronGeometry(1)
    for(const [level,regions] of stones){
      const material=tidalStone(scene,level,settings.wet?.42:.19)
      for(const [region,batch] of regions){
        const outcrop=new T.InstancedMesh(geometry,material,batch.length)
        batch.forEach(([transform,shade],index)=>{outcrop.setMatrixAt(index,transform);outcrop.setColorAt(index,shade)})
        region.add(outcrop)
      }
    }
  }
  if(!layout.size)return
  rushes??=texture(512,192,context=>{
    const seed=generator(54230)
    for(let stem=0;stem<484;stem++){
      const east=46+seed()*416,tip=seed()*119+9+32*Math.sin(.041*east)**2,lean=seed()*58-23
      const shade=25+seed()*28
      context.strokeStyle=`hsl(${53+seed()*33},${21+seed()*19}%,${shade}%)`
      context.lineWidth=1+seed()*2.72
      context.beginPath();context.moveTo(east,192);context.quadraticCurveTo(east,tip+37,east+lean,tip);context.stroke()
      if(tip<64&&seed()<.44){
        context.fillStyle='#756043';context.beginPath()
        context.ellipse(east+lean,tip,2.1,9,lean*.017,0,Math.PI*2);context.fill()
      }
    }
    const shadow=context.createLinearGradient(0,41,0,170)
    shadow.addColorStop(0,'#26342100');shadow.addColorStop(1,'#10190ecc')
    context.globalCompositeOperation='source-atop';context.fillStyle=shadow;context.fillRect(0,0,512,192)
  })
  const material=new T.MeshBasicMaterial({map:rushes,alphaTest:.39,side:T.DoubleSide})
  const shape=detailed?new T.PlaneGeometry(1,1,4,3):new T.PlaneGeometry()
  if(detailed){
    const time={value:0},update=scene.userData.update
    scene.userData.update=sim=>{update?.(sim);time.value=sim.clock??0}
    material.customProgramCacheKey=()=>'lake-reeds'
    material.onBeforeCompile=shader=>{
      shader.uniforms.reedTime=time
      shader.uniforms.reedWind={value:new T.Vector2(rainfallWind.east,rainfallWind.south).multiplyScalar(settings.wet?.076:.047)}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        uniform vec2 reedWind;
        uniform float reedTime;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 positionXZ=(instanceMatrix*vec4(position,1.)).xz;
        float phase=dot(positionXZ,vec2(.27,.13));
        float gust=.68+.38*sin(phase-reedTime*2.27)+.2*sin(phase*3.6-reedTime*3.04);
        vec2 bending=reedWind*gust*uv.y*uv.y;
        transformed.x+=dot(bending,instanceMatrix[0].xz)/max(.01,dot(instanceMatrix[0].xz,instanceMatrix[0].xz));
        transformed.z+=dot(bending,instanceMatrix[2].xz);
        transformed.y-=dot(bending,bending)*.14;`)
    }
  }
  for(const [group,batch] of layout){
    const plants=new T.InstancedMesh(shape,material,batch.length)
    batch.forEach(([transform,shade],index)=>{plants.setMatrixAt(index,transform);plants.setColorAt(index,shade)})
    group.add(plants)
  }
}

function albertBoathouse(scene,land,block,settings){
  const {shoreline,groundAt,footing}=land
  const east=808,south=-761,base=Math.max(shoreline+1.15,groundAt(east,south)+0.36)
  const bottom=footing(east,south,61,19,0)
  block(east,(base+bottom)*0.5,south,61,base-bottom,19,0xaaaa97,0,'stone')
  block(east,base+2.27,south,58,4.54,17,0xd2d4c9)
  block(east,base+4.76,south,61,0.46,21,0xdedfd4)
  block(east-9,base+6.58,south,35,3.25,14,0x466875)
  block(east-9,base+8.29,south,37.8,0.46,17,0xeae9dd)
  for(let bay=0;bay<8;bay++){
    const across=east-24.5+bay*7
    block(across,base+1.74,south+8.54,5.8,3.6,0.16,0x5d786e)
    if(settings.quality>0.8)for(let panel=1;panel<5;panel++)block(across,base+panel*0.71,south+8.69,5.8,0.09,0.07,0x95a19b)
  }
  for(const shift of [-19,0,19]){
    const across=east+shift
    block(across,shoreline+0.4,-707,3.06,0.56,46,0xb6ac91)
    block(across,shoreline+0.4,-684,12.4,0.56,2.54,0xbeb49c)
    const descent=base-shoreline-0.68
    for(let step=0;step<14;step++){
      block(across,base-0.21-descent*(step+0.5)/14,-750.75+step*1.54,3.2,0.45,1.59,0x969487)
    }
    for(let station=0;station<5;station++)for(const sign of [-1,1]){
      block(across+sign*1.58,shoreline+0.31,-726+station*10.2,0.28,2.71,0.29,0x515f62)
    }
  }
  const seed=generator(941732),foliage=[],matrix=new T.Object3D()
  for(const [center,depth,width,length,count] of [[669,-536,58,43,35],[389,-634,19,25,13]]){
    for(let index=0;index<count;index++){
      const phase=seed()*Math.PI*2,radius=Math.sqrt(seed())
      const across=center+Math.sin(phase)*radius*width,along=depth+Math.cos(phase)*radius*length
      const floor=groundAt(across,along)
      if(floor<=shoreline+0.15)continue
      const height=2.1+seed()*5.7,span=3.9+seed()*3.5
      block(across,floor+height*0.42,along,0.48,height*1.14,0.52,0x6a6455)
      matrix.position.set(across,floor+height,along);matrix.scale.set(span,height*0.73,span*0.84)
      matrix.rotation.y=phase;matrix.updateMatrix()
      foliage.push([matrix.matrix.clone(),new T.Color(seed()<0.49?0x566a49:0x405b49)])
    }
  }
  if(foliage.length){
    const trees=new T.InstancedMesh(new T.IcosahedronGeometry(1,settings.quality>0.8?2:1),new T.MeshLambertMaterial(),foliage.length)
    foliage.forEach(([transform,shade],index)=>{trees.setMatrixAt(index,transform);trees.setColorAt(index,shade)})
    scene.add(trees)
  }
}

export function plazaFountain(scene,land,settings){
  const {east,south,base,angle}=land.site,cosine=Math.cos(angle),sine=Math.sin(angle)
  const random=generator(134350),high=settings.quality>.8
  const nozzles=high?[6,58,82,106]:[6,26,34,46]
  const drops=high?[58,24,24,24]:[26,12,12,12]
  const count=nozzles.reduce((sum,jets,ring)=>sum+jets*drops[ring],0)
  const positions=new Float32Array(count*3),flow=new Float32Array(count*3),spread=new Float32Array(count*2)
  let slot=0
  nozzles.forEach((count,ring)=>{
    const radius=fountainRadii[ring],samples=drops[ring]
    for(let jet=0;jet<count;jet++){
      const bearing=(jet/(count-1)-.5)*(ring<2?Math.PI*1.9:Math.PI*1.45)
      const speed=fountainSpeeds[ring]*(.97+.07*random())
      const across=radius*Math.cos(bearing),depth=radius*Math.sin(bearing)
      const siteX=east+across*cosine+depth*sine,siteZ=south+depth*cosine-across*sine
      const radial=-fountainInflow(ring),driftX=radial*Math.cos(bearing-angle),driftZ=radial*Math.sin(bearing-angle)
      for(let drop=0;drop<samples;drop++){
        const rise=(drop+random())/samples
        const scatter=.63+1.25*random()
        positions[slot*3]=siteX;positions[slot*3+1]=base+.24;positions[slot*3+2]=siteZ
        flow[slot*3]=speed;flow[slot*3+1]=bearing*3+ring*1.53;flow[slot*3+2]=rise
        spread[slot*2]=driftX+(random()-.5)*scatter
        spread[slot*2+1]=driftZ+(random()-.5)*scatter
        slot++
      }
    }
  })
  const spray=new T.BufferGeometry()
  spray.setAttribute('position',new T.BufferAttribute(positions,3))
  spray.setAttribute('fountainFlow',new T.BufferAttribute(flow,3))
  spray.setAttribute('fountainSpread',new T.BufferAttribute(spread,2))
  spray.boundingSphere=new T.Sphere(new T.Vector3(east,base+9,south),47)
  const mist=new T.PointsMaterial({color:0xdbe9ee,size:high?.45:.65,opacity:high?.69:.78,transparent:true,depthWrite:false})
  const motion=fountainMotion(angle,rainfallWind)
  const clock={value:0},wind={value:motion.history}
  mist.createNativeMaterial=params=>nativeFountainSpray(params,clock,motion.history)
  mist.onBeforeCompile=shader=>{
    shader.uniforms.jetTime=clock;shader.uniforms.jetWind=wind
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec3 fountainFlow;
      attribute vec2 fountainSpread;
      uniform float jetTime;
      uniform vec2 jetWind[${flightSteps+1}];`).replace('#include <begin_vertex>',`#include <begin_vertex>
      float fraction=fract(fountainFlow.z+jetTime*4.905/fountainFlow.x);
      float age=fraction*fountainFlow.x/4.905;
      float pulse=.72+.27*sin((jetTime-age)*1.31-fountainFlow.y);
      transformed.y+=age*(fountainFlow.x-4.905*age)*pulse;
      float sampleAge=min(age*2.,${flightSteps}.);
      int slice=min(int(sampleAge),${flightSteps-1});
      vec2 drift=mix(jetWind[slice],jetWind[slice+1],sampleAge-float(slice));
      transformed.xz+=age*(fountainSpread+.11*age*drift);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      vec2 radius=gl_PointCoord-.5;
      diffuseColor.a*=1.-smoothstep(.045,.25,dot(radius,radius));
      #include <alphatest_fragment>`)
  }
  const previous=scene.userData.update
  scene.userData.update=sim=>{
    previous?.(sim)
    clock.value=Number.isFinite(sim.clock)?sim.clock:0
    motion.update(sim,clock.value)
  }
  land.group(east,south).add(new T.Points(spray,mist))
  if(!high)return
  const water=new T.MeshStandardMaterial({color:0x498896,roughness:.29,metalness:.16})
  water.customProgramCacheKey=()=>'plaza-fountain'
  water.createNativeMaterial=params=>nativeFountainPool(params,clock,motion.landings)
  water.onBeforeCompile=shader=>{
    shader.uniforms.jetTime=clock
    shader.uniforms.poolDrift={value:motion.landings}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 poolSite;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      poolSite=vec2(position.x,-position.y);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 poolSite;
      uniform vec2 poolDrift[4];
      uniform float jetTime;`).replace('#include <map_fragment>',`#include <map_fragment>
      float circle=length(poolSite);
      float ripple=100.;
      ${landingRadii.map((radius,i)=>`{
        vec2 local=poolSite-poolDrift[${i}];
        float range=length(local);
        float coverage=smoothstep(${i<2?'-1.,-.973':'-.74,-.52'},local.x/max(.1,range));
        ripple=min(ripple,abs(range-${radius.toFixed(5)})+7.*(1.-coverage));
      }`).join('\n')}
      float capillary=sin(dot(poolSite,vec2(5.7,3.9))+jetTime*3.1)*cos(dot(poolSite,vec2(-7.2,2.1))-jetTime*4.6);
      float wave=sin(ripple*5.7-jetTime*4.36+capillary*.47);
      float detail=1.-smoothstep(.18,1.4,fwidth(ripple));
      float froth=(1.-smoothstep(.24,2.14,ripple+.21*capillary))*(.44+.13*wave*detail);
      diffuseColor.rgb*=1.+detail*(wave*.13+capillary*.12);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.78,.79),froth);
      diffuseColor.rgb*=.47+.53*(1.-smoothstep(34.,37.5,circle));`)
  }
  const basin=new T.Mesh(new T.CircleGeometry(37.46,112),water)
  basin.position.set(east,base+.24,south);basin.rotation.set(-Math.PI/2,angle,0,'YXZ')
  land.group(east,south).add(basin)
}

function medalsPlaza(scene,land,block,settings){
  const {east,south,base,angle}=land.site,cosine=Math.cos(angle),sine=Math.sin(angle)
  const positions=[],indices=[],colors=[],tint=new T.Color(),steps=settings.quality>0.8?112:64
  function surface(rings,count=steps){
    for(let row=1;row<rings.length;row++){
      const origin=positions.length/3
      for(let index=0;index<count;index++){
        const phase=2*Math.PI*index/count
        tint.setHex(rings[row][4])
        if(row===1&&index%8===0)tint.multiplyScalar(0.94)
        for(let edge=row-1;edge<=row;edge++){
          const [up,radius,length,shift]=rings[edge]
          const across=shift+Math.cos(phase)*radius,depth=Math.sin(phase)*length
          positions.push(east+across*cosine+depth*sine,base+up,south+depth*cosine-across*sine)
          colors.push(tint.r,tint.g,tint.b)
        }
        const current=origin+index*2,next=origin+(index+1)%count*2
        indices.push(current,current+1,next,current+1,next+1,next)
      }
    }
  }
  surface([[-6,121,121,0],[0,118,118,0,0xb8ac96],[0,98,98,0,0xd4d1bf],[0.02,96,96,0,0xb6b3a9],
    [0.02,72,72,0,0xe0d8c7],[0.05,71,71,0,0xb5b1a5],[0.05,45,45,0,0xc6c5b9],
    [0.48,39,39,0,0xe5e6db],[0.48,37.5,37.5,0,0xf0f0e6],[0.22,37.5,37.5,0,0x70888b],[0.22,0,0,0,0x548ea2]])
  plazaFountain(scene,land,settings)
  const neck=[[-0.35,8.9,19.6,-26],[1.2,8.5,18.7,-26,0xc7cbc9]]
  for(let step=1;step<=28;step++){
    const fraction=step/28,flare=(1-fraction)**3
    const shift=-26+8*Math.sin(fraction*Math.PI)-10*fraction**3
    neck.push([1.2+44*fraction,2.74+5.76*flare,2.9+15.8*flare,shift,0xf1f2e9])
  }
  neck.push([46.5,3.45,3.9,-37.5,0xd1d5d5],[47.78,4.59,5.12,-39,0xe7ece8],
    [48.13,4.57,5.09,-39,0xa4aeb0],[48.17,3.72,4.2,-39,0xe2e5e2],[47.15,0,0,-39,0x4c5d65])
  surface(neck,32)
  const plaza=new T.BufferGeometry()
  plaza.setAttribute('position',new T.Float32BufferAttribute(positions,3));plaza.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  plaza.setIndex(indices);plaza.computeVertexNormals()
  scene.add(new T.Mesh(plaza,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:0.52,metalness:0.09})))
  const wings=[],wingIndices=[]
  for(const sign of [-1,1])for(let section=0;section<=42;section++){
    const ratio=section/42,phase=ratio*2.28
    const rise=1.18+17.2*(1-ratio)**4+2.6*Math.sin(phase*1.39)
    const across=-35.5*Math.cos(phase),depth=sign*44*Math.sin(phase)
    const first=wings.length/3
    for(const [offset,up] of [[-2.75,0.21],[-1.2,rise*0.89],[0,rise],[2.36,rise*0.71],[3.37,0.18]]){
      const lateral=across-offset*Math.cos(phase),forward=depth+sign*offset*Math.sin(phase)
      wings.push(east+lateral*cosine+forward*sine,base+up,south+forward*cosine-lateral*sine)
    }
    if(section)for(let edge=first;edge<first+4;edge++)wingIndices.push(edge-5,edge-4,edge,edge-4,edge+1,edge)
  }
  const rim=new T.BufferGeometry()
  rim.setAttribute('position',new T.Float32BufferAttribute(wings,3));rim.setIndex(wingIndices);rim.computeVertexNormals()
  scene.add(new T.Mesh(rim,new T.MeshStandardMaterial({color:0xe3e8e8,side:T.DoubleSide,roughness:0.42,metalness:0.13})))
  for(let index=0;index<32;index++){
    const phase=2*Math.PI*index/32,across=east+104*Math.sin(phase),depth=south+104*Math.cos(phase)
    block(across,base+4.55,depth,0.21,9.1,0.21,0x878d8e,phase)
    block(across,base+9.06,depth,1.61,0.24,0.46,0xe9e7de,phase)
  }
}

function iceDome(scene,land,block,settings){
  const {east,south,angle,base}=land.site.arena,cosine=Math.cos(angle),sine=Math.sin(angle)
  const positions=[],colors=[],indices=[],tint=new T.Color()
  const segments=settings.quality>0.8?96:56,rows=settings.quality>0.8?19:12
  const shell=[[-8,1.09,0,0x777572],[0,1.09,0,0xb5ada1],[0.2,0.91,0,0xd3cfc7],
    [5.1,0.93,0,0x486074],[5.6,0.94,0,0xc7cccd],[12.8,0.94,0,0x5e788b],[13.1,1,0,0x929da5]]
  for(let row=1;row<=rows;row++){
    const phase=row*Math.PI/(rows*2)
    shell.push([13.1+26.3*Math.sin(phase),Math.cos(phase),Math.sin(phase)*13,0xd1d7db])
  }
  for(let row=1;row<shell.length;row++){
    const origin=positions.length/3
    for(let station=0;station<segments;station++){
      const phase=station*Math.PI*2/segments
      tint.setHex(shell[row][3])
      if(row>6)tint.multiplyScalar(0.93+0.035*Math.cos(phase*12+row*0.42)+(row%2)*0.06)
      for(const [height,radius,shift] of [shell[row-1],shell[row]]){
        const across=Math.cos(phase)*71*radius,depth=shift+Math.sin(phase)*86*radius
        positions.push(east+across*cosine+depth*sine,base+height,south+depth*cosine-across*sine)
        colors.push(tint.r,tint.g,tint.b)
      }
      const current=origin+station*2,next=origin+(station+1)%segments*2
      indices.push(current,current+1,next,current+1,next+1,next)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  scene.add(new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:0.33,metalness:0.36,side:T.DoubleSide})))
  for(let frame=0;frame<segments;frame++){
    const phase=frame*Math.PI*2/segments,across=Math.cos(phase)*66.8,depth=Math.sin(phase)*80.93
    block(east+across*cosine+depth*sine,base+6.53,south+depth*cosine-across*sine,0.31,13.08,0.35,0xb9bebb,angle+phase)
  }
}

function fishtStadium(land,block,settings){
  const {east,south,base,angle}=land.site.stadium,cosine=Math.cos(angle),sine=Math.sin(angle)
  const positions=[],colors=[],indices=[],tint=new T.Color(),detailed=settings.quality>.8
  const point=(across,up,along)=>[east+across*cosine+along*sine,base+up,south+along*cosine-across*sine]
  function surface(rows,columns,profile){
    for(let row=0;row<=rows;row++)for(let column=0;column<=columns;column++){
      const [across,up,along,tone,shade]=profile(row,column)
      const index=positions.length/3,prev=index-columns-1
      positions.push(...point(across,up,along))
      tint.setHex(tone).multiplyScalar(shade)
      colors.push(tint.r,tint.g,tint.b)
      if(row&&column)indices.push(prev-1,prev,index,index,index-1,prev-1)
    }
  }
  const segments=detailed?128:72
  const bowl=[[-5,1,0x7c8180],[.3,1.04,0xc4c8bd],[.6,.94,0xa3a49e],[6,.94,0x425564],
    [6.6,.96,0xb4b9bc],[7,.94,0xeaeae3],[15,.93,0x577182],[15.3,.97,0xc4cace],
    [18,.97,0xe4e4de],[19,.86,0x314656],[27,.83,0x436c8c],[28,.81,0x9cb5bd],
    [14,.63,0x246397],[12,.6,0xe5e1c9],[1,.43,0x3a739e],[0,.43,0x8caf65],[0,0,0x739049]]
  surface(bowl.length-1,segments,(row,column)=>{
    const phase=column*Math.PI*2/segments,[up,size,tone]=bowl[row]
    const across=Math.cos(phase),along=Math.sin(phase)
    const rim=row>8&&row<12?Math.abs(across)**2*5.9:0
    return [across*119*size,up+rim,along*137*size,tone,.89+.1*Math.cos(phase*32)]
  })
  for(const side of [-1,1]){
    const ribs=detailed?112:56,bands=detailed?26:16
    surface(bands,ribs,(row,column)=>{
      const ratio=row/bands,along=(column/ribs*2-1),profile=Math.sqrt(1-.96*along*along)
      const across=side*profile*(119-71*ratio)
      const arch=Math.sin(ratio*1.91)**.58
      const height=17.6+profile*(6.3+36.4*arch)+.46*(column%2)
      const shade=(column%2?.97:.81)*(1-.26*(row===0||row===bands))
      return [across,height,along*134,0xe9eff5,shade]
    })
    for(let station=-6;station<=6;station++){
      const across=station*6.34,depth=side*(108-.007*across*across)
      block(...point(across,21.4,depth),5.98,12.2,4.8,0x36526b,angle)
      block(...point(across,27.7,depth),6.41,.72,5.18,0xe4e7e2,angle)
    }
  }
  for(let column=0;column<segments;column++){
    const phase=column*Math.PI*2/segments,across=Math.cos(phase),along=Math.sin(phase)
    const up=18.5+5.3*across**2
    block(...point(across*112,up*.5,along*129),.94,up,1.04,0xd5d7d7,angle-phase)
    if(detailed&&column%4===1)block(...point(across*115,5.5,along*133),2.68,7.73,2.74,0xb0b5b0,angle-phase)
  }
  const shell=new T.BufferGeometry()
  shell.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shell.setIndex(indices);shell.computeVertexNormals()
  const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.12,side:T.DoubleSide})
  land.group(east,south).add(new T.Mesh(shell,finish))
}

function rowingBasin(land,block,settings){
  const start=-372,end=1628,angle=-Math.atan(.066)
  const level=land.shoreline
  for(const side of [-1,1])for(let depth=start-73;depth<end+94;depth+=36){
    const edge=rowingAxis(depth)+side*60.9
    const bottom=Math.min(land.footing(edge,depth,5,36,angle),level-.9)
    block(edge,(level+.33+bottom)/2,depth,3.7,level+.33-bottom,36.13,0x697677,angle)
    block(edge,level+.41,depth,4.05,.17,36.12,0xbfc2b6,angle)
    if(depth+73===start||depth>end+55)continue
    if(settings.quality>.8){
      block(edge+side*1.75,level+.76,depth,.24,.58,36.12,0x88918a,angle)
      block(edge-side*1.85,level+.2,depth,.16,.34,36.12,0x39474c,angle)
    }
  }
  for(let depth=start;depth<=end;depth+=250){
    const east=rowingAxis(depth)
    for(const side of [-1,1]){
      const edge=east+side*54
      if(land.waterAt(edge,depth)<.58)continue
      block(edge,level+.24,depth,2.7,.48,4.1,0xe9e9dc,angle)
      block(edge,level+1.8,depth,.15,2.8,.15,0x465261,angle)
      block(edge,level+3.08,depth,1.52,.89,.13,(depth-start)%500===0?0xc24a35:0xf0db84,angle)
    }
  }
  for(let depth=start;depth<=end;depth+=settings.quality>.8?25:50){
    for(let edge=-42;edge<=42;edge+=14){
      const across=rowingAxis(depth)+edge
      if(land.waterAt(across,depth)<.69||land.groundAt(across,depth)>level-.25)continue
      const finish=depth-start<100||end-depth<100
      block(across,level+.044,depth,.34,.24,.34,finish?0xd64e32:0xe6ce56,angle)
    }
  }
  for(const depth of [start-6,end+6]){
    const across=rowingAxis(depth)
    block(across,level+.28,depth,98,.68,2.44,0xb6b9b0,angle)
    for(let lane=-35;lane<=35;lane+=14){
      const center=depth+lane*.066
      block(across+lane,level+.52,center+(depth<start?3:-3),1.61,.23,6.45,0xe8e9dc,angle)
    }
  }
  for(let section=0;section<6;section++){
    const across=rowingAxis(end)-72,along=end-5-section*22.7
    const middle=across+(end-along)*.066
    const floor=Math.max(level+1,land.groundAt(middle,along)+.17)
    const bottom=land.footing(middle,along,14,21.9,angle)
    block(middle,(bottom+floor)*.5,along,14,floor-bottom,21.9,0xa5a59a,angle)
    for(let tier=0;tier<9;tier++){
      const offset=5.7-tier*1.36,rise=(tier+1)*.56,depth=along+offset*.066
      block(middle+offset,floor+rise/2,depth,1.37,rise,21.9,0xb5b5a9,angle)
      if(settings.quality>.8)for(const sign of [-1,1]){
        block(middle+offset-sign*.36,floor+rise+.16,depth+sign*5.47,.69,.32,9.16,section%3===1?0x657d8b:0x496477,angle)
      }
    }
    for(const side of [-1,1]){
      block(middle-5.87-side*.63,floor+5.73,along+side*9.35,.39,11.46,.38,0x7c8581,angle)
    }
    block(middle-1.67,floor+11.37,along,12.8,.43,22.46,0xdde2db,angle)
  }
  const tower=rowingAxis(end)-73,top=level+18.4
  const foot=land.footing(tower,end+17,10.7,10.7,angle)
  block(tower,(foot+top)*.5,end+17,7.96,top-foot,8.51,0xb4b5a8,angle)
  block(tower,top-2.17,end+17,10.3,4.37,10.3,0x355468,angle)
  for(const offset of [0,-4.48])block(tower,top+offset,end+17,11.1,.4,11.1,0xe9e9de,angle)
  for(let mullion=-2;mullion<=2;mullion++)block(tower+5.18-mullion*.136,top-2.21,end+17.34+mullion*2.05,.12,4.32,.13,0xd9dfd6,angle)
}

function expoPavilions(scene,land,block,settings){
  const {east,south,angle}=land.site,cosine=Math.cos(angle),sine=Math.sin(angle)
  const base=land.groundAt(east,south)+1.2
  function slab(across,up,depth,width,height,length,color,finish='solid'){
    block(east+across*cosine+depth*sine,base+up,south+depth*cosine-across*sine,width,height,length,color,angle,finish)
  }
  const foundation=base-land.footing(east,south,86,126,angle)
  slab(0,-foundation/2,0,86,foundation,126,0xa7a195,'stone')
  const positions=[],colors=[],indices=[],shade=new T.Color()
  const slices=settings.quality>0.8?96:48
  function band(bottom,top,lower,upper,tone){
    const first=positions.length/3
    shade.setHex(tone)
    for(let segment=0;segment<slices;segment++){
      const phase=2*Math.PI*segment/slices
      const corner=Math.abs(Math.cos(phase))**3.4+Math.abs(Math.sin(phase))**3.4
      const shape=corner**(-1/3.4)
      for(const [height,radius] of [[bottom,lower],[top,upper]]){
        const across=Math.sin(phase)*shape*radius,depth=0.89*Math.cos(phase)*shape*radius
        positions.push(east+across*cosine+depth*sine,base+height,south+depth*cosine-across*sine)
        colors.push(shade.r,shade.g,shade.b)
      }
      const current=first+segment*2,next=first+(segment+1)%slices*2
      indices.push(current,next,current+1,current+1,next,next+1)
    }
  }
  band(0,5.2,24,26,0x526572)
  for(let floor=0;floor<6;floor++){
    const up=5.2+floor*4.88,radius=26+floor*1.63
    band(up,up+3.4,radius,radius+0.55,0x3b596d)
    band(up+3.4,up+3.96,radius+0.55,radius+2.85,0xb4b9bd)
    band(up+3.96,up+4.88,radius+2.85,radius+2.85,0xf5f4ed)
    band(up+4.88,up+4.88,radius+2.85,radius+1.63,0xd1d7d8)
    if(settings.quality>0.8)for(let post=0;post<32;post++){
      const phase=post*Math.PI/16
      const reach=(radius+0.56)*(Math.abs(Math.cos(phase))**3.4+Math.abs(Math.sin(phase))**3.4)**(-1/3.4)
      slab(reach*Math.sin(phase),up+1.71,0.89*reach*Math.cos(phase),0.35,3.51,0.35,0xcdd3ce)
    }
  }
  band(34.48,34.48,35.82,0,0xc6cacb)
  slab(0,36.28,0,37,3.6,32,0xeae8df)
  slab(0,38.15,0,37.6,0.5,32.6,0x909698)
  for(const side of [-1,1]){
    slab(side*17,16.72,-34.1,3.1,33.44,7.16,0xdbdbd3)
    slab(side*17,34.11,-34.1,3.7,1.34,7.7,0xf9f5ea)
    slab(side*17,13.69,-44.6,4.7,4.86,16.2,0x37536a)
    slab(side*17,16.22,-44.6,5.1,0.47,16.6,0xe3e5df)
  }
  for(let floor=0;floor<4;floor++){
    const span=45+floor*2.36
    slab(0,2.2+floor*4.42,-69,span,4.49,34+floor*1.35,0x385565)
    slab(0,4.39+floor*4.42,-69,span+0.64,0.44,34.66+floor*1.35,0xbbc2c1)
  }
  slab(0,-3.5,-69,46,7.06,35,0x969686)
  slab(-17,5.5,49,43,11,28,0xb5c4ce,'glass')
  slab(-17,11.2,49,44,0.5,29,0xf5f1e5)
  slab(-17,7.4,33,8,4.3,16,0x496877)
  const shell=new T.BufferGeometry()
  shell.setAttribute('position',new T.Float32BufferAttribute(positions,3));shell.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shell.setIndex(indices);shell.computeVertexNormals()
  scene.add(new T.Mesh(shell,new T.MeshStandardMaterial({vertexColors:true,roughness:0.39,metalness:0.21,side:T.DoubleSide})))
}

let leaves
function rainTree(){
  if(leaves)return leaves
  const random=generator(885123)
  leaves=texture(512,320,ctx=>{
    for(let crown=0;crown<22;crown++){
      const angle=random()*Math.PI*2,radius=Math.sqrt(random())
      const across=256+Math.sin(angle)*radius*173,depth=163+Math.cos(angle)*radius*89
      ctx.lineWidth=3+random()*4;ctx.strokeStyle='#544f3f'
      ctx.beginPath();ctx.moveTo(256,320);ctx.quadraticCurveTo(245+random()*21,depth+0.28*(320-depth),across,depth);ctx.stroke()
      for(let tuft=0;tuft<340;tuft++){
        const phase=random()*Math.PI*2,distance=Math.sqrt(random())
        const horizontal=across+Math.sin(phase)*distance*72,vertical=depth+Math.cos(phase)*distance*49
        const light=Math.round(18+(300-vertical)*0.062+random()*10)
        ctx.fillStyle=`hsl(${96+random()*24},${20+random()*16}%,${light}%)`
        ctx.beginPath();ctx.ellipse(horizontal,vertical,2.9+random()*7.1,2.4+random()*4.5,random()-0.5,0,Math.PI*2);ctx.fill()
      }
    }
    const shadow=ctx.createLinearGradient(0,0,0,320)
    shadow.addColorStop(0,'#28423700');shadow.addColorStop(0.65,'#12271f66');shadow.addColorStop(1,'#15251ece')
    ctx.globalCompositeOperation='source-atop';ctx.fillStyle=shadow;ctx.fillRect(0,0,512,320)
  })
  return leaves
}

let visitors
function deckCrowd(scene,rows){
  if(!rows.length)return
  visitors??=spectators(895196)
  const paint=new T.MeshBasicMaterial({map:visitors,alphaTest:.42,side:T.DoubleSide})
  const timer={value:0},update=scene.userData.update
  scene.userData.update=sim=>{update?.(sim);timer.value=sim.clock??0}
  paint.onBeforeCompile=shader=>{
    shader.uniforms.clubTime=timer
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float clubTime;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      float rowSeed=dot(instanceMatrix[3].xz,vec2(.5387,.7133));
      float count=max(1.,floor(length(instanceMatrix[0].xyz)*1.51+.5));
      vMapUv.x=(floor(fract(rowSeed)*20.)+uv.x*count)/20.;
      float wave=sin(clubTime*3.8+rowSeed+uv.x*count*2.6);
      transformed.y+=wave*uv.y*.028;`)
  }
  const people=new T.InstancedMesh(new T.PlaneGeometry(1,1,12,1),paint,rows.length)
  const matrix=new T.Object3D(),tone=new T.Color()
  rows.forEach(([east,up,south,length,yaw,brightness],index)=>{
    matrix.position.set(east,up+.934,south);matrix.rotation.y=yaw
    matrix.scale.set(length,1.88,1);matrix.updateMatrix()
    people.setMatrixAt(index,matrix.matrix);people.setColorAt(index,tone.setScalar(brightness))
  })
  scene.add(people)
}

function miamiPool(scene,center,angle){
  const water=new T.MeshStandardMaterial({color:0x41b9c9,roughness:.21,metalness:.18})
  const timer={value:0},update=scene.userData.update
  scene.userData.update=sim=>{update?.(sim);timer.value=sim.clock??0}
  water.customProgramCacheKey=()=>'miami-pool'
  water.onBeforeCompile=shader=>{
    shader.uniforms.poolTime=timer
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 poolPoint;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      poolPoint=position.xy;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float poolTime;
      varying vec2 poolPoint;`).replace('#include <color_fragment>',`#include <color_fragment>
      float ripple=sin(dot(poolPoint,vec2(2.78,4.67))+poolTime*1.36);
      float crossWave=cos(dot(poolPoint,vec2(-3.75,5.12))-poolTime*1.13+ripple*.67);
      float glow=1.-smoothstep(.02,.21,abs(ripple+crossWave*.76));
      float edge=min(4.445-abs(poolPoint.x),2.395-abs(poolPoint.y));
      diffuseColor.rgb*=.56+.44*smoothstep(0.,.46,edge);
      diffuseColor.rgb+=vec3(.042,.15,.15)*glow;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*vec3(ripple,0.,crossWave)*.041);`)
  }
  const pool=new T.Mesh(new T.PlaneGeometry(8.89,4.79),water)
  pool.position.set(...center);pool.rotation.set(-Math.PI/2,angle,0,'YXZ');scene.add(pool)
}

function miamiClub(scene,land,block,settings){
  const east=922,south=-586,level=-.49,angle=.43
  const cosine=Math.cos(angle),sine=Math.sin(angle),length=264*.3048,width=96*.3048,height=50*.3048
  const stone=0xbfb8a5,white=0xf2eee7,navy=0x253648,wood=0xc39364,glass=0x33596a
  const detailed=settings.quality>.8,steps=detailed?80:36,positions=[],colors=[],indices=[],tone=new T.Color()
  const guests=[],random=generator(421457)
  const point=(across,up,along)=>[east+across*cosine+along*sine,level+up,south+along*cosine-across*sine]
  const part=(across,up,along,span,rise,depth,tint,yaw=0)=>block(...point(across,up,along),span,rise,depth,tint,angle+yaw)
  const foot=land.footing(east,south,67,99,angle)
  part(0,(foot-level-.079)*.5,0,67,level-foot-.079,99,stone)
  part(0,-.045,0,66.5,.09,98.5,0x429a9f)
  for(const side of [-1,1])part(side*29,.02,0,8.74,.13,98.5,0xc7a77f)
  for(const along of [-45,45])part(0,.035,along,50,.18,8.6,0xcaa983)
  function section(fraction,span,depth,offset){
    const phase=fraction*2*Math.PI
    const side=Math.sin(phase),forward=Math.cos(phase)
    const shape=Math.sign(side)*Math.abs(side)**.52*(1-.26*Math.max(0,forward)**3)
    return [span*.5*shape,offset+depth*.5*Math.sign(forward)*Math.abs(forward)**.69]
  }
  function course(lower,upper,tint,cap){
    tone.setHex(tint)
    for(let segment=0;segment<=steps;segment++){
      const start=positions.length/3
      for(const [up,span,depth,offset] of [lower,upper]){
        const [across,along]=section(segment/steps,span,depth,offset)
        positions.push(...point(across,up,along));colors.push(tone.r,tone.g,tone.b)
      }
      if(segment)indices.push(start-2,start,start-1,start-1,start,start+1)
    }
    if(!cap)return
    tone.setHex(cap)
    const center=positions.length/3
    positions.push(...point(0,upper[0],upper[3]));colors.push(tone.r,tone.g,tone.b)
    for(let segment=0;segment<steps;segment++){
      const [across,along]=section(segment/steps,upper[1],upper[2],upper[3])
      positions.push(...point(across,upper[0],along));colors.push(tone.r,tone.g,tone.b)
      indices.push(center,center+segment+1,center+1+(segment+1)%steps)
    }
  }
  const decks=[[.52,width,length,0],[3.94,26.8,65,-3],[7.39,24.6,55,-6],[10.76,22.7,47,-8],[13.97,15,27,-9]]
  course([0,width-1,length-1,0],decks[0],navy,wood)
  for(let index=1;index<decks.length;index++){
    const [up,beam,depth,offset]=decks[index],bottom=decks[index-1][0]
    const inset=beam-5.5,cabinDepth=depth-6
    course([bottom,inset,cabinDepth,offset],[up-.45,inset-1,cabinDepth-1,offset],glass)
    course([up-.64,beam-.22,depth-.52,offset],[up-.4,beam,depth,offset],navy)
    course([up-.4,beam,depth,offset],decks[index],white,wood)
    const supportCount=detailed?26:14
    for(let post=0;post<supportCount;post++){
      const [across,along]=section(post/supportCount,beam-1.6,depth-1.81,offset)
      part(across,(up+bottom-.51)*.5,along,.18,up-bottom-.51,.18,white)
    }
    if(detailed)for(let post=0;post<36;post++){
      const [across,along]=section(post/36,inset-.14,cabinDepth-.14,offset)
      part(across,(up+bottom-.52)*.5,along,.14,up-bottom-.52,.14,navy)
    }
  }
  for(const [up,beam,depth,offset] of decks){
    for(let cluster=0;cluster<16;cluster++){
      if(random()<(settings.wet?.46:.27)||up===decks[0][0]&&cluster%8===0)continue
      const [across,along]=section(cluster/16,beam-2.25,depth-2.73,offset)
      const [nextEast,nextSouth]=section((cluster+1)/16,beam-2.25,depth-2.73,offset)
      if(up===decks[0][0]&&Math.min(along,nextSouth)<2.3&&Math.max(along,nextSouth)>-2.3)continue
      const span=Math.hypot(nextEast-across,nextSouth-along)
      const yaw=angle+Math.atan2(along-nextSouth,nextEast-across)
      guests.push([...point((across+nextEast)*.5,up,(along+nextSouth)*.5),span*(.56+.33*random()),yaw,.68+.34*random()])
    }
    const count=detailed?64:32
    for(let index=0;index<count;index++){
      const [across,along]=section(index/count,beam-.58,depth-.68,offset)
      const [nextEast,nextSouth]=section((index+1)/count,beam-.58,depth-.68,offset)
      if(up===decks[0][0]&&Math.min(along,nextSouth)<2.1&&Math.max(along,nextSouth)>-2.1)continue
      const run=nextSouth-along,shift=nextEast-across
      part(across,up+.53,along,.079,1.05,.079,0x858e8e)
      part((across+nextEast)/2,up+1.05,(along+nextSouth)/2,.107,.119,Math.hypot(shift,run)+.05,white,Math.atan2(shift,run))
    }
  }
  part(0,.68,32.41,9.26,.32,5.17,white)
  if(detailed)miamiPool(scene,point(0,.866,32.41),angle)
  else part(0,.845,32.41,8.89,.055,4.79,0x33a8b5)
  part(0,height-.17,-9,6.3,.34,4.33,white)
  part(0,height-.74,-9,5.8,.87,3.98,navy)
  for(const side of [-1,1]){
    if(detailed){
      for(const along of [30.99,32.44,33.89]){
        part(side*6.16,.72,along,2.27,.37,.93,white)
        part(side*6.89,.97,along,.74,.18,.92,0x2b6170)
      }
    }
    part(side*23.76,.376,0,19.74,.284,3.64,wood)
    for(const sign of [-1,1]){
      part(side*23.76,1.53,sign*1.78,19.74,.112,.11,white)
      for(let post=0;post<=8;post++)part(side*(14.12+post*2.41),1.05,sign*1.78,.09,1.06,.09,white)
    }
    for(let cabana=side===1?0:1;cabana<6;cabana++){
      if(cabana===3)continue
      const along=(cabana-3)*9.57
      part(side*20,.28,along,9.82,.49,9.28,wood)
      part(side*20,3.46,along,8.54,.28,8.93,cabana%2?white:0xe8d7ba)
      guests.push([...point(side*23.49,.52,along),6.32,angle+side*Math.PI/2,.67])
      for(const edge of [-1,1])for(const end of [-1,1])part(side*20+edge*3.84,1.89,along+end*4,.13,3.08,.13,white)
      if(detailed)for(const offset of [-2.44,0,2.44]){
        part(side*21,.91,along+offset,2.63,.75,.98,0xe7e2d7)
        part(side*20.11,1.41,along+offset,.71,.39,1,0x3a7e94)
      }
    }
  }
  const hull=new T.BufferGeometry()
  hull.setAttribute('position',new T.Float32BufferAttribute(positions,3));hull.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  hull.setIndex(indices);hull.computeVertexNormals()
  const finish=new T.MeshStandardMaterial({roughness:.43,metalness:.15,vertexColors:true,side:T.DoubleSide})
  if(detailed){
    finish.customProgramCacheKey=()=>'miami-planking'
    finish.onBeforeCompile=shader=>{
      shader.uniforms.deckFrame={value:new T.Vector4(east,south,cosine,sine)}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        uniform vec4 deckFrame;
        varying vec3 plank;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 deckOffset=position.xz-deckFrame.xy;
        plank=vec3(dot(deckOffset,vec2(deckFrame.z,-deckFrame.w)),dot(deckOffset,deckFrame.wz),abs(normal.y));`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 plank;`).replace('#include <color_fragment>',`#include <color_fragment>
        vec2 board=plank.xy/vec2(.19,3.1);
        vec2 pixel=fwidth(board);
        float grain=fract(floor(board.x)*.3783);
        board.y+=grain;
        vec2 seam=min(fract(board),1.-fract(board));
        vec2 gap=(1.-smoothstep(vec2(.007,.001),vec2(.024,.005)+pixel*.37,seam))*(1.-smoothstep(vec2(.21),vec2(.62),pixel));
        float joint=max(gap.x,gap.y);
        float saw=(grain-.5)*.12*(1.-smoothstep(.12,.57,pixel.x));
        diffuseColor.rgb*=1.+(saw-joint*.42)*smoothstep(.94,.995,plank.z);`)
    }
  }
  const deck=new T.Mesh(hull,finish)
  deck.receiveShadow=true;scene.add(deck)
  deckCrowd(scene,guests)
}

function jiadingLodges(scene,land,block,settings){
  const positions=[],colors=[],indices=[],tone=new T.Color(),floor=.13
  const bottom=land.shoreline-1.15
  const accents=[0xb04636,0x366177,0xc99037,0x3a6863,0x565765]
  function walkway(east,south,width,depth){
    block(east,floor-.29,south,width,.58,depth,0xcac7bb)
    const horizontal=width>depth,span=horizontal?width:depth
    for(const side of [-1,1]){
      const across=horizontal?0:side*(width/2-.16),along=horizontal?side*(depth/2-.16):0
      const openings=horizontal?jiadingPlots.filter(plot=>plot.side===side).map(plot=>plot.east):[]
      if(horizontal&&side<0)openings.push(-215,195)
      openings.sort((first,second)=>first-second)
      if(horizontal){
        let left=east-width/2
        for(const center of [...openings,east+width/2+2.22]){
          const right=center-2.22
          if(right>left)block((right+left)/2,floor+.98,south+along,right-left,.13,.09,0x565c5b)
          left=center+2.22
        }
      }else block(east+across,floor+.98,south,.09,.13,depth,0x565c5b)
      for(let station=2;station<span;station+=5.5){
        const coordinate=station-span/2
        const anchor=east+across+(horizontal?coordinate:0),reach=south+along+(horizontal?0:coordinate)
        if(openings.some(center=>Math.abs(center-anchor)<2.2))continue
        block(anchor,floor+.53,reach,.094,1.06,.094,0x8e9189)
        if(station%11===2)block(anchor,(floor+bottom)/2,reach,.49,floor-bottom,.49,0x99978a)
      }
    }
  }
  function eaves(east,south,up,extent){
    const steps=settings.quality>.8?20:10,rows=6
    for(let row=0;row<=rows;row++){
      const slope=row/rows
      const halfWidth=extent-9*slope,halfDepth=13.7-13.45*slope
      for(let edge=0;edge<4;edge++)for(let step=0;step<=steps;step++){
        const unit=step/steps*2-1,across=[unit,1,-unit,-1][edge],along=[-1,unit,1,-unit][edge]
        const tip=(across*along)**4*(1-slope)**2
        const rise=slope*(1.12+2.43*slope)+1.31*tip
        const site=positions.length/3
        positions.push(east+across*halfWidth,up+rise,south+along*halfDepth)
        tone.setHex(row?0x526168:0x869397).multiplyScalar(.84+.14*Math.cos(step*Math.PI))
        colors.push(tone.r,tone.g,tone.b)
        if(row&&step){
          const previous=site-4*(steps+1)
          indices.push(previous-1,site-1,previous,previous,site-1,site)
        }
      }
    }
    block(east,up+3.59,south,2*extent-17.2,.39,.73,0x728891)
  }
  const axis=jiadingAxis
  walkway(-10,axis,418,5.36)
  for(const east of [-215,195]){
    walkway(east,95.72,4.3,83.5)
    const foot=land.footing(east,51,8,8,0)
    block(east,(foot+floor)*.5,51,8,floor-foot,8,0xb5b3a7)
  }
  for(const {east,south,width,wing,side} of jiadingPlots){
    const accent=accents[(wing+(side+1))%5]
    const bridge=Math.abs(south-axis)-15.33
    walkway(east,axis+side*(2.68+bridge*.5),4.13,bridge)
    block(east,floor-.58,south,width+5,1.16,25.3,0xcfcbbf)
    for(const along of [-9.82,9.82])for(let post=-2;post<=2;post++){
      const across=east+post*(width/4-.32)
      block(across,(bottom+floor)*.5,south+along,.94,floor-bottom,.94,0x8b8b7e)
    }
    for(let level=0;level<2;level++){
      const base=floor+level*4.68,span=width-level*3,depth=18.7-level*1.85
      block(east,base+2.32,south,span,4.65,depth,0x426475)
      block(east,base+4.43,south,span+3.5,.49,depth+3.2,0xebebe3)
      for(const frontage of [-1,1]){
        const along=south+frontage*(depth*.5+.15)
        block(east,base+3.74,along,span,.35,.37,accent)
        for(let post=-5;post<=5;post++){
          const across=east+post*span/10
          block(across,base+2.22,along,.21,4.39,.34,0xe0ded1)
          if(settings.quality>.8&&post<5)block(across+span/20,base+2.22,along,.083,4.36,.125,0x748285)
        }
      }
    }
    eaves(east,south,floor+9.34,width*.5+2.19)
  }
  const roof=new T.BufferGeometry()
  roof.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  roof.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  roof.setIndex(indices);roof.computeVertexNormals()
  scene.add(new T.Mesh(roof,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})))
}

function crescentHotel(land,block,settings){
  const {east,south,angle}=crescentSite,zone=land.group(east,south)
  const cosine=Math.cos(angle),sine=Math.sin(angle),detail=settings.quality>.8
  const point=(depth,up,span)=>[east+depth*cosine+span*sine,up,south+span*cosine-depth*sine]
  const part=(depth,up,span,width,height,length,tint,finish)=>block(...point(depth,up,span),width,height,length,tint,angle,finish)
  const base=land.shoreline+3.3
  for(const [level,height,width,length,tone] of [[-3.65,6.8,128,272,0x848078],[-.2,.4,125,269,0xe2d9c1],[.19,.38,116,257,0xbbaf94]]){
    const slab=new T.Mesh(new T.CylinderGeometry(.5,.5,height,detail?80:48),new T.MeshLambertMaterial({color:tone}))
    slab.position.set(east,base+level,south);slab.rotation.y=angle;slab.scale.set(width,1,length);zone.add(slab)
  }
  const width=139,center=east-128
  block(center,base-.87,south,width,1.65,13.4,0xb4ad9e)
  for(const side of [-1,1])block(center,base+.46,south+side*6.49,width,1.1,.29,0xe3ddce)
  for(let pier=-2;pier<=2;pier++)block(center+pier*23,base-3.65,south,2.1,5.47,10.77,0x978e7e)
  for(const sign of [-1,1]){
    part(0,base+8.45,sign*64,58,16.45,64,0x53788b,'glass')
    for(let level=1;level<=4;level++)part(0,base+4.1*level,sign*64,59,.49,65,0xd7d3c6)
    part(0,base+51,sign*68,43,102,29,0x698899,'glass')
    for(const edge of [-1,1])part(edge*21.48,base+51,sign*68,.58,102,1.46,0xdde4df)
  }
  const positions=[],colors=[],uv=[],faces=[],tone=new T.Color(),steps=detail?112:56
  const section=[[1,-.83],[.96,-1],[.09,-1],[0,-.87],[0,.87],[.09,1],[.96,1],[1,.83],[1,-.83]]
  for(let step=0;step<=steps;step++){
    const phase=step*Math.PI/steps,sweep=Math.cos(phase),rise=Math.sin(phase)
    for(const [index,[outer,side]] of section.entries()){
      const span=sweep*(45+44*outer),up=rise*(111+55*outer)
      const depth=side*(21.8+4.75*rise)
      const start=positions.length/3,first=start-section.length
      positions.push(...point(depth,base+up,span))
      uv.push((span+92)/26,up/74)
      tone.setHex(index===0||index===4||index===7||index===8?0xc8dce1:0x739fb7)
      colors.push(tone.r,tone.g,tone.b)
      if(index&&step)faces.push(first-1,first,start,start,start-1,first-1)
    }
  }
  const arch=new T.BufferGeometry()
  arch.setAttribute('position',new T.Float32BufferAttribute(positions,3));arch.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  arch.setAttribute('uv',new T.Float32BufferAttribute(uv,2));arch.setIndex(faces);arch.computeVertexNormals()
  zone.add(new T.Mesh(arch,curtainWall(detail)))
}

function clockTower(land,block,settings){
  const {east,south,base}=caspianTower
  const frame=0xd9d9d2,brace=0x9aa5a4,rim=0x535c60
  const pillar=new T.Object3D(),vertical=new T.Vector3(0,1,0),direction=new T.Vector3(),paint=new T.Color()
  const segments=[]
  function bar(start,end,size,tint){
    direction.subVectors(end,start)
    pillar.position.lerpVectors(start,end,.5)
    pillar.scale.set(size,direction.length()+size*.3,size)
    pillar.quaternion.setFromUnitVectors(vertical,direction.normalize())
    pillar.updateMatrix()
    segments.push([pillar.matrix.clone(),tint])
  }
  const ring=(level,width)=>Array.from({length:4},(_,index)=>new T.Vector3(east+(index===0||index===3?-width:width),base+level,south+(index<2?-width:width)))
  const tiers=[[0,6.7],[6,5.7],[12,4.8],[18,4.1],[24,3.5],[30,3.05],[36,2.72],[42,2.51],[48,2.35],[54,2.18],[60,2.03],[65,1.95],[69,.93],[73,.34]]
  let lower=ring(...tiers[0])
  for(const foot of lower)block(foot.x,base+.41,foot.z,2.55,.92,2.55,0xb3afa0)
  for(const [height,radius] of tiers.slice(1)){
    const upper=ring(height,radius)
    for(let corner=0;corner<4;corner++){
      const next=(corner+1)%4
      bar(lower[corner],upper[corner],.29+radius*.039,frame)
      bar(upper[corner],upper[next],.23,frame)
      bar(lower[corner],upper[next],.13,brace)
      if(settings.quality>.8)bar(lower[next],upper[corner],.13,brace)
    }
    lower=upper
  }
  for(const [height,width] of [[18,10.3],[36,7.62],[54,6.61],[60,8.25],[65,7.98]]){
    block(east,base+height,south,width,.39,width,frame)
    block(east,base+height-.26,south,width-.14,.17,width-.14,rim)
    const rails=ring(height+1.03,width*.49)
    for(let corner=0;corner<4;corner++){
      const start=rails[corner],end=rails[(corner+1)%4]
      bar(start,end,.106,rim)
      for(let index=0;index<6;index++){
        const top=start.clone().lerp(end,index/6)
        bar(top,top.clone().addScaledVector(vertical,-.93),.061,rim)
      }
    }
  }
  block(east,base+62.5,south,7.55,4.8,7.55,0x1d282e)
  block(east,base+74,south,.25,2,.25,0xc95345)
  const zone=land.group(east,south)
  const lattice=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),segments.length)
  segments.forEach(([matrix,tint],index)=>{lattice.setMatrixAt(index,matrix);lattice.setColorAt(index,paint.setHex(tint))})
  zone.add(lattice)
  const display=texture(256,128,context=>{
    context.fillStyle='#141f22';context.fillRect(0,0,256,128)
    context.fillStyle='#f4ae52';context.textAlign='center';context.textBaseline='middle'
    context.font='bold 91px monospace';context.fillText(settings.wet?'18°C':'26°C',128,68)
  })
  const screens=new T.InstancedMesh(new T.PlaneGeometry(7.23,3.67),new T.MeshBasicMaterial({map:display}),4)
  for(let index=0;index<4;index++){
    const angle=index*Math.PI/2
    pillar.rotation.set(0,angle,0);pillar.scale.setScalar(1)
    pillar.position.set(east+Math.sin(angle)*3.79,base+62.63,south+Math.cos(angle)*3.79)
    pillar.updateMatrix();screens.setMatrixAt(index,pillar.matrix)
  }
  zone.add(screens)
}

function bakuQuay(land,block,settings){
  const random=generator(948321),foliage=new Map(),matrix=new T.Object3D(),tone=new T.Color()
  for(let section=0;section<100;section++){
    const south=60+20*section,east=caspianEdge(south)
    const delta=caspianEdge(south+10)-caspianEdge(south-10),angle=Math.atan2(delta,20),span=Math.hypot(delta,20)+.14
    const base=.37+(section%2)*.012
    function part(offset,height,along,width,rise,length,tint,finish){
      block(east+offset*Math.cos(angle)+along*Math.sin(angle),base+height,south+along*Math.cos(angle)-offset*Math.sin(angle),width,rise,length,tint,angle,finish)
    }
    part(-9,-4.32,0,29,8.21,span,0x969084,'stone')
    part(-9,-.12,0,29.45,.24,span,section%5===0?0xcebfa7:0xd5cab4)
    part(5.39,.16,0,.59,.32,span,0xb6ab97)
    part(5.38,1.14,0,.105,.126,span,0x445252)
    for(let post=0;post<5;post++)part(5.38,.69,span*(post/5-.5),.12,1.01,.135,0x505d60)
    if(settings.quality>.8){
      part(5.38,.76,0,.065,.064,span,0x687370)
      part(5.38,.53,0,.065,.064,span,0x687370)
      part(-5,.012,0,.43,.024,span,0xbca882)
      part(-19,.012,0,.43,.024,span,0xbca882)
    }
    part(2.87,2.83,0,.144,5.66,.144,0x3d4846)
    part(2.87,5.75,0,.44,.49,.44,0xf4e4bd)
    part(2.87,6.04,0,.68,.12,.68,0x3d4846)
    if(Math.abs(south-caspianTower.south)<27)continue
    if(section%3===1){
      part(-3.1,.42,-5,.62,.13,3.11,0x976740)
      part(-3.39,.72,-5,.08,.53,3.11,0x94683d)
      for(const sign of [-1,1])part(-3.1,.21,-5+sign*1.22,.52,.41,.11,0x484f4c)
    }
    for(const offset of [-20,-8]){
      const depth=(offset===-20?-4:4)+random()*2
      const across=east+offset*Math.cos(angle)+depth*Math.sin(angle),along=south+depth*Math.cos(angle)-offset*Math.sin(angle)
      const up=5.44+random()*3.5,zone=land.group(across,along)
      part(offset,.17,depth,3.95,.34,4.37,0xb7af99)
      part(offset,.36,depth,3.56,.07,3.99,0x657343)
      part(offset,up/2,depth,.49,up,.53,0x62513f)
      if(!foliage.has(zone))foliage.set(zone,[])
      const rotation=random()*Math.PI
      for(let layer=0;layer<2;layer++){
        matrix.position.set(across,base+up+.15*layer,along)
        matrix.scale.set(9.1+random()*4.7,6.4+random()*4.4,1)
        matrix.rotation.y=rotation+layer*Math.PI/2
        matrix.updateMatrix()
        foliage.get(zone).push([matrix.matrix.clone(),tone.setHex(layer?0xe5e3ce:0xdbe1c0).multiplyScalar(.82+random()*.26).clone()])
      }
    }
  }
  const material=new T.MeshBasicMaterial({map:rainTree(),alphaTest:.39,side:T.DoubleSide}),geometry=new T.PlaneGeometry()
  for(const [zone,batch] of foliage){
    const trees=new T.InstancedMesh(geometry,material,batch.length)
    batch.forEach(([transform,tint],index)=>{trees.setMatrixAt(index,transform);trees.setColorAt(index,tint)})
    zone.add(trees)
  }
  clockTower(land,block,settings)
  crescentHotel(land,block,settings)
}

function flyerFootbridge(scene,anchor,settings,block){
  const east=anchor.x+anchor.rx*38,south=anchor.z+anchor.rz*38
  const center=anchor.y-.64
  if(settings.quality<=.8){
    block(east,center,south,13.4,.45,8.14,0xcac6b8,-anchor.yaw)
    return
  }
  const shape=new T.BoxGeometry(13.4,.45,8.14)
  const {position,uv,normal}=shape.attributes
  for(let index=0;index<position.count;index++){
    const across=normal.getX(index)?position.getZ(index):position.getX(index)
    const along=normal.getY(index)?position.getZ(index):position.getY(index)
    uv.setXY(index,across,along)
  }
  const material=new T.MeshStandardMaterial({color:0xcac6b8,bumpMap:quayAggregate(),bumpScale:.044,roughness:settings.wet?.38:.78})
  material.customProgramCacheKey=()=>'flyer-footbridge'
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 bridgePoint;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      bridgePoint=position;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 bridgePoint;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 deck=bridgePoint.xz;
      vec2 slabs=deck/vec2(.81,.54);
      vec2 span=max(fwidth(slabs),vec2(.0001));
      vec2 gap=abs(fract(slabs+.5)-.5);
      vec2 mortar=(1.-smoothstep(vec2(.004),vec2(.013)+span*.55,gap))*(1.-smoothstep(.06,.24,span));
      float drain=abs(abs(deck.y)-3.61);
      float grate=1.-smoothstep(.088,.096+fwidth(drain),drain);
      float slot=abs(fract(deck.x/.054)-.5);
      float slots=(1.-smoothstep(.16,.23,slot))*(1.-smoothstep(.012,.052,fwidth(deck.x)));
      float joint=min(abs(deck.x+5.52),abs(deck.x-2.01));
      float seal=1.-smoothstep(.025,.047+fwidth(deck.x),joint);
      float grain=texture2D(bumpMap,vBumpMapUv).r-.5;
      float rail=abs(abs(deck.y)-3.92);
      float foot=length(vec2(rail,abs(fract(deck.x/1.62+.5)-.5)*1.62));
      float panel=.08*(fract(dot(floor(slabs),vec2(.272,.641)))-.5);
      float facing=smoothstep(.216,.224,bridgePoint.y);
      float tone=1.+.48*grain+panel-.47*max(mortar.x,mortar.y);
      tone*=1.-.61*seal-.16*(1.-smoothstep(.06,.21,joint));
      tone*=1.-grate*(.48+.42*slots);
      tone*=1.-.53*(1.-smoothstep(.05,.23,foot));
      float edge=.67+.45*grain-.25*(1.-smoothstep(.02,.05,abs(bridgePoint.y-.11)));
      diffuseColor.rgb*=mix(edge,tone,facing);`)
  }
  const deck=new T.Mesh(shape,material)
  deck.name='flyer-footbridge';deck.receiveShadow=true
  deck.position.set(east,center,south);deck.rotation.y=-anchor.yaw
  scene.add(deck)
  for(const sign of [-1,1])for(let post=-4;post<=4;post++){
    const offset=post*1.62,along=sign*3.92
    const height=offset>2.1?anchor.y-.39:anchor.y-.405
    block(east+offset*anchor.rx-along*anchor.rz,height,south+offset*anchor.rz+along*anchor.rx,.191,.036,.195,0x485b63,-anchor.yaw)
  }
}

function flyerPromenade(scene,paving,anchor,settings,block){
  const {x:east,y:middle,z:south}=paving.position,level=middle+.14
  const interval=Math.PI/16,entry=Math.atan2(-anchor.rx,-anchor.rz)
  const lamps=[],markers=[]
  for(let index=0;index<32;index++){
    const phase=entry+(index+.5)*interval
    const across=east+Math.sin(phase)*50.6,depth=south+Math.cos(phase)*50.6
    if(settings.quality>.8){
      const batch=index%2?markers:lamps
      batch.push([across,level,depth,phase])
    }else{
      block(across,level+.45,depth,.77,.91,.76,0x647b69,phase)
      if(index%2)continue
      block(across,level+2.68,depth,.16,5.26,.16,0x728080,phase)
      block(across,level+5.41,depth,.66,.39,.67,0xdce1df,phase)
    }
  }
  if(!lamps.length)return
  const finish=quayLighting(settings),fine=settings.quality>=2
  const frame=0x456565,steel=0x8e9da0,seal=0x273b42,light=0xfffaeb
  const foot=[[-.02,.37,seal],[.064,.37,seal],[.099,.342,steel],[.11,.335,frame],[.695,.309,frame],
    [.735,.322,steel],[.752,.322,seal],[.766,.305,light],[.838,.305,light],[.849,.324,seal],[.887,.324,steel]]
  const tall=quayProfiles(),low=quayProfiles()
  low.turn([...foot,[.924,.259,frame],[.932,0,frame]],fine?20:12)
  tall.turn([...foot,[.919,.177,frame],[1.13,.098,steel],[5.074,.061,steel],[5.14,.161,frame],
    [5.193,.262,seal],[5.21,.273,steel],[5.232,.244,light],[5.469,.298,light],[5.483,.342,seal],
    [5.527,.342,frame],[5.615,.196,steel],[5.638,0,frame]],fine?20:12)
  const plain=tall.indices.length
  if(fine)for(let post=0;post<8;post++){
    const phase=post*Math.PI/4
    tall.turn([[5.194,.016,frame],[5.483,.016,frame]],6,Math.cos(phase)*.285,Math.sin(phase)*.285)
  }
  tall.place(scene,'flyer-promenade-lights',lamps,finish,walkwayLampRange(settings),plain)
  low.place(scene,'flyer-promenade-markers',markers,finish,fittingRange(settings))
  const material=paving.material
  material.bumpMap=quayAggregate();material.bumpScale=.034
  const {uv,position}=paving.geometry.attributes
  for(let index=0;index<uv.count;index++)uv.setXY(index,position.getX(index),position.getZ(index))
  material.customProgramCacheKey=()=>`flyer-promenade-${!!settings.wet}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.entryAngle={value:entry}
    shader.uniforms.lightReach={value:new T.Vector2(walkwayLampRange(settings),fittingRange(settings))}
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float entryAngle;
      uniform vec2 lightReach;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 site=vBumpMapUv;
      float radius=length(site);
      float station=(atan(site.x,site.y)-entryAngle)*(16./PI);
      vec2 tile=vec2(station*10.,(radius-50.6)/.62);
      vec2 span=max(fwidth(tile),vec2(.0001));
      tile.x+=.5*mod(floor(tile.y),2.);
      vec2 line=abs(fract(tile+.5)-.5);
      vec2 joint=(1.-smoothstep(vec2(.003),vec2(.013)+span*.64,line))*(1.-smoothstep(.05,.21,span));
      float shelf=smoothstep(19.,22.,radius);
      float stripe=1.-smoothstep(.089,.122+fwidth(radius),abs(radius-49.68));
      float grain=texture2D(bumpMap,site).r-.5;
      float tint=fract(dot(floor(tile),vec2(.3125,.663)))-.5;
      diffuseColor.rgb*=1.+grain*.53+shelf*(.126*tint-.43*max(joint.x,joint.y)-.35*stripe);
      float distanceToBase=length(vec2(radius-50.6,(fract(station)-.5)*9.935));
      float reach=mix(lightReach.x,lightReach.y,mod(floor(station),2.));
      float fade=1.-smoothstep(reach-32.,reach-4.,length(vViewPosition));
      diffuseColor.rgb*=1.-.63*fade*(1.-smoothstep(.34,.66,distanceToBase));`)
  }
}

function bayWalk(scene,land,path,block,settings){
  const positions=[],colors=[],indices=[],tone=new T.Color(),fixtures=[],strips=[]
  const anchor=path.get(Math.round(4475/path.step)),flyerEast=anchor.x+anchor.rx*92,flyerSouth=anchor.z+anchor.rz*92
  const plazaLevel=anchor.y-0.4,foundation=plazaLevel-land.shoreline+2
  if(settings.quality<=.8){
    const plaza=new T.Mesh(new T.CylinderGeometry(52,53,foundation,72),new T.MeshLambertMaterial({color:0x919791}))
    plaza.position.set(flyerEast,plazaLevel-foundation/2-.27,flyerSouth);scene.add(plaza)
  }
  const finish=settings.quality>.8?new T.MeshStandardMaterial({color:0xd8d5c8,roughness:settings.wet?.39:.82}):new T.MeshLambertMaterial({color:0xd8d5c8})
  const paving=new T.Mesh(new T.CylinderGeometry(51.85,52,.28,settings.quality>=2?192:72),finish)
  paving.name='flyer-promenade';paving.receiveShadow=true
  paving.position.set(flyerEast,plazaLevel-0.14,flyerSouth);scene.add(paving)
  flyerFootbridge(scene,anchor,settings,block)
  flyerPromenade(scene,paving,anchor,settings,block)
  const section=[[26.94,-0.45],[31.54,-0.52,0xb9b9ae],[31.54,-0.42,0x959994],[32.24,-0.42,0xe8e4d6],
    [32.24,-0.82,0xbac0bf],[marinaWall,-0.82,0x535e63],[marinaWall,null,0x7c8383],[marinaWall,null,0x485d61]]
  const firstSample=Math.round(marinaStart/path.step),pavement=[]
  for(const sign of [-1,1]){
    const lastSample=Math.round((sign>0?flyerEnd:marinaEnd)/path.step)
    let previous,distance=0
    for(let index=firstSample;index<=lastSample;index++){
      const sample=path.get(index),station=index*path.step
      const frame=section.map(([offset,rise],index)=>[
        sample.x+sample.rx*offset*sign,rise===null?land.shoreline+(index===6?0.52:-1.5):sample.y+rise,sample.z+sample.rz*offset*sign
      ])
      if(previous&&settings.quality>.8){
        strips.push(positions.length/3)
        const next=distance+Math.hypot(frame[5][0]-previous[5][0],frame[5][2]-previous[5][2])
        promenadeStrip(pavement,previous,frame,distance,next)
        distance=next
      }
      if(previous)for(let band=1;band<section.length;band++){
        const first=positions.length/3
        tone.setHex(section[band][2])
        if(band===1&&Math.floor(station/6)%2)tone.multiplyScalar(0.94)
        for(const point of [previous[band-1],previous[band],frame[band-1],frame[band]]){
          positions.push(...point);colors.push(tone.r,tone.g,tone.b)
        }
        indices.push(first,first+2,first+1,first+2,first+3,first+1)
      }
      if(index===firstSample||index===lastSample){
        const first=positions.length/3
        tone.setHex(0x737e81)
        for(const edge of [frame[0],frame[3],frame[7],[frame[0][0],frame[7][1],frame[0][2]]]){
          if(settings.quality>.8)pavement.push(Math.hypot(edge[0]-sample.x,edge[2]-sample.z),edge[1]-land.shoreline)
          positions.push(...edge);colors.push(tone.r,tone.g,tone.b)
        }
        indices.push(first,first+1,first+2,first,first+2,first+3)
      }
      previous=frame
      if(index%3===0&&station<=marinaEnd+2){
        const [east,level,south]=frame[3]
        const fromBridge=(east-anchor.x)*anchor.rz-(south-anchor.z)*anchor.rx
        const offset=(east-anchor.x)*anchor.rx+(south-anchor.z)*anchor.rz
        const move=sign>0&&Math.abs(fromBridge)<4.5&&Math.abs(offset-38)<7.4
        const site=move?path.get(index+(fromBridge<0?-1:1)):sample
        const across=move?site.x+site.rx*section[3][0]:east,depth=move?site.z+site.rz*section[3][0]:south
        const up=move?site.y+section[3][1]:level
        if(settings.quality>.8)fixtures.push([across,up,depth,-site.yaw+(sign<0?Math.PI:0)])
        else block(across,up-.91,depth,.28,1.47,.55,0x354549,-site.yaw)
      }
    }
  }
  const plazaStart=positions.length/3
  if(settings.quality>.8){
    const segments=settings.quality>=2?192:72
    const length=Math.hypot(foundation,1)
    tone.setHex(0x919791)
    for(let segment=0;segment<segments;segment++){
      const start=positions.length/3
      for(const index of [segment,segment+1]){
        const phase=index*2*Math.PI/segments,across=Math.sin(phase),along=Math.cos(phase)
        const station=index*274*1.2/segments
        for(const lower of [0,1]){
          const radius=52+lower
          positions.push(flyerEast+across*radius,plazaLevel-.27-lower*foundation,flyerSouth+along*radius)
          colors.push(tone.r,tone.g,tone.b)
          pavement.push(station,lower*length)
        }
      }
      indices.push(start,start+1,start+2,start+2,start+1,start+3)
    }
  }
  const wall=new T.BufferGeometry()
  wall.setAttribute('position',new T.Float32BufferAttribute(positions,3));wall.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  wall.setIndex(indices);wall.computeVertexNormals()
  wall.userData.capSize=4
  wall.userData.plazaStart=plazaStart
  wall.userData.strips=strips
  marinaMasonry(scene,land,wall,settings,pavement,fixtures)
  quayFittings(scene,fixtures,settings)
  block(-420,-4.32,615,670,7.78,99,0x969e9e,0,'stone')
  block(-420,-0.29,575.54,670,0.43,20,0xddd8c7)
  block(-420,-0.21,565.04,670,0.51,1.21,0xc1c7c6)
  block(-420,0.02,589,670,0.93,8.37,0x536d4d)
  const passages=[-579,-485]
  for(const [left,right] of [[-696,-589],[-569,-495],[-475,-164]]){
    const center=(left+right)/2,width=right-left
    block(center,5.63,608,width,12.06,24.9,0x3b5964)
    block(center,12,608,width+1,0.85,26.3,0xe5e3d9)
    block(center,12.67,598,width,0.65,4.51,0x5b7657)
    if(settings.quality>0.8){
      const bays=Math.round(width/4.95),span=width/bays
      for(let bay=0;bay<bays;bay++){
        const across=left+(bay+0.5)*span
        block(across,5.68,595.45,span-0.15,11.69,0.33,[0x557787,0x496771,0x335767,0x6a8288][bay%4])
        block(across,3.25,594.72,span+0.02,0.14,1.62,0xbccece)
      }
      for(let step=0;step<3;step++)block(center,12.68+step*.62,607,width-3-step,0.83,13-step*4,step===2?0x91aeb0:0x6f8f97)
    }
  }
  for(const passage of passages){
    block(passage,9.78,607.6,20.4,0.26,21.6,0x89a5aa)
    block(passage,9.85,596.78,20.8,0.51,0.36,0xd6d8ca)
    for(const side of [-1,1]){
      block(passage+side*8.53,4.7,597,0.44,10,0.44,0xc2c8be)
      block(passage+side*8.53,4.7,617,0.44,10,0.44,0xc2c8be)
    }
  }
  const trees=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:rainTree(),alphaTest:0.39,side:T.DoubleSide}),132)
  const random=generator(7321),matrix=new T.Object3D()
  for(let segment=0;segment<66;segment++){
    const east=-745+segment*10,depth=589+random()*4-2,height=5.1+random()*4.2
    block(east,height/2,depth,0.55,height,0.52,0x615947)
    for(let layer=0;layer<2;layer++){
      matrix.position.set(east,height+layer*0.41,depth)
      matrix.scale.set(12+random()*8.7,6+random()*5.3,1)
      matrix.rotation.y=layer*Math.PI/2+random()*0.52;matrix.updateMatrix()
      trees.setMatrixAt(segment*2+layer,matrix.matrix)
      trees.setColorAt(segment*2+layer,tone.setHex(layer?0xe3ede2:0xe0e3cc).multiplyScalar(0.87+random()*0.37))
    }
    block(east,3.89,570,0.14,7.99,0.14,0x808c8b)
    block(east,7.94,570,1.05,0.31,0.72,0xdfe4d8)
    if(east>=-695&&east<=-165&&!passages.some(center=>Math.abs(center-east)<13)){
      block(east,5.75,595.3,0.72,11.8,1.22,0xcbcfc7)
      block(east,5.89,595.5,10,0.57,1.74,0xa7b7ba)
    }
  }
  coastalRows(scene,trees,12)
  scene.add(trees)
}

export const bayIllumination=`
  uniform float bayPower;
  vec3 helixLight(float phase){
    float accent=.5+.5*cos(phase*.4+.31);
    return bayPower*mix(vec3(.042,.38,1.19),vec3(.76,.071,.57),accent);
  }
  vec3 domeLight(float height,float blur){
    float angle=asin(clamp((height-3.57)/15.,-.99,.991));
    float row=(angle+.235)/.151;
    float focus=1.-smoothstep(.23,.89,blur);
    float ring=1.-smoothstep(.025,.091+.17*blur,abs(fract(row+.5)-.5));
    float oculus=smoothstep(1.39,1.43,angle);
    return bayPower*mix(vec3(1.,.64,.32)*(.073+.88*mix(.12,ring,focus)),vec3(.47,.62,.81),oculus);
  }
  vec3 prismLight(float height,float blur){
    float band=abs(mod(height+.64,3.64)-1.82);
    float led=1.-smoothstep(.075,.18+.18*blur,band);
    return bayPower*vec3(.28,.69,1.)*(.062+.75*mix(.08,led,1.-smoothstep(.32,1.6,blur)));
  }`

export const bayPower=wet=>wet?.94:.53

function bayPavilions(scene,block,settings){
  const dome=-678,prism=-531,south=532,positions=[],colors=[],indices=[],shade=new T.Color()
  const surfaces=[],ends=[]
  function panel(points,tone,kind=0){
    const start=positions.length/3
    shade.setHex(tone)
    for(const point of points){
      positions.push(...point);colors.push(shade.r,shade.g,shade.b)
      if(settings.quality>.8)surfaces.push(kind)
    }
    for(let index=2;index<points.length;index++)indices.push(start,start+index-1,start+index)
  }
  for(const center of [dome,prism]){
    const rounded=center===dome,radius=rounded?15.6:21.4
    const border=[]
    for(let step=0;step<60;step++){
      const direction=step*Math.PI/30,next=direction+Math.PI/30
      const point=(angle,level)=>[center+radius*Math.cos(angle),level,south+radius*Math.sin(angle)]
      panel([point(direction,-6.4),point(next,-6.4),point(next,-0.44),point(direction,-0.44)],0x394b53)
      panel([point(direction,-0.44),point(next,-0.44),point(next,0.06),point(direction,0.06)],0xc7d4d3)
      border.push(point(direction,0.06))
    }
    panel(border,0xbbb6a4)
    ends.push(indices.length)
    const start=south+radius-0.5,span=566-start
    block(center,-0.26,start+span/2,5.71,0.51,span,0xc6bfab)
    for(const sign of [-1,1]){
      block(center+sign*2.75,1.04,start+span/2,0.15,0.16,span,0xe1e7df)
      for(let depth=start;depth<566;depth+=1.8)block(center+sign*2.75,0.51,depth,0.089,1.16,0.089,0x687c83)
    }
  }
  const globe=(phase,latitude,radius=15)=>[dome+Math.cos(phase)*Math.cos(latitude)*radius,3.57+Math.sin(latitude)*radius,south+Math.sin(phase)*Math.cos(latitude)*radius]
  const parts=settings.quality>0.8?8:4
  for(let section=0;section<10;section++){
    const start=section*Math.PI/5
    for(let row=0;row<11;row++){
      const low=-.235+row*.151,high=low+.151
      for(let part=0;part<parts;part++){
        const first=start+part*Math.PI/(5*parts),last=first+Math.PI/(5*parts)
        panel([globe(first,low),globe(first,high),globe(last,high),globe(last,low)],row<2?0x386074:row<6?0x528095:0x89b5c8,1)
        panel([globe(first,low,15.026),globe(first,low+.015,15.026),globe(last,low+.015,15.026),globe(last,low,15.026)],0xc2ccca,1)
      }
      panel([globe(start,low,15.055),globe(start,high,15.055),globe(start+.012,high,15.055),globe(start+.012,low,15.055)],0xdbe0d9)
    }
  }
  for(let quadrant=0;quadrant<4;quadrant++){
    const cap=[globe(0,Math.PI/2)]
    for(let step=0;step<=parts*2.5;step++)cap.push(globe(quadrant*Math.PI/2+step*Math.PI/(5*parts),1.426))
    panel(cap,quadrant%2?0xc8e4e6:0xa9cfd5,1)
  }
  ends.push(indices.length)
  const frame=[[-16.7,-5.3,16.6],[-6.8,-16.4,18.8],[10.9,-11.7,21.4],[16.4,2.9,14.5],[8.1,14.7,11.1],[-11.4,12.8,13.6]]
  const point=([across,along,up],ratio)=>[prism+across*(0.85+ratio*.15)-ratio*.8,.04+up*ratio,south+along*(0.85+ratio*.15)]
  const ridge=[prism-1.4,23.72,south-1.95]
  for(let edge=0;edge<frame.length;edge++){
    const left=frame[edge],right=frame[(edge+1)%frame.length]
    const interpolate=(ratio,fraction)=>point(left,ratio).map((value,index)=>value+(point(right,ratio)[index]-value)*fraction)
    const count=settings.quality>0.8?8:4
    for(let column=0;column<count;column++){
      const at=column/count,to=(column+1)/count
      panel([interpolate(0,at),interpolate(1,at),interpolate(1,to),interpolate(0,to)],column%2?0x386177:0x416a7f,2)
      panel([interpolate(1,at),ridge,interpolate(1,to)],column%2?0x94aeb8:0x7a9dac)
      const outside=position=>[prism+(position[0]-prism)*1.003,position[1],south+(position[2]-south)*1.003]
      panel([outside(interpolate(0,at)),outside(interpolate(1,at)),outside(interpolate(1,at+.008)),outside(interpolate(0,at+.008))],0xadbec4)
      if(settings.quality>.8&&column%2===0){
        const sill=(fraction,up,reach)=>{
          const height=left[2]+fraction*(right[2]-left[2])
          const [east,level,depth]=interpolate((up-.04)/height,fraction)
          const scale=1+reach/Math.hypot(east-prism,depth-south)
          return [prism+(east-prism)*scale,level,south+(depth-south)*scale]
        }
        const end=(column+2)/count
        for(let up=1.18;up<Math.min(left[2],right[2])-.28;up+=3.64){
          panel([sill(at,up,0),sill(end,up,0),sill(end,up,.26),sill(at,up,.26)],0x84979c)
          panel([sill(at,up,.26),sill(end,up,.26),sill(end,up-.12,.26),sill(at,up-.12,.26)],0xbfdde7,2)
        }
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:0.17,metalness:0.46,side:T.DoubleSide})
  if(surfaces.length){
    geometry.setAttribute('pavilionSurface',new T.BufferAttribute(new Uint8Array(surfaces),1))
    finish.customProgramCacheKey=()=>'marina-pavilion-lighting'
    finish.onBeforeCompile=shader=>{
      shader.uniforms.bayPower={value:bayPower(settings.wet)}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute float pavilionSurface;
        varying vec2 gallery;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        gallery=vec2(position.y,pavilionSurface);`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec2 gallery;
        ${bayIllumination}`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float heightPixel=fwidth(gallery.x);
        if(gallery.y>.5){
          vec3 windowLight=gallery.y<1.5?domeLight(gallery.x,heightPixel*.61):prismLight(gallery.x,heightPixel);
          float grazing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
          totalEmissiveRadiance+=windowLight*mix(.42,1.,grazing);
        }`)
    }
  }
  const buildings=new T.Mesh(geometry,finish)
  coastalSpans(scene,buildings,[...ends,indices.length])
  buildings.name='marina-crystal-pavilions';scene.add(buildings)
}

const helixLength=285
export function helixRoute(path){
  const anchor=path.get(Math.round(4440/path.step))
  const east=anchor.x+anchor.rx*30.67,south=anchor.z+anchor.rz*30.67
  const endEast=-376,endSouth=567,across=endEast-east,along=endSouth-south
  const chord=Math.hypot(across,along)
  const curve=new T.CubicBezierCurve3(new T.Vector3(east,anchor.y-.43,south),
    new T.Vector3(),new T.Vector3(),
    new T.Vector3(endEast,-.071,endSouth))
  let bend=Math.sqrt(Math.max(0,(helixLength-chord)*2*chord/3))
  for(let pass=0;pass<4;pass++){
    curve.v1.set(east+across/3+along/chord*bend,5.61,south+along/3-across/chord*bend)
    curve.v2.set(east+2*across/3+along/chord*bend,5.61,south+2*along/3-across/chord*bend)
    curve.updateArcLengths()
    bend*=Math.sqrt((helixLength-chord)/(curve.getLength()-chord))
  }
  return curve
}

export const helixPierRatios=[45,110,175,240].map(station=>station/helixLength)

function helixPiers(scene,land,settings,sites){
  const contact=harborContact(scene,land,settings,'helix-pier-contact')
  const segments=settings.quality>=2?40:24
  const profile=[[1.29,0],[1.29,.83],[1.315,.837],[1.315,.879],[1.29,.885],[1.29,.912],
    [1.43,.951],[1.45,.957],[1.45,.986],[1.4,1],[0,1]]
  const shape=new T.LatheGeometry(profile.map(([radius,rise])=>new T.Vector2(radius,rise)),segments)
  const finish=new T.MeshStandardMaterial({color:0xa5a6a0,roughness:settings.wet?.52:.87,bumpMap:quayAggregate(),bumpScale:.056})
  finish.customProgramCacheKey=()=>`helix-piers-${!!settings.wet}`
  finish.onBeforeCompile=shader=>{
    shader.uniforms.waveTime=contact.timer
    shader.uniforms.basinLevel={value:land.shoreline}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec4 pierSite;`).replace('#include <uv_vertex>',`#include <uv_vertex>
      vec3 point=(instanceMatrix*vec4(position,1.)).xyz;
      pierSite=vec4(point,position.y);
      vBumpMapUv=vec2(uv.x*8.,point.y);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float waveTime;
      uniform float basinLevel;
      varying vec4 pierSite;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 samplePos=pierSite.xz;
      ${reflectionRipples}
      float swell=sin(crest+.62*wave)*(1.-smoothstep(1.2,4.7,fwidth(crest)));
      ${promenadeWash('bumpMap')}
      vec2 slab=vBumpMapUv*vec2(1.,.83);
      vec2 edge=abs(fract(slab+.5)-.5);
      vec2 width=max(fwidth(slab),vec2(.0001));
      vec2 joint=(1.-smoothstep(vec2(.003),.014+.41*width,edge))*(1.-smoothstep(.018,.12,width));
      float grain=texture2D(bumpMap,vBumpMapUv).r-.5;
      float drain=texture2D(bumpMap,vBumpMapUv*vec2(.42,.056)).r-.5;
      float height=pierSite.y-basinLevel;
      float tide=height-.034*wave-.066*swell;
      float damp=1.-smoothstep(.04,.52,tide+.09*grain+.23*drain);
      float lace=1.-smoothstep(.011,.048+fwidth(tide),abs(tide-.067*foamPatch-.054));
      float seam=max(joint.x,joint.y);
      float collar=smoothstep(.815,.837,pierSite.w)*(1.-smoothstep(.88,.903,pierSite.w));
      diffuseColor.rgb*=1.+.55*grain+.41*drain-.38*seam-.42*collar;
      diffuseColor.rgb*=mix(vec3(1.),vec3(.32,.51,.42),damp);
      diffuseColor.rgb+=vec3(.38,.44,.43)*lace*breakup*(1.-smoothstep(.05,.21,fwidth(height)));`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.29,damp);`)
  }
  const columns=new T.InstancedMesh(shape,finish,sites.length),pose=new T.Matrix4()
  columns.name='helix-piers';columns.receiveShadow=true
  sites.forEach(([foot,top],index)=>{
    columns.setMatrixAt(index,pose.makeScale(1,top.y-foot.y,1).setPosition(foot))
    const ring=[]
    for(let slice=0;slice<segments;slice++){
      const phase=slice*2*Math.PI/segments,across=Math.sin(phase),along=Math.cos(phase)
      ring.push([foot.x+across*1.286,foot.z+along*1.286,across*.94,along*.94])
    }
    contact.strip(ring,245,true)
  })
  coastalSpans(scene,columns,[1,2,3,4])
  scene.add(columns);contact.draw()
}

// The tube has no UV seam. Keep the cap normals separate, but triangulate
// each flat end from its rim instead of duplicating one centre per face.
function bridgeTube(sides){
  const positions=[],normals=[],indices=[]
  for(const end of [1,-1]){
    const first=positions.length/3
    for(let edge=0;edge<sides;edge++){
      const phase=edge*Math.PI*2/sides,x=Math.sin(phase),z=Math.cos(phase)
      positions.push(x,end*.5,z,x,end*.5,z)
      normals.push(x,0,z,0,end,0)
      const here=first+edge*2,next=first+(edge+1)%sides*2
      if(end===1){
        const bottom=here+sides*2
        indices.push(here,bottom,next,bottom,next+sides*2,next)
      }
      if(edge>0&&edge<sides-1){
        if(end===1)indices.push(first+1,here+1,next+1)
        else indices.push(first+1,next+1,here+1)
      }
    }
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  shape.setIndex(indices)
  return shape
}

function helixBridge(scene,land,path,settings){
  const detailed=settings.quality>.8,curve=helixRoute(path)
  const members=[],piers=[],matrix=new T.Object3D(),up=new T.Vector3(0,1,0),delta=new T.Vector3()
  const positions=[],colors=[],indices=[],paint=new T.Color(),circle=Math.PI*2
  const deckCoords=[],deckEnds=[],trussEnds=[]
  function rod(start,end,radius,tint,station=-1){
    delta.subVectors(end,start)
    matrix.position.lerpVectors(start,end,.5);matrix.scale.set(radius,delta.length()+.036,radius)
    matrix.quaternion.setFromUnitVectors(up,delta.normalize());matrix.updateMatrix()
    members.push([matrix.matrix.clone(),tint,station])
  }
  function face(first,second,third,fourth,tint,band=0,station=0,side=1,coords){
    const base=positions.length/3;paint.setHex(tint)
    for(const vertex of [first,second,third,fourth]){
      vertex.toArray(positions,positions.length);paint.toArray(colors,colors.length)
    }
    indices.push(base,base+1,base+2,base+2,base+1,base+3)
    if(detailed&&coords){
      for(const [across,along] of coords)deckCoords.push(across,along,band)
      return
    }
    if(detailed){
      const left=band===1?-3.03:0,right=band===1?3.03:band===2?2.7*side:.93
      for(const distance of [station-step,station])for(const offset of [left,right])deckCoords.push(offset,distance,band)
    }
  }
  function frame(station){
    const ratio=station/280,point=curve.getPointAt(ratio),direction=curve.getTangentAt(ratio)
    const offset=(span,level)=>new T.Vector3(point.x+direction.z*span,point.y+level,point.z-direction.x*span)
    const rim=angle=>offset(4.82*Math.cos(angle),2.12+4.13*Math.sin(angle))
    return {offset,rim,point}
  }
  const count=detailed?280:140,step=280/count
  let previous=frame(0),pier=0
  for(let index=1;index<=count;index++){
    const station=index*step,current=frame(station),start=previous.offset,end=current.offset
    face(start(-3.03,0),start(3.03,0),end(-3.03,0),end(3.03,0),station%12<6?0xbebdb2:0xc6c6bf,1,station)
    face(start(-3.03,-.61),start(3.03,-.61),end(-3.03,-.61),end(3.03,-.61),0x505d63)
    const phase=station*circle/56+Math.PI/2,lastPhase=(station-step)*circle/56+Math.PI/2
    for(const side of [-1,1]){
      const base=side===1?0:Math.PI
      rod(previous.rim(lastPhase+base),current.rim(phase+base),.1365,0xd7dcdf,station)
      rod(previous.rim(lastPhase+base+.29),current.rim(phase+base+.29),.126,0x92a1a5,station)
      if(station%4===0)rod(current.rim(phase+base),current.rim(phase+base+.29),.091,0xa4aeb5)
      face(start(3.03*side,0),start(3.03*side,-.61),end(3.03*side,0),end(3.03*side,-.61),0x6e7d82)
      const opening=side===1&&Math.abs((station-step*.5)%56-28)<4.2&&station<240
      if(!opening){
        rod(start(2.91*side,1.21),end(2.91*side,1.21),.073,0xcdd7db)
        if(station%2===0)rod(end(2.91*side,0),end(2.91*side,1.21),.05,0x758489)
        if(detailed)face(start(2.91*side,.17),start(2.91*side,1.1),end(2.91*side,.17),end(2.91*side,1.1),0x7597a0,3,station)
      }
      if(station%56>=10&&station%56<=44){
        face(start(0,5.5),start(2.7*side,4.62),end(0,5.5),end(2.7*side,4.62),station%4===0?0xb5c4c9:0x7797a3,2,station,side)
        rod(start(2.7*side,4.62),end(2.7*side,4.62),.051,0xb6c5ca)
        if(station%4===0)rod(end(0,5.5),end(2.7*side,4.62),.064,0xc5ced1)
      }
    }
    if(station%8===0){
      const sides=detailed?22:14
      const gap=station%56-28
      const ring=station<224&&Math.abs(gap)===4?frame(station+Math.sign(gap)*2):current
      for(let edge=0;edge<sides;edge++)rod(ring.rim(edge*circle/sides),ring.rim((edge+1)*circle/sides),.109,0xbac5ce)
      rod(ring.offset(-4.12,-.48),ring.offset(4.12,-.48),.17,0x748286)
      if(station%56>=10&&station%56<=44)for(const side of [-1,1]){
        rod(ring.offset(2.7*side,4.62),ring.rim(side===1?Math.PI/4:3*Math.PI/4),.071,0x99afb7)
      }
    }
    if(station<224&&station%56===28)lookout(station)
    if(pier<helixPierRatios.length&&station>=helixPierRatios[pier]*280){
      const {offset,point}=frame(helixPierRatios[pier++]*280)
      const foot=offset(0,land.shoreline-point.y-1),junction=offset(0,-2.6)
      if(detailed)piers.push([foot,junction])
      else rod(foot,junction,1.29,0x929997)
      for(const side of [-1,1])rod(junction,offset(side*3,-.42),.52,0x9ea8aa)
    }
    if(station%8===0){
      trussEnds.push(members.length)
      deckEnds.push(indices.length)
    }
    previous=current
  }
  if(detailed)helixPiers(scene,land,settings,piers)
  function lookout(station){
    const {offset}=frame(station)
    const rim=(angle,height)=>frame(station+4.3*Math.cos(angle)).offset(2.96+7.6*Math.sin(angle),height)
    const toe=(angle,height)=>frame(station+4.3*Math.cos(angle)).offset(2.94,height)
    const tile=(angle,outer)=>[outer?2.96+7.6*Math.sin(angle):2.94,station+4.3*Math.cos(angle)]
    for(const side of [-1,1]){
      const neck=frame(station+4*side).offset
      rod(neck(2.91,1.21),rim(side===1?0:Math.PI,1.21),.073,0xcdd7db)
    }
    for(let edge=0;edge<24;edge++){
      const angle=edge*Math.PI/24,next=(edge+1)*Math.PI/24
      face(toe(angle,-.014),rim(angle,0),toe(next,-.014),rim(next,0),0xb9b7ae,1,0,1,
        [tile(angle,false),tile(angle,true),tile(next,false),tile(next,true)])
      face(toe(angle,-.52),rim(angle,-.52),toe(next,-.52),rim(next,-.52),0x475d62)
      face(rim(angle,0),rim(next,0),rim(angle,-.52),rim(next,-.52),0x72838b)
      rod(rim(angle,1.21),rim(next,1.21),.084,0xbbcace)
      if(detailed){
        face(rim(angle,.17),rim(angle,1.1),rim(next,.17),rim(next,1.1),0x7597a0,3,0,1,
          [[0,edge],[.93,edge],[0,edge+1],[.93,edge+1]])
        rod(rim(angle,.13),rim(next,.13),.042,0x70868b)
      }
      if(edge%2===0){
        rod(rim(angle,0),rim(angle,1.21),.083,0x8b9ea4)
        if(detailed)rod(rim(angle,-.014),rim(angle,.082),.119,0x4e6268)
      }
      if(edge%6===3){
        rod(offset(1.86,-1.42),rim(angle,-.48),.128,0xa4b5b8)
        if(detailed)rod(offset(1.86,-.56),rim(angle,-.58),.089,0x64717b)
      }
    }
    rod(offset(1.86,-.54),offset(1.86,-1.42),.143,0x829298)
    for(const side of [-1,1])rod(offset(1.86,-1.42),offset(side*2.64,-.53),.094,0x647782)
    rod(rim(Math.PI,0),rim(Math.PI,1.21),.083,0x8b9ea4)
  }
  const deck=new T.BufferGeometry()
  deck.setAttribute('position',new T.Float32BufferAttribute(positions,3));deck.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  deck.setIndex(indices);deck.computeVertexNormals()
  const damp=detailed&&settings.wet
  const finish=damp?new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.68}):new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  if(detailed){
    deck.setAttribute('helixSite',new T.Float32BufferAttribute(deckCoords,3))
    const wind=new T.Vector2(rainfallWind.east,rainfallWind.south)
    if(damp){
      const travel=new Float32Array(deckCoords.length),directions=new Map()
      for(let index=0;index<deckCoords.length;index+=3){
        if(deckCoords[index+2]!==1)continue
        const station=deckCoords[index+1]
        if(!directions.has(station))directions.set(station,curve.getTangentAt(station/280))
        directions.get(station).toArray(travel,index)
      }
      deck.setAttribute('helixDirection',new T.BufferAttribute(travel,3))
      finish.onBeforeRender=()=>wind.set(rainfallWind.east,rainfallWind.south)
    }
    finish.customProgramCacheKey=()=>`helix-surface-${!!settings.wet}`
    finish.onBeforeCompile=shader=>{
      shader.uniforms.granite={value:quayAggregate()}
      shader.uniforms.markerPower={value:bayPower(settings.wet)}
      if(damp)shader.uniforms.helixWind={value:wind}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute vec3 helixSite;
        ${damp?'attribute vec3 helixDirection; varying vec2 deckWind; uniform vec2 helixWind;':''}
        varying vec3 panelSite;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        ${damp?`vec2 axis=helixDirection.xz/max(.01,dot(helixDirection.xz,helixDirection.xz));
        float along=dot(axis,helixWind);
        deckWind=vec2(dot(axis.yx*vec2(1.,-1.),helixWind),along*280./285.)/max(1.,7.655+helixDirection.y*along);`:''}
        panelSite=helixSite;`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        uniform sampler2D granite;
        uniform float markerPower;
        ${damp?'varying vec2 deckWind;':''}
        varying vec3 panelSite;`).replace('#include <color_fragment>',`#include <color_fragment>
        ${damp?'float deckFilm=0.;':''}
        vec2 lane=panelSite.xy;
        vec2 span=max(fwidth(lane),vec2(.0001));
        vec3 markerLight=vec3(0.);
        if(panelSite.z>.5&&panelSite.z<1.5){
          vec2 slab=lane*vec2(1.65,1.);
          slab.y+=.5*mod(floor(slab.x),2.);
          vec2 seam=abs(fract(slab+.5)-.5);
          vec2 joint=(1.-smoothstep(vec2(.002),.012+span*.52,seam))*(1.-smoothstep(.029,.17,span));
          float drain=1.-smoothstep(.036,.057+span.x,abs(abs(lane.x)-2.69));
          float slot=.5+.5*cos(lane.y*164.)*(1.-smoothstep(.01,.04,span.y));
          float foot=length(vec2(abs(lane.x)-2.91,mod(lane.y+1.,2.)-1.));
          float rail=1.-smoothstep(.03,.18,foot);
          float shadow=1.-smoothstep(.09,.47,abs(abs(lane.x)-2.91));
          float grain=texture2D(granite,lane).r-.5;
          float stone=fract(dot(floor(slab),vec2(.37,.78)))-.5;
          diffuseColor.rgb*=1.+.4*grain+.08*stone-.43*max(joint.x,joint.y)-.41*rail-.18*shadow;
          diffuseColor.rgb*=1.-drain*(.45+.33*slot);
          vec2 symbol=vec2(abs(lane.x)-1.63,mod(lane.y,5.)-2.5);
          float blur=max(span.x,span.y);
          if(dot(symbol,symbol)<.076&&blur<.16){
            float radius=length(symbol);
            float disc=1.-smoothstep(.22,.23+blur*.4,radius);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.032,.043),.88*disc);
            float rim=abs(radius-.201);
            float stroke;
            if(mod(floor(lane.y/5.),2.)<.5){
              stroke=abs(radius-.117);
              if(symbol.x>.024&&abs(symbol.y)<.049)stroke=.22;
              if(lane.x>0.)stroke=min(stroke,max(abs(symbol.x-.076)-.04,abs(symbol.y+.006)));
            }else if(lane.x<0.){
              stroke=max(abs(abs(symbol.x)+.43*symbol.y-.056),abs(symbol.y)-.123);
              stroke=min(stroke,max(abs(symbol.x)-.081,abs(symbol.y+.053)));
            }else{
              stroke=min(max(abs(symbol.x),abs(symbol.y)-.122),max(abs(symbol.x)-.104,abs(symbol.y-.11)));
            }
            float ink=1.-smoothstep(.013,.023+.52*blur,min(stroke,rim));
            markerLight=markerPower*disc*ink*(lane.x<0.?vec3(1.66,.045,.017):vec3(.037,1.36,.42));
          }
          ${damp?`float pitch=.88/2.7;
          float flank=sign(lane.x-5.5*deckWind.x)*pitch;
          float roofHeight=clamp((5.5-flank*lane.x)/max(.01,1.-flank*deckWind.x),4.62,5.5);
          vec2 roofHit=lane-roofHeight*deckWind;
          float endGap=abs(mod(roofHit.y+1.5,56.)-28.)-17.5;
          float sideGap=abs(roofHit.x)-2.7;
          float fringe=.24+min(.75,max(span.x,span.y));
          float exposure=.26+.74*smoothstep(-fringe,fringe,max(sideGap,endGap)+.13*grain);
          float drips=(1.-smoothstep(.035,.22+span.x,abs(sideGap)))*(1.-smoothstep(-.1,.1,endGap));
          float pooled=.5+.5*cos(1.7*lane.x+.43*lane.y+grain);
          deckFilm=clamp(exposure*(.61+.32*pooled)+.36*drips+.23*max(joint.x,joint.y)+.19*drain,0.,1.);
          diffuseColor.rgb*=1.-.34*deckFilm;`:''}
        }else if(panelSite.z>1.5){
          float roof=1.-step(2.5,panelSite.z);
          float pitch=mix(.039,.081,roof);
          vec2 pattern=lane/pitch;
          float clarity=1.-smoothstep(.18,.75,max(span.x,span.y)/pitch);
          float mask=1.-smoothstep(.22,.34,length(fract(pattern)-.5));
          float mesh=mix(.26,mask,clarity);
          float border=1.-smoothstep(.025,.053+span.y,abs(mod(lane.y+1.,2.)-1.));
          diffuseColor.rgb*=1.22-.6*mesh+.29*border;
          if(mask>.65&&clarity>.64&&border<.5)discard;
        }`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=markerLight;`)
      if(damp)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.19,deckFilm);`)
    }
  }
  const surface=new T.Mesh(deck,finish)
  coastalSpans(scene,surface,deckEnds)
  surface.name='helix-walkway';surface.receiveShadow=true;scene.add(surface)
  const tubes=new T.InstancedMesh(bridgeTube(detailed?8:5),new T.MeshStandardMaterial({roughness:settings.wet?.24:.38,metalness:.49}),members.length)
  tubes.name='helix-truss';tubes.receiveShadow=true
  if(detailed){
    tubes.geometry.setAttribute('litStation',new T.InstancedBufferAttribute(Int16Array.from(members,member=>member[2]),1))
    tubes.material.customProgramCacheKey=()=>'marina-helix-lighting'
    tubes.material.onBeforeCompile=shader=>{
      shader.uniforms.bayPower={value:bayPower(settings.wet)}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute float litStation;
        varying float lightPhase;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        lightPhase=(litStation+position.y-.5)*(PI/28.);`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying float lightPhase;
        ${bayIllumination}`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        if(lightPhase>=0.){
          float face=abs(dot(normalize(vNormal),normalize(vViewPosition)));
          totalEmissiveRadiance+=helixLight(lightPhase)*(.37+.78*face*face);
        }`)
    }
  }
  members.forEach(([transform,tint],index)=>{tubes.setMatrixAt(index,transform);tubes.setColorAt(index,paint.setHex(tint))})
  coastalSpans(scene,tubes,trussEnds)
  scene.add(tubes)
}

function artScience(scene,block,settings){
  const east=-422,south=534,positions=[],indices=[],colors=[],shade=new T.Color()
  const segments=settings.quality>0.8?24:13
  function girder(start,end,radius,tone){
    const delta=new T.Vector3().subVectors(end,start).normalize()
    const normal=new T.Vector3(0,1,0).cross(delta).normalize()
    const tangent=new T.Vector3().crossVectors(normal,delta)
    const current=new T.Vector3(),first=positions.length/3
    shade.setHex(tone)
    for(let edge=0;edge<6;edge++){
      const phase=Math.PI*edge/3,here=first+edge*2,next=first+(edge+1)%6*2
      for(const origin of [start,end]){
        current.copy(origin).addScaledVector(normal,radius*Math.cos(phase)).addScaledVector(tangent,radius*Math.sin(phase))
        current.toArray(positions,positions.length);colors.push(shade.r,shade.g,shade.b)
      }
      indices.push(here,here+1,next,here+1,next+1,next)
    }
  }
  const polar=(direction,radius,up)=>new T.Vector3(east+Math.sin(direction)*radius,up,south+Math.cos(direction)*radius)
  for(let petal=0;petal<10;petal++){
    const direction=petal*Math.PI/5-0.13,sine=Math.sin(direction),cosine=Math.cos(direction)
    const foot=polar(direction,8.12,1.04),head=polar(direction,13.56,8.33)
    girder(foot,head,0.53,0xc5ccca)
    for(const side of [-1,1]){
      girder(foot,polar(direction+side*Math.PI/5,13.56,8.33),0.19,0xacb8b7)
      if(settings.quality>0.8)girder(head,polar(direction+side*.13,16.44,8.9),0.22,0xdfe6dc)
    }
    const height=26+9*Math.sin(direction+1.2)+6*Math.cos(3*direction)
    const length=36+4.78*Math.sin(direction*3-0.61)
    const span=0.92+0.08*Math.cos(direction*2)
    const stop=segments+3
    for(let row=0;row<stop;row++){
      const ratio=Math.min(1,row/segments)
      const along=7+(length-7)*ratio
      const up=7.5+(height-7.5)*ratio**1.67
      const half=(2.2+8.9*Math.sin(Math.PI*ratio*0.79))*span
      const depth=4.6+Math.sin(ratio*2.5)*5.18
      const frame=[[-half*0.65,0.04,-0.31],[-half,0,0.22],[-half*0.95,0.42,0.33],[-half*0.58,0.55,0.47],
        [0,0.62,0.5],[half*0.58,0.55,0.47],[half*0.95,0.42,0.33],[half,0,0.22],
        [half*0.65,0.04,-0.31],[0,0.07,-0.5]]
      const origin=positions.length/3
      for(let edge=0;edge<frame.length;edge++){
        const [side,lean,lift]=frame[edge]
        const glazing=row>segments,scale=glazing?0.81:1
        const across=side*scale
        const radial=glazing?along-1.26-lift*2.75:along-lean*ratio*4.7
        const top=up+lift*depth*scale
        positions.push(east+sine*radial+cosine*across,top,south+cosine*radial-sine*across)
        shade.setHex(row===segments+2?(lift>0.25?0x8aaebe:0x386177):glazing?0xb8c5c9:edge===9?0xa7b2bc:edge===0||edge===8?0xd4dadd:0xf7f6ec)
        colors.push(shade.r,shade.g,shade.b)
        if(row===segments+2){
          if(edge>=2)indices.push(origin,origin+edge-1,origin+edge)
        }else if(row){
          const here=origin+edge,next=origin+(edge+1)%frame.length
          indices.push(here-10,next-10,here,next-10,next,here)
        }
      }
    }
    if(settings.quality>0.8){
      const frame=positions.length-30
      const edge=index=>new T.Vector3().fromArray(positions,frame+index*3).addScaledVector(new T.Vector3(sine,0,cosine),0.051)
      for(const [upper,lower] of [[2,0],[4,9],[6,8]])girder(edge(upper),edge(lower),0.114,0xd7dfde)
      for(let index=0;index<10;index++)girder(edge(index),edge((index+1)%10),0.11,0xdce6de)
    }
  }
  const structure=new T.BufferGeometry()
  structure.setAttribute('position',new T.Float32BufferAttribute(positions,3));structure.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  structure.setIndex(indices);structure.computeVertexNormals()
  scene.add(new T.Mesh(structure,new T.MeshStandardMaterial({vertexColors:true,roughness:0.31,metalness:0.11,side:T.DoubleSide})))
  const levels=[[0,-6],[23.1,-6],[23.1,-3.72],[22.82,-3.55],[22.82,-2.9],[23.3,-2.81],
    [23.3,-2.41],[22.7,-2.4],[22.7,-0.8],[23.61,-0.6],[23.61,-0.27],[22.9,-0.26],[22.9,0.59],[23.72,0.67],[23.72,1.08],[0,1.08]]
  const platform=new T.LatheGeometry(levels.map(([radius,up])=>new T.Vector2(radius,up)),96)
  const tints=[0x363f42,0x394740,0x525956,0x656d66,0x94a091,0x74857f,0x3b4b50,0x355058,
    0x567278,0xc6cac5,0x677981,0x496067,0x616762,0xd2cebc,0xece4d4,0xbdb39f]
  const platformColors=[]
  for(let vertex=0;vertex<platform.attributes.position.count;vertex++){
    shade.setHex(tints[vertex%levels.length]);platformColors.push(shade.r,shade.g,shade.b)
  }
  platform.setAttribute('color',new T.Float32BufferAttribute(platformColors,3))
  const foundation=new T.Mesh(platform,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  foundation.position.set(east,0,south);scene.add(foundation)
  for(let step=0;step<48;step++){
    const phase=Math.PI*step/24,sine=Math.sin(phase),cosine=Math.cos(phase)
    const across=east+sine*22.86,depth=south+cosine*22.86
    block(across,-1.57,depth,0.23,1.98,0.77,0xabb4ad,phase)
    if(step<2||step>46)continue
    block(across,1.63,depth,0.078,1.14,0.078,0x707d7d,phase)
    if(step===46)continue
    const middle=phase+Math.PI/48
    block(east+Math.sin(middle)*22.82,2.17,south+Math.cos(middle)*22.82,3.04,0.094,0.1,0xa4aba6,middle)
  }
  const atrium=[[3.8,1.04],[7.7,1.04],[9.8,6.84],[10.01,7.15],[12.34,9.76],[13.61,12.55],[12.93,12.68],[8.31,10.93],[3.8,10.64],[3.8,1.04]]
  const core=new T.LatheGeometry(atrium.map(([radius,up])=>new T.Vector2(radius,up)),60),tint=[]
  for(let vertex=0;vertex<core.attributes.position.count;vertex++){
    const row=vertex%atrium.length
    shade.setHex(row<3?0x415e68:row===9?0x4e6466:0xe6eae5)
    tint.push(shade.r,shade.g,shade.b)
  }
  core.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  const hub=new T.Mesh(core,new T.MeshStandardMaterial({vertexColors:true,metalness:0.23,roughness:0.31,side:T.DoubleSide}))
  hub.position.set(east,0,south);scene.add(hub)
  block(east,0.59,south+25,9,0.87,20,0xc4c6ba)
  for(const sign of [-1,1])block(east+sign*4.3,1.29,south+25,0.19,0.75,20,0x798c92)
}

let bayGlass
function hotelGlazing(){
  if(bayGlass)return bayGlass
  const random=generator(60319),decor=generator(93418),width=768,height=1100
  bayGlass=texture(width,height,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,height)
    sky.addColorStop(0,'#deedf5');sky.addColorStop(0.48,'#94b2c6');sky.addColorStop(1,'#537688')
    ctx.fillStyle=sky;ctx.fillRect(0,0,width,height)
    for(let floor=0;floor<55;floor++){
      const top=floor*20
      ctx.fillStyle='#1738445e';ctx.fillRect(0,top,width,4)
      ctx.fillStyle='#dbe5ed94';ctx.fillRect(0,top+19,width,1)
      for(let column=0;column<24;column++){
        const start=column*32
        ctx.fillStyle=`rgba(31,55,72,${0.08+random()*0.36})`;ctx.fillRect(start+1,top+1,30,18)
        ctx.fillStyle='#c5d3d89c';ctx.fillRect(start,top,1,20)
        ctx.fillStyle='#233b537a';ctx.fillRect(start+15,top+1,1,18)
        if(random()<0.41){
          ctx.fillStyle=random()<0.54?'#95abb55c':'#f1e9d353'
          ctx.fillRect(start+1,top+4,1+Math.round(random()*21),14)
        }
        if(decor()<.21){
          const offset=start+(decor()<.5?2:17)
          ctx.fillStyle='#ffe4ac49';ctx.fillRect(offset,top+4,13,13)
          ctx.fillStyle='#ffeab899';ctx.fillRect(offset+2,top+5,9,1)
          ctx.fillStyle='#182f434a';ctx.fillRect(offset,top+13,8,4)
        }
        ctx.fillStyle='#edf7fc6b';ctx.fillRect(start+16,top+2,1,16)
        ctx.fillStyle='#243d4d7a';ctx.fillRect(start+1,top+17,30,2)
        ctx.fillStyle='#f0f6f958';ctx.fillRect(start+2,top+16,28,1)
      }
    }
  })
  bayGlass.wrapS=T.RepeatWrapping;bayGlass.anisotropy=4
  return bayGlass
}

function bayGardens(scene,block,settings){
  const positions=[],colors=[],indices=[],uv=[],towerEnds=[]
  const center=-510,south=638,deck=200
  function strip(count,profile,columns,rows,tone,offset=0){
    const first=positions.length/3
    for(let section=0;section<=count;section++){
      for(const [side,up,depth] of profile(section/count)){
        positions.push(center+side,up,south+depth)
        colors.push(tone.r,tone.g,tone.b)
      }
      uv.push(offset,section*rows/count,columns+offset,section*rows/count)
      if(section){
        const end=first+section*2
        indices.push(end-2,end-1,end,end-1,end+1,end)
      }
    }
  }
  const silver=new T.Color(0xdbe2df)
  for(const [tower,splay,glazing] of [[-116,32,0x9ec4c5],[-22,24,0xa8bcc8],[72,14,0x89b6bf]]){
    const facade=new T.Color(glazing)
    for(const orientation of [-1,1]){
      function corner(ratio,side,face){
        const spread=splay*Math.max(0,1-ratio*2.15)**1.57
        const offset=orientation>0?spread:0
        return [tower+side*31.5,-3+ratio*193,orientation*9.4+offset+face*9.57]
      }
      for(const face of [-1,1]){
        const shift=(tower+116)/94/3
        strip(55,ratio=>[corner(ratio,-1,face),corner(ratio,1,face)],1,1,facade,shift)
        strip(55,ratio=>[corner(ratio,face,1),corner(ratio,face,-1)],7/24,1,silver,shift)
      }
      for(const side of [-1,1])for(const face of [-1,1]){
        strip(32,ratio=>{
          const [across,up,depth]=corner(ratio,side,face)
          return [[across-side*2.33,up,depth+face*0.21],[across+side*0.11,up,depth+face*0.21]]
        },0,0,silver)
      }
    }
    for(let floor=5;floor<55;floor+=5){
      const up=-3+floor*193/55
      block(center+tower,up,south-19.26,63.3,0.29,0.76,0xd0dedb)
    }
    if(settings.quality>0.8){
      for(let bay=-10;bay<=10;bay+=2)block(center+tower+bay*2.625,93.5,south-19.14,0.34,193,0.53,0xd3dada)
    }
    towerEnds.push(indices.length)
  }
  const towers=new T.BufferGeometry()
  towers.setAttribute('position',new T.Float32BufferAttribute(positions,3));towers.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  towers.setAttribute('uv',new T.Float32BufferAttribute(uv,2));towers.setIndex(indices);towers.computeVertexNormals()
  const hotel=new T.Mesh(towers,new T.MeshStandardMaterial({map:hotelGlazing(),vertexColors:true,side:T.DoubleSide,roughness:0.24,metalness:0.39}))
  coastalSpans(scene,hotel,towerEnds)
  scene.add(hotel)
  const shell=[],shades=[],triangles=[],paint=new T.Color()
  const steps=80
  for(let step=0;step<=steps;step++){
    const side=340*step/steps-170
    const tip=Math.max(0,side-110)/60,stern=Math.max(0,-side-147)/23
    const width=21*Math.sqrt(Math.max(0,1-tip*tip-stern*stern))
    const base=deck-12+8.7*tip*tip+3*stern*stern
    const frame=[[-width*0.74,base],[width*0.74,base],[width,deck-3],[width,deck],[-width,deck],[-width,deck-3]]
    const palette=[0x9d9991,0xddd4bd,0x738788,0x6e8766,0x6a8489,0xd5cdbd]
    for(let band=0;band<frame.length;band++){
      paint.setHex(palette[band])
      const index=shell.length/3
      for(const [depth,up] of [frame[band],frame[(band+1)%frame.length]]){
        shell.push(center+side,up,south+depth)
        shades.push(paint.r,paint.g,paint.b)
      }
      if(step)triangles.push(index-12,index-11,index,index-11,index+1,index)
    }
  }
  const garden=new T.BufferGeometry()
  garden.setAttribute('position',new T.Float32BufferAttribute(shell,3));garden.setAttribute('color',new T.Float32BufferAttribute(shades,3))
  garden.setIndex(triangles);garden.computeVertexNormals()
  const roof=new T.Mesh(garden,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  coastalRows(scene,roof,360)
  scene.add(roof)
  block(center-39,deck+0.12,south-13,151,0.28,11,0x61b5be)
  block(center-39,deck+0.29,south-18.49,151,0.16,0.21,0xb7dce3)
  block(center-39,deck+0.36,south-7.35,151,0.48,0.72,0xc8bdab)
  block(center-21,deck+2.05,south+6,52,4.1,13,0x7f9c9f)
  block(center-21,deck+4.25,south+6,54,0.43,14,0xe4dbbe)
  if(settings.quality<=0.8)return
  const grove=generator(38461),trees=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial(),62)
  const tree=new T.Object3D()
  for(let index=0;index<trees.count;index++){
    const across=center-141+index*4.37,depth=south+15+grove()*2,height=2.4+grove()*2.2
    block(across,deck+height/2,depth,0.35,height,0.34,0x715b48)
    tree.position.set(across,deck+height,depth);tree.scale.set(1.82+grove()*1.51,1.7+grove()*1.9,1.6+grove())
    tree.rotation.y=grove()*Math.PI;tree.updateMatrix()
    trees.setMatrixAt(index,tree.matrix);trees.setColorAt(index,paint.setHex(0x55744e).multiplyScalar(0.59+grove()*0.78))
  }
  coastalRows(scene,trees,8)
  scene.add(trees)
}

function siteShadows(land,sun,settings){
  const groups=new Map(),daylight=sun&&!settings.wet?1/Math.max(1,sun.y):0
  const driftEast=daylight?sun.x*daylight:0,driftSouth=daylight?sun.z*daylight:0
  function shade(east,south,rotation,width,length,height,level,alpha=.44){
    const zone=land.group(east,south)
    if(!groups.has(zone))groups.set(zone,{positions:[],colors:[],indices:[]})
    const {positions,colors,indices}=groups.get(zone),start=positions.length/3
    const cosine=Math.cos(rotation),sine=Math.sin(rotation)
    const castEast=height*driftEast,castSouth=height*driftSouth
    const spread=width+.46*Math.abs(castEast*cosine-castSouth*sine)
    const extent=length+.46*Math.abs(castEast*sine+castSouth*cosine)
    for(let row=0;row<=4;row++)for(let column=0;column<=4;column++){
      const across=(column-2)*spread*.355,along=(row-2)*extent*.355
      const horizontal=east+across*cosine+along*sine-castEast*.39
      const vertical=south+along*cosine-across*sine-castSouth*.39
      const site=start+row*5+column
      const opacity=(1-smooth(.45,2,Math.max(Math.abs(column-2),Math.abs(row-2))))*alpha
      positions.push(horizontal,(level??land.groundAt(horizontal,vertical))+.021,vertical)
      colors.push(.017,.022,.028,opacity*(settings.wet?.66:1))
      if(row&&column)indices.push(site-6,site-1,site-5,site-5,site-1,site)
    }
  }
  function draw(){
    const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    for(const [zone,{positions,colors,indices}] of groups){
      const buffer=new T.BufferGeometry()
      buffer.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      buffer.setAttribute('color',new T.Float32BufferAttribute(colors,4))
      buffer.setIndex(indices)
      zone.add(new T.Mesh(buffer,material))
    }
  }
  return {shade,draw}
}

function parkedAirliners(land,concourse,stand,detailed,rotation,scale=1,base=0){
  const positions=[],colors=[],indices=[],paint=new T.Color()
  function vertex([along,up,offset],tint){
    const [east,south]=stand(along,offset)
    positions.push(east,base+up*scale,south)
    paint.setHex(tint)
    colors.push(paint.r,paint.g,paint.b)
  }
  function panel(first,second,third,fourth,tint){
    const start=positions.length/3
    for(const corner of [first,second,third,fourth])vertex(corner,tint)
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  function shell(along,start,frames,segments,tint){
    for(const [index,[offset,up,radius,height=radius]] of frames.entries()){
      const ring=positions.length/3
      for(let sector=0;sector<segments;sector++){
        const angle=sector*2*Math.PI/segments
        vertex([along+radius*Math.cos(angle),up+height*Math.sin(angle),start+offset],tint)
        if(index){
          const current=ring+sector,next=ring+(sector+1)%segments
          indices.push(current-segments,next-segments,current,current,next-segments,next)
        }
      }
    }
  }
  function foil([root,up,front,back],[tip,rise,lead,trail],tint){
    panel([root,up,front],[root,up,back],[tip,rise,trail],[tip,rise,lead],tint)
  }
  const white=0xe3e1d6,gray=0xb8bfbe,dark=0x28353c
  for(const [gate,tail] of [[1,0x356588],[4,0xbe5942]]){
    const center=(gate-2.5)*25.2+4.15,start=23.1
    const floor=scale===1?.25:undefined
    land.shadows?.shade(...stand(center,start+18.8),rotation,36*scale,4.5*scale,3.6*scale,floor)
    land.shadows?.shade(...stand(center,start+17.2),rotation,6.4*scale,18*scale,3*scale,floor,.35)
    shell(center,start,[[0,3.59,.04],[.68,3.7,1,.83],[1.86,3.93,1.57,1.45],[3.24,4.12,1.85,1.86],[5.22,4.15,1.98],[27.8,4.15,1.98],[31.9,4.55,1.67,1.45],[35.2,5.08,.91,.71],[37.6,5.34,.18]],detailed?20:12,white)
    panel([center,5.6,start+26.7],[center,11.94,start+32.1],[center,11.94,start+34.42],[center,5.32,start+35.51],tail)
    for(const side of [-1,1]){
      const root=center+side*1.35,tip=center+side*17.05,engine=center+side*5.87
      land.shadows?.shade(...stand(center+side*11.74,start+20.65),rotation+side*.38,3.7*scale,11.91*scale,3.5*scale,floor,.28)
      foil([root,3.15,start+12.91,start+21.27],[tip,4.43,start+22.16,start+23.52],gray)
      foil([tip,4.43,start+22.16,start+23.52],[tip+side*.71,6.14,start+23,start+23.79],tail)
      foil([center,5.48,start+30.53,start+35.42],[center+side*6.15,6.36,start+34.18,start+35.84],gray)
      shell(engine,start+12.1,[[0,1.96,1.04],[.35,1.96,1.14],[2.85,1.96,.97],[4.07,1.96,.63]],detailed?12:8,white)
      shell(engine,start+12.1,[[0,1.96,1.03],[.26,1.96,.02]],detailed?12:8,dark)
      concourse(engine,start+15.37,3.11,.36,3.1,1.34,gray)
      concourse(center+side*3.27,start+18.61,1.73,.36,.42,2.3,gray)
      concourse(center+side*3.27,start+18.61,.76,.93,1.04,1.02,dark)
      panel([center,4.71,start+1.29],[center+side*1.67,4.71,start+2.74],[center+side*1.53,5.13,start+2.94],[center,5.13,start+1.69],dark)
      if(detailed)for(let window=0;window<38;window++){
        const distance=start+5.36+window*.603
        concourse(center+side*1.965,distance,4.51,.073,.31,.32,dark)
      }
    }
    concourse(center,start+5.12,1.57,.24,.33,1.91,gray)
    concourse(center,start+5.12,.63,.58,.74,.76,dark)
  }
  const jets=new T.BufferGeometry()
  jets.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  jets.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  jets.setIndex(indices);jets.computeVertexNormals()
  land.group(...stand(0,43)).add(new T.Mesh(jets,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})))
}

function airfieldWindsocks(scene,land,block,settings,locations){
  const socks=[]
  for(const [east,south] of locations){
    const ground=land.groundAt(east,south)
    for(let section=0;section<6;section++)block(east,ground+1.12*section+.54,south,.15,1.13,.15,section%2?0xe5e2d9:0xd4482c)
    block(east,ground+6.775,south,.11,.25,.11,0x777e83)
    const sock=new T.Group()
    sock.position.set(east,ground+6.84,south)
    // A swivel bridle carries the open mouth clear of the pole even when
    // the cloth hangs vertically. Bake the four stays into the same draw.
    const mouth=.64
    const curve=new T.CylinderGeometry(.16,.49,3.8,12,10,true).rotateZ(-Math.PI/2).translate(1.9+mouth,0,0)
    const vertices=curve.attributes.position,colors=[],tone=new T.Color()
    for(let index=0;index<vertices.count;index++){
      const offset=(vertices.getX(index)-mouth)/3.8
      vertices.setY(index,vertices.getY(index)-offset*offset*.47)
      tone.setHex(Math.round(offset*10)%4<2?0xea5626:0xfffbe7)
      colors.push(tone.r,tone.g,tone.b)
    }
    const xyz=Array.from(vertices.array),indices=Array.from(curve.index.array)
    const point=j=>[mouth,.49*Math.cos(j*Math.PI/6),.49*Math.sin(j*Math.PI/6)]
    const support=(a,b,radius)=>{
      const axis=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize()
      const side=new T.Vector3(Math.abs(axis.x)<.8?1:0,Math.abs(axis.x)<.8?0:1,0).cross(axis).normalize().multiplyScalar(radius)
      const up=axis.clone().cross(side)
      const start=xyz.length/3
      for(const end of [a,b])for(let k=0;k<4;k++){
        const direction=[side,up,side,up][k],sign=k<2?1:-1
        xyz.push(end[0]+direction.x*sign,end[1]+direction.y*sign,end[2]+direction.z*sign)
        colors.push(.22,.255,.27)
      }
      for(let k=0;k<4;k++){
        const p=start+k,q=start+(k+1)%4
        indices.push(p,q,p+4,q,q+4,p+4)
      }
    }
    for(let i=0;i<12;i++){
      support(point(i),point(i+1),.018)
      if(i%3===0)support([0,0,0],point(i),.014)
    }
    curve.deleteAttribute('uv');curve.deleteAttribute('normal')
    curve.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    curve.setIndex(indices)
    curve.clearGroups()
    curve.setAttribute('color',new T.Float32BufferAttribute(colors,3));curve.computeVertexNormals()
    sock.add(new T.Mesh(curve,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})))
    const animate=bindWindsock(sock.children[0],{clothEnd:vertices.count,mouth,length:3.8,droop:t=>.47*t*t,phase:south*.07,rate:settings.quality>.8?20:10})
    land.group(east,south).add(sock);socks.push({sock,animate})
  }
  const angle=-Math.atan2(rainfallWind.south,rainfallWind.east),update=scene.userData.update
  scene.userData.update=sim=>{
    update?.(sim)
    for(const {sock,animate} of socks){
      if(sim.settings?.race){
        sock.rotation.set(0,0,0)
        const range=(sim.x-sock.position.x)**2+(sim.z-sock.position.z)**2
        sock.visible=range<680*680
        if(sock.visible)animate(sim,range)
        continue
      }
      sock.visible=true
      animate(sim)
      const delay=(sim.clock??0)-sock.position.z*.07
      const sway=.16*Math.sin(delay*1.3)+.037*Math.sin(delay*4.61)
      sock.rotation.set(0,angle+sway,(settings.wet?-.08:-.22)+.091*Math.cos(delay*2.14),'YXZ')
    }
  }
}

function parkedHelicopter(land,east,south,yaw,paint){
  const graphite=0x282b31,aluminum=0xafb2b5,white=0xe8e9e4,glass=0x284158
  const positions=[],colors=[],indices=[],tint=new T.Color()
  function face(first,second,third,last,shade){
    const offset=positions.length/3
    tint.setHex(shade)
    for(const point of [first,second,third,last]){
      positions.push(...point);colors.push(tint.r,tint.g,tint.b)
    }
    indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3)
  }
  function skin(stations,segments,shade){
    const ring=([depth,center,width,height],index)=>{
      const angle=2*Math.PI*index/segments
      return [Math.sin(angle)*width,center+height*Math.cos(angle),depth]
    }
    for(let station=1;station<stations.length;station++)for(let index=0;index<segments;index++){
      const head=stations[station-1],tail=stations[station]
      face(ring(head,index),ring(head,index+1),ring(tail,index+1),ring(tail,index),shade(station,index))
    }
  }
  const fuselage=[[-2.98,1.18,0,0],[-2.7,1.19,.62,.45],[-2.23,1.33,.87,.78],[-1.53,1.42,.99,1.02],
    [-.85,1.44,1.03,1.04],[-.77,1.44,1.03,1.04],[.25,1.44,1.03,1.03],[.35,1.45,1.02,1.01],
    [1.31,1.53,.91,.88],[1.98,1.69,.67,.65],[2.57,1.84,.34,.37],[7.02,2.08,.11,.13],[7.21,2.08,0,0]]
  skin(fuselage,20,(station,index)=>{
    const side=Math.min(index,19-index)
    if(station>1&&station<=4&&side<6||[6,8].includes(station)&&side>1&&side<6)return glass
    if(side===6||station===10)return white
    return side>7&&station<10?graphite:paint
  })
  skin([[-.96,2.22,0,0],[-.56,2.34,.61,.33],[.22,2.38,.7,.46],[1.42,2.35,.53,.38],[2.27,2.08,.21,.18],[2.42,2.03,0,0]],12,
    (station,index)=>station===3&&(index===2||index===9)?graphite:white)
  function rod(start,end,radius,shade){
    const along=new T.Vector3().fromArray(end).sub(new T.Vector3().fromArray(start)).normalize()
    const axis=Math.abs(along.y)>.91?new T.Vector3(1,0,0):new T.Vector3(0,1,0)
    const lateral=axis.cross(along).normalize().multiplyScalar(radius)
    const point=(base,index)=>new T.Vector3().fromArray(base).add(lateral.clone().applyAxisAngle(along,index*Math.PI/3)).toArray()
    for(let index=0;index<6;index++)face(point(start,index),point(start,index+1),point(end,index+1),point(end,index),shade)
  }
  for(const side of [-1,1]){
    const edge=side*1.06
    rod([edge,.09,-1.97],[edge,.09,1.56],.087,graphite)
    rod([edge,.09,-1.97],[edge,.33,-2.36],.085,graphite)
    for(const depth of [-1.18,.94])rod([edge,.09,depth],[edge*.54,.79,depth],.057,aluminum)
    rod([side*.47,2.39,1.53],[side*.47,2.42,2.16],.151,graphite)
    face([0,2,5.47],[side*1.42,2.13,5.65],[side*1.42,2.13,6.07],[0,2,6.2],paint)
    face([side*.07,1.36,6.81],[side*.07,1.36,7.1],[side*.07,3.39,7.45],[side*.07,3.39,6.94],white)
    face([side*.07,2.04,6.18],[side*.07,2.07,7.19],[side*.07,3.09,7.4],[side*.07,3.09,6.75],paint)
  }
  rod([0,2.63,0],[0,3.29,0],.12,graphite)
  rod([0,3.19,0],[0,3.31,0],.35,aluminum)
  for(let blade=0;blade<4;blade++){
    const angle=.28+blade*Math.PI*.5
    const tip=(length,width)=>[length*Math.cos(angle)-width*Math.sin(angle),3.24-.0051*length*length,length*Math.sin(angle)+width*Math.cos(angle)]
    face(tip(.17,-.09),tip(5.28,-.16),tip(5.28,.12),tip(.17,.09),graphite)
    face(tip(5.28,-.16),tip(5.59,-.16),tip(5.59,.11),tip(5.28,.12),0xedbf36)
  }
  rod([0,2.23,7.04],[.32,2.23,7.04],.08,aluminum)
  for(let blade=0;blade<3;blade++){
    const angle=blade*Math.PI*2/3+.34
    const tip=(length,width)=>[.31,2.23+length*Math.cos(angle)-width*Math.sin(angle),7.04+length*Math.sin(angle)+width*Math.cos(angle)]
    face(tip(0,-.08),tip(.93,-.08),tip(.93,.07),tip(0,.07),graphite)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  const height=(across,along)=>land.groundAt(east+across*Math.cos(yaw)+along*Math.sin(yaw),south-across*Math.sin(yaw)+along*Math.cos(yaw))
  mesh.position.set(east,height(0,0),south)
  mesh.rotation.set(Math.atan2(height(0,-1.8)-height(0,1.8),3.6),yaw,Math.atan2(height(1,0)-height(-1,0),2),'YXZ')
  land.group(east,south).add(mesh)
}

function silverstoneAirfield(scene,land,block,settings){
  airfieldWindsocks(scene,land,block,settings,[[234,105],[990,-135]])
  parkedHelicopter(land,218.5,110.5,-.82,0xe9b32c)
  const angle=Math.atan2(102,212),cosine=Math.cos(angle),sine=Math.sin(angle)
  for(const side of [-1,1])for(let mark=-110;mark<=110;mark+=22){
    const east=978+side*18.6*cosine+mark*sine,south=-83-side*18.6*sine+mark*cosine
    if(land.clearance(east,south)<48**2)continue
    const ground=land.groundAt(east,south)
    block(east,ground+.13,south,.53,.34,1.22,0xedebd8,angle)
    block(east,ground+.36,south,.48,.15,1.07,0xd4542b,angle)
  }
  if(settings.quality>.8)for(const [center,station,radius] of [[218.5,110.5,5.8],[970,-100,8.1]]){
    for(let step=0;step<8;step++){
      const east=center+radius*Math.sin(step*Math.PI/4),south=station+radius*Math.cos(step*Math.PI/4)
      const ground=land.groundAt(east,south)
      block(east,ground+.08,south,.28,.21,.28,0x62645c)
      block(east,ground+.23,south,.18,.11,.18,0x8bd6a7)
    }
  }
}

function castelletAirport(scene,land,block,settings){
  const white=0xe5e2d9,glass=0x405568,roof=0xa8afb2,trim=0x43525f
  airfieldWindsocks(scene,land,block,settings,[[221,-113],[227,998]])
  parkedHelicopter(land,378,123,1.44,0xcb3a32)
  if(settings.quality>.8)for(let depth=-413;depth<1190;depth+=8){
    const east=200+depth*.0068
    if(land.clearance(east,depth)<78**2)continue
    const level=land.groundAt(east,depth)
    block(east,level+1.29,depth,.17,2.73,.17,trim)
    for(const offset of [.84,2.36])block(east,level+offset,depth+4,.074,.069,8.2,trim)
  }
  for(const [station,scale] of [[508,.48],[637,.57],[814,.51]]){
    const level=land.groundAt(405,station)
    const stand=(along,offset)=>[428-offset*scale,station+along*scale]
    const part=(along,offset,height,length,width,rise,color)=>{
      const [east,south]=stand(along,offset)
      block(east,level+height*scale,south,width*scale,rise*scale,length*scale,color)
    }
    parkedAirliners(land,part,stand,settings.quality>.8,0,scale,level)
    const parking=station+4.15*scale
    block(419,level+.65,parking,2.1,.66,4.54,0xf1bc49)
    block(419,level+1.37,parking+.94,1.92,.82,1.82,glass)
    block(419,level+1.85,parking+.94,2.03,.14,1.91,white)
    for(const side of [-1,1])block(419,level+.3,parking+1.52*side,2.26,.63,.67,0x292d2f)
    for(let cart=0;cart<2;cart++){
      const depth=parking-4.25-cart*2.76
      block(419,level+.39,depth,1.81,.47,2.29,trim)
      block(419,level+1.12,depth,1.65,1.01,2.13,0xc2c3bd)
      block(419,level+.48,depth+1.41,.11,.1,.8,0xe2af42)
    }
  }
  for(const [east,south,width,length,rise] of [[421,232,20,43,8],[422,287,20,45,8],[457,521,30,90,11],[460,638,35,80,12],[469,819,49,110,14]]){
    const level=land.groundAt(east,south),front=east-width*.5
    land.shadows?.shade(east,south,0,width,length,rise)
    block(east,level+rise*.5-.56,south,width,rise+1.05,length,white)
    block(east,level+rise,south,width+1.1,.43,length+1.32,roof)
    block(front-.35,level+rise-.76,south,1,1.2,length+.12,trim)
    const doors=length>50?3:2,bay=length/doors
    for(let index=0;index<doors;index++){
      const center=south-length*.5+bay*(index+.5)
      block(front-.13,level+rise*.39,center,.29,rise*.81,bay-1.72,0x8a9193)
      block(front-.3,level+rise*.62,center,.08,.91,bay-2.1,glass)
      if(!settings.quality||settings.quality<=.8)continue
      for(let pane=-2;pane<=2;pane++)block(front-.37,level+rise*.4,center+pane*bay/6,.1,rise*.79,.13,white)
      block(east,level+rise+.29,center,2.3,.33,bay*.73,0xc5d0d4)
    }
  }
  const base=land.groundAt(426,392)
  land.shadows?.shade(426,392,0,19,63,8)
  block(426,base+2.99,386,18,7.6,62,white)
  block(417,base+4.6,386,.58,2.15,60,glass)
  block(426,base+6.84,386,21,.48,64,roof)
  block(449,base+2.7,413,39,6.8,17,0xcfcfc7)
  block(449,base+6.19,413,41,.52,18,trim)
  block(422,base+10.5,388,9.2,8,8.8,0xa5a9a5)
  block(422,base+14.46,388,13.3,.72,13.3,white)
  block(422,base+16.28,388,11.8,3.12,11.8,glass)
  block(422,base+17.97,388,13.5,.45,13.5,trim)
  for(const offset of [-4.7,4.7])block(422+offset,base+20.3,388,.14,5.2,.14,white)
  for(let station=446;station<913;station+=78){
    const level=land.groundAt(433,station)
    block(433,level+6.84,station,.27,13.75,.27,0x676f78)
    block(432.56,level+13.69,station,1.31,.58,2.31,white)
  }
}

function daytonaTerminal(land,block,settings){
  const {axis,point,apron}=land.site
  const heading=-axis.yaw,glass=0x3e6374,metal=0xa3abaa,concrete=0xd5d0ba,trim=0xf2efe1
  const detailed=settings.quality>.8
  function slab(station,depth,up,span,width,height,tint){
    const [east,south]=point(station,-depth)
    block(east,up,south,width,height,span,tint,heading)
  }
  function wing(station,depth,span,width,angle){
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const stand=(forward,offset)=>point(station+forward*cosine+offset*sine,-depth+forward*sine-offset*cosine)
    const part=(forward,offset,up,length,breadth,height,shade)=>{
      const [east,south]=stand(forward,offset)
      block(east,up,south,breadth,height,length,shade,heading+angle)
    }
    land.shadows?.shade(...stand(0,0),heading+angle,width+2.1,span+3,8.7,.25,.53)
    part(0,0,1.42,span,width,5.8,concrete)
    part(0,0,4.13,span+.8,width+.81,.52,trim)
    part(0,0,6.35,span-.63,width-.5,4.15,glass)
    part(0,0,8.7,span+2.5,width+3.7,.82,trim)
    part(0,0,9.28,span+1.4,width+.9,.43,metal)
    for(let index=0;index<6;index++)part((index-2.5)*span/7,0,9.96,3.7,5.6,1.28,0xbfc2bb)
    const spacing=detailed?5.5:11
    for(let offset=spacing*.5-span/2;offset<span/2;offset+=spacing){
      part(offset,-width*.5,6.44,.41,.36,4.7,trim)
      part(offset,-width*.5-2.2,2.01,.67,.67,5.3,metal)
    }
    part(0,-width*.5-2.63,4.5,span+.8,6.42,.38,trim)
    return {part,stand}
  }
  slab(apron.station,apron.depth,-.71,apron.span,apron.width,1.92,0x8e908b)
  wing(362,294,151,42,.38)
  const {part:concourse,stand}=wing(321,376,159,18,.38)
  wing(351,335,22,63,.38)
  parkedAirliners(land,concourse,stand,detailed,heading+.38)
  for(let gate=0;gate<6;gate++){
    const forward=(gate-2.5)*25.2
    concourse(forward,18,5.83,3.8,20,3.46,0xbfc6c4)
    concourse(forward,18,6.13,3.84,19,1.1,glass)
    concourse(forward,27,5.46,4.6,4.33,4.63,0x777e80)
    concourse(forward,25,2.14,1.15,1.15,4.31,metal)
    if(detailed){
      concourse(forward+4.15,43,.27,.17,39,.04,0xe0c467)
      concourse(forward+4.15,28.22,.27,3.88,.17,.04,0xf3ebd5)
    }
  }
  for(let station=179;station<=539;station+=60){
    slab(station,236,8.42,.3,.3,16.52,metal)
    slab(station,236,16.76,3.6,.75,.66,trim)
    if(detailed)for(const side of [-1,1])slab(station+side*.89,235.6,16.71,1.31,.16,.51,glass)
  }
  for(let depth=0;depth<4;depth++){
    const station=498+depth*46
    slab(station,391,3.74,38,51,9.8,concrete)
    slab(station,391,8.7,39.3,52,.65,trim)
    slab(station,365.5,3.13,29,.26,6.3,0x5f7078)
    if(detailed)for(let section=-2;section<=2;section++)slab(station+section*5.6,365.27,3.18,.19,.27,6.4,metal)
  }
}

function lloydBoardwalk(land,block,settings){
  const {axis,point}=land.site,angle=-axis.yaw
  const level=land.shoreline+2.28
  for(let station=-460;station<=380;station+=12){
    const [east,south]=point(station,260)
    const base=Math.min(land.groundAt(east,south),land.shoreline-.2)
    block(east,(level+base)/2,south,4.8,level-base,12.04,0xb2aa96,angle)
    const [edge,depth]=point(station,257.89)
    block(edge,level+.86,depth,.08,.09,12.07,0xc7d2cf,angle)
    block(edge,level+.39,depth,.06,.07,12.07,0x7e8d87,angle)
    for(const step of settings.quality>.8?[-6,-3,0,3]:[-6,0]){
      const [side,along]=point(station+step,257.89)
      block(side,level+.43,along,.085,.94,.085,0xd5d9cd,angle)
    }
    if((station+460)%60===0){
      block(east,level+2.48,south,.15,5,.15,0x697471,angle)
      block(east,level+4.98,south,.72,.18,.72,0xf3eee4,angle)
    }
  }
  for(let row=0;row<5;row++){
    const [east,south]=point(-382+row*170,302)
    campsite(land,block,settings,{east,south,angle},row+1)
  }
}

export const outerLoopCamp={east:694,south:1234,angle:.08,lanes:3,pitches:1}

function watkinsOutbuildings(land,block,settings){
  const buildings=[
    [135,206,121,21,-.66,5.6],[314,52,38,31,.119,6.8],[291,-142,35,17,-.054,4.6],
    [193,-114,7,7,.052,3.3],[289,-7,17,9,.068,3.7],[309,126,13,8,.076,3.7],
    [149,143,13,8,.079,3.7],[151,274,19,13,.055,4.1],[325,249,20,10,.097,3.8]
  ]
  land.footprints=[]
  for(const [east,south,width,depth,angle,height] of buildings){
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const point=(across,along)=>[east+across*cosine+along*sine,south+along*cosine-across*sine]
    const bays=Math.max(1,Math.round(width/6.1)),unit=width/bays
    let bottom=Infinity,top=-Infinity,near=Infinity
    for(let sample=0;sample<=bays;sample++)for(const side of [-1,1]){
      const location=point(sample*unit-width*.5,side*depth*.5)
      const base=land.groundAt(...location)
      bottom=Math.min(bottom,base);top=Math.max(top,base);near=Math.min(near,land.clearance(...location))
    }
    if(near<56**2||top-bottom>height*1.13)continue
    const floor=top+.13,roof=floor+height
    const part=(across,level,along,span,rise,run,shade)=>{
      const [horizontal,vertical]=point(across,along)
      block(horizontal,level,vertical,span,rise,run,shade,angle)
    }
    for(let cell=0;cell<bays;cell+=3){
      const count=Math.min(3,bays-cell),anchor=point((cell+count*.5)*unit-width*.5,0)
      land.footprints.push([...anchor,cosine,sine,unit*count*.5+1.6,depth*.5+1.6])
    }
    land.shadows?.shade(east,south,angle,width,depth,height)
    for(const side of [-1,1])for(const lateral of [false,true]){
      const length=lateral?depth:width,count=Math.ceil(length/5.5),step=length/count
      const offset=side*((lateral?width:depth)*.5+.04)
      const grade=station=>land.groundAt(...(lateral?point(offset,station):point(station,offset)))
      let begin=grade(-length*.5)
      for(let segment=0;segment<count;segment++){
        const center=(segment+.5)*step-length*.5,end=grade(center+step*.5)
        const footing=Math.min(floor-.22,Math.min(begin,grade(center),end)-.22)
        part(lateral?offset:center,(footing+floor)*.5,lateral?center:offset,lateral?.2:step,floor-footing,lateral?step:.2,0x757778)
        begin=end
      }
    }
    part(0,floor+height*.5,0,width,height,depth,0xcdccc1)
    part(0,roof+.18,0,width+.85,.36,depth+.9,0x676e77)
    part(0,roof-.33,0,width+.19,.51,depth+.24,0x406888)
    for(const side of [-1,1])for(let bay=0;bay<bays;bay++){
      const center=(bay+.5)*unit-width*.5
      const garage=width>30&&side>0
      const aperture=garage?height*.79:1.23,level=floor+(garage?aperture*.5:height*.56)
      const span=unit*(garage?.79:.69),face=side*(depth*.5+.074)
      part(center,level,face,span,aperture,.15,garage?0x848b8f:0x3d525c)
      if(settings.quality<=.8)continue
      part(center,level+aperture*.5+.07,face+side*.11,span+.24,.14,.48,0x9b9d9a)
      part(center,level,face+side*.09,span,.09,.07,0xb5b7b6)
      part(center,level,face+side*.09,.092,aperture,.07,0xd8d5c9)
      if(bay%2===0){
        const drain=center-unit*.47,run=unit*Math.min(2,bays-bay)
        part(drain+run*.5,roof-.13,face+side*.23,run,.14,.18,0x777f86)
        const base=land.groundAt(...point(drain,face+side*.17))-.04
        part(drain,(roof+base)*.5,face+side*.17,.14,roof-base,.16,0x8f9898)
      }
      if(side>0&&bay%3===0){
        part(center,roof+.61,0,1.87,.55,1.68,0xb9bbb2)
        part(center,roof+.92,0,1.37,.092,1.18,0x575e63)
      }
    }
  }
}

function campsite(land,block,settings,site,waterfrontRow=0){
  const {east,south,angle}=site,cosine=Math.cos(angle),sine=Math.sin(angle)
  const random=generator(site.pitches?1+siteSeed(east,south,453799)%2147483646:453799+waterfrontRow*291),palette=[0x93886e,0x7b9174,0x497083,0xc68a42,0x5c6454,0xc35337]
  const detailed=settings.quality>.8,positions=[],colors=[],faces=[],tone=new T.Color()
  const lanes=site.lanes??(waterfrontRow?1:3),pitches=site.pitches??6
  for(let lane=-lanes;lane<=lanes;lane++)for(let pitch=-pitches;pitch<=pitches;pitch++){
    if(random()<.21||pitch===0)continue
    const across=lane*15+random()*2.6,along=pitch*12.9+random()*2
    const center=east+across*cosine+along*sine,depth=south+along*cosine-across*sine
    if(land.clearance(center,depth)<65**2||land.waterAt(center,depth)>.015||land.site?.onRoad?.(center,depth))continue
    const base=land.groundAt(center,depth),rotation=angle+random()*.33-.165
    const cos=Math.cos(rotation),sin=Math.sin(rotation),shade=palette[Math.floor(random()*palette.length)]
    const point=(offset,up,forward)=>[center+offset*cos+forward*sin,base+up,depth+forward*cos-offset*sin]
    const part=(offset,up,forward,width,height,length,tint)=>block(...point(offset,up,forward),width,height,length,tint,rotation)
    let high=-Infinity,low=Infinity
    for(const edge of [-3,3])for(const end of [-4,4]){
      const [horizontal,,vertical]=point(edge,0,end),level=land.groundAt(horizontal,vertical)
      high=Math.max(high,level);low=Math.min(low,level)
    }
    if(high-low>.64)continue
    if(random()<(waterfrontRow?.93:site.pitches?.81:.51)){
      if(waterfrontRow)land.site.camper?.(center,depth,base,shade)
      land.shadows?.shade(center,depth,rotation,2.81,6.79,1.1)
      const [canopyEast,,canopySouth]=point(2.83,0,-.56)
      land.shadows?.shade(canopyEast,canopySouth,rotation,3.1,4.98,2.54,null,.24)
      part(0,1.62,0,2.46,2.48,6.52,0xe2e2d8)
      part(0,.42,0,2.37,.42,6.33,0x393e3d)
      part(0,2.91,-.52,1.24,.32,1.65,0xc7c5b7)
      part(0,1.88,3.28,2.22,1.19,.07,0x344854)
      part(0,1.95,-3.27,1.72,.77,.06,0x394749)
      for(const side of [-1,1]){
        part(side*1.23,1.17,0,.05,.31,6.36,shade)
        for(const axle of [-2.11,2.11]){
          const [wheelEast,,wheelSouth]=point(side*1.17,0,axle)
          const hub=land.groundAt(wheelEast,wheelSouth)+.414
          block(wheelEast,hub,wheelSouth,.33,.87,.87,0x252627,rotation,'wheel')
          if(detailed)block(wheelEast+side*.17*cos,hub,wheelSouth-side*.17*sin,.037,.49,.49,0xb8b9af,rotation,'wheel')
        }
        for(const offset of [-1.77,.17,2.22])part(side*1.24,1.96,offset,.05,.87,1.42,0x36474d)
        if(detailed){
          part(side*.94,.81,3.28,.41,.19,.08,0xffeac7)
          part(side*1.07,.82,-3.28,.19,.57,.08,0xa13d32)
          part(side*1.39,1.84,2.89,.32,.23,.14,0x2c343a)
        }
      }
      if(detailed){
        part(2.77,2.54,-.56,3.1,.1,4.98,shade)
        part(4.29,2.47,-.56,.065,.19,4.98,shade)
        part(0,.88,3.28,1.29,.38,.08,0x303c41)
        part(0,.72,-3.28,.48,.14,.06,0xd7d7ca)
        const localGround=(offset,forward)=>{
          const [horizontal,,vertical]=point(offset,0,forward)
          return land.groundAt(horizontal,vertical)-base
        }
        for(const end of [-2.93,1.81]){
          const [legEast,top,legSouth]=point(4.22,2.55,end)
          const footing=base+localGround(4.22,end)
          if(footing>=top)continue
          block(legEast,(footing+top)*.5,legSouth,.074,top-footing,.074,0xe1e2db,rotation)
          block(legEast,footing+.05,legSouth,.21,.13,.21,0x3d4341,rotation)
        }
        if(land.clearance(center,depth)<205**2){
          const table=localGround(2.84,-.54)+.76
          part(2.84,table,-.54,1.42,.078,.76,0xd7d4bb)
          for(const edge of [-1,1]){
            const offset=2.84+.55*edge
            for(const forward of [-.8,-.28]){
              const ground=localGround(offset,forward)
              part(offset,(table+ground)*.5,forward,.053,Math.max(.06,table-ground),.053,0x716d62)
            }
            const center=-.54+edge*.83,seat=localGround(2.8,center)+.43
            part(2.8,seat,center,.59,.08,.51,shade)
            part(2.8,seat+.27,center+edge*.24,.59,.52,.054,shade)
            for(const leg of [2.57,3.03])part(leg,seat-.23,center,.045,.49,.44,0x464b4b)
          }
          const cooler=localGround(2.05,-2.5)
          part(2.05,cooler+.205,-2.5,.69,.42,.42,0x325776)
          part(2.05,cooler+.44,-2.5,.72,.065,.45,0xe3e3d8)
          const [tableEast,,tableSouth]=point(2.84,0,-.54)
          land.shadows?.shade(tableEast,tableSouth,rotation,1.51,2.12,.44,null,.22)
        }
      }
      continue
    }
    const segments=detailed?16:9,height=1.73+random()*.89,radius=1.81+random()*.74
    land.shadows?.shade(center,depth,rotation,radius*1.96,radius*2.56,height*.46)
    for(let row=0;row<=4;row++){
      const latitude=row*Math.PI/8
      for(let column=0;column<=segments;column++){
        const azimuth=column*Math.PI*2/segments,reach=radius*Math.cos(latitude)
        const index=positions.length/3,previous=index-segments-1
        positions.push(...point(reach*Math.sin(azimuth),height*Math.sin(latitude)-.32,reach*1.31*Math.cos(azimuth)))
        tone.setHex(row===4?0xe7dfbe:shade).multiplyScalar(.67+.1*row)
        colors.push(tone.r,tone.g,tone.b)
        if(row&&column)faces.push(previous-1,previous,index,index,index-1,previous-1)
      }
    }
    const panels=detailed?6:4
    for(let stripe=0;stripe<=5;stripe++){
      const level=stripe*.213,opening=.77*Math.sqrt(1-Math.max(0,(level-.66)/.42)**2)
      for(let sector=0;sector<=panels;sector++){
        const across=(2*sector/panels-1)*opening
        const depth=1.31*radius*Math.sqrt(1-level**2*.63-(across/radius)**2)+.031
        const index=positions.length/3,previous=index-panels-1
        positions.push(...point(across,height*level*.794-.32,depth))
        tone.setHex(stripe===5||sector===0||sector===panels?0xc0b396:0x1d3337)
        colors.push(tone.r,tone.g,tone.b)
        if(stripe&&sector)faces.push(previous-1,previous,index,index,index-1,previous-1)
      }
    }
  }
  if(!faces.length)return
  const tents=new T.BufferGeometry()
  tents.setAttribute('position',new T.Float32BufferAttribute(positions,3));tents.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  tents.setIndex(faces);tents.computeVertexNormals()
  land.tentPaint??=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  land.group(east,south).add(new T.Mesh(tents,land.tentPaint))
}

export function cityscape(scene,land,path,settings){
  const {track}=path
  const random=generator(8916),batches=new Map(),palette=new Map(),matrix=new T.Object3D()
  function block(east,up,south,width,height,depth,tint,angle=0,finish='solid'){
    const zone=track.id==='CA'||track.id==='AZ'||track.id==='GB'||track.id==='FR'||track.id==='FR2'||track.id==='US7'||track.id==='US5'||land.camps?land.group(east,south):scene
    if(!batches.has(finish))batches.set(finish,new Map())
    const groups=batches.get(finish)
    if(!groups.has(zone))groups.set(zone,[])
    if(!palette.has(tint))palette.set(tint,new T.Color(tint))
    groups.get(zone).push(east,up,south,width,height,depth,angle,tint)
  }
  if((track.id==='FR'||track.id==='FR2'||track.id==='US7'||track.id==='US5'||land.camps)&&settings.quality>.8)land.shadows=siteShadows(land,scene.userData.sunOffset,settings)
  if(track.id==='US5'){
    watkinsOutbuildings(land,block,settings)
    campsite(land,block,settings,outerLoopCamp)
  }
  if(track.id==='FR2')castelletAirport(scene,land,block,settings)
  if(track.id==='GB')silverstoneAirfield(scene,land,block,settings)
  if(land.camps)for(const camp of land.camps)campsite(land,block,settings,camp)
  if(track.id==='FR')campsite(land,block,settings,land.site)
  if(track.id==='US7'){
    daytonaTerminal(land,block,settings)
    lloydBoardwalk(land,block,settings)
    lakeFringe(scene,land,settings,land.site)
  }
  land.shadows?.draw()
  const contact=track.id==='MC'&&settings.quality>.8?harborContact(scene,land,settings):null
  if(track.id==='MC'){
    land.footprints=terraces(scene,land,block,settings,contact)
    harborResidences(land,block,settings)
    palaceCypresses(scene,land,settings,contact)
    const clubGap=yachtClub(land,block,settings,contact)
    quay(scene,path,block,land,settings,contact,clubGap)
    retainingWall(scene,path,block,land,settings)
  }
  if(track.id==='AE'){
    yasWalk(scene,land,path,block,settings)
    yasSlips(land,block,settings)
  }
  if(land.marina){
    const berths=track.id==='MC'?hercules(scene,block,land.shoreline,random,settings,land.docks,contact):land.berths
    if(track.id==='MC'){
      offshoreBoats(land,berths)
      portLiner(scene,land,settings,contact)
    }
    const wash=contact??(settings.quality>.8&&berths.length?harborContact(scene,land,settings,'yacht-water-contact'):null)
    yachtBasins(scene,land,berths,settings,wash)
    wash?.draw()
  }
  if(track.id==='AZ'||track.id==='CN')towers(scene,track.id==='AZ',land,block,settings)
  if(track.id==='AZ')bakuQuay(land,block,settings)
  if(track.id==='CN'){
    jiadingLodges(scene,land,block,settings)
    for(const [start,end,depth,slope] of [[-391,-60,-107,.011],[77,271,-121,.019]]){
      for(let east=start;east<end;east+=31){
        if(Math.abs(east+227)<12)continue
        const south=depth+(east-start)*slope,level=land.groundAt(east,south)
        block(east,level+.25,south,.52,.84,.52,0x747a7b)
        block(east,level+3.65,south,.16,7.35,.16,0xa6adad)
        block(east,level+7.32,south+.78,.18,.16,1.82,0xa6adad)
        block(east,level+7.23,south+1.63,.53,.25,1.12,0xe2dfd8)
      }
    }
    for(const [offset,steps] of [[-99,6],[-54,8],[66,10],[114,7]]){
      const south=-465-40*random()
      for(let step=0;step<steps;step++){
        const span=31-step*1.52
        block(offset-890,step*11.3,south,span,11.38,span*1.17,0x87a5bb,0.28,'glass')
        block(offset-890,step*11.3+5.6,south,span+1,1.37,span*1.17+1,0xdad8cc,0.28)
      }
      const top=steps*11.3-5
      block(offset-890,top+1.2,south,14,2.4,12,0xb5b8b9,0.28)
      block(offset-890,top+8,south,0.87,16,0.87,0x919799)
    }
  }
  if(track.id==='SG'){
    bayWalk(scene,land,path,block,settings)
    helixBridge(scene,land,path,settings)
    bayGardens(scene,block,settings)
    bayPavilions(scene,block,settings)
    artScience(scene,block,settings)
  }
  if(track.id==='CA'){
    expoPavilions(scene,land,block,settings)
    rowingBasin(land,block,settings)
  }
  if(track.id==='AU'){
    albertBoathouse(scene,land,block,settings)
    lakeFringe(scene,land,settings)
  }
  if(['BR','AR','BR2','JP','US','US5','US9','IT2','MY','CN'].includes(track.id))lakeFringe(scene,land,settings,land.site)
  if(track.id==='US4'||track.id==='US6'){
    const {axis,across,along,greens}=land.site
    for(const [width,depth] of greens){
      const east=axis.x+width*across-depth*along,south=axis.z+width*along+depth*across
      if(land.clearance(east,south)<49**2||land.waterAt(east,south)>.21)continue
      const ground=land.groundAt(east,south)
      block(east,ground+1.07,south,.053,2.36,.053,0xf9f9e5)
      block(east+.26,ground+2.09,south,.51,.32,.052,0xe64427)
      block(east,ground+.48,south,.063,.57,.063,0x353833)
    }
  }
  if(track.id==='US2')miamiClub(scene,land,block,settings)
  if(track.id==='SA')cornicheStone(scene,land,settings,block)
  if(track.id==='RU'){
    medalsPlaza(scene,land,block,settings)
    iceDome(scene,land,block,settings)
    fishtStadium(land,block,settings)
  }
  for(const [finish,groups] of batches){
    let material
    const terrace=track.id==='MC'&&finish==='stone'&&settings.quality>.8
    if(finish==='solid'||finish==='wheel')material=land.solidPaint??=new T.MeshLambertMaterial()
    else if(finish==='buttress')material=buttressFinish(settings)
    else if(finish==='downpipe')material=new T.MeshStandardMaterial({metalness:.44,roughness:settings.wet?.24:.48})
    else if(terrace)material=terraceFinish(settings)
    else material=new T.MeshStandardMaterial({map:finish==='stone'?masonry():skin(finish==='residence'),roughness:0.5,metalness:finish==='glass'?0.23:0.03})
    if(!terrace&&(finish==='residence'||finish==='stone')){
      const mapping=finish==='stone'?'vMapUv*=vec2(stretch,length(instanceMatrix[1].xyz))/vec2(13.,11.);':`
          float windows=max(1.,floor(stretch/2.45+.5));
          float levels=max(1.,floor(length(instanceMatrix[1].xyz)/3.06+.5));
          float start=floor(fract(dot(instanceMatrix[3].xz,vec2(.022,.097)))*12.);
          vMapUv=(vMapUv*vec2(windows,levels)+vec2(start,0.))/vec2(12.,16.);`
      const glazed=finish==='residence'&&settings.quality>.8
      material.customProgramCacheKey=()=>glazed?'terrace-recess':`terrace-${finish}`
      material.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
          float stretch=abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz);
          ${mapping}`)
        if(glazed)terraceGlazing(shader,settings)
      }
    }
    let geometry
    if(finish==='wheel')geometry=new T.CylinderGeometry(.5,.5,1,settings.quality>.8?14:8).rotateZ(Math.PI/2)
    else if(finish==='downpipe')geometry=new T.CylinderGeometry(.5,.5,1,settings.quality>=2?12:8)
    else if(!terrace)geometry=land.blockShape??=new T.BoxGeometry()
    for(const [zone,batch] of groups){
      if(terrace){
        geometry=new T.BoxGeometry()
        terraceFooting(geometry,batch,land)
      }
      const mesh=new T.InstancedMesh(geometry,material,batch.length/8)
      if(terrace){mesh.name='monaco-terrace-foundation';mesh.receiveShadow=true}
      if(finish==='residence'){mesh.name='monaco-residence';mesh.receiveShadow=settings.quality>.8}
      if(finish==='buttress'||finish==='downpipe'){
        mesh.name=`monaco-${finish}`
        mesh.receiveShadow=true
      }
      for(let start=0;start<batch.length;start+=8){
        matrix.position.fromArray(batch,start);matrix.scale.fromArray(batch,start+3)
        matrix.rotation.y=batch[start+6];matrix.updateMatrix()
        mesh.setMatrixAt(start/8,matrix.matrix);mesh.setColorAt(start/8,palette.get(batch[start+7]))
      }
      zone.add(mesh)
    }
  }
}
