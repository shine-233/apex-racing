import {coachkit,mix,hump,wave,ease,steel,coupeCabin,marking,honeycomb,roadHandle,roadWindow,lampGlass,lampHousing,roadDuct} from './coachkit.js'

const body=[
  [-2.163,0.844,0.607,0.678,0.054],[-2.103,0.863,0.638,0.696,0.067],[-1.865,0.896,0.675,0.782,0.085],
  [-1.549,0.925,0.714,0.855,0.081],[-1.211,0.929,0.777,0.879,0.076],[-0.937,0.904,0.815,0.831,0.071],
  [-0.606,0.877,0.842,0.831,0.071],[-0.123,0.868,0.823,0.838,0.072],[0.385,0.878,0.827,0.874,0.081],
  [0.791,0.911,0.854,0.952,0.088],[1.229,0.932,0.911,1.001,0.095],[1.578,0.915,0.925,0.983,0.101],
  [1.918,0.89,0.954,0.942,0.09],[2.075,0.858,1.002,0.935,0.081],[2.157,0.838,0.996,0.901,0.075]
]
const canopy=[
  [-0.842,0.812,0.675],[-0.614,0.934,0.657],[-0.229,1.152,0.599],[-0.018,1.241,0.565],[0.163,1.271,0.548],
  [0.396,1.279,0.549],[0.61,1.263,0.536],[0.888,1.215,0.522],[1.219,1.112,0.516],[1.567,0.999,0.519],[1.817,0.919,0.535]
]
const windowUV=(along,ratio)=>[mix(0.014-0.667*ratio+0.03*ratio**10,0.639+0.555*ratio-0.124*ratio**5,along),mix(0.051,0.953-0.334*along**6,ratio)]
const cowl=-0.484,divider=0.809
export function supra(config){
  const {paint,black,glass,silver,red,white,low}=config
  const tailGlass=low?null:lampGlass(0x8c1821,.213)
  const headGlass=low?null:lampGlass(0xb8cad6,.174)
  const kit=coachkit(config,{body,front:0.209,back:0.149,floor:0.124,
    opening:depth=>low?0:0.877*ease((depth-cowl+0.08)/0.08)*ease((divider-depth+0.088)/0.088),
    glazing:{windowUV,columns:68,rows:26,road:true,color:0x223649,opacity:0.384,metalness:0.368,roughness:0.095},
    roofShape:(depth,ratio)=>(0.02*hump((ratio-0.514)*4)-0.038*hump(ratio*3.9))*ease((depth+0.058)*5)*ease((1.086-depth)*4),
    crease:(depth,ratio)=>0.015*hump((ratio-0.172-(depth+2.183)*0.29)*26)*hump((depth+1.511)/0.691)-0.016*hump((ratio-0.517)*12)*hump((depth+1.258)/0.697)+0.027*hump((depth-2.131+0.117*ratio**2)*22)*ease((0.872-ratio)*4),
    scallop:(depth,level)=>hump(depth/0.866)*(0.027*hump((level-0.319-0.192*depth)*11)-0.051*hump((level-0.436-0.107*depth)*6)),
    fascia:(end,level,ratio)=>end<0?0.076*hump(ratio*3.451)-0.027*hump((level-0.299)*7)+0.036*hump((level-0.476)*19)*ease((ratio-0.331)*6):0.044*hump((level-0.465)*9)-0.052*hump((level-0.754)*8)-0.049*hump((level-0.548)*14)*ease((0.522-ratio)*8)+0.067*hump((level-0.798)*16)*ease((ratio-0.327)*8)
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,path,border,outlet,cap,wall,face,mirror,cabin,nose}=kit
  const mesh=low?inlet:honeycomb(48),smoke=steel(0x400418,0.376,0.147),ruby=steel(0x8b0818,0.442,0.183)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-0.842,-0.761,black],[-0.761,-0.048,glass],[-0.048,-0.009,black],[-0.009,0.823,paint],[0.823,0.849,black],[0.849,1.697,glass],[1.697,1.817,paint]],depth=>0.154*hump((depth+0.794)*2.406)-0.149*hump((depth-1.399)*1.946),depth=>0.877-0.117*ease((depth-0.766)/0.839),0.05)
  const frames=roadWindow(config,windowUV,68,26)
  frames.frame(kit,pillar)
  if(!low)coupeCabin(kit,{roof,pillar,black,white,silver,cowl,divider,seatDepth:0.287,center:0.342,height:1.122,dashLevel:0.764,frontHeader:-0.032,rearHeader:0.862,rearEnd:1.631,digital:true,heatedGlass:true,accent:steel(0x871c23,0.067,0.537)})
  const grille=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.311-0.068*ratio+0.018*wave(ratio)),0.147+0.276*ratio-0.011*wave(along),0.012+push)
  roadDuct(kit,mesh,grille,34,16,.019,.038,.037,paint,carbon)
  for(const end of [-1,1]){
    const height=end<0?0.559:0.91
    const badge=(around,radius,push=0)=>face(end,0.067*radius*Math.cos(2*Math.PI*around),height+0.039*radius*Math.sin(2*Math.PI*around),0.009+push)
    grid(black,36,6,badge)
    for(const [wide,high,rise] of [[0.067,0.039,0],[0.019,0.034,0],[0.053,0.014,0.014]])trim(silver,0.003,around=>face(end,wide*Math.cos(2*Math.PI*around),height+rise+high*Math.sin(2*Math.PI*around),0.013),34)
  }
  if(!low){
    const frontPlate=(along,ratio)=>face(-1,(0.5-along)*0.543,0.363+0.114*ratio,0.03)
    grid(black,31,8,frontPlate);border(grate,0.004,frontPlate)
    marking(grid,kit.plateInk(),'GR SUPRA',(along,ratio)=>face(-1,(0.5-along)*0.411,0.441-0.046*ratio,0.035))
    const script=[
      [[-0.148,0.771],[-0.104,0.768],[-0.077,0.776],[-0.096,0.793],[-0.112,0.8],[-0.092,0.805],[-0.063,0.796]],
      [[-0.078,0.777],[-0.059,0.791],[-0.062,0.776],[-0.043,0.776],[-0.025,0.788],[-0.031,0.775],[-0.016,0.778]],
      [[-0.008,0.739],[-0.014,0.775],[0.003,0.79],[0.025,0.79],[0.016,0.779],[-0.01,0.773],[0.022,0.773],[0.041,0.789],[0.033,0.776],[0.062,0.79]],
      [[0.11,0.789],[0.084,0.789],[0.064,0.779],[0.074,0.773],[0.1,0.785],[0.094,0.774],[0.142,0.778]]
    ]
    for(const stroke of script)for(const [material,radius,offset] of [[silver,0.005,0.012],[black,0.0038,0.015]])path(material,radius,stroke.map(([east,level])=>face(1,east,level,offset)),36)
    marking(grid,silver,'TOYOTA',(along,ratio)=>face(1,0.128*(along-0.5),0.836-0.017*ratio,0.012))
    for(const [index,letter] of ['G','R'].entries()){
      const emblem=(along,ratio,push=0)=>face(1,0.372+0.042*(along+index),0.507+0.037*ratio,0.012+push)
      grid(index?ruby:black,6,6,emblem)
      marking(grid,kit.plateInk(),letter,(along,ratio)=>emblem(0.196+0.583*along,0.758-0.526*ratio,0.004))
    }
    oval(carbon,roof(1,0.753,0,0.013),[0.019,0.019,0.04])
    trim(grate,0.002,around=>wall(1,0.952+0.079*Math.cos(2*Math.PI*around),0.803+0.073*Math.sin(2*Math.PI*around),0.004),32)
  }
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.008:0)
    grid(glass,68,26,window);border(black,0.014,window,53,24)
    trim(black,0.021,along=>roof(side,mix(-0.823,0.787,along),0.986,0.003),47)
    trim(paint,0.017,along=>roof(side,mix(0.769,1.68,along),0.988,0.005),35)
    frames.post(kit,pillar,side,0.649,0.8,0.019)
    mirror(side,pillar(side,-0.359,0.951),[side*0.976,0.922,-0.337],0.964,carbon)
    doorJoints(side,0.207,[[-0.607,-0.52,-0.623,0.008],[0.161,0.701,0.8,-0.009]])
    const scoop=(along,ratio)=>wall(side,0.183+0.48*along+ratio*(0.089*wave(along)+0.018),0.207+0.56*along+0.024*ratio,0.008)
    grid(inlet,37,9,scoop);border(carbon,0.004,scoop,34,9)
    trim(paint,0.012,along=>scoop(along,0.06),39)
    roadHandle(config,kit,wall,side,0.382,0.733,0.148,paint)
    trim(black,0.003,along=>cap(side,mix(nose,-0.806,along),0.391+0.299*along,0.004),46)
    const hood=(along,ratio)=>cap(side,-1.209+0.422*along,0.817+0.094*along+ratio*(0.021+0.027*wave(along)),0.005)
    grid(inlet,27,7,hood);border(carbon,0.004,hood,26,8)
    const light=(along,ratio,raise=0)=>{
      const across=0.277+0.652*along+0.048*wave(ratio)*along**6
      const bottom=0.494+0.052*along+0.028*along**9
      const height=0.009+0.094*ease((along-0.131)*3.23)-0.059*along**9
      return face(-1,side*across,bottom+height*ratio,0.008+raise)
    }
    grid(lens,59,15,light);border(black,0.005,light,53,11)
    if(!low){
      const cover=(along,ratio)=>light(along,ratio,.018+.009*wave(along)*wave(ratio))
      lampHousing(kit,'supra-head',64,16,headGlass,cover,(along,ratio)=>light(along,ratio,-.016),{bead:.0024})
    }
    for(let lamp=0;lamp<6;lamp++){
      const col=lamp%3,row=Math.floor(lamp/3)
      const unit=(along,ratio,push=0)=>light(0.419+col*0.151+along*0.119+0.024*row,0.228+0.346*row+0.247*ratio,0.006+push)
      grid(grate,8,5,unit).name='supra-cell';border(silver,0.0025,unit,8,4)
      if(!low)for(const edge of [0,1]){
        grid(grate,8,3,(along,ratio)=>unit(along,edge,-.008*ratio)).name='supra-cell-wall'
        grid(grate,5,3,(along,ratio)=>unit(edge,along,-.008*ratio)).name='supra-cell-wall'
      }
      grid(row?lens:white,13,6,(along,ratio)=>unit(0.111+0.778*along,0.097+0.804*ratio,0.004*wave(along)*wave(ratio)))
      trim(silver,0.0015,along=>unit(along,0.537,0.004),7)
    }
    trim(white,0.005,along=>light(0.048+along*0.934,0.107+0.597*along**15,0.011),49)
    const intake=(along,ratio,push=0)=>face(-1,side*(0.387+0.559*along-0.061*ratio-0.047*along*ratio+0.042*along*wave(ratio)),0.159+0.011*along+0.237*ratio+0.033*along*ratio+0.042*along**9*(1-ratio)**7+0.049*(1-along)**7*(1-ratio)**5,0.012+push)
    roadDuct(kit,mesh,intake,37,15,.026,.051,.058,paint,carbon)
    grid(inlet,33,5,(along,ratio)=>intake(along,0.448+0.124*ratio,0.008+0.006*wave(ratio)))
    trim(carbon,0.006,along=>intake(along,0.573,0.009),25)
    grid(inlet,17,19,(along,ratio)=>face(-1,side*(0.838+ratio*0.037+0.103*along*ratio),0.367+0.197*ratio,0.008))
    const lip=(along,ratio)=>{
      const point=face(-1,side*along,0.102+0.046*ratio+0.019*ratio*along**5+0.057*ratio*along**12,0.046-0.018*ratio)
      point[0]+=side*0.053*along*(1-ratio)
      return point
    }
    grid(carbon,56,6,lip);trim(grate,0.006,along=>lip(along,1),47)
    const skirt=(along,ratio)=>wall(side,mix(nose,-1.615,along),0.108+ratio*(0.029+0.084*along**4),0.006+0.047*(1-ratio)*(1-along)**4)
    grid(carbon,27,7,skirt);trim(black,0.005,along=>skirt(along,1),22)
    const rear=(along,ratio,push=0)=>{
      const bottom=0.796-0.089*along-0.021*along**7
      const height=0.022+0.081*ease(along*1.537)-0.071*along**9
      return face(1,side*(0.308+0.631*along-0.022*ratio*along**4),bottom+height*ratio,0.015+push)
    }
    grid(smoke,54,15,rear);border(black,0.006,rear,54,15)
    grid(ruby,38,8,(along,ratio)=>rear(0.041+0.892*along,0.162+0.68*ratio,0.003))
    trim(red,0.005,along=>rear(0.097+0.325*along,0.641,0.01),27)
    const ribbon=(along,ratio)=>rear(0.356+0.536*along+ratio*(0.061-0.173*along),0.174+0.541*ratio+0.098*wave(along)*ratio,0.011)
    border(red,0.009,ribbon,25,12)
    grid(smoke,21,9,(along,ratio)=>rear(0.384+0.481*along+ratio*(0.054-0.158*along),0.203+0.471*ratio+0.094*wave(along)*ratio,0.009))
    if(!low){
      const cover=(along,ratio)=>rear(along,ratio,.022+.008*wave(along)*wave(ratio))
      lampHousing(kit,'supra-tail',64,14,tailGlass,cover,(along,ratio)=>rear(along,ratio,-.023),{bead:.0033})
      grid(ruby,84,5,(along,ratio)=>rear(.438+.293*along,.401+.142*ratio,.01+.002*wave(42*along)**2+.002*wave(ratio)))
      trim(grate,.0016,along=>rear(.453+.268*along,.374,.013),26)
    }
    const slit=(along,ratio)=>face(1,side*(0.976-0.058*ratio+along*(0.009+0.017*ratio)),0.439+ratio*0.259,0.012)
    grid(inlet,8,21,slit);border(smoke,0.004,slit,8,21)
    const diffuser=(along,ratio,push=0)=>face(1,side*along,0.129+ratio*(0.288-0.157*ease((along-0.731)*4.5)),0.016+push)
    grid(carbon,58,17,diffuser)
    grid(carbon,33,6,(along,ratio)=>wall(side,1.653+0.504*along,0.106+ratio*(0.026+0.133*along**5),0.007))
    trim(grate,0.01,along=>diffuser(along,1,0.004),49)
    trim(ruby,0.011,along=>diffuser(0.521+0.218*along,0.722,0.013),21)
    const socket=(around,ratio)=>face(1,side*(0.699+0.141*Math.cos(2*Math.PI*around)*ratio),0.217+0.087*Math.sin(2*Math.PI*around)*ratio,0.022)
    grid(inlet,46,9,socket);trim(black,0.008,around=>socket(around,1),36)
    outlet(face(1,side*0.699,0.216,0.084),0.061,0.061,silver,[carbon,grate,silver],.148)
    for(const across of [0.373,0.503]){
      const fin=(along,ratio)=>face(1,side*(across+0.018*along),0.101+along*0.127,0.014+ratio*0.071*(1-along**2))
      grid(carbon,11,6,fin);trim(grate,0.005,along=>fin(along,1),13)
    }
    trim(black,0.003,along=>cap(side,1.642+0.516*along,0.697-0.056*along,0.003),25)
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.612,0.479+ratio*0.141,0.017)
  kit.showPlate(plate,carbon,0.007)
  const center=(along,ratio,push=0)=>face(1,(along-0.5)*(0.165+0.186*ratio),0.121+0.197*ratio,0.032+push)
  grid(inlet,24,13,center);border(grate,0.01,center,22,13)
  for(let row=0;row<4;row++)for(let col=0;col<5+row;col++)oval(red,center(0.151+0.698*col/(4+row),0.198+row*0.174,0.005),[0.008,0.008,0.005])
}
