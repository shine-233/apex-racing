import {coachkit,steel,mix,hump,wave,ease,coupeCabin,marking} from './coachkit.js'

const body=[
  [-2.341,0.821,0.698,0.726,0.081],[-2.25,0.874,0.737,0.765,0.074],[-2.013,0.922,0.782,0.817,0.068],
  [-1.734,0.94,0.824,0.879,0.072],[-1.382,0.947,0.857,0.89,0.075],[-1.094,0.933,0.878,0.887,0.076],
  [-0.785,0.923,0.884,0.893,0.078],[-0.087,0.917,0.898,0.932,0.085],[0.469,0.92,0.941,0.966,0.087],
  [0.887,0.932,0.961,1.008,0.086],[1.401,0.946,1.003,1.066,0.081],[1.849,0.932,1.024,1.06,0.083],
  [2.087,0.911,1.031,1.042,0.078],[2.312,0.862,1.021,1.017,0.069]
]
const canopy=[
  [-1.032,0.86,0.728],[-0.901,0.941,0.702],[-0.479,1.183,0.636],[-0.229,1.299,0.605],[-0.02,1.346,0.594],
  [0.296,1.369,0.595],[0.523,1.362,0.592],[0.841,1.311,0.593],[1.192,1.218,0.587],[1.571,1.083,0.606],[1.873,1.003,0.635]
]
const windowUV=(along,ratio)=>[mix(-0.087-0.747*ratio+0.045*ratio**8,0.724+0.559*ratio-0.134*ratio**6,along),mix(0.061,0.942-0.264*along**5,ratio)]
const cowl=-0.657,divider=1.121
export function nismo(config){
  const {paint,glass,black,silver,red,white,low}=config
  const kit=coachkit(config,{body,front:0.151,back:0.104,floor:0.123,
    opening:depth=>low?0:0.868*ease((depth-cowl+0.075)/0.075)*ease((divider-depth+0.081)/0.081),
    glazing:{windowUV,columns:63,rows:23,color:0x1d3444,opacity:0.373,metalness:0.356,roughness:0.091},
    crease:(depth,ratio)=>0.021*hump((ratio-0.499-0.082*depth)*34)*hump((depth+1.553)/0.732)+0.009*hump((ratio-0.81)*27),
    scallop:(depth,level)=>hump(depth/1.242)*(0.019*hump((level-0.766-0.058*depth)*33)-0.038*hump((level-0.356-0.039*depth)*5.56)),
    fascia:(end,level)=>end<0?0.035*hump((level-0.466)*10)-0.034*hump((level-0.287)*9):0.035*hump((level-0.514)*8)
  })
  const {carbon,inlet,lens,grate,grid,trim,line,oval,block,border,duct,outlet,cap,wall,face,mirror,cabin,nose,startDoor,endDoor}=kit
  const crimson=steel(0xf1111d,0.382,0.232),ruby=steel(0x700013,0.45,0.147)
  const titanium=low?null:[0xb99371,0x724d6a,0x434987,0x366aa4,0x79a0ad].map(tint=>steel(tint,0.787,0.219))
  const {roof,pillar}=cabin(canopy,[[-1.032,-0.94,black],[-0.94,-0.127,glass],[-0.127,-0.089,black],[-0.089,0.853,carbon],[0.853,0.907,black],[0.907,1.738,glass],[1.738,1.873,paint]],
    depth=>0.191*hump((depth+0.976)*2.125)-0.128*hump((depth-1.59)*1.853),depth=>0.868-0.085*ease((depth-0.847)/0.885),0.051)
  if(!low)coupeCabin(kit,{roof,pillar,black,white,silver,cowl,divider,seatDepth:0.18,center:0.361,height:1.199,dashLevel:0.839,frontHeader:-0.122,rearHeader:0.919,rearEnd:1.681,rearSeats:true,accent:crimson})
  const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.549+0.078*ratio-0.104*wave(ratio)),0.156+ratio*0.507,0.01+push)
  duct(grille,38,17,carbon,0.016)
  grid(carbon,42,9,(along,ratio)=>grille(along,0.479+ratio*0.142,0.014))
  trim(grate,0.006,along=>grille(along,0.614,0.023),39)
  const crest=face(-1,0.351,0.564,0.027)
  block(silver,crest,[0.091,0.027,0.008]);block(crimson,[crest[0],crest[1]-0.027,crest[2]-0.005],[0.056,0.033,0.008])
  const blade=(along,ratio)=>{
    const across=2*along-1
    return [0.813*across,1.237+0.027*across**4+0.039*ratio+0.012*wave(ratio),2.013+0.242*ratio-0.059*across**2]
  }
  grid(carbon,72,11,blade);border(carbon,0.014,blade,61,11)
  grid(carbon,72,11,(along,ratio)=>{
    const point=blade(along,ratio);point[1]-=0.021*wave(ratio)+0.01;return point
  })
  trim(crimson,0.005,along=>{const point=blade(along,1);point[2]+=0.014;return point},59)
  for(const side of [-1,1]){
    const sideglass=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.008:0)
    grid(glass,63,23,sideglass);border(black,0.012,sideglass,55,21)
    grid(black,6,19,(along,ratio)=>pillar(side,0.551+0.083*along+0.031*ratio,mix(0.051,0.936,ratio),0.014))
    trim(black,0.013,along=>roof(side,mix(-0.989,0.784,along),0.984,0.004),47)
    trim(paint,0.014,along=>roof(side,mix(0.782,1.78,along),0.967,0.006),29)
    trim(black,0.006,along=>roof(side,mix(-0.962,-0.1,along),0.956,0.006),29)
    mirror(side,pillar(side,-0.579,0.929),[0.993*side,0.984,-0.542],0.982,carbon)
    trim(crimson,0.004,along=>[side*(0.891+0.198*along),0.984+0.02*along,-0.543-0.066*wave(along)**0.656],17)
    for(const edge of [-0.802,0.598]){
      trim(black,0.0026,ratio=>wall(side,edge+0.03*wave(ratio),mix(0.246,0.802+0.054*edge,ratio),0.003),25)
      trim(black,0.0026,ratio=>cap(side,edge,0.865+0.135*ratio,0.004),13)
    }
    trim(black,0.003,along=>wall(side,mix(-0.805,0.601,along),0.244,0.004),35)
    trim(carbon,0.019,along=>wall(side,0.36+0.167*along,0.798,0.003),12)
    trim(silver,0.014,along=>wall(side,0.373+0.14*along,0.804,0.011),11)
    trim(crimson,0.006,along=>wall(side,mix(startDoor,endDoor,along),0.143+0.027*along**4,0.057),46)
    const slash=(along,ratio)=>wall(side,-0.982+0.16*along+ratio*0.012,0.458+0.286*along+0.085*ratio,0.009)
    grid(inlet,23,7,slash);border(carbon,0.009,slash,17,6)
    trim(silver,0.012,ratio=>slash(ratio,0.782),17)
    for(let index=0;index<5;index++){
      const depth=-1.546+index*0.082
      grid(inlet,16,4,(along,ratio)=>cap(side,depth+ratio*0.042,0.743+along*0.187,0.006))
      trim(carbon,0.011,along=>cap(side,depth,0.742+along*0.188,0.006),16)
    }
    const vent=(along,ratio)=>cap(side,-1.744+along*0.293,0.211+0.061*along+ratio*(0.021+0.112*along),0.005)
    grid(inlet,24,9,vent);border(carbon,0.005,vent,18,9)
    trim(grate,0.009,ratio=>vent(0.939,ratio),12)
    trim(black,0.0028,along=>cap(side,mix(nose,-0.89,along),0.54+0.117*along,0.004),42)
    const head=(along,ratio,lift=0)=>cap(side,nose+0.022+0.445*along+0.035*ratio,0.57+0.286*along+ratio*(0.321-0.289*along),0.007+lift)
    grid(lens,34,14,head);border(black,0.007,head)
    trim(white,0.011,along=>head(along,0.848,0.009),37)
    trim(white,0.009,along=>head(along*0.664,0.123,0.009),26)
    for(let unit=0;unit<3;unit++){
      const circle=(around,ratio,push=0)=>head(0.175+unit*0.203+Math.cos(around*2*Math.PI)*ratio*0.083,0.489+Math.sin(around*2*Math.PI)*ratio*0.22,0.008+push)
      kit.headlamp(circle,white)
    }
    const intake=(along,ratio,push=0)=>face(-1,side*(0.624+0.292*along+ratio*0.062-0.064*ratio*along),0.184+0.069*along+ratio*(0.219+0.137*along),0.01+push)
    duct(intake,10,8,carbon,0.014)
    for(const level of [0.241,0.428,0.615])trim(carbon,0.009,along=>intake(along,level,0.013),16)
    trim(white,0.011,along=>intake(0.196+0.712*along,0.855,0.019),14)
    trim(crimson,0.006,along=>face(-1,side*along,0.129,0.053),39)
    for(const [across,level,size] of [[0.742,0.799,0.115],[0.457,0.798,0.096]]){
      const light=(around,ratio,push=0)=>face(1,side*(across+Math.cos(2*Math.PI*around)*size*ratio/0.865),level+Math.sin(2*Math.PI*around)*size*ratio,0.017+push)
      grid(ruby,46,5,light)
      for(const [material,diameter,gauge] of [[black,1,0.012],[red,0.815,0.011],[red,0.649,0.006],[silver,0.295,0.005]])trim(material,gauge,around=>light(around,diameter,0.009),49)
      grid(lens,29,4,(around,ratio)=>light(around,0.288*ratio,0.006))
      if(!low)for(let led=0;led<22;led++)oval(red,light(led/22,0.811,0.017),[0.005,0.005,0.004])
    }
    const rear=(along,ratio,push=0)=>face(1,side*(0.03+along*0.936),0.167+0.086*along**4+ratio*(0.235+0.059*along),0.015+push)
    duct(rear,23,6,carbon,0.014)
    for(const across of [0.62,0.816])outlet(face(1,side*across,0.319+0.11*(across-0.607),0.085),0.077,0.077,silver,titanium)
    for(const across of [0.092,0.263,0.429])block(carbon,face(1,side*across,0.193,-0.083),[0.018,0.178,0.256]).rotation.x=-0.226
    trim(crimson,0.007,along=>rear(along,0.02,0.014),33)
    const support=(along,ratio)=>[side*(0.493+0.018*ratio),1.012+ratio*0.235,1.934+0.209*along+0.107*ratio-0.101*ratio*along]
    grid(carbon,9,6,support);border(carbon,0.013,support,9,6)
    const endplate=(along,ratio)=>[side*0.814,1.214+0.121*ratio+0.026*along,1.918+along*0.308+0.031*ratio]
    grid(carbon,10,6,endplate);border(carbon,0.006,endplate,11,5)
    trim(crimson,0.006,along=>endplate(along,0.025),12)
  }
  const surround=(along,ratio)=>face(1,(along-0.5)*0.493,0.529+0.132*ratio,0.014)
  grid(black,26,8,surround);border(carbon,0.007,surround)
  kit.showPlate(surround)
  if(!low){
    marking(grid,silver,'GT',(along,ratio)=>face(1,0.291+0.114*along,0.862-0.037*ratio,0.016),1.232)
    marking(grid,crimson,'R',(along,ratio)=>face(1,0.314+0.069*along,0.81-0.055*ratio,0.017),1.431)
    marking(grid,silver,'NISM',(along,ratio)=>face(1,-0.448+0.136*along,0.732-0.026*ratio,0.013))
    marking(grid,crimson,'O',(along,ratio)=>face(1,-0.301+0.027*along,0.732-0.026*ratio,0.013))
  }
  trim(silver,0.005,around=>face(1,0.055*Math.cos(around*2*Math.PI),0.821+0.046*Math.sin(around*2*Math.PI),0.021),31)
  line(silver,0.01,face(1,-0.056,0.821,0.022),face(1,0.056,0.821,0.022))
}
