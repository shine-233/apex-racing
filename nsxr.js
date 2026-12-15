import {coachkit,steel,mix,hump,wave,ease,coupeCabin,marking,honeycomb,roadWindow,lampGlass,lampHousing,coveredProjector,roadDuct} from './coachkit.js'

const body=[
  [-2.222,0.793,0.453,0.468,0.054],[-2.141,0.813,0.51,0.549,0.055],[-1.93,0.848,0.594,0.664,0.059],
  [-1.606,0.886,0.653,0.768,0.061],[-1.25,0.896,0.71,0.802,0.057],[-0.964,0.878,0.725,0.77,0.061],
  [-0.591,0.853,0.704,0.729,0.064],[-0.084,0.846,0.707,0.746,0.068],[0.384,0.852,0.739,0.783,0.069],
  [0.815,0.889,0.788,0.84,0.068],[1.252,0.905,0.848,0.875,0.068],[1.666,0.896,0.864,0.86,0.061],
  [1.913,0.873,0.856,0.849,0.063],[2.213,0.833,0.802,0.794,0.061]
]
const canopy=[
  [-1.213,0.679,0.661],[-0.972,0.809,0.652],[-0.551,1.024,0.597],[-0.277,1.119,0.565],[-0.06,1.152,0.557],
  [0.214,1.159,0.563],[0.448,1.135,0.572],[0.651,1.086,0.577],[1.011,0.979,0.594],[1.426,0.884,0.616],[1.628,0.837,0.634]
]
const windowUV=(along,ratio)=>[mix(-0.186-0.834*ratio+0.053*ratio**7,0.469+0.677*ratio-0.139*ratio**8,along),mix(0.047,0.962-0.134*along**4,ratio)]
const cowl=-0.829,divider=0.518
export function nsxr(config){
  const {paint,black,silver,glass,red,white,low}=config
  const widthAtVent=depth=>(0.262+0.109*ease((depth+1.851)*2.601))*ease((depth+1.851)*26)*ease((-1.451-depth)*21)
  const kit=coachkit(config,{body,floor:0.147,front:0.196,back:0.109,
    opening:depth=>widthAtVent(depth)+(low?0:0.873*ease((depth-cowl+0.081)/0.081)*ease((divider-depth+0.071)/0.071)),
    glazing:{windowUV,columns:63,rows:26,road:true,sensors:false,color:0x1e3441,opacity:0.366,metalness:0.347,roughness:0.094,frame:black},
    crease:(depth,ratio)=>0.013*hump((ratio-0.512)*19)*hump((depth+1.543)/0.619)+0.033*ease((depth-1.624)*3.7)*ease((ratio-0.672)*5.9),
    scallop:(depth,level)=>0.013*hump((level-0.501-depth*0.041)*52)-0.038*hump((depth-0.271)/0.563)*hump((level-0.361)*6.63),
    fascia:(end,level,across)=>end<0?0.04*hump((level-0.359)*10):0.046*hump((level-0.47)*11)-0.029*hump((level-0.488)*13)*ease((0.379-across)*9)
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,border,outlet,cap,wall,face,mirror,cabin,nose}=kit
  const mesh=low?inlet:honeycomb(62),reflector=steel(0xabb1b4,0.617,0.147)
  const ruby=steel(0x810416,0.478,0.151),ember=steel(0xde7c12,0.4,0.138)
  const headGlass=lampGlass(0xbdced8,.216)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.213,-1.094,black],[-1.094,-0.247,glass],[-0.247,0.496,black],[0.496,1.547,glass],[1.547,1.628,paint]],depth=>0.216*hump((depth+1.119)*2.31)-0.12*hump((depth-1.367)*2.146),depth=>0.873-0.095*ease((depth-0.884)/0.745),0.048)
  const frames=roadWindow(config,windowUV,63,26)
  frames.frame(kit,pillar)
  if(!low)coupeCabin(kit,{config,roof,pillar,black,white,silver,cowl,divider,seatDepth:0.051,center:0.331,rightHand:true,height:1.031,dashLevel:0.662,frontHeader:-0.213,rearHeader:0.521,rearEnd:1.489,midEngine:true,accent:steel(0xb62329,0.071,0.643)})
  const grille=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.504-0.109*ratio-0.022*ratio**5),0.213+0.181*ratio,0.009+push)
  roadDuct(kit,mesh,grille,48,17,.017,.018,.061,paint,grate)
  trim(carbon,0.009,along=>grille(along,0.539,0.009),42)
  for(const across of [0.161,0.326,0.674,0.839])trim(carbon,0.006,ratio=>grille(across,0.543*ratio,0.009),11)
  if(!low){
    const plate=(along,ratio)=>face(-1,(0.5-along)*0.441,0.273+0.149*ratio,0.026)
    grid(black,28,9,plate);border(carbon,0.004,plate)
    marking(grid,kit.plateInk(),'NSX',(along,ratio)=>face(-1,0.145-0.172*along,0.373-0.041*ratio,0.03),1.021)
    marking(grid,ruby,'R',(along,ratio)=>face(-1,-0.045-0.076*along,0.384-0.063*ratio,0.03),1.237)
  }
  const vent=(along,ratio)=>{
    const depth=-1.852+ratio*0.402,across=2*along-1
    return cap(Math.sign(across)||1,depth,Math.abs(across)*(widthAtVent(depth)+0.007),0.003-0.094*ease(ratio*1.286)*ease((1-ratio)*7.5)*ease(4.56*(1-Math.abs(across))))
  }
  function hoodVent(surface,finish=paint.clone(),screen=honeycomb(62)){
    for(const [start,end,columns] of [[0,0.103,9],[0.103,0.897,42],[0.897,1,9]]){
      for(const [lower,upper,rows] of [[0,0.864,28],[0.864,0.943,9],[0.943,1,6]]){
        surface(start===0.103&&lower===0.864?screen:finish,columns,rows,(along,ratio)=>vent(mix(start,end,along),mix(lower,upper,ratio)))
      }
    }
  }
  hoodVent(grid,paint,mesh)
  if(!low)config.parent.userData.bonnet.hoodVent=hoodVent
  trim(carbon,0.003,along=>vent(0.103+0.794*along,0.943),42)
  trim(black,0.0026,along=>cap(along<0.5?-1:1,-1.95+0.043*wave(along),Math.abs(along*2-1)*0.445,0.003),45)
  const rear=(along,ratio,push=0)=>face(1,(along*2-1)*(0.96-0.04*ratio),0.675+0.115*ratio-0.022*(along*2-1)**6,0.012+push)
  grid(ruby,78,16,rear);border(black,0.005,rear,64,12)
  grid(carbon,58,5,(along,ratio)=>rear(along,0.873+0.127*ratio,0.002))
  trim(red,0.004,along=>rear(along,0.758,0.007),72)
  trim(black,0.003,along=>rear(along,0.032,0.007),72)
  if(!low){
    const cover=(along,ratio)=>rear(along,ratio,.016+.005*wave(ratio)+.003*wave(along))
    lampHousing(kit,'nsxr-tail',128,14,lampGlass(0xd32028,.192),cover,(along,ratio)=>rear(along,ratio,-.019),{bead:.0028})
    for(const edge of [.07,.812])grid(ruby,248,4,(along,ratio)=>rear(.017+.966*along,edge+.04*ratio,.004+.003*wave(124*along)**2+.001*wave(ratio)))
  }
  const wing=(along,ratio)=>{
    const across=2*along-1
    return [0.687*across,0.966-0.036*across**6+0.029*ratio+0.01*wave(ratio),1.938+ratio*0.241-0.061*across**2]
  }
  grid(carbon,64,12,wing);border(carbon,0.012,wing,57,12)
  grid(carbon,64,12,(along,ratio)=>{const point=wing(along,ratio);point[1]-=0.012+0.022*wave(ratio);return point})
  trim(red,0.007,along=>{const point=wing(0.341+along*0.318,1);point[2]+=0.014;return point},27)
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.013:0)
    if(low)grid(black,106,19,(along,ratio)=>pillar(side,mix(-1.09,1.465,along),ratio,0.005))
    grid(glass,63,26,window);border(black,0.009,window,59,22)
    frames.post(kit,pillar,side,0.368,0.467,0.042)
    trim(black,0.013,along=>roof(side,mix(-1.079,1.487,along),0.982,0.004),63)
    trim(black,0.009,along=>roof(side,mix(-1.062,-0.216,along),0.94,0.003),33)
    mirror(side,pillar(side,-0.691,0.909),[0.912*side,0.802,-0.576],0.876,black)
    doorJoints(side,0.244,[[-0.723,-0.723,-0.967,0.029],[0.682,0.779,0.467,0.081]])
    trim(grate,0.003,along=>wall(side,mix(-0.918,0.813,along),0.594+0.062*along,0.005),36)
    const pocket=(along,ratio,push=0)=>pillar(side,0.465+0.075*along+0.063*ratio,0.534+0.329*ratio,0.01+push)
    grid(inlet,10,14,pocket);border(black,0.003,pocket,10,14)
    const lever=(along,ratio)=>pocket(0.218+0.562*along,0.073+0.846*ratio,0.005+0.009*wave(along)*wave(ratio))
    grid(carbon,9,13,lever);border(grate,0.0018,lever,8,11)
    if(!low)oval(silver,pocket(0.499,0.811,0.017),[0.002,0.005,0.005])
    oval(ember,wall(side,-0.935,0.598,0.008),[0.007,0.015,0.037])
    if(side===-1)trim(grate,0.002,around=>{
      const shape=value=>Math.sign(value)*Math.abs(value)**0.55
      return wall(side,0.898+0.086*shape(Math.cos(2*Math.PI*around)),0.763+0.058*shape(Math.sin(2*Math.PI*around)),0.004)
    },42)
    const sidevent=(along,ratio,push=0)=>{
      const depth=mix(0.159+0.072*ratio,0.645+0.112*ratio+0.047*wave(ratio),along)
      return wall(side,depth,0.358+ratio*0.277+0.027*along,0.008+push)
    }
    grid(inlet,41,13,sidevent);border(paint,0.009,sidevent,36,12)
    grid(paint,39,12,(along,ratio)=>sidevent(along*0.711,ratio,0.003+0.015*along**2*wave(ratio)))
    trim(paint,0.014,along=>sidevent(along,0.017,0.009),33)
    for(const fin of [0.818,0.957])trim(grate,0.004,ratio=>sidevent(fin,ratio,0.006),13)
    trim(black,0.0028,along=>cap(side,mix(nose,-1.078,along),0.389+0.249*along,0.004),42)
    const head=(along,ratio,lift=0)=>cap(side,nose+0.024+0.062*along+ratio*(0.192+0.128*along),0.448+0.487*along+ratio*(0.143-0.111*along),0.007+lift)
    grid(reflector,42,24,head).name='covered-head-bed'
    grid(headGlass,42,24,(along,ratio)=>head(along,ratio,.054*(wave(along)*wave(ratio))**.338)).name='covered-head-cover'
    border(grate,0.005,head,42,24)
    const gasket=(along,ratio)=>head(.016+.968*along,.018+.964*ratio,-.002)
    for(const edge of [0,1]){
      trim(black,.0035,along=>gasket(along,edge),40).name='nsxr-head-seal'
      trim(black,.0035,ratio=>gasket(edge,ratio),22).name='nsxr-head-seal'
    }
    for(let lamp=0;lamp<2;lamp++){
      const ring=(around,ratio,push=0)=>head(0.233+lamp*0.401+Math.cos(2*Math.PI*around)*0.158*ratio,0.452+lamp*0.083+Math.sin(2*Math.PI*around)*0.259*ratio,0.012+push)
      coveredProjector(config.parent,kit,grate,white,ring,.022)
    }
    grid(ember,9,18,(along,ratio)=>head(.859+.072*along,.176+.632*ratio,.007+.006*wave(along))).name='covered-marker'
    if(!low){
      grid(ember,7,40,(along,ratio)=>head(.862+.062*along,.18+.624*ratio,.008+.003*wave(ratio*20)**2+.006*wave(along))).name='covered-marker'
      trim(grate,.002,along=>head(.829,.121+.731*along,.009),24).name='covered-marker'
    }
    const fog=(along,ratio,push=0)=>face(-1,side*(0.564+0.339*along-0.065*ratio+0.056*along*ratio),0.207+0.098*ratio+0.004*along,0.011+push)
    roadDuct(kit,mesh,fog,21,9,.016,.042,.092,paint,grate)
    for(const along of [0.141,0.303])trim(carbon,0.006,ratio=>fog(along+0.129*ratio,ratio,0.008),9)
    trim(paint,0.006,along=>face(-1,side*(0.451+0.547*along),0.349-0.008*along,0.003),24)
    trim(grate,0.0017,around=>face(-1,side*(0.584+0.035*Math.cos(2*Math.PI*around)),0.408+0.026*Math.sin(2*Math.PI*around),0.004),31)
    const wingEnd=(along,ratio)=>{
      const point=wing(side<0?0:1,along)
      point[1]-=0.193*ratio;point[2]+=0.014*ratio;point[0]+=side*0.072*ratio;return point
    }
    grid(carbon,11,8,wingEnd);border(carbon,0.013,wingEnd,13,8)
    const signal=(along,ratio,push=0)=>rear(0.5+side*(0.092+0.068*along),0.081+0.709*ratio,0.007+push)
    grid(reflector,15,8,signal);border(ruby,0.005,signal,15,8)
    if(!low)for(let rib=1;rib<9;rib++)trim(silver,0.0012,ratio=>signal(rib/9,ratio,0.003),9)
    const brake=(along,ratio,push=0)=>rear(0.5+side*(0.207+0.174*along),0.091+0.66*ratio,0.007+push)
    grid(red,20,9,brake);border(ruby,0.0034,(along,ratio)=>brake(along,ratio,-0.0025),16,9)
    if(!low)for(let rib=1;rib<14;rib++)trim(ruby,0.0009,ratio=>brake(rib/14,ratio,0.001),9)
    const marker=(around,ratio,push=0)=>rear(0.5+side*(0.438+0.032*ratio*Math.cos(2*Math.PI*around)),0.408+0.358*ratio*Math.sin(2*Math.PI*around),0.008+push)
    grid(ember,39,6,marker);trim(ruby,0.004,around=>marker(around,1,0.003),36)
    if(!low)grid(ember,84,8,(around,ratio)=>marker(around,.876*ratio,.002+.003*wave(42*around)**2*ratio))
    trim(paint,0.009,along=>face(1,side*along,0.585+0.008*along,0.005),31)
    trim(grate,0.002,along=>face(1,side*along,0.577+0.008*along,0.006),31)
    const diffuser=(along,ratio,push=0)=>face(1,side*(0.7*along),0.143+0.229*ratio-0.069*ratio*along**5,0.009+push)
    grid(carbon,27,12,diffuser)
    for(const across of [0.161,0.441,0.675])trim(grate,0.006,ratio=>diffuser(across,ratio,0.007),13)
    trim(grate,0.007,along=>diffuser(along,0.543,0.007),27)
    const surround=(around,ratio)=>face(1,side*(0.694+0.136*ratio*Math.cos(2*Math.PI*around)),0.269+0.114*ratio*Math.sin(2*Math.PI*around),0.017)
    grid(inlet,38,8,surround)
    trim(grate,0.006,around=>surround(around,1),37)
    outlet(face(1,side*0.694,0.269,0.081),0.062,0.062,silver,[grate,silver],.146)
    trim(black,0.003,along=>cap(side,mix(1.609,2.125,along),0.761,0.004),22)
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.526,0.355+ratio*0.131,0.012)
  kit.showPlate(plate,carbon,0.008)
  for(const end of [-1,1]){
    const badge=(along,ratio,push=0)=>end<0?cap(along<0.5?-1:1,nose+0.074+0.078*ratio,0.101*Math.abs(along-0.5),0.006+push):face(1,0.093*(along-0.5),0.694+0.059*ratio,(low?.024:.036)+push)
    grid(ruby,12,9,badge);border(silver,0.003,badge,11,9)
    for(const across of [0.239,0.761])trim(silver,0.004,ratio=>badge(across,0.123+0.754*ratio,0.003),9)
    trim(silver,0.004,along=>badge(0.239+0.522*along,0.494,0.003),9)
  }
}
