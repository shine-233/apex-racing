import {coachkit,steel,mix,hump,wave,ease,historicInterior,raceRoundel,intakeTrumpet,shoulderDuct,classicGrille,ovalMirror,lampGlass,coveredProjector,classicTail} from './coachkit.js'

const shell=[
  [-2.047,0.654,0.362,0.424,0.092],[-1.981,0.729,0.417,0.514,0.094],[-1.819,0.82,0.452,0.618,0.098],
  [-1.583,0.856,0.492,0.729,0.081],[-1.315,0.877,0.527,0.829,0.067],[-1.191,0.879,0.539,0.837,0.071],
  [-0.962,0.862,0.559,0.795,0.083],[-0.72,0.835,0.579,0.691,0.097],[-0.418,0.81,0.594,0.615,0.106],
  [-0.046,0.794,0.599,0.605,0.111],[0.268,0.798,0.617,0.632,0.122],[0.588,0.845,0.667,0.711,0.103],
  [0.847,0.882,0.692,0.799,0.076],[1.211,0.905,0.701,0.878,0.09],[1.517,0.896,0.713,0.837,0.085],
  [1.818,0.867,0.736,0.787,0.076],[2.017,0.811,0.753,0.777,0.066]
]
const canopy=[
  [-1.113,0.516,0.549],[-0.889,0.671,0.543],[-0.661,0.818,0.499],[-0.451,0.916,0.472],[-0.244,0.975,0.463],
  [-0.053,0.996,0.457],[0.102,0.999,0.46],[0.26,0.98,0.465],[0.474,0.925,0.472],[0.669,0.858,0.483],
  [0.934,0.777,0.496],[1.247,0.721,0.49],[1.451,0.703,0.476]
]

export const maranelloProfile={body:shell,floor:0.119,front:0.281,back:0.121,
  crease:(depth,ratio)=>0.019*hump((ratio-0.21)*7.952)*hump((depth+1.433)/0.699)-0.035*hump((ratio-0.471)*12.24)*hump((depth+1.317)/0.711)
}

export function maranello(config){
  const {paint,black,red,silver,white,glass,low}=config
  const windowUV=(along,ratio)=>[mix(-0.213-0.629*ratio+0.095*ratio**6,0.289+0.365*ratio-0.061*ratio**6,along),mix(0.05,0.936-0.125*along**5,ratio)]
  const interior=historicInterior(config,windowUV,59,28)
  const kit=coachkit(config,{...maranelloProfile,...interior,
    scallop:(depth,level)=>-0.048*hump(depth/0.778)*hump((level-0.28)*8.92)+0.016*hump((level-0.411)*9.92)*hump(depth/1.478),
    fascia:(end,level,ratio)=>end<0?0.081*hump((level-0.267)*10.02)*hump(ratio*1.18):-0.045*hump((level-0.465)*5.49)
  })
  const {inlet,grate,lens,grid,trim,line,oval,border,duct,outlet,cap,wall,face,cabin,nose,tail}=kit
  const lampPane=lampGlass(0x869798,.194)
  const enamel=steel(0xf7f1e5,0.16,0.31),gasket=steel(0x111315,0.097,0.549),amber=steel(0xd27216,0.416,0.217),ruby=steel(0x800a13,0.51,0.152)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.113,-1.029,gasket],[-1.029,-0.242,glass],[-0.242,-0.217,gasket],[-0.217,0.331,paint],[0.331,0.364,black],[0.364,1.396,glass],[1.396,1.451,paint]],depth=>0.346*hump((depth+0.978)*2.027)-0.101*hump((depth-1.089)*2.436),depth=>0.894-0.163*ease((depth-0.444)/0.756),0.078)
  interior.fit(kit,roof,pillar)
  if(!low){
    const wrinkle=steel(0x841d16,0.331,0.561),brass=steel(0xbb8e4e,0.771,0.274)
    kit.block(grate,[0,0.428,0.841],[0.569,0.327,0.812])
    for(const side of [-1,1]){
      const cylinderHead=(along,ratio)=>[side*(0.19+0.174*along),0.667-0.036*along,0.469+0.739*ratio]
      grid(wrinkle,19,34,cylinderHead);border(black,0.009,cylinderHead,16,26)
      for(let rib=0;rib<5;rib++)trim(silver,0.003,ratio=>cylinderHead(0.111+rib*0.157,0.039+0.921*ratio),15)
      for(let unit=0;unit<6;unit++){
        const depth=0.532+unit*0.124
        kit.path(black,0.006,[[side*0.289,0.658,depth],[side*0.328,0.685,depth],[side*0.378,0.686,depth+0.041],[side*0.34,0.684,0.498]],19)
        kit.block(brass,[side*0.167,0.594,depth],[0.126,0.134,0.112]).name='stack-seat'
      }
      line(silver,0.008,[side*0.242,0.685,0.462],[side*0.242,0.685,1.224])
    }
  }
  const grille=(along,ratio,push=0)=>{
    const across=2*along-1,up=2*ratio-1
    const span=value=>(1-.5*Math.abs(value)**2.69)**(1/2.69)
    return face(-1,across*.639*span(up),.249+.082*up*span(across),.011+push)
  }
  const upright=(mouth,station,depth)=>{
    const across=(2*station-1)*.433
    const levels=new Map()
    const stop=(edge,reach)=>{
      const limit=across>0?1:0
      const corner=mouth(limit,edge,reach)[0]
      const side=Math.abs(across)>Math.abs(corner)
      const curve=ratio=>side?mouth(limit,mix(.5,edge,ratio),reach):mouth(mix(.5,limit,ratio),edge,reach)
      let start=0,end=1
      for(let step=0;step<17;step++){
        const middle=(start+end)/2
        if((Math.abs(curve(middle)[0])<Math.abs(across))!==side)start=middle
        else end=middle
      }
      return curve((start+end)/2)[1]
    }
    return (along,ratio)=>{
      const reach=.58*ratio
      if(!levels.has(reach))levels.set(reach,[stop(0,reach),stop(1,reach)])
      const [lower,upper]=levels.get(reach),height=mix(lower,upper,along)
      return face(-1,across/face(-1,1,height)[0],height,.011+depth*reach)
    }
  }
  classicGrille(kit,config,grille,paint,16,1,.017,upright)
  const radiator=(along,ratio)=>cap(along<0.5?-1:1,-1.848+ratio*0.291,Math.abs(2*along-1)*(0.378-0.027*ratio),0.007)
  raceRoundel(kit,config,enamel,gasket)
  grid(inlet,42,19,radiator);border(paint,0.008,radiator,39,14)
  for(let bar=1;bar<=5;bar++)trim(grate,0.009,along=>radiator(along,bar/6),37)
  const tailMesh=(along,ratio,push=0)=>face(1,(2*along-1)*(0.911+0.037*wave(ratio)),0.292+0.391*ratio+0.024*wave(along),0.012+push)
  duct(tailMesh,48,12,paint,0.014)
  const lip=(along,ratio)=>cap(along<0.5?-1:1,tail-0.122+0.122*ratio,Math.abs(2*along-1)*0.921,0.005+0.046*ratio**2)
  grid(paint,62,9,lip);trim(paint,0.011,along=>lip(along,1),54)
  const engine=(along,ratio)=>cap(ratio<0.5?-1:1,1.453+along*0.405,Math.abs(2*ratio-1)*0.367,0.012)
  grid(inlet,29,21,engine);border(paint,0.009,engine,29,22)
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),(low?0.009:0)+push)
    grid(glass,59,28,window);border(gasket,0.01,window,49,24)
    trim(silver,0.004,along=>window(along,0.983,0.008),36)
    const post=windowUV(0.692,1)[0]
    interior.post(kit,pillar,side,windowUV(0.78,0)[0],post,0.018,gasket)
    if(!low){
      interior.slider(kit,(along,ratio,push=0)=>window(0.28+0.342*along,0.371+0.477*ratio,0.006+push))
      for(let stud=1;stud<15;stud++)oval(silver,window(stud/15,0.975,0.013),[0.004,0.005,0.005])
    }
    trim(paint,0.014,along=>roof(side,mix(-0.971,0.742,along),0.999,0.002),49)
    trim(silver,0.004,along=>roof(side,mix(-1.011,-0.242,along),0.964,0.005),29)
    trim(black,0.003,along=>roof(side,mix(-0.213,0.334,along),0.332,0.002),27)
    trim(black,0.003,ratio=>roof(side,0.334,0.332+ratio*0.669,0.002),18)
    doorJoints(side,0.197,[[-0.721,-0.564,-0.747,0.011],[0.203,0.44,post,0.007]])
    interior.latch(kit,side,0.288,0.46,0.102)
    const mount=cap(side,-0.697,0.938,0.002),mirror=[0.884*side,0.759,-0.608]
    ovalMirror(kit,config,side,paint,mount,mirror,[side*0.884,0.759,-0.507],[0.064,0.058,0.108],[0.057,0.05],{sweep:0.304})
    line(silver,0.014,mount,mirror)
    const light=(around,ratio,lift=0)=>{
      const angle=2*Math.PI*around,depth=-1.814+0.219*ratio*Math.cos(angle)
      return cap(side,depth,0.8+0.169*ratio*Math.sin(angle),0.011+lift)
    }
    grid(lens,62,22,light).name='covered-head-bed';trim(silver,0.007,around=>light(around,1),62)
    grid(lampPane,62,22,(around,ratio)=>light(around,ratio,.071*(1-ratio**2)**.466)).name='covered-head-cover'
    for(const [depth,across,size] of [[-1.888,0.776,0.061],[-1.747,0.816,0.069]]){
      const bulb=(around,ratio,up=0)=>cap(side,depth+size*ratio*Math.cos(around*2*Math.PI),across+1.147*size*ratio*Math.sin(around*2*Math.PI),0.032+up)
      coveredProjector(config.parent,kit,grate,white,bulb,.033,true)
    }
    if(!low)for(let screw=0;screw<11;screw++)oval(silver,light(screw/11,0.958,0.006),[0.006,0.006,0.006])
    trim(black,0.003,along=>cap(side,mix(nose,-1.007,along),0.469+0.044*along,0.003),31)
    oval(amber,face(-1,side*0.823,0.269,0.024),[0.046,0.028,0.029])
    const scoop=(along,ratio,push=0)=>wall(side,mix(0.226+0.294*ratio,0.769-0.077*ratio,along),0.183+0.281*ratio+0.042*along,0.011+push)
    grid(inlet,37,18,scoop);border(paint,0.012,scoop,34,18)
    trim(paint,0.023,ratio=>scoop(0.992,ratio,0.013),19)
    shoulderDuct(kit,config,side)
    for(let index=0;index<6;index++){
      if(low){
        const center=roof(side,0.519+0.148*index,0.343,0.011)
        const trumpet=(around,ratio)=>[center[0]+Math.cos(2*Math.PI*around)*(0.038+0.015*ratio**3),center[1]+.027*ratio,center[2]+Math.sin(2*Math.PI*around)*(0.041+0.016*ratio**3)]
        grid(silver,23,6,trumpet);trim(silver,0.005,around=>trumpet(around,1),25)
        oval(inlet,[center[0],center[1]+.016,center[2]],[0.049,0.006,0.052])
      }else{
        const trumpet=(around,ratio,lift)=>[side*.167+.053*ratio*Math.cos(2*Math.PI*around),lift,.532+index*.124+.057*ratio*Math.sin(2*Math.PI*around)]
        intakeTrumpet(kit,config,trumpet,.767-.012*index,.659)
      }
    }
    for(let slat=0;slat<9;slat++)trim(grate,0.009,along=>engine(along,0.5+side*(slat+0.5)/18),23)
    for(let row=0;row<3;row++)trim(inlet,0.012,ratio=>cap(side,1.628+0.075*row,0.647+0.252*ratio,0.004),21)
    const lamp=(around,ratio,push=0)=>face(1,side*(0.802+0.093*ratio*Math.cos(2*Math.PI*around)),0.551+0.072*ratio*Math.sin(2*Math.PI*around),0.032+push)
    classicTail(kit,config,lamp,ruby,red,.032,.009)
    for(const across of [0.294,0.452])outlet(face(1,side*across,0.318,0.121),0.053,0.052,silver,null,.17)
    raceRoundel(kit,config,enamel,gasket,side)
  }
}
