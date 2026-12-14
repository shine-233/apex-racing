import {coachkit,steel,mix,hump,wave,ease,coupeCabin} from './coachkit.js'

const body=[
  [-2.222,0.767,0.479,0.533,0.056],[-2.141,0.801,0.533,0.588,0.061],[-1.93,0.848,0.594,0.664,0.059],
  [-1.606,0.886,0.653,0.768,0.061],[-1.25,0.896,0.71,0.802,0.057],[-0.964,0.878,0.725,0.77,0.061],
  [-0.591,0.853,0.704,0.729,0.064],[-0.084,0.846,0.707,0.746,0.068],[0.384,0.852,0.739,0.783,0.069],
  [0.815,0.889,0.788,0.84,0.068],[1.252,0.905,0.848,0.875,0.068],[1.666,0.896,0.864,0.86,0.061],
  [1.913,0.873,0.85,0.839,0.063],[2.213,0.833,0.818,0.808,0.06]
]
const canopy=[
  [-1.213,0.679,0.661],[-0.972,0.809,0.652],[-0.551,1.024,0.597],[-0.277,1.119,0.565],[-0.06,1.152,0.557],
  [0.214,1.159,0.563],[0.448,1.135,0.572],[0.651,1.086,0.577],[1.011,0.979,0.594],[1.426,0.884,0.616],[1.628,0.837,0.634]
]
const windowUV=(along,ratio)=>[mix(-0.186-0.834*ratio+0.053*ratio**7,0.469+0.677*ratio-0.139*ratio**8,along),mix(0.047,0.962-0.134*along**4,ratio)]
const cowl=-0.829,divider=0.518
export function nsxr(config){
  const {paint,black,silver,glass,red,white,low}=config
  const kit=coachkit(config,{body,floor:0.129,front:0.196,back:0.109,
    opening:depth=>low?0:0.873*ease((depth-cowl+0.081)/0.081)*ease((divider-depth+0.071)/0.071),
    glazing:{windowUV,columns:63,rows:26,color:0x1e3441,opacity:0.366,metalness:0.347,roughness:0.094,frame:black},
    crease:(depth,ratio)=>0.013*hump((ratio-0.512)*19)*hump((depth+1.543)/0.619),
    scallop:(depth,level)=>0.013*hump((level-0.501-depth*0.041)*52)-0.038*hump((depth-0.271)/0.563)*hump((level-0.361)*6.63),
    fascia:(end,level)=>end<0?0.04*hump((level-0.359)*10):0.041*hump((level-0.47)*11)
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,block,border,duct,outlet,cap,wall,face,mirror,cabin,nose}=kit
  const ruby=steel(0x810416,0.478,0.151),ember=steel(0xde7c12,0.4,0.138)
  const {roof,pillar}=cabin(canopy,[[-1.213,-1.094,black],[-1.094,-0.247,glass],[-0.247,-0.19,black],[-0.19,0.429,paint],[0.429,0.496,black],[0.496,1.547,glass],[1.547,1.628,paint]],depth=>0.216*hump((depth+1.119)*2.31)-0.12*hump((depth-1.367)*2.146),depth=>0.873-0.095*ease((depth-0.884)/0.745),0.048)
  if(!low)coupeCabin(kit,{roof,pillar,black,white,silver,cowl,divider,seatDepth:0.051,center:0.331,rightHand:true,height:1.031,dashLevel:0.662,frontHeader:-0.213,rearHeader:0.521,rearEnd:1.489,midEngine:true,accent:steel(0xb62329,0.071,0.643)})
  const grille=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.541-0.049*ratio),0.169+0.143*ratio,0.012+push)
  duct(grille,32,5,carbon,0.009)
  trim(grate,0.006,along=>grille(along,0.519,0.01),35)
  const vent=(along,ratio)=>cap(along<0.5?-1:1,-1.793+ratio*0.332+0.015*wave(along),Math.abs(along*2-1)*(0.362-0.11*ratio),0.007)
  grid(inlet,42,19,vent);border(carbon,0.008,vent,38,18)
  for(let fin=1;fin<6;fin++)trim(grate,0.007,along=>vent(along,fin/6),33)
  const rear=(along,ratio,push=0)=>face(1,(along*2-1)*0.983,0.558+0.171*ratio+0.013*wave(along),0.019+push)
  grid(ruby,78,16,rear);border(black,0.009,rear,64,12)
  trim(red,0.008,along=>rear(along,0.806,0.007),72)
  trim(black,0.007,along=>rear(along,0.326,0.007),72)
  const wing=(along,ratio)=>{
    const across=2*along-1
    return [0.819*across,0.965-0.052*across**8+0.032*ratio+0.011*wave(ratio),2.009+ratio*0.189-0.068*across**2]
  }
  grid(paint,64,12,wing);border(paint,0.019,wing,57,12)
  grid(carbon,64,12,(along,ratio)=>{const point=wing(along,ratio);point[1]-=0.012+0.022*wave(ratio);return point})
  trim(red,0.007,along=>{const point=wing(0.307+along*0.386,1);point[2]+=0.019;return point},27)
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.013:0)
    if(low)grid(black,106,19,(along,ratio)=>pillar(side,mix(-1.09,1.465,along),ratio,0.005))
    grid(glass,63,26,window);border(black,0.009,window,59,22)
    grid(black,6,26,(along,ratio)=>pillar(side,0.347+0.042*along+ratio*0.099,0.024+ratio*0.943,0.021))
    trim(black,0.013,along=>roof(side,mix(-1.079,1.487,along),0.982,0.004),63)
    trim(black,0.009,along=>roof(side,mix(-1.062,-0.216,along),0.94,0.003),33)
    if(!low)for(let strip=0;strip<12;strip++)trim(lens,0.0016,ratio=>roof(side,0.597+strip*0.079,ratio,0.003),18)
    mirror(side,pillar(side,-0.691,0.909),[0.943*side,0.802,-0.576],0.876)
    for(const edge of [-0.723,0.672])trim(black,0.003,along=>wall(side,edge+0.029*wave(along),0.218+(0.46+0.033*edge)*along,0.004),26)
    trim(black,0.0029,along=>wall(side,mix(-0.722,0.673,along),0.218,0.005),35)
    trim(black,0.004,along=>wall(side,mix(-0.918,0.91,along),0.487+0.049*along,0.005),36)
    trim(carbon,0.017,along=>wall(side,0.513+0.104*along,0.655,0.005),12)
    const sidevent=(along,ratio,push=0)=>{
      const depth=mix(-0.061-0.159*ratio,0.697+0.064*ratio,along)
      return wall(side,depth,0.452-0.174*along+ratio*(0.028+0.188*along),0.011+push)
    }
    grid(inlet,41,13,sidevent);border(paint,0.009,sidevent,36,12)
    grid(paint,39,12,(along,ratio)=>sidevent(along*0.597,ratio,0.003))
    trim(paint,0.014,along=>sidevent(along,0.017,0.009),33)
    for(const fin of [0.692,0.818,0.957])trim(grate,0.004,ratio=>sidevent(fin,ratio,0.006),13)
    trim(black,0.0028,along=>cap(side,mix(nose,-1.078,along),0.389+0.249*along,0.004),42)
    const head=(along,ratio,lift=0)=>cap(side,nose+0.024+0.062*along+ratio*(0.192+0.128*along),0.448+0.487*along+ratio*(0.143-0.111*along),0.007+lift)
    grid(lens,37,17,head);border(black,0.007,head,33,17)
    for(let lamp=0;lamp<2;lamp++){
      const ring=(around,ratio,push=0)=>head(0.233+lamp*0.401+Math.cos(2*Math.PI*around)*0.158*ratio,0.452+lamp*0.083+Math.sin(2*Math.PI*around)*0.259*ratio,0.007+push)
      kit.headlamp(ring,white)
    }
    trim(ember,0.008,along=>head(0.895,0.144+0.681*along,0.011),16)
    const fog=(along,ratio,push=0)=>face(-1,side*(0.603+0.339*along),0.187+0.148*ratio+0.038*along,0.011+push)
    duct(fog,11,5,carbon,0.009)
    trim(white,0.009,along=>fog(0.084+0.809*along,0.786,0.009),17)
    const wingEnd=(along,ratio)=>{
      const point=wing(side<0?0:1,along)
      point[1]-=0.126*ratio;point[2]-=0.096*ratio;point[0]+=side*0.028*ratio;return point
    }
    grid(paint,11,8,wingEnd);border(paint,0.018,wingEnd,13,8)
    for(const level of [0.179,0.553])trim(red,0.012,along=>rear(0.5+side*(0.211+0.241*along),level,0.011),28)
    trim(white,0.008,along=>rear(0.5+side*(0.107+0.077*along),0.495,0.009),14)
    trim(ember,0.009,along=>rear(0.5+side*(0.421+0.063*along),0.178,0.011),12)
    grid(carbon,29,8,(along,ratio)=>face(1,side*along,0.139+ratio*(0.153+0.019*along),0.009))
    outlet(face(1,side*0.671,0.218,0.083),0.089,0.049)
    trim(black,0.003,along=>cap(side,mix(1.609,2.125,along),0.761,0.004),22)
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.526,0.355+ratio*0.131,0.012)
  grid(black,25,8,plate);border(carbon,0.008,plate)
  kit.showPlate(plate)
  for(const end of [-1,1]){
    const badge=face(end,0,end<0?0.391:0.664,0.039)
    block(silver,badge,[0.073,0.058,0.006]);block(ruby,[badge[0],badge[1],badge[2]+0.005*end],[0.063,0.048,0.006])
    for(const across of [-0.016,0.016])block(silver,[across,badge[1],badge[2]+0.009*end],[0.007,0.038,0.003])
    block(silver,[0,badge[1],badge[2]+0.009*end],[0.039,0.006,0.003])
  }
}
