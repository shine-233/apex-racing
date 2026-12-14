import {coachkit,steel,mix,hump,wave,ease,roadInterior} from './coachkit.js'

const body=[
  [-2.382,0.874,0.456,0.512,0.07],[-2.267,0.951,0.507,0.589,0.078],[-2.012,1.043,0.542,0.73,0.085],
  [-1.713,1.086,0.592,0.807,0.066],[-1.427,1.096,0.628,0.846,0.073],[-1.121,1.041,0.667,0.779,0.066],
  [-0.778,0.971,0.702,0.726,0.075],[-0.374,0.963,0.711,0.712,0.073],[0.109,0.97,0.73,0.742,0.084],
  [0.571,1.027,0.781,0.811,0.077],[0.948,1.086,0.809,0.899,0.074],[1.432,1.115,0.848,0.976,0.091],
  [1.758,1.104,0.873,0.953,0.084],[2.052,1.067,0.852,0.921,0.076],[2.346,0.986,0.814,0.862,0.069]
]
const canopy=[
  [-1.31,0.621,0.721],[-1.082,0.747,0.693],[-0.849,0.897,0.641],[-0.538,1.056,0.562],[-0.318,1.117,0.534],
  [-0.107,1.144,0.52],[0.09,1.149,0.511],[0.346,1.12,0.522],[0.617,1.067,0.546],[0.957,1.005,0.531],
  [1.264,0.955,0.506],[1.591,0.904,0.471],[1.864,0.866,0.451]
]

export function epnine(config){
  const {paint,black,glass,silver,white,red,low}=config
  const windowUV=(along,ratio)=>[mix(-0.288-0.793*ratio+0.061*ratio**6,0.219+0.613*ratio-0.089*ratio**7,along),mix(0.054,0.942-0.177*along**6,ratio)]
  const interior=roadInterior(config,windowUV,58,24)
  const kit=coachkit(config,{body,floor:0.098,front:0.216,back:0.109,
    ...interior,
    crease:(depth,ratio)=>-0.047*hump((ratio-0.473)*11)*hump((depth+1.542)/0.743)-0.055*hump((ratio-0.534)*9.28)*hump((depth-1.219)/0.768),
    scallop:(depth,level)=>hump((depth-0.061)/1.091)*(-0.147*hump((level-0.444-0.097*depth)*6.41)+0.023*hump((level-0.213-0.119*depth)*13.511)),
    fascia:(end,level,ratio)=>end<0?0.038*hump(ratio*4.322)-0.086*hump((level-0.273)*7.42):-0.077*hump((level-0.405)*6.411)
  })
  const {inlet,grate,carbon,lens,grid,trim,oval,block,border,duct,cap,face,wall,cabin,mirror,nose,tail}=kit
  const ruby=steel(0x650509,0.461,0.176),cyan=steel(0x00dec5,0.32,0.214)
  const {roof,pillar}=cabin(canopy,[[-1.31,-1.196,black],[-1.196,-0.343,glass],[-0.343,0.519,carbon],[0.519,1.453,glass],[1.453,1.864,carbon]],depth=>0.244*hump((depth+1.115)*2.122)-0.109*hump((depth-1.347)*2.541),depth=>0.903-0.197*ease((depth-0.489)/0.967),0.062)
  interior.fit(kit,roof,pillar)
  const intake=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.436+0.125*ratio),0.124+0.205*ratio+0.037*wave(along),0.013+push)
  duct(intake,29,9,carbon,0.012)
  const brow=(along,ratio)=>face(-1,(2*along-1)*0.792,0.427+0.023*ratio+0.021*(2*along-1)**2,0.014)
  grid(black,52,6,brow)
  const emblem=(along,ratio)=>cap(along<0.5?-1:1,-2.276+ratio*0.079,Math.abs(2*along-1)*0.071,0.007)
  trim(silver,0.008,along=>emblem(along,0.452*(1-wave(along))),21)
  trim(silver,0.008,along=>emblem(along,0.549+0.451*wave(along)),21)
  const rear=(along,ratio,push=0)=>face(1,(along*2-1)*(0.867+0.121*ratio),0.304+0.427*ratio+0.041*wave(along),0.014+push)
  duct(rear,57,13,carbon,0.012)
  const bridge=(along,ratio,push=0)=>face(1,2*along-1,0.671+0.074*ratio+0.031*wave(along),0.036+push)
  grid(ruby,68,9,bridge);border(black,0.008,bridge,65,8)
  trim(red,0.011,along=>bridge(along,0.792,0.011),62)
  if(!low){
    for(let cell=0;cell<72;cell++){
      const prism=(along,ratio)=>bridge((cell+0.112+0.608*along+0.107*ratio)/72,0.359+0.274*ratio,0.008+0.004*wave(along))
      grid(ruby,4,3,prism);trim(red,0.0018,along=>prism(along,0.683),5)
    }
  }
  const splitter=(along,ratio)=>face(1,along*2-1,0.099+0.273*ratio+0.063*(2*along-1)**6,0.059+0.038*ratio)
  grid(carbon,67,13,splitter);border(carbon,0.013,splitter,58,12)
  for(let index=-3;index<=3;index++)block(carbon,face(1,index*0.229,0.236,-0.046),[0.019,0.223,0.363]).rotation.x=-0.301
  const wing=(along,ratio,lower=false)=>{
    const across=2*along-1
    return [across*1.009,1.019+0.041*ratio-0.021*wave(ratio)+0.053*across**6-(lower?0.012+0.021*wave(ratio):0),2.057+0.27*ratio-0.11*across**2]
  }
  for(const layer of [true,false])grid(carbon,67,14,(along,ratio)=>wing(along,ratio,layer))
  border(carbon,0.011,wing,56,12)
  trim(cyan,0.004,along=>{const point=wing(along,1);point[2]+=0.009;return point},56)
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.01:0)+push)
    grid(glass,58,24,window);border(black,0.011,window,53,21)
    trim(black,0.013,ratio=>window(0.867-0.159*ratio,ratio,0.007),19)
    trim(carbon,0.015,along=>roof(side,mix(-1.167,0.713,along),0.993,0.003),45)
    mirror(side,pillar(side,-0.671,0.879),[1.069*side,0.939,-0.598],0.914,carbon)
    trim(black,0.004,ratio=>wall(side,-0.914+ratio*0.118,0.191+ratio*0.431,0.004),18)
    trim(black,0.004,along=>wall(side,-0.915+0.976*along,0.193+0.012*wave(along),0.004),23)
    const scoop=(along,ratio,push=0)=>wall(side,mix(-0.516+0.851*ratio,0.947+0.057*ratio,along),0.192+0.387*ratio+0.17*along,0.014+push)
    grid(inlet,46,23,scoop);border(carbon,0.008,scoop,41,21)
    if(!low)for(let slat=0;slat<9;slat++)trim(grate,0.005,ratio=>scoop(0.366+0.073*slat,ratio,0.009),17)
    const spear=(along,ratio)=>scoop(along,0.617*along+0.201*ratio,0.028+0.067*wave(ratio))
    grid(paint,44,13,spear);trim(carbon,0.014,along=>spear(along,0),38)
    trim(cyan,0.006,along=>wall(side,-0.948+1.897*along,0.144+0.107*along**4,0.023),43)
    const port=(along,ratio,push=0)=>face(-1,side*mix(0.478+0.156*ratio,0.959,along),0.147+0.229*ratio+0.073*along,0.015+push)
    duct(port,14,7,carbon,0.013)
    for(const offset of [0.31,0.623])trim(grate,0.012,along=>port(along,offset,0.022),19)
    const light=(along,ratio,lift=0)=>cap(side,-2.347+0.104*along+0.384*ratio,0.463+0.051*along+0.426*ratio,0.009+lift)
    grid(lens,17,37,light);border(carbon,0.008,light,16,34)
    trim(white,0.011,ratio=>light(0.659+0.183*wave(ratio),ratio,0.011),31)
    for(let unit=0;unit<6;unit++){
      const projector=(around,ratio,lift=0)=>light(0.331+0.169*ratio*Math.cos(2*Math.PI*around),0.128+unit*0.132+0.037*ratio*Math.sin(2*Math.PI*around),0.004+lift)
      kit.headlamp(projector,white)
    }
    const ductHood=(along,ratio)=>cap(side,-2.066+0.689*along,0.316+0.138*along+ratio*(0.059+0.111*wave(along)),0.009)
    grid(inlet,42,15,ductHood);border(carbon,0.007,ductHood,39,14)
    trim(grate,0.011,along=>ductHood(along,0.617),31)
    trim(black,0.004,along=>cap(side,mix(nose,-1.301,along),0.241+0.168*along,0.003),31)
    const bay=(along,ratio)=>roof(side,0.571+1.169*along,0.234+0.686*ratio,0.008)
    grid(inlet,39,21,bay);border(grate,0.007,bay,37,17)
    for(let blade=0;blade<11;blade++){
      const louver=(along,ratio)=>{
        const point=bay(0.013+blade*0.09+0.073*along,ratio)
        point[1]+=0.005+0.021*(1-along)*wave(ratio)
        return point
      }
      grid(carbon,5,19,louver);trim(grate,0.003,ratio=>louver(0,ratio),18)
    }
    const brace=(along,ratio,push=0)=>[side*(0.459+0.021*ratio+push),0.831+0.17*ratio+0.014*along,1.977+0.111*ratio+0.178*along]
    for(const offset of [-0.013,0.013])grid(carbon,16,12,(along,ratio)=>brace(along,ratio,offset))
    for(const edge of [0,1])trim(carbon,0.013,ratio=>brace(edge,ratio),14)
    if(!low){
      for(const edge of [0,1]){
        grid(carbon,6,11,(along,ratio)=>brace(edge,ratio,0.026*(along-0.5)))
        grid(grate,14,6,(along,ratio)=>brace(along,edge,0.026*(ratio-0.5)))
        for(const along of [0.113,0.887]){
          const joint=brace(along,0.092+edge*0.807,0.013)
          oval(silver,joint,[0.004,0.007,0.007])
          oval(black,brace(along,0.092+edge*0.807,0.016),[0.002,0.003,0.003])
        }
      }
    }
    const lamp=(along,ratio)=>wall(side,mix(tail-0.476,tail,along),0.743-0.072*along+ratio*0.074,0.009)
    grid(ruby,28,8,lamp);trim(red,0.01,along=>lamp(along,0.794),24)
    trim(red,0.009,along=>bridge(0.5+side*(0.246+0.245*along),0.207,0.009),21)
  }
}
