import {coachkit,steel,blend,mix,wave,ease,hump,coupeCabin,roadWindow,roadHandle} from './coachkit.js'

const body=[
  [-2.321,0.845,0.412,0.482,0.054],[-2.249,0.948,0.471,0.535,0.066],[-2.067,1.042,0.527,0.659,0.081],
  [-1.753,1.091,0.603,0.786,0.081],[-1.409,1.108,0.661,0.853,0.077],[-1.134,1.088,0.717,0.842,0.084],
  [-0.929,1.052,0.76,0.799,0.093],[-0.633,1.011,0.79,0.773,0.082],[-0.277,0.982,0.808,0.792,0.078],
  [0.161,0.975,0.817,0.811,0.079],[0.399,1.001,0.846,0.853,0.078],[0.712,1.072,0.856,0.966,0.091],
  [1.041,1.096,0.869,1.027,0.084],[1.41,1.108,0.877,1.054,0.073],[1.729,1.086,0.89,1.026,0.085],
  [2.039,1.026,0.919,0.955,0.062],[2.248,0.976,0.948,0.936,0.054],[2.363,0.892,0.943,0.927,0.058]
]
const canopy=[
  [-1.391,0.646,0.697],[-1.206,0.764,0.689],[-0.912,0.978,0.64],[-0.656,1.155,0.593],
  [-0.452,1.251,0.551],[-0.248,1.294,0.528],[0.032,1.309,0.524],[0.337,1.287,0.529],
  [0.611,1.226,0.533],[0.998,1.122,0.516],[1.323,1.027,0.484],[1.676,0.942,0.435],[1.863,0.899,0.398]
]
const windowUV=(along,ratio)=>[
  mix(-0.367-0.687*ratio+0.072*ratio**7,0.368+0.529*ratio-0.093*ratio**6,along),
  mix(0.067+0.104*along**6,0.946-0.131*along**6,ratio)
]
const reach=depth=>0.859-0.273*ease((depth-0.431)/0.951)

export function volt(config){
  const {paint,glass,black,white,red,silver,low}=config
  const kit=coachkit(config,{body,floor:0.111,front:0.281,back:0.198,
    opening:depth=>low?0:reach(depth)*ease((depth+1.051)/0.113)*ease((1.604-depth)/0.128),
    glazing:{windowUV,columns:62,rows:25,road:true,sensors:false,engineCover:true,color:0x1b3949,opacity:0.318,metalness:0.349,roughness:0.079},
    crease:(depth,ratio)=>{
      const ridge=0.351+0.168*(depth+2.2),hood=hump((depth+1.641)/0.59)
      return hood*(0.024*hump((ratio-ridge)*27)-0.074*hump((ratio-ridge+0.099)*10.1))
        +0.029*hump((depth-1.241)/0.706)*hump((ratio-0.721)*11)-0.047*hump((depth-1.638)/0.344)*hump((ratio-0.455)*7)
    },
    scallop:(depth,level)=>{
      const scoop=hump((depth-0.431)/0.693),rise=0.507+depth*0.253
      return scoop*(-0.146*hump((level-rise+0.116)*5.35)+0.034*hump((level-rise)*23))+0.018*hump((level-0.224)*35)
        -0.059*hump((depth+0.846)/0.182)*hump((level-0.388)*5)
    },
    fascia:(end,level,ratio)=>end<0?0.045*hump((level-0.391)*11)-0.087*hump((level-0.251)*8)*hump((ratio-0.61)*2.1)
      :-0.083*hump((level-0.602)*8)+0.016*hump((level-0.861)*14)
  })
  const {carbon,grate,inlet,lens,grid,trim,border,duct,oval,line,mirror,cap,face,wall,cabin,nose,tail}=kit
  const ruby=steel(0x750616,0.442,0.144),titanium=steel(0x92897e,0.868,0.21),amber=steel(0xef7f16,0.339,0.184)
  const {roof,pillar,doorJoints}=cabin(canopy,[[-1.391,-1.294,black],[-1.294,-0.423,glass],[-0.423,-0.397,black],[-0.397,0.44,carbon],
    [0.44,0.508,black],[0.508,1.621,glass],[1.621,1.863,carbon]],depth=>0.302*hump((depth+1.236)/0.573)-0.14*hump((depth-1.555)/0.572),reach,0.062)
  const frames=roadWindow(config,windowUV,62,25)
  frames.frame(kit,pillar)
  if(!low)voltCabin(kit,{roof,pillar,black,silver,amber,titanium})
  const splitter=(along,ratio)=>{
    const across=2*along-1,point=face(-1,across,0.112+0.021*ratio+0.068*across**8,0.123-0.242*ratio)
    point[0]+=0.138*across;point[1]+=0.023*hump(across*4);return point
  }
  grid(carbon,88,10,splitter);border(carbon,0.009,splitter,64,8)
  const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.376+0.163*ratio),0.169+0.187*ratio+0.017*wave(along),0.021+push)
  duct(grille,28,6,carbon,0.013)
  const tailPanel=(along,ratio)=>face(1,along*2-1,0.513+0.301*ratio+0.059*(2*along-1)**6,0.017)
  grid(black,86,16,tailPanel);border(carbon,0.014,tailPanel,61,11)
  for(const [material,height,gauge,lift] of [[ruby,0.786,0.025,0.039],[red,0.792,0.009,0.062],[red,0.752,0.004,0.046]]){
    trim(material,gauge,along=>{
      const across=2*along-1
      return face(1,0.982*across,height+0.037*across**6-0.062*hump(across*8),lift)
    },89)
  }
  const diffuser=(along,ratio)=>{
    const across=2*along-1,point=face(1,across,0.148+0.331*ratio+0.079*across**4,0.039+0.014*wave(ratio))
    point[0]+=0.067*across;point[1]-=0.042*(1-ratio);return point
  }
  grid(carbon,71,14,diffuser);border(carbon,0.016,diffuser,57,11)
  for(let fin=-4;fin<=4;fin++){
    const vane=(along,ratio)=>{
      const point=diffuser(0.5+0.107*fin,along*0.696)
      point[2]+=0.047*ratio*(1-0.591*along);point[0]+=fin*0.011*ratio;return point
    }
    grid(grate,16,5,vane);trim(titanium,0.004,along=>vane(along,1),15)
  }
  for(const side of [-1,1]){
    const window=(along,ratio,push=0)=>pillar(side,...windowUV(along,ratio),push+(low?0.008:0))
    grid(glass,62,25,window);border(black,0.012,window,53,23)
    const post=windowUV(0.737,1)[0]
    frames.post(kit,pillar,side,windowUV(0.835,0)[0],post,0.038,carbon)
    trim(paint,0.017,along=>roof(side,mix(-1.219,0.923,along),0.987,0.004),53)
    trim(black,0.011,along=>roof(side,mix(0.482,1.653,along),0.891,0.005),42)
    trim(black,0.013,ratio=>roof(side,-0.422,ratio,0.004),26)
    const buttress=(along,ratio)=>{
      const start=roof(side,0.303+1.313*along,0.892+0.092*along),end=cap(side,0.529+1.135*along,0.795-0.121*along)
      const point=blend(start,end,ratio);point[1]+=0.045*wave(ratio)+0.113*wave(along)*ratio;return point
    }
    grid(paint,47,13,buttress);trim(paint,0.011,along=>buttress(along,1),38)
    grid(carbon,47,8,(along,ratio)=>blend(buttress(along,1),cap(side,0.529+1.135*along,0.795-0.121*along),ratio))
    mirror(side,pillar(side,-0.751,0.867),[side*1.124,0.96,-0.737],0.864,carbon)
    const lamp=(along,ratio,rise=0)=>cap(side,-2.283+0.237*along+0.177*ratio,0.526+0.426*along-0.036*ratio,0.012+rise)
    grid(lens,42,14,lamp);border(carbon,0.009,lamp,34,13)
    trim(white,0.011,along=>lamp(along,0.154+0.67*along**7,0.013),37)
    trim(white,0.006,along=>lamp(0.16+0.738*along,0.814,0.014),31)
    if(!low)for(let unit=0;unit<4;unit++){
      const offset=0.211+0.174*unit
      const projector=(angle,ratio,rise)=>lamp(offset+0.067*ratio*Math.cos(2*Math.PI*angle),0.508+0.183*ratio*Math.sin(2*Math.PI*angle),rise)
      grid(grate,18,4,(angle,ratio)=>projector(angle,ratio,0.014+0.012*wave(ratio)))
      trim(silver,0.0035,angle=>projector(angle,0.937,0.023),18)
      trim(white,0.004,angle=>projector(angle,0.553,0.029),16)
    }
    const brakeDuct=(along,ratio,push=0)=>face(-1,side*(0.46+0.438*along+0.118*ratio-0.059*along*ratio),0.17+0.046*along+0.212*ratio,0.019+push)
    duct(brakeDuct,13,6,carbon,0.013)
    for(const stop of [0.289,0.631])trim(grate,0.012,along=>brakeDuct(along,stop,0.02),22)
    const bonnet=(along,ratio)=>cap(side,-1.986+0.462*along+0.056*ratio,0.199+0.147*ratio+0.152*along,0.01)
    grid(inlet,26,11,bonnet);border(carbon,0.009,bonnet,21,9)
    for(let slat=0;slat<5;slat++)grid(carbon,3,12,(along,ratio)=>{
      const point=bonnet(0.064+0.179*slat+0.081*along,ratio);point[1]+=0.019*along;return point
    })
    trim(black,0.003,along=>cap(side,mix(nose+0.136,-1.064,along),0.479+0.101*wave(along),0.004),41)
    const inletSide=(along,ratio)=>{
      const depth=0.015+0.781*along+0.102*ratio,level=0.244+0.051*along+ratio*(0.108+0.407*along)
      return wall(side,depth,level,0.012)
    }
    grid(inlet,37,15,inletSide);border(carbon,0.012,inletSide,28,14)
    grid(paint,32,7,(along,ratio)=>{
      const point=inletSide(along,0.839+0.164*ratio)
      point[0]+=side*(0.004+0.046*wave(along)*(1-ratio));return point
    })
    for(let stop=0;stop<4;stop++)trim(grate,0.006,ratio=>inletSide(0.622+0.093*stop-0.056*ratio,0.089+0.683*ratio),16)
    const skirt=(along,ratio)=>wall(side,-0.984+1.958*along,0.119+0.083*ratio+0.199*along**5,0.017+0.071*(1-ratio))
    grid(carbon,51,9,skirt);trim(titanium,0.006,along=>skirt(along,0.237),47)
    const sill=depth=>0.215+0.199*((depth+0.984)/1.958)**5
    doorJoints(side,sill,[[-0.839,-0.901,-0.982,-0.003],[-0.039,0.403,post,-0.026]])
    roadHandle(config,kit,wall,side,0.14,0.678,0.156,titanium,'flush')
    if(!low){
      trim(black,0.003,along=>roof(side,-0.397+0.774*along,0.517+0.03*wave(along),0.002),28)
      trim(black,0.003,across=>roof(side,mix(0.377,windowUV(0.835,0)[0],ease(across)),0.517+0.483*across,0.002),19)
      const gill=(along,ratio)=>cap(side,-1.619+0.353*along+0.094*ratio,0.798+0.12*ratio,0.009)
      grid(inlet,24,11,gill);border(carbon,0.006,gill,19,9)
      for(let rib=0;rib<6;rib++)trim(carbon,0.009,ratio=>gill(0.063+0.166*rib,ratio),11)
    }
    const fan=(along,ratio)=>cap(side,1.694+0.408*along,0.182+0.355*ratio-0.047*along,0.011)
    grid(inlet,29,11,fan);border(grate,0.007,fan,21,9)
    for(let slat=1;slat<=8;slat++)trim(carbon,0.011,ratio=>fan(slat/9,ratio),12)
    const tailDuct=(along,ratio,push=0)=>face(1,side*(0.302+0.642*along),0.536+0.149*ratio+0.021*along,0.033+push)
    duct(tailDuct,19,4,grate,0.008)
    const tip=face(1,side*0.132,0.554,0.093)
    kit.outlet(tip,0.101,0.059,titanium)
    trim(ruby,0.013,along=>cap(side,mix(tail-0.362,tail-0.043,along),0.961,0.007),19)
    if(!low)for(let chip=0;chip<9;chip++)trim(red,0.005,ratio=>tailDuct(0.012+0.108*chip+0.031*ratio,0.981,0.022),6)
    for(const position of [0.375,0.447])line(titanium,0.009,cap(side,2.177,position,0.004),[side*position,1.023,2.194])
  }
  const spoiler=(along,ratio)=>{
    const across=2*along-1
    return [0.893*across,1.027+0.043*ratio-0.015*wave(ratio)+0.036*across**6,2.107+0.197*ratio-0.113*across**4]
  }
  grid(carbon,67,11,spoiler);border(carbon,0.009,spoiler,55,8)
  trim(paint,0.007,along=>spoiler(along,0.991),53)
}

function voltCabin(kit,{roof,pillar,black,silver,amber,titanium}){
  const {grid,trim,block,line,path,oval,border,carbon,grate,inlet,lens}=kit
  const copper=steel(0xb45e34,0.652,0.263),leather=steel(0x51271d,0.061,0.548),blue=steel(0x54cbfd,0.23,0.18)
  coupeCabin(kit,{roof,pillar,black,silver,cowl:-0.938,divider:0.452,seatDepth:-0.217,center:0.342,height:1.145,dashLevel:0.776,
    frontHeader:-0.423,rearHeader:0.508,rearEnd:1.621,rearSeats:false,digital:true,midEngine:false,accent:copper,road:0,instrument:'joined',engineBay:true})
  const bulkhead=(along,ratio)=>{
    const across=2*along-1
    const point=roof(across<0?-1:1,0.451,Math.abs(across),-0.022)
    return blend([0.593*across,0.282,0.439],point,ratio)
  }
  grid(carbon,43,16,bulkhead);border(black,0.014,bulkhead,32,13)
  for(const side of [-1,1]){
    grid(inlet,21,12,(along,ratio)=>{
      const depth=0.439+1.123*along
      return blend([side*0.491,0.35,depth],pillar(side,depth,1,-0.011),ratio)
    })
    trim(black,0.016,ratio=>pillar(side,0.447,ratio,-0.027),23)
    trim(grate,0.011,along=>roof(side,0.499+1.052*along,0.924,-0.023),29)
    line(titanium,0.014,[side*0.421,1.047,0.526],[side*0.411,0.853,1.417])
    block(grate,[side*0.216,0.726,1.018],[0.194,0.263,0.693]).rotation.z=-side*0.426
    block(leather,[side*0.252,0.852,1.018],[0.154,0.083,0.627]).rotation.z=-side*0.426
    for(const offset of [-1,1])line(silver,0.005,[side*(0.25+0.039*offset),0.899-0.018*offset,0.737],[side*(0.25+0.039*offset),0.899-0.018*offset,1.282])
    for(let cylinder=0;cylinder<4;cylinder++){
      const depth=0.777+cylinder*0.153+0.015*side
      const runner=ratio=>[side*(0.309-0.264*ratio),0.873+0.056*wave(ratio)+0.047*ratio-0.037*ease((depth-1.061)/0.193),depth-0.038*wave(ratio)]
      trim(titanium,0.041,runner,18)
      for(const stop of [0.139,0.793]){
        const join=runner(stop)
        trim(copper,0.005,angle=>[join[0]+side*0.02*Math.sin(2*Math.PI*angle),join[1]+0.039*Math.sin(2*Math.PI*angle),join[2]+0.044*Math.cos(2*Math.PI*angle)],19)
      }
      path(copper,0.024,[[side*0.302,0.766,depth],[side*0.398,0.749,depth+0.037],[side*0.412,0.648,depth+0.103],[side*0.314,0.591,1.419]],19)
      oval(grate,[0.252*side,0.886,depth+0.051],[0.012,0.009,0.013])
    }
    const snorkel=ratio=>[side*(0.121+0.338*ratio),0.91-0.09*ratio+0.038*wave(ratio),0.68+0.149*ratio]
    trim(black,0.057,snorkel,28)
    for(let rib=0;rib<9;rib++){
      const join=snorkel(0.343+0.044*rib)
      trim(grate,0.005,angle=>[join[0]-side*0.024*Math.cos(2*Math.PI*angle),join[1]+0.059*Math.sin(2*Math.PI*angle),join[2]+0.054*Math.cos(2*Math.PI*angle)],18)
    }
    const switchPanel=(along,ratio)=>[side*(0.091+0.056*along),0.536+0.127*ratio,-0.243-0.236*ratio]
    grid(carbon,6,12,switchPanel);border(grate,0.004,switchPanel,5,9)
    for(let toggle=0;toggle<4;toggle++){
      const button=switchPanel(0.5,0.135+toggle*0.246)
      block(toggle===3?amber:grate,button,[0.037,0.018,0.032]).rotation.x=0.496
    }
    trim(copper,0.003,along=>[side*(0.661+0.077*wave(along)),0.743-0.016*wave(along),-0.683+0.883*along],27)
  }
  const finishWheel=kit.steering()
  for(const side of [-1,1])for(let key=0;key<3;key++)oval([blue,silver,amber][key],[-0.342+side*0.097,0.743-0.019*key,-0.393],[0.007,0.007,0.006])
  finishWheel()
  block(inlet,[0,0.306,1.008],[1.064,0.08,1.14])
  block(black,[0,0.788,1.535],[1.022,0.148,0.083])
  const plenum=(along,ratio)=>{
    const across=along*2-1
    return [across*(0.099+0.037*wave(ratio)),1.003-0.053*ratio-0.043*across**4,0.593+0.729*ratio]
  }
  grid(carbon,23,34,plenum);border(grate,0.009,plenum,17,28)
  for(const edge of [0,1])grid(carbon,24,9,(along,ratio)=>{
    const point=plenum(edge,along);point[1]-=ratio*0.157;return point
  })
  for(let rib=0;rib<8;rib++)trim(copper,0.003,along=>plenum(0.291+0.418*along,0.216+0.068*rib-0.017*wave(along)),14)
  block(grate,[0,0.634,-0.42],[0.151,0.14,0.052]).rotation.x=0.52
  block(lens,[0,0.641,-0.392],[0.136,0.123,0.008]).rotation.x=0.52
}
