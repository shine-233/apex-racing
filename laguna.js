import {Vector3} from 'three'
import {mappedCourse} from './mapped-course.js'
import {elevations} from './laguna-heights.js'
import {addLagunaDetails} from './laguna-detail.js'

const centerline=[
  0,0,0,-154,-17,-446,-326,-1898,-370,-2056,-424,-2209,-467,-2308,-547,-2449,-627,-2569,-849,-2876,-1057,-3155,-1109,-3219,
  -1420,-3609,-1613,-3850,-1688,-3929,-1752,-3971,-1807,-3992,-1864,-4005,-1926,-4007,-1992,-3995,-2063,-3969,-2133,-3922,
  -2195,-3859,-2246,-3791,-2284,-3726,-2304,-3659,-2307,-3594,-2303,-3533,-2284,-3474,-2260,-3417,-2228,-3370,-2182,-3333,
  -1913,-3141,-1832,-3076,-1688,-2947,-1579,-2836,-1454,-2692,-1341,-2542,-1294,-2472,-1253,-2413,-1153,-2232,-1020,-1962,
  -948,-1816,-926,-1762,-908,-1706,-898,-1648,-897,-1591,-905,-1534,-920,-1476,-942,-1420,-972,-1369,-1008,-1321,
  -1050,-1279,-1097,-1245,-1149,-1216,-2375,-697,-2659,-577,-2911,-471,-3031,-432,-3155,-415,-3257,-420,-3338,-437,-3404,-458,
  -3489,-505,-3553,-550,-3615,-613,-4386,-1501,-4473,-1609,-4546,-1709,-4663,-1893,-4748,-2046,-4831,-2220,-4926,-2461,
  -5269,-3380,-5363,-3631,-5456,-3881,-5532,-4086,-5553,-4142,-5580,-4196,-5611,-4246,-5647,-4291,-5689,-4331,-5733,-4366,
  -5781,-4397,-5834,-4424,-5889,-4445,-5947,-4459,-6007,-4465,-6064,-4462,-6119,-4456,-6174,-4445,-6228,-4428,-6283,-4411,
  -6337,-4387,-6387,-4360,-6435,-4333,-6479,-4304,-6535,-4263,-6627,-4182,-6883,-3939,-7587,-3191,-8159,-2623,-8248,-2534,
  -8385,-2391,-8584,-2183,-8683,-2078,-8791,-1968,-8816,-1930,-8836,-1890,-8849,-1846,-8851,-1802,-8846,-1758,-8791,-1380,
  -8738,-1074,-8718,-977,-8695,-897,-8669,-819,-8631,-715,-8597,-636,-8515,-466,-8415,-286,-8290,-96,-8159,89,-7983,327,
  -7846,517,-7740,680,-7553,967,-7423,1152,-7293,1319,-7060,1597,-6972,1708,-6908,1809,-6863,1902,-6804,2037,-6712,2290,
  -6665,2446,-6637,2510,-6604,2555,-6564,2592,-6513,2618,-6455,2622,-6398,2604,-6320,2559,-6257,2520,-6205,2497,-6151,2485,
  -6091,2488,-6034,2505,-5984,2534,-5872,2633,-5733,2778,-5624,2905,-5523,3050,-5448,3191,-5378,3308,-5291,3421,-5210,3508,
  -5080,3632,-4952,3732,-4851,3787,-4751,3824,-4634,3849,-4531,3861,-4428,3860,-4355,3850,-4283,3828,-4199,3791,-4140,3754,
  -4076,3691,-3777,3315,-3674,3179,-3296,2671,-3118,2432,-2963,2224,-2927,2179,-2886,2135,-2843,2096,-2792,2064,-2738,2040,
  -2681,2021,-2624,2011,-2565,2008,-2505,2015,-2451,2026,-2398,2046,-2343,2068,-1851,2310,-1147,2653,-880,2783,-580,2929,
  -320,3056,-278,3076,-223,3102,-166,3123,-138,3127,-107,3125,-80,3118,-51,3103,-26,3083,-6,3060,7,3036,16,3002,22,2952,19,2877,0,2491
]

function override(keys,origin){
  const entry=283.65
  // Keep the 450 ft / 59 ft drop and the 109 ft descent to Rainey. The
  // short right kink before T8 rolls over a broad brow. At the second apex
  // the grade eases out of the 18% chute rather than changing at a hard seam.
  const corkscrew=[
    [2371,283.31,.048],[2383,283.77,.026],[2398,283.96,0],
    [2418,283.82,-.008],[2441,entry,-.005],[2450,283.49,-.037],
    [2465,282.4,-.12],[2488,279.09,-.163],[2511,275.2,-.18],
    [2534,271.25,-.159],[2556,268.06,-.127],
    [2578.16,entry-59*.3048,-.106],[2610,262.44,-.099],
    [2660,257.34,-.107],[2697,253.29,-.106],[2730,entry-109*.3048,-.063],
    [2755,249.31,-.038],[2796,247.77,-.054]
  ].map(([station,height,grade])=>[station,height-origin,grade])
  return [...keys.filter(([station])=>station<2350),...corkscrew,...keys.filter(([station])=>station>2830)]
}

function adjustStart(nodes){
  nodes.splice(1,2,new Vector3(0,0,-12),new Vector3(-.45,0,-26),new Vector3(-1.95,0,-40),new Vector3(-4.5,0,-56))
}

export const lagunaShoulder=1.63
export const corkscrewPaint=[[2400,lagunaShoulder],[2424,2.35],[2442,2.8],[2460,2.95],[2475,3.2],[2490,3.55],
  [2505,3.3],[2520,2.65],[2532,2.3],[2544,lagunaShoulder]]
export const lagunaAprons=[
  [[390,lagunaShoulder],[402,3.6],[414,4.7],[426,5.8],[438,7.9],[444,10.3],[450,10.4],
    [462,9.6],[474,11.1],[486,12.3],[492,12.3],[498,11.1],[504,6.8],[510,lagunaShoulder]],
  corkscrewPaint,
  [[3273,lagunaShoulder],[3276,2.4],[3279,4.8],[3282,8.8],[3285,9.2],[3288,10.8],[3291,10.8],
    [3294,10.4],[3297,9.2],[3300,8.3],[3303,5.8],[3306,4.2],[3309,3.2],[3312,2.2],[3315,lagunaShoulder]]
]

export function lagunaGravelEdge(row,side){
  return side>0?row.apronEdge??lagunaShoulder:lagunaShoulder
}

export const lagunaStripe={inner:1.49,outer:1.57}
export const markerInterval=30.48

export function lagunaMarkers(turn){
  const offset=({2:-47,3:-markerInterval,4:-markerInterval,5:0,6:0,8:-markerInterval,10:0,11:0})[turn.turn]
  if(offset===undefined)return
  return {entry:turn.entry+offset+markerInterval,available:markerInterval*4}
}

export function lagunaKerbColor(station,side){
  if(side>0&&station<335||side<0&&station>=2736&&station<2745)return 0xf3f1e7
  return Math.floor(station/3)%2?0xcb322d:0xf3f1e7
}

export const yellowLip={inner:1.065,outer:1.435,bevel:.115,height:.098}
export const lipBands=[yellowLip.inner,yellowLip.inner+yellowLip.bevel,yellowLip.outer-yellowLip.bevel,yellowLip.outer]

export function markLagunaLips(get,step){
  for(const [side,spans] of [
    [-1,[[449,467],[513,531],[1546,1567],[1946,1961],[2457,2473],[2753,2774],[3279,3294]]],
    [1,[[786,804],[1049,1070],[2999,3017]]]
  ])for(const [start,end] of spans){
    const first=Math.round(start/step),last=Math.round(end/step)
    for(let index=first+1;index<last;index++)get(index).lip=side*yellowLip.height
  }
}

export function lipProfile(margin){
  const {inner,outer,bevel}=yellowLip
  return Math.max(0,Math.min(1,(margin-inner)/bevel,(outer-margin)/bevel))
}

export function lipCoverage(edge,width){
  const {inner,outer,bevel}=yellowLip
  function area(margin){
    if(margin<inner)return 0
    if(margin<inner+bevel)return (margin-inner)**2/(2*bevel)
    if(margin<=outer-bevel)return margin-inner-bevel*.5
    return outer-inner-bevel-Math.max(0,outer-margin)**2/(2*bevel)
  }
  return (area(edge+width*.5)-area(edge-width*.5))/width
}

export function lagunaSeca(length){
  const turns=[
    [1,'Crest',226,-150,180,270],[2,'Andretti Hairpin',490,-36,430,553],
    [3,'Turn 3',790,43,753,827],[4,'Turn 4',1052,63,1003,1097],
    [5,'Turn 5',1550,-68,1488,1622],[6,'Turn 6',1950,-29,1928,1976],
    [7,'Rahal Straight',2368,174,2302,2420],[8,'Corkscrew',2465,-20,2441,2486],
    ['8A','Corkscrew',2511,24,2490,2538],[9,'Rainey Curve',2730,-68,2658,2792],
    [10,'Turn 10',3000,43,2953,3045],[11,'Turn 11',3288,-16,3268,3313]
  ]
  const widths=[[0,7.3],[230,6.6],[492,7.4],[801,6.4],[1110,6.1],[1545,6.7],[1950,6.1],[2300,6.4],[2465,6.2],[2580,6.1],[3000,6.4],[3288,7.3],[length,7.3]]
  const course=mappedCourse(length,{centerline,elevations,adjustStart,override,turns,widths})
  // Avoid copying the instantaneous curvature spike into the road crossfall.
  // The reversal has to take place over several car lengths to avoid a twist
  // across the front and rear axles as the driver crosses the crest.
  const bank=[[2340,.007],[2380,.009],[2420,0],[2463,-.033],[2475,-.029],
    [2489,0],[2515,.031],[2535,.024],[2567,.008],[2601,0]]
  course.bankAt=(fraction,curve=0)=>{
    const d=fraction*length
    if(d<=2340||d>=2601)return
    const upper=bank.findIndex(([station])=>station>d)
    const [a,start]=bank[upper-1],[b,end]=bank[upper]
    const ramp=t=>t*t*(3-2*t)
    const camber=start+(end-start)*ramp((d-a)/(b-a))
    const weight=ramp(Math.min(1,(d-2340)/39,(2601-d)/34))
    return Math.max(-.095,Math.min(.095,1.6*curve))*(1-weight)+camber*weight
  }
  // The world invokes this existing per-course scenery hook before terrain fitting.
  course.addMonzaDetails=addLagunaDetails
  return course
}
