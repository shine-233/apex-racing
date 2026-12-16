import {coachkit,steel,mix,hump,wave,ease,roadInterior,liftingWing,honeycomb,marking,roadDuct,roadDiffuser,lampGlass,lampHousing,wrappedTail,ductedDoor} from './coachkit.js'

const body=[
  [-2.382,0.874,0.456,0.512,0.07],[-2.267,0.951,0.507,0.589,0.078],[-2.012,1.043,0.542,0.73,0.085],
  [-1.713,1.086,0.592,0.815,0.066],[-1.427,1.096,0.628,0.862,0.064],[-1.121,1.041,0.667,0.791,0.06],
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
  const cyan=steel(0x00dec5,0.32,0.214)
  const windowUV=(along,ratio)=>[mix(-0.288-0.793*ratio+0.061*ratio**6,0.219+0.613*ratio-0.089*ratio**7,along),mix(0.054,0.942-0.177*along**6,ratio)]
  const interior=roadInterior(config,windowUV,58,24)
  const sideSlot=(along,up)=>{
    const leading=.087+.389*up+.025*wave(up),trailing=.934+.043*up
    const round=(2*along-1)**8*(2*up-1)**8
    return [mix(leading,trailing,along)-.037*(2*along-1)*round,.253+.302*up+.168*along-.023*(2*up-1)*round]
  }
  const {doorPanel,intake:sideIntake}=ductedDoor(config,{opening:sideSlot,depth:.104,lip:.035,split:-.187,blades:9,vertical:true,finish:kit=>kit.carbon,scale:64})
  const rearFloor=across=>.162+.099*(1-ease((Math.abs(across)-.58)/.327))+.023*wave(Math.abs(across)*1.3)
  const kit=coachkit(config,{body,floor:0.098,front:0.216,back:0.109,doorPanel,tailRoll:.019,sillTrim:cyan,
    rearFloor,
    ...interior,
    crease:(depth,ratio)=>-0.047*hump((ratio-0.473)*11)*hump((depth+1.542)/0.743)-0.055*hump((ratio-0.534)*9.28)*hump((depth-1.219)/0.768),
    scallop:(depth,level)=>hump((depth-0.061)/1.091)*(-0.147*hump((level-0.444-0.097*depth)*6.41)+0.023*hump((level-0.213-0.119*depth)*13.511)),
    fascia:(end,level,ratio)=>end<0?0.038*hump(ratio*4.322)-0.086*hump((level-0.273)*7.42):-0.077*hump((level-0.405)*6.411)
  })
  const {inlet,grate,carbon,lens,grid,trim,border,cap,face,wall,cabin,mirror,nose,tail}=kit
  const ruby=steel(0x650509,0.461,0.176)
  const screen=low?inlet:honeycomb(56)
  const clear=low?null:lampGlass(0xddecfa,.135),garnet=low?null:lampGlass(0xab1125,.173)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.31,-1.196,black],[-1.196,-0.343,glass],[-0.343,0.519,carbon],[0.519,1.453,glass],[1.453,1.864,carbon]],depth=>0.244*hump((depth+1.115)*2.122)-0.109*hump((depth-1.347)*2.541),depth=>0.903-0.197*ease((depth-0.489)/0.967),0.062)
  interior.fit(kit,roof,pillar)
  const intake=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.436+0.125*ratio),0.124+0.205*ratio+0.037*wave(along),0.013+push)
  roadDuct(kit,screen,intake,48,15,.022,.041,.046,carbon,grate)
  const brow=(along,ratio)=>face(-1,(2*along-1)*0.792,0.427+0.023*ratio+0.021*(2*along-1)**2,0.014)
  grid(black,52,6,brow)
  const emblem=(along,ratio)=>cap(along<0.5?-1:1,-2.276+ratio*0.079,Math.abs(2*along-1)*0.071,0.007)
  trim(silver,0.008,along=>emblem(along,0.452*(1-wave(along))),21)
  trim(silver,0.008,along=>emblem(along,0.549+0.451*wave(along)),21)
  const rear=(along,ratio,push=0)=>face(1,(along*2-1)*(0.867+0.121*ratio),0.304+0.427*ratio+0.041*wave(along),0.014+push)
  grid(screen,69,23,rear);border(carbon,0.012,rear,61,22)
  if(!low){
    const plaque=(along,ratio,push=0)=>rear(0.381+0.238*along,0.146+0.399*ratio,0.016+push)
    grid(inlet,23,8,plaque);border(grate,0.007,plaque,23,8)
    marking(grid,silver,'EP9',(along,ratio)=>plaque(0.236+0.528*along+0.039*(1-ratio),0.771-0.542*ratio,0.006),1.086)
    for(const offset of [0.207,0.293,0.707,0.793])trim(carbon,0.013,ratio=>rear(offset,0.037+0.721*ratio,0.012),21)
  }
  const bridge=(along,ratio,push=0)=>face(1,(2*along-1)*.988,.671+.074*ratio+.031*wave(along),.025+push)
  border(black,0.008,bridge,65,8)
  if(!low){
    for(let cell=0;cell<72;cell++){
      const prism=(along,ratio)=>bridge((cell+0.112+0.608*along+0.107*ratio)/72,0.359+0.274*ratio,0.008+0.004*wave(along))
      grid(ruby,4,3,prism);trim(red,0.0018,along=>prism(along,0.683),5)
    }
  }
  const splitter=(across,ratio)=>face(1,across,mix(rearFloor(across),.372+.063*across**6,ratio),.059+.038*ratio)
  roadDiffuser(kit,low,splitter,{stations:[0,.229,.458,.687],depth:.024,thickness:.012})
  const wing=(along,ratio)=>{
    const across=2*along-1
    return cap(across<0?-1:1,2.054+0.27*ratio-0.081*across**2,Math.abs(across)*(0.947+0.041*ratio),0.016+0.016*ratio**2)
  }
  const moving=liftingWing({...config,paint:carbon},kit,wing,{
    rise:0.161,angle:0.265,start:39,spacing:0.224,edge:carbon,
    incidence:(brake,steer)=>brake?1:0.183+0.817*ease((Math.abs(steer)-0.007)/0.079)
  })
  moving(()=>{
    trim(cyan,0.004,along=>{const point=wing(along,1);point[2]+=0.009;return point},56)
    if(!low)marking(grid,silver,'NIO',(along,ratio)=>{
      const point=wing(0.424+0.152*along,0.292+0.39*ratio)
      point[1]+=0.002
      return point
    })
  })
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.01:0)+push)
    grid(glass,58,24,window);border(black,0.011,window,53,21)
    interior.post(kit,pillar,side,windowUV(0.867,0)[0],windowUV(0.708,1)[0],0.026)
    trim(carbon,0.015,along=>roof(side,mix(-1.167,0.713,along),0.993,0.003),45)
    mirror(side,pillar(side,-0.671,0.879),[1.069*side,0.939,-0.598],0.914,carbon)
    const sill=depth=>0.193+0.397*ease((depth+0.555)/0.89)
    doorJoints(side,sill,[[-0.914,-0.794,-1.02,0.023],[0.315,0.374,windowUV(0.708,1)[0],0.009]])
    const mouth=sideIntake(kit,side)
    const spear=(along,chord,upper)=>{
      const rise=.185+.376*along+.046*wave(along)+.094*chord
      const point=mouth(along,rise,1-.142*chord)
      point[0]+=side*wave(along)*(.067+.036*wave(chord))
      point[1]+=upper*.012*wave(chord)**.63*wave(along)
      return point
    }
    for(const upper of [-1,1])grid(upper>0?paint:carbon,52,12,(along,chord)=>spear(along,chord,upper)).name='epnine-splitter'
    trim(carbon,.006,along=>spear(along,0,1),52)
    const port=(along,ratio,push=0)=>face(-1,side*mix(0.478+0.156*ratio,0.959,along),0.147+0.229*ratio+0.073*along,0.015+push)
    roadDuct(kit,screen,port,29,11,.022,.043,.047,carbon,grate)
    for(const offset of [0.31,0.623])trim(grate,0.012,along=>port(along,offset,0.022),19)
    const light=(along,ratio,lift=0)=>cap(side,-2.347+0.104*along+0.384*ratio,0.463+0.051*along+0.426*ratio,0.009+lift)
    grid(lens,17,37,light);border(carbon,0.008,light,16,34)
    if(!low)lampHousing(kit,'epnine-head',26,54,clear,(along,ratio)=>light(along,ratio,.003+.031*ease(along/.212)*ease(ratio/.074)+.006*wave(along)*wave(ratio)),(along,ratio)=>light(along,ratio,-.022),{bead:.0024,frame:grate})
    trim(white,0.011,ratio=>light(0.659+0.183*wave(ratio),0.025+0.95*ratio,0.019),39)
    for(let unit=0;unit<6;unit++){
      const projector=(around,ratio,lift=0)=>{
        const point=light(0.331+0.169*ratio*Math.cos(2*Math.PI*around),0.128+unit*0.132+0.037*ratio*Math.sin(2*Math.PI*around),0.008+1.13*lift)
        point[2]-=0.67*lift
        return point
      }
      kit.headlamp(projector,white,false,low?0:.012)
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
    if(!low){
      const root=0.5+side*0.224
      const socket=(angle,radius,lift=0)=>{
        const point=wing(root+0.029*radius*Math.cos(angle*2*Math.PI),0.521+0.223*radius*Math.sin(angle*2*Math.PI))
        point[1]-=0.011-lift
        return point
      }
      grid(grate,32,5,socket);trim(carbon,0.004,angle=>socket(angle,1),31)
      for(let screw=0;screw<4;screw++)kit.oval(silver,socket(screw/4,0.807,0.002),[0.004,0.003,0.004])
    }
    const sideLamp=(along,ratio,push=0)=>wall(side,mix(tail-.476,tail,along),.743-.072*along+ratio*.074,.009+push)
    const lamp=(along,ratio,push=0)=>bridge(.5+side*.5*along,ratio,push)
    wrappedTail(kit,{lamp,sideLamp,ruby,red,garnet,frame:carbon,inner:.792,outer:.794})
    trim(red,0.009,along=>bridge(0.5+side*(0.246+0.245*along),0.207,0.009),21)
  }
}
